// @ts-check
// The variants of a proposal under review (tools/proposals/variants.json,
// #414), for tools/arena-replay.mjs and tools/arena-review.mjs: a list of
// { name, set }, where set maps a place in the game's data to the value it
// takes on top of the proposal: "skill:<id>.<param>" for a skill of a form
// or a class (its params; its "cooldown" and "once" are the skill's own;
// "pack.0.hp" reaches into a pack), "trait:<form>.<param>" for a form's
// trait, "form:<form>.<key>" and "class:<class>.<key>" for a form's or a
// class's own value (its "growth": the stats a class level gives), and a
// plain path ("balance.combat.reflectCap") for the rest; null drops the
// value.

import { readFileSync } from 'node:fs';

/** @param {any} data @param {string} path @param {any} value */
export function put(data, path, value) {
  const [head, ...rest] = path.split('.');
  let target = data;
  let keys = [head, ...rest];
  if (head.startsWith('skill:')) {
    const id = head.slice('skill:'.length);
    const skill = data.evolutions.skills.find((/** @type {any} */ one) => one.id === id) ?? data.skills.find((/** @type {any} */ one) => one.id === id);
    if (!skill) throw new Error(`variants.json: no skill ${id}`);
    target = ['cooldown', 'once'].includes(rest[0]) ? skill : (skill.params ??= {});
    keys = rest;
  } else if (head.startsWith('trait:')) {
    const form = data.evolutions.evolutions.find((/** @type {any} */ one) => one.id === head.slice('trait:'.length));
    if (!form?.trait) throw new Error(`variants.json: no trait in ${path}`);
    target = form.trait.params ??= {};
    keys = rest;
  } else if (head.startsWith('form:') || head.startsWith('class:')) {
    const [kind, id] = head.split(':');
    target = (kind === 'form' ? data.evolutions.evolutions : data.classes).find((/** @type {any} */ one) => one.id === id);
    if (!target) throw new Error(`variants.json: no ${head}`);
    keys = rest;
  }
  for (const key of keys.slice(0, -1)) {
    if (target?.[key] === undefined) throw new Error(`variants.json: no ${path}`);
    target = target[key];
  }
  if (value === null) delete target[keys.at(-1)];
  else target[keys.at(-1)] = value;
}

/** @returns {{ name: string, change: (data: any) => void }[]} */
export function proposalVariants() {
  let listed = [];
  try {
    listed = JSON.parse(readFileSync(new URL('./proposals/variants.json', import.meta.url), 'utf8'));
  } catch {
    listed = [];
  }
  return listed.map((/** @type {{ name: string, set: Record<string, any> }} */ { name, set }) => ({
    name,
    change: (/** @type {any} */ data) => {
      for (const [path, value] of Object.entries(set)) put(data, path, value);
    },
  }));
}
