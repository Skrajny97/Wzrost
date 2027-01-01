// What the Koło Fortuny is worth to the characters as they are (a player on
// Discord, 1.01.2027: „Aktualnie koło fortuny nie ma sensu w mid i late
// gamie”; the author: „koło fortuny najpierw do zaproponowania”), by levels:
//   play    who opened the Salon today, who took the free spin, who won more
//           than it can give and so paid, which tiers the prizes won are of,
//           and from that about how many spins were paid and how high; what
//           lies in the purses, who buys Punkty Czasu at the Pustelnik's, the
//           Loteria's tickets and what items went for on the Targowisko,
//           those of the best Ranga apart from older ones;
//   stocks  what they have put by of what a prize could be (the camp's
//           resources, materials, parts, scrolls, gems, packs of cards), which
//           gems their Jubilerstwo sets, who has the Rdzeń open and how many
//           Odłamki Rdzenia it still takes, and what goods go for on the
//           Targowisko;
//   market  what the goods a pool holds or might hold go for on the Targowisko,
//           sold over three, six and twelve weeks and asked for now: the
//           materials from legendary up, the potions and the dishes of the
//           levels the goods are for;
//   worn    what the characters wear: rarity, level against their own, Ranga,
//           upgrades, stars, „Jakość”, and the weakest place of each;
//   prizes  how often a prize is better than what is worn in its place, as the
//           game compares since 0.8.121 (without upgrades and gems) and as it
//           would be put on at once: the prizes of today, and the same prizes
//           changed one thing at a time (rarity, Ranga, „Jakość”, level, the
//           place they are for), for the proposal;
//   offer   the same of the pools as they are drawn today and as the proposal
//           (tools/proposals/wheel.mjs) would draw them, by their tiers.
// Only the characters seen in the last week. Takes nothing but SELECT. The
// repository and its logs are public, so it prints no name, no id, no guild
// and nothing of one player: counts from LEAST on ("<3" below), shares and
// medians over at least LEAST characters. An error is told by its place in the
// code alone. Run by .github/workflows/evening-census.yml (what: wheel), on
// the game's own code of the day; `--file <sqlite>` on a local database (a
// test of the tool itself).
//
//   node tools/wheel-census.mjs [--part play|stocks|market|worn|prizes|offer|all] [--days 7] [--most 160]

import * as engine from '../src/engine/index.js';
import { coreOf, engineCharacter } from '../src/server/characters.js';
import { proposedPrizes, weakestPlaces } from './proposals/wheel.mjs';
import { typicalClassLevel } from './simulate.mjs';
import { content, openDatabase } from './summoners-census.mjs';

const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const HOUR = 3600000;
const DAY = 24 * HOUR;
const LEAST = 3;
const PART = option('part', 'all');
const DAYS = Number(option('days', 7));
const MOST = Number(option('most', 160));
const BANDS = [[25, 59], [60, 99], [100, 149], [150, 199], [200, 249], [250, 9999]];
const nameOf = ([from, to]) => (to > 999 ? `od ${from}` : `${from}–${to}`);

// ---- Words and sums ----

const few = (n) => (n > 0 && n < LEAST ? `<${LEAST}` : String(n));
const at = (list, part) => [...list].sort((a, b) => a - b)[Math.round(part * (list.length - 1))];
const sum = (list, of = (one) => one) => list.reduce((total, one) => total + of(one), 0);
const mean = (list) => (list.length > 0 ? sum(list) / list.length : 0);
const pct = (some, whole, digits = 0) => (whole > 0 ? `${((100 * some) / whole).toFixed(digits).replace('.', ',')}%` : '-');
const whole = (value) => Math.round(value).toLocaleString('pl-PL').replaceAll(' ', ' ');
// The quarter, the middle and three quarters; the middle alone of a small group.
const spread = (list, tell = whole) => (list.length < LEAST ? '-' : list.length < 8 ? `połowa ${tell(at(list, 0.5))}` : `${[0.25, 0.5, 0.75].map((part) => tell(at(list, part))).join(' / ')}`);
// Of people: the share with its count, neither it nor the rest of them smaller
// than LEAST.
const people = (some, all) => (some > 0 && some < LEAST ? `<${LEAST}` : all - some > 0 && all - some < LEAST ? `wszyscy poza <${LEAST}` : `${some} (${pct(some, all)})`);

const select = await openDatabase();
const now = Number(option('now', Date.now()));
const today = engine.casinoDay(now, content);
const wheel = content.settlement.casino.wheel;
const RARITIES = content.rarities.map((rarity) => rarity.id);
const rarityName = (id) => content.raritiesById[id].name;

// ---- Who plays ----

