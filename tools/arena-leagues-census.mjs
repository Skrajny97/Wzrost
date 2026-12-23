// The Arena's three week tables (duels, teams, cards) in the live game, in
// sums (a player, 23.12.2026: „Może by tak mniejszy zasięg poziomów
// poszczególnych lig?”): how many characters play by level, the leagues a
// rule would cut the tables into (as narrow as can be with at least so many
// characters in each), how the leagues set by one week's players would hold
// the next week's, what a week's rewards sum up to and whose Punkty Systemu
// would fall, how closely a deck's strength goes with its character's
// level, and how many rivals of a near level each player of the teams and
// the cards would find (3413 A). Only reading, with the deploy's Cloudflare token.
// The repository and its logs are public, so it prints no name, no id and
// nothing of one character: counts of at least MIN characters (smaller
// bands are joined), means over at least MIN, sums and shares.
// Run by .github/workflows/arena-leagues-census.yml, or by hand with the
// variables; `--self-test` runs it on made-up characters without a base.
//
//   node tools/arena-leagues-census.mjs

import * as engine from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';

const selfTest = process.argv.includes('--self-test');
const content = engine.buildContent(loadData());
const MIN = 3;
const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();

let sql;
if (selfTest) {
  const rng = engine.createRng('leagues');
  const people = Array.from({ length: 160 }, (_, id) => ({ id: id + 1, level: Math.max(25, Math.round(25 + 330 * rng.next() ** 2)), rating: 900 + rng.int(0, 300) }));
  const cards = Object.keys(content.monstersById).filter((id) => engine.isCard(id, content));
  sql = async (place) => {
    if (place.startsWith('tabela')) return people.flatMap((one) => ['2026-12-07', '2026-12-14', '2026-12-21'].filter(() => rng.next() < 0.7).map((week) => ({ ...one, week })));
    if (place === 'karty') return people.flatMap((one) => cards.slice(0, 20 + rng.int(0, 40)).map((monster_id) => ({ character_id: one.id, monster_id, copies: 1 + Math.floor(one.level / 60) })));
    if (place === 'partie') return Array.from({ length: 300 }, () => ({ a: 1 + rng.int(0, 159), d: 1 + rng.int(0, 159), result: rng.next() < 0.5 ? 'win' : 'loss' }));
    if (place === 'postacie') return people.map((one) => ({ ...one, owner: one.id, team: rng.next() < 0.6 ? 1 : 0, duels: one.rating, teams: rng.next() < 0.5 ? one.rating : null, cards: rng.next() < 0.5 ? one.rating : null }));
    if (place === 'przedmioty') return [{ rarity: 'legendary', n: 100 }, { rarity: 'epic', n: 900 }];
    return [];
  };
} else {
  const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  if (!token || !account) {
    console.log('no Cloudflare token or account');
    process.exit(1);
  }
  const cf = async (path, init = {}) => {
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    return { status: response.status, answer: await response.json().catch(() => null) };
  };
  const found = await cf('/d1/database?name=wzrost');
  const base = (found.answer?.result ?? []).find((one) => one.name === 'wzrost');
  if (!base) {
    console.log(`database not found: ${found.status}`);
    process.exit(1);
  }
  // The rows of a query: an error is told by its place and number alone.
  sql = async (place, text, params = []) => {
    const read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
    if (read.status !== 200) {
      console.log(`  błąd ${read.status} przy: ${place}`);
      return [];
    }
    return read.answer?.result?.[0]?.results ?? [];
  };
}

const sum = (values) => values.reduce((all, one) => all + one, 0);
const mean = (values) => (values.length === 0 ? NaN : sum(values) / values.length);
const few = (count) => (count > 0 && count < MIN ? '<3' : String(count));
const pct = (value) => (Number.isFinite(value) ? `${Math.round(100 * value)}%` : '-');
const cellOf = (level) => Math.ceil(level / 10);

