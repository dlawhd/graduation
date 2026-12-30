// 저금통을 만드는 현재 단계와 남은 과정을 표시한다.
import { useId, useState } from "react";
import "../jarCreation.css";

import { BODY_ONLY_DESIGN_STEPS, DESIGN_STEPS } from "../designWorkflow.mjs";

/** 색뿐 아니라 체크·현재 표시·테두리로 완료/현재/예정 단계를 구분하는 제작 안내다. */
export default function DesignProgress({ activeStep = 1, bodyOnly = false, onStepSelect, busy = false }) {
  const [expanded, setExpanded] = useState(false);
  const stepsId = useId();
  const steps = bodyOnly ? BODY_ONLY_DESIGN_STEPS : DESIGN_STEPS;
  const currentStep = bodyOnly && activeStep !== 1 ? (activeStep === 5 ? 3 : 2) : activeStep;
  return <nav className="design-progress" data-body-only={bodyOnly || undefined} aria-label="디자인 제작 순서">
    <div className="design-progress-heading">
      <span>저금통 완성까지</span>
      <span className="design-progress-current">
        {steps[currentStep - 1]} <small className="design-progress-total">{currentStep}/{steps.length}단계</small>
      </span>
    </div>
    <button type="button" className="design-progress-toggle" aria-expanded={expanded} aria-controls={stepsId} onClick={() => setExpanded(!expanded)}>{expanded ? "전체 단계 접기" : "전체 단계 보기"}<span aria-hidden="true">{expanded ? "−" : "+"}</span></button>
    <ol id={stepsId} className={expanded ? "is-expanded" : ""}>{steps.map((label, index) => {
      const step = index + 1;
      const status = step < currentStep ? "complete" : step === currentStep ? "current" : "upcoming";
      const targetStep = bodyOnly && step === 2 ? 4 : step;
      const content = <>
        <span className="design-progress-number" aria-hidden="true">{status === "complete" ? "✓" : step}</span>
        <span className="design-progress-label">{label}<span className="design-progress-state">{status === "complete" ? "완료" : status === "current" ? "현재 단계" : "예정"}</span></span>
      </>;
      return <li key={label} data-status={status} aria-current={status === "current" ? "step" : undefined}>
        {status === "complete" && onStepSelect ? (
          <button type="button" className="design-progress-step" disabled={busy}
            onClick={() => onStepSelect(targetStep)}>{content}</button>
        ) : content}
      </li>;
    })}</ol>
  </nav>;
}
