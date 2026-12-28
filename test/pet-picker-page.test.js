// The Sklep Systemu's tab Chowańce (screens/shop.js, pet-picker.js; the
// author, 22.12.2026: „możliwość włączenia na raz więcej niż jednego
// chowańca (do 3) na ekranie eksploracji (z jednym wyświetlanym tylko w
// portrecie na karcie postaci - lub wcale)”): the pets the character has are
// tiles to tap at the top, in their order, with the portrait's own choice
// under them, and only the others are cards to buy. On just enough of a page
// (helpers/narrator-page.js); where the pets walk: pet-places.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { NO_SPACE, partNamed } from './helpers/shop-page.js';

const page = narratorPage();
const cosmetics = JSON.parse(readFileSync(new URL('../data/cosmetics.json', import.meta.url), 'utf8'));

const NOTHING = { owned: [], frame: null, background: null, mountSkin: null, aura: null, trail: null, pet: null, pets: [], outfit: null, form: null, campStyle: null, nameFromFrame: false };
const hero = (worn = {}) => ({
  id: 1,
  name: 'Ala',
  classId: 'warrior',
  appearance: 'female',
  skin: 'tan',
  systemPoints: 2500,
  ...NO_SPACE,
  features: [],
  formLooks: [],
  cosmetics: { ...NOTHING, ...worn },
});

let mountShop;
let tapped;
// The fake page has no SVG nodes, nor the history a tab keeps in the address.
const hadSvg = 'SVGElement' in globalThis;
const hadHistory = 'history' in globalThis;
before(async () => {
  await page.ready;
  if (!hadSvg) globalThis.SVGElement = class SVGElement {};
  if (!hadHistory) globalThis.history = { state: null, replaceState() {} };
  page.state.content = {
    ...page.state.content,
    cosmetics: { items: cosmetics.items, space: cosmetics.space, texts: cosmetics.texts, petsOnTrip: cosmetics.petsOnTrip },
    skins: { default: 'light', tones: [{ id: 'light', drawn: false }, { id: 'tan', drawn: false }] },
    evolutionArt: { forms: {}, skills: {} },
    animations: {},
  };
  globalThis.HTMLElement ??= globalThis.Node;
  ({ mountShop } = await import('../src/client/screens/shop.js'));
  ({ tapped } = await import('../src/client/pet-picker.js'));
  // The server: a choice of pets is kept as it was asked for; `refuse` once
  // answers with an error.
  const answer = globalThis.fetch;
  globalThis.fetch = async (path, options) => {
    if (path !== '/api/cosmetics/pets') return answer(path, options);
    const { pets, portrait } = JSON.parse(options.body);
    page.sent.push({ method: options.method, path, body: JSON.parse(options.body) });
    if (page.refuse) {
      const error = page.refuse;
      page.refuse = null;
      return new Response(JSON.stringify({ error }), { status: 400 });
    }
    const { character } = page.state;
    const worn = { ...character.cosmetics, ...(pets && { pets }), ...(portrait !== undefined && { pet: portrait }) };
    await new Promise((resolve) => setTimeout(resolve, 5));
    return new Response(JSON.stringify({ character: { ...character, cosmetics: worn, serverTime: Date.now() } }), { status: 200 });
  };
});
after(() => {
  if (!hadSvg) delete globalThis.SVGElement;
  if (!hadHistory) delete globalThis.history;
});
beforeEach(() => {
  page.sent.length = 0;
  page.refuse = null;
  page.toastBox.textContent = '';
});

async function shop(character) {
  page.state.character = character;
  globalThis.document.body.replaceChildren();
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  mountShop(screen, { params: { tab: 'chowance' } });
  await settled();
  page.sent.length = 0;
  return screen;
}
const tiles = (screen, kind) => screen.find((node) => node.getAttribute(`data-${kind}`) !== null);
const tile = (screen, kind, id) => tiles(screen, kind).find((node) => node.getAttribute(`data-${kind}`) === id);
const pressed = (screen, kind) => tiles(screen, kind).filter((node) => node.getAttribute('aria-pressed') === 'true').map((node) => node.getAttribute(`data-${kind}`));
const places = (screen) => tiles(screen, 'pet').map((node) => node.find((each) => each.classList.contains('pet-tile-place'))[0]?.textContent ?? '-');
const countOf = (screen) => screen.find((node) => node.classList.contains('pet-count'))[0].textContent;
const answered = () => new Promise((resolve) => setTimeout(resolve, 60));

test('a tap takes a pet along as the last, a tap on one that goes leaves it, and there is no fourth', () => {
  assert.deepEqual(tapped([], 'fox', 3), ['fox']);
  assert.deepEqual(tapped(['fox', 'cat'], 'raven', 3), ['fox', 'cat', 'raven']);
  assert.deepEqual(tapped(['fox', 'cat', 'raven'], 'cat', 3), ['fox', 'raven']);
  assert.equal(tapped(['fox', 'cat', 'raven'], 'wisp', 3), null);
});

