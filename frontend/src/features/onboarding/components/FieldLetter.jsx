// 기능을 처음 사용할 때 편지 형태로 안내를 표시한다.
import { useContext, useEffect, useRef, useState } from "react";
import { deviceStorage } from "../../../browserStorage.mjs";
import { ONBOARDING_TUTORIAL_KEY } from "../../../api/onboardingApi";
import { OnboardingContext } from "../OnboardingProvider";
import "./onboarding.css";

// 도움말과 작업 화면에서 같은 안내를 사용한다. 사용자 그림과 쪽지 내용은 저장하지 않는다.
export const tips = {
  draw: ["직접 그리기", "펜으로 원하는 모양을 그리고 시작점까지 이어요. 지우개로 고치거나 도형으로 시작해도 돼요."],
  scope: ["AI 변환 범위", "전체 변환은 테두리까지, 안쪽 변환은 추가한 그림만 바꿔요. 그대로 쓰려면 ‘지금 모습 그대로’를 골라요."],
  cut: ["배경 제거", "‘직접 오려내기’에서 점 잇기는 첫 점을 다시 눌러 닫아요. 자유 선택은 둘러 그린 뒤 손을 떼면 돼요."],
  slot: ["투입구 설정", "배지를 원하는 위치로 끌거나 방향키로 옮겨 보세요. 크기 막대와 −, ＋ 버튼으로 크기도 조절해요."],
  note: ["첫 쪽지 쓰기", "제목과 내용을 쓴 뒤 미리보기에서 확인하고 저금통에 넣어요."],
  invite: ["친구 초대", "초대 관리에서 유효 시간과 횟수를 정한 뒤 초대코드를 만들고, 링크를 복사해 친구에게 보내요."],
  chat: ["저금통 채팅", "저금통이 열리기 전에도 멤버들과 이야기할 수 있어요. 아래에 메시지를 적고 전송을 눌러 보세요."],
  turn: ["3D 보기", "드래그하거나 방향키로 돌려요. ‘정면으로’를 누르면 처음 모습으로 돌아와요."],
};

/** 도구를 실제로 열었을 때만 보여 준다. 서버의 기존 온보딩 종류와 별도로 계정별로 기억한다. */
export default function FieldLetter({ topic, children, rotated = false, force = false }) {
  const account = useContext(OnboardingContext);
  if (!account?.isReady || (account.activeTutorialKey && topic !== "note")) return null;
  const storageKey = `memory-jar:letter:1:${account.userId}:${topic}`;
  // 다시 보기를 요청한 창에서만 읽음 표시를 무시한다. 기존 기록은 지우지 않는다.
  const replay = force || (topic === "note" && account.activeTutorialKey === ONBOARDING_TUTORIAL_KEY.JAR_DETAIL);
  return <Letter key={storageKey} storageKey={storageKey} topic={topic} rotated={rotated} replay={replay}>{children}</Letter>;
}

// 단계별 안내를 편지 모양으로 표시한다.
function Letter({ storageKey, topic, children, rotated, replay }) {
  const [visible, setVisible] = useState(() => replay || !deviceStorage.getItem(storageKey));
  const card = useRef(null);
  const passive = topic === "turn";
  // 화면 상태가 달라지면 이전에 예약한 타이머를 정리한다.
  useEffect(() => {
    if (!visible || (passive && !rotated)) return;
    // 다른 단계로 바로 이동하거나 화면 밖에서 준비만 된 경우 읽음으로 남기지 않는다.
    if (!passive) {
      const node = card.current;
      if (!node || typeof IntersectionObserver === "undefined") return;
      const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        deviceStorage.setItem(storageKey, "seen");
        observer.disconnect();
      });
      observer.observe(node);
      return () => observer.disconnect();
    }
    deviceStorage.setItem(storageKey, "seen");
    const timer = setTimeout(() => setVisible(false), 3500);
    return () => clearTimeout(timer);
  }, [storageKey, visible, passive, rotated]);
  if (!visible) return null;
  const [title, message] = tips[topic];
  return (
    <aside ref={card} className="field-letter" data-letter={topic} aria-label={title + " 안내"}>
      <div aria-live="polite">
        <strong>{title}</strong>
        {passive && <span className="md:hidden">{rotated ? "‘정면으로’로 복귀" : "끌어서 회전"}</span>}
        <span className={passive ? "hidden md:inline" : undefined}>{passive && rotated ? "‘정면으로’를 누르면 처음 모습으로 돌아와요." : children || message}</span>
      </div>
      {!passive && <button type="button" aria-label={title + " 안내 닫기"} onClick={() => { deviceStorage.setItem(storageKey, "seen"); setVisible(false); }}>×</button>}
    </aside>
  );
}
