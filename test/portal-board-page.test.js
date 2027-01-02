// The Portale as a map (src/client/portal-board.js; the author, 2.12.2026:
// „Portale też przeróbmy na mapę z PixelLab z 6 portalami i tylko stopniami
// przy nich. Tak żeby klikało się w dany Portal na mapie a nie paski
// banery”, the look chosen in 1437 A), on just enough of a page
// (helpers/narrator-page.js): the
// six portals each a place on the map with only its stage on its plate, the
// stage to fight for next, or the one won in gold with a padlock while no
// higher one is open, and stage 1 in a portal never entered; the Portal
// Złota and its plate marked for the narrator; "Wyczyść wszystkie (N)" over
// the map. On a phone a tap opens the portal's sheet with all its card had
// (the next fight with its loot and a few stages at one tap, the
// companions, the sweep with the sweeps left), and a sweep there is answered
// in the sheet and on the map; on a computer the panel beside the map shows
// the portal picked. The cards of before are gone.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { rulesOf } from './helpers/rules-window.js';

const page = narratorPage();

const PORTALS = [
  { id: 'gold', name: 'Portal Złota', description: 'Wrota do skarbca Systemu. Za wygraną zgarniesz złoto.', art: 'portal-gold', loot: 'gold', resource: null },
  { id: 'wood', name: 'Portal Drewna', description: 'Wrota do puszczy, której nie ma na mapach. Za wygraną zgarniesz drewno.', art: 'portal-wood', loot: 'resource', resource: 'wood' },
  { id: 'stone', name: 'Portal Kamienia', description: 'Wrota do kamieniołomu Systemu. Za wygraną zgarniesz kamień.', art: 'portal-stone', loot: 'resource', resource: 'stone' },
  { id: 'ore', name: 'Portal Rudy', description: 'Wrota do głębokich sztolni. Za wygraną zgarniesz rudę żelaza.', art: 'portal-ore', loot: 'resource', resource: 'iron-ore' },
  { id: 'materials', name: 'Portal Materiałów', description: 'Wrota do legowisk stworów.', art: 'portal-materials', loot: 'material', resource: null },
  { id: 'parts', name: 'Portal Części', description: 'Wrota do zbrojowni Systemu. Za wygraną zgarniesz części do rzemiosła.', art: 'portal-parts', loot: 'part', resource: null },
];
// The part a stage of the Portal Części pays, as the server names it
// (portalPart, 1451 A: ścinki up to stage 149, rzemienie from 150, okucia
// from 300); none for the other portals.
const partOf = (portal, stage) => (portal.loot !== 'part' ? null : stage >= 300 ? 'Okucia' : stage >= 150 ? 'Rzemienie' : 'Ścinki');
// A character of level 150: the Portal Złota at the top open now, the
// others lower, some of today's sweeps used, the Portal Części never
// entered.
const BEST = { gold: 150, wood: 142, stone: 121, ore: 97, materials: 135, parts: 0 };
const LEFT = { gold: 0, wood: 3, stone: 5, ore: 2, materials: 4, parts: 0 };
const portalsView = (left = LEFT, top = BEST) => ({
  sweepsPerDay: 5,
  maxStage: 500,
  lootMinutes: 72,
  pieceMinutes: 90,
  companions: ['Bogna'],
  portals: PORTALS.map((portal) => {
    const best = top[portal.id];
    const next = best + 1 <= 150 ? best + 1 : null;
    return {
      ...portal,
      best,
      next,
      nextLoot: next && next * 5,
      nextPart: next && partOf(portal, next),
      sweepLoot: best > 0 ? best * 5 - 35 : null,
      sweepPart: best > 0 ? partOf(portal, best) : null,
      sweepsLeft: best > 0 ? left[portal.id] : 0,
    };
  }),
});

const SERIES = {
  options: [
    { id: 'five', label: '×5', hint: 'Walcz o 5 kolejnych stopni naraz.' },
    { id: 'ten', label: '×10', hint: 'Walcz o 10 kolejnych stopni naraz.' },
    { id: 'max', label: 'Do oporu', hint: 'Walcz o kolejne stopnie aż do pierwszej porażki albo do stopnia równego poziomowi postaci.' },
  ],
  page: { group: 'Kilka stopni naraz', lastFight: 'Ostatnia walka: stopień {stage}' },
  maxStage: 500,
};

