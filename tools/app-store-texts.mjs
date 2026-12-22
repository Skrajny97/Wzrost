// The words of the game's card in the App Store, by the App Store Connect
// key: name, subtitle, descriptions, keywords and addresses in both
// languages, as app-store-texts.json has them, with the category, the price
// of nothing and the author's own word before the game goes out. Run by
// .github/workflows/app-store.yml.
//
//   node tools/app-store-texts.mjs look    what stands at Apple and what
//                                          differs; changes nothing
//   node tools/app-store-texts.mjs write   writes what differs
//
// Nothing goes to the App Store by it, and a second run changes nothing
// twice. A name of the game that stands there and is another is only told
// of: the author may have had to take one, as Apple gives each only once.
// The log is public: only our own words, never what Apple has.

import card from './app-store-card.json' with { type: 'json' };
import words from './app-store-texts.json' with { type: 'json' };
import { Stopped, all, at, fields, holds, infoOf, link, maybe, onItsOwn, opened, patch, plain, settled } from './app-store.mjs';

const LANGUAGES = { 'en-US': 'po angielsku', pl: 'po polsku' };
const NAMES = {
  name: 'nazwa',
  subtitle: 'podtytuł',
  privacyPolicyUrl: 'polityka prywatności',
  privacyChoicesUrl: 'wybory prywatności',
  promotionalText: 'tekst promocyjny',
  keywords: 'słowa kluczowe',
  supportUrl: 'adres pomocy',
  marketingUrl: 'strona gry',
  description: 'opis',
};
const OPEN = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'];

// One kind of words in both languages: what differs is written, a language
// that is not there is begun. True when all of it is as it should be.
async function inBoth(ask, { what, type, list, owner, texts }, { say, change }) {
  const rows = new Map((await all(ask, `${list}?${fields(type, ['locale', ...Object.keys(texts.pl)], { limit: '200' })}`)).rows.map((row) => [row.attributes?.locale, row]));
  let good = true;
  for (const [locale, wanted] of Object.entries(texts)) {
    const row = rows.get(locale);
    const line = `${what} ${LANGUAGES[locale]}`;
    let wrong = Object.keys(wanted).filter((name) => !holds(row, { [name]: wanted[name] }));
    if (wrong.includes('name') && plain(row?.attributes?.name)) {
      say(`${line}: nazwa gry jest u Apple inna niż w tools/app-store-texts.json. Nie ruszam jej.`);
      wrong = wrong.filter((name) => name !== 'name');
      good = false;
    }
    if (wrong.length === 0) {
      say(`${line}: gotowe`);
      continue;
    }
    if (change && row) await patch(ask, type, row.id, Object.fromEntries(wrong.map((name) => [name, wanted[name]])));
    else if (change) await ask('POST', `/v1/${type}`, { data: { type, attributes: { locale, ...wanted }, relationships: { [owner.name]: link(owner.type, owner.id) } } });
    else good = false;
    say(`${line}: ${change ? 'wpisane' : 'do wpisania'}: ${wrong.map((name) => NAMES[name]).join(', ')}`);
  }
  return good;
}

async function category(ask, info, { say, wait, change }) {
  const names = Object.keys(words.categories);
  const read = async () => {
    const { relationships = {} } = await ask('GET', at('appInfos', info.id, `?${fields('appInfos', names, { include: names.join(',') })}`));
    return names.every((name) => relationships[name]?.data?.id === words.categories[name]);
  };
  let stands = await read();
  if (!stands && change) {
    await ask('PATCH', at('appInfos', info.id), { data: { type: 'appInfos', id: info.id, relationships: Object.fromEntries(names.map((name) => [name, link('appCategories', words.categories[name])])) } });
    stands = await settled(read, Boolean, wait);
    say(`kategoria: ${stands ? 'wpisana: gry, RPG i przygodowe' : 'wysłana, ale Apple jej jeszcze nie pokazuje'}`);
  } else say(`kategoria: ${stands ? 'gotowa' : 'do wpisania: gry, RPG i przygodowe'}`);
  return stands;
}

