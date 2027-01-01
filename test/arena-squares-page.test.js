// The Arena's board of squares (src/client/pvp-arena.js, square-doors.js;
// DECISIONS.md, „Arena jako plansza kwadratów (#386)”), on just enough of a
// page (helpers/narrator-page.js): Walki, Drużyny, Karty and the Tabela
// tygodnia as squares with their addresses, the last two in the middle only
// where the Arena has them; the gold dot by the table's name while a reward
// of a week waits, of the duels, the teams or the cards; a page under its
// name with „Powrót” to the board; the week's league with its levels, and with
// its stage of evolution in the duels and the teams (4022), or while that has
// too few people for one, when it starts in the place of the table and its
// rewards; and a page the Arena does not have leading back to the board.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, afterEach, before, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const ARENA = JSON.parse(readFileSync(new URL('../data/settlement.json', import.meta.url), 'utf8')).arena;
const DAY = 86400000;

describe("the Arena's board of squares", () => {
  let mountPvpArena;
  let kept;
  let replaced;
  let answer;
  let teamAnswer = null;
  // The panels mounted by a test, taken off after it, so no timer of theirs
  // outlives it.
  const mounted = [];
  afterEach(() => mounted.splice(0).forEach((panel) => panel.unmount()));
  before(async () => {
    await page.ready;
    kept = { location: globalThis.location, fetch: globalThis.fetch };
    globalThis.location = { hash: '#/osada/arena', replace: (hash) => (replaced = hash) };
    // The server's Arena as `answer` has it, and its Arena drużynowa as
    // `teamAnswer`, where a test gives one.
    globalThis.fetch = async (path) => {
      if (teamAnswer && path === '/api/settlement/arena/teams') return new Response(JSON.stringify({ arena: teamAnswer }), { status: 200 });
      assert.equal(path, '/api/settlement/arena');
      return new Response(JSON.stringify({ arena: answer }), { status: 200 });
    };
    ({ mountPvpArena } = await import('../src/client/pvp-arena.js'));
  });
  after(() => {
    globalThis.location = kept.location;
    globalThis.fetch = kept.fetch;
  });

  // The Arena as the server sends it: no fight yet this week, with the
  // Karty and the Arena drużynowa unless asked otherwise, `due` the weeks
  // of the duels whose rewards wait.
  const arena = ({ cards = true, teams = true, due = [], cardsDue = 0, teamsDue = 0 } = {}) => {
    const now = Date.now();
    return {
      rating: 1000,
      place: null,
      league: null,
      fights: { left: 5, perDay: ARENA.fightsPerDay, endsAt: now + DAY },
      rivals: [],
      rerolls: { left: 3, perDay: 3 },
      last: null,
      defences: [],
      table: { endsAt: now + 3 * DAY, league: { number: 3, from: 61, to: 80 }, rows: [], own: null },
      rewards: { league: 3, tiers: [], due },
      season: { endsAt: now + 20 * DAY },
      numbers: { perDay: 5, rerolls: 3, moves: 300, start: 1000, share: 50 },
      texts: ARENA.texts,
      cards: cards ? { due: cardsDue, texts: { tab: ARENA.cards.texts.tab, duels: ARENA.cards.texts.boardDuels, cards: ARENA.cards.texts.boardCards } } : null,
      teams: teams ? { due: teamsDue, texts: { tab: ARENA.teams.texts.tab, board: ARENA.teams.texts.board, duels: ARENA.teams.texts.boardDuels } } : null,
      now,
    };
  };

  // The panel mounted at `at` (null: the board), once the Arena has come.
  async function show(view, at = null) {
    answer = view;
    replaced = null;
    const opened = [];
    const left = [];
    const holder = new globalThis.Node('div');
    const panel = mountPvpArena(holder, null, { at, open: (event, hash) => opened.push(hash), back: (hash) => left.push(hash) });
    mounted.push(panel);
    await settled();
    return { holder, panel, opened, left };
  }
  const byClass = (root, name) => root.find((node) => node.classList.contains(name));
  const squares = (root) =>
    byClass(root, 'combat-door').map((door) => ({
      name: byClass(door, 'combat-door-name')[0].textContent,
      href: door.getAttribute('href'),
      guide: door.getAttribute('data-guide'),
      dot: byClass(door, 'community-dot').length > 0,
    }));

  test('four squares in their order, each a link to its own page, under no heading of its own', async () => {
    const { holder, opened } = await show(arena());
    assert.deepEqual(squares(holder), [
      { name: ARENA.texts.tabFights, href: '#/osada/arena/fights', guide: 'arena-door-fights', dot: false },
      { name: ARENA.teams.texts.tab, href: '#/osada/arena/teams', guide: 'arena-door-teams', dot: false },
      { name: ARENA.cards.texts.tab, href: '#/osada/arena/cards', guide: 'arena-door-cards', dot: false },
      { name: ARENA.texts.tabTable, href: '#/osada/arena/table', guide: 'arena-door-table', dot: false },
    ]);
    // Two by two on a phone, four in a row on a computer.
    assert.ok(byClass(holder, 'combat-doors')[0].classList.contains('combat-doors--four'));
    // Each square with its scene from PixelLab.
    assert.deepEqual(
      byClass(holder, 'combat-door-art').map((art) => art.getAttribute('src')),
      ['fights', 'teams', 'cards', 'table'].map((id) => `/art/squares/arena-${id}.png`),
    );
    // The board stands under the place's own heading (screens/settlement.js),
    // without tabs.
    assert.equal(byClass(holder, 'page-heading').length, 0);
    assert.equal(byClass(holder, 'chat-tab').length, 0);
    byClass(holder, 'combat-door')[3].click();
    assert.deepEqual(opened, ['#/osada/arena/table']);
  });

  test('without the Karty and the Arena drużynowa, Walki and the table alone', async () => {
    const { holder } = await show(arena({ cards: false, teams: false }));
    assert.deepEqual(
      squares(holder).map(({ name, href }) => [name, href]),
      [
        [ARENA.texts.tabFights, '#/osada/arena/fights'],
        [ARENA.texts.tabTable, '#/osada/arena/table'],
      ],
    );
  });

  test('the gold dot by the table while a reward of a week waits there, of the duels, the teams or the cards', async () => {
    const reward = { week: '2026-12-07', place: 3, league: 1, gold: 100, systemPoints: 0, item: null };
    for (const view of [arena({ due: [reward] }), arena({ teamsDue: 1 }), arena({ cardsDue: 2 })]) {
      const { holder } = await show(view);
      assert.deepEqual(
        squares(holder).map(({ dot }) => dot),
        [false, false, false, true],
      );
    }
  });

  test('a page under its name and the Arena, with „Powrót” to the board; the board again at its address', async () => {
    const { holder, panel, left } = await show(arena(), 'table');
    assert.equal(byClass(holder, 'page-title')[0].textContent, ARENA.texts.tabTable);
    assert.equal(byClass(holder, 'page-subtitle')[0].textContent, 'Arena');
    assert.equal(byClass(holder, 'combat-door').length, 0);
    // The week's table with its switch to the teams' and the cards' tables.
    assert.equal(byClass(holder, 'pvp-arena-table').length, 1);
    assert.equal(byClass(holder, 'pvp-arena-board').length, 1);
    // Of the character's league, with its levels, and the rewards there.
    assert.equal(byClass(holder, 'pvp-arena-league')[0].textContent, 'Liga III · poziomy postaci 61–80');
    assert.equal(byClass(holder, 'pvp-arena-rewards')[0].children[0].textContent, 'Nagrody tygodnia: Liga III');
    byClass(holder, 'back-button')[0].click();
    assert.deepEqual(left, ['#/osada/arena']);
    panel.go(null);
    assert.equal(squares(holder).length, 4);
    assert.equal(byClass(holder, 'page-heading').length, 0);
    panel.go('fights');
    assert.equal(byClass(holder, 'page-title')[0].textContent, ARENA.texts.tabFights);
    assert.equal(byClass(holder, 'pvp-arena-status').length, 1);
    assert.equal(replaced, null);
  });

  test('a league by its number in Roman numerals, the highest one with no last level', async () => {
    const { leagueLine, roman } = await import('../src/client/arena-league.js');
    assert.deepEqual([1, 2, 3, 4, 5, 8, 9, 10, 14, 19, 27, 40].map(roman), ['I', 'II', 'III', 'IV', 'V', 'VIII', 'IX', 'X', 'XIV', 'XIX', 'XXVII', 'XL']);
    assert.equal(leagueLine(ARENA.texts, { number: 1, from: 261, to: null }), 'Liga I · poziomy postaci 261+');
    assert.equal(leagueLine(ARENA.texts, { number: 9, from: 25, to: 40 }), 'Liga IX · poziomy postaci 25–40');
  });

  test('a league of one stage of evolution with the stage, and its only one without levels (4022)', async () => {
    const { leagueLine } = await import('../src/client/arena-league.js');
    const line = (league) => leagueLine(ARENA.texts, league);
    assert.equal(line({ number: 2, stage: 3, from: 261, to: null }), 'Liga II · 3. ewolucja · poziomy 261+');
    assert.equal(line({ number: 3, stage: 3, from: 221, to: 260 }), 'Liga III · 3. ewolucja · poziomy 221–260');
    assert.equal(line({ number: 4, stage: 3, from: null, to: 220 }), 'Liga IV · 3. ewolucja · poziomy do 220');
    assert.equal(line({ number: 14, stage: 0, from: 25, to: 60 }), 'Liga XIV · przed ewolucją · poziomy 25–60');
    assert.equal(line({ number: 1, stage: 4, from: null, to: null }), 'Liga I · 4. ewolucja');
    assert.equal(line({ number: 6, stage: 0, from: null, to: null }), 'Liga VI · przed ewolucją');
    const english = JSON.parse(readFileSync(new URL('../data/en/settlement.json', import.meta.url), 'utf8')).arena.texts;
    assert.equal(leagueLine(english, { number: 2, stage: 3, from: 261, to: null }), 'League II · 3rd evolution · levels 261+');
    assert.equal(leagueLine(english, { number: 4, stage: 1, from: null, to: 60 }), 'League IV · 1st evolution · levels up to 60');
  });

  // A week's table of a league of one stage, and the same Arena while the
  // character's stage has too few people for one: as the server sends both, to
  // the duels and to the teams alike.
  const WAITS = 'Liga 4. ewolucji ruszy w poniedziałek po tym, jak dojdzie do niej dziesiąta osoba. Na razie jest Was pięcioro.';
  const ofStage = (view) => ({ ...view, table: { ...view.table, league: { number: 2, stage: 3, from: 261, to: null } }, rewards: { ...view.rewards, league: 2 } });
  const waiting = (view) => ({ ...view, table: { ...view.table, league: null, waits: WAITS }, rewards: { ...view.rewards, league: null, tiers: [] } });
  const teamArena = () => {
    const view = arena();
    return { ...view, texts: { ...ARENA.texts, ...ARENA.teams.texts }, team: { character: { name: 'Ala', classId: 'warrior', appearance: 'female', level: 300 }, companions: [] }, cards: undefined, teams: undefined };
  };
  const checkLeague = (root) => {
    assert.equal(byClass(root, 'pvp-arena-league')[0].textContent, 'Liga II · 3. ewolucja · poziomy 261+');
    assert.equal(byClass(root, 'pvp-arena-rewards')[0].children[0].textContent, 'Nagrody tygodnia: Liga II');
    assert.equal(byClass(root, 'pvp-arena-waits').length, 0);
  };
  const checkWaiting = (root) => {
    assert.deepEqual(byClass(root, 'pvp-arena-waits').map((card) => card.textContent), [WAITS]);
    for (const name of ['pvp-arena-table', 'pvp-arena-league', 'pvp-arena-rewards']) assert.equal(byClass(root, name).length, 0, name);
    // The season and how it all works stay, and a prize of a week before too.
    assert.equal(byClass(root, 'pvp-arena-season').length, 1);
    assert.equal(byClass(root, 'pvp-arena-due').length, 1);
  };
  const reward = { week: '2026-12-07', place: 3, league: 1, gold: 100, systemPoints: 0, item: null };

  test("the duels' table of a stage, and a stage without a league: when it starts, in the place of the table and its rewards", async () => {
    checkLeague((await show(ofStage(arena()), 'table')).holder);
    const { holder, panel } = await show(waiting(arena({ due: [reward] })), 'table');
    checkWaiting(holder);
    // Nor does the plaque over the fights promise a place on a table.
    panel.go('fights');
    assert.equal(byClass(holder, 'pvp-arena-place')[0].textContent, 'Twoja liga jeszcze nie ruszyła.');
    const open = (await show(ofStage(arena()), 'fights')).holder;
    assert.equal(byClass(open, 'pvp-arena-place')[0].textContent, ARENA.texts.noPlace);
  });

  test("the teams' table and plaque the same", async () => {
    for (const [given, check, place] of [
      [ofStage(teamArena()), checkLeague, ARENA.teams.texts.noPlace],
      [waiting({ ...teamArena(), rewards: { ...teamArena().rewards, due: [reward] } }), checkWaiting, 'Twoja liga jeszcze nie ruszyła.'],
    ]) {
      teamAnswer = given;
      const { holder, panel } = await show(arena(), 'table');
      byClass(holder, 'chat-tab').find((tab) => tab.getAttribute('data-guide') === 'arena-board-teams').click();
      await settled();
      check(byClass(holder, 'team-arena')[0]);
      panel.go('teams');
      await settled();
      assert.equal(byClass(holder, 'pvp-arena-place')[0].textContent, place);
      teamAnswer = null;
    }
  });

  test('a page the Arena does not have leads to the board', async () => {
    await show(arena({ cards: false }), 'cards');
    assert.equal(replaced, '#/osada/arena');
  });
});
