// The Fridays of the Sklep Systemu (engine/friday-sale.js): the day's five
// goods picked once, by the cron in the last two hours of the Thursday (or
// on the Friday itself where that failed), and kept (friday_sales), so
// everybody sees the same ones all day and nobody's visit counts anything.
//
// What sells least is counted from what the characters have
// (characters.cosmetics): the game keeps no list of purchases. The few
// things given by a code or by the author count as bought.

import { dayBefore, fridayGoods, fridayToPick, loweredGoods, questPeriod } from '../engine/index.js';
import { content } from './content.js';

// The Fridays kept in memory for the day they were read on; a Friday whose
// goods are not picked yet is asked about again after this long.
const AGAIN_MS = 20000;
let kept = null;
let picked = null;

// The Fridays of the last weeks to `key`, as discounts (discounts.js). As
// far back as a good's rest or the month of the lowest price.
async function readFridays(db, key) {
  const back = Math.max(31, content().cosmeticFridays?.againDays ?? 0);
  const { results } = await db.prepare('SELECT day, goods, percent FROM friday_sales WHERE day >= ? AND day <= ? ORDER BY day').bind(dayBefore(key, back), key).all();
  return results.map(({ day, goods, percent }) => ({ id: `friday-${day}`, percent, from: day, until: day, goods: JSON.parse(goods) }));
}

// Before every request: the Fridays read for its day, so the views and the
// purchase know them without asking (loweredGoodsNow). A read that fails
// leaves the shop at its full prices until the next one.
export async function fridaysReady(db, now) {
  const { key } = questPeriod('daily', now, content());
  if (kept?.key === key && Date.now() < kept.until) return;
  const fridays = await readFridays(db, key).catch(() => null);
  const waits = fridays === null || (fridayToPick(now, content()) === key && fridays.at(-1)?.from !== key);
  kept = { key, fridays: fridays ?? [], goods: null, until: waits ? Date.now() + AGAIN_MS : Infinity };
}

// The standing goods cheaper at `now`.
export function loweredGoodsNow(now) {
  const { key } = questPeriod('daily', now, content());
  if (kept?.key !== key) return loweredGoods(now, content());
  kept.goods ??= loweredGoods(now, content(), kept.fridays);
  return kept.goods;
}

// The lowered price of the standing cosmetic `id` at `now`, or null.
export const loweredGood = (id, now) => loweredGoodsNow(now).find((good) => good.id === id) ?? null;

// The pick of the Friday that comes, once (the cron, every minute).
export async function pickFridayGoods(db, now) {
  const day = fridayToPick(now, content());
  if (!day || picked === day) return null;
  const earlier = await readFridays(db, day);
  if (earlier.at(-1)?.from === day) {
    picked = day;
    return null;
  }
  const [classes, cosmetics] = await db.batch([
    db.prepare('SELECT class_id, COUNT(*) AS count FROM characters GROUP BY class_id'),
    db.prepare("SELECT owned.value AS id, COUNT(*) AS count FROM characters, json_each(characters.cosmetics, '$.owned') AS owned GROUP BY owned.value"),
  ]);
  const sold = {
    players: Object.fromEntries(classes.results.map((row) => [row.class_id, row.count])),
    owners: Object.fromEntries(cosmetics.results.map((row) => [row.id, row.count])),
  };
  const goods = fridayGoods(day, sold, earlier, content());
  await db
    .prepare('INSERT INTO friday_sales (day, goods, percent, picked_at) VALUES (?, ?, ?, ?) ON CONFLICT (day) DO NOTHING')
    .bind(day, JSON.stringify(goods), content().cosmeticFridays.percent, now)
    .run();
  picked = day;
  kept = null;
  return goods;
}
