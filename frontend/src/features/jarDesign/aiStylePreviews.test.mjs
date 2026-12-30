// AI 스타일 선택과 미리보기 동작을 확인한다.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { AI_STYLE_PREVIEWS, AI_STYLE_LABELS, isSelectableStyle } from "./aiStylePreviews.mjs";

test("스타일 식별자와 순서는 기존 API 계약을 유지한다", () => {
  assert.deepEqual(AI_STYLE_PREVIEWS.map((style) => style.id),
    ["CUTE_2D", "SOFT_25D", "HAND_DRAWN", "WEIRDO", "PIXEL", "DORAEMON", "SHIN_CHAN", "GHIBLI", "YOUR_NAME"]);
  assert.deepEqual(AI_STYLE_PREVIEWS.map(style => style.title), ["귀여움", "3D", "손그림", "기괴", "픽셀", "도라에몽", "짱구", "지브리", "너의 이름은"]);
  for (const id of ["NEON_DRAWING", "WATERCOLOR", "CHROME_MIRROR", "RISO_PRINT"]) {
    assert.equal(isSelectableStyle(id), false);
    assert.ok(AI_STYLE_LABELS[id]);
  }
});

test("아홉 스타일은 고유한 설명과 경량 이미지 예시를 가진다", () => {
  assert.equal(new Set(AI_STYLE_PREVIEWS.map((style) => style.image)).size, 9);
  assert.equal(new Set(AI_STYLE_PREVIEWS.map((style) => style.description)).size, 9);
  for (const style of AI_STYLE_PREVIEWS) {
    assert.ok(style.title && style.description.length > 20);
    const path = new URL("../../../public" + style.image, import.meta.url);
    assert.ok(statSync(path).size < 20_000);
    if (style.image.endsWith(".svg")) assert.match(readFileSync(path, "utf8"), /^<svg /);
    else assert.equal(readFileSync(path).toString("ascii", 8, 12), "WEBP");
  }
});
