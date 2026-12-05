import { useEffect, useRef, useState } from "react";
import { mountScenery } from "./sceneryMotion";
import "./scenery.css";

/** 같은 벤치 좌표를 배경과 실제 저금통에 적용하고 풍경의 재생 상태를 관리한다. */
export default function JarSceneryStage({ scenery, navigation, children }) {
  const stage = useRef(null);
  const backdrop = useRef(null);
  const canvas = useRef(null);
  const leafCanvas = useRef(null);
  const [available, setAvailable] = useState(false);
  const [foreground, setForeground] = useState(false);
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const motion = useRef(null);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const animation = mountScenery({
      stage: stage.current,
      scenery,
      backdrop: backdrop.current,
      canvas: canvas.current,
      leafCanvas: leafCanvas.current,
      onAvailable(ready, hasForeground) {
        setAvailable(ready);
        setForeground(ready && hasForeground);
      },
    });
    motion.current = animation;
    const updatePreference = (event) => setPlaying(!event.matches);
    preference.addEventListener("change", updatePreference);
    return () => {
      preference.removeEventListener("change", updatePreference);
      animation.dispose();
      motion.current = null;
    };
  }, [scenery]);

  useEffect(() => {
    motion.current?.setPlaying(playing);
  }, [playing]);

  return (
    <section ref={stage} className="jar-scenery-stage" aria-label={`${scenery.label} 저금통`}
      style={{ "--scenery-desktop-x": `${scenery.desktop * 100}%`, "--scenery-phone-x": `${scenery.phone * 100}%` }}>
      <img ref={backdrop} className="jar-scenery-layer jar-scenery-image" src={scenery.image} alt="" />
      <canvas ref={canvas} className="jar-scenery-layer" hidden={!available} aria-hidden="true" />
      <canvas ref={leafCanvas} className="jar-scenery-layer" hidden={!foreground} aria-hidden="true" />
      <header className="jar-scenery-navigation">
        {navigation}
        {available && (
          <button type="button" className="jar-scenery-control jar-scenery-playback" onClick={() => setPlaying((value) => !value)}>
            {playing ? "풍경 일시정지" : "풍경 재생"}
          </button>
        )}
      </header>
      {children}
    </section>
  );
}
