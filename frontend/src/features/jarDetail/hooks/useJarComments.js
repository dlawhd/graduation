// 댓글 작성과 답글, 편집 상태를 관리하고 변경 후 기존 페이지 조회로 목록을 동기화한다.
import { useLayoutEffect, useState } from "react";
import { useRequestGate } from "../../../api/useRequestGate";
import apiClient, { fetchCsrf } from "../../../api/apiClient";
import { askUser } from "../../../components/userFeedback";
import { normalizeCommentContent, findCommentPath } from "../utils/jarDetailUtils";

export function useJarComments({ jarId, jarZoomDetailNoteId, notify, setJarZoomCommentsError, loadJarZoomComments }) {
  const requests = useRequestGate(`${jarId}:${jarZoomDetailNoteId}`);
  // 지금 어떤 댓글 아래에 답글 입력창을 열었는지 저장
  const [replyTargetCommentId, setReplyTargetCommentId] = useState(null);

  // 댓글별 답글 입력값 저장
  // 예:
  // {
  //   10: "첫 번째 댓글에 쓰는 답글",
  //   20: "두 번째 댓글에 쓰는 답글"
  // }
  const [replyDraftMap, setReplyDraftMap] = useState({});

  // 어떤 댓글의 답글 목록을 펼쳐서 보고 있는지 저장
  const [replyExpandedMap, setReplyExpandedMap] = useState({});

  // 새 댓글 입력창 값
  const [commentDraft, setCommentDraft] = useState("");

  // 댓글 등록 / 수정 공통 저장 로딩
  const [commentSubmitting, setCommentSubmitting] = useState(false);

  // 지금 수정 중인 댓글 id
  const [editingCommentId, setEditingCommentId] = useState(null);

  // 수정 textarea 값
  const [editingContent, setEditingContent] = useState("");

  // 삭제 중인 댓글 id
  const [deletingCommentId, setDeletingCommentId] = useState(null);

  // 다른 쪽지를 열 때 이전 쓰기 요청의 진행 표시도 함께 정리한다.
  useLayoutEffect(() => {
    setCommentSubmitting(false);
    setDeletingCommentId(null);
  }, [requests]);

  /*
   * 어떤 댓글 아래에 답글 입력창을 열지 정하는 함수야.
   *
   * UX 규칙
   * - 같은 댓글을 다시 누르면 닫기
   * - 다른 댓글로 이동할 때
   *   입력 중인 답글이 비어 있으면 바로 이동
   *   입력 중인 답글이 있으면 한 번 물어보고 이동
   */
  async function handleToggleReply(commentId) {
    // 지금 열려 있는 답글창이 없으면 그냥 열기
    if (!replyTargetCommentId) {
      setReplyTargetCommentId(commentId);
      return;
    }

    // 같은 댓글을 다시 누르면 닫기
    if (replyTargetCommentId === commentId) {
      const currentDraft = normalizeCommentContent(
        replyDraftMap[replyTargetCommentId]
      );

      if (currentDraft) {
        const ok = await askUser("작성 중인 답글이 있어요. 닫을까요?");
        if (!ok) return;
      }

      setReplyTargetCommentId(null);
      return;
    }

    // 다른 댓글로 이동하려는 경우
    const currentDraft = normalizeCommentContent(
      replyDraftMap[replyTargetCommentId]
    );

    // 작성 중인 내용이 있으면 확인
    if (currentDraft) {
      const ok = await askUser(
        "작성 중인 답글이 있어요.\n다른 댓글로 이동하면 지금 내용은 그대로 두고 입력창만 바뀌어요. 이동할까요?"
      );

      if (!ok) return;
    }

    setReplyTargetCommentId(commentId);
  }

  /*
   * 특정 댓글의 답글 목록을 펼치거나 숨기는 함수야.
   *
   * - true면 답글 목록 보여주기
   * - false면 답글 목록 숨기기
   */
  function handleToggleReplies(commentId) {
    setReplyExpandedMap((prev) => ({
      ...prev,
      [commentId]: !prev[commentId],
    }));
  }

  /*
   * 특정 댓글 아래 답글 입력값을 저장하는 함수야.
   */
  function handleReplyDraftChange(commentId, value) {
    setReplyDraftMap((prev) => ({
      ...prev,
      [commentId]: value,
    }));
  }

  /*
   * 이 함수는 특정 댓글 아래에 대댓글을 등록하는 역할을 해.
   */
  async function handleCreateReply(parentCommentId) {
    const isCurrent = requests.captureScope();
    const noteId = jarZoomDetailNoteId;
    const content = normalizeCommentContent(replyDraftMap[parentCommentId]);

    if (!noteId || !parentCommentId) return;

    if (!content) {
      setJarZoomCommentsError("답글 내용을 입력해 주세요.");
      return;
    }

    setCommentSubmitting(true);

    try {
      await fetchCsrf();

      // 답글을 저장하고, 저장된 답글 id를 받아온다.
      const createRes = await apiClient.post(
        `/api/v1/jars/${jarId}/notes/${noteId}/comments`,
        {
          content,
          parentCommentId,
        }
      );

      const createdCommentId = createRes.data?.data?.commentId;

      // 새 답글과 조상 경로만 추가로 포함하고 이미 읽은 페이지를 갱신한다.
      if (!isCurrent()) return;
      const refreshedComments = await loadJarZoomComments(noteId, { focusId: createdCommentId });
      if (!isCurrent()) return;

      // 새로 만든 답글이 댓글 트리 어디에 있는지 찾는다.
      const createdPath = findCommentPath(refreshedComments, createdCommentId);

      // 새 답글을 보려면 펼쳐야 하는 부모 댓글들을 전부 펼친다.
      if (createdPath && createdPath.length > 1) {
        const parentIdsToExpand = createdPath.slice(0, -1);

        setReplyExpandedMap((prev) => {
          const next = { ...prev };

          parentIdsToExpand.forEach((commentId) => {
            next[commentId] = true;
          });

          return next;
        });
      } else {
        // 혹시 path를 못 찾으면 최소한 답글 단 대상 댓글은 펼친다.
        setReplyExpandedMap((prev) => ({
          ...prev,
          [parentCommentId]: true,
        }));
      }

      // 입력창 값 비우기
      setReplyDraftMap((prev) => ({
        ...prev,
        [parentCommentId]: prev[parentCommentId] === replyDraftMap[parentCommentId] ? "" : prev[parentCommentId],
      }));

      // 답글 입력창 닫기
      setReplyTargetCommentId(current => current === parentCommentId ? null : current);

      // 방금 답글 단 댓글의 답글 목록 펼치기
      setReplyExpandedMap((prev) => ({
        ...prev,
        [parentCommentId]: true,
      }));

      // 총 댓글 수 다시 계산
      // 전체 수는 페이지 응답의 totalCount를 사용한다. 읽은 댓글 수와 혼동하지 않는다.
    } catch (e) {
      if (!isCurrent()) return;
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "답글 등록에 실패했어요.";

      notify(serverMessage);
    } finally {
      if (isCurrent()) setCommentSubmitting(false);
    }
  }

  // 새 댓글이나 답글을 등록한다.
  async function handleCreateComment() {
    const isCurrent = requests.captureScope();
    const noteId = jarZoomDetailNoteId;
    const content = normalizeCommentContent(commentDraft);

    if (!noteId) return;

    if (!content) {
      setJarZoomCommentsError("댓글 내용을 입력해 주세요.");
      return;
    }

    setCommentSubmitting(true);

    try {
      await fetchCsrf();

      const created = await apiClient.post(
        `/api/v1/jars/${jarId}/notes/${noteId}/comments`,
        { content }
      );

      if (!isCurrent()) return;
      await loadJarZoomComments(noteId, { focusId: created.data?.data?.commentId });
      if (!isCurrent()) return;
      // 대기 중에 입력한 다음 댓글은 보존한다.
      setCommentDraft(current => current === commentDraft ? "" : current);
    } catch (e) {
      if (!isCurrent()) return;
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "댓글 등록에 실패했어요.";

      notify(serverMessage);
    } finally {
      if (isCurrent()) setCommentSubmitting(false);
    }
  }

  // 편집한 댓글 내용을 저장한다.
  async function handleUpdateComment(commentId) {
    const isCurrent = requests.captureScope();
    const noteId = jarZoomDetailNoteId;
    const content = normalizeCommentContent(editingContent);

    if (!noteId || !commentId) return;

    if (!content) {
      setJarZoomCommentsError("댓글 내용을 입력해 주세요.");
      return;
    }

    setCommentSubmitting(true);

    try {
      await fetchCsrf();

      await apiClient.patch(
        `/api/v1/jars/${jarId}/notes/${noteId}/comments/${commentId}`,
        { content }
      );

      if (!isCurrent()) return;
      await loadJarZoomComments(noteId, { focusId: commentId });
      if (!isCurrent()) return;
      setEditingCommentId(null);
      setEditingContent("");
    } catch (e) {
      if (!isCurrent()) return;
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "댓글 수정에 실패했어요.";

      notify(serverMessage);
    } finally {
      if (isCurrent()) setCommentSubmitting(false);
    }
  }

  // 선택한 댓글의 삭제를 요청한다.
  async function handleDeleteComment(commentId) {
    const isCurrent = requests.captureScope();
    const noteId = jarZoomDetailNoteId;

    if (!noteId || !commentId) return;

    const ok = await askUser("이 댓글을 삭제할까요?");
    if (!isCurrent()) return;
    if (!ok) return;

    setDeletingCommentId(commentId);

    try {
      await fetchCsrf();

      await apiClient.delete(
        `/api/v1/jars/${jarId}/notes/${noteId}/comments/${commentId}`
      );

      if (!isCurrent()) return;
      await loadJarZoomComments(noteId);
      if (!isCurrent()) return;

      if (editingCommentId === commentId) {
        setEditingCommentId(null);
        setEditingContent("");
      }
    } catch (e) {
      if (!isCurrent()) return;
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "댓글 삭제에 실패했어요.";

      notify(serverMessage);
    } finally {
      if (isCurrent()) setDeletingCommentId(null);
    }
  }


  // 기존 댓글을 편집 상태로 바꾼다.
  function handleStartEditComment(comment) {
    setEditingCommentId(comment.commentId);
    setEditingContent(comment.content || "");
  }

  // 댓글 편집을 취소한다.
  function handleCancelEditComment() {
    setEditingCommentId(null);
    setEditingContent("");
  }

  return {
    replyTargetCommentId,
    setReplyTargetCommentId,
    replyDraftMap,
    setReplyDraftMap,
    replyExpandedMap,
    setReplyExpandedMap,
    commentDraft,
    setCommentDraft,
    commentSubmitting,
    editingCommentId,
    setEditingCommentId,
    editingContent,
    setEditingContent,
    deletingCommentId,
    handleToggleReply,
    handleToggleReplies,
    handleReplyDraftChange,
    handleCreateReply,
    handleCreateComment,
    handleUpdateComment,
    handleDeleteComment,
    handleStartEditComment,
    handleCancelEditComment,
  };
}
