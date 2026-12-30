// 삭제 확인창에서 사용할 저금통 통계와 미리보기 정보를 불러온다.
import apiClient from "./apiClient";
import { resolvePrivateMedia } from "./privateMedia.mjs";

// 삭제창을 연 시점에만 통계와 보호된 첨부 경로를 요청한다.
export async function getJarDeletionPreview(jarId, signal) {
  const response = await apiClient.get(`/api/v1/jars/${jarId}/deletion-preview`, { signal });
  const data = response.data?.data;
  if (!data || ![data.days, data.memberCount, data.noteCount].every(Number.isSafeInteger)) {
    throw new Error("저금통 기록을 확인할 수 없어요.");
  }
  const media = data.opened === true && Array.isArray(data.media) ? data.media.slice(0, 2)
    .filter(file => Number.isSafeInteger(file?.attachmentId))
    .map(file => ({ video: file.video, url: `/api/v1/files/attachments/${file.attachmentId}/content` })) : [];
  return resolvePrivateMedia({ ...data, media }, apiClient.defaults.baseURL, window.location.origin);
}
