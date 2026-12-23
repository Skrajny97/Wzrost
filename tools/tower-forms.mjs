// The Wieża Solo climbed by the live game's characters in each form of their
// stage (#529, the author, 20.12.2026: „Władca Puszczy nisko wchodzi w Wieży
// w stosunku do reszty form/jest słaby gracz zgłasza”). The model players
// (tools/form-climbs.mjs) put the Władca Puszczy among the best of its
// stage (#526), so here the real characters: each one seen in the last 14
// days with an evolution, as each form of its class at its stage (the
// form's two skills at the levels its own two have, its points spread anew
// by the form's path, its items remade for the form's gear, as part 5 of
// tools/arena-review.mjs makes them), climbs the Wieża Solo as
// tools/form-climbs.mjs climbs it, without potions, blessings or trophies.
// For each class's stage with at least three characters: how many, their
// middle class level and, for each form, the middle highest floor and the
// middle of each one's floor in that form less its floor in its own form
// (spread so too); then each stage's forms of all classes by the floor won
// above the one of the class level (floor class level − 49). The repository
// is public, so it prints no name, no id and nothing of a player: only
// counts and middles of groups of three or more.
// Run by .github/workflows/game-census.yml, or by hand with the variables.
// TOWER_FORMS_CLASSES=archer limits the classes.
// With tools/tower-sweep.json (#544): each of its variants (a skill's
// numbers scaled, a form's trait numbers set) climbed again by the same
// characters in the forms it changes, beside the middle of their stage.
//
//   node tools/tower-forms.mjs

import * as engine from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';
import { givenPoints } from './given-points.mjs';
import { climb } from './form-climbs.mjs';
import { groupOf } from './proposals/skills-knobs.mjs';
import { readFileSync, existsSync } from 'node:fs';


const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
if (!token || !account) {
  console.log('no Cloudflare token or account');
  process.exit(1);
}
const clean = (text) => String(text ?? '').replace(/[^\s@]+@[^\s@]+/g, '[e-mail]').replace(/\d{6,}/g, '[number]').slice(0, 600);
const pct = (part, whole) => (whole ? `${((100 * part) / whole).toFixed(1)}%` : '-');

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
    return [];
  }
  return read.answer?.result?.[0]?.results ?? [];
};


const DAY = 24 * 3600 * 1000;
const now = Date.now();
const content = engine.buildContent(loadData());
const only = process.env.TOWER_FORMS_CLASSES ? process.env.TOWER_FORMS_CLASSES.split(',') : null;
const middle = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  const at = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[at] : (sorted[at - 1] + sorted[at]) / 2;
};
const signed = (value) => `${value >= 0 ? '+' : ''}${value}`;
const parse = (text, fallback) => {
  try {
    return JSON.parse(text ?? '') ?? fallback;
  } catch {
    return fallback;
  }
};
const statPoints = (stored) => Object.fromEntries(Object.entries(givenPoints(stored)).filter(([stat, value]) => Object.hasOwn(content.statsById, stat) && Number.isInteger(value)));
const coreOf = (text) => {
  const stored = parse(text, {});
  const absorbed = (Array.isArray(stored.absorbed) ? stored.absorbed : []).filter((artifact) => engine.knownArtifact(artifact, content));
  return absorbed.length > 0 ? { absorbed, gem: typeof stored.gem === 'string' ? stored.gem : null } : null;
};
const stageOf = (formId) => {
  let stage = 0;
  for (let form = content.evolutionsById[formId]; form; form = form.from ? content.evolutionsById[form.from] : null) stage += 1;
  return stage;
};
const firstOf = (formId) => {
  let form = content.evolutionsById[formId];
  while (form.from) form = content.evolutionsById[form.from];
  return form;
};
// The forms of a class at a stage, one for each path.
const formsAt = (classId, stage) =>
  content.evolutions
    .filter((one) => one.classId === classId && !one.from)
    .map((first) => {
      let form = first;
      for (let k = 1; k < stage && form; k++) form = content.evolutions.find((one) => one.from === form.id) ?? null;
      return form;
    })
    .filter(Boolean);
// The character in a form of its stage (part 5 of tools/arena-review.mjs).
const inForm = (climber, form) => {
  const own = content.evolutionsById[climber.character.evolution];
  const skills = Object.fromEntries(form.skills.map((id, k) => [id, climber.character.skills?.[own.skills[k]] ?? 0]));
  const character = { ...climber.character, evolution: form.id, skills, points: {} };
  character.points = engine.autoDistribute(character, content);
  const key = engine.gearKey(character.classId, form.id, content);
  return { character, equipped: climber.equipped.map((item) => engine.regearItem(item, key, content) ?? item) };
};

