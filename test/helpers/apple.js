// A stand-in for the part of Apple that tools/app-store-build.mjs speaks to:
// the account with its app, certificates, profiles and uploads, and the test
// on TestFlight. It checks each token as Apple does, gives real certificates
// (of a house made here) for real requests, and puts into its answers what
// must never be printed.
// `rehearse` is a whole run against it on a real Mac, with made-up keys.

import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, verify } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { IDENTIFIER } from '../../tools/app-store.mjs';

export const PRIVATE = { team: 'TEAM9SEED9', id: 'ROWID12345', name: 'Imię Nazwisko' };
// What the author types at Apple himself, here made up.
export const TYPED = { contactFirstName: 'Próbimir', contactLastName: 'Zmyślony', contactPhone: '+48 000 000 000', contactEmail: 'ktos@insight.test', demoAccountName: 'zmyslony_login', demoAccountPassword: 'zmyslone-haslo-1' };

// The account as it stands before anything was sent, with the author's own
// fields filled in.
export const fresh = () => ({
  app: true,
  certificates: [],
  profiles: [],
  uploads: [],
  received: null,
  asked: [],
  sent: [],
  states: ['PROCESSING', 'COMPLETE'],
  errors: [],
  most: 3,
  may: ['aps-environment', 'com.apple.developer.applesignin'],
  breaks: 0,
  special: null,
  // The test on TestFlight: attributes by their row's id.
  told: {},
  // How many looks at the app do not show it yet, and what of a change is kept.
  blind: 0,
  keeps: (attributes) => attributes,
  groups: {},
  information: {},
  review: { ...TYPED, demoAccountRequired: false, notes: null },
  builds: [],
  after: 'WAITING_FOR_BETA_REVIEW',
});

export const newBuild = (number, version = '1.0') => ({ id: `BUILD${number}`, number, version, external: ['PROCESSING', 'READY_FOR_BETA_SUBMISSION'], notifies: false, words: {}, groups: [] });

// The test on TestFlight, by the rules Apple writes down: no build goes to its
// look without the contact, the sign-in and a description in every language,
// and one it has sent back does not go again.
async function onTestFlight({ apple, asked, row, send, refuse, path, method, fields }) {
  const [, , kind, id, rest] = path.split('/');
  const rows = (type, found) => Object.entries(found).map(([key, attributes]) => row(type, key, attributes));
  const put = (type, found, key) => {
    const { locale, ...attributes } = asked.attributes;
    found[key] = { ...(locale && { locale }), ...found[key], ...attributes };
    return send(method === 'POST' ? 201 : 200, { data: row(type, key, found[key]) });
  };
  const missing = ['contactFirstName', 'contactLastName', 'contactPhone', 'contactEmail', 'demoAccountName', 'demoAccountPassword'].filter((name) => !apple.review[name]);
  const build = apple.builds.find((one) => one.id === id);
  switch (`${method} ${kind}${rest ? `/${rest}` : ''}`) {
    case 'GET apps':
      if (apple.blind > 0) return (apple.blind -= 1), send(200, { data: row('apps', id, {}) });
      return send(200, { data: row('apps', id, apple.told) });
    case 'PATCH apps':
      Object.assign(apple.told, apple.keeps(asked.attributes));
      return send(200, { data: row('apps', id, apple.told) });
    case 'GET apps/betaGroups':
      return send(200, { data: rows('betaGroups', apple.groups) });
    case 'POST betaGroups': {
      const { isInternalGroup = false } = asked.attributes;
      if (!isInternalGroup && !Object.values(apple.groups).some((one) => one.isInternalGroup)) return refuse(409, 'ENTITY_ERROR');
      asked.attributes.isInternalGroup = isInternalGroup;
      return put('betaGroups', apple.groups, `GROUP${Object.keys(apple.groups).length + 1}`);
    }
    case 'GET betaGroups/relationships':
      return send(200, { data: apple.builds.filter((one) => one.groups.includes(id)).map((one) => ({ type: 'builds', id: one.id })) });
    case 'POST betaGroups/relationships':
      for (const one of asked) apple.builds.find((have) => have.id === one.id).groups.push(id);
      return send(204);
    case 'GET apps/betaAppLocalizations':
      return send(200, { data: rows('betaAppLocalizations', apple.information) });
    case 'POST betaAppLocalizations':
      return put('betaAppLocalizations', apple.information, `INFO-${asked.attributes.locale}`);
    case 'PATCH betaAppLocalizations':
      return put('betaAppLocalizations', apple.information, id);
    case 'GET apps/betaAppReviewDetail':
      return send(200, { data: row('betaAppReviewDetails', 'REVIEW1', apple.review) });
    case 'PATCH betaAppReviewDetails':
      if (asked.attributes.demoAccountRequired && !(apple.review.demoAccountName && apple.review.demoAccountPassword)) return refuse(409, 'ENTITY_ERROR.ATTRIBUTE.REQUIRED');
      Object.assign(apple.review, asked.attributes);
      return send(200, { data: row('betaAppReviewDetails', id, apple.review) });
    case 'GET builds': {
      const found = apple.builds.at(-1);
      if (fields.get('sort') !== '-uploadedDate' || fields.get('limit') !== '1') return refuse(400, 'PARAMETER_ERROR.ILLEGAL');
      return send(200, { data: found ? [row('builds', found.id, { version: found.number })] : [], ...(found && { included: [row('preReleaseVersions', 'PRE1', { version: found.version })] }) });
    }
    case 'GET builds/betaBuildLocalizations':
      return send(200, { data: rows('betaBuildLocalizations', build.words) });
    case 'POST betaBuildLocalizations': {
      const { id: whose } = asked.relationships.build.data;
      return put('betaBuildLocalizations', apple.builds.find((one) => one.id === whose).words, `WORDS-${whose}-${asked.attributes.locale}`);
    }
    case 'PATCH betaBuildLocalizations':
      return put('betaBuildLocalizations', apple.builds.find((one) => id.startsWith(`WORDS-${one.id}-`)).words, id);
    case 'GET builds/buildBetaDetail': {
      const externalBuildState = build.external.length > 1 ? build.external.shift() : build.external[0];
      return send(200, { data: row('buildBetaDetails', `DETAIL-${id}`, { autoNotifyEnabled: build.notifies, externalBuildState }) });
    }
    case 'PATCH buildBetaDetails':
      apple.builds.find((one) => id === `DETAIL-${one.id}`).notifies = asked.attributes.autoNotifyEnabled;
      return send(200, { data: row('buildBetaDetails', id, asked.attributes) });
    case 'POST betaAppReviewSubmissions': {
      const one = apple.builds.find((have) => have.id === asked.relationships.build.data.id);
      const written = Object.values(apple.information);
      if (missing.length || !apple.review.demoAccountRequired || !written.length || written.some((each) => !each.description) || one.external.at(-1) !== 'READY_FOR_BETA_SUBMISSION') return refuse(422, 'ENTITY_UNPROCESSABLE');
      // Its list says so a moment later.
      one.external = ['READY_FOR_BETA_SUBMISSION', apple.after];
      return send(201, { data: row('betaAppReviewSubmissions', one.id, { betaReviewState: 'WAITING_FOR_REVIEW' }) });
    }
    default:
      return null;
  }
}

