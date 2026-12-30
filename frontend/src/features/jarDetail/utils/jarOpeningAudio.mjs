// 기차 여행의 이동음과 도착 효과음을 준비하고 재생을 제어한다.
/** 출발할 때만 음원을 읽고, 같은 여행에서 일시정지 후 다시 사용할 수 있도록 보관한다. */
export function createJarOpeningAudio(Context = globalThis.AudioContext || globalThis.webkitAudioContext) {
  let context, disposed = false;
  const voices = new Set();
  let buffer, loading, layers, controller, arrived = false;

  // 기차 이동에 사용할 소리를 불러온다.
  async function loadRide() {
    controller = new AbortController();
    try {
      const response = await fetch(new URL("../journey/ride.mp3", import.meta.url), { signal: controller.signal });
      if (!response.ok || disposed) return;
      buffer = await context.decodeAudioData(await response.arrayBuffer());
    } catch { /* 네트워크나 디코더 오류가 나면 기본 효과음으로 계속 진행한다. */ }
  }

  // 하나의 파일에 피아노, 열차, 봄·여름·가을·겨울 소리를 순서대로 담았다. 경계 소음은 짧게 페이드한다.
  function sample(start, end, volume, offset = 0, loop = true) {
    const voice = context.createBufferSource(), gain = context.createGain();
    voice.buffer = buffer;
    voice.loop = loop;
    voice.loopStart = start;
    voice.loopEnd = end;
    const at = context.currentTime;
    gain.gain.setValueAtTime(0, at);
    gain.gain.setTargetAtTime(volume, at, .045);
    voice.connect(gain);
    gain.connect(context.destination);
    voices.add(voice);
    voice.onended = () => { voices.delete(voice); voice.disconnect(); gain.disconnect(); };
    voice.start(at, start + offset % (end - start));
    if (!loop) voice.stop(at + end - start);
    return { voice, gain: gain.gain };
  }

  // 기차 소리의 크기가 갑자기 바뀌지 않게 조절한다.
  function fadeRide() {
    if (!layers) return;
    const at = context.currentTime;
    for (const { voice, gain } of layers) {
      gain.setTargetAtTime(0, at, .09);
      voice.stop(at + .55);
    }
    layers = null;
  }

  /** 화면과 같은 계절 비중을 사용한다. 탐색하거나 탭에 돌아와도 이전 날짜의 소리가 남지 않는다. */
  function sync(seconds, progress, weights) {
    if (disposed || !context || arrived || !context.createBufferSource) return;
    loading ||= loadRide();
    if (!buffer) return;
    if (layers && Math.abs(seconds - layers.position) > .25) fadeRide();
    if (!layers) {
      layers = [
        sample(.03, 5.36, 1.25, seconds), sample(13.1, 18.9, 0, seconds),
        sample(19.1, 22.9, 0, seconds), sample(23.1, 26.9, 0, seconds),
        sample(27.05, 28.95, 0, seconds), sample(29.1, 32.9, 0, seconds),
      ];
    }
    layers.position = seconds;
    const at = context.currentTime;
    const speed = Math.min(1, progress * 8 + .25, (1 - progress) * 6);
    layers[1].voice.playbackRate.setTargetAtTime(.65 + .4 * speed, at, .12);
    layers[1].gain.setTargetAtTime(.55 * speed, at, .1);
    weights.forEach((weight, i) => layers[i + 2].gain.setTargetAtTime(.7 * weight, at, .12));
  }
  // 재생 중인 개봉 효과음을 멈춘다.
  function stop() {
    layers = null;
    for (const voice of voices) { try { voice.stop(); } catch { /* 이미 끝난 음원도 안전하게 정리한다. */ } }
    voices.clear();
  }
  // 효과음을 재생할 오디오 자원을 준비한다.
  function prepare() {
    if (disposed || !Context) return;
    try { context ||= new Context(); if (context.state === "suspended") context.resume()?.catch(() => {}); } catch { /* 오디오 미지원은 연출을 막지 않는다. */ }
  }
  // 짧은 소리만 예약해 건너뛰거나 음소거했을 때 즉시 정지할 수 있다.
  function tone(start, end, length, level, delay = 0) {
    const voice = context.createOscillator(), gain = context.createGain();
    const at = context.currentTime + delay;
    voice.frequency.setValueAtTime(start, at);
    voice.frequency.exponentialRampToValueAtTime(end, at + length);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + .015);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    voice.connect(gain);
    gain.connect(context.destination);
    voices.add(voice);
    voice.onended = () => { voices.delete(voice); voice.disconnect(); gain.disconnect(); };
    voice.start(at);
    voice.stop(at + length + .02);
  }

  return {
    prepare, sync,
    // 현재 개봉 단계에 맞는 소리를 재생한다.
    play(cue, season) {
      if (disposed || !Context) return;
      try {
        prepare();
        if (!context) return;
        if (cue === "depart") tone(420, 560, .85, .038);
        if (cue === "track" && !layers) {
          tone(135, 46, .16, .046);
          tone(112, 53, .13, .032, .125);
        }
        if (cue === "nature" && !layers) {
          // 봄 새소리, 여름 풀벌레, 가을과 겨울의 바람을 합성한다.
          if (season === 0) { tone(1500, 2700, .18, .009); tone(2000, 1450, .22, .01, .18); }
          else if (season === 1) {
            for (let i = 0; i < 4; i++) tone(2900, 3100, .08, .005, i * .095);
          } else {
            const base = season === 2 ? 310 : 475;
            for (let i = 0; i < 9; i++) tone(base + i * 7, base * .7 + i * 11, 1.6, .003, i * .04);
          }
        }
        if (cue === "arrive") {
          arrived = true;
          fadeRide();
          if (buffer) sample(5.36, 12.95, 1.25, 0, false);
          tone(880, 880, 1.1, .042); tone(1760, 1760, .6, .012); }
        if (cue === "open") tone(530, 1090, .65, .022);
      } catch { /* 브라우저에서 소리를 차단해도 화면은 계속 재생한다. */ }
    },
    stop,
    // 개봉 화면에서 사용한 오디오 연결을 정리한다.
    close() {
      disposed = true; controller?.abort(); stop();
      try { context?.close()?.catch(() => {}); } catch { /* 브라우저가 먼저 닫은 경우는 무시한다. */ }
    },
  };
}
