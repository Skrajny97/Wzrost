// The game running locally, for the tools that play it in Safari's engine
// (iphone-check.mjs, iphone-glade.mjs, webkit-cost.mjs): the browser, a
// finger on its screen and the database.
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

// A finger on the page, put down, moved and taken away: touches as a phone's
// screen gives them, where Playwright has only a tap. In Chromium it moves
// what can be moved under it. WebKit on Linux has the touches but not the
// phone's own gestures, so there whoever drags also scrolls (`scroll`, by so
// many pixels), and the page is moved as a phone moves it, by the browser.
export async function fingerOf(page) {
  const at = (x, y) => [{ x: Math.round(x), y: Math.round(y), id: 0 }];
  if (chrome) {
    const session = await page.context().newCDPSession(page);
    const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    return { down: (x, y) => send('touchStart', at(x, y)), move: (x, y) => send('touchMove', at(x, y)), up: () => send('touchEnd', []), scroll: null };
  }
  // The browser's own session, which Playwright (1.56.1) keeps to itself.
  const session = page._connection.toImpl(page).delegate._pageProxySession;
  const send = (type, x, y) => session.send('Input.dispatchTouchEvent', { type, modifiers: 0, touchPoints: at(x, y) });
  return {
    down: (x, y) => send('touchStart', x, y),
    move: (x, y) => send('touchMove', x, y),
    up: (x, y) => send('touchEnd', x, y),
    scroll: (x, y, across, down) => session.send('Input.dispatchWheelEvent', { x: Math.round(x), y: Math.round(y), modifiers: 0, deltaX: across, deltaY: down }),
  };
}

// In the page: as hidden, or in view again, for its own scripts.
export const hide = (hidden) => {
  Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
  Object.defineProperty(document, 'visibilityState', { value: hidden ? 'hidden' : 'visible', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};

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
