// The game running locally, for the tools that play it in Safari's engine
// (iphone-check.mjs, webkit-cost.mjs): the browser and the database.
//
// BROWSER=chromium: that one instead; PLAYWRIGHT=<path>: where Playwright is.
// The database is the local D1 of the repo folder they run from, as the
// server's (wrangler dev); PERSIST=<folder>: another place of it;
// SQLITE=<file>: a file of node:sqlite instead.

import { execFileSync } from 'node:child_process';

const { chromium, devices, webkit } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const chrome = process.env.BROWSER === 'chromium';
export const ENGINE = chrome ? 'Chromium' : 'WebKit';

// WebKit on Linux draws with a library of its own (Skia), on a graphics chip
// that a runner does not have and the processor stands in for. That part of
// it brought the page down now and then, on any screen, and with a flight's
// worker in a few seconds (22.12.2026; `dmesg` names the thread), so it
// draws as on a processor from the start. An iPhone's Safari has none of it.
// `display`: with a window on that screen (virtual-screen.mjs).
export const openBrowser = (display = null) => {
  const window = display === null ? {} : { headless: false };
  const env = { ...process.env, ...(display !== null && { DISPLAY: display }) };
  return chrome ? chromium.launch({ ...window, env }) : webkit.launch({ ...window, env: { ...env, WEBKIT_SKIA_ENABLE_CPU_RENDERING: process.env.WEBKIT_SKIA_ENABLE_CPU_RENDERING ?? '1' } });
};

// An iPhone 13 in Poland. The local server's certificate is its own.
const { defaultBrowserType: _, ...iphone } = devices['iPhone 13'];
export const IPHONE = { ...iphone, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', ignoreHTTPSErrors: true };

/** @param {string} command */
export async function sql(command) {
  if (!process.env.SQLITE) {
    const persist = process.env.PERSIST ? ['--persist-to', process.env.PERSIST] : [];
    execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', ...persist, '--command', command], { stdio: 'ignore' });
    return;
  }
  const { DatabaseSync } = await import('node:sqlite');
  const database = new DatabaseSync(process.env.SQLITE);
  database.exec(command);
  database.close();
}
