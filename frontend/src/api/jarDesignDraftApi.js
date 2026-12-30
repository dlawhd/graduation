// 저금통으로 확정하기 전 디자인 편집 단계에서 서버와 주고받는 요청을 모은다.
import apiClient, { ensureCsrf } from "./apiClient";
import { prepareSourceUpload } from "../features/jarDesign/sourceUpload.mjs";

/**
 * Jar 생성 전 디자인 Draft API만 담당한다.
 * 화면 컴포넌트가 URL·FormData·응답 봉투 구조를 직접 알지 않도록 한 곳에 모은다.
 */
const DRAFT_BASE_URL = "/api/v1/design-drafts";

// 응답에서 실제 초안 데이터를 꺼낸다.
function unwrap(response) {
  return response.data?.data;
}

/** Canvas PNG 또는 사용자가 선택한 PNG/JPEG/WebP 원본으로 새 Draft를 만든다. */
export async function createJarDesignDraft(imageFile, bodyStyle, customBody, wholeDrawing = false) {
  if (!(imageFile instanceof Blob)) {
    throw new Error("디자인 원본 이미지를 먼저 준비해 주세요.");
  }

  const uploadFile = await prepareSourceUpload(imageFile);
  const formData = new FormData();
  formData.append(
    "image",
    uploadFile,
    uploadFile.name || "jar-design-original.png"
  );
  if (wholeDrawing) formData.append("wholeDrawing", "true");
  appendDraftBody(formData, bodyStyle, customBody);

  await ensureCsrf();
  const response = await apiClient.post(DRAFT_BASE_URL, formData, { timeout: 90_000 });
  return unwrap(response);
}

/** 사진 대신 선택한 본체와 직접 꾸민 테두리만 서버 초안으로 저장한다. */
export async function createBodyOnlyDesignDraft(bodyStyle, customBody) {
  const formData = new FormData();
  formData.append("bodyOnly", "true");
  appendDraftBody(formData, bodyStyle, customBody);
  await ensureCsrf();
  return unwrap(await apiClient.post(DRAFT_BASE_URL, formData, { timeout: 90_000 }));
}

// 초안의 파일과 설정을 전송할 폼에 추가한다.
function appendDraftBody(formData, bodyStyle, customBody) {
  // 본체는 이미지에 합성하지 않는다. 원본은 AI 입력으로 유지하고 서버에는 선택 코드만 함께 저장한다.
  if (bodyStyle) formData.append("bodyStyle", bodyStyle);
  if (bodyStyle === "CUSTOM" && customBody) {
    // 임시 URL/PNG 문자열은 JSON이나 DB에 넣지 않는다. 테두리는 검증 가능한 별도 multipart 파일이다.
    const {points,color,photoContours,fill}=customBody;
    formData.append("customBody",new Blob([JSON.stringify({points,color,...(photoContours ? {photoContours} : {}), ...(fill ? {fill} : {})})],{type:"application/json"}));
    if(customBody.artworkUrl) {
      if(!/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(customBody.artworkUrl)||customBody.artworkUrl.length>1400000)
        throw new Error("테두리 그림을 다시 준비해 주세요.");
      const bytes=Uint8Array.from(atob(customBody.artworkUrl.split(",")[1]),n=>n.charCodeAt(0));
      if(bytes.length>1024*1024) throw new Error("테두리 그림은 1MB 이하로 만들어 주세요.");
      formData.append("bodyArtwork",new Blob([bytes],{type:"image/png"}),"jar-body-artwork.png");
    }
  }

}

/** 현재 로그인한 계정의 유효한 서버 초안 목록을 조회한다. */
export async function listJarDesignDrafts(page = 0) {
  return unwrap(await apiClient.get(DRAFT_BASE_URL, { params: { page } }));
}

/** 비공개 S3 Key 없이 Draft의 선택·후보 상태만 조회한다. */
export async function getJarDesignDraft(draftId) {
  const response = await apiClient.get(`${DRAFT_BASE_URL}/${draftId}`);
  return unwrap(response);
}

/** 서버 Catalog에 등록된 스타일로 AI 후보 생성을 요청한다. */
export async function createJarDesignGeneration(draftId, style, seed) {
  await ensureCsrf();
  const response = await apiClient.post(`${DRAFT_BASE_URL}/${draftId}/generations`, {
    style,
    ...(seed === undefined || seed === null ? {} : { seed }),
  });
  return unwrap(response);
}

