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
// Since 0.6.91 (#236, the author, 10.12.2026, of an Archer lost to a Licz:
// „Dlaczego Łucznika nie wzmacniasz tylko te klasy które sobie lepiej radzą
// do cholery”): the Archer by its level, what its lost duels are made of
// (how much of the rival's HP it takes, how much of its own it loses, how
// many the judge ends), and variants that strengthen the Archer at every
// level beside variants that take back 0.6.91's strengthening of the
// Kleryk and the mages and weaken the Licz.
// The repository is public: it prints only classes, forms, counts, shares
// and averages of groups of at least 3 characters, nothing of a player.
// Run by .github/workflows/arena-census.yml, or by hand with the variables.
//
//   node tools/arena-replay.mjs

import { loadData } from './validate-data.mjs';
import { GEAR_SETS, playerOf } from './difficulty-sim.mjs';
import * as engine from '../src/engine/index.js';

const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
if (!token || !account) {
  console.log('no Cloudflare token or account');
  process.exit(1);
}
const clean = (text) => String(text ?? '').replace(/[^\s@]+@[^\s@]+/g, '[e-mail]').replace(/\d{6,}/g, '[number]').slice(0, 600);
const cf = async (path, init = {}) => {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  return { status: response.status, answer: await response.json().catch(() => null) };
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

// The variants: each a change of a copy of the game's data.
const archerOf = (data) => data.classes.find((one) => one.id === 'archer');
const skillOf = (data, id) => data.evolutions.skills.find((one) => one.id === id);
const round4 = (value) => Math.round(value * 10000) / 10000;
// The class's statDamage curve times `times` from level `from` up.
const scaleCurve = (cls, times, from = 0) => {
  cls.statDamage = cls.statDamage.map(([level, value]) => [level, level >= from ? round4(value * times) : value]);
};
const scaleParams = (skill, keys, times) => {
  for (const key of keys) {
    const value = skill.params?.[key];
    if (Array.isArray(value)) skill.params[key] = value.map((one) => round4(one * times));
    else if (typeof value === 'number') skill.params[key] = round4(value * times);
  }
};
// What a skill's blows deal: its own, a single target's, a wound's, a
// chain's and a charge's.
const HITS = ['power', 'single', 'dotPower', 'chainPower', 'charge'];
const archerSkills = (data) => {
  const forms = new Set(data.evolutions.evolutions.filter((one) => one.classId === 'archer').map((one) => one.id));
  return data.evolutions.skills.filter((skill) => forms.has(skill.evolution));
};
// The Kleryk's and the mages' skills as they were before 0.6.91.
const BEFORE_091 = {
  'elemental-ray': { power: [0.3932, 0.9829] },
  blizzard: { power: [0.4496, 0.7993] },
  miracle: { hp: [0.25, 0.625] },
  'life-aura': { heal: [0.1098, 0.1757] },
  'holy-light': { power: [1.718, 2.454], single: [2.699, 3.927] },
  'winter-cloak': { partyShield: [0.16, 0.35] },
  destiny: { heal: [0.8558, 1.889] },
  'book-of-fate': { counter: [1.292, 2.842] },
};
// The Łowca line's summons as they were before 0.6.91 (1632 C made every
// summoner weaker).
const HUNTER_BEFORE_091 = {
  'wolf-call': { hp: [0.2869, 0.398] },
  'pack-leader': { turns: 7, hp: [0.4674, 0.6677] },
  'pack-chief': { hp: [0.4016, 0.7609] },
  'bear-call': { hp: [0.4539, 0.8561] },
  'white-pack': { turns: 7, hp: [0.1306, 0.2857] },
  'aurochs-call': { hp: [0.3531, 0.7806], power: [0.415, 0.9104] },
};
const setParams = (data, table) => {
  for (const [id, params] of Object.entries(table)) Object.assign(skillOf(data, id).params, params);
};
const lichWeaker = (data) => {
  scaleParams(skillOf(data, 'army-of-dead'), ['power', 'hp', 'dotPower'], 0.85);
  scaleParams(skillOf(data, 'death-touch'), ['power', 'dotPower', 'drain'], 0.85);
};
const VARIANTS = [
  ['gra teraz', () => {}],
  ['Kleryk i magowie jak przed 0.6.91', (data) => setParams(data, BEFORE_091)],
  ['Licz: Armia umarłych i Dotyk śmierci ×0,85', lichWeaker],
  ['Łucznik: +6% statDamage także od 250. poziomu', (data) => scaleCurve(archerOf(data), 1.06, 250)],
  ['Łucznik: statDamage ×1,15', (data) => scaleCurve(archerOf(data), 1.15)],
  ['Łucznik: ciosy umiejętności form ×1,2', (data) => archerSkills(data).forEach((skill) => scaleParams(skill, HITS, 1.2))],
  ['Łucznik: ciosy umiejętności form ×1,4', (data) => archerSkills(data).forEach((skill) => scaleParams(skill, HITS, 1.4))],
  ['Łowca: przywołańce jak przed 0.6.91', (data) => setParams(data, HUNTER_BEFORE_091)],
  [
    'Łucznik: HP za poziom klasy 4 → 5',
    (data) => {
      archerOf(data).perClassLevel.hp = 5;
    },
  ],
  [
    'Łucznik: statDamage ×1,15 i ciosy form ×1,2',
    (data) => {
      scaleCurve(archerOf(data), 1.15);
      archerSkills(data).forEach((skill) => scaleParams(skill, HITS, 1.2));
    },
  ],
  [
    'razem: Łucznik statDamage ×1,15 i ciosy ×1,2, Kleryk i magowie jak przed 0.6.91, Licz ×0,85',
    (data) => {
      scaleCurve(archerOf(data), 1.15);
      archerSkills(data).forEach((skill) => scaleParams(skill, HITS, 1.2));
      setParams(data, BEFORE_091);
      lichWeaker(data);
    },
  ],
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

// The pairs: those of the duels since 0.6.74, and each character against
// the 12 nearest by Arena Points of other accounts.
const SINCE = '2026-12-09T10:34:37Z';
const fought = (await sql('SELECT attacker_id AS a, defender_id AS d FROM arena_fights WHERE created_at >= ? AND fight IS NOT NULL', [Date.parse(SINCE)])).filter(
  (pair) => fighters.has(pair.a) && fighters.has(pair.d),
);
const POOL = content.settlement.arena.rivals.pool;
const nearest = [];
for (const [id, fighter] of fighters) {
  const rivals = [...fighters]
    .filter(([other, one]) => other !== id && one.user !== fighter.user)
    .sort(([a, one], [b, two]) => Math.abs(one.rating - fighter.rating) - Math.abs(two.rating - fighter.rating) || a - b)
    .slice(0, POOL);
  for (const [other] of rivals) nearest.push({ a: id, d: other });
}
const SETS = [
  ['pary z pojedynków od 0.6.74', fought, 6],
  [`każdy z ${POOL} najbliższymi w Punktach Areny`, nearest, 2],
];
console.log(`${fought.length} par z pojedynków od 0.6.74 (po 6 walk) i ${nearest.length} par z najbliższymi w Punktach Areny (po 2 walki)`);

const formKey = (character) => `${character.classId}|${character.evolution ?? ''}`;
const bucketOf = (share) => (share < 0.3 ? 'poniżej 30%' : share < 0.5 ? '30–50%' : share < 0.7 ? '50–70%' : '70% i więcej');
// Level bands (the lowest level of each).
const BANDS = [0, 200, 250, 300];
const bandOf = (level) => BANDS.findLastIndex((least) => level >= least);
const bandName = (index) => (index === 0 ? `do ${BANDS[1] - 1}` : index === BANDS.length - 1 ? `${BANDS[index]}+` : `${BANDS[index]}–${BANDS[index + 1] - 1}`);
// Forms besides the Archer's watched in every variant.
const WATCHED = ['lich', 'navia-king', 'saint', 'archangel', 'prophet', 'seer', 'frost-monarch', 'archmage'];
for (const variant of VARIANTS) {
  console.log(`\n--- ${variant.name} ---`);
  const perCharacter = new Map();
  for (const [label, pairs, seeds] of SETS) {
    const tally = new Map();
    // The Archer's duels against each class: its score, how much of the
    // rival's HP it took and how much of its own it lost (dealt), the
    // judge's ends and the moves.
    const archer = new Map();
    const add = (key, score) => {
      const one = tally.get(key) ?? { n: 0, score: 0 };
      one.n += 1;
      one.score += score;
      tally.set(key, one);
    };
    for (const [index, pair] of pairs.entries()) {
      const attacker = fighters.get(pair.a);
      const defender = fighters.get(pair.d);
      for (let seed = 0; seed < seeds; seed++) {
        const duel = engine.arenaDuel({ attacker: { ...attacker, name: 'a' }, defender: { ...defender, name: 'd' }, seed: `replay:${index}:${seed}` }, variant.content, { record: false });
        const score = duel.result === 'win' ? 1 : duel.result === 'draw' ? 0.5 : 0;
        for (const [fighter, rival, mine, took, lost] of [
          [attacker, defender, score, duel.dealt.attacker, duel.dealt.defender],
          [defender, attacker, 1 - score, duel.dealt.defender, duel.dealt.attacker],
        ]) {
          add(fighter.character.classId, mine);
          add(formKey(fighter.character), mine);
          add(`${fighter.character.classId}>${rival.character.classId}`, mine);
          add(`${fighter.character.classId}@${bandOf(fighter.character.level)}`, mine);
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
    console.log(`  Łucznik przeciw: ${classOrder.map((id) => `${className[id]} ${share(`archer>${id}`)}`).join(', ')}`);
    const forms = [...tally].filter(([key, one]) => key.startsWith('archer|') && one.n >= 12).sort(([, a], [, b]) => b.score / b.n - a.score / a.n);
    console.log(`  formy Łucznika: ${forms.map(([key, one]) => `${nameOf(...key.split('|'))} ${pct(one.score, one.n)} (${one.n})`).join(', ') || '-'}`);
    const bands = (id) =>
      BANDS.map((_, band) => [band, tally.get(`${id}@${band}`)])
        .filter(([, one]) => one?.n)
        .map(([band, one]) => `${bandName(band)} ${pct(one.score, one.n)} (${one.n})`)
        .join(', ') || '-';
    for (const id of variant === VARIANTS[0] ? classOrder : ['archer']) console.log(`  ${className[id]} według poziomu: ${bands(id)}`);
    const watched = WATCHED.map((form) => [form, [...tally].find(([key]) => key.endsWith(`|${form}`))?.[1]])
      .filter(([, one]) => one?.n >= 12)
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
    if (variant === VARIANTS[0]) {
      const others = [...tally].filter(([key, one]) => key.includes('|') && !key.startsWith('archer|') && one.n >= 40).sort(([, a], [, b]) => b.score / b.n - a.score / a.n);
      console.log(`  inne formy (od 40 walk): ${others.map(([key, one]) => `${nameOf(...key.split('|'))} ${pct(one.score, one.n)}`).join(', ')}`);
    }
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
const groups = new Map();
for (const fighter of fighters.values()) {
  const live = partsOf(fighter);
  const model = modelOf(fighter.character).map(partsOf);
  for (const key of [fighter.character.classId, formKey(fighter.character)]) {
    const group = groups.get(key) ?? { n: 0, level: 0, live: {}, model: {} };
    group.n += 1;
    group.level += fighter.character.level;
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
console.log('Formy Łucznika (od 3 postaci):');
for (const [key, group] of groups) {
  if (key.startsWith('archer|') && group.n >= 3) console.log(`  ${nameOf(...key.split('|'))} (${group.n}): ${describe(group)}`);
}
