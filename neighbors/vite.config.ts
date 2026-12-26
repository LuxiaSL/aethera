import { resolve } from 'path';
import { defineConfig } from 'vite';

/** Builds into the site's static tree; the bundle in git is what deploys (see oikos/vite.config.ts). */
export default defineConfig({
  build: {
    outDir: resolve(__dirname, '../aethera/static/neighbors'),
    emptyOutDir: false,
    rollupOptions: {
      input: resolve(__dirname, 'src/main.ts'),
      output: { entryFileNames: 'neighbors.js', format: 'iife' },
    },
  },
});
