// 디자인 작업 단계 이동 동작을 확인한다.
import test from "node:test";
import assert from "node:assert/strict";
import { designProgress, designPanel, designSelectionKey, canEditDesignDetails, hasSlotEdits, resumableDesignStep } from "./designWorkflow.mjs";
import { normalizeSlot, sameSlot } from "./slotGeometry.mjs";

const original = { status: "ACTIVE", selectedDesignType: "ORIGINAL", selectedGenerationId: null };
const ai = { ...original, selectedDesignType: "AI", selectedGenerationId: 12 };
const initialSlot = normalizeSlot({ centerX: .5, centerY: .25, sizeRatio: .4 });

test("배치용 자동 원본 선택은 입구/배경/최종화 단계를 열지 않는다", () => {
  assert.equal(canEditDesignDetails(original, null), false);
  assert.equal(canEditDesignDetails(null, null), false);
  assert.equal(canEditDesignDetails({ status: "ACTIVE" }, null), false);
});

test("원본 또는 AI 후보를 직접 확정하면 해당 선택의 디테일만 열린다", () => {
  assert.equal(canEditDesignDetails(original, designSelectionKey(original)), true);
  assert.equal(canEditDesignDetails(ai, designSelectionKey(ai)), true);
  assert.equal(canEditDesignDetails(ai, "ORIGINAL"), false);
  assert.equal(canEditDesignDetails({ ...ai, selectedGenerationId: 13 }, "AI:12"), false);
});

test("저장된 입구가 있는 이전 Draft는 새로고침 후에도 편집을 이어간다", () => {
  assert.equal(canEditDesignDetails({ ...ai, slotCenterX: .5, slotCenterY: .3, slotSizeRatio: 0 }, null), true);
  assert.equal(canEditDesignDetails({ ...ai, slotCenterX: null, slotCenterY: null, slotSizeRatio: null }, null), false);
});

test("기본/완료/만료 Draft는 디테일 편집으로 진입하지 않는다", () => {
  for (const status of ["FINALIZED", "EXPIRED"]) assert.equal(canEditDesignDetails({ ...original, status }, "ORIGINAL"), false);
  assert.equal(canEditDesignDetails({ ...original, selectedDesignType: "DEFAULT" }, "ORIGINAL"), false);
});

test("AI 후보 추가만으로 편집 단계나 현재 선택은 바뀌지 않는다", () => {
  const generated = { ...original, generations: [{ generationId: 12, status: "SUCCEEDED" }] };
  assert.equal(canEditDesignDetails(generated, null), false);
  assert.equal(canEditDesignDetails(generated, "ORIGINAL"), true);
  assert.equal(designSelectionKey(generated), "ORIGINAL");
});

test("최초 기본 입구는 실제 수정이 아니지만 여전히 저장이 필요하다", () => {
  assert.equal(hasSlotEdits(initialSlot, null, initialSlot), false);
  assert.equal(sameSlot(initialSlot, null), false);
});

test("위치/크기/모양 변경은 경고 대상이며 초기 상태로 돌리면 경고를 없앤다", () => {
  for (const changes of [{ centerX: .6 }, { centerY: .4 }, { sizeRatio: .2 }, { slotStyle: "WOOD" }]) {
    assert.equal(hasSlotEdits({ ...initialSlot, ...changes }, null, initialSlot), true);
  }
  assert.equal(hasSlotEdits({ ...initialSlot }, null, initialSlot), false);
});

test("저장 이후에는 마지막 저장값을 기준으로 실제 변경을 판단한다", () => {
  const saved = { ...initialSlot, centerX: .7 };
  assert.equal(hasSlotEdits(saved, saved, initialSlot), false);
  assert.equal(hasSlotEdits(initialSlot, saved, initialSlot), true);
});


test("초안 카드 단계는 실제 편집 화면과 같은 선택·배치 상태를 따른다", () => {
  assert.equal(resumableDesignStep(null, null, 5), 3);
  assert.equal(resumableDesignStep(original, null, 5), 3);
  assert.equal(resumableDesignStep({ ...original, bodyStyle: "CAT" }, "ORIGINAL", 5), 3);
  const placed = { ...original, bodyStyle: "CAT", photoFrame: { x: 0, y: 0, width: 1, height: 1 } };
  assert.equal(resumableDesignStep(placed, "ORIGINAL", null), 4);
  assert.equal(resumableDesignStep(placed, "ORIGINAL", 5), 5);
  assert.equal(resumableDesignStep({ ...placed, selectedDesignType: "AI", selectedGenerationId: 13 }, "AI:12", 5), 3);
  assert.equal(resumableDesignStep({ ...placed, slotCenterX: .5, slotCenterY: .3, slotSizeRatio: 0 }, null, 5), 5);
});

test("배치, 배경 정리, 투입구, 이름 중 현재 필요한 화면만 결정한다", () => {
  const state = { draft: original, ready: true, resumeName: true };
  assert.equal(designPanel({ ...state, composing: true }), "composition");
  assert.equal(designPanel({ ...state, ready: false }), "studio");
  assert.equal(designPanel(state), "cutout");
  assert.equal(designPanel({ ...state, hasBody: true }), "slot");
  assert.equal(designPanel({ ...state, panel: "slot" }), "slot");
  assert.equal(designPanel({ ...state, panel: "name" }), "slot");
});

test("저장된 투입구가 있으면 5단계를 복원하고 명시적으로 돌아간 화면을 우선한다", () => {
  const draft = { ...ai, slotCenterX: .5, slotCenterY: .3, slotSizeRatio: 0 };
  const state = { draft, ready: true, resumeName: true };
  assert.equal(designPanel(state), "name");
  assert.equal(designPanel({ ...state, resumeName: false }), "slot");
  for (const panel of ["studio", "cutout", "slot"]) {
    assert.equal(designPanel({ ...state, panel }), panel);
  }
  assert.equal(designPanel({ draft: { status: "FINALIZED" } }), "name");
});

test("이미지 전용 화면의 1~4단계는 저장된 2~5단계로 돌아간다", () => {
  for (const step of [2, 3, 4, 5]) {
    const { displayStep, steps, targets } = designProgress(step, false, true);
    assert.equal(displayStep, step - 1);
    assert.equal(steps.length, 4);
    assert.equal(targets[displayStep - 1], step);
  }
  assert.deepEqual(designProgress(1, true, false).targets, [1, 4, 5]);
  assert.deepEqual(designProgress(2, false, false).targets, [1, 2, 3, 4, 5]);
});

test("제작 방식별 저장 단계와 표시 번호가 일치하고 모양 전용을 우선한다", () => {
  for (const [bodyOnly, imageOnly, expected] of [
    [false, false, [1, 2, 3, 4, 5]],
    [false, true, [1, 1, 2, 3, 4]],
    [true, false, [1, 2, 2, 2, 3]],
    [true, true, [1, 2, 2, 2, 3]],
  ]) {
    const displayed = expected.map((_, index) => designProgress(index + 1, bodyOnly, imageOnly).displayStep);
    assert.deepEqual(displayed, expected);
  }
});
