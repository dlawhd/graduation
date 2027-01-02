// 메시지를 보내기 직전에 구독자가 여전히 내용을 볼 수 있는지 검사한다.
package shop.esjh.memoryjar.config;

import java.security.Principal;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;
import shop.esjh.memoryjar.jwt.SessionValidityService;

/** 이미 구독한 소켓도 실제 배달 직전에 현재 로그인과 저금통 권한을 다시 검사한다. */
@Component
public class WebSocketDeliveryAuthorizationInterceptor implements ChannelInterceptor {
    private static final java.util.regex.Pattern JAR_TOPIC = java.util.regex.Pattern.compile("^/topic/jars/([0-9]+)(?:/.*)?$");
    private final Map<String, Principal> sessions = new ConcurrentHashMap<>();
    private final Map<String, org.springframework.web.socket.WebSocketSession> connections = new ConcurrentHashMap<>();
    private final SessionValidityService sessionValidityService;
    private final WebSocketAuthChannelInterceptor subscriptionAuthorization;

    public WebSocketDeliveryAuthorizationInterceptor(SessionValidityService sessionValidityService,
            WebSocketAuthChannelInterceptor subscriptionAuthorization) {
        this.sessionValidityService = sessionValidityService;
        this.subscriptionAuthorization = subscriptionAuthorization;
    }

    // 전송 직전에도 인증 상태를 확인할 수 있도록 연결 정보를 보관한다.
    public void remember(String sessionId, Principal user) {
        if (sessionId != null && user != null) sessions.put(sessionId, user);
    }

    // 연결이 성립한 세션을 추적한다.
    public void connected(org.springframework.web.socket.WebSocketSession connection) {
        connections.put(connection.getId(), connection);
    }

    // 종료된 세션의 추적 정보를 지운다.
    public void forget(String sessionId) {
        sessions.remove(sessionId);
        connections.remove(sessionId);
    }

    // 더 이상 메시지를 받을 수 없는 연결을 닫는다.
    private void close(String sessionId) {
        var connection = connections.get(sessionId);
        if (connection != null && connection.isOpen()) {
            try {
                connection.close(org.springframework.web.socket.CloseStatus.POLICY_VIOLATION);
            } catch (java.io.IOException ignored) {
                // 배달은 이미 차단했다. 닫기 실패가 다른 구독자에게 영향을 주지 않게 한다.
            }
        }
    }

    /** JWT 만료 뒤 조용히 메시지만 멈추지 않고 연결도 닫아 클라이언트가 다시 인증한 뒤 연결하도록 한다. */
    @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 5000)
    public void closeExpiredConnections() {
        sessions.forEach((id, principal) -> {
            if (principal instanceof Authentication authentication
                    && authentication.getPrincipal() instanceof Map<?, ?> values
                    && values.get("tokenExpiresAt") instanceof Number expiresAt
                    && expiresAt.longValue() <= System.currentTimeMillis()) close(id);
        });
    }

    // 현재 유효한 연결인지 확인한다.
    public boolean isCurrent(Principal user) {
        if (!(user instanceof Authentication authentication)
                || !(authentication.getPrincipal() instanceof Map<?, ?> values)) return false;
        Object expiry = values.get("tokenExpiresAt");
        Object version = values.get("sessionVersion");
        Object id = values.get("userId");
        if (!(expiry instanceof Number time) || time.longValue() <= System.currentTimeMillis()
                || !(version instanceof Number number) || id == null) return false;
        try {
            Object loginSessionId = values.get("loginSessionId");
            return loginSessionId == null
                    ? sessionValidityService.isCurrent(Long.parseLong(id.toString()), number.longValue())
                    : loginSessionId instanceof String sessionId
                      && sessionValidityService.isCurrent(Long.parseLong(id.toString()), number.longValue(), sessionId);
        } catch (NumberFormatException invalidIdentity) {
            return false;
        }
    }

    // 구독 이후 권한이 달라졌을 수 있어 전송 직전에 수신 자격을 다시 확인한다.
    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor headers = StompHeaderAccessor.wrap(message);
        // SimpleBroker의 배달 프레임에는 STOMP command가 없을 수 있다. 공통 SIMP 타입으로 검사한다.
        if (headers.getMessageType() != SimpMessageType.MESSAGE) return message;
        Principal user = sessions.get(headers.getSessionId());
        String destination = headers.getDestination();
        var jarTopic = destination == null ? null : JAR_TOPIC.matcher(destination);
        if (jarTopic != null && jarTopic.matches()) {
            try {
                long jarId = Long.parseLong(jarTopic.group(1));
                if (user instanceof Authentication authentication && authentication.getPrincipal() instanceof Map<?, ?> values
                        && values.get("tokenExpiresAt") instanceof Number expiry && expiry.longValue() > System.currentTimeMillis()
                        && values.get("sessionVersion") instanceof Number version && values.get("userId") != null
                        && (values.get("loginSessionId") == null || values.get("loginSessionId") instanceof String)
                        && sessionValidityService.isCurrentJarSession(Long.parseLong(values.get("userId").toString()),
                            version.longValue(), (String) values.get("loginSessionId"), jarId)) return message;
            } catch (NumberFormatException invalid) { return null; }
            // 차단 사유가 멤버 탈퇴라면 본인 채널을 유지한다. 로그인까지 폐기됐을 때만 연결을 닫는다.
            if (!isCurrent(user)) close(headers.getSessionId());
            return null;
        }
        if (!isCurrent(user)) {
            close(headers.getSessionId());
            return null;
        }
        try {
            // 브로커의 수신 프레임에는 Principal이 없을 수 있어 CONNECT 때 보관한 인증을 사용한다.
            headers.setUser(user);
            subscriptionAuthorization.validateSubscribe(headers);
            return message;
        } catch (org.springframework.security.access.AccessDeniedException denied) {
            // 로그인은 유효하지만 한 저금통에서 나간 경우에는 그 자료의 배달만 막는다.
            // 공용 연결을 닫으면 본인 채널의 강퇴/삭제 안내나 다른 저금통의 갱신까지 사라질 수 있다.
            return null;
        }
    }

    // 연결 종료 이벤트에서 세션별 상태를 정리한다.
    @EventListener
    public void disconnected(SessionDisconnectEvent event) {
        forget(event.getSessionId());
    }
}
