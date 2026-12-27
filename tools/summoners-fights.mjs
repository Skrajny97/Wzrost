// Whether the forms with summons are the strongest by today's rules, on the
// live game's characters as they are saved now (the author, 27.12.2026: „warto
// by było byś to sprawdził na rzeczywistych danych”; what the settled Najazdy
// say is in summoners-census.mjs). Every character of the last week, from
// FROM_LEVEL on, invades explorations of others the rules allow, each with
// the companions or the echoes it has and as worn as it came home, or, for
// one that is on none now, as worn as another of as many; with the game's own
// strengths, penalty and last fight. Then
//   - the same fights with the Kara Najeźdźcy taking its share of the HP of
//     the summons called out of mana too, and of the shields held out of mana
//     (CHANGES), to see whether the penalty leaks there;
//   - the same characters in each of the fifteen forms of their evolution
//     against the same rivals, as the Najeźdźca and as the explorer, so that
//     a form is told apart from the gear of those who play it, and how much
//     stronger than its Moc it proves;
//   - the Arena drużynowa between characters of nearly one level.
// Takes nothing but SELECT. The repository and its logs are public, so it
// prints no name, no id and nothing of one player: only sums over at least
// five fights of at least three characters (share in summoners-census.mjs).
// Run by .github/workflows/rift-census.yml (what: summoner-fights); `--file
// <sqlite>` on a local database. `--each`: the explorations each invades.
// `--part why`: what the strengths' formula misses (why, below); `--part
// fixes`: the strengths reckoned other ways on the same pairs (fixes); `--part
// evens`: the formula on pairs not chosen by it, and the cures side by side;
// `--part chances`: the chance the page shows against the true one; `--part
// release`: a draft of the module (tools/drafts) beside today's.
//
//   node tools/summoners-fights.mjs

import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

import * as engine from '../src/engine/index.js';
import * as invasions from '../src/engine/invasions.js';
import { engineCharacter } from '../src/server/characters.js';
import { evolvedSkills } from './evolution-sim.mjs';
import * as draft from './drafts/invasions.js';
import { content, fit, KINDS, kindOf, mean, nameOf, OF_MANA, openDatabase, pct, share, stageOf, SUMMONERS, told } from './summoners-census.mjs';

const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const FROM_LEVEL = 25;
// Another draw of the pairs (`--salt`), for the noise.
const SALT = option('salt', '');
const DAY = 24 * 3600000;
const EACH = Number(option('each', 24));
const SEEDS = Number(option('seeds', 2));
const SWAP_RIVALS = Number(option('rivals', 10));
const TEAM_RIVALS = 8;
const { edge } = content.invasions.penalty;
const { steep } = content.invasions.strength;

// ---- The rules ----

// What the Kara Najeźdźcy does not take its share of today: the HP of the
// summons called out of mana (`hpFrom`), and what a shield held out of mana
// takes on where its mana is its limit (its other limit, `most`, is a share
// of the HP, which the penalty does lower).
const lessSummons = (keep) => (skill) => {
  if (skill.kind !== 'summon' || skill.params.hpFrom !== 'mana') return skill;
  const { hp, pack } = skill.params;
  return { ...skill, params: { ...skill.params, ...(hp !== undefined && { hp: hp * keep }), ...(pack && { pack: pack.map((one) => (one.hp === undefined ? one : { ...one, hp: one.hp * keep })) }) } };
};
const lessShields = (unit, keep) => (skill) => {
  const { pool, ratio, hpFrom, most = Infinity } = skill.params ?? {};
  return pool && ratio && !hpFrom ? { ...skill, params: { ...skill.params, most: Math.min(most, (pool * ratio * unit.maxMana * keep) / unit.maxHp) } } : skill;
};
const CHANGES = {
  now: null,
  summons: (keep) => (unit) => ({ ...unit, skills: unit.skills.map(lessSummons(keep)) }),
  mana: (keep) => (unit) => ({ ...unit, skills: unit.skills.map(lessSummons(keep)).map(lessShields(unit, keep)) }),
};

// The last fight of an invaded exploration, as invasionFight has it
// (src/engine/invasions.js), with the Najeźdźca changed besides (`change`);
// main() checks that without a change the two end alike.
function lastFight({ explorer, mates, invader, penalty, seed }, change, explorerChange = (/** @type {any} */ unit) => unit) {
  const left = (unit, state) => ({ ...unit, hp: Math.max(1, Math.round(unit.maxHp * state.share)), ...(state.mana !== null && state.mana !== undefined && { mana: Math.min(unit.maxMana ?? 0, state.mana) }) });
  const kit = engine.fightPotions(explorer.potions ?? {}, explorer.healBelow ?? content.potionUse?.healBelow, content);
  const allies = [
    explorerChange({ ...left(engine.duelist(explorer, 'a0', 'ally', content), explorer), ...(Object.keys(kit).length > 0 && { potions: kit }) }),
    ...mates.map((mate, index) => {
      const id = `a${index + 1}`;
      if (!('companion' in mate)) return left(engine.duelist(mate, id, 'ally', content), mate);
      return { ...left(engine.companionCombatant(mate.companion, { id, level: explorer.character.level, classLevel: explorer.character.classLevel }, content), mate), side: 'ally' };
    }),
  ];
  const whole = engine.duelist(invader, 'e0', 'enemy', content);
  const maxHp = Math.max(1, Math.round(whole.maxHp * (1 - penalty)));
  // (Below nothing only in the trials of `evens`: a Najeźdźca made stronger.)
  let foe = penalty !== 0 ? { ...whole, maxHp, hp: maxHp, damageScale: whole.damageScale * (1 - penalty) } : whole;
  if (change && penalty > 0) foe = change(1 - penalty)(foe);
  const fight = engine.simulateFight({ allies, enemies: [foe], rng: engine.createRng(`invasion:${seed}`), content, record: false, even: true });
  return fight.won === false ? 1 : 0;
}

// ---- A character as another form of its evolution ----

// As tools/arena-draft.mjs makes one: its gear remade for the form, the
// affixes of its line's statistics turned into the form's, its points spread
// by the class, its skills those of the form.
const orderOf = (key) => {
  const auto = engine.autoPointsOf(key, content);
  const taken = Object.keys(auto).filter((stat) => stat !== 'vitality').sort((a, b) => auto[b] - auto[a] || content.statIds.indexOf(a) - content.statIds.indexOf(b));
  return [...taken, ...content.statIds.filter((stat) => stat !== 'vitality' && !taken.includes(stat))];
};
function asForm({ character: own, equipped, name }, form) {
  const key = engine.gearKey(form.classId, form.id, content);
  const [from, to] = [orderOf(engine.gearKey(own.classId, own.evolution, content)), orderOf(key)];
  const stat = Object.fromEntries(from.map((id, index) => [id, to[index]]));
  const character = { ...own, classId: form.classId, evolution: form.id, position: content.classesById[form.classId].position, skills: evolvedSkills(form, own.classLevel, content), points: {} };
  character.points = engine.autoDistribute(character, content);
  return {
    character,
    name,
    equipped: equipped.map((item) => {
      const fit = engine.regearItem(item, key, content) ?? item;
      return { ...fit, affixes: (fit.affixes ?? []).map((affix) => (stat[affix.stat] ? { ...affix, stat: stat[affix.stat] } : affix)) };
    }),
  };
}

// ---- A worker: some of the fights ----

const ratioOf = (foe, one) => invasions.invasionRatio({ power: foe.power, level: foe.character.level }, { power: one.power, level: one.fighter.character.level }, content);
const sideOf = (one) => invasions.invasionSide(one.hunt, one);
// An explorer's exploration with only the first `size` of those who went along.
function cutTo(one, size) {
  const cut = { ...one, companions: one.companions.slice(0, size), echoes: one.echoes.slice(0, size) };
  return { ...cut, power: invasions.explorerPower(cut.hunt, cut, content) };
}

