// The game with its server 1 behind the door on this machine: two Workers and
// two fresh databases in the local runtime, by the very configurations a
// release of the test version leaves (servers.mjs). For the tests
// (test/helpers/two-servers.js), for the walk in a browser (server-choice.cjs)
// and for the look at its screens (layout-check.cjs --servers).

import { readFileSync } from 'node:fs';

import { settings } from './legal-pages.mjs';
import { serverConfig, withDoor } from './servers.mjs';

/**
 * The Workers for wrangler's createTestHarness, the game's first. `vars`: the
 * game's switches, and so its server 1's, but for those it has of its own. The
 * versions say who answered: "zero" is the game, "jeden" server 1.
 */
export function twoServers(vars = {}) {
  const config = settings(withDoor(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'), 'test'));
  // Accounts are made here as in the game, and nothing at random comes in.
  Object.assign(config.env.test.vars, { TEST_LOGINS: '', REGISTRATION: '', EVENTS: '' }, vars);
  const { env, ...top } = config;
  const own = { ...top, ...env.test };
  // It has no local stand-in.
  delete own.ai;
  const one = serverConfig(config, 'test');
  return [
    { config: { ...own, vars: { ...own.vars, APP_VERSION: 'zero' } } },
    { config: { ...one, vars: { ...one.vars, APP_VERSION: 'jeden' } } },
  ];
}

/**
 * Both of them running, for a browser: the game's address, the two databases,
 * the game's first, `confirm(login)`, which opens the link of an account's mail
 * for it, and `close()`.
 */
export async function startServers(vars) {
  const { createTestHarness } = await import('wrangler');
  const workers = twoServers(vars);
  const server = createTestHarness({ workers });
  const { url } = await server.listen();
  const databases = [];
  for (const { config } of workers) {
    const worker = server.getWorker(config.name);
    await worker.applyD1Migrations('DB');
    databases.push((await worker.getEnv()).DB);
  }
  return {
    base: `http://localhost:${url.port}`,
    databases,
    confirm: (login) => databases[0].prepare('UPDATE users SET email_confirmed_at = created_at WHERE login = ?').bind(login).run(),
    close: () => server.close(),
  };
}
