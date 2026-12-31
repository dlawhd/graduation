// 디자인 제작 과정에서 이동할 수 있는 단계와 조건을 판단한다.
import { storedSlot, sameSlot } from "./slotGeometry.mjs";

/** 사진 배치용 자동 선택과 사용자가 확정한 디자인 선택을 구분하는 제작 순서 규칙이다. */
export function designSelectionKey(draft) {
  if (draft?.selectedDesignType === "ORIGINAL") return "ORIGINAL";
  if (draft?.selectedDesignType === "AI" && draft.selectedGenerationId != null) return `AI:${draft.selectedGenerationId}`;
  return null;
}

/** 후보를 직접 선택한 뒤에만 디테일을 열되, 이미 입구를 저장한 Draft는 이어서 편집한다. */
export function canEditDesignDetails(draft, confirmedSelectionKey) {
  if (draft?.selectedDesignType === "BODY_ONLY") return draft.status === "ACTIVE";
  const key = designSelectionKey(draft);
  return Boolean(draft?.status === "ACTIVE" && key
    && (key === confirmedSelectionKey || storedSlot(draft)));
}

/** 기본 추천 입구를 보여준 것만으로 편집 취소 경고를 띄우지 않는다. 최초 저장은 별도로 필요하다. */
export function hasSlotEdits(slot, savedSlot, initialSlot) {
  return !sameSlot(slot, savedSlot || initialSlot);
}

export const DESIGN_STEPS = ["틀 만들기 또는 선택", "그림이나 이미지 담기", "사진 배치와 AI 꾸미기", "투입구와 배경", "이름 붙이기"];
export const BODY_ONLY_DESIGN_STEPS = ["틀 만들기 또는 선택", "투입구 설정", "이름 붙이기"];

const IMAGE_STEPS = DESIGN_STEPS.slice(1);
const COMPOSITION_STEP = 3;
const SLOT_STEP = 4;
const NAME_STEP = 5;

// 모양만 사용하는 경우 저장 단계 1, 4, 5를 화면에서 1, 2, 3으로 보여 준다.
function getBodyOnlyDisplayStep(step) {
  if (step === 1) return 1;
  if (step === NAME_STEP) return 3;
  return 2;
}

// 저장과 화면 이동은 기존 1~5번을 유지하고, 안내와 이어하기 카드만 실제 진행 순서로 표시한다.
export function designProgress(step, bodyOnly, imageOnly) {
  if (bodyOnly) {
    return {
      steps: BODY_ONLY_DESIGN_STEPS,
      displayStep: getBodyOnlyDisplayStep(step),
      targets: [1, SLOT_STEP, NAME_STEP],
    };
  }

  if (imageOnly) {
    return {
      steps: IMAGE_STEPS,
      displayStep: Math.max(1, step - 1),
      targets: [2, COMPOSITION_STEP, SLOT_STEP, NAME_STEP],
    };
  }

  return { steps: DESIGN_STEPS, displayStep: step, targets: [1, 2, COMPOSITION_STEP, SLOT_STEP, NAME_STEP] };
}

/** 서버에 저장된 배치와 이 계정이 확정한 선택을 기준으로 실제 복구할 단계를 안내한다. */
export function resumableDesignStep(draft, confirmedSelection, savedStep) {
  if (!draft) return COMPOSITION_STEP;

  const detailStep = savedStep === NAME_STEP ? NAME_STEP : SLOT_STEP;
  if (draft.selectedDesignType === "BODY_ONLY") return detailStep;

  const needsComposition = Boolean(draft.bodyStyle && !draft.photoFrame);
  if (!canEditDesignDetails(draft, confirmedSelection) || needsComposition) {
    return COMPOSITION_STEP;
  }
  return detailStep;
}

/** 한 번에 한 화면만 연다. 서버에 투입구가 없으면 오래된 5단계 기록을 무시한다. */
export function designPanel({ draft, panel, composing, ready, hasBody, resumeName }) {
  if (draft?.status === "FINALIZED" || draft?.selectedDesignType === "DEFAULT") return "name";
  if (composing) return "composition";
  if (!ready || panel === "studio") return "studio";

  const saved = storedSlot(draft);
  if (saved && (panel === "name" || (!panel && resumeName))) return "name";
  if (!hasBody && (panel === "cutout" || (!panel && !saved))) return "cutout";
  return "slot";
}