function answer({ kind, me, rivals, form }, { people, explorers }) {
  if (kind === 'fights') {
    const foe = people[me];
    const mana = OF_MANA.has(foe.character.evolution);
    return rivals.map((j) => {
      const one = explorers[j];
      const side = sideOf(one);
      const ratio = ratioOf(foe, one);
      const penalty = invasions.invaderPenalty(ratio, content);
      const wins = (change) => mean(Array.from({ length: SEEDS }, (_, seed) => lastFight({ ...side, invader: foe, penalty, seed: `${me}:${j}:${seed}` }, change)));
      const now = wins(CHANGES.now);
      const shields = foe.character.classId === 'mage';
      return [j, ratio, penalty, now, mana && penalty > 0 ? wins(CHANGES.summons) : now, shields && penalty > 0 ? wins(CHANGES.mana) : now];
    });
  }
  if (kind === 'attack') {
    // The character in the form, against the same explorations as in the others.
    const foe = asForm(people[me], content.evolutionsById[form]);
    foe.power = invasions.invasionPower(foe, content);
    return rivals.map((j) => {
      const one = explorers[j];
      const ratio = ratioOf(foe, one);
      const penalty = invasions.invaderPenalty(ratio, content);
      if (invasions.invasionReach(ratio, content)) return [j, ratio, penalty, null, null];
      const side = sideOf(one);
      const fight = (change) => lastFight({ ...side, invader: foe, penalty, seed: `attack:${me}:${j}` }, change);
      const now = fight(CHANGES.now);
      return [j, ratio, penalty, now, OF_MANA.has(form) && penalty > 0 ? fight(CHANGES.summons) : now];
    });
  }
  if (kind === 'defend') {
    // The explorer in the form, with the company and the wounds it has, its
    // mana worn as much.
    const one = explorers[me];
    const fighter = asForm(one.fighter, content.evolutionsById[form]);
    const manaEnd = one.manaShare === null ? null : Math.round(one.manaShare * engine.playerCombatant(fighter, content).maxMana);
    const own = { ...one, fighter, hunt: { ...one.hunt, manaEnd } };
    own.power = invasions.explorerPower(own.hunt, own, content);
    const side = sideOf(own);
    return rivals.map((i) => {
      const foe = people[i];
      const ratio = ratioOf(foe, own);
      const penalty = invasions.invaderPenalty(ratio, content);
      if (invasions.invasionReach(ratio, content)) return [i, ratio, penalty, null];
      return [i, ratio, penalty, lastFight({ ...side, invader: foe, penalty, seed: `defend:${me}:${i}` }, null)];
    });
  }
  if (kind === 'sizes') {
    // The same exploration with none, one and two of those who went along.
    return rivals.map(([i, size]) => {
      const one = cutTo(explorers[me], size);
      const ratio = ratioOf(people[i], one);
      const penalty = invasions.invaderPenalty(ratio, content);
      return [i, size, ratio, penalty, lastFight({ ...sideOf(one), invader: people[i], penalty, seed: `sizes:${me}:${i}:${size}` }, null)];
    });
  }
  if (kind === 'trials') {
    // Any penalty about the one that makes the fight even (as `fit` in
    // tools/invasions-sim.mjs), for the formula of the strength.
    return rivals.map(([j, penalty]) => [j, penalty, lastFight({ ...sideOf(explorers[j]), invader: people[me], penalty, seed: `trials:${me}:${j}` }, null)]);
  }
  if (kind === 'lure') {
    // The explorer as a Druid of its evolution, with and without the trait
    // that draws the blows meant for its company onto its summons, and with
    // no summons at all.
    const fighter = asForm(explorers[me].fighter, content.evolutionsById[form]);
    return rivals.map(([i, size]) => {
      const one = { ...cutTo(explorers[me], size), fighter };
      one.hunt = { ...one.hunt, manaEnd: one.manaShare === null ? null : Math.round(one.manaShare * engine.playerCombatant(fighter, content).maxMana) };
      one.power = invasions.explorerPower(one.hunt, one, content);
      const ratio = ratioOf(people[i], one);
      const penalty = invasions.invaderPenalty(ratio, content);
      if (invasions.invasionReach(ratio, content)) return [i, size, ratio, null];
      const fight = (changed) => lastFight({ ...sideOf(one), invader: people[i], penalty, seed: `lure:${me}:${i}:${size}` }, null, changed);
      return [i, size, ratio, fight(), fight((unit) => ({ ...unit, feat: { ...unit.feat, lure: false } })), fight((unit) => ({ ...unit, skills: unit.skills.filter((skill) => skill.kind !== 'summon') }))];
    });
  }
  if (kind === 'whatif') {
    // The same pairs by each reckoning of the strengths (`sets`): the ratio,
    // the penalty it gives and the fights; `dry` the explorer without its
    // potions, `mana` with the penalty on what comes out of mana too.
    return rivals.map((j) => {
      const foe = people[me];
      const one = explorers[j];
      const side = sideOf(one);
      const known = new Map();
      const wins = (penalty, how) => {
        const key = `${how}:${penalty}`;
        if (!known.has(key)) {
          const against = how === 'dry' ? { ...side, explorer: { ...side.explorer, potions: {} } } : side;
          known.set(key, mean(Array.from({ length: SEEDS }, (_, seed) => lastFight({ ...against, invader: foe, penalty, seed: `whatif:${me}:${j}:${seed}` }, how === 'mana' ? CHANGES.mana : null))));
        }
        return known.get(key);
      };
      return [
        j,
        workerData.sets.map(({ name, how }) => {
          const ratio = invasions.invasionRatio({ power: foe.powers[name], level: foe.character.level }, { power: one.powers[name], level: one.fighter.character.level }, content);
          return [ratio, invasions.invasionReach(ratio, content) ? null : wins(invasions.invaderPenalty(ratio, content), how)];
        }),
      ];
    });
  }
  if (kind === 'evens') {
    // Any pair of the band of levels, the Najeźdźca made as strong as the
    // side by the formula, give or take, up or down; with the explorer's
    // potions and without them.
    return rivals.map(([i, size, off]) => {
      const one = cutTo(explorers[me], size);
      const side = sideOf(one);
      const keep = Math.min(5, Math.exp(off) / ratioOf(people[i], one));
      const fight = (explorer) => lastFight({ ...side, explorer, invader: people[i], penalty: 1 - keep, seed: `evens:${me}:${i}:${size}` }, null);
      return [i, size, keep, one.power, fight(side.explorer), fight({ ...side.explorer, potions: {} })];
    });
  }
  if (kind === 'cures') {
    // The penalty by each reckoning (`sets`: a formula's numbers, or `tries`:
    // the one trial fights of the very pair find) and how the fights end.
    return rivals.map((j) => {
      const foe = people[me];
      const one = explorers[j];
      const side = sideOf(one);
      const wins = (penalty, count, name) => mean(Array.from({ length: count }, (_, seed) => lastFight({ ...side, invader: foe, penalty, seed: `${name}:${me}:${j}:${seed}` }, null)));
      return [
        j,
        workerData.sets.map((set) => {
          let penalty = 0;
          if (set.tries) {
            if (wins(0, set.tries, 'try') > 0.5) {
              let [low, high] = [0, 0.96];
              for (let step = 0; step < 6; step += 1) {
                const middle = (low + high) / 2;
                if (wins(middle, set.tries, 'try') > 0.5) low = middle;
                else high = middle;
              }
              penalty = Math.round(50 * (low + high)) / 100;
            }
            if (penalty > content.invasions.penalty.most) return null;
          } else {
            const game = { ...content, invasions: { ...content.invasions, strength: { ...content.invasions.strength, ...set.strength }, penalty: { ...content.invasions.penalty, ...set.penalty } } };
            const ratio = invasions.invasionRatio({ power: foe.power, level: foe.character.level }, { power: set.potions ? one.brewed : one.power, level: one.fighter.character.level }, game);
            if (invasions.invasionReach(ratio, game)) return null;
            penalty = invasions.invaderPenalty(ratio, game);
          }
          return [penalty, wins(penalty, SEEDS * 2, 'cure')];
        }),
      ];
    });
  }
  if (kind === 'need' || kind === 'release') {
    // The draft's trial fights (tools/drafts): `need` with limits far apart,
    // to see how much each pair would take; `release` with its own, and how
    // the last fight then ends, beside today's rule on the same pair.
    const { game, wide } = workerData.drafts;
    return rivals.map((j) => {
      const foe = people[me];
      const one = explorers[j];
      const side = sideOf(one);
      const last = { ...side, invader: foe, seed: `${me}:${j}` };
      const reckoned = draft.invasionRatio({ power: foe.power, level: foe.character.level }, { power: one.drafted, level: one.fighter.character.level }, game);
      const wins = (penalty) => mean(Array.from({ length: 12 }, (_, seed) => Number(draft.invasionFight({ ...last, penalty, seed: `release:${me}:${j}:${seed}` }, game, { record: false }).winner === 'invader')));
      if (kind === 'need') return [j, reckoned, draft.invasionTrials({ ...last, reckoned }, wide)];
      const old = ratioOf(foe, one);
      const before = invasions.invasionReach(old, content) ? null : [invasions.invaderPenalty(old, content), wins(invasions.invaderPenalty(old, content))];
      if (draft.invasionReach(reckoned, game)) return [j, reckoned, before, null];
      const tried = [game, ...workerData.drafts.others].map((rules) => {
        const start = performance.now();
        const ratio = draft.invasionTrials({ ...last, reckoned }, rules);
        const time = performance.now() - start;
        const penalty = draft.invaderPenalty(ratio, rules);
        return [ratio, penalty, wins(penalty), time];
      });
      return [j, reckoned, before, tried];
    });
  }
  if (kind === 'duels') {
    // The character, as it is or as another form of its evolution, against
    // others of nearly its level, both ways, and how their Moc stand.
    const own = form ? asForm(people[me], content.evolutionsById[form]) : people[me];
    const power = invasions.invasionPower(own, content);
    const score = (attacker, defender, seed) => ({ win: 1, draw: 0.5, loss: 0 })[engine.arenaDuel({ attacker, defender, seed }, content, { record: false }).result];
    return rivals.map((j) => [j, (score(own, people[j], `duels:${me}:${j}:a`) + 1 - score(people[j], own, `duels:${me}:${j}:b`)) / 2, Math.log(power / people[j].power)]);
  }
  // The Arena drużynowa: both ways.
  return rivals.map((j) => {
    const [one, two] = [people[me], people[j]];
    const score = (attacker, defender, seed) => ({ win: 1, draw: 0.5, loss: 0 })[engine.teamBattle({ attacker: { ...attacker, companions: attacker.team }, defender: { ...defender, companions: defender.team }, seed }, content, { record: false }).result];
    return [j, (score(one, two, `${me}:${j}:a`) + 1 - score(two, one, `${me}:${j}:b`)) / 2];
  });
}

// ---- The live game's characters ----

const parse = (text, fallback) => {
  try {
    return JSON.parse(text ?? '') ?? fallback;
  } catch {
    return fallback;
  }
};

async function read(now) {
  const select = await openDatabase();
  const rows = await select(
    `SELECT id, user_id, class_id, level, xp, class_level, class_xp, points, bonus_points, position, appearance, skin, skills, evolution, professions, core, prefs, json_extract(settlement, '$.companions') AS companions
     FROM characters WHERE role IN ('player', 'aside') AND level >= ? AND seen_at > ?`,
    [FROM_LEVEL, now - 7 * DAY],
  );
  const people = [];
  const at = new Map();
  for (let start = 0; start < rows.length; start += 50) {
    const batch = rows.slice(start, start + 50);
    const worn = await select(`SELECT character_id AS c, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${batch.map(() => '?').join(', ')})`, batch.map((row) => row.id));
    for (const { id, user_id: user, companions, ...row } of batch) {
      const character = engineCharacter({ ...row, id: 0 });
      const key = engine.gearKey(character.classId, character.evolution, content);
      const equipped = worn
        .filter((item) => item.c === id)
        .map((item, index) => {
          const data = JSON.parse(item.data);
          return { id: index, equippedSlot: item.slot, ...(engine.regearItem(data, key, content) ?? data) };
        });
      const fighter = { user, character, equipped, name: 'x', team: engine.teamCompanions(parse(companions, []), content) };
      fighter.power = invasions.invasionPower(fighter, content);
      at.set(id, people.length);
      people.push(fighter);
    }
  }
  const trips = [];
  for (let last = 0; ; ) {
    const some = await select(
      `SELECT a.character_id AS id, a.minutes, a.options, json_extract(r.hunt, '$.result') AS result, json_extract(r.hunt, '$.hpEnd') AS hpEnd, json_extract(r.hunt, '$.maxHp') AS maxHp, json_extract(r.hunt, '$.manaEnd') AS manaEnd,
         json_extract(r.hunt, '$.gold') AS gold, json_extract(r.hunt, '$.companions') AS companions, json_extract(r.hunt, '$.partners') AS partners, json_extract(r.hunt, '$.potionsUsed') AS potionsUsed
       FROM activities a JOIN hunt_runs r ON r.character_id = a.character_id AND r.seed = a.seed WHERE a.kind = 'hunt' AND a.character_id > ? ORDER BY a.character_id LIMIT 40`,
      [last],
    );
    trips.push(...some);
    if (some.length < 40) break;
    last = some.at(-1).id;
  }
  return { people, at, trips };
}

