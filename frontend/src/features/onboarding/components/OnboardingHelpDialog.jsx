// src/features/onboarding/components/OnboardingHelpDialog.jsx

import {
  useEffect,
  useMemo,
  useRef,
} from "react";
import {
  createPortal,
} from "react-dom";
import {
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  ONBOARDING_TUTORIAL_KEY,
} from "../../../api/onboardingApi";
import useOnboarding from "../hooks/useOnboarding";
import "./onboarding.css";
import { tips } from "./FieldLetter";
import bear from "../../jarDesign/thumbnails/bear.webp";
import pig from "../../jarDesign/thumbnails/pig-friend.webp";

const letter = "/images/memory-draw-letter.webp";
const art = {
  WELCOME: letter, JAR_LIST: bear, JAR_CREATE: pig, JAR_DETAIL: letter, DAILY_DRAW: "/images/ai-styles/cute-2d.webp",
  draw: "/images/jar-design-sketch.webp", scope: "/images/ai-styles/hand-drawn.webp",
  cut: "/images/ai-styles/cute-2d.webp", slot: bear, note: letter, invite: letter, chat: pig, turn: bear,
};
import {
  ONBOARDING_REPLAY_STATE_KEY,
} from "../constants/onboardingReplay";

/*
 * ONBOARDING_HELP_OPTIONS 역할
 *
 * 내정보의 "Memory Jar 이용 방법"에서
 * 사용자가 다시 선택할 수 있는 안내 목록이다.
 *
 * 영어 코드는 서버 및 프론트 내부 구분값이고,
 * 실제 화면에는 모두 한국어 문구를 표시한다.
 */
const ONBOARDING_HELP_OPTIONS =
  Object.freeze([
    {
      tutorialKey:
        ONBOARDING_TUTORIAL_KEY.WELCOME,

      title:
        "Memory Jar 전체 소개",

      description:
        "저금통을 만들고 추억을 담은 뒤 다시 만나는 전체 흐름을 확인해요.",

    },
    {
      tutorialKey:
        ONBOARDING_TUTORIAL_KEY.JAR_LIST,

      title:
        "저금통 목록 화면 안내",

      description:
        "내 저금통 목록과 새 저금통 만들기 버튼의 위치를 확인해요.",

    },
    {
      tutorialKey:
        ONBOARDING_TUTORIAL_KEY.JAR_CREATE,

      title:
        "새 저금통 만들기 안내",

      description:
        "직접 만들거나 이미지를 사용해요. 준비된 모양에서 동물과 클래식도 고를 수 있어요.",

    },
    {
      tutorialKey:
        ONBOARDING_TUTORIAL_KEY.JAR_DETAIL,

      title:
        "저금통에 첫 쪽지 담기 안내",

      description:
        "저금통에서 새 쪽지를 쓰고 추억을 담는 방법을 확인해요.",

    },
    {
      tutorialKey:
        ONBOARDING_TUTORIAL_KEY.DAILY_DRAW,

      title:
        "오늘의 추억 한 장 안내",

      description:
        "저금통이 열린 뒤 오늘의 추억 한 장을 받아보는 기능과 버튼 위치를 확인해요.",

    },
  ]);

/*
 * OnboardingHelpDialog 역할
 *
 * 내정보의 "Memory Jar 이용 방법" 버튼을 눌렀을 때
 * 어떤 안내를 다시 볼지 선택하게 해주는 공통 창이다.
 *
 * 주요 기능:
 *
 * 1. 화면 문구는 모두 한국어로 표시한다.
 * 2. 선택한 안내가 있는 실제 페이지로 이동한다.
 * 3. force 옵션으로 완료·건너뛰기 여부와 관계없이 다시 연다.
 * 4. 기존 DB 완료 기록은 삭제하지 않는다.
 */
