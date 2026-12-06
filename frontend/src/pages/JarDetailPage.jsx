// src/pages/JarDetailPage.jsx

import { Link, useNavigate, useParams, useLocation } from "react-router-dom";
import apiClient, { fetchCsrf } from "../api/apiClient";
import { useRequestGate } from "../api/useRequestGate";
import { noteViewScope } from "../features/jarDetail/utils/noteViewScope.mjs";
import {
  ONBOARDING_STATUS,
  ONBOARDING_TUTORIAL_KEY,
} from "../api/onboardingApi";
import { getChatUnreadCount } from "../api/chatApi";
import { getCommentPage } from "../api/noteApi";
import { mergeCommentPages } from "../features/jarDetail/utils/commentPaging.mjs";
import NoteSection from "./NoteSection";
import FeedbackToast from "../components/feedback/FeedbackToast";
import useFeedback from "../components/feedback/useFeedback";
import InfoItem from "../features/jarDetail/components/InfoItem";
import JarRoleGuide, { JarRoleCards } from "../features/jarDetail/components/JarRoleGuide";
import JarMenuModal from "../features/jarDetail/components/JarMenuModal";
import JarChatModal from "../features/jarDetail/components/JarChatModal";
import JarVisual from "../features/jarDetail/components/JarVisual";
import JarSceneryStage from "../features/jarDetail/scenery/JarSceneryStage";
import JarSceneryInteraction from "../features/jarDetail/scenery/JarSceneryInteraction";
import { findJarScenery } from "../features/jarDetail/scenery/jarScenery";
import JarOpenCelebrationModal from "../features/jarDetail/components/JarOpenCelebrationModal";
import JarZoomNoteDetailModal from "../features/jarDetail/components/JarZoomNoteDetailModal";
import JarZoomModal from "../features/jarDetail/components/JarZoomModal";
import MemoryDrawModal from "../features/jarDetail/components/MemoryDrawModal";
import { useJarDetail } from "../features/jarDetail/hooks/useJarDetail";
import JarDetailUnavailable from "../features/jarDetail/components/JarDetailUnavailable";
import { useJarMembers } from "../features/jarDetail/hooks/useJarMembers";
import { useJarInvites } from "../features/jarDetail/hooks/useJarInvites";
import { useJarDailyDraw } from "../features/jarDetail/hooks/useJarDailyDraw";
import { useJarRealtimeEvents } from "../features/jarDetail/hooks/useJarRealtimeEvents";
import SessionExpiredPage from "../components/auth/SessionExpiredPage";
import {
  ROLE_LABEL,
  THEME_LABEL,
  EDITABLE_THEME_OPTIONS,
  normalizeJarTheme,
} from "../features/jarDetail/constants/jarDetailLabels";
import {
  formatDate,
} from "../features/jarDetail/utils/jarDetailDateUtils";
import { formatJarOpenTime, isFutureJarOpenTime } from "../features/jarDetail/utils/jarOpenTime.mjs";
import { measureJarDropTarget } from "../features/jarDetail/utils/noteFlightGeometry.mjs";
import {
  normalizeCommentItems,
  normalizeCommentContent,
  findCommentPath,
  normalizeJarZoomNotes,
} from "../features/jarDetail/utils/jarDetailUtils";
import {
    getThemePageDecorationIcon,
    getThemePalette,
} from "../features/jarDetail/theme/jarDetailTheme";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useRef,
} from "react";
import TutorialSpotlight from "../features/onboarding/components/TutorialSpotlight";
import useOnboarding from "../features/onboarding/hooks/useOnboarding";
import useOnboardingReplay from "../features/onboarding/hooks/useOnboardingReplay";
import {
  JAR_INVITE_TUTORIAL_STEPS,
  JAR_INVITE_TUTORIAL_TARGET,
} from "../features/onboarding/constants/jarInviteTutorialSteps";
import {
  DAILY_DRAW_TUTORIAL_STEP,
} from "../features/onboarding/constants/dailyDrawTutorialSteps";

// 오픈 상태를 사람이 읽기 쉽게 정리해주는 함수
function getOpenStatus(jar) {
  if (!jar) {
    return {
      label: "확인 중",
      description: "저금통 상태를 불러오는 중이에요.",
      chipClass: "bg-slate-100 text-slate-600",
    };
  }

  if (jar.isOpen) {
    return {
      label: "OPEN",
      description: "기다리던 순간이 찾아왔어요!\n함께 쌓아온 추억을 하나씩 꺼내보세요.",
      chipClass: "bg-emerald-100 text-emerald-700",
    };
  }

  return {
    label: "LOCKED",
    description: "차곡차곡 담아둔 추억은 소중히 간직해둘게요.\n오픈일이 되면 함께 꺼내볼 수 있어요!",
    chipClass: "bg-amber-100 text-amber-700",
  };
}

// 초대코드 상태를 판단해서, 각 저금통 테마에 맞는 색까지 같이 돌려주는 함수
function getInviteStatus(invite, palette) {
  if (!invite) {
    return {
      label: "확인 중",
      className: "bg-slate-100 text-slate-600",
    };
  }

  // 최대 사용 횟수를 다 채운 코드
  if (invite.usedCount >= invite.maxUses) {
    return {
      label: "사용 완료",
      className: palette.inviteStatusUsed,
    };
  }

  // 시간이 지나서 만료된 코드
  if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
    return {
      label: "만료됨",
      className: palette.inviteStatusExpired,
    };
  }

  // 지금 바로 사용할 수 있는 코드
  if (invite.isActive) {
    return {
      label: "사용 가능",
      className: palette.inviteStatusActive,
    };
  }

  return {
    label: "종료됨",
    className: "bg-slate-100 text-slate-600",
  };
}