// The explorations that may be invaded: those under way or waiting for
// their report, an hour long or more, as the server has them (partyOf in
// src/server/invasions.js); and of everybody else one with the companions
// that go with it, worn as another's of as many.
function explorersOf({ people, at, trips }, rng) {
  const real = new Map();
  const wear = [];
  for (const trip of trips) {
    const index = at.get(trip.id);
    if (index === undefined || trip.result !== 'success' || trip.minutes < content.invasions.target.minutes) continue;
    const options = JSON.parse(trip.options ?? '{}');
    const party = options.party?.copies === true && options.party.roster?.length > 0 ? options.party : null;
    const own = people[index];
    const { level, classLevel } = options.levels ?? own.character;
    const fighter = { character: { ...own.character, level, classLevel }, equipped: own.equipped, name: 'x' };
    const hunt = { result: 'success', hpEnd: trip.hpEnd, maxHp: trip.maxHp, manaEnd: trip.manaEnd, companions: parse(trip.companions, []), partners: parse(trip.partners, []), potionsUsed: parse(trip.potionsUsed, {}) };
    const one = {
      own: index,
      real: true,
      fighter,
      companions: party ? [] : (options.companions ?? []),
      echoes: party ? party.roster.slice(1) : [],
      potions: party ? (party.roster[0].potions ?? {}) : (options.potions ?? {}),
      healBelow: party ? party.roster[0].healBelow : options.healBelow,
      hunt,
      gold: Math.max(0, trip.gold ?? 0),
    };
    const mana = engine.playerCombatant(fighter, content).maxMana;
    one.manaShare = trip.manaEnd === null || !(mana > 0) ? null : Math.min(1, trip.manaEnd / mana);
    const side = invasions.invasionSide(hunt, one);
    if (!side) continue;
    real.set(index, one);
    const mates = [...one.companions.map((mate) => hunt.companions.find((left) => left.id === mate.id)), ...one.echoes.map((mate) => hunt.partners.find((left) => left.id === mate.id))];
    wear.push({ share: side.explorer.share, mana: one.manaShare, mates: mates.map((left) => (left && !left.fainted && left.maxHp > 0 ? Math.min(1, Math.max(0, left.hpEnd / left.maxHp)) : 0)) });
  }
  const explorers = people.map((own, index) => {
    if (real.has(index)) return real.get(index);
    const alike = wear.filter((one) => one.mates.length === own.team.length);
    const worn = alike.length > 0 ? rng.pick(alike) : { share: 1, mana: null, mates: own.team.map(() => 1) };
    const fighter = { character: own.character, equipped: own.equipped, name: 'x' };
    const companions = own.team.map((mate, place) => ({ ...mate, id: `m${place}` }));
    const manaEnd = worn.mana === null ? null : Math.round(worn.mana * engine.playerCombatant(fighter, content).maxMana);
    return { own: index, real: false, fighter, companions, echoes: [], potions: {}, healBelow: undefined, manaShare: worn.mana, hunt: { result: 'success', hpEnd: worn.share, maxHp: 1, manaEnd, companions: companions.map(({ id }, place) => ({ id, hpEnd: worn.mates[place], maxHp: 1, fainted: worn.mates[place] === 0 })), partners: [], potionsUsed: {} } };
  });
  for (const one of explorers) {
    one.power = invasions.explorerPower(one.hunt, one, content);
    const mates = sideOf(one)?.mates ?? null;
    one.stands = mates !== null;
    one.size = 1 + (mates?.length ?? 0);
    one.calling = (mates ?? []).filter((mate) => SUMMONERS.has('companion' in mate ? engine.companionFormId(mate.companion, one.fighter.character, content) : mate.character.evolution)).length;
  }
  return { explorers, wear };
}

// The jobs shared among the workers; gives { kind: [{ ...job, rows }] }.
async function shared(jobs, data) {
  const results = {};
  const wrong = new Map();
  // The longest first, a few at a time to each worker.
  const wait = jobs.sort((a, b) => a.rivals.length - b.rivals.length);
  const crew = Array.from({ length: Math.max(1, Math.min(8, Number(option('threads', availableParallelism())))) }, () => new Worker(new URL(import.meta.url), { argv: process.argv.slice(2), workerData: data }));
  await Promise.all(
    crew.map(
      (worker) =>
        new Promise((done, fail) => {
          const next = () => (wait.length > 0 ? worker.postMessage(wait.splice(-20)) : worker.terminate().then(done));
          worker.on('message', (answers) => {
            for (const { job, found: rows, wrong: place } of answers) {
              if (place) wrong.set(place, (wrong.get(place) ?? 0) + 1);
              else (results[job.kind] ??= []).push({ ...job, rows });
            }
            next();
          });
          worker.on('error', fail);
          next();
        }),
    ),
  );
  for (const [place, count] of wrong) console.log(`  nie policzone: ${count} (${place})`);
  return results;
}

