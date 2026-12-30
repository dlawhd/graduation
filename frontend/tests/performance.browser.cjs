// 합성 도안으로 실제 렌더러를 실행한다.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const { base } = require("./test-server.cjs");

// 합성 도안으로 실제 렌더러를 실행한다. 머신별 속도 차이 때문에 구간 누락만 실패로 본다.
(async () => {
  const { body3DTimingReport } = await import("../src/features/jarDesign/body3DTiming.mjs");
  const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 850 } });
      await page.goto(base + "/tests/jar-3d-timing.html");
      for (const id of ["create-custom", "create-irregular", "create-prepared"]) {
        await page.locator("select").first().selectOption(id);
        await page.locator("[data-timing-fixture]").getByRole("button", { name: "3D로 보기" }).click();
        await page.waitForFunction(key => JSON.parse(document.querySelector("[data-timing-results]").textContent).some(row => row.caseId === key), id);
        const row = JSON.parse(await page.locator("[data-timing-results]").textContent()).at(-1);
        const { timingsMs } = body3DTimingReport(row);
        for (const key of ["clickToRenderReturn", "rendererInit", "bodyGeometry", "renderSubmitCpu"]) {
          assert.ok(Number.isFinite(timingsMs[key]) && timingsMs[key] >= 0, key);
        }
        console.log(width, id, JSON.stringify(timingsMs));
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