export default function JarDetailPage({ me, onSuccess, onTargetViewed }) {
  const { feedback, notify, dismiss } = useFeedback();
  const [editErrors, setEditErrors] = useState({});
  const [editError, setEditError] = useState("");
  /*
   * 앱 전체 OnboardingProvider에서
   * 현재 사용자의 온보딩 상태와 저장 함수를 가져온다.
   */
  const {
    activeTutorialKey,
    savingTutorialKey,
    error: onboardingError,

    // 아직 보지 않은 튜토리얼인지 확인
    shouldShowTutorial,

    finishTutorial,
    openTutorial,
    closeTutorial,
    completeActiveTutorial,
    skipActiveTutorial,
  } = useOnboarding();

  const firstNoteButtonRef = useRef(null);
  const chatGuideButtonRef = useRef(null);

  /*
   * DAILY_DRAW 안내에서 강조할
   * 실제 "추억 쪽지 뽑기" 버튼이다.
   *
   * TutorialSpotlight가 이 Ref를 이용해서
   * 버튼이 화면 어디에 있는지 알아낸다.
   */
  const dailyDrawTutorialButtonRef =
    useRef(null);

  /*
   * JAR_INVITE 안내에서 초대 관리 모달 안의
   * 실제 입력칸과 버튼 위치를 찾기 위한 Ref들이다.
   */
  const inviteExpiresTutorialRef =
    useRef(null);

  const inviteMaxUsesTutorialRef =
    useRef(null);

  const inviteCreateTutorialRef =
    useRef(null);

  const inviteListTutorialRef = useRef(null);
  const inviteResultTutorialRef =
    useRef(null);

  const inviteShareTutorialRef =
    useRef(null);

  const inviteRevokeTutorialRef =
    useRef(null);

  /*
   * 초대 관리 튜토리얼의 현재 단계 번호
   *
   * 0: 유효 시간
   * 1: 최대 사용 횟수
   * 2: 만들기
   * 3: 생성 결과
   * 4: 링크 공유
   * 5: 폐기
   */
  const [
    jarInviteTutorialStepIndex,
    setJarInviteTutorialStepIndex,
  ] = useState(0);

  /*
   * 튜토리얼을 진행하면서 실제로 새 초대코드를 만들었다면
   * 그 코드의 번호를 기억한다.
   *
   * 그래야 여러 초대코드 중 방금 만든 카드만
   * 정확하게 강조할 수 있다.
   */
  const [
    inviteTutorialCreatedInviteId,
    setInviteTutorialCreatedInviteId,
  ] = useState(null);

  const [noteGuideResult, setNoteGuideResult] = useState(null);
  const [detailGuideStep, setDetailGuideStep] = useState(0);
  const [noteComposerOpen, setNoteComposerOpen] = useState(false);

  // 지금 어떤 댓글 아래에 답글 입력창을 열었는지 저장
  const [replyTargetCommentId, setReplyTargetCommentId] = useState(null);

  // 댓글별 답글 입력값 저장
  // 예:
  // {
  //   10: "첫 번째 댓글에 쓰는 답글",
  //   20: "두 번째 댓글에 쓰는 답글"
  // }
  const [replyDraftMap, setReplyDraftMap] = useState({});

  // 어떤 댓글의 답글 목록을 펼쳐서 보고 있는지 저장
  const [replyExpandedMap, setReplyExpandedMap] = useState({});

  // 현재 상세 모달에서 보고 있는 댓글 목록
  const [jarZoomComments, setJarZoomComments] = useState([]);
  const commentPageRef = useRef({ noteId: null, rows: [], pages: 1, cursor: 0, focusId: null });
  const commentRequestRef = useRef(0);
  const [commentPageInfo, setCommentPageInfo] = useState({ hasMore: false, totalCount: 0 });

  // 댓글 로딩 / 에러
  const [jarZoomCommentsLoading, setJarZoomCommentsLoading] = useState(false);
  const [jarZoomCommentsError, setJarZoomCommentsError] = useState("");

  // 새 댓글 입력창 값
  const [commentDraft, setCommentDraft] = useState("");

  // 댓글 등록 / 수정 공통 저장 로딩
  const [commentSubmitting, setCommentSubmitting] = useState(false);

  // 지금 수정 중인 댓글 id
  const [editingCommentId, setEditingCommentId] = useState(null);

  // 수정 textarea 값
  const [editingContent, setEditingContent] = useState("");

  // 삭제 중인 댓글 id
  const [deletingCommentId, setDeletingCommentId] = useState(null);

  // 주소에서 jarId 꺼내기
  const { jarId } = useParams();
  const detailRequests = useRequestGate(jarId);

  // 현재 페이지로 넘어올 때 함께 전달된 state 읽기
  const location = useLocation();

  // 페이지 이동용
  const navigate = useNavigate();

  // 알림에서 들어왔을 때 어느 댓글을 강조할지 저장
  const [focusedCommentId, setFocusedCommentId] = useState(null);

  // 아직 스크롤/강조 처리 전인 댓글 id
  const [pendingFocusCommentId, setPendingFocusCommentId] = useState(null);

  // 같은 location state를 여러 번 처리하지 않도록 막는 ref
  const handledNotificationLocationKeyRef = useRef(null);

  // 삭제 버튼 눌렀을 때 따로 로딩 표시
  const [deleteLoading, setDeleteLoading] = useState(false);

  // NoteSection에게 보내는 열기 신호
  const [noteCreateRequestId, setNoteCreateRequestId] = useState(0);

  // 다음 단계에서 쪽지가 저금통으로 들어가는 좌표 잡을 때 쓸 준비물
  const jarVisualRef = useRef(null);

  const [jarZoomDetailOpen, setJarZoomDetailOpen] = useState(false);
  const [jarZoomDetailNoteId, setJarZoomDetailNoteId] = useState(null);
  const [jarZoomDetailNote, setJarZoomDetailNote] = useState(null);
  const [jarZoomDetailLoading, setJarZoomDetailLoading] = useState(false);
  const [jarZoomDetailError, setJarZoomDetailError] = useState("");

  // 저금통 확대 보기 모달 상태
  const [jarZoomOpen, setJarZoomOpen] = useState(false);
  const [jarZoomNotes, setJarZoomNotes] = useState([]);
  const [jarZoomPagination, setJarZoomPagination] = useState({ page: 0, totalPages: 0, totalElements: 0 });
  const [jarZoomScope, setJarZoomScope] = useState("ALL");
  const jarZoomQueryRef = useRef({ page: 0, q: "", tag: "", scope: "ALL" });
  const jarZoomRequestRef = useRef(0);
  const [jarZoomLoading, setJarZoomLoading] = useState(false);
  const [jarZoomError, setJarZoomError] = useState("");

  // 다른 저금통으로 이동한 뒤 이전 요청이 늦게 도착해 목록을 덮어쓰지 않게 한다.
  useEffect(() => {
    ++jarZoomRequestRef.current;
    jarZoomQueryRef.current = { page: 0, q: "", tag: "", scope: "ALL" };
    setJarZoomScope("ALL");
    setJarZoomNotes([]);
    setJarZoomPagination({ page: 0, totalPages: 0, totalElements: 0 });
    return () => { ++jarZoomRequestRef.current; };
  }, [jarId, me?.userId, me?.id]);

  // 저금통 채팅 모달 상태
  // false면 닫힘, true면 열림
  const [jarChatOpen, setJarChatOpen] = useState(false);

  // 한 눈에 보는 저금통 정보 모달 상태
  const [jarInfoOpen, setJarInfoOpen] = useState(false);

  // 멤버 목록 모달 상태
  const [memberListOpen, setMemberListOpen] = useState(false);
  const [memberRoleGuideOpen, setMemberRoleGuideOpen] = useState(false);

  // 초대 관리 모달 상태
  const [inviteManageOpen, setInviteManageOpen] = useState(false);

  // 추억 쪽지 뽑기 모달 상태
  // false면 닫힘, true면 열림
  const [memoryDrawOpen, setMemoryDrawOpen] = useState(false);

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

  // 채팅방 밖에서 보여줄 안 읽은 채팅 개수
  const [chatUnreadCount, setChatUnreadCount] = useState(0);

  const [jarZoomReactingNoteId, setJarZoomReactingNoteId] = useState(null);

  // 설정 수정 모달 상태
  const [editOpen, setEditOpen] = useState(false);
  const [editLoading, setEditLoading] = useState(false);

  // 수정 폼 상태
  const [editForm, setEditForm] = useState({
    name: "",
    description: "",
    // 새 기본값은 라벤더로 둔다.
    theme: "LAVENDER",
    maxMembers: "2",
    openMode: "ALL_AT_ONCE",
    lockLevel: "HIDDEN",
    openAt: "",
  });

// 저금통 상세를 조회한다. 로그인 계정은 App에서 전달한다.
const {
  jar,
  setJar,
  loading,
  error,
  errorStatus,
  sessionExpired,
  loadJarDetail,
} = useJarDetail(jarId);

/*
 * 현재 로그인한 사용자 ID
 *
 * 서버 응답에 따라 userId 또는 id라는 이름으로 올 수 있어서
 * 두 가지를 순서대로 확인한다.
 */
const currentUserId = me?.userId ?? me?.id ?? null;
const loadedJarId = jar?.jarId;
useEffect(() => {
  if (!loading && !error && loadedJarId && String(loadedJarId) === jarId) {
    onTargetViewed?.(loadedJarId);
  }
}, [loadedJarId, jarId, loading, error, onTargetViewed]);

const hasLoadedZoomNote = Boolean(jarZoomDetailNote);
useEffect(() => {
  if (!jarZoomDetailOpen || !hasLoadedZoomNote || jarZoomDetailLoading || !jarZoomDetailNoteId) return;

  // 댓글 목록에 로드됐더라도 접혀 있는 답글은 사용자가 펼칠 때 읽음 처리한다.
  const visibleCommentIds = [];
  const pending = jar?.isOpen && !jarZoomCommentsLoading && !jarZoomCommentsError ? [...jarZoomComments] : [];
  while (pending.length > 0) {
    const comment = pending.pop();
    if (comment.commentId) visibleCommentIds.push(comment.commentId);
    if (replyExpandedMap[comment.commentId] && comment.replies) pending.push(...comment.replies);
  }
  onTargetViewed?.(jarId, jarZoomDetailNoteId, visibleCommentIds);
}, [jarId, jar?.isOpen, jarZoomDetailOpen, hasLoadedZoomNote, jarZoomDetailNoteId,
  jarZoomDetailLoading, jarZoomComments, jarZoomCommentsLoading, jarZoomCommentsError,
  replyExpandedMap, onTargetViewed]);

/*
 * 최종 디자인 이미지는 짧은 Presigned URL을 사용한다.
 * URL이 만료됐을 때만 기존 Jar 화면을 유지한 채 상세를 다시 조회해
 * 새 URL을 받아오도록 한다.
 */
const reloadJarDesignImage = useCallback(
  () => loadJarDetail({
    silent: true,
    keepCurrentOnError: true,
    suppressError: true,
  }),
  [loadJarDetail]
);

/*
 * 채팅 unread 개수를 서버 기준으로 다시 맞추는 함수
 *
 * 평소에는 WebSocket 이벤트로 숫자를 올리고,
 * 아래 상황에서만 REST API를 한 번 호출한다.
 *
 * - 저금통 상세 페이지 첫 진입
 * - WebSocket 재연결
 * - 다른 탭에 갔다가 현재 화면으로 복귀
 * - 채팅 모달을 닫은 직후
 */
const loadChatUnreadCount = useCallback(async () => {
  if (!jarId) {
    return;
  }

  try {
    const data = await getChatUnreadCount(jarId);

    setChatUnreadCount(
      Number(data?.unreadCount || 0)
    );
  } catch {
    /*
     * 일시적인 네트워크 오류가 발생하더라도
     * 현재 화면에 보이던 unread 숫자는 유지한다.
     *
     * 기존처럼 무조건 0으로 바꾸면
     * 실제 안 읽은 메시지가 있는데도 뱃지가 사라질 수 있다.
     */
  }
}, [jarId]);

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

    try {
      const alreadySeen =
        sessionStorage.getItem(jarOpenCelebrationStorageKey) === "seen";

      if (alreadySeen && !replay) {
        return;
      }
    } catch {
      // 저장소를 사용할 수 없어도 모달은 정상적으로 보여준다.
    }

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
   * 오픈 시간 REST 보정 조회 역할
   *
   * 저금통이 아직 잠겨 있다면 openAt 시간까지 기다렸다가
   * GET /api/v1/jars/{jarId}를 다시 호출한다.
   *
   * WebSocket을 놓쳐도 이 REST 요청으로
   * 서버의 최신 isOpen 상태를 가져올 수 있다.
   */
  useEffect(() => {
    if (!jarId) {
      return;
    }

    if (!jar?.openAt) {
      return;
    }

    /*
     * 이미 열린 저금통은 더 확인할 필요가 없다.
     */
    if (jar.isOpen) {
      return;
    }

    const openAtTime = new Date(jar.openAt).getTime();

    /*
     * 날짜 값이 잘못된 경우 타이머를 만들지 않는다.
     */
    if (!Number.isFinite(openAtTime)) {
      return;
    }

    let stopped = false;
    let timeoutId = null;

    /*
     * 브라우저 setTimeout이 한 번에 기다릴 수 있는
     * 안전한 최대 시간은 약 24일 정도다.
     *
     * 오픈일이 더 멀면 최대 시간만 기다린 뒤
     * 남은 시간을 다시 계산한다.
     */
    const MAX_SAFE_TIMEOUT = 2_147_000_000;

    /*
     * 오픈 시간이 지난 뒤 조회가 실패하거나
     * 서버 시간이 아직 도달하지 않은 경우에는 5초 뒤 다시 확인한다.
     */
    let checkedAfterOpenTime = false;

    async function checkJarOpenState() {
      /*
       * GET 상세 API 안에서 서버가 오픈 시간을 다시 확인한다.
       *
       * 서버의 ensureOpenedIfDue()가 실행되므로
       * 스케줄러가 늦어도 이 조회가 저금통을 보정 오픈할 수 있다.
       */
      await loadJarDetail({ silent: true });
    }

    function scheduleNextCheck() {
      if (stopped) {
        return;
      }

      const remainingTime = openAtTime - Date.now();

      let delay;

      if (remainingTime > 0) {
        /*
         * 오픈 시간보다 약 0.5초 뒤에 조회한다.
         * 너무 정확히 같은 순간 요청하면 서버 시간과 미세하게 어긋날 수 있기 때문이다.
         */
        delay = Math.min(
          remainingTime + 500,
          MAX_SAFE_TIMEOUT
        );
      } else if (!checkedAfterOpenTime) {
        /*
         * 이미 오픈 시간이 지났다면 처음에는 빠르게 확인한다.
         */
        delay = 500;
      } else {
        /*
         * 일시적인 네트워크 문제 등이 있으면 5초 뒤 다시 확인한다.
         */
        delay = 5000;
      }

      timeoutId = window.setTimeout(async () => {
        if (Date.now() >= openAtTime) {
          checkedAfterOpenTime = true;
        }

        await checkJarOpenState();

        /*
         * REST 응답으로 jar.isOpen=true가 되면
         * 이 Effect가 다시 실행되면서 cleanup이 호출된다.
         *
         * 아직 잠겨 있으면 다음 확인을 예약한다.
         */
        if (!stopped) {
          scheduleNextCheck();
        }
      }, delay);
    }

    /*
     * 탭을 다른 곳에 두었다가 돌아온 경우에도
     * 즉시 서버 상태를 다시 확인한다.
     */
    function refreshWhenReturningToPage() {
      if (document.visibilityState === "visible") {
        checkJarOpenState();
      }
    }

    scheduleNextCheck();

    window.addEventListener("focus", refreshWhenReturningToPage);
    document.addEventListener(
      "visibilitychange",
      refreshWhenReturningToPage
    );

    return () => {
      stopped = true;

      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }

      window.removeEventListener(
        "focus",
        refreshWhenReturningToPage
      );

      document.removeEventListener(
        "visibilitychange",
        refreshWhenReturningToPage
      );
    };
  }, [
    jarId,
    jar?.openAt,
    jar?.isOpen,
    loadJarDetail,
  ]);

  // useJarMembers: 멤버 목록/강퇴/역할 변경/나가기
  const {
    members,
    membersLoading,
    membersError,
    loadMembers,
    sortedMembers,
    roleUpdateLoadingId,
    kickLoadingId,
    leaveLoading,
    canLeaveJar,
    canChangeMemberRole,
    canKickMembers,
    handleLeaveJar,
    handleChangeMemberRole,
    handleKickMember,
  } = useJarMembers({
    jarId,
    jar,
    navigate,
    loadJarDetail,
  });

  // useJarInvites: 초대코드 생성/조회/폐기
  const {
    invites,
    invitesLoading,
    invitesError,
    loadInvites,
    inviteForm,
    setInviteForm,
    createInviteLoading,
    revokeLoadingId,
    invitePage,
    setInvitePage,
    canManageInvites,
    activeInviteCount,
    invitePageCount,
    pagedInvites,
    getInviteUrl,
    handleCreateInvite,
    handleCopyInviteUrl,
    handleCopyInviteCode,
    handleRevokeInvite,
  } = useJarInvites({ jarId, jar });

  /*
   * 현재 JAR_INVITE 안내가 열려 있는지 확인한다.
   */
  const isJarInviteTutorialOpen =
    activeTutorialKey ===
    ONBOARDING_TUTORIAL_KEY.JAR_INVITE;

  /*
   * 완료 또는 건너뛰기 상태를
   * 백엔드에 저장 중인지 확인한다.
   */
  const isJarInviteTutorialSaving =
    savingTutorialKey ===
    ONBOARDING_TUTORIAL_KEY.JAR_INVITE;

  /*
   * 현재 초대 관리 안내 단계
   */
  const currentJarInviteTutorialStep =
    JAR_INVITE_TUTORIAL_STEPS[
      jarInviteTutorialStepIndex
    ] ?? JAR_INVITE_TUTORIAL_STEPS[0];

  const isFirstJarInviteTutorialStep =
    jarInviteTutorialStepIndex === 0;

  const isLastJarInviteTutorialStep =
    jarInviteTutorialStepIndex ===
    JAR_INVITE_TUTORIAL_STEPS.length - 1;

  /*
   * 방금 만든 초대코드가 있다면 그 코드를 우선 사용한다.
   *
   * 그렇지 않고 이미 초대코드가 존재한다면
   * 현재 첫 번째 코드를 안내 대상으로 사용한다.
   */
  const inviteTutorialTargetInviteId =
    inviteTutorialCreatedInviteId ??
    pagedInvites[0]?.inviteId ??
    null;

  /*
   * 현재 단계에 맞는 실제 DOM Ref 선택
   */
  let jarInviteTutorialTargetRef =
    inviteExpiresTutorialRef;

  if (
    currentJarInviteTutorialStep?.targetKey ===
    JAR_INVITE_TUTORIAL_TARGET.MAX_USES
  ) {
    jarInviteTutorialTargetRef =
      inviteMaxUsesTutorialRef;
  }

  if (
    currentJarInviteTutorialStep?.targetKey ===
    JAR_INVITE_TUTORIAL_TARGET.CREATE
  ) {
    jarInviteTutorialTargetRef =
      inviteCreateTutorialRef;
  }

  if (
    currentJarInviteTutorialStep?.targetKey ===
    JAR_INVITE_TUTORIAL_TARGET.RESULT
  ) {
    jarInviteTutorialTargetRef =
      inviteResultTutorialRef;
  }

  if (
    currentJarInviteTutorialStep?.targetKey ===
    JAR_INVITE_TUTORIAL_TARGET.SHARE
  ) {
    jarInviteTutorialTargetRef =
      inviteShareTutorialRef;
  }

  if (
    currentJarInviteTutorialStep?.targetKey ===
    JAR_INVITE_TUTORIAL_TARGET.REVOKE
  ) {
    jarInviteTutorialTargetRef =
      inviteRevokeTutorialRef;
  }

  const inviteStepTarget = currentJarInviteTutorialStep?.targetKey;
  const isInviteResultStep = inviteStepTarget === JAR_INVITE_TUTORIAL_TARGET.RESULT;
  const needsCreatedInvite = isInviteResultStep ||
    inviteStepTarget === JAR_INVITE_TUTORIAL_TARGET.SHARE ||
    inviteStepTarget === JAR_INVITE_TUTORIAL_TARGET.REVOKE;
  const inviteTargetRemoved = needsCreatedInvite && !pagedInvites.some(
    (invite) => Number(invite.inviteId) === Number(inviteTutorialTargetInviteId)
  );
  if (inviteTargetRemoved) jarInviteTutorialTargetRef = inviteListTutorialRef;

  /*
   * 초대 관리 튜토리얼의 다음 단계 또는 완료 처리
   */
  const handleJarInviteTutorialNext =
    useCallback(async () => {
      if (
        !isJarInviteTutorialOpen ||
        isJarInviteTutorialSaving
      ) {
        return;
      }

      /*
       * 마지막 단계가 아니면
       * 단순히 다음 안내로 이동한다.
       */
      if (!isLastJarInviteTutorialStep && !inviteTargetRemoved) {
        setJarInviteTutorialStepIndex(
          (previousIndex) =>
            Math.min(
              previousIndex + 1,
              JAR_INVITE_TUTORIAL_STEPS.length - 1
            )
        );

        return;
      }

      /*
       * 마지막까지 확인했다면
       * DB에 COMPLETED 상태로 저장한다.
       */
      try {
        await completeActiveTutorial();
      } catch {
        // 오류는 기존 OnboardingProvider의 error를 통해 보여준다.
      }
    }, [
      isJarInviteTutorialOpen,
      isJarInviteTutorialSaving,
      isLastJarInviteTutorialStep,
      inviteTargetRemoved,
      completeActiveTutorial,
    ]);

  /*
   * 이전 단계 이동
   */
  const handleJarInviteTutorialPrevious =
    useCallback(() => {
      if (
        !isJarInviteTutorialOpen ||
        isJarInviteTutorialSaving
      ) {
        return;
      }

      setJarInviteTutorialStepIndex(
        (previousIndex) =>
          Math.max(
            previousIndex - 1,
            0
          )
      );
    }, [
      isJarInviteTutorialOpen,
      isJarInviteTutorialSaving,
    ]);

  /*
   * 건너뛰기
   */
  const handleJarInviteTutorialSkip =
    useCallback(async () => {
      if (
        !isJarInviteTutorialOpen ||
        isJarInviteTutorialSaving
      ) {
        return;
      }

      try {
        await skipActiveTutorial();
      } catch {
        // 저장 실패 시 현재 튜토리얼을 그대로 유지한다.
      }
    }, [
      isJarInviteTutorialOpen,
      isJarInviteTutorialSaving,
      skipActiveTutorial,
    ]);

  /*
   * 초대코드 생성 폼 처리
   *
   * 일반 사용에서는 기존 초대코드 생성 기능을 그대로 실행한다.
   *
   * JAR_INVITE 튜토리얼의 "초대코드 만들기" 단계에서는
   * 실제 초대코드가 만들어진 뒤
   * 방금 만들어진 초대코드를 기억하고 다음 안내로 이동한다.
   */
  const handleInviteTutorialCreateSubmit =
    useCallback(
      async (event) => {
        /*
         * 기존 useJarInvites가 가지고 있는
         * 실제 초대코드 생성 기능을 실행한다.
         */
        const created =
          await handleCreateInvite(event);

        /*
         * API 요청이 실패했다면
         * 튜토리얼도 다음 단계로 넘어가지 않는다.
         */
        if (!created) {
          return;
        }

        /*
         * 현재 초대 관리 튜토리얼이 아니거나
         * "초대코드 만들기" 단계가 아니라면
         * 일반 생성 기능만 실행하고 끝낸다.
         */
        if (
          !isJarInviteTutorialOpen ||
          currentJarInviteTutorialStep?.targetKey !==
            JAR_INVITE_TUTORIAL_TARGET.CREATE
        ) {
          return;
        }

        /*
         * 방금 생성한 초대코드 ID를 기억한다.
         *
         * 여러 코드가 있어도 이후 안내에서
         * 방금 만든 초대코드 카드만 정확하게 강조할 수 있다.
         */
        setInviteTutorialCreatedInviteId(
          created.inviteId ?? null
        );

        /*
         * "초대코드 만들기" 단계가 끝났으므로
         * 생성 결과를 설명하는 다음 단계로 이동한다.
         */
        setJarInviteTutorialStepIndex(
          (previousIndex) =>
            Math.min(
              previousIndex + 1,
              JAR_INVITE_TUTORIAL_STEPS.length - 1
            )
        );
      },
      [
        handleCreateInvite,
        isJarInviteTutorialOpen,
        currentJarInviteTutorialStep,
      ]
    );
  /*
   * 초대 관리 모달 닫기
   *
   * 초대 관리 튜토리얼이 진행 중이라면
   * 튜토리얼도 함께 닫는다.
   *
   * 여기서는 SKIPPED로 저장하지 않는다.
   * 사용자가 다음에 초대 관리를 다시 열면
   * 처음부터 안내를 다시 받을 수 있다.
   */
  const handleCloseInviteManage =
    useCallback(() => {
      if (isJarInviteTutorialOpen) {
        closeTutorial();
      }

      setInviteManageOpen(false);
    }, [
      isJarInviteTutorialOpen,
      closeTutorial,
    ]);
  /*
   * 초대 관리 모달 최초 이용 안내
   *
   * OWNER 또는 ADMIN이 초대 관리 화면을 열었고,
   * 아직 JAR_INVITE 튜토리얼을 완료하거나 건너뛰지 않았다면
   * 자동으로 첫 번째 안내를 시작한다.
   *
   * 한 번 COMPLETED 또는 SKIPPED로 저장된 사용자는
   * 다음부터 자동으로 표시되지 않는다.
   */
  useEffect(() => {
    /*
     * 초대 관리 모달이 닫혀 있으면
     * 안내할 화면 자체가 없으므로 시작하지 않는다.
     */
    if (!inviteManageOpen) {
      return undefined;
    }

    /*
     * OWNER / ADMIN이 아니라면
     * 초대 관리 기능을 사용할 수 없으므로 안내하지 않는다.
     */
    if (!canManageInvites) {
      return undefined;
    }

    /*
     * 초대 목록을 불러오는 중이거나
     * 조회 오류가 있다면 화면이 준비될 때까지 기다린다.
     */
    if (
      invitesLoading ||
      invitesError
    ) {
      return undefined;
    }

    /*
     * 다른 튜토리얼이 이미 열려 있다면
     * 두 개를 동시에 보여주지 않는다.
     */
    if (activeTutorialKey !== null) {
      return undefined;
    }

    /*
     * DB에서 이미 완료 또는 건너뛰기한 사용자라면
     * 자동 안내를 다시 보여주지 않는다.
     */
    if (
      !shouldShowTutorial(
        ONBOARDING_TUTORIAL_KEY.JAR_INVITE
      )
    ) {
      return undefined;
    }

    /*
     * 안내를 항상 첫 단계부터 시작한다.
     */
    setJarInviteTutorialStepIndex(0);

    /*
     * 이전에 만들어둔 초대코드 기억도 초기화한다.
     */
    setInviteTutorialCreatedInviteId(null);

    /*
     * 최신 초대코드가 첫 화면에 나타나도록
     * 초대코드 페이지도 1페이지로 맞춘다.
     */
    setInvitePage(1);

    /*
     * JarMenuModal과 내부 input이
     * DOM에 완전히 만들어진 뒤 위치를 찾도록
     * 아주 잠깐 기다렸다가 튜토리얼을 연다.
     */
    const timerId =
      window.setTimeout(() => {
        openTutorial(
          ONBOARDING_TUTORIAL_KEY.JAR_INVITE
        );
      }, 200);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [
    inviteManageOpen,
    canManageInvites,
    invitesLoading,
    invitesError,
    activeTutorialKey,
    shouldShowTutorial,
    openTutorial,
    setInvitePage,
  ]);

  const noteGuideKey = ONBOARDING_TUTORIAL_KEY.JAR_DETAIL;
  const dailyDrawGuideKey = ONBOARDING_TUTORIAL_KEY.DAILY_DRAW;
  const readyForReplay = !loading && !error && Number(jar?.jarId) === Number(jarId) &&
    !jarOpenCelebrationOpen && !editOpen && !inviteManageOpen && !memoryDrawOpen &&
    !jarZoomOpen && !jarZoomDetailOpen && !jarChatOpen && !jarInfoOpen && !memberListOpen;
  useOnboardingReplay(noteGuideKey, readyForReplay);
  useOnboardingReplay(dailyDrawGuideKey, readyForReplay);

  const isDailyDrawTutorialOpen = activeTutorialKey === dailyDrawGuideKey;
  const isDailyDrawTutorialSaving = savingTutorialKey === dailyDrawGuideKey;
  const isNoteGuideReplay = activeTutorialKey === noteGuideKey;
  const currentGuideResult = noteGuideResult?.jarId === jarId &&
    noteGuideResult.userId === currentUserId ? noteGuideResult : null;
  const showNoteGuide = isNoteGuideReplay || (
    !activeTutorialKey && jar?.myRole === "OWNER" &&
    (shouldShowTutorial(noteGuideKey) || currentGuideResult?.failed)
  );

  useEffect(() => {
    setDetailGuideStep(0);
  }, [jarId, showNoteGuide]);

  const detailGuideSteps = [
    { ref: firstNoteButtonRef, title: "첫 추억을 담아보세요",
      description: "새 쪽지 쓰기를 눌러 기억하고 싶은 이야기나 사진을 담아보세요." },
    { ref: chatGuideButtonRef, title: "저금통에서 함께 이야기해요",
      description: "저금통 채팅에서 함께 추억을 담는 사람들과 이야기할 수 있어요." },
    { ref: dailyDrawTutorialButtonRef, title: "추억을 한 장씩 다시 만나요",
      description: "저금통이 열린 뒤 추억 쪽지 뽑기에서 매일 한 장씩 꺼내 볼 수 있어요." },
  ];
  const currentDetailStep = detailGuideSteps[detailGuideStep];
  const didSaveNote = currentGuideResult?.noteSaved === true;
  const lastDetailStep = detailGuideStep === detailGuideSteps.length - 1;

  // 안내 저장에 실패해도 이미 저장된 쪽지는 유지하고 안내 상태만 다시 저장한다.
  async function saveNoteGuide(status, noteSaved = false) {
    setNoteGuideResult({ jarId, userId: currentUserId, status, noteSaved, failed: false });
    try {
      const result = await finishTutorial(noteGuideKey, status);
      if (result) {
        setNoteGuideResult(null);
        return;
      }
    } catch {
      // 실패 상태는 쪽지 작성 오류와 분리해 안내 영역에 표시한다.
    }
    setNoteGuideResult({ jarId, userId: currentUserId, status, noteSaved, failed: true });
  }

  function handleNoteCreated() {
    if (showNoteGuide) void saveNoteGuide(ONBOARDING_STATUS.COMPLETED, true);
  }

  // useJarDailyDraw: 오늘의 추억 한 장
  const {
    dailyDrawToday,
    dailyDrawHistory,
    dailyDrawHistoryPagination,
    dailyDrawLoading,
    dailyDrawDrawing,
    dailyDrawError,
    dailyDrawRealtimeMessage,
    setDailyDrawRealtimeMessage,
    dailyDrawRealtimeMessageTimerRef,
    showMemoryDrawBadge,
    loadDailyDrawToday,
    loadDailyDrawHistory,
    refreshDailyDraw,
    handleDrawDailyDrawToday,
  } = useJarDailyDraw({
    jarId,
    jar,
    memoryDrawOpen,
    loadJarZoomNotes,
  });

  // seJarRealtimeEvents: WebSocket 실시간 이벤트
  useJarRealtimeEvents({
    jarId,
    jar,
    me,
    // 채팅 unread 실시간 갱신에 필요한 값
    jarChatOpen,
    setChatUnreadCount,
    loadChatUnreadCount,
    navigate,
    loadMembers,
    loadJarDetail,
    loadInvites,
    jarZoomOpen,
    setJar,
    jarOpenCelebrationTimerRef,
    showJarOpenCelebration,
    setNoteSectionRefreshKey,
    loadJarZoomNotes,
    jarZoomDetailOpen,
    jarZoomDetailNoteId,
    handleOpenJarZoomNoteDetail,
    loadJarZoomComments,
    patchCommentCountEverywhere,
    patchJarZoomDetailNote,
    patchJarZoomNoteInList,
    loadDailyDrawToday,
    loadDailyDrawHistory,
    dailyDrawRealtimeMessageTimerRef,
    setDailyDrawRealtimeMessage,
  });

  // 알림에서 /jars/:jarId 로 들어왔을 때
  // 1) 저금통 확대 모달 열고
  // 2) 해당 쪽지 상세 모달 열고
  // 3) 필요하면 특정 댓글까지 찾는 흐름
  useEffect(() => {
    const fromNotification = !!location.state?.fromNotification;
    const focusNoteId = location.state?.focusNoteId
      ? Number(location.state.focusNoteId)
      : null;
    const focusCommentId = location.state?.focusCommentId
      ? Number(location.state.focusCommentId)
      : null;

    if (!jar) return;
    if (!fromNotification) return;
    if (!focusNoteId) return;

    // 같은 navigation entry는 한 번만 처리
    if (handledNotificationLocationKeyRef.current === location.key) {
      return;
    }

    handledNotificationLocationKeyRef.current = location.key;

    async function openFromNotification() {
      // 저금통 확대 모달 먼저 열기
      setJarZoomOpen(true);

      // 오른쪽 목록도 같이 채워두면 화면이 자연스러워
      // 목록 조회는 모달의 열림 효과가 한 번만 담당한다.

      // 쪽지 상세 열기 + 필요하면 댓글 포커스 정보도 같이 넘기기
      await handleOpenJarZoomNoteDetail(focusNoteId, {
        focusCommentId,
      });
    }

    openFromNotification();
  }, [jar, location.key, location.state]);

  // 댓글 목록이 준비되면
  // - 목표 댓글이 대댓글인지 찾아서 부모 답글 목록을 펼치고
  // - 그 댓글 위치로 스크롤하고
  // - 잠깐 강조해줘
  useEffect(() => {
    if (!jarZoomDetailOpen) return;
    if (!pendingFocusCommentId) return;
    if (jarZoomCommentsLoading) return;
    if (!Array.isArray(jarZoomComments) || jarZoomComments.length === 0) return;

    const path = findCommentPath(jarZoomComments, pendingFocusCommentId);

    // 못 찾았으면 무한 대기하지 않게 정리
    if (!path) {
      setPendingFocusCommentId(null);
      return;
    }

    // 마지막은 진짜 target 댓글이고,
    // 앞쪽 id들은 "이 댓글을 보려면 펼쳐야 하는 부모 댓글"이야.
    const parentIdsToExpand = path.slice(0, -1);

    if (parentIdsToExpand.length > 0) {
      setReplyExpandedMap((prev) => {
        const next = { ...prev };

        parentIdsToExpand.forEach((commentId) => {
          next[commentId] = true;
        });

        return next;
      });
    }

    const targetId = Number(pendingFocusCommentId);

    const scrollTimer = window.setTimeout(() => {
      const targetElement = document.getElementById(`jar-comment-${targetId}`);

      if (targetElement) {
        targetElement.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }

      setFocusedCommentId(targetId);
    }, 180);

    const clearHighlightTimer = window.setTimeout(() => {
      setFocusedCommentId((prev) =>
        Number(prev) === targetId ? null : prev
      );
    }, 2600);

    setPendingFocusCommentId(null);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearHighlightTimer);
    };
  }, [
    jarZoomDetailOpen,
    jarZoomComments,
    jarZoomCommentsLoading,
    pendingFocusCommentId,
  ]);

  /*
   * 저금통 상세 페이지에 처음 들어왔을 때
   * 서버 기준 unread 개수를 한 번만 조회한다.
   *
   * jarId 또는 로그인 사용자가 바뀌면
   * 이전 저금통의 숫자를 잠시 보여주지 않도록 먼저 0으로 초기화한다.
   */
  useEffect(() => {
    if (!jarId || currentUserId == null) {
      return;
    }

    setChatUnreadCount(0);
    void loadChatUnreadCount();
  }, [
    jarId,
    currentUserId,
    loadChatUnreadCount,
  ]);

  /*
   * 다른 브라우저 탭이나 다른 프로그램을 보고 있다가
   * 현재 화면으로 돌아왔을 때 unread 개수를 한 번 다시 맞춘다.
   *
   * focus와 visibilitychange가 거의 동시에 실행될 수 있기 때문에
   * 100ms 타이머로 합쳐서 REST 요청이 한 번만 나가도록 한다.
   */
  useEffect(() => {
    if (
      !jarId ||
      currentUserId == null ||
      jarChatOpen
    ) {
      return;
    }

    let refreshTimerId = null;

    function refreshChatUnreadWhenReturning() {
      // 아직 화면이 숨겨져 있으면 조회하지 않는다.
      if (document.visibilityState !== "visible") {
        return;
      }

      /*
       * focus와 visibilitychange가 연달아 발생하면
       * 앞에서 예약한 요청을 지우고 마지막 요청 하나만 남긴다.
       */
      if (refreshTimerId) {
        window.clearTimeout(refreshTimerId);
      }

      refreshTimerId = window.setTimeout(() => {
        void loadChatUnreadCount();
      }, 100);
    }

    window.addEventListener(
      "focus",
      refreshChatUnreadWhenReturning
    );

    document.addEventListener(
      "visibilitychange",
      refreshChatUnreadWhenReturning
    );

    return () => {
      if (refreshTimerId) {
        window.clearTimeout(refreshTimerId);
      }

      window.removeEventListener(
        "focus",
        refreshChatUnreadWhenReturning
      );

      document.removeEventListener(
        "visibilitychange",
        refreshChatUnreadWhenReturning
      );
    };
  }, [
    jarId,
    currentUserId,
    jarChatOpen,
    loadChatUnreadCount,
  ]);

    useEffect(() => {
      // 다른 멤버의 실시간 변경이 도착해도 현재 작성 중인 수정 내용은 보존한다.
      if (!jar || editOpen) return;

      setEditForm({
        name: jar.name ?? "",
        description: jar.description ?? "",

        /*
         * 오래된 저금통이 COUPLE 같은 예전 테마를 가지고 있어도
         * 현재 서버가 지원하는 SPRING 같은 값으로 바꿔서 폼에 넣는다.
         */
        theme: normalizeJarTheme(jar.theme),

        maxMembers: String(jar.maxMembers ?? 2),
        openMode: jar.openMode ?? "ALL_AT_ONCE",
        lockLevel: jar.lockLevel ?? "HIDDEN",
        openAt: formatJarOpenTime(jar.openAt),
      });
    }, [jar, editOpen]);

    useEffect(() => {
      if (!jar) return;
    }, [jar]);

  // 삭제 버튼 클릭
  async function handleDelete() {
    if (jar?.favorite) {
      notify("즐겨찾기에 추가한 저금통이에요. 즐겨찾기를 해제한 뒤 삭제할 수 있어요.");
      return;
    }

    const ok = window.confirm(
      "이 저금통을 삭제하면 되돌리기 어려울 수 있어요.\n정말 삭제할까요?"
    );

    if (!ok) return;

    setDeleteLoading(true);

    try {
      // DELETE 같은 요청은 CSRF 토큰을 먼저 받아두는 흐름을 맞춰주는 게 안전해요.
      await fetchCsrf();
      await apiClient.delete(`/api/v1/jars/${jarId}`);

      onSuccess?.("저금통이 삭제되었어요.");
      navigate("/jars", { replace: true });
    } catch (e) {
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "저금통 삭제에 실패했어요.";

      notify(serverMessage);
    } finally {
      setDeleteLoading(false);
    }
  }

