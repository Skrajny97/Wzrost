// @ts-check
// Najazdy: an invasion through the Szczelina between two dimensions (the
// author, 22.12.2026: „ktoś komuś zaburza wyprawę i musi z nim stoczyć
// walkę, ale to daje super nagrody, jeśli się wygra z Najeźdźcą”;
// data/invasions.json, src/server/invasions.js, src/client/invasions.js;
// DECISIONS.md, „Najazdy”). A character that has opened its Szczelina may
// invade another open one on an exploration. The Najeźdźca is that
// exploration's last fight, which plays by itself (the author: „jako
// ostatnią, która decyduje, czy i co dostaje jeden lub drugi”): it comes
// alone, with a penalty for its strength or strengthened for its weakness,
// against the character and those who went along, as the exploration left
// them. This module has who may invade whom, how strong each side is, the
// trial fights that find that penalty, the chance, the fight, and what each
// result brings. Whom nobody invades for a day meets an echo instead (the
// author, 1.01.2027: „3 - A i B”; DECISIONS.md, „Najazdy dla najsilniejszych”):
// another character about as strong as its side, by the same trial fights.
// Pure: the seed and the time are the server's.

import { simulateFight } from './combat.js';
import { combatantView, playerCombatant } from './combatant.js';
import { companionCombatant, companionPower } from './companions.js';
import { hpGrowth } from './formulas.js';
import { cellarKeeps } from './house.js';
import { faintForfeit, placeMaterial } from './hunt.js';
import { randomItem } from './items.js';
import { fightPotions } from './potions.js';
import { gearPower } from './preview.js';
import { duelist, exploringHourGold } from './pvp-arena.js';
import { createRng } from './rng.js';
import { say } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {import('./pvp-arena.js').Fighter} Fighter A side's character as it is saved. */
/** @typedef {'target' | 'invader'} Side The explorer's side, or the Najeźdźca's. */
/** @typedef {{ companion: Record<string, any>, share: number }} CompanionMate A hired companion with the share of its HP the exploration left. */
/** @typedef {Fighter & { share: number, mana?: number | null }} EchoMate An echo of the Przymierze, as the exploration left it. */
/** @typedef {CompanionMate | EchoMate} Mate */
/** @typedef {Fighter & { share: number, mana?: number | null, potions?: Record<string, number>, healBelow?: number }} Explorer The explorer as the exploration left it. */
/** @typedef {{ power: number, level: number }} Strength A side's strength (sidePower) at its character's level. */
/** @typedef {{ gold: number, materials: Record<string, number> }} Toll What a lost defence costs. */
/** @typedef {{ honor: number, shards: number, gold: number, materials: Record<string, number>, item: Record<string, any> | null }} Prize What the winner gets. */

/**
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const invasionRules = (content) => content.invasions ?? null;

// The levels a character of `level` may invade: at most target.levelShare of
// the higher of the two levels apart, and at low levels target.levelMin
// levels. ±30% at first (the author, 22.12.2026), ±60% since 0.8.75, with a
// penalty that may be greater (penalty.most): on the first evening 85 of 100
// lists were empty (the author, 24.12.2026: „Możemy zrobić większy zakres
// dostępnych lvli a za to zwiekszyc zakres mozliwych oslabien
// proporcjonalnie też”).
/**
 * @param {number} level
 * @param {number} other
 * @param {Content} content
 * @returns {boolean}
 */
export function invasionLevels(level, other, content) {
  const { levelShare, levelMin } = invasionRules(content).target;
  return Math.abs(level - other) <= Math.max(levelMin, levelShare * Math.max(level, other));
}

// The lowest and the highest level of that band, for the server's query.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {{ from: number, to: number }}
 */
export function invasionBand(level, content) {
  const { levelShare, levelMin } = invasionRules(content).target;
  return {
    from: Math.max(1, Math.min(level - levelMin, Math.ceil(level * (1 - levelShare)))),
    to: Math.max(level + levelMin, Math.floor(level / (1 - levelShare))),
  };
}

