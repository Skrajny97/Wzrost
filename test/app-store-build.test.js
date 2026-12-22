// Signing the iPhone app and sending it to TestFlight (tools/
// app-store-build.mjs), against a stand-in for Apple with real certificates
// and with the Mac's own tools played here. On a Mac the same runs for real:
// `rehearse` in helpers/apple.js.

import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { X509Certificate, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { PROFILE, certificateRequest, entitlements, run, signingKey } from '../tools/app-store-build.mjs';
import { PRIVATE, standIn } from './helpers/apple.js';

// A made-up key, and the beginning of what comes of it.
const FIXED = { x: 'O_BYt1wyaH8WSSrLitaRU8UzAkG6QYMjFT7WrNx_8ck', y: 'r33WAYH9YejPUAYXJ-cUpRQOQG3r_-auqZSDdO2XyKE', n: '2liacLf8VMAAbtbqtr34IzDW' };
const ASKED = '<plist><dict><!-- <key>no</key> --><key>aps-environment</key><string>$(APS_ENVIRONMENT)</string><key>com.apple.developer.applesignin</key><array/></dict></plist>';

describe('The build for TestFlight', () => {
  let stand;
  let app;
  let folder;
  const printed = [];
  before(async () => {
    stand = await standIn();
    folder = mkdtempSync(join(tmpdir(), 'insight-build-'));
    app = join(folder, 'Insight.app');
    mkdirSync(app);
    writeFileSync(join(app, 'Insight'), randomBytes(50001));
    writeFileSync(join(folder, 'Insight.entitlements'), ASKED);
  });
  beforeEach(() => {
    Object.assign(stand.apple, { app: true, certificates: [], profiles: [], uploads: [], received: null, asked: [], sent: [], states: ['PROCESSING', 'COMPLETE'], errors: [], most: 3, may: ['aps-environment', 'com.apple.developer.applesignin'], breaks: 0, special: null });
    build = 101;
  });
  after(() => {
    stand.close();
    rmSync(folder, { recursive: true, force: true });
    const all = printed.join('\n');
    const inside = [...Object.values(PRIVATE), ...Object.values(stand.env).flatMap((value) => value.split('\n').filter((line) => line && !line.startsWith('-----')))];
    for (const value of inside) assert.ok(!all.includes(value), 'something of Apple’s or of the secrets was printed');
  });

  let build = 101;
  // The Mac's tools: what they are asked, and as much of their work as the
  // rest needs. `fails` is the one that does not go.
  const machine = (fails = null) => {
    const done = [];
    const seen = { key: null, folder: null };
    return {
      done,
      seen,
      written: (_, name) => ({ CFBundleShortVersionString: '1.0', CFBundleVersion: String(build), MinimumOSVersion: '17.0' })[name],
      run(command, args, options = {}) {
        const step = [command, ...args.slice(0, command === 'zip' ? 0 : 1)].join(' ');
        done.push([command, ...args].join(' '));
        if (args[0] === 'import' && args.includes('openssl')) {
          seen.key = createPrivateKey(readFileSync(args[1]));
          seen.folder = dirname(args[1]);
        }
        // Once in the keychain, the key is in no file any more.
        if (seen.folder && args[0] !== 'import') assert.ok(!existsSync(join(seen.folder, 'key.pem')), `${step}: the key is still in its file`);
        if (step === fails) throw new Error(`${step}: ${PRIVATE.name}`);
        if (command === 'ditto') cpSync(args[0], args[1], { recursive: true });
        if (step === 'security list-keychains' && !args.includes('-s')) return Buffer.from('    "/Users/runner/Library/Keychains/login.keychain-db"\n');
        if (step === 'codesign -d') return readFileSync(join(seen.folder, 'entitlements.plist'));
        if (command === 'zip') return execFileSync('zip', args, options);
        return Buffer.from('');
      },
    };
  };
  const job = async (task, { tools = machine(), env = {}, project = folder, clock } = {}) => {
    const lines = [];
    const good = await run(task, app, { ...stand.env, ...env }, { say: (words) => lines.push(words), project, apple: stand.url, authority: stand.url, tools, wait: async () => {}, ...(clock && { clock }) });
    printed.push(...lines);
    return { good, lines, text: lines.join('\n'), tools };
  };
  const made = () => stand.apple.sent.map((one) => one.type ?? one);

  test('the signing key is always the same for one App Store Connect key, sound, and another’s is another', () => {
    const one = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;
    const key = signingKey(one);
    assert.ok(signingKey(one).equals(key));
    assert.ok(!signingKey(one, 2).equals(key) && !signingKey(generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey).equals(key));
    const check = (args, input) => execFileSync('openssl', args, { input, stdio: 'pipe' }).toString();
    assert.match(check(['rsa', '-check', '-noout'], key.export({ type: 'pkcs1', format: 'pem' })), /RSA key ok/);
    assert.deepEqual([key.asymmetricKeyDetails.modulusLength, key.asymmetricKeyDetails.publicExponent], [2048, 65537n]);
    assert.match(check(['req', '-noout', '-pubkey'], certificateRequest(key)), new RegExp(createPublicKey(key).export({ type: 'spki', format: 'pem' }).split('\n')[2].replace(/[+/]/g, '\\$&')));
    // Fixed for good: another way of making it would leave the certificate
    // at Apple without its key.
    const fixed = createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: 'yYklz0UsaO1M7WdJVs-Xd8gGvCZG6v3bqtfpSvFsHQw', x: FIXED.x, y: FIXED.y } });
    assert.equal(signingKey(fixed).export({ format: 'jwk' }).n.slice(0, 24), FIXED.n);
  });

  test('„look” only looks', async () => {
    const { good, lines } = await job('look');
    assert.ok(good);
    assert.deepEqual(lines.slice(3), ['aplikacja w App Store Connect: jest', 'identyfikator: jest', 'certyfikaty wydawnicze: 0, nasz: nie ma, powstanie przy wysyłaniu', 'nasz profil: nie ma, powstanie przy wysyłaniu', 'WYNIK: sprawdzone, nic nie zostało zmienione.']);
    assert.deepEqual(stand.apple.sent, []);
    stand.apple.app = false;
    assert.match((await job('look')).text, /nie ma, czeka na krok 17/);
  });

  test('the first sending makes the certificate and the profile, signs and sends the whole file; the next uses them', async () => {
    const { good, text, tools } = await job('send');
    assert.ok(good, text);
    assert.match(text, /paczka: wersja 1\.0 \(101\), od iOS 17\.0\ncertyfikat: nowy, na rok\nprofil: nowy\npodpis: sprawdzony, paczka 0\.\d MB\nwysłana do Apple\nApple sprawdziło paczkę: gotowa do TestFlight\nWYNIK: gotowe\.$/);
    assert.deepEqual(made(), ['certificates', 'profiles', 'buildUploads', 'buildUploadFiles', 'buildUploadFiles']);
    const [certificate, profile, upload, file, sent] = stand.apple.sent;
    assert.equal(certificate.attributes.certificateType, 'DISTRIBUTION');
    assert.deepEqual([profile.attributes, profile.relationships.certificates.data], [{ name: PROFILE, profileType: 'IOS_APP_STORE' }, [{ type: 'certificates', id: 'CERT1' }]]);
    assert.deepEqual(upload.attributes, { cfBundleShortVersionString: '1.0', cfBundleVersion: '101', platform: 'IOS' });
    assert.deepEqual([file.attributes.assetType, file.attributes.uti, sent.attributes], ['ASSET', 'com.apple.ipa', { uploaded: true }]);
    // What arrived is a whole package: the app with the profile in it.
    writeFileSync(join(folder, 'came.ipa'), stand.apple.received);
    const inside = execFileSync('unzip', ['-Z1', join(folder, 'came.ipa')]).toString().split('\n');
    assert.ok(['Payload/Insight.app/Insight', 'Payload/Insight.app/embedded.mobileprovision'].every((name) => inside.includes(name)));
    // Signed with the key of the certificate, in a keychain of its own, by
    // the certificate's fingerprint.
    const ours = new X509Certificate(Buffer.from(stand.apple.certificates[0].attributes.certificateContent, 'base64'));
    assert.ok(ours.checkPrivateKey(tools.seen.key));
    assert.ok(tools.done.some((line) => line.startsWith(`codesign --force --sign ${ours.fingerprint.replaceAll(':', '')} --keychain ${tools.seen.folder}`)));

    stand.apple.sent = [];
    build = 102;
    const next = await job('send');
    assert.ok(next.good, next.text);
    assert.deepEqual(made(), ['buildUploads', 'buildUploadFiles', 'buildUploadFiles']);
  });

  test('nothing of the key is left on the Mac, whichever step fails, and the failure names no one', async () => {
    for (const fails of [null, 'security import', 'security set-key-partition-list', 'codesign --force', 'codesign --verify', 'zip']) {
      const tools = machine(fails);
      if (fails) await assert.rejects(job('send', { tools }));
      else await job('send', { tools });
      assert.ok(tools.seen.folder && !existsSync(tools.seen.folder), `${fails}: the folder is left`);
      assert.ok(tools.done.at(-1).startsWith('security delete-keychain'), fails);
      assert.match(tools.done.at(-2), /list-keychains -d user -s \/Users\/runner\/Library\/Keychains\/login\.keychain-db$/);
      build += 1;
    }
  });

  test('others’ certificates stay: ours is known by its key, renewed when it ends, and never made room for', async () => {
    const other = stand.issue(certificateRequest(generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey));
    const foreign = (id) => ({ type: 'certificates', id, attributes: { certificateContent: other } });
    stand.apple.certificates = [foreign('A')];
    assert.ok((await job('send')).good);
    assert.deepEqual(stand.apple.sent[1].relationships.certificates.data, [{ type: 'certificates', id: 'CERT2' }]);
    // In a year's time: ours is there but near its end.
    stand.apple.sent = [];
    build = 102;
    const late = Date.now() + 355 * 86400000;
    assert.match((await job('look', { clock: () => late })).text, /certyfikaty wydawnicze: 2, nasz: nie ma/);
    // No room for another: it stops, and removes nothing.
    stand.apple.certificates = [foreign('A'), foreign('B'), foreign('C')];
    stand.apple.profiles = [];
    const full = await job('send');
    assert.equal(full.good, false);
    assert.match(full.text, /409 ENTITY_ERROR\.\nPrzerwane: Apple nie daje nowego certyfikatu[^]*Sam żadnego nie usuwam/);
    assert.ok(!stand.apple.asked.some((one) => one.startsWith('DELETE')));
  });

  test('our profile is made anew when it does not fit; one of another name is not touched', async () => {
    assert.ok((await job('send')).good);
    const stranger = { ...stand.apple.profiles[0], id: 'THEIRS', attributes: { ...stand.apple.profiles[0].attributes, name: `${PROFILE} 2` } };
    stand.apple.profiles[0].attributes.profileState = 'INVALID';
    stand.apple.profiles.push(stranger);
    stand.apple.sent = [];
    build = 102;
    assert.ok((await job('send')).good);
    assert.deepEqual(made().slice(0, 2), ['/v1/profiles/PROFILE1', 'profiles']);
    assert.ok(stand.apple.profiles.includes(stranger));
    // The identifier without Sign in with Apple: said before anything is signed.
    stand.apple.profiles = [];
    stand.apple.may = ['aps-environment'];
    build = 103;
    const without = await job('send');
    assert.match(without.text, /w nowym profilu brakuje powiadomień albo logowania Apple/);
    assert.equal(without.tools.done.length, 0);
  });

  test('what Apple or the line refuses is told by its code, and a lost part is sent again', async () => {
    stand.apple.breaks = 2;
    assert.ok((await job('send')).good);
    // The same number again is refused before anything is made.
    stand.apple.sent = [];
    assert.match((await job('send', { project: join(folder, 'nie ma') })).text, /nie ma ios\/Insight\.entitlements, czyli etapu 3/);
    assert.match((await job('send')).text, /ten numer wersji już był u Apple/);
    assert.deepEqual(stand.apple.sent, []);
    build = 102;
    stand.apple.breaks = 9;
    assert.match((await job('send')).text, /Przerwane: wysyłka przerwana \(500\)\./);
    build = 103;
    Object.assign(stand.apple, { breaks: 0, states: ['FAILED'], errors: ['90161', PRIVATE.team, PRIVATE.name, 'INVALID_SIGNATURE'] });
    const failed = await job('send');
    assert.equal(failed.good, false);
    assert.match(failed.text, /Kody: 90161, bez kodu, bez kodu, INVALID_SIGNATURE\./);
    // Apple still looking after 35 minutes is no failure.
    build = 104;
    stand.apple.states = ['PROCESSING'];
    let now = Date.now();
    const slow = await job('send', { clock: () => (now += 60000) });
    assert.ok(slow.good);
    assert.match(slow.text, /Apple jeszcze sprawdza paczkę\. To nie błąd/);
    stand.apple.special = (asked, refuse) => asked.startsWith('GET /v1/apps') && (refuse(403, 'FORBIDDEN.REQUIRED_AGREEMENTS_MISSING_OR_EXPIRED'), true);
    assert.match((await job('look')).text, /Czeka umowa do przyjęcia/);
    assert.match((await job('look', { env: { ASC_KEY_P8: '' } })).text, /ASC_KEY_P8: brak[^]*Apple o nic nie pytano/);
  });

  test('the signature gives the app what its project asks for, and an entitlement it does not know stops it', () => {
    const list = entitlements(ASKED, 'TEAM234567');
    assert.match(list, /<string>TEAM234567\.com\.insightrpg\.app<\/string>/);
    assert.match(list, /<key>get-task-allow<\/key><false\/>/);
    assert.match(list, /<key>aps-environment<\/key><string>production<\/string>/);
    assert.throws(() => entitlements(ASKED.replace('<array/>', '<array/><key>com.apple.developer.healthkit</key><true/>'), 'TEAM234567'), /uprawnienia/);
    assert.throws(() => entitlements(ASKED.replace('com.apple.developer.applesignin', 'com.apple.developer.healthkit'), 'TEAM234567'), /uprawnienia/);
    assert.throws(() => entitlements('<plist><dict></dict></plist>', 'TEAM234567'), /uprawnienia/);
  });
});

