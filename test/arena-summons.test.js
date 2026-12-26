// The Nekromanta line's summons in the Arena's duels (2.12.2026). A
// moderator (poz. 250), confirmed by another (poz. 243): „Coś jest nie tak z
// liczem na arenie, zabijam szkieleta i on już więcej nie wstaje potem”.
// The engine was right, by the words of the skill and of the Arena's rules
// (DECISIONS.md, „Licz na Arenie: szkielet, który nie wstaje”): Armia
// umarłych calls its knight on the Licz's first move, with a share of the
// HP on the Licz's card („Przywołańce mają tyle HP co na wyprawach”, 1271
// B), and the skill is ready again some of the Licz's own moves after it
// was used, and the Licz calls the knight again then. Many duels ended
// before that move, and then the knight never came back. On an exploration
// every fight starts with the skill ready, so its pause did not show there.
// The Cesarz Nawii's knights (Wieczny legion) rise again at its next move
// with half of their HP, as their words say; the playback showed such a
// knight's card full (6 332 / 6 332 for a knight of 12 664 HP) and now
// keeps its full HP (summonMaxHp, src/client/summon-place.js). A foe
// raised by poison (Żniwo, Nieśmiertelność) rises the moment it falls, and
// the last foe to fall ends the fight, so in a duel no one rises (up to
// 23.12.2026 the rival rose as the duel ended). Since the same day (the author: „Każda forma
// która ma Przywołańców powinna mieć je silniejsze/częstsze a sama bić
// słabiej, jej siła ma z nich wynikać”) Armia umarłych is ready again 8 of
// the Licz's moves after it was used and its knight stands 6. Since 1495 A
// (8.12.2026) a duel lasts about thirty moves, every stat as on the card
// (the knight stands a few blows, as on an exploration), so the Licz calls
// its knight again in every duel, until its mana runs short. Since
// 26.12.2026 every fight goes by the same rules and a duel has no pace of its
// own: the Licz's Zahartowanie weakens the blows at the Licz, not those at
// its knight, which strike whole in a duel as on an exploration.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { summonMaxHp } from '../src/client/summon-place.js';
import { arenaDuel, createRng, duelist, hardening, monsterCombatant, simulateFight, skillParams } from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

const MOVES = new Set(['hit', 'crit', 'dodge']);

// A character of the realistic players (tools/difficulty-sim.mjs) as a
// side of a duel.
const fighter = (classId, level, set, path, name) => {
  const { character, equipped } = playerOf('realistic', classId, level, content, set, path);
  return { character, equipped, name };
};

// A unit's own moves, in order, from a duel's log: the time of each and
// the index of its first event. Each of them leaves a blow of the unit or
// of its summon (a hit, a critical hit or a dodged blow with the unit as
// the actor), a blow of the unit that the rival's summon took, or a summon
// called or risen again. A foe raised by poison (`risen`) rises the moment
// it falls, at any unit's move, so it does not count; nor does an answer to
// a blow (`counter`). (A move of a unit frozen by a Lodowy Król would count
// without a mark: no rival here freezes.)
function movesOf(events, id) {
  const moves = [];
  for (const [at, event] of events.entries()) {
    if (event.actor !== id || event.skill === 'risen') continue;
    const own = (MOVES.has(event.kind) && !event.counter) || (event.kind === 'summon' && (event.state === 'up' || event.state === 'hit'));
    if (own && moves.at(-1)?.t !== event.t) moves.push({ t: event.t, at });
  }
  return moves;
}
const ownMoves = (events, id) => movesOf(events, id).map((move) => move.t);

// A summon that rises again (Wieczny legion's `returns`): its event names
// its place (`order`) and no number called at once (`count`).
const isReturn = (event) => event.order !== undefined && event.count === undefined && Boolean(content.skillsById[event.skill]?.params.returns);
// The calls of a summoning skill by `id` (not its knights rising again).
const callsOf = (events, id, skill) => events.filter((event) => event.kind === 'summon' && event.state === 'up' && event.actor === id && event.skill === skill && !isReturn(event));

