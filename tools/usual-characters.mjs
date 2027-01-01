// The characters of the live game as they usually are (23.12.2026): for each
// class and stretch of levels the averages of all its characters together
// (`of`, how many), never a character's own numbers. `main`, `second` and
// `other`: the points of the statistics from everything but the points given
// by the player (`sum`), by the part each plays for the class; `armor`,
// `resist` and `weapon` (the middle of its blow) from the gear.
import { computeStats, gearKey, pointSpreadOf, regearItem, statAsOf, weaponStatsOf } from '../src/engine/index.js';
import { evolvedSkills } from './evolution-sim.mjs';
import { playerOf } from './difficulty-sim.mjs';

export const USUAL = [
  { classId: 'warrior', stage: 0, level: 7, classLevel: 8, sum: 80, main: 23, vitality: 10, second: 23, other: 4, armor: 34, resist: 30, weapon: 9, of: 24 },
  { classId: 'warrior', stage: 0, level: 12, classLevel: 14, sum: 152, main: 36, vitality: 14, second: 34, other: 14, armor: 125, resist: 103, weapon: 14, of: 24 },
  { classId: 'warrior', stage: 0, level: 20, classLevel: 22, sum: 262, main: 81, vitality: 23, second: 51, other: 35, armor: 233, resist: 197, weapon: 35, of: 19 },
  { classId: 'warrior', stage: 0, level: 30, classLevel: 31, sum: 399, main: 140, vitality: 78, second: 133, other: 87, armor: 398, resist: 342, weapon: 60, of: 23 },
  { classId: 'warrior', stage: 0, level: 42, classLevel: 44, sum: 567, main: 339, vitality: 194, second: 326, other: 155, armor: 727, resist: 605, weapon: 100, of: 11 },
  { classId: 'warrior', stage: 1, level: 64, classLevel: 70, sum: 876, main: 600, vitality: 388, second: 513, other: 266, armor: 1486, resist: 1286, weapon: 130, of: 10 },
  { classId: 'warrior', stage: 2, level: 134, classLevel: 144, sum: 1868, main: 1667, vitality: 1506, second: 1196, other: 576, armor: 5890, resist: 4810, weapon: 514, of: 8 },
  { classId: 'warrior', stage: 3, level: 223, classLevel: 238, sum: 3102, main: 5748, vitality: 3988, second: 1710, other: 813, armor: 15373, resist: 12012, weapon: 1648, of: 8 },
  { classId: 'archer', stage: 0, level: 7, classLevel: 9, sum: 84, main: 27, vitality: 9, second: 25, other: 4, armor: 22, resist: 21, weapon: 7, of: 31 },
  { classId: 'archer', stage: 0, level: 12, classLevel: 13, sum: 152, main: 47, vitality: 11, second: 58, other: 10, armor: 62, resist: 59, weapon: 9, of: 29 },
  { classId: 'archer', stage: 0, level: 19, classLevel: 21, sum: 253, main: 89, vitality: 21, second: 113, other: 27, armor: 132, resist: 134, weapon: 20, of: 28 },
  { classId: 'archer', stage: 0, level: 29, classLevel: 31, sum: 389, main: 176, vitality: 97, second: 183, other: 74, armor: 211, resist: 226, weapon: 40, of: 17 },
  { classId: 'archer', stage: 0, level: 40, classLevel: 42, sum: 539, main: 330, vitality: 186, second: 382, other: 177, armor: 446, resist: 408, weapon: 66, of: 10 },
  { classId: 'archer', stage: 1, level: 60, classLevel: 68, sum: 832, main: 814, vitality: 397, second: 572, other: 261, armor: 904, resist: 789, weapon: 119, of: 16 },
  { classId: 'archer', stage: 2, level: 122, classLevel: 133, sum: 1697, main: 2679, vitality: 1068, second: 1409, other: 443, armor: 2355, resist: 1880, weapon: 336, of: 9 },
  { classId: 'archer', stage: 3, level: 229, classLevel: 242, sum: 3198, main: 6078, vitality: 2313, second: 3284, other: 731, armor: 5547, resist: 5300, weapon: 1379, of: 3 },
  { classId: 'mage', stage: 0, level: 7, classLevel: 9, sum: 83, main: 29, vitality: 10, second: 21, other: 4, armor: 24, resist: 25, weapon: 8, of: 36 },
  { classId: 'mage', stage: 0, level: 12, classLevel: 14, sum: 152, main: 55, vitality: 12, second: 45, other: 8, armor: 68, resist: 68, weapon: 11, of: 24 },
  { classId: 'mage', stage: 0, level: 19, classLevel: 20, sum: 250, main: 91, vitality: 18, second: 124, other: 28, armor: 120, resist: 127, weapon: 21, of: 18 },
  { classId: 'mage', stage: 0, level: 27, classLevel: 29, sum: 362, main: 141, vitality: 44, second: 214, other: 61, armor: 202, resist: 217, weapon: 28, of: 11 },
  { classId: 'mage', stage: 0, level: 37, classLevel: 41, sum: 508, main: 269, vitality: 192, second: 323, other: 161, armor: 378, resist: 470, weapon: 82, of: 4 },
  { classId: 'mage', stage: 1, level: 59, classLevel: 64, sum: 812, main: 559, vitality: 368, second: 508, other: 285, armor: 942, resist: 829, weapon: 119, of: 17 },
  { classId: 'mage', stage: 2, level: 128, classLevel: 141, sum: 1776, main: 2002, vitality: 1206, second: 1178, other: 560, armor: 3091, resist: 2648, weapon: 386, of: 13 },
  { classId: 'mage', stage: 3, level: 246, classLevel: 257, sum: 3424, main: 7531, vitality: 5250, second: 2489, other: 1077, armor: 12560, resist: 8997, weapon: 1637, of: 9 },
  { classId: 'cleric', stage: 0, level: 7, classLevel: 9, sum: 83, main: 24, vitality: 7, second: 25, other: 5, armor: 29, resist: 31, weapon: 6, of: 24 },
  { classId: 'cleric', stage: 0, level: 12, classLevel: 14, sum: 150, main: 49, vitality: 12, second: 50, other: 9, armor: 72, resist: 72, weapon: 9, of: 22 },
  { classId: 'cleric', stage: 0, level: 20, classLevel: 22, sum: 268, main: 86, vitality: 23, second: 141, other: 33, armor: 175, resist: 173, weapon: 23, of: 24 },
  { classId: 'cleric', stage: 0, level: 30, classLevel: 32, sum: 403, main: 137, vitality: 59, second: 196, other: 64, armor: 304, resist: 294, weapon: 36, of: 27 },
  { classId: 'cleric', stage: 0, level: 40, classLevel: 42, sum: 542, main: 222, vitality: 208, second: 310, other: 190, armor: 386, resist: 403, weapon: 46, of: 8 },
  { classId: 'cleric', stage: 1, level: 65, classLevel: 71, sum: 896, main: 591, vitality: 380, second: 570, other: 290, armor: 1038, resist: 962, weapon: 132, of: 17 },
  { classId: 'cleric', stage: 2, level: 133, classLevel: 147, sum: 1846, main: 2381, vitality: 1045, second: 1320, other: 597, armor: 4440, resist: 3879, weapon: 417, of: 6 },
  { classId: 'cleric', stage: 3, level: 235, classLevel: 246, sum: 3280, main: 6885, vitality: 4926, second: 3169, other: 1191, armor: 13856, resist: 12478, weapon: 1520, of: 8 },
  { classId: 'shadow', stage: 0, level: 7, classLevel: 9, sum: 89, main: 30, vitality: 9, second: 25, other: 4, armor: 21, resist: 22, weapon: 6, of: 31 },
  { classId: 'shadow', stage: 0, level: 12, classLevel: 13, sum: 145, main: 44, vitality: 15, second: 51, other: 9, armor: 67, resist: 66, weapon: 8, of: 32 },
  { classId: 'shadow', stage: 0, level: 19, classLevel: 21, sum: 258, main: 96, vitality: 22, second: 114, other: 33, armor: 136, resist: 141, weapon: 18, of: 24 },
  { classId: 'shadow', stage: 0, level: 29, classLevel: 32, sum: 389, main: 158, vitality: 64, second: 164, other: 58, armor: 214, resist: 227, weapon: 37, of: 20 },
  { classId: 'shadow', stage: 0, level: 40, classLevel: 42, sum: 542, main: 312, vitality: 192, second: 288, other: 151, armor: 456, resist: 430, weapon: 59, of: 11 },
  { classId: 'shadow', stage: 1, level: 60, classLevel: 66, sum: 829, main: 644, vitality: 440, second: 479, other: 255, armor: 914, resist: 920, weapon: 113, of: 17 },
  { classId: 'shadow', stage: 2, level: 125, classLevel: 134, sum: 1740, main: 2451, vitality: 1315, second: 1824, other: 465, armor: 3026, resist: 2490, weapon: 290, of: 10 },
  { classId: 'shadow', stage: 3, level: 243, classLevel: 255, sum: 3385, main: 10522, vitality: 5465, second: 5028, other: 829, armor: 8729, resist: 8665, weapon: 1531, of: 7 },
];

