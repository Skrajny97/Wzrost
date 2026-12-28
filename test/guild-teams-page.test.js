// The Brama Wypraw with teams on its page (guild-teams.js in src/client): the
// teams to join and why another is not for the player, the leader's answers,
// chance and sign, the vote on the way, who leaves and who is sent away, the
// boss before and after the fight, the chests that wait, and a page that
// stays still while nothing changes. On just enough of a page
// (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const { texts: mapa, teams: rules } = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8')).map;
const own = rules.texts;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
// As the server sends them (guild-teams.js teamTexts).
const texts = {
  ...Object.fromEntries(['heart', 'level', 'chronicle', 'none', 'rules', 'watch', 'won', 'lost', 'did', 'choice', 'claim', 'chestTwo', 'chestFrom', 'chestUntil', 'fight', 'guardFight', 'greatShort', 'giftAt', 'giftNext', 'giftTaken'].map((key) => [key, mapa[key]])),
  ...own,
  title: 'Brama Wypraw',
  dismissAway: own.errors.dismissAway,
  loot: { ...own.loot, title: mapa.loot },
  sunday: { ...own.sunday, ...Object.fromEntries(['text', 'won', 'lost', 'left'].map((key) => [key, own.sunday[key].m])) },
  opening: { opened: 'Skrzynia otwarta', gold: '{gold} złota', notInBag: '' },
};
const NOW = Date.now();
const HOUR = 3600000;
const hour = (ms) => new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
// A line as the page writes it, with its short words kept to the next ones.
const plain = (text) => text.replaceAll('\u00a0', ' ');

let mountGuildTeams;
let state;
let sheet;
let answers;
const saved = {};
const body = () => globalThis.document.body;
const named = (root, className) => root.find((node) => node.classList.contains(className));
const words = (root, className) => named(root, className).map((node) => plain(node.textContent));
const buttons = (root) => root.find((node) => node.tagName?.toLowerCase() === 'button');
// The words of a sheet's buttons, all but the one that closes it.
const choices = (root) => buttons(root).map((node) => node.textContent).filter(Boolean);
const press = (root, text) => {
  const [found] = buttons(root).filter((node) => node.textContent === text);
  assert.ok(found, `brak przycisku „${text}”`);
  found.click();
};
const sentTo = (path) => page.sent.filter((one) => one.path === path).map((one) => one.body);

const person = (name, classId = 'mage', over = {}) => ({ id: name.length * 7 + name.charCodeAt(0), name, level: 40, classId, appearance: 'male', skin: null, evolution: null, outfit: null, form: null, ...over });
const ME = person('Ada', 'cleric', { appearance: 'female', own: true });
const GUARD = person('Bogdan', 'warrior');
const place = (name, over = {}) => ({ heart: false, kind: 'bridge', name, guard: { id: 'wolf', name: 'Wilk' }, deeds: { guild: { name: 'Naprawić most' }, chest: { name: 'Przeszukać brzeg' } }, ...over });
const team = (id, seats, over = {}) => ({ id, leader: { name: seats.find(Boolean).name, appearance: seats.find(Boolean).appearance }, lead: seats.findIndex(Boolean), seats, levels: { from: 38, to: 44 }, done: 1, passed: false, ...over });
const view = (week = {}, rest = {}) => ({
  map: null,
  noGuild: 'stara strona',
  week: {
    key: '2027-01-11',
    day: 2,
    midnight: NOW + 5 * HOUR,
    due: NOW + 5 * HOUR,
    heartAt: NOW + 90 * HOUR,
    land: { id: 'black-bog', name: 'Czarne Bagno', board: null },
    places: ['Most', 'Bród', 'Młyn', 'Dwór'].map((name) => place(name)),
    boss: { id: 'wolf', name: 'Bazyliszek' },
    teams: [],
    heart: { today: false, over: false, hp: 1000, weaker: 0, teams: [] },
    ...week,
  },
  chests: [],
  gifts: [],
  road: { opened: 0, gifts: [] },
  holds: 'W skrzyni miejsca: 400 złota.',
  great: 'W wielkiej skrzyni: 900 złota.',
  short: false,
  texts,
  ...rest,
});
// The own team: who sits in it, and what the page knows of it besides.
const mine = (seats, over = {}) => ({ ...team(5, seats), own: true, leads: false, stop: null, lacks: [], level: 41, ...over });
const withOwn = (seats, over = {}, week = {}, rest = {}) => {
  const one = mine(seats, over);
  return view({ own: one, teams: [one], ...week }, rest);
};
const FIVE = [GUARD, ME, person('Cela'), person('Dobek', 'archer'), null];