// The game costs nothing, which Apple wants to be told too.
async function free(ask, app, { say, wait, change }) {
  const read = async () => {
    const schedule = await maybe(ask('GET', at('apps', app, `/appPriceSchedule?${fields('appPriceSchedules', ['baseTerritory'], { include: 'baseTerritory' })}`)));
    if (!schedule) return [];
    const { rows, beside } = await all(ask, at('appPriceSchedules', schedule.id, `/manualPrices?${fields('appPrices', ['startDate', 'endDate', 'appPricePoint', 'territory'], { 'fields[appPricePoints]': 'customerPrice', include: 'appPricePoint,territory', limit: '200' })}`));
    return rows.map((row) => Number(beside.get(`appPricePoints ${row.relationships?.appPricePoint?.data?.id}`)?.attributes?.customerPrice));
  };
  const nothing = (prices) => prices.length > 0 && prices.every((price) => price === 0);
  const now = await read();
  if (now.length > 0 || !change) {
    say(`cena gry 0 zł: ${nothing(now) ? 'gotowa' : now.length ? 'u Apple jest inna. Nie ruszam jej, zmienia się ją w App Store Connect.' : 'nie ustawiona'}`);
    return nothing(now);
  }
  const { rows } = await all(ask, at('apps', app, `/appPricePoints?${fields('appPricePoints', ['customerPrice'], { 'filter[territory]': card.base, limit: '200' })}`));
  const point = rows.find((row) => /^0(\.0+)?$/.test(row.attributes?.customerPrice));
  if (!point) throw new Stopped('Apple nie ma na liście ceny 0 zł.');
  const mark = '${free}';
  await ask('POST', '/v1/appPriceSchedules', {
    data: { type: 'appPriceSchedules', relationships: { app: link('apps', app), baseTerritory: link('territories', card.base), manualPrices: { data: [{ type: 'appPrices', id: mark }] } } },
    included: [{ type: 'appPrices', id: mark, attributes: { startDate: null }, relationships: { appPricePoint: link('appPricePoints', point.id) } }],
  });
  const good = nothing(await settled(read, nothing, wait));
  say(`cena gry 0 zł: ${good ? 'ustawiona' : 'wysłana, ale Apple jej jeszcze nie pokazuje'}`);
  return good;
}

// The version that waits to be sent. Its copyright is the author's to type,
// so only whether it is empty is told.
async function version(ask, app, { say, change }) {
  const { rows } = await all(ask, at('apps', app, `/appStoreVersions?${fields('appStoreVersions', ['appVersionState', 'releaseType', 'copyright'], { 'filter[platform]': 'IOS', limit: '200' })}`));
  const row = rows.find((one) => OPEN.includes(one.attributes?.appVersionState));
  if (!row) throw new Stopped('Apple nie ma wersji gry, w której można coś zmienić.');
  const texts = Object.fromEntries(Object.entries(words.version).map(([locale, each]) => [locale, { ...each, description: each.description.join('\n') }]));
  const good = await inBoth(ask, { what: 'opis gry', type: 'appStoreVersionLocalizations', list: at('appStoreVersions', row.id, '/appStoreVersionLocalizations'), owner: { name: 'appStoreVersion', type: 'appStoreVersions', id: row.id }, texts }, { say, change });
  const manual = row.attributes.releaseType === words.release;
  if (!manual && change) await patch(ask, 'appStoreVersions', row.id, { releaseType: words.release });
  say(`wydanie dopiero na słowo autora: ${manual ? 'gotowe' : change ? 'wpisane' : 'do wpisania'}`);
  say(`prawa autorskie, które wpisuje autor: ${plain(row.attributes.copyright) ? 'są' : 'jeszcze puste (krok 21)'}`);
  return good && (manual || change);
}

export const run = (task, env, options) =>
  opened(task, env, options, async ({ ask, app, part, say, wait, change }) => {
    const these = { say, wait, change };
    const info = await part(() => infoOf(ask, app));
    const results = [
      info && (await part(() => inBoth(ask, { what: 'nazwa i podtytuł', type: 'appInfoLocalizations', list: at('appInfos', info.id, '/appInfoLocalizations'), owner: { name: 'appInfo', type: 'appInfos', id: info.id }, texts: words.game }, these))),
      info && (await part(() => category(ask, info, these))),
      await part(() => version(ask, app, these)),
      await part(() => free(ask, app, these)),
    ];
    return { good: results.every(Boolean), what: 'teksty, kategoria i cena gry' };
  });

await onItsOwn(import.meta.url, run);
