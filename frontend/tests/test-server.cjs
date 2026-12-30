// 브라우저 시험에서 사용할 로컬 페이지를 제공한다.
// 직접 실행과 일괄 실행 모두 루프백 전용 포트를 사용한다.
const host = "127.0.0.1";
const port = Number(process.env.MEMORYJAR_TEST_PORT || 5398);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("테스트 포트를 확인하세요.");
const base = "http://" + host + ":" + port;
if (process.env.TEST_BASE_URL && process.env.TEST_BASE_URL !== base) {
  throw new Error("로컬 테스트 서버와 주소가 다릅니다. MEMORYJAR_TEST_PORT를 확인하세요.");
}
exports.address = { host, port, strictPort: true };
exports.base = base;
