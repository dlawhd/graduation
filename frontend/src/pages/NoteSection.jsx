// 쪽지 목록과 상세 보기, 작성부터 미리보기와 등록까지의 흐름을 관리한다.
import PaperComposeModal from "../features/note/components/PaperComposeModal";
import NoteDetailModal from "../features/note/components/NoteDetailModal";
import { NOTE_TAG_LIMIT, toSafeText, normalizeTags } from "../features/note/notePresentation.mjs";
import { askUser } from "../components/userFeedback";
import { playBadge } from "../features/jarDesign/memoryBadgeMotion.mjs";
import "../features/jarDetail/components/noteScrapbook.css";
// src/pages/NoteSection.jsx

import { useEffect, useMemo, useRef, useState } from "react";
import { useRequestGate } from "../api/useRequestGate";
import { usePrivateNoteDraft } from "../features/note/usePrivateNoteDraft";
import noteApi from "../api/noteApi";
import FeedbackToast from "../components/feedback/FeedbackToast";
import "../features/note/noteComposer.css";
import fileApi from "../api/fileApi";
import MemoryDrawNoteIcon from "../components/icons/MemoryDrawNoteIcon";
import FlyingNote from "../features/note/components/FlyingNote";
import { createNoteFlight, NOTE_FLIGHT_DURATION } from "../features/jarDetail/utils/noteFlightGeometry.mjs";
import { prepareNoteMedia } from "../features/note/prepareNoteMedia.mjs";
import {
  NOTE_ATTACHMENT_LIMIT,
  NOTE_ATTACHMENT_CAPTION_LIMIT,
} from "../features/note/components/NoteAttachmentPicker";

import { mergeReactionSummary } from "../features/note/noteUpdates.mjs";

/*
 * 배열 안의 항목 하나를 원하는 위치로 옮기는 함수
 *
 * 예:
 * [A, B, C]에서 C를 0번째로 이동하면
 * [C, A, B]가 된다.
 */
function moveArrayItem(
  items,
  fromIndex,
  toIndex
) {
  if (!Array.isArray(items)) {
    return [];
  }

  // 존재하지 않는 위치로 이동하려는 경우에는
  // 기존 배열을 그대로 반환한다.
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }

  // 원본 상태를 직접 바꾸지 않도록 새 배열을 만든다.
  const nextItems = [...items];

  // 이동할 항목을 기존 위치에서 꺼낸다.
  const [movedItem] = nextItems.splice(
    fromIndex,
    1
  );

  // 원하는 위치에 다시 넣는다.
  nextItems.splice(
    toIndex,
    0,
    movedItem
  );

  return nextItems;
}

/*
 * 브라우저 미리보기 카드용 임시 id를 만드는 함수
 *
 * 파일명이 같은 사진 두 장을 올려도
 * React가 서로 다른 카드로 구분할 수 있게 한다.
 */
function createAttachmentClientId() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `attachment-${Date.now()}-${Math.random()
    .toString(16)
    .slice(2)}`;
}

// note id를 안전하게 꺼내기
function getNoteId(note) {
  return note?.noteId ?? note?.id ?? note?.note_id ?? null;
}

// 목록 응답이 paging 형태여도 되고, 그냥 배열이어도 되게 맞춰줘.
function normalizeListPayload(payload) {
  if (Array.isArray(payload)) {
    return {
      items: payload,
      page: 0,
      size: payload.length || 6,
      totalElements: payload.length,
      totalPages: 1,
    };
  }

  const items = Array.isArray(payload?.items) ? payload.items : [];

  return {
    items,
    page: Number(payload?.page ?? 0),
    size: Number(payload?.size ?? (items.length || 6)),
    totalElements: Number(payload?.totalElements ?? items.length),
    totalPages: Math.max(1, Number(payload?.totalPages ?? 1)),
  };
}

// 작성 요청용 payload 만들기
// 이 함수는 "서버에 보낼 최종 note 생성 데이터"를 만드는 역할을 함
// 화면 미리보기에 필요한 정보는 form.attachments 안에 그대로 두고, 서버에는 s3Key만 보내도록 바꾼다.
function buildCreatePayload(form) {
  const title =
    toSafeText(form.title);

  const content =
    toSafeText(form.content);

  const location =
    toSafeText(form.location);

  const tags =
    normalizeTags(form.tagsText);

  const payload = {
    title,
    content,

    /*
     * 화면 배열 순서대로 s3Key를 서버에 보낸다.
     *
     * attachments[0] → sortOrder 0
     * attachments[1] → sortOrder 1
     */
    attachments:
      Array.isArray(form.attachments)
        ? form.attachments
            .filter((attachment) =>
              toSafeText(
                attachment?.s3Key
              )
            )
            .map((attachment) => ({
              // 실제 S3 파일을 찾는 값
              s3Key:
                attachment.s3Key,

              // 사용자가 사진/영상에 적은 추억 설명
              // 아무것도 적지 않았으면 null로 보낸다.
              caption:
                toSafeText(
                  attachment?.caption
                ) || null,
            }))
        : [],
  };

  if (form.noteDate) {
    payload.noteDate =
      form.noteDate;
  }

  if (location) {
    payload.location =
      location;
  }

  if (tags.length > 0) {
    payload.tags = tags;
  }

  return payload;
}

