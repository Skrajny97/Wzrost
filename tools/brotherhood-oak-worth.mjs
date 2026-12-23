// What the thirty privileges of the brotherhoods' oak (data/brotherhood-place.json, `oak.leaves`) are worth to a player, and what they come to
// together with the glade's goods as the months go by. Run anew whenever the balance changes, before the privileges are built:
//   node tools/brotherhood-oak-worth.mjs [levels] [explorations of a class]      e.g. 50,120,300 20
//
// The gold and the goods of explorations come from the game's engine (tools/difficulty-sim.mjs, its realistic players), the orders and the
// Professions from their own rules, the pace of the oak from tools/brotherhood-place-sim.mjs. ASSUMED, not measured: the hours of a player's day
// and their mix of Professions (PLAYERS), that every twentieth exploration is lost, that a mini-game is missed once (Czwarta próba) and that an
// upgraded item is replaced every four days (Przełożenie). Goods count at the residents' prices, not the Targowisko's.
import * as e from '../src/engine/index.js';
import { companionsOf, newestArea, playerOf, roadKit, withArea } from './difficulty-sim.mjs';
import { PLAYERS as GLADE, play, worthOf } from './brotherhood-place-sim.mjs';
import { loadData } from './validate-data.mjs';

const content = e.buildContent(loadData());
const LEVELS = (process.argv[2] ?? '50,120,300').split(',').map(Number);
const HUNTS = Number(process.argv[3] ?? 20);
const SCRAP = 1.6; // the Skup złomu at its top
const price = (kind, key) => e.goodPrice({ kind, key }, content) * SCRAP;
const PLAYERS = { spokojny: { explore: 8, work: 20, orders: 0.8, quick: 20 / 60, crafts: 0.6, posters: 0.4 }, aktywny: { explore: 11, work: 26, orders: 2.6, quick: 55 / 60, crafts: 1.5, posters: 1.3 } };
const sum = (list) => list.reduce((all, one) => all + one, 0);

// An hour of explorations at a level, the shares of its gold, materials and items.
function exploring(level, minutes) {
  const area = newestArea(level, content);
  const local = withArea(area, content);
  const out = { gold: 0, materials: 0, items: 0, elites: 0, lost: 0 };
  for (const cls of content.classes) for (let i = 0; i < HUNTS; i += 1) {
    const one = playerOf('realistic', cls.id, level, local, i % 4);
    const { maxHp: hp } = e.playerCombatant({ character: one.character, equipped: one.equipped, name: 'S', area }, local);
    const hunt = e.simulateHunt({ character: one.character, equipped: one.equipped, hp, name: 'S', areaId: area.id, minutes, seed: `oak:${cls.id}:${level}:${minutes}:${i}`, companions: companionsOf(one.plan, level, i, local), ...roadKit(one.plan, area, minutes, local) }, local);
    if (hunt.result !== 'success') { out.lost += 1; continue; }
    out.gold += hunt.gold;
    out.materials += sum(Object.entries(hunt.materials ?? {}).map(([key, count]) => price('material', key) * count));
    out.items += sum((hunt.items ?? []).map((item) => e.sellPrice(item, local, SCRAP - 1)));
    out.elites += hunt.fights.filter((fight) => fight.elite).length;
  }
  const hours = (content.classes.length * HUNTS * minutes) / 60;
  return { ...Object.fromEntries(['gold', 'materials', 'items', 'elites'].map((key) => [key, out[key] / hours])), hour: (out.gold + out.materials + out.items) / hours, lost: out.lost / (content.classes.length * HUNTS) };
}

