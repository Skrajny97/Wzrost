// A local Workers runtime with a fresh D1 database for API tests.

import { after, before, beforeEach } from 'node:test';
import { createTestHarness } from 'wrangler';

// Test mode, with "Testuj samouczki", is for every account here, unless
// `vars` sets TEST_LOGINS.
export function useServer(vars = {}) {
  // No events at the end of explorations, which would come after a tenth of
  // them, unless a test asks for them (events.test.js). The class evolutions
  // are on, as on the test version, unless a test turns them off, and so
  // are their third forms (THIRD_EVOLUTION); the fourth and fifth forms only
  // where a test turns them on (FOURTH_EVOLUTION, FIFTH_EVOLUTION). The Osada is off unless a test
  // opens it (SETTLEMENT), as before it came into the game: its companions
  // and rumors would change the other tests' trips. So is the Warownia
  // (FORTRESS), on in the game from 0.1.49. English is off
  // unless a test asks for it (ENGLISH), as the tests were written before
  // it came into the game (0.1.97): Polish answers and no English channel.
  // The weeks of the year are off unless a test asks for them (WEEKS), so
  // no test's numbers hang on the week it runs in (weeks.test.js). So is the
  // Arena (ARENA), in the game from 0.2.38: its unlock and its place on the
  // Osada's board would change the other tests' (pvp-arena.test.js). So are
  // the guild wars (GUILD_WARS, guild-wars.test.js), first on the test
  // version: their Wojna tab and their evening's battles. So is the Gildia
  // as a board (GUILD_BOARD, guild-board.test.js), only in local work for
  // its mock-ups: its places and the routes of its new parts. So is Talia
  // Systemu (CARDS, cards-api.test.js), in the game from 0.2.93: the cards
  // the creatures leave and the collection's bonus would change the other
  // tests' reports. So are the payments for Punkty Systemu (PAYMENTS,
  // payments.test.js), for every player when a test turns them on
  // (PAYMENTS_FOR), and their way on the game's page in a browser
  // (PAYMENTS_WEB, payments-stripe.test.js). So are the Labirynt Systemu and the Rdzeń (LABYRINTH,
  // labyrinth-api.test.js), in the game from 0.2.87: the Rdzeń's Artefakty
  // would change the other tests' fights. So is Podbój (CONQUEST,
  // conquest.test.js), off in the game until the author turns it on. So are
  // the effects of the Oblężenia and the Podbój (GUILD_FX, guild-fx.test.js)
  // and of the other modules (GAME_FX, game-fx.test.js), in the game from
  // 0.6.23 and 0.6.31: only their own tests turn them on. So are the
  // Pojedynki towarzyskie (FRIEND_DUELS, friend-duels.test.js), in the game
  // from 0.6.72: their part of the Znajomi. So is the Arena drużynowa
  // (TEAM_ARENA, team-arena.test.js), in the game from 0.7.10: its tab of
  // the Arena.
  // And the HP bars of Podbój's defenders (CONQUEST_BARS,
  // conquest-defenders.test.js), in the game from 0.8.44: conquest.test.js
  // has the duels with the echoes that hold without them.
  // And the condensed screens of the Eksploracja (EXPLORE_COMPACT,
  // explore-compact.test.js), in the game from 0.8.46: only the page's.
  // And the iPhone app's sign-in, notifications and purchases (APPLE_SIGN_IN,
  // APNS, PAYMENTS_APP), in the game from 0.8.62: only their own tests.
  // And the bosses in the Leże Bestii and the Mapa za Bramą (GUILD_DEN,
  // GUILD_MAP; guild-den.test.js, guild-map-api.test.js), which come
  // together; and its teams (GUILD_TEAMS, guild-teams-api.test.js), off in the
  // game until the author says so.
  // And the guild's Forum (GUILD_FORUM, guild-forum.test.js), in the game from
  // 0.8.99: its part of the Sala Narad and the topics of the announcements.
  // And its members' page, their cards and its own ranks (GUILD_PEOPLE,
  // guild-ranks-api.test.js, guild-card-api.test.js), in the game from 0.8.120: whose part
  // each thing of the guild is, and the words that say it.
  // And its bet with the Czart (GUILD_BET, guild-bet-api.test.js), in the game with the
  // Opiekun Grodu: its dot and its page.
  // And its Opiekun Grodu (GUILD_KEEPER, guild-keeper*.test.js), which takes the place
  // of the Oblężenia: the sieges' tests need theirs, and its bonuses would change the
  // numbers of the others'.
  // And its Tablica in squares and notes (NOTICE_TILES, guild-notice-board.test.js),
  // in the game from 0.8.102: what its notes show besides.
  // And the Bractwa module (BROTHERHOODS), off in the game until the author
  // says so: its Świat, its dot, trophies and events would change the other
  // tests'. Only its own tests turn it on.
  // And the comments under the bigger changes of "Co nowego?"
  // (NEWS_COMMENTS, news-votes.test.js), and the AI that reads the chat's public
  // channels (CHAT_JUDGE, chat-judge.test.js).
  // And the statistics given by the players (STATS_BY_HAND,
  // stats-by-hand.test.js): the numbers of every other test are the old
  // rule's. And Najazdy (INVASIONS, invasions.test.js), off in the game until
  // the author accepts its mock-ups: the Najeźdźca at an exploration's end.
  // And the Chata (HOUSE, house-api.test.js), in the game from 0.8.96: the
  // creatures' trophies and its unlock. And the camp's new board
  // (CAMP_BOARD), from the same version, where each decoration has a place,
  // the Osada's (OSADA_BOARD) and the guild's gród's (COURT_BOARD), which only
  // their pages draw.
  // And the Losowanie jakości at the Pustelnik's (HERMIT_QUALITY,
  // hermit-quality-api.test.js), off in the game until the author names its
  // day: its square in the hut and its question in the FAQ.
  // And the epic skins (EPIC_SKINS, epic-skins.test.js), off in the game until
  // the author says so. And „Autorski Wgląd” (INSIGHT, insight-pass.test.js),
  // off in the game until the author says so: its card in the Sklep Systemu.
  // And the pace of the game (PACE): the data's own numbers, as the other
  // tests were written with them. The game's ("0") only where a test names it
  // (pace-gates.test.js, pace-old.test.js).
  const options = (more = {}) => ({
    workers: [
      {
        configPath: './wrangler.jsonc',
        vars: { TEST_LOGINS: '', TUTORIAL_TESTS: 'on', EVENTS: '', EVOLUTIONS: 'on', THIRD_EVOLUTION: 'on', FOURTH_EVOLUTION: '', FIFTH_EVOLUTION: '', SETTLEMENT: '', FORTRESS: '', ENGLISH: '', WEEKS: '', ARENA: '', GUILD_WARS: '', GUILD_BOARD: '', LABYRINTH: '', CARDS: '', PAYMENTS: '', PAYMENTS_FOR: '', PAYMENTS_WEB: '', PAYMENTS_WEB_FOR: '', APPLE_SIGN_IN: '', APNS: '', PAYMENTS_APP: '', PAYMENTS_APP_FOR: '', CONQUEST: '', CONQUEST_BARS: '', BROTHERHOODS: '', EPIC_SKINS: '', INSIGHT: '', INSIGHT_FOR: '', GUILD_GATE: '', GUILD_DEN: '', GUILD_MAP: '', GUILD_TEAMS: '', GUILD_FORUM: '', GUILD_PEOPLE: '', GUILD_BET: '', GUILD_KEEPER: '', NOTICE_TILES: '', EXPLORE_COMPACT: '', NEWS_COMMENTS: '', CHAT_JUDGE: '', GUILD_FX: '', GAME_FX: '', FRIEND_DUELS: '', TEAM_ARENA: '', STATS_BY_HAND: '', INVASIONS: '', HOUSE: '', CAMP_BOARD: '', OSADA_BOARD: '', COURT_BOARD: '', HERMIT_QUALITY: '', PACE: 'data', ...vars, ...more },
      },
    ],
  });
  const server = createTestHarness(options());
  // The same base with other switches from now on, as a release turns them.
  const turn = (more) => server.update(options(more));
  before(() => server.listen());
  beforeEach(async () => {
    await server.reset();
    await server.getWorker().applyD1Migrations('DB');
  });
  after(() => server.close());

  // `now`: the request's moment, where the test turns TEST_CLOCK on.
  async function call(method, path, { body, cookie, origin, now, headers: more } = {}) {
    const headers = { ...more };
    if (now !== undefined) headers['X-Test-Now'] = String(now);
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    if (origin) headers.Origin = origin;
    const response = await server.fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = response.headers.get('Set-Cookie');
    return {
      status: response.status,
      headers: response.headers,
      data: await response.json(),
      cookie: setCookie ? setCookie.split(';')[0] : null,
    };
  }

  const db = async () => (await server.getWorker().getEnv()).DB;

  // An account made with a password, its e-mail confirmed as after the link
  // from its mail (src/server/email.js); `confirmed: false` leaves it waiting.
  async function signUp(login, { email = `${login.toLowerCase()}@example.com`, confirmed = true } = {}) {
    const answer = await call('POST', '/api/auth/register', { body: { login, email, password: 'tajnehaslo1', adult: true } });
    if (confirmed) await (await db()).prepare('UPDATE users SET email_confirmed_at = created_at WHERE login = ?').bind(login).run();
    return answer;
  }

  return { server, call, db, signUp, turn };
}
