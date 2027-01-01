// The Arena drużynowa (#233; src/engine/team-arena.js,
// src/server/team-arena.js): in the engine, the team (the character with
// the companions who go on its explorations, at most two), the battle's
// determinism, everyone as on its card and by the rules of every other
// fight (26.12.2026), fought to the end (27.12.2026), its own numbers and its table's rewards at their share of the duels'; through the
// API, its
// own team ratings beside the duels', rivals only of other accounts and
// only with a team, a fight refused without one, both ratings moved and the
// defence with its playback for the defender alone, five fights a day, the
// week's table frozen once with its reward claimed once, and nothing of it
// where TEAM_ARENA is off.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  arenaReward,
  arenaRewardTiers,
  arenaWinGold,
  arenaSeason,
  arenaWeek,
  combatantView,
  companionCombatant,
  createRng,
  fightsLeft,
  playerCombatant,
  ratingChanges,
  simulateFight,
  teamArenaContent,
  teamArenaReward,
  teamArenaRewardTiers,
  teamArenaRules,
  teamBattle,
  teamCompanions,
  questPeriod,
} from '../src/engine/index.js';
import { companionsOf, playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = teamArenaRules(content);
// A realistic character of `classId` at `level` with `count` companions,
// as the simulations equip them (two even where a player of that level
// would have hired one).
function team(classId, level, name, count = 2, index = 0) {
  const player = playerOf('realistic', classId, level, content);
  const companions = companionsOf({ ...player.plan, companions: 2 }, level, index, content)
    .slice(0, count)
    .map((companion, n) => ({ ...companion, id: `${name}-${n}`, name: `${name} ${n + 1}` }));
  return { character: player.character, equipped: player.equipped, name, companions };
}
// The content with other numbers of the Arena drużynowa, and with a fight of
// at most so many moves (every fight's, balance.json combat.maxActions).
const withTeams = (teams) => ({ ...content, settlement: { ...content.settlement, arena: { ...content.settlement.arena, teams: { ...rules, ...teams } } } });
const withMoves = (maxActions, teams = {}) => ({ ...withTeams(teams), balance: { ...content.balance, combat: { ...content.balance.combat, maxActions } } });
// A team's units as any fight takes them: the character and its companions,
// at its level and class level.
const unitsOf = ({ character, equipped, name, companions }, prefix, side) => [
  playerCombatant({ character, equipped, name, id: `${prefix}0`, side }, content),
  ...companions.map((companion, index) => ({ ...companionCombatant(companion, { id: `${prefix}${index + 1}`, level: character.level, classLevel: character.classLevel }, content), side })),
];

describe("the Arena drużynowa's rules", () => {
  test('a team is the character with the companions who go on its explorations, at most two, in their order', () => {
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }));
    assert.deepEqual(
      teamCompanions([a, { ...b, stays: true }, c, d], content).map((one) => one.id),
      ['a', 'c'],
    );
    // A wounded one fights too: everyone starts at full HP.
    assert.deepEqual(teamCompanions([{ ...a, wounded: true }], content), [{ ...a, wounded: true }]);
    assert.deepEqual(teamCompanions(null, content), []);
    assert.deepEqual(teamCompanions([{ ...a, stays: true }], content), []);
  });

  test('a battle is the same for the same teams and seed, the companions beside their characters', () => {
    const attacker = team('warrior', 60, 'Ala');
    const defender = team('mage', 62, 'Bolek', 2, 3);
    const first = teamBattle({ attacker, defender, seed: 'seed-1' }, content);
    assert.deepEqual(teamBattle({ attacker, defender, seed: 'seed-1' }, content), first);
    const others = Array.from({ length: 6 }, (_, index) => teamBattle({ attacker, defender, seed: `seed-${index + 2}` }, content));
    assert.ok(others.some((battle) => JSON.stringify(battle.fight.events) !== JSON.stringify(first.fight.events)));
    // Each team as its playback shows it: the character first, its
    // companions after it, the attacker's at the bottom.
    assert.deepEqual(
      first.fight.allies.map((unit) => [unit.name, unit.side, Boolean(unit.companion)]),
      [
        ['Ala', 'ally', false],
        ['Ala 1', 'ally', true],
        ['Ala 2', 'ally', true],
      ],
    );
    assert.deepEqual(
      first.fight.enemies.map((unit) => [unit.name, unit.side]),
      [
        ['Bolek', 'enemy'],
        ['Bolek 1', 'enemy'],
        ['Bolek 2', 'enemy'],
      ],
    );
    assert.ok(['win', 'loss', 'draw'].includes(first.result));
    assert.equal(first.fight.won, first.result === 'win' ? true : first.result === 'loss' ? false : null);
    // A team of one: a character whose companions stay home fights alone.
    const alone = teamBattle({ attacker, defender: { ...defender, companions: [] }, seed: 'alone' }, content);
    assert.deepEqual(alone.fight.enemies.map((unit) => unit.name), ['Bolek']);
  });

  test("everyone fights with exactly what is on its card, its HP and its blows, the companions at their characters' levels, without potions (#469, 26.12.2026)", () => {
    const attacker = team('cleric', 140, 'Ala');
    const defender = team('shadow', 160, 'Bolek', 1);
    const battle = teamBattle({ attacker, defender, seed: 'hp' }, content);
    for (const [views, units, rival] of [
      [battle.fight.allies, unitsOf(attacker, 'a', 'ally'), defender],
      [battle.fight.enemies, unitsOf(defender, 'e', 'enemy'), attacker],
    ]) {
      assert.equal(views.length, units.length);
      for (const [index, view] of views.entries()) {
        assert.equal(view.maxHp, units[index].maxHp);
        assert.equal(view.hp, view.maxHp);
        // The blows too: until 26.12.2026 they were weaker by the tempo of
        // the two characters.
        assert.deepEqual(view, combatantView(units[index], rival.character.level, content));
      }
    }
    assert.ok(battle.fight.events.every((event) => event.kind !== 'potion'));
  });

  test("a battle has no rules of its own: the same fight, blow for blow, as the two teams would have anywhere, the companions' summons too (26.12.2026)", () => {
    // Until 26.12.2026 the summons of the forms of stages 1-3 struck at 70%
    // in the duels and here, a companion's by its form's stage (#416). Level
    // 230: a companion of a druid's form of the third stage; level 310: of
    // the fourth, against a summoner's of the fourth stage too.
    assert.equal(rules.battle, undefined);
    const stages = (fighter) => fighter.companions.map((one) => content.evolutionsById[companionCombatant(one, { level: fighter.character.level, classLevel: fighter.character.classLevel }, content).companionForm].stage);
    for (const [level, stage] of [[230, 3], [310, 4]]) {
      const attacker = team('warrior', level, 'Ala', 2, 1);
      const defender = team('warrior', level, 'Bolek', 2, 5);
      assert.deepEqual([stages(attacker), stages(defender)], [[stage, stage], [stage, stage]]);
      const battle = teamBattle({ attacker, defender, seed: 'summons' }, content);
      assert.ok(battle.fight.events.some((event) => event.kind === 'summon' && event.state === 'up' && event.actor === 'a2'), `level ${level}`);
      // Both sides pick their targets as players do (`even`), as in the guild
      // wars' battles; nothing else tells it from an exploration's fight.
      const anywhere = simulateFight({ allies: unitsOf(attacker, 'a', 'ally'), enemies: unitsOf(defender, 'e', 'enemy'), rng: createRng('team-arena:summons'), content, record: true, even: true });
      assert.equal(battle.moves, anywhere.actions);
      assert.deepEqual(battle.fight.events.filter((event) => event.kind !== 'limit'), anywhere.events);
    }
  });

  test('a battle goes on to the end, and one nobody can finish is a draw (27.12.2026)', () => {
    const attacker = team('warrior', 100, 'Ala');
    const defender = team('cleric', 100, 'Bolek');
    for (const moves of [0, 6]) {
      const battle = teamBattle({ attacker, defender, seed: 'limit' }, withMoves(moves));
      assert.equal(battle.limit, true);
      assert.equal(battle.moves, moves);
      assert.equal(battle.result, 'draw');
      assert.equal(battle.fight.draw, true);
      assert.equal(battle.fight.events.at(-1).kind, 'limit');
      assert.equal(battle.fight.events.at(-1).text, 'Żadna z drużyn nie potrafi pokonać drugiej, więc jest remis.');
    }
    const whole = teamBattle({ attacker, defender, seed: 'limit' }, content);
    assert.equal(whole.limit, false);
    assert.equal(whole.shares[whole.result === 'win' ? 'defender' : 'attacker'], 0);
  });

  test('two companions beside a character win against the same character alone', () => {
    const results = Array.from({ length: 6 }, (_, index) =>
      teamBattle({ attacker: team('warrior', 80, 'Ala', 2, index), defender: { ...team('warrior', 80, 'Bolek'), companions: [] }, seed: `three-${index}` }, content, { record: false }).result,
    );
    assert.ok(results.filter((result) => result === 'win').length >= 5, results.join(', '));
  });

  test("its own fights a day, rivals, rating and season, the rest the duels'", () => {
    const own = teamArenaContent(content).settlement.arena;
    assert.equal(own.fightsPerDay, rules.fightsPerDay);
    assert.equal(own.rivals, rules.rivals);
    assert.equal(own.rating, rules.rating);
    assert.equal(own.season, rules.season);
    assert.equal(own.rewards, content.settlement.arena.rewards);
    // Its numbers, not the duels': other ones count.
    const other = teamArenaContent(withTeams({ fightsPerDay: 7, rating: { ...rules.rating, attackK: 64, defenceK: 8 } }));
    assert.equal(fightsLeft({ day: null, fights: 0 }, Date.UTC(2026, 11, 11), other), 7);
    assert.deepEqual(ratingChanges(1000, 1000, 'win', other), { attacker: 32, defender: -4 });
  });

  test("a place on its week's table brings the duels' reward at its share, and the duels' podium item (0.7.11)", () => {
    const { share } = rules.rewards;
    for (const place of [1, 2, 3, 10, 50, 500]) {
      const duel = arenaReward(place, 30, content);
      assert.deepEqual(teamArenaReward(place, 30, content), { systemPoints: Math.round(duel.systemPoints * share), gold: Math.round(duel.gold * share), itemRarity: duel.itemRarity });
    }
    assert.deepEqual([1, 2, 3, 4].map((place) => teamArenaReward(place, 30, content).itemRarity), ['legendary', 'epic', 'epic', null]);
    // In a league by class level, more places (4033-A).
    for (const place of [1, 4, 15, 40, 90]) {
      const duel = arenaReward(place, 30, content, 1, true);
      assert.deepEqual(teamArenaReward(place, 30, content, 1, true), { systemPoints: Math.round(duel.systemPoints * share), gold: Math.round(duel.gold * share), itemRarity: duel.itemRarity });
    }
    assert.deepEqual(teamArenaRewardTiers(30, content, 1, true).map((tier) => [tier.from, tier.to]), arenaRewardTiers(30, content, 1, true).map((tier) => [tier.from, tier.to]));
    const tiers = teamArenaRewardTiers(30, content);
    const duels = arenaRewardTiers(30, content);
    assert.deepEqual(
      tiers.map((tier) => [tier.from, tier.to]),
      duels.map((tier) => [tier.from, tier.to]),
    );
    assert.deepEqual(
      tiers.map((tier) => tier.gold),
      duels.map((tier) => Math.round(tier.gold * share)),
    );
  });
});

