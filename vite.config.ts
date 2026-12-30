import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

// Static site published on GitHub Pages under /Steam-Lab/.
// Electron builds set VITE_BASE=./ so the same bundle loads from file://.
export default defineConfig({
  base: process.env.VITE_BASE || '/Steam-Lab/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
