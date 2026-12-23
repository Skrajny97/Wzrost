// The scenes that move by sheets of frames, for pictures in the simulator
// (ios/InsightUITests/SheetsTests.swift): the character on each of its
// mounts on a trip, on foot, and at each of its works. Of each the place on
// the page and what the database has to say for it, for the last character.

const own = '(SELECT MAX(id) FROM characters WHERE name = \'Dobrawa\')';
const LOOKS = ['sabertooth', 'reindeer', 'bison', 'stag', 'dragon', 'turon', 'bies'];
const WORKS = { herbs: 'system-grove', potions: 'system-workshop', items: 'system-workbench', minerals: 'system-mine', jewels: 'system-lapidary', fish: 'system-pond', crops: 'system-field', dishes: 'system-kitchen' };
const busy = (now, kind, place) => [
  `DELETE FROM activities WHERE character_id = ${own}`,
  `INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, options) VALUES (${own}, '${kind}', '${place}', 60, ${now - 600000}, ${now + 3000000}, 'x', 1000, '{}')`,
];
const ride = (mount, look) => ({
  hash: '#/walka',
  statements: (now) => [
    ...busy(now, 'hunt', 'beaver-dams'),
    `UPDATE characters SET cosmetics = '${JSON.stringify({ owned: LOOKS, ...(look && { mountSkin: look }) })}', settlement = json_set(COALESCE(settlement, '{}'), '$.mount', ${mount}), version = version + 1 WHERE id = ${own}`,
  ],
});

export const SCENES = {
  'na-nogach': ride(0),
  kuc: ride(1),
  kon: ride(2),
  rumak: ride(3),
  ...Object.fromEntries(LOOKS.map((look) => [look, ride(3, look)])),
  ...Object.fromEntries(Object.entries(WORKS).map(([kind, place]) => [kind, { hash: '#/profesje', statements: (now) => busy(now, kind, place) }])),
};
