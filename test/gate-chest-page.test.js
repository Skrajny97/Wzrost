// The chests of the Gildia opened on their pages (guild-chest-open.js,
// gate-chest-fx.js in src/client): the Brama Wypraw's (guild-gate.js), a
// threshold's of the Próby Gildii (guild-trials.js), the Skrzynia Sławy
// (guild-fame-chest.js), the Bestia Gildii's (guild-beast.js) and those of
// the Podbój's holds (guild-conquest.js). The server's answer first, then its opening, which
// a tap ends at once and which leaves nothing behind it; with "Oszczędne
// animacje", with none, on a page out of sight or without its pictures the
// sheet stands at once with the open chest; and a refusal opens nothing. On
// just enough of a page (helpers/narrator-page.js), which moves nothing: the
// motion itself was looked at frame by frame.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const guilds = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8'));
const { texts } = guilds.gate;
const WEEK = '2026-12-21';
const ITEM = { id: 7, name: 'Gończe Berło', rarity: 'legendary', rarityName: 'legendarny', color: '#e0a03c' };
const NAMES = ['Błędnica', 'Indryk', 'Światogór', 'Topielica', 'Obłocznik', 'Strzyga', 'Nocny Łowczy'];

const chestOf = (boss, rest = {}) => ({ week: WEEK, stage: 10 + boss, boss, gate: true, weekly: boss === 7, monsterId: 'wolf', name: NAMES[boss - 1], title: `Skrzynia: ${NAMES[boss - 1]}`, until: 0, ...rest });
const view = (chests) => ({
  gate: { week: WEEK, day: 6, midnight: 0, starts: 0, bosses: NAMES.map((name, index) => ({ stage: index + 1, name, monsterId: 'wolf', state: 'fallen', standing: false, weekly: index === 6, fallenBy: 'Ala' })) },
  attacks: { left: 0, perDay: 3 },
  strike: null,
  contribution: [],
  chests,
  texts,
});

let mountGuildGate;
let mountGuildTrials;
let guildFameStrip;
let mountGuildBeast;
let mountConquest;
// What the server says to each GET of a page.
const pages = new Map();
let motion;
let sheet;
let answer;
let load;
const saved = {};
const body = () => globalThis.document.body;
const named = (root, className) => root.find((node) => node.classList.contains(className));
const stages = () => named(body(), 'gate-stage');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

before(async () => {
  await page.ready;
  for (const name of ['HTMLElement', 'Image', 'SVGElement']) saved[name] = globalThis[name];
  globalThis.HTMLElement = globalThis.Node;
  globalThis.Node.prototype.removeAttribute ??= function removeAttribute(name) {
    delete this.attributes[name];
  };
  globalThis.SVGElement = class SVGElement {};
  globalThis.window.removeEventListener ??= () => {};
  const { createElement } = globalThis.document;
  // A canvas that takes all that is drawn on it, and a chest's picture that
  // comes once the test lets it.
  const drawn = () => new Proxy(function pen() {}, { get: (pen, name) => (name === Symbol.toPrimitive ? () => 0 : drawn()), set: () => true, apply: () => drawn() });
  globalThis.document.createElement = (tag) => {
    const node = createElement(tag);
    if (tag === 'canvas') node.getContext = drawn;
    return node;
  };
  globalThis.Image = function Image() {
    const image = createElement('img');
    image.decode = () => load;
    return image;
  };
  sheet = createElement('dialog');
  page.places.set('#sheet', [sheet]);
  page.state.content = { ...page.state.content, gameFx: true };
  globalThis.fetch = async (path, { method, body: sent }) => {
    page.sent.push({ method, path, body: sent ? JSON.parse(sent) : null });
    // The page asks for its dots after it.
    if (!path.endsWith('/claim')) return new Response(JSON.stringify(pages.get(path) ?? {}), { status: 200 });
    return new Response(JSON.stringify(answer.data), { status: answer.status });
  };
  ({ mountGuildGate } = await import('../src/client/guild-gate.js'));
  ({ mountGuildTrials } = await import('../src/client/guild-trials.js'));
  ({ guildFameStrip } = await import('../src/client/guild-fame-chest.js'));
  ({ mountGuildBeast } = await import('../src/client/guild-beast.js'));
  ({ mountConquest } = await import('../src/client/guild-conquest.js'));
  motion = await import('../src/client/motion.js');
});
after(() => {
  for (const [name, value] of Object.entries(saved)) {
    if (value === undefined) delete globalThis[name];
    else globalThis[name] = value;
  }
});
beforeEach(() => {
  page.sent.length = 0;
  sheet.open = false;
  sheet.replaceChildren();
  sheet.className = 'sheet';
  body().replaceChildren(sheet);
  globalThis.document.hidden = false;
});

