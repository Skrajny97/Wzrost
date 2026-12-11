// The reward of a place on an Arena week's table, as the three Arenas give
// it (the duels', the cards' and the teams'; src/engine/pvp-arena.js
// arenaReward, data/settlement.json arena.rewards): since 0.7.11 the podium
// also brings a random item of the character's class (the author,
// 11.12.2026: „za najwyższe miejsca może nawet jakiś losowy przedmiot co
// najmniej epicki a za pierwsze co najmniej legendarny”). The item goes into
// the bag, which needs a place for it, so a reward with an item waits while
// the bag is full. It is drawn from the seed of the character's place on
// the week's table, so the same place gives the same item however late it
// is claimed.

import { arenaRewardItem, arenaRules, gearKey, itemName } from '../engine/index.js';
import { bagCapacityOf, bagPlaces, equippedItems } from './characters.js';
import { content } from './content.js';
import { ApiError } from './http.js';

const texts = () => arenaRules(content()).texts;
const filled = (template, vars) => template.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

// A reward as the page shows it, before its item is drawn: the item as the
// words "Przedmiot co najmniej legendarny" in the rarity's colour.
export function rewardView(reward) {
  const rarity = reward.itemRarity ? content().raritiesById[reward.itemRarity] : null;
  return { ...reward, item: rarity ? { text: filled(texts().rewardItem, { rarity: rarity.name }), color: rarity.color } : null };
}

// The item of a reward being claimed, or null for a reward without one; a
// full bag refuses the claim (409 bag_full) and the reward waits.
export function claimedItem(player, reward, seed, now) {
  if (!reward.itemRarity) return null;
  if (bagPlaces(player) >= bagCapacityOf(player, now)) throw new ApiError(409, 'bag_full', texts().bagFull);
  const { row } = player;
  return arenaRewardItem(
    {
      level: row.level,
      classId: gearKey(row.class_id, row.evolution, content()),
      classLevel: row.class_level,
      wornSlots: equippedItems(player).map((worn) => worn.slot),
      itemRarity: reward.itemRarity,
      seed,
    },
    content(),
  );
}

// The statements that put a claimed item into the character's bag, for the
// claim's batch: none for a reward without an item.
export const itemInserts = (db, row, item, now) =>
  item ? [db.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)').bind(row.id, JSON.stringify(item), now)] : [];

// The claim's answer about its reward: the item as the bag now holds it (it
// came last, so its id is the character's highest: the page can find it
// there) and the toast's words, "Nagroda Areny odebrana. Miecz … trafia do
// plecaka."
export function claimedReward(after, reward, item, claimedText) {
  if (!item) return { ...reward, item: null, text: claimedText };
  const name = itemName(item, content());
  return {
    ...reward,
    item: { id: Math.max(...after.items.map((one) => one.id)), name, rarity: item.rarity, color: content().raritiesById[item.rarity].color },
    text: `${claimedText} ${filled(texts().itemToBag, { item: name })}`,
  };
}
