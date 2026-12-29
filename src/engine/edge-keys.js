// @ts-check
// The keys to the gates of the Skraj Wszechświata (data/edge.json, keys; the author,
// 27.12.2026: „Strażnicy Bram przed potyczką będą wymagali danego klucza”, 29.12.2026:
// „trzeba zbudować ten moduł z kluczami do Skraju Wszechświata na 180 Poziomie Profesji. Na
// razie same klucze możemy zrobić w sumie”): one of each Profesja and the last one of the
// Kultywacja, each got once its level is reached. A level never falls, so a key is no thing
// kept anywhere: the levels tell it. The game speaks of the keys to nobody who has none (the
// author: „nie będą nigdzie pokazywane, tylko w plecaku, jak już ktoś pierwszy zdobędzie”).

import { say } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, name: string, description: string, of?: string }} Key */

/**
 * The level of its Profesja, or of the Kultywacja, that brings a key.
 * @param {string} id
 * @param {Content} content
 * @returns {number}
 */
export const keyLevel = (id, content) => (id === 'cultivation' ? content.edge.keys.cultivationLevel : content.edge.keys.professionLevel);

/**
 * The keys a character has, in their order.
 * @param {Record<string, number>} levels The levels of its Profesje and of its Kultywacja (`cultivation`).
 * @param {Content} content
 * @returns {Key[]}
 */
export const keysOf = (levels, content) => (content.edge?.keys?.list ?? []).filter((/** @type {Key} */ { id }) => (levels[id] ?? 0) >= keyLevel(id, content));

/**
 * A key as its card shows it: what it was got for, and that somewhere there is its gate.
 * @param {Key} key
 * @param {Content} content
 */
export const keyCard = ({ id, name, description, of }, content) => ({
  id,
  name,
  earned: say(content.edge.keys, 'earned', 0, { level: keyLevel(id, content), of: of ?? content.professionsById[id].genitive }),
  description,
  fits: content.edge.keys.fits,
});

/**
 * What the System says in the report of the work, or of the meditation, that brought a key.
 * @param {string} id
 * @param {number} before The level before it.
 * @param {number} after The level after it.
 * @param {Content} content
 * @returns {string[]}
 */
export function keyLines(id, before, after, content) {
  const keys = content.edge?.keys;
  const key = keys?.list.find((/** @type {Key} */ one) => one.id === id);
  if (!key || before >= keyLevel(id, content) || after < keyLevel(id, content)) return [];
  return [say(keys, 'found', 0, { key: key.name })];
}
