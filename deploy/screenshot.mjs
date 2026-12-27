// Sends some traffic, then saves the Grafana dashboard of the rehearsal as dashboard.png.
import { createRequire } from 'node:module';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'; // Caddy's certificate for localhost is self-made
const { chromium } = createRequire(new URL('../frontend/package.json', import.meta.url))('@playwright/test');

const end = Date.now() + 75_000;
const api = 'https://localhost:8443/api/v1';
const headers = { 'Content-Type': 'application/json' };
for (let i = 0; Date.now() < end; i += 1) {
  await Promise.all([
    fetch(api + '/'),
    fetch(`${api}/jobs`),
    // A new address each time stays under the sign-in limit per account.
    fetch(`${api}/auth/login`, { method: 'POST', headers, body: JSON.stringify({ email: `visitor${i}@example.com`, password: 'wrong-password' }) }),
    fetch(`${api}/auth/register/company`, { method: 'POST', headers, body: '{}' })
  ]);
  await new Promise((resolve) => setTimeout(resolve, 1500));
}

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({
  viewport: { width: 1400, height: 1180 },
  extraHTTPHeaders: { Authorization: `Basic ${btoa('admin:rehearsal')}` }
});
await page.goto('http://localhost:3000/d/kupc?from=now-10m&to=now&kiosk', { waitUntil: 'networkidle' });
await page.getByText('Requests per second, by status').waitFor();
await page.waitForTimeout(4000);
await page.screenshot({ path: 'dashboard.png' });
await browser.close();
