// The professions' goods of a reward (src/engine/reward-goods.js; DECISIONS.md,
// "Zapasy w nagrodach") given to a character: the herbs and the Spiżarnia's
// goods all, as they take none of the bag's places, and the potions into
// the bag's room as a work's go (storeStacks): what does not fit is lost,
// and a line says so, as the Kulki Profesji's do.

import { rewardGoodsEmpty, rewardGoodsList, rewardGoodsText, storeStacks } from '../engine/index.js';
import { say } from '../engine/text.js';
import { bagCapacityOf, bagPlaces } from './characters.js';
import { content } from './content.js';
import { addTo } from './professions.js';
import { potionsOf } from './professions-view.js';

// What `goods` set on the character (`sql` to follow a SET's other columns,
// starting with a comma, and its `binds`), the goods it keeps (`kept`, and
// as a page shows them, `list`) and the line of the potions lost, or null.
// `items`: the places the same reward's items take in the bag besides
// (they go in first).
export function goodsWrite(player, goods, now, items = 0) {
  if (!goods || rewardGoodsEmpty(goods)) return { sql: '', binds: [], kept: null, list: [], lost: null };
  const free = bagCapacityOf(player, now) - bagPlaces(player) - items;
  const { stored, lost } = storeStacks(potionsOf(player.row), goods.potions, free, content());
  const kept = { herbs: goods.herbs, pantry: goods.pantry, potions: stored };
  const parts = [addTo('herbs', kept.herbs), addTo('pantry', kept.pantry), addTo('potions', kept.potions)];
  const gone = Object.keys(lost).length > 0 ? say(content().texts, 'rewardGoodsLost', 0, { lost: rewardGoodsText({ herbs: {}, pantry: {}, potions: lost }, content()) }) : null;
  return {
    sql: parts.map((part) => part.sql).join(''),
    binds: parts.flatMap((part) => part.binds),
    kept,
    list: rewardGoodsList(kept, content()),
    lost: gone,
  };
}
