// The Encyklopedia: what a character holds written down, its tabs, tiers
// and sets, the chests of sets and counts, the universal material's entries
// (#295; up to it the creatures' materials, with trophies, which 1758 A took
// out), and through the API the record kept with every request, the chests
// opened once and an exploration that takes no trophy of them along.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  encyclopediaChest,
  encyclopediaView,
  heldDiscoveries,
  itemSets,
  mergeDiscoveries,
  ownDiscoveries,
  patternWay,
  readyChests,
} from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

describe('the Encyklopedia in the engine', () => {
  test('what a character holds becomes keys: each base with its best rarity, potions, herbs, the rarities of the universal material and parts', () => {
    const held = heldDiscoveries(
      {
        items: [
          { base: 'sword', rarity: 'common' },
          { base: 'sword', rarity: 'epic' },
          { base: 'no-such-base', rarity: 'rare' },
        ],
        potions: { 'lesser-healing': 2, 'no-such-potion': 1, mana: 0 },
        herbs: { comfrey: 5 },
        // A creature's own material from before #295 counts no more.
        materials: { 'material:rare': 3, 'constructor:common': 1, 'material:common': 0, 'wolf-pelt:epic': 2 },
        parts: { scraps: 4 },
      },
      content,
    );
    assert.deepEqual(held, { 'item:sword': 4, 'potion:lesser-healing': 1, 'herb:comfrey': 1, 'material:material:rare': 1, 'part:scraps': 1 });
    assert.equal(mergeDiscoveries(held, { 'item:sword': 2, 'herb:comfrey': 1 }), null);
    assert.deepEqual(mergeDiscoveries({ 'item:sword': 2, 'herb:comfrey': 1 }, held), held);
  });

  // 3048 A.
  test('the Spiżarnia: one tab of the fish, the crops and the dishes, six chests as the herbs’, and only what is the character’s own', () => {
    assert.deepEqual(heldDiscoveries({ pantry: { roach: 2, turnip: 1, 'baked-turnip': 1, comfrey: 3, perch: 0 } }, content), { 'pantry:roach': 1, 'pantry:turnip': 1, 'pantry:baked-turnip': 1 });
    // Pieces from another player count for nothing till the character has its own.
    const { found, foreign } = ownDiscoveries({ pantry: { roach: 2, perch: 5 } }, { 'pantry:roach': 2, 'pantry:perch': 1 }, content);
    assert.deepEqual([found, foreign], [{ 'pantry:perch': 1 }, { 'pantry:roach': 2, 'pantry:perch': 1 }]);
    const discovered = Object.fromEntries(['roach', 'golden-fish', 'turnip', 'zurek'].map((id) => [`pantry:${id}`, 1]));
    const { pantry, tabs } = encyclopediaView({ discovered, claimed: [], met: [] }, content);
    assert.deepEqual(tabs.map((tab) => tab.id), ['bestiary', 'items', 'potions', 'herbs', 'pantry', 'materials', 'parts', 'minerals', 'cards']);
    assert.deepEqual([pantry.found, pantry.all], [4, content.fish.length + content.crops.length + content.dishes.length]);
    assert.deepEqual(
      pantry.groups.map((group) => [group.name, group.entries.length, group.entries.filter((entry) => entry.found).length]),
      [
        ['Ryby', 18, 2],
        ['Plony', 18, 1],
        ['Potrawy', 20, 1],
      ],
    );
    const [fish, crops, dishes] = pantry.groups;
    assert.deepEqual(fish.entries[0], { id: 'roach', found: true, name: 'Płotka', level: 1, description: content.fishById.roach.description, sources: ['Rybołówstwo: od 1. poziomu, w Stawie.'] });
    assert.deepEqual([fish.entries[1].name, fish.entries[1].description, fish.entries[1].sources], ['???', null, ['Rybołówstwo: od 3. poziomu, w Stawie.']]);
    assert.deepEqual(crops.entries[1].sources, ['Rolnictwo: od 3. poziomu, na Polu.']);
    assert.deepEqual(dishes.entries.find((entry) => entry.id === 'zurek').sources, ['Gotowanie: przepis od 28. poziomu.', 'Składniki: 2 × Żyto, 1 × Marchew.', 'Posiłek na wyprawę: +12% XP z wyprawy, +10% szansy na skrzynię wśród znalezisk.']);
    assert.deepEqual(pantry.chests.map((chest) => chest.need), [9, 18, 28, 38, 47, 56]);
    const herbs = encyclopediaView({ discovered: {}, claimed: [], met: [] }, content).herbs.chests;
    assert.deepEqual(pantry.chests.map((chest) => chest.chest), herbs.map((chest) => chest.chest));
  });

  test('items come in thirteen tiers by the class level they are worn from, each with a set for every class and one with the accessories', () => {
    const sets = itemSets(content);
    assert.equal(sets.length, 78);
    assert.deepEqual(
      sets.filter((set) => set.tier === 0).map((set) => [set.name, set.bases.length]),
      [
        ['Wojownik', 5],
        ['Łucznik', 4],
        ['Mag', 4],
        ['Kleryk', 5],
        ['Cień', 4],
        ['Dodatki', 5],
      ],
    );
    assert.deepEqual(sets.find((set) => set.id === 'items:2:warrior').bases.slice(0, 3), ['broadsword', 'war-axe', 'pavise']);
    // Tier V (the author's 582), from class level 75.
    assert.deepEqual(sets.find((set) => set.id === 'items:5:warrior').bases.slice(0, 3), ['karabela', 'halberd', 'hussar-shield']);
    // Tier VI (665), from class level 100.
    assert.deepEqual(sets.find((set) => set.id === 'items:6:warrior').bases.slice(0, 3), ['flamberge', 'double-axe', 'jousting-shield']);
    // Tier VII (814), from class level 125.
    assert.deepEqual(sets.find((set) => set.id === 'items:7:warrior').bases.slice(0, 3), ['coronation-sword', 'nadziak', 'royal-shield']);
    // Tier VIII (949), from class level 150.
    assert.deepEqual(sets.find((set) => set.id === 'items:8:warrior').bases.slice(0, 3), ['self-swinging-sword', 'executioner-axe', 'aegis']);
    // Tier IX (1018), from class level 175.
    assert.deepEqual(sets.find((set) => set.id === 'items:9:warrior').bases.slice(0, 3), ['szczerbiec', 'perun-axe', 'achilles-shield']);
    // Tier X (1086), from class level 200.
    assert.deepEqual(sets.find((set) => set.id === 'items:10:warrior').bases.slice(0, 3), ['grunwald-sword', 'svarozhich-axe', 'lech-shield']);
    // Tiers XI and XII, from class levels 225 and 250 (DECISIONS.md, „Tiery XI
    // i XII przedmiotów”).
    assert.deepEqual(sets.find((set) => set.id === 'items:11:warrior').bases.slice(0, 3), ['rugievit-sword', 'janosik-ciupaga', 'jarovit-shield']);
    assert.deepEqual(sets.find((set) => set.id === 'items:12:warrior').bases.slice(0, 3), ['arkona-sword', 'siemowit-axe', 'belobog-shield']);
    // Tier XIII, from class level 500 (DECISIONS.md, „Tier XIII przedmiotów”).
    assert.deepEqual(sets.find((set) => set.id === 'items:13:warrior').bases.slice(0, 3), ['wolodyjowski-sabre', 'volot-axe', 'vineta-shield']);
    const covered = new Set(sets.flatMap((set) => set.bases));
    assert.equal(covered.size, content.bases.length);
  });

  // The author's 570 A and 665: Tier VI from class level 100, as Tier V came
  // from 75 (DECISIONS.md, "Tier V w grze").
  test('Tier VI: its items from class level 100 with a set for every class and the accessories, and its chest', () => {
    const levels = { level: 130, classLevel: 100, professions: {} };
    const view = encyclopediaView({ discovered: {}, claimed: [], met: [], levels }, content);
    const sixth = view.items.tiers.find((tier) => tier.name === 'Ranga VI');
    assert.deepEqual([sixth.name, sixth.range, sixth.current, sixth.entries.length], ['Ranga VI', 'od 100. poziomu klasy', true, 22]);
    assert.deepEqual(
      sixth.sets.map((set) => [set.name, set.bases]),
      [
        ['Wojownik', ['flamberge', 'double-axe', 'jousting-shield', 'great-helm', 'gothic-armor']],
        ['Łucznik', ['scythian-bow', 'parade-quiver', 'diadem', 'kontusz']],
        ['Mag', ['caduceus', 'astrolabe', 'diadem', 'ferezja']],
        ['Kleryk', ['processional-cross', 'jousting-shield', 'astrolabe', 'halo', 'cassock']],
        ['Cień', ['cinquedea', 'swordbreaker', 'diadem', 'kontusz']],
        ['Dodatki', ['falconry-gloves', 'sabatons', 'cameo', 'eternity-ring', 'lunula']],
      ],
    );
    // A full set opens the sixth chest, more than Tier V's.
    for (const set of sixth.sets) assert.deepEqual(set.chest, content.encyclopedia.chests[5], set.name);
    assert.deepEqual(content.encyclopedia.chests.slice(4, 6), [
      { gold: 2500, timePoints: 50, systemPoints: 32 },
      { gold: 6250, timePoints: 60, systemPoints: 64 },
    ]);
    const warrior = itemSets(content).find((set) => set.id === 'items:6:warrior');
    const found = Object.fromEntries(warrior.bases.map((id) => [`item:${id}`, 1]));
    assert.deepEqual(encyclopediaChest('items:6:warrior', found, [], content).chest, { gold: 6250, timePoints: 60, systemPoints: 64 });
    // Where it comes from: explorations from Stare Wyrobisko (96–100), worn
    // from class level 100, the Warsztat's and the Szlifiernia's patterns
    // from level 100 of their professions.
    assert.deepEqual(sixth.entries.find((entry) => entry.id === 'flamberge').sources, [
      'Wyprawy: wypada od regionu Stare Wyrobisko (poz. 96–100).',
      'Dla klas: Wojownik, Wielki Inkwizytor, Pogromca Demonów, Mściciel Niebios, Miecz Niebios.',
      'Założysz od 100. poziomu klasy.',
      'Warsztat: wzór od 100. poziomu Rzemiosła.',
    ]);
    assert.ok(sixth.entries.find((entry) => entry.id === 'cameo').sources.includes('Szlifiernia: wzór od 100. poziomu Jubilerstwa.'));
  });

  // The author's 814: Tier VII from class level 125, as Tier VI came from
  // 100 (DECISIONS.md, "Tier VII przedmiotów").
  test('Tier VII: its items from class level 125 with a set for every class and the accessories, and its chest', () => {
    const levels = { level: 160, classLevel: 125, professions: {} };
    const view = encyclopediaView({ discovered: {}, claimed: [], met: [], levels }, content);
    const seventh = view.items.tiers.find((tier) => tier.name === 'Ranga VII');
    assert.deepEqual([seventh.name, seventh.range, seventh.current, seventh.entries.length], ['Ranga VII', 'od 125. poziomu klasy', true, 22]);
    assert.deepEqual(
      seventh.sets.map((set) => [set.name, set.bases]),
      [
        ['Wojownik', ['coronation-sword', 'nadziak', 'royal-shield', 'armet', 'maximilian-armor']],
        ['Łucznik', ['persian-bow', 'crown-quiver', 'magnate-cap', 'czamara']],
        ['Mag', ['archmage-staff', 'hourglass', 'magnate-cap', 'szuba']],
        ['Kleryk', ['pacifical', 'royal-shield', 'hourglass', 'prophet-crown', 'pallium']],
        ['Cień', ['baselard', 'rondel', 'magnate-cap', 'czamara']],
        ['Dodatki', ['hetman-gloves', 'safian-boots', 'pectoral', 'ancestors-ring', 'grzywna']],
      ],
    );
    // A full set opens the seventh chest: Tier VI's gold x2.5 and Punkty
    // Systemu x2, Punkty Czasu 10 more (0.4.44).
    for (const set of seventh.sets) assert.deepEqual(set.chest, content.encyclopedia.chests[6], set.name);
    assert.deepEqual(content.encyclopedia.chests.slice(5, 7), [
      { gold: 6250, timePoints: 60, systemPoints: 64 },
      { gold: 15625, timePoints: 70, systemPoints: 100 },
    ]);
    const warrior = itemSets(content).find((set) => set.id === 'items:7:warrior');
    const found = Object.fromEntries(warrior.bases.map((id) => [`item:${id}`, 1]));
    assert.deepEqual(encyclopediaChest('items:7:warrior', found, [], content).chest, { gold: 15625, timePoints: 70, systemPoints: 100 });
    // Where it comes from: explorations from Rokitowe Bezdno (121–125), the
    // last place of Czarne Bagno, worn from class level 125, the Warsztat's
    // and the Szlifiernia's patterns from level 125 of their professions.
    assert.deepEqual(seventh.entries.find((entry) => entry.id === 'coronation-sword').sources, [
      'Wyprawy: wypada od regionu Rokitowe Bezdno (poz. 121–125).',
      'Dla klas: Wojownik, Wielki Inkwizytor, Pogromca Demonów, Mściciel Niebios, Miecz Niebios.',
      'Założysz od 125. poziomu klasy.',
      'Warsztat: wzór od 125. poziomu Rzemiosła.',
    ]);
    assert.ok(seventh.entries.find((entry) => entry.id === 'pectoral').sources.includes('Szlifiernia: wzór od 125. poziomu Jubilerstwa.'));
    // A Cień's sztylet, which the Nekromanta, the Licz, the Król Nawii and the
    // Cesarz Nawii no longer wear (988), and the Mag's kostur, which they do.
    const baselard = seventh.entries.find((entry) => entry.id === 'baselard').sources;
    assert.ok(baselard.includes('Dla klasy: Cień.') && baselard.includes('Nie dla: Nekromanta, Licz, Król Nawii, Cesarz Nawii.'), JSON.stringify(baselard));
    assert.ok(seventh.entries.find((entry) => entry.id === 'archmage-staff').sources.includes('Dla klas: Mag, Nekromanta, Licz, Król Nawii, Cesarz Nawii.'));
  });

  // The author's 949: Tier VIII from class level 150, as Tier VII came from
  // 125 (DECISIONS.md, "Tier VIII przedmiotów").
  test('Tier VIII: its items from class level 150 with a set for every class and the accessories, and its chest', () => {
    const levels = { level: 180, classLevel: 150, professions: {} };
    const view = encyclopediaView({ discovered: {}, claimed: [], met: [], levels }, content);
    const eighth = view.items.tiers.find((tier) => tier.name === 'Ranga VIII');
    assert.deepEqual([eighth.name, eighth.range, eighth.current, eighth.entries.length], ['Ranga VIII', 'od 150. poziomu klasy', true, 22]);
    assert.deepEqual(
      eighth.sets.map((set) => [set.name, set.bases]),
      [
        ['Wojownik', ['self-swinging-sword', 'executioner-axe', 'aegis', 'svetovid-helm', 'zawisza-armor']],
        ['Łucznik', ['devana-bow', 'bottomless-quiver', 'cap-of-invisibility', 'bekesha']],
        ['Mag', ['merlin-staff', 'twardowski-mirror', 'cap-of-invisibility', 'mokosh-robe']],
        ['Kleryk', ['holy-grail', 'aegis', 'twardowski-mirror', 'papal-tiara', 'rationale']],
        ['Cień', ['khanjar', 'nocnitsa-blade', 'cap-of-invisibility', 'bekesha']],
        ['Dodatki', ['svarog-gauntlets', 'seven-league-boots', 'ryngraf', 'solomon-ring', 'alatyr']],
      ],
    );
    // A full set opens the eighth chest: Tier VII's gold x2.5 (rounded up),
    // Punkty Systemu at most 100, Punkty Czasu 10 more (0.4.44).
    for (const set of eighth.sets) assert.deepEqual(set.chest, content.encyclopedia.chests[7], set.name);
    assert.deepEqual(content.encyclopedia.chests.slice(6, 8), [
      { gold: 15625, timePoints: 70, systemPoints: 100 },
      { gold: 39063, timePoints: 80, systemPoints: 100 },
    ]);
    const warrior = itemSets(content).find((set) => set.id === 'items:8:warrior');
    const found = Object.fromEntries(warrior.bases.map((id) => [`item:${id}`, 1]));
    assert.deepEqual(encyclopediaChest('items:8:warrior', found, [], content).chest, { gold: 39063, timePoints: 80, systemPoints: 100 });
    // Where it comes from: explorations from Pogorzelisko (146–150), the last
    // place of Sosnowe Wydmy, worn from class level 150, the Warsztat's and
    // the Szlifiernia's patterns from level 150 of their professions.
    assert.deepEqual(eighth.entries.find((entry) => entry.id === 'self-swinging-sword').sources, [
      'Wyprawy: wypada od regionu Pogorzelisko (poz. 146–150).',
      'Dla klas: Wojownik, Wielki Inkwizytor, Pogromca Demonów, Mściciel Niebios, Miecz Niebios.',
      'Założysz od 150. poziomu klasy.',
      'Warsztat: wzór od 150. poziomu Rzemiosła.',
    ]);
    assert.ok(eighth.entries.find((entry) => entry.id === 'ryngraf').sources.includes('Szlifiernia: wzór od 150. poziomu Jubilerstwa.'));
  });

  // The author's 1018: Tier IX from class level 175, as Tier VIII came from
  // 150, for Łysogóry (201–275).
  test('Tier IX: its items from class level 175 with a set for every class and the accessories, and its chest', () => {
    const levels = { level: 210, classLevel: 175, professions: {} };
    const view = encyclopediaView({ discovered: {}, claimed: [], met: [], levels }, content);
    const ninth = view.items.tiers.find((tier) => tier.name === 'Ranga IX');
    assert.deepEqual([ninth.name, ninth.range, ninth.current, ninth.entries.length], ['Ranga IX', 'od 175. poziomu klasy', true, 22]);
    assert.deepEqual(
      ninth.sets.map((set) => [set.name, set.bases]),
      [
        ['Wojownik', ['szczerbiec', 'perun-axe', 'achilles-shield', 'krakus-helmet', 'chrobry-armor']],
        ['Łucznik', ['dazhbog-bow', 'stribog-quiver', 'borowy-hood', 'piast-sukmana']],
        ['Mag', ['triglav-staff', 'sendivogius-book', 'borowy-hood', 'zhiva-cloak']],
        ['Kleryk', ['maurice-spear', 'achilles-shield', 'sendivogius-book', 'lada-wreath', 'adalbert-stole']],
        ['Cień', ['koschei-dagger', 'wawel-dragon-tooth', 'borowy-hood', 'piast-sukmana']],
        ['Dodatki', ['dratewka-gloves', 'waligora-boots', 'jurata-necklace', 'kinga-ring', 'golden-horn']],
      ],
    );
    // Tier VIII's gold x2.5 (rounded up), Punkty Systemu at most 100 (949);
    // from Tier V, Punkty Czasu 10 more a tier (0.4.44, the author: „zmniejszyć
    // trzeba bonusy do Punktów Czasu z Encyklopedii”, „na pozniejszych lvlach”).
    for (const set of ninth.sets) assert.deepEqual(set.chest, { gold: 97658, timePoints: 90, systemPoints: 100 }, set.name);
    // From Matecznik (171–175), the last place of Głucha Knieja, worn from
    // class level 175, the patterns from level 175 of the professions.
    assert.deepEqual(ninth.entries.find((entry) => entry.id === 'szczerbiec').sources, [
      'Wyprawy: wypada od regionu Matecznik (poz. 171–175).',
      'Dla klas: Wojownik, Wielki Inkwizytor, Pogromca Demonów, Mściciel Niebios, Miecz Niebios.',
      'Założysz od 175. poziomu klasy.',
      'Warsztat: wzór od 175. poziomu Rzemiosła.',
    ]);
    assert.ok(ninth.entries.find((entry) => entry.id === 'jurata-necklace').sources.includes('Szlifiernia: wzór od 175. poziomu Jubilerstwa.'));
  });

  // The author's 1086: Tier X from class level 200, as Tier IX came from
  // 175. Until the lands from level 276 came it only dropped (1086.0 A);
  // with Nawia's lands (276–350) the Warsztat and the Szlifiernia show its
  // patterns from the 200th level of their professions.
  test('Tier X: its items from class level 200 with a set for every class and the accessories, its chest and its patterns', () => {
    const levels = { level: 230, classLevel: 200, professions: {} };
    const view = encyclopediaView({ discovered: {}, claimed: [], met: [], levels }, content);
    const tenth = view.items.tiers.find((tier) => tier.name === 'Ranga X');
    assert.deepEqual([tenth.name, tenth.range, tenth.current, tenth.entries.length], ['Ranga X', 'od 200. poziomu klasy', true, 22]);
    assert.deepEqual(
      tenth.sets.map((set) => [set.name, set.bases]),
      [
        ['Wojownik', ['grunwald-sword', 'svarozhich-axe', 'lech-shield', 'mieszko-helmet', 'jagiello-armor']],
        ['Łucznik', ['jutrzenka-bow', 'zorza-quiver', 'strzygon-hood', 'sobieski-zupan']],
        ['Mag', ['veles-staff', 'copernicus-sphere', 'strzygon-hood', 'wanda-robe']],
        ['Kleryk', ['stanislaus-crosier', 'lech-shield', 'copernicus-sphere', 'jadwiga-crown', 'casimir-cope']],
        ['Cień', ['marzanna-dagger', 'basilisk-fang', 'strzygon-hood', 'sobieski-zupan']],
        ['Dodatki', ['lokietek-gloves', 'walgierz-boots', 'rzepicha-necklace', 'bona-ring', 'golden-duck']],
      ],
    );
    // Tier IX's gold x2.5 (rounded up), Punkty Czasu 10 more, Punkty Systemu
    // at most 100.
    for (const set of tenth.sets) assert.deepEqual(set.chest, { gold: 244145, timePoints: 100, systemPoints: 100 }, set.name);
    // From Zaćmiona Polana (196–200), the last place of Ostępy Nowiu, worn
    // from class level 200, and made in the Warsztat from its 200th level.
    assert.deepEqual(tenth.entries.find((entry) => entry.id === 'grunwald-sword').sources, [
      'Wyprawy: wypada od regionu Zaćmiona Polana (poz. 196–200).',
      'Dla klas: Wojownik, Wielki Inkwizytor, Pogromca Demonów, Mściciel Niebios, Miecz Niebios.',
      'Założysz od 200. poziomu klasy.',
      'Warsztat: wzór od 200. poziomu Rzemiosła.',
    ]);
    assert.ok(tenth.entries.find((entry) => entry.id === 'rzepicha-necklace').sources.includes('Szlifiernia: wzór od 200. poziomu Jubilerstwa.'));
  });

  // Tiers XI and XII (DECISIONS.md, „Tiery XI i XII przedmiotów”): the Tiers up
  // to level 500, one for each of the lands to come, 351–425 and 426–500, as
  // Tier IX for Łysogóry and Tier X for Nawia; from class levels 225 and 250.
  // Until their lands come they only drop, as Tier X did before Nawia's
  // (1086.0 A): no pattern of the Warsztat or the Szlifiernia.
  test('Tiers XI and XII: their items from class levels 225 and 250 with a set for every class and the accessories, their chests and their patterns at the professions\' last level since the World Tree\'s lands (1246 A)', () => {
    const levels = { level: 360, classLevel: 250, professions: {} };
    const view = encyclopediaView({ discovered: {}, claimed: [], met: [], levels }, content);
    const [eleventh, twelfth] = ['Ranga XI', 'Ranga XII'].map((name) => view.items.tiers.find((tier) => tier.name === name));
    assert.deepEqual([eleventh.name, eleventh.range, eleventh.current, eleventh.entries.length], ['Ranga XI', 'od 225. poziomu klasy', false, 22]);
    assert.deepEqual([twelfth.name, twelfth.range, twelfth.current, twelfth.entries.length], ['Ranga XII', 'od 250. poziomu klasy', true, 22]);
    assert.deepEqual(
      eleventh.sets.map((set) => [set.name, set.bases]),
      [
        ['Wojownik', ['rugievit-sword', 'janosik-ciupaga', 'jarovit-shield', 'sleeping-knight-helmet', 'czarniecki-armor']],
        ['Łucznik', ['lel-bow', 'zar-ptak-quiver', 'werewolf-hood', 'kosciuszko-sukmana']],
        ['Mag', ['radegast-staff', 'jagiellonian-globe', 'werewolf-hood', 'rusalka-robe']],
        ['Kleryk', ['lysiec-cross', 'jarovit-shield', 'jagiellonian-globe', 'przemysl-crown', 'hyacinth-cloak']],
        ['Cień', ['zmora-dagger', 'griffin-talon', 'werewolf-hood', 'kosciuszko-sukmana']],
        ['Dodatki', ['wyrwidab-gloves', 'lajkonik-boots', 'syrenka-necklace', 'barbara-ring', 'golden-apple']],
      ],
    );
    assert.deepEqual(
      twelfth.sets.map((set) => [set.name, set.bases]),
      [
        ['Wojownik', ['arkona-sword', 'siemowit-axe', 'belobog-shield', 'wrymouth-helmet', 'bathory-armor']],
        ['Łucznik', ['khors-bow', 'vyraj-quiver', 'volkhv-hood', 'wernyhora-kaftan']],
        ['Mag', ['rod-staff', 'rozhanitsy-spindle', 'volkhv-hood', 'vila-robe']],
        ['Kleryk', ['sigismund-bell', 'belobog-shield', 'rozhanitsy-spindle', 'piast-crown', 'saint-florian-chasuble']],
        ['Cień', ['chernobog-dagger', 'boruta-claw', 'volkhv-hood', 'wernyhora-kaftan']],
        ['Dodatki', ['kmicic-gloves', 'pozvizd-boots', 'dzidzilela-necklace', 'snake-king-ring', 'thunderstone']],
      ],
    );
    // Tier X's gold x2.5 (rounded up), Punkty Czasu 10 more a tier, Punkty
    // Systemu at most 100.
    for (const set of eleventh.sets) assert.deepEqual(set.chest, { gold: 610363, timePoints: 110, systemPoints: 100 }, set.name);
    for (const set of twelfth.sets) assert.deepEqual(set.chest, { gold: 1525908, timePoints: 120, systemPoints: 100 }, set.name);
    const warrior = itemSets(content).find((set) => set.id === 'items:12:warrior');
    const found = Object.fromEntries(warrior.bases.map((id) => [`item:${id}`, 1]));
    assert.deepEqual(encyclopediaChest('items:12:warrior', found, [], content).chest, { gold: 1525908, timePoints: 120, systemPoints: 100 });
    // From Kamienny Tron (221–225), the last place of Gołoborza, and from
    // Zaklęty Dwór (246–250), the last of Jodłowa Puszcza; their patterns at
    // the professions' last level, the 200th (1246 A).
    assert.deepEqual(eleventh.entries.find((entry) => entry.id === 'rugievit-sword').sources, [
      'Wyprawy: wypada od regionu Kamienny Tron (poz. 221–225).',
      'Dla klas: Wojownik, Wielki Inkwizytor, Pogromca Demonów, Mściciel Niebios, Miecz Niebios.',
      'Założysz od 225. poziomu klasy.',
      'Warsztat: wzór od 200. poziomu Rzemiosła.',
    ]);
    assert.deepEqual(twelfth.entries.find((entry) => entry.id === 'thunderstone').sources, [
      'Wyprawy: wypada od regionu Zaklęty Dwór (poz. 246–250).',
      'Dla każdej klasy.',
      'Założysz od 250. poziomu klasy.',
      'Szlifiernia: wzór od 200. poziomu Jubilerstwa.',
    ]);
    assert.ok([...eleventh.entries, ...twelfth.entries].every((entry) => entry.craft && entry.sources.some((line) => /^(Warsztat|Szlifiernia): wzór od 200\. poziomu /.test(line))));
  });

  // Tier XIII (DECISIONS.md, „Tier XIII przedmiotów”): from class level 500
  // (the author, 3.12.2026). Since Prawia's lands (426–500) it drops from
  // their last place, Perunowy Szczyt, and only drops: neither the Warsztat
  // nor the Szlifiernia makes it (#418, the author 17.12.2026: „Tier XIII
  // nie może być wytworzony w Rzemiośle ani Profesji innej”). The potions and
  // herbs keep their tiers by level (the materials have none since #295).
  test('Tier XIII: its items from class level 500 with a set for every class and the accessories and its chest; it drops from Perunowy Szczyt, and neither the Warsztat nor the Szlifiernia makes it (#418)', () => {
    const levels = { level: 500, classLevel: 500, professions: {} };
    const view = encyclopediaView({ discovered: {}, claimed: [], met: [], levels }, content);
    const [twelfth, thirteenth] = view.items.tiers.slice(-2);
    assert.deepEqual([twelfth.name, twelfth.current], ['Ranga XII', false]);
    assert.deepEqual([thirteenth.name, thirteenth.range, thirteenth.current, thirteenth.entries.length], ['Ranga XIII', 'od 500. poziomu klasy', true, 22]);
    const below = encyclopediaView({ discovered: {}, claimed: [], met: [], levels: { level: 499, classLevel: 499, professions: {} } }, content).items.tiers.slice(-2);
    assert.deepEqual(below.map((tier) => tier.current), [true, false]);
    assert.deepEqual(
      thirteenth.sets.map((set) => [set.name, set.bases]),
      [
        ['Wojownik', ['wolodyjowski-sabre', 'volot-axe', 'vineta-shield', 'varna-helmet', 'chodkiewicz-armor']],
        ['Łucznik', ['polel-bow', 'lisowczyk-quiver', 'liczyrzepa-hood', 'sabala-serdak']],
        ['Mag', ['jarilo-staff', 'kadlubek-chronicle', 'liczyrzepa-hood', 'white-lady-robe']],
        ['Kleryk', ['kalisz-chalice', 'vineta-shield', 'kadlubek-chronicle', 'otto-diadem', 'kordecki-habit']],
        ['Cień', ['madej-dagger', 'jungingen-misericorde', 'liczyrzepa-hood', 'sabala-serdak']],
        ['Dodatki', ['podbipieta-gloves', 'ondraszek-boots', 'switezianka-necklace', 'halszka-ring', 'water-of-life']],
      ],
    );
    // Tier XII's gold x2.5, Punkty Czasu 10 more, Punkty Systemu at most 100.
    for (const set of thirteenth.sets) assert.deepEqual(set.chest, { gold: 3814770, timePoints: 130, systemPoints: 100 }, set.name);
    const warrior = itemSets(content).find((set) => set.id === 'items:13:warrior');
    const found = Object.fromEntries(warrior.bases.map((id) => [`item:${id}`, 1]));
    assert.deepEqual(encyclopediaChest('items:13:warrior', found, [], content).chest, { gold: 3814770, timePoints: 130, systemPoints: 100 });
    assert.deepEqual(thirteenth.entries.find((entry) => entry.id === 'wolodyjowski-sabre').sources, [
      'Wyprawy: wypada od regionu Perunowy Szczyt (poz. 496–500).',
      'Dla klas: Wojownik, Wielki Inkwizytor, Pogromca Demonów, Mściciel Niebios, Miecz Niebios.',
      'Założysz od 500. poziomu klasy.',
    ]);
    assert.deepEqual(thirteenth.entries.find((entry) => entry.id === 'water-of-life').sources, [
      'Wyprawy: wypada od regionu Perunowy Szczyt (poz. 496–500).',
      'Dla każdej klasy.',
      'Założysz od 500. poziomu klasy.',
    ]);
    assert.ok(thirteenth.entries.every((entry) => !entry.craft && !entry.sources.some((line) => /^(Warsztat|Szlifiernia)/.test(line))));
    // Tier XII still drops from its place: Zaklęty Dwór (246–250).
    assert.equal(twelfth.entries.find((entry) => entry.id === 'arkona-sword').sources[0], 'Wyprawy: wypada od regionu Zaklęty Dwór (poz. 246–250).');
    for (const tab of [view.potions, view.herbs, view.minerals]) assert.ok(tab.tiers.every((tier) => tier.name !== 'Ranga XIII'));
  });

  test('a full set opens the chest of its tier, a count of discoveries its own chest in turn, each once', () => {
    const warrior = itemSets(content).find((set) => set.id === 'items:1:warrior');
    const discovered = Object.fromEntries(warrior.bases.map((id) => [`item:${id}`, 1]));
    assert.deepEqual(encyclopediaChest('items:1:warrior', discovered, [], content).chest, content.encyclopedia.chests[0]);
    assert.equal(encyclopediaChest('items:1:warrior', {}, [], content).code, 'not_ready');
    assert.equal(encyclopediaChest('items:1:warrior', discovered, ['items:1:warrior'], content).code, 'opened');
    assert.equal(encyclopediaChest('nothing', discovered, [], content).code, 'no_chest');
    const parts = { 'part:scraps': 1, 'part:straps': 1, 'part:fittings': 1 };
    assert.deepEqual(encyclopediaChest('parts:3', parts, [], content).chest, content.encyclopedia.chests[0]);
    assert.equal(encyclopediaChest('parts:5', parts, [], content).code, 'not_ready');
    assert.equal(readyChests({ ...discovered, ...parts }, [], content), 2);
    assert.equal(readyChests({ ...discovered, ...parts }, ['parts:3'], content), 1);
  });

  // Since #295 one universal material in each rarity: seven entries with no
  // tiers, as the parts, and no trophies (1758 A).
  test('the materials: one entry for each rarity of the universal material, where it comes from and from which standing the tanner sells it, and chests at 3, 5 and 7', () => {
    const view = encyclopediaView({ discovered: { 'material:material:rare': 1, 'material:wolf-pelt:epic': 1 }, claimed: [] }, content);
    assert.deepEqual(
      view.materials.entries.map((entry) => [entry.id, entry.found]),
      content.rarities.map((rarity) => [`material:${rarity.id}`, rarity.id === 'rare']),
    );
    assert.deepEqual([view.materials.found, view.materials.all, view.materials.tiers, view.materials.trophies], [1, 7, undefined, undefined]);
    const [common, rare] = view.materials.entries;
    const source = 'Zostawiają go pokonane stwory: im rzadszy stwór i wyższy jego poziom, tym rzadszy materiał.';
    assert.deepEqual([rare.name, rare.rarity, rare.sources], ['Materiał rzadki', 'rare', [source, 'Garbarnia w Osadzie: Wszebor sprzedaje go od stopnia Znajomy w relacji z nim.']]);
    assert.deepEqual([common.name, common.description, common.sources[1]], ['???', null, 'Garbarnia w Osadzie: Wszebor sprzedaje go od stopnia Obcy w relacji z nim.']);
    // A rarity the tanner never sells: where it comes from only.
    assert.deepEqual(view.materials.entries.at(-1).sources, [source]);
    assert.deepEqual(
      view.materials.chests.map((chest) => [chest.id, chest.need, chest.have]),
      [
        ['materials:3', 3, 1],
        ['materials:5', 5, 1],
        ['materials:7', 7, 1],
      ],
    );
    assert.equal(content.encyclopedia.trophy, undefined);
  });

  test('the tier a character is in is marked on each tab: items by class level, potions and herbs by profession level (the materials have no tiers since #295)', () => {
    const levels = { level: 30, classLevel: 10, professions: { alchemy: { level: 60, xp: 0 }, herbalism: { level: 30, xp: 0 } } };
    const view = encyclopediaView({ discovered: {}, claimed: [], met: [], levels }, content);
    const currentOf = (tiers) => tiers.filter((tier) => tier.current).map((tier) => tier.index);
    assert.deepEqual(currentOf(view.items.tiers), [1]);
    assert.deepEqual(currentOf(view.potions.tiers), [2]);
    assert.deepEqual(currentOf(view.herbs.tiers), [1]);
    assert.deepEqual(currentOf(encyclopediaView({ discovered: {}, claimed: [], met: [], levels: { level: 1, classLevel: 1, professions: {} } }, content).potions.tiers), [0]);
    assert.deepEqual(currentOf(encyclopediaView({ discovered: {}, claimed: [], met: [] }, content).items.tiers), []);
    // A profession past the 100th (825) is in its own tier, now that the herbs and potions of the mastery (952) fill
    // Tiers V–VIII, or in the last tier with entries, as the minerals' Tier VII, not unfolding Tier I.
    const masters = { level: 130, classLevel: 130, professions: { alchemy: { level: 150, xp: 0 }, herbalism: { level: 200, xp: 0 }, mining: { level: 200, xp: 0 } } };
    const late = encyclopediaView({ discovered: {}, claimed: [], met: [], levels: masters }, content);
    assert.deepEqual([late.potions, late.herbs, late.minerals].map((tab) => [tab.tiers.at(-1).index, currentOf(tab.tiers)]), [
      [7, [5]],
      [7, [7]],
      [6, [6]],
    ]);
    assert.deepEqual(currentOf(late.items.tiers), [6]);
  });

  test('the tabs show what is got by name, the rest as "???" with where to get it', () => {
    const view = encyclopediaView({ discovered: { 'item:sword': 3, 'material:material:common': 1 }, claimed: [], met: [] }, content);
    assert.deepEqual([view.items.found, view.items.all], [1, content.bases.length]);
    const sword = view.items.tiers[0].entries.find((entry) => entry.id === 'sword');
    assert.equal(sword.name, 'Miecz');
    assert.ok(sword.sources.includes('Najlepszy zdobyty: unikalny.'));
    const broadsword = view.items.tiers[1].entries.find((entry) => entry.id === 'broadsword');
    assert.equal(broadsword.name, '???');
    assert.ok(broadsword.sources[0].startsWith('Wyprawy: wypada od regionu'));
    assert.equal(view.materials.entries[0].name, 'Materiał pospolity');
    const potion = view.potions.tiers[0].entries[0];
    assert.deepEqual([potion.name, potion.description, potion.sources.length], ['???', null, 1]);
  });

  // A player's wish (24.11.2026): from an item's entry straight to its
  // pattern in the Warsztat or the Szlifiernia.
  test('an item made in the Warsztat or the Szlifiernia leads to its pattern: open once the profession and the pattern are, else shut with the level it waits for', () => {
    const way = (id, maker) => patternWay(content.basesById[id], maker, content);
    const levels = (level, professions = {}) => ({ level, classLevel: level, professions });
    // Without the character's levels only the level of the pattern, as before.
    assert.deepEqual(way('sword', {}), { line: 'Warsztat: wzór od 1. poziomu Rzemiosła.', way: null });
    assert.equal(patternWay({ id: 'nothing', slot: 'nowhere' }, {}, content), null);
    // Rzemiosło opens at the 15th level of the character.
    assert.deepEqual(way('sword', { levels: levels(10) }), {
      line: 'Warsztat: wzór od 1. poziomu Rzemiosła.',
      way: { profession: 'crafting', open: false, reason: 'Rzemiosło otworzy się na 15. poziomie postaci.' },
    });
    // The first of a family at once, a later one from the 10th level, one of
    // class level 25 from the 25th; or learned by taking such an item apart.
    const crafter = levels(30, { crafting: { level: 12, xp: 0 } });
    assert.deepEqual(way('sword', { levels: crafter }), { line: 'Warsztat: znasz już ten wzór.', way: { profession: 'crafting', open: true, reason: null } });
    assert.equal(way('broadsword', { levels: crafter }).way.open, true);
    assert.deepEqual(way('saber', { levels: crafter }), {
      line: 'Warsztat: wzór od 25. poziomu Rzemiosła.',
      way: { profession: 'crafting', open: false, reason: 'Wzór odsłoni się na 25. poziomie Rzemiosła.' },
    });
    assert.deepEqual(way('saber', { levels: crafter, patterns: ['saber'] }).way, { profession: 'crafting', open: true, reason: null });
    // Jewellery in the Szlifiernia, from the 25th level of the character;
    // a pattern learned before that is known, the way still shut.
    assert.deepEqual(way('band-ring', { levels: levels(20), patterns: ['band-ring'] }), {
      line: 'Szlifiernia: znasz już ten wzór.',
      way: { profession: 'jewelcrafting', open: false, reason: 'Jubilerstwo otworzy się na 25. poziomie postaci.' },
    });
    assert.deepEqual(way('ring', { levels: levels(30) }).way, { profession: 'jewelcrafting', open: true, reason: null });
    assert.equal(way('signet-ring', { levels: levels(30) }).way.reason, 'Wzór odsłoni się na 10. poziomie Jubilerstwa.');
    // Where this deployment hides the profession, no way.
    assert.deepEqual(way('sword', { levels: crafter, hidden: ['crafting'] }), { line: 'Warsztat: wzór od 1. poziomu Rzemiosła.', way: null });
    // The entry carries the line and the way.
    const view = encyclopediaView({ discovered: {}, claimed: [], met: [], levels: crafter, patterns: [] }, content);
    const sword = view.items.tiers[0].entries.find((entry) => entry.id === 'sword');
    assert.ok(sword.sources.includes('Warsztat: znasz już ten wzór.'));
    assert.deepEqual(sword.craft, { profession: 'crafting', open: true, reason: null });
    assert.equal(encyclopediaView({ discovered: {}, claimed: [], met: [] }, content).items.tiers[0].entries.find((entry) => entry.id === 'sword').craft, undefined);
  });
});