async function play() {
  const rows = await select(
    `SELECT level, class_level, gold, time_points, seen_at, json_extract(settlement, '$.casino') AS casino, json_extract(settlement, '$.timePoints') AS bought FROM characters WHERE role IN ('player', 'aside') AND level >= 20 AND seen_at > ?`,
    [now - DAYS * DAY],
  );
  const list = rows.map((row) => {
    const casino = JSON.parse(row.casino ?? 'null');
    const bought = JSON.parse(row.bought ?? 'null');
    return { bought: bought?.day === today.key ? bought.count : 0, boughtOnce: Boolean(bought), level: row.level, gold: row.gold, time: row.time_points, seen: row.seen_at, day: casino?.day ?? null, free: casino?.free === true, won: Array.isArray(casino?.won) ? casino.won : [], basis: casino?.basis ?? null };
  });
  const yesterday = engine.casinoDay(today.startsAt - 1, content).key;
  const hours = ((now - today.startsAt) / HOUR).toFixed(1).replace('.', ',');
  console.log(`== Kto kręci Kołem (postacie widziane w ${DAYS} dni: ${list.length}; dzisiejsza doba Koła trwa od ${hours} h)`);
  const tierAt = [...wheel.tiers].reverse().flatMap((tier) => Array.from({ length: tier.count }, () => tier.id));
  const tiers = wheel.tiers.map((tier) => tier.id);
  // The paid spins and how high they were, from the tiers of the prizes won:
  // each spin stops on a tier at its chance, which goes evenly from the lowest
  // stake to the highest, so what the free spins bring on average is taken off
  // and the rest tells how many spins were paid and at what place of the scale.
  const fitted = (ones) => {
    const free = ones.filter((one) => one.free).length;
    const got = Object.fromEntries(tiers.map((id) => [id, 0]));
    for (const one of ones) for (const place of one.won) got[tierAt[place]] += 1;
    const chance = (id, q) => {
      const tier = wheel.tiers.find((one) => one.id === id);
      return tier.low + (tier.high - tier.low) * q;
    };
    let best = null;
    for (let q = 0; q <= 1.0001; q += 0.05) {
      for (let n = 0; n <= 12000; n += n < 200 ? 5 : n < 2000 ? 20 : 100) {
        // Poisson, each tier by itself.
        let score = 0;
        for (const id of tiers) {
          const expected = free * chance(id, 0) + n * chance(id, q);
          score += got[id] * Math.log(Math.max(1e-9, expected)) - expected;
        }
        if (!best || score > best.score) best = { score, n, q };
      }
    }
    return { free, got, ...best };
  };
  const told = (ones, title) => {
    if (ones.length < LEAST) {
      console.log(`  ${title}: ${few(ones.length)} postaci`);
      return;
    }
    const freed = ones.filter((one) => one.free);
    const payers = ones.filter((one) => one.won.length > (one.free ? 1 : 0));
    const winners = ones.filter((one) => one.won.length > 0);
    const { got, n, q } = fitted(ones);
    console.log(
      `  ${title}: ${ones.length} postaci; darmowe zakręcenie wzięło ${people(freed.length, ones.length)}; cokolwiek wygrało ${people(winners.length, ones.length)}; więcej, niż daje darmowe, czyli na pewno płaciło ${people(payers.length, ones.length)}; ` +
        `wygrane nagrody: ${tiers.map((id) => `${wheel.tiers.find((one) => one.id === id).name.toLowerCase()} ${few(got[id])}`).join(', ')}; na tej podstawie płatnych zakręceń około ${payers.length < LEAST ? '-' : n}, na skali stawek od 0 do 1 około ${payers.length < LEAST ? '-' : q.toFixed(2)}`,
    );
    if (payers.length >= LEAST) console.log(`      kto płacił, wygrał nagród: ${spread(payers.map((one) => one.won.length))}; wygrało co najmniej pięć ${people(payers.filter((one) => one.won.length >= 5).length, payers.length)}; świetną dziś ma ${people(payers.filter((one) => one.won.includes(0)).length, payers.length)}`);
  };
  for (const band of BANDS) {
    const own = list.filter((one) => one.level >= band[0] && one.level <= band[1]);
    console.log('');
    if (own.length < LEAST) {
      console.log(`poziomy ${nameOf(band)}: ${few(own.length)} postaci`);
      continue;
    }
    const here = own.filter((one) => one.seen >= today.startsAt);
    console.log(`poziomy ${nameOf(band)}: ${own.length} postaci, dziś w grze ${few(here.length)}; w sakiewce (ćwierć / połowa / trzy czwarte) ${spread(own.map((one) => one.gold))} zł; Punkty Czasu ${spread(own.map((one) => one.time))}`);
    const stakes = own.map((one) => engine.wheelStakes(one.basis?.level ?? one.level, one.basis?.sellBonus ?? 0, content));
    console.log(`  stawki: najniższa ${spread(stakes.map((one) => one[0]))} zł, najwyższa ${spread(stakes.map((one) => one.at(-1)))} zł; godzina wypraw ${spread(own.map((one) => engine.exploringHourGold(one.level, content)))} zł`);
    told(own.filter((one) => one.day === today.key), `Salon otwarty dziś (${pct(own.filter((one) => one.day === today.key).length, here.length)} z tych, którzy dziś grali)`);
    told(own.filter((one) => one.day !== null && one.day >= yesterday && one.day !== today.key), 'ostatni raz wczoraj');
    told(own.filter((one) => one.day !== null && one.day < yesterday), 'ostatni raz dawniej');
    console.log(`  nigdy albo zapis bez Koła: ${people(own.filter((one) => one.day === null).length, own.length)}`);
    // Who buys Punkty Czasu at the Pustelnik's, whom the Wheel's would compete with.
    const buyers = own.filter((one) => one.bought > 0);
    console.log(`  Punkty Czasu u Pustelnika: dziś kupiło ${people(buyers.length, own.length)}${buyers.length >= LEAST ? `, sztuk ${spread(buyers.map((one) => one.bought))}` : ''}; kiedykolwiek ${people(own.filter((one) => one.boughtOnce).length, own.length)}`);
  }

  const draws = await select('SELECT day, tickets FROM lottery_draws ORDER BY day DESC LIMIT 14');
  if (draws.length > 0) console.log(`\n== Loteria, ostatnie ${draws.length} losowań: losów dziennie ${spread(draws.map((one) => one.tickets))}, pula ${spread(draws.map((one) => engine.lotteryPot(one.tickets, content)))} zł`);

  // What an item without anything put into it went for, sold outright or at
  // auction, by its rarity and level, in gold and in hours of exploring there.
  const stepsBelow = ({ base, level }) => {
    const own = content.bases.find((one) => one.id === base);
    if (!own) return 99;
    const reach = typicalClassLevel(level, content);
    return content.bases.filter((one) => engine.baseFamily(one) === engine.baseFamily(own) && (one.classLevel ?? 1) > (own.classLevel ?? 1) && (one.classLevel ?? 1) <= reach).length;
  };
  const sold = await select(
    `SELECT json_extract(item, '$.rarity') AS rarity, json_extract(item, '$.level') AS level, json_extract(item, '$.base') AS base, COALESCE(json_extract(item, '$.upgrade'), 0) AS upgrade, COALESCE(json_extract(item, '$.stars'), 0) AS stars, bid, seller_id AS seller
     FROM market_offers WHERE state = 'sold' AND kind = 'item' AND bid IS NOT NULL AND settled_at > ?`,
    [now - 21 * DAY],
  );
  console.log(`\n== Targowisko, przedmioty sprzedane w 21 dni: ${sold.length}; bez ulepszeń, według poziomu przedmiotu`);
  for (const band of BANDS) {
    for (const rarity of ['unique', 'epic', 'legendary', 'mythic', 'divine']) {
      const own = sold.filter((one) => one.rarity === rarity && one.level >= band[0] && one.level <= band[1] && !one.upgrade && !one.stars);
      const sellers = new Set(own.map((one) => one.seller)).size;
      if (own.length === 0) continue;
      console.log(`  ${nameOf(band)} ${rarityName(rarity)}: ${sellers < LEAST ? `<${LEAST} sprzedających` : `${own.length} sztuk, ${spread(own.map((one) => one.bid))} zł, czyli godzin wypraw ${spread(own.map((one) => one.bid / engine.exploringHourGold(one.level, content)), (value) => value.toFixed(1).replace('.', ','))}`}`);
      if (sellers < LEAST || !['epic', 'legendary', 'mythic'].includes(rarity)) continue;
      // The best Ranga a character of the item's level would wear, or the one under it, and older ones.
      const late = own.filter((one) => stepsBelow(one) <= 1);
      const older = own.filter((one) => stepsBelow(one) > 1);
      const told = (list) => (list.length === 0 ? 'żaden' : new Set(list.map((one) => one.seller)).size < LEAST ? `<${LEAST} sprzedających` : `${list.length} sztuk, ${spread(list.map((one) => one.bid))} zł`);
      console.log(`      w najwyższej Randze tego poziomu albo jedną niżej: ${told(late)}; w starszej: ${told(older)}`);
    }
  }
}

