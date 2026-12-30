// 쪽지 변경 사항을 기존 목록과 상세 정보에 반영한다.
// 리액션 응답을 기존 note 객체에 합쳐주는 함수
export function mergeReactionSummary(note, summary) {
  if (!note) return note;

  return {
    ...note,
    myReaction: summary?.myReaction ?? null,
    reactionCounts: Array.isArray(summary?.counts)
      ? summary.counts
      : Array.isArray(summary?.reactionCounts)
      ? summary.reactionCounts
      : [],
  };
}

// 목록과 상세가 같은 쪽지를 가리킬 때만 함께 갱신한다.
export function updateMatchingNote(note, id, update) {
  return note && Number(note.noteId ?? note.id) === Number(id) ? update(note) : note;
}
