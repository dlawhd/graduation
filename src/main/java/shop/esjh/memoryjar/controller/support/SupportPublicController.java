// 로그인 전에도 도움말을 읽고 비회원 문의를 주고받을 수 있게 한다.
package shop.esjh.memoryjar.controller.support;

import jakarta.servlet.http.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;
import shop.esjh.memoryjar.service.support.*;
import shop.esjh.memoryjar.dto.support.*;
import shop.esjh.memoryjar.dto.response.ApiResponse;
import shop.esjh.memoryjar.dto.ai.response.JarAiGenerationPreviewResponse;
import java.time.Duration;
import java.util.List;

/** 공개 도움말과 계정 로그인 없이 사용하는 문의다. 모든 개인 조회/변경에서 문의 전용 쿠키를 검사한다. */
@RestController @RequiredArgsConstructor @RequestMapping("/api/v1/public/support")
public class SupportPublicController {
    private final SupportFaqService faq;
    private final SupportGuestService guests;
    private final SupportGuestCookieService cookies;
    private final SupportConversationService conversations;
    private final SupportAttachmentService attachments;
    private final SupportAttachmentPersistenceService attachmentPersistence;
    // 로그인 없이 볼 수 있는 자주 묻는 질문을 반환한다.
    @GetMapping("/faq")
    public ResponseEntity<ApiResponse<List<SupportFaqService.Faq>>> faq() {
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePublic()).body(ApiResponse.of(faq.items()));
    }
    // 비회원 문의 세션을 확인한다.
    @GetMapping("/session")
    public ApiResponse<SupportGuestService.GuestStatus> session(@CookieValue(value=SupportGuestCookieService.COOKIE,required=false) String token) {
        return ApiResponse.of(guests.status(token));
    }
    // 비회원 문의 세션을 발급한다.
    @PostMapping("/session")
    public ApiResponse<SupportGuestService.GuestStatus> session(@CookieValue(value=SupportGuestCookieService.COOKIE,required=false) String token,
            HttpServletRequest request,HttpServletResponse response) {
        var issue=guests.issue(token,request.getRemoteAddr()); cookies.write(response,issue);
        return ApiResponse.of(new SupportGuestService.GuestStatus(true,issue.expiresAt()));
    }
    // 비회원 문의를 접수한다.
    @PostMapping("/inquiries")
    public ApiResponse<SupportInquiryResponse> create(@CookieValue(value=SupportGuestCookieService.COOKIE,required=false) String token,
            @Valid @RequestBody SupportGeneralCreateRequest request) {
        return ApiResponse.of(conversations.create(guests.require(token),request));
    }
    // 현재 비회원 세션에서 작성한 문의를 조회한다.
    @GetMapping("/inquiries")
    public ApiResponse<SupportInquiryResponse.InquiryPage> list(@CookieValue(value=SupportGuestCookieService.COOKIE,required=false) String token,
            @RequestParam(required=false) Long before) {
        return ApiResponse.of(conversations.guestList(guests.require(token),before));
    }
    // 비회원이 작성한 문의의 세부 내용을 조회한다.
    @GetMapping("/inquiries/{id}")
    public ApiResponse<SupportInquiryResponse> detail(@CookieValue(value=SupportGuestCookieService.COOKIE,required=false) String token,@PathVariable Long id) {
        return ApiResponse.of(conversations.detail(guests.require(token),id));
    }
    // 비회원 문의 열람을 처리한다.
    @GetMapping("/inquiries/{id}/view")
    public ApiResponse<SupportDetailResponse> view(@CookieValue(value=SupportGuestCookieService.COOKIE,required=false) String token,@PathVariable Long id) {
        return ApiResponse.of(conversations.view(guests.require(token),id));
    }
    // 선택한 문의의 대화 내역을 조회한다.
    @GetMapping("/inquiries/{id}/messages")
    public ApiResponse<SupportMessageResponse.MessagePage> messages(@CookieValue(value=SupportGuestCookieService.COOKIE,required=false) String token,
            @PathVariable Long id,@RequestParam(required=false) Long before) {
        return ApiResponse.of(conversations.messages(guests.require(token),id,before));
    }
    // 비회원 문의에 추가 메시지를 보낸다.
    @PostMapping("/inquiries/{id}/messages")
    public ApiResponse<SupportMessageResponse> message(@CookieValue(value=SupportGuestCookieService.COOKIE,required=false) String token,
            @PathVariable Long id,@Valid @RequestBody SupportMessageRequest request) {
        return ApiResponse.of(conversations.append(guests.require(token),id,request));
    }
    // 비회원 문의를 종료한다.
    @PostMapping("/inquiries/{id}/resolve")
    public ApiResponse<SupportInquiryResponse> resolve(@CookieValue(value=SupportGuestCookieService.COOKIE,required=false) String token,@PathVariable Long id) {
        return ApiResponse.of(conversations.resolve(guests.require(token),id,true));
    }
    // 종료한 비회원 문의를 다시 연다.
    @PostMapping("/inquiries/{id}/reopen")
    public ApiResponse<SupportInquiryResponse> reopen(@CookieValue(value=SupportGuestCookieService.COOKIE,required=false) String token,@PathVariable Long id) {
        return ApiResponse.of(conversations.resolve(guests.require(token),id,false));
    }
    // 비회원 문의에 포함된 첨부 목록을 조회한다.
    @GetMapping("/inquiries/{id}/attachments")
    public ApiResponse<List<SupportAttachmentResponse>> attachments(@CookieValue(value=SupportGuestCookieService.COOKIE,required=false) String token,@PathVariable Long id) {
        return ApiResponse.of(attachmentPersistence.list(guests.require(token),id));
    }
    // 비회원 문의에 파일을 등록한다.
    @PostMapping(value="/inquiries/{id}/attachments",consumes="multipart/form-data")
    public ApiResponse<SupportAttachmentResponse> upload(@CookieValue(value=SupportGuestCookieService.COOKIE,required=false) String token,@PathVariable Long id,
            @RequestParam java.util.UUID requestId,@RequestParam boolean shareScreenshot,
            @RequestPart("image") org.springframework.web.multipart.MultipartFile image) {
        return ApiResponse.of(attachments.upload(guests.require(token),id,requestId.toString(),image,shareScreenshot));
    }
    // 세션의 열람 권한을 확인하고 이미지를 반환한다.
    @GetMapping("/inquiries/{id}/attachments/{attachmentId}/image")
    public ApiResponse<JarAiGenerationPreviewResponse> image(@CookieValue(value=SupportGuestCookieService.COOKIE,required=false) String token,
            @PathVariable Long id,@PathVariable Long attachmentId) {
        return ApiResponse.of(attachments.preview(guests.require(token),id,attachmentId));
    }
}