async function handleUpdateJar(e) {
  e.preventDefault();
  if (editLoading) return;
  setEditError("");
  setEditErrors({});

  if (!canEditJar) {
    setEditError("저금통 수정은 방장 또는 관리자만 할 수 있어요.");
    return;
  }

  const trimmedName = editForm.name.trim();
  const trimmedDescription = editForm.description.trim();
  const maxMembers = Number(editForm.maxMembers);

  if (!trimmedName) {
    setEditErrors({ name: "저금통 이름을 입력해 주세요." });
    return;
  }

  if (!Number.isFinite(maxMembers) || maxMembers < 2 || maxMembers > 50) {
    setEditErrors({ maxMembers: "최대 인원은 2명 이상 50명 이하로 입력해 주세요." });
    return;
  }

  if (!editForm.openAt) {
    setEditErrors({ openAt: "오픈일을 입력해 주세요." });
    return;
  }

  const originalOpenAt = formatJarOpenTime(jar.openAt);
  if (editForm.openAt !== originalOpenAt && !isFutureJarOpenTime(editForm.openAt)) {
    setEditErrors({ openAt: "한국 시간 기준으로 지금보다 나중인 오픈 시간을 정해 주세요." });
    return;
  }

  setEditLoading(true);

  try {
    await fetchCsrf();

    /*
     * 저금통 수정 요청 데이터 만들기
     *
     * 이름, 설명, 테마, 최대 인원은 기본 수정 정보이므로 항상 보낸다.
     *
     * openAt, openMode, lockLevel은
     * 기존 값과 달라졌을 때만 요청에 넣는다.
     *
     * 이렇게 하면 테마만 수정했는데도 서버가
     * 오픈 정책 변경으로 잘못 판단하는 일을 막을 수 있다.
     */
    const updatePayload = {
      name: trimmedName,
      description: trimmedDescription,
      theme: editForm.theme,
      maxMembers,
    };

    /*
     * 서버에서 받은 openAt은 +09:00 같은 시간대 정보가 들어 있을 수 있어.
     *
     * datetime-local 입력값과 같은 모양으로 바꾼 뒤 비교해야
     * 같은 시간을 서로 다르다고 잘못 판단하지 않는다.
     */
    // 오픈 날짜가 실제로 바뀌었을 때만 전송
    if (editForm.openAt !== originalOpenAt) {
      updatePayload.openAt = editForm.openAt;
    }

    // 오픈 방식이 실제로 바뀌었을 때만 전송
    if (editForm.openMode !== jar.openMode) {
      updatePayload.openMode = editForm.openMode;
    }

    // 잠금 단계가 실제로 바뀌었을 때만 전송
    if (editForm.lockLevel !== jar.lockLevel) {
      updatePayload.lockLevel = editForm.lockLevel;
    }

    // 완성된 수정 데이터를 서버에 전송
    await apiClient.patch(`/api/v1/jars/${jarId}`, updatePayload);

    await loadJarDetail();
    await loadMembers();

    setEditOpen(false);
    notify("저금통 설정을 수정했어요.", "success");
  } catch (e) {
    const serverMessage =
      e?.response?.data?.error?.message ||
      e?.response?.data?.message ||
      e?.message ||
      "저금통 수정에 실패했어요.";

    setEditError(serverMessage);
  } finally {
    setEditLoading(false);
  }
}

