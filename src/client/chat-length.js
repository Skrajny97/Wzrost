// The length of a chat message as the server counts it (src/server/chat.js,
// cleanText), for the counter by the line to write in (the author,
// 1.12.2026: „powinien być licznik i gracza i admina ile znaków zużyto w
// trakcie pisania wiadomości”; screens/community.js, mountChat): its signs,
// each letter, digit, space or emoji one (code points), once the invisible
// ones are out, each control sign (a new line) and each run of spaces is one
// space, and the ends are trimmed. In the admin's message (`admin`) a link
// with a label counts as its label, as the chat shows it, and a bare address
// as itself (links.js).

import { LINKED } from './links.js';

// The same signs as the server's INVISIBLE and CONTROL.
const INVISIBLE = /[​-‏‪-‮⁠-⁤﻿]/g;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;

export function chatLength(raw, admin = false) {
  const text = String(raw ?? '')
    .normalize('NFC')
    .replace(INVISIBLE, '')
    .replace(CONTROL, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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
