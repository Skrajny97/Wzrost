// What the effects of actions in the game's other modules show (game-fx.js;
// GAME_FX, DECISIONS.md, "Efekty w innych modułach"), worked out from the
// answers before and after an action. Plain functions of their arguments:
// no page, no storage and no clock, so the tests read them as they are
// (test/game-fx.test.js).

import { share } from './guild-fx-plan.js';

// A try on the Kowadło (`done`, the answer's upgrade: { result, from, to }):
// an upgrade done to its new level, or a failure, the item a level down
// (`dropped`) or kept where it stood; null where the item broke, its card
// closed with it.
export function anvilEffect(done) {
  if (!done || done.result === 'broken') return null;
  return { kind: done.result === 'success' ? 'success' : 'failure', from: done.from, to: done.to, dropped: done.to < done.from };
}

// A store of the Obóz collected (`collected`, the answer's: { resource,
// amount }; `had`, what the character held of the resource before): its
// resource, the amount gathered and the count before and after; whether it
// flies into the count over the board (`into`), which the gold of the Staw
// Midasa has not (its count is in the top bar). Null for nothing gathered.
export function storeEffect(collected, had) {
  if (!collected || !(collected.amount > 0)) return null;
  const from = had ?? 0;
  return { resource: collected.resource, amount: collected.amount, from, to: from + collected.amount, into: collected.resource !== 'gold' };
}

// The quests of a period whose rewards an action took (`before` and
// `after`, the period as the character had it before the action and has it
// after: { quests: [{ index, claimed }], chest: { opened } }): their places
// on its list, in order, and whether its chest opened with them. Null where
// nothing was taken.
export function claimedQuests(before, after) {
  if (!before || !after) return null;
  const was = new Map((before.quests ?? []).map((quest) => [quest.index, quest]));
  const places = (after.quests ?? []).flatMap((quest, place) => (quest.claimed && was.has(quest.index) && !was.get(quest.index).claimed ? [place] : []));
  const chest = Boolean(after.chest?.opened && !before.chest?.opened);
  return places.length > 0 || chest ? { places, chest } : null;
}

// A blow on the Postrach Krainy or the Bestia Gildii (`after`, its bar as
// the answer gives it: { hp, maxHp }; `attack`, the answer's: { kind,
// damage, fell }): the blow in its kind (a Podcięcie's or a Cios), its
// damage, and the bar before it and after it, worked out from the blow
// alone (whatever the others took off meanwhile is not its); whether it
// felled it.
export function bossBlow(after, attack) {
  if (!after || !attack) return null;
  const damage = Math.max(0, attack.damage ?? 0);
  const before = Math.min(after.maxHp, after.hp + damage);
  return {
    kind: attack.kind === 'undercut' ? 'undercut' : 'strike',
    damage,
    from: share(before, after.maxHp),
    to: share(after.hp, after.maxHp),
    hp: { from: before, to: after.hp },
    fell: Boolean(attack.fell),
  };
}
