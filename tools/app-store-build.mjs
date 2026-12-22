// Signs the iPhone app and sends it to TestFlight, on a borrowed Mac
// (.github/workflows/testflight.yml), with the App Store Connect key alone.
// Nobody gets the build by it: testers are added by the author, by hand.
//
//   node tools/app-store-build.mjs look             what stands at Apple;
//                                                   changes nothing
//   node tools/app-store-build.mjs testers          the test's words, groups
//                                                   and the address of refunds,
//                                                   and the newest build given
//                                                   to Apple's look
//                                                   (app-store-testers.mjs)
//   node tools/app-store-build.mjs send <app> <ios>     signs the unsigned
//                                                   Insight.app, built from the
//                                                   project in <ios>, sends it and
//                                                   ends as `testers` does
//   node tools/app-store-build.mjs rehearse <app> <ios> the same, with made-up
//                                                   keys and a stand-in for Apple
//                                                   (test/helpers/apple.js): all
//                                                   the Mac's part for real
//
// The signing key is kept nowhere. Every run makes the same one from the App
// Store Connect key (signingKey), so Apple's certificate for it, once made,
// serves for its year and is known by its public half. A key made anew each
// time would need a certificate each time: Apple allows only a few at once,
// and revoking one may make the builds signed with it invalid (Apple's
// "Certificates overview"). It opens no new door: whoever has the App Store
// Connect key can order certificates anyway.
//
// Nothing here removes a certificate. The only thing removed at Apple is this
// tool's own profile, by its name, when it no longer fits.
//
// The log is public: as in app-store.mjs, only our own words, Apple's status
// and code. What the Mac's tools say stays unread by anyone, as it holds the
// author's name and the team's number; only known phrases of it are named.

import { execFileSync } from 'node:child_process';
import { X509Certificate, checkPrimeSync, createHash, createPrivateKey, createPublicKey, createSign, hkdfSync, randomBytes, sign, verify } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { testers } from './app-store-testers.mjs';
import { IDENTIFIER, Refused, asker, find, readSecrets, sayIfCut, saying, token } from './app-store.mjs';

const APPLE = 'https://api.appstoreconnect.apple.com';
const AUTHORITY = 'https://www.apple.com/certificateauthority';
export const PROFILE = 'Insight App Store (GitHub)';
const DAY = 86400000;
// How long a certificate or a profile must still last to be used.
const LEFT = 14 * DAY;
const MINUTE = 60000;
// Apple looks through a build for five minutes, or for half an hour.
const WAIT = 35 * MINUTE;

/* ---------------------------------------------------------------- the key */

const big = (bytes) => BigInt(`0x${Buffer.from(bytes).toString('hex')}`);
const bytes = (number) => {
  const hex = number.toString(16);
  return Buffer.from(hex.length % 2 ? `0${hex}` : hex, 'hex');
};
const gcd = (a, b) => (b === 0n ? a : gcd(b, a % b));
function inverse(value, modulus) {
  let [old, now, x, next] = [value % modulus, modulus, 1n, 0n];
  while (now !== 0n) {
    const times = old / now;
    [old, now, x, next] = [now, old - times * now, next, x - times * next];
  }
  return ((x % modulus) + modulus) % modulus;
}

