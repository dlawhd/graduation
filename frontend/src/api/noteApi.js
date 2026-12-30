// 쪽지와 댓글, 반응을 조회하거나 변경하는 요청을 모은다.
import { resolvePrivateMedia } from "./privateMedia.mjs";
// src/api/noteApi.js

import apiClient, { fetchCsrf } from "./apiClient";

/*
  이 파일은 "쪽지(note) 관련 API 요청"만 모아두는 곳이야.

  쉽게 생각하면:
  - 화면 컴포넌트는 "버튼 누르기, 글 보여주기"
  - 이 파일은 "서버한테 부탁하기"
  역할을 나눠서 정리하는 거야.
*/

/**
 * 서버 응답이 { data: ... } 형태라서
 * 진짜 우리가 쓰는 값만 꺼내주는 작은 도우미 함수
 */
function extractData(response) {
  return resolvePrivateMedia(response?.data?.data, apiClient.defaults.baseURL, window.location.origin);
}

/**
 * 값이 비어있는 쿼리 파라미터는 제거해주는 함수
 *
 * 예를 들어
 * { q: "", page: 0, tag: null }
 * 이 들어오면
 * { page: 0 } 만 남겨줘.
 *
 * 이유:
 * 불필요한 빈값을 서버에 보내지 않으려고!
 */
function cleanParams(params = {}) {
  const result = {};

  Object.entries(params).forEach(([key, value]) => {
    const isEmptyString = typeof value === "string" && value.trim() === "";
    const isNullOrUndefined = value === null || value === undefined;

    if (!isEmptyString && !isNullOrUndefined) {
      result[key] = value;
    }
  });

  return result;
}

/** 작은 댓글 페이지와 선택적인 알림 대상 경로만 읽어 깊은 답글도 전체 본문 조회 없이 보여준다. */
export async function getCommentPage(jarId, noteId, params = {}) {
  return extractData(await apiClient.get(`/api/v1/jars/${jarId}/notes/${noteId}/comments/page`, {
    params: cleanParams(params),
  }));
}

/**
 * 쪽지 목록 조회
 *
 * 사용 예시:
 * getNotes(jarId)
 * getNotes(jarId, { page: 0, size: 10 })
 * getNotes(jarId, { tag: "여행", from: "2026-03-01", to: "2026-03-31" })
 */
export async function getNotes(jarId, params = {}) {
  const response = await apiClient.get(`/api/v1/jars/${jarId}/notes`, {
    params: cleanParams(params),
  });

  return extractData(response);
}

/**
 * 쪽지 상세 조회
 *
 * 특정 note 하나를 눌렀을 때
 * 그 note의 자세한 내용을 가져오는 함수
 */
export async function getNoteDetail(jarId, noteId) {
  const response = await apiClient.get(
    `/api/v1/jars/${jarId}/notes/${noteId}`
  );

  return extractData(response);
}

/**
 * 쪽지 작성
 *
 * POST 요청은 CSRF 토큰이 필요하니까
 * 먼저 fetchCsrf()를 한 번 호출해줘.
 */
export async function createNote(jarId, payload) {
  await fetchCsrf();

  const response = await apiClient.post(
    `/api/v1/jars/${jarId}/notes`,
    payload
  );

  return extractData(response);
}

/**
 * 리액션 등록 / 변경 / 같은 값이면 취소
 *
 * 백엔드가 알아서 처리해줘:
 * - 아직 없으면 새로 저장
 * - 같은 이모지를 다시 누르면 취소
 * - 다른 이모지를 누르면 변경
 *
 * payload 예시:
 * { emoji: "LOVE" }
 */
export async function reactToNote(jarId, noteId, emoji) {
  await fetchCsrf();

  const response = await apiClient.post(
    `/api/v1/jars/${jarId}/notes/${noteId}/reactions`,
    { emoji }
  );

  return extractData(response);
}

/**
 * 내가 누른 리액션 삭제
 *
 * 지금 구조에서는
 * "한 사람이 한 쪽지에 리액션 1개"
 * 규칙이라 body 없이도 삭제할 수 있어.
 */
export async function deleteNoteReaction(jarId, noteId) {
  await fetchCsrf();

  const response = await apiClient.delete(
    `/api/v1/jars/${jarId}/notes/${noteId}/reactions`
  );

  return extractData(response);
}

/**
 * 쪽지 1개의 리액션 요약 조회
 *
 * 응답 안에는 보통 이런 정보가 들어 있어:
 * - myReaction: 내가 누른 리액션
 * - counts: 각 리액션 개수
 */
export async function getNoteReactionSummary(jarId, noteId) {
  const response = await apiClient.get(
    `/api/v1/jars/${jarId}/notes/${noteId}/reactions`
  );

  return extractData(response);
}

/**
 * 한 곳에서 가져다 쓰기 쉽게 묶어서 export
 */
const noteApi = {
  getCommentPage,
  getNotes,
  getNoteDetail,
  createNote,
  reactToNote,
  deleteNoteReaction,
  getNoteReactionSummary,
};

export default noteApi;

/** 목록 전체를 받지 않고 열린 저금통의 개봉 연출에 쓸 개수만 읽는다. */
export async function getOpenedNoteCount(jarId, signal) {
  const result = await apiClient.get(`/api/v1/jars/${jarId}/notes/count`, { signal });
  return result.data?.data;
}
