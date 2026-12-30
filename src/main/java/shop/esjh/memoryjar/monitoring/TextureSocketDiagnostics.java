// 이미지 다운로드 과정에서 주소 조회와 통신 연결에 걸린 시간을 구분한다.
package shop.esjh.memoryjar.monitoring;

import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Field;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketAddress;
import java.net.SocketOption;
import java.net.UnknownHostException;
import java.util.List;
import java.util.Set;
import java.util.function.BiFunction;
import javax.net.ssl.HostnameVerifier;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSession;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;
import org.apache.http.HttpHost;
import org.apache.http.config.Lookup;
import org.apache.http.conn.DnsResolver;
import org.apache.http.conn.HttpClientConnectionManager;
import org.apache.http.conn.socket.ConnectionSocketFactory;
import org.apache.http.conn.socket.LayeredConnectionSocketFactory;
import org.apache.http.impl.conn.DefaultHttpClientConnectionOperator;
import org.apache.http.impl.conn.PoolingHttpClientConnectionManager;
import org.apache.http.protocol.HttpContext;
import software.amazon.awssdk.http.apache.internal.conn.SdkTlsSocketFactory;
import software.amazon.awssdk.http.apache.internal.net.DelegateSocket;
import software.amazon.awssdk.http.apache.internal.net.DelegateSslSocket;

/**
 * 로컬 이미지 진단의 실제 DNS/TCP/TLS 경계만 관찰한다. SDK가 생성한 원래 공장/검증기/소켓에
 * 전부 위임하며 주소·인증서·사진·키·암호화 바이트를 저장하지 않는다. 내부 구조는 시작 때 검증한다.
 */
final class TextureSocketDiagnostics {
    private TextureSocketDiagnostics() { }

    /** 원래 객체의 설정을 복제하지 않는다. 현재 버전의 원래 DNS/SSL 객체에 숫자 관찰자를 연결한다. */
    static void install(HttpClientConnectionManager manager) throws ReflectiveOperationException {
        if (manager.getClass() != PoolingHttpClientConnectionManager.class) throw new IllegalStateException("Unsupported connection manager");
        var operator = field(PoolingHttpClientConnectionManager.class, "connectionOperator").get(manager);
        if (operator.getClass() != DefaultHttpClientConnectionOperator.class) throw new IllegalStateException("Unsupported connection operator");
        var dnsField = field(DefaultHttpClientConnectionOperator.class, "dnsResolver");
        var registryField = field(DefaultHttpClientConnectionOperator.class, "socketFactoryRegistry");
        var dns = (DnsResolver) dnsField.get(operator);
        @SuppressWarnings("unchecked")
        var registry = (Lookup<ConnectionSocketFactory>) registryField.get(operator);
        var https = registry.lookup("https");
        if (https.getClass() != SdkTlsSocketFactory.class) throw new IllegalStateException("Unsupported TLS factory");
        var sslType = org.apache.http.conn.ssl.SSLConnectionSocketFactory.class;
        var sslField = field(sslType, "socketfactory");
        var verifierField = field(sslType, "hostnameVerifier");
        var ssl = (SSLSocketFactory) sslField.get(https);
        var verifier = (HostnameVerifier) verifierField.get(https);
        // 기존 TLS 공장과 이름 검증기를 그대로 호출한다. 원래 인증서 신뢰/프로토콜/암호군을 바꾸지 않는다.
        sslField.set(https, new ObservedSslFactory(ssl));
        verifierField.set(https, new ObservedHostnameVerifier(verifier));
        dnsField.set(operator, new ObservedDns(dns));
        var observedHttps = new ObservedSocketFactory((LayeredConnectionSocketFactory) https);
        var http = registry.lookup("http");
        var observedHttp = new ObservedPlainFactory(http);
        registryField.set(operator, (Lookup<ConnectionSocketFactory>) scheme ->
                "https".equals(scheme) ? observedHttps : "http".equals(scheme) ? observedHttp : registry.lookup(scheme));
    }

    // 진단에 사용할 내부 필드를 찾는다.
    private static Field field(Class<?> type, String name) throws NoSuchFieldException {
        var field = type.getDeclaredField(name);
        if (!field.trySetAccessible()) throw new IllegalStateException("Socket diagnostic field is inaccessible");
        return field;
    }

    /** DNS 캐시/이름 풀이 정책은 원래 resolver에 맡기며 반환 주소 배열도 변경하지 않는다. */
    static final class ObservedDns implements DnsResolver {
        private final DnsResolver delegate;
        ObservedDns(DnsResolver delegate) { this.delegate = delegate; }
        // 서버 주소를 찾는 시간을 측정한다.
        @Override public InetAddress[] resolve(String host) throws UnknownHostException {
            var measurement = TextureDiagnosticsClock.begin(); boolean completed = false;
            try { var addresses = delegate.resolve(host); completed = true; return addresses; }
            finally { TextureDiagnosticsClock.finish(measurement, LoginDiagnostics.S3SdkDuration.HTTP_DNS, completed); }
        }
    }

