// The Sława of the guilds (data/guilds.json `fame`; DECISIONS.md, "Ranking
// gildii: Sława tygodnia"; the author: "379 A", "380 C", "381 A"): what a
// guild did together in a week (from Monday, midnight in Poland, as the
// weekly quests), in points: the share of its Bestia's bar it took and the
// beast's fall, the guardians of its Wyprawa that fell (the author: "638
// A"), the Próby its members finished, the pieces they gave in the
// Prośby, the offers they took in the Wymiana and the helps they gave with
// each other's builds and work (guild-help.js, 1196 A and B), each
// member's part up to its cap first, then summed for the guild, and the
// guild war it won that week (guild-wars.js, 799 A), and the lands under
// its banner that week (1200 A, guild-lands.js). The Ranking's "Gildie" tab
// shows the guilds by this week's Sława or by all of it ("Od początku": the
// weeks frozen and this one). The first time a new week asks for the
// ranking, the Gildia page or the best guild of the week before (every
// GET /api/character), the Sława of that week is frozen for every guild at
// once (guild_fame): the sources keep the rows of the week before until the
// week after it (the Bestia's, the Próby's and the Prośby's clean-ups, the
// Wymiana's, guild-exchange.js, and the Wyprawa's, guild-expedition.js), so
// nothing of it is gone by then. The
// best guild of the week before (the most Sława, if any; of two with as
// much, the older) has its tag in gold the whole week (380 C).

import { GATE_STAGE, countedForm, gateStages, questPeriod } from '../engine/index.js';
import { requireChatter } from './chat.js';
import { content } from './content.js';
import { guildBetOn, guildKeeperOn, guildLeagueOn, guildWarsOn, siegesOn } from './features.js';
import { nameHeroes } from './guild-heroes.js';
import { raiseBanners } from './guild-lands.js';
import { crestOf } from './tag-and-crest.js';
import { fameNumbers, memberFameFreeze } from './guild-members.js';
import { settleSieges } from './guild-siege.js';
import { settleWars } from './guild-wars.js';
import { json } from './http.js';
import { askedPage, lastOffset } from './ranking-pages.js';

const rules = () => content().guilds.fame;
const words = () => rules().texts;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// The week around `now` and the one before it.
function weeksAround(now) {
  const current = questPeriod('weekly', now, content());
  return { current, previous: questPeriod('weekly', current.startsAt - 1, content()) };
}