let simple = false;
const characterWith = (item) => ({ simpleMode: simple, bag: item ? [item] : [], equipment: {}, crafting: { materials: [] }, features: [], tutorial: null, position: null, serverTime: Date.now() });

// The page with these chests waiting, `chest` opened by its button, and the
// server's answer to it with `item` in it or none.
async function open(chest, { item = null, status = 200 } = {}) {
  const held = { week: chest.week, stage: chest.stage, gold: 1636, item, materials: [], goods: [], weekly: chest.weekly };
  answer = { status, data: status === 200 ? { ...view([]), chest: held, character: characterWith(item) } : { error: { code: 'claimed', message: 'Ta skrzynia jest już otwarta.' } } };
  const container = globalThis.document.createElement('main');
  body().append(container);
  const mounted = mountGuildGate(container, view([chest]));
  await settled();
  named(container, 'gate-button')[0].click();
  return mounted;
}
const shown = () => ({
  picture: named(sheet, 'gate-opened').map((image) => image.getAttribute('src')),
  gold: named(sheet, 'gate-gold-count').map((node) => node.textContent),
  item: named(sheet, 'gate-item').map((node) => node.textContent),
});
const DAY = { picture: ['/art/gate/chest-open.png'], gold: ['1636 złota'], item: [] };

test('before its pictures have come, the sheet stands at once with the open chest', async () => {
  motion.setMotion('on');
  let come;
  load = new Promise((resolve) => (come = resolve));
  const mounted = await open(chestOf(1));
  await settled();
  assert.deepEqual(page.sent.filter((one) => one.path.endsWith('/claim')).map((one) => one.body), [{ week: WEEK, stage: 11 }]);
  assert.equal(sheet.open, true);
  assert.equal(stages().length, 0);
  assert.deepEqual(shown(), DAY);
  come();
  await settled();
  mounted.unmount();
});

test('the opening plays over the sheet once the answer is here, a tap ends it, and nothing of it is left', async () => {
  const mounted = await open(chestOf(1));
  // Nothing before the answer.
  assert.equal(stages().length, 0);
  assert.equal(sheet.open, false);
  await settled();
  assert.equal(stages().length, 1);
  assert.equal(stages()[0].open, true);
  assert.equal(sheet.open, true);
  assert.equal(sheet.classList.contains('sheet--dusk'), true);
  await wait(500);
  assert.equal(stages().length, 1);
  stages()[0].click();
  await settled();
  assert.equal(stages().length, 0);
  assert.equal(sheet.classList.contains('sheet--dusk'), false);
  assert.deepEqual(shown(), DAY);
  mounted.unmount();
});

test('left alone it ends by itself, the next one in a row in under a second and a half', async () => {
  const mounted = await open(chestOf(2));
  await settled();
  assert.equal(stages().length, 1);
  await wait(1500);
  assert.equal(stages().length, 0);
  assert.equal(sheet.open, true);
  assert.deepEqual(shown(), DAY);
  mounted.unmount();
});

// In the graphics' memory the coins, drawn on it one by one in each frame,
// made WebKit on Linux fall in the middle of the opening (gate-chest-fx.js
// createSpray). A context keeps the settings of its first getContext.
test("the coins fly on a canvas of the page's own memory, not of the graphics'", async () => {
  const { createElement } = globalThis.document;
  const settings = new Map();
  globalThis.document.createElement = (tag) => {
    const node = createElement(tag);
    if (tag !== 'canvas') return node;
    const { getContext } = node;
    node.getContext = (kind, how) => {
      if (!settings.has(node)) settings.set(node, how);
      return getContext(kind, how);
    };
    return node;
  };
  try {
    const mounted = await open(chestOf(7));
    await settled();
    await wait(500);
    const [spray, ...more] = named(body(), 'gate-stage-spray');
    assert.ok(spray);
    assert.equal(more.length, 0);
    assert.equal(settings.get(spray)?.willReadFrequently, true);
    stages()[0].click();
    await settled();
    mounted.unmount();
  } finally {
    globalThis.document.createElement = createElement;
  }
});