// Counts by bands of `width` levels, the lowest first; a band of fewer than
// MIN characters joined with the next ones, the last one with the one before.
function bands(levels, width) {
  const top = Math.max(...levels);
  const list = [];
  let from = null;
  let count = 0;
  for (let end = width; end - width < top; end += width) {
    from ??= end - width + 1;
    count += levels.filter((level) => level > end - width && level <= end).length;
    if (count === 0) from = null;
    else if (count >= MIN) {
      list.push({ from, to: end, count });
      from = null;
      count = 0;
    }
  }
  if (count > 0 && list.length > 0) {
    const last = list[list.length - 1];
    last.count += count;
    last.to = Math.ceil(top / width) * width;
  }
  return list;
}

// The leagues of `levels`: the ladder of levels cut at tens so that each
// character has as few levels around it as can be (the sum of the leagues'
// spans, each times its characters, the least), a league holding `least`
// characters at least, ten levels counting as twenty unless `crowd` are in
// them (cutLeagues of the game's src/engine/arena-leagues.js). With `floors`
// each league there is cut further alone, so none ever moves.
// Gives the lowest level of each, the highest league first (the last from 1).
function cut(levels, least, crowd, floors = [1]) {
  return floors.flatMap((floor, index) => {
    const mine = levels.filter((level) => level >= floor && (index === 0 || level < floors[index - 1]));
    if (mine.length < 2 * least) return [floor];
    const top = index === 0 ? cellOf(Math.max(...mine)) : (floors[index - 1] - 1) / 10;
    const low = floor === 1 ? cellOf(Math.min(...mine)) : cellOf(floor);
    // best[c]: the least cost of the cells c to the top, and its floors.
    const best = [];
    best[top + 1] = { cost: 0, floors: [] };
    for (let from = top; from >= low; from -= 1) {
      let count = 0;
      for (let to = from; to <= top; to += 1) {
        count += mine.filter((level) => cellOf(level) === to).length;
        const above = best[to + 1];
        if (!above || count < least) continue;
        const cost = above.cost + count * (count >= crowd ? to - from + 1 : Math.max(2, to - from + 1));
        if (!best[from] || cost < best[from].cost || (cost === best[from].cost && above.floors.length + 1 < best[from].floors.length)) best[from] = { cost, floors: [...above.floors, from === low ? floor : (from - 1) * 10 + 1] };
      }
    }
    return best[low]?.floors ?? [floor];
  });
}
const leagueAt = (level, floors) => floors.findIndex((floor) => level >= floor);
const sizesOf = (levels, floors) => floors.map((_, index) => levels.filter((level) => leagueAt(level, floors) === index).length);
const show = (levels, floors) =>
  sizesOf(levels, floors)
    .map((size, index) => `${index === floors.length - 1 ? `do ${index ? floors[index - 1] - 1 : '∞'}` : `${floors[index]}–${index ? floors[index - 1] - 1 : '∞'}`}: ${few(size)}`)
    .join(', ');

