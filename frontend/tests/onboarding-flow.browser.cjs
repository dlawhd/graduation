// 실제 앱에서 환영, 제작 방식, 쪽지 저장과 안내 다시 보기를 검증한다.
async function chooseClassic(page) {
  await page.getByRole("link", { name: /준비된 모양 고르기/ }).click();
  await page.getByRole("button", { name: "저금통 모양만 사용하기", exact:true }).click();
  await page.getByRole("link", { name: "클래식", exact:true }).click();
  await page.locator(".catalog-card .classic-particle").first().waitFor({state:"attached"});
  await page.locator(".catalog-start").click();
}
/** 실제 앱에서 환영, 제작 방식, 쪽지 저장과 안내 다시 보기를 검증한다. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const { base } = require("./test-server.cjs");

const jar = {
  jarId: 7, name: "우리의 첫 저금통", description: "", theme: "SPRING",
  myRole: "OWNER", memberCount: 1, maxMembers: 5, isOpen: false,
  openAt: "2099-12-25T12:00:00+09:00",
};
const emptyPage = { items: [], page: 0, totalPages: 0, totalElements: 0 };

async function openApp(browser, viewport) {
  const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
  const progress = new Map();
  const errors = [];
  let noteAttempts = 0;
  let drawn = null;
  const inviteRequests = {};
  const invites = [{
    inviteId: 2, code: "REVOKED2", expiresAt: "2099-12-24T12:00:00+09:00",
    maxUses: 2, usedCount: 0, revokedAt: "2099-01-01T09:00:00+09:00", isActive: false,
  }];
  let detailGuideAttempts = 0;
  let jarCreated = false;
  await context.routeWebSocket(/.*/, (socket) => {
    socket.onMessage((frame) => {
      if (frame.startsWith("CONNECT")) socket.send("CONNECTED\nversion:1.2\nheart-beat:0,0\n\n\0");
    });
  });
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    const method = request.method();
    const json = (data, status = 200) => route.fulfill({ status, json: { data } });
    const error = (message) => route.fulfill({ status: 503, json: { error: { message } } });
    if (!pathname.startsWith("/api/")) {
      return url.origin === base ? route.continue() : route.abort();
    }

    if (pathname === "/api/v1/me") return json({ userId: 1, name: "첫 사용자" });
    if (pathname.endsWith("/csrf")) return json({ token: "fixture", headerName: "X-XSRF-TOKEN" });
    if (pathname.endsWith("/support/permissions")) return json({ operator: false });
    if (pathname.endsWith("/unread-count")) return json({ unreadCount: 0 });
    if (pathname === "/api/v1/me/onboarding") {
      return json({ version: 1, items: [...progress.values()] });
    }
    if (pathname.startsWith("/api/v1/me/onboarding/") && method === "PUT") {
      const tutorialKey = pathname.split("/").at(-1);
      if (tutorialKey === "JAR_DETAIL" && ++detailGuideAttempts === 1) {
        return error("안내 저장 시험 오류");
      }
      const item = { tutorialKey, handled: true, status: request.postDataJSON().status };
      progress.set(tutorialKey, item);
      return json(item);
    }
    if (pathname === "/api/v1/jars") {
      if (method === "POST") {
        jarCreated = true;
        return json(jar, 201);
      }
      return json(jarCreated ? { items: [jar], page: 0, totalPages: 1, totalElements: 1 } : emptyPage);
    }
    if (pathname === "/api/v1/jars/7") return json(jar);
    if (pathname.endsWith("/daily-draw/today")) {
      return json({ totalDrawableCount: 1, remainingCount: drawn ? 0 : 1, hasTodayDraw: !!drawn, dailyDraw: drawn });
    }
    if (pathname.endsWith("/daily-draw") && method === "POST") {
      drawn = { drawId: 1, newlyDrawn: true, note: { noteId: 20, title: "첫 쪽지", content: "첫 추억" } };
      return json(drawn);
    }
    if (pathname === "/api/v1/jars/7/invites") {
      if (method === "POST") {
        const invite = { inviteId: 1, code: "GUIDE1", expiresAt: "2099-12-24T12:00:00+09:00", maxUses: 2, usedCount: 0, isActive: true };
        invites.push(invite);
        return json(invite, 201);
      }
      if (inviteRequests.pending) await inviteRequests.pending;
      return json({ ...emptyPage, items: invites });
    }
    if (pathname === "/api/v1/jars/7/invites/1/revoke" && method === "POST") {
      const invite = invites.find(({ inviteId }) => inviteId === 1);
      invite.isActive = false;
      invite.revokedAt = "2099-01-01T09:00:00+09:00";
      return json({});
    }
    if (pathname === "/api/v1/jars/7/notes" && method === "POST") {
      if (++noteAttempts === 1) return error("쪽지 저장 시험 오류");
      return json({ noteId: 20, jarId: 7 }, 201);
    }
    return json(emptyPage);
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("dialog", (dialog) => dialog.accept());
  return { context, page, progress, errors, inviteRequests, noteAttempts: () => noteAttempts };
}

