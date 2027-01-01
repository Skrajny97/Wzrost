// "Bez ulepszeń i kamieni" on the page (src/client/compare-bare.js), on just enough of a page
// (helpers/narrator-page.js): ticked at first wherever items are compared (the author, 1.01.2027:
// „najlepiej wszędzie domyślnie pokazuj z zaznaczoną tą opcją”), over the numbers, and in the
// simplified mode over the card of the Moc (a player through the author, the same day), with what
// putting the item on at once does; one choice, kept for every next card.

import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let state;
let itemSheet;
let bareCompare;
let dialog;
let asked;
let compareBare;
let setCompareBare;

const line = (value) => [{ id: 'damage', label: 'Obrażenia', value, text: String(value) }];
const SWORD = { base: 'sword', slot: 'weapon', slotName: 'Broń', level: 90, rarity: 'rare', rarityName: 'rzadki', color: '#4f8fe0', price: 258, properties: [], classIds: ['warrior'], classNames: ['Wojownik'], classLevel: null };
// Worn with its +9: 300 by itself, 480 as it is. The new one: 320, and nothing in it.
const WORN = { ...SWORD, id: 1, name: 'Stary miecz', upgrade: 9, lines: line(480), bareLines: line(300), power: { item: 480 } };
const NEW = { ...SWORD, id: 2, name: 'Nowy miecz', lines: line(320), verdict: 'worse', power: { item: 320, change: -160 }, bare: { verdict: 'better', power: { item: 320, change: 20 } } };
const BARE = { itemId: 2, equipped: false, lines: { item: line(320), worn: line(300) }, changes: { damage: 20 }, verdict: 'better' };
const AS_IS = { itemId: 2, equipped: false, changes: { damage: -160 }, verdict: 'worse' };

const has = (node, name) => node.classList.contains(name);
const words = (node) => node.textContent.replace(/ /g, ' ');
// As the page has it: set by the code, or by the mark the box was made with.
const ticked = (box) => box.checked ?? box.getAttribute('checked') !== null;
const boxes = () => dialog.find((node) => has(node, 'avoid-rare-box'));
const cards = () => dialog.find((node) => has(node, 'simple-card')).map(words);
const tick = async (box, on) => {
  box.checked = on;
  for (const listener of [box.listeners.change].flat()) listener({ currentTarget: box });
  await settled();
};
const shown = async (simpleMode, item = NEW) => {
  state.character = { ...state.character, id: 7, name: 'Prosta', level: 90, classLevel: 90, classId: 'warrior', className: 'Wojownik', position: 'front', appearance: 'female', gear: ['sword'], features: [], tutorial: null, activity: null, settlementOpen: false, market: null, team: [], bag: [NEW], bagUsed: 1, bagCapacity: 30, equipment: { weapon: WORN }, combat: { power: 5000 }, stats: [], crafting: { pace: 0, queue: [], limit: 5, materials: [], parts: [] }, camp: { buildings: [] }, professions: null, herbStack: 20, simpleMode };
  itemSheet(item, { equipped: false });
  await settled();
};

before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = { ...state.content, rarities: [], materials: [], slots: [] };
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.document.body.append(dialog);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.SVGElement ??= class {};
  globalThis.fetch = async (path) => {
    asked.push(String(path));
    return new Response(JSON.stringify(String(path).includes('upgrades=off') ? { ...BARE, power: { now: 4820, item: 320, change: 20, worn: 300 } } : AS_IS), { status: 200 });
  };
  ({ itemSheet, bareCompare } = await import('../src/client/screens/character.js'));
  ({ compareBare, setCompareBare } = await import('../src/client/compare-bare.js'));
});

beforeEach(() => {
  asked = [];
  setCompareBare(true);
});

test('ticked until the player says otherwise', () => {
  assert.equal(compareBare(), true);
  setCompareBare(false);
  assert.equal(compareBare(), false);
});

