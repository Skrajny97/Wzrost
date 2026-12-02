// A guild's Oblężenia Grodów of this week made in the local database of a
// dev server (npm run dev), for the screenshots of the Gildia's board
// (tools/guild-board-shots.cjs) and tools/layout-check.cjs: real sieges
// that the server itself resolves (src/server/guild-siege.js), whatever the
// day. The guild of `leader` attacks the fort of Wilcza Wataha [WW] on its
// fifth turn, the walls cracking, and Krucza Straż [KS] attacks its fort
// on its eleventh, the walls fallen and the courtyard holding on (or at the
// Sala Narad, `defendAt: 'hall'`); `attackAt: 'hall'` puts the attack at
// the Sala Narad instead, on its fourteenth turn. Each siege's turns are
// laid around now (the current one half gone), all but the last ended
// resolved, and that one with the orders of both sides waiting for the
// server, so the first look at the page resolves it as the cron would:
// its clashes fought as at the Arena, or at the Sala Narad the champions
// drawn by the server and their duels. The rival guilds' members have names
// of the old Slavic kind, no player's.
//
//   rivalsSql(stamp)                      the rival guilds and their members, once a run
//   siegeSql({ leader, members, stamp, now, defendAt, attackAt })
//                                         the sieges anew (the ones before of this run gone)
//   weekKey(now)                          the week's key, its Monday in Poland

const fs = require('node:fs');
const path = require('node:path');

const guilds = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/guilds.json'), 'utf8'));
const TURN = guilds.siege.turnHours * 3600000;
// Each class's place in a fight (data/classes.json).
const POSITIONS = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(__dirname, '../data/classes.json'), 'utf8')).map((one) => [one.id, one.position]));

// The rival guilds, their members [name, class, level]: Wilcza Wataha,
// whose fort the guild attacks, and Krucza Straż, which attacks the guild's.
const RIVALS = {
  WW: {
    name: 'Wilcza Wataha',
    members: [
      ['Bożydar', 'warrior', 149],
      ['Czcibor', 'cleric', 144],
      ['Dobiesław', 'mage', 141],
      ['Lubomira', 'archer', 137],
      ['Wiesława', 'shadow', 133],
    ],
  },
  KS: {
    name: 'Krucza Straż',
    members: [
      ['Gniewosz', 'warrior', 152],
      ['Mirosława', 'mage', 147],
      ['Sobiesław', 'archer', 143],
      ['Radomiła', 'cleric', 139],
      ['Przybysław', 'shadow', 136],
      ['Witomir', 'warrior', 131],
    ],
  },
};

// "2026-11-30": the Monday of the week of `now` on the Polish clock, as the
// server keys the week (questPeriod).
function weekKey(now) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date(now));
  const weekday = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', weekday: 'short' }).format(new Date(now));
  const back = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(weekday);
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date - back)).toISOString().slice(0, 10);
}

const quote = (text) => `'${String(text).replace(/'/g, "''")}'`;
const characterId = (name) => `(SELECT id FROM characters WHERE name = ${quote(name)})`;
const guildOf = (name) => `(SELECT guild_id FROM guild_members WHERE character_id = ${characterId(name)})`;

// The rival guilds and their members, each of an account of its own, made
// in the database; their names and tags freed first where an earlier run
// left them.
function rivalsSql(stamp) {
  const names = Object.values(RIVALS).flatMap((rival) => rival.members.map(([name]) => name));
  const login = `rywale${stamp}`;
  return [
    `UPDATE characters SET name = substr(name, 1, 10) || id, name_key = name_key || '-' || id WHERE name_key IN (${names.map((name) => quote(name.toLowerCase())).join(', ')})`,
    `UPDATE guilds SET name = 'Dawny gród ' || id, name_key = 'dawny gród ' || id, tag = 'D' || (id % 1000) WHERE tag IN ('WW', 'KS') OR name_key IN ('wilcza wataha', 'krucza straż')`,
    `INSERT INTO users (login, password_hash, created_at) VALUES (${quote(login)}, 'x', 1)`,
    ...Object.entries(RIVALS).flatMap(([tag, rival]) => [
      `INSERT INTO guilds (name, name_key, tag, created_at) VALUES (${quote(rival.name)}, ${quote(rival.name.toLowerCase())}, '${tag}', 1)`,
      ...rival.members.flatMap(([name, classId, level], index) => [
        `INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, level, class_level, position, hp, hp_at, created_at)
         SELECT id, 'aside', ${quote(name)}, ${quote(name.toLowerCase())}, '${classId}', '${name.endsWith('a') ? 'female' : 'male'}', ${level}, 90, '${POSITIONS[classId]}', 100, 1, 1 FROM users WHERE login = ${quote(login)}`,
        `INSERT INTO guild_members (character_id, guild_id, role, joined_at) SELECT ${characterId(name)}, id, '${index === 0 ? 'leader' : 'member'}', ${2 + index} FROM guilds WHERE tag = '${tag}'`,
      ]),
    ]),
  ];
}

