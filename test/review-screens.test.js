// The code review of 13.11.2026, on the page (src/client): what a few
// screens offer and say, on just enough of a page for them
// (helpers/narrator-page.js). Each test failed on the code before its fix.
// The names are synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const settlement = data('settlement');
// The Sala prób's words as the server sends them (trialHallView).
const { fightStart: _a, eliteStart: _b, defeat: _c, won: _d, lost: _e, ...hallTexts } = settlement.trialHall.texts;
const HOUR = 3600000;

let state;
let trialHallCards;
let mountTowers;
before(async () => {
  await page.ready;
  ({ state } = page);
  // The levels the parts of the game open at, for the Walka's switch of
  // its modes over the towers (screens/towers.js).
  state.content = { ...state.content, unlocks: data('unlocks') };
  ({ trialHallCards } = await import('../src/client/trial-hall.js'));
  ({ mountTowers } = await import('../src/client/screens/towers.js'));
});

// The character busy with `activity`: an exploration under way or back (the
// Karczma's mercenaries, whose offers and services waited so too, went on
// 1.12.2026).
function busyWith(kind) {
  const now = Date.now();
  const away = { startedAt: now - HOUR, endsAt: now + HOUR };
  const over = { startedAt: now - 2 * HOUR, endsAt: now - HOUR };
  return {
    none: null,
    exploring: { kind: 'hunt', ...away },
    back: { kind: 'hunt', ...over },
  }[kind];
}

const character = (activity) => ({ name: 'Próbna', level: 60, classLevel: 40, features: ['towers'], activity });
const box = (...nodes) => {
  const holder = globalThis.document.createElement('div');
  holder.append(...nodes.flat().filter(Boolean));
  return holder;
};
const buttonsOf = (holder) => holder.find((node) => node.tagName === 'BUTTON');
const disabled = (button) => button.getAttribute('disabled') !== null;

// Why the trial and the towers wait, by what the character is busy with:
// the words the server refuses with (requireNotExploring), the hall's own
// for an exploration.
const reasons = {
  exploring: hallTexts.exploring,
  back: hallTexts.claimFirst,
};