describe('"Bez ulepszeń i kamieni" over the comparisons', () => {
  test('in the simplified mode it stands ticked over the Moc, which says who is better with the same upgrades and what wearing it at once does', async () => {
    await shown(true);
    const [box, ...others] = boxes();
    assert.deepEqual([box.checked, others.length], [true, 0], 'one box, ticked');
    assert.deepEqual(asked, ['/api/items/2/preview?upgrades=off']);
    const [card] = cards();
    for (const text of ['320', '+20', 'Założony w tym miejscu: 300', 'Przy takich samych ulepszeniach będzie lepszy od założonego.', 'Gdy założysz go od razu, Moc zmieni się z 5000 na 4840.']) assert.ok(card.includes(text), `${text}: ${card}`);
    assert.ok(!card.includes('Twoja Moc:'));
    // Off: the two as they are, at once and without the server.
    await tick(box, false);
    const [off] = cards();
    for (const text of ['−160', 'Założony w tym miejscu: 480', 'Twoja Moc: 5000 → 4840', 'Gorszy od założonego: postać będzie słabsza.']) assert.ok(off.includes(text), `${text}: ${off}`);
    assert.equal(asked.length, 1);
    // Kept for the next card.
    await shown(true);
    assert.equal(boxes()[0].checked, false);
    assert.ok(cards()[0].includes('−160'));
  });

  test('the numbers under „Szczegóły” follow the box over the Moc', async () => {
    await shown(true);
    const [fold] = dialog.find((node) => has(node, 'simple-more'));
    fold.open = true;
    for (const listener of [fold.listeners.toggle].flat()) listener({ currentTarget: fold });
    await settled();
    assert.equal(fold.find((node) => has(node, 'avoid-rare-box')).length, 0, 'no second box');
    assert.ok(words(fold).includes('(Bez ulepszeń i kamieni)'));
    await tick(boxes()[0], false);
    assert.ok(!words(fold).includes('(Bez ulepszeń i kamieni)'), words(fold));
  });

  test('out of the simplified mode it starts ticked too, with the verdict of the two alike and that of wearing it at once', async () => {
    await shown(false);
    const [box] = boxes();
    assert.equal(ticked(box), true);
    const [preview] = dialog.find((node) => has(node, 'preview'));
    assert.ok(words(preview).includes('Przy takich samych ulepszeniach będzie lepszy od założonego.'), words(preview));
    assert.ok(words(preview).includes('Gdy założysz go od razu, postać będzie słabsza.'));
    await tick(box, false);
    assert.ok(words(preview).includes('Gorzej: postać będzie słabsza.'), words(preview));
    assert.ok(!words(preview).includes('Gdy założysz go od razu'));
  });

  // The author, 1.01.2027, with a bow whose card said +14 934 and whose tile had a red arrow:
  // „niby moc przedmiotu do góry a się okazuje ze nie do końca wedlug strzałek”.
  test('the arrows on the bag’s tiles and a companion’s corners say what the card does, and change with its box', async () => {
    const { bagItemTile } = await import('../src/client/screens/character.js');
    const team = [{ id: 'c1', name: 'Milena' }];
    const item = { ...NEW, wearers: ['c1'], betterFor: [], companionVerdicts: { c1: 'worse' }, companionBare: { c1: 'better' } };
    await shown(true);
    state.character = { ...state.character, team };
    const tile = bagItemTile(item, { onClick() {} });
    globalThis.document.body.append(tile);
    page.places.set('.slot--bag', [tile]);
    const marks = () => tile.find((node) => has(node, 'slot-verdict')).map((node) => ['better', 'worse'].find((one) => has(node, `verdict--${one}`)));
    const seen = () => [marks(), has(tile, 'slot--companion'), /lepiej/.test(tile.getAttribute('aria-label')), /Lepszy dla towarzysza: Milena/.test(tile.getAttribute('aria-label'))];
    assert.deepEqual(seen(), [['better'], true, true, true]);
    await tick(boxes()[0], false);
    assert.deepEqual(seen(), [['worse'], false, false, false]);
    await tick(boxes()[0], true);
    assert.deepEqual(seen(), [['better'], true, true, true]);
    // One with nothing put into it or the one worn has its own verdict either way.
    const plain = bagItemTile({ ...NEW, bare: undefined }, { onClick() {} });
    assert.equal(plain.find((node) => has(node, 'verdict--worse')).length, 1);
    page.places.delete('.slot--bag');
    tile.remove();
  });

  // The author, 1.01.2027, with a companion whose line said „lepiej” and whose card under it
  // „Gorszy od założonego: towarzyszka będzie słabsza.”: „dziwna sytuacja”.
  for (const simple of [true, false])
    test(`a companion’s card under the item says what its line does, and both follow the box${simple ? ', in the simplified mode' : ''}`, async () => {
      const team = [{ id: 'c1', name: 'Wojsława', className: 'Święta', level: 203, appearance: 'female' }];
      const item = { ...NEW, verdict: undefined, bare: undefined, power: undefined, equipBlock: 'class', wearers: ['c1'], companionVerdicts: { c1: 'worse' }, companionBare: { c1: 'better' } };
      const plain = globalThis.fetch;
      globalThis.fetch = async (path) => {
        if (!String(path).includes('companion-preview')) return plain(path);
        asked.push(String(path));
        const off = String(path).includes('upgrades=off');
        const power = off ? { now: 42000, after: 42340, item: 1899, worn: 1559 } : { now: 43044, after: 41478, item: 1899, worn: 3465 };
        return new Response(JSON.stringify({ worn: WORN, changes: { damage: off ? 20 : -160 }, verdict: off ? 'better' : 'worse', ...(simple && { power }) }), { status: 200 });
      };
      try {
        state.character = { ...state.character, team };
        await shown(simple, item);
        state.character = { ...state.character, team };
        itemSheet(item, { equipped: false });
        await settled();
        const [fold] = dialog.find((node) => has(node, 'companion-gain-fold'));
        fold.open = true;
        for (const listener of [fold.listeners.toggle].flat()) listener({ currentTarget: fold });
        await settled();
        const says = () => words(fold).replace(/\s/g, ' ');
        const line = () => ['better', 'worse'].filter((one) => fold.find((node) => has(node, 'companion-verdict'))[0].find((node) => has(node, `verdict--${one}`)).length > 0);
        const box = fold.find((node) => has(node, 'avoid-rare-box'))[0];
        assert.deepEqual([line(), ticked(box)], [['better'], true]);
        assert.ok(says().includes('Przy takich samych ulepszeniach będzie lepszy od założonego.'), says());
        assert.ok(!/Gorszy od założonego|Gorzej:/.test(says()), says());
        if (simple) for (const text of ['+340', 'Założony w tym miejscu: 1559', 'Gdy założysz go od razu, Moc zmieni się z 43 044 na 41 478.']) assert.ok(says().includes(text), `${text}: ${says()}`);
        await tick(box, false);
        assert.deepEqual(line(), ['worse']);
        assert.ok(says().includes(simple ? 'Gorszy od założonego: towarzyszka będzie słabsza.' : 'Gorzej: towarzysz będzie słabszy.'), says());
        assert.ok(!says().includes('Przy takich samych ulepszeniach'), says());
        assert.equal(asked.filter((path) => path.includes('companion-preview')).length, 2, 'each asked for once');
      } finally {
        globalThis.fetch = plain;
      }
    });

  test('every list of comparisons on the page follows the choice made over any of them', async () => {
    const drawn = [[], []];
    const lists = drawn.map((seen) => bareCompare((off) => (seen.push(off), []), true));
    dialog.append(...lists.flat());
    const [first, second] = lists.map(([label]) => label.find((node) => has(node, 'avoid-rare-box'))[0]);
    assert.deepEqual([ticked(first), ticked(second), drawn], [true, true, [[true], [true]]]);
    await tick(first, false);
    assert.deepEqual([second.checked, drawn], [false, [[true, false], [true, false]]]);
    // With nothing put into either there is no box.
    assert.deepEqual(bareCompare((off) => [off], false), [false]);
  });
});
