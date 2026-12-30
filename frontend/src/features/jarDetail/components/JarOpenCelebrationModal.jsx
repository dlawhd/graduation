// 실제 저금통과 계절 풍경으로 개봉 여행을 보여 주고 도착 뒤 추억으로 연결한다.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getOpenedNoteCount } from "../../../api/noteApi";
import { canShowJarOpening, clamp, journeyDates, seasonAt } from "../utils/jarOpening.mjs";
import { createJarOpeningAudio } from "../utils/jarOpeningAudio.mjs";
import { loadLandscape, paintJourney } from "../journey/landscape";
import JarCustomDesignVisual from "./JarCustomDesignVisual";
import JarVisual from "./JarVisual";
import "../jarOpening.css";

/** 서버가 개봉을 확인한 저금통에서만 여행을 시작한다. 재생과 건너뛰기는 서버 상태를 바꾸지 않는다. */
export default function JarOpenCelebrationModal(props) {
  if (!canShowJarOpening(props.open, props.jar, props.event)) return null;
  return createPortal(<OpeningExperience key={props.jar.jarId} {...props}/>, document.body);
}

/** 창가에는 저장된 디자인 하나만 렌더링한다. 만료된 이미지의 재조회는 기존 상세 화면에 맡긴다. */
const Passenger = memo(function Passenger({ jar, reload, animate }) {
  const design = jar.design;
  const refreshed = useRef(false);
  useEffect(() => {
    if (!refreshed.current && Date.parse(design?.imageExpiresAt) <= Date.now() && reload) {
      refreshed.current = true;
      Promise.resolve(reload()).catch(() => {}); // 실패 시 디자인 뷰어의 다시 불러오기 버튼을 유지한다.
    }
  }, [design?.imageExpiresAt, reload]);
  return <div className="train-passenger">
    {design ? <JarCustomDesignVisual design={design} alt={jar.name} centerCustomBody
      className="train-art" onReload={reload}/> :
      <div className="train-classic"><JarVisual jar={jar} showParticles={animate} onScenery/></div>}
  </div>;
});

/** 통계의 최종값을 보조 기술에 한 번만 읽어 주고 시각적 숫자만 올린다. */
function Counter({ value, delay = 0 }) {
  const label = useRef(null);
  // 브라우저가 다음 화면을 그릴 시점에 맞춰 표시를 갱신한다.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now() + delay;
    let frame;
    // 여행 장면의 시간에 맞춰 그림을 갱신한다.
    function animate(now) {
      const fraction = clamp((now - start) / 740);
      if (!label.current) return;
      label.current.textContent = String(Math.round(value * (1 - (1 - fraction) ** 3)));
      if (fraction < 1) frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [value, delay]);
  return <b><span className="sr-only">{value}</span><span aria-hidden="true" ref={label}>{value}</span></b>;
}

// 도착한 역과 함께한 기간, 참여자와 추억 수를 표시한다.
function Arrival({ arrival, members, notes }) {
  return <div className="train-arrival" role="status">
    <p>우리가 함께한 {arrival.length ? arrival.map(({ value, unit }, index) => (
      <span key={unit}>{index > 0 && " "}<Counter value={value}/>{unit}</span>
    )) : "시간"}</p>
    <p>{notes === 0 ? "우리의 저금통이" : <>
      {members > 0 && <><Counter value={members} delay={900}/>명이 </>}모아둔 {notes != null && <><Counter value={notes} delay={900}/>개의 </>}추억이
    </>}</p>
    <p>드디어 도착했어요.</p>
  </div>;
}

