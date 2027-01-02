// The Portale Systemu (data/portals.json, src/engine/portals.js;
// DECISIONS.md, "Portale Systemu"), from the character level of
// unlocks.json (731 A: the 5th). In each portal the character fights for
// the stage above the highest it has won there, up to its level, as often
// as it likes (the author: "niech będą nieograniczone co do ilości wejść.
// Ograniczeniem będzie trudność"), each fight with its report at once, or a
// few stages at one tap (×5, ×10, "Do oporu", 19.11.2026) with one report
// for them all; the highest stage won it sweeps, its loot at once with no
// fight, sweeps.perDay times a day in each portal, from midnight in Poland
// ("Na czyszczenia (swipe'y) będzie ograniczona ilość - do 5 dziennie").
// The portals pay only their loot and write the creatures fought into the
// Bestiariusz; the page's amounts and those paid are the engine's alike
// (portalAmount and portalLoot, by the character's class level, of no
// account while the portals' lateRewards is false: 1450 A). An entry may
// come at any time: during an exploration, before its report is claimed,
// and during work in a profession. The character fights at full HP with no
// potions and its HP stays as it was.
// Everything is saved in one batch only while the character is as read
// (atomic.js).

import { applyHunt, areaDangers, companionReady, companionsGoingMost, companionStays, fightsBeaten, huntReport, isUnlocked, laterPeriod, portalAmount, portalArea, portalById, portalFight, portalMinutes, portalNext, portalPart, portalSeries, portalSweep, portalSweepAll, portalSweepMany, questPeriod } from '../engine/index.js';
import { atomically, sameVersion } from './atomic.js';
import { characterView, engineCharacter, equippedItems, loadPlayer, requirePlayer, trophiesFor, trophiesWon } from './characters.js';
import { content } from './content.js';
import { toHex } from './encoding.js';
import { ApiError, json, readJson } from './http.js';
import { trimReports } from './reports.js';
import { addedStacks } from './trades.js';
import { weekFor } from './weeks.js';
import { sourceFamePoints } from './fame.js';

const rules = () => content().portals;

function requireUnlocked(row) {
  if (!isUnlocked('portals', row.level, content())) {
    throw new ApiError(403, 'locked', `Portale odblokujesz na poziomie postaci ${content().unlocksById.portals.level}.`);
  }
}

// The character's record of the portals: the highest stage won in each,
// and the day with the sweeps made on it in each.
function recordOf(row) {
  let stored;
  try {
    stored = JSON.parse(row.portals ?? '{}');
  } catch {
    stored = {};
  }
  return { best: stored.best ?? {}, day: stored.day ?? null, swept: stored.swept ?? {} };
}

const today = (now) => questPeriod('daily', now, content()).key;

// The companions a character (`player`) may take into a portal: those hired
// who do not stay in the Kwatery, a wounded one too (a portal takes
// nobody's HP), but never its Drużyna (the author: "Możliwość zabrania
// towarzyszy, ale w tym przypadku - nie drużyn"); at most as many as go on
// explorations. The Labirynt takes them the same way (850 A, labyrinth.js).
// A Drużyna keeps them home only from its explorations: the portals and the
// Labirynt are the character's own, so they come along in a party too
// (players, 18.11.2026: leaving the party "za każdym razem jak chce się
// robić labirynt", the author: „labirynt jeśli automat może być”); until
// then they stayed in the Kwatery there as well (828 B).
export const companionsOf = (player) =>
  (JSON.parse(player.row.settlement ?? '{}').companions ?? [])
    .filter((companion) => !companionStays(companion) && companionReady(companion, true))
    .slice(0, companionsGoingMost(content()));
// The sweeps of a later day leave none for today (laterPeriod in quests.js):
// a request still of the day gone sweeps nothing and writes no day back (the
// code review, 12.11.2026).
const sweptToday = (record, portalId, now) => (laterPeriod(record.day, today(now)) ? rules().sweeps.perDay : record.day === today(now) ? (record.swept[portalId] ?? 0) : 0);

// How many minutes of an exploration a win in the portals of these kinds of
// loot is worth (portalMinutes): one number for each kind named together.
// Told to the nearest ten, as the words say „około”.
const minutesOf = (...loots) => Math.round(portalMinutes(rules().portals.find(({ loot }) => loots.includes(loot)), content()) / 10) * 10;