/** 성공 후보를 표시할 때만 서버가 OWNER 전용 Presigned GET URL을 발급한다. */
export async function getJarDesignGenerationPreview(draftId, generationId) {
  const response = await apiClient.get(
    `${DRAFT_BASE_URL}/${draftId}/generations/${generationId}/preview`
  );
  return unwrap(response);
}

/** 정규화한 ORIGINAL을 표시할 때만 서버가 OWNER 전용 Presigned GET URL을 발급한다. */
export async function getJarDesignOriginalPreview(draftId) {
  const response = await apiClient.get(`${DRAFT_BASE_URL}/${draftId}/original/preview`);
  return unwrap(response);
}

/** 이전 단계에서 편집에 사용할 원본 또는 틀 PNG를 로그인 API로 내려받는다. */
export async function getJarDesignEditableImage(draftId, part = "ORIGINAL") {
  const response = await apiClient.get(`${DRAFT_BASE_URL}/${draftId}/original/content`, {
    params: { part },
    responseType: "blob",
  });
  return response.data;
}

/** ORIGINAL·AI·DEFAULT 중 Draft의 최종 디자인 선택을 저장한다. */
export async function selectJarDesign(draftId, designType, generationId) {
  await ensureCsrf();
  await apiClient.patch(`${DRAFT_BASE_URL}/${draftId}/selection`, {
    designType,
    ...(generationId === undefined || generationId === null
      ? {}
      : { generationId }),
  });
}

/** 커스텀 이미지 위 동전 투입구 Slot의 정규화된 위치와 크기를 저장한다. */
export async function updateJarDesignSlot(draftId, { centerX, centerY, sizeRatio, slotStyle = "CAPSULE", expectedDesignType, expectedGenerationId }) {
  await ensureCsrf();
  await apiClient.patch(`${DRAFT_BASE_URL}/${draftId}/slot`, {
    centerX,
    centerY,
    sizeRatio,
    slotStyle,
    expectedDesignType,
    expectedGenerationId,
  });
}

/** 선택 이미지의 배경을 지울 닫힌 외곽선만 저장한다. 최종 PNG 변환은 서버 Finalize 단계에서 수행한다. */
export async function updateJarDesignCutout(draftId, { regions, points, expectedDesignType, expectedGenerationId }) {
  await ensureCsrf();
  await apiClient.patch(`${DRAFT_BASE_URL}/${draftId}/cutout`, {
    ...(regions === undefined ? { points: points || [] } : { regions }),
    expectedDesignType,
    expectedGenerationId,
  });
}

/** 원본을 다시 업로드하지 않고 본체와 사진 표시 영역을 저장한다. 오래된 화면의 변경은 서버가 거절한다. */
export async function updateJarDesignComposition(draftId, composition) {
  await ensureCsrf();
  await apiClient.patch(`${DRAFT_BASE_URL}/${draftId}/composition`, composition);
}

/** Draft의 선택을 실제 Jar로 확정하고 생성된 Jar 식별자를 반환한다. */
export async function finalizeJarDesignDraft(draftId, jarPayload) {
  await ensureCsrf();
  const response = await apiClient.post(`${DRAFT_BASE_URL}/${draftId}/finalize`, jarPayload);
  return unwrap(response);
}

/** 서버의 기능별 error.code를 우선 사용해 화면이 안정적으로 분기할 수 있게 한다. */
export function getJarDesignDraftError(error) {
  const apiError = error?.response?.data?.error;
  if (!apiError && error?.response?.status === 413) return { code: "DRAFT_UPLOAD_TOO_LARGE", message: "서버의 업로드 용량 제한에 걸렸어요. 더 작은 사진을 선택해 주세요." };
  if (!apiError && ["ERR_NETWORK", "ECONNABORTED", "ETIMEDOUT"].includes(error?.code)) return {
    code: "DRAFT_NETWORK_UNAVAILABLE", message: "서버와 연결하지 못했어요. 선택한 사진은 남아 있어요. Wi-Fi나 모바일 데이터 연결을 확인한 뒤 다시 시도해 주세요.",
  };
  return {
    code: apiError?.code || "DRAFT_REQUEST_FAILED",
    message: apiError?.message || error?.message || "디자인 요청을 처리하지 못했어요.",
  };
}

/** 소유자의 미완성 초안만 종료한다. 재시도에도 같은 결과를 반환한다. */
export async function deleteJarDesignDraft(draftId) {
  await ensureCsrf();
  await apiClient.delete(`${DRAFT_BASE_URL}/${draftId}`);
}
