// 입체 배지 표시 동작을 확인한다.
import test from "node:test";
import assert from "node:assert/strict";
import { Mesh, PlaneGeometry, Vector3 } from "three";
import { badgeGroups, retiredBadges } from "./memoryBadges.mjs";
import { placeBadge } from "./memoryBadge3D.mjs";
import { imageOnlyGeometry } from "./imageOnly3D.mjs";

// 그림 원본 없이도 실제 배지와 같은 윤곽 추출 및 두께 계산을 검증한다.
function badgeFixture() {
  return new Mesh(imageOnlyGeometry({width:8, height:8, data:new Uint8ClampedArray(8*8*4).fill(255)}));
}

test("전체 배지와 기존 저장 배지가 원래 중심과 크기를 유지하며 표면에 걸친다", () => {
  const body = new Mesh(new PlaneGeometry(2,2).translate(0,0,.23));
  const badge = badgeFixture();
  for (const {id} of [...badgeGroups.전체, ...retiredBadges]) {
    placeBadge(badge,{slotStyle:id,centerX:.375,centerY:.25,sizeRatio:.5},body);
    assert.equal(badge.position.x,-.25);
    assert.equal(badge.position.y,.5);
    assert.equal(badge.scale.x,.2);
    const halfDepth = badge.scale.z * badge.geometry.userData.extrusionDepth / 2;
    assert.ok(badge.position.z - halfDepth < .23 && badge.position.z + halfDepth > .23,id);
  }
});

test("이마 기울기에 맞추고 저금통을 돌려도 배지의 부착 위치가 달라지지 않는다", () => {
  const body = new Mesh(new PlaneGeometry(2,2).rotateX(-.35).translate(0,0,.18));
  const badge = badgeFixture();
  const slot = {slotStyle:"MJ_PUFFER_GATE",centerX:.5,centerY:.5,sizeRatio:.5};
  placeBadge(badge,slot,body);
  const normal = new Vector3(0,0,1).applyQuaternion(badge.quaternion);
  assert.ok(Math.abs(normal.y-Math.sin(.35)) < .0001);
  const start = badge.position.clone();
  body.rotation.y = Math.PI/2;
  body.updateMatrixWorld();
  placeBadge(badge,slot,body);
  assert.ok(start.equals(badge.position));
});
