// 대화창이 열려 있을 때 키보드 이동과 초점 복귀를 관리한다.
import { useEffect, useRef } from "react";

// 부모 대화상자가 잠시 비활성화되어도 마지막 창이 닫힐 때까지 스크롤을 잠근다.
let openCount = 0;
let originalOverflow;

/** 맨 위 창만 Tab·Escape를 처리하고, 닫히면 열었던 요소로 초점을 돌린다. */
export function useModalFocus(open, suspended, dialogRef, onClose) {
  // 창이 열린 동안 키보드 초점을 관리한다.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    if (openCount++ === 0) {
      originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    return () => {
      if (--openCount === 0) document.body.style.overflow = originalOverflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // 창이 열린 동안 키보드 초점을 관리한다.
  useEffect(() => {
    if (!open || suspended) return;
    // 창 안에서 키보드로 선택할 수 있는 요소를 찾는다.
    const controls = () => Array.from(dialogRef.current?.querySelectorAll(
      'button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex="0"]'
    ) || []).filter(element => element.getClientRects().length > 0);
    (controls()[0] || dialogRef.current)?.focus();
    // 키보드로 창 안을 이동하거나 닫도록 처리한다.
    function keydown(event) {
      if (event.target.closest?.("dialog[open]")) return;
      if (event.key === "Escape") {
        event.preventDefault(); event.stopImmediatePropagation(); closeRef.current?.();
      } else if (event.key === "Tab") {
        const items = controls(), first = items[0], last = items.at(-1);
        if (!items.includes(document.activeElement) || (event.shiftKey && document.activeElement === first)
            || (!event.shiftKey && document.activeElement === last)) {
          event.preventDefault(); (event.shiftKey ? last : first)?.focus();
        }
      }
    }
    window.addEventListener("keydown", keydown, true);
    return () => {
      window.removeEventListener("keydown", keydown, true);
    };
  }, [open, suspended, dialogRef]);
}
