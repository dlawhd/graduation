// 목록에서 한 장의 쪽지를 대표 사진과 함께 카드로 보여 준다.
import { useState } from "react";
import { PrivateImage } from "../../../components/PrivateMedia";
import { normalizeJarZoomTags } from "../utils/jarDetailUtils";
import "./noteScrapbook.css";

// 작성 화면과 같은 색을 공통 리액션·댓글 컴포넌트에도 전달한다.
export const scrapbookPalette = {
  primaryButton: "scrapbook-primary",
  outlineBtn: "scrapbook-outline",
  outlineButton: "scrapbook-outline",
  input: "scrapbook-input",
  countChip: "scrapbook-tag",
  panel: "scrapbook-paper",
  panelSoft: "scrapbook-paper",
  softCard: "scrapbook-paper",
  emptyBox: "scrapbook-paper",
  dangerBtn: "border border-rose-200 bg-rose-50 text-rose-800",
};

/** 목록 응답의 본문 미리보기와 첫 사진으로 읽을 쪽지를 고르는 카드다. */
export function NoteScrapbookCard({ note, selected, onOpen, children }) {
  const attachments = Array.isArray(note.attachments) ? note.attachments : [];
  // 목록 카드에서 보여 줄 사진을 고른다.
  const photo = attachments.find(item =>
    item?.contentType?.startsWith("image/") && (item.thumbnailUrl || item.url)
  );
  const photoUrl = photo?.thumbnailUrl || photo?.url;
  const [failedPhotoUrl, setFailedPhotoUrl] = useState(null);
  const showPhoto = photoUrl && photoUrl !== failedPhotoUrl;
  const tags = normalizeJarZoomTags(note.tags);
  const title = note.title || "제목 없는 추억";

  return (
    <article className="scrapbook-card scrapbook-paper" data-selected={selected || undefined}>
      <button type="button" className="scrapbook-card-open" onClick={onOpen} aria-label={title + " 상세 보기"}>
        <span className={showPhoto ? "scrapbook-card-body with-photo" : "scrapbook-card-body"}>
          <span className="min-w-0">
            {note.noteDate && <time className="scrapbook-date" dateTime={note.noteDate}>{note.noteDate.replaceAll("-", ".")}</time>}
            <span className="scrapbook-title block truncate text-lg">{title}</span>
            <span className="scrapbook-excerpt">
                {note.previewContent && <span className="line-clamp-3 [overflow-wrap:anywhere]">{note.previewContent}</span>}
                {!showPhoto && attachments.length > 0 && <span className="text-xs">첨부 {attachments.length}개</span>}
                {tags.length > 0 && (
                  <span className="mt-2 flex min-w-0 items-center gap-2 text-xs">
                    <span className="scrapbook-tag min-w-0 truncate">#{tags[0]}</span>
                    {tags.length > 1 && <span className="shrink-0">+{tags.length - 1}개</span>}
                  </span>
                )}
            </span>
          </span>
          {showPhoto && (
            <span className="scrapbook-print">
              <PrivateImage src={photoUrl} alt="" loading="lazy" decoding="async"
                referrerPolicy="no-referrer" onError={() => setFailedPhotoUrl(photoUrl)} />
            </span>
          )}
        </span>
      </button>
      {children}
    </article>
  );
}
