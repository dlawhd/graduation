// 계정과 저금통별로 개봉 전환을 감지하고 축하 화면과 재생 기록을 관리한다.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { tabStorage } from "../../../browserStorage.mjs";

export function useJarOpening({ jar, jarId, currentUserId }) {
  // 저금통 오픈 축하 모달 상태
  // 서버에서 JAR_OPENED 이벤트가 오면 true로 바뀌고, 화면 가운데 오픈 연출이 뜬다.
  const [jarOpenCelebrationOpen, setJarOpenCelebrationOpen] = useState(false);

  /*
   * jarOpenCelebrationOpenRef 역할
   *
   * 축하 모달이 이미 열렸는지 즉시 확인하는 기억 상자야.
   *
   * state를 useCallback 의존성에 넣지 않아도 되기 때문에
   * 모달이 열릴 때 WebSocket 연결이 새로 만들어지는 것을 막아준다.
   */
  const jarOpenCelebrationOpenRef = useRef(false);

  // 방금 받은 저금통 오픈 이벤트 정보를 저장한다.
  // 예: { jarId, eventType: "JAR_OPENED", isOpen: true, openedAt, message }
  const [jarOpenCelebrationEvent, setJarOpenCelebrationEvent] = useState(null);

  // NoteSection을 강제로 다시 그리기 위한 숫자다.
  // 저금통이 열리면 오픈 전 마스킹된 쪽지 목록을 새로 불러오게 하려고 사용한다.
  const [noteSectionRefreshKey, setNoteSectionRefreshKey] = useState(0);

  // 오픈 축하 모달을 몇 초 뒤 자동으로 닫을 때 사용할 타이머 보관함이다.
  const jarOpenCelebrationTimerRef = useRef(null);

  /*
   * previousJarOpenStateRef 역할
   *
   * REST 조회 전에는 저금통이 잠겨 있었고,
   * 새 REST 조회 후에는 열렸는지 비교하기 위한 기억 상자야.
   *
   * 예:
   * false → true
   * 이렇게 바뀌면 저금통이 방금 열렸다고 판단할 수 있다.
   */
  const previousJarOpenStateRef = useRef(null);

  /*
   * 현재 저금통의 축하 모달 확인 기록 키
   *
   * 사용자와 저금통 번호를 함께 넣기 때문에
   * 다른 저금통에서 본 기록과 섞이지 않는다.
   *
   * 예:
   * 사용자 1번의 저금통 71번
   * → memoryjar:jar-open-celebration:1:71
   *
   * 사용자 1번의 저금통 72번
   * → memoryjar:jar-open-celebration:1:72
   */
  const jarOpenCelebrationStorageKey = useMemo(() => {
    if (!currentUserId || !jarId) {
      return null;
    }

    return `memoryjar:jar-open-celebration:${currentUserId}:${Number(jarId)}`;
  }, [currentUserId, jarId]);

  /*
   * showJarOpenCelebration 역할
   *
   * WebSocket과 REST가 공통으로 사용하는
   * 저금통 오픈 축하 모달 열기 함수야.
   *
   * 중요한 규칙:
   * - 항상 현재 주소의 jarId를 사용한다.
   * - 다른 저금통의 확인 기록과 섞이지 않는다.
   * - 사용자가 실제로 닫기 전에는 확인 완료로 저장하지 않는다.
   */
  /*
   * showJarOpenCelebration 역할
   *
   * REST 조회와 WebSocket 이벤트가 공통으로 사용하는
   * 저금통 오픈 축하 모달 열기 함수야.
   */
  const showJarOpenCelebration = useCallback(
    (event = null, { replay = false } = {}) => {
      if (!currentUserId || !jarId || !jarOpenCelebrationStorageKey) {
        return;
      }

      /*
       * 모달이 이미 열려 있다면 중복으로 열지 않는다.
       *
       * state 대신 Ref를 사용해서
       * 이 함수가 불필요하게 다시 만들어지는 것도 막는다.
       */
      // 소켓이 먼저 도착해도 이 화면에서 잠긴 상태를 본 경우에만 자동 재생한다.
      if (!replay && previousJarOpenStateRef.current !== false) return;

      if (jarOpenCelebrationOpenRef.current) {
        return;
      }

      if (!replay && tabStorage.getItem(jarOpenCelebrationStorageKey) === "seen") return;

      const currentJarId = Number(jarId);

      setJarOpenCelebrationEvent({
        jarId: currentJarId,
        eventType: "JAR_OPENED",
        isOpen: true,
        openedAt: event?.openedAt ?? jar?.openAt ?? null,
        message: event?.message ?? "저금통이 열렸어요.",
      });

      /*
       * 먼저 Ref에 열림 상태를 기록한다.
       *
       * REST와 WebSocket 이벤트가 거의 동시에 들어와도
       * 두 번째 요청은 여기에서 중단된다.
       */
      jarOpenCelebrationOpenRef.current = true;

      setJarOpenCelebrationOpen(true);
    },
    [
      currentUserId,
      jarId,
      jar?.openAt,
      jarOpenCelebrationStorageKey,
    ]
  );

  /*
   * 저금통 주소가 바뀔 때
   * 이전 저금통의 축하 모달 상태를 초기화한다.
   */
  useEffect(() => {
    // 새 저금통에서는 축하 모달 표시 여부를 다시 판단한다.
    jarOpenCelebrationOpenRef.current = false;

    setJarOpenCelebrationOpen(false);
    setJarOpenCelebrationEvent(null);

    previousJarOpenStateRef.current = null;

    if (jarOpenCelebrationTimerRef.current) {
      window.clearTimeout(jarOpenCelebrationTimerRef.current);
      jarOpenCelebrationTimerRef.current = null;
    }
  }, [jarId]);

    // 소켓 이벤트를 놓쳐도 REST의 잠김 → 열림 전환을 감지한다.
    useEffect(() => {
      if (!jar || Number(jar.jarId) !== Number(jarId)) return;

      const isOpen = Boolean(jar.isOpen);
      if (isOpen && previousJarOpenStateRef.current === false) {
        showJarOpenCelebration({
          jarId: Number(jarId),
          eventType: "JAR_OPENED",
          isOpen: true,
          openedAt: jar.openAt,
          message: "저금통이 열렸어요.",
        });
        // 잠겨 있던 쪽지 목록을 열린 상태로 갱신한다.
        setNoteSectionRefreshKey((prev) => prev + 1);
      }
      previousJarOpenStateRef.current = isOpen;
    }, [
      jarId,
      jar?.jarId,
      jar?.isOpen,
      jar?.openAt,
      currentUserId,
      showJarOpenCelebration,
    ]);

  /*
   * 저금통 오픈 축하 모달 닫기
   *
   * 사용자가 모달을 확인한 기록을 저장하고
   * 화면 상태와 Ref를 모두 닫힘 상태로 맞춘다.
   */
  function handleCloseJarOpenCelebration() {
    if (jarOpenCelebrationStorageKey) {
      tabStorage.setItem(jarOpenCelebrationStorageKey, "seen");
    }

    // WebSocket과 REST의 중복 실행 방지 Ref도 닫힘으로 돌린다.
    jarOpenCelebrationOpenRef.current = false;

    // 실제 화면 모달도 닫는다.
    setJarOpenCelebrationOpen(false);

    if (jarOpenCelebrationTimerRef.current) {
      window.clearTimeout(jarOpenCelebrationTimerRef.current);
      jarOpenCelebrationTimerRef.current = null;
    }
  }

  return {
    jarOpenCelebrationOpen, jarOpenCelebrationEvent, jarOpenCelebrationTimerRef,
    showJarOpenCelebration, handleCloseJarOpenCelebration,
    noteSectionRefreshKey, setNoteSectionRefreshKey,
  };
}