async function main() {
  const started = performance.now();
  const seconds = () => `${((performance.now() - started) / 1000).toFixed(0)} s`;
  const now = Date.now();
  const rng = engine.createRng(`summoners-fights${SALT}`);
  const found = await read(now);
  const { people } = found;
  const { explorers, wear } = explorersOf(found, rng);
  const middle = (list, at = 0.5) => [...list].sort((a, b) => a - b)[Math.floor(at * (list.length - 1))];
  console.log(`== Postacie od ${FROM_LEVEL}. poziomu, które grały w ostatnim tygodniu: ${people.length} (stan na ${new Date(now + 3600000).toISOString().slice(0, 16).replace('T', ' ')})`);
  if (wear.length >= 5) console.log(`  z prawdziwą wyprawą, która dojdzie do końca: ${wear.length}; HP obrońcy po niej: ćwierć ${pct(middle(wear.map((one) => one.share), 0.25))}, połowa ${pct(middle(wear.map((one) => one.share)))}, trzy czwarte ${pct(middle(wear.map((one) => one.share), 0.75))}; reszta idzie z własnymi towarzyszami, zużyta jak one`);

  const pick = (list, count) => {
    const left = [...list];
    const taken = [];
    while (left.length > 0 && taken.length < count) taken.push(left.splice(rng.int(0, left.length - 1), 1)[0]);
    return taken;
  };
  if (option('part', null) === 'why') return why({ people, explorers, rng, pick, seconds });
  if (option('part', null) === 'fixes') return fixes({ people, explorers, rng, pick, seconds });
  if (option('part', null) === 'evens') return evens({ people, explorers, rng, pick, seconds });
  if (option('part', null) === 'chances') return chances({ people, explorers, rng, pick, seconds });
  if (option('part', null) === 'release') return release({ people, explorers, rng, pick, seconds });

  // ---- The fights ----
  const may = (i, j) => people[i].user !== people[explorers[j].own].user && explorers[j].stands && invasions.invasionLevels(people[i].character.level, explorers[j].fighter.character.level, content);
  const jobs = [];
  for (const me of people.keys()) {
    const near = [...explorers.keys()].filter((j) => may(me, j));
    const within = near.filter((j) => !invasions.invasionReach(ratioOf(people[me], explorers[j]), content));
    if (within.length > 0) jobs.push({ kind: 'fights', me, rivals: pick(within, EACH) });
    const stage = stageOf(people[me].character.evolution);
    const forms = stage > 0 ? content.evolutions.filter((one) => one.stage === stage) : [];
    if (forms.length > 0 && near.length > 0) {
      // Those it reaches in the form it has, so that few are lost.
      const rivals = pick(within.length >= SWAP_RIVALS ? within : near, SWAP_RIVALS);
      for (const form of forms) jobs.push({ kind: 'attack', me, form: form.id, rivals });
    }
    const foes = forms.length > 0 && explorers[me].stands ? [...people.keys()].filter((i) => may(i, me) && !invasions.invasionReach(ratioOf(people[i], explorers[me]), content)) : [];
    if (foes.length > 0) {
      const rivals = pick(foes, SWAP_RIVALS);
      for (const form of forms) jobs.push({ kind: 'defend', me, form: form.id, rivals });
    }
    const level = people[me].character.level;
    const teams = [...people.keys()].filter((j) => j !== me && people[j].user !== people[me].user && Math.abs(people[j].character.level - level) <= Math.max(5, 0.08 * Math.max(level, people[j].character.level)));
    if (teams.length > 0) jobs.push({ kind: 'team', me, rivals: pick(teams, TEAM_RIVALS) });
  }
  // The copy of the last fight is the game's: the same ends without a change.
  let [alike, checked] = [0, 0];
  for (const job of jobs.filter((one) => one.kind === 'fights').slice(0, 60)) {
    const [j] = job.rivals;
    const foe = people[job.me];
    const penalty = invasions.invaderPenalty(ratioOf(foe, explorers[j]), content);
    const last = { ...sideOf(explorers[j]), invader: foe, penalty, seed: `check:${job.me}` };
    checked += 1;
    alike += Number((invasions.invasionFight(last, content, { record: false }).winner === 'invader') === (lastFight(last, null) === 1));
  }
  console.log(`  walka liczona tak jak w grze: ${alike} z ${checked} prób kończy się tak samo`);

  const results = await shared(jobs, { people, explorers });

  // ---- 1. As they are ----
  const about = (index) => ({ id: index, cls: people[index].character.classId, form: people[index].character.evolution ?? null, level: people[index].character.level });
  const fights = results.fights.flatMap(({ me, rows }) =>
    rows.map(([j, ratio, penalty, won, summons, mana]) => {
      const one = explorers[j];
      return { me, j, ratio, penalty, invader: about(me), target: about(one.own), size: one.size, calling: one.calling, echoes: one.echoes.length, worn: one.hunt.hpEnd / one.hunt.maxHp, real: one.real, chance: invasions.invasionChance(ratio, content), won: { invader: won, target: 1 - won }, summons, mana };
    }),
  );
  const evened = fights.filter((row) => row.ratio > edge);
  const short = (rows, side) => {
    const one = share(rows, side);
    return one ? `${pct(one.p)} ± ${(100 * one.error).toFixed(0)}` : 'za mało';
  };
  console.log(`== 1. Dzisiejsze zasady, postacie takie, jakie są: ${fights.length} par po ${SEEDS} walki (${seconds()} od startu)`);
  console.log(`  Najeźdźca wygrywa ${told(fights, 'invader')}; z karą: ${told(evened, 'invader')}; z prawdziwą wyprawą: ${told(fights.filter((row) => row.real), 'invader')}`);
  for (const [name, from, to] of [['0,58–0,7', 0, 0.7], ['0,7–0,8', 0.7, 0.8], ['0,8–0,94', 0.8, edge], ['0,94–1,25', edge, 1.25], ['1,25–2', 1.25, 2], ['2–4', 2, 4], ['od 4', 4, 99]]) {
    const some = fights.filter((row) => row.ratio > from && row.ratio <= to);
    console.log(`  siła Najeźdźcy ${name}: wygrywa ${told(some, 'invader')}; ${KINDS.map((kind) => `${kind} ${short(some.filter((row) => kindOf(row.invader) === kind), 'invader')}`).join(', ')}`);
  }
  for (const [name, from, to] of [['25–59', 0, 59], ['60–99', 60, 99], ['100–199', 100, 199], ['200–249', 200, 249], ['od 250', 250, 9999]]) {
    const some = evened.filter((row) => row.target.level >= from && row.target.level <= to);
    console.log(`  obrońca na poziomie ${name}, z karą: Najeźdźca wygrywa ${told(some, 'invader')}; sam ${short(some.filter((row) => row.size === 1), 'invader')}, dwoje ${short(some.filter((row) => row.size === 2), 'invader')}, troje i więcej ${short(some.filter((row) => row.size > 2), 'invader')}`);
  }
  const groups = (title, rows) => {
    console.log(`  ${title}:`);
    for (const kind of KINDS) console.log(`    ${kind}: jako Najeźdźca ${told(rows.filter((row) => kindOf(row.invader) === kind), 'invader')} | jako obrońca ${told(rows.filter((row) => kindOf(row.target) === kind), 'target')}`);
    for (const stage of [1, 2, 3, 4, 5]) {
      const line = (side) => KINDS.slice(0, 2).map((kind) => `${kind} ${short(rows.filter((row) => stageOf(row[side].form) === stage && kindOf(row[side]) === kind), side)}`).join(', ');
      console.log(`    ${stage}. ewolucja: Najeźdźca: ${line('invader')} | obrońca: ${line('target')}`);
    }
  };
  groups('Walki z karą (siła wyrównana do 0,94)', evened);
  const forms = (side) => {
    const lines = [...new Set(evened.map((row) => `${row[side].cls}|${row[side].form ?? ''}`))]
      .map((key) => evened.filter((row) => `${row[side].cls}|${row[side].form ?? ''}` === key))
      .filter((rows) => share(rows, side))
      .sort((a, b) => share(b, side).p - share(a, side).p);
    for (const rows of lines) {
      const sizes = side === 'target' ? `; sam ${short(rows.filter((row) => row.size === 1), side)}, z towarzyszami ${short(rows.filter((row) => row.size > 1), side)}` : `; kara do 50% ${short(rows.filter((row) => row.penalty <= 0.5), side)}, większa ${short(rows.filter((row) => row.penalty > 0.5), side)}`;
      console.log(`    ${SUMMONERS.has(rows[0][side].form) ? '●' : ' '} ${nameOf(rows[0][side])}: ${told(rows, side)}${sizes}`);
    }
  };
  console.log('  Forma po formie jako Najeźdźca, walki z karą:');
  forms('invader');
  console.log('  Forma po formie jako obrońca, walki z karą:');
  forms('target');
  console.log(`  Przywołańce wśród towarzyszy i ech, walki z karą, broni się troje i więcej (wygrane obrony): ${[0, 1, 2].map((count) => `${count} ${short(evened.filter((row) => row.size > 2 && Math.min(2, row.calling) === count), 'target')}`).join(', ')}; dwoje: ${[0, 1].map((count) => `${count} ${short(evened.filter((row) => row.size === 2 && Math.min(1, row.calling) === count), 'target')}`).join(', ')}`);
  console.log(`  Zużycie obrońcy (HP po wyprawie), wygrane obrony: ${KINDS.map((kind) => `${kind}: ${[['do 70%', 0, 0.7], ['70–90%', 0.7, 0.9], ['od 90%', 0.9, 2]].map(([name, from, to]) => `${name} ${short(evened.filter((row) => kindOf(row.target) === kind && row.worn >= from && row.worn < to), 'target')}`).join(', ')}`).join('; ')}`);

  // ---- 2. The penalty on what comes out of mana ----
  console.log('== 2. Kara Najeźdźcy zabiera też HP przywołańcom z many, i jeszcze osłonom z many (te same walki)');
  const under = (key) => (rows) => short(rows.map((row) => ({ ...row, won: { invader: row[key], target: 1 - row[key] } })), 'invader');
  const three = (rows) => `dziś ${short(rows, 'invader')}, przywołańce z karą ${under('summons')(rows)}, i osłony ${under('mana')(rows)}`;
  const of = (rows) => rows.filter((row) => OF_MANA.has(row.invader.form));
  for (const [name, from, to] of [['bez kary', -1, 0], ['do 25%', 0, 0.25], ['26–50%', 0.25, 0.5], ['51–75%', 0.5, 0.75], ['76–90%', 0.75, 1]]) {
    const some = fights.filter((row) => row.penalty > from && row.penalty <= to);
    console.log(`  kara ${name}: przywołańce z many: ${three(of(some))} | przywołańce z HP: ${short(some.filter((row) => SUMMONERS.has(row.invader.form) && !OF_MANA.has(row.invader.form)), 'invader')} | bez przywołańców: ${short(some.filter((row) => kindOf(row.invader) === KINDS[1]), 'invader')} | bez ewolucji: ${short(some.filter((row) => kindOf(row.invader) === KINDS[2]), 'invader')}`);
  }
  for (const form of OF_MANA) console.log(`  ${nameOf({ form })}, walki z karą: ${three(evened.filter((row) => row.invader.form === form))}`);
  console.log(`  Magowie bez przywołańców, walki z karą: ${three(evened.filter((row) => row.invader.cls === 'mage' && !OF_MANA.has(row.invader.form)))}`);
  console.log(`  wszyscy Najeźdźcy: ${three(fights)}`);

  // ---- 3. The same characters in every form ----
  const logit = (p) => Math.log(Math.min(0.98, Math.max(0.02, p)) / (1 - Math.min(0.98, Math.max(0.02, p))));
  for (const [kind, side, title] of [['attack', 'invader', 'jako Najeźdźca'], ['defend', 'target', 'jako obrońca']]) {
    console.log(`== 3. Te same postacie w każdej formie swojej ewolucji, ${title} (walki z karą; w nawiasie o ile silniejsza niż mówi jej Moc, gdy środek ewolucji to 0)`);
    for (const stage of [1, 2, 3, 4, 5]) {
      const rows = results[kind]
        .filter((one) => content.evolutionsById[one.form].stage === stage)
        .flatMap(({ me, form, rows: list }) =>
          list.map(([rival, ratio, penalty, won, summons]) => ({ form, own: about(kind === 'attack' ? me : explorers[me].own).form, ratio, penalty, won: won === null ? null : { [side]: kind === 'attack' ? won : 1 - won }, summons, chance: null, size: explorers[kind === 'attack' ? rival : me].size, [side]: { id: me } })),
        )
        .filter((row) => row.won && row.ratio > edge);
      const known = [...new Set(rows.map((row) => row.form))].map((form) => ({ form, rows: rows.filter((row) => row.form === form) })).filter((one) => share(one.rows, side));
      if (known.length < 5) {
        if (rows.length > 0) console.log(`  ${stage}. ewolucja: za mało postaci`);
        continue;
      }
      const base = mean(known.map((one) => logit(share(one.rows, side).p)));
      const line = ({ form, rows: list }) => {
        const one = share(list, side);
        const more = Math.exp((logit(one.p) - base) / steep) - 1;
        const parts = kind === 'defend' ? `; sam ${short(list.filter((row) => row.size === 1), side)}, z towarzyszami ${short(list.filter((row) => row.size > 1), side)}` : `; kara do 50% ${short(list.filter((row) => row.penalty <= 0.5), side)}, większa ${short(list.filter((row) => row.penalty > 0.5), side)}${OF_MANA.has(form) ? `; z karą na przywołańce ${short(list.map((row) => ({ ...row, won: { invader: row.summons } })), side)}` : ''}`;
        return `    ${SUMMONERS.has(form) ? '●' : ' '} ${nameOf({ form })}: ${pct(one.p)} ± ${(100 * one.error).toFixed(0)} (${more >= 0 ? '+' : ''}${(100 * more).toFixed(0)}%), ${one.n} walk${parts}`;
      };
      console.log(`  ${stage}. ewolucja, postaci ${new Set(rows.map((row) => row[side].id)).size}:`);
      for (const one of known.sort((a, b) => share(b.rows, side).p - share(a.rows, side).p)) console.log(line(one));
    }
  }

  // ---- 4. The Arena drużynowa ----
  console.log('== 4. Arena drużynowa: postacie z towarzyszami przeciw postaciom prawie ich poziomu');
  const teams = results.team.flatMap(({ me, rows }) => rows.flatMap(([j, score]) => [{ me: about(me), size: 1 + people[me].team.length, won: { me: score }, chance: null }, { me: about(j), size: 1 + people[j].team.length, won: { me: 1 - score }, chance: null }]));
  for (const kind of KINDS) console.log(`  ${kind}: ${told(teams.filter((row) => kindOf(row.me) === kind), 'me')}`);
  for (const stage of [1, 2, 3, 4, 5]) console.log(`  ${stage}. ewolucja: ${KINDS.slice(0, 2).map((kind) => `${kind} ${told(teams.filter((row) => stageOf(row.me.form) === stage && kindOf(row.me) === kind), 'me')}`).join('; ')}`);
  const byForm = [...new Set(teams.map((row) => `${row.me.cls}|${row.me.form ?? ''}`))].map((key) => teams.filter((row) => `${row.me.cls}|${row.me.form ?? ''}` === key)).filter((rows) => share(rows, 'me')).sort((a, b) => share(b, 'me').p - share(a, 'me').p);
  console.log(`  forma po formie: ${byForm.map((rows) => `${SUMMONERS.has(rows[0].me.form) ? '● ' : ''}${nameOf(rows[0].me)} ${short(rows, 'me')} (${share(rows, 'me').people})`).join('; ')}`);
  console.log(`(${seconds()} od startu)`);
}

// ---- Why (`--part why`) ----