// The script itself, started as the job starts it: a part that waits for its
// own script never ends there, and only there (the first rehearsal on the
// Mac, 22.12.2026). The Mac's tools are small stand-ins on PATH, each doing
// as much of its work as the next one needs.
describe('The script on its own', () => {
  const TOOLS = {
    sudo: '[ "$1" = -n ] && shift\nexec "$@"',
    security: 'case "$1" in\n  list-keychains) [ $# -gt 3 ] || echo \'    "/Users/runner/Library/Keychains/login.keychain-db"\' ;;\n  create-keychain) touch "$4" ;;\n  delete-keychain) rm "$2" ;;\n  import) test -s "$2" && test -f "$4" ;;\nesac',
    ditto: 'if [ "$1" = -x ]; then unzip -q "$3" -d "$4"; else cp -R "$1" "$2"; fi',
    plutil: 'case "$2" in CFBundleShortVersionString) echo 1.0 ;; CFBundleVersion) echo 31 ;; MinimumOSVersion) echo 17.0 ;; *) exit 1 ;; esac',
    codesign: 'for app; do :; done\ncase "$1" in\n  --force) while [ "$1" != --entitlements ]; do shift; done; cp "$2" "$app/signed-for" ;;\n  --verify) test -f "$app/signed-for" ;;\n  -d) cat "$app/signed-for" ;;\nesac',
  };
  let folder;
  before(() => {
    folder = mkdtempSync(join(tmpdir(), 'insight-script-'));
    for (const name of ['bin', 'Insight.app', 'ios']) mkdirSync(join(folder, name));
    writeFileSync(join(folder, 'Insight.app', 'Insight'), randomBytes(50001));
    writeFileSync(join(folder, 'ios', 'Insight.entitlements'), ASKED);
    for (const [name, script] of Object.entries(TOOLS)) {
      writeFileSync(join(folder, 'bin', name), `#!/bin/bash\nset -e\nif [ "$FAILS" = "${name} $1" ]; then echo "the tool's own words" >&2; exit 7; fi\n${script}\n`);
      chmodSync(join(folder, 'bin', name), 0o755);
    }
  });
  after(() => rmSync(folder, { recursive: true, force: true }));
  const start = (script, args, env = {}) =>
    new Promise((done) => {
      const clean = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(ASC|APPLE|NODE)_/.test(name)));
      execFile(process.execPath, [fileURLToPath(new URL(`../tools/${script}`, import.meta.url)), ...args], { env: { ...clean, PATH: `${join(folder, 'bin')}:${process.env.PATH}`, ...env }, timeout: 60000 }, (error, out, err) => done({ code: error?.code ?? 0, out, err }));
    });
  const rehearse = (env) => start('app-store-build.mjs', ['rehearse', join(folder, 'Insight.app'), join(folder, 'ios')], env);

  test('a rehearsal goes the whole way and says so', async () => {
    const { code, out, err } = await rehearse();
    assert.deepEqual([code, err], [0, ''], out);
    assert.match(out, /paczka: wersja 1\.0 \(31\), od iOS 17\.0\ncertyfikat: nowy[^]*wysłana do Apple[^]*to, co doszło: podpis dobry, uprawnienia całe[^]*certyfikaty wydawnicze: 1, nasz: jest\nnasz profil: jest[^]*PRÓBA: udana, cała droga działa\.\n$/);
  });

  test('a tool that fails is quoted in a rehearsal, which has no secrets and takes none', async () => {
    const { code, out } = await rehearse({ FAILS: 'codesign --force' });
    assert.equal(code, 1);
    assert.match(out, /Przerwane: codesign --force nie dał rady \(7\): the tool's own words\.[^]*PRÓBA: nieudana/);
    // A Mac that trusts nobody new does not end it by itself.
    const wary = await rehearse({ FAILS: 'security add-trusted-cert' });
    assert.equal(wary.code, 0);
    assert.match(wary.out, /Mac nie zaufał zastępczemu Apple, próbuję dalej\. security add-trusted-cert nie dał rady/);
    const secrets = await rehearse({ ASC_KEY_ID: 'MAIN234567' });
    assert.deepEqual([secrets.code, secrets.out], [1, 'Przerwane: w próbie nie może być żadnych sekretów.\n']);
  });

  test('with the keys the tool’s words stay unsaid', async () => {
    const { machine: tools } = await import('../tools/app-store-build.mjs');
    for (const [open, words] of [[false, 'bash -c nie dał rady (3).'], [true, 'bash -c nie dał rady (3): Imię Nazwisko.']]) assert.throws(() => tools({ open }).run('bash', ['-c', 'echo "Imię Nazwisko" >&2; exit 3']), { message: words });
    // Closed unless a rehearsal opens them.
    assert.throws(() => tools().run('bash', ['-c', 'echo "Imię Nazwisko" >&2; exit 3']), { message: 'bash -c nie dał rady (3).' });
  });

  test('either script cut by Node while it waits for nothing says that, not only code 13', async () => {
    const stand = await standIn();
    try {
      const waits = { ...stand.env, NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent('globalThis.fetch = () => new Promise(() => {});')}` };
      for (const [script, args] of [
        ['app-store-build.mjs', ['look']],
        ['app-store.mjs', ['check']],
      ]) {
        const { code, out } = await start(script, args, waits);
        assert.equal(code, 13);
        assert.match(out, /WYNIK: nie wiadomo\. Skrypt czekał na coś, co już nie mogło przyjść/, script);
      }
    } finally {
      stand.close();
    }
  });
});
