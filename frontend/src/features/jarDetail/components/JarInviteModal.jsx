// 초대코드 발급과 링크 공유, 폐기 화면을 표시한다. 안내 위치는 페이지의 ref를 그대로 쓴다.
import JarMenuModal from "./JarMenuModal";
import InfoItem from "./InfoItem";
import { getInviteStatus } from "../jarStatus.mjs";
import { formatDate } from "../utils/jarDetailDateUtils";

export default function JarInviteModal({
  sceneryStyle,
  inviteManageOpen,
  modalPalette,
  handleCloseInviteManage,
  inviteControls,
  inviteListTutorialRef,
  inviteFormTutorialRef,
  isJarInviteTutorialOpen,
  isInviteResultStep,
  handleInviteTutorialCreateSubmit,
  palette,
  inviteTutorialCreatedInviteId,
  inviteShareTutorialRef,
}) {
  const {
    activeInviteCount, canManageInvites, inviteForm, setInviteForm, createInviteLoading,
    invitesLoading, invites, invitesError, pagedInvites, getInviteUrl, revokeLoadingId,
    handleRevokeInvite, handleCopyInviteUrl, invitePage, invitePageCount, setInvitePage,
  } = inviteControls;

  return (
    <JarMenuModal
      sceneryStyle={sceneryStyle}
      open={inviteManageOpen}
      title="초대 관리"
      description="초대코드를 만들고 보고 필요하면 바로 폐기할 수 있어요."
      badge={`활성 ${activeInviteCount}개`}
      palette={modalPalette}
      onClose={handleCloseInviteManage}
      maxWidthClass="max-w-5xl"
    >
    <section className={`rounded-[32px] border p-6 shadow-[0_18px_50px_rgba(15,23,42,0.08)] backdrop-blur-sm ${modalPalette.section}`}>
      <div ref={inviteListTutorialRef} className="mb-5 flex items-center justify-between gap-3">
        <h2 className="text-sm font-extrabold">초대코드 목록</h2>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${modalPalette.activeChip}`}>
          활성 {activeInviteCount}개
        </span>
      </div>

      {!canManageInvites && (
        <div className={`rounded-2xl border border-dashed px-4 py-6 text-sm leading-7 ${modalPalette.emptyBox}`}>
          친구는 방장이나 관리자가 초대할 수 있어요. 저금통 채팅에서 초대 링크를 요청해 보세요.
        </div>
      )}

      {canManageInvites && (
        <>
          <form
            ref={inviteFormTutorialRef}
            data-invite-guide={isJarInviteTutorialOpen && !isInviteResultStep || undefined}
            onSubmit={handleInviteTutorialCreateSubmit}
            className={`mb-5 rounded-2xl border p-4 ${modalPalette.inviteCard}`}
          >
            <p className="mb-4 text-sm font-bold text-slate-800">
              새 초대코드 만들기
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-xs font-semibold text-slate-500">
                  유효 시간(시간)
                </span>
                <input
                  type="number"
                  min="1"
                  max="168"
                  value={inviteForm.expiresInHours}
                  onChange={(e) =>
                    setInviteForm((prev) => ({
                      ...prev,
                      expiresInHours: e.target.value,
                    }))
                  }
                  className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${modalPalette.input}`}
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-xs font-semibold text-slate-500">
                  최대 사용 횟수
                </span>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={inviteForm.maxUses}
                  onChange={(e) =>
                    setInviteForm((prev) => ({
                      ...prev,
                      maxUses: e.target.value,
                    }))
                  }
                  className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${modalPalette.input}`}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={createInviteLoading}
              className={`mt-4 w-full rounded-2xl px-4 py-3 text-sm font-bold shadow-md transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-60 ${modalPalette.primaryButton}`}
            >
              {createInviteLoading
                ? "초대코드 만드는 중..."
                : "초대코드 만들기"}
            </button>
          </form>

          {invitesLoading && !createInviteLoading && invites.length === 0 && (
            <div className="space-y-3">
              {[1, 2].map((item) => (
                <div
                  key={item}
                  className={`animate-pulse rounded-2xl border p-4 ${modalPalette.inviteCard}`}
                >
                  <div className="mb-4 flex items-center justify-between gap-4">
                    <div className="space-y-2">
                      <div className="h-3 w-20 rounded-full bg-slate-200" />
                      <div className="h-6 w-32 rounded-full bg-slate-200" />
                    </div>
                    <div className="h-7 w-20 rounded-full bg-slate-200" />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="h-20 rounded-2xl bg-white" />
                    <div className="h-20 rounded-2xl bg-white" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!invitesLoading && invitesError && (
            <div className={`rounded-2xl border border-dashed px-4 py-4 text-sm ${modalPalette.emptyBox}`}>
              {invitesError}
            </div>
          )}

          {(!invitesLoading || createInviteLoading) &&
            !invitesError &&
            invites.length === 0 && (
              <div
                className={`rounded-2xl border border-dashed px-4 py-6 text-center text-sm ${modalPalette.emptyBox}`}
              >
                초대코드가 없어요.
              </div>
            )}

          {invites.length > 0 && (
              <>
                <div className="space-y-3">
                  {pagedInvites.map((invite) => {
                    const status = getInviteStatus(
                      invite,
                      palette
                    );

                    /*
                     * 여러 코드 중에서 현재 튜토리얼이
                     * 설명하려는 초대코드인지 확인한다.
                     */
                    const isInviteTutorialTarget =
                      Number(invite.inviteId) ===
                      Number(inviteTutorialCreatedInviteId);

                    return (
                      <div
                        key={invite.inviteId}
                        className={`rounded-2xl border p-4 ${modalPalette.inviteCard}`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                              초대코드
                            </p>


                            <div
                              className={`mt-3 rounded-2xl border px-4 py-3 ${modalPalette.inviteInfoBox}`}
                            >
                              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                                초대 링크
                              </p>
                              <p className="mt-2 break-all text-sm font-semibold text-slate-700">
                                {getInviteUrl(invite.code)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-3 py-1 text-xs font-bold ${status.className}`}
                            >
                              {status.label}
                            </span>
                            {canManageInvites && !invite.isActive && invite.usedCount >= invite.maxUses && (
                              <button type="button" aria-label="사용 완료된 초대코드 영구 삭제"
                                title="사용 완료된 초대코드 영구 삭제"
                                disabled={revokeLoadingId === invite.inviteId}
                                onClick={() => handleRevokeInvite(invite.inviteId, true)}
                                className="inline-grid size-10 shrink-0 place-items-center rounded-full border border-current/20 text-xl leading-none hover:bg-rose-100 hover:text-rose-800 focus-visible:outline-2 disabled:opacity-50">
                                ×
                              </button>
                            )}

                          </div>
                        </div>

                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          <InfoItem
                            label="만료 시간"
                            value={formatDate(
                              invite.expiresAt
                            )}
                            className={
                              modalPalette.inviteInfoBox
                            }
                          />
                          <InfoItem
                            label="사용 횟수"
                            value={`${invite.usedCount} / ${invite.maxUses}`}
                            className={
                              modalPalette.inviteInfoBox
                            }
                          />
                          <InfoItem
                            label="만든 시간"
                            value={formatDate(
                              invite.createdAt
                            )}
                            className={
                              modalPalette.inviteInfoBox
                            }
                          />
                        </div>

                        <div className="mt-4 flex flex-wrap gap-2">

                          <button
                            /*
                             * 초대 링크 공유 단계에서
                             * 현재 안내 중인 초대코드의 링크 복사 버튼만 강조한다.
                             */
                            ref={
                              isInviteTutorialTarget
                                ? inviteShareTutorialRef
                                : null
                            }
                            type="button"
                            onClick={() =>
                              handleCopyInviteUrl(invite.code)
                            }
                            className={`rounded-2xl border px-4 py-2 text-sm font-bold transition ${modalPalette.outlineButton}`}
                          >
                            링크 복사
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleRevokeInvite(invite.inviteId)
                            }
                            disabled={!invite.isActive || revokeLoadingId === invite.inviteId}
                            className={`rounded-2xl px-4 py-2 text-sm font-bold transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-50 ${
                              invite.isActive
                                ? modalPalette.dangerBtn
                                : "bg-slate-200 text-slate-500"
                            }`}
                          >
                            {revokeLoadingId === invite.inviteId
                              ? "폐기 중..."
                              : invite.isActive
                              ? "초대코드 폐기"
                              : "종료된 코드"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-5 flex flex-col gap-3 border-t border-white/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs font-semibold text-slate-500">
                    {invitePage} / {invitePageCount} 페이지
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setInvitePage((prev) =>
                          Math.max(1, prev - 1)
                        )
                      }
                      disabled={invitePage === 1}
                      className={`rounded-2xl border px-4 py-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${modalPalette.outlineButton}`}
                    >
                      이전
                    </button>

                    {Array.from(
                      { length: invitePageCount },
                      (_, index) => index + 1
                    ).map((pageNumber) => (
                      <button
                        key={pageNumber}
                        type="button"
                        onClick={() =>
                          setInvitePage(pageNumber)
                        }
                        className={`rounded-2xl px-3 py-2 text-sm font-bold transition ${
                          pageNumber === invitePage
                            ? modalPalette.primaryButton
                            : modalPalette.outlineButton
                        }`}
                      >
                        {pageNumber}
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() =>
                        setInvitePage((prev) =>
                          Math.min(
                            invitePageCount,
                            prev + 1
                          )
                        )
                      }
                      disabled={
                        invitePage === invitePageCount
                      }
                      className={`rounded-2xl border px-4 py-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${modalPalette.outlineButton}`}
                    >
                      다음
                    </button>
                  </div>
                </div>
              </>
            )}
        </>
        )}
    </section>
    </JarMenuModal>
  );
}
