// 안내 중인 요소를 강조하고 가려지지 않는 위치에 설명을 띄운다.
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./onboarding.css";

const GAP = 18;
const MARGIN = 14;
const CARD_WIDTH = 378;
const TAB_STOPS = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

// 안내창 좌표가 표시 범위를 넘지 않게 한다.
function clamp(value, min, max) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/** 대상의 실제 위치와 카드 높이로 옆 배치 또는 하단 배치를 결정한다. */
function getLayout(target, card, preferredPlacement) {
  const rect = target.getBoundingClientRect();
  if (!target.isConnected || rect.width === 0 || rect.height === 0) return null;

  const width = document.documentElement.clientWidth;
  const height = window.innerHeight;
  const left = clamp(rect.left - 6, 2, width - 2);
  const right = clamp(rect.right + 6, left, width - 2);
  const side = (preferredPlacement === "left" || (preferredPlacement === "auto" && left > width - right))
    ? ["left", "right"] : ["right", "left"];
  const room = { left: left - MARGIN - GAP, right: width - right - MARGIN - GAP };
  const placement = width >= 700 ? side.find((position) => room[position] >= 295) ?? "bottom" : "bottom";
  const cardWidth = placement === "bottom" ? Math.min(560, width) : Math.min(CARD_WIDTH, room[placement]);
  const bottomOffset = width < 700 ? 0 : MARGIN;
  const sheetTop = height - (card?.offsetHeight || 244) - bottomOffset;
  const top = clamp(rect.top - 6, 2, height - 2);
  const bottom = clamp(rect.bottom + 6, top, placement === "bottom" ? sheetTop - 7 : height - 2);
  const cardTop = clamp(top + 40, MARGIN, height - (card?.offsetHeight || 244) - MARGIN);

  return {
    target,
    hole: { left, top, right, bottom },
    placement,
    card: placement === "bottom"
      ? { bottom: bottomOffset, width: cardWidth, left: (width - cardWidth) / 2 }
      : { top: cardTop, width: cardWidth, left: placement === "right" ? right + GAP : left - GAP - cardWidth },
    sheetTop,
    pointerTop: clamp((top + bottom) / 2 - cardTop - 8, 19, (card?.offsetHeight || 244) - 32),
  };
}

