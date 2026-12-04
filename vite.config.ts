import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative asset paths, so the same build works at a domain root or in a subfolder
  // such as https://<user>.github.io/<repo>/ (the app uses hash routes).
  base: './',
  server: { port: 5180 },
  // One bundle (about 2 MB, 700 KB gzipped) for every lab, service and page.
  build: { chunkSizeWarningLimit: 2500 },
});
