// api-contract 동작을 브라우저에서 검증한다.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { JAR_BODIES } from "../src/features/jarDesign/jarBodies.mjs";
import { AI_STYLE_PREVIEWS } from "../src/features/jarDesign/aiStylePreviews.mjs";
import { EDITABLE_THEME_OPTIONS } from "../src/features/jarDetail/constants/jarDetailLabels.js";

// 이전 서버의 추가 값은 허용하되 이 브라우저가 보내는 값은 모두 서버가 수락해야 한다.
function serverValues(path) {
  const url = new URL("../../src/main/java/shop/esjh/memoryjar/enums/" + path + ".java", import.meta.url);
  const source = readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
  const body = source.match(/public\s+enum\s+\w+\s*\{([^;}]+)/)?.[1];
  assert.ok(body, path);
  return new Set(body.split(",").map(value => value.trim()));
}

for (const [path, values] of [
  ["jar/JarTheme", EDITABLE_THEME_OPTIONS.map(item => item.value)],
  ["ai/JarAiStyle", AI_STYLE_PREVIEWS.map(item => item.id)],
  ["ai/JarBodyStyle", [...JAR_BODIES.map(item => item.id), "CUSTOM"]],
]) {
  test(path + " 프론트가 보내는 값과 서버 계약", () => {
    const server = serverValues(path);
    assert.ok(values.length > 1);
    assert.equal(new Set(values).size, values.length);
    assert.deepEqual(values.filter(value => !server.has(value)), []);
  });
}
