// @ts-check
// The kinds of damage in a fight (#405; a player: „brakuje dokładnej
// informacji jakiego rodzaju obrażenia zadaje przeciwnik. Czy to są
// obrażenia od jakiegoś żywiołu czy zwykłe. Ułatwi to dobór odporności.”).
// A blow's kind as a fight's log names it (`of` on its events, combat.js):
// 'physical', the element of a spell, the elements of one split between
// several (Promień Żywiołów), or 'magical' for a spell of none.

/** @typedef {string | string[]} DamageKind */

/**
 * @param {string} category
 * @param {string | undefined} element
 * @param {string[] | undefined} [elements]
 * @returns {DamageKind}
 */
export const damageOf = (category, element, elements) => (category === 'physical' ? 'physical' : (elements ?? element ?? 'magical'));

// The elements a summoned Żywiołak strikes with, the one its foe is weakest
// to (ELEMENTAL in combat.js).
const ELEMENTAL = ['fire', 'frost', 'lightning'];

/**
 * What a character deals before a fight (#405: a rival on the Arena, as the
 * fight's log would name its blows), from its combatant (playerCombatant in
 * combatant.js): `kinds`, the kinds of its blows, its skills', its summons'
 * and its trait's lightning, in no order; `extra`, the element of its
 * enchanted weapon with the share of every blow it adds. Against a
 * character, who has no weak points, a blow that takes the element its
 * target is weakest to takes the first of its list (weakestOf in
 * combat.js). Effects over time are left out: no resistance weakens them.
 *
 * @param {Record<string, any>} unit
 * @returns {{ kinds: string[], extra: Record<string, number> }}
 */
export function dealtKinds(unit) {
  /** @type {Set<string>} */
  const kinds = new Set();
  const weapon = unit.weapon ?? {};
  const feat = unit.feat ?? null;
  const add = (/** @type {DamageKind} */ kind) => {
    for (const one of [kind].flat()) kinds.add(one);
  };
  // A blow as strike() in combat.js names it: Moc stworzenia (`weakestAll`)
  // turns a spell of its elements, a plain one and one of several into the
  // first of them; Pierwotna moc (`weakest`) a plain spell.
  const blow = (/** @type {string | undefined} */ category, /** @type {string | undefined} */ element, /** @type {string[] | undefined} */ elements, plain = false) => {
    const kind = category ?? weapon.category ?? 'physical';
    const maker = feat?.weakestAll && kind === 'magical' ? feat : null;
    if (maker && (plain || Boolean(elements) || maker.elements.includes(element))) {
      add(maker.elements[0]);
      return;
    }
    const chosen = element ?? (feat?.weakest && plain && kind === 'magical' ? feat.elements[0] : weapon.element);
    add(damageOf(kind, chosen, elements));
  };
  blow(weapon.category, undefined, undefined, true);
  for (const skill of unit.skills ?? []) {
    const p = skill.params ?? {};
    if (skill.kind === 'strike' || skill.kind === 'sweep' || skill.kind === 'whirl') {
      blow(p.category, p.element, typeof p.elements === 'string' ? p.elements.split(' ') : undefined);
    } else if (skill.kind === 'stance' && (p.cloud || p.orb || p.pet)) {
      blow(p.category, p.element, undefined);
    } else if (skill.kind === 'stance' && p.sign) {
      // Znak gromu: lightning on top of the party's blows.
      add('lightning');
    } else if (skill.kind === 'summon') {
      for (const member of p.pack ? p.pack.map((/** @type {Record<string, any>} */ one) => ({ ...p, ...one })) : [p]) {
        // A wolf, an ent, a bear or a skeleton strikes with its body; a
        // slime only poisons; the others strike with their own element or
        // the one their foe is weakest to.
        if (member.physical) add('physical');
        else if (!member.dotEffect) add(member.element ?? ELEMENTAL[0]);
      }
    }
  }
  // Naelektryzowane groty and the like: a spark of lightning on top of a blow.
  if (feat?.kind === 'charged') add(feat.element ?? 'lightning');
  // Leczenie razi (`aloneSmite`, combat.js smite): its healing strikes a foe
  // with sacred damage, in a duel at the share of the duels' rules.
  if (feat?.aloneSmite) add('sacred');
  const extra = weapon.imbue?.element ? { [weapon.imbue.element]: weapon.imbue.share } : {};
  return { kinds: [...kinds], extra };
}
