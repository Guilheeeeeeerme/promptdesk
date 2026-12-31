import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { resolve } from 'node:path';

const live = process.env.PD_LIVE === '1';
const home = live ? 'https://promptdesk.gflab.dev/' : 'http://localhost:8080/demo.html';
const support = live ? 'https://promptdesk-support.gflab.dev/' : home;
const api = live ? 'https://promptdesk-api.gflab.dev' : 'http://localhost:3000';
const origins = new Set([new URL(home).origin, new URL(support).origin, api]);

function monitor(page: Page, failures: string[]) {
  page.on('pageerror', error => failures.push(error.name));
  page.on('console', event => {
    if (event.type() === 'error' && !event.text().includes('401 (Unauthorized)')) {
      failures.push('console error at ' + event.location().lineNumber);
    }
  });
  page.on('request', req => {
    const url = new URL(req.url());
    if (/^https?:$/.test(url.protocol) && !origins.has(url.origin)) failures.push('external request');
  });
  page.on('response', res => {
    const url = new URL(res.url());
    if (res.status() >= 400 && !(res.status() === 401 && url.href === api + '/session')) {
      failures.push(res.status() + ' ' + url.pathname);
    }
  });
  page.on('requestfailed', req => {
    const path = new URL(req.url()).pathname;
    if (req.failure()?.errorText !== 'net::ERR_ABORTED') failures.push('network error ' + path);
  });
}

async function screen(page: Page, info: TestInfo, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  if (process.env.PD_CAPTURE !== '1') return;
  const filename = name + '-' + info.project.name + '.png';
  await page.screenshot({
    fullPage: true,
    animations: 'disabled',
    path: live ? resolve(__dirname, '../../docs/screenshots', filename) : info.outputPath(filename),
  });
}

