// 새 저금통의 모양을 고르고 개봉 조건과 기본 정보를 입력받는다.
import CatalogCategories from "../features/jarDesign/components/CatalogCategories";
import { useEffect, useMemo, useState, useRef } from "react";
import {
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { motion } from "framer-motion";
import apiClient, { fetchCsrf } from "../api/apiClient";
import MemoryJarPageBackground from "../components/layout/MemoryJarPageBackground";
import CreationExperience from "../features/jarDesign/components/CreationExperience";
import CreationChoices from "../features/jarDesign/components/CreationChoices";
import JarSceneryPicker from "../features/jarDesign/components/JarSceneryPicker";
import { DEFAULT_JAR_SCENERY } from "../features/jarDetail/scenery/jarScenery";
import JarPreview from "../features/jarDesign/components/ClassicJarPreview";
import { presentCreation } from "../features/jarDesign/creationTiming.mjs";
import { isFutureJarOpenTime } from "../features/jarDetail/utils/jarOpenTime.mjs";
import { JAR_TEMPLATES, getVisualPreset } from "../features/jarDesign/classicJarThemes";
// ==============================
// 화면에 보여줄 한글 라벨
// ==============================
// 백엔드 JarTheme enum 값과 프론트 한글 이름을 연결하는 역할이야.
// 예: 서버에는 "SPRING"으로 보내고, 화면에는 "봄"이라고 보여준다.
import { THEME_LABEL } from "../features/jarDetail/constants/jarDetailLabels";

// ==============================
// 왼쪽 템플릿 카드의 선택 색상
// ==============================
// 선택된 카드가 어떤 저금통인지에 따라
// 배경색 / 테두리색 / 그림자 / 선택 배지 색을 바꿔주는 함수야.
function getTemplateCardStyle(theme) {
  // 봄 저금통
  if (theme === "SPRING") {
    return {
      cardStyle: {
        borderColor: "#ff7ea8",
        background: "linear-gradient(135deg, #fff7fa 0%, #fff1f6 100%)",
        boxShadow: "0 10px 24px rgba(255, 126, 168, 0.18)",
      },
      badgeStyle: {
        backgroundColor: "#ffeff5",
        color: "#ff4f82",
      },
    };
  }

  // 겨울 저금통
  if (theme === "WINTER") {
    return {
      cardStyle: {
        borderColor: "#5cb9ff",
        background: "linear-gradient(135deg, #f3fbff 0%, #eef4ff 100%)",
        boxShadow: "0 10px 24px rgba(92, 185, 255, 0.18)",
      },
      badgeStyle: {
        backgroundColor: "#ebf7ff",
        color: "#2b7fff",
      },
    };
  }

  // 여름 저금통
  if (theme === "SUMMER") {
    return {
      cardStyle: {
        borderColor: "#4fc26d",
        background: "linear-gradient(135deg, #f2fff6 0%, #fffceb 100%)",
        boxShadow: "0 10px 24px rgba(79, 194, 109, 0.18)",
      },
      badgeStyle: {
        backgroundColor: "#edfdf3",
        color: "#2d9152",
      },
    };
  }

  // 가을 저금통: 노을빛 단풍 느낌
  if (theme === "AUTUMN") {
    return {
      cardStyle: {
        borderColor: "#fb7185",
        background:
          "linear-gradient(135deg, #fff7ed 0%, #fed7aa 42%, #ffe4e6 100%)",
        boxShadow: "0 10px 24px rgba(251, 113, 133, 0.20)",
      },
      badgeStyle: {
        backgroundColor: "#ffe4e6",
        color: "#be123c",
      },
    };
  }

  // 이슬 저금통
  if (theme === "DEW") {
    return {
      cardStyle: {
        borderColor: "#2dd4bf",
        background: "linear-gradient(135deg, #ecfeff 0%, #f0fdfa 100%)",
        boxShadow: "0 10px 24px rgba(45, 212, 191, 0.16)",
      },
      badgeStyle: {
        backgroundColor: "#ccfbf1",
        color: "#0f766e",
      },
    };
  }

  // 모래 저금통: 해변 모래빛 느낌
  if (theme === "SAND") {
    return {
      cardStyle: {
        borderColor: "#d6a85f",
        background:
          "linear-gradient(135deg, #fffaf0 0%, #f8e7c2 48%, #f5d7a1 100%)",
        boxShadow: "0 10px 24px rgba(180, 121, 54, 0.16)",
      },
      badgeStyle: {
        backgroundColor: "#fff3d6",
        color: "#8a5a1f",
      },
    };
  }

  // 달빛 저금통
  if (theme === "MOONLIGHT") {
    return {
      cardStyle: {
        borderColor: "#6366f1",
        background: "linear-gradient(135deg, #eef2ff 0%, #f8fafc 100%)",
        boxShadow: "0 10px 24px rgba(99, 102, 241, 0.18)",
      },
      badgeStyle: {
        backgroundColor: "#e0e7ff",
        color: "#3730a3",
      },
    };
  }
  // 라벤더 저금통
  return {
    cardStyle: {
      borderColor: "#8d69ff",
      background: "linear-gradient(135deg, #f7f2ff 0%, #fff5fd 100%)",
      boxShadow: "0 10px 24px rgba(141, 105, 255, 0.18)",
    },
    badgeStyle: {
      backgroundColor: "#f4efff",
      color: "#7b55e8",
    },
  };
}

export default function JarsNewPage({ userId }) {
  const location = useLocation();
  if (new URLSearchParams(location.search).get("mode") === "default") {
    const theme = new URLSearchParams(location.search).get("theme");
    const initialTemplate = JAR_TEMPLATES.find(item => item.values.theme === theme);
    return <DefaultJarCreatePage key={theme} initialTemplate={initialTemplate} />;
  }
  return <CreationChoices key={userId} userId={userId} />;
}

/** 기본 테마를 미리 보고 저금통을 만드는 화면이다. */
function DefaultJarCreatePage({ initialTemplate }) {
  const navigate =
    useNavigate();

  const defaultTemplate = initialTemplate || JAR_TEMPLATES[0];

  const [form, setForm] = useState({
      ...defaultTemplate.values,
      openAt: "",
  });

  const [loading, setLoading] = useState(false);
  const [scenery, setScenery] = useState(DEFAULT_JAR_SCENERY);
  const creationInFlight = useRef(false);
  const creationMounted = useRef(true);
  useEffect(() => { creationMounted.current = true; return () => { creationMounted.current = false; }; }, []);
  const [error, setError] = useState("");

  // 사용자가 선택한 모양의 설정을 찾는다.
  const selectedTemplate = useMemo(() => {
    return (
      JAR_TEMPLATES.find((template) => template.values.theme === form.theme) ||
      defaultTemplate
    );
  }, [form.theme, defaultTemplate]);

    /*
     * selectedPreset 역할
     *
     * 사용자가 선택한 테마에 맞춰
     * 저금통 정보 입력 카드의 배경색, 포인트 색을 정해주는 값이야.
     *
     * 쉽게 말하면:
     * - 봄 저금통이면 분홍빛
     * - 여름 저금통이면 초록빛
     * - 겨울 저금통이면 파란빛
     * 으로 입력 폼 분위기도 같이 맞춰준다.
     */
    const selectedPreset = useMemo(() => {
      return getVisualPreset(form.theme);
    }, [form.theme]);

    /*
     * 왼쪽 저금통 템플릿 카드를 눌렀을 때 실행된다.
     *
     * 역할:
     *
     * 1. 선택한 저금통의 이름, 설명, 테마, 기본 인원 정보를 폼에 반영한다.
     * 2. 사용자가 이미 정한 오픈 날짜는 그대로 유지한다.
     * 3. 첫 번째 튜토리얼 중이라면 오른쪽 미리보기 안내로 자동 이동한다.
     */
    function handleTemplateClick(template) {
      setForm((prev) => ({
        ...template.values,

        /*
         * 다른 저금통을 선택해도
         * 사용자가 직접 정한 오픈 날짜는 지우지 않는다.
         */
        openAt: prev.openAt,
      }));

      setError("");

    }

  // 폼 값 변경
  function handleChange(e) {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: name === "maxMembers" ? Number(value) : value,
    }));
  }

  // 생성 요청
  async function handleSubmit(e) {
    e.preventDefault();
    if (creationInFlight.current) return;
    if (!isFutureJarOpenTime(form.openAt)) {
      setError("한국 시간 기준으로 지금보다 나중인 오픈 시간을 정해 주세요.");
      return;
    }
    creationInFlight.current = true;
    setLoading(true);
    setError("");

    try {
      const payload = {
        ...form,
        openAt: form.openAt,
        scenery: scenery || null,
      };

      const res = await presentCreation(async () => {
        await fetchCsrf();
        return apiClient.post("/api/v1/jars", payload);
      });
      if (!creationMounted.current) return;

      const createdJar =
        res.data?.data;

      navigate(
        `/jars/${createdJar.jarId}`
      );
    } catch (e) {
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "저금통 생성에 실패했어요.";

      setError(serverMessage);
    } finally {
      creationInFlight.current = false;
      setLoading(false);
    }
  }

  const formSection = <>
        {/* 에러 */}
        {error && (
          <div className="mt-8 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">
            {error}
          </div>
        )}

        {/* 입력 폼 */}
        <section
          /*
           * 저금통 정보 입력 카드 전체 영역
           *
           * overflow-clip을 사용하는 이유:
           * 카드 바깥으로 나가는 배경 장식은 잘라내면서도,
           * 이 영역 자체가 스크롤 컨테이너가 되는 것을 막아준다.
           *
           * 따라서 튜토리얼의 scrollIntoView()가 실행되어도
           * 카드 내부 내용이 위로 밀려서 잘리는 현상이 생기지 않는다.
           */
          className="relative overflow-clip rounded-[28px] border border-white/80 p-4 sm:p-8 shadow-[0_18px_48px_rgba(15,23,42,0.10)]"
          style={selectedPreset.previewCardStyle}
        >
          {/* 카드 안쪽에 은은하게 깔리는 빛 장식 */}
          <div className="pointer-events-none absolute -right-20 -top-24 h-60 w-60 rounded-full bg-white/70 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-20 h-60 w-60 rounded-full bg-white/60 blur-3xl" />

          <div className="relative">
            {/* 제목 영역 */}
            <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-2 text-xs font-extrabold text-slate-600 shadow-sm">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: selectedPreset.accentLine }}
                  />
                  {selectedTemplate.title} 정보 채우기
                </div>

                <h2 className="text-3xl font-black text-slate-800">
                  저금통 정보 입력
                </h2>

                <p className="mt-3 text-base leading-7 text-slate-500">
                  이름과 설명을 작성하고 최대 인원, 오픈 날짜, 배경을 정하면
                  새로운 추억 저금통을 만들 수 있어요.
                </p>
              </div>

              {/* 현재 선택된 테마를 작게 보여주는 장식 카드 */}
              <div className="hidden shrink-0 rounded-[22px] bg-white/80 px-5 py-4 shadow-[0_10px_28px_rgba(15,23,42,0.08)] sm:block">
                <div className="flex items-center gap-3">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-sm">
                    {selectedTemplate.emoji}
                  </div>

                  <div>
                    <p className="text-xs font-extrabold text-slate-400">
                      선택한 테마
                    </p>
                    <p className="text-lg font-black text-slate-800">
                      {THEME_LABEL[form.theme]}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmit}>
              {/*
               * 새 저금통 만들기 입력 영역
               *
               * 각 항목을 하나씩 별도로 감싸서:
               *
               * 이름
               * 설명
               * 테마
               * 최대 인원
               * 오픈 날짜
               *
               * 순서로 각각 스포트라이트를 보여준다.
               */}
              <div className="grid gap-5 md:grid-cols-2">
                {/* 저금통 이름 */}
                <div
                  className="rounded-[22px] transition md:col-span-2"
                >
                  <label className="mb-2 flex items-center gap-2 text-sm font-black text-slate-700">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor:
                          selectedPreset.accentLine,
                      }}
                    />

                    저금통 이름
                  </label>

                  <input
                    type="text"
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="예: 우리의 2026 추억 저금통"
                    className="w-full rounded-[18px] border border-white/80 bg-white/85 px-4 py-3.5 text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-pink-300 focus:bg-white focus:shadow-[0_0_0_4px_rgba(244,114,182,0.12)]"
                    required
                  />
                </div>

                {/* 저금통 설명 */}
                <div
                  className="rounded-[22px] transition md:col-span-2"
                >
                  <label className="mb-2 flex items-center gap-2 text-sm font-black text-slate-700">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor:
                          selectedPreset.accentLine,
                      }}
                    />

                    설명
                  </label>

                  <textarea
                    name="description"
                    value={form.description}
                    onChange={handleChange}
                    rows={4}
                    placeholder="이 저금통에 담을 이야기나 사용 목적을 자유롭게 적어보세요."
                    className="w-full resize-none rounded-[18px] border border-white/80 bg-white/85 px-4 py-3.5 text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-pink-300 focus:bg-white focus:shadow-[0_0_0_4px_rgba(244,114,182,0.12)]"
                  />
                </div>

                {/* 기존 저금통 테마 선택은 이후 복구할 수 있도록 남겨둔다.
                <div
                  className="rounded-[22px] transition"
                >
                  <label className="mb-2 flex items-center gap-2 text-sm font-black text-slate-700">
                    <span className="text-base">
                      🎨
                    </span>

                    테마
                  </label>

                  <select
                    name="theme"
                    value={form.theme}
                    onChange={handleChange}
                    className="w-full rounded-[18px] border border-white/80 bg-white/85 px-4 py-3.5 text-slate-800 shadow-sm outline-none transition focus:border-pink-300 focus:bg-white focus:shadow-[0_0_0_4px_rgba(244,114,182,0.12)]"
                  >
                    <option value="SPRING">
                      {THEME_LABEL.SPRING}
                    </option>

                    <option value="SUMMER">
                      {THEME_LABEL.SUMMER}
                    </option>

                    <option value="AUTUMN">
                      {THEME_LABEL.AUTUMN}
                    </option>

                    <option value="WINTER">
                      {THEME_LABEL.WINTER}
                    </option>

                    <option value="LAVENDER">
                      {THEME_LABEL.LAVENDER}
                    </option>

                    <option value="DEW">
                      {THEME_LABEL.DEW}
                    </option>

                    <option value="SAND">
                      {THEME_LABEL.SAND}
                    </option>

                    <option value="MOONLIGHT">
                      {THEME_LABEL.MOONLIGHT}
                    </option>
                  </select>

                  <p className="mt-2 text-xs font-medium leading-5 text-slate-500">
                    테마를 변경하면 오른쪽 미리보기의 색상과 저금통 장식도 함께 바뀌어요.
                  </p>
                </div>
                */}

                {/* 최대 인원 */}
                <div
                  className="rounded-[22px] transition"
                >
                  <label className="mb-2 flex items-center gap-2 text-sm font-black text-slate-700">
                    <span className="text-base">
                      👥
                    </span>

                    최대 인원
                  </label>

                  <input
                    type="number"
                    name="maxMembers"
                    value={form.maxMembers}
                    onChange={handleChange}
                    min={2}
                    max={50}
                    className="w-full rounded-[18px] border border-white/80 bg-white/85 px-4 py-3.5 text-slate-800 shadow-sm outline-none transition focus:border-pink-300 focus:bg-white focus:shadow-[0_0_0_4px_rgba(244,114,182,0.12)]"
                    required
                  />

                  <p className="mt-2 text-xs font-medium leading-5 text-slate-500">
                    방장을 포함해 최소 2명부터 최대 50명까지 함께할 수 있어요.
                  </p>
                </div>

                {/* 오픈 날짜 */}
                <div
                  className="rounded-[22px] transition md:col-span-2"
                >
                  <label htmlFor="jar-create-open-at" className="mb-2 flex items-center gap-2 text-sm font-black text-slate-700">
                    <span className="text-base">
                      📅
                    </span>

                    오픈 날짜와 시간 (한국 시간)
                  </label>

                  <input
                    id="jar-create-open-at"
                    type="datetime-local"
                    name="openAt"
                    value={form.openAt}
                    onChange={handleChange}
                    className="w-full rounded-[18px] border border-white/80 bg-white/85 px-4 py-3.5 text-slate-800 shadow-sm outline-none transition focus:border-pink-300 focus:bg-white focus:shadow-[0_0_0_4px_rgba(244,114,182,0.12)]"
                    required
                  />

                  <p className="mt-2 text-xs font-medium leading-5 text-slate-500">
                    설정한 날짜가 되면 저금통이 열리고 담아둔 추억을 확인할 수 있어요.
                  </p>
                </div>
              </div>

              <JarSceneryPicker value={scenery} onChange={setScenery} disabled={loading} />

              {/* 저금통 만들기 버튼 */}
              <div className="mt-8 flex justify-end">
                <motion.button
                  data-hover-feedback="custom"
                  type="submit"
                  disabled={loading}
                  whileHover={{
                    scale: loading ? 1 : 1.03,
                  }}
                  whileTap={{
                    scale: loading ? 1 : 0.97,
                  }}
                  className="rounded-2xl bg-gradient-to-r from-pink-500 to-orange-400 px-7 py-3.5 text-sm font-black text-white shadow-[0_10px_22px_rgba(244,114,89,0.30)] transition disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading
                    ? "만드는 중..."
                    : "저금통 만들기"}
                </motion.button>
              </div>
            </form>
          </div>
        </section>
  </>;

  return (
    <>
      {loading && <CreationExperience theme={form.theme} name={form.name} sceneryId={scenery} />}

      <div className="relative min-h-[calc(100vh-64px)] px-6 py-10 sm:min-h-[calc(100vh-80px)]">
      <MemoryJarPageBackground />
      <div className="relative mx-auto max-w-6xl">
        <Link to="/jars/new" className="inline-block text-sm font-bold text-emerald-900 hover:underline">← 만들기 방식 다시 선택</Link>
        {initialTemplate ? (
          <div className="mt-4 grid items-start gap-6 lg:grid-cols-[2fr_3fr]">
            <div className="lg:sticky lg:top-24">
              <JarPreview template={selectedTemplate} form={form} scenery={scenery} />
            </div>
            {formSection}
          </div>
        ) : <>
        <CatalogCategories classic />
        {/* 선택 카드 + 큰 미리보기 */}
        <section className="grid gap-8 xl:grid-cols-[1fr_1.1fr]">
          {/* 왼쪽 카드 목록 */}
          <div>
            {/* 왼쪽 저금통 선택 목록 */}
            <div
              className="rounded-[26px] transition"
            >
              <h2 className="text-3xl font-black text-slate-800">
                어떤 저금통을 만들고 싶어요?
              </h2>

              <p className="mt-2 text-base text-slate-500">
                8가지 테마 중 하나를 고르면 그에 맞는 저금통이 바로 보여요.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {JAR_TEMPLATES.map((template) => {
                const isSelected = form.theme === template.values.theme;

                // 지금 카드(theme)에 맞는 선택 색상 세트
                const templateCardStyle = getTemplateCardStyle(template.values.theme);
                return (
                  <motion.button
                    data-hover-feedback="custom"
                    key={template.id}
                    type="button"
                    onClick={() => handleTemplateClick(template)}
                    whileHover={{ y: -4, scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    className={`min-h-[138px] rounded-[18px] border p-4 text-left shadow-sm transition ${
                      isSelected ? "" : "border-[#ece7e1] bg-white"
                    }`}
                    style={isSelected ? templateCardStyle.cardStyle : undefined}
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <div className="text-2xl">{template.emoji}</div>

                      {isSelected && (
                        <span
                          className="rounded-full px-3 py-1 text-xs font-extrabold"
                          style={templateCardStyle.badgeStyle}
                        >
                          선택됨
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-black text-slate-800">{template.title}</h3>
                    <p className="mt-1.5 text-xs leading-5 text-slate-600">
                      {template.summary}
                    </p>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* 오른쪽 저금통 미리보기 정렬 영역 */}
          <div
            /*
             * 왼쪽의 "어떤 저금통을 만들고 싶어요?" 제목과 설명만큼
             * 공간을 위에 만들어서,
             *
             * 오른쪽 미리보기가 제목 위치가 아니라
             * 실제 8가지 테마 카드가 시작하는 높이에 맞춰지도록 한다.
             *
             * xl 이상 화면에서만 92px을 내려주기 때문에
             * 모바일/태블릿의 세로 배치는 그대로 유지된다.
             */
            className="h-full xl:pt-[92px]"
          >
            {/* 오른쪽 저금통 미리보기 */}
            <div
              className="h-full rounded-[28px] transition"
            >
              <JarPreview
                template={selectedTemplate}
                form={form}
                scenery={scenery}
              />
            </div>
          </div>
        </section>

        <div className="mt-10">{formSection}</div>
        </>}
      </div>
    </div>
    </>
  );
}
