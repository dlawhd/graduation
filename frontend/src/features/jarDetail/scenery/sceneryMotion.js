// 풍경 애니메이션을 그리며 재생 상태와 그래픽 자원을 관리한다.
import { sceneryFraming } from "./jarKickTerrain.mjs";
import { SCENERY_FRAGMENTS } from "./sceneryShaders";
import { drawSceneryForeground } from "./sceneryForeground";

const vertexSource = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5);
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const reedLakeFragment = `
precision highp float;
uniform sampler2D painting;
uniform vec2 cropScale;
uniform vec2 cropStart;
uniform float time;
varying vec2 uv;

float band(float x, float start, float end, float feather) {
  return smoothstep(start, start + feather, x)
       * (1.0 - smoothstep(end - feather, end, x));
}

// 줄기가 시작하는 쪽은 고정하고 잎과 이삭으로 갈수록 휘어지게 해요.
float bend(float y, float root, float reach) {
  float height = clamp((root - y) / reach, 0.0, 1.0);
  return height * height;
}

void main() {
  vec2 point = cropStart + uv * cropScale;
  float x = point.x;
  float y = point.y;

  // 원본의 선착장 경계, 벤치, 말뚝을 기준으로 수면 효과를 제한해요.
  float dockEdge = mix(0.97, 0.79, smoothstep(0.19, 0.36, x));
  dockEdge = mix(dockEdge, 0.679, smoothstep(0.475, 0.519, x));
  float water = smoothstep(0.516, 0.548, y) * (1.0 - smoothstep(dockEdge - 0.029, dockEdge, y));
  float leftPost = band(x, 0.312, 0.354, 0.006) * smoothstep(0.706, 0.717, y);
  float nearLeftPost = band(x, 0.121, 0.204, 0.009) * smoothstep(0.769, 0.784, y);
  float nearRightPost = band(x, 0.831, 0.906, 0.011) * smoothstep(0.675, 0.698, y);

  float leftFront = (1.0 - smoothstep(0.069, 0.111, x)) * smoothstep(0.512, 0.55, y)
                  * bend(y, 0.97, 0.43);
  float leftInner = band(x, 0.075, 0.273, 0.046) * smoothstep(0.562, 0.601, y)
                  * bend(y, 0.875, 0.30);
  float rightFront = smoothstep(0.873, 0.976, x) * smoothstep(0.397, 0.434, y)
                   * bend(y, 0.87, 0.42);
  float rightInner = band(x, 0.775, 0.958, 0.065) * smoothstep(0.489, 0.512, y)
                   * bend(y, 0.786, 0.29);

  // 바람은 갈대 전체에 이어지되 줄기마다 반응하는 시점이 조금씩 달라요.
  float wind = 0.64 * sin(time * 1.09 - 5.6 * x + 2.1 * y)
             + 0.25 * sin(time * 1.71 - 12.4 * x + 3.7 * y)
             + 0.11 * sin(time * 2.71 + 19.0 * x);
  float reeds = leftFront + leftInner + rightFront + rightInner;
  float reedsShift = (0.010 * leftFront + 0.013 * leftInner + 0.012 * rightFront + 0.016 * rightInner) * wind;

  float uncovered = (1.0 - leftPost) * (1.0 - nearLeftPost) * (1.0 - nearRightPost);
  float leftBank = mix(0.05, 0.29, smoothstep(0.51, 0.72, y));
  float rightBank = mix(0.91, 0.77, smoothstep(0.50, 0.68, y));
  float openWater = smoothstep(leftBank, leftBank + 0.028, x)
                  * (1.0 - smoothstep(rightBank, rightBank + 0.033, x));
  float waterWeight = water * openWater * uncovered * (1.0 - clamp(reeds * 2.0, 0.0, 1.0));
  // 수평선 근처의 잔물결은 촘촘하고, 가까운 물결은 간격이 넓어져요.
  float distanceFromShore = max(y - 0.511, 0.001);
  float depth = smoothstep(0.0, 0.21, distanceFromShore);
  float ripple = sin(57.0 * log(1.0 + distanceFromShore * 7.0) - time * 1.78 + 5.0 * x + sin(x * 15.0))
               + 0.48 * sin(92.0 * log(1.0 + distanceFromShore * 5.0) - time * 2.36 - 8.0 * x);
  vec2 shift = vec2(reedsShift * uncovered, -0.16 * abs(reedsShift) * uncovered);
  shift += waterWeight * vec2(0.00205, 0.00104) * ripple * mix(0.40, 1.0, depth);
  vec3 color = texture2D(painting, point + shift).rgb;
  float warmReflection = smoothstep(0.025, 0.17, color.r - color.b);
  color += waterWeight * ripple * mix(vec3(0.008, 0.010, 0.014), vec3(0.034, 0.020, 0.011), warmReflection);
  gl_FragColor = vec4(color, 1.0);
}
`;

