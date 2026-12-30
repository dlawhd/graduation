// 운영 문의함의 읽음 상태, 필터와 목록 조회를 관리한다.
import { useEffect, useRef, useState } from "react";
import { getSupportInquiries, getSupportPermissions, supportError } from "../../api/supportApi";
import { useRequestGate } from "../../api/useRequestGate";
import { useUserStateRefresh } from "../../realtime/useUserStateRefresh";
import { canViewSupportInquiries } from "./supportView.mjs";

/** 운영 권한과 커서 목록을 관리한다. 문의 선택은 목록 재조회와 분리해 불필요한 요청을 막는다. */
export function useOperatorSupportInbox({ userId, checkingAuth }) {
  const [permission, setPermission] = useState(null);
  const [permissionError, setPermissionError] = useState("");
  const [permissionVersion, setPermissionVersion] = useState(0);
  const [filter, setFilter] = useState("ALL");
  const [status, setStatus] = useState("");
  const [cursors, setCursors] = useState([undefined]);
  const [page, setPage] = useState(0);
  const [snapshot, setSnapshot] = useState(null);
  const [pendingScope, setPendingScope] = useState(null);
  const [failure, setFailure] = useState(null);
  const [version, setVersion] = useState(0);
  const [updatedAt, setUpdatedAt] = useState(null);
  const refreshPending = useRef(false);
  const before = cursors[page];
  const scope = `${userId}:${filter}:${status}:${before ?? "first"}`;
  const gate = useRequestGate(scope);
  const allowed = canViewSupportInquiries(true, userId, permission);

  // 조회 대상이 바뀌거나 화면을 닫으면 이전 요청을 취소한다.
  useEffect(() => {
    if (!userId || checkingAuth) return;
    const controller = new AbortController();
    setPermission(null); setPermissionError("");
    getSupportPermissions({ signal: controller.signal }).then(value => {
      if (!controller.signal.aborted) setPermission({ ...value, userId });
    }).catch(error => {
      if (!controller.signal.aborted) setPermissionError(supportError(error));
    });
    return () => controller.abort();
  }, [userId, checkingAuth, permissionVersion]);

  // 조회 대상이 바뀌거나 화면을 닫으면 이전 요청을 취소한다.
  useEffect(() => {
    if (!allowed || checkingAuth) return;
    const controller = new AbortController(), current = gate.begin("list");
    refreshPending.current = true; setPendingScope(scope); setFailure(null);
    getSupportInquiries({ operator: true, filter, status: status || undefined, before, signal: controller.signal })
      .then(data => {
        if (!current()) return;
        // 읽음 처리로 마지막 페이지가 비면 직전 페이지로 돌아간다.
        if (page > 0 && !data.items.length) {
          setPage(page - 1);
          return;
        }
        setSnapshot({ scope, data }); setUpdatedAt(new Date());
      }).catch(error => {
        if (!current()) return;
        setFailure({ scope, message: supportError(error) });
        // 권한이 취소되면 목록뿐 아니라 이미 열었던 상세·첨부도 즉시 내린다.
        if ([401, 403].includes(error?.response?.status)) {
          setPermission({ userId, operator: false }); setPermissionError(supportError(error)); setSnapshot(null);
        }
      }).finally(() => {
        if (current()) { refreshPending.current = false; setPendingScope(null); }
      });
    return () => controller.abort();
  }, [allowed, checkingAuth, gate, scope, userId, filter, status, before, page, version]);

  function refresh() { setVersion(value => value + 1); }
  useUserStateRefresh({ userId, scope: "operator-support-inbox", enabled: allowed && !checkingAuth,
    accepts: event => event.type === "SUPPORT_CHANGED", refresh });

  return {
    allowed, permission, permissionError, status, filter, page, updatedAt,
    counts: allowed ? snapshot?.data?.counts : null,
    result: snapshot?.scope === scope && allowed ? snapshot.data : null,
    loading: pendingScope === scope,
    error: failure?.scope === scope ? failure.message : "",
    refresh,
    retryPermission: () => setPermissionVersion(value => value + 1),
    changeFilter(value, state = "") { setFilter(value); setStatus(state); setCursors([undefined]); setPage(0); },
    previous() { if (!refreshPending.current && page > 0) { refreshPending.current = true; setPage(value => value - 1); } },
    // 운영 문의 목록의 다음 구간을 읽는다.
    next() {
      const cursor = snapshot?.scope === scope ? snapshot.data?.nextBefore : null;
      if (!cursor || refreshPending.current) return;
      refreshPending.current = true;
      setCursors(previous => [...previous.slice(0, page + 1), cursor]); setPage(value => value + 1);
    },
    revokeAccess() { setPermission({ userId, operator: false }); setSnapshot(null); },
  };
}
