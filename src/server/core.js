// The Rdzeń and its Artefakty (src/engine/core.js, data/labyrinth.json,
// core; DECISIONS.md, "Labirynt Systemu i Rdzeń", 858–865), where the
// Labirynt is on (features.js), once the character has beaten its first
// guardian of the Labirynt (labyrinth.js). The Artefakty it has not absorbed
// wait in its Skrytka Rdzenia (core_artifacts, migration 0123), with no
// limit and out of the bag; those absorbed, its Odłamki and its gem are kept
// in the character's row (`core`, coreOf in characters.js). Absorbing,
// dissolving and upgrading an absorbed Artefakt change what the character's
// fights are counted with, so they wait while it is on an exploration, as
// its gear does (requireNotExploring); upgrading
// and breaking one in the Skrytka can come at any time. The Artefakty and
// the Odłamki are the character's own (865 A): no Targowisko, Wymiana or
// Skrzynia Konta takes them. Everything is saved in one batch only while
// the character is as read (atomic.js).

import {
  artifactUpgradeCost,
  artifactView,
  bestAbsorb,
  bestUpgrades,
  breakShards,
  coreEffectLines,
  coreEffects,
  coreGemBonus,
  corePowers,
  coreSockets,
  createRng,
  dissolveShards,
  freeSockets,
  gearKey,
  gemView,
  knownArtifact,
  resonanceView,
  synthesisBlock,
  synthesize,
  upgradedArtifact,
  withRoll,
} from '../engine/index.js';
import { assertion, atomically, sameVersion } from './atomic.js';
import { characterView, coreOf, engineCharacter, equippedItems, loadPlayer, requireNotExploring, requirePlayer, requireSimple, simpleOn } from './characters.js';
import { content } from './content.js';
import { toHex } from './encoding.js';
import { labyrinthOn } from './features.js';
import { ApiError, json, readJson } from './http.js';

// Off, the Rdzeń's routes are not there; shut, it says so as the page does.
function requireCore(row) {
  if (!labyrinthOn() || !content().labyrinth) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  if (!coreOf(row).open) throw new ApiError(403, 'locked', content().unlocksById.core.locked ?? 'Rdzeń jest jeszcze zamknięty.');
}

// The Artefakty of the Skrytka, the oldest first, each with its own id and
// its place in its rarity's range (withRoll: one from before the ranges
// takes it from its id, 16.12.2026).
export async function storedArtifacts(db, characterId) {
  const { results } = await db.prepare('SELECT id, data FROM core_artifacts WHERE character_id = ? ORDER BY id').bind(characterId).all();
  return results
    .map((row) => ({ ...JSON.parse(row.data), id: row.id }))
    .filter((artifact) => knownArtifact(artifact, content()))
    .map(withRoll);
}

// An Artefakt's row of the Skrytka (its data without the id).
export const artifactData = (artifact) => {
  const { id: _, ...data } = artifact;
  return JSON.stringify(data);
};

// The Rdzeń for its tab: the sockets (all, free), the Odłamki, the gem with
// its bonus, the Artefakty absorbed and those of the Skrytka as the page
// shows them (with the gem's bonus on the absorbed ones' numbers), the
// resonance of their elements and what it all gives together. In the
// simplified mode (#341) by the Moc too (corePowers in the engine): the
// character's (`power.now`), the Rdzeń's share of it (`power.core`), what
// each absorbed Artefakt adds (`power`) and its next level of upgrade would
// (`upgradePower`), and what each of the Skrytka would add absorbed
// (`power`) and whether it fits in the free sockets (`fits`).
export function coreView(player, stored) {
  const { row } = player;
  const core = coreOf(row);
  const gem = coreGemBonus(core.gem, content());
  const effects = coreEffects(core, gearKey(row.class_id, row.evolution, content()), content());
  const powers = simpleOn(row) ? corePowers(engineCharacter(row), equippedItems(player), core, stored, row.level, content()) : null;
  return {
    open: core.open,
    sockets: coreSockets(row.level, content()),
    free: freeSockets(core, row.level, content()),
    perSockets: content().labyrinth.core.sockets.per,
    shards: core.shards,
    gem: gemView(core.gem, content()),
    // The trait of the class's main stat names it (core.js artifactView).
    absorbed: core.absorbed.map((artifact, index) => ({
      ...artifactView(artifact, content(), gem, gearKey(row.class_id, row.evolution, content())),
      ...(powers && { power: powers.absorbed[index].power, upgradePower: powers.absorbed[index].upgrade }),
    })),
    stored: stored.map((artifact, index) => ({
      ...artifactView(artifact, content(), 0, gearKey(row.class_id, row.evolution, content())),
      ...(powers && { power: powers.stored[index].power, fits: powers.stored[index].fits }),
    })),
    resonance: resonanceView(core.absorbed, content()),
    resonanceCounts: content().labyrinth.core.resonance.counts,
    // The Synteza's numbers (#422): by how many, and the most at once.
    synthesis: content().labyrinth.core.synthesis,
    effects: coreEffectLines(effects, content()),
    ...(powers && { power: { now: powers.now, core: powers.core } }),
  };
}

