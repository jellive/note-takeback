import { defineConfig } from '@playwright/test'

const port = Number(process.env.E2E_PORT ?? 4817)

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}/note-takeback/`,
    browserName: 'chromium',
    headless: true,
    launchOptions: { args: ['--mute-audio'] },
    trace: 'retain-on-failure',
  },
  // The tests look at the built page, the same files that get published.
  webServer: {
    command: `vite build && vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}/note-takeback/`,
    reuseExistingServer: false,
  },
})
