// What the thirty privileges of the brotherhoods' oak (data/brotherhood-place.json, `oak.leaves`) are worth to a player, and what they come to
// together with the glade's goods as the months go by; and all thirty of the oak in the Osada (settlement-oak.js in the engine). Run anew
// whenever the balance or a privilege changes:
//   node tools/brotherhood-oak-worth.mjs [levels] [explorations of a class]      e.g. 50,120,300 20
//
// The gold and the goods of explorations come from the game's engine (tools/difficulty-sim.mjs, its realistic players), the orders and the
// Professions from their own rules, the pace of the oak from tools/brotherhood-place-sim.mjs. ASSUMED, not measured: the hours of a player's day
// and their mix of Professions (PLAYERS), that every twentieth exploration is lost, that a mini-game is missed once (Czwarta próba) and that an
// upgraded item is sold every four days (Zwrot za ulepszenia). Goods count at the residents' prices, not the Targowisko's.
//
// First it says how fast the acorns ripen in the Osada (DEEDS), which needs none of the explorations: `node tools/brotherhood-oak-worth.mjs tempo`
// says only that. ASSUMED there: how much of the Tablica, the gifts and the trade each player does in a day.
import * as e from '../src/engine/index.js';
import { companionsOf, newestArea, playerOf, roadKit, withArea } from './difficulty-sim.mjs';
import { lootFlow } from './loot-flow.mjs';
import { PLAYERS as GLADE, play, worthOf } from './brotherhood-place-sim.mjs';
import { loadData } from './validate-data.mjs';

const content = e.buildContent(loadData());
const ONLY_PACE = process.argv[2] === 'tempo';
const LEVELS = (ONLY_PACE ? '50' : (process.argv[2] ?? '50,120,300')).split(',').map(Number);
const HUNTS = Number(process.argv[3] ?? 20);
const SCRAP = 1.6; // the Skup złomu at its top
const price = (kind, key) => e.goodPrice({ kind, key }, content) * SCRAP;
const PLAYERS = { spokojny: { explore: 8, work: 20, orders: 0.8, quick: 20 / 60, crafts: 0.6, posters: 0.4 }, aktywny: { explore: 11, work: 26, orders: 2.6, quick: 55 / 60, crafts: 1.5, posters: 1.3 } };
const sum = (list) => list.reduce((all, one) => all + one, 0);

// What ripens the acorns in a day: the usual orders and the posters of the players above, one who does everything the Osada has besides; the
// day's and the week's order (1: every one), the gifts with the points of a usual one, and the points of trade.
const DEEDS = {
  spokojny: { orders: PLAYERS.spokojny.orders, posters: PLAYERS.spokojny.posters, daily: 0.7, weekly: 0.5, gifts: 2, gift: 12, trade: 8 },
  aktywny: { orders: PLAYERS.aktywny.orders, posters: PLAYERS.aktywny.posters, daily: 1, weekly: 1, gifts: 6, gift: 18, trade: 25 },
  'robi wszystko': { orders: (content.settlement.orders.open * 24 * 60) / content.settlement.orders.refillMinutes, posters: content.settlement.wanted.places + 1, daily: 1, weekly: 1, gifts: 10, gift: 20, trade: 60 },
};
{
  const { orders, wanted, oak } = content.settlement;
  const usual = orders.reputation * (1 + orders.pair.chance * (orders.pair.reputation - 1));
  const all = e.oakPrivileges(content).length;
  for (const [name, p] of Object.entries(DEEDS)) {
    const drops = { zlecenia: e.worthDrops(p.orders * usual, content), 'zlecenie dnia': e.worthDrops(p.daily * orders.reputation, content), 'zlecenie tygodnia': e.worthDrops((p.weekly * orders.weekly.reputation) / 7, content), 'listy gończe': e.worthDrops(p.posters * wanted.reputation, content), podarunki: e.relationDrops(p.gifts * p.gift, content), handel: e.relationDrops(p.trade, content) };
    const day = sum(Object.values(drops));
    console.log(`Żołądź, ${name}: co ${(oak.acorn / day).toFixed(1)} dnia (${Object.entries(drops).map(([what, count]) => `${what} ${((100 * count) / oak.acorn).toFixed(0)}%`).join(', ')}); ${all} przywilejów w ${Math.ceil((all * oak.acorn) / day)} dni, a z ${oak.bonus.at(-1)} żołędziami za dawną akceptację w ${Math.ceil(((all - oak.bonus.at(-1)) * oak.acorn) / day)}`);
  }
  if (ONLY_PACE) process.exit(0);
}

