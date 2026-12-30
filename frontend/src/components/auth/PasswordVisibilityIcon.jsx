// 눈 아이콘 모양을 바꿔준다.
/*
 * PasswordVisibilityIcon 역할
 *
 * 비밀번호가 현재 보이는 상태인지에 따라
 * 눈 아이콘 모양을 바꿔준다.
 */
export default function PasswordVisibilityIcon({
  visible,
}) {
  /*
   * 비밀번호가 보이는 상태
   * → 눈에 사선이 있는 아이콘
   */
  if (visible) {
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 3l18 18" />
        <path d="M10.6 10.7a2 2 0 0 0 2.7 2.7" />
        <path d="M9.9 4.2A10.7 10.7 0 0 1 12 4c6.5 0 9.5 8 9.5 8a15 15 0 0 1-2.1 3.3" />
        <path d="M6.6 6.6C3.8 8.4 2.5 12 2.5 12S5.5 20 12 20a9.8 9.8 0 0 0 4-.8" />
      </svg>
    );
  }

  /*
   * 비밀번호가 숨겨진 상태
   * → 일반 눈 아이콘
   */
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.5 12S5.5 4 12 4s9.5 8 9.5 8-3 8-9.5 8-9.5-8-9.5-8Z" />
      <circle
        cx="12"
        cy="12"
        r="2.5"
      />
    </svg>
  );
}