// What the strengths' formula misses on these characters: the same
// explorations with none, one and two of those who went along; the formula
// anew from trial fights, by the explorer's level and company; and how much
// of a Druid's defence is its summons drawing the blows.
async function why({ people, explorers, rng, pick, seconds }) {
  const may = (i, j) => people[i].user !== people[explorers[j].own].user && explorers[j].stands && invasions.invasionLevels(people[i].character.level, explorers[j].fighter.character.level, content);
  const jobs = [];
  const { even } = content.invasions.strength;
  for (const me of explorers.keys()) {
    if (!explorers[me].stands) continue;
    const foes = [...people.keys()].filter((i) => may(i, me));
    const sizes = Array.from({ length: explorers[me].size }, (_, size) => size);
    const within = (size) => {
      const one = cutTo(explorers[me], size);
      return foes.filter((i) => {
        const ratio = ratioOf(people[i], one);
        return ratio > edge && !invasions.invasionReach(ratio, content);
      });
    };
    const chosen = sizes.flatMap((size) => pick(within(size), 12).map((i) => [i, size]));
    if (chosen.length > 0) jobs.push({ kind: 'sizes', me, rivals: chosen });
    const stage = stageOf(explorers[me].fighter.character.evolution);
    const druid = { 2: 'druid', 3: 'archdruid', 4: 'elder-druid', 5: 'wilds-father' }[stage];
    if (druid && chosen.length > 0) jobs.push({ kind: 'lure', me, form: druid, rivals: chosen });
  }
  for (const me of people.keys()) {
    const trials = pick([...explorers.keys()].filter((j) => may(me, j)), 60)
      .map((j) => [j, 1 - even / ratioOf(people[me], explorers[j])])
      .filter(([, near]) => near > -0.35)
      .slice(0, 40)
      .map(([j, near]) => [j, Math.round(1000 * Math.max(0, Math.min(0.9, near + (rng.next() - 0.5) * 0.5))) / 1000]);
    if (trials.length > 0) jobs.push({ kind: 'trials', me, rivals: trials });
  }
  const { sizes = [], trials = [], lure = [] } = await shared(jobs, { people, explorers });
  const levelOf = (j) => explorers[j].fighter.character.level;
  const short = (rows, side) => {
    const one = share(rows, side);
    return one ? `${pct(one.p)} ± ${(100 * one.error).toFixed(0)} (${one.n}, postaci ${one.people})` : 'za mało';
  };
  console.log(`== 5. Te same wyprawy z towarzyszami i bez (walki z karą, wygrane Najeźdźcy; ${seconds()} od startu)`);
  const cut = sizes.flatMap(({ me, rows }) => rows.map(([i, size, ratio, penalty, won]) => ({ me, i, size, ratio, penalty, levels: people[i].character.level / levelOf(me), target: { id: explorers[me].own }, invader: { id: i }, chance: null, won: { invader: won, target: 1 - won } })));
  for (const [name, from, to] of BANDS) {
    const some = cut.filter((row) => levelOf(row.me) >= from && levelOf(row.me) <= to);
    const full = some.filter((row) => explorers[row.me].size === 3);
    console.log(`  obrońca ${name}: te z dwojgiem: sam ${short(full.filter((row) => row.size === 0), 'target')}, z jednym ${short(full.filter((row) => row.size === 1), 'target')}, z dwojgiem ${short(full.filter((row) => row.size === 2), 'target')} (wygrane obrony)`);
    console.log(`    Najeźdźca o tym samym poziomie (do 10%): sam ${short(full.filter((row) => row.size === 0 && Math.abs(Math.log(row.levels)) < 0.1), 'target')}, z dwojgiem ${short(full.filter((row) => row.size === 2 && Math.abs(Math.log(row.levels)) < 0.1), 'target')}; wyższy o ponad 25%: sam ${short(full.filter((row) => row.size === 0 && row.levels > 1.25), 'target')}, z dwojgiem ${short(full.filter((row) => row.size === 2 && row.levels > 1.25), 'target')}`);
  }

  console.log('== 6. Wzór siły z walk próbnych z losową karą: przy jakim stosunku sił walka jest równa (gra: 0,93), jak stroma (6,3), w jakiej potędze liczy się poziom (0,6)');
  const rows = trials.flatMap(({ me, rows: list }) =>
    list.map(([j, penalty, won]) => {
      const level = levelOf(j);
      return { y: won, me, j, size: explorers[j].size, level, power: people[me].power * invasions.levelStrength(people[me].character.level, level, content) * (1 - penalty), side: explorers[j].power, levels: people[me].character.level / level, stage: stageOf(people[me].character.evolution), other: stageOf(explorers[j].fighter.character.evolution), penalty };
    }),
  );
  const line = (name, some) => {
    if (some.length < 200 || new Set(some.map((row) => row.j)).size < 5) return console.log(`  ${name}: za mało`);
    const [start, slope, levels] = fit(some, [() => 1, (row) => Math.log(row.power / row.side), (row) => Math.log(row.levels)], 0.01);
    return console.log(`  ${name}: ${some.length} walk, równa przy ${Math.exp(-start.value / slope.value).toFixed(2)}, stromość ${slope.value.toFixed(1)}, poziom w potędze ${(levels.value / slope.value).toFixed(2)} ± ${(levels.error / slope.value).toFixed(2)}`);
  };
  line('wszystkie', rows);
  for (const [name, from, to] of BANDS) {
    const some = rows.filter((row) => row.level >= from && row.level <= to);
    line(`obrońca ${name}`, some);
    for (const size of [1, 2, 3]) line(`  broni się ${size}`, some.filter((row) => row.size === size));
  }
  for (const stage of [0, 1, 2, 3]) line(`oboje po ${stage}. ewolucji`, rows.filter((row) => row.stage === stage && row.other === stage));

  console.log('== 7. Przywołańce Druida i Arcydruida w obronie: każda postać tej ewolucji jako on (wygrane obrony, walki z karą)');
  for (const form of ['druid', 'archdruid', 'elder-druid']) {
    const some = lure.filter((one) => one.form === form).flatMap(({ me, rows: list }) => list.filter(([, , ratio, won]) => won !== null && ratio > edge).map(([i, size, , now, plain, none]) => ({ target: { id: me }, size, chance: null, now, plain, none })));
    const of = (list, key) => short(list.map((row) => ({ ...row, won: { target: 1 - row[key] } })), 'target');
    for (const size of [0, 1, 2]) {
      const list = some.filter((row) => row.size === size);
      console.log(`  ${nameOf({ form })}, ${['sam', 'z jednym towarzyszem', 'z dwojgiem'][size]}: ${of(list, 'now')}; bez ściągania ciosów ${of(list, 'plain')}; bez przywołańców ${of(list, 'none')}`);
    }
  }
  console.log(`(${seconds()} od startu)`);
}

// ---- What would even it out (`--part fixes`) ----

const BANDS = [['25–59', 0, 59], ['60–99', 60, 99], ['100–149', 100, 149], ['150–199', 150, 199], ['200–249', 200, 249], ['od 250', 250, 9999]];

// The strengths reckoned other ways, on the same pairs: the explorer's own
// with the potions it still has, as HP (a healing one and one that raises
// are drunk once a fight, src/engine/potions.js), and the Moc's number of
// each form (data/form-power.json) as the duels of these very characters
// have it, not of the model ones.
async function fixes({ people, explorers, rng, pick, seconds }) {
  const levelOf = (j) => explorers[j].fighter.character.level;
  const inBand = (level, [, from, to]) => level >= from && level <= to;
  const may = (i, j) => people[i].user !== people[explorers[j].own].user && explorers[j].stands && invasions.invasionLevels(people[i].character.level, levelOf(j), content);
  const keyOf = (character) => character.evolution ?? `class:${character.classId}`;

  // --- The potions left for the last fight ---
  for (const one of explorers) {
    const kit = engine.fightPotions(invasions.potionsAfter(one.hunt, one.potions), one.healBelow ?? content.potionUse?.healBelow, content);
    const more = 1 + (engine.playerCombatant(one.fighter, content).potionBonus ?? 0);
    // A healing one is drunk below its mark, half of it left on average.
    one.heals = kit.heal ? Math.min(kit.heal.amount * more, 1 - kit.heal.below / 2) : 0;
    one.rises = kit.revive?.amount ?? 0;
    one.mana = kit.mana ? kit.mana.amount : 0;
  }
  console.log(`== 8. Mikstury, które zostały obrońcy na ostatnią walkę (prawdziwe wyprawy; ${seconds()} od startu)`);
  for (const band of BANDS) {
    const some = [...explorers.keys()].filter((j) => explorers[j].real && inBand(levelOf(j), band)).map((j) => explorers[j]);
    if (some.length < 5) console.log(`  obrońca ${band[0]}: za mało`);
    else {
      const having = (key) => `${pct(mean(some.map((one) => Number(one[key] > 0))))}${some.filter((one) => one[key] > 0).length >= 3 ? `, średnio ${pct(mean(some.filter((one) => one[key] > 0).map((one) => one[key])))}` : ''}`;
      console.log(`  obrońca ${band[0]} (${some.length}): leczenie ma ${having('heals')} maks. HP; podnosi ${having('rises')} maks. HP; mana ${having('mana')}; razem średnio ${pct(mean(some.map((one) => one.heals + one.rises)))} maks. HP więcej`);
    }
  }

  // --- The Moc of the forms in these characters' duels ---
  const duels = [];
  for (const me of people.keys()) {
    const { level, evolution } = people[me].character;
    const near = [...people.keys()].filter((j) => j !== me && people[j].user !== people[me].user && Math.abs(people[j].character.level - level) <= Math.max(5, 0.08 * Math.max(level, people[j].character.level)));
    if (near.length === 0) continue;
    const forms = evolution ? content.evolutions.filter((one) => one.stage === stageOf(evolution)).map((one) => one.id) : [null];
    for (const form of forms) duels.push({ kind: 'duels', me, form, rivals: pick(near, form ? 6 : 12) });
  }
  const fought = ((await shared(duels, { people, explorers })).duels ?? []).flatMap(({ me, form, rows }) => rows.map(([j, y, moc]) => ({ y, moc, a: form ?? keyOf(people[me].character), b: keyOf(people[j].character), me })));
  const names = [...new Set(fought.map((row) => row.a))].filter((name) => new Set(fought.filter((row) => row.a === name).map((row) => row.me)).size >= 3);
  const [slope, ...weights] = fit(fought, [(row) => row.moc, ...names.map((name) => (row) => Number(row.a === name) - Number(row.b === name))], 1);
  const off = Object.fromEntries(names.map((name, index) => [name, Math.exp(weights[index].value / slope.value)]));
  const told8 = names.map((name) => ({ name, stage: stageOf(name.startsWith('class:') ? null : name), text: nameOf(name.startsWith('class:') ? { cls: name.slice(6), form: null } : { form: name }) })).sort((a, b) => a.stage - b.stage || off[b.name] - off[a.name]);
  console.log(`== 9. O ile silniejsza w pojedynku jest forma, niż mówi jej Moc (${fought.length} par pojedynków; ta sama postać w każdej formie swojej ewolucji; stromość ${slope.value.toFixed(1)}; ${seconds()} od startu)`);
  for (const stage of [0, 1, 2, 3, 4, 5]) {
    const some = told8.filter((one) => one.stage === stage);
    if (some.length > 0) console.log(`  ${stage === 0 ? 'bez ewolucji' : `${stage}. ewolucja`}: ${some.map(({ name, text }) => `${SUMMONERS.has(name) ? '● ' : ''}${text} ${off[name] >= 1 ? '+' : ''}${(100 * (off[name] - 1)).toFixed(0)}%`).join(', ')}`);
  }
  const mended = {
    ...content,
    formPower: Object.fromEntries(Object.entries(content.formPower).map(([id, value]) => [id, value * (off[id] ?? 1)])),
    classPower: Object.fromEntries(Object.entries(content.classPower).map(([id, value]) => [id, value * (off[`class:${id}`] ?? 1)])),
  };

  // --- The strengths by each reckoning ---
  const SETS = [
    { name: 'now', how: 'now', title: 'dziś' },
    { name: 'dry', how: 'dry', title: 'dziś, obrońca bez mikstur' },
    { name: 'potions', how: 'now', title: 'siła liczy mikstury' },
    { name: 'forms', how: 'now', title: 'Moc form z prawdziwych pojedynków' },
    { name: 'both', how: 'mana', title: 'oba i kara na to, co z many' },
  ];
  for (const foe of people) {
    const other = invasions.invasionPower(foe, mended);
    foe.powers = { now: foe.power, dry: foe.power, potions: foe.power, forms: other, both: other };
  }
  for (const one of explorers) {
    const share = Math.min(1, Math.max(0, one.hunt.hpEnd / one.hunt.maxHp));
    const drunk = (game) => invasions.invasionPower(one.fighter, game) * (Math.sqrt(share + one.heals + one.rises) - Math.sqrt(share));
    const other = invasions.explorerPower(one.hunt, one, mended);
    one.powers = { now: one.power, dry: one.power, potions: one.power + drunk(content), forms: other, both: other + drunk(mended) };
  }
  const jobs = [];
  const { even } = content.invasions.strength;
  for (const me of people.keys()) {
    const near = [...explorers.keys()].filter((j) => explorers[j].real && may(me, j));
    const within = near.filter((j) => !invasions.invasionReach(ratioOf(people[me], explorers[j]), content));
    if (within.length > 0) jobs.push({ kind: 'whatif', me, rivals: pick(within, people[me].character.level >= 100 ? 40 : 16) });
    const trials = pick(near, 80)
      .map((j) => [j, 1 - even / ratioOf(people[me], explorers[j])])
      .filter(([, lack]) => lack > -0.35)
      .slice(0, people[me].character.level >= 100 ? 60 : 24)
      .map(([j, lack]) => [j, Math.round(1000 * Math.max(0, Math.min(0.9, lack + (rng.next() - 0.5) * 0.5))) / 1000]);
    if (trials.length > 0) jobs.push({ kind: 'trials', me, rivals: trials });
  }
  const { whatif = [], trials = [] } = await shared(jobs, { people, explorers, sets: SETS });
  const about = (index) => ({ id: index, cls: people[index].character.classId, form: people[index].character.evolution ?? null });
  const rows = whatif.flatMap(({ me, rows: list }) => list.flatMap(([j, found]) => found.map(([ratio, won], index) => ({ set: SETS[index].name, me, j, ratio, invader: about(me), target: about(explorers[j].own), size: explorers[j].size, level: levelOf(j), chance: null, won: won === null ? null : { invader: won, target: 1 - won } })))).filter((row) => row.won && row.ratio > edge);
  const short = (list, side) => {
    const one = share(list, side);
    return one ? `${pct(one.p)} ± ${(100 * one.error).toFixed(0)}` : 'za mało';
  };
  const line = (name, test, side) => console.log(`  ${name}: ${SETS.map(({ name: set, title }) => `${title} ${short(rows.filter((row) => row.set === set && test(row)), side)}`).join('; ')}`);
  console.log(`== 10. Walki z karą na tych samych parach (prawdziwe wyprawy), wygrane Najeźdźcy (${rows.filter((row) => row.set === 'now').length} par; ${seconds()} od startu)`);
  line('wszystkie', () => true, 'invader');
  for (const band of BANDS) line(`obrońca ${band[0]}`, (row) => inBand(row.level, band), 'invader');
  for (const kind of KINDS) {
    line(`Najeźdźca ${kind}`, (row) => kindOf(row.invader) === kind, 'invader');
    line(`obrońca ${kind} (wygrane obrony)`, (row) => kindOf(row.target) === kind, 'target');
  }
  for (const [side, title] of [['invader', 'Najeźdźca'], ['target', 'obrońca, wygrane obrony']]) {
    const keys = [...new Set(rows.map((row) => row[side].form).filter(Boolean))].filter((form) => share(rows.filter((row) => row.set === 'now' && row[side].form === form), side));
    for (const form of keys.sort((a, b) => stageOf(a) - stageOf(b))) line(`${SUMMONERS.has(form) ? '● ' : ''}${nameOf({ form })} (${title})`, (row) => row[side].form === form, side);
  }
  // How far the forms lie from each other, each way.
  for (const [side, title] of [['invader', 'jako Najeźdźca'], ['target', 'jako obrońca']]) {
    const spread = SETS.map(({ name, title: set }) => {
      const shares = [...new Set(rows.map((row) => row[side].form ?? `class:${row[side].cls}`))].map((form) => share(rows.filter((row) => row.set === name && (row[side].form ?? `class:${row[side].cls}`) === form), side)).filter((one) => one && one.n >= 20);
      const middle = mean(shares.map((one) => one.p));
      return `${set} ${(100 * Math.sqrt(mean(shares.map((one) => (one.p - middle) ** 2)))).toFixed(1)}`;
    });
    console.log(`  rozrzut form ${title} (punkty procentowe): ${spread.join('; ')}`);
  }

  console.log('== 11. Przy jakim stosunku sił walka jest równa, z walk próbnych z losową karą (gra: 0,93)');
  const tried = trials.flatMap(({ me, rows: list }) => list.map(([j, penalty, won]) => ({ y: won, me, j, level: levelOf(j), size: explorers[j].size, own: people[me].character.level / levelOf(j), keep: 1 - penalty, grown: invasions.levelStrength(people[me].character.level, levelOf(j), content) })));
  for (const [name, some] of [['wszystkie', tried], ...BANDS.map((band) => [`obrońca ${band[0]}`, tried.filter((row) => inBand(row.level, band))])]) {
    if (some.length < 200 || new Set(some.map((row) => row.j)).size < 5) {
      console.log(`  ${name}: za mało`);
      continue;
    }
    const parts = SETS.filter(({ name: set }) => set !== 'dry' && set !== 'both').map(({ name: set, title }) => {
      const [start, steepness, levels] = fit(some, [() => 1, (row) => Math.log((people[row.me].powers[set] * row.grown * row.keep) / explorers[row.j].powers[set]), (row) => Math.log(row.own)], 0.01);
      return `${title}: równa przy ${Math.exp(-start.value / steepness.value).toFixed(2)}, stromość ${steepness.value.toFixed(1)}, poziom ${(levels.value / steepness.value).toFixed(2)}`;
    });
    console.log(`  ${name} (${some.length}): ${parts.join(' | ')}`);
  }
  console.log(`(${seconds()} od startu)`);
}

