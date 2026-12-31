// 로컬 로그인에서 계정을 조회하고 세션 버전을 읽은 뒤 비밀번호를 대조한다.
package shop.esjh.memoryjar.service;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ResponseStatusException;
import shop.esjh.memoryjar.entity.User;
import shop.esjh.memoryjar.entity.UserLocalCredential;
import shop.esjh.memoryjar.monitoring.LoginDiagnostics;
import shop.esjh.memoryjar.repository.UserLocalCredentialRepository;
import java.util.*;

final class LocalLoginVerifier {
    private LocalLoginVerifier() {}

    // 세 곳의 로그인 실패 경로에서 같은 응답을 유지한다.
    static User verify(String normalizedLoginId, String password,
                       UserLocalCredentialRepository credentials, PasswordEncoder passwordEncoder) {
        /*
         * 비밀번호가 없는 경우
         * DB 조회를 진행할 필요가 없다.
         */
        if (!StringUtils.hasText(password)) {

            throw invalidLoginException();
        }

        /*
         * 아이디에 해당하는 LOCAL 로그인 정보를 찾는다.
         *
         * 없는 아이디여도
         * "아이디가 존재하지 않는다"고 알려주지 않는다.
         */
        UserLocalCredential credential = LoginDiagnostics.measure(
                LoginDiagnostics.Stage.CREDENTIAL_LOOKUP,
                () -> credentials.findByLoginId(normalizedLoginId).orElseThrow(LocalLoginVerifier::invalidLoginException));

        /*
         * 사용자가 입력한 원본 비밀번호와
         * DB에 저장된 Hash를 비교한다.
         *
         * 비밀번호를 다시 암호화해서 == 비교하는 방식이 아니다.
         *
         * PasswordEncoder가 안전하게 비교해 준다.
         */
        // 해시 비교 전에 세션 버전을 읽는다. 비교 중 재설정되면 발급 단계에서 이전 버전을 거부한다.
        User user = credential.getUser();
        user.getSessionVersion();

        boolean passwordMatches = LoginDiagnostics.measure(
                LoginDiagnostics.Stage.PASSWORD_VERIFY,
                () -> passwordEncoder.matches(password, credential.getPasswordHash()));

        /*
         * 비밀번호가 다르면 로그인 실패
         */
        if (!passwordMatches) {

            throw invalidLoginException();
        }
        /*
         * Credential에 연결되어 있는
         * 실제 Memory Jar User를 가져온다.
         */
        return user;
    }

    /*
     * 로그인 실패 응답을 한곳에서 만든다.
     *
     * 아이디 없음 / 비밀번호 틀림을
     * 똑같은 메시지로 처리하기 위한 메서드야.
     */
    private static ResponseStatusException invalidLoginException() {

        return new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "아이디 또는 비밀번호가 올바르지 않아요."
        );
    }
}
