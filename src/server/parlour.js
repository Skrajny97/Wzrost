// The switch of the Salon Gier's games in the iPhone app (the author's D2 B:
// the Salon stays there whole, and can be hidden should Apple refuse it; his
// wish: „nie chcę wyłączać funkcjonalności ludziom”, so it is on until he
// turns it off). Off, a request from the app (platform.js) finds no Loteria,
// Koło Fortuny nor Jednoręki bandyta (casino.js), no match of cards for a
// stake (cards.js, card-duel.js) and no word of them; the cards themselves,
// their training, packs, decks and the card Arena stay. A browser and
// Android always have all of it. No new app and no deployment: a row of
// server_settings, turned in the Panel autora.

import { isAuthor } from './author.js';
import { content, contentIn } from './content.js';
import { ApiError, json, readJson } from './http.js';
import { forIos, parlourClosed } from './platform.js';
import { requireSession } from './sessions.js';

const KEY = 'ios_parlour';
// Read again after this long, so every server knows of a turn soon.
const KEPT_MS = 30000;
let kept = null;

async function readOpen(db) {
  return (await db.prepare('SELECT value FROM server_settings WHERE key = ?').bind(KEY).first('value')) !== 'off';
}

// Whether the app has the games now; a read that fails leaves it as it was.
export async function parlourOpen(db) {
  if (!kept || kept.until <= Date.now()) kept = { open: await readOpen(db).catch(() => kept?.open ?? true), until: Date.now() + KEPT_MS };
  return kept.open;
}

async function requireAuthor(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
}

// GET /api/author/ios-parlour: how it stands.
export async function readParlour(context) {
  await requireAuthor(context);
  return json({ open: await readOpen(context.env.DB) });
}

// POST /api/author/ios-parlour { open }: on or off.
export async function turnParlour(context) {
  await requireAuthor(context);
  const { open } = await readJson(context.request);
  if (typeof open !== 'boolean') throw new ApiError(400, 'invalid_open', 'Nieprawidłowe ustawienie.');
  await context.env.DB.prepare('INSERT INTO server_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
    .bind(KEY, open ? 'on' : 'off')
    .run();
  kept = null;
  return json({ open });
}

export function requireParlour() {
  if (parlourClosed()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
}

// A resident as the app shows it with the games off: Szczęsny speaks of his
// cards only (data/settlement.json, `withoutGames`).
export const residentHere = ({ withoutGames, ...resident }) => (parlourClosed() ? { ...resident, ...withoutGames } : resident);

// The rules of the cards without the matches for a stake: the lines on them
// give way to the data's own (texts.withoutStakes), and of the others only
// the sentences with such words go.
const STAKES = /stawk|\bstakes?\b/i;
export function cardTextsHere(texts) {
  if (!parlourClosed()) return texts;
  const lines = (list) => list.filter((line) => !STAKES.test(line));
  return { rules: [...lines(texts.rules).map((line) => forIos(line)), ...texts.withoutStakes], win: lines(texts.win), loss: lines(texts.loss), draw: lines(texts.draw) };
}

// The content the narrator's quests are shown from: the matches of cards are
// the Arena's (data/quests.json, `arenaText`), where they count too.
export function questContentHere() {
  if (!parlourClosed()) return content();
  const game = content();
  return { ...game, quests: { ...game.quests, kinds: game.quests.kinds.map((kind) => (kind.arenaText ? { ...kind, text: kind.arenaText } : kind)) } };
}

// The chat's messages without the System's word on the Loteria (casino.js),
// as a piece of SQL on the messages `m` and what it binds: the words of the
// draw up to the prize, in each language of the channels.
export function withoutDraws(alias = '') {
  if (!parlourClosed()) return { sql: '', binds: [] };
  const words = ['pl', 'en'].map((lang) => `${contentIn(lang).settlement.casino.texts.announce.split(':')[0].replace(/\[[^\]]*\]|\{[^}]*\}/g, '%')}:%`);
  return { sql: ` AND NOT (${alias}system = 1 AND (${words.map(() => `${alias}text LIKE ?`).join(' OR ')}))`, binds: words };
}
