// Drużyny: up to parties.size characters of different players, from
// character level 10 (data/unlocks.json, party; 642 B, from 25 before
// 0.1.69), with a party chat (chat.js) and the Wieża Drużyn (towers.js).
//
// Since 1.12.2026 every member sets out alone, whenever it likes, with
// copies of the others (the author: „ludzie sie zbierają w drużyny i każdy
// może wyruszać samemu tak naprawdę, klonując w gruncie rzeczy resztę
// postaci z drużyny na rzecz swojeu wyprawy z momentu kiedy gracz klika
// Wyrusz. Nikt nie musi być wtedy obecny, żaden lider nie jest potrzebny i
// każdy zadowolony.”; the plan 1286). A copy is the member as it is at that
// „Wyrusz”: its level, gear and skills, at full HP, without potions, meals
// or companions; its real character goes on with its own doings, and the
// copy gains nothing and loses nothing. The trip is one exploration of the
// one who set out (partyHunt): its XP, gold and loot, its quests, Fame and
// guild progress are its own; each copy takes parties.xpCost of its XP, as
// a player beside it in the Wieża Drużyn (1284 A: 0.045; 0 since 1.12.2026,
// the author: „usuń z gry karę doświadczenia za grę w przymierzu”), and the
// creatures are the same as for one player (27.12.2026). Its report, its
// time skip and a full bag go as on an exploration of one's own, and the
// others do not see it. Before, a leader sent the members free at that
// moment along, each on an exploration of its own with one shared timer and
// one shared report.
//
// Two characters fit together when their class levels differ by at most
// parties.classSpread, or highClassSpread above its level (engine
// partyFits; the author: „do 100 poziomu maksymalne widełki to +-30 lvli,
// a powyżej 100ego +-50 lvli”): a joining is checked against every member,
// and a departure against the one who sets out, whose copies of members out
// of range stay home while the members stay in the party. Only class
// levels count here, never the character levels. Before, the class levels
// differed by at most 10 and one whose level grew out of it left the party.
//
// The founder (Założyciel; the party's leader_id, „lider” before 1.12.2026)
// invites a character by its name, takes back an invitation, removes a
// member and may hand its role to another member (handPartyLead), and has
// no other power (1285; the author: „Jak się jest w drużynie to się jest i
// tyle, założyciel decyduje o tym kto w niej jest, a jak nie pasuje to można
// wyjść z drużyny i założyć nową”): no role passes by itself for inactivity.
// A party comes with the first invitation; the invited one accepts or
// declines; a member leaves when it wants. A founder who leaves passes the
// role to the member who joined first, and a party nobody is in is gone. A
// party of one is a party only while an invitation of it waits: declined,
// withdrawn, or with the others gone, it ends (partyOf, 11.11.2026).
//
// A party's trip goes without the companions (the author: "wtedy nie poluje
// się z towarzyszem, tylko samemu/z drużyną"); the Walka asks "Z drużyną" or
// "Z towarzyszami" (players and the author, 18.11.2026; partyView's
// `ownCompanions` names them), and the character's own explorations, the
// Labirynt and the portals take its companions in a party too. Before it
// makes or joins one, the page tells it once which of them will not go on
// the party's trips (partyView's `companions`, 828 B).

import { areaDangers, areaFor, companionsGoingMost, companionStays, helpProfession, isUnlocked, mountStage, partyFits, partyGap, partyRange, partyStayText, tripWanted, wantedTarget } from '../engine/index.js';
import { assertion, atomically, characterChanged, raced } from './atomic.js';
import { characterView, currentHp, engineCharacter, equippedItems, loadCharacter, loadPlayer, requireIdlePlayer, requirePlayer, trophiesFor } from './characters.js';
import { content } from './content.js';
import { nameColorOf, wayLook } from './cosmetics.js';
import { settlementOn } from './features.js';
import { tagAndCrest, tagAndCrestSql } from './tag-and-crest.js';
import { beginHunt, runAtStart, runStatement } from './hunts.js';
import { riftTrip } from './invasions.js';
import { toHex } from './encoding.js';
import { ApiError, json, readJson } from './http.js';
import { t } from './i18n.js';
import { OWN_CHARACTERS } from './roles.js';

// The most invitations one party may have waiting.
const MAX_INVITES = 5;

// The party changed between its reading and the write.
const partyChanged = () => new ApiError(409, 'changed', 'Przymierze zmieniło się w międzyczasie. Spróbuj jeszcze raz.');

// The class levels of a party's members, in its order.
async function classLevels(db, partyId) {
  const { results } = await db
    .prepare('SELECT c.class_level FROM party_members m JOIN characters c ON c.id = m.character_id WHERE m.party_id = ? ORDER BY m.joined_at, m.character_id')
    .bind(partyId)
    .all();
  return results.map((row) => row.class_level);
}

