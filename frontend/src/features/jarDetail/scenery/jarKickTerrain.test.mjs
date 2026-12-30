// 지면 위치와 충돌 판정 동작을 확인한다.

import assert from "node:assert/strict";
import test from "node:test";
import { createJarKickPath } from "./jarKickMotion.mjs";
import { groundAt, groundPoint, groundScale, KICK_TERRAIN, scenePoint, sceneryFraming } from "./jarKickTerrain.mjs";

test("수면과 지면을 구분하고 원래 받침의 크기를 유지한다", () => {
  assert.equal(groundAt(KICK_TERRAIN.REED_LAKE, .63, .62), "water");
  assert.equal(groundAt(KICK_TERRAIN.REED_LAKE, .63, .74), "leaves");
  assert.equal(groundAt(KICK_TERRAIN.COAST, .23, .66), "foam");
  assert.notEqual(groundAt(KICK_TERRAIN.COAST, .56, .74), "foam");
  assert.equal(groundAt(KICK_TERRAIN.RAINY_ALLEY, .35, .65), "puddle");
  assert.equal(groundAt(KICK_TERRAIN.RAINY_ALLEY, .48, .68), "wetStone");
  for (const terrain of Object.values(KICK_TERRAIN)) {
    const anchor = (terrain.near + terrain.far) / 2;
    assert.equal(groundScale(terrain, anchor, anchor), 1);
    assert.ok(Math.abs(groundScale(terrain, anchor, terrain.far) - terrain.small) < 1e-10);
    assert.equal(groundScale(terrain, anchor, terrain.near), terrain.large);
  }
});

const SCENES = [
  ["REED_LAKE", .634,.701,.6,.8, "water"],
  ["MAPLE_HANOK", .62,.827,.6,.7, "earth"],
  ["TEA_FIELDS", .655,.716,.6,.8, "tea"],
  ["LAVENDER_HILL", .635,.75,.61,.73, "lavender"],
  ["COAST", .545,.736,.54,.48, "foam"],
  ["BAMBOO_GROVE", .595,.704,.58,.66, "earth"],
  ["HYDRANGEA_GREENHOUSE", .633,.789,.6,.78, "glass"],
  ["AURORA_SNOWFIELD", .575,.742,.56,.63, "snow"],
  ["RED_DUNES", .55,.72,.56,.45, "sand"],
  ["RAINY_ALLEY", .592,.747,.54,.62, "wetStone"],
];

test("열 가지 풍경에서 크롭과 원근이 맞고 지형 효과가 발생한 뒤 제자리로 돌아온다", () => {
  for (const [id, anchorX, anchorY, desktop, phone, effect] of SCENES) {
    for (const [width,height,size,alignment] of [[1400,754,280,desktop],[375,515,191,phone]]) {
      const terrain = KICK_TERRAIN[id];
      const frame = sceneryFraming(width,height,1536,1024,alignment,.66);
      const [x,y] = scenePoint(frame,anchorX,anchorY);
      assert.deepEqual(groundPoint(frame,x,y).map(value => value.toFixed(5)), [anchorX.toFixed(5),anchorY.toFixed(5)]);
      const stage = { left:0, top:0, right:width, bottom:height };
      const jar = { left:x-size/2, top:y-size*.89, width:size, height:size };
      const impacts = new Set();
      for (const seed of [.13,.56,.91]) {
        const route = createJarKickPath(stage,jar,x < width*.58 ? 1 : -1,() => seed,{frame,terrain});
        assert.equal(route.points[0].scale, 1, id);
        assert.equal(route.footsteps.length, (route.walk.length - 2) / 2, id);
        route.footsteps.forEach((step, index) => {
          const landing = route.walkPoints[index * 2 + 3];
          assert.equal(step.time, landing.time, id);
          assert.equal(step.y, landing.y, id);
          assert.equal(step.type, groundAt(terrain, ...groundPoint(frame, step.x, step.y)), id);
          const foot = Math.sign(step.x - landing.x);
          if (index > 0 && foot !== 0) assert.notEqual(foot,
            Math.sign(route.footsteps[index - 1].x - route.walkPoints[index * 2 + 1].x), id);
        });
        if (id === "HYDRANGEA_GREENHOUSE" || id === "MAPLE_HANOK") {
          assert.ok(Math.min(...route.points.map(point => point.x)) < width*.3, id);
          assert.ok(Math.max(...route.points.map(point => point.x)) > width*.7, id);
        }
        assert.deepEqual(route.walkPoints.at(-1), { ...route.points[0], time:route.walkMs/1000 }, id);
        assert.ok(route.points.some(point => point.scale <= terrain.small + .00001), id);
        assert.ok(route.points.some(point => point.scale >= terrain.large - .00001), id);
        for (const hit of route.effects) {
          const [u,v] = groundPoint(frame,hit.x,hit.y);
          if (hit.type === "glass") assert.ok(v >= terrain.far - .00001, id);
          else assert.equal(groundAt(terrain,u,v), hit.type, id);
          impacts.add(hit.type);
        }
      }
      assert.ok(impacts.has(effect), id + " " + width);
    }
  }
});