test('the Nemezis has a chest of her own, with the item and its name in the sheet', async () => {
  load = Promise.resolve();
  const mounted = await open(chestOf(7), { item: ITEM });
  await settled();
  assert.equal(stages().length, 1);
  const pictures = stages()[0].find((node) => node.tagName === 'IMG').map((image) => image.src ?? image.getAttribute('src'));
  assert.ok(!pictures.some((src) => src?.includes('/chest-')), `${pictures}`);
  stages()[0].click();
  await settled();
  assert.deepEqual(shown(), { picture: ['/art/gate/nemesis-open.png'], gold: ['1636 złota'], item: ['Gończe Berło'] });
  mounted.unmount();
});

// The coordinator, 24.12.2026: the sparks of the pet and of the title flew
// from the corner of the screen, as their places were measured once the card
// had been made larger for its entrance.
test('everything on the card of a round number is measured before anything moves', async () => {
  const { openGuildChest } = await import('../src/client/guild-chest-open.js');
  const { prototype } = globalThis.Node;
  const { getBoundingClientRect, animate } = prototype;
  const measured = [];
  let moving = false;
  prototype.getBoundingClientRect = function box(...args) {
    if (named(body(), 'gate-round')[0]?.find((node) => node === this).length > 0) measured.push(moving);
    return getBoundingClientRect?.apply(this, args) ?? { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  };
  prototype.animate = function moved() {
    moving = true;
    return { ready: Promise.resolve(), finished: new Promise(() => {}), startTime: 0, finish() {}, cancel() {} };
  };
  try {
    const gift = { ...ITEM, id: 8, name: 'Zaćmiona Księga' };
    const held = { gold: 900, item: ITEM, more: [], materials: [], goods: [], gifts: [{ id: 'aura-expedition', kind: 'aura', name: 'Aura Wypraw' }], round: { chests: 50, item: 8, titles: ['Strażniczka Bramy'] } };
    openGuildChest({ line: 'Wielka skrzynia', held, character: { ...characterWith(ITEM), bag: [ITEM, gift] }, chest: 'week', words: { opened: 'Skrzynia otwarta', gold: '{gold} złota', notInBag: '', gift: 'Nowa ozdoba: {name}', round: 'To Twoja {chests}. wielka skrzynia!', title: 'Nowy tytuł: {title}' } });
    await settled();
    await settled();
    assert.equal(stages().length, 1);
    assert.ok(moving);
    // The card, the pictures of the ornament and of the title.
    assert.ok(measured.length >= 3, `${measured.length}`);
    assert.ok(measured.every((late) => !late), `${measured}`);
    stages()[0].click();
    await settled();
  } finally {
    Object.assign(prototype, { getBoundingClientRect, animate });
    if (!animate) delete prototype.animate;
    if (!getBoundingClientRect) delete prototype.getBoundingClientRect;
  }
});

test('in the simplified mode a chest says the Moc of its item under its name, and by how much it is better', async () => {
  load = Promise.resolve();
  motion.setMotion('off');
  const item = { ...ITEM, power: { now: 1000, item: 276, change: 89, worn: 187 } };
  const line = () => named(sheet, 'item-power').map((node) => node.textContent);
  const plain = await open(chestOf(7), { item });
  await settled();
  assert.deepEqual(line(), []);
  plain.unmount();
  simple = true;
  const mounted = await open(chestOf(7), { item });
  await settled();
  assert.deepEqual(line(), ['Moc przedmiotu: 276 +89']);
  assert.deepEqual(shown().item, [ITEM.name]);
  simple = false;
  mounted.unmount();
  motion.setMotion('on');
});

test('the other half of a chest opened before says so, and opens as the others do', async () => {
  const half = chestOf(2, { half: true, title: 'Druga połowa: Wtorek, Indryk' });
  const mounted = await open(half);
  await settled();
  assert.equal(stages().length, 1);
  stages()[0].click();
  await settled();
  assert.equal(named(sheet, 'sheet-text')[0].textContent, 'Druga połowa: Wtorek, Indryk');
  assert.deepEqual(shown(), DAY);
  mounted.unmount();
  const container = globalThis.document.createElement('main');
  const again = mountGuildGate(container, view([half]));
  await settled();
  assert.equal(named(container, 'gate-line')[0].textContent, 'Druga połowa skrzyni czeka na Ciebie.');
  again.unmount();
});

test('a chest of another guild\'s boss, where this guild\'s own still stands, is among „Skrzynie”', async () => {
  const chest = chestOf(3, { half: true, title: 'Druga połowa: Środa, Światogór' });
  const here = view([chest]);
  Object.assign(here.gate, { day: 2, midnight: Date.now() + 3600000 });
  Object.assign(here.gate.bosses[2], { state: 'today', standing: true, hp: 5, maxHp: 10 });
  const container = globalThis.document.createElement('main');
  body().append(container);
  const mounted = mountGuildGate(container, here);
  await settled();
  // The boss keeps its place, and its button is the fight's.
  assert.equal(named(container, 'gate-button')[0].textContent, texts.fight);
  const tool = container.find((node) => node.getAttribute?.('data-tool') === 'chests')[0];
  tool.click();
  assert.equal(named(sheet, 'expedition-chest-name').map((node) => node.textContent).join(), chest.title);
  mounted.unmount();
});

test('economical animations, none, and a page out of sight: the open chest at once', async () => {
  for (const choice of ['saving', 'off', 'hidden']) {
    if (choice === 'hidden') globalThis.document.hidden = true;
    motion.setMotion(choice === 'hidden' ? 'on' : choice);
    sheet.open = false;
    const mounted = await open(chestOf(1));
    await settled();
    assert.equal(stages().length, 0, choice);
    assert.equal(sheet.open, true, choice);
    assert.deepEqual(shown(), DAY, choice);
    mounted.unmount();
  }
  motion.setMotion('on');
});

test('a chest that could not be opened: no opening and no sheet', async () => {
  const mounted = await open(chestOf(1), { status: 409 });
  await settled();
  assert.equal(stages().length, 0);
  assert.equal(sheet.open, false);
  assert.equal(page.toastBox.textContent.includes('Ta skrzynia jest już otwarta.'), true);
  mounted.unmount();
});

// What the sheet shows in its slots: each one's words for a screen reader.
const slots = () => named(sheet, 'slot').map((slot) => slot.getAttribute('aria-label'));
const HIDE = { key: 'wolf-hide:epic', materialId: 'wolf-hide', name: 'Skóra wilka', label: 'skóra wilka', color: '#a87fd6', rarity: 'epic', rarityName: 'epicki', count: 3 };
const CARP = { kind: 'fish', id: 'carp', name: 'Karp', count: 2 };

test("a threshold's chest of the Próby Gildii opens the same way, with its Punkty Czasu and Punkty Systemu among what it held", async () => {
  const bar = (claimed) => ({ week: WEEK, points: 14, contributed: true, thresholds: [{ index: 6, need: 14, reached: true, contributed: true, claimed, ready: !claimed, chest: { gold: 3564, timePoints: 60, systemPoints: 10, materials: [HIDE], goods: [CARP] } }] });
  const board = (claimed) => ({ guild: { name: 'Strażnicy', tag: 'SG' }, bar: bar(claimed), previous: null, elsewhere: [], trials: [], members: [], day: { later: 0, soon: 0 }, patron: null, texts: guilds.trials.texts });
  pages.set('/api/guild/trials', board(false));
  const container = globalThis.document.createElement('main');
  body().append(container);
  const mounted = mountGuildTrials(container);
  await settled();
  answer = { status: 200, data: { ...board(true), chest: { gold: 3564, timePoints: 60, systemPoints: 10, materials: [HIDE], goods: [CARP], text: 'Skrzynia otwarta: …' }, character: characterWith(null) } };
  page.toastBox.replaceChildren();
  container.find((node) => node.tagName === 'BUTTON' && node.textContent === guilds.trials.texts.open)[0].click();
  await settled();
  assert.deepEqual(page.sent.filter((one) => one.path.endsWith('/claim')).map((one) => [one.path, one.body]), [['/api/guild/trials/claim', { week: WEEK, threshold: 6 }]]);
  assert.equal(stages().length, 1);
  assert.equal(sheet.open, true);
  assert.equal(named(sheet, 'sheet-text')[0].textContent, 'Próg 7: 14 prób');
  assert.deepEqual(shown().picture, DAY.picture);
  assert.deepEqual(slots(), ['Skóra wilka, epicki, 3', 'Karp, 2', 'Punkty Czasu, 60', 'Punkty Systemu, 10']);
  // Everything is in the sheet, so no message says it again over it.
  assert.equal(page.toastBox.textContent, '');
  stages()[0].click();
  await settled();
  assert.equal(stages().length, 0);
  assert.match(shown().gold[0], /^3\s?564 złota$/);
  // The page under it has the chest taken.
  assert.equal(container.find((node) => node.tagName === 'BUTTON' && node.textContent === guilds.trials.texts.open).length, 0);
  mounted.unmount();
});

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const FAME_TIERS = guilds.fameChest.tiers.map((tier, index) => ({ id: tier.id, roman: ROMAN[index], golden: tier.golden === true, fame: tier.fame, points: tier.points, contents: tier.contents }));

test('the Skrzynia Sławy opens in place of its sheet, its item last; from the fifth tier on the chest is a golden one', async () => {
  const strip = (state) => ({ guild: null, guildFame: 0, tiers: FAME_TIERS, reached: null, next: null, low: false, parts: [], last: { week: WEEK, state, tier: { id: '5', roman: 'V', golden: true }, text: 'Skrzynia czeka.' }, texts: guilds.fameChest.texts });
  pages.set('/api/guild/fame-chest', strip('ready'));
  const place = guildFameStrip();
  body().append(place);
  await settled();
  place.click();
  assert.equal(sheet.open, true);
  answer = { status: 200, data: { ...strip('opened'), chest: { week: WEEK, tier: { id: '5', roman: 'V', golden: true }, gold: 23760, points: 75, materials: [HIDE], item: { id: ITEM.id }, goods: [], text: '…' }, character: characterWith(ITEM) } };
  named(sheet, 'fame-sheet-claim')[0].click();
  await settled();
  assert.equal(stages().length, 1);
  // The page was dark under its sheet already.
  assert.equal(sheet.classList.contains('sheet--dusk'), false);
  stages()[0].click();
  await settled();
  assert.deepEqual(shown().item, [ITEM.name]);
  assert.deepEqual(shown().picture, ['/art/gate/fame-open.png']);
  assert.equal(named(sheet, 'sheet-text')[0].textContent, 'Skrzynia Sławy. Próg V');
  assert.deepEqual(slots(), ['Gończe Berło, legendarny', 'Skóra wilka, epicki, 3', 'Punkty Systemu, 75']);
  assert.equal(named(place, 'fame-strip-waiting').length, 0);
  // A tier under it: the ordinary chest.
  const lower = (state) => ({ ...strip(state), last: { week: WEEK, state, tier: { id: '4', roman: 'IV', golden: false }, text: 'Skrzynia czeka.' } });
  pages.set('/api/guild/fame-chest', lower('ready'));
  const other = guildFameStrip();
  body().append(other);
  await settled();
  other.click();
  answer = { status: 200, data: { ...lower('opened'), chest: { week: WEEK, tier: { id: '4', roman: 'IV', golden: false }, gold: 9000, points: 40, materials: [HIDE], item: null, goods: [], text: '…' }, character: characterWith(null) } };
  named(sheet, 'fame-sheet-claim')[0].click();
  await settled();
  stages()[0].click();
  await settled();
  assert.deepEqual(shown().picture, DAY.picture);
});

// More tiers than fit a phone (DECISIONS.md, „Więcej progów Skrzyni Sławy”).
test("the strip marks five tiers, the next one at the bar's end, and the sheet has the tier reached and the next two, all of them at a tap", async () => {
  const { allTiers, fewerTiers } = guilds.fameChest.texts;
  const seen = async (guildFame) => {
    const reached = FAME_TIERS.filter((tier) => guildFame >= tier.fame).at(-1)?.id ?? null;
    pages.set('/api/guild/fame-chest', { guild: null, guildFame, tiers: FAME_TIERS, reached, next: null, low: false, parts: [], last: null, texts: guilds.fameChest.texts });
    const place = guildFameStrip();
    body().append(place);
    await settled();
    place.click();
    const rows = () => named(sheet, 'fame-tier-roman').map((node) => node.textContent).join(' ');
    const [more] = named(sheet, 'fame-tiers-more');
    const short = rows();
    assert.deepEqual([more.textContent, more.getAttribute('aria-expanded')], [allTiers, 'false']);
    more.click();
    assert.equal(rows(), ROMAN.join(' '));
    assert.deepEqual([more.textContent, more.getAttribute('aria-expanded')], [fewerTiers, 'true']);
    more.click();
    assert.equal(rows(), short);
    return { marks: named(place, 'fame-strip-mark').map((node) => node.textContent).join(' '), bar: named(place, 'fame-strip-fill')[0].style.width, rows: short };
  };
  // Up to the fourth tier the bar is as it was before the new ones.
  assert.deepEqual(await seen(0), { marks: 'I II III IV V', bar: '0.00%', rows: 'I II III' });
  assert.deepEqual(await seen(750), { marks: 'I II III IV V', bar: '70.00%', rows: 'III IV V' });
  assert.deepEqual(await seen(1500), { marks: 'I II III IV V', bar: '90.00%', rows: 'IV V VI' });
  // From the fifth on it goes on by one with each.
  assert.deepEqual(await seen(2000), { marks: 'II III IV V VI', bar: '80.00%', rows: 'V VI VII' });
  assert.deepEqual(await seen(4500), { marks: 'IV V VI VII VIII', bar: '90.00%', rows: 'VII VIII IX' });
  assert.deepEqual(await seen(6000), { marks: 'VI VII VIII IX X', bar: '80.00%', rows: 'VIII IX X' });
  assert.deepEqual(await seen(9000), { marks: 'VI VII VIII IX X', bar: '100.00%', rows: 'VIII IX X' });
});

// A button of a page by its words.
const button = (root, text) => root.find((node) => node.tagName === 'BUTTON' && node.textContent === text);

test("the Bestia's chest opens the same way, with no gold in it: the sheet says which week's it was, and what it held stays on the card", async () => {
  const beast = { beast: null, attacks: { left: 0, perDay: 3 }, contribution: [], own: { damage: 0, hits: 0 }, strike: null, texts: guilds.beast.texts };
  const waiting = [
    { week: '2026-12-14', fallen: true, share: 100, item: true, until: Date.UTC(2026, 11, 28) },
    { week: '2026-12-07', fallen: false, share: 62, item: false, until: Date.UTC(2026, 11, 28) },
  ];
  pages.set('/api/guild/beast', { ...beast, chests: waiting });
  const container = globalThis.document.createElement('main');
  body().append(container);
  const mounted = mountGuildBeast(container);
  await settled();
  page.toastBox.replaceChildren();
  const held = { week: '2026-12-14', item: { id: ITEM.id, name: ITEM.name, rarity: ITEM.rarity, color: ITEM.color }, materials: [HIDE], goods: [CARP], text: 'Skrzynia Bestii otwarta. W środku: Gończe Berło.' };
  answer = { status: 200, data: { ...beast, chests: waiting.slice(1), chest: held, character: characterWith(ITEM) } };
  button(container, guilds.beast.texts.open)[0].click();
  await settled();
  assert.equal(stages().length, 1);
  assert.equal(named(container, 'guild-beast-opened').length, 0);
  stages()[0].click();
  await settled();
  assert.deepEqual(shown(), { picture: DAY.picture, gold: [], item: [ITEM.name] });
  assert.equal(named(sheet, 'gate-gold').length, 0);
  assert.equal(named(sheet, 'sheet-text')[0].textContent, 'Tydzień 14.12–20.12: bestia padła');
  assert.deepEqual(slots(), ['Gończe Berło, legendarny', 'Skóra wilka, epicki, 3', 'Karp, 2']);
  assert.equal(page.toastBox.textContent, '');
  assert.deepEqual(named(container, 'guild-beast-opened').map((node) => node.textContent), [held.text]);
  assert.equal(named(container, 'slot').length, 3);
  // The one still waiting says how much of the bar the guild took.
  answer = { status: 200, data: { ...beast, chests: [], chest: { ...held, week: '2026-12-07', item: null, goods: [], text: 'Skrzynia Bestii otwarta. W środku: 3 × skóra wilka.' }, character: characterWith(null) } };
  button(container, guilds.beast.texts.open)[0].click();
  await settled();
  stages()[0]?.click();
  await settled();
  assert.equal(named(sheet, 'sheet-text')[0].textContent, 'Tydzień 7.12–13.12: gildia zbiła 62% paska');
  assert.deepEqual(slots(), ['Skóra wilka, epicki, 3']);
  mounted.unmount();
});

test('a chest of the Podbój opens the same way, with the words of what its loot came from and each kind of goods; one with too little in it waits', async () => {
  const { conquest } = guilds;
  page.state.content = { ...page.state.content, animations: { dayParts: [] }, conquest: { ...conquest, defenderBars: false, shares: { taking: 6, hour: 0.75, attack: 2, least: 6 } } };
  const loot = Object.fromEntries(conquest.kinds.map((kind) => [kind.id, { hourly: [], bonus: [], known: [] }]));
  const board = (chests) => ({ level: 60, guild: null, attacks: { left: 0, perDay: 3 }, takings: { left: 2, perDay: 3, kinds: ['mine'] }, strike: null, territories: [], loot, chests });
  const waiting = [
    { id: 4, kind: 'mine', name: 'Kopalnia', loot: 28, ready: true, takings: 1, hours: 24, attacks: 2, bonus: true },
    { id: 5, kind: 'altar', name: 'Ołtarz Pradawnych', loot: 6.3, ready: true, takings: 1, hours: 0.4, attacks: 0, bonus: false },
    { id: 9, kind: 'lake', name: 'Jezioro', loot: 2, ready: false, takings: 0, hours: 0, attacks: 1, bonus: false },
  ];
  pages.set('/api/guild/conquest', { conquest: board(waiting) });
  const container = globalThis.document.createElement('main');
  body().append(container);
  const mounted = mountConquest(container);
  await settled();
  page.toastBox.replaceChildren();
  // What each came from; the Jezioro's has a third of what opens it, and no button.
  const chests = () => named(container, 'conquest-chest').map((node) => [named(node, 'conquest-chest-line')[0].textContent, named(node, 'conquest-chest-from')[0].textContent.replaceAll('\u00a0', ' '), button(node, conquest.texts.chestOpen).length, named(node, 'conquest-chest-wait').map((one) => one.textContent)]);
  assert.deepEqual(chests(), [['Kopalnia', 'zdobycie, 24 h władania, 2 ataki', 1, []], ['Ołtarz Pradawnych', 'zdobycie, 0,4 h władania', 1, []], ['Jezioro', '1 atak', 0, ['Uzbierane 33%']]]);
  assert.ok(container.textContent.includes(conquest.texts.chestsNote));
  const goods = [
    { kind: 'resource', id: 'iron-ore', name: 'Ruda żelaza', count: 40 },
    { kind: 'part', id: 'strap', name: 'Rzemień', count: 2 },
    { kind: 'mineral', id: 'quartz', name: 'Kwarc', count: 9 },
    { kind: 'scroll', id: 'ward-scroll', name: 'Zwój Ochrony', count: 1 },
  ];
  const text = 'Skrzynia z terytorium Kopalnia otwarta. W środku: 9 × Kwarc.';
  answer = { status: 200, data: { chest: { id: 4, goods: {}, held: { gold: 810, timePoints: 30, materials: [HIDE], goods }, text }, conquest: board(waiting.slice(1)), character: characterWith(null) } };
  button(container, conquest.texts.chestOpen)[0].click();
  await settled();
  assert.deepEqual(page.sent.filter((one) => one.path.endsWith('/claim')).map((one) => [one.path, one.body]), [['/api/guild/conquest/claim', { chest: 4 }]]);
  assert.equal(stages().length, 1);
  stages()[0].click();
  await settled();
  assert.deepEqual(shown(), { picture: DAY.picture, gold: ['810 złota'], item: [] });
  assert.equal(named(sheet, 'sheet-text')[0].textContent.replaceAll('\u00a0', ' '), 'Kopalnia: zdobycie, 24 h władania, 2 ataki. Z premią za władanie z rzędu');
  assert.deepEqual(slots(), ['Skóra wilka, epicki, 3', 'Ruda żelaza, 40', 'Rzemień, 2', 'Kwarc, 9', 'Zwój Ochrony, 1', 'Punkty Czasu, 30']);
  assert.equal(page.toastBox.textContent, '');
  assert.deepEqual(named(container, 'conquest-opened').map((node) => node.textContent), [text]);
  // With nothing in it, as no chest the game opens is, but the words are there.
  const none = `Skrzynia z terytorium Ołtarz Pradawnych otwarta. W środku: ${conquest.texts.nothing}.`;
  answer = { status: 200, data: { chest: { id: 5, goods: {}, held: { gold: 0, timePoints: 0, materials: [], goods: [] }, text: none }, conquest: board([]), character: characterWith(null) } };
  button(container, conquest.texts.chestOpen)[0].click();
  await settled();
  stages()[0]?.click();
  await settled();
  assert.deepEqual(shown().gold, []);
  assert.deepEqual(slots(), []);
  assert.ok(sheet.textContent.includes(none), sheet.textContent);
  mounted.unmount();
});

// The Leże Bestii (GUILD_DEN): its own picture, and the Skrzynia Bestii
// beside the arch, which grows with the bosses beaten and opens the same way.
test('in the Leże the Skrzynia Bestii stands beside the arch: its count, what it holds, and its button once it waits', async () => {
  load = Promise.resolve();
  const den = { beaten: 3, need: 6, ready: false, opened: false, holds: 'Teraz w środku: 6 materiałów, 2 paczki zapasów.', all: 'Za wszystkich 6: przedmiot Twojej klasy.', texts: { chest: 'Skrzynia Bestii', line: 'Rośnie z każdym pokonanym bossem dnia.', ready: 'Skrzynia czeka na Ciebie.', opened: 'Skrzynia tego tygodnia jest już otwarta.', count: '3 z 6' } };
  const waiting = { week: WEEK, beast: true, monsterId: 'wolf', title: 'Skrzynia Bestii: 6 pokonanych bossów', until: 0 };
  const container = globalThis.document.createElement('main');
  body().append(container);
  const mounted = mountGuildGate(container, { ...view([]), den });
  await settled();
  const beside = named(container, 'gate-den-chest')[0];
  assert.equal(beside.textContent.includes('3 z 6'), true);
  beside.find((node) => node.tagName === 'BUTTON')[0].click();
  assert.equal(named(container, 'gate-name')[0].textContent, 'Skrzynia Bestii · 3 z 6');
  assert.match(container.textContent, /Teraz w środku: 6 materiałów/);
  assert.equal(named(container, 'gate-button').length, 0);
  mounted.unmount();

  // All six: it waits, and one tap opens it.
  const full = mountGuildGate(container, { ...view([waiting]), den: { ...den, beaten: 6, ready: true, all: undefined, texts: { ...den.texts, count: '6 z 6' } } });
  await settled();
  assert.equal(named(container, 'gate-name')[0].textContent, 'Skrzynia Bestii · 6 z 6');
  answer = { status: 200, data: { ...view([]), den: { ...den, beaten: 6, opened: true }, chest: { week: WEEK, item: ITEM, materials: [], goods: [] }, character: characterWith(ITEM) } };
  named(container, 'gate-button')[0].click();
  await settled();
  assert.deepEqual(page.sent.filter((one) => one.path === '/api/guild/den/claim').map((one) => one.body), [{ week: WEEK }]);
  stages()[0].click();
  await settled();
  assert.deepEqual(shown().item, ['Gończe Berło']);
  assert.match(container.textContent, /już otwarta/);
  full.unmount();
});