const LEVEL = 246;
const licz = fighter('shadow', LEVEL, 0, 'poisoned-blade', 'Licz');
// A rival that neither summons nor freezes, so the log tells the Licz's
// moves (ownMoves).
const rival = fighter('warrior', LEVEL, 1, null, 'Rywal');
const army = content.skillsById['army-of-dead'];

describe('the Licz in the Arena: its knight and Armia umarłych', () => {
  test('the sides: a Licz of level 246 with Armia umarłych, a Pogromca Hord without summons', () => {
    assert.equal(licz.character.evolution, 'lich');
    assert.ok(licz.character.skills['army-of-dead'] > 0);
    assert.equal(rival.character.evolution, 'horde-slayer');
    // As the Król Nawii's Legion since 22.12.2026 (8 and 6 until then).
    assert.equal(army.cooldown, 10);
    assert.equal(army.params.turns, 5);
  });

  test('a longer duel: the Licz calls its knight on its first move and again each time Armia umarłych is ready, 10 of its moves later, while its mana lasts', () => {
    const duel = arenaDuel({ attacker: licz, defender: rival, seed: 'licz-1' }, content);
    const { events } = duel.fight;
    const times = ownMoves(events, 'a0');
    const calls = callsOf(events, 'a0', 'army-of-dead');
    // Called on the Licz's first move and again on every 10th move after it.
    // (How many times depends on how long this duel lasts: twice since the
    // duels are about half as long, 24.12.2026.)
    assert.ok(calls.length >= 2, `${calls.length} calls`);
    assert.deepEqual(
      calls.map((call) => times.indexOf(call.t)),
      calls.map((_, index) => army.cooldown * index),
    );
    // The knight has its whole share of the HP on the Licz's card, as its
    // skill says (1271 B, 1495 A, #491), though every blow at the Licz is
    // weaker by its Zahartowanie: the blows at the knight strike whole
    // (below), so that it takes as many blows as on an exploration. (From
    // #469 to 0.8.22 its HP was less by as much as every blow.)
    const unit = duelist(licz, 'a0', 'ally', content);
    const share = skillParams(army, licz.character.skills['army-of-dead'], content).hp;
    assert.equal(calls[0].summonHp, Math.round(unit.maxHp * share));
    assert.equal(duel.fight.allies[0].maxHp, unit.maxHp);
    assert.ok(share < 1);
    assert.ok(calls[0].summonHp < unit.maxHp);
    // It stands the rival's blows, as it would on an exploration: two of
    // them in 11 of 12 such duels until 0.7.26, one in 7 of 12 from 0.7.27
    // on, when the Pogromca Hord's skills grew by a tenth, and three or four
    // now (26.12.2026), so that in this duel it goes away as its time is up.
    const end = events.find((event) => event.kind === 'summon' && ['fell', 'gone'].includes(event.state) && event.target === 'a0');
    const blows = events.filter((event) => event.kind === 'summon' && event.state === 'hit' && event.target === 'a0' && event.t <= end.t);
    assert.ok(blows.length >= 2, `${blows.length} blows`);
    // Each call costs mana, and the duel spends it.
    const start = duel.fight.allies[0].mana;
    assert.ok(start - calls[0].mana.a0 > 0);
    assert.ok(calls.at(-1).mana.a0 < 0.8 * start, JSON.stringify({ start, left: calls.at(-1).mana.a0 }));
  });

  // One rule for every fight since 26.12.2026 (src/engine/combat.js,
  // `through` and summonTakes).
  test('a blow at the knight strikes whole, a rival\'s in a duel as a creature\'s on an exploration, and one at the Licz is weaker by its Zahartowanie', () => {
    const times = hardening(LEVEL, content.balance);
    assert.ok(times > 2);
    const boar = { ...monsterCombatant({ monsterId: 'boar', level: LEVEL, id: 'e0' }, content), hp: 1e6, maxHp: 1e6 };
    // The first blow at the knight, or at the Licz with no knight, with the
    // Licz as it is and without its Zahartowanie: the same draws, so the same
    // blow otherwise.
    const first = (foe, { knight, ...change }) => {
      const unit = duelist(licz, 'a0', 'ally', content);
      const allies = [{ ...unit, ...(!knight && { skills: [] }), ...change }];
      const { events } = simulateFight({ allies, enemies: [foe], rng: createRng('licz-hardened'), content, record: true, maxActions: 60 });
      return events.find((event) => event.target === 'a0' && (knight ? event.kind === 'summon' && event.state === 'hit' : event.actor === 'e0' && event.kind === 'hit')).damage;
    };
    for (const [foe, at] of [[duelist(rival, 'e0', 'enemy', content), times], [boar, 1]]) {
      assert.equal(first(foe, { knight: true }), first(foe, { knight: true, hardened: undefined }), foe.name);
      const [weaker, whole] = [first(foe, { knight: false }), first(foe, { knight: false, hardened: undefined })];
      assert.ok(Math.abs(weaker * at - whole) <= at, JSON.stringify({ foe: foe.name, weaker, whole, at }));
    }
  });

  test('in every duel, attacking and defending, the Licz calls its knight on its moves 0, 10, 20… while its mana lasts, and never while it stands', () => {
    let again = 0;
    let once = 0;
    for (let seed = 0; seed < 12; seed++) {
      for (const [attacker, defender, id] of [
        [licz, rival, 'a0'],
        [rival, licz, 'e0'],
      ]) {
        const { events } = arenaDuel({ attacker, defender, seed: `licz-${seed}` }, content).fight;
        const times = ownMoves(events, id);
        const calls = callsOf(events, id, 'army-of-dead').map((call) => times.indexOf(call.t));
        // Each call on the next of its moves 0, 10, 20…; at the end of a long
        // duel the mana may run short.
        assert.deepEqual(calls, calls.map((_, index) => index * army.cooldown), `licz-${seed} ${id}: ${times.length} moves`);
        assert.ok(calls.length >= 1 && calls.length <= Math.floor((times.length - 1) / army.cooldown) + 1);
        // A knight falls or goes before the next call.
        let standing = 0;
        for (const event of events) {
          if (event.kind !== 'summon' || event.skill === 'risen' || (event.target !== id && event.actor !== id)) continue;
          if (event.state === 'up' && event.actor === id) {
            assert.equal(standing, 0, `licz-${seed} ${id}: called while one stands`);
            standing += 1;
          }
          if ((event.state === 'fell' || event.state === 'gone') && event.target === id) standing -= 1;
        }
        if (calls.length > 1) again += 1;
        else once += 1;
      }
    }
    // The knight comes back in almost every duel.
    assert.ok(again >= 20, `again ${again}, once ${once}`);
  });

  // Up to 23.12.2026 the rival killed by the Licz's poison rose as the duel
  // ended, a line with nothing after it; the last foe to fall no longer rises
  // (the audit of the duel's rules; rise, src/engine/combat.js).
  test('a foe raised by poison rises only as it falls, and the last foe ends the fight, so no one rises in a duel', () => {
    // Since 0.6.95 (the Licz's skills ×0.9) its poison ends fewer of
    // these duels, and since 0.7.26 (1689 A) the poison meets the rival's
    // whole Odporność na magię, striking half as hard again: of 32 duels
    // none with the Licz's first four gears, 7 with its sixth gear and 12
    // with its seventh, so these two go here. Since 0.7.27 (the Licz's
    // skills ×0.9 again, the Pogromca Hord's ×1.1) the poison ends none of
    // its duels against the Pogromca Hord, so the rival here is an Awatar
    // Żywiołów, whom it ends in 10 of 32 duels. Since the balance of all the
    // forms (22.12.2026) it ends none of those, so the rival is a Bogobójca.
    const rival = fighter('shadow', LEVEL, 1, null, 'Rywal');
    assert.equal(rival.character.evolution, 'godslayer');
    let poisoned = 0;
    for (const side of [fighter('shadow', LEVEL, 2, 'poisoned-blade', 'Licz'), fighter('shadow', LEVEL, 7, 'poisoned-blade', 'Licz')]) {
      for (let seed = 0; seed < 16; seed++) {
        const { events } = arenaDuel({ attacker: side, defender: rival, seed: `licz-${seed}` }, content).fight;
        assert.ok(!events.some((event) => event.kind === 'summon' && event.skill === 'risen'), `licz-${seed}`);
        // The duels the poison ended: the rival's fall is their last line.
        const fall = events.findIndex((event) => event.kind === 'kill' && event.target === 'e0');
        if (fall < 1 || events[fall - 1].kind !== 'tick') continue;
        poisoned += 1;
        assert.ok(events.slice(fall + 1).every((event) => !MOVES.has(event.kind) && event.kind !== 'summon'), `licz-${seed}`);
      }
    }
    assert.ok(poisoned >= 1);
  });
});