/** 밝게 드러낸 실제 입력과 버튼을 그대로 사용할 수 있는 단계별 안내다. */
export default function TutorialSpotlight({
  isOpen, targetRef, zIndexBase = 410, preferredPlacement = "auto",
  eyebrow = "Memory Jar 이용 방법", title, description,
  step, totalSteps, previousLabel = "이전", completeLabel = "알겠어요", skipLabel = "건너뛰기",
  showPrevious = false, showComplete = true, isSaving = false, error = "",
  onPrevious, onComplete, onSkip, animateTargetChange = false,
}) {
  const [layout, setLayout] = useState(null);
  const dialogRef = useRef(null);
  const outlineRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  // 표시 영역의 크기가 바뀌면 화면 배치를 다시 맞춘다.
  useEffect(() => {
    if (!isOpen || !targetRef?.current) {
      setLayout(null);
      return;
    }
    const target = targetRef.current;
    let frame = 0;
    let moving = false;
    let motionFrame;
    let cardAnimation;
    let restoreSpacing;
    let observedCard;
    // 안내 대상과 설명이 함께 보이도록 공간을 확보한다.
    function makeRoom(targetRect, sheetTop) {
      // 페이지 끝이나 초대 모달의 마지막 버튼도 하단 카드 위로 스크롤할 수 있어야 한다.
      if (restoreSpacing || targetRect.bottom <= sheetTop - 16) return;
      let scroller = target.parentElement;
      while (scroller && scroller !== document.body &&
          !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) {
        scroller = scroller.parentElement;
      }
      scroller ??= document.body;
      const previousPadding = scroller.style.paddingBottom;
      const padding = Number.parseFloat(getComputedStyle(scroller).paddingBottom) || 0;
      scroller.style.paddingBottom = `${padding + window.innerHeight - sheetTop + 24}px`;
      restoreSpacing = () => { scroller.style.paddingBottom = previousPadding; };
    }
    // 대상 위치에 맞춰 강조 영역과 설명 위치를 계산한다.
    function update(reveal = false, from, fraction = 1) {
      const card = dialogRef.current;
      if (card && observedCard !== card) {
        observer?.observe(card);
        observedCard = card;
      }
      let next = getLayout(target, card, preferredPlacement);
      // 초안 목록 로딩이나 회전으로 선택지가 고정 헤더 아래로 밀린 경우에만 위치를 복구한다.
      const topInset = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
      if (reveal && topInset && next?.placement === "bottom" && target.getBoundingClientRect().top < topInset) {
        target.scrollIntoView({ block:"start", inline:"nearest", behavior:"instant" });
        next = getLayout(target, card, preferredPlacement);
      }
      const rect = target.getBoundingClientRect();
      if (reveal && next?.placement === "bottom" && rect.bottom > next.sheetTop - 16) {
        // 하단 카드가 실제 버튼을 덮지 않도록 스크롤 영역 안에서 먼저 대상을 올린다.
        const previous = target.style.scrollMarginBottom;
        target.style.scrollMarginBottom = `${window.innerHeight - next.sheetTop + 20}px`;
        target.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        if (target.getBoundingClientRect().bottom > next.sheetTop - 16) {
          makeRoom(target.getBoundingClientRect(), next.sheetTop);
          target.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        }
        target.style.scrollMarginBottom = previous;
        next = getLayout(target, card, preferredPlacement);
      }
      // 배경의 구멍과 강조선을 같은 좌표로 움직여 둘 사이에 틈이 생기지 않게 한다.
      if (next && from && fraction < 1) {
        for (const edge of ["left", "right", "top", "bottom"]) {
          next.hole[edge] = from[edge] + (next.hole[edge] - from[edge]) * fraction;
        }
      }
      setLayout(next);
    }
    // 중복 위치 계산을 다음 프레임으로 모은다.
    function schedule(reveal = false) {
      if (moving) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => update(reveal));
    }
    const onScroll = () => schedule();
    const onResize = () => schedule(true);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(onResize);
    // 초대 폼에서 복사 버튼으로 넘어갈 때만 모달 안에서 이동한다.
    // 기존 위치 계산을 먼저 실행해 모바일 하단 안내에 가려지지 않는 최종 스크롤을 구한다.
    const scroller = animateTargetChange && dialogRef.current &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? target.closest(".jar-menu-modal-scroll") : null;
    const start = scroller?.scrollTop;
    const from = scroller && outlineRef.current?.getBoundingClientRect();
    target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    update(true);
    if (scroller) {
      const end = scroller.scrollTop;
      const began = performance.now();
      const duration = 280;
      cardAnimation = dialogRef.current.animate?.(
        [{ opacity: .8, transform: "translateY(6px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration, easing: "ease-out" }
      );
      // 스크롤 중에는 현재 버튼 좌표를 매 프레임 읽고, 마지막에 새 카드 높이로 다시 맞춘다.
      function move(now) {
        const progress = clamp((now - began) / duration, 0, 1);
        moving = progress < 1;
        const fraction = 1 - (1 - progress) ** 3;
        scroller.scrollTop = start + (end - start) * fraction;
        update(!moving, from, fraction);
        if (moving) motionFrame = requestAnimationFrame(move);
      }
      move(began);
    }
    schedule(true);
    // 초안 목록처럼 대상 앞 콘텐츠만 변해도 강조 영역의 좌표를 다시 읽는다.
    [target, target.parentElement, target.parentElement?.parentElement].forEach((element) => {
      if (element) observer?.observe(element);
    });
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(motionFrame);
      cardAnimation?.cancel();
      observer?.disconnect();
      restoreSpacing?.();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [isOpen, targetRef, preferredPlacement, animateTargetChange]);

  // 새 대상의 ref는 React가 DOM을 갱신한 뒤 연결된다. 그 사이 기존 배경과 포커스 잠금을 유지한다.
  const visible = Boolean(isOpen && layout && (animateTargetChange ||
    (layout.target.isConnected && layout.target === targetRef.current)));
  // 창이 열린 동안 키보드 초점을 관리한다.
  useEffect(() => {
    if (!visible) return;
    const focused = document.activeElement;
    const card = dialogRef.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = overflow;
      if (focused?.isConnected && (document.activeElement === document.body ||
          card?.contains(document.activeElement))) {
        focused.focus({ preventScroll: true });
      }
    };
  }, [visible]);

  // 창이 열린 동안 키보드 초점을 관리한다.
  useEffect(() => {
    if (!visible) return;
    // 안내 중 키보드 이동과 닫기 동작을 처리한다.
    function handleKey(event) {
      if (event.key === "Escape" && !isSaving) {
        event.preventDefault();
        event.stopPropagation();
        onSkip?.();
      }
      if (event.key !== "Tab") return;
      const target = targetRef.current;
      const card = dialogRef.current;
      // 안내 단계에서 조작할 수 있는 버튼을 찾는다.
      const buttons = [
        ...(target?.matches(TAB_STOPS) ? [target] : target?.querySelectorAll(TAB_STOPS) ?? []),
        ...(card?.querySelectorAll(TAB_STOPS) ?? []),
      ].filter((element) => element.getClientRects().length);
      if (!buttons.length) return;
      const index = buttons.indexOf(document.activeElement);
      const next = event.shiftKey
        ? (index <= 0 ? buttons.length - 1 : index - 1)
        : (index + 1) % buttons.length;
      event.preventDefault();
      buttons[next].focus({ preventScroll: true });
    }
    window.addEventListener("keydown", handleKey, true);
    return () => window.removeEventListener("keydown", handleKey, true);
  }, [visible, targetRef, isSaving, onSkip]);

  if (!visible) return null;
  const { left, top, right, bottom } = layout.hole;
  const radius = Math.max(0, Math.min(22, (bottom - top) / 2, (right - left) / 2));
  const hole = `M ${left + radius} ${top} H ${right - radius} Q ${right} ${top} ${right} ${top + radius} V ${bottom - radius} Q ${right} ${bottom} ${right - radius} ${bottom} H ${left + radius} Q ${left} ${bottom} ${left} ${bottom - radius} V ${top + radius} Q ${left} ${top} ${left + radius} ${top} Z`;
  const clipPath = `path(evenodd, "M 0 0 H ${window.innerWidth} V ${window.innerHeight} H 0 Z ${hole}")`;

  return createPortal(
    <div className="guide-spotlight" data-placement={layout.placement} style={{ zIndex: zIndexBase }}>
      <div aria-hidden="true" className="guide-dim" style={{ clipPath }} />
      <div ref={outlineRef} aria-hidden="true" className="guide-outline"
        style={{ left, top, width: right - left, height: bottom - top, borderRadius: radius }} />
      <section ref={dialogRef} role="dialog" aria-labelledby={titleId} aria-describedby={descriptionId}
        tabIndex={-1} className="guide-paper guide-spotlight-card"
        style={{ ...layout.card, "--guide-pointer-top": `${layout.pointerTop}px` }}>
        <div className="guide-card-content">
          <div className="guide-card-meta">
            <span>{eyebrow}</span>
            {totalSteps > 1 && <span aria-label={`총 ${totalSteps}단계 중 ${step}단계`}>{step} / {totalSteps}</span>}
          </div>
          <h2 id={titleId}>{title}</h2>
          <p id={descriptionId}>{description}</p>
          {totalSteps > 1 && (
            <div className="guide-progress" aria-hidden="true">
              {Array.from({ length: totalSteps }, (_, index) => <span key={index} data-done={index < step} />)}
            </div>
          )}
          {error && <p className="guide-error" role="alert">{error}</p>}
          <div className="guide-actions">
            <button type="button" onClick={onSkip} disabled={isSaving} className="guide-text-button">{skipLabel}</button>
            {showPrevious && <button type="button" onClick={onPrevious} disabled={isSaving} className="guide-secondary">{previousLabel}</button>}
            {showComplete && <button type="button" onClick={onComplete} disabled={isSaving} className="guide-primary">{isSaving ? "저장 중..." : completeLabel}
              {!isSaving && completeLabel === "다음" && <span aria-hidden="true" className="ml-2">→</span>}
            </button>}
          </div>
        </div>
      </section>
    </div>, document.body
  );
}
