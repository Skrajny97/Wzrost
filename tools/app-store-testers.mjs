// The test of the iPhone app on TestFlight, by the App Store Connect key: the
// words testers and Apple's reviewer read (app-store-testers.json), the two
// groups, the newest build given to the outside one and sent to Apple's look,
// and the address where Apple tells the game of refunds. Used by
// app-store-build.mjs: `look` tells what stands there, `testers` does what is
// missing, and `send` ends with the same.
//
// Every step first looks at what Apple has and writes only what differs, so
// it can be run again at any time: a second run changes nothing twice.
//
// What is private stays the author's, typed at Apple alone: the contact for
// Apple, the sign-in for its reviewer, and the testers. Of the first two only
// whether each is empty is looked at, and while one is, no build goes to
// Apple's look. None of it is printed, as nothing of Apple's answers is.

import words from './app-store-testers.json' with { type: 'json' };
import { Refused, saying } from './app-store.mjs';

// The server's `paymentNotice` (src/server/payments.js), for real purchases
// and for trial ones.
export const REFUNDS = 'https://insightrpg.com/api/payments/notify/app-store';
const ADDRESS = { subscriptionStatusUrl: REFUNDS, subscriptionStatusUrlVersion: 'V2', subscriptionStatusUrlForSandbox: REFUNDS, subscriptionStatusUrlVersionForSandbox: 'V2' };
const PLACES = {
  subscriptionStatusUrl: 'adres dla prawdziwych zakupów',
  subscriptionStatusUrlVersion: 'wersja dla prawdziwych zakupów',
  subscriptionStatusUrlForSandbox: 'adres dla prób',
  subscriptionStatusUrlVersionForSandbox: 'wersja dla prób',
};
const pick = (names) => Object.fromEntries(names.map((name) => [name, ADDRESS[name]]));
// Apple wants a group of the account's own people before one of outsiders.
const [INSIDE, OUTSIDE] = ['Ja', 'Testerzy'];
const NOTE = words.note.join('\n\n');
const PRIVATE = {
  contactFirstName: 'imię',
  contactLastName: 'nazwisko',
  contactPhone: 'telefon',
  contactEmail: 'e-mail',
  demoAccountName: 'login konta dla recenzenta',
  demoAccountPassword: 'hasło konta dla recenzenta',
};
const LANGUAGES = { 'en-US': 'po angielsku', pl: 'po polsku' };

const STATES = {
  PROCESSING: 'Apple jeszcze ją przygotowuje',
  PROCESSING_EXCEPTION: 'Apple nie umie jej przygotować',
  MISSING_EXPORT_COMPLIANCE: 'Apple pyta o szyfrowanie, choć odpowiedź jest w aplikacji',
  IN_EXPORT_COMPLIANCE_REVIEW: 'Apple sprawdza szyfrowanie',
  READY_FOR_BETA_SUBMISSION: 'można ją wysłać do sprawdzenia',
  WAITING_FOR_BETA_REVIEW: 'czeka na sprawdzenie przez Apple',
  IN_BETA_REVIEW: 'Apple ją sprawdza',
  BETA_APPROVED: 'przyjęta przez Apple',
  READY_FOR_BETA_TESTING: 'gotowa do testu',
  IN_BETA_TESTING: 'w teście',
  BETA_REJECTED: 'odrzucona przez Apple. Powód jest w App Store Connect: Insight → TestFlight → App Review',
  EXPIRED: 'po terminie',
};
// Sent to Apple's look already, or through it.
const SENT = ['WAITING_FOR_BETA_REVIEW', 'IN_BETA_REVIEW', 'BETA_APPROVED', 'READY_FOR_BETA_TESTING', 'IN_BETA_TESTING'];

const at = (kind, id, rest = '') => `/v1/${kind}/${encodeURIComponent(id)}${rest}`;
const fields = (kind, names, more = {}) => new URLSearchParams({ [`fields[${kind}]`]: names.join(','), ...more });
// Apple may keep a text with other line ends than it got.
const plain = (value) => (typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : (value ?? null));
const holds = (row, wanted) => Object.entries(wanted).every(([name, value]) => plain(row?.attributes?.[name]) === plain(value));
const patch = (ask, type, id, attributes) => ask('PATCH', at(type, id), { data: { type, id, attributes } });

