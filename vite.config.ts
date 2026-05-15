import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],

  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      // Plotly requires 'buffer/' (with trailing slash) which is a CommonJS
      // Node.js built-in not available in browsers. Map it to the browser-compatible
      // 'buffer' npm package.
      'buffer/': path.resolve(__dirname, 'node_modules/buffer/'),
    },
  },

  // Force Vite to pre-bundle Plotly with esbuild, which handles CommonJS
  // require() calls (like require('buffer/').Buffer) better than Rollup.
  optimizeDeps: {
    include: ['plotly.js', 'buffer'],
    esbuildOptions: {
      define: {
        global: 'globalThis',
      },
    },
  },

  define: {
    // Ensure any remaining global.xxx references in Plotly work in the browser
    'global': 'globalThis',
  },

  server: {
    port: 3000,
    host: '0.0.0.0',
  },
});
