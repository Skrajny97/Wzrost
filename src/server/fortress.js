// The Warownia's buildings that the character uses (fortress.js in the
// engine), where FORTRESS is on and the camp has turned into a Warownia.
// The Plac treningowy (420 A): once a day, counted from Polish midnight, a
// training of an hour for each level of the yard, alongside an exploration
// or a profession's work; it gives the class the XP of a quarter of an
// exploration as long at the character's level, claimed once it ends. The
// claim waits while the character explores: the report is made with the
// class it has when it is claimed (hunts.js), so a class level gained on the
// way would count in every fight of it. What the buildings keep is the
// characters.fortress column.

import {
  addCounts,
  applyClassXp,
  blessingPlan,
  campLevels,
  equipBlock,
  gearKey,
  gearSetCount,
  gearSetPlan,
  greenhouseHours,
  greenhouseSince,
  greenhouseStore,
  knownHerbs,
  leavingRack,
  professionState,
  questPeriod,
  samePeriod,
  trainingPlan,
  trainingXp,
} from '../engine/index.js';
import { content } from './content.js';
import { fortressOn } from './features.js';
import { bagCapacityOf, bagPlaces, characterView, engineCharacter, equippedItems, gearSetsOf, loadPlayer, requireNotExploring, requirePlayer, WEAR_ITEM } from './characters.js';
import { herbsOf } from './professions-view.js';
import { atomically, sameVersion } from './atomic.js';
import { ApiError, json, readJson } from './http.js';
import { leafOf, oakNotes, withOakNotes } from './oak.js';
import { rankGoodsOf } from './perks.js';

const HOUR = 3600000;
const stateOf = (row) => JSON.parse(row.fortress ?? '{}');

