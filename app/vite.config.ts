import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Development: run the Engine or the Compose stack and proxy to it, keeping one origin.
  server: {
    proxy: {
      '/api': {
        target: process.env['ENGINE_URL'] ?? 'http://127.0.0.1:8787',
        // Keep the Host header: the Engine compares it with Origin.
        changeOrigin: false,
      },
    },
  },
});
