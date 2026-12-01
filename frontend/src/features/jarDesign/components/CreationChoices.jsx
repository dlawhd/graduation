import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import MemoryJarPageBackground from "../../../components/layout/MemoryJarPageBackground";
import { ONBOARDING_STATUS, ONBOARDING_TUTORIAL_KEY } from "../../../api/onboardingApi";
import useOnboarding from "../../onboarding/hooks/useOnboarding";
import useOnboardingReplay from "../../onboarding/hooks/useOnboardingReplay";
import TutorialSpotlight from "../../onboarding/components/TutorialSpotlight";
import DesignDraftShelf from "./DesignDraftShelf";
import JarDesignImage from "./JarDesignImage";
import DefaultJarArtwork, { SPRING_PREVIEW_PRESET, SpringJarAccents } from "./DefaultJarArtwork";
import "../jarCreation.css";

const OPTIONS = [
  {
    id: "custom",
    to: "/jars/design/new",
    title: "직접 만들기",
    summary: "모양부터 내 손으로 그려요.",
  },
  {
    id: "catalog",
    to: "/jars/design/new?catalog=1",
    title: "준비된 모양 고르기",
    summary: "준비된 저금통에 내 이미지를 담아요.",
  },
  {
    id: "image",
    to: "/jars/design/new?mode=image-only&step=image",
    title: "이미지만 사용하기",
    summary: "틀 없이 사진이나 그림을 써요.",
  },
  {
    id: "ready",
    to: "/jars/new?mode=default",
    title: "기본 테마 고르기",
    summary: "완성된 테마로 바로 시작해요.",
  },
];

const FLOWER_WATERCOLOR = "/images/ai-styles/watercolor.webp";

/** 각 카드에서 제작 과정이나 선택할 결과의 예시를 보여준다. */
function CreationOptionArtwork({ id }) {
  switch (id) {
    case "custom":
      return <img src="/images/jar-design-sketch.webp" alt="" width={512} height={512} className="creation-art-sketch" />;
    case "catalog":
      return <JarDesignImage bodyStyle="FROG" showDefaultSlot alt="" />;
    case "image":
      return (
        <div className="creation-art-photo">
          <img src={FLOWER_WATERCOLOR} alt="" width={144} height={144} />
        </div>
      );
    default:
      // 기본 테마는 사진 창이나 커스텀 본체를 제공하는 것처럼 보이지 않도록 기존 테마 아이콘을 쓴다.
      return (
        <div className="creation-theme-artwork">
          <DefaultJarArtwork preset={SPRING_PREVIEW_PRESET}>
            <SpringJarAccents />
          </DefaultJarArtwork>
        </div>
      );
  }
}

/** 네 제작 방식의 예시와 각 제작 화면으로 가는 링크를 한곳에서 보여준다. */
export default function CreationChoices({ userId }) {
  const [guideError, setGuideError] = useState("");
  const choicesRef = useRef(null);
  const { activeTutorialKey, savingTutorialKey, shouldShowTutorial, finishTutorial } = useOnboarding();
  const tutorialKey = ONBOARDING_TUTORIAL_KEY.JAR_CREATE;
  useOnboardingReplay(tutorialKey);

  const showGuide = activeTutorialKey === tutorialKey ||
    (!activeTutorialKey && (shouldShowTutorial(tutorialKey) || Boolean(guideError)));

  // 제작 화면 이동은 안내 상태 저장을 기다리지 않는다.
  async function saveGuide(status) {
    setGuideError("");
    try {
      await finishTutorial(tutorialKey, status);
    } catch {
      setGuideError("안내 상태를 저장하지 못했어요. 다시 시도해 주세요.");
    }
  }

  function handleContinue(event) {
    if (showGuide && !event.defaultPrevented && event.button === 0 &&
        !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      void saveGuide(ONBOARDING_STATUS.COMPLETED);
    }
  }

  return (
    <main className="creation-choice-page relative">
      <MemoryJarPageBackground />
      <div className="creation-choice-inner relative">
        <header className="creation-choice-heading">
          <h1>어떤 저금통을 만들어볼까요?</h1>
        </header>

        <DesignDraftShelf key={userId} userId={userId} />

        <TutorialSpotlight
          isOpen={showGuide}
          targetRef={choicesRef}
          preferredPlacement="bottom"
          eyebrow="새 저금통 만들기 안내"
          title="만들기 방식을 골라보세요"
          description="네 가지 완성 예시를 살펴보고 마음에 드는 카드를 누르세요. 해당 방식으로 바로 만들 수 있어요."
          isSaving={savingTutorialKey !== null}
          error={guideError}
          completeLabel="확인"
          onComplete={() => void saveGuide(ONBOARDING_STATUS.COMPLETED)}
          onSkip={() => void saveGuide(ONBOARDING_STATUS.SKIPPED)}
        />

        <div ref={choicesRef} className="creation-choice-grid" role="group" aria-label="저금통 만들기 방식">
          {OPTIONS.map(({ id, to, title, summary }) => (
            <Link key={id} to={to} className="creation-option" data-method={id} onClick={handleContinue}>
              <div className="creation-option-thumb" aria-hidden="true">
                <div className="creation-option-art"><CreationOptionArtwork id={id} /></div>
              </div>
              <span className="creation-option-text">
                <strong>{title}</strong>
                <span>{summary}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
