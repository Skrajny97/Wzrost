// After a deployment (tools/smoke-test.mjs): whether the iPhone app gets from
// the server what its switches in wrangler.jsonc say (APPLE_SIGN_IN, APNS,
// PAYMENTS_APP), and a browser nothing of it. A switch that is on without its
// key stays off on the server without a word, so it is asked for here.

import { readFileSync } from 'node:fs';

import { settings } from './legal-pages.mjs';

export const varsOf = (env = null) => {
  const config = settings(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  return (env ? config.env[env] : config).vars;
};

// The server's words for the app of the build 1 and later (src/server/platform.js).
const APP = { 'X-Insight-App': 'ios/1' };

/** What is not as `vars` say on the game at `url`, in words; none is well. */
export async function phoneProblems(url, vars) {
  const get = (path, headers = {}) => fetch(url + path, { headers: { 'Cache-Control': 'no-cache', ...headers }, redirect: 'manual' });
  const problems = [];
  const same = (what, is, wanted) => is === wanted || problems.push(`${what}: jest ${is}, ma być ${wanted}`);

  const app = await (await get('/api/health', APP)).json();
  same('logowanie Apple w aplikacji', app.apple, vars.APPLE_SIGN_IN === 'on');
  same('powiadomienia iPhone’a', app.push, vars.APNS === 'on');
  // Not signed in: 401 where there is a purchase, 404 where there is none.
  same('zakupy w aplikacji', (await get('/api/payments', APP)).status, vars.PAYMENTS_APP ? 401 : 404);

  const browser = await (await get('/api/health')).json();
  for (const name of ['apple', 'push']) same(`„${name}” w przeglądarce`, name in browser, false);
  if (vars.PAYMENTS_APP) for (const page of ['/zakupy-iphone', '/purchases-iphone']) same(`strona ${page}`, (await get(page)).status, 200);
  return problems;
}
