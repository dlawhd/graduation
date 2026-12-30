// 직접 그리기와 준비된 모양, 사진으로 만들기 중 시작 방식을 고르게 한다.
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import MemoryJarPageBackground from "../../../components/layout/MemoryJarPageBackground";
import { ONBOARDING_STATUS, ONBOARDING_TUTORIAL_KEY } from "../../../api/onboardingApi";
import useOnboarding from "../../onboarding/hooks/useOnboarding";
import useOnboardingReplay from "../../onboarding/hooks/useOnboardingReplay";
import TutorialSpotlight from "../../onboarding/components/TutorialSpotlight";
import DesignDraftShelf from "./DesignDraftShelf";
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
    summary: "동물이나 클래식 저금통을 골라요.",
  },
  {
    id: "image",
    to: "/jars/design/new?mode=image-only&step=image",
    title: "이미지만 사용하기",
    summary: "틀 없이 사진이나 그림을 써요.",
  },
];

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

  // 선택한 제작 방식의 다음 단계로 넘어간다.
  function handleContinue(event) {
    if (showGuide && !event.defaultPrevented && event.button === 0 &&
        !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      void saveGuide(ONBOARDING_STATUS.COMPLETED);
    }
  }

  return (
    <main className="creation-choice-page relative" data-guided={showGuide || undefined}>
      <MemoryJarPageBackground />
      <div className="creation-choice-inner relative">
        <DesignDraftShelf key={userId} userId={userId} />
        <header className="creation-choice-heading">
          <h1>어떤 저금통을 만들어볼까요?</h1>
        </header>


        <TutorialSpotlight
          isOpen={showGuide}
          targetRef={choicesRef}
          preferredPlacement="bottom"
          eyebrow="새 저금통 만들기 안내"
          title="만들기 방식을 골라보세요"
          description="직접 그리거나 준비된 동물과 클래식을 골라요. 사진 자체를 저금통으로 쓰려면 ‘이미지만 사용하기’를 눌러요."
          isSaving={savingTutorialKey !== null}
          error={guideError}
          completeLabel="확인"
          onComplete={() => void saveGuide(ONBOARDING_STATUS.COMPLETED)}
          onSkip={() => void saveGuide(ONBOARDING_STATUS.SKIPPED)}
        />

        <div ref={choicesRef} className="creation-choice-grid" role="group" aria-label="저금통 만들기 방식">
          {OPTIONS.map(({ id, to, title, summary }) => (
            <Link key={id} to={to} className="creation-option" data-method={id} onClick={handleContinue}
              onPointerDown={event => {
                // 터치 브라우저에서 :active가 늦게 적용돼도 누르는 순간 색을 표시한다.
                if (event.pointerType === "touch") event.currentTarget.dataset.touch = "";
              }}
              onPointerUp={event => delete event.currentTarget.dataset.touch}
              onPointerCancel={event => delete event.currentTarget.dataset.touch}>
              <span className="creation-art" aria-hidden="true" />
              <strong>{title}</strong>
              <span className="sr-only">{summary}</span>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
