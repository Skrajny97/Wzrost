// The Arena's duels fought again by the characters of the Arena as they are
// now, under the game's rules and under variants that strengthen the
// Łucznik and its forms (1617, the author, 10.12.2026: „Wzmocnij Łucznika i
// jego formy skoro tak przegrywa”; tools/arena-census.mjs found the live
// Łucznik winning a third of its duels where the simulation's model wins two
// thirds in the same pairs). Each character as the server reads it for a
// duel (src/server/characters.js: engineCharacter, and the items it wears
// remade for its gear as regearWorn does; wornNow in the engine leaves out
// what is above its level), in the pairs of the duels fought since 0.6.74
// (the characters as they are now, so not those fights themselves) and
// against the 12 nearest by Arena Points (arena.rivals.pool, the pool its
// rivals are drawn from), each pair from fixed seeds. Then what each class's
// blow is made of, live and in the model of tools/difficulty-sim.mjs of the
// same class, path and level: the weapon's part, the main stat's part and
// the stat's multiplier, and its HP and defences.
// Since 0.6.91 (the author, 10.12.2026, of an Archer lost to a Licz:
// „Dlaczego Łucznika nie wzmacniasz tylko te klasy które sobie lepiej radzą
// do cholery”): the Archer by its level, what its lost duels are made of
// (how much of the rival's HP it takes, how much of its own it loses, how
// many the judge ends), and variants that strengthen the Archer at every
// level beside variants that take back 0.6.91's strengthening of the
// Kleryk and the mages and weaken the Licz. Since 0.6.94 (the author,
// 10.12.2026: „W ogóle obrażenia fizyczne mają mniejsze szanse niż magiczne
// i to jest ten główny problem do załatania tak naprawdę”): how the forms
// that strike with blows fare against those that cast spells, what share of
// a plain blow and of a spell lands on the rival, and variants of the rules
// that set the two against each other (the Odporność na magię of armour,
// the weight of the „Pancerz” affix, the armour of Wytrzymałość, the
// Odporność na magię of a stat's point) beside the Archer's own. From
// 0.6.95, with the Archer's and the Licz's change in the game's data, the
// game beside those rules alone, for the author's question 1640. Since
// 0.7.25 (#278, the author, 11.12.2026: „to przebicie odporności na magię
// jednak artificial za bardzo a chodzi o to, że Łucznik sobie nie radzi na
// arenie, szczególnie jako Mistrz Łuku, powinno się przebudować to tak,
// żeby przedmioty o takim samym pancerzu i odporności na magie nie
// powodowały, że nagle sobie nie radzą postacie zadające obrażenia
// magiczne”): the game without the spells' pierce of 1686 A, with spells
// stronger by a factor (balance.combat.spellPower), and as before 0.7.23.
// Since 0.7.26 its A is the game (1689 A: spells ×1.5 without the pierce,
// the Łucznik's arrows piercing armour by the whole dodge chance, and nine
// forms evened out by their own skills, as 1590 B did). Since 0.7.27 (the
// author, 12.12.2026: „trzeba jeszcze trochę przesunąć balans na rzecz
// obrażeń fizycznych (odpowiednie formy Łucznika, Wojownika i Cienia) w
// stosunku do niektórych form magicznych”): the game, where the own skills
// of the forms that strike with blows are ×1.1 and those of the six magic
// forms that won the most of the live duels ×0.9 (tools/arena-census.mjs),
// beside the game as it was in 0.7.26.
// Since 0.7.28 (the author, 12.12.2026: „…Licz i Wcielenie Zimy i ogólnie
// magowie to jedne z silniejszych form”): the game, where the skills of the
// nine magic forms that 0.7.26 made stronger only to fit the model of the
// duel tests are taken back, beside the game as it was in 0.7.27.
// Since 0.7.50 (#327, the author, 13.12.2026: „Wzmocnijmy lekko Kleryka
// na Arenie”) the Kleryk's own skills are ×1.1 (their blows' and spells'
// numbers and their healing's, the class's paths and its forms' own; the
// workflow's run 49152002574 measured ×1.05, ×1.1 and ×1.15): the game
// beside the Kleryk as in 0.7.49, in the pairs of the duels since 0.7.32
// (rivals of a similar level, 1706 A) and against the pool the game draws
// the rivals from now, until 15.12.2026.
// Since 15.12.2026 (#339; question 1769, the Cień's skills ×1.1 on the
// whole class, was rejected, the author: „Sprawdź problem z podziałem na
// poszczególne formy danych klas, bo na różnych stopniach ewolucji te
// wyniki mogą się różnić”): the game beside the own skills of single forms
// changed (the workflow's run 49509466665 measured a ladder of factors:
// the Cień without an evolution, Skrytobójca, Nocny Tancerz and Licz up,
// the Łucznik's first forms down; run 49511255894 the Łucznik's first
// stage as a whole and Łowca's stun, which moved it 1–2 points at most),
// and since then the variants of tools/arena-review.mjs part 5b put to
// the author (1770), the Cień's forms told apart too. Since 15.12.2026, 0.7.61
// (1771 A): the other weak forms (Mistrz Łuku, Prorok, Inkwizytor,
// Uzdrowiciel, Barbarzyńca i Pan Zimy), one change at a time. Since
// 16.12.2026 (#414, the author: „pelen przeglad masz zrobic i nawet je od
// nowa stworzyć najpierw na logike spróbować a pozniej symulacjami uzyskać
// balans” and „mowilem Ci ze Archanielica wygrała z Niebiańskim
// Łucznikiem”): only the game, with every class against every class and
// the forms of every class, and what the characters of each form are made
// of beside the model of tools/difficulty-sim.mjs (the levels of their two
// skills too), so the model the skills are balanced with can be held to
// the live characters. A proposal of new skills (tools/proposals/*.patch,
// the game's files changed) is fought by the same characters in the same
// pairs in the workflow's next step, run on a copy of the game with the
// patches applied (PROPOSAL=1 skips what the characters are made of).
// The repository is public: it prints only classes, forms, counts, shares
// and averages of groups of at least 3 characters, nothing of a player.
// Run by .github/workflows/arena-census.yml, or by hand with the variables.
//
//   node tools/arena-replay.mjs

