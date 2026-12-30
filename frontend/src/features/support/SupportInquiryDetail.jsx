// 문의 내용을 표시하고 추가 대화와 처리 상태 변경을 관리한다.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { getSupportView, getSupportMessages, getSupportImage, startSupportReview,
  sendSupportMessage, resolveSupportInquiry, uploadSupportScreenshot, getSupportAttachmentImage, supportError } from "../../api/supportApi";
import { useRequestGate } from "../../api/useRequestGate";
import { SUPPORT_STYLE, supportTime, requiresNewSupportAttachmentRequest } from "./supportView.mjs";
import { SUPPORT_CATEGORIES, supportTitle } from "./supportContext.mjs";
import SupportStatusBadge from "./SupportStatusBadge";
import SupportScreenshots from "./SupportScreenshots";
import { useUserStateRefresh } from "../../realtime/useUserStateRefresh";

/** 운영 분할 화면에서만 보조 정보를 접는다. 기존 일반 문의의 DOM 배치는 그대로 둔다. */
function DetailDisclosure({ embedded, label, expanded, children }) {
  return embedded ? <details className="operator-inbox-details" open={expanded || undefined}><summary>{label}</summary>{children}</details> : children;
}

/** 내 문의와 운영자 상세에서 같은 내용을 표시한다. 사진은 사용자가 열기를 눌러야 요청한다. */
export default function SupportInquiryDetail({ inquiryId, operator = false, guest=false, onUpdated,userId,
  embedded=false,initialDraft,onDraftChange,onBusyChange,onAccessDenied,onLoaded,onInquiryViewed }) {
  const location=useLocation();const [refresh,setRefresh]=useState(0);
  const gate=useRequestGate(`${userId}:${inquiryId}:${operator}:${guest}:${location.key}`);
  const loadedScope=useRef(null),pendingLive=useRef(false);
  const [ticket,setTicket]=useState(null),[messages,setMessages]=useState([]),[nextBefore,setNextBefore]=useState(null);
  const [attachments,setAttachments]=useState([]),[previews,setPreviews]=useState({}),[image,setImage]=useState(null);
  const [attachmentsOpen,setAttachmentsOpen]=useState(false);
  const attachmentsPanelId=useId();
  const [loading,setLoading]=useState(true),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const [attachmentErrors,setAttachmentErrors]=useState({});
  const [historyBusy,setHistoryBusy]=useState(false),[previewBusy,setPreviewBusy]=useState({});
  const [content,setContent]=useState(()=>initialDraft?.content||""),[waiting,setWaiting]=useState(()=>initialDraft?.waiting||false),[files,setFiles]=useState(()=>initialDraft?.files||[]),[shared,setShared]=useState(()=>initialDraft?.shared||false);
  const inFlight=useRef(false),imageInFlight=useRef(new Set()),attempted=useRef(initialDraft?.attempted||{key:null,id:null});
  const filePending=useRef(false),updatedPending=useRef(false),updatedCallback=useRef(onUpdated);
  updatedCallback.current=onUpdated;
  const viewedCallback=useRef(onInquiryViewed);viewedCallback.current=onInquiryViewed;
  const readThrough = useRef(null);
  // 상세가 화면에 반영된 뒤에만 확인한다. 숨은 탭에서 온 새 메시지는 탭 복귀까지 남긴다.
  useEffect(() => {
    if (!ticket || loading || String(ticket.inquiryId) !== String(inquiryId) || guest ||
        (!operator && ticket.contentExpired) || (operator && readThrough.current === 0)) return;
    const throughId = readThrough.current;
    // 상세 표시가 끝난 문의의 열람을 기록한다.
    function markVisible() {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", markVisible);
      viewedCallback.current?.(inquiryId, operator, throughId);
    }
    if (document.hidden) document.addEventListener("visibilitychange", markVisible);
    else markVisible();
    return () => document.removeEventListener("visibilitychange", markVisible);
  }, [ticket, loading, inquiryId, operator, guest]);
  const loadedCallback=useRef(onLoaded);loadedCallback.current=onLoaded;
  const draftCallback=useRef(onDraftChange),busyCallback=useRef(onBusyChange),deniedCallback=useRef(onAccessDenied);
  draftCallback.current=onDraftChange;busyCallback.current=onBusyChange;deniedCallback.current=onAccessDenied;
  const [fileReading,setFileReading]=useState(false);
  const mode={operator,guest};
  // 문의별 작성 상태와 멱등성 번호를 함께 보관한다. 계정 전환·문의함 종료 시 부모가 모두 버린다.
  useEffect(()=>{draftCallback.current?.({content,waiting,files,shared,attempted:{...attempted.current}});},[content,waiting,files,shared]);
  useLayoutEffect(()=>{busyCallback.current?.(busy||fileReading);},[busy,fileReading]);
  useEffect(()=>()=>busyCallback.current?.(false),[]);
  useLayoutEffect(()=>{inFlight.current=false;imageInFlight.current.clear();setBusy(false);setHistoryBusy(false);setPreviewBusy({});setAttachmentErrors({});setAttachmentsOpen(false);},[gate]);
  // 조회 대상이 바뀌거나 화면을 닫으면 이전 요청을 취소한다.
  useEffect(()=>{
    const controller=new AbortController(),current=gate.begin("view"),silent=loadedScope.current===gate;
    if(!silent){setLoading(true);setTicket(null);setMessages([]);setAttachments([]);setPreviews({});setImage(null);setNextBefore(null);}setError("");
    getSupportView(inquiryId,{operator,guest,signal:controller.signal}).then(data=>{if(!current())return;
      loadedScope.current=gate;setTicket(data.inquiry);
      loadedCallback.current?.(data.inquiry);
      readThrough.current = data.readThroughId;
      setMessages(previous=>!silent||data.inquiry.contentExpired?data.messages?.items||[]:Array.from(new Map([...previous,...(data.messages?.items||[])].map(m=>[m.messageId,m])).values()));
      setNextBefore(data.messages?.nextBefore||null);setAttachments(data.attachments||[]);
      if(data.inquiry.contentExpired){setPreviews({});setImage(null);setContent("");setFiles([]);setWaiting(false);setShared(false);}
      if(updatedPending.current){updatedPending.current=false;updatedCallback.current?.(data.inquiry);}
    }).catch(e=>{if(current()){setError(supportError(e));if([401,403,404,410].includes(e?.response?.status)){setTicket(null);loadedCallback.current?.(null);setMessages([]);setPreviews({});setImage(null);setContent("");setFiles([]);setWaiting(false);setShared(false);}if([401,403].includes(e?.response?.status))deniedCallback.current?.();}}).finally(()=>{if(current())setLoading(false);});
    return()=>controller.abort();
  },[gate,inquiryId,operator,guest,refresh]);
  useUserStateRefresh({userId,scope:`support:${inquiryId}:${operator}`,enabled:!guest,
    accepts:event=>event.type==="SUPPORT_CHANGED"&&Number(event.inquiryId)===Number(inquiryId),
    refresh:()=>{if(inFlight.current){pendingLive.current=true;return;}setRefresh(n=>n+1);}});
  // 이미 발급된 URL은 즉시 철회할 수 없으므로 화면에서도 1분 뒤 지우고 새 발급을 요구한다.
  useEffect(()=>{
    const expiry=[image?.until,...Object.values(previews).map(p=>p.until)].filter(Boolean);if(!expiry.length)return;
    const timer=setTimeout(()=>{const now=Date.now();setImage(p=>p&&p.until>now?p:null);setPreviews(p=>Object.fromEntries(Object.entries(p).filter(([,v])=>v.until>now)));},Math.max(1,Math.min(...expiry)-Date.now()));
    return()=>clearTimeout(timer);
  },[image,previews]);
  // 문의 상태 변경 중 중복 조작을 관리한다.
  async function mutate(action) {
    if(inFlight.current||filePending.current)return;inFlight.current=true;setBusy(true);setError("");const current=gate.begin("write");
    try {await action(current);if(current()){
      // 운영 목록은 쓰기 성공 직후 갱신한다. 상세 재조회가 느리거나 다른 문의로 이동해도 상태를 놓치지 않는다.
      if(embedded)updatedCallback.current?.();else updatedPending.current=true;
      setRefresh(n=>n+1);
    }}
    catch(e){if(current()){setError(supportError(e));if([401,403].includes(e?.response?.status))deniedCallback.current?.();}}
    finally{if(current()){inFlight.current=false;setBusy(false);if(pendingLive.current){pendingLive.current=false;setRefresh(n=>n+1);}}}
  }
  // 현재 대화에 메시지를 추가한다.
  async function addMessage(current) {
    for(const item of files.filter(f=>!f.uploaded)) {
      try {const uploaded=await uploadSupportScreenshot(inquiryId,item.file,item.requestId,mode);if(!current())return;setFiles(previous=>previous.map(f=>f.id===item.id?{...f,uploaded:true,attachmentId:uploaded.attachmentId}:f));}
      catch(e){if(current()&&requiresNewSupportAttachmentRequest(e))setFiles(previous=>previous.map(f=>f.id===item.id?{...f,requestId:crypto.randomUUID()}:f));throw e;}
    }
    if(!current())return;
    const text=content.trim()||"화면 자료를 추가했어요.",key=JSON.stringify({text,waiting:operator&&waiting});
    if(attempted.current.key!==key)attempted.current={key,id:crypto.randomUUID()};
    // 응답을 잃고 다른 문의로 이동했다 돌아와도 같은 전송은 같은 번호로 재시도한다.
    draftCallback.current?.({content,waiting,files,shared,attempted:{...attempted.current}});
    await sendSupportMessage(inquiryId,{content:text,requestId:attempted.current.id,waitingForUser:operator&&waiting},mode);
    if(current()){setContent("");setFiles([]);setShared(false);setWaiting(false);attempted.current={key:null,id:null};}
  }
  // 현재 목록보다 이전의 대화를 가져온다.
  async function older() {
    if(!nextBefore||historyBusy)return;setHistoryBusy(true);const current=gate.begin("older");
    try {const page=await getSupportMessages(inquiryId,{...mode,before:nextBefore});if(current()){setMessages(previous=>Array.from(new Map([...previous,...page.items].map(m=>[m.messageId,m])).values()));setNextBefore(page.nextBefore||null);}}
    catch(e){if(current()){setError(supportError(e));if([401,403].includes(e?.response?.status))deniedCallback.current?.();}}finally{if(current())setHistoryBusy(false);}
  }
  // 선택한 문의 이미지를 확대한다.
  async function openImage(id) {
    const key=id==null?"original":String(id);if(imageInFlight.current.has(key))return;
    if(id!=null)setAttachmentErrors(previous=>({...previous,[key]:null}));
    imageInFlight.current.add(key);setPreviewBusy(p=>({...p,[key]:true}));const current=gate.begin(`image:${key}`);
    try {const data=id==null?await getSupportImage(inquiryId,operator):await getSupportAttachmentImage(inquiryId,id,mode);
      if(current()){const preview={url:data.previewUrl,until:Math.min(Date.now()+60000,Date.parse(data.expiresAt)||Date.now()+60000)};
        if(id==null)setImage(preview);else setPreviews(p=>({...p,[key]:preview}));}
    }catch(e){if(current()){
      if(id==null)setError(supportError(e));
      else setAttachmentErrors(previous=>({...previous,[key]:[404,410].includes(e?.response?.status)?"자료를 더 이상 열 수 없어요.":"자료를 열지 못했어요."}));
      if([401,403].includes(e?.response?.status))deniedCallback.current?.();
    }}
    finally{if(current()){imageInFlight.current.delete(key);setPreviewBusy(p=>({...p,[key]:false}));}}
  }
  /** 펼치거나 다시 불러올 때만 유효한 미리보기가 없는 자료를 요청한다. */
  function loadAttachmentPreviews() {
    const now=Date.now();
    for(const {attachmentId} of attachments) {
      if(!(previews[attachmentId]?.until>now)) void openImage(attachmentId);
    }
  }
  const button="support-letter-action is-soft";
  const canAct=ticket&&!ticket.contentExpired&&!["COPYING","COPY_FAILED"].includes(ticket.status),resolved=ticket?.status==="RESOLVED";
  // 업로드 직후 실시간으로 목록이 갱신되어도 같은 자료를 한 번만 센다.
  const savedAttachmentIds = new Set(attachments.map(attachment=>attachment.attachmentId));
  const savedAttachmentCount = attachments.length - files.filter(file=>savedAttachmentIds.has(file.attachmentId)).length;
  const attachmentsLoading=attachments.some(a=>previewBusy[a.attachmentId]);
  const attachmentsMissing=attachments.some(a=>!previews[a.attachmentId]);
  const chronological=[...messages].sort((a,b)=>a.messageId-b.messageId);
  const category = SUPPORT_CATEGORIES[ticket?.category] || "AI 생성 및 결과 품질";
  return <section aria-label="문의 상세" className="support-letter-detail space-y-5">
    <div className={embedded?"operator-inbox-detail-toolbar":"flex justify-end"}>{operator && embedded && <span>{ticket?`문의 #${ticket.inquiryId} (${category})`:"문의 확인"}</span>}<button type="button" disabled={loading||busy} onClick={()=>setRefresh(n=>n+1)} className={button}>{embedded?"대화 새로고침":"새로고침"}</button></div>
    {loading&&<p role="status" className="text-sm text-slate-500">문의 내용을 불러오고 있어요.</p>}
    {error&&<div role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}<button type="button" onClick={()=>setRefresh(n=>n+1)} className="ml-3 min-h-11 underline">다시 확인</button></div>}
    {ticket&&<>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="break-words text-xl font-black">{supportTitle(ticket, operator)}</h2><SupportStatusBadge status={ticket.status} operator={operator}/></div>
      {embedded&&<p className="text-xs text-slate-500">{supportTime(ticket.createdAt)}</p>}
      <DetailDisclosure embedded={embedded} label="접수 정보 자세히 보기">
      <dl className="support-letter-metadata grid gap-3 rounded-2xl p-4 text-sm sm:grid-cols-2"><div><dt className="text-xs text-slate-500">{operator ? "문의 번호와 유형" : "문의 유형"}</dt>
        <dd className="mt-1 font-semibold">{operator ? `#${ticket.inquiryId} (${category})` : category}</dd></div><div><dt className="text-xs text-slate-500">접수 시각</dt><dd className="mt-1">{supportTime(ticket.createdAt)}</dd></div>
        {ticket.generationId && <div><dt className="text-xs text-slate-500">선택한 스타일</dt>
          <dd className="mt-1 font-semibold">{SUPPORT_STYLE[ticket.style] || (operator ? ticket.style : "AI 변환")}{operator && <> / 후보 #{ticket.generationId}</>}</dd></div>}
        {operator && ticket.generationId && <div><dt className="text-xs text-slate-500">발생 시각과 확인 코드</dt><dd className="mt-1">{supportTime(ticket.failedAt)} / {ticket.errorCode}</dd></div>}
        {ticket.contextPath&&!ticket.contentExpired&&<div className="sm:col-span-2"><dt className="text-xs text-slate-500">연결한 문제 화면</dt><dd className="mt-1 break-words">
          {ticket.contextPath}
          {operator && ticket.contextJarId && <span className="block">저금통 #{ticket.contextJarId}</span>}
          {operator && ticket.draftId && <span className="block">디자인 #{ticket.draftId}</span>}
        </dd></div>}
        {operator&&ticket.model&&<div className="sm:col-span-2"><dt className="text-xs text-slate-500">서버 생성 기록</dt><dd className="mt-1 break-all text-xs">{ticket.model} / {ticket.promptVersion} / Draft #{ticket.draftId}</dd></div>}
        {ticket.clientErrorCode&&!ticket.contentExpired&&<div className="sm:col-span-2"><dt className="text-xs text-slate-500">문의자가 연결한 화면 정보</dt><dd className="mt-1 break-words">오류 코드 {ticket.clientErrorCode}<br />발생 시각 {supportTime(ticket.occurredAt)}</dd></div>}
      </dl>
      </DetailDisclosure>
      {ticket.contentExpired?<p className="text-sm text-slate-500">문의 내용과 대화는 90일 보관 기간이 지나 삭제되었습니다.</p>:<div className={embedded?"support-letter-message operator-inbox-initial-message":undefined}><h3 className="mb-2 text-sm font-bold">{embedded?"사용자 문의":"처음 남긴 문의"}</h3><p className="whitespace-pre-wrap break-words text-sm leading-7">{ticket.description}</p></div>}
      {embedded&&<p className="operator-inbox-privacy">문의 내용과 첨부는 작성자와 운영자만 확인할 수 있어요.</p>}
      {ticket.imageAvailable&&<div className="rounded-2xl border p-4"><p className="font-bold">공유한 원본 이미지</p><p className="mt-1 text-xs text-slate-500">{supportTime(ticket.imageExpiresAt)}까지 보관해요. 열람 주소는 최대 1분 후 만료돼요.</p><button disabled={previewBusy.original} onClick={()=>image?setImage(null):void openImage(null)} className={button+" mt-3"}>{image?"원본 이미지 닫기":previewBusy.original?"사진 확인 중…":"원본 이미지 보기"}</button>{image&&<img src={image.url} alt="문의 접수 시 공유한 원본" referrerPolicy="no-referrer" className="mt-4 max-h-80 w-full rounded-xl object-contain" onError={()=>{setImage(null);setError("사진 주소가 만료되었거나 파일을 읽지 못했어요. 다시 열어 주세요.");}}/>}</div>}
      {!ticket.contentExpired&&attachments.length>0&&<section aria-label="보관한 화면 자료" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold">보관한 화면 자료 <span className="text-sm font-normal text-slate-500">{attachments.length}장</span></h3>
          <button type="button" aria-expanded={attachmentsOpen} aria-controls={attachmentsPanelId} className={button}
            onClick={()=>{setAttachmentsOpen(!attachmentsOpen);if(!attachmentsOpen)loadAttachmentPreviews();}}>
            {attachmentsOpen?"화면 자료 닫기":"화면 자료 보기"}
          </button>
        </div>
        <div id={attachmentsPanelId} hidden={!attachmentsOpen}>
          {attachmentsOpen&&<>
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {attachments.map(({attachmentId,expiresAt},index)=>{
                const preview=previews[attachmentId];
                return <li key={attachmentId} className="min-w-0 rounded-xl border border-slate-200 p-3">
                  <p className="text-xs text-slate-500">자료 {index+1} ({supportTime(expiresAt)}까지)</p>
                  {preview?<img src={preview.url} alt={`공유한 화면 자료 ${index+1}`} referrerPolicy="no-referrer"
                    className="mt-2 max-h-96 w-full rounded-lg bg-slate-50 object-contain"
                    onError={()=>{
                      if(Date.now()>=preview.until)return;
                      setPreviews(previous=>{
                        if(previous[attachmentId]!==preview)return previous;
                        const next={...previous};delete next[attachmentId];return next;
                      });
                      setAttachmentErrors(previous=>({...previous,[attachmentId]:"자료를 열지 못했어요."}));
                    }}/>:<p role="status" className={`mt-2 text-xs ${attachmentErrors[attachmentId]?"text-rose-700":"text-slate-500"}`}>
                    {previewBusy[attachmentId]?"자료를 불러오고 있어요.":attachmentErrors[attachmentId]||"자료를 보려면 다시 불러와 주세요."}
                  </p>}
                </li>;
              })}
            </ul>
            {!attachmentsLoading&&attachmentsMissing&&<button type="button" onClick={loadAttachmentPreviews} className={button+" mt-3"}>화면 자료 다시 불러오기</button>}
          </>}
        </div>
      </section>}
      {!ticket.contentExpired&&(!embedded||messages.length>0||ticket.reply||nextBefore)&&<section aria-label="문의 대화" className="space-y-3"><h3 className="font-bold">추가 대화</h3>{nextBefore&&<button disabled={historyBusy} onClick={()=>void older()} className={button}>{historyBusy?"대화 확인 중…":"이전 대화 20개 보기"}</button>}
        {messages.length>0||ticket.reply?<div role="region" aria-label="추가 대화 기록" tabIndex={0}
          className="max-h-[min(26rem,55vh)] min-w-0 space-y-3 overflow-y-auto rounded-xl border border-slate-200 p-2 focus-visible:outline-2 focus-visible:outline-emerald-700">
        {chronological.map(m=><article key={m.messageId} className={`support-letter-message rounded-2xl p-4${m.role==="OPERATOR"?" is-operator":""}`}><div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500"><strong>{m.role==="OPERATOR"?"운영자":"문의자"}</strong><time>{supportTime(m.createdAt)}</time></div><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7">{m.content}</p></article>)}
        {!messages.length&&ticket.reply&&<article className="support-letter-message is-operator rounded-2xl p-4"><h4 className="font-bold">운영자 답변</h4><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7">{ticket.reply}</p></article>}
        </div>:<p className="text-sm text-slate-500">추가 대화가 아직 없어요.</p>}
      </section>}
      {ticket.status==="COPY_FAILED"&&<p className="text-sm text-rose-700">원본 보관에 실패하여 접수되지 않았습니다. 정리가 끝난 뒤 실패한 후보에서 다시 접수해 주세요.</p>}
      {canAct&&(!embedded||resolved)&&<div className="flex flex-wrap gap-3 border-t pt-5">{resolved?<><p className="w-full text-sm text-emerald-800">해결된 문의예요. 문제가 계속되면 다시 열고 설명을 이어갈 수 있어요.</p><button disabled={busy} onClick={()=>void mutate(()=>resolveSupportInquiry(inquiryId,false,mode))} className={button}>{embedded?"문의 다시 열기":"이 문의 다시 열기"}</button></>:<><button disabled={busy} onClick={()=>void mutate(()=>resolveSupportInquiry(inquiryId,true,mode))} className={button}>해결됐어요</button>{operator&&ticket.status==="OPEN"&&<button disabled={busy} onClick={()=>void mutate(()=>startSupportReview(inquiryId))} className={button}>확인 중으로 변경</button>}</>}</div>}
      {canAct&&!resolved&&<form onSubmit={e=>{e.preventDefault();if((content.trim()||files.length)&&(!files.some(f=>!f.uploaded)||shared))void mutate(addMessage);}} className="support-letter-reply space-y-3 rounded-2xl p-4">
        <label className="support-letter-label">{embedded?"답변 작성":operator?"운영자 답변":"내용 추가"}<textarea aria-label={operator?"운영자 답변":"추가 문의 내용"} placeholder={embedded?"확인한 내용과 다음 방법을 안내해 주세요.":undefined} disabled={busy} rows={embedded?3:5} maxLength={3000} value={content} onChange={e=>setContent(e.target.value)} className="support-letter-description"/></label><p className="text-right text-xs text-slate-500">{content.length} / 3,000자</p>
        {operator&&<label className="block text-sm"><input type="checkbox" checked={waiting} disabled={busy} onChange={e=>setWaiting(e.target.checked)} className="mr-2"/>문의자에게 추가 정보가 필요해요</label>}
        <DetailDisclosure embedded={embedded} label={`화면 캡처 첨부${files.length?` (${files.length}개 선택)`:" (선택)"}`} expanded={files.length>0}><SupportScreenshots appearance="letter" files={files} onChange={setFiles} disabled={busy} savedCount={savedAttachmentCount} onReadingChange={value=>{filePending.current=value;setFileReading(value);}}/></DetailDisclosure>
        {files.some(f=>!f.uploaded)&&<label className="block text-sm leading-6"><input type="checkbox" checked={shared} disabled={busy} onChange={e=>setShared(e.target.checked)} className="mr-2"/>선택한 화면 자료 공유에 동의해요.</label>}
        {embedded&&<p className="text-xs text-slate-500">답변은 문의를 남긴 사용자에게만 전달돼요.</p>}
        <div className={embedded?"operator-inbox-reply-footer":"contents"}>
          {embedded&&ticket.status==="OPEN"&&<button type="button" disabled={busy||fileReading} onClick={()=>void mutate(()=>startSupportReview(inquiryId))} className={button}>확인 중으로 변경</button>}
          {embedded&&<button type="button" disabled={busy||fileReading} onClick={()=>void mutate(()=>resolveSupportInquiry(inquiryId,true,mode))} className="support-letter-action">해결 완료</button>}
          <button type="submit" disabled={busy||fileReading||(!content.trim()&&!files.length)||(files.some(f=>!f.uploaded)&&!shared)} className="support-letter-action is-primary">{busy?"저장 중…":fileReading?"화면 자료 확인 중…":operator?"답변 보내기":"내용 보내기"}</button>
        </div>
      </form>}
    </>}
  </section>;
}
