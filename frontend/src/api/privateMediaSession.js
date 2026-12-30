// 사진과 영상의 직접 요청에서 인증 만료에 대응한다.
import apiClient from "./apiClient";
import { createMediaSessionCheck, isPrivateMediaSource } from "./privateMedia.mjs";

// img/video의 직접 요청은 Axios를 거치지 않는다. 오류 때 기존 갱신·로그아웃 정책으로 세션을 한 번 확인한다.
export const recheckMediaSession = createMediaSessionCheck(() => apiClient.get("/api/v1/me", { timeout: 10000 }));
// 접근 권한이 필요한 이미지 또는 영상인지 판별한다.
export function isProtectedMediaSource(source) {
  return isPrivateMediaSource(source, apiClient.defaults.baseURL, window.location.origin);
}
