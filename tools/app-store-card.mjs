// The game's card in the App Store, by the App Store Connect key: the packs
// of Punkty Systemu, the countries and the answers about age, as
// app-store-card.json has them. Run by .github/workflows/app-store.yml.
//
//   node tools/app-store-card.mjs look    what stands at Apple, what is
//                                         missing, and what the prices come to
//                                         elsewhere; changes nothing
//   node tools/app-store-card.mjs write   writes what differs
//
// Nothing goes to the App Store by it: a pack is only made ready, and the
// author sends it himself, together with the game. Each step looks first, so
// a second run changes nothing twice. Two things it only tells of: a price
// Apple does not have on its list, and one that stands there already and is
// another.
//
// The log is public: only our own words, and of Apple's the prices, the
// letters of countries and currencies, each only in the shape it should have.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import payments from '../data/payments.json' with { type: 'json' };
import card from './app-store-card.json' with { type: 'json' };
import { Refused, Stopped, asker, at, fields, holds, number, patch, readSecrets, sayIfCut, saying, sendPart, theApp, token } from './app-store.mjs';

const APPLE = 'https://api.appstoreconnect.apple.com';
// The page of the purchase in the game, for Apple's reviewer alone.
const PICTURE = new URL('./app-store-card.jpg', import.meta.url);
// Where the log shows what a price comes to.
const SHOWN = ['DEU', 'USA', 'GBR', 'CZE', 'SWE', 'NOR', 'CHE', 'UKR', 'CAN', 'AUS', 'BRA', 'TUR'];
const LANGUAGES = { 'en-US': 'po angielsku', pl: 'po polsku' };

const STATES = {
  MISSING_METADATA: 'Apple mówi, że jeszcze czegoś brakuje',
  WAITING_FOR_UPLOAD: 'Apple czeka na plik',
  PROCESSING_CONTENT: 'Apple go przetwarza',
  READY_TO_SUBMIT: 'gotowy. Pójdzie do Apple razem z grą',
  WAITING_FOR_REVIEW: 'czeka na sprawdzenie przez Apple',
  IN_REVIEW: 'Apple go sprawdza',
  PENDING_BINARY_APPROVAL: 'przyjęty, czeka na grę',
  APPROVED: 'przyjęty przez Apple',
  DEVELOPER_ACTION_NEEDED: 'Apple czeka na poprawkę',
  REJECTED: 'odrzucony przez Apple. Powód jest w App Store Connect',
  DEVELOPER_REMOVED_FROM_SALE: 'wycofany ze sprzedaży',
  REMOVED_FROM_SALE: 'wycofany ze sprzedaży przez Apple',
};
const READY = ['READY_TO_SUBMIT', 'WAITING_FOR_REVIEW', 'IN_REVIEW', 'PENDING_BINARY_APPROVAL', 'APPROVED'];
const AGES = { FOUR_PLUS: '4+', NINE_PLUS: '9+', TWELVE_PLUS: '12+', THIRTEEN_PLUS: '13+', FOURTEEN_PLUS: '14+', FIFTEEN_PLUS: '15+', SIXTEEN_PLUS: '16+', SEVENTEEN_PLUS: '17+', EIGHTEEN_PLUS: '18+', NINETEEN_PLUS: '19+', TWENTY_PLUS: '20+', TWENTY_ONE_PLUS: '21+', UNRATED: 'bez oceny' };

const letters = (id) => number(id, /^[A-Z]{3}$/);
const cents = (price) => Math.round(Number(price) * 100);
const money = (price) => String(number(price, /^\d{1,7}(\.\d{1,3})?$/)).replace('.', ',');
const zloty = (amount) => `${(amount / 100).toFixed(2).replace('.', ',')} zł`;
const known = (words, value, other) => (Object.hasOwn(words, String(value)) ? words[value] : other);
const link = (type, id) => ({ data: { type, id } });

// One that may not be there yet: null, whether Apple says 404 or gives an
// answer with nothing in it.
const maybe = (asking) =>
  asking.catch((error) => {
    if (error instanceof Refused && [200, 404].includes(error.status)) return null;
    throw error;
  });