before(async () => {
  await page.ready;
  for (const name of ['HTMLElement', 'SVGElement', 'Image', 'scrollTo']) saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.SVGElement ??= class SVGElement {};
  globalThis.document.createElementNS ??= (_, tag) => globalThis.document.createElement(tag);
  globalThis.window.removeEventListener ??= () => {};
  globalThis.scrollTo = () => {};
  globalThis.Image = function Image() {
    const image = globalThis.document.createElement('img');
    image.decode = async () => {};
    return image;
  };
  sheet = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [sheet]);
  globalThis.fetch = async (path, { method, body: sent }) => {
    page.sent.push({ method, path, body: sent ? JSON.parse(sent) : null });
    return new Response(JSON.stringify(answers[`${method} ${path}`] ?? {}), { status: 200 });
  };
  ({ mountGuildTeams } = await import('../src/client/guild-teams.js'));
  ({ state } = await import('../src/client/state.js'));
});
after(() => {
  for (const [name, value] of Object.entries(saved)) {
    if (value === undefined) delete globalThis[name];
    else Object.defineProperty(globalThis, name, value);
  }
});
beforeEach(() => {
  page.sent.length = 0;
  answers = {};
  sheet.open = false;
  sheet.replaceChildren();
  body().replaceChildren(sheet);
});

async function mounted(answer) {
  answers['GET /api/guild/map'] = answer;
  const container = globalThis.document.createElement('main');
  body().append(container);
  const teams = mountGuildTeams(container);
  await settled();
  return { container, teams };
}

