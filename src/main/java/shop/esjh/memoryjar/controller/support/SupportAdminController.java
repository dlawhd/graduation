// 운영자가 문의를 검토하고 답변하도록 운영 전용 요청을 처리한다.
package shop.esjh.memoryjar.controller.support;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import shop.esjh.memoryjar.dto.response.ApiResponse;
import shop.esjh.memoryjar.dto.support.*;
import shop.esjh.memoryjar.dto.ai.response.JarAiGenerationPreviewResponse;
import shop.esjh.memoryjar.enums.support.SupportInquiryStatus;
import shop.esjh.memoryjar.service.support.*;
import static shop.esjh.memoryjar.service.support.SupportAuthorization.currentUserId;

/** 문의 전용 운영 API다. 서비스 계층이 모든 요청에서 운영자 설정을 다시 검사한다. */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/admin/support/inquiries")
public class SupportAdminController {
    private final SupportInquiryService service;
    private final SupportInquiryPersistenceService persistence;
    private final SupportConversationService conversations;
    private final SupportAttachmentService attachments;
    private final SupportAttachmentPersistenceService attachmentPersistence;
    private final SupportAuthorization authorization;

    /** 모든 읽기·변경·사진 요청에서 로그인과 운영자 허용 목록을 본문 처리 전에 검사한다. */
    @ModelAttribute
    void requireOperator(Authentication auth, jakarta.servlet.http.HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        authorization.requireOperator(currentUserId(auth));
    }
    // 운영자용 문의 정보를 구성한다.
    @GetMapping("/{id}/view")
    public ApiResponse<SupportDetailResponse> view(Authentication auth,@PathVariable Long id) {
        return ApiResponse.of(conversations.view(SupportActor.operator(currentUserId(auth)),id));
    }

    // 운영 문의함의 필터와 페이지에 맞는 목록을 조회한다.
    @GetMapping
    public ApiResponse<SupportInquiryResponse.OperatorPage> list(Authentication auth,
            @RequestParam(required = false) Long before, @RequestParam(required = false) SupportInquiryStatus status,
            @RequestParam(defaultValue = "ALL") SupportInquiryResponse.InboxFilter filter) {
        return ApiResponse.of(persistence.operatorInbox(currentUserId(auth), before, status, filter));
    }
    // 운영자가 선택한 문의의 상세 정보를 반환한다.
    @GetMapping("/{id}")
    public ApiResponse<SupportInquiryResponse> detail(Authentication auth, @PathVariable Long id) {
        return ApiResponse.of(persistence.detail(currentUserId(auth), id, true));
    }
    // 문의와 함께 공유된 이미지를 읽는다.
    @GetMapping("/{id}/image")
    public ApiResponse<JarAiGenerationPreviewResponse> image(Authentication auth, @PathVariable Long id) {
        return ApiResponse.of(service.preview(currentUserId(auth), id, true));
    }
    // 선택한 문의의 검토를 시작한다.
    @PostMapping("/{id}/review")
    public ApiResponse<SupportInquiryResponse> review(Authentication auth, @PathVariable Long id) {
        return ApiResponse.of(persistence.review(currentUserId(auth), id));
    }
    // 문의에 운영자 답변을 등록한다.
    @PostMapping("/{id}/reply")
    public ApiResponse<SupportInquiryResponse> reply(Authentication auth, @PathVariable Long id,
            @Valid @RequestBody SupportReplyRequest request) {
        return ApiResponse.of(persistence.reply(currentUserId(auth), id, request.reply()));
    }
// 문의의 대화 내역을 조회한다.
@GetMapping("/{id}/messages")
    public ApiResponse<SupportMessageResponse.MessagePage> messages(Authentication auth,@PathVariable Long id,
            @RequestParam(required=false) Long before) {
        return ApiResponse.of(conversations.messages(SupportActor.operator(currentUserId(auth)),id,before));
    }
    // 대화에 운영자 메시지를 추가한다.
    @PostMapping("/{id}/messages")
    public ApiResponse<SupportMessageResponse> message(Authentication auth,@PathVariable Long id,
            @Valid @RequestBody SupportMessageRequest request) {
        return ApiResponse.of(conversations.append(SupportActor.operator(currentUserId(auth)),id,request));
    }
    // 문의 처리를 종료한다.
    @PostMapping("/{id}/resolve")
    public ApiResponse<SupportInquiryResponse> resolve(Authentication auth,@PathVariable Long id) {
        return ApiResponse.of(conversations.resolve(SupportActor.operator(currentUserId(auth)),id,true));
    }
    // 종료된 문의를 다시 연다.
    @PostMapping("/{id}/reopen")
    public ApiResponse<SupportInquiryResponse> reopen(Authentication auth,@PathVariable Long id) {
        return ApiResponse.of(conversations.resolve(SupportActor.operator(currentUserId(auth)),id,false));
    }
    // 문의에 연결된 첨부 목록을 반환한다.
    @GetMapping("/{id}/attachments")
    public ApiResponse<java.util.List<SupportAttachmentResponse>> attachments(Authentication auth,@PathVariable Long id) {
        return ApiResponse.of(attachmentPersistence.list(SupportActor.operator(currentUserId(auth)),id));
    }
    // 운영자 답변에 첨부할 파일을 등록한다.
    @PostMapping(value="/{id}/attachments",consumes="multipart/form-data")
    public ApiResponse<SupportAttachmentResponse> upload(Authentication auth,@PathVariable Long id,
            @RequestParam java.util.UUID requestId,@RequestParam boolean shareScreenshot,
            @RequestPart("image") org.springframework.web.multipart.MultipartFile image) {
        return ApiResponse.of(attachments.upload(SupportActor.operator(currentUserId(auth)),id,requestId.toString(),image,shareScreenshot));
    }
    // 운영 권한을 확인해 첨부 이미지를 반환한다.
    @GetMapping("/{id}/attachments/{attachmentId}/image")
    public ApiResponse<JarAiGenerationPreviewResponse> attachmentImage(Authentication auth,@PathVariable Long id,@PathVariable Long attachmentId) {
        return ApiResponse.of(attachments.preview(SupportActor.operator(currentUserId(auth)),id,attachmentId));
    }
}
