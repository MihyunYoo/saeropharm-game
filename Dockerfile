# 1) 프런트엔드(게임 화면·SDK) 빌드
FROM node:20-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# 2) 서버 빌드 (프런트엔드 산출물을 정적 리소스로 포함)
FROM eclipse-temurin:17-jdk AS backend
WORKDIR /app
COPY gradlew settings.gradle build.gradle ./
COPY gradle gradle
RUN ./gradlew dependencies --no-daemon -q > /dev/null
COPY src src
COPY --from=frontend /app/frontend/dist frontend/dist
RUN ./gradlew bootJar -PskipFrontend --no-daemon -x test

# 3) 실행
FROM eclipse-temurin:17-jre
WORKDIR /app
RUN useradd --system --uid 10001 game && mkdir -p /app/media && chown game /app/media
COPY --from=backend /app/build/libs/*.jar app.jar
USER game
ENV GAME_MEDIA_DIR=/app/media
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:8080/actuator/health || exit 1
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
