/**
 * Browser smoke test: loads the game, checks for runtime errors, drives the
 * bean forward and captures screenshots for visual review.
 *
 * Usage: node tools/verify.mjs (with `npm run dev` running)
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const url = process.env.GAME_URL ?? 'http://localhost:5173/';
const artifacts = 'artifacts';
mkdirSync(artifacts, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('pageerror', (error) => errors.push(String(error)));

await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForSelector('#game canvas', { timeout: 20000 });
await page.waitForTimeout(2500);
await page.screenshot({ path: `${artifacts}/01-start.png` });

const timerBefore = await page.textContent('.hud-timer');

await page.keyboard.down('KeyW');
await page.waitForTimeout(2200);
await page.keyboard.up('KeyW');
await page.screenshot({ path: `${artifacts}/02-forward.png` });

await page.keyboard.press('Space');
await page.waitForTimeout(320);
await page.screenshot({ path: `${artifacts}/03-jump.png` });

const timerAfter = await page.textContent('.hud-timer');

console.log(JSON.stringify({ timerBefore, timerAfter, errors }, null, 2));
await browser.close();

if (errors.length > 0) process.exit(1);
