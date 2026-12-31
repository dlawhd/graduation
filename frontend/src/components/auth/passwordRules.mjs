// 회원가입과 비밀번호 재설정에서 같은 입력 규칙과 확인 문구를 사용한다.
const MIN_LENGTH = 8;
const MAX_LENGTH = 100;

export function checkPassword(password, passwordConfirm) {
  /*
   * 비밀번호 길이 조건
   *
   * 현재 우리가 정한 회원가입 정책:
   * 8자 이상 100자 이하
   */
  const isPasswordLengthValid =
    password.length >= MIN_LENGTH &&
    password.length <= MAX_LENGTH;

  /*
   * =========================================================
   * 비밀번호 문자 종류 검사
   * =========================================================
   *
   * Memory Jar 비밀번호는 아래 세 가지를
   * 각각 최소 1개 이상 포함해야 한다.
   *
   * 1. 영문
   * 2. 숫자
   * 3. 특수문자
   *
   * 예:
   *
   * memory123!  → 가능
   * memory123   → 특수문자가 없어서 불가능
   * memory!!!   → 숫자가 없어서 불가능
   * 12345678!   → 영문이 없어서 불가능
   */

  /*
   * 영문이 최소 1글자 들어 있는지 확인한다.
   *
   * 대문자 A-Z와 소문자 a-z 모두 인정한다.
   */
  const passwordHasLetter =
    /[A-Za-z]/.test(password);

  /*
   * 숫자가 최소 1개 들어 있는지 확인한다.
   */
  const passwordHasNumber =
    /[0-9]/.test(password);

  /*
   * 특수문자가 최소 1개 들어 있는지 확인한다.
   *
   * ASCII 특수문자 범위를 사용한다.
   *
   * 예:
   * ! @ # $ % ^ & * _ - ? 등
   *
   * 이렇게 범위를 명확하게 지정하는 이유는
   * 한글 같은 문자가 실수로
   * "특수문자"로 판정되는 것을 막기 위해서다.
   */
  const passwordHasSpecialCharacter =
    /[\x21-\x2F\x3A-\x40\x5B-\x60\x7B-\x7E]/.test(
      password
    );

  /*
   * 영문 + 숫자 + 특수문자를
   * 모두 최소 1개 이상 포함했는지 확인한다.
   *
   * 세 조건 중 하나라도 false라면
   * 전체 결과도 false가 된다.
   */
  const isPasswordRequiredCharactersValid =
    passwordHasLetter &&
    passwordHasNumber &&
    passwordHasSpecialCharacter;

  /*
   * 비밀번호 최종 검사.
   *
   * 아래 두 조건을 모두 만족해야 한다.
   *
   * 1. 8~100자
   * 2. 영문 + 숫자 + 특수문자 각각 최소 1개
   */
  const isPasswordValid =
    isPasswordLengthValid &&
    isPasswordRequiredCharactersValid;

  /*
   * 비밀번호 확인까지 입력했고
   * 두 비밀번호가 같은지 확인한다.
   */
  const isPasswordMatched =
    Boolean(passwordConfirm) &&
    password === passwordConfirm;

  /*
   * 기존 화면에서 빨간 오류를 보여줄 때
   * 사용하는 값도 그대로 유지한다.
   */
  const passwordMismatch =
    Boolean(password) &&
    Boolean(passwordConfirm) &&
    !isPasswordMatched;

  return {
    isPasswordLengthValid, passwordHasLetter, passwordHasNumber,
    passwordHasSpecialCharacter, isPasswordValid, isPasswordMatched, passwordMismatch,
  };
}
