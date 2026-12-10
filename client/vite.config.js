import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev the client calls /api/* on its own origin and Vite proxies to the API,
// so the refresh-token cookie is first-party and no CORS preflight is needed.
const apiTarget = process.env.VITE_API_PROXY || 'http://localhost:4000';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': { target: apiTarget, changeOrigin: true },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    css: false,
  },
});