test('the pets owned are tiles with their order, and only the others are there to buy', async () => {
  const screen = await shop(hero({ owned: ['fox', 'raven', 'cat', 'dormouse'], pets: ['cat', 'fox'], pet: 'fox' }));
  assert.deepEqual(tiles(screen, 'pet').map((node) => node.getAttribute('data-pet')).sort(), ['cat', 'dormouse', 'fox', 'raven']);
  assert.equal(countOf(screen), '2 z 3');
  assert.deepEqual(Object.fromEntries(tiles(screen, 'pet').map((node, index) => [node.getAttribute('data-pet'), places(screen)[index]])), { fox: '2', raven: '-', cat: '1', dormouse: '-' });
  assert.deepEqual(pressed(screen, 'portrait'), ['fox']);
  assert.match(screen.textContent, /Do kupienia/);
  assert.doesNotMatch(screen.textContent, /Chowaniec: Lis/);
  assert.match(screen.textContent, /Chowaniec: Pies/);
});

test('without a pet the tab is the shop alone', async () => {
  const screen = await shop(hero());
  assert.equal(tiles(screen, 'pet').length, 0);
  assert.doesNotMatch(screen.textContent, /Do kupienia|Na wyprawie/);
  assert.match(screen.textContent, /Chowaniec: Lis/);
});

test('a tap shows at once and goes to the server; a quick hand sends its last choice only', async () => {
  const screen = await shop(hero({ owned: ['fox', 'raven', 'cat'], pets: ['fox'], pet: 'fox' }));
  for (const id of ['cat', 'raven', 'fox']) tile(screen, 'pet', id).click();
  assert.deepEqual([pressed(screen, 'pet').sort(), countOf(screen)], [['cat', 'raven'], '2 z 3']);
  await answered();
  assert.deepEqual(page.sent.map(({ method, path, body }) => [method, path, body]), [
    ['POST', '/api/cosmetics/pets', { pets: ['fox', 'cat'] }],
    ['POST', '/api/cosmetics/pets', { pets: ['cat', 'raven'] }],
  ]);
  assert.deepEqual([page.state.character.cosmetics.pets, page.state.character.cosmetics.pet], [['cat', 'raven'], 'fox']);
  assert.equal(countOf(screen), '2 z 3');
});

test('the fourth tap says that three is the most and changes nothing', async () => {
  const screen = await shop(hero({ owned: ['fox', 'raven', 'cat', 'dormouse'], pets: ['fox', 'raven', 'cat'], pet: null }));
  tile(screen, 'pet', 'dormouse').click();
  await answered();
  assert.equal(page.toastBox.textContent, 'Na wyprawę idą najwyżej 3 chowańce. Najpierw odznacz jednego z nich.');
  assert.deepEqual([page.sent, countOf(screen)], [[], '3 z 3']);
  assert.ok(screen.find((node) => node.classList.contains('pet-count--full')).length, 'the count shakes');
});

test('the portrait has its own pet, or none, and the ones on the way stay', async () => {
  const screen = await shop(hero({ owned: ['fox', 'raven'], pets: ['fox', 'raven'], pet: 'fox' }));
  assert.equal(tiles(screen, 'portrait')[0].textContent, 'Żaden');
  // The one that stands there already asks for nothing.
  tile(screen, 'portrait', 'fox').click();
  await answered();
  assert.deepEqual(page.sent, []);
  tile(screen, 'portrait', 'none').click();
  assert.deepEqual(pressed(screen, 'portrait'), ['none']);
  await answered();
  tile(screen, 'portrait', 'raven').click();
  await answered();
  assert.deepEqual(page.sent.map(({ body }) => body), [{ portrait: null }, { portrait: 'raven' }]);
  assert.deepEqual([page.state.character.cosmetics.pets, page.state.character.cosmetics.pet], [['fox', 'raven'], 'raven']);
});

test('a refusal is said and puts back what the server has', async () => {
  const screen = await shop(hero({ owned: ['fox', 'raven'], pets: ['fox'], pet: 'fox' }));
  page.refuse = { code: 'invalid_pets', message: 'Wybierz chowańce jeszcze raz.' };
  tile(screen, 'pet', 'raven').click();
  assert.equal(countOf(screen), '2 z 3');
  await answered();
  assert.equal(page.toastBox.textContent, 'Wybierz chowańce jeszcze raz.');
  assert.deepEqual([pressed(screen, 'pet'), countOf(screen)], [['fox'], '1 z 3']);
});

// A mount that a worker draws (flight-stage.js) is let go as its scene leaves
// the page: with the same scene put back, the bear stood still while the road
// went on (25.12.2026).
test('the scene stays over a redraw, and is made anew after another tab', async () => {
  const { content } = page.state;
  page.state.content = { ...content, animations: JSON.parse(readFileSync(new URL('../data/animations.json', import.meta.url), 'utf8')) };
  const node = Object.getPrototypeOf(globalThis.document.body);
  Object.defineProperty(node, 'firstElementChild', { configurable: true, get() { return this.children[0] ?? null; } });
  try {
    const screen = await shop(hero({ owned: ['fox'], pets: ['fox'], pet: 'fox' }));
    const scene = () => screen.find((one) => one.classList.contains('scene-walk'))[0];
    const first = scene();
    tile(screen, 'portrait', 'none').click();
    await answered();
    assert.equal(scene(), first);
    const tab = (name) => partNamed(screen, name).click();
    tab('Aury');
    assert.equal(scene(), undefined);
    tab('Chowańce');
    assert.ok(scene() && scene() !== first);
  } finally {
    page.state.content = content;
    delete node.firstElementChild;
  }
});
