// The guild's Tablica in squares and notes (NOTICE_TILES; src/client/guild-notice-
// board.js, guild-trial-notes.js, guild-request-notes.js, guild-ask-window.js; the
// author, 28.12.2026: „musimy je powoli zmieniać na kafelki itp. ładniejsze,
// przystępniejsze GUI jak w Tablicy zleceń w Osadzie”). The server gives its words, the
// short words of a trial and the face of who asks only where it is on; and on just
// enough of a page (helpers/narrator-page.js) it shows and does all that its two tabs
// did: the bar with its chests and "Otwórz", last week's and another guild's chests,
// every trial with its lock, note and patron, the character's request with its gifts,
// "Podziękuj" and "Wycofaj", "Pomóż" and giving, also out of the Skrzynia Konta,
// asking, and the two lists. The names are synthetic.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { useServer } from './helpers/server.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const { trials: TRIALS, requests: REQUESTS, board: BOARD, shrine: SHRINE, tabs: TABS } = read('guilds');
const WORDS = BOARD.notice.texts;

for (const [vars, on] of [
  [{ GUILD_BOARD: 'on' }, false],
  [{ NOTICE_TILES: 'on' }, false],
  [{ GUILD_BOARD: 'on', NOTICE_TILES: 'on', ENGLISH: 'on' }, true],
]) {
  describe(`the server with ${JSON.stringify(vars)}`, () => {
    const { call, db, signUp } = useServer(vars);
    const as = (cookie, method, path, body) => call(method, path, { cookie, body });
    test(on ? 'gives the Tablica its squares, the trials their few words and the requests their faces' : 'gives the page the two tabs alone, and no word more', async () => {
      const { data } = await call('GET', '/api/content');
      assert.deepEqual(data.guildNotice, on ? WORDS : undefined);
      const place = data.guildBoard?.places.find(({ id }) => id === 'notice');
      if (vars.GUILD_BOARD) assert.deepEqual(place.parts, on ? ['notice', 'trials', 'requests'] : ['trials', 'requests']);
      const cookies = [];
      for (const [login, name] of [['prosi', 'Prosi'], ['daje', 'Daje']]) {
        const { cookie } = await signUp(login);
        cookies.push(cookie);
        await as(cookie, 'POST', '/api/character', { name, classId: 'mage', appearance: 'female' });
      }
      const [asks, gives] = cookies;
      const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
      await run("UPDATE characters SET level = 60, class_level = 25, gold = 5000, herbs = '{\"comfrey\":9}'");
      await as(asks, 'POST', '/api/guild/found', { name: 'Leśni Bracia', tag: 'LB' });
      const guildId = (await as(asks, 'GET', '/api/guild')).data.guild.id;
      await as(asks, 'POST', '/api/guild/invite', { name: 'Daje' });
      await as(gives, 'POST', '/api/guild/accept', { guildId });
      const { data: trials } = await as(asks, 'GET', '/api/guild/trials');
      for (const trial of trials.trials) {
        assert.equal('short' in trial, on, trial.kind);
        if (on) assert.match(trial.short, new RegExp(`${trial.count}\u00a0`), trial.kind);
      }
      const { mine } = (await as(asks, 'POST', '/api/guild/requests', { kind: 'herb', key: 'comfrey', count: 5 })).data;
      await run("UPDATE characters SET herbs = '{\"comfrey\":3}' WHERE name = 'Daje'");
      const [request] = (await as(gives, 'GET', '/api/guild/requests')).data.requests;
      const face = { classId: 'mage', appearance: 'female', skin: request.look?.skin, evolution: null, outfit: null, form: null };
      assert.deepEqual(request.look, on ? face : undefined);
      await as(gives, 'POST', '/api/guild/requests/give', { requestId: mine.id, count: 2 });
      const [gift] = (await as(asks, 'GET', '/api/guild/requests')).data.mine.gifts;
      assert.deepEqual([gift.name, gift.count, gift.look?.classId], ['Daje', 2, on ? 'mage' : undefined]);
    });
  });
}

test('every trial has its few words in both languages, with its count and noun on one line, and every god its wax seal', () => {
  const english = read('en/guilds').trials.kinds;
  for (const { id, short } of TRIALS.kinds) for (const words of [short, english[id].short]) assert.ok(words.includes('{count} {noun}') && !words.endsWith('.'), `${id}: ${words}`);
  for (const { id } of SHRINE.gods) assert.ok(existsSync(new URL(`../src/client/art/guild-notice/seal-${id}.png`, import.meta.url)), id);
});

