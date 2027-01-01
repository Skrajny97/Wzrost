// Why the Najazdy stand still for the strongest (two of them on the chat,
// 1.01.2027: „Od 3 dni nikt mnie nie atakuje przez co nie zdobywam już
// kamyczków za obronę a każdy najazd kończy się przegraną”; the author: „do
// przemyślenia i przedyskutowania”; DECISIONS.md, „Najazdy dla
// najsilniejszych”), on the live game since the trial fights came in
// (0.8.96), by the level of who attacks and who defends, the strongest tenth
// of each band of levels apart:
//   counts   how many of its explorations are raided, who could raid them and
//            what keeps the others away (the level, the strength, the guild),
//            how the raids made end against what the game foresaw, the Honor
//            and the Odłamki of a day, and whom people choose from the list;
//   fights   the game's own trial fights of real pairs of today and how those
//            pairs then really end, over many seeds; how strengthened one
//            would have to be whom the list holds back as too weak; and the
//            echoes each exploration may meet;
//   day      a day of it without what the author chose („3 - A i B”) and with
//            it: the real explorations and the real moments of the raids
//            played again, by the rules before it and by those built.
// Takes nothing but SELECT. The repository and its logs are public, so it
// prints no name, no id, no guild and nothing of one player: counts from
// LEAST on, shares and medians over at least LEAST characters. An error is
// told by its place in the code alone.
// Run by .github/workflows/evening-census.yml (what: raids, raid-fights,
// raid-days); `--file <sqlite>` on a local database (a test of the tool
// itself).
//
//   node tools/raids-top-census.mjs [--part counts|fights|day]

import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

import * as engine from '../src/engine/index.js';
import * as invasions from '../src/engine/invasions.js';
import { engineCharacter } from '../src/server/characters.js';
import { content, mean, openDatabase, pct } from './summoners-census.mjs';

const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const HOUR = 3600000;
const DAY = 24 * HOUR;
const LEAST = 3;
// The first minute of 0.8.96 in the game.
const SINCE = Date.parse('2026-12-27T17:45:00Z');
const rules = content.invasions;
const LONG = rules.target.minutes;
export const BANDS = [['25–99', 25, 99], ['100–149', 100, 149], ['150–199', 150, 199], ['200–239', 200, 239], ['od 240', 240, 9999]];

// ---- Words and sums ----

const few = (n) => (n > 0 && n < LEAST ? `<${LEAST}` : String(n));
const middle = (list, at = 0.5) => [...list].sort((a, b) => a - b)[Math.floor(at * (list.length - 1))];
const sum = (list, of = (one) => one) => list.reduce((total, one) => total + of(one), 0);
const n1 = (value) => value.toFixed(1).replace('.', ',');
const n2 = (value) => value.toFixed(2).replace('.', ',');
// The quarter, the middle and three quarters of a group; of a small one the
// middle alone, as the others would be one player's own.
const SPREAD = 8;
const spread = (list, tell = String) => (list.length < LEAST ? '-' : list.length < SPREAD ? `połowa ${tell(middle(list))}` : `ćwierć/połowa/trzy czwarte ${[0.25, 0.5, 0.75].map((at) => tell(middle(list, at))).join('/')}`);
const thousands = (value) => `${Math.round(value / 1000)} tys.`;
const part = (some, whole) => (whole >= LEAST ? pct(some / whole) : '-');
// Polish winter time: the day's number and its key.
const dayOf = (time) => Math.floor((time + HOUR) / DAY);
const keyOf = (day) => new Date(day * DAY).toISOString().slice(0, 10);
const startOf = (day) => day * DAY - HOUR;
const parse = (text, fallback) => {
  try {
    return JSON.parse(text ?? '') ?? fallback;
  } catch {
    return fallback;
  }
};

// The people of each band of levels, and apart from the rest its strongest
// tenth by the Moc (three of them at least).
function groupsOf(people) {
  return BANDS.flatMap(([name, from, to]) => {
    const own = people.filter((one) => one.level >= from && one.level <= to).sort((a, b) => b.power - a.power);
    if (own.length < LEAST) return [];
    const most = Math.max(LEAST, Math.round(own.length / 10));
    return [
      { name: `poziomy ${name}`, band: name, list: own },
      ...(own.length >= 2 * LEAST ? [{ name: '    najsilniejsza dziesiąta część', band: name, list: own.slice(0, most), top: true }, { name: '    reszta', band: name, list: own.slice(most), rest: true }] : []),
    ];
  });
}

// ---- Reading ----

// Everyone with an open Szczelina: its character as a fight reads it, its
// Moc, its guild and what the module gave it.
async function readPeople(select) {
  const rows = await select(
    `SELECT c.id, c.user_id, c.class_id, c.level, c.xp, c.class_level, c.class_xp, c.points, c.bonus_points, c.position, c.appearance, c.skin, c.skills, c.evolution, c.professions, c.core, c.prefs, c.seen_at, json_extract(c.settlement, '$.companions') AS companions,
       (SELECT g.guild_id FROM guild_members g WHERE g.character_id = c.id) AS guild, r.honor, r.shards, r.won, r.defended, r.goods, r.chosen_at, r.changed_at
     FROM rifts r JOIN characters c ON c.id = r.character_id WHERE r.open = 1 AND c.role IN ('player', 'aside') AND c.level >= ?`,
    [content.unlocksById.arena.level],
  );
  const people = [];
  for (let start = 0; start < rows.length; start += 50) {
    const batch = rows.slice(start, start + 50);
    const worn = await select(`SELECT character_id AS c, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${batch.map(() => '?').join(', ')})`, batch.map((row) => row.id));
    for (const { id, user_id: account, guild, seen_at: seen, companions, honor, shards, won, defended, goods, chosen_at: chosen, changed_at: changed, ...row } of batch) {
      const character = engineCharacter({ ...row, id: 0 });
      const key = engine.gearKey(character.classId, character.evolution, content);
      const equipped = worn
        .filter((item) => item.c === id)
        .map((item, index) => {
          const data = JSON.parse(item.data);
          return { id: index, equippedSlot: item.slot, ...(engine.regearItem(data, key, content) ?? data) };
        });
      const fighter = { character, equipped, name: 'x' };
      const bought = sum(parse(goods, []), (good) => rules.shop.find((one) => one.id === good)?.shards ?? 0);
      const team = engine.teamCompanions(parse(companions, []), content);
      people.push({ id, account, guild, seen, level: character.level, power: invasions.invasionPower(fighter, content), fighter, team, honor, shards: shards + bought, won, defended, opened: changed ?? chosen });
    }
  }
  return people;
}

// The explorations written for the list (rift_trips), those over whose report
// waits too: the side's strength and who goes along.
const readTrips = (select) =>
  select(
    `SELECT t.character_id AS id, t.seed, t.level, t.power, t.party, a.minutes, COALESCE(json_extract(a.options, '$.begun'), a.started_at) AS start, a.ends_at AS end, (SELECT COUNT(*) FROM invasions x WHERE x.target_id = t.character_id AND x.seed = t.seed) AS taken
     FROM rift_trips t JOIN activities a ON a.character_id = t.character_id AND a.seed = t.seed AND a.kind = 'hunt' JOIN rifts r ON r.character_id = t.character_id AND r.open = 1 WHERE a.minutes >= ?`,
    [LONG],
  );

// Without the echoes, whose rows are made as their fights are settled: nobody
// invaded there.
async function readRaids(select) {
  const raids = [];
  for (let last = 0; ; ) {
    const some = await select(
      `SELECT id, target_id AS target, invader_id AS invader, day, created_at AS at, settled_at AS settled, revenge, ratio, winner, json_extract(invader, '$.level') AS level, json_extract(prize, '$.honor') AS honor, json_extract(prize, '$.shards') AS shards,
         json_extract(prize, '$.toll.gold') AS gold, json_extract(prize, '$.toll.percent') AS toll, json_extract(prize, '$.chest.gold') AS chest FROM invasions WHERE id > ? AND settled_at IS NOT created_at ORDER BY id LIMIT 500`,
      [last],
    );
    raids.push(...some);
    if (some.length < 500) return raids;
    last = some.at(-1).id;
  }
}

// The explorations that have come home since `from`, of those with an open
// Szczelina, each character's in their order. A „Przewiń” moves the kept
// start back with the end, so an exploration really set out at the earliest
// as the one before it was claimed. The Dziennik keeps a character's newest
// fifty reports, those of its professions among them.
async function readHunts(select, from) {
  // The reports' numbers grow with the time, so the first one is found by halves.
  const top = (await select('SELECT MAX(id) AS id FROM reports'))[0]?.id ?? 0;
  let [low, high] = [0, top];
  while (high - low > 200) {
    const half = Math.floor((low + high) / 2);
    const found = (await select('SELECT id, created_at AS at FROM reports WHERE id >= ? ORDER BY id LIMIT 1', [half]))[0];
    if (!found || found.at >= from) high = half;
    else low = found.id;
  }
  const hunts = new Map();
  for (let last = low; ; ) {
    const some = await select(
      `SELECT id, character_id AS c, created_at AS claimed, json_extract(data, '$.startedAt') AS start, json_extract(data, '$.endsAt') AS ended, json_extract(data, '$.minutes') AS minutes, json_extract(data, '$.quick') AS quick, json_extract(data, '$.quarry.id') AS quarry, json_extract(data, '$.result') AS result
       FROM reports WHERE kind = 'hunt' AND id > ? AND created_at >= ? AND character_id IN (SELECT character_id FROM rifts WHERE open = 1) ORDER BY id LIMIT 300`,
      [last, from],
    );
    for (const one of some) hunts.set(one.c, [...(hunts.get(one.c) ?? []), { ...one, ended: Math.min(one.ended ?? one.start + one.minutes * 60000, one.claimed), long: one.minutes >= LONG && !one.quick && !one.quarry }]);
    if (some.length < 300) return hunts;
    last = some.at(-1).id;
  }
}

