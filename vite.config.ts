/// <reference types="vitest" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { execSync } from 'child_process';
import { defineConfig } from 'vite';
import pkg from './package.json';

let commitHash = 'dev';
let gitBranch = 'main';
try {
  commitHash = execSync('git rev-parse --short HEAD').toString().trim();
  gitBranch = execSync('git rev-parse --abbrev-ref HEAD').toString().trim();
} catch {
  // git not available in environment
}

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __GIT_COMMIT_HASH__: JSON.stringify(commitHash),
    __GIT_BRANCH__: JSON.stringify(gitBranch),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3000,
    host: 'localhost',
    open: true,
    headers: {
      // Required for SharedArrayBuffer, which ffmpeg.wasm needs for multi-threaded mode
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  optimizeDeps: {
    // Exclude ffmpeg packages from Vite's dep optimizer.
    // The @ffmpeg/ffmpeg package contains a worker.js that Vite tries to resolve
    // as an optimizable dep, but it's not compatible with the optimizer and will
    // break the worker. This matches the warning seen in the terminal.
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util', '@ffmpeg/core', '@ffmpeg/core-mt'],
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
  build: {
    chunkSizeWarningLimit: 5000,
    rollupOptions: {
      output: {
        manualChunks: {
          plotly: ['plotly.js-dist-min'],
          recharts: ['recharts'],
          ffmpeg: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
          vendor: ['react', 'react-dom', 'zustand', 'lucide-react', 'motion'],
        },
      },
    },
  },
});