// The RSA key the app is signed with (Apple's certificates take no other
// kind), always the same for one App Store Connect key: two primes looked for
// in a stream of bytes only that key gives. `version` makes another, should
// this one ever have to go.
export function signingKey(ascKey, version = 1) {
  const secret = Buffer.from(ascKey.export({ format: 'jwk' }).d, 'base64url');
  const seed = Buffer.from(hkdfSync('sha256', secret, 'com.insightrpg.app', `ios distribution ${version}`, 32));
  const e = 65537n;
  const primes = [];
  for (let count = 0; primes.length < 2; count += 1) {
    const candidate = createHash('shake256', { outputLength: 128 }).update(seed).update(String(count)).digest();
    // 1024 bits with the two highest set, so that the two make 2048; odd.
    candidate[0] |= 0xc0;
    candidate[127] |= 1;
    const prime = big(candidate);
    if (gcd(prime - 1n, e) === 1n && checkPrimeSync(candidate)) primes.push(prime);
  }
  const [p, q] = primes[0] > primes[1] ? primes : [primes[1], primes[0]];
  const d = inverse(e, ((p - 1n) * (q - 1n)) / gcd(p - 1n, q - 1n));
  const part = (number) => bytes(number).toString('base64url');
  const key = createPrivateKey({ format: 'jwk', key: { kty: 'RSA', n: part(p * q), e: part(e), d: part(d), p: part(p), q: part(q), dp: part(d % (p - 1n)), dq: part(d % (q - 1n)), qi: part(inverse(q, p)) } });
  const proof = Buffer.from('insight');
  if (!verify('sha256', proof, createPublicKey(key), sign('sha256', proof, key))) throw new Error('key');
  return key;
}

// The request for its certificate (PKCS #10), which carries the public half
// and a name Apple puts aside for the account's own.
export function certificateRequest(key) {
  const piece = (tag, ...parts) => {
    const body = Buffer.concat(parts);
    const size = body.length < 128 ? Buffer.from([body.length]) : Buffer.from([0x80 | bytes(BigInt(body.length)).length, ...bytes(BigInt(body.length))]);
    return Buffer.concat([Buffer.from([tag]), size, body]);
  };
  const object = (hex) => piece(0x06, Buffer.from(hex, 'hex'));
  const name = piece(0x30, piece(0x31, piece(0x30, object('550403'), piece(0x0c, Buffer.from('Insight')))));
  const asked = piece(0x30, piece(0x02, Buffer.from([0])), name, createPublicKey(key).export({ type: 'spki', format: 'der' }), piece(0xa0));
  const der = piece(0x30, asked, piece(0x30, object('2a864886f70d01010b'), piece(0x05)), piece(0x03, Buffer.from([0]), createSign('sha256').update(asked).sign(key)));
  return `-----BEGIN CERTIFICATE REQUEST-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE REQUEST-----\n`;
}

/* --------------------------------------------------------- what is at Apple */

const certificateIn = (row) => {
  try {
    return new X509Certificate(Buffer.from(row.attributes.certificateContent, 'base64'));
  } catch {
    return null;
  }
};
const lasts = (date, now) => new Date(date).getTime() - now > LEFT;

// The distribution certificates of the account: how many, and ours, which is
// the one of our key.
async function certificates(ask, publicKey, now) {
  const query = new URLSearchParams({ 'filter[certificateType]': 'DISTRIBUTION', 'fields[certificates]': 'certificateContent', limit: '200' });
  const rows = await ask('GET', `/v1/certificates?${query}`);
  const mine = rows.map((row) => ({ id: row.id, certificate: certificateIn(row) })).filter(({ certificate }) => certificate?.publicKey.equals(publicKey) && lasts(certificate.validTo, now));
  return { count: rows.length, mine: mine[0] ?? null };
}

// The profile, a signed list whose middle is plain text: the certificates it
// lets sign, and what the app may do.
export function profileSays(content) {
  const text = Buffer.from(content, 'base64').toString('latin1');
  const list = text.slice(text.indexOf('<plist'), text.indexOf('</plist>'));
  const after = (key, pattern) => list.match(new RegExp(`<key>${key.replaceAll('.', '\\.')}</key>\\s*${pattern}`))?.[1] ?? null;
  return {
    team: after('application-identifier', `<string>([A-Z0-9]{10})\\.${IDENTIFIER.replaceAll('.', '\\.')}</string>`),
    notices: after('aps-environment', '<string>(\\w+)</string>'),
    signIn: after('com.apple.developer.applesignin', '<array>\\s*<string>(\\w+)</string>'),
    certificates: (after('DeveloperCertificates', '<array>([\\s\\S]*?)</array>') ?? '').replace(/\s/g, ''),
  };
}

