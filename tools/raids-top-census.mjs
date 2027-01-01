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
//            pairs then really end, over many seeds; and how strengthened one
//            would have to be whom the list holds back as too weak;
//   day      a day of it as it is and by the proposals: the real explorations
//            and the real moments of the raids played again, the rules changed.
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
    `SELECT c.id, c.user_id, c.class_id, c.level, c.xp, c.class_level, c.class_xp, c.points, c.bonus_points, c.position, c.appearance, c.skin, c.skills, c.evolution, c.professions, c.core, c.prefs, c.seen_at,
       (SELECT g.guild_id FROM guild_members g WHERE g.character_id = c.id) AS guild, r.honor, r.shards, r.won, r.defended, r.goods, r.chosen_at, r.changed_at
     FROM rifts r JOIN characters c ON c.id = r.character_id WHERE r.open = 1 AND c.role IN ('player', 'aside') AND c.level >= ?`,
    [content.unlocksById.arena.level],
  );
  const people = [];
  for (let start = 0; start < rows.length; start += 50) {
    const batch = rows.slice(start, start + 50);
    const worn = await select(`SELECT character_id AS c, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${batch.map(() => '?').join(', ')})`, batch.map((row) => row.id));
    for (const { id, user_id: account, guild, seen_at: seen, honor, shards, won, defended, goods, chosen_at: chosen, changed_at: changed, ...row } of batch) {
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
      people.push({ id, account, guild, seen, level: character.level, power: invasions.invasionPower(fighter, content), fighter, honor, shards: shards + bought, won, defended, opened: changed ?? chosen });
    }
  }
  return people;
}

// The explorations written for the list (rift_trips), those over whose report
// waits too: the side's strength and who goes along.
const readTrips = (select) =>
  select(
    `SELECT t.character_id AS id, t.seed, t.level, t.power, t.party, a.minutes, a.started_at AS start, a.ends_at AS end, (SELECT COUNT(*) FROM invasions x WHERE x.target_id = t.character_id AND x.seed = t.seed) AS taken
     FROM rift_trips t JOIN activities a ON a.character_id = t.character_id AND a.seed = t.seed AND a.kind = 'hunt' JOIN rifts r ON r.character_id = t.character_id AND r.open = 1 WHERE a.minutes >= ?`,
    [LONG],
  );

async function readRaids(select) {
  const raids = [];
  for (let last = 0; ; ) {
    const some = await select(
      `SELECT id, target_id AS target, invader_id AS invader, day, created_at AS at, settled_at AS settled, revenge, ratio, winner, json_extract(invader, '$.level') AS level, json_extract(prize, '$.honor') AS honor, json_extract(prize, '$.shards') AS shards,
         json_extract(prize, '$.toll.gold') AS gold, json_extract(prize, '$.toll.percent') AS toll, json_extract(prize, '$.chest.gold') AS chest FROM invasions WHERE id > ? ORDER BY id LIMIT 500`,
      [last],
    );
    raids.push(...some);
    if (some.length < 500) return raids;
    last = some.at(-1).id;
  }
}

