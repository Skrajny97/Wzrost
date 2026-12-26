// Run by the deploy workflow before migrations and `wrangler deploy`.
// Makes sure the Cloudflare account has a workers.dev subdomain and the D1
// database exists, then writes the database ID into wrangler.jsonc. The file
// is changed only in the CI checkout; the repository keeps the placeholder.
// Without an argument it prepares the live game's database; the test version
// names its own: node tools/prepare-cloudflare.mjs wzrost-test
//
// Server 1 (tools/servers.mjs), the game's or, with "test", the test version's,
// each a step of its own, and nothing at all where SERVERS is empty:
//   node tools/prepare-cloudflare.mjs server-1 [test]
//     makes sure its database exists and writes its configuration out of the
//     game's (wrangler.s1.json), for its migrations and its Worker;
//   node tools/prepare-cloudflare.mjs door [test]
//     binds its Worker to the game's in wrangler.jsonc, if it is there.

import { readFileSync, writeFileSync } from 'node:fs';

import { settings } from './legal-pages.mjs';
import { SERVER, SERVER_FILE, hasServers, serverConfig, serverName, withDoor } from './servers.mjs';

const CONFIG_FILE = 'wrangler.jsonc';
// The tests put a stand-in for Cloudflare here (the name wrangler reads too).
const API = process.env.CLOUDFLARE_API_BASE_URL ?? 'https://api.cloudflare.com/client/v4';
const PLACEHOLDER_ID = '00000000-0000-0000-0000-000000000000';
// Eastern Europe: the D1 region closest to players in Poland.
const LOCATION_HINT = 'eeur';
const SUBDOMAIN_CANDIDATES = ['wzrost', 'wzrost-gra'];

const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();

function fail(message, errors = []) {
  console.log(`::error::${message}`);
  for (const error of errors) console.log(`Cloudflare: [${error.code}] ${error.message}`);
  const codes = errors.map((error) => error.code);
  if (codes.includes(10000) || codes.includes(9109)) {
    console.log(
      'Wskazówka: token nie ma wymaganych uprawnień. Utwórz nowy linkiem z README (sekcja „Token API”).',
    );
  }
  if (codes.includes(7003) || codes.includes(7000)) {
    console.log('Wskazówka: sprawdź sekret CLOUDFLARE_ACCOUNT_ID (32 znaki z adresu panelu Cloudflare).');
  }
  process.exit(1);
}

async function api(method, path, body) {
  const response = await fetch(`${API}/accounts/${accountId}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok && data.success === true, result: data.result, errors: data.errors ?? [] };
}

const hasError = (response, code) => response.errors.some((error) => error.code === code);

// The logs of a public repository are read by anyone: from here on GitHub puts
// *** in place of the database's id in all that this job prints, wrangler's
// own words too.
function hidden(id) {
  if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${id}`);
  return id;
}

async function ensureSubdomain() {
  const current = await api('GET', '/workers/subdomain');
  if (current.ok) {
    console.log(`Subdomena workers.dev: ${current.result.subdomain}.workers.dev`);
    return;
  }
  // 10007: the account has no workers.dev subdomain yet.
  if (!hasError(current, 10007)) fail('Nie udało się odczytać subdomeny workers.dev.', current.errors);

  const random = Math.random().toString(36).slice(2, 8);
  for (const candidate of [...SUBDOMAIN_CANDIDATES, `wzrost-${random}`]) {
    const created = await api('PUT', '/workers/subdomain', { subdomain: candidate });
    if (created.ok) {
      console.log(
        `Założono subdomenę ${candidate}.workers.dev. Można ją zmienić w panelu Cloudflare (Workers & Pages).`,
      );
      return;
    }
    // 10031: this name is already taken by another account.
    if (!hasError(created, 10031)) fail('Nie udało się założyć subdomeny workers.dev.', created.errors);
  }
  fail('Wszystkie proponowane nazwy subdomeny workers.dev są zajęte. Załóż ją ręcznie w panelu Cloudflare.');
}

async function ensureDatabase(name) {
  const list = await api('GET', `/d1/database?name=${encodeURIComponent(name)}`);
  if (!list.ok) fail('Nie udało się odczytać listy baz D1.', list.errors);
  const existing = list.result.find((database) => database.name === name);
  if (existing) {
    console.log(`Baza D1 „${name}” istnieje.`);
    return hidden(existing.uuid);
  }

  const created = await api('POST', '/d1/database', { name, primary_location_hint: LOCATION_HINT });
  if (!created.ok) fail(`Nie udało się utworzyć bazy D1 „${name}”.`, created.errors);
  console.log(`Utworzono bazę D1 „${name}”, region ${LOCATION_HINT}.`);
  return hidden(created.result.uuid);
}

