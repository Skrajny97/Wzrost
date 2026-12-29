// Prawia (levels 426–500, 1234 B): three lands of five places each, Wyraj,
// Niebo Białoboga and Wierzchołek Świata, with their traits on both sides:
// Złote jabłka (the rest between fights gives back 10% more of the missing
// mana), Szczęście Białoboga (critical blows 5% more often) and Grzmot (any
// blow that lands may stun its target, kept off by Will); their 51 creatures
// (1477–1479), their materials, Wanted, champions in the Wieże, the three
// World Bosses of their bands and the explorer's achievement. A land may
// also be written before its creatures (`soon` in data/regions.json): the
// game does not see it then, and the validator checks it on its own.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { buildContent, cardHomes, cardLands, createRng, monsterCombatant, playerCombatant, restedMana, simulateFight, towerFloor, worldBossBand, worldBossBands } from '../src/engine/index.js';
import { loadData, validateData } from '../tools/validate-data.mjs';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

const LANDED = new Set(['hit', 'crit']);
const LANDS = [
  ['vyraj', 'Wyraj', 426, 450, { manaRestBonus: 0.1 }, 'devana', 'goldmane'],
  ['belobog-heaven', 'Niebo Białoboga', 451, 475, { critBonus: 0.05 }, 'rainbow', 'svetovit'],
  ['world-summit', 'Wierzchołek Świata', 476, 500, { stunChance: 0.05, stunLabel: 'ogłuszony' }, 'svyatogor', 'triglav'],
];
// Each place with its creatures at the front, in the middle and at the back.
const PLACES = {
  'vyraj-gates': ['Wrota Wyraju', 426, ['polkan', 'scales-of-truth', 'vyraj-herald']],
  'golden-orchards': ['Złote Sady', 431, ['tsar-maiden', 'water-of-life', 'soulwing']],
  'milk-river': ['Mleczna Rzeka', 436, ['ferryman', 'golden-fish', 'milky-way']],
  'flower-hills': ['Kwietne Wzgórza', 441, ['lel-and-polel', 'lada', 'blossom-dragon']],
  'sun-grove': ['Słoneczny Gaj', 446, ['dazhbog', 'sun-dogs', 'eye-of-day']],
  'bright-clouds': ['Jasne Obłoki', 451, ['jarovit', 'stribog', 'sunbeam']],
  'rainbow-stairs': ['Tęczowe Schody', 456, ['prism', 'stained-glass', 'mirage']],
  'eternal-dawn': ['Wieczny Świt', 461, ['sun-chariot', 'jutrobog', 'aurora']],
  'star-hearths': ['Gwiezdne Paleniska', 466, ['celestial-sphere', 'star-swarm', 'jutrzenka']],
  'white-city': ['Biały Gród', 471, ['bastion', 'radegast', 'looking-glass']],
  'above-the-clouds': ['Ponad Chmurami', 476, ['ilya', 'brocken-spectre', 'stargazer']],
  hailstorm: ['Gradobicie', 481, ['perun-retainer', 'dodola', 'storm-drum']],
  'split-oaks': ['Rozszczepione Dęby', 486, ['storm-giant', 'prove', 'kupala']],
  'svarog-smithy': ['Kuźnia Swaroga', 491, ['bronze-sentinel', 'samosek', 'living-gold']],
  'perun-peak': ['Perunowy Szczyt', 496, ['perun-bannerman', 'rugievit', 'vila']],
};
const BOSSES = [
  ['wb-jarilo', 'vyraj', 426, 450, 'Jaryło', 'Jarilo'],
  ['wb-belobog', 'belobog-heaven', 451, 475, 'Białobóg', 'Belobog'],
  ['wb-perun', 'world-summit', 476, 500, 'Perun', 'Perun'],
];
const OWN = new Set([...Object.values(PLACES).flatMap(([, , roster]) => roster), ...LANDS.flatMap(([, , , , , elite, champion]) => [elite, champion])]);
const region = (id) => content.regionsById[id];
const which = (rule) => [...OWN].filter((id) => rule(content.monstersById[id])).sort();

