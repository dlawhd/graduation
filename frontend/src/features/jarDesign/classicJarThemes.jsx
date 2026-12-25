// 선택 목록과 정보 입력 화면이 같은 테마 기본값과 저금통 원화를 사용한다.
import { SPRING_PREVIEW_PRESET } from "./components/DefaultJarArtwork";
import SandIcon from "../../components/icons/SandIcon";
import LavenderIcon from "../../components/icons/LavenderIcon";
import MoonlightIcon from "../../components/icons/MoonlightIcon";
import DewIcon from "../../components/icons/DewIcon";
import SpringIcon from "../../components/icons/SpringIcon";
import SummerIcon from "../../components/icons/SummerIcon";
import AutumnIcon from "../../components/icons/AutumnIcon";
import WinterIcon from "../../components/icons/WinterIcon";

// 8가지 저금통 템플릿
// ==============================
// 화면 배치 순서:
// 봄        여름
// 가을      겨울
// 라벤더    이슬
// 모래      달빛
export const JAR_TEMPLATES = [
  {
    id: 1,
    type: "SPRING",
    emoji: <SpringIcon size={64} />,
    title: "봄 저금통",
    summary: "벚꽃처럼 따뜻한 추억을 담아요.",
    previewTitle: "우리의 봄 저금통",
    previewDesc: "함께한 소중한 순간을 벚꽃처럼 하나씩 모아둘래요.",
    values: {
      name: "우리의 봄 저금통",
      description: "함께한 소중한 순간을 벚꽃처럼 하나씩 모아둘래요.",
      theme: "SPRING",
      maxMembers: 2,
      openAt: "",
      openMode: "ALL_AT_ONCE",
      lockLevel: "HIDDEN",
    },
  },
  {
    id: 2,
    type: "SUMMER",
    emoji: <SummerIcon size={64} />,
    title: "여름 저금통",
    summary: "햇살과 잎처럼 싱그러운 추억을 기록해요.",
    previewTitle: "여름빛 추억 저금통",
    previewDesc: "햇살 아래 반짝이는 초록빛 순간들을 담아봐요.",
    values: {
      name: "여름빛 추억 저금통",
      description: "햇살 아래 반짝이는 초록빛 순간들을 담아봐요.",
      theme: "SUMMER",
      maxMembers: 5,
      openAt: "",
      openMode: "ALL_AT_ONCE",
      lockLevel: "HIDDEN",
    },
  },
  {
    id: 3,
    type: "AUTUMN",
    emoji: <AutumnIcon size={64} />,
    title: "가을 저금통",
    summary: "노을빛 단풍처럼 따뜻한 순간을 모아요.",
    previewTitle: "가을빛 단풍 저금통",
    previewDesc: "주황빛과 분홍빛이 섞인 따뜻한 기억을 차곡차곡 담아봐요.",
    values: {
      name: "가을빛 단풍 저금통",
      description: "주황빛과 분홍빛이 섞인 따뜻한 기억을 차곡차곡 담아봐요.",
      theme: "AUTUMN",
      maxMembers: 4,
      openAt: "",
      openMode: "ALL_AT_ONCE",
      lockLevel: "HIDDEN",
    },
  },
  {
    id: 4,
    type: "WINTER",
    emoji: <WinterIcon size={64} />,
    title: "겨울 저금통",
    summary: "눈처럼 반짝이는 추억을 모아요.",
    previewTitle: "겨울눈 추억 저금통",
    previewDesc: "하얀 눈처럼 조용하고 반짝이는 이야기를 남겨봐요.",
    values: {
      name: "겨울눈 추억 저금통",
      description: "하얀 눈처럼 조용하고 반짝이는 이야기를 남겨봐요.",
      theme: "WINTER",
      maxMembers: 4,
      openAt: "",
      openMode: "DAILY_DRAW",
      lockLevel: "HIDDEN",
    },
  },
  {
    id: 5,
    type: "LAVENDER",
    emoji: <LavenderIcon size={64} />,
    title: "라벤더 저금통",
    summary: "보라빛 꽃밭처럼 차분한 추억을 담아요.",
    previewTitle: "라벤더 꽃밭 저금통",
    previewDesc: "은은한 보라빛 속에 조용히 간직하고 싶은 마음을 담아봐요.",
    values: {
      name: "라벤더 꽃밭 저금통",
      description: "은은한 보라빛 속에 조용히 간직하고 싶은 마음을 담아봐요.",
      theme: "LAVENDER",
      maxMembers: 2,
      openAt: "",
      openMode: "ALL_AT_ONCE",
      lockLevel: "HIDDEN",
    },
  },
  {
    id: 6,
    type: "DEW",
    emoji: <DewIcon size={64} />,
    title: "이슬 저금통",
    summary: "아침 이슬처럼 맑은 순간을 담아요.",
    previewTitle: "맑은 이슬 저금통",
    previewDesc: "투명한 물방울처럼 깨끗하고 소중한 순간들을 모아봐요.",
    values: {
      name: "맑은 이슬 저금통",
      description: "투명한 물방울처럼 깨끗하고 소중한 순간들을 모아봐요.",
      theme: "DEW",
      maxMembers: 4,
      openAt: "",
      openMode: "ALL_AT_ONCE",
      lockLevel: "HIDDEN",
    },
  },
  {
    id: 7,
    type: "SAND",
    emoji: <SandIcon size={64} />,
    title: "모래 저금통",
    summary: "모래알처럼 작은 순간들을 소중히 모아요.",
    previewTitle: "따뜻한 모래 저금통",
    previewDesc: "해변의 모래알처럼 반짝이는 기억을 하나씩 담아봐요.",
    values: {
      name: "따뜻한 모래 저금통",
      description: "해변의 모래알처럼 반짝이는 기억을 하나씩 담아봐요.",
      theme: "SAND",
      maxMembers: 4,
      openAt: "",
      openMode: "DAILY_DRAW",
      lockLevel: "HIDDEN",
    },
  },
  {
    id: 8,
    type: "MOONLIGHT",
    emoji: <MoonlightIcon size={64} />,
    title: "달빛 저금통",
    summary: "밤하늘 달빛처럼 은은한 추억을 담아요.",
    previewTitle: "달빛 밤하늘 저금통",
    previewDesc: "남색 밤하늘과 은빛 달빛 아래 조용히 빛나는 추억을 모아봐요.",
    values: {
      name: "달빛 밤하늘 저금통",
      description: "남색 밤하늘과 은빛 달빛 아래 조용히 빛나는 추억을 모아봐요.",
      theme: "MOONLIGHT",
      maxMembers: 2,
      openAt: "",
      openMode: "ALL_AT_ONCE",
      lockLevel: "HIDDEN",
    },
  },
];

