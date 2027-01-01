// Parts of the game switched on for a deployment (vars in wrangler.jsonc).
// Local work and the test version have the professions and Rzemiosło;
// the live game shows Zielarstwo and Alchemia once they are ready, with
// Rzemiosło locked ("Wkrótce") until it is done. The test version
// takes no new accounts (REGISTRATION "closed"): only the author's, made
// before. The events at the end of an exploration are on (EVENTS "on"),
// and the test version (EVENTS "test") also has the outcomes the author has
// not approved yet (drafts). The class evolutions are on except where
// EVOLUTIONS is "off", which plays as before them (the live game hid them
// in versions 0.0.58–0.0.60); their third forms at class level 200 where
// THIRD_EVOLUTION is "on" (everywhere from version 0.3.0, once the author
// had accepted all their art). English (ENGLISH "on",
// i18n.js) is on everywhere from version 0.1.97; where it is off, the game
// answers in Polish and offers no choice of language. The weeks of the year
// (src/server/weeks.js) give their effects where WEEKS is "on"; the API
// tests turn them off, so a test's numbers do not hang on the week it runs
// in. The guild wars (guild-wars.js) are only where GUILD_WARS is "on":
// first on the test version. The Gildia as a board (GUILD_BOARD "on",
// guild-board.js; 1348 A) only in local work, for the mock-ups. The payments for Punkty Systemu (payments.js)
// are only where PAYMENTS names the gateway they go through ("test": the
// tests' own, signed with PAYMENTS_TEST_SECRET), and on the game's page in a
// browser also where PAYMENTS_WEB names one; off everywhere else. The
// env is the same for every request of a deployment, so the switches are
// read once per request
// (index.js) and kept here for the rest of the code.

import { epicSkinShown } from '../engine/cosmetics.js';

let professions = false;
let crafting = false;
let registration = true;
let events = false;
let eventDrafts = false;
let evolutions = true;
let thirdEvolution = false;
let fourthEvolution = false;
let fifthEvolution = false;
let settlement = false;
let fortress = false;
let english = false;
let arena = false;
let weeks = false;
let guildWars = false;
let guildBoard = false;
let siegeTutorial = false;
let guildFx = false;
let gameFx = false;
let uiFx = false;
let payments = '';
let paymentsForAuthors = false;
let paymentsWeb = '';
let paymentsWebForAuthors = false;
let paymentsApp = '';
let paymentsAppForAuthors = false;
let labyrinth = false;
let cards = false;
let winterTest = false;
let andrzejkiTest = false;
let wigiliaTest = false;
let newYear = false;
let insight = false;
let insightForAuthors = false;
let newYearTest = false;
let conquest = false;
let conquestBars = false;
let friendDuels = false;
let teamArena = false;
let brotherhoods = false;
let invasions = false;
let house = false;
let campBoard = false;
let osadaBoard = false;
let courtBoard = false;
let guildGate = false;
let guildDen = false;
let guildPeople = false;
let guildMap = false;
let guildTeams = false;
let guildForum = false;
let noticeTiles = false;
let guildKeeper = false;
let guildBet = false;
let exploreCompact = false;
let newsComments = false;
let chatJudge = false;
let statsByHand = false;
let hermitQuality = false;
let servers = false;
let pace = '0';
let heldPace = null;
let server = '0';
/** @type {string | undefined} */
let epicSkins;

