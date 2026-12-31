// 저금통 설정 폼과 삭제 확인을 관리하고 권한에 맞는 변경만 서버에 요청한다.
import { useEffect, useState } from "react";
import apiClient, { fetchCsrf } from "../../../api/apiClient";
import { findJarScenery } from "../scenery/jarScenery";
import { formatJarOpenTime, isFutureJarOpenTime } from "../utils/jarOpenTime.mjs";
import { jarRequestMessage } from "../utils/jarRequestMessage.mjs";

export function useJarSettings({
  jarId, jar, userId, notify, onSuccess, navigate, loadJarDetail, loadMembers,
}) {
  const [editErrors, setEditErrors] = useState({});
  const [editError, setEditError] = useState("");
  // 삭제 버튼 눌렀을 때 따로 로딩 표시
  const [deletingJar, setDeletingJar] = useState(null);
  useEffect(() => setDeletingJar(null), [jarId, userId]);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // 설정 수정 모달 상태
  const [editOpen, setEditOpen] = useState(false);
  const [editLoading, setEditLoading] = useState(false);

  // 수정 폼 상태
  const [editForm, setEditForm] = useState({
    name: "",
    description: "",
    scenery: "",
    maxMembers: "2",
    openMode: "ALL_AT_ONCE",
    lockLevel: "HIDDEN",
    openAt: "",
  });

  // 삭제 버튼은 OWNER일 때만 보여주기
  const canDelete = jar?.myRole === "OWNER";

  // 수정 가능한 사람 체크
  const canEditJar = jar?.myRole === "OWNER" || jar?.myRole === "ADMIN";

  useEffect(() => {
    // 다른 멤버의 실시간 변경이 도착해도 현재 작성 중인 수정 내용은 보존한다.
    if (!jar || editOpen) return;

    setEditForm({
      name: jar.name ?? "",
      description: jar.description ?? "",

      /*
       * 오래된 저금통이 COUPLE 같은 예전 테마를 가지고 있어도
       * 현재 서버가 지원하는 SPRING 같은 값으로 바꿔서 폼에 넣는다.
       */
      scenery: findJarScenery(jar.scenery)?.id ?? "",

      maxMembers: String(jar.maxMembers ?? 2),
      openMode: jar.openMode ?? "ALL_AT_ONCE",
      lockLevel: jar.lockLevel ?? "HIDDEN",
      openAt: formatJarOpenTime(jar.openAt),
    });
  }, [jar, editOpen]);

  // 삭제 버튼 클릭
  function handleDelete() {
    if (deleteLoading || !canDelete || String(jar?.jarId) !== jarId) return;
    if (jar?.favorite) {
      notify("즐겨찾기에 추가한 저금통이에요. 즐겨찾기를 해제한 뒤 삭제할 수 있어요.");
      return;
    }

    setDeletingJar(jarId);
  }

  // 삭제 확인 결과에 따라 저금통 삭제를 진행한다.
  async function confirmDeletion() {
    if (deleteLoading || deletingJar !== jarId || !canDelete) return;
    setDeletingJar(null);
    if (jar.favorite) {
      notify("즐겨찾기를 해제한 뒤 삭제할 수 있어요.");
      return;
    }
    setDeleteLoading(true);

    try {
      // DELETE 같은 요청은 CSRF 토큰을 먼저 받아두는 흐름을 맞춰주는 게 안전해요.
      await fetchCsrf();
      await apiClient.delete(`/api/v1/jars/${jarId}`);

      onSuccess?.("저금통이 삭제되었어요.");
      navigate("/jars", { replace: true });
    } catch (e) {
      const serverMessage = jarRequestMessage(e, "저금통 삭제에 실패했어요.");

      notify(serverMessage);
    } finally {
      setDeleteLoading(false);
    }
  }

  // 변경한 저금통 설정을 서버에 저장한다.
  async function handleUpdateJar(e) {
    e.preventDefault();
    if (editLoading) return;
    setEditError("");
    setEditErrors({});

    if (!canEditJar) {
      setEditError("저금통 수정은 방장 또는 관리자만 할 수 있어요.");
      return;
    }

    const trimmedName = editForm.name.trim();
    const trimmedDescription = editForm.description.trim();
    const maxMembers = Number(editForm.maxMembers);

    if (!trimmedName) {
      setEditErrors({ name: "저금통 이름을 입력해 주세요." });
      return;
    }

    if (!Number.isFinite(maxMembers) || maxMembers < 2 || maxMembers > 50) {
      setEditErrors({ maxMembers: "최대 인원은 2명 이상 50명 이하로 입력해 주세요." });
      return;
    }

    if (!editForm.openAt) {
      setEditErrors({ openAt: "오픈일을 입력해 주세요." });
      return;
    }

    const originalOpenAt = formatJarOpenTime(jar.openAt);
    if (editForm.openAt !== originalOpenAt && !isFutureJarOpenTime(editForm.openAt)) {
      setEditErrors({ openAt: "한국 시간 기준으로 지금보다 나중인 오픈 시간을 정해 주세요." });
      return;
    }

    setEditLoading(true);

    try {
      await fetchCsrf();

      /*
       * 저금통 수정 요청 데이터 만들기
       *
       * 이름, 설명, 최대 인원은 기본 수정 정보이므로 항상 보낸다.
       *
       * openAt, openMode, lockLevel은
       * 기존 값과 달라졌을 때만 요청에 넣는다.
       *
       * 이렇게 하면 풍경만 수정했는데도 서버가
       * 오픈 정책 변경으로 잘못 판단하는 일을 막을 수 있다.
       */
      const updatePayload = {
        name: trimmedName,
        description: trimmedDescription,
        maxMembers,
        ...(editForm.scenery && editForm.scenery !== jar.scenery ? { scenery: editForm.scenery } : {}),
      };

      /*
       * 서버에서 받은 openAt은 +09:00 같은 시간대 정보가 들어 있을 수 있어.
       *
       * datetime-local 입력값과 같은 모양으로 바꾼 뒤 비교해야
       * 같은 시간을 서로 다르다고 잘못 판단하지 않는다.
       */
      // 오픈 날짜가 실제로 바뀌었을 때만 전송
      if (editForm.openAt !== originalOpenAt) {
        updatePayload.openAt = editForm.openAt;
      }

      // 오픈 방식이 실제로 바뀌었을 때만 전송
      if (editForm.openMode !== jar.openMode) {
        updatePayload.openMode = editForm.openMode;
      }

      // 잠금 단계가 실제로 바뀌었을 때만 전송
      if (editForm.lockLevel !== jar.lockLevel) {
        updatePayload.lockLevel = editForm.lockLevel;
      }

      // 완성된 수정 데이터를 서버에 전송
      await apiClient.patch(`/api/v1/jars/${jarId}`, updatePayload);

      await loadJarDetail();
      await loadMembers();

      setEditOpen(false);
      notify("저금통 설정을 수정했어요.", "success");
    } catch (e) {
      const serverMessage = jarRequestMessage(e, "저금통 수정에 실패했어요.");

      setEditError(serverMessage);
    } finally {
      setEditLoading(false);
    }
  }

  return {
    canDelete, deleteLoading, deletingJar, setDeletingJar, handleDelete, confirmDeletion,
    canEditJar, editOpen, setEditOpen, editLoading, handleUpdateJar,
    editForm, setEditForm, editError, setEditError, editErrors, setEditErrors,
  };
}