describe("the Sala prób's trial and the Wieże wait for an exploration, and say why", () => {
  const hall = {
    used: false,
    texts: hallTexts,
    target: { areaId: 'mossy-boulders', name: 'Omszałe Głazy', regionName: null, levels: '12–15', unlockClassLevel: 11, passed: false, fights: [{ monsterId: 'wolf', name: 'Wilk', elite: false }] },
  };

  test('the trial: its button off with the reason, as the server refuses', () => {
    for (const [kind, reason] of [['none', null], ...Object.entries(reasons)]) {
      state.character = character(busyWith(kind));
      const cards = box(trialHallCards(hall, { id: 'trial-hall' }, () => {}));
      const [start] = buttonsOf(cards);
      assert.equal(start.textContent, hallTexts.start, kind);
      assert.equal(disabled(start), reason !== null, kind);
      if (reason) assert.ok(cards.textContent.includes(reason), `${kind}: ${cards.textContent}`);
    }
  });

  describe('the towers', () => {
    // As GET /api/towers gives the endless Wieże (src/server/towers.js).
    const next = { floor: 1, level: 50, kind: 'regular', strength: { solo: 3.49, party: 5.07 }, members: [{ monsterId: 'wolf', name: 'Wilk', level: 50, elite: false, champion: false }], chest: false, trophy: false, gold: 120 };
    const towers = {
      firstFloorLevel: 50,
      levelCap: 500,
      championEvery: 25,
      chestEvery: 10,
      eliteEvery: 10,
      bossEvery: 100,
      trophiesFrom: 150,
      open: { floors: 1000, next: { floors: 1100, at: Date.now() + HOUR } },
      loot: null,
      towers: [{ id: 'solo', name: 'Wieża Solo', top: 1, next, best: 0, chests: [], champions: [], partners: [], companions: [], missing: null, place: null }],
    };
    let fetchBefore;
    beforeEach(() => {
      fetchBefore = globalThis.fetch;
      globalThis.fetch = async () => new Response(JSON.stringify({ towers }), { status: 200 });
    });
    after(() => {
      if (fetchBefore) globalThis.fetch = fetchBefore;
    });

    test('a floor is entered only when the character may, and the screen says why not', async () => {
      for (const [kind, reason] of [['none', null], ...Object.entries(reasons)]) {
        state.character = character(busyWith(kind));
        const screen = globalThis.document.createElement('main');
        const mounted = mountTowers(screen, { navigate() {} });
        await settled();
        const enter = buttonsOf(screen).find((button) => button.textContent.startsWith('Wejdź na piętro'));
        assert.ok(enter, kind);
        assert.equal(disabled(enter), reason !== null, kind);
        // The towers' own words for an exploration (towers.js).
        const said = kind === 'exploring' ? 'Postać jest na wyprawie.' : kind === 'back' ? 'Wyprawa się skończyła.' : reason;
        if (said) assert.ok(screen.textContent.includes(said), `${kind}: ${screen.textContent}`);
        mounted.unmount();
      }
    });

    // The author, 28.12.2026: „interfejsy zakładkowe […] zmieniać na kafelki”.
    test('each of the two towers is a tile with a picture of its own; a tap shows the other tower', async () => {
      const both = { ...towers, towers: [towers.towers[0], { ...towers.towers[0], id: 'party', name: 'Wieża Przymierzy', missing: { allies: 1 } }] };
      globalThis.fetch = async () => new Response(JSON.stringify({ towers: both }), { status: 200 });
      state.character = character(busyWith('none'));
      const screen = globalThis.document.createElement('main');
      const mounted = mountTowers(screen, { navigate() {} });
      await settled();
      const tiles = () => screen.find((node) => node.classList.contains('part-row-tile'));
      const seen = () => tiles().map((tile) => [tile.textContent, tile.find((node) => node.tagName === 'IMG')[0].getAttribute('src'), tile.getAttribute('aria-selected'), tile.getAttribute('data-guide')]);
      const [solo, party] = [['Wieża Solo', '/art/squares/towers-solo.png'], ['Wieża Przymierzy', '/art/squares/towers-party.png']];
      assert.deepEqual(seen(), [[...solo, 'true', 'tower-solo'], [...party, 'false', 'tower-party']]);
      tiles()[1].click();
      assert.deepEqual(seen(), [[...solo, 'false', 'tower-solo'], [...party, 'true', 'tower-party']]);
      mounted.unmount();
    });

    // 29.12.2026, a player with an old computer saw only the switch of the two towers: all the
    // rest waited for the floors' lineups.
    test('beside the board of a computer the way in stands before the lineups come, and when they never do', async () => {
      const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
      const kept = new Map([['insight.layout', 'desktop']]);
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key) => kept.get(key) ?? null, setItem() {}, removeItem() {} } });
      let answer;
      const asked = [];
      globalThis.fetch = (address) => {
        if (!String(address).includes('/floors')) return Promise.resolve(new Response(JSON.stringify({ towers }), { status: 200 }));
        asked.push(address);
        return new Promise((done) => {
          answer = done;
        });
      };
      try {
        state.character = character(busyWith('none'));
        const screen = globalThis.document.createElement('main');
        const mounted = mountTowers(screen, { navigate() {} });
        await settled();
        const [panel] = screen.find((node) => node.classList.contains('tower-board-panel'));
        const wayIn = () => panel.find((node) => node.classList.contains('button--system')).map((node) => [node.textContent, Boolean(node.disabled)]);
        assert.deepEqual(wayIn(), [['Wejdź na piętro 1', false]]);
        assert.match(panel.textContent, /Wczytywanie…/);
        answer(new Response('', { status: 500 }));
        await settled();
        assert.deepEqual(wayIn(), [['Wejdź na piętro 1', false]]);
        assert.match(panel.textContent, /Wystąpił nieoczekiwany błąd/);
        // Asked again, they come.
        panel.find((node) => node.tagName === 'BUTTON' && node.textContent === 'Spróbuj ponownie')[0].click();
        assert.equal(asked.length, 2);
        answer(new Response(JSON.stringify({ floors: [next] }), { status: 200 }));
        await settled();
        assert.deepEqual(wayIn(), [['Wejdź na piętro 1', false]]);
        assert.equal(panel.find((node) => node.classList.contains('tower-board-creatures')).length, 1);
        mounted.unmount();
      } finally {
        if (storage) Object.defineProperty(globalThis, 'localStorage', storage);
        else delete globalThis.localStorage;
      }
    });

    // The author, 28.12.2026: „na komputerze Wieże nie działają, że nic nie da się kliknąć”:
    // the way in ended the column beside the board, under the edge of a laptop's screen.
    test('beside the board of a computer the way in, and why it waits, stand over the creatures', async () => {
      const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
      const kept = new Map([['insight.layout', 'desktop']]);
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key) => kept.get(key) ?? null, setItem() {}, removeItem() {} } });
      globalThis.fetch = async () => new Response(JSON.stringify({ towers, floors: [next] }), { status: 200 });
      try {
        for (const [kind, reason] of [['none', null], ['exploring', 'Postać jest na wyprawie.']]) {
          state.character = character(busyWith(kind));
          const screen = globalThis.document.createElement('main');
          const mounted = mountTowers(screen, { navigate() {} });
          await settled();
          const [panel] = screen.find((node) => node.classList.contains('tower-board-panel'));
          const order = panel.childNodes.map((node) => ['tower-board-enter', 'tower-board-creatures'].find((name) => node.classList?.contains(name))).filter(Boolean);
          assert.deepEqual(order, ['tower-board-enter', 'tower-board-creatures'], kind);
          if (reason) assert.ok(panel.childNodes.find((node) => node.classList?.contains('tower-board-enter')).textContent.includes(reason));
          mounted.unmount();
        }
      } finally {
        if (storage) Object.defineProperty(globalThis, 'localStorage', storage);
        else delete globalThis.localStorage;
      }
    });
  });
});

