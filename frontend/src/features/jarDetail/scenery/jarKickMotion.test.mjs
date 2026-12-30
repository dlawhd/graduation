// 저금통이 튀어 오르는 경로 동작을 확인한다.
import assert from "node:assert/strict";
import test from "node:test";
import { createJarKickPath } from "./jarKickMotion.mjs";

function position(frame) {
  const [, x, y] = frame.transform.match(/translate3d\(([-\d.e+]+)(?:px)?,([-\d.e+]+)(?:px)?,0\)/);
  return [Number(x), Number(y)];
}

test("발차기 경로는 여러 번 튕기고 제자리로 돌아온다", () => {
  for (const stage of [
    { left: 0, top: 0, right: 1400, bottom: 755 },
    { left: 0, top: 0, right: 375, bottom: 515 },
  ]) {
    const jar = { left: stage.right * .42, top: stage.bottom * .46, width: 180, height: 180 };
    const radius = Math.hypot(jar.width, jar.height) * .37;
    const originallyX = jar.left + jar.width / 2;
    const originallyY = jar.top + jar.height / 2;

    for (const direction of [-1, 1]) {
      const route = createJarKickPath(stage, jar, direction, () => .6);
      const visitedWalls = new Set();
      let impacts = 0;
      let previousWalls = [];
      for (const [index, frame] of [...route.keyframes, ...route.walk].entries()) {
        const [x, y] = position(frame);
        const margins = [originallyX + x - radius, originallyY + y - radius,
          stage.right - originallyX - x - radius, stage.bottom - originallyY - y - radius];
        assert.ok(Math.min(...margins) >= -.001);
        if (index >= route.keyframes.length) continue;
        const touchingWalls = [0, 1, 2, 3].filter(wall => margins[wall] < .001);
        for (const wall of touchingWalls) {
          visitedWalls.add(wall);
          if (!previousWalls.includes(wall)) impacts += 1;
        }
        previousWalls = touchingWalls;
      }
      assert.ok(impacts >= 7);
      assert.equal(visitedWalls.size, 4);
      assert.notDeepEqual(position(route.keyframes.at(-1)), [0, 0]);
      assert.deepEqual(position(route.walk.at(-1)).map(Math.abs), [0, 0]);
      assert.equal(Math.abs(Number(route.walk.at(-1).transform.match(/rotate\((.+)deg\)/)[1]) % 360), 0);
    }
  }
});

test("차는 세기가 달라지면 정지 위치도 달라진다", () => {
  const stage = { left: 0, top: 0, right: 1200, bottom: 650 };
  const jar = { left: 560, top: 340, width: 240, height: 240 };
  const first = createJarKickPath(stage, jar, 1, () => .1);
  const second = createJarKickPath(stage, jar, 1, () => .9);
  assert.notDeepEqual(position(first.keyframes.at(-1)), position(second.keyframes.at(-1)));
});