// 풍경을 그릴 그래픽 환경을 준비한다.
function openRenderer(canvas, backdrop, fragmentSource) {
  const gl = canvas.getContext("webgl", { alpha:false, antialias:false, depth:false, stencil:false });
  if (!gl) return null;

  // 그래픽 장치에서 실행할 셰이더를 컴파일한다.
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    return shader;
  }

  const program = gl.createProgram();
  const vertex = compile(gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  gl.useProgram(program);

  const geometry = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, backdrop);

  return {
    gl,
    // 풍경을 표시하던 그래픽 자원을 해제한다.
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteBuffer(geometry);
      gl.deleteProgram(program);
    },
    scale:gl.getUniformLocation(program, "cropScale"),
    start:gl.getUniformLocation(program, "cropStart"),
    time:gl.getUniformLocation(program, "time"),
  };
}

const driftingLeaves = [
  {x:0.74, y:0.86, travel:0.35, lift:0.105, length:0.024, delay:0.7, duration:4.5, interval:9.7, color:"#ba763b", back:"#cc9859"},
  {x:0.82, y:0.96, travel:0.32, lift:0.135, length:0.027, delay:1.65, duration:4.0, interval:12.4, color:"#9f5937", back:"#c18755"},
  {x:0.66, y:0.94, travel:0.23, lift:0.069, length:0.018, delay:4.2, duration:3.3, interval:10.6, color:"#b68b4c", back:"#d1a76b"},
];

// 시간에 맞춰 잎의 위치를 바꿔 그린다.
function drawLeaves(leafCanvas, leafContext, framing, elapsed) {
  const {imageWidth, imageHeight, offsetX, offsetY, density} = framing;
  leafContext.clearRect(0, 0, leafCanvas.width / density, leafCanvas.height / density);

  for (const leaf of driftingLeaves) {
    if (elapsed < leaf.delay) continue;
    const progress = ((elapsed - leaf.delay) % leaf.interval) / leaf.duration;
    if (progress >= 1) continue;

    // 낙엽은 데크 가까이에서 들렸다가 뒤집히면서 다시 내려와요.
    const gust = Math.sin(Math.PI * progress);
    const opacity = Math.min(progress * 11, (1 - progress) * 8, 1);
    const flight = progress * (0.65 + 0.35 * progress);
    const x = (leaf.x - leaf.travel * flight) * imageWidth - offsetX;
    const ground = (leaf.y - 0.052 * progress) * imageHeight - offsetY;
    const y = ground - leaf.lift * imageHeight * gust
      + Math.sin(progress * 20) * imageHeight * 0.008 * gust;
    const size = leaf.length * imageWidth;
    const roll = Math.cos(progress * 19 + leaf.delay);

    leafContext.save();
    leafContext.globalAlpha = opacity * (0.17 - 0.12 * gust);
    leafContext.fillStyle = "#3b281e";
    leafContext.beginPath();
    leafContext.ellipse(x + size * 0.22, ground, size * 0.42, size * 0.115, -0.18, 0, Math.PI * 2);
    leafContext.fill();
    leafContext.globalAlpha = opacity * 0.92;
    leafContext.translate(x, y);
    leafContext.rotate(-0.45 + progress * 5.1 + 0.43 * Math.sin(progress * 13));
    leafContext.scale(size, size * (0.25 + 0.75 * Math.abs(roll)));
    leafContext.fillStyle = roll > 0 ? leaf.color : leaf.back;
    leafContext.beginPath();
    leafContext.moveTo(-0.48, 0.02);
    leafContext.bezierCurveTo(-0.36, -0.28, -0.08, -0.31, 0.12, -0.18);
    leafContext.bezierCurveTo(0.26, -0.25, 0.39, -0.09, 0.49, -0.06);
    leafContext.bezierCurveTo(0.31, 0.05, 0.16, 0.29, -0.04, 0.24);
    leafContext.quadraticCurveTo(-0.3, 0.25, -0.48, 0.02);
    leafContext.fill();
    leafContext.strokeStyle = "#7443299e";
    leafContext.lineWidth = 0.031;
    leafContext.lineCap = "round";
    leafContext.beginPath();
    leafContext.moveTo(-0.57, 0.08);
    leafContext.quadraticCurveTo(-0.22, -0.025, 0.36, -0.064);
    leafContext.stroke();
    leafContext.restore();
  }
}

const FOREGROUND_SCENES = new Set(["REED_LAKE", "MAPLE_HANOK", "LAVENDER_HILL", "HYDRANGEA_GREENHOUSE", "RAINY_ALLEY"]);

/** 상세 화면의 풍경을 재생하고 화면을 떠나면 애니메이션과 그래픽 자원을 정리한다. */
const scenesByStage = new WeakMap();

// 화면 크기에 맞춰 풍경 좌표의 표시 범위를 구한다.
export function getSceneryProjection(stage) {
  return scenesByStage.get(stage)?.();
}

