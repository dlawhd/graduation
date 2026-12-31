// 저금통 요청이 실패하면 서버 안내, 요청 오류, 기능별 기본 문구 순서로 선택한다.
export function jarRequestMessage(error, fallback) {
  const data = error?.response?.data;
  return data?.error?.message || data?.message || error?.message || fallback;
}