// 숫자 1 올려서 NoteSection에게 열어! 보냄
function handleOpenNoteComposer() {
  setNoteCreateRequestId((prev) => prev + 1);
}

// 쪽지가 날아가서 들어갈 "저금통 입구" 좌표를 계산해 주는 함수
function getJarDropTargetRect() {
  // 기본·커스텀 모두 실제 입구 중심을 쓴다. 이미지 오류 등으로 입구가 없으면 애니메이션만 생략한다.
  return measureJarDropTarget(jarVisualRef.current);
}

// 확대 모달에서 보여줄 쪽지 목록 불러오기
async function loadJarZoomNotes(options = {}) {
  const query = { ...jarZoomQueryRef.current, ...options };
  query.scope = noteViewScope(jar?.isOpen, query.scope);
  // 범위를 바꾼 직후 이전 목록을 지워 내 쪽지 탭에 전체 목록이 잠깐 보이지 않게 한다.
  if (query.scope !== jarZoomQueryRef.current.scope) {
    setJarZoomNotes([]);
    setJarZoomPagination({ page: 0, totalPages: 0, totalElements: 0 });
  }
  jarZoomQueryRef.current = { page: query.page, q: query.q, tag: query.tag, scope: query.scope };
  setJarZoomScope(query.scope);
  const requestId = ++jarZoomRequestRef.current;
  setJarZoomLoading(true);
  setJarZoomError("");

  try {
    const res = await apiClient.get(`/api/v1/jars/${jarId}/notes${query.scope === "MINE" ? "/mine" : ""}`, {
      params: {
        page: query.page,
        size: 3,
        q: query.q,
        tag: query.tag,
      },
    });

    const items = normalizeJarZoomNotes(res.data?.data);
    if (requestId !== jarZoomRequestRef.current) return;
    const totalPages = res.data?.data?.totalPages || 0;
    if (query.page > 0 && query.page >= Math.max(1, totalPages)) {
      // 마지막 페이지의 쪽지가 삭제되면 빈 페이지에 머물지 않고 남은 마지막 페이지를 조회한다.
      return loadJarZoomNotes({ ...query, page: Math.max(0, totalPages - 1) });
    }
    setJarZoomNotes(items);
    setJarZoomPagination(res.data?.data || { page: 0, totalPages: 0, totalElements: 0 });
  } catch (e) {
    if (requestId !== jarZoomRequestRef.current) return;
    const serverMessage =
      e?.response?.data?.error?.message ||
      e?.response?.data?.message ||
      e?.message ||
      "저금통 안의 쪽지를 불러오지 못했어요.";

    setJarZoomError(serverMessage);
    setJarZoomNotes([]);
  } finally {
    if (requestId === jarZoomRequestRef.current) setJarZoomLoading(false);
  }
}

async function loadJarZoomComments(noteId, options = {}) {
  if (!noteId) return [];
  if (commentPageRef.current.noteId !== Number(noteId)) return [];
  if (options.append && jarZoomCommentsLoading) return jarZoomComments;
  const revision = ++commentRequestRef.current;
  const cached = commentPageRef.current.noteId === Number(noteId) ? commentPageRef.current
    : { noteId: Number(noteId), rows: [], pages: 1, cursor: 0, focusId: null };
  const focusId = options.focusId ?? cached.focusId;
  setJarZoomCommentsLoading(true);
  setJarZoomCommentsError("");

  try {
    let rows = options.append ? cached.rows : [];
    let cursor = options.append ? cached.cursor : 0;
    let response;
    let pages = options.append ? cached.pages : 0;
    // 기본은 30개만 읽는다. 실시간 갱신 시에는 사용자가 이미 펼친 페이지 수만 유지한다.
    const requests = options.append ? 1 : Math.max(1, cached.pages);
    for (let index = 0; index < requests; index++) {
      response = await getCommentPage(jarId, noteId, { cursor, size: 30, focusId: !options.append && index === 0 ? focusId : null });
      if (revision !== commentRequestRef.current) return [];
      rows = mergeCommentPages(rows, response?.items || []);
      cursor = response?.nextCursor ?? cursor;
      pages++;
      if (!response?.hasMore) break;
    }
    commentPageRef.current = { noteId: Number(noteId), rows, pages, cursor, focusId };
    const items = normalizeCommentItems({ flat: true, items: rows });
    setJarZoomComments(items);
    setCommentPageInfo({ hasMore: !!response?.hasMore, totalCount: response?.totalCount ?? rows.length });
    patchCommentCountEverywhere(noteId, response?.totalCount ?? rows.length);

    // WebSocket 이벤트 처리 쪽에서 댓글 개수 계산할 수 있게 반환
    return items;
  } catch (e) {
    if (revision !== commentRequestRef.current) return [];
    const serverMessage =
      e?.response?.data?.error?.message ||
      e?.response?.data?.message ||
      e?.message ||
      "댓글을 불러오지 못했어요.";

    setJarZoomCommentsError(serverMessage);
    // 더 읽기에 실패해도 이미 읽은 댓글은 보존한다.
    if (!options.append) setJarZoomComments([]);

    return [];
  } finally {
    if (revision === commentRequestRef.current) setJarZoomCommentsLoading(false);
  }
}


async function handleOpenJarZoomNoteDetail(noteId, options = {}) {
    if (!noteId) return;
    const isCurrent = detailRequests.begin("note-detail");

      const focusCommentId = options?.focusCommentId ?? null;

      // 이번에 특정 댓글로 들어온 경우 나중에 스크롤할 수 있게 저장
      setPendingFocusCommentId(focusCommentId ? Number(focusCommentId) : null);

      // 예전 강조 흔적은 먼저 지워줘
      setFocusedCommentId(null);

  setJarZoomDetailOpen(true);
  setJarZoomDetailNoteId(noteId);
  setJarZoomDetailLoading(true);
  setJarZoomDetailError("");
  setJarZoomDetailNote(null);

  // 댓글 관련 상태도 초기화
  commentPageRef.current = { noteId: Number(noteId), rows: [], pages: 1, cursor: 0, focusId: focusCommentId };
  setCommentPageInfo({ hasMore: false, totalCount: 0 });
  setJarZoomComments([]);
  setJarZoomCommentsError("");
  setCommentDraft("");
  setEditingCommentId(null);
  setEditingContent("");

  setReplyTargetCommentId(null);
  setReplyDraftMap({});
  setReplyExpandedMap({});

  try {
    const [noteRes] = await Promise.all([
      apiClient.get(`/api/v1/jars/${jarId}/notes/${noteId}`),
      jar?.isOpen ? loadJarZoomComments(noteId, { focusId: focusCommentId }) : Promise.resolve(),
    ]);

    if (!isCurrent()) return;
    setJarZoomDetailNote(noteRes.data?.data || null);
    // 댓글은 독립적인 로딩/오류 상태와 페이지 정보를 loadJarZoomComments에서 반영한다.
  } catch (e) {
    if (!isCurrent()) return;
    const serverMessage =
      e?.response?.data?.error?.message ||
      e?.response?.data?.message ||
      e?.message ||
      "쪽지 상세를 불러오지 못했어요.";

    setJarZoomDetailError(serverMessage);
  } finally {
    if (isCurrent()) {
      setJarZoomDetailLoading(false);
      setJarZoomCommentsLoading(false);
    }
  }
}

function handleCloseJarZoomNoteDetail() {
  detailRequests.begin("note-detail");
  commentRequestRef.current++;
  commentPageRef.current = { noteId: null, rows: [], pages: 1, cursor: 0, focusId: null };
  setJarZoomDetailOpen(false);
  setJarZoomDetailNoteId(null);
  setJarZoomDetailNote(null);
  setJarZoomDetailError("");
  setJarZoomDetailLoading(false);

  setReplyTargetCommentId(null);
  setReplyDraftMap({});
  setReplyExpandedMap({});
  setPendingFocusCommentId(null);
  setFocusedCommentId(null);
}

async function handleReactInJarZoomDetail(noteId, emoji) {
  if (!jar?.jarId || !noteId) return;

  if (!jar?.isOpen) {
    notify("저금통이 열린 뒤에 리액션을 남길 수 있어요.");
    return;
  }

  setJarZoomReactingNoteId(noteId);

  try {
    await fetchCsrf();

    const res = await apiClient.post(
      `/api/v1/jars/${jarId}/notes/${noteId}/reactions`,
      { emoji }
    );

    const summary = res.data?.data;

    patchJarZoomDetailNote(noteId, summary);
    patchJarZoomNoteInList(noteId, summary);
  } catch (e) {
    const serverMessage =
      e?.response?.data?.error?.message ||
      e?.response?.data?.message ||
      e?.message ||
      "리액션 처리에 실패했어요.";

    notify(serverMessage);
  } finally {
    setJarZoomReactingNoteId(null);
  }
}

// 쪽지 목록에서 특정 쪽지 한 개의 리액션 정보만 변경한다.
function patchJarZoomNoteInList(noteId, summary) {
  const targetNoteId = Number(noteId);

  setJarZoomNotes((prev) =>
    (prev || []).map((item) => {
      const currentNoteId =
        Number(item?.noteId ?? item?.id);

      /*
       * 이벤트가 발생한 쪽지가 아니라면
       * 기존 데이터를 그대로 유지한다.
       */
      if (currentNoteId !== targetNoteId) {
        return item;
      }

      /*
       * noteId가 같은 쪽지만 최신 리액션 정보로 변경한다.
       */
      return {
        ...item,
        myReaction: summary?.myReaction ?? null,
        reactionCounts: Array.isArray(summary?.counts)
          ? summary.counts
          : Array.isArray(summary?.reactionCounts)
            ? summary.reactionCounts
            : [],
      };
    })
  );
}

// 현재 열려 있는 쪽지 상세가 이벤트가 발생한 쪽지일 때만 리액션을 변경한다.
function patchJarZoomDetailNote(noteId, summary) {
  const targetNoteId = Number(noteId);

  setJarZoomDetailNote((prev) => {
    if (!prev) {
      return prev;
    }

    const currentNoteId =
      Number(prev?.noteId ?? prev?.id);


    // 현재 상세로 보고 있는 쪽지가 다르면 아무것도 변경하지 않는다.

    if (currentNoteId !== targetNoteId) {
      return prev;
    }

    return {
      ...prev,
      myReaction: summary?.myReaction ?? null,
      reactionCounts: Array.isArray(summary?.counts)
        ? summary.counts
        : Array.isArray(summary?.reactionCounts)
          ? summary.reactionCounts
          : [],
    };
  });
}

// 이벤트가 발생한 쪽지 한 개의 댓글 개수를 목록과 상세 화면에서 함께 변경한다.
function patchCommentCountEverywhere(
  noteId,
  nextCount
) {
  const targetNoteId = Number(noteId);
  const normalizedCount = Number(nextCount);


  // 저금통 안 들여다보기 목록의 댓글 숫자 변경
  setJarZoomNotes((prev) =>
    (prev || []).map((item) => {
      const currentNoteId =
        Number(item?.noteId ?? item?.id);

      if (currentNoteId !== targetNoteId) {
        return item;
      }

      return {
        ...item,
        commentCount: normalizedCount,
      };
    })
  );

  // 현재 열려 있는 상세 쪽지가 같은 쪽지라면 상세 화면의 댓글 숫자도 함께 변경
  setJarZoomDetailNote((prev) => {
    if (!prev) {
      return prev;
    }

    const currentNoteId =
      Number(prev?.noteId ?? prev?.id);

    if (currentNoteId !== targetNoteId) {
      return prev;
    }

    return {
      ...prev,
      commentCount: normalizedCount,
    };
  });
}

/*
 * 어떤 댓글 아래에 답글 입력창을 열지 정하는 함수야.
 *
 * UX 규칙
 * - 같은 댓글을 다시 누르면 닫기
 * - 다른 댓글로 이동할 때
 *   입력 중인 답글이 비어 있으면 바로 이동
 *   입력 중인 답글이 있으면 한 번 물어보고 이동
 */
function handleToggleReply(commentId) {
  // 지금 열려 있는 답글창이 없으면 그냥 열기
  if (!replyTargetCommentId) {
    setReplyTargetCommentId(commentId);
    return;
  }

  // 같은 댓글을 다시 누르면 닫기
  if (replyTargetCommentId === commentId) {
    const currentDraft = normalizeCommentContent(
      replyDraftMap[replyTargetCommentId]
    );

    if (currentDraft) {
      const ok = window.confirm("작성 중인 답글이 있어요. 닫을까요?");
      if (!ok) return;
    }

    setReplyTargetCommentId(null);
    return;
  }

  // 다른 댓글로 이동하려는 경우
  const currentDraft = normalizeCommentContent(
    replyDraftMap[replyTargetCommentId]
  );

  // 작성 중인 내용이 있으면 확인
  if (currentDraft) {
    const ok = window.confirm(
      "작성 중인 답글이 있어요.\n다른 댓글로 이동하면 지금 내용은 그대로 두고 입력창만 바뀌어요. 이동할까요?"
    );

    if (!ok) return;
  }

  setReplyTargetCommentId(commentId);
}

/*
 * 특정 댓글의 답글 목록을 펼치거나 숨기는 함수야.
 *
 * - true면 답글 목록 보여주기
 * - false면 답글 목록 숨기기
 */
function handleToggleReplies(commentId) {
  setReplyExpandedMap((prev) => ({
    ...prev,
    [commentId]: !prev[commentId],
  }));
}

/*
 * 특정 댓글 아래 답글 입력값을 저장하는 함수야.
 */
function handleReplyDraftChange(commentId, value) {
  setReplyDraftMap((prev) => ({
    ...prev,
    [commentId]: value,
  }));
}

/*
 * 이 함수는 특정 댓글 아래에 대댓글을 등록하는 역할을 해.
 */