// 자동 스크롤로 가림 문제가 숨겨지지 않도록 터치 전 중앙 좌표를 검사한다.
async function expectReachable(page, selector) {
  await page.waitForFunction(selector => {
    const targets = [...document.querySelectorAll(selector)];
    return targets.length > 0 && targets.every(el => {
      const rect = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    });
  }, selector);
}

async function openHelp(page) {
  const menu = page.getByRole("button", { name: "모바일 메뉴 열기", exact: true });
  const profile = page.getByRole("button", { name: /내정보/ });
  // 로그인 확인 전에는 두 버튼 모두 없다. 실제로 표시되는 한쪽이 준비될 때까지 기다린다.
  await menu.or(profile).click();
  await page.getByRole("button", { name: /이용 방법/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "어떤 방법을 다시 볼까요?" });
  await dialog.waitFor();
  // 메뉴가 닫히는 동안 안내창과 잠시 겹치므로 다음 화면으로 넘어가기 전에 퇴장을 확인한다.
  await page.getByRole("dialog", { name: "모바일 메뉴", exact: true, includeHidden: true }).waitFor({ state: "detached" });
  return dialog;
}

async function replay(page, label) {
  const help = await openHelp(page);
  await help.getByRole("button", { name: label, exact: true }).click();
}

// 안내를 모두 건너뛴 새 계정에서도 12개 항목이 동작하고, 예시는 실제 데이터에 쓰지 않는다.
async function exerciseHelp(browser) {
  const { page, context, errors, progress } = await openApp(browser, { width: 1366, height: 720 });
  progress.set("WELCOME", { tutorialKey: "WELCOME", handled: true, status: "SKIPPED" });
  const writes = [];
  page.on("request", req => {
    if (new URL(req.url()).pathname.startsWith("/api/") && req.method() !== "GET") writes.push(req.url());
  });
  await page.goto(base + "/jars");
  const dialog = page.locator("dialog.help-post");
  const button = name => dialog.getByRole("button", { name, exact: true });
  const search = dialog.getByRole("searchbox");
  await openHelp(page);
  const options = dialog.locator(".help-topic");
  assert.equal(await options.count(), 12);
  await expectReachable(page, ".help-topic");
  await search.fill("없는 단어");
  await dialog.getByText(/일치하는 기능이 없어요/).waitFor();
  await search.fill("aI변환");
  assert.equal(await options.count(), 1);
  await search.press("Enter");
  const inside = dialog.getByRole("radio", { name: "안쪽 그림만 변환" });
  await dialog.getByText("안쪽 그림만 변환", { exact: true }).click();
  assert.ok(await inside.isChecked());
  await dialog.locator('.scope-stage [data-mode="inside"]').waitFor();
  await dialog.getByText("지금 모습 그대로", { exact: true }).click();
  assert.ok(await dialog.getByRole("radio", { name: "지금 모습 그대로" }).isChecked());
  await dialog.locator('.scope-stage [data-mode="original"]').waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await search.inputValue(), "aI변환");
  await button("검색어 지우기").click();
  await button("이용 방법 선택창 닫기").click();

  await page.setViewportSize({ width: 320, height: 568 });
  await openHelp(page);
  assert.equal(await page.evaluate(() => document.body.style.overflow), "hidden");
  const back = async () => {
    assert.equal(await dialog.locator(".help-workspace").evaluate(el => el.scrollWidth <= el.clientWidth), true);
    await expectReachable(page, ".help-close");
    await button("이용 방법 목록으로").click();
    await search.waitFor();
  };
  await button("직접 그리기").click();
  await button("도형 ⌄").click();
  await page.getByRole("button", { name: "둥근 틀", exact: true }).click();
  await button("틀 선택하기").click();
  await button("틀 수정하기").click();
  assert.ok(await button("틀 선택하기").isEnabled());
  await back();
  await button("배경 제거").click();
  await button("자유 선택").click();
  await button("점 잇기").click();
  const canvas = dialog.getByRole("application", { name: "저금통 본체 선택 영역" });
  for (const [x, y] of [[70, 60], [180, 60], [130, 170]]) await canvas.click({ position: { x, y } });
  await button("영역 완성하기").click();
  await button("영역 1 삭제").waitFor();
  await button("완성될 모습").click();
  await dialog.locator(".cut-result img").first().waitFor();
  await back();
  await button("투입구 설정").click();
  const slider = dialog.getByRole("slider", { name: "투입구 크기" });
  const initial = Number(await slider.inputValue());
  await button("배지 크게").click();
  assert.ok(Number(await slider.inputValue()) > initial);
  await dialog.getByRole("group", { name: "투입구 위치 편집 영역" }).press("ArrowRight");
  await button("처음 위치로").click();
  await back();
  await button("3D 보기").click();
  await button("3D로 보기").click();
  await button("정면으로").waitFor();
  await button("2D로 보기").click();
  await back();
  for (const [name, action] of [
    ["첫 쪽지 쓰기", ["미리보기 보기", "제출 확인으로", "저금통에 넣기 연습"]],
    ["친구 초대", ["초대코드 만들기 연습"]],
    ["저금통 채팅", ["전송 연습"]],
    ["오늘의 추억 한 장", ["추억 쪽지 뽑기"]],
  ]) {
    await button(name).click();
    for (const label of action) await button(label).click();
    await button("다시 연습하기").click();
    await back();
  }
  assert.deepEqual(writes, []);
  await expectReachable(page, ".help-close, .help-search input");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.notEqual(await page.evaluate(() => document.body.style.overflow), "hidden");
  await replay(page, "전체 소개");
  const welcome = page.getByRole("dialog", { name: "우리의 오늘을 담아 볼까요?" });
  await welcome.getByRole("button", { name: "건너뛰기", exact: true }).click();
  await welcome.waitFor({ state: "hidden" });
  await replay(page, "내 저금통");
  await page.getByRole("dialog", { name: "새 저금통 만들기" }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
}

