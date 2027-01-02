/** 실제 React 화면의 생성 선택, 제작 단계, 9개 스타일, 카드 목록을 검증한다.
 * 모든 API, 소켓은 대역으로 처리하고 외부 통신은 차단한다. 운영/유료 AI 시험이 아니다.
 */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { base } = require("./test-server.cjs");
const { shelfCards } = require("./shelf-cards.cjs");
const output = path.resolve(__dirname, '../../build/creation-shelf');

(async () => {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, reducedMotion: 'reduce' });
  const errors = [], generated = [], listRequests = [], unexpected = [], external = [];
  let listMode = 'normal';
  const items = Array.from({ length: 9 }, (_, i) => ({ jarId: i + 1, name: ['우리의 작은 순간', '친구들과의 봄날', '가족의 하루'][i % 3],
    description: i === 6 ? '아주 긴 설명과 이름도 카드의 크기를 깨뜨리지 않고 안정적으로 읽을 수 있어야 해요. '.repeat(8) : '함께 모은 소중한 기억을 차곡차곡 담아요.',
    theme: ['DEW', 'SPRING', 'SAND'][i % 3], memberCount: i + 1, maxMembers: 10, myRole: ['OWNER', 'ADMIN', 'MEMBER'][i % 3],
    openAt: '2026-12-25T12:00:00+09:00', isOpen: i === 2,
    design: i % 3 === 1 ? null : { designType: 'ORIGINAL', bodyStyle: i % 3 === 0 ? 'CAT' : 'STAR',
      imageUrl: `${base}/images/ai-styles/${i % 3 === 0 ? 'watercolor' : 'cute-2d'}.webp`, slotCenterX: .5, slotCenterY: .28, slotSizeRatio: .2, slotStyle: 'CAPSULE' } }));
  let draft = { draftId: 10, status: 'ACTIVE', selectedDesignType: 'ORIGINAL', selectedGenerationId: null, bodyStyle: null,
    slotCenterX: .5, slotCenterY: .25, slotSizeRatio: .3, slotStyle: 'CAPSULE', generations: [], cutoutRegions: [] };
  await context.routeWebSocket(/.*/, ws => ws.onMessage(frame => {
    if (frame.startsWith('CONNECT')) ws.send('CONNECTED\nversion:1.2\nheart-beat:0,0\n\n\0');
  }));
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname;
    const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ data }) });
    if (p.startsWith('/api/')) {
      if (p === '/api/v1/me') return json({ userId: 999, name: '로컬 화면 시험' });
      if (p.endsWith('/onboarding')) return json({ version: 1, items: ['WELCOME', 'JAR_LIST', 'JAR_CREATE', 'JAR_DETAIL', 'JAR_INVITE', 'DAILY_DRAW'].map(tutorialKey => ({ tutorialKey, handled: true, status: 'COMPLETED' })) });
      if (p.endsWith('/csrf')) return json({ token: 'test-only', headerName: 'X-XSRF-TOKEN' });
      if (p.endsWith('/unread-count')) return json({ unreadCount: 0 });
      if (p.endsWith('/support/permissions')) return json({ operator: false });
      if (p === '/api/v1/jars' && req.method() === 'GET') {
        listRequests.push(url.search);
        if (listMode === 'error') return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { message: '목록 시험 오류' } }) });
        if (listMode === 'empty') return json({ items: [], totalElements: 0, totalPages: 0, page: 0 });
        const page = Number(url.searchParams.get('page') || 0);
        const size = Number(url.searchParams.get('size') || 9);
        const allItems = [...items, ...items.slice(0, 2).map((item, index) => ({ ...item, jarId: 10 + index }))];
        return json({ items: allItems.slice(page * size, (page + 1) * size), totalElements: allItems.length, totalPages: Math.ceil(allItems.length / size), page });
      }
      if (p === '/api/v1/design-drafts') return json({ items: [], page: 0, totalPages: 0, totalElements: 0 });
      if (p === '/api/v1/design-drafts/10') return json(draft);
      if (p === '/api/v1/design-drafts/11') return json({ ...draft, draftId: 11, selectedDesignType: 'BODY_ONLY', bodyStyle: 'BEAR' });
      if (p.endsWith('/preview')) return json({ previewUrl: `${base}/images/ai-styles/cute-2d.webp` });
      if (p.endsWith('/generations') && req.method() === 'POST') {
        const body = req.postDataJSON(); generated.push(body.style);
        const generationId = 100 + generated.length;
        draft = { ...draft, generations: [...draft.generations, { generationId, style: body.style, status: 'SUCCEEDED' }] };
        return json({ generationId }, 202);
      }
      if (p.endsWith('/inquiries')) return json({ items: [] });
      unexpected.push(`${req.method()} ${p}`);
      return json({ items: [] });
    }
    if (url.origin === base) return route.continue();
    external.push(url.origin); return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  // 이어 만들기는 투입구부터 보인다. 저장된 설정을 지우지 않고 AI 화면으로 돌아간다.
  async function reopenStudio() {
    await page.goto(base + '/jars/design/new?draft=10');
    await page.locator('[data-design-step="4"]').waitFor();
    assert.equal(await page.locator('.ai-flowers, [data-design-step="5"]').count(), 0);
    const toggle = page.locator('.design-progress-toggle');
    if (await toggle.isVisible() && await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
    await page.locator('.design-progress').getByRole('button', { name: /사진 배치와 AI 꾸미기/ }).click();
    await page.locator('.ai-flowers').getByRole('button', { name: /너의 이름은/ }).waitFor();
  }
  const noOverflow = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, '가로 스크롤 없음');
  const checkPageBackground = async () => {
    const background = page.locator('[aria-hidden="true"][class~="bg-[#eef8f5]"]');
    await background.waitFor();
    const box = await background.boundingBox();
    assert.ok(box.height + box.y >= page.viewportSize().height, '로그인 배경이 화면 하단까지 이어져야 한다');
    assert.equal(await background.evaluate(node => getComputedStyle(node).pointerEvents), 'none');
  };
  const capture = name => page.screenshot({ path: path.join(output, name + '.png'), fullPage: true });
  try {
    await page.goto(base + '/jars/new');
    await page.getByRole('heading', { name: '어떤 저금통을 만들어볼까요?' }).waitFor();
    const creationCards = page.getByRole('group', { name: '저금통 만들기 방식' }).getByRole('link');
    async function checkCardGrid(singleColumn = false) {
      assert.deepEqual(await creationCards.evaluateAll(cards => cards.map(card => card.getAttribute('href'))),
        ['/jars/design/new', '/jars/design/new?catalog=1', '/jars/design/new?mode=image-only&step=image']);
      const [first, second, third] = await creationCards.evaluateAll(cards => cards.map(card => {
        const { x, y } = card.getBoundingClientRect();
        return { x, y };
      }));
      if (singleColumn) {
        assert.ok([second, third].every(card => card.x === first.x), '제작 카드가 모바일에서는 한 열로 표시돼야 한다');
        assert.ok(first.y < second.y && second.y < third.y);
      } else {
        assert.equal(first.y, second.y);
        assert.equal(second.y, third.y);
        assert.ok(first.x < second.x && second.x < third.x);
      }
      assert.doesNotMatch(await creationCards.allTextContents().then(items => items.join(' ')), /[→➜›]/);
    }
    await checkCardGrid();
    await noOverflow(); await capture('choices-desktop');
    await creationCards.getByText('준비된 모양 고르기', { exact: true }).click();
    await page.getByRole('button', { name: '저금통 모양만 사용하기', exact: true }).waitFor();
    assert.equal(await page.locator('nav[aria-label="준비된 모양 종류"]').count(), 0);
    await page.getByRole('button', { name: '저금통 모양만 사용하기', exact: true }).click();
    await page.getByRole('link', { name: '클래식', exact: true }).click();
    await page.locator('.catalog-card [data-default-jar-artwork]').first().waitFor();
    assert.equal(new URL(page.url()).pathname, '/jars/design/new');
    assert.equal(await page.locator('.catalog-card [data-default-jar-artwork]').count(), 6);
    assert.equal(await page.locator('.catalog-card:has(.classic-particle)').count(), 6);
    assert.ok(await page.locator('.jar-body-choice-preview .classic-particle').count() > 0);
    await page.getByRole('button', { name: '다음 페이지', exact: true }).click();
    await page.getByRole('button', { name: '달빛 저금통', exact: true }).click();
    await page.locator('.catalog-caption').getByText('달빛 저금통', { exact: true }).waitFor();
    assert.equal(await page.locator('.catalog-caption').innerText(), '달빛 저금통');
    const classicUrl = page.url();
    await page.locator('.catalog-start').click();
    await page.locator('input[name="name"]').waitFor();
    assert.equal(await page.locator('input[name="name"]').inputValue(), '달빛 밤하늘 저금통');
    // 그림을 저장하지 않은 새 작업도 뒤로 가면 선택한 테마와 목록 페이지로 돌아와야 한다.
    await page.goBack();
    await page.locator('.catalog-caption h2').waitFor({ timeout: 8000 });
    assert.equal(page.url(), classicUrl);
    assert.equal(await page.locator('.catalog-caption h2').innerText(), '달빛 저금통');
    assert.equal(await page.getByRole('button', { name: '달빛 저금통', exact: true }).getAttribute('aria-pressed'), 'true');
    await page.goForward();
    await page.locator('input[name="name"]').waitFor();
    await checkPageBackground();
    await page.goto(base + '/jars/new');
    await creationCards.getByText('준비된 모양 고르기', { exact: true }).click();
    const photoEntry = page.getByRole('button', { name: '사진이나 그림 함께 담기', exact: true });
    await photoEntry.waitFor();
    assert.equal(await page.locator('.catalog-card').count(), 0);
    await page.getByRole('button', { name: '저금통 모양만 사용하기', exact: true }).click();
    await page.locator('.catalog-card').first().waitFor();
    assert.equal(await page.locator('.catalog-card .plush-stage[data-framed="false"]').count(), 6);
    await page.goBack();
    await photoEntry.click();
    await page.locator(".catalog-card").first().waitFor();
    assert.equal(await page.locator('nav[aria-label="준비된 모양 종류"]').count(), 0);
    const cards = page.locator('.catalog-card');
    assert.equal(await cards.count(), 6);
    // 카드만 축소 리소스를 사용하고 선택한 원화는 별도로 유지한다.
    assert.equal(await cards.locator('image[href*="/thumbnails/"]').count(), 6);
    assert.equal(await page.locator('.jar-body-choice-preview image[href*="/thumbnails/"]').count(), 0);
    assert.equal(await page.locator('.catalog-card .plush-stage[data-framed="true"]').count(), 6);
    await page.setViewportSize({width: 1280, height: 720});
    assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), 720);
    const grid = await page.locator('.catalog-grid').boundingBox();
    const catalogPreview = await page.locator('.jar-body-choice-preview').boundingBox();
    assert.ok(Math.abs(grid.y + grid.height - catalogPreview.y - catalogPreview.height) < 1);
    for (const [width, height] of [[1280, 720], [390, 844]]) {
      await page.setViewportSize({ width, height });
      const bar = await page.locator('.catalog-search').boundingBox();
      const panel = await page.locator('.jar-body-choice-preview').boundingBox();
      assert.ok(Math.abs(bar.x - panel.x) < 1 && Math.abs(bar.width - panel.width) < 1);
      assert.equal(await page.getByRole('button', { name: /^(모양만 사용|사진 담기)$/ }).count(), 0);
      await noOverflow();
    }
    await page.setViewportSize({width: 1440, height: 1100});
    await page.getByRole('button', { name: '다음 페이지', exact: true }).click();
    assert.equal(await page.locator('.catalog-pages span').innerText(), '2 / 2');
    assert.ok(await page.getByRole('button', { name: '다음 페이지', exact: true }).isDisabled());
    assert.deepEqual(await cards.locator('.catalog-name').allTextContents(),
      ['조약돌 해달', '쑥스러운 여우', '스케이트 펭귄', '귀여운 고래', '도토리 다람쥐', '별빛 유니콘']);
    await cards.first().click();
    const search = page.getByRole('searchbox', { name: '모양 검색' });
    await search.fill('코기');
    await page.getByText('일치하는 모양이 없어요.', { exact: true }).waitFor();
    await search.fill('달빛 고양이');
    await page.getByRole('button', { name: '하품하는 고양이', exact: true }).click();
    await page.locator('.catalog-caption').getByText('하품하는 고양이', { exact: true }).waitFor({timeout: 6000});
    await search.fill('');
    assert.equal(await page.locator('.catalog-caption').innerText(), '하품하는 고양이');
    await checkPageBackground();
    assert.ok(page.url().includes("catalogMode=photo"));
    await page.goto(base + '/jars/design/new?draft=11');
    await page.getByRole('heading', { name: '투입구 꾸미기' }).waitFor();
    await checkPageBackground();
    await page.goto(base + '/jars/new');
    await creationCards.getByText('직접 만들기', { exact: true }).click();
    await page.locator('.design-progress [aria-current="step"]').filter({ hasText: '틀 만들기 또는 선택' }).waitFor();
    await checkPageBackground();
    assert.equal(await page.locator('.design-progress li[data-status="current"]').count(), 1);
    await capture('progress-desktop');
    const tools = page.getByRole('group', { name: '그리기 도구', exact: true });
    const workshop = page.getByRole('region', { name: '저금통 틀 그림판' });
    const bodyCanvas = workshop.locator('.studio-canvas-paper');

    // 화면 폭을 바꾸면 폰트와 스크롤 위치가 다시 계산된다. 같은 프레임에서 두 영역을 함께 측정한다.
    async function measureWorkshop() {
      const layout = await workshop.evaluate(async region => {
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const tools = region.querySelector('.studio-tools').getBoundingClientRect();
        const canvas = region.querySelector('.studio-canvas-paper').getBoundingClientRect();
        return { width: innerWidth, tools: tools.toJSON(), canvas: canvas.toJSON() };
      });
      for (const rect of [layout.tools, layout.canvas]) {
        assert.ok(rect.width > 0 && rect.height > 0, '도구와 그림판이 모두 표시돼야 합니다. ' + JSON.stringify(layout));
      }
      return layout;
    }
    const toolHelp = tools.getByText('선택한 도구 사용법', { exact: true });
    await tools.getByRole('status').filter({ hasText: '모양을 그리거나 도형에서 기본 틀을 골라주세요.' }).waitFor();
    await toolHelp.click();
    await tools.getByText(/펜으로 닫힌 테두리를 그려주세요/).waitFor();
    await tools.getByRole('button', { name: '채우기', exact: true }).click();
    await tools.getByText(/선택한 색으로 누른 공간만 채워요/).waitFor();
    const desktop = await measureWorkshop();
    assert.ok(desktop.tools.right < desktop.canvas.left, 'PC에서는 도구 안내가 그림판 왼쪽 ' + JSON.stringify(desktop));
    await page.setViewportSize({ width: 390, height: 900 });
    const mobile = await measureWorkshop();
    assert.equal(mobile.width, 390);
    assert.ok(mobile.tools.bottom <= mobile.canvas.top, '모바일에서는 도구 안내가 그림판 위쪽 ' + JSON.stringify(mobile));
    await noOverflow();
    await page.setViewportSize({ width: 1440, height: 1100 });
    await tools.getByRole('button', { name: /도형/ }).click();
    await page.getByRole('button', { name: '둥근 틀', exact: true }).click();
    await tools.getByRole('button', { name: '채우기', exact: true }).click();
    await tools.getByRole('button', { name: '색상 #ef4444', exact: true }).click();
    const bodyDrawing = bodyCanvas.locator('canvas');
    await bodyDrawing.click();
    await page.getByRole('button', { name: '틀 선택하기' }).click();
    await page.getByRole('button', { name: '사진 및 그림 추가하기' }).click();
    const finishDrawing = page.getByRole('button', { name: '그림 완성하기' });
    const editDrawing = page.getByRole('button', { name: '그림 수정하기' });
    await finishDrawing.click();
    await page.locator('.scope-trace').first().waitFor({state:'attached'});
    assert.equal(await page.locator('.scope-actions label').count(), 2);
    await editDrawing.click();
    const drawing = page.getByRole('region', { name: '그림판', exact: true }).locator('canvas');
    await drawing.click();
    await page.getByRole('button', { name: /미리보기 갱신/ }).click();
    await page.getByText('그린 그림을 사용할 수 있어요.', { exact: true }).waitFor();
    const preview = page.locator('.studio-preview-stage [data-jar-body="CUSTOM"]');
    const checkPreviewLayers = async () => {
      await preview.locator('img').nth(1).waitFor();
      const pixels = await preview.evaluate(async element => {
        const [body, picture] = element.querySelectorAll('img');
        const sample = async (image, x, y) => {
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 480;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(image, 0, 0, 480, 480);
          return [...ctx.getImageData(x, y, 1, 1).data];
        };
        return {
          fill: await sample(body, 240, 240),
          blank: await sample(picture, 40, 40),
          ink: await sample(picture, 240, 240),
          background: getComputedStyle(picture.parentElement.parentElement).backgroundColor,
        };
      });
      assert.deepEqual(pixels.fill, [239, 68, 68, 255]);
      assert.equal(pixels.blank[3], 0);
      assert.ok(pixels.ink[3] > 0);
      assert.equal(pixels.background, 'rgba(0, 0, 0, 0)');
    };
    await checkPreviewLayers();
    await finishDrawing.click();
    await page.getByRole('radio', {name:'안쪽 그림만 변환'}).waitFor({state:'attached'});
    assert.equal(await page.locator('.scope-actions label').count(), 3);
    // 같은 선택을 유지해도 큰 미리보기는 입력 없이 다음 주기로 이어져야 한다.
    for (const mode of ['whole', 'inside', 'original']) {
      await page.locator('.scope-actions label:has([data-mode="' + mode + '"])').click();
      await page.mouse.move(1, 1);
      const preview = page.locator('.scope-stage [data-mode="' + mode + '"]');
      assert.ok(await preview.evaluate(el => matchMedia('(prefers-reduced-motion: reduce)').matches ||
        el.getAnimations({subtree:true}).some(a => a.effect.getTiming().iterations === Infinity && a.playState === 'running')));
    }
    assert.equal(await page.locator('.scope-actions button').innerText().then(text => text.includes('투입구 꾸미기')), true);
    await editDrawing.click();
    await page.locator('.image-input-studio').getByRole('button', {name:'실행 취소'}).click();
    await finishDrawing.click();
    assert.equal(await page.getByRole('radio', { name:'안쪽 그림만 변환' }).count(), 0);
    await editDrawing.click();
    await page.locator('.image-input-studio').getByRole('button', {name:'다시 실행'}).click();
    await page.getByRole('button', { name:/미리보기 갱신/ }).click();
    const transparentPng = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 480;
      canvas.getContext('2d').fillRect(220, 220, 40, 40);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await page.getByRole('tab', { name: '이미지 불러오기', exact: true }).click();
    await page.getByLabel('외부 이미지 선택').setInputFiles({ name: 'transparent.png', mimeType: 'image/png', buffer: Buffer.from(transparentPng, 'base64') });
    await page.getByRole('status').filter({ hasText: '선택한 사진을 사용할 수 있어요.' }).waitFor();
    await checkPreviewLayers();
    await page.goto(base + '/jars/design/new?mode=image-only&step=image');
    await page.locator('.design-progress [aria-current="step"]').filter({ hasText: '그림이나 이미지 담기' }).waitFor();
    await checkPageBackground();
    const progressTotal = page.locator('.design-progress-total');
    assert.equal(await progressTotal.innerText(), '1/4단계');
    assert.equal(await page.locator('.design-progress li').count(), 4);
    assert.equal(await page.locator('.design-progress li[data-status="complete"]').count(), 0);
    await reopenStudio();
    await page.locator('.ai-flowers').getByRole('button', { name: /너의 이름은/ }).waitFor();
    assert.equal(await page.locator('button[aria-pressed]').filter({ has: page.locator('img[src*="ai-styles"]') }).count(), 9);
    for (const [id, label] of [['SHIN_CHAN', '짱구'], ['GHIBLI', '지브리'], ['YOUR_NAME', '너의 이름은']]) {
      const choice = page.locator('.ai-flowers').getByRole('button', { name: new RegExp(label) });
      await choice.click(); assert.equal(await choice.getAttribute('aria-pressed'), 'true');
      await page.getByRole('button', { name: '✦ 한 장 만들기', exact: true }).click();
      await page.waitForFunction(count => document.querySelectorAll('select option').length >= count, 1);
      await page.getByRole('button', { name: '↻ 다시 만들기', exact: true }).waitFor();
      assert.equal(generated.at(-1), id);
    }
    assert.deepEqual(generated, ['SHIN_CHAN', 'GHIBLI', 'YOUR_NAME']);
    await page.getByRole('button',{name:'원본',exact:true}).click();
    await page.getByRole('button',{name:/원본 사용하기/}).click();
    await page.getByRole('button',{name:'이 모습으로 계속하기'}).click();
    await page.getByRole('button',{name:/이름 붙이기 →/}).click();
    await page.locator('.design-progress [aria-current="step"]').filter({ hasText: '이름 붙이기' }).waitFor();
    assert.equal(await progressTotal.innerText(), '4/4단계');
    const progress = page.getByRole('navigation', { name: '디자인 제작 순서' });
    await progress.getByRole('button', { name: /투입구와 배경/ }).click();
    await page.locator('.design-progress [aria-current="step"]').filter({ hasText: '투입구와 배경' }).waitFor();
    assert.equal(await progressTotal.innerText(), '3/4단계');
    await progress.getByRole('button', { name: /사진 배치와 AI 꾸미기/ }).click();
    await page.locator('.design-progress [aria-current="step"]').filter({ hasText: '사진 배치와 AI 꾸미기' }).waitFor();
    assert.equal(await progressTotal.innerText(), '2/4단계');
    await page.locator('.ai-flowers').getByRole('button', { name: /너의 이름은/ }).scrollIntoViewIfNeeded();
    await capture('styles-desktop');
    await page.getByRole('group', { name: 'AI 스타일 선택', exact: true }).screenshot({ path: path.join(output, 'style-picker-desktop.png') });
    await page.goto(base + '/jars');
    await shelfCards(page).first().waitFor();
    await page.getByRole('heading', { name: '내 저금통', exact: true }).waitFor();
    await page.getByText('총 11개', { exact: true }).waitFor();
    const panelBackgrounds = await page.locator('.jar-shelf-heading, .jar-shelf-controls').evaluateAll(panels => panels.map(panel => {
      const style = getComputedStyle(panel);
      return [style.backgroundColor, style.backgroundImage];
    }));
    assert.deepEqual(panelBackgrounds, [['rgb(255, 253, 248)', 'none'], ['rgb(255, 253, 248)', 'none']]);
    assert.equal(await shelfCards(page).count(), 9);
    const shelfRows = await shelfCards(page).evaluateAll(nodes => nodes.slice(0, 3).map(node => node.getBoundingClientRect().top));
    assert.ok(shelfRows.every(y => Math.abs(y - shelfRows[0]) < 2), 'PC 3열 카드');
    // 공통 헤더의 기존 목록 조회는 별도이며 보관함 페이지가 9개 단위로 요청하는지 확인한다.
    assert.ok(listRequests.some(search => new URLSearchParams(search).get('size') === '9'));
    assert.equal(await shelfCards(page).locator('a, button').count(), 0, '중첩 링크/버튼 없음');
    await noOverflow(); await capture('shelf-desktop');
    await page.getByRole('button', { name: '다음', exact: true }).click();
    await page.getByText('2 / 2', { exact: true }).waitFor();
    await shelfCards(page).nth(1).waitFor();
    assert.equal(await shelfCards(page).count(), 2);
    const pageSize = page.getByRole('group', { name: '한 페이지에 표시할 저금통 개수' });
    for (const size of [1, 3, 9]) {
      const choice = pageSize.getByRole('button', { name: `${size}개`, exact: true });
      await choice.click();
      const matchingCards = shelfCards(page, size);
      await matchingCards.first().waitFor();
      assert.equal(await choice.getAttribute('aria-pressed'), 'true');
      assert.equal(await matchingCards.count(), size);
    }
    for (const width of [768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(base + '/jars'); await shelfCards(page).first().waitFor();
      // 긴 목록의 마지막 카드와 페이지 버튼까지 배치된 다음 전체 화면을 캡처한다.
      const nextShelfPage = page.getByRole('button', { name: '다음', exact: true });
      await nextShelfPage.scrollIntoViewIfNeeded();
      await nextShelfPage.click({ trial: true });
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await noOverflow(); await capture('shelf-' + width);
      if (width < 560) {
        const positions = await shelfCards(page).evaluateAll(nodes => nodes.slice(0, 2).map(n => n.getBoundingClientRect().top));
        assert.ok(positions[1] > positions[0], '모바일 1열 카드');
      }
      await nextShelfPage.click();
      await page.getByText('2 / 2', { exact: true }).waitFor();
      await shelfCards(page).nth(1).waitFor();
      assert.equal(await shelfCards(page).count(), 2);
      await page.goto(base + '/jars/new'); await creationCards.first().waitFor();
      await checkCardGrid(width <= 640);
      await noOverflow(); await capture('choices-' + width);
      await reopenStudio();
      await checkPageBackground();
      await noOverflow(); await capture('styles-' + width);
    }
    listMode = 'empty'; await page.goto(base + '/jars');
    await page.getByText('아직 참여 중인 저금통이 없어요.', { exact: true }).waitFor();
    listMode = 'error'; await page.reload();
    await page.getByText('목록 시험 오류', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpected, []);
    console.log(JSON.stringify({ status: 'PASSED', styles: generated, screenshots: output, listRequests: listRequests.length, externalBlocked: [...new Set(external)] }, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
