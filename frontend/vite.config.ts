/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { msw } from 'msw/vite';
import { fileURLToPath, URL } from 'node:url';

// MSW runs in "worker-only" mode: the worker script is served in dev and
// emitted in builds, but the app only starts it when VITE_API_MOCKING=enabled.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const mocking = (process.env.VITE_API_MOCKING ?? env.VITE_API_MOCKING) === 'enabled';
  const apiProxyTarget = process.env.VITE_API_PROXY ?? env.VITE_API_PROXY ?? 'http://127.0.0.1:8000';

  return {
    plugins: [react(), msw({ mode: 'worker-only' })],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: 5173,
      // Proxy versioned Django API and health endpoints whenever live backend mode is active.
      proxy: !mocking
        ? {
            '/api': { target: apiProxyTarget, changeOrigin: true },
            '/health': { target: apiProxyTarget, changeOrigin: true },
          }
        : undefined,
    },
    build: {
      target: 'es2022',
      sourcemap: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (/node_modules\/(three|@react-three)\//.test(id)) return 'three';
            if (/node_modules\/(react|react-dom|react-router|scheduler)\//.test(id)) return 'react';
            return undefined;
          },
        },
      },
    },
    test: {
      environment: 'jsdom',
      globals: false,
      setupFiles: ['./src/test/setup.ts'],
      css: { modules: { classNameStrategy: 'non-scoped' } },
      include: ['src/**/*.test.{ts,tsx}'],
      restoreMocks: true,
    },
  };
});
