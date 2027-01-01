// The Kronika Gildii (1195 A, accepted by the author on the review page on
// 19.11.2026; data/guilds.json `chronicle`; DECISIONS.md, "Kronika Gildii w
// czacie" and "Kronika w Sali Narad"): the System's short lines about the
// guild's big moments, with nobody tapping anything: the Bestia's and a
// strażnik's fall with the name of the character who struck the last blow, a
// new threshold of the Próby, a new level of a building of the Siedziba, a
// league evening's result, a new member and the start of the guild's rally, a
// new level of a technology of the Laboratorium where the Gildia is a board
// (guild-lab.js); and as a week starts, the Bohaterowie tygodnia (1198 A,
// guild-heroes.js), the lands under the guild's banner (1200 A, guild-lands.js)
// and the Kącina's patron of the week (1201 A, guild-shrine.js); a member who
// bought the title of the Strażnik Sztandaru in the Kram (1202 A,
// guild-stall.js); and, where CONQUEST is on, Podbój's territories taken, taken
// back, lost and gone back to the System (conquest.js); and where GUILD_MAP is
// on, a road opened and a door of the Serce fallen on the Mapa za Bramą
// (guild-map.js); and where GUILD_BET is on, the catch of the bet with the Czart on
// Friday and how it ended on Monday (guild-bet.js); and how each siege closed as the
// Opiekun Grodu came ended (closeSieges in guild-siege.js).
//
// The lines are kept among the messages of the guild's channel, marked as the
// System's (`system`), but the chat leaves them out (chat.js, ofChannel): a
// player, 28.12.2026, „sprawia że bardzo ciężko rozmawia się z kimś na
// chacie”. They are read in the Sala Narad's „Kronika” (readChronicle;
// src/client/guild-chronicle.js), where they light nothing.
//
// chronicle() gives the statement that writes one, for the batch of the
// action that makes the event, so the line lands only with it: `once`
// names the event (e.g. "beast:12"), and a second line of the same event
// in the same channel does nothing (the unique index of migration 0162);
// `when` ({ sql, binds }) holds it to a condition read in the batch, as
// "this hit felled the beast". A line keeps its key and params, so each
// reader reads it in its own language (lineView), and its Polish in
// the text column. It belongs to `characterId` (the one it is about, or
// who made it happen), else to the guild's leader, as a chat message needs
// a writer; it goes with that character. A System line tags nobody, so it
// never brings a phone notification (mentions.js reads only the tags of
// players' messages).

import { betCatchText, betContract, conquestTerritoryName, countedForm, godBonusText, heroName, laboratoryTechnology, shrineGod } from '../engine/index.js';
import { requireChatter } from './chat.js';
import { content } from './content.js';
import { guildAsked, guildFrom } from './guilds.js';
import { ApiError, json } from './http.js';
import { language, numberText, runInLanguage } from './i18n.js';
import { OF_SESSION } from './sessions.js';

const words = () => content().guilds.chronicle.texts;
// 3:07 UTC, when few play.
const TRIM_AT = 187;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

