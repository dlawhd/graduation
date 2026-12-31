// 실제 브라우저 코덱으로 로컬 사본만 검증한다. 외부 요청과 업로드는 허용하지 않는다.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const { base } = require("./test-server.cjs");

(async () => {
  const browser = await chromium.launch({ channel: "chrome", args: ["--autoplay-policy=no-user-gesture-required"] });
  try {
    const page = await browser.newPage();
    await page.route("**/*", route => {
      const url = route.request().url();
      if (url === base + "/media-check") return route.fulfill({ contentType: "text/html", body: "<input type=file>" });
      return url.startsWith(base + "/") ? route.continue() : route.abort();
    });
    await page.goto(base + "/media-check");
    if (process.env.NOTE_TEST_PHOTO) await page.setInputFiles("input", process.env.NOTE_TEST_PHOTO);
    const photo = await page.evaluate(async () => {
      const { prepareNoteMedia } = await import("/src/features/note/prepareNoteMedia.mjs");
      const canvas = document.createElement("canvas");
      canvas.width = 4261;
      canvas.height = 5687;
      const source = document.querySelector("input").files[0] || new File([
        await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg")),
      ], "large.jpg", { type: "image/jpeg" });
      const steps = [];
      const result = await prepareNoteMedia(source, step => steps.push(step.percent));
      const bitmap = await createImageBitmap(result);
      return { before: source.size, after: result.size, width: bitmap.width, height: bitmap.height,
        unchanged: await prepareNoteMedia(result) === result, steps };
    });
    console.log(photo);
    assert.equal(photo.width, 3545);
    assert.equal(photo.height, 4732);
    assert.ok(photo.after <= 10 * 1024 ** 2 && photo.unchanged && photo.steps.at(-1) === 100);

    const movie = await page.evaluate(async () => {
      const { prepareNoteMedia, NOTE_VIDEO_MAX_SIZE } = await import("/src/features/note/prepareNoteMedia.mjs");
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 240;
      const { CanvasSource, AudioBufferSource, BufferTarget, Output, WebMOutputFormat } =
        await import("/tests/note-media-fixture.mjs");
      const target = new BufferTarget();
      const output = new Output({ target, format: new WebMOutputFormat() });
      const frames = new CanvasSource(canvas, { codec: "vp8", bitrate: 400000 });
      const audio = new AudioBufferSource({ codec: "opus", bitrate: 96000 });
      output.addVideoTrack(frames);
      output.addAudioTrack(audio);
      await output.start();
      const sound = new AudioBuffer({ length: 48000, sampleRate: 48000 });
      sound.getChannelData(0).forEach((_, i, samples) => { samples[i] = Math.sin(i / 20) * 0.2; });
      await audio.add(sound);
      for (let i = 0; i < 20; i++) {
        canvas.getContext("2d").fillRect(i * 10, 10, 10, 50);
        await frames.add(i / 20, 1 / 20);
      }
      await output.finalize();
      const blob = target.buffer;
      // WebM의 Void 요소로 길이와 트랙을 바꾸지 않고 30MB 경계를 넘긴다.
      const source = new File([blob, new Uint8Array([0xec, 0x11, 0xe0, 0, 0]), new Uint8Array(NOTE_VIDEO_MAX_SIZE)],
        "movie.webm", { type: "video/webm" });
      const steps = [];
      const result = await prepareNoteMedia(source, step => steps.push(step.percent)).catch(error => { throw error.cause ?? error; });
      const video = document.createElement("video");
      video.src = URL.createObjectURL(result);
      await video.play();
      await new Promise(resolve => setTimeout(resolve, 300));
      return { size: result.size, type: result.type, sound: video.webkitAudioDecodedByteCount > 0,
        width: video.videoWidth, duration: video.duration, first: steps[0], last: steps.at(-1) };
    });
    console.log(movie);
    assert.ok(movie.size > 0 && movie.size <= 30 * 1024 ** 2);
    assert.ok(movie.sound && movie.width === 320 && movie.duration > 0.5);
    assert.equal(movie.first, 0);
    assert.equal(movie.last, 100);

    // 쪽지 작성 화면의 서명 요청과 실제 전송 파일이 같은지 확인한다.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + "/tests/note-drop-preview.html");
    await page.getByRole("button", { name: "새 쪽지 쓰기", exact: true }).click();
    const picker = page.locator('.note-attachments input[type=file]').first();
    await picker.waitFor({ state: "attached" });
    await page.evaluate(async () => {
      const { default: api } = await import("/src/api/fileApi.js");
      window.events = [];
      new MutationObserver(() => {
        if (document.querySelector('progress[aria-label="첨부파일 크기 조정"]')) window.progressShown = true;
      }).observe(document.body, { subtree: true, childList: true });
      api.presignNoteFile = async data => {
        window.events.push(["presign", data.size, data.contentType]);
        return { s3Key: "local", uploadUrl: "local" };
      };
      api.uploadFileToS3 = async (_, file) => window.events.push(["upload", file.size, file.type]);
      api.completeNoteFile = async () => window.events.push(["complete"]);
    });
    if (process.env.NOTE_TEST_PHOTO) await picker.setInputFiles(process.env.NOTE_TEST_PHOTO);
    else await picker.evaluate(async element => {
      const canvas = document.createElement("canvas");
      canvas.width = 4261;
      canvas.height = 5687;
      const transfer = new DataTransfer();
      transfer.items.add(new File([await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg"))],
        "large.jpg", { type: "image/jpeg" }));
      element.files = transfer.files;
      element.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.waitForFunction(() => window.events.length === 3, null, { timeout: 10000 });
    assert.ok(await page.evaluate(() => window.progressShown));
    assert.deepEqual(await page.evaluate(() => window.events), [
      ["presign", photo.after, "image/jpeg"], ["upload", photo.after, "image/jpeg"], ["complete"],
    ]);
    // 하나는 성공하고 다음 발급이 제한되면 나머지는 재요청 없이 미리보기로 확인한다.
    await page.evaluate(async () => {
      const { default: api } = await import("/src/api/fileApi.js");
      window.ticketCalls = 0;
      api.presignNoteFile = async () => {
        if (++window.ticketCalls === 1) return { s3Key: "second", uploadUrl: "local" };
        throw { response: { status: 429, data: { error: { message: "최근 1시간 업로드 한도" } } } };
      };
    });
    const photoBytes = await page.evaluate(() => document.createElement("canvas").toDataURL().split(",")[1]);
    const imageFile = name => ({ name, mimeType: "image/png", buffer: Buffer.from(photoBytes, "base64") });
    const names = ["ok.png", "limit.png", "later.png"];
    await picker.setInputFiles(names.map(imageFile));
    for (const name of names) {
      await page.getByRole("button", { name, exact: true }).click();
    }
    await page.getByRole("button", { name: "3개 첨부하기" }).click();
    await page.getByText("선택한 3개 중 1개를 추가했고 2개는 제외했어요.").waitFor();
    assert.equal(await page.evaluate(() => window.ticketCalls), 2);
    assert.equal(await page.getByText("최근 1시간 업로드 한도", { exact: true }).count(), 1);
    const preview = page.getByRole("button", { name: "limit.png 사진 확대" });
    const localUrl = await preview.locator("img").getAttribute("src");
    await preview.click();
    await page.getByAltText("limit.png", { exact: true }).waitFor();
    await page.getByRole("button", { name: "later.png 사진 확대" }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.evaluate(async () => {
      const { default: api } = await import("/src/api/fileApi.js");
      api.presignNoteFile = async () => ({ s3Key: "retry-" + ++window.ticketCalls, uploadUrl: "local" });
    });
    await page.getByRole("button", { name: /미완료 첨부 다시 시도/ }).click();
    await page.getByText("최근 1시간 업로드 한도", { exact: true }).waitFor({ state: "detached" });
    assert.equal(await page.evaluate(() => window.ticketCalls), 4);
    assert.ok(localUrl.startsWith("blob:"));
    assert.equal(await page.evaluate(url => fetch(url).then(() => true, () => false), localUrl), false);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
