// 내 저금통을 검색하고 즐겨찾기와 개봉 상태에 따라 목록을 보여 준다.
import { useJarOpenCheck, isTemporaryOpenFailure } from "../features/jarDetail/hooks/useJarOpenCheck";
import { deviceStorage } from "../browserStorage.mjs";
import { findJarScenery } from "../features/jarDetail/scenery/jarScenery";
import DesignDraftResumePrompt from "../features/jarDesign/components/DesignDraftResumePrompt";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { setJarFavorite } from "../api/jarShelfApi";
import apiClient from "../api/apiClient";
import { useRequestGate } from "../api/useRequestGate";
import { useUserStateRefresh } from "../realtime/useUserStateRefresh";
import {
  ONBOARDING_TUTORIAL_KEY,
} from "../api/onboardingApi";
import {
  ONBOARDING_REPLAY_STATE_KEY,
} from "../features/onboarding/constants/onboardingReplay";
import TutorialSpotlight from "../features/onboarding/components/TutorialSpotlight";
import WelcomeTutorialModal from "../features/onboarding/components/WelcomeTutorialModal";
import useOnboarding from "../features/onboarding/hooks/useOnboarding";
import SandIcon from "../components/icons/SandIcon";
import LavenderIcon from "../components/icons/LavenderIcon";
import MoonlightIcon from "../components/icons/MoonlightIcon";
import DewIcon from "../components/icons/DewIcon";
import SpringIcon from "../components/icons/SpringIcon";
import SummerIcon from "../components/icons/SummerIcon";
import AutumnIcon from "../components/icons/AutumnIcon";
import WinterIcon from "../components/icons/WinterIcon";
import {
  isSessionExpiredError,
} from "../api/authSessionUtils";
import SessionExpiredPage from "../components/auth/SessionExpiredPage";
import StatusNotice from "../components/feedback/StatusNotice";
import MemoryJarPageBackground from "../components/layout/MemoryJarPageBackground";
import JarCustomDesignVisual from "../features/jarDetail/components/JarCustomDesignVisual";
import { ROLE_LABEL, THEME_LABEL } from "../features/jarDetail/constants/jarDetailLabels";
import "../features/jarDesign/jarShelf.css";

/*
  JarsPage 역할
  - 내가 참여 중인 저금통 목록을 서버에서 불러와 보여주는 페이지
  - 예전에는 단순한 텍스트 카드였다면,
    지금 버전은 "상세 페이지 감성"을 목록 카드로 줄여서 보여주는 버전이야.
  - 즉, 목록에서도 저금통 서비스 느낌이 바로 나도록 만든 페이지야.
*/


// 한 페이지에서 보여줄 저금통 개수
const PAGE_SIZES = [1, 3, 9];
const DEFAULT_PAGE_SIZE = 9;

// 보관함에 표시할 페이지당 개수를 읽는다.
function readShelfPageSize(key) {
  const fallback = window.matchMedia("(max-width: 639px)").matches ? 3 : DEFAULT_PAGE_SIZE;
  if (!key) return fallback;
  const size = Number(deviceStorage.getItem(key));
  return PAGE_SIZES.includes(size) ? size : fallback;
}

// 날짜를 보기 좋게 바꿔주는 함수
function formatDate(dateTime) {
  if (!dateTime) return "-";

  const date = new Date(dateTime);

  // 날짜가 이상하면 "-" 로 보여주기
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// 날짜 문자열을 안전하게 Date 객체로 바꾸는 함수
function parseDate(dateTime) {
  if (!dateTime) return null;

  const date = new Date(dateTime);
  if (Number.isNaN(date.getTime())) return null;

  return date;
}

// D-day 텍스트를 만들어주는 함수
function getDdayText(openAt, isOpen) {
  if (isOpen) return "열림";

  const openDate = parseDate(openAt);
  if (!openDate) return "날짜 미정";

  const diff = openDate.getTime() - Date.now();
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24));

  if (diff <= 0) return "열림 확인 중";
  if (days === 1) return "D-1";

  return `D-${days}`;
}

// createdAt이 항상 오지 않아 이전 막대는 실제 비율이 아닌 "진행 느낌"이었다.
// 이제 추정 비율 대신 남은 날짜와 서버의 오픈 상태를 그대로 표시한다.

/*
 * getThemeIcon 역할
 *
 * 저금통 목록 카드 안에 보여줄 대표 SVG 아이콘을 골라주는 함수야.
 *
 * 쉽게 말하면:
 * - 봄이면 SpringIcon
 * - 여름이면 SummerIcon
 * - 가을이면 AutumnIcon
 * 처럼 우리가 만든 둥근 테마 아이콘을 보여준다.
 */
function getThemeIcon(theme, size = 52) {
  if (theme === "SPRING") {
    return <SpringIcon size={size} />;
  }

  if (theme === "SUMMER") {
    return <SummerIcon size={size} />;
  }

  if (theme === "AUTUMN") {
    return <AutumnIcon size={size} />;
  }

  if (theme === "WINTER") {
    return <WinterIcon size={size} />;
  }

  if (theme === "DEW") {
    return <DewIcon size={size} />;
  }

  if (theme === "SAND") {
    return <SandIcon size={size} />;
  }

  if (theme === "MOONLIGHT") {
    return <MoonlightIcon size={size} />;
  }

  return <LavenderIcon size={size} />;
}

