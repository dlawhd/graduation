// 완성할 저금통의 모양을 검색하고 외형별 제작 단계로 연결한다.
import { useId, useState } from "react";
import { SELECTABLE_JAR_BODIES, getJarBody, filterJarBodies } from "../jarBodies.mjs";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { JAR_TEMPLATES, getVisualPreset } from "../classicJarThemes";
import { getJarSnowballTheme } from "../../jarDetail/theme/jarDetailTheme";
import DefaultJarArtwork from "./DefaultJarArtwork";
import CatalogCategories from "./CatalogCategories";
import JarBodyStage from "./JarBodyStage";
import "../jarBodyPicker.css";

const PAGE_SIZE = 6;
// 기본 테마에서 선택할 수 있는 외형 목록을 만든다.
const classicBodies = JAR_TEMPLATES.map(({ values, title, summary }) => ({
  id: values.theme, name: title, description: summary, preset: getVisualPreset(values.theme),
}));

// 좌우 위치와 주기를 다르게 두고 음수 지연으로 처음부터 몸통 전체에 장식을 보여준다.
const falls = [
  [25, 4.5, -1.3, 15], [74, 5.1, -3.6, -17], [46, 4.8, -0.7, 20],
  [19, 5.4, -3.3, 12], [65, 4.3, -1.5, -14], [42, 5.7, -4.7, -19],
  [82, 5.6, -2.7, -16], [32, 4.7, -3.4, 20],
];

/** 상세 화면과 같은 테마 장식을 재사용하고 목록에서는 CSS만으로 반복한다. */
function ClassicStage({ body, preview = false }) {
  const { icons } = getJarSnowballTheme(body.id);
  return <div className={preview ? "jar-body-choice-stage classic-stage" : "catalog-art classic-stage"}
    style={preview ? undefined : body.preset.previewCardStyle}>
    <DefaultJarArtwork preset={body.preset}>
      {falls.slice(0, preview ? 8 : 6).map(([left, duration, delay, drift], index) => (
        <span key={left} className="classic-particle" style={{
          left: left + "%", animationDuration: duration + "s", animationDelay: delay + "s",
          "--drift": drift + "px",
        }}>
          {icons[index % icons.length].render(21 + index % 3 * 3)}
        </span>
      ))}
    </DefaultJarArtwork>
  </div>;
}

// 이어 만들기로 돌아오면 선택한 저금통이 있는 페이지부터 보여준다.
function pageFor(bodies, id) {
  return Math.max(0, Math.floor(bodies.findIndex(body => body.id === id) / PAGE_SIZE));
}