// 다음 작업까지 지정한 시간만큼 기다린다.
function wait(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

// 쪽지 조회와 새 쪽지를 쓰는 단계를 관리한다.
export default function NoteSection({
  jar,
  userId,
  palette,
  formatDate,
  showCreateButton = true,
  showSearchControls = true,
  createRequestId = 0,
  onNoteCreated,
  onComposerOpenChange,
  getJarDropTargetRect,
  onTargetViewed,
}) {

  // 목록 첫 로딩 때 사용할 기본 검색 조건
  const initialQuery = useMemo(
    () => ({
      q: "",
      tag: "",
      page: 0,
      size: 6,
    }),
    []
  );

  const requests = useRequestGate(jar?.jarId);
  const [listData, setListData] = useState({
    items: [],
    page: 0,
    size: 6,
    totalElements: 0,
    totalPages: 1,
  });

  const [query, setQuery] = useState(initialQuery);
  const [searchForm, setSearchForm] = useState({
    q: "",
    tag: "",
  });

  // 입력 에러 문구를 저장하는 상태
  const [formError, setFormError] = useState({
    title: "",
    content: "",
    tags: "",
    attachments: "",
  });

  // 토스트 메시지를 저장하는 상태
  const [toast, setToast] = useState({
    show: false,
    type: "success", // success | error
    message: "",
  });

  const [notesLoading, setNotesLoading] = useState(true);
  const [notesError, setNotesError] = useState("");

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailNoteId, setDetailNoteId] = useState(null);
  const [detailNote, setDetailNote] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  // 지금 어떤 note에 리액션 요청이 진행 중인지 저장
  const [reactingNoteId, setReactingNoteId] = useState(null);

const [paperVisible, setPaperVisible] = useState(false);
useEffect(() => {
  onComposerOpenChange?.(paperVisible);
  return () => {
    if (paperVisible) onComposerOpenChange?.(false);
  };
}, [paperVisible, onComposerOpenChange]);
const [composerPhase, setComposerPhase] = useState("closed");
const [composerStep, setComposerStep] = useState("form");
const [createLoading, setCreateLoading] = useState(false);
// 같은 프레임의 연속 클릭에서도 저장 요청은 하나만 보낸다.
const createInFlight = useRef(false);
const createAttempt = useRef({ key: null, id: null });
const [justCreatedNoteId, setJustCreatedNoteId] = useState(null);

  // 저장 완료 후 저금통으로 날아가는 작은 쪽지 상태
  const [flyingNote, setFlyingNote] = useState(null);

  const [writeForm, setWriteForm] = useState({
    title: "",
    content: "",
    noteDate: "",
    location: "",
    tagsText: "",
    attachments: [],
  });

  const draft = usePrivateNoteDraft({ userId, jarId: jar?.jarId, form: writeForm, setForm: setWriteForm, attempt: createAttempt,
    getAttemptKey: value => JSON.stringify({ jarId: jar.jarId, payload: buildCreatePayload(value) }) });

  // 첨부 업로드 중인지 저장한다.
  const [uploading, setUploading] =
    useState(false);

  // 현재 몇 번째 파일을 업로드 중인지 저장한다.
  const [uploadProgress, setUploadProgress] =
    useState({
      completed: 0,
      total: 0,
      currentFileName: "",
    });

  // 업로드 오류 또는 개수 초과 안내를 저장한다.
  const [uploadError, setUploadError] =
    useState("");


  // 화면에 잠깐 뜨는 토스트를 보여주는 함수
  function showToast(type, message) {
    setToast({
      show: true,
      type,
      message,
    });

    window.setTimeout(() => {
      setToast((prev) => ({
        ...prev,
        show: false,
      }));
    }, 3000);
  }

  /*
   * 쪽지 작성값 검증 함수
   *
   * 제목, 내용, 태그, 첨부파일 개수를 검사한다.
   */
  function validateWriteForm(form) {
    const nextError = {
      title: "",
      content: "",
      tags: "",
      attachments: "",
    };

    const title = toSafeText(form.title);
    const content = toSafeText(form.content);
    const tags = normalizeTags(form.tagsText);

    if (!title) {
      nextError.title =
        "제목을 꼭 입력해 주세요.";
    }

    if (!content) {
      nextError.content =
        "내용을 꼭 입력해 주세요.";
    }
    if ((form.content || "").length > 300) {
      nextError.content = "쪽지 본문은 300자까지 입력할 수 있어요.";
    }

    if (tags.length > NOTE_TAG_LIMIT) {
      nextError.tags =
        `태그는 최대 ${NOTE_TAG_LIMIT}개까지 입력할 수 있어요.`;
    }

    if (
      (form.attachments || []).length >
      NOTE_ATTACHMENT_LIMIT
    ) {
      nextError.attachments =
        `첨부파일은 최대 ${NOTE_ATTACHMENT_LIMIT}개까지 넣을 수 있어요.`;

      setUploadError(
        nextError.attachments
      );
    }

    setFormError(nextError);

    return (
      !nextError.title &&
      !nextError.content &&
      !nextError.tags &&
      !nextError.attachments
    );
  }

  // 화면 가운데에서 저금통 입구까지 쪽지를 날려 보내는 함수
  function startFlyingNoteToJar() {
    const target = getJarDropTargetRect?.();
    // 저장 성공 시에만 자동 동작을 잠시 대신한다. 배지와 편지 비행은 기존대로 재생한다.
    if (target?.friend && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      target.friend.setAttribute("data-reaction", "note");
    }
    // 새 배지는 편지까지 직접 그린다. 기존 입구는 화면 중앙에서 출발하는 연출을 유지한다.
    if (target?.badge?.animate) {
      playBadge(target.badge);
      return NOTE_FLIGHT_DURATION;
    }
    const geometry = createNoteFlight(target, { width: window.innerWidth, height: window.innerHeight });
    if (!geometry) return 0;

    const nextFlight = { id: Date.now(), ...geometry };
    setFlyingNote(nextFlight);

    // 애니메이션 끝나면 화면에서 제거
    window.setTimeout(() => {
      setFlyingNote((current) =>
        current?.id === nextFlight.id ? null : current
      );
    }, NOTE_FLIGHT_DURATION);

    return NOTE_FLIGHT_DURATION;
  }

  // 현재 검색 조건과 페이지에 맞는 쪽지를 읽는다.
  async function loadNotes(nextQuery = query) {
    if (!jar?.jarId) return;
    // 잠긴 저금통의 공용 목록은 읽지 않는다. 본인 기록은 별도의 읽기 전용 창에서 조회한다.
    if (!jar.isOpen) {
      requests.begin("list");
      setListData({ items: [], page: 0, size: nextQuery.size || 6, totalElements: 0, totalPages: 1 });
      setNotesLoading(false);
      setNotesError("");
      return;
    }

    const isCurrent = requests.begin("list");
    setNotesLoading(true);
    setNotesError("");

    try {
      const data = await noteApi.getNotes(jar.jarId, nextQuery);
      if (!isCurrent()) return;
      setListData(normalizeListPayload(data));
    } catch (e) {
      if (!isCurrent()) return;
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "쪽지 목록을 불러오지 못했어요.";

      setNotesError(serverMessage);
      setListData({
        items: [],
        page: 0,
        size: nextQuery.size || 6,
        totalElements: 0,
        totalPages: 1,
      });
    } finally {
      if (isCurrent()) setNotesLoading(false);
    }
  }

  // 선택한 쪽지의 상세 창을 연다.
  async function openDetail(noteId) {
    if (!noteId) return;

    const isCurrent = requests.begin("detail");
    setDetailOpen(true);
    setDetailNoteId(noteId);
    setDetailLoading(true);
    setDetailError("");
    setDetailNote(null);

    try {
      const data = await noteApi.getNoteDetail(jar.jarId, noteId);
      if (!isCurrent()) return;
      setDetailNote(data || null);
      if (data) onTargetViewed?.(jar.jarId, noteId);
    } catch (e) {
      if (!isCurrent()) return;
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "쪽지 상세를 불러오지 못했어요.";

      setDetailError(serverMessage);
    } finally {
      if (isCurrent()) setDetailLoading(false);
    }
  }

  // 상세 창을 닫고 선택 상태를 정리한다.
  function closeDetail() {
    requests.begin("detail");
    setDetailOpen(false);
    setDetailNoteId(null);
    setDetailNote(null);
    setDetailError("");
    setDetailLoading(false);
  }

  // 목록 카드 중 딱 1개만 리액션 정보 갱신
  function patchNoteInList(noteId, summary) {
    setListData((prev) => ({
      ...prev,
      items: (prev.items || []).map((item) =>
        getNoteId(item) === noteId ? mergeReactionSummary(item, summary) : item
      ),
    }));
  }

  // 상세 모달에 열려 있는 note도 같이 갱신
  function patchDetailNote(noteId, summary) {
    setDetailNote((prev) => {
      if (!prev) return prev;
      if (getNoteId(prev) !== noteId) return prev;
      return mergeReactionSummary(prev, summary);
    });
  }

  // 사용자가 리액션 버튼을 눌렀을 때 호출되는 함수
  async function handleReactToNote(noteId, emoji) {
    if (!jar?.jarId || !noteId) return;

    if (!jar?.isOpen) {
      showToast("error", "저금통이 열린 뒤에 리액션을 남길 수 있어요.");
      return;
    }

    setReactingNoteId(noteId);

    try {
      // 백엔드가 알아서 생성 / 취소 / 변경을 처리해 줘
      const summary = await noteApi.reactToNote(jar.jarId, noteId, emoji);

      // 상세 모달이 열려 있으면 상세도 갱신
      patchDetailNote(noteId, summary);

      // 목록 카드도 해당 note만 부분 갱신
      patchNoteInList(noteId, summary);
    } catch (e) {
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "리액션 처리에 실패했어요.";

      showToast("error", serverMessage);
    } finally {
      setReactingNoteId(null);
    }
  }

/*
 * 새 쪽지 작성 상태를 처음 상태로 되돌리는 함수
 */
function resetWriteForm() {
  createAttempt.current = { key: null, id: null };
  // URL.createObjectURL로 만든 임시 주소를 해제한다.
  // 해제하지 않으면 브라우저 메모리가 계속 남을 수 있다.
  (writeForm.attachments || []).forEach(
    (attachment) => {
      if (attachment?.previewUrl) {
        URL.revokeObjectURL(
          attachment.previewUrl
        );
      }
    }
  );

  setWriteForm({
    title: "",
    content: "",
    noteDate: "",
    location: "",
    tagsText: "",
    attachments: [],
  });

  setFormError({
    title: "",
    content: "",
    tags: "",
    attachments: "",
  });

  setUploadProgress({
    completed: 0,
    total: 0,
    currentFileName: "",
  });

  setUploadError("");
}

// 새 쪽지를 쓰는 화면을 연다.
function openComposer() {
  setFormError({
    title: "",
    content: "",
    tags: "",
    attachments: "",
  });

  setComposerStep("form");
  setPaperVisible(true);
  setComposerPhase("opening");
}

// 작성 창을 닫고 편집 상태를 정리한다.
async function closeComposer() {
  if (
    createLoading ||
    uploading ||
    composerPhase === "submitting"
  ) {
    return;
  }

  setComposerPhase("closing");
  await wait(480);

  setPaperVisible(false);
  setComposerPhase("closed");
  setComposerStep("form");
}

// 작성한 내용을 미리보기로 확인한다.
function handleOpenPreview() {
  if (draft.blocked) return;
  const isValid = validateWriteForm(writeForm);

  if (!isValid) {
    // 입력칸 옆 오류를 읽고 수정하도록 작성 단계에 머문다.
    requestAnimationFrame(() => document.querySelector('[aria-label="쪽지 작성"] [aria-invalid="true"]')?.focus());
    return;
  }

  setComposerStep("preview");
}

// 최종 등록 전 확인 단계로 넘어간다.
function handleOpenConfirm() {
  if (draft.blocked) return;
  setComposerStep("confirm");
}

// 작성 화면으로 돌아가 내용을 수정한다.
function handleBackToForm() {
  setComposerStep("form");
}

// 등록 확인에서 미리보기로 돌아간다.
function handleBackToPreview() {
  setComposerStep("preview");
}

// 확인한 쪽지를 저금통에 등록한다.
async function handleCreateNote() {
  if (createInFlight.current || createLoading || uploading || draft.blocked) return;
  const isValid = validateWriteForm(writeForm);

  if (!isValid) {
    setComposerStep("form");
    return;
  }


  const isCurrent = requests.begin("create");
  const payload = buildCreatePayload(writeForm);
  const attemptKey = JSON.stringify({ jarId: jar.jarId, payload });
  // 응답 유실 후 같은 제출은 같은 번호로 복구한다. 실제 내용을 바꾸면 새 작성으로 구분한다.
  if (createAttempt.current.key !== attemptKey) createAttempt.current = { key: attemptKey, id: crypto.randomUUID() };
  payload.requestId = createAttempt.current.id;

  createInFlight.current = true;
  setCreateLoading(true);
  setComposerPhase("submitting");

  try {
    await draft.persist(writeForm, { required: true });
    if (!isCurrent()) return;
    // 서버 저장 먼저 시작
    const createPromise = noteApi.createNote(jar.jarId, payload);

    // 종이가 한 번 접히는 느낌을 잠깐 보여줌
    // 저장 실패도 즉시 처리하도록 애니메이션과 저장 결과를 함께 기다린다.
    const [createdNote] = await Promise.all([createPromise, wait(420)]);
    if (!isCurrent()) return;
    const createdNoteId = getNoteId(createdNote);
    if (createdNoteId) onNoteCreated?.();

    // 모달은 먼저 닫아줘
    setPaperVisible(false);
    setComposerPhase("closed");
    setComposerStep("form");

    // 모달 제거가 화면에 반영된 뒤 측정해야 모바일 스크롤·레이아웃의 최신 위치를 목표로 삼는다.
    // 백그라운드 탭에서는 RAF가 멈출 수 있으므로 저장 완료 처리를 기다리게 하지 않는다.
    if (!document.hidden) await new Promise((resolve) => window.requestAnimationFrame(resolve));

    // 작은 접힌 쪽지를 저금통 쪽으로 날려 보냄
    const flightDuration = startFlyingNoteToJar();

    // 성공한 요청의 초안만 정리한다. 저장 오류가 나더라도 같은 요청 번호로 복구할 수 있다.
    await draft.discard({ title:"", content:"", noteDate:"", location:"", tagsText:"", attachments:[] });
    // 입력 폼도 초기화
    resetWriteForm();

    // 쪽지가 날아가는 시간만큼 잠깐 기다렸다가 목록 갱신
    if (flightDuration > 0) {
      await wait(Math.max(0, flightDuration - 120));
    }

    const resetQuery = {
      q: "",
      tag: "",
      page: 0,
      size: query.size || 6,
    };

    setSearchForm({ q: "", tag: "" });
    setQuery(resetQuery);

    await loadNotes(resetQuery);

    if (createdNoteId) {
      setJustCreatedNoteId(createdNoteId);
    }

    showToast("success", "쪽지를 저금통에 넣었어요.");
  } catch (e) {
    const serverMessage =
      e?.response?.data?.error?.message ||
      e?.response?.data?.message ||
      e?.message ||
      "쪽지 작성에 실패했어요.";

    setComposerPhase("ready");
    setComposerStep("confirm");

    showToast("error", serverMessage);
  } finally {
    createInFlight.current = false;
    setCreateLoading(false);
  }
}

   // 한 파일의 압축이나 업로드에 실패해도 다음 파일은 계속 처리한다.
   async function handleAttachFiles(files) {
     // 아무 파일도 선택하지 않았다면 끝낸다.
     if (uploading || files.length === 0) {
       return;
     }

     // 현재 이미 들어 있는 첨부파일 개수
     const currentAttachmentCount =
       writeForm.attachments?.length || 0;

     // 앞으로 추가할 수 있는 남은 개수
     const remainingCount =
       NOTE_ATTACHMENT_LIMIT -
       currentAttachmentCount;

     /*
      * 이미 최대 10개를 모두 채운 경우
      *
      * 백엔드나 S3 요청을 보내지 않고
      * 프론트에서 바로 막는다.
      */
     if (remainingCount <= 0) {
       setUploadError(
         `첨부파일은 최대 ${NOTE_ATTACHMENT_LIMIT}개까지 넣을 수 있어요. ` +
           "기존 파일을 삭제한 뒤 다시 선택해 주세요."
       );

       return;
     }

     /*
      * 현재 남은 자리보다 파일을 많이 선택했다면
      * 기존 정책 그대로 전체 업로드를 시작하지 않는다.
      *
      * 예:
      * 이미 8개 있음
      * 새로 3개 선택
      *
      * → 남은 자리는 2개뿐이므로 업로드하지 않는다.
      */
     if (files.length > remainingCount) {
       setUploadError(
         `현재 ${currentAttachmentCount}개가 있어 ` +
           `${remainingCount}개만 더 넣을 수 있어요. ` +
           `${files.length}개를 선택해서 이번 업로드는 시작하지 않았어요.`
       );

       return;
     }

     const failedFiles = [];
     const uploadedAttachments = [];
     const isUploadCurrent = requests.begin("upload");
     setUploadError("");
     setUploading(true);
     setUploadProgress({ total: files.length, completed: 0, currentFileName: files[0].name });

     try {
       // 고해상도 파일을 동시에 풀면 모바일 메모리가 부족해질 수 있어 순서대로 처리한다.
       for (const original of files) {
         if (!isUploadCurrent()) break;
         // 첨부 처리 진행 상황을 반영한다.
         const report = preparation => {
           if (isUploadCurrent()) setUploadProgress(prev => ({
             ...prev, currentFileName: original.name, preparation,
           }));
         };
         report(null);
         try {
           const file = await prepareNoteMedia(original, report, isUploadCurrent);
           if (!isUploadCurrent()) break;
           report(null);
           const clientId = createAttachmentClientId();
           // 새로고침 후에도 실제 전송할 파일과 같은 크기와 형식으로 복구한다.
           await draft.stage([{
             clientId, sourceFile: file, fileName: file.name, contentType: file.type,
             size: file.size, lastModified: file.lastModified, caption: "", pending: true,
           }]);
           if (!isUploadCurrent()) break;
           const presignData =
             await fileApi.presignNoteFile({
               fileName:
                 file.name,
               contentType:
                 file.type,
               size:
                 file.size,
             });

           /*
            * 2. Spring 서버를 거치지 않고
            * 브라우저에서 S3로 직접 파일을 올린다.
            */
           if (!isUploadCurrent()) break;
           await fileApi.uploadFileToS3(
             presignData.uploadUrl,
             file,
             file.type
           );

           /*
            * 3. 백엔드에:
            *
            * "S3 업로드가 끝났어요."
            *
            * 라고 알려준다.
            */
           if (!isUploadCurrent()) break;
           await fileApi.completeNoteFile({
             s3Key:
               presignData.s3Key,
           });

           /*
            * 4. 화면과 최종 쪽지 저장에 사용할
            * 첨부 객체를 만든다.
            */
           if (!isUploadCurrent()) break;
           const attachmentPayload =
             fileApi.toNoteAttachmentPayload(
               presignData,
               file
             );

           /*
            * 모든 과정이 성공한 파일만
            * 성공 배열에 추가한다.
            */
           uploadedAttachments.push({
             ...attachmentPayload,
             sourceFile: file, uploadedAt: Date.now(), pending: false,

             // React에서 같은 파일명도 구별하기 위한 임시 ID
             clientId,


             // 압축 결과에 따라 영상 확장자가 바뀔 수 있다.
             fileName:
               file.name,

             // 원본 파일의 마지막 수정 시간
             lastModified:
               file.lastModified,

             /*
              * 실제 S3 URL을 기다리지 않고
              * 브라우저의 로컬 파일을 즉시 미리보기 한다.
              */
             previewUrl:
               URL.createObjectURL(
                 file
               ),

             // 사진/영상별 추억 설명은 처음에는 빈 값
             caption: "",
           });
           await draft.complete(uploadedAttachments[uploadedAttachments.length - 1]);
         } catch (error) {
           /*
            * ------------------------------------------------
            * 한 파일 업로드 실패
            * ------------------------------------------------
            *
            * 여기서는 throw를 다시 하지 않는다.
            *
            * 실패 정보만 저장하고
            * 다음 파일로 계속 넘어간다.
            */

           const serverMessage =
             error?.response?.data?.error
               ?.message ||
             error?.response?.data
               ?.message ||
             error?.message ||
             "파일 업로드에 실패했어요.";

           failedFiles.push({
             fileName:
               original.name ||
               "이름 없는 파일",

             reason:
               serverMessage,
           });
         } finally {
           /*
            * 성공하든 실패하든
            * 이 파일 하나의 처리는 끝났다.
            *
            * 따라서 진행 숫자를 1 증가시킨다.
            */
           if (isUploadCurrent()) setUploadProgress(
             (prev) => ({
               ...prev,
               completed:
                 prev.completed + 1,
             })
           );
         }
       }
     } finally {
       if (!isUploadCurrent()) {
         uploadedAttachments.forEach(item => { if (item.previewUrl?.startsWith("blob:")) URL.revokeObjectURL(item.previewUrl); });
         return;
       }
       /*
        * ------------------------------------------------
        * 모든 파일 처리가 끝난 뒤
        * ------------------------------------------------
        */

       /*
        * 성공한 파일이 하나라도 있다면
        * 기존 첨부 목록 뒤에 한 번에 추가한다.
        *
        * React state 업데이트를 파일마다 하지 않고
        * 마지막에 한 번만 하기 때문에 더 깔끔하다.
        */
       if (
         uploadedAttachments.length > 0
       ) {
         setWriteForm(
           (prev) => ({
             ...prev,

             attachments: [
               ...(prev.attachments || []),
               ...uploadedAttachments,
             ],
           })
         );
       }

       /*
        * ------------------------------------------------
        * 최종 결과 안내
        * ------------------------------------------------
        *
        * 여기에는:
        *
        * - 크기 조정에 실패한 파일
        * - Presign 실패
        * - S3 업로드 실패
        * - complete 실패
        *
        * 모두 들어 있다.
        */

       const successCount =
         uploadedAttachments.length;

       const failedCount =
         failedFiles.length;

       /*
        * 실패한 파일이 하나라도 있는 경우
        * 파일명 + 실패 이유를 보여준다.
        */
       if (failedCount > 0) {
         /*
          * 실패한 파일을 한 줄에 하나씩 보여준다.
          *
          * 예:
          * - video1.mp4
          * - video2.mp4
          * - video3.mp4
          */
         const failedFileNames =
           failedFiles
             .map(
               (failed) =>
                 `- ${failed.fileName}`
             )
             .join("\n");

         /*
          * 실패 이유는 중복을 제거한다.
          *
          * 예를 들어 영상 4개가 모두 30MB를 넘었다면
          *
          * 기존:
          * 영상은 최대 30MB...
          * 영상은 최대 30MB...
          * 영상은 최대 30MB...
          * 영상은 최대 30MB...
          *
          * 변경:
          * 영상은 최대 30MB...
          *
          * 딱 한 번만 표시한다.
          */
         const uniqueFailureReasons = [
           ...new Set(
             failedFiles
               .map(
                 (failed) =>
                   failed.reason
               )
               .filter(Boolean)
           ),
         ];

         /*
          * 실패 이유들을 마지막에 붙인다.
          *
          * 사진과 영상이 동시에 실패했다면:
          *
          * 사진은 1개당 최대 10MB까지 가능해요.
          * 영상은 1개당 최대 30MB까지 가능해요.
          *
          * 처럼 각각 한 번씩만 나온다.
          */
         const failureReasonMessage =
           uniqueFailureReasons.join(" ");

         /*
          * 최종 안내 문구
          *
          * 순서:
          *
          * 1. 성공 / 실패 개수
          * 2. 통과하지 못한 파일 이름들
          * 3. 실패 이유
          */
         const resultMessage =
           `선택한 ${files.length}개 중 ` +
           `${successCount}개를 추가했고 ` +
           `${failedCount}개는 제외했어요.\n\n` +
           `통과하지 못한 파일:\n` +
           `${failedFileNames}\n\n` +
           failureReasonMessage;

         // 첨부 영역 아래에 자세한 결과를 보여준다.
         setUploadError(
           resultMessage
         );

         // 토스트에는 간단하게 개수만 보여준다.
         showToast(
           "error",
           `파일 ${successCount}개 추가, ${failedCount}개 제외했어요.`
         );
       } else {
         /*
          * 전부 성공했다면 이전 오류 문구를 지우고
          * 성공 안내만 보여준다.
          */
         setUploadError("");

         showToast(
           "success",
           `파일 ${successCount}개를 모두 추가했어요.`
         );
       }

       // 업로드 상태 종료
       setUploading(false);

       // 진행 상태 초기화
       setUploadProgress({
         completed: 0,
         total: 0,
         currentFileName: "",
       });

       /*
        * 같은 파일을 다시 선택해도
        * onChange 이벤트가 발생하도록 input을 비운다.
        */
     }
   }

   /*
    * 사진/영상 하나에 적는 추억 설명을 변경한다.
    *
    * 예:
    * attachments[1]의 설명만 바꾸고 싶으면
    * 나머지 첨부는 그대로 두고 1번째 항목의 caption만 바꾼다.
    */
   function handleChangeAttachmentCaption(
     index,
     nextCaption
   ) {
     setWriteForm((prev) => ({
       ...prev,

       attachments: (
         prev.attachments || []
       ).map((attachment, itemIndex) => {
         // 지금 수정하고 있는 첨부가 아니라면 그대로 둔다.
         if (itemIndex !== index) {
           return attachment;
         }

         return {
           ...attachment,

           // 혹시 예상치 못한 코드로 200자를 넘겨도
           // 프론트 상태에서는 최대 200자까지만 보관한다.
           caption: String(
             nextCaption || ""
           ).slice(
             0,
             NOTE_ATTACHMENT_CAPTION_LIMIT
           ),
         };
       }),
     }));
   }

   /*
    * 첨부파일 카드의 순서를 변경한다.
    *
    * 화면 배열 순서가 그대로 서버에 전송되므로
    * 이 함수가 바꾼 순서가 DB sortOrder 순서가 된다.
    */
   function handleMoveAttachment(
     fromIndex,
     toIndex
   ) {
     setWriteForm((prev) => ({
       ...prev,
       attachments: moveArrayItem(
         prev.attachments || [],
         fromIndex,
         toIndex
       ),
     }));
   }

   /*
    * 작성 중 필요 없는 첨부파일을 화면 목록에서 제거한다.
    */
   function handleRemoveAttachment(index) {
     setWriteForm((prev) => {
       const target =
         prev.attachments?.[index];

       /*
        * 브라우저가 만든 임시 미리보기 URL을 해제한다.
        * 메모리가 계속 남는 일을 줄여준다.
        */
       if (target?.previewUrl) {
         URL.revokeObjectURL(
           target.previewUrl
         );
       }

       return {
         ...prev,
         attachments: (
           prev.attachments || []
         ).filter(
           (_, itemIndex) =>
             itemIndex !== index
         ),
       };
     });

     // 개수 초과 안내가 떠 있었다면 삭제 후 비운다.
     setUploadError("");
   }

  // 입력한 검색 조건으로 쪽지를 조회한다.
  function handleSearchSubmit(e) {
    e.preventDefault();

    const nextQuery = {
      ...query,
      q: toSafeText(searchForm.q),
      tag: toSafeText(searchForm.tag),
      page: 0,
    };

    setQuery(nextQuery);
    loadNotes(nextQuery);
  }

  // 검색 조건을 비우고 목록을 다시 읽는다.
  function handleResetSearch() {
    const nextQuery = {
      ...query,
      q: "",
      tag: "",
      page: 0,
    };

    setSearchForm({ q: "", tag: "" });
    setQuery(nextQuery);
    loadNotes(nextQuery);
  }

  // 선택한 목록 페이지를 불러온다.
  function handleMovePage(nextPage) {
    const nextQuery = {
      ...query,
      page: nextPage,
    };

    setQuery(nextQuery);
    loadNotes(nextQuery);
  }

  useEffect(() => {
    if (!jar?.jarId) return;

    closeDetail();
    setListData({ items: [], page: 0, size: 6, totalElements: 0, totalPages: 1 });
    setQuery(initialQuery);
    setSearchForm({ q: "", tag: "" });
    loadNotes(initialQuery);
  }, [jar?.jarId, jar?.isOpen, initialQuery]);

  // 방금 만들어진 카드만 1.4초 동안 “새 카드” 취급하고 그 뒤에는 평범한 카드로 돌아가게 해줌
  useEffect(() => {
    if (!justCreatedNoteId) return;

    // 예약한 화면 전환을 실행한다.
    const timer = window.setTimeout(() => {
      setJustCreatedNoteId(null);
    }, 1400);

    return () => window.clearTimeout(timer);
  }, [justCreatedNoteId]);

  // 화면 상태가 달라지면 이전에 예약한 타이머를 정리한다.
  useEffect(() => {
    if (!paperVisible || composerPhase !== "opening") return;

    // 예약한 상태 갱신을 실행한다.
    const timer = window.setTimeout(() => {
      setComposerPhase("ready");
    }, 520);

    return () => window.clearTimeout(timer);
  }, [paperVisible, composerPhase]);

  useEffect(() => {
    if (!createRequestId) return;
    openComposer();
  }, [createRequestId]);

  // 미리보기에 표시할 태그를 정리한다.
  const previewTags = useMemo(
    () => normalizeTags(writeForm.tagsText),
    [writeForm.tagsText]
  );

  return (
    <>
      <style>
        {`
          @keyframes noteCardEnter {
            0% {
              opacity: 0;
              transform: translateY(-22px) scale(0.88) rotate(-6deg);
            }
            55% {
              opacity: 1;
              transform: translateY(6px) scale(1.03) rotate(2deg);
            }
            75% {
              transform: translateY(-2px) scale(0.99) rotate(-1deg);
            }
            100% {
              opacity: 1;
              transform: translateY(0) scale(1) rotate(0deg);
            }
          }

          @keyframes noteCornerEnter {
            0% {
              opacity: 0;
              transform: translate(8px, -8px) scale(0.55) rotate(12deg);
            }
            60% {
              opacity: 1;
              transform: translate(0, 0) scale(1.06) rotate(-2deg);
            }
            100% {
              opacity: 1;
              transform: translate(0, 0) scale(1) rotate(0deg);
            }
          }

          @keyframes paperOverlayOpen {
            0% {
              opacity: 0;
            }
            100% {
              opacity: 1;
            }
          }

          @keyframes paperUnfold {
            0% {
              opacity: 0;
              transform: translateY(22px) scale(0.62) rotate(-10deg);
            }
            35% {
              opacity: 1;
              transform: translateY(0) scale(0.9) rotate(6deg);
            }
            70% {
              transform: translateY(-4px) scale(1.02) rotate(-1deg);
            }
            100% {
              opacity: 1;
              transform: translateY(0) scale(1) rotate(0deg);
            }
          }

          @keyframes paperFoldAway {
            0% {
              opacity: 1;
              transform: translateY(0) scale(1) rotate(0deg);
            }
            25% {
              opacity: 1;
              transform: translateY(0) scale(0.94) rotate(-4deg);
            }
            100% {
              opacity: 0;
              transform: translate(180px, 220px) scale(0.18) rotate(18deg);
            }
          }

          @keyframes paperContentShow {
            0% {
              opacity: 0;
              transform: translateY(10px);
            }
            100% {
              opacity: 1;
              transform: translateY(0);
            }
          }

          @keyframes paperContentHide {
            0% {
              opacity: 1;
              transform: translateY(0);
            }
            100% {
              opacity: 0;
              transform: translateY(-8px);
            }
          }

          .note-card-enter {
            animation: noteCardEnter 720ms cubic-bezier(0.22, 1, 0.36, 1);
          }

          .note-corner-enter {
            animation: noteCornerEnter 620ms cubic-bezier(0.22, 1, 0.36, 1);
          }

          .paper-overlay-open {
            animation: paperOverlayOpen 220ms ease-out;
          }

          .paper-unfold {
            animation: paperUnfold 560ms cubic-bezier(0.22, 1, 0.36, 1);
          }

          .paper-idle {
            transform: translateY(0) scale(1);
          }

          .paper-fold-away {
            animation: paperFoldAway 680ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
          }

          .paper-content-show {
            animation: paperContentShow 280ms ease-out both;
            animation-delay: 120ms;
          }

          .paper-content-hide {
            animation: paperContentHide 180ms ease-in both;
          }

        `}
      </style>

      <PaperComposeModal
        open={paperVisible}
        draft={draft}
        phase={composerPhase}
        step={composerStep}
        form={writeForm}
        setForm={setWriteForm}
        setFormError={setFormError}
        palette={palette}
        loading={createLoading}
        formError={formError}
        uploading={uploading}
        uploadError={uploadError}
        uploadProgress={uploadProgress}

        //첨부파일 관련 함수
        handleAttachFiles={handleAttachFiles}
        handleRemoveAttachment={handleRemoveAttachment}
        handleMoveAttachment={handleMoveAttachment}


        // 사진/영상마다 작성하는 추억 설명을 PaperComposeModal로 전달한다.
        handleChangeAttachmentCaption={
          handleChangeAttachmentCaption
        }

        onClose={closeComposer}
        onShowPreview={handleOpenPreview}
        onShowConfirm={handleOpenConfirm}
        onBackToForm={handleBackToForm}
        onBackToPreview={handleBackToPreview}
        onSubmit={handleCreateNote}
      />

      <NoteDetailModal
        open={detailOpen}
        note={detailNote}
        loading={detailLoading}
        error={detailError}
        jar={jar}
        palette={palette}
        formatDate={formatDate}
        onClose={closeDetail}
        onRetry={() => openDetail(detailNoteId)}
        reacting={reactingNoteId === detailNoteId}
        onReact={(emoji) => handleReactToNote(detailNoteId, emoji)}
      />
      {/* 저금통으로 날아가는 쪽지도 같은 SVG를 사용하고, 화면 좌표에 맞춘 공통 이동 레이어에 표시한다. */}
      <FlyingNote flight={flyingNote} />
      <FeedbackToast message={toast.show ? toast.message : ""} type={toast.type} onClose={() => setToast((prev) => ({ ...prev, show: false }))} />
    </>
  );
}
