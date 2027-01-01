// @ts-check
// The gear and build of a character by its evolution line (988, the author
// 15.11.2026: „Licz i Nekromanta nagle powinien bronie magów typu kostury
// używać… pełne skalowanie od Intelektu tak jakby się inną klasą stawał”):
// a form of an evolution line may take another class's weapons and
// off-hands (evolutions.json `gear`), have its class's weapons hit with
// another stat (`scaling`) and spread the points of "Rozdaj według klasy"
// its own way (`autoPoints`); its next forms keep what it changed unless
// they change it again.

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */

// What a form changes (988): the fields of evolutions.json that make it
// another class's kind. Not `weaponDamage` (weaponShareOf): since 2.12.2026
// forms that only hit weaker with their class's own gear (every form with
// summons) keep their class's key, so what they find and wear goes as it did.
const CHANGES = ['gear', 'scaling', 'as', 'autoPoints'];

// The key of a character's gear and build: its class's id, or `class:form`
// (its own form) when a form of its line changes them. What a character can
// use, the gear it finds, its weapon's stat and damage, its stats and its
// points' spread all go by it.
/**
 * @param {string} classId
 * @param {string | null | undefined} evolutionId
 * @param {Content} content
 * @returns {string}
 */
export function gearKey(classId, evolutionId, content) {
  const own = evolutionId ? (content.evolutionsById?.[evolutionId] ?? null) : null;
  let form = own;
  while (form && !CHANGES.some((field) => form[field] !== undefined)) form = form.from ? (content.evolutionsById[form.from] ?? null) : null;
  return form && own ? `${classId}:${own.id}` : classId;
}

// A field of a gear key's form, else of the forms before it in its line
// (the next forms keep what a form changed unless they change it again).
/**
 * @param {string} key
 * @param {string} field
 * @param {Content} content
 * @returns {any}
 */
function fieldOf(key, field, content) {
  const formId = key.split(':')[1];
  let form = formId ? (content.evolutionsById[formId] ?? null) : null;
  while (form) {
    if (form[field] !== undefined) return form[field];
    form = form.from ? (content.evolutionsById[form.from] ?? null) : null;
  }
  return undefined;
}

// The class of a gear key.
/**
 * @param {string} key
 * @returns {string}
 */
export const keyClass = (key) => key.split(':')[0];

// The weapons, off-hands and armour (by family) of a gear key: its class's,
// with its line's own.
/**
 * @param {string} key
 * @param {Content} content
 * @returns {{ weapons: string[], offhands: string[], armor: string[] }}
 */
export function gearLists(key, content) {
  const cls = content.classesById[keyClass(key)];
  const gear = fieldOf(key, 'gear', content);
  return { weapons: gear?.weapons ?? cls.weapons, offhands: gear?.offhands ?? cls.offhands, armor: gear?.armor ?? cls.armor };
}

// The Tier I item of a slot for a gear key: the first of the kinds it wears
// there, or of the slot where every class wears one kind (gloves, boots, the
// jewellery). For a picture that stands for the slot whatever the character
// wears (the author, 22.12.2026, on the Targowisko: „zamiast ikony z
// ekwipunku powinny jawić się jakieś ustandaryzowane wybrane pod daną klasę,
// najlepiej Tier I danej klasy, bo jak talizman niezałożony na przykład to
// się świeci puste miejsce”).
/**
 * @param {string} slotId
 * @param {string} key
 * @param {Content} content
 * @returns {string | null}
 */
export function firstBase(slotId, key, content) {
  const first = /** @type {Record<string, any>[]} */ (Object.values(content.basesById)).filter((base) => base.slot === slotId && !base.family);
  const worn = Object.values(gearLists(key, content)).flat();
  return worn.find((id) => first.some((base) => base.id === id)) ?? first[0]?.id ?? null;
}

