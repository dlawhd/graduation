// UploadedMediaValidator와 같은 기준으로 업로드용 사본만 조정한다.
export const NOTE_IMAGE_MAX_SIZE = 10 * 1024 ** 2;
export const NOTE_VIDEO_MAX_SIZE = 30 * 1024 ** 2;
const MAX_PIXELS = 16_777_216;
const MAX_EDGE = 8192;

// 사진의 비율을 유지해 쪽지에 맞는 크기를 구한다.
export function fitNoteImage(width, height) {
  const scale = Math.min(1, MAX_EDGE / width, MAX_EDGE / height, Math.sqrt(MAX_PIXELS / (width * height)));
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) };
}

// 업로드할 사진을 크기와 용량 기준에 맞게 준비한다.
async function preparePhoto(file, report, current) {
  const url = URL.createObjectURL(file);
  const image = new Image();
  const canvas = document.createElement("canvas");
  try {
    image.src = url;
    await image.decode();
    const { naturalWidth: w, naturalHeight: h } = image;
    const target = fitNoteImage(w, h);
    const oversized = file.size > NOTE_IMAGE_MAX_SIZE;
    if (!oversized && w === target.width && h === target.height) return file;

    // 움직이는 이미지를 한 장으로 바꾸면 나머지 프레임이 사라진다.
    const header = new Uint8Array(await file.slice(0, 32).arrayBuffer());
    const animated = file.type === "image/gif" ||
      (file.type === "image/webp" && String.fromCharCode(...header.slice(12, 16)) === "VP8X" && (header[20] & 2));
    if (animated) throw new Error("GIF와 움직이는 WebP는 자동으로 줄일 수 없어요. 더 작은 파일을 선택해 주세요.");

    const message = oversized ? "사진이 10MB를 넘어 업로드용 사본을 압축하고 있어요."
      : "사진 해상도가 허용 범위를 넘어 가로와 세로를 같은 비율로 줄이고 있어요.";
    report({ message, percent: 15 });
    await new Promise(resolve => setTimeout(resolve, 32));
    let scale = 1;
    for (let attempt = 0; attempt < 5 && current(); attempt++) {
      canvas.width = Math.max(1, Math.floor(target.width * scale));
      canvas.height = Math.max(1, Math.floor(target.height * scale));
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      report({ message, percent: 50 + attempt * 10 });
      const blob = await new Promise(resolve => canvas.toBlob(resolve, file.type, 0.93));
      if (!blob?.size || blob.type !== file.type) break;
      if (blob.size <= NOTE_IMAGE_MAX_SIZE) {
        report({ message, percent: 100 });
        return new File([blob], file.name, { type: blob.type, lastModified: file.lastModified });
      }
      // PNG 등은 품질 설정만으로 용량을 맞출 수 없어 원본에서 다시 축소한다.
      scale *= Math.min(0.85, Math.sqrt(NOTE_IMAGE_MAX_SIZE / blob.size) * 0.94);
    }
    throw new Error("사진을 10MB 이하로 줄이지 못했어요. 더 작은 사진을 선택해 주세요.");
  } finally {
    URL.revokeObjectURL(url);
    image.src = "";
    canvas.width = canvas.height = 0;
  }
}

// 서버 전송과 임시 저장 모두 이 함수가 반환한 파일을 사용한다.
export async function prepareNoteMedia(file, report = () => {}, current = () => true) {
  if (["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
    try {
      return await preparePhoto(file, report, current);
    } catch (error) {
      if (error instanceof DOMException || error instanceof TypeError)
        throw new Error("사진을 읽지 못했어요. 다른 사진을 선택해 주세요.");
      throw error;
    }
  }
  if (!["video/mp4", "video/quicktime", "video/webm"].includes(file.type))
    throw new Error("JPG, PNG, GIF, WebP 사진이나 MP4, MOV, WebM 영상을 선택해 주세요.");
  if (file.size <= NOTE_VIDEO_MAX_SIZE) return file;
  const message = "영상이 30MB를 넘어 업로드용 사본을 압축하고 있어요.";
  report({ message, percent: 0 });
  try {
    const { compressNoteVideo } = await import("./compressNoteVideo.mjs");
    return await compressNoteVideo(file, NOTE_VIDEO_MAX_SIZE, percent => report({ message, percent }), current);
  } catch (cause) {
    throw new Error("이 영상은 브라우저에서 30MB 이하로 압축하지 못했어요. 길이를 줄이거나 더 작은 영상을 선택해 주세요.", { cause });
  }
}