// A week's rewards over a table cut in leagues (`parts`: lists of
// { level, rating }): each part's places by rating, the Punkty Systemu at
// `shares`[league], everything but the items at `share` (teams, cards).
// The share of a league, the first whole, the last a quarter, never less
// than a quarter down for each league: slowly at the top (`curve` 2, the
// game's) or evenly (1).
const smooth = (count, curve = 2) => Array.from({ length: count }, (_, index) => (count === 1 ? 1 : Math.max(1 - 0.25 * index, 1 - 0.75 * (index / (count - 1)) ** curve)));
function rewards(parts, shares, share) {
  const all = { points: 0, gold: 0, legendary: 0, epic: 0, own: new Map() };
  parts.forEach((part, league) =>
    [...part]
      .sort((a, b) => b.rating - a.rating || a.id - b.id)
      .forEach((one, index) => {
        const reward = engine.arenaReward(index + 1, one.level, content);
        const points = Math.round(share * Math.round(reward.systemPoints * shares[league]));
        all.points += points;
        all.own.set(one.id, points);
        all.gold += Math.round(reward.gold * share);
        if (reward.itemRarity) all[reward.itemRarity] += 1;
      }),
  );
  return all;
}
const told = (all) => `Punkty Systemu ${all.points}, złoto ${(all.gold / 1e6).toFixed(2)} mln, przedmioty: ${all.legendary} legendarnych i ${all.epic} epickich`;
// Today's leagues of the duels: four parts as even as can be.
function quarters(list) {
  const count = Math.max(1, Math.min(4, Math.floor(list.length / 10)));
  const byLevel = [...list].sort((a, b) => b.level - a.level || a.id - b.id);
  let from = 0;
  return Array.from({ length: count }, (_, index) => {
    const size = Math.floor(list.length / count) + (index < list.length % count ? 1 : 0);
    from += size;
    return byLevel.slice(from - size, from);
  });
}

const thisWeek = engine.arenaWeek(now, content).key;
const weekBack = (weeks) => engine.arenaWeek(engine.arenaWeek(now, content).startsAt + DAY / 2 - weeks * 7 * DAY, content).key;
const VARIANTS = [
  ['co najmniej 10, dziesiątka sama od 20', 10, 20],
  ['co najmniej 12, dziesiątka sama od 24', 12, 24],
  ['co najmniej 15, dziesiątka sama od 30', 15, 30],
];

