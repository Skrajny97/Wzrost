// The Arena in the Osada (src/engine/pvp-arena.js, src/server/pvp-arena.js;
// the author's 762 A): its rules in the engine (the unlock, the duel's
// determinism, its move limit and judge (the damage dealt since 1271 B) and
// draw, the HP factor that keeps a duel a few rounds long at every level,
// every summon's HP from the HP before it (1271 B), the ratings, the
// season, the rivals and
// their draws anew, a defence's log from the defender's side and the
// rewards) and through the API (the 25th level, five fights a day, rivals
// never of the player's own account, "Losuj innych" five times a day and
// only when it brings someone new (874), both ratings moved, the
// defender's last defences, new once, each with its log for the defender
// alone (875), the week's table frozen once and its reward claimed once,
// the season's move, a character's Arena gone with it), and nothing of it
// where ARENA is off.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  arenaDay,
  arenaDuel,
  arenaReward,
  arenaRewardTiers,
  arenaSeason,
  arenaWeek,
  createRng,
  defenderFight,
  drawRivals,
  duelArmorShare,
  duelHpFactor,
  duelist,
  expectedScore,
  monsterCombatant,
  playerCombatant,
  ratingChanges,
  ratingStakes,
  rerollsLeft,
  seasonRating,
  simulateFight,
  unlockMessages,
} from '../src/engine/index.js';
import { measure } from '../tools/pvp-arena-sim.mjs';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.settlement.arena;
const fighter = (classId, level, name, set = 0) => ({ ...playerOf('realistic', classId, level, content, set), name });
// The content with other numbers of the duel.
const withDuel = (duel) => ({ ...content, settlement: { ...content.settlement, arena: { ...rules, duel: { ...rules.duel, ...duel } } } });

