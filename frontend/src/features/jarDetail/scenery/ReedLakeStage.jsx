import { useEffect, useRef, useState } from "react";
import { reedLakeUrl } from "./jarScenery";
import { mountReedLake } from "./reedLakeMotion";
import "./reedLake.css";

/** 같은 벤치 좌표를 배경과 실제 저금통에 적용하고 풍경의 재생 상태를 관리한다. */
export default function ReedLakeStage({ navigation, children }) {
  const stage = useRef(null);
  const backdrop = useRef(null);
  const canvas = useRef(null);
  const leafCanvas = useRef(null);
  const [available, setAvailable] = useState(false);
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const motion = useRef(null);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const animation = mountReedLake({
      stage: stage.current,
      backdrop: backdrop.current,
      canvas: canvas.current,
      leafCanvas: leafCanvas.current,
      onAvailable: setAvailable,
    });
    motion.current = animation;
    const updatePreference = (event) => setPlaying(!event.matches);
    preference.addEventListener("change", updatePreference);
    return () => {
      preference.removeEventListener("change", updatePreference);
      animation.dispose();
      motion.current = null;
    };
  }, []);

  useEffect(() => {
    motion.current?.setPlaying(playing);
  }, [playing]);

  return (
    <section ref={stage} className="reed-lake-stage" aria-label="갈대 호수 저금통">
      <img ref={backdrop} className="reed-lake-layer reed-lake-image" src={reedLakeUrl} alt="" />
      <canvas ref={canvas} className="reed-lake-layer" hidden={!available} aria-hidden="true" />
      <canvas ref={leafCanvas} className="reed-lake-layer" hidden={!available} aria-hidden="true" />
      <header className="reed-lake-navigation">
        {navigation}
        {available && (
          <button type="button" className="reed-lake-control reed-lake-playback" onClick={() => setPlaying((value) => !value)}>
            {playing ? "풍경 일시정지" : "풍경 재생"}
          </button>
        )}
      </header>
      {children}
    </section>
  );
}
