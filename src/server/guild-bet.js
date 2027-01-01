// The guild's weekly bet with the Czart in its Kącina, where GUILD_BET is on (the engine's
// guild-bet.js has the rules, data/guilds.json `bet` the numbers and the words;
// src/client/guild-bet.js the page; DECISIONS.md, „Zakład z Czartem”).
//
// A guild has one bet a week (guild_bets). On Monday the contract its members voted for is
// laid on the table, and until Thursday's midnight whoever wants signs it and stakes gold,
// which leaves the purse in the batch that writes the signature (guild_bet_signers). On
// Friday the bet begins: the server draws its catch, and not before, so that no answer could
// tell it sooner (this code is public, and so is everything the draw is made from but the
// number drawn). Fewer signatures than `least`, and every stake goes back. On Monday it is
// won or lost, and the winners claim their gold whenever they like. All week the members vote
// for the contract of the week to come (guild_bet_votes).
//
// What is due comes with the first look at the guild's bet, at its page or at what waits in
// the guild (guild-todo.js), or with the cron, whichever is first, and once: each change of a
// bet's state is one batch headed by the state it was read in (atomic.js). What the signers
// do counts in the batch of the deed itself (betProgress, called by trialProgress in
// guild-trials.js), by the moment the deed is claimed.
//
// A signature is its character's, not its membership's: one that leaves the guild keeps its
// bet and its gold to claim. A guild that ends before its bet begins gives the stakes back
// (betsOfGoneGuilds, guilds.js); one that ends later changes nothing, or its members would
// leave together on Sunday rather than lose. A character that is gone leaves the part it took on
// (betsLeft, characters.js and accounts.js). The Sława of a bet won goes to the week that
// has just begun, as the one before is written down by then (guild-fame.js).

import {
  betAhead,
  betCatchText,
  betCatches,
  betChosen,
  betContract,
  betCounted,
  betDone,
  betGains,
  betOffers,
  betPayout,
  betStakeAllowed,
  betStakeMost,
  betStart,
  betVotes,
  betWeek,
  countedForm,
  professionUnlockLevel,
} from '../engine/index.js';
import { atOnce } from './at-once.js';
import { assertion, atomically, raced } from './atomic.js';
import { characterView, loadPlayer } from './characters.js';
import { content } from './content.js';
import { arenaOn, guildBetOn, professionsOn } from './features.js';
import { chronicle } from './guild-chronicle.js';
import { lookOf } from './guild-map.js';
import { guildPlayer, requireMember } from './guild-trials.js';
import { ApiError, json, readJson } from './http.js';
import { language, numberText } from './i18n.js';
import { rowLevels, rowUnlocked } from './kept.js';

const DAY = 24 * 3600000;
// How many guilds' bets one run of the cron brings up to date of each kind, and how often a
// look reads again what another request has just changed.
const AT_ONCE = 25;
const TRIES = 3;

const rules = () => content().guilds.bet;
const words = () => rules().texts;
const errors = () => words().errors;
// The Kącina's own refusals: no Społeczność yet, no guild, something changed.
const shrine = () => content().guilds.shrine;
const shrineErrors = () => shrine().texts.errors;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
const refused = (code, text, status = 409) => new ApiError(status, code, text);
const changed = () => refused('changed', shrineErrors().changed);

// --- The deeds --------------------------------------------------------------------

// Those of the game as it is here: one may need the Arena, or a profession.
const deedsHere = () =>
  rules()
    .deeds.filter(({ requires }) => !requires || (requires === 'arena' ? arenaOn() : professionsOn()))
    .map(({ id }) => id);

// The level from which a character may sign a contract of the deed, or null where it may.
function lockedTill({ requires }, row) {
  const profession = content().professionsById[requires];
  if (profession) return row.level < professionUnlockLevel(profession, content()) ? professionUnlockLevel(profession, content()) : null;
  return !requires || rowUnlocked(requires, row) ? null : content().unlocksById[requires].level;
}

/**
 * The statement that counts what an action brings to the bet its character has signed
 * (betGains in the engine), for the batch of the action itself, so both land together; none
 * outside Friday, Saturday and Sunday. It asks nothing: the signature knows its deed. The
 * batch has to be headed by an assertion of the action's own, as that of every deed a bet
 * counts is, so two taps at once count once.
 */