// SQL for the Sława of every guild there is in a week (`week`: its key and
// bounds), a row (guild_id, points) a guild, with its binds. Bestia:
// perPercent for each full 1% of the bar its beast of the week lost, and
// `fell` when it fell. Próby: perTrial for each trial finished that week,
// each character's up to the Próby's own cap (a character gone leaves each
// of its trials counted on its own, as on their bar). Prośby: perPiece for
// each piece given in the guild that week, each giver's up to its cap.
// Wymiana: perExchange for each offer taken in the guild that week, each
// taker's up to its cap (a taker gone leaves each exchange on its own).
// Wyprawa: perGuardian for each guardian of its route of that week that
// fell, and `last` instead for the last of them (638 A: 20 each and 50 for
// the seventh, up to 170 a week); a boss of the Brama as a guardian and
// the Nemezis bossOfWeek, and in a week of the Leże (den_at) den.fame for
// both, as much as the Bestia and the Brama gave together. Wojna: the Sława of its place in that
// week's league of the wars (fame.war.places), once its Sunday's matches
// are fought and its places written (guild-wars.js). Krainy: lands.fame for
// each land whose banner the guild raised for that week (1200 A). Pomoc:
// perHelp for each help with a member's build or work that week
// (guild-help.js, 1196 A and B), each helper's up to its cap. Oblężenia:
// the Sława of the rings the guild took or held in that week's sieges
// (guild-siege.js, 1381 A), once each siege ended. Opiekun Grodu: what its Sunday's
// fight of that week brought (guild-keeper-week.js) and its place among the guilds by
// their nights on guard (guild-keeper-night.js). Mapa za Bramą: what each
// place whose road it opened and each door of the Serce that fell brought as
// it did (guild-map.js; data/guilds.json `map.fame`). Zakład z Czartem: that of
// a bet won, in the week that began as it ended (guild-bet.js).
function weekFame(week, guildId = null) {
  const { beast, expedition, trials, requests, exchange, help } = rules();
  const { den } = content().guilds;
  // Each source of one guild alone, by its own index.
  const only = (column = 'guild_id') => (guildId === null ? '' : ` AND ${column} = ?`);
  const one = guildId === null ? [] : [guildId];
  return {
    sql: `SELECT g.id AS guild_id, COALESCE(b.points, 0) + COALESCE(t.points, 0) + COALESCE(r.points, 0) + COALESCE(x.points, 0) + COALESCE(w.points, 0) + COALESCE(v.points, 0) + COALESCE(l.points, 0) + COALESCE(p.points, 0) + COALESCE(o.points, 0) + COALESCE(q.points, 0) + COALESCE(k.points, 0) + COALESCE(z.points, 0) AS points
      FROM guilds g
      LEFT JOIN (SELECT guild_id, SUM(CAST(MAX(0, max_hp - hp) * 100 / max_hp AS INTEGER) * ? + CASE WHEN fallen_at IS NULL THEN 0 ELSE ? END) AS points
                 FROM guild_beasts WHERE week = ? AND max_hp > 0${only()} GROUP BY guild_id) b ON b.guild_id = g.id
      LEFT JOIN (SELECT guild_id, SUM(MIN(n, ?)) * ? AS points
                 FROM (SELECT guild_id, COUNT(*) AS n FROM guild_trials WHERE week = ? AND state = 'done'${only()} GROUP BY guild_id, COALESCE(character_id, -id))
                 GROUP BY guild_id) t ON t.guild_id = g.id
      LEFT JOIN (SELECT guild_id, SUM(MIN(n, ?)) * ? AS points
                 FROM (SELECT guild_id, SUM(count) AS n FROM guild_gifts WHERE created_at >= ? AND created_at < ?${only()} GROUP BY guild_id, giver_id)
                 GROUP BY guild_id) r ON r.guild_id = g.id
      LEFT JOIN (SELECT guild_id, SUM(MIN(n, ?)) * ? AS points
                 FROM (SELECT guild_id, COUNT(*) AS n FROM guild_offers WHERE state = 'taken' AND closed_at >= ? AND closed_at < ?${only()} GROUP BY guild_id, COALESCE(taker_id, -id))
                 GROUP BY guild_id) x ON x.guild_id = g.id
      LEFT JOIN (SELECT e.guild_id, SUM(CASE WHEN s.stage = ? THEN ? WHEN s.stage = ? THEN CASE WHEN e.den_at IS NULL THEN ? ELSE ? END WHEN s.stage > ? AND e.den_at IS NOT NULL THEN ? ELSE ? END) AS points
                 FROM guild_expedition_guardians s JOIN guild_expeditions e ON e.id = s.expedition_id
                 WHERE e.week = ? AND s.fallen_at IS NOT NULL${only('e.guild_id')} GROUP BY e.guild_id) w ON w.guild_id = g.id
      LEFT JOIN (SELECT guild_id, fame AS points FROM guild_league_places WHERE week = ?${only()}) v ON v.guild_id = g.id
      LEFT JOIN (SELECT guild_id, COUNT(*) * ? AS points FROM guild_land_banners WHERE week = ?${only()} GROUP BY guild_id) l ON l.guild_id = g.id
      LEFT JOIN (SELECT guild_id, SUM(MIN(n, ?)) * ? AS points
                 FROM (SELECT guild_id, COUNT(*) AS n FROM guild_helps WHERE week = ?${only()} GROUP BY guild_id, helper_id)
                 GROUP BY guild_id) p ON p.guild_id = g.id
      LEFT JOIN (SELECT guild_id, SUM(fame) AS points FROM guild_siege_results WHERE week = ?${only()} GROUP BY guild_id) o ON o.guild_id = g.id
      LEFT JOIN (SELECT guild_id, SUM(fame) AS points FROM (SELECT guild_id, fame FROM guild_keeper_results WHERE week = ?${only()} UNION ALL SELECT guild_id, fame FROM guild_keeper_places WHERE week = ?${only()}) GROUP BY guild_id) q ON q.guild_id = g.id
      LEFT JOIN (SELECT m.guild_id, SUM(s.fame) AS points FROM guild_map_places s JOIN guild_maps m ON m.id = s.map_id WHERE m.week = ? AND s.done_at IS NOT NULL${only('m.guild_id')} GROUP BY m.guild_id) k ON k.guild_id = g.id
      LEFT JOIN (SELECT guild_id, SUM(fame) AS points FROM guild_bets WHERE fame_week = ?${only()} GROUP BY guild_id) z ON z.guild_id = g.id${guildId === null ? '' : ' WHERE g.id = ?'}`,
    binds: [
      beast.perPercent,
      beast.fell,
      week.key,
      ...one,
      content().guilds.trials.cap,
      trials.perTrial,
      week.key,
      ...one,
      requests.cap,
      requests.perPiece,
      week.startsAt,
      week.endsAt,
      ...one,
      exchange.cap,
      exchange.perExchange,
      week.startsAt,
      week.endsAt,
      ...one,
      content().guilds.expedition.guardians.length,
      expedition.last,
      GATE_STAGE + gateStages(content()),
      expedition.bossOfWeek,
      den.fame.nemesis,
      GATE_STAGE,
      den.fame.perBoss,
      expedition.perGuardian,
      week.key,
      ...one,
      week.key,
      ...one,
      content().guilds.lands.fame,
      week.key,
      ...one,
      help.cap,
      help.perHelp,
      week.key,
      ...one,
      week.key,
      ...one,
      week.key,
      ...one,
      week.key,
      ...one,
      week.key,
      ...one,
      week.key,
      ...one,
      ...one,
    ],
  };
}

