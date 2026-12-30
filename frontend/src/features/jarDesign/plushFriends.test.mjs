// 인형 저금통의 표시 정보 동작을 확인한다.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLUSH_FRIENDS, CELL } from "./plush/friends.mjs";
import { gestures, portraits } from "./plush/parts.mjs";
import { SELECTABLE_JAR_BODIES, getJarBody } from "./jarBodies.mjs";
import { supportsPrepared3D } from "./preparedBody3D.mjs";

test("돼지 다음 11종은 두 자세의 투명 원화와 독립적인 관절 동작을 갖는다", () => {
  const css = readFileSync(new URL("./plush/friends.css", import.meta.url), "utf8");
  assert.equal(PLUSH_FRIENDS.length, 11);
  assert.deepEqual(SELECTABLE_JAR_BODIES.slice(0,12).map(b => b.id), ["PIG", ...PLUSH_FRIENDS.map(f => f.id)]);
  for (const {key, id, slots} of PLUSH_FRIENDS) {
    const atlas = readFileSync(new URL(`./plush/${key}.webp`, import.meta.url));
    assert.equal(atlas.toString("ascii", 12, 16), "VP8X", key);
    assert.ok(atlas[20] & 16, key);
    assert.equal(atlas.readUIntLE(24,3)+1, CELL*2, key);
    assert.equal(atlas.readUIntLE(27,3)+1, CELL, key);
    assert.ok(supportsPrepared3D(id));
    assert.equal(slots.length, 2);
    for (const slot of slots) {
      assert.ok(slot.centerX > 0 && slot.centerX < 1);
      assert.ok(slot.centerY > 0 && slot.centerY < getJarBody(id).window.y/480);
    }
    assert.ok(gestures[key].length >= 2);
    for (const part of [...gestures[key], portraits[key]]) {
      assert.ok(css.includes("@keyframes friend-" + part.motion + " "), part.motion);
    }
  }
});
