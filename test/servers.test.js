// Server 1 beside the game (DECISIONS.md, „Serwer 1: własna baza i własny
// Worker za drzwiami”): its configuration, written out of the game's own at
// each release (tools/servers.mjs), and the release's two steps
// (tools/prepare-cloudflare.mjs) against a stand-in for Cloudflare. The door
// is in test/door.test.js.

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, promisify } from 'node:util';

import { settings } from '../tools/legal-pages.mjs';
import { NO_BASE, SERVER_FILE, hasServers, serverConfig, withDoor } from '../tools/servers.mjs';
import { checkServers, loadData } from '../tools/validate-data.mjs';

const text = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
const config = settings(text);
// The same with another word in the game's own switch, which stands first there.
const withWord = (word) => text.replace(/"SERVERS": "\w*"/, `"SERVERS": "${word}"`);
const WHERE = [[null, 'the game', 'wzrost-s1'], ['test', 'the test version', 'wzrost-test-s1']];

// What of two objects is not the same, by key.
const different = (one, other) => [...new Set([...Object.keys(one), ...Object.keys(other)])].filter((key) => !isDeepStrictEqual(one[key], other[key])).sort();

describe('the configuration of server 1', () => {
  for (const [env, title, name] of WHERE) {
    test(`${title}'s is its own but for what must be otherwise`, () => {
      // What a named environment does not say, it takes from the top of the
      // file, except the stores, the bindings and the variables.
      const game = env ? { ...config, ...config.env[env] } : config;
      const one = serverConfig(config, env);
      // Workers AI comes with the release, as the game's own does (below).
      const apart = different(game, one).filter((key) => !['$schema', 'env', 'ai'].includes(key));
      assert.deepEqual(apart, ['assets', 'd1_databases', 'name', 'routes', 'send_email', 'services', 'vars', 'workers_dev']);
      // No address: only the door leads there.
      assert.deepEqual([one.name, one.workers_dev, one.preview_urls, 'routes' in one, 'assets' in one], [name, false, false, false, false]);
      // A database of its own, by the same migrations.
      const [base, ...more] = one.d1_databases;
      assert.equal(more.length, 0);
      assert.deepEqual(different(game.d1_databases[0], base), ['database_id', 'database_name']);
      assert.deepEqual([base.binding, base.database_name, base.database_id], ['DB', name, NO_BASE]);
      // Every switch of the game, but for these.
      const others = { PACE: '1', SERVERS: '', REGISTRATION: 'closed', DISCORD_PUBLIC_KEY: '' };
      assert.deepEqual(one.vars, { ...game.vars, ...others });
      // It asks the game's own Worker, to count their money together.
      assert.deepEqual(one.services, [{ binding: 'S0', service: game.name }]);
    });

    test(`a release gives ${title}'s the keys of every way of paying it has`, () => {
      const KEYS = { 'google-play': ['GOOGLE_PLAY_SERVICE_ACCOUNT'], stripe: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'], 'app-store': ['ASC_ISSUER_ID', 'APPLE_IAP_KEY_ID', 'APPLE_IAP_KEY_P8'] };
      const { vars } = serverConfig(config, env);
      const needed = [vars.PAYMENTS, vars.PAYMENTS_WEB, vars.PAYMENTS_APP].filter(Boolean).flatMap((way) => KEYS[way] ?? [`the keys of ${way}`]);
      const workflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
      const [, game, trial] = workflow.split(/^      - name: Serwer 1$/m).map((after) => after.split(/^      - name:/m)[0]);
      const step = env ? trial : game;
      const given = [...step.matchAll(/^ +(\w+): \$\{\{ secrets\.(\w+) \}\}$/gm)].map(([, name, secret]) => (name === secret ? name : `${name} from ${secret}`));
      assert.deepEqual(given.sort(), needed.sort());
      for (const name of needed) assert.match(step, new RegExp(`worker-secrets\\.mjs "\\$keys".* ${name}\\b`));
    });
  }

  test('a new part of wrangler.jsonc waits for a word on server 1', () => {
    assert.throws(() => serverConfig({ ...config, kv_namespaces: [] }), /kv_namespaces/);
    assert.throws(() => serverConfig({ ...config, env: { test: { ...config.env.test, queues: {} } } }, 'test'), /queues/);
  });

  test('in the game only the author gets to it, and the validator knows the words of the switch', () => {
    // For everybody with the author's clear word, written here too.
    assert.deepEqual([config.vars.SERVERS, config.env.test.vars.SERVERS], ['authors', 'on']);
    assert.deepEqual([hasServers(config), hasServers(settings(withWord('')))], [true, false]);
    const data = loadData();
    assert.deepEqual(checkServers(data), []);
    const problems = (SERVERS, pace = data.pace) => checkServers({ ...data, pace }, { gra: { SERVERS } }).join();
    for (const word of ['', 'authors', 'on']) assert.equal(problems(word), '', word);
    for (const word of ['ON', 'off', 'author', undefined]) assert.match(problems(word), /SERVERS \(gra\)/, word);
    assert.match(problems('on', { servers: {} }), /nie ma jego tempa/);
    assert.equal(problems('', { servers: {} }), '');
  });
});

describe('the door in the configuration', () => {
  for (const [env, title, name] of WHERE) {
    test(`${title}'s gets one line more, with server 1's Worker`, () => {
      const bound = withDoor(text, env);
      const lines = bound.split('\n');
      const added = lines.findIndex((line) => line.includes('"services"'));
      assert.equal(lines.toSpliced(added, 1).join('\n'), text);
      const services = [{ binding: 'S1', service: name }];
      assert.deepEqual(settings(bound), env ? { ...config, env: { test: { ...config.env.test, services } } } : { ...config, services });
      // Once is enough, and a file without a place for it stops here.
      assert.throws(() => withDoor(bound, env), /drzwi/);
      assert.throws(() => withDoor(text.replaceAll('"send_email"', '"emails"'), env), /drzwi/);
    });
  }
});

describe('the steps of a release', () => {
  const ID = '11111111-2222-4333-8444-555555555555';
  let cloudflare;
  let api;
  let folder;
  // Cloudflare as the tool sees it: its databases, its Workers, what it was asked.
  let account;

  before(async () => {
    cloudflare = createServer(async (request, response) => {
      const url = new URL(request.url, 'http://cloudflare');
      const path = url.pathname.replace(/^\/accounts\/[0-9a-f]{32}/, '');
      let body = '';
      for await (const part of request) body += part;
      account.asked.push(`${request.method} ${path}`);
      const answers = {
        'GET /d1/database': () => account.databases.filter((one) => one.name.includes(url.searchParams.get('name'))),
        'POST /d1/database': () => {
          const { name, primary_location_hint: place } = JSON.parse(body);
          account.databases.push({ name, uuid: ID, place });
          return account.databases.at(-1);
        },
        'GET /workers/scripts': () => account.workers.map((id) => ({ id })),
        'GET /workers/subdomain': () => ({ subdomain: 'gra' }),
      };
      const answer = !account.down && answers[`${request.method} ${path}`];
      response.writeHead(answer ? 200 : 500, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(answer ? { success: true, errors: [], result: answer() } : { success: false, errors: [{ code: 1, message: 'nie teraz' }] }));
    });
    await new Promise((resolve) => cloudflare.listen(0, '127.0.0.1', resolve));
    api = `http://127.0.0.1:${cloudflare.address().port}`;
  });
  after(() => cloudflare.close());

  beforeEach((context) => {
    account = { databases: [{ name: 'wzrost', uuid: '99999999-2222-4333-8444-555555555555' }, { name: 'wzrost-test', uuid: '88888888-2222-4333-8444-555555555555' }], workers: ['wzrost', 'wzrost-test'], asked: [], down: false };
    folder = mkdtempSync(join(tmpdir(), 'servers-'));
    context.after(() => rmSync(folder, { recursive: true }));
    writeFileSync(join(folder, 'wrangler.jsonc'), text);
  });
  const read = (file) => readFileSync(join(folder, file), 'utf8');

  // As the workflow runs it (.github/workflows/deploy.yml), in GitHub's checkout.
  async function step(...args) {
    const env = { PATH: process.env.PATH, GITHUB_ACTIONS: 'true', CLOUDFLARE_API_BASE_URL: api, CLOUDFLARE_API_TOKEN: 'klucz', CLOUDFLARE_ACCOUNT_ID: '0'.repeat(32) };
    const tool = fileURLToPath(new URL('../tools/prepare-cloudflare.mjs', import.meta.url));
    const { code = 0, stdout } = await promisify(execFile)(process.execPath, [tool, ...args], { cwd: folder, env }).catch((error) => error);
    // GitHub takes the lines that hide a word out of the log, and the word with them.
    const hidden = [...stdout.matchAll(/^::add-mask::(.+)$/gm)].map(([, word]) => word);
    const log = stdout.replace(/^::add-mask::.*\n/gm, '');
    for (const { uuid } of account.databases) assert.ok(!log.includes(uuid), log);
    return { code, log, hidden };
  }

  test('where there is no server 1, they ask Cloudflare nothing and change nothing', async () => {
    writeFileSync(join(folder, 'wrangler.jsonc'), withWord(''));
    for (const name of ['server-1', 'door']) {
      const { code, log } = await step(name);
      assert.equal(code, 0);
      assert.match(log, /Serwer 1 jest wyłączony/);
    }
    assert.deepEqual(account.asked, []);
    assert.equal(read('wrangler.jsonc'), withWord(''));
    assert.equal(existsSync(join(folder, SERVER_FILE)), false);
  });

  test('its database is made once, and its configuration written with it', async () => {
    const first = await step('server-1', 'test');
    assert.deepEqual([first.code, first.hidden], [0, [ID]]);
    assert.deepEqual(account.databases.at(-1), { name: 'wzrost-test-s1', uuid: ID, place: 'eeur' });
    const written = JSON.parse(read(SERVER_FILE));
    const expected = serverConfig(config, 'test');
    expected.d1_databases[0].database_id = ID;
    assert.deepEqual(written, { ...expected, ai: { binding: 'AI' } });
    assert.equal((await step('server-1', 'test')).code, 0);
    assert.deepEqual(account.asked, ['GET /d1/database', 'POST /d1/database', 'GET /d1/database']);
    assert.equal(read('wrangler.jsonc'), text);
  });

  test('its Worker is bound to the game only when it is there', async () => {
    const early = await step('door', 'test');
    assert.equal(early.code, 0);
    assert.match(early.log, /^::warning title=Serwer 1::/);
    assert.equal(read('wrangler.jsonc'), text);
    account.workers.push('wzrost-test-s1');
    assert.equal((await step('door', 'test')).code, 0);
    assert.equal(read('wrangler.jsonc'), withDoor(text, 'test'));
  });

  test('Cloudflare not answering stops only the step, and the game goes out as it was', async () => {
    account.down = true;
    for (const name of ['server-1', 'door']) assert.equal((await step(name, 'test')).code, 1);
    assert.equal(existsSync(join(folder, SERVER_FILE)), false);
    assert.equal(read('wrangler.jsonc'), text);
  });

  test('the game\'s own step after them finds all it needs', async () => {
    // As on the day it opens.
    writeFileSync(join(folder, 'wrangler.jsonc'), withWord('on'));
    account.workers.push('wzrost-s1', 'wzrost-test-s1');
    for (const args of [['server-1'], ['door'], []]) assert.equal((await step(...args)).code, 0, args.join());
    const game = settings(read('wrangler.jsonc'));
    assert.deepEqual([game.d1_databases[0].database_id, game.ai, game.services], [account.databases[0].uuid, { binding: 'AI' }, [{ binding: 'S1', service: 'wzrost-s1' }]]);
    assert.equal(game.env.test.services, undefined);
    writeFileSync(join(folder, 'wrangler.jsonc'), text);
    for (const args of [['server-1', 'test'], ['door', 'test'], ['wzrost-test']]) assert.equal((await step(...args)).code, 0, args.join());
    const { test: tried } = settings(read('wrangler.jsonc')).env;
    assert.deepEqual([tried.d1_databases[0].database_id, tried.services], [account.databases[1].uuid, [{ binding: 'S1', service: 'wzrost-test-s1' }]]);
  });
});
