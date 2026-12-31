// 실제 인증 화면을 열되 이메일은 보내지 않고 만료 시각을 로컬에서 제공한다.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const { base } = require("./test-server.cjs");

// 실제 인증 화면을 열되 이메일은 보내지 않고 만료 시각을 로컬에서 제공한다.
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 844 } });
      page.setDefaultTimeout(10000);
      const errors = [];
      let sends = 0;
      const delayedEmail = Promise.withResolvers();
      let signupSends = 0;
      let existingAccount = true;
      const submissions = [];
      const delayedCheck = Promise.withResolvers();
      page.on("pageerror", error => errors.push(error.message));
      await page.route("**/*", route => {
        const url = new URL(route.request().url());
        if (!url.pathname.startsWith("/api/")) return url.origin === base ? route.continue() : route.abort();
        if (url.pathname.endsWith("/login-id/availability")) {
          const available = url.searchParams.get("loginId") === "first_user";
          const respond = () => route.fulfill({ json: { data: { available } } });
          if (available) return delayedCheck.promise.then(respond);
          return respond();
        }
        if (url.pathname.endsWith("/csrf")) return route.fulfill({ json: { data: { token: "local" } } });
        if (url.pathname.endsWith("/auth/signup")) {
          submissions.push(route.request().postDataJSON());
          return route.fulfill({ status: 409, json: { message: "테스트 가입 충돌" } });
        }
        if (url.pathname.endsWith("/auth/email-verifications")) {
          const respond = () => route.fulfill({
            json: { data: { expiresAt: new Date(Date.now() + 300000).toISOString() } },
          });
          if (++signupSends === 1) return delayedEmail.promise.then(respond);
          return respond();
        }
        if (url.pathname.endsWith("/auth/email-verifications/confirm")) {
          return route.fulfill({ json: { data: {
            verificationToken: "fixture", existingAccount, loginMethods: ["LOCAL", "GOOGLE"],
          } } });
        }
        if (url.pathname.endsWith("/login-id-recovery/email-verifications")) {
          sends++;
          return route.fulfill({ json: { data: { expiresAt: new Date(Date.now() + 300000).toISOString() } } });
        }
        return route.fulfill({ status: 401, json: {} });
      });
      for (const [path, title] of [["signup", "새로운 추억을 시작해요"], ["find-password", "비밀번호를 다시 설정할게요"], ["find-id", "아이디를 찾아드릴게요"]]) {
        await page.goto(base + "/" + path);
        await page.getByRole("heading", { name: title }).waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      // 이전 아이디의 성공 응답이 현재 아이디의 중복 결과를 덮으면 안 된다.
      await page.goto(base + "/signup");
      const login = page.locator("#signup-login-id");
      const check = page.getByRole("button", { name: "중복 확인", exact: true });
      await login.fill("first_user");
      const first = page.waitForRequest(request => request.url().includes("first_user"));
      await check.click();
      await first;
      await login.fill("second_user");
      await check.click();
      const duplicate = page.getByText("이미 사용 중인 아이디예요.", { exact: true });
      await duplicate.waitFor();
      const finished = page.waitForResponse(response => response.url().includes("first_user"));
      delayedCheck.resolve();
      await (await finished).finished();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.ok(await duplicate.isVisible(), "이전 중복 확인 응답이 덮어씀");

      // 이전 이메일의 발송 응답이 새 주소의 인증 입력을 활성화하면 안 된다.
      const email = page.locator("#signup-email");
      const code = page.locator("#signup-verification-code");
      const send = page.getByRole("button", { name: "인증번호 받기", exact: true });
      await email.fill("before@example.com");
      const sent = page.waitForRequest("**/auth/email-verifications");
      await send.click();
      await sent;
      await email.fill("after@example.com");
      const stale = page.waitForResponse("**/auth/email-verifications");
      delayedEmail.resolve();
      await (await stale).finished();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.ok(await code.isDisabled());
      await send.click();
      await code.fill("123456");
      await page.getByRole("button", { name: "확인", exact: true }).click();
      await page.getByText("이미 가입된 이메일이에요.", { exact: true }).waitFor();
      await page.getByRole("link", { name: "아이디로 로그인" }).waitFor();
      await page.getByRole("button", { name: /Google로 로그인/ }).waitFor();
      assert.equal(await page.getByRole("button", { name: /네이버로 로그인|카카오로 로그인/ }).count(), 0);
      assert.equal(signupSends, 2);

      // 새 계정은 인증 토큰을 포함해 한 번만 제출한다. 실제 계정 생성은 하지 않는다.
      existingAccount = false;
      await page.goto(base + "/signup");
      await login.fill("first_user");
      await check.click();
      await page.getByText("사용할 수 있는 아이디예요.", { exact: true }).waitFor();
      const password = "Test!" + Date.now();
      await page.locator("#signup-password").fill(password);
      await page.locator("#signup-password-confirm").fill(password);
      await page.locator("#signup-nickname").fill("기억저금통");
      await email.fill("new@example.com");
      await send.click();
      await code.fill("123456");
      await page.getByRole("button", { name: "확인", exact: true }).click();
      await page.getByRole("button", { name: "Memory Jar 시작하기", exact: true }).click();
      await page.getByText("테스트 가입 충돌", { exact: true }).waitFor();
      assert.deepEqual(submissions, [{
        loginId: "first_user", password, nickname: "기억저금통",
        email: "new@example.com", verificationToken: "fixture",
      }]);

      await page.goto(base + "/find-id");
      await page.clock.install();
      await page.locator("#find-login-id-email").fill("test@example.com");
      await page.getByRole("button", { name: "인증번호 받기" }).click();
      await page.getByText(/05:00|04:5\d/).first().waitFor();
      await page.clock.fastForward(61000);
      await page.getByRole("button", { name: "다시 받기" }).waitFor();
      await page.clock.fastForward(240000);
      await page.getByText("00:00", { exact: true }).waitFor();
      assert.equal(sends, 1);
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})();
