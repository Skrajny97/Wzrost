// What stands inside the Szklarnia (greenhouse.js) and what hangs in the Sala
// Bestiariusza (bestiary-hall.js), reckoned without the page: how far each plant of a
// bed has come up, and a family's creatures by the lands they live in.

// Where the plants of each bed stand in the drawing: the line of the soil and the
// middles of the plants, the back row first; and the order they come up in, from the
// middle of the bed to its ends.
const row = (line, from, to, count) => Array.from({ length: count }, (_, at) => ({ line, middle: Math.round(from + ((to - from) * at) / (count - 1)) }));
export const BEDS = {
  first: [...row(202, 72, 328, 9), ...row(211, 54, 346, 10)],
  second: row(157, 108, 292, 7),
};
const comingUp = (places) => places.map((place, at) => ({ place, at })).sort((a, b) => Math.abs(a.place.middle - 200) + (a.at % 3) * 26 - Math.abs(b.place.middle - 200) - (b.at % 3) * 26).map(({ at }) => at);
const ORDER = Object.fromEntries(Object.entries(BEDS).map(([bed, places]) => [bed, comingUp(places)]));

// How far each plant of a bed is, in the bed's own order of places, for `share` of its
// store: 0 nothing yet, 1 a sprout, 2 a seedling, 3 the herb itself. They come up one
// after another, about a third of the bed growing at a time, and stand full all of them
// with the store.
export function plantStages(bed, share) {
  const places = BEDS[bed];
  const wave = Math.ceil(places.length / 3);
  const stages = places.map(() => 0);
  ORDER[bed].forEach((at, turn) => {
    const grown = (share * (places.length + wave - 1) - turn) / wave;
    stages[at] = grown >= 1 ? 3 : grown >= 0.5 ? 2 : grown > 0 ? 1 : 0;
  });
  return stages;
}

// The creatures of a family by the lands they live in, the nearest land first, each
// once: { land, list: [{ id, name, met }] }.
export function familyLands(id, regions, met) {
  const known = new Set(met);
  const seen = new Set();
  const lands = new Map();
  for (const region of regions) {
    for (const danger of region.dangers) {
      if (danger.family !== id || seen.has(danger.monsterId)) continue;
      seen.add(danger.monsterId);
      lands.set(region.land, [...(lands.get(region.land) ?? []), { id: danger.monsterId, name: danger.name, met: known.has(danger.monsterId) }]);
    }
  }
  return [...lands].map(([land, list]) => ({ land, list }));
}
