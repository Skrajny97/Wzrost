// The trip of a Drużyna's exploration (parties.js): the one who set out,
// with the copies of the others (`copies`), its roster and seed kept with
// it, or null. Its fights keep the potions' windows it set out with
// (claimWindows in the engine's potions.js), so what is drunk on the way
// works from the next exploration (brewing.js).
export function tripCrew(activity) {
  if (activity?.kind !== 'hunt') return null;
  const party = JSON.parse(activity.options ?? '{}').party;
  return party?.seed && party.trip && party.roster?.length > 0 ? party : null;
}