// Whether an exploration may be invaded at `now`: long enough and not over
// yet. Its last fight comes as it ends, so nobody needs time to answer.
/**
 * @param {{ minutes: number, endsAt: number }} trip
 * @param {number} now
 * @param {Content} content
 * @returns {boolean}
 */
export function invasionTime({ minutes, endsAt }, now, content) {
  const { minutes: least, secondsLeft } = invasionRules(content).target;
  return minutes >= least && endsAt - now >= secondsLeft * 1000;
}

// How strong a character is: its Moc (gearPower), as its card shows it.
/**
 * @param {Fighter} fighter
 * @param {Content} content
 * @returns {number}
 */
export const invasionPower = ({ character, equipped }, content) => Math.max(1, gearPower(/** @type {any} */ (character), /** @type {any} */ (equipped), content));

// How many times stronger a character of `level` is than one of level `than`
// by what its Moc leaves out: the HP that grows with the level alone
// (balance.statRule.hpGrowth), the same for everyone of one level, so the
// card does not count it. By its square root, as the Moc counts HP. Until
// 27.12.2026 a Najeźdźca of a higher level brought that HP for nothing: from
// the 100th level on it won about two fights in three.
/**
 * @param {number} level
 * @param {number} than
 * @param {Content} content
 * @returns {number}
 */
export const levelStrength = (level, than, content) => Math.sqrt(hpGrowth(level, content.balance) / hpGrowth(than, content.balance));

// The strength of a side of several against one: the Moc of each, together.
// Up to 25.12.2026 two of the same Moc were worth 1.73 of one and three 2.45,
// as they fall one after another (tools/invasions-sim.mjs); in the first 373
// real fights a side of three then won 63% and one alone 27%, so they are
// worth as many as they are (DECISIONS.md, „Najazdy: tyle samo szans w
// pojedynkę i w trójkę”).
/**
 * @param {number[]} powers
 * @returns {number}
 */
export function sidePower(powers) {
  return powers.reduce((total, one) => total + one, 0);
}

// The explorer's side at the end of its exploration (`hunt`, as it was
// simulated when it set out: hunts.js, runAtStart): the character
// (`fighter`) with the hired companions (`companions`) or the echoes of its
// Przymierze (`echoes`: the others of the trip's roster) who still stand,
// each with the share of its HP left. `null` for an exploration that ends in
// a lost fight, which has no last one.
/**
 * @param {Record<string, any>} hunt
 * @param {{ fighter: Fighter, companions?: Record<string, any>[], echoes?: Record<string, any>[], potions?: Record<string, number>, healBelow?: number }} party
 * @returns {{ explorer: Explorer, mates: Mate[] } | null}
 */
export function invasionSide(hunt, { fighter, companions = [], echoes = [], potions = {}, healBelow }) {
  if (hunt.result !== 'success') return null;
  const share = (/** @type {Record<string, any> | undefined} */ one) => (one && !one.fainted && one.maxHp > 0 ? Math.max(0, Math.min(1, one.hpEnd / one.maxHp)) : 0);
  /** @type {Mate[]} */
  const mates = [
    ...companions.map((companion) => ({ companion, share: share((hunt.companions ?? []).find((/** @type {{ id: string }} */ one) => one.id === companion.id)) })),
    ...echoes.map((echo) => {
      const left = (hunt.partners ?? []).find((/** @type {{ id: unknown }} */ one) => one.id === echo.id);
      return { character: echo.character, equipped: echo.equipped, name: echo.name, share: share(left), mana: left?.manaEnd ?? null };
    }),
  ].filter((mate) => mate.share > 0);
  return {
    explorer: { ...fighter, share: share({ hpEnd: hunt.hpEnd, maxHp: hunt.maxHp }), mana: hunt.manaEnd ?? null, potions: potionsAfter(hunt, potions), healBelow },
    mates,
  };
}

// What the exploration left of the potions taken along (`potions`): those
// not drunk.
/**
 * @param {Record<string, any>} hunt
 * @param {Record<string, number>} [potions]
 * @returns {Record<string, number>}
 */