import { readFileSync } from 'node:fs';
import { loadData } from './validate-data.mjs';
import { GEAR_SETS, playerOf } from './difficulty-sim.mjs';
import * as engine from '../src/engine/index.js';
import { sealed } from './seal.mjs';

const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
if (!token || !account) {
  console.log('no Cloudflare token or account');
  process.exit(1);
}
const clean = (text) => String(text ?? '').replace(/[^\s@]+@[^\s@]+/g, '[e-mail]').replace(/\d{6,}/g, '[number]').slice(0, 600);
const cfOnce = async (path, init = {}) => {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  return { status: response.status, answer: await response.json().catch(() => null) };
};
// D1 is the live game's own database: a pause after each query, and when
// it answers 429 (too much read within 10 seconds) a wait and another try
// (#539: the census of 21.12.2026 stopped on „D1 DB is overloaded”).
const cf = async (path, init = {}) => {
  for (let attempt = 1; ; attempt++) {
    const read = await cfOnce(path, init);
    await new Promise((done) => setTimeout(done, read.status === 429 && attempt < 8 ? 15000 : 400));
    if (read.status !== 429 || attempt >= 8) return read;
  }
};
const found = await cf('/d1/database?name=wzrost');
const base = (found.answer?.result ?? []).find((one) => one.name === 'wzrost');
if (!base) {
  console.log(`database not found: ${found.status} ${clean(JSON.stringify(found.answer?.errors ?? []))}`);
  process.exit(1);
}
const sql = async (text, params = []) => {
  const read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
  if (read.status !== 200) {
    console.log(`  error ${read.status}: ${clean(JSON.stringify(read.answer?.errors ?? []))}`);
    process.exit(1);
  }
  return read.answer?.result?.[0]?.results ?? [];
};

const raw = loadData();
const content = engine.buildContent(raw);
const className = Object.fromEntries(content.classes.map((one) => [one.id, one.name]));
const formName = Object.fromEntries(content.evolutions.map((one) => [one.id, one.name]));
const classOrder = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
const nameOf = (classId, form) => (form ? `${formName[form] ?? form} (${className[classId] ?? classId})` : `${className[classId] ?? classId}, bez ewolucji`);
const pct = (part, whole) => (whole ? `${((100 * part) / whole).toFixed(1)}%` : '-');

// The variants: each a change of a copy of the game's data. Single skills
// of the forms (data/evolutions.json): the numbers of their blows and
// spells as a form's multiplier grows them (poweredParams in
// src/engine/combatant.js, a pack's summons too), a counter's blow, the
// choir's bonus to its side's damage and those of their healing, times the
// factor; another number of a skill (skillPatch); a form's trait's numbers.
const SKILL_KEYS = ['power', 'single', 'dotPower', 'chainPower', 'charge', 'counter', 'chorus', 'heal', 'hot', 'partyHeal'];
const scaled = (params, factor) => {
  for (const key of SKILL_KEYS) {
    const value = params[key];
    if (Array.isArray(value)) params[key] = value.map((one) => one * factor);
    else if (typeof value === 'number') params[key] = value * factor;
  }
  if (Array.isArray(params.pack)) for (const one of params.pack) scaled(one, factor);
};
const skillsTimes = (factors) => (data) => {
  for (const skill of data.evolutions.skills) if (factors[skill.id] && skill.params) scaled(skill.params, factors[skill.id]);
};
const skillPatch = (skillId, patch) => (data) => {
  const skill = data.evolutions.skills.find((one) => one.id === skillId);
  skill.params = { ...skill.params, ...patch };
};
const traitPatch = (formId, patch) => (data) => {
  const form = data.evolutions.evolutions.find((one) => one.id === formId);
  form.trait.params = { ...form.trait.params, ...patch };
};
// Questions 1779 and 1780 (15.12.2026). 1773 A (the Barbarzyńca's Furia
// at +60%) was accepted but held back from 0.7.63: the Berserker it grows
// into has the Szał at +50%, and the author's rule is „Czemu ewolucja ma
// zadawać mniej niż przed Ewolucją?” (30.10.2026). So the Furia alone, the
// Furia at +50% (as much as the Szał) and the Furia with the Szał both at
// +60% (the Szał bez granic stays at +70%). 0.7.63 put the Pan Zimy's
// Wieczna zima at 35%, above the 30% of the Lodowy Król's Wieczny lód it
// grows into: the Wieczny lód at 35%.
const together = (...changes) => (data) => {
  for (const change of changes) change(data);
};
// The questions' ladders were answered (1779, 1780); new ones go here as
// [name, classes, change] with the helpers above.
const LADDER = [];
void together;
void skillsTimes;
void skillPatch;
const PROPOSAL = process.env.PROPOSAL === '1';
// With a proposal, its variants too (tools/proposals/variants.json, #414): a
// list of { name, set }, where set maps a place in the game's data to the
// value it takes on top of the proposal: "skill:<id>.<param>" for a skill of
// a form or a class (its params; its "cooldown" and "once" are the skill's
// own; "pack.0.hp" reaches into a pack), "trait:<form>.<param>" for a form's
// trait, "form:<form>.<key>" and "class:<class>.<key>" for a form's or a
// class's own value (its "growth": the stats a class level gives), and a
// plain path ("balance.combat.reflectCap") for the rest; null drops the
// value.
const put = (data, path, value) => {
  const [head, ...rest] = path.split('.');
  let target = data;
  let keys = [head, ...rest];
  if (head.startsWith('skill:')) {
    const id = head.slice('skill:'.length);
    const skill = data.evolutions.skills.find((one) => one.id === id) ?? data.skills.find((one) => one.id === id);
    if (!skill) throw new Error(`variants.json: no skill ${id}`);
    target = ['cooldown', 'once'].includes(rest[0]) ? skill : (skill.params ??= {});
    keys = rest;
  } else if (head.startsWith('trait:')) {
    const form = data.evolutions.evolutions.find((one) => one.id === head.slice('trait:'.length));
    if (!form?.trait) throw new Error(`variants.json: no trait in ${path}`);
    target = form.trait.params ??= {};
    keys = rest;
  } else if (head.startsWith('form:') || head.startsWith('class:')) {
    const [kind, id] = head.split(':');
    target = (kind === 'form' ? data.evolutions.evolutions : data.classes).find((one) => one.id === id);
    if (!target) throw new Error(`variants.json: no ${head}`);
    keys = rest;
  }
  for (const key of keys.slice(0, -1)) {
    if (target?.[key] === undefined) throw new Error(`variants.json: no ${path}`);
    target = target[key];
  }
  if (value === null) delete target[keys.at(-1)];
  else target[keys.at(-1)] = value;
};
if (PROPOSAL) {
  let listed = [];
  try {
    listed = JSON.parse(readFileSync(new URL('./proposals/variants.json', import.meta.url), 'utf8'));
  } catch {
    listed = [];
  }
  for (const { name, set } of listed) {
    LADDER.push([
      name,
      null,
      (data) => {
        for (const [path, value] of Object.entries(set)) put(data, path, value);
      },
    ]);
  }
}
if (PROPOSAL) console.log('\n##### PROPOZYCJA (tools/proposals/*.patch): gra z nowymi umiejętnościami #####');
const VARIANTS = [
  [PROPOSAL ? 'propozycja' : 'gra teraz', () => {}],
  ...LADDER.map(([name, , change]) => [name, change]),
].map(([name, change]) => {
  const data = structuredClone(raw);
  change(data);
  return { name, content: engine.buildContent(data) };
});

