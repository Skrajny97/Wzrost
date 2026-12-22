// The length of a chat message as the server counts it (src/server/chat.js,
// cleanText), for the counter by the line to write in (the author,
// 1.12.2026: „powinien być licznik i gracza i admina ile znaków zużyto w
// trakcie pisania wiadomości”; screens/community.js, mountChat): its signs,
// each letter, digit, space or emoji one (code points), once the invisible
// ones are out, each control sign (a new line) and each run of spaces is one
// space, and the ends are trimmed. In the admin's message (`admin`) a link
// with a label counts as its label, as the chat shows it, and a bare address
// as itself (links.js). An announcement on a guild's board (`notice`) keeps
// its lines and spaces (the server's linesKept).

import { LINKED } from './links.js';

// The same signs as the server's INVISIBLE and CONTROL: the zero-width
// joiner stays between two emoji (🤷‍♂️ is one emoji of four signs), out
// elsewhere. A browser whose patterns do not know emoji (an old Safari)
// takes every joiner out, a sign less for such an emoji than the server
// counts: the counter only shows, the server decides.
const INVISIBLE = (() => {
  try {
    return new RegExp('(\\p{Extended_Pictographic}[\\ufe0f\\p{Emoji_Modifier}]{0,2}\\u200d)(?=\\p{Extended_Pictographic})|[\\u200b-\\u200f\\u202a-\\u202e\\u2060-\\u2064\\ufeff]', 'gu');
  } catch {
    return /[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g;
  }
})();
// Without its capture (the old Safari's pattern) the second argument is the
// place of the match, a number.
const unseen = (text) => text.replace(INVISIBLE, (whole, joined) => (typeof joined === 'string' ? joined : ''));
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;

const linesKept = (text) =>
  text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(CONTROL, ' ').replace(/\s/g, ' ').replace(/ {9,}/g, ' '.repeat(8)).trimEnd())
    .join('\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();

export function chatLength(raw, admin = false, notice = false) {
  const seen = unseen(String(raw ?? '').normalize('NFC'));
  const text = notice ? linesKept(seen) : seen.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim();
  const shown = admin ? text.replace(LINKED, (whole, label) => label ?? whole) : text;
  return [...shown].length;
}

// The counter's look at `used` of `limit` signs: "near" from 90% of the
// limit, "full" at the limit and over it (the admin's line holds more than
// the limit, for the addresses of its links), else none.
export function lengthState(used, limit) {
  if (used >= limit) return 'full';
  return used >= limit * 0.9 ? 'near' : null;
}