(async () => {
  const browser = await chromium.launch({ headless: true, channel: "chrome", args: ["--enable-unsafe-swiftshader"] });
  try {
    const { page, progress, errors, noteAttempts, inviteRequests } = await openApp(browser, { width: 1440, height: 1000 });
    const choices = page.getByRole("heading", { name: "만들기 방식을 골라보세요" });
    await page.goto(base + "/jars");
    const welcome = page.getByRole("dialog", { name: "우리의 오늘을 담아 볼까요?" });
    await welcome.getByRole("button", { name: "시작하기" }).click();
    await page.getByRole("dialog", { name: "새 저금통 만들기" }).waitFor();
    await page.getByRole("button", { name: /새 저금통 만들기/ }).click();
    await choices.waitFor();
    assert.equal(progress.get("JAR_LIST").status, "COMPLETED");
    assert.equal(progress.get("WELCOME").status, "COMPLETED");
    const methods = page.getByRole("group", { name: "저금통 만들기 방식" });
    assert.equal(await methods.getByRole("link").count(), 3);
    await page.getByRole("dialog", { name: "만들기 방식을 골라보세요" }).getByRole("button", { name: "확인" }).waitFor();
    await chooseClassic(page);
    await page.locator('input[name="name"]').waitFor();
    assert.match(page.url(), /mode=default/);
    assert.equal(progress.get("JAR_CREATE").status, "COMPLETED");
    assert.equal(await page.getByRole("dialog").count(), 0);

    await replay(page, "새 저금통 만들기");
    await choices.waitFor();
    assert.equal(new URL(page.url()).search, "");
    await page.keyboard.press("Escape");
    await choices.waitFor({ state: "hidden" });

    await chooseClassic(page);
    await page.locator('input[name="name"]').fill("우리의 첫 저금통");
    await page.locator('input[name="openAt"]').fill("2099-12-25T12:00");
    await page.getByRole("button", { name: "저금통 만들기", exact: true }).click();
    const noteGuide = page.getByRole("heading", { name: "첫 추억을 담아보세요" });
    await noteGuide.waitFor();
    await page.getByRole("button", { name: "새 쪽지 쓰기", exact: true }).click();
    await noteGuide.waitFor({ state: "hidden" });
    await page.locator('[data-letter="note"]').waitFor();
        await page.getByPlaceholder("예: 우리 첫 여행").fill("첫 쪽지");
    await page.getByPlaceholder("남기고 싶은 추억을 자유롭게 적어 주세요.").fill("첫 추억을 담습니다.");
    await page.getByRole("button", { name: "미리보기 보기", exact: true }).click();
    await page.getByRole("button", { name: "제출 확인으로", exact: true }).click();
    await page.getByRole("button", { name: "저금통에 넣기", exact: true }).click();
    await page.getByText("쪽지 저장 시험 오류", { exact: true }).waitFor();
    assert.equal(progress.has("JAR_DETAIL"), false);
    await page.getByRole("button", { name: "저금통에 넣기", exact: true }).click();
    await page.getByText("안내 상태를 저장하지 못했어요. 다시 시도해 주세요.", { exact: true }).waitFor();
    assert.equal(noteAttempts(), 2);
    assert.equal(progress.has("JAR_DETAIL"), false);
    await page.getByRole("button", { name: "다시 시도", exact: true }).click();
    await page.getByRole("heading", { name: "첫 쪽지를 담았어요", exact: true }).waitFor({ state: "hidden" });
    assert.equal(progress.get("JAR_DETAIL").status, "COMPLETED");
    assert.equal(noteAttempts(), 2);
    // 방금 생성한 저금통을 새로고침 없이 찾아 실제 안내를 열어야 한다.
    await page.getByRole("link", { name: "내 저금통", exact: true }).first().click();
    await page.getByRole("link", { name: jar.name + " 상세 보기", exact: true }).waitFor();
    await replay(page, "첫 쪽지 쓰기");
    await noteGuide.waitFor();
    assert.equal(await page.getByText("오늘의 추억 한 장 안내", { exact: true }).count(), 0);
    assert.equal(await page.locator(".guide-spotlight-card").getByText("다음").count(), 0);
    await page.getByRole("button", { name: "안내 건너뛰기", exact: true }).click();
    await noteGuide.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "쪽지 확인", exact: true }).click();
    assert.equal(await page.getByRole("button", { name: "캘린더에 추가", exact: true }).count(), 0);
    assert.equal(await page.getByRole("region", { name: "우리의 오픈 약속" }).count(), 0);
    const notes = page.getByRole("dialog", { name: "쪽지 확인", exact: true });
    await notes.getByRole("button", { name: "닫기", exact: true }).click();
    await notes.waitFor({ state: "hidden" });
    await replay(page, "오늘의 추억 한 장");
    await page.getByText("오늘의 추억 한 장 안내", { exact: true }).waitFor();
    await page.getByRole("dialog").getByRole("button", { name: "추억 쪽지 뽑기", exact: true }).click();
    await page.getByText("오늘의 추억 한 장 안내", { exact: true }).waitFor({ state: "hidden" });
    assert.equal(progress.has("DAILY_DRAW"), false, "뽑기 창만 연 경우는 성공이 아님");

    // 초대 관리 모달 위에서도 하단 카드가 실제 입력과 생성 버튼을 가리지 않아야 한다.
    await page.setViewportSize({ width: 390, height: 740 });
    await page.goto(base + "/jars/7");
    await page.getByRole("button", { name: /초대 관리/ }).click();
    const inviteGuide = page.locator(".guide-spotlight-card");
    await inviteGuide.getByRole("heading", { name: "함께할 사람을 초대해요" }).waitFor();
    assert.equal(await page.locator(".guide-spotlight").getAttribute("data-placement"), "bottom");
    await page.setViewportSize({ width: 320, height: 568 });
    await expectReachable(page, 'form[data-invite-guide] button[type="submit"]');
    await page.setViewportSize({ width: 390, height: 740 });
    await page.getByLabel("유효 시간(시간)").fill("48");
    await page.getByLabel("최대 사용 횟수").fill("3");
    assert.equal(progress.has("JAR_INVITE"), false);
    // 실패 후 재시도와 목록 재조회 사이에도 같은 안내 배경이 계속 연결되어야 한다.
    const dim = await page.locator(".guide-dim").elementHandle();
    const create = page.getByRole("button", { name: "초대코드 만들기", exact: true });
    const endpoint = "**/api/v1/jars/7/invites";
    await page.route(endpoint, route => route.fulfill({
      status: 503, json: { error: { message: "생성 재시도 테스트" } },
    }), { times: 1 });
    await create.click();
    await page.getByText("생성 재시도 테스트", { exact: true }).waitFor();
    assert.equal(await page.getByLabel("유효 시간(시간)").inputValue(), "48");
    assert.equal(await page.getByLabel("최대 사용 횟수").inputValue(), "3");
    assert.ok(await dim.evaluate(node => node.isConnected));

    const pending = Promise.withResolvers();
    inviteRequests.pending = pending.promise;
    try {
      const reload = page.waitForRequest(req => req.url().endsWith("/jars/7/invites") && req.method() === "GET");
      await create.click();
      await reload;
      await page.getByRole("button", { name: "초대코드 만드는 중..." }).waitFor();
      assert.ok(await dim.evaluate(node => node.isConnected));
      assert.ok(await inviteGuide.getByText("함께할 사람을 초대해요").isVisible());
    } finally {
      pending.resolve();
      inviteRequests.pending = null;
    }
    await inviteGuide.getByRole("heading", { name: "초대코드가 만들어졌어요" }).waitFor();

    assert.ok(await dim.evaluate(node => node.isConnected));
    assert.equal(await page.locator(".jar-notice").filter({ hasText: "초대코드가 만들어졌어요" }).count(), 0);
    async function expectInviteLinkHighlighted() {
      await page.waitForFunction(() => {
        const link = [...document.querySelectorAll(".jar-menu-modal-scroll button")]
          .find(item => item.textContent.trim() === "링크 복사");
        const hole = document.querySelector(".guide-outline")?.getBoundingClientRect();
        const target = link?.getBoundingClientRect();
        return target && hole && hole.width > 0 && target.left >= hole.left &&
          target.right <= hole.right && target.top >= hole.top && target.bottom <= hole.bottom;
      });
    }
    await expectInviteLinkHighlighted();
    await page.setViewportSize({ width: 1600, height: 820 });
    await expectInviteLinkHighlighted();
    await page.setViewportSize({ width: 390, height: 740 });
    await inviteGuide.getByRole("button", { name: "안내 완료", exact: true }).click();
    await inviteGuide.waitFor({ state: "hidden" });
    assert.equal(progress.get("JAR_INVITE").status, "COMPLETED");
    await page.getByRole("button", { name: "초대코드 폐기", exact: true }).click();
    await page.locator("dialog.jar-confirm").getByRole("button", { name: "확인" }).click();
    await page.getByText("초대코드가 없어요.", { exact: true }).waitFor();
    assert.equal(await page.getByText(/\/invite\/(GUIDE1|REVOKED2)/).count(), 0);
    await page.reload();
    await page.getByRole("button", { name: /초대 관리/ }).click();
    await page.getByText("초대코드가 없어요.", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "숨긴 코드 다시 보기" }).count(), 0);
    await page.goto(base + "/jars/7");
    await page.getByRole("button", { name: "저금통 채팅", exact: true }).click();
    await page.locator('[data-letter="chat"]').waitFor();
    await page.getByRole("button", { name: "저금통 채팅 안내 닫기" }).click();
    await page.reload();
    await page.getByRole("button", { name: "저금통 채팅", exact: true }).click();
    await page.getByText("저금통 멤버들과 나누는 이야기").waitFor();
    assert.equal(await page.locator('[data-letter="chat"]').count(), 0);

    // 이미 확인한 안내도 같은 저금통에서 다시 볼 수 있다. 버튼을 누르기 전에는 채팅을 열지 않는다.
    // 로그인 응답을 보류해 메뉴가 아직 없는 시점에 다시 보기를 시도하는 상황을 재현한다.
    const auth = Promise.withResolvers();
    const waitForAuth = async route => { await auth.promise; await route.fallback(); };
    await page.route("**/api/v1/me", waitForAuth);
    await page.goto(base + "/jars/7");
    assert.equal(await page.getByRole("button", { name: "모바일 메뉴 열기" }).count(), 0);
    const chatGuide = replay(page, "저금통 채팅");
    auth.resolve();
    await chatGuide;
    await page.unroute("**/api/v1/me", waitForAuth);
    await page.getByRole("heading", { name: "멤버들과 이야기해 보세요" }).waitFor();
    assert.equal(await page.getByText("저금통 멤버들과 나누는 이야기").count(), 0);
    await page.getByRole("button", { name: "채팅 열기", exact: true }).click();
    await page.locator('[data-letter="chat"]').waitFor();
    await page.keyboard.press("Escape");
    await page.getByText("저금통 멤버들과 나누는 이야기").waitFor({ state: "hidden" });
    await replay(page, "친구 초대");
    await inviteGuide.getByRole("heading", { name: "함께할 사람을 초대해요" }).waitFor();
    await expectReachable(page, 'form[data-invite-guide] button[type="submit"]');

    // 열림 상태와 실제 뽑기 응답이 모두 확인돼야 완료 처리한다.
    jar.isOpen = true;
    jar.openAt = "2025-01-01T00:00:00+09:00";
    await page.goto(base + "/jars/7");
    await page.locator("[data-memory-draw]").press("Enter");
    await page.getByRole("dialog").getByRole("button", { name: "추억 쪽지 뽑기" }).click();
    const draw = page.getByRole("button", { name: "오늘의 추억 받기" });
    await draw.waitFor();
    assert.equal(progress.has("DAILY_DRAW"), false);
    const saved = page.waitForResponse(r => r.url().endsWith("/onboarding/DAILY_DRAW") && r.ok());
    await draw.click();
    await saved;
    assert.equal(progress.get("DAILY_DRAW").status, "COMPLETED");
    assert.deepEqual(errors, []);

    const mobile = await openApp(browser, { width: 390, height: 850 });
    await mobile.page.goto(base + "/jars");
    await mobile.page.getByRole("dialog", { name: "우리의 오늘을 담아 볼까요?" }).waitFor();
    await mobile.page.getByRole("button", { name: "건너뛰기", exact: true }).click();
    await mobile.page.getByRole("dialog").waitFor({ state: "hidden" });
    await mobile.page.reload();
    await mobile.page.getByRole("button", { name: /새 저금통 만들기/ }).click();
    await mobile.page.getByRole("heading", { name: "만들기 방식을 골라보세요" }).waitFor();
    await mobile.page.getByText("작업을 불러오는 중이에요.", { exact: true }).waitFor({ state: "hidden" });
    await mobile.page.waitForFunction(() => {
      const target = document.querySelector(".creation-choice-grid")?.getBoundingClientRect();
      const outline = document.querySelector(".guide-outline")?.getBoundingClientRect();
      return target && outline && Math.abs(outline.top - Math.max(2, target.top - 6)) < 2 &&
        Math.abs(outline.bottom - (target.bottom + 6)) < 2;
    });
    assert.equal(mobile.progress.get("WELCOME").status, "SKIPPED");
    assert.equal(mobile.progress.has("JAR_LIST"), false);
    assert.equal(await mobile.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await expectReachable(mobile.page, ".creation-option strong");
    await mobile.page.setViewportSize({ width: 320, height: 568 });
    await expectReachable(mobile.page, ".creation-option strong");
    await mobile.page.setViewportSize({ width: 320, height: 640 });
    assert.equal(await mobile.page.locator(".guide-spotlight").getAttribute("data-placement"), "bottom");
    const mobileGuide = mobile.page.locator(".guide-spotlight-card");
    await mobileGuide.getByRole("button", { name: "확인", exact: true }).click();
    await mobileGuide.waitFor({ state: "hidden" });
    await chooseClassic(mobile.page);
    await mobile.page.locator('input[name="name"]').waitFor();
    assert.deepEqual(mobile.errors, []);
    await exerciseHelp(browser);
    console.log("PASS onboarding flow on desktop and mobile");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