// The characters of the Arena, as engineCharacter makes them (their
// Rdzeń's Artefakty and gem as where the Labirynt is on, as in the game),
// and the items they wear, as regearWorn remakes them.
const statPoints = (stored) => Object.fromEntries(Object.entries(stored ?? {}).filter(([stat, value]) => Object.hasOwn(content.statsById, stat) && Number.isInteger(value)));
const parse = (text, fallback) => {
  try {
    return JSON.parse(text ?? '') ?? fallback;
  } catch {
    return fallback;
  }
};
const coreOf = (text) => {
  const stored = parse(text, {});
  const absorbed = (Array.isArray(stored.absorbed) ? stored.absorbed : []).filter((artifact) => engine.knownArtifact(artifact, content));
  return absorbed.length > 0 ? { absorbed, gem: typeof stored.gem === 'string' ? stored.gem : null } : null;
};
const rows = await sql(
  `SELECT c.id, c.user_id, c.class_id, c.level, c.xp, c.class_level, c.class_xp, c.points, c.bonus_points, c.position, c.appearance, c.skin,
     c.skills, c.evolution, c.professions, c.core, r.rating
   FROM arena_ratings r JOIN characters c ON c.id = r.character_id`,
);
const fighters = new Map();
for (const row of rows) {
  const core = coreOf(row.core);
  fighters.set(row.id, {
    user: row.user_id,
    rating: row.rating,
    character: {
      classId: row.class_id,
      level: row.level,
      xp: row.xp,
      classLevel: row.class_level,
      classXp: row.class_xp,
      points: statPoints(parse(row.points, {})),
      bonusPoints: row.bonus_points ?? 0,
      position: row.position,
      appearance: row.appearance,
      skin: row.skin ?? content.defaultSkin,
      skills: parse(row.skills, {}),
      evolution: row.evolution ?? null,
      professions: parse(row.professions, {}),
      ...(core && { core }),
    },
    equipped: [],
  });
}
const ids = [...fighters.keys()];
for (let start = 0; start < ids.length; start += 50) {
  const batch = ids.slice(start, start + 50);
  const worn = await sql(`SELECT character_id AS c, id, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${batch.map(() => '?').join(', ')})`, batch);
  for (const item of worn) {
    const fighter = fighters.get(item.c);
    const data = parse(item.data, null);
    if (!fighter || !data) continue;
    const key = engine.gearKey(fighter.character.classId, fighter.character.evolution, content);
    fighter.equipped.push({ id: item.id, equippedSlot: item.slot, ...(engine.regearItem(data, key, content) ?? data) });
  }
}
const wearing = [...fighters.values()].filter((fighter) => fighter.equipped.length > 0).length;
console.log(`\n=== Pojedynki od nowa: ${fighters.size} postaci Areny (${wearing} w czymś), takich jak teraz ===`);
if (fighters.size === 0) process.exit(0);