export function betProgress(db, characterId, progress, now) {
  const brought = guildBetOn() ? betGains(progress, now, content()) : null;
  if (!brought) return [];
  const { gains, ...how } = brought;
  const gain = "json_extract(?1, '$.' || deed)";
  return [
    db
      .prepare(
        `UPDATE guild_bet_signers SET total = total + ${gain}, sunday = sunday + ?4 * ${gain}, evening = evening + ?5 * ${gain}, hard = hard + ?6 * ${gain}, hell = hell + ?7 * ${gain}
         WHERE character_id = ?2 AND week = ?3 AND settled_at IS NULL AND ${gain} > 0`,
      )
      .bind(JSON.stringify(gains), characterId, betWeek(now, content()).key, ...['sunday', 'evening', 'hard', 'hell'].map((name) => (how[name] ? 1 : 0))),
  ];
}

// --- What comes by itself ------------------------------------------------------------

// A number from 0 to 1 that nothing else tells.
const roll = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

const due = (bet, now) => (bet.state === 'open' && bet.starts_at <= now) || (bet.state === 'running' && bet.ends_at <= now);

// The statements that give back every stake still on the table of the bets `which` (SQL for
// their ids, with `binds`): a character that has signed more than one of them gets them all.
const stakesBack = (db, which, binds, now) => {
  const stakes = `guild_bet_signers s WHERE s.settled_at IS NULL AND s.bet_id IN (${which})`;
  return [
    db
      .prepare(
        `UPDATE characters SET gold = gold + (SELECT SUM(s.stake) FROM ${stakes} AND s.character_id = characters.id), version = version + 1
         WHERE id IN (SELECT s.character_id FROM ${stakes})`,
      )
      .bind(...binds, ...binds),
    db.prepare(`UPDATE guild_bet_signers SET settled_at = ? WHERE settled_at IS NULL AND bet_id IN (${which})`).bind(now, ...binds),
  ];
};

// Friday: the bet begins with its catch and its goal, or, with too few signatures, the
// stakes go back. So they do where its days went by without it (the module switched off
// meanwhile) or where the data has the contract no more.
async function begin(db, bet, now) {
  const { results: signers } = await db
    .prepare('SELECT c.level, c.class_level, c.prefs FROM guild_bet_signers s LEFT JOIN characters c ON c.id = s.character_id WHERE s.bet_id = ?')
    .bind(bet.id)
    .all();
  const asRead = assertion(db, "EXISTS (SELECT 1 FROM guild_bets WHERE id = ?1 AND state = 'open') AND (SELECT COUNT(*) FROM guild_bet_signers WHERE bet_id = ?1) = ?2", [bet.id, signers.length]);
  const contract = betContract(bet.contract, content());
  if (!contract || signers.length < rules().least || now >= bet.ends_at) {
    return db.batch([asRead, ...stakesBack(db, '?', [bet.id], now), db.prepare("UPDATE guild_bets SET state = 'void', ended_at = ? WHERE id = ?").bind(now, bet.id)]);
  }
  const { goal, ...terms } = betStart({ ...contract, part: bet.part }, signers.map(rowLevels), roll(), content());
  return db.batch([
    asRead,
    db.prepare("UPDATE guild_bets SET state = 'running', began_at = ?, goal = ?, catch = ?, toll = ?, cap = ? WHERE id = ?").bind(now, goal, terms.catch, terms.toll, terms.cap, bet.id),
    ...(terms.catch ? [chronicle(db, bet.guild_id, 'betCatch', { bet: { contract: bet.contract, ...terms } }, now, { once: `bet:${bet.id}:catch` })] : []),
  ]);
}