// All of it together: the people, the explorations on the list, the raids
// that had or will have a fight, and every long exploration since 0.8.96
// with when it stood on the list (`from` to `to`; `first`: the oldest one
// kept, whose true start is not known) and the raid it had.
async function readWorld(select) {
  const people = await readPeople(select);
  const byId = new Map(people.map((one) => [one.id, one]));
  const trips = (await readTrips(select)).filter((trip) => byId.has(trip.id));
  const raids = (await readRaids(select)).filter((raid) => raid.winner !== 'none');
  const hunts = await readHunts(select, SINCE);
  const outs = new Map(people.map((one) => [one.id, []]));
  for (const [id, list] of hunts) {
    if (!outs.has(id)) continue;
    list.forEach((hunt, index) => {
      const before = list[index - 1];
      if (hunt.long) outs.get(id).push({ id, first: !before, from: before ? Math.max(hunt.start, before.claimed) : hunt.start, to: hunt.ended, minutes: hunt.minutes, raid: null, whole: hunt.result === 'success' });
    });
  }
  for (const trip of trips) outs.get(trip.id).push({ id: trip.id, first: false, from: trip.start, to: trip.end, minutes: trip.minutes, raid: null, under: trip });
  const since = raids.filter((raid) => raid.at >= SINCE);
  let lost = 0;
  for (const raid of since) {
    const trip = outs.get(raid.target)?.find((one) => one.from - 60000 <= raid.at && one.to >= raid.at - 60000);
    if (trip) trip.raid = raid;
    else if (outs.has(raid.target)) lost += 1;
  }
  return { people, byId, trips, raids, since, outs, lost };
}

// ---- Whom one may invade ----

const ratioOf = (one, trip) => invasions.invasionRatio({ power: one.power, level: one.level }, { power: trip.power, level: trip.level }, content);
const far = (ratio) => Math.abs(Math.log(ratio / rules.strength.even));

// What keeps `one` from the exploration `trip` of `owner`, in the order of
// the rules: 'level', 'weak' (the one who attacks is too weak for the list:
// strength.least), 'strong' (it is too strong: penalty.most), 'guild', or null.
function barOf(one, owner, trip) {
  if (!invasions.invasionLevels(one.level, trip.level, content)) return 'level';
  const reach = invasions.invasionReach(ratioOf(one, trip), content);
  if (reach) return reach === 'strong' ? 'weak' : 'strong';
  return one.guild !== null && one.guild === owner.guild ? 'guild' : null;
}

// ---- The counts ----