// The pairs: those of the duels since 0.7.32 (rivals of a similar level,
// 1706 A), and each character against the pool the game draws its rivals
// from (rivalCandidates in src/server/pvp-arena.js): the 12 nearest by
// Arena Points of other accounts among those whose level differs by at most
// the larger of rivals.levelMin levels and rivals.levelShare of the higher
// one, filled with the nearest by level when there are fewer.
const SINCE = '2026-12-12T19:02:55Z';
const fought = (await sql('SELECT attacker_id AS a, defender_id AS d FROM arena_fights WHERE created_at >= ? AND fight IS NOT NULL', [Date.parse(SINCE)])).filter(
  (pair) => fighters.has(pair.a) && fighters.has(pair.d),
);
const { pool: POOL, levelShare, levelMin } = content.settlement.arena.rivals;
const nearest = [];
for (const [id, fighter] of fighters) {
  const level = fighter.character.level;
  const near = (one) => Math.abs(one.character.level - level) <= Math.max(levelMin, levelShare * Math.max(one.character.level, level));
  const rivals = [...fighters]
    .filter(([other, one]) => other !== id && one.user !== fighter.user)
    .sort(
      ([a, one], [b, two]) =>
        (near(one) ? 0 : Math.abs(one.character.level - level)) - (near(two) ? 0 : Math.abs(two.character.level - level)) ||
        Math.abs(one.rating - fighter.rating) - Math.abs(two.rating - fighter.rating) ||
        a - b,
    )
    .slice(0, POOL);
  for (const [other] of rivals) nearest.push({ a: id, d: other });
}
const SETS = [
  ['pary z pojedynków od 0.7.32', fought, 6],
  [`każdy ze swoją pulą rywali (${POOL})`, nearest, 2],
];
console.log(`${fought.length} par z pojedynków od 0.7.32 (po 6 walk) i ${nearest.length} par z pul rywali (po 2 walki)`);