// Why a character of `classLevel` cannot join a party of `levels` (it must
// fit with every member: partyRange), or null; `name` is the character's,
// another player's, or null for the player's own. Each a whole sentence,
// for its English (i18n.js).
function levelGap(name, classLevel, levels) {
  const { from, to } = partyRange(levels, content());
  if (classLevel >= from && classLevel <= to) return null;
  if (from > to) return new ApiError(409, 'level_gap', 'Do tego przymierza nikt teraz nie dołączy: poziomy klas jego sprzymierzeńców za bardzo się różnią.');
  return new ApiError(
    409,
    'level_gap',
    name
      ? `${name} ma ${classLevel}. poziom klasy, a do tego przymierza dołączy teraz postać z poziomem klasy od ${from} do ${to}.`
      : `Masz ${classLevel}. poziom klasy, a do tego przymierza dołączy teraz postać z poziomem klasy od ${from} do ${to}.`,
  );
}

const unlock = () => content().unlocksById.party;
const size = () => content().balance.parties.size;

function requireUnlocked(row) {
  if (!isUnlocked('party', row.level, content())) throw new ApiError(403, 'locked', `Przymierze odblokujesz na poziomie postaci ${unlock().level}.`);
}

async function requirePartyPlayer(context) {
  const found = await requirePlayer(context);
  requireUnlocked(found.player.row);
  return found;
}

// The question before a character of `row` makes or joins a party (828 B):
// the words naming its companions who go on the explorations and will not
// go on the party's trips, with the title and the button of the question
// for making one (the first invitation) and for joining one; null when
// none goes, or without the Osada.
function companionsQuestion(row) {
  const text = settlementOn() ? partyStayText(JSON.parse(row.settlement ?? '{}').companions ?? [], content()) : null;
  if (!text) return null;
  const { texts } = content().settlement.companions;
  return { text, make: { title: texts.partyMakeTitle, confirm: texts.partyMake }, join: { title: texts.partyJoinTitle, confirm: texts.partyJoin } };
}

// In a party, the names of the companions of a character of `row` who go on
// its own explorations (those not told to stay, as many as may go): the
// Walka's "Z towarzyszami" names them. None without the Osada.
const ownCompanions = (row) =>
  settlementOn()
    ? (JSON.parse(row.settlement ?? '{}').companions ?? [])
        .filter((companion) => !companionStays(companion))
        .slice(0, companionsGoingMost(content()))
        .map((companion) => companion.name)
    : [];

// The party a character is in: its id, founder (`leaderId`) and members
// (character ids in the order they joined), or null. The Wieża Drużyn climbs
// with it (towers.js).
export async function partyOf(db, characterId) {
  const membership = await db.prepare('SELECT party_id FROM party_members WHERE character_id = ?').bind(characterId).first();
  if (!membership) return null;
  const [party, members] = await db.batch([
    db.prepare('SELECT id, leader_id FROM parties WHERE id = ?').bind(membership.party_id),
    db
      .prepare('SELECT m.character_id, c.class_level, c.user_id FROM party_members m JOIN characters c ON c.id = m.character_id WHERE m.party_id = ? ORDER BY m.joined_at, m.character_id')
      .bind(membership.party_id),
  ]);
  const row = party.results[0];
  if (!row) {
    // A membership whose party is gone (made and emptied at once) goes too.
    await db.prepare('DELETE FROM party_members WHERE character_id = ? AND party_id = ?').bind(characterId, membership.party_id).run();
    return null;
  }
  // A party is of characters of different players (1.11.2026): a second
  // character of one player leaves, the first in the party's order staying,
  // the founder before all; none joins so any more (acceptPartyInvite), and
  // one that joined before goes here. Since 1.12.2026 a member whose class
  // level grew out of the others' range stays (its copy only stays home);
  // before, it left here.
  const list = members.results.map((member) => ({ id: member.character_id, userId: member.user_id }));
  const founder = list.find((member) => member.id === row.leader_id);
  const players = new Set(founder ? [founder.userId] : []);
  const twice = [];
  for (const member of list) {
    if (member === founder) continue;
    if (players.has(member.userId)) twice.push(member);
    players.add(member.userId);
  }
  if (twice.length > 0) {
    const ids = twice.map((member) => member.id);
    await db.batch(partyRemoval(db, ids.map(() => '?').join(', '), ids));
    if (ids.includes(characterId)) return null;
  }
  const staying = list.filter((member) => !twice.includes(member)).map((member) => member.id);
  // A party of one with no invitation waiting is no party: after a declined
  // or withdrawn invitation, or once the others have left, it ends, so its
  // last member's companions go on the explorations again at once (828 B:
  // they stay in the Kwatery only while there is a party).
  if (staying.length < 2 && !(await db.prepare('SELECT 1 AS one FROM party_invites WHERE party_id = ? LIMIT 1').bind(row.id).first())) {
    if (staying.length > 0) await db.batch(partyRemoval(db, staying.map(() => '?').join(', '), staying));
    return null;
  }
  return { id: row.id, leaderId: row.leader_id, memberIds: staying };
}

// A member's state for the party's list: free (at home, or back with a
// report waiting), away (on an exploration), working (at a profession's
// work) or meditating (in a Kultywacja, cultivation.js). Since 1.12.2026 it
// keeps nobody's copy home: it only says what the member does now.
const BUSY_STATUS = { hunt: 'away', cultivation: 'meditating' };

function memberStatus(row, now) {
  if (!row.activity || row.activity_ends <= now) return 'free';
  return BUSY_STATUS[row.activity] ?? 'working';
}

