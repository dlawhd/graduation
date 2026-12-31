// 두 화면이 공유하는 길이 경계와 확인 입력 전 표시 상태를 검증한다.
import assert from "node:assert/strict";
import test from "node:test";
import { checkPassword } from "./passwordRules.mjs";

test("비밀번호 길이와 허용 특수문자 경계를 검사한다", () => {
  for (const length of [7, 8, 100, 101]) {
    const value = "A1!" + "a".repeat(length - 3);
    assert.equal(checkPassword(value, value).isPasswordValid, length === 8 || length === 100);
  }
  for (const value of ["1234567!", "abcdefg!", "abcdef12", "abcdef1 "]) {
    assert.equal(checkPassword(value, "").isPasswordValid, false);
  }
});

test("확인 칸이 비어 있으면 불일치 경고를 표시하지 않는다", () => {
  assert.equal(checkPassword("abc1234!", "").passwordMismatch, false);
  assert.equal(checkPassword("abc1234!", "abc1234?").passwordMismatch, true);
  assert.equal(checkPassword("abc1234!", "abc1234!").isPasswordMatched, true);
});