// ---- The formula against the fights themselves (`--part evens`) ----

// The share of its maximum HP more that the explorer's potions give it in
// the last fight: a healing one, drunk once below its mark (half of the
// mark left on average), and one that raises it, once.
function brewsOf(one) {
  const kit = engine.fightPotions(invasions.potionsAfter(one.hunt, one.potions), one.healBelow ?? content.potionUse?.healBelow, content);
  const more = 1 + (engine.playerCombatant(one.fighter, content).potionBonus ?? 0);
  return { heal: kit.heal ? Math.min(kit.heal.amount * more, 1 - kit.heal.below / 2) : 0, rise: kit.revive?.amount ?? 0, mana: kit.mana ? Math.min(1, kit.mana.amount * more) : 0 };
}
const brewOf = (one) => {
  const { heal, rise } = brewsOf(one);
  return heal + rise;
};

async function evens({ people, explorers, rng, pick, seconds }) {
  const levelOf = (j) => explorers[j].fighter.character.level;
  const inBand = (level, [, from, to]) => level >= from && level <= to;
  const may = (i, j) => people[i].user !== people[explorers[j].own].user && explorers[j].stands && invasions.invasionLevels(people[i].character.level, levelOf(j), content);
  // The explorer's own strength with and without its potions as HP, and the
  // side's with them.
  for (const one of explorers) {
    const share = Math.min(1, Math.max(0, one.hunt.hpEnd / one.hunt.maxHp));
    one.brew = brewOf(one);
    one.brewedMore = invasions.invasionPower(one.fighter, content) * (Math.sqrt(share + one.brew) - Math.sqrt(share));
    one.brewed = one.power + one.brewedMore;
  }
  const real = [...explorers.keys()].filter((j) => explorers[j].real && explorers[j].stands);
  const jobs = [];
  for (const me of real) {
    const foes = [...people.keys()].filter((i) => may(i, me));
    const most = levelOf(me) >= 150 ? 60 : levelOf(me) >= 60 ? 24 : 12;
    const sizes = Array.from({ length: explorers[me].size }, (_, size) => size);
    if (foes.length > 0) jobs.push({ kind: 'evens', me, rivals: sizes.flatMap((size) => pick(foes, Math.ceil(most / sizes.length)).map((i) => [i, size, (rng.next() - 0.5) * 0.7])) });
  }
  const { evens: found = [] } = await shared(jobs, { people, explorers });
  const rows = found.flatMap(({ me, rows: list }) => list.map(([i, size, keep, power, wet, dry]) => ({ me, i, size, level: levelOf(me), wet, dry, foe: Math.log(people[i].power * invasions.levelStrength(people[i].character.level, levelOf(me), content) * keep), power, brewed: power + explorers[me].brewedMore, levels: Math.log(people[i].character.level / levelOf(me)) })));
  console.log(`== 12. Wzór siły bez doboru par: Najeźdźca zrównany w górę albo w dół (${rows.length} par; ${seconds()} od startu)`);
  console.log('   (przy jakim stosunku sił walka jest równa, stromość, potęga poziomu; z miksturami: siła bez nich i siła, która je liczy; bez mikstur: obrońca ich nie pije)');
  const fitted = (some, key, strength) => fit(some.map((row) => ({ ...row, y: row[key] })), [() => 1, (row) => row.foe - Math.log(row[strength]), (row) => row.levels], 0.01);
  const said = (some, key, strength) => {
    const [start, slope, levels] = fitted(some, key, strength);
    return `${Math.exp(-start.value / slope.value).toFixed(2)} (${slope.value.toFixed(1)}; ${(levels.value / slope.value).toFixed(2)} ± ${(levels.error / slope.value).toFixed(2)})`;
  };
  const table = (name, some) => {
    if (some.length < 150 || new Set(some.map((row) => row.me)).size < 5) return console.log(`  ${name}: za mało`);
    return console.log(`  ${name} (${some.length}): z miksturami ${said(some, 'wet', 'power')}, liczone w sile ${said(some, 'wet', 'brewed')}, bez mikstur ${said(some, 'dry', 'power')}`);
  };
  table('wszystkie', rows);
  for (const band of BANDS) {
    const some = rows.filter((row) => inBand(row.level, band));
    table(`obrońca ${band[0]}`, some);
    for (const size of [0, 1, 2]) table(`  ${['sam', 'z jednym', 'z dwojgiem'][size]}`, some.filter((row) => row.size === size));
  }

  // How much a potion counts for: the weights under which the formula tells
  // the fights best (the log-likelihood of a fight), each fitted anew.
  const worth = new Map(real.map((me) => [me, { ...brewsOf(explorers[me]), own: invasions.invasionPower(explorers[me].fighter, content), share: Math.min(1, Math.max(0, explorers[me].hunt.hpEnd / explorers[me].hunt.maxHp)) }]));
  const weighed = (heal, rise, mana) => {
    const some = rows.map((row) => {
      const { own, share: left, ...brews } = worth.get(row.me);
      const side = row.power + own * (Math.sqrt(left + heal * brews.heal + rise * brews.rise + mana * brews.mana) - Math.sqrt(left));
      return { ...row, y: row.wet, x: row.foe - Math.log(side) };
    });
    const [start, slope, levels] = fit(some, [() => 1, (row) => row.x, (row) => row.levels], 0.01);
    const likely = mean(some.map((row) => {
      const p = 1 / (1 + Math.exp(-(start.value + slope.value * row.x + levels.value * row.levels)));
      return Math.log(Math.max(1e-9, row.y ? p : 1 - p));
    }));
    return { likely, even: Math.exp(-start.value / slope.value), steep: slope.value, levels: levels.value / slope.value };
  };
  console.log(`  ile warta jest mikstura (waga leczenia, podniesienia, many: log-wiarygodność; równa przy, stromość, poziom):`);
  for (const weights of [[0, 0, 0], [0.5, 0.5, 0], [0.75, 0.75, 0], [1, 1, 0], [1.25, 1.25, 0], [1.5, 1.5, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0.1], [1, 1, 0.2], [1, 1, 0.4], [0.75, 1.25, 0], [1.25, 0.75, 0]]) {
    const one = weighed(...weights);
    console.log(`    ${weights.join(', ')}: ${one.likely.toFixed(4)}; ${one.even.toFixed(2)}, ${one.steep.toFixed(1)}, ${one.levels.toFixed(2)}`);
  }

  // How many explorations each finds within its reach, today and with the
  // potions counted, by its level.
  const reach = (me, next) => {
    const game = next ? { ...content, invasions: { ...content.invasions, strength: { ...content.invasions.strength, ...NEW.strength }, penalty: { ...content.invasions.penalty, ...NEW.penalty } } } : content;
    return real.filter((j) => may(me, j) && !invasions.invasionReach(invasions.invasionRatio({ power: people[me].power, level: people[me].character.level }, { power: next ? explorers[j].brewed : explorers[j].power, level: levelOf(j) }, game), game)).length;
  };
  console.log('  ile wypraw ma w zasięgu Najeźdźca (średnio, dziś i z miksturami w sile; bez żadnej):');
  for (const band of BANDS) {
    const some = [...people.keys()].filter((me) => inBand(people[me].character.level, band));
    if (some.length < 5) continue;
    const [before, after] = [some.map((me) => reach(me, false)), some.map((me) => reach(me, true))];
    const none = (list) => { const n = list.filter((one) => one === 0).length; return n > 0 && n < 3 ? '<3' : `${n}`; };
    console.log(`    Najeźdźca ${band[0]} (${some.length}): ${mean(before).toFixed(0)} i ${mean(after).toFixed(0)}; bez żadnej ${none(before)} i ${none(after)}`);
  }

  // --- Cures ---
  const all = fitted(rows, 'wet', 'brewed');
  const strength = { even: Math.round(100 * Math.exp(-all[0].value / all[1].value)) / 100, steep: Math.round(10 * all[1].value) / 10, levels: Math.round((100 * all[2].value) / all[1].value) / 100 };
  const SETS = [
    { title: 'dziś' },
    { title: 'siła liczy mikstury', potions: true },
    { title: `i nowe liczby (even ${strength.even}, steep ${strength.steep}, levels ${strength.levels}, edge ${(strength.even + 0.01).toFixed(2)})`, potions: true, strength, penalty: { edge: strength.even + 0.01 } },
    { title: 'kara z walk próbnych', tries: 10 },
  ];
  const cures = [];
  for (const me of people.keys()) {
    const within = real.filter((j) => may(me, j) && !invasions.invasionReach(ratioOf(people[me], explorers[j]), content));
    const high = within.filter((j) => levelOf(j) >= 150);
    const rivals = [...new Set([...pick(within, 5), ...pick(high, 8)])];
    if (rivals.length > 0) cures.push({ kind: 'cures', me, rivals });
  }
  const { cures: cured = [] } = await shared(cures, { people, explorers, sets: SETS });
  const about = (index) => ({ id: index, cls: people[index].character.classId, form: people[index].character.evolution ?? null });
  const fights = cured.flatMap(({ me, rows: list }) => list.flatMap(([j, by]) => by.flatMap((one, index) => (one ? [{ set: index, me, j, penalty: one[0], level: levelOf(j), invader: about(me), target: about(explorers[j].own), chance: null, won: { invader: one[1], target: 1 - one[1] } }] : []))));
  const short = (list, side) => {
    const one = share(list, side);
    return one ? `${pct(one.p)} ± ${(100 * one.error).toFixed(0)}` : 'za mało';
  };
  const line = (name, test, side) => console.log(`  ${name}: ${SETS.map(({ title }, index) => `${index === 0 ? 'dziś' : index === 1 ? 'mikstury' : index === 2 ? 'nowe liczby' : 'próbne'} ${short(fights.filter((row) => row.set === index && row.penalty > 0 && test(row)), side)}`).join('; ')}`);
  console.log(`== 13. Cztery sposoby na Karę, wygrane Najeźdźcy w walkach z karą (${seconds()} od startu): ${SETS.map(({ title }) => title).join('; ')}`);
  line('wszystkie', () => true, 'invader');
  for (const band of BANDS) line(`obrońca ${band[0]}`, (row) => inBand(row.level, band), 'invader');
  for (const kind of KINDS) {
    line(`Najeźdźca ${kind}`, (row) => kindOf(row.invader) === kind, 'invader');
    line(`obrońca ${kind} (wygrane obrony)`, (row) => kindOf(row.target) === kind, 'target');
  }
  for (const [side, title] of [['invader', 'Najeźdźca'], ['target', 'obrońca, wygrane obrony']]) {
    const forms = [...new Set(fights.map((row) => row[side].form).filter(Boolean))].filter((form) => share(fights.filter((row) => row.set === 0 && row[side].form === form), side));
    for (const form of forms.sort((a, b) => stageOf(a) - stageOf(b))) line(`${SUMMONERS.has(form) ? '● ' : ''}${nameOf({ form })} (${title})`, (row) => row[side].form === form, side);
    const spread = SETS.map((_, index) => {
      const shares = [...new Set(fights.map((row) => row[side].form ?? `class:${row[side].cls}`))].map((form) => share(fights.filter((row) => row.set === index && row.penalty > 0 && (row[side].form ?? `class:${row[side].cls}`) === form), side)).filter((one) => one && one.n >= 20);
      const middle = mean(shares.map((one) => one.p));
      return (100 * Math.sqrt(mean(shares.map((one) => (one.p - middle) ** 2)))).toFixed(1);
    });
    console.log(`  rozrzut form, ${title}: ${spread.join('; ')} punktów procentowych`);
  }
  for (const [index, { title }] of SETS.entries()) {
    const some = fights.filter((row) => row.set === index);
    const penalties = some.map((row) => row.penalty).filter((one) => one > 0).sort((a, b) => a - b);
    if (penalties.length >= 20) console.log(`  ${title}: kara w ${pct(penalties.length / some.length)} walk, w połowie z nich do ${pct(penalties[Math.floor(penalties.length / 2)])}`);
  }
  console.log(`(${seconds()} od startu)`);
}