export function readFeatures(env) {
  professions = env.PROFESSIONS === 'on';
  crafting = env.CRAFTING === 'on';
  registration = env.REGISTRATION !== 'closed';
  events = env.EVENTS === 'on' || env.EVENTS === 'test';
  eventDrafts = env.EVENTS === 'test';
  evolutions = env.EVOLUTIONS !== 'off';
  thirdEvolution = env.THIRD_EVOLUTION === 'on';
  fourthEvolution = env.FOURTH_EVOLUTION === 'on';
  fifthEvolution = env.FIFTH_EVOLUTION === 'on';
  settlement = env.SETTLEMENT === 'on';
  fortress = env.FORTRESS === 'on';
  english = env.ENGLISH === 'on';
  arena = env.ARENA === 'on';
  weeks = env.WEEKS === 'on';
  guildWars = env.GUILD_WARS === 'on';
  guildBoard = env.GUILD_BOARD === 'on';
  siegeTutorial = env.SIEGE_TUTORIAL === 'on';
  guildFx = env.GUILD_FX === 'on';
  gameFx = env.GAME_FX === 'on';
  uiFx = env.UI_FX === 'on';
  payments = typeof env.PAYMENTS === 'string' ? env.PAYMENTS.trim() : '';
  paymentsForAuthors = env.PAYMENTS_FOR === 'authors';
  paymentsWeb = typeof env.PAYMENTS_WEB === 'string' ? env.PAYMENTS_WEB.trim() : '';
  paymentsWebForAuthors = env.PAYMENTS_WEB_FOR === 'authors';
  paymentsApp = typeof env.PAYMENTS_APP === 'string' ? env.PAYMENTS_APP.trim() : '';
  paymentsAppForAuthors = env.PAYMENTS_APP_FOR === 'authors';
  labyrinth = env.LABYRINTH === 'on';
  cards = env.CARDS === 'on';
  winterTest = env.WINTER === 'test';
  andrzejkiTest = env.ANDRZEJKI === 'test';
  wigiliaTest = env.WIGILIA === 'test';
  newYear = env.NEWYEAR === 'on' || env.NEWYEAR === 'test';
  insight = env.INSIGHT === 'on';
  insightForAuthors = env.INSIGHT_FOR === 'authors';
  newYearTest = env.NEWYEAR === 'test';
  conquest = env.CONQUEST === 'on';
  conquestBars = env.CONQUEST_BARS === 'on';
  friendDuels = env.FRIEND_DUELS === 'on';
  teamArena = env.TEAM_ARENA === 'on';
  brotherhoods = env.BROTHERHOODS === 'on';
  invasions = env.INVASIONS === 'on';
  house = env.HOUSE === 'on';
  campBoard = env.CAMP_BOARD === 'on';
  osadaBoard = env.OSADA_BOARD === 'on';
  courtBoard = env.COURT_BOARD === 'on';
  guildGate = env.GUILD_GATE === 'on';
  guildDen = env.GUILD_DEN === 'on';
  guildMap = env.GUILD_MAP === 'on';
  guildTeams = env.GUILD_TEAMS === 'on';
  guildKeeper = env.GUILD_KEEPER === 'on';
  guildPeople = env.GUILD_PEOPLE === 'on';
  guildBet = env.GUILD_BET === 'on';
  guildForum = env.GUILD_FORUM === 'on';
  noticeTiles = env.NOTICE_TILES === 'on';
  exploreCompact = env.EXPLORE_COMPACT === 'on';
  newsComments = env.NEWS_COMMENTS === 'on';
  chatJudge = env.CHAT_JUDGE === 'on';
  statsByHand = env.STATS_BY_HAND === 'on';
  hermitQuality = env.HERMIT_QUALITY === 'on';
  epicSkins = env.EPIC_SKINS;
  servers = env.SERVERS === 'on';
  pace = env.PACE || '0';
  server = /^[1-9]$/.test(env.THIS_SERVER ?? '') ? env.THIS_SERVER : '0';
}