async function counts(select) {
  const now = Date.now();
  const { people, byId, trips, raids, since, outs, lost } = await readWorld(select);
  const groups = groupsOf(people);
  const clock = (time) => new Date(time + HOUR).toISOString().slice(0, 16).replace('T', ' ');
  const long = [...outs.values()].flat();
  console.log(`=== Najazdy najsilniejszych (stan na ${clock(now)}; od 0.8.96, czyli od ${clock(SINCE)}) ===`);
  console.log(`  otwarta Szczelina: ${people.length} postaci; w grze przez ostatnią dobę ${few(people.filter((one) => one.seen > now - DAY).length)}; wypraw na liście (w drodze albo czekających na raport) ${few(trips.length)}; długich wypraw z raportów i w drodze ${few(long.length)}; Najazdów ${few(since.length)}, z tego bez zachowanego raportu wyprawy ${few(lost)}`);
  for (const { name, list } of groups) {
    console.log(`  ${name}: ${few(list.length)} postaci, w grze przez dobę ${few(list.filter((one) => one.seen > now - DAY).length)}; poziom ${spread(list.map((one) => one.level))}; Moc ${spread(list.map((one) => one.power), thousands)}; Honor ${spread(list.map((one) => one.honor))}; zebranych Odłamków ${spread(list.map((one) => one.shards))}`);
  }

  // ---- 1. The defences ----
  const first = dayOf(SINCE) + 1;
  const days = Array.from({ length: dayOf(now) - first }, (_, index) => first + index);
  const keys = new Set(days.map(keyOf));
  // Those who play now and had their Szczelina open through all the days.
  const steady = (one) => one.seen > now - DAY && one.opened < startOf(days[0]);
  const won = (raid, side) => raid.winner === side;
  const of = (one) => {
    const received = since.filter((raid) => raid.target === one.id && keys.has(raid.day));
    const made = since.filter((raid) => raid.invader === one.id && keys.has(raid.day));
    return { one, received, made, kept: received.filter((raid) => won(raid, 'target')), taken: made.filter((raid) => won(raid, 'invader')) };
  };
  const all = new Map(people.filter(steady).map((one) => [one.id, of(one)]));
  const rowsOf = (list) => list.filter((one) => all.has(one.id)).map((one) => all.get(one.id));
  const perDay = (rows, get) => sum(rows, get) / rows.length / days.length;
  console.log(`\n== 1. Obrony, ${days.length} pełne dni od ${keyOf(days[0])} do ${keyOf(days.at(-1))}: postacie, które są w grze dziś i miały otwartą Szczelinę przez cały ten czas`);
  for (const { name, list } of groups) {
    const rows = rowsOf(list);
    if (rows.length < LEAST) {
      console.log(`  ${name}: za mało`);
      continue;
    }
    const received = rows.flatMap((row) => row.received);
    const blank = sum(rows, (row) => days.filter((day) => !row.received.some((raid) => raid.day === keyOf(day))).length);
    console.log(`  ${name}: ${rows.length} postaci; dziennie zakłóconych wypraw ${n2(perDay(rows, (row) => row.received.length))} (połowa postaci ${n2(middle(rows.map((row) => row.received.length)) / days.length)}), obronionych ${n2(perDay(rows, (row) => row.kept.length))}, czyli ${part(sum(rows, (row) => row.kept.length), received.length)}; dni bez żadnego Najeźdźcy ${part(blank, rows.length * days.length)}`);
  }
  console.log('  Długie wyprawy z zachowanych raportów (bez najstarszej każdej postaci): jak długo naprawdę stoją na liście i ile z nich ktoś zakłóca');
  for (const { name, list } of groups) {
    const ids = new Set(list.map((one) => one.id));
    const own = long.filter((trip) => ids.has(trip.id) && !trip.first && trip.to <= now);
    if (own.length < 10 || new Set(own.map((trip) => trip.id)).size < LEAST) continue;
    const hours = (trip) => Math.max(0, trip.to - trip.from) / HOUR;
    const spans = list.map((one) => outs.get(one.id).filter((trip) => !trip.first && trip.to <= now)).filter((some) => some.length > 0).map((some) => (now - Math.min(...some.map((trip) => trip.from))) / DAY);
    const raided = own.filter((trip) => trip.raid);
    console.log(`    ${name.trim()}: ${own.length} wypraw, na dobę ${n1(own.length / sum(spans))}; długość wybrana ${spread(own.map((trip) => trip.minutes / 60), n1)} h, naprawdę na liście ${spread(own.map(hours), n1)} h, krócej niż 10 minut ${part(own.filter((trip) => hours(trip) < 1 / 6).length, own.length)}; godzin na liście na dobę ${n1(sum(own, hours) / sum(spans))}; zakłóconych ${part(raided.length, own.length)}, na 10 godzin na liście ${n2((10 * raided.length) / sum(own, hours))}`);
  }
  console.log('  Przez ostatnie trzy doby (72 h), kto był na choć jednej długiej wyprawie:');
  const thirds = (() => {
    const own = people.filter((one) => one.level >= 240).sort((a, b) => a.power - b.power);
    const size = Math.ceil(own.length / 3);
    return own.length >= 3 * LEAST ? ['słabsza', 'środkowa', 'najsilniejsza'].map((name, index) => ({ name: `    od 240, ${name} jedna trzecia`, list: own.slice(index * size, (index + 1) * size) })) : [];
  })();
  for (const { name, list } of [...groups, ...thirds]) {
    const out = list.filter((one) => one.opened < now - 3 * DAY && outs.get(one.id).some((trip) => trip.to >= now - 3 * DAY));
    if (out.length < LEAST) continue;
    const none = out.filter((one) => !raids.some((raid) => raid.target === one.id && raid.at >= now - 3 * DAY));
    const rows = rowsOf(list);
    console.log(`    ${name.trim()}: ${out.length} postaci, ani jednego Najeźdźcy u ${few(none.length)} (${part(none.length, out.length)})${thirds.some((one) => one.name === name) && rows.length >= LEAST ? `; dziennie zakłóconych ${n2(perDay(rows, (row) => row.received.length))}; Moc ${spread(list.map((one) => one.power), thousands)}` : ''}`);
  }
  // Each day, from the first evening on: who was raided, before the trial
  // fights and after them.
  console.log('  Najazdów na postacie z poziomów, dzień po dniu (w nawiasie na jedną postać z otwartą wtedy Szczeliną):');
  for (const [name, from, to] of BANDS) {
    const own = people.filter((one) => one.level >= from && one.level <= to);
    const ids = new Set(own.map((one) => one.id));
    const line = [...new Set(raids.map((raid) => raid.day))].sort().map((day) => {
      const end = Date.parse(`${day}T23:00:00Z`);
      const open = own.filter((one) => one.opened < end).length;
      const count = raids.filter((raid) => raid.day === day && ids.has(raid.target)).length;
      return `${day.slice(5)}: ${few(count)}${open >= LEAST && (count === 0 || count >= LEAST) ? ` (${n2(count / open)})` : ''}`;
    });
    console.log(`    ${name}: ${line.join('; ')}`);
  }

  // ---- 2. Who attacks whom ----
  const bandOf = (level) => BANDS.findIndex(([, from, to]) => level >= from && level <= to);
  const known = since.filter((raid) => byId.has(raid.target) && raid.level);
  console.log('\n== 2. Kto kogo najeżdża od 0.8.96 (w wierszu obrońca, w kolumnie Najeźdźca)');
  console.log(`  obrońca \\ Najeźdźca: ${BANDS.map(([name]) => name).join(' | ')}`);
  for (const [index, [name]] of BANDS.entries()) console.log(`  ${name}: ${BANDS.map((_, at) => few(known.filter((raid) => bandOf(byId.get(raid.target).level) === index && bandOf(raid.level) === at).length)).join(' | ')}`);
  for (const { name, list } of groups) {
    const ids = new Set(list.map((one) => one.id));
    const own = known.filter((raid) => ids.has(raid.target));
    if (own.length < 5 || new Set(own.map((raid) => raid.target)).size < LEAST) continue;
    const handicap = own.map((raid) => invasions.invaderPenalty(raid.ratio, content));
    console.log(`  Najeźdźcy na ${name.trim()}: ${own.length}, poziom Najeźdźcy do poziomu obrońcy ${spread(own.map((raid) => raid.level / byId.get(raid.target).level), n2)}; ze Wzmocnieniem ${part(handicap.filter((one) => one < 0).length, own.length)}, z Karą ${part(handicap.filter((one) => one > 0).length, own.length)}; Kara albo Wzmocnienie w środku ${Math.round(-100 * middle(handicap))}%; obrona wygrywa ${part(own.filter((raid) => raid.winner === 'target').length, own.filter((raid) => raid.winner).length)}`);
  }

  // ---- 3. Who could, and does not ----
  const viewers = people.filter((one) => one.seen > now - DAY);
  console.log(`\n== 3. Kto mógłby najechać wyprawy z listy: ${viewers.length} postaci z otwartą Szczeliną w grze przez ostatnią dobę (wyprawy w drodze i te, które czekają na raport; już najechane liczą się jak wolne)`);
  const factor = (trip) => trip.power / byId.get(trip.id).power;
  const reached = trips.map((trip) => {
    const owner = byId.get(trip.id);
    const others = viewers.filter((one) => one.account !== owner.account).map((one) => ({ one, bar: barOf(one, owner, trip), ratio: ratioOf(one, trip) }));
    return { trip, owner, others };
  });
  for (const { name, list } of groups) {
    const ids = new Set(list.map((one) => one.id));
    const own = reached.filter(({ trip }) => ids.has(trip.id));
    if (own.length < LEAST) {
      console.log(`  ${name}: za mało wypraw`);
      continue;
    }
    const pairs = own.flatMap(({ others }) => others);
    const of = (bar) => pairs.filter((pair) => pair.bar === bar).length;
    const near = pairs.length - of('level');
    const fit = near - of('weak') - of('strong');
    const open = own.map(({ others }) => others.filter((pair) => pair.bar === null).length);
    // The same without the guild's rule, and without the least strength.
    const free = own.map(({ others }) => others.filter((pair) => pair.bar === null || pair.bar === 'guild').length);
    const wide = own.map(({ owner, others }) => others.filter((pair) => pair.bar === null || (pair.bar === 'weak' && !(pair.one.guild !== null && pair.one.guild === owner.guild))).length);
    console.log(`  ${name}: ${own.length} wypraw; drużyna ma siłę ${n2(middle(own.map(({ trip }) => factor(trip))))} Mocy samej postaci; może ją najechać postaci ${spread(open)}, nikt przy ${part(open.filter((count) => count === 0).length, own.length)}, najwyżej trzy przy ${part(open.filter((count) => count <= 3).length, own.length)}`);
    console.log(`      na 100 patrzących: poziom poza zasięgiem ${part(of('level'), pairs.length)}; z reszty za słabi na listę ${part(of('weak'), near)}, za silni ${part(of('strong'), near)}; z tych, którzy pasują siłą, w tej samej gildii ${part(of('guild'), fit)}; bez zakazu gildii mogłoby ${middle(free)}, bez najmniejszej siły ${middle(wide)} (połowa)`);
  }
  console.log('  Ilu mogłoby je najechać, gdyby lista wpuszczała od mniejszej części siły drużyny (połowa wypraw; poziomy i gildia jak dziś):');
  for (const { name, list, rest } of [...groups, ...thirds]) {
    if (rest) continue;
    const ids = new Set(list.map((one) => one.id));
    const own = reached.filter(({ trip }) => ids.has(trip.id));
    if (own.length < LEAST) continue;
    const at = (least) => middle(own.map(({ owner, others }) => others.filter((pair) => (pair.bar === null || pair.bar === 'weak') && pair.ratio >= least && !(pair.one.guild !== null && pair.one.guild === owner.guild)).length));
    console.log(`    ${name.trim()}: ${[rules.strength.least, 0.47, 0.4, 0.3, 0.2].map((least) => `${n2(least)}: ${at(least)}`).join('; ')}; od 0,58 razem z własną gildią: ${middle(own.map(({ others }) => others.filter((pair) => pair.bar === null || pair.bar === 'guild').length))}`);
  }
  // A rival of the same level and the same Moc, alone as a Najeźdźca is.
  console.log('  Równy rywal (ta sama Moc i ten sam poziom, sam jak każdy Najeźdźca): jaką ma część siły drużyny i przy ilu wyprawach lista go wpuszcza (od 0,58)');
  for (const { name, list } of groups) {
    const ids = new Set(list.map((one) => one.id));
    const own = trips.filter((trip) => ids.has(trip.id));
    if (own.length < LEAST) continue;
    const equal = own.map((trip) => ratioOf(byId.get(trip.id), { ...trip, level: byId.get(trip.id).level }));
    console.log(`    ${name.trim()}: ${spread(equal, n2)}; wpuszcza przy ${part(equal.filter((ratio) => ratio >= rules.strength.least).length, own.length)}; w drużynie średnio ${n1(mean(own.map((trip) => 1 + parse(trip.party, []).length)))}`);
  }
  // Where it stands on the lists of those who could.
  const free = trips.filter((trip) => !trip.taken && trip.end > now + rules.target.secondsLeft * 1000);
  const ranks = new Map(free.map((trip) => [trip.id, []]));
  const lists = new Map();
  for (const one of viewers) {
    const own = free
      .filter((trip) => byId.get(trip.id).account !== one.account && barOf(one, byId.get(trip.id), trip) === null)
      .map((trip) => ({ trip, ratio: ratioOf(one, trip) }))
      .sort((a, b) => far(a.ratio) - far(b.ratio));
    lists.set(one.id, own);
    own.forEach(({ trip }, index) => ranks.get(trip.id).push(index + 1));
  }
  console.log(`  Miejsce na listach tych, którzy mogą (wolnych wypraw teraz ${few(free.length)}):`);
  for (const { name, list, rest } of groups) {
    if (rest) continue;
    const own = list.flatMap((one) => ranks.get(one.id) ?? []);
    const count = list.filter((one) => ranks.has(one.id)).length;
    if (count < LEAST || own.length < LEAST) continue;
    console.log(`    wyprawy ${name.trim()} (${count}): pierwsza trójka ${part(own.filter((rank) => rank <= 3).length, own.length)}, 4–12 ${part(own.filter((rank) => rank > 3 && rank <= 12).length, own.length)}, poza dwunastką ${part(own.filter((rank) => rank > 12).length, own.length)} (${own.length} miejsc na listach)`);
  }
  console.log('  Listy tych, którzy patrzą (ile wypraw w zasięgu teraz i jakie):');
  for (const { name, list } of groups) {
    const own = list.filter((one) => lists.has(one.id)).map((one) => lists.get(one.id));
    if (own.length < LEAST) continue;
    const every = own.flatMap((one) => one.slice(0, rules.target.shown));
    const side = (word) => part(every.filter(({ ratio }) => invasions.invasionSideWord(ratio, content) === word).length, every.length);
    console.log(`    ${name.trim()}: ${own.length} list, w zasięgu ${middle(own.map((one) => one.length))} (połowa), pusta u ${part(own.filter((one) => one.length === 0).length, own.length)}; na listach słabsze ${side('weaker')}, podobne ${side('similar')}, silniejsze ${side('stronger')}`);
  }

  // ---- 4. The raids made ----
  console.log('\n== 4. Najazdy, które robią, od 0.8.96');
  const settled = since.filter((raid) => raid.winner);
  for (const { name, list } of groups) {
    const ids = new Set(list.map((one) => one.id));
    const own = settled.filter((raid) => ids.has(raid.invader));
    const who = new Map();
    for (const raid of own) who.set(raid.invader, [...(who.get(raid.invader) ?? []), raid]);
    if (own.length < 5 || who.size < LEAST) {
      console.log(`  ${name}: za mało`);
      continue;
    }
    const wins = own.filter((raid) => raid.winner === 'invader');
    const chance = (raid) => invasions.invasionChance(raid.ratio, content);
    const p = wins.length / own.length;
    const error = Math.sqrt((p * (1 - p)) / own.length);
    const handicap = own.map((raid) => invasions.invaderPenalty(raid.ratio, content));
    const steady = [...who.values()].filter((some) => some.length >= 6);
    const never = steady.filter((some) => some.every((raid) => raid.winner === 'target'));
    const expected = sum(steady, (some) => some.reduce((odds, raid) => odds * (1 - chance(raid)), 1));
    const last = [...who.values()].map((some) => some.filter((raid) => raid.at >= now - 3 * DAY)).filter((some) => some.length >= 3);
    const dry = last.filter((some) => some.every((raid) => raid.winner === 'target'));
    const dryExpected = sum(last, (some) => some.reduce((odds, raid) => odds * (1 - chance(raid)), 1));
    console.log(`  ${name}: ${own.length} Najazdów przez ${who.size} postaci, wygranych ${pct(p)} ± ${(100 * error).toFixed(0)}, gra przewidywała ${pct(mean(own.map(chance)))}; Kara w środku ${Math.round(100 * middle(handicap))}%, ponad 50% przy ${part(handicap.filter((one) => one > 0.5).length, own.length)}, największa przy ${part(handicap.filter((one) => one >= rules.penalty.most).length, own.length)}, ze Wzmocnieniem ${part(handicap.filter((one) => one < 0).length, own.length)}`);
    console.log(`      wygrana daje średnio ${wins.length >= 5 ? `${n1(mean(wins.map((raid) => raid.shards)))} Odłamka i ${n1(mean(wins.map((raid) => raid.honor)))} Honoru, złota ${Math.round(mean(wins.map((raid) => raid.gold ?? 0)))}` : '-'}; najwyżej 2 Odłamki przy ${part(wins.filter((raid) => raid.shards <= 2).length, wins.length)}; z co najmniej sześcioma Najazdami ${few(steady.length)}, z nich bez wygranej ${few(never.length)} (ze szczęścia byłoby ${n1(expected)}); przez ostatnie 72 h co najmniej trzy: ${few(last.length)}, same przegrane ${few(dry.length)} (ze szczęścia ${n1(dryExpected)})`);
  }
  console.log('  Wygrane Najeźdźcy według Kary i poziomu Najeźdźcy (w nawiasie przewidywane):');
  for (const [name, from, to] of BANDS) {
    const own = settled.filter((raid) => raid.level >= from && raid.level <= to);
    const cells = [['Wzmocnienie', -1.01, -0.005], ['do 25%', -0.005, 0.255], ['26–50%', 0.255, 0.505], ['51–75%', 0.505, 0.755], ['76–89%', 0.755, 0.895], ['90%', 0.895, 1]].map(([title, low, high]) => {
      const some = own.filter((raid) => {
        const penalty = invasions.invaderPenalty(raid.ratio, content);
        return penalty >= low && penalty < high;
      });
      if (some.length < 5 || new Set(some.map((raid) => raid.invader)).size < LEAST) return `${title}: ${some.length === 0 ? '0' : 'za mało'}`;
      return `${title}: ${some.length}, ${pct(some.filter((raid) => raid.winner === 'invader').length / some.length)} (${pct(mean(some.map((raid) => invasions.invasionChance(raid.ratio, content))))})`;
    });
    console.log(`    ${name}: ${cells.join('; ')}`);
  }

  // ---- 5. The Honor and the Odłamki of a day ----
  console.log(`\n== 5. Honor i Odłamki na dobę, te same postacie i dni co w punkcie 1`);
  const steed = rules.shop.find((one) => one.kind === 'mountSkin').shards;
  const gained = (row, key) => sum(row.kept, (raid) => raid[key] ?? 0) + sum(row.taken, (raid) => raid[key] ?? 0);
  const toldGains = (rows) => {
    const [shardsKept, shardsTaken, honorKept, honorTaken] = [(row) => sum(row.kept, (raid) => raid.shards ?? 0), (row) => sum(row.taken, (raid) => raid.shards ?? 0), (row) => sum(row.kept, (raid) => raid.honor ?? 0), (row) => sum(row.taken, (raid) => raid.honor ?? 0)].map((get) => perDay(rows, get));
    const shards = shardsKept + shardsTaken;
    return `Najazdów ${n2(perDay(rows, (row) => row.made.length))}, wygranych ${n2(perDay(rows, (row) => row.taken.length))}; zakłóconych wypraw ${n2(perDay(rows, (row) => row.received.length))}, obronionych ${n2(perDay(rows, (row) => row.kept.length))}; Odłamków ${n1(shards)} (z obron ${n1(shardsKept)}, z Najazdów ${n1(shardsTaken)}); Honoru ${n1(honorKept + honorTaken)} (z obron ${n1(honorKept)}, z Najazdów ${n1(honorTaken)}); rumak po ${shards > 0 ? Math.round(steed / shards) : '∞'} dniach`;
  };
  for (const { name, list } of groups) {
    const rows = rowsOf(list);
    if (rows.length >= LEAST) console.log(`  ${name}: ${rows.length} postaci; ${toldGains(rows)}`);
  }
  console.log('  Kto robi podobnie dużo (co najmniej dwa Najazdy dziennie przez te dni):');
  for (const { name, list } of groups) {
    const rows = rowsOf(list).filter((row) => row.made.length >= 2 * days.length);
    if (rows.length >= LEAST) console.log(`    ${name.trim()}: ${rows.length} postaci; ${toldGains(rows)}; Odłamków na dobę ${spread(rows.map((row) => gained(row, 'shards') / days.length), n1)}; Honoru ${spread(rows.map((row) => gained(row, 'honor') / days.length), n1)}`);
  }
  // Two characters of one account, each with an open Szczelina for three days
  // at least: how many times more the better one gathers in a day.
  const accounts = new Map();
  for (const one of people) if (one.opened < now - 3 * DAY) accounts.set(one.account, [...(accounts.get(one.account) ?? []), one]);
  const pace = (one, key = 'honor') => one[key] / ((now - one.opened) / DAY);
  const pairs = [...accounts.values()].filter((own) => own.length >= 2).map((own) => [...own].sort((a, b) => b.level - a.level)).filter(([high]) => high.level >= 200).map(([high, ...others]) => ({ high, low: others.sort((a, b) => pace(b) - pace(a))[0] })).filter(({ high, low }) => high.honor > 0 && low.honor > 0);
  console.log(`  Konta z postacią od 200. poziomu i drugą, obie z otwartą Szczeliną od trzech dni: ${few(pairs.length)}${pairs.length >= LEAST ? `; poziom niższej ${spread(pairs.map(({ low }) => low.level))}` : ''}`);
  for (const [key, name] of [['honor', 'Honoru'], ['shards', 'Odłamków']]) {
    const times = pairs.filter(({ high }) => high[key] > 0).map(({ high, low }) => pace(low, key) / pace(high, key));
    if (times.length >= LEAST) console.log(`    niższa zbiera dziennie ${name} razy ${spread(times, n1)}; więcej niż wyższa ${few(times.filter((one) => one > 1).length)}, co najmniej dwa razy tyle ${few(times.filter((one) => one >= 2).length)}, co najmniej trzy ${few(times.filter((one) => one >= 3).length)}, co najmniej pięć ${few(times.filter((one) => one >= 4.5).length)}`);
  }

  // ---- 6. The guilds ----
  console.log('\n== 6. Gildia (kto jest w zasięgu poziomem i siłą, a kogo zabiera własna gildia)');
  const guilds = new Map();
  for (const one of viewers) if (one.guild !== null) guilds.set(one.guild, [...(guilds.get(one.guild) ?? []), one]);
  const strong = (list) => list.filter((one) => one.level >= 200).length;
  const order = [...guilds.entries()].sort((a, b) => strong(b[1]) - strong(a[1]));
  const big = new Set(order.slice(0, LEAST).map(([id]) => id));
  const topAll = viewers.filter((one) => one.level >= 200).length;
  console.log(`  postaci od 200. poziomu w grze przez dobę: ${few(topAll)}; w trzech gildiach, które mają ich najwięcej: ${few(sum(order.slice(0, LEAST), ([, list]) => strong(list)))}; poza gildiami ${few(viewers.filter((one) => one.level >= 200 && one.guild === null).length)}`);
  const kinds = [['trzy gildie z największą liczbą postaci od 200. poziomu', (one) => big.has(one.guild)], ['inne gildie', (one) => one.guild !== null && !big.has(one.guild)], ['bez gildii', (one) => one.guild === null]];
  for (const [low, high] of [[200, 9999], [240, 9999], [25, 199]]) {
    for (const [name, test] of kinds) {
      // As the one who attacks: of the explorations within its level and strength.
      const own = viewers.filter((one) => one.level >= low && one.level <= high && test(one));
      if (own.length < LEAST) continue;
      const seen = own.map((one) => {
        const fit = trips.map((trip) => ({ trip, owner: byId.get(trip.id) })).filter(({ trip, owner }) => owner.account !== one.account && ['guild', null].includes(barOf(one, owner, trip)));
        const close = fit.filter(({ owner }) => owner.level >= 0.8 * one.level && owner.level <= 1.25 * one.level);
        return { fit: fit.length, guild: fit.filter(({ owner }) => one.guild !== null && owner.guild === one.guild).length, close: close.length, closeGuild: close.filter(({ owner }) => one.guild !== null && owner.guild === one.guild).length };
      });
      // As the one who defends: of those who could by level and strength.
      const at = reached.filter(({ owner }) => own.some((one) => one.id === owner.id) || (owner.level >= low && owner.level <= high && test(owner)));
      const could = at.map(({ others }) => ({ fit: others.filter((pair) => pair.bar === null || pair.bar === 'guild').length, guild: others.filter((pair) => pair.bar === 'guild').length }));
      console.log(`  ${low >= 200 ? `od ${low}. poziomu` : 'poziomy 25–199'}, ${name}: ${own.length} postaci; z wypraw w jej zasięgu we własnej gildii ${part(sum(seen, (one) => one.guild), sum(seen, (one) => one.fit))}, z tych na podobnym poziomie ${part(sum(seen, (one) => one.closeGuild), sum(seen, (one) => one.close))}; z tych, którzy mogliby najechać jej wyprawy, we własnej gildii ${could.length >= LEAST ? part(sum(could, (one) => one.guild), sum(could, (one) => one.fit)) : '-'}`);
    }
  }

  // ---- 7. Whom people choose ----
  // The list as it stood at each raid: the explorations then under way, not
  // raided yet, by today's Moc and the strength of a side as it usually is at
  // that level; of the last two days, as the older reports are mostly gone.
  const usual = new Map(BANDS.map(([name, from, to]) => [name, trips.filter((trip) => byId.get(trip.id).level >= from && byId.get(trip.id).level <= to).map(factor)]));
  const every = long.map((trip) => {
    const owner = byId.get(trip.id);
    const known = trips.find((one) => one.id === trip.id);
    const times = known ? factor(known) : middle(usual.get(BANDS[Math.max(0, bandOf(owner.level))][0]));
    return { ...trip, owner, level: owner.level, power: owner.power * (times ?? 2) };
  });
  const chosen = since.filter((raid) => !raid.revenge && raid.at > now - 2 * DAY && byId.has(raid.invader) && byId.has(raid.target)).map((raid) => {
    const one = byId.get(raid.invader);
    const list = every
      .filter((trip) => trip.from <= raid.at && trip.to >= raid.at + 60000 && trip.owner.account !== one.account && (!trip.raid || trip.raid.at >= raid.at) && barOf(one, trip.owner, trip) === null)
      .map((trip) => ({ trip, ratio: ratioOf(one, trip) }))
      .sort((a, b) => far(a.ratio) - far(b.ratio));
    const at = list.findIndex(({ trip }) => trip.id === raid.target);
    return { raid, one, list, at, ratio: at >= 0 ? list[at].ratio : null };
  });
  const seen = chosen.filter(({ at }) => at >= 0);
  console.log(`\n== 7. Kogo wybierają z listy, ostatnie dwie doby: ${chosen.length} Najazdów, lista odtworzona przy ${seen.length}`);
  for (const [name, from, to] of [['wszyscy', 0, 9999], ...BANDS]) {
    const own = seen.filter(({ one }) => one.level >= from && one.level <= to);
    if (own.length < 10 || new Set(own.map(({ one }) => one.id)).size < LEAST) continue;
    const place = (low, high) => part(own.filter(({ at }) => at >= low && at <= high).length, own.length);
    const word = (ratio) => invasions.invasionSideWord(ratio, content);
    const shown = own.flatMap(({ list }) => list.slice(0, rules.target.shown));
    console.log(`  Najeźdźca ${name}: na liście średnio ${n1(mean(own.map(({ list }) => list.length)))}; wybiera pierwszą ${place(0, 0)}, drugą albo trzecią ${place(1, 2)}, 4–6 ${place(3, 5)}, 7–12 ${place(6, 11)}, dalszą ${place(12, 9999)}; silniejszą ${part(own.filter(({ ratio }) => word(ratio) === 'stronger').length, own.length)} (na liście ${part(shown.filter(({ ratio }) => word(ratio) === 'stronger').length, shown.length)}), podobną ${part(own.filter(({ ratio }) => word(ratio) === 'similar').length, own.length)} (${part(shown.filter(({ ratio }) => word(ratio) === 'similar').length, shown.length)}), słabszą ${part(own.filter(({ ratio }) => word(ratio) === 'weaker').length, own.length)} (${part(shown.filter(({ ratio }) => word(ratio) === 'weaker').length, shown.length)})`);
  }
  // How often an exploration of each band was on somebody's list as a raid was
  // made, and how often it was the one chosen.
  for (const { name, list, rest } of groups) {
    if (rest) continue;
    const ids = new Set(list.map((one) => one.id));
    const shown = sum(seen, ({ list: rows }) => rows.slice(0, rules.target.shown).filter(({ trip }) => ids.has(trip.id)).length);
    const taken = seen.filter(({ raid }) => ids.has(raid.target)).length;
    if (shown >= 20) console.log(`  wyprawy ${name.trim()}: pokazane ${shown} razy, wybrane ${part(taken, shown)}`);
  }

  // ---- 8. What a win brings, by how strong the one attacked is ----
  console.log('\n== 8. Co daje Najazd według tego, ile razy Najeźdźca jest silniejszy (z próbnych walk), od 0.8.96');
  const hour = (level) => engine.exploringHourGold(level, content);
  for (const [name, low, high] of [['dużo słabszy (Wzmocnienie ponad 50%)', 0, 0.62], ['słabszy (Wzmocnienie 15–50%)', 0.62, 0.8], ['podobny', 0.8, 1.18], ['silniejszy (Kara 20–50%)', 1.18, 1.88], ['dużo silniejszy (Kara 50–75%)', 1.88, 3.76], ['wielokrotnie silniejszy (Kara ponad 75%)', 3.76, Infinity]]) {
    const own = settled.filter((raid) => raid.ratio >= low && raid.ratio < high);
    const wins = own.filter((raid) => raid.winner === 'invader');
    if (wins.length < 5 || new Set(wins.map((raid) => raid.invader)).size < LEAST) {
      console.log(`  ${name}: ${few(own.length)}`);
      continue;
    }
    const hours = wins.map((raid) => (raid.gold ?? 0) / hour(raid.level));
    console.log(`  ${name}: ${own.length} Najazdów, wygranych ${part(wins.length, own.length)}; wygrana: Odłamków ${n1(mean(wins.map((raid) => raid.shards)))}, Honoru ${n1(mean(wins.map((raid) => raid.honor)))}, złota tyle co ${spread(hours, n2)} godziny własnych wypraw; na jeden Najazd Odłamków ${n1(sum(wins, (raid) => raid.shards) / own.length)}`);
  }
}

