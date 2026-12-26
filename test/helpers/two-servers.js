// The game with its server 1 behind the door (src/server/door.js), for the
// tests: two Workers and two fresh databases in the local runtime, by the very
// configurations a release of the test version leaves (tools/servers.mjs).

import { readFileSync } from 'node:fs';
import { after, before } from 'node:test';
import { createTestHarness } from 'wrangler';

import { settings } from '../../tools/legal-pages.mjs';
import { serverConfig, withDoor } from '../../tools/servers.mjs';

// `vars`: the game's switches, and so its server 1's, but for those it has of
// its own. The versions say who answered: "zero" is the game, "jeden" server 1.
export function useTwoServers(vars = {}) {
  const text = readFileSync(new URL('../../wrangler.jsonc', import.meta.url), 'utf8');
  const workersWith = (more) => {
    const config = settings(withDoor(text, 'test'));
    // Accounts are made here as in the game, and nothing at random comes in.
    Object.assign(config.env.test.vars, { TEST_LOGINS: '', REGISTRATION: '', EVENTS: '' }, vars, more);
    const { env, ...top } = config;
    const own = { ...top, ...env.test };
    // It has no local stand-in.
    delete own.ai;
    const one = serverConfig(config, 'test');
    return {
      workers: [
        { config: { ...own, vars: { ...own.vars, APP_VERSION: 'zero' } } },
        { config: { ...one, vars: { ...one.vars, APP_VERSION: 'jeden' } } },
      ],
    };
  };
  const options = workersWith({});
  const server = createTestHarness(options);
  const zero = () => server.getWorker();
  const other = () => server.getWorker(options.workers[1].config.name);
  const baseOf = async (worker) => (await worker.getEnv()).DB;
  before(async () => {
    await server.listen();
    for (const worker of [zero(), other()]) await worker.applyD1Migrations('DB');
  });
  after(() => server.close());

  // Asks as a page does: at the game's address, whatever server the path names.
  async function ask(method, path, { body, cookie, headers = {} } = {}) {
    const response = await server.fetch(path, {
      method,
      headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
    });
    const text = await response.text();
    const set = response.headers.get('Set-Cookie');
    return { status: response.status, data: text ? JSON.parse(text) : null, cookie: set ? set.split(';')[0] : null };
  }

  // An account that plays: made with a password, its e-mail confirmed.
  async function signUp(login, { confirmed = true } = {}) {
    const { status, cookie } = await ask('POST', '/api/auth/register', { body: { login, email: `${login.toLowerCase()}@example.com`, password: 'tajnehaslo1', adult: true } });
    if (status !== 201) throw new Error(`signUp ${login}: ${status}`);
    const database = await baseOf(zero());
    if (confirmed) await database.prepare('UPDATE users SET email_confirmed_at = created_at WHERE login = ?').bind(login).run();
    return { cookie, id: await database.prepare('SELECT id FROM users WHERE login = ?').bind(login).first('id') };
  }

  return {
    server,
    zero,
    other,
    ask,
    signUp,
    bases: async () => [await baseOf(zero()), await baseOf(other())],
    // The game's own switches turned while it runs, as a release turns them.
    turn: (more) => server.update(workersWith(more)),
  };
}