// Monday: won or lost, by all that the signers have done as it is read here.
async function finish(db, bet, now) {
  const { results: signers } = await db.prepare('SELECT total, sunday, evening, hard, hell FROM guild_bet_signers WHERE bet_id = ?').bind(bet.id).all();
  const { done, doers } = betDone(signers, bet);
  const won = done >= bet.goal;
  const fame = won ? doers * (betContract(bet.contract, content())?.fame ?? 0) : 0;
  await db.batch([
    assertion(db, "EXISTS (SELECT 1 FROM guild_bets WHERE id = ?1 AND state = 'running') AND (SELECT COALESCE(SUM(total), 0) FROM guild_bet_signers WHERE bet_id = ?1) = ?2", [
      bet.id,
      signers.reduce((sum, one) => sum + one.total, 0),
    ]),
    db.prepare('UPDATE guild_bets SET state = ?, ended_at = ?, done = ?, fame = ?, fame_week = ? WHERE id = ?').bind(won ? 'won' : 'lost', now, done, fame, betWeek(now, content()).key, bet.id),
    chronicle(db, bet.guild_id, won ? 'betWon' : 'betLost', { bet: { contract: bet.contract } }, now, { once: `bet:${bet.id}:end` }),
  ]);
}

// What is due to a bet; done by another request meanwhile, it is as well done.
async function settle(db, bet, now) {
  try {
    await (bet.state === 'open' ? begin : finish)(db, bet, now);
  } catch (error) {
    if (!raced(error)) throw error;
  }
}

// The votes for the contract of `week`: those of the guild's members of now, so one that has
// left decides nothing any more.
const votesFor = (db, guildId, week) =>
  db
    .prepare('SELECT v.character_id, v.contract FROM guild_bet_votes v JOIN guild_members m ON m.character_id = v.character_id AND m.guild_id = v.guild_id WHERE v.guild_id = ? AND v.week = ?')
    .bind(guildId, week);

// The contract of the week laid on a guild's table: the one the last week's vote chose. With
// it go the bets that nobody needs any more, of every guild: those that ended before the last
// week, whose Sława is written down by now, but for the ones won with gold still to claim.
async function lay(db, guildId, week, now) {
  const { results: votes } = await votesFor(db, guildId, week.key).all();
  const offers = betOffers(guildId, week.key, deedsHere(), content());
  const contract = betContract(betChosen(votes.map((vote) => vote.contract), offers), content());
  await db.batch([
    db
      .prepare('INSERT OR IGNORE INTO guild_bets (guild_id, week, contract, part, bonus, starts_at, ends_at) SELECT id, ?, ?, ?, ?, ?, ? FROM guilds WHERE id = ?')
      .bind(week.key, contract.id, contract.part, contract.bonus, week.betsAt, week.endsAt, guildId),
    db.prepare('DELETE FROM guild_bet_votes WHERE week < ?').bind(week.key),
    db
      .prepare(
        `DELETE FROM guild_bets WHERE COALESCE(fame_week, week) < ? AND (state IN ('lost', 'void')
           OR (state = 'won' AND NOT EXISTS (SELECT 1 FROM guild_bet_signers s WHERE s.bet_id = guild_bets.id AND s.settled_at IS NULL AND s.character_id IS NOT NULL)))`,
      )
      .bind(week.previous),
  ]);
}

/** The cron's part (index.js, every minute): what is due to the guilds' bets, and the week's contracts. */
export async function settleBets(db, now) {
  if (!guildBetOn()) return;
  const week = betWeek(now, content());
  const { results: late } = await db
    .prepare("SELECT * FROM guild_bets WHERE (state = 'running' AND ends_at <= ?1) OR (state = 'open' AND starts_at <= ?1) ORDER BY ends_at, id LIMIT ?2")
    .bind(now, AT_ONCE)
    .all();
  for (const bet of late) await settle(db, bet, now).catch((error) => console.error(error));
  if (week.betting) return;
  const { results: without } = await db.prepare('SELECT g.id FROM guilds g WHERE NOT EXISTS (SELECT 1 FROM guild_bets b WHERE b.guild_id = g.id AND b.week = ?) LIMIT ?').bind(week.key, AT_ONCE).all();
  for (const guild of without) await lay(db, guild.id, week, now).catch((error) => console.error(error));
}

/**
 * The statements that close the bets of the guilds just gone, in the batch that takes their
 * last members out (guildRemoval, guilds.js): the stakes of a bet that has not begun yet go
 * back. One that has goes on without its guild to its end, and one won waits for its winners.
 */