// ---- The fights (`--part fights`) ----

// A Najeźdźca strengthened as far as it takes, for the ones the list holds
// back: up to ten times its HP and blows.
const WIDE = { ...content, invasions: { ...rules, penalty: { ...rules.penalty, boost: 9 } } };

// The explorations with how they end, for both sides of a last fight: who
// went, as the server has it (partyOf and setOut in src/server/invasions.js).
async function readSides(select, byId) {
  const sides = [];
  for (let last = 0; ; ) {
    const some = await select(
      `SELECT t.character_id AS id, t.seed, t.level, t.power, a.minutes, a.started_at AS start, a.ends_at AS end, a.options, (SELECT COUNT(*) FROM invasions x WHERE x.target_id = t.character_id AND x.seed = t.seed) AS taken,
         ${['result', 'hpEnd', 'maxHp', 'manaEnd', 'gold', 'companions', 'partners', 'potionsUsed'].map((key) => `json_extract(h.hunt, '$.${key}') AS ${key}`).join(', ')}
       FROM rift_trips t JOIN activities a ON a.character_id = t.character_id AND a.seed = t.seed AND a.kind = 'hunt' JOIN rifts r ON r.character_id = t.character_id AND r.open = 1 JOIN hunt_runs h ON h.character_id = t.character_id AND h.seed = t.seed
       WHERE a.minutes >= ? AND t.character_id > ? ORDER BY t.character_id LIMIT 40`,
      [LONG, last],
    );
    for (const row of some) {
      const owner = byId.get(row.id);
      if (!owner) continue;
      const options = parse(row.options, {});
      const trip = options.party?.copies === true && options.party.roster?.length > 0 ? options.party : null;
      const { level, classLevel } = options.levels ?? owner.fighter.character;
      const party = {
        fighter: { ...owner.fighter, character: { ...owner.fighter.character, level, classLevel } },
        companions: trip ? [] : (options.companions ?? []),
        echoes: trip ? trip.roster.slice(1) : [],
        potions: trip ? (trip.roster[0].potions ?? {}) : (options.potions ?? {}),
        healBelow: trip ? trip.roster[0].healBelow : options.healBelow,
      };
      const hunt = { result: row.result, hpEnd: row.hpEnd, maxHp: row.maxHp, manaEnd: row.manaEnd, gold: row.gold, companions: parse(row.companions, []), partners: parse(row.partners, []), potionsUsed: parse(row.potionsUsed, {}) };
      sides.push({ id: row.id, seed: row.seed, level: row.level, power: row.power, minutes: row.minutes, start: row.start, end: row.end, taken: row.taken, gold: Math.max(0, row.gold ?? 0), party, hunt });
    }
    if (some.length < 40) return sides;
    last = some.at(-1).id;
  }
}

