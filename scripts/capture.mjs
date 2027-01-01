// Capture only isolated synthetic fixtures; never attach to a personal browser profile.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { once } from 'node:events';
const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '4174' }, stdio: ['ignore', 'pipe', 'pipe'] });
let browser;
try {
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => { throw new Error('Screenshot server did not start.'); }),
  ]);
  browser = await chromium.launch(process.env.BLUEFORD_BROWSER ? { executablePath: process.env.BLUEFORD_BROWSER } : {});
  const context = await browser.newContext({ viewport: { width: 1417, height: 1034 } });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4174');
  await page.getByRole('heading', { name: 'All projects', exact: true }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await mkdir('docs', { recursive: true });
  await page.screenshot({ path: 'docs/blueford-desktop.png', fullPage: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'docs/blueford-mobile.png', fullPage: false });
  console.log('Captured synthetic desktop and mobile screenshots.');
} finally {
  await browser?.close();
  server.kill();
}