export function betsOfGoneGuilds(db, now) {
  const gone = "SELECT id FROM guild_bets WHERE guild_id NOT IN (SELECT guild_id FROM guild_members) AND state = 'open' AND ends_at > ?";
  return [
    ...stakesBack(db, gone, [now], now),
    db.prepare(`DELETE FROM guild_bets WHERE id IN (${gone})`).bind(now),
    db.prepare('DELETE FROM guild_bet_votes WHERE guild_id NOT IN (SELECT guild_id FROM guild_members)'),
  ];
}

/**
 * The statement for characters about to go for good (`characters`: SQL for their ids, with
 * `binds`), before guildRemoval: a signature of a bet not begun yet goes with its part. Any
 * other stays with nobody's name once its character is gone (the migration's SET NULL): what
 * it did still counts, and the goal does not change.
 */
export const betsLeft = (db, characters, binds) =>
  db.prepare(`DELETE FROM guild_bet_signers WHERE character_id IN (${characters}) AND bet_id IN (SELECT id FROM guild_bets WHERE state = 'open')`).bind(...binds);

// --- Reading --------------------------------------------------------------------------

// The guild's bet of this week, and the character's own, in whatever guild it signed them:
// of this week and the last one, and any older with its gold still in it; with the last week
// it opened the page in. What is due is done first, and read anew. `more(week)`: other
// questions asked along.
async function read(db, characterId, guildId, now, more = () => ({})) {
  const week = betWeek(now, content());
  for (let turn = 1; ; turn += 1) {
    const found = await atOnce(db, {
      guildBet: guildId && db.prepare('SELECT * FROM guild_bets WHERE guild_id = ? AND week = ?').bind(guildId, week.key),
      own: db
        .prepare(
          `SELECT b.*, s.id AS signature, s.stake, s.total, s.sunday, s.evening, s.hard, s.hell, s.seen_at, s.settled_at FROM guild_bet_signers s JOIN guild_bets b ON b.id = s.bet_id
           WHERE s.character_id = ? AND (b.week >= ? OR (b.state <> 'lost' AND s.settled_at IS NULL)) ORDER BY b.week DESC`,
        )
        .bind(characterId, week.previous),
      look: db.prepare('SELECT week FROM guild_bet_looks WHERE character_id = ?').bind(characterId),
      ...more(week),
    });
    const late = [...new Map([...found.guildBet, ...found.own].filter((bet) => due(bet, now)).map((bet) => [bet.id, bet])).values()];
    const missing = Boolean(guildId) && !week.betting && found.guildBet.length === 0;
    if ((late.length === 0 && !missing) || turn > TRIES) return { ...found, week };
    for (const bet of late) await settle(db, bet, now);
    if (missing) await lay(db, guildId, week, now);
  }
}

const toClaim = (bet) => bet.state === 'won' && bet.settled_at === null;
const unseen = (bet) => bet.state === 'running' && bet.catch !== null && bet.seen_at === null;

/**
 * Whether something of the bet waits for the character, for the dot on the Kącina
 * (guild-todo.js): gold to claim, the catch of a bet it has signed until it has seen it, and
 * the week's contract until it has opened the page that week.
 */
export async function betTodo(db, row, guildId, now) {
  if (!guildBetOn()) return false;
  const { guildBet, own, look, week } = await read(db, row.id, guildId, now);
  return own.some(toClaim) || own.some(unseen) || (guildBet.length > 0 && look[0]?.week !== week.key);
}

/** Whether a character outside a guild has a bet to come back to (guilds.js): one going on, or gold to claim. */
export async function betOutside(db, characterId) {
  if (!guildBetOn()) return false;
  const found = await db
    .prepare("SELECT 1 AS found FROM guild_bet_signers s JOIN guild_bets b ON b.id = s.bet_id WHERE s.character_id = ? AND (b.state IN ('open', 'running') OR (b.state = 'won' AND s.settled_at IS NULL)) LIMIT 1")
    .bind(characterId)
    .first();
  return Boolean(found);
}

// --- The page ---------------------------------------------------------------------------