/*
 * getThemeMiniParticles 역할
 *
 * 저금통 목록 썸네일 안에 작게 보여줄 장식을 골라주는 함수야.
 *
 * 상세 페이지처럼 계속 떨어지는 애니메이션은 아니고,
 * 카드 안에서 테마 분위기만 살짝 보여주는 정적인 장식이야.
 */

 // 테마별 색상 묶음
 // 상세 페이지처럼 각 저금통이 자기 색을 가지게 해주는 부분이야.
 function getThemePalette(theme) {
   // 봄 테마
   if (theme === "SPRING" || theme === "COUPLE") {
     return {
       pageGlow: "from-rose-100/40 via-orange-100/30 to-transparent",
       heroRing: "ring-rose-100",
       heroDot: "bg-rose-400",
       heroBadge: "bg-rose-100 text-rose-700",
       heroButton: "from-rose-500 to-orange-500 hover:from-rose-600 hover:to-orange-600",
       card: "border-rose-200/80 bg-gradient-to-br from-rose-50 via-white to-orange-50 hover:border-rose-300",
       cardShadow: "shadow-[0_12px_40px_rgba(244,63,94,0.10)]",
       badge: "bg-gradient-to-r from-rose-500 to-orange-500 text-white",
       soft: "bg-rose-100 text-rose-700",
       infoBox: "border-rose-100/90 bg-white/75",
       outline: "border-rose-200 bg-white/80 text-rose-700 hover:bg-rose-50",
       previewBody: "border-rose-200 bg-gradient-to-b from-rose-100 via-pink-50 to-white",
       previewLid: "bg-gradient-to-r from-rose-500 to-orange-500",
       glow: "bg-rose-300/40",
       progress: "from-rose-500 to-orange-500",
     };
   }

   // 여름 테마
   if (theme === "SUMMER" || theme === "FAMILY") {
     return {
       pageGlow: "from-emerald-100/40 via-lime-100/30 to-transparent",
       heroRing: "ring-emerald-100",
       heroDot: "bg-emerald-500",
       heroBadge: "bg-emerald-100 text-emerald-700",
       heroButton: "from-emerald-500 to-lime-500 hover:from-emerald-600 hover:to-lime-600",
       card: "border-emerald-200/80 bg-gradient-to-br from-emerald-50 via-white to-lime-50 hover:border-emerald-300",
       cardShadow: "shadow-[0_12px_40px_rgba(16,185,129,0.10)]",
       badge: "bg-gradient-to-r from-emerald-500 to-lime-500 text-white",
       soft: "bg-emerald-100 text-emerald-700",
       infoBox: "border-emerald-100/90 bg-white/75",
       outline: "border-emerald-200 bg-white/80 text-emerald-700 hover:bg-emerald-50",
       previewBody: "border-emerald-200 bg-gradient-to-b from-emerald-100 via-lime-50 to-white",
       previewLid: "bg-gradient-to-r from-emerald-500 to-lime-500",
       glow: "bg-emerald-300/40",
       progress: "from-emerald-500 to-lime-500",
     };
   }

   // 가을 테마
   if (theme === "AUTUMN") {
     return {
       pageGlow: "from-orange-100/40 via-rose-100/30 to-transparent",
       heroRing: "ring-orange-100",
       heroDot: "bg-orange-500",
       heroBadge: "bg-orange-100 text-orange-700",
       heroButton: "from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600",
       card: "border-orange-200/80 bg-gradient-to-br from-orange-50 via-white to-rose-50 hover:border-orange-300",
       cardShadow: "shadow-[0_12px_40px_rgba(249,115,22,0.12)]",
       badge: "bg-gradient-to-r from-orange-500 to-rose-500 text-white",
       soft: "bg-orange-100 text-orange-700",
       infoBox: "border-orange-100/90 bg-white/75",
       outline: "border-orange-200 bg-white/80 text-orange-700 hover:bg-orange-50",
       previewBody: "border-orange-200 bg-gradient-to-b from-orange-100 via-amber-50 to-white",
       previewLid: "bg-gradient-to-r from-orange-500 to-rose-500",
       glow: "bg-orange-300/40",
       progress: "from-orange-500 to-rose-500",
     };
   }

   // 겨울 테마
   if (theme === "WINTER" || theme === "FRIEND") {
     return {
       pageGlow: "from-sky-100/40 via-indigo-100/30 to-transparent",
       heroRing: "ring-sky-100",
       heroDot: "bg-sky-500",
       heroBadge: "bg-sky-100 text-sky-700",
       heroButton: "from-sky-500 to-indigo-500 hover:from-sky-600 hover:to-indigo-600",
       card: "border-sky-200/80 bg-gradient-to-br from-sky-50 via-white to-indigo-50 hover:border-sky-300",
       cardShadow: "shadow-[0_12px_40px_rgba(59,130,246,0.10)]",
       badge: "bg-gradient-to-r from-sky-500 to-indigo-500 text-white",
       soft: "bg-sky-100 text-sky-700",
       infoBox: "border-sky-100/90 bg-white/75",
       outline: "border-sky-200 bg-white/80 text-sky-700 hover:bg-sky-50",
       previewBody: "border-sky-200 bg-gradient-to-b from-sky-100 via-cyan-50 to-white",
       previewLid: "bg-gradient-to-r from-sky-500 to-indigo-500",
       glow: "bg-sky-300/40",
       progress: "from-sky-500 to-indigo-500",
     };
   }

   // 이슬 테마
   if (theme === "DEW") {
     return {
       pageGlow: "from-cyan-100/40 via-teal-100/30 to-transparent",
       heroRing: "ring-teal-100",
       heroDot: "bg-teal-400",
       heroBadge: "bg-teal-100 text-teal-700",
       heroButton: "from-teal-400 to-sky-400 hover:from-teal-500 hover:to-sky-500",
       card: "border-teal-200/80 bg-gradient-to-br from-cyan-50 via-white to-sky-50 hover:border-teal-300",
       cardShadow: "shadow-[0_12px_40px_rgba(20,184,166,0.10)]",
       badge: "bg-gradient-to-r from-teal-400 to-sky-400 text-white",
       soft: "bg-teal-100 text-teal-700",
       infoBox: "border-teal-100/90 bg-white/75",
       outline: "border-teal-200 bg-white/80 text-teal-700 hover:bg-teal-50",
       previewBody: "border-teal-200 bg-gradient-to-b from-cyan-100 via-teal-50 to-white",
       previewLid: "bg-gradient-to-r from-teal-400 to-sky-400",
       glow: "bg-teal-300/40",
       progress: "from-teal-400 to-sky-400",
     };
   }

   // 모래 테마
   if (theme === "SAND") {
     return {
       pageGlow: "from-amber-100/40 via-orange-100/30 to-transparent",
       heroRing: "ring-amber-100",
       heroDot: "bg-amber-500",
       heroBadge: "bg-amber-100 text-amber-800",
       heroButton: "from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600",
       card: "border-amber-200/80 bg-gradient-to-br from-amber-50 via-white to-orange-50 hover:border-amber-300",
       cardShadow: "shadow-[0_12px_40px_rgba(217,119,6,0.10)]",
       badge: "bg-gradient-to-r from-amber-500 to-orange-500 text-white",
       soft: "bg-amber-100 text-amber-800",
       infoBox: "border-amber-100/90 bg-white/75",
       outline: "border-amber-200 bg-white/80 text-amber-800 hover:bg-amber-50",
       previewBody: "border-amber-200 bg-gradient-to-b from-amber-100 via-yellow-50 to-white",
       previewLid: "bg-gradient-to-r from-amber-500 to-orange-500",
       glow: "bg-amber-300/40",
       progress: "from-amber-500 to-orange-500",
     };
   }

   // 달빛 테마
   if (theme === "MOONLIGHT") {
     return {
       pageGlow: "from-indigo-100/40 via-slate-100/30 to-transparent",
       heroRing: "ring-indigo-100",
       heroDot: "bg-indigo-600",
       heroBadge: "bg-indigo-100 text-indigo-700",
       heroButton: "from-indigo-700 to-slate-500 hover:from-indigo-800 hover:to-slate-600",
       card: "border-indigo-200/80 bg-gradient-to-br from-indigo-50 via-white to-slate-50 hover:border-indigo-300",
       cardShadow: "shadow-[0_12px_40px_rgba(79,70,229,0.11)]",
       badge: "bg-gradient-to-r from-indigo-700 to-slate-500 text-white",
       soft: "bg-indigo-100 text-indigo-700",
       infoBox: "border-indigo-100/90 bg-white/75",
       outline: "border-indigo-200 bg-white/80 text-indigo-700 hover:bg-indigo-50",
       previewBody: "border-indigo-200 bg-gradient-to-b from-indigo-100 via-slate-50 to-white",
       previewLid: "bg-gradient-to-r from-indigo-700 to-slate-500",
       glow: "bg-indigo-300/40",
       progress: "from-indigo-700 to-slate-500",
     };
   }

   // 라벤더 테마
   return {
     pageGlow: "from-violet-100/40 via-fuchsia-100/30 to-transparent",
     heroRing: "ring-violet-100",
     heroDot: "bg-violet-500",
     heroBadge: "bg-violet-100 text-violet-700",
     heroButton: "from-violet-500 to-fuchsia-500 hover:from-violet-600 hover:to-fuchsia-600",
     card: "border-violet-200/80 bg-gradient-to-br from-violet-50 via-white to-fuchsia-50 hover:border-violet-300",
     cardShadow: "shadow-[0_12px_40px_rgba(139,92,246,0.10)]",
     badge: "bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white",
     soft: "bg-violet-100 text-violet-700",
     infoBox: "border-violet-100/90 bg-white/75",
     outline: "border-violet-200 bg-white/80 text-violet-700 hover:bg-violet-50",
     previewBody: "border-violet-200 bg-gradient-to-b from-violet-100 via-fuchsia-50 to-white",
     previewLid: "bg-gradient-to-r from-violet-500 to-fuchsia-500",
     glow: "bg-violet-300/40",
     progress: "from-violet-500 to-fuchsia-500",
   };
 }