// The same past the two hundredth level on 1.01.2027, when three to nine
// characters a class had become eight to fifteen with upgraded gear
// (`node tools/stat-worth-census.mjs --model`: for each class the straight
// line of each number's logarithm against the level's, from the 50th level
// on; `of`, its characters of the third evolution), less the points the game
// advises; the fourth and the fifth evolution along the same lines, as
// hardly anyone is there yet (`of` 0). There a point of the main statistic had come to give less than
// one of any of the class's others (DECISIONS.md, „Główna statystyka daje
// najwięcej”).
export const GROWN = [
  { classId: 'warrior', stage: 3, level: 210, classLevel: 225, sum: 2926, main: 5169, vitality: 3870, second: 1727, other: 908, armor: 15609, resist: 12295, weapon: 1551, of: 12 },
  { classId: 'warrior', stage: 3, level: 245, classLevel: 262, sum: 3416, main: 6744, vitality: 5192, second: 2013, other: 1065, armor: 20557, resist: 16161, weapon: 2071, of: 12 },
  { classId: 'warrior', stage: 3, level: 280, classLevel: 300, sum: 3906, main: 8478, vitality: 6676, second: 2298, other: 1222, armor: 26017, resist: 20422, weapon: 2661, of: 12 },
  { classId: 'warrior', stage: 4, level: 315, classLevel: 337, sum: 4396, main: 10361, vitality: 8316, second: 2584, other: 1380, armor: 31960, resist: 25058, weapon: 3320, of: 0 },
  { classId: 'warrior', stage: 5, level: 410, classLevel: 439, sum: 5726, main: 16177, vitality: 13513, second: 3357, other: 1812, armor: 50356, resist: 39387, weapon: 5447, of: 0 },
  { classId: 'archer', stage: 3, level: 210, classLevel: 225, sum: 2926, main: 7573, vitality: 2907, second: 3433, other: 661, armor: 5248, resist: 5556, weapon: 952, of: 8 },
  { classId: 'archer', stage: 3, level: 245, classLevel: 262, sum: 3416, main: 9937, vitality: 3808, second: 4291, other: 738, armor: 6530, resist: 6929, weapon: 1237, of: 8 },
  { classId: 'archer', stage: 3, level: 280, classLevel: 300, sum: 3906, main: 12558, vitality: 4797, second: 5204, other: 813, armor: 7883, resist: 8375, weapon: 1552, of: 8 },
  { classId: 'archer', stage: 4, level: 315, classLevel: 337, sum: 4396, main: 15423, vitality: 5871, second: 6166, other: 884, armor: 9300, resist: 9889, weapon: 1896, of: 0 },
  { classId: 'archer', stage: 5, level: 410, classLevel: 439, sum: 5726, main: 24364, vitality: 9174, second: 9005, other: 1069, armor: 13437, resist: 14297, weapon: 2967, of: 0 },
  { classId: 'mage', stage: 3, level: 210, classLevel: 225, sum: 2926, main: 6278, vitality: 3025, second: 3018, other: 859, armor: 5878, resist: 6712, weapon: 1065, of: 14 },
  { classId: 'mage', stage: 3, level: 245, classLevel: 262, sum: 3416, main: 8451, vitality: 4127, second: 3722, other: 1010, armor: 7594, resist: 8642, weapon: 1422, of: 14 },
  { classId: 'mage', stage: 3, level: 280, classLevel: 300, sum: 3906, main: 10907, vitality: 5376, second: 4462, other: 1162, armor: 9472, resist: 10739, weapon: 1827, of: 14 },
  { classId: 'mage', stage: 4, level: 315, classLevel: 337, sum: 4396, main: 13640, vitality: 6767, second: 5234, other: 1316, armor: 11503, resist: 12991, weapon: 2279, of: 0 },
  { classId: 'mage', stage: 5, level: 410, classLevel: 439, sum: 5726, main: 22398, vitality: 11228, second: 7476, other: 1737, armor: 17734, resist: 19828, weapon: 3735, of: 0 },
  { classId: 'cleric', stage: 3, level: 210, classLevel: 225, sum: 2926, main: 5850, vitality: 3459, second: 3309, other: 835, armor: 8568, resist: 8308, weapon: 1044, of: 15 },
  { classId: 'cleric', stage: 3, level: 245, classLevel: 262, sum: 3416, main: 8066, vitality: 4863, second: 4165, other: 969, armor: 11383, resist: 10994, weapon: 1404, of: 15 },
  { classId: 'cleric', stage: 3, level: 280, classLevel: 300, sum: 3906, main: 10620, vitality: 6492, second: 5080, other: 1102, armor: 14539, resist: 13978, weapon: 1815, of: 15 },
  { classId: 'cleric', stage: 4, level: 315, classLevel: 337, sum: 4396, main: 13508, vitality: 8346, second: 6050, other: 1234, armor: 18025, resist: 17246, weapon: 2276, of: 0 },
  { classId: 'cleric', stage: 5, level: 410, classLevel: 439, sum: 5726, main: 23007, vitality: 14493, second: 8932, other: 1589, armor: 29075, resist: 27467, weapon: 3776, of: 0 },
  { classId: 'shadow', stage: 3, level: 210, classLevel: 225, sum: 2926, main: 7920, vitality: 3588, second: 4242, other: 761, armor: 6596, resist: 7245, weapon: 957, of: 12 },
  { classId: 'shadow', stage: 3, level: 245, classLevel: 262, sum: 3416, main: 10750, vitality: 4857, second: 5469, other: 866, armor: 8349, resist: 9292, weapon: 1283, of: 12 },
  { classId: 'shadow', stage: 3, level: 280, classLevel: 300, sum: 3906, main: 13978, vitality: 6290, second: 6809, other: 969, armor: 10229, resist: 11505, weapon: 1653, of: 12 },
  { classId: 'shadow', stage: 4, level: 315, classLevel: 337, sum: 4396, main: 17598, vitality: 7881, second: 8256, other: 1069, armor: 12229, resist: 13875, weapon: 2067, of: 0 },
  { classId: 'shadow', stage: 5, level: 410, classLevel: 439, sum: 5726, main: 29347, vitality: 12963, second: 12683, other: 1332, armor: 18196, resist: 21026, weapon: 3411, of: 0 },
];