// „1312”, „24”: so many pieces as the players read them, whole hours for minutes.
const shownAs = (count, { unit = 1 }, round = Math.floor) => round(count / unit);
// „1980 stworów”, „2 wygrane”; and after „z” or „Zabrakło”, which take the genitive: „42 wygranych”.
const counted = (count, { forms }) => `${numberText(count)} ${countedForm(count, forms)}`;
const ofThem = (count, { forms, one }) => `${numberText(count)} ${count === 1 ? one : forms[2]}`;

// A contract on the page: its picture, what it adds to the stake and its name. One the data no
// longer has is the bet's alone.
const contractView = (contract, bonus) => ({ name: contract?.name ?? words().title, art: contract?.art ?? 'materials/cyrograf', size: contract?.size ?? 32, bonus });

// „Od piątku do niedzieli pokonajcie razem {goal}.” with „1980 stworów”, which the page
// writes in bold; before the first signature by the part of one.
function taskView({ deed }, part, signers) {
  const text = filled(signers > 0 ? words().together : words().each, { task: deed.task });
  return { text, goal: counted(shownAs(part * Math.max(1, signers), deed), deed) };
}

// „8–10 stycznia”: a bet's days, for one won in a week long gone.
const LOCALES = { pl: 'pl-PL', en: 'en-GB' };
const daysOf = (bet) => new Intl.DateTimeFormat(LOCALES[language()] ?? LOCALES.pl, { day: 'numeric', month: 'long', timeZone: content().quests.timeZone }).formatRange(bet.starts_at, bet.ends_at - DAY / 2);

// What came of a bet the character signed.
function resultView(bet, week) {
  const texts = words();
  const contract = betContract(bet.contract, content());
  const base = { id: bet.id, state: bet.state, label: bet.week === week.previous ? texts.before : filled(texts.earlier, { days: daysOf(bet) }), title: texts[bet.state], stake: bet.stake };
  if (bet.state === 'void') return { ...base, lines: [`${texts.voidLine} ${texts.voidBack}`] };
  if (bet.state === 'lost') return { ...base, lines: contract ? [filled(texts.lostLine, { count: ofThem(shownAs(bet.goal - bet.done, contract.deed, Math.ceil), contract.deed) })] : [] };
  const pays = betPayout(bet, bet.bonus);
  return {
    ...base,
    lines: contract ? [filled(texts.wonLine, { done: filled(contract.deed.done, { count: counted(shownAs(bet.done, contract.deed), contract.deed) }), goal: numberText(shownAs(bet.goal, contract.deed)) })] : [],
    bonus: bet.bonus,
    // What the Czart adds, nothing to one that did nothing, and why.
    added: pays - bet.stake,
    idle: pays === bet.stake && contract ? filled(texts.idle, { none: contract.deed.none }) : null,
    pays,
    fame: filled(texts.fame, { fame: numberText(bet.fame) }),
  };
}

// The week's bet on the page: to sign, going on, or off. `mine`: the character's signature of
// it; `signers`: everyone's, the first to sign first.
function betView(bet, mine, signers, row, now) {
  const texts = words();
  const contract = betContract(bet.contract, content());
  const deed = contract?.deed ?? null;
  const base = {
    id: bet.id,
    state: bet.state,
    ...contractView(contract, bet.bonus),
    signatures: `${numberText(signers.length)} ${countedForm(signers.length, texts.signatures)}`,
    signed: signers.length,
    pot: signers.reduce((sum, one) => sum + one.stake, 0),
    mine: mine && { stake: mine.stake },
  };
  // So too, for as long as it takes, one whose contract the data no longer has.
  if (bet.state === 'void' || !deed) return { ...base, state: 'void', lines: [[texts.voidLine, mine?.settled_at && texts.voidBack].filter(Boolean).join(' ')] };
  const part = counted(shownAs(bet.part, deed), deed);
  const one = (signer) => ({ name: signer.name, own: signer.character_id === row.id, ...lookOf(signer) });
  const people = signers.filter((signer) => signer.character_id !== null);
  if (bet.state === 'open') {
    const till = lockedTill(deed, row);
    return {
      ...base,
      task: taskView(contract, bet.part, signers.length),
      small: betCatches(contract, content()).length > 0 ? texts.catchLater : texts.noCatch,
      faces: people.map(one),
      part,
      // To sign: the goal with its own part, and how much it may stake.
      ...(!mine && till === null && { sign: { task: taskView(contract, bet.part, signers.length + 1), least: rules().stake.least, most: betStakeMost(row.level, content()) } }),
      locked: !mine && till !== null ? filled(texts.locked, { level: till }) : null,
    };
  }
  const { done } = betDone(signers, bet);
  const catchText = betCatchText(contract, bet, content(), numberText);
  return {
    ...base,
    part,
    small: catchText ? filled(texts.small, { catch: catchText }) : texts.noCatch,
    endsAt: bet.ends_at,
    done: shownAs(done, deed),
    goal: shownAs(bet.goal, deed),
    score: filled(texts.score, { done: '{done}', goal: ofThem(shownAs(bet.goal, deed), deed) }),
    ahead: betAhead({ done, goal: bet.goal, startsAt: bet.starts_at, endsAt: bet.ends_at }, now),
    reached: done >= bet.goal,
    // The most first.
    doers: people
      .map((signer) => ({ ...one(signer), done: shownAs(betCounted(signer, bet), deed), of: shownAs(bet.part, deed) }))
      .sort((first, second) => second.done - first.done),
  };
}

