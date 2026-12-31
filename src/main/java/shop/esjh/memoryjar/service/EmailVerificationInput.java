// 이메일 인증 요청의 주소와 인증번호 형식만 검사한다.
package shop.esjh.memoryjar.service;

import org.springframework.util.StringUtils;
import java.util.Locale;
import java.util.regex.Pattern;

final class EmailVerificationInput {
    private EmailVerificationInput() {}

    /*
     * 인증번호 형식
     */
    private static final Pattern VERIFICATION_CODE_PATTERN =
            Pattern.compile(
                    "^\\d{6}$"
            );

    /*
     * 이메일 형식을 너무 복잡하게 제한하지 않으면서
     * 일반적인 이메일 형태인지 확인한다.
     */
    private static final Pattern EMAIL_PATTERN =
            Pattern.compile(
                    "^[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}$",
                    Pattern.CASE_INSENSITIVE
            );

    /*
     * 이메일을 DB에서 사용할 표준 형태로 정리한다.
     *
     * 예:
     *
     * "  EunSeo@Naver.com  "
     *
     *        ↓
     *
     * "eunseo@naver.com"
     */
    static String normalizeEmail(String email) {
        if (!StringUtils.hasText(email)) {
            throw new IllegalArgumentException("이메일을 입력해 주세요.");
        }

        String normalized = email.trim().toLowerCase(Locale.ROOT);
        /*
         * 최소한의 이메일 형식을 확인한다.
         */
        if (!EMAIL_PATTERN.matcher(normalized).matches()) {
            throw new IllegalArgumentException("이메일 형식을 확인해 주세요.");
        }
        return normalized;
    }

    /*
     * 인증번호가 정확히 숫자 6자리인지 확인한다.
     */
    static void validateVerificationCode(String rawCode) {
        if (!StringUtils.hasText(rawCode) || !VERIFICATION_CODE_PATTERN.matcher(rawCode).matches()) {
            throw new IllegalArgumentException("인증번호는 숫자 6자리여야 해요.");
        }
    }
}