// The portals for the page: the last stage, the companions the character may take, and each portal with the
// highest stage won, the stage of its next fight (null above the
// character's level or the last stage) with what its win pays, and the
// sweeps left today with what a sweep pays; a Portal Części's amounts with
// the name of the part each stage pays (portalPart: since 1451 A rarer
// parts on higher stages, so the next fight's may not be the sweep's), and
// `part`, one for the whole portal, only for a page still open from before
// that: the next fight's, or the sweep's with no next fight.
function portalsView(player, now) {
  const { row } = player;
  const record = recordOf(row);
  const { sweeps, portals } = rules();
  return {
    sweepsPerDay: sweeps.perDay,
    maxStage: rules().maxStage,
    // How long an exploration brings as much, for the page's words: gold and
    // the camp's resources, and apart, as those four portals pay a fifth less
    // since 2.01.2027 (share), materials and parts.
    lootMinutes: minutesOf('gold', 'resource'),
    pieceMinutes: minutesOf('material', 'part'),
    companions: companionsOf(player).map((companion) => companion.name),
    portals: portals.map((portal) => {
      const best = record.best[portal.id] ?? 0;
      const next = portalNext(best, row.level, content());
      const partOf = (stage) => portalPart(portal, stage, content())?.name ?? null;
      return {
        id: portal.id,
        name: portal.name,
        description: portal.description,
        art: portal.art ?? null,
        loot: portal.loot,
        resource: portal.resource ?? null,
        part: partOf(next ?? best),
        best,
        next,
        nextLoot: next === null ? null : portalAmount(portal, next, true, content(), row.class_level),
        nextPart: next === null ? null : partOf(next),
        sweepLoot: best > 0 ? portalAmount(portal, best, false, content(), row.class_level) : null,
        sweepPart: best > 0 ? partOf(best) : null,
        sweepsLeft: best > 0 ? Math.max(0, sweeps.perDay - sweptToday(record, portal.id, now)) : 0,
      };
    }),
  };
}

export async function getPortals(context) {
  const { player } = await requirePlayer(context);
  requireUnlocked(player.row);
  return json({ portals: portalsView(player, context.now) });
}

function portalOf(body) {
  const portal = portalById(body.portal, content());
  if (!portal) throw new ApiError(400, 'invalid_portal', 'Wybierz portal.');
  return portal;
}

// The loot into its stores: camp resources, materials and parts, each added
// to what is there, as SQL for the characters' UPDATE. A store's stacks go
// in as one JSON object (addedStacks), one bound value however many kinds:
// with three a kind, "Do oporu" in the Portal Materiałów from stage 1 at
// level 129 (93 kinds of materials) went past D1's 100 in a statement, a
// server error at every tap (a player, 1.12.2026).
function storesSql({ resources, materials, parts }) {
  const stores = [
    ['resources', resources],
    ['materials', materials],
    ['parts', parts],
  ].filter(([, found]) => Object.keys(found).length > 0);
  return {
    sql: stores.map(([column]) => `, ${column} = ${addedStacks(column)}`).join(''),
    binds: stores.map(([, found]) => JSON.stringify(found)),
  };
}

// The series a tap fights (data/portals.json, series.options), named by the
// body's `series`; none, a single fight.
function seriesOf(body) {
  if (body.series === undefined || body.series === null) return null;
  const option = rules().series.options.find((one) => one.id === body.series);
  if (!option) throw new ApiError(400, 'invalid_series', 'Wybierz, ile stopni naraz.');
  return option;
}

