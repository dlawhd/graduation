// 확대 화면에서 쪽지 공개 범위, 검색 조건, 페이지와 늦게 도착한 응답을 함께 관리한다.
import { useEffect, useRef, useState } from "react";
import { getNotes } from "../../../api/noteApi";
import { getOwnNotes } from "../../../api/ownNoteApi";
import { noteViewScope } from "../utils/noteViewScope.mjs";
import { normalizeJarZoomNotes } from "../utils/jarDetailUtils";
import { jarRequestMessage } from "../utils/jarRequestMessage.mjs";

const EMPTY_PAGE = { page: 0, totalPages: 0, totalElements: 0 };

export function useJarZoomList({ jarId, jar, me }) {
  // 저금통 확대 보기 모달 상태
  const [jarZoomOpen, setJarZoomOpen] = useState(false);
  const [jarZoomNotes, setJarZoomNotes] = useState([]);
  const [jarZoomPagination, setJarZoomPagination] = useState(EMPTY_PAGE);
  const [jarZoomScope, setJarZoomScope] = useState("ALL");
  const jarZoomQueryRef = useRef({ page: 0, q: "", tag: "", scope: "ALL" });
  const jarZoomRequestRef = useRef(0);
  const [jarZoomLoading, setJarZoomLoading] = useState(false);
  const [jarZoomError, setJarZoomError] = useState("");

  // 다른 저금통으로 이동한 뒤 이전 요청이 늦게 도착해 목록을 덮어쓰지 않게 한다.
  useEffect(() => {
    ++jarZoomRequestRef.current;
    jarZoomQueryRef.current = { page: 0, q: "", tag: "", scope: "ALL" };
    setJarZoomScope("ALL");
    setJarZoomNotes([]);
    setJarZoomPagination(EMPTY_PAGE);
    return () => { ++jarZoomRequestRef.current; };
  }, [jarId, me?.userId, me?.id]);

  // 상세에서 페이지 경계를 넘을 때도 목록과 같은 검색 조건과 공개 범위를 적용한다.
  function fetchPage({ scope, page, q, tag }) {
    const read = scope === "MINE" ? getOwnNotes : getNotes;
    return read(jarId, { page, size: jar?.isOpen ? 4 : 3, q, tag });
  }

  // 목록은 그대로 두고 상세에서 읽는 페이지의 쪽지 순서만 별도로 기억한다.
  function startReading() {
    const query = { ...jarZoomQueryRef.current };
    return {
      page: query.page,
      totalPages: jarZoomPagination.totalPages,
      notes: jarZoomNotes,
      async readPage(page) {
        const data = await fetchPage({ ...query, page });
        return { page, totalPages: data.totalPages, notes: normalizeJarZoomNotes(data) };
      },
    };
  }

  // 확대 모달에서 보여줄 쪽지 목록 불러오기
  async function loadJarZoomNotes(options = {}) {
    const query = { ...jarZoomQueryRef.current, ...options };
    query.scope = noteViewScope(jar?.isOpen, query.scope);
    // 범위를 바꾼 직후 이전 목록을 지워 내 쪽지 탭에 전체 목록이 잠깐 보이지 않게 한다.
    if (query.scope !== jarZoomQueryRef.current.scope) {
      setJarZoomNotes([]);
      setJarZoomPagination(EMPTY_PAGE);
    }
    jarZoomQueryRef.current = { page: query.page, q: query.q, tag: query.tag, scope: query.scope };
    setJarZoomScope(query.scope);
    const requestId = ++jarZoomRequestRef.current;
    setJarZoomLoading(true);
    setJarZoomError("");

    try {
      const data = await fetchPage(query);
      const items = normalizeJarZoomNotes(data);
      if (requestId !== jarZoomRequestRef.current) return;
      const totalPages = data?.totalPages || 0;
      if (query.page > 0 && query.page >= Math.max(1, totalPages)) {
        // 마지막 페이지의 쪽지가 삭제되면 빈 페이지에 머물지 않고 남은 마지막 페이지를 조회한다.
        return loadJarZoomNotes({ ...query, page: Math.max(0, totalPages - 1) });
      }
      setJarZoomNotes(items);
      setJarZoomPagination(data || EMPTY_PAGE);
    } catch (e) {
      if (requestId !== jarZoomRequestRef.current) return;
      setJarZoomError(jarRequestMessage(e, "저금통 안의 쪽지를 불러오지 못했어요."));
      setJarZoomNotes([]);
    } finally {
      if (requestId === jarZoomRequestRef.current) setJarZoomLoading(false);
    }
  }

  // 저금통 클릭 시 확대 모달 열기
  async function handleOpenJarZoom() {
    setJarZoomOpen(true);

    // 첫 조회는 모달에서 요청한다. 오픈 전에는 본인 전용 범위로 고정한다.
    const scope = noteViewScope(jar?.isOpen, "ALL");
    ++jarZoomRequestRef.current;
    jarZoomQueryRef.current = { page: 0, q: "", tag: "", scope };
    setJarZoomScope(scope);
    setJarZoomNotes([]);
    setJarZoomError("");
    setJarZoomPagination(EMPTY_PAGE);
  }

  // 저금통 확대 모달 닫기
  function handleCloseJarZoom() {
    ++jarZoomRequestRef.current;
    setJarZoomOpen(false);
  }

  return {
    jarZoomOpen, setJarZoomOpen, jarZoomNotes, setJarZoomNotes, jarZoomScope,
    jarZoomPagination, jarZoomLoading, jarZoomError, loadJarZoomNotes,
    handleOpenJarZoom, handleCloseJarZoom, startReading,
  };
}
