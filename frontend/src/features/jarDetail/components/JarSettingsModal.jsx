// 저금통 정보를 수정하는 폼이다. 저장 요청과 오류 상태는 상세 페이지가 관리한다.
import { JAR_SCENERY } from "../scenery/jarScenery";

export default function JarSettingsModal({
  sceneryStyle,
  setEditOpen,
  handleUpdateJar,
  setEditErrors,
  setEditError,
  editError,
  editForm,
  editErrors,
  setEditForm,
  modalPalette,
  jar,
  editLoading,
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 py-6">
      <div role="dialog" aria-modal="true" aria-label="저금통 설정 수정" style={sceneryStyle} className={`max-h-[calc(100dvh-3rem)] w-full max-w-2xl overflow-y-auto rounded-[32px] border border-white/70 bg-white p-6 shadow-2xl ${sceneryStyle ? "scenery-dialog" : ""}`}>
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="text-lg font-black text-slate-800">저금통 설정 수정</p>
          </div>

          <button
            type="button"
            onClick={() => setEditOpen(false)}
            className="scenery-dialog-close rounded-full border border-slate-200 px-3 py-1 text-sm font-bold text-slate-500 transition hover:bg-slate-50"
          >
            닫기
          </button>
        </div>

        <form onSubmit={handleUpdateJar} className="space-y-4" onChange={() => { setEditErrors({}); setEditError(""); }}>
          {editError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{editError}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-xs font-semibold text-slate-500">
                저금통 이름
              </span>
              <input
                type="text"
                value={editForm.name}
                aria-invalid={Boolean(editErrors.name)}
                aria-describedby={editErrors.name ? "jar-name-error" : undefined}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, name: e.target.value }))
                }
                className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${modalPalette.input}`}
              />
              {editErrors.name && <span id="jar-name-error" role="alert" className="mt-2 block text-sm text-rose-700">{editErrors.name}</span>}
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-semibold text-slate-500">
                최대 인원
              </span>
              <input
                type="number"
                min="2"
                max="50"
                value={editForm.maxMembers}
                aria-invalid={Boolean(editErrors.maxMembers)}
                aria-describedby={editErrors.maxMembers ? "jar-members-error" : undefined}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, maxMembers: e.target.value }))
                }
                className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${modalPalette.input}`}
              />
              {editErrors.maxMembers && <span id="jar-members-error" role="alert" className="mt-2 block text-sm text-rose-700">{editErrors.maxMembers}</span>}
            </label>
          </div>

          <label className="block">
            <span className="mb-2 block text-xs font-semibold text-slate-500">
              설명
            </span>
            <textarea
              rows="4"
              value={editForm.description}
              onChange={(e) =>
                setEditForm((prev) => ({ ...prev, description: e.target.value }))
              }
              className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${modalPalette.input}`}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-xs font-semibold text-slate-500">
                풍경
              </span>
              <select
                value={editForm.scenery}
                onChange={(e) => setEditForm((prev) => ({ ...prev, scenery: e.target.value }))}
                className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${modalPalette.input}`}
              >
                {!jar.scenery && <option value="" disabled>현재 풍경 없음</option>}
                {JAR_SCENERY.map(({ id, label }) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-semibold text-slate-500">
                오픈일 (한국 시간)
              </span>
              <input
                type="datetime-local"
                value={editForm.openAt}
                aria-invalid={Boolean(editErrors.openAt)}
                aria-describedby={editErrors.openAt ? "jar-open-error" : undefined}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, openAt: e.target.value }))
                }
                className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${modalPalette.input}`}
              />
              {editErrors.openAt && <span id="jar-open-error" role="alert" className="mt-2 block text-sm text-rose-700">{editErrors.openAt}</span>}
            </label>
          </div>

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className={`rounded-2xl border px-4 py-3 text-sm font-bold transition ${modalPalette.outlineBtn}`}
            >
              취소
            </button>

            <button
              type="submit"
              disabled={editLoading}
              className={`rounded-2xl px-4 py-3 text-sm font-bold shadow-md transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-60 ${modalPalette.primaryButton}`}
            >
              {editLoading ? "수정하는 중..." : "설정 저장하기"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
