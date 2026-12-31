// 클래식 테마별 입자와 움직임을 생성 화면의 미리보기에만 적용한다.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import JarSceneryPreview from "./JarSceneryPreview";
import DefaultJarArtwork from "./DefaultJarArtwork";
import { getVisualPreset } from "../classicJarThemes";
import SpringParticleIcon from "../../../components/icons/SpringParticleIcon";
import SummerParticleIcon from "../../../components/icons/SummerParticleIcon";
import AutumnParticleIcon from "../../../components/icons/AutumnParticleIcon";
import WinterParticleIcon from "../../../components/icons/WinterParticleIcon";
import LavenderParticleIcon from "../../../components/icons/LavenderParticleIcon";
import DewParticleIcon from "../../../components/icons/DewParticleIcon";
import SandParticleIcon from "../../../components/icons/SandParticleIcon";
import MoonlightParticleIcon from "../../../components/icons/MoonlightParticleIcon";
import { THEME_LABEL } from "../../jarDetail/constants/jarDetailLabels";

/*
 * getPreviewSnowballTheme 역할
 *
 * 저금통 만들기 미리보기 화면에서
 * 테마별로 어떤 장식이 떨어질지 정해주는 함수야.
 *
 * 쉽게 말하면:
 * - 봄이면 벚꽃
 * - 겨울이면 눈
 * - 여름이면 잎사귀
 * - 라벤더면 보라빛 반짝이
 * 를 골라주는 작은 사전이야.
 */
function getPreviewSnowballTheme(theme) {
  if (theme === "SPRING") {
    return {
      icons: [
        {
          type: "custom",
          render: (size) => (
            <SpringParticleIcon variant="petal" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <SpringParticleIcon variant="flower" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <SpringParticleIcon variant="heart" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <SpringParticleIcon variant="sparkle" size={size} />
          ),
        },
      ],
    };
  }

  if (theme === "WINTER") {
    return {
      icons: [
        {
          type: "custom",
          render: (size) => (
            <WinterParticleIcon variant="snowflake" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <WinterParticleIcon variant="ice" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <WinterParticleIcon variant="snowball" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <WinterParticleIcon variant="sparkle" size={size} />
          ),
        },
      ],
    };
  }

  if (theme === "SUMMER") {
    return {
      icons: [
        {
          type: "custom",
          render: (size) => (
            <SummerParticleIcon variant="leaf" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <SummerParticleIcon variant="sun" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <SummerParticleIcon variant="grass" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <SummerParticleIcon variant="sparkle" size={size} />
          ),
        },
      ],
    };
  }

  if (theme === "AUTUMN") {
    return {
      icons: [
        {
          type: "custom",
          render: (size) => (
            <AutumnParticleIcon variant="maple" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <AutumnParticleIcon variant="leaf" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <AutumnParticleIcon variant="chestnut" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <AutumnParticleIcon variant="sparkle" size={size} />
          ),
        },
      ],
    };
  }

  if (theme === "DEW") {
    return {
      icons: [
        {
          type: "custom",
          render: (size) => (
            <DewParticleIcon variant="drop" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <DewParticleIcon variant="bubble" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <DewParticleIcon variant="leaf" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <DewParticleIcon variant="sparkle" size={size} />
          ),
        },
      ],
    };
  }

 if (theme === "SAND") {
   return {
     icons: [
       {
         type: "custom",
         render: (size) => (
           <SandParticleIcon variant="shell" size={size} />
         ),
       },
       {
         type: "custom",
         render: (size) => (
           <SandParticleIcon variant="grain" size={size} />
         ),
       },
       {
         type: "custom",
         render: (size) => (
           <SandParticleIcon variant="starfish" size={size} />
         ),
       },
       {
         type: "custom",
         render: (size) => (
           <SandParticleIcon variant="sparkle" size={size} />
         ),
       },
     ],
   };
 }

  if (theme === "MOONLIGHT") {
    return {
      icons: [
        {
          type: "custom",
          render: (size) => (
            <MoonlightParticleIcon variant="moon" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <MoonlightParticleIcon variant="star" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <MoonlightParticleIcon variant="cloud" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <MoonlightParticleIcon variant="sparkle" size={size} />
          ),
        },
      ],
    };
  }

  if (theme === "LAVENDER") {
    return {
      icons: [
        {
          type: "custom",
          render: (size) => (
            <LavenderParticleIcon variant="lavender" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <LavenderParticleIcon variant="petal" size={size} />
          ),
        },
        {
          type: "custom",
          render: (size) => (
            <LavenderParticleIcon variant="sparkle" size={size} />
          ),
        },
      ],
    };
  }
}

/*
 * createPreviewSnowballParticles 역할
 *
 * 저금통 미리보기 안에서 자연스럽게 떨어질 장식 2~3개를 만든다.
 *
 * 중요한 점:
 * - 한 번에 많이 만들지 않는다.
 * - 조금씩 계속 추가해서 끊기지 않게 보이게 한다.
 */