// What a member is doing, for the Drużyna's list and the Walka's party box
// (the author, 25.11.2026, on the report of gracz (poz. 120): „powinno być
// widoczne co robi dany gracz z drużyny”): null for one free
// (memberStatus), else its `kind` and when it is free again (`until`, its
// activity's end). 'trip': on a trip of this party, its own with the
// others' copies; 'hunt': on an exploration of its own; each with its
// `place`. 'work': at a profession's work, with the profession's name
// (`profession`). 'cultivation': in a Kultywacja. A Szybkie and a
// Błyskawiczne polowanie are over as they start (hunts.js), so none is ever
// away on one.
function memberDoing(row, partyId, now) {
  if (memberStatus(row, now) === 'free') return null;
  const kind = row.activity;
  const until = row.activity_ends;
  if (kind === 'cultivation') return { kind, until };
  if (kind === 'hunt') {
    const place = areaFor(row.activity_region, row.level, content())?.name;
    return { kind: row.activity_party === partyId ? 'trip' : 'hunt', ...(place && { place }), until };
  }
  const profession = helpProfession(kind, content())?.name;
  return { kind: 'work', ...(profession && { profession }), until };
}

// Whether a member's copy goes with the character of `classLevel` now
// (engine partyFits): { goes: true }, or { goes: false, gap, most } with
// how far apart their class levels are and the most they may be.
function copyOf(classLevel, memberClassLevel) {
  const gap = partyGap(classLevel, memberClassLevel, content());
  return gap ? { goes: false, ...gap } : { goes: true };
}

// The share of a trip's XP one copy takes and two take, in percent, for the
// Drużyna's "Jak to działa?" (1284 A: 4.5 and 9; 0 and 0 since 1.12.2026).
const copiesXp = () => {
  const cost = content().balance.parties.xpCost;
  return { one: Math.round(cost * 1000) / 10, two: Math.round(cost * 2000) / 10 };
};

// The Drużyna for the page: the party, with its members (each but the
// character with whether its copy would go along now, `copy`), the
// invitations it sent, and the invitations waiting for this character. Of
// a member's activity only what its state and memberDoing need is read.
export async function partyView(db, characterId, now) {
  const party = await partyOf(db, characterId);
  const [members, sent, invites, self] = await db.batch([
    db
      .prepare(
        `SELECT c.id, c.name, c.class_id, c.level, c.class_level, c.role, c.cosmetics, u.seen_at, ${tagAndCrestSql('c.id')} AS tag_and_crest,
                a.kind AS activity, a.ends_at AS activity_ends, a.region_id AS activity_region,
                json_extract(a.options, '$.party.id') AS activity_party
         FROM party_members m JOIN characters c ON c.id = m.character_id JOIN users u ON u.id = c.user_id
         LEFT JOIN activities a ON a.character_id = c.id
         WHERE m.party_id = ? ORDER BY m.joined_at, m.character_id`,
      )
      .bind(party?.id ?? 0),
    db.prepare('SELECT c.id, c.name FROM party_invites i JOIN characters c ON c.id = i.character_id WHERE i.party_id = ? ORDER BY i.created_at').bind(party?.id ?? 0),
    db
      .prepare(
        `SELECT i.party_id, i.created_at, b.name AS invited_by,
                (SELECT group_concat(c.name, ', ') FROM party_members m JOIN characters c ON c.id = m.character_id WHERE m.party_id = i.party_id) AS members
         FROM party_invites i JOIN characters b ON b.id = i.invited_by
         WHERE i.character_id = ? ORDER BY i.created_at DESC`,
      )
      .bind(characterId),
    db.prepare('SELECT class_level, settlement FROM characters WHERE id = ?').bind(characterId),
  ]);
  const { onlineSeconds } = content().community.trade;
  const own = self.results[0];
  const list = members.results.map((row) => {
    const doing = memberDoing(row, party?.id, now);
    // Its player in the game now (as for a Wymiana, trades.js): playing it
    // (`online`), or another of its characters (`playsOther`); and when its
    // account was last seen (`seenAt`, null for one never seen), as the
    // Znajomi and the Gildia say it (community.js, guilds.js).
    const seen = (row.seen_at ?? 0) >= now - onlineSeconds * 1000;
    return {
      id: row.id,
      name: row.name,
      ...tagAndCrest(row.tag_and_crest),
      nameColor: nameColorOf(row.cosmetics),
      classId: row.class_id,
      className: content().classesById[row.class_id]?.name ?? '',
      level: row.level,
      classLevel: row.class_level,
      // The founder (Założyciel), leader_id as before 1.12.2026.
      leader: row.id === party?.leaderId,
      own: row.id === characterId,
      status: memberStatus(row, now),
      ...(doing && { doing }),
      ...(row.id !== characterId && own && { copy: copyOf(own.class_level, row.class_level) }),
      online: row.role === 'player' && seen,
      ...(row.role !== 'player' && seen && { playsOther: true }),
      seenAt: row.seen_at ?? null,
    };
  });
  const levels = list.length > 0 ? list.map((member) => member.classLevel) : [own?.class_level ?? 1];
  const { classSpread, highClassSpread } = content().balance.parties;
  return {
    party: party && {
      id: party.id,
      size: size(),
      members: list,
      invited: sent.results.map((row) => ({ id: row.id, name: row.name })),
    },
    // The class levels a character invited now may have (none when `from` is
    // above `to`), and the rule: `spread`, and `high` above its level.
    range: { ...partyRange(levels, content()), spread: classSpread, ...(highClassSpread && { high: { above: highClassSpread.above, spread: highClassSpread.spread } }) },
    // The share of a trip's XP the copies take, in percent (1284 A), for
    // "Jak to działa?".
    copiesXp: copiesXp(),
    invites: invites.results.map((row) => ({ partyId: row.party_id, invitedBy: row.invited_by, members: row.members ?? '', at: row.created_at })),
    unlockLevel: unlock().level,
    // Out of a party, the one question before making or joining one, when
    // a companion goes on the explorations (companionsQuestion).
    companions: !party && own ? companionsQuestion(own) : null,
    // In a party, the companions of the character's own explorations.
    ownCompanions: party && own ? ownCompanions(own) : [],
  };
}