/** 실제 시간과 날짜를 분리해 긴 여행도 짧게 재생한다. 탭을 떠나면 소리와 진행을 함께 멈춘다. */
function OpeningExperience({ jar, event, onClose, onViewNotes, onReloadDesignImage }) {
  const dialog = useRef(null), canvas = useRef(null), primary = useRef(null);
  const audio = useRef(null), finished = useRef(false), elapsed = useRef(0);
  const [phase, setPhase] = useState("ready");
  const [sound, setSound] = useState(true);
  const [hidden, setHidden] = useState(document.hidden);
  const [reduced, setReduced] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [assets, setAssets] = useState(null);
  const [count, setCount] = useState(null);
  const railControl = useRef(null), dateLabel = useRef(null);
  const end = jar.openAt ?? event?.openedAt;
  const dates = useMemo(() => journeyDates(jar.createdAt, end), [jar.createdAt, end]);
  const complete = phase === "complete", riding = phase === "riding";
  const station = (jar.name || "우리의 추억") + "역";

  // 창이 열린 동안 키보드 초점을 관리한다.
  useLayoutEffect(() => {
    const node = dialog.current, previous = document.activeElement, overflow = document.body.style.overflow;
    node.showModal();
    document.body.style.overflow = "hidden";
    primary.current.focus();
    return () => {
      node.close();
      audio.current?.close();
      audio.current = null;
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  // change·visibilitychange 이벤트에 맞춰 화면 상태를 갱신한다.
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const motion = () => setReduced(media.matches);
    // 탭이 보이는 상태에 맞게 재생을 조절한다.
    const visibility = () => {
      if (document.hidden) audio.current?.stop();
      setHidden(document.hidden);
    };
    media.addEventListener("change", motion);
    document.addEventListener("visibilitychange", visibility);
    const controller = new AbortController();
    // 파일 응답이 멈춰도 날짜와 건너뛰기는 독립적으로 동작한다.
    loadLandscape(controller.signal).then(images => { if (!controller.signal.aborted) setAssets(images); });
    // 개발 모드의 연속 마운트에서 이미 취소된 첫 요청은 시작하지 않는다.
    Promise.resolve().then(() => controller.signal.aborted ? null : getOpenedNoteCount(jar.jarId, controller.signal)).then(value => {
      if (!controller.signal.aborted && Number.isSafeInteger(value) && value >= 0) setCount(value);
    }).catch(() => {}); // 통계가 없어도 숫자를 꾸며내지 않고 쪽지를 열 수 있다.
    return () => {
      controller.abort();
      media.removeEventListener("change", motion);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [jar.jarId]);

  // 브라우저가 다음 화면을 그릴 시점에 맞춰 표시를 갱신한다.
  useEffect(() => {
    if (hidden) return;
    const ctx = canvas.current.getContext("2d");
    let frame, last, rail = 0, nature = 0;
    // 경과 시간에 맞춰 다음 장면을 준비한다.
    function tick(now) {
      if (last !== undefined && now - last < 32) {
        frame = requestAnimationFrame(tick);
        return;
      }
      const dt = last === undefined ? 0 : Math.min(.1, (now - last) / 1000);
      last = now;
      if (riding) elapsed.current += dt;
      const p = complete || (riding && reduced) ? 1 : clamp(elapsed.current / dates.duration);
      const season = seasonAt(dates.at(p));
      if (ctx) paintJourney(ctx, assets || [], p, season, reduced ? 0 : now / 1000, station);
      if (riding) {
        // 프레임마다 모달을 다시 렌더링하지 않고 슬라이더와 현재 날짜만 갱신한다.
        if (railControl.current && dateLabel.current) {
          railControl.current.value = String(Math.round(p * 1000));
          const label = dates.label(p);
          if (dateLabel.current.textContent !== label) {
            dateLabel.current.textContent = label;
            railControl.current.setAttribute("aria-valuetext", label);
          }
        }
        if (p >= 1) {
          setPhase("complete");
          if (sound) audio.current?.play("arrive");
          return;
        }
        if (sound) audio.current?.sync(elapsed.current, p, season);
        if (sound && now >= rail) {
          audio.current?.play("track");
          rail = now + 430 + 450 * Math.pow(2 * p - 1, 4);
        }
        if (sound && now >= nature) {
          audio.current?.play("nature", season.indexOf(Math.max(...season)));
          nature = now + 2150;
        }
      }
      if (!reduced) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [assets, dates, station, complete, riding, sound, hidden, reduced]);

  // 창이 열린 동안 키보드 초점을 관리한다.
  useEffect(() => {
    if (riding) railControl.current?.focus({ preventScroll: true });
    if (complete) primary.current?.focus({ preventScroll: true });
  }, [complete, riding]);

  // 화면 상태가 달라지면 이전에 예약한 타이머를 정리한다.
  useEffect(() => {
    if (!complete) return;
    if (hidden || reduced || !audio.current) return;
    const timer = setTimeout(() => audio.current?.play("open"), 2100);
    return () => clearTimeout(timer);
  }, [complete, hidden, reduced]);

  // 개봉 여행을 시작한다.
  function start() {
    if (phase !== "ready") return;
    if (sound) {
      audio.current ||= createJarOpeningAudio();
      audio.current.play("depart");
    }
    setPhase("riding");
  }
  // 남은 여행 연출을 건너뛴다.
  function skip() {
    audio.current?.close();
    audio.current = null;
    setPhase("complete");
  }
  // 개봉 연출을 마치고 다음 화면으로 연결한다.
  function finish(view) {
    if (finished.current) return;
    finished.current = true;
    audio.current?.stop();
    if (view) onViewNotes?.(); else onClose?.();
  }
  // 여행 효과음 사용 여부를 바꾼다.
  function toggleSound() {
    if (sound) { audio.current?.close(); audio.current = null; }
    else { audio.current = createJarOpeningAudio(); audio.current.prepare(); }
    setSound(!sound);
  }

  return <dialog ref={dialog} className="jar-opening-dialog" aria-label="추억으로 가는 기차"
    data-phase={phase} data-reduced={reduced} onKeyDown={e => e.stopPropagation()}
    onCancel={e => { e.preventDefault(); finish(false); }}>
    <div className="train-stage">
      <canvas ref={canvas} width="1080" height="1080" aria-hidden="true"/>
      <div className="train-window" aria-hidden="true"/>
      <Passenger jar={jar} reload={onReloadDesignImage} animate={!hidden && !reduced}/>
      <div className="train-top">
        <button type="button" onClick={toggleSound}>{sound ? "소리 끄기" : "소리 켜기"}</button>
        {complete ? <button type="button" onClick={() => finish(false)} aria-label="닫기">×</button>
          : <button type="button" onClick={skip}>건너뛰기 ↗</button>}
      </div>
      {complete ? <Arrival arrival={dates.arrival} members={jar.memberCount} notes={count}/> :
        <div className="train-title">
          <small ref={dateLabel}>{riding ? dates.label(0) : "MEMORY JAR"}</small>
          <h2>{riding ? "함께한 날들을 지나" : "우리의 추억을 만나러 갈까요?"}</h2>
        </div>}
      <div className="train-controls">
        {riding ? <div className="train-timeline">
          <input type="range" aria-label="여행 날짜" ref={railControl} aria-valuetext={dates.label(0)}
            min="0" max="1000" defaultValue="0"
            onChange={e => { elapsed.current = dates.duration * Number(e.target.value) / 1000; }}/>
          <div><span>{dates.label(0)}</span><span>{dates.label(1)}</span></div>
        </div> : <button type="button" ref={primary} className="train-main"
          onClick={complete ? () => finish(true) : start}>
          {complete ? "추억 열어보기" : "기차 출발하기"} <span aria-hidden="true">→</span>
        </button>}
        <button type="button" onClick={() => finish(false)}>조금 있다 보기</button>
      </div>
      {complete && <span className="sr-only">{station}</span>}
    </div>
  </dialog>;
}
