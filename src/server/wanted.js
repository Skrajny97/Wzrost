// Poszukiwani in the Osada (data/settlement.json, wanted;
// src/engine/wanted.js; DECISIONS.md, "Poszukiwani"; the author's 619 B):
// the sołtys's wanted posters of the day, one in hand at a time, its target
// met on the explorations of its place (hunts.js), and the bounty claimed
// from the sołtys once it has fallen. The Osada's record keeps `wanted`:
// the day, what the day's posters are drawn from (`basis`: the class level
// and the place the Sala prób opened, as the day's first look found them),
// the posters done that day, the poster taken (`beaten` once its target
// fell) and the posters drawn anew by their dice that day (`rerolled`, by
// the id of each one drawn away, 24.11.2026).

import { laterPeriod, materialView, questPeriod, rerollPoster, samePeriod, swappedPosters, wantedChoices, wantedName, wantedOf, wantedPlace, wantedPosters, wantedRerolls, wantedTarget, wantedTrophy, weekCount } from '../engine/index.js';
import { atomically, sameVersion } from './atomic.js';
import { characterView, loadPlayer, requirePlayer, settlementBoard } from './characters.js';
import { content } from './content.js';
import { sourceFamePoints } from './fame.js';
import { brotherhoodsOn } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { leafOf, oakNotes, withOakNotes, worthAcorn } from './oak.js';
import { afterOrder, withRelation } from './relations.js';
import { requireOpen, settlementOf, settlementView } from './settlement.js';
import { hallRecord } from './trial-hall.js';
import { weekFactorFor } from './weeks.js';

const today = (now) => questPeriod('daily', now, content()).key;

// What the player chose for the posters (the oak's Wybrany region, oak.js):
// `highest`, `sign` or a place's id (wantedPlace in the engine), or null for
// the places the game chooses.
const choiceOf = (row) => (leafOf(row, 'own-posters') > 0 ? (oakNotes(row).posters ?? null) : null);

// The places it may be: of as many of its highest lands as the privilege's
// number says.
const placesOf = (row) => wantedChoices(row.class_level, content(), leafOf(row, 'own-posters'), hallRecord(row).early);

// The record for `day`: what its posters are drawn from, those done that
// day and the one in hand. The day's posters are those of its first look
// (wantedToKeep), so a class level or a place the Sala prób opens later that
// day hangs no new ones (the code review: a place opened after the day's
// four bounties brought more); without a basis kept for the day, it is the
// character as it is now. The posters are drawn by the engine's rule of the
// moment, so a day drawn before 12.11.2026, without the newest land (its
// basis with `lands`, left out now), has them drawn anew from the same first
// look (the author: „Albo generuj nowych poszukiwanych albo po prostu
// poustawiaj ich tez z lepszymi nagrodami w wyzszych lokacjach”), and so is
// a day drawn before 20.11.2026, from the highest places, or by whole
// lands in 0.4.77–0.4.79, now a few places lower (the author: „z 5-10 lvli
// niżej niż odblokowane regiony wewnętrzne na niskich lvlach i z 15 na
// wyższych lvlach”). The poster in hand stays as it was taken, its place
// and bounty too (wantedView).
//
// A record of a later day stays the record (laterPeriod in quests.js): a
// request still of the day before, met by the record the next day's first
// look kept, goes by it, so it neither opens again the posters done that
// day, whose bounties were claimed, nor writes its own day over it (the
// code review, 12.11.2026).
function recordOf(row, stored, now) {
  const record = stored.wanted ?? {};
  const day = today(now);
  const at = laterPeriod(record.day, day) ? record.day : day;
  const same = record.day === at;
  return {
    day: at,
    basis: same && record.basis ? basisOf(record.basis.classLevel, record.basis.early, record.basis.place ?? record.basis.land) : freshBasis(row, choiceOf(row), now),
    done: same ? (record.done ?? []) : [],
    taken: record.taken ?? null,
    // The day's dice: a new day has its rerolls anew (wantedRerolls).
    ...(same && record.rerolled && { rerolled: record.rerolled }),
  };
}

const basisOf = (classLevel, early, place) => ({ classLevel, early, ...(place && { place }) });

// What a day's posters are drawn from as the character is now, with the
// place its `choice` stands for today.
const freshBasis = (row, choice, now) => basisOf(row.class_level, hallRecord(row).early, wantedPlace(choice, placesOf(row), now, content()));

// The day's posters as drawn first, from the record's basis.
const firstPosters = (row, record) => wantedPosters(record.basis.classLevel, record.day, row.id, content(), record.basis.early, record.basis.place ?? null);

// The day's posters, those drawn anew by their dice in their places.
const postersOf = (row, record) => swappedPosters(firstPosters(row, record), record.rerolled);