const answer = async (db, characterId, now, extra = {}) => json({ ...(await partyView(db, characterId, now)), ...extra });

// GET /api/party
export async function getParty(context) {
  const { player } = await requirePartyPlayer(context);
  return answer(context.env.DB, player.row.id, context.now);
}

// POST /api/party/invite { name }: the founder invites a character by its
// name; a character without a party makes one with the first invitation.
// Not one of its own player's characters (a party is of characters of
// different players, 1.11.2026), nor one whose player hid the inviting
// one's in the chat, nor one whose class level does not fit with every
// member.
export async function inviteToParty(context) {
  const { session, player } = await requirePartyPlayer(context);
  const db = context.env.DB;
  const body = await readJson(context.request);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) throw new ApiError(400, 'no_name', 'Wpisz imię postaci.');
  const target = await db
    .prepare(`SELECT id, user_id, name, level, class_level FROM characters WHERE name_key = ? AND ${OWN_CHARACTERS}`)
    .bind(name.toLowerCase())
    .first();
  if (!target) throw new ApiError(404, 'no_character', 'Nie ma takiej postaci.');
  if (target.id === player.row.id) throw new ApiError(400, 'self', 'Siebie nie zaprosisz.');
  if (target.user_id === session.userId) throw new ApiError(400, 'own', `${target.name} to Twoja postać. Swoich postaci nie zaprosisz do przymierza.`);
  if (!isUnlocked('party', target.level, content())) {
    throw new ApiError(409, 'target_locked', `${target.name} nie ma jeszcze Przymierza. Otworzy się na ${unlock().level}. poziomie postaci.`);
  }
  const blocked = await db
    .prepare('SELECT 1 FROM chat_blocks WHERE (user_id = ? AND blocked_id = ?) OR (user_id = ? AND blocked_id = ?)')
    .bind(target.user_id, session.userId, session.userId, target.user_id)
    .first();
  if (blocked) throw new ApiError(409, 'blocked', `${target.name} nie przyjmuje teraz zaproszeń od Ciebie.`);
  const party = await partyOf(db, player.row.id);
  if (party && party.leaderId !== player.row.id) throw new ApiError(403, 'not_leader', 'Do przymierza zaprasza jego założyciel.');
  if (party?.memberIds.includes(target.id)) throw new ApiError(409, 'member', `${target.name} jest już w Twoim przymierzu.`);
  if (party && party.memberIds.length >= size()) throw new ApiError(409, 'full', `Przymierze jest pełne: ${size()} postacie.`);
  const gap = levelGap(target.name, target.class_level, party ? await classLevels(db, party.id) : [player.row.class_level]);
  if (gap) throw gap;
  if (!party) {
    // The party, its founder and the first invitation at once, in one
    // transaction: a party of one is a party only while an invitation waits
    // (partyOf).
    try {
      await db.batch([
        db.prepare('INSERT INTO parties (leader_id, created_at) VALUES (?, ?)').bind(player.row.id, context.now),
        db.prepare('INSERT INTO party_members (character_id, party_id, joined_at) VALUES (?, last_insert_rowid(), ?)').bind(player.row.id, context.now),
        db
          .prepare('INSERT INTO party_invites (party_id, character_id, invited_by, created_at) SELECT party_id, ?, ?, ? FROM party_members WHERE character_id = ?')
          .bind(target.id, player.row.id, context.now, player.row.id),
      ]);
    } catch {
      // Another request made one meanwhile.
      throw partyChanged();
    }
    return answer(db, player.row.id, context.now, { text: t('Zaproszenie wysłane. {name} przyjmie je w zakładce Gracze, w części Przymierze.', { name: target.name }) });
  }
  const waiting = await db.prepare('SELECT COUNT(*) AS count FROM party_invites WHERE party_id = ?').bind(party.id).first();
  if (waiting.count >= MAX_INVITES) throw new ApiError(409, 'too_many_invites', `Na odpowiedź czeka już ${MAX_INVITES} zaproszeń.`);
  await db
    .prepare('INSERT OR IGNORE INTO party_invites (party_id, character_id, invited_by, created_at) VALUES (?, ?, ?, ?)')
    .bind(party.id, target.id, player.row.id, context.now)
    .run();
  return answer(db, player.row.id, context.now, { text: t('Zaproszenie wysłane. {name} przyjmie je w zakładce Gracze, w części Przymierze.', { name: target.name }) });
}