const formKey = (character) => `${character.classId}|${character.evolution ?? ''}`;
// A form's lines need at least 3 of its characters (the repository is
// public): with fewer, its score would be a player's own.
const peopleOf = (key) => [...fighters.values()].filter((fighter) => formKey(fighter.character) === key).length;
// The forms with fewer than 3 characters go out sealed (tools/seal.mjs,
// #539): each one's score, the judge's ends and wins, and its duels by
// how the rival stands to it in level and in HP.
const fewer = new Set([...new Set([...fighters.values()].map((fighter) => formKey(fighter.character)))].filter((key) => key.includes('|') && peopleOf(key) < 3));
const rivalBand = (mine, theirs) => (theirs >= mine * 1.3 ? 'rywal mocno wyżej' : theirs >= mine * 1.1 ? 'rywal wyżej' : theirs > mine * 0.9 ? 'równo' : 'rywal niżej');
// The rival's HP as a share of the character's own, finer than rivalBand.
const HP_SHARES = [
  ['poniżej 0,6', 0],
  ['0,6–0,8', 0.6],
  ['0,8–0,9', 0.8],
  ['0,9–1,1', 0.9],
  ['1,1–1,25', 1.1],
  ['1,25–1,67', 1.25],
  ['1,67 i więcej', 1.67],
];
const hpShare = (mine, theirs) => HP_SHARES.findLast(([, least]) => theirs / mine >= least)[0];
const bucketOf = (share) => (share < 0.3 ? 'poniżej 30%' : share < 0.5 ? '30–50%' : share < 0.7 ? '50–70%' : '70% i więcej');
// Level bands (the lowest level of each).
const BANDS = [0, 200, 250, 300];
const bandOf = (level) => BANDS.findLastIndex((least) => level >= least);
const bandName = (index) => (index === 0 ? `do ${BANDS[1] - 1}` : index === BANDS.length - 1 ? `${BANDS[index]}+` : `${BANDS[index]}–${BANDS[index + 1] - 1}`);
// Forms besides the Archer's watched in every variant.
const WATCHED = ['lich', 'necromancer', 'prophet', 'saint', 'miracle-worker', 'healer', 'inquisitor', 'grand-inquisitor', 'winter-lord', 'frost-monarch', 'elemental-avatar', 'druid', 'archmage', 'barbarian', 'horde-slayer', 'arena-legend', 'arena-champion', 'bastion', 'colossus', 'berserker', 'kingslayer', 'godslayer', 'phantom', 'shadow-lord'];
// Which blows a character's form deals mostly: spells for the Mag and the
// Kleryk (their weapons strike with magic) and for the lines whose stat
// counts as Intelekt (the Nekromanta's and the Strzelec Burzy's, `as`), blows
// for the rest.
const formsById = new Map(content.evolutions.map((form) => [form.id, form]));
const magicLine = (formId) => {
  for (let form = formsById.get(formId); form; form = formsById.get(form.from)) {
    if (Object.values(form.as ?? {}).includes('intellect')) return true;
  }
  return false;
};
const kindOf = (character) => (['mage', 'cleric'].includes(character.classId) || magicLine(character.evolution) ? 'magia' : 'ciosy');
// What share of a plain blow lands on the rival, by its defences (dodge and
// armour, with Zręczność's pierce, for a blow; Odporność na magię for a
// spell, times its power), each side as its variant
// makes it: the mean over the pairs. Beside
// it the dodge's chance and what the armour or the Odporność takes of what
// gets past the dodge.
const landing = (hitter, target, variantContent) => {
  const balance = variantContent.balance;
  if (hitter.weapon.category === 'physical') {
    const dodge = engine.cappedChance(target.dodgeRating, hitter.level, balance.combat.dodgeCap, balance);
    const armour = target.armor * (1 - engine.armorPierce(hitter, target.level, balance));
    const cut = engine.reduction(armour, hitter.level, balance);
    return { land: (1 - dodge) * (1 - cut), dodge, cut };
  }
  const cut = engine.reduction(target.magicResist, hitter.level, balance);
  return { land: engine.spellPower(hitter, balance) * (1 - cut), dodge: 0, cut };
};
for (const variant of VARIANTS) {
  console.log(`\n--- ${variant.name} ---`);
  const perCharacter = new Map();
  for (const [label, pairs, seeds] of SETS) {
    const tally = new Map();
    // The Archer's duels against each class: its score, how much of the
    // rival's HP it took and how much of its own it lost (dealt), the
    // judge's ends and the moves.
    const archer = new Map();
    const hidden = new Map();
    // Every character from level 250 by its rival's HP as a share of its
    // own (#539): what a higher HP wins in the Arena as a rule.
    const byHp = new Map();
    const add = (key, score) => {
      const one = tally.get(key) ?? { n: 0, score: 0 };
      one.n += 1;
      one.score += score;
      tally.set(key, one);
    };
    for (const [index, pair] of pairs.entries()) {
      const attacker = fighters.get(pair.a);
      const defender = fighters.get(pair.d);
      const hp = {};
      {
        const one = engine.playerCombatant({ ...attacker, name: 'a' }, variant.content);
        const two = engine.playerCombatant({ ...defender, name: 'd' }, variant.content);
        hp.a = one.maxHp;
        hp.d = two.maxHp;
        for (const [hitter, target] of [[one, two], [two, one]]) {
          const landed = landing(hitter, target, variant.content);
          for (const part of ['land', 'dodge', 'cut']) {
            const key = `${part}:${hitter.weapon.category}`;
            const sum = tally.get(key) ?? { n: 0, score: 0 };
            sum.n += 1;
            sum.score += landed[part];
            tally.set(key, sum);
          }
        }
      }
      for (let seed = 0; seed < seeds; seed++) {
        const duel = engine.arenaDuel({ attacker: { ...attacker, name: 'a' }, defender: { ...defender, name: 'd' }, seed: `replay:${index}:${seed}` }, variant.content, { record: false });
        const score = duel.result === 'win' ? 1 : duel.result === 'draw' ? 0.5 : 0;
        for (const [fighter, rival, mine, took, lost] of [
          [attacker, defender, score, duel.dealt.attacker, duel.dealt.defender],
          [defender, attacker, 1 - score, duel.dealt.defender, duel.dealt.attacker],
        ]) {
          if (fewer.has(formKey(fighter.character))) {
            const key = formKey(fighter.character);
            const one = hidden.get(key) ?? { n: 0, score: 0, limit: 0, limitWon: 0, level: new Map(), hp: new Map() };
            one.n += 1;
            one.score += mine;
            one.limit += duel.limit ? 1 : 0;
            one.limitWon += duel.limit && mine === 1 ? 1 : 0;
            const [mineHp, theirHp] = fighter === attacker ? [hp.a, hp.d] : [hp.d, hp.a];
            for (const [map, band] of [
              [one.level, rivalBand(fighter.character.level, rival.character.level)],
              [one.hp, rivalBand(mineHp, theirHp)],
            ]) {
              const cell = map.get(band) ?? { n: 0, score: 0 };
              cell.n += 1;
              cell.score += mine;
              map.set(band, cell);
            }
            hidden.set(key, one);
          }
          if (fighter.character.level >= 250) {
            const [mineHp, theirHp] = fighter === attacker ? [hp.a, hp.d] : [hp.d, hp.a];
            const band = hpShare(mineHp, theirHp);
            const cell = byHp.get(band) ?? { n: 0, score: 0 };
            cell.n += 1;
            cell.score += mine;
            byHp.set(band, cell);
          }
          add(fighter.character.classId, mine);
          add(formKey(fighter.character), mine);
          add(`${fighter.character.classId}>${rival.character.classId}`, mine);
          add(`${fighter.character.classId}@${bandOf(fighter.character.level)}`, mine);
          if (kindOf(fighter.character) !== kindOf(rival.character)) {
            add(`kind:${kindOf(fighter.character)}`, mine);
            add(`kind:${kindOf(fighter.character)}@${bandOf(fighter.character.level)}`, mine);
          }
          if (fighter.character.classId === 'archer') {
            const one = archer.get(rival.character.classId) ?? { n: 0, score: 0, took: 0, lost: 0, limit: 0, moves: 0 };
            one.n += 1;
            one.score += mine;
            one.took += took;
            one.lost += lost;
            one.limit += duel.limit ? 1 : 0;
            one.moves += duel.moves;
            archer.set(rival.character.classId, one);
          }
          const own = perCharacter.get(fighter) ?? { n: 0, score: 0 };
          own.n += 1;
          own.score += mine;
          perCharacter.set(fighter, own);
        }
      }
    }
    const share = (key) => (tally.has(key) ? `${pct(tally.get(key).score, tally.get(key).n)} (${tally.get(key).n})` : '-');
    console.log(`${label}: ${classOrder.map((id) => `${className[id]} ${share(id)}`).join(', ')}`);
    const kindBands = BANDS.map((_, band) => [band, tally.get(`kind:ciosy@${band}`)])
      .filter(([, one]) => one?.n)
      .map(([band, one]) => `${bandName(band)} ${pct(one.score, one.n)} (${one.n})`)
      .join(', ');
    const mean = (key) => (tally.get(key)?.n ? pct(tally.get(key).score, tally.get(key).n) : '-');
    console.log(`  ciosy przeciw magii: ${share('kind:ciosy')}; według poziomu: ${kindBands || '-'}; dochodzi średnio: cios ${mean('land:physical')}, czar ${mean('land:magical')}`);
    console.log(`  cios: unik ${mean('dodge:physical')}, pancerz zabiera ${mean('cut:physical')} reszty; czar: Odporność na magię zabiera ${mean('cut:magical')}`);
    for (const id of classOrder) {
      console.log(`  ${className[id]} przeciw: ${classOrder.map((other) => `${className[other]} ${share(`${id}>${other}`)}`).join(', ')}`);
      const forms = [...tally].filter(([key, one]) => key.startsWith(`${id}|`) && one.n >= 12 && peopleOf(key) >= 3).sort(([, a], [, b]) => b.score / b.n - a.score / a.n);
      console.log(`    formy: ${forms.map(([key, one]) => `${nameOf(...key.split('|'))} ${pct(one.score, one.n)} (${one.n})`).join(', ') || '-'}`);
    }
    const bands = (id) =>
      BANDS.map((_, band) => [band, tally.get(`${id}@${band}`)])
        .filter(([, one]) => one?.n)
        .map(([band, one]) => `${bandName(band)} ${pct(one.score, one.n)} (${one.n})`)
        .join(', ') || '-';
    for (const id of classOrder) console.log(`  ${className[id]} według poziomu: ${bands(id)}`);
    const watched = WATCHED.map((form) => [form, [...tally].find(([key]) => key.endsWith(`|${form}`))])
      .filter(([, found]) => found?.[1]?.n >= 10 && peopleOf(found[0]) >= 3)
      .map(([form, found]) => [form, found[1]])
      .map(([form, one]) => `${formName[form] ?? form} ${pct(one.score, one.n)} (${one.n})`);
    if (watched.length) console.log(`  inne formy: ${watched.join(', ')}`);
    if (variant === VARIANTS[0] || variant === VARIANTS.at(-1)) {
      const per = (one, value) => (one.n ? (value / one.n).toFixed(2) : '-');
      const rows = classOrder.filter((id) => archer.has(id)).map((id) => {
        const one = archer.get(id);
        return `${className[id]}: zabiera ${per(one, one.took)} HP rywala, traci ${per(one, one.lost)} swojego, sędzia ${pct(one.limit, one.n)}, ruchów ${per(one, one.moves)}`;
      });
      console.log(`  pojedynki Łucznika (średnio na walkę, HP jako część paska): ${rows.join('; ') || '-'}`);
    }
    if (variant === VARIANTS[0] || variant === VARIANTS.at(-1)) {
      const others = [...tally].filter(([key, one]) => key.includes('|') && !key.startsWith('archer|') && one.n >= 40 && peopleOf(key) >= 3).sort(([, a], [, b]) => b.score / b.n - a.score / a.n);
      console.log(`  inne formy (od 40 walk): ${others.map(([key, one]) => `${nameOf(...key.split('|'))} ${pct(one.score, one.n)}`).join(', ')}`);
    }
    const cells = (map) => [...map].map(([band, cell]) => `${band} ${pct(cell.score, cell.n)} (${cell.n})`).join(', ');
    if (variant === VARIANTS[0]) {
      const order = HP_SHARES.map(([name]) => name).filter((name) => byHp.has(name));
      console.log(`  postacie od poz. 250 według HP rywala (jego HP przez HP postaci): ${order.map((name) => `${name} ${pct(byHp.get(name).score, byHp.get(name).n)} (${byHp.get(name).n})`).join(', ')}`);
    }
    const secret = [...hidden]
      .filter(([, one]) => one.n >= 6)
      .sort(([, a], [, b]) => b.score / b.n - a.score / a.n)
      .map(([key, one]) => `${nameOf(...key.split('|'))} [postaci ${peopleOf(key)}]: ${pct(one.score, one.n)} (${one.n}); sędzia ${pct(one.limit, one.n)}, wygrane u sędziego ${pct(one.limitWon, one.n)}; poziom: ${cells(one.level)}; HP: ${cells(one.hp)}`);
    for (const line of sealed(`${VARIANTS.indexOf(variant)}.${SETS.findIndex(([name]) => name === label)}`, `${variant.name} / ${label}\n${secret.join('\n')}`)) console.log(line);
  }
  // How many characters of each class win how often, both sets together.
  for (const id of classOrder) {
    const buckets = new Map();
    for (const [fighter, one] of perCharacter) {
      if (fighter.character.classId !== id) continue;
      const bucket = bucketOf(one.score / one.n);
      buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
    }
    const listed = ['poniżej 30%', '30–50%', '50–70%', '70% i więcej'].map((bucket) => `${bucket}: ${buckets.get(bucket) ?? 0}`).join(', ');
    console.log(`  postacie klasy ${className[id]} według wygranych: ${listed}`);
  }
}

