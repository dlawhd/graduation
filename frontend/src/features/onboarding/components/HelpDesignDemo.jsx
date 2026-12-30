// 사용법 안내에서 실제 저장 없이 디자인 도구를 연습하게 한다.
import { useEffect, useState } from "react";
import { basicBodyOutline, customJarBody } from "../../jarDesign/customJarBody.mjs";
import JarDesignCanvas from "../../jarDesign/components/JarDesignCanvas";
import DrawingScope, { useWholeDrawing } from "../../jarDesign/components/DrawingScope";
import CutoutEditor from "../../jarDesign/components/CutoutEditor";
import SlotEditor from "../../jarDesign/components/SlotEditor";
import JarDesignImage from "../../jarDesign/components/JarDesignImage";
import { OnboardingContext } from "../OnboardingProvider";
import { tips } from "./FieldLetter";
import "../../jarDesign/bodyWorkshop.css";
import "./helpDesignDemo.css";

const flower = "/images/ai-styles/cute-2d.webp";
const frame = basicBodyOutline("ROUND", "#df936e");
const flowerDraft = { selectedDesignType: "ORIGINAL" };
const bearDraft = { selectedDesignType: "BODY_ONLY", bodyStyle: "BEAR" };

/** 실제 그림판의 닫힌 테두리 판정을 사용한다. 미리보기를 보는 동안에도 그리기 이력을 유지한다. */
function DrawingPractice() {
  const [body, setBody] = useState(null);
  const [working, setWorking] = useState(false);
  const [preview, setPreview] = useState(false);
  const ready = !working && Boolean(customJarBody(body));
  const status = working ? "손을 떼면 모양을 확인해요." : ready
    ? "테두리가 이어졌어요. ‘틀 선택하기’를 눌러 보세요."
    : "끝이 이어지도록 크게 그려 보세요.";
  return <>
    <div hidden={preview}>
      <JarDesignCanvas purpose="BODY" workshopLayout bodyValue={body} bodyStatus={status}
        onBodyChange={setBody} onWorkingChange={setWorking} />
      <button type="button" className="practice-action" disabled={!ready} onClick={() => setPreview(true)}>틀 선택하기</button>
    </div>
    {preview && <>
      <div className="practice-viewer">
        <JarDesignImage bodyStyle="CUSTOM" customBody={body} alt="직접 만든 틀 미리보기" allow3D />
      </div>
      <button className="practice-action" type="button" autoFocus onClick={() => setPreview(false)}>틀 수정하기</button>
    </>}
  </>;
}

/** 스타일 예시 그림과 연습용 틀만 브라우저에서 합성한다. AI 생성이나 업로드는 하지 않는다. */
function ScopePractice() {
  const [mode, setMode] = useState("whole");
  const [source, setSource] = useState(null);
  const [failed, setFailed] = useState(false);
  const composite = useWholeDrawing(source ? frame : null, source, "UPLOAD");
  // 조회 대상이 바뀌거나 화면을 닫으면 이전 요청을 취소한다.
  useEffect(() => {
    const controller = new AbortController();
    fetch(flower, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("예시 그림을 불러오지 못했어요.");
        return response.blob();
      })
      .then(file => { if (!controller.signal.aborted) setSource(file); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);
  if (failed || composite?.error) return <p role="alert">예시 그림을 불러오지 못했어요. 창을 닫고 다시 열어 주세요.</p>;
  if (!composite) return <p role="status">예시 그림을 준비하고 있어요…</p>;
  return <DrawingScope practice body={frame} source={flower} composite={composite} value={mode} onChange={setMode} />;
}

const instructions = {
  draw: tips.draw[1],
  scope: "세 가지 방법을 눌러 빛나는 부분을 비교해 보세요. 연습할 때는 AI가 실행되지 않아요.",
  cut: "꽃을 둘러 그려 배경을 지워 보세요. ‘완성될 모습’에서 결과를 확인할 수 있어요.",
  slot: tips.slot[1],
  turn: "‘3D로 보기’를 누른 뒤 " + tips.turn[1],
};

/** 연습 화면은 실제 제작 데이터와 분리하고, 도구의 첫 방문 안내도 읽음으로 바꾸지 않는다. */
export default function HelpDesignDemo({ topic }) {
  return <OnboardingContext.Provider value={null}>
    <div className="help-design-demo" data-topic={topic} key={topic}>
      <p id="practice-tip">{instructions[topic]}</p>
      {topic === "draw" && <DrawingPractice />}
      {topic === "scope" && <ScopePractice />}
      {topic === "cut" && <CutoutEditor practice draft={flowerDraft} previewUrl={flower} />}
      {topic === "slot" && <SlotEditor practice draft={bearDraft} />}
      {topic === "turn" && <div className="practice-viewer">
        <JarDesignImage bodyStyle={bearDraft.bodyStyle} fillEmptyBody allow3D showDefaultSlot alt="돌려 볼 곰 저금통" />
      </div>}
    </div>
  </OnboardingContext.Provider>;
}
