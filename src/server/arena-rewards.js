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
//
// Since 0.8.78 a fight won brings gold at once on each of the three
// (arenaWinGold; the author, 25.12.2026).

import { arenaRewardItem, arenaRules, arenaWinGold, gearKey, itemName } from '../engine/index.js';
import { bagCapacityOf, bagPlaces, characterView, equippedItems, loadPlayer } from './characters.js';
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

// The gold a fight brought the character that fought it: of a win, else none.
export const goldOfFight = (row, won) => (won ? arenaWinGold(row.level, content()) : 0);

// The statement that puts it in the character's purse, for the fight's batch.
export const goldStatements = (db, row, gold) =>
  gold > 0 ? [db.prepare('UPDATE characters SET gold = gold + ?, version = version + 1 WHERE id = ?').bind(gold, row.id)] : [];

// The character after a fight that brought gold, for its answer, so the page
// shows the purse as it is now; nothing after any other.
export const purseAfter = async (db, row, gold, now) => (gold > 0 ? { character: characterView(await loadPlayer(db, row.user_id), now) } : {});

// What the page tells of that gold: a win's, and the minutes of exploring it
// is worth.
export const winNumbers = (row) => ({ winGold: arenaWinGold(row.level, content()), winMinutes: arenaRules(content()).winMinutes });
