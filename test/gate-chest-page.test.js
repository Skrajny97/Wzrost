// A chest of the Brama Wypraw opened on its page (src/client/guild-gate.js
// and gate-chest-fx.js): the server's answer first, then its opening, which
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
const { texts } = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8')).gate;
const WEEK = '2026-12-21';
const ITEM = { id: 7, name: 'Gończe Berło', rarity: 'legendary', rarityName: 'legendarny', color: '#e0a03c' };
const NAMES = ['Błędnica', 'Indryk', 'Światogór', 'Topielica', 'Obłocznik', 'Strzyga', 'Nocny Łowczy'];

const chestOf = (boss, rest = {}) => ({ week: WEEK, stage: 10 + boss, boss, gate: true, weekly: boss === 7, full: true, monsterId: 'wolf', name: NAMES[boss - 1], title: `Skrzynia: ${NAMES[boss - 1]}`, until: 0, ...rest });
const view = (chests) => ({
  gate: { week: WEEK, day: 6, midnight: 0, starts: 0, bosses: NAMES.map((name, index) => ({ stage: index + 1, name, monsterId: 'wolf', state: 'fallen', standing: false, weekly: index === 6, fallenBy: 'Ala' })) },
  attacks: { left: 0, perDay: 3 },
  strike: null,
  contribution: [],
  chests,
  texts,
});

let mountGuildGate;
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
  globalThis.SVGElement = class SVGElement {};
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
    if (!path.endsWith('/claim')) return new Response(JSON.stringify({}), { status: 200 });
    return new Response(JSON.stringify(answer.data), { status: answer.status });
  };
  ({ mountGuildGate } = await import('../src/client/guild-gate.js'));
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

// The page with these chests waiting, `chest` opened by its button, and the
// server's answer to it with `item` in it or none.
async function open(chest, { item = null, status = 200 } = {}) {
  const held = { week: chest.week, stage: chest.stage, gold: 1636, item, materials: [], goods: [], weekly: chest.weekly };
  answer = { status, data: status === 200 ? { ...view([]), chest: held, character: { bag: item ? [item] : [], equipment: {}, crafting: { materials: [] }, features: [], tutorial: null, position: null, serverTime: Date.now() } } : { error: { code: 'claimed', message: 'Ta skrzynia jest już otwarta.' } } };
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