export async function getCore(context) {
  const { player } = await requirePlayer(context);
  requireCore(player.row);
  const db = context.env.DB;
  return json({ core: coreView(player, await storedArtifacts(db, player.row.id)) });
}

// The id of an Artefakt a request names.
function artifactId(body) {
  if (!Number.isSafeInteger(body.id) || body.id <= 0) throw new ApiError(400, 'invalid_artifact', 'Wybierz Artefakt.');
  return body.id;
}

const notFound = () => new ApiError(404, 'artifact_not_found', 'Nie masz tego Artefaktu.');

// The row's `core` saved with the Rdzeń given, the version moved on, while
// the character is as read; and the page's answer after it.
async function saved(context, session, player, statements) {
  const db = context.env.DB;
  await atomically(db, [sameVersion(db, player.row), ...statements]);
  const after = await loadPlayer(db, session.userId);
  return json({ core: coreView(after, await storedArtifacts(db, after.row.id)), character: characterView(after, context.now) });
}

const setCore = (db, row, core) => db.prepare('UPDATE characters SET core = ?, version = version + 1 WHERE id = ?').bind(JSON.stringify(core), row.id);

// { id }: an Artefakt of the Skrytka absorbed into free sockets, for good
// (until dissolved).
export async function absorbArtifact(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireCore(row);
  requireNotExploring(player, context.now);
  const id = artifactId(await readJson(context.request));
  const db = context.env.DB;
  const artifact = (await storedArtifacts(db, row.id)).find((one) => one.id === id);
  if (!artifact) throw notFound();
  const core = coreOf(row);
  const sockets = content().labyrinth.core.sizes.find((size) => size.id === artifact.size)?.sockets ?? 1;
  if (freeSockets(core, row.level, content()) < sockets) {
    throw new ApiError(409, 'no_sockets', `Ten Artefakt potrzebuje wolnych gniazd: ${sockets}. Rozpuść inny albo zdobądź kolejne gniazda na wyższych poziomach postaci.`);
  }
  const next = { ...core, absorbed: [...core.absorbed, artifact] };
  return saved(context, session, player, [
    assertion(db, 'EXISTS (SELECT 1 FROM core_artifacts WHERE id = ? AND character_id = ?)', [id, row.id]),
    db.prepare('DELETE FROM core_artifacts WHERE id = ? AND character_id = ?').bind(id, row.id),
    setCore(db, row, next),
  ]);
}

// { id }: an Artefakt one level of upgrade higher for its Odłamki (862 A),
// in the Skrytka or absorbed (then not on an exploration).
export async function upgradeArtifact(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireCore(row);
  const id = artifactId(await readJson(context.request));
  const db = context.env.DB;
  const core = coreOf(row);
  const absorbed = core.absorbed.find((one) => one.id === id);
  const artifact = absorbed ?? (await storedArtifacts(db, row.id)).find((one) => one.id === id);
  if (!artifact) throw notFound();
  if (absorbed) requireNotExploring(player, context.now);
  const cost = artifactUpgradeCost(artifact, content());
  if (cost === null) throw new ApiError(409, 'max_upgrade', 'Ten Artefakt jest już ulepszony do końca.');
  if (core.shards < cost) throw new ApiError(409, 'no_shards', `Brakuje Odłamków Rdzenia: potrzeba ${cost}, masz ${core.shards}.`);
  const upgraded = upgradedArtifact(artifact, content());
  if (absorbed) {
    const next = { ...core, shards: core.shards - cost, absorbed: core.absorbed.map((one) => (one.id === id ? upgraded : one)) };
    return saved(context, session, player, [setCore(db, row, next)]);
  }
  return saved(context, session, player, [
    assertion(db, 'EXISTS (SELECT 1 FROM core_artifacts WHERE id = ? AND character_id = ?)', [id, row.id]),
    db.prepare('UPDATE core_artifacts SET data = ? WHERE id = ? AND character_id = ?').bind(artifactData(upgraded), id, row.id),
    setCore(db, row, { ...core, shards: core.shards - cost }),
  ]);
}

// { id }: an absorbed Artefakt dissolved (859 A): it is gone, its sockets
// free, and half of the Odłamki spent on upgrading it come back.
export async function dissolveArtifact(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireCore(row);
  requireNotExploring(player, context.now);
  const id = artifactId(await readJson(context.request));
  const core = coreOf(row);
  const artifact = core.absorbed.find((one) => one.id === id);
  if (!artifact) throw notFound();
  const next = { ...core, shards: core.shards + dissolveShards(artifact, content()), absorbed: core.absorbed.filter((one) => one.id !== id) };
  return saved(context, session, player, [setCore(context.env.DB, row, next)]);
}

