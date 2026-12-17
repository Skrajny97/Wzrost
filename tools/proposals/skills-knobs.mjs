// The numbers of the skills of the forms scaled by knobs (#414, the redesign
// of all the skills): used by tools/arena-review.mjs (TUNE=1) to tune the
// proposal's skills on the Arena's live characters, as the simulations of
// the redesign tuned them on model players. A skill's knobs are scales of
// three groups of its numbers: A (what a sweep gives every foe), B (what one
// foe takes, and what the side deals back or adds to its blows), C (what
// keeps its side standing), each [scale of the first level, of the top]; a
// Kleryk form's trait knob `trait:<form>` scales its Leczenie razi
// (aloneSmite). After the scales:
// - caps: no number that keeps a side standing grows past a sane top (a
//   heal of 80% of max HP…);
// - identity floors: each number keeps at its top at least what makes it
//   felt, and a share of the game's number before the redesign (`reference`);
// - the ladder: an evolution never weakens a skill (a grown skill, or a new
//   one in the place of the parent form's skill of the same kind, at least
//   as strong at its first level as its root at the top), and every number
//   grows by at least a tenth over the levels its form uses;
// - Leczenie razi never below the form it grew from.
//
//   apply(raw, knobs, reference) → { data, raised, grown }

const AREA = new Set(['chainPower', 'splash', 'cleave', 'perSoul']);
const SINGLE = new Set(['single', 'dotPower', 'executeBonus', 'familyBonus', 'counter', 'drain', 'damage', 'bonus', 'critBonus', 'chilledBonus', 'chorus', 'retort', 'reflect']);
const SUS = new Set(['heal', 'hot', 'partyHeal', 'partyShield', 'guard', 'lifesteal', 'hp', 'armor', 'evasion', 'reduction', 'dodge', 'wall', 'pool', 'resist', 'killHeal']);
const SMITE_CAP = 6;
const CAP = { heal: 0.8, hot: 0.2, partyHeal: 0.12, partyShield: 0.5, guard: 0.6, chorus: 1, lifesteal: 0.35, hp: 1.6, retort: 0.5, armor: 5, reflect: 0.6, evasion: 0.6, reduction: 0.75, dodge: 0.75, wall: 1.5, pool: 0.6, resist: 1.5, killHeal: 0.3, critBonus: 1.2, chilledBonus: 1.5 };
// A heal over turns (a regen stance's `heal`) is per turn.
const capOf = (skill, key) => (key === 'heal' && skill.params.regen ? 0.2 : CAP[key]);
export const groupOf = (skill, key) => (key === 'power' ? (skill.kind === 'sweep' ? 'A' : 'B') : AREA.has(key) ? 'A' : SINGLE.has(key) ? 'B' : SUS.has(key) ? 'C' : null);
const round4 = (x) => Number(x.toPrecision(4));
const scaledOne = (v, k, cap) => {
  if (typeof v !== 'number') return v;
  const s = v * k;
  return round4(cap !== undefined && s > cap ? Math.max(cap, v) : s);
};
// k: [scale of the first level, of the top]; a number without levels takes
// their geometric mean; a top never below the first level.
const scaled = (value, k, cap) => {
  const [lo, hi] = Array.isArray(k) ? k : [k, k];
  if (!Array.isArray(value)) return scaledOne(value, Math.sqrt(lo * hi), cap);
  const a = scaledOne(value[0], lo, cap);
  const b = scaledOne(value[1], hi, cap);
  return typeof a === 'number' && typeof b === 'number' && a > b ? [b, b] : [a, b];
};