// The record the Osada's first look of a day keeps (getSettlement in
// settlement.js), as the Koło Fortuny keeps its pool's basis; null when the
// day's is kept already or the game has no posters.
export function wantedToKeep(row, stored, now) {
  if (!wantedOf(content())) return null;
  const day = today(now);
  if (samePeriod(stored.wanted?.day, day) && stored.wanted.basis) return null;
  return recordOf(row, stored, now);
}

// How many of the day's posters still have their target standing (neither
// done nor beaten), and how many posters a day hangs, for the narrator's
// quests of wanted targets (activitiesLeft in characters.js); null where
// the game has no posters. Without the harsh one, which a quest never asks
// for: it may well be too strong for the character that day.
export function wantedLeft(row, now) {
  if (!wantedOf(content())) return null;
  const record = recordOf(row, settlementOf(row), now);
  const posters = postersOf(row, record).filter((poster) => !poster.harsh);
  const standing = posters.filter((poster) => !record.done.includes(poster.id) && !(record.taken?.beaten && record.taken.id === poster.id));
  return { left: standing.length, perDay: posters.length };
}

// What a poster is worth to the oak and the brotherhoods: the rules'
// reputation, the harsh one's its own.
const reputationOf = (poster, rules) => (poster.harsh ? rules.harsh.reputation : rules.reputation);

// A poster's name in the request's language (wantedName in the engine).
const posterName = (poster) => wantedName(poster, content());

// A poster for the page, with its place's name and levels; the harsh one with
// how much of the oak's acorn its own bounty brings, in percent.
function posterView(row, poster, state) {
  const area = content().areasById[poster.areaId];
  return {
    id: poster.id,
    kind: poster.kind,
    areaId: poster.areaId,
    areaName: area.name,
    levels: `${area.minLevel}–${area.maxLevel}`,
    monsterId: poster.monsterId,
    name: posterName(poster),
    female: poster.female,
    ...(poster.harsh && { harsh: true, acorn: worthAcorn(row, reputationOf(poster, wantedOf(content()))) }),
    gold: poster.gold,
    // The material its creature leaves (wantedTrophy); an outlaw leaves loot.
    material: poster.kind === 'creature' && wantedTrophy(poster.monsterId, content()) ? materialView(wantedTrophy(poster.monsterId, content()), 1, content()).label : null,
    state,
  };
}

const stateOf = (poster, done, taken) => (done.includes(poster.id) ? 'done' : taken?.id === poster.id ? (taken.beaten ? 'beaten' : 'taken') : 'open');

// The posters of the day for the Osada's page, each open, taken, beaten
// (its bounty waiting) or done, and a poster of an earlier day still in
// hand; null where the game has no posters. A poster of the day in hand
// that its posters no longer have, drawn before they were drawn anew
// (12.11.2026, 20.11.2026), stays with them, first; one they still have
// shows as it was taken, with the bounty it brings (claimWanted).
export function wantedView(row, stored, now) {
  const rules = wantedOf(content());
  if (!rules) return null;
  const record = recordOf(row, stored, now);
  const { done, taken } = record;
  const posters = postersOf(row, record).map((poster) => posterView(row, taken?.id === poster.id ? taken : poster, stateOf(poster, done, taken)));
  const apart = taken && !posters.some((poster) => poster.id === taken.id) ? posterView(row, taken, taken.beaten ? 'beaten' : 'taken') : null;
  const ofDay = Boolean(apart) && taken.id.startsWith(`${record.day}:`);
  const { meet: _a, won: _b, trophy: _c, loot: _d, ...texts } = rules.texts;
  return {
    texts,
    // How much of the oak's acorn a bounty brings, in percent.
    acorn: worthAcorn(row, rules.reputation),
    backdrop: rules.backdrop ?? null,
    posters: ofDay ? [apart, ...posters] : posters,
    earlier: ofDay ? null : apart,
    holding: Boolean(taken),
    // The dice's rerolls left today (24.11.2026): an open poster has its die.
    reroll: wantedRerolls(record.rerolled, content()),
    choice: leafOf(row, 'own-posters') > 0 ? choiceView(row, record, now) : null,
  };
}

// The choice of the posters' place with the oak's Wybrany region, for the
// page: what is chosen and the place it stands for now (`place`), both null
// where the sołtys chooses, whether today's posters can still change
// (`now`), and the places it may be, the highest first.
function choiceView(row, record, now) {
  const places = placesOf(row);
  const place = wantedPlace(choiceOf(row), places, now, content());
  return { chosen: place && choiceOf(row), place, now: untouched(record), places };
}

// Whether the day's posters are all as they were drawn: none taken, done or
// drawn anew, so another place's may take theirs.
const untouched = (record) => record.done.length === 0 && !record.taken && !record.rerolled;

