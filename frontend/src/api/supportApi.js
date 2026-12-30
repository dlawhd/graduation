// 회원과 비회원의 문의 접수, 운영자 답변과 첨부 요청을 처리한다.
import apiClient, { ensureCsrf } from "./apiClient";

/** 문의 요청은 기존 인증/CSRF 계층을 재사용하며 원본 파일이나 내부 오류 원문을 브라우저가 다시 전송하지 않는다. */
const USER_BASE = "/api/v1/support/inquiries";
const ADMIN_BASE = "/api/v1/admin/support/inquiries";
const PUBLIC_BASE = "/api/v1/public/support";
const baseFor = ({operator=false,guest=false}={}) => guest ? `${PUBLIC_BASE}/inquiries` : operator ? ADMIN_BASE : USER_BASE;
const guestOptions = guest => guest ? {_skipAuthRefresh:true} : {};
const unwrap = (response) => response.data?.data;

// 문의 작성과 운영 권한을 확인한다.
export async function getSupportPermissions(options = {}) {
  return unwrap(await apiClient.get("/api/v1/support/permissions", options));
}
// 디자인 초안에 남긴 문의를 읽는다.
export async function getDraftInquiries(draftId, options = {}) {
  return unwrap(await apiClient.get(`${USER_BASE}/for-draft/${draftId}`, options));
}
// 디자인 관련 문의를 접수한다.
export async function createSupportInquiry(request) {
  await ensureCsrf();
  return unwrap(await apiClient.post(USER_BASE, request, { timeout: 150_000 }));
}
// 문의 목록과 페이지 정보를 가져온다.
export async function getSupportInquiries({ before, page, status, filter, query, sort, operator = false, guest=false, signal } = {}) {
  return unwrap(await apiClient.get(baseFor({operator,guest}), { params: { before, page, status, filter, q: query || undefined, sort }, signal, ...guestOptions(guest) }));
}
// 지정한 문의의 세부 내용을 읽는다.
export async function getSupportInquiry(id, operator = false, options = {}) {
  const {guest=false,...config}=options;
  return unwrap(await apiClient.get(`${baseFor({operator,guest})}/${id}`, {...config,...guestOptions(guest)}));
}
// 문의와 공유한 원본을 요청한다.
export async function getSupportImage(id, operator = false) {
  return unwrap(await apiClient.get(`${operator ? ADMIN_BASE : USER_BASE}/${id}/image`));
}
// 검토 시작을 서버에 알린다.
export async function startSupportReview(id) {
  await ensureCsrf();
  return unwrap(await apiClient.post(`${ADMIN_BASE}/${id}/review`));
}
// 운영자 답변을 등록한다.
export async function replySupportInquiry(id, reply) {
  await ensureCsrf();
  return unwrap(await apiClient.post(`${ADMIN_BASE}/${id}/reply`, { reply }));
}
// 문의 처리 실패를 화면에 표시할 정보로 바꾼다.
export function supportError(error) {
  // 프록시가 거절한 요청은 JSON이 아니라 HTML일 수 있다. 연결 오류로 오해하지 않게 구분한다.
  const message = error?.response?.data?.error?.message;
  if (message) return message;
  if (error?.response?.status === 413) return "서버의 업로드 크기 제한으로 첨부를 보내지 못했어요. 문의 본문이 접수됐다면 첨부만 다시 시도해 주세요.";
  return "문의 정보를 처리하지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.";
}

// 자주 묻는 질문 목록을 요청한다.
export async function getSupportFaq(options={}) { return unwrap(await apiClient.get(`${PUBLIC_BASE}/faq`,{...options,_skipAuthRefresh:true})); }
// 로그인 없이 문의할 수 있는 세션의 상태를 읽는다.
export async function getGuestSupportSession(options={}) { return unwrap(await apiClient.get(`${PUBLIC_BASE}/session`,{...options,_skipAuthRefresh:true})); }
let guestInitialization=null;
/** 같은 브라우저의 탭에서도 첫 쿠키 발급을 순서대로 처리해 문의 조회 세션이 엇갈리지 않게 한다. */
export function ensureGuestSupportSession() {
  if (guestInitialization) return guestInitialization;
  // 문의 이용에 필요한 초기 상태를 준비한다.
  const initialize=async()=>{
    const state=await getGuestSupportSession();if(state.active) return state;
    await ensureCsrf();return unwrap(await apiClient.post(`${PUBLIC_BASE}/session`,null,{_skipAuthRefresh:true}));
  };
  const pending=(typeof navigator!=="undefined" && navigator.locks?.request
    ? navigator.locks.request("memoryjar-support-session",initialize) : initialize());
  guestInitialization=Promise.resolve(pending).finally(()=>{guestInitialization=null;});
  return guestInitialization;
}
// 일반 문의를 접수한다.
export async function createGeneralSupportInquiry(request,{guest=false}={}) {
  if(guest) await ensureGuestSupportSession();
  await ensureCsrf();
  return unwrap(await apiClient.post(guest?`${PUBLIC_BASE}/inquiries`:`${USER_BASE}/general`,request,guestOptions(guest)));
}
// 선택한 문의의 대화를 읽는다.
export async function getSupportMessages(id,{operator=false,guest=false,before,signal}={}) {
  return unwrap(await apiClient.get(`${baseFor({operator,guest})}/${id}/messages`,{params:{before},signal,...guestOptions(guest)}));
}
// 문의 상세 화면에 필요한 데이터를 조회한다.
export async function getSupportView(id,{operator=false,guest=false,signal}={}) {
  return unwrap(await apiClient.get(`${baseFor({operator,guest})}/${id}/view`,{signal,...guestOptions(guest)}));
}
// 문의 대화에 메시지를 추가한다.
export async function sendSupportMessage(id,request,{operator=false,guest=false}={}) {
  await ensureCsrf();return unwrap(await apiClient.post(`${baseFor({operator,guest})}/${id}/messages`,request,guestOptions(guest)));
}
// 문의 처리 종료를 요청한다.
export async function resolveSupportInquiry(id,resolved,{operator=false,guest=false}={}) {
  await ensureCsrf();return unwrap(await apiClient.post(`${baseFor({operator,guest})}/${id}/${resolved?"resolve":"reopen"}`,null,guestOptions(guest)));
}
// 문의의 첨부 파일 목록을 읽는다.
export async function getSupportAttachments(id,{operator=false,guest=false,signal}={}) {
  return unwrap(await apiClient.get(`${baseFor({operator,guest})}/${id}/attachments`,{signal,...guestOptions(guest)}));
}
// 문제 화면을 첨부 자료로 올린다.
export async function uploadSupportScreenshot(id,file,requestId,{operator=false,guest=false}={}) {
  await ensureCsrf();const data=new FormData();data.append("image",file,file.name||"screenshot.png");
  data.append("requestId",requestId);data.append("shareScreenshot","true");
  return unwrap(await apiClient.post(`${baseFor({operator,guest})}/${id}/attachments`,data,{timeout:150000,...guestOptions(guest)}));
}
// 권한이 필요한 문의 첨부 이미지를 요청한다.
export async function getSupportAttachmentImage(id,attachmentId,{operator=false,guest=false}={}) {
  return unwrap(await apiClient.get(`${baseFor({operator,guest})}/${id}/attachments/${attachmentId}/image`,guestOptions(guest)));
}