describe('the Cesarz Nawii in the Arena: Wieczny legion', () => {
  const cesarz = fighter('shadow', 400, 0, 'poisoned-blade', 'Cesarz');
  const foe = fighter('warrior', 400, 1, null, 'Rywal');
  const legion = content.skillsById['eternal-legion'];

  test('a knight that falls rises again at the Cesarz\'s next move with half of its HP while its 6 moves run, and its card keeps its full HP', () => {
    assert.equal(cesarz.character.evolution, 'navia-emperor');
    assert.equal(foe.character.evolution, 'unstoppable');
    let returns = 0;
    let late = 0;
    for (let seed = 0; seed < 32 || (late === 0 && seed < 400); seed++) {
      const { events } = arenaDuel({ attacker: cesarz, defender: foe, seed: `cesarz-${seed}` }, content).fight;
      const moves = movesOf(events, 'a0');
      const times = moves.map((move) => move.t);
      let called = null;
      // The playback's cards of the knights, by their place: the most HP each shows.
      const cards = new Map();
      for (const [index, event] of events.entries()) {
        if (event.kind !== 'summon' || event.skill === 'risen' || event.target !== 'a0') continue;
        if (event.state === 'up' && !isReturn(event)) {
          called = { move: times.indexOf(event.t), hp: event.summonHp };
          assert.equal(event.count, legion.params.count);
          for (let order = 1; order <= event.count; order++) cards.set(order, summonMaxHp(cards.get(order), event.summonHp));
        }
        if (event.state !== 'fell') continue;
        // The Cesarz's next move after the fall, and whether the knight's
        // time still runs then.
        const next = moves.findIndex((move) => move.at > index);
        if (next < 0) continue;
        const back = events.find((one, at) => at > index && isReturn(one) && one.order === event.summonOrder && one.t === times[next]);
        if (next >= called.move + legion.params.turns) {
          assert.equal(back, undefined, `cesarz-${seed}: a knight past its time rose again`);
          late += 1;
          continue;
        }
        assert.ok(back, `cesarz-${seed}: knight ${event.summonOrder} fell at ${event.t} and did not rise at ${times[next]}`);
        returns += 1;
        assert.equal(back.summonHp, Math.max(1, Math.round(called.hp * legion.params.returns)));
        // The card: back with half of its full HP, not full.
        const shown = summonMaxHp(cards.get(back.order), back.summonHp);
        cards.set(back.order, shown);
        assert.equal(shown, called.hp);
        assert.equal(back.summonHp, Math.max(1, Math.round(shown * legion.params.returns)));
      }
    }
    assert.ok(returns >= 8, `${returns} knights rose again`);
    // And a knight that fell as its time was running out stayed down.
    assert.ok(late >= 1, `${late} knights fell too late to rise`);
  });

  test('a summon\'s card: new, with the HP it comes with; called again, as it was; a knight back with half, with its full HP', () => {
    assert.equal(summonMaxHp(undefined, 5270), 5270);
    assert.equal(summonMaxHp(5270, 5270), 5270);
    assert.equal(summonMaxHp(12664, 6332), 12664);
  });
});