// The sieges of the guild of `leader` (its other members `members`, by
// name) laid around `now`; `stamp` names this run's, which go first.
function siegeSql({ leader, members, stamp, now, defendAt = 'yard', attackAt = 'walls' }) {
  const week = weekKey(now);
  const seed = (which) => `scene-${stamp}-${which}`;
  const siege = (which) => `(SELECT id FROM guild_sieges WHERE seed = '${seed(which)}')`;
  const own = [leader, ...members];
  const ww = RIVALS.WW.members.map(([name]) => name);
  const ks = RIVALS.KS.members.map(([name]) => name);
  // The guild's and its rivals' sieges of this week: the server may have
  // drawn some already (at the first character loaded in the week, as the
  // week's Sława is frozen, guild-fame.js), and this run laid its own.
  const theirs = `(${[guildOf(leader), "(SELECT id FROM guilds WHERE tag = 'WW')", "(SELECT id FROM guilds WHERE tag = 'KS')"].join(', ')})`;
  const these = `SELECT id FROM guild_sieges WHERE week = '${week}' AND (attacker_id IN ${theirs} OR defender_id IN ${theirs})`;
  const statements = [
    // No draw of this week where the server has none yet: the guilds of the
    // dev database stay out of it.
    `INSERT OR IGNORE INTO guild_siege_weeks (week, seed, guilds, drawn_at) VALUES ('${week}', 'scene', '[]', ${now})`,
    ...['guild_siege_orders', 'guild_siege_machines', 'guild_siege_champions', 'guild_siege_turns', 'guild_siege_fights', 'guild_siege_chests', 'guild_siege_results'].map(
      (table) => `DELETE FROM ${table} WHERE siege_id IN (${these})`,
    ),
    `DELETE FROM guild_sieges WHERE id IN (${these})`,
  ];
  // A siege on its turn `current` (half gone), `resolved` turns resolved.
  const insertSiege = (which, { attacker, defender, phase, current, resolved, ring, sections }) =>
    `INSERT INTO guild_sieges (week, phase, attacker_id, attacker_name, attacker_tag, defender_id, defender_name, defender_tag, seed, starts_at, turns, turn, ring, sections, created_at)
     SELECT '${week}', ${phase}, a.id, a.name, a.tag, d.id, d.name, d.tag, '${seed(which)}', ${Math.round(now - (current - 0.5) * TURN)}, 18, ${resolved}, ${ring}, '${JSON.stringify(sections)}', ${now}
     FROM guilds a, guilds d WHERE a.id = ${attacker} AND d.id = ${defender}`;
  // Orders of a turn: [name, section, way, seen?], each of its guild.
  const orders = (which, turn, side, list, at) =>
    list.map(
      ([name, section, way, seen = null], index) =>
        `INSERT INTO guild_siege_orders (siege_id, turn, character_id, guild_id, side, section, way, seen, at) VALUES (${siege(which)}, ${turn}, ${characterId(name)}, ${guildOf(name)}, '${side}', '${section}', '${way}', ${seen === null ? 'NULL' : seen}, ${at + index * 60000})`,
    );
  const machine = (which, id, collected, ready, guild) =>
    `INSERT INTO guild_siege_machines (siege_id, machine, guild_id, collected, ready_at) VALUES (${siege(which)}, '${id}', ${guild}, '${JSON.stringify(collected)}', ${ready ? now - 30 * TURN : 'NULL'})`;
  const m = (index) => own[1 + (index % (own.length - 1))];
  const ours = guildOf(leader);
  const walls = { gate: 0, 'west-wall': 0, 'east-wall': 0, 'north-tower': 0 };
  // The attack on Wilcza Wataha.
  if (attackAt === 'hall') {
    statements.push(
      insertSiege('a', { attacker: ours, defender: "(SELECT id FROM guilds WHERE tag = 'WW')", phase: 0, current: 14, resolved: 12, ring: 3, sections: { ...walls, 'lower-yard': 0, 'upper-yard': 0, hall: 100 } }),
      // Those who gave an order in the siege, the pool of the server's draw.
      ...orders('a', 2, 'attack', own.slice(0, 8).map((name, index) => [name, ['gate', 'east-wall', 'north-tower'][index % 3], ['storm', 'volley', 'sap'][index % 3]]), now - 12 * TURN),
      // Its defenders far stronger, so that the Sala Narad holds.
      `UPDATE characters SET level = 185 WHERE name IN (${ww.map(quote).join(', ')})`,
    );
  } else {
    statements.push(
      insertSiege('a', { attacker: ours, defender: "(SELECT id FROM guilds WHERE tag = 'WW')", phase: 0, current: 5, resolved: 3, ring: 1, sections: { gate: 85, 'west-wall': 100, 'east-wall': 90, 'north-tower': 35, 'lower-yard': 100, 'upper-yard': 100, hall: 100 } }),
      `UPDATE characters SET level = CASE name ${RIVALS.WW.members.map(([name, , level]) => `WHEN ${quote(name)} THEN ${level}`).join(' ')} ELSE level END WHERE name IN (${ww.map(quote).join(', ')})`,
      // The fourth turn, ending: storms on the Gate against its shields and
      // pitch, sapping at the North Tower, the East Wall's repairs.
      ...orders('a', 4, 'attack', [[leader, 'gate', 'storm'], [m(0), 'gate', 'storm'], [m(1), 'gate', 'volley'], [m(2), 'north-tower', 'sap'], [m(3), 'north-tower', 'sap'], [m(4), 'east-wall', 'volley'], [m(5), 'gate', 'storm'], [m(6), 'west-wall', 'feint'], [m(7), 'gate', 'scout', 3]], now - 1.3 * TURN),
      ...orders('a', 4, 'defend', [[ww[0], 'gate', 'man'], [ww[1], 'gate', 'pitch'], [ww[2], 'east-wall', 'man'], [ww[3], 'gate', 'repair'], [ww[4], 'east-wall', 'repair']], now - 1.2 * TURN),
      // The fifth, going on: the character's own storm on the Gate first.
      ...orders('a', 5, 'attack', [[leader, 'gate', 'storm'], [m(0), 'gate', 'storm'], [m(1), 'east-wall', 'scout', 6], [m(2), 'gate', 'volley'], [m(3), 'east-wall', 'sap'], [m(5), 'gate', 'storm'], [m(7), 'west-wall', 'feint'], [m(9), 'gate', 'scout', 9], [m(10), 'east-wall', 'sap']], now - 0.4 * TURN),
      ...orders('a', 5, 'defend', [[ww[0], 'gate', 'man'], [ww[1], 'east-wall', 'pitch']], now - 0.3 * TURN),
      machine('a', 'ram', { wood: 3000, 'iron-ore': 1200 }, true, ours),
      machine('a', 'catapult', { wood: 1550, stone: 1550 }, false, ours),
      machine('a', 'ladders', { wood: 600 }, false, ours),
    );
  }
  // The attack of Krucza Straż on the guild's fort.
  const ks0 = "(SELECT id FROM guilds WHERE tag = 'KS')";
  if (defendAt === 'hall') {
    statements.push(
      insertSiege('b', { attacker: ks0, defender: ours, phase: 1, current: 14, resolved: 12, ring: 3, sections: { ...walls, 'lower-yard': 0, 'upper-yard': 0, hall: 100 } }),
      ...orders('b', 2, 'defend', own.slice(0, 8).map((name, index) => [name, ['gate', 'east-wall', 'north-tower'][index % 3], ['man', 'repair', 'pitch'][index % 3]]), now - 12 * TURN),
      // Its attackers far weaker, so that the Sala Narad holds.
      `UPDATE characters SET level = 40 WHERE name IN (${ks.map(quote).join(', ')})`,
    );
  } else {
    statements.push(
      insertSiege('b', { attacker: ks0, defender: ours, phase: 1, current: 11, resolved: 9, ring: 2, sections: { ...walls, 'lower-yard': 75, 'upper-yard': 90, hall: 100 } }),
      `UPDATE characters SET level = CASE name ${RIVALS.KS.members.map(([name, , level]) => `WHEN ${quote(name)} THEN ${level}`).join(' ')} ELSE level END WHERE name IN (${ks.map(quote).join(', ')})`,
      // The tenth turn, ending: Krucza Straż's storms on the Lower
      // Courtyard against its shields, pitch and repairs.
      ...orders('b', 10, 'attack', [[ks[0], 'lower-yard', 'storm'], [ks[1], 'lower-yard', 'volley'], [ks[2], 'lower-yard', 'sap'], [ks[3], 'lower-yard', 'storm'], [ks[4], 'lower-yard', 'storm'], [ks[5], 'upper-yard', 'sap']], now - 1.3 * TURN),
      ...orders('b', 10, 'defend', [[leader, 'lower-yard', 'man'], [m(0), 'upper-yard', 'repair'], [m(1), 'upper-yard', 'man'], [m(2), 'lower-yard', 'pitch'], [m(4), 'lower-yard', 'man'], [m(5), 'upper-yard', 'scout', 2], [m(8), 'upper-yard', 'repair'], [m(9), 'lower-yard', 'repair']], now - 1.2 * TURN),
      // The eleventh, going on: no order of the character's yet.
      ...orders('b', 11, 'defend', [[m(0), 'lower-yard', 'man'], [m(1), 'lower-yard', 'repair'], [m(2), 'lower-yard', 'scout', 11], [m(3), 'upper-yard', 'man'], [m(5), 'lower-yard', 'man'], [m(7), 'upper-yard', 'feint'], [m(10), 'lower-yard', 'man'], [m(6), 'lower-yard', 'repair']], now - 0.4 * TURN),
      machine('b', 'palisade', { wood: 3000, stone: 1000 }, true, ours),
      machine('b', 'pitch-pots', { 'iron-ore': 675, wood: 450 }, false, ours),
      machine('b', 'crossbows', { wood: 1200, 'iron-ore': 1200 }, false, ours),
    );
  }
  return statements;
}

module.exports = { RIVALS, TURN, rivalsSql, siegeSql, weekKey };
