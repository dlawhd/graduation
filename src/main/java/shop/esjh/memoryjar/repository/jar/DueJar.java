// 오픈 대상 목록에서 다음 묶음을 이어 읽는 데 필요한 두 값만 가져온다.
package shop.esjh.memoryjar.repository.jar;

import java.time.LocalDateTime;

/** 오픈 대상 목록에서 다음 묶음을 이어 읽는 데 필요한 두 값만 가져온다. */
public record DueJar(Long jarId, LocalDateTime openAt) {}
