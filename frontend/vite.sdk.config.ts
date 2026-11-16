import { defineConfig } from 'vite';

// 사이트에 붙이는 SDK: 단일 IIFE 파일(dist/sdk.js), 전역 window.SaeroGame.
export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: 'src/sdk/sdk.ts',
      name: 'SaeroGameSdk',
      formats: ['iife'],
      fileName: () => 'sdk.js',
    },
  },
});