export const potionsAfter = (hunt, potions = {}) =>
  Object.fromEntries(
    Object.entries(potions)
      .map(([id, count]) => /** @type {[string, number]} */ ([id, count - (hunt.potionsUsed?.[id] ?? 0)]))
      .filter(([, count]) => count > 0),
  );

// The HP the potions left give the explorer in the last fight, as a share of
// its most: a healing one, drunk once below its mark (half of the mark left
// on average), with what its Mądrość adds, and one that raises it, once. The
// Najeźdźca has none, and until they counted the explorers of the 200th level
// and up, who carry 85% of their HP in them, won three fights in four.
/**
 * @param {Fighter} fighter
 * @param {Record<string, number>} potions
 * @param {number | undefined} healBelow
 * @param {Content} content
 * @returns {number}
 */
export function potionShare({ character, equipped, name }, potions, healBelow, content) {
  const { heal, revive } = fightPotions(potions, healBelow ?? content.potionUse?.healBelow, content);
  if (!heal && !revive) return 0;
  const more = 1 + (playerCombatant(/** @type {any} */ ({ character, equipped, name }), content).potionBonus ?? 0);
  return (heal ? Math.min(heal.amount * more, 1 - heal.below / 2) : 0) + (revive?.amount ?? 0);
}

// That side as it may be told before the exploration is over. One that ends in
// a lost fight, which has no last one, shows a side worn as usual
// (target.usualShare), everyone standing, with the potions they took, so
// nothing on the list, in the penalty or in the chance tells it before its
// time.
/**
 * @param {Record<string, any>} hunt
 * @param {{ fighter: Fighter, companions?: Record<string, any>[], echoes?: Record<string, any>[], potions?: Record<string, number>, healBelow?: number }} party
 * @param {Content} content
 * @returns {{ explorer: Explorer, mates: Mate[] }}
 */
export function foreseenSide(hunt, party, content) {
  const side = invasionSide(hunt, party);
  if (side) return side;
  const { fighter, companions = [], echoes = [], potions = {}, healBelow } = party;
  const share = invasionRules(content).target.usualShare;
  return {
    explorer: { ...fighter, share, mana: null, potions, healBelow },
    mates: [...companions.map((companion) => ({ companion, share })), ...echoes.map((echo) => ({ character: echo.character, equipped: echo.equipped, name: echo.name, share, mana: null }))],
  };
}

// How strong the explorer's side will be in the last fight (foreseenSide):
// the Moc of each who will stand in it, less for the HP the exploration takes
// and more for what the explorer's potions give back (the square root of
// both, as the Moc counts HP), together (sidePower), an echo's as one of the
// explorer's own level would have it (levelStrength). For the list of targets
// and as the first guess of the trial fights (invasionTrials).
/**
 * @param {Record<string, any>} hunt
 * @param {{ fighter: Fighter, companions?: Record<string, any>[], echoes?: Record<string, any>[], potions?: Record<string, number>, healBelow?: number }} party
 * @param {Content} content
 * @returns {number}
 */
export function explorerPower(hunt, party, content) {
  const { fighter } = party;
  const { explorer, mates } = foreseenSide(hunt, party, content);
  const worn = (/** @type {number} */ power, /** @type {number} */ share) => power * Math.sqrt(share);
  const ofMate = (/** @type {Mate} */ mate) =>
    'companion' in mate
      ? companionPower(/** @type {any} */ (mate.companion), /** @type {any} */ (fighter.character), content)
      : invasionPower(mate, content) * levelStrength(mate.character.level, fighter.character.level, content);
  return sidePower([worn(invasionPower(fighter, content), explorer.share + potionShare(explorer, explorer.potions ?? {}, explorer.healBelow, content)), ...mates.map((mate) => worn(ofMate(mate), mate.share))]);
}

// How many times stronger a Najeźdźca is than the side it goes against: by
// their strengths, and by their characters' levels, as the higher one has
// more HP than its Moc says (levelStrength) and its armour and dodge count for
// more against the lower one (strength.levels; tools/invasions-sim.mjs).
/**
 * @param {Strength} invader
 * @param {Strength} target
 * @param {Content} content
 * @returns {number}
 */