async function profiles(ask) {
  const query = new URLSearchParams({ 'filter[name]': PROFILE, 'fields[profiles]': 'name,profileState,profileContent,expirationDate', limit: '200' });
  // The very name: a filter of Apple's may find more.
  return (await ask('GET', `/v1/profiles?${query}`)).filter((row) => row.attributes?.name === PROFILE);
}
function fits(row, certificate, now) {
  const { profileState, profileContent, expirationDate } = row.attributes;
  if (profileState !== 'ACTIVE' || !lasts(expirationDate, now)) return false;
  const says = profileSays(profileContent);
  return Boolean(says.team && says.notices === 'production' && says.signIn && certificate && says.certificates.includes(certificate.raw.toString('base64')));
}

async function theApp(ask) {
  const query = new URLSearchParams({ 'filter[bundleId]': IDENTIFIER, 'fields[apps]': 'bundleId', limit: '200' });
  return (await ask('GET', `/v1/apps?${query}`)).find((row) => row.attributes?.bundleId === IDENTIFIER)?.id ?? null;
}

/* ------------------------------------------------------------- on the Mac */

// Something of ours that did not go; its words may be printed.
class Stopped extends Error {}

// Phrases of the Mac's tools that name a cause and nobody.
const PHRASES = ['errSecInternalComponent', 'no identity found', 'unable to build chain', 'User interaction is not allowed', 'resource fork, Finder information', 'code object is not signed at all', 'invalid entitlements', 'No space left on device', 'unsealed contents'];

// The Mac's tools, all found on PATH. `open`: what a tool says when it fails
// may be shown, as in a rehearsal, which has nobody's name or number in it.
export const machine = ({ open = false } = {}) => ({
  run(command, args, options = {}) {
    try {
      return execFileSync(command, args, { stdio: 'pipe', maxBuffer: 1 << 28, timeout: 10 * MINUTE, ...options });
    } catch (error) {
      const words = `${error.stderr ?? ''}${error.stdout ?? ''}` || (error.code ?? '');
      const known = PHRASES.filter((phrase) => words.includes(phrase));
      // Its name and first word, and behind `sudo -n` those of the real one.
      const [name, first] = command === 'sudo' ? args.slice(1) : [basename(command), args[0]];
      throw new Stopped(`${name}${/^[a-z-]+$/.test(first ?? '') ? ` ${first}` : ''} nie dał rady (${error.status ?? 'przerwany'})${open && words ? `: ${words.trim().slice(0, 1500)}` : known.length ? `: ${known.join(', ')}` : ''}.`);
    }
  },
  // A line of the built app's Info.plist.
  written(app, name) {
    return this.run('plutil', ['-extract', name, 'raw', '-o', '-', join(app, 'Info.plist')]).toString().trim();
  },
});

// What the app may do, for its signature: what the project asks for, and what
// Apple wants in every app of its store. An entitlement added to the project
// must be added here, so an unknown one stops the run.
export function entitlements(asked, team) {
  const known = ['aps-environment', 'com.apple.developer.applesignin'];
  const keys = [...asked.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<key>([^<]+)<\/key>/g)].map((one) => one[1]);
  if (keys.length !== known.length || !known.every((key) => keys.includes(key))) throw new Stopped('uprawnienia w ios/Insight.entitlements są inne, niż zna podpis (tools/app-store-build.mjs).');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>application-identifier</key><string>${team}.${IDENTIFIER}</string>
	<key>com.apple.developer.team-identifier</key><string>${team}</string>
	<key>beta-reports-active</key><true/>
	<key>get-task-allow</key><false/>
	<key>aps-environment</key><string>production</string>
	<key>com.apple.developer.applesignin</key><array><string>Default</string></array>
