// The Arena through the forms' mechanics (1271 B, 26.11.2026; the author:
// „trzeba rozwiązać balans postaci inaczej niż przez te modyfikatory na
// arenie, to trzeba dogłębnie z pozycji mechanik”; DECISIONS.md, „Arena
// przez mechanikę (1271 B, 26.11.2026)”). No form has a strength of its own
// in the players' duels any more (duelPower, duelHp and duelSummonPower are
// gone), and since 26.12.2026 the duels have no rules of their own either
// (the author: „wszystko musi być takie samo wszędzie”): a character's
// Zahartowanie, the heals fading in a fight that drags on and the
// reflection's cap are every fight's (balance.json combat), and the judge by
// the HP left is the end of any fight of players (test/pvp-arena.test.js).
// Instead 28 numbers of 18 forms' skills and traits changed, the same in
// every fight: a verdict strikes a lone foe at any HP, Stos burns a lone foe
// harder, the Tytan's shockwave passes all armour, the Archanioł heals
// again and again, the Pradruid's Wisdom gives its summons HP and no more
// blows, and the weaker sides: the Władca Piorunów's ball, the
// Gromowładny's stuns and slow, the Mistrz Łowów's harpoon, the Bastion's
// throwing back and the hurricanes' bleeding.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { createRng, monsterCombatant, playerCombatant, simulateFight } from '../src/engine/index.js';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

const english = JSON.parse(readFileSync(new URL('../data/en/evolutions.json', import.meta.url), 'utf8'));
const skill = (id) => content.skillsById[id];
const BLOWS = ['hit', 'crit'];

// A character of a form at its stage's usual levels (as the evolution
// tests make them), with the form's skills at their stage's level (`only`:
// just these of them).
const STAGES = { 2: [90, 120, 50], 3: [160, 230, 100], 4: [270, 330, 150], 5: [350, 420, 200] };
function form(evolutionId, { only, id = 'a0' } = {}) {
  const evolution = content.evolutionsById[evolutionId];
  const [level, classLevel, skillLevel] = STAGES[evolution.stage];
  const { character, equipped } = typicalCharacter(evolution.classId, level, content);
  const skills = Object.fromEntries(evolution.skills.filter((one) => !only || only.includes(one)).map((one) => [one, skillLevel]));
  return playerCombatant({ character: { ...character, classLevel, skills, evolution: evolutionId }, equipped, name: evolution.name, id }, content);
}
// A creature of a level with plenty of HP; `soft`: striking a quarter as
// hard, so the character lasts it out.
const sturdy = (monsterId, level, id, { soft = true, ...extra } = {}) => {
  const unit = monsterCombatant({ monsterId, level, id }, content);
  return { ...unit, hp: 200000, maxHp: 200000, ...(soft && { damageScale: unit.damageScale * 0.25 }), ...extra };
};
const fight = (seed, allies, enemies, maxActions) => simulateFight({ allies, enemies, rng: createRng(seed), content, record: true, ...(maxActions && { maxActions }) });
const withParam = (unit, skillId, key, value) => ({ ...unit, skills: unit.skills.map((one) => (one.id === skillId ? { ...one, params: { ...one.params, [key]: value } } : one)) });
const near = (actual, expected, tolerance, told) => assert.ok(Math.abs(actual - expected) <= tolerance * Math.abs(expected), `${told}: ${actual} vs ${expected}`);

