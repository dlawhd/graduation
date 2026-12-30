// JarController의 동작을 확인한다.
package shop.esjh.memoryjar.controller.jar;

import shop.esjh.memoryjar.dto.jar.request.*;
import shop.esjh.memoryjar.dto.jar.response.*;
import shop.esjh.memoryjar.enums.ai.JarDesignType;
import shop.esjh.memoryjar.enums.jar.JarLockLevel;
import shop.esjh.memoryjar.enums.jar.JarOpenMode;
import shop.esjh.memoryjar.enums.jar.JarRole;
import shop.esjh.memoryjar.enums.jar.JarScenery;
import shop.esjh.memoryjar.enums.jar.JarTheme;
import shop.esjh.memoryjar.jwt.JwtAuthenticationFilter;
import shop.esjh.memoryjar.jwt.JwtTokenProvider;
import shop.esjh.memoryjar.service.jar.JarService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willDoNothing;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import org.springframework.security.authentication.TestingAuthenticationToken;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(JarController.class)
@AutoConfigureMockMvc(addFilters = false)
@ActiveProfiles("test")
class JarControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private JarService jarService;

    @MockitoBean
    private shop.esjh.memoryjar.service.jar.JarDeletionPreviewService deletionPreview;

    @MockitoBean
    private JwtAuthenticationFilter jwtAuthenticationFilter;

    @MockitoBean
    private JwtTokenProvider jwtTokenProvider;

    // 즐겨찾기에 지정한 최종 상태를 검증하고 로그인한 사용자에게 적용한다.
    @Test
    void favoriteValidatesFinalValueAndUsesAuthenticatedUser() throws Exception {
        var auth = new TestingAuthenticationToken(Map.of("userId",1L),null,"ROLE_USER");
        mockMvc.perform(patch("/api/v1/jars/10/favorite").principal(auth).contentType("application/json").content("{\"favorite\":true}"))
                .andExpect(status().isNoContent());
        org.mockito.Mockito.verify(jarService).changeFavorite(1L,10L,true);
        org.mockito.Mockito.clearInvocations(jarService);
        mockMvc.perform(patch("/api/v1/jars/10/favorite").principal(auth).contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(patch("/api/v1/jars/10/favorite").contentType("application/json").content("{\"favorite\":true}"))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(jarService);
    }

    // 페이지를 나누기 전에 검색어와 상태, 즐겨찾기 조건을 전달한다.
    @Test
    void shelfForwardsSearchStateAndFavoritesBeforePagination() throws Exception {
        var auth = new TestingAuthenticationToken(Map.of("userId",1L),null,"ROLE_USER");
        given(jarService.listMyJars(1L,2,9,"봄","LOCKED",true)).willReturn(new JarListResponse(List.of(),2,9,0,0));
        mockMvc.perform(get("/api/v1/jars").principal(auth).param("page","2").param("size","9").param("q","봄").param("state","LOCKED").param("favoritesOnly","true"))
                .andExpect(status().isOk());
        org.mockito.Mockito.verify(jarService).listMyJars(1L,2,9,"봄","LOCKED",true);
    }

    @Test
    void createJar는_201을_반환한다() throws Exception {
        // given
        JarCreateRequest request = new JarCreateRequest(
                "우리 저금통",
                "설명",
                JarTheme.SPRING,
                2,
                LocalDateTime.of(2026, 12, 31, 0, 0, 0),
                JarOpenMode.ALL_AT_ONCE,
                JarLockLevel.HIDDEN
        );

        JarCreateResponse response = new JarCreateResponse(
                100L,
                "우리 저금통",
                OffsetDateTime.of(2026, 12, 31, 0, 0, 0, 0, ZoneOffset.ofHours(9)),
                JarOpenMode.ALL_AT_ONCE,
                JarLockLevel.HIDDEN,
                JarRole.OWNER,
                OffsetDateTime.of(2026, 3, 23, 10, 0, 0, 0, ZoneOffset.ofHours(9))
        );

        given(jarService.createJar(eq(1L), any(JarCreateRequest.class))).willReturn(response);

        // 현재 프로젝트 기준으로 principal Map 안에 userId가 들어 있음
        TestingAuthenticationToken auth = new TestingAuthenticationToken(
                Map.of("userId", 1L, "email", "user@test.com", "name", "은서"),
                null,
                "ROLE_USER"
        );

        // when & then
        mockMvc.perform(post("/api/v1/jars")
                        .principal(auth)
                        .with(csrf())
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.jarId").value(100))
                .andExpect(jsonPath("$.data.name").value("우리 저금통"))
                .andExpect(jsonPath("$.data.myRole").value("OWNER"));
    }

    @Test
    void listMyJars는_목록을_반환한다() throws Exception {
        // given
        JarListResponse response = new JarListResponse(
                List.of(),
                0,
                20,
                0L,
                0
        );

        given(jarService.listMyJars(1L, 0, 20, "", "ALL", false)).willReturn(response);

        TestingAuthenticationToken auth = new TestingAuthenticationToken(
                Map.of("userId", 1L, "email", "user@test.com", "name", "은서"),
                null,
                "ROLE_USER"
        );

        // when & then
        mockMvc.perform(get("/api/v1/jars")
                        .principal(auth)
                        .param("page", "0")
                        .param("size", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.page").value(0))
                .andExpect(jsonPath("$.data.size").value(20))
                .andExpect(jsonPath("$.data.totalElements").value(0));
    }

    @Test
    void getJarDetail은_상세를_반환한다() throws Exception {
        // given
        JarDetailResponse response = new JarDetailResponse(
                10L,
                "우리 저금통",
                "설명",
                JarTheme.SPRING,
                1L,
                2,
                5,
                OffsetDateTime.of(2026, 12, 31, 0, 0, 0, 0, ZoneOffset.ofHours(9)),
                JarOpenMode.ALL_AT_ONCE,
                JarLockLevel.HIDDEN,
                false,
                JarRole.OWNER,
                OffsetDateTime.of(2026, 3, 23, 10, 0, 0, 0, ZoneOffset.ofHours(9)),
                OffsetDateTime.of(2026, 3, 23, 10, 0, 0, 0, ZoneOffset.ofHours(9)),
                new JarDesignResponse(
                        JarDesignType.AI,
                        "https://signed.example.test/final",
                        OffsetDateTime.of(2026, 3, 23, 10, 5, 0, 0, ZoneOffset.UTC),
                        new BigDecimal("0.50000"),
                        new BigDecimal("0.30000"),
                        new BigDecimal("0.60000"), null
                ),
                JarScenery.REED_LAKE,
                true
        );

        given(jarService.getJarDetail(1L, 10L)).willReturn(response);

        TestingAuthenticationToken auth = new TestingAuthenticationToken(
                Map.of("userId", 1L, "email", "user@test.com", "name", "은서"),
                null,
                "ROLE_USER"
        );

        // when & then
        mockMvc.perform(get("/api/v1/jars/10")
                .principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.jarId").value(10))
                .andExpect(jsonPath("$.data.name").value("우리 저금통"))
                .andExpect(jsonPath("$.data.ownerId").value(1))
                .andExpect(jsonPath("$.data.favorite").value(true))
                .andExpect(jsonPath("$.data.scenery").value("REED_LAKE"))
                .andExpect(jsonPath("$.data.design.designType").value("AI"))
                .andExpect(jsonPath("$.data.design.imageUrl").value("https://signed.example.test/final"))
                .andExpect(jsonPath("$.data.design.slotCenterX").value(0.5))
                .andExpect(jsonPath("$.data.design.slotCenterY").value(0.3))
                .andExpect(jsonPath("$.data.design.slotSizeRatio").value(0.6));
    }

    @Test
    void createInvite는_201을_반환한다() throws Exception {
        // given
        JarInviteCreateRequest request = new JarInviteCreateRequest(24, 1);

        JarInviteCreateResponse response = new JarInviteCreateResponse(
                500L,
                10L,
                "ABCD1234",
                "/invite/ABCD1234",
                OffsetDateTime.of(2026, 3, 24, 12, 0, 0, 0, ZoneOffset.ofHours(9)),
                1,
                0,
                true,
                OffsetDateTime.of(2026, 3, 23, 12, 0, 0, 0, ZoneOffset.ofHours(9))
        );

        given(jarService.createInvite(1L, 10L, request)).willReturn(response);

        TestingAuthenticationToken auth = new TestingAuthenticationToken(
                Map.of("userId", 1L, "email", "user@test.com", "name", "은서"),
                null,
                "ROLE_USER"
        );

        // when & then
        mockMvc.perform(post("/api/v1/jars/10/invites")
                        .principal(auth)
                        .with(csrf())
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.inviteId").value(500))
                .andExpect(jsonPath("$.data.code").value("ABCD1234"));
    }

    @Test
    void joinByInvite는_참여_결과를_반환한다() throws Exception {
        // given
        JarInviteJoinRequest request = new JarInviteJoinRequest("ABCD1234");

        JarInviteJoinResponse response = new JarInviteJoinResponse(
                10L,
                "우리 저금통",
                JarRole.MEMBER,
                OffsetDateTime.of(2026, 3, 23, 13, 0, 0, 0, ZoneOffset.ofHours(9))
        );

        given(jarService.joinByInvite(1L, request)).willReturn(response);

        TestingAuthenticationToken auth = new TestingAuthenticationToken(
                Map.of("userId", 1L, "email", "user@test.com", "name", "은서"),
                null,
                "ROLE_USER"
        );

        // when & then
        mockMvc.perform(post("/api/v1/jars/invites/join")
                        .principal(auth)
                        .with(csrf())
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.jarId").value(10))
                .andExpect(jsonPath("$.data.myRole").value("MEMBER"));
    }

    @Test
    void listMembers는_멤버_목록을_반환한다() throws Exception {
        // given
        JarMemberListResponse response = new JarMemberListResponse(List.of());

        given(jarService.listMembers(1L, 10L)).willReturn(response);

        TestingAuthenticationToken auth = new TestingAuthenticationToken(
                Map.of("userId", 1L, "email", "user@test.com", "name", "은서"),
                null,
                "ROLE_USER"
        );

        // when & then
        mockMvc.perform(get("/api/v1/jars/10/members")
                .principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items").isArray());
    }

    @Test
    void leaveJar는_200을_반환한다() throws Exception {
        // given
        JarLeaveResponse response = new JarLeaveResponse(
                10L,
                OffsetDateTime.of(2026, 3, 23, 21, 0, 0, 0, ZoneOffset.ofHours(9))
        );

        given(jarService.leaveJar(eq(1L), eq(10L))).willReturn(response);

        TestingAuthenticationToken auth = new TestingAuthenticationToken(
                Map.of("userId", 1L, "email", "user@test.com", "name", "은서"),
                null,
                "ROLE_USER"
        );

        // when & then
        mockMvc.perform(post("/api/v1/jars/10/leave")
                        .principal(auth)
                        .with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.jarId").value(10))
                .andExpect(jsonPath("$.data.leftAt").exists());
    }

    @Test
    void listInvites는_초대코드목록을_반환한다() throws Exception {
        // given
        JarInviteListResponse response = new JarInviteListResponse(
                List.of(
                        new JarInviteItem(
                                100L,
                                "ABCD1234",
                                OffsetDateTime.of(2026, 3, 24, 12, 0, 0, 0, ZoneOffset.ofHours(9)),
                                null,
                                1,
                                0,
                                true,
                                1L,
                                OffsetDateTime.of(2026, 3, 23, 12, 0, 0, 0, ZoneOffset.ofHours(9))
                        )
                )
        );

        given(jarService.listInvites(eq(1L), eq(10L))).willReturn(response);

        TestingAuthenticationToken auth = new TestingAuthenticationToken(
                Map.of("userId", 1L, "email", "user@test.com", "name", "은서"),
                null,
                "ROLE_USER"
        );

        // when & then
        mockMvc.perform(get("/api/v1/jars/10/invites")
                        .principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].inviteId").value(100))
                .andExpect(jsonPath("$.data.items[0].code").value("ABCD1234"));
    }

    @Test
    void revokeInvite는_초대코드폐기결과를_반환한다() throws Exception {
        // given
        JarInviteRevokeResponse response = new JarInviteRevokeResponse(
                100L,
                OffsetDateTime.of(2026, 3, 23, 13, 0, 0, 0, ZoneOffset.ofHours(9))
        );

        given(jarService.revokeInvite(eq(1L), eq(10L), eq(100L))).willReturn(response);

        TestingAuthenticationToken auth = new TestingAuthenticationToken(
                Map.of("userId", 1L, "email", "user@test.com", "name", "은서"),
                null,
                "ROLE_USER"
        );

        // when & then
        mockMvc.perform(post("/api/v1/jars/10/invites/100/revoke")
                        .principal(auth)
                        .with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.inviteId").value(100))
                .andExpect(jsonPath("$.data.revokedAt").exists());
    }

    @Test
    void updateMemberRole은_200을_반환한다() throws Exception {
        // given
        JarMemberRoleUpdateRequest request = new JarMemberRoleUpdateRequest(JarRole.ADMIN);

        JarMemberRoleUpdateResponse response = new JarMemberRoleUpdateResponse(
                10L,
                2L,
                JarRole.ADMIN,
                OffsetDateTime.of(2026, 3, 23, 21, 0, 0, 0, ZoneOffset.ofHours(9))
        );

        given(jarService.updateMemberRole(eq(1L), eq(10L), eq(2L), any(JarMemberRoleUpdateRequest.class)))
                .willReturn(response);

        TestingAuthenticationToken auth = new TestingAuthenticationToken(
                Map.of("userId", 1L, "email", "user@test.com", "name", "은서"),
                null,
                "ROLE_USER"
        );

        // when & then
        mockMvc.perform(patch("/api/v1/jars/10/members/2/role")
                        .principal(auth)
                        .with(csrf())
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.jarId").value(10))
                .andExpect(jsonPath("$.data.userId").value(2))
                .andExpect(jsonPath("$.data.role").value("ADMIN"));
    }

    @Test
    void kickMember는_200을_반환한다() throws Exception {
        // given
        JarKickResponse response = new JarKickResponse(
                10L,
                2L,
                OffsetDateTime.of(2026, 3, 23, 21, 10, 0, 0, ZoneOffset.ofHours(9))
        );

        given(jarService.kickMember(eq(1L), eq(10L), eq(2L))).willReturn(response);

        TestingAuthenticationToken auth = new TestingAuthenticationToken(
                Map.of("userId", 1L, "email", "user@test.com", "name", "은서"),
                null,
                "ROLE_USER"
        );

        // when & then
        mockMvc.perform(post("/api/v1/jars/10/members/2/kick")
                        .principal(auth)
                        .with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.jarId").value(10))
                .andExpect(jsonPath("$.data.kickedUserId").value(2))
                .andExpect(jsonPath("$.data.kickedAt").exists());
    }

    @Test
    void updateJar는_200을_반환한다() throws Exception {
        // given
        JarUpdateRequest request = new JarUpdateRequest(
                "우리 저금통(수정)",
                "설명 바꿈",
                JarTheme.SPRING,
                5,
                LocalDateTime.parse("2027-02-27T00:00:00"),
                JarOpenMode.ALL_AT_ONCE,
                JarLockLevel.META_ONLY

        );

        JarUpdateResponse response = new JarUpdateResponse(
                10L,
                OffsetDateTime.of(2026, 3, 23, 22, 0, 0, 0, ZoneOffset.ofHours(9))
        );

        given(jarService.updateJar(eq(1L), eq(10L), any(JarUpdateRequest.class)))
                .willReturn(response);

        TestingAuthenticationToken auth = new TestingAuthenticationToken(
                Map.of("userId", 1L, "email", "user@test.com", "name", "은서"),
                null,
                "ROLE_USER"
        );

        // when & then
        mockMvc.perform(patch("/api/v1/jars/10")
                        .principal(auth)
                        .with(csrf())
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.jarId").value(10))
                .andExpect(jsonPath("$.data.updatedAt").exists());
    }

    @Test
    void deleteJar는_204를_반환한다() throws Exception {
        // given
        willDoNothing().given(jarService).deleteJar(1L, 10L);

        TestingAuthenticationToken auth = new TestingAuthenticationToken(
                Map.of("userId", 1L, "email", "user@test.com", "name", "은서"),
                null,
                "ROLE_USER"
        );

        // when & then
        mockMvc.perform(delete("/api/v1/jars/10")
                        .principal(auth)
                        .with(csrf()))
                .andExpect(status().isNoContent())
                .andExpect(content().string(""));
    }

    @Test
    void updateJar는_지원하지않는_예전테마가_들어오면_400을_반환한다() throws Exception {
        /*
         * given
         *
         * COUPLE은 예전에 사용하던 테마 값이고
         * 현재 JarTheme enum에는 존재하지 않는다.
         */
        String invalidRequestJson = """
            {
              "theme": "COUPLE"
            }
            """;

        TestingAuthenticationToken auth = new TestingAuthenticationToken(
                Map.of(
                        "userId", 1L,
                        "email", "user@test.com",
                        "name", "은서"
                ),
                null,
                "ROLE_USER"
        );

        /*
         * when & then
         *
         * 잘못된 테마는 서버 내부 오류인 500이 아니라
         * 잘못된 요청인 400으로 응답해야 한다.
         */
        mockMvc.perform(
                        patch("/api/v1/jars/10")
                                .principal(auth)
                                .with(csrf())
                                .contentType("application/json")
                                .content(invalidRequestJson)
                )
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("BAD_REQUEST"))
                .andExpect(
                        jsonPath("$.error.message")
                                .value("요청 값의 형식이 올바르지 않습니다. 테마나 날짜 값을 확인해 주세요.")
                );

        /*
         * DTO를 만들기 전에 요청 해석이 실패하므로
         * JarService는 호출되지 않아야 한다.
         */
        verifyNoInteractions(jarService);
    }
}
