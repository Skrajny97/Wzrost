// The meal in the Walka's "Opcje wyprawy" (screens/combat.js, mealPicker),
// on just enough of a page (helpers/narrator-page.js): a dish picked starts
// at the most portions that can be eaten now, as many as the Spiżarnia has
// and the meal at work has room for, up to 3, or at as many as the player
// last chose, remembered in this browser beside the dish (the author,
// 24.11.2026: „Automatyczne jedzenie w drużynie i w ogóle trzeba ustawić
// tak mogło jeść 3 te same posiłki na raz nie tylko jeden”); "Wyrusz" eats
// them. The same picker serves a Drużyna's leader.

import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const area = { id: 'windfalls-edge', name: 'Skraj Wiatrołomów', minLevel: 1, maxLevel: 5, unlockClassLevel: 1, description: 'Polana.', dangers: [] };
const region = { id: 'windfalls', name: 'Wiatrołomy', minLevel: 1, maxLevel: 10, areas: [area] };
// What this browser keeps for the character, under its id (state.js,
// keptChoice).
const ID = 7;
const MEAL_KEY = `wzrost.meal-choice.${ID}`;
const PORTIONS_KEY = `wzrost.meal-portions.${ID}`;
// A dish of the Spiżarnia as the server shows it (bagPantry): its meals of
// one to three portions.
const dish = (id, name, count) => ({
  id,
  group: 'dish',
  name,
  count,
  bonus: '+12% XP z wyprawy',
  stacks: [1, 2, 3].map((portions) => ({ name: portions > 1 ? `${name} ×${portions}` : name, bonus: `+${12 * portions}% XP z wyprawy`, strength: portions, minutes: 240 })),
});

// The same with six portions, as the game has them: those past 3 lengthen it.
const sixOf = (id, name, count) => ({
  ...dish(id, name, count),
  stacks: [1, 2, 3, 4, 5, 6].map((portions) => ({ name: portions > 1 ? `${name} ×${Math.min(3, portions)}` : name, bonus: `+${12 * Math.min(3, portions)}% XP z wyprawy`, strength: Math.min(3, portions), minutes: 80 * Math.max(3, portions) })),
});
// A meal of `portions` portions of it at work, with the meals more of them would
// make (`adds`), as the server shows it (mealAtWork).
const atWork = (good, portions, left, adds) => ({
  id: good.id,
  name: portions > 1 ? `${good.name} ×${Math.min(3, portions)}` : good.name,
  bonus: `+${12 * Math.min(3, portions)}% XP z wyprawy`,
  portions,
  left,
  minutes: 240,
  adds: adds.map(([strength, minutes]) => ({ name: strength > 1 ? `${good.name} ×${strength}` : good.name, bonus: `+${12 * strength}% XP z wyprawy`, strength, minutes })),
  swap: { title: 'Zmienić posiłek?', text: 'Przepadnie.', eat: 'Zjedz', note: '' },
});

let state;
// What this browser keeps, and what the page asked the server for.
let stored;
let sent = [];
let kept;
before(async () => {
  await page.ready;
  ({ state } = page);
  kept = { fetch: globalThis.fetch, content: state.content, user: state.user, history: globalThis.history, localStorage: globalThis.localStorage };
  state.content = { ...state.content, regions: [region], resources: [], lengths: [{ upTo: 30, name: 'krótka' }, { name: 'długa' }], how: { supplies: content.texts.suppliesHow } };
  state.user = { testMode: false };
  // After "Wyrusz" the Walka goes back to the lands.
  globalThis.history = { state: null, go() {}, pushState() {} };
  globalThis.location.replace = () => {};
  globalThis.localStorage = {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, String(value)),
    removeItem: (key) => stored.delete(key),
  };
  globalThis.fetch = async (path, options = {}) => {
    const url = String(path);
    sent.push({ method: options.method ?? 'GET', path: url, body: options.body ? JSON.parse(options.body) : null });
    const answer = url.startsWith('/api/hunts/options')
      ? { areas: [{ id: area.id, threat: { 5: 'low', 15: 'low', 30: 'low' }, threatAvoiding: { 5: 'low', 15: 'low', 30: 'low' }, threatSeeking: { 5: 'low', 15: 'low', 30: 'low' } }] }
      : {};
    return new Response(JSON.stringify(answer), { status: 200 });
  };
});
after(() => {
  globalThis.fetch = kept.fetch;
  globalThis.localStorage = kept.localStorage;
  state.content = kept.content;
  state.user = kept.user;
  if (kept.history === undefined) delete globalThis.history;
  else globalThis.history = kept.history;
});
beforeEach(() => {
  sent = [];
  stored = new Map([
    ['insight.motion', 'off'],
    ['insight.narratorVoice', 'off'],
  ]);
});

