// 첨부 사진과 영상의 업로드 준비 동작을 확인한다.
import test from "node:test";
import assert from "node:assert/strict";
import { fitNoteImage, NOTE_VIDEO_MAX_SIZE, prepareNoteMedia } from "./prepareNoteMedia.mjs";

test("최대 화소와 한 변 제한을 각각 적용하고 작은 사진은 확대하지 않는다", () => {
  for (const [width, height] of [[4096, 4096], [8192, 2048], [100, 250]]) {
    assert.deepEqual(fitNoteImage(width, height), { width, height });
  }
  assert.deepEqual(fitNoteImage(4261, 5687), { width: 3545, height: 4732 });
  assert.deepEqual(fitNoteImage(10000, 1000), { width: 8192, height: 819 });
  assert.deepEqual(fitNoteImage(1, 20000), { width: 1, height: 8192 });
});

test("영상 30MB 경계는 재인코딩하지 않는다", async () => {
  for (const type of ["video/mp4", "video/quicktime", "video/webm"]) {
    const file = { type, size: NOTE_VIDEO_MAX_SIZE };
    assert.equal(await prepareNoteMedia(file, assert.fail), file);
  }
});

test("지원하지 않는 파일은 전송 전에 거절한다", async () => {
  await assert.rejects(prepareNoteMedia({ type: "text/plain" }), /선택해 주세요/);
});