// A party's id from a request.
function partyIdOf(body) {
  if (!Number.isInteger(body.partyId) || body.partyId < 1) throw new ApiError(400, 'invalid_party', 'Nie ma takiego przymierza.');
  return body.partyId;
}

// POST /api/party/accept { partyId }: joins the party that invited this
// character, while it has a place and the character's class level fits with
// every member; the character's other invitations go.
export async function acceptPartyInvite(context) {
  const { player } = await requirePartyPlayer(context);
  const db = context.env.DB;
  const body = await readJson(context.request);
  const invite = await db.prepare('SELECT party_id FROM party_invites WHERE party_id = ? AND character_id = ?').bind(partyIdOf(body), player.row.id).first();
  if (!invite) throw new ApiError(404, 'no_invite', 'Tego zaproszenia już nie ma.');
  if (await partyOf(db, player.row.id)) throw new ApiError(409, 'in_party', 'Najpierw opuść swoje przymierze.');
  // Not into a party with another of the player's characters, played or set
  // aside: a party is of characters of different players (1.11.2026). Said
  // only to the player, so the inviting one learns nothing of its
  // characters.
  const own = await db
    .prepare('SELECT c.name FROM party_members m JOIN characters c ON c.id = m.character_id WHERE m.party_id = ? AND c.user_id = ? AND c.id != ?')
    .bind(invite.party_id, player.row.user_id, player.row.id)
    .first();
  if (own) throw new ApiError(409, 'own_in_party', `W tym przymierzu jest już Twoja postać ${own.name}. Przymierze tworzą postacie różnych graczy.`);
  // Joins only while the party has a place and every member's class level
  // fits with the character's (the class levels that fit with it: from to
  // to, partyRange of its own), both in the same statement, so two
  // invitations accepted at once join one party.
  const fitting = partyRange([player.row.class_level], content());
  let joined;
  try {
    joined = await db
      .prepare(
        `INSERT INTO party_members (character_id, party_id, joined_at)
         SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM parties WHERE id = ?) AND (SELECT COUNT(*) FROM party_members WHERE party_id = ?) < ?
           AND NOT EXISTS (SELECT 1 FROM party_members m JOIN characters c ON c.id = m.character_id WHERE m.party_id = ? AND (c.class_level < ? OR c.class_level > ?))`,
      )
      .bind(player.row.id, invite.party_id, context.now, invite.party_id, invite.party_id, size(), invite.party_id, fitting.from, fitting.to)
      .run();
  } catch {
    throw new ApiError(409, 'in_party', 'Najpierw opuść swoje przymierze.');
  }
  await db.prepare('DELETE FROM party_invites WHERE character_id = ? AND (party_id = ? OR ? = 1)').bind(player.row.id, invite.party_id, joined.meta.changes).run();
  if (joined.meta.changes !== 1) {
    const levels = await classLevels(db, invite.party_id);
    const gap = levels.length > 0 && levels.length < size() && levelGap(null, player.row.class_level, levels);
    throw gap || new ApiError(409, 'full', 'To przymierze jest już pełne albo go nie ma.');
  }
  return answer(db, player.row.id, context.now, { text: t('Jesteś w przymierzu. Gdy wyruszysz na wyprawę, pójdą z Tobą echa sprzymierzeńców.') });
}

// POST /api/party/decline { partyId }
export async function declinePartyInvite(context) {
  const { player } = await requirePartyPlayer(context);
  const db = context.env.DB;
  const body = await readJson(context.request);
  await db.prepare('DELETE FROM party_invites WHERE party_id = ? AND character_id = ?').bind(partyIdOf(body), player.row.id).run();
  return answer(db, player.row.id, context.now);
}

// The messages of the parties gone, in their chat (chat.js, "party:<id>",
// read by its index as the channels from "party:" up to "party;"), but
// those reported and not decided yet, which wait for the moderation.
const PARTY_GONE = "channel >= 'party:' AND channel < 'party;' AND substr(channel, 7) NOT IN (SELECT CAST(id AS TEXT) FROM parties)";
const UNREPORTED = 'id NOT IN (SELECT message_id FROM chat_reports WHERE closed_at IS NULL)';

