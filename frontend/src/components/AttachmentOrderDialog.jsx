// 첨부할 파일을 미리 보고 순서를 조정하는 창을 표시한다.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** 선택한 로컬 파일만 미리 보여준다. 제거/화면 종료 때 미리보기 URL을 해제한다. */
export function LocalAttachmentPreview({file,alt="선택한 화면 자료 미리보기"}) {
  const [url,setUrl]=useState("");
  // 미리보기 주소를 만들고 더 이상 쓰지 않는 주소를 해제한다.
  useEffect(()=>{const value=URL.createObjectURL(file);setUrl(value);return()=>URL.revokeObjectURL(value);},[file]);
  if (file.type.startsWith("video/")) return url ? <video src={url} muted playsInline preload="metadata" aria-label={alt || "선택한 영상"} className="h-32 w-full rounded-xl bg-slate-50 object-contain" /> : null;
  return url?<img src={url} alt={alt} loading="lazy" className="h-32 w-full rounded-xl bg-slate-50 object-contain"/>:null;
}
/** 파일 선택기가 가져온 후보를 보여주고 누른 순서대로 첨부 목록을 만든다. */
export default function AttachmentOrderDialog({candidates, remaining, onCancel, onConfirm, title = "첨부할 사진 고르기"}) {
  const dialog=useRef(null);
  const [order,setOrder]=useState([]);
  const [limitReached,setLimitReached]=useState(false);
  const selected=order.slice(0,remaining);
  const selectedIds=selected.map(item=>item.id);
  useEffect(()=>{
    const element=dialog.current;
    element.showModal();
    return ()=>element.close();
  },[]);

  // 첨부 항목의 선택 상태를 바꾼다.
  function toggle(item) {
    if(selectedIds.includes(item.id)){
      setOrder(selected.filter(candidate=>candidate.id!==item.id));
      setLimitReached(false);
    }else if(selected.length>=remaining){
      setLimitReached(true);
    }else{
      setOrder([...selected,item]);
      setLimitReached(false);
    }
  }

  return createPortal(
    <dialog ref={dialog} aria-label={title}
      onCancel={event=>{event.preventDefault();onCancel();}}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[min(94vw,760px)] overflow-auto rounded-3xl border border-emerald-100 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/45">
      <header className="flex items-start justify-between gap-4 p-5 sm:p-6">
        <div><h2 className="text-xl font-black">{title}</h2><p className="mt-1 text-sm text-slate-600">누른 순서대로 첨부돼요.</p></div>
        <button type="button" aria-label="첨부 선택 닫기" onClick={onCancel} className="h-11 w-11 shrink-0 rounded-xl text-xl hover:bg-slate-100">×</button>
      </header>
      <ul className="grid grid-cols-2 gap-3 px-5 sm:grid-cols-3 sm:px-6">
        {candidates.map(item=>{
          const index=selectedIds.indexOf(item.id);
          return <li key={item.id} className="min-w-0">
            <button type="button" aria-pressed={index>=0} onClick={()=>toggle(item)}
              className={`relative block w-full rounded-xl border-2 p-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${index>=0?"border-emerald-800 bg-emerald-50":"border-slate-200 hover:border-emerald-500"}`}>
              <LocalAttachmentPreview file={item.file} alt=""/>
              <span className="mt-1 block truncate px-1 text-xs text-slate-700" title={item.file.name}>{item.file.name}</span>
              <span className={`absolute right-2 top-2 grid size-7 place-items-center rounded-full border border-emerald-800 text-sm font-bold ${index>=0?"bg-emerald-800 text-white":"bg-white/95"}`}>
                {index>=0&&<><span className="sr-only">첨부 순서 </span>{index+1}</>}
              </span>
            </button>
          </li>;
        })}
      </ul>
      <footer className="mt-5 border-t border-slate-200 bg-white p-5 sm:p-6">
        {limitReached&&<p role="alert" className="mb-2 text-xs text-rose-700">더 첨부할 수 있는 자리가 없어요. 다른 사진을 고르려면 선택을 먼저 취소해 주세요.</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p aria-live="polite" className="text-sm font-semibold">최대 {remaining}개 중 {selected.length}개 선택</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onCancel} className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-bold">취소</button>
            <button type="button" disabled={!selected.length} onClick={()=>onConfirm(selected)} className="min-h-11 rounded-xl bg-emerald-800 px-4 text-sm font-bold text-white disabled:opacity-50">{selected.length}개 첨부하기</button>
          </div>
        </div>
      </footer>
    </dialog>,document.body
  );
}
