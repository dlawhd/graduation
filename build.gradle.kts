// 서버를 빌드하고 실행하는 데 필요한 라이브러리와 테스트 작업을 정의한다.
import org.gradle.kotlin.dsl.testImplementation

// 서버 빌드와 의존성 관리에 사용할 플러그인을 등록한다.
plugins {
	id("java")
	id("org.springframework.boot") version "3.5.16"
	id("io.spring.dependency-management") version "1.1.7"
}

group = "com.example"
version = "0.0.1-SNAPSHOT"
description = "Demo project for Spring Boot"

// 같은 Servlet/Tomcat 10.1 계열에서 WebSocket 종료·쓰기 보안 수정을 적용한다.
extra["tomcat.version"] = "10.1.61"

// 서버를 컴파일할 자바 버전을 정한다.
java {
	toolchain {
		languageVersion = JavaLanguageVersion.of(17)
	}
}

configurations {
	compileOnly {
		extendsFrom(configurations.annotationProcessor.get())
	}
}

// 라이브러리를 내려받을 저장소를 정한다.
repositories {
	mavenCentral()
}

// 개인 PC 전용 설정은 모든 JAR 포장에서 제외한다.
// IDE·bootRun의 개발용 클래스 경로에는 유지하고, 배포 산출물에만 포함하지 않는다.
tasks.withType<Jar>().configureEach {
	exclude("**/application-local*.yml", "**/application-local*.yaml")
}

// 실행과 테스트에 필요한 라이브러리를 구분해 등록한다.
dependencies {
	implementation("org.springframework.boot:spring-boot-starter-data-jpa")
	implementation("org.springframework.boot:spring-boot-starter-web")
	// Heap과 DB 연결 풀의 읽기 전용 관리 API를 별도 내부 포트에서 제공한다.
	implementation("org.springframework.boot:spring-boot-starter-actuator")

	// ✅ WebSocket + STOMP 채팅을 사용하기 위한 의존성
	// - WebSocket: 브라우저와 서버가 계속 연결된 상태로 메시지를 주고받게 해줌
	// - STOMP: WebSocket 위에서 "/topic", "/app" 같은 주소 규칙을 쉽게 쓰게 해줌
	implementation("org.springframework.boot:spring-boot-starter-websocket")
	implementation("org.mariadb.jdbc:mariadb-java-client")
	implementation("org.springframework.boot:spring-boot-starter-validation")
	implementation("org.flywaydb:flyway-core")
	runtimeOnly("org.flywaydb:flyway-mysql")

	implementation("org.springframework.boot:spring-boot-starter-security")
	implementation("org.springframework.boot:spring-boot-starter-oauth2-client")
	implementation("com.yubico:webauthn-server-core:2.10.1")

	// ✅ Memory Jar 자체 로그인 비밀번호를 Argon2id로 안전하게 Hash하기 위해 사용
	//
	// Spring Security의 Argon2PasswordEncoder는
	// 내부적으로 Bouncy Castle 구현이 필요하다.
	//
	// 사용자가 입력한 비밀번호 원문을 DB에 저장하지 않고
	// 되돌릴 수 없는 안전한 Hash 값으로 바꾸는 데 사용한다.
	implementation("org.bouncycastle:bcprov-jdk18on:1.85.2")

	// Redis
	// implementation("org.springframework.boot:spring-boot-starter-data-redis")

	// ✅ S3 업로드용
	implementation(platform("software.amazon.awssdk:bom:2.31.67"))
	implementation("software.amazon.awssdk:s3")
	// 이미 S3 런타임에 포함된 같은 버전의 HTTP 클라이언트를 로컬 구간 관찰에서도 컴파일 참조한다.
	implementation("software.amazon.awssdk:apache-client")
	implementation("software.amazon.awssdk:sts")
	// AI Draft 원본 이미지를 동기 심사할 때 AWS Rekognition을 사용한다.
	implementation("software.amazon.awssdk:rekognition")

	// ✅ Memory Jar 회원가입 인증메일을 AWS SES로 발송하기 위한 SDK
	implementation("software.amazon.awssdk:sesv2")

	// ✅ 이미지 썸네일 생성용
	implementation("net.coobird:thumbnailator:0.4.20")
	// 외부에서 업로드한 WebP 이미지를 서버에서 실제 바이트 기준으로 읽기 위한 ImageIO 플러그인
	implementation("com.twelvemonkeys.imageio:imageio-webp:3.13.1")

	implementation("io.jsonwebtoken:jjwt-api:0.12.5")
	runtimeOnly("io.jsonwebtoken:jjwt-impl:0.12.5")
	runtimeOnly("io.jsonwebtoken:jjwt-jackson:0.12.5")

	compileOnly("org.projectlombok:lombok")
	annotationProcessor("org.projectlombok:lombok")
	developmentOnly("org.springframework.boot:spring-boot-docker-compose")


	testImplementation("org.springframework.boot:spring-boot-starter-test")
	testImplementation("org.springframework.security:spring-security-test")
	// WebAuthn 시험에서 인증기 응답과 공개 키를 실제 CBOR 형식으로 생성한다.
	testImplementation("com.upokecenter:cbor:4.5.6")

	// 통합테스트용
	testImplementation("org.testcontainers:junit-jupiter")
	testImplementation("org.testcontainers:mariadb")
	testImplementation ("com.h2database:h2")
	testImplementation("org.springframework.boot:spring-boot-testcontainers")
	// 격리 컨테이너의 시험 전용 launcher도 동일한 JUnit 실행 API를 사용한다.
	testImplementation("org.junit.platform:junit-platform-launcher")
}

