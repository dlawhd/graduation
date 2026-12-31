// 채팅 메시지가 재연결 중 겹치거나 순서가 바뀌어도 한 번씩 표시되는지 검사한다.
import test from "node:test";
import assert from "node:assert/strict";
import { mergeUniqueMessages, isBlankMessage } from "./chatMessages.mjs";

test("이미 받은 메시지는 최신 내용으로 교체하고 번호가 없는 항목은 건너뛴다", () => {
  const old = [{ messageId: 2, content: "전" }];
  const incoming = [{ messageId: 2, content: "후" }, {}, { messageId: 1 }];
  assert.deepEqual(mergeUniqueMessages(old, incoming), [incoming[2], incoming[0]]);
  assert.equal(old[0].content, "전");
});

test("공백만 있는 메시지는 전송 대상에서 제외한다", () => {
  assert.equal(isBlankMessage("   "), true);
  assert.equal(isBlankMessage(" 안녕 "), false);
});
