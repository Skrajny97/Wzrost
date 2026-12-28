// A gift for a resident of the Osada on the page (src/client/resident-gifts.js), on just
// enough of one (helpers/narrator-page.js): what they like among the character's goods and
// the Skrzynia Konta's as one (a player, 28.12.2026), in the words the game has for goods
// at hand, and that a piece out of the chest is said to be one before and after it is
// given. What is given and from where is the server's (test/resident-gifts.test.js).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, beforeEach, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const { gifts } = JSON.parse(readFileSync(new URL('../data/settlement.json', import.meta.url), 'utf8'));
const words = gifts.texts;
const herb = (key, name, count, step, relation) => ({ kind: 'herb', key, name, count, step, relation, acorn: 0 });
const OWN = [herb('comfrey', 'Żywokost', 5, 0, 10), herb('fern-blossom', 'Kwiat paproci', 1, 4, 30)];
const CHEST = { herb: [herb('comfrey', 'Żywokost', 8, 0, 10), herb('nettle', 'Pokrzywa', 12345, 1, 15), herb('mint', 'Mięta', 2, 1, 15)], potion: [herb('lesser-healing', 'Mała mikstura', 4, 0, 10)] };
const jagna = (goods, more = {}) => ({ id: 'herbalist', name: 'Jagna', present: null, gift: { kind: 'herb', given: false, relation: 10, goods, ...more } });
let residentGifts;
let dialog;
let sent;
let answer;

before(async () => {
  await page.ready;
  globalThis.HTMLElement ??= globalThis.Node;
  page.state.content = { ...page.state.content, resources: [], rarities: [], chestLevel: 20 };
  dialog = globalThis.document.createElement('dialog');
  globalThis.document.body.append(dialog);
  page.places.set('#sheet', [dialog]);
  globalThis.fetch = async (path, options = {}) => {
    sent.push([options.method, String(path), JSON.parse(options.body)]);
    return new Response(JSON.stringify(answer), { status: 200 });
  };
  ({ residentGifts } = await import('../src/client/resident-gifts.js'));
});
beforeEach(() => {
  sent = [];
  dialog.replaceChildren();
  dialog.open = false;
  page.toastBox.textContent = '';
  page.state.character = { id: 1, name: 'Próbna', level: 60, gold: 1000, tutorial: null };
});

const plain = (text) => text.replaceAll('\u00a0', ' ');
const give = (card) => card.find((node) => node.tagName === 'BUTTON').find((node) => node.textContent === 'Podaruj');
const rows = () => dialog.find((node) => node.classList.contains('settlement-good')).map((row) => [plain(row.find((node) => node.tagName === 'STRONG')[0].textContent), row.find((node) => node.tagName === 'BUTTON')[0].textContent]);

test('what the resident likes of both, the commonest first, each with how much of it lies in the chest', () => {
  const card = residentGifts(jagna(OWN), words, () => {}, CHEST);
  assert.equal(give(card).attributes.disabled, undefined);
  give(card).click();
  assert.deepEqual(rows(), [
    ['Żywokost × 13, w tym 8 ze Skrzyni Konta', 'Podaruj'],
    ['Mięta × 2 w Skrzyni Konta', 'Weź i podaruj'],
    ['Pokrzywa × 12 345 w Skrzyni Konta', 'Weź i podaruj'],
    ['Kwiat paproci × 1', 'Podaruj'],
  ]);
});

test('with nothing of its own the chest is enough; with neither, or once today’s gift is given, there is nothing to tap', () => {
  assert.equal(give(residentGifts(jagna([]), words, () => {}, CHEST)).attributes.disabled, undefined);
  const none = residentGifts(jagna([]), words, () => {}, { herb: [], potion: CHEST.potion });
  assert.equal(give(none).attributes.disabled, '');
  assert.match(none.textContent, /Jagna lubi zioła\. Nie masz teraz żadnych\./);
  // An answer of a server that tells nothing of the chest: the character's own, as before.
  assert.equal(give(residentGifts(jagna(OWN), words, () => {})).attributes.disabled, undefined);
  const given = residentGifts(jagna(OWN, { given: true }), words, () => {}, CHEST);
  assert.equal(give(given).attributes.disabled, '');
  assert.match(given.textContent, /Dzisiejszy podarunek już dany\./);
});

test('a piece of the chest is asked for as any other, and the answer says where it came from', async () => {
  let applied = null;
  const tap = async (name) => {
    give(residentGifts(jagna(OWN), words, (data) => (applied = data), CHEST)).click();
    dialog.find((node) => node.classList.contains('settlement-good')).find((row) => row.textContent.includes(name)).find((node) => node.tagName === 'BUTTON')[0].click();
    await settled();
  };
  answer = { given: { resident: 'herbalist', kind: 'herb', name: 'Pokrzywa', count: 1, relation: 15 }, fromChest: { herb: { nettle: 1 } } };
  await tap('Pokrzywa');
  assert.deepEqual(sent, [['POST', '/api/settlement/residents/gift', { resident: 'herbalist', key: 'nettle' }]]);
  assert.deepEqual([plain(page.toastBox.textContent), dialog.open, applied.fromChest], ['Podarunek dany: Pokrzywa. Relacja +15. Ze Skrzyni Konta: 1 × Pokrzywa.', false, { herb: { nettle: 1 } }]);
  answer = { given: { resident: 'herbalist', kind: 'herb', name: 'Żywokost', count: 1, relation: 10 } };
  await tap('Żywokost');
  assert.equal(plain(page.toastBox.textContent), 'Podarunek dany: Żywokost. Relacja +10.');
});
