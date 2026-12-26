import { tabStorage } from "./browserStorage.mjs";
// src/App.jsx

// ------------------------------------------------------------
// 앱 전체 공통 레이아웃
// - 상단 헤더
// - 로그인 사용자 정보 표시
// - 로그아웃 처리
// - 내정보 패널 열기/닫기
// - 라우팅
// ------------------------------------------------------------

import RecoveryBoundary, { lazyPage } from "./components/RecoveryBoundary";
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Routes, Route, Link, useLocation, useNavigate, useParams } from "react-router-dom";
import Home from "./pages/Home";
import { toggleJoinedJars, revealMenuItems } from "./utils/revealMenu";
import { useHeaderMenu } from "./utils/useHeaderMenu";
import StatusNotice from "./components/feedback/StatusNotice";
import FeedbackToast from "./components/feedback/FeedbackToast";
import LoginSuccess from "./pages/LoginSuccess";
const OperatorPasskeyPage = lazyPage(() => import("./pages/OperatorPasskeyPage"));
const InvitePage = lazyPage(() => import("./pages/InvitePage"));
import { useRequestGate } from "./api/useRequestGate";
import { createCoalescedRefresh } from "./api/coalescedRefresh.mjs";
import apiClient, { beginAuthChange, finishAuthChange, clearCsrf, fetchCsrf } from "./api/apiClient";
const SignupPage = lazyPage(() => import("./pages/SignupPage"));
/*
 * 자체 로그인 아이디 찾기 페이지
 */
const FindLoginIdPage = lazyPage(() => import("./pages/FindLoginIdPage"));
import NicknameEditor from "./components/profile/NicknameEditor";
/*
 * LOCAL 계정 비밀번호 찾기 / 재설정 페이지
 */
const FindPasswordPage = lazyPage(() => import("./pages/FindPasswordPage"));
import {
  AUTH_SESSION_EXPIRED_EVENT,
} from "./api/authSessionUtils";
import {
  getNotifications,
  getUnreadCount,
  readAllNotifications,
  readNotification,
  readSupportInquiryNotifications,
  readJarTargetNotifications,
} from "./api/notificationApi";

import {
  subscribeNotificationSocket,
} from "./api/notificationSocketApi";

import {
  useStompClient,
} from "./realtime/StompClientProvider";
import {
  OnboardingProvider,
} from "./features/onboarding/OnboardingProvider";
import OnboardingHelpDialog from "./features/onboarding/components/OnboardingHelpDialog";
import MemoryJarLogoIcon from "./components/icons/MemoryJarLogoIcon";
/*
 * 모바일 화면에서 햄버거 버튼을 누르면
 * 오른쪽에서 열리는 전용 메뉴 컴포넌트
 */
import MobileHeaderMenu from "./components/layout/MobileHeaderMenu";
import { getSupportPermissions } from "./api/supportApi";
import { supportNotificationPath } from "./features/support/supportView.mjs";
import { HeaderSupportLink, OPERATOR_INBOX_PATH } from "./features/support/SupportHelpLink";
const SocialConnectionsPage = lazyPage(() => import("./pages/SocialConnectionsPage"));
const JarsPage = lazyPage(() => import("./pages/JarsPage"));
const JarsNewPage = lazyPage(() => import("./pages/JarsNewPage"));
const JarDesignNewPage = lazyPage(() => import("./pages/JarDesignNewPage"));
const JarDetailPage = lazyPage(() => import("./pages/JarDetailPage"));
const SupportInquiriesPage = lazyPage(() => import("./pages/SupportInquiriesPage"));
const SupportNewPage = lazyPage(() => import("./pages/SupportNewPage"));
const SupportHelpPage = lazyPage(() => import("./pages/SupportHelpPage"));
const SupportLoginHelpPage = lazyPage(() => import("./pages/SupportLoginHelpPage"));
// 작은 enum 한글화
const ROLE_LABEL = {
  OWNER: "방장",
  ADMIN: "관리자",
  MEMBER: "멤버",
};

// 알림 개수 숫자를 뱃지에 예쁘게 보여주기 위한 함수
function formatNotificationBadge(count) {
  if (!count || count <= 0) return "";
  if (count > 99) return "99+";
  return String(count);
}

/*
 * 로그인 사용자 정보에서 userId만 안전하게 꺼내는 함수
 *
 * 현재 /api/v1/me 응답은 userId라는 이름으로 사용자 번호를 내려준다.
 * 혹시 나중에 id로 바뀌어도 깨지지 않도록 같이 대비한다.
 */
function getCurrentUserId(me) {
  return me?.userId ?? me?.id ?? null;
}

// 알림 종류에 맞는 작은 아이콘(이모지) 고르기
function getNotificationEmoji(type) {
  switch (type) {
    case "NOTE_COMMENTED":
      return "💬";
    case "COMMENT_REPLIED":
      return "↪️";
    case "NOTE_REACTED":
      return "❤️";
    case "JAR_MEMBER_JOINED":
      return "🎉";
    case "SUPPORT_REPLIED":
      return "✉️";
    case "SUPPORT_INQUIRY_RECEIVED":
    case "SUPPORT_FOLLOWED_UP":
      return "📨";
    default:
      return "🔔";
  }
}

// 혹시 서버 message가 없을 때를 대비한 예비 문구 만들기
function buildNotificationFallbackMessage(item) {
  const actorName = item?.actorName || "누군가";

  switch (item?.type) {
    case "NOTE_COMMENTED":
      return `${actorName}님이 내 쪽지에 댓글을 남겼어요.`;
    case "COMMENT_REPLIED":
      return `${actorName}님이 내 댓글에 답글을 남겼어요.`;
    case "NOTE_REACTED":
      return `${actorName}님이 내 쪽지에 ${item?.emoji || "❤️"} 반응을 남겼어요.`;
    case "JAR_MEMBER_JOINED":
      return `${actorName}님이 저금통에 새로 들어왔어요.`;
    case "SUPPORT_REPLIED":
      return "문의에 운영자 답변이 도착했어요.";
    case "SUPPORT_INQUIRY_RECEIVED":
      return "새 문의가 접수됐어요.";
    case "SUPPORT_FOLLOWED_UP":
      return "문의에 추가 내용이나 재개 요청이 도착했어요.";
    default:
      return "새 알림이 도착했어요.";
  }
}

// createdAt을 사람이 보기 쉬운 시간으로 바꿔주는 함수
function formatNotificationTime(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();

  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diffMs < minute) {
    return "방금 전";
  }

  if (diffMs < hour) {
    return `${Math.floor(diffMs / minute)}분 전`;
  }

  if (diffMs < day) {
    return `${Math.floor(diffMs / hour)}시간 전`;
  }

  return date.toLocaleDateString("ko-KR", {
    month: "numeric",
    day: "numeric",
  });
}


