// The game's place in Apple's developer account (App Store Connect API), for
// the iPhone app (ios/). Run by .github/workflows/app-store.yml with the
// author's keys, which are GitHub secrets:
//   ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8   the App Store Connect key (Admin)
//   APPLE_IAP_KEY_ID, APPLE_IAP_KEY_P8      the In-App Purchase key, which
//                                           the game's server will use
//
//   node tools/app-store.mjs check        looks and changes nothing: whether
//                                         the secrets are pasted well, the
//                                         key answers, and what is there
//   node tools/app-store.mjs identifier   the same, and registers the
//                                         identifier and turns on what the
//                                         app needs, whatever is missing
//
// The repository and its logs are public: this prints only its own words,
// Apple's HTTP status and the error code of a refusal. Never an answer of
// Apple's, a value of a secret, the team's number, a name or an id; nor an
// error's message, which could hold one.

import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const APPLE = 'https://api.appstoreconnect.apple.com';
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

// The five secrets, each with its line; `good` when it can be used.
function readSecrets(env, say) {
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
  return {
    keyId: line('ASC_KEY_ID', KEY_ID, 'Key ID'),
    issuer: line('ASC_ISSUER_ID', ISSUER_ID, 'Issuer ID'),
    key: file('ASC_KEY_P8', false),
    shopKeyId: line('APPLE_IAP_KEY_ID', KEY_ID, 'Key ID'),
    shopKey: file('APPLE_IAP_KEY_P8', true),
  };
}

// The token of Apple's documentation: ES256, for a few minutes.
export function token({ keyId, issuer, key }, now) {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const seconds = Math.floor(now / 1000);
  const text = `${part({ alg: 'ES256', kid: keyId, typ: 'JWT' })}.${part({ iss: issuer, iat: seconds, exp: seconds + TOKEN_SECONDS, aud: 'appstoreconnect-v1' })}`;
  return `${text}.${sign('sha256', Buffer.from(text), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

// A refusal of Apple's: its status and code, and nothing else of it. The code
// only when it is one (words of capital letters, "ENTITY_ERROR.ATTRIBUTE"),
// so that nothing else can come out through it.
class Refused extends Error {
  constructor(status, code) {
    super('refused');
    this.status = status;
    this.code = typeof code === 'string' && code.length <= 100 && code.includes('_') && /^[A-Z_]+(\.[A-Z_]+)*$/.test(code) ? code : null;
  }
}

function asker(apple, pass) {
  return async (method, path, body) => {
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
    const answer = await response.json().catch(() => null);
    if (!response.ok) throw new Refused(response.status, answer?.errors?.[0]?.code);
    if (!answer?.data) throw new Refused(response.status);
    return answer.data;
  };
}

// The game's identifier in the account, or null. Apple's filter also finds
// longer ones that begin with it, so the very one is looked for.
async function find(ask) {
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

function saying(refused) {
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
export async function run(task, env, { say, apple = APPLE, now = Date.now(), wait = (ms) => new Promise((done) => setTimeout(done, ms)) }) {
  if (!['check', 'identifier'].includes(task)) {
    say('Nieznane zadanie: ma być check albo identifier.');
    return false;
  }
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
  if (shop) say('klucz do zakupów: osobny i czytelny. U Apple sprawdzi się go dopiero po założeniu aplikacji.');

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

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  // Tests point APP_STORE_URL at a stand-in for Apple on this machine; no
  // other address is taken, so a token never goes anywhere but to Apple.
  const standIn = /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.APP_STORE_URL ?? '') ? process.env.APP_STORE_URL : undefined;
  let good = false;
  try {
    good = await run(process.argv[2] || 'check', process.env, { say: (words) => console.log(words), apple: standIn });
  } catch (error) {
    // Not its message, which could hold what must not be printed.
    console.log(`Błąd w naszym narzędziu (${error instanceof TypeError ? 'TypeError' : 'inny'}). Nic więcej nie wypisujemy, bo log jest publiczny.`);
  }
  process.exitCode = good ? 0 : 1;
}
