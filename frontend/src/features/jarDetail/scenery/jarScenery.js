// 배경 종류별 풍경 정보와 표시 설정을 찾는다.
import reedlake from "./reed-lake.webp";
import reedlakeThumb from "./thumbnails/reed-lake.webp";
import maple from "./maple.webp";
import mapleThumb from "./thumbnails/maple.webp";
import tea from "./tea.webp";
import teaThumb from "./thumbnails/tea.webp";
import lavender from "./lavender.webp";
import lavenderThumb from "./thumbnails/lavender.webp";
import coast from "./coast.webp";
import coastThumb from "./thumbnails/coast.webp";
import bamboo from "./bamboo.webp";
import bambooThumb from "./thumbnails/bamboo.webp";
import hydrangea from "./hydrangea.webp";
import hydrangeaThumb from "./thumbnails/hydrangea.webp";
import snow from "./snow.webp";
import snowThumb from "./thumbnails/snow.webp";
import desert from "./desert.webp";
import desertThumb from "./thumbnails/desert.webp";
import town from "./town.webp";
import townThumb from "./thumbnails/town.webp";

/** 각 풍경의 원본 그림, 저금통이 놓일 지점, 화면별 크롭 위치와 버튼 색을 담는다. */
export const JAR_SCENERY = [
  { id: "REED_LAKE", label: "갈대 호수", image: reedlake, preview: reedlakeThumb, anchor: [0.634, 0.701], desktop: 0.6, phone: 0.8, primary: "#235744", surface: "#fffaF1" },
  { id: "MAPLE_HANOK", label: "단풍 한옥", image: maple, preview: mapleThumb, anchor: [0.62, 0.827], desktop: 0.6, phone: 0.7, primary: "#923C30", surface: "#FFF4DF" },
  { id: "TEA_FIELDS", label: "차밭", image: tea, preview: teaThumb, anchor: [0.655, 0.716], desktop: 0.6, phone: 0.8, primary: "#315C42", surface: "#EEF3E6" },
  { id: "LAVENDER_HILL", label: "라벤더 언덕", image: lavender, preview: lavenderThumb, anchor: [0.635, 0.75], desktop: 0.61, phone: 0.73, primary: "#634A83", surface: "#F3EDF8" },
  { id: "COAST", label: "바닷가", image: coast, preview: coastThumb, anchor: [0.545, 0.736], desktop: 0.54, phone: 0.48, primary: "#203D57", surface: "#F5EEE1" },
  { id: "BAMBOO_GROVE", label: "대나무숲", image: bamboo, preview: bambooThumb, anchor: [0.595, 0.704], desktop: 0.58, phone: 0.66, primary: "#36583C", surface: "#F1F4DF" },
  { id: "HYDRANGEA_GREENHOUSE", label: "수국 온실", image: hydrangea, preview: hydrangeaThumb, anchor: [0.633, 0.789], desktop: 0.6, phone: 0.78, primary: "#485680", surface: "#EEF1FA" },
  { id: "AURORA_SNOWFIELD", label: "오로라 설원", image: snow, preview: snowThumb, anchor: [0.575, 0.742], desktop: 0.56, phone: 0.63, primary: "#BDEAD9", surface: "#202E4C", night: true },
  { id: "RED_DUNES", label: "붉은 모래 언덕", image: desert, preview: desertThumb, anchor: [0.55, 0.72], desktop: 0.56, phone: 0.45, primary: "#EAB487", surface: "#432D44", night: true },
  { id: "RAINY_ALLEY", label: "비 개인 골목", image: town, preview: townThumb, anchor: [0.592, 0.747], desktop: 0.54, phone: 0.62, primary: "#F0C46F", surface: "#24363A", night: true },
];

export const DEFAULT_JAR_SCENERY = JAR_SCENERY[0].id;

// 저장한 배경 식별자로 풍경 설정을 찾는다.
export function findJarScenery(id) {
  return JAR_SCENERY.find((scenery) => scenery.id === id);
}
