import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Dev: forward /api and /uploads to the Node server so no CORS setup is needed
    proxy: { '/api': 'http://localhost:4000', '/uploads': 'http://localhost:4000' }
  }
});