export default function OnboardingHelpDialog({
  isOpen,
  jars = [],
  onClose,
}) {
  const closeButtonRef = useRef(null);
  const dialogRef = useRef(null);
  const location =
    useLocation();

  const navigate =
    useNavigate();

  const {
    openTutorial,
  } = useOnboarding();

  /*
   * 현재 주소가 실제 저금통 상세 주소인지 확인한다.
   *
   * 일치:
   * /jars/76
   *
   * 불일치:
   * /jars
   * /jars/new
   */
  const currentJarId =
    useMemo(() => {
      const matched =
        location.pathname.match(
          /^\/jars\/(\d+)$/
        );

      return matched?.[1] ?? null;
    }, [location.pathname]);

  /*
   * 상세 화면 안내를 다시 볼 때 사용할 저금통 번호
   *
   * 1. 현재 상세 화면에 있다면 현재 저금통
   * 2. 다른 화면이라면 내 저금통 미리보기의 첫 번째 저금통
   */
  const detailTutorialJarId =
    currentJarId ??
    jars.find(
      (jar) => jar?.jarId
    )?.jarId ??
    null;

  /*
   * 선택창이 열려 있는 동안
   * 뒤쪽 페이지가 스크롤되지 않게 한다.
   */
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const focused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    closeButtonRef.current?.focus({ preventScroll: true });

    document.body.style.overflow =
      "hidden";

    return () => {
      document.body.style.overflow =
        previousOverflow;
      if (focused?.isConnected) focused.focus({ preventScroll: true });
    };
  }, [isOpen]);

  /*
   * Escape 키로 이용 방법 선택창만 닫는다.
   *
   * JAR_DETAIL 완료 안내창과 달리
   * 이 창은 단순 선택창이므로 Escape 닫기를 허용한다.
   */
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === "Tab") {
        const buttons = Array.from(dialogRef.current?.querySelectorAll("button:not([disabled]), summary") ?? []);
        const index = buttons.indexOf(document.activeElement);
        if (index < 0 || (event.shiftKey ? index === 0 : index === buttons.length - 1)) {
          event.preventDefault();
          buttons[event.shiftKey ? buttons.length - 1 : 0]?.focus();
        }
        return;
      }
      if (event.key !== "Escape") return;

      event.preventDefault();
      onClose?.();
    }

    window.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [
    isOpen,
    onClose,
  ]);

  /*
   * 안내 종류별로 이동할 페이지를 결정한다.
   */
  function getTutorialTargetPath(
    tutorialKey
  ) {
    if (
      tutorialKey ===
      ONBOARDING_TUTORIAL_KEY.WELCOME
    ) {
      return "/jars";
    }

    if (
      tutorialKey ===
      ONBOARDING_TUTORIAL_KEY.JAR_LIST
    ) {
      return "/jars";
    }

    if (
      tutorialKey ===
      ONBOARDING_TUTORIAL_KEY.JAR_CREATE
    ) {
      return "/jars/new";
    }

    /*
     * JAR_DETAIL과 DAILY_DRAW는
     * 모두 실제 저금통 상세 화면 안에서 실행한다.
     */
    if (
      tutorialKey ===
        ONBOARDING_TUTORIAL_KEY.JAR_DETAIL ||
      tutorialKey ===
        ONBOARDING_TUTORIAL_KEY.DAILY_DRAW
    ) {
      return detailTutorialJarId
        ? `/jars/${detailTutorialJarId}`
        : null;
    }

    return null;
  }

  /*
   * 사용자가 다시 볼 안내를 선택했을 때 실행한다.
   *
   * 같은 페이지의 안내:
   * → 바로 force로 연다.
   *
   * 다른 페이지의 안내:
   * → 먼저 목적지로 이동한다.
   * → navigation state에 다시 볼 안내 종류를 전달한다.
   * → 목적지 페이지가 준비된 뒤 직접 안내를 연다.
   */
  function handleSelectTutorial(
    tutorialKey
  ) {
    const targetPath =
      getTutorialTargetPath(
        tutorialKey
      );

    /*
     * 저금통 상세 안내인데 참여 중인 저금통이 없다면
     * 이동할 상세 주소가 없으므로 실행하지 않는다.
     */
    if (!targetPath) {
      return;
    }

    /*
     * 이용 방법 선택창을 먼저 닫는다.
     */
    onClose?.();

    /*
     * 이미 안내 대상 페이지에 있는 경우에는
     * 페이지 이동이 필요 없으므로 즉시 다시 연다.
     *
     * force: true는 기존 COMPLETED 또는 SKIPPED 상태와 관계없이
     * 사용자가 직접 요청한 이번 한 번만 다시 보여준다는 뜻이다.
     */
    if (
      location.pathname === targetPath &&
      (tutorialKey !== ONBOARDING_TUTORIAL_KEY.JAR_CREATE || !location.search)
    ) {
      openTutorial(
        tutorialKey,
        {
          force: true,
        }
      );

      return;
    }

    /*
     * 다른 페이지에 있는 경우에는
     * 튜토리얼을 지금 열지 않고 목적지로 먼저 이동한다.
     *
     * 목적지 페이지는 navigation state에 담긴 tutorialKey를 확인하고
     * 자신의 버튼과 입력 영역이 모두 준비된 뒤 안내를 연다.
     */
    navigate(
      targetPath,
      {
        state: {
          [ONBOARDING_REPLAY_STATE_KEY]:
            tutorialKey,
        },
      }
    );
  }

  if (
    typeof document === "undefined" ||
    !isOpen
  ) {
    return null;
  }

  const sections = [
    { title: "시작하기", options: ONBOARDING_HELP_OPTIONS.slice(0, 3) },
    { title: "저금통 사용하기", options: ONBOARDING_HELP_OPTIONS.slice(3) },
  ];

  return createPortal(
    <div className="guide-veil fixed inset-0 z-[520] flex items-end justify-center sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="onboarding-help-title"
        className="guide-paper max-h-[94dvh] w-full max-w-[620px] overflow-y-auto overscroll-contain rounded-t-[24px] px-5 pb-5 pt-4 sm:rounded-[24px] sm:p-7">
        <header className="guide-help-header flex items-start justify-between gap-4">
          <div>
            <h2 id="onboarding-help-title" className="break-keep text-2xl font-black tracking-tight">
              어떤 이용 방법을 다시 볼까요?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#40584d]">
              화면 안내를 다시 시작하거나 아래에서 도구별 편지를 펼쳐 보세요.
            </p>
          </div>
          <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="이용 방법 선택창 닫기"
            className="guide-secondary min-w-11">×</button>
        </header>

        {sections.map(({ title, options }) => (
          <section key={title} className="mt-5" aria-label={title}>
            <h3 className="guide-help-group mb-2">{title}</h3>
            <div className="grid gap-2">
              {options.map((option) => {
                const needsJar = option.tutorialKey === ONBOARDING_TUTORIAL_KEY.JAR_DETAIL ||
                  option.tutorialKey === ONBOARDING_TUTORIAL_KEY.DAILY_DRAW;
                const disabled = needsJar && !detailTutorialJarId;
                return (
                  <button key={option.tutorialKey} type="button" disabled={disabled}
                    onClick={() => handleSelectTutorial(option.tutorialKey)}
                    className="guide-help-option">
                    <img src={art[option.tutorialKey]} alt="" width="60" height="54" />
                    <span className="min-w-0">
                      <strong className="block break-keep text-sm font-extrabold">{option.title}</strong>
                      <span className="mt-1 block break-keep text-xs leading-relaxed text-[#40584d]">
                        {disabled ? "참여 중인 저금통이 생기면 볼 수 있어요." : option.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        <section className="mt-5" aria-label="도구별 편지">
          <h3 className="guide-help-group mb-2">도구별 편지</h3>
          <div className="letter-library">
            {Object.entries(tips).map(([id, [title, description]]) => (
              <details key={id}>
                <summary><img src={art[id]} alt="" width="44" height="40" />{title}</summary>
                <p>{description}</p>
              </details>
            ))}
          </div>
        </section>
      </section>
    </div>,
    document.body
  );
}
