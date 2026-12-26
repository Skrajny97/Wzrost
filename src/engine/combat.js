// @ts-check
// Automatic combat, up to three against three.
// Initiative is a timeline: the time to a unit's next move is inversely
// proportional to its speed, and the unit whose time comes first acts. One
// unit may act at most `maxConsecutiveMoves` times in a row. The party
// finishes off the opponent it can defeat fastest, the front first; monsters
// pick their target at random, front positions more often.
//
// Skills (skills.js) work by their kind: a strike or a sweep replaces a plain
// blow when it is ready (its cooldown has passed and there is mana for it),
// a prayer heals on the unit's move when it is wounded, a blessing or a
// coated blade works from the start of the fight, and a guard, a mana shield
// or a dance of shadows wakes once a fight, the moment HP falls below its
// mark. A guard's armour lasts a few of the unit's own moves, a mana shield
// takes a share of mana at once and holds until its points are spent. A
// fight starts with full mana, or with the mana a unit brings (`mana`: on an
// exploration what the last fight left, hunt.js); the fight's end gives
// each unit's mana back with its HP, and a recorded fight's events carry
// each change of a unit's mana for the playback's mana bar (`mana`, by the
// unit's id). A fight without skills draws the same random numbers as
// before skills existed.
//
// A character may carry potions (potions.js): a healing one is drunk the
// moment HP falls below the player's mark, a mana one when a skill lacks
// mana, a cure the moment the effect it cures lands (an antidote for
// Zatrucie, the burn brew for Oparzenie; it then keeps that effect off to
// the end of the fight) and a fern brew the moment the character faints (it
// rises with a share of its HP), each kind at most once a fight, and each
// effect's cure as a kind of its own. Potions drunk before an exploration
// may also have strengthened its blows (`damageBonus`), coated its blade or
// warded it from magic (`ward`: a share less of every magical blow).
// Potions draw no random numbers of their own.
//
// A monster's blow may also mire its target (`slow`: Ugrzęźnięcie puts off
// its next move, as a skill's slow does), heal the monster by a share of the
// damage (`drain`: Wysysanie), and a monster may take more damage from an
// element (`weak`). The place's trait may make an effect last longer
// (`effectTicks`: Opary torfu). These draw random numbers only for a monster
// that has them, so fights elsewhere stay as they were. A monster may also
// lie in wait (`ambush`, Zasadzka: the monsters move first, as in an
// event's ambush), strike the one standing furthest back (an attack's
// `target: "back"`, Atak na tył szyku: the same one draw as any monster's
// choice of target) or burn the whole party (an effect's `all`, Ognista
// nawałnica: one more chance for each other member). A creature may hide in
// the dark (`hidden`, Ukryty w mroku: the party chooses it only once no
// creature without it fights on; blows at many strike it as any) or strike
// the whole line (an attack's `cleave`, Cios w cały szyk: its chosen target
// at full strength, each other member at that share).
//
// Nawia's creatures (levels 276–350) add to these: a blow may stun its target
// (an attack's `stun`: it loses its next move) or silence it (`silence`: no
// skill on its next move), both kept off by Will as a mire is; a creature may
// strike twice in a move (`hits`), trample the whole foremost row of the
// party (`trample`), lay two effects at once (`dot2`), strike back whoever
// strikes it (`vengeance`), heal a little at the start of each of its moves
// (`regen`), rise once a fight with a share of its HP (`rises`) or change its
// shape, and its blow with it, with each move (`shapes`). The place's trait
// may make any blow miss in the fog (`missChance`: Mgła zaświatów), spells
// stronger (`spellBonus`: Czary Welesa) or every heal weaker (`healMalus`:
// Bez słońca), on both sides. All of them draw random numbers only where they
// are at work, so fights elsewhere stay as they were.
//
// The World Tree's lands (levels 351–425) add two more, on both sides and
// without a random number of their own: an effect may last a move less
// (a negative `effectTicks`: Ałatyr, bleeding), never less than one move,
// and everyone at the front of the formation may fight with a share less
// armour (`frontArmorMalus`: Wicher). The third, Stromizna, is the rest
// between fights (`restMalus`: combatant.js and hunt.js).
//
// Prawia's lands (levels 426–500) add three more: critical blows more often
// (`critBonus`: Szczęście Białoboga), with no number drawn of its own, and a
// blow that lands may stun its target (`stunChance`: Grzmot), kept off by
// Will as a creature's stun, drawing a number only where it is at work; both
// on both sides. The third, Złote jabłka, is the rest between fights
// (`manaRestBonus`: hunt.js). Their creatures may strike their target and
// those standing next to it (an attack's `cleave` with `near`: the share
// only for those in its row or the row right before or behind it), with no
// number drawn of its own.
//
// An evolved character (evolutions.js) brings its trait (`feat`) and the
// evolution's skills. A stance wakes at the start of the character's move,
// besides its blow, and lasts a few of its own moves (a frenzy, a challenge
// that draws the foes' blows, a storm cloud, a falcon, a psalm); a summon
// stands before its summoner and takes the foes' blows meant for it; a mark
// gives its foe an echo of the wounds it takes; a whirl strikes random foes;
// a riposte answers every dodge; a miracle raises a fainted member of the
// party once a fight; a guard or a shield may throw back a share of the
// damage. Their code and state are made only for a fight with an evolved
// character, and only its blows draw random numbers of their own, so every
// other fight stays as it was.
//
// The second forms ("Druga ewolucja klas") add to these: a stance may weaken
// the other side's blows (a roar), harden the whole party's armour (a wall
// of shields), raise the party's damage (a choir), hide its user from every
// blow for a move (a vanishing) or repeat its blows (a shadow double); a
// mark may challenge a foe to a duel or lock a foe as a sure target; a
// summon may strike with its claws or a sword (`physical`), and a character
// has one summon at a time; a shield may cover the whole party or slow its
// attackers; a curse lays a poison on every foe that wears its armour away;
// Harmonia żywiołów strengthens spells with every element used. Their
// traits heal on a kill, block a share of blows, chill with every frost
// spell, set spirits on fire, and raise a foe killed by poison as a
// skeleton that fights on the character's side.
//
// The third forms ("Trzecia ewolucja klas") add to these: a strike may go
// through every foe in the rows behind its target, kill a foe low on HP at
// once (no champion), drain life or blind its target, who then misses some
// of its blows; a sweep may turn twice in a move, stun only the foes in
// front, grow with the HP its user lost, chill deeper, heal the party or
// jump on to another foe; a mark may lock a foe in ice, seal it (more
// damage, no healing) or make it bleed and take critical blows more often;
// a stance may make every shot sure and sharper, raise the party's damage
// with every fallen foe, charge the party's blows with lightning, make the
// party dodge more or the foes miss more; a summon may howl the party's
// blows stronger, root the foes it strikes or charge in with a stunning
// blow, and with Serce puszczy three summons stand at once (one skill, Zew
// zwierząt, calls a pack of two: `pack`); a shield of mana
// may burn, chill or shock those who strike it. Their traits: a share of
// the blows meant for the party taken by the Kolos, a spark that jumps on
// to another foe, a chilled foe frozen by a frost spell, a fallen member of
// the party raised once a fight, the party blessed from the start, one more
// move after a kill, and a fatal blow survived with 1 HP once a fight.
//
// The fifth forms ("Piąta ewolucja klas", 1235) add to these: a fatal blow
// that leaves its Niepowstrzymany standing and unstoppable for a few moves
// (`lastStand`: no blow fells it and nothing takes its moves), healing that
// grows with the HP lost, a glory and a family bonus of a trait shared with
// the whole party, a party that takes less while its Tarcza Świata stands
// (`aura`), shots that pass a share of every armour, a spark's leaps that
// slow too, every spell in the element the foe is weakest to
// (`weakestAll`), chilled foes that freeze a little at each of their moves
// (`frostbite`), every fallen member raised once (`reviveAll`), sacrum that
// burns every foe, the later blows of a foe already seen missing
// (`foresee`), a foe low on HP felled by any blow (`killBelow`), a poison
// that passes on when its foe falls (`spread`) and shadows that repeat each
// blow (`shadows`). Their skills: a stance that wakes below a share of HP,
// a sweep that vanishes or grows with the souls gathered, summons that
// strike with an element or rise again whenever they fall (`returns`), a
// sun that burns (`orb` with an effect), shields that slow, a tomb of ice
// for three, a sentence that goes on from foe to foe (`chain`), a raising
// that heals the party and stops the foes, and a curse that weakens.
//
// The Arena through its mechanics (1271 B) adds a verdict that strikes a
// lone foe at any HP (`loneAny`), a cloud's stronger blow at a lone foe
// (`single`, as a sweep's); in a players' duel every blow hits weaker
// (a unit's `blow`, #469), and what a shield took counts as dealt (`dealt`,
// the duel's judge).
//
// Samotność (2.12.2026) adds a Kleryk form's trait `alone`: more damage to
// creatures for a form that starts the fight with nobody on its side, but
// not on the Postrach Krainy and the Bestia Gildii (`soloBonus` false);
// Leczenie razi (`aloneSmite`, 1487 B) and Ciosy leczą (`aloneSteal`,
// 1489 B) work on the same fights, and at a part beside companions or
// other players' echoes (balance.combat.soloShare).
//
// Strzała przeznaczenia (1486, 4.12.2026) adds to the Mistrz Łuku's trait
// (`coldBlood`): the archer aims at the foe whose blows cost it most for
// each blow it needs to fell it, in any row (`focus`), every foe it kills
// gives a share of its HP back (`killHeal`, as Taniec kosy's blow does) and
// its blows strike elites and champions harder (`bigGame`), but not the
// Postrach Krainy, the Bestia Gildii and the Wyprawa Gildii's guardians
// (`soloBonus` false, as for Samotność).
//
// Wola (28.11.2026) keeps off every control effect of another unit's, as it
// keeps off a creature's stun: a stun, a freeze, a blindness, a slow, a
// chill or a silence from a blow, a skill, a trait, a stance, a shield or a
// summon lands on a character's side with its chance less the target's Will
// (lands). A creature keeps off only what it did before, so the
// explorations go as they went.

// The Rdzeń's large Artefakty (core.js) and the blessings of the Labirynt
// Systemu (labyrinth.js) shape a unit with a few marks of its own: a share
// of every blow's damage back as HP (`lifesteal`), a first own blow that
// cannot be dodged (`firstSure`), the first move of the fight
// (`firstStrike`), a first critical blow (`openingCrit`), a shield of a
// share of the HP at the start (`openingShield`), HP back once a fight below
// a mark (`rally`), and points more of the chances of a critical blow
// (`critChance`) and of a dodge (`dodgeChance`). None of them draws a
// random number, so a fight without them goes as before.

import { damageOf } from './damage-kinds.js';
import { armorPierce, cappedChance, critChance, reduction, spellPower } from './formulas.js';
import { ACTIVE_KINDS, START_KINDS, STANCE_KINDS, WOUND_KINDS } from './skills.js';
import { say, word } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Unit A fighter in a fight: a character, a creature, a companion or a summon, with its state. */
/** @typedef {Record<string, any>} Skill A unit's skill with its state in the fight (ready, used). */
/** @typedef {Record<string, any>} Params A skill's numbers (skill.params). */
/** @typedef {Record<string, any>} Move A blow: plain, or shaped by a skill, a counter, a summon, an echo. */
/** @typedef {Record<string, any>} Dot An effect over time on a unit. */
/** @typedef {Record<string, any>} Stance A stance a skill put on a unit. */
/** @typedef {import('./text.js').Vars} Vars */
/** @typedef {import('./rng.js').Rng} Rng */

// How far back a position stands, for skills that aim at the back.
/** @type {Record<string, number>} */
const DEPTH = { front: 0, middle: 1, back: 2 };
// A plain blow, its marks and a unit without skills: shared, as the threat
// estimate runs many fights.
const PLAIN = /** @type {Move} */ (Object.freeze({}));
const NO_SKILLS = /** @type {any[]} */ (/** @type {unknown} */ (Object.freeze([])));
/** @type {Record<string, string>} */
const SKILL_WORDS = { hit: 'skillHit', crit: 'skillCrit', dodge: 'skillDodge' };
// The elements a summoned elemental chooses from: the one its foe is weakest
// to.
const ELEMENTAL = ['fire', 'frost', 'lightning'];
// The id the skeleton raised by Żniwo goes under in the account, as a
// summon's skill (its figure: the creature "skeleton"; the Władca Nawii's
// upiór Nawii stands as the creature "upior").
export const RISEN = 'risen';
// The share of its HP left at which a blow growing with the user's lost HP
// (Rzeź's `rage`) is at its strongest, unless the skill names its own.
const RAGE_AT = 0.1;
// The miss of a blinded unit (Szpon orła) and of one in an eclipse
// (Zaćmienie): the words of the miss, logged as a dodge.
const MISSES = new Set(['blindMiss', 'eclipseMiss', 'foreseen', 'fogMiss']);

// The texts of a blow: its own words (a summon's, an echo's; one for each
// kind of blow where the blow may miss), a skill's own blow names the skill,
// a sweep's blows name it as the attack, a counter has its own words.
function wordsFor(/** @type {string} */ kind, /** @type {Move} */ move) {
  if (move.words) return typeof move.words === 'string' ? move.words : move.words[kind];
  if (move.counter) return kind === 'crit' ? 'counterCrit' : 'counter';
  return move.own ? SKILL_WORDS[kind] : kind;
}

// A shield takes what it can of a blow or a tick, out of its points: a
// stance's veil first (Skrzydła światłości, Ostoja, Płaszcz zimy: it lasts
// only as long as the stance, #414), then the unit's own (a mana shield,
// Boska ochrona…). Returns the damage they took; each keeps what it took of
// this one (`took`), for its retort and its slow.
function absorb(/** @type {Unit} */ target, /** @type {number} */ amount) {
  let taken = 0;
  for (const layer of [target.veil, target.shield]) {
    if (!layer) continue;
    layer.took = Math.max(0, Math.min(amount - taken, layer.points));
    layer.points -= layer.took;
    taken += layer.took;
  }
  return taken;
}

// What the shields can still take; spent ones say 0.
const shieldLeft = (/** @type {Unit} */ unit) => (unit.shield || unit.veil ? (unit.shield?.points ?? 0) + (unit.veil?.points ?? 0) : undefined);

// A bonus shared out over `members` of a party: each one more takes `crowd`
// of a share (a blessing: 2/3 of it each for two, half for three).
export const sharedBonus = (/** @type {number} */ members, crowd = 0) => 1 / (1 + crowd * (members - 1));

// Pieczęć świętości: a sealed unit heals no more. A foe with a bar of the
// guild's (`healTo`, guild-beast.js) heals no higher than the bar was as the
// fight began.
function restore(/** @type {Unit} */ unit, /** @type {number} */ amount) {
  if (unit.sealed) return 0;
  const healed = Math.max(0, Math.min((unit.healTo ?? unit.maxHp) - unit.hp, Math.round(amount)));
  unit.hp += healed;
  return healed;
}

// The numbers of a skill as a blow.
function blowOf(/** @type {Skill} */ skill, /** @type {Record<string, any>} */ extra) {
  const p = skill.params;
  return {
    skill,
    power: p.power,
    armorIgnore: p.armorIgnore,
    undodgeable: p.undodgeable,
    critBonus: p.critBonus,
    alwaysCrit: p.alwaysCrit,
    category: p.category,
    element: p.element,
    stun: p.stun,
    stunChance: p.stunChance,
    stunLabel: p.stunLabel,
    // Kruszący cios: the stun takes more than one move.
    stunMoves: p.stunMoves,
    // An effect over time from a skill's blow; a sweep's (Wir stali, Deszcz
    // meteorów) on every foe it hits; Pomór's poison weakens the poisoned.
    dot:
      p.dotEffect && (skill.kind === 'strike' || skill.kind === 'sweep')
        ? { effect: p.dotEffect, chance: p.dotChance, power: p.dotPower, ticks: Math.round(p.dotTicks), ...(p.weaken && { weaken: p.weaken }) }
        : undefined,
    // The evolutions' blows: damage split between elements, armour torn off
    // for good, a chill, more against a chilled or a nearly beaten foe, a
    // mark on a family of foes.
    elements: p.elements?.split(' '),
    armorShred: p.armorShred,
    chill: p.chill,
    chilledBonus: p.chilledBonus,
    executeBelow: p.executeBelow,
    executeBonus: p.executeBonus,
    mark: p.mark,
    markTurns: p.markTurns,
    markFamily: p.markFamily,
    // The third forms' blows: more the less HP its user has left (Rzeź), a
    // chill that weakens the chilled (Kataklizm), a stun only for the foes
    // in front (Trzęsienie ziemi), more against a family (Sąd ostateczny),
    // life drained (Dotyk śmierci), a foe low on HP killed at once (Cios
    // ostateczny) and a blinded foe (Szpon orła).
    rage: p.rage,
    rageAt: p.rageAt,
    chillWeaken: p.chillWeaken,
    stunFront: p.stunFront,
    family: p.family,
    familyBonus: p.familyBonus,
    drain: p.drain,
    // The most one use of a drain gives back, of the maximum HP, on however
    // many foes (`most`, as the shields have).
    drainMost: p.drain ? p.most : undefined,
    killBelow: p.killBelow,
    blind: p.blind,
    blindTurns: p.blindTurns,
    // The fourth forms' blows: boulders that stun the foe in front (Pierwotny
    // chaos) and HP for every foe a blow kills (Taniec kosy).
    frontStun: p.frontStun,
    killHeal: p.killHeal,
    ...extra,
  };
}

function marksOf(/** @type {Move} */ move) {
  if (move === PLAIN) return PLAIN;
  /** @type {Record<string, any>} */
  const marks = move.skill ? { skill: move.skill.id, skillName: move.skill.name } : {};
  if (move.counter) marks.counter = true;
  if (move.sweep) marks.sweep = true;
  // A blow that went on through its target into another (Przebijający
  // strzał, Strzał w serce, Miażdżący cios, Mistrzowski strzał): a blow at
  // many, which strikes a hidden creature as any (Ukryty w mroku).
  if (move.pierced) marks.pierced = true;
  // A blow of a pack's summon (Zew zwierząt, Gaj wieków): its place in the
  // pack, so the playback knows which card strikes.
  if (move.summonOrder) marks.summonOrder = move.summonOrder;
  return marks;
}

// A skill that works only on the first move (Strzał z ukrycia) goes before
// the others, so another ready skill does not take that move.
const openersFirst = (/** @type {Skill[]} */ skills) =>
  skills.some((/** @type {Skill} */ skill) => skill.params.opener) ? [...skills.filter((/** @type {Skill} */ skill) => skill.params.opener), ...skills.filter((/** @type {Skill} */ skill) => !skill.params.opener)] : skills;

// Every fighter has the same fields in the same order, whatever it brings to
// the fight (blankFighter): the engine then reads them all one way. With
// only the fields of its own, each creature, companion, summoner and form
// was of another shape, seventeen of them in one estimate of a threat, and a
// third of its time went on finding their fields (24.12.2026, players: „tak
// długo szacuje procenty”). A field missing here still works, only slower.
/** @returns {Record<string, any>} */
const blankFighter = () => ({
  id: undefined, side: undefined, name: undefined, isPlayer: undefined, family: undefined, elite: undefined, champion: undefined, position: undefined,
  level: undefined, maxHp: undefined, hp: undefined, weapon: undefined, scalingValue: undefined, damageScale: undefined, armor: undefined,
  magicResist: undefined, dodgeRating: undefined, dodgeChance: undefined, critRating: undefined, critChance: undefined, critCurve: undefined,
  critPower: undefined, willRating: undefined, speed: undefined, skills: undefined, recovery: undefined, regen: undefined, mana: undefined,
  maxMana: undefined, healTo: undefined, wisdom: undefined, skillPower: undefined, wisdomForce: undefined, summonForce: undefined, potionBonus: undefined, potions: undefined,
  trophies: undefined, feat: undefined, blow: undefined, order: undefined, dots: undefined, interval: undefined, next: undefined, moves: undefined,
  damageBonus: undefined, guard: undefined, shield: undefined, veil: undefined, evade: undefined, shelter: undefined, stances: undefined,
  summons: undefined, riposte: undefined, struck: undefined, nextBlow: undefined, chilled: undefined, marked: undefined, doom: undefined,
  focus: undefined, nextCrit: undefined, harmony: undefined, blinded: undefined, frozen: undefined, sealed: undefined, bloodMark: undefined,
  spared: undefined, raised: undefined, extraMove: undefined, silenced: undefined, taunted: undefined, cured: undefined, unbroken: undefined,
  fallen: undefined, rallied: undefined, rally: undefined, openedCrit: undefined, firstSureUsed: undefined, stood: undefined, watched: undefined,
  reborn: undefined, rescued: undefined, foreseen: undefined, souls: undefined, sundered: undefined, soloSmite: undefined, aloneSteal: undefined,
  aloneBonus: undefined, elementResist: undefined, coreMagicPierce: undefined, coreArmorPierce: undefined, summonRootScale: undefined,
  rallyBelow: undefined, openingShield: undefined, openingCrit: undefined, firstSure: undefined, firstStrike: undefined, lifesteal: undefined,
  wound: undefined, ward: undefined, weak: undefined, groupFactor: undefined, vengeance: undefined, rises: undefined, shapes: undefined,
  shapeTurn: undefined, hidden: undefined, ambush: undefined, wanted: undefined, monsterId: undefined, classId: undefined, appearance: undefined,
  skin: undefined, evolution: undefined, companion: undefined, companionForm: undefined, formStage: undefined, outfit: undefined, form: undefined,
});

// `maxActions`: the moves after which a fight ends undecided (won: null),
// balance.combat's unless a fight has its own (an Arena duel, pvp-arena.js).
// `until`: the time after which it does, for a fight of a set length: nobody
// moves later (real-damage.js); no end by time without one.
// `even`: both sides are players' characters and pick their targets as the
// allies do (the guild wars' battles of five on five, guild-wars.js); else
// the foes, creatures, pick theirs at random by position, and two equal
// teams of characters were not equal: the allies won four battles in five.
// `soloBonus`: false for an attack on a boss whose damage goes into a bar
// shared by many (the Postrach Krainy, world-boss.js; the Bestia Gildii,
// guild-beast.js), where the Kleryk's Samotność does not count (1407 B).
// `duel`: the players' duels' own rules (settlement.json arena.duel, 1498
// A; the Arena and the sieges' fights, pvp-arena.js, and the guild wars'
// battles, guild-wars.js), or null: from move `healFade.from` on, every
// heal gives back `healFade.perMove` less a move, so none from the move it
// reaches nothing (the moves of a duel of two: a battle of more counts its
// moves for every two fighters). The author, 8.12.2026, 1498 A: the forms
// that heal most could heal till the judge's last move. A reflection's cap
// (1498 A: a reflection grew with the rival's blows, so better gear turned
// against its wearer) is balance.combat.reflectCap since #414, for every
// fight, a shield's retort included; `duel.reflectCap` can still set one of
// a fight's own (the tools' trials).
// With `summonHp` or `summonPower` set, a summon has that share of its HP,
// or of its blows and poison, in a players' duel; `summonStages`: only the
// summons of the forms up to that stage (1711 A, 12.12.2026: the blows and
// poison of the summons of the forms of stages 1–3 at 70%, their HP whole;
// the forms of stages 4 and 5 untouched until they fight on the Arena).
// Everything a unit heals, shields or rises with counts from its HP (#414).
// A unit's `blow` (#469, the author, 18.12.2026: „tak żeby wszystkie ciosy
// biły troche słabiej”): the share of each of its blows, poisons and spells,
// and its summons', in a players' duel, which goes `tempo` times slower so
// (duelist in pvp-arena.js), each fighter with the HP of its card. What
// counts in blows rather than in HP shrinks with them: its mana shield's
// points, so that a duel goes as it went when the duelists' HP grew `tempo`
// times instead (1495 A to #469). A summon has its whole HP there too, as
// its skill says, and a blow that falls on it strikes whole, as on an
// exploration (summonTakes; #491, a player: „Czemu na arenie upiory mają 8k
// hp?”, when its share of the HP was less by as much as the blows), so it
// takes as many blows as anywhere else (1271 B).
const duelBlow = (/** @type {any} */ unit) => unit.blow ?? 1;

// What a skill that only heals or shields has (fadedAway in simulateFight).
const FADING_KEYS = new Set(['heal', 'hot', 'hotTurns', 'regen', 'party', 'cleanse', 'turns', 'words', 'below', 'partyShield', 'retort', 'slow', 'guard', 'pool', 'ratio', 'most', 'reflect', 'burn', 'burnTicks', 'frost', 'shock', 'shockLabel', 'miracle']);
// What a blow's words would name, in a fight nobody will read.
const NO_WORDS = Object.freeze({});

/**
 * @param {{ allies: Unit[], enemies: Unit[], rng: Rng, content: Content, record?: boolean, trait?: Record<string, any> | null, ambush?: boolean, maxActions?: number | null, until?: number | null, even?: boolean, soloBonus?: boolean, duel?: { healFade?: { from: number, perMove: number } | null, reflectCap?: number | null, solo?: number, summonHp?: number, summonPower?: number, summonStages?: number } | null }} fight
 */
