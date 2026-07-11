/// <reference types="vitest" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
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