</dict>
</plist>
`;
}

// The certificate above ours, from Apple's page, taken only if it did sign it.
async function above(certificate, authority) {
  const group = certificate.issuer.match(/OU=(G\d{1,2})\b/)?.[1];
  if (!group) throw new Stopped('certyfikat wystawił ktoś inny niż zwykle.');
  const response = await fetch(`${authority}/AppleWWDRCA${group}.cer`, { redirect: 'error', signal: AbortSignal.timeout(30000) }).catch(() => null);
  const found = response?.ok ? new X509Certificate(Buffer.from(await response.arrayBuffer())) : null;
  if (!found || !certificate.checkIssued(found) || !certificate.verify(found.publicKey)) throw new Stopped('nie udało się pobrać certyfikatu pośredniego Apple.');
  return found;
}

// Signs the app in a keychain of its own, gone with everything else when the
// run ends, whatever happened, and packs it as Apple takes it.
export async function signApp({ app, asked, key, certificate, issuer, profile, tools }) {
  const folder = mkdtempSync(join(tmpdir(), 'insight-sign-'));
  const chain = join(folder, 'insight.keychain-db');
  const password = randomBytes(24).toString('base64url');
  const at = (name) => join(folder, name);
  const before = tools.run('security', ['list-keychains', '-d', 'user']).toString().match(/"[^"]+"/g)?.map((path) => path.slice(1, -1)) ?? [];
  try {
    if (tools.run('find', [app, '-name', '*.dylib', '-o', '-name', '*.framework', '-o', '-name', '*.appex']).toString().trim()) throw new Stopped('w aplikacji jest osobna część do podpisania, a podpis zna tylko samą aplikację.');
    tools.run('security', ['create-keychain', '-p', password, chain]);
    tools.run('security', ['set-keychain-settings', '-lut', '1800', chain]);
    tools.run('security', ['unlock-keychain', '-p', password, chain]);
    writeFileSync(at('key.pem'), key.export({ type: 'pkcs1', format: 'pem' }), { mode: 0o600 });
    try {
      tools.run('security', ['import', at('key.pem'), '-k', chain, '-t', 'priv', '-f', 'openssl', '-T', '/usr/bin/codesign']);
    } finally {
      rmSync(at('key.pem'), { force: true });
    }
    for (const [name, one] of [
      ['issuer.cer', issuer],
      ['ours.cer', certificate],
    ]) {
      writeFileSync(at(name), one.raw);
      tools.run('security', ['import', at(name), '-k', chain, '-T', '/usr/bin/codesign']);
    }
    // Without it codesign would ask with a window nobody sees.
    tools.run('security', ['set-key-partition-list', '-S', 'apple-tool:,apple:,codesign:', '-s', '-k', password, chain]);
    tools.run('security', ['list-keychains', '-d', 'user', '-s', chain, ...before]);

    const payload = at('Payload');
    mkdirSync(payload);
    const copy = join(payload, 'Insight.app');
    tools.run('ditto', [app, copy]);
    writeFileSync(join(copy, 'embedded.mobileprovision'), Buffer.from(profile, 'base64'));
    writeFileSync(at('entitlements.plist'), entitlements(asked, profileSays(profile).team));
    tools.run('codesign', ['--force', '--sign', certificate.fingerprint.replaceAll(':', ''), '--keychain', chain, '--entitlements', at('entitlements.plist'), '--generate-entitlement-der', copy]);
    tools.run('codesign', ['--verify', '--strict', copy]);
    const signedFor = tools.run('codesign', ['-d', '--entitlements', '-', '--xml', copy]).toString();
    for (const word of ['aps-environment', 'applesignin', 'application-identifier']) if (!signedFor.includes(word)) throw new Stopped('w podpisie brakuje uprawnień.');
    tools.run('zip', ['-qry', at('Insight.ipa'), 'Payload'], { cwd: folder });
    return readFileSync(at('Insight.ipa'));
  } finally {
    // Each on its own: one that fails must not leave the rest behind.
    for (const step of [() => tools.run('security', ['list-keychains', '-d', 'user', '-s', ...before]), () => tools.run('security', ['delete-keychain', chain])]) {
      try {
        step();
      } catch {
        // The machine itself is thrown away after the job.
      }
    }
    rmSync(folder, { recursive: true, force: true });
  }
}

/* --------------------------------------------------------------- the work */

// Apple's codes about a build are numbers ("90161") or words of capitals.
const codes = (state) => [...(state?.errors ?? []), ...(state?.warnings ?? [])].map(({ code }) => (/^(\d{4,5}|[A-Z]+(_[A-Z]+)+)$/.test(String(code)) ? String(code) : 'bez kodu'));

async function look(ask, secrets, say, now) {
  const app = await theApp(ask);
  say(`aplikacja w App Store Connect: ${app ? 'jest' : 'nie ma, czeka na krok 17'}`);
  const identifier = await find(ask);
  say(`identyfikator: ${identifier ? 'jest' : 'nie ma'}`);
  const key = signingKey(secrets.key);
  const { count, mine } = await certificates(ask, createPublicKey(key), now);
  say(`certyfikaty wydawnicze: ${count}, nasz: ${mine ? 'jest' : 'nie ma, powstanie przy wysyłaniu'}`);
  const own = await profiles(ask);
  const good = own.find((row) => fits(row, mine?.certificate, now));
  say(`nasz profil: ${good ? 'jest' : own.length ? 'jest, ale trzeba go zrobić od nowa' : 'nie ma, powstanie przy wysyłaniu'}`);
  return { app, identifier, key, mine, own, good };
}

const NOT_SENT = { good: false, result: 'nie wysłano, zob. wyżej.' };

async function send(ask, secrets, app, project, { say, now, wait, clock, tools, authority }) {
  const there = await look(ask, secrets, say, now);
  if (!there.app || !there.identifier) return NOT_SENT;
  const list = join(project ?? '', 'Insight.entitlements');
  if (!existsSync(list)) throw new Stopped('w tej wersji gry nie ma ios/Insight.entitlements, czyli etapu 3.');
  const asked = readFileSync(list, 'utf8');
  entitlements(asked, 'sprawdzenie');
  const [version, build, minimum] = ['CFBundleShortVersionString', 'CFBundleVersion', 'MinimumOSVersion'].map((name) => tools.written(app, name));
  if (!/^\d+(\.\d+){0,2}$/.test(version) || !/^\d{1,6}$/.test(build)) throw new Stopped('dziwny numer wersji w aplikacji.');
  say(`paczka: wersja ${version} (${build}), od iOS ${/^[\d.]+$/.test(minimum) ? minimum : '?'}`);

  // A number Apple has already seen is refused after all the work, so first.
  const query = new URLSearchParams({ 'filter[cfBundleShortVersionString]': version, 'filter[cfBundleVersion]': build, 'fields[buildUploads]': 'cfBundleVersion' });
  if ((await ask('GET', `/v1/apps/${encodeURIComponent(there.app)}/buildUploads?${query}`)).length > 0) throw new Stopped('ten numer wersji już był u Apple. Uruchom od nowa, a nie jeszcze raz.');

  let { certificate, id } = there.mine ?? {};
  if (!certificate) {
    try {
      const row = await ask('POST', '/v1/certificates', { data: { type: 'certificates', attributes: { certificateType: 'DISTRIBUTION', csrContent: certificateRequest(there.key) } } });
      ({ id } = row);
      certificate = certificateIn(row);
    } catch (error) {
      if (error.status !== 409) throw error;
      say(saying(error));
      throw new Stopped('Apple nie daje nowego certyfikatu, pewnie jest ich już tyle, ile pozwala. Sam żadnego nie usuwam.');
    }
    if (!certificate?.publicKey.equals(createPublicKey(there.key))) throw new Stopped('Apple dało certyfikat nie do naszego klucza.');
    say('certyfikat: nowy, na rok');
  }
  let content = there.good?.attributes.profileContent;
  if (!content) {
    for (const row of there.own) await ask('DELETE', `/v1/profiles/${encodeURIComponent(row.id)}`);
    const row = await ask('POST', '/v1/profiles', {
      data: {
        type: 'profiles',
        attributes: { name: PROFILE, profileType: 'IOS_APP_STORE' },
        relationships: { bundleId: { data: { type: 'bundleIds', id: there.identifier } }, certificates: { data: [{ type: 'certificates', id }] } },
      },
    });
    if (!fits(row, certificate, now)) throw new Stopped('w nowym profilu brakuje powiadomień albo logowania Apple. Zajrzyj do identyfikatora (zadanie check).');
    content = row.attributes.profileContent;
    say('profil: nowy');
  }

  const packed = await signApp({ app, asked, key: there.key, certificate, issuer: await above(certificate, authority), profile: content, tools });
  say(`podpis: sprawdzony, paczka ${(packed.length / 1048576).toFixed(1)} MB`);

  const upload = await ask('POST', '/v1/buildUploads', { data: { type: 'buildUploads', attributes: { cfBundleShortVersionString: version, cfBundleVersion: build, platform: 'IOS' }, relationships: { app: { data: { type: 'apps', id: there.app } } } } });
  const file = await ask('POST', '/v1/buildUploadFiles', { data: { type: 'buildUploadFiles', attributes: { assetType: 'ASSET', fileName: 'Insight.ipa', fileSize: packed.length, uti: 'com.apple.ipa' }, relationships: { buildUpload: { data: { type: 'buildUploads', id: upload.id } } } } });
  const parts = file.attributes?.uploadOperations ?? [];
  if (parts.reduce((sum, part) => sum + part.length, 0) !== packed.length) throw new Stopped('Apple chce innej wielkości paczki, niż mamy.');
  for (const part of parts) await sendPart(part, packed, wait);
  await ask('PATCH', `/v1/buildUploadFiles/${encodeURIComponent(file.id)}`, { data: { type: 'buildUploadFiles', id: file.id, attributes: { uploaded: true } } });
  say('wysłana do Apple');

  // The state of the upload, then of the build Apple made of it.
  const until = clock() + WAIT;
  const state = `/v1/buildUploads/${encodeURIComponent(upload.id)}?${new URLSearchParams({ include: 'build', 'fields[buildUploads]': 'state,build', 'fields[builds]': 'processingState' })}`;
  for (;;) {
    const { data, included } = await ask('GET', state, undefined, { whole: true });
    const { state: how } = data.attributes ?? {};
    const its = included?.find((row) => row.type === 'builds');
    const made = its?.attributes?.processingState;
    if (how?.state === 'FAILED' || made === 'INVALID' || made === 'FAILED') {
      say(`Apple odrzuciło paczkę. Kody: ${codes(how).join(', ') || 'brak'}. Szczegóły dostał autor mailem od Apple.`);
      return NOT_SENT;
    }
    if (made === 'VALID') {
      say('Apple sprawdziło paczkę: gotowa do TestFlight');
      if (how?.warnings?.length) say(`uwagi Apple, kody: ${codes({ warnings: how.warnings }).join(', ')}`);
      try {
        return await testers(ask, there.app, { say, wait, change: true, build: { id: its.id, name: `${version} (${build})` } });
      } catch (error) {
        if (!(error instanceof Refused)) throw error;
        say(saying(error));
        return { good: false, result: 'wersja jest w TestFlight, ale reszta nie jest skończona. Dokończy ją zadanie testers: to, co już jest, zostanie.' };
      }
    }
    if (clock() > until) {
      say('Apple jeszcze sprawdza paczkę. To nie błąd: wynik pokaże App Store Connect.');
      return { good: true, result: 'wysłane. Grupy i teksty zrobi zadanie testers, gdy Apple skończy.' };
    }
    await wait(MINUTE / 2);
  }
}

// One part of the file, to the address Apple gave for it. That address is a
// pass of its own, so our token does not go there, and it is never printed.
async function sendPart({ method, url, offset, length, requestHeaders }, packed, wait) {
  if (!/^https:\/\/|^http:\/\/127\.0\.0\.1:/.test(url)) throw new Stopped('Apple podało dziwny adres wysyłki.');
  const headers = Object.fromEntries((requestHeaders ?? []).map(({ name, value }) => [name, value]));
  for (let tries = 1; ; tries += 1) {
    const answer = await fetch(url, { method, headers, body: packed.subarray(offset, offset + length), redirect: 'error', signal: AbortSignal.timeout(5 * MINUTE) }).catch(() => null);
    if (answer?.ok) return;
    if (tries === 3) throw new Stopped(`wysyłka przerwana (${answer?.status ?? 'brak odpowiedzi'}).`);
    await wait(5000 * tries);
  }
}

export async function run(task, app, env, { say, project, apple = APPLE, authority = AUTHORITY, tools = machine(), clock = Date.now, wait = (ms) => new Promise((done) => setTimeout(done, ms)) }) {
  if (!['look', 'testers', 'send'].includes(task)) {
    say('Nieznane zadanie: ma być look, testers albo send.');
    return false;
  }
  if (task === 'send' && !(app && existsSync(app) && statSync(app).isDirectory())) {
    say('Nie ma aplikacji do podpisania.');
    return false;
  }
  // Only this key's lines: the others are app-store.mjs's to look at.
  const secrets = readSecrets(env, (words) => words.startsWith('ASC_') && say(words));
  if (!secrets.keyId || !secrets.issuer || !secrets.key) {
    say('WYNIK: najpierw popraw sekrety. Apple o nic nie pytano.');
    return false;
  }
  // Uploading and waiting outlast a token, so each request has a fresh one.
  const ask = (method, path, body, options) => asker(apple, token(secrets, clock()))(method, path, body, options);
  const tasks = {
    look: async () => {
      const { app: there } = await look(ask, secrets, say, clock());
      if (there) await testers(ask, there, { say, wait, change: false });
      return { good: true, result: 'sprawdzone, nic nie zostało zmienione.' };
    },
    testers: async () => {
      const there = await theApp(ask);
      say(`aplikacja w App Store Connect: ${there ? 'jest' : 'nie ma, czeka na krok 17'}`);
      return there ? testers(ask, there, { say, wait, change: true }) : { good: false, result: 'nie ma czego przygotować.' };
    },
    send: () => send(ask, secrets, app, project, { say, now: clock(), wait, clock, tools, authority }),
  };
  try {
    const { good, result } = await tasks[task]();
    say(`WYNIK: ${result}`);
    return good;
  } catch (error) {
    if (error instanceof Refused) say(saying(error));
    else if (error instanceof Stopped) say(`Przerwane: ${error.message}`);
    else throw error;
    say(`WYNIK: ${{ look: 'nie wszystko dało się sprawdzić.', testers: 'nie skończone. Można uruchomić jeszcze raz: to, co już jest, zostanie.' }[task] ?? 'nie wysłano. Można uruchomić od nowa: certyfikat i profil, jeśli już powstały, zostaną użyte.'}`);
    return false;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const say = (words) => console.log(words);
  const [task, app, project] = process.argv.slice(2);
  const rehearsal = task === 'rehearse';
  let good = false;
  sayIfCut(say);
  try {
    if (rehearsal) {
      // Its words are open, so it must have nothing to give away.
      if (Object.keys(process.env).some((name) => /^(ASC|APPLE_IAP|APPLE_SERVICE)_(KEY|ISSUER)|^APPLE_TEAM_ID$/.test(name))) throw new Stopped('w próbie nie może być żadnych sekretów.');
      const { rehearse } = await import('../test/helpers/apple.js');
      // Given to it, not imported by it: this file is not done loading while
      // it waits here, so whoever imports it from there waits for ever.
      good = await rehearse({ app, project, say, run, tools: machine({ open: true }) });
    } else good = await run(task, app, process.env, { say, project });
  } catch (error) {
    if (error instanceof Stopped) say(`Przerwane: ${error.message}`);
    else if (rehearsal) say(`Błąd w naszym narzędziu: ${error.stack}`);
    // Not its message, which could hold what must not be printed.
    else console.log(`Błąd w naszym narzędziu (${error instanceof TypeError ? 'TypeError' : 'inny'}). Nic więcej nie wypisujemy, bo log jest publiczny.`);
  }
  process.exitCode = good ? 0 : 1;
  sayIfCut.done = true;
}
