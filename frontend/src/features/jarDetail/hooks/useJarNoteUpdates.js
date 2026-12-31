// 이모지와 댓글 수 변경을 쪽지 목록과 상세에 같은 기준으로 반영한다.
import { useState } from "react";
import apiClient, { fetchCsrf } from "../../../api/apiClient";
import { updateMatchingNote, mergeReactionSummary } from "../../note/noteUpdates.mjs";

export function useJarNoteUpdates({ jar, jarId, notify, setJarZoomNotes, setJarZoomDetailNote }) {
  const [jarZoomReactingNoteId, setJarZoomReactingNoteId] = useState(null);

  // 상세 화면에서 선택한 이모지 반응을 반영한다.
  async function handleReactInJarZoomDetail(noteId, emoji) {
    if (!jar?.jarId || !noteId) return;

    if (!jar?.isOpen) {
      notify("저금통이 열린 뒤에 리액션을 남길 수 있어요.");
      return;
    }

    setJarZoomReactingNoteId(noteId);

    try {
      await fetchCsrf();

      const response = await apiClient.post(
        `/api/v1/jars/${jarId}/notes/${noteId}/reactions`,
        { emoji }
      );

      const summary = response.data?.data;

      patchZoomReaction(noteId, summary);
    } catch (e) {
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "리액션 처리에 실패했어요.";

      notify(serverMessage);
    } finally {
      setJarZoomReactingNoteId(null);
    }
  }

  // 쪽지 목록에서 특정 쪽지 한 개의 리액션 정보만 변경한다.
  function patchZoomReaction(noteId, summary) {
    patchZoomNote(noteId, (note) => mergeReactionSummary(note, summary));
  }

  // 같은 쪽지가 표시된 목록과 상세의 댓글 수를 함께 맞춘다.
  function patchCommentCountEverywhere(noteId, count) {
    patchZoomNote(noteId, (note) => ({ ...note, commentCount: Number(count) }));
  }

  // 확대 화면의 쪽지 정보에 변경 사항을 합친다.
  function patchZoomNote(noteId, update) {
    const patch = (note) => updateMatchingNote(note, noteId, update);
    setJarZoomNotes((notes) => (notes ?? []).map(patch));
    setJarZoomDetailNote(patch);
  }

  return {
    jarZoomReactingNoteId,
    handleReactInJarZoomDetail,
    patchZoomReaction,
    patchCommentCountEverywhere,
  };
}
