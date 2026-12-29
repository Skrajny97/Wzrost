// @ts-check
// The Stajnia in the Osada (data/settlement.json, `stable`; the author's
// 327 A: "postawimy Stajnie w Osadzie, gdzie możliwy będzie zakup
// Wierzchowców na stałe pozwalający przyspieszyć wyprawy"). The koniuszy
// sells mounts for good, each from a level of the character's: a higher
// stage takes the place of the lower, and any higher stage may be bought
// at once, without the ones below it (the author, 2.12.2026: „zwiększ po
// prostu cenę najdroższego konia i średniego i pozwól kupować z pominięciem
// poprzedniego etapu”), for its price less that of the mount the character
// has (mountPrice). A mount shortens
// the wait for the end of every exploration of the character's own, by its
// `shorter` share: an hour with the first (5%) takes 57 minutes. Only the
// wait: the exploration's fights, rewards, XP and minutes stay those of the
// length chosen (hunts.js on the server sets its end with huntWait).
// The relation with the koniuszy strengthens the mount (the author,
// 16.12.2026, #394: „Niech zwiększanie relacji z Mirosławem - koniuszym w
// Stajni wzmacnia naszego wierzchowca i daje dodatkowy 1% skrócenia
// wyprawy za każdy stopień relacji.”): each standing above the first adds
// `relationShorter` to the share of the mount the character has, so a Kuc
// with Mirosław a Przyjaciel shortens by 9% (relationShare). Without a
// mount it adds nothing.
//
// Above the last of them stands one more, of three kinds (`kinds`; the
// author, 29.12.2026: „wybrać swój rodzaj konia można tylko raz, nie można
// nimi żonglować i używać każdego w odpowiednim czasie. Jeden wybór”). The
// character chooses one once and for good, for its price less that of the
// mount it has, and the others are never for sale to it again (mountBlock).
// Each shortens the wait as the best of those below it does, the relation's
// share with it, and gives something of its own besides:
//   - `damage` and `taken`: so much more damage from the character, and so
//     much less taken by it, in every fight of the explorations it sets out
//     on (mountRiding, playerCombatant and combat.js);
//   - `work`: so much shorter is every work of its professions, its
//     Awatary's too (workHaste in guild-lab.js on the server).
//
// Stored state: the stage of the mount in the character's Osada (`mount`:
// 1 for the first, none before one is bought); the relation with the
// koniuszy is kept with the others (`relations`, settlement.js). Each kind
// has a number of its own after the last stage (4, 5 and 6), by its place in
// the data, so that order never changes. The game of before knew three stages
// and reads each of those as the third (mountStage), so nobody loses a mount
// while two versions of the game answer side by side.

import { standingOf } from './settlement.js';
import { reached } from './unlocks.js';

/** @typedef {{ id: string, name: string, level: number, before?: number, gold: number, shorter: number, damage?: number, taken?: number, work?: number }} Mount */
/** @typedef {{ settlement?: { stable?: { mounts?: readonly Mount[], kinds?: readonly Mount[], resident?: string, relationShorter?: number }, standings?: readonly { points: number }[] } }} StableContent */

// The stages of the mounts in the data, the first at index 0, and after them
// the kinds of the last one.
/**
 * @param {StableContent} content
 * @returns {readonly Mount[]}
 */
const mountsOf = (content) => [...(content.settlement?.stable?.mounts ?? []), ...(content.settlement?.stable?.kinds ?? [])];

// Whether the mount of `stage` is one of the kinds to choose from but once.
/**
 * @param {number} stage
 * @param {StableContent} content
 * @returns {boolean}
 */
export const isKind = (stage, content) => stage > (content.settlement?.stable?.mounts ?? []).length;

// The stage of the mount in the character's Osada as stored: 0 without
// one, and never above the last stage the data has.
/**
 * @param {{ mount?: unknown } | null | undefined} stored
 * @param {StableContent} content
 * @returns {number}
 */
export function mountStage(stored, content) {
  const stage = stored?.mount;
  return typeof stage === 'number' && Number.isInteger(stage) && stage > 0 ? Math.min(stage, mountsOf(content).length) : 0;
}

// The mount of `stage` (1 for the first), or null for none.
/**
 * @param {number} stage
 * @param {StableContent} content
 * @returns {Mount | null}
 */
export const mountOf = (stage, content) => (Number.isInteger(stage) && stage > 0 ? (mountsOf(content)[stage - 1] ?? null) : null);

// A share to four places, so 0.05 and 0.03 make 0.08, not 0.08000000000000002.
/** @param {number} share */
const rounded = (share) => Math.round(share * 10000) / 10000;

// What a relation of `points` with the koniuszy adds to the share of a
// mount (#394): `relationShorter` for each standing above the first, so 1%
// at Znajomy and 4% at Przyjaciel; nothing where the data has none.
/**
 * @param {number} points
 * @param {StableContent} content
 * @returns {number}
 */
export function relationShare(points, content) {
  const step = content.settlement?.stable?.relationShorter ?? 0;
  return step > 0 ? rounded(step * standingOf(points, content).index) : 0;
}

