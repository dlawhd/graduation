// 쪽지 첨부를 순서대로 준비하고 업로드 진행률과 실패를 관리한다.
import { useState } from "react";
import fileApi from "../../api/fileApi";
import { prepareNoteMedia } from "./prepareNoteMedia.mjs";
import { NOTE_ATTACHMENT_LIMIT } from "./components/NoteAttachmentPicker";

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

export function useNoteAttachments({ requests, writeForm, setWriteForm, draft, showToast }) {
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

  // 순차 처리 중 화면이 바뀌면 다음 파일부터 처리를 중단한다.
  async function uploadBatch(files, isUploadCurrent, uploadedAttachments, failedFiles) {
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
      await uploadBatch(files, isUploadCurrent, uploadedAttachments, failedFiles);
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

  return { uploading, uploadError, setUploadError, uploadProgress, setUploadProgress, handleAttachFiles };
}