export const invasionRatio = (invader, target, content) =>
  (invader.power / Math.max(1, target.power)) * levelStrength(invader.level, target.level, content) * (invader.level / Math.max(1, target.level)) ** invasionRules(content).strength.levels;

// How strong a character or a side is on one scale for every level, kept with
// the Szczelina and with the exploration: one by the other is their
// invasionRatio, so the database finds the echo nearest to a side by numbers
// alone.
/**
 * @param {Strength} one
 * @param {Content} content
 * @returns {number}
 */
export const invasionStrength = ({ power, level }, content) => power * Math.sqrt(hpGrowth(level, content.balance)) * level ** invasionRules(content).strength.levels;

// The Kara Najeźdźcy: the share taken off a Najeźdźca's blows and HP in the
// other dimension, in whole percent, and below zero the Wzmocnienie
// Najeźdźcy, the share it gets on top of them (the author, 27.12.2026: „Niech
// kara może być też ujemna, jeśli Najeźdźca jest słabszy niż Obrońca i
// wzmacnia wspomnianego”). It leaves both with the same strength but a hair
// (penalty.edge), so either wins about half of the fights, however strong it
// is: from penalty.boost more to penalty.most less. The author's exception
// from „żadnego skalowania” (22.12.2026). The `ratio` a fight goes by is the
// one its trial fights found (invasionTrials).
/**
 * @param {number} ratio invasionRatio, or the one of the trial fights
 * @param {Content} content
 * @returns {number} A share: 0.18 for −18%, −0.2 for +20%.
 */
export function invaderPenalty(ratio, content) {
  const { edge, most, boost } = invasionRules(content).penalty;
  return Math.max(-boost, Math.min(most, Math.round(100 * (1 - edge / ratio)) / 100));
}

// Whether a side is within the reach of a Najeźdźca (`ratio`): 'strong' for
// one it would be too weak for however strengthened (strength.least), 'weak'
// for one its penalty would have to be too big for (penalty.most), null for
// one it may invade.
/**
 * @param {number} ratio
 * @param {Content} content
 * @returns {'strong' | 'weak' | null}
 */
export function invasionReach(ratio, content) {
  const { strength, penalty } = invasionRules(content);
  if (ratio < strength.least) return 'strong';
  return Math.round(100 * (1 - penalty.edge / ratio)) > 100 * penalty.most ? 'weak' : null;
}

// How strong a side is to a Najeźdźca, for the list of targets, by the
// strengths alone: 'weaker', 'similar' or 'stronger' than itself
// (strength.similar times at most, either way).
/**
 * @param {number} ratio
 * @param {Content} content
 * @returns {'weaker' | 'similar' | 'stronger'}
 */
export function invasionSideWord(ratio, content) {
  const { even, similar } = invasionRules(content).strength;
  return ratio > even * similar ? 'weaker' : ratio < even / similar ? 'stronger' : 'similar';
}

// The Najeźdźca's chance to win: the strengths' ratio after its penalty or
// its strengthening against the one an even fight has (strength.even), as
// steep as the fights showed (strength.steep). No fight is fought for it.
/**
 * @param {number} ratio
 * @param {Content} content
 * @returns {number}
 */
export function invasionChance(ratio, content) {
  const { even, steep } = invasionRules(content).strength;
  return 1 - 1 / (1 + (foughtRatio(ratio, content) / even) ** steep);
}

// The ratio left in the fight: penalty.edge, but where the limits of the
// penalty and of the strengthening leave one side the stronger.
/**
 * @param {number} ratio
 * @param {Content} content
 */
const foughtRatio = (ratio, content) => {
  const { edge, most, boost } = invasionRules(content).penalty;
  return Math.max(ratio * (1 - most), Math.min(ratio * (1 + boost), edge));
};

// That chance as the threat a list of targets shows, in the words of the
// explorations (threat.js): 'low', 'moderate', 'high' or 'very-high'.
/**
 * @param {number} chance
 * @param {Content} content
 * @returns {string}
 */