// POST /api/settlement/wanted/place { place }: where the day's posters are
// from (null: the places the game chooses; `highest`, `sign` or a place's
// id), with the oak's Wybrany region: today's at once while they are
// untouched, otherwise from the next day on, so a day never has two sets of
// them.
export async function chooseWantedPlace(context) {
  const { session, row, stored, record } = await start(context);
  if (leafOf(row, 'own-posters') === 0) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { place = null } = await readJson(context.request);
  if (![null, 'highest', 'sign', ...placesOf(row)].includes(place)) throw new ApiError(400, 'invalid_place', 'Wybierz region z listy.');
  const wanted = untouched(record) ? { ...record, basis: freshBasis(row, place, context.now) } : record;
  return json(await save(context, session, row, { ...withOakNotes(stored, { posters: place }), wanted }));
}

// The poster an exploration of `area` sets out with (beginHunt): the one in
// hand for that place while its target stands, with the trophy its
// variant would leave now; null otherwise.
export function wantedGoing(row, stored, area) {
  const taken = stored.wanted?.taken;
  if (!wantedOf(content()) || !taken || taken.beaten || taken.areaId !== area.id) return null;
  const trophy = taken.kind === 'creature' ? wantedTrophy(taken.monsterId, content()) : null;
  return { id: taken.id, kind: taken.kind, areaId: taken.areaId, monsterId: taken.monsterId, name: posterName(taken), female: taken.female, level: taken.level, ...(taken.harsh && { harsh: true }), ...(trophy && { trophy }) };
}

// The wanted target of a Drużyna's trip for one member's claim (hunts.js:
// finishHunt), as simulateHunt takes it (the author, 10.11.2026: „chcemy
// zrobić większy focus na drużynę, ergo poszukiwanych powinno moc sie
// znajdywac nawet w drużynie, szczególnie mając tych samych”): the trip's
// target as the trip keeps it, so it is the same foe in every member's
// fights, its name in the claim's language; with the id and the trophy of
// the member's own poster in hand for it (kept with its exploration at the
// start), which the target's fall fulfils, or, held by others only, as a
// foe (`own` false), paid as its fight is and nothing more. Null when the
// trip seeks none (tripWanted in the engine; parties.js).
export function wantedOnTrip(trip, options) {
  const target = trip.encounter?.wanted;
  if (!wantedOf(content()) || !target) return null;
  const own = wantedTarget(options.wanted, target) ? options.wanted : null;
  return { ...target, name: posterName(target), ...(own ? { id: own.id, ...(own.trophy && { trophy: own.trophy }) } : { own: false }) };
}

// The Osada's record after an exploration whose wanted target fell: the
// poster still in hand is beaten (settlementAfterHunt in hunts.js). One no
// longer in hand (given back on the way, which explorations set out before
// 0.1.68 still allowed) is done for its day all the same, with no bounty, so
// it is never taken again for its target and loot once more (the code
// review); a poster of a day gone by needs no mark, as nobody takes it.
export function wantedAfterHunt(stored, hunt) {
  const sighting = hunt.wanted;
  if (!sighting?.beaten) return null;
  const record = stored.wanted ?? {};
  if (record.taken?.id === sighting.id) return { ...record, taken: { ...record.taken, beaten: true } };
  const done = record.done ?? [];
  const day = sighting.id.slice(0, sighting.id.indexOf(':'));
  return record.day === day && !done.includes(sighting.id) ? { ...record, done: [...done, sighting.id] } : null;
}

// The Osada saved only while the character is as read, with `also`, what
// comes with the change (a bounty's Punkty Sławy, fame.js), in one batch
// (atomic.js).
async function save(context, session, row, next, extra = { gold: 0, time: 0 }, also = []) {
  const db = context.env.DB;
  const changed = () => new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
  const [, result] = await atomically(
    db,
    [
      sameVersion(db, row),
      db.prepare('UPDATE characters SET gold = gold + ?, time_points = time_points + ?, settlement = ?, version = version + 1 WHERE id = ? AND version = ?').bind(extra.gold, extra.time, JSON.stringify(next), row.id, row.version),
      ...also,
    ],
    changed,
  );
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(context.env.DB, session.userId);
  return { settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now), character: characterView(after, context.now) };
}

// What every request about the posters starts from: the day's record and
// the poster the character's exploration set out with (`carried`), while it
// goes on or its report waits.
async function start(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'board');
  const rules = wantedOf(content());
  if (!rules) throw new ApiError(404, 'not_found', 'Listów gończych jeszcze nie ma.');
  const stored = settlementOf(row);
  const carried = player.activity?.kind === 'hunt' ? (JSON.parse(player.activity.options ?? '{}').wanted?.id ?? null) : null;
  return { session, row, rules, stored, record: recordOf(row, stored, context.now), carried };
}

