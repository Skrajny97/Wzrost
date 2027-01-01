// The Losowanie jakości's page in the Pustelnik's hut (src/client/
// hermit-quality.js), on just enough of a page (helpers/narrator-page.js): its
// square in the Przestrzeń Czasu only where the server has it, the rules until
// an item is chosen, the items to pick from, the character's own, its
// companions' and those on the racks, a draw and the choice it leaves, a choice
// found waiting, and a refusal. The names are synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const { hermit } = data('settlement');
const { withQuality, ...time } = hermit.spaces.time;
const PLACE = '#/osada/hermitage';
const PAGE = { tab: 'time', sub: 'quality' };

const item = (id, name, more = {}) => ({ id, base: 'sword', slot: 'weapon', slotName: 'broń', name, rarity: 'legendary', rarityName: 'legendarny', color: '#d9822b', level: 250, tier: 'Ranga XII', classLevel: 250, properties: [], lines: [], ...more });
const SWORD = item(1, 'Miecz Arkony');
const MAIL = item(2, 'Zbroja Batorego', { base: 'chainmail', slot: 'chest' });
const PLAIN = item(3, 'Stary miecz', { level: 9, tier: 'Ranga I', classLevel: null });
const OLD = item(4, 'Dawny hełm', { base: 'helmet', slot: 'head', classLevel: 200 });
const RACKED = item(5, 'Łuk Chorsa', { base: 'bow' });
const HIS = item('ignored', 'Tarcza Białoboga', { base: 'shield', slot: 'offhand' });
const HIS_ID = 'c:2026-W48:1:offhand';
const side = (percent, text, power) => ({ percent, label: 'Obrażenia', text, ...(power && { power }) });
const offer = (id, percent, more = {}) => ({ id, gold: 24000, timePoints: 20, floor: 0, now: side(percent, `${percent * 10}–${percent * 20}`, percent * 100), best: side(100, '1000–2000', 10000), ...more });
const offers = () => [offer(SWORD.id, 62), offer(HIS_ID, 8, { companionId: '2026-W48:1', slot: 'offhand' }), offer(MAIL.id, 30, { floor: 15, gold: 46875 }), offer(RACKED.id, 44, { item: RACKED })];
const waitingFor = (one, old, fresh) => ({ id: one.id, item: one, old: side(old, `${old * 10}–${old * 20}`, old * 100), fresh: side(fresh, `${fresh * 10}–${fresh * 20}`, fresh * 100) });

const osada = (quality) => ({
  name: 'Rozstaje',
  description: 'Osada za puszczą.',
  places: [{ id: 'hermitage', name: 'Chata Pustelnika', x: 78, y: 81, resident: 'hermit' }],
  residents: [{ id: 'hermit', name: 'Sambor', title: 'pustelnik', story: 'Mieszka pod lasem.', greeting: 'Siadaj.', standing: { name: 'Obcy' }, relation: { points: 0, next: 50, line: null, now: [], then: null, grows: null }, service: 'hermit' }],
  residentRelation: { points: '{points} / {next}', pointsTop: '{points} pkt' },
  board: { slots: [], weekly: null, weeklyDone: false },
  companions: { hired: [{ id: '2026-W48:1', name: 'Dobrogost', wear: [{ slot: 'weapon', slotName: 'broń', item: null }, { slot: 'offhand', slotName: 'druga ręka', item: HIS }] }], candidates: [], departed: [] },
  hermit: {
    path: null,
    scroll: null,
    evolution: null,
    time: { gold: 3009, daily: 30, left: 30 },
    chamber: { ...hermit.chamber, items: [] },
    ...(quality && { quality: { floorStep: 5, floorMost: 50, items: offers(), pending: null, ...quality } }),
    spaces: quality ? { ...hermit.spaces, time: { ...time, description: withQuality } } : { ...hermit.spaces, time, quality: undefined },
  },
});

