import { defineConfig, devices } from '@playwright/test';

/** Runs against the throwaway local stack, never a real Supabase project. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:5173', trace: 'retain-on-failure' },
  webServer: [
    {
      command: 'npm run stack:local',
      cwd: '../kupc-backend',
      url: 'http://127.0.0.1:5055/ready',
      reuseExistingServer: !process.env.CI || Boolean(process.env.STACK_RUNNING),
      timeout: 120_000,
    },
    {
      command: 'npm run dev -- --port 5173 --strictPort',
      env: { VITE_API_URL: 'http://localhost:5055/api/v1' },
      url: 'http://localhost:5173',
      reuseExistingServer: false,
    },
  ],
});
