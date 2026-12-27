// The names of the game's own server on a new one (the author, 3616-A: „przez
// pierwszy miesiąc imię postaci z serwera 0 może na serwerze 1 wziąć tylko jej
// właściciel. Potem jest wolne”; DECISIONS.md, „Imiona z serwera 0 na serwerze
// 1”), so that nobody passes there for a player everyone knows. An account's
// name counts too, as the chat shows it beside a character's (names.js), and so
// does a name that only looks like another.
//
// The new server asks the game's own as somebody takes a name there. The month
// (names.heldDays in data/servers.json) runs from the first name taken once
// SERVERS is "on"; until then only the author gets there, and all are held.

import servers from '../../data/servers.json' with { type: 'json' };
import { dataIn } from './content.js';
import { tell } from './door.js';
import { thisServer } from './features.js';
import { ApiError } from './http.js';
import { language } from './i18n.js';
import { ACCOUNT_NAMES, OTHER_CHARACTERS, looksTaken, nameKey } from './names.js';
import { OWN_CHARACTERS } from './roles.js';

const DAY = 24 * 3600000;
const KEY = 'servers_opened';
// A new player does not wait long for it: with no answer in this time the name
// is his, as the beginning of the game stops for nothing.
const WAIT_MS = 3000;

const formats = Object.fromEntries(Object.entries({ pl: 'pl-PL', en: 'en-GB' }).map(([lang, locale]) => [lang, new Intl.DateTimeFormat(locale, { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'long' })]));

// Refuses a name that is somebody else's on the game's own server, and says
// until when.
export async function refuseHeld({ env }, userId, name) {
  if (thisServer() === '0') return;
  const { until } = await tell(env.S0, 'name', { id: userId, name }, WAIT_MS).catch((error) => {
    console.error(error);
    return { until: null };
  });
  if (!until) return;
  const { held } = dataIn(language()).servers.names;
  throw new ApiError(409, 'name_held', held.replace('{date}', (formats[language()] ?? formats.pl).format(until)));
}

// The same on the game's own server, as the new one asks (behind-door.js):
// until when the name is kept for its owner, or null for one free to take.
export async function heldThere({ DB: db, SERVERS }, { id, name }, now) {
  const until = (SERVERS === 'on' ? await openedAt(db, now) : now) + servers.names.heldDays * DAY;
  if (now >= until) return { until: null };
  const same = await db
    .prepare(`SELECT 1 FROM characters WHERE name_key = ?1 AND user_id != ?2 AND ${OWN_CHARACTERS} UNION ALL SELECT 1 FROM users WHERE account_name_key = ?1 AND id != ?2 LIMIT 1`)
    .bind(nameKey(name), id)
    .first();
  const held = same || (await looksTaken(db, OTHER_CHARACTERS, name, [id])) || (await looksTaken(db, ACCOUNT_NAMES, name, [id]));
  return { until: held ? until : null };
}

async function openedAt(db, now) {
  await db.prepare('INSERT INTO server_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING').bind(KEY, String(now)).run();
  return Number(await db.prepare('SELECT value FROM server_settings WHERE key = ?').bind(KEY).first('value'));
}