// The statements that take characters out of their parties (`characters`:
// SQL for their ids, with `binds`): a founder's role goes to the member who
// joined first after it, and a party left empty goes with its invitations
// and its chat's messages. Also for a deleted account (accounts.js).
export function partyRemoval(db, characters, binds) {
  return [
    db.prepare(`DELETE FROM party_members WHERE character_id IN (${characters})`).bind(...binds),
    db.prepare(`DELETE FROM party_invites WHERE character_id IN (${characters}) OR invited_by IN (${characters})`).bind(...binds, ...binds),
    db.prepare(
      `UPDATE parties SET leader_id = (SELECT character_id FROM party_members WHERE party_id = parties.id ORDER BY joined_at, character_id LIMIT 1)
       WHERE leader_id NOT IN (SELECT character_id FROM party_members WHERE party_id = parties.id) AND EXISTS (SELECT 1 FROM party_members WHERE party_id = parties.id)`,
    ),
    db.prepare('DELETE FROM party_invites WHERE party_id NOT IN (SELECT party_id FROM party_members)'),
    db.prepare('DELETE FROM parties WHERE id NOT IN (SELECT party_id FROM party_members)'),
    db.prepare(`DELETE FROM chat_reports WHERE message_id IN (SELECT id FROM chat_messages WHERE ${PARTY_GONE} AND ${UNREPORTED})`),
    db.prepare(`DELETE FROM chat_mentions WHERE message_id IN (SELECT id FROM chat_messages WHERE ${PARTY_GONE} AND ${UNREPORTED})`),
    db.prepare(`DELETE FROM chat_messages WHERE ${PARTY_GONE} AND ${UNREPORTED}`),
  ];
}

const leaveStatements = (db, characterId) => partyRemoval(db, '?', [characterId]);

// POST /api/party/leave: the character leaves (the author: "1 członek
// wychodzić z nich jak stwierdzi ze potrzebuje Profesje robić"; the
// professions need no leaving since 1.11.2026, and since 1.12.2026 nothing
// a member does keeps the others home). An exploration already under way
// goes on as it began.
export async function leaveParty(context) {
  const { player } = await requirePartyPlayer(context);
  const db = context.env.DB;
  if (!(await partyOf(db, player.row.id))) throw new ApiError(409, 'no_party', 'Nie jesteś w przymierzu.');
  await db.batch(leaveStatements(db, player.row.id));
  return answer(db, player.row.id, context.now, { text: t('Opuszczasz przymierze.') });
}

// POST /api/party/kick { characterId }: the founder sends a member out.
export async function kickFromParty(context) {
  const { player } = await requirePartyPlayer(context);
  const db = context.env.DB;
  const body = await readJson(context.request);
  const party = await partyOf(db, player.row.id);
  if (!party || party.leaderId !== player.row.id) throw new ApiError(403, 'not_leader', 'Z przymierza usuwa jego założyciel.');
  const id = Number(body.characterId);
  if (id === player.row.id || !party.memberIds.includes(id)) throw new ApiError(404, 'no_member', 'Tej postaci nie ma w przymierzu.');
  await db.batch(leaveStatements(db, id));
  return answer(db, player.row.id, context.now);
}

// POST /api/party/lead { characterId }: the founder hands its role to
// another member and stays in the party as an ordinary one (the author,
// 20.11.2026: „Dodaj też opcje przekazania pozycji lidera w drużynie”; the
// role is the founder's since 1.12.2026, 1285): inviting, taking back
// invitations and removing members go with it; the invitations already
// sent stay the party's. One write, holding only while the one asking is
// still the founder and the one named is still in the party, so of two
// hand-overs at once (a double tap, two cards) one saves and the other
// hears that the party changed. The party's chat has no lines of the
// System, so none is written.
export async function handPartyLead(context) {
  const { player } = await requirePartyPlayer(context);
  const db = context.env.DB;
  const body = await readJson(context.request);
  const { texts } = content().community.party;
  const party = await partyOf(db, player.row.id);
  if (!party || party.leaderId !== player.row.id) throw new ApiError(403, 'not_leader', texts.notLeader);
  const id = Number(body.characterId);
  if (id === player.row.id) throw new ApiError(400, 'self', texts.self);
  if (!party.memberIds.includes(id)) throw new ApiError(404, 'no_member', 'Tej postaci nie ma w przymierzu.');
  await atomically(
    db,
    [
      assertion(db, '(SELECT leader_id FROM parties WHERE id = ?) = ? AND EXISTS (SELECT 1 FROM party_members WHERE party_id = ? AND character_id = ?)', [party.id, player.row.id, party.id, id]),
      db.prepare('UPDATE parties SET leader_id = ? WHERE id = ? AND leader_id = ?').bind(id, party.id, player.row.id),
    ],
    partyChanged,
  );
  const view = await partyView(db, player.row.id, context.now);
  const heir = view.party?.members.find((member) => member.id === id);
  return json({ ...view, text: texts.led.replace('{name}', heir?.name ?? '') });
}

// POST /api/party/cancel { characterId }: the founder takes back an
// invitation.
export async function cancelPartyInvite(context) {
  const { player } = await requirePartyPlayer(context);
  const db = context.env.DB;
  const body = await readJson(context.request);
  const party = await partyOf(db, player.row.id);
  if (!party || party.leaderId !== player.row.id) throw new ApiError(403, 'not_leader', 'Zaproszenia cofa założyciel.');
  await db.prepare('DELETE FROM party_invites WHERE party_id = ? AND character_id = ?').bind(party.id, Number(body.characterId)).run();
  return answer(db, player.row.id, context.now);
}

// The other members of a character's party, as they are now, and of them
// the copies that would go with it (`copies`: those whose class level fits
// with its own, partyFits); null out of a party.
async function partyCopies(db, player) {
  const party = await partyOf(db, player.row.id);
  if (!party) return null;
  const others = (await Promise.all(party.memberIds.filter((id) => id !== player.row.id).map((id) => loadCharacter(db, id)))).filter(Boolean);
  const copies = others.filter((other) => partyFits(player.row.class_level, other.row.class_level, content()));
  return { party, others, copies };
}

