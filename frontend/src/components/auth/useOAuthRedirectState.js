// 소셜 로그인으로 이동한 뒤 되돌아왔을 때 버튼 상태를 복원한다.
import { useEffect, useState } from "react";

/** 소셜 로그인 화면으로 이동 중인 버튼 상태를 관리한다. */
export function useOAuthRedirectState() {
  const [redirectingProvider, setRedirectingProvider] = useState(null);

  // pageshow 이벤트에 맞춰 화면 상태를 갱신한다.
  useEffect(() => {
    // 이전 화면으로 복귀하면 소셜 로그인 이동 상태를 정리한다.
    function handlePageShow(event) {
      // 뒤로가기로 복원된 화면에는 인증 화면으로 떠나기 직전의 로딩 상태가 남아 있다.
      if (event.persisted) {
        setRedirectingProvider(null);
      }
    }

    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  return [redirectingProvider, setRedirectingProvider];
}