export const professionsOn = () => professions;
// Rzemiosło needs the professions too.
export const craftingOn = () => professions && crafting;
export const registrationOpen = () => registration;
// The events at the end of an exploration (events.js), and their drafts.
export const eventsOn = () => events;
export const eventDraftsOn = () => eventDrafts;
// The class evolutions (evolutions.js) and their Ewolucja tab.
export const evolutionsOn = () => evolutions;
// The third forms of the evolutions, at class level 200 ("Trzecia ewolucja
// klas"): only where THIRD_EVOLUTION is "on", and with the evolutions on.
// Off, the second forms are the last, as before them (content.js).
export const thirdEvolutionOn = () => evolutions && thirdEvolution;
// The fourth forms, at class level 300 ("Czwarta ewolucja klas", 1087 and
// 1095): only where FOURTH_EVOLUTION is "on" too, so they stay hidden
// until all their graphics are in; off, the third forms are the last.
export const fourthEvolutionOn = () => thirdEvolutionOn() && fourthEvolution;
// The fifth forms, at class level 400 ("Piąta ewolucja klas", 1235): only
// where FIFTH_EVOLUTION is "on" too, so they stay hidden until all their
// graphics are in; off, the fourth forms are the last.
export const fifthEvolutionOn = () => fourthEvolutionOn() && fifthEvolution;
// The Osada (settlement.js), first only where SETTLEMENT is "on".
export const settlementOn = () => settlement;
// The Warownia (fortress.js), first only where FORTRESS is "on", like the
// Osada before it came into the game.
export const fortressOn = () => fortress;
// The English beta (i18n.js): the language of each request and the choice
// of it, first only where ENGLISH is "on".
export const englishOn = () => english;
// The Arena in the Osada (pvp-arena.js), only where ARENA is "on": in the
// live game from version 0.2.38 (781 B). Off, nothing of it shows: not its
// place on the Osada's board (`feature` in data/settlement.json), its unlock
// nor its System message.
export const arenaOn = () => arena;
// The oak of the Bractwa stands on that board where the Teren Bractw, whose
// oak it was, is not (oak.js; DECISIONS.md, „Dąb Bractw w Osadzie”).
export const placeOn = (place) => (place.feature === 'arena' ? arena : place.feature !== 'oak' || !brotherhoodsOn());
// The weeks of the year (weeks.js), where WEEKS is "on".
export const weeksOn = () => weeks;
// The guild wars (guild-wars.js; 792–800), where GUILD_WARS is "on": first
// on the test version. Off, nothing of them shows: not the Gildia's Wojna
// tab, the routes, the evening's battles nor their Sława.
export const guildWarsOn = () => guildWars;
// The Gildia as a board like the Osada and the Obóz (1348 A; guild-board.js):
// its gród with a place for each part of the page instead of the tabs, the
// Laboratorium Gildii (1349 A, 1354), the Oblężenia Grodów (1376–1382) and
// the Skrzynia Sławy (1385 A), where GUILD_BOARD is "on": only in local work
// (npm run dev) while the author rates the mock-ups. Off, the Gildia's page
// has its tabs as before and the routes answer "not found".
export const guildBoardOn = () => guildBoard;
// The Oblężenie's tutorial with its clips from the game (DECISIONS.md,
// "Nowa Gildia: plac grodu i Oblężenia Grodów", point 14), where the board
// is on and SIEGE_TUTORIAL is "on": a mock-up for the author's review page,
// only in a local run for now. Off, the Oblężenie has no tutorial and its
// "Jak to działa?" no "Obejrzyj samouczek" (guild-siege.js).
export const siegeTutorialOn = () => guildBoard && siegeTutorial;
// The effects of the Oblężenia's and the Podbój's actions (src/client/
// guild-fx.js; DECISIONS.md, "Efekty Oblężeń i Podboju"): the order's seal,
// the gifts flying to a machine, the strikes on the guardian and the lands
// taken, where the board is on and GUILD_FX is "on": everywhere from
// version 0.6.23 (the author accepted 1456–1467); and the gifts flying to a
// technology of the Laboratorium as to a machine ("Efekty w innych
// modułach", 1). Off (the tests, unless one asks for it), the pages play as
// before them, without an effect.
export const guildFxOn = () => guildBoard && guildFx;
// The effects of actions in the game's other modules (src/client/
// game-fx.js; DECISIONS.md, "Efekty w innych modułach"): a try on the
// Kowadło, a store of the Obóz collected, the narrator's rewards and his
// chests, the reward of the days in a row, the blows on the Postrach Krainy
// and the Bestia Gildii and their chests, where GAME_FX is "on":
// everywhere from version 0.6.31 (the author accepted 1468–1475). Off (the
// tests, unless one asks for it), the pages play as before.
export const gameFxOn = () => gameFx;
// The interface in motion (src/client/ui-fx.js, board-fx.js; DECISIONS.md,
// „Animacje interfejsu i Osady”), where UI_FX is "on": everywhere from version
// 0.8.90 (the author accepted 3635–3641). Off (the tests, unless one asks for
// it), nothing moves.
export const uiFxOn = () => uiFx;
// The guild wars' league (guild-wars.js) draws and fights its matches where
// the wars are on and the Oblężenia Grodów (guild-siege.js, GUILD_BOARD) have
// not taken its place (1382 A: „Oblężenia zastępują ligę wojen gildii”).
export const guildLeagueOn = () => guildWars && !guildBoard;
// The payments for Punkty Systemu (payments.js): the gateway they go through,
// or '' where they are off. Off, nothing of them answers.
export const paymentsProvider = () => payments;
// "authors" in PAYMENTS_FOR: the purchases only for the author's accounts
// (author.js), as the first, real purchase is tried before the players get
// them (the author, 11.11.2026: no test environment).
export const paymentsOnlyForAuthors = () => paymentsForAuthors;
// The way of paying on the game's page in a browser (1589 B): the gateway
// PAYMENTS_WEB names ("stripe"), or '' where there is none. The app from the
// Sklep Play never offers it (Google Play's rules; screens/shop-points.js).
export const paymentsWebProvider = () => paymentsWeb;
// "authors" in PAYMENTS_WEB_FOR: that way only for the author's accounts, as
// the first real purchase through it is tried.
export const paymentsWebOnlyForAuthors = () => paymentsWebForAuthors;
// And in the iPhone app (PAYMENTS_APP "app-store", app-store.js), the only
// way there, for the author's accounts only with PAYMENTS_APP_FOR "authors".
export const paymentsAppProvider = () => paymentsApp;
export const paymentsAppOnlyForAuthors = () => paymentsAppForAuthors;
// The Labirynt Systemu and the Rdzeń with its Artefakty (labyrinth.js,
// core.js; 850–866), only where LABYRINTH is "on": locally and on the test
// version first. Off, nothing of them shows: not the Labirynt's part of the
// Walka, its unlock and System message, the Rdzeń's tab, the Artefakty of
// the Wieże's champions nor the routes, which answer "not found".
export const labyrinthOn = () => labyrinth;
// Talia Systemu, the Salon Gier's card game (cards.js; 871–889), only where
// CARDS is "on": everywhere from version 0.2.93. Off, nothing of it shows:
// not the Salon's third tab "Karty", the routes, which answer "not found",
// the cards the creatures of an exploration leave, the collection's bonus,
// nor the Encyklopedia's Karty.
export const cardsOn = () => cards;
// Szczodre Gody (winter.js, 1044): the calendar and the winter camp come in
// December everywhere; where WINTER is "test" (the test version) every day,
// so they can be tried before it.
export const winterTestOn = () => winterTest;
// Andrzejki (andrzejki.js, 1082 C): the fortune evenings come on 29 and 30
// November everywhere; where ANDRZEJKI is "test" (the test version) every
// day, an odd one as the wax and an even one as the cups.
export const andrzejkiTestOn = () => andrzejkiTest;
// Wigilia (wigilia.js): Mikołaj's gift comes from 24 December 16:00 to 25
// December 3:00 everywhere; where WIGILIA is "test" (the test version) all
// day, every day, once a day, so it can be tried before Christmas Eve.
export const wigiliaTestOn = () => wigiliaTest;
// Niebo życzeń (newyear.js), the fireworks of 31 December and 1 January:
// accepted by the author (3087, 22.12.2026). "on": on its two days; "test"
// (the test version): over and over, five minutes of the eve and five of New
// Year's Day; without the setting nothing of it is in the game.
export const newYearOn = () => newYear;
export const newYearTestOn = () => newYearTest;
// „Autorski Wgląd”, the subscription with the talks with the author
// (insight.js; the author, 26.12.2026; mock-ups accepted as 3595–3601), where
// INSIGHT is "on": on the test version first, off in the game until the
// author says so. Off, nothing of it shows and its routes answer "not found".
export const insightOn = () => insight;
// "authors" in INSIGHT_FOR: its page and its purchase only for the author's
// accounts and for those the author gave it to, as the first real purchase is
// tried before the players see it (as PAYMENTS_FOR).
export const insightOnlyForAuthors = () => insightForAuthors;
// Podbój, the Ziemie Niczyje of the new Gildia (1415–1442; conquest.js),
// where CONQUEST is "on": the game and the test version from 0.6.16 (the
// author's 1442) and local work (npm run dev). Off (the tests, unless one
// asks for it), nothing of it shows: not its part of the Namiot Wojenny nor
// its routes, which answer "not found".
export const conquestOn = () => conquest;
// The HP bars of Podbój's defenders (conquest-defenders.js; the author,
// 22.12.2026), where CONQUEST_BARS is "on" and Podbój too: another guild's
// territory is taken by striking its three defenders' bars down, as its
// guardian's, in place of the three duels of the Arena to win: in the
// game from version 0.8.44, once the author accepted the mock-ups (3062).
// Off (the tests, unless one asks for it), the defenders are echoes to
// break in duels, as before.
export const conquestBarsOn = () => conquest && conquestBars;
// The Pojedynki towarzyskie in the Znajomi (1586; friend-duels.js), where
// FRIEND_DUELS is "on" and the Arena too, whose rules they fight by: in the
// game from version 0.6.72, once the author accepted the mock-ups. Off (the
// tests, unless one asks for it), nothing of them shows: not the button
// beside a friend, their cards nor the routes, which answer "not found".
export const friendDuelsOn = () => arena && friendDuels;
// The Arena drużynowa (#233; team-arena.js), where TEAM_ARENA is "on" and
// the Arena too, whose rules it fights by: on in the dev server and the
// tests that ask for it, off in the game until the author accepts its
// mock-ups. Off, nothing of it shows: not its tab in the Arena nor its
// routes, which answer "not found".
export const teamArenaOn = () => arena && teamArena;
// The Bractwa module (#366; DECISIONS.md, „Moduł Bractw: plan przyjęty do
// budowy”), where BROTHERHOODS is "on" and the Osada too: the Teren
// Bractw with its people and its oak (brotherhood-place.js), the Łowisko,
// the brotherhoods' events and the trophies (data/settlement.json
// brotherhoodsModule, content.js) and the trophies (#343). On the test
// version since the author's word of 25.12.2026; off in the game, where the
// Osada is as before it, until the author says so for the game itself. The dev
// server takes it on with --var BROTHERHOODS:on.
export const brotherhoodsOn = () => settlement && brotherhoods;
// Najazdy, the Walka's sixth square (invasions.js; DECISIONS.md, „Najazdy”),
// where INVASIONS is "on" and the Arena too, whose rules its fight goes by;
// in the game from 0.8.74 (the author's 3448). Without it nothing of it
// shows, its routes answer "not found" and an exploration asks the database
// nothing more.
export const invasionsOn = () => arena && invasions;
// The Chata, a character's own house in the Obóz (house.js; DECISIONS.md,
// „Chata: zasady, dane i serwer”), where HOUSE is "on": its rooms, looks and
// guests, the visits and the Ranking's list of houses, and the creatures'
// trophies with it; in the game from 0.8.96. Off, nothing of it shows: its
// routes are not there and every other answer is as before it.
export const houseOn = () => house;
// The camp's and the Warownia's new board (src/client/camp-board.js;
// DECISIONS.md, „Nowa plansza Obozu i Warowni”), where CAMP_BOARD is "on": in
// place of the old one, with the Chata on it where HOUSE is on too, and with a
// place of its own for each decoration; in the game from 0.8.96. Off, the camp
// has its old board.
export const campBoardOn = () => campBoard;
// The Osada's new board (src/client/place-board.js, osada-board-plan.js;
// DECISIONS.md, „Nowa plansza Osady”), where OSADA_BOARD is "on", in place of
// the old one; in the game from 0.8.96.
export const osadaBoardOn = () => osadaBoard;
// The new board of the guild's gród (src/client/guild-board.js,
// guild-court-plan.js; DECISIONS.md, „Nowa plansza grodu gildii”) and the siege on its
// castle, where COURT_BOARD is "on" and GUILD_BOARD too, in place of the old one; in
// the game from 0.8.96.
export const courtBoardOn = () => guildBoard && courtBoard;
// The creatures' trophies (#343, trophies.js in the engine) come with the
// Bractwa module and with the Chata.
export const trophiesOn = () => brotherhoodsOn() || house;
// The Brama Wypraw as a week of bosses (guild-gate.js; DECISIONS.md, "Brama
// Wypraw: tydzień bossów"), where GUILD_GATE is "on": from the moment of
// the release that turns it on, whatever day it is (the author, 22.12.2026:
// „ma wejść od razu - zostać zresetowana i ustawiona normalnie na
// dzisiaj”), the server finds the day it started on by itself
// (guild-gate.js, startsOn). Off until the author has accepted its look:
// there the Brama leads the Wyprawa Gildii's route of minutes
// (guild-expedition.js). The dev server takes it on with --var
// GUILD_GATE:on.
export const guildGateOn = () => guildGate;
// The week of bosses in the Leże Bestii, in place of the Bestia of the week
// (guild-beast.js, chestsOf; DECISIONS.md, "Leże Bestii: tydzień bossów"),
// where GUILD_DEN is "on" and GUILD_GATE too: from the moment of the release
// that turns it on, on any day (the author, 23.12.2026: „kiedy będą już
// gotowe po prostu”), each guild's week marked at its first look
// (guild_expeditions.den_at). It goes on together with the new Brama
// (GUILD_MAP), so the Brama is never empty; off until both are ready. The
// dev server takes it on with --var GUILD_DEN:on.
export const guildDenOn = () => guildGate && guildDen;
// The Mapa za Bramą, in the Brama Wypraw's place (guild-map.js; DECISIONS.md,
// "Mapa za Bramą"), where GUILD_MAP is "on" and the bosses have moved to the
// Leże (guildDenOn): from the moment of the release that turns it on, on any
// day of a week. The dev server takes it on with --var GUILD_MAP:on.
export const guildMapOn = () => guildDenOn() && guildMap;
// The Opiekun Grodu (guild-keeper.js; DECISIONS.md, „Opiekun Grodu”; the author,
// 30.12.2026) on the Gildia's board, where GUILD_KEEPER is "on". It takes the
// place of the Oblężenia Grodów (guild-siege.js), which are gone where it is on.
// In the game since 1.01.2027, with the bet with the Czart.
export const guildKeeperOn = () => guildBoard && guildKeeper;
// The guild's members as portraits, a card with what each did for the guild, and the
// guild's own ranks with their rights (DECISIONS.md, „Gildia: członkowie, karta członka i
// własne rangi”; the author accepted 4008–4013 on 31.12.2026), where GUILD_PEOPLE is
// "on" and the Gildia is a board. In the game from version 0.8.120.
export const guildPeopleOn = () => guildBoard && guildPeople;
// The guild's weekly bet with the Czart in its Kącina (guild-bet.js; DECISIONS.md, „Zakład z
// Czartem”; the author accepted its mock-up, rules and stakes on 1.01.2027), where GUILD_BET
// is "on" and the Gildia is a board. Off, there is nothing of it: no page, no row in the
// Kącina, no dot, no question in the FAQ, and no deed is counted. In the game since 1.01.2027,
// with the Opiekun Grodu.
export const guildBetOn = () => guildBoard && guildBet;
// The parts of the guild that a member's card has a square for (data/guilds.json,
// people.card.tiles) only where they are on; the others are there always.
const CARD_PARTS = { den: () => guildDenOn(), conquest: () => conquestOn(), gate: () => guildMapOn(), siege: () => siegesOn(), keeper: () => guildKeeperOn() };
export const cardPartOn = (id) => CARD_PARTS[id]?.() ?? true;
// The Oblężenia Grodów (guild-siege.js) on the board, till the Opiekun takes their
// place. Those going on then end at once with what they have brought by that moment
// (closeSieges).
export const siegesOn = () => guildBoard && !guildKeeper;
// The Brama Wypraw with teams, roles and a leader (guild-teams.js; DECISIONS.md,
// „Mapa za Bramą: drużyny z rolami, dowódcą i własną wyprawą”), where
// GUILD_TEAMS is "on" and the Mapa is there (guildMapOn): from the moment of
// the release that turns it on, on any day of a week. In the game only on the
// author's word. The dev server takes it on with --var GUILD_TEAMS:on.
export const guildTeamsOn = () => guildMapOn() && guildTeams;
// The Losowanie jakości at the Pustelnik's (hermit-quality.js; DECISIONS.md, „Losowanie
// jakości u Pustelnika”; the author accepted its rules and its look on 1.01.2027), where
// HERMIT_QUALITY is "on" and the Osada too. Off, there is nothing of it: no square in the
// Przestrzeń Czasu, no dot, no question in the FAQ, and its two services are refused as any
// the Pustelnik does not know. What was drawn stays with the items. In the game only on the
// author's word.
export const hermitQualityOn = () => settlement && hermitQuality;
// The guild's Forum in the Sala Narad (guild-forum.js; DECISIONS.md, „Forum
// gildii”), where GUILD_FORUM is "on" and the Gildia is a board: in the game
// from version 0.8.99 (the author accepted 3757-1…4). Off, the announcements are
// on the guild's page alone, as before it; what was written waits.
export const guildForumOn = () => guildBoard && guildForum;
// The guild's Tablica in squares and notes, as the Osada's Tablica zleceń
// (src/client/guild-notice-board.js; DECISIONS.md, „Tablica gildii w
// kafelkach”; the author, 28.12.2026), in place of its two tabs, where
// NOTICE_TILES is "on" and the Gildia is a board: in the game from version
// 0.8.102 (the author accepted 3778–3780 and 3782). No rule or number hangs on
// it: the answers only say besides what a note shows (a trial's short words, the
// face of who asks).
export const noticeTilesOn = () => guildBoard && noticeTiles;
// The condensed screens of the Eksploracja (src/client/explore-compact.js;
// DECISIONS.md, "Eksploracja na jednym ekranie"; the author, 22.12.2026:
// „strasznie dużo scrolluje się w wyprawach”): one picture, one thing to do
// and the rest a tap away, where EXPLORE_COMPACT is "on": in the game from
// version 0.8.46, once the author accepted the mock-ups (3096–3098). Off
// (the tests, unless one asks for it), the long screens as before; no rule,
// number or answer of the server hangs on it.
export const exploreCompactOn = () => exploreCompact;
// The comments under the bigger changes of "Co nowego?" (news.js, the
// channel "news:<id>" in chat.js), where NEWS_COMMENTS is "on". Without it
// the changes are only rated, and the comments already written wait.
export const newsCommentsOn = () => newsComments;
// The AI that reads the chat's public channels after the lists (chat-judge.js;
// DECISIONS.md, „Czat: sztuczna inteligencja czyta kanały dla wszystkich”), where
// CHAT_JUDGE is "on". Without it nothing goes to it, and the rules of the chat say
// nothing of it.
export const chatJudgeOn = () => chatJudge;
// A camp building of the Osada's (Kwatery, `settlement` in buildings.json)
// stands only where the Osada is on, and one of the Warownia's (`fortress`)
// only where the Warownia is; the others everywhere.
export const buildingOn = (building) => (!building.settlement || settlement) && (building.fortress !== true || fortress);
// The points of the statistics given by the player („klasa daje tylko swoje
// główne statystyki, a resztę rozdaje gracz”, the author, 22.12.2026), where
// STATS_BY_HAND is "on": the class gives its two main stats by itself, the
// character's levels give points, every character gives them anew once before
// anything else (stat-points.js), and an affix of a stat outside its class is
// changed free once for two weeks (3338). It goes out in one release with
// the balance („nowe statystyki mają być razem z pełnym balansem
// wdrażane”).
export const statsByHandOn = () => statsByHand;
// The epic skins (DECISIONS.md, „Epickie skórki”): the dearest outfits of the
// Sklep Systemu, whose water, storm and light live by themselves (`living` in
// data/cosmetics.json; src/client/epic-fx.js). EPIC_SKINS says which are there
// (epicSkinShown): "test", on the test version, all that are whole; "on", in the
// game, those whose day the author has named (`since`); "off" none. Of one that
// is not there nothing is in the shop, on the page or for sale, and nobody can
// put it on. tools/validate-data.mjs (checkLiving) looks after both versions.
// The dev server has them with --var EPIC_SKINS:test.
/** @param {{ since?: string, unfinished?: string[] }} item */
export const epicSkinOn = (item) => epicSkinShown(item, epicSkins);
export const epicSkinsState = () => epicSkins;
// The pace of the game (PACE; data/pace.json, src/engine/pace.js; DECISIONS.md,
// „Tempo serwera w jednym miejscu”): "0" on every server. content.js lays its
// numbers over the data once, the page gets them with the content, and so does
// the iPhone app, whose code needs no mark for it. When those numbers change,
// the characters' bars go along once (slower-levels.js). Any other name
// ("data") plays the data's own numbers, as most tests do.
export const serverPace = () => heldPace ?? pace;
// The pace of the deployment itself, and another one to play by until its
// levels have come (slower-levels.js), or null.
export const ownPace = () => pace;
/** @param {string | null} id */
export const holdPace = (id) => {
  heldPace = id;
};
// Which of the game's servers this is (THIS_SERVER, tools/servers.mjs; door.js):
// "0", the game's own, or another by its number.
export const thisServer = () => server;
// Whether the game's servers are open to everybody, and so spoken of: SERVERS
// is "on". For one account it is the door that says it (door.js, opensTo).
export const serversOpen = () => servers;
