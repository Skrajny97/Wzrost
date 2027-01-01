// The Obniżanie poziomu's page in the Pustelnik's hut (src/client/
// hermit-level.js), on just enough of a page (helpers/narrator-page.js): its
// square in the Przestrzeń Czasu, the rules until an item is chosen, the bag's
// items, those somebody could have so apart from the rest, the item for each of
// the account's characters, the question before the work and what is asked of the
// server, where the item waits after it, and a refusal. The names are synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const { hermit } = data('settlement');
const { withQuality, ...time } = hermit.spaces.time;
const PLACE = '#/osada/hermitage';
const PAGE = { tab: 'time', sub: 'level' };
const LEVEL = '/api/settlement/hermit/level';

const item = (id, name, level, more = {}) => ({ id, base: 'sword', slot: 'weapon', slotName: 'broń', name, rarity: 'mythic', rarityName: 'mityczny', color: '#d64561', level, upgrade: 0, tier: 'Ranga III', classLevel: 25, properties: [], lines: [], ...more });
const CHARM = item(1, 'Wilczy Kieł', 242, { base: 'fang-charm', slot: 'talisman', upgrade: 4 });
const BOW = item(2, 'Orli Łuk', 238, { base: 'longbow' });
const SWORD = item(3, 'Miecz Arkony', 250, { base: 'arkona-sword' });
const person = (id, name, more = {}) => ({ id, name, classId: 'archer', appearance: 'female', skin: 'light', evolution: null, level: 34, own: false, ...more });
const PEOPLE = [person(11, 'Młodsza'), person(12, 'Średni', { classId: 'mage', appearance: 'male', level: 128 }), person(13, 'Nowa', { level: 12 }), person(1, 'Próbna', { classId: 'warrior', level: 250, own: true })];
const opening = (more = {}) => ({ people: PEOPLE, items: [CHARM.id, BOW.id], free: 7, ...more });
const lines = (...pairs) => pairs.map(([label, was, will]) => ({ label, was, will }));
const offerOf = (one, people, more = {}) => ({ itemId: one.id, level: one.level, wear: 202, label: 'Witalność', text: '+208', bound: false, people, ...more });
const YOUNG = { to: 34, gold: 39936, timePoints: 208, main: '+38', lines: lines(['Witalność', '+208', '+38'], ['Pancerz', '+4', '+4'], ['Siła', '+267', '+40']) };
const MIDDLE = { to: 128, gold: 21888, timePoints: 114, main: '+115', lines: lines(['Witalność', '+208', '+115']) };
const SHUT = { why: 'chest', from: 20, says: 'Nowa ma jeszcze zamkniętą Skrzynię Konta. Otworzy się na 20. poziomie.' };
const charm = (more = {}) => offerOf(CHARM, { 11: YOUNG, 12: MIDDLE, 13: SHUT, 1: { why: 'wears', says: 'Próbna może go założyć już teraz.' } }, more);
const bow = () => offerOf(BOW, { 11: { ...YOUNG, gold: 19584, timePoints: 204, main: '60–92' }, 12: { why: 'class', says: 'Średni nie nosi takich przedmiotów.' }, 13: SHUT, 1: { why: 'rank', from: 75, says: 'Próbna założy przedmiot tej Rangi od 75. poziomu klasy.' } }, { label: 'Obrażenia', text: '312–512', wear: 199 });

const osada = ({ level = hermit.spaces.level } = {}) => ({
  name: 'Rozstaje',
  description: 'Osada za puszczą.',
  places: [{ id: 'hermitage', name: 'Chata Pustelnika', x: 78, y: 81, resident: 'hermit' }],
  residents: [{ id: 'hermit', name: 'Sambor', title: 'pustelnik', story: 'Mieszka pod lasem.', greeting: 'Siadaj.', standing: { name: 'Obcy' }, relation: { points: 0, next: 50, line: null, now: [], then: null, grows: null }, service: 'hermit' }],
  residentRelation: { points: '{points} / {next}', pointsTop: '{points} pkt' },
  board: { slots: [], weekly: null, weeklyDone: false },
  companions: { hired: [], candidates: [], departed: [] },
  hermit: {
    path: null,
    scroll: null,
    evolution: null,
    time: { gold: 3009, daily: 30, left: 30 },
    chamber: { ...hermit.chamber, items: [] },
    quality: { floorStep: 5, floorMost: 50, items: [], pending: null },
    spaces: { ...hermit.spaces, time: { ...time, description: withQuality }, level },
  },
});