describe('the Portale as a map', () => {
  let state;
  let mountPortals;
  let kept;
  let sent;
  let answer;
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { content: state.content, character: state.character, fetch: globalThis.fetch, localStorage: globalThis.localStorage, element: globalThis.HTMLElement };
    state.content = {
      ...state.content,
      unlocks: [{ id: 'portals', name: 'Portale', level: 5 }],
      resources: [
        { id: 'wood', name: 'Drewno' },
        { id: 'stone', name: 'Kamień' },
        { id: 'iron-ore', name: 'Ruda żelaza' },
      ],
      portalSeries: SERIES,
      how: { portals: content.portals.how },
    };
    globalThis.HTMLElement ??= globalThis.Node;
    globalThis.fetch = async (path, options = {}) => {
      const body = options.body ? JSON.parse(options.body) : null;
      sent.push({ method: options.method ?? 'GET', path: String(path), body });
      return new Response(JSON.stringify(answer(String(path), body)), { status: 200 });
    };
    ({ mountPortals } = await import('../src/client/screens/portals.js'));
  });
  after(() => {
    state.content = kept.content;
    state.character = kept.character;
    globalThis.fetch = kept.fetch;
    globalThis.localStorage = kept.localStorage;
    if (kept.element === undefined) delete globalThis.HTMLElement;
  });

  // The Portale for a character of level 150, in the page's body, with the
  // game's one sheet (index.html's #sheet) found as the page finds it;
  // `layout`: the layout chosen on this device.
  async function show({ layout = null, navigate = () => {}, view = portalsView() } = {}) {
    sent = [];
    answer = (path) => (path === '/api/portals' ? { portals: view } : {});
    state.character = { id: 1, name: 'Bogumir', level: 150, classLevel: 170, features: ['portals'], activity: null, tutorial: null, professions: null };
    const stored = { 'insight.motion': 'off', 'insight.narratorVoice': 'off', ...(layout && { 'insight.layout': layout }) };
    globalThis.localStorage = { getItem: (key) => stored[key] ?? null, setItem: (key, value) => (stored[key] = String(value)), removeItem: (key) => delete stored[key] };
    const dialog = new globalThis.Node('dialog');
    page.places.set('#sheet', [dialog]);
    const container = new globalThis.Node('main');
    globalThis.document.body.replaceChildren(container, dialog);
    const screen = mountPortals(container, { navigate });
    await settled();
    return { container, dialog, screen, stored };
  }
  const byClass = (root, name) => root.find((node) => node.classList.contains(name));
  const places = (root) => byClass(root, 'portal-board-place');
  const place = (root, id) => places(root).find((node) => node.getAttribute('data-portal') === id);
  const plate = (node) => byClass(node, 'portal-board-plate')[0];
  const texts = (root, tag) => root.find((node) => node.tagName === tag).map((node) => node.textContent);

  test('the six portals on the map, each with only its stage: the next to fight for, the top one won with a padlock, stage 1 in a portal never entered', async () => {
    const { container } = await show();
    assert.equal(byClass(container, 'portal-board').length, 1);
    assert.equal(byClass(container, 'portal-card').length, 0);
    assert.deepEqual(
      places(container).map((node) => [node.getAttribute('data-portal'), plate(node).textContent, plate(node).classList.contains('portal-board-plate--top')]),
      [
        ['gold', 'stopień 150', true],
        ['wood', 'stopień 143', false],
        ['stone', 'stopień 122', false],
        ['ore', 'stopień 98', false],
        ['materials', 'stopień 136', false],
        ['parts', 'stopień 1', false],
      ],
    );
    // The padlock only on the Portal Złota's plate.
    assert.deepEqual(
      places(container).map((node) => byClass(node, 'portal-board-plate-lock').length),
      [1, 0, 0, 0, 0, 0],
    );
    assert.equal(place(container, 'gold').getAttribute('aria-label'), 'Portal Złota: stopień 150, kolejny na razie zamknięty');
    assert.equal(place(container, 'wood').getAttribute('aria-label'), 'Portal Drewna: stopień 143');
    // The narrator's Portale chapter points at the Portal Złota and its plate.
    assert.equal(place(container, 'gold').getAttribute('data-guide'), 'portal-gold');
    assert.equal(plate(place(container, 'gold')).getAttribute('data-guide'), 'portal-gold-stage');
    // "Wyczyść wszystkie" over the map: every sweep left today.
    const bar = byClass(container, 'portal-board-bar')[0];
    assert.equal(bar.hidden, false);
    assert.deepEqual(texts(bar, 'BUTTON'), ['Wyczyść wszystkie (14 z 25)']);
    // No word of a portal's name on the map, only in its places' labels.
    assert.ok(!byClass(container, 'portal-board-map')[0].textContent.includes('Portal'));
    assert.deepEqual(sent, [{ method: 'GET', path: '/api/portals', body: null }]);
  });

  // Before any tap: the portal picked stays while the page is open.
  test('on a computer the panel beside the map shows the first portal with a stage to fight for, then the one picked; "Wyczyść wszystkie" stands beside the map', async () => {
    const { container, dialog } = await show({ layout: 'desktop' });
    const panel = byClass(container, 'portal-board-panel')[0];
    assert.deepEqual(texts(panel, 'H2'), ['Portal Drewna']);
    assert.deepEqual(
      places(container).map((node) => node.getAttribute('aria-pressed')),
      ['false', 'true', 'false', 'false', 'false', 'false'],
    );
    assert.equal(byClass(container, 'portal-board-bar')[0].hidden, true);
    assert.deepEqual(texts(byClass(container, 'portal-board-sweep')[0], 'BUTTON'), ['Wyczyść wszystkie (14 z 25)']);
    place(container, 'stone').click();
    await settled();
    assert.deepEqual(texts(panel, 'H2'), ['Portal Kamienia']);
    assert.ok(panel.textContent.includes('Stopień 122 · poz. 122'));
    assert.equal(dialog.open, false);
    assert.deepEqual(
      places(container).map((node) => node.getAttribute('aria-pressed')),
      ['false', 'false', 'true', 'false', 'false', 'false'],
    );
  });

  test("on a phone a tap opens the portal's sheet with all its card had; a sweep there is answered in the sheet and on the map", async () => {
    const { container, dialog, stored } = await show();
    const hint = byClass(container, 'portal-board-hint')[0];
    assert.equal(hint.getAttribute('hidden'), null);
    place(container, 'wood').click();
    await settled();
    assert.equal(dialog.open, true);
    const sheet = () => byClass(dialog, 'portal-board-sheet')[0];
    assert.deepEqual(texts(sheet(), 'H2'), ['Portal Drewna']);
    assert.deepEqual(texts(sheet(), 'P'), [
      'Wrota do puszczy, której nie ma na mapach. Za wygraną zgarniesz drewno.',
      'Najwyżej pokonany: stopień 142.',
      'Stopień 143 · poz. 143',
      'Za wygraną zgarniesz: drewno +715.',
      'Czyszczenie stopnia 142: drewno +675. Na dziś zostało: 3 z 5.',
    ]);
    assert.ok(sheet().textContent.includes('Zabierz towarzyszy: Bogna'));
    assert.deepEqual(texts(sheet(), 'BUTTON'), ['Walcz o stopień 143', '×5', '×10', 'Do oporu', 'Wyczyść stopień 142', '×3']);
    // The hint under the map goes after the first tap, on this device.
    assert.equal(hint.hidden, true);
    assert.equal(stored['insight.portalBoardTapped'], '1');

    // The sweep: its answer in the sheet, still open, and on the map.
    answer = (path, body) =>
      path === '/api/portals/sweep' && body.portal === 'wood' ? { portals: portalsView({ ...LEFT, wood: 2 }), character: { ...state.character }, sweep: { text: 'Stopień 142 wyczyszczony. Łup: drewno +675.' } } : {};
    sheet()
      .find((node) => node.tagName === 'BUTTON' && node.textContent === 'Wyczyść stopień 142')[0]
      .click();
    await settled();
    assert.deepEqual(sent.at(-1), { method: 'POST', path: '/api/portals/sweep', body: { portal: 'wood' } });
    assert.equal(dialog.open, true);
    assert.ok(sheet().textContent.includes('Na dziś zostało: 2 z 5.'));
    assert.deepEqual(texts(byClass(container, 'portal-board-bar')[0], 'BUTTON'), ['Wyczyść wszystkie (13 z 25)']);
    assert.equal(page.toastBox.textContent, 'Stopień 142 wyczyszczony. Łup: drewno +675.');

    // All that are left there at one tap (the author, 25.12.2026: ten a day),
    // and with one left only the single one.
    const many = () => byClass(sheet(), 'portal-sweeps-all');
    assert.deepEqual(many().map((node) => [node.textContent, node.getAttribute('aria-label')]), [['×2', 'Wyczyść stopień 142 2 razy naraz.']]);
    answer = (path, body) =>
      path === '/api/portals/sweep' && body.all ? { portals: portalsView({ ...LEFT, wood: 1 }), character: { ...state.character }, sweep: { text: 'Stopień 142 wyczyszczony 2 razy. Łup: drewno +1350.' } } : {};
    many()[0].click();
    await settled();
    assert.deepEqual(sent.at(-1), { method: 'POST', path: '/api/portals/sweep', body: { portal: 'wood', all: true } });
    assert.equal(page.toastBox.textContent, 'Stopień 142 wyczyszczony 2 razy. Łup: drewno +1350.');
    assert.deepEqual(many(), []);
  });

  test('the rules under the map say how many minutes of an exploration a win is worth, of gold and resources apart from materials and parts', async () => {
    const { container } = await show();
    const told = rulesOf(page, container).find((rule) => rule.startsWith('Ile zgarniesz'));
    assert.match(told, /złota albo zasobów, ile daje około 72 minut wyprawy .* materiałów i części tyle, ile 90 minut\./);
  });

  test('a portal with no stage open above the one won says when the next opens; one never entered has no sweep', async () => {
    const { container, dialog } = await show();
    place(container, 'gold').click();
    await settled();
    const sheet = byClass(dialog, 'portal-board-sheet')[0];
    assert.ok(sheet.textContent.includes('Kolejny stopień otworzy się na poziomie postaci 151.'));
    assert.equal(byClass(sheet, 'portal-fight').length, 0);
    assert.ok(sheet.textContent.includes('Na dziś zostało: 0 z 5.'));
    place(container, 'parts').click();
    await settled();
    const fresh = byClass(dialog, 'portal-board-sheet')[0];
    assert.ok(fresh.textContent.includes('Najwyżej pokonany: jeszcze żaden.'));
    assert.deepEqual(texts(fresh, 'BUTTON'), ['Walcz o stopień 1', '×5', '×10', 'Do oporu']);
  });

  test("the Portal Części names the part of each stage it pays: the next fight's and the sweep's apart (1451 A: rzemienie from stage 150)", async () => {
    const { container, dialog } = await show({ view: portalsView(LEFT, { ...BEST, parts: 149 }) });
    place(container, 'parts').click();
    await settled();
    const sheet = byClass(dialog, 'portal-board-sheet')[0];
    assert.deepEqual(texts(sheet, 'P').slice(-2), ['Za wygraną zgarniesz: rzemienie ×750.', 'Czyszczenie stopnia 149: ścinki ×710. Na dziś zostało: 0 z 5.']);
  });

  test('the fight for the next stage, from a sheet, takes the companions as the box says and opens its report', async () => {
    const went = [];
    const { container, dialog } = await show({ navigate: (hash) => went.push(hash) });
    place(container, 'wood').click();
    await settled();
    answer = (path) => (path === '/api/portals/enter' ? { report: { id: 77, portal: { id: 'wood', stage: 143 } } } : {});
    byClass(dialog, 'portal-board-sheet')[0]
      .find((node) => node.tagName === 'BUTTON' && node.textContent === 'Walcz o stopień 143')[0]
      .click();
    await settled();
    assert.deepEqual(sent.at(-1), { method: 'POST', path: '/api/portals/enter', body: { portal: 'wood', companions: true } });
    assert.deepEqual(went, ['#/raport/77']);
  });
});