console.log(`== Tabele tygodnia Areny (tydzień od ${thisWeek}; stan na ${new Date(now + DAY / 24).toISOString().slice(0, 16)}, czas polski)`);
const tables = {};
for (const [name, table, frozen, share] of [
  ['Pojedynki', 'arena_ratings', 'arena_weeks', 1],
  ['Drużyny', 'team_arena_ratings', 'team_arena_weeks', 0.5],
  ['Karty', 'card_arena_ratings', 'card_arena_weeks', 0.5],
]) {
  const running = await sql(`tabela ${name}`, `SELECT r.character_id AS id, r.week, r.rating, c.level FROM ${table} r JOIN characters c ON c.id = r.character_id WHERE r.week = ?`, [thisWeek]);
  const gone = await sql(`tabela ${name}, dawne tygodnie`, `SELECT w.character_id AS id, w.week, w.rating, c.level FROM ${frozen} w JOIN characters c ON c.id = w.character_id WHERE w.week >= ?`, [weekBack(4)]);
  const rows = selfTest ? running : [...running, ...gone];
  const weeks = [0, 1, 2, 3, 4].map(weekBack).filter((week) => rows.filter((one) => one.week === week).length >= MIN);
  tables[name] = new Map(weeks.map((week) => [week, rows.filter((one) => one.week === week)]));
  console.log(`\n== ${name}: ${weeks.map((week) => `${week}: ${tables[name].get(week).length}`).join(', ')} (postaci w tabeli tygodnia)`);
  for (const week of weeks.slice(0, 2)) {
    const list = tables[name].get(week);
    const levels = list.map((one) => one.level);
    console.log(`\n-- ${name}, tydzień od ${week}${week === thisWeek ? ' (trwa)' : ''}: ${list.length} postaci`);
    for (const width of [10, 20]) console.log(`  co ${width} poziomów: ${bands(levels, width).map((one) => `${one.from}–${one.to}: ${one.count}`).join(', ')}`);
    const today = name === 'Pojedynki' ? quarters(list) : [list];
    console.log(`  dziś: lig ${today.length}, po ${today.map((part) => few(part.length)).join(', ')}; rozpiętość (do dziesiątek): ${today.map((part) => 10 * Math.round((Math.max(...part.map((one) => one.level)) - Math.min(...part.map((one) => one.level))) / 10)).join(', ')}`);
    const before = rewards(today, name === 'Pojedynki' ? [1, 0.75, 0.5, 0.25] : [1], share);
    console.log(`    nagrody tygodnia: ${told(before)}`);
    for (const [title, ...rule] of VARIANTS) {
      const floors = cut(levels, ...rule);
      const parts = floors.map((_, index) => list.filter((one) => leagueAt(one.level, floors) === index));
      const after = rewards(parts, smooth(parts.length), share);
      console.log(`  ${title}: lig ${floors.length}: ${show(levels, floors)}`);
      console.log(`    nagrody tygodnia: ${told(after)} (Punkty ${pct(after.points / before.points - 1)}, złoto ${pct(after.gold / before.gold - 1)})`);
      const even = rewards(parts, smooth(parts.length, 1), share);
      console.log(`    przy równym spadku udziałów: Punkty Systemu ${even.points} (${pct(even.points / before.points - 1)})`);
      if (name === 'Pojedynki') {
        const old = new Map(today.flatMap((part, index) => part.map((one) => [one.id, 1 - 0.25 * index])));
        for (const [how, curve] of [['wolniejszym u góry', 2], ['równym', 1]]) {
          const shares = smooth(parts.length, curve);
          const moves = list.map((one) => Math.round(30 * shares[leagueAt(one.level, floors)]) - Math.round(30 * old.get(one.id)));
          console.log(`    za to samo 1. miejsce przy spadku ${how}: mniej u ${few(moves.filter((move) => move < 0).length)} postaci (najwięcej o ${Math.max(0, -Math.min(...moves))}), więcej u ${few(moves.filter((move) => move > 0).length)}`);
        }
      }
      const spans = floors.map((floor, index) => 10 * ((index ? (floors[index - 1] - 1) / 10 : cellOf(Math.max(...levels))) - (index === floors.length - 1 ? cellOf(Math.min(...levels)) : cellOf(floor)) + 1));
      const moves = list.map((one) => after.own.get(one.id) - before.own.get(one.id));
      const less = moves.filter((move) => move < 0);
      console.log(`    rozpiętość: ${spans.join(', ')}, średnio dla postaci ${Math.round(sum(parts.map((part, index) => part.length * spans[index])) / list.length)}; Punktów Systemu więcej ma ${few(moves.filter((move) => move > 0).length)} postaci, tyle samo ${few(moves.filter((move) => move === 0).length)}, mniej ${few(less.length)}${less.length >= MIN ? ` (średnio o ${(-mean(less)).toFixed(1)})` : ''}`);
    }
  }
  // This week's leagues as the game would set them now: from the players of
  // the week before and of this one.
  if (weeks[0] === thisWeek && weeks.length > 1) {
    const own = tables[name].get(thisWeek);
    const both = new Map([...tables[name].get(weeks[1]), ...own].map((one) => [one.id, one.level]));
    const floors = cut(own.map((one) => one.level), 12, 24, cut([...both.values()], 12, 24));
    console.log(`\n-- ${name}: ligi tego tygodnia z postaci obu tygodni (${both.size}), co najmniej 12: ${floors.length}: ${show(own.map((one) => one.level), floors)}`);
  }
  // The leagues a week's players would set for the week after it, and what
  // they are cut into as that week's own players come.
  console.log(`\n-- ${name}: ligi ustalone z tabeli poprzedniego tygodnia, a potem podzielone przez postacie tego tygodnia`);
  for (let index = 0; index + 1 < weeks.length; index += 1) {
    const [week, before] = [weeks[index], weeks[index + 1]];
    for (const [title, ...rule] of VARIANTS) {
      const own = tables[name].get(week).map((one) => one.level);
      const first = cut(tables[name].get(before).map((one) => one.level), ...rule);
      const after = cut(own, ...rule, first);
      console.log(`  tydzień od ${week}, ${title}: ustalonych ${first.length} (${sizesOf(own, first).map(few).join(', ')}), po podziałach ${after.length}: ${show(own, after)}`);
    }
  }
}