function createPreviewSnowballParticles(theme, count = 2) {
  const snowballTheme = getPreviewSnowballTheme(theme);

  return Array.from({ length: count }, (_, index) => {
    const icon =
      snowballTheme.icons[
        Math.floor(Math.random() * snowballTheme.icons.length)
      ];

    const duration = 3.2 + Math.random() * 1.4;
    const delay = Math.random() * 0.35;

    return {
      id: `${Date.now()}-${index}-${Math.random()}`,
      icon,

      // 저금통 몸통 안쪽 위에서 시작
      left: 22 + Math.random() * 56,
      top: 8 + Math.random() * 18,

      // 너무 크지 않게 은은하게
      size: 20 + Math.random() * 8,

      // 좌우로 살짝 흔들리면서 아래로 떨어짐
      fallX: -26 + Math.random() * 52,
      fallY: 120 + Math.random() * 70,

      // 떨어지며 살짝 회전
      rotate: -100 + Math.random() * 200,

      duration,
      delay,

      // 이 시간이 지나면 이 파티클만 삭제
      lifetime: duration + delay + 0.35,
    };
  });
}

// ==============================
// 둥둥 떠다니는 장식
// ==============================
function FloatingIcon({ left, top, delay, children }) {
  return (
    <motion.div
      className="absolute text-[28px]"
      style={{ left: `${left}px`, top: `${top}px` }}
      animate={{ y: [0, -8, 0], rotate: [0, 3, -3, 0] }}
      transition={{
        duration: 3,
        repeat: Infinity,
        ease: "easeInOut",
        delay,
      }}
    >
      {children}
    </motion.div>
  );
}

// ==============================
// 실제 저금통 그림
// ==============================
/*
 * JarIllustration 역할
 *
 * 저금통 만들기 화면 오른쪽에 보이는
 * "미리보기 저금통 그림"을 담당하는 컴포넌트야.
 *
 * 이번에 추가한 기능:
 * - 사용자가 저금통을 만들기 전에
 * - 선택한 테마에 맞는 효과를 미리 볼 수 있다.
 * - 봄은 벚꽃, 겨울은 눈, 여름은 잎사귀, 라벤더는 보라빛 장식이 계속 살짝 떨어진다.
 *
 * 쉽게 말하면:
 * 상세 페이지에서 보던 스노우볼 효과를
 * 저금통 만들기 미리보기에도 살짝 보여주는 거야.
 */
function JarIllustration({ template, form }) {
  const preset = getVisualPreset(form.theme);

  // 미리보기 저금통 안에 현재 보이는 파티클 목록
  const [particles, setParticles] = useState([]);

  // 2~3개씩 계속 추가하는 interval 저장소
  const snowballIntervalRef = useRef(null);

  // 각각의 파티클을 나중에 삭제하는 타이머 저장소
  const particleRemoveTimerRefs = useRef([]);

  /*
   * 파티클을 2~3개씩 자연스럽게 추가하는 함수
   *
   * 한 번에 전부 지웠다가 다시 만드는 방식이 아니라,
   * 기존 파티클은 그대로 두고 새 파티클만 조금씩 추가한다.
   */
  function playPreviewSnowballEffect() {
    // 이번에 추가할 개수: 2개 또는 3개
    const nextCount = Math.random() > 0.55 ? 3 : 2;

    // 새 파티클 만들기
    const nextParticles = createPreviewSnowballParticles(
      form.theme,
      nextCount
    );

    // 기존 파티클에 새 파티클을 이어 붙인다.
    setParticles((prev) => {
      const merged = [...prev, ...nextParticles];

      // 너무 많이 쌓이면 복잡해지니까 최대 16개 정도만 유지한다.
      return merged.slice(-16);
    });

    // 각 파티클은 자기 애니메이션이 끝나면 혼자 사라진다.
    nextParticles.forEach((particle) => {
      const timerId = window.setTimeout(() => {
        setParticles((prev) =>
          prev.filter((item) => item.id !== particle.id)
        );
      }, particle.lifetime * 1000);

      particleRemoveTimerRefs.current.push(timerId);
    });
  }

  /*
   * 선택한 테마가 보이는 동안 계속 파티클을 흩날리게 한다.
   *
   * form.theme이 바뀌면:
   * - 기존 타이머를 정리하고
   * - 파티클도 비운 다음
   * - 새 테마에 맞는 장식으로 다시 시작한다.
   */
  useEffect(() => {
    // 테마가 바뀔 때 기존 파티클 먼저 비우기
    setParticles([]);

    // 처음 화면에 들어왔을 때 바로 한 번 보여주기
    playPreviewSnowballEffect();

    // 이후 계속 2~3개씩 자연스럽게 추가
    snowballIntervalRef.current = window.setInterval(() => {
      playPreviewSnowballEffect();
    }, 650);

    return () => {
      if (snowballIntervalRef.current) {
        window.clearInterval(snowballIntervalRef.current);
      }

      particleRemoveTimerRefs.current.forEach((timerId) => {
        window.clearTimeout(timerId);
      });

      particleRemoveTimerRefs.current = [];
    };
  }, [form.theme]);

  return (
    <div className="relative mx-auto mt-2 h-[300px] w-full max-w-[360px]">
      {/* 미리보기 저금통 안에서만 쓰는 파티클 애니메이션 */}
      <style>
        {`
          @keyframes previewJarParticleFall {
            0% {
              opacity: 0;
              transform: translate(0, -10px) rotate(0deg) scale(0.75);
            }

            12% {
              opacity: 0.9;
            }

            55% {
              opacity: 0.9;
            }

            100% {
              opacity: 0;
              transform:
                translate(var(--fall-x), var(--fall-y))
                rotate(var(--fall-rotate))
                scale(1);
            }
          }

          .preview-jar-particle {
            opacity: 0;
            transform: translate(0, -10px) rotate(0deg) scale(0.75);
            animation-name: previewJarParticleFall;
            animation-duration: var(--fall-duration);
            animation-delay: var(--fall-delay);
            animation-timing-function: ease-in-out;
            animation-fill-mode: both;
            will-change: transform, opacity;
          }
        `}
      </style>

      {/* 뒤쪽 빛 */}
      <motion.div
        className="absolute left-1/2 top-[110px] h-[220px] w-[220px] -translate-x-1/2 rounded-full blur-3xl"
        style={preset.glowStyle}
        animate={{ scale: [1, 1.08, 1] }}
        transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* 장식 아이콘 */}
      {preset.decor.map((item, index) => (
        <FloatingIcon
          key={`${item.emoji}-${index}`}
          left={item.left}
          top={item.top}
          delay={item.delay}
        >
          {item.emoji}
        </FloatingIcon>
      ))}

      {/* 저금통 전체 */}
      <motion.div
          className="absolute left-1/2 top-[25px] -translate-x-1/2"
        animate={{ y: [0, -10, 0] }}
        transition={{ duration: 3.1, repeat: Infinity, ease: "easeInOut" }}
      >
        <DefaultJarArtwork preset={preset}>
          {/* 자동으로 흩날리는 장식 */}
          {particles.map((particle) => (
            <span
              key={particle.id}
              className="preview-jar-particle absolute z-20 flex select-none items-center justify-center"
              style={{
                left: `${particle.left}%`,
                top: `${particle.top}%`,
                fontSize: `${particle.size}px`,
                "--fall-x": `${particle.fallX}px`,
                "--fall-y": `${particle.fallY}px`,
                "--fall-rotate": `${particle.rotate}deg`,
                "--fall-duration": `${particle.duration}s`,
                "--fall-delay": `${particle.delay}s`,
              }}
            >
              {typeof particle.icon === "string"
                ? particle.icon
                : particle.icon.type === "emoji"
                  ? particle.icon.value
                  : particle.icon.render(particle.size)}
            </span>
          ))}
        </DefaultJarArtwork>
      </motion.div>
    </div>
  );
}