export default function App() {

  const location = useLocation();
  const navigate = useNavigate();

  /*
   * 앱 전체에서 공유하는 STOMP 연결 기능을 꺼낸다.
   */
  const {
    start,
    stop,
    subscribe,
  } = useStompClient();

  // 현재 로그인한 사용자 정보
  const [me, setMe] = useState(null);
  const notificationRequests = useRequestGate(getCurrentUserId(me));
  const [supportPermission, setSupportPermission] = useState(null);
  const supportUserId = getCurrentUserId(me);
  const isSupportOperator = supportPermission?.userId === supportUserId && supportPermission?.operator === true;
  // 계정이 바뀌면 이전 계정의 운영 메뉴를 숨기고 서버 설정을 다시 확인한다.
  useEffect(() => {
    setSupportPermission(null);
    if (!supportUserId) return;
    const controller = new AbortController();
    getSupportPermissions({ signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setSupportPermission({ ...data, userId: supportUserId });
    }).catch(() => { /* 운영 메뉴는 권한을 확인하지 못하면 숨긴다. 일반 로그인 흐름은 유지한다. */ });
    return () => controller.abort();
  }, [supportUserId]);

  // 로그인 확인 중인지
  const [checkingAuth, setCheckingAuth] = useState(true);

  // 로그아웃 중인지
  const [loggingOut, setLoggingOut] = useState(false);

  // 로그인 직후 목적지 화면 위에 잠깐 보여줄 완료 알림
  const [loginToastMessage, setLoginToastMessage] = useState("");
  const [headerError, setHeaderError] = useState("");
  const [notificationSaving, setNotificationSaving] = useState(false);
  const notificationWrite = useRef(false);

  // 내정보 패널 열림 상태
  const [profileOpen, setProfileOpen] = useState(false);

  /*
   * 모바일 햄버거 메뉴 열림 상태
   *
   * false = 메뉴 닫힘
   * true = 오른쪽 슬라이드 메뉴 열림
   */
  const [
    mobileMenuOpen,
    setMobileMenuOpen,
  ] = useState(false);

  /*
   * 내정보에서 "Memory Jar 이용 방법"을 눌렀을 때
   * 어떤 안내를 다시 볼지 선택하는 창의 열림 상태
   */
  const [
    onboardingHelpOpen,
    setOnboardingHelpOpen,
  ] = useState(false);

  // 내정보 패널 안에 보여줄 저금통 미리보기 목록
  const [myJarsPreview, setMyJarsPreview] = useState([]);

  // 홈 페이지인지 확인
  const isHomePage = location.pathname === "/";

  // 로그인 성공 전환 화면에서는 공통 헤더를 잠시 숨긴다.
  const isLoginSuccessPage = location.pathname === "/login/success";

  // 내정보 패널 DOM 참조
  const profileBoxRef = useRef(null);

    // 알림 패널 열림 상태
    const [notificationOpen, setNotificationOpen] = useState(false);

    // 안 읽은 알림 개수
    const [unreadCount, setUnreadCount] = useState(0);
    const [supportCounts, setSupportCounts] = useState({ customer: 0, operator: 0 });
    const supportUnreadCount = isSupportOperator ? supportCounts.operator : supportCounts.customer;

    // 헤더 드롭다운에 보여줄 알림 목록
    const [notifications, setNotifications] = useState([]);

    // 알림 목록 불러오는 중인지
    const [notificationsLoading, setNotificationsLoading] = useState(false);

    // 알림 목록 에러 문구
    const [notificationsError, setNotificationsError] = useState("");

    // 알림 패널 DOM 참조
    const notificationBoxRef = useRef(null);
    const profileMenu = useHeaderMenu(profileOpen, setProfileOpen, getCurrentUserId(me));
    const notificationMenu = useHeaderMenu(notificationOpen, setNotificationOpen, getCurrentUserId(me));

// --------------------------------------------------------
// 현재 로그인 사용자 정보 확인
// --------------------------------------------------------
useEffect(() => {
  /*
   * 로그인 성공 화면은 LoginSuccess가 직접 /api/v1/me를 확인한다.
   * 여기서 같은 요청을 다시 보내지 않아 중복 호출을 막는다.
   */
  if (isLoginSuccessPage) {
    setCheckingAuth(true);
    return;
  }

  let ignore = false;

  async function loadMe() {
    try {
      /*
       * =========================================================
       * 로그인하지 않은 사용자가 사용하는 공개 인증 페이지
       * =========================================================
       *
       * 이 화면에서는 /api/v1/me가 401이라고 해서
       * Refresh Token 재발급까지 시도할 필요가 없다.
       *
       * 특히 아이디를 잊은 사용자는 애초에
       * 로그인하지 못한 상태에서 /find-id로 들어오기 때문이다.
       */
      const publicAuthPaths =
        new Set([
          "/",
          "/signup",
          "/find-id",
          "/find-password",
          "/login/operator-passkey",
          "/help",
          "/support/login-help",
        ]);


      const shouldSkipAuthRefresh =
        publicAuthPaths.has(
          location.pathname
        );

      const res = await apiClient.get("/api/v1/me", {
        _skipAuthRefresh: shouldSkipAuthRefresh,
      });

      const meData = res.data?.data || null;

      if (!ignore) {
        setMe(meData);
      }
    } catch (e) {
      const status = e?.response?.status;

      if (!ignore) {
        if (status === 401 || status === 403) {
          setMe(null);
        }
        // 일시적 통신 장애에는 이미 확인된 사용자 상태를 지우지 않는다.
      }
    } finally {
      if (!ignore) {
        setCheckingAuth(false);
      }
    }
  }

  loadMe();

  return () => {
    ignore = true;
  };
}, [isLoginSuccessPage, location.pathname]);

/*
 * API 요청 중 Refresh Token까지 만료된 경우
 * apiClient가 보내는 로그인 만료 이벤트를 처리한다.
 *
 * 헤더에 이전 사용자 정보가 남거나
 * 알림·내정보 패널이 계속 열려 있는 문제를 막는다.
 */
useEffect(() => {
  function handleSessionExpired() {
    // 기존 로그인 사용자 정보 제거
    setMe(null);

    // 인증 확인은 끝난 로그아웃 상태로 처리
    setCheckingAuth(false);

    // 로그인 사용자 전용 패널을 모두 닫는다.
    setProfileOpen(false);
    setNotificationOpen(false);
    setMobileMenuOpen(false);

    // 이용 방법 선택창도 닫는다.
    setOnboardingHelpOpen(false);

    // 이전 사용자의 알림 정보 제거
    setUnreadCount(0);
    setSupportCounts({ customer: 0, operator: 0 });
    setNotifications([]);
    setNotificationsError("");

    // 이전 사용자의 저금통 미리보기 제거
    setMyJarsPreview([]);
  }

  window.addEventListener(
    AUTH_SESSION_EXPIRED_EVENT,
    handleSessionExpired
  );

  return () => {
    window.removeEventListener(
      AUTH_SESSION_EXPIRED_EVENT,
      handleSessionExpired
    );
  };
}, []);

/*
 * 로그인 성공 화면이 저장한 완료 메시지를 한 번만 꺼낸다.
 *
 * sessionStorage를 사용하므로 새로고침하거나 다른 화면을 다시 열 때
 * 같은 로그인 알림이 반복해서 나타나지 않는다.
 */
useEffect(() => {
  const savedMessage = tabStorage.getItem("loginSuccessToast");

  if (!savedMessage) {
    return;
  }

  tabStorage.removeItem("loginSuccessToast");
  setLoginToastMessage(savedMessage);
}, [location.pathname]);

/*
 * 로그인 완료 알림은 2.6초 뒤 자동으로 닫는다.
 */
useEffect(() => {
  if (!loginToastMessage) {
    return;
  }

  const closeTimer = window.setTimeout(() => {
    setLoginToastMessage("");
  }, 2600);

  return () => {
    window.clearTimeout(closeTimer);
  };
}, [loginToastMessage]);

  /*
   * 로그인 상태에 맞춰 공용 STOMP 연결을 시작하거나 종료한다.
   */
  useEffect(() => {
    /*
     * 아직 /api/v1/me 확인 중이라면
     * 로그인 여부를 판단하지 않는다.
     */
    if (checkingAuth) {
      return;
    }

    const currentUserId = getCurrentUserId(me);

    if (currentUserId) {
      /*
       * 로그인된 경우 공용 WebSocket 연결을
       * 한 번만 시작한다.
       */
      start();
      return;
    }

    /*
     * 로그아웃 상태라면 연결과
     * 이전 topic 등록을 모두 정리한다.
     */
    stop({
      clearSubscriptions: true,
    });
  }, [
    checkingAuth,
    me?.userId,
    me?.id,
    start,
    stop,
  ]);

  // --------------------------------------------------------
  // 로그인된 상태일 때 내 저금통 미리보기 3개 불러오기
  // --------------------------------------------------------
  useEffect(() => {
    let ignore = false;

    async function loadMyJarsPreview() {
      if (!me) {
        setMyJarsPreview([]);
        return;
      }

      try {
        const res = await apiClient.get("/api/v1/jars", {
          params: { page: 0, size: 3 },
        });

        const items = res.data?.data?.items || [];

        if (!ignore) {
          setMyJarsPreview(items);
        }
      } catch (e) {
        if (!ignore) {
          setMyJarsPreview([]);
        }
      }
    }

    loadMyJarsPreview();

    return () => {
      ignore = true;
    };
  }, [me]);

  // --------------------------------------------------------
  // 바깥 영역 클릭 시 내정보 패널 닫기
  // --------------------------------------------------------
  useEffect(() => {
    function handleClickOutside(event) {
      if (!profileBoxRef.current) return;

      if (!profileBoxRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  /*
   * 모바일 메뉴에서 다른 화면으로 이동하면
   * 이전 메뉴가 화면 위에 남지 않도록 자동으로 닫는다.
   *
   * 예:
   * 햄버거 메뉴
   * → 내 저금통
   * → /jars 이동
   * → 모바일 메뉴 자동 닫힘
   */
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);



      // --------------------------------------------------------
      // 안 읽은 알림 개수 불러오기
      // --------------------------------------------------------
      const loadUnreadCount = useCallback(async () => {
        if (!me) {
          setUnreadCount(0);
          setSupportCounts({ customer: 0, operator: 0 });
          return;
        }

        const isCurrent = notificationRequests.begin("count");
        try {
          const data = await getUnreadCount();
          if (!isCurrent()) return;
          setUnreadCount(Number(data?.unreadCount || 0));
          setSupportCounts({
            customer: Number(data?.supportUnreadCount || 0),
            operator: Number(data?.operatorSupportUnreadCount || 0),
          });
        } catch (e) {
          if (!isCurrent()) return;
          // 통신 실패만으로 이미 확인한 숫자를 0으로 바꾸지 않는다.
        }
      }, [me, notificationRequests]);

      // --------------------------------------------------------
      // 알림 목록 불러오기
      // --------------------------------------------------------
      const loadNotifications = useCallback(
        async (page = 0, size = 10, { silent = false } = {}) => {
          if (!me) {
            setNotifications([]);
            return;
          }

          const isCurrent = notificationRequests.begin("list");
          try {
            if (!silent) setNotificationsLoading(true);
            setNotificationsError("");

            const data = await getNotifications(page, size);
            if (!isCurrent()) return;
            const items = data?.items || [];

            setNotifications(items);
          } catch (e) {
            if (!isCurrent()) return;
            const serverMessage =
              e?.response?.data?.error?.message ||
              e?.response?.data?.message ||
              "알림을 불러오지 못했어요.";

            setNotificationsError(serverMessage);
            setNotifications([]);
          } finally {
            if (isCurrent()) setNotificationsLoading(false);
          }
        },
        [me, notificationRequests]
      );

      const invalidateNotificationReads = useCallback(() => {
        notificationRequests.begin("count");
        notificationRequests.begin("list");
        setNotificationsLoading(false);
      }, [notificationRequests]);

      const handleSupportInquiryViewed = useCallback(async (inquiryId, operator) => {
        const isCurrent = notificationRequests.captureScope();
        try {
          const result = await readSupportInquiryNotifications(inquiryId, operator, isCurrent);
          if (!isCurrent() || !result?.updatedCount) return;
          invalidateNotificationReads();
          await Promise.all([loadUnreadCount(), loadNotifications(0, 10, { silent: true })]);
        } catch {
          // 알림 갱신 실패는 문의 열람을 막지 않는다. 다음 상세 조회 때 다시 시도한다.
        }
      }, [notificationRequests, invalidateNotificationReads, loadUnreadCount, loadNotifications]);

      const handleJarTargetViewed = useCallback(async (jarId, noteId = 0, commentIds = []) => {
        const isCurrent = notificationRequests.captureScope();
        try {
          const result = await readJarTargetNotifications(jarId, noteId, commentIds, isCurrent);
          if (!isCurrent() || !result.updatedCount) return;
          invalidateNotificationReads();
          await Promise.all([loadUnreadCount(), loadNotifications(0, 10, { silent: true })]);
        } catch {
          // 알림 동기화가 실패해도 저금통과 쪽지는 계속 볼 수 있다.
        }
      }, [notificationRequests, invalidateNotificationReads, loadUnreadCount, loadNotifications]);

      // 계정이 바뀐 직후에는 이전 알림을 한 프레임도 새 계정 화면에 남기지 않는다.
      useLayoutEffect(() => {
        setNotifications([]);
        setUnreadCount(0);
        setSupportCounts({ customer: 0, operator: 0 });
        setNotificationOpen(false);
        setNotificationsLoading(false);
        setNotificationsError("");
        notificationWrite.current = false;
        setNotificationSaving(false);
      }, [notificationRequests]);

      // --------------------------------------------------------
      // 로그인된 상태면 unread count 먼저 불러오기
      // --------------------------------------------------------
      useEffect(() => {
        if (!me) {
          setUnreadCount(0);
          setSupportCounts({ customer: 0, operator: 0 });
          setNotifications([]);
          setNotificationOpen(false);
          return;
        }

        loadUnreadCount();
      }, [me, loadUnreadCount]);

      /*
       * 알림 WebSocket topic 구독
       *
       * 공용 연결은 그대로 유지하고
       * 로그인 사용자의 알림 topic만 구독한다.
       */
      useEffect(() => {
        const currentUserId = getCurrentUserId(me);

        if (!currentUserId) {
          return;
        }

        const isCurrent = notificationRequests.begin("socket");
        const refresh = createCoalescedRefresh(async () => {
          if (!isCurrent()) return;
          await Promise.all([loadUnreadCount(), loadNotifications(0, 10, { silent: true })]);
        });
        const unsubscribe =
          subscribeNotificationSocket({
            subscribe,
            userId: currentUserId,

            onNotificationReceived:
              (newNotification) => {
                if (!isCurrent()) return;
                invalidateNotificationReads();
                refresh.request();
                if (!newNotification?.notificationId || newNotification.type?.startsWith("SUPPORT_")) {
                  return;
                }

                // REST 목록에 이미 포함된 알림도 소켓으로 올 수 있다. 숫자는 서버 재조회로만 맞춘다.

                setNotifications((prev) => {
                  const alreadyExists = prev.some(
                    (item) =>
                      item.notificationId ===
                      newNotification.notificationId
                  );

                  if (alreadyExists) {
                    return prev;
                  }

                  return [
                    newNotification,
                    ...prev,
                  ].slice(0, 10);
                });
              },

            onError: () => {
              if (!isCurrent()) return;
              /*
               * WebSocket 오류가 발생해도
               * REST API로 알림 개수를 다시 맞춘다.
               */
              loadUnreadCount();
            },
          });

        /*
         * App 또는 로그인 사용자가 바뀌면
         * 전체 연결이 아니라 알림 topic만 해제한다.
         */
        return () => { refresh.dispose(); unsubscribe(); };
      }, [
        me?.userId,
        me?.id,
        loadUnreadCount,
        loadNotifications,
        invalidateNotificationReads,
        notificationRequests,
        subscribe,
      ]);

      // --------------------------------------------------------
      // 창으로 다시 돌아왔을 때 unread count 새로고침
      // 반실시간 느낌으로 가볍게 동작시키는 용도
      // --------------------------------------------------------
      useEffect(() => {
        if (!me) return;

        function handleWindowFocus() {
          loadUnreadCount();
        }

        function handleVisibilityChange() {
          if (document.visibilityState === "visible") {
            loadUnreadCount();
          }
        }

        window.addEventListener("focus", handleWindowFocus);
        document.addEventListener("visibilitychange", handleVisibilityChange);

        return () => {
          window.removeEventListener("focus", handleWindowFocus);
          document.removeEventListener("visibilitychange", handleVisibilityChange);
        };
      }, [me, loadUnreadCount]);

      // --------------------------------------------------------
      // 바깥 영역 클릭 시 알림 패널 닫기
      // --------------------------------------------------------
      useEffect(() => {
        function handleClickOutside(event) {
          if (!notificationBoxRef.current) return;

          if (!notificationBoxRef.current.contains(event.target)) {
            setNotificationOpen(false);
          }
        }

        document.addEventListener("mousedown", handleClickOutside);

        return () => {
          document.removeEventListener("mousedown", handleClickOutside);
        };
      }, []);

      // --------------------------------------------------------
      // 알림 버튼 클릭
      // - 열릴 때 목록 새로 불러오기
      // - unread count도 같이 다시 확인
      // --------------------------------------------------------
      const handleToggleNotification = async () => {
        const nextOpen = !notificationOpen;

        /*
         * 알림을 열면 다른 헤더 메뉴는 닫는다.
         *
         * 알림창과 모바일 메뉴가 동시에 겹쳐 뜨는 것을 막는다.
         */
        setNotificationOpen(nextOpen);
        setProfileOpen(false);
        setMobileMenuOpen(false);

        if (nextOpen) {
          await Promise.all([
            loadNotifications(0, 10),
            loadUnreadCount(),
          ]);
        }
      };

      // --------------------------------------------------------
      // 알림 1개 클릭
      // - 아직 안 읽었으면 먼저 읽음 처리
      // - 그 다음 저금통 상세 페이지로 이동
      // --------------------------------------------------------
      const handleNotificationClick = async (item) => {
        if (!item || notificationWrite.current) return;
        const isCurrent = notificationRequests.begin("write");
        notificationWrite.current = true;
        setNotificationSaving(true);
        setNotificationsError("");

        if (!item.isRead) {
          try {
            const result = await readNotification(item.notificationId);
            if (!isCurrent()) return;
            invalidateNotificationReads();

            setNotifications((prev) =>
              prev.map((notification) =>
                notification.notificationId === item.notificationId
                  ? {
                      ...notification,
                      isRead: true,
                      readAt: result?.readAt || new Date().toISOString(),
                    }
                  : notification
              )
            );

            void loadUnreadCount();
          } catch (e) {
            if (!isCurrent()) return;
            const serverMessage =
              e?.response?.data?.error?.message ||
              e?.response?.data?.message ||
              "알림 읽음 처리 중 문제가 생겼어요.";

            setNotificationsError(serverMessage);
            notificationWrite.current = false;
            setNotificationSaving(false);
            return;
          }
        }

        notificationWrite.current = false;
        setNotificationSaving(false);
        setNotificationOpen(false);

        const inquiryPath = supportNotificationPath(item);
        if (inquiryPath) {
          navigate(inquiryPath);
          return;
        }
        if (item.jarId) {
          navigate(`/jars/${item.jarId}`, {
            state: {
              fromNotification: true,
              focusNoteId: item.noteId ?? null,
              focusCommentId: item.commentId ?? null,
            },
          });
          return;
        }

        navigate("/jars");
      };

      // --------------------------------------------------------
      // 모두 읽음 처리
      // --------------------------------------------------------
      const handleReadAllNotifications = async () => {
        // 상태 반영 전 연속 클릭도 하나의 읽음 요청만 보내도록 동기 잠금을 둔다.
        if (notificationWrite.current) return;
        const isCurrent = notificationRequests.begin("write");
        notificationWrite.current = true;
        setNotificationSaving(true);
        setNotificationsError("");
        try {
          await readAllNotifications();
          if (!isCurrent()) return;
          // 처리 중 새 알림이 생겼을 수 있어 화면 전체를 임의로 읽음/0으로 만들지 않는다.
          invalidateNotificationReads();
          await Promise.all([loadNotifications(0, 10, { silent: true }), loadUnreadCount()]);
        } catch (e) {
          if (!isCurrent()) return;
          const serverMessage =
            e?.response?.data?.error?.message ||
            e?.response?.data?.message ||
            "알림 전체 읽음 처리 중 문제가 생겼어요.";

          setNotificationsError(serverMessage);
        } finally {
          if (isCurrent()) {
            notificationWrite.current = false;
            setNotificationSaving(false);
          }
        }
      };


  // --------------------------------------------------------
  // 로그아웃
  // --------------------------------------------------------
  const handleLogout = async () => {
    if (loggingOut) return;
    setHeaderError("");
    try {
      setLoggingOut(true);
      beginAuthChange();

      await fetchCsrf();
      await apiClient.post("/api/v1/auth/logout");
      clearCsrf();

        /*
         * 로그아웃 성공 후
         * 이전 사용자의 화면 상태를 모두 초기화한다.
         */
        setMe(null);
        setMyJarsPreview([]);
        setProfileOpen(false);
        setNotificationOpen(false);
        setMobileMenuOpen(false);
        setUnreadCount(0);
        setSupportCounts({ customer: 0, operator: 0 });
        setNotifications([]);
        setNotificationsError("");

        navigate("/", { replace: true });
    } catch (e) {
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        "로그아웃 중 문제가 생겼어요.";

      setHeaderError(serverMessage);
    } finally {
      finishAuthChange();
      setLoggingOut(false);
    }
  };

  // --------------------------------------------------------
  // 메뉴 공통 스타일
  // --------------------------------------------------------
  const navButtonClass =
    "min-h-11 items-center justify-center rounded-full px-4 py-2 text-sm leading-none font-semibold transition";

  const inactiveNavClass =
    "bg-white/85 text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50";

  const activeNavClass =
    "bg-emerald-800 text-white shadow-sm";
  const { pathname } = location;
  const isJarsSection = pathname === "/jars" || pathname.startsWith("/jars/");
  const isSupportSection = isSupportOperator
    ? pathname === OPERATOR_INBOX_PATH || pathname.startsWith(`${OPERATOR_INBOX_PATH}/`)
    : pathname === "/help" || pathname.startsWith("/support/");
  // 열린 헤더 패널을 우선 표시하고 닫히면 현재 페이지를 다시 표시한다.
  const activeHeaderItem = notificationOpen ? "notifications" : profileOpen ? "profile"
    : isSupportSection ? "support" : isJarsSection ? "jars" : null;

  /*
   * 모바일 메뉴를 닫는 공통 함수
   *
   * MobileHeaderMenu에서
   * - X 버튼
   * - 바깥 배경
   * - ESC
   *
   * 등에 공통으로 사용한다.
   */
  const closeMobileMenu = useCallback(() => {
    setMobileMenuOpen(false);
  }, []);

  /*
   * OnboardingProvider에는 사용자 전체 정보가 아니라
   * 온보딩 조회에 필요한 사용자 번호만 전달한다.
   */
  const currentUserId =
    getCurrentUserId(me);

  return (
    <OnboardingProvider
      userId={currentUserId}
      checkingAuth={checkingAuth}
    >
      <div className="min-h-screen bg-white text-slate-900">
      {/* 로그인 성공 전환 화면에서는 본문에만 집중할 수 있도록 헤더를 숨긴다. */}
      {!isLoginSuccessPage && (
        <header
        className={[
          "sticky top-0 z-50 border-b backdrop-blur-xl transition",
          isHomePage
            ? "border-white/40 bg-white/55"
            : "border-slate-200/80 bg-white/85",
        ].join(" ")}
      >
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-2 px-4 sm:h-20 sm:gap-4 sm:px-6 lg:px-8">
          {/* 왼쪽 로고 */}
          <Link
            to="/"
            className="group inline-flex min-w-0 items-center gap-2 rounded-full py-1 transition sm:gap-3 sm:px-2"
          >
            {/* 로그인 저금통과 같은 재질을 사용하는 브랜드 로고 아이콘 */}
            <div className="hidden h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-emerald-100/80 via-cyan-50 to-violet-100/80 shadow-sm ring-1 ring-white/90 transition duration-300 group-hover:scale-105 group-hover:shadow-md sm:flex">
              <MemoryJarLogoIcon className="h-10 w-10" />
            </div>

            <div className="leading-tight">
              <p className="whitespace-nowrap text-[15px] font-bold uppercase tracking-[0.20em] text-emerald-600 sm:text-[18px] sm:tracking-[0.28em]">
                Memory Jar
              </p>

            </div>
          </Link>

          {/* 오른쪽 메뉴 전체 묶음
              - 로그인 전에는 메뉴를 보여주지 않아 로고만 남긴다.
              - 로그인 후에는 Jars, 알림, 내정보, 로그아웃만 보여준다. */}
          <div className="flex items-center gap-2">
            <HeaderSupportLink
              isSupportOperator={isSupportOperator}
          supportUnreadCount={supportUnreadCount}
              aria-current={activeHeaderItem === "support" ? "page" : undefined}
              className={`${me ? "hidden sm:inline-flex" : "inline-flex"} min-h-11 shrink-0 items-center rounded-xl px-3 text-xs font-bold transition sm:text-sm ${activeHeaderItem === "support" ? activeNavClass : "bg-white/85 text-black ring-1 ring-slate-200 hover:bg-slate-50"}`}
            />
            {/* 로그인된 경우만 저금통 메뉴와 사용자 기능을 보여준다. */}
            {!checkingAuth && me && (
              <div className="flex items-center gap-2">
                {/* Home 메뉴 없이 저금통 목록으로 바로 이동한다. */}
                {/* PC에서는 기존 Jars 버튼을 그대로 보여준다. */}
                <Link
                  to="/jars"
                  aria-current={activeHeaderItem === "jars" ? "page" : undefined}
                  className={[
                    navButtonClass,

                    // 모바일에서는 햄버거 메뉴 안으로 이동했으므로 숨긴다.
                    "hidden gap-1.5 sm:inline-flex",

                    activeHeaderItem === "jars"
                      ? activeNavClass
                      : inactiveNavClass,
                  ].join(" ")}
                >
                  <MemoryJarLogoIcon className="h-4 w-4" monochrome />
                  내 저금통
                </Link>

                {/* 알림 영역 */}
                            <div className="relative" ref={notificationBoxRef}>
                              <button
                                type="button"
                                onClick={handleToggleNotification}
                                className={[
                                  navButtonClass,
                                  activeHeaderItem === "notifications" ? activeNavClass : inactiveNavClass,
                                  "relative inline-flex items-center justify-center",
                                ].join(" ")}
                                aria-label="알림 열기"
                                aria-expanded={notificationOpen}
                                aria-controls="header-notifications"
                              >
                                {/* 종 아이콘 */}
                                <svg
                                  viewBox="0 0 24 24"
                                  className="h-5 w-5"
                                  fill={notificationOpen ? "currentColor" : "none"}
                                  stroke="currentColor"
                                  strokeWidth="1.8"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2a2 2 0 0 1-.6 1.4L4 17h5a3 3 0 0 0 6 0Z" />
                                </svg>

                                {/* unread badge */}
                                {unreadCount > 0 && (
                                  <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-[3px] text-[10px] leading-none font-black text-white shadow-sm">
                                    {formatNotificationBadge(unreadCount)}
                                  </span>
                                )}
                              </button>

                              {/* 알림 드롭다운 */}
                              {notificationMenu.visible && (
                                <div id="header-notifications" ref={notificationMenu.ref} inert={!notificationOpen} data-menu-panel aria-label="알림 목록" className="fixed left-3 right-3 top-[4.5rem] z-[70] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-14 sm:w-[380px]">
                                  {/* 상단 제목 영역 */}
                                  <div className="flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4">
                                    <div>
                                      <p className="text-base font-black text-slate-900">
                                        알림
                                      </p>
                                      <p className="mt-1 text-xs text-slate-500">
                                        안 읽은 알림 {unreadCount}개
                                      </p>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={handleReadAllNotifications}
                                      disabled={unreadCount <= 0 || notificationSaving}
                                      className="min-h-11 rounded-xl px-3 text-sm font-bold text-emerald-800 transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                      모두 읽음
                                    </button>
                                  </div>

                                  {/* 내용 영역 */}
                                  <div className="max-h-[min(480px,calc(100dvh-11rem))] overflow-y-auto overscroll-contain">
                                    {notificationsLoading && (
                                      <StatusNotice type="loading" title="알림을 불러오고 있어요." />
                                    )}

                                    {!notificationsLoading && notificationsError && (
                                      <StatusNotice type="error" onRetry={() => loadNotifications(0, 10)}>{notificationsError}</StatusNotice>
                                    )}

                                    {!notificationsLoading &&
                                      !notificationsError &&
                                      notifications.length === 0 && (
                                        <div className="p-4"><StatusNotice title="아직 도착한 알림이 없어요.">새 소식이 오면 여기에 모아둘게요.</StatusNotice></div>
                                      )}

                                    {!notificationsLoading &&
                                      !notificationsError &&
                                      notifications.length > 0 && (
                                        <div ref={revealMenuItems} data-notification-rows className="divide-y divide-slate-100">
                                          {notifications.map((item) => {
                                            const displayMessage =
                                              item?.message?.trim() ||
                                              buildNotificationFallbackMessage(item);

                                            return (
                                              <button
                                                key={item.notificationId}
                                                type="button"
                                                disabled={notificationSaving}
                                                onClick={() => handleNotificationClick(item)}
                                                className={[
                                                  "w-full px-4 py-4 text-left transition focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:opacity-60",
                                                  item.isRead
                                                    ? "bg-white hover:bg-slate-50"
                                                    : "bg-emerald-50/70 hover:bg-emerald-50",
                                                ].join(" ")}
                                              >
                                                <div className="flex items-start gap-3">
                                                  {/* 왼쪽 작은 아이콘 */}
                                                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-lg ring-1 ring-slate-200">
                                                    {getNotificationEmoji(item.type)}
                                                  </div>

                                                  {/* 가운데 문구 */}
                                                  <div className="min-w-0 flex-1">
                                                    <p className="break-words text-sm font-semibold leading-6 text-slate-800">
                                                      {displayMessage}
                                                    </p>

                                                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                                                      {item.actorName && (
                                                        <span className="font-semibold text-slate-600">
                                                          {item.actorName}
                                                        </span>
                                                      )}
                                                      <span>{formatNotificationTime(item.createdAt)}</span>
                                                    </div>
                                                  </div>

                                                  {/* 안 읽음 점 */}
                                                  {!item.isRead && (
                                                    <span className="mt-2 inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-700"><span className="sr-only">안 읽음</span></span>
                                                  )}
                                                </div>
                                              </button>
                                            );
                                          })}
                                        </div>
                                      )}
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* 내정보 + 로그아웃 영역 */}
                            <div
                              className="relative hidden items-center gap-2 sm:flex"
                              ref={profileBoxRef}
                            >
                              {/* 내정보 버튼 */}
                              <button
                                type="button"
                                onClick={() => {
                                  setProfileOpen((prev) => !prev);
                                  setNotificationOpen(false);
                                }}
                                aria-expanded={profileOpen}
                                aria-controls="header-profile"
                                className={[
                                  navButtonClass,
                                  activeHeaderItem === "profile" ? activeNavClass : inactiveNavClass,
                                  "inline-flex items-center gap-2",
                                ].join(" ")}
                              >
                                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[11px] font-black text-black ring-1 ring-slate-200">
                                  {(me?.name || "U").slice(0, 1)}
                                </span>
                                <span>내정보</span>
                              </button>

                              {/* 내정보 패널 */}
                              {profileMenu.visible && (
                                <div id="header-profile" ref={profileMenu.ref} inert={!profileOpen} data-menu-panel className="profile-menu absolute right-0 top-14 max-h-[calc(100dvh-7rem)] w-[320px] overflow-y-auto rounded-[28px] border border-slate-200 bg-white shadow-xl">
                                  {/* 상단 사용자 영역 */}
                                  <div className="profile-menu-account border-b border-slate-100 bg-gradient-to-r from-emerald-50 to-cyan-50 px-5 py-5">
                                    <div className="flex items-center gap-3">
                                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-sm font-black text-black ring-1 ring-slate-200">
                                        {(me?.name || "U").slice(0, 1)}
                                      </div>

                                      <div className="min-w-0">
                                        <p className="truncate text-base font-black text-black">
                                          {me?.name || "이름 없음"}
                                        </p>
                                        <p className="truncate text-sm text-slate-500">
                                          {me?.email || "이메일 정보 없음"}
                                        </p>
                                        <NicknameEditor
                                          me={me}

                                          /*
                                           * 닉네임 변경 성공 시
                                           * App 전체의 로그인 사용자 정보를 즉시 갱신한다.
                                           */
                                          onNicknameUpdated={
                                            setMe
                                          }
                                        />
                                      </div>
                                    </div>
                                  </div>

                                  {/*
                                   * 이용 방법 다시 보기
                                   *
                                   * 내정보 패널은 닫고,
                                   * 별도의 큰 선택창을 연다.
                                   */}
                                  <div className="border-b border-slate-100 px-5 py-3">
                                    <Link to="/account/connections" onClick={() => setProfileOpen(false)}
                                      className="-mx-2 flex min-h-11 items-center rounded-xl px-2.5 text-sm font-bold text-emerald-800">로그인 수단 연결</Link>
                                  </div>
                                  <div className="profile-menu-help border-b border-slate-100 px-5 py-4">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setProfileOpen(false);
                                        setOnboardingHelpOpen(true);
                                      }}
                                      className="group flex w-full items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/70 px-4 py-3 text-left transition hover:border-emerald-200 hover:bg-emerald-50"
                                    >
                                      {/* 물음표 아이콘 */}
                                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white text-base font-black text-emerald-600 shadow-sm ring-1 ring-emerald-100">
                                        ?
                                      </span>

                                      <span className="min-w-0 flex-1">
                                        <span className="block text-sm font-black text-slate-800">
                                          이용 방법
                                        </span>

                                        <span className="mt-0.5 block text-xs font-medium text-slate-500">
                                          완료한 안내를 다시 확인해요
                                        </span>
                                      </span>

                                      <span
                                        aria-hidden="true"
                                        className="text-lg font-black text-emerald-400 transition group-hover:translate-x-1"
                                      >
                                        →
                                      </span>
                                    </button>
                                  </div>

                                  {/* 내가 참여한 저금통 */}
                                  <div className="profile-menu-support space-y-2 border-y border-slate-100 px-5 py-4">
                                    <Link to="/support/inquiries" onClick={() => setProfileOpen(false)} className="block rounded-xl bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800">내 문의 <span className="ml-2 text-xs font-normal text-slate-500">접수 상태와 답변 확인</span></Link>
                                  </div>
                                  <details className="profile-menu-jars px-5 py-5">
                                    <summary onClick={toggleJoinedJars} className="flex items-center justify-between">
                                      <p className="text-sm font-black text-slate-800">
                                        내가 참여한 저금통
                                      </p>
                                      <span className="text-xs font-semibold text-emerald-700">최근 {myJarsPreview.length}개 <span aria-hidden="true">⌄</span></span>
                                    </summary>

                                    {myJarsPreview.length > 0 ? (
                                      <div data-menu-list className="space-y-3">
                                        {myJarsPreview.map((jar) => (
                                          <Link
                                            key={jar.jarId}
                                            to={`/jars/${jar.jarId}`}
                                            onClick={() => setProfileOpen(false)}
                                            className="block rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 transition hover:border-emerald-200 hover:bg-emerald-50/60"
                                          >
                                            <div className="flex items-center justify-between gap-3">
                                              <div className="min-w-0">
                                                <p className="truncate text-sm font-bold text-slate-800">
                                                  {jar.name}
                                                </p>
                                                <p className="mt-1 text-xs text-slate-500">
                                                  내 역할: {ROLE_LABEL[jar.myRole] || jar.myRole}
                                                </p>
                                              </div>

                                              <span
                                                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                                  jar.isOpen
                                                    ? "bg-emerald-100 text-emerald-700"
                                                    : "bg-amber-100 text-amber-700"
                                                }`}
                                              >
                                                {jar.isOpen ? "열림" : "열리기 전"}
                                              </span>
                                            </div>
                                          </Link>
                                        ))}
                                      </div>
                                    ) : (
                                      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">
                                        아직 참여한 저금통이 없어요.
                                      </div>
                                    )}

                                    {/* 아래쪽 버튼 */}
                                    <Link
                                      to="/jars"
                                      onClick={() => setProfileOpen(false)}
                                      className="mt-4 inline-flex w-full items-center justify-center rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-600"
                                    >
                                      내 저금통 보러가기
                                    </Link>
                                  </details>
                                  {/* 로그아웃 버튼은 내정보 안에서만 보여 주요 메뉴와 구분한다. 키보드 이동도 화면 순서와 같다. */}
                                  <div className="profile-menu-logout"><button type="button" onClick={handleLogout} disabled={loggingOut} className="min-h-11 w-full rounded-xl px-3 text-left text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M9 4H4v16h5m6-13 5 5-5 5m-6-5h11"/></svg>{loggingOut ? "로그아웃 중..." : "로그아웃"}</button></div>
                                </div>
                               )}
                             </div>

                             {/*
                              * 모바일 햄버거 버튼
                              *
                              * sm(640px) 미만에서만 보인다.
                              * PC에서는 기존 메뉴를 사용한다.
                              */}
                             <button
                               type="button"
                               onClick={() => {
                                 /*
                                  * 햄버거 메뉴를 열 때
                                  * 알림과 PC 내정보 메뉴는 닫는다.
                                  */
                                 setMobileMenuOpen(true);
                                 setNotificationOpen(false);
                                 setProfileOpen(false);
                               }}
                               className={[
                                 navButtonClass,
                                 inactiveNavClass,
                                 "relative inline-flex items-center justify-center px-3 sm:hidden",
                               ].join(" ")}
                               aria-label="모바일 메뉴 열기"
                               aria-expanded={mobileMenuOpen}
                               aria-controls="mobile-header-menu"
                             >
                               {/* 햄버거 아이콘 */}
                               <svg
                                 viewBox="0 0 24 24"
                                 className="h-5 w-5"
                                 fill="none"
                                 stroke="currentColor"
                                 strokeWidth="2"
                                 strokeLinecap="round"
                               >
                                 <path d="M4 7h16" />
                                 <path d="M4 12h16" />
                                 <path d="M4 17h16" />
                               </svg>
                               {supportUnreadCount > 0 && (
                                 <span aria-label={`읽지 않은 문의 알림 ${supportUnreadCount}개`}
                                   className="absolute -right-1 -top-1 rounded-full bg-rose-600 px-1.5 text-xs font-bold leading-5 text-white">
                                   {formatNotificationBadge(supportUnreadCount)}
                                 </span>
                               )}
                             </button>

                           </div>
                         )}
          </div>
        </div>
    </header>
    )}

    {/*
     * 모바일 햄버거 버튼을 눌렀을 때
     * 오른쪽에서 열리는 슬라이드 메뉴
     */}
    {!isLoginSuccessPage &&
      !checkingAuth &&
      me && (
        <MobileHeaderMenu
          // 햄버거 메뉴 열림 여부
          isOpen={mobileMenuOpen}
          isJarsSection={isJarsSection}
          isSupportSection={isSupportSection}

          // 현재 로그인 사용자 정보
          me={me}

          isSupportOperator={isSupportOperator}
          supportUnreadCount={supportUnreadCount}

          // 로그아웃 요청 중인지 전달
          loggingOut={loggingOut}

          // X / 배경 / ESC로 메뉴 닫기
          onClose={closeMobileMenu}

          // 기존 Memory Jar 이용 방법 선택창 열기
          onOpenGuide={() =>
            setOnboardingHelpOpen(true)
          }

          // 기존 로그아웃 기능 그대로 재사용
          onLogout={handleLogout}

          /*
          * 모바일에서도 닉네임 변경 직후
          * 헤더 전체 사용자 정보를 갱신한다.
          */
          onNicknameUpdated={
            setMe
          }
        />
      )}

    {/*
     * 내정보에서 열 수 있는 이용 방법 선택창
     *
     * OnboardingProvider 안에서 렌더링되므로
     * 내부에서 useOnboarding을 사용할 수 있다.
     */}
    <OnboardingHelpDialog
      isOpen={
        onboardingHelpOpen
      }
      jars={
        myJarsPreview
      }
      onClose={() =>
        setOnboardingHelpOpen(false)
      }
    />

    {/* 로그인 직후 목적지 화면에서 잠깐 보여주는 완료 알림 */}
    {/* 로그인 완료 체크 아이콘과 LoginSuccess가 저장한 완료 문구를 공통 알림으로 표시한다. */}
    <FeedbackToast message={headerError || loginToastMessage} type={headerError ? "error" : "success"} onClose={() => { setHeaderError(""); setLoginToastMessage(""); }} />

        {/* 페이지 본문 */}
        <main>
        <Suspense fallback={<StatusNotice type="loading" title="화면을 준비하고 있어요." />}>
      <RecoveryBoundary key={location.pathname}>
      <Routes>
          {/*
           * App에서 이미 확인한 로그인 정보를 Home에 전달한다.
           *
           * Home이 /api/v1/me를 다시 호출하지 않도록 해서
           * 첫 화면의 중복 인증 요청을 제거한다.
           */}
          <Route
            path="/"
            element={
              <Home
                me={me}
                checkingAuth={checkingAuth}
              />
            }
          />

          {/*
           * Memory Jar 자체 회원가입 페이지
           *
           * 로그인하지 않은 사용자도 접근할 수 있는
           * 공개 페이지다.
           */}
          <Route
            path="/signup"
            element={<SignupPage />}
          />

          {/*
           * =========================================================
           * Memory Jar 아이디 찾기
           * =========================================================
           *
           * 로그인하지 않은 사용자가
           * 이메일 본인 인증을 통해
           * 자신의 LOCAL loginId를 확인하는 공개 페이지다.
           */}
          <Route
            path="/find-id"
            element={
              <FindLoginIdPage />
            }
          />
          {/*
           * =========================================================
           * 비밀번호 찾기 / 재설정
           * =========================================================
           *
           * LOCAL 계정의:
           *
           * 아이디 확인
           * → 이메일 인증
           * → 새 비밀번호 변경
           *
           * 을 처리하는 공개 페이지다.
           */}
          <Route
            path="/find-password"
            element={
              <FindPasswordPage />
            }
          />
          <Route path="/account/connections" element={
            <Suspense fallback={<StatusNotice type="loading">연결 화면을 준비하고 있어요.</StatusNotice>}>
              <SocialConnectionsPage key={supportUserId} userId={supportUserId} checkingAuth={checkingAuth} />
            </Suspense>
          } />
          <Route path="/login/success" element={<LoginSuccess />} />
          <Route path="/login/operator-passkey" element={<OperatorPasskeyPage />} />
          <Route path="/jars" element={
            <Suspense fallback={<StatusNotice type="loading" title="내 저금통을 준비하고 있어요." />}>
              <JarsPage key={supportUserId} me={me} checkingAuth={checkingAuth} />
            </Suspense>
          } />
          <Route path="/jars/new" element={
            <Suspense fallback={<StatusNotice type="loading" title="만들기 화면을 준비하고 있어요." />}>
              <JarsNewPage key={me?.userId ?? me?.id} userId={me?.userId ?? me?.id} />
            </Suspense>
          } />
          <Route path="/help" element={<Suspense fallback={<p className="p-6">도움말을 준비하고 있어요.</p>}><SupportHelpPage me={me} checkingAuth={checkingAuth}/></Suspense>} />
          <Route path="/support/new" element={<Suspense fallback={<p className="p-6">문의 화면을 준비하고 있어요.</p>}><SupportNewPage key={supportUserId} me={me} checkingAuth={checkingAuth}/></Suspense>} />
          <Route path="/support/login-help" element={<Suspense fallback={<p className="p-6">로그인 도움을 준비하고 있어요.</p>}><SupportLoginHelpPage me={me} checkingAuth={checkingAuth}/></Suspense>} />
          <Route path="/jars/design/new" element={checkingAuth
            ? <StatusNotice type="loading" title="로그인 상태를 확인하고 있어요." />
            : <Suspense fallback={<StatusNotice type="loading" title="디자인 공방을 준비하고 있어요." />}>
                <JarDesignNewPage key={supportUserId} userId={getCurrentUserId(me)} />
              </Suspense>} />
          <Route path="/jars/:jarId" element={<JarDetailRoute me={me} checkingAuth={checkingAuth} onSuccess={setLoginToastMessage} onTargetViewed={handleJarTargetViewed} />} />
          <Route path="/support/inquiries" element={<Suspense fallback={<p className="p-6">문의함을 준비하고 있어요.</p>}><SupportInquiriesPage key={supportUserId} me={me} checkingAuth={checkingAuth} /></Suspense>} />
          <Route path="/support/inquiries/:inquiryId" element={<Suspense fallback={<p className="p-6">문의함을 준비하고 있어요.</p>}><SupportInquiriesPage key={supportUserId} me={me} checkingAuth={checkingAuth} onInquiryViewed={handleSupportInquiryViewed} /></Suspense>} />
          <Route path="/admin/support/inquiries" element={<Suspense fallback={<p className="p-6">운영 문의함을 준비하고 있어요.</p>}><SupportInquiriesPage key={supportUserId} me={me} checkingAuth={checkingAuth} operator onInquiryViewed={handleSupportInquiryViewed} /></Suspense>} />
          <Route path="/admin/support/inquiries/:inquiryId" element={<Suspense fallback={<p className="p-6">운영 문의함을 준비하고 있어요.</p>}><SupportInquiriesPage key={supportUserId} me={me} checkingAuth={checkingAuth} operator onInquiryViewed={handleSupportInquiryViewed} /></Suspense>} />
          {/*
           * 초대 페이지에 App이 이미 확인한 로그인 사용자 정보를 전달한다.
           * InvitePage에서 /api/v1/me를 다시 호출하지 않아 중복 요청을 줄인다.
           */}
          <Route path="/invite/:code" element={<InvitePage me={me} checkingAuth={checkingAuth} />} />
          <Route path="*" element={<section className="mx-auto max-w-lg px-5 py-20 text-center">
            <h1 className="text-2xl font-black text-slate-900">페이지를 찾을 수 없어요</h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">주소를 확인하거나 아래에서 다시 시작해 주세요.</p>
            <Link to={me ? "/jars" : "/"} className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-emerald-800 px-5 font-bold text-white">
              {me ? "내 저금통으로" : "홈으로"}
            </Link>
          </section>} />
        </Routes>
      </RecoveryBoundary>
      </Suspense>
      </main>
    </div>
    </OnboardingProvider>
  );
}

/** 저금통이나 계정이 바뀌면 이전 모달·폼·비동기 작업 상태를 새 화면에 넘기지 않는다. */
function JarDetailRoute({ me, checkingAuth, onSuccess, onTargetViewed }) {
  const { jarId } = useParams();
  // 최초 계정 확인 전후로 상세 페이지를 두 번 마운트해 같은 조회를 반복하지 않는다.
  if (checkingAuth) return <StatusNotice type="loading" title="로그인 상태를 확인하고 있어요." />;
  return <Suspense fallback={<StatusNotice type="loading" title="저금통을 준비하고 있어요." />}>
    <JarDetailPage key={`${getCurrentUserId(me)}:${jarId}`} me={me} onSuccess={onSuccess} onTargetViewed={onTargetViewed} />
  </Suspense>;
}
