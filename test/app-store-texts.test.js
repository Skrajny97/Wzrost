// The words of the game's card in the App Store (tools/app-store-texts.mjs),
// against a stand-in for Apple that puts into its answers what must never
// reach the public log.

import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, before, beforeEach, describe, test } from 'node:test';

import monsters from '../data/monsters.json' with { type: 'json' };
import professions from '../data/professions.json' with { type: 'json' };
import regions from '../data/regions.json' with { type: 'json' };
import words from '../tools/app-store-texts.json' with { type: 'json' };
import { run } from '../tools/app-store-texts.mjs';
import { IDENTIFIER } from '../tools/app-store.mjs';

const ENV = { ASC_KEY_ID: 'MAIN234567', ASC_ISSUER_ID: '57246542-96fe-1a63-e053-0824d0110aaa', ASC_KEY_P8: generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }) };
const NAME = 'Imię Nazwisko';
const description = (locale) => words.version[locale].description.join('\n');
// As Apple makes an app: one language, with its name.
const fresh = () => ({ sent: [], asked: [], refuses: null, late: 0, game: { 'en-US': { name: words.game['en-US'].name } }, version: { 'en-US': {} }, state: 'PREPARE_FOR_SUBMISSION', about: { releaseType: 'AFTER_APPROVAL', copyright: null }, categories: {}, prices: null });