describe('the Tablica in squares and notes on the page', () => {
  const page = narratorPage();
  const PATRON = { id: 'perun', name: 'Perun', text: 'Tydzień pod opieką Peruna.' };
  const chest = (gold) => ({ gold, timePoints: 10, systemPoints: 0, materials: [], goods: [] });
  const threshold = (index, more = {}) => ({ index, need: 10 * (index + 1), reached: false, claimed: false, claimedElsewhere: false, ready: false, chest: chest(100 + index), ...more });
  const bar = (thresholds, more = {}) => ({ week: '2027-01-11', points: 23, contributed: true, thresholds: TRIALS.steps.map((_, index) => threshold(index, thresholds[index])), ...more });
  // One trial of every kind: the first two done, the third shut, the rest running.
  const trialsOf = () =>
    TRIALS.kinds.map(({ id, note }, index) => ({ index, kind: id, text: `Całe słowa ${index}.`, short: `Krótko ${index}`, note: note ?? null, count: 20, progress: index < 2 ? 20 : 5, state: index < 2 ? 'done' : index === 2 ? 'locked' : 'active', lock: index === 2 ? 'Najpierw zbuduj Kowadło w obozie.' : null, ...(index % 2 && { god: 'perun' }) }));
  const how = (texts) => ({ ...texts, errors: undefined });
  const giver = (id, more) => ({ id, name: `Druh${id}`, classId: 'mage', look: { classId: 'mage', appearance: 'female', skin: 'fair', evolution: null, outfit: null, form: null }, count: 1, at: 1, thanked: false, ...more });
  const herb = { kind: 'herb', key: 'comfrey', name: 'Żywokost' };
  const request = (id, more) => ({ id, characterId: id, name: `Prosząca${id}`, classId: 'mage', look: giver(1).look, goods: herb, count: 8, given: 3, left: 5, endsAt: 1, own: false, sameAccount: false, have: 9, inChest: 0, give: 5, giveWithChest: 5, ...more });
  let trials;
  let requests;
  let state;
  let sent = [];
  let dialog;
  let kept;
  let screen;
  let mounted;
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { fetch: globalThis.fetch, content: state.content, history: globalThis.history, element: globalThis.HTMLElement };
    globalThis.window.removeEventListener = () => {};
    globalThis.HTMLElement ??= globalThis.Node;
    globalThis.history = { state: null, pushState: (_, __, hash) => (globalThis.location.hash = hash), replaceState() {}, go() {} };
    globalThis.HashChangeEvent ??= class { constructor(type) { this.type = type; } };
    globalThis.window.dispatchEvent = () => true;
    dialog = globalThis.document.createElement('dialog');
    globalThis.document.body.append(dialog);
    page.places.set('#sheet', [dialog]);
    state.content = { ...state.content, guildNotice: WORDS, guildAsk: REQUESTS.texts.ask, guildTabs: TABS, rarities: content.rarities, materials: [{ id: 'material', name: 'Materiał' }], guildBoard: { ...BOARD, places: BOARD.places.map((place) => (place.id === 'notice' ? { ...place, parts: ['notice', ...place.parts] } : place)) } };
    globalThis.fetch = async (path, options = {}) => {
      const method = options.method ?? 'GET';
      if (method === 'POST') sent.push([path, options.body ? JSON.parse(options.body) : null]);
      const answers = {
        '/api/guild/trials': () => ({ ...trials, ...(method === 'POST' && { chest: { ...chest(100), text: 'Otwarta.' }, character: state.character }) }),
        '/api/guild/requests': () => ({ ...requests, ...(method === 'POST' && { text: 'Zrobione.' }) }),
        '/api/goods/card': () => ({ goods: { kind: 'herb', description: 'Leczy rany.' } }),
      };
      const answer = Object.keys(answers).find((start) => String(path).startsWith(start));
      return new Response(JSON.stringify(answers[answer]?.() ?? {}), { status: 200 });
    };
  });
  after(() => {
    mounted?.unmount();
    globalThis.fetch = kept.fetch;
    globalThis.history = kept.history;
    state.content = kept.content;
    if (!kept.element) delete globalThis.HTMLElement;
  });
  beforeEach(() => {
    sent = [];
    dialog.replaceChildren();
    dialog.open = false;
    state.character = { id: 1, name: 'Próbna', level: 60, classLevel: 25, features: ['community'], guildTag: 'GP', tutorial: null, bag: [], herbs: [{ id: 'comfrey', count: 4 }], potions: [], minerals: [], pantry: [], scrollGoods: [], crafting: { materials: [] } };
    trials = { guild: { name: 'Gildia Próbna', tag: 'GP' }, patron: PATRON, trials: trialsOf(), day: { open: 16, soon: 2, limit: 8, finished: 2, counted: 2, later: 1 }, bar: bar({ 0: { reached: true, claimed: true }, 1: { reached: true, ready: true } }), previous: null, elsewhere: [], members: [{ id: 2, name: 'Druh', classId: 'mage', count: 9, counted: 8, own: false }, { id: 1, name: 'Próbna', classId: 'mage', count: 2, counted: 2, own: true }], rules: {}, texts: how(TRIALS.texts) };
    requests = { guild: trials.guild, requests: [request(1, { have: 0, give: 0, giveWithChest: 0 }), request(2, { have: 0, inChest: 7, give: 0, giveWithChest: 5 }), request(3)], mine: { id: 9, goods: herb, count: 5, given: 3, state: 'open', createdAt: 1, endsAt: 1, gifts: [giver(4), giver(5, { thanked: true, count: 2 })] }, nextAt: null, waiting: true, locked: false, asked: 1, known: [herb, { kind: 'potion', key: 'healing', name: 'Mikstura' }], ranking: [{ id: 2, name: 'Druh', classId: 'mage', pieces: 7, thanks: 2, own: false }], rules: { most: 10, waitHours: 8, openHours: 48, kinds: REQUESTS.kinds }, texts: how(REQUESTS.texts) };
  });

  async function open(part) {
    mounted?.unmount();
    const { mountNoticeBoard } = await import('../src/client/guild-notice-board.js');
    screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    mounted = mountNoticeBoard(screen, part);
    await settled();
    await settled();
  }
  const under = (node, name) => node.find((one) => one.classList.contains(name));
  const said = (node, name) => under(node, name).map((one) => one.textContent);
  const press = async (node, words) => {
    const button = node.find((one) => one.tagName === 'BUTTON' && one.textContent === words)[0];
    assert.ok(button, `no „${words}”`);
    button.click();
    await settled();
    await settled();
  };
  const tapNote = async (index) => {
    under(screen, 'order-note')[index].find((one) => one.classList.contains('order-open'))[0].click();
    await settled();
  };

  test('its first page: the week’s patron with the guild’s bar, and two squares with how much there is to do and their dots', async () => {
    await open('notice');
    assert.deepEqual(said(screen, 'settlement-resident-name'), ['Patron tygodnia: Perun']);
    assert.match(screen.textContent, /Tydzień pod opieką Peruna\./);
    assert.match(said(screen, 'fame-strip-head')[0], /Pasek gildii23 z 70/);
    assert.deepEqual(said(screen, 'combat-door'), ['PróbyDo zrobienia: 13', 'ProśbyDo spełnienia: 3']);
    assert.deepEqual(under(screen, 'combat-door').map((door) => [door.getAttribute('href'), under(door, 'community-dot').length]), [['#/gildia/trials', 1], ['#/gildia/requests', 1]]);
    // Nothing to do, and no patron.
    trials = { ...trials, patron: null, trials: trials.trials.map((trial) => ({ ...trial, state: 'done', lock: null })), bar: bar({}) };
    requests = { ...requests, requests: [], mine: null, asked: 0 };
    await open('notice');
    assert.deepEqual(said(screen, 'settlement-resident-name'), ['Tablica']);
    assert.match(screen.textContent, /W tym tygodniu gildia nie ma patrona/);
    assert.deepEqual(said(screen, 'combat-door'), ['PróbyNa dziś wszystkie wykonane', 'ProśbyNikt o nic nie prosi']);
    assert.equal(under(screen, 'community-dot').length, 0);
  });

  test('the Próby: a note with a picture for every trial, the running ones first, the patron’s sealed, the shut one locked', async () => {
    await open('trials');
    const notes = under(screen, 'order-note');
    assert.equal(notes.length, TRIALS.kinds.length);
    for (const note of notes) assert.equal(note.find((one) => one.tagName === 'IMG').length >= 1, true, note.textContent);
    assert.deepEqual(said(screen, 'order-name'), [...TRIALS.kinds.keys()].map((index) => `Krótko ${index}`).sort((a, b) => Number(/ [01]$/.test(a)) - Number(/ [01]$/.test(b)) || 0));
    assert.deepEqual([under(screen, 'notice-seal').length, under(screen, 'notice-note--locked').length, under(screen, 'notice-note--done').length], [7, 1, 2]);
    assert.match(notes[1].textContent, /Krótko 35 \/ 20/);
    assert.deepEqual([said(screen, 'order-place'), said(screen, 'notice-caption')], [['Jutro na tablicy pojawią się nowe próby: 2.'], ['Wykonane: 2 z 16']]);
    assert.match(screen.textContent, /ponad dzisiejszy limit wejdą na pasek w kolejnych dniach: 1\./);
    // A tap: the whole words, what counts, the patron and the way there.
    await tapNote(1);
    for (const words of [/Próba patrona/, /Całe słowa 3\./, /5 z 20/, /Liczy się to, co zrobisz od pojawienia się próby/, /Tydzień pod opieką Peruna/]) assert.match(dialog.textContent, words);
    globalThis.location.hash = '#/gildia/trials';
    await press(dialog, 'Idź');
    assert.equal(globalThis.location.hash, '#/profesje/zielarstwo');
    // The shut one says why, without a way.
    await tapNote(0);
    assert.match(dialog.textContent, /Najpierw zbuduj Kowadło w obozie\./);
    assert.equal(dialog.find((one) => one.textContent === 'Idź').length, 0);
  });

  test('„Idź” leads from every kind of trial to a screen of the game, a building of the camp or a place of the Osada', async () => {
    const app = readFileSync(new URL('../src/client/app.js', import.meta.url), 'utf8');
    const screens = [...app.matchAll(/pattern: (\/\^#.*?\$\/),/g)].map(([, pattern]) => new RegExp(pattern.slice(1, -1)));
    const places = { oboz: read('buildings'), osada: read('settlement').places };
    trials = { ...trials, trials: trials.trials.map((trial) => ({ ...trial, progress: 5, state: 'active', lock: null })) };
    await open('trials');
    for (const [index, { id }] of TRIALS.kinds.entries()) {
      await tapNote(index);
      globalThis.location.hash = '';
      await press(dialog, 'Idź');
      const { hash } = globalThis.location;
      const [, screenOf, place] = hash.match(/^#\/(\w+)(?:\/([a-z0-9-]+))?/);
      assert.ok(screens.some((pattern) => pattern.test(hash)), `${id}: ${hash}`);
      if (places[screenOf]) assert.ok(places[screenOf].some((one) => one.id === place), `${id}: ${hash}`);
    }
  });

  test('the chests: „Otwórz” opens the one to go first; the window has them all, last week’s and another guild’s, and what each holds', async () => {
    trials = { ...trials, previous: bar({ 3: { reached: true, ready: true } }, { week: '2027-01-04' }), elsewhere: [{ ...bar({ 0: { reached: true, ready: true } }), guild: { name: 'Dawna', tag: 'DW' }, thisWeek: true }] };
    await open('trials');
    assert.deepEqual(said(screen, 'fame-strip-waiting'), ['Skrzynia z zeszłego tygodnia']);
    assert.deepEqual(under(screen, 'notice-chest').map((one) => one.className.split('--')[1]), ['opened', 'ready', 'ahead', 'ahead', 'ahead', 'ahead', 'ahead']);
    await press(screen, 'Otwórz');
    assert.deepEqual(sent, [['/api/guild/trials/claim', { week: '2027-01-04', threshold: 3 }]]);
    under(screen, 'notice-strip')[0].find((one) => one.classList.contains('order-open'))[0].click();
    for (const words of [/Progi i skrzynie/, /Skrzynie z zeszłego tygodnia/, /Odbierzesz je do niedzieli, do północy\./, /Skrzynie z gildii Dawna \[DW\]/, /Wykonane próby: 23 z 70/, /Próg 7: 70 prób/, /Odebrana/]) assert.match(dialog.textContent, words);
    assert.deepEqual(said(dialog, 'guild-chest').map((one) => one.slice(0, 3)), ['103', '100', '100', '101', '102', '103', '104', '105', '106']);
    assert.equal(dialog.find((one) => one.tagName === 'BUTTON' && one.textContent === 'Otwórz').length, 3);
  });

  test('without a finished trial the bar says who gets the chests; the „Wkład tygodnia” and „Jak to działa?” open under the board', async () => {
    trials = { ...trials, bar: bar({ 0: { reached: true } }, { contributed: false }) };
    await open('trials');
    assert.deepEqual(said(screen, 'fame-strip-next'), [TRIALS.texts.contribute]);
    const [members, help] = under(screen, 'notice-way');
    members.click();
    assert.deepEqual(said(dialog, 'notice-person'), ['Druh9 prób · do paska: 8', 'Próbna2 próby']);
    assert.equal(under(dialog, 'notice-person--own').length, 1);
    help.click();
    assert.deepEqual(dialog.find((one) => one.tagName === 'B').map((one) => one.textContent.replaceAll('\u00a0', ' ')), TRIALS.texts.how.map(({ name }) => name));
    trials = { ...trials, members: [] };
    await open('trials');
    under(screen, 'notice-way')[0].click();
    assert.match(dialog.textContent, /nikt nie wykonał jeszcze próby/);
  });

  test('the Prośby: the character’s own with its gifts to thank for, then those it can give to first', async () => {
    await open('requests');
    const [own, ...others] = under(screen, 'order-note');
    assert.match(own.textContent, /Twoja prośba5\u00a0× Żywokost3 \/ 5Wisi do .*Druh41 sztukaPodziękuj/);
    assert.deepEqual(others.map((note) => under(note, 'notice-asker')[0].textContent), ['Prosząca3', 'Prosząca2', 'Prosząca1']);
    assert.deepEqual(others.map((note) => under(note, 'order-button').map((button) => [button.textContent, button.getAttribute('disabled')])), [[['Pomóż', null]], [['Pomóż', null]], [['Pomóż', '']]]);
    assert.match(others[1].textContent, /Masz: 0 \+ 7/);
    await press(own, 'Podziękuj');
    assert.deepEqual(sent.filter(([path]) => path !== '/api/chat/seen'), [['/api/guild/requests/thank', { giftId: 4 }]]);
    // Its window: every gift, and "Wycofaj" after the game asks.
    await tapNote(0);
    assert.match(dialog.textContent, /Druh41 sztukaPodziękujDruh52 sztukiPodziękowano/);
    sent = [];
    await press(dialog, 'Wycofaj');
    assert.match(dialog.textContent, /Wycofać prośbę\?/);
    await press(dialog, 'Wycofaj');
    assert.deepEqual(sent, [['/api/guild/requests/cancel', {}]]);
  });

  // The author, 28.12.2026: „Przycisk nie powinien mówić "daj x", bo to mylące, a
  // raczej "Pomóż" i wtedy otwierać kartę wyboru ile dajemy sztuk.”
  test('giving: „Pomóż” gives nothing, it opens the window, where one chooses how many before „Daj”; out of the Skrzynia Konta only after the game asks', async () => {
    await open('requests');
    sent = [];
    await press(under(screen, 'order-note')[1], 'Pomóż');
    assert.deepEqual(sent, []);
    assert.match(dialog.textContent, /ProśbaProsząca38\u00a0× ŻywokostBrakuje: 5 z 8.*Masz: 9.*−5\+Daj$/s);
    await press(dialog, '−');
    await press(dialog, '−');
    assert.deepEqual(said(dialog, 'notice-steps-count'), ['3']);
    await press(dialog, 'Daj');
    assert.deepEqual(sent, [['/api/guild/requests/give', { requestId: 3, count: 3 }]]);
    sent = [];
    await press(under(screen, 'order-note')[2], 'Pomóż');
    await press(dialog, 'Daj');
    assert.match(dialog.textContent, /Wziąć ze Skrzyni Konta\?/);
    assert.deepEqual(sent, []);
    await press(dialog, 'Weź i daj');
    assert.deepEqual(sent, [['/api/guild/requests/give', { requestId: 2, count: 5, fromChest: true }]]);
    // With none of it the window tells of the goods alone; a last piece is a number too.
    await tapNote(3);
    assert.match(dialog.textContent, /Prosząca1.*Masz: 0$/s);
    requests = { ...requests, requests: [request(4, { have: 1, give: 1, giveWithChest: 1 })] };
    await open('requests');
    await press(screen, 'Pomóż');
    assert.match(dialog.textContent, /−1\+Daj$/);
    // One of the player's own account.
    requests = { ...requests, requests: [request(7, { sameAccount: true, give: 0, giveWithChest: 0 })] };
    await open('requests');
    await tapNote(1);
    assert.match(dialog.textContent, /To postać z Twojego konta\./);
  });

  // The author, 28.12.2026: „kliknięcie danego przedmiotu powinno otwierać pełną jego
  // kartę z gry, a nie tworzymy nowe ekrany. Ogólnie klimatycznie karta Poproś gildię też
  // powinna pasować bardziej do reszty rzeczy.”
  test('„Poproś gildię”: the Plecak’s pockets and tiles with every good the server lists; a tap opens the thing’s own card, with how many, „Poproś” and the way back', async () => {
    const dish = { kind: 'pantry', key: 'borscht', name: 'Barszcz', group: 'dish' };
    const material = { kind: 'material', key: 'material:common', name: 'Materiał pospolity', rarity: 'common' };
    requests = { ...requests, mine: null, waiting: false, requests: [], known: [material, ...requests.known, dish, { kind: 'pantry', key: 'roach', name: 'Płotka', group: 'fish' }] };
    await open('requests');
    assert.match(screen.textContent, /Nikt z gildii o nic teraz nie prosi\./);
    await press(screen, 'Poproś gildię');
    // The game's own window: none of the notes' parchment.
    assert.deepEqual([under(dialog, 'order-window').length, under(dialog, 'bag-pocket').length], [0, REQUESTS.kinds.length]);
    assert.match(dialog.textContent, /^Poproś gildięWybierz, czego brakuje i ile sztuk\. Prośba zawiśnie na Tablicy, w Prośbach\./);
    // The first pocket is open, as its name under the row says.
    const [materials, herbs, potions] = under(dialog, 'bag-pocket');
    assert.deepEqual([materials, herbs, potions].map((one) => one.getAttribute('aria-label')), ['Materiały: 0', 'Zioła: 4', 'Mikstury: 0']);
    assert.deepEqual([said(dialog, 'bag-pocket-caption'), under(dialog, 'slot--bag').map((one) => one.getAttribute('aria-label'))], [['Materiały'], ['Materiał pospolity, 0 szt.']]);
    herbs.click();
    assert.deepEqual([said(dialog, 'bag-pocket-caption'), under(dialog, 'slot--bag').map((one) => one.getAttribute('aria-label'))], [['Zioła'], ['Żywokost, 4 szt.']]);
    under(dialog, 'bag-pocket').at(-1).click();
    assert.deepEqual(said(dialog, 'bag-group-title'), ['Potrawy', 'Składniki']);
    under(dialog, 'bag-pocket')[2].click();
    under(dialog, 'slot--bag')[0].click();
    await settled();
    assert.match(dialog.textContent, /^MiksturaLeczy rany\.Masz: 0Ile sztuk−1 z 10\+Wróć do listyPoproś$/);
    await press(dialog, 'Wróć do listy');
    assert.deepEqual(said(dialog, 'bag-pocket-caption'), ['Mikstury']);
    under(dialog, 'slot--bag')[0].click();
    await press(dialog, '+');
    sent = [];
    await press(dialog, 'Poproś');
    assert.deepEqual(sent, [['/api/guild/requests', { kind: 'potion', key: 'healing', count: 2 }]]);
    assert.equal(dialog.open, false);
  });

  test('where the goods are named already, as by an order or on the Kowadło, their card alone, from what is missing', async () => {
    requests = { ...requests, mine: null, waiting: false };
    const { openAskSheet } = await import('../src/client/guild-requests.js');
    openAskSheet({ kind: 'herb', key: 'comfrey', name: 'Żywokost', missing: 7 });
    await settled();
    assert.match(dialog.textContent, /^ŻywokostLeczy rany\.Masz: 4Ile sztuk−7 z 10\+AnulujPoproś$/);
    openAskSheet({ kind: 'material', rarity: 'rare', missing: 40 });
    await settled();
    assert.match(dialog.textContent, /Masz: 0Ile sztuk−10 z 10\+AnulujPoproś$/);
    // While a request of its own hangs it says so, with the way there.
    requests = { ...requests, waiting: true };
    openAskSheet({ kind: 'herb', key: 'comfrey', name: 'Żywokost', missing: 7 });
    await settled();
    assert.match(dialog.textContent, /Twoja prośba wciąż wisi na Tablicy gildii\..*Prośby Gildii$/);
  });

  test('without a request the board says when it may ask again, or from which level; the „Dobroczyńcy tygodnia” open under it', async () => {
    requests = { ...requests, mine: null, waiting: false, requests: [] };
    requests = { ...requests, nextAt: 1 };
    await open('requests');
    assert.match(screen.textContent, /Kolejną prośbę dodasz od/);
    requests = { ...requests, nextAt: null, locked: true };
    await open('requests');
    assert.ok(screen.textContent.includes(REQUESTS.texts.level));
    under(screen, 'notice-way')[0].click();
    assert.deepEqual(said(dialog, 'notice-person'), ['Druh7 sztuk · 2 podziękowania']);
  });
});