// A character of level 30 at home, with these dishes and this meal at work.
function character(pantry, meal = null, more = {}) {
  return {
    id: ID,
    name: 'Próbna',
    level: 30,
    classLevel: 30,
    xp: 100,
    tutorial: null,
    features: [],
    hp: 100,
    maxHp: 100,
    regen: null,
    timePoints: 0,
    timePointsGain: { since: Date.now(), minutes: 30 },
    stats: [],
    equipment: {},
    bag: [],
    skills: [],
    buffs: [],
    activity: null,
    huntDurations: [5, 15, 30],
    huntNext: null,
    mount: null,
    quickHunts: null,
    wanted: null,
    pantry,
    meal,
    ...more,
  };
}

// The place on the Walka screen, its meal picker drawn; with `second`, what is
// read of the second dish's under it.
async function place(pantry, meal, more = {}, second = false) {
  state.character = character(pantry, meal, more);
  const { mountCombat } = await import('../src/client/screens/combat.js');
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  const view = mountCombat(screen, { params: { region: region.id, area: area.id }, navigate() {} });
  await settled();
  let picker;
  let row;
  const drawn = () => {
    picker = screen.find((node) => node.classList.contains('meal-picker'))[second ? 1 : 0];
    assert.ok(picker, 'the meal picker');
    [row] = picker.find((node) => node.classList.contains('potion-pick'));
  };
  drawn();
  const labelled = (label) => picker.find((node) => node.getAttribute('aria-label') === label)[0];
  return {
    // An answer of the server draws the screen anew (app.js).
    again: async () => {
      view.update();
      await settled();
      drawn();
    },
    // The list of the dishes, unfolded by its row.
    unfold: () => labelled('Posiłek').click(),
    unfolded: () => labelled('Posiłek').getAttribute('aria-expanded'),
    // The exploration a step longer.
    longer: async () => {
      screen.find((node) => node.getAttribute('aria-label') === 'Dłużej')[0].click();
      await settled();
    },
    // What the picker shows: the meal picked, and its portions' row.
    meal: () => picker.find((node) => node.classList.contains('potion-kind-current'))[0].textContent,
    portions: () => (row.hidden ? null : row.find((node) => node.tagName === 'OUTPUT')[0].textContent),
    less: () => labelled('Porcje: mniej').click(),
    more: () => labelled('Porcje: więcej').click(),
    // The list's choices, and picking one by its first words.
    choices: () => picker.find((node) => node.classList.contains('potion-kind-option')).map((node) => node.textContent),
    pick: async (start) => {
      picker.find((node) => node.classList.contains('potion-kind-option') && node.textContent.startsWith(start))[0].click();
      await settled();
    },
    // "Wyrusz": the exploration's request.
    setOut: async () => {
      screen.find((node) => node.tagName === 'BUTTON' && node.getAttribute('data-guide') === 'start')[0].click();
      await settled();
      return sent.find((one) => one.method === 'POST')?.body;
    },
    unmount() {
      view.unmount?.();
      screen.remove();
    },
  };
}