// ---- What they have put by ----

// The Odłamki an Artefakt takes from where it is to its last upgrade.
function shardsToTop(artifact) {
  let all = 0;
  for (let one = artifact, cost; (cost = engine.artifactUpgradeCost(one, content)) !== null; one = { ...one, upgrade: (one.upgrade ?? 0) + 1 }) all += cost;
  return all;
}

async function stocks() {
  const rows = await select(
    `SELECT level, resources, materials, parts, minerals, scrolls, steady_scrolls, oblivion_scrolls, card_packs, time_points, professions, core FROM characters WHERE role IN ('player', 'aside') AND level >= ? AND seen_at > ?`,
    [BANDS[0][0], now - DAYS * DAY],
  );
  const holders = rows.map((row) => ({ ...row, resources: JSON.parse(row.resources ?? '{}'), materials: JSON.parse(row.materials ?? '{}'), parts: JSON.parse(row.parts ?? '{}'), minerals: JSON.parse(row.minerals ?? '{}') }));
  const ofRarity = (held, rarity) => sum(Object.entries(held).filter(([key]) => (key.includes(':') ? key.split(':').at(-1) : null) === rarity).map(([, count]) => count));
  console.log(`\n== Co mają w zapasie (ćwierć / połowa / trzy czwarte postaci)`);
  for (const band of BANDS) {
    const own = holders.filter((one) => one.level >= band[0] && one.level <= band[1]);
    console.log('');
    if (own.length < LEAST) {
      console.log(`poziomy ${nameOf(band)}: ${few(own.length)} postaci`);
      continue;
    }
    console.log(`poziomy ${nameOf(band)}: ${own.length} postaci`);
    console.log(`  zasoby obozu: ${content.resources.map((one) => `${one.name.toLowerCase()} ${spread(own.map((row) => row.resources[one.id] ?? 0))}`).join('; ')}; nagroda Koła to ${spread(own.map((row) => wheel.resourcePerLevel * row.level))} sztuk`);
    console.log(`  materiały: ${RARITIES.map((id) => `${rarityName(id)} ${spread(own.map((row) => ofRarity(row.materials, id)))}`).join('; ')}`);
    console.log(`  części: ${RARITIES.map((id) => `${rarityName(id)} ${spread(own.map((row) => row.parts[content.partsByRarity[id].id] ?? 0))}`).join('; ')}`);
    console.log(`  kamienie: ${content.minerals.filter((one) => one.kind === 'gem').map((one) => `${one.name.toLowerCase()} ${spread(own.map((row) => row.minerals[one.id] ?? 0))}`).join('; ')}`);
    console.log(`  zwoje: ochronny ${spread(own.map((row) => row.scrolls ?? 0))}; utrwalenia ${spread(own.map((row) => row.steady_scrolls ?? 0))}; niepamięci ${spread(own.map((row) => row.oblivion_scrolls ?? 0))}; pakiety kart ${spread(own.map((row) => row.card_packs ?? 0))}; Punkty Czasu ${spread(own.map((row) => row.time_points ?? 0))}`);
    const setters = own.map((row) => JSON.parse(row.professions ?? '{}').jewelcrafting?.level ?? 0);
    console.log(`  Jubilerstwo: poziom ${spread(setters)}; oprawi ${content.minerals.filter((one) => one.kind === 'gem' && one.level >= 15).map((one) => `${one.name.toLowerCase()} ${people(setters.filter((level) => level >= one.level).length, own.length)}`).join(', ')}`);
    const cores = own.map((row) => coreOf(row)).filter((core) => core.open);
    console.log(`  Rdzeń otwarty: ${people(cores.length, own.length)}${cores.length < LEAST ? '' : `; Odłamki Rdzenia w zapasie ${spread(cores.map((core) => core.shards))}; wchłonięte Artefakty ${spread(cores.map((core) => core.absorbed.length))}, ich ulepszenie ${spread(cores.flatMap((core) => core.absorbed.map((one) => one.upgrade ?? 0)))}; do +10 na wszystkich brakuje Odłamków ${spread(cores.map((core) => Math.max(0, sum(core.absorbed, shardsToTop) - core.shards)))}`}`);
  }
  // A piece of each good sold on the Targowisko lately: the middle of the
  // prices by the pieces sold, of at least LEAST sellers.
  const sold = await select(
    `SELECT kind, good, count, takings, bid, seller_id AS seller FROM market_offers WHERE state = 'sold' AND kind <> 'item' AND good IS NOT NULL AND settled_at > ?`,
    [now - 21 * DAY],
  );
  const goods = new Map();
  for (const one of sold) {
    const price = (one.takings || one.bid || 0) / Math.max(1, one.count);
    if (!(price > 0)) continue;
    const id = `${one.kind} ${one.good}`;
    goods.set(id, [...(goods.get(id) ?? []), { price, count: one.count, seller: one.seller }]);
  }
  console.log(`\n== Targowisko, towary sprzedane w 21 dni (sztuka: ćwierć / połowa / trzy czwarte ofert)`);
  for (const [id, list] of [...goods].sort(([a], [b]) => a.localeCompare(b))) {
    if (new Set(list.map((one) => one.seller)).size < LEAST) continue;
    console.log(`  ${id}: ${list.length} ofert, ${whole(sum(list, (one) => one.count))} sztuk, ${spread(list.map((one) => one.price), (value) => (value < 10 ? value.toFixed(1).replace('.', ',') : whole(value)))} zł`);
  }
}