// The part each statistic plays for a character: the one its weapon hits
// with, the second one the game advises, and those counted as another.
export function partsOf(character, content) {
  const key = gearKey(character.classId, character.evolution, content);
  const advice = pointSpreadOf(character, content);
  const top = Math.max(...Object.values(advice));
  const main = weaponStatsOf(key, content).find((stat) => advice[stat] === top) ?? Object.keys(advice).find((stat) => stat !== 'vitality' && advice[stat] === top);
  return { key, advice, main, second: Object.keys(advice).find((stat) => stat !== main && stat !== 'vitality'), as: statAsOf(key, content) };
}

// A usual character as a form of its class (null: before the first
// evolution), in gear that gives it what it usually has. `level` (its own by
// default), `times`: so many times as much from its gear, `skills`: before
// the evolution, else those of the form. Its weapon's damage and so its blows
// `fine` times bigger, so that no rounding hides what a point gives.
export function usualCharacter(usual, form, content, { fine = 1, level = usual.level, times = 1, skills } = {}) {
  const cls = content.classesById[usual.classId];
  const first = content.skills.find((skill) => skill.classId === usual.classId).id;
  const classLevel = usual.classLevel + level - usual.level;
  const character = { classId: usual.classId, evolution: form?.id ?? null, level, classLevel, points: {}, professions: {}, position: cls.position, appearance: 'mira', skills: form ? evolvedSkills(form, classLevel, content) : (skills ?? { [first]: Math.max(1, Math.min(20, classLevel - 9)) }) };
  const { key, main, second, as } = partsOf(character, content);
  const bare = computeStats(character, [], content).totals;
  const has = (stat) => times * (stat === main ? usual.main : stat === second ? usual.second : stat === 'vitality' ? usual.vitality : usual.other);
  const held = playerOf('typical', usual.classId, usual.level, content, 0).equipped.find((item) => item.slot === 'weapon');
  const plain = { level: 1, upgrade: 0, stars: 0, gem: null, imbue: null, implicit: null };
  const blow = usual.weapon * times * fine;
  const weapon = { ...(regearItem(held, key, content) ?? held), ...plain, affixes: [], damage: { min: blow, max: blow } };
  const affixes = [...content.statIds.filter((stat) => !as[stat]).map((stat) => ({ stat, value: has(stat) - bare[stat] })), { stat: 'resist.fire', value: usual.resist * times }, { stat: 'armor', value: (usual.armor * times) / (content.balance.combat.armorAffixWeight ?? 1) }];
  return { character, equipped: [weapon, { ...plain, id: 'rest', slot: 'ring1', rarity: 'common', affixes }], name: 'x', sum: usual.sum, of: usual.of };
}

// Every usual character as each form of its class at its stage.
export function usualCharacters(content, fine = 1, rows = USUAL) {
  return rows.flatMap((usual) => {
    const forms = usual.stage === 0 ? [null] : content.evolutions.filter((form) => form.classId === usual.classId && (form.stage ?? 1) === usual.stage);
    return forms.map((form) => usualCharacter(usual, form, content, { fine }));
  });
}
