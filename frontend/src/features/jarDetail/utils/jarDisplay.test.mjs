// 서버 응답과 날짜가 달라질 때 사용자가 보는 안내를 검증한다.
import assert from "node:assert/strict";
import test from "node:test";
import { jarRequestMessage } from "./jarRequestMessage.mjs";
import { formatDate, getDdayText } from "./shelfDates.mjs";

test("서버 오류 안내가 일반 메시지와 네트워크 오류보다 우선한다", () => {
  const data = { error: { message: "권한 없음" }, message: "요청 실패" };
  const error = { response: { data }, message: "연결 오류" };
  assert.equal(jarRequestMessage(error, "다시 시도"), "권한 없음");
  data.error.message = "";
  assert.equal(jarRequestMessage(error, "다시 시도"), "요청 실패");
});

test("서버 응답이 없으면 요청 오류를 쓰고, 메시지도 없으면 기본 문구를 쓴다", () => {
  assert.equal(jarRequestMessage(new Error("연결 오류"), "재시도"), "연결 오류");
  assert.equal(jarRequestMessage(null, "재시도"), "재시도");
});

test("개봉 상태가 날짜보다 우선하며 잘못된 날짜와 개봉 대기를 구분한다", () => {
  assert.equal(formatDate("invalid"), "-");
  assert.equal(getDdayText(null, true), "열림");
  assert.equal(getDdayText(null, false), "날짜 미정");
  assert.equal(getDdayText("2000-01-01T00:00:00Z", false), "열림 확인 중");
});
