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
import { held, looks, mend } from '../tools/app-store-level.mjs';
import { IDENTIFIER } from '../tools/app-store.mjs';

const main = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const ENV = { ASC_KEY_ID: 'MAIN234567', ASC_ISSUER_ID: '57246542-96fe-1a63-e053-0824d0110aaa', ASC_KEY_P8: main.privateKey.export({ type: 'pkcs8', format: 'pem' }) };
const NAME = 'Imię Nazwisko';
const WORLD = { POL: 'PLN', DEU: 'EUR', USA: 'USD', GBR: 'GBP', CZE: 'CZK', CHN: 'CNY', JPN: 'JPY', KOR: 'KRW', VNM: 'VND' };
// Apple's own way with prices: whole and a bit under in the west, as it made
// 0,99 EUR of 6,00 zł and 2,99 of 11,99 on 22.12.2026.
const makes = (price, from, to) => {
  if (from === to) return price;
  const euro = from === 'POL' ? price / 4 : from === 'CZE' ? price / 25 : Number(price);
  if (to === 'CZE') return `${Math.round(euro * 25)}.0`;
  if (to === 'POL') return (euro * 4).toFixed(2);
  return from === 'POL' ? (Math.max(1, Math.round(euro * 0.95)) - 0.01).toFixed(2) : Number(price).toFixed(2);
};
const LISTED = { CZE: Array.from({ length: 400 }, (_, i) => `${i + 1}.0`), other: Array.from({ length: 40 }, (_, i) => (i / 2 + 0.49).toFixed(2)).concat('1.50') };
// Plans to choose from, as they stood in the file on 22.12.2026.
const PLANS = { A: { base: 'POL', fixed: { POL: '6.00' }, halfOf: 'ps_500' }, B: { base: 'DEU', fixed: { DEU: '1.49', POL: '6.00' } }, C: { base: 'USA', fixed: { USA: '1.49', POL: '6.00' } } };
const PICTURE = randomBytes(3001);
// The author's plan for all packs at once has its own test; the others go by
// the game's prices.
const { level: LEVEL } = card.prices;
card.prices = {};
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
  // Apple takes the new words and shows the old ones (22.12.2026).
  shows: (age) => Object.fromEntries(Object.entries(age).map(([name, value]) => [name, { FREQUENT: 'FREQUENT_OR_INTENSE', INFREQUENT: 'INFREQUENT_OR_MILD' }[value] ?? value])),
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
    const point = (sku, price, where) => row(sku === 'app' ? 'appPricePoints' : 'inAppPurchasePricePoints', `${sku}~${price}~${where}`, { customerPrice: price }, { territory: to('territories', where) });
    const near = (sku) => {
      const where = searchParams.get('filter[territory]').split(',');
      assert.ok(where.length <= 5);
      const every = where.flatMap((one) => (one === 'POL' ? apple.prices : (LISTED[one] ?? LISTED.other)).map((price) => point(sku, price, one)));
      // In two pages, the next at Apple's own address.
      if (searchParams.get('cursor')) return { data: every.slice(3) };
      return { data: every.slice(0, 3), links: { next: `https://api.appstoreconnect.apple.com${pathname}?${searchParams}&cursor=2` } };
    };
    const same = () => {
      const [sku, price, from] = id.split('~');
      const where = Object.keys(WORLD).filter((one) => one !== from);
      return { data: where.map((one) => point(sku, makes(price, from, one), one)), included: where.map(territory) };
    };
    const what = `${request.method} ${version} ${kind}${rest ? `/${rest}` : ''}`;
    if (apple.late[what]?.length && apple.late[what].shift()) return { 'GET v1 appInfos/ageRatingDeclaration': { data: row('ageRatingDeclarations', 'AGE1', {}) }, 'GET v2 inAppPurchases/iapPriceSchedule': { data: null }, 'GET v1 appInfos/territoryAgeRatings': { data: [] } }[what] ?? 404;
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
        return { data: row('ageRatingDeclarations', 'AGE1', apple.shows(apple.age)) };
      case 'PATCH v1 ageRatingDeclarations':
        Object.assign(apple.age, data.attributes);
        return { data: row('ageRatingDeclarations', id, apple.age) };
      case 'GET v1 appInfos/territoryAgeRatings': {
        // Not worked out before every question has its answer.
        if (!apple.rated && Object.values(apple.age).includes(null)) return { data: [] };
        const rated = apple.rated ?? (apple.age.gamblingSimulated === 'FREQUENT' ? { every: 'EIGHTEEN_PLUS', KOR: 'NINETEEN_PLUS' } : { every: 'FOUR_PLUS' });
        return { data: Object.keys(WORLD).map((one) => row('territoryAgeRatings', one, { appStoreAgeRating: rated[one] ?? rated.every }, { territory: to('territories', one) })) };
      }
      case 'GET v1 apps/appPricePoints':
        return near('app');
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
      case 'GET v1 inAppPurchasePriceSchedules/manualPrices':
      case 'GET v1 inAppPurchasePriceSchedules/automaticPrices': {
        const { base, rows } = apple.packs.get(id.slice(3)).price;
        const own = rows.find(([where]) => where === base)?.[1];
        const some = rest === 'manualPrices' ? rows : Object.keys(WORLD).filter((one) => !rows.some(([where]) => where === one)).map((one) => [one, makes(own, base, one)]);
        return { data: some.map(([where, price, startDate = null], at) => row('inAppPurchasePrices', `P${at}`, { startDate }, { territory: to('territories', where), inAppPurchasePricePoint: to('inAppPurchasePricePoints', `x~${price}`) })), included: some.map(([, price]) => row('inAppPurchasePricePoints', `x~${price}`, { customerPrice: price })) };
      }
      case 'POST v1 inAppPurchasePriceSchedules': {
        const sku = data.relationships.inAppPurchase.data.id;
        assert.deepEqual(data.relationships.manualPrices.data.map((one) => one.id), included.map((one) => one.id));
        const rows = included.map((one) => {
          const [whose, price, where] = one.relationships.inAppPurchasePricePoint.data.id.split('~');
          assert.equal(whose, sku, 'another pack’s price');
          return [where, price];
        });
        apple.packs.get(sku.slice(3)).price = { base: data.relationships.baseTerritory.data.id, rows };
        return { data: row('inAppPurchasePriceSchedules', sku, {}) };
      }
      case 'GET v2 inAppPurchases/pricePoints':
        return near(id);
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
      `odpowiedzi o wiek: do wpisania ${Object.keys(card.age).length} z ${Object.keys(card.age).length}: ${Object.entries(card.age).map(([name, answer]) => `${name} (puste, ma być ${answer})`).join(', ')}`,
      'wiek według Apple: jeszcze nie policzony',
      ...[
        ['ps_250', '6,09', '0,99', 38],
        ['ps_500', '11,99', '2,99', 75],
        ['ps_1000', '24,99', '5,99', 156],
        ['ps_2500', '60,99', '13,99', 381],
      ].flatMap(([sku, price, there, crowns]) => [`${sku}: nie ma`, `${sku}: cena ${price} zł: jest na liście Apple, nie ustawiona`, `${sku}: cena w innych krajach: ${price} zł (POL), ${there} EUR (DEU), ${there} USD (USA), ${there} GBP (GBR), ${crowns} CZK (CZE)`]),
      'WYNIK: sprawdzone, nic nie zostało zmienione.',
    ]);
    // The list of prices is read page after page, always at the address the
    // token is meant for.
    assert.equal(apple.asked.filter((one) => one === 'GET /v1/apps/APP1/appPricePoints').length, 2 * SKUS.length);
  });

  test('„write” makes the packs, the countries and the answers about age; a second run changes nothing, and „look” says all is ready', async () => {
    const first = await job('write');
    assert.ok(first.good, first.text);
    assert.match(first.text, /ps_2500: założony\nps_2500: nazwa i opis: wpisane po angielsku i po polsku\nps_2500: cena 60,99 zł: ustawiona\nps_2500: kraje: ustawione: 5 z 9[^\n]*\nps_2500: zrzut dla recenzenta: wysłany\nps_2500: gotowy\. Pójdzie do Apple razem z grą\nWYNIK: pakiety, kraje i wiek: gotowe\. Do App Store nic nie poszło\.$/);
    assert.match(first.text, /odpowiedzi o wiek: wpisane (\d+) z \1\nodpowiedzi o wiek: Apple pokazuje „często” i „rzadko” dawnymi słowami[^\n]*\nwiek według Apple: 18\+ \(krajów: 8\), 19\+ \(KOR\)/);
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
    assert.match(look.text, /ps_250: cena 6,09 zł: gotowa\nps_250: cena w innych krajach: 6,09 zł \(POL\), 0,99 EUR/);
    assert.deepEqual(apple.sent, []);
  });

  test('a price Apple does not have is not set: the two nearest are named, and the one chosen is taken', async () => {
    apple.prices = ['0.0', '4.99', '5.99', '6.49', '11.99', '24.99', '60.99'];
    const { good, text } = await job('write');
    assert.equal(good, false);
    assert.match(text, /ps_250: cena: na liście Apple nie ma 6,09 zł\. Najbliższe: 5,99 zł i 6,49 zł\.[^\n]*\nps_250: 5,99 zł to gdzie indziej: 0,99 EUR[^\n]*\nps_250: 6,49 zł to gdzie indziej/);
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

  test('plans for a price: „look” works them out and compares the packs, „write” sets only the one chosen, once', async () => {
    apple.prices = ['0.0', '6.00', '6.49', '11.99', '24.99', '60.99'];
    await job('write');
    apple.sent = [];
    card.propose = { ps_250: PLANS };
    const { text } = await job('look');
    assert.deepEqual(apple.sent, []);
    // Apple's own of 6,00 zł, then half of the bigger pack, by hand wherever
    // Apple's is another, and then one price abroad with the rest from it.
    assert.match(text, /ps_250: 6,00 zł to gdzie indziej: 0,99 EUR \(DEU\)[^\n]*38 CZK \(CZE\)\n/);
    assert.match(text, /ps_250, propozycja A: podstawa 6,00 zł \(POL\), ręcznie w 5 z 5 krajów\. 6,00 zł \(POL\), 1,49 EUR \(DEU\), 1,49 USD \(USA\), 1,49 GBP \(GBR\), 37 CZK \(CZE\)\nps_250, propozycja A: punkt w ps_250 jest ponad 10% tańszy niż w ps_500 w 0 z 5 krajów, ponad 10% droższy w 0 z 5 krajów\. W Polsce 100% ceny punktu z ps_500\.\nps_250, propozycja A, według walut: PLN 6,00; EUR 1,49; USD 1,49; GBP 1,49; CZK 37\n/);
    assert.match(text, /ps_250, propozycja B: podstawa 1,49 EUR \(DEU\), ręcznie w 2 z 5 krajów/);
    assert.match(text, /porównanie: punkt w ps_1000 jest ponad 10% tańszy niż w ps_2500 w 0 z 5 krajów/);
    // Only what Apple's own leaves wrong is set by hand.
    apple.packs.get('ps_500').price.rows.push(['CZE', '76.0']);
    assert.match((await job('look')).text, /propozycja A: podstawa 6,00 zł \(POL\), ręcznie w 4 z 5 krajów[^\n]*38 CZK/);
    apple.packs.get('ps_500').price.rows.pop();
    delete card.propose;

    const plans = PLANS;
    try {
      for (const [plan, base, rows, words] of [
        [plans.A, 'POL', { POL: '6.00', DEU: '1.49', USA: '1.49', GBR: '1.49', CZE: '37.0' }, /cena 6,00 zł \(POL, podstawa\): ustawiona, ręcznie w 5 krajach/],
        [plans.B, 'DEU', { DEU: '1.49', POL: '6.00' }, /cena 1,49 EUR \(DEU, podstawa\): ustawiona, ręcznie w 2 krajach/],
      ]) {
        card.prices.ps_250 = plan;
        apple.packs.get('ps_250').price = null;
        const { good, text: said } = await job('write');
        assert.ok(good, said);
        assert.match(said, words);
        assert.deepEqual([apple.packs.get('ps_250').price.base, Object.fromEntries(apple.packs.get('ps_250').price.rows)], [base, rows]);
        apple.sent = [];
        assert.ok((await job('write')).good);
        assert.deepEqual(apple.sent, []);
      }
      // Another plan stands there: once the pack is being looked at or sold,
      // it is told of and left alone, and before that it gives way to the one
      // named in the file, in words. So does a change that waits for its day.
      card.prices.ps_250 = plans.C;
      for (const state of ['IN_REVIEW', 'APPROVED']) {
        apple.packs.get('ps_250').state = state;
        assert.match((await job('write')).text, /ps_250: cena: u Apple jest inna niż 1,49 USD \(USA, podstawa\)/);
      }
      assert.deepEqual(apple.sent, []);
      apple.packs.get('ps_250').state = null;
      assert.match((await job('look')).text, /ps_250: cena 1,49 USD \(USA, podstawa\): jest na liście Apple, a stoi inna, do zmiany, ręcznie w 2 krajach/);
      assert.deepEqual(apple.sent, []);
      assert.match((await job('write')).text, /ps_250: cena 1,49 USD \(USA, podstawa\): zmieniona, ręcznie w 2 krajach\nps_250: cena: stała tu inna\. Zmieniłem ją, bo pakiet nie jest jeszcze w sprzedaży/);
      assert.equal(apple.packs.get('ps_250').price.base, 'USA');
      apple.packs.get('ps_250').price.rows.push(['USA', '1.99', '2027-02-01']);
      assert.match((await job('write')).text, /ps_250: cena 1,49 USD[^\n]*: zmieniona/);
      assert.deepEqual(apple.packs.get('ps_250').price.rows, [['USA', '1.49'], ['POL', '6.00']]);
      // Half of a pack that has no price yet.
      Object.assign(card.prices, { ps_250: plans.A });
      apple.packs.get('ps_250').price = null;
      apple.packs.get('ps_500').price = null;
      assert.match((await job('write')).text, /ps_250: ps_500 nie ma jeszcze ceny, więc nie ma z czego wziąć połowy\.\nps_500: jest/);
    } finally {
      delete card.prices.ps_250;
    }
  });

  test('the author’s plan: a point costs about the same in every pack everywhere, with the fewest prices by hand', async () => {
    apple.prices = ['0.0', '6.00', '6.49', '11.99', '24.99', '60.99'];
    await job('write');
    apple.sent = [];
    // Looked for by itself, without the prices the file begins from.
    const { from, wish, ...anew } = LEVEL;
    card.prices = { level: anew };
    try {
      // From 1,49 2,99 5,99 and 14,99 USD all but the Czech ps_250 is level:
      // twice 37 CZK is less than 75. „look” shows the whole plan.
      const { text } = await job('look');
      assert.deepEqual(apple.sent, []);
      const plan = text.split('\n').filter((line) => line.startsWith('plan cen'));
      assert.deepEqual(plan, [
        'plan cen: ręcznie 9 we wszystkich pakietach razem (ps_250: 3, ps_500: 2, ps_1000: 2, ps_2500: 2), z podstawą i Polską. Resztę przelicza Apple. Poprawek wymaga 1 z 4 krajów.',
        'plan cen: Punkt w ps_500 wobec ps_250: za granicą od 96% do 100%, w Polsce 100%. Punkt w ps_1000 wobec ps_500: za granicą od 100% do 100%, w Polsce 104%. Punkt w ps_2500 wobec ps_1000: za granicą od 100% do 100%, w Polsce 98%.',
        'plan cen, ps_250: 6,00 zł (POL), 1,49 EUR (DEU), 1,49 USD (USA), 1,49 GBP (GBR), 39 CZK (CZE)',
        'plan cen, ps_250: podstawa USA, ręcznie: USA 1.49, POL 6.00, CZE 39.00',
        'plan cen, ps_500: 11,99 zł (POL), 2,99 EUR (DEU), 2,99 USD (USA), 2,99 GBP (GBR), 75 CZK (CZE)',
        'plan cen, ps_500: podstawa USA, ręcznie: USA 2.99, POL 11.99',
        'plan cen, ps_1000: 24,99 zł (POL), 5,99 EUR (DEU), 5,99 USD (USA), 5,99 GBP (GBR), 150 CZK (CZE)',
        'plan cen, ps_1000: podstawa USA, ręcznie: USA 5.99, POL 24.99',
        'plan cen, ps_2500: 60,99 zł (POL), 14,99 EUR (DEU), 14,99 USD (USA), 14,99 GBP (GBR), 375 CZK (CZE)',
        'plan cen, ps_2500: podstawa USA, ręcznie: USA 14.99, POL 60.99',
      ]);
      assert.match(text, /ps_250: cena 1,49 USD \(USA, podstawa\): jest na liście Apple, nie ustawiona, ręcznie w 3 krajach\n/);
      assert.match(text, /ps_500: cena 2,99 USD \(USA, podstawa\): jest na liście Apple, a stoi inna, do zmiany, ręcznie w 2 krajach\n/);
      // „write” sets just that, and says which prices it changed.
      const written = await job('write');
      assert.ok(written.good, written.text);
      assert.deepEqual(written.text.split('\n').filter((line) => line.startsWith('plan cen')), plan);
      assert.match(written.text, /ps_250: cena 1,49 USD \(USA, podstawa\): ustawiona, ręcznie w 3 krajach\n[^]*ps_500: cena 2,99 USD \(USA, podstawa\): zmieniona, ręcznie w 2 krajach\nps_500: cena: stała tu inna\. Zmieniłem ją, bo pakiet nie jest jeszcze w sprzedaży/);
      assert.deepEqual(SKUS.map((sku) => apple.packs.get(sku).price), [
        { base: 'USA', rows: [['USA', '1.49'], ['POL', '6.00'], ['CZE', '39.0']] },
        { base: 'USA', rows: [['USA', '2.99'], ['POL', '11.99']] },
        { base: 'USA', rows: [['USA', '5.99'], ['POL', '24.99']] },
        { base: 'USA', rows: [['USA', '14.99'], ['POL', '60.99']] },
      ]);
      // Level as it stands, it is not worked out again.
      Object.assign(apple, { sent: [], asked: [] });
      const again = await job('write');
      assert.ok(again.good, again.text);
      assert.deepEqual(apple.sent, []);
      assert.match(again.text, /ceny pakietów: gotowe\. Punkt kosztuje w każdym kraju prawie tyle samo w każdym pakiecie\. Punkt w ps_500[^]*ps_250: cena: gotowa\n/);
      assert.ok(!apple.asked.some((one) => one.includes('pricePoints')));
      // On sale already, a country fallen out is told of and nothing changed.
      apple.packs.get('ps_250').price.rows = [['USA', '1.49'], ['POL', '6.00']];
      apple.packs.get('ps_250').state = 'APPROVED';
      const sold = await job('write');
      assert.equal(sold.good, false);
      assert.match(sold.text, /ps_250: cena: u Apple jest inna niż 1,49 USD \(USA, podstawa\)[^\n]*Nie ruszam jej/);
      assert.deepEqual(apple.sent, []);
      // A pack not made yet, and nothing to begin from.
      apple.packs.delete('ps_1000');
      const missing = await job('write');
      assert.equal(missing.good, false);
      assert.match(missing.text, /ps_1000: założony\n[^]*ps_1000: cena: czeka na plan cen dla wszystkich pakietów/);
      card.prices = { level: { ...anew, bases: ['CZE'] } };
      assert.match((await job('look')).text, /Przerwane: na liście cen Apple nie ma od czego zacząć\.\n/);
    } finally {
      card.prices = {};
    }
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
    assert.match(look.text, /kraje gry: do poprawienia 2 \(DEU, KOR\)[^]*do wpisania 1 z \d+: lootBox \(u Apple false, ma być true\)\n[^]*notatka do poprawienia[^]*ps_500: nazwa i opis: do wpisania po polsku[^]*ps_1000: kraje: inne niż mają być/);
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

  test('an answer about age is told as Apple shows it: a „no” it leaves empty is not written again, another one is named', async () => {
    await job('write');
    apple.sent = [];
    const { shows } = apple;
    apple.shows = (all) => ({ ...shows(all), advertising: null, violenceRealistic: null });
    apple.rated = { every: 'EIGHTEEN_PLUS' };
    const mute = await job('write');
    assert.ok(mute.good, mute.text);
    assert.match(mute.text, /odpowiedzi o wiek: gotowe\n[^]*tych „nie” Apple nie pokazuje, choć wiek policzyło: violenceRealistic, advertising\n/);
    assert.deepEqual(apple.sent, []);
    // A „yes” left empty is no such thing, nor another answer than ours.
    apple.shows = (all) => ({ ...shows(all), lootBox: null, contests: 'NONE', horrorOrFearThemes: NAME });
    const other = await job('write');
    assert.equal(other.good, false);
    assert.match(other.text, /do wpisania 3 z \d+: contests \(u Apple NONE, ma być FREQUENT\), lootBox \(puste, ma być true\), horrorOrFearThemes \(u Apple inne, ma być INFREQUENT\)\n/);
    // While the age is not worked out, an empty one is only not answered yet.
    Object.assign(apple, { shows: (all) => ({ ...all, advertising: null }), rated: { every: 'EIGHTEEN_PLUS', POL: null } });
    apple.late['GET v1 appInfos/territoryAgeRatings'] = Array(9).fill(true);
    assert.match((await job('look')).text, /do wpisania 1 z \d+: advertising \(puste, ma być false\)/);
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

  test('a country is mended with the fewest prices by hand, near Apple’s own, or told to have none that fit', () => {
    const limits = { cheaper: 0.1, dearer: 0.01 };
    const list = Array.from({ length: 4000 }, (_, i) => (i + 1) * 50 - 1);
    // Germany on 22.12.2026: from 0,99 2,99 6,99 and 14,99 EUR. The third is
    // dearer than two of the second, and the first cheaper than its half.
    const germany = mend([99, 299, 699, 1499], list, limits);
    assert.deepEqual([germany.prices, germany.byHand], [[149, 299, 599, 1499], [0, 2]]);
    assert.ok(held(germany.prices, limits) && !held([99, 299, 699, 1499], limits));
    // Nothing to mend, one that Apple does not have there, and no way at all.
    assert.deepEqual(mend([149, 299, 599, 1499], list, limits).byHand, []);
    assert.deepEqual(mend([149, undefined, 599, 1499], list, limits), { ...mend([149, undefined, 599, 1499], list, limits), prices: [149, 299, 599, 1499], byHand: [1] });
    assert.equal(mend([99, 299, 699, 1499], [], limits), null);
    // The edges: a tenth cheaper is let through, a little more is not.
    assert.ok(held([100, 181, 362, 905], limits) && !held([100, 179, 360, 900], limits) && held([100, 202, 404, 1010], limits) && !held([100, 203, 406, 1015], limits));
  });

  test('of the prices by hand that fit, the one that looks like the shop’s others is taken, and one asked for before all', () => {
    const limits = { cheaper: 0.1, dearer: 0.01 };
    const cents = Array.from({ length: 200000 }, (_, i) => i + 1);
    // As others do (0), round (1), odd (2): with pennies, and without.
    assert.deepEqual([99, 1349, 1590, 350, 1595, 130, 160].map((one) => looks(one)), [0, 0, 1, 1, 1, 2, 2]);
    assert.deepEqual([1900, 64900, 129000, 1090000, 2000, 500, 9500, 660000, 1300, 4401].map((one) => looks(one)), [0, 0, 0, 0, 1, 1, 1, 1, 2, 2]);
    // Of the pennies of that country's own.
    assert.deepEqual([looks(990, [1990, 3990]), looks(990, [1999, 300])], [0, 1]);
    // Germany as Apple worked it out from 1,49 2,99 USD, 5,49 GBP and 13,99
    // USD: 1,59 EUR was the nearest that fits, 1,49 looks better and is what
    // the author was told. The others stay as they are.
    const germany = [199, 299, 599, 1499];
    assert.deepEqual(mend(germany, cents, limits), { ...mend(germany, cents, limits), prices: [149, 299, 599, 1499], byHand: [0] });
    assert.deepEqual(mend(germany, cents, limits, [149]).prices, [149, 299, 599, 1499]);
    // Asked for, it is mended even where Apple's own would do, and only that
    // price will do; one that a base has is not moved, however many it takes.
    assert.ok(held([155, 299, 599, 1499], limits) && !held([155, 299, 599, 1499], limits, [149]));
    assert.deepEqual([mend([155, 299, 599, 1499], cents, limits, [149]).prices, mend(germany, [159, 199, 299], limits, [149])], [[149, 299, 599, 1499], null]);
    const locked = mend([149, 299, 699, 1499], cents, limits, [undefined, undefined, 699]);
    assert.deepEqual([locked.prices[2], locked.byHand, held(locked.prices, limits)], [699, [0, 1, 3], true]);
    // Looks never cost one more price by hand.
    assert.deepEqual(mend([149, 290, 599, 1499], cents, limits).byHand, [1]);
  });

  test('the plan begins where the file says, and a price asked for in a currency is set by hand there', async () => {
    apple.prices = ['0.0', '6.00', '6.49', '11.99', '24.99', '60.99'];
    await job('write');
    apple.sent = [];
    // From the author's own file, with a wish the stand-in's countries need.
    card.prices = { level: { ...LEVEL, wish: { ...LEVEL.wish, ps_250: { ...LEVEL.wish.ps_250, CZK: '38.00' } } } };
    try {
      const { text } = await job('look');
      assert.match(text, /plan cen, ps_250: 6,00 zł \(POL\), 1,49 EUR \(DEU\)[^\n]*38 CZK \(CZE\)\nplan cen, ps_250: podstawa USA, ręcznie: USA 1\.49, POL 6\.00, CZE 38\.00\n/);
      assert.match(text, /plan cen, ps_500: podstawa USA, ręcznie: USA 2\.99, POL 11\.99\n[^]*plan cen, ps_1000: podstawa GBR, ręcznie: GBR 5\.49, POL 24\.99[^]*plan cen, ps_2500: podstawa USA, ręcznie: USA 13\.99, POL 60\.99/);
      assert.ok((await job('write')).good);
      // Level as it stands, but for the wish, it is worked out again.
      apple.sent = [];
      assert.match((await job('write')).text, /ceny pakietów: gotowe/);
      assert.deepEqual(apple.sent, []);
      card.prices.level.wish.ps_250.CZK = '39.00';
      assert.match((await job('look')).text, /plan cen, ps_250: podstawa USA, ręcznie: USA 1\.49, POL 6\.00, CZE 39\.00\n/);
      // One that Apple does not have there: named, and the prices stay.
      card.prices.level.wish.ps_250.CZK = '38.50';
      const none = await job('write');
      assert.equal(none.good, false);
      assert.match(none.text, /Przerwane: cen nie da się wyrównać do 10% w: CZE\.\n/);
      assert.deepEqual(apple.sent, []);
    } finally {
      card.prices = {};
    }
  });

  test('the words fit Apple’s fields, the answers are the author’s decisions, and the picture is one Apple takes', () => {
    for (const { name, description } of Object.values(card.packs)) assert.ok(name.replace('{points}', '2500').length <= 30 && description.length <= 45);
    assert.ok(card.note.length <= 4000);
    // D2 B and D5 A.
    assert.deepEqual([card.age.gamblingSimulated, card.age.ageRatingOverrideV2], ['FREQUENT', 'NONE']);
    for (const one of ['CHN', 'KOR', 'VNM']) assert.ok(card.without.includes(one));
    // The author's prices in Poland: the game's own, but for ps_250, whose
    // 6,09 zł Apple does not have.
    assert.deepEqual(LEVEL.wish, { ps_250: { EUR: '1.49' } });
    assert.deepEqual(LEVEL.poland, { ps_250: '6.00', ps_500: '11.99', ps_1000: '24.99', ps_2500: '60.99' });
    for (const { playId, price } of payments.packs) assert.ok(Math.abs(LEVEL.poland[playId] * 100 - price) <= 9.5, playId);
    const file = readFileSync(new URL('../tools/app-store-card.jpg', import.meta.url));
    // A JPEG of 1290 × 2796, the size of the 6.9-inch iPhone.
    const frame = file.indexOf(Buffer.from([0xff, 0xc0]));
    assert.deepEqual([file.readUInt16BE(0), file.readUInt16BE(frame + 5), file.readUInt16BE(frame + 7)], [0xffd8, 2796, 1290]);
  });
});
