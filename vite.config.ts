import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5180 },
  // One local bundle with ~50 labs; splitting is not worth it for a learning app.
  build: { chunkSizeWarningLimit: 1500 },
});