// 카드 왼쪽에 들어가는 작은 저금통 미리보기
function JarListVisual({ jar }) {
  const palette = getThemePalette(jar?.theme);

  // 목록 카드 안에 보여줄 대표 SVG 아이콘
  const themeIcon = getThemeIcon(jar?.theme, 58);

  if (jar?.design) {
    return (
      <div className="jar-shelf-design-visual relative mx-auto flex items-center justify-center">
        <div className={`absolute inset-4 rounded-full blur-3xl ${palette.glow}`} />
        <JarCustomDesignVisual
          design={jar.design}
          alt={`${jar?.name || "저금통"} 최종 디자인`}
          className="relative z-10 h-full w-full"
        />
      </div>
    );
  }

  return (
    <div className="jar-shelf-theme-visual relative mx-auto flex h-[196px] w-36 items-center justify-center">
      {/* 뒤에 은은하게 퍼지는 빛 */}
      <div className={`absolute inset-4 rounded-full blur-3xl ${palette.glow}`} />

      {/* 저금통 뚜껑 */}
      <div
        className={`absolute top-8 z-20 h-7 w-[88px] rounded-full ${palette.previewLid} shadow-md`}
      />
      <div className="absolute top-[42px] z-30 h-1.5 w-9 rounded-full bg-slate-700/70" />

      {/* 저금통 몸통 */}
      <div
        className={`relative z-10 mt-6 flex h-[122px] w-[106px] flex-col items-center justify-center overflow-hidden rounded-[42%_42%_28%_28%] border-4 ${palette.previewBody} shadow-[0_18px_35px_rgba(15,23,42,0.10)]`}
      >
        {/* 유리 반짝임 */}
        <div className="absolute left-3 top-5 z-30 h-14 w-2 rounded-full bg-white/55 blur-[1px]" />
        <div className="absolute right-4 top-7 z-30 h-10 w-1.5 rounded-full bg-white/35 blur-[1px]" />

        {/* 가운데 대표 테마 SVG 아이콘 */}
        <div className="relative z-40 flex h-[62px] w-[62px] items-center justify-center">
          {themeIcon}
        </div>
      </div>
    </div>
  );
}