async function handleCreateReply(parentCommentId) {
  const noteId = jarZoomDetailNoteId;
  const content = normalizeCommentContent(replyDraftMap[parentCommentId]);

  if (!noteId || !parentCommentId) return;

  if (!content) {
    setJarZoomCommentsError("답글 내용을 입력해 주세요.");
    return;
  }

  setCommentSubmitting(true);

  try {
    await fetchCsrf();

    // 답글을 저장하고, 저장된 답글 id를 받아온다.
    const createRes = await apiClient.post(
      `/api/v1/jars/${jarId}/notes/${noteId}/comments`,
      {
        content,
        parentCommentId,
      }
    );

    const createdCommentId = createRes.data?.data?.commentId;

    // 새 답글과 조상 경로만 추가로 포함하고 이미 읽은 페이지를 갱신한다.
    const refreshedComments = await loadJarZoomComments(noteId, { focusId: createdCommentId });

    // 새로 만든 답글이 댓글 트리 어디에 있는지 찾는다.
    const createdPath = findCommentPath(refreshedComments, createdCommentId);

    // 새 답글을 보려면 펼쳐야 하는 부모 댓글들을 전부 펼친다.
    if (createdPath && createdPath.length > 1) {
      const parentIdsToExpand = createdPath.slice(0, -1);

      setReplyExpandedMap((prev) => {
        const next = { ...prev };

        parentIdsToExpand.forEach((commentId) => {
          next[commentId] = true;
        });

        return next;
      });
    } else {
      // 혹시 path를 못 찾으면 최소한 답글 단 대상 댓글은 펼친다.
      setReplyExpandedMap((prev) => ({
        ...prev,
        [parentCommentId]: true,
      }));
    }

    // 입력창 값 비우기
    setReplyDraftMap((prev) => ({
      ...prev,
      [parentCommentId]: "",
    }));

    // 답글 입력창 닫기
    setReplyTargetCommentId(null);

    // 방금 답글 단 댓글의 답글 목록 펼치기
    setReplyExpandedMap((prev) => ({
      ...prev,
      [parentCommentId]: true,
    }));

    // 총 댓글 수 다시 계산
    // 전체 수는 페이지 응답의 totalCount를 사용한다. 읽은 댓글 수와 혼동하지 않는다.
  } catch (e) {
    const serverMessage =
      e?.response?.data?.error?.message ||
      e?.response?.data?.message ||
      e?.message ||
      "답글 등록에 실패했어요.";

    notify(serverMessage);
  } finally {
    setCommentSubmitting(false);
  }
}

async function handleCreateComment() {
  const noteId = jarZoomDetailNoteId;
  const content = normalizeCommentContent(commentDraft);

  if (!noteId) return;

  if (!content) {
    setJarZoomCommentsError("댓글 내용을 입력해 주세요.");
    return;
  }

  setCommentSubmitting(true);

  try {
    await fetchCsrf();

    const created = await apiClient.post(
      `/api/v1/jars/${jarId}/notes/${noteId}/comments`,
      { content }
    );

    await loadJarZoomComments(noteId, { focusId: created.data?.data?.commentId });
    setCommentDraft("");
  } catch (e) {
    const serverMessage =
      e?.response?.data?.error?.message ||
      e?.response?.data?.message ||
      e?.message ||
      "댓글 등록에 실패했어요.";

    notify(serverMessage);
  } finally {
    setCommentSubmitting(false);
  }
}

async function handleUpdateComment(commentId) {
  const noteId = jarZoomDetailNoteId;
  const content = normalizeCommentContent(editingContent);

  if (!noteId || !commentId) return;

  if (!content) {
    setJarZoomCommentsError("댓글 내용을 입력해 주세요.");
    return;
  }

  setCommentSubmitting(true);

  try {
    await fetchCsrf();

    await apiClient.patch(
      `/api/v1/jars/${jarId}/notes/${noteId}/comments/${commentId}`,
      { content }
    );

    await loadJarZoomComments(noteId, { focusId: commentId });
    setEditingCommentId(null);
    setEditingContent("");
  } catch (e) {
    const serverMessage =
      e?.response?.data?.error?.message ||
      e?.response?.data?.message ||
      e?.message ||
      "댓글 수정에 실패했어요.";

    notify(serverMessage);
  } finally {
    setCommentSubmitting(false);
  }
}

async function handleDeleteComment(commentId) {
  const noteId = jarZoomDetailNoteId;

  if (!noteId || !commentId) return;

  const ok = window.confirm("이 댓글을 삭제할까요?");
  if (!ok) return;

  setDeletingCommentId(commentId);

  try {
    await fetchCsrf();

    await apiClient.delete(
      `/api/v1/jars/${jarId}/notes/${noteId}/comments/${commentId}`
    );

    await loadJarZoomComments(noteId);

    if (editingCommentId === commentId) {
      setEditingCommentId(null);
      setEditingContent("");
    }
  } catch (e) {
    const serverMessage =
      e?.response?.data?.error?.message ||
      e?.response?.data?.message ||
      e?.message ||
      "댓글 삭제에 실패했어요.";

    notify(serverMessage);
  } finally {
    setDeletingCommentId(null);
  }
}


function handleStartEditComment(comment) {
  setEditingCommentId(comment.commentId);
  setEditingContent(comment.content || "");
}

function handleCancelEditComment() {
  setEditingCommentId(null);
  setEditingContent("");
}

// 저금통 클릭 시 확대 모달 열기
async function handleOpenJarZoom() {
  setJarZoomOpen(true);

  // 첫 조회는 모달에서 요청한다. 오픈 전에는 본인 전용 범위로 고정한다.
  const scope = noteViewScope(jar?.isOpen, "ALL");
  ++jarZoomRequestRef.current;
  jarZoomQueryRef.current = { page: 0, q: "", tag: "", scope };
  setJarZoomScope(scope); setJarZoomNotes([]); setJarZoomError("");
  setJarZoomPagination({ page: 0, totalPages: 0, totalElements: 0 });
}

// 저금통 확대 모달 닫기
function handleCloseJarZoom() {
  ++jarZoomRequestRef.current;
  setJarZoomOpen(false);
}

/*
 * Daily Draw 카드에서 쪽지 상세 열기
 *
 * 역할:
 * - 오늘 카드나 히스토리에서 쪽지를 누르면
 * - 기존에 만들어둔 JarZoomNoteDetailModal을 재사용해서 상세를 보여준다.
 */
async function handleOpenDailyDrawNoteDetail(noteId) {
  if (!noteId) return;

  // 오른쪽 확대 목록도 자연스럽게 채워두기 위해 확대 모달을 같이 열어둔다.
  setJarZoomOpen(true);

  await handleOpenJarZoomNoteDetail(noteId);
}

/*
 * 채팅 모달 열기
 *
 * 사용자가 채팅방을 열었다는 건
 * 이제 메시지를 보러 들어간다는 뜻이므로
 * 버튼의 unread badge는 우선 0으로 숨겨준다.
 *
 * 실제 서버 읽음 처리는 JarChatPanel 안에서 마지막 메시지 기준으로 처리된다.
 */
function handleOpenJarChat() {
  setJarChatOpen(true);
  setChatUnreadCount(0);
}

/*
 * 추억 쪽지 뽑기 모달 열기
 *
 * 역할:
 * - 사용자가 "추억 쪽지 뽑기" 버튼을 누르면 실행된다.
 * - 화면 주변을 어둡게 만드는 모달을 연다.
 * - 저금통이 이미 열려 있으면 오늘 뽑기 상태도 최신으로 맞춘다.
 */
async function handleOpenMemoryDraw() {
  setMemoryDrawOpen(true);

  // 저금통이 열려 있을 때만 뽑기 데이터를 다시 확인한다.
  if (jar?.isOpen) {
    await refreshDailyDraw();
  }
}

/** 추억 뽑기 안내를 다시 보는 중이면 완료한 뒤 실제 기능을 연다. */
async function handleMemoryDrawButtonClick() {
  if (!isDailyDrawTutorialOpen) {
    await handleOpenMemoryDraw();
    return;
  }

  if (isDailyDrawTutorialSaving) return;
  try {
    if (await completeActiveTutorial()) await handleOpenMemoryDraw();
  } catch {
    // 저장 오류는 추억 뽑기 안내 안에 표시된다.
  }
}

/*
 * 추억 쪽지 뽑기 모달 닫기
 */
function handleCloseMemoryDraw() {
  setMemoryDrawOpen(false);
}

/*
 * 추억 쪽지 뽑기 모달에서 쪽지 상세를 열 때 사용한다.
 *
 * 이유:
 * - 뽑기 모달이 계속 떠 있으면
 *   쪽지 상세 모달과 겹쳐서 화면이 복잡해진다.
 * - 그래서 먼저 뽑기 모달을 닫고,
 *   기존 쪽지 상세 모달을 연다.
 */
async function handleOpenMemoryDrawNoteDetail(noteId) {
  setMemoryDrawOpen(false);
  await handleOpenDailyDrawNoteDetail(noteId);
}

/*
 * 오늘의 추억 한 장 모달에서 전체 추억 보러가기를 눌렀을 때 사용한다.
 *
 * 역할:
 * - 오늘의 추억 모달을 닫고
 * - 기존 저금통 확대 모달을 열어서
 * - 전체 쪽지 목록을 보여준다.
 */
async function handleOpenMemoryDrawAllNotes() {
  setMemoryDrawOpen(false);
  setJarZoomOpen(true);
}

/*
 * 오늘의 추억 한 장 모달에서 채팅하러가기를 눌렀을 때 사용한다.
 *
 * 역할:
 * - 오늘의 추억 모달을 닫고
 * - 저금통 채팅 모달을 연다.
 */
function handleOpenMemoryDrawChat() {
  setMemoryDrawOpen(false);
  handleOpenJarChat();
}

/*
 * 채팅 모달 닫기
 *
 * 모달을 닫은 뒤 서버 기준 unread count를 다시 한 번 맞춰준다.
 */
async function handleCloseJarChat() {
  setJarChatOpen(false);
  await loadChatUnreadCount();
}

/*
 * 저금통 오픈 축하 모달 닫기
 *
 * 사용자가 모달을 확인한 기록을 저장하고
 * 화면 상태와 Ref를 모두 닫힘 상태로 맞춘다.
 */