// What the forms of fewer than 3 characters are made of beside their rivals
// (#539, the author, 21.12.2026: „wygrywa z o wiele silniejszymi
// przeciwnikami”), sealed (tools/seal.mjs): each one's level, HP and Moc
// (gearPower, the number the game shows), its rivals' in the pairs of the
// duels, and its score by the rival's Moc. For the Król Nawii also its
// duels again with its HP as its rival's (its wraiths' HP with it, as a
// share of its own), without Legion Nawii and without Mgła Nawii, to tell
// what wins them. The game as it is, not the proposal's.
if (!PROPOSAL) {
  const game = VARIANTS[0].content;
  const rules = engine.arenaRules(game).duel;
  const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
  const span = (list) => `${Math.min(...list)}–${Math.max(...list)}`;
  // arenaDuel with each side's HP times a factor (its summons' with it).
  const duelOf = (attacker, defender, seed, scaleA = 1, scaleD = 1, game = VARIANTS[0].content) => {
    const tempo = engine.duelTempo(attacker.character.level, defender.character.level, game);
    const side = (fighter, id, place, scale) => {
      const unit = engine.duelist({ ...fighter, name: id }, id, place, tempo, game);
      return scale === 1 ? unit : { ...unit, maxHp: Math.round(unit.maxHp * scale), hp: Math.round(unit.hp * scale) };
    };
    const ally = side(attacker, 'a0', 'ally', scaleA);
    const enemy = side(defender, 'e0', 'enemy', scaleD);
    const fight = engine.simulateFight({ allies: [ally], enemies: [enemy], rng: engine.createRng(`arena:${seed}`), content: game, record: false, maxActions: rules.maxMoves, duel: engine.duelRules(game) });
    const shares = [engine.judgeShare(fight, [ally]), engine.judgeShare(fight, [enemy])];
    if (fight.won !== null) return fight.won ? 1 : 0;
    return Math.abs(shares[0] - shares[1]) <= rules.drawMargin ? 0.5 : shares[0] > shares[1] ? 1 : 0;
  };
  const without = (fighter, skillId) => {
    const skills = { ...fighter.character.skills };
    delete skills[skillId];
    return { ...fighter, character: { ...fighter.character, skills } };
  };
  // Legion Nawii for fewer moves and less often (#539): turns, cooldown.
  const LEGIONS = [
    [7, 8],
    [6, 10],
    [5, 10],
    [4, 10],
  ].map(([turns, cooldown]) => {
    const data = structuredClone(raw);
    put(data, 'skill:navia-legion.turns', turns);
    put(data, 'skill:navia-legion.cooldown', cooldown);
    return { name: `${turns} co ${cooldown}`, content: engine.buildContent(data) };
  });
  const lines = [];
  for (const key of fewer) {
    for (const fighter of [...fighters.values()].filter((one) => formKey(one.character) === key)) {
      const mine = engine.playerCombatant({ ...fighter, name: 'x' }, game);
      const moc = engine.gearPower(fighter.character, fighter.equipped, game);
      const pairs = fought.filter((pair) => fighters.get(pair.a) === fighter || fighters.get(pair.d) === fighter);
      if (!pairs.length) continue;
      const rivals = pairs.map((pair) => (fighters.get(pair.a) === fighter ? fighters.get(pair.d) : fighters.get(pair.a)));
      const rivalHp = rivals.map((rival) => engine.playerCombatant({ ...rival, name: 'r' }, game).maxHp);
      const rivalMoc = rivals.map((rival) => engine.gearPower(rival.character, rival.equipped, game));
      const { character } = fighter;
      lines.push(`${nameOf(...key.split('|'))}: poziom ${character.level}, klasa ${character.classLevel}, HP ${mine.maxHp}, Moc ${moc}, punkty ${JSON.stringify(character.points)}, umiejętności ${JSON.stringify(character.skills)}; rywale (${pairs.length} par): poziom ${span(rivals.map((rival) => rival.character.level))}, HP mediana ${middle(rivalHp)} (${span(rivalHp)}), Moc mediana ${middle(rivalMoc)} (${span(rivalMoc)})`);
      if (character.evolution !== 'navia-king') continue;
      const runs = { game: [0, 0], sameHp: [0, 0], noLegion: [0, 0], noMist: [0, 0] };
      const byMoc = new Map();
      for (const [index, pair] of pairs.entries()) {
        const first = fighters.get(pair.a) === fighter;
        const rival = rivals[index];
        const scale = rivalHp[index] / mine.maxHp;
        const band = rivalMoc[index] >= moc * 1.3 ? 'Moc rywala ≥1,3×' : rivalMoc[index] >= moc * 1.1 ? 'Moc rywala 1,1–1,3×' : rivalMoc[index] > moc * 0.9 ? 'Moc równa' : 'Moc rywala niższa';
        for (let seed = 0; seed < 6; seed++) {
          const tag = `diag:${index}:${seed}`;
          const play = (me, scaleMe = 1) => {
            const score = first ? duelOf(me, rival, tag, scaleMe, 1) : 1 - duelOf(rival, me, tag, 1, scaleMe);
            return score;
          };
          const plain = play(fighter);
          for (const [name, score] of [
            ['game', plain],
            ['sameHp', play(fighter, scale)],
            ['noLegion', play(without(fighter, 'navia-legion'))],
            ['noMist', play(without(fighter, 'navia-mist'))],
          ]) {
            runs[name][0] += score;
            runs[name][1] += 1;
          }
          const cell = byMoc.get(band) ?? [0, 0];
          cell[0] += plain;
          cell[1] += 1;
          byMoc.set(band, cell);
        }
      }
      const rate = ([won, all]) => pct(won, all);
      lines.push(`  Król Nawii od nowa: jak w grze ${rate(runs.game)}; z HP rywala (upiory też) ${rate(runs.sameHp)}; bez Legionu Nawii ${rate(runs.noLegion)}; bez Mgły Nawii ${rate(runs.noMist)}; według Mocy: ${[...byMoc].map(([band, cell]) => `${band} ${rate(cell)} (${cell[1]})`).join(', ')}`);
      for (const legion of LEGIONS) {
        const own = { game: [0, 0], sameHp: [0, 0] };
        const mocCells = new Map();
        const hpCells = new Map();
        for (const [index, pair] of pairs.entries()) {
          const first = fighters.get(pair.a) === fighter;
          const rival = rivals[index];
          const scale = rivalHp[index] / mine.maxHp;
          const band = rivalMoc[index] >= moc * 1.1 ? 'Moc rywala wyższa' : rivalMoc[index] > moc * 0.9 ? 'Moc równa' : 'Moc rywala niższa';
          const hpBand = hpShare(mine.maxHp, rivalHp[index]);
          for (let seed = 0; seed < 6; seed++) {
            const tag = `diag:${index}:${seed}`;
            const play = (scaleMe) => (first ? duelOf(fighter, rival, tag, scaleMe, 1, legion.content) : 1 - duelOf(rival, fighter, tag, 1, scaleMe, legion.content));
            const plain = play(1);
            const even = play(scale);
            for (const [cell, score] of [
              [own.game, plain],
              [own.sameHp, even],
            ]) {
              cell[0] += score;
              cell[1] += 1;
            }
            for (const [map, name] of [
              [mocCells, band],
              [hpCells, hpBand],
            ]) {
              const cell = map.get(name) ?? [0, 0];
              cell[0] += plain;
              cell[1] += 1;
              map.set(name, cell);
            }
          }
        }
        lines.push(`  Legion ${legion.name}: jak w grze ${rate(own.game)}; z HP rywala ${rate(own.sameHp)}; według Mocy: ${[...mocCells].map(([name, cell]) => `${name} ${rate(cell)} (${cell[1]})`).join(', ')}; według HP rywala: ${[...hpCells].map(([name, cell]) => `${name} ${rate(cell)} (${cell[1]})`).join(', ')}`);
      }
    }
  }
  for (const line of sealed('diag', lines.join('\n'))) console.log(line);
}

