import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

// Static site published on GitHub Pages under /S_3La/.
// Electron builds set VITE_BASE=./ so the same bundle loads from file://.
export default defineConfig({
  base: process.env.VITE_BASE || '/S_3La/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
