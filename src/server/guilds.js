// The players' Gildie (data/guilds.json; DECISIONS.md, "Wieże Systemu i
// Gildia"; the author: "307 A, ale za 1000 złota"): a guild with a name and
// a tag, up to `size` characters, a leader and deputies, and its own chat
// channel (chat.js, "guild"). A character from the founding level founds
// one for its gold; any character with the Społeczność joins one that
// invites it, by its leader or a deputy, or that accepts its application
// (guild-applications.js). One guild for a character. The
// leader names and unnames deputies and hands the lead over; a deputy
// invites and removes members, the leader anyone. Where a guild has ranks of
// its own (GUILD_PEOPLE), what each may do is guild-rights.js's to say, and
// the leader gives them in guild-ranks.js. A leader who leaves
// passes the lead to the first deputy, else to the member there longest,
// and a guild nobody is in goes with its invitations, its channel, its
// Siedziba (guild-seat.js) and its Skrzynia (guild-chest.js), so its last
// member leaves only with the Skrzynia empty. A guild holds up to 30
// characters from the guild wars on (793 A: six teams of five,
// guild-wars.js), and where the Laboratorium is on, one more for each level
// of its Werbunek, up to 40 (memberCaps). A
// character that leaves or is removed gets back the pieces of its open
// offers in the Wymiana (guild-exchange.js) at once. The best guild of last
// week says so on its page (guild-fame.js).

import {
  alphabetOf,
  alphabetsOf,
  isUnlocked,
  joinShare,
  laboratoryLevels,
  laboratoryMemberCap,
  laboratoryTechnologies,
  nameLook,
  questPeriod,
  trialDay,
} from '../engine/index.js';
import { assertion, atomically, raced, sameVersion } from './atomic.js';
import { acceptApplicant, applicantOf, applicationsClosed, applicationsOfGoneGuilds, applicationsView, waitingView } from './guild-applications.js';
import { characterView, loadPlayer, requirePlayer } from './characters.js';
import { content } from './content.js';
import { nameColorOf } from './cosmetics.js';
import { GUILD_DESCRIPTIONS } from './descriptions.js';
import { guildBoardOn, guildPeopleOn } from './features.js';
import { chestReleased, chestsGone, lastLeavesEmpty, lastLeavesEmptyError } from './guild-chest.js';
import { offersReturned, settleOffers } from './guild-exchange.js';
import { championFrom, championOf, championStatement } from './guild-fame.js';
import { closeSieges } from './guild-siege.js';
import { ApiError, json, readJson } from './http.js';
import { language, runInLanguage, t } from './i18n.js';
import { refuseBlocked } from './names.js';
import { guildRenaming, refuseOrdered } from './refused-names.js';
import { joinGuildTrials } from './guild-trials.js';
import { beastJoin } from './guild-beast.js';
import { betOutside, betsOfGoneGuilds } from './guild-bet.js';
import { chronicle } from './guild-chronicle.js';
import { forumsLeft } from './guild-topics.js';
import { badgeView, heroesOf } from './guild-heroes.js';
import { lookOf } from './guild-map.js';
import { crestOf } from './tag-and-crest.js';
import { weekFameJoins } from './guild-members.js';
import { mayIn, RIGHTS_COLUMN, rankIdOf, rankLogged, ranksAsked, ranksLogged, ranksView, requireRight, rightsOfRank, stillMay } from './guild-rights.js';
import { teamsRemoval } from './guild-teams.js';
import { OWN_CHARACTERS } from './roles.js';

const rules = () => content().guilds;
const ROLES = { leader: 'lider', deputy: 'zastępca', member: 'członek' };

// The chat channel of a guild (chat.js).
export const guildChannel = (guildId) => `guild:${guildId}`;

// How many members each guild of `guildIds` may have, by id: the guilds'
// size (30) and, where the Laboratorium is on (GUILD_BOARD), one more for
// each level of the guild's Werbunek, up to 40 (the author, 7.12.2026:
// „budynek w gildii to raczej technologię bym zrobił taką do max 40
// czlonkow”). Its levels follow from the donations, which never go back,
// so a cap read before a statement runs is never above the one then.
export async function memberCaps(db, guildIds) {
  const ids = [...new Set(guildIds)];
  const caps = new Map(ids.map((id) => [id, rules().size]));
  const recruiting = laboratoryTechnologies(content())
    .filter((technology) => technology.bonus === 'members')
    .map((technology) => technology.id);
  if (!guildBoardOn() || ids.length === 0 || recruiting.length === 0) return caps;
  const { results } = await db
    .prepare(`SELECT guild_id, building_id, gold, resource FROM guild_seat WHERE guild_id IN (SELECT value FROM json_each(?)) AND building_id IN (SELECT value FROM json_each(?))`)
    // Lists as one value each: D1 takes a hundred bound values a query.
    .bind(JSON.stringify(ids), JSON.stringify(recruiting))
    .all();
  /** @type {Map<number, Record<string, { gold: number, resource: number }>>} */
  const donated = new Map();
  for (const row of results) donated.set(row.guild_id, { ...donated.get(row.guild_id), [row.building_id]: { gold: row.gold, resource: row.resource } });
  for (const id of ids) caps.set(id, laboratoryMemberCap(laboratoryLevels(donated.get(id), content()), content()));
  return caps;
}

// How many members a guild may have (memberCaps).
const memberCap = async (db, guildId) => (await memberCaps(db, [guildId])).get(guildId);

async function requireGuildPlayer(context) {
  const found = await requirePlayer(context);
  if (!isUnlocked('community', found.player.row.level, content())) {
    throw new ApiError(403, 'locked', `Gildie odblokujesz na poziomie postaci ${content().unlocksById.community.level}.`);
  }
  return found;
}

// The guild a character is in: its id, name, tag, crest (or null), the character's role,
// when it joined (`joinedAt`, ms), till when it is the guild's Nowicjusz
// (`probationUntil`, ms, or null; noviceIn) and what says what it may do
// (`rankId` and `rights`; mayIn, guild-rights.js), or null. A membership whose
// guild is gone goes too.
export const guildOf = async (db, characterId) => guildFrom(db, await guildAsked(db, characterId).first());

// The question of it, to ask with others at once (`who`: SQL of the
// character's id from the value bound as ?1), and what its row says.
export const guildAsked = (db, value, who = '?1') =>
  db
    .prepare(
      `SELECT m.character_id, m.guild_id, m.role, m.joined_at, m.probation_until, m.rank_id, ${RIGHTS_COLUMN}, g.name, g.tag, g.crest
       FROM guild_members m LEFT JOIN guilds g ON g.id = m.guild_id WHERE m.character_id = ${who}`,
    )
    .bind(value);
export async function guildFrom(db, row) {
  if (!row) return null;
  if (row.name === null) {
    await db.prepare('DELETE FROM guild_members WHERE character_id = ? AND guild_id = ?').bind(row.character_id, row.guild_id).run();
    return null;
  }
  return { id: row.guild_id, name: row.name, tag: row.tag, crest: row.crest, role: row.role, joinedAt: row.joined_at, probationUntil: row.probation_until ?? null, rankId: row.rank_id ?? null, rights: JSON.parse(row.rank_rights ?? '{}') };
}

