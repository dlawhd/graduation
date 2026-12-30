// 채팅 기록과 새 메시지를 표시하며 연결 상태에 따라 수신 방식을 바꾼다.
// src/pages/JarChatPanel.jsx
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  getChatMessages,
  getChatUnreadCount,
  getNewChatMessages,
  markChatAsRead,
  sendChatMessage,
} from "../api/chatApi";
import {
  subscribeChatSocket,
} from "../api/chatSocketApi";

import {
  useStompClient,
} from "../realtime/StompClientProvider";

/*
 * JarChatPanel 역할
 *
 * 저금통 상세 화면 안에서 보여줄 채팅 패널이야.
 *
 * 쉽게 말하면:
 * - 처음 들어오면 REST API로 기존 채팅 목록을 불러오고
 * - WebSocket으로 새 메시지를 실시간으로 받고
 * - 메시지를 보낼 때 REST 저장 응답으로 성공을 확인하고
 * - WebSocket 연결이 실패하면 기존 Polling 방식으로 새 메시지를 확인하고
 * - 마지막으로 본 메시지를 읽음 처리하고
 * - unreadCount도 보여줘.
 *
 * 핵심:
 * - 기존 메시지 조회는 REST
 * - 새 메시지 실시간 수신은 WebSocket
 * - WebSocket 실패 시 Polling fallback
 */

// 처음 가져올 메시지 개수
const DEFAULT_LIMIT = 30;

// 새 메시지 확인 주기
// 3000ms = 3초
const POLLING_INTERVAL_MS = 3000;

/*
 * 채팅 시간을 화면에 보기 좋게 바꾸는 함수
 */