// One pair in a worker: the ratio its trial fights find, by today's limits
// (`list`, `real`) or by wide ones (`beyond`, `echo`), the time they take, and
// how often the Najeźdźca then wins the last fight over `seeds` of them.
function tried(job) {
  const { kind, at, foe, reckoned, seed, seeds = 0, kept = null } = job;
  const { sides, foes } = workerData;
  const one = sides[at];
  const invader = foes[foe];
  const began = performance.now();
  if (kind === 'team') return { ...teamTried(one, invader, job), time: performance.now() - began };
  const ratio = invasions.invasionTrials({ ...invasions.foreseenSide(one.hunt, one.party, content), invader, reckoned, seed }, ['beyond', 'echo', 'later'].includes(kind) ? WIDE : content);
  const time = performance.now() - began;
  const side = invasions.invasionSide(one.hunt, one.party);
  const penalty = invasions.invaderPenalty(kept ?? ratio, ['echo', 'later'].includes(kind) ? WIDE : content);
  const last = side && seeds > 0 ? Array.from({ length: seeds }, (_, index) => invasions.invasionFight({ ...side, invader, penalty, seed: `raids-top:${seed}:${index}` }, content, { record: false })) : null;
  return { ratio, time, wins: last && mean(last.map((fight) => Number(fight.winner === 'invader'))), moves: last && mean(last.map((fight) => fight.moves)) };
}

// The same with the Najeźdźca's own company beside it (its hired companions),
// each at full HP and with the same penalty or strengthening: the trial fights
// of invasionTrials, for a side of several.
function teamTried(one, invader, { reckoned, seed, seeds = 0 }) {
  const { explorer, mates } = invasions.foreseenSide(one.hunt, one.party, content);
  const worn = (unit, state) => ({ ...unit, hp: Math.max(1, Math.round(unit.maxHp * state.share)), ...(state.mana !== null && state.mana !== undefined && { mana: Math.min(unit.maxMana ?? 0, state.mana) }) });
  const mate = (companion, id, owner, side) => ({ ...engine.companionCombatant(companion, { id, level: owner.level, classLevel: owner.classLevel }, content), side });
  const kit = engine.fightPotions(explorer.potions ?? {}, explorer.healBelow ?? content.potionUse?.healBelow, content);
  const allies = [
    { ...worn(engine.duelist(explorer, 'a0', 'ally', content), explorer), ...(Object.keys(kit).length > 0 && { potions: kit }) },
    ...mates.map((each, index) => worn('companion' in each ? mate(each.companion, `a${index + 1}`, explorer.character, 'ally') : engine.duelist(each, `a${index + 1}`, 'ally', content), each)),
  ];
  const whole = [engine.duelist(invader, 'e0', 'enemy', content), ...invader.team.map((companion, index) => mate(companion, `e${index + 1}`, invader.character, 'enemy'))];
  const fight = (penalty, rng) => engine.simulateFight({ allies, enemies: whole.map((unit) => invasions.handicapped(unit, penalty)), rng, content, record: false, even: true });
  const { trials, strength, penalty } = WIDE.invasions;
  const [low, high] = [Math.log(1 - penalty.most), Math.log(1 + penalty.boost)];
  const within = (at) => Math.max(low, Math.min(high, at));
  let at = within(Math.log(strength.even / reckoned));
  const settled = [];
  for (let count = 0; count < trials.fights; count += 1) {
    const wins = fight(1 - Math.exp(at), engine.createRng(`raids-top-team:${seed}:${count}`)).won === false;
    if (count >= trials.fights * trials.skip) settled.push(at);
    at = within(at + (wins ? -1 : 1) * Math.max(trials.least, trials.first * trials.slower ** count));
  }
  const ratio = strength.even / Math.exp(mean(settled));
  const last = Array.from({ length: seeds }, (_, index) => fight(invasions.invaderPenalty(ratio, WIDE), engine.createRng(`raids-top-team-last:${seed}:${index}`)));
  return { ratio, wins: seeds > 0 ? mean(last.map((one) => Number(one.won === false))) : null, moves: seeds > 0 ? mean(last.map((one) => one.actions)) : null };
}