describe('the Arena drużynowa through the API', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on', ARENA: 'on', TEAM_ARENA: 'on' });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  let ala;
  let bolek;

  // A player with a character of `classId` at `level`.
  async function player(login, name, classId, level) {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name, classId, appearance: 'female' } });
    await run('UPDATE characters SET level = ?, class_level = ?, tutorial = NULL WHERE name = ?', level, level, name);
    const { id } = await first('SELECT id FROM characters WHERE name = ?', name);
    return { cookie, id, name, classId, level };
  }
  // Companions hired in the character's Osada, `count` of them; `stays`:
  // told to stay in the Kwatery.
  async function hire(who, count = 2, stays = false) {
    const companions = team(who.classId, who.level, who.name, count).companions.map((one) => (stays ? { ...one, stays: true } : one));
    await run('UPDATE characters SET settlement = ? WHERE id = ?', JSON.stringify({ companions }), who.id);
    return companions;
  }
  const teams = (who) => call('GET', '/api/settlement/arena/teams', { cookie: who.cookie });
  const fight = (who, rivalId) => call('POST', '/api/settlement/arena/teams/fight', { cookie: who.cookie, body: { rivalId } });
  const reroll = (who) => call('POST', '/api/settlement/arena/teams/reroll', { cookie: who.cookie });
  const defence = (who, id) => call('GET', `/api/settlement/arena/teams/defences/${id}`, { cookie: who.cookie });
  const ratingOf = async (who) => (await first('SELECT rating FROM team_arena_ratings WHERE character_id = ?', who.id))?.rating;

  beforeEach(async () => {
    ala = await player('teamala', 'Ala', 'warrior', 30);
    bolek = await player('teambolek', 'Bolek', 'mage', 30);
    // This week's league of the class levels from 1 to 49, as it is where
    // ten of them have the Arena (arena-leagues.test.js).
    await run("INSERT INTO arena_leagues (arena, week, floors) VALUES ('teams', ?, '[[1,49]]')", arenaWeek(Date.now(), content).key);
  });

  test('it opens at the 25th level, beside the duels, with the character and its companions', async () => {
    await hire(ala);
    await run('UPDATE characters SET level = 24 WHERE id = ?', ala.id);
    const locked = await teams(ala);
    assert.equal(locked.status, 403);
    assert.equal(locked.data.error.code, 'locked');
    await run('UPDATE characters SET level = 25 WHERE id = ?', ala.id);
    const open = await teams(ala);
    assert.equal(open.status, 200, JSON.stringify(open.data).slice(0, 300));
    const view = open.data.arena;
    assert.equal(view.rating, rules.rating.start);
    assert.equal(view.fights.left, rules.fightsPerDay);
    assert.equal(view.team.character.name, 'Ala');
    assert.deepEqual(
      view.team.companions.map((one) => one.name),
      ['Ala 1', 'Ala 2'],
    );
    assert.ok(view.team.companions.every((one) => one.className && one.classId && one.appearance));
    assert.equal(view.numbers.most, 2);
    // The rules tell of one set of rules everywhere and of battles to the
    // end, and every number they name is there.
    assert.match(view.texts.rules, /Walczycie do końca/);
    assert.match(view.texts.rules, /Zasady walki są takie same jak wszędzie w grze/);
    assert.deepEqual(view.texts.rules.match(/\{\w+\}/g), ['{perDay}', '{most}']);
    assert.deepEqual(Object.keys(view.numbers).sort(), ['most', 'perDay', 'rerolls', 'share', 'start', 'winGold', 'winMinutes']);
    assert.equal(view.texts.weaker, undefined);
    assert.equal(view.texts.tab, rules.texts.tab);
    // The duels' look names its tab and the rewards waiting.
    const duels = (await call('GET', '/api/settlement/arena', { cookie: ala.cookie })).data.arena;
    assert.deepEqual(duels.teams, { due: 0, texts: { tab: rules.texts.tab, board: rules.texts.board, duels: rules.texts.boardDuels } });
  });

  test("rivals are other accounts' characters with a team, and a character without one may not fight", async () => {
    await hire(bolek);
    // Below the Arena's level, without a companion, or with one who stays
    // home: never a rival.
    const cezary = await player('teamcezary', 'Cezary', 'archer', 10);
    await hire(cezary);
    await player('teamdarek', 'Darek', 'cleric', 30);
    const ewa = await player('teamewa', 'Ewa', 'shadow', 30);
    await hire(ewa, 1, true);
    const view = (await teams(ala)).data.arena;
    assert.deepEqual(
      view.rivals.map((rival) => rival.name),
      ['Bolek'],
    );
    const [rival] = view.rivals;
    assert.equal(rival.className, content.classesById.mage.name);
    assert.deepEqual(
      rival.companions.map((one) => one.name),
      ['Bolek 1', 'Bolek 2'],
    );
    assert.deepEqual(Object.keys(rival.stakes).sort(), ['draw', 'loss', 'win']);
    // Ala has no team yet.
    assert.deepEqual(view.team.companions, []);
    const refused = await fight(ala, bolek.id);
    assert.equal(refused.status, 409);
    assert.equal(refused.data.error.code, 'no_team');
    assert.equal(refused.data.error.message, rules.texts.noTeam);
    assert.equal((await first('SELECT COUNT(*) AS n FROM team_arena_fights')).n, 0);
  });

  test("a fight moves both team ratings, not the duels', and only the defender watches its defence", async () => {
    await hire(ala);
    await hire(bolek);
    await teams(ala);
    const { gold } = await first('SELECT gold FROM characters WHERE id = ?', ala.id);
    const fought = await fight(ala, bolek.id);
    assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
    const { fight: last, arena: after } = fought.data;
    const { start, attackK, defenceK } = rules.rating;
    const expected = { win: [attackK / 2, -defenceK / 2], loss: [-attackK / 2, defenceK / 2], draw: [0, 0] }[last.result];
    assert.deepEqual([last.change, (await ratingOf(bolek)) - start], expected);
    assert.equal(after.rating, start + expected[0]);
    assert.equal(after.fights.left, rules.fightsPerDay - 1);
    // A win brings the gold a duel's does (0.8.78), and only a win.
    const gained = last.result === 'win' ? arenaWinGold(30, content) : 0;
    assert.equal(last.gold, gained);
    assert.equal((await first('SELECT gold FROM characters WHERE id = ?', ala.id)).gold, gold + gained);
    assert.equal(fought.data.character?.gold ?? null, gained > 0 ? gold + gained : null);
    assert.equal(after.numbers.winGold, arenaWinGold(30, content));
    assert.equal((await first('SELECT COUNT(*) AS n FROM arena_ratings')).n, 0);
    // Both teams in its log, and the rival's companions on the last fight.
    assert.deepEqual(
      last.fight.allies.map((unit) => unit.name),
      ['Ala', 'Ala 1', 'Ala 2'],
    );
    assert.deepEqual(
      last.fight.enemies.map((unit) => unit.name),
      ['Bolek', 'Bolek 1', 'Bolek 2'],
    );
    assert.deepEqual(
      last.rival.companions.map((one) => one.name),
      ['Bolek 1', 'Bolek 2'],
    );
    assert.deepEqual(after.last, last);
    assert.ok([1, 2].includes(after.place));
    // Bolek sees it, new once, and watches it from his side.
    const seen = (await teams(bolek)).data.arena.defences;
    assert.equal(seen.length, 1);
    assert.equal(seen[0].name, 'Ala');
    assert.equal(seen[0].result, { win: 'loss', loss: 'win', draw: 'draw' }[last.result]);
    assert.equal(seen[0].unseen, true);
    assert.equal((await teams(bolek)).data.arena.defences[0].unseen, false);
    const watched = await defence(bolek, seen[0].id);
    assert.equal(watched.status, 200, JSON.stringify(watched.data).slice(0, 300));
    assert.deepEqual(
      watched.data.defence.fight.allies.map((unit) => [unit.name, unit.side]),
      [
        ['Bolek', 'ally'],
        ['Bolek 1', 'ally'],
        ['Bolek 2', 'ally'],
      ],
    );
    assert.equal(watched.data.defence.fight.won, last.fight.won === null ? null : !last.fight.won);
    assert.deepEqual(watched.data.defence.fight.events, last.fight.events);
    for (const [who, id] of [
      [ala, seen[0].id],
      [bolek, seen[0].id + 1000],
    ]) {
      const refused = await defence(who, id);
      assert.equal(refused.status, 404);
      assert.equal(refused.data.error.code, 'no_replay');
    }
    // Not the duels': no defence of Bolek's there.
    assert.equal((await first('SELECT COUNT(*) AS n FROM arena_fights')).n, 0);
  });

  // As the duels' (#322): Cezary's team, of Bolek's classes and levels, is
  // rated far above Ala's, Bolek's and Darek's far below, so a fight with
  // Cezary's team brings more whatever the chances.
  // A trial of the Próby Gildii in the Wieże's place (guild-trials.js; the author, 31.12.2026).
  test('a fight of teams moves the guild\'s trial of the Arena on, whatever its result', async () => {
    const guild = (await run('INSERT INTO guilds (name, name_key, tag, created_at) VALUES (?, ?, ?, 0)', 'Areniarze', 'areniarze', 'ARE')).meta.last_row_id;
    const { key: week } = questPeriod('weekly', Date.now(), content);
    await run('INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, ?, 0)', ala.id, guild, 'leader');
    await run('INSERT INTO guild_trials (guild_id, week, character_id, trial, kind, count, taken_at) VALUES (?, ?, ?, 0, ?, 5, 0)', guild, week, ala.id, 'arena');
    await hire(ala);
    await hire(bolek);
    await teams(ala);
    const fought = await fight(ala, bolek.id);
    assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
    assert.equal((await first('SELECT progress FROM guild_trials WHERE character_id = ?', ala.id)).progress, 1);
    // Among its feats (achievements.js) only one won, and only the attacker's.
    const wins = async (id) => (await first("SELECT COALESCE(json_extract(feats, '$.teamWins'), 0) AS n FROM characters WHERE id = ?", id)).n;
    const last = async () => (await first('SELECT result FROM team_arena_fights ORDER BY id DESC LIMIT 1')).result;
    let won = (await last()) === 'win' ? 1 : 0;
    assert.equal(await wins(ala.id), won);
    for (let more = 0; more < 3; more++) {
      const next = await fight(ala, bolek.id);
      if (next.status !== 200) break;
      won += (await last()) === 'win' ? 1 : 0;
      assert.equal(await wins(ala.id), won);
    }
    assert.equal(await wins(bolek.id), 0);
  });

  test('„Walcz N razy”: each fight after the first goes to the team a fight with brings the most points on average (#322)', async () => {
    const cezary = await player('teamcezary', 'Cezary', 'mage', 30);
    const darek = await player('teamdarek', 'Darek', 'mage', 30);
    for (const who of [ala, bolek, cezary, darek]) await hire(who);
    for (const who of [bolek, cezary, darek]) await teams(who);
    await run('UPDATE team_arena_ratings SET rating = 1800 WHERE character_id = ?', cezary.id);
    await run('UPDATE team_arena_ratings SET rating = 200 WHERE character_id IN (?, ?)', bolek.id, darek.id);
    const byId = (a, b) => a - b;
    assert.deepEqual((await teams(ala)).data.arena.rivals.map((rival) => rival.id).sort(byId), [bolek.id, cezary.id, darek.id].sort(byId));
    const opening = await fight(ala, darek.id);
    assert.equal(opening.status, 200, JSON.stringify(opening.data).slice(0, 300));
    const next = await call('POST', '/api/settlement/arena/teams/fight', { cookie: ala.cookie, body: { pick: 'best' } });
    assert.equal(next.status, 200, JSON.stringify(next.data).slice(0, 300));
    assert.equal(next.data.fight.rival.id, cezary.id);
    assert.deepEqual(
      next.data.fight.fight.enemies.map((unit) => unit.name),
      ['Cezary', 'Cezary 1', 'Cezary 2'],
    );
    assert.equal(next.data.arena.fights.left, rules.fightsPerDay - 2);
    assert.equal(next.data.fight.before, opening.data.fight.after);
    assert.equal(await ratingOf(ala), next.data.fight.after);
  });

  test("one that fought this week stays a rival till its end, alone once its companions stay home; draws need a team", async () => {
    await hire(ala);
    await hire(bolek);
    await teams(bolek);
    assert.equal((await fight(bolek, ala.id)).status, 200);
    // Bolek, on this week's table, tells his companions to stay in the
    // Kwatery: Ala may still challenge him, and he defends alone.
    await hire(bolek, 2, true);
    const offered = (await teams(ala)).data.arena.rivals;
    assert.deepEqual(
      offered.map((rival) => [rival.name, rival.companions.length]),
      [['Bolek', 0]],
    );
    const fought = await fight(ala, bolek.id);
    assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
    assert.deepEqual(
      fought.data.fight.fight.enemies.map((unit) => unit.name),
      ['Bolek'],
    );
    // One without a team that has not fought this week is no rival.
    const ewa = await player('teamewa', 'Ewa', 'shadow', 30);
    await hire(ewa, 1, true);
    assert.ok((await teams(ala)).data.arena.rivals.every((rival) => rival.name !== 'Ewa'));
    // Without a team, no other rivals are drawn either.
    await hire(ala, 2, true);
    const refused = await reroll(ala);
    assert.equal(refused.status, 409);
    assert.equal(refused.data.error.code, 'no_team');
  });

  test('five fights a day, and other teams drawn only when someone new is there', async () => {
    await hire(ala);
    await hire(bolek);
    await teams(ala);
    const nobody = await reroll(ala);
    assert.equal(nobody.status, 409);
    assert.equal(nobody.data.error.code, 'no_others');
    for (let i = 0; i < rules.fightsPerDay; i++) {
      const fought = await fight(ala, bolek.id);
      assert.equal(fought.status, 200, `fight ${i + 1}: ${JSON.stringify(fought.data).slice(0, 200)}`);
    }
    const tired = await fight(ala, bolek.id);
    assert.equal(tired.status, 409);
    assert.equal(tired.data.error.code, 'used');
    await run("UPDATE team_arena_ratings SET day = '2000-01-01' WHERE character_id = ?", ala.id);
    assert.equal((await teams(ala)).data.arena.fights.left, rules.fightsPerDay);
    // Someone new with a team: drawn instead.
    const cezary = await player('teamcezary', 'Cezary', 'archer', 30);
    await hire(cezary, 1);
    const drawn = await reroll(ala);
    assert.equal(drawn.status, 200, JSON.stringify(drawn.data).slice(0, 300));
    assert.ok(drawn.data.arena.rivals.some((rival) => rival.name === 'Cezary'));
    assert.equal(drawn.data.arena.rerolls.left, rules.rivals.rerollsPerDay - 1);
  });

  test("a week's table is frozen once and its reward, at its share, claimed once", async () => {
    await hire(ala);
    await hire(bolek);
    await teams(ala);
    await teams(bolek);
    const week = '2000-01-03';
    await run('UPDATE team_arena_ratings SET week = ?, rating = 1100 WHERE character_id = ?', week, ala.id);
    await run('UPDATE team_arena_ratings SET week = ?, rating = 1050 WHERE character_id = ?', week, bolek.id);
    const view = (await teams(ala)).data.arena;
    const frozen = (await (await db()).prepare('SELECT character_id, league, place, rating FROM team_arena_weeks WHERE week = ? ORDER BY place').bind(week).all()).results;
    assert.deepEqual(frozen, [
      { character_id: ala.id, league: 1, place: 1, rating: 1100 },
      { character_id: bolek.id, league: 1, place: 2, rating: 1050 },
    ]);
    const reward = teamArenaReward(1, 30, content);
    const legendary = content.raritiesById.legendary;
    const duelTexts = content.settlement.arena.texts;
    assert.deepEqual(view.rewards.due, [{ week, place: 1, league: 1, ...reward, item: { text: duelTexts.rewardItem.replace('{rarity}', legendary.name), color: legendary.color } }]);
    // The duels' look tells of it too.
    assert.equal((await call('GET', '/api/settlement/arena', { cookie: ala.cookie })).data.arena.teams.due, 1);
    const before = await first('SELECT gold, system_points FROM characters WHERE id = ?', ala.id);
    const claimed = await call('POST', '/api/settlement/arena/teams/claim', { cookie: ala.cookie, body: { week } });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
    const after = await first('SELECT gold, system_points FROM characters WHERE id = ?', ala.id);
    assert.equal(after.gold - before.gold, reward.gold);
    assert.equal(after.system_points - before.system_points, reward.systemPoints);
    assert.deepEqual(claimed.data.arena.rewards.due, []);
    // The first place's item, the duels' (legendary below level 50), into
    // the bag.
    const { item } = claimed.data.reward;
    assert.equal(item.rarity, 'legendary');
    assert.equal((await first('SELECT slot FROM items WHERE id = ? AND character_id = ?', item.id, ala.id)).slot, null);
    assert.equal(claimed.data.reward.text, `${rules.texts.claimed} ${duelTexts.itemToBag.replace('{item}', item.name)}`);
    const again = await call('POST', '/api/settlement/arena/teams/claim', { cookie: ala.cookie, body: { week } });
    assert.equal(again.status, 409);
    assert.equal(again.data.error.code, 'no_reward');
  });

  test('a new month moves every team rating halfway back to the start', async () => {
    await hire(ala);
    await teams(ala);
    const { index } = arenaSeason(Date.now(), content);
    await run('UPDATE team_arena_ratings SET season = ?, rating = 1400 WHERE character_id = ?', index - 1, ala.id);
    assert.equal((await teams(ala)).data.arena.rating, 1200);
    assert.equal((await teams(ala)).data.arena.rating, 1200);
  });

  test('a fight is refused once its week is frozen', async () => {
    await hire(ala);
    await hire(bolek);
    await teams(ala);
    await run('INSERT INTO team_arena_weeks (character_id, week, place, rating) VALUES (?, ?, 1, ?)', bolek.id, arenaWeek(Date.now(), content).key, rules.rating.start);
    const refused = await fight(ala, bolek.id);
    assert.equal(refused.status, 409);
    assert.equal(refused.data.error.code, 'arena_changed');
    assert.equal((await first('SELECT COUNT(*) AS n FROM team_arena_fights')).n, 0);
  });
});

describe('the Arena drużynowa where TEAM_ARENA is off', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on', ARENA: 'on' });

  test('nothing of it shows: no tab in the Arena, no answer', async () => {
    const { cookie } = await signUp('teamoff');
    await call('POST', '/api/character', { cookie, body: { name: 'Bez Druzyny', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare('UPDATE characters SET level = 40, class_level = 40, tutorial = NULL').run();
    const arena = await call('GET', '/api/settlement/arena', { cookie });
    assert.equal(arena.status, 200);
    assert.equal(arena.data.arena.teams, null);
    assert.equal((await call('GET', '/api/settlement/arena/teams', { cookie })).status, 404);
    assert.equal((await call('POST', '/api/settlement/arena/teams/fight', { cookie, body: { rivalId: 1 } })).status, 404);
    assert.equal((await call('POST', '/api/settlement/arena/teams/reroll', { cookie })).status, 404);
    assert.equal((await call('POST', '/api/settlement/arena/teams/claim', { cookie, body: { week: '2000-01-03' } })).status, 404);
    assert.equal((await call('GET', '/api/settlement/arena/teams/defences/1', { cookie })).status, 404);
  });
});