// The Sława of one guild in a week (`week`: its key and bounds), counted
// from its sources as the ranking counts this week's (weekFame): the
// Skrzynia Sławy's bar on the Gildia's board (guild-fame-chest.js).
export async function guildWeekFame(db, guildId, week) {
  const fame = weekFame(week, guildId);
  const row = await db.prepare(`SELECT points FROM (${fame.sql})`).bind(...fame.binds).first();
  return row?.points ?? 0;
}

// Where every guild stands in the Sława of this week, as the Ranking counts it
// (guildRanking): its points and place, and the points of the week before, by the
// guild's id: for a guild's card and the guilds one may apply to
// (guild-applications.js).
export async function weekStanding(db, now) {
  const { current, previous } = weeksAround(now);
  const fame = weekFame(current);
  const { results } = await db
    .prepare(`SELECT live.guild_id AS id, live.points AS fame, COALESCE(f.points, 0) AS before FROM (${fame.sql}) live LEFT JOIN guild_fame f ON f.guild_id = live.guild_id AND f.week = ? ORDER BY fame DESC, id`)
    .bind(...fame.binds, previous.key)
    .all();
  return new Map(results.map(({ id, fame: points, before }, index) => [id, { fame: points, before, place: index + 1 }]));
}

// The best guild of a week as frozen, or no row.
const bestStatement = (db, week) =>
  db.prepare('SELECT f.guild_id AS id, g.tag, f.points FROM guild_fame f JOIN guilds g ON g.id = f.guild_id WHERE f.week = ? ORDER BY f.points DESC, f.guild_id LIMIT 1').bind(week);