// { portal, companions, series, from }: a fight for the portal's next stage,
// with the character's companions unless `companions` is false. With
// `series` (data/portals.json, series.options), a few stages at one tap (a
// player's idea, the author: „mądre pomysły”, 19.11.2026): the stages one
// after another, up to the series' count or, for "Do oporu", every stage
// open (portalNext), until the first loss; each fight a single entry's, with
// a seed of its own. A series names the stage it starts from as the page
// saw it (`from`): a second tap, or a page left open while the portal moved
// on, fights nothing (the Labirynt's rooms likewise, labyrinth.js). The
// report comes at once, one for the whole series; the loot and the
// creatures met are saved with it, all in one batch.
export async function enterPortal(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireUnlocked(row);
  const db = context.env.DB;
  const now = context.now;
  const body = await readJson(context.request);
  const portal = portalOf(body);
  const series = seriesOf(body);
  const record = recordOf(row);
  const best = record.best[portal.id] ?? 0;
  const stage = portalNext(best, row.level, content());
  if (stage === null && best >= rules().maxStage) throw new ApiError(409, 'last_stage', 'To ostatni stopień tego portalu. Kolejne stopnie przyjdą później.');
  if (stage === null) throw new ApiError(409, 'level', `Kolejny stopień otworzy się na poziomie postaci ${best + 1}.`);
  if (series && (body.from ?? stage) !== stage) throw new ApiError(409, 'stale_stage', 'Portal zmienił się w międzyczasie. Spróbuj jeszcze raz.');
  const companions = body.companions === false ? [] : companionsOf(player);

  const character = engineCharacter(row);
  const equipped = equippedItems(player);
  // The week of the year of the entry (weeks.js).
  const week = weekFor(row, now);
  // The creatures fought join those the character has met (the Bestiariusz),
  // fight by fight, as tap by tap.
  const met = new Set(JSON.parse(row.met ?? '[]'));
  const most = series ? (series.count ?? Infinity) : 1;
  const fights = [];
  for (let at = stage; at !== null && fights.length < most; ) {
    const area = portalArea(at, content());
    // The Sala trofeów's bonuses for the creatures of the stage's region
    // (up to #295 with the Encyklopedia's trophies), with the creatures met
    // in the fights before it.
    const seen = fights.length === 0 ? player : { ...player, row: { ...row, met: JSON.stringify([...met]) } };
    const trophies = trophiesFor(seen, now, areaDangers(area, content()).map((danger) => danger.monsterId));
    const seed = toHex(crypto.getRandomValues(new Uint8Array(16)));
    const hunt = portalFight({ character, equipped, name: row.name, portalId: portal.id, stage: at, first: true, seed, trophies, companions, week }, content());
    fights.push({ area, seed, hunt });
    for (const fight of hunt.fights) for (const enemy of fight.enemies) met.add(enemy.monsterId);
    at = hunt.portal.won ? portalNext(at, row.level, content()) : null;
  }
  const last = fights[fights.length - 1];
  const fought = last.hunt.portal;
  // A series' fights in one: the last fight, the loot of all, its summary.
  const run = series && portalSeries(fights.map((one) => one.hunt), { best, level: row.level }, content());
  const hunt = run ? run.hunt : last.hunt;
  const highest = run ? run.highest : fought.won ? stage : best;
  const applied = applyHunt(character, hunt, content());

  const base = huntReport({ hunt, applied, character, areaId: last.area.id, startedAt: now, endsAt: now }, content());
  const report = {
    ...base,
    kind: 'portal',
    resultText: fought.text,
    portal: { id: portal.id, name: portal.name, stage: fought.stage, level: fought.level, won: fought.won, first: fought.first, loot: fought.loot, companions: fought.companions },
  };
  // The stage the portal opens next, null when the character's level or the
  // last stage holds it: the report of a stage won offers its fight at the
  // top (the author, 7.11.2026). A portal's fight gives no experience, so
  // the level is the one fought at.
  report.portal.next = portalNext(highest, row.level, content());
  // A series: won with any stage won; at the top the stages won, the loot of
  // all and where and why it stopped, its last fight below.
  if (run) {
    report.result = run.won > 0 ? 'success' : 'escaped';
    report.resultText = run.result;
    report.portal.series = { id: series.id, from: run.from, to: run.to, won: run.won, range: run.range, loot: run.loot, stop: run.stop };
  }
  // The trophies of the creatures beaten in every fight of the series (#343).
  const trophyGain = trophiesWon(row, fights.flatMap((one) => fightsBeaten(one.hunt.fights, content())), `${last.seed}:${row.id}`);
  if (trophyGain.line) report.system = [...report.system, trophyGain.line];
  const summary = {
    portal: { id: portal.id, name: portal.name, stage: fought.stage, loot: run ? run.loot : fought.loot, ...(run && { series: { range: run.range, chip: run.chip } }) },
    areaName: report.areaName,
    minutes: 0,
    result: report.result,
    resultText: report.resultText,
    xp: 0,
    classXp: 0,
    penalty: 0,
    gold: hunt.gold,
    itemsFound: 0,
    resources: hunt.resources,
    materials: report.summary.materials.map(({ name, label, color, count }) => ({ name, label, color, count })),
    timePoints: 0,
    bestFind: null,
    levelAfter: row.level,
    system: report.system,
  };
  const next = { ...record, best: { ...record.best, [portal.id]: highest } };
  const stores = storesSql(hunt);
  const results = await atomically(db, [
    sameVersion(db, row),
    db
      .prepare('INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(row.id, `${row.id}:portal:${last.seed}`, 'portal', now, JSON.stringify(summary), JSON.stringify(report)),
    trimReports(db, row.id, 'portal'),
    db
      .prepare(`UPDATE characters SET gold = gold + ?${stores.sql}${trophyGain.sql}, met = ?, portals = ?, version = version + 1 WHERE id = ?`)
      .bind(hunt.gold, ...stores.binds, ...trophyGain.binds, JSON.stringify([...met]), JSON.stringify(next), row.id),
    ...trophyGain.house(db, now),
  ]);
  const after = await loadPlayer(db, session.userId);
  return json({
    report: { id: results[1].meta.last_row_id, createdAt: now, ...report },
    portals: portalsView(after, now),
    character: characterView(after, now),
  });
}

// "Wyczyść wszystkie" (the author, 7.11.2026): every sweep left today in
// every portal with a stage won, at once, each as a single sweep.
export async function sweepAllPortals(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireUnlocked(row);
  const db = context.env.DB;
  const now = context.now;
  const record = recordOf(row);
  const { perDay } = rules().sweeps;
  const left = rules()
    .portals.map((portal) => ({ portalId: portal.id, stage: record.best[portal.id] ?? 0, count: perDay - sweptToday(record, portal.id, now) }))
    .filter((one) => one.stage > 0 && one.count > 0);
  if (left.length === 0) throw new ApiError(409, 'no_sweeps', 'Na dziś nie ma już czego czyścić. Nowe czyszczenia od północy.');

  const loot = portalSweepAll(left, toHex(crypto.getRandomValues(new Uint8Array(16))), content(), row.class_level);
  const day = today(now);
  const swept = { ...(record.day === day ? record.swept : {}) };
  for (const one of left) swept[one.portalId] = perDay;
  const next = { ...record, day, swept };
  const stores = storesSql(loot);
  await atomically(db, [
    sameVersion(db, row),
    db.prepare(`UPDATE characters SET gold = gold + ?${stores.sql}, portals = ?, version = version + 1 WHERE id = ?`).bind(loot.gold, ...stores.binds, JSON.stringify(next), row.id),
    // The Punkty Sławy of every sweep (fame.js); a new stage brings none.
    ...sourceFamePoints(db, row.id, 'sweep', left.reduce((sum, one) => sum + one.count, 0), now),
  ]);
  const after = await loadPlayer(db, session.userId);
  return json({
    sweep: { swept: loot.swept, text: loot.text },
    portals: portalsView(after, now),
    character: characterView(after, now),
  });
}

// { portal, all }: a sweep of the portal's highest stage won, its plain
// loot at once with no fight, while the day's sweeps last; with `all` every
// one left there today at one tap (since 25.12.2026 there are ten).
export async function sweepPortal(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireUnlocked(row);
  const db = context.env.DB;
  const now = context.now;
  const body = await readJson(context.request);
  const portal = portalOf(body);
  const record = recordOf(row);
  const best = record.best[portal.id] ?? 0;
  if (best === 0) throw new ApiError(409, 'no_stage', 'Najpierw pokonaj pierwszy stopień tego portalu.');
  const swept = sweptToday(record, portal.id, now);
  const left = rules().sweeps.perDay - swept;
  if (left <= 0) throw new ApiError(409, 'no_sweeps', 'Czyszczenia tego portalu na dziś się skończyły. Nowe od północy.');

  const count = body.all === true ? left : 1;
  const seed = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const loot = count > 1 ? portalSweepMany(portal.id, best, count, seed, content(), row.class_level) : portalSweep(portal.id, best, seed, content(), row.class_level);
  const day = today(now);
  const next = { ...record, day, swept: { ...(record.day === day ? record.swept : {}), [portal.id]: swept + count } };
  const stores = storesSql(loot);
  await atomically(db, [
    sameVersion(db, row),
    db.prepare(`UPDATE characters SET gold = gold + ?${stores.sql}, portals = ?, version = version + 1 WHERE id = ?`).bind(loot.gold, ...stores.binds, JSON.stringify(next), row.id),
    // The sweep's Punkty Sławy (fame.js); a new stage brings none.
    ...sourceFamePoints(db, row.id, 'sweep', count, now),
  ]);
  const after = await loadPlayer(db, session.userId);
  return json({
    sweep: { portal: portal.id, stage: best, count, loot: loot.loot, text: loot.text },
    portals: portalsView(after, now),
    character: characterView(after, now),
  });
}
