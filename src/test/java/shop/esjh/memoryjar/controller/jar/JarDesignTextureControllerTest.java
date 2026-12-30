// JarDesignTextureController의 동작을 확인한다.
package shop.esjh.memoryjar.controller.jar;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import shop.esjh.memoryjar.service.jar.JarDesignTextureService;
import java.util.Map;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** PNG 응답 헤더와 인증/잘못된 요청을 검증한다. 실제 S3나 사용자 데이터는 호출하지 않는다. */
class JarDesignTextureControllerTest {
    final JarDesignTextureService service=mock(JarDesignTextureService.class);
    final TestingAuthenticationToken user=new TestingAuthenticationToken(Map.of("userId",1L),null);
    MockMvc mvc;
    // 각 시험을 독립적으로 실행하도록 공통 준비 상태를 만든다.
    @BeforeEach void setup(){mvc=MockMvcBuilders.standaloneSetup(new JarDesignTextureController(service)).build();}
    // 로그인하지 않은 사용자의 텍스처 요청을 거부한다.
    @Test void anonymousRejected() throws Exception {
        mvc.perform(get("/api/v1/jars/2/design/texture")).andExpect(status().isUnauthorized());
        verifyNoInteractions(service);
    }
    // PNG 응답은 개인용으로 표시하고 브라우저의 파일 형식 추측을 막는다.
    @Test void pngIsPrivateAndNotSniffed() throws Exception {
        when(service.read(1L,2L,JarDesignTextureService.Part.IMAGE)).thenReturn(new byte[]{1,2});
        mvc.perform(get("/api/v1/jars/2/design/texture").principal(user)).andExpect(status().isOk())
            .andExpect(content().contentType("image/png")).andExpect(header().string("Cache-Control","no-store"))
            .andExpect(header().string("X-Content-Type-Options","nosniff"));
    }
    // 부위나 ID가 잘못되면 저장소를 조회하지 않는다.
    @Test void invalidPartAndIdNeverReadStorage() throws Exception {
        mvc.perform(get("/api/v1/jars/2/design/texture?part=URL").principal(user)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/jars/0/design/texture").principal(user)).andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }
    // 저금통 본체에도 다른 부위와 동일한 권한 검사를 적용한다.
    @Test void bodyUsesSameAuthority() throws Exception {
        when(service.read(1L,2L,JarDesignTextureService.Part.BODY)).thenReturn(new byte[]{1});
        mvc.perform(get("/api/v1/jars/2/design/texture?part=BODY").principal(user)).andExpect(status().isOk());
        verify(service).read(1L,2L,JarDesignTextureService.Part.BODY);
    }

    // 인증 주체가 잘못된 요청은 서비스에 전달하지 않는다.
    @Test void malformedPrincipalCannotReachService() throws Exception {
        var malformed=new TestingAuthenticationToken(Map.of("userId","invalid"),null);
        mvc.perform(get("/api/v1/jars/2/design/texture").principal(malformed)).andExpect(status().isUnauthorized());
        verifyNoInteractions(service);
    }

    // 본체 이미지의 PNG 바이트와 비공개 응답 헤더를 유지한다.
    @Test void bodyPngBytesAndPrivateHeadersArePreserved() throws Exception {
        byte[] png={(byte)0x89,'P','N','G',13,10,26,10};
        when(service.read(1L,2L,JarDesignTextureService.Part.BODY)).thenReturn(png);
        mvc.perform(get("/api/v1/jars/2/design/texture?part=BODY").principal(user)).andExpect(status().isOk())
                .andExpect(content().contentType("image/png")).andExpect(content().bytes(png))
                .andExpect(header().string("Cache-Control","no-store"))
                .andExpect(header().string("X-Content-Type-Options","nosniff"));
    }
}
