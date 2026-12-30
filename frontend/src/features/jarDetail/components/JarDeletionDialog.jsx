// 삭제 전 함께한 기간과 참여자, 열람할 수 있는 사진을 보여 주고 의사를 확인한다.
import { useEffect, useRef, useState } from "react";
import { getJarDeletionPreview } from "../../../api/jarDeletionApi";
import { PrivateImage, PrivateVideo } from "../../../components/PrivateMedia";
import "./jarDeletion.css";

const letter = "/images/memory-draw-letter.webp";

// 사진과 독립된 장식으로, 저금통마다 다른 사진을 써도 같은 앨범 구도를 유지한다.
function PressedFlower() {
  return <svg className="keepsake-flower" viewBox="0 0 60 100" fill="none">
    <path d="M28 22Q40 62 23 98" stroke="#957043" strokeWidth="2" />
    <path d="M32 66Q6 56 5 37Q28 42 32 66M32 53Q41 30 56 33Q50 48 32 53" fill="#879064"/>
    {[0,72,144,216,288].map(angle =>
      <ellipse key={angle} transform={`rotate(${angle} 28 23)`} cx="28" cy="13" rx="8.5" ry="12" fill="#f4bc9c" stroke="#d59e78" opacity=".94" />)}
    <circle cx="28" cy="23" r="5" fill="#c38834" />
    <path d="M12 73L50 68" stroke="#f1d1a9" opacity=".86" strokeWidth="12"/>
  </svg>;
}

// 삭제 전에 돌아볼 사진을 액자에 표시한다.
function Print({ file }) {
  const [failed, setFailed] = useState(false);
  if (!file || failed) return <img className="keepsake-letter" src={letter} alt="" />;
  return file.video
    ? <PrivateVideo src={file.url + "#t=0.1"} muted playsInline preload="metadata" onError={() => setFailed(true)} />
    : <PrivateImage src={file.url} alt="" onError={() => setFailed(true)} />;
}

// 저금통 개봉 여부와 쪽지 수에 맞게 안내 문구를 고른다.
function message(data) {
  if (!data) return "이 저금통을 정말 삭제할까요?";
  if (!data.noteCount) return "아직 저금통이 비어 있지만..\n앞으로 채워질 소중한 순간들을 위해\n조금 더 간직해 보는 건 어떨까요?";
  if (!data.opened) return "아직 만나지 못한 추억들이\n당신을 기다리고 있어요.\n조금만 더 기다려 보는 건 어떨까요?";
  return "지금은 평범한 쪽지 하나도\n언젠가는 다시 보고 싶은 추억이\n될지 몰라요.";
}

// 화면 낭독기는 최종 값만 읽고, 숫자가 바뀌는 동안 사진은 다시 렌더링하지 않는다.
function Stats({ data, start }) {
  const [progress, setProgress] = useState(1);
  // 브라우저가 다음 화면을 그릴 시점에 맞춰 표시를 갱신한다.
  useEffect(() => {
    if (!data || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame;
    // 경과 시간에 맞춰 통계 숫자의 표시 비율을 높인다.
    function tick() {
      const t = Math.min(1, Math.max(0, (performance.now() - start.current - 800) / 400));
      setProgress(1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    tick();
    return () => cancelAnimationFrame(frame);
  }, [data, start]);
  if (!data) return null;
  return <dl>{[["함께한 시간", data.days, "일"], ["함께한 사람", data.memberCount, "명"],
    ["모아둔 추억", data.noteCount, "개"]].map(([label, value, unit]) =>
      <div key={label}><dt>{label}</dt><dd>
        <span aria-hidden="true">{Math.round(value * progress).toLocaleString("ko-KR")}{unit}</span>
        <span className="sr-only">{value}{unit}</span>
      </dd></div>)}</dl>;
}

/** 기본 dialog로 초점 이동과 Escape를 처리하고 조회 실패 시에도 두 선택을 유지한다. */
export default function JarDeletionDialog({ jarId, onCancel, onConfirm }) {
  const dialog = useRef(null);
  const start = useRef(0);
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  // 조회 대상이 바뀌거나 화면을 닫으면 이전 요청을 취소한다.
  useEffect(() => {
    const element = dialog.current;
    start.current = performance.now();
    element.showModal();
    const controller = new AbortController();
    const { signal } = controller;
    // 개발 모드에서 바로 정리되는 첫 effect의 중복 요청을 피한다.
    queueMicrotask(async () => {
      if (signal.aborted) return;
      try {
        const preview = await getJarDeletionPreview(jarId, signal);
        if (!signal.aborted) setData(preview);
      } catch {
        if (!signal.aborted) setFailed(true);
      }
    });
    return () => { controller.abort(); element.close(); };
  }, [jarId]);

  const photos = data?.media ?? [];
  return <dialog ref={dialog} className="jar-keepsake" aria-labelledby="keepsake-title"
    aria-describedby="keepsake-warning" onCancel={onCancel}
    onClick={event => { if (event.target === dialog.current) onCancel(); }}>
    <section>
      <button type="button" className="keepsake-close" aria-label="닫기" onClick={onCancel}>×</button>
      <div className="keepsake-prints" aria-hidden="true">
        {photos.length ? <><figure><Print file={photos[0]} /></figure><figure><Print file={photos[1]} /></figure><PressedFlower /></>
          : <img src={letter} alt="" />}
      </div>
      <h2 id="keepsake-title">우리의 시간을 조금 더 간직할까요?</h2>
      <div className="keepsake-stats">
        {data ? <Stats data={data} start={start} /> :
          <p role="status">{failed ? "저금통 기록을 불러오지 못했어요." : "함께한 기록을 불러오고 있어요."}</p>}
      </div>
      <p className="keepsake-message">{message(data)}</p>
      <p id="keepsake-warning">삭제하면 모두의 추억이 사라지며<br />복구할 수 없어요.</p>
      <footer>
        <button type="button" onClick={onCancel}>조금 더 간직하기</button>
        <button type="button" onClick={onConfirm}>저금통 삭제</button>
      </footer>
    </section>
  </dialog>;
}
