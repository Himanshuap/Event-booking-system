import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // In development the API runs on another port. The proxy avoids needing CORS.
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
