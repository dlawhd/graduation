/** 실제 모달, SVG 디자인을 PC/터치 화면에서 검사한다. 외부 요청, 실제 음원 재생, 운영 DB는 사용하지 않는다. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict'), fs = require('node:fs');
const { base } = require("./test-server.cjs");
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true }), passed = [];
  try {
    for (const width of [390, 1280]) {
      const context = await browser.newContext({ viewport: { width, height: 950 }, isMobile: width === 390, hasTouch: width === 390 });
      await context.addInitScript(() => {
        window.audioAudit = { contexts: 0, voices: 0, closed: 0, stops: 0 };
        window.AudioContext = class {
          constructor() { window.audioAudit.contexts++; this.currentTime = 0; this.state = 'running'; this.destination = {}; }
          close() { window.audioAudit.closed++; return Promise.resolve(); }
          createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} }; }
          createOscillator() { window.audioAudit.voices++; return { frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {}, start() {}, stop() { window.audioAudit.stops++; } }; }
        };
      });
      const requests = [], errors = [], pendingImages = [];
      await context.route('**/*', route => {
        const url = new URL(route.request().url()); requests.push(url.pathname);
        if (url.pathname === '/api/v1/jars/7/design/texture') return route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64') });
        if (url.pathname === '/api/v1/jars/7/notes/count') return route.fulfill({ json: {data:127}, headers: {'Access-Control-Allow-Origin':base,'Access-Control-Allow-Credentials':'true'} });
        if (url.origin !== base) return route.abort();
        if (url.pathname === '/tests/opening-opaque.svg') return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480"><rect width="480" height="480" fill="white"/><circle cx="240" cy="135" r="89" fill="#f2ce08"/><ellipse cx="208" cy="126" rx="21" ry="27" fill="white"/><ellipse cx="272" cy="126" rx="21" ry="27" fill="white"/><circle cx="211" cy="127" r="10"/><circle cx="269" cy="127" r="10"/><path d="M192 163Q240 205 290 164M240 224V332M240 252L161 281L147 345M240 252L319 281L333 345M240 332L202 397L164 430M240 332L278 397L316 430" fill="none" stroke="#d9b807" stroke-width="17" stroke-linecap="round"/></svg>' });
        if (url.pathname === '/tests/opening-hang.svg') { pendingImages.push(route); return; }
        if (url.pathname.includes('opening-missing') || url.pathname.includes('opening-body-missing')) return route.fulfill({ status: 404, body: '' });
        if (url.pathname === '/tests/opening-photo.svg') return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480"><rect width="480" height="480" fill="#dbe8d2"/><path d="M0 380L160 240L480 360V480H0Z" fill="#94b79a"/><path d="M200 480Q390 400 235 310" fill="none" stroke="#f6eac6" stroke-width="50"/><circle cx="335" cy="110" r="50" fill="#f1d499"/><text x="90" y="215" fill="#46624c" font-size="30">Our Memory</text></svg>' });
        return route.continue();
      });
      const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
      page.on('console', message => { if (message.type() === 'error' && !message.text().startsWith('Failed to load resource:')) errors.push(message.text()); });
      const modal = page.getByRole('dialog', { name: '추억으로 가는 기차', exact: true });
      const primary = modal.locator('.train-main');
      async function ready(mode = 'prepared') {
        await page.goto(`${base}/tests/jar-opening-preview.html?mode=${mode}`);
        await page.getByRole('button', { name: '오픈 연출 열기', exact: true }).click();
      }
      async function phase(value) { await page.waitForFunction(expected => document.querySelector('.jar-opening-dialog')?.dataset.phase === expected, value); }
      await ready();
      await phase('ready');
      assert.equal(await modal.evaluate(n => n.matches(':modal')), true);
      assert.equal(await page.evaluate(() => window.audioAudit.contexts), 0);
      assert.equal(await modal.locator('[data-jar-body="CLOUD"]').count(), 1);
      assert.equal(await page.getByRole('button', { name: '배경 버튼' }).evaluate(n => { n.focus(); return n === document.activeElement; }), false);
      await primary.click();
      await phase('riding');
      await modal.getByRole('slider').focus();
      await page.keyboard.press('End');
      await phase('complete');
      await modal.getByRole('status').waitFor();
      await modal.locator('.train-arrival .sr-only').nth(2).waitFor({ state:'attached' });
      assert.deepEqual(await modal.locator('.train-arrival .sr-only').allTextContents(), ['142', '5', '127']);
      assert.equal(requests.filter(path => path.endsWith('/notes/count')).length, 1);
      assert.ok(await page.evaluate(() => window.audioAudit.voices > 0));
      await modal.getByText('소리 끄기').click();
      assert.equal(await page.evaluate(() => window.audioAudit.closed), 1);
      assert.ok(await modal.evaluate(n => n.scrollWidth <= n.clientWidth + 1));
      await primary.click();
      assert.equal(await page.evaluate(() => window.openingFixture.viewed), 1);
      for (const mode of ['locked','mismatch']) {
        await ready(mode);
        assert.equal(await modal.count(), 0);
      }
      for (const mode of ['theme','pig','custom','panda','image','opaque','protected','missing','body-error','hang']) {
        await ready(mode);
        await phase('ready');
        if (mode === 'theme') await modal.locator('.jar-snowball-particle').first().waitFor({state:'attached'});
        if (mode === 'missing') {
          await modal.getByText('이미지 다시 불러오기').click();
          await modal.locator('img[src$="opening-photo.svg"]').first().waitFor({state:'attached'});
          assert.equal(await page.evaluate(() => window.openingFixture.reloads), 1);
        }
        if (mode === 'hang') for (const route of pendingImages.splice(0)) await route.abort();
        await modal.getByText(/건너뛰기/).click();
        await phase('complete');
        assert.equal(await page.evaluate(() => window.audioAudit.contexts), 0);
        await page.keyboard.press('Escape');
        await modal.waitFor({state:'detached'});
        assert.equal(await page.evaluate(() => window.openingFixture.closed), 1);
      }
      await ready('pig');
      await modal.locator('[data-jar-body="PIG"]').first().waitFor({state:'attached'});
      await primary.click();
      await phase('riding');
      await page.waitForFunction(() => Number(document.querySelector('.train-timeline input')?.value) > 5);
      await modal.getByText('조금 있다 보기').click();
      await modal.waitFor({state:'detached'});
      assert.equal(await page.evaluate(() => window.audioAudit.closed), 1);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await ready();
      await primary.click();
      await phase('complete');
      await page.evaluate(() => window.openingFixture.lock());
      await modal.waitFor({state:'detached'});
      assert.deepEqual(errors, []);
      passed.push(width);
      await context.close();
    }
    console.log('PASS train journey', passed);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
