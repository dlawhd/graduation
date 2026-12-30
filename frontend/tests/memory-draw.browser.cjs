/** 실제 뽑기 모달과 조회 훅에서 목록 사진, 늦은 응답, 모바일 복귀를 함께 확인한다. */
const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { base } = require("./test-server.cjs");

// 화면 폭이 바뀌면 글꼴과 줄바꿈 때문에 목록 높이가 달라진다. 실제로 그려진 두 프레임을 비교한다.
async function measureHistory(body) {
  return body.evaluate(async el => {
    await document.fonts.ready;
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    let previous;
    for (let i = 0; i < 30; i++) {
      await frame();
      const current = { top: el.scrollTop, max: el.scrollHeight - el.clientHeight, width: el.clientWidth };
      if (previous && current.top === previous.top && current.max === previous.max && current.width === previous.width) {
        return current;
      }
      previous = current;
    }
    throw new Error("뽑기 목록 위치가 안정되지 않음 " + JSON.stringify(previous));
  });
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 760 }, reducedMotion: "reduce", hasTouch: true });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => { window.__MEMORYJAR_AUDIT_TEST__ = true; });
    const photo = "/api/v1/files/attachments/77/content";
    const items = ["첫눈이 온 날", "늦은 응답", "편지 한 장", "다시 읽기", "겨울 산책"].map((title, index) => ({
      title, drawId: index + 1, noteId: index + 1, drawDate: "2026-12-" + (27 - index),
      coverUrl: index === 0 ? photo : null,
    }));
    let calls = 0;
    const slow = Promise.withResolvers();
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      const ok = data => route.fulfill({ json: { data } });
      if (path === photo) return route.fulfill({ path: "src/features/jarDetail/scenery/snow.webp" });
      if (path.endsWith("/daily-draw/today")) return ok({ totalDrawableCount: 5, drawnCount: 5, remainingCount: 0 });
      if (path.endsWith("/daily-draw/history")) return ok({ items, totalElements: 5, totalPages: 1, page: 0 });
      if (path.startsWith("/api/v1/jars/10/notes/")) {
        calls++;
        const id = Number(path.split("/").pop());
        if (id === 2) await slow.promise;
        if (id === 4) return route.fulfill({ status: 503, json: {} });
        return ok({ ...items[id - 1], content: "눈 위에 나란히 남은 발자국.", location: "공원", authorName: "나",
          attachments: id === 1 ? [{ contentType: "image/webp", url: photo }] : [] });
      }
      if (path.startsWith("/api/")) return ok({});
      return url.origin === base ? route.continue() : route.abort();
    });
    await page.goto(base + "/tests/audit-regressions.html?view=history");
    const rows = page.locator(".draw-rows button");
    const preview = page.locator(".draw-preview");
    const back = page.getByRole("button", { name: "처음으로" });
    await rows.first().locator("img:not(.draw-placeholder)").evaluate(img => img.decode());
    assert.equal(calls, 0);
    await rows.first().click();
    await preview.getByText("눈 위에 나란히 남은 발자국.").waitFor();
    await preview.locator("img").evaluate(img => img.decode());
    assert.equal(await rows.first().getAttribute("aria-pressed"), "true");
    assert.equal(await rows.locator("svg").count(), 0);
    const colors = await rows.evaluateAll(items => items.map(item => getComputedStyle(item).backgroundColor));
    assert.notEqual(colors[0], colors[1]);
    await back.click();
    await page.getByText("모든 추억을 다 열어봤어요").waitFor();
    const pending = page.waitForRequest(req => req.url().endsWith("/notes/2"));
    await rows.nth(1).click();
    await pending;
    await rows.nth(1).click();
    await rows.nth(2).click();
    await preview.getByText("눈 위에 나란히 남은 발자국.").waitFor();
    assert.equal(calls, 3);
    const done = page.waitForResponse(res => res.url().endsWith("/notes/2"));
    slow.resolve();
    await (await done).finished();
    await preview.locator(".draw-placeholder").waitFor();
    assert.equal(await preview.locator("h3").textContent(), "편지 한 장");
    await rows.nth(3).click();
    await preview.getByText(/요약 정보만/).waitFor();
    await back.click();
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 568 });
      const body = page.locator(".memory-paper-body");
      await measureHistory(body);
      await body.evaluate(el => { el.scrollTop = el.scrollHeight; });
      const before = await measureHistory(body);
      assert.ok(before.top > 0 && Math.abs(before.max - before.top) <= 1, JSON.stringify({ width, before }));
      // tap은 버튼을 자동으로 스크롤할 수 있으므로 앱이 클릭을 받는 순간의 위치도 별도로 남긴다.
      await rows.last().evaluate(row => {
        row.addEventListener("click", () => {
          row.dataset.testScrollTop = String(row.closest(".memory-paper-body").scrollTop);
        }, { once: true, capture: true });
      });
      await rows.last().tap();
      await preview.getByText("눈 위에 나란히 남은 발자국.").waitFor();
      assert.equal(await rows.last().isVisible(), false);
      assert.ok(await body.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollTop === 0));
      await back.tap();
      await rows.last().waitFor();
      const after = await measureHistory(body);
      const selected = Number.parseFloat(await rows.last().getAttribute("data-test-scroll-top"));
      const positions = JSON.stringify({ width, before, selected, after });
      assert.ok(selected > 0 && Math.abs(after.top - selected) <= 1, positions);
      assert.ok(await rows.last().evaluate(el => document.activeElement === el));
    }
    assert.deepEqual(errors, []);
    console.log("PASS daily memory preview and history");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