// POST /api/settlement/wanted { posterId }: takes one of the day's posters,
// while no other is in hand, and none other than the one an exploration
// under way set out with.
export async function takeWanted(context) {
  const { session, row, rules, stored, record, carried } = await start(context);
  const body = await readJson(context.request);
  if (record.taken) throw new ApiError(409, 'holding', rules.texts.one);
  if (carried && carried !== body.posterId) throw new ApiError(409, 'carried', rules.texts.carried);
  const poster = postersOf(row, record).find((one) => one.id === body.posterId);
  if (!poster || record.done.includes(poster.id)) throw new ApiError(404, 'no_poster', rules.texts.gone);
  return json(await save(context, session, row, { ...stored, wanted: { ...record, taken: { ...poster, beaten: false } } }));
}

// POST /api/settlement/wanted/drop: gives the poster in hand back, while
// its target still stands and no exploration under way set out with it (its
// target may come on the way: the code review); a poster of the day may be
// taken again.
export async function dropWanted(context) {
  const { session, row, rules, stored, record, carried } = await start(context);
  const { taken } = record;
  if (!taken) throw new ApiError(409, 'not_holding', rules.texts.gone);
  if (taken.beaten) throw new ApiError(409, 'beaten', rules.texts.claimFirst);
  if (carried === taken.id) throw new ApiError(409, 'carried', rules.texts.carried);
  return json(await save(context, session, row, { ...stored, wanted: { ...record, taken: null } }));
}

// POST /api/settlement/wanted/reroll { posterId }: a poster's die
// (24.11.2026; a player's idea, „możliwość rollowania tablicy zleceń /
// poszukiwani”, and the author: „potrzeba jeszcze przelosowania tablicy
// poszukiwanych oraz zleceń (zamiast odrzucania i czekania 12 godzin)”):
// one of the day's posters still open, not in hand, not done, nor the one
// an exploration under way set out with, drawn anew at once for a target
// the day has not had (rerollPoster in the engine), for free while the
// day's rerolls last (wantedRerolls). The record is saved only if the
// character is as read, so two taps at once draw once.
export async function rerollWanted(context) {
  const { session, row, rules, stored, record, carried } = await start(context);
  const body = await readJson(context.request);
  if (record.taken?.id === body.posterId || carried === body.posterId) throw new ApiError(409, 'held', rules.texts.rerollHeld);
  const posters = postersOf(row, record);
  const poster = posters.find((one) => one.id === body.posterId);
  if (!poster) throw new ApiError(404, 'no_poster', rules.texts.gone);
  if (record.done.includes(poster.id)) throw new ApiError(409, 'done', rules.texts.rerollDone);
  const rerolled = record.rerolled ?? {};
  if (wantedRerolls(rerolled, content()).left === 0) throw new ApiError(409, 'reroll_limit', rules.texts.rerollLimit);
  const seen = [...firstPosters(row, record), ...Object.values(rerolled), ...(record.taken ? [record.taken] : [])];
  const basis = { classLevel: record.basis.classLevel, day: record.day, seed: row.id, early: record.basis.early, place: record.basis.place ?? null };
  const fresh = rerollPoster(basis, poster, seen, Object.keys(rerolled).length + 1, content());
  if (!fresh) throw new ApiError(409, 'no_other', rules.texts.rerollNone);
  return json(await save(context, session, row, { ...stored, wanted: { ...record, rerolled: { ...rerolled, [poster.id]: fresh } } }));
}

// POST /api/settlement/wanted/claim: the sołtys pays the bounty of the
// poster whose target fell: its gold, the Time Points and the relation with the sołtys (with the
// glade the brotherhood's reputation too); the poster is done.
export async function claimWanted(context) {
  const { session, row, rules, stored, record } = await start(context);
  const { day, done, taken } = record;
  if (!taken?.beaten) throw new ApiError(409, 'not_beaten', rules.texts.notBeaten);
  // With the glade the brotherhood's reputation, with the week's share (weeks.js).
  const worth = reputationOf(taken, rules);
  const reputation = weekCount(worth, weekFactorFor(row, context.now, 'reputation'), `wanted:${taken.id}`);
  const next = {
    ...withRelation(row, afterOrder(row, stored, worth, { [rules.brotherhood]: reputation }), { [rules.resident]: rules.relationGain }, context.now),
    wanted: { ...record, done: taken.id.startsWith(`${day}:`) ? [...done, taken.id] : done, taken: null },
  };
  const { gold } = taken;
  const time = rules.timePoints;
  const saved = await save(context, session, row, next, { gold, time }, sourceFamePoints(context.env.DB, row.id, 'wanted', 1, context.now));
  return json({ ...saved, claimed: { gold, timePoints: time, ...(brotherhoodsOn() && { reputation }) } });
}
