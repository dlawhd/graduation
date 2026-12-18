/** 2D 미리보기와 달리 3D는 사진과 테두리의 픽셀을 읽어야 하므로 인증 API를 사용한다. */
export function draftTextureUrls({ draftId, selectedDesignType, selectedGenerationId }) {
  const base = `/api/v1/design-drafts/${draftId}`;
  const bodyArtworkTextureUrl = `${base}/original/content?part=BODY`;
  if (selectedDesignType === "BODY_ONLY") return { bodyArtworkTextureUrl };
  const imageTextureUrl = selectedDesignType === "AI"
    ? `${base}/generations/${selectedGenerationId}/content`
    : `${base}/original/content?part=ORIGINAL`;
  return { bodyArtworkTextureUrl, imageTextureUrl };
}

const texturePaths = [
  /^\/api\/v1\/jars\/[1-9]\d*\/design\/texture\?part=(IMAGE|BODY)$/,
  /^\/api\/v1\/design-drafts\/[1-9]\d*\/original\/content\?part=(ORIGINAL|BODY)$/,
  /^\/api\/v1\/design-drafts\/[1-9]\d*\/generations\/[1-9]\d*\/content$/,
];

/** 서버가 발급한 디자인 전용 경로만 인증 API로 읽는다. 임의 URL에 로그인 정보를 보내지 않는다. */
export async function openTextureSource(imageUrl,textureUrl,{fetchBlob,createObjectURL=URL.createObjectURL,revokeObjectURL=URL.revokeObjectURL,signal}={}) {
  if(!textureUrl)return {url:imageUrl,dispose(){}};
  if (!texturePaths.some(path => path.test(textureUrl))) throw new Error("Invalid texture path");
  const blob=await fetchBlob(textureUrl,signal);
  if(signal?.aborted)throw new Error("Cancelled texture load");
  if(!(blob instanceof Blob)||blob.type!=="image/png"||blob.size===0||blob.size>16*1024*1024)throw new Error("Invalid texture image");
  const url=createObjectURL(blob);let disposed=false;
  return {url,dispose(){if(!disposed){disposed=true;revokeObjectURL(url);}}};
}
