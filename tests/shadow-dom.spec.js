const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { INIT_SCRIPT, buildFinderScript } = require('../src/shadowFinder');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'test-page.html'), 'utf8');
const URL = 'https://q3.test/index.html';           // served from memory so reload() works like a real site
const EXPECTED_PATH = 'main-application >> #shadow(closed) >> payment-gateway >> #shadow(open) >> iframe >> #document >> button';

async function open(page, { patch = true } = {}) {
  if (patch) await page.addInitScript({ content: INIT_SCRIPT });   // must be registered BEFORE navigation
  await page.route(URL, (r) => r.fulfill({ contentType: 'text/html', body: HTML }));
  await page.goto(URL);
}
const find = (page, mode = 'describe') => page.evaluate(buildFinderScript({ mode }));

test('negative control: WITHOUT the attachShadow patch the closed root is invisible', async ({ page }) => {
  await open(page, { patch: false });
  expect(await page.evaluate(() => document.querySelector('main-application').shadowRoot)).toBeNull();
  const r = await find(page);
  console.log('[no patch] el.shadowRoot === null ; finder result =', JSON.stringify(r));
  expect(r.found).toBe(false);
});

test('finds the button by role + name across 5 refreshes while ids change', async ({ page }) => {
  await open(page);
  const seen = new Set();
  for (let i = 1; i <= 5; i++) {
    if (i > 1) await page.reload();                   // init script is re-applied automatically
    await expect.poll(async () => (await find(page)).found).toBe(true);
    const r = await find(page);
    console.log(`[refresh #${i}] data-qa=${r.dataQa}`);
    console.log(`              path=${r.path}`);
    expect(r.path).toBe(EXPECTED_PATH);
    expect(r.matches).toBe(1);
    expect([r.role, r.name]).toEqual(['button', 'Authorize Ledger']);
    expect([r.closedRoots, r.openRoots, r.iframes]).toEqual([1, 1, 1]);
    seen.add(r.dataQa);

    // real mouse click: JS returns the host <iframe>, Playwright's Frame API does the click
    const frame = await (await page.evaluateHandle(buildFinderScript({ mode: 'iframe' }))).asElement().contentFrame();
    await frame.getByRole('button', { name: 'Authorize Ledger' }).click();
    await expect(frame.getByRole('status')).toHaveText('AUTHORIZED');
    expect(await page.evaluate(() => window.__authorized)).toBe(1);
  }
  expect(seen.size).toBe(5);                           // 5 different uuids -> a static data-qa locator would have broken
  console.log(`[result] ${seen.size}/5 refreshes produced a different data-qa; the role+name locator worked every time`);
});

test("'click' mode: pure in-page JS click also works", async ({ page }) => {
  await open(page);
  await expect.poll(async () => (await find(page)).found).toBe(true);
  const r = await page.evaluate(buildFinderScript({ mode: 'click' }));
  expect(r.clicked).toBe(true);
  expect(await page.evaluate(() => window.__authorized)).toBe(1);
});
