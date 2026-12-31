// 풍경 안에서 저금통을 조작하고 효과를 켜거나 끄는 입력을 처리한다.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { deviceStorage } from "../../../browserStorage.mjs";
import kickFootImage from "./kick-foot.webp";
import { playKickTerrain } from "./jarKickEffects";
import { createJarKickPath } from "./jarKickMotion.mjs";
import { KICK_TERRAIN } from "./jarKickTerrain.mjs";
import { getSceneryProjection } from "./sceneryMotion";

const AURORA_KEY = "memoryJar.auroraJarLight";

/** 풍경 위 저금통의 조작 메뉴와 화면 안에서만 재생되는 발차기 연출을 관리한다. */
export default function JarSceneryInteraction({ scenery, renderJar, frontViewRequest }) {
  const shell = useRef(null);
  const body = useRef(null);
  const foot = useRef(null);
  const effects = useRef(null);
  const menu = useRef(null);
  const trigger = useRef(null);
  const pending = useRef(null);
  const panelId = useId();
  const aurora = scenery.id === "AURORA_SNOWFIELD";
  const [tint, setTint] = useState(() => deviceStorage.getItem(AURORA_KEY) !== "off");
  // 저금통에 배경색 효과를 입힐지 전환한다.
  function toggleTint() {
    deviceStorage.setItem(AURORA_KEY, tint ? "off" : "on");
    setTint(!tint);
  }

  const [menuOpen, setMenuOpen] = useState(false);
  const [controlsTarget, setControlsTarget] = useState(null);
  const [uprightRequest, setUprightRequest] = useState(null);
  const [moving, setMoving] = useState(false);
  const [status, setStatus] = useState("");

  // resize 이벤트에 맞춰 화면 상태를 갱신한다.
  useEffect(() => {
    // 진행 중인 효과를 중지한다.
    function stop() {
      pending.current?.abort();
    }
    window.addEventListener("resize", stop);
    return () => {
      window.removeEventListener("resize", stop);
      stop();
    };
  }, [frontViewRequest]);

  // 표시 영역의 크기가 바뀌면 화면 배치를 다시 맞춘다.
  useLayoutEffect(() => {
    const jar = shell.current;
    const stage = jar.closest(".jar-scenery-stage");
    const image = stage.querySelector(".jar-scenery-image");
    const element = menu.current;
    let frame;

    // 풍경 위의 표시 위치를 맞춘다.
    function place() {
      const gap = 8;
      const scene = stage.getBoundingClientRect();
      const body = jar.getBoundingClientRect();
      delete element.dataset.placement;
      const width = element.offsetWidth;
      const panel = element.querySelector(".jar-scenery-function-panel");
      const menuHeight = element.offsetHeight + panel.offsetHeight + 6;
      const right = scene.right - body.right;
      const left = body.left - scene.left;
      let x = body.width + gap;
      let y = Math.max(gap, Math.min(body.top - scene.top + 12, scene.height - menuHeight - gap)) - (body.top - scene.top);

      if (right < width + 2*gap && left >= width + 2*gap) {
        x = -width - gap;
      } else if (right < width + 2*gap) {
        const below = scene.bottom - body.bottom >= body.top - scene.top;
        element.dataset.placement = below ? "below" : "above";
        const centered = body.left + (body.width - element.offsetWidth) / 2;
        x = Math.max(scene.left + gap, Math.min(centered, scene.right - element.offsetWidth - gap)) - body.left;
        y = below ? body.height + gap : -element.offsetHeight - panel.offsetHeight - 2*gap;
      }
      element.style.setProperty("--jar-functions-x", x + "px");
      element.style.setProperty("--jar-functions-y", y + "px");
    }

    // 다음 화면 갱신을 예약한다.
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(stage);
    observer.observe(jar);
    observer.observe(element.querySelector(".jar-scenery-function-panel"));
    image?.addEventListener("load", schedule);
    place();
    return () => {
      observer.disconnect();
      image?.removeEventListener("load", schedule);
      cancelAnimationFrame(frame);
    };
  }, [controlsTarget]);

  // 창이 열린 동안 키보드 초점을 관리한다.
  useEffect(() => {
    const menuElement = menu.current;
    // 뷰어에서 옮긴 버튼도 실제 메뉴 안에 있으므로 DOM에서 키보드와 포커스를 받는다.
    function closeOnEscape(event) {
      if (event.key !== "Escape" || trigger.current.getAttribute("aria-expanded") !== "true") return;
      event.stopPropagation();
      setMenuOpen(false);
      trigger.current.focus({ preventScroll: true });
    }
    // 초점이 메뉴를 벗어나면 메뉴를 닫는다.
    function closeOnBlur(event) {
      if (!menuElement.contains(event.relatedTarget)) setMenuOpen(false);
    }
    menuElement.addEventListener("keydown", closeOnEscape);
    menuElement.addEventListener("focusout", closeOnBlur);
    return () => {
      menuElement.removeEventListener("keydown", closeOnEscape);
      menuElement.removeEventListener("focusout", closeOnBlur);
    };
  }, []);

  // 저금통의 튀어 오르는 동작을 시작한다.
  async function kick() {
    if (pending.current) return;
    setMenuOpen(false);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStatus("동작 줄이기 설정에 따라 발로 차기 연출을 생략했어요.");
      trigger.current.focus({ preventScroll: true });
      return;
    }
    const stageElement = shell.current.closest(".jar-scenery-stage");
    const stage = stageElement.getBoundingClientRect();
    const projection = () => getSceneryProjection(stageElement);
    const frame = projection()?.frame;
    const terrain = KICK_TERRAIN[scenery.id];
    const jar = body.current.getBoundingClientRect();
    const direction = jar.left + jar.width / 2 < stage.left + stage.width * .58 ? 1 : -1;
    const route = createJarKickPath(stage, jar, direction, Math.random, frame && terrain ? { frame, terrain } : undefined);
    const attempt = new AbortController();
    const element = body.current;
    const bareFoot = foot.current;
    const contactX = -direction * jar.width * .26;
    const footX = contactX - (direction === 1 ? bareFoot.offsetWidth * .92 : bareFoot.offsetWidth * .08);
    // 현재 움직임에 맞는 발 위치를 계산한다.
    const footFrame = (distance, tilt, opacity) => ({
      translate: `${footX - direction * distance}px -50%`,
      rotate: `${direction * tilt}deg`,
      opacity,
    });
    const animations = [];
    pending.current = attempt;
    setMoving(true);
    setStatus("저금통을 찼어요. 잠시 뒤 제자리로 돌아와요.");
    bareFoot.style.setProperty("--kick-direction", direction);
    bareFoot.dataset.visible = "true";
    // 선택한 효과를 재생한다.
    const play = (target, frames, timing) => {
      const animation = target.animate(frames, timing);
      animations.push(animation);
      return animation;
    };
    const cancel = () => animations.forEach(animation => animation.cancel());
    attempt.signal.addEventListener("abort", cancel, { once: true });

    let terrainPlayback;
    try {
      const contact = footFrame(0, 4, 1);
      await play(bareFoot, [
        footFrame(70, -34, 0),
        { ...footFrame(38, -16, 1), offset: .52 },
        contact,
      ], { duration: 310, easing: "ease-in", fill: "forwards" }).finished;
      play(bareFoot, [contact, footFrame(55, -30, 0)], { duration: 240, fill: "forwards" });
      const roll = play(element, route.keyframes, { duration: route.rollMs, fill: "forwards" });
      if (frame && terrain) terrainPlayback = playKickTerrain({
        canvas: effects.current, stage, element, jarWidth: jar.width, route, scenery, terrain, frame, projection, roll,
      });
      await roll.finished;
      // 잠깐 멈춰서 방향을 잡은 뒤, 회전을 풀고 걸어서 되돌아온다.
      await play(element, [route.keyframes.at(-1), route.keyframes.at(-1)], { duration: 330, fill: "forwards" }).finished;
      setUprightRequest({ duration: route.walkMs * .11 });
      element.dataset.walking = "true";
      element.style.setProperty("--kick-stand-ms", (route.walkMs * .11) + "ms");
      element.style.setProperty("--kick-step-ms", (route.walkMs * .89 / ((route.walk.length - 2) / 2)) + "ms");
      const walk = play(element, route.walk, { duration: route.walkMs, fill: "forwards" });
      terrainPlayback?.walk(walk);
      await walk.finished;
      delete element.dataset.walking;
      // 마지막 발자국의 지형 효과가 보일 시간을 확보한다.
      await play(element, [route.walk.at(-1), route.walk.at(-1)], { duration: 430, fill: "forwards" }).finished;
      setStatus("저금통이 제자리로 돌아왔어요.");
    } catch (error) {
      if (error.name !== "AbortError") setStatus("발로 차기 연출을 끝내고 저금통을 제자리로 돌려놓았어요.");
    } finally {
      terrainPlayback?.stop();
      cancel();
      delete element.dataset.walking;
      element.style.removeProperty("--kick-step-ms");
      element.style.removeProperty("--kick-stand-ms");
      delete bareFoot.dataset.visible;
      pending.current = null;
      if (shell.current) {
        setUprightRequest(null);
        setMoving(false);
        if (attempt.signal.aborted) setStatus("");
        const focusWasLost = document.activeElement === document.body;
        if (focusWasLost) requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
      }
    }
  }

  return (
    <>
      <div className="jar-scenery-jar" ref={shell} data-kicking={moving}>
        <div className="jar-scenery-moving-body" data-aurora-tint={aurora && tint || undefined} ref={body} inert={moving}>
          {renderJar(controlsTarget, uprightRequest)}
          <span className="jar-scenery-walking-feet" aria-hidden="true" />
        </div>
        <img className="jar-scenery-kick-foot" ref={foot} src={kickFootImage} alt="" aria-hidden="true" draggable={false} />
        <div className="jar-scenery-functions" ref={menu} data-moving={moving} inert={moving} data-open={menuOpen}>
          <button type="button" ref={trigger} className="jar-scenery-control"
            aria-controls={panelId} aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}>
            기능 보기
          </button>
          <div className="jar-scenery-function-panel" id={panelId} inert={!menuOpen}>
            <div className="jar-scenery-view-options" ref={setControlsTarget} />
            <button type="button" className="jar-scenery-control" onClick={kick}>발로 차기</button>
            {aurora && (
              <button type="button" className="jar-scenery-control jar-aurora-toggle" role="switch"
                aria-label="저금통 색 변화" aria-checked={tint} onClick={toggleTint}>
                색 변화 <span>{tint ? "ON" : "OFF"}</span>
              </button>
            )}
          </div>
        </div>
        <span className="sr-only" role="status">{status}</span>
      </div>
      <canvas ref={effects} className="jar-scenery-layer jar-scenery-kick-effects" hidden aria-hidden="true" />
    </>
  );
}
