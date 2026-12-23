// The scenes that move by sheets of frames, for pictures in the simulator
// (ios/InsightUITests/SheetsTests.swift): the character on each of its
// mounts on a trip, on foot, and at each of its works. Of each the place on
// the page and what the database has to say for it, for the last character.

const own = '(SELECT MAX(id) FROM characters WHERE name = \'Dobrawa\')';
const LOOKS = ['sabertooth', 'reindeer', 'bison', 'stag', 'dragon', 'turon', 'bies'];
const WORKS = { herbs: 'system-grove', potions: 'system-workshop', items: 'system-workbench', minerals: 'system-mine', jewels: 'system-lapidary', fish: 'system-pond', crops: 'system-field', dishes: 'system-kitchen' };
const MATES = [
  { id: 'mira', name: 'Mira', classId: 'mage', appearance: 'female', skills: [], relation: 0 },
  { id: 'bor', name: 'Bor', classId: 'warrior', appearance: 'male', skills: [], relation: 0 },
];
const busy = (now, kind, place, options = {}) => [
  `DELETE FROM activities WHERE character_id = ${own}`,
  `INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, options) VALUES (${own}, '${kind}', '${place}', 60, ${now - 600000}, ${now + 3000000}, 'x', 1000, '${JSON.stringify(options)}')`,
];
// `glow`: with an aura, whose light is a strip of its own under the mount's;
// `mates`: so many companions riding along.
const ride = (mount, look, { glow = false, mates = 0 } = {}) => ({
  hash: '#/walka',
  statements: (now) => [
    ...busy(now, 'hunt', 'beaver-dams', mates > 0 ? { companions: MATES.slice(0, mates) } : {}),
    `UPDATE characters SET cosmetics = '${JSON.stringify({ owned: [...LOOKS, 'aura-wrath'], ...(look && { mountSkin: look }), ...(glow && { aura: 'aura-wrath' }) })}', settlement = json_set(COALESCE(settlement, '{}'), '$.mount', ${mount}), version = version + 1 WHERE id = ${own}`,
  ],
});

export const SCENES = {
  'na-nogach': ride(0),
  kuc: ride(1),
  kon: ride(2),
  rumak: ride(3),
  ...Object.fromEntries(LOOKS.map((look) => [look, ride(3, look)])),
  // With the light of an aura, and beside others.
  ...Object.fromEntries(['stag', 'sabertooth'].map((look) => [`${look}-aura`, ride(3, look, { glow: true })])),
  'rumak-aura': ride(3, null, { glow: true }),
  'stag-dwoje': ride(3, 'stag', { mates: 1 }),
  'stag-aura-troje': ride(3, 'stag', { glow: true, mates: 2 }),
  ...Object.fromEntries(Object.entries(WORKS).map(([kind, place]) => [kind, { hash: '#/profesje', statements: (now) => busy(now, kind, place) }])),
};