// The characters, each as the server makes it for a fight (engineCharacter
// in src/server/characters.js; the simplified mode's points too).
const rows = await sql(
  `SELECT c.id, c.class_id, c.level, c.xp, c.class_level, c.class_xp, c.points, c.bonus_points, c.position, c.appearance, c.skin,
     c.skills, c.evolution, c.professions, c.core, c.prefs
   FROM characters c WHERE c.role = 'player' AND c.seen_at > ? AND c.evolution IS NOT NULL`,
  [now - 14 * DAY],
);
const climbers = [];
const byId = new Map();
for (const row of rows) {
  if (!content.evolutionsById[row.evolution] || (only && !only.includes(row.class_id))) continue;
  const core = coreOf(row.core);
  const character = {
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
    evolution: row.evolution,
    professions: parse(row.professions, {}),
    ...(core && { core }),
  };
  if (parse(row.prefs, {}).simple === true) {
    character.simple = true;
    if (engine.freePoints(character, content) > 0) character.points = engine.autoDistribute(character, content);
  }
  // The id only joins the items to the character; never printed.
  const climber = { character, equipped: [] };
  byId.set(row.id, climber);
  climbers.push(climber);
}
const ids = [...byId.keys()];
for (let start = 0; start < ids.length; start += 50) {
  const batch = ids.slice(start, start + 50);
  const worn = await sql(`SELECT character_id AS c, id, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${batch.map(() => '?').join(', ')})`, batch);
  for (const item of worn) {
    const climber = byId.get(item.c);
    const data = parse(item.data, null);
    if (!climber || !data) continue;
    const key = engine.gearKey(climber.character.classId, climber.character.evolution, content);
    climber.equipped.push({ id: item.id, equippedSlot: item.slot, ...(engine.regearItem(data, key, content) ?? data) });
  }
}

const started = performance.now();
// class|stage → { n, classLevels, floors: form → [floor], gains: form → [floor less own], above: form → [floor above the class level's] }
const groups = new Map();
for (const [index, climber] of climbers.entries()) {
  const { classId, evolution, classLevel, level } = climber.character;
  const stage = stageOf(evolution);
  const key = `${classId}|${stage}`;
  const group = groups.get(key) ?? { classId, stage, n: 0, classLevels: [], floors: new Map(), gains: new Map(), above: new Map(), own: new Map() };
  groups.set(key, group);
  group.n += 1;
  group.classLevels.push(classLevel);
  const ownPath = firstOf(evolution).path;
  group.own.set(ownPath, (group.own.get(ownPath) ?? 0) + 1);
  const results = new Map();
  for (const form of formsAt(classId, stage)) {
    // A copy for each climb, as the game loads the character anew.
    const made = inForm(structuredClone(climber), form);
    results.set(form.id, climb(made, `t${index}`, level, content));
  }
  const ownFloor = results.get(evolution);
  for (const [formId, floor] of results) {
    for (const [map, value] of [
      [group.floors, floor],
      [group.gains, floor - ownFloor],
      [group.above, floor - (classLevel - (content.towers.firstFloorLevel - 1))],
    ]) {
      if (!map.has(formId)) map.set(formId, []);
      map.get(formId).push(value);
    }
  }
}
const name = (formId) => content.evolutionsById[formId].name;
const className = (classId) => content.classesById[classId].name;
console.log(`== Wieża Solo: postacie z ostatnich 14 dni w każdej formie swojego etapu (punkty rozdane według formy, przedmioty przerobione na formę, bez mikstur; ${((performance.now() - started) / 1000).toFixed(0)} s)`);
console.log('Klasa, etap (postaci, środkowy poziom klasy; wybrały): forma: środkowe najwyższe piętro (środek różnicy z własną formą tej samej postaci)');
let hidden = 0;
const sorted = [...groups.values()].sort((a, b) => a.classId.localeCompare(b.classId) || a.stage - b.stage);
for (const group of sorted) {
  if (group.n < 3) {
    hidden += group.n;
    continue;
  }
  const chose = [...group.own].map(([path, count]) => `${name(formsAt(group.classId, group.stage).find((form) => firstOf(form.id).path === path)?.id ?? '')} ${count}`).join(', ');
  const forms = [...group.floors.keys()].map((formId) => `${name(formId)} ${middle(group.floors.get(formId))} (${signed(middle(group.gains.get(formId)))})`).join('; ');
  console.log(`  ${className(group.classId)}, ${group.stage}. forma (postaci ${group.n}, poziom klasy ${middle(group.classLevels)}; wybrały: ${chose}): ${forms}`);
}
console.log(`  (etapy klas z mniej niż 3 postaciami: razem ${hidden} postaci, nie pokazane)`);
console.log('\nKażdy etap, formy wszystkich klas (etapy klas z co najmniej 3 postaciami): środkowe piętro ponad piętrem poziomu klasy');
for (const stage of [...new Set(sorted.map((group) => group.stage))].sort((a, b) => a - b)) {
  const lines = [];
  for (const group of sorted.filter((one) => one.stage === stage && one.n >= 3)) {
    for (const [formId, list] of group.above) lines.push([middle(list), `${name(formId)} ${signed(middle(list))}`]);
  }
  if (lines.length) console.log(`  ${stage}. forma: ${lines.sort((a, b) => b[0] - a[0]).map((one) => one[1]).join(', ')}`);
}