// ---- What the pool's goods go for ----

// By the piece, each offer as many times as it had pieces: an offer that sold
// a hundred tells more of the price than one that sold one.
const byPiece = (list) => list.flatMap(({ price, count }) => Array.from({ length: Math.min(count, 2000) }, () => price));
async function market() {
  const wanted = new Map([
    ...['legendary', 'mythic', 'divine'].map((id) => [`material material:${id}`, `materiał ${rarityName(id)}`]),
    ...content.potions.filter((one) => one.level >= 36).map((one) => [`potion ${one.id}`, `${one.name} (od ${one.level}.)`]),
    ...content.dishes.filter((one) => one.level >= 50).map((one) => [`pantry ${one.id}`, `${one.name} (od ${one.level}.)`]),
  ]);
  const rows = await select(
    `SELECT kind, good, state, count, takings, bid, bidder_id AS buyer, seller_id AS seller, piece_price AS piece, listed, start_price AS start, buy_now AS now_price, settled_at AS at FROM market_offers
     WHERE kind IN ('material', 'potion', 'pantry') AND good IS NOT NULL AND (state = 'open' OR (state = 'sold' AND settled_at > ?))`,
    [now - 84 * DAY],
  );
  console.log('\n== Targowisko: co leży albo mogłoby leżeć w puli (sztuka, liczona tyle razy, ile sztuk poszło)');
  for (const [id, name] of wanted) {
    const own = rows.filter((one) => `${one.kind} ${one.good}` === id);
    const parts = [21, 42, 84].map((days) => {
      const sold = own
        .filter((one) => one.state === 'sold' && one.at > now - days * DAY)
        .map((one) => ({ price: (one.takings || one.bid || 0) / Math.max(1, one.count), count: one.count, seller: one.seller, buyer: one.buyer }))
        .filter((one) => one.price > 0);
      const sellers = new Set(sold.map((one) => one.seller)).size;
      if (sold.length === 0) return `${days} dni: nic`;
      if (sellers < LEAST) return `${days} dni: <${LEAST} sprzedających`;
      const pieces = byPiece(sold);
      return `${days} dni: ${sold.length} ofert, ${sellers} sprzedających, ${whole(pieces.length)} szt., ${spread(pieces)} zł (oferty ${spread(sold.map((one) => one.price))})`;
    });
    const open = own.filter((one) => one.state === 'open').map((one) => ({ price: one.piece ?? (one.now_price ?? one.start) / Math.max(1, one.count), seller: one.seller }));
    const asked = open.length === 0 ? 'żadnej' : new Set(open.map((one) => one.seller)).size < LEAST ? `<${LEAST} sprzedających` : `${open.length}, ${spread(open.map((one) => one.price))} zł, trzecia najtańsza ${whole([...open].sort((a, b) => a.price - b.price)[2].price)} zł`;
    console.log(`  ${name}: ${parts.join('; ')}; otwarte oferty: ${asked}`);
  }
}