// The explorations of an hour or more that have come home since `from`, of
// those with an open Szczelina (each keeps its newest fifty reports).
async function readReports(select, from) {
  // The reports' numbers grow with the time, so the first one is found by halves.
  const top = (await select('SELECT MAX(id) AS id FROM reports'))[0]?.id ?? 0;
  let [low, high] = [0, top];
  while (high - low > 200) {
    const half = Math.floor((low + high) / 2);
    const found = (await select('SELECT id, created_at AS at FROM reports WHERE id >= ? ORDER BY id LIMIT 1', [half]))[0];
    if (!found || found.at >= from) high = half;
    else low = found.id;
  }
  const trips = [];
  for (let last = low; ; ) {
    const some = await select(
      `SELECT id, character_id AS c, created_at AS claimed, json_extract(data, '$.startedAt') AS start, json_extract(data, '$.minutes') AS minutes, json_extract(data, '$.result') AS result, json_extract(data, '$.quick') AS quick, json_extract(data, '$.quarry.id') AS quarry
       FROM reports WHERE kind = 'hunt' AND id > ? AND created_at >= ? AND character_id IN (SELECT character_id FROM rifts WHERE open = 1) ORDER BY id LIMIT 300`,
      [last, from],
    );
    for (const one of some) if (one.minutes >= LONG && !one.quick && !one.quarry) trips.push({ id: one.c, start: one.start, end: Math.min(one.start + one.minutes * 60000, one.claimed), minutes: one.minutes, result: one.result });
    if (some.length < 300) return trips;
    last = some.at(-1).id;
  }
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
  const people = await readPeople(select);
  const byId = new Map(people.map((one) => [one.id, one]));
  const trips = (await readTrips(select)).filter((trip) => byId.has(trip.id));
  const raids = (await readRaids(select)).filter((raid) => raid.winner !== 'none');
  const reports = (await readReports(select, SINCE)).filter((trip) => byId.has(trip.id));
  const groups = groupsOf(people);
  const clock = (time) => new Date(time + HOUR).toISOString().slice(0, 16).replace('T', ' ');
  console.log(`=== Najazdy najsilniejszych (stan na ${clock(now)}; od 0.8.96, czyli od ${clock(SINCE)}) ===`);
  console.log(`  otwarta Szczelina: ${people.length} postaci; w grze przez ostatnią dobę ${few(people.filter((one) => one.seen > now - DAY).length)}; wypraw na liście (w drodze albo czekających na raport) ${few(trips.length)}; długich wypraw z raportów od 0.8.96 ${few(reports.length)}; Najazdów z walką albo w drodze ${few(raids.length)}`);
  for (const { name, list } of groups) {
    console.log(
      `  ${name}: ${few(list.length)} postaci, w grze przez dobę ${few(list.filter((one) => one.seen > now - DAY).length)}; poziom ${spread(list.map((one) => one.level))}; Moc ${spread(list.map((one) => one.power), thousands)}; Honor ${spread(list.map((one) => one.honor))}; zebranych Odłamków ${spread(list.map((one) => one.shards))}`,
    );
  }

  // Everyone's explorations, each with its raid, from the reports and under way.
  const all = new Map(people.map((one) => [one.id, []]));
  for (const trip of [...reports, ...trips.map((trip) => ({ ...trip, open: true }))]) all.get(trip.id).push({ ...trip, raid: null });
  const since = raids.filter((raid) => raid.at >= SINCE);
  let lost = 0;
  for (const raid of since) {
    const trip = all.get(raid.target)?.find((one) => one.start <= raid.at && one.end >= raid.at - 60000);
    if (trip) trip.raid = raid;
    else if (all.has(raid.target)) lost += 1;
  }
  console.log(`  Najazdów bez odnalezionej wyprawy (raport wypadł z Dziennika): ${few(lost)}`);

  // ---- 1. The defences ----
  const first = dayOf(SINCE) + 1;
  const today = dayOf(now);
  const days = Array.from({ length: today - first }, (_, index) => first + index);
  console.log(`\n== 1. Obrony w pełne dni ${keyOf(days[0])} – ${keyOf(days.at(-1))} (dzień gry: taki, w którym postać z otwartą Szczeliną ruszyła na wyprawę od godziny wzwyż)`);
  const played = new Map(
    people.map((one) => [
      one.id,
      days
        .filter((day) => one.opened < startOf(day))
        .map((day) => {
          const out = all.get(one.id).filter((trip) => dayOf(trip.start) === day);
          const received = since.filter((raid) => raid.target === one.id && raid.day === keyOf(day));
          const made = since.filter((raid) => raid.invader === one.id && raid.day === keyOf(day));
          const kept = received.filter((raid) => raid.winner === 'target');
          const taken = made.filter((raid) => raid.winner === 'invader');
          return { day, out, received, made, kept, taken };
        })
        .filter(({ out }) => out.length > 0),
    ]),
  );
  const perDay = ({ name, list }, tell) => {
    const rows = list.flatMap((one) => played.get(one.id));
    const who = list.filter((one) => played.get(one.id).length > 0).length;
    if (who < LEAST) return console.log(`  ${name}: za mało`);
    console.log(`  ${name}: ${tell(rows, who)}`);
  };
  for (const group of groups) {
    perDay(group, (rows, who) => {
      const out = rows.flatMap((row) => row.out);
      const raided = out.filter((trip) => trip.raid).length;
      return `${who} postaci, ${rows.length} dni gry; na dzień gry wypraw ${n1(out.length / rows.length)} (po ${n1(mean(out.map((trip) => trip.minutes)) / 60)} h), zakłóconych ${n2(sum(rows, (row) => row.received.length) / rows.length)}, czyli ${part(raided, out.length)} wypraw; obron wygranych ${n2(sum(rows, (row) => row.kept.length) / rows.length)}; dni bez żadnego Najeźdźcy ${part(rows.filter((row) => row.received.length === 0).length, rows.length)}`;
    });
  }
  console.log('  Przez ostatnie trzy doby (72 h), kto był na choć jednej długiej wyprawie:');
  for (const { name, list } of groups) {
    const out = list.map((one) => ({ one, trips: all.get(one.id).filter((trip) => trip.end >= now - 3 * DAY && one.opened < now - 3 * DAY) })).filter(({ trips: some }) => some.length > 0);
    if (out.length < LEAST) continue;
    const none = out.filter(({ one }) => !raids.some((raid) => raid.target === one.id && raid.at >= now - 3 * DAY));
    console.log(`    ${name.trim()}: ${out.length} postaci, ani jednego Najeźdźcy u ${few(none.length)} (${part(none.length, out.length)}); długich wypraw u nich ${none.length >= LEAST ? middle(none.map(({ trips: some }) => some.length)) : '-'}, u wszystkich ${middle(out.map(({ trips: some }) => some.length))} (połowa)`);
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
  console.log(`\n== 5. Honor i Odłamki na dzień gry, pełne dni ${keyOf(days[0])} – ${keyOf(days.at(-1))}`);
  const gains = (rows) => {
    const at = (list, key) => sum(list.flatMap((row) => row), (raid) => raid[key] ?? 0) / rows.length;
    const kept = rows.map((row) => row.kept);
    const taken = rows.map((row) => row.taken);
    return { made: sum(rows, (row) => row.made.length) / rows.length, received: sum(rows, (row) => row.received.length) / rows.length, won: sum(taken, (list) => list.length) / rows.length, defended: sum(kept, (list) => list.length) / rows.length, shardsKept: at(kept, 'shards'), shardsTaken: at(taken, 'shards'), honorKept: at(kept, 'honor'), honorTaken: at(taken, 'honor') };
  };
  const toldGains = (rows) => {
    const g = gains(rows);
    const shards = g.shardsKept + g.shardsTaken;
    return `Najazdów ${n1(g.made)}, wygranych ${n2(g.won)}; zakłóconych wypraw ${n2(g.received)}, obronionych ${n2(g.defended)}; Odłamków ${n1(shards)} (z obron ${n1(g.shardsKept)}, z Najazdów ${n1(g.shardsTaken)}); Honoru ${n1(g.honorKept + g.honorTaken)} (z obron ${n1(g.honorKept)}, z Najazdów ${n1(g.honorTaken)}); rumak po ${shards > 0 ? Math.round(rules.shop.find((one) => one.kind === 'mountSkin').shards / shards) : '∞'} dniach gry`;
  };
  for (const group of groups) perDay(group, (rows) => toldGains(rows));
  // Those who play about as much: on at least three of the days, two long
  // explorations or more a day and two raids or more.
  const keen = new Set(people.filter((one) => {
    const rows = played.get(one.id);
    return rows.length >= Math.min(3, days.length) && sum(rows, (row) => row.out.length) / rows.length >= 2 && sum(rows, (row) => row.made.length) / rows.length >= 2;
  }).map((one) => one.id));
  console.log('  Kto gra podobnie dużo (trzy dni gry albo więcej, dziennie co najmniej dwie długie wyprawy i dwa Najazdy):');
  for (const group of groups) {
    const list = group.list.filter((one) => keen.has(one.id));
    if (list.length < LEAST) continue;
    const own = list.map((one) => {
      const g = gains(played.get(one.id));
      return { shards: g.shardsKept + g.shardsTaken, honor: g.honorKept + g.honorTaken };
    });
    console.log(`    ${group.name.trim()}: ${list.length} postaci; ${toldGains(list.flatMap((one) => played.get(one.id)))}; Odłamków dziennie ${spread(own.map((one) => one.shards), n1)}; Honoru ${spread(own.map((one) => one.honor), n1)}`);
  }
  // Two characters of one account, each with an open Szczelina.
  const accounts = new Map();
  for (const one of people) accounts.set(one.account, [...(accounts.get(one.account) ?? []), one]);
  const pairs = [...accounts.values()].filter((own) => own.length >= 2).map((own) => {
    const [high, ...others] = [...own].sort((a, b) => b.level - a.level);
    return { high, low: others.sort((a, b) => b.honor - a.honor)[0] };
  }).filter(({ high, low }) => high.level >= 200 && low.level < 200 && high.honor + low.honor > 0);
  console.log(`  Konta z postacią od 200. poziomu i drugą niższą, obie z otwartą Szczeliną: ${few(pairs.length)}`);
  if (pairs.length >= LEAST) {
    const times = pairs.map(({ high, low }) => low.honor / Math.max(1, high.honor));
    const pace = pairs.map(({ high, low }) => (low.honor / Math.max(1, (now - low.opened) / DAY)) / Math.max(0.1, high.honor / Math.max(1, (now - high.opened) / DAY)));
    console.log(`    niższa ma Honoru razy ${spread(times, n1)}; więcej niż wyższa ${few(times.filter((one) => one > 1).length)}, co najmniej dwa razy ${few(times.filter((one) => one >= 2).length)}, pięć razy ${few(times.filter((one) => one >= 5).length)}; na dzień od otwarcia razy ${n1(middle(pace))} (połowa); poziom niższej ${middle(pairs.map(({ low }) => low.level))} (połowa)`);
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
  // that level.
  const usual = new Map(BANDS.map(([name, from, to]) => [name, trips.filter((trip) => byId.get(trip.id).level >= from && byId.get(trip.id).level <= to).map(factor)]));
  const every = [...all.entries()].flatMap(([id, list]) => list.map((trip) => {
    const owner = byId.get(id);
    const known = trips.find((one) => one.id === id);
    const times = known ? factor(known) : middle(usual.get(BANDS[Math.max(0, bandOf(owner.level))][0]));
    return { ...trip, id, owner, level: owner.level, power: owner.power * (times ?? 1.5) };
  }));
  const chosen = since.filter((raid) => !raid.revenge && byId.has(raid.invader) && byId.has(raid.target)).map((raid) => {
    const one = byId.get(raid.invader);
    const list = every
      .filter((trip) => trip.start <= raid.at && trip.end >= raid.at + 60000 && trip.owner.account !== one.account && (!trip.raid || trip.raid.at >= raid.at) && barOf(one, trip.owner, trip) === null)
      .map((trip) => ({ trip, ratio: ratioOf(one, trip) }))
      .sort((a, b) => far(a.ratio) - far(b.ratio));
    const at = list.findIndex(({ trip }) => trip.id === raid.target);
    return { raid, one, list, at, ratio: at >= 0 ? list[at].ratio : null };
  });
  const seen = chosen.filter(({ at }) => at >= 0);
  console.log(`\n== 7. Kogo wybierają z listy: ${chosen.length} Najazdów, lista odtworzona przy ${seen.length}`);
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
// (`list`, `real`) or by wide ones (`beyond`), the time they take, and how
// often the Najeźdźca then wins the last fight over `seeds` of them.
function tried({ kind, at, foe, reckoned, seed, seeds = 0, ratio: kept = null }) {
  const { sides, foes } = workerData;
  const one = sides[at];
  const invader = foes[foe];
  const began = performance.now();
  const ratio = invasions.invasionTrials({ ...invasions.foreseenSide(one.hunt, one.party, content), invader, reckoned, seed }, kind === 'beyond' ? WIDE : content);
  const time = performance.now() - began;
  const side = invasions.invasionSide(one.hunt, one.party);
  const penalty = invasions.invaderPenalty(kept ?? ratio, content);
  const wins = side && seeds > 0 ? mean(Array.from({ length: seeds }, (_, index) => Number(invasions.invasionFight({ ...side, invader, penalty, seed: `raids-top:${seed}:${index}` }, content, { record: false }).winner === 'invader'))) : null;
  return { ratio, time, wins };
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
    jobs.push({ kind: 'real', at, foe: foes.length - 1, level, who: raid.invader, reckoned, ratio: raid.ratio, seed: `${raid.seed}:${raid.invader}`, seeds: 200 });
  }
  const each = Number(option('each', 8));
  const seeds = Number(option('seeds', 60));
  for (const [foe, one] of viewers.entries()) {
    const own = sides.map((side, at) => ({ side, at })).filter(({ side }) => byId.get(side.id).account !== one.account);
    const bar = ({ side }) => barOf(one, byId.get(side.id), side);
    for (const { side, at } of pick(own.filter((pair) => bar(pair) === null), one.level >= 200 ? 2 * each : each)) jobs.push({ kind: 'list', at, foe, level: one.level, who: one.id, reckoned: ratioOf(one, side), seed: `${side.seed}:${one.id}`, seeds });
    for (const { side, at } of pick(own.filter((pair) => bar(pair) === 'weak' && !(one.guild !== null && byId.get(pair.side.id).guild === one.guild)), each)) jobs.push({ kind: 'beyond', at, foe, level: one.level, who: one.id, reckoned: ratioOf(one, side), seed: `${side.seed}:${one.id}` });
  }
  console.log(`=== Co gra przewiduje, a co z tego wychodzi (stan na ${new Date(now + HOUR).toISOString().slice(0, 16).replace('T', ' ')}) ===`);
  console.log(`  wypraw z zapisanym końcem ${few(sides.length)}, z nich dojdzie do końca ${few(sides.filter((one) => one.hunt.result === 'success').length)}; patrzących ${viewers.length}; par: w drodze ${jobs.filter((one) => one.kind === 'real').length}, z listy ${jobs.filter((one) => one.kind === 'list').length}, spoza listy ${jobs.filter((one) => one.kind === 'beyond').length} (${seconds()})`);
  const done = (await shared(jobs, { sides, foes })).map((one) => ({ ...one, target: sides[one.at].level, owner: sides[one.at].id }));
  const enough = (rows, key = 'who') => rows.length >= 5 && new Set(rows.map((row) => row[key])).size >= LEAST;
  const bandsOf = (key) => [['wszyscy', 0, 9999], ...BANDS].map(([name, from, to]) => [name, (row) => row[key] >= from && row[key] <= to]);
  const line = (rows) => {
    const fought = rows.filter((row) => row.wins !== null);
    if (!enough(fought)) return 'za mało';
    const shown = fought.map((row) => invasions.invasionChance(row.kind === 'real' ? row.ratio : row.ratio, content));
    const off = (low, high) => part(fought.filter((row) => row.wins >= low && row.wins < high).length, fought.length);
    return `${fought.length} par, pokazane ${pct(mean(shown))}, naprawdę ${pct(mean(fought.map((row) => row.wins)))} ± ${(100 * Math.sqrt(sum(fought.map((row) => (row.wins - mean(fought.map((other) => other.wins))) ** 2)) / fought.length / fought.length)).toFixed(1)}; naprawdę poniżej 25%: ${off(0, 0.25)}, 25–40%: ${off(0.25, 0.4)}, 40–60%: ${off(0.4, 0.6)}, 60–75%: ${off(0.6, 0.75)}, więcej: ${off(0.75, 1.01)}`;
  };
  const real = done.filter((one) => one.kind === 'real');
  console.log(`\n== 1. Najazdy naprawdę wysłane (${real.length}), ostatnia walka po 200 razy`);
  for (const [name, test] of bandsOf('level')) console.log(`  Najeźdźca ${name}: ${line(real.filter(test))}`);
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
  const every = done.filter((one) => one.kind !== 'real');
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
  const times = done.map((one) => one.time);
  console.log(`\n  czas próbnych walk jednej pary: połowa ${Math.round(middle(times))} ms, dziewięć dziesiątych do ${Math.round(middle(times, 0.9))} ms, najdłużej ${Math.round(Math.max(...times))} ms; przy obrońcy od 200. poziomu połowa ${Math.round(middle(done.filter((one) => one.target >= 200).map((one) => one.time).concat(0)))} ms (${seconds()} od startu)`);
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
}
