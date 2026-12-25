/** 실제 헤더에서 닫는 순서, 빠른 재열기와 동작 줄이기를 확인한다. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3001";

// 모든 행이 동시에 사라지지 않고 마지막 행부터 사라지는 프레임이 있어야 한다.
async function checkReverse(page, selector) {
  await page.waitForFunction(selector => {
    const rows = document.querySelectorAll(selector);
    return rows.length > 1 && Number(getComputedStyle(rows[0]).opacity) > .8
      && Number(getComputedStyle(rows[rows.length - 1]).opacity) < .5;
  }, selector, { timeout: 2000 });
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const width of [1280, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 850 } });
      page.setDefaultTimeout(10000);
      await page.route("**/*", route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
      await page.routeWebSocket("**/*", () => {});
      await page.goto(base + "/tests/request-races.html?mode=app");
      const bell = page.locator('[aria-controls="header-notifications"]');
      await bell.click();
      await page.evaluate(() => {
        const items = [1,2,3,4,5].map(notificationId => ({ notificationId, message: "알림" + notificationId, isRead: false }));
        for (const r of window.race.pending()) window.race.respond(r.index, { items, unreadCount: 5 });
      });
      await page.locator("[data-notification-rows]").waitFor();
      await page.waitForTimeout(800);
      await page.mouse.click(8, 825);
      await checkReverse(page, "[data-notification-rows] > button");
      await page.locator("#header-notifications").waitFor({ state: "detached" });
      if (width > 640) {
        const profile = page.locator('[aria-controls="header-profile"]');
        const nested = page.locator(".profile-menu-jars");
        await profile.click();
        await nested.locator("summary").click();
        await page.waitForTimeout(800);
        await page.keyboard.press("Escape");
        await checkReverse(page, ".profile-menu-jars > :not(summary)");
        await page.locator(".profile-menu-jars:not([open])").waitFor();
        await profile.click();
        await checkReverse(page, "#header-profile > *");
        await profile.click();
        await page.waitForTimeout(800);
        assert.equal(await profile.getAttribute("aria-expanded"), "true");
        await page.keyboard.press("Escape");
        await page.locator("#header-profile").waitFor({ state: "detached" });
      }
      await page.emulateMedia({ reducedMotion: "reduce" });
      await bell.click();
      await bell.click();
      assert.equal(await page.locator("#header-notifications").count(), 0);
      console.log("Header menu OK", width);
      await page.close();
    }
  } finally { await browser.close(); }
})();