// ---- The characters with what they wear ----

async function readWearers() {
  const rows = await select(
    `SELECT id, class_id, level, xp, class_level, class_xp, points, bonus_points, position, appearance, skin, skills, evolution, professions, core, prefs, gold FROM characters WHERE role IN ('player', 'aside') AND level >= ? AND seen_at > ?`,
    [BANDS[0][0], now - DAYS * DAY],
  );
  const wearers = [];
  for (let start = 0; start < rows.length; start += 50) {
    const batch = rows.slice(start, start + 50);
    const worn = await select(`SELECT character_id AS c, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${batch.map(() => '?').join(', ')})`, batch.map((row) => row.id));
    for (const { id, gold, ...row } of batch) {
      const character = engineCharacter({ ...row, id: 0 });
      const key = engine.gearKey(character.classId, character.evolution, content);
      const equipped = worn
        .filter((item) => item.c === id)
        .map((item, index) => {
          const data = JSON.parse(item.data);
          return { id: index, equippedSlot: item.slot, ...(engine.regearItem(data, key, content) ?? data) };
        });
      if (equipped.length >= 6) wearers.push({ character, key, equipped, gold });
    }
  }
  return wearers;
}
const bandOf = (wearers, [from, to]) => wearers.filter((one) => one.character.level >= from && one.character.level <= to);

