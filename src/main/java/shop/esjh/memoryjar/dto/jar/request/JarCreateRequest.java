// 저금통 생성 요청에 필요한 입력값을 담는다.
package shop.esjh.memoryjar.dto.jar.request;

import shop.esjh.memoryjar.enums.jar.JarLockLevel;
import shop.esjh.memoryjar.enums.jar.JarOpenMode;
import shop.esjh.memoryjar.enums.jar.JarScenery;
import shop.esjh.memoryjar.enums.jar.JarTheme;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

// 저금통을 새로 만들 때 클라이언트가 보내는 요청
// 어떤 이름으로 만들지, 어떤 분위기의 저금통인지, 몇 명까지 들어갈지, 언제 열릴지
public record JarCreateRequest(

        // 저금통 이름은 꼭 있어야 함
        @NotBlank
        @Size(max = 40)
        String name,

        // 설명은 없어도 되지만, 너무 길면 안 됌
        @Size(max = 200)
        String description,

        // 저금통 테마는 꼭 필요하다.
        @NotNull
        JarTheme theme,

        // 최소 2명, 최대 50명까지 허용
        @NotNull
        @Min(2)
        @Max(50)
        Integer maxMembers,

        // 언제 열릴지 시간은 꼭 필요
        @NotNull
        LocalDateTime openAt,

        // 오픈 방식도 꼭 필요
        @NotNull
        JarOpenMode openMode,

        // 잠금 레벨도 꼭 필요 (예: HIDDEN, META_ONLY, TITLE_ONLY)
        @NotNull
        JarLockLevel lockLevel,

        // 배경을 선택하지 않은 이전 클라이언트도 그대로 저금통을 만들 수 있다.
        JarScenery scenery
) {
    public JarCreateRequest(String name, String description, JarTheme theme, Integer maxMembers,
                            LocalDateTime openAt, JarOpenMode openMode, JarLockLevel lockLevel) {
        this(name, description, theme, maxMembers, openAt, openMode, lockLevel, null);
    }
}