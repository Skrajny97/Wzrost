// Somebody's Obóz or Warownia as anybody may look at it, from the screen of its
// Chata (house-visits.js; the author, 28.12.2026: „możemy też pozwolić podejrzeć
// Obóz/Warownię osobnym przyciskiem na tym samym ekranie, który będzie wyświetlał Obóz
// wraz z levelami, ozdobami i stylem takim jak dany gracz posiada, ale tylko do
// obejrzenia sobie”; DECISIONS.md, „Czyjś Obóz z jego Chaty”): its buildings with their
// levels, the decorations kept on and the look worn, as its player sees them. Nothing
// of what is in its stores, what a build costs or how long it still takes.

import { buildingLevel, campLevel, construction } from '../engine/camp.js';
import { fortressStands } from '../engine/fortress.js';
import { buildingLook, buildingOpen, settlementOpen } from './characters.js';
import { content } from './content.js';
import { fortressOn } from './features.js';
import { houseRead, houseSql, looksOf, refused, rules } from './house.js';
import { ApiError, json } from './http.js';
import { nameKey } from './names.js';
import { OWN_CHARACTERS } from './roles.js';
import { requirePlayableWith } from './sessions.js';
import { campLooksView } from './winter.js';

const WHOLE = 'house'; // the Chata, a building and the slot of its look from outside

// Whether the camp of the character `whose` (in SQL) is a Warownia, for the words of the
// way there on the screen of its Chata (house-visits.js), and that read at `now`.
export const fortressSql = (whose) => `(SELECT json_object('level', level, 'endsAt', ends_at) FROM buildings WHERE character_id = ${whose} AND building_id = '${content().camp.fortress.id}')`;
export const fortressRead = (found, now) => stands(found ? { [content().camp.fortress.id]: JSON.parse(found) } : {}, now);
const stands = (stored, now) => fortressOn() && fortressStands(stored, now, content());

// GET /api/house/camp/:name.
export async function visitCamp(context) {
  const { now } = context;
  const { read } = await requirePlayableWith(context, () => [
    context.env.DB.prepare(
      `SELECT c.name, c.level, c.class_level, c.prefs, c.settlement, c.winter, c.cosmetics, ${houseSql('c.id')} AS house,
         (SELECT json_group_object(building_id, json_object('level', level, 'endsAt', ends_at)) FROM buildings WHERE character_id = c.id) AS buildings
       FROM characters c WHERE c.name_key = ? AND c.${OWN_CHARACTERS}`,
    ).bind(nameKey(String(context.params.name ?? ''))),
  ]);
  const [row] = read[0].results;
  if (!row) throw new ApiError(404, 'no_character', 'Nie ma takiej postaci.');
  const house = houseRead(row.house, now);
  if (!house || house.level < 1) throw refused('no_house');
  return json({ camp: campSeen(row, JSON.parse(row.buildings), house, now) });
}

function campSeen(row, stored, house, now) {
  const { winterLook, campDecorations, campStyle } = campLooksView(row, now);
  const { name } = rules().building;
  return {
    name: row.name,
    level: campLevel(stored, now, content()),
    fortress: stands(stored, now),
    // Whether it has the Osada, whose road the old board has a band for.
    settlement: settlementOpen(row),
    winter: winterLook,
    style: campStyle,
    underway: construction(stored, now)?.buildingId ?? null,
    buildings: [
      ...content()
        .buildings.filter((building) => buildingOpen(building, row, stored, now))
        .map((building) => {
          const level = buildingLevel(stored[building.id], now);
          return { id: building.id, name: building.name, level, ...buildingLook(building, level) };
        }),
      { id: WHOLE, name, level: house.level, outside: looksOf(house)[WHOLE] },
    ],
    decorations: campDecorations.filter(({ on }) => on).map(({ spot, art }) => ({ spot, art })),
  };
}
