// 로컬 계정의 아이디, 이메일, 닉네임과 비밀번호 입력 규칙을 검사한다.
package shop.esjh.memoryjar.service;

import org.springframework.util.StringUtils;
import shop.esjh.memoryjar.policy.NicknamePolicy;

import java.util.Locale;
import java.util.regex.Pattern;

final class LocalAuthInput {
    private static final int MAX_EMAIL_LENGTH = 255;
    private static final int MIN_PASSWORD_LENGTH = 8;
    private static final int MAX_PASSWORD_LENGTH = 100;

    private LocalAuthInput() {}

    /*
     * Memory Jar 아이디 규칙
     *
     * 허용:
     *
     * eunseo
     * eunseo01
     * memory_jar
     *
     * 조건:
     *
     * - 4~20자
     * - 영문 소문자
     * - 숫자
     * - 밑줄(_)
     *
     * 사용자가 대문자를 입력한 경우에는
     * 아래 normalizeLoginId()에서 먼저 소문자로 바꾼다.
     */
    private static final Pattern LOGIN_ID_PATTERN =
            Pattern.compile(
                    "^[a-z0-9_]{4,20}$"
            );

    /*
     * =========================================================
     * Memory Jar LOCAL 계정 공통 비밀번호 정책
     * =========================================================
     *
     * 회원가입과 비밀번호 재설정에서
     * 정확히 같은 규칙을 사용한다.
     */
    private static final Pattern
            LOCAL_PASSWORD_PATTERN =
            Pattern.compile(
                    "^(?=.*[A-Za-z])" +
                            "(?=.*[0-9])" +
                            "(?=.*[\\x21-\\x2F\\x3A-\\x40\\x5B-\\x60\\x7B-\\x7E]).+$"
            );

    /*
     * 사용자가 입력한 아이디를
     * 서버에서 사용하는 표준 형태로 바꾼다.
     *
     * 예:
     *
     * "  EunSeo01  "
     *
     *      ↓
     *
     * "eunseo01"
     *
     *
     * 아이디 대소문자를 구분하지 않기 위해
     * 항상 소문자로 저장하고 비교한다.
     */
    static String normalizeLoginId(String loginId) {

        /*
         * null
         * ""
         * "   "
         *
         * 같은 값은 아이디로 사용할 수 없다.
         */
        if (!StringUtils.hasText(loginId)) {
            throw new IllegalArgumentException(
                    "아이디를 입력해 주세요."
            );
        }


        /*
         * trim()
         * → 앞뒤 공백 제거
         *
         * toLowerCase(Locale.ROOT)
         * → 언어 환경의 영향을 받지 않고
         *   안전하게 소문자로 변환
         */
        String normalized = loginId.trim().toLowerCase(Locale.ROOT);


        /*
         * 우리가 정한 아이디 규칙을 검사한다.
         */
        if (!LOGIN_ID_PATTERN
                .matcher(normalized)
                .matches()) {

            throw new IllegalArgumentException(
                    "아이디는 4~20자의 영문, 숫자, 밑줄(_)만 사용할 수 있어요."
            );
        }


        return normalized;
    }

    /*
     * 이메일도 DB에 저장하기 전에
     * 앞뒤 공백 제거 + 소문자로 통일한다.
     */
    static String normalizeEmail(String email) {

        if (!StringUtils.hasText(email)) {

            throw new IllegalArgumentException(
                    "이메일을 입력해 주세요."
            );
        }

        String normalized = email.trim().toLowerCase(Locale.ROOT);

        if (
                normalized.length() > MAX_EMAIL_LENGTH
                        || !normalized.contains("@")
        ) {

            throw new IllegalArgumentException(
                    "이메일 형식을 확인해 주세요."
            );
        }

        return normalized;
    }


    /*
     * 회원가입 닉네임 검증
     *
     * 실제 규칙은 NicknamePolicy 한곳에서 관리한다.
     *
     * 그래야 회원가입과 닉네임 변경의 규칙이
     * 서로 달라지는 문제를 막을 수 있다.
     */
    static String normalizeNickname(String nickname) {

        return NicknamePolicy
                .normalizeAndValidate(
                        nickname
                );
    }


    /*
     * =========================================================
     * LOCAL 계정 공통 비밀번호 검증
     * =========================================================
     *
     * 회원가입과 비밀번호 재설정 모두
     * 반드시 이 메서드를 사용한다.
     *
     * 따라서 두 기능의 비밀번호 정책이
     * 서로 달라지는 일을 막는다.
     */
    static void validateLocalPassword(String password) {

        /*
         * 1. 길이
         */
        if (
                password == null
                        || password.length() < MIN_PASSWORD_LENGTH
                        || password.length() > MAX_PASSWORD_LENGTH
        ) {

            throw new IllegalArgumentException(
                    "비밀번호는 8~100자로 입력해 주세요."
            );
        }


        /*
         * 2. 영문 + 숫자 + 특수문자
         */
        if (
                !LOCAL_PASSWORD_PATTERN.matcher(password).matches()
        ) {

            throw new IllegalArgumentException(
                    "비밀번호는 영문, 숫자, 특수문자를 각각 1자 이상 포함해 주세요."
            );
        }
    }
}