async function shared(jobs, data) {
  const wait = [...jobs];
  const wrong = new Map();
  const found = [];
  const crew = Array.from({ length: Math.max(1, Number(option('threads', availableParallelism()))) }, () => new Worker(new URL(import.meta.url), { argv: process.argv.slice(2), workerData: data }));
  await Promise.all(
    crew.map(
      (worker) =>
        new Promise((done, fail) => {
          const next = () => (wait.length > 0 ? worker.postMessage(wait.splice(-8)) : worker.terminate().then(done));
          worker.on('message', (answers) => {
            for (const { job, result, place } of answers) {
              if (place) wrong.set(place, (wrong.get(place) ?? 0) + 1);
              else found.push({ ...job, ...result });
            }
            next();
          });
          worker.on('error', fail);
          next();
        }),
    ),
  );
  for (const [place, count] of wrong) console.log(`  nie policzone: ${few(count)} (${place})`);
  return found;
}

async function fights(select) {
  const now = Date.now();
  const began = performance.now();
  const seconds = () => `${((performance.now() - began) / 1000).toFixed(0)} s`;
  const people = await readPeople(select);
  const byId = new Map(people.map((one) => [one.id, one]));
  const sides = await readSides(select, byId);
  const viewers = people.filter((one) => one.seen > now - DAY);
  const rng = engine.createRng(`raids-top${option('salt', '')}`);
  const pick = (list, count) => {
    const left = [...list];
    const taken = [];
    while (left.length > 0 && taken.length < count) taken.push(left.splice(rng.int(0, left.length - 1), 1)[0]);
    return taken;
  };
  const foes = viewers.map((one) => one.fighter);
  const jobs = [];
  // Those really on their way, with the Najeźdźca as it was when it attacked
  // and the ratio the game found then.
  const sent = await select('SELECT i.target_id AS target, i.seed, i.invader_id AS invader, i.ratio, i.invader AS saved FROM invasions i JOIN hunt_runs h ON h.character_id = i.target_id AND h.seed = i.seed');
  for (const raid of sent) {
    const at = sides.findIndex((one) => one.id === raid.target && one.seed === raid.seed);
    if (at < 0) continue;
    const { fighter, level } = JSON.parse(raid.saved);
    foes.push(fighter);
    const reckoned = ratioOf({ power: invasions.invasionPower(fighter, content), level }, sides[at]);
    jobs.push({ kind: 'real', at, foe: foes.length - 1, level, who: raid.invader, reckoned, kept: raid.ratio, seed: `${raid.seed}:${raid.invader}`, seeds: 200 });
  }
  const each = Number(option('each', 8));
  const seeds = Number(option('seeds', 60));
  for (const [foe, one] of viewers.entries()) {
    const own = sides.map((side, at) => ({ side, at })).filter(({ side }) => byId.get(side.id).account !== one.account);
    const bar = ({ side }) => barOf(one, byId.get(side.id), side);
    for (const { side, at } of pick(own.filter((pair) => bar(pair) === null), one.level >= 200 ? 2 * each : each)) jobs.push({ kind: 'list', at, foe, level: one.level, who: one.id, reckoned: ratioOf(one, side), seed: `${side.seed}:${one.id}`, seeds });
    for (const { side, at } of pick(own.filter((pair) => bar(pair) === 'weak' && !(one.guild !== null && byId.get(pair.side.id).guild === one.guild)), each)) jobs.push({ kind: 'beyond', at, foe, level: one.level, who: one.id, reckoned: ratioOf(one, side), seed: `${side.seed}:${one.id}` });
  }
  // The echo for each exploration: of everyone with an open Szczelina, whatever
  // the guild, the one nearest in strength, alone and with its own company; and
  // the three that come after it, day after day (echoFor).
  for (const one of people) foes.push({ ...one.fighter, team: one.team });
  const first = foes.length - people.length;
  const pool = people.map((one, index) => ({ one, index, strength: strengthOf(one) }));
  const company = people.map((one) => 1 + sum(one.team, (mate) => engine.companionPower(mate, one.fighter.character, content)) / one.power);
  for (const [at, side] of sides.entries()) {
    if (side.level < 200 && rng.next() > 0.35) continue;
    const owner = byId.get(side.id);
    const met = [];
    while (met.length < 4) {
      const found = echoFor({ owner, strength: strengthOf(side) }, pool, met.map(({ one }) => one.id).reverse());
      if (!found) break;
      met.push(found);
    }
    const team = people.map((one, index) => ({ one, index, ratio: ratioOf(one, side) * company[index] })).filter(({ one }) => one.account !== owner.account).sort((a, b) => far(a.ratio) - far(b.ratio))[0];
    for (const [kind, found] of [...met.map((one, index) => [index === 0 ? 'echo' : 'later', one]), ['team', team]]) if (found) jobs.push({ kind, at, foe: first + found.index, level: found.one.level, who: found.one.id, reckoned: found.ratio, seed: `${side.seed}:echo:${found.one.id}`, seeds: 30 });
  }
  console.log(`=== Co gra przewiduje, a co z tego wychodzi (stan na ${new Date(now + HOUR).toISOString().slice(0, 16).replace('T', ' ')}) ===`);
  console.log(`  wypraw z zapisanym końcem ${few(sides.length)}, z nich dojdzie do końca ${few(sides.filter((one) => one.hunt.result === 'success').length)}; patrzących ${viewers.length}; par: w drodze ${jobs.filter((one) => one.kind === 'real').length}, z listy ${jobs.filter((one) => one.kind === 'list').length}, spoza listy ${jobs.filter((one) => one.kind === 'beyond').length}, ech ${jobs.filter((one) => one.kind === 'echo').length} (${seconds()})`);
  const done = (await shared(jobs, { sides, foes })).map((one) => ({ ...one, target: sides[one.at].level, owner: sides[one.at].id }));
  const enough = (rows, key = 'who') => rows.length >= 5 && new Set(rows.map((row) => row[key])).size >= LEAST;
  const bandsOf = (key) => [['wszyscy', 0, 9999], ...BANDS].map(([name, from, to]) => [name, (row) => row[key] >= from && row[key] <= to]);
  const line = (rows) => {
    const fought = rows.filter((row) => row.wins !== null);
    if (!enough(fought)) return 'za mało';
    const shown = fought.map((row) => invasions.invasionChance(row.kept ?? row.ratio, content));
    const off = (low, high) => part(fought.filter((row) => row.wins >= low && row.wins < high).length, fought.length);
    return `${fought.length} par, pokazane ${pct(mean(shown))}, naprawdę ${pct(mean(fought.map((row) => row.wins)))} ± ${(100 * Math.sqrt(sum(fought.map((row) => (row.wins - mean(fought.map((other) => other.wins))) ** 2)) / fought.length / fought.length)).toFixed(1)}; naprawdę poniżej 25%: ${off(0, 0.25)}, 25–40%: ${off(0.25, 0.4)}, 40–60%: ${off(0.4, 0.6)}, 60–75%: ${off(0.6, 0.75)}, więcej: ${off(0.75, 1.01)}`;
  };
  const real = done.filter((one) => one.kind === 'real');
  console.log(`\n== 1. Najazdy naprawdę wysłane (${real.length}), ostatnia walka po 200 razy`);
  for (const [name, test] of bandsOf('level')) console.log(`  Najeźdźca ${name}: ${line(real.filter(test))}`);
  if (enough(real)) console.log(`  próbne walki policzone teraz dają tę samą Karę co przy ataku (do 2 punktów) przy ${part(real.filter((one) => Math.abs(invasions.invaderPenalty(one.kept, content) - invasions.invaderPenalty(one.ratio, content)) <= 0.021).length, real.length)}`);
  const list = done.filter((one) => one.kind === 'list');
  console.log(`\n== 2. Pary z list, po ${seeds} walk (Kara albo Wzmocnienie z próbnych walk gry)`);
  for (const [name, test] of bandsOf('level')) console.log(`  Najeźdźca ${name}: ${line(list.filter(test))}`);
  for (const [name, test] of bandsOf('target').slice(1)) console.log(`  obrońca ${name}: ${line(list.filter(test))}`);
  for (const [name, low, high] of [['Wzmocnienie ponad 25%', -1.01, -0.25], ['Wzmocnienie do 25%', -0.25, -0.005], ['Kara do 25%', -0.005, 0.255], ['26–50%', 0.255, 0.505], ['51–75%', 0.505, 0.755], ['76–89%', 0.755, 0.895], ['90%', 0.895, 1]]) {
    const some = list.filter((one) => {
      const penalty = invasions.invaderPenalty(one.ratio, content);
      return penalty >= low && penalty < high;
    });
    console.log(`  ${name}: ${line(some)}; Najeźdźca od 200. poziomu: ${line(some.filter((one) => one.level >= 200))}`);
  }
  const top = (rows, ids) => rows.filter((row) => ids.has(row.who));
  const best = new Set(groupsOf(viewers).filter((one) => one.top && ['200–239', 'od 240'].includes(one.band)).flatMap((one) => one.list.map((person) => person.id)));
  console.log(`  najsilniejsza dziesiąta część od 200. poziomu jako Najeźdźca: ${line(top(list, best))}`);

  // What the strengths alone say (the list) beside what the trial fights find.
  console.log('\n== 3. Siła z listy a próbne walki (ile razy silniejszy Najeźdźca naprawdę jest, niż mówi lista)');
  const every = done.filter((one) => ['list', 'beyond'].includes(one.kind));
  for (const [title, key] of [['obrońca', 'target'], ['Najeźdźca', 'level']]) {
    for (const [name, test] of bandsOf(key).slice(1)) {
      const some = every.filter(test);
      if (!enough(some, key === 'target' ? 'owner' : 'who')) continue;
      const off = some.map((one) => Math.log(one.ratio / one.reckoned));
      console.log(`  ${title} ${name}: ${some.length} par, ${spread(off.map(Math.exp), n2)}; rozrzut ${n2(Math.sqrt(mean(off.map((one) => (one - mean(off)) ** 2))))} (logarytm)`);
    }
  }

  // Those the list holds back: how strengthened they would have to be.
  const beyond = done.filter((one) => one.kind === 'beyond').map((one) => ({ ...one, needs: rules.penalty.edge / one.ratio - 1 }));
  console.log('\n== 4. Za słabi na listę (siła poniżej 0,58 drużyny): jakiego Wzmocnienia trzeba, żeby walka była równa');
  for (const [name, test] of bandsOf('target')) {
    const some = beyond.filter(test);
    if (!enough(some, 'owner')) {
      console.log(`  obrońca ${name}: za mało`);
      continue;
    }
    const share = (most) => part(some.filter((one) => one.needs <= most).length, some.length);
    console.log(`  obrońca ${name}: ${some.length} par; wystarcza do +50% ${share(0.5)}, do +100% ${share(1)}, do +150% ${share(1.5)}, do +200% ${share(2)}, do +300% ${share(3)}, do +400% ${share(4)}, do +900% ${share(8.9)}`);
    console.log(`      według siły z listy: ${[[0.5, 0.58], [0.4, 0.5], [0.3, 0.4], [0.2, 0.3], [0.1, 0.2], [0, 0.1]].map(([low, high]) => {
      const own = some.filter((one) => one.reckoned >= low && one.reckoned < high);
      return `${n2(low)}–${n2(high)}: ${own.length < 5 ? few(own.length) : `${own.length}, do +100% ${part(own.filter((one) => one.needs <= 1).length, own.length)}, do +200% ${part(own.filter((one) => one.needs <= 2).length, own.length)}, połowa +${Math.round(100 * middle(own.map((one) => one.needs)))}%`}`;
    }).join('; ')}`);
  }

  // What the potions and the company add to a side.
  console.log('\n== 5. Z czego jest siła drużyny na końcu wyprawy (w Mocy samej postaci)');
  for (const { name, list: own, rest } of groupsOf(people)) {
    if (rest) continue;
    const ids = new Set(own.map((one) => one.id));
    const some = sides.filter((one) => ids.has(one.id));
    if (some.length < LEAST) continue;
    const power = (one) => byId.get(one.id).power;
    const dry = (one) => invasions.explorerPower(one.hunt, { ...one.party, potions: {} }, content);
    const alone = (one) => invasions.explorerPower(one.hunt, { ...one.party, companions: [], echoes: [] }, content);
    console.log(`  ${name.trim()}: ${some.length} wypraw; cała ${spread(some.map((one) => one.power / power(one)), n2)}; bez mikstur ${spread(some.map((one) => dry(one) / power(one)), n2)}; sama postać z miksturami ${spread(some.map((one) => alone(one) / power(one)), n2)}; z miksturami idzie ${part(some.filter((one) => Object.keys(one.party.potions).length > 0).length, some.length)}, z echami ${part(some.filter((one) => one.party.echoes.length > 0).length, some.length)}; w drużynie średnio ${n1(mean(some.map((one) => 1 + one.party.companions.length + one.party.echoes.length)))}; HP na końcu ${spread(some.filter((one) => one.hunt.maxHp > 0).map((one) => one.hunt.hpEnd / one.hunt.maxHp), pct)}`);
  }
  // An echo for whom nobody raids: how far it is from the side it meets.
  console.log('\n== 6. Echo gracza najbliższego siłą (z każdej gildii): ile Kary albo Wzmocnienia trzeba do równej walki i jak długa jest walka');
  const mighty = [...people].filter((one) => one.level >= 240).sort((a, b) => b.power - a.power);
  const third = new Set(mighty.slice(0, Math.ceil(mighty.length / 3)).map((one) => one.id));
  const percent = (value) => `${value > 0 ? '+' : ''}${Math.round(100 * value)}%`;
  const usualMoves = done.filter((one) => one.kind === 'list' && one.moves !== null);
  for (const [title, test] of [...bandsOf('target'), ['od 240, najsilniejsza jedna trzecia', (row) => third.has(row.owner)]]) {
    for (const [kind, name] of [['echo', 'echo samo'], ['later', 'trzy następne echa'], ['team', 'echo z towarzyszami']]) {
      const some = done.filter((one) => one.kind === kind && test(one));
      if (!enough(some, 'owner')) continue;
      const needs = some.map((one) => rules.penalty.edge / one.ratio - 1);
      const fought = some.filter((one) => one.wins !== null);
      console.log(`  obrońca ${title}, ${name}: ${some.length}, ${spread(needs, percent)}; do +100% ${part(needs.filter((one) => one <= 1).length, needs.length)}, do +200% ${part(needs.filter((one) => one <= 2).length, needs.length)}; echo wygrywa ${pct(mean(fought.map((one) => one.wins)))}; ruchów w walce ${spread(fought.map((one) => Math.round(one.moves)))} (dzisiejsze Najazdy na nich: ${spread(usualMoves.filter(test).map((one) => Math.round(one.moves)))})`);
    }
  }
  const times = done.map((one) => one.time);
  console.log(`\n  czas próbnych walk jednej pary: połowa ${Math.round(middle(times))} ms, dziewięć dziesiątych do ${Math.round(middle(times, 0.9))} ms, najdłużej ${Math.round(Math.max(...times))} ms; przy obrońcy od 200. poziomu połowa ${Math.round(middle(done.filter((one) => one.target >= 200).map((one) => one.time).concat(0)))} ms (${seconds()} od startu)`);
}

