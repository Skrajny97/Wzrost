// The skills that worked once a fight come back (29.12.2026). A player, of
// Lodowe serce: „nie jestem zwolennikiem jednorazowych umiejętności”, and the
// author: „inne umiejętności jednorazowe też trzeba zaadresować”. A skill
// woken by low HP comes back after its cooldown, once the one before it is
// over; so does Strzał z ukrycia after its first move, Odwrócenie losu and
// Przeznaczenie, whose first turn of a fight takes no mana, as when they
// worked once. Lodowe serce holds for a few of the foes' blows, not of its
// user's moves, so a frozen foe does not waste it („tylko działa 4 ruchy a w
// tych 4 ruchach przeciwnik może być zamrożony”). Raising the fallen stays
// once a fight, and so do the traits that raise or keep from death.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { arenaDuel, companionCombatant, companionSkills, createRng, monsterCombatant, playerCombatant, simulateFight, skillCost, topLevel } from '../src/engine/index.js';
import { WOUND_KINDS, comesBack } from '../src/engine/skills.js';
import { linesOf, playerAs } from '../tools/form-power.mjs';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

const english = Object.assign({}, ...['skills', 'evolutions'].map((file) => {
  const data = JSON.parse(readFileSync(new URL(`../data/en/${file}.json`, import.meta.url), 'utf8'));
  return data.skills ?? data;
}));
const every = Object.values(content.skillsById);
const woken = every.filter((skill) => WOUND_KINDS.has(skill.kind));
const skill = (id) => content.skillsById[id];

// A character with these skills alone, at their top level: of the class
// before its evolution, or of the skill's form at its stage's class level.
const STAGES = [[40, 45], [60, 70], [120, 150], [230, 250], [300, 350], [400, 450]];
function fighter(ids, { id = 'a0', side = 'ally', hpShare = 1, form = skill(ids[0])?.evolution ?? null, classId = null, params = {} } = {}) {
  const evolution = form ? content.evolutionsById[form] : null;
  const [level, classLevel] = STAGES[evolution ? (evolution.stage ?? 1) : 0];
  const { character, equipped } = typicalCharacter(evolution?.classId ?? classId ?? skill(ids[0]).classId, level, content);
  const skills = Object.fromEntries(ids.map((one) => [one, topLevel(skill(one), content)]));
  const unit = playerCombatant({ character: { ...character, classLevel, skills, ...(form ? { evolution: form } : { evolution: undefined }) }, equipped, name: id, id, side }, content);
  return { ...unit, hp: Math.round(unit.maxHp * hpShare), skills: unit.skills.map((one) => ({ ...one, params: { ...one.params, ...params } })) };
}
// A foe that never falls and takes about `share` of the character's HP with
// each blow, whatever guards it.
function foe(against, share, { id = 'e0', monsterId = 'wolf', ...more } = {}) {
  const unit = { ...monsterCombatant({ monsterId, level: against.level, id }, content), hp: 1e9, maxHp: 1e9, ...more };
  const { events } = simulateFight({ allies: [{ ...against, hp: 1e9, maxHp: 1e9, skills: [], feat: undefined }], enemies: [unit], rng: createRng('miara'), content, record: true, maxActions: 60 });
  const blows = events.filter((event) => event.actor === id && event.kind === 'hit').map((event) => event.damage);
  const each = blows.reduce((sum, damage) => sum + damage, 0) / blows.length;
  return { ...unit, damageScale: (unit.damageScale * share * against.maxHp) / each };
}
const fight = (allies, enemies, seed, maxActions = 400) => simulateFight({ allies, enemies, rng: createRng(seed), content, record: true, maxActions }).events;
const LANDED = new Set(['hit', 'crit']);
// The moves of `id` before the event at `index`: its own blows and skills, each moment one.
const movesBefore = (events, index, id = 'a0') => new Set(events.slice(0, index).filter((event) => event.actor === id && !event.counter && !event.quiet && ['hit', 'crit', 'dodge', 'heal', 'skill'].includes(event.kind) && event.t > 0).map((event) => event.t)).size;
// Where a skill of a0 went out: the line that says so (a sweep's blows and what it leaves for later not among them).
const casts = (events, id) => events.flatMap((event, index) => (event.actor === 'a0' && event.skill === id && !event.quiet && (event.kind === 'skill' || event.kind === 'heal' || LANDED.has(event.kind) || event.kind === 'dodge') ? [index] : []));
const moments = (events, id) => casts(events, id).filter((index, place, all) => place === 0 || events[all[place - 1]].t !== events[index].t);

