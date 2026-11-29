import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    allowedHosts: ['127.0.0.1', 'localhost'],
    fs: { allow: [fileURLToPath(new URL('../..', import.meta.url))], deny: ['**/.env*', '**/.git/**', '**/data/**', '**/*.sqlite*'] },
  },
  build: { outDir: 'dist', emptyOutDir: true },
});