describe('The words of the game’s card', () => {
  let apple;
  let server;
  let url;
  const printed = [];
  const reply = (method, pathname, body) => {
    const [, , kind, id, rest] = pathname.split('/').map(decodeURIComponent);
    const data = body?.data;
    if (method !== 'GET') apple.sent.push({ what: `${method} ${kind}`, data });
    const row = (type, key, attributes, relationships) => ({ type, id: key, attributes: { ...attributes, note: NAME }, ...(relationships && { relationships }) });
    const texts = { appInfoLocalizations: apple.game, appStoreVersionLocalizations: apple.version };
    if (texts[kind]) {
      const { locale = id, ...some } = data.attributes;
      if (method === 'POST') assert.equal(texts[kind][locale], undefined);
      texts[kind][locale] = { ...texts[kind][locale], ...some };
      return { data: row(kind, locale, texts[kind][locale]) };
    }
    if (texts[rest]) return { data: Object.entries(texts[rest]).map(([locale, each]) => row(rest, locale, { locale, ...each })) };
    switch (`${method} ${kind}${rest ? `/${rest}` : ''}`) {
      case 'GET apps':
        return { data: [row('apps', 'APP1', { bundleId: IDENTIFIER })] };
      case 'GET apps/appInfos':
        return { data: [row('appInfos', 'INFO1', { state: 'PREPARE_FOR_SUBMISSION' })] };
      case 'GET appInfos': {
        const shown = apple.late > 0 ? ((apple.late -= 1), {}) : apple.categories;
        return { data: row('appInfos', id, {}, Object.fromEntries(Object.keys(words.categories).map((name) => [name, { data: shown[name] ? { type: 'appCategories', id: shown[name] } : null }]))) };
      }
      case 'PATCH appInfos':
        for (const [name, one] of Object.entries(data.relationships)) apple.categories[name] = one.data.id;
        return { data: row('appInfos', id, {}) };
      case 'GET apps/appStoreVersions':
        return { data: [row('appStoreVersions', 'OLD', { appVersionState: 'READY_FOR_DISTRIBUTION' }), row('appStoreVersions', 'VERSION1', { appVersionState: apple.state, ...apple.about })] };
      case 'PATCH appStoreVersions':
        assert.equal(id, 'VERSION1');
        Object.assign(apple.about, data.attributes);
        return { data: row('appStoreVersions', id, apple.about) };
      case 'GET apps/appPriceSchedule':
        return apple.prices ? { data: row('appPriceSchedules', 'APP1', {}) } : null;
      case 'GET appPriceSchedules/manualPrices':
        return { data: apple.prices.map((price, i) => row('appPrices', `P${i}`, {}, { appPricePoint: { data: { type: 'appPricePoints', id: `POINT${price}` } } })), included: apple.prices.map((price) => row('appPricePoints', `POINT${price}`, { customerPrice: price })) };
      case 'GET apps/appPricePoints':
        return { data: ['0.99', '0.0', '1.99'].map((price) => row('appPricePoints', `POINT${price}`, { customerPrice: price })) };
      case 'POST appPriceSchedules':
        apple.prices = body.included.map((one) => one.relationships.appPricePoint.data.id.slice(5));
        return { data: row('appPriceSchedules', 'APP1', {}) };
      default:
        return null;
    }
  };
  before(async () => {
    server = createServer(async (request, response) => {
      let body = '';
      for await (const part of request) body += part;
      const { pathname } = new URL(request.url, 'http://apple');
      const send = (status, data) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
      apple.asked.push(`${request.method} ${pathname}`);
      if (apple.refuses?.test(`${request.method} ${pathname}`)) return send(409, { errors: [{ code: 'ENTITY_ERROR.ATTRIBUTE.INVALID', title: NAME }] });
      const answer = reply(request.method, pathname, body && JSON.parse(body));
      return answer ? send(200, answer) : send(404, { errors: [{ code: 'NOT_FOUND', title: NAME }] });
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    url = `http://127.0.0.1:${server.address().port}`;
  });
  beforeEach(() => {
    apple = fresh();
  });
  after(() => {
    server.close();
    for (const value of [NAME, 'VERSION1', 'APP1', ...Object.values(ENV).flatMap((one) => one.split('\n').filter((line) => line && !line.startsWith('-----')))]) assert.ok(!printed.join('\n').includes(value), 'something of Apple’s or of the secrets was printed');
  });
  const job = async (task) => {
    const lines = [];
    const good = await run(task, ENV, { say: (line) => lines.push(line), apple: url, wait: async () => {} });
    printed.push(...lines);
    assert.ok(!apple.asked.some((one) => /submission|release/i.test(one)), 'something was sent to the App Store');
    return { good, text: lines.slice(3).join('\n') };
  };

  test('„look” tells what differs by its name; „write” writes it, and a second time nothing', async () => {
    assert.equal(
      (await job('look')).text,
      [
        'nazwa i podtytuł po angielsku: do wpisania: podtytuł, polityka prywatności, wybory prywatności',
        'nazwa i podtytuł po polsku: do wpisania: nazwa, podtytuł, polityka prywatności, wybory prywatności',
        'kategoria: do wpisania: gry, RPG i przygodowe',
        'opis gry po angielsku: do wpisania: tekst promocyjny, słowa kluczowe, adres pomocy, strona gry, opis',
        'opis gry po polsku: do wpisania: tekst promocyjny, słowa kluczowe, adres pomocy, strona gry, opis',
        'wydanie dopiero na słowo autora: do wpisania',
        'prawa autorskie, które wpisuje autor: jeszcze puste (krok 21)',
        'cena gry 0 zł: nie ustawiona',
        'WYNIK: sprawdzone, nic nie zostało zmienione.',
      ].join('\n'),
    );
    assert.deepEqual(apple.sent, []);
    // Apple shows the category only a moment later.
    apple.late = 3;
    const first = await job('write');
    assert.ok(first.good, first.text);
    assert.match(first.text, /kategoria: wpisana[^]*cena gry 0 zł: ustawiona\nWYNIK: teksty, kategoria i cena gry: gotowe\. Do App Store nic nie poszło\.$/);
    assert.deepEqual(apple.game, words.game);
    for (const locale of ['en-US', 'pl']) assert.deepEqual(apple.version[locale], { ...words.version[locale], description: description(locale) });
    assert.deepEqual([apple.categories, apple.about.releaseType, apple.prices], [words.categories, 'MANUAL', ['0.0']]);
    // The author's own field is never written.
    assert.ok(!JSON.stringify(apple.sent).includes('copyright'));
    apple.sent = [];
    apple.about.copyright = NAME;
    // Apple may keep other line ends.
    apple.version.pl.description = apple.version.pl.description.replaceAll('\n', '\r\n');
    const second = await job('write');
    assert.ok(second.good);
    assert.deepEqual(apple.sent, []);
    assert.match((await job('look')).text, /prawa autorskie, które wpisuje autor: są\n[^]*Wszystko gotowe\.$/);
  });

  test('another name of the game is left alone, one word is put right, another price only told of', async () => {
    await job('write');
    Object.assign(apple.game['en-US'], { name: NAME, subtitle: NAME });
    apple.prices = ['4.99'];
    apple.sent = [];
    const { good, text } = await job('write');
    assert.equal(good, false);
    assert.match(text, /po angielsku: nazwa gry jest u Apple inna[^\n]*Nie ruszam jej\.\nnazwa i podtytuł po angielsku: wpisane: podtytuł\n[^]*cena gry 0 zł: u Apple jest inna/);
    assert.deepEqual(
      apple.sent.map(({ what, data }) => [what, data.attributes]),
      [['PATCH appInfoLocalizations', { subtitle: words.game['en-US'].subtitle }]],
    );
  });

  test('a version being looked at is not touched, and a refusal in one part does not hold the others', async () => {
    apple.state = 'IN_REVIEW';
    const looked = await job('write');
    assert.equal(looked.good, false);
    assert.match(looked.text, /kategoria: wpisana[^]*Przerwane: Apple nie ma wersji gry, w której można coś zmienić\.\ncena gry 0 zł: ustawiona\nWYNIK: nie wszystko gotowe/);
    assert.deepEqual(apple.version, { 'en-US': {} });
    Object.assign(apple, fresh(), { refuses: /POST \/v1\/appInfoLocalizations/ });
    const taken = await job('write');
    assert.equal(taken.good, false);
    assert.match(taken.text, /Apple odmówiło: 409 ENTITY_ERROR\.ATTRIBUTE\.INVALID\.\nkategoria: wpisana[^]*opis gry po polsku: wpisane/);
  });

  test('the words fit Apple’s fields and tell the truth about the game', () => {
    const page = (address) => existsSync(new URL(`../src/client/${address.replace('https://insightrpg.com/', '')}.html`, import.meta.url));
    for (const locale of ['en-US', 'pl']) {
      const { name, subtitle, privacyPolicyUrl, privacyChoicesUrl } = words.game[locale];
      const { keywords, promotionalText, supportUrl } = words.version[locale];
      const text = description(locale);
      assert.ok(name.length <= 30 && subtitle.length <= 30 && promotionalText.length <= 170 && Buffer.byteLength(keywords) <= 100 && text.length <= 4000);
      // Apple refuses other shops and phones in it.
      assert.doesNotMatch([name, subtitle, keywords, promotionalText, text].join(' '), /android|google|sklep(u|ie)? play|stripe|blik/i);
      for (const address of [privacyPolicyUrl, privacyChoicesUrl, supportUrl]) assert.ok(page(address), address);
    }
    // "Twenty lands. Each has five regions", "over 350 creatures", "Eight
    // professions": the game may have more than its card says, never less.
    assert.ok(regions.length >= 20 && regions.every((region) => region.areas.length >= 5) && monsters.length > 350 && professions.professions.length >= 8);
  });
});
