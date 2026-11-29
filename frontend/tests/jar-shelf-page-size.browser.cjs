/** 실제 저금통 목록의 한 페이지 표시 개수와 검색·필터 재적용을 검증한다. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";

(async () => {
  const browser = await chromium.launch({ headless: true, channel: "chrome" });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const items = Array.from({ length: 11 }, (_, index) => ({
      jarId: index + 1, name: `저금통 ${index + 1}`, theme: "SPRING", myRole: "OWNER",
      memberCount: 1, maxMembers: 2, openAt: "2099-12-25T12:00:00+09:00", favorite: index < 5,
    }));
    const calls = [];
    let delayOne;
    await context.routeWebSocket(/.*/, () => {});
    await context.route("**/*", async (route) => {
      const { pathname, searchParams, origin } = new URL(route.request().url());
      const json = (data) => route.fulfill({ json: { data } });
      if (pathname === "/api/v1/me") return json({ userId: 1, name: "시험 사용자" });
      if (pathname === "/api/v1/me/onboarding") {
        return json({ version: 1, items: [{ tutorialKey: "WELCOME", handled: true, status: "COMPLETED" }] });
      }
      if (pathname === "/api/v1/jars") {
        const size = Number(searchParams.get("size")) || 9;
        const page = Number(searchParams.get("page")) || 0;
        const q = searchParams.get("q") || "";
        const favoritesOnly = searchParams.get("favoritesOnly") === "true";
        calls.push({ size, page, q, favoritesOnly });
        if (size === 1 && delayOne) await delayOne;
        const filtered = items.filter((item) => item.name.includes(q) && (!favoritesOnly || item.favorite));
        return json({
          items: filtered.slice(page * size, (page + 1) * size), page,
          totalElements: filtered.length, totalPages: Math.ceil(filtered.length / size),
        });
      }
      if (pathname.endsWith("/unread-count")) return json({ unreadCount: 0 });
      if (pathname.startsWith("/api/")) return json({ items: [] });
      return origin === base ? route.continue() : route.abort();
    });

    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(base + "/jars");
    const sizes = page.getByRole("group", { name: "한 페이지에 표시할 저금통 개수" });
    const cards = page.locator(".jar-shelf-card");
    async function waitForCount(count) {
      await cards.nth(count - 1).waitFor();
      assert.equal(await cards.count(), count);
    }

    async function measureFirstCard() {
      const card = cards.first();
      const [bounds, cover, art] = await Promise.all([
        card.boundingBox(),
        card.locator(".jar-shelf-cover").boundingBox(),
        card.locator(".jar-shelf-theme-visual").boundingBox(),
      ]);
      return { width: bounds.width, cover: cover.height, art: art.height };
    }

    await waitForCount(9);
    const nine = await measureFirstCard();
    assert.equal(await sizes.getByRole("button", { name: "9개" }).getAttribute("aria-pressed"), "true");
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByText("2 / 2", { exact: true }).waitFor();
    await waitForCount(2);

    await sizes.getByRole("button", { name: "3개" }).click();
    await page.getByText("1 / 4", { exact: true }).waitFor();
    await waitForCount(3);
    const three = await measureFirstCard();
    const row = await Promise.all([0, 1, 2].map((index) => cards.nth(index).boundingBox()));
    assert.ok(row.every((card) => Math.abs(card.y - row[0].y) < 2));
    assert.ok(row[0].x < row[1].x && row[1].x < row[2].x);
    assert.deepEqual(three, nine);
    await sizes.getByRole("button", { name: "1개" }).click();
    await page.getByText("1 / 11", { exact: true }).waitFor();
    await waitForCount(1);
    const one = await measureFirstCard();
    assert.ok(one.width > three.width && one.cover > three.cover && one.art > three.art);
    await sizes.getByRole("button", { name: "3개" }).click();
    await page.getByText("1 / 4", { exact: true }).waitFor();
    assert.deepEqual(calls.at(-1), { size: 3, page: 0, q: "", favoritesOnly: false });

    await page.getByRole("searchbox").fill("저금통");
    const searchResponse = page.waitForResponse((response) => new URL(response.url()).searchParams.get("q") === "저금통");
    await page.getByRole("button", { name: "검색", exact: true }).click();
    await searchResponse;
    await page.getByRole("button", { name: "☆ 즐겨찾기", exact: true }).click();
    await page.getByText("1 / 2", { exact: true }).waitFor();
    let releaseOne;
    delayOne = new Promise((resolve) => { releaseOne = resolve; });
    const delayedRequest = page.waitForRequest((request) => new URL(request.url()).searchParams.get("size") === "1");
    await sizes.getByRole("button", { name: "1개" }).click();
    await delayedRequest;
    await sizes.getByRole("button", { name: "9개" }).click();
    await waitForCount(5);
    assert.deepEqual(calls.at(-1), { size: 9, page: 0, q: "저금통", favoritesOnly: true });
    const oldResponse = page.waitForResponse((response) => new URL(response.url()).searchParams.get("size") === "1");
    releaseOne();
    await (await oldResponse).finished();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    await waitForCount(5);
    assert.equal(await sizes.getByRole("button", { name: "9개" }).getAttribute("aria-pressed"), "true");

    await page.getByRole("button", { name: "초기화", exact: true }).click();
    await waitForCount(9);
    await page.setViewportSize({ width: 320, height: 760 });
    const mobileNine = await measureFirstCard();
    await sizes.getByRole("button", { name: "3개" }).click();
    await waitForCount(3);
    const [mobileFirst, mobileSecond] = await Promise.all([0, 1].map((index) => cards.nth(index).boundingBox()));
    assert.ok(Math.abs(mobileFirst.x - mobileSecond.x) < 2 && mobileSecond.y > mobileFirst.y);
    assert.deepEqual(await measureFirstCard(), mobileNine);

    await sizes.getByRole("button", { name: "1개" }).click();
    await page.getByText("1 / 11", { exact: true }).waitFor();
    await waitForCount(1);
    const mobileOne = await measureFirstCard();
    assert.ok(mobileOne.cover > mobileNine.cover && mobileOne.art > mobileNine.art);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errors, []);
    console.log("PASS jar shelf page size, filters, delayed response and mobile");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
