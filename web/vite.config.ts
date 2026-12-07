import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const isStaticTrial = process.env.VITE_STATIC_TRIAL === '1';

export default defineConfig({
  plugins: [react()],
  ...(isStaticTrial
    ? {
        base: './',
        build: {
          rollupOptions: {
            output: {
              format: 'iife',
              inlineDynamicImports: true,
              entryFileNames: 'assets/game.js',
              assetFileNames: 'assets/[name][extname]',
            },
          },
        },
      }
    : {}),
  server: {
    port: 5175,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
});