/**
 * Where Apple tells the game of refunds, for real purchases and for trial
 * ones. True when it stands there; the test can go on without it. Apple took
 * the change without a word and its next answer did not have it (22.12.2026),
 * so it is looked for a few times, asked in two ways, and then sent once more
 * in halves. What is still missing is told by its place, never by what Apple
 * has there. A trial address left empty is no fault: Apple then sends the
 * trial ones to the other.
 */
async function address(ask, app, { say, wait, change }) {
  const read = (whole) => ask('GET', at('apps', app, whole ? '' : `?${fields('apps', Object.keys(ADDRESS))}`));
  const wrong = (row) => Object.keys(ADDRESS).filter((name) => !holds(row, { [name]: ADDRESS[name] }));
  const told = (row) =>
    wrong(row)
      .map((name) => `${PLACES[name]} (${plain(row.attributes?.[name]) === null || plain(row.attributes[name]) === '' ? 'puste' : 'inne niż nasze'})`)
      .join(', ');
  const [REAL, TRIAL] = [Object.keys(ADDRESS).slice(0, 2), Object.keys(ADDRESS).slice(2)];
  const enough = (row) => holds(row, pick(REAL)) && (holds(row, pick(TRIAL)) || !plain(row.attributes?.subscriptionStatusUrlForSandbox));
  let row = await read();
  const stood = enough(row);
  if (stood || !change) {
    say(`adres zwrotów: ${stood ? `jest${wrong(row).length ? ', dla prób ten sam co dla prawdziwych zakupów' : ''}` : `do wpisania: ${told(row)}`}`);
    return stood;
  }
  let answered = '';
  try {
    for (const names of [Object.keys(ADDRESS), REAL, TRIAL]) {
      const answer = await patch(ask, 'apps', app, pick(names));
      answered ||= wrong(answer).length ? `w jej odpowiedzi też nie: ${told(answer)}` : 'choć w jej odpowiedzi było wszystko';
      for (let tries = 0; tries < 4; tries += 1) {
        if (tries > 0) await wait(5000);
        row = await read(tries % 2 === 1);
        if (wrong(row).length === 0) break;
      }
      if (wrong(row).length === 0) break;
    }
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    say(`adres zwrotów: ${saying(error)} Brakuje: ${told(row)}.`);
    return enough(row);
  }
  if (wrong(row).length === 0) say('adres zwrotów: wpisany');
  else if (enough(row)) say('adres zwrotów: wpisany, dla prób ten sam co dla prawdziwych zakupów');
  else say(`adres zwrotów: Apple przyjęło zmianę, ale potem jej nie widać, ${answered}. Brakuje: ${told(row)}.`);
  return enough(row);
}

/**
 * One kind of words in each language: ours in the languages we have, and the
 * English ones in a language Apple added by itself and left empty, as it takes
 * no build while one has no description. `once` is written only where there is
 * nothing yet. Without Polish the test goes on; without English it does not.
 */
async function languages(ask, { what, type, list, owner, texts, once = {}, say, change }) {
  const [main] = Object.keys(texts['en-US']);
  const rows = new Map((await ask('GET', `${list}?${fields(type, ['locale', ...Object.keys(texts['en-US']), ...Object.keys(once)], { limit: '200' })}`)).map((row) => [row.attributes?.locale, row]));
  for (const locale of new Set([...Object.keys(texts), ...rows.keys()])) {
    const row = rows.get(locale);
    const wanted = { ...(texts[locale] ?? (plain(row.attributes[main]) ? {} : texts['en-US'])), ...Object.fromEntries(Object.entries(once).filter(([name]) => !plain(row?.attributes?.[name]))) };
    const line = `${what} ${LANGUAGES[locale] ?? 'w innym języku'}`;
    if (row && holds(row, wanted)) say(`${line}: gotowe`);
    else if (!change) say(`${line}: ${row && plain(row.attributes[main]) ? 'do poprawienia' : 'brak'}`);
    else {
      try {
        if (row) await patch(ask, type, row.id, wanted);
        else await ask('POST', `/v1/${type}`, { data: { type, attributes: { locale, ...wanted }, relationships: { [owner.name]: { data: { type: owner.type, id: owner.id } } } } });
        say(`${line}: ${row && plain(row.attributes[main]) ? 'poprawione' : 'wpisane'}`);
      } catch (error) {
        if (!(error instanceof Refused) || locale === 'en-US') throw error;
        say(`${line}: ${saying(error)} Wystarczy po angielsku.`);
      }
    }
  }
}

