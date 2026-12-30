// 저금통 사용법을 연습할 수 있는 예시를 표시한다.
import { useState } from "react";
import { tips } from "./FieldLetter";
import HelpIcon from "./HelpIcon";
import { JAR_INVITE_TUTORIAL_STEPS } from "../constants/jarInviteTutorialSteps";

/** 실제로 안내할 저금통이 없을 때도 입력부터 결과까지 경험할 수 있도록 브라우저 안에서만 연습한다. */
export default function HelpJarSample({ topic }) {
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("함께 걸었던 날");
  const [text, setText] = useState(topic === "chat" ? "다들 오늘 어땠어요?" : "집으로 돌아오는 길에 작은 들꽃을 발견했어.");
  const [hours, setHours] = useState("24");
  const [uses, setUses] = useState("1");
  const note = topic === "note";
  const done = step === (note ? 3 : 1);
  const action = {
    invite: "초대코드 만들기 연습", daily: "추억 쪽지 뽑기", chat: "전송 연습",
    note: ["미리보기 보기", "제출 확인으로", "저금통에 넣기 연습"][step],
  }[topic];
  const hint = {
    invite: "방장이나 관리자가 초대할 수 있어요. " + JAR_INVITE_TUTORIAL_STEPS[0].description,
    daily: "약속한 날이 되면 미리 담아 둔 쪽지를 하루에 한 장씩 뽑을 수 있어요.",
    chat: tips.chat[1],
    note: tips.note[1],
  }[topic];
  return <form className="help-sample" onSubmit={event => {
    event.preventDefault();
    setStep(done ? 0 : step + 1);
  }}>
    <HelpIcon topic={topic} />
    <p>{hint}</p>
    {step === 0 && <>
      {note && <label>제목<input value={title} onChange={event => setTitle(event.target.value)} maxLength={40} required /></label>}
      {(note || topic === "chat") && <label>{note ? "내용" : "메시지"}<textarea value={text} onChange={event => setText(event.target.value)} maxLength={500} required /></label>}
      {topic === "invite" && <>
        <label>유효 시간(시간)<input type="number" min="1" max="168" value={hours} onChange={event => setHours(event.target.value)} required /></label>
        <label>최대 사용 횟수<input type="number" min="1" max="50" value={uses} onChange={event => setUses(event.target.value)} required /></label>
      </>}
    </>}
    {step > 0 && <div className="help-sample-result" role="status">
      {topic === "invite" && <><strong>초대 링크 예시 · {hours}시간 동안 최대 {uses}회</strong><p>{JAR_INVITE_TUTORIAL_STEPS[1].description}</p></>}
      {topic === "chat" && <><strong>채팅에 이렇게 보여요</strong><p>{text}</p></>}
      {(topic === "daily" || note) && <>
        <strong>{note ? ["", "쪽지 미리보기", "한 번 담으면 수정하거나 삭제할 수 없어요. 담을까요?", "첫 쪽지 담기를 연습했어요!"][step] : "오늘의 추억 한 장"}</strong>
        <h3>{title}</h3><p>{text}</p>
      </>}
    </div>}
    <div>
      {note && step > 0 && !done && <button type="button" onClick={() => setStep(0)}>수정하기</button>}
      <button type="submit" disabled={!done && ((!text.trim() && (note || topic === "chat")) || (note && !title.trim()))}>{done ? "다시 연습하기" : action}</button>
    </div>
  </form>;
}
