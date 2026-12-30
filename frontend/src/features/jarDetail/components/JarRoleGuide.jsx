// 저금통에서 역할별로 사용할 수 있는 기능을 안내한다.
import { useId, useRef } from "react";
import {
  ROLE_GUIDE_ITEMS,
  ROLE_LABEL,
} from "../constants/jarDetailLabels";

/*
 * 역할별 이름표 색상
 *
 * 방장    → 따뜻한 노란색
 * 관리자  → 파란색
 * 멤버    → 회색
 */
function getRoleChipClass(role) {
  if (role === "OWNER") {
    return "bg-amber-100 text-amber-700";
  }

  if (role === "ADMIN") {
    return "bg-sky-100 text-sky-700";
  }

  return "bg-slate-100 text-slate-600";
}


/*
 * JarRoleGuide 역할
 *
 * 방장 / 관리자 / 멤버가
 * 어떤 일을 할 수 있는지 알려주는 역할 안내 컴포넌트다.
 *
 * 평소에는 작은 "역할 안내 ?" 버튼만 보여주고,
 * 사용자가 버튼을 누르면 별도 역할 안내 카드에서 설명을 보여준다.
 *
 * currentRole:
 * 현재 로그인한 사용자의 역할
 *
 * 예:
 * OWNER
 * ADMIN
 * MEMBER
 *
 * palette:
 * 현재 저금통 테마의 색상 정보를 받아서
 * 역할 안내도 저금통 디자인과 자연스럽게 맞춘다.
 */
export default function JarRoleGuide({
  currentRole,
  palette,
  sceneryStyle,
  onOpen,
  className = "",
}) {
  const dialog = useRef(null);
  const titleId = useId();

  return (
    <section
      className={`rounded-2xl border p-4 ${
        palette?.softCard ??
        "border-slate-200 bg-white"
      } ${className}`}
    >
      {/* 역할 안내 제목 + 열기/닫기 버튼 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-extrabold text-slate-800">
              역할 안내
            </p>

            {/* 현재 로그인 사용자의 역할도 함께 표시한다. */}
            {currentRole && (
              <span
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${getRoleChipClass(
                  currentRole
                )}`}
              >
                내 역할:{" "}
                {ROLE_LABEL[currentRole] ||
                  currentRole}
              </span>
            )}
          </div>

          <p className="mt-1 text-xs leading-5 text-slate-500">
            방장, 관리자, 멤버가 할 수 있는 일을
            확인해보세요.
          </p>
        </div>

        <button
          type="button"

          aria-haspopup={onOpen ? undefined : "dialog"}
          onClick={onOpen ?? (() => dialog.current.showModal())}
          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-50"
        >
          {/* 작은 물음표 아이콘 */}
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-[11px] font-black text-slate-600">
            ?
          </span>

          역할 안내
        </button>
      </div>

      {/* 별도 모달이 열리면 브라우저가 기존 창의 조작을 잠그고 닫힐 때 포커스를 돌려준다. */}
      {!onOpen && <dialog
        ref={dialog}
        aria-labelledby={titleId}
        style={sceneryStyle}
        className={`m-auto max-h-[90dvh] w-[92vw] max-w-[54rem] overflow-y-auto rounded-[28px] border border-slate-200 bg-white p-5 shadow-2xl backdrop:bg-slate-950/45 sm:p-7 ${sceneryStyle ? "scenery-dialog" : ""}`}
      >
        <header className="mb-5 flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-lg font-black text-slate-800">역할 안내</h2>
          <form method="dialog">
            <button autoFocus className="scenery-dialog-close min-h-10 rounded-full border border-slate-200 bg-white px-3 text-sm font-bold text-slate-600">닫기</button>
          </form>
        </header>
        <JarRoleCards currentRole={currentRole} />
      </dialog>}
    </section>
  );
}
/** 정보 창과 멤버 목록에서 같은 역할 설명 카드를 사용한다. */
export function JarRoleCards({ currentRole }) {
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {ROLE_GUIDE_ITEMS.map((item) => {
        /*
         * 현재 사용자의 역할인지 확인한다.
         *
         * 예:
         * 내가 ADMIN이면 관리자 카드에
         * "내 역할" 표시를 붙인다.
         */
        const isMyRole =
          item.role === currentRole;

        return (
          <article
            key={item.role}
            className={`scenery-role-card rounded-2xl border bg-white/90 p-4 ${
              isMyRole
                ? "scenery-role-current ring-2 ring-slate-200"
                : "border-slate-100"
            }`}
          >
            {/* 역할 이름 */}
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${getRoleChipClass(
                  item.role
                )}`}
              >
                {item.title}
              </span>

              {/* 현재 내 역할이면 눈에 띄게 알려준다. */}
              {isMyRole && (
                <span className="text-[11px] font-bold text-slate-500">
                  내 역할
                </span>
              )}
            </div>

            {/* 역할에 대한 짧은 설명 */}
            <p className="mt-3 text-xs font-semibold leading-5 text-slate-600">
              {item.description}
            </p>

            {/* 이 역할이 할 수 있는 일 */}
            <ul className="mt-3 space-y-2">
              {item.permissions.map(
                (permission) => (
                  <li
                    key={permission}
                    className="flex gap-2 text-xs leading-5 text-slate-500"
                  >
                    <span
                      className="mt-[1px] shrink-0 font-black text-slate-300"
                      aria-hidden="true"
                    >
                      •
                    </span>

                    <span>{permission}</span>
                  </li>
                )
              )}
            </ul>
          </article>
        );
      })}
    </div>
  );
}
