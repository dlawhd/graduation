// 개봉 여행 날짜와 도착 문구 동작을 확인한다.
import test from "node:test";
import assert from "node:assert/strict";
import { canShowJarOpening, journeyDates, seasonAt } from "./jarOpening.mjs";
import { createJarOpeningAudio } from "./jarOpeningAudio.mjs";

test("현재 서버 응답이 열린 저금통일 때만 연출한다", () => {
  const jar = { jarId: 7, isOpen: true };
  assert.equal(canShowJarOpening(true, jar), true);
  for (const value of [false, "true", undefined]) assert.equal(canShowJarOpening(true, { ...jar, isOpen: value }), false);
  assert.equal(canShowJarOpening(false, jar), false);
  assert.equal(canShowJarOpening(true, null), false);
});
test("다른 저금통 이벤트와 잘못된 번호는 거절한다", () => {
  assert.equal(canShowJarOpening(true, { jarId: 7, isOpen: true }, { jarId: 8 }), false);
  for (const jarId of [0, -1, Infinity, NaN, "invalid", 1.5]) assert.equal(canShowJarOpening(true, { jarId, isOpen: true }), false);
  assert.equal(canShowJarOpening(true, { jarId: 7, isOpen: true }, { jarId: "7" }), true);
});
test("한국 날짜는 자정을 넘으면 이틀, 당일에는 시각으로 진행한다", () => {
  const trip = journeyDates("2026-12-31T14:30:00Z", "2026-12-31T15:10:00Z");
  assert.equal(trip.days, 2);
  assert.equal(trip.label(1), "2027.01.01");
  const short = journeyDates("2026-03-01T02:00:00Z","2026-03-01T03:00:00Z");
  assert.equal(short.days, 1);
  assert.equal(short.label(.5), "11:30");
  assert.equal(journeyDates(null, null).days, null);
});
test("도착 문구는 자정을 넘어도 24시간 미만이면 실제 경과 시간을 표시한다", () => {
  const start = "2027-01-01T23:50:00+09:00";
  const label = end => journeyDates(start, end).arrival.map(({ value, unit }) => value + unit).join(" ");
  assert.equal(label("2027-01-01T23:50:30+09:00"), "30초");
  assert.equal(label("2027-01-01T23:51:00+09:00"), "1분");
  assert.equal(label("2027-01-02T00:00:00+09:00"), "10분");
  assert.equal(label("2027-01-02T03:10:00+09:00"), "3시간 20분");
  assert.equal(label("2027-01-02T09:50:00+09:00"), "10시간");
  assert.equal(label("2027-01-02T23:49:59+09:00"), "23시간 59분");
  assert.equal(label("2027-01-02T23:50:00+09:00"), "2일");
  assert.equal(label("2027-01-07T23:50:00+09:00"), "7일");
  assert.equal(label("2027-01-01T23:49:00+09:00"), "");
  assert.equal(label(null), "");
});

test("2년의 계절이 반복되며 전환 구간에는 가중치가 이어진다", () => {
  const trip = journeyDates("2025-01-01T00:00Z","2027-01-01T00:00Z");
  const seasons = Array.from({length:9}, (_,i) => seasonAt(trip.at(i / 8)));
  assert.deepEqual(seasons.map(s => s.indexOf(Math.max(...s))), [3,0,1,2,3,0,1,2,3]);
  const may = seasonAt(new Date("2026-05-15"));
  assert.ok(may[0] > 0 && may[1] > 0 && may[0]+may[1] === 1);
});

/** 오디오 정책·자원 해제를 검사하는 로컬 대역이다. 실제 스피커로 소리를 내지 않는다. */
function audioFixture() {
  const contexts = [], voices = [];
  class Context {
    constructor() { this.state = "suspended"; this.currentTime = 0; this.destination = {}; this.closed = false; contexts.push(this); }
    resume() { this.state = "running"; return Promise.resolve(); }
    close() { this.closed = true; return Promise.resolve(); }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} }; }
    createOscillator() {
      const voice = { frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {}, start() { this.started = true; }, stop() { this.stops = (this.stops || 0) + 1; } };
      voices.push(voice); return voice;
    }
  }
  return { Context, contexts, voices };
}
test("오디오는 명시적 play 전에는 초기화되지 않는다", () => {
  const fixture = audioFixture(), audio = createJarOpeningAudio(fixture.Context);
  assert.equal(fixture.contexts.length, 0); audio.prepare();
  assert.equal(fixture.voices.length, 0); audio.play("depart");
  assert.equal(fixture.contexts.length, 1); assert.equal(fixture.voices.length, 1);
  audio.play("track"); audio.play("arrive");
  assert.equal(fixture.contexts.length, 1); assert.equal(fixture.voices.length, 5);
  audio.close();
});
test("음소거와 닫기는 음원을 중지하고 닫힌 뒤 재생하지 않는다", () => {
  const fixture = audioFixture(), audio = createJarOpeningAudio(fixture.Context);
  audio.play("arrive"); audio.stop();
  assert.ok(fixture.voices.every(voice => voice.stops === 2));
  fixture.voices.forEach(voice => voice.onended());
  audio.close(); audio.play("depart");
  assert.equal(fixture.contexts[0].closed, true); assert.equal(fixture.voices.length, 2);
});
test("오디오 미지원과 초기화 실패는 연출을 중단하지 않는다", () => {
  assert.doesNotThrow(() => { const audio = createJarOpeningAudio(null); audio.play("depart"); audio.close(); });
  class Unsupported { constructor() { throw new Error("unsupported"); } }
  assert.doesNotThrow(() => { const audio = createJarOpeningAudio(Unsupported); audio.play("depart"); audio.close(); });
});