// Whether a gear key fights with a magic weapon (a kostur, a kropidło), whose
// blows are spells: the Mag and the Kleryk, but not the Wielki Inkwizytor's
// line with its swords, and the Nekromanta's line with the Mag's kostury.
/**
 * @param {string} key
 * @param {Content} content
 * @returns {boolean}
 */
export const magicArmed = (key, content) => content.basesById?.[gearLists(key, content).weapons[0]]?.category === 'magical';

// Who wears a kind of gear (a base's family) beside the classes whose own
// gear it is, for the cards (the author, 15.11.2026: „niech Nekromanta czy
// jego dalsze ewolucje mogą nosić tylko to co Mag za broń i w ogóle tak
// logicznie to przemyśl żeby sie zgadzalo wszystko u każdej ewolucji i
// klasy”): `forms`, the forms that take it with their line's own gear (the
// Mag's kostury and fokusy for the Nekromanta and the Licz), and `without`,
// the forms of the classes whose gear it is that no longer wear it (the
// Cień's sztylety and mizerykordie, not theirs); in the evolutions' order.
/** @type {WeakMap<Content, Map<string, { forms: string[], without: string[] }>>} */
const wearersCache = new WeakMap();
/**
 * @param {string} family
 * @param {Content} content
 * @returns {{ forms: string[], without: string[] }}
 */
export function gearWearers(family, content) {
  let known = wearersCache.get(content);
  if (!known) wearersCache.set(content, (known = new Map()));
  const cached = known.get(family);
  if (cached) return cached;
  /** @param {{ weapons: string[], offhands: string[], armor: string[] }} lists */
  const has = (lists) => lists.weapons.includes(family) || lists.offhands.includes(family) || lists.armor.includes(family);
  /** @type {{ forms: string[], without: string[] }} */
  const found = { forms: [], without: [] };
  for (const form of content.evolutions ?? []) {
    const key = gearKey(form.classId, form.id, content);
    if (key === form.classId) continue;
    const own = has(gearLists(key, content));
    const theirs = has(gearLists(form.classId, content));
    if (own && !theirs) found.forms.push(form.id);
    if (theirs && !own) found.without.push(form.id);
  }
  known.set(family, found);
  return found;
}

// The spread of "Rozdaj według klasy" of a gear key: its line's own, else
// its class's.
/**
 * @param {string} key
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export const autoPointsOf = (key, content) => fieldOf(key, 'autoPoints', content) ?? content.classesById[keyClass(key)]?.autoPoints ?? {};

// What „Rozdaj według klasy” gives a character: the spread of its gear key.
// The tables of the statistics (stat-gives.js) are set so that it is near
// the best one at every level (test/stat-sense.test.js).
/**
 * @param {{ classId: string, evolution?: string | null }} character
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export const pointSpreadOf = (character, content) => autoPointsOf(gearKey(character.classId, character.evolution, content), content);

// The stat the weapons of a gear key hit with instead of their own, or null.
/**
 * @param {string} key
 * @param {Content} content
 * @returns {string | null}
 */
export const weaponScalingOf = (key, content) => fieldOf(key, 'scaling', content) ?? null;

// The stats a gear key counts as others (`as`: { dexterity: 'intellect' }:
// every point of Zręczność is one of Intelekt), or none.
/**
 * @param {string} key
 * @param {Content} content
 * @returns {Record<string, string>}
 */
export const statAsOf = (key, content) => fieldOf(key, 'as', content) ?? {};

// Whether a form summons with HP from its maximum mana (#506: the
// Arkanista's Żywiołak, the Stwórca Żywiołów's and the Druid line's summons),
// so that Mądrość, which gives the mana, gives its summons their HP. A form
// has its own two skills only (skillsView in skills.js), so its own count.
/**
 * @param {string | null | undefined} formId
 * @param {Content} content
 * @returns {boolean}
 */
export const summonsFromMana = (formId, content) =>
  Boolean(formId) && (content.evolutionSkills ?? []).some((/** @type {Record<string, any>} */ skill) => skill.evolution === formId && skill.params?.hpFrom === 'mana');