export async function standIn() {
  const folder = mkdtempSync(join(tmpdir(), 'insight-apple-'));
  const at = (name) => join(folder, name);
  const openssl = (...args) => execFileSync('openssl', args, { stdio: 'pipe', cwd: folder });
  writeFileSync(at('ca.cnf'), '[req]\ndistinguished_name=name\nx509_extensions=ca\nprompt=no\n[name]\nCN=Insight stand-in\nOU=G3\n[ca]\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign\nsubjectKeyIdentifier=hash\n');
  writeFileSync(at('one.ext'), 'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=critical,codeSigning\nsubjectKeyIdentifier=hash\nauthorityKeyIdentifier=keyid\n');
  openssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '30', '-keyout', 'ca.key', '-out', 'ca.pem', '-config', 'ca.cnf');
  openssl('x509', '-in', 'ca.pem', '-outform', 'der', '-out', 'ca.cer');
  let serial = 100;
  const issue = (request, days = 365) => {
    writeFileSync(at('one.csr'), request);
    openssl('x509', '-req', '-in', 'one.csr', '-CA', 'ca.pem', '-CAkey', 'ca.key', '-set_serial', String((serial += 1)), '-days', String(days), '-extfile', 'one.ext', '-outform', 'der', '-out', 'one.cer');
    return readFileSync(at('one.cer')).toString('base64');
  };

  const main = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const env = { ASC_KEY_ID: 'MAIN234567', ASC_ISSUER_ID: '57246542-96fe-1a63-e053-0824d0110aaa', ASC_KEY_P8: main.privateKey.export({ type: 'pkcs8', format: 'pem' }) };
  const apple = fresh();

  // As Apple writes a profile: a plain list inside a signed file.
  const profileOf = (certificates) =>
    Buffer.concat([
      Buffer.from([0x30, 0x82, 0x01, 0x00]),
      Buffer.from(`<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>TeamName</key><string>${PRIVATE.name}</string><key>DeveloperCertificates</key>
	<array>${certificates.map((one) => `\n\t\t<data>${one.match(/.{1,60}/g).join('\n')}</data>`).join('')}
	</array><key>Entitlements</key><dict>
		<key>application-identifier</key>
		<string>${PRIVATE.team}.${IDENTIFIER}</string>
		${apple.may.includes('aps-environment') ? '<key>aps-environment</key>\n\t\t<string>production</string>' : ''}
		${apple.may.includes('com.apple.developer.applesignin') ? '<key>com.apple.developer.applesignin</key>\n\t\t<array>\n\t\t\t<string>Default</string>\n\t\t</array>' : ''}
	</dict></dict></plist>`),
      Buffer.from([0, 1, 2]),
    ]).toString('base64');

  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const { pathname, searchParams } = new URL(request.url, 'http://apple');
    const send = (status, data) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(data && JSON.stringify(data));
    const refuse = (status, code) => send(status, { errors: [{ code, title: PRIVATE.name, detail: `${PRIVATE.team} ${PRIVATE.id}` }] });
    if (pathname === '/AppleWWDRCAG3.cer') return response.end(readFileSync(at('ca.cer')));
    // The address a part goes to: its own pass, so no token may come there.
    if (pathname.startsWith('/part/')) {
      if (request.headers.authorization || request.headers['x-part'] !== 'yes') return send(400);
      if (apple.breaks > 0) return (apple.breaks -= 1), send(500);
      body.copy(apple.received, Number(pathname.slice(6)));
      return send(200);
    }
    const [head, claims, proof] = (request.headers.authorization ?? '').replace('Bearer ', '').split('.');
    const { exp, iss } = JSON.parse(Buffer.from(claims, 'base64url'));
    const signed = verify('sha256', Buffer.from(`${head}.${claims}`), { key: main.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(proof, 'base64url'));
    if (!signed || iss !== env.ASC_ISSUER_ID || exp * 1000 < Date.now() - 1000) return refuse(401, 'NOT_AUTHORIZED');
    apple.asked.push(`${request.method} ${pathname}`);
    if (apple.special?.(`${request.method} ${pathname}`, refuse)) return undefined;
    const asked = body.length > 0 ? JSON.parse(body).data : null;
    if (request.method !== 'GET') apple.sent.push(asked ?? pathname);
    const row = (type, id, attributes) => ({ type, id, attributes: { ...attributes, displayName: PRIVATE.name } });
    const [, , kind, id] = pathname.split('/');
    switch (`${request.method} ${id ? pathname.replace(`/${id}`, '/{id}') : pathname}`) {
      case 'GET /v1/apps':
        return send(200, { data: [row('apps', 'OTHER1', { bundleId: `${IDENTIFIER}.other` }), ...(apple.app ? [row('apps', 'APP1', { bundleId: IDENTIFIER })] : [])] });
      case 'GET /v1/bundleIds':
        return send(200, { data: [row('bundleIds', 'BUNDLE1', { identifier: IDENTIFIER })] });
      case 'GET /v1/certificates':
        return send(200, { data: apple.certificates });
      case 'POST /v1/certificates': {
        if (apple.certificates.length >= apple.most) return refuse(409, 'ENTITY_ERROR');
        const made = row('certificates', `CERT${apple.certificates.length + 1}`, { certificateContent: issue(asked.attributes.csrContent) });
        apple.certificates.push(made);
        return send(201, { data: made });
      }
      case 'GET /v1/profiles':
        return send(200, { data: apple.profiles });
      case 'POST /v1/profiles': {
        const chosen = asked.relationships.certificates.data.map((one) => apple.certificates.find((have) => have.id === one.id).attributes.certificateContent);
        const made = row('profiles', `PROFILE${apple.profiles.length + 1}`, { name: asked.attributes.name, profileState: 'ACTIVE', expirationDate: new Date(Date.now() + 365 * 86400000).toISOString(), profileContent: profileOf(chosen) });
        apple.profiles.push(made);
        return send(201, { data: made });
      }
      case 'DELETE /v1/profiles/{id}':
        apple.profiles = apple.profiles.filter((one) => one.id !== id);
        return send(204);
      case 'GET /v1/apps/{id}/buildUploads':
        return send(200, { data: apple.uploads.filter((one) => one.attributes.cfBundleVersion === searchParams.get('filter[cfBundleVersion]') && one.attributes.cfBundleShortVersionString === searchParams.get('filter[cfBundleShortVersionString]')) });
      case 'POST /v1/buildUploads': {
        const made = row('buildUploads', `UPLOAD${apple.uploads.length + 1}`, asked.attributes);
        apple.uploads.push(made);
        return send(201, { data: made });
      }
      case 'POST /v1/buildUploadFiles': {
        const { fileSize } = asked.attributes;
        apple.received = Buffer.alloc(fileSize);
        const half = Math.ceil(fileSize / 2);
        const part = (offset, length) => ({ method: 'PUT', url: `${url}/part/${offset}`, offset, length, requestHeaders: [{ name: 'x-part', value: 'yes' }] });
        return send(201, { data: row('buildUploadFiles', 'FILE1', { uploadOperations: [part(0, half), part(half, fileSize - half)] }) });
      }
      case 'PATCH /v1/buildUploadFiles/{id}':
        return send(200, { data: row(kind, id, {}) });
      case 'GET /v1/buildUploads/{id}': {
        const state = apple.states.length > 1 ? apple.states.shift() : apple.states[0];
        const errors = apple.errors.map((code) => ({ code, description: `${PRIVATE.name} ${PRIVATE.team}` }));
        if (state !== 'COMPLETE') return send(200, { data: row('buildUploads', id, { state: { state, errors, warnings: [] } }) });
        const { cfBundleVersion, cfBundleShortVersionString } = apple.uploads.find((one) => one.id === id).attributes;
        const build = apple.builds.find((one) => one.number === cfBundleVersion) ?? apple.builds[apple.builds.push(newBuild(cfBundleVersion, cfBundleShortVersionString)) - 1];
        return send(200, { data: row('buildUploads', id, { state: { state, errors, warnings: [] } }), included: [row('builds', build.id, { processingState: 'VALID' })] });
      }
      default:
        return (await onTestFlight({ apple, asked, row, send, refuse, path: pathname, method: request.method, fields: searchParams })) ?? refuse(404, 'PATH_ERROR');
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    apple,
    env,
    url,
    issue,
    profileOf,
    ca: at('ca.pem'),
    main,
    close: () => {
      server.close();
      rmSync(folder, { recursive: true, force: true });
    },
  };
}

