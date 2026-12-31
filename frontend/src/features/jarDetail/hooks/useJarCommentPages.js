// 쪽지별 댓글 페이지와 알림에서 선택한 답글 경로를 관리한다.
import { useRef, useState } from "react";
import { getCommentPage } from "../../../api/noteApi";
import { mergeCommentPages } from "../utils/commentPaging.mjs";
import { normalizeCommentItems } from "../utils/jarDetailUtils";

export function useJarCommentPages(jarId, patchCommentCountEverywhere) {
  // 현재 상세 모달에서 보고 있는 댓글 목록
  const [jarZoomComments, setJarZoomComments] = useState([]);
  const commentPageRef = useRef({ noteId: null, rows: [], pages: 1, cursor: 0, focusId: null });
  const commentRequestRef = useRef(0);
  const [commentPageInfo, setCommentPageInfo] = useState({ hasMore: false, totalCount: 0 });

  // 댓글 로딩 / 에러
  const [jarZoomCommentsLoading, setJarZoomCommentsLoading] = useState(false);
  const [jarZoomCommentsError, setJarZoomCommentsError] = useState("");

  // 이전 쪽지의 지연된 응답과 커서를 함께 무효화한다.
  function resetCommentPage(noteId, focusId = null) {
    commentRequestRef.current++;
    commentPageRef.current = {
      noteId: noteId == null ? null : Number(noteId), rows: [], pages: 1, cursor: 0, focusId,
    };
    setCommentPageInfo({ hasMore: false, totalCount: 0 });
    setJarZoomComments([]);
    setJarZoomCommentsLoading(false);
    setJarZoomCommentsError("");
  }

  // 확대 화면에서 선택한 쪽지의 댓글을 읽는다.
  async function loadJarZoomComments(noteId, options = {}) {
    if (!noteId) return [];
    if (commentPageRef.current.noteId !== Number(noteId)) return [];
    if (options.append && jarZoomCommentsLoading) return jarZoomComments;
    const revision = ++commentRequestRef.current;
    const cached = commentPageRef.current.noteId === Number(noteId) ? commentPageRef.current
      : { noteId: Number(noteId), rows: [], pages: 1, cursor: 0, focusId: null };
    const focusId = options.focusId ?? cached.focusId;
    setJarZoomCommentsLoading(true);
    setJarZoomCommentsError("");

    try {
      let rows = options.append ? cached.rows : [];
      let cursor = options.append ? cached.cursor : 0;
      let response;
      let pages = options.append ? cached.pages : 0;
      // 기본은 30개만 읽는다. 실시간 갱신 시에는 사용자가 이미 펼친 페이지 수만 유지한다.
      const requests = options.append ? 1 : Math.max(1, cached.pages);
      for (let index = 0; index < requests; index++) {
        response = await getCommentPage(jarId, noteId, { cursor, size: 30, focusId: !options.append && index === 0 ? focusId : null });
        if (revision !== commentRequestRef.current) return [];
        rows = mergeCommentPages(rows, response?.items || []);
        cursor = response?.nextCursor ?? cursor;
        pages++;
        if (!response?.hasMore) break;
      }
      commentPageRef.current = { noteId: Number(noteId), rows, pages, cursor, focusId };
      const items = normalizeCommentItems({ flat: true, items: rows });
      setJarZoomComments(items);
      setCommentPageInfo({ hasMore: !!response?.hasMore, totalCount: response?.totalCount ?? rows.length });
      patchCommentCountEverywhere(noteId, response?.totalCount ?? rows.length);

      // WebSocket 이벤트 처리 쪽에서 댓글 개수 계산할 수 있게 반환
      return items;
    } catch (e) {
      if (revision !== commentRequestRef.current) return [];
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "댓글을 불러오지 못했어요.";

      setJarZoomCommentsError(serverMessage);
      // 더 읽기에 실패해도 이미 읽은 댓글은 보존한다.
      if (!options.append) setJarZoomComments([]);

      return [];
    } finally {
      if (revision === commentRequestRef.current) setJarZoomCommentsLoading(false);
    }
  }

  return {
    jarZoomComments,
    commentPageInfo,
    jarZoomCommentsLoading,
    jarZoomCommentsError,
    setJarZoomCommentsError,
    resetCommentPage,
    loadJarZoomComments,
    setJarZoomCommentsLoading,
  };
}