// { id }: an Artefakt of the Skrytka broken into Odłamki (862 A): its
// rarity's for each of its sockets, and half of those spent on upgrading it.
export async function breakArtifact(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireCore(row);
  const id = artifactId(await readJson(context.request));
  const db = context.env.DB;
  const artifact = (await storedArtifacts(db, row.id)).find((one) => one.id === id);
  if (!artifact) throw notFound();
  const core = coreOf(row);
  return saved(context, session, player, [
    assertion(db, 'EXISTS (SELECT 1 FROM core_artifacts WHERE id = ? AND character_id = ?)', [id, row.id]),
    db.prepare('DELETE FROM core_artifacts WHERE id = ? AND character_id = ?').bind(id, row.id),
    setCore(db, row, { ...core, shards: core.shards + breakShards(artifact, content()) }),
  ]);
}

// Why a Synteza cannot be, in the player's words (synthesisBlock).
const SYNTHESIS_ERRORS = {
  count: () => `Łączysz po ${content().labyrinth.core.synthesis.count} Artefakty jednej rzadkości.`,
  most: () => `Naraz połączysz najwyżej ${content().labyrinth.core.synthesis.most} Artefaktów.`,
  rarity: () => 'Połączysz tylko Artefakty jednej rzadkości.',
  top: () => 'Artefaktów najwyższej rzadkości nie połączysz.',
};

// { ids }: the Synteza (#422): Artefakty of the Skrytka of one rarity, by
// threes, each three into one new Artefakt of the next rarity (synthesize
// in the engine, its draw from the server's seed), with half of the
// Odłamki spent on upgrading them back. At any time, as breaking: the
// Skrytka's Artefakty are not in the fights. The answer has the new ones'
// ids (`made`), the last of the Skrytka.
export async function synthesizeArtifacts(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireCore(row);
  const body = await readJson(context.request);
  const ids = Array.isArray(body.ids) ? body.ids : [];
  if (ids.length === 0 || ids.some((id) => !Number.isSafeInteger(id) || id <= 0) || new Set(ids).size !== ids.length) {
    throw new ApiError(400, 'invalid_artifact', 'Wybierz Artefakty.');
  }
  const db = context.env.DB;
  const stored = await storedArtifacts(db, row.id);
  const chosen = ids.map((id) => stored.find((one) => one.id === id));
  if (chosen.some((one) => !one)) throw notFound();
  const block = synthesisBlock(chosen, content());
  if (block) throw new ApiError(409, `synthesis_${block}`, SYNTHESIS_ERRORS[block]());
  const result = synthesize(chosen, createRng(toHex(crypto.getRandomValues(new Uint8Array(16)))), content());
  const core = coreOf(row);
  // One list however many: D1 takes a hundred bound values a query.
  const list = JSON.stringify(ids);
  await atomically(db, [
    sameVersion(db, row),
    assertion(db, `(SELECT COUNT(*) FROM core_artifacts WHERE character_id = ? AND id IN (SELECT value FROM json_each(?))) = ?`, [row.id, list, ids.length]),
    db.prepare(`DELETE FROM core_artifacts WHERE character_id = ? AND id IN (SELECT value FROM json_each(?))`).bind(row.id, list),
    ...result.artifacts.map((artifact) => db.prepare('INSERT INTO core_artifacts (character_id, data, created_at) VALUES (?, ?, ?)').bind(row.id, artifactData(artifact), context.now)),
    setCore(db, row, { ...core, shards: core.shards + result.shards }),
  ]);
  const after = await loadPlayer(db, session.userId);
  const left = await storedArtifacts(db, after.row.id);
  return json({
    core: coreView(after, left),
    made: left.slice(-result.artifacts.length).map((artifact) => artifact.id),
    shards: result.shards,
    character: characterView(after, context.now),
  });
}

// „Wchłoń najlepsze” of the simplified mode (#341): the Artefakty of the
// Skrytka that raise the character's Moc most, into its free sockets
// (bestAbsorb in the engine).
const absorbPlan = (player, stored) => bestAbsorb(engineCharacter(player.row), equippedItems(player), coreOf(player.row), stored, player.row.level, content());

// What „Wchłoń najlepsze” would absorb: each Artefakt as the page shows it
// (with the gem's bonus, as absorbed) with its share of the rise of the Moc
// (`change`), and the Moc now (`before`) and after (`after`).
export async function bestAbsorbPlan(context) {
  const { player } = await requirePlayer(context);
  const { row } = player;
  requireCore(row);
  requireSimple(player);
  const { picks, before, after } = absorbPlan(player, await storedArtifacts(context.env.DB, row.id));
  const gem = coreGemBonus(coreOf(row).gem, content());
  const key = gearKey(row.class_id, row.evolution, content());
  return json({ before, after, picks: picks.map(({ artifact, change }) => ({ ...artifactView(artifact, content(), gem, key), change })) });
}