// ---- The chance the page shows against the true one (`--part chances`) ----

// Each character against a dozen real explorations within its reach: the
// chance the page says (invasionChance) and how many of the fights of the
// very pair it wins. By today's rules and with the explorer's potions
// counted in its strength (NEW: the numbers `evens` found with them).
const NEW = { strength: { even: 0.92, steep: 7.6, levels: 0.67 }, penalty: { edge: 0.93 } };
async function chances({ people, explorers, rng, pick, seconds }) {
  for (const one of explorers) {
    const share = Math.min(1, Math.max(0, one.hunt.hpEnd / one.hunt.maxHp));
    one.brewed = one.power + invasions.invasionPower(one.fighter, content) * (Math.sqrt(share + brewOf(one)) - Math.sqrt(share));
  }
  const SETS = [{ title: 'dziś' }, { title: 'siła liczy mikstury, nowe liczby', potions: true, ...NEW }];
  const games = SETS.map((set) => ({ ...content, invasions: { ...content.invasions, strength: { ...content.invasions.strength, ...set.strength }, penalty: { ...content.invasions.penalty, ...set.penalty } } }));
  const ratioIn = (index, i, j) => invasions.invasionRatio({ power: people[i].power, level: people[i].character.level }, { power: SETS[index].potions ? explorers[j].brewed : explorers[j].power, level: explorers[j].fighter.character.level }, games[index]);
  const real = [...explorers.keys()].filter((j) => explorers[j].real && explorers[j].stands);
  const jobs = [];
  for (const me of people.keys()) {
    const within = real.filter((j) => people[me].user !== people[explorers[j].own].user && invasions.invasionLevels(people[me].character.level, explorers[j].fighter.character.level, content) && !invasions.invasionReach(ratioIn(0, me, j), games[0]) && !invasions.invasionReach(ratioIn(1, me, j), games[1]));
    if (within.length > 0) jobs.push({ kind: 'cures', me, rivals: pick(within, 12) });
  }
  const { cures = [] } = await shared(jobs, { people, explorers, sets: SETS });
  const about = (index) => ({ id: index, cls: people[index].character.classId, form: people[index].character.evolution ?? null });
  for (const [index, { title }] of SETS.entries()) {
    const rows = cures.flatMap(({ me, rows: list }) => list.flatMap(([j, by]) => (by[index] ? [{ me, j, level: explorers[j].fighter.character.level, invader: about(me), shown: invasions.invasionChance(ratioIn(index, me, j), games[index]), penalty: by[index][0], real: by[index][1] }] : [])));
    console.log(`== 14. Szansa, którą pokazuje gra, i prawdziwa (${title}; ${rows.length} par po ${SEEDS * 2} walk, prawdziwe wyprawy; ${seconds()} od startu)`);
    const spread = (some) => [['do 10%', -1, 0.1], ['10–30%', 0.1, 0.3], ['30–70%', 0.3, 0.7], ['70–90%', 0.7, 0.9], ['ponad 90%', 0.9, 1.1]].map(([name, from, to]) => `${name} ${pct(some.filter((row) => row.real > from && row.real <= to).length / some.length)}`).join(', ');
    for (const [name, from, to] of [['do 20%', 0, 0.2], ['20–45%', 0.2, 0.45], ['45% i więcej', 0.45, 1]]) {
      const some = rows.filter((row) => row.shown >= from && row.shown < to);
      if (some.length >= 50) console.log(`  gra pokazuje ${name} (${some.length} par, średnio ${pct(mean(some.map((row) => row.shown)))}): naprawdę średnio ${pct(mean(some.map((row) => row.real)))}; prawdziwa szansa: ${spread(some)}`);
    }
    // Whom each could beat at all: its best of the dozen.
    const by = [...new Set(rows.map((row) => row.me))].map((me) => rows.filter((row) => row.me === me)).filter((some) => some.length >= 6);
    const best = (some) => Math.max(...some.map((row) => row.real));
    const crowd = (name, list) => {
      if (list.length < 5) return;
      const none = list.filter((some) => best(some) < 1 / 3).length;
      const few = none > 0 && none < 3 ? '<3' : `${none}`;
      console.log(`  ${name}: ${list.length} postaci z co najmniej sześcioma wyprawami w zasięgu; ani jednej nie pobije choć raz na trzy: ${few}; średnio do wygrania częściej niż co drugi raz ${pct(mean(list.map((some) => some.filter((row) => row.real > 0.5).length / some.length)))} z nich`);
    };
    crowd('wszyscy', by);
    for (const kind of KINDS) crowd(kind, by.filter((some) => kindOf(some[0].invader) === kind));
    const forms = [...new Set(by.map((some) => some[0].invader.form).filter(Boolean))].map((form) => ({ form, list: by.filter((some) => some[0].invader.form === form) })).filter(({ list }) => list.length >= 3);
    const could = (list) => mean(list.map((some) => mean(some.map((row) => row.real))));
    console.log(`  prawdziwa szansa według formy Najeźdźcy (gra pokazuje średnio ${pct(mean(rows.map((row) => row.shown)))}): ${forms.sort((a, b) => could(b.list) - could(a.list)).map(({ form, list }) => `${SUMMONERS.has(form) ? '● ' : ''}${nameOf({ form })} ${pct(could(list))}`).join(', ')}`);
  }
  console.log(`(${seconds()} od startu)`);
}

// ---- The penalty by trial fights, before it goes in (`--part release`) ----

