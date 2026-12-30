# 서버 실행에 필요한 파일을 컨테이너 이미지로 묶는다.
# 로컬에서는 직접 빌드하고 CI에서는 검증한 JAR만 복사한다.
ARG JAR_SOURCE=build
# 1) Build stage
FROM eclipse-temurin:17-jdk AS build
WORKDIR /app

COPY gradlew .
COPY gradle gradle
COPY build.gradle.kts settings.gradle.kts ./
RUN chmod +x gradlew

COPY src src
RUN ./gradlew --no-daemon clean bootJar

FROM scratch AS prebuilt
COPY ci-artifact/app.jar /app/build/libs/app.jar

FROM ${JAR_SOURCE} AS selected

# 2) Run stage
FROM eclipse-temurin:17-jre
# 이 인자가 바뀌면 다음 RUN의 캐시가 만료된다. 앱 변경은 패키지 설치에 영향을 주지 않는다.
ARG RUNTIME_PACKAGE_WEEK=local
# 업로드 영상 검증에 사용하는 ffprobe는 ffmpeg 패키지에 포함된다.
RUN sed -i 's|http://|https://|g' /etc/apt/sources.list.d/ubuntu.sources \
    && apt-get -o Acquire::Retries=3 update && apt-get -o Acquire::Retries=3 install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
RUN groupadd --gid 10001 memoryjar && useradd --uid 10001 --gid 10001 --create-home --shell /usr/sbin/nologin memoryjar
WORKDIR /app
COPY --from=selected /app/build/libs/*.jar app.jar
# 실행 파일은 root 소유로 두고 임시 파일은 JVM의 /tmp를 사용한다.
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java","-Duser.timezone=Asia/Seoul","-jar","/app/app.jar"]