export function invasionThreat(chance, content) {
  const { low, moderate, high } = invasionRules(content).threat;
  return chance >= low ? 'low' : chance >= moderate ? 'moderate' : chance >= high ? 'high' : 'very-high';
}

// Who stands in the last fight: the explorer's side as the exploration left
// it (invasionSide), the character with the potions left and those who went
// with it, and the Najeźdźca as it was when it attacked, or the echo, at full
// HP.
// The rules are the Arena's for teams (team-arena.js), everyone with the HP
// of its card, so nothing of the place or its week.
/**
 * @param {{ explorer: Explorer, mates?: Mate[], invader: Fighter }} last
 * @param {Content} content
 * @returns {{ allies: Record<string, any>[], whole: Record<string, any> }}
 */
function lastSides({ explorer, mates = [], invader }, content) {
  const left = (/** @type {Record<string, any>} */ unit, /** @type {{ share: number, mana?: number | null }} */ state) => ({
    ...unit,
    hp: Math.max(1, Math.round(unit.maxHp * state.share)),
    ...(state.mana !== null && state.mana !== undefined && { mana: Math.min(unit.maxMana ?? 0, state.mana) }),
  });
  const kit = fightPotions(explorer.potions ?? {}, explorer.healBelow ?? content.potionUse?.healBelow, content);
  return {
    allies: [
      { ...left(duelist(explorer, 'a0', 'ally', content), explorer), ...(Object.keys(kit).length > 0 && { potions: kit }) },
      ...mates.map((mate, index) => {
        const id = `a${index + 1}`;
        if (!('companion' in mate)) return left(duelist(mate, id, 'ally', content), mate);
        const unit = companionCombatant(/** @type {any} */ (mate.companion), { id, level: explorer.character.level, classLevel: explorer.character.classLevel }, content);
        return { ...left(unit, mate), side: 'ally' };
      }),
    ],
    whole: duelist(invader, 'e0', 'enemy', content),
  };
}

// The Najeźdźca with its penalty, or strengthened by one below zero: as much
// less, or more, of its HP and of the strength of its blows.
/**
 * @param {Record<string, any>} whole
 * @param {number} penalty
 */
export function handicapped(whole, penalty) {
  if (penalty === 0) return whole;
  const maxHp = Math.max(1, Math.round(whole.maxHp * (1 - penalty)));
  return { ...whole, maxHp, hp: maxHp, damageScale: whole.damageScale * (1 - penalty) };
}

// How many times stronger the Najeźdźca is than the side it goes against, by
// trial fights of the two (the author, 27.12.2026: „te formy, które jako
// obrońcy wygrywają najczęściej niech powodują mniejszą karę u Najeźdźcy”):
// what each form does alone against three, whom a Druid's summons shield, the
// potions left and what the Moc does not see all count by what they are
// worth in this very fight. From the strengths' ratio (`reckoned`,
// invasionRatio) on, each fight the Najeźdźca wins makes it a step weaker
// and each it loses a step stronger, in smaller and smaller steps; about the
// strength they settle at, both sides win alike. The ratio says that
// strength, so the penalty, the chance and the prizes all come from it.
// Where a limit stops the steps, the ratio says how often it wins there. The
// same seed (the exploration's and the Najeźdźca's), the same ratio; the last
// fight itself has a seed of its own.
/**
 * @param {{ explorer: Explorer, mates?: Mate[], invader: Fighter, reckoned: number, seed: unknown }} last
 * @param {Content} content
 * @returns {number}
 */