// 공통 테스트 실행 환경을 설정한다.
tasks.withType<Test> {
	useJUnitPlatform()

	// 테스트 실행 시 application-test.yml을 기본으로 읽게 한다.
	// GitHub Actions, 로컬 Gradle 테스트에서 OAuth2/JWT 테스트용 설정이 빠지지 않도록 한다.
	systemProperty("spring.profiles.active", "test")
	// 전체 검증에서 서로 다른 Spring 설정의 DB 풀이 누적되지 않도록 오래된 테스트 컨텍스트를 닫는다.
	// 운영 DB 연결 설정은 바꾸지 않는다.
	systemProperty("spring.test.context.cache.maxSize", "8")
}

// 운영 애플리케이션을 띄우지 않고 임시 DB와 대역 경계만 사용하는 통합 검증이다.
tasks.register<Test>("isolatedIntegrationTest") {
	group = "verification"
	description = "Runs isolated integration tests with disposable MariaDB and no real provider clients"
	testClassesDirs = sourceSets.test.get().output.classesDirs
	classpath = sourceSets.test.get().runtimeClasspath
	filter { includeTestsMatching("shop.esjh.memoryjar.isolated.*") }
	environment("AWS_EC2_METADATA_DISABLED", "true")
}

// 호스트 Gradle 캐시·AWS 설정을 컨테이너에 공유하지 않고 필요한 클래스와 JAR만 복사한다.
tasks.register<Sync>("isolatedE2eBundle") {
	dependsOn(tasks.testClasses)
	into(layout.buildDirectory.dir("isolated-e2e-runtime"))
	from(sourceSets.main.get().output.classesDirs) { into("classes/main") }
	from(sourceSets.test.get().output.classesDirs) { into("classes/test") }
	from(layout.buildDirectory.dir("resources/main")) {
		into("resources/main")
		exclude("application-local.yml", "application-prod.yml")
	}
	from(layout.buildDirectory.dir("resources/test")) { into("resources/test") }
	from(configurations.testRuntimeClasspath) { into("lib") }
}

// 운영 프롬프트를 바꾸지 않고 서버에서만 수동 비교할 작은 도구다.
// Spring을 시작하지 않으며, API Token이나 실제 사진은 이 산출물에 포함하지 않는다.
val aiPromptComparisonJar by tasks.registering(Jar::class) {
	dependsOn(tasks.testClasses)
	archiveFileName.set("memoryjar-ai-prompt-compare.jar")
	from(sourceSets.test.get().output.classesDirs) {
		include("shop/esjh/memoryjar/service/ai/AiPromptComparisonTool.class",
			"shop/esjh/memoryjar/service/ai/AiPromptComparisonTool\$*.class")
	}
	from("src/test/resources") { include("ai/prompt-candidates/*.txt") }
	// 배포된 기존 Catalog와 비교 기준이 다르면 외부 호출 전에 멈춘다.
	from("src/main/resources/ai/prompts") {
		include("base-v2.txt", "cute-2d-v2.txt", "hand-drawn-v1.txt")
		into("ai/comparison-baseline")
	}
}

tasks.processTestResources {
	from("src/main/resources/ai/prompts") {
		include("base-v2.txt", "cute-2d-v2.txt", "hand-drawn-v1.txt")
		into("ai/comparison-baseline")
	}
}

tasks.register<Zip>("aiPromptComparisonBundle") {
	dependsOn(aiPromptComparisonJar)
	archiveFileName.set("memoryjar-ai-prompt-compare.zip")
	destinationDirectory.set(layout.buildDirectory.dir("distributions"))
	from(aiPromptComparisonJar.flatMap { it.archiveFile })
	from("tools/ai-prompt-compare") { include("run.sh", "README.md") }
}