// An hour of each Profession that brings goods, with the best the level knows.
function professions(level) {
  const known = Math.min(level, 200);
  const value = (found, kind) => sum(Object.entries(found).map(([id, count]) => price(kind, id) * (count.expected ?? count)));
  const best = (list, kind, one) => [...list].filter((each) => each.level <= known).sort((a, b) => value(one([b.id]), kind) - value(one([a.id]), kind)).map((each) => each.id);
  const herbs = (ids) => e.expectedHerbs(ids, 60, known, content);
  const fish = (ids) => e.expectedFish(ids, 60, known, content);
  const { plots } = content.farming.plots.filter((one) => one.level <= known).at(-1);
  const crops = (ids) => e.expectedHarvest(ids, 60, known, content);
  let mined = 0;
  for (let i = 0; i < 100; i += 1) { const one = e.mineMinerals({ minutes: 480, level: known, characterLevel: level, seed: `m${i}` }, content); mined += (value(one.found, 'mineral') + one.gold) / 800; }
  const out = { herbs: value(herbs(best(content.herbs, 'herb', herbs).slice(0, 4)), 'herb'), fish: value(fish(best(content.fish, 'fish', fish).slice(0, 4)), 'fish'), crops: value(crops(Array(plots).fill(best(content.crops, 'crop', crops)[0])), 'crop'), mined, plots };
  return { ...out, mix: 0.4 * out.crops + 0.15 * out.herbs + 0.15 * out.fish + 0.3 * out.mined };
}

// The dish that adds the most gold in three portions: how much in an hour less its own price, and that price.
const goldDish = (level, gold) =>
  content.dishes
    .filter((dish) => dish.level <= Math.min(level, 200))
    .map((dish) => ({ cost: (3 * price('dish', dish.id)) / 4, more: (sum(dish.bonuses.filter((bonus) => bonus.kind === 'gold').map((bonus) => bonus.value)) * 3 * gold) / 100 }))
    .map(({ cost, more }) => ({ cost, gain: more - cost }))
    .sort((a, b) => b.gain - a.gain)[0];

// What the Szklarnia at its top grows in a day of the dearest herb.
const greenhouse = (level) => Math.max(...content.herbs.filter((herb) => herb.level <= Math.min(level, 200)).map((herb) => e.herbsPerHour(herb, Math.min(level, 200), content) * price('herb', herb.id))) * e.greenhouseHours({ greenhouse: content.buildingsById.greenhouse.maxLevel }, content);

function orders(level) {
  const character = { ...playerOf('realistic', content.classes[0].id, level, content, 0).character, level, class_level: level, professions: Object.fromEntries(content.professions.map((one) => [one.id, { level: Math.min(level, 200), xp: 0 }])) };
  const drawn = (weekly) => Array.from({ length: 300 }, (_, i) => e.drawOrder({ character, seed: `${weekly}${i}`, weekly }, content)).filter(Boolean);
  const mean = (list) => sum(list.map((order) => order.gold)) / Math.max(1, list.length);
  return { usual: mean(drawn(false)), week: mean(drawn(true)) };
}

// A part is worth what the scrap dealer sells it for at his top: nobody buys one for more.
const part = (rarity) => e.partPrice(content.partsByRarity[rarity].id, e.shopBuilding(content).maxLevel ?? 10, content);
const PARTS = { common: 0.3, rare: 0.28, unique: 0.22, epic: 0.13, legendary: 0.05, mythic: 0.02 };
const GEMS = { quartz: 0.05, agate: 0.1, amethyst: 0.25, emerald: 0.3, sapphire: 0.2, ruby: 0.1 };