test('without a team: those with a seat for the player first, each lit, the others with why', async () => {
  const mage = person('Cela');
  const archer = person('Dobek', 'archer');
  const { container, teams } = await mounted(
    view({
      teams: [
        team(1, [GUARD, person('Franka', 'cleric'), mage, archer, null], { seat: 4, shut: null, asked: false }),
        team(2, [GUARD, null, mage, null, null], { seat: 1, shut: null, asked: true, leader: { name: 'Bogdan', appearance: 'female' } }),
        team(3, [GUARD, person('Franka', 'cleric'), mage, archer, person('Ewa', 'shadow')], { seat: -1, shut: 'noSeat', asked: false }),
        team(4, [null, person('Franka', 'cleric'), mage, archer, person('Ewa', 'shadow')], { seat: -1, shut: 'noSeat', asked: false }),
        team(6, [GUARD, null, null, null, null], { seat: -1, shut: 'low', asked: false }),
        team(7, [GUARD, null, null, null, null], { seat: -1, shut: 'account', asked: false, backAt: NOW + HOUR }),
      ],
    }),
  );
  const cards = named(container, 'gteam-team');
  // The one that waits for a healer comes first, though it was made later.
  assert.deepEqual(cards.map((card) => named(card, 'gteam-chair--lit').map((seat) => named(card, 'gmap-chair').indexOf(seat))), [[1], [4]]);
  assert.deepEqual(words(cards[0], 'gteam-chair--lit'), [own.free.mine]);
  // Asked already: what comes of it, and the way back.
  assert.deepEqual(words(cards[0], 'gate-line'), [filled(own.applied, { when: own.midnight })]);
  answers['POST /api/guild/team/withdraw'] = view();
  press(cards[0], own.undo);
  await settled();
  assert.deepEqual(sentTo('/api/guild/team/withdraw'), [{ team: 2 }]);
  teams.unmount();

  const again = await mounted(view({ teams: [team(1, [GUARD, person('Franka', 'cleric'), mage, archer, null], { seat: 4, shut: null, asked: false }), team(3, [GUARD, person('Franka', 'cleric'), mage, archer, person('Ewa', 'shadow')], { seat: -1, shut: 'noSeat' }), team(4, [null, person('Franka', 'cleric'), mage, null, null], { seat: -1, shut: 'noSeat' }), team(6, [GUARD, null, null, null, null], { seat: -1, shut: 'low' }), team(7, [GUARD, null, null, null, null], { seat: -1, shut: 'account', backAt: NOW + HOUR })] }));
  const rows = named(again.container, 'gteam-others')[0];
  assert.deepEqual(words(rows, 'gteam-row-about'), [own.shut.full, own.shut.guard, own.shut.low, filled(own.back, { until: hour(NOW + HOUR) })]);
  assert.deepEqual(words(rows, 'gteam-title'), [own.others]);
  answers['POST /api/guild/team/ask'] = view({ teams: [team(1, FIVE, { seat: 4, asked: true })] });
  press(named(again.container, 'gteam-team')[0], own.apply);
  await settled();
  assert.deepEqual(sentTo('/api/guild/team/ask'), [{ team: 1 }]);
  assert.deepEqual(words(named(again.container, 'gteam-team')[0], 'quiet-button'), [own.undo]);
  assert.deepEqual(words(again.container, 'gteam-found'), [`${own.found.text}${own.found.button}`]);
  again.teams.unmount();
});

test('with no team in the guild the first one is to be made, and a small guild sees whom it lacks', async () => {
  const { container, teams } = await mounted(view());
  assert.equal(named(container, 'gteam-others').length, 0);
  assert.equal(plain(named(container, 'gteam-found')[0].children[0].textContent), own.found.first);
  answers['POST /api/guild/team/found'] = withOwn([null, ME, null, null, null], { leads: true, lacks: ['guard'], asking: [], chance: null, lead: 1, stop: 'lacks' });
  press(container, own.found.button);
  await settled();
  // Its leader now: why it does not go yet, and nobody has asked.
  assert.equal(words(container, 'gteam-part--go')[0], `${own.lacking.guard}${own.go}`);
  assert.equal(buttons(container).find((node) => node.textContent === own.go).getAttribute('disabled'), '');
  assert.equal(words(container, 'gteam-part--ask')[0], `${own.asking}${own.nobody}`);
  assert.equal(sentTo('/api/guild/team/chance').length, 0);
  teams.unmount();

  const small = { text: 'Brakuje Kleryka.', lacks: ['healer'], seats: [GUARD, null, { ...ME, classId: 'mage' }, null, null], invite: true };
  const one = await mounted(view({ small }));
  assert.equal(words(one.container, 'gteam-part--find')[0], `${own.small.title}Brakuje Kleryka.${own.small.button}`);
  assert.deepEqual(words(one.container, 'gmap-chair-name'), ['Bogdan', own.free.lacking, 'Ada', own.free.attack, own.free.attack]);
  one.teams.unmount();
  // Who may not invite has no button for it.
  const two = await mounted(view({ small: { ...small, invite: false } }));
  assert.equal(words(two.container, 'gteam-part--find')[0], `${own.small.title}Brakuje Kleryka.`);
  two.teams.unmount();
});

