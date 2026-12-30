// 실제 문의 화면에 합성 문의를 공급하고 외부 연결은 차단한다.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const { base } = require("./test-server.cjs");

// 실제 문의 화면에 합성 문의를 공급하고 외부 연결은 차단한다.
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true}),passed=[];
 try { for(const width of [1280,390]){
  const o=await browser.newPage({viewport:{width,height:950}});
  await o.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const errors=[];
  o.on('pageerror',error=>errors.push(error.message));
  await o.goto(base+'/tests/support-preview.html?role=operator&inbox=1&entry=/admin/support/inquiries');
  const list=o.getByRole('complementary',{name:'운영 문의 목록'});
  const filterBar=o.getByRole('navigation',{name:'문의 처리 상태'});
  await list.getByText('NEW',{exact:true}).waitFor();
  await list.getByText('새 메시지',{exact:true}).waitFor();
  assert.equal(await o.evaluate(()=>window.fixture.requests.some(r=>r.url.endsWith('/view')||r.url.endsWith('/read'))),false);
  await filterBar.getByRole('button',{name:/안 읽음 2/}).click();
  await list.getByText('검증 문의 3',{exact:true}).waitFor({state:'detached'});
  await list.getByText('검증 문의 1',{exact:true}).click();
  await filterBar.getByRole('button',{name:/안 읽음 1/}).waitFor();
  await list.getByText('NEW',{exact:true}).waitFor({state:'detached'});
  await o.getByRole('heading',{level:2,name:'검증 문의 1'}).waitFor();
  await filterBar.getByRole('button',{name:/완료 1/}).click();
  await list.getByText('검증 문의 3',{exact:true}).waitFor();
  await filterBar.getByRole('button',{name:/답변 대기 2/}).click();
  await list.getByText('새 메시지',{exact:true}).waitFor();
  assert.equal(await o.evaluate(()=>window.fixture.requests.filter(r=>r.url.endsWith('/read')).length),1);
  passed.push({width,test:'operator-inbox-explicit-read-and-counts'});
  assert.deepEqual(errors,[]);
  await o.close();
 }} finally {await browser.close();}
 console.log(passed);
})().catch(e=>{console.error(e);process.exitCode=1;});
