// The characters of the live Arena as a duel reads them, for the tools that weigh the balance on
// real ones: engineCharacter's fields and the items worn, remade for their gear as regearWorn does
// (tools/arena-replay.mjs reads them the same way). Only reading, with the deploy's Cloudflare token.
// The repository is public, so whoever uses them prints classes, forms, counts and averages of groups,
// never a character's own numbers.
import * as engine from '../src/engine/index.js';
import { givenPoints } from './given-points.mjs';

const parse = (text, fallback) => {
  try {
    return JSON.parse(text ?? '') ?? fallback;
  } catch {
    return fallback;
  }
};

async function openBase() {
  const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  if (!token || !account) throw new Error('no Cloudflare token or account');
  const cf = async (path, init = {}) => {
    for (let attempt = 1; ; attempt += 1) {
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
      // The live game's own base: a pause after each query, a longer one when it has too much.
      await new Promise((done) => setTimeout(done, response.status === 429 && attempt < 8 ? 15000 : 300));
      if (response.status !== 429 || attempt >= 8) return { status: response.status, answer: await response.json().catch(() => null) };
    }
  };
  const found = await cf('/d1/database?name=wzrost');
  const base = (found.answer?.result ?? []).find((one) => one.name === 'wzrost');
  if (!base) throw new Error(`database not found: ${found.status}`);
  return async (text, params = []) => {
    const read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
    if (read.status !== 200) throw new Error(`query failed: ${read.status}`);
    return read.answer?.result?.[0]?.results ?? [];
  };
}

/** Those who fought on the Arena since the week `since` (its Monday, '2026-12-21'). */
export async function liveFighters(content, since) {
  const sql = await openBase();
  const rows = await sql(
    `SELECT c.id, c.user_id, c.class_id, c.level, c.xp, c.class_level, c.class_xp, c.points, c.bonus_points, c.position, c.appearance, c.skin, c.skills, c.evolution, c.professions, c.core, c.gold, c.time_points, r.rating
     FROM arena_ratings r JOIN characters c ON c.id = r.character_id WHERE r.week >= ?`,
    [since],
  );
  const fighters = new Map();
  for (const row of rows) {
    const stored = parse(row.core, {});
    const absorbed = (Array.isArray(stored.absorbed) ? stored.absorbed : []).filter((artifact) => engine.knownArtifact(artifact, content));
    const points = Object.fromEntries(Object.entries(givenPoints(parse(row.points, {}))).filter(([stat, value]) => Object.hasOwn(content.statsById, stat) && Number.isInteger(value)));
    fighters.set(row.id, {
      user: row.user_id,
      rating: row.rating,
      gold: row.gold,
      timePoints: row.time_points,
      name: 'x',
      character: {
        classId: row.class_id,
        level: row.level,
        xp: row.xp,
        classLevel: row.class_level,
        classXp: row.class_xp,
        points,
        bonusPoints: row.bonus_points ?? 0,
        position: row.position,
        appearance: row.appearance,
        skin: row.skin ?? content.defaultSkin,
        skills: parse(row.skills, {}),
        evolution: row.evolution ?? null,
        professions: parse(row.professions, {}),
        ...(absorbed.length > 0 && { core: { absorbed, gem: typeof stored.gem === 'string' ? stored.gem : null } }),
      },
      equipped: [],
    });
  }
  const ids = [...fighters.keys()];
  for (let start = 0; start < ids.length; start += 80) {
    const batch = ids.slice(start, start + 80);
    for (const item of await sql(`SELECT character_id AS c, id, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${batch.map(() => '?').join(', ')})`, batch)) {
      const fighter = fighters.get(item.c);
      const data = parse(item.data, null);
      if (!fighter || !data) continue;
      const key = engine.gearKey(fighter.character.classId, fighter.character.evolution, content);
      fighter.equipped.push({ id: item.id, equippedSlot: item.slot, ...(engine.regearItem(data, key, content) ?? data) });
    }
  }
  // As a duel takes them: nothing above the wearer's level.
  return [...fighters.values()].filter(({ equipped }) => equipped.length >= 6);
}
