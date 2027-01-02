// The switch of the Salon Gier's games in the iPhone app (the author's D2 B:
// the Salon stays there whole, and can be hidden should Apple refuse it; his
// wish: „nie chcę wyłączać funkcjonalności ludziom”, so it is on until he
// turns it off). Off, a request from the app (platform.js) finds no Loteria,
// Koło Fortuny nor Jednoręki bandyta (casino.js), no match of cards for a
// stake (cards.js, card-duel.js) and no word of them; the cards themselves,
// their training, packs, decks and the card Arena stay. A browser and
// Android always have all of it. No new app and no deployment: a row of
// server_settings, turned in the Panel autora. Apple looks at the app and not at
// a server of the game, so there is one switch: another server asks the game's
// own how it stands, and the author's hand on it goes there by the door.
//
// On, the app asks each account once whether its player is 18 (3209 A, 0231),
// as Apple rates such games 18+: at the first entry to the Salon, or at the
// first game or stake elsewhere. Until the answer the games are shown and
// refused; after „Nie” the account has the app as with the switch off, until
// it answers otherwise in the Salon.

import { isAuthor } from './author.js';
import { content, contentIn } from './content.js';
import { tell } from './door.js';
import { thisServer } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { forIos, iosApp, noteAdult, parlourAnswer, parlourClosed } from './platform.js';
import { requireSession } from './sessions.js';

const KEY = 'ios_parlour';
// Read again after this long, so every server knows of a turn soon.
const KEPT_MS = 30000;
const WAIT_MS = 2000;
let kept = null;

async function readOpen(env) {
  if (thisServer() !== '0') return (await tell(env.S0, 'parlour', {}, WAIT_MS)).open;
  return (await env.DB.prepare('SELECT value FROM server_settings WHERE key = ?').bind(KEY).first('value')) !== 'off';
}

// Whether the app has the games now; a read that fails leaves it as it was.
export async function parlourOpen(env) {
  if (!kept || kept.until <= Date.now()) kept = { open: await readOpen(env).catch(() => kept?.open ?? true), until: Date.now() + KEPT_MS };
  return kept.open;
}

// The same as another server asks it (behind-door.js).
export const parlourThere = async (env) => ({ open: await readOpen(env) });

async function requireAuthor(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
}

// GET /api/author/ios-parlour: how it stands.
export async function readParlour(context) {
  await requireAuthor(context);
  return json({ open: await readOpen(context.env) });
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

// Before every game of chance and every stake, once the session is read: a
// request whose account did not say yes goes no further. The page asks the
// question at 'adult_question' and tries again (src/client/adult.js).
export function requireParlour() {
  if (parlourClosed()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  if (iosApp() && parlourAnswer() !== 'yes') throw new ApiError(403, 'adult_question', 'Najpierw odpowiedz, czy masz skończone 18 lat.');
}

// POST /api/me/adult { adult }: the answer to „Masz skończone 18 lat?”, given
// or changed; only in the app, the one place that asks.
export async function answerAdult(context) {
  const session = await requireSession(context);
  if (!iosApp()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { adult } = await readJson(context.request);
  if (typeof adult !== 'boolean') throw new ApiError(400, 'invalid_answer', 'Wybierz jedną z odpowiedzi.');
  await context.env.DB.prepare('UPDATE users SET adult_confirmed_at = ?, adult_answered_at = ? WHERE id = ?').bind(adult ? context.now : null, context.now, session.userId).run();
  noteAdult(adult ? 'yes' : 'no');
  return json({ user: { ...session.user, parlour: parlourAnswer() } });
}

// A resident as the app shows it with the games off: Szczęsny speaks of his
// cards only (data/settlement.json, `withoutGames`).
export const residentHere = ({ withoutGames, ...resident }) => (parlourClosed() ? { ...resident, ...withoutGames } : resident);

// The rules of the cards without the matches for a stake: where the first rule on
// them stands, the data's own are instead (texts.trainingRules), and of the others
// only the sentences with such words go.
const STAKES = /stawk|\bstakes?\b/i;
export function cardTextsHere(texts) {
  if (!parlourClosed()) return texts;
  const lines = (list) => list.filter((line) => !STAKES.test(line));
  const onStakes = ({ name = '', text = '' }) => STAKES.test(`${name} ${text}`);
  const first = texts.rules.findIndex(onStakes);
  const rules = texts.rules
    .flatMap((rule, index) => [...(index === first ? texts.trainingRules : []), ...(onStakes(rule) ? [] : [rule])])
    .map((rule) => (rule.text ? { ...rule, text: forIos(rule.text) } : rule))
    .filter((rule) => rule.text !== null);
  return { rules, win: lines(texts.win), loss: lines(texts.loss), draw: lines(texts.draw) };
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
