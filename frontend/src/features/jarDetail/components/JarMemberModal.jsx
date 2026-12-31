// 멤버 권한 안내와 역할 변경, 강퇴 화면을 표시한다.
import JarMenuModal from "./JarMenuModal";
import { formatDate } from "../utils/jarDetailDateUtils";
import JarRoleGuide, { JarRoleCards } from "./JarRoleGuide";
import { ROLE_LABEL } from "../constants/jarDetailLabels";

export default function JarMemberModal({
  sceneryStyle,
  memberListOpen,
  memberRoleGuideOpen,
  members,
  modalPalette,
  setMemberRoleGuideOpen,
  setMemberListOpen,
  setJarInfoOpen,
  jar,
  membersLoading,
  membersError,
  sortedMembers,
  canChangeMemberRole,
  roleUpdateLoadingId,
  kickLoadingId,
  handleChangeMemberRole,
  canKickMembers,
  handleKickMember,
}) {
  return (
    <JarMenuModal
      sceneryStyle={sceneryStyle}
      open={memberListOpen}
      centered
      closeLabel={memberRoleGuideOpen ? "멤버 목록으로" : "닫기"}
      title={memberRoleGuideOpen ? "역할 안내" : "멤버 목록"}
      description={memberRoleGuideOpen ? "방장, 관리자, 멤버가 할 수 있는 일을 확인해보세요." : "지금 이 저금통에 함께 들어와 있는 사람들을 확인하고 관리할 수 있어요."}
      badge={memberRoleGuideOpen ? undefined : `${members.length}명`}
      palette={modalPalette}
      onClose={() => {
        if (memberRoleGuideOpen) {
          setMemberRoleGuideOpen(false);
          return;
        }
        setMemberListOpen(false);
        setJarInfoOpen(true);
      }}
      maxWidthClass="max-w-4xl"
    >
    {memberRoleGuideOpen ? (
      <JarRoleCards currentRole={jar.myRole} />
    ) : (
    <>
    {/*
     * 멤버 목록에서 OWNER / ADMIN / MEMBER 이름을 봤을 때
     * 각각 무엇을 의미하는지 바로 확인할 수 있도록 한다.
     */}
    <JarRoleGuide
      onOpen={() => setMemberRoleGuideOpen(true)}
      className="mb-4"
      currentRole={jar.myRole}
      palette={modalPalette}
    />
    <section className={`rounded-[32px] border p-6 shadow-[0_18px_50px_rgba(15,23,42,0.08)] backdrop-blur-sm ${modalPalette.section}`}>
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-extrabold text-slate-800">
            멤버 목록
          </p>

        </div>

        <span className={`rounded-full px-3 py-1 text-xs font-bold ${modalPalette.countChip}`}>
          {members.length}명
        </span>
      </div>

      {membersLoading && (
        <div className="space-y-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className={`animate-pulse rounded-2xl border p-4 ${modalPalette.softCard}`}
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-full bg-slate-200" />
                  <div className="space-y-2">
                    <div className="h-4 w-24 rounded-full bg-slate-200" />
                    <div className="h-3 w-32 rounded-full bg-slate-100" />
                  </div>
                </div>
                <div className="h-7 w-16 rounded-full bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
      )}

      {!membersLoading && membersError && (
        <div className={`rounded-2xl border border-dashed px-4 py-4 text-sm ${modalPalette.emptyBox}`}>
          {membersError}
        </div>
      )}

      {!membersLoading && !membersError && sortedMembers.length === 0 && (
        <div className={`rounded-2xl border border-dashed px-4 py-6 text-center text-sm ${modalPalette.emptyBox}`}>
          아직 멤버 정보가 없어요.
        </div>
      )}

      {!membersLoading && !membersError && sortedMembers.length > 0 && (
        <div className="space-y-3">
          {sortedMembers.map((member) => {
            const roleChipClass =
              member.role === "OWNER"
                ? "bg-amber-100 text-amber-700"
                : member.role === "ADMIN"
                ? "bg-sky-100 text-sky-700"
                : "bg-slate-100 text-slate-600";

            return (
              <div
                key={member.userId}
                className={`flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${modalPalette.softCard}`}
              >
                <div className="flex items-center gap-4">
                  {member.profileImageUrl ? (
                    <img
                      src={member.profileImageUrl}
                      alt={member.name || "멤버 프로필"}
                      className="h-12 w-12 rounded-full object-cover"
                    />
                  ) : (
                    <div className={`flex h-12 w-12 items-center justify-center rounded-full text-lg font-black ${modalPalette.avatar}`}>
                      {(member.name || "?").slice(0, 1)}
                    </div>
                  )}

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-800">
                        {member.name || `사용자 ${member.userId}`}
                      </p>

                      {member.userId === jar.ownerId && (
                        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                          소유자
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-xs text-slate-500">
                      참여 시작: {formatDate(member.joinedAt)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {canChangeMemberRole && member.role !== "OWNER" ? (
                    <select
                      value={member.role}
                      disabled={roleUpdateLoadingId === member.userId || kickLoadingId === member.userId}
                      onChange={(e) => {
                        const nextRole = e.target.value;

                        if (nextRole === member.role) return;

                        handleChangeMemberRole(member.userId, nextRole);
                      }}
                      className={`rounded-full border px-3 py-2 text-xs font-bold outline-none transition disabled:cursor-not-allowed disabled:opacity-60 ${modalPalette.input}`}
                    >
                      <option value="ADMIN">관리자</option>
                      <option value="MEMBER">멤버</option>
                    </select>
                  ) : (
                    <span
                      className={`inline-flex w-fit rounded-full px-3 py-1 text-xs font-bold ${roleChipClass}`}
                    >
                      {ROLE_LABEL[member.role] || member.role}
                    </span>
                  )}

                  {canKickMembers && member.role !== "OWNER" && (
                    <button
                      type="button"
                      disabled={kickLoadingId === member.userId || roleUpdateLoadingId === member.userId}
                      onClick={() =>
                        handleKickMember(member.userId, member.name, member.role)
                      }
                      className={`rounded-full px-3 py-2 text-xs font-bold transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-60 ${modalPalette.dangerBtn}`}
                    >
                      {kickLoadingId === member.userId ? "강퇴 중..." : "강퇴"}
                    </button>
                  )}

                  {roleUpdateLoadingId === member.userId && (
                    <span className="text-xs font-semibold text-slate-500">
                      변경 중...
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
    </>
    )}
    </JarMenuModal>
  );
}
