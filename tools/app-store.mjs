// The game's place in Apple's developer account (App Store Connect API), for
// the iPhone app (ios/). Run by .github/workflows/app-store.yml with the
// author's keys, which are GitHub secrets:
//   ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8   the App Store Connect key (Admin)
//   APPLE_IAP_KEY_ID, APPLE_IAP_KEY_P8      the In-App Purchase key, which
//                                           the game's server will use
//   APPLE_SERVICE_KEY_ID, APPLE_SERVICE_KEY_P8, APPLE_TEAM_ID
//                                           the service key (notifications,
//                                           Sign in with Apple) and the
//                                           team's number, for the server too
//
//   node tools/app-store.mjs check        looks and changes nothing: whether
//                                         the secrets are pasted well, the
//                                         key answers, and what is there
//   node tools/app-store.mjs identifier   the same, and registers the
//                                         identifier and turns on what the
//                                         app needs, whatever is missing
//   node tools/app-store.mjs service      whether Apple takes the service key
//                                         and the team's number is the
//                                         account's; changes nothing: a notice
//                                         to a phone that does not exist and a
//                                         link of a player's it never made
//   node tools/app-store.mjs refunds      whether Apple takes the In-App
//                                         Purchase key, and whether what it
//                                         tells of refunds reaches the game: it
//                                         sends a trial notice, of nothing
//
// The repository and its logs are public: this prints only its own words,
// Apple's HTTP status and the error code of a refusal. Never an answer of
// Apple's, a value of a secret, the team's number, a name or an id; nor an
// error's message, which could hold one.

import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import { connect } from 'node:http2';
import { pathToFileURL } from 'node:url';

const APPLE = 'https://api.appstoreconnect.apple.com';
// The two houses of notices, for apps from the App Store and TestFlight and
// for those from Xcode, the house of Sign in with Apple, and that of trial
// purchases.
const SERVICES = { live: 'https://api.push.apple.com', trial: 'https://api.sandbox.push.apple.com', signIn: 'https://appleid.apple.com', shop: 'https://api.storekit-sandbox.apple.com' };
export const IDENTIFIER = 'com.insightrpg.app';
const NAME = 'Insight';
const PRIMARY = { key: 'APPLE_ID_AUTH_APP_CONSENT', option: 'PRIMARY_APP_CONSENT' };
const CAPABILITIES = [
  { type: 'PUSH_NOTIFICATIONS', word: 'powiadomienia', settings: [] },
  // On by itself for a new identifier; asked for only where it is not.
  { type: 'IN_APP_PURCHASE', word: 'zakupy', settings: [] },
  // The game is an app of its own, not one of a group signing in together.
  { type: 'APPLE_ID_AUTH', word: 'logowanie Apple', settings: [{ key: PRIMARY.key, options: [{ key: PRIMARY.option }] }] },
];
// Apple lets a token live 20 minutes; a run needs less than five.
const TOKEN_SECONDS = 300;

const KEY_ID = /^[A-Z0-9]{10}$/;
const ISSUER_ID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const KEY_FILE = /^\w+_[A-Z0-9]{10}\.p8(\.txt)?$/;

