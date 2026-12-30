import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  // Discover worker-only dependencies before the first file selection.
  optimizeDeps: { include: ['exceljs', '@zip.js/zip.js', 'papaparse'] },
  build: { target: 'es2022', modulePreload: false },
  worker: { format: 'iife' },
})
