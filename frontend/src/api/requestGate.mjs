/** 같은 화면에서도 마지막 요청만 결과를 반영하도록 요청 번호와 화면 생존 여부를 관리한다. */
export function createRequestGate() {
  let active = true;
  let epoch = 0;
  const lanes = new Map();
  return {
    activate() { active = true; },
    invalidate() { active = false; epoch += 1; lanes.clear(); },
    // 별개 쓰기 요청은 계정 전환 때만 무효화하고 서로의 성공 처리를 막지 않는다.
    captureScope() {
      const startedEpoch = epoch;
      const startedActive = active;
      return () => startedActive && active && epoch === startedEpoch;
    },
    // 새 요청을 등록하고 나중에 결과를 반영해도 되는지 확인할 기준을 만든다.
    begin(lane = "default") {
      const version = (lanes.get(lane) || 0) + 1;
      lanes.set(lane, version);
      const startedEpoch = epoch;
      const startedActive = active;
      return () => startedActive && active && epoch === startedEpoch && lanes.get(lane) === version;
    },
  };
}
