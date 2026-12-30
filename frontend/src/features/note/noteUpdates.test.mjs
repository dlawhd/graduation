// 쪽지 변경 후 목록 동기화 동작을 확인한다.
import test from "node:test";
import assert from "node:assert/strict";
import { mergeReactionSummary, updateMatchingNote } from "./noteUpdates.mjs";

test("실시간 반응은 같은 번호의 쪽지에만 반영하고 원본은 보존한다", () => {
  const note = { noteId: 9, commentCount: 3 };
  const counts = [{ emoji: "LOVE", count: 2 }];
  const patch = item => mergeReactionSummary(item, { myReaction: "LOVE", counts });
  assert.equal(updateMatchingNote(note, 8, patch), note);
  assert.equal(updateMatchingNote(null, 9, patch), null);
  assert.deepEqual(updateMatchingNote(note, "9", patch), { ...note, myReaction: "LOVE", reactionCounts: counts });
  assert.deepEqual(mergeReactionSummary({ id: 9 }, { reactionCounts: counts }).reactionCounts, counts);
  assert.equal(note.myReaction, undefined);
});
