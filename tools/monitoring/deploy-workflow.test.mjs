// 서버 배포 절차 동작을 확인한다.
// 실제 배포 실행 경로와 artifact/commit 연결이 workflow에서 우회되지 않는지 검사한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const deploy = fs.readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
const publish = fs.readFileSync(new URL('../../.github/workflows/publish-ghcr.yml', import.meta.url), 'utf8');
test('같은 workflow run의 artifact와 커밋 코드로만 배포한다', () => {
  assert.ok(deploy.includes('ref: ${{ github.event.workflow_run.head_sha }}'));
  assert.ok(deploy.includes('run-id: ${{ github.event.workflow_run.id }}'));
  assert.ok(deploy.includes('python3 tools/deploy/deploy-api.py'));
  assert.ok(deploy.includes('cancel-in-progress: false'));
  assert.ok(!deploy.includes('docker compose') && !deploy.includes('prune'));
});
test('생성 digest artifact와 이미지 revision 라벨을 남긴다', () => {
  assert.ok(publish.includes('id: image'));
  assert.ok(publish.includes('IMAGE_DIGEST: ${{ steps.image.outputs.digest }}'));
  assert.ok(publish.includes('org.opencontainers.image.revision=${{ github.sha }}'));
  assert.ok(publish.includes('deployment-manifest-${{ github.sha }}'));
  assert.ok(publish.includes("python3 -B -m unittest discover -s tools/deploy"));
  assert.ok(publish.includes("python3 -B -m unittest discover -s tools/load -p 'test_auth*.py'"));
});

const security = fs.readFileSync(new URL('../../.github/workflows/security.yml', import.meta.url), 'utf8');
const docker = fs.readFileSync(new URL('../../Dockerfile', import.meta.url), 'utf8');

test('main 보안 검사와 백엔드 테스트를 병렬로 수행하고 둘 다 성공해야 게시한다', () => {
  assert.doesNotMatch(security, /^  push:/m);
  assert.match(security, /^  workflow_call:/m);
  assert.match(publish, /uses: .\/.github\/workflows\/security.yml/);
  assert.match(publish, /needs: changes\s+if: needs.changes.outputs.api == 'true'/);
  assert.match(publish, /build-and-push:\s+needs: \[security, backend\]/);
  assert.match(deploy, /if: needs.published.outputs.ready == 'true'/);
  assert.match(deploy, /select\(.name == "build-and-push"\)/);
});

test('CI는 같은 실행의 JAR을 사용하고 로컬은 소스 빌드를 유지한다', () => {
  assert.ok(publish.includes('./gradlew test bootJar'));
  assert.ok(publish.includes('name: ${{ needs.backend.outputs.jar }}'));
  assert.ok(publish.includes('JAR_SOURCE=prebuilt'));
  assert.ok(docker.includes('ARG JAR_SOURCE=build'));
  assert.ok(docker.includes('FROM ${JAR_SOURCE} AS selected'));
  assert.ok(docker.includes('COPY --from=selected /app/build/libs/*.jar app.jar'));
});
