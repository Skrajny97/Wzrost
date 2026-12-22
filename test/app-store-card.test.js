// The game's card in the App Store (tools/app-store-card.mjs), against a
// stand-in for Apple that keeps the packs, the countries and the answers
// about age as Apple's documentation has them, and puts into its answers what
// must never reach the public log.

import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, before, beforeEach, describe, test } from 'node:test';

import payments from '../data/payments.json' with { type: 'json' };
import card from '../tools/app-store-card.json' with { type: 'json' };
import { run } from '../tools/app-store-card.mjs';
import { IDENTIFIER } from '../tools/app-store.mjs';

const main = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const ENV = { ASC_KEY_ID: 'MAIN234567', ASC_ISSUER_ID: '57246542-96fe-1a63-e053-0824d0110aaa', ASC_KEY_P8: main.privateKey.export({ type: 'pkcs8', format: 'pem' }) };
const NAME = 'Imię Nazwisko';
const WORLD = { POL: 'PLN', DEU: 'EUR', USA: 'USD', GBR: 'GBP', CZE: 'CZK', CHN: 'CNY', JPN: 'JPY', KOR: 'KRW', VNM: 'VND' };
const PICTURE = randomBytes(3001);
const SKUS = payments.packs.map((pack) => pack.playId);

const fresh = () => ({
  app: true,
  asked: [],
  sent: [],
  special: null,
  // Apple's list of prices in złote, and what a złoty is worth elsewhere.
  prices: ['0.0', '4.99', '6.09', '11.99', '24.99', '49.99', '60.99', '69.99'],
  countries: null,
  itself: false,
  age: Object.fromEntries(Object.keys(card.age).map((name) => [name, null])),
  rated: null,
  packs: new Map(),
  pictures: 'COMPLETE',
  // How many times Apple does not show yet what was written.
  late: {},
});