// A whole run on a Mac against the stand-in: look, send as far as Apple's
// look, `testers` again with nothing left to do, and a second look that finds
// what the first made. Then the app that arrived is opened and its signature
// read. The house above the certificate is trusted by this
// machine for the while, as Apple's is by every Mac. `run` and `tools` are
// app-store-build.mjs's own, which calls this.
export async function rehearse({ app, project, say, run, tools }) {
  const stand = await standIn();
  const folder = mkdtempSync(join(tmpdir(), 'insight-arrived-'));
  const trust = (...args) => tools.run('sudo', ['-n', 'security', ...args]);
  try {
    say('Próba bez kluczy autora: Apple udaje nasz skrypt, a podpisuje prawdziwy Mac.');
    // A Mac asks a person before it trusts anyone new, unless told not to.
    // Should it still refuse, the signing itself shows whether that matters.
    try {
      trust('authorizationdb', 'write', 'com.apple.trust-settings.admin', 'allow');
      trust('add-trusted-cert', '-d', '-r', 'trustRoot', '-p', 'codeSign', '-k', '/Library/Keychains/System.keychain', stand.ca);
    } catch (error) {
      say(`Mac nie zaufał zastępczemu Apple, próbuję dalej. ${error.message}`);
    }
    const options = { say, project, tools, apple: stand.url, authority: stand.url, wait: async () => {} };
    const over = (good) => {
      say(`PRÓBA: ${good ? 'udana, cała droga działa' : 'nieudana, zob. wyżej'}.`);
      return good;
    };
    if (!(await run('look', null, stand.env, options)) || !(await run('send', app, stand.env, options))) return over(false);
    writeFileSync(join(folder, 'Insight.ipa'), stand.apple.received);
    tools.run('ditto', ['-x', '-k', join(folder, 'Insight.ipa'), folder]);
    const arrived = join(folder, 'Payload', 'Insight.app');
    tools.run('codesign', ['--verify', '--strict', '--deep', arrived]);
    const may = tools.run('codesign', ['-d', '--entitlements', '-', '--xml', arrived]).toString();
    const whole = [`${PRIVATE.team}.${IDENTIFIER}`, 'aps-environment', 'production', 'com.apple.developer.applesignin', 'beta-reports-active'].every((word) => may.includes(word));
    say(`to, co doszło: podpis dobry, uprawnienia ${whole ? 'całe' : 'niecałe'}`);
    const made = [stand.apple.certificates.length, stand.apple.profiles.length];
    const asked = stand.apple.sent.length;
    const again = await run('testers', null, stand.env, options);
    const still = stand.apple.sent.length === asked;
    say(`drugi raz to samo: ${still ? 'nic nie trzeba było zmieniać' : 'coś zmieniło się drugi raz'}`);
    await run('look', null, stand.env, options);
    return over(whole && again && still && made.every((count) => count === 1));
  } finally {
    try {
      trust('remove-trusted-cert', '-d', stand.ca);
    } catch {
      // The machine is thrown away after the job.
    }
    rmSync(folder, { recursive: true, force: true });
    stand.close();
  }
}