// A character of a class that does not fall, with no Will to keep effects
// off and no dodge.
function member(classId, id, level = 430) {
  const { character, equipped } = typicalCharacter(classId, level, content);
  return { ...playerCombatant({ character, equipped, name: `${classId} ${id}`, id }, content), maxHp: 1e10, hp: 1e10, willRating: 0, dodgeRating: 0 };
}

// A creature that does not fall, on either side.
function creature(monsterId, level, { id = 'e0', side = 'enemy' } = {}) {
  const unit = monsterCombatant({ monsterId, level, id, side }, content);
  return { ...unit, maxHp: 1e10, hp: 1e10, willRating: 0, dodgeRating: 0 };
}

const fight = (allies, enemies, seed, trait = null) => simulateFight({ allies, enemies, rng: createRng(seed), content, record: true, trait });
const landed = (result, id) => result.events.filter((event) => event.actor === id && LANDED.has(event.kind) && !event.counter);

describe('Prawia', () => {
  test('three lands after the World Tree, each of five places of five levels, with its trait, its elite everywhere and its champion in the last place', () => {
    const after = content.regions.indexOf(region('sky-boughs'));
    assert.deepEqual(content.regions.slice(after + 1).map((one) => one.id), LANDS.map(([id]) => id));
    for (const [id, name, from, to, trait, elite, champion] of LANDS) {
      const land = region(id);
      assert.deepEqual([land.land, land.name, land.minLevel, land.maxLevel, land.safe, land.soon, land.fightBoard], ['Prawia', name, from, to, false, undefined, `board-${id}`]);
      const { name: traitName, description, ...rule } = land.trait;
      assert.ok(traitName && description);
      assert.deepEqual(rule, trait);
      assert.ok(land.areas.every((area) => area.elite === elite), id);
      assert.deepEqual(land.areas.map((area) => area.champion ?? null), [null, null, null, null, champion], id);
      for (const area of land.areas) {
        const [placeName, level, roster] = PLACES[area.id];
        assert.deepEqual([area.name, area.minLevel, area.maxLevel], [placeName, level, level + 4], area.id);
        const living = new Set([...area.encounters, ...area.tough].flatMap((encounter) => encounter.monsters));
        assert.deepEqual([...living].sort(), [...roster].sort(), area.id);
        assert.deepEqual(roster.map((one) => content.monstersById[one].position), ['front', 'middle', 'back'], area.id);
      }
    }
    assert.deepEqual(Object.keys(PLACES), LANDS.flatMap(([id]) => region(id).areas.map((area) => area.id)));
    assert.equal(OWN.size, 51);
    // The game's last place is Perunowy Szczyt, at the 500th level.
    assert.equal(content.areas.at(-1).id, 'perun-peak');
    assert.equal(content.areas.at(-1).maxLevel, 500);
    // No bird among them (the author, 15.11.2026).
    assert.deepEqual(which((monster) => monster.family === 'bird'), []);
  });

  test('every creature, place circle, land card and fight board in the sprites’ lists, the bosses too', async () => {
    const { SPRITES } = await import('../src/client/art.js');
    for (const id of [...OWN, ...BOSSES.map(([id]) => id)]) assert.ok(SPRITES.monsters.ids.includes(id), id);
    for (const id of Object.keys(PLACES)) assert.ok(SPRITES.areas.ids.includes(id), id);
    for (const [id] of LANDS) {
      assert.ok(SPRITES.lands.ids.includes(id), id);
      assert.ok(SPRITES.boards.ids.includes(`board-${id}`), id);
    }
  });

  test('materials of the rarities of the lands before, a mythic one for each elite and a divine one for each champion (since #295 of the universal material; before it none twice)', () => {
    const rarity = (id) => content.materialsByMonster[id].rarity;
    const pattern = [
      ['rare', 'unique', 'common'],
      ['unique', 'common', 'rare'],
      ['rare', 'unique', 'epic'],
      ['common', 'rare', 'unique'],
      ['epic', 'unique', 'epic'],
    ];
    assert.deepEqual(Object.values(PLACES).map(([, , roster]) => roster.map(rarity)), [...pattern, ...pattern, ...pattern]);
    for (const [, , , , , elite, champion] of LANDS) assert.deepEqual([rarity(elite), rarity(champion)], ['mythic', 'divine']);
    // Up to #295 each creature had its own material, none twice; since then
    // one universal material in each rarity.
    assert.deepEqual([...new Set([...OWN].map((id) => content.materialsByMonster[id].id))], [content.materials[0].id]);
  });

  test('the ways of fighting of 1477–1479', () => {
    assert.deepEqual(which((monster) => monster.ambush), ['blossom-dragon', 'samosek']);
    assert.deepEqual(which((monster) => monster.hidden), ['golden-fish', 'mirage']);
    assert.deepEqual(which((monster) => monster.attack.target === 'back'), ['kupala', 'looking-glass', 'soulwing', 'stribog', 'vila']);
    // Every blow at many of Prawia strikes the target and those next to it.
    assert.deepEqual(which((monster) => monster.attack.cleave), ['goldmane', 'perun-retainer', 'prism', 'rugievit', 'stargazer', 'svetovit', 'tsar-maiden']);
    assert.deepEqual(which((monster) => monster.attack.near), which((monster) => monster.attack.cleave));
    assert.deepEqual(which((monster) => monster.attack.trample), ['polkan', 'storm-giant', 'sun-chariot', 'svyatogor']);
    assert.deepEqual(which((monster) => monster.attack.hits === 2), ['bronze-sentinel', 'lel-and-polel', 'rainbow', 'stained-glass']);
    assert.deepEqual(which((monster) => monster.attack.hits === 3), ['star-swarm', 'sun-dogs', 'triglav']);
    const stuns = (label) => which((monster) => monster.attack.stun?.label === label);
    assert.deepEqual(stuns('ogłuszony'), ['bastion', 'ilya', 'vyraj-herald']);
    assert.deepEqual(stuns('oślepiony'), ['eye-of-day', 'looking-glass']);
    assert.deepEqual(which((monster) => monster.attack.silence), ['aurora', 'lada', 'storm-drum']);
    assert.deepEqual(which((monster) => monster.attack.slow), ['celestial-sphere', 'devana', 'dodola', 'ferryman']);
    assert.deepEqual(
      which((monster) => monster.attack.drain).map((id) => [id, content.monstersById[id].attack.drain]),
      [
        ['rainbow', 0.3],
        ['scales-of-truth', 0.5],
      ],
    );
    // Jarowit stands at the front, where everyone strikes it, so it gives
    // back 30% as the World Tree's front ones; Prowe in the middle half.
    assert.deepEqual(
      which((monster) => monster.vengeance).map((id) => [id, content.monstersById[id].vengeance]),
      [
        ['jarovit', 0.3],
        ['prove', 0.5],
      ],
    );
    assert.deepEqual([which((monster) => monster.regen), which((monster) => monster.rises)], [['jutrobog', 'water-of-life'], ['goldmane', 'perun-bannerman']]);
    const effects = (effect) => which((monster) => monster.attack.dot?.effect === effect);
    assert.deepEqual(effects('bleeding'), ['jutrzenka', 'radegast', 'samosek']);
    assert.deepEqual(effects('poisoned'), []);
    assert.deepEqual(effects('burning'), ['dazhbog', 'living-gold', 'sunbeam']);
    assert.deepEqual(effects('chilled'), ['brocken-spectre', 'milky-way']);
  });

  test('Cios w cel i tych obok: the share for those in the target’s row and the rows right before and behind it, so a blow at the front spares the back', () => {
    const party = () => [member('warrior', 'a0'), { ...member('cleric', 'a1'), position: 'middle' }, { ...member('mage', 'a2'), position: 'back' }];
    assert.deepEqual(party().map((unit) => unit.position), ['front', 'middle', 'back']);
    // For each blow of the creature at its target, who else took a share of it.
    const shares = (result) => {
      const blows = new Map();
      for (const event of result.events) {
        if (event.actor !== 'e0' || !['hit', 'crit', 'dodge'].includes(event.kind) || event.counter) continue;
        if (!event.sweep) blows.set(event.t, { target: event.target, others: [] });
        else blows.get(event.t)?.others.push(event.target);
      }
      const by = {};
      for (const { target, others } of blows.values()) (by[target] ??= new Set()).add(others.sort().join(','));
      return Object.fromEntries(Object.entries(by).map(([target, sets]) => [target, [...sets].sort()]));
    };
    const maiden = creature('tsar-maiden', 432);
    assert.equal(maiden.weapon.near, true);
    assert.deepEqual(shares(fight(party(), [maiden], 'obok')), { a0: ['a1'], a1: ['a0,a2'], a2: ['a1'] });
    // Without `near` the share is for all of them, as Cios w cały szyk.
    const whole = { ...maiden, weapon: { ...maiden.weapon, near: undefined } };
    assert.deepEqual(shares(fight(party(), [whole], 'obok')), { a0: ['a1,a2'], a1: ['a0,a2'], a2: ['a0,a1'] });
  });

  test('Złotogrzywy and Chorąży Peruna rise once with half their HP, and the second time they fall for good', () => {
    for (const [monsterId, level] of [['goldmane', 452], ['perun-bannerman', 498]]) {
      const unit = { ...monsterCombatant({ monsterId, level, id: 'e0' }, content) };
      const warrior = (id) => {
        const { character, equipped } = typicalCharacter('warrior', level - 2, content);
        const unit = playerCombatant({ character, equipped, name: id, id }, content);
        return { ...unit, maxHp: 1e10, hp: 1e10, damageScale: unit.damageScale * 100 };
      };
      const result = simulateFight({ allies: [warrior('a0'), warrior('a1'), warrior('a2')], enemies: [unit], rng: createRng(monsterId), content, record: true });
      assert.equal(result.won, true, monsterId);
      assert.equal(result.events.filter((event) => event.kind === 'drain' && event.actor === 'e0' && event.amount === Math.round(unit.maxHp * 0.5)).length, 1, monsterId);
    }
  });

  test('a Wanted variant of one of its own creatures waits in every place', () => {
    const variants = content.settlement.wanted.variants.filter((one) => one.area in PLACES);
    assert.deepEqual(variants.map((one) => one.area), Object.keys(PLACES));
    for (const one of variants) assert.ok(PLACES[one.area][2].includes(one.monster), one.area);
  });

  // The Talia Systemu: every creature of the lands is a card, counted against
  // the fixed median, so the cards before stay as they were.
  test('51 new cards in the Talia Systemu, 360 in all, 17 in each of its lands at the end of the collection', () => {
    assert.equal(cardHomes(content).size, 360);
    const lands = cardLands(content).slice(-3);
    assert.deepEqual(lands.map((land) => [land.regionId, land.cards.length]), LANDS.map(([id]) => [id, 17]));
    assert.deepEqual(lands.flatMap((land) => land.cards).sort(), [...OWN].sort());
  });

  // The champions of every land wait on the champions' floors of the Wieże
  // (every 25th, three of them every 100th), drawn the same for everyone.
  test('in the Wieże Prawia’s champions wait on the champions’ floors: Złotogrzywy first on the 975th, Świętowit on the 175th, Trzygłów on the 400th', () => {
    const firstFloor = (monsterId) => Array.from({ length: 2000 }, (_, index) => index + 1).find((floor) => towerFloor(floor, content).encounter.members.some((member) => member.monsterId === monsterId && member.champion));
    for (const [champion, floor] of [['goldmane', 975], ['svetovit', 175], ['triglav', 400]]) {
      assert.equal(firstFloor(champion), floor, champion);
      const { encounter } = towerFloor(floor, content);
      assert.equal(encounter.champion, true);
    }
  });

  test('three new bands of the World Boss: Jaryło for 426–450, Białobóg for 451–475, Perun for 476–500, as the bosses before', () => {
    const bands = worldBossBands(content).slice(-3);
    assert.deepEqual(bands.map((band) => [band.boss.id, band.minLevel, band.maxLevel]), BOSSES.map(([id, , from, to]) => [id, from, to]));
    assert.equal(worldBossBand(463, 455, content).boss.id, 'wb-belobog');
    const { bosses } = loadData()['world-bosses'];
    for (const [id, land, , , name] of BOSSES) {
      const boss = bosses.find((one) => one.id === id);
      assert.deepEqual([boss.region, boss.name, boss.sound, boss.art], [land, name, id, id]);
      // Until the boss is drawn, one of its land's creatures stands in for it.
      assert.ok(region(land).areas.some((area) => area.encounters.some((encounter) => encounter.monsters.includes(boss.sprite))), id);
    }
    // Jaryło tramples the whole first row and burns, Białobóg blinds and
    // Perun's thunderbolt stuns its target and those next to it.
    const attack = (id) => bosses.find((one) => one.id === id).attack;
    assert.deepEqual([attack('wb-jarilo').trample, attack('wb-jarilo').dot.effect], [true, 'burning']);
    assert.deepEqual([attack('wb-belobog').cleave, attack('wb-belobog').near, attack('wb-belobog').stun.label], [0.5, true, 'oślepiony']);
    assert.deepEqual([attack('wb-perun').cleave, attack('wb-perun').near, attack('wb-perun').element, attack('wb-perun').stun.label], [0.5, true, 'lightning', 'ogłuszony']);
    const levels = content.worldBosses.damage.map(([level]) => level);
    for (const level of [426, 438, 450, 451, 463, 475, 476, 488, 500]) assert.ok(levels.includes(level), String(level));
  });

  test('Odkrywca Prawii: reaching Prawia, as the explorers of the lands before', () => {
    const all = JSON.stringify(JSON.parse(readFileSync(new URL('../data/achievements.json', import.meta.url), 'utf8')));
    assert.ok(all.includes('"id":"prav-explorer"'));
    const explorer = JSON.parse(all.slice(all.indexOf('{"id":"prav-explorer"'), all.indexOf('}', all.indexOf('"art":', all.indexOf('"id":"prav-explorer"'))) + 1));
    assert.deepEqual([explorer.count, explorer.land, explorer.target, explorer.title], ['landReached', 'Prawia', 1, ['Odkrywca Prawii', 'Odkrywczyni Prawii']]);
  });

  test('their English follows the glossary: Prav, Vyraj, Heaven of Belobog, Top of the World; every creature, material and boss named', () => {
    const read = (name) => JSON.parse(readFileSync(new URL(`../data/en/${name}.json`, import.meta.url), 'utf8'));
    const english = read('regions');
    assert.deepEqual(
      LANDS.map(([id]) => [english[id].land, english[id].name, english[id].trait.name]),
      [
        ['Prav', 'Vyraj', 'Golden Apples'],
        ['Prav', 'Heaven of Belobog', "Belobog's Luck"],
        ['Prav', 'Top of the World', 'Thunder'],
      ],
    );
    assert.equal(english['world-summit'].trait.stunLabel, 'stunned');
    for (const [id] of LANDS) for (const place of Object.keys(PLACES).filter((one) => region(id).areas.some((area) => area.id === one))) assert.ok(english[id].areas[place]?.name && english[id].areas[place].description, place);
    const monsters = read('monsters');
    const materials = read('materials').materials;
    for (const id of OWN) {
      assert.ok(monsters[id]?.name && monsters[id].counted.length === 3 && monsters[id].attack.name, id);
      assert.ok(materials[content.materialsByMonster[id].id]?.name, id);
    }
    const bosses = read('world-bosses').bosses;
    assert.deepEqual(BOSSES.map(([id]) => bosses[id].name), BOSSES.map(([, , , , , name]) => name));
  });
});