/** The two groups; the outside one's id, or null where it cannot be used. */
async function groups(ask, app, { say, change }) {
  const rows = await ask('GET', at('apps', app, `/betaGroups?${fields('betaGroups', ['name', 'isInternalGroup'], { limit: '200' })}`));
  const ids = {};
  for (const [name, inside] of [
    [INSIDE, true],
    [OUTSIDE, false],
  ]) {
    const row = rows.find((one) => one.attributes?.name === name);
    if (row && Boolean(row.attributes.isInternalGroup) !== inside) {
      say(`grupa ${name}: jest, ale ${inside ? 'dla osób z zewnątrz' : 'tylko dla osób z konta'}. Zmień jej nazwę w TestFlight i uruchom jeszcze raz.`);
      return null;
    }
    ids[name] = row?.id;
    if (row || !change) say(`grupa ${name}: ${row ? 'jest' : 'nie ma'}`);
    else {
      ids[name] = (await ask('POST', '/v1/betaGroups', { data: { type: 'betaGroups', attributes: { name, ...(inside && { isInternalGroup: true, hasAccessToAllBuilds: true }) }, relationships: { app: { data: { type: 'apps', id: app } } } } })).id;
      say(`grupa ${name}: założona`);
    }
  }
  return ids[OUTSIDE] ?? null;
}

/** The note for Apple's reviewer, and which of the author's own fields are still empty, in our words. */
async function review(ask, app, { say, change }) {
  const row = await ask('GET', at('apps', app, `/betaAppReviewDetail?${fields('betaAppReviewDetails', [...Object.keys(PRIVATE), 'demoAccountRequired', 'notes'])}`));
  const empty = Object.keys(PRIVATE).filter((name) => !plain(row.attributes?.[name]));
  const written = holds(row, { notes: NOTE });
  if (!written && change) await patch(ask, 'betaAppReviewDetails', row.id, { notes: NOTE });
  say(`notatka dla recenzenta: ${written ? 'jest' : change ? 'wpisana' : plain(row.attributes?.notes) ? 'do poprawienia' : 'nie ma'}`);
  // Said to be needed only once it is there: Apple may refuse it before.
  const signIn = !empty.some((name) => name.startsWith('demo'));
  if (signIn && change && !row.attributes.demoAccountRequired) await patch(ask, 'betaAppReviewDetails', row.id, { demoAccountRequired: true });
  say(`dane, które wpisuje autor: ${empty.length ? `brakuje: ${empty.map((name) => PRIVATE[name]).join(', ')}` : 'są wszystkie'}`);
  return empty;
}

const number = (value, shape) => (shape.test(String(value)) ? value : '?');

/** The newest build Apple has and did not refuse. */
async function newest(ask, app) {
  const query = new URLSearchParams({
    'filter[app]': app,
    'filter[processingState]': 'PROCESSING,VALID',
    'filter[expired]': 'false',
    sort: '-uploadedDate',
    limit: '1',
    include: 'preReleaseVersion',
    'fields[builds]': 'version,preReleaseVersion',
    'fields[preReleaseVersions]': 'version',
  });
  const { data, included } = await ask('GET', `/v1/builds?${query}`, undefined, { whole: true });
  const version = included?.find((row) => row.type === 'preReleaseVersions')?.attributes?.version;
  return data[0] ? { id: data[0].id, name: `${number(version, /^\d+(\.\d+){0,2}$/)} (${number(data[0].attributes?.version, /^\d{1,6}$/)})` } : null;
}

const detail = (ask, build) => ask('GET', at('builds', build.id, `/buildBetaDetail?${fields('buildBetaDetails', ['autoNotifyEnabled', 'externalBuildState'])}`));
const stateOf = (row) => row.attributes?.externalBuildState;
const told = (state) => (Object.hasOwn(STATES, String(state)) ? STATES[state] : 'Apple podaje stan, którego nie znam');

