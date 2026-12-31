// 현재 저금통의 설정과 참여 정보를 표시한다.
import JarMenuModal from "./JarMenuModal";
import { formatDate } from "../utils/jarDetailDateUtils";
import InfoItem from "./InfoItem";
import { ROLE_LABEL, THEME_LABEL } from "../constants/jarDetailLabels";

export default function JarInfoModal({
  sceneryStyle,
  jarInfoOpen,
  jar,
  modalPalette,
  setJarInfoOpen,
  scenery,
  setMemberListOpen,
}) {
  return (
    <JarMenuModal
      sceneryStyle={sceneryStyle}
      open={jarInfoOpen}
      title="한 눈에 보는 저금통 정보"
      description="저금통 기본 정보와 시간 정보를 한 번에 확인할 수 있어요."
      badge={jar?.isOpen ? "OPEN" : "LOCKED"}
      palette={modalPalette}
      onClose={() => setJarInfoOpen(false)}
      maxWidthClass="max-w-3xl"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {/* 저금통 ID는 화면에 보여주지 않는다.
            DB와 API에서는 jarId가 그대로 유지되므로 내부 식별에는 문제가 없다. */}
        <InfoItem
          label="내 역할"
          value={ROLE_LABEL[jar.myRole] || jar.myRole}
          className={modalPalette.infoBox}
        />

        <InfoItem
          label={scenery ? "풍경" : "테마"}
          value={scenery?.label ?? (THEME_LABEL[jar.theme] || jar.theme)}
          className={modalPalette.infoBox}
        />

        <InfoItem
          label="상태"
          value={jar.isOpen ? "공개됨" : "잠겨 있음"}
          className={modalPalette.infoBox}
        />

        <InfoItem
          label="참여 인원"
          value={`${jar.memberCount} / ${jar.maxMembers}명`}
          className={modalPalette.infoBox}
        />

        <InfoItem
          label="생성일"
          value={formatDate(jar.createdAt)}
          className={modalPalette.infoBox}
        />

        <InfoItem
          label="최근 수정일"
          value={formatDate(jar.updatedAt)}
          className={modalPalette.infoBox}
        />

        <InfoItem
          label="추억이 열리는 날"
          value={formatDate(jar.openAt, "Asia/Seoul")}
          className={modalPalette.infoBox}
        />
        <button
          type="button"
          className={`min-h-11 self-center justify-self-start rounded-xl border px-4 text-sm font-bold ${modalPalette.outlineButton}`}
          onClick={() => {
            setJarInfoOpen(false);
            setMemberListOpen(true);
          }}
        >
          멤버 목록 보기
        </button>
      </div>
    </JarMenuModal>
  );
}