// ---- A day by the rules before and by those built (`--part day`) ----

// What the author chose (1.01.2027: „3 - A i B”; data/invasions.json), here in
// numbers too, for an engine from before it:
//   echo   whom nobody has invaded for so many hours before the end of a long
//          exploration meets an echo there (echoFor);
//   taken  the most the Kara takes of the Odłamki and the Honor of a won raid,
//          but where it can grow no more.
// The others worked out (half a prize, 12 hours, a list open to the weaker, the
// own guild, the Najeźdźca with its company) are in DECISIONS.md with their
// numbers, and in this tool's history.
const HOURS = rules.echo?.hours ?? 24;
const OTHERS = rules.echo?.others ?? 3;
const TAKEN = rules.prize.taken ?? 0.5;
const PROPOSALS = [
  { name: 'przed zmianą' },
  { name: 'A. echo ze Szczeliny', echo: true },
  { name: 'B. Kara zabiera najwyżej połowę Odłamków i Honoru', taken: TAKEN },
  { name: 'A + B, jak w grze', echo: true, taken: TAKEN },
];
// The strength on one scale for every level (the engine's invasionStrength).
const strengthOf = ({ power, level }) => ratioOf({ power, level }, { power: 1, level: 1 });
// Whose echo comes to a side of `strength`, as the server picks it (echoRead):
// first of those the Wzmocnienie can make even, of them one that has not come
// `lately` (the last echoes, the newest first), and of those the nearest.
function echoFor({ owner, strength }, pool, lately) {
  const recent = lately.slice(0, OTHERS);
  let best = null;
  for (const { one, index, strength: own } of pool) {
    if (one.account === owner.account) continue;
    const ratio = own / strength;
    const rank = [Number(ratio * (1 + rules.penalty.boost) < rules.strength.even), Number(recent.includes(one.id)), far(ratio)];
    const at = best ? rank.findIndex((value, place) => value !== best.rank[place]) : 0;
    if (!best || (at >= 0 && rank[at] < best.rank[at])) best = { one, index, ratio, rank };
  }
  return best;
}
// How people choose today (the counts, 7.): the nearer the top of the list the
// likelier, whether the side is called weaker or stronger.
const HABIT = -0.8;
// How far the trial fights stray from the strengths of the list (the fights, 3.).
const STRAY = 0.3;

// Everything the rules do not change: the explorations of the last days with
// when they stood on the list and how strong their side is, and each moment
// somebody raided, with the explorations then under way and the ratio to each.
function replayOf({ people, byId, trips, raids, outs }, now, span) {
  const from = now - span;
  const usual = new Map(BANDS.map(([name, low, high]) => [name, trips.filter((trip) => byId.get(trip.id).level >= low && byId.get(trip.id).level <= high).map((trip) => trip.power / byId.get(trip.id).power)]));
  const bandOf = (level) => BANDS.find(([, low, high]) => level >= low && level <= high)?.[0] ?? BANDS[0][0];
  const world = [];
  for (const one of people) {
    const known = trips.find((trip) => trip.id === one.id);
    const times = known ? known.power / one.power : (middle(usual.get(bandOf(one.level))) ?? 2);
    for (const trip of outs.get(one.id)) if (trip.to > from) world.push({ owner: one, level: one.level, power: one.power * times, from: trip.from, to: trip.to, hours: trip.minutes / 60, raided: Boolean(trip.raid), whole: trip.whole !== false });
  }
  // A raid whose exploration is no longer kept: one about that moment.
  const made = raids.filter((raid) => raid.at > from && !raid.revenge && byId.has(raid.invader) && byId.has(raid.target));
  let guessed = 0;
  for (const raid of made) {
    if (outs.get(raid.target).some((trip) => trip.raid === raid)) continue;
    const owner = byId.get(raid.target);
    guessed += 1;
    world.push({ owner, level: owner.level, power: owner.power * (middle(usual.get(bandOf(owner.level))) ?? 2), from: raid.at - HOUR, to: raid.at + HOUR, hours: 2, raided: true, whole: true });
  }
  const tries = made.map((raid) => {
    const one = byId.get(raid.invader);
    const near = [];
    for (const [at, trip] of world.entries()) {
      if (trip.from > raid.at || trip.to < raid.at + 60000 || trip.owner.account === one.account || !invasions.invasionLevels(one.level, trip.level, content)) continue;
      near.push({ at, ratio: ratioOf(one, trip), guild: one.guild !== null && one.guild === trip.owner.guild });
    }
    return { time: raid.at, one, near };
  });
  const before = new Map();
  for (const raid of raids) if (raid.at <= from) before.set(raid.target, Math.max(before.get(raid.target) ?? 0, raid.settled ?? raid.at));
  const pool = people.map((one, index) => ({ one, index, strength: strengthOf(one) }));
  const events = [...tries.map((one) => ({ ...one, kind: 'try' })), ...world.map((trip, at) => ({ kind: 'end', time: trip.to, at })).filter((one) => one.time <= now)].sort((a, b) => a.time - b.time);
  return { world, events, before, made, guessed, pool };
}