// A room of the Labirynt fought, its report's "Wróć do Labiryntu" leads to
// the board, where the next room waits, not to the Sala prób's door a tap
// away from it (labyrinth.js, LABYRINTH_BOARD).
describe('the report of a room of the Labirynt', () => {
  test('"Wróć do Labiryntu" opens the board', async () => {
    const { mountReport } = await import('../src/client/screens/report.js');
    const { reportCache } = await import('../src/client/state.js');
    state.content = { ...state.content, resources: [] };
    state.character = { ...character(null), features: [], huntDurations: [5], bag: [], camp: { buildings: [] }, tutorial: null };
    reportCache.set('labirynt-1', {
      labyrinth: { levelName: 'Poziom I', typeName: 'Walka', companions: [] },
      endsAt: Date.now(),
      minutes: 0,
      result: 'success',
      resultText: 'Wygrana.',
      summary: { xp: 10, classXp: 10, gold: 5, resources: {}, materials: [], fights: 1, hpStart: 90, hpEnd: 80, maxHp: 100, timePoints: 0, bestFind: null },
      system: [],
      fights: [],
      items: [],
      entries: [],
    });
    const screen = globalThis.document.createElement('main');
    const mounted = mountReport(screen, { params: { id: 'labirynt-1' }, navigate() {} });
    const back = screen.find((node) => node.tagName === 'A' && node.textContent === 'Wróć do Labiryntu');
    assert.equal(back.length, 1);
    assert.equal(back[0].getAttribute('href'), '#/labirynt');
    mounted.unmount();
  });
});

// The Tablica zleceń in the Osada (screens/settlement.js, order-notes.js): an
// empty slot's countdown moves with the screen's tick instead of standing
// still, and the week's order tells its Punkty Systemu as a special order's
// does.
describe("the Osada's Tablica zleceń", () => {
  const order = (id, extra = {}) => ({
    id,
    kind: 'resource',
    key: 'wood',
    count: 10,
    have: 0,
    gold: 120,
    reputation: 2,
    brotherhood: 'hunters',
    brotherhoodName: 'Bractwo Łowców',
    story: 'Most na brodzie znowu się sypie.',
    label: 'Drewno',
    systemPoints: 0,
    goods: [{ kind: 'resource', key: 'wood', count: 10, have: 0, label: 'Drewno' }],
    who: { id: 'goworek', name: 'Goworek' },
    acorn: 1,
    ...extra,
  });
  const readyAt = Date.now() + 3 * HOUR;
  const osada = {
    name: 'Osada',
    places: [{ id: 'board', name: 'Tablica zleceń' }],
    residents: [],
    brotherhoods: [],
    board: { slots: [{ readyAt }, { order: order(2, { special: true, systemPoints: 1 }) }, { order: order(3) }], weekly: order('weekly', { systemPoints: 5 }), weeklyDone: false, refillMinutes: 180 },
  };
  let kept;
  before(() => {
    kept = { fetch: globalThis.fetch, remove: globalThis.window.removeEventListener };
    globalThis.fetch = async () => new Response(JSON.stringify({ settlement: osada }), { status: 200 });
    globalThis.window.removeEventListener = () => {};
    // A digit of a countdown is written over in its box (setTimer in dom.js).
    Object.defineProperty(globalThis.Node.prototype, 'firstChild', { configurable: true, get() { return Object.defineProperty({}, 'nodeValue', { set: (text) => (this.textContent = text) }); } });
  });
  after(() => {
    globalThis.fetch = kept.fetch;
    globalThis.window.removeEventListener = kept.remove;
    delete globalThis.Node.prototype.firstChild;
  });

  // The board's place on the screen, its lines that begin with `start`, and
  // the texts under a class of each note.
  async function board() {
    const { mountSettlement } = await import('../src/client/screens/settlement.js');
    state.character = character(null);
    const screen = globalThis.document.createElement('main');
    const mounted = mountSettlement(screen, { params: { place: 'board' } });
    await settled();
    const lines = (start) => screen.find((node) => node.tagName === 'P' && node.textContent.startsWith(start)).map((node) => node.textContent);
    const onNotes = (name) => screen.find((node) => node.classList.contains('order-note')).map((note) => note.find((node) => node.classList.contains(name)).map((node) => node.textContent).join());
    return { mounted, lines, onNotes };
  }

  test('an empty slot counts down every second', async () => {
    const { mounted, lines } = await board();
    mounted.tick(readyAt - 2 * HOUR);
    assert.deepEqual(lines('Nowe zlecenie'), ['Nowe zlecenie za 2:00:00']);
    mounted.tick(readyAt - 61000);
    assert.deepEqual(lines('Nowe zlecenie'), ['Nowe zlecenie za 01:01']);
    mounted.unmount();
  });

  test('each order says the Punkty Systemu it pays, the week\'s order too', async () => {
    const { mounted, onNotes } = await board();
    // The week's first, then the special one and an ordinary one.
    assert.deepEqual(onNotes('order-points'), ['+5 PS', '+1 PS', '']);
    assert.deepEqual(onNotes('order-share'), ['+1%', '+1%', '+1%']);
    mounted.unmount();
  });
});