// What the character's relation with the koniuszy, as stored in its Osada,
// adds to the share of its mount (relationShare): the same with any mount,
// and counted only with one (huntWait, mountView).
/**
 * @param {{ relations?: Record<string, number> } | null | undefined} stored
 * @param {StableContent} content
 * @returns {number}
 */
export function relationShorter(stored, content) {
  const resident = content.settlement?.stable?.resident;
  const points = resident ? stored?.relations?.[resident] : 0;
  return relationShare(typeof points === 'number' && points > 0 ? points : 0, content);
}

// How long the character waits for the end of an exploration of `minutes`
// with the mount of `stage`, in milliseconds, to the whole second: the full
// length without one (stage 0). `bonus`: what the relation with the
// koniuszy adds to the mount's share (relationShorter), with a mount only.
// `haste`: a Drużyna's boon from a party event (party-events.js), a share
// shorter still, as a mount's is: only the wait, never the minutes.
/**
 * @param {number} minutes
 * @param {number} stage
 * @param {StableContent} content
 * @param {number} [haste]
 * @param {number} [bonus]
 * @returns {number}
 */
export function huntWait(minutes, stage, content, haste = 0, bonus = 0) {
  const mount = mountOf(stage, content);
  const shorter = mount ? rounded(mount.shorter + bonus) : 0;
  return Math.round(minutes * 60 * (1 - shorter) * (1 - haste)) * 1000;
}

// The character's mount for the page: its stage, id (its pictures), name
// and whole share (`shorter`: its own and the relation's, as huntWait
// counts it), with the two parts apart when the relation adds any (`own`,
// `relation`), and what one of the kinds gives besides (`damage`, `taken`,
// `work`); or null.
/**
 * @param {{ mount?: unknown, relations?: Record<string, number> } | null | undefined} stored
 * @param {StableContent} content
 */
export function mountView(stored, content) {
  const stage = mountStage(stored, content);
  const mount = mountOf(stage, content);
  if (!mount) return null;
  const relation = relationShorter(stored, content);
  const { damage = 0, taken = 0, work = 0 } = mount;
  return {
    stage,
    id: mount.id,
    name: mount.name,
    shorter: rounded(mount.shorter + relation),
    ...(relation > 0 && { own: mount.shorter, relation }),
    ...(damage > 0 && { damage }),
    ...(taken > 0 && { taken }),
    ...(work > 0 && { work }),
  };
}

// What the character's mount (mountView) gives in the fights of an
// exploration, kept with it as it sets out and then on the character that
// fights (`riding`, playerCombatant); null for one that gives nothing there.
/**
 * @param {{ id: string, damage?: number, taken?: number } | null} mount
 * @returns {{ id: string, damage: number, taken: number } | null}
 */
export function mountRiding(mount) {
  const { damage = 0, taken = 0 } = mount ?? {};
  return mount && (damage > 0 || taken > 0) ? { id: mount.id, damage, taken } : null;
}

// The gold the mount of `stage` costs a character with the mount of
// `owned` (0 for none): its price less that of the one the koniuszy takes
// in part-payment. The prices in the data add up the stages below each
// (2 500, 32 500, 182 500), so a mount costs as much at once as it did
// bought stage by stage before, and nobody pays for a stage twice.
/**
 * @param {number} stage
 * @param {number} owned
 * @param {StableContent} content
 * @returns {number | null}
 */
export function mountPrice(stage, owned, content) {
  const mount = mountOf(stage, content);
  if (!mount) return null;
  return Math.max(0, mount.gold - (mountOf(owned, content)?.gold ?? 0));
}

// Why the character, with the mount of `owned` (0 for none), its `level`
// and `gold`, cannot buy the mount of `stage` now, as { code, message }, or
// null when it can: any stage above the one it has, from its level or as long
// as it has been open to the character (reached in unlocks.js), for its price
// (mountPrice). Of the kinds of the last one only the first it ever takes.
/**
 * @param {number} stage
 * @param {number} owned
 * @param {import('./unlocks.js').CharacterLevels & { gold: number }} character
 * @param {StableContent} content
 * @returns {{ code: string, message: string } | null}
 */
export function mountBlock(stage, owned, { gold, ...who }, content) {
  const mount = mountOf(stage, content);
  if (!mount) return { code: 'invalid_mount', message: 'Nie ma takiego wierzchowca.' };
  if (stage === owned) return { code: 'owned', message: 'Masz już tego wierzchowca.' };
  if (isKind(stage, content) && isKind(owned, content)) return { code: 'chosen', message: 'Swojego konia masz już na zawsze. Wybiera się go tylko raz.' };
  if (stage < owned) return { code: 'owned', message: 'Masz już lepszego wierzchowca.' };
  if (!reached(mount, who)) return { code: 'locked', message: `${mount.name}: od ${mount.level}. poziomu postaci.` };
  if (gold < (mountPrice(stage, owned, content) ?? Infinity)) return { code: 'not_enough_gold', message: 'Brakuje złota.' };
  return null;
}
