// 브라우저 검사를 순서대로 실행하고 실패 결과를 전달한다.
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { createServer, preview } from "vite";

// CI와 로컬 모두 하나의 서버에서 같은 순서로 실행한다. 운영 주소는 받지 않는다.
const built = process.argv[2] === "--built";
import { address } from "./test-server.cjs";
const server = built ? await preview({ preview: address }) : await createServer({ server: { ...address, watch: null } });
try {
  if (!built) await server.listen();
  const requested = built ? ["recovery.browser.cjs"] : process.argv.slice(2);
  const files = readdirSync("tests").filter(file => file.endsWith(".browser.cjs")).sort();
  if (requested.some(file => !files.includes(file))) throw new Error("브라우저 테스트 파일명을 확인해 주세요.");
  const failures = [];
  for (const file of requested.length ? requested : files) {
    console.log("Running", file);
    const child = spawn(process.execPath, ["tests/" + file], {
      stdio: "inherit", timeout: 300000,
      env: { ...process.env, TEST_BASE_URL: server.resolvedUrls.local[0].replace(/\/$/, "") },
    });
    const code = await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", resolve);
    });
    if (code !== 0) failures.push(file);
  }
  if (failures.length) throw new Error("실행 실패 " + failures.join(", "));
} finally {
  if (built) server.httpServer.close();
  else await server.close();
}