export function simulateFight({ allies, enemies, rng, content, record = false, trait = null, ambush = false, maxActions = null, until = null, even = false, soloBonus = true, duel = null }) {
  const balance = content.balance;
  // The share of a summoner's summons' blows and poison in a players' duel
  // (`duel.summonPower`, 1711 A): its form's stage up to
  // `duel.summonStages` (all stages where the rules name none), 1 outside
  // the duels. A companion's stage is its form's (`formStage`, as it keeps
  // its own look, companionCombatant).
  const summonShare = (/** @type {any} */ summoner) => {
    if (!duel?.summonPower) return 1;
    const stage = summoner.formStage ?? (summoner.evolution ? (content.evolutionsById[summoner.evolution]?.stage ?? 1) : 1);
    return stage <= (duel.summonStages ?? Infinity) ? duel.summonPower : 1;
  };
  // The share of a summon's HP in a players' duel: the rules'
  // (`duel.summonHp`), its whole HP where they name none (#491).
  const summonHpShare = duel?.summonHp ?? 1;
  const tuning = balance.combat;
  const actionLimit = maxActions ?? tuning.maxActions;
  const texts = content.texts;
  // Whether the resistances to the elements from the armour's zaklęcia
  // żywiołu also guard against the creatures' blows of the elements (#342,
  // 1876 A: `creatureAttacks` in settlement.json's imbue).
  const guardsCreatures = Boolean(content.settlement?.imbue?.creatureAttacks);
  // Bez słońca (the place's trait `healMalus`): every heal of the fight, on
  // both sides (skills, potions, drained life, a spring's water), gives back
  // a share less. Elsewhere the amount stays exactly as it was.
  const sunless = 1 - (trait?.healMalus ?? 0);
  // A duel's heals fade from healFade.from on (`duel`, 1498 A), and since
  // #414 every shield as well (a skill's, a party's veil, a mana shield),
  // so that no form holds out till the judge's last move behind them.
  const fade = duel?.healFade ?? null;
  const pace = 2 / Math.max(2, allies.length + enemies.length);
  const faded = () => (fade ? Math.max(0, 1 - fade.perMove * Math.max(0, actions * pace - fade.from)) : 1);
  // A skill that only heals or shields, or works only through its shield
  // (a veil's retort and slow, a mana shield's reflection and elements),
  // gives nothing once the fade has reached nothing, so it is not used
  // then (#414: no skill used where it does nothing); its other numbers
  // only say how it works.
  const fadedAway = (/** @type {Record<string, any>} */ skill) =>
    faded() === 0 && (skill.kind === 'heal' || skill.kind === 'shield' || skill.kind === 'stance') && Object.keys(skill.params ?? {}).every((key) => FADING_KEYS.has(key));
  // Głębokie rany (#532, a Rdzeń's trait): every heal of a unit, of any
  // kind, gives back the biggest share less any living foe of it brings.
  const healCut = (/** @type {Unit} */ unit) => {
    if (!wounding) return 1;
    let most = 0;
    for (const other of units) if (other.side !== unit.side && other.hp > 0 && (other.wound ?? 0) > most) most = other.wound;
    return 1 - most;
  };
  const heal = (/** @type {Unit} */ unit, /** @type {number} */ amount) => restore(unit, amount * sunless * faded() * healCut(unit));
  // Life drained by a skill on many foes (Lament dusz, Mgła Nawii, Pomór):
  // one use gives back at most `drainMost` of the maximum HP in all, the
  // rest of it is lost (23.12.2026: up to 98% in one use on a Tower's floor).
  const drained = (/** @type {Unit} */ unit, /** @type {Move} */ move, /** @type {number} */ amount, /** @type {number} */ t) => {
    if (!move.drainMost) return amount;
    if (unit.drain?.t !== t || unit.drain.move !== unit.moves || unit.drain.skill !== move.skill) unit.drain = { t, move: unit.moves, skill: move.skill, left: move.drainMost * unit.maxHp };
    const given = Math.min(amount, unit.drain.left);
    unit.drain.left -= given;
    return given;
  };
  // A rise from fainting with a share of the HP (Cud, Cudowne ocalenie,
  // Wieczna chwała) is a heal like any other (#414): Bez słońca takes its
  // share and a duel's fade too, down to the 1 HP every such rise leaves.
  const riseHp = (/** @type {Unit} */ unit, /** @type {number} */ share) => Math.max(1, Math.round(share * unit.maxHp * sunless * faded() * healCut(unit)));
  // An evolved character's trait and skills get their code and state only in
  // a fight with one.
  const evolving = allies.some((/** @type {Unit} */ unit) => unit.feat) || enemies.some((/** @type {Unit} */ unit) => unit.feat);
  // The skills' code and state are made only for a fight where someone has
  // a skill: the threat estimate runs many fights without any.
  const skilled = evolving || allies.some((/** @type {Unit} */ unit) => unit.skills?.length) || enemies.some((/** @type {Unit} */ unit) => unit.skills?.length);
  // Wicher (the place's trait `frontArmorMalus`): everyone standing at the
  // front of the formation, on both sides, fights with a share less armour.
  const gale = trait?.frontArmorMalus ?? 0;
  const wounding = allies.some((/** @type {Unit} */ unit) => unit.wound) || enemies.some((/** @type {Unit} */ unit) => unit.wound);
  /** @type {Unit[]} */
  const units = [...allies, ...enemies].map((unit, order) => Object.assign(blankFighter(), unit, {
    // Every blow of a unit, and of its summons, goes by its damageScale.
    ...(unit.blow && { damageScale: unit.damageScale * unit.blow }),
    ...(gale > 0 && unit.position === 'front' && { armor: Math.round(unit.armor * (1 - gale)) }),
    order,
    dots: [],
    interval: tuning.moveTime / unit.speed,
    next: 0,
    skills: unit.skills?.length ? openersFirst(unit.skills.map((/** @type {Skill} */ skill) => ({ ...skill, ready: 0, used: false }))) : NO_SKILLS,
  }));
  // For skills: the fight's mana (full, or what the unit brings, never more
  // than its most), the unit's own moves so far and the effects of the
  // skills that woke; each skill knows the move it is ready again from.
  if (skilled) {
    for (const unit of units) Object.assign(unit, { mana: Math.min(unit.maxMana ?? 0, unit.mana ?? unit.maxMana ?? 0), moves: 0, damageBonus: unit.damageBonus ?? 0, guard: null, shield: null, veil: null, evade: null });
  }
  // For evolutions: the unit's stances and summons (the one in front first),
  // its riposte, how many of its blows landed yet (Zimna krew, Sokole oko)
  // and the bonus of its next blow (Krok cienia), and what the evolutions'
  // skills left on it: a chill, a mark, a mark of death, a duel or a lock
  // (focus), a sure critical blow after a vanishing (nextCrit) and the
  // elements its spells used (Harmonia żywiołów); the third forms': a
  // blindness, a tomb of ice (frozen), a seal, a blood mark, whether its
  // Nieśmiertelność (spared) and its Cudowne ocalenie (raised) are spent,
  // and a kill that earned it one more move (extraMove).
  if (evolving) {
    for (const unit of units) {
      Object.assign(unit, {
        stances: [],
        summons: [],
        riposte: null,
        struck: 0,
        nextBlow: 0,
        chilled: null,
        marked: null,
        doom: null,
        focus: null,
        nextCrit: null,
        harmony: null,
        blinded: null,
        frozen: null,
        sealed: null,
        bloodMark: null,
        spared: false,
        raised: false,
        extraMove: false,
      });
    }
  }
  // The units whose trait every blow asks about, found once: a unit's trait
  // stays the same through the fight, and most fights have none of these
  // (24.12.2026: the estimates fight thousands of fights).
  const withTrait = (/** @type {string} */ key) => (evolving ? units.filter((unit) => unit.feat?.[key]) : []);
  const sharers = withTrait('party');
  const shelterers = withTrait('aura');
  const firstMissers = withTrait('firstMiss');
  const foreseers = withTrait('foresee');
  const interceptors = withTrait('intercept');
  const freezers = withTrait('freeze');
  const lurers = withTrait('lure');
  // Osłona Rdzenia and Osłona Systemu: a shield of a share of the unit's HP
  // from the start, as a mana shield's, until its points are spent.
  for (const unit of units) if (unit.openingShield) unit.shield = { points: Math.max(1, Math.round(unit.maxHp * unit.openingShield)) };
  for (const unit of units) unit.next = unit.interval * (0.5 + 0.5 * rng.next());
  // Pierwszy ruch (the Rdzeń): the unit moves before every other one's first
  // move, with no draw of its own.
  if (units.some((unit) => unit.firstStrike)) {
    const first = Math.min(...units.map((unit) => unit.next));
    for (const unit of units) if (unit.firstStrike) unit.next = Math.max(0, first - 1);
  }
  // An ambush (an event's, events.js, or Zasadzka, 464: a creature that lies
  // in wait, `ambush` in monsters.json, wherever it fights): every enemy
  // moves before the allies' first move. It draws no random numbers.
  const lurker = enemies.find((/** @type {Unit} */ unit) => unit.ambush);
  if (ambush || lurker) {
    const last = Math.max(...units.filter((unit) => unit.side === 'enemy').map((unit) => unit.next));
    for (const unit of units) if (unit.side === 'ally') unit.next = Math.max(unit.next, last + 1);
  }

  /** @type {Record<string, any>[]} */
  const events = [];
  // The potions drunk, by id, the unit that drank each (`drinkers`, in the
  // same order: on a Drużyna's trip every player drinks from its own bag)
  // and which unit drank which kind already.
  /** @type {string[]} */
  const drunk = [];
  /** @type {string[]} */
  const drinkers = [];
  const drank = new Set();
  const dealt = Object.fromEntries(units.map((unit) => [unit.id, 0]));
  const taken = Object.fromEntries(units.map((unit) => [unit.id, 0]));
  // The least HP each unit had in a players' duel, whatever it healed or rose
  // with since: what a Podbój's defender keeps on its bar (conquest.js). Not
  // counted in other fights: the threat estimate runs many of them.
  const lowest = duel ? Object.fromEntries(units.map((unit) => [unit.id, unit.hp])) : null;
  let actions = 0;
  // The time of the last move.
  let clock = 0;
  let lastActor = null;
  let streak = 0;

  // Events and their texts are built only for a fight that is recorded: the
  // threat estimate runs many fights that nobody reads.
  // The playback's mana bars (21.11.2026): an event carries the mana of each
  // unit whose mana changed since the event before it (`mana`, by the unit's
  // id: a skill paid, a mana potion, a mana shield's share of mana, the mana
  // the trait Arkana gives back each move), so the bars move with the fight;
  // each bar starts from the unit's view (combatantView's `mana`, as the
  // fight starts it). Only a fight with skills spends or gives mana.
  /** @type {Map<Unit, number> | null} */
  const shownMana = record && skilled ? new Map(units.filter((unit) => unit.maxMana > 0).map((unit) => [unit, unit.mana])) : null;
  const log = (/** @type {() => Record<string, any>} */ event) => {
    if (!record) return;
    const entry = event();
    if (shownMana) {
      for (const [unit, shown] of shownMana) {
        if (unit.mana === shown) continue;
        shownMana.set(unit, unit.mana);
        entry.mana = { ...entry.mana, [unit.id]: unit.mana };
      }
    }
    events.push(entry);
  };
  // Zasadzka: the playback opens with the creature that lay in wait.
  if (lurker) log(() => ({ t: 0, kind: 'ambush', actor: lurker.id, text: say(texts, 'ambush', 0, { actor: lurker.name }) }));
  const earliest = (/** @type {Unit[]} */ list) =>
    list.reduce((/** @type {Unit | null} */ best, /** @type {Unit} */ unit) => {
      if (!best) return unit;
      if (unit.next !== best.next) return unit.next < best.next ? unit : best;
      if (unit.speed !== best.speed) return unit.speed > best.speed ? unit : best;
      return unit.order < best.order ? unit : best;
    }, /** @type {Unit | null} */ (null));

  // Gniew wulkanu (the Niepowstrzymany's `lastStand`): for a few of its moves
  // after the fatal blow no blow fells it (1 HP stays) and nothing takes its
  // moves (a stun, a slow, a freeze or a silence). `unbroken`: the move it
  // lasts until, set only once the trait wakes.
  const unstoppable = (/** @type {Unit} */ unit) => unit.unbroken > unit.moves;
  // What of `amount` a unit can lose: all of it, but 1 HP stays with an
  // unstoppable one, so the log tells what it lost.
  const bearable = (/** @type {Unit} */ unit, /** @type {number} */ amount) => (unstoppable(unit) ? Math.min(amount, Math.max(0, unit.hp - 1)) : amount);
  // Wola: the share of `actor`'s effects `target` keeps off, by its Will
  // against `actor`'s level, at most willCap.
  const willOf = (/** @type {Unit} */ actor, /** @type {Unit} */ target) => cappedChance(target.willRating, actor.level, tuning.willCap, balance);
  // Wola keeps off every control effect too (the author, 28.11.2026: „Wola
  // powinna chronić przed zamrożeniem i innymi efektami kontroli”): a stun,
  // a freeze, a blindness, a slow, a chill or a silence of another unit's,
  // from its blow, skill, trait, stance, shield or summon, lands with its
  // chance less the target's Will. Only a character's side keeps them off
  // so (characters, the members of a Drużyna, the Arena's and the guild
  // wars' rivals, companions); a creature's Will keeps off
  // what it always did (an effect over time, applyDot), so the explorations
  // go as before. A sure effect on a target without Will draws no number.
  // Wieczna zima (the Lodowy Bóg's trait, `willPierce`; 1282 C): its control
  // effects pass that share of the target's Will.
  const lands = (/** @type {Unit} */ actor, /** @type {Unit} */ target, chance = 1) => {
    const resisted = target.monsterId ? 0 : willOf(actor, target) * (1 - (actor.feat?.willPierce ?? 0));
    const odds = chance * (1 - resisted);
    return odds >= 1 || rng.chance(odds);
  };
  // A control effect that takes or puts off moves (a stun, a freeze, a
  // slow, a silence): never on an unstoppable unit.
  const stops = (/** @type {Unit} */ actor, /** @type {Unit} */ target, chance = 1) => !unstoppable(target) && lands(actor, target, chance);
  const damage = (/** @type {Unit} */ target, /** @type {number} */ amount, /** @type {string | undefined} */ source) => {
    target.hp = Math.max(unstoppable(target) ? 1 : 0, target.hp - amount);
    if (source) dealt[source] += amount;
    taken[target.id] += amount;
    if (lowest && target.hp < lowest[target.id]) lowest[target.id] = target.hp;
    // Znak śmierci keeps count of what its foe takes.
    if (target.doom) target.doom.taken += amount;
  };
  // What a shield took of a unit's blow or effect counts as dealt by it too
  // (the players' duels' judge weighs what each side took, 1271 B); the HP
  // the target lost stays as it was.
  const shieldTook = (/** @type {string | undefined} */ source, /** @type {number} */ amount) => {
    if (source && amount > 0) dealt[source] += amount;
  };

  // Borowina (the place's trait `healBonus`): the allies' healing, by
  // skills and potions, gives back a share more HP. No random numbers.
  const mend = (/** @type {Unit} */ unit, /** @type {number} */ amount) => heal(unit, unit.side === 'ally' ? amount * (1 + (trait?.healBonus ?? 0)) : amount);

  // A potion of a kind (`heal`, `mana`, `cure` or `revive`) the unit carries
  // and has not drunk yet in this fight; of the cures the one for the effect
  // `cures` (an antidote for Zatrucie, the burn brew for Oparzenie), each
  // once a fight. Gives whether it drank. A healing or mana potion restores
  // its share of the maximum HP or mana, a share more with the unit's
  // Mądrość (`potionBonus`, combatant.js).
  const drink = (/** @type {Unit} */ unit, /** @type {string} */ kind, /** @type {number} */ t, /** @type {string | null} */ cures = null) => {
    const potion = kind === 'cure' ? unit.potions?.cure?.[/** @type {string} */ (cures)] : unit.potions?.[kind];
    const once = kind === 'cure' ? `${unit.id}:cure:${cures}` : `${unit.id}:${kind}`;
    if (!potion || drank.has(once)) return false;
    drank.add(once);
    drunk.push(potion.id);
    drinkers.push(unit.id);
    const vars = { actor: unit.name, potion: potion.accusative };
    const potionTexts = content.potionUse.texts;
    const power = 1 + (unit.potionBonus ?? 0);
    if (kind === 'heal') {
      const amount = mend(unit, potion.amount * power * unit.maxHp);
      log(() => ({ t, kind: 'potion', effect: 'heal', actor: unit.id, target: unit.id, potion: potion.id, amount, hp: unit.hp, text: say(potionTexts, 'drinkHeal', actions, { ...vars, amount }) }));
    } else if (kind === 'cure') {
      // The effect goes and stays off to the end of the fight.
      const effect = content.effectsById[potion.cures];
      unit.dots = unit.dots.filter((/** @type {Dot} */ dot) => dot.effect !== effect.id);
      unit.cured = [...(unit.cured ?? []), effect.id];
      log(() => ({ t, kind: 'potion', effect: 'cure', actor: unit.id, target: unit.id, potion: potion.id, cleared: effect.name, hp: unit.hp, text: say(potionTexts, 'drinkCure', actions, { ...vars, effect: effect.name }) }));
    } else if (kind === 'revive') {
      unit.hp = Math.max(1, Math.round(potion.amount * unit.maxHp));
      const amount = unit.hp;
      log(() => ({ t, kind: 'potion', effect: 'revive', actor: unit.id, target: unit.id, potion: potion.id, amount, hp: unit.hp, text: say(potionTexts, 'drinkRevive', actions, { ...vars, amount }) }));
    } else {
      const before = unit.mana;
      unit.mana = Math.min(unit.maxMana ?? 0, unit.mana + Math.round(potion.amount * power * (unit.maxMana ?? 0)));
      const amount = unit.mana - before;
      log(() => ({ t, kind: 'potion', effect: 'mana', actor: unit.id, target: unit.id, potion: potion.id, amount, hp: unit.hp, text: say(potionTexts, 'drinkMana', actions, { ...vars, amount }) }));
    }
    return true;
  };

  // A healing potion the moment HP falls below the player's mark.
  const healPotion = (/** @type {Unit} */ unit, /** @type {number} */ t) => {
    // Not while sealed: the potion would be drunk for nothing.
    if (unit.hp > 0 && !unit.sealed && unit.hp < unit.potions.heal.below * unit.maxHp) drink(unit, 'heal', t);
  };

  // Mana enough for `need`, from a mana potion when short of it.
  const manaFor = (/** @type {Unit} */ unit, /** @type {number} */ need, /** @type {number} */ t) => unit.mana >= need || (Boolean(unit.potions?.mana) && drink(unit, 'mana', t) && unit.mana >= need);

  // The names of `list` for a line: "A, B i C" ("A, B and C").
  const named = (/** @type {Unit[]} */ list) => {
    const names = list.map((unit) => unit.name);
    return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')}${word(content, ' i ')}${names.at(-1)}`;
  };
  // Odwrócenie losu and Przeznaczenie: every foe of `actor` loses its next
  // move, but its Will may keep that off (stops). The line names the foes
  // that lost it, unless all of them did, and is gone when none did.
  const stopFoes = (/** @type {Unit} */ actor, /** @type {Skill} */ skill, /** @type {number} */ t) => {
    const living = units.filter((foe) => foe.side !== actor.side && foe.hp > 0);
    const stopped = living.filter((foe) => stops(actor, foe));
    for (const foe of stopped) foe.next += foe.interval;
    if (stopped.length === 0) return;
    const words = stopped.length === living.length ? 'fateReversed' : stopped.length === 1 ? 'fateReversedOne' : 'fateReversedMany';
    log(() => ({
      t,
      kind: 'skill',
      actor: actor.id,
      skill: skill.id,
      skillName: skill.name,
      targets: stopped.map((foe) => foe.id),
      text: say(texts, words, actions, { actor: actor.name, skill: skill.name, targets: named(stopped) }),
    }));
  };

  // Odwrócenie losu (3005 A, `after*`) and Przeznaczenie, which grows out of
  // it: for a few of its user's moves the party heals every move and strikes
  // harder, as under Proroka Hymn.
  const fateHymn = (/** @type {Unit} */ actor, /** @type {Skill} */ skill, /** @type {number} */ t) => {
    const p = skill.params;
    const turns = Math.round(p.afterTurns);
    actor.stances.push({ skill, until: actor.moves + 1 + turns, regen: true, heal: p.afterHeal, chorus: p.afterChorus });
    log(() => ({ t, kind: 'skill', actor: actor.id, target: actor.id, skill: skill.id, skillName: skill.name, text: say(texts, 'fateHymn', actions, { turns, heal: Math.round(p.afterHeal * 100), chorus: Math.round(p.afterChorus * 100) }) }));
  };

  // Cud: the moment a member of the party faints, a member with the miracle
  // and mana for it (the fainted one too) raises it, once a fight. Aura
  // życia has a Cud of its own (`miracle`, 3006 A), with less HP than
  // Uzdrowiciel's, once a fight as well.
  const miracle = (/** @type {Unit} */ unit, /** @type {number} */ t) => {
    for (const saint of units) {
      if (saint.side !== unit.side || (saint.hp <= 0 && saint !== unit)) continue;
      const skill = saint.skills.find((/** @type {Skill} */ each) => (each.kind === 'miracle' ? !each.used : each.params?.miracle !== undefined && !each.raised));
      if (!skill || !manaFor(saint, skill.mana, t)) continue;
      const own = skill.kind === 'miracle';
      if (own) skill.used = true;
      else skill.raised = true;
      saint.mana -= skill.mana;
      unit.hp = riseHp(unit, own ? skill.params.hp : skill.params.miracle);
      const amount = unit.hp;
      log(() => ({
        t,
        kind: 'heal',
        actor: saint.id,
        target: unit.id,
        skill: skill.id,
        skillName: skill.name,
        amount,
        hp: unit.hp,
        text: say(texts, 'miracle', actions, { actor: saint.name, skill: skill.name, target: unit.name, amount }),
      }));
      // Przeznaczenie: the rest of the party heals too, and every foe loses
      // its next move (not Aura życia: its `heal` is its every move's).
      const p = skill.params;
      if (own && p.heal) {
        for (const member of units) {
          if (member.side !== unit.side || member.hp <= 0 || member === unit) continue;
          const healed = mend(member, p.heal * member.maxHp);
          if (healed > 0) log(() => ({ t, kind: 'heal', actor: saint.id, target: member.id, skill: skill.id, skillName: skill.name, amount: healed, hp: member.hp, text: say(texts, 'regen', actions, { skill: skill.name, target: member.name, amount: healed }) }));
        }
      }
      if (own && p.stunFoes) stopFoes(saint, skill, t);
      // It grows out of Odwrócenie losu, so what that does after it goes on.
      if (own && p.afterTurns) fateHymn(saint, skill, t);
      return true;
    }
    return false;
  };

  // Nieśmiertelność: once a fight, what would kill the Licz leaves it with
  // 1 HP.
  const undying = (/** @type {Unit} */ unit, /** @type {number} */ t) => {
    if (!unit.feat?.undying || unit.spared) return false;
    unit.spared = true;
    // Wieczna chwała: the Nieśmiertelny rises with a share of its HP at once.
    const rise = unit.feat.undyingHeal ? riseHp(unit, unit.feat.undyingHeal) : 1;
    unit.hp = rise;
    log(() => ({ t, kind: 'drain', actor: unit.id, target: unit.id, amount: rise, hp: unit.hp, text: say(texts, rise > 1 ? 'undyingRise' : 'undying', actions, { actor: unit.name, trait: unit.feat.name, amount: rise }) }));
    return true;
  };

  // Gniew wulkanu: once a fight, what would kill the Niepowstrzymany leaves
  // it with 1 HP, and for a few of its moves no blow fells it and nothing
  // stops it (unstoppable).
  const lastStand = (/** @type {Unit} */ unit, /** @type {number} */ t) => {
    if (!unit.feat?.lastStand || unit.stood) return false;
    unit.stood = true;
    const turns = Math.round(unit.feat.lastStand);
    unit.hp = 1;
    unit.unbroken = unit.moves + turns;
    log(() => ({ t, kind: 'drain', actor: unit.id, target: unit.id, amount: 1, hp: unit.hp, text: say(texts, 'lastStand', actions, { actor: unit.name, trait: unit.feat.name, turns }) }));
    return true;
  };

  // Cudowne ocalenie: once a fight, the moment a member of the party faints,
  // a Święty of the party (the fainted one too) raises it with a share of
  // its HP, without mana. Chór serafinów (`reviveAll`): every fallen member
  // of the party once, not one a fight.
  const rescue = (/** @type {Unit} */ unit, /** @type {number} */ t) => {
    for (const saint of units) {
      if (saint.side !== unit.side || !saint.feat?.revive || (saint.feat.reviveAll ? unit.rescued : saint.raised) || (saint.hp <= 0 && saint !== unit)) continue;
      if (saint.feat.reviveAll) unit.rescued = true;
      else saint.raised = true;
      unit.hp = riseHp(unit, saint.feat.revive);
      const amount = unit.hp;
      log(() => ({
        t,
        kind: 'heal',
        actor: saint.id,
        target: unit.id,
        skillName: saint.feat.name,
        amount,
        hp: unit.hp,
        text: say(texts, 'rescued', actions, { actor: saint.name, trait: saint.feat.name, target: unit.name, amount }),
      }));
      return true;
    }
    return false;
  };

  // Kościej Nieśmiertelny (a creature's `rises`): once a fight, what would
  // kill it leaves it standing again with a share of its HP. Draws no random
  // numbers.
  const reborn = (/** @type {Unit} */ unit, /** @type {number} */ t) => {
    if (!unit.rises || unit.reborn) return false;
    unit.reborn = true;
    unit.hp = Math.max(1, Math.round(unit.rises * unit.maxHp));
    const amount = unit.hp;
    log(() => ({ t, kind: 'drain', actor: unit.id, target: unit.id, amount, hp: unit.hp, text: say(texts, 'deathless', actions, { actor: unit.name, amount }) }));
    return true;
  };

  // Nieśmiertelność, a miracle, Cudowne ocalenie or a fern brew the moment
  // the unit faints: it rises instead; Kościej too, once.
  const revived = (/** @type {Unit} */ unit, /** @type {number} */ t) =>
    reborn(unit, t) || (evolving && (undying(unit, t) || lastStand(unit, t) || miracle(unit, t) || rescue(unit, t))) || (Boolean(unit.potions?.revive) && drink(unit, 'revive', t));

  // Owacja: every foe that falls heals each living one of the other side
  // with the trait by a share of its HP; Boska chwała (`party`) heals its
  // whole party so.
  const ovation = (/** @type {Unit} */ fallen, /** @type {number} */ t) => {
    for (const unit of units) {
      if (unit.side === fallen.side || unit.hp <= 0 || unit.feat?.kind !== 'spectacle' || !unit.feat.heal) continue;
      const party = unit.feat.party ? units.filter((member) => member.side === unit.side && member.hp > 0) : [unit];
      for (const member of party) {
        const amount = heal(member, unit.feat.heal * member.maxHp);
        if (amount > 0) log(() => ({ t, kind: 'drain', actor: member.id, target: member.id, amount, hp: member.hp, text: say(texts, 'ovation', actions, { actor: member.name, amount }) }));
      }
    }
  };

  // Cesarstwo umarłych (`spread`): the poison of a Cesarz Nawii on a foe that
  // falls passes on to another foe still standing, with its ticks and
  // strength, to the one with the most HP not yet poisoned (else the one
  // with the most HP). No Will keeps it off, and no number is drawn.
  const spreadPoison = (/** @type {Unit} */ fallen, /** @type {number} */ t) => {
    const dot = fallen.dots.find((/** @type {Dot} */ one) => one.effect === 'poisoned' && one.ticks > 0);
    const source = dot ? units.find((unit) => unit.id === dot.source) : null;
    if (!dot || !source?.feat?.spread || source.hp <= 0 || source.side === fallen.side) return;
    const living = units.filter((unit) => unit.side === fallen.side && unit.hp > 0);
    if (living.length === 0) return;
    const clean = living.filter((unit) => !unit.dots.some((/** @type {Dot} */ one) => one.effect === 'poisoned'));
    const next = (clean.length > 0 ? clean : living).reduce((best, unit) => (unit.hp > best.hp ? unit : best));
    if (next.cured?.includes('poisoned')) return;
    const held = next.dots.find((/** @type {Dot} */ one) => one.effect === 'poisoned');
    if (held) {
      held.ticks = Math.max(held.ticks, dot.ticks);
      held.perTick = Math.max(held.perTick, dot.perTick);
    } else next.dots.push({ ...dot });
    log(() => ({ t, kind: 'skill', actor: source.id, skillName: source.feat.name, targets: [next.id], text: say(texts, 'poisonSpread', actions, { actor: source.name, trait: source.feat.name }) }));
    log(() => ({ t, kind: 'effect', actor: source.id, target: next.id, effect: dot.name, element: dot.element, hp: next.hp, text: say(texts, 'effectApplied', actions, { target: next.name, effect: dot.name }) }));
  };

  // A kill, unless the unit rises; a fallen summoner's summons go with it.
  const fell = (/** @type {Unit} */ unit, /** @type {number} */ t, /** @type {Vars} */ vars) => {
    if (revived(unit, t)) return false;
    if (unit.summons?.length) unit.summons = [];
    for (const other of units) if (other.veil && unit.stances?.includes(other.veil.stance)) other.veil = null;
    log(() => ({ t, kind: 'kill', target: unit.id, hp: 0, text: say(texts, 'kill', actions, vars) }));
    if (evolving) {
      ovation(unit, t);
      spreadPoison(unit, t);
    }
    return true;
  };

  // Whether a foe may strike a blow that can be dodged: a spell cannot be
  // (its weapon's blow, a skill's of its own kind, its summons').
  const strikesPhysically = (/** @type {Unit} */ foe) =>
    foe.weapon.category === 'physical' ||
    Boolean(foe.feat?.raise) ||
    (foe.summons ?? []).some((/** @type {Record<string, any>} */ summon) => summon.physical) ||
    foe.skills.some((/** @type {{ params?: Record<string, any> }} */ { params }) => params?.category === 'physical' || params?.physical || (Array.isArray(params?.pack) && params.pack.some((/** @type {Record<string, any>} */ one) => one.physical)));

  // A wound skill wakes the moment HP falls below its mark, once a fight.
  const wounded = (/** @type {Unit} */ unit, /** @type {number} */ t) => {
    if (unit.hp <= 0) return;
    for (const skill of unit.skills) {
      // Taniec cieni and Taniec ostrzy do nothing against casters alone (the
      // audit of 23.12.2026: they woke, took their mana and dodged nothing).
      if (skill.kind === 'evade' && !units.some((foe) => foe.side !== unit.side && foe.hp > 0 && strikesPhysically(foe))) continue;
      if (!WOUND_KINDS.has(skill.kind) || skill.used || unit.hp >= skill.params.below * unit.maxHp || fadedAway(skill) || !manaFor(unit, skill.mana, t)) continue;
      skill.used = true;
      unit.mana -= skill.mana;
      const vars = { actor: unit.name, skill: skill.name };
      const base = { t, actor: unit.id, target: unit.id, skill: skill.id, skillName: skill.name };
      const p = skill.params;
      // A share of the damage thrown back (Niezłomny, Lustro many).
      const reflect = p.reflect ? ` ${say(texts, skill.kind === 'shield' ? 'skillShieldReflect' : 'guardReflect', actions, { reflect: Math.round(p.reflect * 100) })}` : '';
      if (skill.kind === 'guard' && p.reduction) {
        // Lodowe serce: ice armour that stops a share of every blow for a
        // few of the unit's moves and may freeze whoever strikes it.
        const turns = Math.round(p.turns);
        unit.guard = { factor: 1, until: unit.moves + turns, skill, reduction: p.reduction, freeze: p.freezeChance ?? 0, freezeLabel: p.freezeLabel };
        log(() => ({ ...base, kind: 'skill', turns, text: say(texts, 'iceHeart', actions, { ...vars, turns, reduction: Math.round(p.reduction * 100) }) }));
      } else if (skill.kind === 'guard') {
        // A little HP back, and armour for the unit's next few moves.
        const amount = mend(unit, p.heal * unit.maxHp);
        const turns = Math.round(p.turns);
        // A share of the armour, taken back as the same share when the
        // guard ends: what tore or wore the armour meanwhile (Młyn, Klątwa
        // rozkładu) or hardened it (Błogosławieństwo) stays as it did,
        // guard or not (the code review, 12.11.2026: a sum taken back left
        // the armour far lower than the tearing alone, even below zero).
        const factor = 1 + p.armor;
        unit.armor = Math.round(unit.armor * factor);
        unit.guard = { factor, until: unit.moves + turns, skill, reflect: p.reflect };
        const percent = Math.round(p.armor * 100);
        log(() => ({
          ...base,
          kind: 'heal',
          amount,
          armor: percent,
          turns,
          hp: unit.hp,
          text: `${say(texts, 'skillHeal', actions, { ...vars, amount })} ${say(texts, turns >= 5 ? 'guardArmorMany' : 'guardArmor', actions, { armor: percent, turns })}${reflect}`,
        }));
      } else {
        let text = say(texts, 'skillUse', actions, vars);
        // Boska ochrona: a shield over every member of the party, a share of
        // each one's HP (bigger with Wielkie namaszczenie); the event names
        // the others' shields for their cards.
        let guarded;
        if (skill.kind === 'shield' && p.party) {
          const anointed = unit.feat?.kind === 'anointing' ? 1 + unit.feat.bonus : 1;
          guarded = [];
          for (const member of units) {
            if (member.side !== unit.side || member.hp <= 0) continue;
            // A shield held already keeps what it does (Lustro many throws
            // back, Lodowa zbroja slows): the points only grow.
            member.shield = { ...member.shield, points: Math.max(member.shield?.points ?? 0, Math.round(member.maxHp * p.guard * anointed * faded())) };
            if (member !== unit) guarded.push({ id: member.id, shield: member.shield.points });
          }
          text = say(texts, 'skillShieldParty', actions, { ...vars, percent: Math.round(p.guard * anointed * faded() * 100) });
        } else if (skill.kind === 'shield') {
          // A share of the unit's mana at once makes the shield, each point
          // of mana `ratio` points of damage, more with the skill's level
          // (the author: "niech pobiera stałą wartość Many np.30% ale z
          // kazdym poziomem umiejetnosci daje z tego wiecej osłony").
          // Lodowa zbroja slows those who strike it (`slow`); Tarcza
          // żywiołów burns, slows or shocks them (`retort`, in strike).
          // The forms' shields hold up to a share of the maximum HP (`most`,
          // 23.12.2026: with every point in Mądrość one held 1.6 times the
          // HP) and take no more mana than that asks for.
          const most = p.most ? p.most * unit.maxHp : Infinity;
          const taken = Math.min(unit.mana, Math.round((unit.maxMana ?? 0) * p.pool), Math.ceil(most / p.ratio));
          unit.mana -= taken;
          unit.shield = {
            points: Math.round(Math.min(taken * p.ratio, most) * faded() * duelBlow(unit)),
            reflect: p.reflect,
            ...(p.slow && { slow: p.slow }),
            ...(p.retort && { retort: { burn: p.burn, burnTicks: p.burnTicks, frost: p.frost, shock: p.shock, label: p.shockLabel } }),
          };
          text = say(texts, 'skillShield', actions, { ...vars, shield: unit.shield.points, mana: taken }) + reflect;
          if (p.slow) text += ` ${say(texts, 'skillShieldSlow', actions, { slow: Math.round(p.slow * 100) })}`;
          if (p.retort) text += ` ${say(texts, 'skillShieldRetort', actions, {})}`;
        }
        if (skill.kind === 'evade') {
          const hits = Math.round(p.hits);
          unit.evade = { hits, dodge: p.dodge, counter: p.counter, blades: p.blades, skill };
          text = say(texts, 'skillEvade', actions, { ...vars, hits, dodge: Math.round(p.dodge * 100), counter: Math.round(p.counter * 100) });
          if (p.blades) text += ` ${say(texts, 'skillEvadeBlades', actions, { blades: Math.round(p.blades * 100) })}`;
        }
        log(() => ({ ...base, kind: 'skill', hp: unit.hp, shield: shieldLeft(unit), ...(guarded?.length && { guarded }), text }));
      }
    }
  };

  // Drugi oddech (the Rdzeń): once a fight, the moment HP falls below its
  // mark, a share of it comes back.
  const rally = (/** @type {Unit} */ unit, /** @type {number} */ t) => {
    if (!unit.rally || unit.rallied || unit.hp <= 0 || unit.hp >= (unit.rallyBelow ?? 0.3) * unit.maxHp) return;
    unit.rallied = true;
    const amount = heal(unit, unit.rally * unit.maxHp);
    log(() => ({ t, kind: 'heal', actor: unit.id, target: unit.id, amount, hp: unit.hp, text: say(texts, 'rally', actions, { actor: unit.name, amount }) }));
  };

  // Odwieczna zima: a share of the Wcielenie Zimy's average blow as frost,
  // against the unit's resistance and weakness, at the start of its move,
  // as an effect's tick. Draws no random numbers.
  const frostbite = (/** @type {Unit} */ unit, /** @type {number} */ t) => {
    const winter = units.find((one) => one.side !== unit.side && one.hp > 0 && one.feat?.frostbite);
    if (!winter) return;
    const raw = ((winter.weapon.min + winter.weapon.max) / 2) * winter.damageScale * winter.feat.frostbite;
    const shelter = unit.shelter ? 1 - (unit.shelter.frost ?? 0) : 1;
    const full = Math.max(1, Math.round(raw * spellPower(winter, balance) * (1 - reduction(unit.magicResist, winter.level, balance)) * (1 + (unit.weak?.frost ?? 0)) * shelter));
    const absorbed = absorb(unit, full);
    shieldTook(winter.id, absorbed);
    const amount = bearable(unit, full - absorbed);
    damage(unit, amount, winter.id);
    const effect = content.effectsById.chilled;
    const vars = { target: unit.name, damage: amount };
    log(() => ({ t, kind: 'tick', target: unit.id, effect: effect.name, element: effect.element, damage: amount, absorbed: absorbed || undefined, shield: shieldLeft(unit), hp: unit.hp, text: say(texts, 'frostbite', actions, vars) }));
    if (unit.hp <= 0) {
      fell(unit, t, vars);
      return;
    }
    if (unit.skills.length > 0) wounded(unit, t);
    if (unit.potions?.heal) healPotion(unit, t);
    if (unit.rally) rally(unit, t);
  };

  const tickEffects = (/** @type {Unit} */ unit, /** @type {number} */ t) => {
    for (const dot of unit.dots) {
      if (unit.hp <= 0) break;
      // An element's effect against the Odporność na magię (#193), the
      // bleeding (no element) against nothing.
      const resisted = dot.element ? reduction(unit.magicResist, dot.sourceLevel, balance) : 0;
      // Zimowy oddech and Toksyny shelter from their element.
      const shelter = evolving && unit.shelter ? 1 - (unit.shelter[dot.element] ?? 0) : 1;
      const raw = Math.max(1, Math.round(dot.perTick * (dot.element ? (dot.spellPower ?? 1) : 1) * (1 - resisted) * (1 + (unit.weak?.[dot.element] ?? 0)) * shelter));
      const absorbed = absorb(unit, raw);
      shieldTook(dot.source, absorbed);
      const amount = bearable(unit, raw - absorbed);
      damage(unit, amount, dot.source);
      dot.ticks -= 1;
      const vars = { target: unit.name, effect: dot.name, damage: amount };
      // Klątwa rozkładu: the armour wears away with every tick.
      const decay = dot.decay && unit.hp > 0 ? Math.round(unit.armor * dot.decay) : 0;
      if (decay) unit.armor -= decay;
      log(() => ({
        t,
        kind: 'tick',
        target: unit.id,
        effect: dot.name,
        element: dot.element,
        damage: amount,
        absorbed: absorbed || undefined,
        shield: shieldLeft(unit),
        left: dot.ticks,
        hp: unit.hp,
        text: say(texts, 'effectTick', actions, vars) + (decay ? ` ${say(texts, 'armorShred', actions, { percent: Math.round(dot.decay * 100) })}` : ''),
      }));
      // A unit that rose (a fern brew, a miracle) may still wake a skill or
      // drink; one that fell of poison may rise for its poisoner (Żniwo).
      const down = unit.hp <= 0 && fell(unit, t, vars);
      if (!down) {
        if (unit.skills.length > 0) wounded(unit, t);
        if (unit.potions?.heal) healPotion(unit, t);
        if (unit.rally) rally(unit, t);
      } else if (evolving && dot.effect === 'poisoned') rise(unit, dot.source, t);
    }
    unit.dots = unit.dots.filter((/** @type {Dot} */ dot) => dot.ticks > 0);
  };

  // How many summons may stand by a unit at once: one; the Druid's line
  // two, three and four (Moc puszczy, Serce puszczy, Korzenie świata).
  const summonLimit = (/** @type {Unit} */ unit) => unit.feat?.summons ?? 1;

  // Żniwo: a foe killed by the Nekromanta's poison rises as a skeleton that
  // fights on its side to the end of the fight, as the Nekromanta's summon
  // (a character has one at a time, so only while it has none): it stands
  // before the Nekromanta, takes the foes' blows and strikes a random foe
  // every move, as a summon does (summonActs).
  const rise = (/** @type {Unit} */ fallen, /** @type {string} */ sourceId, /** @type {number} */ t) => {
    // Władca Nawii: a Król Nawii of the killer's side raises any foe that
    // falls, up to its summons' limit.
    const killer = units.find((unit) => unit.id === sourceId);
    const king = killer ? units.find((unit) => unit.side === killer.side && unit.hp > 0 && unit.feat?.raiseAll) : null;
    const source = king ?? killer;
    const feat = source?.feat;
    if (!source || feat?.kind !== 'toxins' || !feat.raise || source.hp <= 0 || source.summons.length >= summonLimit(source)) return;
    // The last foe to fall ends the fight, so no one rises for it: a won
    // duel closed with "… wstaje jako upiór Nawii i walczy teraz przeciw
    // swoim" and nothing after it (the audit of the duel's rules, 23.12.2026).
    if (!units.some((unit) => unit.side !== source.side && unit.hp > 0)) return;
    // In a players' duel by the duel's rules, as every summon's (#491).
    const hp = Math.max(1, Math.round(source.maxHp * feat.raiseHp * summonHpShare));
    const name = feat.raiseName;
    // The summon's blows go under the trait's name.
    source.summons.push({
      skill: { id: RISEN, name: feat.name },
      name,
      hp,
      maxHp: hp,
      until: Infinity,
      power: feat.raisePower === undefined ? undefined : feat.raisePower * (1 + (source.summonForce ?? 0)) * summonShare(source),
      raw: ((source.weapon.min + source.weapon.max) / 2) * source.damageScale,
      physical: true,
      dot: null,
    });
    log(() => ({
      t,
      kind: 'summon',
      state: 'up',
      actor: source.id,
      target: source.id,
      skill: RISEN,
      skillName: feat.name,
      summon: name,
      figure: feat.raiseAll ? 'upior' : 'skeleton',
      summonHp: hp,
      hp: source.hp,
      text: say(texts, feat.raiseAll ? 'summonRisenWraith' : 'summonRisen', actions, { target: fallen.name, summon: name, hp }),
    }));
  };

  // The opponent that needs the fewest expected hits, against its defence,
  // with the front drawing the blows as it draws the monsters' (the author:
  // "Przód najczęściej ściąga aggro, później Środek, a później Tył"): the
  // hits count divided by the position's target weight, so the middle goes
  // first when it needs at most 60% of the front's hits and the back at
  // most 40%. The choice holds until the target falls, so blows do not
  // scatter. Strzała przeznaczenia (`focus`): the hits count divided by what
  // one of the opponent's blows costs the actor instead, in any row.
  const blowCost = (/** @type {Unit} */ unit, /** @type {Unit} */ actor) => {
    const weapon = unit.weapon;
    const defense = weapon.category === 'physical' ? actor.armor : actor.magicResist;
    return Math.max(1e-9, ((weapon.min + weapon.max) / 2) * unit.damageScale * (1 - reduction(defense, unit.level, balance)) * (unit.speed ?? 1));
  };
  const quickestKill = (/** @type {Unit} */ actor, /** @type {Unit[]} */ opponents) => {
    const weapon = actor.weapon;
    const average = ((weapon.min + weapon.max) / 2) * actor.damageScale;
    const focus = evolving && actor.feat?.focus;
    let best = null;
    let fewest = Infinity;
    for (const unit of opponents) {
      const defense = weapon.category === 'physical' ? unit.armor : unit.magicResist;
      const needed = unit.hp / Math.max(1, average * (1 - reduction(defense, actor.level, balance)));
      const hits = focus ? needed / blowCost(unit, actor) : needed / tuning.targetWeights[unit.position];
      if (hits < fewest) {
        best = unit;
        fewest = hits;
      }
    }
    return best;
  };

  // Whether one plain blow of the actor, as it lands on average, fells the
  // only foe still standing: a summon or a mark waits then (useSkill).
  const fellsLast = (/** @type {Unit} */ actor, /** @type {Unit[]} */ opponents) => {
    const standing = opponents.filter((/** @type {Unit} */ unit) => unit.hp > 0);
    const weapon = actor.weapon;
    if (standing.length !== 1 || !weapon) return false;
    const [foe] = standing;
    const physical = weapon.category === 'physical';
    const blow = ((weapon.min + weapon.max) / 2) * actor.damageScale * (physical ? 1 : spellPower(actor, balance)) * (1 - reduction(physical ? foe.armor : foe.magicResist, actor.level, balance));
    return foe.hp <= blow;
  };

  // Monsters pick by position; Opoka draws more of their blows (aggro).
  const weightOf = evolving
    ? (/** @type {Unit} */ unit) => tuning.targetWeights[unit.position] * (unit.feat?.aggro ?? 1)
    : (/** @type {Unit} */ unit) => tuning.targetWeights[unit.position];
  // Wyzwanie: while it lasts, the foes strike only the one who challenged
  // them.
  const challenger = (/** @type {Unit[]} */ opponents) => opponents.find((/** @type {Unit} */ unit) => unit.stances.length > 0 && unit.stances.some((/** @type {Stance} */ stance) => stance.provoke));
  // The Druid's line (its trait's `lure`, 24.11.2026; the author: „niech
  // oni jakoś ściągają aggro”): while one of its summons stands, the foes
  // and their summons (summonActs) choose among such Druids only, and the
  // summon in front takes each blow meant for one (summonTakes). The choice
  // draws as before, so a fight with the Druid as the only target goes as
  // it did.
  const lured = (/** @type {Unit[]} */ opponents) => {
    if (lurers.length === 0) return opponents;
    const drawing = opponents.filter((/** @type {Unit} */ unit) => unit.feat?.lure && unit.summons.length > 0);
    return drawing.length > 0 ? drawing : opponents;
  };

  // Those standing furthest back: the back row, or the row nearest to it
  // while it is empty. A summon stands before its summoner, so it takes the
  // blows meant for a summoner there, as it takes any (summonTakes).
  const hindmost = (/** @type {Unit[]} */ opponents) => {
    const depth = Math.max(...opponents.map((/** @type {Unit} */ unit) => DEPTH[unit.position] ?? 0));
    return opponents.filter((/** @type {Unit} */ unit) => (DEPTH[unit.position] ?? 0) === depth);
  };

  // Ukryty w mroku (666: a creature `hidden` in monsters.json): those a
  // unit may choose for a blow of its own. A hidden one is not chosen while
  // one without it still fights beside it; once only hidden ones are left,
  // they are chosen as any. Blows at many (a sweep, a cloud, a splash, a
  // pierce going on, a whirl) and answers to a blow strike it as any other.
  // Draws no random numbers.
  const inSight = (/** @type {Unit[]} */ opponents) => {
    if (!opponents.some((/** @type {Unit} */ unit) => unit.hidden)) return opponents;
    const plain = opponents.filter((/** @type {Unit} */ unit) => !unit.hidden);
    return plain.length > 0 ? plain : opponents;
  };

  const pickTarget = (/** @type {Unit} */ actor, /** @type {Unit[]} */ opponents) => {
    const dared = evolving && actor.taunted && actor.moves < actor.taunted.until ? actor.taunted.source : null;
    if (dared && dared.hp > 0 && opponents.includes(dared)) return dared;
    const taunt = evolving ? challenger(opponents) : null;
    if (taunt) return taunt;
    const seen = lured(inSight(opponents));
    if (actor.side === 'ally' || even) return quickestKill(actor, seen);
    // Atak na tył szyku (463: a monster's attack with `target: "back"`):
    // the one standing furthest back, by the same draw among equals.
    return rng.weighted(actor.weapon.target === 'back' ? hindmost(seen) : seen, weightOf);
  };

  // Niezdobyty: a blow meant for another member of the Kolos's party falls
  // on the Kolos instead, by the trait's share; a blow meant for the Kolos
  // or one at many, as a sweep's, stays where it was meant. Draws a number
  // only where such a guardian stands.
  const intercepted = (/** @type {Unit} */ actor, /** @type {Unit} */ target, /** @type {number} */ t) => {
    if (interceptors.length === 0) return target;
    const guardian = interceptors.find((unit) => unit.side === target.side && unit !== target && unit.hp > 0);
    if (!guardian || !rng.chance(guardian.feat.intercept)) return target;
    log(() => ({
      t,
      kind: 'skill',
      actor: guardian.id,
      skillName: guardian.feat.name,
      targets: [target.id],
      text: say(texts, 'intercepted', actions, { actor: guardian.name, trait: guardian.feat.name, target: target.name }),
    }));
    return guardian;
  };

  // An effect over time from a blow: the target's Will may keep it off, and
  // so does a cure for it drunk in this fight. One the target carries is
  // drunk the moment the effect it cures lands. Toksyny makes a poison
  // stronger and longer, Przewodnik żywiołów an effect of its elements
  // longer; Czarny jad's poison weakens the blows of the poisoned (`weaken`).
  // The place's trait may make an effect longer (`effectTicks`: Opary torfu)
  // or, by a negative number, shorter (Ałatyr), never below one move.
  const applyDot = (/** @type {Unit} */ actor, /** @type {Unit} */ target, /** @type {Dot} */ dot, /** @type {number} */ raw, /** @type {number} */ t, /** @type {Vars} */ vars) => {
    if (target.cured?.includes(dot.effect)) return;
    if (!rng.chance(dot.chance * (1 - willOf(actor, target)))) return;
    const effect = content.effectsById[dot.effect];
    const feat = evolving ? actor.feat : null;
    const toxic = feat?.kind === 'toxins' && effect.id === 'poisoned';
    const longer = (toxic || (feat?.kind === 'elements' && feat.elements.includes(effect.element)) ? feat.ticks : 0) + (trait?.effectTicks?.[effect.id] ?? 0);
    const perTick = Math.max(1, Math.round(raw * (toxic ? dot.power * (1 + feat.damage) : dot.power)));
    const ticks = longer < 0 ? Math.max(1, dot.ticks + longer) : dot.ticks + longer;
    const active = target.dots.find((/** @type {Dot} */ each) => each.effect === effect.id);
    if (active) {
      active.ticks = Math.max(active.ticks, ticks);
      active.perTick = Math.max(active.perTick, perTick);
      if (dot.weaken) active.weaken = Math.max(active.weaken ?? 0, dot.weaken);
      if (dot.decay) active.decay = Math.max(active.decay ?? 0, dot.decay);
    } else {
      target.dots.push({
        effect: effect.id,
        name: effect.name,
        element: effect.element,
        perTick,
        ticks,
        sourceLevel: actor.level,
        source: actor.id,
        // The spells' power (1689), for the ticks of an effect with an element.
        spellPower: spellPower(actor, balance),
        ...(dot.weaken && { weaken: dot.weaken }),
        // Klątwa rozkładu's wearing of armour (tickEffects).
        ...(dot.decay && { decay: dot.decay }),
      });
    }
    log(() => ({ t, kind: 'effect', actor: actor.id, target: target.id, effect: effect.name, element: effect.element, hp: target.hp, text: say(texts, 'effectApplied', actions, { ...vars, effect: effect.name }) }));
    if (target.potions?.cure?.[effect.id]) drink(target, 'cure', t, effect.id);
  };

  // A blow that mires (Ugrzęźnięcie): the target's Will may keep it off, as
  // with an effect over time; otherwise its next move comes later, 1 / (1 -
  // slow) times as late, as after a skill's slow. The place's trait may put
  // it off by a share longer (`slowLonger`: Rumowisko), on both sides.
  const applySlow = (/** @type {Unit} */ actor, /** @type {Unit} */ target, /** @type {Record<string, any>} */ slow, /** @type {number} */ t, /** @type {Vars} */ vars) => {
    if (!stops(actor, target, slow.chance)) return;
    const effect = content.effectsById[slow.effect];
    target.next += (slow.slow / (1 - slow.slow)) * target.interval * (1 + (trait?.slowLonger?.[effect.id] ?? 0));
    log(() => ({ t, kind: 'slow', actor: actor.id, targets: [target.id], effect: effect.name, element: effect.element, text: say(texts, 'mired', actions, { ...vars, effect: effect.name }) }));
  };

  // Ogłuszenie (a creature's `stun`, Nawia; the place's Grzmot): the
  // target's Will may keep it off, as with a mire; otherwise it loses its
  // next move.
  const applyStun = (/** @type {Unit} */ actor, /** @type {Unit} */ target, /** @type {Record<string, any>} */ stun, /** @type {number} */ t, /** @type {Vars} */ vars, words = 'stun') => {
    if (!stops(actor, target, stun.chance)) return;
    target.next += target.interval;
    log(() => ({ t, kind: 'stun', target: target.id, label: stun.label, hp: target.hp, text: say(texts, words, actions, vars) }));
  };

  // Cisza (a creature's `silence`, Nawia): the target's Will may keep it
  // off; otherwise its next move is its plain blow, without a skill. Shown
  // on its card until that move, as a mire is.
  const applySilence = (/** @type {Unit} */ actor, /** @type {Unit} */ target, /** @type {Record<string, any>} */ silence, /** @type {number} */ t, /** @type {Vars} */ vars) => {
    if (!stops(actor, target, silence.chance)) return;
    target.silenced = true;
    log(() => ({ t, kind: 'slow', actor: actor.id, targets: [target.id], effect: silence.label, silence: true, text: say(texts, 'silenced', actions, vars) }));
  };

  const fallenFoes = (/** @type {Unit} */ unit) => units.filter((other) => other.side !== unit.side && other.hp <= 0).length;
  const isChilled = (/** @type {Unit} */ unit) => Boolean(unit.chilled) || unit.dots.some((/** @type {Dot} */ dot) => dot.effect === 'chilled');
  // A stance of a living unit of `side` that answers a blow (`counter`)
  // and has `kind` (Jasnowidzenie: evasion; Wieczna noc: eclipse), with its
  // unit, or null. Since 1498 A (the author, 8.12.2026) such a stance's
  // evasion sees the sure blows too (Jasnowidzenie Wieszcza, Księga losu
  // Wszechwidzącego: nothing else dodges them), while it answers only a
  // foe's own blows, not its summons' (`move.summoned`): a summoner lost
  // nearly every duel against it on its summons' blows, which drew a
  // counter each, and one whose blows are sure won every one.
  const counterStance = (/** @type {string} */ side, /** @type {string} */ kind) => {
    for (const unit of units) {
      if (unit.hp <= 0 || unit.side !== side) continue;
      for (const stance of unit.stances) if (stance.counter && stance[kind]) return { unit, stance };
    }
    return null;
  };
  // Of `elements`, the one `target` is weakest to: its Odporność na magię
  // guards against them all alike (#193), so the one of its greatest
  // weakness.
  const weakestOf = (/** @type {Unit} */ target, /** @type {string[]} */ elements) =>
    elements.reduce((/** @type {string} */ best, /** @type {string} */ each) => ((target.weak?.[each] ?? 0) > (target.weak?.[best] ?? 0) ? each : best));
  // What a heal skill (`p`, its params, with what the healer's Mądrość adds:
  // wiseParams) gives `member` at once: its share of the member's HP. A
  // caretaker's trait (Opiekun, Łaska…) no longer makes it more:
  // the skill's own numbers say what it heals (#414, the author,
  // 16.12.2026: „To nie mają być mnożniki jakieś tylko inne wartości i
  // sposób działania”).
  const healMeant = (/** @type {Unit} */ member, /** @type {Record<string, any>} */ p) => p.heal * member.maxHp;
  // Whether `member` needs a heal of `meant` HP: it misses at least that
  // much (nothing lost past full HP, #414), or it is down to
  // balance.combat.healDanger of its HP, so that a big heal does not wait
  // for its death (the skills' tuning, 17.12.2026: a heal of more than half
  // the HP waited until its target nearly fell, the bigger the later). Since
  // #508 a quarter of the HP, not a half (the author, 19.12.2026: Wielka
  // odnowa „odnawia więcej hp niż postać traci”); the big heals of the
  // Uzdrowiciel's line name that mark themselves (`below`).
  // A sealed unit heals no more (Pieczęć świętości, restore), so it calls
  // for no heal: until 23.12.2026 its healer went on casting heals that gave
  // 0 HP, move after move, and paid their mana (the audit of the Kleryk).
  // `sealedToo`: for a skill that does more than heal (Odwrócenie losu also
  // stops the foes), which comes when it came.
  const needsHeal = (/** @type {Unit} */ member, /** @type {number} */ meant, sealedToo = false) =>
    (sealedToo || !member.sealed) && (member.maxHp - member.hp >= meant || (tuning.healDanger !== undefined && member.hp < tuning.healDanger * member.maxHp));
  // Anielska opieka: healing past full HP becomes a shield, up to a share of
  // the healed one's HP.
  const overheal = (/** @type {Unit} */ healer, /** @type {Unit} */ member, /** @type {number} */ meant, /** @type {number} */ healed) => {
    const cap = evolving && healer.feat?.overheal ? Math.round(healer.feat.overheal * member.maxHp) : 0;
    // What the heal gave past full HP: of what it would give now (a duel's
    // fade and the trait's bonus or malus counted), not of what it meant, so
    // that a fading heal does not turn into a shield.
    const over = Math.round((member.side === 'ally' ? meant * (1 + (trait?.healBonus ?? 0)) : meant) * sunless * faded() * healCut(member) - healed);
    if (cap <= 0 || over <= 0 || member.hp <= 0) return;
    member.shield = { ...member.shield, points: Math.min(cap, (member.shield?.points ?? 0) + over) };
  };
  // The biggest share a stance of the living units of `side` (of the other
  // one, with `own` false) gives by `key`: a
  // roar that weakens the other side (weaken), a wall of shields (wall), a
  // choir (chorus), the party's dodge (Wizja: evasion) or the other side's
  // misses (Zaćmienie: eclipse).
  const stanceShare = (/** @type {string} */ key, /** @type {string} */ side, own = true) => {
    let most = 0;
    for (const unit of units) {
      if (unit.stances.length === 0 || unit.hp <= 0 || (unit.side === side) !== own) continue;
      for (const stance of unit.stances) if ((stance[key] ?? 0) > most) most = stance[key];
    }
    return most;
  };
  // The stance of the living units of a side that gives the most by `key`
  // (Znak gromu: its chance), or null.
  const strongestStance = (/** @type {string} */ key, /** @type {string} */ side) => {
    let best = null;
    for (const unit of units) {
      if (unit.stances.length === 0 || unit.hp <= 0 || unit.side !== side) continue;
      for (const stance of unit.stances) if (stance[key] && (!best || stance.chance > best.chance)) best = stance;
    }
    return best;
  };
  // Chór, Hymn and Wiwaty: the biggest bonus a stance gives to the blows of
  // a side, Wiwaty's growing with every foe of its side fallen.
  const chorusOf = (/** @type {string} */ side) => {
    let most = 0;
    for (const unit of units) {
      if (unit.stances.length === 0 || unit.hp <= 0 || unit.side !== side) continue;
      for (const stance of unit.stances) {
        const value = (stance.chorus ?? 0) + (stance.perKill ? stance.perKill * fallenFoes(unit) : 0);
        if (value > most) most = value;
      }
    }
    return most;
  };
  // Przewodnik watahy: while the white wolf stands, its howl strengthens its
  // side's blows; the biggest howl of the side's summons.
  const howlOf = (/** @type {string} */ side) => {
    let most = 0;
    for (const unit of units) {
      if (unit.summons.length === 0 || unit.hp <= 0 || unit.side !== side) continue;
      for (const summon of unit.summons) if ((summon.howl ?? 0) > most) most = summon.howl;
    }
    return most;
  };
  // A trait of `kind` a living member of `actor`'s party other than it
  // shares with the whole party (`party`: Boska chwała, Prawo łowów), or
  // null; of several, the first.
  const partyFeat = (/** @type {Unit} */ actor, /** @type {string} */ kind) => {
    for (const unit of sharers) if (unit !== actor && unit.side === actor.side && unit.hp > 0 && unit.feat.kind === kind) return unit;
    return null;
  };
  // Mury świata: the biggest share less a living Tarcza Świata of `side`
  // gives its whole party.
  const auraOf = (/** @type {string} */ side) => {
    let most = 0;
    for (const unit of shelterers) if (unit.side === side && unit.hp > 0 && unit.feat.aura > most) most = unit.feat.aura;
    return most;
  };
  // Gniew bez dna and Gniew wulkanu: the share of the HP lost that counts,
  // all of it at the trait's mark (`at`).
  const furyShare = (/** @type {Unit} */ unit, /** @type {number} */ at) => Math.min(1, Math.max(0, (1 - unit.hp / unit.maxHp) / (1 - at)));
  // Szpon orła and Zaćmienie: the chance that the blow misses and its words;
  // a summon's blow is its own, not its blinded summoner's.
  const missOf = (/** @type {Unit} */ actor, /** @type {Move} */ move) => {
    const blind = actor.blinded && !move.summoned && actor.moves < actor.blinded.until ? actor.blinded.chance : 0;
    const eclipse = stanceShare('eclipse', actor.side, false);
    return { chance: Math.min(0.9, blind + eclipse), words: blind ? 'blindMiss' : 'eclipseMiss' };
  };
  // The foes of `actor` in the foremost row still standing.
  const foremost = (/** @type {Unit[]} */ opponents) => {
    const living = opponents.filter((unit) => unit.hp > 0);
    const depth = Math.min(...living.map((unit) => DEPTH[unit.position] ?? 0));
    return living.filter((unit) => (DEPTH[unit.position] ?? 0) === depth);
  };

  // What the evolutions add to a blow or take from it: the attacker's trait
  // and stances, the weakness of a poisoned or chilled attacker, the
  // target's stances and marks, and the blow's own bonuses.
  const evolved = (/** @type {Unit} */ actor, /** @type {Unit} */ target, /** @type {Move} */ move, /** @type {string} */ category, /** @type {string[]} */ elements) => {
    let factor = 1;
    const feat = actor.feat;
    if (feat?.kind === 'fury') factor *= 1 + feat.damage * furyShare(actor, feat.at);
    else if (feat?.kind === 'spectacle') factor *= 1 + Math.min(feat.max, feat.perKill * fallenFoes(actor));
    else if (feat?.kind === 'tracker' && feat.families.includes(target.family)) factor *= 1 + feat.damage;
    else if (feat?.kind === 'elements' && category === 'magical' && elements.some((/** @type {string} */ element) => feat.elements.includes(element))) factor *= 1 + feat.damage;
    else if (feat?.kind === 'zeal' && elements.includes(feat.element)) factor *= 1 + (target.family === 'spirit' ? feat.spirits : feat.damage);
    else if (feat?.kind === 'precision' && target.dots.some((/** @type {Dot} */ dot) => dot.effect === 'poisoned')) factor *= 1 + feat.poisoned;
    // Strzała przeznaczenia: elites and champions, and the wanted of the
    // Osada's posters, as strong as an elite (wanted.js); no boss of a
    // shared bar.
    else if (feat?.kind === 'coldBlood' && feat.bigGame && soloBonus && (target.elite || target.champion || target.wanted)) factor *= 1 + feat.bigGame;
    else if (feat?.kind === 'shadowStep' && actor.nextBlow && !move.counter && !move.blade) {
      factor *= 1 + actor.nextBlow;
      actor.nextBlow = 0;
    }
    // Boska chwała and Prawo łowów: a party member's trait shared with the
    // whole party (the member's own counts above).
    if (feat?.kind !== 'spectacle') {
      const champion = partyFeat(actor, 'spectacle');
      if (champion) factor *= 1 + Math.min(champion.feat.max, champion.feat.perKill * fallenFoes(champion));
    }
    if (feat?.kind !== 'tracker') {
      const hunter = partyFeat(actor, 'tracker');
      if (hunter && hunter.feat.families.includes(target.family)) factor *= 1 + hunter.feat.damage;
    }
    for (const stance of actor.stances) if (stance.damage) factor *= 1 + stance.damage;
    for (const stance of target.stances) {
      if (stance.taken) factor *= 1 + stance.taken;
      // Oko burzy: the calm in the eye of the storm shelters its user alone
      // (#414), not the party as the Tytan's shelter does.
      if (stance.shelter) factor *= 1 - stance.shelter;
    }
    // Samotność: a Kleryk form alone against creatures (at the fight's start).
    if (actor.aloneBonus) factor *= 1 + actor.aloneBonus;
    // Żniwo: every soul the unit gathered strengthens its blows.
    if (feat?.soul && actor.souls) factor *= 1 + Math.min(feat.soulMax, feat.soul * actor.souls);
    // Tarcza tytana: the Tytan's party takes less; Lodowe serce: so does the
    // one in its ice armour while it lasts.
    const sheltered = stanceShare('reduction', target.side);
    if (sheltered) factor *= 1 - sheltered;
    const aura = auraOf(target.side);
    if (aura) factor *= 1 - aura;
    if (target.guard?.reduction && target.moves < target.guard.until) factor *= 1 - target.guard.reduction;
    // Wyłom: the broken foe takes more from everyone; Wyzwanie czempiona:
    // the challenged foe deals its challenger less.
    if (target.sundered) factor *= 1 + target.sundered;
    if (actor.taunted?.source === target && actor.moves < actor.taunted.until) factor *= 1 - actor.taunted.weaken;
    let weaken = 0;
    for (const dot of actor.dots) if (dot.weaken > weaken) weaken = dot.weaken;
    if (weaken) factor *= 1 - weaken;
    if (actor.chilled?.weaken) factor *= 1 - actor.chilled.weaken;
    if (target.marked && target.moves < target.marked.until) factor *= 1 + target.marked.bonus;
    if (move.chilledBonus && isChilled(target)) factor *= 1 + move.chilledBonus;
    if (move.executeBelow && target.hp < move.executeBelow * target.maxHp) factor *= 1 + move.executeBonus;
    // Rzeź: more the less HP its user has left, all of it at rageAt.
    if (move.rage) factor *= 1 + move.rage * Math.min(1, Math.max(0, (1 - actor.hp / actor.maxHp) / (1 - (move.rageAt ?? RAGE_AT))));
    // Sąd ostateczny: more against a family (duchy i demony).
    if (move.familyBonus && target.family === move.family) factor *= 1 + move.familyBonus;
    // Lodowy grobowiec: the foe in ice takes more until it moves again;
    // Pieczęć świętości: the sealed foe takes more to the end of the fight.
    if (target.frozen && target.moves < target.frozen.until) factor *= 1 + target.frozen.bonus;
    if (target.sealed) factor *= 1 + target.sealed.bonus;
    // Pojedynek and Namierzenie: more against the foe the unit marked, and,
    // in a duel, less from it.
    if (target.focus?.source === actor) factor *= 1 + target.focus.damage;
    if (actor.focus?.source === target && actor.focus.guard) factor *= 1 - actor.focus.guard;
    // Ryk berserkera weakens the other side's blows; Chór, Hymn and Wiwaty
    // strengthen its own side's, and so does the howl of Przewodnik watahy.
    const roar = stanceShare('weaken', actor.side, false);
    if (roar) factor *= 1 - roar;
    const chorus = chorusOf(actor.side);
    if (chorus) factor *= 1 + chorus;
    const howl = howlOf(actor.side);
    if (howl) factor *= 1 + howl;
    // Harmonia żywiołów: every element the unit's spells used before this
    // move strengthens a spell; this one's count from its next move.
    if (actor.harmony && category === 'magical') {
      factor *= 1 + actor.harmony.bonus * actor.harmony.used.size;
      for (const element of elements) if (element) actor.harmony.fresh.add(element);
    }
    return factor;
  };

  // The share of a blow its target throws back: a guard's, a challenge's,
  // and a mirror shield's or a veil's of what it took.
  const throwBack = (/** @type {Unit} */ target, /** @type {Unit} */ actor, /** @type {number} */ amount, /** @type {number} */ absorbed, /** @type {number} */ t) => {
    let share = (target.guard?.reflect ?? 0) + (target.feat?.thorns ?? 0);
    for (const stance of target.stances) if (stance.reflect) share += stance.reflect;
    const retort = absorbed ? (target.veil?.took ?? 0) * (target.veil?.reflect ?? 0) + (target.shield?.took ?? 0) * (target.shield?.reflect ?? 0) : 0;
    // Never more than `reflectCap` of the whole blow, in every fight
    // (balance.combat, #414; 1498 A had it for the players' duels alone,
    // and the wings' retort over it threw back up to three times what
    // their shield took).
    const cap = duel?.reflectCap ?? tuning.reflectCap ?? Infinity;
    const back = bearable(actor, Math.round(Math.min(amount * share + retort, (amount + absorbed) * cap)));
    if (back <= 0 || target.hp <= 0 || actor.hp <= 0) return;
    damage(actor, back, target.id);
    const vars = { actor: target.name, target: actor.name, damage: back };
    log(() => ({ t, kind: 'reflect', actor: target.id, target: actor.id, damage: back, hp: actor.hp, text: say(texts, 'reflect', actions, vars) }));
    if (actor.hp === 0 && fell(actor, t, vars)) return;
    // As after any blow: a guard, a shield or an evade wakes, and a healing
    // potion is drunk, the moment the HP falls below its mark (the code
    // review, 12.11.2026).
    if (actor.skills.length > 0) wounded(actor, t);
    if (actor.potions?.heal) healPotion(actor, t);
    if (actor.rally) rally(actor, t);
  };

  // Zręczność's armour pierce (1588 B, formulas.js): the share of the
  // target's armour the blows of a character, a companion or a pact's echo
  // skip. A summon's blow and a pet's (a falcon, a bolt) are the creature's
  // own, so they pierce nothing.
  const dexPierce = (/** @type {Unit} */ actor, /** @type {Unit} */ target, /** @type {Move} */ move) => (move.summoned || move.pet ? 0 : armorPierce(actor, target.level, balance));
  // The Rdzeń's pierces (#532): the share of the foe's armour the
  // character's own physical blows skip, beside Zręczność's, and the
  // magic resistance its own spells and sparks skip; its summons' and
  // pets' blows are their own, so they pierce nothing, as Zręczność's.
  const corePierce = (/** @type {Unit} */ actor, /** @type {Move} */ move) => (move.summoned || move.pet ? 0 : (actor.coreArmorPierce ?? 0));
  const resistOf = (/** @type {Unit} */ actor, /** @type {Unit} */ unit, /** @type {Move} */ move) =>
    actor.coreMagicPierce && !move.summoned && !move.pet ? unit.magicResist * (1 - actor.coreMagicPierce) : unit.magicResist;

  // A blow without a skill, as many times stronger as the unit's stats make
  // those (a side Siła, stat-gives.js); 1 for a skill's, a summon's, a pet's
  // or a cloud's.
  const plainly = (/** @type {Unit} */ actor, /** @type {Move} */ move) => (actor.plainPower && !move.skill && !move.summoned && !move.pet && !move.cloud ? actor.plainPower : 1);

  // A summon (Przywołanie żywiołaka, Trujący Szlam) stands before its
  // summoner and takes the foes' blows meant for it: it cannot dodge, it has
  // the summoner's armour and magic resistance, and when its HP runs out it falls
  // (the slime bursts and poisons every foe). Of several summons (the
  // Druid's line, the hunter's) a tank stands in front of the others (the
  // ent, the oaks, the brown bear and the tur: `tank`, #385), then the one
  // called first; when it falls, the next takes its place. The events name
  // the summon's skill (summonSkill) and, in a pack, its place
  // (summonOrder), so the playback finds its card.
  // A blow at many takes no other way: a sweep's blow meant for the summoner
  // (Deszcz meteorów at a Nekromanta, a cloud's, a cleave's) lands on the
  // summon in front, the summoner keeps its HP, and the summon loses the
  // blow's damage, all of it while it has HP for it. The hit names the
  // blow's skill and that it was one of many (`sweep`), so the playback
  // lands it on the summon's card with the sweep's other blows (a player,
  // level 97, 24.11.2026: the meteors fell on the Nekromanta, who lost
  // nothing, and the skeleton's hit came after them as a blow of its own).
  // In a players' duel the blow strikes the summon whole, as on an
  // exploration (#491: a summon has its whole HP there), not `tempo` times
  // weaker as at a character (the actor's `blow`, #469), and counts for the
  // actor as what it would take of a character, as before.
  /** @type {(actor: Unit, owner: Unit, t: number, move: Move) => boolean | undefined} whether what is left of the blow reached the summoner */
  const summonTakes = (actor, owner, t, move) => {
    const decoy = owner.summons[0];
    const weapon = actor.weapon;
    const category = move.category ?? weapon.category;
    const element = move.element ?? weapon.element;
    const raw = rng.float(weapon.min, weapon.max) * actor.damageScale * (move.power ?? 1) * plainly(actor, move) * (actor.damageBonus ? 1 + actor.damageBonus : 1);
    const defense = category === 'physical' ? owner.armor * (1 - dexPierce(actor, owner, move)) * (1 - corePierce(actor, move)) : resistOf(actor, owner, move);
    const struck = raw * (category === 'physical' ? 1 : spellPower(actor, balance)) * (1 - reduction(defense, actor.level, balance)) * evolved(actor, owner, move, category, [element]);
    const amount = Math.max(1, Math.round(struck / duelBlow(actor)));
    // What a skill's blow has left once the summon falls (below).
    const rest = move.skill && !move.summoned && !move.counter && amount > decoy.hp ? (1 - decoy.hp / amount) * (tuning.summonThrough ?? 0) : 0;
    decoy.hp = Math.max(0, decoy.hp - amount);
    dealt[actor.id] += Math.max(1, Math.round(struck * (1 - rest)));
    const attack = move.skill && !move.own ? move.skill.name : weapon.attackName;
    log(() => ({
      t,
      kind: 'summon',
      state: 'hit',
      actor: actor.id,
      target: owner.id,
      ...(move.skill && { skill: move.skill.id, skillName: move.skill.name }),
      ...(move.sweep && { sweep: true }),
      summon: decoy.name,
      summonSkill: decoy.skill.id,
      ...(decoy.order && { summonOrder: decoy.order }),
      summonHp: decoy.hp,
      damage: amount,
      of: damageOf(category, element, move.elements),
      hp: owner.hp,
      text: say(texts, 'summonTaken', actions, { summon: decoy.name, attack, damage: amount }),
    }));
    if (decoy.hp > 0) return false;
    owner.summons = owner.summons.filter((/** @type {Unit} */ one) => one !== decoy);
    // Wieczny legion (`returns`): a knight that falls rises again at its
    // summoner's next move (evolutionMove), while its time runs.
    if (decoy.returns) owner.fallen = [...(owner.fallen ?? []), decoy];
    log(() => ({
      t,
      kind: 'summon',
      state: 'fell',
      actor: owner.id,
      target: owner.id,
      summon: decoy.name,
      summonSkill: decoy.skill.id,
      ...(decoy.order && { summonOrder: decoy.order }),
      summonHp: 0,
      hp: owner.hp,
      text: say(texts, 'summonFell', actions, { summon: decoy.name }),
    }));
    if (decoy.burst && decoy.dot) {
      log(() => ({ t, kind: 'skill', actor: owner.id, skill: decoy.skill.id, skillName: decoy.skill.name, targets: foesOf(owner).map((unit) => unit.id), text: say(texts, 'summonBurst', actions, { summon: decoy.name }) }));
      for (const foe of foesOf(owner)) applyDot(owner, foe, decoy.dot, decoy.raw, t, { actor: owner.name, target: foe.name });
    }
    // A skill's blow that fells a summon goes on with what it has left
    // (balance.combat.summonThrough of it): at the next summon, then at the
    // summoner. A plain blow stops at the summon, as before. A skill worth
    // several of the summoner's HP bars, a sweep at everyone among them, was
    // lost whole on a summon with a third of one.
    return rest > 0 && actor.hp > 0 && owner.hp > 0 && strike(actor, owner, t, { ...move, power: (move.power ?? 1) * rest });
  };

  const foesOf = (/** @type {Unit} */ unit) => units.filter((other) => other.side !== unit.side && other.hp > 0);

  // Leczenie razi (a Kleryk healing form's trait `aloneSmite`, 1487, 4.12.2026,
  // from a player's report: „kogo jak leczę to nie biję”): against creatures
  // (`soloSmite`, set at the fight's start with Samotność, below: in full
  // alone, at a part beside companions or other players' echoes), the HP its
  // own healing gives back (a healing skill, Święte światło, a heal over time
  // or an aura) strikes the foe in sight with the least HP as sacred damage
  // of that share. Its
  // resistance and weakness to sacred count as for any sacred blow, the
  // Samotność bonus does not. Draws no random numbers.
  const smite = (/** @type {Unit} */ actor, /** @type {number} */ healed, /** @type {number} */ t) => {
    const share = actor.soloSmite ?? 0;
    if (!share || healed <= 0 || actor.hp <= 0) return;
    const foes = inSight(foesOf(actor));
    if (foes.length === 0) return;
    const target = foes.reduce((low, unit) => (unit.hp < low.hp ? unit : low));
    const bite = spellPower(actor, balance) * (1 - reduction(target.magicResist, actor.level, balance)) * (1 + (target.weak?.sacred ?? 0));
    const amount = bearable(target, Math.max(1, Math.round(healed * share * bite)));
    if (amount <= 0) return;
    damage(target, amount, actor.id);
    const vars = { actor: actor.name, target: target.name, damage: amount };
    log(() => ({ t, kind: 'smite', actor: actor.id, target: target.id, damage: amount, of: 'sacred', hp: target.hp, text: say(texts, 'smite', actions, vars) }));
    if (target.hp === 0 && fell(target, t, vars)) return;
    // As after any blow (throwBack, above): a guard, a shield or an evade
    // wakes, and a healing potion is drunk, the moment the HP falls below
    // its mark.
    if (target.skills.length > 0) wounded(target, t);
    if (target.potions?.heal) healPotion(target, t);
    if (target.rally) rally(target, t);
  };

  // A blow of the unit's own, plain or of a skill: not a counter, a dance's
  // cut, a storm cloud's or a pet's strike, a summon's blow or a shadow's
  // repeat. Only these wake a sure critical blow (Zniknięcie) and are
  // repeated by a shadow double.
  const ownBlow = (/** @type {Move} */ move) => !move.counter && !move.blade && !move.cloud && !move.pet && !move.summoned && !move.mirror;

  // A blow that does not reach its target: it vanished (Zniknięcie) or its
  // shield stopped it (Twierdza). Logged as a dodge, with its own words.
  const missed = (/** @type {Unit} */ actor, /** @type {Unit} */ target, /** @type {number} */ t, /** @type {Move} */ move, /** @type {string} */ words) => {
    const vars = { actor: actor.name, target: target.name, skill: move.skill?.name };
    log(() => ({
      t,
      kind: 'dodge',
      actor: actor.id,
      target: target.id,
      hp: target.hp,
      ...marksOf(move),
      ...(words === 'blocked' && { blocked: true }),
      ...(MISSES.has(words) && { missed: true }),
      text: say(texts, words, actions, vars),
    }));
  };

  // One blow, plain or shaped by a skill (`move`): its power, the share of
  // armour it ignores, whether it can be dodged or always lands critically,
  // its kind of damage, an effect it carries and whether it pins the target.
  /** @type {(actor: Unit, target: Unit, t: number, move?: Move) => boolean | undefined} whether it struck the target itself */
  const strike = (actor, target, t, move = PLAIN) => {
    // Mgła zaświatów (the place's trait `missChance`): any blow may miss in
    // the fog, on both sides (an answer to a blow never does). Draws a
    // number only where the trait is.
    if (trait?.missChance && !move.counter && rng.chance(trait.missChance)) {
      missed(actor, target, t, move, 'fogMiss');
      return;
    }
    // Szpon orła blinds a foe, Zaćmienie darkens the field: the blow may
    // miss whoever it was meant for (an answer to a dodge never does).
    // Draws a number only where one of them is at work.
    if (evolving && !move.counter) {
      const miss = missOf(actor, move);
      if (miss.chance > 0 && rng.chance(miss.chance)) {
        missed(actor, target, t, move, miss.words);
        // Wieczna noc: a blow that misses in the dark is answered from it.
        const night = miss.words === 'eclipseMiss' ? counterStance(actor.side === 'ally' ? 'enemy' : 'ally', 'eclipse') : null;
        if (night && actor.hp > 0 && night.unit.hp > 0) strike(night.unit, actor, t, { skill: night.stance.skill, counter: true, power: night.stance.counter, undodgeable: true });
        return;
      }
    }
    // Dziecię nocy: the unit hides in the shadow for its first moves; Dar
    // widzenia: the first blow of the other side at each member of the
    // Wieszcz's party misses.
    if (evolving && !move.counter && target.feat?.hidden && target.moves < target.feat.hidden) {
      missed(actor, target, t, move, 'vanished');
      return;
    }
    if (evolving && !move.counter && !target.foreseen && firstMissers.some((unit) => unit.side === target.side && unit.hp > 0)) {
      target.foreseen = true;
      missed(actor, target, t, move, 'foreseen');
      return;
    }
    // Wszechwiedza (`foresee`): every blow of a foe that has struck at the
    // Wszechwidzący's party before (`watched`) may miss. Draws a number only
    // where such a seer stands.
    if (foreseers.length > 0 && !move.counter && target.side !== actor.side) {
      const seer = foreseers.find((unit) => unit.side === target.side && unit.hp > 0);
      if (seer) {
        if (actor.watched && rng.chance(seer.feat.foresee)) {
          missed(actor, target, t, move, 'foreseen');
          return;
        }
        actor.watched = true;
      }
    }
    if (evolving && target.summons.length > 0 && !move.counter) {
      return summonTakes(actor, target, t, move);
    }
    if (evolving && target.stances.some((/** @type {Stance} */ stance) => stance.vanish)) {
      missed(actor, target, t, move, 'vanished');
      return;
    }
    if (evolving && target.feat?.block && rng.chance(target.feat.block)) {
      missed(actor, target, t, move, 'blocked');
      return;
    }
    const weapon = actor.weapon;
    const category = move.category ?? weapon.category;
    // Pierwotna moc: a plain attack takes the trait's element the target is
    // weakest to; Moc stworzenia (`weakestAll`) every spell of the trait's
    // elements, a skill's and one of several elements too, which then strikes
    // with that one alone.
    const maker = evolving && actor.feat?.weakestAll && category === 'magical' ? actor.feat : null;
    const weakestAll = Boolean(maker) && (move === PLAIN || Boolean(move.elements) || maker.elements.includes(move.element));
    const element = weakestAll
      ? weakestOf(target, maker.elements)
      : (move.element ?? (evolving && actor.feat?.weakest && move === PLAIN && category === 'magical' ? weakestOf(target, actor.feat.elements) : weapon.element));
    const attack = move.skill && !move.own ? move.skill.name : weapon.attackName;
    const vars = record ? { actor: actor.name, target: target.name, attack, skill: move.skill?.name, ...move.vars } : NO_WORDS;
    const marks = record ? marksOf(move) : NO_WORDS;
    // Namierzenie: the foe the unit locked on cannot dodge its blows; Pewny
    // cios (the Rdzeń): nor the unit's first own blow; nor can any foe the
    // unit's own blows while Spokojna ręka lasts.
    const locked = evolving && target.focus?.source === actor && target.focus.sure;
    const sureFirst = Boolean(actor.firstSure) && !actor.firstSureUsed && ownBlow(move);
    if (sureFirst) actor.firstSureUsed = true;
    const steady = evolving && ownBlow(move) ? actor.stances.find((/** @type {Stance} */ stance) => stance.steady) : null;
    const starry = evolving && Boolean(actor.feat?.sureShots) && ownBlow(move);
    // Siedem gwiazd: the shots pass a share of every armour.
    const starPierce = starry ? (actor.feat.armorIgnore ?? 0) : 0;
    if (category === 'physical' && !move.undodgeable && !locked && !sureFirst && !steady && !starry) {
      const evading = target.evade && target.evade.hits > 0 ? target.evade : null;
      if (evading) evading.hits -= 1;
      const base = cappedChance(target.dodgeRating, actor.level, tuning.dodgeCap, balance);
      // Taniec ostrzy, Riposta, Widmowy krok and Wizja (the whole party)
      // raise it above the cap. Mgła (the Labirynt's blessing) too.
      const bonus =
        (evading ? evading.dodge : 0) +
        (evolving && target.riposte ? target.riposte.dodge : 0) +
        (evolving && target.feat?.kind === 'shadowStep' ? (target.feat.dodge ?? 0) : 0) +
        (evolving ? stanceShare('evasion', target.side) : 0) +
        (target.dodgeChance ?? 0);
      const dodge = bonus ? Math.min(0.95, base + bonus) : base;
      if (rng.chance(dodge)) {
        log(() => ({ t, kind: 'dodge', actor: actor.id, target: target.id, hp: target.hp, ...marks, text: say(texts, wordsFor('dodge', move), actions, vars) }));
        // Krok cienia: the next blow after a dodge is stronger.
        if (evolving && target.feat?.kind === 'shadowStep') target.nextBlow = target.feat.afterDodge;
        const foresight = evolving && !evading && !target.riposte && !move.counter && !move.summoned ? counterStance(target.side, 'evasion') : null;
        if (foresight && actor.hp > 0 && target.hp > 0) strike(target, actor, t, { skill: foresight.stance.skill, counter: true, power: foresight.stance.counter, undodgeable: true });
        if (evading && actor.hp > 0) {
          strike(target, actor, t, { counter: true, power: evading.counter, undodgeable: true });
          // Taniec ostrzy: a cut at a random foe besides the counter, one
          // in sight (Ukryty w mroku).
          const foes = evading.blades && target.hp > 0 ? foesOf(target) : NO_SKILLS;
          if (foes.length > 0) strike(target, rng.pick(inSight(foes)), t, { skill: evading.skill, power: evading.blades, undodgeable: true, blade: true });
        } else if (evolving && target.riposte && actor.hp > 0 && target.hp > 0) {
          const { skill, power, dot } = target.riposte;
          strike(target, actor, t, { skill, counter: true, power, undodgeable: true, dot });
        }
        return;
      }
    } else if (evolving && category === 'physical' && !move.counter) {
      // A sure blow (1498 A): a counter stance's own evasion sees it, and
      // answers it unless a summon struck.
      const foresight = counterStance(target.side, 'evasion');
      if (foresight && rng.chance(foresight.stance.evasion)) {
        log(() => ({ t, kind: 'dodge', actor: actor.id, target: target.id, hp: target.hp, ...marks, text: say(texts, wordsFor('dodge', move), actions, vars) }));
        if (!move.summoned && actor.hp > 0 && target.hp > 0) strike(target, actor, t, { skill: foresight.stance.skill, counter: true, power: foresight.stance.counter, undodgeable: true });
        return;
      }
    } else if (evolving && category !== 'physical' && !move.counter) {
      // Jasnowidzenie: the party sees spells coming too, the sure ones as
      // well (1498 A), and answers them unless a summon cast them.
      const foresight = counterStance(target.side, 'anyBlow');
      if (foresight && rng.chance(foresight.stance.evasion)) {
        log(() => ({ t, kind: 'dodge', actor: actor.id, target: target.id, hp: target.hp, ...marks, text: say(texts, wordsFor('dodge', move), actions, vars) }));
        if (!move.summoned && actor.hp > 0 && target.hp > 0) strike(target, actor, t, { skill: foresight.stance.skill, counter: true, power: foresight.stance.counter, undodgeable: true });
        return;
      }
    }
    // Zniknięcie: the unit's next own blow after vanishing is critical and
    // stronger.
    const vanished = evolving && actor.nextCrit && ownBlow(move) ? actor.nextCrit : null;
    if (vanished) actor.nextCrit = null;
    const raw = rng.float(weapon.min, weapon.max) * actor.damageScale * (move.power ?? 1) * plainly(actor, move) * (actor.damageBonus ? 1 + actor.damageBonus : 1) * (vanished ? 1 + vanished.power : 1);
    const feat = evolving ? actor.feat : null;
    // Zimna krew: the first blow that lands is critical (Sokole oko: the
    // first two).
    const sure = feat?.kind === 'coldBlood' && actor.struck < (feat.sure ?? 1);
    if (feat) actor.struck += 1;
    // Ostrze Rdzenia and Pierwsza krew: the unit's first own blow that lands
    // is critical; Bystre oko: points more of the chance. Spokojna ręka and
    // Krwawy znak: critical blows more often; so does the place's trait
    // (`critBonus`: Szczęście Białoboga), on both sides, with no number
    // drawn of its own.
    const opening = Boolean(actor.openingCrit) && !actor.openedCrit && ownBlow(move);
    if (opening) actor.openedCrit = true;
    const critBonus = (move.critBonus ?? 0) + (actor.critChance ?? 0) + (steady?.critBonus ?? 0) + (evolving ? (target.bloodMark?.crit ?? 0) : 0) + (trait?.critBonus ?? 0);
    const critical = move.alwaysCrit || sure || Boolean(vanished) || opening || rng.chance(Math.min(1, critChance(/** @type {any} */ (actor), target.level, balance) + critBonus));
    const critFactor = critical ? (tuning.critMultiplier + (actor.critPower ?? 0)) * (feat?.critDamage ? 1 + feat.critDamage : 1) : 1;
    // A blow of several elements (Promień Żywiołów) is split between them
    // evenly, each against its resistance and weakness. Mur tarcz hardens
    // the armour of the target's whole side.
    const spread = weakestAll ? undefined : move.elements;
    const wall = evolving && category === 'physical' ? stanceShare('wall', target.side) : 0;
    const defense =
      category === 'physical'
        ? target.armor *
          (1 + wall) *
          (1 - Math.max(move.armorIgnore ?? 0, starPierce)) *
          (critical && feat?.critArmorIgnore ? 1 - feat.critArmorIgnore : 1) *
          // Zręczność's pierce (1588 B), beside the skills', and the Rdzeń's (#532).
          (1 - dexPierce(actor, target, move)) *
          (1 - corePierce(actor, move))
        : resistOf(actor, target, move);
    const weak = (element && target.weak?.[element]) || 0;
    const ward = category === 'magical' ? (target.ward ?? 0) : 0;
    // The spells' power (1689): the magic of a character's side, a weapon's
    // element and a spark among it.
    const power = spellPower(actor, balance);
    // A trophy (the Sala trofeów's; up to #295 also the Encyklopedia's):
    // blows against its creature hit harder.
    const trophy = actor.trophies?.[target.monsterId] ?? 0;
    let amount;
    if (spread) {
      const resisted = reduction(resistOf(actor, target, move), actor.level, balance);
      const share = spread.reduce((/** @type {number} */ sum, /** @type {string} */ each) => sum + (1 - resisted) * (1 + (target.weak?.[each] ?? 0)), 0) / spread.length;
      amount = Math.max(1, Math.round(raw * power * critFactor * share * (1 - ward) * (1 + trophy) * (evolving ? evolved(actor, target, move, category, spread) : 1)));
    } else {
      const plain = raw * (category === 'physical' ? 1 : power) * critFactor * (1 - reduction(defense, actor.level, balance)) * (1 + weak) * (1 - ward) * (1 + trophy);
      // A creature's blow of an element against a character's resistance to
      // it, from the armour's zaklęcia żywiołu (#342, `creatureAttacks` in
      // settlement.json's imbue: off, the resistances guard against the
      // characters' extra damage of the elements alone).
      const guarded = element && target.elementResist?.[element] && guardsCreatures && !(actor.isPlayer || actor.companion) ? 1 - reduction(target.elementResist[element], actor.level, balance) : 1;
      amount = Math.max(1, Math.round(plain * guarded));
      if (evolving) {
        const shelter = target.shelter?.[element] ? 1 - target.shelter[element] : 1;
        amount = Math.max(1, Math.round(amount * evolved(actor, target, move, category, [element]) * shelter));
      }
    }
    // Czary Welesa (the place's trait `spellBonus`): a spell, on both sides,
    // strikes harder by the share.
    if (category === 'magical' && trait?.spellBonus) amount = Math.max(1, Math.round(amount * (1 + trait.spellBonus)));
    // The weapon's zaklęcie żywiołu (#342, 16.12.2026): extra damage of its
    // element on top of the blow, physical or magic, its share of what the
    // blow did (the author: „to powinny być dodatkowe obrażenia (…)
    // liczone od danego przedmiotu”; up to #342 that share of the blow
    // turned into the element). A creature's weak point to the element
    // makes it so much more (as the Bestiariusz shows it: „jak któryś ma
    // brak odporności to bije się takiego mocniej”); a character's or a
    // companion's resistance to the element, from its armour, takes it down
    // („w starciu z graczami powinno to być po prostu tymi dodatkowymi
    // obrażeniami hamowanymi przez odpowiednie odporności”). Neither the
    // armour nor the Odporność na magię guard against it. Shown over the
    // target and in the log as the part from the element (914).
    const imbue = weapon.imbue;
    let elemental = 0;
    /** @type {string | null} The element of `elemental`. */
    let elementalOf = null;
    // Some creatures' blows of an element (#342, the author on 1874 A,
    // 16.12.2026: „niech niektóre stwory mają dodatkowe obrażenia
    // zadawane żywiołem”): a creature from balance.monsters.elementExtra's
    // level up, whose blow is of an element, adds its share of the blow as
    // damage of the element, as a character's enchanted weapon does; not a
    // summon's blow, nor one of several elements.
    const beastly = balance.monsters.elementExtra;
    if (imbue) {
      const fellow = target.isPlayer || target.companion;
      const factor = fellow ? 1 - reduction(target.elementResist?.[imbue.element] ?? 0, actor.level, balance) : 1 + (target.weak?.[imbue.element] ?? 0);
      elemental = Math.max(1, Math.round(amount * imbue.share * factor));
      elementalOf = imbue.element;
      amount += elemental;
    } else if (beastly && actor.monsterId && !move.summoned && !spread && element && actor.level >= beastly.fromLevel) {
      // The resistance to the element from the armour's zaklęcia takes it
      // down: with the whole blow (`guarded` above, with creatureAttacks),
      // or by itself without it.
      const kept = guardsCreatures || !target.elementResist?.[element] ? 1 : 1 - reduction(target.elementResist[element], actor.level, balance);
      elemental = Math.max(1, Math.round(amount * beastly.share * kept));
      elementalOf = element;
      amount += elemental;
    }
    // Naelektryzowane groty: a spark of lightning on top of a blow
    // (Gromowe groty: and the one it struck slows down; Grom Peruna: and it
    // jumps on to another foe).
    const bolt = (/** @type {Unit} */ unit, /** @type {number} */ share) => Math.max(1, Math.round(raw * power * share * (1 - reduction(resistOf(actor, unit, move), actor.level, balance)) * (1 + (unit.weak?.lightning ?? 0))));
    let spark = 0;
    let jump = null;
    if (feat?.kind === 'charged' && !move.cloud && !move.counter && rng.chance(feat.chance)) {
      const resisted = reduction(resistOf(actor, target, move), actor.level, balance);
      spark = Math.max(1, Math.round(raw * power * feat.power * (1 - resisted) * (1 + (target.weak?.[feat.element] ?? 0))));
      amount += spark;
      const others = feat.chain ? foesOf(actor).filter((unit) => unit !== target) : NO_SKILLS;
      if (others.length > 0) jump = feat.chainAll ? others : rng.pick(others);
    }
    // Znak gromu: any blow of the party may strike its foe with lightning.
    const sign = evolving && !move.cloud && !move.counter && !move.pet ? strongestStance('sign', actor.side) : null;
    const thunder = sign && rng.chance(sign.chance) ? bolt(target, sign.power) : 0;
    amount += thunder;
    // Cios ostateczny: a foe low on HP, but no champion, dies of the blow,
    // whatever shields it.
    // Władza nad duszami (`killBelow` of the trait): so does every own blow.
    const below = Math.max(move.killBelow ?? 0, feat?.kind === 'precision' && feat.killBelow && ownBlow(move) ? feat.killBelow : 0);
    const slain = below > 0 && !target.champion && target.hp < below * target.maxHp && !unstoppable(target);
    // The whole blow before a shield and a cap take their share of it.
    const struck = amount;
    const absorbed = slain ? 0 : absorb(target, amount);
    shieldTook(actor.id, absorbed);
    amount -= absorbed;
    if (slain) amount = Math.max(amount, target.hp);
    amount = bearable(target, amount);
    damage(target, amount, actor.id);
    // A slow of 30% puts the next move off as a skill's slow does (1 / (1 -
    // slow) times as late): the spark of Gromowe groty on its target, and
    // Lodowa zbroja on the one who struck it. Each with the one whose slow
    // it is, against whose level the slowed one's Will keeps it off (lands).
    /** @type {[Unit, number, Unit][]} */
    const slowed = [];
    if (spark && feat.slow && target.hp > 0) slowed.push([target, feat.slow, actor]);
    const chill = absorbed ? Math.max(target.veil?.took ? (target.veil.slow ?? 0) : 0, target.shield?.took ? (target.shield.slow ?? 0) : 0) : 0;
    if (chill && actor.hp > 0) slowed.push([actor, chill, target]);
    // Przebudzenie dębu: the oak's roots hold the foe it struck.
    if (move.root && target.hp > 0) slowed.push([target, move.root, actor]);
    // Tarcza żywiołów: the one who struck it burns, slows down or is
    // shocked, one of the three at random.
    const retort = absorbed && target.shield?.took && target.shield.retort && actor.hp > 0 ? target.shield.retort : null;
    const element3 = retort ? rng.int(0, 2) : -1;
    if (element3 === 1) slowed.push([actor, retort.frost, target]);
    // Millstone tears off a share of the target's armour for good.
    const shred = move.armorShred && target.hp > 0 ? Math.round(target.armor * move.armorShred) : 0;
    if (shred) target.armor -= shred;
    const kind = critical ? 'crit' : 'hit';
    // The part of the damage from the weapon's element (914, #342): a
    // number of its own over the target and „w tym N od natury” in the log,
    // both drawn by the client; less its share of what a shield or a cap
    // took of the blow.
    const shown = elementalOf && elemental > 0 ? Math.min(elemental, Math.round((elemental * amount) / Math.max(1, struck))) : 0;
    // The lightning on top of the blow (a spark, Znak gromu), likewise less
    // its share of a shield or a cap, for the fight's sums by kind (#405).
    const bolts = spark + thunder > 0 ? Math.min(spark + thunder, Math.round(((spark + thunder) * amount) / Math.max(1, struck))) : 0;
    log(() => ({
      t,
      kind,
      actor: actor.id,
      target: target.id,
      damage: amount,
      // What kind of damage the blow is (#405; a player: „brakuje dokładnej
      // informacji jakiego rodzaju obrażenia zadaje przeciwnik”), drawn by
      // the client in its colour: 'physical', the element of a spell, the
      // elements of a blow split between several, 'magical' for a spell of
      // none.
      of: damageOf(category, element, spread),
      ...(shown > 0 && { imbued: { element: /** @type {string} */ (elementalOf), damage: shown } }),
      ...(bolts > 0 && { bolt: bolts }),
      absorbed: absorbed || undefined,
      shield: shieldLeft(target),
      hp: target.hp,
      ...marks,
      text:
        say(texts, wordsFor(kind, move), actions, { ...vars, damage: amount }) +
        // A blow of several elements (Promień Żywiołów) uses none of the
        // weapon's, so it names no weakness to it.
        (weak && !spread ? ` ${say(texts, 'weakness', actions, { element: content.elementsById[element].name, percent: Math.round(weak * 100) })}` : '') +
        (spark ? ` ${say(texts, 'charged', actions, { damage: spark })}` : '') +
        (thunder ? ` ${say(texts, 'signSpark', actions, { damage: thunder })}` : '') +
        (slain ? ` ${say(texts, 'slain', actions, vars)}` : '') +
        (shred ? ` ${say(texts, 'armorShred', actions, { percent: Math.round(move.armorShred * 100) })}` : '') +
        (absorbed ? ` ${say(texts, 'absorbed', actions, { absorbed })}` : ''),
    }));
    for (const [unit, slow, source] of slowed) {
      if (!stops(source, unit)) continue;
      unit.next += (slow / (1 - slow)) * unit.interval;
      const rooted = unit === target && slow === move.root;
      log(() => ({ t, kind: 'slow', actor: actor.id, targets: [unit.id], text: say(texts, rooted ? 'rooted' : 'slowOne', actions, { target: unit.name }) }));
    }
    // Grom Peruna: the spark's lightning jumps on to another foe, against
    // that one's magic resistance.
    // Władca burzy: on to every other foe, one after another, each leap
    // weaker by the trait's share.
    const leaps = Array.isArray(jump) ? jump : jump ? [jump] : NO_SKILLS;
    let share = feat?.power ?? 0;
    for (const unit of leaps) {
      if (unit.hp <= 0) continue;
      const leap = bearable(unit, bolt(unit, share));
      damage(unit, leap, actor.id);
      const leapVars = { ...vars, target: unit.name, damage: leap };
      log(() => ({ t, kind: 'hit', actor: actor.id, target: unit.id, damage: leap, of: 'lightning', hp: unit.hp, sweep: true, text: say(texts, 'sparkJump', actions, leapVars) }));
      if (unit.hp === 0) fell(unit, t, leapVars);
      // Krew Peruna (`slowLeaps`): each leap slows the one it struck too.
      else if (feat.slowLeaps && feat.slow && stops(actor, unit)) {
        unit.next += (feat.slow / (1 - feat.slow)) * unit.interval;
        log(() => ({ t, kind: 'slow', actor: actor.id, targets: [unit.id], text: say(texts, 'slowOne', actions, { target: unit.name }) }));
      }
      share *= 1 - (feat.chainDecay ?? 0);
    }
    // Tarcza żywiołów: fire burns the one who struck it with a share of
    // its owner's average blow, lightning may take its next move.
    if (element3 === 0) {
      const ownRaw = ((target.weapon.min + target.weapon.max) / 2) * target.damageScale;
      applyDot(target, actor, { effect: 'burning', chance: 1, power: retort.burn, ticks: Math.round(retort.burnTicks) }, ownRaw, t, { actor: target.name, target: actor.name });
    } else if (element3 === 2 && stops(target, actor, retort.shock)) {
      actor.next += actor.interval;
      log(() => ({ t, kind: 'stun', target: actor.id, label: retort.label, hp: actor.hp, text: say(texts, 'stun', actions, { target: actor.name }) }));
    }
    // Wysysanie: the monster heals by a share of what the blow took.
    if (weapon.drain && !move.counter) {
      const healed = heal(actor, amount * weapon.drain);
      if (healed > 0) log(() => ({ t, kind: 'drain', actor: actor.id, target: actor.id, amount: healed, hp: actor.hp, text: say(texts, 'drain', actions, { actor: actor.name, amount: healed }) }));
    }
    // The Rdzeń's poison and Krwawa danina: a share of the damage back as HP.
    if (actor.lifesteal && amount > 0 && actor.hp > 0) {
      const healed = heal(actor, amount * actor.lifesteal);
      if (healed > 0) log(() => ({ t, kind: 'drain', actor: actor.id, target: actor.id, amount: healed, hp: actor.hp, text: say(texts, 'lifesteal', actions, { actor: actor.name, amount: healed }) }));
    }
    if (evolving) {
      // Krwawy szał: the frenzied heal by a share of what they dealt; so do
      // those with Szał low on HP.
      // Dotyk śmierci drains the life it took.
      let steal = actor.stances.reduce((/** @type {number} */ sum, /** @type {Stance} */ stance) => sum + (stance.lifesteal ?? 0), 0) + (move.drain ?? 0);
      // Gniew wulkanu (`lifestealGrows`): the share grows with the HP lost,
      // as the fury's damage does.
      if (feat?.kind === 'fury' && feat.lifesteal) {
        if (feat.lifestealGrows) steal += feat.lifesteal * furyShare(actor, feat.at);
        else if (actor.hp < feat.lifestealBelow * actor.maxHp) steal += feat.lifesteal;
      }
      // Ciosy leczą (a Kleryk form's trait `aloneSteal`, 1489 B): against
      // creatures (set at the fight's start with Samotność: in full alone, at
      // a part beside companions or other players' echoes; against players
      // at the duels' share, 1709 A) the form heals by a share of what its
      // blow or skill dealt.
      steal += actor.aloneSteal ?? 0;
      const healed = steal && actor.hp > 0 ? heal(actor, drained(actor, move, amount * steal, t)) : 0;
      if (healed > 0) log(() => ({ t, kind: 'drain', actor: actor.id, target: actor.id, amount: healed, hp: actor.hp, text: say(texts, 'lifesteal', actions, { actor: actor.name, amount: healed }) }));
      if (!move.counter) throwBack(target, actor, amount, absorbed, t);
    }
    if (evolving && feat?.pierce && move === PLAIN && actor.hp > 0) {
      const next = behind(target, foesOf(actor));
      if (next) strike(actor, next, t, { power: feat.pierce, undodgeable: true, pierced: true });
    }
    if (evolving && target.guard?.freeze && target.moves < target.guard.until && !move.counter && actor.hp > 0 && stops(target, actor, target.guard.freeze)) {
      actor.next += actor.interval;
      log(() => ({ t, kind: 'stun', target: actor.id, label: target.guard.freezeLabel, hp: actor.hp, text: say(texts, 'frozenMove', actions, { target: actor.name }) }));
    }
    // Ognista nawałnica (a monster's `dot.all`): the effect of its blow may
    // land on every other member of the party as well, each with its own
    // chance against its Will, even when the one struck has fallen.
    const dot = move.dot ?? weapon.dot;
    const swept = dot?.all && !move.counter ? foesOf(actor).filter((foe) => foe !== target) : NO_SKILLS;
    if (target.hp === 0 && fell(target, t, vars)) {
      for (const foe of swept) applyDot(actor, foe, dot, raw, t, { ...vars, target: foe.name });
      // Ostatni cios: a kill by the unit's own blow gives it one more move.
      if (feat?.extraMove && ownBlow(move)) actor.extraMove = true;
      // Żniwo: a soul for every foe the unit kills; Taniec kosy: HP too, and
      // Strzała przeznaczenia for every foe.
      if (feat?.soul) actor.souls = (actor.souls ?? 0) + 1;
      const killHeal = (move.killHeal ?? 0) + (feat?.kind === 'coldBlood' ? (feat.killHeal ?? 0) : 0);
      if (killHeal && actor.hp > 0) {
        const healed = heal(actor, killHeal * actor.maxHp);
        if (healed > 0) log(() => ({ t, kind: 'drain', actor: actor.id, target: actor.id, amount: healed, hp: actor.hp, text: say(texts, 'lifesteal', actions, { actor: actor.name, amount: healed }) }));
      }
      // Władca Nawii: a foe struck down rises too, for a Król Nawii of the
      // striker's side (one that falls of poison rises in tick).
      if (evolving && units.some((unit) => unit.side === actor.side && unit.hp > 0 && unit.feat?.raiseAll)) rise(target, actor.id, t);
      return true;
    }

    if (dot) applyDot(actor, target, dot, raw, t, vars);
    // A second effect of a creature's blow (`dot2`: Czarny Płomień burns and
    // chills at once), with its own chance.
    if (!move.dot && weapon.dot2) applyDot(actor, target, weapon.dot2, raw, t, vars);
    for (const foe of swept) applyDot(actor, foe, dot, raw, t, { ...vars, target: foe.name });
    // Święty ogień: a spirit struck with sacrum burns.
    // Święty płomień (`burnAll`): every other foe burns too, less.
    if (feat?.kind === 'zeal' && (spread ?? [element]).includes(feat.element)) {
      const burn = target.family === 'spirit' ? feat.burn : feat.burnAll;
      if (burn) applyDot(actor, target, { effect: 'burning', chance: 1, power: burn, ticks: Math.round(feat.burnTicks) }, raw, t, vars);
    }
    if (weapon.slow && !move.counter) applySlow(actor, target, weapon.slow, t, vars);
    if (weapon.stun && !move.counter) applyStun(actor, target, weapon.stun, t, vars);
    // Grzmot (the place's trait `stunChance`): any blow that lands may stun
    // the one it strikes, on both sides, unless its Will keeps it off, as a
    // creature's stun does (an answer to a blow never stuns). Draws a number
    // only where the trait is.
    if (trait?.stunChance && !move.counter) applyStun(actor, target, { chance: trait.stunChance, label: trait.stunLabel }, t, vars, 'thunderStun');
    if (weapon.silence && !move.counter) applySilence(actor, target, weapon.silence, t, vars);
    // Trzęsienie ziemi stuns only the foes in the foremost row (its chance
    // drawn for them alone). The target's Will may keep the stun off once it
    // came (stops), as a creature's.
    const front = !move.stunFront || foremost(foesOf(actor)).includes(target);
    const boulder = Boolean(move.frontStun) && foremost(foesOf(actor)).includes(target) && rng.chance(move.frontStun);
    if (((front && (move.stun || (move.stunChance && rng.chance(move.stunChance)))) || boulder) && stops(actor, target)) {
      // Kruszący cios: a stun of more than one move.
      const moves = Math.round(move.stunMoves ?? 1);
      target.next += target.interval * moves;
      log(() => ({ t, kind: 'stun', target: target.id, label: move.stunLabel, hp: target.hp, ...marks, text: say(texts, moves > 1 ? 'stunMoves' : 'stun', actions, { ...vars, moves }) }));
    }
    // Zamieć chills to the end of the fight (Zimowy oddech: the chilled
    // strike weaker; Wieczna zima: every frost spell chills); Sąd marks a
    // family of foes for a few of their moves.
    const frosty = category === 'magical' && (spread ?? [element]).includes('frost');
    // Kataklizm chills deeper: the chilled strike weaker by its share.
    // The target's Will may keep a chill off (lands), and a deeper one.
    const chills = move.chill || (feat?.kind === 'winter' && feat.frostChills && frosty);
    if (chills && (!target.chilled || move.chillWeaken > target.chilled.weaken) && lands(actor, target)) {
      if (target.chilled) target.chilled.weaken = move.chillWeaken;
      else {
        target.chilled = { weaken: Math.max(feat?.kind === 'winter' ? feat.weaken : 0, move.chillWeaken ?? 0) };
        const effect = content.effectsById.chilled;
        log(() => ({ t, kind: 'effect', actor: actor.id, target: target.id, effect: effect.name, element: effect.element, hp: target.hp, text: say(texts, 'effectApplied', actions, { ...vars, effect: effect.name }) }));
      }
    }
    // Szpon orła: the one it struck misses a share of its blows for a few
    // of its moves, unless its Will keeps it off (lands).
    if (move.blind && lands(actor, target)) {
      const turns = Math.round(move.blindTurns);
      target.blinded = { chance: move.blind, until: target.moves + turns };
      log(() => ({ t, kind: 'effect', actor: actor.id, target: target.id, effect: say(texts, 'blindEffect', actions, {}), hp: target.hp, text: say(texts, 'blinded', actions, { target: target.name, turns, chance: Math.round(move.blind * 100) }) }));
    }
    // Ogień niebios may blind the one it strikes; one blinded as hard and as
    // long already (by the same blow's Słup światła) is told so once.
    if (feat?.blindChance && (spread ?? [element]).includes(feat.element) && lands(actor, target, feat.blindChance)) {
      const turns = Math.round(feat.blindTurns);
      const held = target.blinded;
      if (!held || held.chance < feat.blind || held.until < target.moves + turns) {
        target.blinded = { chance: Math.max(held?.chance ?? 0, feat.blind), until: Math.max(held?.until ?? 0, target.moves + turns) };
        log(() => ({ t, kind: 'effect', actor: actor.id, target: target.id, effect: say(texts, 'blindEffect', actions, {}), hp: target.hp, text: say(texts, 'blinded', actions, { target: target.name, turns, chance: Math.round(feat.blind * 100) }) }));
      }
    }
    if (move.mark && target.family === move.markFamily) {
      const turns = Math.round(move.markTurns);
      target.marked = { bonus: move.mark, until: target.moves + turns };
      log(() => ({
        t,
        kind: 'effect',
        actor: actor.id,
        target: target.id,
        effect: move.skill.name,
        hp: target.hp,
        text: say(texts, 'marked', actions, { target: target.name, skill: move.skill.name, turns, percent: Math.round(move.mark * 100) }),
      }));
    }
    if (target.skills.length > 0) wounded(target, t);
    if (target.potions?.heal) healPotion(target, t);
    if (target.rally) rally(target, t);
    // Wróżda (a creature's `vengeance`): whoever strikes it is struck back at
    // once, with that share of its blow (never an answer to an answer).
    if (target.vengeance && !move.counter && actor.hp > 0 && target.hp > 0) {
      strike(target, actor, t, { counter: true, power: target.vengeance, words: { hit: 'vengeance', crit: 'vengeanceCrit', dodge: 'dodge' } });
    }
    // Cień-sobowtór: the shadow repeats the unit's own blow that landed, at
    // the same target, for a share of its power.
    const double = evolving && ownBlow(move) && actor.hp > 0 && target.hp > 0 ? actor.stances.find((/** @type {Stance} */ stance) => stance.mirror) : null;
    if (double) {
      strike(actor, target, t, { skill: double.skill, power: (move.power ?? 1) * double.power, category, element, undodgeable: move.undodgeable, mirror: true });
    } else if (feat?.shadows && ownBlow(move) && actor.hp > 0 && target.hp > 0) {
      // Serce nocy: the trait's shadows repeat it, for its share.
      strike(actor, target, t, {
        power: (move.power ?? 1) * feat.shadows,
        category,
        element,
        undodgeable: move.undodgeable,
        mirror: true,
        words: { hit: 'shadowsHit', crit: 'shadowsCrit', dodge: 'shadowsMiss' },
      });
    }
    return true;
  };

  // The opponent standing furthest back, the quickest kill among equals,
  // of those in sight (Ukryty w mroku): a hidden one at the back is passed
  // over while one without it stands further forward.
  const furthestBack = (/** @type {Unit} */ actor, /** @type {Unit[]} */ opponents) => pickTarget(actor, hindmost(inSight(opponents)));

  // A plain blow at the one the unit chooses. Cios w cały szyk (666: a
  // monster's attack with `cleave`): each other member of the other side
  // still standing takes the blow too, at that share of its power, each on
  // its own (a dodge, a critical blow and the blow's effect for each), at
  // once as a sweep's blows land. Without it, the same draws as one blow.
  const plainBlow = (/** @type {Unit} */ actor, /** @type {Unit[]} */ opponents, /** @type {number} */ t) => {
    // Tratowanie (a creature's `trample`, Nawia): every one in the foremost
    // row of the other side, each at full strength and on its own (a dodge,
    // a critical blow and the blow's effect for each), at once as a sweep's
    // blows land; a blow at many, so no other choice of target.
    if (actor.weapon.trample) {
      const row = foremost(opponents);
      for (const [index, unit] of row.entries()) {
        if (unit.hp > 0 && actor.hp > 0) strike(actor, unit, t, index === 0 ? PLAIN : { sweep: true });
      }
      return;
    }
    const target = intercepted(actor, /** @type {Unit} */ (pickTarget(actor, opponents)), t);
    strike(actor, target, t);
    // Dwa kęsy (a creature's `hits`, Nawia): more blows in the same move, at
    // the same target while it stands, else at another chosen as any.
    for (let blow = 1; blow < (actor.weapon.hits ?? 1); blow++) {
      const left = opponents.filter((unit) => unit.hp > 0);
      if (actor.hp <= 0 || left.length === 0) break;
      strike(actor, target.hp > 0 ? target : /** @type {Unit} */ (pickTarget(actor, left)), t);
    }
    const share = actor.weapon.cleave;
    if (!share) return;
    // Cios w cel i tych obok (`near`, Prawia): the share only for those
    // standing next to the target, in its row or the row right before or
    // behind it, so from the front row the back row is not next to it.
    const depth = DEPTH[target.position] ?? 0;
    for (const other of opponents) {
      if (other === target || other.hp <= 0 || actor.hp <= 0) continue;
      if (actor.weapon.near && Math.abs((DEPTH[other.position] ?? 0) - depth) > 1) continue;
      strike(actor, other, t, { power: share, sweep: true });
    }
  };

  // The one standing right behind a unit (Przebijający strzał), if anyone.
  const behind = (/** @type {Unit} */ target, /** @type {Unit[]} */ opponents) => {
    const depth = DEPTH[target.position] ?? 0;
    const further = opponents.filter((/** @type {Unit} */ unit) => unit.hp > 0 && (DEPTH[unit.position] ?? 0) > depth);
    if (further.length === 0) return null;
    const next = Math.min(...further.map((/** @type {Unit} */ unit) => DEPTH[unit.position] ?? 0));
    return further.find((/** @type {Unit} */ unit) => (DEPTH[unit.position] ?? 0) === next);
  };

  // Whether a verdict (a strike that waits for a foe below its mark, Wyrok)
  // may go now: a foe in sight below the mark, or a lone foe in sight at
  // any HP where the skill says so (`loneAny`: the Inkwizytorzy's verdicts,
  // 1271 B, so that one against one they do not wait out half the fight).
  const verdictOpen = (/** @type {Unit[]} */ seen, /** @type {Params} */ p) => (p.loneAny && seen.length === 1) || seen.some((unit) => unit.hp < p.below * unit.maxHp);

  // Who a skill's blow goes to: the back (Cios w plecy, Egzekucja), the
  // front (Wyłom), the foe with the most HP (Strzał z ukrycia), the weakest
  // of those below the mark (Wyrok; a lone foe at any HP with `loneAny`),
  // else the usual target; each of those in sight (Ukryty w mroku).
  const skillTarget = (/** @type {Unit} */ actor, /** @type {Unit[]} */ opponents, /** @type {Params} */ p) => {
    const seen = inSight(opponents);
    // Cios ostateczny looks first for a foe it kills at once, the lowest on
    // HP of them.
    if (p.killBelow) {
      const doomed = seen.filter((unit) => !unit.champion && unit.hp < p.killBelow * unit.maxHp);
      if (doomed.length > 0) return doomed.reduce((best, unit) => (unit.hp / unit.maxHp < best.hp / best.maxHp ? unit : best));
    }
    // Szpon orła: the foe with the fewest HP.
    if (p.target === 'weakest') return seen.reduce((best, unit) => (unit.hp < best.hp ? unit : best));
    // Pieczęć świętości and Krwawy znak: a foe without their mark first.
    if (p.seal || p.bloodMark) {
      const fresh = seen.filter((unit) => !(p.seal ? unit.sealed : unit.bloodMark));
      if (fresh.length > 0) return pickTarget(actor, fresh);
    }
    if (p.target === 'back') return furthestBack(actor, seen);
    if (p.target === 'front') return pickTarget(actor, foremost(seen));
    if (p.target === 'strongest') return seen.reduce((/** @type {Unit} */ best, /** @type {Unit} */ unit) => (unit.hp > best.hp ? unit : best));
    if (p.below !== undefined && !(p.loneAny && seen.length === 1)) {
      return seen.filter((/** @type {Unit} */ unit) => unit.hp < p.below * unit.maxHp).reduce((/** @type {Unit | null} */ best, /** @type {Unit} */ unit) => (!best || unit.hp / unit.maxHp < best.hp / best.maxHp ? unit : best), /** @type {Unit | null} */ (null));
    }
    return pickTarget(actor, seen);
  };

  // Opiekun: a heal takes one bad effect off as well (Łaska: every one; a
  // heal that takes them all off, Cudowne uzdrowienie: `all`).
  const cleanse = (/** @type {Unit} */ unit, /** @type {Unit} */ actor, /** @type {number} */ t, all = false) => {
    for (let count = all || actor.feat?.cleanseAll ? unit.dots.length : 1; count > 0; count--) {
      const dot = unit.dots.shift();
      if (!dot) return;
      log(() => ({ t, kind: 'cleanse', actor: actor.id, target: unit.id, cleared: dot.name, hp: unit.hp, text: say(texts, 'cleansed', actions, { target: unit.name, effect: dot.name }) }));
    }
  };

  // A summon's move: the elemental strikes a random foe with the element it
  // is weakest to, the slime poisons one, a foe in sight (Ukryty w mroku).
  const summonActs = (/** @type {Unit} */ actor, /** @type {Unit} */ summon, /** @type {number} */ t) => {
    const foes = foesOf(actor);
    if (!summon || foes.length === 0 || actor.hp <= 0 || !actor.summons.includes(summon)) return;
    // Dąb wieków: while it stands, the party heals a little every move; the
    // two of Gaj wieków heal it once, by the first of them still standing.
    if (summon.partyHeal && actor.summons.find((/** @type {Unit} */ one) => one.skill === summon.skill && one.partyHeal) === summon) {
      for (const member of units) {
        if (member.side !== actor.side || member.hp <= 0) continue;
        const amount = mend(member, summon.partyHeal * member.maxHp);
        if (amount > 0) log(() => ({ t, kind: 'heal', actor: actor.id, target: member.id, skill: summon.skill.id, skillName: summon.skill.name, amount, hp: member.hp, quiet: true, text: say(texts, 'regen', actions, { skill: summon.name, target: member.name, amount }) }));
      }
    }
    // A summon goes for a Druid whose summons stand too (`lure`, lured
    // above), by the same one draw.
    const foe = summon.front ? /** @type {Unit} */ (pickTarget(actor, foremost(foes))) : rng.pick(lured(inSight(foes)));
    // A wolf, an ent, a bear or a skeleton strikes with its claws, branches
    // or sword: a physical blow, which may miss, the skeleton's with its
    // poison (Wskrzeszenie), the oak's rooting its foe (Przebudzenie dębu).
    if (summon.physical) {
      strike(actor, foe, t, {
        skill: summon.skill,
        power: summon.power,
        category: 'physical',
        summoned: true,
        ...(summon.dot && { dot: summon.dot }),
        ...(summon.root && { root: summon.root }),
        ...(summon.stunChance && { stunChance: summon.stunChance, stunLabel: summon.stunLabel }),
        ...(summon.order && { summonOrder: summon.order }),
        words: { hit: 'summonStrike', crit: 'summonStrike', dodge: 'summonMiss' },
        vars: { summon: summon.name },
      });
      return;
    }
    if (summon.dot) {
      log(() => ({ t, kind: 'skill', actor: actor.id, skill: summon.skill.id, skillName: summon.skill.name, targets: [foe.id], text: say(texts, 'summonSpit', actions, { summon: summon.name }) }));
      applyDot(actor, foe, summon.dot, summon.raw, t, { actor: actor.name, target: foe.name });
      return;
    }
    // Zastęp niebios: the knights strike with their own element (sacrum).
    const element = summon.element ?? weakestOf(foe, ELEMENTAL);
    strike(actor, foe, t, {
      skill: summon.skill,
      power: summon.power,
      category: 'magical',
      element,
      summoned: true,
      ...(summon.order && { summonOrder: summon.order }),
      words: 'summonHit',
      vars: { summon: summon.name, element: content.elementsById[element].name },
    });
  };

  // What a third form's blow leaves on the foe it reached: Lodowy grobowiec
  // locks it in ice for a few of its moves, and until it moves again it
  // takes more; Pieczęć świętości makes it take more from everyone and heal
  // no more, to the end of the fight; Krwawy znak (whose blow makes it
  // bleed) makes critical blows find it more often, to the end of the fight.
  const markAfterBlow = (/** @type {Unit} */ actor, /** @type {Unit} */ target, /** @type {Skill} */ skill, /** @type {number} */ t) => {
    const p = skill.params;
    const vars = { actor: actor.name, skill: skill.name, target: target.name };
    const base = { t, actor: actor.id, skill: skill.id, skillName: skill.name, targets: [target.id] };
    if (p.tomb && stops(actor, target)) {
      const moves = Math.round(p.stunMoves ?? 2);
      target.next += target.interval * moves;
      target.frozen = { bonus: p.bonus, until: target.moves + 1 };
      log(() => ({ t, kind: 'stun', target: target.id, label: p.stunLabel, hp: target.hp, skill: skill.id, skillName: skill.name, text: say(texts, 'iceTomb', actions, { ...vars, moves, bonus: Math.round(p.bonus * 100) }) }));
    } else if (p.seal) {
      target.sealed = { source: actor, bonus: Math.max(target.sealed?.bonus ?? 0, p.damage) };
      log(() => ({ ...base, kind: 'skill', text: say(texts, 'sealed', actions, { ...vars, damage: Math.round(p.damage * 100) }) }));
      log(() => ({ t, kind: 'effect', actor: actor.id, target: target.id, effect: skill.name, hp: target.hp, text: say(texts, 'effectApplied', actions, { target: target.name, effect: skill.name }) }));
    } else if (p.bloodMark) {
      target.bloodMark = { crit: Math.max(target.bloodMark?.crit ?? 0, p.critMark) };
      log(() => ({ ...base, kind: 'skill', text: say(texts, 'bloodMarked', actions, { ...vars, crit: Math.round(p.critMark * 100) }) }));
    }
  };

  // What the fourth forms' strikes do besides the blow (1095): Lodowa
  // wieczność locks a second foe in ice; Wyłom stuns the one behind and
  // breaks its target's guard; Wyzwanie czempiona challenges its target;
  // Ścięcie dusz cuts the one beside; Dzień gniewu falls on the next foe
  // when its target falls; Cios z cienia hides its striker until its next
  // move.
  const fourthStrike = (/** @type {Unit} */ actor, /** @type {Unit} */ target, /** @type {Unit[]} */ opponents, /** @type {Skill} */ skill, /** @type {number} */ t, /** @type {boolean} */ landed) => {
    const p = skill.params;
    const vars = { actor: actor.name, skill: skill.name, target: target.name };
    const base = { t, actor: actor.id, skill: skill.id, skillName: skill.name, targets: [target.id] };
    // Wielki mróz locks a third foe too (`targets`), each the strongest left.
    const locked = [target];
    for (let more = 1; p.tomb && more < Math.round(p.targets ?? 1) && actor.hp > 0; more++) {
      const others = inSight(opponents.filter((/** @type {Unit} */ unit) => !locked.includes(unit) && unit.hp > 0));
      if (others.length === 0) break;
      const second = others.reduce((/** @type {Unit} */ best, /** @type {Unit} */ unit) => (unit.hp > best.hp ? unit : best));
      locked.push(second);
      const before = taken[second.id];
      strike(actor, second, t, blowOf(skill, { own: true }));
      if (second.hp > 0 && taken[second.id] > before) markAfterBlow(actor, second, skill, t);
    }
    if (p.stunBehind && actor.hp > 0) {
      const next = behind(target, opponents);
      if (next && stops(actor, next)) {
        next.next += next.interval;
        log(() => ({ t, kind: 'stun', target: next.id, label: p.stunLabel, hp: next.hp, skill: skill.id, skillName: skill.name, text: say(texts, 'stun', actions, { ...vars, target: next.name }) }));
      }
    }
    if (p.sunder && landed && target.hp > 0) {
      target.sundered = Math.max(target.sundered ?? 0, p.sunder);
      log(() => ({ ...base, kind: 'skill', text: say(texts, 'sundered', actions, { ...vars, damage: Math.round(p.sunder * 100) }) }));
    }
    if (p.taunt && target.hp > 0) {
      const turns = Math.round(p.taunt);
      target.taunted = { source: actor, until: target.moves + turns, weaken: p.tauntWeaken ?? 0 };
      log(() => ({ ...base, kind: 'skill', text: say(texts, 'taunted', actions, { ...vars, turns, weaken: Math.round((p.tauntWeaken ?? 0) * 100) }) }));
    }
    if (p.cleave && actor.hp > 0) {
      const depth = DEPTH[target.position] ?? 0;
      const living = opponents.filter((/** @type {Unit} */ unit) => unit !== target && unit.hp > 0);
      const near = living.find((/** @type {Unit} */ unit) => (DEPTH[unit.position] ?? 0) === depth) ?? living[0];
      if (near) strike(actor, near, t, { skill, power: p.cleave, undodgeable: true, sweep: true });
    }
    // Ognisty miecz (`chain`): the sentence goes on while those it falls on
    // fall, from one foe to the next.
    let sentenced = target;
    for (let step = 0; p.onKill && step < (p.chain ? opponents.length : 1) && sentenced.hp <= 0 && actor.hp > 0; step++) {
      const living = inSight(opponents.filter((/** @type {Unit} */ unit) => unit.hp > 0));
      if (living.length === 0) break;
      sentenced = /** @type {Unit} */ (pickTarget(actor, living));
      strike(actor, sentenced, t, blowOf(skill, { own: true, power: p.power * p.onKill }));
    }
    if (p.vanish && actor.hp > 0) actor.stances.push({ skill, until: actor.moves + 1, vanish: true });
  };

  // A ready skill used on the actor's move instead of a plain blow; one
  // marked `once` (the prayer) works once a fight.
  const useSkill = (/** @type {Unit} */ actor, /** @type {Unit[]} */ opponents, /** @type {number} */ t) => {
    if (!skilled || actor.skills.length === 0) return false;
    for (const skill of actor.skills) {
      if (!ACTIVE_KINDS.has(skill.kind) || skill.used || actor.moves < skill.ready || fadedAway(skill)) continue;
      const p = skill.params;
      if (skill.kind === 'heal') {
        // A heal waits until it is needed (#414, the author, 16.12.2026:
        // no healing lost past full HP): one with a mark (`below`, the
        // big heals of the Uzdrowiciel's line, #508) for anyone of its
        // party below it, any other for anyone missing at least its share
        // of the HP, the number its card names (#508: without the HP of
        // the Wisdom on top), or down to the danger mark (needsHeal).
        const party = p.party ? units.filter((unit) => unit.side === actor.side && unit.hp > 0) : [actor];
        // A sealed member calls for none of it (needsHeal).
        const more = Boolean(p.stunFoes);
        if (p.below !== undefined ? !party.some((unit) => (more || !unit.sealed) && unit.hp < p.below * unit.maxHp) : !party.some((unit) => needsHeal(unit, p.heal * unit.maxHp, more))) continue;
      }
      // Strzał z ukrycia works only on the first move; Wyrok waits for a foe
      // in sight below its mark (verdictOpen).
      if (p.opener && actor.moves > 0) continue;
      if (p.below !== undefined && skill.kind === 'strike' && !verdictOpen(inSight(opponents), p)) continue;
      // A character has one summon at a time (the Druid's line two, three
      // and four): another summoning skill waits until there is room, a
      // pack (Zew zwierząt, Gaj wieków) room for all of it, and none calls
      // its own summons again while one of them stands.
      if (skill.kind === 'summon' && (actor.summons.length + (p.pack?.length ?? 1) > summonLimit(actor) || actor.summons.some((/** @type {Unit} */ one) => one.skill === skill))) continue;
      // A duel or a lock waits until the foe it marked falls.
      if ((p.duel || p.lock) && opponents.some((/** @type {Unit} */ unit) => unit.hp > 0 && unit.focus?.source === actor)) continue;
      // A summon or a mark does nothing for the last foe when one plain blow
      // fells it, so the blow goes in instead of a lost move (the skills'
      // audit, 16.12.2026: a Pojedynek, or a Druid's herd for half its mana,
      // at a lone wolf with a few HP left).
      if ((skill.kind === 'summon' || skill.kind === 'mark') && fellsLast(actor, opponents)) continue;
      if (!manaFor(actor, skill.mana, t)) continue;
      actor.mana -= skill.mana;
      skill.ready = actor.moves + skill.cooldown;
      skill.used = skill.once === true;
      const vars = { actor: actor.name, skill: skill.name };
      const base = { t, actor: actor.id, skill: skill.id, skillName: skill.name };
      if (skill.kind === 'heal') {
        const caretaker = evolving && actor.feat?.kind === 'caretaker';
        const party = p.party ? units.filter((unit) => unit.side === actor.side && unit.hp > 0) : [actor];
        for (const member of party) {
          const meant = healMeant(member, p);
          const amount = mend(member, meant);
          overheal(actor, member, meant, amount);
          const own = member === actor;
          // A companion already at full HP gets no line and no "+0": the
          // caster's own line stays, as it says the skill was used, without
          // the "0 HP" when only the others needed it.
          if (own && amount === 0) log(() => ({ ...base, kind: 'skill', target: member.id, hp: member.hp, text: say(texts, 'skillUse', actions, vars) }));
          else if (own || amount > 0)
            log(() => ({
              ...base,
              kind: 'heal',
              target: member.id,
              amount,
              hp: member.hp,
              text: own ? say(texts, 'skillHeal', actions, { ...vars, amount }) : say(texts, 'regen', actions, { skill: skill.name, target: member.name, amount }),
            }));
          smite(actor, amount, t);
          // Cudowne uzdrowienie takes every bad effect off by itself.
          if (caretaker || p.cleanse) cleanse(member, actor, t, Boolean(p.cleanse));
        }
        // Odwrócenie losu: every foe loses its next move (stopFoes), and
        // then the party heals and strikes harder for a while (fateHymn).
        if (p.stunFoes) stopFoes(actor, skill, t);
        if (evolving && p.afterTurns) fateHymn(actor, skill, t);
        // Odnowa goes on healing for a few of the healer's next moves, in a
        // fight with evolutions' state (the code review: a skill of an
        // evolution no longer on crashed the fight without it).
        if (evolving && p.hot) {
          const turns = Math.round(p.hotTurns);
          actor.stances.push({ skill, until: actor.moves + 1 + turns, regen: true, heal: p.hot });
          log(() => ({ ...base, kind: 'skill', target: actor.id, text: say(texts, turns >= 5 ? 'renewalHotMany' : 'renewalHot', actions, { turns, hot: Math.round(p.hot * 100) }) }));
        }
      } else if (skill.kind === 'strike') {
        const target = intercepted(actor, /** @type {Unit} */ (skillTarget(actor, opponents, p)), t);
        const before = taken[target.id];
        strike(actor, target, t, blowOf(skill, { own: true }));
        // Lodowy grobowiec, Pieczęć świętości and Krwawy znak leave their
        // mark on the foe the blow reached, if it still stands.
        if ((p.tomb || p.seal || p.bloodMark) && target.hp > 0 && taken[target.id] > before) markAfterBlow(actor, target, skill, t);
        fourthStrike(actor, target, opponents, skill, t, taken[target.id] > before);
        // Przebijający strzał goes on into the one behind (Strzał w serce:
        // the two behind, one after the other; Mistrzowski strzał: every foe
        // in the rows behind); Ognisty wybuch burns the others.
        if (p.pierceAll) {
          const depth = DEPTH[target.position] ?? 0;
          for (const other of opponents) {
            if (other.hp <= 0 || actor.hp <= 0 || (DEPTH[other.position] ?? 0) <= depth) continue;
            strike(actor, other, t, { skill, power: p.pierce, undodgeable: true, category: p.category, element: p.element, pierced: true });
          }
        } else {
          let from = target;
          for (let pierced = 0; p.pierce && pierced < Math.round(p.pierces ?? 1) && actor.hp > 0; pierced++) {
            const next = behind(from, opponents);
            if (!next) break;
            strike(actor, next, t, { skill, power: p.pierce, undodgeable: true, category: p.category, element: p.element, pierced: true });
            from = next;
          }
        }
        if (p.splash) {
          for (const other of opponents) {
            if (other === target || other.hp <= 0 || actor.hp <= 0) continue;
            strike(actor, other, t, { skill, power: p.splash, category: p.category, element: p.element, sweep: true });
          }
        }
      } else if (skill.kind === 'whirl') {
        // Wir cieni: blows at random foes.
        log(() => ({ ...base, kind: 'skill', targets: opponents.map((/** @type {Unit} */ unit) => unit.id), text: say(texts, 'skillUse', actions, vars) }));
        for (let blow = 0; blow < Math.round(p.blows); blow++) {
          const foes = opponents.filter((/** @type {Unit} */ unit) => unit.hp > 0);
          if (foes.length === 0 || actor.hp <= 0) break;
          strike(actor, rng.pick(foes), t, blowOf(skill, { sweep: true }));
        }
      } else if (skill.kind === 'mark' && (p.duel || p.lock)) {
        // Pojedynek: the foe with the most HP is challenged, and to the end
        // of the fight takes more from the challenger and deals it less;
        // Namierzenie: the usual target takes more from the unit and cannot
        // dodge its blows, until it falls.
        const target = /** @type {Unit} */ (skillTarget(actor, opponents, p));
        target.focus ={ source: actor, skill, damage: p.damage, guard: p.guard ?? 0, sure: Boolean(p.lock) };
        const words = p.duel ? 'duel' : 'locked';
        log(() => ({ ...base, kind: 'skill', targets: [target.id], text: say(texts, words, actions, { ...vars, target: target.name, damage: Math.round(p.damage * 100), guard: Math.round((p.guard ?? 0) * 100) }) }));
        log(() => ({ t, kind: 'effect', actor: actor.id, target: target.id, effect: skill.name, hp: target.hp, text: say(texts, 'effectApplied', actions, { target: target.name, effect: skill.name }) }));
      } else if (skill.kind === 'mark') {
        // Znak śmierci: after a few of the marker's moves its foe takes an
        // echo of what it took meanwhile.
        const target = /** @type {Unit} */ (pickTarget(actor, opponents));
        const turns = Math.round(p.turns);
        target.doom = { source: actor, skill, until: actor.moves + turns, taken: 0, echo: p.echo };
        log(() => ({ ...base, kind: 'skill', targets: [target.id], text: say(texts, 'doomed', actions, { ...vars, target: target.name, turns, echo: Math.round(p.echo * 100) }) }));
        log(() => ({ t, kind: 'effect', actor: actor.id, target: target.id, effect: skill.name, hp: target.hp, text: say(texts, 'effectApplied', actions, { target: target.name, effect: skill.name }) }));
      } else if (skill.kind === 'summon') {
        // Moc puszczy: summons with more HP and stronger blows.
        const grove = evolving && (actor.feat?.kind === 'arcana' || actor.feat?.summonPower) ? actor.feat : null;
        // In a players' duel (the Arena, the guild wars) a summon has its
        // whole HP, and the blows on it strike whole (summonTakes, #491), so
        // it takes as many blows there as anywhere (1271 B, 1495 A).
        const hpBase = actor.maxHp;
        // The Arkanista's line calls its summons out of mana (934 A, 935 A):
        // their HP is a share of the summoner's maximum mana, not its HP, so
        // Mądrość strengthens them by the mana it gives, and only so (until
        // 23.12.2026 the Pradruid's and the Ojciec Puszczy's took it twice:
        // 1% more HP for every 20 or 15 points on top).
        const pool = p.hpFrom === 'mana' ? (actor.maxMana ?? 0) : hpBase;
        // The Druid's line (24.11.2026): each summon has a share of the
        // summoner's maximum HP on top (its trait's `summonLife`), so it
        // grows with the Druid's level and Witalność too, not only with its
        // mana.
        const life = grove?.summonLife ? hpBase * grove.summonLife : 0;
        const stronger = 1 + (grove?.summonPower ?? 0);
        // The slime's poison: a share of the summoner's average blow a move.
        const raw = ((actor.weapon.min + actor.weapon.max) / 2) * actor.damageScale;
        // Zew zwierząt and Gaj wieków call a pack at once (`pack`,
        // 21.11.2026): each of its own, with its name, figure and numbers
        // over the skill's, and its place in the pack (`order`), which its
        // events carry, so the playback gives each its card. The skill went
        // only with room for the whole pack (above).
        const members = p.pack ? p.pack.map((/** @type {Record<string, any>} */ one) => ({ ...p, ...one })) : [p];
        const called = members.map((/** @type {Record<string, any>} */ m, /** @type {number} */ index) => {
          const hp = Math.max(1, Math.round((pool * m.hp * (1 + (grove?.summonHp ?? 0)) + life) * summonHpShare));
          const name = m.summonName;
          const order = p.pack ? index + 1 : 0;
          const summon = {
            skill,
            name,
            hp,
            // Its full HP.
            maxHp: hp,
            until: actor.moves + Math.round(m.turns),
            power: m.power === undefined ? undefined : m.power * stronger * summonShare(actor),
            raw,
            dot: m.dotEffect ? { effect: m.dotEffect, chance: 1, power: m.dotPower * summonShare(actor), ticks: Math.round(m.dotTicks) } : null,
            // A slime bursts when it falls; a wolf, an ent, a bear or a
            // skeleton strikes with its body; the white wolf howls (howl), the
            // oak roots the foes it strikes (root).
            burst: Boolean(m.burst),
            physical: Boolean(m.physical),
            ...(m.howl && { howl: m.howl }),
            // In the Wieże the Druid line's roots slow by a share of that
            // (1249 B, re-tuned in 1271 B: evolutions.json towerSummonRoot;
            // towerFight in towers.js).
            ...(m.root && { root: m.root * (actor.summonRootScale ?? 1) }),
            // The fourth forms' summons: the bear strikes the foe in front and
            // may stun it, the Dąb wieków heals the party every move.
            ...(m.front && { front: true, stunChance: m.stunChance, stunLabel: m.stunLabel }),
            ...(m.partyHeal && { partyHeal: m.partyHeal }),
            // The fifth forms' summons: knights of sacrum (Zastęp niebios)
            // and knights who rise again whenever they fall (Wieczny legion,
            // each with its place among them, so the playback raises its
            // card), with the creature they are drawn as.
            ...(m.element && { element: m.element }),
            ...(m.returns && { returns: m.returns, figure: m.summon, order: order > 0 ? order : 1 }),
            ...(order > 0 && { order }),
            ...(m.tank && { tank: true }),
          };
          // A tank (the Druid line's ent and oaks, the hunter's brown bear and tur)
          // stands before the summons that are not, whenever it was called,
          // and takes the foes' blows first (the author, #385, 16.12.2026:
          // „I skoro Ent jest tankiem, to powinien stać na Przodzie, a
          // Niedźwiedź na środku albo też na Przodzie”).
          const behind = m.tank ? actor.summons.findIndex((/** @type {Unit} */ one) => !one.tank) : -1;
          if (behind >= 0) actor.summons.splice(behind, 0, summon);
          else actor.summons.push(summon);
          // Legion Nawii: more of the same at once, as many as may stand (the
          // event says how many stood, so the playback gives each its card).
          let count = 1;
          for (let more = 1; more < Math.round(m.count ?? 1) && actor.summons.length < summonLimit(actor); more++) {
            actor.summons.push({ ...summon, ...(m.returns && { order: more + 1 }) });
            count += 1;
          }
          log(() => ({
            ...base,
            kind: 'summon',
            state: 'up',
            target: actor.id,
            summon: name,
            figure: m.summon,
            summonHp: hp,
            ...(count > 1 && { count }),
            ...(order > 0 && { order }),
            // A tank's card stands at the front of the board (#385).
            ...(m.tank && { tank: true }),
            // The Druid's line: its summons draw the foes' blows (`lure`,
            // lured above), which the log says and the playback shows.
            ...(grove?.lure && { lure: true }),
            hp: actor.hp,
            text:
              say(texts, 'summonUp', actions, { ...vars, summon: name, hp }) +
              (m.howl ? ` ${say(texts, 'summonHowl', actions, { howl: Math.round(m.howl * 100) })}` : '') +
              (grove?.lure ? ` ${say(texts, 'summonLure', actions, { summon: name })}` : ''),
          }));
          return { summon, m };
        });
        for (const { summon, m } of called) {
          if (m.charge) {
            // Przywołanie żubra (Zew zwierząt): the bison charges the foe in
            // front at once and stuns it, then stands as a summon does.
            const front = foremost(opponents);
            if (front.length === 0 || actor.hp <= 0) continue;
            const target = /** @type {Unit} */ (pickTarget(actor, front));
            strike(actor, target, t, {
              skill,
              power: m.charge * stronger,
              category: 'physical',
              summoned: true,
              stun: true,
              stunLabel: m.stunLabel,
              words: { hit: 'chargeHit', crit: 'chargeHit', dodge: 'chargeMiss' },
              vars: { summon: summon.name },
              ...(summon.order && { summonOrder: summon.order }),
            });
          } else summonActs(actor, summon, t);
        }
      } else if (p.curse) {
        // Klątwa rozkładu: no blow, a poison on every foe that wears its
        // armour away, of the curser's average blow.
        log(() => ({ ...base, kind: 'skill', targets: opponents.map((/** @type {Unit} */ unit) => unit.id), text: say(texts, 'skillUse', actions, vars) }));
        const raw = ((actor.weapon.min + actor.weapon.max) / 2) * actor.damageScale;
        // Pomór: the poisoned strike weaker (`weaken`, as Czarny jad's).
        const dot = { effect: p.dotEffect, chance: p.dotChance ?? 1, power: p.dotPower, ticks: Math.round(p.dotTicks), decay: p.decay, ...(p.weaken && { weaken: p.weaken }) };
        for (const target of opponents) {
          if (target.hp > 0) applyDot(actor, target, dot, raw, t, { actor: actor.name, target: target.name });
        }
      } else {
        // A sweep: every opponent, each hit on its own; a lone one takes the
        // stronger single blow. Huragan stali turns twice (`spins`); a bolt
        // of Gniew Peruna may jump on to another foe (`chainChance`).
        // Lament dusz: more for every soul gathered in this fight (`perSoul`).
        const power = (opponents.length === 1 && skill.params.single !== undefined ? skill.params.single : skill.params.power) + (p.perSoul ?? 0) * (actor.souls ?? 0);
        /** @type {Unit[]} */
        const hit = [];
        const spins = Math.max(1, Math.round(p.spins ?? 1));
        for (let spin = 0; spin < spins; spin++) {
          if (spin > 0 && (actor.hp <= 0 || !opponents.some((/** @type {Unit} */ unit) => unit.hp > 0))) break;
          log(() => ({
            ...base,
            kind: 'skill',
            targets: opponents.filter((/** @type {Unit} */ unit) => spin === 0 || unit.hp > 0).map((/** @type {Unit} */ unit) => unit.id),
            text: say(texts, spin === 0 ? 'skillUse' : spin === 1 ? 'secondSpin' : 'thirdSpin', actions, vars),
          }));
          for (const target of opponents) {
            // One that fell of a blow thrown back strikes no more (the code
            // review, 12.11.2026).
            if (actor.hp <= 0) break;
            if (target.hp <= 0) continue;
            if (strike(actor, target, t, blowOf(skill, { power, sweep: true })) && !hit.includes(target)) hit.push(target);
            if (!p.chainChance || !rng.chance(p.chainChance)) continue;
            const others = opponents.filter((/** @type {Unit} */ unit) => unit !== target && unit.hp > 0);
            if (others.length > 0) {
              strike(actor, rng.pick(others), t, {
                skill,
                power: p.chainPower,
                category: p.category,
                element: p.element,
                sweep: true,
                words: { hit: 'chainHit', crit: 'chainHit', dodge: 'chainHit' },
              });
            }
          }
        }
        // A slow of 50% halves a hit enemy's speed until its next move: it
        // waits twice as long for it, 1 / (1 - slow) times. Only those the
        // sweep hit ("Każdy trafiony"): not one that vanished, blocked or
        // dodged it, or whose summon took the blow, nor one whose Will kept
        // the slow off (stops).
        if (skill.params.slow && actor.hp > 0) {
          const slowed = hit.filter((/** @type {Unit} */ unit) => unit.hp > 0 && stops(actor, unit));
          const delay = skill.params.slow / (1 - skill.params.slow);
          for (const unit of slowed) unit.next += delay * unit.interval;
          if (slowed.length > 0) {
            const one = slowed.length === 1;
            log(() => ({ ...base, kind: 'slow', targets: slowed.map((/** @type {Unit} */ unit) => unit.id), text: say(texts, one ? 'slowOne' : 'slow', actions, { target: slowed[0].name }) }));
          }
        }
        // Święte światło heals the whole party a little.
        if (p.partyHeal && actor.hp > 0) {
          for (const member of units) {
            if (member.side !== actor.side || member.hp <= 0) continue;
            const amount = mend(member, p.partyHeal * member.maxHp);
            if (amount > 0) log(() => ({ ...base, kind: 'heal', target: member.id, amount, hp: member.hp, quiet: true, text: say(texts, 'regen', actions, { skill: skill.name, target: member.name, amount }) }));
            smite(actor, amount, t);
          }
        }
        // Tysiąc cieni: no foe can strike its user until its next move.
        if (p.vanish && actor.hp > 0) actor.stances.push({ skill, until: actor.moves + 1, vanish: true });
      }
      return true;
    }
    return false;
  };

  // The text that tells what a stance gives, with its numbers.
  // A second form's stance names its own words (`words`), with the
  // stance's numbers as percents.
  const stanceText = (/** @type {Unit} */ unit, /** @type {Skill} */ skill, /** @type {number} */ turns, /** @type {Stance} */ stance) => {
    const p = skill.params;
    const vars = { actor: unit.name, skill: skill.name, turns };
    const percent = (/** @type {number} */ value) => Math.round(value * 100);
    if (p.words) {
      const values = Object.fromEntries(Object.entries(stance).filter(([, value]) => typeof value === 'number').map(([key, value]) => [key, percent(value)]));
      return say(texts, p.words, actions, { ...values, ...vars });
    }
    if (p.provoke) return say(texts, 'stanceProvoke', actions, { ...vars, reflect: percent(p.reflect) });
    if (p.cloud) return say(texts, 'stanceCloud', actions, vars);
    if (p.pet) return say(texts, 'stancePet', actions, vars);
    if (p.regen) return say(texts, 'stanceRegen', actions, { ...vars, heal: percent(p.heal) });
    return say(texts, 'stanceFrenzy', actions, { ...vars, damage: percent(p.damage), lifesteal: percent(p.lifesteal), taken: percent(p.taken) });
  };

  // The start of an evolved unit's move: what ran its time out ends (a
  // stance, a summon), a mark of death strikes its echo, Arkana gives mana
  // back, a ready stance wakes, and the stances and the summon act.
  const evolutionMove = (/** @type {Unit} */ actor, /** @type {number} */ t) => {
    for (const stance of actor.stances) {
      if (actor.moves < stance.until) continue;
      const { skill } = stance;
      log(() => ({ t, kind: 'fade', actor: actor.id, target: actor.id, skill: skill.id, skillName: skill.name, text: say(texts, 'skillEnd', actions, { actor: actor.name, skill: skill.name }) }));
      for (const unit of units) if (unit.veil?.stance === stance) unit.veil = null;
    }
    actor.stances = actor.stances.filter((/** @type {Stance} */ stance) => actor.moves < stance.until);
    for (const summon of actor.summons.filter((/** @type {Unit} */ one) => actor.moves >= one.until)) {
      actor.summons = actor.summons.filter((/** @type {Unit} */ one) => one !== summon);
      const { name } = summon;
      log(() => ({
        t,
        kind: 'summon',
        state: 'gone',
        actor: actor.id,
        target: actor.id,
        summon: name,
        summonSkill: summon.skill.id,
        ...(summon.order && { summonOrder: summon.order }),
        summonHp: 0,
        hp: actor.hp,
        text: say(texts, 'summonGone', actions, { summon: name }),
      }));
    }
    // Wieczny legion: the knights that fell rise again, the first in front,
    // while their time runs and there is room (else they wait).
    if (actor.fallen?.length) {
      /** @type {Unit[]} */
      const waiting = [];
      for (const knight of actor.fallen) {
        if (actor.moves >= knight.until) continue;
        if (actor.summons.length >= summonLimit(actor)) {
          waiting.push(knight);
          continue;
        }
        knight.hp = Math.max(1, Math.round(knight.maxHp * knight.returns));
        actor.summons.unshift(knight);
        log(() => ({
          t,
          kind: 'summon',
          state: 'up',
          actor: actor.id,
          target: actor.id,
          skill: knight.skill.id,
          skillName: knight.skill.name,
          summon: knight.name,
          figure: knight.figure,
          summonHp: knight.hp,
          order: knight.order,
          hp: actor.hp,
          text: say(texts, 'summonReturns', actions, { summon: knight.name, hp: knight.hp }),
        }));
      }
      actor.fallen = waiting;
    }
    for (const foe of units) {
      const doom = foe.doom;
      if (!doom || doom.source !== actor || actor.moves < doom.until) continue;
      foe.doom = null;
      const echo = bearable(foe, Math.round(doom.taken * doom.echo));
      if (foe.hp <= 0 || echo <= 0) continue;
      damage(foe, echo, actor.id);
      const vars = { skill: doom.skill.name, target: foe.name, damage: echo };
      log(() => ({ t, kind: 'hit', actor: actor.id, target: foe.id, damage: echo, hp: foe.hp, skill: doom.skill.id, skillName: doom.skill.name, sweep: true, text: say(texts, 'echo', actions, vars) }));
      if (foe.hp === 0 && fell(foe, t, vars)) continue;
      // As after a blow (throwBack above).
      if (foe.skills.length > 0) wounded(foe, t);
      if (foe.potions?.heal) healPotion(foe, t);
      if (foe.rally) rally(foe, t);
    }
    if (actor.feat?.kind === 'arcana') actor.mana = Math.min(actor.maxMana ?? 0, actor.mana + Math.round((actor.maxMana ?? 0) * actor.feat.regen));
    // Harmonia żywiołów: the elements of the unit's last move count from now.
    if (actor.harmony) {
      for (const element of actor.harmony.fresh) actor.harmony.used.add(element);
      actor.harmony.fresh.clear();
    }
    // Wielkie namaszczenie makes a choir's bonus bigger.
    const anointed = actor.feat?.kind === 'anointing' ? 1 + actor.feat.bonus : 1;
    for (const skill of actor.skills) {
      if (!STANCE_KINDS.has(skill.kind) || actor.moves < skill.ready || fadedAway(skill) || actor.stances.some((/** @type {Stance} */ stance) => stance.skill === skill)) continue;
      const p = skill.params;
      // Psalm waits for someone of the party below its mark; Szał bestii
      // for its user's own HP below it. A regeneration with nothing else
      // (Psalm, Aura życia) waits for someone of the party missing at least
      // what it gives in all its moves (#414: no healing lost past full HP;
      // its card's {healTotal%}, regenValues) or down to the danger mark
      // (needsHeal); a choir sings on time for its damage.
      // A sealed member calls for no regeneration that does nothing else.
      const healsOnly = p.chorus === undefined && p.evasion === undefined;
      if (p.regen && p.below !== undefined && !units.some((unit) => unit.side === actor.side && unit.hp > 0 && !(healsOnly && unit.sealed) && unit.hp < p.below * unit.maxHp)) continue;
      if (p.regen && p.below === undefined && p.chorus === undefined && p.evasion === undefined && !units.some((unit) => unit.side === actor.side && unit.hp > 0 && needsHeal(unit, p.heal * unit.maxHp * Math.round(p.turns)))) continue;
      if (!p.regen && p.below !== undefined && actor.hp >= p.below * actor.maxHp) continue;
      if (!manaFor(actor, skill.mana, t)) continue;
      actor.mana -= skill.mana;
      skill.ready = actor.moves + skill.cooldown;
      const turns = Math.round(p.turns);
      const stance = {
        skill,
        until: actor.moves + turns,
        damage: p.damage,
        lifesteal: p.lifesteal,
        taken: p.taken,
        provoke: p.provoke,
        reflect: p.reflect,
        cloud: p.cloud,
        pet: p.pet,
        regen: p.regen,
        heal: p.heal,
        power: p.power,
        // A cloud's blow at a lone foe, as a sweep's `single` (Stos, 1271 B).
        single: p.single,
        category: p.category,
        element: p.element,
        // The second forms' stances: a roar that weakens the other side, a
        // wall of shields, a choir's damage, a vanishing, a shadow double,
        // and the words of a cloud's every move (Stos).
        weaken: p.weaken,
        wall: p.wall,
        chorus: p.chorus === undefined ? undefined : p.chorus * anointed,
        vanish: p.vanish,
        mirror: p.mirror,
        tickWords: p.tickWords,
        // The third forms' stances: sure, sharper shots (Spokojna ręka), a
        // bonus for every fallen foe (Wiwaty), the party's blows charged
        // with lightning (Znak gromu), the party's dodge (Wizja) and the
        // foes' misses (Zaćmienie).
        steady: p.steady,
        critBonus: p.critBonus,
        perKill: p.perKill,
        sign: p.sign,
        chance: p.chance,
        evasion: p.evasion,
        eclipse: p.eclipse,
        // The fourth forms' stances: the Tytan's shelter and its call of
        // every blow (Tarcza tytana), a ball of lightning at the strongest foe
        // (Kula piorunów), the party's shields of light (Skrzydła
        // światłości), an answer to a dodge or a miss (Jasnowidzenie,
        // Wieczna noc).
        reduction: p.reduction,
        orb: p.orb,
        stunChance: p.stunChance,
        stunLabel: p.stunLabel,
        partyShield: p.partyShield,
        counter: p.counter,
        anyBlow: p.anyBlow,
        // The fifth forms' stances: a constellation's sure shots
        // (Gwiazdozbiór) and a sun that sets its foe on fire (Narodziny
        // słońca).
        undodgeable: p.undodgeable,
        // Oko burzy: the user takes less while it stands in the storm's eye.
        shelter: p.shelter,
        dot: p.dotEffect ? { effect: p.dotEffect, chance: p.dotChance ?? 1, power: p.dotPower, ticks: Math.round(p.dotTicks) } : undefined,
      };
      if (p.guardAll) stance.provoke = true;
      actor.stances.push(stance);
      // Skrzydła światłości, Ostoja, Płaszcz zimy: a veil over each of the
      // party for as long as the stance lasts (#414: their shields and
      // retort outlived the stance, for the whole fight), a bigger one kept.
      if (p.partyShield) {
        for (const member of units) {
          if (member.side !== actor.side || member.hp <= 0) continue;
          const points = Math.round(member.maxHp * p.partyShield * faded());
          if ((member.veil?.points ?? 0) >= points) continue;
          // Płaszcz zimy: whoever strikes the veil slows down.
          member.veil = { points, reflect: p.retort ?? 0, slow: p.slow ?? 0, stance, took: 0 };
        }
      }
      // Zniknięcie: the next own blow is critical and stronger.
      if (p.vanish) actor.nextCrit = { power: p.power ?? 0 };
      log(() => ({ t, kind: 'skill', actor: actor.id, target: actor.id, skill: skill.id, skillName: skill.name, text: stanceText(actor, skill, turns, stance) }));
      // Skrzydła światłości and Sześć skrzydeł (3004 A): spread, they burn
      // every foe with their light, a lone foe harder (`flare`,
      // `flareSingle`, as a sweep's `power` and `single`).
      if (p.flare !== undefined) {
        const foes = foesOf(actor);
        const power = foes.length === 1 && p.flareSingle !== undefined ? p.flareSingle : p.flare;
        for (const foe of foes) if (foe.hp > 0 && actor.hp > 0) strike(actor, foe, t, { skill, power, category: p.category, element: p.element, sweep: true });
      }
    }
    for (const stance of actor.stances) {
      const { skill } = stance;
      if (stance.cloud) {
        const foes = foesOf(actor);
        if (foes.length === 0) continue;
        log(() => ({ t, kind: 'skill', actor: actor.id, skill: skill.id, skillName: skill.name, targets: foes.map((unit) => unit.id), text: say(texts, stance.tickWords ?? 'cloudStrike', actions, { skill: skill.name }) }));
        // A lone foe takes the cloud's `single` where it has one.
        const power = foes.length === 1 && stance.single !== undefined ? stance.single : stance.power;
        for (const foe of foes) {
          if (foe.hp > 0 && actor.hp > 0) strike(actor, foe, t, { skill, power, category: stance.category, element: stance.element, sweep: true, cloud: true, ...(stance.undodgeable && { undodgeable: true }) });
        }
      } else if (stance.orb) {
        // Kula piorunów: lightning at the foe with the most HP, which may
        // lose its next move.
        const foes = inSight(foesOf(actor));
        if (foes.length > 0) {
          const strongest = foes.reduce((/** @type {Unit} */ best, /** @type {Unit} */ unit) => (unit.hp > best.hp ? unit : best));
          strike(actor, strongest, t, {
            skill,
            power: stance.power,
            undodgeable: true,
            category: stance.category,
            element: stance.element,
            pet: true,
            stunChance: stance.stunChance,
            stunLabel: stance.stunLabel,
            ...(stance.dot && { dot: stance.dot }),
          });
        }
      } else if (stance.pet) {
        // A falcon pecks; Kula piorunów strikes with lightning: a foe in
        // sight (Ukryty w mroku).
        const foes = foesOf(actor);
        if (foes.length > 0) strike(actor, rng.pick(inSight(foes)), t, { skill, power: stance.power, undodgeable: true, category: stance.category, element: stance.element, pet: true });
      } else if (stance.regen) {
        for (const member of units) {
          if (member.side !== actor.side || member.hp <= 0) continue;
          const amount = mend(member, stance.heal * member.maxHp);
          if (amount > 0) {
            log(() => ({ t, kind: 'heal', actor: actor.id, target: member.id, skill: skill.id, skillName: skill.name, amount, hp: member.hp, quiet: true, text: say(texts, 'regen', actions, { skill: skill.name, target: member.name, amount }) }));
          }
          smite(actor, amount, t);
        }
      }
    }
    // Each summon acts, the one in front first.
    for (const summon of [...actor.summons]) summonActs(actor, summon, t);
  };

  // The shields from the start (above), in the playback's first moment.
  for (const unit of units) {
    if (!unit.openingShield || !unit.shield) continue;
    const shield = unit.shield.points;
    log(() => ({ t: 0, kind: 'skill', actor: unit.id, target: unit.id, skillName: say(texts, 'openingShieldName', 0), shield, text: say(texts, 'openingShield', 0, { actor: unit.name, shield }) }));
  }

  // Proroctwo: the Prorok's party starts the fight blessed, by the trait's
  // own blessing grown by its bonus, not shared out among the party.
  for (const unit of evolving ? units : NO_SKILLS) {
    const start = unit.feat?.start;
    if (!start) continue;
    const grown = 1 + (unit.feat.bonus ?? 0);
    for (const member of units) {
      if (member.side !== unit.side) continue;
      member.armor = Math.round(member.armor * (1 + (start.armor ?? 0) * grown));
      member.magicResist = Math.round(member.magicResist * (1 + (start.resist ?? 0) * grown));
      member.damageBonus += (start.damage ?? 0) * grown;
    }
    const percent = (/** @type {number | undefined} */ value) => Math.round((value ?? 0) * grown * 100);
    log(() => ({
      t: 0,
      kind: 'skill',
      actor: unit.id,
      skillName: unit.feat.name,
      targets: [],
      text: say(texts, 'blessedStart', 0, { actor: unit.name, trait: unit.feat.name, armor: percent(start.armor), damage: percent(start.damage) }),
    }));
  }

  // Samotność (a Kleryk form's trait `alone`, 2.12.2026: „Trzeba bedzie
  // przyjrzec sie Klerykowi zeby sobie radzil solo”): a form that starts a
  // fight against creatures with nobody else on its side (no companion, no
  // other player: the Wieże, an exploration, a portal or an event without
  // companions) deals them that share more damage, to the end of the
  // fight. The skills of its support paths help a party, so alone it had
  // too little damage to finish its foes. Never beside companions or a
  // Drużyna, nor in the players' duels (the Arena, the guild wars), whose
  // foes are players, nor on the Postrach Krainy and the Bestia Gildii
  // (`soloBonus` false, 1407 B: „bez Bestii Gildii. Samotność działa na
  // wyprawach i w Wieżach, czyli tam, skąd przyszła skarga”).
  //
  // Leczenie razi (the trait's `aloneSmite`, 1487 B) and Ciosy leczą
  // (`aloneSteal`, 1489 B, 4.12.2026: the form heals by that share of what
  // its blows and skills deal, strike below) work on the same fights in
  // full, and beside others at a part of it (balance.combat.soloShare):
  // beside its companions alone `companions`, beside another player's echo
  // (a Przymierze's, a Wieża Przymierzy's) `players`. The author,
  // 4.12.2026: „Leczenie razi musi działać z towarzyszami, bo solo oznacza
  // też z towarzyszami”, then „Albo niech razi w mniejszym stopniu z
  // towarzyszami a z echami graczy w jeszcze mniejszym po prostu”. Against
  // players (the Arena, the guild wars) only at the share the duels' rules
  // give them (`duel.solo`, pvp-arena.js duelRules: a quarter since 1709 A,
  // 12.12.2026; never before), the fight's opening line naming that share
  // and its foes, not creatures (aloneDuel…). Draws no random numbers.
  for (const unit of evolving && soloBonus ? units : NO_SKILLS) {
    const alone = unit.feat?.alone ?? 0;
    const smites = unit.feat?.aloneSmite ?? 0;
    const steals = unit.feat?.aloneSteal ?? 0;
    if (!alone && !smites && !steals) continue;
    const players = units.some((other) => other.side !== unit.side && other.isPlayer);
    const share = players ? (duel?.solo ?? 0) : 1;
    if (!share) continue;
    const mates = units.filter((other) => other !== unit && other.side === unit.side);
    const lone = mates.length === 0;
    // A companion's own character is no other player's echo: beside it the
    // companion's share is the companions' (#416), as the character's beside
    // its companions.
    const others = mates.filter((other) => other.isPlayer).length - (unit.companion ? 1 : 0);
    const part = (lone ? 1 : (balance.combat.soloShare?.[others > 0 ? 'players' : 'companions'] ?? 0)) * share;
    if (lone) unit.aloneBonus = alone * share;
    unit.soloSmite = smites * part;
    unit.aloneSteal = steals * part;
    const bonus = lone ? alone * share : 0;
    if (!bonus && !unit.aloneSteal) continue;
    const key = `alone${players ? 'Duel' : ''}${!unit.aloneSteal ? 'Start' : bonus ? 'BothStart' : 'StealStart'}`;
    const vars = { actor: unit.name, trait: unit.feat.name, damage: Math.round(bonus * 100), steal: Math.round(unit.aloneSteal * 100) };
    log(() => ({ t: 0, kind: 'skill', actor: unit.id, skillName: unit.feat.name, targets: [], text: say(texts, key, 0, vars) }));
  }

  // Wieczna zima: the foes of a Lodowy Bóg start the fight chilled, those
  // whose Will does not keep it off (lands); the line names them, unless it
  // is all of them, and is gone when it is none.
  for (const unit of evolving ? units : NO_SKILLS) {
    if (!unit.feat?.chillAll) continue;
    const foes = units.filter((foe) => foe.side !== unit.side);
    const chilled = foes.filter((foe) => lands(unit, foe));
    for (const foe of chilled) foe.chilled = { weaken: Math.max(foe.chilled?.weaken ?? 0, unit.feat.weaken ?? 0) };
    if (chilled.length === 0) continue;
    const vars = { actor: unit.name, trait: unit.feat.name, targets: named(chilled) };
    log(() => ({ t: 0, kind: 'skill', actor: unit.id, skillName: unit.feat.name, targets: chilled.map((foe) => foe.id), text: say(texts, chilled.length === foes.length ? 'chilledStart' : 'chilledStartSome', 0, vars) }));
  }

  // Skills that work from the start: a blessing, a coated blade, a riposte
  // and Harmonia żywiołów.
  for (const unit of skilled ? units : NO_SKILLS) {
    for (const skill of unit.skills) {
      if (!START_KINDS.has(skill.kind) || unit.mana < skill.mana) continue;
      unit.mana -= skill.mana;
      skill.used = true;
      const p = skill.params;
      const vars = { actor: unit.name, skill: skill.name };
      // The account says what the skill gives, with its numbers.
      let text;
      if (skill.kind === 'buff') {
        // The whole side; each one more shares the bonus out (crowd).
        // Namaszczenie makes the bonuses bigger and shares them less.
        const anointing = evolving && unit.feat?.kind === 'anointing' ? unit.feat : null;
        const party = units.filter((other) => other.side === unit.side);
        const share = anointing ? sharedBonus(party.length, p.crowd * (1 - anointing.crowd)) * (1 + anointing.bonus) : sharedBonus(party.length, p.crowd);
        for (const member of party) {
          member.armor = Math.round(member.armor * (1 + p.armor * share));
          member.magicResist = Math.round(member.magicResist * (1 + p.resist * share));
          member.damageBonus += p.damage * share;
          // Wielkie błogosławieństwo: quicker moves too.
          if (p.speed) member.interval /= 1 + p.speed * share;
        }
        const percent = (/** @type {number} */ value) => Math.round(value * share * 100);
        text = say(texts, 'skillBuff', 0, { ...vars, armor: percent(p.armor), resist: percent(p.resist), damage: percent(p.damage) });
        if (p.speed) text += ` ${say(texts, 'skillBuffSpeed', 0, { speed: percent(p.speed) })}`;
        if (party.length > 1) text += ` ${say(texts, 'skillBuffShared', 0, { count: party.length })}`;
      } else if (skill.kind === 'riposte') {
        // Riposta: more dodges, every one answered with a blow that makes the
        // foe bleed.
        const ticks = Math.round(p.dotTicks);
        unit.riposte = { skill, dodge: p.dodge ?? 0, power: p.power, dot: { effect: p.dotEffect, chance: p.dotChance, power: p.dotPower, ticks } };
        text = say(texts, 'skillRiposte', 0, { ...vars, dodge: Math.round((p.dodge ?? 0) * 100), power: Math.round(p.power * 100), ticks });
      } else if (skill.kind === 'harmony') {
        // Harmonia żywiołów: the elements the unit's spells used (evolved,
        // evolutionMove).
        unit.harmony = { bonus: p.bonus, used: new Set(), fresh: new Set() };
        text = say(texts, 'skillHarmony', 0, { ...vars, bonus: Math.round(p.bonus * 100) });
      } else {
        const ticks = Math.round(p.dotTicks);
        unit.weapon = { ...unit.weapon, dot: { effect: p.dotEffect, chance: p.dotChance, power: p.dotPower, ticks, ...(p.weaken && { weaken: p.weaken }) } };
        const effect = content.effectsById[p.dotEffect]?.name ?? p.dotEffect;
        text = say(texts, 'skillCoat', 0, { ...vars, effect, chance: Math.round(p.dotChance * 100), power: Math.round(p.dotPower * 100), ticks });
        if (p.weaken) text += ` ${say(texts, 'skillCoatWeaken', 0, { weaken: Math.round(p.weaken * 100) })}`;
      }
      log(() => ({ t: 0, kind: 'skill', actor: unit.id, target: unit.id, skill: skill.id, skillName: skill.name, text }));
    }
  }

  for (;;) {
    const alive = units.filter((unit) => unit.hp > 0);
    const enemiesLeft = alive.some((unit) => unit.side === 'enemy');
    const alliesLeft = alive.some((unit) => unit.side === 'ally');
    if (!enemiesLeft || !alliesLeft || actions >= actionLimit || (until !== null && alive.every((unit) => unit.next > until))) {
      return {
        // null: the fight dragged on for too long and the allies withdrew.
        won: !enemiesLeft ? true : !alliesLeft ? false : null,
        actions,
        clock,
        events,
        // Each unit's HP, and its mana where the fight counted it (skilled).
        units: units.map((unit) => ({ id: unit.id, hp: unit.hp, ...(skilled && { mana: unit.mana }) })),
        // By unit: what its blows, effects, thrown-back blows and summons
        // took from the other side (its HP, its summons and its shields),
        // and what it lost of its own HP.
        dealt,
        taken,
        // The least HP each unit had at any moment of a duel, null elsewhere.
        lowest,
        drunk,
        drinkers,
      };
    }

    let actor = /** @type {Unit} */ (earliest(alive));
    if (actor === lastActor && streak >= tuning.maxConsecutiveMoves) {
      actor = earliest(alive.filter((unit) => unit !== actor)) ?? actor;
    }
    /** @type {{ actor: Unit | null, streak: number }} */
    const ran = { actor: lastActor, streak };
    streak = actor === lastActor ? streak + 1 : 1;
    lastActor = actor;
    actions += 1;
    const t = Math.round(actor.next);
    clock = t;
    actor.next += actor.interval;

    tickEffects(actor, t);
    // Odwieczna zima (`frostbite`): a chilled unit facing a Wcielenie Zimy
    // freezes a little at the start of each of its moves.
    if (evolving && actor.hp > 0 && isChilled(actor)) frostbite(actor, t);
    if (actor.hp <= 0) continue;
    // Wężowa Panna (a creature's `regen`): her spring heals her a little at
    // the start of each of her moves.
    if (actor.regen && actor.hp < actor.maxHp) {
      const amount = heal(actor, actor.regen * actor.maxHp);
      if (amount > 0) log(() => ({ t, kind: 'drain', actor: actor.id, target: actor.id, amount, hp: actor.hp, text: say(texts, 'spring', actions, { actor: actor.name, amount }) }));
    }
    // Weles (a creature's `shapes`): each move in the next of its shapes, in
    // turn, with that shape's blow; its first move in the first.
    if (actor.shapes) {
      const shape = actor.shapes[(actor.shapeTurn ?? 0) % actor.shapes.length];
      actor.shapeTurn = (actor.shapeTurn ?? 0) + 1;
      if (actor.weapon !== shape.weapon) {
        actor.weapon = shape.weapon;
        actor.damageScale = shape.damageScale;
        // (The shape's blow's look goes with it to the playback, creature-fx.js.)
        log(() => ({ t, kind: 'skill', actor: actor.id, skillName: shape.name, ...(shape.weapon.fx && { fx: shape.weapon.fx }), text: say(texts, 'shapeshift', actions, { actor: actor.name, form: shape.name }) }));
      }
    }
    if (actor.guard && actor.moves >= actor.guard.until) {
      const { skill } = actor.guard;
      actor.armor = Math.round(actor.armor / actor.guard.factor);
      actor.guard = null;
      log(() => ({ t, kind: 'fade', actor: actor.id, target: actor.id, skill: skill.id, skillName: skill.name, text: say(texts, 'skillEnd', actions, { actor: actor.name, skill: skill.name }) }));
    }
    // Wieczny lód: a chilled unit facing a Lodowy Król may freeze and lose
    // its move, less often by its Will (lands). Draws a number only for a
    // chilled unit facing one.
    if (evolving && isChilled(actor) && !unstoppable(actor)) {
      const monarch = freezers.find((unit) => unit.side !== actor.side && unit.hp > 0);
      if (monarch && lands(monarch, actor, monarch.feat.freeze)) {
        log(() => ({ t, kind: 'stun', target: actor.id, label: monarch.feat.freezeLabel, hp: actor.hp, text: say(texts, 'frozenMove', actions, { target: actor.name }) }));
        actor.moves += 1;
        // A lost move is no move of its own: the count of moves in a row
        // stays where it stood, so after three moves of its rival the frozen
        // unit is asked again (the audit of the duel's rules, 23.12.2026:
        // the count began anew, and a rival of the Lodowy Król watched up to
        // fifteen moves in a row).
        ({ actor: lastActor, streak } = ran);
        continue;
      }
    }
    if (evolving) {
      evolutionMove(actor, t);
      if (actor.hp <= 0 || !units.some((unit) => unit.side !== actor.side && unit.hp > 0)) {
        actor.moves += 1;
        continue;
      }
    }

    const opponents = alive.filter((unit) => unit.side !== actor.side && unit.hp > 0);
    // Cisza: a silenced unit uses no skill on this move, only its blow.
    const hushed = actor.silenced === true;
    if (hushed) actor.silenced = false;
    if (!skilled) plainBlow(actor, opponents, t);
    else {
      if (hushed || !useSkill(actor, opponents, t)) plainBlow(actor, opponents, t);
      actor.moves += 1;
      // Ostatni cios: a kill on this move gives the unit one more at once,
      // while foes stand (no more in a row than any unit may make).
      if (evolving && actor.extraMove) {
        actor.extraMove = false;
        if (actor.hp > 0 && units.some((unit) => unit.side !== actor.side && unit.hp > 0)) {
          actor.next = t;
          log(() => ({ t, kind: 'skill', actor: actor.id, skillName: actor.feat.name, targets: [], text: say(texts, 'extraMove', actions, { actor: actor.name, trait: actor.feat.name }) }));
        }
      }
    }
  }
}
