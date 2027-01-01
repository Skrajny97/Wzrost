// What makes an attack on the Bestia Gildii or a strażnik of the Wyprawa
// Gildii hit harder or softer (src/engine/guild-strike.js has the rules,
// data/guilds.json `classDay`, `rally` and `undercut` the numbers and the
// words), all three accepted by the author on the review page on
// 19.11.2026:
//   - the classes of the day (1197): the attacks of a character whose base
//     class has its day hit harder;
//   - the guild's rally (1199 A, guild-rally.js): the attacks of its hour;
//   - "Cios" or "Podcięcie" (1203): before each attack the player picks
//     one; a podcięcie hits half as hard and waits on its beast or strażnik
//     (`target`, "beast:<id>" or "guardian:<id>"). Those waiting add up (the
//     author, 30.12.2026): a "Cios z podcięciem" of another player's member
//     (`boosted`) uses the oldest of them at once, at most `most`, and a plain
//     "Cios" leaves them for the next; a podcięcie never helps the account
//     that made it.
// The three multiply (strikePower). strikePlan gives an attack its power
// and the statements for its batch: the podcięcia it uses, taken only while
// they are all still there (an assertion, so of two Cios at once on the same
// ones, one takes them and the other is told the guild changed meanwhile), or
// the podcięcie it leaves. The podcięcia go with their beast or strażnik: a
// new week's leave the older weeks' behind, gone at the next podcięcie.

import { classDays, classesOfDay, classOfDay, countedForm, questPeriod, strikePower, undercutsPower } from '../engine/index.js';
import { assertion } from './atomic.js';
import { content } from './content.js';
import { rallyOn, rallyView } from './guild-rally.js';
import { readJson } from './http.js';

const tuning = () => content().guilds;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const percentOf = (power) => Math.round(Math.abs(power - 1) * 100);

// What an attack's body asks for: the `kind`, "undercut" for a podcięcie,
// else a Cios, and whether that Cios uses the podcięcia waiting (`boosted`).
export const strikeChoice = (body) => ({ kind: body.kind === 'undercut' ? 'undercut' : 'strike', boosted: body.kind !== 'undercut' && body.boosted === true });

// The same of a request (a plain Cios for a page from before the choice,
// which sends no body), and at the Brama Wypraw the boss's `stage`
// (guild-gate.js).
export async function strikeAsked(request) {
  if (!(request.headers.get('Content-Type') ?? '').toLowerCase().startsWith('application/json')) return { kind: 'strike', boosted: false, stage: null };
  const body = await readJson(request);
  return { ...strikeChoice(body), stage: Number.isInteger(body.stage) ? body.stage : null };
}

// The podcięcia waiting on a target, the oldest first, with their authors'
// names: those not used yet (uses_left above 0) whose character is still the
// one that made them (a removed character's id given again takes nothing of
// it).
const waitingOn = (db, target) =>
  db
    .prepare(
      `SELECT u.id, u.character_id, u.user_id, u.uses_left, c.name FROM guild_undercuts u
       JOIN characters c ON c.id = u.character_id AND c.created_at <= u.created_at
       WHERE u.target = ? AND u.uses_left > 0 ORDER BY u.id`,
    )
    .bind(target);

// The podcięcia one Cios of a character of the account `userId` would use.
const usableBy = (waiting, userId) => waiting.filter((one) => one.user_id !== userId).slice(0, tuning().undercut.most);

// Those waiting on a target for the cards: how many, whose (by author, in the
// order of their first; `own` for the account's own), what the character's
// "Cios z podcięciem" would use and add (`boosted`, null for none), and what
// one adds.
function waitingView(waiting, userId) {
  const authors = new Map();
  for (const cut of waiting) {
    const own = cut.user_id === userId;
    const found = authors.get(cut.character_id) ?? { name: cut.name, left: 0, own };
    authors.set(cut.character_id, { ...found, left: found.left + 1 });
  }
  const usable = usableBy(waiting, userId).length;
  return {
    waiting: [...authors.values()],
    count: waiting.length,
    boosted: usable > 0 ? { count: usable, cuts: countedForm(usable, tuning().undercut.texts.cutForms), percent: Math.round(undercutsPower(usable, content()) * 100) } : null,
  };
}

