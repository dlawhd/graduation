// 저금통 상세 화면의 기능 메뉴를 순서대로 펼치고 접는다.
// 풍경의 '기능 보기'와 같은 속도로 한 줄씩 내려온다.
const defaultTiming = { interval: 90, duration: 200 };
const managementTiming = { interval: 140, duration: 300 };
const menuAnimations = new WeakMap();

// 조건부 렌더링되는 메뉴는 ref로 연결해 열릴 때만 실행한다.
export function revealMenuItems(menu, { interval, duration } = defaultTiming) {
  if (!menu) return;
  cancelMenuAnimation(menu);
  if (!menu.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  // 내정보는 CSS order로 배치되므로 DOM 순서와 화면 순서가 다르다.
  const rows = Array.from(menu.children)
    .filter(item => item.tagName !== "SUMMARY")
    .sort((a, b) => Number(getComputedStyle(a).order) - Number(getComputedStyle(b).order))
    .flatMap(item => item.hasAttribute("data-menu-list") ? Array.from(item.children) : [item]);

  // 메뉴가 펼쳐지고 닫힐 때의 움직임을 구성한다.
  const animations = rows.map((item, index) =>
    item.animate(
      [{ opacity: 0, transform: "translateY(-9px) scale(.92)" }, { opacity: 1, transform: "none" }],
      // 대기 중인 항목이 잠깐 나타나지 않게 하고 긴 알림 목록은 지연을 제한한다.
      { delay: index * interval * Math.min(1, 5 / Math.max(1, rows.length - 1)), duration, easing: "ease", fill: "backwards" }
    )
  );

  // 내용보다 빈 배경이 먼저 펼쳐지지 않도록 바깥 패널도 위에서부터 연다.
  const panel = menu.querySelector(":scope > [data-menu-panel]") ?? menu;
  if (panel.hasAttribute("data-menu-panel")) {
    animations.push(panel.animate(
      [{ clipPath: "inset(-24px -24px 100% round 14px)" }, { clipPath: "inset(-24px round 14px)" }],
      { duration: Math.max(1, rows.length) * interval, easing: "ease-out" }
    ));
  }
  menuAnimations.set(menu, animations);
}

// 열린 순서와 현재 진행률을 그대로 역재생한다. 닫히는 동안에는 항목을 다시 누를 수 없다.
export function hideMenuItems(menu, onClosed) {
  const animations = menuAnimations.get(menu);
  if (!animations?.length || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    cancelMenuAnimation(menu);
    onClosed();
    return;
  }
  const elapsed = Math.max(...animations.map(animation => animation.currentTime));
  for (const animation of animations) {
    // 먼저 끝난 항목도 같은 시점에서 출발해야 아래 항목부터 차례로 사라진다.
    const { endTime } = animation.effect.getComputedTiming();
    animation.effect.updateTiming({ fill: "both", endDelay: Math.max(0, elapsed - endTime) });
    animation.currentTime = elapsed;
    animation.playbackRate = -1.25;
    animation.play();
  }
  Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
    if (menuAnimations.get(menu) !== animations) return;
    // React가 패널을 제거하기 전 마지막 프레임을 유지해 깜빡임을 막는다.
    onClosed();
  });
}

// 먼저 열린 메뉴를 다시 열었을 때 이전 닫기 작업이 새 메뉴를 숨기지 않게 한다.
export function cancelMenuAnimation(menu) {
  const animations = menuAnimations.get(menu);
  menuAnimations.delete(menu);
  animations?.forEach(animation => animation.cancel());
}

// summary는 다시 열 수 있도록 남기고 내용만 비활성화한다.
function setClosing(menu, closing) {
  menu.toggleAttribute("data-closing", closing);
  for (const item of menu.children) {
    if (item.tagName !== "SUMMARY") item.inert = closing;
  }
}

// 열린 세부 메뉴를 닫는다.
export function closeDetailsMenu(menu) {
  if (!menu.open || menu.hasAttribute("data-closing")) return;
  setClosing(menu, true);
  hideMenuItems(menu, () => {
    menu.open = false;
    cancelMenuAnimation(menu);
    setClosing(menu, false);
  });
}

// 브라우저가 details를 즉시 접기 전에 클릭을 받아 직접 열고 닫는다.
function toggleDetails(event, timing) {
  event.preventDefault();
  const menu = event.currentTarget.closest("details");
  if (menu.open && !menu.hasAttribute("data-closing")) return closeDetailsMenu(menu);
  setClosing(menu, false);
  menu.open = true;
  revealMenuItems(menu, timing);
}

// 관리 메뉴의 표시 여부를 바꾼다.
export function toggleManagementMenu(event) {
  toggleDetails(event, managementTiming);
}

// 참여 중인 저금통 목록을 펼치거나 접는다.
export function toggleJoinedJars(event) {
  toggleDetails(event, defaultTiming);
}