// --- The cards: the deck's strength and the level --------------------------

console.log('\n== Karty: siła talii i poziom postaci');
const players = new Map([...tables.Karty.values()].slice(0, 2).flat().map((one) => [one.id, one]));
const since = weekBack(1);
const mine = "character_id IN (SELECT character_id FROM card_arena_ratings WHERE week >= ? UNION SELECT attacker_id FROM card_arena_results UNION SELECT defender_id FROM card_arena_results)";
const decks = await sql('talie', `SELECT character_id, cards FROM card_decks WHERE ${mine}`, [since]);
const owned = await sql('karty', `SELECT character_id, monster_id, copies FROM cards WHERE ${mine}`, [since]);
const levelsOf = new Map((await sql('poziomy', `SELECT id, level FROM characters WHERE id IN (SELECT attacker_id FROM card_arena_results UNION SELECT defender_id FROM card_arena_results)`)).map((one) => [one.id, one.level]));
for (const one of players.values()) levelsOf.set(one.id, one.level);
const collections = new Map();
for (const one of owned) {
  if (!engine.isCard(one.monster_id, content)) continue;
  if (!collections.has(one.character_id)) collections.set(one.character_id, new Map());
  collections.get(one.character_id).set(one.monster_id, one.copies);
}
const strengths = new Map();
for (const deck of decks) {
  try {
    const cards = JSON.parse(deck.cards);
    const collection = collections.get(deck.character_id) ?? new Map();
    if (engine.deckBlock(cards, new Set(collection.keys()), content)) continue;
    strengths.set(deck.character_id, engine.deckStrength(cards.map((id) => ({ id, level: engine.cardLevel(collection.get(id), content) })), content));
  } catch {
    // Not a deck: it defends as one with none.
  }
}
for (const id of levelsOf.keys()) if (!strengths.has(id)) strengths.set(id, engine.deckStrength(engine.defenceDeck(collections.get(id) ?? new Map(), content), content));

const correlation = (pairs) => {
  const [a, b] = [mean(pairs.map(([x]) => x)), mean(pairs.map(([, y]) => y))];
  return sum(pairs.map(([x, y]) => (x - a) * (y - b))) / Math.sqrt(sum(pairs.map(([x]) => (x - a) ** 2)) * sum(pairs.map(([, y]) => (y - b) ** 2)));
};
const ranks = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return values.map((value) => (sorted.indexOf(value) + sorted.lastIndexOf(value)) / 2);
};
const pairs = [...players.values()].map((one) => [one.level, strengths.get(one.id)]);
if (pairs.length >= 10) {
  const byRank = ranks(pairs.map(([level]) => level)).map((rank, index) => [rank, ranks(pairs.map(([, strength]) => strength))[index]]);
  console.log(`  postaci z tabel dwóch tygodni: ${pairs.length}; korelacja poziomu i siły talii: ${correlation(pairs).toFixed(2)}, kolejności: ${correlation(byRank).toFixed(2)}`);
  const rated = [...players.values()];
  console.log(`  korelacja oceny kart z siłą talii: ${correlation(rated.map((one) => [strengths.get(one.id), one.rating])).toFixed(2)}, z poziomem: ${correlation(rated.map((one) => [one.level, one.rating])).toFixed(2)}`);
  const levels = pairs.map(([level]) => level);
  for (const band of bands(levels, 20)) {
    const inside = pairs.filter(([level]) => level >= band.from && level <= band.to).map(([, strength]) => strength);
    if (inside.length < 5) continue;
    const middle = mean(inside);
    console.log(`  poziomy ${band.from}–${band.to}: ${inside.length} postaci, średnia siła talii ${Math.round(middle)}, odchylenie ${pct(Math.sqrt(mean(inside.map((one) => (one - middle) ** 2))) / middle)}`);
  }
  // How far the decks of one league differ: by level, and by the strength
  // itself (leagues of as many characters by the decks' order).
  const whole = Math.sqrt(mean(pairs.map(([, one]) => (one - mean(pairs.map(([, other]) => other))) ** 2)));
  for (const least of [10, 12, 15]) {
    const floors = cut(levels, least, 2 * least);
    const inside = floors.map((_, index) => pairs.filter(([level]) => leagueAt(level, floors) === index).map(([, strength]) => strength));
    const within = Math.sqrt(sum(inside.flatMap((part) => part.map((one) => (one - mean(part)) ** 2))) / pairs.length);
    console.log(`  ligi po co najmniej ${least} według poziomu: odchylenie siły talii w lidze to ${pct(within / whole)} odchylenia w całej tabeli`);
  }
}

