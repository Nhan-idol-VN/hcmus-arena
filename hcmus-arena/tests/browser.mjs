import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

// Visitors without an account browse every tab in the demo. Run against `npm run dev`.
const url = (process.env.ARENA_TEST_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const origin = 'https://arena-test.supabase.co';
const archive = JSON.parse(await readFile(new URL('../public/catalog-2025.json', import.meta.url), 'utf8'));
const tabs = ['Dashboard', 'Problemset', 'Random Problem', 'Virtual Contest', 'Analytics', 'Leaderboard', 'Settings'];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, channel: 'chromium' });

async function open(mode, viewport) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
  const errors = [], forbidden = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (/\/auth\/v1\/|\/rest\/v1\/(rpc|notifications|bookmarks)|\/api\/check-ac/.test(request.url())) forbidden.push(request.url());
  });
  const config = mode === 'live' ? { mode, supabaseUrl: origin, supabasePublishableKey: 'sb_publishable_test' }
    : { mode, supabaseUrl: '', supabasePublishableKey: '' };
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'export const CONFIG=' + JSON.stringify(config) }));
  await page.route(origin + '/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/catalog_problems')) return route.fulfill({ json: [{ id: archive.problems[0].id }] });
    if (path.endsWith('/catalog_contests')) return route.fulfill({ json: [{ id: archive.contests[0].cf_contest_id }] });
    return route.fulfill({ status: 401, json: {} });
  });
  return { page, errors, forbidden };
}

async function browseAllTabs(page) {
  const button = name => page.getByRole('button', { name, exact: true });
  await page.getByText('Demo mode.', { exact: true }).waitFor();
  for (const name of tabs) {
    await page.getByRole('link', { name, exact: true }).click();
    if (name === 'Random Problem') await page.getByText(/[1-9]\d* matching problems/).waitFor();
    else await page.getByRole('heading', { name: name === 'Dashboard' ? 'Team Dashboard' : name, exact: true }).waitFor();
    assert.ok(await page.getByText('Demo mode.', { exact: true }).isVisible(), name + ' is labelled as a demo');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ' fits the viewport');
  }
}

try {
  // Deployed site, signed out: the sign-in screen offers the demo.
  {
    const { page, errors, forbidden } = await open('live', { width: 1440, height: 1000 });
    await page.goto(url + '/');
    await page.getByRole('heading', { name: 'Team sign-in' }).waitFor();
    const authStorage = () => page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('arena.auth.')));
    const before = await authStorage();
    await page.getByRole('link', { name: 'Explore demo' }).click();
    await browseAllTabs(page);
    const button = name => page.getByRole('button', { name, exact: true });

    await page.getByRole('link', { name: 'Random Problem', exact: true }).click();
    await button('Pick random problem').click();
    const openProblem = page.getByRole('link', { name: 'Open in Codeforces' });
    await openProblem.waitFor();
    assert.match(await openProblem.getAttribute('href'), /^https:\/\/codeforces\.com\//);
    assert.equal(await button('View all').count(), 0);

    await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    await button('Simulate AC').click();
    await page.waitForFunction(() => document.querySelector('[data-counter=total]').dataset.value === '1');

    await page.getByRole('link', { name: 'Leaderboard', exact: true }).click();
    assert.doesNotMatch(await page.locator('tbody').innerText(), /null|undefined/);

    // The demo writes only its own storage and leaves the sign-in record as it found it.
    assert.deepEqual(await authStorage(), before);
    const keys = await page.evaluate(() => Object.keys(localStorage));
    assert.deepEqual(keys.filter(key => !key.startsWith('arena.auth.')), ['hcmus-arena-demo-v1']);

    await page.getByRole('link', { name: 'Sign in', exact: true }).click();
    await page.getByRole('heading', { name: 'Team sign-in' }).waitFor();
    assert.deepEqual(errors, []);
    assert.deepEqual(forbidden, []);
  }
  // Direct link on a phone.
  {
    const { page, errors, forbidden } = await open('live', { width: 390, height: 844 });
    await page.goto(url + '/?demo#dashboard');
    await page.getByRole('heading', { name: 'Team Dashboard' }).waitFor();
    await browseAllTabs(page);
    assert.deepEqual(errors, []);
    assert.deepEqual(forbidden, []);
  }
  // A clone without Supabase settings opens the demo directly.
  {
    const { page, errors, forbidden } = await open('demo', { width: 1280, height: 900 });
    await page.goto(url + '/');
    await browseAllTabs(page);
    assert.equal(await page.getByRole('link', { name: 'Sign in', exact: true }).count(), 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(forbidden, []);
  }
  console.log('Demo browsing passed: signed-out entry, direct link, mobile and local clone.');
} finally {
  await browser.close();
}