// Identity floors: the least top a number may have, by kind.
const FLOOR_ABS = { heal: 0.15, regenHeal: 0.03, hot: 0.03, partyHeal: 0.02, partyShield: 0.1, hp: 0.15, packHp: 0.1, reduction: 0.2, wall: 0.3, reflect: 0.15, retort: 0.3, evasion: 0.1, dodge: 0.1, guard: 0.15, pool: 0.15, chorus: 0.15, lifesteal: 0.1, killHeal: 0.05, armor: 0.3, resist: 0.3, strikePower: 1, power: 0.2, single: 1 };
const DAMAGE = new Set(['power', 'single', 'dotPower', 'chainPower', 'splash', 'cleave', 'perSoul', 'executeBonus', 'familyBonus', 'counter', 'drain', 'damage', 'bonus', 'critBonus', 'chilledBonus']);
const LOWER_KEYS = new Set(['wisdomPerHp', 'taken', 'cooldown', 'mana', 'rageAt', 'manaShare', 'below']);
const topOf = (value) => (Array.isArray(value) ? value[1] : value);
const isNum = (value) => typeof value === 'number' || (Array.isArray(value) && value.length === 2 && value.every((one) => typeof one === 'number'));
function floorOf(skill, key, was, pack) {
  const regen = skill.kind === 'stance' || skill.params.regen;
  const abs = pack ? (key === 'hp' ? FLOOR_ABS.packHp : undefined) : key === 'heal' ? (regen ? FLOOR_ABS.regenHeal : FLOOR_ABS.heal) : key === 'power' ? (skill.kind === 'strike' ? FLOOR_ABS.strikePower : FLOOR_ABS.power) : FLOOR_ABS[key];
  let rel = 0;
  if (isNum(was)) {
    const top = topOf(was);
    if (DAMAGE.has(key)) rel = 0.4 * top;
    else if (SUS.has(key) || ['chorus', 'retort', 'reflect'].includes(key)) rel = 0.25 * Math.min(top, capOf(skill, key) ?? top);
  }
  return Math.max(abs ?? 0, rel);
}
const lift = (value, floor) => {
  if (!(floor > 0) || !isNum(value)) return value;
  if (!Array.isArray(value)) return value < floor ? round4(floor) : value;
  if (!(value[1] < floor)) return value;
  const f = floor / value[1];
  return [round4(value[0] * f), round4(floor)];
};
function floorAll(data, reference) {
  const headSkills = Object.fromEntries(reference.evolutions.skills.map((one) => [one.id, one]));
  for (const skill of data.evolutions.skills) {
    if (!skill.params) continue;
    const head = headSkills[skill.id]?.params ?? {};
    for (const [key, value] of Object.entries(skill.params)) {
      if (key === 'pack' && Array.isArray(value)) {
        skill.params.pack = value.map((one, index) => (one.hp === undefined ? one : { ...one, hp: lift(one.hp, floorOf(skill, 'hp', head.pack?.[index]?.hp, true)) }));
        continue;
      }
      if (LOWER_KEYS.has(key) || !isNum(value) || !groupOf(skill, key)) continue;
      skill.params[key] = lift(value, floorOf(skill, key, head[key], false));
    }
  }
}

