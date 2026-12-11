// Wigilia: the gift from Mikołaj (the author, 11.12.2026; DECISIONS.md,
// „Wigilia: prezent od Mikołaja”; data/winter.json, `wigilia`;
// src/engine/wigilia.js). From 24 December 16:00 to 25 December 3:00
// (Polish time) the game shows a character that comes in the film of
// Mikołaj coming down the chimney (wigilia.js in the client), then his
// gift, taken once a Wigilia: Punkty Systemu, Punkty Czasu, the gold of 8
// hours of exploring, the sleigh for the camp, the room by the hearth for
// the portrait and the snowman familiar. Where WIGILIA is "test" (the test
// version, features.js) the gift waits all day, every day, once a day.

import { questPeriod, wigiliaPeriod, wigiliaReward, wigiliaTaken, wigiliaTakenState } from '../engine/index.js';
import { characterView, loadPlayer, requirePlayer } from './characters.js';
import { content } from './content.js';
import { wigiliaTestOn } from './features.js';
import { ApiError, json } from './http.js';

const rules = () => content().winter.wigilia;
const words = () => rules().texts;

// The gift's period at `now` (the Wigilia's year), or null outside its
// window.
export const wigiliaNow = (now) => wigiliaPeriod(questPeriod('daily', now, content()), now, rules(), wigiliaTestOn());

// The character's stored winter state (characters.winter, winter.js).
const storedOf = (row) => {
  try {
    return JSON.parse(row.winter ?? 'null');
  } catch {
    return null;
  }
};

// The gift as the window shows it for the character's row at `now`, or null
// outside its window: whether it is taken, and what it gives at the
// character's level, the decoration and the cosmetics with their names and
// pictures (the familiar's first frame on the portrait).
function viewOf(row, now) {
  const period = wigiliaNow(now);
  if (!period) return null;
  const reward = wigiliaReward(row.level, content());
  const decoration = reward.decoration ? content().winter.decorations[reward.decoration] : null;
  return {
    taken: wigiliaTaken(storedOf(row), period),
    gold: reward.gold,
    timePoints: reward.timePoints,
    systemPoints: reward.systemPoints,
    decoration: decoration ? { id: reward.decoration, name: decoration.name, art: decoration.art } : null,
    cosmetics: reward.cosmetics.map((id) => {
      const item = content().cosmeticsById[id];
      return { id, kind: item?.kind ?? null, name: item?.name ?? id, art: item?.art ?? null, portrait: item?.pet?.portrait?.file ?? null };
    }),
  };
}

// GET /api/wigilia: the gift for its window (wigilia.js in the client), null
// outside it.
export async function getWigilia(context) {
  const { player } = await requirePlayer(context);
  return json({ wigilia: viewOf(player.row, context.now) });
}

// POST /api/wigilia: the gift taken, once a Wigilia: the points and the gold
// added, the cosmetics among those owned and the sleigh among the camp's
// decorations owned for good, in one statement that holds only while the
// character is as read, so two tabs at once take it once.
export async function takeWigilia(context) {
  const { session, player } = await requirePlayer(context);
  const db = context.env.DB;
  const row = player.row;
  const period = wigiliaNow(context.now);
  if (!period) throw new ApiError(409, 'wigilia_closed', words().closed);
  const stored = storedOf(row);
  if (wigiliaTaken(stored, period)) throw new ApiError(409, 'wigilia_taken', words().alreadyTaken);
  const reward = wigiliaReward(row.level, content());
  const cosmetics = JSON.parse(row.cosmetics ?? '{}');
  const owned = Array.isArray(cosmetics.owned) ? cosmetics.owned : [];
  const set = JSON.stringify({ ...cosmetics, owned: [...new Set([...owned, ...reward.cosmetics])] });
  const { meta } = await db
    .prepare(
      `UPDATE characters SET gold = gold + ?, time_points = time_points + ?, system_points = system_points + ?, cosmetics = ?, winter = ?, version = version + 1
       WHERE id = ? AND version = ?`,
    )
    .bind(reward.gold, reward.timePoints, reward.systemPoints, set, JSON.stringify(wigiliaTakenState(stored, period, content())), row.id, row.version)
    .run();
  if (meta.changes !== 1) throw new ApiError(409, 'wigilia_changed', words().changed);
  const fresh = await loadPlayer(db, session.userId);
  return json({ wigilia: viewOf(fresh.row, context.now), character: characterView(fresh, context.now) });
}