describe('a land written before its creatures (`soon`)', () => {
  // Wierzchołek Świata as if written before its creatures: no encounters,
  // no elite or champion in it, and none of its creatures, materials, names,
  // trophies, Wanted, cries or World Boss in the data; the Bractwa module's
  // trophy milestones reach only as far as the trophies left (#343).
  const soonData = () => {
    const raw = loadData();
    const summit = raw.regions.find((one) => one.id === 'world-summit');
    const places = new Set(summit.areas.map((area) => area.id));
    const gone = new Set([summit.elite, ...summit.areas.flatMap((area) => [...area.encounters, ...area.tough].flatMap((encounter) => encounter.monsters).concat(area.champion ?? []))]);
    summit.soon = true;
    delete summit.elite;
    for (const area of summit.areas) {
      area.encounters = [];
      delete area.tough;
      delete area.champion;
    }
    raw.monsters = raw.monsters.filter((monster) => !gone.has(monster.id));
    raw.materials.materials = raw.materials.materials.filter((material) => !gone.has(material.monster));
    raw.affixes.names = raw.affixes.names.filter((name) => !gone.has(name.monster));
    raw.trophies.trophies = raw.trophies.trophies.filter((trophy) => !gone.has(trophy.monster));
    const hall = raw.settlement.brotherhoodsModule.trophies;
    hall.milestones = hall.milestones.filter((count) => count <= raw.trophies.trophies.length);
    raw.settlement.wanted.variants = raw.settlement.wanted.variants.filter((variant) => !places.has(variant.area));
    for (const boss of raw['world-bosses'].bosses.filter((one) => one.region === 'world-summit')) delete raw.sounds.voices[boss.sound];
    raw['world-bosses'].bosses = raw['world-bosses'].bosses.filter((boss) => boss.region !== 'world-summit');
    for (const id of gone) delete raw.sounds.voices[id];
    // Nor its strip behind the walkers (0.8.46).
    delete raw.animations.walk.lands['world-summit'];
    return raw;
  };

  test('the game does not see it: no character goes there, and the lands that are ready end before it', () => {
    const raw = soonData();
    assert.deepEqual(validateData(raw), []);
    const game = buildContent(raw);
    assert.equal(game.regionsById['world-summit'], undefined);
    assert.equal(game.areasById['above-the-clouds'], undefined);
    assert.equal(game.regions.at(-1).id, 'belobog-heaven');
    assert.equal(game.areas.at(-1).maxLevel, 475);
  });

  test('the validator: it stands after the ready lands and goes on with their levels; it may lack an elite and encounters, a ready one may not', () => {
    const early = soonData();
    const [summit] = early.regions.splice(early.regions.findIndex((one) => one.id === 'world-summit'), 1);
    early.regions.splice(1, 0, summit);
    assert.ok(validateData(early).includes('regions.json: gotowa kraina stone-glade stoi za krainą w przygotowaniu'), validateData(early).join('\n'));
    const gap = soonData();
    const moved = gap.regions.find((one) => one.id === 'world-summit');
    moved.minLevel = 480;
    moved.areas[0].minLevel = 480;
    assert.ok(validateData(gap).includes('regions.json: kraina w przygotowaniu world-summit powinna zaczynać się od poziomu 476'), validateData(gap).join('\n'));
    const ready = soonData();
    delete ready.regions.find((one) => one.id === 'world-summit').soon;
    const errors = validateData(ready);
    assert.ok(errors.some((error) => error.startsWith('regions.json/19') && error.includes('elite')), errors.join('\n'));
    assert.ok(errors.some((error) => error.startsWith('regions.json/19/areas/0/encounters')), errors.join('\n'));
    const unknown = soonData();
    unknown.regions.find((one) => one.id === 'world-summit').areas[0].encounters.push({ weight: 1, monsters: ['kraken'] });
    assert.deepEqual(validateData(unknown), ['regions.json: above-the-clouds ma nieznanego potwora "kraken"']);
  });
});

