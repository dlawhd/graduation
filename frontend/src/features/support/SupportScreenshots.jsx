// 문의에 첨부할 화면 사진을 확인하고 순서를 정리한다.
import { useEffect, useRef, useState } from "react";
import AttachmentOrderDialog, { LocalAttachmentPreview as Preview } from "../../components/AttachmentOrderDialog";
import { prepareSourceImage } from "../jarDesign/sourceImageFile.mjs";
import { SupportLetterIcon } from "./SupportLetterLayout";

const MAX_SUPPORT_ATTACHMENTS = 5;

/** 접수 전 첨부를 확인하고 순서를 바꾸거나 제거할 수 있다. 서버에서도 이미지와 개수를 다시 검사한다. */
export default function SupportScreenshots({files,onChange,disabled=false,savedCount=0,onReadingChange,appearance="default"}) {
  const [candidates,setCandidates]=useState([]);
  const [error,setError]=useState("");const [reading,setReading]=useState(false);const selection=useRef(0);
  useEffect(()=>()=>{selection.current++;onReadingChange?.(false);},[]);
  const remaining = Math.max(0, MAX_SUPPORT_ATTACHMENTS - savedCount - files.length);
  // 문의에 첨부할 화면 이미지를 고른다.
  async function choose(event) {
    const selected=Array.from(event.target.files||[]);event.target.value="";if(!selected.length)return;
    const version=++selection.current;setError("");setReading(true);onReadingChange?.(true);
    try {
      const prepared=[];
      const notices=[];
      for(const file of selected) {
        try {
          if(file.size>2*1024*1024)throw new Error("화면 자료는 파일당 2MB 이하여야 해요.");
          prepared.push({id:crypto.randomUUID(),requestId:crypto.randomUUID(),file:await prepareSourceImage(file),uploaded:false});
        } catch(e) {
          notices.push(`${file.name} 파일은 담지 못했어요. ${e.message || "파일을 읽지 못했어요."}`);
        }
      }
      if(version===selection.current){
        if(selected.length===1 && prepared.length===1)confirmSelection(prepared);
        else setCandidates(prepared);
        setError(notices.join(" "));
      }
    }catch(e){if(version===selection.current)setError(e.message||"화면 자료를 읽지 못했어요.");}
    finally{if(version===selection.current){setReading(false);onReadingChange?.(false);}}
  }
  // 미리 확인한 첨부 목록을 확정한다.
  function confirmSelection(selected) {
    onChange(previous=>[...previous,...selected.slice(0,Math.max(0,MAX_SUPPORT_ATTACHMENTS-savedCount-previous.length))]);
    setCandidates([]);
  }
  // 첨부할 화면 사진의 순서를 바꾼다.
  function moveScreenshot(id, offset) {
    if (disabled || reading) return;
    onChange(previous => {
      const index = previous.findIndex(item => item.id === id);
      const target = index + offset;
      // 이미 저장된 파일의 서버 표시 순서는 바꿀 수 없으므로 그 위치는 유지한다.
      if (index < 0 || previous[index].uploaded || !previous[target] || previous[target].uploaded) return previous;
      const next = [...previous];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }
  const canReorder = files.filter(item => !item.uploaded).length > 1;
  const letter=appearance==="letter",unavailable=disabled||reading||remaining===0;
  return <section className={`space-y-3${letter?" support-letter-attachments":""}`} aria-label="선택 화면 첨부">
    {savedCount<MAX_SUPPORT_ATTACHMENTS&&<label className={letter?`support-letter-file-label${unavailable?" is-disabled":""}`:"block text-sm font-bold"}>
      <span>{letter?"화면 캡처 첨부":"화면 자료 첨부"} <span className={letter?"support-letter-file-optional":"font-normal text-slate-500"}>{letter?"(선택)":"선택 사항"}</span></span>
      {letter&&<><span className="support-letter-file-button"><SupportLetterIcon name="attachment"/>{reading?"확인 중…":"파일 선택"}</span><span className="support-letter-file-limit">{remaining}개 더 선택 가능 (파일당 2MB 이하)</span></>}
      <input aria-label="화면 자료 선택" type="file" multiple accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        disabled={unavailable} onChange={event=>void choose(event)} className={letter?"sr-only":"mt-2 block w-full rounded-xl border border-slate-200 p-3 text-xs"}/>
    </label>}
    <p className="text-xs leading-5 text-slate-500">{savedCount>=MAX_SUPPORT_ATTACHMENTS
      ? `화면 자료가 이미 ${MAX_SUPPORT_ATTACHMENTS}개 첨부되어 있어요.`
      : `PNG, JPEG, WebP 파일을 문의당 최대 ${MAX_SUPPORT_ATTACHMENTS}개까지 첨부할 수 있어요. 파일당 2MB 이하로 올려 주세요. 개인정보가 보이면 가린 뒤 첨부해 주세요.`}</p>
    {candidates.length>0&&<AttachmentOrderDialog candidates={candidates} remaining={remaining} onCancel={()=>setCandidates([])} onConfirm={confirmSelection}/>}
    {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
    {canReorder&&<p className="text-xs leading-5 text-slate-500">앞으로·뒤로 버튼으로 첨부 순서를 바꿀 수 있어요.</p>}
    <ul className="grid gap-3 sm:grid-cols-3">{files.map((item,index)=><li key={item.id} className="min-w-0 rounded-xl border border-slate-200 p-2">
      <p className="mb-1 text-xs font-bold text-emerald-800">첨부 {index+1}</p><Preview file={item.file}/><p className="mt-2 break-all text-xs text-slate-500">{item.file.name} ({Math.ceil(item.file.size/1024)}KB)</p>
      {canReorder&&!item.uploaded&&<div className="mt-2 grid grid-cols-2 gap-2">
        {[[-1, "앞으로"], [1, "뒤로"]].map(([offset, label]) => {
          const neighbor = files[index + offset];
          return <button key={offset} type="button" disabled={disabled || reading}
            aria-disabled={!neighbor || neighbor.uploaded} aria-label={`${item.file.name} 한 칸 ${label}`}
            onClick={() => moveScreenshot(item.id, offset)}
            className="min-h-11 rounded-lg border border-slate-200 bg-white px-1 text-sm font-semibold text-emerald-900 enabled:hover:border-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-50 aria-disabled:opacity-50">
            {label}
          </button>;
        })}
      </div>}
      {item.uploaded?<p role="status" className="mt-2 text-xs font-bold text-emerald-700">첨부 완료</p>:<button type="button" disabled={disabled} onClick={()=>onChange(previous=>previous.filter(file=>file.id!==item.id))} className="mt-2 min-h-11 w-full rounded-lg bg-slate-100 text-sm">선택 취소</button>}
    </li>)}</ul>
  </section>;
}