// Every row of a list, page after page. Of Apple's address of the next page
// only the path is taken, so the token goes where it always does.
async function all(ask, path) {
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
async function settled(read, good, wait) {
  let now = await read();
  for (let tries = 1; tries < 5 && !good(now); tries += 1) {
    await wait(4000);
    now = await read();
  }
  return now;
}

/* --------------------------------------------------------------- countries */

async function countries(ask, app, { say, wait, change }) {
  const { rows } = await all(ask, `/v1/territories?${fields('territories', ['currency'], { limit: '200' })}`);
  const every = rows.map((row) => row.id);
  if ([card.base, ...card.without].some((one) => !every.includes(one))) throw new Stopped('Apple nie ma na liście kraju z tools/app-store-card.json.');
  const wanted = every.filter((one) => !card.without.includes(one));
  const told = `${wanted.length} z ${every.length}, bez: ${card.without.join(', ')}`;

  const read = async () => {
    const row = await maybe(ask('GET', at('apps', app, `/appAvailabilityV2?${fields('appAvailabilities', ['availableInNewTerritories'])}`)));
    if (!row) return null;
    const list = await all(ask, at('appAvailabilities', row.id, `/territoryAvailabilities?${fields('territoryAvailabilities', ['available', 'territory'], { include: 'territory', limit: '200' })}`, 2));
    return { itself: row.attributes?.availableInNewTerritories === true, on: new Map(list.rows.map((one) => [one.relationships?.territory?.data?.id, { id: one.id, on: one.attributes?.available === true }])) };
  };
  const wrong = (now) => every.filter((one) => (now.on.get(one)?.on ?? false) !== wanted.includes(one));
  const whole = (now) => Boolean(now) && wrong(now).length === 0;
  let now = await read();
  const before = now && wrong(now);
  if (change && !now) {
    const mark = (one) => `\${${one}}`;
    await ask('POST', '/v2/appAvailabilities', {
      data: { type: 'appAvailabilities', attributes: { availableInNewTerritories: false }, relationships: { app: link('apps', app), territoryAvailabilities: { data: every.map((one) => ({ type: 'territoryAvailabilities', id: mark(one) })) } } },
      included: every.map((one) => ({ type: 'territoryAvailabilities', id: mark(one), attributes: { available: wanted.includes(one) }, relationships: { territory: link('territories', one) } })),
    });
    now = await settled(read, whole, wait);
  }
  if (change && now) {
    const rest = wrong(now).filter((one) => now.on.has(one));
    for (const one of rest) await patch(ask, 'territoryAvailabilities', now.on.get(one).id, { available: wanted.includes(one) });
    if (rest.length) now = await settled(read, whole, wait);
  }
  const left = now ? wrong(now) : every;
  if (!now) say(`kraje gry: nie ustawione. Mają być: ${told}`);
  else if (left.length) say(`kraje gry: do poprawienia ${left.length}${left.length <= 12 ? ` (${left.map(letters).join(', ')})` : ''}. Mają być: ${told}`);
  else say(`kraje gry: ${!before ? 'ustawione' : before.length ? 'poprawione' : 'gotowe'}: ${told}`);
  // It has no switch by the key once set.
  if (now?.itself) say('nowe kraje: Apple doda je samo, a mają czekać na decyzję. Zmienia się to w App Store Connect → Pricing and Availability.');
  return { good: Boolean(now) && !left.length && !now.itself, wanted, told };
}

/* --------------------------------------------------------------------- age */

async function age(ask, app, { say, wait, change }) {
  const infos = await ask('GET', at('apps', app, `/appInfos?${fields('appInfos', ['state'], { limit: '200' })}`));
  const info = infos.find((row) => ['PREPARE_FOR_SUBMISSION', 'READY_FOR_REVIEW', 'REJECTED', 'DEVELOPER_REJECTED'].includes(row.attributes?.state)) ?? infos[0];
  if (!info) {
    say('odpowiedzi o wiek: Apple nie ma jeszcze karty gry');
    return false;
  }
  const names = Object.keys(card.age);
  const read = () => ask('GET', at('appInfos', info.id, `/ageRatingDeclaration?${fields('ageRatingDeclarations', names)}`));
  const wrong = (row) => names.filter((name) => !holds(row, { [name]: card.age[name] }));
  let row = await read();
  const before = wrong(row);
  if (change && before.length) {
    await patch(ask, 'ageRatingDeclarations', row.id, Object.fromEntries(before.map((name) => [name, card.age[name]])));
    row = await settled(read, (now) => wrong(now).length === 0, wait);
  }
  const left = wrong(row);
  if (left.length) say(`odpowiedzi o wiek: do wpisania ${left.length} z ${names.length}${left.length <= 6 ? `: ${left.join(', ')}` : ''}`);
  else say(`odpowiedzi o wiek: ${before.length ? `wpisane ${before.length} z ${names.length}` : 'gotowe'}`);

  // What Apple makes of them, which may come a moment later.
  const rated = async () => {
    const { rows } = await all(ask, at('appInfos', info.id, `/territoryAgeRatings?${fields('territoryAgeRatings', ['appStoreAgeRating', 'territory'], { include: 'territory', limit: '200' })}`));
    return new Map(rows.map((one) => [one.relationships?.territory?.data?.id, known(AGES, one.attributes?.appStoreAgeRating, 'inny')]));
  };
  const ages = await settled(rated, (now) => !change || now.get(card.base) === '18+', wait);
  const groups = Map.groupBy([...ages.keys()], (one) => ages.get(one));
  say(`wiek według Apple: ${groups.size ? [...groups].map(([words, where]) => `${words} (${where.length <= 6 ? where.map(letters).join(', ') : `krajów: ${where.length}`})`).join(', ') : 'jeszcze nie policzony'}`);
  return !left.length && ages.get(card.base) === '18+';
}

/* ------------------------------------------------------------------- packs */

// Apple's list of prices in our country, the app's own while there is no
// pack to ask about.
const LISTS = {
  pack: { rows: 'inAppPurchasePricePoints', of: (id) => at('inAppPurchases', id, '/pricePoints', 2), same: (id) => at('inAppPurchasePricePoints', id, '/equalizations'), most: '8000' },
  app: { rows: 'appPricePoints', of: (id) => at('apps', id, '/appPricePoints'), same: (id) => at('appPricePoints', id, '/equalizations', 3), most: '200' },
};

async function listOf(ask, kind, id) {
  const { rows, of, most } = LISTS[kind];
  const list = await all(ask, `${of(id)}?${fields(rows, ['customerPrice'], { 'filter[territory]': card.base, limit: most })}`);
  return list.rows.map((row) => ({ id: row.id, kind, price: cents(row.attributes?.customerPrice) })).filter((one) => one.price > 0);
}

async function elsewhere(ask, { id, kind }) {
  const { rows, same, most } = LISTS[kind];
  const list = await all(ask, `${same(id)}?${fields(rows, ['customerPrice', 'territory'], { 'fields[territories]': 'currency', 'filter[territory]': SHOWN.join(','), include: 'territory', limit: most })}`);
  const by = new Map(list.rows.map((row) => [row.relationships?.territory?.data?.id, row.attributes?.customerPrice]));
  return SHOWN.filter((one) => by.has(one))
    .map((one) => `${money(by.get(one))} ${letters(list.beside.get(`territories ${one}`)?.attributes?.currency)} (${one})`)
    .join(', ');
}

// The price of a pack: the one on Apple's list that is ours, set where there
// is none yet. One that stands there and is another is not touched, as Apple
// may tell the players of a change.
async function price(ask, pack, id, list, { tell, wait, change }) {
  const chosen = card.prices[pack.playId];
  const wanted = chosen ? cents(chosen) : pack.price;
  const point = list.find((one) => one.price === wanted);
  const beside = [
    list.filter((one) => one.price < wanted).sort((a, b) => b.price - a.price)[0],
    list.filter((one) => one.price > wanted).sort((a, b) => a.price - b.price)[0],
  ].filter(Boolean);
  const show = async (one) => tell(`${zloty(one.price)} to gdzie indziej: ${(await elsewhere(ask, one)) || 'Apple nie podaje'}`);

  const read = async () => {
    const schedule = id && (await maybe(ask('GET', at('inAppPurchases', id, `/iapPriceSchedule?${fields('inAppPurchasePriceSchedules', ['baseTerritory'], { include: 'baseTerritory' })}`, 2))));
    if (!schedule) return [];
    const now = await all(ask, at('inAppPurchasePriceSchedules', schedule.id, `/manualPrices?${fields('inAppPurchasePrices', ['startDate', 'endDate', 'inAppPurchasePricePoint', 'territory'], { 'fields[inAppPurchasePricePoints]': 'customerPrice', include: 'inAppPurchasePricePoint,territory', limit: '200' })}`));
    return now.rows.map((row) => ({
      base: schedule.relationships?.baseTerritory?.data?.id,
      where: row.relationships?.territory?.data?.id,
      price: cents(now.beside.get(`inAppPurchasePricePoints ${row.relationships?.inAppPurchasePricePoint?.data?.id}`)?.attributes?.customerPrice),
    }));
  };
  const ours = (now) => now.length === 1 && now[0].base === card.base && now[0].where === card.base && now[0].price === wanted;
  let now = await read();
  if (ours(now)) {
    tell(`cena ${zloty(wanted)}: gotowa`);
    if (!change && point) await show(point);
    return true;
  }
  if (now.length > 0) {
    tell(`cena: u Apple jest inna niż ${zloty(wanted)} albo jest ich kilka. Nie ruszam jej, zmienia się ją w App Store Connect.`);
    return false;
  }
  if (!point) {
    if (!beside.length) tell('cena: Apple nie pokazuje swojej listy cen');
    else {
      tell(`cena: na liście Apple nie ma ${zloty(wanted)}. Najbliższe: ${beside.map((one) => zloty(one.price)).join(' i ')}. Wybraną trzeba wpisać w tools/app-store-card.json (prices).`);
      for (const one of beside) await show(one);
    }
    return false;
  }
  if (!change) {
    tell(`cena ${zloty(wanted)}: jest na liście Apple, nie ustawiona`);
    await show(point);
    return false;
  }
  const mark = '${price}';
  await ask('POST', '/v1/inAppPurchasePriceSchedules', {
    data: { type: 'inAppPurchasePriceSchedules', relationships: { inAppPurchase: link('inAppPurchases', id), baseTerritory: link('territories', card.base), manualPrices: { data: [{ type: 'inAppPurchasePrices', id: mark }] } } },
    included: [{ type: 'inAppPurchasePrices', id: mark, attributes: { startDate: null }, relationships: { inAppPurchaseV2: link('inAppPurchases', id), inAppPurchasePricePoint: link('inAppPurchasePricePoints', point.id) } }],
  });
  now = await settled(read, ours, wait);
  tell(`cena ${zloty(wanted)}: ${ours(now) ? 'ustawiona' : 'wysłana, ale Apple jej jeszcze nie pokazuje'}`);
  return ours(now);
}

// The names and descriptions live in a version of the pack that goes through
// Apple's look as a whole: a draft is written in, one being looked at is
// left alone, and after one that is over a new one is begun.
async function names(ask, id, texts, { tell, change }) {
  const { rows } = await all(ask, at('inAppPurchases', id, `/versions?${fields('inAppPurchaseVersions', ['version', 'state'], { limit: '200' })}`, 2));
  let last = rows.sort((a, b) => (b.attributes?.version ?? 0) - (a.attributes?.version ?? 0))[0];
  const read = async () => new Map((last ? await ask('GET', at('inAppPurchaseVersions', last.id, `/localizations?${fields('inAppPurchaseLocalizations', ['name', 'description', 'locale'], { limit: '200' })}`)) : []).map((row) => [row.attributes?.locale, row]));
  let have = await read();
  const wrong = () => Object.keys(texts).filter((locale) => !holds(have.get(locale), texts[locale]));
  const before = wrong();
  const where = before.map((locale) => LANGUAGES[locale]).join(' i ');
  if (before.length === 0 || !change) {
    tell(`nazwa i opis: ${before.length ? `do wpisania ${where}` : 'gotowe'}`);
    return before.length === 0;
  }
  const state = last?.attributes?.state;
  if (['READY_FOR_REVIEW', 'WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(state)) {
    tell('nazwa i opis: inne niż nasze, ale Apple właśnie je sprawdza. Nie ruszam.');
    return false;
  }
  if (state !== 'PREPARE_FOR_SUBMISSION') {
    last = await ask('POST', '/v1/inAppPurchaseVersions', { data: { type: 'inAppPurchaseVersions', relationships: { inAppPurchase: link('inAppPurchases', id) } } });
    // It begins with what the pack had.
    have = await read();
  }
  for (const locale of wrong()) {
    if (have.has(locale)) await patch(ask, 'inAppPurchaseLocalizations', have.get(locale).id, texts[locale], 2);
    else await ask('POST', '/v2/inAppPurchaseLocalizations', { data: { type: 'inAppPurchaseLocalizations', attributes: { locale, ...texts[locale] }, relationships: { version: link('inAppPurchaseVersions', last.id) } } });
  }
  tell(`nazwa i opis: wpisane ${where}`);
  return true;
}

async function places(ask, id, { wanted, told }, { tell, change }) {
  const row = await maybe(ask('GET', at('inAppPurchases', id, `/inAppPurchaseAvailability?${fields('inAppPurchaseAvailabilities', ['availableInNewTerritories'])}`, 2)));
  const have = row ? (await all(ask, at('inAppPurchaseAvailabilities', row.id, `/availableTerritories?${fields('territories', ['currency'], { limit: '200' })}`))).rows.map((one) => one.id) : [];
  const good = Boolean(row) && row.attributes?.availableInNewTerritories !== true && have.length === wanted.length && wanted.every((one) => have.includes(one));
  if (!good && change) await ask('POST', '/v1/inAppPurchaseAvailabilities', { data: { type: 'inAppPurchaseAvailabilities', attributes: { availableInNewTerritories: false }, relationships: { inAppPurchase: link('inAppPurchases', id), availableTerritories: { data: wanted.map((one) => ({ type: 'territories', id: one })) } } } });
  tell(`kraje: ${good ? 'gotowe' : change ? (row ? 'poprawione' : 'ustawione') : row ? 'inne niż mają być' : 'nie ustawione'}: ${told}`);
  return good || change;
}

async function picture(ask, id, file, { tell, wait, change }) {
  const sum = createHash('md5').update(file).digest('hex');
  const read = () => maybe(ask('GET', at('inAppPurchases', id, `/appStoreReviewScreenshot?${fields('inAppPurchaseAppStoreReviewScreenshots', ['fileSize', 'sourceFileChecksum', 'assetDeliveryState'])}`, 2)));
  const stateOf = (row) => row?.attributes?.assetDeliveryState?.state;
  let row = await read();
  // Apple may show no sum of it; then its size tells.
  const same = Boolean(row) && ['UPLOAD_COMPLETE', 'COMPLETE'].includes(stateOf(row)) && (row.attributes.sourceFileChecksum ? row.attributes.sourceFileChecksum === sum : row.attributes.fileSize === file.length);
  if (same || !change) {
    tell(`zrzut dla recenzenta: ${same ? 'gotowy' : row ? 'do wymiany' : 'nie ma'}`);
    return same;
  }
  if (row) await ask('DELETE', at('inAppPurchaseAppStoreReviewScreenshots', row.id));
  const kept = await ask('POST', '/v1/inAppPurchaseAppStoreReviewScreenshots', { data: { type: 'inAppPurchaseAppStoreReviewScreenshots', attributes: { fileName: 'purchase.jpg', fileSize: file.length }, relationships: { inAppPurchaseV2: link('inAppPurchases', id) } } });
  const parts = kept.attributes?.uploadOperations ?? [];
  if (parts.reduce((total, part) => total + part.length, 0) !== file.length) throw new Stopped('Apple chce innej wielkości zrzutu, niż mamy.');
  for (const part of parts) await sendPart(part, file, wait);
  await patch(ask, 'inAppPurchaseAppStoreReviewScreenshots', kept.id, { uploaded: true, sourceFileChecksum: sum });
  row = await settled(read, (now) => ['COMPLETE', 'FAILED'].includes(stateOf(now)), wait);
  const failed = !row || stateOf(row) === 'FAILED';
  tell(`zrzut dla recenzenta: ${failed ? 'Apple go nie przyjęło' : 'wysłany'}`);
  return !failed;
}

async function packs(ask, app, where, { say, wait, change, file }) {
  const have = new Map((await all(ask, at('apps', app, `/inAppPurchasesV2?${fields('inAppPurchases', ['name', 'productId', 'inAppPurchaseType', 'reviewNote'], { limit: '200' })}`))).rows.map((row) => [row.attributes?.productId, row]));
  let general = null;
  // One pack, as far as it goes; true when it is whole.
  const one = async (pack, tell) => {
    const options = { tell, wait, change };
    const about = { name: pack.playId, reviewNote: card.note };
    let row = have.get(pack.playId);
    if (!row && !change) {
      tell('nie ma');
      general ??= await listOf(ask, 'app', app);
      await price(ask, pack, null, general, options);
      return false;
    }
    if (row && row.attributes.inAppPurchaseType !== 'CONSUMABLE') {
      tell('jest, ale innego rodzaju. Tego numeru nie da się użyć drugi raz.');
      return false;
    }
    let good = true;
    if (!row) {
      row = await ask('POST', '/v2/inAppPurchases', { data: { type: 'inAppPurchases', attributes: { productId: pack.playId, inAppPurchaseType: 'CONSUMABLE', ...about }, relationships: { app: link('apps', app) } } });
      tell('założony');
    } else if (holds(row, about)) tell('jest');
    else {
      if (change) await patch(ask, 'inAppPurchases', row.id, about, 2);
      tell(`jest, nazwa albo notatka ${change ? 'poprawiona' : 'do poprawienia'}`);
      good = change;
    }
    const texts = Object.fromEntries(Object.entries(card.packs).map(([locale, words]) => [locale, { name: words.name.replace('{points}', pack.points), description: words.description }]));
    good = (await names(ask, row.id, texts, options)) && good;
    good = (await price(ask, pack, row.id, await listOf(ask, 'pack', row.id), options)) && good;
    good = (await places(ask, row.id, where, options)) && good;
    good = (await picture(ask, row.id, file, options)) && good;
    const asked = () => ask('GET', at('inAppPurchases', row.id, `?${fields('inAppPurchases', ['state'])}`, 2)).then((now) => now.attributes?.state);
    // While something is missing of ours, it will not change by waiting.
    const state = await settled(asked, (now) => !change || !good || now !== 'MISSING_METADATA', wait);
    tell(known(STATES, state, 'Apple podaje stan, którego nie znam'));
    return good && READY.includes(state);
  };
  let good = true;
  for (const pack of payments.packs) {
    const tell = (words) => say(`${pack.playId}: ${words}`);
    try {
      good = (await one(pack, tell)) && good;
    } catch (error) {
      if (!(error instanceof Refused || error instanceof Stopped)) throw error;
      tell(error instanceof Refused ? saying(error) : error.message);
      good = false;
    }
  }
  return good;
}

/* ---------------------------------------------------------------- the work */

export async function run(task, env, { say, apple = APPLE, clock = Date.now, wait = (ms) => new Promise((done) => setTimeout(done, ms)), file = null }) {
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
  const change = task === 'write';
  const options = { say, wait, change, file: file ?? readFileSync(PICTURE) };
  // One part that Apple refuses does not hold the others back.
  const part = async (work) => {
    try {
      return await work();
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
  const where = await part(() => countries(ask, app, options));
  const old = await part(() => age(ask, app, options));
  const sold = where && (await part(() => packs(ask, app, where, options)));
  const good = Boolean(where?.good && old && sold);
  if (!change) say(`WYNIK: sprawdzone, nic nie zostało zmienione.${good ? ' Wszystko gotowe.' : ''}`);
  else say(`WYNIK: ${good ? 'pakiety, kraje i wiek gotowe.' : 'nie wszystko gotowe, zob. wyżej. Można uruchomić jeszcze raz: to, co już jest, zostanie.'} Do App Store nic nie poszło.`);
  return !change || good;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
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
