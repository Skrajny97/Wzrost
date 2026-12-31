// Pictures of the guild's members and a member's card (GUILD_PEOPLE; src/client/
// guild-people.js) for the author's review page: on his phone (384 × 832 at 2.8125) and on
// computers (1366 × 768 and 1920 × 1080), and looked at on phones of 320, 360 and 430 px, where
// only what does not fit is listed.
//
// The guild is made in the local database: fourteen invented people with old Slavic names, no
// player's, one of them with the longest name the game lets anybody have, on Thursday
// 14 January 2027 at 18:40 in Poland, whatever the day (the server takes the hour from the
// request, TEST_CLOCK). What each did is written in the tables the game itself writes it in,
// so the card counts it as anybody's. A second guild has thirty members and numbers as large
// as they come.
//
// Against a dev server with the switch and the tests' clock, from the repo folder:
//   npm run dev -- --var GUILD_PEOPLE:on --var TEST_CLOCK:on
//   SQLITE=<the server's database file> node tools/guild-people-shots.cjs [base URL] [folder] [--only karta,zapros]
// Ends with code 1 when something does not fit or a step fails.

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const onlyAt = args.indexOf('--only');
const ONLY = onlyAt >= 0 ? args.splice(onlyAt, 2)[1].split(',') : null;
const BASE = args[0] ?? 'http://127.0.0.1:8787';
const OUT = args[1] ?? path.join(process.cwd(), 'guild-people-shots');

const [MINUTE, HOUR, DAY] = [60000, 3600000, 86400000];
const NOW = Date.UTC(2027, 0, 14, 17, 40);
// A moment of the Polish clock, in winter; the days of this week from its Monday.
const at = (year, month, date, hour = 12, minute = 0) => Date.UTC(year, month - 1, date, hour - 1, minute);
const day = (index, hour = 12, minute = 0) => at(2027, 1, 11 + index, hour, minute);
const WEEK = '2027-01-11';
const BEFORE = ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04'];
const keyOf = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date(ms));

// --- The people ----------------------------------------------------------------