// The days once, by the rules of `rule`: what each character got of them.
function replay({ world, events, before, pool }, rule, seed) {
  const rng = engine.createRng(`raids-top-day:${seed}`);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next());
  const tally = new Map();
  const of = (one) => {
    if (!tally.has(one.id)) tally.set(one.id, { received: 0, kept: 0, made: 0, won: 0, defence: 0, raid: 0, honor: 0, gold: 0, lost: 0, echoes: 0, most: 0, up: 0 });
    return tally.get(one.id);
  };
  const taken = new Set();
  const today = new Map();
  const last = new Map(before);
  const met = new Map();
  const count = (key) => today.get(key) ?? 0;
  // What a won raid brings of the Odłamki and the Honor (invasionHonor), by the rule.
  const prizeOf = (ratio) => {
    const penalty = invasions.invaderPenalty(ratio, content);
    const left = 1 - Math.max(0, penalty);
    const worth = invasions.invasionWorth(ratio, 'invader', content) * (rule.taken && penalty < rules.penalty.most ? Math.max(left, 1 - rule.taken) : left);
    return { honor: Math.max(1, Math.round(rules.prize.honor * worth)), shards: Math.max(1, Math.round(rules.prize.shards.invader * worth)) };
  };
  for (const event of events) {
    const day = dayOf(event.time);
    if (event.kind === 'end') {
      const trip = world[event.at];
      const { owner } = trip;
      // A raid's fight is at the exploration's end, and the day counts from it.
      if (taken.has(event.at)) {
        last.set(owner.id, event.time);
        continue;
      }
      if (!rule.echo || !trip.whole || event.time - (last.get(owner.id) ?? 0) < HOURS * HOUR) continue;
      const lately = met.get(owner.id) ?? [];
      const found = echoFor({ owner, strength: strengthOf(trip) }, pool, lately);
      if (!found) continue;
      const ratio = found.ratio * Math.exp(STRAY * normal());
      last.set(owner.id, event.time);
      met.set(owner.id, [found.one.id, ...lately].slice(0, OTHERS));
      const mine = of(owner);
      mine.echoes += 1;
      mine.most += invasions.invaderPenalty(ratio, content) <= -rules.penalty.boost ? 1 : 0;
      if (rng.next() >= invasions.invasionChance(ratio, content)) {
        const prize = invasions.invasionHonor(ratio, 'target', content);
        mine.kept += 1;
        mine.defence += prize.shards;
        mine.honor += prize.honor;
      }
      continue;
    }
    const { one, near } = event;
    const list = near
      .filter(({ at, ratio, guild }) => !taken.has(at) && !guild && invasions.invasionReach(ratio, content) === null && count(`${world[at].owner.id}|${day}`) < rules.limits.received && !today.has(`${one.id}>${world[at].owner.id}|${day}`) && !today.has(`${world[at].owner.id}>${one.id}|${day}`))
      .sort((a, b) => far(a.ratio) - far(b.ratio));
    const shown = list.slice(0, rules.target.shown);
    if (shown.length === 0) continue;
    const weights = shown.map((_, index) => (index + 1) ** HABIT);
    let draw = rng.next() * sum(weights);
    let index = 0;
    while (index < shown.length - 1 && (draw -= weights[index]) > 0) index += 1;
    const pick = shown[index];
    const trip = world[pick.at];
    const ratio = pick.ratio * Math.exp(STRAY * normal());
    taken.add(pick.at);
    today.set(`${trip.owner.id}|${day}`, count(`${trip.owner.id}|${day}`) + 1);
    today.set(`${one.id}>${trip.owner.id}|${day}`, 1);
    const [mine, theirs] = [of(one), of(trip.owner)];
    mine.made += 1;
    mine.up += invasions.invasionSideWord(pick.ratio, content) === 'stronger' ? 1 : 0;
    theirs.received += 1;
    if (rng.next() < invasions.invasionChance(ratio, content)) {
      const prize = prizeOf(ratio);
      const gold = invasions.tollShare(ratio, content) * trip.hours * engine.exploringHourGold(trip.level, content);
      mine.won += 1;
      mine.raid += prize.shards;
      mine.honor += prize.honor;
      mine.gold += gold / engine.exploringHourGold(one.level, content);
      theirs.lost += gold / engine.exploringHourGold(trip.level, content);
    } else {
      const prize = invasions.invasionHonor(ratio, 'target', content);
      theirs.kept += 1;
      theirs.defence += prize.shards;
      theirs.honor += prize.honor;
    }
  }
  return tally;
}

async function days(select) {
  const now = Date.now();
  const began = performance.now();
  const world = await readWorld(select);
  const span = Number(option('hours', 48)) * HOUR;
  const long = span / DAY;
  const found = replayOf(world, now, span);
  const runs = Number(option('runs', 40));
  // Those who play now, and had their Szczelina open all the while.
  const people = world.people.filter((one) => one.seen > now - DAY && one.opened < now - span);
  const groups = groupsOf(people).filter((one) => !one.rest);
  const top = people.filter((one) => one.level >= 240).sort((a, b) => b.power - a.power);
  // Who makes two raids a day or more, as those the steed's price is set for.
  const often = (one) => found.made.filter((raid) => raid.invader === one.id).length >= 2 * long;
  const shown = [
    ...groups.filter((one) => !one.top).map(({ name, list }) => ({ name: name.trim(), list })),
    { name: 'od 240, najsilniejsza jedna trzecia', list: top.slice(0, Math.ceil(top.length / 3)) },
    { name: 'od 240, najsilniejsza dziesiąta część', list: top.slice(0, Math.max(LEAST, Math.round(top.length / 10))) },
    { name: 'wszyscy', list: people },
    ...[['25–99', 25, 99], ['100–199', 100, 199], ['200–239', 200, 239], ['od 240', 240, 9999]].map(([name, low, high]) => ({ name: `robią co najmniej dwa Najazdy dziennie, ${name}`, list: people.filter((one) => one.level >= low && one.level <= high && often(one)) })),
  ];
  const steed = rules.shop.find((one) => one.kind === 'mountSkin').shards;
  console.log(`=== Dzień Najazdów według zasad (ostatnie ${span / HOUR} h do ${new Date(now + HOUR).toISOString().slice(0, 16).replace('T', ' ')}): ${found.made.length} prawdziwych Najazdów, ${found.world.length} wypraw (z tego odtworzonych z samego Najazdu ${few(found.guessed)}), każdy dzień rozegrany ${runs} razy ===`);
  const settled = found.made.filter((raid) => raid.winner);
  console.log('  Naprawdę (dziennie na postać), dla porównania z pierwszym wierszem modelu:');
  for (const { name, list } of shown) {
    if (list.length < LEAST) continue;
    const ids = new Set(list.map((one) => one.id));
    const on = found.made.filter((raid) => ids.has(raid.target));
    const by = found.made.filter((raid) => ids.has(raid.invader));
    const kept = settled.filter((raid) => ids.has(raid.target) && raid.winner === 'target');
    const taken = settled.filter((raid) => ids.has(raid.invader) && raid.winner === 'invader');
    const per = (value) => value / list.length / long;
    console.log(`    ${name} (${list.length}): zakłóconych ${n2(per(on.length))}, obronionych ${n2(per(kept.length))}; Najazdów ${n2(per(by.length))}, wygranych ${n2(per(taken.length))}; Odłamków ${n1(per(sum(kept, (raid) => raid.shards) + sum(taken, (raid) => raid.shards)))}`);
  }
  for (const rule of PROPOSALS) {
    const tallies = Array.from({ length: runs }, (_, seed) => replay(found, rule, seed));
    console.log(`\n== ${rule.name}`);
    for (const { name, list } of shown) {
      if (list.length < LEAST) continue;
      const mean = (key) => sum(tallies, (tally) => sum(list, (one) => tally.get(one.id)?.[key] ?? 0)) / runs / list.length / long;
      const none = sum(tallies, (tally) => list.filter((one) => (tally.get(one.id)?.received ?? 0) + (tally.get(one.id)?.echoes ?? 0) === 0).length) / runs;
      const shards = mean('defence') + mean('raid');
      console.log(
        `  ${name} (${list.length}): zakłóconych ${n2(mean('received'))}${rule.echo ? `, z echem ${n2(mean('echoes'))} (wzmocnionym do oporu ${pct(mean('most') / Math.max(0.001, mean('echoes')))})` : ''}, obronionych ${n2(mean('kept'))}; bez żadnej walki w obronie przez te dni ${pct(none / list.length)}; wygranych Najazdów ${n2(mean('won'))}, na silniejszych ${pct(mean('up') / Math.max(0.001, mean('made')))}; Odłamków ${n1(shards)} (z obron ${n1(mean('defence'))}, z Najazdów ${n1(mean('raid'))}), Honoru ${n1(mean('honor'))}; rumak po ${shards > 0 ? Math.round(steed / shards) : '∞'} dniach; złota z Najazdów ${n2(mean('gold'))}, straconego ${n2(mean('lost'))} godziny własnych wypraw`,
      );
    }
  }
  console.log(`\n  (${((performance.now() - began) / 1000).toFixed(0)} s)`);
}

if (!isMainThread) {
  parentPort.on('message', (jobs) => {
    parentPort.postMessage(
      jobs.map((job) => {
        try {
          return { job, result: tried(job) };
        } catch (error) {
          const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
          return { job, place: `${error?.name}:${places[0] ?? ''}` };
        }
      }),
    );
  });
} else if (process.argv[1]?.endsWith('raids-top-census.mjs')) {
  const select = await openDatabase();
  const mode = option('part', 'counts');
  if (mode === 'counts') await counts(select);
  if (mode === 'fights') await fights(select);
  if (mode === 'day') await days(select);
}
