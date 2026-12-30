// 브라우저 저장소 접근 실패 처리 동작을 확인한다.
import test from "node:test";
import assert from "node:assert/strict";
import { createStorage } from "./browserStorage.mjs";

for (const [name, resolve] of [
  ["접근 자체가 거부된 경우", () => { throw new Error("blocked"); }],
  ["저장소 호출이 거부된 경우", () => new Proxy({}, { get() { throw new Error("quota"); } })],
]) {
  test(name, () => {
    const storage = createStorage(resolve);
    assert.equal(storage.getItem("key"), null);
    assert.equal(storage.setItem("key", "value"), false);
    assert.equal(storage.removeItem("key"), false);
  });
}

test("정상 저장 시 읽기와 삭제 결과를 호출자에게 전달한다", () => {
  const values = new Map();
  const storage = createStorage(() => ({
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  }));
  assert.equal(storage.setItem("key", "value"), true);
  assert.equal(storage.getItem("key"), "value");
  assert.equal(storage.removeItem("key"), true);
  assert.equal(storage.getItem("key"), null);
});
