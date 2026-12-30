// 화면을 불러오지 못했을 때 복구를 시도하고 대체 안내를 표시한다.
import { Component, lazy } from "react";

// 일시적인 전송 실패에만 한 번 더 요청한다. 자동 새로고침은 작성 중인 작업을 잃을 수 있다.
export function lazyPage(load) {
  return lazy(async () => {
    try {
      return await load();
    } catch (error) {
      if (!/dynamically imported module|module script|importing a module|preload CSS|loading chunk/i.test(error?.message)) throw error;
      await new Promise(resolve => setTimeout(resolve, 700));
      return load();
    }
  });
}

/** 화면을 그리던 중 오류가 나도 사용자가 복구 방법을 고를 수 있게 한다. */
export default class RecoveryBoundary extends Component {
  state = { failed: false };

  // 자식 화면의 오류를 복구 화면에 필요한 상태로 바꾼다.
  static getDerivedStateFromError() {
    return { failed: true };
  }

  // 현재 설정에 맞게 화면 요소를 구성한다.
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section role="alert" className="mx-auto my-12 max-w-md rounded-3xl bg-white p-7 text-center text-emerald-950 shadow-sm">
        <h1 className="text-xl font-bold">화면을 불러오지 못했어요</h1>
        <p className="mt-3 leading-relaxed">인터넷 연결을 확인하고 다시 불러와 주세요. 저장이 끝나지 않은 내용은 사라질 수 있어요.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" className="rounded-full bg-emerald-800 px-5 py-3 font-bold text-white"
            onClick={() => window.location.reload()}>다시 불러오기</button>
          <a className="rounded-full bg-emerald-50 px-5 py-3 font-bold" href="/">홈으로 돌아가기</a>
        </div>
      </section>
    );
  }
}