/**
 * All of the above, and the build given to the test. `change` false only
 * looks. `build` is the one just sent; without it, the newest Apple has.
 * Answers { good, result }: whether nothing more waits for us or the author,
 * and how it ended.
 */
export async function testers(ask, app, { say, wait, change, build: sent = null }) {
  const options = { say, wait, change };
  const refunds = await address(ask, app, options);
  await languages(ask, { what: 'informacje o teście', type: 'betaAppLocalizations', list: at('apps', app, '/betaAppLocalizations'), owner: { name: 'app', type: 'apps', id: app }, texts: words.information, once: { feedbackEmail: words.feedback }, ...options });
  const group = await groups(ask, app, options);
  const empty = await review(ask, app, options);
  const build = sent ?? (await newest(ask, app));
  if (!build) {
    say('wersja w TestFlight: nie ma jeszcze żadnej');
    return { good: refunds && Boolean(group) && empty.length === 0, result: `przygotowane, czeka na ${empty.length ? 'dane autora i na ' : ''}wersję aplikacji.` };
  }

  let row = await detail(ask, build);
  if (!change) {
    say(`wersja ${build.name}: ${told(stateOf(row))}`);
    return { good: true, result: 'sprawdzone.' };
  }
  await languages(ask, { what: 'co sprawdzić', type: 'betaBuildLocalizations', list: at('builds', build.id, '/betaBuildLocalizations'), owner: { name: 'build', type: 'builds', id: build.id }, texts: words.whatToTest, ...options });
  // The testers the author added hear of the build by themselves.
  if (row.attributes?.autoNotifyEnabled !== true) await patch(ask, 'buildBetaDetails', row.id, { autoNotifyEnabled: true });

  const until = async (tries, over) => {
    for (; tries > 0 && !over(stateOf(row)); tries -= 1) {
      await wait(30000);
      row = await detail(ask, build);
    }
  };
  await until(10, (state) => state !== 'PROCESSING');
  const before = stateOf(row);
  if (!group) return { good: false, result: 'grupa do poprawienia, zob. wyżej. Wersja nie poszła do sprawdzenia.' };
  if (before === 'READY_FOR_BETA_SUBMISSION') {
    if (empty.length) {
      say(`wersja ${build.name}: nie wysyłam jej do sprawdzenia. Brakuje: ${empty.map((name) => PRIVATE[name]).join(', ')}. Miejsce: App Store Connect → Apps → Insight → TestFlight → Test Information.`);
      return { good: false, result: 'wersja czeka na dane autora. Gdy je wpisze, uruchom zadanie testers.' };
    }
    await ask('POST', '/v1/betaAppReviewSubmissions', { data: { type: 'betaAppReviewSubmissions', relationships: { build: { data: { type: 'builds', id: build.id } } } } });
    say(`wersja ${build.name}: wysłana do sprawdzenia przez Apple`);
    await until(5, (state) => state !== before);
  }
  const now = stateOf(row);
  // Sent just now, though Apple's list may not say so yet.
  const going = SENT.includes(now) || before === 'READY_FOR_BETA_SUBMISSION';
  if (going) {
    const held = '/relationships/builds';
    const has = (await ask('GET', at('betaGroups', group, `${held}?limit=200`))).some((one) => one.id === build.id);
    if (!has) await ask('POST', at('betaGroups', group, held), { data: [{ type: 'builds', id: build.id }] });
    say(`wersja ${build.name} w grupie ${OUTSIDE}: ${has ? 'jest' : 'dodana'}`);
  }
  if (now !== 'READY_FOR_BETA_SUBMISSION') say(`wersja ${build.name}: ${told(now)}`);
  if (!going) return { good: false, result: 'wersja nie poszła do sprawdzenia, zob. wyżej.' };
  return { good: refunds, result: SENT.indexOf(now) >= 2 ? 'wersja jest po sprawdzeniu. Autor może dodawać testerów.' : 'wersja czeka na Apple. Testerów autor dodaje sam.' };
}
