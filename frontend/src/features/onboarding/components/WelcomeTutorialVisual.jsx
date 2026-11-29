// src/features/onboarding/components/WelcomeTutorialVisual.jsx

import DefaultJarArtwork, {
  SPRING_PREVIEW_PRESET,
  SpringJarAccents,
} from "../../jarDesign/components/DefaultJarArtwork";
import NoteIntoJarIcon from "../../../components/icons/NoteIntoJarIcon";
import MemoryDrawNoteIcon from "../../../components/icons/MemoryDrawNoteIcon";

// 실제 봄 테마의 모양을 사용하고 환영 카드의 종이색에 맞춰 뚜껑과 유리만 조정한다.
const WELCOME_JAR_PRESET = {
  ...SPRING_PREVIEW_PRESET,
  lidStyle: { background: "linear-gradient(90deg, #82916e, #b5a178)" },
  jarBodyStyle: {
    background: "linear-gradient(180deg, #fffdf5, #f4e9ce)",
    border: "4px solid #ffffffe6",
    boxShadow: "0 20px 40px #a48d602e",
  },
};

/** 환영 안내 단계마다 저금통과 쪽지 그림을 보여준다. */
export default function WelcomeTutorialVisual({
  visualKey,
}) {
  if (visualKey === "JAR") {
    return (
      <div className="relative grid h-[158px] place-items-center sm:h-[195px]" aria-hidden="true">
        <div className="absolute h-32 w-44 rounded-full bg-[#e5ead4] blur-2xl sm:h-36 sm:w-52" />
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 scale-[.48] sm:scale-[.58]">
          <DefaultJarArtwork preset={WELCOME_JAR_PRESET}>
            <SpringJarAccents />
          </DefaultJarArtwork>
        </div>
      </div>
    );
  }

  /*
   * 두 번째 단계:
   * 쪽지가 저금통 안으로 들어가는 그림을 보여준다.
   */
  if (visualKey === "NOTE_INTO_JAR") {
    return (
      <div className="flex h-[158px] sm:h-[195px] items-center justify-center overflow-hidden" aria-hidden="true">
        <NoteIntoJarIcon
          sizeClass="h-36 w-full max-w-[320px] sm:h-44"
          withShadow
        />
      </div>
    );
  }

  /*
   * 세 번째 단계:
   * 약속한 날 다시 꺼내보는 접힌 추억 쪽지를 보여준다.
   */
  return (
    <div className="relative flex h-[158px] sm:h-[195px] items-center justify-center overflow-hidden" aria-hidden="true">
      {/* 쪽지 뒤쪽의 은은한 배경 빛 */}
      <div className="absolute h-36 w-36 rounded-full bg-[#efe0be] blur-2xl" />

      <div className="relative">
        <MemoryDrawNoteIcon
          sizeClass="h-36 w-36 md:h-40 md:w-40"
          withShadow
          withDecorations
        />

        {/* 다시 만나는 순간을 표현하는 작은 반짝임 */}
        <span className="absolute -left-2 top-5 text-xl">
          ✦
        </span>

        <span className="absolute -right-3 top-12 text-lg">
          ✧
        </span>
      </div>
    </div>
  );
}