// "20:00": an hour of Polish time, as the request's language writes it.
const hourOptions = { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
const hourFormats = { pl: new Intl.DateTimeFormat('pl-PL', hourOptions), en: new Intl.DateTimeFormat('en-GB', hourOptions) };
export const hourText = (ms) => (hourFormats[language()] ?? hourFormats.pl).format(new Date(ms));

// A line in the language of the request: its words with the params filled
// in, a creature's id as its name, a Siedziba building's and a Laboratorium
// technology's as its name, a moment (`until`) as its hour, a number as the
// language writes it. Null for a key the data no longer has.
export function chronicleText(key, params = {}) {
  const template = words()[key];
  if (typeof template !== 'string') return null;
  const game = content();
  const vars = {};
  for (const [name, value] of Object.entries(params)) vars[name] = typeof value === 'number' ? numberText(value) : value;
  if (params.monster) vars.monster = game.monstersById[params.monster]?.name ?? params.monster;
  if (params.building) vars.building = game.guilds.seat.buildings.find((building) => building.id === params.building)?.name ?? params.building;
  if (params.technology) vars.technology = laboratoryTechnology(params.technology, game)?.name ?? params.technology;
  if (params.until) vars.until = hourText(params.until);
  // A place of the Mapa za Bramą (guild-map.js) by its name.
  if (params.mapPlace) vars.place = game.guilds.map.kinds.find((kind) => kind.id === params.mapPlace)?.name ?? params.mapPlace;
  // A territory of Podbój (conquest.js) by its name: "Kopalnia II".
  if (params.territory && typeof params.territory === 'object') vars.territory = conquestTerritoryName(params.territory.kind, params.territory.copy, game);
  // Plain numbers: a stage, a level, a threshold and fights won are small.
  for (const name of ['stage', 'level', 'threshold', 'thresholds', 'percent', 'fallen', 'doors']) if (typeof params[name] === 'number') vars[name] = String(params[name]);
  // The Bohaterowie tygodnia (1198 A): each hero's title, a woman's for a
  // woman ("Pogromczyni"), with its name, and the Punkty Czasu of the
  // reward with their noun.
  if (Array.isArray(params.heroes)) {
    vars.heroes = params.heroes.map((hero) => filled(words().hero, { title: heroName(hero.kind, hero.appearance, game), name: hero.name })).join(', ');
  }
  if (typeof params.timePoints === 'number') vars.timePoints = `${numberText(params.timePoints)} ${countedForm(params.timePoints, game.guilds.heroes.texts.timePointForms)}`;
  // The guild's Opiekun (guild-keeper.js): by the name it was given, else by its
  // kind's, and the form it has grown into.
  if (params.beast) vars.name = params.name ?? game.keeper.kinds.find((kind) => kind.id === params.beast)?.name ?? params.beast;
  if (params.rivalBeast) vars.rival = params.rivalName ?? game.keeper.kinds.find((kind) => kind.id === params.rivalBeast)?.name ?? params.rivalBeast;
  if (typeof params.waves === 'number') vars.waves = filled(countedForm(params.waves, game.keeper.texts.waves.split('|')), { count: numberText(params.waves) });
  if (params.gear) vars.gear = game.keeper.gear.list.find((piece) => piece.id === params.gear)?.name ?? params.gear;
  if (params.gift) vars.gift = game.keeper.kinds.find((kind) => kind.id === params.gift)?.gift.name ?? params.gift;
  if (params.form) vars.form = game.keeper.stages.find((stage) => stage.id === params.form)?.name ?? params.form;
  // How a siege closed as the Opiekun came ended (endLines in guild-siege.js), in the words
  // the sieges' own page had for it.
  if (params.siege) {
    const { side, result, rival, rings, fame } = params.siege;
    const { end } = game.guilds.siege.texts;
    vars.siege = `${filled(end[side][result], { rival, rings, total: game.guilds.siege.rings.length })} ${fame > 0 ? filled(end.fame, { fame: numberText(fame) }) : end.nothing}`;
  }
  // The lands of the guild's banners (1200 A), by their names.
  if (Array.isArray(params.lands)) vars.lands = params.lands.map((id) => game.regionsById[id]?.name ?? id).join(', ');
  // The Kącina's patron of the week (1201 A): the god as "pod opieką
  // Peruna" ("under Perun's protection") has it, and what it gives.
  if (typeof params.god === 'string') {
    const god = shrineGod(params.god, game);
    vars.god = god?.genitive ?? params.god;
    vars.bonus = god ? godBonusText(god, game) : '';
  }
  // The bet with the Czart (guild-bet.js): its contract by its name, and the catch.
  if (params.bet) {
    const contract = betContract(params.bet.contract, game);
    vars.name = contract?.name ?? '';
    vars.catch = betCatchText(contract, params.bet, game, numberText) ?? '';
  }
  return filled(template, vars);
}

// The picture by a line (src/client/guild-chronicle.js): of what its `params`
// name, a creature, a technology, a god, a place of the Mapa za Bramą or one of
// Podbój, by its middle on Podbój's map; else the icon its key has (chronicle.icons).
export function chroniclePicture(key, params = {}) {
  const game = content();
  // A building of the Siedziba became the technology of its id (1387.2).
  const technology = laboratoryTechnology(params.technology ?? params.building, game);
  if (params.monster) return { monster: params.monster };
  if (technology) return { technology: technology.art };
  if (params.god) return { god: params.god };
  if (params.mapPlace) return { place: params.mapPlace };
  const territory = params.territory && game.guilds.conquest.kinds.find((kind) => kind.id === params.territory.kind);
  if (territory) {
    const [left, top, right, bottom] = territory.area;
    return { map: game.guilds.conquest.art, at: [Math.round((left + right) / 2), Math.round((top + bottom) / 2)] };
  }
  const icon = game.guilds.chronicle.icons.find(({ keys }) => keys.includes(key))?.icon;
  return icon ? { icon } : null;
}

// A line as the page shows it, in the language of the request. One with no key,
// of before the keys or of a leader away for days (guilds.js), or with a key the
// data no longer has, is its own text.
function lineView(row) {
  let line = {};
  try {
    line = JSON.parse(row.chronicle ?? '{}');
  } catch {
    // Its own text, then.
  }
  const { key, params } = line;
  const picture = key && chroniclePicture(key, params);
  return { id: row.id, at: row.created_at, text: (key && chronicleText(key, params)) ?? row.text, ...(picture && { picture }) };
}

// A guild's newest line, to ask with others at once, and as the page shows it: for the
// Sala Narad's first page (guild-hall.js).
export const newestLineAsked = (db, guildId) => db.prepare('SELECT id, text, chronicle, created_at FROM chat_messages WHERE channel = ? AND system = 1 ORDER BY id DESC LIMIT 1').bind(`guild:${guildId}`);
export const newestLineView = (row) => (row ? lineView(row) : null);

// GET /api/guild/chronicle?before=<next>: the lines of the reader's guild, the
// newest first, `shown` of them at once. `next`: where the older ones begin, or
// null.
export async function readChronicle(context) {
  const asked = new URL(context.request.url).searchParams.get('before') ?? '';
  const before = /^\d{1,15}$/.test(asked) ? Number(asked) : Number.MAX_SAFE_INTEGER;
  const { shown } = content().guilds.chronicle;
  const {
    db,
    read: [membership, lines],
  } = await requireChatter(context, (id) => [
    guildAsked(context.env.DB, id, OF_SESSION.id),
    context.env.DB.prepare(
      `SELECT m.id, m.text, m.chronicle, m.created_at FROM guild_members g JOIN chat_messages m ON m.channel = 'guild:' || g.guild_id
       WHERE g.character_id = ${OF_SESSION.id} AND m.system = 1 AND m.id < ?2 ORDER BY m.id DESC LIMIT ?3`,
    ).bind(id, before, shown + 1),
  ]);
  if (!(await guildFrom(db, membership.results[0]))) throw new ApiError(403, 'no_guild', 'Nie należysz do gildii.');
  const page = lines.results.slice(0, shown);
  return json({ lines: page.map(lineView), next: lines.results.length > shown ? page.at(-1).id : null });
}

// The cron's job, once a day: each guild keeps as many of its last lines as a
// channel of the chat keeps messages (data/chat.json, rules.keep), counted apart
// from what its people write (sendChat in chat.js), so neither takes the other's
// place.
export async function trimChronicles(db, now) {
  if (Math.floor(now / 60000) % 1440 !== TRIM_AT) return 0;
  const { meta } = await db
    .prepare(
      `DELETE FROM chat_messages WHERE id IN (
         SELECT id FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY channel ORDER BY id DESC) AS nth FROM chat_messages WHERE channel >= 'guild:' AND channel < 'guild;' AND system = 1)
         WHERE nth > ?)`,
    )
    .bind(content().chat.rules.keep)
    .run();
  return meta.changes;
}

// The statement that writes the line `key` with `params` in the channel of
// the guild `guildId` at `now` (see above).
export function chronicle(db, guildId, key, params, now, { characterId = null, once = null, when = null } = {}) {
  const text = runInLanguage('pl', () => chronicleText(key, params)) ?? key;
  return db
    .prepare(
      `INSERT OR IGNORE INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at, system, chronicle, chronicle_key)
       SELECT ?, c.user_id, c.id, c.name, c.level, c.class_id, ?, ?, 1, ?, ?
       FROM characters c
       WHERE c.id = COALESCE(?, (SELECT m.character_id FROM guild_members m WHERE m.guild_id = ? AND m.role = 'leader'))
         AND EXISTS (SELECT 1 FROM guilds WHERE id = ?)${when ? ` AND (${when.sql})` : ''}`,
    )
    .bind(`guild:${guildId}`, text, now, JSON.stringify({ key, params }), once, characterId, guildId, guildId, ...(when?.binds ?? []));
}

// The Próby's threshold reached last this week, told once (the bar is the
// guild's, trialsView in guild-trials.js): looked at with the guild's dots
// (guild-todo.js), so the line comes within a minute or so of the trial
// that reached it while a member has the game open. Each Worker keeps the
// thresholds it has told, so a look writes nothing while no new one came.
const toldTrials = new Map();
export async function trialsChronicle(db, guildId, bar, now) {
  if (!bar?.thresholds) return;
  const reached = bar.thresholds.filter((threshold) => threshold.reached);
  if (reached.length === 0) return;
  const top = reached.at(-1);
  const seen = `${guildId}:${bar.week}`;
  if ((toldTrials.get(seen) ?? -1) >= top.index) return;
  await chronicle(db, guildId, 'trials', { threshold: top.index + 1, thresholds: bar.thresholds.length }, now, { once: `trials:${bar.week}:${top.index}` }).run();
  if (toldTrials.size > 5000) toldTrials.clear();
  toldTrials.set(seen, top.index);
}
