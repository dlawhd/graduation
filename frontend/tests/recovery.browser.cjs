// 실제 홈과 회원가입 라우트를 사용한다.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const { base } = require("./test-server.cjs");

// 실제 홈과 회원가입 라우트를 사용한다. 인증 요청은 로컬에서 종료한다.
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const scenario of ["storage", "transient", "chunk"]) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      let offline = scenario === "chunk";
      let documents = 0;
      let attempts = 0;
      await page.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin !== base) return route.abort();
        if (route.request().resourceType() === "document") documents++;
        if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 401, json: {} });
        if (/\/SignupPage[.-]/.test(url.pathname)) {
          attempts++;
          if (offline || (scenario === "transient" && attempts === 1)) return route.abort();
        }
        return route.continue();
      });
      if (scenario === "storage") await page.addInitScript(() => {
        for (const key of ["sessionStorage", "localStorage"]) {
          Object.defineProperty(window, key, { get() { throw new DOMException("blocked", "SecurityError"); } });
        }
      });
      await page.goto(base);
      await page.getByText("회원가입", { exact: true }).first().click();
      if (offline) {
        await page.getByRole("heading", { name: "화면을 불러오지 못했어요" }).waitFor();
        assert.equal(documents, 1, "입력 내용 손실을 방지하기 위해 자동 새로고침하지 않는다");
        assert.equal(await page.getByRole("link", { name: "홈으로 돌아가기" }).getAttribute("href"), "/");
        offline = false;
        await page.getByRole("button", { name: "다시 불러오기" }).click();
      }
      await page.getByText("로그인으로 돌아가기", { exact: false }).first().waitFor();
      if (scenario === "transient") {
        assert.equal(attempts, 2, "일시적인 실패는 한 번만 다시 요청한다");
        assert.equal(documents, 1);
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