describe("the Arena's rules", () => {
  test('it opens at the 25th level of the character, its System message only where the Arena is on', () => {
    const unlock = content.unlocksById.arena;
    assert.equal(unlock.level, 25);
    assert.equal(unlock.feature, 'arena');
    assert.ok(!unlockMessages(25, content).includes(unlock.message));
    assert.ok(unlockMessages(25, { ...content, features: ['arena'] }).includes(unlock.message));
    const place = content.settlement.places.find((one) => one.id === 'arena');
    assert.equal(place.feature, 'arena');
  });

  test('a duel is the same for the same characters and seed, and the seed draws it', () => {
    const attacker = fighter('warrior', 60, 'Ala');
    const defender = fighter('mage', 62, 'Bolek', 1);
    const first = arenaDuel({ attacker, defender, seed: 'seed-1' }, content);
    assert.deepEqual(arenaDuel({ attacker, defender, seed: 'seed-1' }, content), first);
    const others = Array.from({ length: 8 }, (_, index) => arenaDuel({ attacker, defender, seed: `seed-${index + 2}` }, content));
    assert.ok(others.some((duel) => JSON.stringify(duel.fight.events) !== JSON.stringify(first.fight.events)));
    // The two characters alone, one on each side, as their playback shows them.
    assert.equal(first.fight.allies.length, 1);
    assert.equal(first.fight.enemies.length, 1);
    assert.equal(first.fight.enemies[0].classId, 'mage');
    assert.ok(['win', 'loss', 'draw'].includes(first.result));
    assert.equal(first.fight.won, first.result === 'win' ? true : first.result === 'loss' ? false : null);
  });

  test('both sides fight at full HP times the factor of their average level, without potions or companions', () => {
    const attacker = fighter('cleric', 40, 'Ala');
    const defender = fighter('shadow', 60, 'Bolek');
    const duel = arenaDuel({ attacker, defender, seed: 'hp' }, content);
    const factor = duelHpFactor(40, 60, content);
    assert.equal(duel.hpFactor, factor);
    assert.equal(duel.fight.allies[0].maxHp, Math.round(playerCombatant({ ...attacker }, content).maxHp * factor));
    assert.equal(duel.fight.enemies[0].maxHp, Math.round(playerCombatant({ ...defender }, content).maxHp * factor));
    assert.ok(duel.fight.events.every((event) => event.kind !== 'potion'));
    // The curve: as its first point below it, as its last past it, straight between.
    const curve = rules.duel.hpCurve;
    assert.equal(duelHpFactor(1, 1, content), curve[0][1]);
    assert.equal(duelHpFactor(1000, 1000, content), curve.at(-1)[1]);
    const [[fromLevel, from], [toLevel, to]] = curve;
    assert.ok(Math.abs(duelHpFactor(fromLevel, toLevel, content) - (from + to) / 2) < 1e-9);
    for (let i = 1; i < curve.length; i++) assert.ok(curve[i][0] > curve[i - 1][0], 'the curve goes up by level');
  });

  test("both sides' armour counts at the armour curve's share for their average level, less the higher they are (772)", () => {
    const attacker = fighter('warrior', 100, 'Ala');
    const defender = fighter('cleric', 120, 'Bolek', 1);
    const share = duelArmorShare(100, 120, content);
    assert.ok(share > 0 && share < 1);
    const duel = arenaDuel({ attacker, defender, seed: 'armour' }, content);
    assert.equal(duel.fight.allies[0].armor, Math.round(playerCombatant({ ...attacker }, content).armor * share));
    assert.equal(duel.fight.enemies[0].armor, Math.round(playerCombatant({ ...defender }, content).armor * share));
    // The curve as the HP curve: by level, as its first point below it and
    // its last past it, straight between; a share of at most all of it,
    // smaller the higher the level, as the characters' armour outgrows the
    // creatures' hides. Without a curve, all the armour.
    const curve = rules.duel.armorCurve;
    assert.equal(duelArmorShare(1, 1, content), curve[0][1]);
    assert.equal(duelArmorShare(1000, 1000, content), curve.at(-1)[1]);
    const [[fromLevel, from], [toLevel, to]] = curve;
    assert.ok(Math.abs(duelArmorShare(fromLevel, toLevel, content) - (from + to) / 2) < 1e-9);
    for (let i = 1; i < curve.length; i++) assert.ok(curve[i][0] > curve[i - 1][0] && curve[i][1] <= curve[i - 1][1]);
    assert.ok(curve.every(([, value]) => value > 0 && value <= 1));
    assert.equal(duelArmorShare(100, 120, withDuel({ armorCurve: undefined })), 1);
    assert.equal(arenaDuel({ attacker, defender, seed: 'armour' }, withDuel({ armorCurve: undefined })).fight.allies[0].armor, playerCombatant({ ...attacker }, content).armor);
  });

  test('after the move limit the judge ends the duel: the bigger share of the rival\'s HP dealt wins, about as much is a draw (1271 B)', () => {
    const attacker = fighter('warrior', 100, 'Ala');
    const defender = fighter('cleric', 100, 'Bolek');
    // No move at all: nothing dealt, a draw, and the judge's words close the log.
    const none = arenaDuel({ attacker, defender, seed: 'limit' }, withDuel({ maxMoves: 0 }));
    assert.equal(none.limit, true);
    assert.equal(none.result, 'draw');
    assert.equal(none.fight.draw, true);
    assert.equal(none.fight.won, null);
    assert.equal(none.fight.events.at(-1).kind, 'limit');
    assert.match(none.fight.events.at(-1).text, /prawie tyle samo obrażeń/);
    // A few moves: whoever dealt the bigger share of its rival's HP wins,
    // and the judge's words give both shares.
    for (const seed of ['a', 'b', 'c', 'd']) {
      const duel = arenaDuel({ attacker, defender, seed }, withDuel({ maxMoves: 3, drawMargin: 0 }));
      if (!duel.limit) continue;
      assert.equal(duel.moves, 3);
      const { attacker: mine, defender: theirs } = duel.dealt;
      assert.equal(duel.result, mine === theirs ? 'draw' : mine > theirs ? 'win' : 'loss');
      if (duel.result === 'draw') continue;
      const [ahead, more, less] = duel.result === 'win' ? ['Ala', mine, theirs] : ['Bolek', theirs, mine];
      assert.equal(duel.fight.events.at(-1).text, `Po 3 ruchach walkę kończy sędzia: postać ${ahead} zadała rywalowi więcej obrażeń (${Math.round(more * 100)}% jego HP wobec ${Math.round(less * 100)}%).`);
    }
    // Within drawMargin it is a draw.
    const wide = arenaDuel({ attacker, defender, seed: 'a' }, withDuel({ maxMoves: 3, drawMargin: 1 }));
    assert.equal(wide.result, 'draw');
  });

  test('healing no longer wins by waiting: a Kleryk who heals back to full loses to the rival who dealt it more (1271 B)', () => {
    // Until 1271 B the one with the bigger share of its HP left won.
    const archer = fighter('archer', 100, 'Ala');
    const cleric = fighter('cleric', 100, 'Bolek', 1);
    let healed = 0;
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const duel = arenaDuel({ attacker: archer, defender: cleric, seed }, withDuel({ maxMoves: 3, drawMargin: 0 }));
      assert.equal(duel.limit, true);
      assert.equal(duel.result, duel.dealt.attacker > duel.dealt.defender ? 'win' : 'loss', seed);
      if (duel.result === 'win' && duel.shares.defender > duel.shares.attacker) healed += 1;
    }
    assert.ok(healed >= 3, `${healed} of 6`);
  });

  test('what a shield takes of a blow counts as dealt by the one who struck it, the HP lost as before (1271 B)', () => {
    // A shield of 30% of the maximum HP at the start (the Rdzeń's
    // `openingShield`) against a sturdy boar's blows.
    const unit = { ...playerCombatant(fighter('warrior', 40, 'Ala'), content), openingShield: 0.3 };
    const boar = { ...monsterCombatant({ monsterId: 'boar', level: 40, id: 'e0' }, content), hp: 1e6, maxHp: 1e6 };
    const fight = simulateFight({ allies: [unit], enemies: [boar], rng: createRng('shield-dealt'), content, record: true, maxActions: 30 });
    const absorbed = fight.events.reduce((sum, event) => sum + (event.absorbed ?? 0), 0);
    assert.ok(absorbed > 0);
    assert.equal(fight.dealt.e0, fight.taken.a0 + absorbed);
    assert.equal(fight.taken.a0, unit.maxHp - fight.units.find((one) => one.id === 'a0').hp);
  });

  test('in a duel every summon has the HP it has outside duels: its share of the HP before the duel\'s factor (1271 B)', () => {
    // Until 1271 B a wolf's, a skeleton's or a knight's share of the duel's
    // grown HP stood several times as long as anywhere else (the Druid
    // line's summons had the HP before the factor since 24.11.2026). Each
    // path's realistic player at levels 100 and 300: its first summon in a
    // fight with the duel's factor and without.
    const summoners = new Set();
    for (const level of [100, 300]) {
      for (const cls of content.classes) {
        for (const [index, skill] of content.skills.filter((one) => one.classId === cls.id).entries()) {
          const one = playerOf('realistic', cls.id, level, content, 0, index === 0 ? null : skill.id);
          const summonHp = (factor) => {
            const unit = duelist({ character: one.character, equipped: one.equipped, name: 'Przywoływacz' }, 'a0', 'ally', { factor, armor: 1 }, content);
            const boar = { ...monsterCombatant({ monsterId: 'boar', level, id: 'e0' }, content), hp: 1e7, maxHp: 1e7 };
            const result = simulateFight({ allies: [unit], enemies: [boar], rng: createRng(`summon-hp:${level}:${skill.id}`), content, record: true, maxActions: 30 });
            return result.events.find((event) => event.kind === 'summon' && event.state === 'up')?.summonHp;
          };
          const plain = summonHp(1);
          if (plain === undefined) continue;
          assert.equal(summonHp(4), plain, `${level} ${one.character.evolution}`);
          summoners.add(one.character.evolution);
        }
      }
    }
    // The Druid's, the Nekromanta's, the Mistrz Łowów's lines and more.
    assert.ok(summoners.size >= 6, [...summoners].join(', '));
  });

  test('over the classes, a duel lasts a few rounds at every level and the judge ends few (tools/pvp-arena-sim.mjs)', () => {
    // The Tier IX gear (0.3.93) made the duels at level 200 shorter (a median
    // of 15 moves), so the HP factor grows from level 175 on (duel.hpCurve;
    // 3.9 at level 200 since 0.3.95).
    for (const level of [25, 100, 200]) {
      const result = measure({ level, seeds: 1, model: 'realistic' }, content);
      assert.ok(result.median >= 16 && result.median <= 40, `level ${level}: median ${result.median} moves`);
      assert.ok(result.limits <= 0.12, `level ${level}: the judge ended ${result.limits}`);
      assert.ok(result.short <= 0.15, `level ${level}: ${result.short} ended in a few moves`);
    }
  });

  test('no class loses most of its duels: each wins 30–70% of them against the other classes from the first evolution on (772)', () => {
    // Before 772 the Cień won 6–24% of them and the Łucznik 26–44%, while
    // the Mag and the Kleryk won 65–89% (tools/pvp-arena-sim.mjs). Three
    // draws of the gear a level: one draw moves a share by up to 15
    // points, and with the side stats (1218) the Łucznik's one draw at
    // level 50 came to 70.3%, one duel of 64 past the line (63% over three).
    // Six draws since 1484 B (the Mistrz Łuku's crits ignore 30% of armour):
    // three put the Łucznik at level 200 at 70.3%, again one duel of 64 past
    // the line, while six and twelve draws give 67.7% and 66.4%.
    for (const level of [50, 75, 100, 200]) {
      const { wins } = measure({ level, seeds: 6, model: 'realistic' }, content);
      for (const [classId, share] of Object.entries(wins)) assert.ok(share >= 0.3 && share <= 0.7, `level ${level}: ${classId} wins ${share}`);
    }
  });

  test('in the Łysogóry\'s levels (210–290) each class wins on average 30–70% of its duels against the other classes (0.3.95)', () => {
    // Above level 200 the Wojownik won 71% of them on average and the
    // Kleryk 36%; one level's draws of the gear move a share by up to 15
    // points, so the levels count together.
    const levels = [210, 230, 250, 270, 290];
    const shares = {};
    for (const level of levels) {
      const { wins } = measure({ level, seeds: 1, model: 'realistic' }, content);
      for (const [classId, share] of Object.entries(wins)) shares[classId] = (shares[classId] ?? 0) + share / levels.length;
    }
    for (const [classId, share] of Object.entries(shares)) assert.ok(share >= 0.3 && share <= 0.7, `${classId} wins ${share}`);
  });

  test('a win or a loss moves both ratings as in chess, the defender\'s by less', () => {
    const { attackK, defenceK, floor, start } = rules.rating;
    assert.equal(expectedScore(start, start, content), 0.5);
    assert.deepEqual(ratingChanges(start, start, 'win', content), { attacker: attackK / 2, defender: -defenceK / 2 });
    assert.deepEqual(ratingChanges(start, start, 'loss', content), { attacker: -attackK / 2, defender: defenceK / 2 });
    assert.deepEqual(ratingChanges(start, start, 'draw', content), { attacker: 0, defender: 0 });
    assert.ok(defenceK < attackK);
    // A win over a stronger rival brings more, over a weaker less.
    assert.ok(ratingChanges(1000, 1300, 'win', content).attacker > ratingChanges(1000, 1000, 'win', content).attacker);
    assert.ok(ratingChanges(1300, 1000, 'win', content).attacker < ratingChanges(1000, 1000, 'win', content).attacker);
    // A draw with a stronger rival raises the rating a little.
    assert.ok(ratingChanges(1000, 1300, 'draw', content).attacker > 0);
    // Never below the floor.
    assert.equal(floor + ratingChanges(floor, floor + 50, 'loss', content).attacker, floor);
    assert.deepEqual(ratingStakes(1000, 1000, content), { win: attackK / 2, loss: -attackK / 2, draw: 0 });
  });

  test('a new season moves each rating halfway back to the start, rounded as SQLite rounds', () => {
    assert.equal(rules.season.share, 0.5);
    assert.equal(seasonRating(1400, 1, content), 1200);
    assert.equal(seasonRating(600, 1, content), 800);
    assert.equal(seasonRating(1400, 2, content), 1100);
    assert.equal(seasonRating(1401, 1, content), 1201);
    assert.equal(seasonRating(999, 1, content), 999);
    assert.equal(seasonRating(1000, 3, content), 1000);
    // The seasons are months of Polish time, one after another.
    const november = arenaSeason(Date.UTC(2026, 10, 10, 12), content);
    const december = arenaSeason(Date.UTC(2026, 11, 1, 12), content);
    assert.equal(december.index, november.index + 1);
    assert.equal(november.endsAt, Date.UTC(2026, 10, 30, 23));
    assert.equal(arenaWeek(Date.UTC(2026, 10, 10, 12), content).key, '2026-11-09');
  });

  test('three rivals are drawn from the nearest ones, the one just fought only when no other is there', () => {
    const candidates = Array.from({ length: 10 }, (_, index) => ({ id: index + 1, rating: 1000 + index * 7 }));
    const drawn = drawRivals(candidates, 'x', content);
    assert.equal(drawn.length, rules.rivals.count);
    assert.deepEqual(drawRivals(candidates, 'x', content), drawn);
    assert.deepEqual(drawn.map((one) => one.rating), [...drawn.map((one) => one.rating)].sort((a, b) => b - a));
    for (let seed = 0; seed < 20; seed++) assert.ok(!drawRivals(candidates, `s${seed}`, content, [3]).some((one) => one.id === 3));
    // Few characters: everyone there is, the one just fought too.
    assert.deepEqual(drawRivals(candidates.slice(0, 2), 'x', content, [1]).map((one) => one.id).sort(), [1, 2]);
    assert.deepEqual(drawRivals([], 'x', content), []);
  });

  test('"Losuj innych" draws those not offered first, and those offered only fill the places left (874)', () => {
    const candidates = Array.from({ length: 10 }, (_, index) => ({ id: index + 1, rating: 1000 + index * 7 }));
    const offered = [2, 5, 9];
    const ids = (drawn) => drawn.map((one) => one.id).sort((a, b) => a - b);
    for (let seed = 0; seed < 20; seed++) {
      const drawn = drawRivals(candidates, `r${seed}`, content, offered);
      assert.equal(drawn.length, rules.rivals.count);
      assert.ok(drawn.every((one) => !offered.includes(one.id)), `seed ${seed}: ${ids(drawn)}`);
    }
    // One other only: it comes every time, and those offered fill the rest.
    const few = candidates.filter((one) => [...offered, 7].includes(one.id));
    for (let seed = 0; seed < 20; seed++) {
      const drawn = ids(drawRivals(few, `r${seed}`, content, offered));
      assert.ok(drawn.includes(7), `seed ${seed}: ${drawn}`);
      assert.equal(drawn.filter((id) => offered.includes(id)).length, rules.rivals.count - 1);
    }
    // Nobody else: those offered once more.
    assert.deepEqual(ids(drawRivals(candidates.filter((one) => offered.includes(one.id)), 'r', content, offered)), offered);
  });

  test('the draws of other rivals come back at Polish midnight, apart from the fights (874)', () => {
    const now = Date.UTC(2026, 10, 10, 12);
    const today = arenaDay(now, content).key;
    const yesterday = arenaDay(now - 24 * 60 * 60 * 1000, content).key;
    const { rerollsPerDay } = rules.rivals;
    assert.equal(rerollsPerDay, 5);
    assert.equal(rerollsLeft(null, now, content), rerollsPerDay);
    assert.equal(rerollsLeft({ reroll_day: today, rerolls: 2 }, now, content), rerollsPerDay - 2);
    assert.equal(rerollsLeft({ reroll_day: today, rerolls: rerollsPerDay + 3 }, now, content), 0);
    assert.equal(rerollsLeft({ reroll_day: yesterday, rerolls: rerollsPerDay }, now, content), rerollsPerDay);
    assert.equal(rerollsLeft({ day: today, fights: rules.fightsPerDay, reroll_day: null, rerolls: 0 }, now, content), rerollsPerDay);
  });

  test("a defence's log as its defender watches it: its character among the allies, the result its own (875)", () => {
    const attacker = fighter('warrior', 60, 'Ala');
    const defender = fighter('mage', 62, 'Bolek', 1);
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
      const { fight } = arenaDuel({ attacker, defender, seed }, content);
      const turned = defenderFight(fight);
      assert.deepEqual(turned.allies, [{ ...fight.enemies[0], side: 'ally' }]);
      assert.deepEqual(turned.enemies, [{ ...fight.allies[0], side: 'enemy' }]);
      assert.equal(turned.allies[0].name, 'Bolek');
      assert.equal(turned.won, fight.won === null ? null : !fight.won);
      // The events name the two by their ids, which stay.
      assert.equal(turned.events, fight.events);
    }
    // A draw stays a draw.
    const draw = defenderFight(arenaDuel({ attacker, defender, seed: 'limit' }, withDuel({ maxMoves: 0 })).fight);
    assert.equal(draw.won, null);
    assert.equal(draw.draw, true);
  });

  test('a place on the week\'s table brings its tier\'s Punkty Systemu and gold for the level', () => {
    const tiers = arenaRewardTiers(40, content);
    assert.equal(tiers[0].from, 1);
    for (let i = 1; i < tiers.length; i++) assert.equal(tiers[i].from, tiers[i - 1].to + 1);
    assert.equal(tiers.at(-1).to, null);
    assert.ok(rules.rewards.slice(0, -1).every((tier) => Number.isInteger(tier.upTo)));
    assert.equal(rules.rewards.at(-1).upTo, undefined);
    const [best] = rules.rewards;
    assert.deepEqual(arenaReward(1, 40, content), { systemPoints: best.systemPoints, gold: best.gold.base + best.gold.perLevel * 40 });
    // Down the table, never more.
    for (let place = 2; place < 80; place++) assert.ok(arenaReward(place, 40, content).systemPoints <= arenaReward(place - 1, 40, content).systemPoints);
    assert.deepEqual(arenaReward(500, 40, content), { systemPoints: rules.rewards.at(-1).systemPoints, gold: rules.rewards.at(-1).gold.base + rules.rewards.at(-1).gold.perLevel * 40 });
  });
});