export function invasionTrials({ explorer, mates = [], invader, reckoned, seed }, content) {
  const { strength, penalty, trials } = invasionRules(content);
  const { allies, whole } = lastSides({ explorer, mates, invader }, content);
  const [low, high] = [Math.log(1 - penalty.most), Math.log(1 + penalty.boost)];
  const within = (/** @type {number} */ at) => Math.max(low, Math.min(high, at));
  let at = within(Math.log(strength.even / reckoned));
  let [sum, won, counted] = [0, 0, 0];
  for (let fight = 0; fight < trials.fights; fight += 1) {
    const rng = createRng(`invasion-trial:${seed}:${fight}`);
    // combat.js is not checked yet.
    const wins = simulateFight(/** @type {any} */ ({ allies, enemies: [handicapped(whole, 1 - Math.exp(at))], rng, content, record: false, even: true })).won === false;
    if (fight >= trials.fights * trials.skip) {
      sum += at;
      won += wins ? 1 : 0;
      counted += 1;
    }
    const step = Math.max(trials.least, trials.first * trials.slower ** fight);
    at = within(at + (wins ? -step : step));
  }
  const settled = sum / counted;
  const limit = settled > high - trials.least ? high : settled < low + trials.least ? low : null;
  if (limit === null) return strength.even / Math.exp(settled);
  return (strength.even * ((won + 0.5) / (counted - won + 0.5)) ** (1 / strength.steep)) / Math.exp(limit);
}

// The last fight of an invaded exploration: the Najeźdźca with its penalty,
// alone, against the explorer's side (lastSides). A fight nobody can finish
// (combat.js, standstill) is a defence, as the Najeźdźca has not beaten its
// rival. `fight` is for the playback (src/client/arena.js), the explorer's
// side at the bottom; `record: false` skips the log. `echo`: it was an echo
// that came, for the words of a fight nobody finished.
/**
 * @param {{ explorer: Explorer, mates?: Mate[], invader: Fighter, penalty: number, seed: unknown }} last
 * @param {Content} content
 * @param {{ record?: boolean, echo?: boolean }} [options]
 */
export function invasionFight({ explorer, mates = [], invader, penalty, seed }, content, { record = true, echo = false } = {}) {
  const { texts } = invasionRules(content);
  const { allies, whole } = lastSides({ explorer, mates, invader }, content);
  const [first] = allies;
  const foe = handicapped(whole, penalty);
  // combat.js is not checked yet.
  const fight = simulateFight(/** @type {any} */ ({ allies, enemies: [foe], rng: createRng(`invasion:${seed}`), content, record, even: true }));
  const limit = fight.won === null;
  const won = fight.won !== false;
  /** @type {Record<string, any>[]} */
  const events = [...fight.events];
  if (limit && record) events.push({ t: (events.at(-1)?.t ?? 0) + 1, kind: 'limit', text: echo ? texts.echoStandstill : texts.standstill });
  return {
    winner: /** @type {Side} */ (won ? 'target' : 'invader'),
    moves: fight.actions,
    limit,
    hpBefore: first.hp,
    hpAfter: Math.max(0, /** @type {{ hp: number }} */ (fight.units.find((/** @type {{ id: string }} */ unit) => unit.id === 'a0')).hp),
    maxHp: first.maxHp,
    fight: record ? { allies: allies.map((unit) => combatantView(unit, foe, content)), enemies: [combatantView(foe, first, content)], events, won } : null,
  };
}

// How much a win is worth: 1 when the fight was even, as the penalty and the
// strengthening make nearly every one, and where their limits leave one side
// the stronger, less for its win (prize.least at least) and more for a
// defence against the odds (prize.most at most). A Najeźdźca never gets more
// than from an equal, so nobody gains by going against the strongest.
/**
 * @param {number} ratio
 * @param {Side} winner
 * @param {Content} content
 * @returns {number}
 */
export function invasionWorth(ratio, winner, content) {
  const { strength, prize } = invasionRules(content);
  const edge = foughtRatio(ratio, content) / strength.even;
  return Math.max(prize.least, winner === 'target' ? Math.min(prize.most, edge * edge) : Math.min(1, 1 / (edge * edge)));
}

// The share of the gold and the materials a Najeźdźca wins that its Kara
// leaves it: as much less as it is off its HP and blows, so the whole from an
// equal or a stronger one, whom a strengthened one takes no more from, and
// next to nothing from one far weaker (a player's idea, the author on
// 25.12.2026: „całkiem mądry pomysł”: „% zdobytych łupów zależy od siły
// przeciwnika. Im słabszy tym mniej”).
/**
 * @param {number} ratio
 * @param {Content} content
 * @returns {number}
 */