// The vote for the week to come: the three offered, each with its goal for one signer, its
// votes and whether the character's own is among them; the one that leads, once anybody voted.
function voteView(guild, votes, row, week) {
  const texts = words();
  const offers = betOffers(guild.id, week.next, deedsHere(), content());
  const given = votes.map((vote) => vote.contract);
  const counts = betVotes(given, offers);
  const leading = given.some((id) => offers.includes(id)) ? betChosen(given, offers) : null;
  const mine = votes.find((vote) => vote.character_id === row.id)?.contract ?? null;
  return {
    week: week.next,
    offers: offers.map((id) => {
      const contract = betContract(id, content());
      const { deed, part } = contract;
      return {
        id,
        ...contractView(contract, contract.bonus),
        // „38 godzin wypraw”: a card has no sentence round it.
        goal: filled(deed.card ?? '{count}', { count: counted(shownAs(part, deed), deed) }),
        small: betCatches(contract, content()).length > 0 ? texts.withCatch : texts.noCatch,
        votes: `${numberText(counts.get(id))} ${countedForm(counts.get(id), texts.voteForms)}`,
        mine: id === mine,
        leading: id === leading,
      };
    }),
    line: leading ? filled(texts.leading, { name: betContract(leading, content()).name }) : texts.noVotes,
  };
}

// What the Czart says: first of gold that waits, then of the bet just over while nothing new
// is signed, then of the one on the table.
function saidBy(results, bet) {
  const says = rules().says;
  if (results.length > 0) return says[results.find((one) => one.state === 'won') ? 'won' : results[0].state];
  if (bet.state === 'void' || bet.state === 'none') return says[bet.state];
  if (bet.state === 'open') return bet.mine ? says.signed : bet.signed > 0 ? says.open : says.nobody;
  if (bet.catchNew) return says.catch;
  return bet.reached ? says.reached : bet.ahead ? says.ahead : says.behind;
}

