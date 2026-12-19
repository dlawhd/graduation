# 로컬에서는 직접 빌드하고 CI에서는 검증한 JAR만 복사한다.
ARG JAR_SOURCE=build
# 1) Build stage
FROM eclipse-temurin:25-jdk AS build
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
FROM eclipse-temurin:25-jre
# 이 인자가 바뀌면 다음 RUN의 캐시가 만료된다. 앱 변경은 패키지 설치에 영향을 주지 않는다.
ARG RUNTIME_PACKAGE_WEEK=local
# 업로드 영상 검증에 사용하는 ffprobe는 ffmpeg 패키지에 포함된다.
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=selected /app/build/libs/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java","-Duser.timezone=Asia/Seoul","-jar","/app/app.jar"]
