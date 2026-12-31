// 가입 아이디 입력과 중복 검사 결과를 관리한다.
import { useState } from "react";
import { checkLoginIdAvailability, getAuthErrorMessage } from "../../api/authApi";
import { useRequestGate } from "../../api/useRequestGate";

export function useSignupLoginId(setGuideMessage) {
  // 입력값이 바뀌면 이전 값으로 요청한 성공과 오류 응답을 모두 무시한다.
  const checks = useRequestGate("signup-login-id");
  // 로그인할 때 사용할 Memory Jar 아이디
  const [loginId, setLoginId] = useState("");

  /*
   * 아이디 중복 확인 상태
   *
   * idle
   * → 아직 확인하지 않음
   *
   * checking
   * → 서버에 중복 확인 요청 중
   *
   * available
   * → 사용할 수 있는 아이디
   *
   * unavailable
   * → 이미 사용 중인 아이디
   */
  const [loginIdCheckStatus, setLoginIdCheckStatus] = useState("idle");

  /*
   * 아이디 입력칸 아래에 보여줄
   * 중복 확인 결과 문구
   */
  const [loginIdCheckMessage, setLoginIdCheckMessage] = useState("");

  /*
   * 아이디 형식
   *
   * 허용:
   * - 영문 소문자
   * - 숫자
   * - 밑줄(_)
   *
   * 길이:
   * - 4~20자
   */
  const loginIdPattern =
    /^[a-z0-9_]{4,20}$/;

  const isLoginIdFormatValid =
    loginIdPattern.test(
      loginId.trim()
    );

  function handleLoginIdChange(event) {
    /*
     * 아이디 정책상 대문자를 사용하지 않으므로
     * 입력하는 순간 소문자로 바꿔준다.
     */
    const nextLoginId =
      event.target.value.toLowerCase();

    checks.begin("login");
    setLoginId(nextLoginId);

    /*
     * 매우 중요:
     *
     * 예를 들어 memory_user를 중복 확인한 뒤
     * 사용자가 memory_user2로 수정했다면
     *
     * memory_user에 대한 확인 결과를
     * 그대로 사용할 수 없다.
     *
     * 따라서 입력값이 바뀔 때마다
     * 이전 중복 확인 결과를 무효화한다.
     */
    setLoginIdCheckStatus("idle");
    setLoginIdCheckMessage("");

    setGuideMessage("");
  }

  /*
   * 아이디 중복 확인
   *
   * 사용자가 [중복 확인] 버튼을 누르면
   * 실제 Spring Boot API에 요청한다.
   */
  async function handleCheckLoginId() {
    const isCurrent = checks.begin("login");
    /*
     * 서버에 보내기 전에
     * 앞뒤 공백을 제거하고 소문자로 맞춘다.
     *
     * 예:
     *
     * "  Memory_User  "
     *        ↓
     * "memory_user"
     */
    const normalizedLoginId =
      loginId.trim().toLowerCase();

    /*
     * 아이디가 비어 있으면
     * API 요청 자체를 보내지 않는다.
     */
    if (!normalizedLoginId) {
      setLoginIdCheckStatus("idle");

      setLoginIdCheckMessage("사용할 아이디를 입력해 주세요.");

      return;
    }

    /*
     * Memory Jar 아이디 규칙
     *
     * 영문 소문자
     * 숫자
     * 밑줄(_)
     *
     * 4~20자
     */
    const loginIdPattern =
      /^[a-z0-9_]{4,20}$/;

    /*
     * 형식이 잘못된 경우에도
     * 서버까지 요청할 필요가 없다.
     */
    if (
      !loginIdPattern.test(
        normalizedLoginId
      )
    ) {
      setLoginIdCheckStatus("idle");

      setLoginIdCheckMessage("아이디는 4~20자의 영문 소문자와 숫자를 사용해 주세요. 밑줄(_)도 사용할 수 있어요.");

      return;
    }

    /*
     * 화면의 입력값도
     * 서버에 보낼 형태와 동일하게 맞춘다.
     */
    setLoginId(normalizedLoginId);

    /*
     * 요청 시작
     */
    setLoginIdCheckStatus("checking");

    setLoginIdCheckMessage("아이디를 확인하고 있어요.");

    /*
     * 이전 공통 안내 문구가 있다면 지운다.
     */
    setGuideMessage("");

    try {
      /*
       * authApi.js에서 만든 함수 호출
       *
       * 실제 요청:
       *
       * GET
       * /api/v1/auth/login-id/availability
       * ?loginId=memory_user
       */
      const result = await checkLoginIdAvailability(normalizedLoginId);
      if (!isCurrent()) return;

      /*
       * 백엔드 응답 예:
       *
       * {
       *   loginId: "memory_user",
       *   available: true
       * }
       */

      if (result?.available) {
        /*
         * 사용할 수 있는 아이디
         */
        setLoginIdCheckStatus("available");

        setLoginIdCheckMessage("사용할 수 있는 아이디예요.");

        return;
      }

      /*
       * 이미 존재하는 아이디
       */
      setLoginIdCheckStatus("unavailable");

      setLoginIdCheckMessage("이미 사용 중인 아이디예요.");
    } catch (error) {
      if (!isCurrent()) return;
      /*
       * 네트워크 오류나 서버 오류가 발생하면
       * 사용 가능한 것으로 처리하면 안 된다.
       */
      setLoginIdCheckStatus("idle");

      setLoginIdCheckMessage(
        getAuthErrorMessage(
          error,
          "아이디 중복 확인에 실패했어요. 잠시 후 다시 시도해 주세요."
        )
      );
    }
  }

  return {
    loginId, loginIdCheckStatus, isLoginIdFormatValid,
    field: { loginId, loginIdCheckStatus, loginIdCheckMessage, handleLoginIdChange, handleCheckLoginId },
  };
}