// The copies of a Drużyna's trip as it would go now, for the threat of the
// trip (hunts.js: huntOptions; gracz (poz. 95), 24.11.2026: „żeby system
// przeliczał ryzyko wyprawy dla drużyny razem z innymi graczami w
// drużynie”): for any member, each copy with its character and its gear, at
// full HP and without potions, as it would set out (partyHunt). Null
// without a copy to take, and the threat is the character's own.
export async function threatCrew(db, player) {
  const found = await partyCopies(db, player);
  if (!found || found.copies.length === 0) return null;
  return found.copies.map((member) => ({
    id: member.row.id,
    name: member.row.name,
    character: engineCharacter(member.row),
    equipped: equippedItems(member),
    hpShare: 1,
    potions: {},
    // For what the trip takes of it at the place (its trophies, hunts.js).
    member,
  }));
}

// A boon as kept (characters.party_boon, party-events.js): its { haste,
// xp, gold } shares, or null for none, or one that does not read.
function boonOf(text) {
  try {
    const boon = JSON.parse(text ?? 'null');
    return boon && typeof boon === 'object' && !Array.isArray(boon) && Object.keys(boon).length > 0 ? boon : null;
  } catch {
    return null;
  }
}

// What one brings into the trip's fights: the one who sets out as it is
// now, with its HP; a copy (`copy`) at full HP, without potions or
// strengthening potions, with its trophies for the place's creatures
// (`ids`), as its own exploration would take them.
function snapshot(member, now, { copy = false, ids = [] } = {}) {
  const { hp, maxHp } = currentHp(member, now);
  return {
    id: member.row.id,
    name: member.row.name,
    character: engineCharacter(member.row),
    equipped: equippedItems(member),
    hp: copy ? maxHp : hp,
    ...(copy && { copy: true, windows: {}, trophies: trophiesFor(member, now, ids) }),
  };
}

// The stage of the Stajnia's mount of a character's row (327 A).
const mountOfRow = (row) => (settlementOn() ? mountStage(JSON.parse(row.settlement ?? '{}'), content()) : 0);

// POST /api/party/hunt { areaId, minutes, ... as "Wyrusz" }: a member, any
// of them, sets out with the copies of the others whose class levels fit
// with its own (partyFits), made now (1286): one exploration of its own,
// its choices, potions, meal, mount and challenge (a Trudna or a Piekielna
// wyprawa: `hard`, `hell`) its own as on a "Wyrusz" alone, written in one
// batch with the trip's crew. The copies go wherever it goes: only its own
// places and lengths count. Without a copy to take, nothing goes (the
// answer says so): the "Wyrusz" alone is the Walka's other choice.
export async function partyHunt(context) {
  const { session, player } = await requireIdlePlayer(context);
  requireUnlocked(player.row);
  const db = context.env.DB;
  const now = context.now;
  const body = await readJson(context.request);
  const out = await setOut(db, player, body, now);
  return json(
    {
      character: characterView(await loadPlayer(db, session.userId), now),
      ...(await partyView(db, player.row.id, now)),
      ...out,
    },
    201,
  );
}

// A Szybkie or a Błyskawiczne polowanie with the echoes of the character's
// Przymierze (hunts.js: quickHunt; the author, 4.12.2026: „Powinny byc
// szybkie/blyskawiczne ze sprzymierzeńcami”, after gracz (poz. 261) asked):
// set out as partyHunt sets out, over as it starts (`quick`, `flash`), its
// count in the start's batch (`also`). Gives { went, left } as setOut.
export async function quickTrip(db, player, body, now, { flash = false, also = [] } = {}) {
  requireUnlocked(player.row);
  return setOut(db, player, body, now, { quick: true, flash, also });
}