test('the leader answers who asks, sees the chance and gives the sign', async () => {
  const asking = [person('Ewa', 'shadow', { id: 91, className: 'Cień' }), person('Gaja', 'warrior', { id: 92, className: 'Wojowniczka', power: 1234 })];
  const leader = (over = {}, week = {}) => withOwn(FIVE, { leads: true, lead: 1, asking, chance: 40, ...over }, week);
  answers['GET /api/guild/team/chance'] = { chance: 65 };
  const { container, teams } = await mounted(leader());
  assert.deepEqual(words(container, 'gteam-line')[0], filled(own.next.guard, { name: 'Wilk', level: 41 }));
  assert.deepEqual(words(container, 'gteam-strong'), [filled(own.chance, { percent: 65 })]);
  const rows = named(container, 'gteam-ask');
  assert.deepEqual(rows.map((row) => plain(named(row, 'gteam-row-about')[0].textContent)), ['Cień · 40', `Wojowniczka · 40 · ${filled(own.power, { power: '1234' })}`]);
  answers['POST /api/guild/team/answer'] = leader({ seats: [...FIVE.slice(0, 4), asking[0]], asking: [] });
  press(rows[0], own.accept);
  await settled();
  assert.deepEqual(sentTo('/api/guild/team/answer'), [{ character: 91, accept: true }]);
  // Full now: nobody can ask, so nothing of it is there.
  assert.equal(named(container, 'gteam-part--ask').length, 0);
  assert.equal(words(container, 'gmap-chair-name').at(-1), 'Ewa');
  // The sign: the vote for its place, and a word of when it is back.
  const away = { five: 9, backAt: NOW + 4 * HOUR, level: 41, place: place('Bród', { deeds: { guild: { name: 'Naprawić most', text: 'Boss osłabnie.' }, chest: { name: 'Przeszukać brzeg', text: 'Druga skrzynia.' } } }), votes: [{ ...ME, vote: 'guild' }, { ...GUARD, vote: 'chest' }], vote: 'guild' };
  answers['POST /api/guild/team/go'] = leader({ stop: 'away', asking: [], away });
  press(container, own.go);
  await settled();
  assert.equal(sentTo('/api/guild/team/go').length, 1);
  assert.deepEqual(named(container, 'gmap-deed').map((node) => [node.getAttribute('aria-checked'), named(node, 'gmap-face').length]), [['true', 1], ['false', 1]]);
  answers['POST /api/guild/map/vote'] = leader({ stop: 'away', asking: [], away: { ...away, vote: 'chest', votes: away.votes.map((one) => ({ ...one, vote: 'chest' })) } });
  named(container, 'gmap-deed')[1].click();
  await settled();
  assert.deepEqual(sentTo('/api/guild/map/vote'), [{ five: 9, vote: 'chest' }]);
  assert.deepEqual(named(container, 'gmap-deed').map((node) => node.getAttribute('aria-checked')), ['false', 'true']);
  teams.unmount();

  // Gone today already: no sign to give, and when the next one comes.
  const today = await mounted(leader({ stop: 'wentToday', asking: [] }));
  assert.ok(!buttons(today.container).some((node) => node.textContent === own.go));
  assert.ok(words(today.container, 'gteam-part--go')[0].endsWith(own.went));
  today.teams.unmount();
});

