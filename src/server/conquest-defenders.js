// The HP bars of Podbój's defenders (CONQUEST_BARS, features.js; the
// author, 22.12.2026: „pokonywanie tych 3 postaci graczy odbywa się tak samo
// jak pokonywanie potwora danego terytorium, czyli zbijanie paska hp, żeby
// gildie z niskolvlowymi graczami też miały jakiekolwiek szanse”, and of
// the scaling tried first: „Wszystko ma być tak jak rzeczywiście jest -
// żadnego skalowania, zwyczajnie tak jak na Arenie liczone”; DECISIONS.md,
// "Podbój: paski HP obrońców"; the fight in src/engine/conquest.js; the
// tables of migration 0211). Where it is on, another guild's territory is taken by
// striking its three defenders' bars down in place of the duels with their
// echoes:
//   - each guild strikes bars of its own, as the guardian's (1425 A), made
//     for all three with its first attack: the HP of the defender's card,
//     no more and no less. They stay as struck until the territory changes
//     hands or goes back to the System, so also over midnight, and never
//     grow: what one member takes off is gone for the next;
//   - an attack is a duel of the Arena between the two characters as they
//     are, the defender with what is left on its bar;
//   - the attacker picks the defender and a Cios or a Podcięcie, with the
//     classes of the day and the rally, as at the guardian (guild-strike.js);
//     the podcięcia of a territory wait in one queue for its three bars;
//   - a defender who left the guild defends on (1439 A), as its character is
//     now; one removed is beaten already; the bars keep the HP they were
//     made with, whatever the defender puts on later;
//   - the first guild to empty all three takes the territory (passOver in
//     conquest.js), its new defenders those who struck the most off;
//   - the holder sees the bars as the guild that got the furthest left them.
// A beaten defender is written down as broken too (conquest_breaks), and one
// broken before the switch counts as beaten, so the switch may turn in the
// middle of a hold.

import { conquestAssaults, conquestCardHp, conquestDefenderFight, conquestTerritoryName, questPeriod } from '../engine/index.js';
import { featGains } from './achievements.js';
import { assertion, atomically, sameVersion } from './atomic.js';
import { attackLoot, attacksAssertion, attacksToday, conquestView, fightersOf, filled, lootWords, passOver, placesHold, standingDefenders, targetOf } from './conquest.js';
import { content } from './content.js';
import { toHex } from './encoding.js';
import { crestOf } from './tag-and-crest.js';
import { boostsText, strikeChoice, strikePlan } from './guild-strike.js';
import { ApiError, json } from './http.js';
import { numberText } from './i18n.js';

const rules = () => content().guilds.conquest;
const words = () => rules().texts;
const barWords = () => words().bars;
// At most this many characters' rows and gear read at once.
const READ = 40;

