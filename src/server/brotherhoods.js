// The Łowisko of the Teren Bractw (the Bractwa module, #366; 2249 B with the
// author's change; hunting-ground.js in the engine): the hunts for a creature
// whose trophy the character lacks. The glade itself is brotherhood-place.js.
// Only where BROTHERHOODS is on (features.js); elsewhere these addresses are
// not there.

import { huntingGroundQuarries } from '../engine/index.js';
import { characterView, earlyAreaOf, loadPlayer, requireIdlePlayer, requirePlayer } from './characters.js';
import { content } from './content.js';
import { brotherhoodsOn } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { beginHunt } from './hunts.js';
import { requireOpen } from './settlement.js';

function requireBrotherhoods(row) {
  if (!brotherhoodsOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  requireOpen(row, 'settlement');
}

// The creatures the Łowisko offers the character, each with the place of its hunt, from what the character
// has met and the trophies it holds.
const quarriesOf = (row) =>
  huntingGroundQuarries(
    { met: JSON.parse(row.met ?? '[]'), discovered: JSON.parse(row.discovered ?? '{}'), level: row.level, classLevel: row.class_level, early: earlyAreaOf(row) },
    content(),
  );

// The hunt's length, the same for everyone, as the narrator tells it (2249):
// also from the 20th to the 24th level, whose explorations last at most half
// an hour.
const groundMinutes = () => content().settlement.brotherhoodsModule.huntingGround.minutes;

// The Łowisko for the page: the hunt's length and the creatures, each with
// its rarity, its trophy (for its picture, name and words) and its place.
export function huntingGroundView(row) {
  return {
    minutes: groundMinutes(),
    creatures: quarriesOf(row).map(({ monsterId, area }) => {
      const monster = content().monstersById[monsterId];
      const trophy = content().trophyByMonster[monsterId];
      return {
        id: monsterId,
        name: monster.name,
        rarity: monster.rarity,
        trophy: { id: trophy.id, name: trophy.name, description: trophy.description },
        area: { id: area.id, name: area.name, minLevel: area.minLevel, maxLevel: area.maxLevel },
      };
    }),
  };
}

export async function getHuntingGround(context) {
  const { player } = await requirePlayer(context);
  requireBrotherhoods(player.row);
  return json({ huntingGround: huntingGroundView(player.row), character: characterView(player, context.now) });
}

// { monsterId, potions?, healBelow? }: the character sets out on the
// Łowisko's hunt for a creature it offers, as on an exploration of the
// hunt's length in that creature's place (beginHunt with its `quarry`),
// with the potions chosen; it is away till the hunt ends.
export async function huntOnHuntingGround(context) {
  const { session, player } = await requireIdlePlayer(context);
  requireBrotherhoods(player.row);
  const body = await readJson(context.request);
  const quarry = quarriesOf(player.row).find((one) => one.monsterId === body.monsterId);
  if (!quarry) throw new ApiError(409, 'no_quarry', 'Na tego stwora nie zapolujesz teraz na Łowisku.');
  await beginHunt(
    context.env.DB,
    player,
    { areaId: quarry.area.id, minutes: groundMinutes(), potions: body.potions, healBelow: body.healBelow },
    context.now,
    { quarry: quarry.monsterId },
  );
  return json({ character: characterView(await loadPlayer(context.env.DB, session.userId), context.now) }, 201);
}