// The page (`view`) of a character, in a guild or out of one, and what was read for it. Who
// has signed this week sees that bet, wherever it is a member now; the others their guild's.
async function pageOf(db, player, guild, now) {
  const { row } = player;
  const guildId = guild?.id ?? null;
  const found = await read(db, row.id, guildId, now, (week) => ({
    votes: guildId && votesFor(db, guildId, week.next),
    signers: db
      .prepare(
        `SELECT s.character_id, s.stake, s.total, s.sunday, s.evening, s.hard, s.hell, c.name, c.class_id, c.appearance, c.skin, c.evolution, c.cosmetics
         FROM guild_bet_signers s LEFT JOIN characters c ON c.id = s.character_id
         WHERE s.bet_id = COALESCE((SELECT bet_id FROM guild_bet_signers WHERE character_id = ?1 AND week = ?2), (SELECT id FROM guild_bets WHERE guild_id = ?3 AND week = ?2)) ORDER BY s.signed_at, s.id`,
      )
      .bind(row.id, week.key, guildId),
  }));
  const { week, own } = found;
  const mine = own.find((bet) => bet.week === week.key) ?? null;
  const shown = mine ?? found.guildBet[0] ?? null;
  // A bet lost or off hangs there until the next one is signed or begins.
  const results = own.filter((bet) => toClaim(bet) || (bet.week === week.previous && ['lost', 'void'].includes(bet.state) && !week.betting && !mine)).map((bet) => resultView(bet, week));
  const bet = shown ? { ...betView(shown, mine, found.signers, row, now), catchNew: Boolean(mine && unseen(mine)) } : guild ? { state: 'none', lines: [words().noneLine] } : null;
  const { errors: _refusals, ...texts } = words();
  const view = {
    guild: guild && { name: guild.name, tag: guild.tag },
    says: results.length > 0 || bet ? saidBy(results, bet) : null,
    // When the bet begins, or ends and the next one is on the table.
    changesAt: week.betting ? week.endsAt : week.betsAt,
    results,
    bet,
    vote: guild && voteView(guild, found.votes, row, week),
    rules: rules().rules,
    texts: { ...texts, noGuild: shrine().texts.noGuild },
  };
  return { view, found };
}

// The page opened: its week, and the catch it has just shown to one that signed.
async function looked(db, characterId, { week, look, own }, now) {
  const fresh = own.find(unseen);
  const marks = [
    look[0]?.week !== week.key && db.prepare('INSERT INTO guild_bet_looks (character_id, week) VALUES (?, ?) ON CONFLICT (character_id) DO UPDATE SET week = excluded.week').bind(characterId, week.key),
    fresh && db.prepare('UPDATE guild_bet_signers SET seen_at = ? WHERE id = ? AND seen_at IS NULL').bind(now, fresh.signature),
  ].filter(Boolean);
  if (marks.length > 0) await db.batch(marks);
}

/**
 * GET /api/guild/bet: the Czart's words, what came of the character's last bets, the week's
 * one and the vote for the next. Outside a guild a bet of its own is there still. With the
 * character where its stake has just come back, so that the page shows it in the purse.
 */
export async function getGuildBet(context) {
  const { session, player, guild, db } = await guildPlayer(context, shrineErrors());
  const { now } = context;
  const { view, found } = await pageOf(db, player, guild, now);
  await looked(db, player.row.id, found, now);
  const back = view.bet?.state === 'void' && view.bet.mine;
  return json({ ...view, ...(back && { character: characterView(await loadPlayer(db, session.userId, now), now) }) });
}

// --- Signing, voting, claiming -------------------------------------------------------------

const answer = async (context, session, guild, db, extra = {}) => {
  const after = await loadPlayer(db, session.userId, context.now);
  const { view } = await pageOf(db, after, guild, context.now);
  return json({ ...view, ...extra, character: characterView(after, context.now) });
};

/**
 * POST /api/guild/bet/sign { bet, stake }: the character signs its guild's contract of the
 * week (`bet`: the one the page shows) and its stake leaves the purse, both in one batch and
 * once a week: while it is in the guild, the bet is open and the purse holds as much. The same
 * asked again, as by a phone that lost the answer, is answered as it was the first time.
 */
