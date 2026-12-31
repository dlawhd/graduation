// 제작 화면의 전환 기준과 안내 문구, 레이아웃 우선순위를 정의한다.
export function getDesignStepKey({ draftId, reviewing, imageStep }) {
  if (draftId) return `draft:${draftId}`;
  if (reviewing) return "review";
  return imageStep ? "image" : "body";
}

// 서버 초안이 있으면 사진 입력 단계보다 초안의 모양 선택을 우선한다.
export function getDesignIntro({ draftId, bodyOnlyDraft, imageStep, imageOnly }) {
  if (draftId && bodyOnlyDraft) return ["이 모양 그대로 마무리해요", "저금통에 어울리는 투입구를 정하고 이름과 열리는 날짜를 골라요."];
  if (draftId) return ["우리의 그림에 분위기를 더해요", "원본을 그대로 쓰거나, 마음에 드는 AI 스타일을 골라보세요."];
  if (imageStep && imageOnly) return ["사진이나 그림을 담아볼까요?", "사진 한 장을 고르거나 직접 그린 그림을 저금통의 모습으로 사용해요."];
  if (imageStep) return ["사진이나 그림을 담아볼까요?", "직접 그리거나 사진을 골라 저금통을 채워요."];
  return ["우리만의 저금통 틀 만들기", "기본 틀을 고르거나 테두리를 직접 그려보세요."];
}

export function getPageClass({ reviewing, catalogSelection, aiPage }) {
  if (reviewing) return "scope-page relative";
  if (catalogSelection) return "relative px-4 pt-2 pb-3 sm:px-6";
  if (aiPage) return "relative px-2 py-2 sm:px-6";
  return "relative px-4 py-2 sm:px-6 sm:py-7";
}

export function getMainClass({ studioPage, choosingMode, catalogSelection }) {
  if (studioPage) return "mx-auto max-w-[1440px]";
  if (choosingMode) return "mx-auto max-w-5xl pt-2";
  if (catalogSelection) return "mx-auto max-w-[1344px]";
  return "mx-auto max-w-6xl";
}