describe('the Losowanie jakości in the hut', () => {
  let state;
  let kept;
  const server = { osada: null, answer: null };
  const sheet = {};
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { fetch: globalThis.fetch, content: state.content, remove: globalThis.window.removeEventListener, location: globalThis.location, element: globalThis.HTMLElement, find: globalThis.document.querySelector, image: globalThis.Image, context: globalThis.Node.prototype.getContext, scrollBy: globalThis.window.scrollBy };
    state.content = { ...state.content, animations: data('animations'), rarities: data('rarities'), cards: null };
    globalThis.HTMLElement = globalThis.Node;
    globalThis.location = { hash: PLACE, replace() {} };
    globalThis.window.removeEventListener = () => {};
    globalThis.window.scrollBy = () => {};
    // No picture is drawn here: the scene shows nothing and plays at once.
    globalThis.Image = class {
      set src(_) {
        queueMicrotask(() => this.onerror());
      }
    };
    globalThis.Node.prototype.getContext = () => ({});
    sheet.node = globalThis.document.createElement('dialog');
    globalThis.document.body.append(sheet.node);
    globalThis.document.querySelector = (selector) => (selector === '#sheet' ? sheet.node : kept.find(selector));
    globalThis.fetch = async (path, options) => {
      page.sent.push({ method: options.method, path, body: options.body ? JSON.parse(options.body) : null });
      if (path === '/api/settlement') return new Response(JSON.stringify({ settlement: server.osada }), { status: 200 });
      const { status = 200, ...answer } = server.answer ?? {};
      return new Response(JSON.stringify(answer), { status });
    };
  });
  after(() => {
    Object.assign(globalThis, { fetch: kept.fetch, location: kept.location });
    Object.assign(globalThis.window, { removeEventListener: kept.remove, scrollBy: kept.scrollBy });
    if (kept.element) globalThis.HTMLElement = kept.element;
    else delete globalThis.HTMLElement;
    if (kept.image) globalThis.Image = kept.image;
    else delete globalThis.Image;
    globalThis.Node.prototype.getContext = kept.context;
    globalThis.document.querySelector = kept.find;
    state.content = kept.content;
  });

  const withClass = (node, name) => node.find((one) => one.classList.contains(name));
  const words = (node, name) => withClass(node, name).map((one) => one.textContent);
  const off = (node) => node.getAttribute('disabled') !== null;
  const button = (node, text) => node.find((one) => one.tagName === 'BUTTON' && one.textContent === text)[0];
  async function hutAt(params, view, more = {}) {
    const { mountSettlement } = await import('../src/client/screens/settlement.js');
    Object.assign(server, { osada: view, answer: null });
    sheet.node.close();
    sheet.node.replaceChildren();
    page.sent.length = 0;
    state.character = { id: 1, name: 'Próbna', level: 250, classLevel: 250, gold: 1000000, features: [], activity: null, bag: [MAIL, PLAIN, OLD], equipment: { weapon: SWORD, head: null }, timePoints: 300, timePointsGain: { since: Date.now(), minutes: 30 }, ...more };
    const screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    const mounted = mountSettlement(screen, { params: { place: 'hermitage', ...params } });
    await settled();
    return { screen, leave: () => (mounted.unmount(), screen.remove()) };
  }
  // The item picked from the list over the page.
  async function pick(screen, name) {
    withClass(screen, 'glass-spot--left')[0].click();
    sheet.node.find((one) => one.tagName === 'BUTTON' && one.getAttribute('aria-label')?.startsWith(name))[0].click();
    await settled();
  }

  test('a square in the Przestrzeń Czasu only where the server has it; its address shows the squares there are without it', async () => {
    const without = await hutAt({ tab: 'time' }, osada(null));
    const squares = (screen) => withClass(screen, 'combat-door').map((door) => door.getAttribute('href').slice(PLACE.length));
    assert.deepEqual(squares(without.screen), ['/time/points', '/time/chamber', '/time/level']);
    assert.ok(without.screen.textContent.includes(time.description));
    without.leave();
    const address = await hutAt(PAGE, osada(null));
    assert.deepEqual(squares(address.screen), ['/time/points', '/time/chamber', '/time/level']);
    address.leave();
    const here = await hutAt({ tab: 'time' }, osada({}));
    assert.deepEqual(squares(here.screen), ['/time/points', '/time/chamber', '/time/quality', '/time/level']);
    assert.ok(here.screen.textContent.includes(withQuality));
    assert.match(withClass(here.screen, 'combat-door')[2].textContent, /Losowanie jakościZa złoto i Punkty Czasu/);
    here.leave();
  });

  test('a choice that waits lights the way to it: the Osada’s board, the Przestrzeń Czasu and its square', async () => {
    const { hermitWaits } = await import('../src/client/hermit.js');
    const waiting = osada({ pending: waitingFor(SWORD, 62, 88) });
    assert.deepEqual([osada(null), osada({}), waiting].map((view) => hermitWaits(view.hermit)), [false, false, true]);
    const hut = await hutAt({}, waiting);
    const lit = (screen) => withClass(screen, 'combat-door').filter((door) => withClass(door, 'community-dot').some((dot) => dot.getAttribute('aria-label') === 'jakość czeka na Twój wybór')).map((door) => door.getAttribute('href').slice(PLACE.length));
    assert.deepEqual(lit(hut.screen), ['/time']);
    hut.leave();
    const space = await hutAt({ tab: 'time' }, waiting);
    assert.deepEqual(lit(space.screen), ['/time/quality']);
    assert.match(withClass(space.screen, 'combat-door')[2].textContent, /Wybierz jakość/);
    space.leave();
  });

  test('the rules until an item is chosen, and the items: those worn, those of each companion, the bag and the racks, each with its quality', async () => {
    const { screen, leave } = await hutAt(PAGE, osada({}));
    assert.deepEqual(words(screen, 'quality-lead'), [hermit.spaces.quality.description]);
    assert.match(words(screen, 'chamber-hint').join(' '), /wysoka trafia się rzadko.*za każdym razem o 5%, aż do 50%\. Rośnie też cena\. Jeśli wypadnie gorsza, zostawisz tę, którą masz\./);
    assert.equal(withClass(screen, 'quality-draw').length, 0);
    withClass(screen, 'glass-spot--left')[0].click();
    assert.deepEqual(words(sheet.node, 'field-label'), ['Założone', 'Nosi Dobrogost', 'Plecak', 'Na stojakach w Zbrojowni']);
    const tiles = withClass(sheet.node, 'quality-pick').map((tile) => [tile.find((one) => one.tagName === 'BUTTON')[0].getAttribute('aria-label').split(',')[0], withClass(tile, 'quality-pick-percent')[0].textContent, tile.classList.contains('chamber-bag-off')]);
    assert.deepEqual(tiles.slice(0, 2), [['Miecz Arkony', '62%', false], ['Tarcza Białoboga', '8%', false]]);
    assert.deepEqual(tiles.slice(2, 5).sort((a, b) => a[0].localeCompare(b[0], 'pl')), [['Dawny hełm', '–', true], ['Stary miecz', '–', true], ['Zbroja Batorego', '30%', false]]);
    assert.deepEqual(tiles[5], ['Łuk Chorsa', '44%', false]);
    const told = (name) => {
      sheet.node.find((one) => one.tagName === 'BUTTON' && one.getAttribute('aria-label')?.startsWith(name))[0].click();
      return page.toastBox.textContent;
    };
    assert.match(told('Stary miecz'), /Przedmioty Rangi I nie mają jakości\./);
    assert.match(told('Dawny hełm'), /powstał według starszych zasad/);
    leave();
  });

  test('an item chosen: its quality beside what a draw can give, and the price; the draw is asked for once and the choice shown, then kept', async () => {
    const { screen, leave } = await hutAt(PAGE, osada({}));
    await pick(screen, 'Zbroja Batorego');
    assert.deepEqual(words(screen, 'quality-side-label'), ['Teraz', 'Nowa']);
    assert.deepEqual(words(screen, 'quality-percent'), ['30%', '15–100%']);
    assert.deepEqual(words(screen, 'quality-line'), ['Obrażenia 300–600', 'najwyżej 1000–2000']);
    assert.match(words(screen, 'quality-cost')[0], /46\s875 złota.*20 Punktów Czasu/);
    page.sent.length = 0;
    server.answer = { gold: 46875, timePoints: 20, quality: { floorStep: 5, floorMost: 50, items: offers(), pending: waitingFor(MAIL, 30, 91) } };
    withClass(screen, 'quality-draw')[0].click();
    await settled();
    await settled();
    assert.deepEqual(page.sent, [{ method: 'POST', path: '/api/settlement/hermit', body: { service: 'quality', itemId: MAIL.id } }]);
    assert.deepEqual(words(screen, 'quality-percent'), ['30%', '91%']);
    assert.deepEqual(words(screen, 'quality-keep'), ['Zostaw 30%', 'Weź 91%']);
    assert.deepEqual(withClass(screen, 'quality-side').map((one) => one.classList.contains('quality-side--better')), [false, true]);
    assert.equal(withClass(screen, 'quality-draw').length + withClass(screen, 'glass-spot--left').length, 0);
    page.sent.length = 0;
    const after = { floorStep: 5, floorMost: 50, items: [offer(MAIL.id, 91, { floor: 20, gold: 48000 })], pending: null };
    server.answer = { kept: { fresh: true }, quality: after };
    server.osada = osada(after);
    button(screen, 'Weź 91%').click();
    await settled();
    await settled();
    assert.deepEqual(page.sent.map(({ path, body }) => [path, body]), [['/api/settlement/hermit', { service: 'quality-keep', fresh: true }], ['/api/settlement', null]]);
    assert.deepEqual(words(screen, 'quality-percent'), ['91%', '20–100%']);
    assert.match(words(screen, 'quality-cost')[0], /48\s000 złota/);
    assert.equal(off(button(screen, 'Losuj jakość')), false);
    leave();
  });

  test('what a companion wears is drawn by its companion and slot, and the page says who wears it', async () => {
    const { screen, leave } = await hutAt(PAGE, osada({}));
    await pick(screen, 'Tarcza Białoboga');
    assert.match(words(screen, 'quality-name')[0], /Tarcza Białoboga.*Nosi Dobrogost/);
    page.sent.length = 0;
    server.answer = { quality: { floorStep: 5, floorMost: 50, items: offers(), pending: waitingFor({ ...HIS, id: HIS_ID }, 8, 3) } };
    withClass(screen, 'quality-draw')[0].click();
    await settled();
    await settled();
    assert.deepEqual(page.sent[0].body, { service: 'quality', companionId: '2026-W48:1', slot: 'offhand' });
    // A worse one: the old one is the better, and may be kept.
    assert.deepEqual(withClass(screen, 'quality-side').map((one) => one.classList.contains('quality-side--better')), [true, false]);
    assert.deepEqual(words(screen, 'quality-keep'), ['Zostaw 8%', 'Weź 3%']);
    leave();
  });

  test('a page opened on a choice that waits shows it at once, whatever list its item is in', async () => {
    const lost = item(99, 'Zbroja ze schowka', { base: 'chainmail', slot: 'chest' });
    const { screen, leave } = await hutAt(PAGE, osada({ pending: waitingFor(lost, 62, 40) }));
    assert.match(words(screen, 'quality-name')[0], /Zbroja ze schowka/);
    assert.deepEqual(words(screen, 'quality-keep'), ['Zostaw 62%', 'Weź 40%']);
    page.sent.length = 0;
    server.answer = { kept: { fresh: false }, quality: { floorStep: 5, floorMost: 50, items: offers(), pending: null } };
    server.osada = osada({});
    button(screen, 'Zostaw 62%').click();
    await settled();
    await settled();
    assert.deepEqual(page.sent[0].body, { service: 'quality-keep', fresh: false });
    leave();
  });

  test('refused, the Osada is asked again, and the choice left by another page shows', async () => {
    const { screen, leave } = await hutAt(PAGE, osada({}));
    await pick(screen, 'Miecz Arkony');
    page.sent.length = 0;
    server.answer = { status: 409, error: { code: 'choose_first', message: 'Najpierw wybierz jakość z poprzedniego losowania.' } };
    server.osada = osada({ pending: waitingFor(MAIL, 30, 91) });
    withClass(screen, 'quality-draw')[0].click();
    await settled();
    await settled();
    assert.ok(page.sent.some(({ path }) => path === '/api/settlement'));
    assert.match(words(screen, 'quality-name')[0], /Zbroja Batorego/);
    assert.deepEqual(words(screen, 'quality-keep'), ['Zostaw 30%', 'Weź 91%']);
    leave();
  });

  test('no draw without the gold, without the points or past 100%, and each says why; the simplified mode shows the Moc', async () => {
    const drawWords = async (more, quality = {}) => {
      const { screen, leave } = await hutAt(PAGE, osada(quality), more);
      await pick(screen, 'Miecz Arkony');
      const [draw] = withClass(screen, 'quality-draw');
      const said = [draw.textContent, off(draw), withClass(screen, 'quality-cost--missing').length, words(screen, 'quality-line')];
      leave();
      return said;
    };
    const lines = ['Obrażenia 620–1240', 'najwyżej 1000–2000'];
    assert.deepEqual(await drawWords({}), ['Losuj jakość', false, 0, lines]);
    assert.deepEqual(await drawWords({ gold: 23999 }), ['Brakuje złota', true, 1, lines]);
    assert.deepEqual(await drawWords({ timePoints: 19 }), ['Brakuje Punktów Czasu', true, 1, lines]);
    assert.deepEqual(await drawWords({}, { items: [offer(SWORD.id, 100)] }), ['Lepiej się nie da', true, 0, ['Obrażenia 1000–2000', 'najwyżej 1000–2000']]);
    const simple = await drawWords({ simpleMode: true });
    assert.deepEqual(simple[3].map((line) => line.replace(/\s/g, ' ')), ['Moc 6200', 'najwyżej 10 000']);
  });
});