// Since 29.12.2026 (DECISIONS.md, „Brama Wypraw: każda klasa, Wzmocnienie i Kara”).
test('with every seat for anybody no roles stand over them, and what makes the team stronger or weaker stands under it', async () => {
  const anyone = { ...texts, free: { ...texts.free, guard: 'wolne', healer: 'wolne' }, lacking: { attack: 'Za mało osób.' } };
  const seats = [person('Cela'), null, ME, null, null];
  const lines = ['Kara: −25% HP i siły ciosów.'];
  const page = (over) => withOwn(seats, { leads: true, lead: 0, asking: [], chance: 40, ...over }, { anyone: true }, { texts: anyone });
  const { container, teams } = await mounted(page({ makeup: { lines, weaker: true } }));
  assert.equal(named(container, 'gteam-roles').length, 0);
  assert.deepEqual(words(container, 'gmap-chair-name'), ['Cela', 'wolne', 'Ada', 'wolne', 'wolne']);
  const [makeup] = named(container, 'gteam-makeup');
  assert.deepEqual([words(makeup, 'gteam-line'), makeup.classList.contains('gteam-makeup--weaker')], [lines, true]);
  teams.unmount();
  // How a full team gets stronger is a hint, and one alone is told what it lacks.
  const alone = await mounted(page({ seats: [person('Cela'), null, null, null, null], lacks: ['attack'], stop: 'lacks', makeup: { lines: ['Pełna piątka może dostać Wzmocnienie.'], hint: true } }));
  assert.deepEqual([words(named(alone.container, 'gteam-makeup')[0], 'gate-line'), words(alone.container, 'gteam-line').includes('Za mało osób.')], [['Pełna piątka może dostać Wzmocnienie.'], true]);
  assert.ok(buttons(alone.container).find((node) => node.textContent === own.go).getAttribute('disabled') !== null);
  alone.teams.unmount();
  // A guild of one: the first free seat waits for somebody more.
  const small = await mounted(view({ anyone: true, small: { text: 'Do wyprawy potrzeba dwóch osób.', lacks: ['attack'], seats: [person('Cela'), null, null, null, null], invite: true } }, { texts: anyone }));
  assert.deepEqual(named(small.container, 'gmap-chair').map((node) => node.classList.contains('gteam-chair--lit')), [false, true, false, false, false]);
  small.teams.unmount();
});

test('one of the team waits for the sign and leaves only once asked; one not on the trip has no vote', async () => {
  const { container, teams } = await mounted(withOwn(FIVE, { lost: 33, leader: { name: 'Bogdan', appearance: 'male' } }));
  assert.equal(plain(named(container, 'gteam-part--wait')[0].children[0].textContent), filled(own.waits, { name: 'Bogdan', when: own.midnight }));
  assert.equal(named(container, 'gteam-part--ask').length + named(container, 'gteam-part--go').length, 0);
  assert.ok(words(container, 'gteam-lost')[0].startsWith(own.next.lost));
  press(container, own.leave);
  assert.equal(sheet.open, true);
  assert.equal(words(sheet, 'sheet-text')[0], own.leaveSure.text);
  press(sheet, own.leaveSure.stay);
  await settled();
  assert.equal(sentTo('/api/guild/team/leave').length, 0);
  answers['POST /api/guild/team/leave'] = view();
  press(container, own.leave);
  press(sheet, own.leave);
  await settled();
  assert.equal(sentTo('/api/guild/team/leave').length, 1);
  assert.equal(named(container, 'gteam-card--find').length, 1);
  teams.unmount();

  const without = await mounted(withOwn(FIVE, { stop: 'away', away: { five: 9, backAt: NOW + 2 * HOUR, level: 41, place: place('Bród'), votes: [{ ...GUARD, vote: 'guild' }] } }));
  assert.equal(named(without.container, 'gmap-deed').length, 0);
  assert.ok(words(without.container, 'gteam-part--place')[0].includes(own.way.without.split('{')[0]));
  // The five is a tap away.
  press(without.container, own.mine);
  assert.deepEqual(words(sheet, 'gmap-chair-name'), ['Bogdan', 'Ada', 'Cela', 'Dobek', own.free.attack]);
  without.teams.unmount();
});

