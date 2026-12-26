import { defineConfig } from '@playwright/test'

const sizes = [[360, 640], [390, 844], [768, 1024]] as const

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  timeout: 20_000,
  expect: { timeout: 4_000 },
  reporter: 'list',
  forbidOnly: !!process.env.CI,
  use: { actionTimeout: 4_000, baseURL: 'http://localhost:4173', hasTouch: true, trace: 'off' },
  projects: sizes.flatMap(([width, height]) =>
    (['no-preference', 'reduce'] as const).map((reducedMotion) => ({
      name: `${width}${reducedMotion === 'reduce' ? '-reduced' : ''}`,
      use: { viewport: { width, height }, contextOptions: { reducedMotion } },
    }))),
  webServer: {
    command: 'pnpm build:test && pnpm --filter @putyouat/web preview --port 4173 --strictPort',
    port: 4173,
    reuseExistingServer: !process.env.CI,
  },
})
