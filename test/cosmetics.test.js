// The Sklep Systemu (src/server/cosmetics.js, src/engine/cosmetics.js): the
// three frames, the three backgrounds, the Tygrys szablozębny, the two auras,
// the glowing trail and the three pets (chowańce), bought for
// Punkty Systemu once each, never below none, a second quick tap buying
// nothing more; the tiger only with a mount from the Stajnia. What is owned
// is worn and taken off, one of a kind at a time (of the pets up to three go
// along on an exploration, and one or none stands on the portrait), and with
// a frame the name
// may take its colour in the chat, the Ranking, the Znajomi, the Drużyna,
// the Gildia and on the card another player sees. And the Rozszerzenia: a
// bigger bag for one character, a bigger chest for the whole account.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { afterWearing, bagCapacity, cosmeticBlock, cosmeticsOf, looksOld, nameColor, petsBlock, petsOnTrip, spaceBlock, spacePlaces, wearBlock, wornLook } from '../src/engine/index.js';
import { combatantView, playerCombatant } from '../src/engine/combatant.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const item = (id) => content.cosmeticsById[id];

describe('the Sklep Systemu in the engine', () => {
  test('the frames and backgrounds, the tiger, the auras, the trail and the pets, at the prices set', () => {
    assert.deepEqual(
      content.cosmetics.filter((one) => !one.event).map(({ id, kind, name, price }) => [id, kind, name, price]),
      [
        ['frame-gold', 'frame', 'Złota ramka', 300],
        ['frame-system', 'frame', 'Ramka Systemu', 300],
        ['frame-forest', 'frame', 'Leśna ramka', 250],
        // The exclusive frames and backgrounds of #545 (the author, 21.12.2026:
        // „ekskluzywniejsze i droższe (ramki po 500 Punktów Systemu, tła po
        // 300)”; 3013–3016).
        ['frame-dragon', 'frame', 'Smocza ramka', 500],
        ['frame-stars', 'frame', 'Gwiezdna ramka', 500],
        // The Slavic collection (the author, 22.12.2026: „trochę kosmetyków (w tym skórek) w stylu słowiańskim”).
        ['frame-chram', 'frame', 'Słupy chramu', 500],
        ['frame-newyear', 'frame', 'Wybiła północ', 300],
        ['bg-spring', 'background', 'Źródło Systemu', 150],
        ['bg-tower', 'background', 'Wieża', 150],
        ['bg-camp', 'background', 'Obóz nocą', 150],
        ['bg-aurora', 'background', 'Zorza', 300],
        ['bg-throne', 'background', 'Sala tronowa', 300],
        ['bg-grove', 'background', 'Gaj posągów', 300],
        ['sabertooth', 'mountSkin', 'Tygrys szablozębny', 1000],
        // The reindeer (1059 C, 1064): sold only in December (1049 A).
        ['reindeer', 'mountSkin', 'Renifer', 1000],
        // The bison (345, its walk 1894 B and its riders 1895).
        ['bison', 'mountSkin', 'Żubr', 1000],
        ['stag', 'mountSkin', 'Jeleń', 1000],
        ['dragon', 'mountSkin', 'Smok', 1500],
        ['turon', 'mountSkin', 'Turoń', 1200],
        ['bies', 'mountSkin', 'Bies', 1200],
        ['aura-system', 'aura', 'Aura Systemu', 500],
        ['aura-ember', 'aura', 'Aura Żaru', 500],
        // The auras of #431 (the author, 17.12.2026: „opcja dodania nowych
        // aur do Sklepu Systemu”): green, red, purple and white.
        ['aura-forest', 'aura', 'Aura Puszczy', 500],
        ['aura-wrath', 'aura', 'Aura Gniewu', 500],
        ['aura-spell', 'aura', 'Aura Czarów', 500],
        ['aura-radiance', 'aura', 'Aura Jasności', 500],
        ['aura-fern', 'aura', 'Aura Kwiatu Paproci', 500],
        // New Year's, on sale on its two days (newyear.js).
        ['aura-newyear', 'aura', 'Złote Iskry', 500],
        ['trail-light', 'trail', 'Świetliste ślady', 300],
        // The trail of #432 (the author, 17.12.2026: „Ślady, bo są tylko
        // świetliste, a trzeba by dodać inne”).
        ['trail-shadow', 'trail', 'Cieniste ślady', 300],
        // The trails along the ground (#432; the author accepted 2271–2273,
        // 18.12.2026): fire, frost and the forest's moss.
        ['trail-fire', 'trail', 'Ogniste ślady', 300],
        ['trail-frost', 'trail', 'Szronowe ślady', 300],
        ['trail-forest', 'trail', 'Ślady Puszczy', 300],
        ['trail-fern', 'trail', 'Ślady Kwiatu Paproci', 300],
        // The pets (413, 414, "415 A"): each for 600 PS, the
        // will-o'-the-wisp too from 0.4.6 (till then 800; the author, 16.11.2026).
        ['fox', 'pet', 'Chowaniec: Lis', 600],
        ['raven', 'pet', 'Chowaniec: Kruk', 600],
        ['wisp', 'pet', 'Chowaniec: Błędny ognik', 600],
        // The dormouse (1591, 9.12.2026) for 1000 PS from 0.6.81: the new
        // familiars cost more (the author, 9.12.2026: „Nowe chowańce niech
        // będą droższe od tych aktualnych i niech kosztują 1000 Punktów
        // Systemu”).
        ['dormouse', 'pet', 'Chowaniec: Popielica', 1000],
        // The mossling (1592, hopping about the figure after the author's
        // „mógłby skakać na przykład po ekranie”), as dear.
        ['mossling', 'pet', 'Chowaniec: Mchowiec', 1000],
        // The ember wisp to go with the Aura Żaru (the author, 10.12.2026:
        // „Można dodać i takiego chowańca w sumie”), for 800 from 0.7.9 (the
        // author, 11.12.2026: „Ognisty ognik powinien być za 800 Punktów
        // Systemu”).
        ['ember-wisp', 'pet', 'Chowaniec: Ognisty ognik', 800],
        // The cat and the dog (#406; the author, 16.12.2026: „kolejne zadanie w
        // kolejce to będzie stworzenie kolejnych dwóch chowańców - kota i psa”),
        // as dear as the other new familiars.
        ['cat', 'pet', 'Chowaniec: Kot', 1000],
        ['dog', 'pet', 'Chowaniec: Pies', 1000],
        // Three creatures of the old tales (the author: „Chowaniec też jakiś stwór”).
        ['domowik', 'pet', 'Chowaniec: Domowik', 1000],
        ['rusalka', 'pet', 'Chowaniec: Rusałka', 1000],
        ['strzyga', 'pet', 'Chowaniec: Strzyga', 1000],
        // The outfits (skórki, 763 A: about 800 PS), the Cień's first.
        ['night-raven', 'outfit', 'Płaszcz Nocnego Kruka', 800],
        ['forest-lord', 'outfit', 'Strój Leśnego Pana', 800],
        ['perun', 'outfit', 'Pancerz Peruna', 800],
        ['dawn', 'outfit', 'Szaty Świtu', 800],
        ['eclipse', 'outfit', 'Szata Zaćmienia', 800],
        // Five more, one for each class (1593–1627); the fox's id is not
        // "fox", which the familiar has.
        ['paladin', 'outfit', 'Zbroja Paladyna', 800],
        ['dragon-scale', 'outfit', 'Zbroja Smoczej Łuski', 800],
        ['steppe', 'outfit', 'Strój Jeźdźca Stepów', 800],
        ['deep', 'outfit', 'Szata Głębin', 800],
        ['red-fox', 'outfit', 'Płaszcz Rudego Lisa', 800],
        // The old gods, one for each class (the author, 22.12.2026: „Skórki
        // musisz motyw wymyślić i zrobić każdą klasę w tym motywie”).
        ['svarog', 'outfit', 'Zbroja Swaroga', 800],
        ['devana', 'outfit', 'Strój Dziewanny', 800],
        ['veles', 'outfit', 'Szata Welesa', 800],
        ['dazhbog', 'outfit', 'Szaty Dadźboga', 800],
        ['marzanna', 'outfit', 'Płaszcz Marzanny', 800],
        // The epic skins, behind EPIC_SKINS (the author, 24.12.2026:
        // „Najdroższe, z przywiązaniem uwagi do szczegółów, za 1500 Punktów
        // Systemu”).
        ['mountain-spirit', 'outfit', 'Duch Gór', 1500],
        ['wrath-of-heavens', 'outfit', 'Gniew Niebios', 1500],
        ['duskbringer', 'outfit', 'Zmierzchnica', 1500],
        ['plumes-of-vyraj', 'outfit', 'Ptak z Wyraju', 1500],
        ['glassheart', 'outfit', 'Żywy Witraż', 1500],
        ['last-cut', 'outfit', 'Ostatnie Cięcie', 1500],
        // The winter outfits of Szczodre Gody (1044), sold only in December.
        ['winter-warrior', 'outfit', 'Zbroja Szczodrych Godów', 800],
        ['winter-archer', 'outfit', 'Strój Zimowego Strzelca', 800],
        ['winter-mage', 'outfit', 'Futro Mroźnego Maga', 800],
        ['winter-cleric', 'outfit', 'Szaty Gwiazdora', 800],
        ['winter-shadow', 'outfit', 'Płaszcz Zimowej Nocy', 800],
        // New Year's, one for every class (newyear.js).
        ['newyear-night', 'outfit', 'Strój Nocy Sylwestrowej', 800],
        // The looks of the whole camp (#292), the second the boards of before 0.8.96
        // (old-boards.js; the author, 27.12.2026: „ukrytą za paywallem w postaci 500
        // Punktów Systemu i nazwiemy ten Obóz "Stary Obóz"”).
        ['camp-style-future', 'campStyle', 'Obóz przyszłości', 2000],
        ['camp-style-old', 'campStyle', 'Stary Obóz', 500],
        // With both of those, for free (the author, 28.12.2026: „mając te dwa style
        // pojawiałby się w Sklepie ostatni styl - Stary obóz przyszłości”).
        ['camp-style-old-future', 'campStyle', 'Stary obóz przyszłości', undefined],
      ],
    );
    // The Slavic collection came all on one day, and its goods tell which: a
    // thing new in the shop is not one that nobody buys.
    const collection = ['frame-chram', 'bg-grove', 'aura-fern', 'trail-fern', 'domowik', 'rusalka', 'strzyga', 'svarog', 'devana', 'veles', 'dazhbog', 'marzanna'];
    const days = new Set(collection.map((id) => content.cosmetics.find((one) => one.id === id).since));
    assert.equal(days.size, 1);
    assert.match([...days][0], /^\d{4}-\d{2}-\d{2}$/);
    // A name in its frame's colour: gold brighter than the names' own gold.
    assert.deepEqual(
      content.cosmetics.filter((one) => one.kind === 'frame' && !one.event).map((one) => one.nameColor),
      ['#ffd76a', '#8fe3ef', '#7fd36b', '#ff9a3c', '#b9c8ff', '#ffb347', '#ffdf8a'],
    );
    // The winter set of Szczodre Gody (1044.2 B): only from the calendar's
    // 24th day (winter.js), and Andrzejki's background, only for fortunes on
    // both evenings (andrzejki.js, 1084 B), with no price, and not for sale.
    // The Wigilia's room and snowman come only in Santa's gift (wigilia.js).
    assert.deepEqual(
      content.cosmetics.filter((one) => one.event).map(({ id, kind, name, price, event }) => [id, kind, name, price, event]),
      [
        ['frame-szron', 'frame', 'Szron', undefined, 'winter'],
        // From the twentieth great chest of the Mapa za Bramą (guild-map.js), as
        // the bear from its thirtieth and the Serce mapy from its fortieth.
        ['frame-gate', 'frame', 'Wrota', undefined, 'guildMap'],
        // The Kram Gildii's frame (1202 A), only for its Znaki Gildii.
        ['frame-guild-banner', 'frame', 'Ramka Sztandaru', undefined, 'guild'],
        // The rewards of the Najazdy, only for the Odłamki Szczeliny (invasions.js).
        ['frame-rift', 'frame', 'Ramka Szczeliny', undefined, 'invasions'],
        // A gift of the Chata's Wystrój (house.js; the author, 28.12.2026).
        ['frame-carved-beam', 'frame', 'Rzeźbiona belka', undefined, 'house'],
        ['bg-szczodre', 'background', 'Szczodre Gody', undefined, 'winter'],
        ['bg-andrzejki', 'background', 'Wieczór andrzejkowy', undefined, 'andrzejki'],
        ['bg-izba', 'background', 'Izba z kominkiem', undefined, 'wigilia'],
        // For a firework on New Year's Eve or New Year's Day (newyear.js).
        ['bg-newyear', 'background', 'Noc fajerwerków', undefined, 'newyear'],
        // From the first and the fifth great chest of the Mapa za Bramą (guild-map.js).
        ['bg-expedition', 'background', 'Za Bramą', undefined, 'guildMap'],
        ['bg-heart', 'background', 'Serce mapy', undefined, 'guildMap'],
        ['bear', 'mountSkin', 'Niedźwiedź Przewodnik', undefined, 'guildMap'],
        ['mount-rift', 'mountSkin', 'Rumak ze Szczeliny', undefined, 'invasions'],
        ['aura-expedition', 'aura', 'Aura Wypraw', undefined, 'guildMap'],
        ['aura-rift', 'aura', 'Aura Szczeliny', undefined, 'invasions'],
        ['aura-sniezyca', 'aura', 'Śnieżyca', undefined, 'winter'],
        // From its tenth and its twenty-fifth (3455; the author, 24.12.2026: „Daj
        // pierwszego chowańca tego”, „A jako drugiego Simargła”).
        ['stone-warden', 'pet', 'Chowaniec: Kamienny Strażnik', undefined, 'guildMap'],
        ['simargl-pup', 'pet', 'Chowaniec: Młody Simargł', undefined, 'guildMap'],
        ['snowman', 'pet', 'Chowaniec: Bałwanek', undefined, 'wigilia'],
        // The months' things of the „Autorski Wgląd” (data/insight.json), one for
        // every class (the author, 26.12.2026: „obydwie super, więc miesiąc po
        // miesiącu mogą dostać każdą z nich”).
        ['narrator-cloak', 'outfit', 'Płaszcz Narratora', undefined, 'insight'],
        ['system-armour', 'outfit', 'Zbroja Systemu', undefined, 'insight'],
      ],
    );
    assert.equal(cosmeticBlock('bg-andrzejki', {}, { systemPoints: 5000, mount: null }, content).code, 'event_only');
    assert.equal(cosmeticBlock('frame-szron', {}, { systemPoints: 5000, mount: null }, content).code, 'event_only');
    assert.equal(cosmeticBlock('snowman', {}, { systemPoints: 5000, mount: null }, content).code, 'event_only');
  });

  test('a season\u2019s cosmetic is sold only in its season, the winter one in December (1049 A)', () => {
    const seasonal = { ...item('frame-gold'), id: 'frame-season', season: 'winter' };
    const withSeason = { ...content, cosmeticsById: { ...content.cosmeticsById, [seasonal.id]: seasonal } };
    const rich = { systemPoints: 5000, mount: null };
    assert.deepEqual(cosmeticBlock('frame-season', {}, rich, withSeason), { code: 'out_of_season', message: 'Ten przedmiot jest w sprzedaży tylko w grudniu.' });
    assert.equal(cosmeticBlock('frame-season', {}, { ...rich, season: null }, withSeason).code, 'out_of_season');
    assert.equal(cosmeticBlock('frame-season', {}, { ...rich, season: 'winter' }, withSeason), null);
    assert.equal(cosmeticBlock('frame-season', { owned: ['frame-season'] }, rich, withSeason).code, 'owned');
    assert.equal(cosmeticBlock('frame-gold', {}, { ...rich, season: 'winter' }, withSeason), null);
    assert.equal(content.cosmeticsById.reindeer.season, 'winter');
    assert.equal(cosmeticBlock('reindeer', {}, { systemPoints: 5000, mount: { stage: 1 } }, content).code, 'out_of_season');
    assert.equal(cosmeticBlock('reindeer', {}, { systemPoints: 5000, mount: { stage: 1 }, season: 'winter' }, content), null);
  });

  test('the stored state holds only what the data has, owned once, worn only when owned and of its kind', () => {
    assert.deepEqual(cosmeticsOf(null, content), { owned: [], frame: null, background: null, mountSkin: null, aura: null, trail: null, pet: null, pets: [], outfit: null, campStyle: null, form: null, nameFromFrame: false });
    assert.deepEqual(cosmeticsOf({}, content), cosmeticsOf(null, content));
    const stored = {
      owned: ['frame-gold', 'frame-gold', 'nope', 'bg-camp', 'constructor'],
      frame: 'frame-gold',
      background: 'bg-tower',
      mountSkin: 'bg-camp',
      nameFromFrame: 'tak',
    };
    assert.deepEqual(cosmeticsOf(stored, content), { owned: ['frame-gold', 'bg-camp'], frame: 'frame-gold', background: null, mountSkin: null, aura: null, trail: null, pet: null, pets: [], outfit: null, campStyle: null, form: null, nameFromFrame: false });
    assert.deepEqual(cosmeticsOf({ owned: 'frame-gold', frame: 'frame-gold' }, content).owned, []);
  });

  // The author, 28.12.2026: „najlepiej niech wymaga to kupna "Starego Obozu" i w ten sposób
  // mając te dwa style pojawiałby się w Sklepie ostatni styl - Stary obóz przyszłości”.
  test('„Stary obóz przyszłości” comes by itself with the two looks of the Obóz it needs, and is never sold', () => {
    const id = 'camp-style-old-future';
    const rich = { systemPoints: 5000, mount: null, classId: 'mage' };
    for (const owned of [[], ['camp-style-old'], ['camp-style-future'], [id]]) {
      assert.ok(!cosmeticsOf({ owned, campStyle: id }, content).owned.includes(id), String(owned));
      assert.equal(cosmeticsOf({ owned, campStyle: id }, content).campStyle, null);
      assert.equal(cosmeticBlock(id, { owned }, rich, content).code, 'comes_with_others');
      assert.equal(wearBlock('campStyle', id, { owned }, content).code, 'not_owned');
    }
    const both = { owned: ['camp-style-old', 'camp-style-future'], campStyle: id };
    assert.deepEqual([cosmeticsOf(both, content).owned, cosmeticsOf(both, content).campStyle], [[...both.owned, id], id]);
    assert.equal(cosmeticBlock(id, both, rich, content).code, 'owned');
    assert.equal(wearBlock('campStyle', id, both, content), null);
    // Kept in the row by a later purchase, it is there once all the same.
    assert.deepEqual(cosmeticsOf({ owned: [...both.owned, id] }, content).owned, [...both.owned, id]);
    assert.deepEqual(['old', 'old-future', 'future', 'older', null].map(looksOld), [true, true, false, false, false]);
  });

  test('a cosmetic is bought once, for its Punkty Systemu, the tiger only with a mount', () => {
    const rich = { systemPoints: 5000, mount: { stage: 1 } };
    for (const id of ['nope', 'constructor', 42, null, undefined]) assert.equal(cosmeticBlock(id, {}, rich, content).code, 'invalid_cosmetic', String(id));
    assert.equal(cosmeticBlock('frame-gold', {}, rich, content), null);
    assert.equal(cosmeticBlock('frame-gold', { owned: ['frame-gold'] }, rich, content).code, 'owned');
    assert.equal(cosmeticBlock('frame-gold', {}, { systemPoints: 299, mount: null }, content).code, 'not_enough_points');
    assert.equal(cosmeticBlock('frame-gold', {}, { systemPoints: 300, mount: null }, content), null);
    assert.deepEqual(cosmeticBlock('sabertooth', {}, { systemPoints: 5000, mount: null }, content), { code: 'no_mount', message: 'Najpierw kup wierzchowca w Stajni.' });
    assert.equal(cosmeticBlock('sabertooth', {}, { systemPoints: 999, mount: { stage: 1 } }, content).code, 'not_enough_points');
    assert.equal(cosmeticBlock('sabertooth', {}, rich, content), null);
  });

  test('only an owned cosmetic is worn, in its own place; null takes it off', () => {
    const stored = { owned: ['frame-gold', 'bg-camp'] };
    assert.equal(wearBlock('frame', 'frame-gold', stored, content), null);
    assert.equal(wearBlock('frame', null, stored, content), null);
    assert.equal(wearBlock('background', 'bg-camp', stored, content), null);
    assert.equal(wearBlock('frame', 'frame-system', stored, content).code, 'not_owned');
    assert.equal(wearBlock('frame', 'bg-camp', stored, content).code, 'invalid_cosmetic');
    assert.equal(wearBlock('frame', 'nope', stored, content).code, 'invalid_cosmetic');
    for (const kind of ['owned', 'nameFromFrame', 'constructor', undefined]) assert.equal(wearBlock(kind, null, stored, content).code, 'invalid_kind');
  });

  test('an aura and a trail are worn in their own places, one of each, only when owned', () => {
    const stored = { owned: ['aura-system', 'aura-ember', 'trail-light'], aura: 'aura-ember', trail: 'trail-light' };
    assert.equal(wearBlock('aura', 'aura-system', stored, content), null);
    assert.equal(wearBlock('trail', 'trail-light', stored, content), null);
    assert.equal(wearBlock('aura', 'trail-light', stored, content).code, 'invalid_cosmetic');
    assert.equal(wearBlock('trail', 'aura-system', stored, content).code, 'invalid_cosmetic');
    assert.equal(wearBlock('aura', 'aura-system', { owned: [] }, content).code, 'not_owned');
    const worn = cosmeticsOf(stored, content);
    assert.equal(worn.aura, 'aura-ember');
    assert.equal(worn.trail, 'trail-light');
    // Worn only when owned and of its kind.
    assert.equal(cosmeticsOf({ owned: ['aura-system'], aura: 'aura-ember', trail: 'aura-system' }, content).aura, null);
    assert.equal(cosmeticsOf({ owned: ['aura-system'], aura: 'aura-ember', trail: 'aura-system' }, content).trail, null);
    // The aura's light and the trail's colour are the data's.
    assert.deepEqual(item('aura-system').aura, { glow: '#8fe3ef', spark: '#d6f6fa', sparks: 'drift' });
    assert.deepEqual(item('aura-ember').aura, { glow: '#ec7828', spark: '#ffc45a', sparks: 'rise' });
    assert.deepEqual(item('trail-light').trail, { color: '#8fe3ef' });
    assert.deepEqual(
      ['aura-forest', 'aura-wrath', 'aura-spell', 'aura-radiance'].map((id) => item(id).aura.sparks),
      ['leaves', 'flare', 'orbit', 'twinkle'],
    );
    assert.deepEqual(item('trail-shadow').trail, { color: '#7a58b0', style: 'smoke' });
  });

  test('a pet is worn in its own place, one at a time, only when owned, and needs no mount', () => {
    const stored = { owned: ['fox', 'raven', 'aura-system'], pet: 'raven' };
    assert.equal(wearBlock('pet', 'fox', stored, content), null);
    assert.equal(wearBlock('pet', null, stored, content), null);
    assert.equal(wearBlock('pet', 'wisp', stored, content).code, 'not_owned');
    assert.equal(wearBlock('pet', 'aura-system', stored, content).code, 'invalid_cosmetic');
    assert.equal(wearBlock('aura', 'fox', stored, content).code, 'invalid_cosmetic');
    assert.equal(cosmeticsOf(stored, content).pet, 'raven');
    // Worn only when owned and a pet.
    assert.equal(cosmeticsOf({ owned: ['fox'], pet: 'wisp' }, content).pet, null);
    assert.equal(cosmeticsOf({ owned: ['aura-system'], pet: 'aura-system' }, content).pet, null);
    // Bought for its points, without a mount from the Stajnia.
    assert.equal(cosmeticBlock('wisp', {}, { systemPoints: 600, mount: null }, content), null);
    assert.equal(cosmeticBlock('wisp', {}, { systemPoints: 599, mount: null }, content).code, 'not_enough_points');
    // Each walks in the Walka scene and sits on the portrait, as the data has them.
    for (const id of ['fox', 'raven', 'wisp']) {
      const { walk, foot, ride, portrait } = item(id).pet;
      assert.deepEqual([walk.size, walk.frames, portrait.size, portrait.frames], [64, 8, 32, 8], id);
      assert.ok(foot.edge && ride.edge, id);
    }
    // The mossling hops about the figure (styles.css, scene-pet-roam): a hop
    // a sheet, nine frames at ten a second, eight hops to the keyframes' loop.
    assert.deepEqual(item('mossling').pet.walk, { file: 'art/pets/mossling-hop.png', size: 64, frames: 9, fps: 10, roam: true, feet: 2, drawn: [14, 48] });
    // The wisp behind the character, the fox and the raven ahead of it.
    assert.deepEqual(['fox', 'raven', 'wisp'].map((id) => [item(id).pet.foot.behind ?? false, item(id).pet.ride.behind ?? false]), [[false, false], [false, false], [true, true]]);
    // Both wisps fly about the whole scene (styles.css, scene-pet-fly-x; the
    // author: „niech lata po ekranie wtedy całym tak samo tego
    // niebieskiego”), from the blue one's place when the animations are off.
    assert.deepEqual(['wisp', 'ember-wisp'].map((id) => item(id).pet.walk.fly), [true, true]);
    assert.deepEqual(['foot', 'ride', 'portrait'].map((place) => item('ember-wisp').pet[place]), ['foot', 'ride', 'portrait'].map((place) => ({ ...item('wisp').pet[place], ...(place === 'portrait' && { file: 'art/pets/ember-wisp-portrait.png' }) })));
  });

  // The author, 22.12.2026: „możliwość włączenia na raz więcej niż jednego
  // chowańca (do 3) na ekranie eksploracji (z jednym wyświetlanym tylko w
  // portrecie na karcie postaci - lub wcale)”.
  test('up to three pets go along in their order, and one or none stands on the portrait', () => {
    const owned = ['fox', 'raven', 'wisp', 'cat', 'aura-system'];
    assert.equal(petsOnTrip(content), 3);
    const worn = cosmeticsOf({ owned, pet: 'cat', pets: ['wisp', 'fox', 'raven'] }, content);
    assert.deepEqual([worn.pet, worn.pets], ['cat', ['wisp', 'fox', 'raven']]);
    // None on the portrait, or none on the way, each by itself.
    assert.deepEqual([cosmeticsOf({ owned, pet: null, pets: ['fox'] }, content)].map(({ pet, pets }) => [pet, pets]), [[null, ['fox']]]);
    assert.deepEqual([cosmeticsOf({ owned, pet: 'fox', pets: [] }, content)].map(({ pet, pets }) => [pet, pets]), [['fox', []]]);
    // A character from before there were three keeps its one pet in both places.
    assert.deepEqual(cosmeticsOf({ owned, pet: 'raven' }, content).pets, ['raven']);
    assert.deepEqual(cosmeticsOf({ owned }, content).pets, []);
    // Only its own pets, each once, never a fourth, whatever is stored.
    assert.deepEqual(cosmeticsOf({ owned, pets: ['dog', 'fox', 'fox', 'aura-system', 7, null, 'raven', 'wisp', 'cat'] }, content).pets, ['fox', 'raven', 'wisp']);
    assert.deepEqual(cosmeticsOf({ owned, pets: 'fox' }, content).pets, []);

    const stored = cosmeticsOf({ owned }, content);
    for (const pets of [[], ['fox'], ['wisp', 'fox', 'raven']]) assert.equal(petsBlock(pets, stored, content), null, pets.join());
    assert.deepEqual(petsBlock(['wisp', 'fox', 'raven', 'cat'], stored, content), { code: 'too_many_pets', message: 'Na wyprawę idą najwyżej 3 chowańce. Najpierw odznacz jednego z nich.' });
    for (const pets of [undefined, null, 'fox', { 0: 'fox' }, ['fox', 'fox']]) assert.equal(petsBlock(pets, stored, content).code, 'invalid_pets', JSON.stringify(pets));
    assert.equal(petsBlock(['fox', 'dog'], stored, content).code, 'not_owned');
    for (const id of ['aura-system', 'nope', 'constructor', null, 7]) assert.equal(petsBlock([id], stored, content).code, 'invalid_cosmetic', String(id));
  });

  test('a page from before there were three wears its one pet in both places', () => {
    const character = { classId: 'warrior' };
    const owned = ['fox', 'raven', 'wisp', 'cat'];
    const after = (stored, id) => {
      const { pet, pets } = cosmeticsOf(afterWearing('pet', id, cosmeticsOf({ owned, ...stored }, content), character), content);
      return [pet, pets];
    };
    // As before for a character with one pet or none.
    assert.deepEqual(after({}, 'fox'), ['fox', ['fox']]);
    assert.deepEqual(after({ pet: 'fox' }, 'raven'), ['raven', ['raven']]);
    assert.deepEqual(after({ pet: 'fox' }, null), [null, []]);
    // Chosen meanwhile on a newer page, the others stay on the way.
    assert.deepEqual(after({ pet: 'fox', pets: ['fox', 'raven', 'wisp'] }, 'cat'), ['cat', ['cat', 'raven', 'wisp']]);
    assert.deepEqual(after({ pet: 'fox', pets: ['raven', 'fox'] }, null), [null, ['raven']]);
    assert.deepEqual(after({ pet: null, pets: ['fox', 'raven', 'wisp'] }, 'cat'), ['cat', ['cat', 'fox', 'raven']]);
  });

  test('an outfit is for the characters of its class, and worn in its own place (763 A)', () => {
    const none = cosmeticsOf(null, content);
    assert.equal(item('night-raven').classId, 'shadow');
    assert.equal(cosmeticBlock('night-raven', none, { systemPoints: 1000, mount: null, classId: 'warrior' }, content).code, 'other_class');
    assert.equal(cosmeticBlock('night-raven', none, { systemPoints: 1000, mount: null, classId: 'shadow' }, content), null);
    assert.equal(cosmeticBlock('night-raven', none, { systemPoints: 799, mount: null, classId: 'shadow' }, content).code, 'not_enough_points');
    // One made for a line of evolution is sold to that line alone (the author, 2.01.2027: „ustaw ją
    // tylko dla linii Barbarzyńcy”), at each of its forms, and stays with who has it.
    const cut = (evolution, classId = 'warrior', stored = none) => cosmeticBlock('last-cut', stored, { systemPoints: 1500, mount: null, classId, evolution }, content)?.code ?? null;
    assert.equal(item('last-cut').line, 'barbarian');
    assert.deepEqual(['barbarian', 'berserker', 'horde-slayer', 'ravager', 'unstoppable'].map((form) => cut(form)), [null, null, null, null, null]);
    assert.deepEqual([undefined, null, 'gladiator', 'arena-champion', 'guardian', 'world-shield'].map((form) => cut(form)), Array(6).fill('other_line'));
    assert.equal(cut('elementalist', 'mage'), 'other_class');
    // „niech zachowują te skorke ale moga kupic i zakladac tylko bedac w linii Barbarzyńcy”: after a
    // change of the line it stays owned, does not show, and comes back with the line.
    const has = { owned: ['last-cut'], outfit: 'last-cut' };
    const of = (evolution) => ({ classId: 'warrior', evolution });
    assert.deepEqual(['barbarian', 'guardian', null].map((form) => wearBlock('outfit', 'last-cut', has, content, of(form))?.code ?? null), [null, 'other_line', 'other_line']);
    assert.deepEqual(['berserker', 'guardian', 'barbarian'].map((form) => wornLook(has, of(form), content).outfit), ['last-cut', null, 'last-cut']);
    assert.deepEqual(wornLook({ ...has, form: 'warrior' }, of('guardian'), content), { outfit: null, form: 'warrior' });
    assert.ok(cosmeticsOf(has, content).owned.includes('last-cut'));
    assert.equal(wearBlock('outfit', 'night-raven', none, content).code, 'not_owned');
    assert.equal(wearBlock('outfit', 'night-raven', { owned: ['night-raven'] }, content), null);
    assert.equal(wearBlock('pet', 'night-raven', { owned: ['night-raven'] }, content).code, 'invalid_cosmetic');
    assert.equal(cosmeticsOf({ owned: ['night-raven'], outfit: 'night-raven' }, content).outfit, 'night-raven');
    assert.equal(cosmeticsOf({ owned: [], outfit: 'night-raven' }, content).outfit, null);
    // The fights' busts wear it too, and without one nothing changes.
    const raven = playerCombatant({ character: { ...newCharacter('shadow'), outfit: 'night-raven' }, equipped: [], name: 'Kruk' }, content);
    assert.equal(raven.outfit, 'night-raven');
    assert.equal(combatantView(raven, 1, content).outfit, 'night-raven');
    const plain = playerCombatant({ character: newCharacter('shadow'), equipped: [], name: 'Kruk' }, content);
    assert.equal('outfit' in plain || 'outfit' in combatantView(plain, 1, content), false);
  });

  test("the name takes the frame's colour only with a frame worn and the switch on", () => {
    const owned = ['frame-gold', 'frame-forest'];
    assert.equal(nameColor({ owned, frame: 'frame-gold' }, content), null);
    assert.equal(nameColor({ owned, frame: 'frame-gold', nameFromFrame: true }, content), '#ffd76a');
    assert.equal(nameColor({ owned, frame: 'frame-forest', nameFromFrame: true }, content), '#7fd36b');
    assert.equal(nameColor({ owned, nameFromFrame: true }, content), null);
    assert.equal(nameColor({ owned: [], frame: 'frame-gold', nameFromFrame: true }, content), null);
  });

  test("the name takes the colour of any frame the character has chosen for it, worn or not (1.01.2027)", () => {
    const owned = ['frame-gold', 'frame-forest', 'bg-camp'];
    assert.equal(nameColor({ owned, nameFrame: 'frame-forest' }, content), '#7fd36b');
    // The one chosen goes before the one worn.
    assert.equal(nameColor({ owned, frame: 'frame-gold', nameFromFrame: true, nameFrame: 'frame-forest' }, content), '#7fd36b');
    // Never of a frame it does not have, nor of a good of another kind.
    assert.equal(nameColor({ owned, nameFrame: 'frame-dragon' }, content), null);
    assert.equal(nameColor({ owned, frame: 'frame-gold', nameFromFrame: true, nameFrame: 'bg-camp' }, content), '#ffd76a');
    assert.equal('nameFrame' in cosmeticsOf({ owned, nameFrame: 'bg-camp' }, content), false);
    // Every frame there is gives a colour, as its card in the shop shows it before it is bought.
    for (const frame of Object.values(content.cosmeticsById).filter((item) => item.kind === 'frame')) assert.match(frame.nameColor, /^#[0-9a-f]{6}$/, frame.id);
  });
});

describe('the Sklep Systemu through the API', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on' });
  const cookies = {};

  async function player(login, name, { level = 30 } = {}) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = ?, class_level = ? WHERE name = ?').bind(level, level, name).run();
  }
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const points = async (name, value) => (await db()).prepare('UPDATE characters SET system_points = ? WHERE name = ?').bind(value, name).run();
  const stored = async (name) => (await (await db()).prepare('SELECT system_points, cosmetics FROM characters WHERE name = ?').bind(name).first());
  const buy = (login, id) => as(login, 'POST', '/api/cosmetics/buy', { id });
  const wear = (login, kind, id) => as(login, 'POST', '/api/cosmetics/wear', { kind, id });

  beforeEach(async () => {
    await player('kupiec', 'Kupiec');
  });

  test('a new character owns nothing and wears nothing', async () => {
    const { character } = (await as('kupiec', 'GET', '/api/character')).data;
    assert.deepEqual(character.cosmetics, { owned: [], frame: null, background: null, mountSkin: null, aura: null, trail: null, pet: null, pets: [], outfit: null, campStyle: null, form: null, nameFromFrame: false });
    assert.equal(character.nameColor, null);
    // The page has the cosmetics and the words of the shop.
    const { cosmetics } = (await call('GET', '/api/content')).data;
    // An event's own goods (`switch`) are among them only where it is on:
    // New Year's by its days, the Mapa za Bramą's nowhere without its flag.
    const events = cosmetics.items.filter((one) => one.switch).length;
    assert.ok([0, content.cosmetics.filter((one) => one.switch === 'newyear').length].includes(events));
    assert.equal(cosmetics.items.length - events, content.cosmetics.filter((one) => !one.switch).length);
    assert.deepEqual(cosmetics.items[0].window, [25, 26, 154, 211]);
    // The level the Skrzynia Konta opens at is filled in the rules.
    assert.match(cosmetics.texts.rules.find(({ name }) => name === 'Większa Skrzynia Konta').text, /od \d+\. poziomu postaci/);
  });

  test('a cosmetic costs its Punkty Systemu, once, and never more than the character has', async () => {
    await points('Kupiec', 299);
    const short = await buy('kupiec', 'frame-gold');
    assert.equal(short.status, 409);
    assert.equal(short.data.error.code, 'not_enough_points');
    assert.equal((await stored('Kupiec')).system_points, 299);
    assert.equal((await buy('kupiec', 'nope')).status, 400);
    assert.equal((await buy('kupiec', 'constructor')).status, 400);

    await points('Kupiec', 450);
    const bought = await buy('kupiec', 'frame-gold');
    assert.equal(bought.status, 200, JSON.stringify(bought.data));
    assert.deepEqual(bought.data.bought, { id: 'frame-gold', name: 'Złota ramka', price: 300 });
    assert.equal(bought.data.character.systemPoints, 150);
    assert.deepEqual(bought.data.character.cosmetics.owned, ['frame-gold']);
    // Bought, not worn.
    assert.equal(bought.data.character.cosmetics.frame, null);
    // Twice: no.
    const again = await buy('kupiec', 'frame-gold');
    assert.equal(again.data.error.code, 'owned');
    assert.equal((await stored('Kupiec')).system_points, 150);
    // A background for the rest.
    assert.equal((await buy('kupiec', 'bg-camp')).data.character.systemPoints, 0);
    assert.deepEqual(JSON.parse((await stored('Kupiec')).cosmetics).owned, ['frame-gold', 'bg-camp']);
  });

  test('two quick taps buy once, and two purchases at once never go below none', async () => {
    await points('Kupiec', 300);
    const taps = await Promise.all([buy('kupiec', 'frame-system'), buy('kupiec', 'frame-system')]);
    assert.deepEqual(taps.map((tap) => tap.status).sort(), [200, 409]);
    let row = await stored('Kupiec');
    assert.equal(row.system_points, 0);
    assert.deepEqual(JSON.parse(row.cosmetics).owned, ['frame-system']);

    // Enough for one of two different things: one goes through.
    await points('Kupiec', 300);
    const both = await Promise.all([buy('kupiec', 'frame-gold'), buy('kupiec', 'frame-forest')]);
    assert.equal(both.filter((answer) => answer.status === 200).length, 1);
    row = await stored('Kupiec');
    assert.ok(row.system_points >= 0);
    assert.equal(JSON.parse(row.cosmetics).owned.length, 2);
    assert.equal(row.system_points, 300 - item(JSON.parse(row.cosmetics).owned[1]).price);
  });

  test('the Tygrys szablozębny needs a mount from the Stajnia', async () => {
    await points('Kupiec', 1500);
    const none = await buy('kupiec', 'sabertooth');
    assert.equal(none.status, 409);
    assert.deepEqual(none.data.error, { code: 'no_mount', message: 'Najpierw kup wierzchowca w Stajni.' });
    assert.equal((await stored('Kupiec')).system_points, 1500);
    await (await db()).prepare(`UPDATE characters SET settlement = '{"mount":1}' WHERE name = 'Kupiec'`).run();
    const bought = await buy('kupiec', 'sabertooth');
    assert.equal(bought.status, 200, JSON.stringify(bought.data));
    assert.equal(bought.data.character.systemPoints, 500);
    const worn = await wear('kupiec', 'mountSkin', 'sabertooth');
    assert.equal(worn.data.character.cosmetics.mountSkin, 'sabertooth');
    // The look only: the Stajnia's mount stays the one that shortens trips.
    assert.equal(worn.data.character.mount.id, 'pony');
  });

  test('what is owned is worn and taken off, one of a kind at a time', async () => {
    await points('Kupiec', 1000);
    await buy('kupiec', 'frame-gold');
    await buy('kupiec', 'frame-forest');
    await buy('kupiec', 'bg-tower');
    const notOwned = await wear('kupiec', 'frame', 'frame-system');
    assert.equal(notOwned.status, 403);
    assert.equal(notOwned.data.error.code, 'not_owned');
    assert.equal((await wear('kupiec', 'frame', 'bg-tower')).status, 400);
    assert.equal((await wear('kupiec', 'owned', null)).status, 400);
    assert.equal((await wear('kupiec', 'frame', 'frame-gold')).data.character.cosmetics.frame, 'frame-gold');
    const both = (await wear('kupiec', 'background', 'bg-tower')).data.character.cosmetics;
    assert.deepEqual([both.frame, both.background], ['frame-gold', 'bg-tower']);
    // Another frame takes its place.
    assert.equal((await wear('kupiec', 'frame', 'frame-forest')).data.character.cosmetics.frame, 'frame-forest');
    const off = (await wear('kupiec', 'frame', null)).data.character.cosmetics;
    assert.deepEqual([off.frame, off.background, off.owned], [null, 'bg-tower', ['frame-gold', 'frame-forest', 'bg-tower']]);
    assert.equal((await wear('kupiec', 'background', null)).data.character.cosmetics.background, null);
    // Wearing costs nothing.
    assert.equal((await stored('Kupiec')).system_points, 1000 - 300 - 250 - 150);
  });

  test('a pet is bought and worn, one at a time, and the character and its card carry it', async () => {
    await player('sasiad', 'Sasiad');
    await points('Kupiec', 1400);
    // No mount needed; worn only once owned.
    assert.equal((await wear('kupiec', 'pet', 'fox')).data.error.code, 'not_owned');
    const fox = await buy('kupiec', 'fox');
    assert.equal(fox.status, 200, JSON.stringify(fox.data));
    assert.deepEqual(fox.data.bought, { id: 'fox', name: 'Chowaniec: Lis', price: 600 });
    assert.equal(fox.data.character.systemPoints, 800);
    assert.equal(fox.data.character.cosmetics.pet, null);
    assert.equal((await buy('kupiec', 'wisp')).data.character.systemPoints, 200);
    assert.equal((await buy('kupiec', 'raven')).data.error.code, 'not_enough_points');
    assert.equal((await wear('kupiec', 'pet', 'raven')).data.error.code, 'not_owned');
    assert.equal((await wear('kupiec', 'aura', 'fox')).status, 400);

    assert.equal((await wear('kupiec', 'pet', 'fox')).data.character.cosmetics.pet, 'fox');
    // Another pet takes its place: one at a time.
    const wisp = (await wear('kupiec', 'pet', 'wisp')).data.character.cosmetics;
    assert.deepEqual([wisp.pet, wisp.owned], ['wisp', ['fox', 'wisp']]);
    // The character as the page gets it, and its card for another player.
    assert.equal((await as('kupiec', 'GET', '/api/character')).data.character.cosmetics.pet, 'wisp');
    assert.equal((await as('sasiad', 'GET', '/api/profile/Kupiec')).data.profile.pet, 'wisp');
    assert.equal((await as('kupiec', 'GET', '/api/profile/Sasiad')).data.profile.pet, null);
    // Off, and the card shows none.
    assert.equal((await wear('kupiec', 'pet', null)).data.character.cosmetics.pet, null);
    assert.equal((await as('sasiad', 'GET', '/api/profile/Kupiec')).data.profile.pet, null);
    assert.equal((await stored('Kupiec')).system_points, 200);
  });

  test('up to three pets go along and one or none stands on the portrait, each chosen by itself', async () => {
    await player('sasiad', 'Sasiad');
    await points('Kupiec', 4000);
    for (const id of ['fox', 'wisp', 'raven', 'cat']) assert.equal((await buy('kupiec', id)).status, 200, id);
    const pets = (body) => as('kupiec', 'POST', '/api/cosmetics/pets', body);
    const chosen = ({ data }) => [data.character.cosmetics.pets, data.character.cosmetics.pet];

    // The way alone, the portrait alone, and both at once.
    assert.deepEqual(chosen(await pets({ pets: ['cat', 'wisp', 'fox'] })), [['cat', 'wisp', 'fox'], null]);
    assert.deepEqual(chosen(await pets({ portrait: 'raven' })), [['cat', 'wisp', 'fox'], 'raven']);
    assert.deepEqual(chosen(await pets({ pets: ['fox'], portrait: null })), [['fox'], null]);
    assert.deepEqual(chosen(await pets({ pets: ['fox', 'cat', 'raven'], portrait: 'cat' })), [['fox', 'cat', 'raven'], 'cat']);

    // Refused, and nothing changes: a fourth, one twice, one not its own,
    // no choice at all, or no pet.
    const refused = async (body) => {
      const { status, data } = await pets(body);
      return [status, data.error?.code];
    };
    assert.deepEqual(await refused({ pets: ['fox', 'cat', 'raven', 'wisp'] }), [409, 'too_many_pets']);
    assert.deepEqual(await refused({ pets: ['fox', 'fox'] }), [400, 'invalid_pets']);
    assert.deepEqual(await refused({}), [400, 'invalid_pets']);
    assert.deepEqual(await refused({ pets: null }), [400, 'invalid_pets']);
    assert.deepEqual(await refused({ pets: ['dog'] }), [403, 'not_owned']);
    assert.deepEqual(await refused({ pets: ['fox'], portrait: 'dog' }), [403, 'not_owned']);
    assert.deepEqual(await refused({ portrait: 'frame-gold' }), [400, 'invalid_cosmetic']);
    const { character } = (await as('kupiec', 'GET', '/api/character')).data;
    assert.deepEqual([character.cosmetics.pets, character.cosmetics.pet], [['fox', 'cat', 'raven'], 'cat']);
    // The card another player sees has the portrait's.
    assert.equal((await as('sasiad', 'GET', '/api/profile/Kupiec')).data.profile.pet, 'cat');

    // Another cosmetic leaves both as they are, and a page from before there
    // were three changes the one it knows.
    await buy('kupiec', 'trail-light');
    assert.deepEqual(chosen(await wear('kupiec', 'trail', 'trail-light')), [['fox', 'cat', 'raven'], 'cat']);
    assert.deepEqual(chosen(await wear('kupiec', 'pet', 'wisp')), [['wisp', 'fox', 'raven'], 'wisp']);
    assert.deepEqual(chosen(await wear('kupiec', 'pet', null)), [['fox', 'raven'], null]);
  });

  test('a character from before there were three keeps its pet in both places, with nothing moved', async () => {
    const before = JSON.stringify({ owned: ['fox', 'raven'], pet: 'raven', nameFromFrame: false });
    await (await db()).prepare('UPDATE characters SET cosmetics = ? WHERE name = ?').bind(before, 'Kupiec').run();
    const { character } = (await as('kupiec', 'GET', '/api/character')).data;
    assert.deepEqual([character.cosmetics.pet, character.cosmetics.pets], ['raven', ['raven']]);
    assert.equal((await stored('Kupiec')).cosmetics, before);
    const two = (await as('kupiec', 'POST', '/api/cosmetics/pets', { pets: ['raven', 'fox'] })).data.character.cosmetics;
    assert.deepEqual([two.pet, two.pets], ['raven', ['raven', 'fox']]);
    // Taken off the portrait alone, it still goes along.
    await (await db()).prepare('UPDATE characters SET cosmetics = ? WHERE name = ?').bind(before, 'Kupiec').run();
    const bare = (await as('kupiec', 'POST', '/api/cosmetics/pets', { portrait: null })).data.character.cosmetics;
    assert.deepEqual([bare.pet, bare.pets], [null, ['raven']]);
  });

  test('migration 0201 gives the 200 back to each character that bought the Ognisty ognik for 1000 (0.7.8)', async () => {
    await player('sasiad', 'Sasiad');
    const database = await db();
    await points('Kupiec', 0);
    await points('Sasiad', 50);
    await database.prepare(`UPDATE characters SET cosmetics = '{"owned":["fox","ember-wisp"],"pet":"ember-wisp"}' WHERE name = 'Kupiec'`).run();
    await database.prepare(`UPDATE characters SET cosmetics = '{"owned":["wisp"],"pet":"wisp"}' WHERE name = 'Sasiad'`).run();
    const migration = readFileSync(new URL('../migrations/0201_ember_wisp_price.sql', import.meta.url), 'utf8')
      .replace(/^\s*--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    await database.batch(migration.map((statement) => database.prepare(statement)));
    assert.equal((await stored('Kupiec')).system_points, 200);
    assert.equal((await stored('Sasiad')).system_points, 50);
    // It keeps the familiar, worn.
    assert.equal((await as('kupiec', 'GET', '/api/character')).data.character.cosmetics.pet, 'ember-wisp');
  });

  test('an outfit is bought only by a character of its class, worn, and seen on its card and in the list of characters', async () => {
    await player('sasiad', 'Sasiad');
    await points('Kupiec', 1000);
    const { character } = (await as('kupiec', 'GET', '/api/character')).data;
    if (character.classId !== 'shadow') assert.equal((await buy('kupiec', 'night-raven')).data.error.code, 'other_class');
    await (await db()).prepare("UPDATE characters SET class_id = 'shadow' WHERE name = 'Kupiec'").run();
    const bought = await buy('kupiec', 'night-raven');
    assert.equal(bought.status, 200, JSON.stringify(bought.data));
    assert.equal(bought.data.character.systemPoints, 200);
    assert.equal(bought.data.character.cosmetics.outfit, null);
    assert.equal((await wear('kupiec', 'outfit', 'night-raven')).data.character.cosmetics.outfit, 'night-raven');
    assert.equal((await as('sasiad', 'GET', '/api/profile/Kupiec')).data.profile.outfit, 'night-raven');
    const listed = (await as('kupiec', 'GET', '/api/characters')).data.characters.find((one) => one.name === 'Kupiec');
    assert.equal(listed.outfit, 'night-raven');
    assert.equal((await wear('kupiec', 'outfit', null)).data.character.cosmetics.outfit, null);
    assert.equal((await as('sasiad', 'GET', '/api/profile/Kupiec')).data.profile.outfit, null);
  });

  test("the name takes the frame's colour with the switch on, while a frame is worn", async () => {
    await points('Kupiec', 300);
    await buy('kupiec', 'frame-gold');
    await wear('kupiec', 'frame', 'frame-gold');
    assert.equal((await as('kupiec', 'POST', '/api/cosmetics/name-color', { on: 'tak' })).status, 400);
    const on = await as('kupiec', 'POST', '/api/cosmetics/name-color', { on: true });
    assert.equal(on.status, 200);
    assert.equal(on.data.character.cosmetics.nameFromFrame, true);
    assert.equal(on.data.character.nameColor, '#ffd76a');
    // Without the frame the name has its own colour; the switch stays.
    const bare = (await wear('kupiec', 'frame', null)).data.character;
    assert.deepEqual([bare.nameColor, bare.cosmetics.nameFromFrame], [null, true]);
    assert.equal((await wear('kupiec', 'frame', 'frame-gold')).data.character.nameColor, '#ffd76a');
    const off = (await as('kupiec', 'POST', '/api/cosmetics/name-color', { on: false })).data.character;
    assert.deepEqual([off.nameColor, off.cosmetics.nameFromFrame], [null, false]);
  });

  test("the name takes the colour of a frame the character has without wearing it, and others see it", async () => {
    await player('sasiad', 'Sasiad');
    await points('Kupiec', 1000);
    await buy('kupiec', 'frame-gold');
    await buy('kupiec', 'frame-forest');
    await wear('kupiec', 'frame', null);
    const choose = (from) => as('kupiec', 'POST', '/api/cosmetics/name-color', { from });
    const green = (await choose('frame-forest')).data.character;
    assert.deepEqual([green.nameColor, green.cosmetics.frame, green.cosmetics.nameFrame], ['#7fd36b', null, 'frame-forest']);
    assert.equal((await as('sasiad', 'GET', '/api/profile/Kupiec')).data.profile.nameColor, '#7fd36b');
    // Another frame on the portrait leaves it as chosen.
    assert.equal((await wear('kupiec', 'frame', 'frame-gold')).data.character.nameColor, '#7fd36b');
    assert.equal((await choose('worn')).data.character.nameColor, '#ffd76a');
    const plain = (await choose(null)).data.character;
    assert.deepEqual([plain.nameColor, 'nameFrame' in plain.cosmetics], [null, false]);
    // Only of its own frames.
    assert.deepEqual([(await choose('frame-dragon')).status, (await choose('bg-spring')).status, (await choose('constructor')).status, (await choose(7)).status, (await choose(undefined)).status], [403, 400, 400, 400, 400]);
    // The switch of a page from before the choice still works, and takes the choice off.
    await choose('frame-forest');
    const on = (await as('kupiec', 'POST', '/api/cosmetics/name-color', { on: true })).data.character;
    assert.deepEqual([on.nameColor, 'nameFrame' in on.cosmetics], ['#ffd76a', false]);
  });

  test("others see the frame, the background and the name's colour: the card, the chat, the Ranking, the Znajomi, the Gildia and the Drużyna", async () => {
    await player('sasiad', 'Sasiad');
    await points('Kupiec', 1000);
    await buy('kupiec', 'frame-system');
    await buy('kupiec', 'bg-spring');
    await wear('kupiec', 'frame', 'frame-system');
    await wear('kupiec', 'background', 'bg-spring');
    await as('kupiec', 'POST', '/api/cosmetics/name-color', { on: true });
    const color = '#8fe3ef';

    // The card from a tap on the name.
    const { profile } = (await as('sasiad', 'GET', '/api/profile/Kupiec')).data;
    assert.deepEqual([profile.frame, profile.background, profile.nameColor], ['frame-system', 'bg-spring', color]);
    const own = (await as('kupiec', 'GET', '/api/profile/Sasiad')).data.profile;
    assert.deepEqual([own.frame, own.background, own.nameColor], [null, null, null]);

    // The chat: the line sent, and as others read it.
    for (const login of ['kupiec', 'sasiad']) await as(login, 'POST', '/api/chat/rules');
    const sent = await as('kupiec', 'POST', '/api/chat', { channel: 'global', text: 'Nowa ramka!' });
    assert.equal(sent.status, 201, JSON.stringify(sent.data));
    assert.equal(sent.data.message.nameColor, color);
    assert.equal((await as('sasiad', 'POST', '/api/chat', { channel: 'global', text: 'Ładna' })).data.message.nameColor, null);
    const chat = (await as('sasiad', 'GET', '/api/chat?channel=global')).data;
    assert.deepEqual(chat.messages.map((message) => [message.name, message.nameColor]), [['Kupiec', color], ['Sasiad', null]]);
    // A private message too, once the chat's pause between messages is over.
    const ids = Object.fromEntries((await (await db()).prepare('SELECT name, id FROM characters').all()).results.map((row) => [row.name, row.id]));
    await (await db()).prepare('UPDATE chat_messages SET created_at = created_at - 60000').run();
    const whisper = await as('kupiec', 'POST', '/api/chat', { with: ids.Sasiad, text: 'Hej' });
    assert.equal(whisper.status, 201, JSON.stringify(whisper.data));
    const talk = (await as('sasiad', 'GET', `/api/chat?with=${ids.Kupiec}`)).data;
    assert.deepEqual(talk.messages.map((message) => [message.name, message.nameColor]), [['Kupiec', color]]);

    // The Ranking.
    const ranking = (await as('sasiad', 'GET', '/api/ranking')).data;
    assert.deepEqual(
      ranking.rows.map((row) => [row.name, row.nameColor]).sort(),
      [
        ['Kupiec', color],
        ['Sasiad', null],
      ],
    );

    // The Znajomi.
    await as('sasiad', 'POST', '/api/friends/invite', { name: 'Kupiec' });
    const incoming = (await as('kupiec', 'GET', '/api/friends')).data.incoming[0];
    assert.equal(incoming.nameColor, null);
    assert.equal((await as('sasiad', 'GET', '/api/friends')).data.outgoing[0].nameColor, color);
    await as('kupiec', 'POST', '/api/friends/accept', { id: incoming.id });
    assert.equal((await as('sasiad', 'GET', '/api/friends')).data.friends[0].nameColor, color);

    // The Gildia: its members, and the friends a leader may invite.
    await (await db()).prepare("UPDATE characters SET gold = 5000 WHERE name = 'Sasiad'").run();
    const founded = await as('sasiad', 'POST', '/api/guild/found', { name: 'Leśni Bracia', tag: 'LB' });
    assert.equal(founded.status, 200, JSON.stringify(founded.data));
    assert.deepEqual(founded.data.guild.friends.map((friend) => [friend.name, friend.nameColor]), [['Kupiec', color]]);
    await as('sasiad', 'POST', '/api/guild/invite', { name: 'Kupiec' });
    const invite = (await as('kupiec', 'GET', '/api/guild')).data.invites[0];
    const joined = await as('kupiec', 'POST', '/api/guild/accept', { guildId: invite.guildId });
    assert.deepEqual(joined.data.guild.members.map((member) => [member.name, member.nameColor]), [['Sasiad', null], ['Kupiec', color]]);

    // The Drużyna.
    await as('sasiad', 'POST', '/api/party/invite', { name: 'Kupiec' });
    const partyInvite = (await as('kupiec', 'GET', '/api/party')).data.invites[0];
    const party = await as('kupiec', 'POST', '/api/party/accept', { partyId: partyInvite.partyId });
    assert.equal(party.status, 200, JSON.stringify(party.data));
    assert.deepEqual(party.data.party.members.map((member) => [member.name, member.nameColor]), [['Sasiad', null], ['Kupiec', color]]);
  });
});