describe('every skill of a fight comes back but the raising of the fallen', () => {
  test('a skill has a cooldown, unless it works from the start of a fight or raises the fallen', () => {
    for (const one of every) assert.equal(one.cooldown >= 1, comesBack(one), one.id);
    assert.deepEqual(every.filter((one) => one.kind === 'miracle').map((one) => one.id), ['miracle']);
    assert.equal(woken.length, 12);
  });

  test('a grown skill never comes back later than the one it grows out of', () => {
    for (const one of woken) if (one.from) assert.ok(one.cooldown <= skill(one.from).cooldown, `${one.id}: every ${one.cooldown} moves after ${skill(one.from).cooldown}`);
    assert.ok(skill('destiny').cooldown <= skill('fate-reversal').cooldown);
  });

  test('the cards say so, in Polish and in English: how often it works, and no „Raz na walkę” but for a raising', () => {
    for (const one of [...woken, skill('ambush-shot'), skill('fate-reversal'), skill('destiny')]) {
      assert.match(skillCost(one, content), new RegExp(`, najwyżej co ${one.cooldown}\\. ruch\\.$`), one.id);
      for (const [text, once] of [[one.effect, /raz na walkę/i], [one.brief, /raz na walkę/i], [english[one.id].effect, /once (?:a|per) fight/i], [english[one.id].brief, /once (?:a|per) fight/i]]) {
        if (one.params.miracle === undefined) assert.doesNotMatch(text, once, `${one.id}: ${text}`);
        else assert.match(text, once, `${one.id}: ${text}`);
      }
    }
    assert.match(skillCost(skill('miracle'), content), /^Nie kosztuje many\. Działa raz na walkę\.$/);
    for (const id of ['fate-reversal', 'destiny']) assert.match(skillCost(skill(id), content), /^Pierwszy raz w walce nie kosztuje many, potem \d+ many/, id);
  });

  test("a companion's skills are the same ones, with the same cooldowns", () => {
    for (const [classId, path] of [['warrior', 'unyielding'], ['mage', 'mana-shield'], ['shadow', 'shadow-dance'], ['mage', 'frost-gust'], ['cleric', 'blessing']]) {
      const mates = content.skills.filter((one) => one.classId === classId && one.id !== path).map((one) => one.id);
      for (const [level, classLevel] of STAGES) {
        const companion = { id: 't', name: 'Towarzysz', classId, appearance: 'male', level, classLevel, traits: [], skills: [path, mates[0]], gear: [] };
        const unit = companionCombatant(companion, { level, classLevel }, content);
        assert.deepEqual(unit.skills.map((one) => one.id).sort(), [...companionSkills({ ...companion, classLevel }, content)].sort(), `${classId} ${classLevel}`);
        for (const one of unit.skills) assert.equal(one.cooldown, skill(one.id).cooldown ?? 1, one.id);
      }
    }
  });
});

describe('a skill woken by low HP', () => {
  for (const one of woken) {
    test(`${one.name} wakes again, at most every ${one.cooldown} moves, and only once the one before it is over`, () => {
      // Below the mark from the start, with mana for many of them, and a foe
      // so weak that the fight lasts.
      const unit = { ...fighter([one.id]), maxHp: 1e6, hp: Math.round(1e6 * (one.params.below - 0.05)), maxMana: 1e6, mana: 1e6, feat: undefined };
      const events = fight([unit], [foe(unit, 0.012)], `wraca:${one.id}`);
      const woke = events.flatMap((event, index) => (event.actor === 'a0' && event.skill === one.id && event.skillName && (event.kind === 'skill' || event.kind === 'heal') ? [index] : []));
      assert.ok(woke.length >= 2, `${woke.length} times in ${movesBefore(events, events.length)} moves`);
      woke.slice(1).forEach((index, place) => {
        const [before, now] = [woke[place], index].map((at) => movesBefore(events, at));
        assert.ok(now - before >= one.cooldown - 1, `again after ${now - before} moves`);
        const between = events.slice(woke[place] + 1, index);
        if (one.kind === 'guard') assert.ok(between.some((event) => event.kind === 'fade' && event.skill === one.id), 'the armour before it is over');
        if (one.kind === 'shield') assert.equal(between.findLast((event) => event.target === 'a0' && event.shield !== undefined).shield, 0, 'the shield before it is spent');
      });
    });
  }

  for (const one of woken.filter(({ params }) => params.pool)) {
    test(`${one.name} takes what mana there is the first time, and comes back only with mana for half of it`, () => {
      // (Without its trait no mana comes back in a fight, so what is left of
      // it is what the next shield may take.)
      const unit = { ...fighter([one.id]), feat: undefined };
      const { params } = unit.skills[0];
      const whole = Math.min(Math.round(unit.maxMana * params.pool), Math.ceil((params.most * unit.maxHp) / params.ratio));
      const shields = (mana) => {
        const hurt = { ...unit, hp: Math.round(unit.maxHp * (one.params.below - 0.05)), mana };
        return fight([hurt], [foe(unit, 0.03)], `pula:${one.id}`).flatMap((event) => (event.actor === 'a0' && event.skill === one.id && event.kind === 'skill' ? [event.shield] : []));
      };
      const share = content.balance.combat.shieldAgain;
      assert.ok(share > 0 && share < 1);
      const small = shields(Math.round(0.1 * whole));
      assert.equal(small.length, 1, 'the first takes even a little');
      assert.ok(small[0] > 0 && small[0] < 0.12 * whole * params.ratio, `${small[0]}`);
      const [first, ...later] = shields(Math.round((1 + share - 0.05) * whole));
      assert.ok(first > 0.95 * whole * params.ratio, `${first}`);
      assert.deepEqual(later, [], 'too little mana for another');
      const [, second, ...none] = shields(Math.round((1 + share + 0.05) * whole));
      assert.ok(second > share * whole * params.ratio && second < 0.7 * whole * params.ratio, `${second} of ${whole * params.ratio}`);
      assert.deepEqual(none, []);
    });
  }

  test('it does not wake above its mark, however long since the last one', () => {
    // Healed whole at the start of each of its moves.
    const unit = { ...fighter(['ice-heart']), regen: 1 };
    const events = fight([unit], [foe(unit, 0.05)], 'zdrowy');
    assert.ok(events.filter((event) => event.actor === 'e0' && LANDED.has(event.kind)).length > 60);
    assert.equal(events.filter((event) => event.skill === 'ice-heart').length, 0);
  });
});

