// The Nekromanta line's summons in the Arena's duels (2.12.2026). A
// moderator (poz. 250), confirmed by another (poz. 243): „Coś jest nie tak z
// liczem na arenie, zabijam szkieleta i on już więcej nie wstaje potem”.
// The engine was right, by the words of the skill and of the Arena's rules
// (DECISIONS.md, „Licz na Arenie: szkielet, który nie wstaje”): Armia
// umarłych calls its knight on the Licz's first move, with a share of the
// Licz's HP before the duel's factor („Przywołańce mają tyle HP co na
// wyprawach”, 1271 B), so a rival's blow, made for the duel's HP, fells it
// at once; the skill is ready again 11 of the Licz's own moves after it was
// used („najwyżej co 11. ruch”), and the Licz calls the knight again then,
// every time: mana never runs short. Many duels end before that move, and
// then the knight never comes back. On an exploration every fight starts
// with the skill ready, so its pause did not show there. The Cesarz Nawii's
// knights (Wieczny legion) rise again at its next move with half of their
// HP, as their words say; the playback showed such a knight's card full
// (6 332 / 6 332 for a knight of 12 664 HP) and now keeps its full HP
// (summonMaxHp, src/client/summon-place.js). A foe raised by poison (Żniwo,
// Nieśmiertelność) rises the moment it falls, so in a duel only as it ends.
// Since the same day (the author: „Każda forma która ma Przywołańców powinna
// mieć je silniejsze/częstsze a sama bić słabiej, jej siła ma z nich
// wynikać”) Armia umarłych is ready again 8 of the Licz's moves after it
// was used and its knight stands 6, so the knight comes back in almost
// every duel: in all 24 duels below (with 11 moves at least 4 of them ended
// before it came back).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { summonMaxHp } from '../src/client/summon-place.js';
import { arenaDuel, duelist, skillParams } from '../src/engine/index.js';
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
const fallsOf = (events, id, skill) => events.filter((event) => event.kind === 'summon' && event.state === 'fell' && event.target === id && event.summonSkill === skill);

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
    assert.equal(army.cooldown, 8);
    assert.equal(army.params.turns, 6);
  });

  test('a longer duel: the knight falls to the first blow it takes, and the Licz calls it again exactly when Armia umarłych is ready, 8 of its moves after the first call', () => {
    const duel = arenaDuel({ attacker: licz, defender: rival, seed: 'licz-1' }, content);
    const { events } = duel.fight;
    const times = ownMoves(events, 'a0');
    const calls = callsOf(events, 'a0', 'army-of-dead');
    const falls = fallsOf(events, 'a0', 'army-of-dead');
    // Called on the Licz's first move and again on its 8th move after it.
    assert.deepEqual(
      calls.map((call) => times.indexOf(call.t)),
      [0, army.cooldown],
    );
    // The knight has the share of the Licz's HP before the duel's factor
    // (1271 B), far less than the Licz has in the duel.
    const unit = duelist(licz, 'a0', 'ally', { factor: duel.hpFactor, armor: 1 }, content);
    const share = skillParams(army, licz.character.skills['army-of-dead'], content).hp;
    assert.equal(calls[0].summonHp, Math.round(unit.baseMaxHp * share));
    assert.ok(calls[0].summonHp < duel.fight.allies[0].maxHp / 10);
    // The rival's first blow at it takes more than all of its HP, and it
    // falls long before its 6 moves run out.
    const firstHit = events.find((event) => event.kind === 'summon' && event.state === 'hit' && event.target === 'a0');
    assert.ok(firstHit.damage >= calls[0].summonHp, JSON.stringify(firstHit));
    assert.equal(firstHit.summonHp, 0);
    assert.ok(falls[0].t < times[army.params.turns]);
    assert.equal(events.indexOf(falls[0]), events.indexOf(firstHit) + 1);
    // Mana does not hold it back: what is left after the second call would
    // pay for many more.
    const start = duel.fight.allies[0].mana;
    const cost = start - calls[0].mana.a0;
    assert.ok(cost > 0);
    assert.ok(calls[1].mana.a0 > 10 * cost, JSON.stringify({ start, cost, left: calls[1].mana.a0 }));
  });

  test('a short duel: the knight falls and the duel ends before the Licz\'s 8th move after the call, so it is called only once (the moderators\' duels, now rare)', () => {
    const duel = arenaDuel({ attacker: licz, defender: rival, seed: 'licz-28' }, content);
    const { events } = duel.fight;
    const times = ownMoves(events, 'a0');
    assert.equal(callsOf(events, 'a0', 'army-of-dead').length, 1);
    assert.equal(fallsOf(events, 'a0', 'army-of-dead').length, 1);
    assert.ok(times.length <= army.cooldown, `${times.length} moves of the Licz`);
    assert.equal(duel.limit, false);
  });

  test('in every duel, attacking and defending, the Licz calls its knight on its moves 0, 8, 16… as long as the duel lasts, and never while it stands', () => {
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
        const expected = Array.from({ length: Math.floor((times.length - 1) / army.cooldown) + 1 }, (_, index) => index * army.cooldown);
        assert.deepEqual(calls, expected, `licz-${seed} ${id}: ${times.length} moves`);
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

  test('a foe raised by poison rises only as it falls, so in a duel only at its end: no blow comes after it', () => {
    let raised = 0;
    for (let seed = 0; seed < 16; seed++) {
      const { events } = arenaDuel({ attacker: licz, defender: rival, seed: `licz-${seed}` }, content).fight;
      const at = events.findIndex((event) => event.kind === 'summon' && event.skill === 'risen');
      if (at < 0) continue;
      raised += 1;
      assert.equal(events[at - 1].kind, 'kill');
      assert.equal(events[at - 1].target, 'e0');
      assert.ok(events.slice(at + 1).every((event) => !MOVES.has(event.kind) && event.kind !== 'summon'), `licz-${seed}`);
    }
    assert.ok(raised >= 1);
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
    for (let seed = 0; seed < 8; seed++) {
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
