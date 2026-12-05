import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' so the build also works from file:// (Electron) and Capacitor.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { host: true, port: 5173 },
});