// --- The ladder: an evolution never weakens a skill ---
const LOWER = new Set(['wisdomPerHp', 'taken', 'cooldown', 'mana', 'rageAt', 'manaShare']);
const SCALED = new Set(['power', 'single', 'dotPower', 'chainPower', 'splash', 'cleave', 'perSoul', 'executeBonus', 'familyBonus', 'counter', 'drain', 'damage', 'bonus', 'heal', 'hot', 'partyHeal', 'partyShield', 'guard', 'chorus', 'lifesteal', 'hp', 'retort', 'armor', 'reflect', 'evasion', 'reduction', 'dodge', 'wall', 'pool', 'resist', 'killHeal', 'critBonus', 'chilledBonus', 'eclipse', 'weaken', 'stunChance', 'slow', 'charge', 'root', 'sunder']);
const PACKED = new Set(['hp', 'power']);
// Counts (turns, blows) step by whole numbers: growth leaves them.
const DISCRETE = new Set(['turns', 'hits', 'count', 'ticks', 'dotTicks', 'spins', 'blows']);
// Ryk berserkera takes the place of Szał krwi (Krwawy szał) of the Barbarzyńca.
const REPLACES = { 'berserker-roar': 'blood-frenzy' };
const at = (value, share) => (Array.isArray(value) ? value[0] + (value[1] - value[0]) * share : value);
const numeric = (value) => typeof value === 'number' || (Array.isArray(value) && value.every((one) => typeof one === 'number'));
function context(data) {
  const evo = data.evolutions;
  const classSkills = data.skills.skills ?? data.skills;
  const tops = [20, evo.skillMaxLevel, evo.secondForms.skillMaxLevel, evo.thirdForms.skillMaxLevel, evo.fourthForms.skillMaxLevel, evo.fifthForms.skillMaxLevel];
  const formById = Object.fromEntries(evo.evolutions.map((one) => [one.id, one]));
  const stageOf = (formId) => {
    let stage = 1;
    for (let form = formById[formId]; form?.from && formById[form.from]; form = formById[form.from]) stage += 1;
    return stage;
  };
  const byId = Object.fromEntries([...classSkills.map((one) => [one.id, { skill: one, stage: 0 }]), ...evo.skills.map((one) => [one.id, { skill: one, stage: stageOf(one.evolution) }])]);
  return { evo, tops, byId };
}
// The summons one use calls: a pack's members (each the skill's numbers under
// its own), or the one summon.
const members = (p) => (Array.isArray(p.pack) ? p.pack.map((one) => ({ ...p, ...one })) : [p]);
// A number's effective value: a summon's hp and power for all it calls at
// once, power and dotPower times the blows a use gives (spins, blows), single
// times spins.
const effective = (skill, key, share) => {
  const p = skill.params ?? {};
  if (PACKED.has(key) && Array.isArray(p.pack)) {
    const all = members(p).filter((one) => numeric(one[key]));
    if (!all.length) return undefined;
    const sum = all.reduce((total, one) => total + at(one[key], share), 0);
    return key === 'power' ? sum * (p.spins ?? 1) * (p.blows ?? 1) : sum;
  }
  if (!numeric(p[key])) return undefined;
  const v = at(p[key], share);
  if (key === 'hp') return v * (p.count ?? 1);
  if (key === 'power' || key === 'dotPower') return v * (p.count ?? 1) * (p.spins ?? 1) * (p.blows ?? 1);
  if (key === 'single') return v * (p.spins ?? 1);
  return v;
};
// Up to four significant digits, never down.
const ceil4 = (x) => {
  if (!(x > 0)) return x;
  const step = 10 ** (Math.floor(Math.log10(x)) - 3);
  return Number((Math.ceil(x / step - 1e-9) * step).toPrecision(4));
};
const times = (value, r) => (Array.isArray(value) ? value.map((v) => ceil4(v * r)) : ceil4(value * r));
// Raises every place a key lives in (the skill's own number and a pack
// member's own) by r.
function raise(skill, key, r) {
  const p = skill.params;
  if (numeric(p[key])) p[key] = times(p[key], r);
  if (PACKED.has(key) && Array.isArray(p.pack)) p.pack = p.pack.map((one) => (numeric(one[key]) ? { ...one, [key]: times(one[key], r) } : one));
}
const keysOf = (skill) => {
  const p = skill.params ?? {};
  const keys = new Set(Object.keys(p));
  if (Array.isArray(p.pack)) for (const one of p.pack) for (const key of Object.keys(one)) if (PACKED.has(key)) keys.add(key);
  return [...keys];
};
// The new skills that take the place of a parent form's skill of the same
// kind: { newId: replacedId }, with REPLACES.
function replacementsOf(data) {
  const evo = data.evolutions;
  const byId = Object.fromEntries(evo.skills.map((one) => [one.id, one]));
  const forms = Object.fromEntries(evo.evolutions.map((one) => [one.id, one]));
  const out = {};
  for (const form of evo.evolutions) {
    const parent = form.from ? forms[form.from] : null;
    if (!parent) continue;
    const grownFrom = form.skills.map((id) => byId[id]?.from).filter(Boolean);
    form.skills.forEach((id, index) => {
      const skill = byId[id];
      if (!skill || skill.from) return;
      const rest = parent.skills.filter((one) => !grownFrom.includes(one));
      const stand = rest.length === 1 ? rest[0] : parent.skills[index];
      if (stand && byId[stand]?.kind === skill.kind) out[id] = stand;
    });
  }
  return { ...out, ...REPLACES };
}
function ladderFloors(data, base, reference) {
  const now = context(data);
  const bases = [context(base), context(reference)];
  const raised = [];
  const places = replacementsOf(data);
  const rootOf = (skill) => skill.from ?? places[skill.id];
  const order = Object.values(now.byId).filter((one) => one.stage > 0 && rootOf(one.skill)).sort((a, b) => a.stage - b.stage);
  for (const { skill, stage } of order) {
    const rootId = rootOf(skill);
    const root = now.byId[rootId]?.skill;
    if (!root) continue;
    const replaced = !skill.from;
    const entry = (now.tops[stage - 1] - 1) / (now.tops[stage] - 1);
    for (const key of keysOf(skill)) {
      if (!SCALED.has(key) || LOWER.has(key)) continue;
      const top = effective(root, key, 1);
      const mine = effective(skill, key, entry);
      if (top === undefined || mine === undefined || !(mine > 0)) continue;
      // Left alone where both the base and the reference had it weaker (an
      // accepted swap); a skill missing from one of them counts as weaker
      // there only if it is missing from both.
      const weaker = (was) => {
        const baseSkill = was.byId[skill.id]?.skill;
        const baseRoot = was.byId[rootId]?.skill;
        if (!baseSkill || !baseRoot) return null;
        const baseTop = effective(baseRoot, key, 1);
        const baseMine = effective(baseSkill, key, entry);
        return baseTop !== undefined && baseMine !== undefined && baseMine < baseTop * 0.9995;
      };
      const verdicts = bases.map(weaker).filter((one) => one !== null);
      if (!replaced && verdicts.length && verdicts.every(Boolean)) continue;
      const floor = top;
      if (mine >= floor - 1e-12) continue;
      raise(skill, key, floor / mine);
      for (let guard = 0; guard < 4 && effective(skill, key, entry) < floor - 1e-12; guard++) raise(skill, key, 1.0002);
      raised.push(`${skill.id}.${key} ×${(floor / mine).toFixed(3)}`);
    }
  }
  return raised;
}
// Every number of a form's skill grows by at least `min` over the levels the
// form uses, its number at the first of them kept; a pack member's too.
function growth(data, min = 1.1) {
  const now = context(data);
  const grown = [];
  const fix = (value, entry, key) => {
    if (LOWER.has(key) || DISCRETE.has(key)) return null;
    if (!Array.isArray(value) || value.length !== 2 || !value.every((one) => typeof one === 'number') || !(value[1] > 0)) return null;
    const first = at(value, entry);
    if (!(first > 0) || value[1] >= first * min * 0.9999) return null;
    const hi = ceil4(first * min);
    const lo = Number(((first - hi * entry) / (1 - entry)).toPrecision(4));
    return [lo, hi];
  };
  for (const { skill, stage } of Object.values(now.byId)) {
    if (stage < 1 || !skill.params) continue;
    const entry = (now.tops[stage - 1] - 1) / (now.tops[stage] - 1);
    for (const [key, value] of Object.entries(skill.params)) {
      const next = fix(value, entry, key);
      if (next) {
        skill.params[key] = next;
        grown.push(`${skill.id}.${key}`);
      }
    }
    if (Array.isArray(skill.params.pack)) {
      skill.params.pack = skill.params.pack.map((one, index) => {
        const copy = { ...one };
        for (const key of Object.keys(copy)) {
          const next = fix(copy[key], entry, key);
          if (next) {
            copy[key] = next;
            grown.push(`${skill.id}.pack.${index}.${key}`);
          }
        }
        return copy;
      });
    }
  }
  return grown;
}
// Floors and growth until neither moves a number.
function settle(data, base, reference) {
  const raised = [];
  const grown = new Set();
  for (let pass = 0; pass < 8; pass++) {
    const r = ladderFloors(data, base, reference);
    const g = growth(data);
    raised.push(...r);
    for (const one of g) grown.add(one);
    if (!r.length && !g.length) break;
  }
  return { raised, grown: [...grown] };
}

