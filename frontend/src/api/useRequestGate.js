// 화면 전환 뒤 끝난 요청이 새 화면의 결과를 덮지 않도록 한다.
import { useLayoutEffect, useMemo } from "react";
import { createRequestGate } from "./requestGate.mjs";

/** 저금통·사용자가 바뀌거나 화면이 닫히면 이전 요청의 성공·오류·로딩 변경을 함께 무효화한다. */
export function useRequestGate(scope) {
  const gate = useMemo(() => createRequestGate(), [scope]);
  useLayoutEffect(() => {
    gate.activate();
    return () => gate.invalidate();
  }, [gate]);
  return gate;
}