// Each: its rank (one of the guild's own by its name), its class, look, skin, form, level, when
// it joined, how long it has been away, and its Sława of this week. What it did besides comes
// out of the last (`share`), but for the one whose card the pictures show.
const RANKS = [
  { name: 'Skarbnik', seal: 'merchants', rights: ['chest', 'forum', 'notices', 'laboratory'] },
  { name: 'Taktyk', seal: 'hunters', rights: ['chest', 'forum', 'rally', 'siege', 'council'] },
  { name: 'Weteran', seal: 'herbalists', rights: ['chest', 'forum', 'recruit'] },
];
const person = (name, rank, look, level, joined, away, fame) => ({ name, rank, look, level, joined, away, fame });
const PEOPLE = [
  person('Stanimir', 'leader', ['warrior', 'male', 'tan', 'world-shield'], 212, at(2026, 10, 14), 0, 268),
  person('Witosława', 'deputy', ['archer', 'female', 'light', 'star-lord'], 206, at(2026, 10, 14), 0, 241),
  person('Gniewomir', 'deputy', ['shadow', 'male', 'pale', 'navia-king'], 188, at(2026, 10, 20), 84 * MINUTE, 176),
  person('Zbysława', 'Skarbnik', ['cleric', 'female', 'golden', 'archangel'], 171, at(2026, 10, 28), 0, 206),
  person('Radogost', 'Taktyk', ['warrior', 'male', 'brown', 'ravager'], 174, at(2026, 11, 9), 0, 214),
  person('Niegosława', 'Weteran', ['shadow', 'female', 'pale', 'dark-prince'], 160, at(2026, 11, 2), 26 * HOUR, 142),
  person('Ziemowit', 'Weteran', ['archer', 'male', 'tan', 'thunderer'], 155, at(2026, 11, 5), 9 * HOUR, 118),
  person('Lubomira', 'member', ['mage', 'female', 'light', 'elder-druid'], 179, at(2026, 11, 12), 0, 198),
  person('Wszechświętosławomir', 'member', ['cleric', 'male', 'light', 'heaven-avenger'], 168, at(2026, 11, 18), 132 * MINUTE, 187),
  person('Dobrosława', 'member', ['mage', 'female', 'dark', 'frost-monarch'], 149, at(2026, 11, 30), 0, 131),
  person('Sulisław', 'member', ['mage', 'male', 'light', 'elemental-avatar'], 141, at(2026, 12, 6), 50 * HOUR, 44),
  person('Bogna', 'member', ['warrior', 'female', 'golden', 'arena-legend'], 133, at(2026, 12, 14), 3 * HOUR, 87),
  person('Mścisław', 'member', ['archer', 'male', 'tan', 'master-hunter'], 118, at(2026, 12, 27), 170 * HOUR, 0),
  person('Unisława', 'novice', ['cleric', 'female', 'light', 'priest'], 64, at(2027, 1, 12, 20), 36 * MINUTE, 36),
];
const SHOWN = {
  week: { den: 11, damage: 68412950, trials: 9, conquest: 12, gate: 3, siege: 13, help: 18, put: 12, took: 7, gifts: { gold: 1250000, wood: 4200, stone: 3600, 'iron-ore': 1850 } },
  before: { fame: 2172, den: 20, damage: 124227850, trials: 103, conquest: 109, gate: 16, siege: 75, help: 128, put: 19, took: 9, gifts: { gold: 17187500, wood: 57200, stone: 44650, 'iron-ore': 26050 } },
};
const shareOf = ({ fame }) => {
  const share = fame / 268;
  const of = (most) => Math.round(most * share);
  const gifts = (times) => ({ gold: of(1850000 * times), wood: of(6200 * times), stone: of(4800 * times), 'iron-ore': of(2600 * times) });
  return {
    week: { den: of(12), damage: of(12) * of(6400000), trials: Math.min(10, of(10)), conquest: of(12), gate: of(4), siege: of(17), help: of(20), put: of(15), took: of(6), gifts: gifts(1) },
    before: { fame: fame * 10 + (fame > 0 ? 32 : 0), den: of(33), damage: of(33) * of(6100000), trials: of(130), conquest: of(120), gate: of(20), siege: of(90), help: of(150), put: of(26), took: of(13), gifts: gifts(12) },
  };
};
const MANY = ['Jarogniew', 'Dobiesław', 'Bożydar', 'Wiesława', 'Czcibor', 'Mirosława', 'Przybysława', 'Sobiesław', 'Radomiła', 'Witomir', 'Gniewosz', 'Jaromira', 'Lechosław', 'Domosława', 'Krzesimir', 'Bronisława', 'Świętopełk', 'Ludmiła', 'Dalibor', 'Wszebora', 'Jaropełk', 'Sędzimira', 'Bolemir', 'Żywisława', 'Miłorad', 'Strzeżymira', 'Chwalibóg', 'Niedamir', 'Tolisława', 'Nieprzemysława'];
const LOOKS = PEOPLE.map(({ look }) => look);

// --- The database ----------------------------------------------------------------

const db = new DatabaseSync(process.env.SQLITE);
db.exec('PRAGMA busy_timeout = 15000');
const run = (command, ...binds) => db.prepare(command).run(...binds);
const one = (command, ...binds) => db.prepare(command).get(...binds);
const stamp = Date.now().toString(36);

