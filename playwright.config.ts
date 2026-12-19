import { defineConfig, devices } from "@playwright/test";

const PORTA = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORTA}`,
    trace: "off",
  },
  webServer: {
    command: `npx next start -p ${PORTA}`,
    url: `http://localhost:${PORTA}`,
    env: { MAD_ARMAZENAMENTO: "memoria" },
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  projects: [{ name: "celular", use: { ...devices["Pixel 7"] } }],
});