// The Walka's place (screens/combat.js): with "Z drużyną" ticked the threat
// is still counted for the character alone, and a line under it says so
// (the author's 926 B, 13.11.2026); unticked, or out of a party, no line.
describe("the Walka's threat with \"Z drużyną\"", () => {
  const area = { id: 'windfalls-edge', name: 'Skraj Wiatrołomów', minLevel: 1, maxLevel: 5, unlockClassLevel: 1, description: 'Polana.', dangers: [] };
  const region = { id: 'windfalls', name: 'Wiatrołomy', minLevel: 1, maxLevel: 10, areas: [area] };
  // A party of the character and another member whose copy would go
  // (1.12.2026: any member sets out with the copies of the others).
  const leading = { members: [{ name: 'Próbna', own: true, leader: true, status: 'free' }, { name: 'Druhna', own: false, leader: false, status: 'free', copy: { goes: true } }] };
  let kept;
  let party;
  before(() => {
    kept = { fetch: globalThis.fetch, content: state.content, user: state.user };
    state.content = { ...state.content, regions: [region], lengths: [{ upTo: 30, name: 'krótka' }, { name: 'długa' }] };
    state.user = { testMode: false };
    globalThis.fetch = async (path) => {
      const answer = String(path).startsWith('/api/party')
        ? { party }
        : { areas: [{ id: area.id, threat: { 5: 'low', 15: 'low', 30: 'moderate' }, threatAvoiding: { 5: 'low', 15: 'low', 30: 'low' }, threatSeeking: { 5: 'low', 15: 'moderate', 30: 'high' } }] };
      return new Response(JSON.stringify(answer), { status: 200 });
    };
  });
  after(() => {
    globalThis.fetch = kept.fetch;
    state.content = kept.content;
    state.user = kept.user;
  });

  // The place on the screen, as the party answers `answer`.
  async function place(answer) {
    party = answer;
    const { mountCombat } = await import('../src/client/screens/combat.js');
    state.character = {
      ...character(null),
      level: 30,
      classLevel: 30,
      xp: 100,
      tutorial: null,
      features: ['party'],
      hp: 100,
      maxHp: 100,
      regen: null,
      timePoints: 0,
      timePointsGain: { since: Date.now(), minutes: 30 },
      stats: [],
      equipment: {},
      skills: [],
      buffs: [],
      huntDurations: [5, 15, 30],
      huntNext: null,
      mount: null,
      quickHunts: null,
      hardHunt: null,
      wanted: null,
    };
    // On the page: the party's box draws only into a screen still there.
    const screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    const view = mountCombat(screen, { params: { region: region.id, area: area.id }, navigate() {} });
    await settled();
    const [note] = screen.find((node) => node.classList.contains('threat-alone'));
    const mounted = {
      unmount() {
        view.unmount?.();
        screen.remove();
      },
    };
    return { screen, mounted, note };
  }
  // Shown: hidden by the screen neither as it was drawn nor since.
  const shown = (node) => (node.hidden === undefined ? node.getAttribute('hidden') === null : !node.hidden);

  test('ticked, the line says the threat is the character\'s alone; unticked, it goes', async () => {
    const { screen, mounted, note } = await place(leading);
    assert.ok(note, 'the line under the threat');
    assert.equal(note.textContent, 'Zagrożenie liczone dla Ciebie samego.');
    assert.equal(shown(note), true);
    const [box] = screen.find((node) => node.getAttribute('id') === 'party-along');
    box.checked = false;
    box.dispatchEvent({ type: 'change' });
    assert.equal(shown(note), false);
    box.checked = true;
    box.dispatchEvent({ type: 'change' });
    assert.equal(shown(note), true);
    mounted.unmount();
  });

  test('out of a party the line never shows', async () => {
    const { mounted, note } = await place(null);
    assert.equal(shown(note), false);
    mounted.unmount();
  });
});
