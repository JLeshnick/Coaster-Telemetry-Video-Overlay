/// <reference types="vitest" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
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
  },
  test: {
    environment: 'jsdom',
  },
  build: {
    chunkSizeWarningLimit: 1500,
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
