// 첨부에 실패한 파일을 기기 안에서만 미리 보고 같은 실패 사유끼리 묶어 안내한다.
import { useEffect, useState } from "react";

function FailedFile({ file }) {
  const [url, setUrl] = useState("");
  const [expanded, setExpanded] = useState(false);
  const isImage = /^image\/(jpeg|png|webp|gif|avif|bmp)$/i.test(file.type);
  const isVideo = file.type.startsWith("video/");

  // 새 파일을 고르거나 작성창을 닫으면 브라우저가 보관하던 미리보기 주소를 해제한다.
  useEffect(() => {
    if (!isImage && !isVideo) return;
    const localUrl = URL.createObjectURL(file);
    setUrl(localUrl);
    return () => URL.revokeObjectURL(localUrl);
  }, [file, isImage, isVideo]);

  const name = file.name || "이름 없는 파일";
  return (
    <li className="min-w-0 rounded-xl border border-rose-100 bg-white p-2">
      {url && isImage && (
        <button
          type="button"
          className="flex w-full min-w-0 items-center gap-3 text-left"
          aria-label={name + (expanded ? " 사진 접기" : " 사진 확대")}
          aria-expanded={expanded}
          onClick={() => setExpanded(value => !value)}
        >
          <img src={url} alt="" decoding="async" onError={() => setUrl("")}
            className="h-14 w-14 shrink-0 rounded-lg object-cover" />
          <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
        </button>
      )}
      {url && isImage && expanded && (
        <img src={url} alt={name} className="mt-2 max-h-64 w-full rounded-lg object-contain" />
      )}
      {(!url || isVideo) && <span className="block [overflow-wrap:anywhere]">{name}</span>}
      {url && isVideo && (
        <video src={url} aria-label={name} controls playsInline preload="metadata"
          className="mt-2 max-h-48 w-full rounded-lg" onError={() => setUrl("")} />
      )}
    </li>
  );
}

export default function FailedAttachmentNotice({ error }) {
  const groups = new Map();
  for (const { file, reason } of error.files ?? []) {
    if (!groups.has(reason)) groups.set(reason, []);
    groups.get(reason).push(file);
  }

  return (
    <section role="status" className="space-y-3 rounded-2xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
      <p className="whitespace-pre-line">{typeof error === "string" ? error : error.summary}</p>
      {Array.from(groups, ([reason, files]) => (
        <div key={reason} className="space-y-2">
          <p className="[overflow-wrap:anywhere]">{reason}</p>
          <ul className="space-y-2">
            {files.map((file, index) => <FailedFile key={index} file={file} />)}
          </ul>
        </div>
      ))}
    </section>
  );
}