export async function signGuildBet(context) {
  const { session, player, guild, db } = await requireMember(context, shrineErrors());
  const { bet: betId, stake } = await readJson(context.request);
  const { now } = context;
  const { row } = player;
  const { guildBet, own, week } = await read(db, row.id, guild.id, now);
  const [bet] = guildBet;
  const signed = (bets) => bets.find((one) => one.week === week.key);
  const again = (mine) => {
    if (mine?.id !== betId || mine.stake !== stake) throw refused('signed', errors().signed);
    return answer(context, session, guild, db);
  };
  if (signed(own)) return again(signed(own));
  if (week.betting) throw refused('closed', errors().closed);
  const contract = betContract(bet?.contract, content());
  if (!contract || bet.id !== betId || bet.state !== 'open') throw changed();
  const till = lockedTill(contract.deed, row);
  if (till !== null) throw refused('locked', filled(words().locked, { level: till }), 403);
  if (!betStakeAllowed(stake, row.level, content())) throw refused('invalid_stake', filled(errors().stake, { least: numberText(rules().stake.least), most: numberText(betStakeMost(row.level, content())) }), 400);
  if (row.gold < stake) throw refused('no_gold', errors().poor);
  try {
    await atomically(
      db,
      [
        assertion(
          db,
          `EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ?) AND EXISTS (SELECT 1 FROM guild_bets WHERE id = ? AND state = 'open')
           AND (SELECT gold FROM characters WHERE id = ?) >= ?`,
          [row.id, guild.id, bet.id, row.id, stake],
        ),
        db.prepare('INSERT INTO guild_bet_signers (bet_id, character_id, week, deed, stake, signed_at) VALUES (?, ?, ?, ?, ?, ?)').bind(bet.id, row.id, week.key, contract.deed.id, stake, now),
        db.prepare('UPDATE characters SET gold = gold - ?, version = version + 1 WHERE id = ?').bind(stake, row.id),
      ],
      changed,
    );
  } catch (error) {
    // The other of two taps at once has signed.
    if (!/UNIQUE/.test(String(error?.message ?? error))) throw error;
    return again(signed((await read(db, row.id, guild.id, now)).own));
  }
  return answer(context, session, guild, db);
}

/**
 * POST /api/guild/bet/claim { bet }: the stake with its winnings, or the stake alone for one
 * that did nothing, into the purse once; whatever guild the character is in now, or none.
 */
export async function claimGuildBet(context) {
  const { session, player, guild, db } = await guildPlayer(context, shrineErrors());
  const { bet: betId } = await readJson(context.request);
  const { now } = context;
  const { own } = await read(db, player.row.id, guild?.id ?? null, now);
  const bet = own.find((one) => one.id === betId && one.state === 'won');
  const claimed = () => refused('claimed', errors().claimed);
  if (!bet) throw refused('nothing', errors().nothing);
  if (bet.settled_at !== null) throw claimed();
  const gold = betPayout(bet, bet.bonus);
  await atomically(
    db,
    [
      assertion(db, "EXISTS (SELECT 1 FROM guild_bet_signers s JOIN guild_bets b ON b.id = s.bet_id WHERE s.id = ? AND s.character_id = ? AND s.settled_at IS NULL AND b.state = 'won')", [bet.signature, player.row.id]),
      db.prepare('UPDATE guild_bet_signers SET settled_at = ? WHERE id = ?').bind(now, bet.signature),
      db.prepare('UPDATE characters SET gold = gold + ?, version = version + 1 WHERE id = ?').bind(gold, player.row.id),
    ],
    claimed,
  );
  return answer(context, session, guild, db, { claimed: { gold, whole: gold > bet.stake } });
}

/**
 * POST /api/guild/bet/vote { contract, week }: a member's vote for the contract of the week to
 * come (`week`: that one, as the page shows it), changed as often as it likes until that week
 * begins.
 */
export async function voteGuildBet(context) {
  const { player, guild, db } = await requireMember(context, shrineErrors());
  const body = await readJson(context.request);
  const { now } = context;
  const { next } = betWeek(now, content());
  if (body.week !== undefined && body.week !== next) throw changed();
  const contract = betOffers(guild.id, next, deedsHere(), content()).includes(body.contract) ? betContract(body.contract, content()) : null;
  if (!contract) throw refused('not_offered', errors().noContract);
  await atomically(
    db,
    [
      assertion(db, 'EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ?) AND NOT EXISTS (SELECT 1 FROM guild_bets WHERE guild_id = ? AND week = ?)', [player.row.id, guild.id, guild.id, next]),
      db
        .prepare(
          `INSERT INTO guild_bet_votes (guild_id, week, character_id, contract, voted_at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (guild_id, week, character_id) DO UPDATE SET contract = excluded.contract, voted_at = excluded.voted_at`,
        )
        .bind(guild.id, next, player.row.id, contract.id, now),
    ],
    changed,
  );
  const { view } = await pageOf(db, player, guild, now);
  return json({ ...view, text: filled(words().voted, { name: contract.name }) });
}
