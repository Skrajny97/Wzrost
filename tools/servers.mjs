// Server 1 of the game (DECISIONS.md, „Serwer 1: własna baza i własny Worker
// za drzwiami”): the same code deployed once more, with a base, a cron and a
// pace of its own (data/pace.json) and no address: the game's Worker is its
// door (src/server/door.js). The test version has a server 1 of its own.
//
// Its configuration is no second copy to keep like the game's: each release
// writes it out of the game's own (prepare-cloudflare.mjs), so a switch
// turned in the game is turned there too. What server 1 has otherwise, all
// of it, stands here. Whether there is a server 1 at all says SERVERS in
// wrangler.jsonc: "" none, and a release makes, asks for and binds nothing.
// Pure: reading, asking Cloudflare and writing are the caller's.

import { settings } from './legal-pages.mjs';

export const SERVER = '1';
// Where a release writes that configuration, in its own checkout only: it
// has the base's id in it.
export const SERVER_FILE = `wrangler.s${SERVER}.json`;
// The game's Worker knows server 1's by this name (`env.S1`).
export const DOOR = `S${SERVER}`;
// Until a release puts the real id in: not the game's own placeholder, which
// would give both of them one base in the tests.
export const NO_BASE = '00000000-0000-0000-0000-000000000001';
// Who gets to the other servers (src/server/door.js).
export const SERVERS_WORDS = ['', 'authors', 'on'];

// The switches server 1 has in place of the game's.
export const OWN_VARS = {
  PACE: SERVER,
  // No door behind the door.
  SERVERS: '',
  // The accounts are server 0's, so nobody makes one here, whatever comes.
  REGISTRATION: 'closed',
  // The draws on Discord are server 0's, or the channel would have two.
  DISCORD_PUBLIC_KEY: '',
  // Nothing is sold here until the money of both servers is counted together
  // (step 4 of the plan): the quarter's limit and the 400 zł are one for the
  // game and for a player. „Autorski Wgląd” is sold too, and its days stay on
  // the server where they were bought.
  PAYMENTS: '',
  PAYMENTS_WEB: '',
  PAYMENTS_APP: '',
  INSIGHT: '',
};

// Every part of wrangler.jsonc is on one of these two lists, so that a new
// one is decided here and not forgotten: what server 1 has as the game has
// it, and what it has of its own or not at all (the game's address, the
// page's files, the mails of the accounts). A store must never be on the
// first list: both servers would write in it.
const SAME = ['main', 'compatibility_date', 'compatibility_flags', 'triggers', 'observability', 'placement'];
const OWN = ['$schema', 'env', 'name', 'workers_dev', 'preview_urls', 'routes', 'assets', 'd1_databases', 'vars', 'send_email', 'ai', 'services'];

const deploymentOf = (config, env) => (env ? config.env[env] : config);

/** Whether the game (`env` null) or the test version ("test") has other servers. */
export const hasServers = (config, env = null) => Boolean(deploymentOf(config, env).vars.SERVERS);

/** The name of server 1's Worker, and of its base: "wzrost-s1", "wzrost-test-s1". */
export const serverName = (config, env = null) => `${deploymentOf(config, env).name}-s${SERVER}`;

/** Server 1's own configuration, out of wrangler.jsonc as read (`config`). */
export function serverConfig(config, env = null) {
  const deployment = deploymentOf(config, env);
  const unknown = Object.keys({ ...config, ...deployment }).filter((key) => !SAME.includes(key) && !OWN.includes(key));
  if (unknown.length > 0) throw new Error(`wrangler.jsonc ma „${unknown.join(', ')}”, a tools/servers.mjs nie mówi, czy serwer ${SERVER} też to ma.`);
  const name = serverName(config, env);
  return {
    name,
    ...Object.fromEntries(SAME.map((key) => [key, deployment[key] ?? config[key]])),
    workers_dev: false,
    preview_urls: false,
    d1_databases: deployment.d1_databases.map((base) => ({ ...base, database_name: name, database_id: NO_BASE })),
    vars: { ...deployment.vars, ...OWN_VARS },
  };
}

/** wrangler.jsonc (its `text`, comments and all) with server 1's Worker bound to the game's, or to the test version's. */
export function withDoor(text, env = null) {
  const config = settings(text);
  // Beside the mails: the one line that stands in both places, each with its own indent.
  const indent = env ? '      ' : '  ';
  const bound = text.replace(new RegExp(`^${indent}"send_email": .*,$`, 'm'), (line) => `${line}\n${indent}"services": [{ "binding": "${DOOR}", "service": "${serverName(config, env)}" }],`);
  const services = deploymentOf(settings(bound), env).services ?? [];
  if (deploymentOf(config, env).services || services.length !== 1 || services[0].service !== serverName(config, env)) throw new Error('Nie znaleziono w wrangler.jsonc miejsca na drzwi do serwera 1 (send_email gry).');
  return bound;
}