async function prepareServer(env) {
  const one = serverConfig(settings(readFileSync(CONFIG_FILE, 'utf8')), env);
  one.d1_databases[0].database_id = await ensureDatabase(one.name);
  // Workers AI translates the chat there too; it has no local stand-in, so
  // only a release has it (as the game's, below).
  writeFileSync(SERVER_FILE, `${JSON.stringify({ ...one, ai: { binding: 'AI' } }, null, 2)}\n`);
  console.log(`Serwer ${SERVER}: ustawienia Workera „${one.name}” zapisane na podstawie ustawień gry.`);
}

// Only a Worker that is there: a binding to one that is not would stop the
// game's own deployment.
async function openDoor(env) {
  const text = readFileSync(CONFIG_FILE, 'utf8');
  const name = serverName(settings(text), env);
  const workers = await api('GET', '/workers/scripts');
  if (!workers.ok) fail('Nie udało się odczytać listy Workerów.', workers.errors);
  if (!workers.result.some((worker) => worker.id === name)) {
    console.log(`::warning title=Serwer ${SERVER}::Nie ma Workera „${name}”, więc gra wychodzi bez drzwi do serwera ${SERVER}.`);
    return;
  }
  writeFileSync(CONFIG_FILE, withDoor(text, env));
  console.log(`Serwer ${SERVER}: Worker „${name}” podpięty do gry.`);
}

const [job, which = null] = process.argv.slice(2);
const serverJob = { 'server-1': prepareServer, door: openDoor }[job];
// Before anything else: without other servers this asks Cloudflare nothing.
if (serverJob && !hasServers(settings(readFileSync(CONFIG_FILE, 'utf8')), which)) {
  console.log(`Serwer ${SERVER} jest wyłączony (SERVERS w ${CONFIG_FILE}).`);
  process.exit(0);
}

if (!token || !accountId) {
  fail('Brakuje sekretów CLOUDFLARE_API_TOKEN lub CLOUDFLARE_ACCOUNT_ID (instrukcja w README).');
}
if (!/^[0-9a-f]{32}$/i.test(accountId)) {
  fail(
    `Sekret CLOUDFLARE_ACCOUNT_ID ma ${accountId.length} znaków, a Account ID to 32 cyfry i litery a–f. Wklej go ponownie z adresu panelu Cloudflare.`,
  );
}
if (/\s/.test(token)) fail('Sekret CLOUDFLARE_API_TOKEN zawiera spacje lub złamania wiersza. Wklej token ponownie.');

if (serverJob) {
  await serverJob(which);
  process.exit(0);
}

const config = readFileSync(CONFIG_FILE, 'utf8');
const name = process.argv[2] ?? config.match(/"database_name":\s*"([^"]+)"/)?.[1];
if (!name) fail(`Nie znaleziono database_name w ${CONFIG_FILE}.`);
// The database's own entry: its name, then the first database_id after it.
const entry = new RegExp(`("database_name":\\s*"${name.replace(/[^a-z0-9]/gi, '\\$&')}"[\\s\\S]*?"database_id":\\s*")([0-9a-f-]{36})"`);
const current = config.match(entry)?.[2];
if (!current) fail(`Nie znaleziono bazy „${name}” z database_id w ${CONFIG_FILE}.`);

await ensureSubdomain();
const databaseId = await ensureDatabase(name);

if (current === PLACEHOLDER_ID) {
  writeFileSync(CONFIG_FILE, config.replace(entry, `$1${databaseId}"`));
} else if (current !== databaseId) {
  fail(`${CONFIG_FILE} wskazuje inną bazę D1 niż „${name}” w Cloudflare.`);
}

// Workers AI, which translates chat messages (src/server/translate.js), for
// the live game: added here, in the CI checkout only, because the binding
// has no local stand-in and always calls the account, so at the top level of
// the repository's file it would make the tests and local work call it too.
// The test version has it in env.test.
if (!process.argv[2]) {
  const prepared = readFileSync(CONFIG_FILE, 'utf8');
  const anchor = /^  "send_email": \[\{ "name": "EMAIL" \}\],$/m;
  if (!/^  "ai":/m.test(prepared)) {
    if (!anchor.test(prepared)) fail(`Nie znaleziono w ${CONFIG_FILE} miejsca na Workers AI (send_email gry).`);
    writeFileSync(CONFIG_FILE, prepared.replace(anchor, (line) => `${line}\n  "ai": { "binding": "AI" },`));
    console.log('Workers AI (tłumaczenie czatu) podpięte do gry.');
  }
}
