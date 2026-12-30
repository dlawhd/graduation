// 비회원 문의를 다시 찾을 인증 토큰과 확인용 해시를 만든다.
package shop.esjh.memoryjar.service.support;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** 게스트 토큰은 일방향으로 보관하고 IP 제한 키는 별도 용도 HMAC으로 익명화한다. 원문은 저장하지 않는다. */
@Component
public class SupportAccessCrypto {
    private final SecretKeySpec secret;
    private final SecureRandom random = new SecureRandom();
    public SupportAccessCrypto(@Value("${app.auth.email-verification-secret}") String secret) {
        if (secret == null || secret.length() < 32) throw new IllegalArgumentException("문의 접근 암호화 설정이 필요합니다.");
        this.secret = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
    }
    // 비회원 문의를 식별할 임의 토큰을 만든다.
    public String newToken() { byte[] bytes = new byte[32]; random.nextBytes(bytes); return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes); }
    // 토큰 원문과 대조할 해시를 계산한다.
    public String hash(String token) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException e) { throw new IllegalStateException("문의 접근 암호화 실패"); }
    }
    // 비공개 식별에 사용할 키를 구성한다.
    public String privateKey(String value) {
        try { Mac mac = Mac.getInstance("HmacSHA256"); mac.init(secret);
            return HexFormat.of().formatHex(mac.doFinal(("SUPPORT_RATE_V1|" + value).getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) { throw new IllegalStateException("문의 제한 키 생성 실패"); }
    }
}