// A .p8 pasted from a phone: { key } or { problem }. Mended where nothing has
// to be guessed: the BEGIN and END lines missing or broken, line breaks lost
// or written as "\n", quotes around it. `bare` names what is missing and does
// no harm; `server` says whether the game's
// server reads it as it stands (appleKey in src/server/apple.js takes only
// the two lines and white space away).
export function readKey(text) {
  const value = String(text ?? '').trim();
  if (!value) return { problem: 'brak' };
  const body = value
    .replace(/\\[rn]/g, '\n')
    .replace(/[-–—]*\s*(BEGIN|END)\s+(EC\s+)?PRIVATE\s+KEY\s*[-–—]*/g, '')
    .replace(/["'„”“`\uFEFF\u200B]|\s/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(body)) return { problem: 'to nie jest zawartość pliku .p8' };
  const der = Buffer.from(body, 'base64');
  // A key begins with a mark and its own length, so a part of one shows.
  if (der[0] !== 0x30 || der.length < 40) return { problem: 'to nie jest zawartość pliku .p8' };
  const whole = der[1] === 0x81 ? der[2] + 3 : der[1] === 0x82 ? der.readUInt16BE(2) + 4 : der[1] + 2;
  if (der.length < whole) return { problem: 'skopiowała się tylko część pliku' };
  if (der.length > whole) return { problem: 'jest tu coś więcej niż jeden plik' };
  let key;
  try {
    key = createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
  } catch {
    return { problem: 'plik jest uszkodzony' };
  }
  if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') return { problem: 'to klucz innego rodzaju niż od Apple' };
  // Its two halves belong together, so no letter of it was changed.
  const proof = Buffer.from('insight');
  if (!verify('sha256', proof, createPublicKey(key), sign('sha256', proof, key))) return { problem: 'plik jest uszkodzony' };
  const bare = [/BEGIN\s+PRIVATE/, /END\s+PRIVATE/].some((line) => !line.test(value)) ? 'bez linijek BEGIN i END' : value.includes('\n') ? null : 'w jednej linii';
  return { key, bare, server: value.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '') === body };
}

// What a secret holds in place of its own value, when that can be told.
function insteadOf(value) {
  if (KEY_ID.test(value)) return 'jest tu Key ID';
  if (ISSUER_ID.test(value)) return 'jest tu Issuer ID';
  if (KEY_FILE.test(value)) return 'jest tu nazwa pliku';
  if (readKey(value).key) return 'jest tu zawartość pliku .p8';
  return null;
}

const AGAIN = 'Wklej jeszcze raz.';

// One secret's line and value, null when it cannot be used: `line` for one of
// a known shape, `file` for a .p8.
function reader(env, say) {
  const line = (name, shape, wanted) => {
    const value = String(env[name] ?? '').trim();
    const good = shape.test(value);
    say(`${name}: ${good ? 'wygląda dobrze' : `${value ? (insteadOf(value) ?? `to nie wygląda na ${wanted}`) : 'brak'}. ${AGAIN}`}`);
    return good ? value : null;
  };
  const file = (name, forServer) => {
    const read = readKey(env[name]);
    if (!read.key) {
      say(`${name}: ${insteadOf(String(env[name] ?? '').trim()) ?? read.problem}. ${AGAIN}`);
      return null;
    }
    if (forServer && !read.server) {
      say(`${name}: klucz czytelny dopiero po naprawie, a serwer gry go nie odczyta. ${AGAIN}`);
      return null;
    }
    say(`${name}: klucz czytelny${read.server ? (read.bare ? `, choć ${read.bare}. Może tak zostać.` : '') : ' po drobnej naprawie. Może tak zostać.'}`);
    return read.key;
  };
  return { line, file };
}

export function readSecrets(env, say) {
  const { line, file } = reader(env, say);
  return {
    keyId: line('ASC_KEY_ID', KEY_ID, 'Key ID'),
    issuer: line('ASC_ISSUER_ID', ISSUER_ID, 'Issuer ID'),
    key: file('ASC_KEY_P8', false),
    shopKeyId: line('APPLE_IAP_KEY_ID', KEY_ID, 'Key ID'),
    shopKey: file('APPLE_IAP_KEY_P8', true),
  };
}

function signed(key, head, claims) {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const text = `${part({ alg: 'ES256', ...head })}.${part(claims)}`;
  return `${text}.${sign('sha256', Buffer.from(text), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

// The token of Apple's documentation: ES256, for a few minutes.
export function token({ keyId, issuer, key }, now) {
  const seconds = Math.floor(now / 1000);
  return signed(key, { kid: keyId, typ: 'JWT' }, { iss: issuer, iat: seconds, exp: seconds + TOKEN_SECONDS, aud: 'appstoreconnect-v1' });
}

// A refusal of Apple's: its status and code, and nothing else of it. The code
// only when it is one (words of capital letters, "ENTITY_ERROR.ATTRIBUTE"),
// so that nothing else can come out through it.
export class Refused extends Error {
  constructor(status, code) {
    super('refused');
    this.status = status;
    this.code = typeof code === 'string' && code.length <= 100 && code.includes('_') && /^[A-Z_]+(\.[A-Z_]+)*$/.test(code) ? code : null;
  }
}

export function asker(apple, pass) {
  // Apple's `data`, or with `whole` all of its answer. An answer without any
  // (204, something deleted) is null.
  return async (method, path, body, { whole = false } = {}) => {
    let response;
    try {
      response = await fetch(apple + path, {
        method,
        headers: { Authorization: `Bearer ${pass}`, Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) },
        body: body && JSON.stringify(body),
        // The token goes to Apple's own address and nowhere it might point.
        redirect: 'error',
        signal: AbortSignal.timeout(30000),
      });
    } catch {
      throw new Refused(0);
    }
    if (response.status === 204) return null;
    const answer = await response.json().catch(() => null);
    if (!response.ok) throw new Refused(response.status, answer?.errors?.[0]?.code);
    if (!answer?.data) throw new Refused(response.status);
    return whole ? answer : answer.data;
  };
}

/* ------------------------------------------- what the other scripts share */

// Something of ours that did not go; its words may be printed.
export class Stopped extends Error {}

export const at = (kind, id, rest = '', version = 1) => `/v${version}/${kind}/${encodeURIComponent(id)}${rest}`;
export const fields = (kind, names, more = {}) => new URLSearchParams({ [`fields[${kind}]`]: names.join(','), ...more });
// Apple may keep a text with other line ends than it got.
export const plain = (value) => (typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : (value ?? null));
export const holds = (row, wanted) => Object.entries(wanted).every(([name, value]) => plain(row?.attributes?.[name]) === plain(value));
export const patch = (ask, type, id, attributes, version = 1) => ask('PATCH', at(type, id, '', version), { data: { type, id, attributes } });
// A value of Apple's that may be printed when it has the shape it should.
export const number = (value, shape) => (shape.test(String(value)) ? value : '?');

export const link = (type, id) => ({ data: { type, id } });

// One that may not be there yet: null, whether Apple says 404 or gives an
// answer with nothing in it.
export const maybe = (asking) =>
  asking.catch((error) => {
    if (error instanceof Refused && [200, 404].includes(error.status)) return null;
    throw error;
  });

// Every row of a list, page after page. Of Apple's address of the next page
// only the path is taken, so the token goes where it always does.
export async function all(ask, path) {
  const rows = [];
  const beside = new Map();
  for (let next = path, pages = 0; next; pages += 1) {
    if (pages === 50) throw new Stopped('lista Apple nie ma końca.');
    const { data, included = [], links } = await ask('GET', next, undefined, { whole: true });
    rows.push(...data);
    for (const one of included) beside.set(`${one.type} ${one.id}`, one);
    const more = links?.next && new URL(links.next);
    next = more ? more.pathname + more.search : null;
  }
  return { rows, beside };
}

// What stands there after a change: Apple may show it only a few seconds
// later (22.12.2026), so it is read until it is as it should be, five times
// at most.
export async function settled(read, good, wait) {
  let now = await read();
  for (let tries = 1; tries < 5 && !good(now); tries += 1) {
    await wait(4000);
    now = await read();
  }
  return now;
}

export async function theApp(ask) {
  const query = new URLSearchParams({ 'filter[bundleId]': IDENTIFIER, 'fields[apps]': 'bundleId', limit: '200' });
  return (await ask('GET', `/v1/apps?${query}`)).find((row) => row.attributes?.bundleId === IDENTIFIER)?.id ?? null;
}

// The part of the card that waits for the next version, not the one the
// store shows.
export async function infoOf(ask, app) {
  const infos = await ask('GET', at('apps', app, `/appInfos?${fields('appInfos', ['state'], { limit: '200' })}`));
  const info = infos.find((row) => ['PREPARE_FOR_SUBMISSION', 'READY_FOR_REVIEW', 'REJECTED', 'DEVELOPER_REJECTED'].includes(row.attributes?.state)) ?? infos[0];
  if (!info) throw new Stopped('Apple nie ma jeszcze karty gry.');
  return info;
}

// The languages of the card, as Apple names them and as the log does.
export const LANGUAGES = { 'en-US': 'po angielsku', pl: 'po polsku' };

// The version of the game that still can be changed, with some of its fields.
export async function versionOf(ask, app, names = []) {
  const { rows } = await all(ask, at('apps', app, `/appStoreVersions?${fields('appStoreVersions', ['appVersionState', ...names], { 'filter[platform]': 'IOS', limit: '200' })}`));
  const row = rows.find((one) => ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'].includes(one.attributes?.appVersionState));
  if (!row) throw new Stopped('Apple nie ma wersji gry, w której można coś zmienić.');
  return row;
}

// The way in of the scripts that look at the card (`look`) or write in it
// (`write`): the key, the app, and the work itself, given `part`, by which
// something Apple refuses in one part does not hold the others back. The
// work answers { good, what }.
export async function opened(task, env, { say, apple = APPLE, clock = Date.now, wait = (ms) => new Promise((done) => setTimeout(done, ms)) }, work) {
  if (!['look', 'write'].includes(task)) {
    say('Nieznane zadanie: ma być look albo write.');
    return false;
  }
  const secrets = readSecrets(env, (words) => words.startsWith('ASC_') && say(words));
  if (!secrets.keyId || !secrets.issuer || !secrets.key) {
    say('WYNIK: najpierw popraw sekrety. Apple o nic nie pytano.');
    return false;
  }
  const ask = (method, path, body, options) => asker(apple, token(secrets, clock()))(method, path, body, options);
  const part = async (one) => {
    try {
      return await one();
    } catch (error) {
      if (!(error instanceof Refused || error instanceof Stopped)) throw error;
      say(error instanceof Refused ? saying(error) : `Przerwane: ${error.message}`);
      return null;
    }
  };
  const app = await part(() => theApp(ask));
  if (!app) {
    say('WYNIK: nie ma czego przygotować bez aplikacji w App Store Connect.');
    return false;
  }
  const change = task === 'write';
  const { good, what } = await work({ ask, app, part, say, wait, change });
  if (!change) say(`WYNIK: sprawdzone, nic nie zostało zmienione.${good ? ' Wszystko gotowe.' : ''}`);
  else say(`WYNIK: ${good ? `${what}: gotowe.` : 'nie wszystko gotowe, zob. wyżej. Można uruchomić jeszcze raz: to, co już jest, zostanie.'} Do App Store nic nie poszło.`);
  return !change || good;
}

// Such a script started by itself, not brought in by another.
export async function onItsOwn(url, run) {
  if (url !== pathToFileURL(process.argv[1] ?? '').href) return;
  const say = (words) => console.log(words);
  let good = false;
  sayIfCut(say);
  try {
    good = await run(process.argv[2] || 'look', process.env, { say });
  } catch (error) {
    // Not its message, which could hold what must not be printed.
    console.log(`Błąd w naszym narzędziu (${error instanceof TypeError ? 'TypeError' : 'inny'}). Nic więcej nie wypisujemy, bo log jest publiczny.`);
  }
  process.exitCode = good ? 0 : 1;
  sayIfCut.done = true;
}

// One part of the file, to the address Apple gave for it. That address is a
// pass of its own, so our token does not go there, and it is never printed.
export async function sendPart({ method, url, offset, length, requestHeaders }, packed, wait) {
  if (!/^https:\/\/|^http:\/\/127\.0\.0\.1:/.test(url)) throw new Stopped('Apple podało dziwny adres wysyłki.');
  const headers = Object.fromEntries((requestHeaders ?? []).map(({ name, value }) => [name, value]));
  for (let tries = 1; ; tries += 1) {
    const answer = await fetch(url, { method, headers, body: packed.subarray(offset, offset + length), redirect: 'error', signal: AbortSignal.timeout(300000) }).catch(() => null);
    if (answer?.ok) return;
    if (tries === 3) throw new Stopped(`wysyłka przerwana (${answer?.status ?? 'brak odpowiedzi'}).`);
    await wait(5000 * tries);
  }
}

// The game's identifier in the account, or null. Apple's filter also finds
// longer ones that begin with it, so the very one is looked for.
export async function find(ask) {
  const query = new URLSearchParams({ 'filter[identifier]': IDENTIFIER, 'fields[bundleIds]': 'identifier', limit: '200' });
  const rows = await ask('GET', `/v1/bundleIds?${query}`);
  return rows.find((row) => row.attributes?.identifier === IDENTIFIER)?.id ?? null;
}

// No `limit` here: Apple refuses it on this list (400 PARAMETER_ERROR.ILLEGAL).
const capabilitiesOf = async (ask, id) => new Map((await ask('GET', `/v1/bundleIds/${encodeURIComponent(id)}/bundleIdCapabilities`)).map((row) => [row.attributes?.capabilityType, row.attributes?.settings]));

// Whether signing in with Apple is on as the primary app: true, false, or
// null where Apple's list does not say.
function primary(settings) {
  const options = (settings ?? []).find((setting) => setting.key === PRIMARY.key)?.options;
  if (!options?.length) return null;
  return options.some((option) => option.key === PRIMARY.option && option.enabled !== false);
}

export function saying(refused) {
  if (!refused.status) return 'Apple nie odpowiada. Uruchom jeszcze raz za chwilę.';
  if (refused.status < 400) return `Apple odpowiedziało inaczej niż zwykle (${refused.status}).`;
  const words = `Apple odmówiło: ${refused.status}${refused.code ? ` ${refused.code}` : ''}.`;
  if (refused.code?.includes('AGREEMENT')) return `${words} Czeka umowa do przyjęcia: developer.apple.com/account albo Business w App Store Connect.`;
  if (refused.status === 403) return `${words} Klucz ma za małe uprawnienia: w kroku 14 ma być Admin.`;
  if (refused.status === 429 || refused.status >= 500) return `${words} To po stronie Apple. Uruchom jeszcze raz później.`;
  return words;
}

// Apple does not take the key: which of the secrets are swapped, found by
// asking the same harmless question with the other pairs.
async function whySo(secrets, apple, now, say) {
  const { keyId, key, shopKeyId, shopKey, issuer } = secrets;
  const works = (one, other) =>
    one && other
      ? find(asker(apple, token({ keyId: one, issuer, key: other }, now))).then(
          () => true,
          () => false,
        )
      : false;
  if (await works(keyId, shopKey)) return say('Pliki .p8 są zamienione miejscami: wklej jeszcze raz ASC_KEY_P8 i APPLE_IAP_KEY_P8.');
  if (await works(shopKeyId, shopKey)) return say('Oba klucze są zamienione miejscami: wklej jeszcze raz ASC_KEY_ID, ASC_KEY_P8, APPLE_IAP_KEY_ID i APPLE_IAP_KEY_P8.');
  if (await works(shopKeyId, key)) return say('Numery kluczy są zamienione miejscami: wklej jeszcze raz ASC_KEY_ID i APPLE_IAP_KEY_ID.');
  return say('Wklej jeszcze raz ASC_KEY_ID i ASC_ISSUER_ID ze strony Apple. Jeśli to nie pomoże, to ASC_KEY_P8 jest z innego klucza, klucz jest cofnięty albo nie jest z Team Keys.');
}

// Does the task and says how it went; true when all is well.
export async function run(task, env, { say, apple = APPLE, services = SERVICES, now = Date.now(), wait = (ms) => new Promise((done) => setTimeout(done, ms)) }) {
  if (!['check', 'identifier', 'service', 'refunds'].includes(task)) {
    say('Nieznane zadanie: ma być check, identifier, service albo refunds.');
    return false;
  }
  if (task === 'service') return service(env, { say, apple, services, now });
  if (task === 'refunds') return refunds(env, { say, services, now, wait });
  const secrets = readSecrets(env, say);
  if (!secrets.keyId || !secrets.issuer || !secrets.key) {
    say('WYNIK: najpierw popraw sekrety. Apple o nic nie pytano.');
    return false;
  }
  const ask = asker(apple, token(secrets, now));
  let id;
  try {
    id = await find(ask);
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    say(error.status === 401 ? `klucz: Apple go nie przyjmuje (401${error.code ? ` ${error.code}` : ''})` : saying(error));
    if (error.status === 401) await whySo(secrets, apple, now, say);
    say('WYNIK: nic nie zostało zmienione.');
    return false;
  }
  say('klucz działa');
  // The first key is right, as Apple took it, so a repeated value is wrong in
  // the second one.
  let shop = Boolean(secrets.shopKeyId && secrets.shopKey);
  if (secrets.shopKeyId === secrets.keyId) {
    shop = false;
    say(`APPLE_IAP_KEY_ID: jest tu numer pierwszego klucza, a ma być klucza do zakupów. ${AGAIN}`);
  }
  if (secrets.shopKey?.equals(secrets.key)) {
    shop = false;
    say(`APPLE_IAP_KEY_P8: jest tu plik pierwszego klucza, a ma być klucza do zakupów. ${AGAIN}`);
  }
  if (shop) say('klucz do zakupów: osobny i czytelny. U Apple sprawdza go zadanie refunds.');

  let done;
  try {
    done = task === 'check' ? await look(ask, id, say) : await register(ask, id, say, wait);
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    say(saying(error));
    if (task === 'identifier') say('Można uruchomić jeszcze raz: to, co już jest, zostanie.');
    done = false;
  }
  const rest = shop ? '' : ' Do poprawienia klucz do zakupów, zob. wyżej.';
  if (!done) say(`WYNIK: nie wszystko się udało, zob. wyżej.${rest}`);
  else say(`WYNIK: ${task === 'check' ? 'sprawdzone, nic nie zostało zmienione.' : 'identyfikator gotowy.'}${rest}`);
  return done && shop;
}

async function look(ask, id, say) {
  say(`identyfikator: ${id ? 'jest' : 'nie ma'}`);
  if (!id) return true;
  const on = await capabilitiesOf(ask, id);
  for (const one of CAPABILITIES) say(`${one.word}: ${stateOf(one, on)}`);
  return true;
}

function stateOf(one, on) {
  if (!on.has(one.type)) return 'wyłączone';
  if (one.type !== 'APPLE_ID_AUTH') return 'włączone';
  const main = primary(on.get(one.type));
  return main ? 'włączone, jako główna aplikacja' : main === false ? 'włączone, ale nie jako główna aplikacja' : 'włączone (Apple nie podaje, czy jako główna aplikacja)';
}

async function register(ask, found, say, wait) {
  let id = found;
  if (id) say('identyfikator: jest');
  else {
    try {
      id = (await ask('POST', '/v1/bundleIds', { data: { type: 'bundleIds', attributes: { identifier: IDENTIFIER, name: NAME, platform: 'IOS' } } })).id;
    } catch (error) {
      if (error.status !== 409) throw error;
      say(saying(error));
      say('identyfikator: nie da się go zapisać. Jest zajęty na innym koncie Apple albo niedozwolony.');
      return false;
    }
    say('identyfikator: zapisany');
  }
  let on = await capabilitiesOf(ask, id);
  const missing = CAPABILITIES.filter((one) => !on.has(one.type));
  for (const one of missing) {
    try {
      await ask('POST', '/v1/bundleIdCapabilities', {
        data: { type: 'bundleIdCapabilities', attributes: { capabilityType: one.type, settings: one.settings }, relationships: { bundleId: { data: { type: 'bundleIds', id } } } },
      });
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      // On already after all, or refused: Apple's list below says which.
      say(`${one.word}: ${saying(error)}`);
    }
  }
  // What stands there in the end is what Apple's own list says, which may
  // come a moment after the change.
  const whole = () => CAPABILITIES.every((one) => on.has(one.type));
  for (let tries = 0; missing.length > 0 && (tries === 0 || (!whole() && tries < 5)); tries += 1) {
    if (tries > 0) await wait(2000);
    on = await capabilitiesOf(ask, id);
  }
  for (const one of CAPABILITIES) say(`${one.word}: ${stateOf(one, on)}`);
  return whole() && primary(on.get('APPLE_ID_AUTH')) !== false;
}

// One notice, to a phone whose address nobody has. Apple looks at the key
// first, so what it says is about the key: "BadDeviceToken" means it took it.
function noticeTo(house, pass) {
  return new Promise((done) => {
    const session = connect(house);
    const end = (answer) => {
      session.destroy();
      done(answer);
    };
    session.setTimeout(30000, () => end(null));
    session.on('error', () => end(null));
    const request = session.request({ ':method': 'POST', ':path': `/3/device/${'0'.repeat(64)}`, authorization: `bearer ${pass}`, 'apns-topic': IDENTIFIER, 'apns-push-type': 'alert', 'apns-expiration': '0' });
    let status = 0;
    let body = '';
    request.setEncoding('utf8');
    request.on('response', (headers) => (status = headers[':status']));
    request.on('data', (part) => (body += part));
    request.on('error', () => end(null));
    request.on('end', () => {
      let reason = null;
      try {
        reason = JSON.parse(body).reason;
      } catch {
        // Told by the status alone.
      }
      end({ status, reason });
    });
    request.end('{"aps":{}}');
  });
}

// A link of a player's that Apple never made, asked to go on. For a token of
// the shape its own have, Apple looks at the key first (tried on 22.12.2026):
// "invalid_client" where it does not take it, "invalid_grant" where only the
// token is wrong. A token of another shape gets "invalid_grant" with any key,
// and so does a sign-in code of an app Apple knows, whatever its shape. As
// Apple writes none of this down, the same is asked with a key made here in
// place of ours, and only its refusal gives the answer about ours a meaning.
const NO_TOKEN = `r${'0'.repeat(32)}.0.nrqu.${'A'.repeat(22)}`;
async function signInTo(house, { teamId, keyId, key }, now) {
  const seconds = Math.floor(now / 1000);
  const secret = signed(key, { kid: keyId }, { iss: teamId, iat: seconds, exp: seconds + TOKEN_SECONDS, aud: 'https://appleid.apple.com', sub: IDENTIFIER });
  try {
    const response = await fetch(`${house}/auth/token`, {
      method: 'POST',
      body: new URLSearchParams({ client_id: IDENTIFIER, client_secret: secret, grant_type: 'refresh_token', refresh_token: NO_TOKEN }),
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
    return { status: response.status, reason: (await response.json().catch(() => null))?.error };
  } catch {
    return null;
  }
}

// Apple's reasons that may be printed as they are; any other as "inny powód".
const REASONS = new Set(['BadDeviceToken', 'InvalidProviderToken', 'ExpiredProviderToken', 'BadEnvironmentKeyIdInToken', 'TopicDisallowed', 'BadTopic', 'Forbidden', 'TooManyProviderTokenUpdates', 'invalid_request', 'invalid_client', 'invalid_grant', 'unauthorized_client', 'unsupported_grant_type', 'invalid_scope']);
const shown = ({ status, reason }) => `${status} ${REASONS.has(reason) ? reason : 'inny powód'}`;

// The team's number against the account's own, which Apple gives with the
// identifier: true, false, or null where it could not be asked. Compared,
// never printed.
async function sameTeam(env, teamId, { say, apple, now }) {
  const first = readSecrets(env, () => {});
  if (!first.keyId || !first.issuer || !first.key) return null;
  try {
    const query = new URLSearchParams({ 'filter[identifier]': IDENTIFIER, 'fields[bundleIds]': 'identifier,seedId', limit: '200' });
    const row = (await asker(apple, token(first, now))('GET', `/v1/bundleIds?${query}`)).find((one) => one.attributes?.identifier === IDENTIFIER);
    return row?.attributes.seedId ? row.attributes.seedId === teamId : null;
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    say(saying(error));
    return null;
  }
}

async function service(env, { say, apple, services, now }) {
  const { line, file } = reader(env, say);
  const keyId = line('APPLE_SERVICE_KEY_ID', KEY_ID, 'Key ID');
  // The server reads this one, as it does the purchase key's.
  const key = file('APPLE_SERVICE_KEY_P8', true);
  const teamId = line('APPLE_TEAM_ID', KEY_ID, 'Team ID');
  let ready = Boolean(keyId && key && teamId);
  // The two numbers have the same shape and are near each other on Apple's
  // pages; and two older files on the phone look like this one.
  const wrong = (words) => {
    ready = false;
    say(`${words} ${AGAIN}`);
  };
  if (ready && teamId === keyId) wrong('APPLE_TEAM_ID: jest tu to samo co w APPLE_SERVICE_KEY_ID. Team ID jest w Membership details.');
  if (ready) {
    for (const [name, which] of [
      ['ASC', 'pierwszego klucza'],
      ['APPLE_IAP', 'klucza do zakupów'],
    ]) {
      if (keyId === String(env[`${name}_KEY_ID`] ?? '').trim()) wrong(`APPLE_SERVICE_KEY_ID: jest tu numer ${which}.`);
      if (readKey(env[`${name}_KEY_P8`]).key?.equals(key)) wrong(`APPLE_SERVICE_KEY_P8: jest tu plik ${which}.`);
    }
  }
  if (!ready) {
    say('WYNIK: najpierw popraw sekrety. Apple o nic nie pytano.');
    return false;
  }

  const team = await sameTeam(env, teamId, { say, apple, now });
  say(`numer konta: ${team ? 'zgadza się z kontem u Apple' : team === false ? 'inny niż konta u Apple' : 'nie dało się porównać z kontem'}`);
  if (team === false) {
    say(`WYNIK: popraw APPLE_TEAM_ID. Bez niego nie da się sprawdzić klucza. ${AGAIN}`);
    return false;
  }

  const pass = signed(key, { kid: keyId }, { iss: teamId, iat: Math.floor(now / 1000) });
  const stranger = { teamId, keyId, key: generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey };
  const [live, trial, signIn, refused] = await Promise.all([noticeTo(services.live, pass), noticeTo(services.trial, pass), signInTo(services.signIn, { teamId, keyId, key }, now), signInTo(services.signIn, stranger, now)]);
  const taken = { live: live?.reason === 'BadDeviceToken', trial: trial?.reason === 'BadDeviceToken', signIn: signIn?.reason === 'invalid_grant' };
  const tell = (what, answer, good) => say(`${what}: ${good ? 'Apple przyjmuje klucz' : answer ? `Apple nie przyjmuje klucza (${shown(answer)})` : 'Apple nie odpowiada'}`);
  tell('powiadomienia w App Store i TestFlight', live, taken.live);
  tell('powiadomienia w wersji z Xcode', trial, taken.trial);
  const judged = refused?.reason === 'invalid_client';
  if (judged || !refused) tell('logowanie Apple', signIn, taken.signIn);
  else say('logowanie Apple: nie dało się sprawdzić, bo Apple odpowiada tak samo na obcy klucz');

  if ([live, trial, signIn, refused].some((answer) => !answer || answer.status >= 500 || answer.status === 429)) {
    say('WYNIK: uruchom jeszcze raz później.');
    return false;
  }
  if (!judged) {
    say(`WYNIK: ${taken.live ? 'powiadomienia działają' : 'powiadomień Apple nie przyjmuje, zob. wyżej'}, a logowanie trzeba sprawdzić inaczej.`);
    return false;
  }
  if (taken.live && taken.signIn) {
    // Only builds from Xcode use the other house, and we send none.
    say(`WYNIK: trzeci klucz działa.${taken.trial ? '' : ' Wersja z Xcode nie dostanie powiadomień, ale takiej nie wysyłamy.'}`);
    return true;
  }
  if (!taken.live && !taken.trial && !taken.signIn) say('APPLE_SERVICE_KEY_ID i APPLE_SERVICE_KEY_P8 nie pasują do siebie albo klucz jest cofnięty: wklej jeszcze raz oba, z tego samego klucza.');
  else {
    if (!taken.live) say(taken.trial ? 'Klucz jest tylko dla środowiska Sandbox. W kroku 18 trzeba wybrać Sandbox & Production.' : 'W kluczu nie ma powiadomień. W kroku 18 trzeba zaznaczyć Apple Push Notification service.');
    if (!taken.signIn) say('W kluczu nie ma logowania Apple albo nie jest połączone z Insight. W kroku 18 trzeba zaznaczyć Sign in with Apple i wybrać Insight.');
  }
  say('WYNIK: klucz trzeba poprawić, zob. wyżej.');
  return false;
}

// Apple's words on how its trial notice went, all it has.
const WENT = new Set(['CIRCULAR_REDIRECT', 'INVALID_RESPONSE', 'NO_RESPONSE', 'OTHER', 'PREMATURE_CLOSE', 'SOCKET_ISSUE', 'TIMED_OUT', 'TLS_ISSUE', 'UNSUPPORTED_CHARSET']);

// The In-App Purchase key as the game's server uses it (src/server/
// app-store.js), and the address it is told of refunds at (put there by
// app-store-testers.mjs). Apple is asked for a trial notice to it and, after
// a moment, how the server took it. Trial purchases only: with these the
// author tests, and the address for real ones is the same.
async function refunds(env, { say, services, now, wait }) {
  const { line, file } = reader(env, say);
  const issuer = line('ASC_ISSUER_ID', ISSUER_ID, 'Issuer ID');
  const keyId = line('APPLE_IAP_KEY_ID', KEY_ID, 'Key ID');
  const key = file('APPLE_IAP_KEY_P8', true);
  if (!issuer || !keyId || !key) {
    say('WYNIK: najpierw popraw sekrety. Apple o nic nie pytano.');
    return false;
  }
  const seconds = Math.floor(now / 1000);
  const pass = signed(key, { kid: keyId, typ: 'JWT' }, { iss: issuer, iat: seconds, exp: seconds + TOKEN_SECONDS, aud: 'appstoreconnect-v1', bid: IDENTIFIER });
  const ask = async (method, path) => {
    try {
      const response = await fetch(`${services.shop}/inApps/v1/notifications/test${path}`, { method, headers: { Authorization: `Bearer ${pass}`, Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(30000) });
      return { status: response.status, answer: await response.json().catch(() => null) };
    } catch {
      return { status: 0, answer: null };
    }
  };
  const later = (words) => {
    say(words);
    say('WYNIK: uruchom jeszcze raz później.');
    return false;
  };
  const { status, answer } = await ask('POST', '');
  // Apple's numbers of errors here have seven digits.
  const code = /^4\d{6}$/.test(String(answer?.errorCode)) ? answer.errorCode : null;
  if (status === 401) {
    say('klucz do zakupów: Apple go nie przyjmuje (401)');
    say(`WYNIK: APPLE_IAP_KEY_ID i APPLE_IAP_KEY_P8 nie pasują do siebie albo klucz jest cofnięty. ${AGAIN}`);
    return false;
  }
  if (status === 404 && code === 4040007) {
    say('klucz do zakupów: Apple go przyjmuje');
    say('adres zwrotów: Apple go nie zna. Wpisuje go zadanie testers w testflight.yml; Apple zauważa zmianę do godziny.');
    say('WYNIK: klucz do zakupów działa, adres zwrotów trzeba wpisać.');
    return false;
  }
  const mark = answer?.testNotificationToken;
  if (status !== 200 || typeof mark !== 'string') return later(status === 200 ? 'Apple odpowiedziało inaczej niż zwykle (200).' : status ? `Apple odmówiło: ${status}${code ? ` ${code}` : ''}.` : 'Apple nie odpowiada.');
  say('klucz do zakupów: Apple go przyjmuje');
  let went;
  for (let tries = 0; !went && tries < 10; tries += 1) {
    await wait(3000);
    went = (await ask('GET', `/${encodeURIComponent(mark)}`)).answer?.sendAttempts?.[0]?.sendAttemptResult;
  }
  if (!went) return later('próbna wiadomość do gry: Apple nie mówi jeszcze, jak poszła');
  if (went === 'SUCCESS') {
    say('próbna wiadomość do gry: serwer gry ją odebrał');
    say('WYNIK: klucz do zakupów i adres zwrotów działają.');
    return true;
  }
  if (went === 'UNSUCCESSFUL_HTTP_RESPONSE_CODE') {
    say('próbna wiadomość do gry: serwer gry jej nie przyjął. Tak ma być, dopóki zakupy w aplikacji są wyłączone (PAYMENTS_APP).');
    say('WYNIK: klucz do zakupów działa. Adres zwrotów sprawdź jeszcze raz po włączeniu zakupów.');
    return false;
  }
  say(`próbna wiadomość do gry: nie doszła (${WENT.has(went) ? went : 'inny powód'})`);
  say('WYNIK: klucz do zakupów działa, a wiadomości o zwrotach nie dochodzą.');
  return false;
}

// Node ends a script that waits for something which can no longer come, with
// code 13 and no word of ours. This gives it one.
export function sayIfCut(say) {
  process.on('exit', () => {
    if (!sayIfCut.done) say('WYNIK: nie wiadomo. Skrypt czekał na coś, co już nie mogło przyjść, i Node go przerwał. To nasz błąd, nie Apple.');
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  // Tests point APP_STORE_URL at a stand-in for Apple on this machine; no
  // other address is taken, so a token never goes anywhere but to Apple.
  const standIn = /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.APP_STORE_URL ?? '') ? process.env.APP_STORE_URL : undefined;
  let good = false;
  sayIfCut((words) => console.log(words));
  try {
    good = await run(process.argv[2] || 'check', process.env, { say: (words) => console.log(words), apple: standIn });
  } catch (error) {
    // Not its message, which could hold what must not be printed.
    console.log(`Błąd w naszym narzędziu (${error instanceof TypeError ? 'TypeError' : 'inny'}). Nic więcej nie wypisujemy, bo log jest publiczny.`);
  }
  process.exitCode = good ? 0 : 1;
  sayIfCut.done = true;
}
