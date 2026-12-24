// 풍경의 '기능 보기'와 같은 속도로 한 줄씩 내려온다.
const defaultTiming = { interval: 90, duration: 200 };
const managementTiming = { interval: 140, duration: 300 };

// 조건부 렌더링되는 메뉴는 ref로 연결해 열릴 때만 실행한다.
export function revealMenuItems(menu, { interval, duration } = defaultTiming) {
  if (!menu || !menu.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  // 내정보는 CSS order로 배치되므로 DOM 순서와 화면 순서가 다르다.
  const rows = Array.from(menu.children)
    .filter(item => item.tagName !== "SUMMARY")
    .sort((a, b) => Number(getComputedStyle(a).order) - Number(getComputedStyle(b).order))
    .flatMap(item => item.hasAttribute("data-menu-list") ? Array.from(item.children) : [item]);

  rows.forEach((item, index) => {
    item.animate(
      [{ opacity: 0, transform: "translateY(-9px) scale(.92)" }, { opacity: 1, transform: "none" }],
      // 대기 중인 항목이 잠깐 나타나지 않게 하고 긴 알림 목록은 지연을 제한한다.
      { delay: Math.min(index, 5) * interval, duration, easing: "ease", fill: "backwards" }
    );
  });

  // 내용보다 빈 배경이 먼저 펼쳐지지 않도록 바깥 패널도 위에서부터 연다.
  const panel = menu.querySelector(":scope > [data-menu-panel]") ?? menu;
  if (panel.hasAttribute("data-menu-panel")) {
    panel.animate(
      [{ clipPath: "inset(-24px -24px 100% round 14px)" }, { clipPath: "inset(-24px round 14px)" }],
      { duration: Math.max(1, rows.length) * interval, easing: "ease-out" }
    );
  }
}

// toggle 이벤트를 기다리면 완전히 열린 메뉴가 먼저 보일 수 있어 같은 클릭 안에서 열고 애니메이션을 시작한다.
export function toggleManagementMenu(event) {
  event.preventDefault();
  const menu = event.currentTarget.closest("details");
  menu.open = !menu.open;
  if (menu.open) revealMenuItems(menu, managementTiming);
}

// details는 닫아도 내용이 DOM에 남으므로 다시 열 때마다 재생한다.
export function revealMenu({ currentTarget: menu }) {
  if (menu.open) revealMenuItems(menu);
}
