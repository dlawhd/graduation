// 업로드 제한을 넘는 쪽지 영상을 브라우저에서 압축한다.
import {
  MP4, QTFF, WEBM, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat,
  Output, WebMOutputFormat, canEncodeAudio, canEncodeVideo,
} from "mediabunny";

// 긴 영상은 해상도도 함께 줄인다. 오디오와 컨테이너가 차지할 공간은 남겨 둔다.
export async function compressNoteVideo(file, limit, report, current) {
  const input = new Input({ formats: [MP4, QTFF, WEBM], source: new BlobSource(file) });
  try {
    const [video, audio, duration] = await Promise.all([
      input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack(), input.computeDuration(),
    ]);
    if (!video || !Number.isFinite(duration) || duration <= 0) throw new Error("Invalid video");
    const [w, h] = await Promise.all([video.getDisplayWidth(), video.getDisplayHeight()]);
    const audioRate = audio ? 96000 : 0;
    let bitrate = Math.min(5_000_000, Math.floor(limit * 8 * 0.92 / duration) - audioRate);
    let last = 0;
    for (let attempt = 0; attempt < 2 && current() && bitrate >= 120_000; attempt++) {
      const scale = Math.min(1, 1920 / Math.max(w, h), Math.sqrt(bitrate / (2.5 * w * h)));
      const size = {
        width: Math.max(2, Math.floor(w * scale / 2) * 2),
        height: Math.max(2, Math.floor(h * scale / 2) * 2),
      };
      const mp4 = await canEncodeVideo("avc", { ...size, bitrate }) && (!audio || await canEncodeAudio("aac"));
      const codec = mp4 ? "avc" : await canEncodeVideo("vp9", { ...size, bitrate }) ? "vp9" : "vp8";
      const target = new BufferTarget();
      const output = new Output({ format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target });
      const conversion = await Conversion.init({
        input, output, tracks: "primary", showWarnings: false,
        video: { ...size, fit: "contain", codec, bitrate, forceTranscode: true, allowTransformationMetadata: false },
        audio: audio ? { codec: mp4 ? "aac" : "opus", bitrate: audioRate, forceTranscode: true } : { discard: true },
      });
      // 지원하지 않는 오디오를 빼고 무음 영상으로 저장하는 일을 막는다.
      if (!conversion.isValid || conversion.discardedTracks.some(({ track }) => track === video || track === audio))
        throw new Error("Unsupported track");
      if (!current()) break;
      conversion.onProgress = progress => {
        if (!current()) {
          void conversion.cancel().catch(() => {});
          return;
        }
        const percent = Math.min(99, Math.floor(progress * 100));
        if (percent !== last) {
          last = percent;
          report(percent);
        }
      };
      await conversion.execute();
      const bytes = target.buffer;
      if (bytes?.byteLength && bytes.byteLength <= limit) {
        const ext = mp4 ? "mp4" : "webm";
        report(100);
        return new File([bytes], file.name.replace(/\.[^.]*$/, "") + "." + ext, {
          type: "video/" + ext, lastModified: file.lastModified,
        });
      }
      // 인코더의 실제 출력이 목표를 초과하면 비트레이트를 낮춰 한 번 더 시도한다.
      bitrate = Math.floor(bitrate * 0.7);
    }
    throw new Error("Compression limit");
  } finally {
    input.dispose();
  }
}