// 로딩 중일 때 보여줄 스켈레톤 카드
function LoadingCard() {
  return (
    <div className="jar-shelf-card" aria-hidden="true">
      <div className="animate-pulse">
        <div className="flex flex-col gap-5">
          <div className="jar-shelf-cover-placeholder w-full rounded-xl bg-slate-100" />

          <div className="flex-1">
            <div className="mb-4 flex flex-wrap gap-2">
              <div className="h-7 w-24 rounded-full bg-slate-100" />
              <div className="h-7 w-24 rounded-full bg-slate-100" />
              <div className="h-7 w-20 rounded-full bg-slate-100" />
              <div className="h-7 w-16 rounded-full bg-slate-100" />
            </div>

            <div className="h-8 w-3/4 rounded-xl bg-slate-100" />
            <div className="mt-3 h-4 w-full rounded bg-slate-100" />
            <div className="mt-2 h-4 w-4/5 rounded bg-slate-100" />

            <div className="mt-5 flex flex-wrap gap-2">
              <div className="h-8 w-28 rounded-full bg-slate-100" />
              <div className="h-8 w-28 rounded-full bg-slate-100" />
              <div className="h-8 w-20 rounded-full bg-slate-100" />
            </div>

            <div className="mt-5 grid gap-3 md:grid-cols-2">
              <div className="h-16 rounded-2xl bg-slate-100" />
              <div className="h-16 rounded-2xl bg-slate-100" />
            </div>

            <div className="mt-5 h-3 rounded-full bg-slate-100" />
          </div>
        </div>
      </div>
    </div>
  );
}

