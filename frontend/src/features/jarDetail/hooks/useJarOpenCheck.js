// 개봉 시각에 맞춰 저금통의 최신 상태를 확인한다.
import { useEffect } from "react";

// 접근 권한을 잃은 경우는 기존 오류 처리로 넘겨 화면에 이전 데이터가 남지 않게 한다.
export function isTemporaryOpenFailure(error) {
  const status = error?.response?.status;
  return !status || status === 408 || status === 429 || status >= 500;
}

/** 기기 시각은 재조회 예약에만 사용한다. 열림 여부와 쪽지 공개는 서버가 결정한다. */
export function useJarOpenCheck(openTime, refresh) {
  // 화면 상태가 달라지면 이전에 예약한 타이머를 정리한다.
  useEffect(() => {
    if (!Number.isFinite(openTime)) return;
    let stopped = false;
    let timer;
    // 다음 개봉 상태 확인을 예약한다.
    function schedule(retry = false) {
      const remaining = openTime - Date.now();
      // 브라우저의 최대 타이머 길이보다 먼 날짜는 나눠서 기다린다.
      const delay = remaining > 0 ? Math.min(remaining + 500, 2147000000) : retry ? 5000 : 500;
      timer = window.setTimeout(async () => {
        if (Date.now() >= openTime) await refresh();
        if (!stopped) schedule(true);
      }, delay);
    }

    // 포커스 복귀와 재접속은 두 화면 모두 useUserStateRefresh가 처리한다.
    schedule();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [openTime, refresh]);
}
