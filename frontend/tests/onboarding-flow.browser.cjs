/** 실제 앱에서 환영, 제작 방식, 쪽지 저장과 안내 다시 보기를 검증한다. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";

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
    if (pathname === "/api/v1/jars/7/invites") {
      if (method === "POST") {
        const invite = { inviteId: 1, code: "GUIDE1", expiresAt: "2099-12-24T12:00:00+09:00", maxUses: 2, usedCount: 0, isActive: true };
        invites.push(invite);
        return json(invite, 201);
      }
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
  return { context, page, progress, errors, noteAttempts: () => noteAttempts };
}

async function replay(page, label) {
  await page.getByRole("button", { name: /내정보/ }).click();
  await page.getByRole("button", { name: /이용 방법/ }).first().click();
  await page.getByRole("button", { name: new RegExp(label) }).click();
}

(async () => {
  const browser = await chromium.launch({ headless: true, channel: "chrome" });
  try {
    const { page, progress, errors, noteAttempts } = await openApp(browser, { width: 1440, height: 1000 });
    const choices = page.getByRole("heading", { name: "만들기 방식을 골라보세요" });
    await page.goto(base + "/jars");
    const welcome = page.getByRole("dialog", { name: "우리만의 추억 저금통을 만들어요" });
    const nextWelcome = page.getByRole("button", { name: "다음", exact: true });
    await welcome.waitFor();
    assert.equal(await welcome.getByRole("button", { name: "이전", exact: true }).count(), 0);
    assert.equal(await welcome.getByRole("button", { name: "저금통 만들기", exact: true }).count(), 0);
    await nextWelcome.click();
    await page.getByRole("heading", { name: "쪽지와 사진을 차곡차곡 담아요" }).waitFor();
    await page.getByRole("button", { name: "이전", exact: true }).click();
    await welcome.waitFor();
    await nextWelcome.click();
    await page.getByRole("heading", { name: "쪽지와 사진을 차곡차곡 담아요" }).waitFor();
    await nextWelcome.click();
    const lastWelcome = page.getByRole("dialog", { name: "약속한 날 추억을 다시 만나요" });
    const create = lastWelcome.getByRole("button", { name: "저금통 만들기", exact: true });
    await create.waitFor();
    const [panel, action] = await Promise.all([lastWelcome.boundingBox(), create.boundingBox()]);
    assert.ok(Math.abs(panel.x + panel.width / 2 - action.x - action.width / 2) < 2);
    await create.click();
    await choices.waitFor();
    assert.equal(progress.get("WELCOME").status, "COMPLETED");
    assert.equal(await page.getByRole("group", { name: "저금통 만들기 방식" }).getByRole("button").count(), 4);
    await page.getByRole("button", { name: /이미지만 사용하기/ }).click();
    await page.getByText("저금통으로 쓸 사진이나 그림 한 장", { exact: true }).waitFor();
    await page.getByRole("button", { name: /기본 테마 고르기/ }).click();
    assert.equal(await page.locator(".guide-spotlight").getAttribute("data-placement"), "right");
    const creationGuide = page.locator(".guide-spotlight-card");
    await creationGuide.getByRole("button", { name: "다음", exact: true }).click();
    await creationGuide.getByRole("heading", { name: "완성 모습을 미리 살펴보세요" }).waitFor();
    await creationGuide.getByText("기본 8가지 테마에서 하나를 고르고 이름과 날짜를 정해요.").waitFor();
    await creationGuide.getByRole("button", { name: "이전", exact: true }).click();
    await choices.waitFor();
    await creationGuide.getByRole("button", { name: "다음", exact: true }).click();
    await creationGuide.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("link", { name: /기본 테마 보러 가기/ }).click();
    await page.getByRole("heading", { name: "어떤 저금통을 만들고 싶어요?" }).waitFor();
    assert.match(page.url(), /mode=default/);
    assert.equal(progress.get("JAR_CREATE").status, "COMPLETED");
    assert.equal(await page.getByRole("dialog").count(), 0);

    await replay(page, "새 저금통 만들기 안내");
    await choices.waitFor();
    assert.equal(new URL(page.url()).search, "");
    await page.keyboard.press("Escape");
    await choices.waitFor({ state: "hidden" });

    await page.getByRole("button", { name: /기본 테마 고르기/ }).click();
    await page.getByRole("link", { name: /기본 테마 보러 가기/ }).click();
    await page.locator('input[name="name"]').fill("우리의 첫 저금통");
    await page.locator('input[name="openAt"]').fill("2099-12-25T12:00");
    await page.getByRole("button", { name: "저금통 만들기", exact: true }).click();
    const noteGuide = page.getByRole("heading", { name: "첫 추억을 담아보세요" });
    await noteGuide.waitFor();
    await page.getByRole("button", { name: "새 쪽지 쓰기", exact: true }).click();
    await noteGuide.waitFor({ state: "hidden" });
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
    await page.goto(base + "/jars");
    await replay(page, "저금통에 첫 쪽지 담기 안내");
    await noteGuide.waitFor();
    assert.equal(await page.getByText("오늘의 추억 한 장 안내", { exact: true }).count(), 0);
    await page.locator(".guide-spotlight-card").getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("heading", { name: "저금통에서 함께 이야기해요" }).waitFor();
    await page.locator(".guide-spotlight-card").getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("heading", { name: "추억을 한 장씩 다시 만나요" }).waitFor();
    await page.getByRole("button", { name: "안내 건너뛰기", exact: true }).click();
    await noteGuide.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "쪽지 확인", exact: true }).click();
    assert.equal(await page.getByRole("button", { name: "캘린더에 추가", exact: true }).count(), 0);
    assert.equal(await page.getByRole("region", { name: "우리의 오픈 약속" }).count(), 0);
    const notes = page.getByRole("dialog", { name: "쪽지 확인", exact: true });
    await notes.getByRole("button", { name: "닫기", exact: true }).click();
    await notes.waitFor({ state: "hidden" });
    await replay(page, "오늘의 추억 한 장 안내");
    await page.getByText("오늘의 추억 한 장 안내", { exact: true }).waitFor();
    await page.getByRole("dialog").getByRole("button", { name: "추억 쪽지 뽑기", exact: true }).click();
    await page.getByText("오늘의 추억 한 장 안내", { exact: true }).waitFor({ state: "hidden" });
    assert.equal(progress.get("DAILY_DRAW").status, "COMPLETED");

    // 초대 관리 모달 위에서도 하단 카드가 실제 입력과 생성 버튼을 가리지 않아야 한다.
    await page.setViewportSize({ width: 390, height: 740 });
    await page.goto(base + "/jars/7");
    await page.getByRole("button", { name: /초대 관리/ }).click();
    const inviteGuide = page.locator(".guide-spotlight-card");
    await inviteGuide.getByRole("heading", { name: "초대 링크의 유효 시간을 정해요" }).waitFor();
    assert.equal(await page.locator(".guide-spotlight").getAttribute("data-placement"), "bottom");
    await inviteGuide.getByRole("button", { name: "다음", exact: true }).click();
    await inviteGuide.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "초대코드 만들기", exact: true }).click();
    await inviteGuide.getByRole("heading", { name: "초대코드가 만들어졌어요" }).waitFor();

    async function expectInviteLinkHighlighted() {
      await page.waitForFunction(() => {
        const link = [...document.querySelectorAll(".jar-menu-modal-scroll p")]
          .find((item) => item.textContent.includes("/invite/GUIDE1"));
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
    await inviteGuide.getByRole("button", { name: "다음", exact: true }).click();
    await inviteGuide.getByRole("heading", { name: "친구에게 초대 링크를 보내보세요" }).waitFor();
    await inviteGuide.getByRole("button", { name: "다음", exact: true }).click();
    await inviteGuide.getByRole("heading", { name: "필요 없어진 코드는 폐기할 수 있어요" }).waitFor();
    await page.getByRole("button", { name: "초대코드 폐기", exact: true }).click();
    await inviteGuide.getByRole("heading", { name: "초대코드가 목록에서 사라졌어요" }).waitFor();
    assert.equal(await page.getByText(/\/invite\/(GUIDE1|REVOKED2)/).count(), 0);
    await inviteGuide.getByRole("button", { name: "안내 완료", exact: true }).click();
    await inviteGuide.waitFor({ state: "hidden" });
    assert.equal(progress.get("JAR_INVITE").status, "COMPLETED");
    await page.reload();
    await page.getByRole("button", { name: /초대 관리/ }).click();
    await page.getByText("초대코드가 없어요.", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "숨긴 코드 다시 보기" }).count(), 0);
    assert.deepEqual(errors, []);

    const mobile = await openApp(browser, { width: 390, height: 850 });
    await mobile.page.goto(base + "/jars");
    const mobileWelcome = mobile.page.getByRole("dialog", { name: "우리만의 추억 저금통을 만들어요" });
    await mobileWelcome.getByRole("button", { name: "다음", exact: true }).click();
    await mobile.page.getByRole("heading", { name: "쪽지와 사진을 차곡차곡 담아요" }).waitFor();
    await mobile.page.getByRole("button", { name: "다음", exact: true }).click();
    await mobile.page.getByRole("heading", { name: "약속한 날 추억을 다시 만나요" }).waitFor();
    await mobile.page.getByRole("button", { name: "건너뛰기", exact: true }).click();
    await mobile.page.getByRole("dialog").waitFor({ state: "hidden" });
    await mobile.page.reload();
    await mobile.page.getByRole("button", { name: /새 저금통 만들기/ }).click();
    await mobile.page.getByRole("heading", { name: "만들기 방식을 골라보세요" }).waitFor();
    await mobile.page.getByText("작업을 불러오는 중이에요.", { exact: true }).waitFor({ state: "hidden" });
    await mobile.page.waitForFunction(() => {
      const target = document.querySelector(".creation-choice-options")?.getBoundingClientRect();
      const outline = document.querySelector(".guide-outline")?.getBoundingClientRect();
      return target && outline && Math.abs(outline.top - Math.max(2, target.top - 6)) < 2 &&
        Math.abs(outline.bottom - (target.bottom + 6)) < 2;
    });
    assert.equal(mobile.progress.get("WELCOME").status, "SKIPPED");
    assert.equal(mobile.progress.has("JAR_LIST"), false);
    assert.equal(await mobile.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await mobile.page.setViewportSize({ width: 320, height: 640 });
    assert.equal(await mobile.page.locator(".guide-spotlight").getAttribute("data-placement"), "bottom");
    await mobile.page.getByRole("button", { name: /기본 테마 고르기/ }).click();
    const mobileGuide = mobile.page.locator(".guide-spotlight-card");
    await mobileGuide.getByRole("button", { name: "다음", exact: true }).click();
    await mobileGuide.getByRole("button", { name: "다음", exact: true }).click();
    await mobile.page.getByRole("link", { name: /기본 테마 보러 가기/ }).click();
    await mobile.page.getByRole("heading", { name: "어떤 저금통을 만들고 싶어요?" }).waitFor();
    assert.deepEqual(mobile.errors, []);
    console.log("PASS onboarding flow on desktop and mobile");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