// "Trenuj": the day's training, from now on, with the XP it will give fixed
// as it starts. Saved only if the character is as read, so two taps start one.
export async function startTraining(context) {
  const { session, player } = await requirePlayer(context);
  const now = context.now;
  const levels = campLevels(player.buildings, now, content());
  const plan = fortressOn() ? trainingPlan(levels, content()) : null;
  if (!plan) throw new ApiError(409, 'no_training_yard', 'Trening wymaga Placu treningowego w Warowni.');
  const row = player.row;
  const state = stateOf(row);
  const day = questPeriod('daily', now, content()).key;
  // Today's, or a later day's (laterPeriod in quests.js): a request still of
  // the day gone starts none and writes no day back (the code review,
  // 12.11.2026).
  if (samePeriod(state.training?.day, day)) throw new ApiError(409, 'trained_today', 'Dzisiejszy trening już był. Następny po północy.');
  if (state.training && !state.training.claimed) throw new ApiError(409, 'training_unclaimed', 'Najpierw odbierz poprzedni trening.');
  const training = { day, startedAt: now, endsAt: now + plan.hours * HOUR, hours: plan.hours, xp: trainingXp(row.level, row.class_level, plan, content()), claimed: false };
  const result = await context.env.DB.prepare('UPDATE characters SET fortress = ?, version = version + 1 WHERE id = ? AND version = ?')
    .bind(JSON.stringify({ ...state, training }), row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
  return json({ character: characterView(await loadPlayer(context.env.DB, session.userId), now) }, 201);
}

// "Odbierz trening": the class XP of the training that has ended, with the
// class's new levels and their Time Points, as after an exploration.
export async function claimTraining(context) {
  const { session, player } = await requirePlayer(context);
  const now = context.now;
  const row = player.row;
  const state = stateOf(row);
  const { training } = state;
  if (!fortressOn() || !training || training.claimed) throw new ApiError(409, 'no_training', 'Nie ma treningu do odebrania.');
  if (training.endsAt > now) throw new ApiError(409, 'not_finished', 'Trening jeszcze trwa.');
  if (player.activity?.kind === 'hunt') {
    throw new ApiError(409, 'training_exploring', 'Trening odbierzesz po odebraniu raportu z wyprawy.');
  }
  const applied = applyClassXp(engineCharacter(row), training.xp, content());
  const result = await context.env.DB.prepare(
    'UPDATE characters SET class_level = ?, class_xp = ?, time_points = time_points + ?, fortress = ?, version = version + 1 WHERE id = ? AND version = ?',
  )
    .bind(applied.classLevel, applied.classXp, applied.timePoints, JSON.stringify({ ...state, training: { ...training, claimed: true } }), row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
  return json({ trained: { xp: training.xp, messages: applied.messages }, character: characterView(await loadPlayer(context.env.DB, session.userId), now) });
}

// The Ołtarz Systemu (424 A, 425 A, 580): once a day one of its three
// blessings, for 4 fights of explorations a level, used up as the reports
// are claimed (hunts.js). A new day's choice takes the place of what is left
// of the day before.
export async function chooseBlessing(context) {
  const { session, player } = await requirePlayer(context);
  const now = context.now;
  const body = await readJson(context.request);
  const plan = fortressOn() ? blessingPlan(campLevels(player.buildings, now, content()), content()) : null;
  if (!plan) throw new ApiError(409, 'no_altar', 'Błogosławieństwo daje Ołtarz Systemu w Warowni.');
  const altar = content().buildings.find((building) => building.effect.kind === 'blessing');
  // All three at once, once a week, with the oak's privilege (oak.js).
  const week = questPeriod('weekly', now, content()).key;
  const all = body.kind === 'all' && leafOf(player.row, 'two-blessings') > 0 && oakNotes(player.row).blessings !== week;
  const choice = all ? { id: 'all' } : altar.blessings.find((one) => one.id === body.kind);
  if (!choice) throw new ApiError(400, 'invalid_blessing', 'Nie ma takiego błogosławieństwa.');
  const row = player.row;
  const state = stateOf(row);
  const day = questPeriod('daily', now, content()).key;
  if (samePeriod(state.blessing?.day, day)) throw new ApiError(409, 'blessed_today', 'Dzisiejsze błogosławieństwo już wybrane. Następne po północy.');
  const blessing = { day, kind: choice.id, bonus: plan.bonus, left: plan.fights };
  const settlement = all ? JSON.stringify(withOakNotes(JSON.parse(row.settlement ?? '{}'), { blessings: week })) : row.settlement;
  const result = await context.env.DB.prepare('UPDATE characters SET fortress = ?, settlement = ?, version = version + 1 WHERE id = ? AND version = ?')
    .bind(JSON.stringify({ ...state, blessing }), settlement, row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
  return json({ character: characterView(await loadPlayer(context.env.DB, session.userId), now) }, 201);
}

// The Zielarstwo level the Szklarnia grows with.
const herbalismOf = (row) => professionState(JSON.parse(row.professions ?? '{}'), content().gathering.profession).level;

// Saves the Szklarnia's state and the herbs collected, only if the character
// is as read.
async function saveGreenhouse(context, row, state, herbs) {
  const result = await context.env.DB.prepare('UPDATE characters SET fortress = ?, herbs = ?, version = version + 1 WHERE id = ? AND version = ?')
    .bind(JSON.stringify(state), JSON.stringify(herbs), row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
}

// What the store holds, all of it into the bag, where herbs take no places
// (the author, 29.11.2026: „zioła muszą przestać zajmować miejsce w
// plecaku”): the herbs after, the count taken, and the store's new start.
// With `share` the second herb's, of the oak's privilege (oak.js).
function harvest(player, levels, state, now, share = 1) {
  const kept = share < 1 ? state.greenhouse?.second : state.greenhouse;
  const store = greenhouseStore(levels, kept, herbalismOf(player.row), now, content(), rankGoodsOf(player.row, 'herbalists'), share);
  if (!store || store.amount < 1) return { herbs: herbsOf(player.row), taken: 0, since: kept?.since ?? now, store };
  const taken = store.amount;
  return { herbs: addCounts(herbsOf(player.row), { [store.herb]: taken }), taken, since: greenhouseSince(store, taken, now), store };
}

// The herb the Szklarnia grows, one known from Zielarstwo, changed at any
// time: what has grown of the one before goes to the bag first.
export async function chooseGreenhouseHerb(context) {
  const { session, player } = await requirePlayer(context);
  const now = context.now;
  const body = await readJson(context.request);
  const levels = campLevels(player.buildings, now, content());
  if (!fortressOn() || greenhouseHours(levels, content()) <= 0) throw new ApiError(409, 'no_greenhouse', 'Zioła hoduje Szklarnia w Warowni.');
  const row = player.row;
  if (!knownHerbs(herbalismOf(row), content()).some((herb) => herb.id === body.herb)) {
    throw new ApiError(400, 'unknown_herb', 'Szklarnia hoduje tylko zioła znane z Zielarstwa.');
  }
  const state = stateOf(row);
  // `second`: the herb beside it, slower, with the oak's privilege (oak.js).
  const second = body.second === true;
  const slow = leafOf(row, 'second-herb');
  if (second && slow === 0) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  if (body.herb === (second ? state.greenhouse?.herb : slow > 0 && state.greenhouse?.second?.herb)) throw new ApiError(409, 'grows_already', 'To zioło już tu rośnie.');
  const { herbs, taken } = harvest(player, levels, state, now, second ? slow : 1);
  const next = { herb: body.herb, since: now };
  await saveGreenhouse(context, row, { ...state, greenhouse: second ? { ...state.greenhouse, second: next } : { ...next, ...(state.greenhouse?.second && { second: state.greenhouse.second }) } }, herbs);
  return json({ collected: taken, character: characterView(await loadPlayer(context.env.DB, session.userId), now) }, 201);
}

// A request's body, {} where it has none.
const optionalJson = async (request) => ((request.headers.get('Content-Type') ?? '').startsWith('application/json') ? readJson(request) : {});

// "Zbierz": the herbs grown, all into the bag.
export async function collectGreenhouse(context) {
  const { session, player } = await requirePlayer(context);
  const now = context.now;
  const levels = campLevels(player.buildings, now, content());
  const row = player.row;
  const state = stateOf(row);
  // „Zbierz” of the second herb too (`second`), with the oak's privilege.
  const second = (await optionalJson(context.request)).second === true;
  const slow = leafOf(row, 'second-herb');
  if (second && slow === 0) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { herbs, taken, since, store } = harvest(player, levels, state, now, second ? slow : 1);
  if (!fortressOn() || !store || store.amount < 1) throw new ApiError(409, 'nothing_grown', 'W Szklarni nic jeszcze nie urosło.');
  await saveGreenhouse(context, row, { ...state, greenhouse: { ...state.greenhouse, ...(second ? { second: { ...state.greenhouse.second, since } } : { since }) } }, herbs);
  return json({ collected: { herb: store.herb, name: content().herbsById[store.herb].name, count: taken }, character: characterView(await loadPlayer(context.env.DB, session.userId), now) });
}

// The Zbrojownia (421 A): "Zapisz zestaw" keeps what the character wears,
// under a name the player gives, in one of the sets the building has, and
// "Załóż zestaw" puts one on with a tap, where the equipment may be changed
// by hand. The items of the sets not worn hang on its racks, out of the
// bag; "Usuń zestaw" empties one. What a change takes off the racks or off
// the character goes to the bag, and the change waits while it does not fit.
const armory = () => content().buildings.find((building) => building.fortress && building.effect.kind === 'gearSets');

// The set asked for, the sets, and the bag's free places.
function armoryRequest(player, now, body) {
  const levels = campLevels(player.buildings, now, content());
  const count = fortressOn() ? gearSetCount(levels, content()) : 0;
  if (count <= 0) throw new ApiError(409, 'no_armory', 'Zestawy ekwipunku zapisuje Zbrojownia w Warowni.');
  const index = body.index;
  if (!Number.isInteger(index) || index < 0 || index >= count) throw new ApiError(400, 'invalid_set', 'Nie ma takiego zestawu.');
  return { index, sets: gearSetsOf(player.row), room: bagCapacityOf(player, now) - bagPlaces(player) };
}

// The set's name: the player's, without control characters or extra
// spaces, cut to the length the data allows, or "Zestaw N".
function setName(name, index) {
  const { gearSets } = armory();
  const clean = typeof name === 'string' ? name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, gearSets.nameLength).trim() : '';
  return clean || gearSets.name.replace('{n}', index + 1);
}

// Saves the sets with set `index` as `next`, only if the character is as read.
async function saveSet(context, row, sets, index, next) {
  const after = Array.from({ length: Math.max(sets.length, index + 1) }, (_, at) => (at === index ? next : (sets[at] ?? null)));
  const result = await context.env.DB.prepare('UPDATE characters SET fortress = ?, version = version + 1 WHERE id = ? AND version = ?')
    .bind(JSON.stringify({ ...stateOf(row), sets: after }), row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
}

export async function saveGearSet(context) {
  const { session, player } = await requirePlayer(context);
  const now = context.now;
  const body = await readJson(context.request);
  const { index, sets, room } = armoryRequest(player, now, body);
  const worn = equippedItems(player).map((item) => item.id);
  if (worn.length === 0) throw new ApiError(409, 'nothing_worn', 'Załóż coś, zanim zapiszesz zestaw.');
  const next = { name: setName(body.name, index), items: worn };
  const down = leavingRack(sets, index, next, player.items).length;
  if (down > 0 && down > room) throw new ApiError(409, 'bag_full', 'Plecak nie zmieści rzeczy zdjętych ze stojaka.');
  await saveSet(context, player.row, sets, index, next);
  return json({ character: characterView(await loadPlayer(context.env.DB, session.userId), now) }, 201);
}

export async function clearGearSet(context) {
  const { session, player } = await requirePlayer(context);
  const now = context.now;
  const body = await readJson(context.request);
  const { index, sets, room } = armoryRequest(player, now, body);
  if (!sets[index]) throw new ApiError(409, 'empty_set', 'Ten zestaw jest pusty.');
  const down = leavingRack(sets, index, null, player.items).length;
  if (down > 0 && down > room) throw new ApiError(409, 'bag_full', 'Plecak nie zmieści rzeczy zdjętych ze stojaka.');
  await saveSet(context, player.row, sets, index, null);
  return json({ character: characterView(await loadPlayer(context.env.DB, session.userId), now) });
}

export async function wearGearSet(context) {
  const { session, player } = await requirePlayer(context);
  const now = context.now;
  requireNotExploring(player, now);
  const body = await readJson(context.request);
  const { index, sets, room } = armoryRequest(player, now, body);
  const { row } = player;
  const plan = gearSetPlan(sets, index, player.items);
  // Only what the character may wear now (as equipItem asks, the level
  // lock too).
  const wear = plan.wear.filter((item) => equipBlock(item, gearKey(row.class_id, row.evolution, content()), row.class_level, content(), row.level) === null);
  if (wear.length === 0) throw new ApiError(409, 'empty_set', 'W tym zestawie nie ma niczego do założenia.');
  if (plan.toBag.length > 0 && plan.toBag.length > room) throw new ApiError(409, 'bag_full', 'Plecak nie zmieści zdejmowanych rzeczy.');
  const db = context.env.DB;
  // Only while the character is as read (its sets and its bag), and the
  // version moves on, as with the sets saved: so a change of the sets or of
  // the bag at the same moment cannot put more into it than it holds.
  await atomically(db, [
    sameVersion(db, row),
    db.prepare('UPDATE items SET slot = NULL WHERE character_id = ? AND slot IS NOT NULL').bind(row.id),
    ...wear.map((item) => db.prepare(WEAR_ITEM).bind(item.slot, item.id, row.id)),
    db.prepare('UPDATE characters SET version = version + 1 WHERE id = ?').bind(row.id),
  ]);
  return json({ character: characterView(await loadPlayer(db, session.userId), now) });
}
