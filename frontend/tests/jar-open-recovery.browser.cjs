// 공개 여부는 서버 응답으로만 결정한다.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const { base } = require("./test-server.cjs");

// 공개 여부는 서버 응답으로만 결정한다. 예정 시각에 일시 장애가 발생해도 다음 확인이 이어져야 한다.
(async () => {
  const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 950 } });
      await page.route("**/*", route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
      await page.routeWebSocket("**/*", () => {});
      await page.goto(base + "/tests/user-state-preview.html");
      await page.getByRole("button", { name: "쪽지 확인", exact: true }).waitFor();
      await page.evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.getContext("2d").fillRect(5, 5, 110, 110);
        window.fixture.jar.design = {
          designType: "ORIGINAL", imageUrl: canvas.toDataURL() + "#first",
          imageTextureUrl: "/api/v1/jars/7/design/texture?part=IMAGE",
        };
        window.dispatchEvent(new Event("focus"));
      });
      await page.getByRole("button", { name: "3D로 보기", exact: true }).press("Enter");
      const rendered = page.locator('[data-jar-rendered="true"] canvas');
      await rendered.first().waitFor();
      await page.evaluate(() => {
        const { jar } = window.fixture;
        jar.design = { ...jar.design, imageUrl: jar.design.imageUrl.replace("#first", "#renewed") };
        jar.openAt = new Date(Date.now() - 1000).toISOString();
        window.fixture.failNextPoll = true;
        window.dispatchEvent(new Event("focus"));
      });
      await page.locator('img[src$="#renewed"]').first().waitFor({ state: "attached" });
      await page.waitForFunction(() => !window.fixture.failOpenCheck);
      await rendered.first().waitFor();
      const modal = page.getByRole("dialog", { name: "추억으로 가는 기차" });
      assert.equal(await modal.count(), 0);
      await page.evaluate(() => { window.fixture.jar.isOpen = true; });
      await modal.waitFor({ timeout: 12000 });
      assert.equal(await modal.count(), 1);
      await page.goto(base + "/tests/user-state-preview.html");
      await page.getByRole("button", { name: "쪽지 확인", exact: true }).waitFor();
      await page.evaluate(() => { window.fixture.jar.openAt = new Date(Date.now() + 1500).toISOString(); });
      await page.getByRole("link", { name: "내 저금통 시험" }).click();
      await page.locator(".jar-shelf-status").first().waitFor();
      await page.evaluate(() => { window.fixture.jar.isOpen = true; });
      await page.getByText("열림", { exact: true }).first().waitFor({ timeout: 12000 });
      console.log("PASS open recovery, 3D and scheduled shelf refresh", width);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