async function release({ people, explorers, rng, pick, seconds }) {
  const numbers = JSON.parse(readFileSync(new URL('./drafts/invasions.json', import.meta.url), 'utf8'));
  const game = { ...content, invasions: { ...content.invasions, ...numbers } };
  const wide = { ...game, invasions: { ...game.invasions, penalty: { ...numbers.penalty, most: 0.97, boost: 4 }, trials: { ...numbers.trials, fights: 60 } } };
  const others = [24, 60].map((fights) => ({ ...game, invasions: { ...game.invasions, trials: { ...numbers.trials, fights } } }));
  const bare = (rules) => ({ ...content, invasions: rules.invasions });
  const levelOf = (j) => explorers[j].fighter.character.level;
  const inBand = (level, [, from, to]) => level >= from && level <= to;
  for (const one of explorers) one.drafted = draft.explorerPower(one.hunt, one, game);
  const real = [...explorers.keys()].filter((j) => explorers[j].real && explorers[j].stands);
  const may = (i, j) => people[i].user !== people[explorers[j].own].user && invasions.invasionLevels(people[i].character.level, levelOf(j), content);
  const reckoned = (i, j) => draft.invasionRatio({ power: people[i].power, level: people[i].character.level }, { power: explorers[j].drafted, level: levelOf(j) }, game);
  const jobs = [];
  const counts = { before: [], after: [] };
  for (const me of people.keys()) {
    const near = real.filter((j) => may(me, j));
    const [before, after] = [near.filter((j) => !invasions.invasionReach(ratioOf(people[me], explorers[j]), content)), near.filter((j) => !draft.invasionReach(reckoned(me, j), game))];
    counts.before.push({ me, n: before.length });
    counts.after.push({ me, n: after.length });
    const either = [...new Set([...before, ...after])];
    const some = [...new Set([...pick(either, 6), ...pick(either.filter((j) => levelOf(j) >= 150), 5)])];
    if (some.length > 0) jobs.push({ kind: 'release', me, rivals: some });
    const weak = near.filter((j) => reckoned(me, j) >= 0.25 && reckoned(me, j) < 1.1);
    if (weak.length > 0) jobs.push({ kind: 'need', me, rivals: pick(weak, 5) });
  }
  const { release: found = [], need = [] } = await shared(jobs, { people, explorers, drafts: { game: bare(game), wide: bare(wide), others: others.map(bare) } });
  const about = (index) => ({ id: index, cls: people[index].character.classId, form: people[index].character.evolution ?? null, level: people[index].character.level });
  const at = (list, share) => [...list].sort((a, b) => a - b)[Math.floor(share * (list.length - 1))];
  const short = (list, side) => {
    const one = share(list, side);
    return one ? `${pct(one.p)} ± ${(100 * one.error).toFixed(0)} (${one.n})` : 'za mało';
  };

  console.log(`== 15. Ile wzmocnienia trzeba słabszemu Najeźdźcy, żeby walka była równa (walki próbne z granicą +400%, prawdziwe wyprawy; ${seconds()} od startu)`);
  const needs = need.flatMap(({ me, rows }) => rows.map(([j, ratio, measured]) => ({ me, j, ratio, keep: (1 - draft.invaderPenalty(measured, wide)) })));
  for (const [from, to] of [[0.25, 0.35], [0.35, 0.4], [0.4, 0.45], [0.45, 0.5], [0.5, 0.58], [0.58, 0.7], [0.7, 0.85], [0.85, 1.1]]) {
    const some = needs.filter((row) => row.ratio >= from && row.ratio < to).map((row) => row.keep);
    if (some.length < 20) continue;
    const over = (limit) => pct(some.filter((keep) => keep > 1 + limit).length / some.length);
    const said = (share) => { const more = Math.round(100 * (at(some, share) - 1)); return `${more >= 0 ? '+' : ''}${more}%`; };
    console.log(`  siła ${from}–${to} (${some.length}): środek ${said(0.5)}, trzy czwarte do ${said(0.75)}, dziewięć dziesiątych do ${said(0.9)}, 95 na 100 do ${said(0.95)}; ponad +50% ${over(0.5)}, ponad +75% ${over(0.75)}, ponad +100% ${over(1)}, ponad +150% ${over(1.5)}`);
  }

  const rows = found.flatMap(({ me, rows: list }) => list.map(([j, ratio, before, tried]) => ({ me, j, ratio, before, tried, level: levelOf(j), invader: about(me), target: about(explorers[j].own), chance: null })));
  const asBefore = rows.filter((row) => row.before).map((row) => ({ ...row, penalty: row.before[0], won: { invader: row.before[1], target: 1 - row.before[1] } }));
  const asAfter = (index) => rows.filter((row) => row.tried).map((row) => ({ ...row, measured: row.tried[index][0], penalty: row.tried[index][1], time: row.tried[index][3], won: { invader: row.tried[index][2], target: 1 - row.tried[index][2] } }));
  const after = asAfter(0);
  console.log(`== 16. Wygrane Najeźdźcy na wyprawach w zasięgu, dziś i z karą z walk próbnych (${numbers.trials.fights} walk; ${asBefore.length} i ${after.length} par po 12 walk; ${seconds()} od startu)`);
  const both = (name, test, side) => console.log(`  ${name}: ${short(asBefore.filter(test), side)} → ${short(after.filter(test), side)}`);
  both('wszystkie', () => true, 'invader');
  for (const band of BANDS) both(`obrońca ${band[0]}`, (row) => inBand(row.level, band), 'invader');
  for (const band of BANDS) both(`Najeźdźca ${band[0]}`, (row) => inBand(row.invader.level, band), 'invader');
  for (const [name, from, to] of [['poniżej 0,58', 0, 0.58], ['0,58–0,8', 0.58, 0.8], ['0,8–0,94', 0.8, 0.94], ['0,94–1,25', 0.94, 1.25], ['1,25–2', 1.25, 2], ['2–4', 2, 4], ['od 4', 4, 99]]) both(`siła Najeźdźcy ${name}`, (row) => row.ratio >= from && row.ratio < to, 'invader');
  for (const kind of KINDS) {
    both(`Najeźdźca ${kind}`, (row) => kindOf(row.invader) === kind, 'invader');
    both(`obrońca ${kind} (wygrane obrony)`, (row) => kindOf(row.target) === kind, 'target');
  }
  for (const [side, title] of [['invader', 'jako Najeźdźca'], ['target', 'jako obrońca (wygrane obrony)']]) {
    const keys = [...new Set(rows.map((row) => `${row[side].cls}|${row[side].form ?? ''}`))];
    const line = (list) => keys.map((key) => ({ key, one: share(list.filter((row) => `${row[side].cls}|${row[side].form ?? ''}` === key), side) }));
    const [then, now] = [line(asBefore), line(after)];
    console.log(`  formy ${title}, dziś → po zmianie: ${keys.map((key, index) => ({ key, a: then[index].one, b: now[index].one })).filter(({ a, b }) => a && b).sort((x, y) => y.a.p - x.a.p).map(({ key, a, b }) => { const [cls, form] = key.split('|'); return `${SUMMONERS.has(form) ? '● ' : ''}${nameOf({ cls, form: form || null })} ${pct(a.p)} → ${pct(b.p)}`; }).join(', ')}`);
    const spread = (list) => { const shares = line(list).map(({ one }) => one).filter((one) => one && one.n >= 15).map((one) => one.p); const middle = mean(shares); return (100 * Math.sqrt(mean(shares.map((p) => (p - middle) ** 2)))).toFixed(1); };
    console.log(`  rozrzut form ${title}: ${spread(asBefore)} → ${spread(after)} punktów procentowych`);
  }

  console.log('== 17. Jak równo i jak długo');
  for (const [index, fights] of [numbers.trials.fights, 24, 60].entries()) {
    const some = asAfter(index);
    const free = some.filter((row) => row.penalty > -numbers.penalty.boost + 0.005 && row.penalty < numbers.penalty.most - 0.005);
    const near = (width) => pct(mean(free.map((row) => Number(Math.abs(row.won.invader - 0.5) <= width))));
    console.log(`  ${fights} walk próbnych: Najeźdźca wygrywa ${short(some, 'invader')}; poza granicami ${pct(1 - free.length / some.length)}; pary, w których wygrywa 25–75% walk: ${near(0.25)}`);
    for (const band of [['wszystkie', 0, 9999], ...BANDS]) {
      const times = some.filter((row) => inBand(row.level, band)).map((row) => row.time);
      if (times.length >= 20) console.log(`    obrońca ${band[0]}: średnio ${mean(times).toFixed(0)} ms, 95 na 100 do ${at(times, 0.95).toFixed(0)} ms, najdłużej ${Math.max(...times).toFixed(0)} ms`);
    }
  }
  const limited = after.filter((row) => row.penalty <= -numbers.penalty.boost + 0.005);
  console.log(`  na granicy wzmocnienia (+${Math.round(100 * numbers.penalty.boost)}%): ${pct(limited.length / after.length)} par, Najeźdźca wygrywa tam ${short(limited, 'invader')}, gra mówi ${limited.length > 0 ? pct(mean(limited.map((row) => draft.invasionChance(row.measured, game)))) : '-'}`);

  console.log('== 18. Kara i wzmocnienie, które zobaczy gracz, i słowo na liście');
  const spreadOf = (list) => [0.1, 0.25, 0.5, 0.75, 0.9].map((share) => `${Math.round(-100 * at(list, share))}%`).join(' / ');
  if (after.length > 0) console.log(`  zmiana siły Najeźdźcy (dziesiąta część, ćwierć, połowa, trzy czwarte, dziewięć dziesiątych): ${spreadOf(after.map((row) => row.penalty))}; wzmocnionych ${pct(mean(after.map((row) => Number(row.penalty < 0))))}`);
  for (const word of ['weaker', 'similar', 'stronger']) {
    const some = after.filter((row) => draft.invasionSideWord(row.ratio, game) === word);
    if (some.length < 20) continue;
    console.log(`  „${{ weaker: 'słabsza', similar: 'podobna', stronger: 'silniejsza' }[word]}” (${pct(some.length / after.length)} par): kara powyżej 5% ${pct(mean(some.map((row) => Number(row.penalty > 0.05))))}, blisko zera ${pct(mean(some.map((row) => Number(Math.abs(row.penalty) <= 0.05))))}, wzmocnienie powyżej 5% ${pct(mean(some.map((row) => Number(row.penalty < -0.05))))}, powyżej 20% ${pct(mean(some.map((row) => Number(row.penalty < -0.2))))}; kara powyżej 20% ${pct(mean(some.map((row) => Number(row.penalty > 0.2))))}`);
  }
  console.log(`  wypraw w zasięgu (średnio): ${BANDS.map((band) => { const of = (list) => list.filter(({ me }) => inBand(people[me].character.level, band)).map(({ n }) => n); return of(counts.before).length >= 5 ? `Najeźdźca ${band[0]} ${mean(of(counts.before)).toFixed(0)} → ${mean(of(counts.after)).toFixed(0)}` : ''; }).filter(Boolean).join(', ')}`);

  // What a won Najazd takes, in hours of the Najeźdźca's own exploring.
  console.log('== 19. Złoto z wygranego Najazdu, w godzinach własnych wypraw Najeźdźcy (środek / 95 na 100 / najwięcej)');
  const hours = (row, loot) => (explorers[row.j].gold * content.invasions.toll * loot) / Math.max(1, engine.exploringHourGold(row.invader.level, content));
  for (const [name, test] of [['wszyscy', () => true], ['słabsi (poniżej 0,8)', (row) => row.ratio < 0.8], ['równi (0,8–1,25)', (row) => row.ratio >= 0.8 && row.ratio < 1.25], ['silniejsi (od 1,25)', (row) => row.ratio >= 1.25]]) {
    const said = (list) => (list.length >= 20 ? `${at(list, 0.5).toFixed(2)} / ${at(list, 0.95).toFixed(2)} / ${Math.max(...list).toFixed(2)} (${list.length})` : 'za mało');
    console.log(`  ${name}: ${said(asBefore.filter(test).map((row) => hours(row, 1 - Math.max(0, row.penalty))))} → ${said(after.filter(test).map((row) => hours(row, draft.invaderLoot(row.measured, game))))}`);
  }
  console.log(`(${seconds()} od startu)`);
}

if (!isMainThread) {
  parentPort.on('message', (jobs) => {
    parentPort.postMessage(
      jobs.map((job) => {
        try {
          return { job, found: answer(job, workerData) };
        } catch (error) {
          const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
          return { job, wrong: `${error?.name}:${places[0] ?? ''}` };
        }
      }),
    );
  });
} else if (process.argv[1]?.endsWith('summoners-fights.mjs')) await main();