test('the leader sends somebody away from under the face, between the trips', async () => {
  const leader = (over = {}) => withOwn(FIVE, { leads: true, lead: 1, asking: [], chance: 40, ...over });
  const { container, teams } = await mounted(leader());
  const seats = named(container, 'gteam-seat');
  seats[2].click();
  assert.deepEqual(choices(sheet), [own.profile, own.dismiss]);
  answers['POST /api/guild/team/dismiss'] = leader({ seats: [GUARD, ME, FIVE[3], null, null] });
  press(sheet, own.dismiss);
  assert.equal(words(sheet, 'sheet-text')[0], filled(own.dismissSure.text, { name: 'Cela' }));
  press(sheet, own.dismiss);
  await settled();
  assert.deepEqual(sentTo('/api/guild/team/dismiss'), [{ character: FIVE[2].id }]);
  // The own face: the way out, and who leads then.
  named(container, 'gteam-seat')[1].click();
  assert.equal(words(sheet, 'sheet-text')[0], `${own.leaveSure.leader} ${own.leaveSure.text}`);
  teams.unmount();
  const away = await mounted(leader({ stop: 'away', away: { five: 9, backAt: NOW + 2 * HOUR, level: 41, place: place('Bród'), votes: [] } }));
  press(away.container, own.mine);
  named(sheet, 'gteam-seat')[2].click();
  assert.deepEqual(choices(sheet), [own.profile]);
  assert.equal(words(sheet, 'gate-line')[0], own.errors.dismissAway);
  away.teams.unmount();
});

test('with the road passed the boss, and how each team stands, the own one first', async () => {
  const others = [team(1, [GUARD, null, null, null, null]), team(2, [GUARD, null, null, null, null], { done: 2 }), team(3, [GUARD, null, null, null, null], { backAt: NOW + HOUR })];
  const passed = (heart, over = {}) => {
    const one = mine(FIVE, { passed: true, stop: 'passed', done: 4, ...over });
    return view({ own: one, teams: [...others, one], heart: { today: false, over: false, hp: 5000, weaker: 18, teams: [{ id: 1, state: 'late' }, { id: 2, state: 'road' }, { id: 3, state: 'away' }, { id: 5, state: 'ready' }], ...heart }, heartAt: NOW + 3 * HOUR });
  };
  const { container, teams } = await mounted(passed({}));
  const { sunday } = texts;
  assert.equal(words(container, 'gteam-strong')[0], filled(sunday.later, { heartHour: hour(NOW + 3 * HOUR) }));
  assert.equal(words(container, 'gteam-part--boss')[0].endsWith(filled(sunday.weaker, { percent: 18 })), true);
  assert.deepEqual(words(container, 'gteam-row-about'), [sunday.states.ready, filled(own.back, { until: hour(NOW + HOUR) }), filled(own.passed, { done: 2, all: 4 }), sunday.states.late]);
  teams.unmount();
  const today = await mounted(passed({ today: true }));
  assert.match(words(today.container, 'gteam-strong')[0], /^Walka dziś o \d\d:\d\d, za 3 h/);
  today.teams.unmount();
  // Not there in time: the same page says so, without the promise.
  const late = await mounted(passed({ today: true, over: true, teams: [{ id: 5, state: 'late' }] }, { passed: false, done: 2, stop: 'closed' }));
  assert.ok(words(late.container, 'gteam-part--when')[0].endsWith(sunday.missed));
  late.teams.unmount();
});

