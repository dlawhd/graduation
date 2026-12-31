// 저금통 초대코드의 발급, 목록 조회, 링크 복사와 폐기를 관리한다.
import { askUser, notifyUser } from "../../../components/userFeedback";
import { useRequestGate } from "../../../api/useRequestGate";
import { useCallback, useEffect, useMemo, useState, useRef, useLayoutEffect } from "react";
import apiClient, { fetchCsrf } from "../../../api/apiClient";

// 초대코드는 한 번에 2개씩만 보여준다.
const INVITES_PER_PAGE = 2;

/*
 * useJarInvites 역할
 *
 * 저금통 상세 페이지의 초대코드 관련 상태와 기능을 관리하는 Hook이야.
 *
 * 쉽게 말하면:
 * - 초대코드 목록 불러오기
 * - 초대코드 만들기
 * - 초대코드 복사하기
 * - 초대코드 폐기하기
 * - 초대코드 페이지 계산하기
 * 를 JarDetailPage 대신 맡아주는 "초대 관리 담당자"다.
 */
export function useJarInvites({ jarId, jar, inviteManageOpen }) {
  const requests = useRequestGate(`${jarId}:${jar?.myRole || ""}`);
  const mutationPending = useRef(false);
  // 초대코드 목록 상태
  const [invites, setInvites] = useState([]);
  const [invitesLoading, setInvitesLoading] = useState(false);
  const [invitesError, setInvitesError] = useState("");

  // 초대 생성 폼 상태
  const [inviteForm, setInviteForm] = useState({
    expiresInHours: "24",
    maxUses: "1",
  });

  // 초대코드 생성/폐기 버튼 로딩 상태
  const [createInviteLoading, setCreateInviteLoading] = useState(false);
  const [createInviteError, setCreateInviteError] = useState("");
  const [revokeLoadingId, setRevokeLoadingId] = useState(null);

  // 화면·권한 변경 뒤 이전 요청의 알림·이동·로딩 종료를 새 화면에 적용하지 않는다.
  useLayoutEffect(() => { mutationPending.current = false; setCreateInviteLoading(false); setRevokeLoadingId(null); }, [requests]);

  // 초대코드 목록은 2개씩 페이지처럼 보여준다.
  const [invitePage, setInvitePage] = useState(1);

  // 초대 관리는 OWNER 또는 ADMIN만 가능하다.
  const canManageInvites = jar?.myRole === "OWNER" || jar?.myRole === "ADMIN";

  /*
   * 초대 목록을 서버에서 불러오는 함수야.
   */
  const loadInvites = useCallback(async () => {
    if (!jarId) return;
    const isCurrent = requests.begin("invites");

    setInvitesLoading(true);
    setInvitesError("");

    try {
      const res = await apiClient.get(`/api/v1/jars/${jarId}/invites`);
      const items = res.data?.data?.items || [];
      if (!isCurrent()) return false;

      // 기존에 폐기된 기록도 다시 조회할 때 관리 목록에서 제외한다.
      setInvites(items.filter((invite) => !invite.revokedAt));
    } catch (e) {
      if (!isCurrent()) return false;
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "초대 목록을 불러오지 못했어요.";

      setInvitesError(serverMessage);
      setInvites([]);
    } finally {
      if (isCurrent()) setInvitesLoading(false);
    }
  }, [jarId, requests]);

  /*
   * OWNER/ADMIN이면 초대 목록을 불러오고,
   * 일반 멤버라면 초대 목록 상태를 비운다.
   */
  useEffect(() => {
    if (!jar || String(jar.jarId) !== String(jarId)) return;

    if (canManageInvites) {
      loadInvites();
      return;
    }

    requests.begin("invites");
    setInvites([]);
    setInvitesError("");
    setInvitesLoading(false);
  }, [jar, jarId, canManageInvites, loadInvites, requests]);

  useEffect(() => { setCreateInviteError(""); }, [jarId, canManageInvites, inviteManageOpen]);

  // 활성 초대코드 개수
  const activeInviteCount = useMemo(() => {
    return invites.filter((invite) => invite.isActive).length;
  }, [invites]);

  // 새로 만든 초대코드가 먼저 보이도록 최신순 정렬한다.
  const orderedInvites = useMemo(() => {
    return [...invites].sort((a, b) => {
      const aTime = new Date(a.createdAt || 0).getTime();
      const bTime = new Date(b.createdAt || 0).getTime();

      return bTime - aTime;
    });
  }, [invites]);

  // 총 페이지 수 계산
  const invitePageCount = useMemo(() => {
    return Math.max(1, Math.ceil(orderedInvites.length / INVITES_PER_PAGE));
  }, [orderedInvites]);

  // 현재 페이지에 보여줄 2개만 잘라서 꺼낸다.
  const pagedInvites = useMemo(() => {
    const startIndex = (invitePage - 1) * INVITES_PER_PAGE;

    return orderedInvites.slice(startIndex, startIndex + INVITES_PER_PAGE);
  }, [orderedInvites, invitePage]);

  // 현재 페이지가 범위를 벗어나면 마지막 페이지로 자동 보정한다.
  useEffect(() => {
    if (invitePage > invitePageCount) {
      setInvitePage(invitePageCount);
    }
  }, [invitePage, invitePageCount]);

  /*
   * 초대코드로 실제 공유용 링크를 만드는 함수야.
   */
  const getInviteUrl = useCallback((code) => {
    if (!code) return "";

    // 지금 접속한 주소를 기준으로 자동으로 맞춘다.
    return `${window.location.origin}/invite/${code}`;
  }, []);

  /*
   * 초대코드를 새로 만드는 함수야.
   */
  const handleCreateInvite = useCallback(
    async (e, { showGuide = false } = {}) => {
      e.preventDefault();

      const expiresInHours = Math.min(
        168,
        Math.max(1, Number(inviteForm.expiresInHours || 24))
      );

      const maxUses = Math.min(50, Math.max(1, Number(inviteForm.maxUses || 1)));

      if (mutationPending.current || !canManageInvites) return null;
      const current = requests.begin("mutation"); if (!current()) return null;
      mutationPending.current = true;
      setCreateInviteError("");
      setCreateInviteLoading(true);

      try {
        await fetchCsrf();
        if (!current()) return;

        const res = await apiClient.post(`/api/v1/jars/${jarId}/invites`, {
          expiresInHours,
          maxUses,
        });

        const created = res.data?.data;

        if (!current()) return;
        await loadInvites();
        if (!current()) return;

        // 새 코드를 만들면 첫 페이지로 보내서 바로 보이게 한다.
        setInvitePage(1);

        // 안내 2단계에서 생성 결과를 보여줄 때는 조작 버튼을 가리는 중복 알림을 띄우지 않는다.
        if (!showGuide || created?.inviteId == null) {
          notifyUser("초대코드가 만들어졌어요.", { position: "top" });
        }
        /*
         * JarDetailPage의 튜토리얼도
         * 방금 만들어진 초대코드 번호를 알아야 하므로
         * 생성 결과를 부모에게 돌려준다.
         */
        return created;
      } catch (e) {
        if (!current()) return;
        const serverMessage =
          e?.response?.data?.error?.message ||
          e?.response?.data?.message ||
          e?.message ||
          "초대코드 생성에 실패했어요.";

        if (showGuide) setCreateInviteError(serverMessage);
        else notifyUser(serverMessage);
        return null;
      } finally {
        if (current()) { mutationPending.current = false; setCreateInviteLoading(false); }
      }
    },
    [inviteForm.expiresInHours, inviteForm.maxUses, jarId, loadInvites, requests, canManageInvites]
  );

  /*
   * 초대 링크를 복사하는 함수야.
   */
  const handleCopyInviteUrl = useCallback(
    async (code) => {
      try {
        const inviteUrl = getInviteUrl(code);

        await navigator.clipboard.writeText(inviteUrl);
        notifyUser("초대 링크를 복사했어요.", { position: "top" });
      } catch {
        notifyUser("링크 복사에 실패했어요. 다시 한 번 시도해 주세요.");
      }
    },
    [getInviteUrl]
  );

  /*
   * 초대코드 자체를 복사하는 함수야.
   */
  const handleCopyInviteCode = useCallback(async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      notifyUser("초대코드를 복사했어요.");
    } catch {
      notifyUser("복사에 실패했어요. 다시 한 번 시도해 주세요.");
    }
  }, []);

  /*
   * 초대코드를 폐기하는 함수야.
   */
  const handleRevokeInvite = useCallback(
    async (inviteId, permanently = false) => {
      if (mutationPending.current) return;
      const ok = await askUser(permanently
        ? "사용 완료된 초대코드를 영구 삭제할까요? 삭제한 코드는 복구할 수 없어요."
        : "이 초대코드를 폐기할까요? 폐기하면 목록에서 사라지고 링크를 사용할 수 없어요.");

      if (!ok) return;

      if (mutationPending.current || !canManageInvites) return;
      const current = requests.begin("mutation"); if (!current()) return;
      mutationPending.current = true;
      setRevokeLoadingId(inviteId);

      try {
        await fetchCsrf();
        if (!current()) return;
        const inviteUrl = `/api/v1/jars/${jarId}/invites/${inviteId}`;
        if (permanently) await apiClient.delete(inviteUrl);
        else await apiClient.post(`${inviteUrl}/revoke`);

        if (!current()) return;
        setInvites((previous) => previous.filter((invite) => Number(invite.inviteId) !== Number(inviteId)));
        await loadInvites();
        if (!current()) return;
        notifyUser(permanently ? "초대코드를 삭제했어요." : "초대코드를 폐기했어요.");
      } catch (e) {
        if (!current()) return;
        const serverMessage =
          e?.response?.data?.error?.message ||
          e?.response?.data?.message ||
          e?.message ||
          (permanently ? "초대코드 삭제에 실패했어요." : "초대코드 폐기에 실패했어요.");

        notifyUser(serverMessage);
      } finally {
        if (current()) { mutationPending.current = false; setRevokeLoadingId(null); }
      }
    },
    [jarId, loadInvites, requests, canManageInvites]
  );

  return {
    invites,
    invitesLoading,
    invitesError,
    inviteForm,
    setInviteForm,
    createInviteLoading,
    createInviteError,
    revokeLoadingId,
    invitePage,
    setInvitePage,
    canManageInvites,
    activeInviteCount,
    invitePageCount,
    pagedInvites,
    loadInvites,
    getInviteUrl,
    handleCreateInvite,
    handleCopyInviteUrl,
    handleCopyInviteCode,
    handleRevokeInvite,
  };
}