describe('the forms evened out by their mechanics (1271 B)', () => {
  test('the data: the 28 numbers of 18 forms, the same in every fight', () => {
    // Since 1495 A (8.12.2026) every form's skills are evened out once more
    // for the duels on real stats and the Towers together (DECISIONS.md,
    // „Arena na prawdziwych statystykach”): each form's blows, heals and
    // summons ×its own number, so most of these moved with their forms,
    // and a grown skill at least as strong as its root at the root's top
    // level (Grom z nieba, Gniew góry and Gniew ziemi grew for it). With
    // Zręczność's armour pierce (1588 B, 9.12.2026) the Gromowładny's
    // skills grew ×1.3 and the Mściciel Niebios's Słup światła ×2.12 (his
    // Dzień gniewu as it was), and the Tytan's Gniew góry shrank ×0.85 with
    // the Kolos's Trzęsienie ziemi, its root. Without magic striking harder
    // in the duels (0.6.79; the author, 9.12.2026: „Ale magia miała nie
    // uderzać mocniej na Arenie, bo magowie są za silni teraz”) the
    // Nieśmiertelny won 71% of them at level 300, so his Huragan chwały
    // shrank ×0.85 (still stronger than its root, Huragan stali). With the
    // judge looking only at the HP bars (1632 C, 0.6.91) the Archer was made
    // stronger (the author, 1617 C: „Wzmocnij Łucznika i jego formy”), the
    // line of the Strzelec Burzy by its own blows ×1.08: the Władca
    // Piorunów's Kula piorunów and Grom z nieba and the Gromowładny's Serce
    // burzy with them; with the summoners weaker the Pan Dusz won 71% at
    // level 500, so his Ostatnie żniwo shrank ×0.92 (still stronger than
    // its root, Ścięcie dusz). Since 0.6.95 the own blows of the Łucznik's
    // third, fourth and fifth forms are ×1.2 (the author, 10.12.2026:
    // „Dlaczego Łucznika nie wzmacniasz”), the Gromowładny's Serce burzy
    // with them; their summons' are not. Since 0.7.2 Wola gives 2
    // Odporność na magię a point (1640 D), and the forms of the mages and
    // the Kleryk that fell below their bands grew by their own skills
    // without a grown one after them (the Mściciel Niebios's Słup światła
    // ×1.25 among them; DECISIONS.md, "Wola: 2 Odporności na magię").
    // Since 0.7.27 the skills of the forms that strike with blows (the
    // Wojownik's, the Łucznik's and the Cień's from their second forms, the
    // Berserker's aside) are ×1.1, and those of the six magic forms that
    // won the most of the real duels ×0.9 (the author, 12.12.2026: „trzeba
    // jeszcze trochę przesunąć balans na rzecz obrażeń fizycznych”;
    // DECISIONS.md, „Formy fizyczne mocniej, sześć form magicznych słabiej”).
    // Since 0.7.50 the blows and heals of all the Kleryk's skills, his
    // forms' and his class's, are ×1.1, Stos and Słup światła among them
    // (the author, 13.12.2026: „Wzmocnijmy lekko Kleryka na Arenie”;
    // DECISIONS.md, „Kleryk mocniejszy na Arenie”). Since 0.7.90 every
    // skill is designed anew (#414; DECISIONS.md, „Umiejętności od nowa”):
    // by logic first, then by the simulations, on the live characters of the
    // Arena census and on the model players, so these are the redesign's
    // numbers. The Bastion's Niezachwiany throws back a fifth to a third of
    // the blows taken (a reflection takes at most 75% of a blow,
    // balance.combat.reflectCap) and holds about four times its armour
    // instead, Gniew góry ignores part of the armour, the Mistrz Łowów's
    // Harpun comes every 4th move and the Archanioł's Boskie uzdrowienie,
    // healing from the HP of the fight, every 12th. Since 22.12.2026 the
    // statistics work anew and every form is evened out with them on the
    // players' own characters (DECISIONS.md, „Balans wszystkich form”), so
    // these are that balance's numbers. Gniew ziemi and the bleeding of the
    // two hurricanes grew once more on 24.12.2026, so that at an evolution
    // they are stronger than what they grew out of
    // (test/evolution-ladder.test.js), and the Archanioł's heal comes every
    // 5th move and gives less back. In 0.8.71 a Wojownik's skills are 4%
    // stronger of themselves, for a side Intelekt gives them less.
    const numbers = [
      ['thunder-orb', 'power', [0.31, 0.61]],
      ['sky-thunder', 'single', [2.74, 4.05]],
      ['perun-storm', 'stunChance', [0.15, 0.288]],
      ['ball-lightning', 'power', [3.1, 4.85]],
      ['unbending', 'reflect', [0.2016, 0.3528]],
      ['pyre', 'single', [1.36, 2.74]],
      ['pillar-of-light', 'single', [12.8, 19.7]],
      ['mountain-wrath', 'single', [7.64, 11.8]],
      ['mountain-wrath', 'armorIgnore', [0.6, 0.8]],
      ['earth-wrath', 'single', [10.5, 12.38]],
      ['earth-wrath', 'armorIgnore', 1],
      ['glory-hurricane', 'dotPower', [0.4, 0.437]],
      ['gods-hurricane', 'dotPower', [0.437, 0.53]],
      ['last-harvest', 'power', [15.5, 24.2]],
      ['blade-storm', 'power', [1.42, 1.75]],
      ['blade-storm', 'undodgeable', true],
    ];
    for (const [id, key, value] of numbers) assert.deepEqual(skill(id).params[key], value, `${id} ${key}`);
    // Each of the Pradruid's two oaks roots less than the Arcydruid's one. By
    // one number in every fight since 26.12.2026, a little bigger for it
    // (test/druid-summons.test.js; twice as much in the Wieże until then).
    for (const end of [0, 1]) assert.ok(skill('oak-of-ages').params.root[end] < skill('oak-awakening').params.root[end], `end ${end}`);
    for (const id of ['final-verdict', 'last-judgment', 'day-of-wrath', 'fiery-sword']) assert.equal(skill(id).params.loneAny, true, id);
    assert.deepEqual(['harpoon', 'soul-harvest', 'last-harvest', 'divine-healing'].map((id) => skill(id).cooldown), [4, 2, 2, 5]);
    assert.equal(skill('divine-healing').once, undefined);
    assert.equal(content.evolutionsById.thunderer.trait.params.slow, 0.2);
    // Since 23.12.2026 Mądrość strengthens the summons of the whole line one
    // way, by the mana they are called out of, so its traits say no more of it.
    for (const id of ['druid', 'archdruid', 'elder-druid', 'wilds-father']) assert.equal(content.evolutionsById[id].trait.params.wisdomPer, undefined, id);
  });

  test('each changed skill and trait says the new rule, in Polish and in English', () => {
    for (const id of ['final-verdict', 'last-judgment', 'day-of-wrath', 'fiery-sword']) {
      assert.ok(skill(id).effect.endsWith(' Jedynego wroga wyrok trafia przy każdym jego HP.'), id);
      assert.ok(english.skills[id].effect.endsWith(' A lone enemy is struck at any HP.'), id);
    }
    assert.ok(skill('pyre').effect.endsWith('każdy wróg dostaje {power%} obrażeń sakrum, a jedyny wróg {single%}.'));
    assert.ok(english.skills.pyre.effect.endsWith('every enemy takes {power%} sacred damage, and a lone enemy {single%}.'));
    assert.match(skill('earth-wrath').effect, /bez chybień i przez cały pancerz/);
    assert.match(english.skills['earth-wrath'].effect, /without a miss and through all armour/);
    // Gniew góry since #414: part of the armour, more with its level.
    assert.match(skill('mountain-wrath').effect, /bez chybień, a jednemu wrogowi \{single%\}\. Pomija przy tym \{armorIgnore%\} pancerza trafionych\./);
    assert.match(english.skills['mountain-wrath'].effect, /without a miss, and a single enemy \{single%\}, ignoring \{armorIgnore%\} of the armour of those struck\./);
    // Since #414 a heal goes out when it would not be wasted: someone misses
    // at least what it gives back; since #508 its card names that number.
    assert.match(skill('fate-reversal').effect, /^Raz na walkę, gdy komuś z drużyny brakuje co najmniej \{heal%\} HP,/);
    assert.match(english.skills['fate-reversal'].effect, /^Once a fight, when someone in the party is missing at least \{heal%\} HP,/);
    for (const id of ['psalm', 'life-aura']) {
      assert.match(skill(id).effect, /^Gdy komuś z drużyny brakuje co najmniej \{healTotal%\} HP,/, id);
      assert.match(english.skills[id].effect, /^When someone in the party is missing at least \{healTotal%\} HP,/, id);
    }
    // The big heals (#508: Wielka odnowa healed more than was lost) are small
    // and frequent since 23.12.2026 (the author: „wystarczy tak naprawdę
    // zrobić częstsze a mniejsze leczenie”): they go out every few moves, as
    // soon as someone misses as much as they give back.
    for (const id of ['renewal', 'great-renewal', 'miraculous-healing', 'divine-healing', 'breath-of-life']) {
      assert.equal(skill(id).params.below, undefined, id);
      assert.equal(skill(id).once, undefined, id);
      assert.ok(skill(id).cooldown >= 4 && skill(id).cooldown <= 8, id);
      assert.match(skill(id).effect, /^Gdy komuś z drużyny brakuje co najmniej \{heal%\.1\} HP,/, id);
      assert.match(skill(id).effect, /jego maks\. HP/, id);
      assert.match(english.skills[id].effect, /^When someone in the party is missing at least \{heal%\.1\} HP,/, id);
    }
    assert.match(content.evolutionsById.thunderer.trait.text, /traci wtedy 20% szybkości/);
    assert.match(english.evolutions.thunderer.trait.text, /loses 20% speed/);
    for (const id of ['elder-druid', 'wilds-father']) {
      const { text, params } = content.evolutionsById[id].trait;
      const more = Math.round(params.summonHp * 100);
      assert.ok(text.includes(`a przywołańce mają o ${more}% więcej HP i zadają o`), id);
      assert.ok(english.evolutions[id].trait.text.includes(`summons have ${more}% more HP and deal`), id);
      assert.ok(!text.includes('Mądroś'), id);
    }
  });

  test('a verdict strikes a lone foe at any HP with the first move, and among two foes at full HP waits for one below its mark', () => {
    for (const [evolutionId, verdict] of [['grand-inquisitor', 'final-verdict'], ['demon-slayer', 'last-judgment'], ['heaven-avenger', 'day-of-wrath'], ['heaven-sword', 'fiery-sword']]) {
      const unit = form(evolutionId, { only: [verdict] });
      const level = unit.level;
      const firstBlow = (enemies) => fight(`wyrok:${verdict}`, [unit], enemies, 12).events.find((event) => event.actor === 'a0' && [...BLOWS, 'dodge'].includes(event.kind));
      assert.equal(firstBlow([sturdy('boar', level, 'e0')]).skill, verdict, evolutionId);
      assert.notEqual(firstBlow([sturdy('boar', level, 'e0'), sturdy('wolf', level, 'e1')]).skill, verdict, evolutionId);
    }
  });

  test('Stos burns a lone foe with its own number (single) and every foe of a crowd with its power', () => {
    const inquisitor = form('grand-inquisitor', { only: ['pyre'] });
    const { power, single } = inquisitor.skills.find((one) => one.id === 'pyre').params;
    // (2.3 times its power since 26.12.2026, when its burn of a crowd grew;
    // four times until then.)
    assert.ok(single > 2 * power);
    // The first burn of a lone foe, with the skill's `single` and without.
    const burn = (unit) => fight('stos', [unit], [sturdy('boar', unit.level, 'e0')], 20).events.find((event) => event.skill === 'pyre' && BLOWS.includes(event.kind)).damage;
    near(burn(inquisitor) / burn(withParam(inquisitor, 'pyre', 'single', undefined)), single / power, 0.08, 'Stos at a lone foe');
    // Two foes: each burns with the power, as before.
    const crowd = (unit) => fight('stos-dwa', [unit], [sturdy('boar', unit.level, 'e0'), sturdy('wolf', unit.level, 'e1')], 20).events.find((event) => event.skill === 'pyre' && BLOWS.includes(event.kind)).damage;
    assert.equal(crowd(inquisitor), crowd(withParam(inquisitor, 'pyre', 'single', undefined)));
  });

  // Since #414 the Tytan's Gniew góry ignores 60–80% of the armour, more
  // with its level: through all of it the Tytan won 65% of his duels at
  // level 300. The Tarcza Świata's Gniew ziemi, grown from it, still passes
  // all of it.
  test('the Tarcza Świata\'s shockwave passes all armour, the Tytan\'s most of it', () => {
    for (const [evolutionId, wave] of [['titan', 'mountain-wrath'], ['world-shield', 'earth-wrath']]) {
      const unit = form(evolutionId, { only: [wave] });
      const blow = (armor) => fight(`fala:${wave}`, [unit], [sturdy('boar', unit.level, 'e0', { armor })], 12).events.find((event) => event.skill === wave && BLOWS.includes(event.kind)).damage;
      const bare = blow(0);
      assert.ok(bare > 0);
      // A blow that minds armour would lose much of it.
      const minded = (armor) => fight(`fala:${wave}`, [withParam(unit, wave, 'armorIgnore', undefined)], [sturdy('boar', unit.level, 'e0', { armor })], 12).events.find((event) => event.skill === wave && BLOWS.includes(event.kind)).damage;
      assert.ok(minded(5000) < 0.8 * minded(0), evolutionId);
      const share = unit.skills.find((one) => one.id === wave).params.armorIgnore;
      if (wave === 'earth-wrath') {
        assert.equal(share, 1);
        assert.equal(blow(5000), bare, evolutionId);
      } else {
        assert.ok(share >= 0.6 && share <= 0.8, String(share));
        assert.ok(blow(5000) < bare && blow(5000) > minded(5000), evolutionId);
      }
    }
  });

  // Since #414 (0.7.90) its heal goes from the HP of the fight, at most every
  // 12th move (every 5th since 24.12.2026). Since 26.12.2026 the heals of
  // every fight fade from its 20th move and are not used from the 70th, when
  // they would give nothing, so the boar strikes here in full: a quarter as
  // hard it lets the Archanioł heal once before that.
  test('the Archanioł\'s Boskie uzdrowienie comes again whenever HP falls below its mark, at most every 5th move, not once a fight', () => {
    const archangel = form('archangel', { only: ['divine-healing'] });
    const { events } = fight('uzdrowienie', [archangel], [sturdy('boar', archangel.level + 30, 'e0', { soft: false, hp: 1e7, maxHp: 1e7 })], 120);
    const own = events.filter((event) => event.actor === 'a0' && !event.counter && [...BLOWS, 'dodge', 'skill'].includes(event.kind));
    const moves = [...new Set(own.map((event) => event.t))];
    const healings = own.filter((event) => event.skill === 'divine-healing').map((event) => moves.indexOf(event.t));
    assert.ok(healings.length >= 3, `${healings.length} healings`);
    const { cooldown } = skill('divine-healing');
    assert.equal(cooldown, 5);
    assert.ok(healings.every((move, index) => index === 0 || move - healings[index - 1] >= cooldown), `healings at the moves ${healings}`);
  });

  test('the Pradruid\'s and the Ojciec Puszczy\'s summons stand by the summoner\'s mana and strike by its blows, and Mądrość on its own adds nothing on top', () => {
    // Twin fights against a sturdy boar: the first summon's HP and its first
    // blow. Mądrość gives the mana and the damage scale (combatant.js); until
    // 23.12.2026 it gave these two forms' summons HP a second time as well.
    const first = (unit) => {
      const result = fight('madrosc', [unit], [sturdy('boar', unit.level, 'e0')], 30);
      const up = result.events.find((event) => event.kind === 'summon' && event.state === 'up');
      const blow = result.events.find((event) => event.actor === 'a0' && BLOWS.includes(event.kind) && content.skillsById[event.skill]?.kind === 'summon');
      return { hp: up.summonHp, blow: blow.damage };
    };
    for (const evolutionId of ['elder-druid', 'wilds-father']) {
      const unit = form(evolutionId);
      const plain = first(unit);
      const deeper = first({ ...unit, maxMana: unit.maxMana * 1.2, mana: unit.maxMana * 1.2 });
      assert.ok(deeper.hp > plain.hp, evolutionId);
      assert.equal(deeper.blow, plain.blow, evolutionId);
      const harder = first({ ...unit, damageScale: unit.damageScale * 1.2 });
      assert.equal(harder.hp, plain.hp, evolutionId);
      assert.ok(harder.blow > plain.blow, evolutionId);
    }
  });
});
