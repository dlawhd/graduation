// 브라우저 저장소가 차단된 경우에도 화면이 멈추지 않게 읽기와 쓰기를 감싼다.
// 사생활 보호 설정에서는 저장소 객체를 읽는 순간에도 예외가 발생한다.
// 호출 시점에만 접근하며 계정 정보나 임시 데이터를 다른 저장소로 복사하지 않는다.
export function createStorage(resolve) {
  // 브라우저가 저장소 접근을 거부하는 경우를 처리한다.
  function run(operation, fallback) {
    try {
      return operation(resolve());
    } catch {
      return fallback;
    }
  }
  return {
    getItem: key => run(store => store.getItem(key), null),
    setItem: (key, value) => run(store => { store.setItem(key, value); return true; }, false),
    removeItem: key => run(store => { store.removeItem(key); return true; }, false),
  };
}

export const tabStorage = createStorage(() => window.sessionStorage);
export const deviceStorage = createStorage(() => window.localStorage);
