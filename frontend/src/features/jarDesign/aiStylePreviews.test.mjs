import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { AI_STYLE_PREVIEWS, AI_STYLE_LABELS, isSelectableStyle } from "./aiStylePreviews.mjs";

test("스타일 식별자와 순서는 기존 API 계약을 유지한다", () => {
  assert.deepEqual(AI_STYLE_PREVIEWS.map((style) => style.id),
    ["CUTE_2D", "SOFT_25D", "HAND_DRAWN", "WEIRDO", "PIXEL", "NEON_DRAWING"]);
  assert.deepEqual(AI_STYLE_PREVIEWS.map(style => style.title), ["귀여움", "3D", "손그림", "기괴", "픽셀", "네온 드로잉"]);
  for (const id of ["WATERCOLOR", "CHROME_MIRROR", "RISO_PRINT"]) {
    assert.equal(isSelectableStyle(id), false);
    assert.ok(AI_STYLE_LABELS[id]);
  }
});

test("여섯 스타일은 고유한 설명과 경량 WebP 예시를 가진다", () => {
  assert.equal(new Set(AI_STYLE_PREVIEWS.map((style) => style.image)).size, 6);
  assert.equal(new Set(AI_STYLE_PREVIEWS.map((style) => style.description)).size, 6);
  for (const style of AI_STYLE_PREVIEWS) {
    assert.ok(style.title && style.description.length > 20);
    const path = new URL("../../../public" + style.image, import.meta.url);
    assert.ok(statSync(path).size < 20_000);
    assert.equal(readFileSync(path).toString("ascii", 8, 12), "WEBP");
  }
});
