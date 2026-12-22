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
import words from '../tools/app-store-testers.json' with { type: 'json' };
import { REFUNDS } from '../tools/app-store-testers.mjs';
import { PRIVATE, TYPED, fresh, newBuild, standIn } from './helpers/apple.js';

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
    Object.assign(stand.apple, fresh());
    build = 101;
  });
  after(() => {
    stand.close();
    rmSync(folder, { recursive: true, force: true });
    const all = printed.join('\n');
    const inside = [...Object.values(PRIVATE), ...Object.values(TYPED), ...Object.values(stand.env).flatMap((value) => value.split('\n').filter((line) => line && !line.startsWith('-----')))];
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
    assert.deepEqual(lines.slice(3), [
      'aplikacja w App Store Connect: jest',
      'identyfikator: jest',
      'certyfikaty wydawnicze: 0, nasz: nie ma, powstanie przy wysyłaniu',
      'nasz profil: nie ma, powstanie przy wysyłaniu',
      'adres zwrotów: do wpisania: adres dla prawdziwych zakupów (puste), wersja dla prawdziwych zakupów (puste), adres dla prób (puste), wersja dla prób (puste)',
      'informacje o teście po angielsku: brak',
      'informacje o teście po polsku: brak',
      'grupa Ja: nie ma',
      'grupa Testerzy: nie ma',
      'notatka dla recenzenta: nie ma',
      'dane, które wpisuje autor: są wszystkie',
      'wersja w TestFlight: nie ma jeszcze żadnej',
      'WYNIK: sprawdzone, nic nie zostało zmienione.',
    ]);
    // What stands there already, and the author's sign-in not typed yet.
    stand.apple.builds = [newBuild('99')];
    stand.apple.told = { subscriptionStatusUrl: 'https://insight.test/old', subscriptionStatusUrlVersion: 'V1' };
    stand.apple.review = { ...TYPED, demoAccountName: '', demoAccountPassword: null, notes: PRIVATE.name };
    const { text } = await job('look');
    assert.match(text, /adres zwrotów: do wpisania: adres dla prawdziwych zakupów \(inne niż nasze\), wersja dla prawdziwych zakupów \(inne niż nasze\), adres dla prób \(puste\)[^]*notatka dla recenzenta: do poprawienia\ndane, które wpisuje autor: brakuje: login konta dla recenzenta, hasło konta dla recenzenta\nwersja 1\.0 \(99\): Apple jeszcze ją przygotowuje\nWYNIK: sprawdzone/);
    assert.deepEqual(stand.apple.sent, []);
    stand.apple.app = false;
    assert.match((await job('look')).text, /nie ma, czeka na krok 17/);
  });

  test('the first sending makes the certificate and the profile, signs and sends the whole file; the next uses them', async () => {
    const { good, text, tools } = await job('send');
    assert.ok(good, text);
    assert.match(text, /paczka: wersja 1\.0 \(101\), od iOS 17\.0\ncertyfikat: nowy, na rok\nprofil: nowy\npodpis: sprawdzony, paczka 0\.\d MB\nwysłana do Apple\nApple sprawdziło paczkę: gotowa do TestFlight\nadres zwrotów: wpisany\n[^]*wersja 1\.0 \(101\): wysłana do sprawdzenia przez Apple\nwersja 1\.0 \(101\) w grupie Testerzy: dodana\nwersja 1\.0 \(101\): czeka na sprawdzenie przez Apple\nWYNIK: wersja czeka na Apple\. Testerów autor dodaje sam\.$/);
    assert.deepEqual(made().slice(0, 5), ['certificates', 'profiles', 'buildUploads', 'buildUploadFiles', 'buildUploadFiles']);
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
    // And of the test only what belongs to the new build.
    assert.deepEqual(made().slice(0, 3), ['buildUploads', 'buildUploadFiles', 'buildUploadFiles']);
    assert.deepEqual(made().slice(3), ['betaBuildLocalizations', 'betaBuildLocalizations', 'buildBetaDetails', 'betaAppReviewSubmissions', [{ type: 'builds', id: 'BUILD102' }]]);
    assert.deepEqual(stand.apple.builds.map((one) => one.groups), [['GROUP2'], ['GROUP2']]);
    // The very build it sent, not one found in Apple's list.
    assert.ok(!stand.apple.asked.includes('GET /v1/builds'));
  });

  test('„testers” prepares the test before there is a build, and a second run changes nothing', async () => {
    stand.apple.review = { notes: null, demoAccountRequired: false };
    // A language Apple added by itself, and one the author wrote in.
    stand.apple.information = { A: { locale: 'en-GB' }, B: { locale: 'de-DE', description: PRIVATE.name } };
    const first = await job('testers');
    assert.equal(first.good, false);
    assert.match(first.text, /adres zwrotów: wpisany\n[^]*grupa Ja: założona\ngrupa Testerzy: założona\nnotatka dla recenzenta: wpisana\ndane, które wpisuje autor: brakuje: imię, nazwisko, telefon, e-mail, login konta dla recenzenta, hasło konta dla recenzenta\nwersja w TestFlight: nie ma jeszcze żadnej\nWYNIK: przygotowane, czeka na dane autora i na wersję aplikacji\.$/);
    assert.deepEqual(stand.apple.told, { subscriptionStatusUrl: REFUNDS, subscriptionStatusUrlVersion: 'V2', subscriptionStatusUrlForSandbox: REFUNDS, subscriptionStatusUrlVersionForSandbox: 'V2' });
    // Nobody can come in by a link: the outside group has none.
    assert.deepEqual(stand.apple.groups, { GROUP1: { name: 'Ja', isInternalGroup: true, hasAccessToAllBuilds: true }, GROUP2: { name: 'Testerzy', isInternalGroup: false } });
    assert.deepEqual(stand.apple.information['INFO-pl'], { locale: 'pl', feedbackEmail: words.feedback, ...words.information.pl });
    assert.equal(stand.apple.information.A.description, words.information['en-US'].description);
    assert.equal(stand.apple.information.B.description, PRIVATE.name);
    assert.equal(stand.apple.review.notes, words.note.join('\n\n'));

    // Apple keeps other line ends, and the author another address for words.
    stand.apple.review = { ...TYPED, demoAccountRequired: false, notes: `${words.note.join('\r\n\r\n')}\r\n` };
    stand.apple.information['INFO-pl'].feedbackEmail = TYPED.contactEmail;
    stand.apple.sent = [];
    const second = await job('testers');
    assert.ok(second.good);
    assert.match(second.text, /adres zwrotów: jest\ninformacje o teście po angielsku: gotowe\n[^]*WYNIK: przygotowane, czeka na wersję aplikacji\.$/);
    // Only that the sign-in is needed, now that it is there; then nothing.
    assert.deepEqual(stand.apple.sent.map((one) => one.attributes), [{ demoAccountRequired: true }]);
    await job('testers');
    assert.equal(stand.apple.sent.length, 1);
    assert.equal(stand.apple.information['INFO-pl'].feedbackEmail, TYPED.contactEmail);
    stand.apple.app = false;
    assert.match((await job('testers')).text, /nie ma, czeka na krok 17\nWYNIK: nie ma czego przygotować/);
  });

  test('no build goes to Apple’s look while a field of the author’s is empty; filled in, the same build goes, once', async () => {
    const names = { contactFirstName: 'imię', contactLastName: 'nazwisko', contactPhone: 'telefon', contactEmail: 'e-mail', demoAccountName: 'login konta dla recenzenta', demoAccountPassword: 'hasło konta dla recenzenta' };
    stand.apple.builds = [newBuild('7')];
    for (const [field, name] of Object.entries(names)) {
      for (const nothing of [null, ' ']) {
        stand.apple.review = { ...TYPED, demoAccountRequired: true, notes: null, [field]: nothing };
        const { good, text } = await job('testers');
        assert.equal(good, false);
        assert.ok(text.includes(`wersja 1.0 (7): nie wysyłam jej do sprawdzenia. Brakuje: ${name}. Miejsce: `), text);
        assert.match(text, /WYNIK: wersja czeka na dane autora\./);
      }
    }
    assert.ok(!made().includes('betaAppReviewSubmissions') && stand.apple.builds[0].groups.length === 0);
    stand.apple.review = { ...TYPED, demoAccountRequired: false, notes: null };
    const sent = await job('testers');
    assert.ok(sent.good, sent.text);
    assert.deepEqual([stand.apple.builds[0].groups, stand.apple.builds[0].notifies, stand.apple.review.demoAccountRequired], [['GROUP2'], true, true]);
    assert.deepEqual(stand.apple.builds[0].words['WORDS-BUILD7-pl'], { locale: 'pl', ...words.whatToTest.pl });
    stand.apple.sent = [];
    const again = await job('testers');
    assert.ok(again.good);
    assert.match(again.text, /w grupie Testerzy: jest\nwersja 1\.0 \(7\): czeka na sprawdzenie przez Apple/);
    assert.deepEqual(stand.apple.sent, []);
    stand.apple.builds[0].external = ['BETA_APPROVED'];
    assert.match((await job('testers')).text, /przyjęta przez Apple\nWYNIK: wersja jest po sprawdzeniu\. Autor może dodawać testerów\.$/);
    assert.deepEqual(stand.apple.sent, []);
  });

  test('a build Apple sent back, still prepares or asks about is not sent, and an unknown state is not printed', async () => {
    for (const [state, words] of [
      ['BETA_REJECTED', /odrzucona przez Apple\. Powód jest w App Store Connect/],
      ['PROCESSING', /Apple jeszcze ją przygotowuje/],
      ['MISSING_EXPORT_COMPLIANCE', /Apple pyta o szyfrowanie/],
      [PRIVATE.name, /Apple podaje stan, którego nie znam/],
      ['constructor', /Apple podaje stan, którego nie znam/],
    ]) {
      stand.apple.builds = [{ ...newBuild('8'), external: [state] }];
      const { good, text } = await job('testers');
      assert.equal(good, false, state);
      assert.match(text, words);
      assert.match(text, /WYNIK: wersja nie poszła do sprawdzenia, zob\. wyżej\.$/);
    }
    assert.ok(!made().includes('betaAppReviewSubmissions') && !made().some(Array.isArray));
    // Its number and version are Apple's words too.
    stand.apple.builds = [{ ...newBuild(PRIVATE.id, PRIVATE.name), external: ['PROCESSING'] }];
    assert.match((await job('look')).text, /wersja \? \(\?\): /);
  });

  test('what Apple refuses in the middle is told, and the next run ends it', async () => {
    // Without Polish the test goes on.
    stand.apple.special = (asked, refuse) => asked === 'POST /v1/betaAppLocalizations' && stand.apple.information['INFO-en-US'] && (refuse(409, 'ENTITY_ERROR.ATTRIBUTE.INVALID'), true);
    const english = await job('send');
    assert.ok(english.good, english.text);
    assert.match(english.text, /informacje o teście po polsku: Apple odmówiło: 409 ENTITY_ERROR\.ATTRIBUTE\.INVALID\. Wystarczy po angielsku\./);
    // A refusal after the build has gone does not say that it has not.
    Object.assign(stand.apple, fresh(), { special: (asked, refuse) => asked === 'POST /v1/betaGroups' && (refuse(403, 'FORBIDDEN_ERROR'), true) });
    build = 102;
    const half = await job('send');
    assert.equal(half.good, false);
    assert.match(half.text, /403 FORBIDDEN_ERROR\.[^]*WYNIK: wersja jest w TestFlight, ale reszta nie jest skończona\. Dokończy ją zadanie testers/);
    assert.match((await job('testers')).text, /WYNIK: nie skończone\. Można uruchomić jeszcze raz: to, co już jest, zostanie\.$/);
    stand.apple.special = null;
    const rest = await job('testers');
    assert.ok(rest.good, rest.text);
    assert.match(rest.text, /wersja 1\.0 \(102\): wysłana do sprawdzenia/);
    // Without English it does not go on; an address Apple takes and does not
    // keep is told; and a group of the other kind stops the build.
    Object.assign(stand.apple, fresh(), { builds: [newBuild('9')], special: (asked, refuse) => asked === 'POST /v1/betaAppLocalizations' && (refuse(409, 'ENTITY_ERROR'), true) });
    assert.match((await job('testers')).text, /Apple odmówiło: 409 ENTITY_ERROR\.\nWYNIK: nie skończone/);
    assert.ok(!made().includes('betaAppReviewSubmissions'));
    Object.assign(stand.apple, fresh(), { keeps: () => ({}) });
    const forgotten = await job('testers');
    assert.equal(forgotten.good, false);
    assert.match(forgotten.text, /adres zwrotów: Apple przyjęło zmianę, ale potem jej nie widać, w jej odpowiedzi też nie: adres [^\n]* Brakuje: adres dla prawdziwych zakupów \(puste\), wersja dla prawdziwych zakupów \(puste\), adres dla prób \(puste\), wersja dla prób \(puste\)\.\n/);
    // Refused, it does not hold the build back.
    Object.assign(stand.apple, fresh(), { builds: [newBuild('9')], special: (asked, refuse) => asked.startsWith('PATCH /v1/apps/') && (refuse(409, 'ENTITY_ERROR'), true) });
    const without = await job('testers');
    assert.equal(without.good, false);
    assert.match(without.text, /adres zwrotów: Apple odmówiło: 409 ENTITY_ERROR\. Brakuje: adres [^]*wysłana do sprawdzenia przez Apple/);
    Object.assign(stand.apple, fresh(), { groups: { OWN: { name: 'Testerzy', isInternalGroup: true } }, builds: [newBuild('9')] });
    const other = await job('testers');
    assert.match(other.text, /grupa Testerzy: jest, ale tylko dla osób z konta\. Zmień jej nazwę[^]*WYNIK: grupa do poprawienia/);
    assert.ok(!made().includes('betaAppReviewSubmissions'));
  });

  test('the address of refunds is looked for again before it is said to be missing, and told by its place', async () => {
    // Not at the look before, nor at the first two after the change.
    stand.apple.blind = 3;
    const slow = await job('testers');
    assert.match(slow.text, /adres zwrotów: wpisany\n/);
    const changes = () => stand.apple.sent.filter((one) => one.type === 'apps').map((one) => Object.keys(one.attributes).length);
    assert.deepEqual(changes(), [4]);
    assert.match((await job('testers')).text, /adres zwrotów: jest\n/);
    // The trial one is not kept, sent whole or in halves: Apple sends those
    // to the other, so nothing is wrong.
    Object.assign(stand.apple, fresh(), { keeps: ({ subscriptionStatusUrl, subscriptionStatusUrlVersion }) => ({ ...(subscriptionStatusUrl && { subscriptionStatusUrl, subscriptionStatusUrlVersion }) }) });
    assert.match((await job('testers')).text, /adres zwrotów: wpisany, dla prób ten sam co dla prawdziwych zakupów\n/);
    assert.deepEqual(changes(), [4, 2, 2]);
    assert.match((await job('testers')).text, /adres zwrotów: jest, dla prób ten sam/);
    // Something else stands there: named, and not what it is.
    Object.assign(stand.apple, fresh(), { keeps: (all) => ({ ...all, subscriptionStatusUrlVersion: PRIVATE.name }) });
    const other = await job('testers');
    assert.equal(other.good, false);
    assert.match(other.text, /Brakuje: wersja dla prawdziwych zakupów \(inne niż nasze\)\.\n/);
    // Its answer to the change had it all, and its list never.
    Object.assign(stand.apple, fresh(), { blind: 99 });
    assert.match((await job('testers')).text, /potem jej nie widać, choć w jej odpowiedzi było wszystko\. Brakuje: /);
  });

  test('the words at Apple fit its fields, and the address of refunds is the server’s own', async () => {
    const { APP_STORE } = await import('../src/server/app-store.js');
    assert.ok(REFUNDS.endsWith(`/api/payments/notify/${APP_STORE}`));
    assert.match(readFileSync(new URL('../src/server/index.js', import.meta.url), 'utf8'), /\['POST', '\/api\/payments\/notify\/:provider', paymentNotice\]/);
    assert.ok(readFileSync(new URL('../src/client/regulamin.html', import.meta.url), 'utf8').includes(words.feedback), 'an address the game does not give itself');
    for (const text of [words.note.join('\n\n'), ...Object.values(words.information).map((one) => one.description), ...Object.values(words.whatToTest).map((one) => one.whatsNew)]) assert.ok(text.length > 0 && text.length <= 4000 && !/[—<>]{2}|—/.test(text));
    assert.deepEqual(Object.keys(words.information), Object.keys(words.whatToTest));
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
    assert.match(out, /paczka: wersja 1\.0 \(31\), od iOS 17\.0\ncertyfikat: nowy[^]*wysłana do Apple[^]*to, co doszło: podpis dobry, uprawnienia całe[^]*drugi raz to samo: nic nie trzeba było zmieniać[^]*certyfikaty wydawnicze: 1, nasz: jest\nnasz profil: jest[^]*PRÓBA: udana, cała droga działa\.\n$/);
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