// Who wins a match: by how far the attacker's level, and its deck's
// strength, are above the defender's (as they are now).
const matches = await sql('partie', 'SELECT attacker_id AS a, defender_id AS d, result FROM card_arena_results WHERE defender_id IS NOT NULL');
const known = matches.filter((one) => levelsOf.has(one.a) && levelsOf.has(one.d));
console.log(`  partii z ostatnich dwóch tygodni: ${known.length}`);
const score = (list) => mean(list.map((one) => (one.result === 'win' ? 1 : one.result === 'draw' ? 0.5 : 0)));
const split = (title, value, steps) => {
  const parts = [-Infinity, ...steps].map((from, index) => [from, steps[index] ?? Infinity]);
  const line = parts.map(([from, to]) => {
    const list = known.filter((one) => value(one) > from && value(one) <= to);
    return `${from === -Infinity ? `do ${to}` : to === Infinity ? `ponad ${from}` : `${from} do ${to}`}: ${new Set(list.map((one) => one.a)).size < MIN || list.length < 10 ? 'za mało' : `${pct(score(list))} z ${list.length}`}`;
  });
  console.log(`  ${title}: ${line.join('; ')}`);
};
split('wygrane atakującego według różnicy poziomów', (one) => levelsOf.get(one.a) - levelsOf.get(one.d), [-100, -50, -20, 20, 50, 100]);
split('wygrane atakującego według różnicy siły talii w %', (one) => 100 * (strengths.get(one.a) / strengths.get(one.d) - 1), [-40, -20, -10, 10, 20, 40]);

// --- The rivals of a near level (3413 A) ------------------------------------