// 저금통 보관함의 검색과 페이지 이동을 관리한다.
export default function JarsPage({ me, checkingAuth = false, onRecentJars }) {
  const userId = me?.userId ?? me?.id;
  const requests = useRequestGate(userId);
  const navigate =
    useNavigate();

  /*
   * 내정보에서 다른 화면의 안내를 선택한 뒤
   * /jars로 이동해 온 수동 다시 보기 요청을 확인한다.
   */
  const location =
    useLocation();

  /*
   * 앱 전체 OnboardingProvider에서
   * 현재 사용자의 온보딩 상태와 실행 함수를 꺼낸다.
   */
  const {
    // 현재 열려 있는 튜토리얼 종류
    activeTutorialKey,

    // 현재 저장 중인 튜토리얼 종류
    savingTutorialKey,

    // 온보딩 API 오류는 목록 API 오류와 이름이 겹치므로 별칭 사용
    error: onboardingError,

    // 자동 표시 여부 판단
    shouldShowTutorial,

    closeTutorial,

    // 특정 안내 열기
    openTutorial,

    // 현재 안내 완료
    completeActiveTutorial,

    // 현재 안내 건너뛰기
    skipActiveTutorial,
  } = useOnboarding();

  // 목록에서 뒤로 가거나 저장에 실패한 채 이동해도 다음 화면의 안내가 막히지 않게 한다.
  useEffect(() => () => {
    closeTutorial(ONBOARDING_TUTORIAL_KEY.JAR_LIST);
    closeTutorial(ONBOARDING_TUTORIAL_KEY.WELCOME);
  }, [closeTutorial]);

  /*
   * JAR_LIST 안내에서 강조할
   * 새로 만들기와 초안 이어 만들기를 함께 가리킨다.
   */
  const shelfActionsRef =
    useRef(null);

  /*
   * 현재 열린 안내가 JAR_LIST인지 확인한다.
   */
  const isJarListTutorialOpen =
    activeTutorialKey ===
    ONBOARDING_TUTORIAL_KEY.JAR_LIST;

  /*
   * 내정보의 "Memory Jar 이용 방법"에서
   * /jars 화면으로 전달한 수동 다시 보기 안내 종류다.
   *
   * /jars에서는 다음 두 안내를 실행할 수 있다.
   *
   * WELCOME:
   * Memory Jar 전체 소개
   *
   * JAR_LIST:
   * 저금통 목록 화면 안내
   */
  const replayTutorialKey =
    location.state?.[
      ONBOARDING_REPLAY_STATE_KEY
    ] ?? null;

  /*
   * 현재 navigation state가
   * /jars에서 실행할 수 있는 다시 보기 요청인지 확인한다.
   */
  const shouldReplayJarsPageTutorial =
    replayTutorialKey ===
      ONBOARDING_TUTORIAL_KEY.WELCOME ||
    replayTutorialKey ===
      ONBOARDING_TUTORIAL_KEY.JAR_LIST;

  /*
   * 현재 JAR_LIST 완료 또는 건너뛰기를
   * 백엔드에 저장하고 있는지 확인한다.
   */
  const isJarListTutorialSaving =
    savingTutorialKey ===
    ONBOARDING_TUTORIAL_KEY.JAR_LIST;

  /*
   * 설명 카드의 "알겠어요" 버튼으로
   * JAR_LIST 안내를 완료 처리한다.
   */
  const handleJarListTutorialComplete =
    async () => {
      if (isJarListTutorialSaving) {
        return;
      }

      try {
        await completeActiveTutorial();
      } catch {
        /*
         * 오류 문구는 OnboardingProvider의 error를 통해
         * 스포트라이트 안에 표시한다.
         */
      }
    };

  /*
   * 설명 카드의 "건너뛰기" 버튼으로
   * JAR_LIST 안내를 건너뛰기 처리한다.
   */
  const handleJarListTutorialSkip =
    async () => {
      if (isJarListTutorialSaving) {
        return;
      }

      try {
        await skipActiveTutorial();
      } catch {
        /*
         * 저장에 실패하면 안내를 닫지 않고
         * Provider가 보관한 오류 문구를 표시한다.
         */
      }
    };

  // 서버에서 받아온 저금통 목록
  const [items, setItems] = useState([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [shelfState, setShelfState] = useState("ALL");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const pageSizeKey = userId ? "memoryjar:shelf:page-size:" + userId : null;
  const [pageSize, setPageSize] = useState(() => readShelfPageSize(pageSizeKey));
  const [favoriteBusy, setFavoriteBusy] = useState({});
  const favoritePending = useRef(new Set());
  const currentFilters = useRef("");
  currentFilters.current = JSON.stringify([search, shelfState, favoritesOnly, pageSize]);

  // 로딩 중인지 표시
  const [loading, setLoading] = useState(true);

  // 에러 메시지 저장
  const [error, setError] = useState("");

  /*
   * Access Token과 Refresh Token이 모두 만료되어
   * 다시 로그인이 필요한 상태인지 저장한다.
   */
  const [
    sessionExpired,
    setSessionExpired,
  ] = useState(false);

  // 현재 페이지 번호
  const [page, setPage] = useState(0);

  // 전체 페이지 수
  const [totalPages, setTotalPages] = useState(0);

  const [totalElements, setTotalElements] = useState(0);

  // 저금통 목록 불러오는 함수
  const loadJars = useCallback(async (targetPage = 0,{silent=false, openingCheck=false}={}) => {
    if (checkingAuth || !userId) return;
    const isCurrent = requests.begin("list");
    if (!isCurrent()) return;
    if(!silent)setLoading(true);
    setError("");
    setSessionExpired(false);

    try {
      const res = await apiClient.get("/api/v1/jars", {
        ...(openingCheck ? { timeout: 10000 } : {}),
        params: {
          page: targetPage,
          size: pageSize, q: search, state: shelfState, favoritesOnly,
        },
      });

      // 우리 서버는 항상 { data: ... } 형태로 감싸서 보내줘요.
      if (!isCurrent()) return;
      const data = res.data?.data;

      if(targetPage>0 && !(data?.items?.length) && data?.totalPages<=targetPage)
        return loadJars(Math.max(0,(data?.totalPages||1)-1),{silent});

      const jars = data?.items || [];
      setItems(jars);
      // 처음 만든 저금통도 새로고침 없이 안내에 사용한다. 검색 결과나 한 장만 본 일부 목록으로 최근 목록을 덮지 않는다.
      if (targetPage === 0 && !search && shelfState === "ALL" && !favoritesOnly &&
          (jars.length >= 3 || data?.totalElements === jars.length)) {
        onRecentJars?.(jars.slice(0, 3));
      }
      setPage(data?.page || 0);
      setTotalPages(data?.totalPages || 0);
      setTotalElements(data?.totalElements || 0);
    } catch (e) {
      if (!isCurrent()) return;
      /*
       * Refresh Token까지 만료된 경우에는
       * 서버 문구를 표시하지 않고 로그인 안내 화면으로 전환한다.
       */
      if (
        isSessionExpiredError(e)
      ) {
        setSessionExpired(true);
        setError("");
        setItems([]);
        setTotalPages(0);
        setTotalElements(0);

        return;
      }

      if (openingCheck && isTemporaryOpenFailure(e)) return;

      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "저금통 목록을 불러오지 못했어요.";

      setError(serverMessage);
      setItems([]);
      setTotalPages(0);
      setTotalElements(0);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [checkingAuth, userId, requests, search, shelfState, favoritesOnly, pageSize, onRecentJars]);
  useUserStateRefresh({userId,scope:"jars-list",enabled:!checkingAuth,
    accepts:event=>["JAR_CHANGED","JAR_LIST_CHANGED","JAR_ACCESS_REVOKED"].includes(event.type),
    onEvent:event=>{if(event.type==="JAR_ACCESS_REVOKED")setItems(previous=>previous.filter(item=>Number(item.jarId)!==Number(event.jarId)));},
    refresh:()=>loadJars(page,{silent:true, openingCheck: items.length > 0})});

  // 한 페이지에 보이는 카드 수를 변경한다.
  function changePageSize(size) {
    if (size === pageSize) return;
    // 이전 개수로 보낸 응답이 선택 직후 도착해도 새 목록에 섞이지 않게 한다.
    requests.begin("list");
    setLoading(true);
    setPage(0);
    setPageSize(size);
    if (pageSizeKey) deviceStorage.setItem(pageSizeKey, String(size));
  }

  // 선택한 저금통의 즐겨찾기를 변경한다.
  async function changeFavorite(jar) {
    if (favoritePending.current.has(jar.jarId)) return;
    const current = requests.begin(`favorite:${jar.jarId}`);
    const filters = currentFilters.current;
    favoritePending.current.add(jar.jarId);
    setFavoriteBusy(previous => ({ ...previous, [jar.jarId]: true }));
    try {
      await setJarFavorite(jar.jarId, !jar.favorite);
      if (current() && filters === currentFilters.current) await loadJars(jar.favorite ? page : 0, { silent: true });
    } catch {
      if (current()) setError("즐겨찾기를 저장하지 못했어요. 다시 시도해 주세요.");
    } finally {
      favoritePending.current.delete(jar.jarId);
      if (current()) setFavoriteBusy(previous => ({ ...previous, [jar.jarId]: false }));
    }
  }

    /*
     * 새 저금통 만들기 버튼을 눌렀을 때 실행되는 함수
     *
     * JAR_LIST 안내가 열려 있는 상태에서 강조된 버튼을 누르면
     * 안내를 완료 처리한 뒤 생성 페이지로 이동한다.
     *
     * 온보딩 저장이 실패하더라도 저금통 생성이라는 핵심 기능은
     * 막지 않고 생성 페이지로 이동하게 한다.
     */
    const handleCreateJarClick =
      async () => {
        try {
          // 성공하면 현재 로그인된 사용자라는 뜻이다.
          await apiClient.get(
            "/api/v1/me"
          );

          /*
           * 사용자가 스포트라이트의 실제 강조 버튼을 누른 경우
           * JAR_LIST 안내를 완료로 저장한다.
           */
          if (
            isJarListTutorialOpen
          ) {
            try {
              await completeActiveTutorial();
            } catch {
              /*
               * 온보딩 저장 실패는 생성 페이지 이동을 막지 않는다.
               *
               * 저장되지 않았다면 이용 방법에서 다시 열 수 있다.
               */
            }
          }

          navigate("/jars/new");
        } catch (e) {
          /*
           * 목록을 보고 있던 중 세션이 만료된 경우에도
           * alert 대신 로그인 안내 화면으로 전환한다.
           */
          if (
            isSessionExpiredError(e)
          ) {
            setSessionExpired(true);
            return;
          }

          const status =
            e?.response?.status;

          if (
            status === 401 ||
            status === 403
          ) {
            setError(
              "로그인 후 저금통을 만들 수 있어요."
            );

            return;
          }

          setError(
            "지금은 저금통 만들기 화면으로 이동할 수 없어요. 잠시 후 다시 시도해 주세요."
          );
        }
      };

  // 페이지가 처음 열릴 때 목록을 한 번 불러와요.
  useEffect(() => {
    loadJars(0);
  }, [loadJars]);

  // 같은 화면의 여러 저금통이 동시에 열려도 목록은 한 번만 갱신한다.
  const nextOpen = items.reduce((next, item) => {
    const time = !item.isOpen && parseDate(item.openAt)?.getTime();
    return time ? Math.min(next, time) : next;
  }, Infinity);
  // 보관함에서 개봉할 저금통이 있는지 확인한다.
  const checkShelfOpening = useCallback(
    () => loadJars(page, { silent: true, openingCheck: true }),
    [loadJars, page]
  );
  useJarOpenCheck(loading ? Infinity : nextOpen, checkShelfOpening);

  /*
   * 다른 화면에서 내정보의 이용 방법을 선택하고
   * /jars로 이동해 온 경우의 수동 다시 보기 처리다.
   *
   * 처리할 수 있는 안내:
   *
   * WELCOME
   * → Memory Jar 전체 소개
   *
   * JAR_LIST
   * → 저금통 목록 화면 안내
   *
   * 자동 안내와 달리 force=true를 사용하므로
   * 기존 상태가 COMPLETED 또는 SKIPPED여도 다시 볼 수 있다.
   */
  useEffect(() => {
    if (
      !shouldReplayJarsPageTutorial
    ) {
      return undefined;
    }

    /*
     * /jars 화면과 새 저금통 만들기 버튼이
     * 실제 DOM에 그려진 다음 안내를 열도록 잠시 기다린다.
     *
     * WELCOME은 버튼 위치가 필요하지 않지만,
     * JAR_LIST는 shelfActionsRef의 위치 계산이 필요하므로
     * 두 안내 모두 같은 시점에 안전하게 실행한다.
     */
    const timerId =
      window.setTimeout(() => {
        /*
         * 사용자가 직접 요청한 다시 보기이므로
         * 완료·건너뛰기 상태와 관계없이 안내를 연다.
         */
        openTutorial(
          replayTutorialKey,
          {
            force: true,
          }
        );

        /*
         * 한 번 사용한 다시 보기 요청을 주소 상태에서 제거한다.
         *
         * 제거하지 않으면 뒤로 가기나 재렌더링 과정에서
         * 같은 안내가 다시 실행될 수 있다.
         */
        const nextState = {
          ...(location.state ?? {}),
        };

        delete nextState[
          ONBOARDING_REPLAY_STATE_KEY
        ];

        /*
         * 주소는 그대로 유지하고
         * navigation state만 정리한다.
         */
        navigate(
          `${location.pathname}${location.search}${location.hash}`,
          {
            replace: true,

            state:
              Object.keys(nextState)
                .length > 0
                ? nextState
                : null,
          }
        );
      }, 320);

    return () => {
      window.clearTimeout(
        timerId
      );
    };
  }, [
    shouldReplayJarsPageTutorial,
    replayTutorialKey,
    location.pathname,
    location.search,
    location.hash,
    location.state,
    navigate,
    openTutorial,
  ]);

  /*
   * 일반 로그인 사용자가 /jars에 도착했을 때
   * WELCOME 안내를 아직 처리하지 않았다면 자동으로 연다.
   *
   * OnboardingProvider의 서버 조회가 끝나기 전에는
   * shouldShowTutorial이 false를 반환하므로
   * 빈 상태가 잠깐 보였다가 잘못 열리는 문제를 막을 수 있다.
   */
  useEffect(() => {
    /*
     * 내정보에서 선택한 수동 다시 보기 요청이 있다면
     * 자동 안내는 실행하지 않는다.
     *
     * 사용자가 선택한 정확한 안내가 우선이다.
     */
    if (
      shouldReplayJarsPageTutorial
    ) {
      return;
    }

    /*
     * 다른 안내가 이미 열려 있다면
     * WELCOME으로 덮어쓰지 않는다.
     */
    if (
      activeTutorialKey !== null
    ) {
      return;
    }

    const shouldOpenWelcome =
      shouldShowTutorial(
        ONBOARDING_TUTORIAL_KEY.WELCOME
      );

    if (!shouldOpenWelcome) {
      return;
    }

    openTutorial(
      ONBOARDING_TUTORIAL_KEY.WELCOME
    );
  }, [
    shouldReplayJarsPageTutorial,
    activeTutorialKey,
    shouldShowTutorial,
    openTutorial,
  ]);

  /*
   * 로그인 세션이 만료됐다면
   * 목록 UI나 빨간 서버 오류 문구 대신
   * 공통 재로그인 화면을 보여준다.
   */
  // App이 다른 API에서 로그인 만료를 알아도 이전 계정 목록을 즉시 숨긴다.
  if (checkingAuth) return <StatusNotice type="loading" title="로그인을 확인하고 있어요." />;
  if (!userId || sessionExpired) {
    return (
      <SessionExpiredPage
        title=""
        description="로그인 시간이 지나 저금통 목록을 불러올 수 없어요."
      />
    );
  }

  return (
    <>
      {/* 처음 사용자에게 보여주는 Memory Jar 전체 소개 */}
      <WelcomeTutorialModal onStart={() => openTutorial(ONBOARDING_TUTORIAL_KEY.JAR_LIST, { force: true })} />
      {location.state?.jarAccessChanged&&<StatusNotice title="저금통 참여 상태가 변경됐어요.">저금통이 종료되었거나 더 이상 참여 중이 아니어서 목록으로 이동했어요.</StatusNotice>}

      {/*
       * 이용 방법에서 목록 안내를 다시 선택하면 표시하는
       * JAR_LIST 스포트라이트
       */}
      <TutorialSpotlight
        isOpen={
          isJarListTutorialOpen
        }
        targetRef={
          shelfActionsRef
        }
        title="새 저금통 만들기"
        description={
          "‘새 저금통 만들기’를 눌러 시작해요. 저장한 작업이 있다면 목록의 ‘내 작업 이어 만들기’에서 계속할 수 있어요."
        }
        completeLabel="알겠어요"
        isSaving={
          isJarListTutorialSaving
        }
        error={
          isJarListTutorialOpen
            ? onboardingError
            : ""
        }
        onComplete={
          handleJarListTutorialComplete
        }
        onSkip={
          handleJarListTutorialSkip
        }
      />

      <div className="relative min-h-screen overflow-hidden">
      {/* 페이지 뒤쪽 은은한 배경 빛 */}
      {/* 저금통 카드별 테마 색과 별개로 페이지 바탕은 공통 배경을 사용한다. */}
      <MemoryJarPageBackground />

      <div className="relative mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-10">
        {/* 맨 위 제목 영역 */}
        <section ref={shelfActionsRef} className="jar-shelf-heading">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
            <div>
              <h1>내 저금통</h1>
              {!loading && !error && <p className="jar-shelf-count">총 {totalElements}개</p>}
            </div>

            {/* 새 저금통 만들기 버튼 */}
            <button
              type="button"
              onClick={
                handleCreateJarClick
              }
              className={`inline-flex min-h-11 items-center justify-center rounded-2xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900 ${
                isJarListTutorialOpen
                  ? "relative ring-4 ring-white/90"
                  : ""
              }`}
            >
              + 새 저금통 만들기
            </button>
          </div>
          <DesignDraftResumePrompt userId={userId} onResume={isJarListTutorialOpen ? handleJarListTutorialComplete : undefined} />
        </section>

        {(loading || error || totalElements > 0 || items.length > 0 || search || searchInput || shelfState !== "ALL" || favoritesOnly) && <section aria-label="보관함 검색과 필터" className="jar-shelf-controls">
          <form onSubmit={event => { event.preventDefault(); if (searchInput.trim() === search) void loadJars(0); else setSearch(searchInput.trim()); }}>
            <label htmlFor="jar-shelf-search" className="mb-2 block text-sm font-bold">내 저금통 전체에서 검색</label>
            <div className="flex gap-2"><input id="jar-shelf-search" type="search" maxLength={100} value={searchInput} onChange={event => setSearchInput(event.target.value)} placeholder="저금통 이름 검색" className="jar-shelf-search min-w-0 flex-1 rounded-xl px-3 py-3 sm:px-4" />
              <button type="submit" className="jar-shelf-control">검색</button></div>
          </form>
          <div className="jar-shelf-control-row mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <div role="group" aria-label="보관함 필터" className="flex flex-wrap gap-2">
              {[["ALL", "전체"], ["LOCKED", "잠긴"], ["OPEN", "열린"]].map(([value, label]) => <button key={value} type="button" aria-pressed={shelfState === value} onClick={() => setShelfState(value)} className="jar-shelf-control">{label}</button>)}
              <button type="button" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(value => !value)} className="jar-shelf-control">☆ 즐겨찾기</button>
              {(search || shelfState !== "ALL" || favoritesOnly) && <button type="button" onClick={() => { setSearchInput(""); setSearch(""); setShelfState("ALL"); setFavoritesOnly(false); }} className="min-h-11 px-3 text-sm text-slate-600 underline">초기화</button>}
            </div>
            <div role="group" aria-label="한 페이지에 표시할 저금통 개수" className="jar-shelf-page-size ml-auto flex flex-wrap items-center gap-2">
              <span aria-hidden="true" className="text-sm font-semibold">페이지당 보기</span>
              <div className="inline-flex gap-1">
                {PAGE_SIZES.map((size) => (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={pageSize === size}
                    onClick={() => changePageSize(size)}
                    className="jar-shelf-control"
                  >
                    {size}개
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>}

        {/* 에러가 있을 때 보여주는 카드 */}
        {error && (
          <div className="mb-6"><StatusNotice type="error" onRetry={() => loadJars(page)} busy={loading}>{error}</StatusNotice></div>
        )}

        {/* 로딩 중 화면 */}
        {loading && (
          <div className="jar-shelf-grid" data-page-size={pageSize} aria-label="저금통 목록 불러오는 중" aria-busy="true">
            {Array.from({ length: Math.min(pageSize, 3) }, (_, index) => <LoadingCard key={index} />)}
          </div>
        )}

        {/* 로딩 끝 + 목록이 비어 있을 때 */}
        {!loading && items.length === 0 && !error && (
          <div className="rounded-[32px] border border-slate-200 bg-white/90 p-10 text-center shadow-[0_15px_40px_rgba(15,23,42,0.06)]">
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-rose-100 via-orange-50 to-white text-4xl shadow-inner">
              🫙
            </div>

            <p className="mt-6 text-xl font-black text-slate-800">
              {search || shelfState !== "ALL" || favoritesOnly ? "조건에 맞는 저금통이 없어요." : "아직 참여 중인 저금통이 없어요."}
            </p>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              {search || shelfState !== "ALL" || favoritesOnly ? "검색어나 필터를 바꿔서 다시 찾아보세요." : <>첫 번째 저금통을 만들어서<br className="md:hidden" /> 추억을 하나씩 모아봐요.</>}
            </p>
          </div>
        )}

        {/* 실제 목록 카드 */}
        {!loading && items.length > 0 && (
          <div className="jar-shelf-grid" data-page-size={pageSize} aria-label="내 저금통 보관함">
            {items.map((jar) => {
              const palette = getThemePalette(jar.theme);
              const ddayText = getDdayText(jar.openAt, jar.isOpen);
              const scenery = findJarScenery(jar.scenery);

              return (
                <div key={jar.jarId} className="relative min-w-0">
                <Link
                  to={`/jars/${jar.jarId}`}
                  className={`group jar-shelf-card ${palette.card}`}
                  aria-label={`${jar.name} 상세 보기`}
                >
                  <div className="relative">
                    {/* 카드 위쪽 장식용 은은한 원 */}
                    <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-white/40 blur-2xl" />
                    <div className="pointer-events-none absolute -bottom-8 left-1/3 h-16 w-16 rounded-full bg-white/30 blur-xl" />

                    <div className="jar-shelf-layout">
                      {/* 왼쪽: 썸네일 */}
                      <div className={`jar-shelf-cover isolate ${scenery ? "" : palette.previewBody}`}>
                        {scenery && (
                          <img
                            className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover"
                            src={scenery.preview}
                            style={{ objectPosition: `${scenery.phone * 100}% 66%` }}
                            alt=""
                            loading="lazy"
                          />
                        )}
                        <JarListVisual jar={jar} />
                        <span className={`jar-shelf-status ${jar.isOpen ? "is-open" : ""}`}>{ddayText}</span>
                      </div>

                      {/* 오른쪽: 정보 */}
                      <div className="jar-shelf-copy">
                        {/* 제목 + 들어가기 표시 */}
                        <div className="jar-shelf-title-row">
                          <div className="min-w-0">
                            <h2 className="jar-shelf-title">
                              <span aria-hidden="true">{getThemeIcon(jar.theme, 21)}</span><span>{jar.name}</span>
                            </h2>

                            <p className="jar-shelf-description">
                              {jar.description || "함께 모아 둔 추억을 열어볼 저금통이에요."}
                            </p>
                          </div>

                          {/* 카드 전체 클릭이 된다는 걸 보여주는 화살표 느낌 */}
                          <span
                            className={`jar-shelf-desktop-action ${palette.outline}`}
                          >
                            상세 보기 →
                          </span>
                        </div>
                        {/* 날짜 정보 박스 */}
                        <div className="jar-shelf-date">
                          <div>
                            <p className="jar-shelf-date-label">
                              {jar.isOpen ? "오픈 날짜 (KST)" : "열리는 날"}
                            </p>
                            <p className="jar-shelf-date-value">
                              {formatDate(jar.openAt)}
                            </p>
                          </div>


                        </div>

                        {/* 하단 진행 바 대신 날짜 다음에 실제 참여 인원을 표시한다. */}
                        <div className="jar-shelf-members">
                          <span className="jar-shelf-people" aria-hidden="true">{Array.from({ length: Math.min(3, Math.max(0, jar.memberCount || 0)) }, (_, index) => <span key={index}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="8" r="3" /><path d="M5 20v-2a7 7 0 0 1 14 0v2" /></svg></span>)}</span>
                          <span>{jar.memberCount}/{jar.maxMembers}명 참여</span>
                        </div>

                        {/* 기존 맨 위 배지들은 보조 정보로 내려 화면 읽기 순서도 날짜·인원 뒤에 둔다. */}
                        <div className="jar-shelf-meta">
                          <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${palette.soft}`}>
                            {scenery?.label ?? (THEME_LABEL[jar.theme] || jar.theme)}
                          </span>
                          <span className="rounded-full bg-white/85 px-3 py-1 text-[11px] font-bold text-slate-600 shadow-sm">
                            내 역할: {ROLE_LABEL[jar.myRole] || jar.myRole}
                          </span>
                          <span className={`sr-only rounded-full px-3 py-1 text-[11px] font-bold ${palette.badge}`}>
                            {ddayText}
                          </span>
                        </div>

                        {/* 모바일에서는 아래쪽에 들어가기 문구 한 번 더 보여주기 */}
                        <div className="jar-shelf-action">
                          <span>
                            저금통 보기 <span aria-hidden="true">→</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </Link>
                <button type="button" disabled={favoriteBusy[jar.jarId]} aria-pressed={Boolean(jar.favorite)} aria-label={`${jar.name} 즐겨찾기 ${jar.favorite ? "해제" : "추가"}`}
                  onClick={() => changeFavorite(jar)} className="absolute left-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-emerald-100 bg-white/95 text-2xl text-emerald-800 shadow-sm transition hover:bg-emerald-50 disabled:opacity-50">{jar.favorite ? "★" : "☆"}</button>
                </div>
              );
            })}
          </div>
        )}

        {/* 페이지 이동 버튼 */}
        {!loading && totalPages > 1 && (
          <div className="mt-8 flex items-center justify-center gap-3">
            <button
              onClick={() => loadJars(page - 1)}
              disabled={page === 0}
              className="rounded-2xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              이전
            </button>

            <span className="rounded-2xl bg-white px-4 py-2 text-sm font-bold text-slate-600 shadow-sm">
              {page + 1} / {totalPages}
            </span>

            <button
              onClick={() => loadJars(page + 1)}
              disabled={page + 1 >= totalPages}
              className="rounded-2xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              다음
            </button>
          </div>
        )}
      </div>
    </div>
    </>
  );
}
