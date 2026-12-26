/** 실제 문의 컴포넌트를 PC/모바일 Chrome에서 검사한다. 로컬 대역 외 모든 요청은 차단한다. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3001';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});const passed=[];
 const output=process.env.SUPPORT_SCREENSHOT_DIR;if(output)fs.mkdirSync(output,{recursive:true});
 try {
  for(const width of [1280,390]){
   const context=await browser.newContext({viewport:{width,height:950}});
   await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
   await context.routeWebSocket('**/*',s=>new URL(s.url()).host===new URL(base).host?s.connectToServer():s.close());
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   const open=async(entry,operator=false)=>{await page.goto(base+'/tests/support-preview.html?role='+(operator?'operator':'user')+'&entry='+encodeURIComponent(entry));};
   const fill=async()=>{await page.getByLabel('문의 제목',{exact:true}).fill('3D 사진 표시 문의');await page.getByLabel('문의 내용',{exact:true}).fill('3D를 누르면 사진이 늦게 보입니다.');};
   const chooseScreen=async()=>{
    await page.getByLabel('화면 자료 선택').setInputFiles({name:'screen.png',mimeType:'image/png',buffer:png});
    await page.getByAltText('선택한 화면 자료 미리보기').waitFor();
    assert.equal(await page.getByRole('dialog',{name:'첨부할 사진 고르기'}).count(),0);
   };
   const state=()=>page.evaluate(()=>window.fixture.state());
   const noOverflow=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   const capture=async name=>{if(output){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:path.join(output,`${name}-${width}.png`),fullPage:true});}};
   await open('/support/new');
   await page.getByLabel('화면 자료 선택').setInputFiles(
     ['a','b','c','d','e','f'].map(name=>({name:name+'.png',mimeType:'image/png',buffer:png})));
   const picker=page.getByRole('dialog',{name:'첨부할 사진 고르기'});
   const photo=name=>picker.getByRole('button',{name:new RegExp(name+'[.]png')});
   // 미리보기 URL이 연결돼 카드 높이가 확정된 뒤 선택한다.
   await picker.locator('li img').nth(5).waitFor({state:'attached'});
   for(const name of ['f','c','a','e','b']){
     await photo(name).click();
     assert.equal(await photo(name).getAttribute('aria-pressed'),'true',name + ' 선택');
   }
   await photo('d').click();
   await picker.getByRole('alert').filter({hasText:'더 첨부할 수 있는 자리가 없어요'}).waitFor();
   await photo('c').press('Space');
   assert.equal(await photo('c').getAttribute('aria-pressed'),'false','선택 해제');
   assert.match(await photo('a').innerText(), /2/);
   await picker.getByRole('button',{name:'4개 첨부하기',exact:true}).click();
   const selected=page.getByRole('region',{name:'선택 화면 첨부'}).getByRole('listitem');
   const selectedNames=()=>selected.getByText(/[a-f][.]png/).allTextContents().then(items=>items.map(item=>item.split(' ')[0]));
   assert.deepEqual(await selectedNames(),['f.png','a.png','e.png','b.png']);
   const input=page.getByLabel('화면 자료 선택');
   await input.setInputFiles({name:'d.png',mimeType:'image/png',buffer:png});
   await selected.getByText(/d[.]png/).waitFor();
   assert.equal(await input.isDisabled(),true);
   assert.equal(await page.getByRole('button',{name:'f.png 한 칸 앞으로',exact:true}).isDisabled(),true);
   assert.equal(await page.getByRole('button',{name:'d.png 한 칸 뒤로',exact:true}).isDisabled(),true);
   await page.getByRole('button',{name:'f.png 한 칸 뒤로',exact:true}).click();
   await page.getByRole('button',{name:'e.png 한 칸 앞으로',exact:true}).press('Enter');
   const uploadOrder=['a.png','e.png','f.png','b.png','d.png'];
   assert.deepEqual(await selectedNames(),uploadOrder);
   assert.deepEqual(await selected.getByText(/^첨부 [1-5]$/).allTextContents(),['첨부 1','첨부 2','첨부 3','첨부 4','첨부 5']);
   await noOverflow();passed.push({width,scenario:'ordered-attachment-selection-and-limit'});
   await fill();
   await page.getByText('선택한 화면 자료를 문의 확인을 위해 운영자에게 공유하는 데 동의해요.').check();
   await page.getByRole('button',{name:'문의 접수하기',exact:true}).click();
   await page.getByRole('heading',{name:'3D 사진 표시 문의',exact:true}).waitFor();
   assert.deepEqual((await state()).attachments.map(item=>item.fileName),uploadOrder);
   passed.push({width,scenario:'reordered-attachments-upload-in-visible-order'});
   const supportTabs=()=>page.getByRole('navigation',{name:'도움말 메뉴'}).getByRole('link').allTextContents();
   assert.deepEqual(await supportTabs(),['문의하기','내 문의','도움말']);
   await open('/support/login-help');
   assert.deepEqual(await supportTabs(),['로그인 문제 문의','문의하기','내 문의','도움말']);
   await chooseScreen();
   await noOverflow();passed.push({width,scenario:'guest-tab-order-and-direct-single-attachment'});
   if(process.env.SUPPORT_ATTACHMENT_SELECTION_ONLY==='1'){await context.close();continue;}

   await open('/support/new?from=/jars/112&jarId=112&invite=secret');await fill();
   assert.equal(await page.getByLabel('문의 유형',{exact:true}).locator('option').count(),9);
   assert.equal(await page.getByLabel('문의 유형',{exact:true}).locator('option').last().textContent(),'기타');
   await page.getByLabel('문의 유형',{exact:true}).selectOption('INVITE_ACCESS');
   await page.getByText('문제가 발생한 화면 정보 함께 보내기').uncheck();
   await page.getByRole('button',{name:'문의 접수하기',exact:true}).evaluate(button=>{button.form.requestSubmit();button.form.requestSubmit();});
   await page.getByRole('heading',{name:'3D 사진 표시 문의',exact:true}).waitFor();
   let s=await state();assert.equal(s.creates,1);assert.equal(s.tickets[0].category,'INVITE_ACCESS');assert.equal(s.tickets[0].jarId,undefined);assert.equal(s.attachments.length,0);
   await page.getByLabel('추가 문의 내용').fill('추가 설명입니다.');await page.getByRole('button',{name:'내용 보내기',exact:true}).click();
   await page.getByText('추가 설명입니다.',{exact:true}).waitFor();
   await page.getByRole('button',{name:'해결됐어요',exact:true}).click();
   await page.getByRole('region',{name:'문의 상세',exact:true}).getByText('해결된 문의예요.',{exact:false}).waitFor();
   await page.getByRole('button',{name:'이 문의 다시 열기',exact:true}).click();await page.getByLabel('추가 문의 내용').waitFor();
   await capture('detail');
   await page.getByRole('link',{name:'← 내 문의 목록',exact:true}).click();
   await page.getByRole('link',{name:/3D 사진 표시 문의/}).waitFor();await noOverflow();await capture('inquiries');
   await page.getByRole('link',{name:/3D 사진 표시 문의/}).click();await page.getByText('추가 설명입니다.',{exact:true}).waitFor();
   await noOverflow();passed.push({width,scenario:'general-without-photo-duplicate-followup-resolve-reopen'});
   await page.evaluate(()=>{
    const {tickets}=window.fixture.state();
    for(let id=2;id<=7;id++)tickets.push({...tickets[0],inquiryId:id,title:'페이지 시험 문의 '+id,description:id===2?'본문으로 찾는 시험 문구':tickets[0].description});
   });
   await page.getByRole('link',{name:'← 내 문의 목록',exact:true}).click();
   const pagination=page.getByRole('navigation',{name:'내 문의 페이지'});
   const pageOne=pagination.getByRole('button',{name:'1 페이지'});
   const pageTwo=pagination.getByRole('button',{name:'2 페이지'});
   await pageTwo.waitFor();
   const rows=page.locator('.sc-ticket-row');
   assert.equal(await rows.count(),5);assert.equal(await pageOne.getAttribute('aria-current'),'page');
   assert.match(await rows.first().innerText(),/페이지 시험 문의 7/);
   assert.equal(await rows.first().locator('.sc-meta').innerText(),'초대 및 권한');
   await pageTwo.click();
   await page.getByRole('link',{name:/페이지 시험 문의 2/}).waitFor();
   assert.equal(await rows.count(),2);assert.equal(await pageTwo.getAttribute('aria-current'),'page');
   await pageOne.click();await page.getByRole('link',{name:/페이지 시험 문의 7/}).waitFor();
   assert.equal(await rows.count(),5);
   await pageTwo.click();
   await page.getByRole('link',{name:/페이지 시험 문의 2/}).waitFor();
   const ordering=page.getByRole('group',{name:'문의 정렬'});
   assert.equal(await ordering.getByRole('radio',{name:'최신순',exact:true}).isChecked(),true);
   await ordering.getByText('오래된 순',{exact:true}).click();
   assert.equal(await ordering.getByRole('radio',{name:'오래된 순',exact:true}).isChecked(),true);
   await page.getByRole('link',{name:/페이지 시험 문의 5/}).waitFor();
   assert.equal(await pageOne.getAttribute('aria-current'),'page');
   assert.match(await rows.first().innerText(),/3D 사진 표시 문의/);
   const search=page.getByRole('searchbox',{name:'문의 제목이나 내용 검색'});
   await search.fill('페이지 시험 문의 7');await search.press('Enter');
   await page.getByRole('link',{name:/페이지 시험 문의 7/}).waitFor();
   assert.equal(await rows.count(),1);
   await search.fill('본문으로 찾는 시험 문구');
   await page.getByRole('button',{name:'검색',exact:true}).click();
   await page.getByRole('link',{name:/페이지 시험 문의 2/}).waitFor();
   assert.equal(await rows.count(),1);
   await search.fill('없는 검색어');await search.press('Enter');
   await page.getByText('검색 결과가 없어요.',{exact:true}).waitFor();
   await page.getByRole('button',{name:'초기화',exact:true}).click();
   await page.getByRole('link',{name:/페이지 시험 문의 5/}).waitFor();
   await noOverflow();passed.push({width,scenario:'my-inquiries-five-per-numbered-page'});

   await open('/support/new');await fill();await chooseScreen();
   await page.getByAltText('선택한 화면 자료 미리보기').waitFor();await page.getByRole('button',{name:'선택 취소',exact:true}).click();
   assert.equal(await page.getByAltText('선택한 화면 자료 미리보기').count(),0);
   await chooseScreen();await page.getByAltText('선택한 화면 자료 미리보기').waitFor();
   await page.getByText('선택한 화면 자료를 문의 확인을 위해 운영자에게 공유하는 데 동의해요.').check();
   await page.evaluate(()=>window.fixture.failUpload=true);await page.getByRole('button',{name:'문의 접수하기',exact:true}).click();await page.getByRole('alert').filter({hasText:'일부 첨부'}).waitFor();
   assert.equal((await state()).tickets.length,1);await page.getByRole('button',{name:'남은 첨부 다시 시도',exact:true}).click();
   await page.getByRole('heading',{name:'3D 사진 표시 문의',exact:true}).waitFor();s=await state();assert.equal(s.creates,1);assert.equal(s.attachments.length,1);
   await noOverflow();passed.push({width,scenario:'optional-preview-remove-partial-failure-retry-same-ticket'});

   await open('/support/login-help');await page.getByLabel('문의 제목',{exact:true}).waitFor();
   assert.equal(await page.getByRole('combobox').count(),0);
   await page.getByText('로그인 및 계정',{exact:true}).waitFor();
   await page.getByText('로그인에 어려움이 있는 상황을 알려주세요. 다른 문의는 로그인 후 ‘내 문의’에서 접수할 수 있어요.',{exact:true}).waitFor();
   await noOverflow();
   assert.equal(await page.evaluate(()=>window.fixture.requests.filter(r=>r.url.endsWith('/session')&&r.method==='post').length),0);
   await fill();await page.getByRole('button',{name:'문의 접수하기',exact:true}).click();await page.getByRole('heading',{name:'3D 사진 표시 문의',exact:true}).waitFor();
   s=await state();assert.equal(s.guestActive,true);assert.equal(s.tickets[0].category,'LOGIN_ACCOUNT');await noOverflow();passed.push({width,scenario:'guest-cookie-on-demand-and-thread'});

   for(const status of [413,503]){
    await open('/support/login-help');await fill();
    await chooseScreen();await page.getByAltText('선택한 화면 자료 미리보기').waitFor();
    await page.getByText('선택한 화면 자료를 문의 확인을 위해 운영자에게 공유하는 데 동의해요.').check();
    await page.evaluate(status=>{window.fixture.failUpload=true;window.fixture.failUploadStatus=status;},status);
    await page.getByRole('button',{name:'문의 접수하기',exact:true}).click();
    await page.getByRole('alert').filter({hasText:status===413?'업로드 크기 제한':'일부 첨부'}).waitFor();
    assert.equal((await state()).tickets.length,1);assert.equal((await state()).attachments.length,0);
    await page.getByRole('button',{name:'남은 첨부 다시 시도',exact:true}).click();await page.getByRole('heading',{name:'3D 사진 표시 문의',exact:true}).waitFor();
    s=await state();assert.equal(s.creates,1);assert.equal(s.attachments.length,1);assert.equal(s.guestActive,true);
    assert.equal(await page.evaluate(()=>window.fixture.requests.filter(r=>r.method==='post'&&r.url.endsWith('/attachments')).every(r=>r.url.startsWith('/api/v1/public/support/')&&r.skipAuthRefresh)),true);
    await noOverflow();passed.push({width,scenario:'guest-screenshot-partial-failure-and-retry-'+status});
   }

   await open('/help');
   const contact=page.locator('.sc-contact-card');
   await contact.getByRole('link',{name:'문의 남기기',exact:true}).waitFor();
   await page.locator('.sc-aside-links').getByRole('link',{name:'내 문의 확인',exact:true}).waitFor();
   assert.equal(await contact.getByRole('link',{name:'로그인이 안 되나요?',exact:true}).count(),0);
   await page.goto(base+'/tests/support-preview.html?guest=1&entry=%2Fhelp');
   await contact.getByRole('link',{name:'로그인이 안 되나요?',exact:true}).click();
   await page.getByRole('heading',{name:'로그인이 어려우신가요?',exact:true}).waitFor();
   passed.push({width,scenario:'login-help-cta-only-for-guests'});
   await open('/help');await page.getByLabel('도움말 검색').fill('사진');await page.getByText('사진은 어떻게 올리나요?',{exact:true}).waitFor();
   assert.equal(await page.getByText('로그인이 안 돼요',{exact:true}).count(),0);await page.getByLabel('도움말 검색').fill('존재하지않는질문');await page.getByText('검색 결과가 없어요.',{exact:false}).waitFor();await noOverflow();passed.push({width,scenario:'faq-search-empty'});

   await open('/support/new');await fill();await page.evaluate(()=>window.fixture.deferCreate=true);await page.getByRole('button',{name:'문의 접수하기',exact:true}).click();
   await page.waitForFunction(()=>window.fixture.pending.length===1);await page.getByRole('link',{name:'내 문의',exact:true}).first().click();
   await page.getByRole('heading',{name:'내 문의',exact:true}).waitFor();
   await page.evaluate(()=>window.fixture.pending.shift()());await page.waitForTimeout(100);
   assert.equal(await page.getByRole('region',{name:'문의 상세',exact:true}).count(),0);passed.push({width,scenario:'late-submit-cannot-navigate-after-leaving'});

   await open('/support/new');await fill();await page.evaluate(()=>window.fixture.deferCreate=true);await page.getByRole('button',{name:'문의 접수하기',exact:true}).click();
   await page.waitForFunction(()=>window.fixture.pending.length===1);await page.evaluate(()=>window.fixture.switchUser());
   await page.waitForFunction(()=>document.querySelector('input[aria-label="문의 제목"]').value==='');
   await page.evaluate(()=>window.fixture.pending.shift()());await page.waitForTimeout(100);
   assert.equal(await page.getByLabel('문의 제목',{exact:true}).inputValue(),'');assert.equal(await page.getByRole('heading',{name:'3D 사진 표시 문의',exact:true}).count(),0);
   passed.push({width,scenario:'late-submit-cannot-affect-next-account'});

   await open('/support/new',true);await fill();await page.getByRole('button',{name:'문의 접수하기',exact:true}).click();await page.getByRole('heading',{name:'3D 사진 표시 문의',exact:true}).waitFor();
   await page.evaluate(()=>{
    const {tickets,attachments,messages}=window.fixture.state();
    for(let id=1;id<=5;id++)attachments.push({attachmentId:id,inquiryId:tickets[0].inquiryId,expiresAt:'2027-01-01T00:00:00'});
    for(let id=1;id<=12;id++)messages.push({messageId:id,inquiryId:tickets[0].inquiryId,role:id%2?'USER':'OPERATOR',content:'기존 대화 '+id,createdAt:tickets[0].createdAt});
    window.fixture.failPreviewId=3;
   });
   await page.getByRole('link',{name:'운영 문의함',exact:true}).first().click();
   await page.getByRole('complementary',{name:'운영 문의 목록'}).getByRole('button',{name:/3D 사진 표시 문의/}).click();
   const gallery=page.getByRole('region',{name:'보관한 화면 자료'});
   const previewRequests=()=>page.evaluate(()=>window.fixture.requests.filter(r=>/\/attachments\/\d+\/image$/.test(r.url)).length);
   const show=gallery.getByRole('button',{name:'화면 자료 보기',exact:true});
   await show.waitFor();assert.equal(await show.count(),1);assert.equal(await previewRequests(),0);
   await show.click();
   await gallery.getByText('자료를 열지 못했어요.',{exact:true}).waitFor();
   await page.waitForFunction(()=>[...document.querySelectorAll('img[alt^="공유한 화면 자료"]')].filter(img=>img.naturalWidth>0).length===4);
   assert.equal(await previewRequests(),5);
   await page.evaluate(()=>window.fixture.failPreviewId=null);
   await gallery.getByRole('button',{name:'화면 자료 다시 불러오기'}).click();
   await page.waitForFunction(()=>[...document.querySelectorAll('img[alt^="공유한 화면 자료"]')].filter(img=>img.naturalWidth>0).length===5);
   assert.equal(await previewRequests(),6);
   await gallery.getByRole('button',{name:'화면 자료 닫기'}).click();assert.equal(await gallery.getByRole('img').count(),0);
   await show.click();assert.equal(await gallery.getByRole('img').count(),5);assert.equal(await previewRequests(),6);
   await noOverflow();passed.push({width,scenario:'grouped-attachments-and-single-failure-retry'});
   const conversation=page.getByRole('region',{name:'추가 대화 기록'});
   assert.equal(await conversation.getByRole('article').count(),12);
   assert.equal(await conversation.evaluate(el=>el.scrollHeight>el.clientHeight),true);
   await conversation.focus();await page.keyboard.press('End');
   await page.waitForFunction(()=>document.querySelector('[aria-label="추가 대화 기록"]').scrollTop>0);
   await noOverflow();passed.push({width,scenario:'long-conversation-scrolls-in-place'});
   await page.getByLabel('운영자 답변',{exact:true}).fill('어느 단계에서 멈추나요?');await page.getByText('문의자에게 추가 정보가 필요해요').check();await page.getByRole('button',{name:'답변 보내기',exact:true}).click();
   await page.getByText('어느 단계에서 멈추나요?',{exact:true}).waitFor();assert.equal((await state()).tickets[0].status,'WAITING_USER');await noOverflow();passed.push({width,scenario:'operator-requests-followup'});
   assert.deepEqual(errors,[]);await context.close();
  }
  console.log(JSON.stringify({passed:passed.length,scenarios:passed},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
