// 운영 API와 연결하지 않고 실제 상세 화면에서 삭제 전후의 요청을 검증한다.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const {base}=require('./test-server.cjs');

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    for(const [width,height] of [[1280,800],[390,844],[320,568]]) {
      const page=await browser.newPage({viewport:{width,height},reducedMotion:width===320?'reduce':'no-preference'});
      page.setDefaultTimeout(10000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/*',r=>{
        const url=new URL(r.request().url());
        if(url.pathname.startsWith('/api/v1/files/attachments/')) return r.fulfill({
          contentType:'image/webp',path:'src/features/jarDetail/scenery/thumbnails/'+(url.pathname.includes('/1/')?'coast':'hydrangea')+'.webp'
        });
        return url.origin===base?r.continue():r.abort();
      });
      await page.routeWebSocket('**/ws*',ws=>ws.close());
      await page.goto(base+'/tests/user-state-preview.html');
      const open=page.getByRole('button',{name:'저금통 삭제하기',exact:true});
      const dialog=page.getByRole('dialog',{name:'우리의 시간을 조금 더 간직할까요?'});
      const count=()=>page.evaluate(()=>window.fixture.requests.filter(r=>r.url.endsWith('/deletion-preview')).length);
      await open.waitFor();
      assert.equal(await count(),0);
      await page.evaluate(()=>window.fixture.preview={days:365,memberCount:5,noteCount:127,opened:true,
        media:[{attachmentId:1},{attachmentId:2}]});
      await open.click();
      await dialog.locator('figure img').nth(1).waitFor();
      await dialog.locator('dd [aria-hidden]').filter({hasText:'365일'}).waitFor();
      await dialog.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished)));
      assert.equal(await dialog.evaluate(el=>el.scrollWidth>el.clientWidth || el.scrollHeight>el.clientHeight),false);
      if(process.env.JAR_PREVIEW_SHOTS) await dialog.screenshot({path:'../output/keepsake-'+width+'.png'});
      assert.equal(await count(),1);
      await dialog.getByText('조금 더 간직하기').click();
      await page.evaluate(()=>window.fixture.preview.media.pop());
      await open.click();
      await dialog.locator('figure .keepsake-letter').waitFor();
      assert.equal(await dialog.locator('figure').count(),2);
      await page.keyboard.press('Escape');
      await page.evaluate(()=>window.fixture.preview.opened=false);
      await open.click();
      await dialog.getByText(/아직 만나지 못한/).waitFor();
      assert.equal(await dialog.locator('figure').count(),0);
      await page.keyboard.press('Escape');
      await page.evaluate(()=>window.fixture.preview.noteCount=0);
      await open.click();
      await dialog.getByText(/아직 저금통이 비어/).waitFor();
      await dialog.getByRole('button',{name:'닫기'}).click();
      assert.equal(await page.evaluate(()=>window.fixture.deleteCount||0),0);
      await page.evaluate(()=>window.fixture.previewError=true);
      await open.click();
      await dialog.getByText(/기록을 불러오지 못했어요/).waitFor();
      assert.equal(await count(),5);
      await dialog.getByRole('button',{name:'저금통 삭제'}).click();
      await page.waitForFunction(()=>window.fixture.deleteCount===1);
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('Passed',width,height);
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