describe('the Encyklopedia through the API', () => {
  const { call, db, signUp } = useServer();
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('kronikarz'));
    await call('POST', '/api/character', { cookie, body: { name: 'Kronikarz', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare('UPDATE characters SET level = 10').run();
  });

  const set = async (sql) => (await db()).prepare(`UPDATE characters SET ${sql}`).run();
  const read = async () => (await call('GET', '/api/encyclopedia', { cookie })).data.encyclopedia;
  const record = async () => JSON.parse((await (await db()).prepare('SELECT discovered FROM characters').first()).discovered);

  test('what the character holds is written down with any request and stays when it is gone', async () => {
    await set(`potions = '{"lesser-healing":2}', herbs = '{"comfrey":3}', materials = '{"material:common":2}', parts = '{"scraps":1}'`);
    await (await db())
      .prepare("INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters")
      .bind(JSON.stringify({ base: 'axe', slot: 'weapon', level: 3, rarity: 'rare', affixes: [], damage: { min: 3, max: 5 } }))
      .run();
    await call('GET', '/api/character', { cookie });
    assert.deepEqual(await record(), { 'item:axe': 2, 'potion:lesser-healing': 1, 'herb:comfrey': 1, 'material:material:common': 1, 'part:scraps': 1 });
    await set(`potions = '{}', herbs = '{}', materials = '{}', parts = '{}'`);
    await (await db()).prepare('DELETE FROM items').run();
    await set('class_level = 10');
    const book = await read();
    assert.equal(book.items.tiers.find((tier) => tier.current).index, 1, 'class level 10 is in Tier II');
    assert.equal(book.potions.found, 1);
    assert.equal(book.items.tiers[0].entries.find((entry) => entry.id === 'axe').name, 'Topór');
    assert.equal(book.materials.found, 1);
  });

  test('a chest opens once, when its list is full, with gold, Punkty Czasu and Punkty Systemu', async () => {
    await set(`gold = 0, time_points = 0, system_points = 0, parts = '{"scraps":1,"straps":1}'`);
    const shut = await call('POST', '/api/encyclopedia/chest', { cookie, body: { id: 'parts:3' } });
    assert.equal(shut.status, 409);
    assert.equal(shut.data.error.code, 'not_ready');
    await set(`parts = '{"scraps":1,"straps":1,"fittings":1}'`);
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.encyclopedia.ready, 1);
    const opened = await call('POST', '/api/encyclopedia/chest', { cookie, body: { id: 'parts:3' } });
    assert.equal(opened.status, 200, JSON.stringify(opened.data));
    assert.deepEqual(opened.data.chest, { gold: 50, timePoints: 5, systemPoints: 2 });
    assert.equal(opened.data.character.gold, 50);
    assert.equal((await (await db()).prepare('SELECT system_points FROM characters').first()).system_points, 2);
    assert.equal(opened.data.character.encyclopedia.ready, 0);
    assert.equal(opened.data.encyclopedia.parts.chests[0].opened, true);
    assert.equal((await call('POST', '/api/encyclopedia/chest', { cookie, body: { id: 'parts:3' } })).data.error.code, 'opened');
    assert.equal((await call('POST', '/api/encyclopedia/chest', { cookie, body: { id: 'nic' } })).status, 404);
  });

  test('an item leads to its pattern by the character\'s level and the patterns it learned by taking items apart', async () => {
    const entry = (book, id) => book.items.tiers.flatMap((tier) => tier.entries).find((each) => each.id === id);
    assert.deepEqual(entry(await read(), 'sword').craft, { profession: 'crafting', open: false, reason: 'Rzemiosło otworzy się na 15. poziomie postaci.' });
    await set(`level = 30, patterns = '["saber"]'`);
    const book = await read();
    assert.deepEqual(entry(book, 'saber').craft, { profession: 'crafting', open: true, reason: null });
    assert.ok(entry(book, 'saber').sources.includes('Warsztat: znasz już ten wzór.'));
    assert.equal(entry(book, 'bearded-axe').craft.reason, 'Wzór odsłoni się na 25. poziomie Rzemiosła.');
  });

  // Up to #295 the three grades of the wolf's pelt were its trophy: +5%
  // against wolves on the way. Since 1758 A none, though the record keeps
  // them.
  test('an exploration takes no trophy of the materials along any more, though the record keeps the old ones', async () => {
    await set(`discovered = '{"material:wolf-pelt:common":1,"material:wolf-pelt:rare":1,"material:wolf-pelt:unique":1,"material:bear-hide:common":1}'`);
    const started = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    assert.equal(started.status, 201, JSON.stringify(started.data));
    const { options } = await (await db()).prepare('SELECT options FROM activities').first();
    assert.equal(JSON.parse(options).trophies, undefined);
    assert.equal((await record())['material:wolf-pelt:rare'], 1);
  });
});
