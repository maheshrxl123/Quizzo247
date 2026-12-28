import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Load shared root .env while exposing ONLY non-secret public variables to the browser bundle.
  // Never add SESSION_SECRET, AI_CONFIG_ENCRYPTION_KEY, ADMIN_BOOTSTRAP_PASSWORD,
  // CLOUDINARY_API_SECRET, or GEMINI_API_KEY to envPrefix.
  envDir: path.resolve(__dirname, '../..'),
  envPrefix: ['VITE_', 'FIREBASE_', 'APP_URL'],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
    },
  },
});