export const invaderLoot = (ratio, content) => 1 - Math.max(0, invaderPenalty(ratio, content));

// The share of the explorer's gold and materials it takes with it: the toll
// (10%) times that, and less by the cellar of the explorer's Chata (`cellar`,
// its level; house.js): with one of the 3rd level 9.4% where it was 10%.
/**
 * @param {number} ratio
 * @param {Content} content
 * @param {number} [cellar]
 * @returns {number}
 */
export const tollShare = (ratio, content, cellar = 0) => Math.round(invasionRules(content).toll * invaderLoot(ratio, content) * (1 - cellarKeeps(cellar, content)) * 10000) / 10000;

// The same of the Honor and the Odłamki Szczeliny, of which the Kara takes
// prize.taken at most (the author, 1.01.2027: „3 - A i B”): the strongest have
// only weaker ones within reach, and a win there brought them one Odłamek
// (DECISIONS.md, „Najazdy dla najsilniejszych”). Where the Kara comes to its
// limit, the Najeźdźca is still the stronger and wins more often than not, so
// there it takes as much as of the rest, as before.
/**
 * @param {number} ratio
 * @param {Content} content
 * @returns {number}
 */
export function invaderHonor(ratio, content) {
  const { penalty, prize } = invasionRules(content);
  const left = invaderLoot(ratio, content);
  return invaderPenalty(ratio, content) >= penalty.most ? left : Math.max(left, 1 - prize.taken);
}

// The Honor and the Odłamki Szczeliny a win of that worth brings, a
// Najeźdźca's less by its Kara (invaderHonor).
/**
 * @param {number} ratio
 * @param {Side} winner
 * @param {Content} content
 * @returns {{ honor: number, shards: number }}
 */
export function invasionHonor(ratio, winner, content) {
  const { prize } = invasionRules(content);
  const worth = invasionWorth(ratio, winner, content) * (winner === 'invader' ? invaderHonor(ratio, content) : 1);
  return { honor: Math.max(1, Math.round(prize.honor * worth)), shards: Math.max(1, Math.round(prize.shards[winner] * worth)) };
}

// What a won defence brings beside them, the Skrzynia Szczeliny: the gold of
// chest.hours hours of exploring at the character's level, by the win's
// worth; chest.pieces pieces of the materials of the explored place's
// creatures, none rarer than chest.rarest; and, by the same worth, a chance
// of an item of the character's class of the rarity chest.item (the author:
// no mythic, no divine). The same seed, the same chest.
/**
 * @param {{ ratio: number, level: number, classId: string, classLevel: number, wornSlots?: string[], areaId: string, seed: unknown }} won
 * @param {Content} content
 * @returns {{ gold: number, materials: Record<string, number>, item: Record<string, any> | null }}
 */
export function invasionChest({ ratio, level, classId, classLevel, wornSlots = [], areaId, seed }, content) {
  const { chest } = invasionRules(content);
  const worth = invasionWorth(ratio, 'target', content);
  const rng = createRng(`${seed}:invasion-chest`);
  const area = content.areasById[areaId];
  const top = content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === chest.rarest);
  /** @type {Record<string, number>} */
  const materials = {};
  for (let piece = 0; piece < chest.pieces && area; piece += 1) {
    const key = placeMaterial(area, level, rng, content);
    if (!key) break;
    const [material, rarity] = key.split(':');
    const kept = content.rarities[Math.min(top, content.rarities.findIndex((/** @type {{ id: string }} */ one) => one.id === rarity))].id;
    materials[`${material}:${kept}`] = (materials[`${material}:${kept}`] ?? 0) + 1;
  }
  const item = rng.chance(Math.min(1, chest.itemChance * worth)) ? randomItem(level, rng, content, /** @type {any} */ ({ classId, maxClassLevel: classLevel, rarityId: chest.item, filled: new Set(wornSlots) })) : null;
  return { gold: Math.round(chest.hours * worth * exploringHourGold(level, content)), materials, item };
}

