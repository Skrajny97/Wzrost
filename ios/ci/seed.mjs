// The account the film of the iPhone app is made with (ios/ci/host.mjs): a
// character in the middle of the game, dressed as a player of its level
// usually is (tools/difficulty-sim.mjs), with a camp that has stood for
// some time, and a few others who talk on the chat. Everybody here is made
// up, and the database lives only as long as the job.

import * as engine from '../../src/engine/index.js';
import { contentWith, playerOf } from '../../tools/difficulty-sim.mjs';

const HERO = { name: 'Dobrawa', classId: 'archer', look: 'female', level: 62 };
const OTHERS = [
  { name: 'Ziemowit', classId: 'warrior', look: 'male', level: 71 },
  { name: 'Jaromira', classId: 'mage', look: 'female', level: 58 },
  { name: 'Bogdar', classId: 'cleric', look: 'male', level: 64 },
  { name: 'Kalina', classId: 'shadow', look: 'female', level: 49 },
];
const TALK = [
  [1, 'Cześć wszystkim! Ktoś idzie dziś na Wieżę Przymierzy?'],
  [2, 'Ja mogę, tylko skończę wyprawę.'],
  [3, 'Udało mi się ulepszyć kostur na +7, w końcu.'],
  [4, 'Gratulacje! Ja wciąż zbieram rudę.'],
  [1, 'To o 20:00 pod Wieżą.'],
  [2, 'Będę!'],
];
const CAMP = { campfire: 6, sawmill: 7, quarry: 6, mine: 6, 'loot-shed': 5, anvil: 7, 'craft-table': 5, quarters: 2, 'scrap-bench': 4, 'midas-lake': 5, 'training-yard': 4, armory: 3, watchtower: 3 };

const quoted = (value) => (value === null ? 'NULL' : typeof value === 'number' ? String(value) : `'${(typeof value === 'string' ? value : JSON.stringify(value)).replaceAll("'", "''")}'`);

// An account whose new character stands before the introduction.
export async function newcomer({ base, sql, login, password }) {
  let cookie = '';
  const post = async (path, body) => {
    const response = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(body) });
    cookie = response.headers.getSetCookie?.().map((one) => one.split(';')[0]).join('; ') || cookie;
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
  };
  await post('/api/auth/register', { login, email: `${login}@insight.test`, password, adult: true });
  await sql(`UPDATE users SET email_confirmed_at = 1 WHERE login = ${quoted(login)}`);
  await post('/api/auth/login', { identifier: login, password });
  await post('/api/character', { name: `Wierzba${Date.now().toString(36).replace(/\d/g, (digit) => 'abcdefghij'[digit]).slice(-6)}`, classId: 'archer', appearance: 'female' });
  return { login, password };
}

export async function seed({ base, sql, login, password }) {
  let cookie = '';
  const api = async (method, path, body) => {
    const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body && JSON.stringify(body) });
    cookie = response.headers.getSetCookie?.().map((one) => one.split(';')[0]).join('; ') || cookie;
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response.json();
  };
  // Its people of an earlier time on this database keep out of the way.
  const names = [HERO, ...OTHERS].map((one) => quoted(one.name)).join(', ');
  await sql(`UPDATE characters SET name = name || id, name_key = name_key || id WHERE name IN (${names})`);
  await api('POST', '/api/auth/register', { login, email: `${login}@insight.test`, password, adult: true });
  await sql(`UPDATE users SET email_confirmed_at = 1 WHERE login = ${quoted(login)}`);
  await api('POST', '/api/character', { name: HERO.name, classId: HERO.classId, appearance: HERO.look });

  const content = contentWith();
  const player = ({ classId, level }) => playerOf('realistic', classId, level, content);
  const looks = ({ character }) => ({ level: character.level, class_level: character.classLevel, points: character.points, skills: character.skills, evolution: character.evolution ?? null });
  const set = (values) => Object.entries(values).map(([key, value]) => `${key} = ${quoted(value)}`).join(', ');
  const hero = player(HERO);
  const own = `(SELECT id FROM characters WHERE name = ${quoted(HERO.name)})`;
  const rng = engine.createRng('film');
  const bag = Array.from({ length: 14 }, () => engine.randomItem(HERO.level - 2 + Math.floor(rng.next() * 4), rng, content, { classId: HERO.classId, maxClassLevel: hero.character.classLevel, rarityBonus: 3 }));
  const now = Date.now();
  await sql(
    `DELETE FROM items WHERE character_id = ${own}`,
    `UPDATE characters SET ${set({ ...looks(hero), hp: 1000000, hp_at: now, tutorial: null, gold: 48250, system_points: 120, time_points: 260, resources: { wood: 8420, stone: 6310, 'iron-ore': 3980 }, minerals: { ruby: 6, sapphire: 4, emerald: 5 } })} WHERE id = ${own}`,
    ...hero.equipped.map((item) => `INSERT INTO items (character_id, slot, data, created_at) VALUES (${own}, ${quoted(item.slot)}, ${quoted(item)}, 1)`),
    ...bag.map((item) => `INSERT INTO items (character_id, slot, data, created_at) VALUES (${own}, NULL, ${quoted(item)}, 1)`),
    ...Object.entries(CAMP).map(([id, level]) => `INSERT OR REPLACE INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (${own}, ${quoted(id)}, ${level}, 0, 1)`),
    ...OTHERS.flatMap((one, index) => {
      const key = `${login}-${index}`;
      const { level, class_level, points, skills, evolution } = looks(player(one));
      return [
        `INSERT INTO users (login, password_hash, created_at, seen_at) VALUES (${quoted(key)}, 'x', 1, ${now})`,
        `INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, level, class_level, points, skills, evolution, position, hp, hp_at, seen_at, created_at)
          VALUES ((SELECT id FROM users WHERE login = ${quoted(key)}), 'player', ${quoted(one.name)}, ${quoted(one.name.toLowerCase())}, ${quoted(one.classId)}, ${quoted(one.look)}, ${level}, ${class_level}, ${quoted(points)}, ${quoted(skills)}, ${quoted(evolution)}, ${quoted(content.classes.find((cls) => cls.id === one.classId).position)}, 1000, ${now}, ${now}, 1)`,
      ];
    }),
    ...TALK.map(
      ([who, text], index) =>
        `INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) SELECT 'global', user_id, id, name, level, class_id, ${quoted(text)}, ${now - (TALK.length - index) * 95000} FROM characters WHERE name = ${quoted(OTHERS[who - 1].name)}`,
    ),
  );
  // An exploration that has just ended, its report still to take.
  await api('POST', '/api/hunts', { areaId: 'beaver-dams', minutes: 60 });
  await sql(`UPDATE activities SET started_at = started_at - 3605000, ends_at = ends_at - 3605000 WHERE character_id = ${own}`);
  // What the game would ask at the first look, answered, so the film begins
  // with the game: the day's reward and the calendar's window taken, the
  // week's notice read, the chat's rules accepted.
  for (const path of ['/api/streak', '/api/winter', '/api/wigilia', '/api/character/week/seen', '/api/chat/rules', '/api/account/name/hint']) await api('POST', path, {}).catch(() => {});
  return { login, password };
}