describe('the Arena through the API', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on', ARENA: 'on' });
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
    return { cookie, id };
  }
  const arena = (who) => call('GET', '/api/settlement/arena', { cookie: who.cookie });
  const fight = (who, rivalId) => call('POST', '/api/settlement/arena/fight', { cookie: who.cookie, body: { rivalId } });
  const reroll = (who) => call('POST', '/api/settlement/arena/reroll', { cookie: who.cookie });
  const defence = (who, id) => call('GET', `/api/settlement/arena/defences/${id}`, { cookie: who.cookie });
  const ratingOf = async (who) => (await first('SELECT rating FROM arena_ratings WHERE character_id = ?', who.id))?.rating;
  const rivalIds = (view) => view.rivals.map((rival) => rival.id);

  beforeEach(async () => {
    ala = await player('arenaala', 'Ala', 'warrior', 30);
    bolek = await player('arenabolek', 'Bolek', 'mage', 30);
  });

  test('it opens at the 25th level of the character', async () => {
    await run('UPDATE characters SET level = 24 WHERE id = ?', ala.id);
    const locked = await arena(ala);
    assert.equal(locked.status, 403);
    assert.equal(locked.data.error.code, 'locked');
    await run('UPDATE characters SET level = 25 WHERE id = ?', ala.id);
    const open = await arena(ala);
    assert.equal(open.status, 200, JSON.stringify(open.data).slice(0, 300));
    assert.equal(open.data.arena.rating, content.settlement.arena.rating.start);
    assert.equal(open.data.arena.fights.left, content.settlement.arena.fightsPerDay);
    assert.ok(open.data.arena.texts.fight);
    const settlement = (await call('GET', '/api/settlement', { cookie: ala.cookie })).data.settlement;
    assert.ok(settlement.places.some((place) => place.id === 'arena'));
    // The rules name the share of armour a duel counts at the character's
    // level (772): all of it at the 25th, less higher up.
    assert.equal(open.data.arena.numbers.armor, 100);
    assert.match(open.data.arena.texts.armorRule, /\{armor\}%/);
    await run('UPDATE characters SET level = 100 WHERE id = ?', ala.id);
    assert.equal((await arena(ala)).data.arena.numbers.armor, Math.round(duelArmorShare(100, 100, content) * 100));
  });

  test("rivals are other accounts' characters at the Arena's level, never the player's own", async () => {
    // Ala's account gets a second character; the first waits aside, at level 40.
    await call('POST', '/api/character', { cookie: ala.cookie, body: { name: 'Alicja', classId: 'archer', appearance: 'female' } });
    await run("UPDATE characters SET level = 30, class_level = 30, tutorial = NULL WHERE name = 'Alicja'");
    await run('UPDATE characters SET level = 40 WHERE id = ?', ala.id);
    const own = await first("SELECT id FROM characters WHERE name = 'Alicja'");
    // Below the Arena's level: never a rival.
    await player('arenacezary', 'Cezary', 'archer', 10);
    const view = (await arena({ ...ala, id: own.id })).data.arena;
    assert.deepEqual(view.rivals.map((rival) => rival.name), ['Bolek']);
    assert.equal(view.rivals[0].className, content.classesById.mage.name);
    assert.deepEqual(Object.keys(view.rivals[0].stakes).sort(), ['draw', 'loss', 'win']);
    // Bolek may meet both of Ala's characters, the one aside too.
    const theirs = (await arena(bolek)).data.arena;
    assert.deepEqual(theirs.rivals.map((rival) => rival.name).sort(), ['Ala', 'Alicja']);
    // One not offered cannot be fought.
    const cezary = await first("SELECT id FROM characters WHERE name = 'Cezary'");
    const refused = await fight({ ...ala, id: own.id }, cezary.id);
    assert.equal(refused.status, 409);
    assert.equal(refused.data.error.code, 'gone');
  });

  test('a fight moves both ratings, the defender\'s by less, and the defender sees it, new once', async () => {
    await arena(ala);
    const fought = await fight(ala, bolek.id);
    assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
    const { fight: last, arena: after } = fought.data;
    const { start, attackK, defenceK } = content.settlement.arena.rating;
    const expected = { win: [attackK / 2, -defenceK / 2], loss: [-attackK / 2, defenceK / 2], draw: [0, 0] }[last.result];
    assert.deepEqual([last.change, (await ratingOf(bolek)) - start], expected);
    assert.equal(await ratingOf(ala), start + expected[0]);
    assert.equal(after.rating, start + expected[0]);
    assert.equal(after.fights.left, content.settlement.arena.fightsPerDay - 1);
    // Its log for the playback, Bolek among the foes with his look.
    assert.ok(last.fight.events.length > 0);
    assert.equal(last.fight.enemies[0].name, 'Bolek');
    assert.equal(last.fight.enemies[0].classId, 'mage');
    assert.equal(after.last.at, last.at);
    // On this week's table, first or second.
    assert.ok([1, 2].includes(after.place));
    assert.equal(after.table.rows.length, 1);
    // Bolek's next visit tells him, from his side, as new; the one after
    // still shows it among his last defences, no longer new (875).
    const seen = (await arena(bolek)).data.arena;
    assert.equal(seen.defences.length, 1);
    assert.equal(seen.defences[0].name, 'Ala');
    assert.equal(seen.defences[0].result, { win: 'loss', loss: 'win', draw: 'draw' }[last.result]);
    assert.equal(seen.defences[0].change, expected[1]);
    assert.equal(seen.defences[0].unseen, true);
    const again = (await arena(bolek)).data.arena.defences;
    assert.deepEqual(again, [{ ...seen.defences[0], unseen: false }]);
  });

  // A fight sent just before Monday's midnight, saved after another look
  // froze its week, would miss that week's table for good: it is refused
  // and nothing of it kept, and fought again it counts in the new week. The
  // last fight shows the ratings saved (11.11.2026).
  test('a fight is refused once its week is frozen, and the last fight shows the ratings saved', async () => {
    await arena(ala);
    const { start } = content.settlement.arena.rating;
    await run('INSERT INTO arena_weeks (character_id, week, place, rating) VALUES (?, ?, 1, ?)', bolek.id, arenaWeek(Date.now(), content).key, start);
    const refused = await fight(ala, bolek.id);
    assert.equal(refused.status, 409);
    assert.equal(refused.data.error.code, 'arena_changed');
    const record = await first('SELECT fights, week, rating FROM arena_ratings WHERE character_id = ?', ala.id);
    assert.deepEqual([record.fights, record.week, record.rating], [0, null, start]);
    assert.equal((await first('SELECT COUNT(*) AS n FROM arena_fights')).n, 0);
    await run('DELETE FROM arena_weeks');
    const fought = await fight(ala, bolek.id);
    assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
    const { fight: last, arena: view } = fought.data;
    assert.equal(last.before, start);
    assert.equal(last.after, view.rating);
    assert.equal(last.after - last.before, last.change);
    assert.deepEqual(view.last, last);
    const kept = await first('SELECT attacker_rating, defender_rating FROM arena_fights');
    assert.deepEqual([kept.attacker_rating, kept.defender_rating], [await ratingOf(ala), await ratingOf(bolek)]);
  });

  // Looks at once (two tabs, a look still on its way) when new rivals are
  // due: each shows the draw kept, so every rival shown can be fought.
  test('looks at once show the rivals stored, whichever look drew them', async () => {
    for (const name of ['Cezary', 'Darek', 'Ewa', 'Franek']) await player(`arena${name.toLowerCase()}`, name, 'archer', 30);
    for (let round = 0; round < 4; round += 1) {
      if (round > 0) await run("UPDATE arena_ratings SET rivals = '[]' WHERE character_id = ?", ala.id);
      const answers = await Promise.all([arena(ala), arena(ala), arena(ala)]);
      const stored = JSON.parse((await first('SELECT rivals FROM arena_ratings WHERE character_id = ?', ala.id)).rivals).sort();
      assert.equal(stored.length, content.settlement.arena.rivals.count);
      for (const answer of answers) assert.deepEqual(rivalIds(answer.data.arena).sort(), stored);
    }
  });

  test("the last defences: the newest first, at most the data's number, those since the last visit new (875)", async () => {
    const cezary = await player('arenacezary', 'Cezary', 'archer', 30);
    const { shown } = content.settlement.arena.defences;
    // Ala and Cezary challenge Bolek more times than the list holds, each
    // fight as on a day of its own.
    await arena(ala);
    await arena(cezary);
    const total = shown + 2;
    for (let i = 0; i < total; i++) {
      const who = i % 2 === 0 ? ala : cezary;
      await run("UPDATE arena_ratings SET day = '2000-01-01' WHERE character_id = ?", who.id);
      const fought = await fight(who, bolek.id);
      assert.equal(fought.status, 200, `fight ${i + 1}: ${JSON.stringify(fought.data).slice(0, 200)}`);
      // Bolek looks in after the first five.
      if (i === 4) assert.equal((await arena(bolek)).data.arena.defences.length, 5);
    }
    const { defences } = (await arena(bolek)).data.arena;
    const ids = (await (await db()).prepare('SELECT id FROM arena_fights WHERE defender_id = ? ORDER BY id DESC').bind(bolek.id).all()).results.map((one) => one.id);
    assert.equal(ids.length, total);
    assert.deepEqual(
      defences.map((one) => one.id),
      ids.slice(0, shown),
    );
    // New: those after the fifth, the last he saw.
    const fifth = ids[total - 5];
    assert.deepEqual(
      defences.map((one) => one.unseen),
      ids.slice(0, shown).map((id) => id > fifth),
    );
    assert.ok(defences.some((one) => one.unseen) && defences.some((one) => !one.unseen));
    assert.ok(defences.every((one) => one.replay));
  });

  test('a defence keeps its log, which only its defender may watch, from its own side (875)', async () => {
    await arena(ala);
    const { fight: last } = (await fight(ala, bolek.id)).data;
    const stored = await first('SELECT id, fight FROM arena_fights WHERE attacker_id = ? AND defender_id = ?', ala.id, bolek.id);
    assert.deepEqual(JSON.parse(stored.fight), last.fight);
    const [seen] = (await arena(bolek)).data.arena.defences;
    assert.equal(seen.id, stored.id);
    assert.equal(seen.replay, true);
    const watched = await defence(bolek, seen.id);
    assert.equal(watched.status, 200, JSON.stringify(watched.data).slice(0, 300));
    const played = watched.data.defence;
    assert.equal(played.name, 'Ala');
    assert.equal(played.result, seen.result);
    assert.equal(played.change, seen.change);
    // From Bolek's side: his character among the allies at the bottom, Ala's
    // among the foes, the result his own; the same blows.
    assert.deepEqual(played.fight.allies.map((unit) => [unit.name, unit.side]), [['Bolek', 'ally']]);
    assert.deepEqual(played.fight.enemies.map((unit) => [unit.name, unit.side]), [['Ala', 'enemy']]);
    assert.equal(played.fight.won, last.fight.won === null ? null : !last.fight.won);
    assert.deepEqual(played.fight.events, last.fight.events);
    // Nobody else's: not the attacker's, not a third character's, nor a fight
    // that is not there.
    const cezary = await player('arenacezary', 'Cezary', 'archer', 30);
    for (const [who, id] of [
      [ala, seen.id],
      [cezary, seen.id],
      [bolek, seen.id + 1000],
      [bolek, 'abc'],
    ]) {
      const refused = await defence(who, id);
      assert.equal(refused.status, 404, `${id}: ${JSON.stringify(refused.data)}`);
      assert.equal(refused.data.error.code, 'no_replay');
    }
    // A fight from before the logs were kept: on the list, without its playback.
    await run('UPDATE arena_fights SET fight = NULL WHERE id = ?', seen.id);
    const [old] = (await arena(bolek)).data.arena.defences;
    assert.equal(old.id, seen.id);
    assert.equal(old.replay, false);
    const none = await defence(bolek, seen.id);
    assert.equal(none.status, 404);
    assert.equal(none.data.error.message, content.settlement.arena.texts.noReplay);
  });

  test('"Losuj innych" draws other rivals of the pool five times a day, those not offered first, without a fight (874)', async () => {
    const others = [bolek];
    for (const [login, name, classId] of [
      ['arenacezary', 'Cezary', 'archer'],
      ['arenadarek', 'Darek', 'cleric'],
      ['arenaedek', 'Edek', 'shadow'],
      ['arenafranek', 'Franek', 'warrior'],
    ]) {
      others.push(await player(login, name, classId, 30));
    }
    const { rerollsPerDay, count } = content.settlement.arena.rivals;
    const look = (await arena(ala)).data.arena;
    assert.deepEqual(look.rerolls, { left: rerollsPerDay, perDay: rerollsPerDay });
    let offered = rivalIds(look);
    assert.equal(offered.length, count);
    for (let i = 0; i < rerollsPerDay; i++) {
      const rolled = await reroll(ala);
      assert.equal(rolled.status, 200, `draw ${i + 1}: ${JSON.stringify(rolled.data).slice(0, 300)}`);
      const now = rivalIds(rolled.data.arena);
      // Both characters not offered before come, and one of those offered
      // fills the third place.
      for (const one of others) if (!offered.includes(one.id)) assert.ok(now.includes(one.id), `draw ${i + 1}: ${one.id} not in ${now}`);
      assert.equal(now.length, count);
      assert.equal(now.filter((id) => offered.includes(id)).length, 1);
      assert.deepEqual(rolled.data.arena.rerolls, { left: rerollsPerDay - i - 1, perDay: rerollsPerDay });
      assert.equal(rolled.data.arena.fights.left, content.settlement.arena.fightsPerDay);
      offered = now;
    }
    const tired = await reroll(ala);
    assert.equal(tired.status, 409);
    assert.equal(tired.data.error.code, 'no_rerolls');
    assert.equal(tired.data.error.message, content.settlement.arena.texts.rerollsUsed);
    assert.deepEqual(rivalIds((await arena(ala)).data.arena), offered);
    // A fight draws the rivals anew without using up a draw, and the draws
    // come back on a new day.
    assert.equal((await fight(ala, offered[0])).data.arena.rerolls.left, 0);
    await run("UPDATE arena_ratings SET reroll_day = '2000-01-01' WHERE character_id = ?", ala.id);
    assert.equal((await arena(ala)).data.arena.rerolls.left, rerollsPerDay);
    const rolled = await reroll(ala);
    assert.equal(rolled.status, 200);
    assert.equal(rolled.data.arena.rerolls.left, rerollsPerDay - 1);
  });

  test('a draw that brings nobody new is refused and not counted (874)', async () => {
    // Bolek alone: the only rival there is.
    assert.deepEqual(rivalIds((await arena(ala)).data.arena), [bolek.id]);
    const alone = await reroll(ala);
    assert.equal(alone.status, 409);
    assert.equal(alone.data.error.code, 'no_others');
    assert.equal(alone.data.error.message, content.settlement.arena.texts.noOthers);
    // Three in all, all of them offered: still nobody new.
    await player('arenacezary', 'Cezary', 'archer', 30);
    await player('arenadarek', 'Darek', 'cleric', 30);
    const three = rivalIds((await arena(ala)).data.arena);
    assert.equal(three.length, 3);
    const same = await reroll(ala);
    assert.equal(same.status, 409);
    assert.equal(same.data.error.code, 'no_others');
    assert.deepEqual(rivalIds((await arena(ala)).data.arena), three);
    assert.equal((await arena(ala)).data.arena.rerolls.left, content.settlement.arena.rivals.rerollsPerDay);
    assert.equal((await first('SELECT rerolls FROM arena_ratings WHERE character_id = ?', ala.id)).rerolls, 0);
    // A fourth comes: the draw brings it, and counts.
    const edek = await player('arenaedek', 'Edek', 'shadow', 30);
    const rolled = await reroll(ala);
    assert.equal(rolled.status, 200, JSON.stringify(rolled.data).slice(0, 300));
    assert.ok(rivalIds(rolled.data.arena).includes(edek.id));
    assert.equal(rolled.data.arena.rerolls.left, content.settlement.arena.rivals.rerollsPerDay - 1);
  });

  test('five fights a day, then none until midnight', async () => {
    await arena(ala);
    for (let i = 0; i < content.settlement.arena.fightsPerDay; i++) {
      const fought = await fight(ala, bolek.id);
      assert.equal(fought.status, 200, `fight ${i + 1}: ${JSON.stringify(fought.data).slice(0, 200)}`);
      // With nobody else in the Arena, the one just fought comes back.
      assert.deepEqual(fought.data.arena.rivals.map((rival) => rival.id), [bolek.id]);
    }
    const tired = await fight(ala, bolek.id);
    assert.equal(tired.status, 409);
    assert.equal(tired.data.error.code, 'used');
    assert.equal((await arena(ala)).data.arena.fights.left, 0);
    // A new day.
    await run("UPDATE arena_ratings SET day = '2000-01-01' WHERE character_id = ?", ala.id);
    assert.equal((await arena(ala)).data.arena.fights.left, content.settlement.arena.fightsPerDay);
    assert.equal((await fight(ala, bolek.id)).status, 200);
  });

  test("a week's table is frozen once, by rating, and its reward is claimed once", async () => {
    await arena(ala);
    await arena(bolek);
    const week = '2000-01-03';
    await run('UPDATE arena_ratings SET week = ?, rating = 1100 WHERE character_id = ?', week, ala.id);
    await run('UPDATE arena_ratings SET week = ?, rating = 1050 WHERE character_id = ?', week, bolek.id);
    const view = (await arena(ala)).data.arena;
    const frozen = (await (await db()).prepare('SELECT character_id, place, rating FROM arena_weeks WHERE week = ? ORDER BY place').bind(week).all()).results;
    assert.deepEqual(frozen, [
      { character_id: ala.id, place: 1, rating: 1100 },
      { character_id: bolek.id, place: 2, rating: 1050 },
    ]);
    // Not on this week's table until a fight this week.
    assert.equal(view.place, null);
    const reward = arenaReward(1, 30, content);
    assert.deepEqual(view.rewards.due, [{ week, place: 1, ...reward }]);
    // Frozen once: a change after it moves nothing.
    await run('UPDATE arena_ratings SET rating = 900 WHERE character_id = ?', ala.id);
    await arena(bolek);
    assert.equal((await first('SELECT rating FROM arena_weeks WHERE week = ? AND character_id = ?', week, ala.id)).rating, 1100);
    const before = await first('SELECT gold, system_points FROM characters WHERE id = ?', ala.id);
    const claimed = await call('POST', '/api/settlement/arena/claim', { cookie: ala.cookie, body: { week } });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
    const after = await first('SELECT gold, system_points FROM characters WHERE id = ?', ala.id);
    assert.equal(after.gold - before.gold, reward.gold);
    assert.equal(after.system_points - before.system_points, reward.systemPoints);
    assert.deepEqual(claimed.data.arena.rewards.due, []);
    const again = await call('POST', '/api/settlement/arena/claim', { cookie: ala.cookie, body: { week } });
    assert.equal(again.status, 409);
    assert.equal(again.data.error.code, 'no_reward');
    assert.equal((await first('SELECT gold FROM characters WHERE id = ?', ala.id)).gold, after.gold);
  });

  test('a new month moves every rating halfway back to the start', async () => {
    await arena(ala);
    await arena(bolek);
    const { index } = arenaSeason(Date.now(), content);
    await run('UPDATE arena_ratings SET season = ?, rating = 1400 WHERE character_id = ?', index - 1, ala.id);
    await run('UPDATE arena_ratings SET season = ?, rating = 600 WHERE character_id = ?', index - 2, bolek.id);
    assert.equal((await arena(ala)).data.arena.rating, 1200);
    assert.equal(await ratingOf(bolek), 900);
    // Once: the next look moves nothing.
    await arena(bolek);
    assert.equal(await ratingOf(ala), 1200);
    assert.equal(await ratingOf(bolek), 900);
  });

  test("a character removed takes its Arena along", async () => {
    await arena(ala);
    await fight(ala, bolek.id);
    assert.equal((await call('DELETE', '/api/character', { cookie: bolek.cookie })).status, 200);
    assert.equal((await first('SELECT COUNT(*) AS n FROM arena_ratings WHERE character_id = ?', bolek.id)).n, 0);
    assert.equal((await first('SELECT COUNT(*) AS n FROM arena_fights WHERE defender_id = ?', bolek.id)).n, 0);
    assert.deepEqual((await arena(ala)).data.arena.rivals, []);
  });
});