// ==============================
// 타입별 색/배경/저금통 스타일
// ==============================
// 저금통 theme 값만 보고 오른쪽 미리보기 카드, 저금통 뚜껑, 몸통 색을 정해주는 함수야.
export function getVisualPreset(theme) {
  // 봄 테마: 벚꽃, 분홍
  if (theme === "SPRING") return SPRING_PREVIEW_PRESET;

  // 여름 테마: 햇살, 잎, 초록
  if (theme === "SUMMER") {
    return {
      previewCardStyle: {
        background:
          "linear-gradient(135deg, #eefbf5 0%, #f7fff8 45%, #fffceb 100%)",
      },
      badgeStyle: {
        backgroundColor: "#edfdf3",
        color: "#2d9152",
      },
      themeBadgeStyle: {
        backgroundColor: "#fff7e5",
        color: "#f39a2c",
      },
      glowStyle: {
        background:
          "radial-gradient(circle, rgba(127,214,120,0.28) 0%, rgba(127,214,120,0.06) 65%, rgba(127,214,120,0) 100%)",
      },
      lidStyle: {
        background: "linear-gradient(90deg, #43d3c0 0%, #b8df3c 100%)",
      },
      jarBodyStyle: {
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.88) 0%, rgba(242,255,246,0.92) 55%, rgba(255,251,230,0.96) 100%)",
        border: "4px solid rgba(255,255,255,0.8)",
        boxShadow: "0 24px 45px rgba(100, 182, 118, 0.18)",
      },
      labelPillStyle: {
        backgroundColor: "rgba(255,255,255,0.92)",
        color: "#4f5b4e",
      },
      centerEmoji: <SummerIcon size={64} />,
      decor: [],
      accentLine: "#4fc26d",
    };
  }

  // 가을 테마: 노을빛 단풍, 주황/분홍
  if (theme === "AUTUMN") {
    return {
      previewCardStyle: {
        background:
          "linear-gradient(135deg, #fff7ed 0%, #fff1e8 45%, #ffe4e6 100%)",
      },
      badgeStyle: {
        backgroundColor: "#ffedd5",
        color: "#c2410c",
      },
      themeBadgeStyle: {
        backgroundColor: "#ffe4e6",
        color: "#be123c",
      },
      glowStyle: {
        background:
          "radial-gradient(circle, rgba(249,115,22,0.30) 0%, rgba(244,63,94,0.07) 65%, rgba(249,115,22,0) 100%)",
      },
      lidStyle: {
        background: "linear-gradient(90deg, #f97316 0%, #fb7185 100%)",
      },
      jarBodyStyle: {
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.9) 0%, rgba(255,247,237,0.94) 55%, rgba(255,228,230,0.96) 100%)",
        border: "4px solid rgba(255,255,255,0.8)",
        boxShadow: "0 24px 45px rgba(249, 115, 22, 0.20)",
      },
      labelPillStyle: {
        backgroundColor: "rgba(255,255,255,0.92)",
        color: "#7c2d12",
      },
      centerEmoji: <AutumnIcon size={64} />,
      decor: [],
      accentLine: "#f97316",
    };
  }

  // 겨울 테마: 눈, 파랑/하양
  if (theme === "WINTER") {
    return {
      previewCardStyle: {
        background:
          "linear-gradient(135deg, #effbff 0%, #f4faff 45%, #eef2ff 100%)",
      },
      badgeStyle: {
        backgroundColor: "#ebfbff",
        color: "#1482b8",
      },
      themeBadgeStyle: {
        backgroundColor: "#eff6ff",
        color: "#4c74d9",
      },
      glowStyle: {
        background:
          "radial-gradient(circle, rgba(78,194,255,0.30) 0%, rgba(78,194,255,0.06) 65%, rgba(78,194,255,0) 100%)",
      },
      lidStyle: {
        background: "linear-gradient(90deg, #34c7ff 0%, #4f75ff 100%)",
      },
      jarBodyStyle: {
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.88) 0%, rgba(243,251,255,0.92) 55%, rgba(238,244,255,0.96) 100%)",
        border: "4px solid rgba(255,255,255,0.8)",
        boxShadow: "0 24px 45px rgba(79, 117, 255, 0.18)",
      },
      labelPillStyle: {
        backgroundColor: "rgba(255,255,255,0.92)",
        color: "#4b5f77",
      },
      centerEmoji: <WinterIcon size={64} />,
      decor: [],
      accentLine: "#5cb9ff",
    };
  }

  // 이슬 테마: 아침 물방울, 민트/연하늘
  if (theme === "DEW") {
    return {
      previewCardStyle: {
        background:
          "linear-gradient(135deg, #ecfeff 0%, #f0fdfa 45%, #eff6ff 100%)",
      },
      badgeStyle: {
        backgroundColor: "#ccfbf1",
        color: "#0f766e",
      },
      themeBadgeStyle: {
        backgroundColor: "#e0f2fe",
        color: "#0369a1",
      },
      glowStyle: {
        background:
          "radial-gradient(circle, rgba(45,212,191,0.28) 0%, rgba(125,211,252,0.07) 65%, rgba(45,212,191,0) 100%)",
      },
      lidStyle: {
        background: "linear-gradient(90deg, #2dd4bf 0%, #7dd3fc 100%)",
      },
      jarBodyStyle: {
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.9) 0%, rgba(240,253,250,0.94) 55%, rgba(224,242,254,0.96) 100%)",
        border: "4px solid rgba(255,255,255,0.8)",
        boxShadow: "0 24px 45px rgba(45, 212, 191, 0.18)",
      },
      labelPillStyle: {
        backgroundColor: "rgba(255,255,255,0.92)",
        color: "#155e75",
      },
      centerEmoji: <DewIcon size={64} />,
      decor: [],
      accentLine: "#2dd4bf",
    };
  }

  // 모래 테마: 해변/사막, 베이지
  if (theme === "SAND") {
    return {
      previewCardStyle: {
        background:
          "linear-gradient(135deg, #fffbeb 0%, #fef3c7 45%, #fff7ed 100%)",
      },
      badgeStyle: {
        backgroundColor: "#fef3c7",
        color: "#92400e",
      },
      themeBadgeStyle: {
        backgroundColor: "#ffedd5",
        color: "#9a3412",
      },
      glowStyle: {
        background:
          "radial-gradient(circle, rgba(245,158,11,0.25) 0%, rgba(251,191,36,0.07) 65%, rgba(245,158,11,0) 100%)",
      },
      lidStyle: {
        background: "linear-gradient(90deg, #d97706 0%, #fbbf24 100%)",
      },
      jarBodyStyle: {
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.9) 0%, rgba(255,251,235,0.94) 55%, rgba(254,243,199,0.96) 100%)",
        border: "4px solid rgba(255,255,255,0.8)",
        boxShadow: "0 24px 45px rgba(217, 119, 6, 0.16)",
      },
      labelPillStyle: {
        backgroundColor: "rgba(255,255,255,0.92)",
        color: "#78350f",
      },
      centerEmoji: <SandIcon size={64} />,
      decor: [],
      accentLine: "#d97706",
    };
  }

  // 달빛 테마: 밤하늘, 남색/은색
  if (theme === "MOONLIGHT") {
    return {
      previewCardStyle: {
        background:
          "linear-gradient(135deg, #eef2ff 0%, #f8fafc 45%, #e0e7ff 100%)",
      },
      badgeStyle: {
        backgroundColor: "#e0e7ff",
        color: "#3730a3",
      },
      themeBadgeStyle: {
        backgroundColor: "#f8fafc",
        color: "#334155",
      },
      glowStyle: {
        background:
          "radial-gradient(circle, rgba(129,140,248,0.32) 0%, rgba(148,163,184,0.08) 65%, rgba(129,140,248,0) 100%)",
      },
      lidStyle: {
        background: "linear-gradient(90deg, #312e81 0%, #94a3b8 100%)",
      },
      jarBodyStyle: {
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.9) 0%, rgba(238,242,255,0.94) 55%, rgba(226,232,240,0.96) 100%)",
        border: "4px solid rgba(255,255,255,0.8)",
        boxShadow: "0 24px 45px rgba(49, 46, 129, 0.20)",
      },
      labelPillStyle: {
        backgroundColor: "rgba(255,255,255,0.92)",
        color: "#312e81",
      },
      centerEmoji: <MoonlightIcon size={64} />,
      decor: [],
      accentLine: "#6366f1",
    };
  }

  // 라벤더 테마: 꽃밭, 보라
  return {
    previewCardStyle: {
      background:
        "linear-gradient(135deg, #f4f1ff 0%, #f8f5ff 45%, #fbf7ff 100%)",
    },
    badgeStyle: {
      backgroundColor: "#f4efff",
      color: "#7b55e8",
    },
    themeBadgeStyle: {
      backgroundColor: "#fff4fb",
      color: "#d45be6",
    },
    glowStyle: {
      background:
        "radial-gradient(circle, rgba(155,115,255,0.28) 0%, rgba(155,115,255,0.06) 65%, rgba(155,115,255,0) 100%)",
    },
    lidStyle: {
      background: "linear-gradient(90deg, #8f62ff 0%, #e068d8 100%)",
    },
    jarBodyStyle: {
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.88) 0%, rgba(248,244,255,0.92) 55%, rgba(252,245,255,0.96) 100%)",
      border: "4px solid rgba(255,255,255,0.8)",
      boxShadow: "0 24px 45px rgba(155, 115, 255, 0.20)",
    },
    labelPillStyle: {
      backgroundColor: "rgba(255,255,255,0.92)",
      color: "#605177",
    },
    centerEmoji: <LavenderIcon size={64} />,
    decor: [],
    accentLine: "#8d69ff",
  };
}

// ==============================