// What a lost defence costs, and the Najeźdźca gets: tollShare of the
// exploration's gold, rounded down, and of its creatures' materials all
// together, to the nearest whole piece, the commonest pieces first, so the
// rare ones stay with who found them (an hour's exploration leaves two
// pieces at most, eight hours' about ten). From the exploration as it was
// simulated when it set out (hunts.js, keptRun), before any event at its
// end; nothing from one that ends in a faint, which brings nothing itself,
// nor where none is kept.
/**
 * @param {Record<string, any> | null} hunt
 * @param {number} ratio
 * @param {Content} content
 * @param {number} [cellar] The level of the explorer's cellar (tollShare).
 * @returns {Toll}
 */
export function invasionToll(hunt, ratio, content, cellar = 0) {
  const share = tollShare(ratio, content, cellar);
  const brought = hunt ? faintForfeit(hunt) : null;
  const rank = (/** @type {string} */ key) => content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === key.split(':')[1]);
  /** @type {[string, number][]} */
  const found = Object.entries(brought?.materials ?? {});
  let left = Math.round(found.reduce((sum, [, count]) => sum + count, 0) * share);
  /** @type {Record<string, number>} */
  const materials = {};
  for (const [key, count] of [...found].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))) {
    const taken = Math.min(left, count);
    if (taken > 0) materials[key] = taken;
    left -= taken;
  }
  return { gold: Math.floor(Math.max(0, brought?.gold ?? 0) * share), materials };
}

// The exploration less the toll its lost defence cost, as its report counts
// it: never below none.
/**
 * @template {Record<string, any>} T
 * @param {T} hunt
 * @param {Toll} toll
 * @returns {T}
 */
export function withToll(hunt, toll) {
  const materials = { ...(hunt.materials ?? {}) };
  for (const [key, count] of Object.entries(toll.materials)) {
    const left = (materials[key] ?? 0) - count;
    if (left > 0) materials[key] = left;
    else delete materials[key];
  }
  return { ...hunt, gold: hunt.gold > 0 ? Math.max(0, hunt.gold - toll.gold) : hunt.gold, materials };
}

// The invasions left today of a character that made `made` of them this
// Polish day, a rewanż and one that ended without a fight not counted.
/**
 * @param {number} made
 * @param {Content} content
 * @returns {number}
 */
export const invasionsLeft = (made, content) => Math.max(0, invasionRules(content).limits.made - made);

// The rank a character's Honor gives it: the last of honor.ranks whose Honor
// it has, the next one, or null at the top, and how far it is to it.
/**
 * @param {number} honor
 * @param {Content} content
 * @returns {{ rank: Record<string, any>, next: Record<string, any> | null, share: number }}
 */
export function honorRank(honor, content) {
  /** @type {Record<string, any>[]} */
  const ranks = invasionRules(content).ranks;
  const at = Math.max(0, ranks.findLastIndex((rank) => honor >= rank.honor));
  const next = ranks[at + 1] ?? null;
  return { rank: ranks[at], next, share: next ? (honor - ranks[at].honor) / (next.honor - ranks[at].honor) : 1 };
}

// The places of the Honor that give Punkty Czasu (the author, 28.12.2026: „Za kolejne
// poziomy Honoru i Rangi w Nagrodach z Najazdu powinny być do odebrania rosnące Punkty
// Czasu”), up to the first one ahead of `honor` past the last of honorGifts.steps: from
// there on one each `later.every`.
/**
 * @param {number} honor
 * @param {Content} content
 * @returns {{ honor: number, timePoints: number }[]}
 */
export function honorSteps(honor, content) {
  const { steps, later } = invasionRules(content).honorGifts;
  const last = steps.at(-1).honor;
  const more = honor < last ? 0 : Math.floor((honor - last) / later.every) + 1;
  return [...steps, ...Array.from({ length: more }, (_, index) => ({ honor: last + (index + 1) * later.every, timePoints: later.timePoints }))];
}