// The bases a gear key may wear in a slot, by family, each from the first
// Ranga to the last one the class level opens.
const ladders = new Map();
function laddersOf(key, classLevel, slot) {
  const id = `${key}|${classLevel}|${slot}`;
  if (!ladders.has(id)) {
    const families = content.bases.filter((base) => engine.baseFamily(base) === base.id && base.slot === slot && engine.canUse(base.id, key, content));
    ladders.set(
      id,
      families.map((first) => content.bases.filter((base) => engine.baseFamily(base) === first.id && (base.classLevel ?? 1) <= classLevel).sort((a, b) => (a.classLevel ?? 1) - (b.classLevel ?? 1))),
    );
  }
  return ladders.get(id);
}
const SLOTS = content.slots.filter((slot) => !slot.locked).map((slot) => slot.id);
const slotsOf = (one) => SLOTS.filter((slot) => laddersOf(one.key, one.character.classLevel, slot).length > 0);

// How many Rangi below the best it could wear an item's base is.
function behind(one, item) {
  for (const ladder of laddersOf(one.key, one.character.classLevel, item.slot)) {
    const place = ladder.findIndex((base) => base.id === item.base);
    if (place >= 0) return ladder.length - 1 - place;
  }
  return null;
}

// What an item's level and rarity make of it, whatever its „Jakość”: what its
// numbers go by (formulas.js, budget). The weakest place has the least of it.
const strength = (item) => engine.budget(item.level, content.raritiesById[item.rarity].budget, content.balance);

function worn(wearers) {
  console.log(`\n== Co noszą (${wearers.length} postaci z co najmniej sześcioma założonymi przedmiotami)`);
  for (const band of BANDS) {
    const own = bandOf(wearers, band);
    console.log('');
    if (own.length < LEAST) {
      console.log(`poziomy ${nameOf(band)}: ${few(own.length)} postaci`);
      continue;
    }
    const items = own.flatMap((one) => one.equipped.map((item) => ({ item, one })));
    const age = items.map(({ item, one }) => one.character.level - item.level);
    const rolls = items.map(({ item }) => engine.itemRoll(item, content)).filter((roll) => roll !== null);
    const rangi = items.map(({ item, one }) => behind(one, item)).filter((value) => value !== null);
    console.log(`poziomy ${nameOf(band)}: ${own.length} postaci, ${items.length} przedmiotów, poziom klasy ponad poziom postaci o ${spread(own.map((one) => one.character.classLevel - one.character.level))}`);
    console.log(`  rzadkość: ${RARITIES.map((id) => `${rarityName(id)} ${pct(items.filter(({ item }) => item.rarity === id).length, items.length)}`).join(', ')}`);
    console.log(`  poziomów pod postacią (ćwierć / połowa / trzy czwarte): ${spread(age)}; powyżej postaci ${pct(age.filter((value) => value < 0).length, age.length)}; przekute na poziom ${pct(items.filter(({ item }) => item.leveled).length, items.length)}, na rzadkość ${pct(items.filter(({ item }) => item.raised).length, items.length)}`);
    console.log(`  Ranga: najwyższa możliwa ${pct(rangi.filter((value) => value === 0).length, rangi.length)}, o jedną niżej ${pct(rangi.filter((value) => value === 1).length, rangi.length)}, jeszcze niżej ${pct(rangi.filter((value) => value > 1).length, rangi.length)}`);
    console.log(`  ulepszenie: ${spread(items.map(({ item }) => item.upgrade ?? 0))}, +7 i więcej ${pct(items.filter(({ item }) => (item.upgrade ?? 0) >= 7).length, items.length)}, +10 ${pct(items.filter(({ item }) => (item.upgrade ?? 0) >= 10).length, items.length)}; z gwiazdką ${pct(items.filter(({ item }) => (item.stars ?? 0) > 0).length, items.length)}; z kamieniem ${pct(items.filter(({ item }) => item.gem).length, items.length)}`);
    console.log(`  „Jakość”: ${spread(rolls.map((roll) => roll * 100), (value) => `${Math.round(value)}%`)}, 80% i więcej ${pct(rolls.filter((roll) => roll >= 0.8).length, rolls.length)}`);
    // The weakest place of each, and the whole set by its weakest and best.
    const weakest = own.map((one) => [...one.equipped].sort((a, b) => strength(a) - strength(b))[0]);
    const lowest = own.map((one, index) => one.character.level - weakest[index].level);
    console.log(`  najsłabsze miejsce każdej postaci: ${RARITIES.map((id) => [id, weakest.filter((item) => item.rarity === id).length]).filter(([, count]) => count > 0).map(([id, count]) => `${rarityName(id)} ${people(count, own.length)}`).join(', ')}; poziomów pod postacią ${spread(lowest)}; najstarszy przedmiot pod postacią o ${spread(own.map((one) => one.character.level - Math.min(...one.equipped.map((item) => item.level))))}`);
    console.log(`  postacie, które mają na sobie co najmniej jeden: mityczny ${people(own.filter((one) => one.equipped.some((item) => item.rarity === 'mythic')).length, own.length)}, boski ${people(own.filter((one) => one.equipped.some((item) => item.rarity === 'divine')).length, own.length)}; same co najmniej legendarne ${people(own.filter((one) => one.equipped.every((item) => RARITIES.indexOf(item.rarity) >= 4)).length, own.length)}, same co najmniej mityczne ${people(own.filter((one) => one.equipped.every((item) => RARITIES.indexOf(item.rarity) >= 5)).length, own.length)}`);
  }
}