describe('the Arena where ARENA is off', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on' });

  test('nothing of it shows: no place, no unlock, no answer', async () => {
    const { cookie } = await signUp('arenaoff');
    await call('POST', '/api/character', { cookie, body: { name: 'Bez Areny', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare('UPDATE characters SET level = 40, class_level = 40, tutorial = NULL').run();
    const { data } = await call('GET', '/api/content');
    assert.ok(!data.settlementPlaces.some((place) => place.id === 'arena'));
    assert.ok(!data.unlocks.some((unlock) => unlock.id === 'arena'));
    const settlement = (await call('GET', '/api/settlement', { cookie })).data.settlement;
    assert.ok(!settlement.places.some((place) => place.id === 'arena'));
    const character = (await call('GET', '/api/character', { cookie })).data.character;
    assert.ok(!character.features.includes('arena'));
    const look = await call('GET', '/api/settlement/arena', { cookie });
    assert.equal(look.status, 404);
    assert.equal((await call('POST', '/api/settlement/arena/fight', { cookie, body: { rivalId: 1 } })).status, 404);
    assert.equal((await call('POST', '/api/settlement/arena/claim', { cookie, body: { week: '2000-01-03' } })).status, 404);
    assert.equal((await call('POST', '/api/settlement/arena/reroll', { cookie })).status, 404);
    assert.equal((await call('GET', '/api/settlement/arena/defences/1', { cookie })).status, 404);
  });
});
