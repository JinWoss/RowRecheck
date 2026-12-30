import { mkdirSync } from 'node:fs'
import { defineConfig } from '@playwright/test'
mkdirSync('bench-results', { recursive: true })
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  use: {
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    acceptDownloads: true,
    baseURL: 'http://127.0.0.1:4381',
  },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4381 --strictPort',
    url: 'http://127.0.0.1:4381',
    reuseExistingServer: false,
  },
})

