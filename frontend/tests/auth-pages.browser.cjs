// 실제 인증 화면을 열되 이메일은 보내지 않고 만료 시각을 로컬에서 제공한다.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const { base } = require("./test-server.cjs");

// 실제 인증 화면을 열되 이메일은 보내지 않고 만료 시각을 로컬에서 제공한다.
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 844 } });
      page.setDefaultTimeout(10000);
      const errors = [];
      let sends = 0;
      page.on("pageerror", error => errors.push(error.message));
      await page.route("**/*", route => {
        const url = new URL(route.request().url());
        if (!url.pathname.startsWith("/api/")) return url.origin === base ? route.continue() : route.abort();
        if (url.pathname.endsWith("/csrf")) return route.fulfill({ json: { data: { token: "local" } } });
        if (url.pathname.endsWith("/login-id-recovery/email-verifications")) {
          sends++;
          return route.fulfill({ json: { data: { expiresAt: new Date(Date.now() + 300000).toISOString() } } });
        }
        return route.fulfill({ status: 401, json: {} });
      });
      for (const [path, title] of [["signup", "새로운 추억을 시작해요"], ["find-password", "비밀번호를 다시 설정할게요"], ["find-id", "아이디를 찾아드릴게요"]]) {
        await page.goto(base + "/" + path);
        await page.getByRole("heading", { name: title }).waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      await page.clock.install();
      await page.locator("#find-login-id-email").fill("test@example.com");
      await page.getByRole("button", { name: "인증번호 받기" }).click();
      await page.getByText(/05:00|04:5\d/).first().waitFor();
      await page.clock.fastForward(61000);
      await page.getByRole("button", { name: "다시 받기" }).waitFor();
      await page.clock.fastForward(240000);
      await page.getByText("00:00", { exact: true }).waitFor();
      assert.equal(sends, 1);
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})();