// The trip's start and crew in one batch. Gives { went, left } for the
// answer: the copies that went, and the members whose copies stayed home.
// `quick`, `flash`, `also`: a Szybkie or a Błyskawiczne polowanie
// (quickTrip).
async function setOut(db, player, body, now, { quick = false, flash = false, also = [] } = {}) {
  const found = await partyCopies(db, player);
  if (!found) throw new ApiError(409, 'no_party', 'Nie masz przymierza.');
  const { party, others, copies } = found;
  if (copies.length === 0) {
    throw new ApiError(409, 'nobody_fits', 'Nikt z przymierza nie pasuje teraz do Ciebie poziomem klasy, więc nie pójdzie z Tobą żadne echo. Wybierz w Walce wyprawę bez przymierza.');
  }
  const area = typeof body.areaId === 'string' ? areaFor(body.areaId, player.row.level, content()) : undefined;
  if (!area) throw new ApiError(400, 'invalid_area', 'Wybierz miejsce wyprawy.');
  // The trip's challenge, the Piekielna when both boxes come, as on a
  // "Wyrusz" alone (beginHunt checks it).
  const mode = body.hell === true ? 'hell' : body.hard === true ? 'hard' : null;
  // The boon of a party event of a trip before (party-events.js), the
  // character's own since 1.12.2026 (characters.party_boon): this trip's,
  // taken in the start's batch only as it was read, so no boon goes on two
  // trips. Its haste shortens the wait, as a mount does; its XP and gold go
  // with the trip (`boon`) to the claim (hunts.js). A Szybkie or a
  // Błyskawiczne polowanie leaves it for the next "Wyrusz": no wait to
  // shorten.
  const kept = quick ? null : (player.row.party_boon ?? null);
  const boon = boonOf(kept);
  const takeBoon = kept
    ? [assertion(db, '(SELECT party_boon FROM characters WHERE id = ?) IS ?', [player.row.id, kept]), db.prepare('UPDATE characters SET party_boon = NULL WHERE id = ?').bind(player.row.id)]
    : [];
  const ids = areaDangers(area, content()).map((danger) => danger.monsterId);
  // `trip` marks the trip, `copies` that the others went as copies: the
  // exploration is its own, claimed and skipped alone (trips.js).
  const names = [player.row.name, ...copies.map((member) => member.row.name)];
  const crewBase = { id: party.id, leader: player.row.name, names, trip: now, copies: true };
  // The start as a "Wyrusz" alone makes it, with its own mount, not
  // written yet: below, in one batch with the trip's crew.
  const setup = await beginHunt(db, player, body, now, { party: crewBase, mount: mountOfRow(player.row), haste: boon?.haste ?? 0, also: [...takeBoon, ...also], defer: true, quick, flash });
  const own = snapshot(player, now);
  const seed = toHex(crypto.getRandomValues(new Uint8Array(16)));
  // The wanted target the trip seeks (tripWanted): the poster in hand of
  // the one who set out, for this place.
  const target = tripWanted([setup.wanted], seed);
  const crew = {
    ...crewBase,
    // How each looks on the way, for the Walka scene (640 A; cosmetics.js):
    // the copies walk beside the character.
    looks: [player, ...copies].map((member) => ({ id: member.row.id, name: member.row.name, ...wayLook(member.row) })),
    seed,
    // The trip as it set out (trips.js): the one who set out first, with
    // what it brought and what its mount gives in the fights, then the
    // copies, who fight as they are: a mount helps its rider alone.
    roster: [
      { ...own, ...(setup.riding && { character: { ...own.character, riding: setup.riding } }), windows: setup.windows, trophies: setup.trophies, potions: setup.taken, healBelow: setup.healBelow },
      ...copies.map((member) => snapshot(member, now, { copy: true, ids })),
    ],
    encounter: {
      avoidRare: setup.avoidRare,
      seekRare: setup.seekRare,
      rumor: setup.rumor,
      // Its Bractwo Łowców: the trip's elite and champion (591 B).
      ...(setup.rareMore > 0 && { rareMore: setup.rareMore }),
      tracked: setup.tracked,
      unknown: setup.unknown,
      met: JSON.parse(player.row.met ?? '[]'),
      ...(target && { wanted: target }),
    },
    // The boon it set out with (party-events.js).
    ...(boon && { boon }),
    // A Trudna wyprawa ({ hard: true }) or a Piekielna ({ hell: true }), as
    // its start keeps it too (hunts.js: finishHunt).
    ...(mode && { [mode]: true }),
  };
  const other = Boolean(setup.wanted) && !wantedTarget(setup.wanted, target);
  const set = "json_set(options, '$.party', json(?))";
  // Wieści z wyprawy (1581 A): the trip simulated as it sets out, its crew
  // with it, as the activity's row holds it once written (hunts.js:
  // runAtStart), a Szybkie or a Błyskawiczne polowanie too.
  const started = JSON.parse(setup.draft.options);
  if (other) delete started.wanted;
  const draft = { ...setup.draft, options: JSON.stringify({ ...started, party: crew }) };
  const run = await runAtStart(db, player, draft);
  try {
    await db.batch([
      ...setup.statements,
      db
        // Its own start: a Szybkie or a Błyskawiczne polowanie began
        // `minutes` ago (beginHunt).
        .prepare(`UPDATE activities SET options = ${other ? `json_remove(${set}, '$.wanted')` : set} WHERE character_id = ? AND kind = 'hunt' AND started_at = ?`)
        .bind(JSON.stringify(crew), player.row.id, setup.startsAt),
      runStatement(db, player.row.id, setup.draft.seed, run),
      // Where a Najeźdźca may come for it (invasions.js).
      ...riftTrip(db, player, draft, run),
    ]);
  } catch (error) {
    // The character or its boon changed since read, or an exploration began
    // meanwhile.
    if (raced(error)) throw characterChanged();
    if (String(error?.message).includes('constraint')) throw new ApiError(409, 'busy', 'Postać jest już na wyprawie.');
    throw error;
  }
  return {
    went: copies.map((member) => member.row.name),
    left: others.filter((member) => !copies.includes(member)).map((member) => member.row.name),
  };
}

// The question how many party invitations wait for a character, for the light
// on the Społeczność tab (chat.js).
export const partyNews = (db, characterId) => db.prepare('SELECT COUNT(*) AS count FROM party_invites WHERE character_id = ?').bind(characterId);