// What each class's blow is made of, live and in the model of the same
// class, path and level (tools/difficulty-sim.mjs's realistic players,
// GEAR_SETS of them): the weapon's part of the blow base and the main stat's
// (balance.combat.statDamage), the stat's multiplier (damageScale), the
// average blow before skills, crits and traits, and HP and defences.
const pathOf = new Map();
for (const cls of content.classes) {
  content.skills
    .filter((skill) => skill.classId === cls.id)
    .forEach((skill, index) => {
      for (let form = content.evolutions.find((one) => one.classId === cls.id && !one.from && one.path === skill.id); form; form = engine.nextFormOf(form, content)) {
        pathOf.set(`${cls.id}|${form.id}`, index === 0 ? null : skill.id);
      }
    });
}
const models = new Map();
const modelOf = (character) => {
  const path = pathOf.get(formKey(character)) ?? null;
  const key = `${character.classId}:${character.level}:${path}`;
  if (!models.has(key)) models.set(key, Array.from({ length: GEAR_SETS }, (_, set) => playerOf('realistic', character.classId, character.level, content, set, path)));
  return models.get(key);
};
const PARTS = [
  ['hp', 'HP'],
  ['weapon', 'część broni'],
  ['stat', 'część statystyki'],
  ['mainStat', 'statystyka główna'],
  ['scale', 'mnożnik statystyki'],
  ['blow', 'cios'],
  ['armor', 'pancerz'],
  ['resist', 'odp. na magię'],
  ['dodge', 'unik'],
  ['crit', 'kryt.'],
  ['speed', 'szybkość'],
];
const partsOf = ({ character, equipped }) => {
  const one = engine.playerCombatant({ character, equipped, name: 'x' }, content);
  const key = engine.gearKey(character.classId, character.evolution, content);
  const weaponItem = engine.wornNow(equipped, character, content).find((item) => item.slot === 'weapon');
  const held = weaponItem ? engine.upgradedItem(weaponItem, content).damage : null;
  const share = engine.statDamageShare(character.level, content.balance);
  const perPoint = engine.statDamagePerPoint(character.level, content.classesById[character.classId]?.statDamage) * engine.statDamageOf(key, content);
  return {
    hp: one.maxHp,
    weapon: held ? (1 - share) * ((held.min + held.max) / 2) : 0,
    stat: share * (one.scalingValue ?? 0) * perPoint,
    mainStat: one.scalingValue ?? 0,
    scale: one.damageScale,
    blow: ((one.weapon.min + one.weapon.max) / 2) * one.damageScale,
    armor: one.armor,
    resist: one.magicResist,
    dodge: one.dodgeRating,
    crit: one.critRating,
    speed: one.speed,
  };
};
if (PROPOSAL) process.exit(0);
const groups = new Map();
for (const fighter of fighters.values()) {
  const live = partsOf(fighter);
  const model = modelOf(fighter.character).map(partsOf);
  for (const key of [fighter.character.classId, formKey(fighter.character)]) {
    const group = groups.get(key) ?? { n: 0, level: 0, classLevel: 0, live: {}, model: {}, skills: [0, 0], top: 0 };
    group.n += 1;
    group.level += fighter.character.level;
    group.classLevel += fighter.character.classLevel;
    // The levels of the form's two skills as shares of their top level, and
    // how many have both at the top.
    const form = fighter.character.evolution ? content.evolutionsById[fighter.character.evolution] : null;
    if (form) {
      const shares = form.skills.map((id) => {
        const skill = content.skillsById[id];
        return Math.min(1, (fighter.character.skills?.[id] ?? 0) / (skill?.maxLevel ?? 1));
      });
      shares.forEach((value, index) => (group.skills[index] += value));
      if (shares.every((value) => value >= 1)) group.top += 1;
    }
    for (const [part] of PARTS) {
      group.live[part] = (group.live[part] ?? 0) + live[part];
      group.model[part] = (group.model[part] ?? 0) + model.reduce((sum, one) => sum + one[part], 0) / model.length;
    }
    groups.set(key, group);
  }
}
const round = (value) => (Math.abs(value) >= 100 ? Math.round(value) : Math.abs(value) >= 10 ? value.toFixed(1) : value.toFixed(2));
const describe = (group) =>
  PARTS.map(([part, name]) => `${name} ${round(group.live[part] / group.n)} (model ${round(group.model[part] / group.n)}, ×${group.model[part] > 0 ? (group.live[part] / group.model[part]).toFixed(2) : '-'})`).join('; ');
console.log('\n=== Z czego jest cios: postacie Areny teraz a model tej samej klasy, ścieżki i poziomu (średnie) ===');
for (const id of classOrder) {
  const group = groups.get(id);
  if (group && group.n >= 3) console.log(`  ${className[id]} (${group.n} postaci, średni poziom ${Math.round(group.level / group.n)}): ${describe(group)}`);
}
console.log('Formy (od 3 postaci): średni poziom postaci i klasy, poziomy dwóch umiejętności formy jako część najwyższego, ile ma obie na najwyższym:');
for (const id of classOrder) {
  for (const [key, group] of groups) {
    if (!key.startsWith(`${id}|`) || group.n < 3) continue;
    const skills = group.skills.map((sum) => `${Math.round((100 * sum) / group.n)}%`).join(' i ');
    console.log(`  ${nameOf(...key.split('|'))} (${group.n}, poziom ${Math.round(group.level / group.n)}, klasa ${Math.round(group.classLevel / group.n)}, umiejętności ${skills}, obie na szczycie ${group.top}): ${describe(group)}`);
  }
}
