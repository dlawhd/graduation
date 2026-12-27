/** 실제 저금통 목록의 한 페이지 표시 개수와 검색·필터 재적용을 검증한다. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const { base } = require("./test-server.cjs");
const { shelfCards } = require("./shelf-cards.cjs");

(async () => {
  const browser = await chromium.launch({ headless: true, channel: "chrome" });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const items = Array.from({ length: 11 }, (_, index) => ({
      jarId: index + 1, name: `저금통 ${index + 1}`, theme: "SPRING", myRole: "OWNER",
      memberCount: 1, maxMembers: 2, openAt: "2099-12-25T12:00:00+09:00", favorite: index < 5,
    }));
    const calls = [];
    let delayOne, delayThree;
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
        if (size === 3 && delayThree) await delayThree;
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
    const cards = shelfCards(page);
    async function waitForCount(count) {
      await cards.nth(count - 1).waitFor();
      assert.equal(await cards.count(), count);
    }

    // 같은 렌더 프레임에서 위치와 크기를 읽어 DOM 교체 전후의 값이 섞이지 않게 한다.
    async function measureCards(size, count = 1) {
      const visible = shelfCards(page, size);
      await visible.nth(count - 1).waitFor({ state: "visible" });
      const boxes = await visible.evaluateAll((nodes, count) => nodes.slice(0, count).map(node => {
        const { x, y, width, height } = node.getBoundingClientRect();
        const cover = node.querySelector(".jar-shelf-cover")?.getBoundingClientRect().height;
        const art = node.querySelector(".jar-shelf-theme-visual")?.getBoundingClientRect().height;
        return { x, y, height, dimensions: { width, cover, art } };
      }), count);
      assert.equal(boxes.length, count);
      for (const box of boxes) {
        assert.ok(box.height > 0 && Object.values(box.dimensions).every(value => value > 0), JSON.stringify(box));
      }
      return boxes;
    }

    await waitForCount(9);
    const nine = (await measureCards(9))[0].dimensions;
    assert.equal(await sizes.getByRole("button", { name: "9개" }).getAttribute("aria-pressed"), "true");
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByText("2 / 2", { exact: true }).waitFor();
    await waitForCount(2);

    await sizes.getByRole("button", { name: "3개" }).click();
    await page.getByText("1 / 4", { exact: true }).waitFor();
    await waitForCount(3);
    const row = await measureCards(3, 3);
    const three = row[0].dimensions;
    assert.ok(row.every((card) => Math.abs(card.y - row[0].y) < 2));
    assert.ok(row[0].x < row[1].x && row[1].x < row[2].x);
    assert.deepEqual(three, nine);
    await sizes.getByRole("button", { name: "1개" }).click();
    await page.getByText("1 / 11", { exact: true }).waitFor();
    await waitForCount(1);
    const one = (await measureCards(1))[0].dimensions;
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
    const mobileNine = (await measureCards(9))[0].dimensions;
    // 실제 카드와 로딩 카드가 모두 3개인 순간을 응답 속도에 의존하지 않고 재현한다.
    let releaseThree;
    delayThree = new Promise(resolve => { releaseThree = resolve; });
    const response = page.waitForResponse(res => {
      const url = new URL(res.url());
      return url.pathname === "/api/v1/jars" && url.searchParams.get("size") === "3";
    });
    try {
      await sizes.getByRole("button", { name: "3개" }).click();
      await page.locator('.jar-shelf-grid[aria-busy="true"][data-page-size="3"] .jar-shelf-card').nth(2).waitFor();
      assert.equal(await cards.count(), 0);
    } finally {
      releaseThree();
    }
    const result = await response;
    assert.ok(result.ok());
    await result.finished();
    await waitForCount(3);
    const [mobileFirst, mobileSecond] = await measureCards(3, 2);
    assert.ok(Math.abs(mobileFirst.x - mobileSecond.x) < 2 && mobileSecond.y > mobileFirst.y);
    assert.deepEqual(mobileFirst.dimensions, mobileNine);

    await sizes.getByRole("button", { name: "1개" }).click();
    await page.getByText("1 / 11", { exact: true }).waitFor();
    await waitForCount(1);
    const mobileOne = (await measureCards(1))[0].dimensions;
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