// The best guild of the week before `now` from its row: its id and tag, or
// null when no guild got any Sława then.
export const championFrom = (row) => (row && row.points > 0 ? { id: row.id, tag: row.tag } : null);

// The statement of the best guild of the week before `now` as frozen, for
// a batch (guilds.js); championFrom reads its row.
export const championStatement = (db, now) => bestStatement(db, weeksAround(now).previous.key);

// The best guild of the week before `now` (380 C), the Sława of that week
// frozen for every guild first when the new week asks for the first time: a
// row for each guild there is, and none twice (also of two requests at
// once). Of two guilds with as much Sława, the older one. With no guild at
// all there is nothing to freeze and no best guild, so the week waits for
// the first one: the freeze leaves no row then, and every character's load
// ran it again (the code review). The new week also raises the lands'
// banners (1200 A, guild-lands.js) and, once the members' Sława is written,
// names the heroes of the week before (1198 A, guild-heroes.js), each once;
// the cron asks every minute (index.js), so they come at midnight.
export async function championOf(db, now) {
  const { previous } = weeksAround(now);
  const [found, guilds, settled] = await db.batch([
    bestStatement(db, previous.key),
    db.prepare('SELECT EXISTS (SELECT 1 FROM guilds) AS any'),
    db.prepare('SELECT EXISTS (SELECT 1 FROM guild_land_weeks WHERE week = ?) AND EXISTS (SELECT 1 FROM guild_hero_weeks WHERE week = ?) AS done').bind(weeksAround(now).current.key, previous.key),
  ]);
  let best = found.results[0] ?? null;
  if (!best && guilds.results[0].any) {
    // The league of the wars of that week ends first, should the cron have
    // missed its Sunday's matches (guild-wars.js): its places count. Where
    // the wars are on, the week is frozen only once its league has ended
    // (11.11.2026: else a match still being fought by another run, or one
    // that failed, lost its Sława for good); until then the next request
    // tries again.
    // (Also where the sieges took the league's place: a league drawn before
    // them is fought to its end.)
    const wars = guildWarsOn();
    if (wars) await settleWars(db, now).catch((error) => console.error(error));
    // So are the sieges of that week (guild-siege.js), where they are on: the
    // week is frozen only once each of them has ended.
    const sieges = siegesOn();
    if (sieges) await settleSieges(db, now).catch((error) => console.error(error));
    const fame = weekFame(previous);
    const finished =
      (wars ? ' AND NOT EXISTS (SELECT 1 FROM guild_war_weeks WHERE week = ? AND ended_at IS NULL)' : '') +
      (sieges ? ' AND NOT EXISTS (SELECT 1 FROM guild_sieges WHERE week = ? AND ended_at IS NULL)' : '');
    await db
      .prepare(`INSERT OR IGNORE INTO guild_fame (guild_id, week, points) SELECT guild_id, ?, points FROM (${fame.sql}) WHERE NOT EXISTS (SELECT 1 FROM guild_fame WHERE week = ?)${finished}`)
      .bind(previous.key, ...fame.binds, previous.key, ...(wars ? [previous.key] : []), ...(sieges ? [previous.key] : []))
      .run();
    // The members' Sława of that week too (guild-members.js), on its own:
    // should it fail, the members' ranking writes it when next asked, and
    // the character still loads.
    await db.batch(memberFameFreeze(db, previous, now)).catch((error) => console.error(error));
    best = await bestStatement(db, previous.key).first();
  }
  // Each on its own: should one fail, the next look tries again, and the
  // character still loads.
  // With no guild at all there is nothing to raise or name, as nothing to
  // freeze: the first guild's week gets them at the next look.
  if (guilds.results[0].any && !settled.results[0].done) {
    await raiseBanners(db, now).catch((error) => console.error(error));
    await nameHeroes(db, now).catch((error) => console.error(error));
  }
  return championFrom(best);
}