// Every character a rival may be drawn from, and for each player of the last
// two weeks its pool: the rivals.pool characters of other accounts nearest
// to its rating, from every level (until now) or by the duels' rule: those
// at most rivals.levelShare of the higher level apart (rivals.levelMin at
// least), and, too few of them, those nearest in level.
const HAS_TEAM = "EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(c.settlement) THEN c.settlement ELSE '{}' END, '$.companions') j WHERE COALESCE(json_extract(j.value, '$.stays'), 0) = 0)";
const everyone = await sql(
  'postacie',
  `SELECT c.id, c.user_id AS owner, c.level, ${HAS_TEAM} AS team, d.rating AS duels, t.rating AS teams, k.rating AS cards FROM characters c LEFT JOIN arena_ratings d ON d.character_id = c.id
   LEFT JOIN team_arena_ratings t ON t.character_id = c.id LEFT JOIN card_arena_ratings k ON k.character_id = c.id WHERE c.role IN ('player', 'aside') AND c.level >= ?`,
  [content.unlocksById.arena.level],
);
const { pool: POOL, levelShare, levelMin } = content.settlement.arena.rivals;
const spanOf = (a, b) => Math.max(levelMin, levelShare * Math.max(a, b));
const apart = (one, other) => Math.abs(one.level - other.level);
console.log(`\n== Rywale z podobnego poziomu: do losowania ${everyone.length} postaci od ${content.unlocksById.arena.level}. poziomu, z drużyną ${everyone.filter((one) => one.team).length}`);
const mixed = engine.createRng('leagues-census');
for (const [name, key] of [['Pojedynki', 'duels'], ['Drużyny', 'teams'], ['Karty', 'cards']]) {
  const ids = new Set([...tables[name].values()].slice(0, 2).flat().map((one) => one.id));
  const onTable = new Set((tables[name].get(thisWeek) ?? []).map((one) => one.id));
  const listed = everyone.filter((one) => key !== 'teams' || one.team || onTable.has(one.id));
  const rated = (one) => one[key] ?? 1000;
  const rows = everyone
    .filter((one) => ids.has(one.id))
    .map((one) => {
      const others = listed.filter((other) => other.owner !== one.owner).map((other) => ({ other, mix: mixed.next() }));
      const byRating = (a, b) => Math.abs(rated(a.other) - rated(one)) - Math.abs(rated(b.other) - rated(one)) || a.mix - b.mix;
      const far = ({ other }) => (apart(one, other) <= spanOf(one.level, other.level) ? 0 : apart(one, other));
      const pool = [...others].sort((a, b) => far(a) - far(b) || byRating(a, b)).slice(0, POOL);
      const before = [...others].sort(byRating).slice(0, POOL);
      const gap = (list) => mean(list.map(({ other }) => apart(one, other)));
      return { level: one.level, near: others.filter((each) => far(each) === 0).length, size: pool.length, widest: Math.max(...pool.map(({ other }) => apart(one, other))), over: pool.some((each) => far(each) > 0), gap: gap(pool), before: gap(before), rating: mean(pool.map(({ other }) => Math.abs(rated(other) - rated(one)))), ratingBefore: mean(before.map(({ other }) => Math.abs(rated(other) - rated(one)))) };
    });
  if (rows.length < 10) continue;
  console.log(`\n-- ${name}: ${rows.length} grających z dwóch tygodni`);
  for (const [title, from, to] of [['wszyscy', 1, 9999], ['do 100', 1, 100], ['101–200', 101, 200], ['201–260', 201, 260], ['ponad 260', 261, 9999]]) {
    const some = rows.filter((one) => one.level >= from && one.level <= to);
    if (some.length < MIN) continue;
    const wide = some.filter((one) => one.over);
    console.log(
      `  poziomy ${title}: ${some.length} postaci; rywali z podobnego poziomu średnio ${Math.round(mean(some.map((one) => one.near)))}; pełna pula ${POOL} u ${few(some.length - wide.length)}, od 3 do ${POOL - 1} u ${few(some.filter((one) => one.near >= 3 && one.near < POOL).length)}, mniej niż 3 u ${few(some.filter((one) => one.near < 3).length)}, bez rywali ${few(some.filter((one) => one.size < 3).length)}`,
    );
    if (wide.length >= MIN) console.log(`    gdzie trzeba szerzej: najdalszy w puli średnio o ${Math.round(mean(wide.map((one) => one.widest)))} poziomów, czyli ${pct(mean(wide.map((one) => one.widest / one.level)))} poziomu`);
    console.log(`    różnica poziomów w puli średnio ${Math.round(mean(some.map((one) => one.before)))} dziś, ${Math.round(mean(some.map((one) => one.gap)))} po zmianie; różnica oceny ${Math.round(mean(some.map((one) => one.ratingBefore)))} i ${Math.round(mean(some.map((one) => one.rating)))}`);
  }
}

// --- The game's items of a week, to weigh the leagues' podiums against ------

const items = await sql('przedmioty', "SELECT json_extract(data, '$.rarity') AS rarity, COUNT(*) AS n FROM items WHERE created_at >= ? GROUP BY 1", [now - 7 * DAY]);
console.log(`\n== Przedmioty z ostatnich 7 dni, które gracze jeszcze mają: ${items.filter((one) => ['epic', 'legendary'].includes(one.rarity)).map((one) => `${one.rarity === 'epic' ? 'epickie' : 'legendarne'} ${one.n}`).join(', ')}`);