// The ranks of a guild's members (1062; data/guilds.json `ranks`): R4 the
// leader, R3 a deputy, R2 a member and R1 a member still a Nowicjusz, for
// its first days in the guild (`probationDays`) or until the leader or a
// deputy makes it a member. A Nowicjusz takes from the Skrzynia Gildii only
// the items left for it and its own (guild-chest.js).
// (Declared as functions: guild-chest.js, which this module imports, uses
// them too.)
export function noviceIn(membership, now) {
  return membership?.role === 'member' && (membership.probationUntil ?? 0) > now;
}
export function rankOf(membership, now) {
  if (noviceIn(membership, now)) return 'novice';
  return Object.hasOwn(ROLES, membership.role) ? membership.role : 'member';
}

// The end of a Nowicjusz's days, Polish time, as the request's language
// writes it: "19.11, 14:30" (as the end of a silence, chat.js).
const untilOptions = { timeZone: 'Europe/Warsaw', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' };
const untilFormats = { pl: new Intl.DateTimeFormat('pl-PL', untilOptions), en: new Intl.DateTimeFormat('en-GB', untilOptions) };
export function noviceDay(ms) {
  return (untilFormats[language()] ?? untilFormats.pl).format(new Date(ms));
}

// The Gildia for the page: the guild with its members (the leader first,
// then the deputies, each in the order they joined) and the invitations it
// sent, the invitations waiting for this character, and the rules of
// founding one. The leader and the deputies get the friends they may
// invite at a tap, those in no guild and not invited yet (the author: "Do
// Gildii tez powinna być opcja zapraszania z pozycji ekranu Gildii").
// `champion`: whether the guild was the best of last week (380 C).
// `known`: the character's guild (guildOf) and its row, where the request has
// read them.
export async function guildView(db, characterId, now, known = {}) {
  const guild = known.guild === undefined ? await guildOf(db, characterId) : known.guild;
  const inviting = mayIn(guild, 'recruit', now);
  // The applications (guild-applications.js): those waiting for the guild, for
  // those who accept them, or outside a guild the character's own.
  const applying = async () => {
    if (!guild) return applicationsView(db, characterId, now);
    const viewer = inviting && (known.viewer ?? (await db.prepare('SELECT id, user_id, prefs FROM characters WHERE id = ?').bind(characterId).first()));
    return viewer && waitingView(db, viewer, guild, now);
  };
  // Each member's Sława of this week, with the members (guild-members.js).
  const fame = weekFameJoins(guild?.id ?? 0, now, 'c.id');
  const reading = db.batch([
    db
      .prepare(
        `SELECT c.id, c.name, c.class_id, c.level, c.role AS played, c.cosmetics, c.appearance, c.skin, c.evolution, m.role, m.probation_until, m.rank_id, u.seen_at, ${fame.points} AS week_fame
         FROM guild_members m JOIN characters c ON c.id = m.character_id JOIN users u ON u.id = c.user_id
         ${fame.joins}
         WHERE m.guild_id = ? ORDER BY CASE m.role WHEN 'leader' THEN 0 WHEN 'deputy' THEN 1 ELSE 2 END, m.joined_at, m.character_id`,
      )
      .bind(...fame.binds, guild?.id ?? 0),
    db.prepare('SELECT c.id, c.name FROM guild_invites i JOIN characters c ON c.id = i.character_id WHERE i.guild_id = ? ORDER BY i.created_at').bind(guild?.id ?? 0),
    db
      .prepare(
        `SELECT i.guild_id, i.created_at, g.name, g.tag, g.crest, b.name AS invited_by,
                (SELECT COUNT(*) FROM guild_members m WHERE m.guild_id = i.guild_id) AS members
         FROM guild_invites i JOIN guilds g ON g.id = i.guild_id JOIN characters b ON b.id = i.invited_by
         WHERE i.character_id = ? ORDER BY i.created_at DESC`,
      )
      .bind(characterId),
    db
      .prepare(
        `SELECT o.id, o.name, o.class_id, o.level, o.role AS played, o.cosmetics, u.seen_at
         FROM friends f JOIN characters o ON o.id = CASE WHEN f.character_id = ? THEN f.friend_id ELSE f.character_id END JOIN users u ON u.id = o.user_id
         WHERE (f.character_id = ? OR f.friend_id = ?) AND f.accepted_at IS NOT NULL AND ? AND o.${OWN_CHARACTERS}
           AND NOT EXISTS (SELECT 1 FROM guild_members m WHERE m.character_id = o.id)
           AND NOT EXISTS (SELECT 1 FROM guild_invites i WHERE i.character_id = o.id AND i.guild_id = ?)
         ORDER BY o.name`,
      )
      .bind(characterId, characterId, characterId, inviting ? 1 : 0, guild?.id ?? 0),
    championStatement(db, now),
    // Its ranks, the guild's own too (GUILD_PEOPLE, guild-rights.js).
    ranksAsked(db, guild?.id ?? 0),
  ]);
  // Beside them: how many members the guild may have, the badges of the
  // Bohaterowie tygodnia of the week before (1198 A, guild-heroes.js), by
  // member, the line its members see while the leader has its name to
  // change, and for one in no guild whether a bet with the Czart signed in
  // its last one waits for it (guild-bet.js).
  const [applications, [members, sent, invited, friends, best, kept], ownCaps, heroes, renaming, bet] = await Promise.all([
    applying(),
    reading,
    guild && memberCaps(db, [guild.id]),
    guild ? heroesOf(db, guild.id, now) : new Map(),
    guild && guildRenaming(db, guild.id),
    !guild && betOutside(db, characterId),
  ]);
  // A character in a guild has no invitations: any left from before go
  // (the author, 7.11.2026: "Niech zaproszenia do gildii nie wyswietlaja
  // sie osobom które już w jakiejś są").
  const invites = guild ? { results: [] } : invited;
  if (guild && invited.results.length > 0) await db.prepare('DELETE FROM guild_invites WHERE character_id = ?').bind(characterId).run();
  const { onlineSeconds } = content().community.trade;
  const online = (row) => row.played === 'player' && (row.seen_at ?? 0) >= now - onlineSeconds * 1000;
  // Outside a guild, how many members each inviting one may have.
  const caps = ownCaps ?? (await memberCaps(db, invites.results.map((row) => row.guild_id)));
  const { found, size, name, tag, ranks } = rules();
  const ownRanks = Object.fromEntries(kept.results.filter((row) => row.standing === null).map((row) => [row.id, []]));
  const rankView = (membership) => {
    const rank = rankOf(membership, now);
    return { rank, rankShort: ranks.short[rank], rankName: ranks.names[rank], ...(rank === 'novice' && { noviceUntil: membership.probationUntil, noviceUntilText: ranks.until.replace('{date}', noviceDay(membership.probationUntil)) }) };
  };
  return {
    guild: guild && {
      id: guild.id,
      name: guild.name,
      tag: guild.tag,
      ...crestOf(guild),
      size: caps.get(guild.id) ?? size,
      role: guild.role,
      // The character's own rank, and the ranks' rule under the members.
      ...rankView(guild),
      ranksRule: ranks.rule.replace('{days}', String(ranks.probationDays)),
      // Its ranks from the highest, the one of the character, and what it may do.
      ...(guildPeopleOn() && { ranks: ranksView(kept.results), rankId: rankIdOf(guild, now), may: rightsOfRank(rankIdOf(guild, now), guild.rights) }),
      // After how many days away a leader hands the guild to a deputy.
      leaderAwayDays: rules().leaderAway.days,
      champion: championFrom(best.results[0])?.id === guild.id,
      renaming,
      members: members.results.map((row) => ({
        id: row.id,
        name: row.name,
        // Its name in its frame's colour, or null (cosmetics.js).
        nameColor: nameColorOf(row.cosmetics),
        classId: row.class_id,
        level: row.level,
        role: row.role,
        roleName: t(ROLES[row.role] ?? ROLES.member),
        ...rankView({ role: row.role, probationUntil: row.probation_until }),
        // How it looks, for its portrait (GUILD_PEOPLE).
        ...(guildPeopleOn() && lookOf(row)),
        ...(guildPeopleOn() && { rankId: rankIdOf({ role: row.role, probationUntil: row.probation_until, rankId: row.rank_id, rights: ownRanks }, now) }),
        own: row.id === characterId,
        online: online(row),
        // When its player last had the game open, as for a friend in the
        // Znajomi (a player's wish the author found wise, 18.11.2026:
        // „Przydałoby się widzieć kiedy ktoś się zalogował w gildii tak jak u
        // znajomych”): the account's seen_at, null for one never seen.
        lastSeen: row.seen_at ?? null,
        // The Sława it brought the guild this week, as the Ranking
        // członków's "Ten tydzień" counts it (a player, 24.11.2026: „widać
        // kiedy byli online i widać też pkt sławy każdego gracza jaki wkład
        // ma, choć mogło by to być w jednym miejscu widoczne”).
        weekFame: row.week_fame,
        // Its badges of last week's heroes, each with its name and tip.
        heroes: (heroes.get(row.id) ?? []).map((kind) => badgeView(kind, row.appearance)),
      })),
      invited: sent.results.map((row) => ({ id: row.id, name: row.name })),
      ...(applications && { applications }),
      friends: friends.results.map((row) => ({ id: row.id, name: row.name, nameColor: nameColorOf(row.cosmetics), classId: row.class_id, level: row.level, online: online(row) })),
    },
    invites: invites.results.map((row) => ({ guildId: row.guild_id, name: row.name, tag: row.tag, ...crestOf(row), invitedBy: row.invited_by, members: row.members, size: caps.get(row.guild_id) ?? size, at: row.created_at })),
    ...(!guild && { applications }),
    ...(bet && { bet }),
    rules: { foundLevel: found.level, foundGold: found.gold, size, name, tag },
  };
}

export const guildAnswer = async (db, characterId, now, extra = {}) => json({ ...(await guildView(db, characterId, now)), ...extra });

const DAY = 24 * 60 * 60 * 1000;

// A leader away for the days of the rules (no play as that character:
// characters.seen_at, chat.js) hands the guild to the deputy seen last
// within those days, and becomes a deputy (the author, 14.11.2026: "Spraw by
// 4-dniowa nieobecność Lidera Gildii przekazywała dowodzenie jednemu z
// zastępców, a samemu Liderowi nadawała rolę Zastępcy"). Without a deputy
// seen within them nothing changes. The guild's channel gets the System's
// word of it, once in each language of its members' accounts. Of two looks
// at once, one hands over; the other finds the guild changed and lets it be.
export async function awayLeaderHandover(db, guildId, now) {
  const away = rules().leaderAway.days * DAY;
  const { results } = await db
    .prepare(
      `SELECT m.character_id, m.role, m.joined_at, c.name, c.seen_at FROM guild_members m JOIN characters c ON c.id = m.character_id
       WHERE m.guild_id = ? AND m.role IN ('leader', 'deputy')`,
    )
    .bind(guildId)
    .all();
  const leader = results.find((row) => row.role === 'leader');
  if (!leader || !(now - (leader.seen_at ?? now) >= away)) return false;
  const [heir] = results
    .filter((row) => row.role === 'deputy' && now - (row.seen_at ?? 0) < away)
    .sort((a, b) => b.seen_at - a.seen_at || a.joined_at - b.joined_at || a.character_id - b.character_id);
  if (!heir) return false;
  const { results: languages } = await db
    .prepare("SELECT DISTINCT COALESCE(u.language, 'pl') AS language FROM guild_members m JOIN characters c ON c.id = m.character_id JOIN users u ON u.id = c.user_id WHERE m.guild_id = ? ORDER BY language DESC")
    .bind(guildId)
    .all();
  const words = { old: leader.name, heir: heir.name, days: rules().leaderAway.days };
  const said = languages.map(({ language }) => runInLanguage(language, () => t('{old} nie zagląda do gry od {days} dni, więc gildię prowadzi teraz {heir}. {old} zostaje zastępcą.', words)));
  try {
    await db.batch([
      stillAsRead(db, guildId, [
        [leader.character_id, ['leader']],
        [heir.character_id, ['deputy']],
      ]),
      db.prepare("UPDATE guild_members SET role = 'deputy' WHERE guild_id = ? AND character_id = ? AND role = 'leader'").bind(guildId, leader.character_id),
      db.prepare("UPDATE guild_members SET role = 'leader' WHERE guild_id = ? AND character_id = ? AND role = 'deputy'").bind(guildId, heir.character_id),
      ...rankLogged(db, guildId, leader.character_id, 'deputy', now),
      ...rankLogged(db, guildId, heir.character_id, 'leader', now),
      ...said.map((text) =>
        db
          .prepare(
            `INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at, system)
             SELECT ?, user_id, id, name, level, class_id, ?, ?, 1 FROM characters WHERE id = ?`,
          )
          .bind(`guild:${guildId}`, text, now, heir.character_id),
      ),
    ]);
  } catch (error) {
    if (raced(error)) return false;
    throw error;
  }
  return true;
}

// A guild whose only member has not played that character for the days of
// the rules (characters.seen_at, as for the leader's handover) goes by
// itself (the author, #403, 17.12.2026: „Niech gildie, w których jest 1
// członek, nieaktywny dłużej niż tydzień będą rozwiązywane
// automatycznie.”), looked for at the top of every hour by the cron
// (index.js). It goes as when that member leaves (guildRemoval), only its
// Skrzynia Gildii need not be empty: its items wait in the Skrzynia Konta of
// the member's account, as that member would take them out of the guild's
// chest (those another put in marked as from a trade, data.traded), over
// the chest's places if need be (the chest refuses only putting in while
// full), so no item is lost. Each guild in a batch of its own with the
// member still the only one and still away at its head: one who comes back
// or joins meanwhile keeps it. Returns the guilds dissolved.
export async function dissolveAbandonedGuilds(db, now) {
  if (new Date(now).getUTCMinutes() !== 0) return 0;
  const before = now - rules().soloAway.days * DAY;
  const { results } = await db
    .prepare(
      `SELECT m.guild_id, m.character_id, c.user_id FROM guild_members m JOIN characters c ON c.id = m.character_id
       WHERE c.seen_at < ? AND (SELECT COUNT(*) FROM guild_members o WHERE o.guild_id = m.guild_id) = 1`,
    )
    .bind(before)
    .all();
  let dissolved = 0;
  for (const row of results) {
    try {
      await db.batch([
        assertion(
          db,
          '(SELECT COUNT(*) FROM guild_members WHERE guild_id = ?) = 1 AND EXISTS (SELECT 1 FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ? AND m.character_id = ? AND c.seen_at < ?)',
          [row.guild_id, row.guild_id, row.character_id, before],
        ),
        // item_id 0: no item of the bag went in (chest.js matches the bag's
        // ids only while putting one in).
        db
          .prepare(
            `INSERT INTO chest_items (user_id, character_id, item_id, data, created_at, put_at)
             SELECT ?, ?, 0, CASE WHEN put_by = ? THEN data ELSE json_set(data, '$.traded', 1) END, created_at, ? FROM guild_chest WHERE guild_id = ? AND json_extract(data, '$.goods') IS NULL ORDER BY id`,
          )
          .bind(row.user_id, row.character_id, row.character_id, now, row.guild_id),
        // The goods among them (guild-chest.js) to the chest's goods, those
        // another put in as got from others.
        db
          .prepare(
            `INSERT INTO chest_goods (user_id, character_id, kind, good, count, traded)
             SELECT ?, ?, json_extract(data, '$.goods.kind'), json_extract(data, '$.goods.key'), SUM(json_extract(data, '$.goods.count')),
               SUM(CASE WHEN put_by = ? THEN COALESCE(json_extract(data, '$.goods.traded'), 0) ELSE json_extract(data, '$.goods.count') END)
             FROM guild_chest WHERE guild_id = ? AND json_extract(data, '$.goods') IS NOT NULL GROUP BY 3, 4
             ON CONFLICT (user_id, character_id, kind, good) DO UPDATE SET count = count + excluded.count, traded = traded + excluded.traded`,
          )
          .bind(row.user_id, row.character_id, row.character_id, row.guild_id),
        ...guildRemoval(db, '?', [row.character_id], now),
      ]);
      dissolved += 1;
    } catch (error) {
      if (raced(error)) continue;
      throw error;
    }
  }
  return dissolved;
}

// GET /api/guild: the character's offers in the Wymiana whose time is up
// give their pieces back first (guild-exchange.js), and the character comes
// with the answer when they did. The first look of a new week freezes the
// Sława of the week before (guild-fame.js).
export async function getGuild(context) {
  const { session, player } = await requireGuildPlayer(context);
  const db = context.env.DB;
  // What does not wait for one another is asked side by side: until 24.12.2026
  // the screen asked the database 17 times, one after another.
  const [own, settled] = await Promise.all([
    guildOf(db, player.row.id),
    settleOffers(db, player.row.id, context.now),
    championOf(db, context.now),
    // A siege the Opiekun's coming has left open, should the cron not have closed it yet.
    closeSieges(db, context.now, { characterId: player.row.id }).catch((error) => console.error(error)),
  ]);
  const more = settled ? { character: characterView(await loadPlayer(db, session.userId), context.now) } : {};
  const [view, handed] = await Promise.all([
    guildView(db, player.row.id, context.now, { guild: own, viewer: player.row }),
    own && awayLeaderHandover(db, own.id, context.now),
  ]);
  // Seldom, a leader long away has just handed the guild over: read again.
  return handed ? guildAnswer(db, player.row.id, context.now, more) : json({ ...view, ...more });
}

// A guild's name from a request: letters, digits, spaces, hyphens and
// apostrophes, starting and ending with a letter or a digit, of the length
// the rules allow, and past the filter of the characters' names. As in a
// character's name (characters.js validateName; the security review of
// 12.11.2026), wide or mathematical letters become plain ones, and the
// letters come from one alphabet: Latin, Greek or Cyrillic. The name of a
// rank of the guild's own is held to the same (guild-ranks.js), in `words`
// of its own.
export function guildName(
  value,
  { min, max } = rules().name,
  words = {
    length: `Nazwa gildii musi mieć od ${min} do ${max} znaków.`,
    signs: 'Nazwa gildii może mieć litery jednego alfabetu (łacińskiego, greckiego albo cyrylicy), cyfry, spacje, łączniki i apostrofy, a zaczynać i kończyć się literą albo cyfrą.',
  },
) {
  const text = typeof value === 'string' ? value.normalize('NFKC').replace(/\p{Cf}/gu, '').trim().replace(/\s+/g, ' ').replace(/[‘’ʼ]/g, "'") : '';
  const length = [...text].length;
  if (length < min || length > max) throw new ApiError(400, 'invalid_name', words.length);
  const allowed = [...text].every((sign) => /^[0-9 '-]$/.test(sign) || alphabetOf(sign) !== null);
  if (!allowed || !/^[\p{L}0-9](?:.*[\p{L}0-9])?$/u.test(text) || alphabetsOf(text).size > 1) throw new ApiError(400, 'invalid_name', words.signs);
  refuseBlocked(text);
  return text;
}

// A guild's tag: letters of one alphabet and digits, kept in capitals.
export function guildTag(value) {
  const { min, max } = rules().tag;
  const text = typeof value === 'string' ? value.normalize('NFKC').trim().toLocaleUpperCase('pl-PL') : '';
  const signs = [...text];
  const allowed = signs.every((sign) => /^[0-9]$/.test(sign) || (alphabetOf(sign) !== null && /^\p{Lu}$/u.test(sign)));
  if (signs.length < min || signs.length > max || !allowed || alphabetsOf(text).size > 1) {
    throw new ApiError(400, 'invalid_tag', `Skrót gildii to od ${min} do ${max} liter albo cyfr.`);
  }
  refuseBlocked(text, { tag: true });
  return text;
}

// Throws when another guild than `except` has the name or the tag, or one
// looking like it (names.js nameLook): the same letters but for some of
// another alphabet.
export async function refuseGuildTaken(db, name, tag, except = 0) {
  const nameKeys = [...new Set([name.toLowerCase(), nameLook(name)])];
  const tags = [...new Set([tag, nameLook(tag).toLocaleUpperCase('pl-PL')])];
  const taken = await db
    .prepare(
      `SELECT name_key IN (${nameKeys.map(() => '?').join(', ')}) AS name, tag IN (${tags.map(() => '?').join(', ')}) AS tag FROM guilds
       WHERE (name_key IN (${nameKeys.map(() => '?').join(', ')}) OR tag IN (${tags.map(() => '?').join(', ')})) AND id != ? LIMIT 1`,
    )
    .bind(...nameKeys, ...tags, ...nameKeys, ...tags, except)
    .first();
  if (taken?.name) throw new ApiError(409, 'name_taken', 'Gildia o tej nazwie już istnieje.');
  if (taken?.tag) throw new ApiError(409, 'tag_taken', 'Gildia z tym skrótem już istnieje.');
}

// POST /api/guild/found { name, tag }: the character founds a guild for
// the gold of the rules and becomes its leader; its invitations and its
// applications elsewhere go.
export async function foundGuild(context) {
  const { session, player } = await requireGuildPlayer(context);
  const { row } = player;
  const db = context.env.DB;
  const body = await readJson(context.request);
  const { found } = rules();
  if (row.level < found.level) throw new ApiError(403, 'level', `Gildię założysz od ${found.level}. poziomu postaci.`);
  if (await guildOf(db, row.id)) throw new ApiError(409, 'in_guild', 'Najpierw opuść swoją gildię.');
  const name = guildName(body.name);
  const tag = guildTag(body.tag);
  if (row.gold < found.gold) throw new ApiError(409, 'no_gold', `Założenie gildii kosztuje ${found.gold} złota.`);
  await refuseOrdered(db, ['guild'], { userId: session.userId }, name);
  await refuseOrdered(db, ['tag'], { userId: session.userId }, tag);
  await refuseGuildTaken(db, name, tag);
  try {
    await atomically(db, [
      sameVersion(db, row),
      db.prepare('UPDATE characters SET gold = gold - ?, version = version + 1 WHERE id = ?').bind(found.gold, row.id),
      db.prepare('INSERT INTO guilds (name, name_key, tag, created_at) VALUES (?, ?, ?, ?)').bind(name, name.toLowerCase(), tag, context.now),
      db.prepare("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, last_insert_rowid(), 'leader', ?)").bind(row.id, context.now),
      db.prepare('DELETE FROM guild_invites WHERE character_id = ?').bind(row.id),
      ...applicationsClosed(db, row.id, context.now),
    ]);
  } catch (error) {
    const text = String(error?.message ?? error);
    if (/UNIQUE/.test(text) && /guild_members/.test(text)) throw new ApiError(409, 'in_guild', 'Najpierw opuść swoją gildię.');
    if (/UNIQUE/.test(text)) throw new ApiError(409, 'name_taken', 'Gildia o tej nazwie albo z tym skrótem już istnieje.');
    throw error;
  }
  const after = await loadPlayer(db, session.userId);
  return guildAnswer(db, row.id, context.now, { text: t('Gildia {name} [{tag}] założona.', { name, tag }), character: characterView(after, context.now) });
}

// The assertion heading a change of a guild: each character (`members`,
// [id, roles]) still in the guild with one of the roles it was read with,
// so a change read before another one landed saves nothing (the code
// review, 0.2.72: two hand-overs of the lead at once made two leaders, a
// removal read before a deputy lost its role still went through, and a
// removal with a leave at once ended a guild with items in its chest).
export function stillAsRead(db, guildId, members) {
  return assertion(
    db,
    members.map(([, roles]) => `EXISTS (SELECT 1 FROM guild_members WHERE guild_id = ? AND character_id = ? AND role IN (${roles.map(() => '?').join(', ')}))`).join(' AND '),
    members.flatMap(([id, roles]) => [guildId, id, ...roles]),
  );
}

export const guildChanged = () => new ApiError(409, 'guild_changed', 'Gildia zmieniła się w międzyczasie. Spróbuj jeszcze raz.');

// The guild of the one who asks, with its role in it, or an error.
export async function ownGuild(db, characterId, roles = ['leader', 'deputy', 'member']) {
  const guild = await guildOf(db, characterId);
  if (!guild) throw new ApiError(409, 'no_guild', 'Nie należysz do gildii.');
  if (!roles.includes(guild.role)) throw new ApiError(403, 'not_allowed', 'Może to zrobić tylko lider.');
  return guild;
}
// The same of one who may do `right` in it (guild-rights.js).
export async function guildWithRight(db, characterId, right, now) {
  const guild = await ownGuild(db, characterId);
  requireRight(guild, right, now);
  return guild;
}

// What stops a guild's next invitation: the guild full (`cap`, its
// memberCap), or as many invitations waiting as it may have. Null when one
// more fits.
async function inviteRefusal(db, guildId, cap) {
  const [members, waiting] = await db.batch([
    db.prepare('SELECT COUNT(*) AS count FROM guild_members WHERE guild_id = ?').bind(guildId),
    db.prepare('SELECT COUNT(*) AS count FROM guild_invites WHERE guild_id = ?').bind(guildId),
  ]);
  if (members.results[0].count >= cap) return new ApiError(409, 'full', `Gildia jest pełna: ${cap} postaci.`);
  if (waiting.results[0].count >= rules().invites) return new ApiError(409, 'too_many_invites', `Na odpowiedź czeka już ${rules().invites} zaproszeń.`);
  return null;
}

// POST /api/guild/invite { name }: one who takes people in invites a
// character by its name: another player's, with the Społeczność, not in a
// guild, and not one whose player hid the inviting one's in the chat. The
// members and the invitations are counted in the write too, so two
// invitations sent at the same moment never take the guild past either cap
// (the code review: both were counted before either was written). One whose
// application waits in the guild is in at once.
export async function inviteToGuild(context) {
  const { session, player } = await requireGuildPlayer(context);
  const db = context.env.DB;
  const body = await readJson(context.request);
  const guild = await guildWithRight(db, player.row.id, 'recruit', context.now);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) throw new ApiError(400, 'no_name', 'Wpisz imię postaci.');
  const target = await db.prepare(`SELECT id, user_id, name, level FROM characters WHERE name_key = ? AND ${OWN_CHARACTERS}`).bind(name.toLowerCase()).first();
  if (!target) throw new ApiError(404, 'no_character', 'Nie ma takiej postaci.');
  if (target.user_id === session.userId) throw new ApiError(400, 'own', `${target.name} to Twoja postać. Swoich postaci nie zaprosisz.`);
  if (!isUnlocked('community', target.level, content())) throw new ApiError(409, 'target_locked', `${target.name} nie ma jeszcze zakładki Gracze.`);
  const blocked = await db
    .prepare('SELECT 1 FROM chat_blocks WHERE (user_id = ? AND blocked_id = ?) OR (user_id = ? AND blocked_id = ?)')
    .bind(target.user_id, session.userId, session.userId, target.user_id)
    .first();
  if (blocked) throw new ApiError(409, 'blocked', `${target.name} nie przyjmuje teraz zaproszeń od Ciebie.`);
  if (await guildOf(db, target.id)) throw new ApiError(409, 'in_guild', `${target.name} jest już w gildii.`);
  const applicant = await applicantOf(db, guild.id, target.id, context.now);
  if (applicant) return acceptApplicant(db, player, guild, applicant, context.now);
  const cap = await memberCap(db, guild.id);
  const refused = await inviteRefusal(db, guild.id, cap);
  if (refused) throw refused;
  const [, invited] = await atomically(
    db,
    [
      stillMay(db, 'recruit', player.row.id, guild.id, context.now),
      db
        .prepare(
          `INSERT OR IGNORE INTO guild_invites (guild_id, character_id, invited_by, created_at)
           SELECT ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM guild_members WHERE guild_id = ?) < ? AND (SELECT COUNT(*) FROM guild_invites WHERE guild_id = ?) < ?`,
        )
        .bind(guild.id, target.id, player.row.id, context.now, guild.id, cap, guild.id, rules().invites),
    ],
    guildChanged,
  );
  // Not written: an invitation of the character waits already (as before,
  // the leader hears it went), or another sent meanwhile filled a cap.
  if (invited.meta.changes !== 1 && !(await db.prepare('SELECT 1 AS waiting FROM guild_invites WHERE guild_id = ? AND character_id = ?').bind(guild.id, target.id).first())) {
    throw (await inviteRefusal(db, guild.id, cap)) ?? guildChanged();
  }
  return guildAnswer(db, player.row.id, context.now, { text: t('Zaproszenie wysłane. {name} przyjmie je w zakładce Gracze, w części Gildia.', { name: target.name }) });
}

function guildIdOf(body) {
  if (!Number.isInteger(body.guildId) || body.guildId < 1) throw new ApiError(400, 'invalid_guild', 'Nie ma takiej gildii.');
  return body.guildId;
}

// The statement that counts a character who has just joined a guild (at
// `now`, its joined_at) among the members of the week on the guild's Próby
// board or Wyprawa route (`table`) made already: its share of the week left
// joins `joined` and its id `counted`, unless the week counts it already
// (active when the board or route came, or joined before and left since), so
// leaving and joining again raises the week's thresholds, stages and
// guardians once at most.
function weekJoin(db, table, guildId, characterId, now) {
  return db
    .prepare(
      `UPDATE ${table} SET joined = joined + ?, counted = json_insert(counted, '$[#]', ?)
       WHERE guild_id = ? AND week = ? AND EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ? AND joined_at = ?)
         AND NOT EXISTS (SELECT 1 FROM json_each(${table}.counted) WHERE value = ?)`,
    )
    .bind(joinShare(trialDay(now, content())), characterId, guildId, questPeriod('weekly', now, content()).key, characterId, guildId, now, characterId);
}

// A character (`row`) comes into a guild at `now`, while the guild has a place:
// by accepting its invitation or by its application accepted
// (guild-applications.js), whose own statement (`guard`) heads the batch, with
// what to throw when it no longer holds (`raced`) or when the character is in a
// guild already (`taken`). Its other invitations and applications go.
// Joined after the guild's board of the week was drawn, it raises the
// week's thresholds of the Próby Gildii by its share of the week left, in
// the same batch (the author's 615 A), and so the Wyprawa Gildii's route of
// the week, made already, its stages and guardians to come (621 A); not
// again for a character the week counts already (weekJoin). The Kronika
// tells the guild of its new member (1195 A, guild-chronicle.js). What the
// guild's Forum had before is not new to it (`forum_seen`, guild-forum.js).
export async function joinGuild(db, guildId, row, now, { guard = null, raced: gone = guildChanged, taken = () => new ApiError(409, 'in_guild', 'Najpierw opuść swoją gildię.') } = {}) {
  const cap = await memberCap(db, guildId);
  // The Bestia Gildii of the week, made already, grows for the member too.
  const beast = await beastJoin(db, guildId, row.id, now);
  const inside = 'EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ? AND joined_at = ?)';
  let joined;
  try {
    const results = await db.batch([
      ...(guard ? [guard] : []),
      db
        .prepare(
          `INSERT INTO guild_members (character_id, guild_id, role, joined_at, probation_until, forum_seen)
           SELECT ?, ?, 'member', ?, ?, (SELECT COALESCE(MAX(id), 0) FROM chat_messages) WHERE EXISTS (SELECT 1 FROM guilds WHERE id = ?) AND (SELECT COUNT(*) FROM guild_members WHERE guild_id = ?) < ?`,
        )
        .bind(row.id, guildId, now, now + rules().ranks.probationDays * DAY, guildId, guildId, cap),
      weekJoin(db, 'guild_trial_boards', guildId, row.id, now),
      // The Wyprawa Gildii's route of the week counts it in part too: its
      // next stages take more minutes and its next guardians more HP.
      weekJoin(db, 'guild_expeditions', guildId, row.id, now),
      ...beast,
      // The Kronika's line, once the character is in.
      chronicle(db, guildId, 'joined', { name: row.name }, now, {
        characterId: row.id,
        once: `member:${row.id}:${now}`,
        when: { sql: inside, binds: [row.id, guildId, now] },
      }),
      db.prepare(`DELETE FROM guild_invites WHERE character_id = ? AND ${inside}`).bind(row.id, row.id, guildId, now),
      ...applicationsClosed(db, row.id, now, guildId),
    ]);
    joined = results[guard ? 1 : 0];
  } catch (error) {
    if (guard && raced(error)) throw gone();
    throw taken();
  }
  if (joined.meta.changes !== 1) throw new ApiError(409, 'full', 'Ta gildia jest już pełna albo jej nie ma.');
  // The trials open on the guild's board run for the new member from now
  // (617); a look at the Próby makes them too, should this fail.
  await joinGuildTrials(db, guildId, row, now).catch((error) => console.error(error));
}

// POST /api/guild/accept { guildId }: joins the guild that invited this
// character (joinGuild). The invitation of a guild meanwhile full goes too.
export async function acceptGuildInvite(context) {
  const { player } = await requireGuildPlayer(context);
  const db = context.env.DB;
  const body = await readJson(context.request);
  const invite = await db.prepare('SELECT guild_id FROM guild_invites WHERE guild_id = ? AND character_id = ?').bind(guildIdOf(body), player.row.id).first();
  if (!invite) throw new ApiError(404, 'no_invite', 'Tego zaproszenia już nie ma.');
  if (await guildOf(db, player.row.id)) throw new ApiError(409, 'in_guild', 'Najpierw opuść swoją gildię.');
  try {
    await joinGuild(db, invite.guild_id, player.row, context.now);
  } catch (error) {
    if (error.code === 'full') await db.prepare('DELETE FROM guild_invites WHERE character_id = ? AND guild_id = ?').bind(player.row.id, invite.guild_id).run();
    throw error;
  }
  return guildAnswer(db, player.row.id, context.now, { text: t('Jesteś w gildii. Jej kanał czeka w Czacie, w zakładce „Gildia”.') });
}

// POST /api/guild/decline { guildId }
export async function declineGuildInvite(context) {
  const { player } = await requireGuildPlayer(context);
  const db = context.env.DB;
  const body = await readJson(context.request);
  await db.prepare('DELETE FROM guild_invites WHERE guild_id = ? AND character_id = ?').bind(guildIdOf(body), player.row.id).run();
  return guildAnswer(db, player.row.id, context.now);
}

// POST /api/guild/cancel { characterId }: one who takes people in takes an
// invitation back.
export async function cancelGuildInvite(context) {
  const { player } = await requireGuildPlayer(context);
  const db = context.env.DB;
  const body = await readJson(context.request);
  const guild = await guildWithRight(db, player.row.id, 'recruit', context.now);
  if (!Number.isInteger(body.characterId)) throw new ApiError(400, 'invalid_character', 'Nie ma takiej postaci.');
  await atomically(
    db,
    [
      stillMay(db, 'recruit', player.row.id, guild.id, context.now),
      db.prepare('DELETE FROM guild_invites WHERE guild_id = ? AND character_id = ?').bind(guild.id, body.characterId),
    ],
    guildChanged,
  );
  return guildAnswer(db, player.row.id, context.now);
}

// The statements that take characters out of their guilds (`characters`:
// SQL for their ids, with `binds`) at `now`: their open offers in the
// Wymiana close with the pieces back to them (guild-exchange.js), the
// items left for them in the Skrzynia Gildii are for all and those they put
// in no longer theirs to take back (guild-chest.js), a guild left without
// its leader gets its first deputy as leader, else the member there
// longest, and a guild left empty goes with its invitations, its channel's
// messages and its pinned message (chat.js), its Forum (guild-topics.js), its
// Siedziba's buildings (guild-seat.js), its ranks and its chest. Also for a deleted character
// or account (characters.js, accounts.js). What a character wrote in the Forum
// stays there with its name while its guild and it last.
export function guildRemoval(db, characters, binds, now) {
  // Who leads from now on a guild left without its leader.
  const heirs = `SELECT g.guild_id, (SELECT n.character_id FROM guild_members n WHERE n.guild_id = g.guild_id
       ORDER BY CASE n.role WHEN 'deputy' THEN 0 ELSE 1 END, n.joined_at, n.character_id LIMIT 1) AS character_id
     FROM guild_members g GROUP BY g.guild_id HAVING SUM(g.role = 'leader') = 0`;
  // The channels of a guild gone: its own, its board, its leaders' (998), the
  // words of those who applied to it (guild-applications.js) and its description
  // (descriptions.js).
  const gone = `(channel LIKE 'guild:%' OR channel LIKE 'notice:%' OR channel LIKE 'lead:%' OR channel LIKE 'apply:%' OR channel LIKE '${GUILD_DESCRIPTIONS}') AND substr(channel, instr(channel, ':') + 1) NOT IN (SELECT CAST(guild_id AS TEXT) FROM guild_members)`;
  return [
    ...offersReturned(db, characters, binds, now),
    ...chestReleased(db, characters, binds),
    ...forumsLeft(db, characters, binds),
    // The ranks they were given there.
    db.prepare(`DELETE FROM guild_rank_log WHERE (guild_id, character_id) IN (SELECT guild_id, character_id FROM guild_members WHERE character_id IN (${characters}))`).bind(...binds),
    db.prepare(`DELETE FROM guild_members WHERE character_id IN (${characters})`).bind(...binds),
    // Its seat in a team of the Brama Wypraw (guild-teams.js); a trip on its
    // way goes on, and what it wins is still the character's.
    ...teamsRemoval(db, characters, binds),
    db.prepare(`DELETE FROM guild_invites WHERE character_id IN (${characters}) OR invited_by IN (${characters})`).bind(...binds, ...binds),
    // Whoever leads now has the leader's rank.
    ...ranksLogged(db, heirs, [], 'leader', now),
    db.prepare(`UPDATE guild_members SET role = 'leader', rank_id = NULL, probation_until = NULL WHERE character_id IN (SELECT character_id FROM (${heirs}))`),
    db.prepare('DELETE FROM guild_invites WHERE guild_id NOT IN (SELECT guild_id FROM guild_members)'),
    applicationsOfGoneGuilds(db),
    db.prepare(`DELETE FROM chat_reports WHERE message_id IN (SELECT id FROM chat_messages WHERE ${gone})`),
    db.prepare(`DELETE FROM chat_mentions WHERE message_id IN (SELECT id FROM chat_messages WHERE ${gone})`),
    db.prepare(`DELETE FROM chat_messages WHERE ${gone}`),
    // The pinned message of its channel (chat.js, pinChat).
    db.prepare(`DELETE FROM chat_pins WHERE ${gone}`),
    db.prepare('DELETE FROM guild_seat WHERE guild_id NOT IN (SELECT guild_id FROM guild_members)'),
    db.prepare('DELETE FROM guild_seat_donations WHERE guild_id NOT IN (SELECT guild_id FROM guild_members)'),
    // The members' Sława of the weeks gone (guild-members.js).
    db.prepare('DELETE FROM guild_member_fame WHERE guild_id NOT IN (SELECT guild_id FROM guild_members)'),
    // And what each did in them (guild-deeds.js).
    db.prepare('DELETE FROM guild_member_weeks WHERE guild_id NOT IN (SELECT guild_id FROM guild_members)'),
    // The helps of its members (guild-help.js, 1196) and the votes and
    // patrons of its Kącina (guild-shrine.js, 1201 A).
    db.prepare('DELETE FROM guild_helps WHERE guild_id NOT IN (SELECT guild_id FROM guild_members)'),
    db.prepare('DELETE FROM guild_shrine_votes WHERE guild_id NOT IN (SELECT guild_id FROM guild_members)'),
    db.prepare('DELETE FROM guild_patrons WHERE guild_id NOT IN (SELECT guild_id FROM guild_members)'),
    // The stakes of its bet with the Czart go back, unless it has begun (guild-bet.js).
    ...betsOfGoneGuilds(db, now),
    db.prepare('DELETE FROM guild_ranks WHERE guild_id NOT IN (SELECT guild_id FROM guild_members)'),
    ...chestsGone(db),
    db.prepare('DELETE FROM guilds WHERE id NOT IN (SELECT guild_id FROM guild_members)'),
  ];
}

// POST /api/guild/leave: with the character, whose offers in the Wymiana
// gave their pieces back. The last member leaves only with the Skrzynia
// Gildii empty, since the guild goes with it (guild-chest.js: also of two
// members leaving at once, the batch's assertion holds for one of them).
export async function leaveGuild(context) {
  const { session, player } = await requireGuildPlayer(context);
  const db = context.env.DB;
  const guild = await ownGuild(db, player.row.id);
  await atomically(db, [lastLeavesEmpty(db, guild.id, player.row.id), ...guildRemoval(db, '?', [player.row.id], context.now)], lastLeavesEmptyError);
  return guildAnswer(db, player.row.id, context.now, { text: t('Opuszczasz gildię {name}.', { name: guild.name }), character: characterView(await loadPlayer(db, session.userId), context.now) });
}

// The member a request names, in the guild of the one who asks, with its rank now
// (`rank`, rankIdOf in guild-rights.js).
export async function memberOf(db, guild, body, now) {
  if (!Number.isInteger(body.characterId)) throw new ApiError(400, 'invalid_character', 'Nie ma takiej postaci.');
  const member = await db
    .prepare(`SELECT m.character_id, m.role, m.probation_until, m.rank_id, ${RIGHTS_COLUMN}, c.name FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ? AND m.character_id = ?`)
    .bind(guild.id, body.characterId)
    .first();
  if (!member) throw new ApiError(404, 'no_member', 'Tej postaci nie ma w gildii.');
  return { ...member, rank: rankIdOf({ role: member.role, rankId: member.rank_id, probationUntil: member.probation_until, rights: JSON.parse(member.rank_rights) }, now) };
}
// Heading a change of a member, beside stillAsRead: it still has the rank it was read with
// (memberOf), so of two given at once one is saved.
export const sameRank = (db, guildId, member) =>
  guildPeopleOn()
    ? [assertion(db, 'EXISTS (SELECT 1 FROM guild_members WHERE guild_id = ? AND character_id = ? AND rank_id IS ? AND probation_until IS ?)', [guildId, member.character_id, member.rank_id, member.probation_until])]
    : [];

// POST /api/guild/kick { characterId }: the leader removes anyone else, and
// whoever else may (the right "remove") a member or a Nowicjusz, nobody the
// leader has given a rank.
export async function kickFromGuild(context) {
  const { player } = await requireGuildPlayer(context);
  const db = context.env.DB;
  const body = await readJson(context.request);
  const guild = await guildWithRight(db, player.row.id, 'remove', context.now);
  const member = await memberOf(db, guild, body, context.now);
  if (member.character_id === player.row.id) throw new ApiError(400, 'self', 'Siebie nie usuniesz. Możesz opuścić gildię.');
  if (guild.role !== 'leader' && !['member', 'novice'].includes(member.rank)) {
    throw new ApiError(403, 'not_allowed', guildPeopleOn() ? rules().people.ranks.errors.ranked : 'Zastępca usuwa tylko członków.');
  }
  // Both as read: the one who removes in its role and still with the right,
  // the one removed in this guild in its role and with its rank (guildRemoval
  // takes a character out of any guild).
  await atomically(
    db,
    [
      stillAsRead(db, guild.id, [
        [player.row.id, [guild.role]],
        [member.character_id, [member.role]],
      ]),
      stillMay(db, 'remove', player.row.id, guild.id, context.now),
      ...sameRank(db, guild.id, member),
      ...guildRemoval(db, '?', [member.character_id], context.now),
    ],
    guildChanged,
  );
  return guildAnswer(db, player.row.id, context.now, { text: t('{name} nie jest już w gildii.', { name: member.name }) });
}

// POST /api/guild/role { characterId, role: deputy | member }: the leader
// names a deputy or makes one a member again.
export async function setGuildRole(context) {
  const { player } = await requireGuildPlayer(context);
  const db = context.env.DB;
  const body = await readJson(context.request);
  const guild = await ownGuild(db, player.row.id, ['leader']);
  if (!['deputy', 'member'].includes(body.role)) throw new ApiError(400, 'invalid_role', 'Wybierz zastępcę albo członka.');
  const member = await memberOf(db, guild, body, context.now);
  if (member.role === 'leader') throw new ApiError(400, 'self', 'Lider zostaje liderem. Przywództwo przekażesz osobno.');
  await atomically(
    db,
    [
      stillAsRead(db, guild.id, [
        [player.row.id, ['leader']],
        [member.character_id, [member.role]],
      ]),
      ...sameRank(db, guild.id, member),
      db.prepare("UPDATE guild_members SET role = ?, rank_id = NULL, probation_until = NULL WHERE guild_id = ? AND character_id = ? AND role != 'leader'").bind(body.role, guild.id, member.character_id),
      ...(member.rank === body.role ? [] : rankLogged(db, guild.id, member.character_id, body.role, context.now)),
    ],
    guildChanged,
  );
  return guildAnswer(db, player.row.id, context.now, { text: body.role === 'deputy' ? t('{name} jest teraz zastępcą.', { name: member.name }) : t('{name} jest teraz członkiem.', { name: member.name }) });
}

// POST /api/guild/promote { characterId }: the leader or a deputy, or whoever
// else takes people in (the right "recruit"), makes a Nowicjusz (R1) a member
// (R2) before its days are over (1062).
export async function promoteGuildNovice(context) {
  const { player } = await requireGuildPlayer(context);
  const db = context.env.DB;
  const body = await readJson(context.request);
  const guild = await guildWithRight(db, player.row.id, 'recruit', context.now);
  const member = await memberOf(db, guild, body, context.now);
  const { ranks } = rules();
  if (member.rank !== 'novice') throw new ApiError(409, 'not_novice', ranks.notNovice);
  await atomically(
    db,
    [
      stillAsRead(db, guild.id, [[player.row.id, [guild.role]]]),
      stillMay(db, 'recruit', player.row.id, guild.id, context.now),
      ...sameRank(db, guild.id, member),
      db.prepare("UPDATE guild_members SET probation_until = NULL WHERE guild_id = ? AND character_id = ? AND role = 'member'").bind(guild.id, member.character_id),
      ...rankLogged(db, guild.id, member.character_id, 'member', context.now),
    ],
    guildChanged,
  );
  return guildAnswer(db, player.row.id, context.now, { text: ranks.promoted.replace('{name}', member.name) });
}

// POST /api/guild/lead { characterId }: the leader hands the lead over and
// becomes a deputy.
export async function handGuildLead(context) {
  const { player } = await requireGuildPlayer(context);
  const db = context.env.DB;
  const body = await readJson(context.request);
  const guild = await ownGuild(db, player.row.id, ['leader']);
  const member = await memberOf(db, guild, body, context.now);
  if (member.character_id === player.row.id) throw new ApiError(400, 'self', 'Już prowadzisz tę gildię.');
  await atomically(db, [
    // The one who asks still leads, and the one it names is still in the
    // guild as read: of two hand-overs at once, one saves.
    stillAsRead(db, guild.id, [
      [player.row.id, ['leader']],
      [member.character_id, [member.role]],
    ]),
    ...sameRank(db, guild.id, member),
    db.prepare("UPDATE guild_members SET role = 'deputy' WHERE guild_id = ? AND character_id = ? AND role = 'leader'").bind(guild.id, player.row.id),
    db.prepare("UPDATE guild_members SET role = 'leader', rank_id = NULL, probation_until = NULL WHERE guild_id = ? AND character_id = ? AND EXISTS (SELECT 1 FROM guild_members WHERE guild_id = ? AND character_id = ? AND role = 'deputy')").bind(guild.id, member.character_id, guild.id, player.row.id),
    ...rankLogged(db, guild.id, member.character_id, 'leader', context.now),
    ...rankLogged(db, guild.id, player.row.id, 'deputy', context.now),
  ], guildChanged);
  return guildAnswer(db, player.row.id, context.now, { text: t('{name} prowadzi teraz gildię.', { name: member.name }) });
}

// The question how many invitations to guilds wait for a character, for the
// light on the Społeczność tab (chat.js); none for a character in a guild.
export const guildNews = (db, characterId) =>
  db
    .prepare('SELECT COUNT(*) AS count FROM guild_invites WHERE character_id = ? AND NOT EXISTS (SELECT 1 FROM guild_members m WHERE m.character_id = ?)')
    .bind(characterId, characterId);
