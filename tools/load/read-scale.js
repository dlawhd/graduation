// 운영 조회 50→300 VU 전용. VU당 별도 계정과 검증한 묶음만 사용하고 단계별 감시기 아래 실행한다.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Counter } from 'k6/metrics';
import { operation, readThresholds, validResponse } from './read-contract.mjs';
import { validateScale, resolveScaleTimeout } from './read-scale-policy.mjs';

const baseUrl = __ENV.BASE_URL || '';
if (!__ENV.FAMILY_PATH) throw new Error('FAMILY_PATH_REQUIRED');
const family = JSON.parse(open(__ENV.FAMILY_PATH));
const groups = validateScale(family, baseUrl, __ENV.SCALE_VUS, __ENV.SCALE_APPROVAL);
const timeout = resolveScaleTimeout(__ENV.SCALE_VUS, __ENV.SCALE_APPROVAL);
// 이전 500ms 기준은 기본값으로 보존한다. 새 실행은 승인한 2000ms 또는 5000ms를 명시하고 기록한다.
const latencyThresholds = readThresholds('10s', __ENV.READ_P95_TARGET_MS);
const vus = Number(__ENV.SCALE_VUS);
const readErrors = new Rate('read_errors'), readRequests = new Counter('read_requests');
const cleanupErrors = new Rate('cleanup_errors');
// 준비 실패를 조회 오류율에 섞거나 조회 0건을 합격으로 보지 않도록 독립된 완료 표식을 남긴다.
const preparationAccounts = new Counter('preparation_accounts');
const preparationReady = new Counter('preparation_ready');
const preparationFailures = new Counter('preparation_failures');
const scenarios = {};
scenarios['ec2_read_' + vus] = { executor: 'constant-vus', vus, duration: '60s', gracefulStop: timeout };
export const options = { scenarios, setupTimeout: '20m', teardownTimeout: '15m', maxRedirects: 0,
  systemTags: ['status', 'method', 'name', 'scenario', 'expected_response'],
  thresholds: Object.assign(latencyThresholds, { cleanup_errors: ['rate==0'] }) };

function data(response) {
  if (response.status !== 200) throw new Error('PREPARATION_HTTP_FAILED');
  try { return JSON.parse(response.body).data; } catch (_) { throw new Error('PREPARATION_JSON_FAILED'); }
}

function get(path, params) {
  sleep(0.5);
  return http.get(baseUrl + path, params);
}

// 부하 준비 단계에서 요청할 값을 구성한다.
function preparationParams(params, step, accountIndex) {
  // 실제 사용자 ID, URL, 쿠키 대신 고정 단계명과 순번만 기록한다. 준비 요청 제한은 그대로다.
  return Object.assign({}, params, { tags: { phase: 'prepare', name: 'prepare',
    step, account_index: String(accountIndex) } });
}

// 시험에 사용한 인증 세션을 정리한다.
function closeSession(session) {
  const jar = new http.CookieJar();
  const params = { jar, redirects: 0, timeout, tags: { phase: 'cleanup', name: 'cleanup' } };
  try {
    Object.keys(session.cookies).forEach(name => jar.set(baseUrl, name, session.cookies[name][0], { path: '/' }));
    const csrf = data(get('/api/v1/csrf', params));
    if (!csrf || csrf.headerName !== 'X-XSRF-TOKEN' || !csrf.token) throw new Error('INVALID_CSRF');
    params.headers = { 'X-XSRF-TOKEN': csrf.token };
    sleep(0.5);
    cleanupErrors.add(data(http.post(baseUrl + '/api/v1/auth/logout', null, params)).ok !== true);
  } catch (_) { cleanupErrors.add(true); }
}

// 부하를 보내기 전 필요한 시험 상태를 준비한다.
export function setup() {
  const sessions = [];
  try {
    groups.forEach((group, groupIndex) => group.accounts.forEach(account => {
      const jar = new http.CookieJar();
      const params = { jar, redirects: 0, timeout, tags: { phase: 'prepare', name: 'prepare' } };
      const accountIndex = sessions.length;
      const csrf = data(get('/api/v1/csrf', preparationParams(params, 'CSRF', accountIndex)));
      if (!csrf || csrf.headerName !== 'X-XSRF-TOKEN' || !csrf.token) throw new Error('INVALID_CSRF');
      params.headers = { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrf.token };
      sleep(0.5);
      const login = data(http.post(baseUrl + '/api/v1/auth/login', JSON.stringify({
        loginId: account.loginId, password: account.password }), preparationParams(params, 'LOGIN', accountIndex)));
      const cookies = jar.cookiesForURL(baseUrl + '/api/v1/me');
      sessions.push({ groupIndex, userId: account.userId, cookies });
      if (login.userId !== account.userId || !cookies.accessToken || !cookies.refreshToken) throw new Error('INVALID_LOGIN');
      if (data(get('/api/v1/me', preparationParams(params, 'ME', accountIndex))).userId !== account.userId) throw new Error('INVALID_ME');
      const listed = get('/api/v1/jars?page=0&size=20', preparationParams(params, 'JAR_LIST', accountIndex));
      if (!validResponse(listed.status, listed.body, { endpoint: 'jar_list' }, group, account.userId)) {
        throw new Error('INVALID_MEMBERSHIP');
      }
      preparationAccounts.add(1);
    }));
    preparationReady.add(1);
    return sessions;
  } catch (_) {
    preparationFailures.add(1);
    sessions.forEach(closeSession);
    throw new Error('SCALE_SETUP_FAILED_CHECK_SCOPED_SESSIONS');
  }
}

export default function (sessions) {
  const session = sessions[__VU - 1];
  if (!session || sessions.length !== vus) throw new Error('DEDICATED_ACCOUNT_REQUIRED');
  const group = groups[session.groupIndex];
  const op = operation(__ITER, __VU, group);
  const response = http.get(baseUrl + op.path, {
    cookies: { accessToken: session.cookies.accessToken[0] }, redirects: 0, timeout,
    tags: { phase: 'read', endpoint: op.endpoint, name: op.endpoint },
  });
  const correct = validResponse(response.status, response.body, op, group, session.userId);
  check(response, { 'status and fixture data match': () => correct }, { endpoint: op.endpoint });
  readErrors.add(!correct); readRequests.add(1, { endpoint: op.endpoint });
  sleep(1);
}

// 조회 시험을 끝내고 세션과 남은 자원을 정리한다.
export function teardown(sessions) {
  // 강제 중단 시 실행되지 않을 수 있다. 남은 시험 세션은 묶음별 전용 범위에서만 정리한다.
  (sessions || []).forEach(closeSession);
}
