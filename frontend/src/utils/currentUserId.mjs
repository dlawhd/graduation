/*
 * 로그인 사용자 정보에서 userId만 안전하게 꺼내는 함수
 *
 * 현재 /api/v1/me 응답은 userId라는 이름으로 사용자 번호를 내려준다.
 * 혹시 나중에 id로 바뀌어도 깨지지 않도록 같이 대비한다.
 */
export function getCurrentUserId(me) {
  return me?.userId ?? me?.id ?? null;
}