function formatChatTime(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleString("ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/*
 * 메시지 배열을 안전하게 정리하는 함수
 *
 * 서버가 혹시 items를 안 내려줘도 화면이 터지지 않게 해준다.
 */
function normalizeMessageItems(payload) {
  if (!payload) return [];

  if (Array.isArray(payload)) {
    return payload;
  }

  if (Array.isArray(payload.items)) {
    return payload.items;
  }

  return [];
}

/*
 * 메시지 목록에서 가장 마지막 messageId 찾기
 *
 * Polling에서 afterMessageId로 사용한다.
 */
function getLastMessageId(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    return null;
  }

  return messages[messages.length - 1]?.messageId ?? null;
}

/*
 * 메시지 목록에서 중복 messageId를 제거해서 합치는 함수
 *
 * 왜 필요하냐면?
 * - Polling 중에 같은 메시지가 다시 들어올 수도 있고
 * - 이전 메시지 더 보기와 기존 목록이 겹칠 수도 있어.
 *
 * messageId 기준으로 중복을 제거한다.
 */
function mergeUniqueMessages(oldMessages, newMessages) {
  const map = new Map();

  [...oldMessages, ...newMessages].forEach((message) => {
    if (!message?.messageId) return;
    map.set(message.messageId, message);
  });

  return Array.from(map.values()).sort((a, b) => a.messageId - b.messageId);
}

/*
 * 첫 번째 안 읽은 메시지가 현재 화면에 있는지 확인한다.
 *
 * 서버가 firstUnreadMessageId를 내려줘도
 * 현재 messages 안에 해당 메시지가 없으면 바로 스크롤할 수 없다.
 */
function hasMessageById(messages, messageId) {
  if (!messageId) return false;

  return messages.some((message) => Number(message.messageId) === Number(messageId));
}

/*
 * WebSocket으로 받은 메시지를 화면에서 쓰기 좋은 모양으로 바꿔주는 함수
 *
 * WebSocket 응답에는 mine 값이 없을 수 있다.
 * 그래서 senderId와 현재 로그인한 사용자 ID를 비교해서
 * "내가 보낸 메시지인지"를 프론트에서 계산한다.
 */
function normalizeSocketMessage(message, currentUserId) {
  if (!message) return null;

  return {
    ...message,

    // 내가 보낸 메시지면 오른쪽에 보여주기 위해 true로 만든다.
    mine:
      currentUserId != null &&
      Number(message.senderId) === Number(currentUserId),
  };
}

/*
 * 채팅 내용 입력값이 "공백만 있는지" 확인하는 함수
 *
 * 주의:
 * - 실제로 서버에 보낼 때는 trim한 값을 보내지 않는다.
 * - 사용자가 입력한 원본 content를 그대로 보낸다.
 * - 이 함수는 전송 가능 여부만 판단한다.
 */
function isBlankMessage(value) {
  return typeof value !== "string" || value.trim().length === 0;
}

// 채팅 내역과 새 메시지를 한 대화창에서 관리한다.
export default function JarChatPanel({ jarId, currentUserId, embedded = false }) {

  // 앱 전체가 공유하는 연결 상태, 구독 함수, 전송 함수를 사용한다.
  const {
    connected: webSocketConnected,
    subscribe,
  } = useStompClient();

  // 채팅 메시지 목록
  const [messages, setMessages] = useState([]);

  // 처음 메시지 불러오는 중인지
  const [loading, setLoading] = useState(false);

  // 이전 메시지 더 불러오는 중인지
  const [loadingMore, setLoadingMore] = useState(false);

  // 메시지 보내는 중인지
  const [sending, setSending] = useState(false);

  // 에러 문구
  const [error, setError] = useState("");

  // 입력창 값
  const [draft, setDraft] = useState("");

  // 이전 메시지가 더 있는지
  const [hasNext, setHasNext] = useState(false);

  // 이전 메시지 더 보기용 커서
  const [nextBeforeMessageId, setNextBeforeMessageId] = useState(null);

  // 이후 메시지가 더 있는지
  // 첫 안 읽은 메시지부터 30개만 가져온 경우,
  // 그 뒤에 이어지는 메시지가 더 있을 수 있다.
  const [hasNewer, setHasNewer] = useState(false);
  const [showNewMessages, setShowNewMessages] = useState(false);

  // 이후 메시지 더 불러오는 중인지
  const [loadingNewer, setLoadingNewer] = useState(false);

  // 안 읽은 메시지 개수
  const [unreadCount, setUnreadCount] = useState(0);

  // 첫 번째 안 읽은 메시지 ID
  // 채팅방을 처음 열 때 이 메시지 위치로 이동하기 위해 사용한다.
  const [firstUnreadMessageId, setFirstUnreadMessageId] = useState(null);

  // 아직 서버에 읽음 처리하지 않은 메시지 ID
  // 먼저 첫 번째 안 읽은 메시지를 보여준 뒤, 화면 이동이 끝나면 읽음 처리한다.
  const pendingReadMessageIdRef = useRef(null);

  // 첫 번째 안 읽은 메시지 위치로 이미 이동했는지 기억한다.
  // 새 메시지가 올 때마다 계속 첫 안 읽은 메시지로 튀는 것을 막기 위해 사용한다.
  const unreadInitialScrollDoneRef = useRef(false);

  // messageId별 DOM을 저장하는 ref
  // 특정 메시지 위치로 스크롤하기 위해 사용한다.
  const messageElementRefs = useRef({});

  // 채팅 메시지 영역 DOM 참조
  const scrollBoxRef = useRef(null);

  // Polling에서 최신 messageId를 안정적으로 쓰기 위한 ref
  // 소켓에서 받은 최고 ID와 분리한다. REST로 빠짐없이 조회한 범위만 커서로 사용한다.
  const historyCursorRef = useRef(null);
  const newerRequestRef = useRef(false);
  const pendingSendRef = useRef(null);
  const sendingRef = useRef(false);
  const initialLoadingRef = useRef(true);
  const activeJarRef = useRef(jarId);
  const catchUpRef = useRef(null);
  activeJarRef.current = jarId;

  // 이전 메시지 더 보기 중에는 아래로 자동 스크롤하면 안 되므로 구분용 ref
  const shouldScrollToBottomRef = useRef(true);
  const lastDisplayedMessageId = useRef(null);

  // 더보기로 메시지를 붙인 뒤 이동해야 할 메시지 ID
  // 예: 30번 아래에 31~60번을 붙이면, 맨 아래 60번이 아니라 31번으로 이동해야 한다.
  const pendingScrollMessageIdRef = useRef(null);

  /*
   * 마지막 messageId ref 갱신
   *
   * messages가 바뀔 때마다 마지막 메시지 ID를 저장해둔다.
   * setInterval 안에서는 state가 오래된 값으로 잡힐 수 있어서 ref를 같이 쓴다.
   */
  // 현재 구현에서는 최고 표시 ID 대신 REST 조회 범위의 historyCursorRef를 갱신한다.

  /*
   * 채팅창 맨 아래로 이동
   */
  /** 메시지 추가 전의 위치를 기준으로 따라갈지 결정한다. 소켓과 REST에 같은 기준을 적용한다. */
  const isNearBottom = useCallback(() => {
    const box = scrollBoxRef.current;
    return !box || box.scrollHeight - box.clientHeight - box.scrollTop <= 64;
  }, []);

  // 새 메시지 도착 전 스크롤 위치를 확인한다.
  const prepareIncomingScroll = useCallback((incoming) => {
    if (isNearBottom()) return;
    shouldScrollToBottomRef.current = false;
    if (Number(getLastMessageId(incoming)) > Number(lastDisplayedMessageId.current)) {
      setShowNewMessages(true);
    }
  }, [isNearBottom]);

  // 최신 메시지가 보이도록 아래로 이동한다.
  const scrollToBottom = useCallback(() => {
    const box = scrollBoxRef.current;

    if (!box) return;

    box.scrollTop = box.scrollHeight;
    setShowNewMessages(false);
  }, []);

  /*
   * 특정 메시지 위치로 이동
   *
   * 첫 번째 안 읽은 메시지 ID가 있으면
   * 채팅방을 열 때 그 메시지를 기준으로 화면을 보여준다.
   */
  const scrollToMessage = useCallback((messageId, block = "center") => {
    const target = messageElementRefs.current[messageId];

    if (!target) {
      scrollToBottom();
      return;
    }

    target.scrollIntoView({
      behavior: "auto",

      // center: 첫 안 읽은 메시지를 화면 가운데에 보여줄 때 사용
      // start: 더보기 후 바로 다음 메시지부터 이어서 보여줄 때 사용
      block,
    });
  }, [scrollToBottom]);

  /*
   * 메시지가 바뀌면 필요할 때만 아래로 이동
   *
   * - 처음 조회
   * - 새 메시지 도착
   * - 내가 메시지 보냄
   *
   * 이런 경우에는 아래로 이동하는 게 자연스러워.
   *
   * 하지만 "이전 메시지 더 보기"는 위쪽에 메시지를 붙이는 거라
   * 아래로 이동하면 사용자가 보던 위치가 튀어버려.
   */
  useLayoutEffect(() => {
    lastDisplayedMessageId.current = getLastMessageId(messages);
    // 로딩 중에는 아직 메시지 DOM이 없을 수 있으므로 스크롤하지 않는다.
    if (loading) return;

    /*
     * 이후 채팅 더 보기로 새 메시지를 붙인 직후에는
     * 맨 아래로 보내지 않고, 새로 붙은 첫 메시지 위치로 이동한다.
     *
     * 예:
     * 현재 화면에 1~30번이 있음
     * 이후 채팅 더 보기 클릭
     * 31~60번이 새로 붙음
     *
     * 이때 60번으로 가면 안 되고,
     * 사용자가 이어서 읽을 수 있게 31번으로 이동해야 한다.
     */
    const pendingScrollMessageId = pendingScrollMessageIdRef.current;

    if (
      pendingScrollMessageId &&
      hasMessageById(messages, pendingScrollMessageId)
    ) {
      // 한 번 이동했으면 같은 위치로 또 이동하지 않도록 비운다.
      pendingScrollMessageIdRef.current = null;

      // 다음 새 메시지나 전송 메시지에서는 다시 아래 이동이 가능하도록 복구한다.
      shouldScrollToBottomRef.current = true;

      // 메시지 DOM이 화면에 그려진 다음 31번 위치로 이동한다.
      scrollToMessage(pendingScrollMessageId, "start");

      return;
    }

    /*
     * 이전 메시지 더 보기처럼 스크롤을 유지해야 하는 상황이면
     * 여기서 아래 이동을 막고 끝낸다.
     */
    if (!shouldScrollToBottomRef.current) {
      shouldScrollToBottomRef.current = true;
      return;
    }

    /*
     * 첫 번째 안 읽은 메시지가 있으면 그 메시지 위치로 먼저 이동한다.
     *
     * 기존에는 채팅방을 열자마자 항상 맨 아래로 이동했지만,
     * 이제는 안 읽은 메시지가 있으면 첫 안 읽은 메시지를 기준으로 보여준다.
     */
    if (
      firstUnreadMessageId &&
      !unreadInitialScrollDoneRef.current &&
      hasMessageById(messages, firstUnreadMessageId)
    ) {
      unreadInitialScrollDoneRef.current = true;

      scrollToMessage(firstUnreadMessageId);
      return;
    }

    // 메시지가 추가되기 전에 하단 근처에 있었던 경우만 따라간다.
    scrollToBottom();
  }, [messages, firstUnreadMessageId, loading, scrollToBottom, scrollToMessage]);

  /*
   * unread count 불러오기
   */
  const loadUnreadCount = useCallback(async () => {
    if (!jarId) return;

    try {
      const data = await getChatUnreadCount(jarId);
      setUnreadCount(Number(data?.unreadCount || 0));
    } catch (e) {
      // unread는 화면 핵심 기능은 아니므로 실패해도 조용히 0으로 둔다.
      setUnreadCount(0);
    }
  }, [jarId]);

  /*
   * 첫 번째 안 읽은 메시지 위치로 이동한 뒤 읽음 처리
   *
   * 순서가 중요하다.
   * 1. 먼저 첫 번째 안 읽은 메시지 위치로 화면을 보여준다.
   * 2. 그 다음 현재 불러온 마지막 메시지까지 읽음 처리한다.
   */
  useEffect(() => {
    if (loading) return;
    if (!jarId || !firstUnreadMessageId) return;
    if (!hasMessageById(messages, firstUnreadMessageId)) return;

    const targetReadMessageId = pendingReadMessageIdRef.current;

    if (!targetReadMessageId) return;

    pendingReadMessageIdRef.current = null;

    window.requestAnimationFrame(() => {
      markChatAsRead(jarId, targetReadMessageId)
        .then(loadUnreadCount)
        .catch(() => {
          // 읽음 처리 실패해도 채팅 화면 자체는 유지한다.
        });
    });
  }, [jarId, messages, firstUnreadMessageId, loading, loadUnreadCount]);

  /*
   * 마지막 메시지까지 읽음 처리
   */
  const markLatestMessageAsRead = useCallback(
    async (targetMessages) => {
      if (!jarId) return;

      const lastMessageId = getLastMessageId(targetMessages);

      if (!lastMessageId) return;

      try {
        await markChatAsRead(jarId, lastMessageId);
        await loadUnreadCount();
      } catch (e) {
        // 읽음 처리가 실패해도 채팅 화면 자체는 유지한다.
      }
    },
    [jarId, loadUnreadCount]
  );

  /*
   * 처음 채팅 목록 불러오기
   */
  const loadInitialMessages = useCallback(async () => {
    if (!jarId) return;
    initialLoadingRef.current = true;

    try {
      setLoading(true);
      setError("");

      const data = await getChatMessages(jarId, {
        limit: DEFAULT_LIMIT,
      });
      if (activeJarRef.current !== jarId) return;

      const items = normalizeMessageItems(data);

      const firstUnreadId = data?.firstUnreadMessageId ?? null;
      const lastMessageId = getLastMessageId(items);
      historyCursorRef.current = lastMessageId;

      setMessages(items);
      setShowNewMessages(false);
      setHasNext(Boolean(data?.hasNext));
      setNextBeforeMessageId(data?.nextBeforeMessageId ?? null);
      setFirstUnreadMessageId(firstUnreadId);

      /*
       * 첫 번째 안 읽은 메시지부터 가져왔는데
       * 가져온 개수가 DEFAULT_LIMIT와 같으면
       * 뒤에 이어지는 메시지가 더 있을 수 있다.
       *
       * 예:
       * - 안 읽은 메시지 58개
       * - 처음 30개만 조회
       * - 나머지 28개를 아래쪽에서 더 불러와야 함
       */
      setHasNewer(Boolean(firstUnreadId) && items.length >= DEFAULT_LIMIT);

      /*
       * 안 읽은 메시지가 있으면 바로 맨 아래로 보내지 않는다.
       * 먼저 첫 번째 안 읽은 메시지 위치로 이동하게 둔다.
       */
      if (firstUnreadId && hasMessageById(items, firstUnreadId)) {
        shouldScrollToBottomRef.current = true;
        unreadInitialScrollDoneRef.current = false;
        pendingReadMessageIdRef.current = lastMessageId;
      } else {
        shouldScrollToBottomRef.current = true;
        await markLatestMessageAsRead(items);
      }

      await loadUnreadCount();
    } catch (e) {
      if (activeJarRef.current !== jarId) return;
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "채팅을 불러오지 못했어요.";

      setError(serverMessage);
      setMessages([]);
      setHasNext(false);
      setNextBeforeMessageId(null);
    } finally {
      if (activeJarRef.current === jarId) {
        initialLoadingRef.current = false;
        setLoading(false);
      }
    }
  }, [jarId, loadUnreadCount, markLatestMessageAsRead]);

  /*
   * jarId가 바뀌면 채팅 목록 새로 불러오기
   *
   * 다른 저금통 채팅방으로 이동할 때
   * 이전 저금통의 메시지, unread 표시, 스크롤 위치 정보가 남아 있으면 안 된다.
   *
   * 그래서 jarId가 바뀔 때마다 채팅 관련 상태를 깨끗하게 초기화한 뒤
   * 새 저금통의 채팅 목록을 다시 불러온다.
   */
  useEffect(() => {
    // 이전 저금통의 채팅 메시지를 비운다.
    setMessages([]);
    historyCursorRef.current = null;
    setShowNewMessages(false);
    pendingSendRef.current = null;

    // 입력창에 남아 있던 글을 비운다.
    setDraft("");

    // 이전 에러 메시지를 비운다.
    setError("");

    // 안 읽은 메시지 개수를 초기화한다.
    setUnreadCount(0);

    // 첫 번째 안 읽은 메시지 표시를 초기화한다.
    setFirstUnreadMessageId(null);

    // 아직 읽음 처리 대기 중이던 메시지 ID를 초기화한다.
    pendingReadMessageIdRef.current = null;

    // 첫 안 읽은 메시지로 이동했는지 여부를 초기화한다.
    unreadInitialScrollDoneRef.current = false;

    // 이전 채팅방의 메시지 DOM 위치 정보를 비운다.
    messageElementRefs.current = {};

    // 이전 메시지 더 보기 상태를 초기화한다.
    setHasNext(false);

    // 이전 메시지 더 보기 커서를 초기화한다.
    setNextBeforeMessageId(null);

    // 이후 메시지 더 보기 상태를 초기화한다.
    setHasNewer(false);

    // 이후 메시지 로딩 상태를 초기화한다.
    setLoadingNewer(false);

    // 더보기 후 이동해야 했던 메시지 위치도 초기화한다.
    pendingScrollMessageIdRef.current = null;

    // 새 jarId 기준으로 채팅 목록을 다시 불러온다.
    loadInitialMessages();
  }, [jarId, loadInitialMessages]);

  /*
   * 채팅 topic 구독
   *
   * 공용 STOMP 연결은 App 전체에서 한 번만 유지한다.
   *
   * 채팅 패널이 화면에 있는 동안:
   * - 현재 저금통의 채팅 topic을 구독하고
   * - 새 메시지를 실시간으로 받는다.
   *
   * 채팅 패널이 사라지면:
   * - 전체 WebSocket 연결은 유지하고
   * - 채팅 topic만 구독 해제한다.
   */
  useEffect(() => {
    if (
      !jarId ||
      currentUserId == null
    ) {
      return;
    }

    const unsubscribe =
      subscribeChatSocket({
        subscribe,
        jarId,

        // 실시간으로 받은 메시지를 목록에 반영한다.
        onMessageReceived: (message) => {
          const normalizedMessage =
            normalizeSocketMessage(
              message,
              currentUserId
            );

          if (!normalizedMessage) {
            return;
          }

          prepareIncomingScroll([normalizedMessage]);

          setMessages((prev) => {
            return mergeUniqueMessages(
              prev,
              [normalizedMessage]
            );
          });
          catchUpRef.current?.();

          /*
           * live 메시지의 최고 ID로 커서를 올리면 중간 이력을 건너뛴다.
           * 소켓은 화면 반영만 하고, REST 보충 조회가 읽음 위치를 결정한다.
           */
          /*
           * 읽음 처리 실패해도
           * 채팅 화면은 유지한다.
           */
        },

        // 실시간 연결 오류를 처리한다.
        onError: () => {
          /*
           * 공용 connected 상태가 false가 되면
           * 기존 Polling이 자동으로 다시 동작한다.
           */
        },
      });

    /*
     * 채팅 모달을 닫으면
     * 전체 연결이 아니라 채팅 topic만 해제한다.
     */
    return unsubscribe;
  }, [
    jarId,
    currentUserId,
    loadUnreadCount,
    subscribe,
    prepareIncomingScroll,
  ]);

  /*
   * 이전 메시지 더 보기
   */
  const handleLoadMore = async () => {
    if (!jarId || !hasNext || !nextBeforeMessageId || loadingMore) return;

    try {
      setLoadingMore(true);
      setError("");

      // 이전 메시지를 붙일 때는 화면을 아래로 자동 이동하지 않는다.
      shouldScrollToBottomRef.current = false;

      const data = await getChatMessages(jarId, {
        beforeMessageId: nextBeforeMessageId,
        limit: DEFAULT_LIMIT,
      });

      const olderItems = normalizeMessageItems(data);

      setMessages((prev) => mergeUniqueMessages(olderItems, prev));
      setHasNext(Boolean(data?.hasNext));
      setNextBeforeMessageId(data?.nextBeforeMessageId ?? null);
    } catch (e) {
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "이전 채팅을 불러오지 못했어요.";

      setError(serverMessage);
    } finally {
      setLoadingMore(false);
    }
  };

  /*
   * 이후 메시지 더 보기
   *
   * 첫 번째 안 읽은 메시지부터 채팅방을 열면,
   * 처음에는 DEFAULT_LIMIT 개수만 내려온다.
   *
   * 예:
   * - 안 읽은 메시지 58개
   * - 처음 30개 표시
   * - 아래로 내려가면 나머지 28개를 가져와야 함
   *
   * 이 함수는 현재 화면의 마지막 messageId 이후 메시지를 가져온다.
   */
  const handleLoadNewer = async () => {
    if (!jarId || !hasNewer || loadingNewer || newerRequestRef.current) return;

    const afterMessageId = historyCursorRef.current;

    if (!afterMessageId) {
      setHasNewer(false);
      return;
    }

    try {
      newerRequestRef.current = true;
      setLoadingNewer(true);
      setError("");

      const data = await getNewChatMessages(jarId, {
        afterMessageId,
        limit: DEFAULT_LIMIT,
      });

      const newerItems = normalizeMessageItems(data);
      if (activeJarRef.current !== jarId) return;

      if (newerItems.length === 0) {
        setHasNewer(false);
        return;
      }

      /*
       * 이후 메시지를 붙인 뒤에는 맨 아래로 보내면 안 된다.
       *
       * 예: 현재 1~30번을 보고 있고, 이후 메시지 31~60번을 가져왔다면
       * 사용자가 이어서 읽을 수 있게 31번 위치로 이동해야 한다.
       */
      const firstNewerMessageId = newerItems[0]?.messageId ?? null;

      if (firstNewerMessageId) {
        pendingScrollMessageIdRef.current = firstNewerMessageId;
        shouldScrollToBottomRef.current = false;
      }

      setMessages((prev) => mergeUniqueMessages(prev, newerItems));
      /*
       * 이번에도 DEFAULT_LIMIT만큼 꽉 차서 왔다면
       * 뒤에 더 있을 수 있다.
       *
       * 28개처럼 limit보다 적게 오면
       * 이제 뒤에 더 없다고 본다.
       */
      setHasNewer(Boolean(data?.hasNext));

      const newestMessageId = getLastMessageId(newerItems);
      if (newestMessageId) historyCursorRef.current = newestMessageId;

      if (newestMessageId) {
        await markChatAsRead(jarId, newestMessageId);
        await loadUnreadCount();
      }
    } catch (e) {
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "이후 채팅을 불러오지 못했어요.";

      setError(serverMessage);
    } finally {
      newerRequestRef.current = false;
      setLoadingNewer(false);
    }
  };


  /*
   * 메시지 보내기
   *
   * 연결 상태와 무관하게 REST로 저장 성공을 확인한다.
   * 서버의 WebSocket 방송과 저장 응답은 messageId로 합쳐 한 번만 표시한다.
   * 응답이 유실되면 같은 전송 식별자로 재시도해 중복 저장을 막는다.
   */
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!jarId || sendingRef.current) return;

    // 공백만 있는 메시지는 화면에서 먼저 막는다.
    if (isBlankMessage(draft)) {
      setError("채팅 내용을 입력해 주세요.");
      return;
    }

    const originalContent = draft;
    // 저장 응답이 유실된 경우에는 같은 키로 재시도한다. 내용을 수정하면 새 전송으로 구분한다.
    if (pendingSendRef.current?.content !== originalContent) {
      pendingSendRef.current = { content: originalContent,
        requestId: globalThis.crypto?.randomUUID?.() || `chat_${Date.now()}_${Math.random().toString(36).slice(2)}` };
    }
    let confirmed = false;
    sendingRef.current = true;

    try {
      setSending(true);
      setError("");

      // 입력창은 먼저 비워서 사용자가 답답하지 않게 한다.
      setDraft("");

      /*
       * WebSocket publish 자체는 DB 저장 성공을 알려주지 않는다.
       * REST 응답을 기다리고 방송은 실시간 수신용으로만 사용한다.
       */
      const savedMessage = await sendChatMessage(
        jarId,
        originalContent,
        pendingSendRef.current.requestId
      );
      confirmed = true;
      pendingSendRef.current = null;
      if (activeJarRef.current !== jarId) return;

      const normalizedMessage = {
        ...savedMessage,
        mine: true,
      };

      prepareIncomingScroll([normalizedMessage]);

      setMessages((prev) =>
        mergeUniqueMessages(prev, [normalizedMessage])
      );
      catchUpRef.current?.();

      /*
       * 내 전송 ID로 읽음 위치를 뛰어넘으면 아직 조회하지 않은 상대 메시지가 읽음 처리된다.
       * 연속된 REST 보충 조회에서만 읽음 위치를 갱신하고 여기서는 개수만 확인한다.
       */
      await loadUnreadCount();
    } catch (e) {
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "채팅을 보내지 못했어요.";

      setError(!e?.response || e.response.status >= 500
        ? "전송 결과를 확인하지 못했어요. 같은 내용으로 다시 보내도 중복 저장되지 않아요."
        : serverMessage);

      // 실패하면 사용자가 다시 보낼 수 있도록 입력값을 복구한다.
      if (!confirmed) setDraft(originalContent);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  /*
   * Polling으로 새 메시지 확인
   *
   * jarId가 있으면 3초마다 새 메시지를 확인한다.
   */
  useEffect(() => {
    if (!jarId) return;

    // 소켓 연결 중에도 보충 조회한다. 재연결 구간이나 미조회 페이지의 누락을 회복한다.

    let stopped = false;

    // 실시간 연결을 쓸 수 없을 때 새 메시지를 주기적으로 조회한다.
    async function pollNewMessages() {
      if (newerRequestRef.current || initialLoadingRef.current) return;
      const afterMessageId = historyCursorRef.current;

      // 메시지가 하나도 없는 상태에서 WebSocket이 실패했다면
      // 새 메시지 여부를 확인하기 위해 전체 목록을 다시 불러온다.
      if (!afterMessageId) {
        await loadInitialMessages();
        return;
      }

      try {
        newerRequestRef.current = true;
        const data = await getNewChatMessages(jarId, {
          afterMessageId,
          limit: DEFAULT_LIMIT,
        });

        if (stopped) return;

        const newItems = normalizeMessageItems(data);
        setHasNewer(Boolean(data?.hasNext));

        if (newItems.length === 0) {
          return;
        }

        prepareIncomingScroll(newItems);

        setMessages((prev) => {
          return mergeUniqueMessages(prev, newItems);
        });

        const newestMessageId = getLastMessageId(newItems);
        if (newestMessageId) historyCursorRef.current = newestMessageId;

        if (newestMessageId) {
          await markChatAsRead(jarId, newestMessageId);
          await loadUnreadCount();
        }
      } catch (e) {
        // Polling 실패는 화면을 깨지 않도록 조용히 둔다.
        // 필요하면 나중에 작은 상태 표시만 추가하면 된다.
      } finally {
        newerRequestRef.current = false;
      }
    }

    catchUpRef.current = pollNewMessages;
    pollNewMessages();
    // 연결 중에는 실시간 수신 때 즉시 보충하고 10초마다 안전망 조회만 한다.
    const timerId = window.setInterval(pollNewMessages, webSocketConnected ? 10_000 : POLLING_INTERVAL_MS);

    return () => {
      stopped = true;
      if (catchUpRef.current === pollNewMessages) catchUpRef.current = null;
      window.clearInterval(timerId);
    };
  }, [jarId, webSocketConnected, loadInitialMessages, loadUnreadCount, prepareIncomingScroll]);

  /*
   * 전송 버튼 활성화 여부
   */
  const canSend = useMemo(() => {
    return !sending && !isBlankMessage(draft);
  }, [draft, sending]);

  return (
    <section className={`flex min-h-0 flex-col bg-white ${embedded ? "flex-1" : "h-[min(720px,85dvh)] overflow-hidden rounded-2xl border border-slate-200"}`}>
      {/* 상단 제목 영역 */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2">
        <div>
          {!embedded && <h2 className="text-lg font-bold text-slate-900">
            저금통 채팅
          </h2>}
          <p role="status" className="text-xs leading-5 text-slate-600">
            {webSocketConnected
              ? "실시간으로 새 메시지를 받아요."
              : "새 메시지를 주기적으로 확인하고 있어요."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <span className="rounded-full bg-rose-500 px-3 py-1 text-xs font-black text-white">
              안 읽음 {unreadCount}
            </span>
          )}

          <button
            type="button"
            onClick={loadInitialMessages}
            disabled={loading}
            className="min-h-11 rounded-xl px-3 text-sm font-bold text-emerald-800 transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            새로고침
          </button>
        </div>
      </div>

      {/* 에러 표시 */}
      {error && (
        <div role="alert" className="shrink-0 border-b border-rose-100 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">
          {error}
        </div>
      )}

      {/* 채팅 메시지 영역 */}
      <div
        ref={scrollBoxRef}
        onScroll={() => { if (isNearBottom()) setShowNewMessages(false); }}
        aria-label="채팅 메시지"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#f5f7f4] p-4 sm:p-6"
      >
        {/* 이전 메시지 더 보기 */}
        {hasNext && (
          <div className="mb-4 flex justify-center">
            <button
              type="button"
              onClick={handleLoadMore}
              disabled={loadingMore}
              className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-black text-slate-500 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loadingMore ? "불러오는 중..." : "이전 채팅 더 보기"}
            </button>
          </div>
        )}

        {loading && (
          <div className="space-y-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-14 animate-pulse rounded-3xl bg-white"
              />
            ))}
          </div>
        )}

        {!loading && !error && messages.length === 0 && (
          <div className="flex h-full items-center justify-center text-center">
            <div>
              <p className="text-lg font-black text-slate-700">
                아직 채팅이 없어요.
              </p>
              <p className="mt-2 text-sm font-semibold text-slate-400">
                첫 메시지를 남겨보세요.
              </p>
            </div>
          </div>
        )}

        {!loading && messages.length > 0 && (
          <div className="space-y-3">
            {messages.map((message) => {
              const isMine = Boolean(message.mine);
              const isSystem = message.type === "SYSTEM";
              const isFirstUnread =
                firstUnreadMessageId != null &&
                Number(message.messageId) === Number(firstUnreadMessageId);

              if (isSystem) {
                return (
                  <div key={message.messageId}>
                    {isFirstUnread && (
                      <div className="my-3 flex items-center gap-3">
                        <div className="h-px flex-1 bg-emerald-200" />
                        <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-black text-emerald-700">
                          여기부터 안 읽은 메시지예요
                        </span>
                        <div className="h-px flex-1 bg-emerald-200" />
                      </div>
                    )}

                    <div
                      ref={(element) => {
                        if (element) {
                          messageElementRefs.current[message.messageId] = element;
                        } else {
                          delete messageElementRefs.current[message.messageId];
                        }
                      }}
                      className="flex justify-center"
                    >
                      <div className="rounded-full bg-slate-200 px-4 py-2 text-xs font-bold text-slate-500">
                        {message.content}
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div key={message.messageId}>
                  {isFirstUnread && (
                    <div className="my-3 flex items-center gap-3">
                      <div className="h-px flex-1 bg-emerald-200" />
                      <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-black text-emerald-700">
                        여기부터 안 읽은 메시지예요
                      </span>
                      <div className="h-px flex-1 bg-emerald-200" />
                    </div>
                  )}

                  <div
                    ref={(element) => {
                      if (element) {
                        messageElementRefs.current[message.messageId] = element;
                      } else {
                        delete messageElementRefs.current[message.messageId];
                      }
                    }}
                    className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[78%] rounded-[24px] px-4 py-3 shadow-sm ${
                        isMine
                          ? "rounded-br-md bg-emerald-800 text-white"
                          : "rounded-bl-md bg-white text-slate-800"
                      }`}
                    >
                      {!isMine && (
                        <p className="mb-1 text-xs font-black text-emerald-600">
                          {message.senderName || "알 수 없음"}
                        </p>
                      )}

                      <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm font-medium leading-relaxed">
                        {message.content}
                      </p>

                      <p
                        className={`mt-2 text-right text-[11px] font-semibold ${
                          isMine ? "text-emerald-50/90" : "text-slate-400"
                        }`}
                      >
                        {formatChatTime(message.createdAt)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}

            {hasNewer && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={handleLoadNewer}
                  disabled={loadingNewer}
                  className="rounded-full border border-emerald-200 bg-white px-4 py-2 text-xs font-black text-emerald-600 shadow-sm transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loadingNewer ? "불러오는 중..." : "이후 채팅 더 보기"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {showNewMessages && (
        <div className="relative z-10 h-0 shrink-0">
          <button type="button" onClick={scrollToBottom}
            className="absolute bottom-3 left-1/2 min-h-11 -translate-x-1/2 whitespace-nowrap rounded-full bg-emerald-800 px-4 text-sm font-bold text-white shadow-lg">
            새 메시지 보기 ↓
          </button>
        </div>
      )}

      {/* 입력창 */}
      <form onSubmit={handleSubmit} className="flex shrink-0 gap-2 border-t border-slate-100 bg-white p-3 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:p-4">
        <textarea
          aria-label="채팅 메시지 입력"
          // 현재 입력한 채팅 내용을 보여준다.
          value={draft}

          // 사용자가 글자를 입력하거나 줄바꿈하면 draft 상태에 그대로 저장한다.
          onChange={(e) => setDraft(e.target.value)}

          // 입력창이 비어 있을 때 보여주는 안내 문구
          placeholder="채팅을 입력해 주세요."

          // 메시지를 전송하는 동안에는 중복 입력을 막는다.
          disabled={sending}

          // 처음에는 한 줄 높이로 보여준다.
          rows={1}

          // 기존 채팅 입력창 디자인을 유지하면서
          // textarea 크기를 사용자가 임의로 잡아당기지 못하게 한다.
          className="min-w-0 flex-1 resize-none rounded-2xl border border-slate-200 bg-white px-3 py-3 text-base text-slate-700 outline-none transition placeholder:text-slate-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
        />

        <button
          type="submit"
          disabled={!canSend}
          className="min-h-11 shrink-0 rounded-2xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {sending ? "전송 중" : "전송"}
        </button>
      </form>
    </section>
  );
}