describe('the meal in "Opcje wyprawy"', () => {
  test('the dish remembered starts at the most portions at once, 3, and "Wyrusz" eats them', async () => {
    stored.set(MEAL_KEY, 'zurek');
    const shown = await place([dish('zurek', 'Żurek', 5), dish('pea-soup', 'Grochówka', 1)]);
    assert.equal(shown.portions(), '3 z 3');
    assert.ok(shown.meal().startsWith('Żurek ×3 · na 4 h · masz 5'), shown.meal());
    assert.ok(shown.meal().includes('+36% XP z wyprawy'), shown.meal());
    const body = await shown.setOut();
    assert.deepEqual([body?.meal, body?.mealPortions, body?.mealReplaces], ['zurek', 3, null]);
    shown.unmount();
  });

  test('as many as the Spiżarnia has; all of them counts as the most, fewer is remembered', async () => {
    stored.set(MEAL_KEY, 'zurek');
    const shown = await place([dish('zurek', 'Żurek', 2)]);
    assert.equal(shown.portions(), '2 z 2');
    shown.less();
    assert.equal(shown.portions(), '1 z 2');
    assert.equal(stored.get(PORTIONS_KEY), '1');
    shown.more();
    assert.equal(shown.portions(), '2 z 2');
    assert.equal(stored.has(PORTIONS_KEY), false);
    shown.unmount();
    // One left: no row, one eaten.
    const last = await place([dish('zurek', 'Żurek', 1)]);
    assert.equal(last.portions(), null);
    assert.equal((await last.setOut())?.mealPortions, 1);
    last.unmount();
  });

  test('the last choice of portions is remembered beside the dish, for the next time and the next dish', async () => {
    stored.set(MEAL_KEY, 'zurek');
    const first = await place([dish('zurek', 'Żurek', 5), dish('pea-soup', 'Grochówka', 4)]);
    first.less();
    assert.equal(first.portions(), '2 z 3');
    assert.equal(stored.get(PORTIONS_KEY), '2');
    // Another dish picked starts at the same.
    await first.pick('Grochówka');
    assert.equal(stored.get(MEAL_KEY), 'pea-soup');
    assert.equal(first.portions(), '2 z 3');
    first.unmount();
    const again = await place([dish('zurek', 'Żurek', 5), dish('pea-soup', 'Grochówka', 4)]);
    assert.equal(again.portions(), '2 z 3');
    assert.ok(again.meal().startsWith('Grochówka ×2'), again.meal());
    // The list shows each dish with the meal it makes as picked now.
    assert.ok(again.choices().some((choice) => choice.startsWith('Żurek ×2 · na 4 h · masz 5')), again.choices().join(' | '));
    assert.equal((await again.setOut())?.mealPortions, 2);
    again.unmount();
    // Back to the most: none kept, 3 again.
    const most = await place([dish('zurek', 'Żurek', 5), dish('pea-soup', 'Grochówka', 4)]);
    most.more();
    assert.equal(most.portions(), '3 z 3');
    assert.equal(stored.has(PORTIONS_KEY), false);
    most.unmount();
  });

  test('a meal at work stays as it comes; its own dish picked fills what room it has, and that is not remembered', async () => {
    stored.set(MEAL_KEY, 'zurek');
    const meal = atWork(dish('zurek', 'Żurek', 5), 1, 100, [[2, 240], [3, 240]]);
    const shown = await place([dish('zurek', 'Żurek', 5)], meal);
    assert.ok(shown.meal().startsWith('Posiłek: Żurek'), shown.meal());
    assert.equal(shown.portions(), null);
    await shown.pick('Żurek');
    assert.equal(shown.portions(), '2 z 2');
    assert.ok(shown.meal().startsWith('Żurek ×3 · na 4 h · masz 5'), shown.meal());
    shown.less();
    assert.equal(shown.portions(), '1 z 2');
    assert.equal(stored.has(PORTIONS_KEY), false);
    const body = await shown.setOut();
    assert.deepEqual([body?.meal, body?.mealPortions, body?.mealReplaces], ['zurek', 1, { dish: 'zurek', portions: 1 }]);
    assert.deepEqual([stored.get(MEAL_KEY), stored.has(PORTIONS_KEY)], ['zurek', false]);
    shown.unmount();
  });

  test('a dish eaten from the bag goes on, where the character eats one by itself', async () => {
    const { mealEaten } = await import('../src/client/hunt-supplies.js');
    state.character = character([]);
    mealEaten('borscht', state.character);
    assert.equal(stored.has(MEAL_KEY), false);
    stored.set(MEAL_KEY, 'zurek');
    mealEaten('borscht', state.character);
    assert.equal(stored.get(MEAL_KEY), 'borscht');
  });

  // A player, 27.12.2026: „Wybieram inne danie, zatwierdzam okienko o zmianie,
  // ale po kilku sekundach system przywraca mi poprzednie danie” and „lista
  // zwija się sama po kilku sekundach po rozwinięciu”: with the Zbieracz Systemu
  // the page asked for the character every minute and drew the screen anew.
  test('another dish in place of the meal at work and the unfolded list stay when the screen is drawn anew, and not when it is opened again', async () => {
    const sheet = globalThis.document.createElement('dialog');
    sheet.dataset = {};
    page.places.set('#sheet', [sheet]);
    globalThis.HTMLElement ??= globalThis.Node;
    const meal = atWork(dish('zurek', 'Żurek', 5), 1, 100, [[2, 240], [3, 240]]);
    const pantry = [dish('zurek', 'Żurek', 5), dish('borscht', 'Barszcz', 9)];
    let shown = await place(pantry, meal);
    await shown.pick('Barszcz');
    sheet.find((node) => node.tagName === 'BUTTON' && node.textContent === 'Zjedz')[0].click();
    await settled();
    assert.ok(shown.meal().startsWith('Barszcz ×3'), shown.meal());
    shown.less();
    shown.unfold();
    assert.equal(shown.unfolded(), 'true');
    for (let turn = 0; turn < 2; turn += 1) {
      await shown.again();
      assert.ok(shown.meal().startsWith('Barszcz ×2'), shown.meal());
      assert.deepEqual([shown.portions(), shown.unfolded()], ['2 z 3', 'true']);
    }
    // Kept for this screen alone: none of it is the browser's.
    assert.deepEqual([stored.has(MEAL_KEY), stored.has(PORTIONS_KEY)], [false, false]);
    sent.length = 0;
    const body = await shown.setOut();
    assert.deepEqual([body?.meal, body?.mealPortions, body?.mealReplaces], ['borscht', 2, { dish: 'zurek', portions: 1 }]);
    // Eaten, it is the dish remembered, so the next trip goes on with it once it is used up (a
    // player, 1.01.2027: „pierwsza potrawa zmienia się w głównym widoku na inną (mimo że
    // oryginalna jest jeszcze w zapasie)”).
    assert.deepEqual([stored.get(MEAL_KEY), stored.get(PORTIONS_KEY)], ['borscht', '2']);
    shown.unmount();
    shown = await place(pantry, null);
    assert.ok(shown.meal().startsWith('Barszcz ×2'), shown.meal());
    shown.unmount();
    // A meal at work is never replaced without asking, whatever is remembered.
    shown = await place(pantry, meal);
    assert.ok(shown.meal().startsWith('Posiłek: Żurek'), shown.meal());
    assert.equal(shown.unfolded(), 'false');
    shown.unmount();
  });

  // Ticket #0013, 30.12.2026: „jeśli startuje wyprawę 8h (…) a aktualny posiłek
  // jest na 2:30 to postać nie zje dodatkowego w czasie wyprawy pomimo że jest
  // dostępny w plecaku”.
  test('a meal at work that would end on the road: as many more portions as it lacks, for as long as the player leaves it so', async () => {
    stored.set(MEAL_KEY, 'zurek');
    const zurek = sixOf('zurek', 'Żurek', 9);
    const meal = atWork(zurek, 6, 390, [[3, 470], [3, 550]]);
    const lengths = { huntDurations: [15, 240, 480] };
    const shown = await place([zurek, sixOf('borscht', 'Barszcz', 9)], meal, lengths);
    // It lasts 15 minutes and 4 hours by itself.
    await shown.longer();
    assert.ok(shown.meal().startsWith('Posiłek: Żurek ×3 · jeszcze 6 h 30 min wypraw'), shown.meal());
    await shown.longer();
    assert.ok(shown.meal().startsWith('Żurek ×3 · na 9 h 10 min · masz 9'), shown.meal());
    assert.equal(shown.portions(), '2 z 2');
    // Kept as it is by the player's choice, also when the screen is drawn anew.
    await shown.pick('Posiłek: Żurek');
    await shown.again();
    assert.ok(shown.meal().startsWith('Posiłek: Żurek ×3'), shown.meal());
    shown.unmount();
    const again = await place([zurek], meal, lengths);
    await again.longer();
    await again.longer();
    const body = await again.setOut();
    assert.deepEqual([body?.minutes, body?.meal, body?.mealPortions, body?.mealReplaces], [480, 'zurek', 2, { dish: 'zurek', portions: 6 }]);
    again.unmount();
    // Also where this browser remembers another dish than the one at work, eaten on another device
    // (ticket #0015, 2.01.2027: eight hours with a dish for the last half an hour of it)...
    stored.set(MEAL_KEY, 'borscht');
    const other = await place([zurek, sixOf('borscht', 'Barszcz', 9)], meal, { huntDurations: [15, 480] });
    await other.longer();
    assert.ok(other.meal().startsWith('Żurek ×3 · na 9 h 10 min'), other.meal());
    other.unmount();
    // ...and never for a player who eats none as an exploration sets out, nor more portions than
    // the player eats at once.
    stored.delete(MEAL_KEY);
    const none = await place([zurek], meal, { huntDurations: [15, 480] });
    await none.longer();
    assert.ok(none.meal().startsWith('Posiłek: Żurek ×3'), none.meal());
    none.unmount();
    stored.set(MEAL_KEY, 'zurek');
    stored.set(PORTIONS_KEY, '1');
    const one = await place([zurek], atWork(zurek, 1, 100, [[2, 240], [3, 240]]), { huntDurations: [15, 480] });
    await one.longer();
    assert.ok(one.meal().startsWith('Posiłek: Żurek · jeszcze 1 h 40 min'), one.meal());
    one.unmount();
  });

  // Ticket #0015, 2.01.2027: „Za mało XP, gra sama wskazuje że powinno być koło 27 m”. What the
  // exploration brings is asked anew with every dish and portion picked.
  test('a dish or its portions picked asks anew what the exploration brings', async () => {
    const asked = () => sent.filter((one) => one.path.startsWith('/api/hunts/yield')).map((one) => new URL(one.path, 'http://gra').searchParams.get('portions')).at(-1);
    const shown = await place([dish('zurek', 'Żurek', 9)], null);
    const later = () => new Promise((done) => setTimeout(done, 400));
    await later();
    assert.equal(asked(), null);
    await shown.pick('Żurek');
    await later();
    assert.equal(asked(), '3');
    shown.less();
    await later();
    assert.equal(asked(), '2');
    shown.unmount();
  });

  test('the words of a meal that will not last an exploration, and none for one that will or for no meal', async () => {
    const { mealEnds } = await import('../src/client/hunt-supplies.js');
    const zurek = sixOf('zurek', 'Żurek', 9);
    const left = atWork(zurek, 6, 30, [[3, 110], [3, 190], [3, 270], [3, 350], [3, 430], [3, 510]]);
    // The player eats none as an exploration sets out: the one at work alone.
    assert.equal(mealEnds(character([zurek], left), 480), 'Posiłek starczy na 30 min z 8 h');
    assert.equal(mealEnds(character([zurek], left), 30), null);
    // Nor are there any more of it.
    stored.set(MEAL_KEY, 'zurek');
    assert.equal(mealEnds(character([], left), 480), 'Posiłek starczy na 30 min z 8 h');
    // The portions added last to the end.
    assert.equal(mealEnds(character([zurek], left), 480), null);
    assert.equal(mealEnds(character([sixOf('zurek', 'Żurek', 2)], left), 480), 'Posiłek starczy na 3 h 10 min z 8 h');
    stored.delete(MEAL_KEY);
    assert.equal(mealEnds(character([zurek], null), 480), null);
    assert.equal(mealEnds(character([], null), 480), null);
  });

  test('the second dish by the same rules: its portions, more of them on the road and another in its place', async () => {
    const [soup, trout] = [sixOf('switez-soup', 'Zupa', 20), sixOf('trout', 'Pstrąg', 4)];
    const pantry = [sixOf('zurek', 'Żurek', 9), soup, trout];
    const oak = (current) => ({ huntDurations: [15, 480], oak: { side: { current, dishes: ['switez-soup', 'trout'] } } });
    stored.set(MEAL_KEY, 'zurek');
    stored.set(`wzrost.side-meal-choice.${ID}`, 'switez-soup');
    let shown = await place(pantry, null, oak(null), true);
    assert.ok(shown.meal().startsWith('Zupa ×3 · na 8 h · masz 20'), shown.meal());
    assert.equal(shown.portions(), '6 z 6');
    // Never the first one's dish, nor one that may not be it.
    assert.deepEqual(shown.choices().map((choice) => choice.split(' · ')[0].split(' ×')[0]).map((name) => name.replace('bez premii', '')), ['Bez drugiej potrawy', 'Zupa', 'Pstrąg']);
    shown.less();
    let body = await shown.setOut();
    assert.deepEqual([body?.meal, body?.mealSide, body?.mealSidePortions, body?.mealSideReplaces], ['zurek', 'switez-soup', 5, null]);
    assert.equal(stored.get(`wzrost.side-meal-portions.${ID}`), '5');
    shown.unmount();
    sent.length = 0;
    // At work with 2 h 30 min left: the eight hours take five portions more.
    stored.delete(`wzrost.side-meal-portions.${ID}`);
    shown = await place(pantry, null, oak(atWork(soup, 6, 150, [[3, 230], [3, 310], [3, 390], [3, 470], [3, 550]])), true);
    assert.ok(shown.meal().startsWith('Druga potrawa: Zupa ×3 · jeszcze 2 h 30 min wypraw'), shown.meal());
    await shown.longer();
    assert.ok(shown.meal().startsWith('Zupa ×3 · na 9 h 10 min'), shown.meal());
    body = await shown.setOut();
    assert.deepEqual([body?.mealSide, body?.mealSidePortions, body?.mealSideReplaces], ['switez-soup', 5, { dish: 'switez-soup', portions: 6 }]);
    shown.unmount();
  });
});