async function enter(page: Page) {
  await page.getByRole('button', { name: 'Try Live Demo' }).first().click();
  await expect(page).toHaveURL(/#\/dashboard$/);
}

async function countMessages(page: Page) {
  return page.evaluate(async endpoint => {
    const res = await fetch(endpoint, { credentials: 'include' });
    if (!res.ok) return -1;
    return (await res.json()).messages.length;
  }, api + '/session');
}

test('visitor completes a guided case, retains history and resets it', async ({ browser, page }, info) => {
  const failures: string[] = [];
  monitor(page, failures);
  await page.goto(home);
  await expect(page.getByRole('button', { name: 'Try Live Demo' }).first()).toBeVisible();
  await screen(page, info, 'landing');
  await enter(page);
  const nav = (name: string) => page.getByRole('link', { name, exact: true }).first();
  await expect(nav('Guidelines')).toBeVisible();
  await screen(page, info, 'dashboard');
  await nav('Settings').click();
  await expect(page).toHaveURL(/#\/settings$/);
  await screen(page, info, 'settings');
  await nav('Guidelines').click();
  await expect(page).toHaveURL(/#\/guidelines$/);
  await screen(page, info, 'guidelines');

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  let completedEvent = false;
  cdp.on('Network.eventSourceMessageReceived', ({ data }) => {
    if (data.includes('"status":"done"')) completedEvent = true;
  });
  const scenario = ['desktop', 'tablet', 'mobile'].indexOf(info.project.name);
  await page.getByRole('link', { name: 'Try scenario' }).nth(scenario).click();
  await expect(page).toHaveURL(url => url.href.startsWith(support) && url.hash.includes('/inbox'));
  const field = page.getByRole('textbox', { name: 'Customer message' });
  await expect(field).not.toHaveValue('');
  const sample = await field.inputValue();
  if (live) {
    const cookies = await page.context().cookies(api);
    expect(cookies.length).toBeGreaterThan(0);
    expect(cookies.every(c => c.secure && c.httpOnly && c.domain === new URL(api).hostname)).toBe(true);
    const clean = await page.evaluate(async () => {
      const assets = performance.getEntriesByType('resource')
        .map(item => new URL(item.name))
        .filter(item => item.origin === location.origin && item.pathname.endsWith('.js'));
      if (!assets.length) return false;
      const scripts = await Promise.all(assets.map(async item => (await fetch(item)).text()));
      return scripts.every(script => !/ferredemo\.dev|AIza[\w-]{35}|-----BEGIN PRIVATE KEY-----/.test(script));
    });
    expect(clean, 'Review client bundles for legacy hosts or credential patterns').toBe(true);
  }
  const started = Date.now();
  const accepted = page.waitForResponse(r => r.url() === api + '/messages' && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Send message' }).click();
  expect((await accepted).status()).toBe(202);
  const reply = page.locator('[data-provider="gemini"], [data-provider="simulation"]').last();
  await expect(reply).toBeVisible({ timeout: 35_000 });
  await expect(reply).not.toBeEmpty();
  const provider = await reply.getAttribute('data-provider');
  console.log(info.project.name, provider, 'click to visible reply (ms)', Date.now() - started);
  await expect.poll(() => completedEvent).toBe(true);
  await screen(page, info, 'inbox');
  await page.reload();
  await expect(reply).toBeVisible();
  await expect(page.getByText(sample, { exact: true }).first()).toBeVisible();
  await nav('Dashboard').click();
  await expect(page).toHaveURL(home + '#/dashboard');
  await nav('History').click();
  await expect(page).toHaveURL(/#\/history$/);
  await expect(page.getByText(sample, { exact: true }).first()).toBeVisible();
  await screen(page, info, 'history');
  expect(await countMessages(page)).toBe(1);

  if (info.project.name === 'desktop') {
    const visitor = await browser.newPage();
    try {
      monitor(visitor, failures);
      await visitor.goto(home);
      await enter(visitor);
      await visitor.getByRole('link', { name: 'History', exact: true }).first().click();
      expect(await countMessages(visitor)).toBe(0);
      await expect(visitor.getByText(sample, { exact: true })).toHaveCount(0);
      expect(await countMessages(page)).toBe(1);
    } finally {
      await visitor.close();
    }
  }

  const reset = page.waitForResponse(r => r.url() === api + '/reset' && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Reset demo' }).click();
  await page.getByRole('button', { name: 'Start over' }).click();
  expect((await reset).ok()).toBe(true);
  await expect.poll(() => countMessages(page)).toBe(0);
  expect(failures).toEqual([]);
  if (process.env.PD_REQUIRE_GEMINI === '1') expect(provider).toBe('gemini');
});

test('session errors are actionable without submitting another case', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'One client-side error check per run');
  await page.route(api + '/session', route => route.fulfill({
    status: 429,
    headers: {
      'access-control-allow-origin': new URL(home).origin,
      'access-control-allow-credentials': 'true',
    },
    json: { error: 'limited' },
  }));
  await page.goto(home);
  await enter(page);
  await expect(page.getByText(/Usage limit reached/)).toBeVisible();
});

test('temporary case survives a stream outage and the page handles expiry', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop' || live, 'Synthetic faults run on localhost only');
  let attempts = 0;
  page.on('request', r => {
    if (r.url() === api + '/session' && r.method() === 'POST') attempts++;
  });
  await page.clock.install();
  await page.route(api + '/events', route => route.abort());
  await page.route(api + '/messages', route => route.fulfill({
    status: 429,
    headers: {
      'access-control-allow-origin': new URL(home).origin,
      'access-control-allow-credentials': 'true',
    },
    json: { error: 'limited' },
  }));
  await page.goto(home + '#/inbox/returns');
  const field = page.getByRole('textbox', { name: 'Customer message' });
  await field.fill('Can I return an unread book?');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByText(/Usage limit reached/)).toBeVisible();
  await expect(field).toHaveValue('Can I return an unread book?');
  const poll = page.waitForResponse(r => r.url() === api + '/session' && r.request().method() === 'GET');
  await page.clock.fastForward(5000);
  expect((await poll).ok()).toBe(true);
  await page.context().clearCookies();
  await page.clock.fastForward(31 * 60 * 1000);
  await expect(page.getByText(/Your private demo has expired/)).toBeVisible();
  // The API clock never moved. Restore client time before requesting a fresh TTL.
  await page.clock.setSystemTime(new Date());
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(field).toBeVisible();
  expect(attempts).toBe(2);
});