// An hour of explorations at a level, the shares of its gold, materials and items.
function exploring(level, minutes, more = {}) {
  const area = newestArea(level, content);
  const local = withArea(area, content);
  const out = { gold: 0, materials: 0, items: 0, elites: 0, best: 0, lost: 0 };
  for (const cls of content.classes) for (let i = 0; i < HUNTS; i += 1) {
    const one = playerOf('realistic', cls.id, level, local, i % 4);
    const { maxHp: hp } = e.playerCombatant({ character: one.character, equipped: one.equipped, name: 'S', area }, local);
    const hunt = e.simulateHunt({ character: one.character, equipped: one.equipped, hp, name: 'S', areaId: area.id, minutes, seed: `oak:${cls.id}:${level}:${minutes}:${i}`, companions: companionsOf(one.plan, level, i, local), ...roadKit(one.plan, area, minutes, local), ...more }, local);
    if (hunt.result !== 'success') { out.lost += 1; continue; }
    out.gold += hunt.gold;
    out.materials += sum(Object.entries(hunt.materials ?? {}).map(([key, count]) => price('material', key) * count));
    out.items += sum((hunt.items ?? []).map((item) => e.sellPrice(item, local, SCRAP - 1)));
    out.elites += hunt.fights.filter((fight) => fight.elite).length;
    // The most the parts of one of its items are worth (Podwójna rozbiórka).
    out.best += Math.max(0, ...(hunt.items ?? []).map((item) => e.salvageYield(item, local)).filter(Boolean).map(({ partId, count }) => count * e.partPrice(partId, e.shopBuilding(content).maxLevel ?? 10, content)));
  }
  const hours = (content.classes.length * HUNTS * minutes) / 60;
  return { ...Object.fromEntries(['gold', 'materials', 'items', 'elites'].map((key) => [key, out[key] / hours])), hour: (out.gold + out.materials + out.items) / hours, best: out.best / Math.max(1, content.classes.length * HUNTS - out.lost), lost: out.lost / (content.classes.length * HUNTS) };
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

// The second dish, one portion with no gold or XP: what its materials add in an hour less its price (its cards, chests and rarer items left out).
const sideDish = (level, materials) =>
  Math.max(0, ...content.dishes.filter((dish) => dish.level <= Math.min(level, 200) && e.sideDish(dish)).map((dish) => (sum(dish.bonuses.filter((bonus) => bonus.kind === 'materials').map((bonus) => bonus.value)) * materials) / 100 - price('dish', dish.id) / 4));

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
// The mean of what `weights` draw, by the gold each is worth.
const drawn = (weights, worth) => sum(Object.entries(weights).map(([id, weight]) => weight * worth(id))) / sum(Object.values(weights));
const { parts: PARTS, gems: GEMS } = content.oak;
const OSADA = e.oakPrivileges(content);
const power = Object.fromEntries([...content.oak.leaves, ...OSADA].map((leaf) => [leaf.id, leaf.power]));
const somePart = drawn(PARTS, (id) => e.partPrice(id, e.shopBuilding(content).maxLevel ?? 10, content));

// The gold a day of each privilege by its id; those left out bring no goods.
function sizes({ level, long, short, marked, hunted, work, order }, p) {
  const weapon = Object.values(content.basesById).find((base) => base.slot === 'weapon');
  const craft = e.craftParts(weapon, level, content) * 0.7 * part('rare');
  const upgrade = sum([1, 2, 3, 4, 5].map((step) => e.itemUpgradeCost({ level, rarity: 'epic' }, step, content).gold));
  return {
    'sixth-hunt': p.quick * short.hour,
    'saved-loot': 0.05 * power['saved-loot'] * p.explore * long.hour,
    // Eight hours a day where the elite and the champion come twice as often, but no more than the mug that tells the same place costs.
    'elite-mark': Math.min(e.mugCost(level, content), 8 * Math.max(0, marked.hour - long.hour)),
    'big-game': p.explore * Math.max(0, hunted.hour - long.hour),
    // All the gold of +1 to +5 instead of half of it (balance.upgrades.sellRefund).
    'gold-back': ((1 - content.balance.upgrades.sellRefund) * upgrade) / 4,
    'double-scrap': long.best,
    'thrifty-smith': power['thrifty-smith'] * p.crafts * craft,
    'second-copy': power['second-copy'] * p.crafts * craft,
    'weekly-gem': drawn(GEMS, (id) => price('mineral', id)) / 7,
    'more-beds': (0.4 * work.crops * p.work) / work.plots,
    'second-herb': greenhouse(level) * power['second-herb'],
    'favourite-herb': p.work * 0.15 * work.herbs * power['favourite-herb'],
    'two-blessings': (p.explore * long.gold * 0.1 * 0.9) / 7,
    'two-meals': p.explore * sideDish(level, long.materials),
    'hearty-meal': (p.explore * goldDish(level, long.gold).cost) / 2,
    'fourth-order': (p.orders / 3) * order.usual * 0.4,
    'generous-client': power['generous-client'] * p.orders * order.usual,
    'second-weekly': (order.week * 0.4) / 7,
    'elite-parts': p.explore * long.elites * power['elite-parts'] * somePart,
    shortcut: (power.shortcut / 60) * long.hour,
    'full-bags': (long.materials * 8 * 1.3) / 2,
    'fourth-try': 0.06 * p.work * work.mix,
    'order-parts': p.orders * power['order-parts'] * somePart,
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

const measured = LEVELS.map((level) => ({ level, long: exploring(level, 480), short: exploring(level, 120), marked: exploring(level, 480, { rumor: content.settlement.tavern.rumor.factor }), hunted: exploring(level, 480, { rareMore: power['big-game'] }), work: professions(level), order: orders(level), poster: e.wantedGold(newestArea(level, content), content, level) }));
const { marks, log } = play(GLADE['dwie minuty dziennie'], 120, 740);
for (const [name, p] of Object.entries(PLAYERS)) {
  const rows = measured.map((one) => ({ ...one, income: p.explore * one.long.hour + p.work * one.work.mix + p.posters * one.poster + p.orders * one.order.usual * 0.4, size: sizes(one, p) }));
  console.log(`\nGracz ${name}: ${rows.map((one) => `poziom ${one.level}: ${Math.round(one.income)} złota dziennie`).join(', ')}`);
  for (const { id, name: privilege } of OSADA) if (rows[0].size[id] !== undefined) console.log(privilege.padEnd(26), rows.map((one) => `${((100 * one.size[id]) / one.income).toFixed(1)}%`.padStart(8)).join(''));
  console.log(`${'Razem w Osadzie'.padEnd(26)} ${rows.map((one) => `${((100 * sum(OSADA.map(({ id }) => one.size[id] ?? 0))) / one.income).toFixed(0)}%`.padStart(8)).join('')}`);
  for (const [month, day] of [[3, 90], [6, 180], [12, 365], [24, 730]]) console.log(`Na polanie po ${String(month).padStart(2)} mies.`, rows.map((one) => { const { best, random } = together(marks[day - 1], one.size); const goods = one.level === 120 ? ` i towar polany ${((100 * worthOf(log.slice(day - 30, day))) / one.income).toFixed(1)}%` : ''; return `poz. ${one.level}: ${best.count} przywilejów, najlepiej ${((100 * best.all) / one.income).toFixed(0)}%, losowo ${((100 * random) / one.income).toFixed(0)}%${goods}`; }).join(' | '));
}

// The goods by rarity the privileges add in a day to a typical active player's, against all that flows to them (tools/loot-flow.mjs): every
// privilege that gives goods taken, the explorations' of eight hours' first in the day.
const RARITIES = content.rarities.map((one) => one.id);
const spread = (weights, rarityOf, count) => {
  const all = sum(Object.values(weights));
  const out = {};
  for (const [id, weight] of Object.entries(weights)) out[rarityOf(id)] = (out[rarityOf(id)] ?? 0) + (count * weight) / all;
  return out;
};
const add = (...lists) => Object.fromEntries(RARITIES.map((rarity) => [rarity, sum(lists.map((one) => one[rarity] ?? 0))]));
console.log('\nTowar z przywilejów na dobę i jaka to część wszystkiego, co dostaje aktywny gracz:');
for (const one of measured) {
  const { sources } = lootFlow(one.level, content);
  const total = (kind) => add(...Object.values(sources).map((source) => source[kind] ?? {}));
  const { explore, quick, orders: handed } = { ...PLAYERS.aktywny };
  const explored = sources.explore.materials;
  const best = RARITIES.find((rarity) => rarity === 'epic');
  const more = {
    materials: add(Object.fromEntries(Object.entries(explored).map(([rarity, count]) => [rarity, ((count * 8) / 16) * power['full-bags']])), Object.fromEntries(Object.entries(explored).map(([rarity, count]) => [rarity, (count / 16) * (power.shortcut / 60 + quick)]))),
    parts: add(spread(PARTS, (id) => content.partsById[id].rarity, power['elite-parts'] * one.long.elites * explore + power['order-parts'] * handed), { [best]: e.salvageYield({ base: 'broadsword', slot: 'weapon', level: one.level, rarity: best }, content).count }),
    items: add(spread(content.brotherhoodPlace.oak.goods, (id) => id, 1 / 7), Object.fromEntries(Object.entries(sources.explore.items).map(([rarity, count]) => [rarity, (count / 16) * (power.shortcut / 60 + quick)]))),
    gems: spread(GEMS, (id) => content.mineralsById[id].rarity, 2 / 7),
  };
  console.log(`poziom ${one.level}`);
  for (const kind of ['materials', 'parts', 'items', 'gems']) {
    const all = total(kind);
    console.log(`  ${kind.padEnd(10)}`, RARITIES.filter((rarity) => more[kind][rarity] > 0).map((rarity) => `${rarity} +${more[kind][rarity].toFixed(more[kind][rarity] < 1 ? 3 : 1)}${all[rarity] > 0 ? ` (${((100 * more[kind][rarity]) / all[rarity]).toFixed(0)}%)` : ''}`).join(', '));
  }
}

// How much faster the levels go with the privileges that bring XP, all of them taken: the hours of explorations Krótsza droga and Szóste
// polowanie add to a day, and a day a week with the XP blessing for a player who chooses the gold's on the others.
for (const [name, p] of Object.entries(PLAYERS)) {
  const hours = p.explore + content.balance.quickHunt.count * p.quick;
  const more = [power.shortcut / 60 / hours, p.quick / hours, (0.1 * p.explore) / hours / 7];
  console.log(`\nDoświadczenie z eksploracji, gracz ${name}: Krótsza droga +${(100 * more[0]).toFixed(1)}%, Szóste polowanie +${(100 * more[1]).toFixed(1)}%, Trzy błogosławieństwa +${(100 * more[2]).toFixed(1)}%, razem +${(100 * sum(more)).toFixed(1)}%`);
}