// The variants of tools/tower-sweep.json (#544, 3011 A): each one's forms
// climbed again by the same characters, the rest of the stage as above.
// A skill's edit scales its numbers of what it deals, gives or keeps
// (groupOf of tools/proposals/skills-knobs.mjs, and `extra`); a trait's
// edit sets its numbers.
const SWEEP = new URL('./tower-sweep.json', import.meta.url);
if (existsSync(SWEEP)) {
  const sweep = JSON.parse(readFileSync(SWEEP, 'utf8'));
  const extra = new Set(sweep.extra ?? []);
  const scaleOne = (value, factor) => (typeof value === 'number' ? Number((value * factor).toPrecision(4)) : value);
  const scaleOf = (skill, factor) => ({
    ...skill,
    params: Object.fromEntries(
      Object.entries(skill.params ?? {}).map(([key, value]) => {
        if (!(groupOf(skill, key) || extra.has(key))) return [key, value];
        return [key, Array.isArray(value) ? value.map((one) => scaleOne(one, factor)) : scaleOne(value, factor)];
      }),
    ),
  });
  const stageAbove = (stage) => {
    const all = new Map();
    for (const group of sorted.filter((one) => one.stage === stage && one.n >= 3)) for (const [formId, list] of group.above) all.set(formId, middle(list));
    return all;
  };
  console.log(`\n== Warianty (tools/tower-sweep.json): środkowe piętro ponad piętrem poziomu klasy, w nawiasie zmiana; środek etapu z wariantem`);
  for (const variant of sweep.variants ?? []) {
    const data = loadData();
    // `forms`: climbed again without a change, to check the sweep itself.
    const changed = new Set(variant.forms ?? []);
    for (const edit of variant.edits ?? []) {
      if (edit.skill) {
        data.evolutions.skills = data.evolutions.skills.map((skill) => (skill.id === edit.skill ? scaleOf(skill, edit.factor) : skill));
        const skill = data.evolutions.skills.find((one) => one.id === edit.skill);
        if (skill?.evolution) changed.add(skill.evolution);
      }
      if (edit.trait) {
        data.evolutions.evolutions = data.evolutions.evolutions.map((form) => (form.id === edit.trait ? { ...form, trait: { ...form.trait, params: { ...form.trait.params, ...edit.params } } } : form));
        changed.add(edit.trait);
      }
    }
    const tuned = engine.buildContent(data);
    const lines = [];
    let stageOfVariant = null;
    const above = new Map();
    for (const formId of changed) {
      const stage = stageOf(formId);
      stageOfVariant = stage;
      const classId = content.evolutionsById[formId].classId;
      const group = groups.get(`${classId}|${stage}`);
      if (!group || group.n < 3) {
        lines.push(`${name(formId)}: za mało postaci`);
        continue;
      }
      const list = [];
      for (const [index, climber] of climbers.entries()) {
        const { evolution, classLevel, level } = climber.character;
        if (climber.character.classId !== classId || stageOf(evolution) !== stage) continue;
        const made = inForm(structuredClone(climber), content.evolutionsById[formId]);
        list.push(climb(made, `t${index}`, level, tuned) - (classLevel - (content.towers.firstFloorLevel - 1)));
      }
      above.set(formId, middle(list));
      const was = middle(group.above.get(formId));
      lines.push(`${name(formId)} ${signed(middle(list))} (${signed(Number((middle(list) - was).toFixed(1)))})`);
    }
    if (stageOfVariant) {
      const all = stageAbove(stageOfVariant);
      for (const [formId, value] of above) all.set(formId, value);
      lines.push(`środek ${stageOfVariant}. form ${middle([...all.values()])}`);
    }
    console.log(`  ${variant.label}: ${lines.join('; ')}`);
  }
}
