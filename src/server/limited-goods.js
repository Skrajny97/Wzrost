// What the Sklep Systemu sells only until some day (the author, 22.12.2026:
// the tab „Limitowane”; engine/limited-goods.js), at the server's time: for
// the character's view and for the purchase (cosmetics.js). The winter goods
// go by the test version's switch (WINTER "test"), as the winter camp and
// the calendar do.

import { limitedGoods, questPeriod } from '../engine/index.js';
import { content } from './content.js';
import { winterTestOn } from './features.js';

// They change only at midnight, while every view of a character asks for
// them: kept for the day.
let kept = null;

export function limitedGoodsNow(now) {
  const { key } = questPeriod('daily', now, content());
  const test = winterTestOn();
  if (kept?.key !== key || kept.test !== test) kept = { key, test, goods: limitedGoods(now, content(), test) };
  return kept.goods;
}

// The limited sale of the cosmetic `id` at `now`, or null.
export const limitedGood = (id, now) => limitedGoodsNow(now).find((good) => good.id === id) ?? null;