describe('the Obniżanie poziomu in the hut', () => {
  let state;
  let kept;
  // What the server answers: `asked` by the address, `done` to the work.
  const server = { osada: null, asked: {}, done: null };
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
      if (path === '/api/character') return new Response(JSON.stringify({ character: state.character }), { status: 200 });
      const { status = 200, ...answer } = (options.method === 'POST' ? server.done : server.asked[path]) ?? { status: 404, error: { code: 'item_not_found', message: 'Tego przedmiotu nie ma już w plecaku.' } };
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
  const calm = async () => {
    for (let times = 0; times < 4; times += 1) await settled();
  };
  async function hutAt(params, { view = osada(), asked = {}, ...more } = {}) {
    const { mountSettlement } = await import('../src/client/screens/settlement.js');
    Object.assign(server, { osada: view, done: null, asked: { [LEVEL]: { level: opening() }, [`${LEVEL}?itemId=${CHARM.id}`]: { offer: charm() }, [`${LEVEL}?itemId=${BOW.id}`]: { offer: bow() }, ...asked } });
    sheet.node.close();
    sheet.node.replaceChildren();
    page.sent.length = 0;
    state.character = { id: 1, name: 'Próbna', level: 250, classLevel: 267, gold: 1000000, features: [], activity: null, bag: [CHARM, BOW, SWORD], equipment: {}, timePoints: 300, timePointsGain: { since: Date.now(), minutes: 30 }, ...more };
    const screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    const mounted = mountSettlement(screen, { params: { place: 'hermitage', ...params } });
    await calm();
    return { screen, leave: () => (mounted.unmount(), screen.remove()) };
  }
  const tap = async (node) => {
    node.click();
    await calm();
  };
  // The work asked for and told by the scene to its end.
  const work = async (screen) => {
    await tap(button(sheet.node, 'Obniż'));
    for (let times = 0; times < 100 && withClass(screen, 'quality-side--better').length === 0; times += 1) await settled();
    await calm();
  };
  const inSheet = (name) => sheet.node.find((one) => one.tagName === 'BUTTON' && one.getAttribute('aria-label')?.startsWith(name))[0];
  async function pick(screen, name) {
    await tap(withClass(screen, 'glass-spot--left')[0]);
    await tap(inSheet(name));
  }
  async function forWhom(screen, name) {
    await tap(withClass(screen, 'glass-who')[0]);
    await tap(withClass(sheet.node, 'level-who').find((one) => one.textContent.includes(name)));
  }
  const sides = (screen) => withClass(screen, 'quality-side').map((one) => [words(one, 'quality-side-label')[0], words(one, 'level-side')[0], words(one, 'quality-line')[0].replace(/\s/g, ' '), words(one, 'level-fits')[0]]);

  test('a fourth square in the Przestrzeń Czasu, where the server has it', async () => {
    const squares = (screen) => withClass(screen, 'combat-door').map((door) => door.getAttribute('href').slice(PLACE.length));
    const here = await hutAt({ tab: 'time' });
    assert.deepEqual(squares(here.screen), ['/time/points', '/time/chamber', '/time/quality', '/time/level']);
    assert.match(withClass(here.screen, 'combat-door')[3].textContent, /Obniżanie poziomuDla innej Twojej postaci/);
    assert.equal(page.sent.some(({ path }) => path.startsWith(LEVEL)), false);
    here.leave();
    // A page newer than its server for a moment of a release.
    const without = await hutAt(PAGE, { view: osada({ level: null }) });
    assert.deepEqual(squares(without.screen), ['/time/points', '/time/chamber', '/time/quality']);
    without.leave();
  });

  test('the rules until an item is chosen, and the bag: what somebody could have so, and the rest dimmed, each with its level', async () => {
    const { screen, leave } = await hutAt(PAGE);
    assert.deepEqual(words(screen, 'quality-lead'), [hermit.spaces.level.description]);
    assert.deepEqual(words(screen, 'chamber-hint'), ['Rzadkość, afiksy, jakość, ulepszenia, gwiazdki i kamień zostają, maleją tylko liczby.', 'Kowal nie podniesie już poziomu takiego przedmiotu.']);
    assert.equal(withClass(screen, 'glass-who').length + withClass(screen, 'quality-draw').length, 0);
    await tap(withClass(screen, 'glass-spot--left')[0]);
    assert.deepEqual(words(sheet.node, 'field-label'), ['Dla Twoich postaci', 'Nie ma dla kogo obniżyć']);
    const tiles = withClass(sheet.node, 'quality-pick').map((tile) => [tile.find((one) => one.tagName === 'BUTTON')[0].getAttribute('aria-label').split(',')[0], words(tile, 'quality-pick-percent')[0], tile.classList.contains('chamber-bag-off')]);
    assert.deepEqual(tiles.sort((a, b) => a[0].localeCompare(b[0], 'pl')), [['Miecz Arkony', '250', true], ['Orli Łuk', '238', false], ['Wilczy Kieł +4', '242', false]]);
    await tap(inSheet('Miecz Arkony'));
    assert.match(page.toastBox.textContent, /Nie ma dla kogo go obniżyć\./);
    assert.equal(withClass(screen, 'quality-side').length, 0);
    leave();
    const empty = await hutAt(PAGE, { bag: [], asked: { [LEVEL]: { level: opening({ items: [] }) } } });
    await tap(withClass(empty.screen, 'glass-spot--left')[0]);
    assert.match(sheet.node.textContent, /Plecak jest pusty/);
    empty.leave();
  });

  test('loot that comes while the page is open is asked about before the list shows it, and the same bag is not asked about twice', async () => {
    const { screen, leave } = await hutAt(PAGE, { bag: [CHARM] });
    const asks = () => page.sent.filter(({ path }) => path === LEVEL).length;
    await tap(withClass(screen, 'glass-spot--left')[0]);
    assert.deepEqual([asks(), words(sheet.node, 'field-label')], [1, ['Dla Twoich postaci']]);
    await tap(button(sheet.node, 'Zamknij'));
    state.character = { ...state.character, bag: [CHARM, BOW] };
    server.asked[LEVEL] = { level: opening() };
    await tap(withClass(screen, 'glass-spot--left')[0]);
    assert.deepEqual([asks(), words(sheet.node, 'quality-pick-percent').sort()], [2, ['238', '242']]);
    leave();
  });

  test('an item chosen: as it is and as the first character that can have it would get it; another character, another level and price; who cannot says why', async () => {
    const { screen, leave } = await hutAt(PAGE);
    await pick(screen, 'Wilczy Kieł');
    assert.deepEqual(page.sent.filter(({ path }) => path.startsWith(LEVEL)).map(({ path }) => path), [LEVEL, `${LEVEL}?itemId=${CHARM.id}`]);
    assert.deepEqual(sides(screen), [['Teraz', 'poz. 242', 'Witalność +208', 'pasuje od 202. poziomu'], ['Młodsza', 'poz. 34', 'Witalność +38', 'pasuje od razu']]);
    assert.match(words(screen, 'quality-cost')[0], /39\s936 złota.*208 Punktów Czasu/);
    await tap(withClass(screen, 'glass-who')[0]);
    assert.deepEqual(withClass(sheet.node, 'level-who').map((one) => [words(one, 'people-name')[0], words(one, 'people-line')[0], one.classList.contains('level-who--off'), one.getAttribute('aria-pressed')]), [['Młodsza', '34. poziom', false, 'true'], ['Średni', '128. poziom', false, 'false'], ['Nowa', 'od 20. poziomu', true, 'false'], ['Próbna', 'już go założy', true, 'false']]);
    await tap(withClass(sheet.node, 'level-who')[2]);
    assert.match(page.toastBox.textContent, /Nowa ma jeszcze zamkniętą Skrzynię Konta/);
    await tap(withClass(sheet.node, 'level-who')[1]);
    assert.deepEqual(sides(screen)[1], ['Średni', 'poz. 128', 'Witalność +115', 'pasuje od razu']);
    assert.match(words(screen, 'quality-cost')[0], /21\s888 złota.*114 Punktów Czasu/);
    // The next item for the same one, where it can have it, else for the first that can.
    await pick(screen, 'Orli Łuk');
    assert.deepEqual(sides(screen), [['Teraz', 'poz. 238', 'Obrażenia 312–512', 'pasuje od 199. poziomu'], ['Młodsza', 'poz. 34', 'Obrażenia 60–92', 'pasuje od razu']]);
    await tap(withClass(screen, 'glass-who')[0]);
    assert.deepEqual(words(sheet.node, 'people-line'), ['34. poziom', 'inna klasa', 'od 20. poziomu', 'za wysoka Ranga']);
    leave();
  });

  test('the question shows every number that changes; a no does nothing, a yes sends what was shown, and the item waits for its character', async () => {
    const { screen, leave } = await hutAt(PAGE);
    await pick(screen, 'Wilczy Kieł');
    await tap(withClass(screen, 'quality-draw')[0]);
    assert.match(sheet.node.textContent, /Obniżyć do 34\. poziomu\?/);
    assert.match(sheet.node.textContent, /Nie da się tego odwrócić: Kowal nie podniesie już poziomu tego przedmiotu\. Przedmiot będzie też na stałe przypisany do konta\./);
    assert.deepEqual(withClass(sheet.node, 'level-lines')[0].children.map((row) => row.textContent), ['Poziom24234', 'Witalność+208+38', 'Siła+267+40']);
    page.sent.length = 0;
    await tap(button(sheet.node, 'Anuluj'));
    assert.deepEqual([page.sent, sides(screen)[0][0]], [[], 'Teraz']);
    await tap(withClass(screen, 'quality-draw')[0]);
    server.done = { lowered: {}, level: opening({ items: [BOW.id], free: 6 }), character: { ...state.character, gold: 960064, timePoints: 92, bag: [BOW, SWORD] } };
    await work(screen);
    assert.deepEqual(page.sent.map(({ method, path, body }) => [method, path, body]), [
      ['POST', '/api/settlement/hermit', { service: 'level', itemId: CHARM.id, characterId: 11, to: 34, gold: 39936, timePoints: 208 }],
      ['GET', '/api/settlement', null],
    ]);
    assert.deepEqual(sides(screen), [['Przedtem', 'poz. 242', 'Witalność +208', 'pasuje od 202. poziomu'], ['Młodsza', 'poz. 34', 'Witalność +38', 'pasuje od razu']]);
    assert.deepEqual(withClass(screen, 'quality-side').map((one) => one.classList.contains('quality-side--better')), [false, true]);
    assert.deepEqual(words(screen, 'quality-lead'), ['Czeka na nią w Skrzyni Konta.']);
    assert.equal(withClass(screen, 'glass-spot').length + withClass(screen, 'quality-draw').length, 0);
    await tap(button(screen, 'Wybierz następny przedmiot'));
    assert.deepEqual(words(screen, 'quality-lead'), [hermit.spaces.level.description]);
    await tap(withClass(screen, 'glass-spot--left')[0]);
    assert.equal(inSheet('Wilczy Kieł'), undefined);
    leave();
  });

  test('one bound already is not said to become so; for a man it waits for him, for the character itself it stays in the bag', async () => {
    const own = { ...YOUNG, to: 250 };
    for (const [name, text, people] of [['Średni', 'Czeka na niego w Skrzyni Konta.', { 12: MIDDLE }], ['Próbna', 'Leży w Twoim plecaku.', { 1: own }]]) {
      const { screen, leave } = await hutAt(PAGE, { asked: { [`${LEVEL}?itemId=${CHARM.id}`]: { offer: charm({ bound: true, people: { ...charm().people, 11: SHUT, ...people } }) }, [LEVEL]: { level: opening({ free: name === 'Próbna' ? 0 : 7 }) } } });
      await pick(screen, 'Wilczy Kieł');
      if (sides(screen)[1][0] !== name) await forWhom(screen, name);
      await tap(withClass(screen, 'quality-draw')[0]);
      assert.doesNotMatch(sheet.node.textContent, /przypisze się/);
      server.done = { lowered: {}, level: opening(), character: state.character };
      await work(screen);
      assert.deepEqual(words(screen, 'quality-lead'), [text]);
      leave();
    }
  });

  test('no work without the gold, the points or a place in the Skrzynia Konta, and each says why', async () => {
    const said = async (more, free = 7) => {
      const { screen, leave } = await hutAt(PAGE, { ...more, asked: { [LEVEL]: { level: opening({ free }) } } });
      await pick(screen, 'Wilczy Kieł');
      const [work] = withClass(screen, 'quality-draw');
      const told = [work.textContent, off(work), withClass(screen, 'quality-cost--missing').length];
      leave();
      return told;
    };
    assert.deepEqual(await said({}), ['Obniż poziom', false, 0]);
    assert.deepEqual(await said({ gold: 39935 }), ['Brakuje złota', true, 1]);
    assert.deepEqual(await said({ timePoints: 207 }), ['Brakuje Punktów Czasu', true, 1]);
    assert.deepEqual(await said({}, 0), ['Skrzynia Konta jest pełna', true, 0]);
  });

  test('refused, the page asks again and shows what is there now; an item gone leaves the glass empty', async () => {
    const { screen, leave } = await hutAt(PAGE);
    await pick(screen, 'Wilczy Kieł');
    await tap(withClass(screen, 'quality-draw')[0]);
    server.done = { status: 409, error: { code: 'offer_changed', message: 'Poziom albo cena zmieniły się w międzyczasie. Sprawdź je jeszcze raz.' } };
    server.asked[`${LEVEL}?itemId=${CHARM.id}`] = { offer: charm({ people: { ...charm().people, 11: { ...YOUNG, to: 35, gold: 39744, timePoints: 207, main: '+39' } } }) };
    await tap(button(sheet.node, 'Obniż'));
    assert.match(page.toastBox.textContent, /Poziom albo cena zmieniły się w międzyczasie/);
    assert.deepEqual(sides(screen)[1], ['Młodsza', 'poz. 35', 'Witalność +39', 'pasuje od razu']);
    assert.equal(off(withClass(screen, 'quality-draw')[0]), false);
    await tap(withClass(screen, 'quality-draw')[0]);
    server.done = { status: 404, error: { code: 'item_not_found', message: 'Tego przedmiotu nie ma już w plecaku.' } };
    delete server.asked[`${LEVEL}?itemId=${CHARM.id}`];
    await tap(button(sheet.node, 'Obniż'));
    assert.deepEqual(words(screen, 'quality-lead'), [hermit.spaces.level.description]);
    assert.equal(withClass(screen, 'glass-spot--empty').length, 1);
    leave();
  });

  test('the simplified mode shows the Moc it gives the one it is for, with the change from what they wear, and the other numbers under „Szczegóły”', async () => {
    const powered = charm({ people: { ...charm().people, 11: { ...YOUNG, power: { now: 27290, item: 5760, change: 100 } } } });
    const { screen, leave } = await hutAt(PAGE, { simpleMode: true, asked: { [`${LEVEL}?itemId=${CHARM.id}`]: { offer: powered } } });
    await pick(screen, 'Wilczy Kieł');
    assert.deepEqual(sides(screen).map((side) => side[2]), ['Moc 27 290', 'Moc 5760 +100']);
    await tap(withClass(screen, 'quality-draw')[0]);
    assert.match(words(sheet.node, 'simple-anvil')[0].replace(/\s/g, ' '), /^Moc przedmiotu: 27 290 → 5760 −21 530$/);
    assert.deepEqual(withClass(sheet.node, 'level-lines').map((list) => list.children.map((row) => row.textContent)), [['Poziom24234'], ['Witalność+208+38', 'Siła+267+40']]);
    await tap(button(sheet.node, 'Anuluj'));
    leave();
  });

  test('afterwards the item’s card says who changed its level, and the smith’s why he no longer raises it', async () => {
    const { smithLines } = await import('../src/client/screens/character.js');
    const said = (one) => smithLines(one).filter(Boolean).map((line) => line.textContent);
    assert.deepEqual(said({}), []);
    assert.deepEqual(said({ leveled: true }), ['Żelisław już przekuł go na wyższy poziom: drugi raz się nie da.']);
    for (const before of [{}, { leveled: true }]) assert.deepEqual(said({ ...before, lowered: true }), ['Pustelnik obniżył jego poziom, więc Żelisław już go nie podniesie.']);

    const scroll = { price: 1200, daily: 3, left: 3, have: 0 };
    const smith = (items) => ({
      ...osada(),
      places: [{ id: 'forge', name: 'Kuźnia', x: 56, y: 31, resident: 'smith' }],
      residents: [{ id: 'smith', name: 'Żelisław', title: 'kowal', story: 'Kuje od świtu.', greeting: 'Czego szukasz?', standing: { name: 'Obcy' }, relation: { points: 0, next: 50, line: null, now: [], then: null, grows: null }, service: 'forge' }],
      forge: { scroll, steadyScroll: scroll, topName: 'epicki', best: false, discount: 0, trade: { today: 0, daily: 10, per: 1250, next: 1250 }, items },
    });
    for (const lowered of [false, true]) {
      const { screen, leave } = await hutAt({ place: 'forge' }, { view: smith([{ id: CHARM.id, name: CHARM.name, level: 34, ...(lowered && { lowered }) }]) });
      const [card] = screen.find((one) => one.getAttribute?.('data-guide') === 'forge-level');
      assert.equal(card.textContent.includes('Gdy Pustelnik obniży poziom przedmiotu, kowal już go nie podniesie.'), lowered);
      leave();
    }
  });
});