// { ids }: „Wchłoń najlepsze” absorbs what bestAbsorbPlan showed, the same
// Artefakty only: when the Rdzeń, the Skrytka or the gear changed meanwhile
// and the picks differ, it absorbs nothing and the page asks again (409).
// One batch, while the character is as read and every pick still in its
// Skrytka (as absorbArtifact).
export async function absorbBest(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireCore(row);
  requireSimple(player);
  requireNotExploring(player, context.now);
  const body = await readJson(context.request);
  const db = context.env.DB;
  const { picks } = absorbPlan(player, await storedArtifacts(db, row.id));
  if (picks.length === 0) throw new ApiError(409, 'nothing_better', 'Żaden Artefakt ze Skrytki nie podniesie teraz Mocy postaci.');
  const ids = picks.map(({ artifact }) => artifact.id);
  const asked = Array.isArray(body.ids) ? body.ids : [];
  if (asked.length !== ids.length || !ids.every((id) => asked.includes(id))) {
    throw new ApiError(409, 'picks_changed', 'Rdzeń, Skrytka albo założone przedmioty się zmieniły. Sprawdź jeszcze raz.');
  }
  const core = coreOf(row);
  // One list however many: D1 takes a hundred bound values a query.
  const list = JSON.stringify(ids);
  return saved(context, session, player, [
    assertion(db, `(SELECT COUNT(*) FROM core_artifacts WHERE character_id = ? AND id IN (SELECT value FROM json_each(?))) = ?`, [row.id, list, ids.length]),
    db.prepare(`DELETE FROM core_artifacts WHERE character_id = ? AND id IN (SELECT value FROM json_each(?))`).bind(row.id, list),
    setCore(db, row, { ...core, absorbed: [...core.absorbed, ...picks.map(({ artifact }) => artifact)] }),
  ]);
}

// „Ulepsz najlepiej” of the simplified mode (#341): the Odłamki spent on
// the absorbed Artefakty where each level brings the most Moc (bestUpgrades
// in the engine).
const upgradePlan = (player) => bestUpgrades(engineCharacter(player.row), equippedItems(player), coreOf(player.row), content());

// What „Ulepsz najlepiej” would do: each Artefakt to upgrade as the page
// shows it now, its level before (`from`) and after (`to`), the Odłamki
// (`cost`) and its share of the rise of the Moc (`change`); the Odłamki now
// (`shards`) and in all (`cost`), and the Moc now (`before`) and after
// (`after`).
export async function bestUpgradePlan(context) {
  const { player } = await requirePlayer(context);
  const { row } = player;
  requireCore(row);
  requireSimple(player);
  const core = coreOf(row);
  const { steps, cost, before, after } = upgradePlan(player);
  const gem = coreGemBonus(core.gem, content());
  const key = gearKey(row.class_id, row.evolution, content());
  return json({
    before,
    after,
    cost,
    shards: core.shards,
    steps: steps.map((step) => {
      const artifact = /** @type {any} */ (core.absorbed.find((one) => one.id === step.id));
      return { ...artifactView(artifact, content(), gem, key), from: step.from, to: step.to, cost: step.cost, change: step.change };
    }),
  });
}

// { levels: { [id]: level } }: „Ulepsz najlepiej” upgrades the absorbed
// Artefakty as bestUpgradePlan showed, the same levels only (else 409, as
// absorbBest), for their Odłamki, while the character is as read.
export async function upgradeBest(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireCore(row);
  requireSimple(player);
  requireNotExploring(player, context.now);
  const body = await readJson(context.request);
  const { steps, cost } = upgradePlan(player);
  if (steps.length === 0) throw new ApiError(409, 'nothing_better', 'Odłamki nie podniosą teraz Mocy postaci.');
  const asked = body.levels && typeof body.levels === 'object' && !Array.isArray(body.levels) ? body.levels : {};
  if (Object.keys(asked).length !== steps.length || !steps.every((step) => asked[step.id] === step.to)) {
    throw new ApiError(409, 'picks_changed', 'Rdzeń albo założone przedmioty się zmieniły. Sprawdź jeszcze raz.');
  }
  const core = coreOf(row);
  const levels = new Map(steps.map((step) => [step.id, step.to]));
  const absorbed = core.absorbed.map((artifact) => {
    let one = artifact;
    while ((one.upgrade ?? 0) < (levels.get(artifact.id) ?? 0)) one = upgradedArtifact(one, content());
    return one;
  });
  return saved(context, session, player, [setCore(context.env.DB, row, { ...core, shards: core.shards - cost, absorbed })]);
}
