// The professions' goods of a reward (src/engine/reward-goods.js; DECISIONS.md,
// "Zapasy w nagrodach") given to a character: the herbs, the potions and the
// Spiżarnia's goods all, as they take none of the bag's places (herbs since
// 29.11.2026, potions since 15.12.2026, #337).

import { rewardGoodsEmpty, rewardGoodsList } from '../engine/index.js';
import { content } from './content.js';
import { addTo } from './professions.js';

// What `goods` set on the character (`sql` to follow a SET's other columns,
// starting with a comma, and its `binds`) and the goods it keeps (`kept`,
// and as a page shows them, `list`).
export function goodsWrite(goods) {
  if (!goods || rewardGoodsEmpty(goods)) return { sql: '', binds: [], kept: null, list: [] };
  const kept = { herbs: goods.herbs, pantry: goods.pantry, potions: goods.potions };
  const parts = [addTo('herbs', kept.herbs), addTo('pantry', kept.pantry), addTo('potions', kept.potions)];
  return {
    sql: parts.map((part) => part.sql).join(''),
    binds: parts.flatMap((part) => part.binds),
    kept,
    list: rewardGoodsList(kept, content()),
  };
}