    /** 원래 생성된 평문 소켓의 connect만 잰다. 이미 DNS가 끝난 주소/시간 제한을 그대로 전달한다. */
    static final class ObservedTcpSocket extends DelegateSocket {
        ObservedTcpSocket(Socket delegate) { super(delegate); }
        // 네트워크 연결에 걸린 시간을 측정한다.
        @Override public void connect(SocketAddress endpoint, int timeout) throws IOException {
            var measurement = TextureDiagnosticsClock.begin(); boolean completed = false;
            try { sock.connect(endpoint, timeout); completed = true; }
            finally { TextureDiagnosticsClock.finish(measurement, LoginDiagnostics.S3SdkDuration.HTTP_TCP_CONNECT, completed); }
        }
        // 네트워크 연결에 걸린 시간을 측정한다.
        @Override public void connect(SocketAddress endpoint) throws IOException { connect(endpoint, 0); }
        // 실제 소켓에 통신 옵션을 전달한다.
        @Override public <T> Socket setOption(SocketOption<T> option, T value) throws IOException { sock.setOption(option, value); return this; }
        // 현재 소켓에 적용된 옵션 값을 읽는다.
        @Override public <T> T getOption(SocketOption<T> option) throws IOException { return sock.getOption(option); }
        // 실제 소켓이 지원하는 옵션 목록을 반환한다.
        @Override public Set<SocketOption<?>> supportedOptions() { return sock.supportedOptions(); }
    }

    /** 생성/접속 정책은 원래 공장에 맡기고 평문 소켓의 TCP 호출만 관찰 가능하게 한다. */
    static class ObservedPlainFactory implements ConnectionSocketFactory {
        final ConnectionSocketFactory delegate;
        ObservedPlainFactory(ConnectionSocketFactory delegate) { this.delegate = delegate; }
        // 통신 단계별 시간을 관찰할 수 있는 소켓을 만든다.
        @Override public Socket createSocket(HttpContext context) throws IOException {
            var measurement = TextureDiagnosticsClock.begin(); boolean completed = false;
            if (measurement == null) return delegate.createSocket(context);
            try {
                var socket = delegate.createSocket(context);
                // SDK 기본 공장은 평문 소켓을 만든 뒤 TLS를 입힌다. 예상 밖의 SSL 소켓은 조작하지 않는다.
                var observed = socket instanceof SSLSocket ? socket : new ObservedTcpSocket(socket);
                completed = true; return observed;
            } finally { TextureDiagnosticsClock.finish(measurement, LoginDiagnostics.S3SdkDuration.HTTP_SOCKET_CREATE, completed); }
        }
        // 대상 서버에 소켓을 연결한다.
        @Override public Socket connectSocket(int timeout, Socket socket, HttpHost host, InetSocketAddress remote,
                                             InetSocketAddress local, HttpContext context) throws IOException {
            return delegate.connectSocket(timeout, socket, host, remote, local, context);
        }
    }

    /** HTTPS와 프록시의 layered 연결 모두 원래 SDK 공장을 사용한다. */
    static final class ObservedSocketFactory extends ObservedPlainFactory implements LayeredConnectionSocketFactory {
        private final LayeredConnectionSocketFactory layered;
        ObservedSocketFactory(LayeredConnectionSocketFactory delegate) { super(delegate); this.layered = delegate; }
        // 기존 연결에 TLS 보안 계층을 적용한다.
        @Override public Socket createLayeredSocket(Socket socket, String host, int port, HttpContext context) throws IOException {
            return layered.createLayeredSocket(socket, host, port, context);
        }
    }