/** 원화와 저장 ID를 그대로 쓰고 검색과 페이지 이동은 화면 안에서 처리한다. */
export default function JarBodyPicker({ classicTheme, value, onChange, onContinue, disabled = false, previewUrl = "", bodyOnly = false, saving = false, error = "" }) {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const all = classicTheme ? classicBodies : SELECTABLE_JAR_BODIES;
  const selected = classicTheme ? all.find(item => item.id === classicTheme) || all[0] : getJarBody(value) || all[0];
  const [page, setPage] = useState(() => pageFor(all, selected.id));
  const searchId = useId();
  const [viewControlsTarget, setViewControlsTarget] = useState(null);
  const needle = query.replace(/\s+/g, "").toLowerCase();
  const bodies = classicTheme
    ? all.filter(item => (item.name + item.description + item.id).replace(/\s+/g, "").toLowerCase().includes(needle))
    : filterJarBodies("전체", query);
  const pages = Math.ceil(bodies.length / PAGE_SIZE);
  const visible = bodies.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const imageUrl = bodyOnly ? "" : previewUrl;

  // 고른 저금통 모양을 제작 설정에 반영한다.
  function choose(id) {
    if (!classicTheme) return onChange(id);
    const next = new URLSearchParams(params);
    next.set("classic", id);
    // 테마만 바꿀 때도 새 작업 표시를 유지해 뒤로 가면 저장 전인 목록을 다시 열 수 있게 한다.
    setParams(next, { replace: true, state });
  }

  // 클래식 테마는 정보 입력으로, 나머지 모양은 해당 디자인의 다음 단계로 이동한다.
  function start() {
    if (!classicTheme) return onContinue();
    navigate("/jars/new?mode=default&theme=" + selected.id);
  }

  // 검색 조건에 맞는 저금통 모양을 찾는다.
  function search(text) {
    setQuery(text);
    setPage(text.trim() ? 0 : pageFor(all, selected.id));
  }

  return <section className="jar-catalog" aria-label="저금통 모양 선택">
    <h1>어떤 저금통을 만들까요?</h1>
    <svg className="catalog-ribbon" viewBox="0 0 360 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M2 15C40 6 120 30 180 15C141 -17 131 26 180 15C229 26 219 -17 180 15C240 30 320 6 358 15M170 30L180 15L190 30"/>
    </svg>
    <div className="catalog-tools">
      {bodyOnly && <CatalogCategories classic={Boolean(classicTheme)} />}
      <label className="catalog-search">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="m16 16 6 6"/></svg>
        <input type="search" aria-label="모양 검색" placeholder="모양 검색" disabled={disabled} value={query} onChange={event => search(event.target.value)}/>
      </label>
    </div>
    <span role="status" className="sr-only">{bodies.length ? `모양 ${bodies.length}개 중 ${page+1} / ${pages} 페이지` : "검색 결과 없음"}</span>
    <div className="catalog-layout">
      <div className="min-w-0">
        <div className="catalog-grid">
          {visible.map(body => <button key={body.id} type="button" disabled={disabled} className="catalog-card group"
            aria-pressed={selected.id === body.id} aria-labelledby={`${searchId}-${body.id}-name`}
            aria-describedby={`${searchId}-${body.id}-description`} onClick={() => choose(body.id)}>
            {selected.id === body.id && <span aria-hidden="true" className="catalog-check">✓</span>}
            {classicTheme ? <ClassicStage body={body} /> : <JarBodyStage body={body} imageUrl={imageUrl} bodyOnly={bodyOnly} className="catalog-art"/>}
            <span className="catalog-name" id={`${searchId}-${body.id}-name`}>{body.name}</span>
            <span className="sr-only" id={`${searchId}-${body.id}-description`}>{body.description}</span>
          </button>)}
        </div>
        {!pages && <div className="my-6 rounded-3xl bg-white/70 p-6 text-center">
          <p>일치하는 모양이 없어요.</p>
          <button type="button" className="mt-3 min-h-11 font-bold underline" disabled={disabled} onClick={() => search("")}>모든 모양 다시 보기</button>
        </div>}
      </div>
      {pages > 1 && <nav className="catalog-pages" aria-label="모양 목록 페이지">
          <button type="button" aria-label="이전 페이지" disabled={disabled || page === 0} onClick={() => setPage(page - 1)}>‹</button>
          <span>{page + 1} / {pages}</span>
          <button type="button" aria-label="다음 페이지" disabled={disabled || page + 1 >= pages} onClick={() => setPage(page + 1)}>›</button>
      </nav>}
      <aside aria-label="선택한 저금통 미리보기" className="jar-body-choice-preview">
        {classicTheme ? <ClassicStage body={selected} preview /> : <>
        <div ref={setViewControlsTarget} data-preview-header-controls />
        <JarBodyStage body={selected} imageUrl={imageUrl} bodyOnly={bodyOnly} allow3D disabled={disabled}
          viewControlsTarget={viewControlsTarget} className="jar-body-choice-stage"/>
        </>}
        {/* 미리보기에는 이름만 표시하고 설명은 검색과 카드의 음성 안내에 사용한다. */}
        <div className="catalog-caption" aria-live="polite">
          <h2>{selected.name}</h2>
        </div>
        <button type="button" className="catalog-start" onClick={start} disabled={disabled}>{saving ? "저장 중…" : "이 모양으로 시작하기"}</button>
        {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
      </aside>
    </div>
  </section>;
}