// The words of the Ranking's "Gildie", with the rules' numbers filled in;
// the war's line only where the league is played, the sieges', the Opiekun's
// and the bet's only where they are on.
function rankingTexts() {
  const texts = words();
  const { week, night } = content().keeper;
  const [keeperFirst, keeperSecond, keeperThird] = night.places;
  const [betEasy, betMedium, betHard] = content().guilds.bet.levels.map(({ fame }) => fame);
  const vars = { ...fameNumbers(), betEasy, betMedium, betHard, siegeFame: siegeFameText(), keeperWon: week.fame.won, keeperLost: week.fame.lost, keeperFirst, keeperSecond, keeperThird };
  const { howWar, howSiege, howKeeper, howBet, ...rest } = texts;
  const lands = content().guilds.lands.texts.howFame;
  const how = [...texts.how.slice(0, -2), ...(guildLeagueOn() ? [howWar] : []), ...(siegesOn() ? [howSiege] : []), ...(guildKeeperOn() ? [howKeeper] : []), ...(guildBetOn() ? [howBet] : []), lands, ...texts.how.slice(-2)];
  return { ...rest, how: how.map((line) => filled(line, vars)) };
}

// "Mury: 20 punktów, Dziedziniec: 30 punktów, Sala Narad: 50 punktów": the
// Sława of each ring of the Oblężenie Grodu (guild-siege.js, 1381 A).
function siegeFameText() {
  const { rings, rewards } = content().guilds.siege;
  return rings.map((ring, index) => `${ring.name}: ${rewards.fame[index]} ${countedForm(rewards.fame[index], words().pointForms)}`).join(', ');
}

// GET /api/ranking/guilds?period=week|all&offset=…&limit=…: the guilds by
// their Sława of this week or of all weeks ("Od początku": those frozen and
// this one), of two with as much the older first, each with its tag, name
// and members; one page of them, as the Ranking postaci's (the author,
// 10.11.2026: „Ranking max 50 postaci + przewijanie listy na dalsze pozycje
// strona po stronie”; ranking-pages.js), with how many guilds there are,
// the place of the guild of the one who asks among all, and the tag of the
// best guild of the week before.
export async function guildRanking(context) {
  const { character, db } = await requireChatter(context);
  const now = context.now;
  const champion = await championOf(db, now);
  const period = new URL(context.request.url).searchParams.get('period') === 'all' ? 'all' : 'week';
  const fame = weekFame(weeksAround(now).current);
  const total = period === 'all' ? 'live.points + COALESCE((SELECT SUM(f.points) FROM guild_fame f WHERE f.guild_id = g.id), 0)' : 'live.points';
  const [rows, own] = await db.batch([
    db
      .prepare(
        `SELECT g.id, g.name, g.tag, g.crest, (SELECT COUNT(*) FROM guild_members m WHERE m.guild_id = g.id) AS members, ${total} AS fame
         FROM (${fame.sql}) live JOIN guilds g ON g.id = live.guild_id ORDER BY fame DESC, g.id`,
      )
      .bind(...fame.binds),
    db.prepare('SELECT guild_id FROM guild_members WHERE character_id = ?').bind(character.id),
  ]);
  const ownId = own.results[0]?.guild_id ?? null;
  const place = rows.results.findIndex((row) => row.id === ownId);
  const guilds = rows.results.length;
  const { limit, offset: asked } = askedPage(context.request.url);
  const offset = Math.min(asked, lastOffset(guilds, limit));
  return json({
    period,
    offset,
    limit,
    total: guilds,
    rows: rows.results.slice(offset, offset + limit).map((row, index) => ({
      place: offset + index + 1,
      id: row.id,
      name: row.name,
      tag: row.tag,
      ...crestOf(row),
      members: row.members,
      fame: row.fame,
      own: row.id === ownId,
    })),
    place: place >= 0 ? place + 1 : null,
    championTag: champion?.tag ?? null,
    texts: rankingTexts(),
  });
}