// The gold a day of each privilege by its id; those left out bring no goods.
function sizes({ level, long, short, work, order }, p) {
  const weapon = Object.values(content.basesById).find((base) => base.slot === 'weapon');
  const craft = e.craftParts(weapon, level, content) * 0.7 * part('rare');
  const upgrade = sum([1, 2, 3, 4, 5].map((step) => e.itemUpgradeCost({ level, rarity: 'epic' }, step, content).gold / e.upgradeChance(step, content)));
  return {
    'sixth-hunt': p.quick * short.hour,
    'saved-loot': 0.05 * 0.25 * p.explore * long.hour,
    transfer: upgrade / 4,
    'thrifty-smith': 0.25 * p.crafts * craft,
    'second-copy': 0.1 * p.crafts * craft,
    'weekly-gem': sum(Object.entries(GEMS).map(([id, share]) => share * price('mineral', id))) / 7,
    'more-beds': (0.4 * work.crops * p.work) / work.plots,
    'second-herb': greenhouse(level) / 2,
    'favourite-herb': p.work * 0.15 * work.herbs * 0.2,
    'two-blessings': (p.explore * long.gold * 0.1 * 0.9) / 7,
    'two-meals': p.explore * goldDish(level, long.gold).gain,
    'hearty-meal': (p.explore * goldDish(level, long.gold).cost) / 2,
    'fourth-order': (p.orders / 3) * order.usual * 0.4,
    'generous-client': 0.2 * p.orders * order.usual,
    'second-weekly': (order.week * 0.4) / 7,
    'elite-parts': p.explore * long.elites * part('rare'),
    shortcut: long.hour,
    'full-bags': (long.materials * 8 * 1.3) / 2,
    'fourth-try': 0.06 * p.work * work.mix,
    'order-parts': p.orders * 3 * sum(Object.entries(PARTS).map(([rarity, share]) => share * part(rarity))),
    'smaller-orders': 0.13 * p.orders * order.usual,
  };
}

// The sum of the privileges a place can have by then: taken in the best order, and in a random one.
function together(place, size) {
  const { leaves } = content.brotherhoodPlace.oak;
  const fresh = { ...place, leaves: [] };
  const taken = (pick) => {
    let [now, all] = [fresh, 0];
    for (let ready = e.leavesReady(now, content); ready.length > 0; ready = e.leavesReady(now, content)) { const id = pick(ready); now = e.takeLeaf(now, id, content); all += size[id] ?? 0; }
    return { all, count: now.leaves.length };
  };
  // What a privilege opens above it counts too, on the average.
  const chain = (id) => {
    const leaf = leaves.find((one) => one.id === id);
    const own = leaves.filter((one) => one.brotherhood === leaf.brotherhood);
    const at = own.indexOf(leaf);
    const up = leaf.brotherhood === 'joints' ? [leaf] : own.slice(at, at - (at % 3) + 3);
    return Math.max(...up.map((_, k) => sum(up.slice(0, k + 1).map((one) => size[one.id] ?? 0)) / (k + 1)));
  };
  const rng = e.createRng('order');
  return { best: taken((ready) => [...ready].sort((a, b) => chain(b) - chain(a))[0]), random: sum(Array.from({ length: 60 }, () => taken((ready) => rng.pick(ready)).all)) / 60 };
}

const measured = LEVELS.map((level) => ({ level, long: exploring(level, 480), short: exploring(level, 120), work: professions(level), order: orders(level), poster: e.wantedGold(newestArea(level, content), content, level) }));
const { marks, log } = play(GLADE['dwie minuty dziennie'], 120, 740);
for (const [name, p] of Object.entries(PLAYERS)) {
  const rows = measured.map((one) => ({ ...one, income: p.explore * one.long.hour + p.work * one.work.mix + p.posters * one.poster + p.orders * one.order.usual * 0.4, size: sizes(one, p) }));
  console.log(`\nGracz ${name}: ${rows.map((one) => `poziom ${one.level}: ${Math.round(one.income)} złota dziennie`).join(', ')}`);
  for (const { id } of content.brotherhoodPlace.oak.leaves) if (rows[0].size[id] !== undefined) console.log(content.brotherhoodWords.leaves[id].name.padEnd(26), rows.map((one) => `${((100 * one.size[id]) / one.income).toFixed(1)}%`.padStart(8)).join(''));
  for (const [month, day] of [[3, 90], [6, 180], [12, 365], [24, 730]]) console.log(`Po ${String(month).padStart(2)} mies.`, rows.map((one) => { const { best, random } = together(marks[day - 1], one.size); const goods = one.level === 120 ? ` i towar polany ${((100 * worthOf(log.slice(day - 30, day))) / one.income).toFixed(1)}%` : ''; return `poz. ${one.level}: ${best.count} przywilejów, najlepiej ${((100 * best.all) / one.income).toFixed(0)}%, losowo ${((100 * random) / one.income).toFixed(0)}%${goods}`; }).join(' | '));
}
