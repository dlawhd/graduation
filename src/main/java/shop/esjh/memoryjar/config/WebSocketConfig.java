// 실시간 채팅과 알림을 전달하는 STOMP 연결과 메시지 경로를 설정한다.
package shop.esjh.memoryjar.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;
import shop.esjh.memoryjar.config.properties.AppProperties;

/*
 * WebSocketConfig 역할
 *
 * 이 클래스는 "저금통 채팅 실시간 전송"을 위한 WebSocket 문을 열어주는 설정 파일이다.
 *
 * 쉽게 말하면:
 * - 프론트가 서버와 실시간으로 연결할 수 있는 주소를 만든다. 예: /ws
 * - 사용자가 메시지를 서버로 보낼 주소 규칙을 정한다. 예: /app/...
 * - 서버가 여러 사용자에게 메시지를 뿌릴 주소 규칙을 정한다. 예: /topic/...
 *
 * 현재 실시간 처리 대상:
 * - 저금통 채팅
 * - 사용자 알림
 * - 저금통 멤버 변경
 * - 저금통 오픈
 * - 쪽지 작성과 상태 변경
 * - 댓글과 리액션
 * - 오늘의 추억 한 장
 * - AI 디자인 후보 생성 완료 및 실패 알림
 *
 * 모든 기능은 같은 /ws 연결과 /topic 구독 구조를 사용한다.
 */
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    // WebSocket 요청의 인증과 권한을 검사한다.
    private final WebSocketAuthChannelInterceptor webSocketAuthChannelInterceptor;

    // REST와 WebSocket이 같은 CORS 주소를 사용하도록 공통 설정을 가져온다.
    private final AppProperties appProperties;
    private final WebSocketDeliveryAuthorizationInterceptor deliveryAuthorization;

    public WebSocketConfig(
            WebSocketAuthChannelInterceptor webSocketAuthChannelInterceptor,
            AppProperties appProperties,
            WebSocketDeliveryAuthorizationInterceptor deliveryAuthorization
    ) {
        this.webSocketAuthChannelInterceptor = webSocketAuthChannelInterceptor;
        this.appProperties = appProperties;
        this.deliveryAuthorization = deliveryAuthorization;
    }

    /*
     * 메시지 브로커 설정
     *
     * 메시지 브로커는 쉽게 말하면 "실시간 메시지 배달부"다.
     *
     * /topic:
     * - 서버가 여러 사용자에게 메시지를 보내는 주소 앞에 붙는다.
     * - 예: /topic/jars/10/chat
     * - 의미: 10번 저금통 채팅방을 보고 있는 사람들에게 메시지를 뿌린다.
     *
     * /app:
     * - 프론트가 서버에게 메시지를 보낼 때 사용하는 주소 앞에 붙는다.
     * - 예: /app/jars/10/chat.send
     * - 의미: 10번 저금통에 채팅 메시지를 보낸다.
     */
    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // 서버가 구독자들에게 메시지를 뿌릴 때 사용할 주소 prefix
        registry.enableSimpleBroker("/topic");

        // 프론트가 서버의 @MessageMapping 메서드로 메시지를 보낼 때 사용할 주소 prefix
        registry.setApplicationDestinationPrefixes("/app");
    }

    /*
     * WebSocket으로 들어오는 클라이언트 메시지를 검사하는 설정
     *
     * 여기서 등록한 interceptor는:
     * - CONNECT
     * - SUBSCRIBE
     * - SEND
     *
     * 요청이 들어올 때마다 먼저 실행된다.
     */
    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new org.springframework.messaging.support.ChannelInterceptor() {
            @Override
            public org.springframework.messaging.Message<?> preSend(org.springframework.messaging.Message<?> message,
                    org.springframework.messaging.MessageChannel channel) {
                var headers = org.springframework.messaging.simp.stomp.StompHeaderAccessor.wrap(message);
                var command = headers.getCommand();
                if (command == org.springframework.messaging.simp.stomp.StompCommand.CONNECT
                        || command == org.springframework.messaging.simp.stomp.StompCommand.SUBSCRIBE
                        || command == org.springframework.messaging.simp.stomp.StompCommand.SEND) {
                    if (!deliveryAuthorization.isCurrent(headers.getUser())) {
                        throw new org.springframework.security.access.AccessDeniedException("다시 로그인해 주세요.");
                    }
                    if (command == org.springframework.messaging.simp.stomp.StompCommand.CONNECT) {
                        deliveryAuthorization.remember(headers.getSessionId(), headers.getUser());
                    }
                }
                return message;
            }
        }, webSocketAuthChannelInterceptor);
    }

    // 구독자에게 전송하기 전 메시지를 검사할 인터셉터를 연결한다.
    @Override
    public void configureClientOutboundChannel(ChannelRegistration registration) {
        registration.interceptors(deliveryAuthorization);
    }

    // 실시간 전송의 버퍼와 시간 제한을 정한다.
    @Override
    public void configureWebSocketTransport(org.springframework.web.socket.config.annotation.WebSocketTransportRegistration registration) {
        registration.addDecoratorFactory(handler -> new org.springframework.web.socket.handler.WebSocketHandlerDecorator(handler) {
            @Override
            public void afterConnectionEstablished(org.springframework.web.socket.WebSocketSession session) throws Exception {
                deliveryAuthorization.connected(session);
                super.afterConnectionEstablished(session);
            }
            @Override
            public void afterConnectionClosed(org.springframework.web.socket.WebSocketSession session,
                    org.springframework.web.socket.CloseStatus status) throws Exception {
                deliveryAuthorization.forget(session.getId());
                super.afterConnectionClosed(session, status);
            }
        });
    }

    /*
     * WebSocket 연결 주소 설정
     *
     * 프론트는 이 주소로 WebSocket 연결을 시작한다.
     *
     * 예:
     * - 로컬: ws://localhost:8080/ws
     * - 배포: wss://api.esjh.shop/ws
     *
     * setAllowedOriginPatterns:
     * - 어떤 프론트 주소에서 WebSocket 연결을 허용할지 정한다.
     * - 현재 SecurityConfig의 CORS 허용 주소와 맞춰서 작성했다.
     */
    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws")
                /*
                 * SecurityConfig와 완전히 같은 Origin 목록을 사용한다.
                 *
                 * application.yml:
                 * - 로컬 주소
                 *
                 * application-prod.yml:
                 * - 운영 주소
                 */
                .setAllowedOriginPatterns(
                        appProperties.getCors()
                                .getAllowedOriginPatterns()
                                .toArray(String[]::new)
                );
    }
}
