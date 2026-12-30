// 상단 메뉴의 열림 상태와 닫기 동작을 관리한다.
import { useLayoutEffect, useRef, useState } from "react";
import { cancelMenuAnimation, closeDetailsMenu, hideMenuItems, revealMenuItems } from "./revealMenu";

// 논리적으로 닫힌 뒤에도 역재생이 끝날 때까지 같은 계정의 메뉴만 화면에 남긴다.
export function useHeaderMenu(open, setOpen, userId) {
  const ref = useRef(null);
  const [owner, setOwner] = useState(null);
  const visible = open || (owner != null && owner === userId);

  // 창이 열린 동안 키보드 초점을 관리한다.
  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    // 알림은 API 응답 뒤에 별도로 나타나므로 목록부터 접은 후 제목과 패널을 닫는다.
    const list = menu.querySelector("[data-notification-rows]");
    if (!open) {
      let cancelled = false;
      // 열린 메뉴를 닫고 상태를 정리한다.
      const closePanel = () => {
        if (!cancelled) hideMenuItems(menu, () => { if (!cancelled) setOwner(null); });
      };
      if (list) hideMenuItems(list, closePanel);
      else closePanel();
      return () => { cancelled = true; };
    }
    if (list) revealMenuItems(list);
    setOwner(userId);
    revealMenuItems(menu);
    // Esc 키를 누르면 열린 메뉴를 닫는다.
    function handleEscape(event) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const nested = menu.querySelector("details[open]:not([data-closing])");
      if (nested) {
        nested.querySelector("summary").focus();
        closeDetailsMenu(nested);
      } else {
        setOpen(false);
        menu.parentElement.querySelector("[aria-controls]").focus();
      }
    }
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [open, setOpen, userId]);

  useLayoutEffect(() => {
    const menu = ref.current;
    if (menu) return () => {
      cancelMenuAnimation(menu.querySelector("[data-notification-rows]"));
      cancelMenuAnimation(menu);
    };
  }, [visible, userId]);

  return { visible, ref };
}