// ---- The prizes beside what is worn ----

// A prize of `rarityId` for the character: as the Wheel draws it today when
// nothing is asked for, and else for one place (`slot`), of the best Ranga it
// may wear (`top`), of a „Jakość” of at least `least`, of the higher of its
// two levels (`high`).
function prizeFor(one, rng, { rarityId, slot = null, top = false, least = 0, high = false }) {
  const { character, key } = one;
  const level = high ? Math.max(character.level, character.classLevel) : character.level;
  if (!slot && !top && !least) return engine.randomItem(level, rng, content, { classId: key, maxClassLevel: character.classLevel, rarityId });
  const where = slot ?? rng.pick(slotsOf(one));
  const ladder = rng.pick(laddersOf(key, character.classLevel, where));
  const base = top ? ladder.at(-1) : rng.pick(ladder);
  const item = engine.generateItem({ baseId: base.id, level, rarityId }, rng, content);
  const roll = engine.itemRoll(item, content);
  return least > 0 && roll !== null && roll < least ? engine.withQuality(item, least + (1 - least) * rng.next(), content) : item;
}

// The judge of a character's items: the change of its Moc with `item` on, as
// the game compares (both without upgrades and gems), and put on at once.
function judgeOf(one) {
  const { character, equipped } = one;
  const plain = engine.powerJudge(character, equipped, content);
  const bare = new Map();
  return (item) => {
    if (!bare.has(item.slot)) bare.set(item.slot, engine.powerJudge(character, engine.bareIn(equipped, item.slot), content));
    const judge = bare.get(item.slot);
    return { alike: judge.of(item).change / judge.now, now: plain.of(item).change / plain.now };
  };
}

const WAYS = [
  ['dziś', {}],
  ['najwyższa Ranga', { top: true }],
  ['najwyższa Ranga, jakość od 50%', { top: true, least: 0.5 }],
  ['najwyższa Ranga, jakość od 80%', { top: true, least: 0.8 }],
  ['najwyższa Ranga, jakość od 80%, wyższy z poziomów', { top: true, least: 0.8, high: true }],
];
const PLACES = [
  ['dowolne miejsce', () => null],
  ['najsłabsze miejsce', (one) => one.weakest],
];

function prizes(wearers) {
  const shown = ['unique', 'epic', 'legendary', 'mythic', 'divine'];
  console.log(`\n== Jak często nagroda jest lepsza od noszonego („tak samo ulepszony” / założony od razu; w nawiasie o ile rośnie Moc w połowie przypadków, gdy jest lepsza)`);
  for (const band of BANDS) {
    const all = bandOf(wearers, band);
    console.log('');
    if (all.length < LEAST) {
      console.log(`poziomy ${nameOf(band)}: ${few(all.length)} postaci`);
      continue;
    }
    const order = engine.createRng(`wheel-census:${band[0]}`);
    const own = all.map((one) => ({ one, turn: order.next() })).sort((a, b) => a.turn - b.turn).slice(0, MOST).map(({ one }) => one);
    for (const one of own) {
      const empty = slotsOf(one).find((slot) => !one.equipped.some((item) => item.slot === slot));
      one.weakest = empty ?? [...one.equipped].filter((item) => slotsOf(one).includes(item.slot)).sort((a, b) => strength(a) - strength(b))[0].slot;
      one.judge = judgeOf(one);
    }
    console.log(`poziomy ${nameOf(band)}: ${own.length} postaci`);
    for (const [place, slotOf] of PLACES) {
      for (const [way, asked] of WAYS) {
        const tells = shown.map((rarityId) => {
          const draws = place === 'dowolne miejsce' ? 9 : 4;
          const marks = own.flatMap((one, index) => {
            const rng = engine.createRng(`${band[0]}:${index}:${rarityId}:${place}:${way}`);
            return Array.from({ length: draws }, () => one.judge(prizeFor(one, rng, { rarityId, slot: slotOf(one), ...asked })));
          });
          const better = marks.filter((mark) => mark.alike > 0);
          return `${rarityName(rarityId)} ${pct(better.length, marks.length)} / ${pct(marks.filter((mark) => mark.now > 0).length, marks.length)}${better.length >= 10 ? ` (+${(100 * at(better.map((mark) => mark.alike), 0.5)).toFixed(1).replace('.', ',')}%)` : ''}`;
        });
        console.log(`  ${place}, ${way}: ${tells.join('; ')}`);
      }
    }
  }
}