// The HP of the card of each of `defenders` (rows of defendersStatement or
// of standingDefenders with their territory and tenure) that has none yet,
// counted from its gear and written down, so the next look only reads it.
export async function keepCardHp(db, defenders) {
  const missing = defenders.filter((one) => one.alive !== null && one.card_hp === null);
  for (let at = 0; at < missing.length; at += READ) {
    const some = missing.slice(at, at + READ);
    const ids = [...new Set(some.map((one) => one.character_id))];
    const { results: rows } = await db.prepare(`SELECT * FROM characters WHERE id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(ids)).all();
    if (rows.length === 0) continue;
    const fighters = await fightersOf(db, rows);
    const statements = [];
    for (const one of some) {
      const fighter = fighters.get(one.character_id);
      if (!fighter) continue;
      one.card_hp = conquestCardHp(fighter, content());
      statements.push(db.prepare('UPDATE conquest_defenders SET card_hp = ? WHERE territory_id = ? AND tenure = ? AND character_id = ?').bind(one.card_hp, one.territory_id, one.tenure, one.character_id));
    }
    if (statements.length > 0) await db.batch(statements);
  }
}

// The held territories' defenders as a character sees them, over the page's
// own view (conquestView): by territory, each defender's bar (`hp`,
// `maxHp`) and whether it is beaten; and `assault`: for another guild's, how
// the character's guild stands (`started`, `cleared` once all three are
// down, who knocked off how much as shares of the three bars) and the race
// with other guilds; for its own, the guild that got the furthest and how
// many more attack.
export async function defendersView(db, { guild, row, territories, defenders, broken }) {
  const held = territories.filter((territory) => territory.guild_id !== null);
  const seen = new Map();
  if (held.length === 0) return seen;
  await keepCardHp(db, defenders);
  const [{ results: bars }, { results: hits }, { results: guilds }] = await db.batch([
    db.prepare('SELECT b.* FROM conquest_defender_bars b JOIN conquest_territories t ON t.id = b.territory_id AND t.tenure = b.tenure'),
    db
      .prepare(
        `SELECT a.territory_id, a.character_id, c.name, SUM(a.damage) AS damage FROM conquest_attacks a
         JOIN conquest_territories t ON t.id = a.territory_id AND t.tenure = a.tenure AND t.guild_id IS NOT NULL
         JOIN characters c ON c.id = a.character_id AND c.created_at <= a.at
         WHERE a.guild_id = ? AND a.damage > 0 GROUP BY a.territory_id, a.character_id ORDER BY damage DESC, a.character_id`,
      )
      .bind(guild?.id ?? 0),
    db.prepare('SELECT DISTINCT g.id, g.name, g.tag, g.crest FROM guilds g JOIN conquest_defender_bars b ON b.guild_id = g.id'),
  ]);
  const guildById = new Map(guilds.map((one) => [one.id, one]));
  for (const territory of held) {
    const own = territory.guild_id === guild?.id;
    const mine = bars.filter((bar) => bar.territory_id === territory.id);
    const assaults = conquestAssaults(mine.map((bar) => ({ guildId: bar.guild_id, hp: bar.hp, maxHp: bar.max_hp }))).filter((one) => guildById.has(one.guildId));
    // The bars shown: the guild's own, to the holder those of the guild that
    // got the furthest.
    const shownOf = own ? assaults[0]?.guildId : guild?.id;
    const shown = mine.filter((bar) => bar.guild_id === shownOf);
    const list = defenders
      .filter((one) => one.territory_id === territory.id)
      .map((one) => {
        if (one.alive === null) return { id: one.character_id, gone: true, broken: true };
        const bar = shown.find((other) => other.defender_id === one.character_id);
        const maxHp = bar?.max_hp ?? one.card_hp ?? 1;
        const down = bar ? bar.hp <= 0 : !own && broken.has(`${territory.id}:${one.character_id}`);
        return { id: one.character_id, maxHp, hp: down ? 0 : (bar?.hp ?? maxHp), broken: down };
      });
    const others = assaults.filter((one) => one.guildId !== shownOf);
    const total = shown.reduce((sum, bar) => sum + bar.max_hp, 0);
    seen.set(territory.id, {
      defenders: new Map(list.map((one) => [one.id, one])),
      assault: own
        ? { leader: assaults[0] ? { ...pick(guildById.get(assaults[0].guildId)), share: assaults[0].share } : null, others: others.length }
        : {
            started: shown.length > 0,
            cleared: list.length > 0 && list.every((one) => one.broken),
            others: others.length,
            leader: others[0]?.share ?? 0,
            hits: hits
              .filter((hit) => hit.territory_id === territory.id && total > 0)
              .map((hit) => ({ name: hit.name, share: hit.damage / total, own: hit.character_id === row.id })),
          },
    });
  }
  return seen;
}
const pick = (guild) => ({ name: guild.name, tag: guild.tag, ...crestOf(guild) });

// An attack on a defender of a territory another guild holds
// (challengeConquest's, once the territory may be attacked: { territory,
// defender, kind }), a "Cios" or a "Podcięcie": the fight against the
// defender with what is left of its bar, the bar down by the most it lost
// in it. The blow that empties the last bar takes the territory; all three
// empty already (the guild had no place for it when the last one fell, or
// the last one standing was removed), it is taken with no attack used.
export async function strikeDefender({ db, player, guild, members, territory, body, now }) {
  const { row } = player;
  const game = content();
  const { kind, boosted } = strikeChoice(body);
  const where = [territory.id, territory.tenure, guild.id];
  const name = conquestTerritoryName(territory.kind, territory.copy, game);
  const standing = await standingDefenders(db, territory);
  const [{ results: bars }, { results: breaks }] = await db.batch([
    db.prepare('SELECT * FROM conquest_defender_bars WHERE territory_id = ? AND tenure = ? AND guild_id = ?').bind(...where),
    db.prepare('SELECT defender_id FROM conquest_breaks WHERE territory_id = ? AND tenure = ? AND guild_id = ?').bind(...where),
  ]);
  const beaten = (id) => bars.some((bar) => bar.defender_id === id && bar.hp <= 0) || breaks.some((one) => one.defender_id === id);
  const take = () => passOver(db, { territory, guild, row, members, now, line: 'conquestWonBars' });
  if (standing.every((one) => beaten(one.id))) {
    if (!(await take())) throw new ApiError(409, 'raced', words().errors.raced);
    const lootText = await lootWords(db, row, territory, { attack: false, taken: true, now });
    return json({ attack: { damage: 0, hp: 0, maxHp: 0, taken: true, text: filled(barWords().takenBack, { territory: name }), lootText }, conquest: await conquestView(db, player, guild, now) });
  }
  const day = questPeriod('daily', now, game).key;
  if ((await attacksToday(db, row, day).first()).count >= rules().attacksPerDay) throw new ApiError(409, 'no_attacks', words().errors.noAttacks);
  const defender = standing.find((one) => one.id === Number(body.defender));
  if (!defender) throw new ApiError(404, 'no_defender', words().errors.noDefender);
  if (beaten(defender.id)) throw new ApiError(409, 'broken', barWords().errors.broken);
  // The three bars as the guild has them, or as it gets them now.
  const kept = standing.map((one) => ({ territory_id: territory.id, tenure: territory.tenure, character_id: one.id, card_hp: one.card_hp }));
  await keepCardHp(db, kept);
  const barOf = (id) => {
    const found = bars.find((bar) => bar.defender_id === id);
    if (found) return { maxHp: found.max_hp, hp: found.hp };
    const maxHp = kept.find((one) => one.character_id === id).card_hp ?? 1;
    return { maxHp, hp: beaten(id) ? 0 : maxHp };
  };
  const bar = barOf(defender.id);
  const plan = await strikePlan(db, { guild, row, target: targetOf(territory, guild.id), kind, boosted, now });
  const fighters = await fightersOf(db, [row, defender]);
  const fight = conquestDefenderFight(
    { attacker: fighters.get(row.id), defender: fighters.get(defender.id), bar, seed: toHex(crypto.getRandomValues(new Uint8Array(16))), power: plan.power },
    game,
  );
  const results = await atomically(
    db,
    [
      sameVersion(db, row),
      attacksAssertion(db, row, day),
      assertion(db, 'EXISTS (SELECT 1 FROM conquest_territories WHERE id = ? AND tenure = ? AND guild_id = ? AND COALESCE(shield_until, 0) <= ?)', [territory.id, territory.tenure, territory.guild_id, now]),
      ...placesHold(db, guild.id, territory.kind),
      ...standing.map((one) => {
        const { maxHp, hp } = barOf(one.id);
        return db.prepare('INSERT OR IGNORE INTO conquest_defender_bars (territory_id, tenure, guild_id, defender_id, max_hp, hp, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(...where, one.id, maxHp, hp, now);
      }),
      assertion(db, '(SELECT hp FROM conquest_defender_bars WHERE territory_id = ? AND tenure = ? AND guild_id = ? AND defender_id = ?) > 0', [...where, defender.id]),
      db
        .prepare(
          `INSERT INTO conquest_attacks (character_id, guild_id, territory_id, tenure, kind, damage, defender_id, day, at)
           SELECT ?, ?, ?, ?, ?, MIN(?, hp), ?, ?, ? FROM conquest_defender_bars WHERE territory_id = ? AND tenure = ? AND guild_id = ? AND defender_id = ?`,
        )
        .bind(row.id, guild.id, territory.id, territory.tenure, kind, fight.damage, defender.id, day, now, ...where, defender.id),
      ...featGains(db, row.id, { conquestAttacks: 1 }),
      attackLoot(db, row, guild, territory, now),
      db.prepare('UPDATE conquest_defender_bars SET hp = MAX(0, hp - ?) WHERE territory_id = ? AND tenure = ? AND guild_id = ? AND defender_id = ?').bind(fight.damage, ...where, defender.id),
      db
        .prepare(
          `INSERT OR IGNORE INTO conquest_breaks (territory_id, tenure, guild_id, defender_id, breaker_id, at)
           SELECT territory_id, tenure, guild_id, defender_id, ?, ? FROM conquest_defender_bars WHERE territory_id = ? AND tenure = ? AND guild_id = ? AND defender_id = ? AND hp <= 0`,
        )
        .bind(row.id, now, ...where, defender.id),
      db.prepare('SELECT defender_id, hp FROM conquest_defender_bars WHERE territory_id = ? AND tenure = ? AND guild_id = ?').bind(...where),
      ...plan.statements,
    ],
    () => new ApiError(409, 'raced', words().errors.raced),
  );
  const left = results[results.length - 1 - plan.statements.length].results;
  const hp = left.find((one) => one.defender_id === defender.id)?.hp ?? 0;
  const damage = Math.min(fight.damage, bar.hp);
  const cleared = standing.every((one) => (left.find((other) => other.defender_id === one.id)?.hp ?? 0) <= 0);
  const taken = cleared && (await take());
  const lootText = await lootWords(db, row, territory, { attack: true, taken, now });
  return json({
    attack: {
      defender: defender.id,
      name: defender.name,
      damage,
      hp,
      maxHp: bar.maxHp,
      taken,
      won: fight.won,
      fight: fight.replay,
      kind,
      boosts: plan.boosts,
      boostsText: boostsText(plan.boosts),
      lootText,
      text: [
        filled(barWords().struck, { damage: numberText(damage), name: defender.name }),
        hp <= 0 && filled(barWords().beaten, { name: defender.name }),
        taken && filled(barWords().takenBack, { territory: name }),
        cleared && !taken && barWords().emptied,
      ]
        .filter(Boolean)
        .join(' '),
    },
    conquest: await conquestView(db, player, guild, now),
  });
}