// A gear key's spread of points (autoPointsOf) with each stat it counts as
// another (`as`) weighed as that one: every point of the Nekromanta's
// Zręczność is one of its Intelekt, so an item's or an affix's Zręczność is
// worth as much to it as Intelekt (the author, 17.11.2026, of the
// Zaklinaczka's hints: „Zręczność liczy jako Intelekt przecież”). For a form
// whose summons take their HP from its mana (`formId`, summonsFromMana),
// Mądrość weighs at least half of its most important stat, so the hints
// count it as important and never tell it to reforge Mądrość (the author,
// 19.12.2026, of a Druid: „mądrość daje maks mane a to wpływa na HP
// przywołańców - także dziwne, że warto zakląć mądrość”).
/**
 * @param {string} key
 * @param {Content} content
 * @param {string | null} [formId]
 * @returns {Record<string, number>}
 */
export function statWeightsOf(key, content, formId = null) {
  /** @type {Record<string, number>} */
  const weights = { ...autoPointsOf(key, content) };
  // What the advice puts any points in is the character's own: at least half
  // as important as the most important one (a form that lives by damage puts
  // two of ten in Witalność, and a point of it still gives over a half).
  const top = Math.max(0, ...Object.values(weights));
  for (const stat of Object.keys(weights)) if (weights[stat] > 0) weights[stat] = Math.max(weights[stat], top / 2);
  for (const [from, to] of Object.entries(statAsOf(key, content))) weights[from] = Math.max(weights[from] ?? 0, weights[to] ?? 0);
  // By the statistics' rule a stat the class or the form grows by itself is
  // its own even where its suggested spread leaves it out (a Mag's Mądrość,
  // which strengthens its blows, heals and shields): at least half as
  // important as the most important one.
  const grown = content.balance.statRule ? Object.keys((content.evolutionsById?.[formId ?? key] ?? content.classesById[key])?.growth ?? {}) : [];
  for (const stat of grown) weights[stat] = Math.max(weights[stat] ?? 0, Math.max(0, ...Object.values(weights)) / 2);
  if (summonsFromMana(formId, content)) weights.wisdom = Math.max(weights.wisdom ?? 0, Math.max(0, ...Object.values(weights)) / 2);
  return weights;
}

// The element a gear key's weapons hit in when they have none of their own
// (gear.element: the Wielki Inkwizytor's swords and axes hit with Sakrum,
// as its kropidła did, for its Żarliwość), or null.
/**
 * @param {string} key
 * @param {Content} content
 * @returns {string | null}
 */
export const gearElementOf = (key, content) => fieldOf(key, 'gear', content)?.element ?? null;

// How much a point of a gear key's main stat gives to its blow base, as a
// share of its class's (`statDamage`, balance.combat.statDamage: the
// Strzelec Burzy's and the Łowca's lines count two stats as one and so have
// more of it than the Snajper's with the same gear, the Wielki Inkwizytor's
// line less than the Kleryk's main line), 1 for a class's own.
/**
 * @param {string} key
 * @param {Content} content
 * @returns {number}
 */
export const statDamageOf = (key, content) => fieldOf(key, 'statDamage', content) ?? 1;

// The share of their damage a form's weapons hit with (`weaponDamage`: the
// Nekromanta's kostury hit by 0.8 of a Mag's, as it keeps a Cień's speed,
// dodge and HP; since 2.12.2026 every form with summons hits weaker itself,
// as its strength comes from its summons), its own or its line's before it,
// 1 for none. By the form, not the gear key: such a form may keep its
// class's gear and key.
/**
 * @param {string | null | undefined} evolutionId
 * @param {Content} content
 * @returns {number}
 */
export function weaponShareOf(evolutionId, content) {
  let form = evolutionId ? (content.evolutionsById?.[evolutionId] ?? null) : null;
  while (form) {
    if (form.weaponDamage !== undefined) return form.weaponDamage;
    form = form.from ? (content.evolutionsById[form.from] ?? null) : null;
  }
  return 1;
}