// The pools drawn for the characters themselves, today's and the proposal's:
// how often the item of each tier is better than what is worn in its place.
function offer(wearers) {
  const POOLS = 12;
  console.log(`\n== Nagrody z pul: dziś i po zmianie (lepsza od noszonej „tak samo ulepszona” / założona od razu; w nawiasie o ile rośnie Moc w połowie przypadków, gdy jest lepsza)`);
  for (const band of BANDS) {
    const all = bandOf(wearers, band);
    console.log('');
    if (all.length < LEAST) {
      console.log(`poziomy ${nameOf(band)}: ${few(all.length)} postaci`);
      continue;
    }
    const order = engine.createRng(`wheel-census:${band[0]}`);
    const own = all.map((one) => ({ one, turn: order.next() })).sort((a, b) => a.turn - b.turn).slice(0, MOST).map(({ one }) => one);
    console.log(`poziomy ${nameOf(band)}: ${own.length} postaci`);
    const marks = { dziś: {}, 'po zmianie': {}, 'po zmianie, dobra na to samo miejsce co świetna': {} };
    let any = { dziś: 0, 'po zmianie': 0 };
    own.forEach((one, index) => {
      const { character, key, equipped } = one;
      const judge = (one.judge ??= judgeOf(one));
      const basis = { level: character.level, classId: key, classLevel: character.classLevel, sellBonus: 0, tanneryPremium: 0 };
      basis.places = weakestPlaces(equipped, basis, content);
      for (let n = 0; n < POOLS; n += 1) {
        const seed = `${band[0]}:${index}:${n}`;
        const drawn = { dziś: proposedPrizes(basis, seed, 'x', content, []), 'po zmianie': proposedPrizes(basis, seed, 'x', content) };
        const same = proposedPrizes({ ...basis, places: [basis.places[0], basis.places[0], ...basis.places.slice(1)] }, seed, 'x', content).filter((prize) => prize.tier === 'good');
        for (const [way, prizes] of [...Object.entries(drawn), ['po zmianie, dobra na to samo miejsce co świetna', same]]) {
          for (const prize of prizes) {
            if (prize.kind !== 'item') continue;
            (marks[way][prize.tier] ??= []).push(judge(prize.item));
          }
        }
        for (const [way, prizes] of Object.entries(drawn)) any[way] += prizes.some((prize) => prize.kind === 'item' && ['great', 'good'].includes(prize.tier) && judge(prize.item).alike > 0) ? 1 : 0;
      }
    });
    for (const [way, byTier] of Object.entries(marks)) {
      const tells = wheel.tiers
        .filter((tier) => byTier[tier.id]?.length > 0)
        .reverse()
        .map((tier) => {
          const list = byTier[tier.id];
          const better = list.filter((mark) => mark.alike > 0);
          return `${tier.name.toLowerCase()} ${pct(better.length, list.length)} / ${pct(list.filter((mark) => mark.now > 0).length, list.length)}${better.length >= 10 ? ` (+${(100 * at(better.map((mark) => mark.alike), 0.5)).toFixed(1).replace('.', ',')}%)` : ''}`;
        });
      console.log(`  ${way}: ${tells.join('; ')}${way in any ? `; dzień, w którym świetna albo dobra jest lepsza: ${pct(any[way], own.length * POOLS)}` : ''}`);
    }
  }
}

if (PART === 'play' || PART === 'all') await play();
if (PART === 'stocks' || PART === 'all') await stocks();
if (PART === 'market' || PART === 'all') await market();
if (!['play', 'stocks'].includes(PART)) {
  const wearers = await readWearers();
  if (PART === 'worn' || PART === 'all') worn(wearers);
  if (PART === 'prizes' || PART === 'all') prizes(wearers);
  if (PART === 'offer' || PART === 'all') offer(wearers);
}