describe('The game’s card in the App Store', () => {
  let apple;
  let server;
  let url;
  const printed = [];

  const received = new Map();
  const reply = (request, body) => {
    const { pathname, searchParams } = new URL(request.url, 'http://apple');
    const [, version, kind, id, rest] = pathname.split('/').map(decodeURIComponent);
    const data = body && JSON.parse(body).data;
    const included = body && JSON.parse(body).included;
    if (request.method !== 'GET') apple.sent.push({ what: `${request.method} ${kind}`, data, included });
    const row = (type, key, attributes, relationships) => ({ type, id: key, attributes: { ...attributes, note: NAME }, ...(relationships && { relationships }) });
    const to = (type, key) => ({ data: { type, id: key } });
    const territory = (one) => row('territories', one, { currency: WORLD[one] });
    const pack = [...apple.packs.values()].find((one) => one.id === id);
    const point = (one, sku, price, where = 'POL') => row(sku === 'app' ? 'appPricePoints' : 'inAppPurchasePricePoints', `${sku}~${price}~${where}`, { customerPrice: where === 'POL' ? price : (price / 4).toFixed(2) }, { territory: to('territories', where) });
    const near = (type, sku) => {
      const all = apple.prices.map((price) => point(type, sku, price));
      assert.equal(searchParams.get('filter[territory]'), 'POL');
      // In two pages, the next at Apple's own address.
      if (searchParams.get('cursor')) return { data: all.slice(3) };
      return { data: all.slice(0, 3), links: { next: `https://api.appstoreconnect.apple.com${pathname}?${searchParams}&cursor=2` } };
    };
    const same = () => {
      const [sku, price] = id.split('~');
      const where = searchParams.get('filter[territory]').split(',').filter((one) => WORLD[one]);
      return { data: where.map((one) => point(null, sku, price, one)), included: where.map(territory) };
    };
    const what = `${request.method} ${version} ${kind}${rest ? `/${rest}` : ''}`;
    if (apple.late[what]?.length && apple.late[what].shift()) return { 'GET v1 appInfos/ageRatingDeclaration': { data: row('ageRatingDeclarations', 'AGE1', {}) }, 'GET v2 inAppPurchases/iapPriceSchedule': { data: null } }[what] ?? 404;
    switch (what) {
      case 'GET v1 apps':
        return { data: apple.app ? [row('apps', 'APP1', { bundleId: IDENTIFIER })] : [] };
      case 'GET v1 territories':
        return { data: Object.keys(WORLD).map(territory) };
      case 'GET v1 apps/appAvailabilityV2':
        return apple.countries ? { data: row('appAvailabilities', 'PLACES1', { availableInNewTerritories: apple.itself }) } : 404;
      case 'POST v2 appAvailabilities':
        apple.itself = data.attributes.availableInNewTerritories;
        apple.countries = Object.fromEntries(included.map((one) => [one.relationships.territory.data.id, one.attributes.available]));
        assert.deepEqual(data.relationships.territoryAvailabilities.data.map((one) => one.id), included.map((one) => one.id));
        return { data: row('appAvailabilities', 'PLACES1', {}) };
      case 'GET v2 appAvailabilities/territoryAvailabilities':
        return { data: Object.entries(apple.countries).map(([one, available]) => row('territoryAvailabilities', `AT-${one}`, { available }, { territory: to('territories', one) })) };
      case 'PATCH v1 territoryAvailabilities':
        apple.countries[id.slice(3)] = data.attributes.available;
        return { data: row('territoryAvailabilities', id, data.attributes) };
      case 'GET v1 apps/appInfos':
        return { data: [row('appInfos', 'OLD', { state: 'READY_FOR_DISTRIBUTION' }), row('appInfos', 'INFO1', { state: 'PREPARE_FOR_SUBMISSION' })] };
      case 'GET v1 appInfos/ageRatingDeclaration':
        assert.equal(id, 'INFO1');
        return { data: row('ageRatingDeclarations', 'AGE1', apple.age) };
      case 'PATCH v1 ageRatingDeclarations':
        Object.assign(apple.age, data.attributes);
        return { data: row('ageRatingDeclarations', id, apple.age) };
      case 'GET v1 appInfos/territoryAgeRatings': {
        const rated = apple.rated ?? (apple.age.gamblingSimulated === 'FREQUENT' ? { every: 'EIGHTEEN_PLUS', KOR: 'NINETEEN_PLUS' } : { every: 'FOUR_PLUS' });
        return { data: Object.keys(WORLD).map((one) => row('territoryAgeRatings', one, { appStoreAgeRating: rated[one] ?? rated.every }, { territory: to('territories', one) })) };
      }
      case 'GET v1 apps/appPricePoints':
        return near(null, 'app');
      case 'GET v3 appPricePoints/equalizations':
      case 'GET v1 inAppPurchasePricePoints/equalizations':
        return same();
      case 'GET v1 apps/inAppPurchasesV2':
        return { data: [...apple.packs.values()].map((one) => row('inAppPurchases', one.id, one.about)) };
      case 'POST v2 inAppPurchases': {
        const one = { id: `ID-${data.attributes.productId}`, about: data.attributes, versions: [], price: null, places: null, itself: false, picture: null };
        apple.packs.set(data.attributes.productId, one);
        return { data: row('inAppPurchases', one.id, one.about) };
      }
      case 'PATCH v2 inAppPurchases':
        Object.assign(pack.about, data.attributes);
        return { data: row('inAppPurchases', id, pack.about) };
      case 'GET v2 inAppPurchases': {
        const whole = pack.price && pack.places && pack.picture?.state === 'COMPLETE' && pack.versions.at(-1)?.words.size === 2;
        return { data: row('inAppPurchases', id, { state: pack.state ?? (whole ? 'READY_TO_SUBMIT' : 'MISSING_METADATA') }) };
      }
      case 'GET v2 inAppPurchases/versions':
        return { data: pack.versions.map((one, at) => row('inAppPurchaseVersions', `${id}/${at}`, { version: at + 1, state: one.state })) };
      case 'POST v1 inAppPurchaseVersions': {
        const one = apple.packs.get(data.relationships.inAppPurchase.data.id.slice(3));
        // With what the one before had.
        one.versions.push({ state: 'PREPARE_FOR_SUBMISSION', words: new Map(one.versions.at(-1)?.words) });
        return { data: row('inAppPurchaseVersions', `${one.id}/${one.versions.length - 1}`, { version: one.versions.length, state: 'PREPARE_FOR_SUBMISSION' }) };
      }
      case 'GET v1 inAppPurchaseVersions/localizations': {
        const [key, at] = id.split('/');
        return { data: [...apple.packs.get(key.slice(3)).versions[at].words].map(([locale, words]) => row('inAppPurchaseLocalizations', `${id}/${locale}`, { locale, ...words })) };
      }
      case 'POST v2 inAppPurchaseLocalizations':
      case 'PATCH v2 inAppPurchaseLocalizations': {
        const [key, at, locale = data.attributes.locale] = (id ?? data.relationships.version.data.id).split('/');
        const { words, state } = apple.packs.get(key.slice(3)).versions[at];
        assert.equal(state, 'PREPARE_FOR_SUBMISSION');
        const { name, description } = data.attributes;
        words.set(locale, { name, description });
        return { data: row('inAppPurchaseLocalizations', `${key}/${at}/${locale}`, data.attributes) };
      }
      case 'GET v2 inAppPurchases/iapPriceSchedule':
        return { data: pack.price ? row('inAppPurchasePriceSchedules', id, {}, { baseTerritory: to('territories', pack.price.base) }) : null };
      case 'GET v1 inAppPurchasePriceSchedules/manualPrices': {
        const { price } = apple.packs.get(id.slice(3));
        return { data: price.rows.map(([where, price], at) => row('inAppPurchasePrices', `P${at}`, {}, { territory: to('territories', where), inAppPurchasePricePoint: to('inAppPurchasePricePoints', `x~${price}`) })), included: price.rows.map(([, price]) => row('inAppPurchasePricePoints', `x~${price}`, { customerPrice: price })) };
      }
      case 'POST v1 inAppPurchasePriceSchedules': {
        const [one] = included;
        const [sku, price] = one.relationships.inAppPurchasePricePoint.data.id.split('~');
        assert.equal(sku, one.relationships.inAppPurchaseV2.data.id, 'another pack’s price');
        apple.packs.get(sku.slice(3)).price = { base: data.relationships.baseTerritory.data.id, rows: [['POL', price]] };
        return { data: row('inAppPurchasePriceSchedules', sku, {}) };
      }
      case 'GET v2 inAppPurchases/pricePoints':
        return near(null, id);
      case 'GET v2 inAppPurchases/inAppPurchaseAvailability':
        return pack.places ? { data: row('inAppPurchaseAvailabilities', id, { availableInNewTerritories: pack.itself }) } : 404;
      case 'GET v1 inAppPurchaseAvailabilities/availableTerritories':
        return { data: apple.packs.get(id.slice(3)).places.map(territory) };
      case 'POST v1 inAppPurchaseAvailabilities': {
        const one = apple.packs.get(data.relationships.inAppPurchase.data.id.slice(3));
        one.places = data.relationships.availableTerritories.data.map((each) => each.id);
        one.itself = data.attributes.availableInNewTerritories;
        return { data: row('inAppPurchaseAvailabilities', one.id, {}) };
      }
      case 'GET v2 inAppPurchases/appStoreReviewScreenshot':
        return pack.picture ? { data: row('inAppPurchaseAppStoreReviewScreenshots', `SHOT-${pack.about.productId}`, { fileSize: pack.picture.size, sourceFileChecksum: pack.picture.sum, assetDeliveryState: { state: pack.picture.state } }) } : { data: null };
      case 'DELETE v1 inAppPurchaseAppStoreReviewScreenshots':
        apple.packs.get(id.slice(5)).picture = null;
        return 204;
      case 'POST v1 inAppPurchaseAppStoreReviewScreenshots': {
        const one = apple.packs.get(data.relationships.inAppPurchaseV2.data.id.slice(3));
        assert.equal(one.picture, null, 'one picture at a time');
        one.picture = { size: data.attributes.fileSize, sum: null, state: 'AWAITING_UPLOAD' };
        received.set(one.about.productId, Buffer.alloc(one.picture.size));
        const part = (offset, length) => ({ method: 'PUT', url: `${url}/part/${one.about.productId}/${offset}`, offset, length, requestHeaders: [{ name: 'x-part', value: 'yes' }] });
        return { data: row('inAppPurchaseAppStoreReviewScreenshots', `SHOT-${one.about.productId}`, { uploadOperations: [part(0, 2000), part(2000, one.picture.size - 2000)] }) };
      }
      case 'PATCH v1 inAppPurchaseAppStoreReviewScreenshots':
        Object.assign(apple.packs.get(id.slice(5)).picture, { sum: data.attributes.sourceFileChecksum, state: apple.pictures });
        return { data: row('inAppPurchaseAppStoreReviewScreenshots', id, {}) };
      default:
        return 404;
    }
  };

  before(async () => {
    server = createServer(async (request, response) => {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = Buffer.concat(chunks);
      const send = (status, data) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(data && JSON.stringify(data));
      const refuse = (status, code) => send(status, { errors: [{ code, title: NAME }] });
      if (request.url.startsWith('/part/')) {
        const [, , sku, offset] = request.url.split('/');
        assert.ok(!request.headers.authorization);
        body.copy(received.get(sku), Number(offset));
        return send(200);
      }
      const [head, claims, proof] = (request.headers.authorization ?? '').replace('Bearer ', '').split('.');
      if (!verify('sha256', Buffer.from(`${head}.${claims}`), { key: main.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(proof, 'base64url'))) return refuse(401, 'NOT_AUTHORIZED');
      const what = `${request.method} ${request.url.split('?')[0]}`;
      apple.asked.push(what);
      if (apple.special?.(what, refuse)) return undefined;
      const answer = reply(request, body.length ? body.toString() : null);
      return answer === 404 ? refuse(404, 'NOT_FOUND') : answer === 204 ? send(204) : send(200, answer);
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    url = `http://127.0.0.1:${server.address().port}`;
  });
  beforeEach(() => {
    apple = fresh();
  });
  after(() => {
    server.close();
    const all = printed.join('\n');
    for (const value of [NAME, 'APP1', 'INFO1', 'ID-', ...Object.values(ENV).flatMap((one) => one.split('\n').filter((line) => line && !line.startsWith('-----')))]) assert.ok(!all.includes(value), 'something of Apple’s or of the secrets was printed');
  });
  const job = async (task, { env = {}, file = PICTURE } = {}) => {
    const lines = [];
    const good = await run(task, { ...ENV, ...env }, { say: (words) => lines.push(words), apple: url, wait: async () => {}, file });
    printed.push(...lines);
    assert.ok(!apple.asked.some((one) => /submission|appStoreVersion|release/i.test(one)), 'something was sent to the App Store');
    return { good, lines, text: lines.join('\n') };
  };
  const WHERE = '5 z 9, bez: CHN, JPN, KOR, VNM';

  test('„look” tells all of it and changes nothing: what is missing, the prices and what they come to elsewhere', async () => {
    const { good, lines } = await job('look');
    assert.ok(good);
    assert.deepEqual(apple.sent, []);
    assert.deepEqual(lines.slice(3), [
      `kraje gry: nie ustawione. Mają być: ${WHERE}`,
      `odpowiedzi o wiek: do wpisania ${Object.keys(card.age).length} z ${Object.keys(card.age).length}`,
      'wiek według Apple: 4+ (krajów: 9)',
      ...[
        ['ps_250', '6,09', 1.52],
        ['ps_500', '11,99', 3.0],
        ['ps_1000', '24,99', 6.25],
        ['ps_2500', '60,99', 15.25],
      ].flatMap(([sku, price, there]) => {
        const as = there.toFixed(2).replace('.', ',');
        return [`${sku}: nie ma`, `${sku}: cena ${price} zł: jest na liście Apple, nie ustawiona`, `${sku}: ${price} zł to gdzie indziej: ${as} EUR (DEU), ${as} USD (USA), ${as} GBP (GBR), ${as} CZK (CZE)`];
      }),
      'WYNIK: sprawdzone, nic nie zostało zmienione.',
    ]);
    // The list of prices is asked for once, page after page, always at the
    // address the token is meant for.
    assert.equal(apple.asked.filter((one) => one === 'GET /v1/apps/APP1/appPricePoints').length, 2);
  });

  test('„write” makes the packs, the countries and the answers about age; a second run changes nothing, and „look” says all is ready', async () => {
    const first = await job('write');
    assert.ok(first.good, first.text);
    assert.match(first.text, /ps_2500: założony\nps_2500: nazwa i opis: wpisane po angielsku i po polsku\nps_2500: cena 60,99 zł: ustawiona\nps_2500: kraje: ustawione: 5 z 9[^\n]*\nps_2500: zrzut dla recenzenta: wysłany\nps_2500: gotowy\. Pójdzie do Apple razem z grą\nWYNIK: pakiety, kraje i wiek gotowe\. Do App Store nic nie poszło\.$/);
    assert.match(first.text, /odpowiedzi o wiek: wpisane (\d+) z \1\nwiek według Apple: 18\+ \(krajów: 8\), 19\+ \(KOR\)/);
    assert.deepEqual([...apple.packs.keys()], SKUS);
    for (const { points, price, playId } of payments.packs) {
      const pack = apple.packs.get(playId);
      assert.deepEqual(pack.about, { productId: playId, name: playId, inAppPurchaseType: 'CONSUMABLE', reviewNote: card.note });
      assert.deepEqual(pack.versions.map((one) => Object.fromEntries(one.words)), [{ 'en-US': { name: `${points} System Points`, description: 'Points to spend in the System Shop.' }, pl: { name: `${points} Punktów Systemu`, description: 'Punkty do wydania w Sklepie Systemu.' } }]);
      assert.deepEqual(pack.price, { base: 'POL', rows: [['POL', (price / 100).toFixed(2)]] });
      assert.deepEqual([pack.places, pack.itself], [['POL', 'DEU', 'USA', 'GBR', 'CZE'], false]);
      assert.deepEqual([pack.picture.sum, received.get(playId).equals(PICTURE)], [createHash('md5').update(PICTURE).digest('hex'), true]);
    }
    assert.deepEqual([apple.countries.POL, apple.countries.KOR, apple.countries.JPN, apple.itself], [true, false, false, false]);
    assert.deepEqual(apple.age, card.age);

    apple.sent = [];
    const second = await job('write');
    assert.ok(second.good, second.text);
    assert.deepEqual(apple.sent, []);
    const look = await job('look');
    assert.match(look.text, /WYNIK: sprawdzone, nic nie zostało zmienione\. Wszystko gotowe\.$/);
    assert.match(look.text, /ps_250: cena 6,09 zł: gotowa\nps_250: 6,09 zł to gdzie indziej: 1,52 EUR/);
    assert.deepEqual(apple.sent, []);
  });

  test('a price Apple does not have is not set: the two nearest are named, and the one chosen is taken', async () => {
    apple.prices = ['0.0', '4.99', '5.99', '6.49', '11.99', '24.99', '60.99'];
    const { good, text } = await job('write');
    assert.equal(good, false);
    assert.match(text, /ps_250: cena: na liście Apple nie ma 6,09 zł\. Najbliższe: 5,99 zł i 6,49 zł\.[^\n]*\nps_250: 5,99 zł to gdzie indziej: 1,50 EUR[^\n]*\nps_250: 6,49 zł to gdzie indziej/);
    assert.equal(apple.packs.get('ps_250').price, null);
    assert.match(text, /ps_250: Apple mówi, że jeszcze czegoś brakuje\nps_500: założony/);
    card.prices.ps_250 = '5.99';
    try {
      assert.ok((await job('write')).good);
      assert.deepEqual(apple.packs.get('ps_250').price.rows, [['POL', '5.99']]);
    } finally {
      delete card.prices.ps_250;
    }
    // Now another than the game's stands there: told of, and left alone.
    apple.sent = [];
    const other = await job('write');
    assert.equal(other.good, false);
    assert.match(other.text, /ps_250: cena: u Apple jest inna niż 6,09 zł albo jest ich kilka\. Nie ruszam jej/);
    assert.deepEqual(apple.sent, []);
    apple.packs.get('ps_500').price = { base: 'USA', rows: [['POL', '11.99']] };
    apple.packs.get('ps_1000').price.rows.push(['DEU', '1.99']);
    assert.match((await job('look')).text, /ps_500: cena: u Apple jest inna[^]*ps_1000: cena: u Apple jest inna/);
    apple.prices = ['0.0'];
    apple.packs.get('ps_2500').price = null;
    assert.match((await job('write')).text, /ps_2500: cena: Apple nie pokazuje swojej listy cen/);
  });

  test('what differs is put right and nothing else is touched', async () => {
    await job('write');
    apple.sent = [];
    apple.countries.KOR = true;
    apple.countries.DEU = false;
    apple.age.lootBox = false;
    apple.packs.get('ps_250').about.reviewNote = NAME;
    apple.packs.get('ps_500').versions[0].words.get('pl').name = NAME;
    apple.packs.get('ps_1000').places = ['POL', 'DEU', 'USA', 'GBR', 'KOR'];
    const look = await job('look');
    assert.match(look.text, /kraje gry: do poprawienia 2 \(DEU, KOR\)[^]*do wpisania 1 z \d+: lootBox\n[^]*notatka do poprawienia[^]*ps_500: nazwa i opis: do wpisania po polsku[^]*ps_1000: kraje: inne niż mają być/);
    assert.deepEqual(apple.sent, []);
    const { good, text } = await job('write');
    assert.ok(good, text);
    assert.deepEqual(
      apple.sent.map(({ what, data }) => [what, data.attributes]),
      [
        ['PATCH territoryAvailabilities', { available: true }],
        ['PATCH territoryAvailabilities', { available: false }],
        ['PATCH ageRatingDeclarations', { lootBox: true }],
        ['PATCH inAppPurchases', { name: 'ps_250', reviewNote: card.note }],
        ['PATCH inAppPurchaseLocalizations', { name: '500 Punktów Systemu', description: 'Punkty do wydania w Sklepie Systemu.' }],
        ['POST inAppPurchaseAvailabilities', { availableInNewTerritories: false }],
      ],
    );
    // New countries by themselves: told of, as there is no switch for it.
    apple.itself = true;
    const itself = await job('write');
    assert.equal(itself.good, false);
    assert.match(itself.text, /nowe kraje: Apple doda je samo/);
  });

  test('what Apple shows only a moment later is not taken for missing, nor written twice', async () => {
    const [no, yes] = [true, false];
    apple.late = { 'GET v1 apps/appAvailabilityV2': [no, no, no, yes], 'GET v1 appInfos/ageRatingDeclaration': [no, no, no, yes], 'GET v2 inAppPurchases/iapPriceSchedule': [no, no, no, yes] };
    const { good, text } = await job('write');
    assert.ok(good, text);
    for (const what of ['POST appAvailabilities', 'PATCH ageRatingDeclarations']) assert.equal(apple.sent.filter((one) => one.what === what).length, 1);
    assert.equal(apple.sent.filter((one) => one.what === 'POST inAppPurchasePriceSchedules').length, SKUS.length);
    assert.ok(!apple.sent.some((one) => one.what === 'PATCH territoryAvailabilities'));
  });

  test('names Apple is looking at are left alone; after that a new version is begun with them', async () => {
    await job('write');
    const { versions } = apple.packs.get('ps_250');
    versions[0].words.get('pl').description = NAME;
    versions[0].state = 'IN_REVIEW';
    apple.sent = [];
    assert.match((await job('write')).text, /ps_250: nazwa i opis: inne niż nasze, ale Apple właśnie je sprawdza\. Nie ruszam\./);
    assert.deepEqual(apple.sent, []);
    versions[0].state = 'APPROVED';
    assert.ok((await job('write')).good);
    assert.deepEqual(apple.sent.map((one) => one.what), ['POST inAppPurchaseVersions', 'PATCH inAppPurchaseLocalizations']);
    assert.deepEqual([versions.length, versions[1].words.get('pl').description], [2, 'Punkty do wydania w Sklepie Systemu.']);
  });

  test('another picture takes the place of the old one, a half-sent one is sent anew, and one refused is told', async () => {
    await job('write');
    const other = randomBytes(2500);
    apple.sent = [];
    assert.match((await job('look', { file: other })).text, /zrzut dla recenzenta: do wymiany/);
    assert.ok((await job('write', { file: other })).good);
    assert.equal(apple.sent.length, SKUS.length * 3);
    assert.ok(received.get('ps_250').equals(other));
    // Without a sum its size tells.
    apple.packs.get('ps_250').picture.sum = null;
    apple.packs.get('ps_500').picture.state = 'AWAITING_UPLOAD';
    apple.sent = [];
    apple.pictures = 'FAILED';
    const { good, text } = await job('write', { file: other });
    assert.equal(good, false);
    assert.match(text, /ps_250: zrzut dla recenzenta: gotowy[^]*ps_500: zrzut dla recenzenta: Apple go nie przyjęło/);
    assert.deepEqual(apple.sent.map((one) => one.what), ['DELETE inAppPurchaseAppStoreReviewScreenshots', 'POST inAppPurchaseAppStoreReviewScreenshots', 'PATCH inAppPurchaseAppStoreReviewScreenshots']);
  });

  test('it is ready only when all of it is: the age Apple gives, the pack’s own state, no country too many', async () => {
    await job('write');
    const only = async (words) => {
      const { good, text } = await job('write');
      assert.equal(good, false);
      assert.match(text, words);
    };
    apple.rated = { every: 'SIXTEEN_PLUS' };
    await only(/wiek według Apple: 16\+ \(krajów: 9\)/);
    apple.rated = null;
    apple.packs.get('ps_250').state = 'REJECTED';
    await only(/ps_250: odrzucony przez Apple/);
    apple.packs.get('ps_250').state = null;
    // One country more than the game has, then new ones by themselves.
    for (const change of [(pack) => pack.places.push('KOR'), (pack) => (pack.itself = true)]) {
      change(apple.packs.get('ps_250'));
      const { good, text } = await job('write');
      assert.ok(good, text);
      assert.match(text, /ps_250: kraje: poprawione/);
      assert.deepEqual([apple.packs.get('ps_250').places.length, apple.packs.get('ps_250').itself], [5, false]);
    }
  });

  test('what Apple refuses in one part does not hold the others, and nothing of its own is printed', async () => {
    apple.special = (what, refuse) => what === 'POST /v2/inAppPurchases' && (refuse(403, 'FORBIDDEN.REQUIRED_AGREEMENTS_MISSING_OR_EXPIRED'), true);
    const waiting = await job('write');
    assert.equal(waiting.good, false);
    assert.match(waiting.text, /kraje gry: ustawione[^]*wiek według Apple: 18\+[^]*ps_250: Apple odmówiło: 403 [A-Z_.]+\. Czeka umowa do przyjęcia[^]*ps_2500: Apple odmówiło: 403[^]*WYNIK: nie wszystko gotowe/);
    apple.special = (what, refuse) => what.startsWith('PATCH /v1/ageRating') && (refuse(409, NAME), true);
    apple.age.gambling = true;
    assert.match((await job('write')).text, /kraje gry: gotowe[^]*Apple odmówiło: 409\.\n[^]*ps_2500: gotowy/);
    // Another age than ours, a state we do not know, a pack of another kind.
    apple.special = null;
    apple.rated = { every: 'SIXTEEN_PLUS', BRA: NAME, USA: NAME };
    apple.packs.get('ps_250').state = NAME;
    apple.packs.get('ps_500').about.inAppPurchaseType = 'NON_CONSUMABLE';
    const odd = await job('write');
    assert.equal(odd.good, false);
    assert.match(odd.text, /16\+ \(krajów: 8\), inny \(USA\)[^]*ps_250: Apple podaje stan, którego nie znam\nps_500: jest, ale innego rodzaju/);
    apple.app = false;
    assert.match((await job('look')).text, /nie ma czego przygotować bez aplikacji/);
    assert.match((await job('look', { env: { ASC_KEY_ID: '' } })).text, /ASC_KEY_ID: brak[^]*Apple o nic nie pytano/);
    assert.equal((await job('delete')).good, false);
  });

  test('the words fit Apple’s fields, the answers are the author’s decisions, and the picture is one Apple takes', () => {
    for (const { name, description } of Object.values(card.packs)) assert.ok(name.replace('{points}', '2500').length <= 30 && description.length <= 45);
    assert.ok(card.note.length <= 4000);
    // D2 B and D5 A.
    assert.deepEqual([card.age.gamblingSimulated, card.age.ageRatingOverrideV2], ['FREQUENT', 'NONE']);
    for (const one of ['CHN', 'KOR', 'VNM']) assert.ok(card.without.includes(one));
    // A price chosen in place of one Apple does not have stays near it.
    for (const [sku, chosen] of Object.entries(card.prices)) assert.ok(/^\d+\.\d\d$/.test(chosen) && Math.abs(chosen * 100 - payments.packs.find((pack) => pack.playId === sku).price) <= payments.packs.find((pack) => pack.playId === sku).price / 10, sku);
    const file = readFileSync(new URL('../tools/app-store-card.jpg', import.meta.url));
    // A JPEG of 1290 × 2796, the size of the 6.9-inch iPhone.
    const frame = file.indexOf(Buffer.from([0xff, 0xc0]));
    assert.deepEqual([file.readUInt16BE(0), file.readUInt16BE(frame + 5), file.readUInt16BE(frame + 7)], [0xffd8, 2796, 1290]);
  });
});