// The Rozszerzenia of the Sklep Systemu (1633 A, 1634 A, 1635): the Większy
// Plecak, 50 more places in the bag of the character who buys it, and the
// Większa Skrzynia Konta, 100 more in the account's chest for every
// character on the account, from the level the chest opens at; each bought
// once, for good, for its Punkty Systemu. Neither makes the other bigger.
// The Dłuższa kolejka budowy: 2 more builds in the Obóz of the character
// who buys it, 5 instead of 3, for 500 Punktów Systemu.
describe('the Rozszerzenia of the Sklep Systemu', () => {
  const OPEN = content.balance.account.chestLevel;

  test('in the engine: the places each adds, and why one cannot be bought', () => {
    const base = content.balance.items.bagSlots;
    assert.deepEqual([content.cosmeticSpace.bag.price, content.cosmeticSpace.chest.price], [1000, 1000]);
    assert.equal(bagCapacity({}, content), base);
    assert.equal(bagCapacity({}, content, spacePlaces('bag', true, content)), base + 50);
    assert.equal(bagCapacity({}, content, spacePlaces('chest', true, content)), base + 100);
    assert.equal(spacePlaces('bag', false, content), 0);
    assert.deepEqual([content.cosmeticSpace.queue.price, content.camp.queue + spacePlaces('queue', true, content)], [500, 5]);
    assert.equal(spacePlaces('queue', false, content), 0);

    const block = (kind, own = {}) => spaceBlock(kind, { systemPoints: 1000, level: OPEN, bag: false, chest: false, ...own }, content)?.code ?? null;
    for (const kind of ['nope', 'constructor', 'toString', undefined, 7]) assert.equal(block(kind), 'invalid_space');
    assert.equal(block('bag'), null);
    assert.equal(block('bag', { level: 1 }), null);
    assert.equal(block('bag', { bag: true }), 'owned');
    assert.equal(block('bag', { chest: true }), null);
    assert.equal(block('bag', { systemPoints: 999 }), 'not_enough_points');
    assert.equal(block('chest'), null);
    assert.equal(block('chest', { level: OPEN - 1 }), 'chest_locked');
    assert.equal(block('chest', { chest: true }), 'owned');
    assert.equal(block('chest', { bag: true }), null);
    assert.equal(block('chest', { systemPoints: 999 }), 'not_enough_points');
    assert.equal(block('queue'), null);
    assert.equal(block('queue', { level: 1 }), null);
    assert.equal(block('queue', { queue: true }), 'owned');
    assert.equal(block('queue', { bag: true, chest: true }), null);
    assert.equal(block('queue', { systemPoints: 499 }), 'not_enough_points');
    assert.equal(block('bag', { queue: true }), null);
  });

  const { call, db, signUp } = useServer();
  let cookie;

  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  // A character of the account, played from now on, at the chest's level
  // unless `level` says otherwise, with `points` Punkty Systemu.
  async function create(name, { level = OPEN, points = 0, who = cookie } = {}) {
    const made = await call('POST', '/api/character', { cookie: who, body: { name, classId: 'warrior', appearance: 'female' } });
    assert.equal(made.status, 201, JSON.stringify(made.data));
    await run('UPDATE characters SET level = ?, class_level = ?, system_points = ? WHERE name = ?', level, level, points, name);
    return (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  }
  const character = async (who = cookie) => (await call('GET', '/api/character', { cookie: who })).data.character;
  const buy = (kind, who = cookie) => call('POST', '/api/cosmetics/space', { cookie: who, body: { kind } });
  const refusal = (answer) => [answer.status, answer.data.error?.code];
  const points = async (name) => (await first('SELECT system_points FROM characters WHERE name = ?', name)).system_points;
  const amulet = { base: 'amulet', slot: 'amulet', level: 1, rarity: 'common', affixes: [], implicit: { stat: 'will', value: 2 } };
  // `count` items in the character's bag, or in the account's chest.
  const inBag = (id, count) =>
    run(
      'WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?) INSERT INTO items (character_id, slot, data, created_at) SELECT ?, NULL, ?, 0 FROM n',
      count,
      id,
      JSON.stringify(amulet),
    );
  const inChest = (id, count) =>
    run(
      'WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?) INSERT INTO chest_items (user_id, character_id, item_id, data, created_at, put_at) SELECT (SELECT user_id FROM characters WHERE id = ?), ?, 900000 + i, ?, 0, 0 FROM n',
      count,
      id,
      id,
      JSON.stringify(amulet),
    );

  beforeEach(async () => {
    ({ cookie } = await signUp('poszerzacz'));
  });

  test('the page has the three offers, and the words of the fourth, sold with the queue of the Profesje', async () => {
    const { space } = (await call('GET', '/api/content')).data.cosmetics;
    assert.deepEqual(
      Object.entries(space).map(([kind, offer]) => [kind, offer.name, offer.price, offer.plus]),
      [
        ['bag', 'Większy Plecak', 1000, 50],
        ['chest', 'Większa Skrzynia Konta', 1000, 100],
        ['queue', 'Dłuższa kolejka budowy', 500, 2],
        // Its steps and their prices: work-orders.test.js.
        ['places', 'Dłuższa kolejka zleceń', undefined, undefined],
      ],
    );
    await create('Mira', { points: 1000 });
    assert.deepEqual(refusal(await buy('places')), [400, 'invalid_space']);
  });

  test('the Większy Plecak: 50 more places for this character, from the first level, once', async () => {
    await create('Juki', { level: 1, points: 999 });
    const before = await character();
    assert.deepEqual(before.space, { bag: false, queue: false, chest: false, chestSlots: before.bagCapacity });
    assert.deepEqual(refusal(await buy('bag')), [409, 'not_enough_points']);
    assert.equal(await points('Juki'), 999);
    for (const kind of ['nope', 'constructor', undefined, 7]) assert.deepEqual(refusal(await buy(kind)), [400, 'invalid_space']);

    await run("UPDATE characters SET system_points = 1200 WHERE name = 'Juki'");
    const bought = await buy('bag');
    assert.equal(bought.status, 200, JSON.stringify(bought.data));
    assert.deepEqual(bought.data.bought, { kind: 'bag', name: 'Większy Plecak', price: 1000 });
    const after = bought.data.character;
    assert.equal(after.systemPoints, 200);
    assert.equal(after.bagCapacity, before.bagCapacity + 50);
    // The bag only: the chest stays as it was.
    assert.deepEqual(after.space, { bag: true, queue: false, chest: false, chestSlots: before.space.chestSlots });
    const again = await character();
    assert.deepEqual([again.bagCapacity, again.space], [after.bagCapacity, after.space]);

    // Once.
    await run("UPDATE characters SET system_points = 1000 WHERE name = 'Juki'");
    assert.deepEqual(refusal(await buy('bag')), [409, 'owned']);
    assert.equal(await points('Juki'), 1000);

    // Another character of the account has the bag it had, and buys its own.
    const second = await create('Druga', { points: 1000 });
    const other = await character();
    assert.equal(other.name, 'Druga');
    assert.equal(other.bagCapacity, before.bagCapacity);
    assert.equal(other.space.bag, false);
    assert.equal((await buy('bag')).data.character.bagCapacity, before.bagCapacity + 50);

    // A removed character's bag goes with it: a new character the
    // database gives its id again starts with the bag it had.
    assert.equal((await call('DELETE', '/api/character', { cookie })).status, 200);
    assert.equal(await create('Nowa'), second);
    const fresh = await character();
    assert.deepEqual([fresh.bagCapacity, fresh.space.bag], [before.bagCapacity, false]);
  });

  test('the bigger bag holds more: a full bag takes from the chest again', async () => {
    const id = await create('Mira', { points: 1000 });
    await inChest(id, 1);
    const { bagCapacity } = await character();
    await inBag(id, bagCapacity);
    const [stored] = (await call('GET', '/api/chest', { cookie })).data.chest.items;
    const take = () => call('POST', '/api/chest/take', { cookie, body: { id: stored.id } });
    assert.deepEqual(refusal(await take()), [409, 'bag_full']);
    assert.equal((await buy('bag')).status, 200);
    const taken = await take();
    assert.equal(taken.status, 200, JSON.stringify(taken.data));
  });

  test('the Dłuższa kolejka budowy: 2 more builds in the Obóz of this character, from the first level, once', async () => {
    const id = await create('Juki', { level: 1, points: 499 });
    const before = await character();
    assert.equal(before.camp.queueSize, 3);
    assert.deepEqual(refusal(await buy('queue')), [409, 'not_enough_points']);
    assert.equal(await points('Juki'), 499);

    await run("UPDATE characters SET system_points = 600 WHERE name = 'Juki'");
    const bought = await buy('queue');
    assert.equal(bought.status, 200, JSON.stringify(bought.data));
    assert.deepEqual(bought.data.bought, { kind: 'queue', name: 'Dłuższa kolejka budowy', price: 500 });
    const after = bought.data.character;
    assert.equal(after.systemPoints, 100);
    assert.equal(after.camp.queueSize, 5);
    // The queue only: the bag and the chest stay as they were.
    assert.deepEqual(after.space, { bag: false, queue: true, chest: false, chestSlots: before.space.chestSlots });
    assert.equal(after.bagCapacity, before.bagCapacity);
    assert.equal((await character()).camp.queueSize, 5);

    // Once.
    await run("UPDATE characters SET system_points = 500 WHERE name = 'Juki'");
    assert.deepEqual(refusal(await buy('queue')), [409, 'owned']);
    assert.equal(await points('Juki'), 500);

    // Five builds fit in its camp at once now, a sixth does not.
    await run('UPDATE characters SET gold = 100000, resources = ? WHERE id = ?', JSON.stringify({ wood: 5000, stone: 5000, 'iron-ore': 5000 }), id);
    const build = (buildingId) => call('POST', '/api/camp/build', { cookie, body: { buildingId } });
    for (const buildingId of ['sawmill', 'quarry', 'sawmill', 'quarry', 'sawmill']) {
      const built = await build(buildingId);
      assert.equal(built.status, 201, JSON.stringify(built.data));
    }
    const sixth = await build('quarry');
    assert.deepEqual(refusal(sixth), [409, 'queue_full']);
    const { camp } = await character();
    assert.deepEqual([camp.underWay, camp.queueSize], [5, 5]);

    // Another character of the account has the queue of three and buys its
    // own; removed, it takes its queue along: a new character the database
    // gives its id again starts with the queue of three.
    const second = await create('Druga', { points: 500 });
    assert.deepEqual([(await character()).camp.queueSize, (await character()).space.queue], [3, false]);
    assert.equal((await buy('queue')).data.character.camp.queueSize, 5);
    assert.equal((await call('DELETE', '/api/character', { cookie })).status, 200);
    assert.equal(await create('Nowa'), second);
    const fresh = await character();
    assert.deepEqual([fresh.camp.queueSize, fresh.space.queue], [3, false]);
  });

  test('the Większa Skrzynia Konta: from the level the chest opens at, 100 more places for every character on the account', async () => {
    await create('Mira', { level: OPEN - 1, points: 1000 });
    assert.deepEqual(refusal(await buy('chest')), [403, 'chest_locked']);
    assert.equal(await points('Mira'), 1000);

    await run('UPDATE characters SET level = ? WHERE name = ?', OPEN, 'Mira');
    const before = await character();
    const bought = await buy('chest');
    assert.equal(bought.status, 200, JSON.stringify(bought.data));
    assert.deepEqual(bought.data.bought, { kind: 'chest', name: 'Większa Skrzynia Konta', price: 1000 });
    const after = bought.data.character;
    assert.equal(after.systemPoints, 0);
    assert.deepEqual(after.space, { bag: false, queue: false, chest: true, chestSlots: before.space.chestSlots + 100 });
    // The chest only: the bag stays as it was.
    assert.equal(after.bagCapacity, before.bagCapacity);
    assert.equal((await call('GET', '/api/chest', { cookie })).data.chest.slots, before.space.chestSlots + 100);

    // Every character of the account has it, and none buys it again.
    await create('Druga', { points: 1000 });
    const other = await character();
    assert.equal(other.name, 'Druga');
    assert.deepEqual(other.space, { bag: false, queue: false, chest: true, chestSlots: other.bagCapacity + 100 });
    assert.deepEqual(refusal(await buy('chest')), [409, 'owned']);
    assert.equal(await points('Druga'), 1000);

    // Another account's chest stays as it was.
    const { cookie: stranger } = await signUp('sasiadka');
    await create('Obca', { who: stranger });
    const theirs = await character(stranger);
    assert.deepEqual(theirs.space, { bag: false, queue: false, chest: false, chestSlots: theirs.bagCapacity });
  });

  test('the bigger chest holds 100 more items', async () => {
    const id = await create('Mira', { points: 1000 });
    const { slots } = (await call('GET', '/api/chest', { cookie })).data.chest;
    await inChest(id, slots);
    await inBag(id, 1);
    const [item] = (await character()).bag.filter((one) => one.base === 'amulet');
    const put = () => call('POST', '/api/chest/put', { cookie, body: { itemId: item.id } });
    assert.deepEqual(refusal(await put()), [409, 'chest_full']);
    assert.equal((await buy('chest')).status, 200);
    const done = await put();
    assert.equal(done.status, 200, JSON.stringify(done.data));
    assert.equal((await call('GET', '/api/chest', { cookie })).data.chest.items.length, slots + 1);
  });

  test('two quick taps buy once', async () => {
    await create('Mira', { points: 3000 });
    for (const kind of ['bag', 'chest', 'queue']) {
      const taps = await Promise.all([buy(kind), buy(kind)]);
      assert.deepEqual(taps.map((tap) => tap.status).sort(), [200, 409], kind);
    }
    assert.equal(await points('Mira'), 500);
    const { space } = await character();
    assert.deepEqual([space.bag, space.chest, space.queue], [true, true, true]);
  });
});
