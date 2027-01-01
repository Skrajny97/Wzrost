// The Koło Fortuny's page in the Salon Gier (src/client/wheel.js, the look the author accepted on
// 1.01.2027), on just enough of a page (helpers/narrator-page.js) and with the engine's own pools:
// the tiles of the day's pool with the chances at the stake, the stake, the free spin and the
// horseshoes beside the Wheel, a prize's window and what may be taken in it, what is asked of the
// server, and a pool that went at midnight under an open window.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';

import { SHOES_TIER, itemName, itemView, materialView, prizesLeft, weakestPlaces, wheelOdds, wheelPrizes, wheelStakes } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const { casino: tuned } = content.settlement;
const { texts } = tuned;
const DAY = '2027-01-02';
const said = (text, values) => text.replace(/\{(\w+)\}/g, (_, name) => values[name]);

// The Salon as the server answers it (casinoView), of a character of `level`.
function salonOf(level, { seed = 'strona', day = DAY, won = [], ...wheel } = {}) {
  const wearer = { classId: 'warrior', classLevel: level };
  const prizes = wheelPrizes({ ...wearer, level, sellBonus: 0, tanneryPremium: 0.1, places: weakestPlaces([], wearer, content), core: true }, seed, day, content);
  const stakes = wheelStakes(level, 0, content);
  const nameOf = { time: () => texts.timeName, shards: () => texts.shardsName, potion: (key) => content.potionsById[key].name, pantry: (key) => content.pantryById[key].name, resource: (key) => content.resourcesById[key].name };
  const shown = (prize, index) => {
    const head = { tier: prize.tier, won: won.includes(index), worth: 1 };
    if (prize.kind === 'item') {
      const item = { ...itemView(prize.item, content), verdict: 'better' };
      return { kind: 'item', ...head, name: itemName(prize.item, content), plain: content.basesById[prize.item.base].name, rarity: item.rarity, level: item.level, item, ...(item.rarity === 'mythic' && { onlyWon: true }) };
    }
    const kind = prize.kind === 'dish' ? 'pantry' : prize.kind;
    if (kind === 'material') {
      const material = materialView(prize.key, prize.count, content);
      return { kind, ...head, key: prize.key, count: prize.count, name: material.label.charAt(0).toUpperCase() + material.label.slice(1), rarity: material.rarity, material };
    }
    return { kind, ...head, key: prize.key, count: prize.count, name: nameOf[kind](prize.key), ...(kind === 'time' && { description: texts.timeAbout }), ...(kind === 'shards' && { description: texts.shardsAbout }) };
  };
  const left = prizesLeft({ prizes, won });
  return {
    texts,
    show: tuned.show,
    cards: false,
    lottery: { name: 'Loteria', endsAt: Date.now() + 3600000, multipliers: [{ multiplier: 1, price: 50, win: 100 }], players: [] },
    bandit: { name: 'Jednoręki bandyta', stakes: [10], lineChoices: [1], symbols: [] },
    wheel: {
      name: tuned.wheel.name,
      day,
      step: 100,
      none: tuned.wheel.none,
      tiers: tuned.wheel.tiers.map(({ id, name, names, count }) => ({ id, name, names, count })),
      stakes,
      odds: stakes.map((stake) => wheelOdds(stake, stakes, content)),
      stake: stakes[0],
      endsAt: Date.now() + 3600000,
      prizes: prizes.map(shown),
      left: left.length,
      itemLeft: left.some((index) => prizes[index].kind === 'item'),
      bagFree: 5,
      free: true,
      shoes: 0,
      need: 10,
      from: { goods: 100, legendary: 120, mythic: 160, divine: 200 },
      ...wheel,
    },
  };
}