    /** SSL 소켓 생성과 실제 협상을 나눈다. 모든 생성 인수와 암호군은 원래 공장으로 전달한다. */
    static final class ObservedSslFactory extends SSLSocketFactory {
        private final SSLSocketFactory delegate;
        ObservedSslFactory(SSLSocketFactory delegate) { this.delegate = delegate; }
        // 새 소켓을 만들고 연결 단계의 시간을 측정할 수 있게 한다.
        private Socket create(IoSocket operation) throws IOException {
            var measurement = TextureDiagnosticsClock.begin(); boolean completed = false;
            if (measurement == null) return operation.get();
            try {
                var socket = operation.get();
                var observed = socket instanceof SSLSocket ssl ? new ObservedTlsSocket(ssl) : socket;
                completed = true; return observed;
            } finally { TextureDiagnosticsClock.finish(measurement, LoginDiagnostics.S3SdkDuration.HTTP_TLS_SOCKET_CREATE, completed); }
        }
        // 기본으로 사용하는 TLS 암호화 방식 목록을 전달한다.
        @Override public String[] getDefaultCipherSuites() { return delegate.getDefaultCipherSuites(); }
        // 연결에 사용할 수 있는 TLS 암호화 방식 목록을 전달한다.
        @Override public String[] getSupportedCipherSuites() { return delegate.getSupportedCipherSuites(); }
        // 통신 단계별 시간을 관찰할 수 있는 소켓을 만든다.
        @Override public Socket createSocket() throws IOException { return create(delegate::createSocket); }
        // 통신 단계별 시간을 관찰할 수 있는 소켓을 만든다.
        @Override public Socket createSocket(Socket socket, String host, int port, boolean close) throws IOException { return create(() -> delegate.createSocket(socket, host, port, close)); }
        // 통신 단계별 시간을 관찰할 수 있는 소켓을 만든다.
        @Override public Socket createSocket(String host, int port) throws IOException { return create(() -> delegate.createSocket(host, port)); }
        // 통신 단계별 시간을 관찰할 수 있는 소켓을 만든다.
        @Override public Socket createSocket(String host, int port, InetAddress local, int localPort) throws IOException { return create(() -> delegate.createSocket(host, port, local, localPort)); }
        // 통신 단계별 시간을 관찰할 수 있는 소켓을 만든다.
        @Override public Socket createSocket(InetAddress host, int port) throws IOException { return create(() -> delegate.createSocket(host, port)); }
        // 통신 단계별 시간을 관찰할 수 있는 소켓을 만든다.
        @Override public Socket createSocket(InetAddress host, int port, InetAddress local, int localPort) throws IOException { return create(() -> delegate.createSocket(host, port, local, localPort)); }
        // 통신 단계별 시간을 관찰할 수 있는 소켓을 만든다.
        @Override public Socket createSocket(Socket socket, InputStream consumed, boolean close) throws IOException { return create(() -> delegate.createSocket(socket, consumed, close)); }
        // 입출력 오류를 전달할 수 있는 소켓 생성 작업을 표현한다.
        @FunctionalInterface private interface IoSocket { Socket get() throws IOException; }
    }

    /** TLS 검증/협상을 원래 소켓에 위임한다. SDK의 기본 위임 소켓에 빠진 Java 17 접근자도 위임한다. */
    static final class ObservedTlsSocket extends DelegateSslSocket {
        ObservedTlsSocket(SSLSocket delegate) { super(delegate); }
        // 보안 연결 협상을 시작하고 시간을 측정한다.
        @Override public void startHandshake() throws IOException {
            var measurement = TextureDiagnosticsClock.begin(); boolean completed = false;
            try { sock.startHandshake(); completed = true; }
            finally { TextureDiagnosticsClock.finish(measurement, LoginDiagnostics.S3SdkDuration.HTTP_TLS_HANDSHAKE, completed); }
        }
        // 실제 보안 연결의 설정을 읽는다.
        @Override public SSLParameters getSSLParameters() { return sock.getSSLParameters(); }
        // 보안 연결에 사용할 설정을 전달한다.
        @Override public void setSSLParameters(SSLParameters parameters) { sock.setSSLParameters(parameters); }
        // 인증 협상 중인 세션 정보를 읽는다.
        @Override public SSLSession getHandshakeSession() { return sock.getHandshakeSession(); }
        // 연결에서 선택된 응용 프로토콜을 확인한다.
        @Override public String getApplicationProtocol() { return sock.getApplicationProtocol(); }
        // 협상 중인 프로토콜 이름을 확인한다.
        @Override public String getHandshakeApplicationProtocol() { return sock.getHandshakeApplicationProtocol(); }
        // 프로토콜 선택 함수를 실제 연결에 전달한다.
        @Override public void setHandshakeApplicationProtocolSelector(BiFunction<SSLSocket, List<String>, String> selector) { sock.setHandshakeApplicationProtocolSelector(selector); }
        // 현재 설정한 프로토콜 선택 함수를 반환한다.
        @Override public BiFunction<SSLSocket, List<String>, String> getHandshakeApplicationProtocolSelector() { return sock.getHandshakeApplicationProtocolSelector(); }
        // 실제 소켓에 통신 옵션을 전달한다.
        @Override public <T> Socket setOption(SocketOption<T> option, T value) throws IOException { sock.setOption(option, value); return this; }
        // 현재 소켓에 적용된 옵션 값을 읽는다.
        @Override public <T> T getOption(SocketOption<T> option) throws IOException { return sock.getOption(option); }
        // 실제 소켓이 지원하는 옵션 목록을 반환한다.
        @Override public Set<SocketOption<?>> supportedOptions() { return sock.supportedOptions(); }
    }

    /** 주소/인증서 내용을 기록하지 않고 기존 검증기의 판정과 예외를 그대로 사용한다. */
    static final class ObservedHostnameVerifier implements HostnameVerifier {
        private final HostnameVerifier delegate;
        ObservedHostnameVerifier(HostnameVerifier delegate) { this.delegate = delegate; }
        // 서버 인증서와 호스트 이름이 맞는지 확인한다.
        @Override public boolean verify(String host, SSLSession session) {
            var measurement = TextureDiagnosticsClock.begin(); boolean completed = false;
            try { boolean valid = delegate.verify(host, session); completed = true; return valid; }
            finally { TextureDiagnosticsClock.finish(measurement, LoginDiagnostics.S3SdkDuration.HTTP_TLS_HOSTNAME_VERIFY, completed); }
        }
    }
}
