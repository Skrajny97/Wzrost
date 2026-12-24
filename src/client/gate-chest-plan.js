// @ts-check
// When each part of the opening of a chest of the Gildia plays
// (gate-chest-fx.js), worked out ahead from what the chest held, in
// milliseconds from its start: the chest comes from its niche (`arrive`),
// trembles until it bursts (`burst`), its gold is counted up (`gold`), its
// goods fly out one after another (`pieces`, each with its start and the
// time of its flight), the item last and alone (`item`: it rises, hangs in
// its light the longer the rarer it is, and falls into its place), and all
// of it ends (`total`). However many things a chest held, the goods take no
// longer together: they only follow each other closer.
//
// From the second chest in a row on (`quick`) all of it is shorter, but a
// legendary, mythic or divine item keeps its whole moment. A chest with
// nothing in it (`empty`: the Podbój's of too short a hold) trembles less.
//
// A great chest of a round number (`round`: the Mapa's, guild-map.js) has a
// second act once everything else lies in its place: its number is stamped
// on the sheet (`stamp`), the item it brings has a whole moment of its own,
// and its other gifts come up one after another (`rows`).

export const RARITY_RANKS = ['common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine'];
/** The place of a rarity among them. @param {string | null | undefined} rarity */
export const rarityRank = (rarity) => Math.max(0, RARITY_RANKS.indexOf(rarity ?? ''));

// How long an item hangs in its light, by its rarity's place.
const HANGS = [220, 220, 240, 300, 560, 860, 1240];
// The first rarity with a whole moment of its own.
export const LEGENDARY = 4;

/**
 * @typedef {{ start: number, flight: number }} PieceTime
 * @typedef {{ start: number, rise: number, hang: number, fall: number, lands: number, rank: number }} ItemTime
 * @typedef {{ start: number, stamp: number, item: ItemTime | null, rows: number[] }} RoundTime
 * @typedef {{ arrive: number, jolts: number, burst: number, glare: number, dims: number, gold: { start: number, time: number }, pieces: PieceTime[], item: ItemTime | null, round: RoundTime | null, total: number }} Plan
 */

/**
 * @param {{ pieces?: number, rarity?: string | null, weekly?: boolean, empty?: boolean, quick?: boolean, round?: { rarity?: string | null, rows?: number } | null }} chest
 * @returns {Plan}
 */
export function gateChestPlan({ round = null, ...chest }) {
  const plan = chestPlan(chest);
  if (!round) return plan;
  // Whole each time, the second chest in a row too.
  const start = (plan.item ? plan.item.lands : plan.total - 200) + 240;
  const stamp = 420;
  const rank = rarityRank(round.rarity);
  const from = start + stamp;
  const item = round.rarity ? { start: from, rise: 320, hang: HANGS[rank] + 180, fall: 340, lands: from + 320 + HANGS[rank] + 180 + 340, rank } : null;
  const first = item ? item.lands + 80 : from;
  const rows = Array.from({ length: round.rows ?? 0 }, (_, index) => first + index * 220);
  return { ...plan, round: { start, stamp, item, rows }, total: Math.max(first, ...rows.map((one) => one + 320)) + 380 };
}

/**
 * @param {{ pieces?: number, rarity?: string | null, weekly?: boolean, empty?: boolean, quick?: boolean }} chest
 * @returns {Plan}
 */
function chestPlan({ pieces = 0, rarity = null, weekly = false, empty = false, quick = false }) {
  const arrive = quick ? 220 : 340;
  const tremble = quick ? 280 : weekly ? 840 : empty ? 540 : 820;
  const burst = arrive + tremble;
  const gold = { start: burst + (quick ? 80 : 160), time: quick ? 380 : 680 };
  // The goods: 120 ms apart, all of them out within `window`.
  const window = quick ? 200 : rarity ? 400 : 560;
  const gap = pieces > 1 ? Math.min(quick ? 60 : 120, window / (pieces - 1)) : 0;
  const flight = quick ? 360 : 500;
  const first = burst + (quick ? 120 : 260);
  const times = Array.from({ length: pieces }, (_, index) => ({ start: Math.round(first + index * gap), flight }));
  const landed = Math.max(gold.start + gold.time, ...times.map((one) => one.start + one.flight));
  // The chest's light dims towards the end, or once the item hangs in its
  // own, but never before the burst's glare is over.
  const glare = burst + 420;
  if (!rarity) {
    const total = landed + (quick ? 200 : 360);
    return { arrive, jolts: quick ? 1 : empty ? 2 : 3, burst, glare, dims: Math.max(glare, total - 340), gold, pieces: times, item: null, round: null, total };
  }
  const rank = rarityRank(rarity);
  const whole = !quick || rank >= LEGENDARY;
  const start = landed - 80;
  const rise = whole ? 300 : 220;
  const hang = whole ? HANGS[rank] : 140;
  const fall = whole ? 320 : 260;
  const lands = start + rise + hang + fall;
  return { arrive, jolts: quick ? 1 : 3, burst, glare, dims: Math.max(glare, start), gold, pieces: times, item: { start, rise, hang, fall, lands, rank }, round: null, total: lands + (whole ? 320 : 200) };
}

/**
 * The size of a chest's picture (`width` × `height` of its own pixels) in
 * `room`, each of its pixels a whole number of the screen's (`ratio` of them
 * a CSS pixel), up to `most` CSS pixels and never under one.
 * @param {{ width: number, height: number }} art
 * @param {{ width: number, height: number }} room
 * @param {{ ratio?: number, most?: number }} [options]
 */
export function chestScale(art, room, { ratio = 1, most = 2 } = {}) {
  const fits = Math.min(most, room.width / art.width, room.height / art.height);
  return Math.max(1, Math.floor(fits * ratio + 1e-6) / ratio);
}