// 풍경을 그릴 화면과 재생 제어를 연결한다.
export function mountScenery({ stage, backdrop, canvas, leafCanvas, scenery, onAvailable }) {
  const leafContext = FOREGROUND_SCENES.has(scenery.id) ? leafCanvas.getContext("2d") : null;
  const source = SCENERY_FRAGMENTS[scenery.id] ?? reedLakeFragment;
  let renderer = null;
  let framing;
  let projection;
  scenesByStage.set(stage, () => ({ frame: projection, elapsed, backdrop }));
  let animationFrame = 0;
  let previousTime;
  let elapsed = 0;
  let onScreen = false;
  let playing = false;

  // 현재 시각의 풍경을 한 프레임 그린다.
  function draw() {
    if (!renderer || !framing) return;
    const { gl, time } = renderer;
    gl.uniform1f(time, elapsed);
    if (scenery.id === "AURORA_SNOWFIELD") {
      // 셰이더의 오로라 밝기 주기에서 밝은 구간만 저금통에도 번지게 한다.
      const swell = .55 + .45 * Math.sin(elapsed * .61 - .85);
      const pulse = Math.max(0, (swell - .62) / .38);
      stage.style.setProperty("--jar-aurora-light", pulse * pulse * .65);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (leafContext) {
      if (scenery.id === "REED_LAKE") {
        drawLeaves(leafCanvas, leafContext, framing, elapsed);
      } else {
        leafContext.clearRect(0, 0, leafCanvas.width / framing.density, leafCanvas.height / framing.density);
        drawSceneryForeground(scenery.id, leafContext, framing, elapsed, backdrop);
      }
    }
  }

  // 표시 영역에 맞춰 풍경의 해상도와 배치를 다시 설정한다.
  function resize() {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    const [alignX, alignY] = getComputedStyle(backdrop).objectPosition.split(" ").map((value) => parseFloat(value) / 100);
    // 벤치와 애니메이션에 같은 이미지 좌표를 적용해 화면을 잘라도 위치가 맞는다.
    const sourceWidth = backdrop.naturalWidth || 1440;
    const sourceHeight = backdrop.naturalHeight || 960;
    projection = sceneryFraming(width, height, sourceWidth, sourceHeight, alignX, alignY);
    const { imageWidth, imageHeight, offsetX, offsetY } = projection;
    const [anchorX, anchorY] = scenery.anchor;
    stage.style.setProperty("--bench-x", (imageWidth * anchorX - offsetX) + "px");
    stage.style.setProperty("--bench-y", (imageHeight * anchorY - offsetY) + "px");
    if (!renderer) return;

    // 모바일에서 풍경 렌더링의 최대 해상도를 제한한다.
    const density = Math.min(window.devicePixelRatio, 1.4, 1500 / width, 1000 / height);
    framing = { imageWidth, imageHeight, offsetX, offsetY, density };
    canvas.width = Math.max(1, Math.round(width * density));
    canvas.height = Math.max(1, Math.round(height * density));
    if (leafContext) {
      leafCanvas.width = canvas.width;
      leafCanvas.height = canvas.height;
      leafContext.setTransform(density, 0, 0, density, 0, 0);
    }

    const { gl, scale, start } = renderer;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(scale, width / imageWidth, height / imageHeight);
    gl.uniform2f(start, offsetX / imageWidth, offsetY / imageHeight);
    draw();
  }

  // 재생 중인 풍경의 다음 프레임을 예약한다.
  function animate(now) {
    if (previousTime !== undefined) elapsed += Math.min(now - previousTime, 100) / 1000;
    previousTime = now;
    draw();
    animationFrame = requestAnimationFrame(animate);
  }

  // 화면 표시 상태에 맞춰 재생 여부를 조절한다.
  function syncPlayback() {
    if (renderer && playing && onScreen && !document.hidden) {
      if (!animationFrame) animationFrame = requestAnimationFrame(animate);
    } else {
      cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      previousTime = undefined;
    }
  }

  // 풍경 효과의 활성 상태를 바꾼다.
  function enable() {
    try {
      if (renderer) return;
      renderer = openRenderer(canvas, backdrop, source);
    } catch {
      // 이미지는 항상 뒤에 남아 있어 GPU 초기화에 실패해도 풍경을 볼 수 있다.
      renderer = null;
    }
    resize();
    onAvailable(Boolean(renderer), Boolean(leafContext));
    syncPlayback();
  }

  // 그래픽 컨텍스트가 사라지면 그리기를 중지한다.
  function handleContextLost(event) {
    event.preventDefault();
    renderer = null;
    onAvailable(false);
    syncPlayback();
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    syncPlayback();
  });
  intersectionObserver.observe(stage);
  document.addEventListener("visibilitychange", syncPlayback);
  canvas.addEventListener("webglcontextlost", handleContextLost);
  canvas.addEventListener("webglcontextrestored", enable);
  backdrop.addEventListener("load", enable, { once: true });
  if (backdrop.complete && backdrop.naturalWidth) enable();
  else resize();

  return {
    // 풍경의 재생과 일시 정지를 전환한다.
    setPlaying(value) {
      playing = value;
      syncPlayback();
    },
    // 풍경을 표시하던 그래픽 자원을 해제한다.
    dispose() {
      cancelAnimationFrame(animationFrame);
      scenesByStage.delete(stage);
      stage.style.removeProperty("--jar-aurora-light");
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", syncPlayback);
      backdrop.removeEventListener("load", enable);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      canvas.removeEventListener("webglcontextrestored", enable);
      renderer?.dispose();
    },
  };
}