test('after the fight: the reward to draw, then as drawn, the great chest and the parts of the teams', async () => {
  const parts = [
    { id: 1, leader: 'Bogdan', own: false, percent: 25, seats: [GUARD, null, null, null, null] },
    { id: 5, leader: 'Ada', own: true, percent: 41, seats: FIVE, five: 9 },
    { id: 2, leader: 'Cela', own: false, percent: 34, seats: [GUARD, null, null, null, null] },
  ];
  const chests = [{ five: 9, place: 999, name: 'Serce mapy', reward: true, until: NOW }, { great: true, week: '2027-01-11', name: 'Wielka skrzynia', until: NOW }, { five: 4, place: 1050, name: 'Bród', second: true, until: NOW }];
  const won = (over = {}, rest = {}) => withOwn(FIVE, { passed: true }, { result: { won: true, left: 0, teams: parts, five: 9, drawn: false, item: null, ...over }, heart: undefined }, rest);
  const { container, teams } = await mounted(won({}, { chests }));
  const { sunday } = texts;
  assert.equal(words(container, 'gate-name')[0], filled(sunday.won, { boss: 'Bazyliszek' }));
  // The own team first, then by what each took; the bar in the same order.
  assert.deepEqual(words(container, 'gteam-percent'), ['41%', '34%', '25%']);
  assert.deepEqual(words(named(container, 'gteam-part--teams')[0], 'gteam-whose-name'), [own.mine, 'Cela', 'Bogdan']);
  // Of the chests the place's stands over the page, the two of the fight in it.
  assert.deepEqual(named(container, 'gteam-chests').flatMap((node) => words(node, 'gteam-line')), ['Dwie skrzynie: Bród']);
  const item = { base: 'lysiec-cross', name: 'Krzyż Świętokrzyski', color: '#e0a03c', rarityName: 'legendarny', slotName: 'Broń', level: 41 };
  answers['POST /api/guild/map/claim'] = { ...won({ drawn: true, item }, { chests: chests.slice(1) }), chest: { items: [], materials: [], gold: 0, gifts: [] }, character: state.character };
  press(container, sunday.draw);
  await settled();
  assert.deepEqual(sentTo('/api/guild/map/claim'), [{ five: 9 }]);
  assert.deepEqual(words(container, 'item-meta'), ['legendarny · broń · poz. 41']);
  assert.ok(!buttons(container).some((node) => node.textContent === sunday.draw));
  teams.unmount();

  const lost = await mounted(withOwn(FIVE, { passed: true }, { result: { won: false, left: 14, teams: parts.map((one) => ({ ...one, percent: one.percent - 5 })), five: 9 }, heart: undefined }));
  assert.equal(words(lost.container, 'gate-name')[0], filled(sunday.lost, { boss: 'Bazyliszek' }));
  assert.equal(words(lost.container, 'gteam-part--reward')[0].endsWith(filled(sunday.left, { percent: 14 })), true);
  assert.equal(named(lost.container, 'gteam-share--left').length, 1);
  lost.teams.unmount();
  const nobody = await mounted(withOwn(FIVE, {}, { result: { won: false, left: 100, teams: [] }, heart: undefined }));
  assert.equal(words(nobody.container, 'gteam-part--reward')[0], `${sunday.nobody}${sunday.nobodyText}`);
  assert.equal(named(nobody.container, 'gteam-part--teams').length, 0);
  nobody.teams.unmount();
});

test('the page asked anew stays as it is while nothing changes, and without a guild its chests still open', async () => {
  answers['GET /api/guild/team/chance'] = { chance: 65 };
  const { container, teams } = await mounted(withOwn(FIVE, { leads: true, lead: 1, asking: [], chance: null }));
  const [before_] = named(container, 'gteam-page');
  // Another look, as each minute: the same but for the chance, counted since.
  answers['POST /api/guild/team/withdraw'] = withOwn(FIVE, { leads: true, lead: 1, asking: [], chance: 65 });
  answers['POST /api/guild/team/go'] = withOwn(FIVE, { leads: true, lead: 1, asking: [], chance: 65 });
  press(container, own.go);
  await settled();
  assert.equal(named(container, 'gteam-page')[0], before_);
  teams.unmount();

  const outside = await mounted({ ...view(), week: null, noGuild: 'Dołącz do gildii.', chests: [{ great: true, week: '2027-01-04', name: 'Wielka skrzynia z zeszłego tygodnia', until: NOW + 90 * HOUR }] });
  assert.ok(plain(outside.container.textContent).includes('Dołącz do gildii.'));
  assert.deepEqual(words(outside.container, 'gteam-line'), ['Wielka skrzynia z zeszłego tygodnia']);
  answers['POST /api/guild/map/claim'] = { ...view(), week: null, noGuild: 'Dołącz do gildii.', chests: [], chest: { items: [], materials: [], gold: 5, gifts: [] }, character: state.character };
  press(outside.container, texts.claim);
  await settled();
  assert.deepEqual(sentTo('/api/guild/map/claim'), [{ week: '2027-01-04' }]);
  outside.teams.unmount();
});