export function apply(raw, knobs, reference) {
  const data = structuredClone(raw);
  for (const skill of data.evolutions.skills) {
    const ks = knobs[skill.id];
    if (!ks || !skill.params) continue;
    for (const [key, value] of Object.entries(skill.params)) {
      const g = groupOf(skill, key);
      if (g && ks[g]) skill.params[key] = scaled(value, ks[g], capOf(skill, key));
      if (key === 'pack' && Array.isArray(value)) skill.params.pack = value.map((one) => ({ ...one, ...(one.hp !== undefined && { hp: scaled(one.hp, ks.C ?? [1, 1], CAP.hp) }), ...(one.power !== undefined && { power: scaled(one.power, ks.B ?? [1, 1], undefined) }) }));
    }
  }
  floorAll(data, reference);
  const { raised, grown } = settle(data, raw, reference);
  // Leczenie razi: scaled by the form's trait knob, capped, then never below
  // the form it grew from.
  const forms = Object.fromEntries(data.evolutions.evolutions.map((one) => [one.id, one]));
  const stageOf = (id) => {
    let s = 1;
    for (let f = forms[id]; f?.from && forms[f.from]; f = forms[f.from]) s += 1;
    return s;
  };
  for (const form of Object.values(forms)) {
    const p = form.trait?.params;
    const ks = knobs[`trait:${form.id}`];
    if (p?.aloneSmite !== undefined && ks?.B) p.aloneSmite = round4(Math.min(SMITE_CAP, p.aloneSmite * Math.sqrt(ks.B[0] * ks.B[1])));
  }
  for (const form of Object.values(forms).sort((a, b) => stageOf(a.id) - stageOf(b.id))) {
    const p = form.trait?.params;
    const was = forms[form.from]?.trait?.params?.aloneSmite;
    if (p?.aloneSmite !== undefined && was !== undefined && p.aloneSmite < was) {
      raised.push(`trait:${form.id}.aloneSmite ×${(was / p.aloneSmite).toFixed(3)}`);
      p.aloneSmite = was;
    }
  }
  return { data, raised, grown };
}
