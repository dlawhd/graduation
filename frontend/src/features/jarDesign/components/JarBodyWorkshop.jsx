// 저금통 외형을 만드는 도구와 제작 상태를 연결한다.
import FieldLetter from "../../onboarding/components/FieldLetter";
import { useState } from "react";
import { customJarBody } from "../customJarBody.mjs";
import CustomJarBodyArtwork from "./CustomJarBodyArtwork";
import JarBodyFinish from "./JarBodyFinish";
import JarDesignCanvas from "./JarDesignCanvas";
import CustomJarBodyViewer from "./CustomJarBodyViewer";
import "../bodyWorkshop.css";

/** 틀 그림판의 원본 색과 꾸밈을 유지하고 사진 그림판과 분리해 편집한다. */
export default function JarBodyWorkshop({ value, onChange, onAddImage, onUseBody, disabled=false, previewUrl="", initialCanvas = null, onSnapshot }) {
  const [choosingFinish, setChoosingFinish] = useState(false);
  const [working,setWorking]=useState(false);
  const locked=disabled || working;
  const outline=value || {points:[],color:"#d7e9df"},body=customJarBody(outline);
  const bodyStatus = working ? "그리는 중이에요. 손을 떼면 미리보기에 반영돼요."
    : body ? "✓ 틀이 완성되었어요. 다음 단계로 갈 수 있어요."
    : "모양을 그리거나 도형에서 기본 틀을 골라주세요.";
  return <section aria-label="저금통 틀 공방" className="body-workshop mt-6">
    <h2 className="sr-only">저금통 틀 만들기 작업 공간</h2>
    {choosingFinish && body && <JarBodyFinish body={outline} disabled={disabled} onBack={() => setChoosingFinish(false)} onAddImage={onAddImage} onUseBody={onUseBody} />}
    <div hidden={choosingFinish && Boolean(body)}>
    <FieldLetter topic="draw">{body ? "테두리가 이어졌어요. 더 꾸미거나 ‘틀 선택하기’를 눌러 다음으로 가세요." : null}</FieldLetter>
    <div className="studio-workspace">
      <div className="studio-editor min-w-0">
        {/* 기존 사진 그림판을 재사용하되 픽셀 원본과 틀 좌표는 별도로 보관한다. */}
        <JarDesignCanvas purpose="BODY" initialCanvas={initialCanvas} onSnapshot={onSnapshot} workshopLayout bodyValue={value}
          bodyStatus={bodyStatus} onBodyChange={onChange} onWorkingChange={setWorking} disabled={disabled} onConfirm={() => setChoosingFinish(true)}/>
      </div>
      <aside className="studio-preview flex flex-col rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-base font-black text-slate-800">틀 미리보기</h3>
        <div className="mt-4 aspect-square rounded-2xl bg-white">
          {body ? (
            <CustomJarBodyViewer customBody={outline} imageUrl={previewUrl} outlineOnly disabled={locked}>
              <CustomJarBodyArtwork customBody={outline} imageUrl={previewUrl} outlineOnly alt="직접 만든 틀 미리보기" />
            </CustomJarBodyViewer>
          ) : (
            <div className="flex h-full items-center justify-center px-5 text-center text-sm leading-7 text-stone-400">모양을 만들면<br />여기에 함께 보여요.</div>
          )}
        </div>
        <p className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs leading-6 text-slate-600">
          {previewUrl ? "다음 화면에서 사진을 담거나 틀만 사용할 수 있어요." : "틀에 색을 입히거나 사진과 그림을 담아 보세요."}
        </p>
        <details className="mt-3 text-xs leading-6 text-slate-500">
          <summary className="cursor-pointer font-bold">3D 미리보기 안내</summary>
          <p>틀에 두께를 붙여 돌려볼 수 있어요. 사진 속 인물을 입체로 만드는 기능은 아니에요.</p>
        </details>
        <div className="mt-auto pt-4">
          <button type="button" disabled={locked || !body} onClick={() => setChoosingFinish(true)} className="min-h-12 w-full rounded-2xl bg-[#315e49] px-3 font-bold text-white transition enabled:hover:bg-[#234b38] disabled:opacity-40">
            틀 선택하기
          </button>
        </div>
      </aside>
    </div>
    </div>
  </section>;
}
