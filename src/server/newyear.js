// Niebo życzeń, New Year's Eve and New Year's Day (the author, 22.12.2026;
// data/winter.json, `newyear`; src/engine/newyear.js): a firework a day over
// the snowy Osada, with a wish whose premium runs for a day as a week's
// effect of the character's own (weekFor in weeks.js). Everybody's
// fireworks burst in one sky: the window asks for the latest ones with
// their characters' names, and how many there are, while it is open. Only
// where NEWYEAR is on (features.js): "on" on its two days, "test" (the test
// version) over and over, the two days in ten minutes.

import { fireworksOf, newYearCame, newYearDay, questPeriod, skyPlace, weekEffectText, wishEffects, withFirework } from '../engine/index.js';
import { featGains } from './achievements.js';
import { characterView, loadPlayer, requirePlayer } from './characters.js';
import { content } from './content.js';
import { newYearOn, newYearTestOn } from './features.js';
import { ApiError, json, readJson } from './http.js';

const rules = () => content().winter.newyear;
const words = () => rules().texts;

// The event's day at `now` (Polish time), or null.
export const newYearNow = (now) => (newYearOn() ? newYearDay(questPeriod('daily', now, content()), now, newYearTestOn()) : null);

// The events that have not come yet at `now`, by their switch, for the
// Osiągnięcia: this one before its first day.
export const comingEvents = (now) => (newYearCame(questPeriod('daily', now, content()).key, rules(), newYearTestOn()) ? [] : ['newyear']);

// The character's stored winter state (characters.winter, winter.js).
const storedOf = (row) => {
  try {
    return JSON.parse(row.winter ?? 'null');
  } catch {
    return null;
  }
};

// The sky everybody shares: how many fireworks were lit in this event and
// the latest of the others', at most `sky.latest`, newer than `after`. The
// count is the span of the ids from the event's first to the last one, two
// looks at the primary key's ends rather than a count of every row.
const SKY_DAYS = 3 * 86400000;
async function skyOf(db, characterId, now, after = 0) {
  const [ends, latest] = await db.batch([
    db.prepare('SELECT (SELECT id FROM newyear_fireworks WHERE at >= ? ORDER BY at LIMIT 1) AS first, (SELECT MAX(id) FROM newyear_fireworks) AS last').bind(now - SKY_DAYS),
    db
      .prepare(
        `SELECT f.id, f.wish, f.x, f.y, c.name FROM newyear_fireworks f JOIN characters c ON c.id = f.character_id
         WHERE f.id > ? AND f.character_id != ? AND f.at >= ? ORDER BY f.id DESC LIMIT ?`,
      )
      .bind(after, characterId, now - SKY_DAYS, rules().sky.latest),
  ]);
  const { first, last } = ends.results[0] ?? {};
  return { count: first ? last - first + 1 : 0, last: last ?? 0, latest: latest.results };
}

// The event as its window shows it, or null outside its days: the day, the
// midnight of the show, the firework lit today, the days with one, and what
// one gives.
function viewOf(row, now) {
  const day = newYearNow(now);
  if (!day) return null;
  const fireworks = fireworksOf(storedOf(row), day.key);
  const lit = (day.eve ? fireworks.eve : fireworks.day) ?? null;
  return {
    ...day,
    lit,
    until: lit ? lit.at + rules().hours * 3600000 : null,
    other: Boolean(day.eve ? fireworks.day : fireworks.eve),
    background: JSON.parse(row.cosmetics ?? '{}').owned?.includes?.(rules().background) ?? false,
  };
}

// GET /api/newyear: the event and its sky (newyear.js in the client), null
// outside its days.
export async function getNewYear(context) {
  const { player } = await requirePlayer(context);
  const view = viewOf(player.row, context.now);
  return json({ newyear: view, sky: view && (await skyOf(context.env.DB, player.row.id, context.now)) });
}

// GET /api/newyear/sky?after=: the others' fireworks since the last look,
// while the window is open.
export async function getNewYearSky(context) {
  const { player } = await requirePlayer(context);
  const after = Math.max(0, Number(new URL(context.request.url).searchParams.get('after')) || 0);
  return json({ sky: newYearNow(context.now) ? await skyOf(context.env.DB, player.row.id, context.now, after) : null });
}

// POST /api/newyear { wish, x, y }: today's firework, once a character: its
// Punkty Systemu and Punkty Czasu, with the first one the portrait's
// background, and with one on both days the feat of the achievement. In one
// statement that holds only while the character is as read, so two taps at
// once light it once; then the firework goes up in the sky everybody shares.
export async function lightFirework(context) {
  const { session, player } = await requirePlayer(context);
  const db = context.env.DB;
  const row = player.row;
  const day = newYearNow(context.now);
  if (!day) throw new ApiError(409, 'newyear_closed', words().closed);
  const body = await readJson(context.request);
  const wish = rules().wishes.find((one) => one.id === body.wish);
  const place = skyPlace(body.x, body.y);
  if (!wish || !place) throw new ApiError(400, 'invalid_firework', words().changed);
  const stored = storedOf(row);
  if (fireworksOf(stored, day.key)[day.eve ? 'eve' : 'day']) throw new ApiError(409, 'newyear_lit', words().already);
  const next = withFirework(stored, day, { wish: wish.id, at: context.now, ...place });
  const cosmetics = JSON.parse(row.cosmetics ?? '{}');
  const owned = Array.isArray(cosmetics.owned) ? cosmetics.owned : [];
  const background = !owned.includes(rules().background);
  const { systemPoints, timePoints } = rules().rewards;
  const { meta } = await db
    .prepare(
      `UPDATE characters SET time_points = time_points + ?, system_points = system_points + ?, cosmetics = ?, winter = ?, version = version + 1
       WHERE id = ? AND version = ?`,
    )
    .bind(timePoints, systemPoints, JSON.stringify(background ? { ...cosmetics, owned: [...owned, rules().background] } : cosmetics), JSON.stringify(next), row.id, row.version)
    .run();
  if (meta.changes !== 1) throw new ApiError(409, 'newyear_changed', words().changed);
  const both = Boolean(next.newyear.eve && next.newyear.day);
  await db.batch([
    db.prepare('INSERT INTO newyear_fireworks (character_id, wish, x, y, at) VALUES (?, ?, ?, ?, ?)').bind(row.id, wish.id, place.x, place.y, context.now),
    ...(both ? featGains(db, row.id, { [rules().feat]: 1 }) : []),
  ]);
  const fresh = await loadPlayer(db, session.userId);
  return json({
    newyear: viewOf(fresh.row, context.now),
    sky: await skyOf(db, row.id, context.now),
    reward: { systemPoints, timePoints, background, both },
    character: characterView(fresh, context.now),
  });
}

// The event for the character's view: whether it is on now, whether it is
// still the eve and whether today's firework is lit (for the narrator's
// lines), and the wishes
// running with their premiums in words and until when, as Andrzejki's omens
// (andrzejkiView); null for neither.
export function newYearOfCharacter(row, now) {
  if (!newYearOn()) return null;
  const day = newYearNow(now);
  const stored = storedOf(row);
  const lit = Boolean(day && fireworksOf(stored, day.key)[day.eve ? 'eve' : 'day']);
  const wishes = wishEffects(stored, now, rules()).map(({ kind, value, wish, until }) => ({
    id: wish,
    name: rules().wishes.find((one) => one.id === wish).name,
    short: weekEffectText({ kind, value }, content(), true),
    until,
  }));
  return day || wishes.length > 0 ? { on: day !== null, eve: day?.eve ?? false, lit, wishes } : null;
}