// An attack's power and what its batch writes besides the hit: the class
// of the day of the character (`row`), the guild's rally on, and for a Cios
// that uses them (`boosted`) the podcięcia of other players waiting on the
// target; for a podcięcie its own row. The bonuses, for the answer's words.
export async function strikePlan(db, { guild, row, target, kind, boosted = false, now }) {
  const classDay = classOfDay(row.class_id, now, content());
  const rally = await rallyOn(db, guild.id, now);
  const used = kind === 'strike' && boosted ? usableBy((await waitingOn(db, target).all()).results, row.user_id).map((cut) => cut.id) : [];
  const power = strikePower({ classDay, rally, kind, undercuts: used.length }, content());
  const week = questPeriod('weekly', now, content()).key;
  const ids = JSON.stringify(used);
  const statements = used.length > 0
    ? [
        assertion(db, '(SELECT COUNT(*) FROM guild_undercuts WHERE id IN (SELECT value FROM json_each(?)) AND uses_left > 0) = ?', [ids, used.length]),
        db.prepare('UPDATE guild_undercuts SET uses_left = 0 WHERE id IN (SELECT value FROM json_each(?))').bind(ids),
      ]
    : kind === 'undercut'
      ? [
          db.prepare('DELETE FROM guild_undercuts WHERE week < ?').bind(week),
          db
            .prepare('INSERT INTO guild_undercuts (guild_id, target, week, character_id, user_id, uses_left, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
            .bind(guild.id, target, week, row.id, row.user_id, 1, now),
        ]
      : [];
  return { power, statements, boosts: { kind, classDay, rally, undercuts: used.length, power } };
}

// The numbers of the class of the day, with the classes' days ("Wojownik pn, śr, sb; …"),
// and of the podcięcia, for the Leże's "Jak to działa?" (guild-gate.js).
export function strikeNumbers() {
  const { classDay, undercut } = tuning();
  const { classDays: said, dayNames } = classDay.texts;
  const schedule = Object.entries(classDays(content()))
    .map(([classId, days]) => filled(said, { class: content().classesById[classId]?.name ?? classId, days: days.map((index) => dayNames[index]).join(', ') }))
    .join('; ');
  return { classPercent: percentOf(classDay.power), schedule, cutPercent: Math.round(undercut.add * 100), cutMost: undercut.most, cutFull: Math.round(undercutsPower(undercut.most, content()) * 100) };
}

// The words of the three, with the rules' numbers filled in.
function strikeTexts() {
  const { classDay, undercut } = tuning();
  const day = classDay.texts;
  const cut = undercut.texts;
  const numbers = { percent: Math.round(undercut.add * 100) };
  return {
    classDay: { title: day.title, bonus: filled(day.bonus, { percent: percentOf(classDay.power) }), own: filled(day.own, { percent: percentOf(classDay.power) }) },
    undercut: { ...cut, undercutNote: filled(cut.undercutNote, numbers), undercutDone: filled(cut.undercutDone, numbers) },
  };
}

// The words of an attack's bonuses for its answer: "Premie: klasa dnia
// +50%, zbiórka +30%, podcięcia (3) +150%." or nothing (a
// podcięcie's own words, undercutDone, are the card's).
export function boostsText(boosts) {
  const { classDay, rally, undercut } = tuning();
  const cut = undercut.texts;
  const parts = [
    boosts.classDay && filled(cut.boostClassDay, { percent: percentOf(classDay.power) }),
    boosts.rally && filled(cut.boostRally, { percent: percentOf(rally.power) }),
    boosts.undercuts > 0 && filled(cut.boostBonus, { count: boosts.undercuts, percent: Math.round(undercutsPower(boosts.undercuts, content()) * 100) }),
  ].filter(Boolean);
  return parts.length > 0 ? filled(cut.boosts, { boosts: parts.join(', ') }) : '';
}

// The three for the cards of the Bestia and the strażnik: the classes of
// the day (with whether the character's is one of them), the guild's rally
// (guild-rally.js), the podcięcia waiting on the target (waitingView), and
// the words.
export async function strikeView(db, { guild, row, target, now }) {
  const { classDay } = tuning();
  const classes = classesOfDay(now, content());
  const [{ results: waiting }, rally] = await Promise.all([target ? waitingOn(db, target).all() : { results: [] }, rallyView(db, guild, now)]);
  return {
    classDay: {
      classes: classes.map((id) => ({ id, name: content().classesById[id]?.name ?? id })),
      own: classOfDay(row.class_id, now, content()),
      percent: percentOf(classDay.power),
    },
    rally,
    undercuts: waitingView(waiting, row.user_id),
    texts: strikeTexts(),
  };
}

// The podcięcia waiting on each of several targets (the Podbój's
// guardians, one bar each), in strikeView's `undercuts` shape: a Map of
// target to waitingView's.
export async function undercutsOn(db, targets, row) {
  const found = new Map();
  if (targets.length === 0) return found;
  const lists = await db.batch(targets.map((target) => waitingOn(db, target)));
  targets.forEach((target, index) => found.set(target, waitingView(lists[index].results, row.user_id)));
  return found;
}
