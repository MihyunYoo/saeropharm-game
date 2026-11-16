import { defineConfig } from 'vite';

// 게임 화면: /play/ 아래로 빌드한다. 개발 중에는 API를 스프링 서버(8080)로 넘긴다.
export default defineConfig({
  base: '/play/',
  build: {
    outDir: 'dist/play',
    emptyOutDir: true,
  },
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
      '/media': 'http://localhost:8080',
    },
  },
});
