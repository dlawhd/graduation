// 계정 인증 입력과 제한 시간 동작을 확인한다.
import test from "node:test";
import assert from "node:assert/strict";
import { parseKstDateTime, formatRemainingTime, remainingSeconds, normalizeLoginMethods } from "./verification.mjs";

test("인증 시각은 시간대가 없는 경우에만 KST를 적용한다", () => {
  const expected = Date.parse("2026-12-26T15:00:00.123Z");
  for (const suffix of ["", "+09:00"]) {
    assert.equal(parseKstDateTime("2026-12-27T00:00:00.123456" + suffix), expected);
  }
  assert.equal(parseKstDateTime("2026-12-26T15:00:00.123Z"), expected);
  for (const value of [null, "", "bad", {}]) assert.equal(parseKstDateTime(value), null);
});

test("탭을 떠나 있던 시간과 만료 경계를 반영한다", () => {
  assert.equal(formatRemainingTime(remainingSeconds(301000, 1000)), "05:00");
  assert.equal(remainingSeconds(301000, 300999), 1);
  assert.equal(formatRemainingTime(remainingSeconds(301000, 302000)), "00:00");
});

test("가입과 계정 찾기에 지원되는 로그인 방법만 중복 없이 표시한다", () => {
  assert.deepEqual(normalizeLoginMethods(["local", " Google ", "GOOGLE", "none"]), ["LOCAL", "GOOGLE"]);
  assert.deepEqual(normalizeLoginMethods(null), []);
});
