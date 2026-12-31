// AI 작업 중 이벤트 수신과 연결 복구, 누락된 결과의 재확인을 담당한다.
import { useEffect, useRef } from "react";
import { subscribeJarDesignGenerationSocket } from "../../api/jarDesignGenerationSocketApi";

const CONNECTED_SAFETY_REFRESH_MS = 30_000;
const DISCONNECTED_FALLBACK_REFRESH_MS = 3_000;

export function useGenerationSync({ draftId, connected, subscribe, loadDraft, hasProcessingGeneration }) {
  const wasDisconnectedRef = useRef(false);
  /** 완료 이벤트는 갱신 신호로만 사용하고 실제 상태는 권한 검사가 적용된 REST 응답으로 다시 맞춘다. */
  useEffect(() => subscribeJarDesignGenerationSocket({
    subscribe,
    draftId,
    // 후보 생성 알림을 받으면 상태를 갱신한다.
    onGenerationChanged: (event) => {
      if (Number(event?.draftId) === Number(draftId)) {
        void loadDraft({ showLoading: false });
      }
    },
  }), [draftId, loadDraft, subscribe]);

  /** 연결 중 놓친 이벤트가 있을 수 있으므로 재연결 직후 한 번 서버 상태와 동기화한다. */
  useEffect(() => {
    if (!connected) {
      wasDisconnectedRef.current = true;
      return;
    }
    if (wasDisconnectedRef.current) {
      wasDisconnectedRef.current = false;
      void loadDraft({ showLoading: false });
    }
  }, [connected, loadDraft]);

  /** WebSocket이 끊기면 짧게, 연결 중이면 이벤트 유실 대비용으로만 낮은 빈도로 REST를 재확인한다. */
  useEffect(() => {
    if (!hasProcessingGeneration) return undefined;

    let cancelled = false;
    let timerId;
    const delay = connected
      ? CONNECTED_SAFETY_REFRESH_MS
      : DISCONNECTED_FALLBACK_REFRESH_MS;

    // 진행 중인 생성이 끝날 때까지 상태를 확인한다.
    async function refreshUntilFinished() {
      await loadDraft({ showLoading: false });
      if (!cancelled) {
        timerId = window.setTimeout(refreshUntilFinished, delay);
      }
    }

    timerId = window.setTimeout(refreshUntilFinished, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [connected, hasProcessingGeneration, loadDraft]);
}
