// The pages of Najazdy (src/client/invasions.js; DECISIONS.md, „Najazdy”),
// on just enough of a page (helpers/narrator-page.js): the Walka's sixth
// square, only where the server has the module, with its dot while a won
// invasion waits; the first choice, free; the explorations within reach, one
// with its Kara Najeźdźcy or its Wzmocnienie as the server's trial fights
// find it and what a win brings, and the attack;
// a won invasion with its spoils to claim; the Szczelina shut, opened again
// for Punkty Systemu; an invaded exploration's row on its report; and the echo
// for whom nobody invades: where the next one waits, and how one went.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const { texts, shop, price } = content.invasions;
const MINUTE = 60_000;
const look = { classId: 'warrior', appearance: 'male', skin: 'fair', evolution: null, outfit: null, form: null };
const mate = { kind: 'companion', name: 'Mirka', classId: 'archer', appearance: 'female', form: null };

describe('the pages of Najazdy', () => {
  let state;
  let modes;
  let invasions;
  let sheet;
  let answers;
  let mounted;
  before(async () => {
    await page.ready;
    ({ state } = page);
    state.content = { ...state.content, invasions: true, cosmetics: { items: content.cosmetics }, unlocks: [{ id: 'arena', name: 'Arena', level: 25 }, { id: 'towers', name: 'Wieże', level: 50 }, { id: 'world-boss', name: 'Postrach Krainy', level: 15 }] };
    state.character = { id: 1, name: 'Ala', level: 60, features: ['arena', 'towers', 'world-boss'], activity: null, classId: 'archer', appearance: 'female', skin: 'fair', cosmetics: {} };
    sheet = new globalThis.Node('dialog');
    sheet.dataset = {};
    page.places.set('#sheet', [sheet]);
    globalThis.HTMLElement ??= globalThis.Node;
    globalThis.SVGElement ??= class {};
    globalThis.fetch = async (path, options) => {
      const body = options.body ? JSON.parse(options.body) : null;
      page.sent.push({ method: options.method, path, body });
      return new Response(JSON.stringify(answers[path] ?? {}), { status: answers[path]?.error ? 409 : 200 });
    };
    modes = await import('../src/client/combat-modes.js');
    invasions = await import('../src/client/invasions.js');
  });
  beforeEach(() => {
    answers = {};
    page.sent.length = 0;
    state.invasionNews = 0;
  });
  afterEach(() => mounted?.stop());

  // The module as the server gives it (view, src/server/invasions.js).
  const module = (more = {}) => ({
    open: true,
    price,
    busy: false,
    left: 3,
    made: 3,
    honor: 60,
    rank: { id: 'scout', name: 'Zwiadowczyni' },
    next: { id: 'skirmisher', name: 'Harcowniczka', honor: 200 },
    share: 0.07,
    honorGifts: { waiting: 0, steps: [{ honor: 25, timePoints: 15, state: 'taken' }, { honor: 50, timePoints: 25, state: 'taken', rank: 'Zwiadowczyni' }, { honor: 100, timePoints: 35, state: 'ahead' }] },
    shards: 40,
    echo: { from: Date.now() - MINUTE, when: 'next' },
    targets: [],
    beyond: 0,
    underway: [],
    history: [],
    shop: shop.map((good) => ({ ...good, name: [good.name].flat().at(-1), owned: false })),
    numbers: { toll: 10, most: 90, boost: 100, from: 42, to: 85, made: 3, received: 3, hours: 48 },
    texts,
    ...more,
  });
  const target = (more = {}) => ({ id: 7, name: 'Bolek', level: 62, className: 'Wojownik', ...look, area: { id: 'black-tarn', name: 'Czarna Toń' }, endsAt: Date.now() + 40 * MINUTE, party: [mate], side: 'weaker', chance: 50, threat: 'moderate', penalty: 12, toll: 8.8, honor: 9, shards: 5, revenge: false, ...more });
  // An exploration's window, which asks the server for it.
  const visit = async (row, more = {}) => {
    answers['/api/invasions/targets/7'] = { target: target(more) };
    answers['/api/invasions/targets/8'] = { target: target({ id: 8, name: 'Cela', revenge: true, party: [], ...more }) };
    // (A button of this page is never in the document, so it stays pressed.)
    row.disabled = false;
    row.click();
    await settled();
    return sheet.textContent;
  };
  const byClass = (node, name) => node.find((one) => one.classList.contains(name));
  const press = async (node, words) => {
    const found = node.find((one) => one.tagName === 'BUTTON' && one.textContent.includes(words))[0];
    assert.ok(found, `no button „${words}”`);
    found.click();
    await settled();
  };
  async function open(view, params) {
    answers['/api/invasions'] = { invasions: view };
    const container = globalThis.document.createElement('main');
    mounted = invasions.mountInvasions(container, { params });
    await settled();
    return container;
  }

  test("the Walka's sixth square, after the Wieże, where the server has the module, with its dot", () => {
    const squares = () => {
      const container = globalThis.document.createElement('main');
      modes.mountCombatHub(container);
      return byClass(container, 'combat-door').map((door) => [door.getAttribute('data-mode'), door.getAttribute('href'), byClass(door, 'community-dot').length]);
    };
    assert.deepEqual(squares().filter(([mode]) => mode === 'towers' || mode === 'invasions'), [['towers', '#/wieze', 0], ['invasions', '#/najazdy', 0]]);
    state.invasionNews = 1;
    assert.deepEqual(squares().find(([mode]) => mode === 'invasions'), ['invasions', '#/najazdy', 1]);
    // And before the first choice.
    state.invasionNews = 'choice';
    assert.deepEqual(squares().find(([mode]) => mode === 'invasions'), ['invasions', '#/najazdy', 1]);
    state.content.invasions = false;
    assert.equal(squares().some(([mode]) => mode === 'invasions'), false);
    state.content.invasions = true;
  });

  // The narrator's two lines (3456; narrator-places.test.js) come by what the
  // page says of the module: its picture, on every one of its cards, and the
  // rewards' square once the Szczelina is open.
  test('the page tells the narrator of the module: before the choice, once the Szczelina is open, and when it is left', async () => {
    const marks = (container) => container.find((one) => one.getAttribute('data-guide')).map((one) => one.getAttribute('data-guide'));
    const container = await open(module({ open: null }));
    assert.deepEqual([state.rift, marks(container)], [{ open: null }, ['rift-scene']]);
    answers['/api/invasions/gate'] = { invasions: module(), text: texts.opened };
    await press(container, texts.open);
    assert.deepEqual([state.rift, marks(container)], [{ open: true }, ['rift-scene', 'rift-rewards']]);
    mounted.stop();
    assert.equal(state.rift, null);
    await open(module({ open: false }));
    assert.deepEqual(state.rift, { open: false });
  });

  test('the first choice is free, and says what a change will cost', async () => {
    const container = await open(module({ open: null }));
    assert.match(container.textContent, /Otworzyć Szczelinę\?/);
    assert.ok(container.textContent.includes(`Późniejsza zmiana kosztuje ${price} Punktów Systemu.`));
    answers['/api/invasions/gate'] = { invasions: module(), text: texts.opened };
    await press(container, texts.open);
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/invasions/gate', body: { open: true } });
    assert.ok(container.textContent.includes(texts.none));
  });

  test('an exploration within reach: who, with whom, how strong, the penalty, what a win brings, and the attack', async () => {
    const container = await open(module({ targets: [target(), target({ id: 8, name: 'Cela', side: 'stronger', revenge: true, party: [] })], beyond: 4 }));
    const rows = byClass(container, 'rift-row');
    assert.deepEqual(rows.map((row) => byClass(row, 'rift-row-name')[0].textContent), ['Bolek', 'Cela']);
    assert.match(rows[0].textContent, /słabsza/);
    assert.match(rows[1].textContent, /Rewanż.*silniejsza/);
    // No number on the list: that comes from the trial fights.
    assert.ok(!byClass(container, 'rift-list')[0].textContent.includes('%'));
    assert.ok(container.textContent.includes(texts.beyond.replace('{count}', '4')));
    const words = await visit(rows[0]);
    assert.deepEqual(page.sent.at(-1), { method: 'GET', path: '/api/invasions/targets/7', body: null });
    for (const part of ['Bolek', 'Czarna Toń', 'Mirka', texts.penalty, '−12%', 'stracisz 12% HP', texts.win, texts.shards, texts.honor, '8,8%', 'Przegrana nic Cię nie kosztuje.']) assert.ok(words.includes(part), `${part}: ${words}`);
    // The chance beside it, also where the penalty makes the sides even (the
    // author, 28.12.2026).
    for (const part of [texts.chance, 'około 50%']) assert.ok(words.includes(part), `${part}: ${words}`);
    answers['/api/invasions/attack'] = { invasions: module({ left: 2, underway: [{ id: 3, side: 'invader', result: 'coming', other: { name: 'Bolek', level: 62, className: 'Wojownik', ...look }, at: Date.now() + 40 * MINUTE }] }), attacked: { id: 7, endsAt: Date.now() + 40 * MINUTE } };
    await press(sheet, texts.attack);
    // With the penalty the window showed.
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/invasions/attack', body: { id: 7, penalty: 12 } });
    assert.match(container.textContent, /Najazdy na dziś: 2 z 3/);
    assert.match(container.textContent, /w drodze: 1/);
  });

  test('a weaker Najeźdźca sees its Wzmocnienie, and the chance it leaves', async () => {
    const container = await open(module({ targets: [target({ side: 'stronger' })] }));
    const [row] = byClass(container, 'rift-row');
    let words = await visit(row, { penalty: -20, toll: 10 });
    for (const part of [texts.boost, '+20%', 'o 20% więcej HP', '10%']) assert.ok(words.includes(part), `${part}: ${words}`);
    assert.ok(!words.includes(texts.penalty) && words.includes('około 50%'), words);
    words = await visit(row, { penalty: -100, chance: 15, threat: 'very-high' });
    for (const part of ['+100%', texts.chance, 'około 15%']) assert.ok(words.includes(part), `${part}: ${words}`);
    // The character has changed since: the window with the old number closes
    // and the page comes anew, for another look.
    answers['/api/invasions/attack'] = { error: { code: 'changedError', message: texts.changedError } };
    await press(sheet, texts.attack);
    assert.equal(sheet.open, false);
    assert.deepEqual(page.sent.find((one) => one.path === '/api/invasions/attack').body, { id: 7, penalty: -100 });
    assert.equal(page.sent.at(-1).path, '/api/invasions');
  });

  test('with the day’s Najazdy gone only a rewanż may be taken', async () => {
    const container = await open(module({ left: 0, targets: [target(), target({ id: 8, revenge: true })] }));
    const rows = byClass(container, 'rift-row');
    await visit(rows[0], { penalty: 0 });
    assert.ok(sheet.textContent.includes(texts.noneLeft) && sheet.textContent.includes(texts.noPenaltyText));
    assert.equal(sheet.find((one) => one.tagName === 'BUTTON' && one.textContent === texts.attack).length, 0);
    await visit(rows[1]);
    assert.equal(sheet.find((one) => one.tagName === 'BUTTON' && one.textContent === texts.attack).length, 1);
  });

  // The author, 1.01.2027: „3 - A i B”.
  test('where the next echo waits, and what it is in the rules’ own words', async () => {
    const rule = texts.rules.find((one) => one.id === 'echo').text;
    const from = Date.now() + 30 * MINUTE;
    for (const [echo, value, words] of [
      [{ from: 0, when: 'next' }, texts.echoNext, texts.echoNextText],
      [{ from, when: 'here' }, texts.echoHere, texts.echoHereText],
      [{ from, when: 'later' }, 'od ', 'na końcu wyprawy, która skończy się po '],
    ]) {
      const container = await open(module({ echo }));
      const [row] = byClass(container, 'rift-echo');
      assert.ok(row.textContent.startsWith(`${texts.echo}${value}`), row.textContent);
      row.click();
      for (const part of [texts.echo, rule, words]) assert.ok(sheet.textContent.includes(part), `${part}: ${sheet.textContent}`);
      assert.ok(!sheet.textContent.includes('{'), sheet.textContent);
    }
    // None with the Szczelina shut, nor from a server that does not know it yet.
    for (const more of [{ open: false, echo: null }, { echo: undefined }]) assert.equal(byClass(await open(module(more)), 'rift-echo').length, 0);
  });

  test('an echo among the last fights: won with its spoils, lost with nothing taken', async () => {
    const met = { id: 4, side: 'target', echo: true, result: 'won', other: { card: true, name: 'Bolek', level: 62, className: 'Wojownik', ...look }, at: Date.now(), revenge: false, penalty: -6, replay: true, honor: 10, shards: 10, gold: 321, materials: [], item: null, waiting: false };
    const window = async (more) => {
      const container = await open(module({ history: [{ ...met, ...more }] }));
      byClass(container, 'ex-square').find((one) => one.getAttribute('data-square') === 'rift-fights').click();
      const [row] = byClass(sheet, 'rift-row');
      assert.ok(row.textContent.includes(`${texts.echoed} · `), row.textContent);
      row.click();
      return sheet.textContent;
    };
    const won = await window({});
    for (const part of [texts.wonEcho, 'wychodzi echo: Bolek', 'Echo wzmocnione: +6%', '+10', '+321', texts.watch, 'Zobacz postać']) assert.ok(won.includes(part), `${part}: ${won}`);
    const lost = await window({ result: 'lost', penalty: 20, honor: undefined, shards: undefined, gold: 0 });
    for (const part of [texts.lostEcho, 'nic nie tracisz', 'Echo osłabione: −20%']) assert.ok(lost.includes(part), `${part}: ${lost}`);
    assert.ok(!lost.includes(texts.taken) && !lost.includes('−0'), lost);
  });

  test('a won invasion waits at the top with its spoils', async () => {
    const won = { id: 3, side: 'invader', result: 'won', other: { name: 'Bolek', level: 62, className: 'Wojownik', ...look }, at: Date.now(), revenge: false, penalty: 0, replay: true, honor: 9, shards: 5, gold: 321, materials: [], item: null, waiting: true };
    const container = await open(module({ history: [won] }));
    byClass(container, 'rift-row--claim')[0].click();
    for (const part of ['Bolek przegrywa', '321', '+5', '+9', texts.watch]) assert.ok(sheet.textContent.includes(part), `${part}: ${sheet.textContent}`);
    answers['/api/invasions/claim'] = { invasions: module({ history: [{ ...won, waiting: false }] }), text: texts.claimed };
    await press(sheet, texts.claim);
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/invasions/claim', body: { id: 3 } });
    assert.equal(byClass(container, 'rift-row--claim').length, 0);
  });

  test('the Szczelina shut: no list, and opening it again asks first', async () => {
    const container = await open(module({ open: false, targets: [target()] }));
    assert.equal(byClass(container, 'rift-list').length, 0);
    assert.ok(container.textContent.includes(texts.shutLead));
    await press(container, 'Otwórz za');
    assert.equal(page.sent.filter((one) => one.method === 'POST').length, 0);
    answers['/api/invasions/gate'] = { invasions: module(), text: texts.opened };
    await press(sheet, `${price} Punktów Systemu`);
    await settled();
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/invasions/gate', body: { open: true } });
  });

  test('the rules, each a sentence with the numbers of whoever looks', async () => {
    const container = await open(module());
    byClass(container, 'ex-square').find((one) => one.getAttribute('data-square') === 'rift-rules').click();
    const rules = sheet.find((one) => one.tagName === 'LI');
    assert.equal(rules.length, texts.rules.length);
    const said = sheet.textContent.replaceAll('\u00a0', ' ');
    assert.match(said, /na poziomach od 42 do 85/);
    assert.match(said, /najwyżej 10% złota i materiałów z tej wyprawy: z 1000 złota to 100\./);
    assert.match(said, /nawet 100% więcej HP.*nawet 90%.*najwyżej o połowę.*Przy karze 90%/);
    assert.match(said, /Echo ze SzczelinyGdy przez dobę nikt Cię nie najedzie/);
    assert.ok(!said.includes('{'), said);
  });

  test('the rewards: what the Odłamki and the Honor allow', async () => {
    const container = await open(module({ honor: 60, shards: 60 }), { part: 'nagrody' });
    assert.match(container.textContent, /140 Honoru do rangi: Harcowniczka/);
    const goods = byClass(container, 'rift-good');
    assert.equal(goods.length, shop.length);
    goods[0].click();
    answers['/api/invasions/buy'] = { invasions: module({ shards: 10 }), text: 'x' };
    await press(sheet, texts.buy);
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/invasions/buy', body: { id: shop[0].id } });
    // One it has too few Odłamki for, or too little Honor, or no mount to
    // dress, can be looked at and not bought.
    const buy = () => sheet.find((one) => one.tagName === 'BUTTON' && one.textContent.includes(texts.buy))[0];
    for (const index of [2, 3, 4]) {
      goods[index].click();
      assert.ok(sheet.textContent.includes(shop[index].name));
      assert.equal(buy().disabled ?? buy().getAttribute('disabled') !== null, true, shop[index].id);
    }
    // The frame and the aura on the character's own portrait.
    for (const [index, name] of [[2, 'portrait-frame--rift'], [3, 'aura-ring']]) {
      goods[index].click();
      assert.ok(byClass(sheet, name).length > 0, name);
    }
  });

  // „Za kolejne poziomy Honoru i Rangi w Nagrodach z Najazdu powinny być do
  // odebrania rosnące Punkty Czasu” (the author, 28.12.2026).
  test('the Punkty Czasu for the Honor: the places, the next one, and all that waits taken with one button', async () => {
    const steps = [{ honor: 25, timePoints: 15, state: 'taken' }, { honor: 50, timePoints: 25, state: 'waiting', rank: 'Zwiadowczyni' }, { honor: 100, timePoints: 35, state: 'ahead' }];
    const waiting = module({ honorGifts: { waiting: 25, steps } });
    // The square on the module's page has a dot while they wait.
    const dots = async (view) => byClass(await open(view), 'ex-square').filter((one) => one.textContent.includes(texts.rewards)).map((one) => byClass(one, 'ex-square-dot')[0].getAttribute('hidden') === null);
    assert.deepEqual([await dots(module()), await dots(waiting)], [[false], [true]]);
    const container = await open(waiting, { part: 'nagrody' });
    const [road] = byClass(container, 'rift-honor-road');
    const words = () => byClass(road, 'great-next')[0].textContent;
    const tiles = byClass(road, 'rift-step');
    assert.deepEqual(tiles.map((tile) => tile.textContent), ['1525', '2550', '35100']);
    for (const part of ['50 Honoru', '25 Punktów Czasu', 'Zwiadowczyni', texts.honorWaits]) assert.ok(words().includes(part), `${part}: ${words()}`);
    tiles[2].click();
    for (const part of ['100 Honoru', '35 Punktów Czasu', '60 / 100']) assert.ok(words().includes(part), `${part}: ${words()}`);
    answers['/api/invasions/honor'] = { invasions: module(), points: 25 };
    await press(container, 'Odbierz 25 Punktów Czasu');
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/invasions/honor', body: {} });
    // Nothing waits: no button, and the next place on the card.
    assert.ok(!container.textContent.includes('Odbierz'));
    assert.ok(byClass(container, 'great-next')[0].textContent.includes('Następny próg: 100 Honoru'));
  });

  test('the shards of the Aura Szczeliny: six in every picture, as many times before the figure as behind it, and never before its face', async () => {
    const { riftRing } = await import('../src/client/cosmetics.js');
    const drawn = { behind: [], before: [] };
    const sides = ['behind', 'before'];
    globalThis.Image = class {
      async decode() {}
    };
    globalThis.Node.prototype.getContext = () => {
      const side = sides.shift();
      return { clearRect() {}, drawImage: (...what) => drawn[side].push([what[5] + 6 - 10, what[6] + 8 - 10]) };
    };
    const parts = [];
    const [width, height] = [100, 130];
    riftRing({ add: (part) => parts.push(part) }, { box: [0, 0, width, height], within: [width, height] });
    delete globalThis.Node.prototype.getContext;
    await settled();
    const [{ at, draw }] = parts;
    at.forEach((_, index) => {
      const before = drawn.behind.length + drawn.before.length;
      draw(index);
      assert.equal(drawn.behind.length + drawn.before.length - before, 6, `picture ${index}`);
    });
    assert.equal(drawn.behind.length, drawn.before.length);
    // The face: the middle of the figure, from under its hair to its chin.
    assert.deepEqual(drawn.before.filter(([x, y]) => Math.abs(x - width / 2) < 14 && y > 0.14 * height && y < 0.34 * height), []);
  });

  test("an invaded exploration's report: the row with how it went, its window with the last fight", () => {
    let watched = 0;
    const said = { title: texts.lostDefence, text: 'Zabiera 10%', penalty: null, prize: texts.taken, revenge: 'rewanż', shards: texts.shards, honor: texts.honor, watch: texts.watch };
    const row = invasions.invasionLine({ won: false, fight: 4, invader: { name: 'Bolek', level: 62, className: 'Wojownik', ...look }, gold: 120, materials: [], item: null, texts: said }, () => (watched += 1));
    assert.match(row.textContent, /Najeźdźca wygrywa/);
    const door = [row, ...row.find((one) => one.tagName === 'BUTTON')].find((one) => one.tagName === 'BUTTON');
    door.click();
    for (const part of ['Bolek', 'Zabiera 10%', '120', 'rewanż']) assert.ok(sheet.textContent.includes(part), `${part}: ${sheet.textContent}`);
    sheet.find((one) => one.tagName === 'BUTTON' && one.textContent.includes(texts.watch))[0].click();
    assert.equal(watched, 1);
  });

  test("an echo on the report: what it brought, or that it cost nothing", () => {
    const words = { shards: texts.shards, honor: texts.honor, watch: texts.watch, noLoss: texts.noLoss, revenge: null, penalty: null };
    const line = (more) => {
      const row = invasions.invasionLine({ echo: true, fight: 4, invader: { name: 'Bolek', level: 62, className: 'Wojownik', ...look }, gold: 0, materials: [], item: null, ...more }, () => {});
      const said = row.textContent;
      [row, ...row.find((one) => one.tagName === 'BUTTON')].find((one) => one.tagName === 'BUTTON').click();
      return [said, sheet.textContent];
    };
    const won = line({ won: true, honor: 10, shards: 9, gold: 120, texts: { ...words, title: texts.wonEcho, text: 'x', prize: texts.chest } });
    assert.match(won[0], /Echo pokonaneBolek.*\+9\+10/);
    for (const part of [texts.chest, '+120']) assert.ok(won[1].includes(part), won[1]);
    const lost = line({ won: false, texts: { ...words, title: texts.lostEcho, text: 'nic nie tracisz', prize: null } });
    assert.match(lost[0], /Echo wygrywaBolek.*bez strat/);
    assert.ok(lost[1].includes('nic nie tracisz') && !lost.join().includes('−0') && !lost[1].includes(texts.taken), lost.join());
  });
});