describe('Lodowe serce counts the blows, not its moves', () => {
  const heart = (more = {}) => {
    const unit = fighter(['ice-heart'], { params: { freezeChance: 1, ...more } });
    return { ...unit, hp: Math.round(unit.maxHp * 0.55) };
  };
  // The blows that struck a0 and its own moves while each armour held.
  const armours = (events) => events.flatMap((event, index) => {
    if (event.skill !== 'ice-heart' || event.kind !== 'skill') return [];
    const end = events.findIndex((other, at) => at > index && other.kind === 'fade' && other.skill === 'ice-heart');
    if (end < 0) return [];
    const held = events.slice(index + 1, end);
    return [{ blows: held.filter((other) => other.target === 'a0' && LANDED.has(other.kind)), moves: movesBefore(events, end) - movesBefore(events, index), frozen: held.filter((other) => other.kind === 'stun' && other.target === 'e0' && /zamarza/.test(other.text)).length }];
  });
  const hits = skill('ice-heart').params.hits;

  test('it holds for so many blows as its card says, though each of them freezes the foe', () => {
    const unit = heart();
    const told = armours(fight([unit], [foe(unit, 0.01)], 'zamrozony'));
    assert.ok(told.length >= 2, `${told.length}`);
    for (const { blows, moves, frozen } of told) {
      assert.equal(blows.length, hits);
      // Every blow cost the foe its next move, so the armour outlasts the four moves it had until 29.12.2026.
      assert.ok(frozen >= hits - 1, `${frozen}`);
      assert.ok(moves > hits, `${moves} moves`);
    }
  });

  test('each of the blows it counts takes its share less', () => {
    const [armed, bare] = [heart(), heart({ reduction: 1e-9 })];
    const against = foe(armed, 0.01);
    const [one, two] = [armed, bare].map((unit) => armours(fight([unit], [against], 'sila')).flatMap(({ blows }) => blows.filter((event) => event.kind === 'hit').map((event) => event.damage)));
    const mean = (list) => list.reduce((sum, damage) => sum + damage, 0) / list.length;
    const { reduction } = armed.skills[0].params;
    assert.ok(Math.abs(mean(one) / mean(two) - (1 - reduction)) < 0.04, `${mean(one)} of ${mean(two)}`);
  });

  test('the line of the fight and the card name the blows', () => {
    const unit = heart();
    const line = fight([unit], [foe(unit, 0.01)], 'slowa').find((event) => event.skill === 'ice-heart' && event.kind === 'skill').text;
    assert.match(line, new RegExp(`Przez ${hits} cios(?:|y|ów) lodowy pancerz zatrzymuje ${Math.round(unit.skills[0].params.reduction * 100)}% obrażeń`));
  });
});