// An account signed in at the hour of the pictures, and what it asks the server.
function account(login) {
  let cookie = null;
  const ask = async (method, url, body) => {
    const response = await fetch(`${BASE}${url}`, { method, headers: { Origin: BASE, 'X-Test-Now': String(NOW), ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    if (!response.ok) throw new Error(`${method} ${url}: ${response.status} ${await response.text()}`);
    cookie = response.headers.get('Set-Cookie')?.split(';')[0] ?? cookie;
    return response.json();
  };
  return { login, ask, cookie: () => cookie };
}

// The names and the guilds of earlier runs, freed.
function freed(names, tags) {
  for (const name of names) run("UPDATE characters SET name = 'Dawna ' || id, name_key = 'dawna ' || id WHERE name_key = ?", name.toLowerCase());
  for (const tag of tags) run("UPDATE guilds SET name = 'Dawny gród ' || id, name_key = 'dawny gród ' || id, tag = 'D' || (id % 1000) WHERE tag = ?", tag);
}

async function founder({ name, look, level }, guild) {
  const player = account(`ludzie${guild.tag.toLowerCase()}${stamp}`);
  const password = 'pierwszekroki1';
  await player.ask('POST', '/api/auth/register', { login: player.login, email: `${player.login}@insight.test`, password, adult: true });
  run('UPDATE users SET email_confirmed_at = 1, chat_rules_at = 1 WHERE login = ?', player.login);
  await player.ask('POST', '/api/auth/login', { identifier: player.login, password });
  await player.ask('POST', '/api/character', { name, classId: look[0], appearance: look[1] });
  run('UPDATE characters SET level = ?, class_level = ?, evolution = ?, skin = ?, gold = 128465073, system_points = 1340, tutorial = NULL, hp = 999999, created_at = 1 WHERE name = ?', level, level - 44, look[3], look[2], name);
  await player.ask('POST', '/api/guild/found', guild);
  await player.ask('POST', '/api/streak');
  return player;
}

// Another player's character, copied from the founder's row: it plays it now (`away` 0), or did.
function character({ name, look: [classId, appearance, skin, evolution], level, away }, from) {
  const login = `inny${stamp}${name.toLowerCase()}`;
  run("INSERT INTO users (login, password_hash, created_at, seen_at) VALUES (?, 'x', 1, ?)", login, NOW - away);
  run(
    `INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, skin, evolution, level, class_level, position, hp, hp_at, created_at, seen_at)
     SELECT (SELECT id FROM users WHERE login = ?), 'player', ?, ?, ?, ?, ?, ?, ?, ?, position, hp, hp_at, 1, ? FROM characters WHERE id = ?`,
    login, name, name.toLowerCase(), classId, appearance, skin, evolution, level, Math.max(1, level - 44), NOW - away, from,
  );
  return one('SELECT id FROM characters WHERE name = ?', name).id;
}
const idOf = (name) => one('SELECT id FROM characters WHERE name = ?', name).id;

// What one did this week, in the tables of each part of the guild, and the weeks before as the
// game keeps them.
function deeds(guildId, id, { fame, away, joined }, { week, before }, parts) {
  // The days it has been here, from the morning after it came.
  const days = [0, 1, 2, 3].filter((index) => day(index, 9) > joined);
  const spread = (count) => Array.from({ length: count }, (_, index) => day(days[index % days.length], 9 + (index % 8), index % 50));
  // Its last attack is as fresh as it is itself.
  const upTo = (times) => times.map((time) => Math.min(time, NOW - away - 20 * MINUTE));
  spread(week.den).forEach((time, index) => run('INSERT INTO guild_expedition_hits (guardian_id, character_id, day, damage, created_at) VALUES (?, ?, ?, ?, ?)', parts.bosses[index % parts.bosses.length], id, keyOf(time), index === 0 ? week.damage - Math.floor(week.damage / week.den) * (week.den - 1) : Math.floor(week.damage / week.den), upTo([time])[0]));
  upTo(spread(week.trials)).forEach((time, index) => run("INSERT OR REPLACE INTO guild_trials (guild_id, week, character_id, trial, kind, count, progress, state, taken_at, done_at) VALUES (?, ?, ?, ?, 'killAny', 60, 60, 'done', ?, ?)", guildId, WEEK, id, index, day(0, 0), time));
  upTo(spread(week.conquest)).forEach((time, index) => run("INSERT INTO conquest_attacks (character_id, guild_id, territory_id, tenure, kind, damage, day, at) VALUES (?, ?, ?, 1, 'hit', 100, ?, ?)", id, guildId, parts.lands[index % parts.lands.length], keyOf(time), time));
  for (const index of days.slice(0, week.gate)) run("INSERT INTO guild_five_members (five_id, character_id, user_id, day, door, vote, sat_at) VALUES (?, ?, (SELECT user_id FROM characters WHERE id = ?), ?, 0, 'guild', ?)", parts.trips[index], id, id, keyOf(day(index)), day(index, 15));
  const turns = Array.from({ length: TURNS }, (_, index) => [index + 1, day(1, 1) + index * 4 * HOUR]);
  for (const [turn, time] of turns.filter(([, time]) => time > joined).slice(0, week.siege)) run("INSERT INTO guild_siege_orders (siege_id, turn, character_id, guild_id, side, section, way, at) VALUES (?, ?, ?, ?, 'attack', 'gate', 'storm', ?)", parts.siege, turn, id, guildId, time);
  upTo(spread(week.help)).forEach((time, index) => run('INSERT INTO guild_helps (guild_id, week, helper_id, owner_id, target, cut, created_at) VALUES (?, ?, ?, ?, ?, 60000, ?)', guildId, WEEK, id, parts.owner, `t${id}-${index}`, time));
  const sieged = 10 * week.trials + Math.min(20, week.help);
  if (fame > sieged) run('INSERT INTO guild_land_fame (week, guild_id, character_id, points) VALUES (?, ?, ?, ?)', WEEK, guildId, id, fame - sieged);
  const given = (key, gifts, times) => {
    const [gold, resource] = [Math.round(gifts.gold / times), (good) => Math.round(gifts[good] / times)];
    for (const [building, good, coins] of [['economy', 'wood', gold], ['training', 'stone', 0], ['mechanics', 'iron-ore', 0]]) run('INSERT INTO guild_seat_donations (guild_id, character_id, week, building_id, gold, resource) VALUES (?, ?, ?, ?, ?, ?)', guildId, id, key, building, coins, resource(good));
  };
  if (week.gifts.gold > 0) given(WEEK, week.gifts, 1);
  run('INSERT INTO guild_member_weeks (guild_id, character_id, week, chest_put, chest_took) VALUES (?, ?, ?, ?, ?)', guildId, id, WEEK, week.put, week.took);
  const weeks = BEFORE.filter((key) => Date.parse(key) + 7 * DAY > joined);
  if (before.fame === 0) return;
  weeks.forEach((key, index) => {
    const part = (total) => (index === 0 ? total - Math.floor(total / weeks.length) * (weeks.length - 1) : Math.floor(total / weeks.length));
    run('INSERT INTO guild_member_fame (guild_id, character_id, week, trials) VALUES (?, ?, ?, ?)', guildId, id, key, part(before.fame));
    run(
      'INSERT INTO guild_member_weeks (guild_id, character_id, week, den, damage, trials, conquest, gate, siege, help, chest_put, chest_took) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      guildId, id, key, part(before.den), part(before.damage), part(before.trials), part(before.conquest), part(before.gate), part(before.siege), part(before.help), part(before.put), part(before.took),
    );
    if (before.gifts.gold > 0) given(key, before.gifts, weeks.length);
  });
}

// The parts of the guild its members did all that in: the week's bosses and the road beyond the
// Brama as the server makes them, and its Oblężenie from Tuesday, on its seventeenth turn.
const TURNS = 17;
async function partsOf(player, guildId, owner) {
  // The teams were here the week before, so the road is a whole week's.
  run("INSERT OR IGNORE INTO guild_maps (guild_id, week, starts, land_id, bands, map, created_at, road, road_at) VALUES (-1, ?, 0, 'light-forest', '[]', '{}', 1, '{}', 1)", BEFORE[4]);
  await player.ask('GET', '/api/guild/expedition');
  // Looked at first on Monday.
  run('UPDATE guild_expeditions SET gate_at = ?1, den_at = ?1 WHERE guild_id = ?2 AND week = ?3', day(0, 0, 5), guildId, WEEK);
  await player.ask('GET', '/api/guild/map');
  const ids = (command, ...binds) => db.prepare(command).all(...binds).map(({ id }) => id);
  const map = one('SELECT id FROM guild_maps WHERE guild_id = ? AND week = ?', guildId, WEEK).id;
  const trips = [0, 1, 2, 3].map((index) => run("INSERT INTO guild_fives (map_id, guild_id, team_id, place, band, day, state, created_at, leaves_by, left_at, back_at, won, deed) VALUES (?, ?, ?, ?, 0, ?, 'home', 1, 1, ?, ?, 1, 'guild')", map, guildId, 9000 + guildId, 1000 + index, keyOf(day(index)), day(index, 15), day(index, 19)).lastInsertRowid);
  run("INSERT OR IGNORE INTO guild_siege_weeks (week, seed, guilds, drawn_at) VALUES (?, 's', '[]', ?)", WEEK, day(0, 0));
  const siege = run("INSERT INTO guild_sieges (week, phase, attacker_id, attacker_name, attacker_tag, defender_id, defender_name, defender_tag, seed, starts_at, turns, turn, ring, sections, created_at) VALUES (?, 0, ?, 'A', 'A', ?, 'B', 'B', 's', ?, 18, ?, 2, '{}', 1)", WEEK, guildId, -guildId, day(1, 0), TURNS - 1).lastInsertRowid;
  for (let turn = 1; turn < TURNS; turn += 1) run("INSERT INTO guild_siege_turns (siege_id, turn, ring, results, resolved_at) VALUES (?, ?, ?, '{}', 1)", siege, turn, turn <= 8 ? 1 : 2);
  await player.ask('GET', '/api/guild/conquest');
  return { owner, trips, siege, bosses: ids('SELECT s.id FROM guild_expedition_guardians s JOIN guild_expeditions e ON e.id = s.expedition_id WHERE e.guild_id = ? AND e.week = ? AND s.stage > 10 ORDER BY s.stage', guildId, WEEK), lands: ids('SELECT id FROM conquest_territories ORDER BY id LIMIT 9') };
}

// The guild of the pictures, its leader signed in.
async function guildOfPictures() {
  const guild = { name: 'Strażnicy Grodu', tag: 'SG' };
  freed([...PEOPLE.map(({ name }) => name), 'Miłogost', 'Dobiegniew', 'Sławosz'], [guild.tag]);
  const [leader, ...others] = PEOPLE;
  const player = await founder(leader, guild);
  const own = idOf(leader.name);
  const guildId = one('SELECT id FROM guilds WHERE tag = ?', guild.tag).id;
  const ranks = Object.fromEntries(RANKS.map(({ name, seal, rights }) => [name, run('INSERT INTO guild_ranks (guild_id, name, name_key, seal, rights, created_at) VALUES (?, ?, ?, ?, ?, 1)', guildId, name, name.toLowerCase(), seal, JSON.stringify(rights)).lastInsertRowid]));
  for (const member of others) {
    const id = character(member, own);
    run('INSERT INTO guild_members (character_id, guild_id, role, joined_at, probation_until, rank_id) VALUES (?, ?, ?, ?, ?, ?)', id, guildId, member.rank === 'deputy' ? 'deputy' : 'member', member.joined, member.rank === 'novice' ? member.joined + 3 * DAY : null, ranks[member.rank] ?? null);
  }
  run('UPDATE guild_members SET joined_at = ? WHERE character_id = ?', leader.joined, own);
  run('UPDATE guilds SET created_at = ? WHERE id = ?', leader.joined, guildId);
  run('DELETE FROM guild_member_fame WHERE guild_id = ?', guildId);
  run("UPDATE server_settings SET value = ? WHERE key = 'guild_card_since'", JSON.stringify({ den: '2027-01-04', trials: '2026-11-02', conquest: '2026-12-02', gate: '2027-01-04', siege: '2027-01-04', gifts: '2026-11-13', help: '2026-11-16', chest: '2027-01-04' }));
  const parts = await partsOf(player, guildId, own);
  for (const member of PEOPLE) deeds(guildId, idOf(member.name), member, member.name === 'Radogost' ? SHOWN : shareOf(member), parts);
  // The last things of the one whose card the pictures show.
  const id = idOf('Radogost');
  const moved = (kind, data, time) => run('INSERT INTO guild_chest_log (guild_id, kind, name, data, created_at) VALUES (?, ?, ?, ?, ?)', guildId, kind, 'Radogost', JSON.stringify(data), time);
  const item = (base, rarity, upgrade) => ({ base, rarity, upgrade, affixes: [], itemLevel: 100 });
  moved('take', item('mieszko-helmet', 'unique', 5), day(0, 8, 16));
  moved('put', { goods: { kind: 'mineral', key: 'quartz', count: 40 } }, day(1, 9, 47));
  moved('put', item('lech-shield', 'epic', 4), day(2, 20, 31));
  moved('take', item('perun-axe', 'legendary', 6), day(3, 17, 52));
  run('INSERT INTO guild_rank_log (guild_id, character_id, name, created_at) VALUES (?, ?, ?, ?)', guildId, id, 'Taktyk', day(0, 19, 3));
  for (const [table, column] of [['guild_expedition_hits', 'created_at'], ['conquest_attacks', 'at'], ['guild_helps', 'created_at']]) run(`UPDATE ${table} SET ${column} = ${column} - ${2 * DAY} WHERE ${table === 'guild_helps' ? 'helper_id' : 'character_id'} = ? AND ${column} >= ?`, id, day(2));
  const last = (table, column, count, time, who = 'character_id') => run(`UPDATE ${table} SET ${column} = ? WHERE rowid IN (SELECT rowid FROM ${table} WHERE ${who} = ? ORDER BY ${column} DESC LIMIT ?)`, time, id, count);
  last('guild_expedition_hits', 'created_at', 3, day(3, 17, 20));
  last('conquest_attacks', 'at', 1, day(3, 12, 5));
  run("UPDATE conquest_attacks SET territory_id = (SELECT id FROM conquest_territories WHERE kind = 'mine' ORDER BY copy DESC LIMIT 1) WHERE character_id = ? AND at = ?", id, day(3, 12, 5));
  run("UPDATE guild_trials SET kind = 'arena', count = 12, done_at = ? WHERE character_id = ? AND week = ? AND trial = 0", day(2, 21, 14), id, WEEK);
  run('UPDATE guild_trials SET done_at = ? WHERE character_id = ? AND week = ? AND trial > 0', day(0, 10), id, WEEK);
  run('UPDATE guild_fives SET left_at = left_at - ? WHERE guild_id = ?', 3 * DAY, guildId);
  // Two who apply, a friend outside and one invited.
  for (const [index, applicant] of [person('Miłogost', null, ['mage', 'male', 'light', 'pyromancer'], 96, 0, 0), person('Dobiegniew', null, ['archer', 'male', 'pale', 'marksman'], 71, 0, 5 * HOUR)].entries()) run('INSERT INTO guild_applications (guild_id, character_id, created_at) VALUES (?, ?, ?)', guildId, character(applicant, own), NOW - (index + 2) * HOUR);
  const friend = character(person('Sławosz', null, ['warrior', 'male', 'tan', 'gladiator'], 102, 0, 0), own);
  run('INSERT INTO friends (character_id, friend_id, created_at, accepted_at) VALUES (?, ?, 1, 1)', own, friend);
  return player.cookie();
}

// Thirty people, one of whom did as much as anybody could and more, seen by a plain member; the
// guild was the best one of last week, and its heroes wear their badges.
async function guildOfMany() {
  const guild = { name: 'Wilcza Wataha', tag: 'WW' };
  freed([...MANY, 'Wojmiła'], [guild.tag]);
  const player = await founder(person('Wojmiła', 'member', LOOKS[1], 147, 0, 0, 0), guild);
  const own = idOf('Wojmiła');
  const guildId = one('SELECT id FROM guilds WHERE tag = ?', guild.tag).id;
  for (const [index, name] of MANY.slice(0, 29).entries()) {
    const id = character(person(name, null, LOOKS[index % LOOKS.length], 40 + 7 * index, 0, (index % 5) * 40 * HOUR), own);
    run('INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, ?, ?)', id, guildId, index === 0 ? 'leader' : 'member', at(2026, 11, 1) + index * DAY);
  }
  run("UPDATE guild_members SET role = 'member', joined_at = ? WHERE character_id = ?", at(2026, 12, 1), own);
  const most = idOf(MANY[0]);
  run('INSERT INTO guild_member_weeks (guild_id, character_id, week, den, damage, trials, conquest, gate, siege, help, chest_put, chest_took) VALUES (?, ?, ?, 1240, 123456789012, 1420, 2130, 365, 1250, 9876, 1234, 987)', guildId, most, BEFORE[4]);
  run('INSERT INTO guild_member_fame (guild_id, character_id, week, trials) VALUES (?, ?, ?, 48250)', guildId, most, BEFORE[4]);
  for (const [building, gold, resource] of [['economy', 9876543210, 1234567], ['training', 0, 987654], ['mechanics', 0, 456789]]) run('INSERT INTO guild_seat_donations (guild_id, character_id, week, building_id, gold, resource) VALUES (?, ?, ?, ?, ?, ?)', guildId, most, BEFORE[4], building, gold, resource);
  for (const [index, kind] of ['pillar', 'slayer', 'benefactor'].entries()) run('INSERT INTO guild_heroes (week, guild_id, kind, character_id, value, created_at) VALUES (?, ?, ?, ?, 100, 1)', BEFORE[4], guildId, kind, index < 2 ? most : idOf(MANY[7]));
  run('INSERT OR REPLACE INTO guild_fame (guild_id, week, points) VALUES (?, ?, 9999999)', guildId, BEFORE[4]);
  run("UPDATE characters SET cosmetics = json_object('owned', json_array('frame-dragon'), 'frame', 'frame-dragon', 'nameFromFrame', json('true')) WHERE id = ?", most);
  return player.cookie();
}

// --- The pictures -------------------------------------------------------------------

const phone = (width, height, scale = 2) => ({ width, height, scale, mobile: true });
const SIZES = { tel: phone(384, 832, 2.8125), 1366: { width: 1366, height: 768, scale: 1 }, 1920: { width: 1920, height: 1080, scale: 1 }, 320: phone(320, 640), 360: phone(360, 740), 430: phone(430, 932) };
const KEPT = ['tel', '1366', '1920'];

const MEMBERS = '#/gildia/members';
const answered = (page) => page.locator('.people-fame b:not(:text("…"))').waitFor();
const card = (name) => async (page) => {
  await page.locator('.people-tile', { hasText: name.slice(0, 8) }).first().click();
  await answered(page);
};
const steps = (...all) => async (page) => {
  for (const step of all) await step(page);
};
const fromTheStart = (page) => page.locator('.people-fame .segmented-option').nth(1).click();
const square = (id) => (page) => page.locator(`[data-tile="${id}"]`).click();
const way = (words) => (page) => page.locator('.people-ways .way-row', { hasText: words }).click();
const order = (index) => (page) => page.locator('.people-head .segmented-option').nth(index).click();
// `whole`: also the page as long as it is, on the phone. `sizes`: kept only at these. `of`: the
// guild of many. `lang`: in English.
const PICTURES = [
  { name: '1-czlonkowie', at: MEMBERS, whole: true },
  { name: '2-karta-ten-tydzien', at: MEMBERS, act: card('Radogost') },
  { name: '3-karta-od-poczatku-skrzynia', at: MEMBERS, act: steps(card('Radogost'), fromTheStart, square('chest')) },
  { name: '4-zgloszenia', at: MEMBERS, act: way('Zgłoszenia') },
  { name: '5-zapros', at: MEMBERS, act: way('Zaproś') },
  { name: '6-nowicjusz', at: MEMBERS, act: card('Unisława'), sizes: ['tel'] },
  { name: '7-nic-jeszcze', at: MEMBERS, act: card('Mścisław'), sizes: ['tel'] },
  { name: '8-trzydziesci', at: MEMBERS, of: 'many', whole: true },
  { name: '9-ogromne-liczby', at: MEMBERS, of: 'many', act: steps(card(MANY[0]), fromTheStart) },
  { name: '10-ogromne-wplaty', at: MEMBERS, of: 'many', act: steps(card(MANY[0]), fromTheStart, square('gifts')), sizes: ['tel'] },
  { name: '11-po-angielsku', at: MEMBERS, lang: 'en', whole: true, sizes: ['tel'] },
  { name: '12-karta-po-angielsku', at: MEMBERS, lang: 'en', act: steps(card('Radogost'), fromTheStart, square('den')), sizes: ['tel'] },
  // Only looked at: the longest name and the other squares and orders.
  { name: 'x-najdluzsze-imie', at: MEMBERS, act: steps(card('Wszechświętosławomir'), fromTheStart), sizes: [] },
  { name: 'x-wplaty', at: MEMBERS, act: steps(card('Radogost'), fromTheStart, square('gifts')), sizes: [] },
  { name: 'x-leze', at: MEMBERS, act: steps(card('Radogost'), square('den')), sizes: [] },
  { name: 'x-wczesniejsze', at: MEMBERS, act: steps(card('Radogost'), (page) => page.locator('.people-earlier').click()), sizes: [] },
  { name: 'x-wedlug-obecnosci', at: MEMBERS, act: order(1), sizes: [] },
  { name: 'x-wedlug-slawy', at: MEMBERS, act: order(2), sizes: [] },
];

// What is out of place on the screen, or in the window over it.
function audit() {
  const found = [];
  const root = document.documentElement;
  if (root.scrollWidth > root.clientWidth) found.push(`strona szersza od ekranu o ${root.scrollWidth - root.clientWidth} px`);
  const sheet = document.querySelector('dialog[open]');
  if (sheet && sheet.scrollWidth > sheet.clientWidth + 1) found.push(`okienko przewija się na boki o ${sheet.scrollWidth - sheet.clientWidth} px`);
  const within = sheet ?? document.querySelector('.people-page');
  const right = (sheet ?? root).getBoundingClientRect().right;
  for (const el of within.querySelectorAll('*')) {
    const text = [...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join('').trim();
    if (!text || !el.checkVisibility()) continue;
    if (getComputedStyle(el).display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) found.push(`„${text.slice(0, 40)}” wychodzi z ramki (${el.scrollWidth} px w ${el.clientWidth} px)`);
    if (el.getBoundingClientRect().right > right + 1) found.push(`„${text.slice(0, 40)}” wychodzi za krawędź`);
  }
  return found;
}

async function picture(browser, cookies, { name, at: address, act = null, whole = false, sizes = KEPT, of = 'pictures', lang = 'pl' }, id) {
  const { width, height, scale, mobile = false } = SIZES[id];
  const [key, value] = cookies[of].split(/=(.*)/s);
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: mobile, hasTouch: mobile, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', serviceWorkers: 'block' });
  await context.addCookies([{ name: key, value, domain: new URL(BASE).hostname, path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  await context.addInitScript((language) => {
    localStorage.setItem('insight.motion', 'off');
    localStorage.setItem('insight.language', language);
    sessionStorage.setItem('insight.language-picked', '1');
  }, lang);
  const page = await context.newPage();
  // Every request at the hour of the pictures.
  await page.route('**/api/**', (route) => route.continue({ headers: { ...route.request().headers(), 'x-test-now': String(NOW) } }));
  // The sky of New Year's Eve opens by itself at a tap.
  await page.route('**/api/newyear', (route) => route.fulfill({ json: { newyear: null, sky: null } }));
  const wrong = [];
  page.on('pageerror', (error) => wrong.push(error.message));
  await page.goto(`${BASE}/${address}`);
  await page.waitForSelector('.people-grid', { timeout: 60000 });
  // Not in the pictures: hints, snow, and the events' tabs on the edges.
  const hide = (what) =>
    page.evaluate((selectors) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`${selectors} { display: none !important; }`);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }, what);
  await hide('#toast, .chat-account-hint, .snowfall, .test-tools, .edge-tabs');
  await page.waitForLoadState('networkidle').catch(() => {});
  // The windows that open by themselves closed, until none comes for a while.
  const closeOne = () =>
    page.evaluate(() => {
      const open = document.querySelector('dialog[open]');
      open?.close();
      return Boolean(open);
    });
  for (let quiet = 0; quiet < 4; quiet += 1) {
    if (await closeOne()) quiet = -1;
    await page.waitForTimeout(350);
  }
  if (act) await act(page);
  await page.waitForTimeout(700);
  wrong.push(...(await page.evaluate(audit)));
  if (sizes.includes(id) || wrong.length > 0) await page.screenshot({ path: path.join(OUT, `${name}-${id}.png`) });
  if (whole && id === 'tel') {
    await hide('.chat-bubble');
    await page.setViewportSize({ width, height: await page.evaluate(() => document.documentElement.scrollHeight) });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT, `${name}-${id}-cala.png`) });
  }
  console.log(`${name}-${id}: ${wrong.length === 0 ? 'w porządku' : wrong.join('; ')}`);
  await context.close();
  return wrong.length;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const cookies = { pictures: await guildOfPictures(), many: await guildOfMany() };
  const browser = await chromium.launch();
  let wrong = 0;
  for (const one_ of PICTURES.filter(({ name }) => !ONLY || ONLY.some((part) => name.includes(part)))) for (const id of Object.keys(SIZES)) wrong += await picture(browser, cookies, one_, id);
  await browser.close();
  process.exitCode = wrong > 0 ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
