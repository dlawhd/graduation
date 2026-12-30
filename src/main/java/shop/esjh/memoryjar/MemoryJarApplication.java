// 스프링을 시작해 저금통 서비스의 구성 요소를 연결한다.
package shop.esjh.memoryjar;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableScheduling;

@ConfigurationPropertiesScan
@EnableScheduling
@SpringBootApplication
public class MemoryJarApplication {

	// 스프링을 시작해 설정과 서비스 빈을 등록한다.
	public static void main(String[] args) {
		SpringApplication.run(MemoryJarApplication.class, args);
	}

}