describe('Odwrócenie losu and Przeznaczenie', () => {
  // The moments the foes lost their moves.
  const reversals = (events, id) => events.flatMap((event, index) => (event.skill === id && event.kind === 'skill' && event.targets ? [index] : []));
  for (const id of ['fate-reversal', 'destiny']) {
    test(`${skill(id).name} comes back every ${skill(id).cooldown} moves while someone misses what it gives`, () => {
      const unit = fighter([id], { hpShare: 0.5 });
      const events = fight([unit], [foe(unit, 0.03)], `los:${id}`);
      const turned = reversals(events, id);
      assert.ok(turned.length >= 2, `${turned.length}`);
      turned.slice(1).forEach((index, place) => {
        const moves = movesBefore(events, index) - movesBefore(events, turned[place]);
        assert.ok(moves >= skill(id).cooldown - 1, `again after ${moves} moves`);
      });
      // Each time the party heals, and the hymn after it is told.
      for (const index of turned) {
        assert.ok(events.slice(0, index).findLast((event) => event.kind === 'heal' && event.skill === id && !event.quiet).amount > 0);
        assert.match(events.slice(index + 1).find((event) => event.skill === id && event.kind === 'skill').text, /cała drużyna odzyskuje co ruch/);
      }
      // Nobody hurt, nothing to turn.
      const whole = { ...fighter([id]), regen: 1 };
      assert.equal(fight([whole], [foe(whole, 0.02)], `caly:${id}`).filter((event) => event.skill === id).length, 0);
    });
  }

  for (const id of ['fate-reversal', 'destiny']) {
    test(`${skill(id).name} takes no mana the first time in a fight, and its cost each time it comes back`, () => {
      const unit = fighter([id], { hpShare: 0.5 });
      const cost = unit.skills[0].mana;
      assert.ok(cost > skill(id).mana, `${cost}`);
      const turns = (mana) => reversals(fight([{ ...unit, maxMana: Math.max(mana, 1), mana }], [foe(unit, 0.03)], `mana:${id}`), id).length;
      assert.equal(turns(0), 1, 'with no mana at all');
      assert.equal(turns(cost - 1), 1, 'with too little for a second one');
      assert.equal(turns(cost), 2);
      assert.equal(turns(2 * cost), 3);
    });

    test(`two of the form that has ${skill(id).name} still end their duel`, () => {
      const { evolution } = skill(id);
      const [level] = STAGES[content.evolutionsById[evolution].stage];
      const line = linesOf(content).find((one) => one.id === evolution);
      for (const [index, [one, two]] of [[0, 1], [1, 0], [0, 0]].entries()) {
        const [attacker, defender] = [one, two].map((set) => playerAs(line, level, set, content));
        const duel = arenaDuel({ attacker, defender, seed: `koniec:${id}:${index}` }, content, { record: false });
        assert.ok(!duel.limit && duel.result !== 'draw', `${duel.moves} moves: ${duel.result}`);
      }
    });
  }

  test('Przeznaczenie also raises the first to fall, once a fight, whether it waits for its cooldown or not, without mana', () => {
    const seer = { ...fighter(['destiny'], { hpShare: 0.5 }), position: 'back', mana: 0 };
    const mate = fighter(['last-frenzy'], { id: 'a1', hpShare: 0.02 });
    const share = seer.skills[0].params.miracle;
    const hard = foe(mate, 0.3, { monsterId: 'bear' });
    const events = fight([seer, { ...mate, skills: [], feat: undefined }], [hard, { ...hard, id: 'e1' }], 'podnosi', 200);
    const raised = events.filter((event) => event.kind === 'heal' && /wstaje z \d+ HP/.test(event.text ?? ''));
    assert.equal(raised.length, 1);
    assert.equal(raised[0].amount, Math.round(mate.maxHp * share));
    assert.ok(share <= 0.5, `${share}`);
    // By itself: no foe loses a move with it.
    assert.ok(!reversals(events, 'destiny').some((index) => events[index].t === raised[0].t && events[index].text.includes('wstaje')));
    assert.ok(reversals(events, 'destiny').length >= 1);
  });
});

test('Strzał z ukrycia opens the fight and comes back after its cooldown', () => {
  const archer = fighter(['piercing-shot', 'ambush-shot'], { form: 'sniper' });
  const lasting = { ...archer, maxMana: 1e6, mana: 1e6 };
  const events = fight([lasting], [foe(archer, 0.001)], 'ukrycie');
  const shots = moments(events, 'ambush-shot').map((index) => movesBefore(events, index));
  assert.equal(shots[0], 0, 'the first move');
  assert.ok(shots.length >= 3, `${shots}`);
  shots.slice(1).forEach((move, place) => assert.equal(move - shots[place], skill('ambush-shot').cooldown, `${shots}`));
});