function handleCloseJarOpenCelebration() {
  if (jarOpenCelebrationStorageKey) {
    try {
      sessionStorage.setItem(
        jarOpenCelebrationStorageKey,
        "seen"
      );
    } catch {
      // 저장소 사용이 불가능해도 모달은 정상적으로 닫는다.
    }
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

/*
 * 저금통 오픈 축하 모달에서 "추억 보러가기"를 눌렀을 때 실행된다.
 *
 * 역할:
 * - 축하 모달을 닫고
 * - 기존에 만들어둔 저금통 확대 모달을 연다.
 */
async function handleViewOpenedJarNotes() {
  handleCloseJarOpenCelebration();
  await handleOpenJarZoom();
}

  const openStatus = useMemo(() => getOpenStatus(jar), [jar]);

  const palette = useMemo(
    () => getThemePalette(jar?.theme),
    [jar?.theme]
  );

  /*
   * 페이지 전체 배경 클래스
   *
   * 역할:
   * - 테마에 pageBg가 있으면 그 배경을 사용한다.
   * - 아직 pageBg를 만들지 않은 테마는 기존 분홍/주황 배경을 그대로 사용한다.
   */
  const pageBackgroundClass =
    palette.pageBg ?? "bg-gradient-to-b from-rose-50 via-white to-orange-50";

  /*
   * 테마 배경 장식을 보여줄지 결정하는 값이다.
   *
   * 역할:
   * - pageBg가 있는 테마라면 배경색과 외곽 장식을 보여준다.
   * - 이제 달빛뿐 아니라 봄, 여름, 가을, 겨울, 라벤더, 이슬, 모래도 모두 적용된다.
   */
  const hasThemePageDecoration = Boolean(palette.pageBg);

  /*
   * 현재 저금통 테마에 맞는 페이지 장식 SVG 컴포넌트다.
   *
   * 역할:
   * - SPRING이면 SpringPageDecorationIcon
   * - SUMMER이면 SummerPageDecorationIcon
   * - 없는 테마면 null을 반환해서 화면에 아무것도 그리지 않는다.
   */
  const ThemePageDecorationIcon = getThemePageDecorationIcon(jar?.theme);

  // 인원 진행률 계산
  const memberPercent = useMemo(() => {
    if (!jar?.maxMembers) return 0;
    return Math.min(100, Math.round((jar.memberCount / jar.maxMembers) * 100));
  }, [jar]);

  // 삭제 버튼은 OWNER일 때만 보여주기
  const canDelete = jar?.myRole === "OWNER";

  // 수정 가능한 사람 체크
  const canEditJar = jar?.myRole === "OWNER" || jar?.myRole === "ADMIN";

  /*
   * Refresh Token까지 만료된 경우에는
   * 일반적인 저금통 조회 실패 화면보다 먼저
   * 재로그인 전용 화면을 보여준다.
   *
   * 로그인 버튼을 누르면 현재 /jars/{jarId} 주소를 저장하므로
   * 로그인 완료 후 같은 저금통으로 돌아온다.
   */
  if (sessionExpired) {
    return (
      <SessionExpiredPage
        title=""
        description="로그인 시간이 지나 저금통 정보를 불러올 수 없어요."
      />
    );
  }

  // 로딩 화면
  if (loading) {
    return (
      <div className={`relative min-h-[calc(100vh-80px)] overflow-hidden px-6 py-10 ${pageBackgroundClass}`}>
        {/* 달빛 테마일 때만 보이는 페이지 외곽 장식 */}
        {hasThemePageDecoration && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {/* 오른쪽 위 달빛 번짐 */}
            <div
              className={`absolute -right-10 -top-12 h-96 w-96 rounded-full blur-3xl ${palette.pageGlowPrimary}`}
            />

            {/* 왼쪽 위 보랏빛 번짐 */}
            <div
              className={`absolute -left-10 top-24 h-72 w-72 rounded-full blur-3xl ${palette.pageGlowSecondary}`}
            />

            {/* 오른쪽 아래 아주 약한 안개빛 */}
            <div
              className={`absolute bottom-10 right-[18%] h-48 w-48 rounded-full blur-3xl ${palette.pageGlowSoft}`}
            />

            {/* 작은 별빛들 */}
            {/* 작은 별빛들 */}
            <span className={`absolute right-[16%] top-16 h-2 w-2 rounded-full ${palette.pageStar}`} />
            <span className={`absolute right-[23%] top-28 h-1.5 w-1.5 rounded-full ${palette.pageStar}`} />
            <span className={`absolute left-[10%] top-24 h-2 w-2 rounded-full ${palette.pageStar}`} />
            <span className={`absolute left-[18%] top-44 h-1.5 w-1.5 rounded-full ${palette.pageStar}`} />
            <span className={`absolute right-[32%] top-52 h-1.5 w-1.5 rounded-full ${palette.pageStar}`} />

            {/* 별이 너무 점처럼만 보이지 않게 작은 테마 반짝이도 추가 */}
            <span className={`absolute right-[12%] top-32 text-xs drop-shadow-sm ${palette.pageSparkle}`}>
              ✦
            </span>
            <span className={`absolute left-[14%] top-36 text-[10px] drop-shadow-sm ${palette.pageSparkle}`}>
              ✧
            </span>
            <span className={`absolute right-[38%] top-24 text-[10px] drop-shadow-sm ${palette.pageSparkle}`}>
              ✦
            </span>
             {/* 테마 대표 SVG 장식 */}
                {ThemePageDecorationIcon && (
                  <>
                    <ThemePageDecorationIcon
                      className={`absolute left-[8%] top-20 h-9 w-9 rotate-[-12deg] ${palette.pageSparkle}`}
                    />

                    <ThemePageDecorationIcon
                      className={`absolute right-[9%] top-44 h-11 w-11 rotate-[10deg] ${palette.pageSparkle}`}
                    />

                    <ThemePageDecorationIcon
                      className={`absolute bottom-24 right-[22%] h-8 w-8 rotate-[-6deg] ${palette.pageSparkle}`}
                    />
                  </>
                )}
          </div>
        )}

        <div className="relative z-10 mx-auto max-w-6xl">
          <div className="animate-pulse rounded-[32px] border border-white bg-white/80 p-8 shadow-[0_20px_60px_rgba(15,23,42,0.08)]">
            <div className="mb-6 h-5 w-28 rounded-full bg-slate-200" />
            <div className="mb-4 h-10 w-72 rounded-2xl bg-slate-200" />
            <div className="mb-10 h-5 w-96 rounded-full bg-slate-100" />

            <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="h-[360px] rounded-[28px] bg-slate-100" />
              <div className="space-y-4">
                <div className="h-24 rounded-[24px] bg-slate-100" />
                <div className="h-24 rounded-[24px] bg-slate-100" />
                <div className="h-24 rounded-[24px] bg-slate-100" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 에러 화면
  if (error || !jar) {
    return <JarDetailUnavailable status={errorStatus} onRetry={() => loadJarDetail()} />;
  }

  const scenery = findJarScenery(jar.scenery);
  // 포털로 열리는 창은 상세 화면 밖에 있으므로 같은 풍경 색을 직접 전달한다.
  const sceneryStyle = scenery ? {
    "--scenery-primary": scenery.primary,
    "--scenery-primary-ink": scenery.night ? scenery.surface : "#fff",
    "--scenery-surface": scenery.surface,
    "--scenery-ink": scenery.night ? "#f9f4ea" : "#283f36",
    "--scenery-modal-accent": scenery.night ? scenery.surface : scenery.primary,
  } : undefined;
  const modalPalette = scenery ? {
    ...palette,
    infoBox: "scenery-modal-card",
    softCard: "scenery-modal-card",
    section: "scenery-modal-section",
    inviteCard: "scenery-modal-card",
    inviteInfoBox: "scenery-modal-card",
    countChip: "scenery-modal-chip",
    activeChip: "scenery-modal-chip",
    emptyBox: "scenery-modal-card",
    avatar: "scenery-modal-chip",
    input: "scenery-modal-input",
    primaryButton: "scenery-modal-primary",
    outlineButton: "scenery-modal-outline",
    outlineBtn: "scenery-modal-outline",
  } : palette;
  const renderJarVisual = (viewControlsTarget = null, uprightRequest = null) => (
    <JarVisual
      jar={jar}
      jarRef={jarVisualRef}
      frontViewRequest={noteCreateRequestId}
      notesButtonLabel="쪽지 확인"
      onReloadDesignImage={reloadJarDesignImage}

      onClick={handleOpenJarZoom}

      interactive
      showNotesButton={false}
      onScenery={Boolean(scenery)}
      viewControlsTarget={viewControlsTarget}
      uprightRequest={uprightRequest}
    />
  );

  // 새 쪽지 작성 버튼
  const writeNoteButton = (
    <button
      type="button"
      ref={firstNoteButtonRef}
      onClick={handleOpenNoteComposer}
      className={`w-full rounded-2xl px-4 py-3 text-sm font-bold shadow-[0_16px_36px_rgba(15,23,42,0.16)] transition hover:scale-[1.02] ${palette.primaryButton}`}
    >
      새 쪽지 쓰기
    </button>
  );
  // 저금통 채팅 모달 열기 버튼
  const chatButton = (
    <button
      type="button"
      ref={chatGuideButtonRef}
      onClick={handleOpenJarChat}
      className={`relative w-full rounded-2xl border px-4 py-3 text-sm font-bold shadow-sm transition hover:scale-[1.02] ${palette.outlineButton}`}
    >
      저금통 채팅

      {chatUnreadCount > 0 && (
        <span className="absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-red-500 px-2 text-[11px] font-black text-white shadow-md">
          {chatUnreadCount > 99 ? "99+" : chatUnreadCount}
        </span>
      )}
    </button>
  );
  // 추억 쪽지 뽑기 모달 열기 버튼
  const memoryDrawButton = (
    <button
      /*
       * DAILY_DRAW 안내가 열리면
       * 이 실제 버튼 위치를 스포트라이트로 강조한다.
       */
      ref={dailyDrawTutorialButtonRef}
      type="button"
      data-memory-draw
      onClick={() => {
        void handleMemoryDrawButtonClick();
      }}
      className={`relative w-full rounded-2xl border px-4 py-3 text-sm font-bold shadow-sm transition hover:scale-[1.02] ${palette.outlineButton} ${
        isDailyDrawTutorialOpen
          ? "ring-4 ring-white/90"
          : ""
      }`}
    >
      추억 쪽지 뽑기

      {showMemoryDrawBadge && (
        <span className="absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-orange-500 px-2 text-[11px] font-black text-white shadow-md">
          1
        </span>
      )}
    </button>
  );

  // 풍경 화면에서도 기존 모달과 권한 검사를 그대로 사용한다.
  const sceneryActions = scenery ? [
    { label: "저금통 정보", run: () => setJarInfoOpen(true) },
    ...(canManageInvites ? [{ label: "초대하기", run: () => setInviteManageOpen(true) }] : []),
    ...(jar.isOpen ? [{ label: "추억 열기 다시 보기", run: () => showJarOpenCelebration(null, { replay: true }) }] : []),
    ...(canEditJar ? [{ label: "저금통 설정", run: () => setEditOpen(true) }] : []),
    ...(canLeaveJar ? [{ label: leaveLoading ? "나가는 중..." : "저금통 나가기", run: handleLeaveJar, disabled: leaveLoading }] : []),
    ...(canDelete ? [{ label: deleteLoading ? "삭제하는 중..." : "저금통 삭제", run: handleDelete, disabled: deleteLoading, danger: true }] : []),
  ] : [];

  return (
    <>
      <TutorialSpotlight
        isOpen={showNoteGuide && readyForReplay && !noteComposerOpen}
        targetRef={didSaveNote ? firstNoteButtonRef : currentDetailStep.ref}
        eyebrow="저금통 상세 안내"
        title={didSaveNote ? "첫 쪽지를 담았어요" : currentDetailStep.title}
        description={didSaveNote ? "저금통에 쪽지가 저장됐어요." : currentDetailStep.description}
        step={detailGuideStep + 1}
        totalSteps={didSaveNote ? 1 : detailGuideSteps.length}
        showPrevious={!didSaveNote && detailGuideStep > 0}
        skipLabel="안내 건너뛰기"
        completeLabel={currentGuideResult?.failed ? "다시 시도" : lastDetailStep ? "안내 완료" : "다음"}
        isSaving={savingTutorialKey !== null}
        error={currentGuideResult?.failed ? "안내 상태를 저장하지 못했어요. 다시 시도해 주세요." : ""}
        onPrevious={() => setDetailGuideStep(detailGuideStep - 1)}
        onSkip={() => void saveNoteGuide(ONBOARDING_STATUS.SKIPPED)}
        onComplete={() => {
          if (currentGuideResult?.failed) {
            void saveNoteGuide(currentGuideResult.status, currentGuideResult.noteSaved);
          } else if (lastDetailStep) {
            void saveNoteGuide(ONBOARDING_STATUS.COMPLETED);
          } else {
            setDetailGuideStep(detailGuideStep + 1);
          }
        }}
      />

      <TutorialSpotlight
        isOpen={isDailyDrawTutorialOpen && readyForReplay}
        targetRef={dailyDrawTutorialButtonRef}
        eyebrow="오늘의 추억 한 장 안내"
        title={DAILY_DRAW_TUTORIAL_STEP.title}
        description={DAILY_DRAW_TUTORIAL_STEP.description}
        completeLabel="추억 쪽지 뽑기"
        isSaving={isDailyDrawTutorialSaving}
        error={isDailyDrawTutorialOpen ? onboardingError : ""}
        onComplete={handleMemoryDrawButtonClick}
        onSkip={() => void skipActiveTutorial().catch(() => {})}
      />

      {/*
       * 초대 관리 전용 온보딩
       *
       * 초대 관리 모달의 z-index가 9995이므로
       * zIndexBase를 10010으로 올려
       * 안내가 모달보다 앞에 보이게 한다.
       */}
      <TutorialSpotlight
        isOpen={
          isJarInviteTutorialOpen
        }
        targetRef={
          jarInviteTutorialTargetRef
        }
        zIndexBase={10010}
        preferredPlacement={isInviteResultStep && !inviteTargetRemoved ? "right" : "auto"}
          /*
           * "초대코드 만들기" 단계에서는
           * 설명창의 다음 버튼을 숨긴다.
           *
           * 사용자가 실제 화면에 있는
           * "초대코드 만들기" 버튼을 눌러야
           * 다음 단계로 이동하게 만든다.
           */
          showComplete={
            currentJarInviteTutorialStep?.targetKey !==
            JAR_INVITE_TUTORIAL_TARGET.CREATE
          }
        showPrevious={
          !isFirstJarInviteTutorialStep
        }
        previousLabel="이전"
        onPrevious={
          handleJarInviteTutorialPrevious
        }
        eyebrow="초대 관리 안내"
        step={jarInviteTutorialStepIndex + 1}
        totalSteps={JAR_INVITE_TUTORIAL_STEPS.length}
        title={inviteTargetRemoved ? "초대코드가 목록에서 사라졌어요" : currentJarInviteTutorialStep?.title}
        description={inviteTargetRemoved ? "필요하면 새 초대코드를 만들어 공유할 수 있어요." : currentJarInviteTutorialStep?.description}
        completeLabel={
          isLastJarInviteTutorialStep || inviteTargetRemoved
            ? "안내 완료"
            : "다음"
        }
        onComplete={
          handleJarInviteTutorialNext
        }
        skipLabel="건너뛰기"
        onSkip={
          handleJarInviteTutorialSkip
        }
        isSaving={
          isJarInviteTutorialSaving
        }
        error={
          isJarInviteTutorialOpen
            ? onboardingError
            : ""
        }
      />

      <div
        className={`relative min-h-[calc(100vh-80px)] overflow-hidden ${scenery ? "jar-scenery-page" : `px-6 py-10 ${pageBackgroundClass}`}`}
        style={sceneryStyle}
      >
        {/* 달빛 테마일 때만 보이는 페이지 외곽 장식 */}
        {!scenery && hasThemePageDecoration && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {/* 오른쪽 위 달빛 번짐 */}
            <div
              className={`absolute -right-10 -top-12 h-96 w-96 rounded-full blur-3xl ${palette.pageGlowPrimary}`}
            />

            {/* 왼쪽 위 보랏빛 번짐 */}
            <div
              className={`absolute -left-10 top-24 h-72 w-72 rounded-full blur-3xl ${palette.pageGlowSecondary}`}
            />

            {/* 오른쪽 아래 아주 약한 안개빛 */}
            <div
              className={`absolute bottom-10 right-[18%] h-48 w-48 rounded-full blur-3xl ${palette.pageGlowSoft}`}
            />

            {/* 작은 별빛들 */}
            {/* 작은 별빛들 */}
            <span className={`absolute right-[16%] top-16 h-2 w-2 rounded-full ${palette.pageStar}`} />
            <span className={`absolute right-[23%] top-28 h-1.5 w-1.5 rounded-full ${palette.pageStar}`} />
            <span className={`absolute left-[10%] top-24 h-2 w-2 rounded-full ${palette.pageStar}`} />
            <span className={`absolute left-[18%] top-44 h-1.5 w-1.5 rounded-full ${palette.pageStar}`} />
            <span className={`absolute right-[32%] top-52 h-1.5 w-1.5 rounded-full ${palette.pageStar}`} />

            {/* 별이 너무 점처럼만 보이지 않게 작은 테마 반짝이도 추가 */}
            <span className={`absolute right-[12%] top-32 text-xs drop-shadow-sm ${palette.pageSparkle}`}>
              ✦
            </span>
            <span className={`absolute left-[14%] top-36 text-[10px] drop-shadow-sm ${palette.pageSparkle}`}>
              ✧
            </span>
            <span className={`absolute right-[38%] top-24 text-[10px] drop-shadow-sm ${palette.pageSparkle}`}>
              ✦
            </span>
             {/* 테마 대표 SVG 장식 */}
                {ThemePageDecorationIcon && (
                  <>
                    <ThemePageDecorationIcon
                      className={`absolute left-[8%] top-20 h-9 w-9 rotate-[-12deg] ${palette.pageSparkle}`}
                    />

                    <ThemePageDecorationIcon
                      className={`absolute right-[9%] top-44 h-11 w-11 rotate-[10deg] ${palette.pageSparkle}`}
                    />

                    <ThemePageDecorationIcon
                      className={`absolute bottom-24 right-[22%] h-8 w-8 rotate-[-6deg] ${palette.pageSparkle}`}
                    />
                  </>
                )}
          </div>
        )}

        <div className={`relative z-10 ${scenery ? "jar-scenery-layout" : "mx-auto max-w-6xl"}`}>
        {scenery ? (
          <>
            <JarSceneryStage key={scenery.id} scenery={scenery} navigation={
              <>
                <Link to="/jars" className="jar-scenery-control">‹ 저금통 목록</Link>
                <details
                  className="jar-scenery-management"
                  onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "Escape") return;
                    event.currentTarget.open = false;
                    event.currentTarget.querySelector("summary").focus();
                  }}
                >
                  <summary className="jar-scenery-control" aria-label="저금통 관리">⋯</summary>
                  <div className="jar-scenery-management-panel">
                    {sceneryActions.map(({ label, run, disabled, danger }) => (
                      <button
                        key={label}
                        type="button"
                        disabled={disabled}
                        className={danger ? "text-rose-700" : undefined}
                        onClick={(event) => {
                          const menu = event.currentTarget.closest("details");
                          menu.open = false;
                          menu.querySelector("summary").focus();
                          run();
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </details>
              </>
            }>
              <div className="jar-scenery-heading">
                <h1 className="text-3xl font-black leading-tight sm:text-5xl">{jar.name}</h1>
                <p className="mt-2 text-sm font-bold">
                  {jar.isOpen ? "열림" : "잠김"} · {formatDate(jar.openAt, "Asia/Seoul")}
                </p>
                {jar.description && <p className="mt-2 line-clamp-3 text-sm leading-6">{jar.description}</p>}
              </div>
              <JarSceneryInteraction scenery={scenery} renderJar={renderJarVisual} frontViewRequest={noteCreateRequestId} />
            </JarSceneryStage>
            <nav className="jar-scenery-dock" aria-label="저금통 주요 동작">
              <div className="jar-scenery-actions">
                {writeNoteButton}
                <button className="min-h-11 px-4 py-3 text-sm font-bold" type="button" onClick={handleOpenJarZoom}>
                  쪽지 확인
                </button>
                {chatButton}
                {jar.isOpen && memoryDrawButton}
              </div>
            </nav>
          </>
        ) : (
        <>
        {/* 상단 이동 링크 */}
        <div className="mb-5 flex items-center justify-between gap-3">
          <Link
            to="/jars"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-50"
          >
            ← 저금통 목록으로
          </Link>

          <div
            className={`rounded-full px-4 py-2 text-xs font-extrabold tracking-[0.2em] ${openStatus.chipClass}`}
          >
            {openStatus.label}
          </div>
        </div>

        {/* 메인 카드 */}
        <div
          className={`overflow-hidden rounded-[36px] border bg-gradient-to-br ${palette.hero} shadow-[0_24px_70px_rgba(15,23,42,0.10)]`}
        >
          <div className="grid gap-8 p-8 lg:grid-cols-[1.1fr_0.9fr] lg:p-10">
            {/* 왼쪽: 분위기 + 큰 저금통 */}
            <section>
              <div className="mb-4 flex flex-wrap gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold shadow-sm ${palette.badge}`}
                >
                  {THEME_LABEL[jar.theme] || jar.theme}
                </span>

                <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-bold text-slate-600 shadow-sm">
                  {ROLE_LABEL[jar.myRole] || jar.myRole}
                </span>


              </div>

              <h1 className="mb-3 text-3xl font-black leading-tight text-slate-800 md:text-4xl">
                {jar.name}
              </h1>

              <p className="mb-8 max-w-2xl text-sm leading-7 text-slate-600 md:text-base">
                {jar.description || "아직 설명이 없는 저금통이에요."}
              </p>

              <div
                className={`mb-6 rounded-[28px] border p-5 shadow-sm backdrop-blur-sm ${palette.panel}`}
              >
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-slate-400">
                  현재 상태
                </p>

                {/*
                 * openStatus.description 안에 들어 있는 \n을
                 * 실제 화면의 줄바꿈으로 보여준다.
                 *
                 * whitespace-pre-line이 있어야
                 * 문자열의 \n이 브라우저에서도 줄바꿈된다.
                 */}
                <p className="whitespace-pre-line text-lg font-extrabold leading-8 text-slate-800">
                  {openStatus.description}
                </p>
              </div>


              <div className="relative mb-6 flex flex-col items-center">
                {renderJarVisual()}

                {/* 오픈 여부와 관계없이 같은 창에서 쪽지를 확인한다. 비공개 범위는 서버가 강제한다. */}
                <div className="mt-6 flex w-full max-w-xl flex-wrap justify-center gap-2 sm:gap-3">
                  <button type="button" onClick={handleOpenJarZoom}
                    className="min-h-11 rounded-full border bg-white/90 px-4 py-2 text-sm font-bold text-emerald-800 shadow-sm hover:bg-emerald-50">쪽지 확인</button>
                  {jar.isOpen && <button type="button" onClick={() => showJarOpenCelebration(null, { replay: true })}
                    className="min-h-11 rounded-full border border-[#cbd5bc] bg-[#fffdf5] px-4 py-2 text-sm font-bold text-[#45653b] shadow-sm hover:bg-[#f1f5e8]">추억 열기 다시 보기</button>}
                </div>
                {/* 저금통 아래 주요 버튼들 */}
                <div className="mt-8 grid w-full max-w-xl gap-3 sm:grid-cols-3">
                  {writeNoteButton}
                  {chatButton}
                  {memoryDrawButton}
                </div>
              </div>


            </section>

            {/* 오른쪽: 정보 카드들 */}
            {/* 오른쪽: 버튼형 메뉴 카드들 */}
            <aside className="space-y-5">
              <div className={`rounded-[30px] border p-6 shadow-sm backdrop-blur-sm ${palette.panel}`}>
                <p className="mb-4 text-sm font-extrabold text-slate-800">
                  저금통 메뉴
                </p>



                <div className="grid gap-3">
                  {/* 저금통 정보 + 시간 정보를 합친 모달 열기 */}
                  <button
                    type="button"
                    onClick={() => setJarInfoOpen(true)}
                    className={`rounded-2xl px-4 py-3 text-sm font-bold shadow-md transition hover:scale-[1.01] ${palette.primaryButton}`}
                  >
                    한 눈에 보는 저금통 정보
                  </button>

                  {/* 초대 관리 모달 열기 */}
                  {canManageInvites && <button
                    type="button"
                    onClick={() => setInviteManageOpen(true)}
                    className={`rounded-2xl border px-4 py-3 text-sm font-bold transition hover:scale-[1.01] ${palette.outlineButton}`}
                  >
                    초대 관리
                    <span className="ml-2 text-xs opacity-80">
                      활성 {activeInviteCount}개
                    </span>
                  </button>}
                </div>
              </div>

              <div className={`rounded-[30px] border p-6 shadow-sm backdrop-blur-sm ${palette.panel}`}>
                <p className="mb-4 text-sm font-extrabold text-slate-800">
                  빠른 동작
                </p>

                <div className="grid gap-3">
                  <Link
                    to="/jars"
                    className={`rounded-2xl border px-4 py-3 text-center text-sm font-bold transition ${palette.outlineBtn}`}
                  >
                    목록으로 돌아가기
                  </Link>

                  {canEditJar && (
                    <button
                      type="button"
                      onClick={() => setEditOpen(true)}
                      className={`rounded-2xl px-4 py-3 text-sm font-bold shadow-md transition hover:scale-[1.01] ${palette.primaryButton}`}
                    >
                      저금통 설정 수정하기
                    </button>
                  )}

                  {canLeaveJar && (
                    <button
                      type="button"
                      onClick={handleLeaveJar}
                      disabled={leaveLoading}
                      className={`rounded-2xl border px-4 py-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${palette.outlineBtn}`}
                    >
                      {leaveLoading ? "나가는 중..." : "저금통 나가기"}
                    </button>
                  )}

                  {canDelete && (
                    <button
                      onClick={handleDelete}
                      disabled={deleteLoading}
                      className={`rounded-2xl px-4 py-3 text-sm font-bold shadow-md transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-60 ${palette.dangerBtn}`}
                    >
                      {deleteLoading ? "삭제하는 중..." : "저금통 삭제하기"}
                    </button>
                  )}


                </div>
              </div>
              {/* 오른쪽 아래: 저금통 현황 카드 */}
              <div className={`rounded-[30px] border p-6 shadow-sm backdrop-blur-sm ${palette.panel}`}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-extrabold text-slate-800">
                      저금통 현황
                    </p>

                  </div>


                </div>

                {/* 참여 인원 */}
                <div className={`rounded-2xl border px-4 py-4 ${palette.infoBox}`}>
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">
                      Members
                    </p>

                    <p className="text-sm font-black text-slate-700">
                      {jar.memberCount} / {jar.maxMembers}명
                    </p>
                  </div>

                  <div className="h-3 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full ${palette.badge}`}
                      style={{ width: `${memberPercent}%` }}
                    />
                  </div>

                  <p className="mt-3 text-xs leading-6 text-slate-500">
                    이 저금통은 최대 {jar.maxMembers}명까지 함께할 수 있어요.
                  </p>
                </div>
              </div>
            </aside>
          </div>
        </div>

        </>
        )}

        <NoteSection
          key={`note-section-${currentUserId}-${jarId}-${noteSectionRefreshKey}`}
          jar={jar}
          userId={currentUserId}
          palette={palette}
          formatDate={formatDate}
          showCreateButton={false}
          showSearchControls={false}
          createRequestId={noteCreateRequestId}
          onNoteCreated={handleNoteCreated}
          onComposerOpenChange={setNoteComposerOpen}
          onTargetViewed={onTargetViewed}
          getJarDropTargetRect={getJarDropTargetRect}
        />

        <JarZoomModal
          open={jarZoomOpen}
          suspended={jarZoomDetailOpen}
          jar={jar}
          notes={jarZoomNotes}
          pagination={jarZoomPagination}
          scope={noteViewScope(jar?.isOpen, jarZoomScope)}
          onQueryChange={loadJarZoomNotes}
          loading={jarZoomLoading}
          error={jarZoomError}
          palette={palette}
          onClose={handleCloseJarZoom}
          onRetry={() => loadJarZoomNotes()}
          onOpenNoteDetail={handleOpenJarZoomNoteDetail}
          onReactNote={handleReactInJarZoomDetail}
          reactingNoteId={jarZoomReactingNoteId}
          onReloadDesignImage={reloadJarDesignImage}
        />

        <JarChatModal
          open={jarChatOpen}
          jar={jar}
          palette={palette}
          currentUserId={currentUserId}
          onClose={handleCloseJarChat}
        />

        <MemoryDrawModal
          open={memoryDrawOpen}
          jar={jar}
          palette={palette}
          today={dailyDrawToday}
          history={dailyDrawHistory}
          historyPagination={dailyDrawHistoryPagination}
          onHistoryPageChange={(page) => loadDailyDrawHistory({ page })}
          loading={dailyDrawLoading}
          drawing={dailyDrawDrawing}
          error={dailyDrawError}
          onClose={handleCloseMemoryDraw}
          onDraw={handleDrawDailyDrawToday}
          onReload={refreshDailyDraw}
          onOpenNoteDetail={handleOpenMemoryDrawNoteDetail}
          onOpenAllNotes={handleOpenMemoryDrawAllNotes}
          onOpenChat={handleOpenMemoryDrawChat}
          realtimeMessage={dailyDrawRealtimeMessage}
        />

        <JarOpenCelebrationModal
          open={jarOpenCelebrationOpen}
          jar={jar}
          palette={palette}
          event={jarOpenCelebrationEvent}
          onClose={handleCloseJarOpenCelebration}
          onViewNotes={handleViewOpenedJarNotes}
          onReloadDesignImage={reloadJarDesignImage}
        />
        <JarMenuModal
          sceneryStyle={sceneryStyle}
          open={jarInfoOpen}
          title="한 눈에 보는 저금통 정보"
          description="저금통 기본 정보와 시간 정보를 한 번에 확인할 수 있어요."
          badge={jar?.isOpen ? "OPEN" : "LOCKED"}
          palette={modalPalette}
          onClose={() => setJarInfoOpen(false)}
          maxWidthClass="max-w-3xl"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {/* 저금통 ID는 화면에 보여주지 않는다.
                DB와 API에서는 jarId가 그대로 유지되므로 내부 식별에는 문제가 없다. */}
            <InfoItem
              label="내 역할"
              value={ROLE_LABEL[jar.myRole] || jar.myRole}
              className={modalPalette.infoBox}
            />

            <InfoItem
              label={scenery ? "풍경" : "테마"}
              value={scenery?.label ?? (THEME_LABEL[jar.theme] || jar.theme)}
              className={modalPalette.infoBox}
            />

            <InfoItem
              label="상태"
              value={jar.isOpen ? "공개됨" : "잠겨 있음"}
              className={modalPalette.infoBox}
            />

            <InfoItem
              label="참여 인원"
              value={`${jar.memberCount} / ${jar.maxMembers}명`}
              className={modalPalette.infoBox}
            />

            <InfoItem
              label="생성일"
              value={formatDate(jar.createdAt)}
              className={modalPalette.infoBox}
            />

            <InfoItem
              label="최근 수정일"
              value={formatDate(jar.updatedAt)}
              className={modalPalette.infoBox}
            />

            <div className="sm:col-span-2">
              <InfoItem
                label="오픈일 (KST)"
                value={formatDate(jar.openAt, "Asia/Seoul")}
                className={modalPalette.infoBox}
              />
            </div>
          </div>

          {/*
           * 현재 "내 역할"이 무엇인지 보여주는 것에서 끝나지 않고
           * 방장 / 관리자 / 멤버가 각각 어떤 일을 할 수 있는지도
           * 사용자가 바로 확인할 수 있게 한다.
           */}
          <button
            type="button"
            className={`mt-4 min-h-11 w-full rounded-xl border px-4 text-sm font-bold ${modalPalette.outlineButton}`}
            onClick={() => {
              setJarInfoOpen(false);
              setMemberListOpen(true);
            }}
          >
            멤버 목록 보기
          </button>
          <JarRoleGuide
            sceneryStyle={sceneryStyle}
            currentRole={jar.myRole}
            palette={modalPalette}
            className="mt-4"
          />
        </JarMenuModal>

        <JarZoomNoteDetailModal
          open={jarZoomDetailOpen}
          note={jarZoomDetailNote}
          loading={jarZoomDetailLoading}
          error={jarZoomDetailError}
          jar={jar}
          palette={palette}
          onClose={handleCloseJarZoomNoteDetail}
          onRetry={() => handleOpenJarZoomNoteDetail(jarZoomDetailNoteId)}
          reacting={jarZoomReactingNoteId === jarZoomDetailNoteId}
          onReact={(emoji) => handleReactInJarZoomDetail(jarZoomDetailNoteId, emoji)}

          comments={jarZoomComments}
          commentPageInfo={commentPageInfo}
          onLoadMoreComments={() => loadJarZoomComments(jarZoomDetailNoteId, { append: true })}
          commentsLoading={jarZoomCommentsLoading}
          commentsError={jarZoomCommentsError}
          currentUserId={currentUserId}
          commentDraft={commentDraft}
          onCommentDraftChange={setCommentDraft}
          onCreateComment={handleCreateComment}
          commentSubmitting={commentSubmitting}
          editingCommentId={editingCommentId}
          editingContent={editingContent}
          onStartEditComment={handleStartEditComment}
          onEditCommentChange={setEditingContent}
          onCancelEditComment={handleCancelEditComment}
          onUpdateComment={handleUpdateComment}
          deletingCommentId={deletingCommentId}
          onDeleteComment={handleDeleteComment}

          replyTargetCommentId={replyTargetCommentId}
          replyDraftMap={replyDraftMap}
          onToggleReply={handleToggleReply}
          onReplyDraftChange={handleReplyDraftChange}
          onCreateReply={handleCreateReply}
          replyExpandedMap={replyExpandedMap}
          onToggleReplies={handleToggleReplies}
          focusedCommentId={focusedCommentId}
        />

        {/* 멤버 목록 모달 */}
        <JarMenuModal
          sceneryStyle={sceneryStyle}
          open={memberListOpen}
          centered
          closeLabel={memberRoleGuideOpen ? "멤버 목록으로" : "닫기"}
          title={memberRoleGuideOpen ? "역할 안내" : "멤버 목록"}
          description={memberRoleGuideOpen ? "방장, 관리자, 멤버가 할 수 있는 일을 확인해보세요." : "지금 이 저금통에 함께 들어와 있는 사람들을 확인하고 관리할 수 있어요."}
          badge={memberRoleGuideOpen ? undefined : `${members.length}명`}
          palette={modalPalette}
          onClose={() => {
            if (memberRoleGuideOpen) {
              setMemberRoleGuideOpen(false);
              return;
            }
            setMemberListOpen(false);
            setJarInfoOpen(true);
          }}
          maxWidthClass="max-w-4xl"
        >
        {memberRoleGuideOpen ? (
          <JarRoleCards currentRole={jar.myRole} />
        ) : (
        <>
        {/*
         * 멤버 목록에서 OWNER / ADMIN / MEMBER 이름을 봤을 때
         * 각각 무엇을 의미하는지 바로 확인할 수 있도록 한다.
         */}
        <JarRoleGuide
          onOpen={() => setMemberRoleGuideOpen(true)}
          className="mb-4"
          currentRole={jar.myRole}
          palette={modalPalette}
        />
        <section className={`rounded-[32px] border p-6 shadow-[0_18px_50px_rgba(15,23,42,0.08)] backdrop-blur-sm ${modalPalette.section}`}>
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-extrabold text-slate-800">
                멤버 목록
              </p>

            </div>

            <span className={`rounded-full px-3 py-1 text-xs font-bold ${modalPalette.countChip}`}>
              {members.length}명
            </span>
          </div>

          {membersLoading && (
            <div className="space-y-3">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className={`animate-pulse rounded-2xl border p-4 ${modalPalette.softCard}`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-12 rounded-full bg-slate-200" />
                      <div className="space-y-2">
                        <div className="h-4 w-24 rounded-full bg-slate-200" />
                        <div className="h-3 w-32 rounded-full bg-slate-100" />
                      </div>
                    </div>
                    <div className="h-7 w-16 rounded-full bg-slate-200" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!membersLoading && membersError && (
            <div className={`rounded-2xl border border-dashed px-4 py-4 text-sm ${modalPalette.emptyBox}`}>
              {membersError}
            </div>
          )}

          {!membersLoading && !membersError && sortedMembers.length === 0 && (
            <div className={`rounded-2xl border border-dashed px-4 py-6 text-center text-sm ${modalPalette.emptyBox}`}>
              아직 멤버 정보가 없어요.
            </div>
          )}

          {!membersLoading && !membersError && sortedMembers.length > 0 && (
            <div className="space-y-3">
              {sortedMembers.map((member) => {
                const roleChipClass =
                  member.role === "OWNER"
                    ? "bg-amber-100 text-amber-700"
                    : member.role === "ADMIN"
                    ? "bg-sky-100 text-sky-700"
                    : "bg-slate-100 text-slate-600";

                return (
                  <div
                    key={member.userId}
                    className={`flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${modalPalette.softCard}`}
                  >
                    <div className="flex items-center gap-4">
                      {member.profileImageUrl ? (
                        <img
                          src={member.profileImageUrl}
                          alt={member.name || "멤버 프로필"}
                          className="h-12 w-12 rounded-full object-cover"
                        />
                      ) : (
                        <div className={`flex h-12 w-12 items-center justify-center rounded-full text-lg font-black ${modalPalette.avatar}`}>
                          {(member.name || "?").slice(0, 1)}
                        </div>
                      )}

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-800">
                            {member.name || `사용자 ${member.userId}`}
                          </p>

                          {member.userId === jar.ownerId && (
                            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                              소유자
                            </span>
                          )}
                        </div>

                        <p className="mt-1 text-xs text-slate-500">
                          참여 시작: {formatDate(member.joinedAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {canChangeMemberRole && member.role !== "OWNER" ? (
                        <select
                          value={member.role}
                          disabled={roleUpdateLoadingId === member.userId || kickLoadingId === member.userId}
                          onChange={(e) => {
                            const nextRole = e.target.value;

                            if (nextRole === member.role) return;

                            handleChangeMemberRole(member.userId, nextRole);
                          }}
                          className={`rounded-full border px-3 py-2 text-xs font-bold outline-none transition disabled:cursor-not-allowed disabled:opacity-60 ${modalPalette.input}`}
                        >
                          <option value="ADMIN">관리자</option>
                          <option value="MEMBER">멤버</option>
                        </select>
                      ) : (
                        <span
                          className={`inline-flex w-fit rounded-full px-3 py-1 text-xs font-bold ${roleChipClass}`}
                        >
                          {ROLE_LABEL[member.role] || member.role}
                        </span>
                      )}

                      {canKickMembers && member.role !== "OWNER" && (
                        <button
                          type="button"
                          disabled={kickLoadingId === member.userId || roleUpdateLoadingId === member.userId}
                          onClick={() =>
                            handleKickMember(member.userId, member.name, member.role)
                          }
                          className={`rounded-full px-3 py-2 text-xs font-bold transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-60 ${modalPalette.dangerBtn}`}
                        >
                          {kickLoadingId === member.userId ? "강퇴 중..." : "강퇴"}
                        </button>
                      )}

                      {roleUpdateLoadingId === member.userId && (
                        <span className="text-xs font-semibold text-slate-500">
                          변경 중...
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
        </>
        )}
        </JarMenuModal>

        {/* 초대 관리 모달 */}
        <JarMenuModal
          sceneryStyle={sceneryStyle}
          open={inviteManageOpen}
          title="초대 관리"
          description="초대코드를 만들고 보고 필요하면 바로 폐기할 수 있어요."
          badge={`활성 ${activeInviteCount}개`}
          palette={modalPalette}
          onClose={handleCloseInviteManage}
          maxWidthClass="max-w-5xl"
        >
        <section className={`rounded-[32px] border p-6 shadow-[0_18px_50px_rgba(15,23,42,0.08)] backdrop-blur-sm ${modalPalette.section}`}>
          <div ref={inviteListTutorialRef} className="mb-5 flex items-center justify-between gap-3">
            <h2 className="text-sm font-extrabold">초대코드 목록</h2>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${modalPalette.activeChip}`}>
              활성 {activeInviteCount}개
            </span>
          </div>

          {!canManageInvites && (
            <div className={`rounded-2xl border border-dashed px-4 py-6 text-sm leading-7 ${modalPalette.emptyBox}`}>
              초대 관리는 방장(OWNER) 또는 관리자(ADMIN)만 볼 수 있어요.
            </div>
          )}

          {canManageInvites && (
            <>
              <form
                onSubmit={handleInviteTutorialCreateSubmit}
                className={`mb-5 rounded-2xl border p-4 ${modalPalette.inviteCard}`}
              >
                <p className="mb-4 text-sm font-bold text-slate-800">
                  새 초대코드 만들기
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-2 block text-xs font-semibold text-slate-500">
                      유효 시간(시간)
                    </span>
                    <input
                      /*
                       * JAR_INVITE 첫 번째 단계에서
                       * 이 유효 시간 입력칸을 강조한다.
                       */
                      ref={inviteExpiresTutorialRef}
                      type="number"
                      min="1"
                      max="168"
                      value={inviteForm.expiresInHours}
                      onChange={(e) =>
                        setInviteForm((prev) => ({
                          ...prev,
                          expiresInHours: e.target.value,
                        }))
                      }
                      className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${modalPalette.input}`}
                    />
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-xs font-semibold text-slate-500">
                      최대 사용 횟수
                    </span>
                    <input
                      ref={inviteMaxUsesTutorialRef}
                      type="number"
                      min="1"
                      max="50"
                      value={inviteForm.maxUses}
                      onChange={(e) =>
                        setInviteForm((prev) => ({
                          ...prev,
                          maxUses: e.target.value,
                        }))
                      }
                      className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${modalPalette.input}`}
                    />
                  </label>
                </div>

                <button
                  /*
                   * 초대코드 생성 단계에서
                   * 실제 만들기 버튼을 강조한다.
                   */
                  ref={inviteCreateTutorialRef}
                  type="submit"
                  disabled={createInviteLoading}
                  className={`mt-4 w-full rounded-2xl px-4 py-3 text-sm font-bold shadow-md transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-60 ${modalPalette.primaryButton}`}
                >
                  {createInviteLoading
                    ? "초대코드 만드는 중..."
                    : "초대코드 만들기"}
                </button>
              </form>

              {invitesLoading && invites.length === 0 && (
                <div className="space-y-3">
                  {[1, 2].map((item) => (
                    <div
                      key={item}
                      className={`animate-pulse rounded-2xl border p-4 ${modalPalette.inviteCard}`}
                    >
                      <div className="mb-4 flex items-center justify-between gap-4">
                        <div className="space-y-2">
                          <div className="h-3 w-20 rounded-full bg-slate-200" />
                          <div className="h-6 w-32 rounded-full bg-slate-200" />
                        </div>
                        <div className="h-7 w-20 rounded-full bg-slate-200" />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="h-20 rounded-2xl bg-white" />
                        <div className="h-20 rounded-2xl bg-white" />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {!invitesLoading && invitesError && (
                <div className={`rounded-2xl border border-dashed px-4 py-4 text-sm ${modalPalette.emptyBox}`}>
                  {invitesError}
                </div>
              )}

              {!invitesLoading &&
                !invitesError &&
                invites.length === 0 && (
                  <div
                    className={`rounded-2xl border border-dashed px-4 py-6 text-center text-sm ${modalPalette.emptyBox}`}
                  >
                    초대코드가 없어요.
                  </div>
                )}

              {invites.length > 0 && (
                  <>
                    <div className="space-y-3">
                      {pagedInvites.map((invite) => {
                        const status = getInviteStatus(
                          invite,
                          palette
                        );

                        /*
                         * 여러 코드 중에서 현재 튜토리얼이
                         * 설명하려는 초대코드인지 확인한다.
                         */
                        const isInviteTutorialTarget =
                          Number(invite.inviteId) ===
                          Number(inviteTutorialTargetInviteId);

                        return (
                          <div
                            key={invite.inviteId}
                            className={`rounded-2xl border p-4 ${modalPalette.inviteCard}`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                                  초대코드
                                </p>


                                <div
                                  ref={isInviteTutorialTarget ? inviteResultTutorialRef : null}
                                  className={`mt-3 rounded-2xl border px-4 py-3 ${modalPalette.inviteInfoBox}`}
                                >
                                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                                    초대 링크
                                  </p>
                                  <p className="mt-2 break-all text-sm font-semibold text-slate-700">
                                    {getInviteUrl(invite.code)}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <span
                                  className={`rounded-full px-3 py-1 text-xs font-bold ${status.className}`}
                                >
                                  {status.label}
                                </span>
                                {canManageInvites && !invite.isActive && invite.usedCount >= invite.maxUses && (
                                  <button type="button" aria-label="사용 완료된 초대코드 영구 삭제"
                                    title="사용 완료된 초대코드 영구 삭제"
                                    disabled={revokeLoadingId === invite.inviteId}
                                    onClick={() => handleRevokeInvite(invite.inviteId, true)}
                                    className="inline-grid size-10 shrink-0 place-items-center rounded-full border border-current/20 text-xl leading-none hover:bg-rose-100 hover:text-rose-800 focus-visible:outline-2 disabled:opacity-50">
                                    ×
                                  </button>
                                )}

                              </div>
                            </div>

                            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                              <InfoItem
                                label="만료 시간"
                                value={formatDate(
                                  invite.expiresAt
                                )}
                                className={
                                  modalPalette.inviteInfoBox
                                }
                              />
                              <InfoItem
                                label="사용 횟수"
                                value={`${invite.usedCount} / ${invite.maxUses}`}
                                className={
                                  modalPalette.inviteInfoBox
                                }
                              />
                              <InfoItem
                                label="만든 시간"
                                value={formatDate(
                                  invite.createdAt
                                )}
                                className={
                                  modalPalette.inviteInfoBox
                                }
                              />
                            </div>

                            <div className="mt-4 flex flex-wrap gap-2">

                              <button
                                /*
                                 * 초대 링크 공유 단계에서
                                 * 현재 안내 중인 초대코드의 링크 복사 버튼만 강조한다.
                                 */
                                ref={
                                  isInviteTutorialTarget
                                    ? inviteShareTutorialRef
                                    : null
                                }
                                type="button"
                                onClick={() =>
                                  handleCopyInviteUrl(invite.code)
                                }
                                className={`rounded-2xl border px-4 py-2 text-sm font-bold transition ${modalPalette.outlineButton}`}
                              >
                                링크 복사
                              </button>

                              <button
                                /*
                                 * 마지막 단계에서
                                 * 초대코드 폐기 버튼을 강조한다.
                                 *
                                 * 사용자가 실제로 폐기할 필요는 없다.
                                 * 기능 위치와 역할만 알려주는 단계다.
                                 */
                                ref={
                                  isInviteTutorialTarget
                                    ? inviteRevokeTutorialRef
                                    : null
                                }
                                type="button"
                                onClick={() =>
                                  handleRevokeInvite(invite.inviteId)
                                }
                                disabled={!invite.isActive || revokeLoadingId === invite.inviteId}
                                className={`rounded-2xl px-4 py-2 text-sm font-bold transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-50 ${
                                  invite.isActive
                                    ? modalPalette.dangerBtn
                                    : "bg-slate-200 text-slate-500"
                                }`}
                              >
                                {revokeLoadingId === invite.inviteId
                                  ? "폐기 중..."
                                  : invite.isActive
                                  ? "초대코드 폐기"
                                  : "종료된 코드"}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-5 flex flex-col gap-3 border-t border-white/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-xs font-semibold text-slate-500">
                        {invitePage} / {invitePageCount} 페이지
                      </p>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setInvitePage((prev) =>
                              Math.max(1, prev - 1)
                            )
                          }
                          disabled={invitePage === 1}
                          className={`rounded-2xl border px-4 py-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${modalPalette.outlineButton}`}
                        >
                          이전
                        </button>

                        {Array.from(
                          { length: invitePageCount },
                          (_, index) => index + 1
                        ).map((pageNumber) => (
                          <button
                            key={pageNumber}
                            type="button"
                            onClick={() =>
                              setInvitePage(pageNumber)
                            }
                            className={`rounded-2xl px-3 py-2 text-sm font-bold transition ${
                              pageNumber === invitePage
                                ? modalPalette.primaryButton
                                : modalPalette.outlineButton
                            }`}
                          >
                            {pageNumber}
                          </button>
                        ))}

                        <button
                          type="button"
                          onClick={() =>
                            setInvitePage((prev) =>
                              Math.min(
                                invitePageCount,
                                prev + 1
                              )
                            )
                          }
                          disabled={
                            invitePage === invitePageCount
                          }
                          className={`rounded-2xl border px-4 py-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${modalPalette.outlineButton}`}
                        >
                          다음
                        </button>
                      </div>
                    </div>
                  </>
                )}
            </>
            )}
        </section>
        </JarMenuModal>

      </div>
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 py-6">
          <div role="dialog" aria-modal="true" aria-label="저금통 설정 수정" style={sceneryStyle} className={`max-h-[calc(100dvh-3rem)] w-full max-w-2xl overflow-y-auto rounded-[32px] border border-white/70 bg-white p-6 shadow-2xl ${sceneryStyle ? "scenery-dialog" : ""}`}>
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-lg font-black text-slate-800">저금통 설정 수정</p>
              </div>

              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="scenery-dialog-close rounded-full border border-slate-200 px-3 py-1 text-sm font-bold text-slate-500 transition hover:bg-slate-50"
              >
                닫기
              </button>
            </div>

            <form onSubmit={handleUpdateJar} className="space-y-4" onChange={() => { setEditErrors({}); setEditError(""); }}>
              {editError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{editError}</p>}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-xs font-semibold text-slate-500">
                    저금통 이름
                  </span>
                  <input
                    type="text"
                    value={editForm.name}
                    aria-invalid={Boolean(editErrors.name)}
                    aria-describedby={editErrors.name ? "jar-name-error" : undefined}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, name: e.target.value }))
                    }
                    className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${modalPalette.input}`}
                  />
                  {editErrors.name && <span id="jar-name-error" role="alert" className="mt-2 block text-sm text-rose-700">{editErrors.name}</span>}
                </label>

                <label className="block">
                  <span className="mb-2 block text-xs font-semibold text-slate-500">
                    최대 인원
                  </span>
                  <input
                    type="number"
                    min="2"
                    max="50"
                    value={editForm.maxMembers}
                    aria-invalid={Boolean(editErrors.maxMembers)}
                    aria-describedby={editErrors.maxMembers ? "jar-members-error" : undefined}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, maxMembers: e.target.value }))
                    }
                    className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${modalPalette.input}`}
                  />
                  {editErrors.maxMembers && <span id="jar-members-error" role="alert" className="mt-2 block text-sm text-rose-700">{editErrors.maxMembers}</span>}
                </label>
              </div>

              <label className="block">
                <span className="mb-2 block text-xs font-semibold text-slate-500">
                  설명
                </span>
                <textarea
                  rows="4"
                  value={editForm.description}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${modalPalette.input}`}
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-xs font-semibold text-slate-500">
                    테마
                  </span>
                  <select
                    value={editForm.theme}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        theme: e.target.value,
                      }))
                    }
                    className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${modalPalette.input}`}
                  >
                    {/*
                     * 현재 백엔드에서 지원하는 8개 테마만 보여준다.
                     *
                     * 예전 값인 COUPLE, FAMILY, FRIEND, CUSTOM은
                     * 서버가 받지 못하므로 선택 목록에 넣지 않는다.
                     */}
                    {EDITABLE_THEME_OPTIONS.map((themeOption) => (
                      <option
                        key={themeOption.value}
                        value={themeOption.value}
                      >
                        {themeOption.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-2 block text-xs font-semibold text-slate-500">
                    오픈일 (한국 시간)
                  </span>
                  <input
                    type="datetime-local"
                    value={editForm.openAt}
                    aria-invalid={Boolean(editErrors.openAt)}
                    aria-describedby={editErrors.openAt ? "jar-open-error" : undefined}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, openAt: e.target.value }))
                    }
                    className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${modalPalette.input}`}
                  />
                  {editErrors.openAt && <span id="jar-open-error" role="alert" className="mt-2 block text-sm text-rose-700">{editErrors.openAt}</span>}
                </label>
              </div>

              <div className="flex flex-wrap justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className={`rounded-2xl border px-4 py-3 text-sm font-bold transition ${modalPalette.outlineBtn}`}
                >
                  취소
                </button>

                <button
                  type="submit"
                  disabled={editLoading}
                  className={`rounded-2xl px-4 py-3 text-sm font-bold shadow-md transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-60 ${modalPalette.primaryButton}`}
                >
                  {editLoading ? "수정하는 중..." : "설정 저장하기"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <FeedbackToast message={feedback?.message} type={feedback?.type} onClose={dismiss} />
      </div>
      </>
  );
}