describe('the traits of Prawia', () => {
  test('Złote jabłka: the rest between fights gives back 10% more of the missing mana, the HP as before', () => {
    const apples = { name: 'Złote jabłka', description: '', manaRestBonus: 0.1 };
    const share = content.balance.hunt.manaRecoveryAfterFight;
    assert.equal(restedMana(0, 1000, content, apples), Math.round(1000 * (share + 0.1)));
    assert.equal(restedMana(400, 1000, content, apples), 400 + Math.round(600 * (share + 0.1)));
    assert.equal(restedMana(null, 1000, content, apples), null);
    // Never more than all of the missing mana.
    assert.equal(restedMana(0, 1000, content, { ...apples, manaRestBonus: 5 }), 1000);
    const { character, equipped } = typicalCharacter('mage', 440, content);
    const recovery = (trait) => playerCombatant({ character, equipped, name: 'mage', area: { trait } }, content).recovery;
    assert.equal(recovery(apples), recovery({ name: 'x', description: '' }));
  });

  test('Szczęście Białoboga: critical blows more often, a creature’s and a character’s, with no number drawn of its own', () => {
    const allies = [member('warrior', 'a0')];
    const enemies = [creature('hen-leg-hut', 430)];
    const [plain, lucky] = [fight(allies, enemies, 'szczescie'), fight(allies, enemies, 'szczescie', { critBonus: 0.2 })];
    const crits = (result, id) => landed(result, id).filter((event) => event.kind === 'crit').length / landed(result, id).length;
    for (const side of ['a0', 'e0']) {
      assert.ok(landed(plain, side).length >= 20, side);
      assert.ok(crits(lucky, side) - crits(plain, side) > 0.1, `${side}: ${crits(plain, side)} → ${crits(lucky, side)}`);
    }
    // The same blows at the same moments, only more of them critical.
    const moments = (result) => result.events.filter((event) => LANDED.has(event.kind)).map((event) => [event.t, event.actor, event.target]);
    assert.deepEqual(moments(lucky), moments(plain));
  });

  test('Grzmot: a blow that lands may stun its target, a creature’s and a character’s, and the card says so', () => {
    const allies = [member('warrior', 'a0')];
    const enemies = [creature('hen-leg-hut', 430)];
    const thunder = { stunChance: 0.2, stunLabel: 'ogłuszony' };
    assert.equal(fight(allies, enemies, 'grzmot').events.filter((event) => event.kind === 'stun').length, 0);
    const stormy = fight(allies, enemies, 'grzmot', thunder);
    const stuns = stormy.events.filter((event) => event.kind === 'stun');
    for (const side of ['a0', 'e0']) {
      const struck = stuns.filter((event) => event.target === side).length;
      const blows = landed(stormy, side === 'a0' ? 'e0' : 'a0').length;
      assert.ok(struck / blows > 0.1 && struck / blows < 0.3, `${side}: ${struck} of ${blows}`);
    }
    assert.ok(stuns.every((event) => event.label === 'ogłuszony'));
    const names = { a0: allies[0].name, e0: enemies[0].name };
    for (const event of stuns) assert.ok(content.texts.thunderStun.map((text) => text.replaceAll('{target}', names[event.target])).includes(event.text), event.text);
    // A stunned character loses moves: fewer blows in the same time (since
    // the statistics of 22.12.2026 neither side falls before the last move of
    // the longest fight, so the blows alone would tell nothing).
    const pace = (result) => landed(result, 'a0').length / result.events.at(-1).t;
    assert.ok(pace(stormy) < pace(fight(allies, enemies, 'grzmot')), `${pace(stormy)}`);
  });

  test('Grzmot: Will keeps the stun off, as it does a creature’s', () => {
    const stuns = (willRating) =>
      fight([{ ...member('warrior', 'a0'), willRating }], [creature('hen-leg-hut', 430)], 'grzmot-wola', { stunChance: 0.2, stunLabel: 'ogłuszony' }).events.filter(
        (event) => event.kind === 'stun' && event.target === 'a0',
      ).length;
    assert.ok(stuns(1e9) < stuns(0), `${stuns(1e9)} of ${stuns(0)}`);
  });
});