describe("the Koło Fortuny's page", () => {
  let state;
  let kept;
  const sheet = {};
  // What the server answers: the Salon, and to a spin or a prize taken.
  const server = { salon: null, done: null };
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { fetch: globalThis.fetch, content: state.content, element: globalThis.HTMLElement, image: globalThis.HTMLImageElement, find: globalThis.document.querySelector, scrollTo: globalThis.window.scrollTo };
    state.content = { ...state.content, animations: data('animations'), rarities: data('rarities'), cards: null };
    globalThis.HTMLElement = globalThis.Node;
    globalThis.HTMLImageElement ??= class {};
    globalThis.window.scrollTo = () => {};
    sheet.node = globalThis.document.createElement('dialog');
    globalThis.document.body.append(sheet.node);
    globalThis.document.querySelector = (selector) => (selector === '#sheet' ? sheet.node : kept.find(selector));
    globalThis.fetch = async (path, options) => {
      page.sent.push({ method: options.method, path, body: options.body ? JSON.parse(options.body) : null });
      if (path === '/api/character') return new Response(JSON.stringify({ character: state.character }), { status: 200 });
      const { status = 200, ...answer } = options.method === 'POST' ? server.done : { casino: server.salon, character: state.character };
      return new Response(JSON.stringify(answer), { status });
    };
  });
  after(() => {
    globalThis.fetch = kept.fetch;
    for (const [name, value] of [['HTMLElement', kept.element], ['HTMLImageElement', kept.image]]) {
      if (value) globalThis[name] = value;
      else delete globalThis[name];
    }
    globalThis.window.scrollTo = kept.scrollTo;
    globalThis.document.querySelector = kept.find;
    state.content = kept.content;
  });

  const withClass = (node, name) => node.find((one) => one.classList.contains(name));
  const words = (node, name) => withClass(node, name).map((one) => one.textContent.replaceAll('\u00ad', '').replace(/\s+/g, ' ').trim());
  const button = (node, text) => node.find((one) => one.tagName === 'BUTTON' && one.textContent.replace(/\s/g, ' ') === text)[0];
  const off = (node) => node.getAttribute('disabled') !== null || node.disabled === true;
  const calm = async () => {
    for (let times = 0; times < 4; times += 1) await settled();
  };
  const tap = async (node) => {
    node.click();
    await calm();
  };
  const tiles = (node) => withClass(node, 'wheel-prize');
  // The tiles in the page's order: what only horseshoes buy stands by the fair ones.
  const tileOf = (node, test) => tiles(node)[['great', 'good', 'fair', SHOES_TIER, 'weak'].flatMap((tier) => server.salon.wheel.prizes.filter((prize) => prize.tier === tier)).findIndex(test)];
  const posts = () => page.sent.filter(({ method }) => method === 'POST');
  const sheetText = () => sheet.node.textContent.replace(/\s/g, ' ');

  async function wheelAt(salon, character = {}) {
    const { mountCasino } = await import('../src/client/casino.js');
    Object.assign(server, { salon, done: null });
    sheet.node.close();
    sheet.node.replaceChildren();
    page.sent.length = 0;
    state.character = { id: 1, name: 'Próbna', serverTime: Date.now(), level: 230, classId: 'warrior', classLevel: 230, gold: 100000, timePoints: 12, core: { shards: 7 }, resources: {}, materials: [], potions: [], pantry: [], bag: [], equipment: {}, team: [], features: [], ...character };
    const holder = globalThis.document.createElement('div');
    globalThis.document.body.append(holder);
    const mounted = mountCasino(holder, { at: { tab: 'wheel' } });
    await calm();
    return { holder, leave: () => (mounted.unmount(), holder.remove()) };
  }

  test('the pool in tiles, the best first, each tier with its chance at the stake; a tap on nothing spins nothing', async () => {
    const { holder, leave } = await wheelAt(salonOf(230));
    const { prizes } = server.salon.wheel;
    assert.equal(tiles(holder).length, 19);
    assert.deepEqual(['great', 'mid', 'weak'].map((look) => withClass(holder, `wheel-prize--${look}`).length), [1, 8, 10]);
    assert.deepEqual(words(holder, 'wheel-tier'), ['Świetna 0,3%', 'Dobre 0,9%', 'Niezłe 4,8%', 'Za podkowy', 'Słabe 24%']);
    assert.deepEqual(words(holder, 'wheel-prize-title'), [prizes[0].name]);
    assert.deepEqual([words(holder, 'wheel-prize-meta')[0], words(holder, 'wheel-prize-for')[0]], [`${prizes[0].item.slotName}, ${prizes[0].item.tier}`, 'na Twoje najsłabsze miejsce']);
    // The smaller tiles named by the thing itself, and the divine one under „Za podkowy”.
    const mids = words(holder, 'wheel-prize-name');
    assert.deepEqual(mids, [prizes[1].plain, 'Materiał mityczny', 'Materiał legendarny', 'Materiał legendarny', 'Odłamki Rdzenia', 'Odłamki Rdzenia', 'Punkty Czasu', 'Materiał boski']);
    assert.deepEqual(words(holder, 'slot-level'), ['+12', '+8', '+30', '+15', '+10', '+5', '+3', '+2', '+1']);
    // The arrow of an item better than the one worn, on both items of the pool.
    assert.equal(withClass(holder, 'verdict--better').length, 2);
    assert.match(tiles(holder)[0].getAttribute('aria-label'), /legendarny.*na Twoje najsłabsze miejsce, lepiej$/);
    assert.deepEqual(posts(), []);
    leave();
    // Up to level 100 the good and the fair ones fill one row.
    const young = await wheelAt(salonOf(30));
    assert.deepEqual([words(young.holder, 'wheel-tier'), withClass(young.holder, 'wheel-row--mid').length], [['Świetna 0,3%', 'Dobra 0,9%', 'Niezłe 4,8%', 'Słabe 24%'], 1]);
    young.leave();
  });

  test('the stake, at first the lowest: its button, the chances that follow it, and none beyond the ends or the gold', async () => {
    const { holder, leave } = await wheelAt(salonOf(230), { gold: 1100 });
    const { stakes } = server.salon.wheel;
    const spins = () => words(holder, 'wheel-spin')[0];
    const [less, more] = withClass(holder, 'duration-step');
    assert.deepEqual([spins(), off(less), off(more)], ['Zakręć za 500 złnagroda w 30% zakręceń', true, false]);
    await tap(more);
    assert.match(spins(), /^Zakręć za 600 zł/);
    assert.equal(off(less), false);
    const slider = withClass(holder, 'duration-slider')[0];
    slider.value = stakes.length - 1;
    for (const listener of slider.listeners.input) listener({ currentTarget: slider, target: slider });
    assert.deepEqual(words(holder, 'wheel-tier'), ['Świetna 10%', 'Dobre 8%', 'Niezłe 11%', 'Za podkowy', 'Słabe 11%']);
    assert.match(spins(), /^Brakuje złota.*nagroda w 40% zakręceń$/);
    assert.deepEqual([off(withClass(holder, 'wheel-spin')[0]), off(more)], [true, true]);
    assert.deepEqual(posts(), []);
    leave();
  });

  test('a spin asks at the stake and the day of the pool on the page; a lost free one lights a horseshoe, once', async () => {
    const { holder, leave } = await wheelAt(salonOf(230, { shoes: 3 }));
    assert.deepEqual([withClass(holder, 'wheel-shoe').length, withClass(holder, 'is-lit').length, words(holder, 'wheel-shoes-words')[0]], [10, 3, '3 z 10 podkówza 10 bierzesz, co chcesz']);
    server.done = { spin: { stake: 500, free: true, win: false, tier: null, prize: null, shoe: true }, casino: salonOf(230, { shoes: 4, free: false }), character: state.character };
    await tap(button(holder, 'Zakręć za darmo'));
    assert.deepEqual(posts().map(({ path, body }) => [path, body]), [['/api/settlement/casino/spin', { free: true, stake: 500, day: DAY }]]);
    assert.deepEqual([withClass(holder, 'is-lit').length, withClass(holder, 'is-new').length], [4, 1]);
    assert.equal(words(holder, 'casino-result-text')[0], 'Tym razem nic, ale dostajesz podkowę.');
    assert.equal(words(holder, 'wheel-next')[0], 'Następne za darmo po północy');
    assert.equal(button(holder, 'Zakręć za darmo'), undefined);
    // A paid one that wins: its words, the prize dimmed, and no new horseshoe.
    page.sent.length = 0;
    const after = salonOf(230, { shoes: 4, free: false, won: [4] });
    server.done = { spin: { stake: 500, free: false, win: true, tier: 'good', prize: after.wheel.prizes[4], shoe: false }, casino: after, character: state.character };
    await tap(withClass(holder, 'wheel-spin')[0]);
    assert.deepEqual(posts().map(({ body }) => body), [{ stake: 500, day: DAY }]);
    assert.equal(words(holder, 'casino-result-text')[0], 'Wygrana: Materiał legendarny.');
    assert.deepEqual([withClass(holder, 'is-new').length, withClass(holder, 'is-won').length, tiles(holder)[4].classList.contains('is-won')], [0, 1, true]);
    leave();
  });

  test("a prize's window tells what it is and whose place it is for; horseshoes are offered only with ten of them", async () => {
    const { holder, leave } = await wheelAt(salonOf(230, { shoes: 9 }));
    await tap(tiles(holder)[0]);
    const [great] = server.salon.wheel.prizes;
    assert.ok(sheetText().includes(great.name));
    assert.ok(sheetText().includes(`Na Twoje najsłabsze miejsce: ${great.item.slotName.toLowerCase()}`));
    assert.match(sheetText(), /przypisany do konta/);
    assert.equal(button(sheet.node, 'Biorę za 10 podków'), undefined);
    await tap(tileOf(holder, (prize) => prize.key === 'time'));
    assert.match(sheetText(), /Punkty Czasu ×30.*skraca o minutę.*Masz: 12 szt\./);
    await tap(tileOf(holder, (prize) => prize.key === 'shards'));
    assert.match(sheetText(), /Odłamki Rdzenia ×12.*Masz: 7 szt\./);
    await tap(tileOf(holder, (prize) => prize.tier === SHOES_TIER));
    assert.match(sheetText(), /Materiał boski.*Koło nigdy nie staje na tej nagrodzie\. Weźmiesz ją tylko za 10 podków\./);
    await tap(withClass(holder, 'wheel-shoes')[0]);
    for (const text of texts.shoesAbout) assert.ok(sheetText().includes(said(text, { need: 10 })), text);
    leave();
  });

  test('ten horseshoes and more: the page says to choose, the window takes the prize, for the day of its pool, and the rest stay', async () => {
    const { holder, leave } = await wheelAt(salonOf(230, { shoes: 11, free: false }));
    assert.deepEqual([words(holder, 'wheel-choose')[0], words(holder, 'wheel-shoes-words')[0], withClass(holder, 'is-lit').length], ['Wybierz z puli jedną nagrodę', '10 z 10 podków i 1 na zapasbierzesz, co chcesz', 10]);
    await tap(tileOf(holder, (prize) => prize.tier === SHOES_TIER));
    assert.ok(!sheetText().includes('Koło nigdy nie staje'));
    const after = salonOf(230, { shoes: 1, free: false, won: [18] });
    server.done = { taken: after.wheel.prizes[18], casino: after, character: state.character };
    await tap(button(sheet.node, 'Biorę za 10 podków'));
    assert.deepEqual(posts().map(({ path, body }) => [path, body]), [['/api/settlement/casino/shoes', { prize: 18, stake: 500, day: DAY }]]);
    assert.equal(sheet.node.open, false);
    assert.equal(words(holder, 'casino-result-text')[0], 'Nagroda jest Twoja: Materiał boski.');
    assert.equal(words(holder, 'wheel-shoes-words')[0], '1 z 10 podkówza 10 bierzesz, co chcesz');
    // A prize that is gone cannot be taken again.
    server.salon.wheel.shoes = 10;
    await tap(tileOf(holder, (prize) => prize.tier === SHOES_TIER));
    assert.match(sheetText(), /Wygrana/);
    assert.equal(button(sheet.node, 'Biorę za 10 podków'), undefined);
    leave();
  });

  test('a mythic item is to be won, not taken for horseshoes, and its window says so', async () => {
    const seed = Array.from({ length: 200 }, (_, index) => `mityczny:${index}`).find((one) => salonOf(230, { seed: one }).wheel.prizes[0].rarity === 'mythic');
    const { holder, leave } = await wheelAt(salonOf(230, { seed, shoes: 10 }));
    await tap(tiles(holder)[0]);
    assert.ok(sheetText().includes(texts.shoesNever));
    assert.equal(button(sheet.node, 'Biorę za 10 podków'), undefined);
    await tap(tiles(holder)[1]);
    assert.ok(button(sheet.node, 'Biorę za 10 podków'));
    leave();
  });

  test('midnight under an open window: the tap names the day it was opened on, and the new pool comes in place of the old', async () => {
    const { holder, leave } = await wheelAt(salonOf(230, { shoes: 10 }));
    await tap(tiles(holder)[3]);
    server.salon = salonOf(230, { shoes: 10, day: '2027-01-03' });
    server.done = { status: 409, error: { code: 'new_day', message: 'Minęła północ i Koło ma już nową pulę.' } };
    page.sent.length = 0;
    await tap(button(sheet.node, 'Biorę za 10 podków'));
    assert.deepEqual(posts().map(({ body }) => body.day), [DAY]);
    assert.ok(page.sent.some(({ method, path }) => method === 'GET' && path.startsWith('/api/settlement/casino')), 'the Salon is asked again');
    assert.equal(sheet.node.open, false);
    assert.match(page.toastBox.textContent, /Minęła północ/);
    assert.deepEqual(words(holder, 'wheel-prize-title'), [server.salon.wheel.prizes[0].name]);
    page.sent.length = 0;
    server.done = { spin: { stake: 500, free: true, win: false, tier: null, prize: null, shoe: true }, casino: server.salon, character: state.character };
    await tap(button(holder, 'Zakręć za darmo'));
    assert.deepEqual(posts().map(({ body }) => body.day), ['2027-01-03']);
    leave();
  });

  test('a full bag holds the Wheel while an item waits in the pool, and an empty pool says when the next one comes', async () => {
    const full = await wheelAt(salonOf(230, { bagFree: 0 }));
    assert.equal(words(full.holder, 'region-warning')[0], texts.wheelBag);
    assert.deepEqual([off(withClass(full.holder, 'wheel-spin')[0]), off(button(full.holder, 'Zakręć za darmo'))], [true, true]);
    full.leave();
    const empty = await wheelAt(salonOf(230, { won: Array.from({ length: 18 }, (_, index) => index) }));
    assert.equal(words(empty.holder, 'wheel-none')[0], texts.wheelEmpty);
    assert.equal(withClass(empty.holder, 'wheel-spin').length, 0);
    assert.equal(button(empty.holder, 'Zakręć za darmo'), undefined);
    empty.leave();
  });

  test('„Jak to działa?” on parchment, with the game’s own numbers', async () => {
    const { holder, leave } = await wheelAt(salonOf(230));
    await tap(button(holder, 'Jak to działa?'));
    const rules = sheet.node.find((node) => node.tagName === 'LI').map((node) => node.textContent.replace(/\s/g, ' '));
    assert.equal(rules.length, texts.wheelHow.length);
    for (const words of ['70% zakręceń nic nie daje, przy najwyższej 60%', 'Za 10 podków', 'Od 100. poziomu', 'Od 120. poziomu', 'a od 160. także mityczny', 'Od 200. poziomu']) assert.ok(rules.some((rule) => rule.includes(words)), words);
    assert.ok(!rules.some((rule) => /[{}]/.test(rule)));
    leave();
  });
});