// ==============================
// 오른쪽 큰 미리보기 카드
// ==============================
export default function JarPreview({ template, form, scenery }) {
  const preset = getVisualPreset(form.theme);

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={`${template.type}-${form.theme}-${form.openMode}-${form.lockLevel}-${form.maxMembers}`}
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -12, scale: 0.98 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="flex h-full min-h-[560px] flex-col rounded-[28px] border border-white/70 p-5 shadow-[0_18px_48px_rgba(15,23,42,0.10)]"
        style={scenery ? { backgroundColor: "white" } : preset.previewCardStyle}
      >
        {/* 뱃지 */}
        <div className="mb-4 flex flex-wrap gap-2">
          <span
            className="rounded-full px-3 py-1 text-xs font-extrabold"
            style={preset.badgeStyle}
          >
             {template.title}
          </span>

          <span
            className="rounded-full px-3 py-1 text-xs font-extrabold"
            style={preset.themeBadgeStyle}
          >
            {THEME_LABEL[form.theme]}
          </span>
        </div>

        {/* 제목/설명 */}
        <h3 className="text-[30px] font-black leading-tight text-slate-800">
          {form.name || template.previewTitle}
        </h3>

        <p className="mt-2 text-base leading-7 text-slate-600">
          {form.description || template.previewDesc}
        </p>

        {/* 작은 정보칩 */}
        <div className="mt-5 flex flex-wrap gap-2">
          <span className="rounded-full bg-white/85 px-3 py-1 text-xs font-bold text-slate-600 shadow-sm">
            {THEME_LABEL[form.theme]}
          </span>
          <span className="rounded-full bg-white/85 px-3 py-1 text-xs font-bold text-slate-600 shadow-sm">
            최대 {form.maxMembers}명
          </span>
        </div>

        {/* 저금통 그림 */}
        <JarSceneryPreview sceneryId={scenery}>
          <JarIllustration template={template} form={form} />
        </JarSceneryPreview>

        {/* 아래 설명 카드 */}
        <div className="mt-auto rounded-[20px] bg-white/88 p-4 shadow-[0_8px_24px_rgba(15,23,42,0.08)]">
          <div
            className="mb-2 h-1.5 w-14 rounded-full"
            style={{ backgroundColor: preset.accentLine }}
          />
          <p className="text-xl font-black text-slate-800">{template.previewTitle}</p>
          <p className="mt-2 text-base leading-7 text-slate-600">
            {template.previewDesc}
          </p>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
