// Game page: checks the session on start, then shows the login screen, the
// character creation or the game. Screens are chosen by the address after #,
// so the static file server needs no routes. The visible texts are written in
// Polish and shown in the page's language (t(), i18n.js).

import { ApiError, request } from './api.js';
import { watchPlayTime } from './play-time.js';
import { forgetReferral, referralCode, showInvite, takeReferral } from './referral-invite.js';
import { $, $$, clear, fill, h, icon, inPlace } from './dom.js';
import { ageAsked, legalLinks, mustConfirmAge, renderAge } from './age.js';
import { emailRow, hideInvite, inviteToConfirm, mustConfirm, renderConfirm, takeEmailResult } from './email.js';
import { openForgotPassword, openResetPassword, passwordRow, takeResetToken } from './password.js';
import { countOf, formatNumber } from './format.js';
import { preloadPortraits } from './art.js';
import { inAppBrowser, installBlock, installButton } from './install.js';
import { inIosApp, newVersionReady, offersNativeSignIn, screenShown } from './native-app.js';
import { appleButton, signInNatively } from './native-sign-in.js';
import { buildTopbar, showWallet, updateNav, updateTopbar } from './layout.js';
import { desktopLayout, layoutChoice, layoutOffered, onLayoutChange, setLayoutChoice } from './layout-mode.js';
import { updateSide } from './side.js';
import { mountBackToTop } from './back-to-top.js';
import { chatBubbleRow, updateChatBubble } from './chat-bubble.js';
import { forgetCharacter } from './character-order.js';
import { mountStreakTab, offerStreak } from './daily-streak.js';
import { mountWinterTab, offerWinter } from './winter-calendar.js';
import { mountWigiliaTab, offerWigilia } from './wigilia.js';
import { mountNewYearTab, offerNewYear } from './newyear.js';
import { mountGuildHelpBubble } from './guild-help.js';
// The computer's keys 1–6 for the main tabs (477 A, 508 A).
import { keepFixedInPlace } from './screen-drift.js';
import './keys.js';
import { showQuests, systemPoints, watchQuests } from './quests.js';
import { offerNameNotice, offerRename, openNameChange } from './rename.js';
import { lootWaits, offerPointsAnew, pointsFirst, setPointsWays } from './stat-points.js';
import { offerWeekNotice } from './weeks.js';
import { offerKeeperNews } from './keeper-news.js';
import { screenshotPicker } from './screenshot.js';
import { mountAuthor } from './screens/author.js';
import { mountEncyclopedia } from './screens/encyclopedia.js';
import { mountFaq } from './screens/faq.js';
import { mountNews } from './screens/news.js';
import { mountEvolution } from './screens/evolution.js';
import { mountEvolutionTree } from './screens/evolution-tree.js';
import { mountCamp } from './screens/camp.js';
import { mountCharacter } from './screens/character.js';
import { mountCombat } from './screens/combat.js';
import { mountTowers } from './screens/towers.js';
import { mountPortals } from './screens/portals.js';
import { mountCultivation } from './cultivation.js';
import { mountInvasions } from './invasions.js';
import { mountWorldBoss } from './world-boss.js';
import { mountCombatHub, updateCombatModes } from './combat-modes.js';
import { mountCore } from './screens/core.js';
import { mountCommunity } from './screens/community.js';
import { mountChatScreen } from './screens/chat.js';
import { mountGuildPage } from './screens/guild.js';
import { checkChat, onActivityEnds, onChatNews } from './chat-news.js';
import { activityMoved } from './activity-sync.js';
import { checkOnline, mountOnline } from './online.js';
import { enableHold } from './hold.js';
import { renderCreate } from './screens/create.js';
import { renderSelect } from './screens/select.js';
import { OWN_SERVER, forgetServer, playOn, serverHere } from './server.js';
// [Serwery]
import { openServers, renderServers, serverLine } from './screens/servers.js';
import { tellServer } from './native-app.js';
import { goToServer } from './server.js';
// [/Serwery]
import { mountJournal } from './screens/journal.js';
import { mountTutorials } from './screens/tutorials.js';
import { mountSettlement } from './screens/settlement.js';
// [Bractwa]
import { mountGrounds, mountWorld, worldOn } from './screens/brotherhoods.js';
// [/Bractwa]
import { mountLabyrinthBoard } from './labyrinth.js';
import { mountCandidatePage, mountCompanionPage } from './companion-page.js';
// [Chata]
import { mountHouse } from './screens/house.js';
// [/Chata]
import { mountShop } from './screens/shop.js';
// [Autorski Wgląd]
import { mountInsightPass, passCame } from './screens/insight-pass.js';
import { mountInsightTalks } from './screens/insight-talks.js';
// [/Autorski Wgląd]
import { takePaymentReturn } from './payment-wait.js';
import { settleApplePurchases } from './apple-billing.js';
import { settlePlayPurchases } from './play-billing.js';
import { mountProfessions } from './screens/professions.js';
import { mountWorkQueue } from './screens/work-queue.js';
import { watchWorkQueues } from './work-queue.js';
import { mountReport } from './screens/report.js';
import { mountSkills } from './screens/skills.js';
import { mountStats } from './screens/stats.js';
import { mountTrade, offerTrade } from './screens/trade.js';
import { offerDuel } from './card-duel.js';
import { musicOn, musicVolume, prefetchMusic, setMusicConfig, setMusicOn, setMusicPlace, setMusicVolume, setMusicWinterCheck, startMusic } from './music.js';
import { resetCamera } from './camera.js';
import { applyMotion } from './motion.js';
import { compactOffered, EXPLORE_VIEWS, exploreView, setExploreView } from './explore-compact.js';
import { setSnow } from './snowfall.js';
import { shortcutRows } from './shortcut.js';
import { ZOOM_MIN, applyZoom, stepZoom, zoomLevel, zoomMost, zoomOffered } from './zoom.js';
import { forgetPart, narrate, narrateSoon, passTold } from './narrator.js';
import { forgetNews, watchNews } from './news.js';
import { askAboutChange } from './news-ask.js';
import { checkAchievements, forgetAchievements } from './achievements.js';
import { LANGUAGES, LANGUAGE_NAMES, englishOffered, followAccount, language, languageSwitch, pickLanguage, prepareLanguage, t } from './i18n.js';
import { pushDiagnosis, pushRow, stopPush, syncPush } from './push.js';
import { effectsVolume, playSound, setEffectsVolume, setRecordings, unlockSound } from './sound.js';
import { call, contentAhead, filledForCollector, handleSessionLost, isUnlocked, loadContent, onAchievementsWaiting, onCharacterChange, pageVersion, reportCache, serverNow, setTestMode, state, testModeOn, unlockInfo } from './state.js';
import { offerPointsReset, openEvolutionTests } from './evolution.js';
import { accountNameRow } from './account-name.js';
import { giftCodeRow } from './gift-code.js';
import { discordLinkRow, discordRow, offerDiscordLink, offerDiscordReward, takeDiscordLink } from './discord.js';
import { offerRating, ratingRow } from './rating.js';
import { offerSaving } from './saving-offer.js';
import { watchSmoothness } from './smoothness.js';
import { smoothFacts, smoothLine } from './smoothness-words.js';
import { socialRows } from './social.js';
import { tabChosen } from './ui-fx.js';
import { afterSheet, closeSheet, confirmAction, initSheet, initToast, motionSwitch, openSheet, skinSwatches, switchButton, toast, voiceSwitch, withButton } from './ui.js';

const views = {
  loading: $('#view-loading'),
  auth: $('#view-auth'),
  // [Serwery]
  servers: $('#view-servers'),
  // [/Serwery]
  create: $('#view-create'),
  select: $('#view-select'),
  confirm: $('#view-confirm'),
  game: $('#view-game'),
};

// `part`: the part of its tab a screen shows, whose shortcut lights under
// the tab in the computer's menu (layout.js, 507 A); the Społeczność tells
// its own, as its tabs change (setPart).
const ROUTES = [
  // Walka, a region, an inner region of it.
  { pattern: /^#\/walka(?:\/(?<region>[a-z0-9-]+)(?:\/(?<area>[a-z0-9-]+))?)?$/, nav: 'main', tab: 'walka', part: () => 'explore', mount: mountCombat },
  // The Walka's board of squares (combat-modes.js, 1778 A).
  { pattern: /^#\/walki$/, nav: 'main', tab: 'walka', part: () => null, mount: mountCombatHub },
  { pattern: /^#\/wieze$/, nav: 'main', tab: 'walka', part: () => 'towers', mount: mountTowers },
  { pattern: /^#\/portale$/, nav: 'main', tab: 'walka', part: () => 'portals', mount: mountPortals },
  // The Postrach Krainy and the Kultywacja, the Walka's tabs beside them
  // (combat-modes.js, 24.11.2026): the World Boss's card (world-boss.js,
  // 1222–1226 A), and the Kultywacja's screen with its scene and music
  // (cultivation.js, 1230 A).
  { pattern: /^#\/postrach$/, nav: 'main', tab: 'walka', part: () => 'world-boss', mount: mountWorldBoss },
  // Najazdy (invasions.js), with their rewards a view deeper.
  { pattern: /^#\/najazdy(?:\/(?<part>nagrody))?$/, nav: 'main', tab: 'walka', part: () => 'invasions', mount: mountInvasions },
  { pattern: /^#\/kultywacja$/, nav: 'main', tab: 'walka', part: () => 'cultivation', music: 'cultivation', mount: mountCultivation },
  // The Postać, or it at its Plecak (from the shortcut in the top bar, shortcut.js).
  { pattern: /^#\/postac(?:\/(?<at>plecak))?$/, nav: 'character', tab: 'equipment', mount: mountCharacter },
  { pattern: /^#\/postac\/statystyki$/, nav: 'character', tab: 'stats', mount: mountStats },
  { pattern: /^#\/postac\/umiejetnosci$/, nav: 'character', tab: 'skills', music: 'skills', mount: mountSkills },
  { pattern: /^#\/postac\/ewolucja$/, nav: 'character', tab: 'evolution', music: 'skills', mount: mountEvolution },
  { pattern: /^#\/postac\/ewolucja\/drzewko$/, nav: 'character', tab: 'evolution', music: 'skills', mount: mountEvolutionTree },
  // The Rdzeń (screens/core.js), its locked words until it opens.
  { pattern: /^#\/postac\/rdzen$/, nav: 'character', tab: 'core', mount: mountCore },
  // A worker's queue of orders in the Profesje (screens/work-queue.js,
  // 3197): the queue, the steps of a new order one by one, and the sum of
  // what was collected at once.
  {
    pattern: /^#\/profesje\/kolejka\/(?<worker>postac|awatar2?|odebrane)(?:\/(?<step>[a-z]+)(?:\/(?<picks>[a-z0-9/-]+))?)?$/,
    nav: 'main',
    tab: 'profesje',
    part: () => null,
    music: 'professions',
    mount: mountWorkQueue,
  },
  // Profesje, or one profession's screen (Zielarstwo); the Warsztat's or
  // the Szlifiernia's with a pattern to choose, from the Encyklopedia.
  {
    pattern: /^#\/profesje(?:\/(?<profession>[a-z]+)(?:\/(?<pattern>[a-z0-9-]+))?)?$/,
    nav: 'main',
    tab: 'profesje',
    part: ({ profession }) => profession,
    music: 'professions',
    mount: mountProfessions,
  },
  // The Osada's board, or one of its places, the Karczma at one of its
  // tabs, the Salon Gier at one of its games and the Karty at one of their
  // pages (settlement.js, casino.js).
  {
    pattern: /^#\/osada(?:\/(?<place>[a-z0-9-]+)(?:\/(?<tab>[a-z]+)(?:\/(?<sub>[a-z]+))?)?)?$/,
    nav: 'main',
    tab: 'osada',
    // [Bractwa]
    // With the Bractwa module the menu's shortcut is the Osada as a whole.
    // The oak opens a window over the board (oak.js), so it lights none.
    part: ({ place }) => (worldOn() ? 'osada' : place === 'oak' ? null : place),
    // [Bractwa: else]
    // part: ({ place }) => (place === 'oak' ? null : place),
    // [/Bractwa]
    // The oak's address is the board with a window over it: „Powrót” from
    // elsewhere leads to the board.
    kept: (hash) => hash.replace(/\/oak$/, ''),
    mount: mountSettlement,
  },
  // [Bractwa]
  // The Świat where the Bractwa module is on (#366, 1797): the Osada and
  // the Teren Bractw as squares; and the Teren Bractw, its glade or the
  // Łowisko (screens/brotherhoods.js). Elsewhere they lead to the Osada.
  { pattern: /^#\/swiat$/, nav: 'main', tab: 'osada', part: () => null, mount: mountWorld },
  { pattern: /^#\/bractwa(?:\/(?<place>[a-z0-9-]+))?$/, nav: 'main', tab: 'osada', part: () => 'bractwa', mount: mountGrounds },
  // [/Bractwa]
  // The Labirynt's board over the whole page (labyrinth.js), from its
  // entrance in the Sala prób; a report opened from it comes back to it.
  { pattern: /^#\/labirynt$/, nav: 'main', tab: 'osada', part: () => 'trial-hall', music: 'labyrinth', mount: mountLabyrinthBoard },
  // The Czat's address of the days it was a part of the Społeczność, in the
  // notifications sent before 0.2.40: the Czat's own screen now.
  { pattern: /^#\/spolecznosc\/czat$/, redirect: '#/czat' },
  // The Społeczność, or one of its parts (the computer menu's shortcuts).
  { pattern: /^#\/spolecznosc(?:\/(?<section>[a-z]+))?$/, nav: 'main', tab: 'spolecznosc', mount: mountCommunity },
  // The Czat on a screen of its own, from the round chat button over the
  // game on a phone (782 C, chat-bubble.js, screens/chat.js), the only place
  // of the chat there since it left the Społeczność (0.2.40).
  // No tab of the bottom bar lights on it (`lit` names none).
  { pattern: /^#\/czat$/, nav: 'main', tab: null, lit: 'czat', mount: mountChatScreen },
  // The Gildia's own page, from its tab in the Społeczność, at one of its
  // tabs (data/guilds.json, tabs), its Forum at one of its topics.
  { pattern: /^#\/gildia(?:\/(?<tab>[a-z]+)(?:\/(?<id>\d{1,9}))?)?$/, nav: 'main', tab: null, lit: 'spolecznosc', part: () => 'guilds', mount: mountGuildPage },
  // A Wymiana with another player's character, from the Społeczność.
  { pattern: /^#\/wymiana$/, nav: 'main', tab: null, lit: 'spolecznosc', mount: mountTrade },
  { pattern: /^#\/dziennik(?:\/(?<tab>system))?$/, nav: 'main', tab: 'dziennik', mount: mountJournal },
  { pattern: /^#\/samouczki$/, nav: 'main', tab: 'samouczki', mount: mountTutorials },
  { pattern: /^#\/raport\/(?<id>\d+)$/, nav: 'main', tab: null, mount: mountReport },
  // The camp opens from the top bar (on a computer from its tab in the
  // menu): the board, or one building. The camp is a tab of its own
  // (`lit`), but not one to come back to with "Powrót".
  { pattern: /^#\/oboz(?:\/(?<building>[a-z0-9-]+))?$/, nav: 'main', tab: null, lit: 'oboz', music: 'camp', mount: mountCamp },
  // [Chata]
  // The Chata, the character's own house in the Obóz, a view below its board,
  // or somebody else's by the name of its character, with that one's Obóz below it
  // (screens/house.js).
  { pattern: /^#\/chata(?:\/(?<name>[^/]+)(?:\/(?<camp>oboz))?)?$/, nav: 'main', tab: null, lit: 'oboz', music: 'camp', mount: mountHouse },
  // [/Chata]
  // A hired companion's own page (companion-page.js, 1287 B; the author:
  // „karta Towarzyszy będzie musiala być osobną stroną jak Labirynt”), from
  // its card in the camp's Kwatery, a view below them.
  { pattern: /^#\/towarzysz\/(?<id>[^/]+)$/, nav: 'main', tab: null, lit: 'oboz', music: 'camp', mount: mountCompanionPage },
  // A candidate of the Karczma on a page of its own, as a hired companion's
  // (companion-page.js, #454), a view below the Karczma.
  { pattern: /^#\/kandydat\/(?<id>[^/]+)$/, nav: 'main', tab: 'osada', part: () => 'tavern', mount: mountCandidatePage },
  // The Encyklopedia, from its book in the top bar, at one of its tabs.
  { pattern: /^#\/encyklopedia(?:\/(?<tab>[a-z]+))?$/, nav: 'main', tab: null, lit: 'encyklopedia', mount: mountEncyclopedia },
  // [Autorski Wgląd]
  // „Autorski Wgląd”: its page in the Sklep Systemu, before the purchase and
  // once bought (screens/insight-pass.js).
  { pattern: /^#\/sklep\/wglad$/, nav: 'main', tab: null, lit: 'sklep', mount: mountInsightPass },
  // Its talks with the author and its votes (screens/insight-talks.js): the
  // three lists, a topic and a vote.
  { pattern: /^#\/wglad(?:\/(?<page>zapowiedzi|glosowania|temat|glosowanie)(?:\/(?<id>\d{1,9}))?)?$/, nav: 'main', tab: null, lit: 'sklep', mount: mountInsightTalks },
  // [/Autorski Wgląd]
  // The Sklep Systemu, from its stall in the top bar, at one of its tabs, or
  // at one Rozszerzenie from the queue it lengthens (space-offers.js).
  { pattern: /^#\/sklep(?:\/(?<tab>[a-z]+)(?:\/(?<card>[a-z]+))?)?$/, nav: 'main', tab: null, lit: 'sklep', mount: mountShop },
  // The FAQ (faq.js), or it at one of its questions.
  { pattern: /^#\/faq(?:\/(?<id>\d{1,9}))?$/, nav: 'main', tab: null, lit: 'faq', mount: mountFaq },
  // "Co nowego?" (screens/news.js): the bigger changes, every entry, or one.
  { pattern: /^#\/co-nowego(?:\/(?<at>\d{1,9}|wszystkie))?$/, nav: 'main', tab: null, lit: 'news', mount: mountNews },
  // The author's panel, from the settings of the author's account.
  { pattern: /^#\/autor$/, nav: 'main', tab: null, mount: mountAuthor },
];
const HOME = '#/walka';

let current = null; // { route, screen, view: { part } }
let lastMainHash = HOME;
let lastMainTab = 'walka';
let lastTabHash = HOME; // the last tab of the main menu, where a report's "Powrót" leads
let ticker = null;

function show(name) {
  for (const [key, view] of Object.entries(views)) view.hidden = key !== name;
  if (name !== 'loading') screenShown();
  updateSide();
  updateChatBubble();
}

// Another layout (the settings, or the window grown or shrunk past a
// computer's width): the menu and the side column as it wants them.
onLayoutChange(() => {
  showWallet(false);
  renderNav();
  updateSide();
  updateChatBubble();
});

// How a return from Google sign-in went: the server sends the browser to
// /?google=<result> (src/server/google.js).
const GOOGLE_NOTES = {
  linked: 'Połączono konto Google. Możesz już logować się przyciskiem Google.',
  // The same, and the link brought Punkty Systemu (googleNote).
  rewarded: 'Połączono konto Google. Możesz już logować się przyciskiem Google.',
  // A new account made with Google (googleNote adds its Punkty Systemu).
  created: 'Konto założone przez Google.',
  // A sign-in into an account that exists: no note, the choice of the
  // character comes as after a sign-in with the login.
  signed: null,
  // An account with test mode (src/server/accounts.js).
  linkedOnly: 'Połączono konto Google. To konto otwiera się teraz tylko przez Google.',
  taken: 'To konto Google jest już połączone z innym kontem w grze.',
  // The account in the game is linked to another Google account, which
  // stays (src/server/google.js linkGoogle).
  other: 'To konto w grze jest już połączone z innym kontem Google.',
  exists: 'Konto w grze z tym adresem e-mail już istnieje. Zaloguj się loginem i hasłem, a potem połącz Google w Ustawieniach.',
  cancelled: 'Logowanie przez Google zostało przerwane.',
  expired: 'Logowanie przez Google trwało za długo albo sesja wygasła. Spróbuj ponownie.',
  failed: 'Nie udało się zalogować przez Google. Spróbuj ponownie za chwilę.',
  unavailable: 'Logowanie przez Google jest teraz niedostępne.',
  closed: 'Zakładanie nowych kont jest wyłączone.',
};

// The note for a return from Google signed in: an account with test mode
// opens only with Google once linked, and Punkty Systemu are named.
function googleNote(result, user) {
  const linked = result === 'linked' || result === 'rewarded';
  return withPoints(t(GOOGLE_NOTES[linked && user.testMode ? 'linkedOnly' : result]), result);
}
function withPoints(note, result) {
  const points = t('{count} Punktów Systemu', { count: state.content?.emailReward ?? 10 });
  if (result === 'rewarded') return t('{note} Za połączenie: {points}.', { note, points });
  if (result === 'created') return t('{note} Na start: {points}.', { note, points });
  return note;
}

// Why Google sign-in cannot work here, or null. Google refuses browsers
// built into other apps, and a game added to the iPhone home screen keeps its
// cookies apart from Safari, where the sign-in would end.
function googleHint() {
  if (inAppBrowser()) {
    return t('Google nie pozwala logować się w przeglądarce wbudowanej w inną aplikację. Aby zalogować się przez Google, wybierz w jej menu „Otwórz w przeglądarce”.');
  }
  if (navigator.standalone === true) {
    return t('Na iPhonie logowanie przez Google działa w Safari, ale jeszcze nie w grze z ekranu głównego. Tutaj zaloguj się loginem i hasłem.');
  }
  return null;
}

// Whether the server has a Google client. In the iPhone app Google goes
// through the phone's browser (native-sign-in.js), in a build that has it,
// and only where the server offers Apple's sign-in beside it.
const googleLoginHere = (health) => health.google === true && (!inIosApp() || (health.apple === true && offersNativeSignIn()));

// A Google link of the page goes the app's own way there.
function googleTap(link) {
  return (event) => {
    if (!inIosApp()) return;
    event.preventDefault();
    withButton(event.currentTarget, () => signInNatively('google', { link }));
  };
}

// How Apple's sheet went (src/server/apple.js), as GOOGLE_NOTES for Google.
const APPLE_NOTES = {
  linked: 'Połączono konto Apple. Możesz już logować się przyciskiem Apple.',
  rewarded: 'Połączono konto Apple. Możesz już logować się przyciskiem Apple.',
  created: 'Konto założone przez Apple.',
  signed: null,
  taken: 'To konto Apple jest już połączone z innym kontem w grze.',
  other: 'To konto w grze jest już połączone z innym kontem Apple.',
  googleOnly: 'To konto otwiera się tylko przez Google.',
  exists: 'Konto w grze z tym adresem e-mail już istnieje. Zaloguj się loginem i hasłem, a potem połącz Apple w Ustawieniach.',
  expired: 'Logowanie przez Apple trwało za długo albo sesja wygasła. Spróbuj ponownie.',
  failed: 'Nie udało się zalogować przez Apple. Spróbuj ponownie za chwilę.',
  closed: 'Zakładanie nowych kont jest wyłączone.',
};

// Reads the result once and removes it from the address: of Google, and in
// the iPhone app of Apple too.
const takeGoogleResult = () => takeResult('google', GOOGLE_NOTES);
function takeResult(name, notes) {
  const params = new URLSearchParams(location.search);
  const result = params.get(name);
  if (result === null) return null;
  params.delete(name);
  const query = params.toString();
  history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}${location.hash}`);
  return result in notes ? result : 'failed';
}

// Where the last visit had a character in the game (this device's note of
// it), its two big answers are asked for at once, beside the rest, instead
// of one after another (24.12.2026): the content, in the page's language, and
// the character. One that turns out to be of no use, in another language or
// without a session, is left.
const PLAYED_KEY = 'insight-played';
let asked = null;
function notePlayed(played) {
  try {
    if (played) localStorage.setItem(PLAYED_KEY, '1');
    else localStorage.removeItem(PLAYED_KEY);
  } catch {
    // Without the browser's store the start asks as before.
  }
}
function askAhead() {
  let played = null;
  try {
    played = localStorage.getItem(PLAYED_KEY);
  } catch {
    // The same.
  }
  asked = played ? { language: language(), server: serverHere(), character: request('GET', '/api/character') } : null;
  if (!asked) return;
  asked.character.catch(() => {});
  loadContent().catch(() => {});
}

// The account, asked on the server the page plays on (server.js). One closed
// to it, or no more, sends it back to the game's own.
async function accountHere() {
  try {
    return (await request('GET', '/api/me')).user;
  } catch (error) {
    if (error.status !== 404 || serverHere() === OWN_SERVER) throw error;
    playOn(OWN_SERVER);
    return (await request('GET', '/api/me')).user;
  }
}

// The game goes on with this account: in its language, or in the one picked
// before the sign-in for it, and after a sign-in (`fresh`) on the server it
// played on last, wherever that was. Asked anew where either was another when
// it was asked: it says which server it is of, in the page's language.
async function takeAccount(user, { fresh = false } = {}) {
  const turned = await followAccount(user);
  const { servers } = user;
  // [Serwery]
  if (fresh && servers?.last) playOn(servers.last);
  // [/Serwery]
  state.user = servers && (turned || servers.here.id !== serverHere()) ? await accountHere() : user;
}

// The music and the recorded sounds, from the content.
const takeSounds = () =>
  loadContent()
    .then((content) => {
      // Szczodre Gody's music while the character's winter camp stands (December).
      setMusicWinterCheck(() => Boolean(state.character?.winterCamp));
      setMusicConfig(content.music);
      setRecordings(content.sounds);
    })
    .catch(() => {});

// Signed in a moment ago with Google or Apple, until the game has the account.
let signedIn = false;

async function start() {
  askAhead();
  const googleResult = takeGoogleResult();
  const appleResult = takeResult('apple', APPLE_NOTES);
  // A player's link (Poleć grę): its code kept for the sign-up.
  takeReferral();
  // The link the game's bot gives on Discord: kept until the account signed
  // in answers it (discord.js).
  takeDiscordLink();
  // An account made with Google from such a link has it.
  if (googleResult === 'created' || appleResult === 'created') forgetReferral();
  if ([googleResult, appleResult].some((result) => result === 'signed' || result === 'created')) signedIn = true;
  // The version this page runs, to notice a newer one later, and the page's
  // language (i18n.js): whether the server offers English, and the English
  // of the page's texts.
  const languageReady = request('GET', '/api/health')
    .catch(() => null)
    .then((health) => {
      if (health) {
        loadedVersion ??= pageVersion() ?? health.version;
        state.googleLogin = googleLoginHere(health);
        state.nativePush = health.push === true;
      }
      return prepareLanguage(health);
    });
  // The music plays from the start screen on, after the first touch, and
  // the recorded fight sounds load then too.
  languageReady.then(takeSounds);
  preloadPortraits();
  show('loading');
  $('#loading-text').textContent = t('Nawiązywanie połączenia…');
  $('#retry-button').hidden = true;
  // [Serwery]
  $('#own-server-button')?.remove();
  // [/Serwery]
  let user = null;
  let failure = null;
  const began = serverHere();
  try {
    user = await accountHere();
  } catch (error) {
    failure = error;
  }
  await languageReady;
  // How a link from the confirmation mail went (email.js).
  const emailResult = takeEmailResult();
  // The link of "Nie pamiętam hasła" (password.js): the window for a new
  // password, over the login screen or, for one signed in here, over the
  // game; setting it logs every device of its account out.
  const resetToken = takeResetToken();
  const openReset = () => openResetPassword(resetToken, (note) => (state.user ? leaveGame(note, { ok: true }) : enterAuth(note, { ok: true })));
  try {
    if (failure) throw failure;
    await takeAccount(user, { fresh: signedIn });
    signedIn = false;
    // Of the server it began on they may not have come.
    if (serverHere() !== began) takeSounds();
    await enterGame({ choose: googleResult === 'signed' || appleResult === 'signed' });
    if (googleResult && GOOGLE_NOTES[googleResult]) toast(googleNote(googleResult, user));
    if (appleResult && APPLE_NOTES[appleResult]) toast(withPoints(t(APPLE_NOTES[appleResult]), appleResult));
    if (emailResult) toast(emailResult);
    if (resetToken) openReset();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      enterAuth((googleResult && GOOGLE_NOTES[googleResult] && t(GOOGLE_NOTES[googleResult])) || (appleResult && APPLE_NOTES[appleResult] && t(APPLE_NOTES[appleResult])) || (emailResult && t('{note} Zaloguj się, żeby grać.', { note: emailResult })));
      if (resetToken) openReset();
      return;
    }
    $('#loading-text').textContent = error.message;
    $('#retry-button').hidden = false;
    // [Serwery]
    if (error.status >= 500 && serverHere() !== OWN_SERVER) offerOwnServer();
    // [/Serwery]
    screenShown();
  }
}

// `choose`: right after signing in, an account with more characters than
// one chooses the one to play first (screens/select.js). One that plays none
// of them chooses too, and one without any creates its first.
async function enterGame({ choose = false } = {}) {
  const early = !choose && asked?.language === language() && asked.server === serverHere() ? asked.character : null;
  asked = null;
  await loadContent();
  // A new account made with Google answers once that its player is 16 or
  // over (age.js).
  if (mustConfirmAge(state.user)) {
    showAge();
    return;
  }
  // A new account plays once its e-mail is confirmed (email.js).
  if (mustConfirm(state.user)) {
    showConfirm();
    return;
  }
  // The phone's notifications follow the account signed in (push.js).
  syncPush();
  try {
    if (choose) {
      const list = await call('GET', '/api/characters?with=classes');
      if (list.characters.length > 1 && !list.parked) {
        showChoice(list);
        return;
      }
    }
    await call('GET', '/api/character', undefined, { early });
  } catch (error) {
    if (error instanceof ApiError && error.code === 'age_unconfirmed') {
      state.user = { ...state.user, ageRequired: true };
      showAge();
      return;
    }
    if (error instanceof ApiError && error.code === 'email_unconfirmed') {
      state.user = { ...state.user, emailConfirmed: false, emailRequired: true };
      showConfirm();
      return;
    }
    if (error instanceof ApiError && error.code === 'no_character') {
      const list = await call('GET', '/api/characters?with=classes');
      // The test version's introduction makes a new character while the
      // player's own waits parked (offerBack).
      if (list.characters.length > 0 && !list.parked) showChoice(list);
      // [Serwery]
      else if (await serverAsked(list)) return;
      // [/Serwery]
      else showCreate(list);
      return;
    }
    throw error;
  }
  openGame();
}

// The creation of a character: the account's first, or one more beside
// those it has, with the way back to choosing among them.
function showCreate(list) {
  setMusicPlace([]);
  show('create');
  const container = $('#create-screen');
  renderCreate(
    container,
    () => {
      // A new character starts on the Walka tab.
      history.replaceState(null, '', HOME);
      openGame();
    },
    list.classes,
    // [Serwery]
    list.parked ? null : serverRow(),
    // [/Serwery]
  );
  if (list.parked) {
    if (state.user.tutorialTests) offerBack(container);
  } else if (list.characters.length > 0) {
    container.append(h('div', { class: 'create-back' }, h('button', { type: 'button', class: 'button button--world', onClick: () => showChoice(list), text: t('Wróć do wyboru postaci') })));
  }
}

// The choice of the character to play among the account's (screens/select.js).
function showChoice(list) {
  setMusicPlace([]);
  show('select');
  renderSelect($('#select-screen'), list, {
    onChoose: chooseCharacter,
    onCreate: () => showCreate(list),
    onLogout: () => signOut(true),
    // [Serwery]
    server: serverRow(),
    // [/Serwery]
  });
}

// [Serwery]
// The game's servers (screens/servers.js; src/server/servers.js), for an
// account that has more than one to go to (`servers` of GET /api/me).

// A new account chooses one before its first character (3645 A), once; one that
// chose, or has a character anywhere, is where it is. While another server does
// not answer nobody waits for it: the game begins here.
async function serverAsked(list) {
  if (list.parked || state.user.servers?.last !== null) return false;
  const answer = await call('GET', '/api/servers').catch(() => null);
  if (!answer || answer.servers.some((server) => server.own || server.away)) return false;
  showServers(answer);
  return true;
}

function showServers(answer) {
  setMusicPlace([]);
  show('servers');
  // The new server's content meanwhile, so that „Nowa postać” comes at once.
  contentAhead(answer.servers.find((server) => server.recommended).id);
  renderServers($('#servers-screen'), answer, async ({ id }) => {
    await request('POST', '/api/me/server', { server: id });
    await beginOn(id);
  });
}

// On to the first character on that server, with nothing loaded anew: of the
// game itself nothing is open yet.
async function beginOn(id) {
  const before = serverHere();
  playOn(id);
  try {
    state.user = await accountHere();
  } catch (error) {
    playOn(before);
    throw error;
  }
  await enterGame();
}

// The line of the server the page is on, with „Zmień”.
const serverRow = () => state.user?.servers && serverLine(state.user.servers.here, changeServer);

// An account without a character anywhere sees the whole choice again; one with
// a character, what it has on each.
async function changeServer() {
  const answer = await call('GET', '/api/servers');
  if (!state.character && !answer.servers.some((server) => server.own || server.away)) showServers(answer);
  else openServers(answer, { here: serverHere(), playing: Boolean(state.character), onGo: async (id) => goToServer(id) });
}

// Another server that does not answer, as the page starts: the way to the
// game's own.
function offerOwnServer() {
  $('#loading-text').textContent = t('Serwer {server} teraz nie odpowiada. Spróbuj ponownie za chwilę.', { server: serverHere() });
  $('#retry-button').after(h('button', { type: 'button', class: 'button button--world server-title', id: 'own-server-button', onClick: () => goToServer(OWN_SERVER), text: t('Przejdź na Serwer 0') }));
}
// [/Serwery]

// The account plays that character from now on: the game starts again with
// it, from the Walka tab.
async function chooseCharacter(id) {
  await request('POST', '/api/characters/choose', { id });
  await characterGone();
}

// Another of the account's characters played with one tap on its bust at
// the top of the Postać tab (players on the chat, via the author, 7.11.2026:
// "miniaturki postaci w formie ikon"): the game starts again with it, on its
// Postać tab.
async function switchCharacter(id) {
  await call('POST', '/api/characters/choose', { id });
  await characterGone('#/postac');
}

// "Zmień postać" in the Ustawienia: the game steps back to the choice.
async function changeCharacter(event) {
  await withButton(event.currentTarget, async () => {
    const list = await call('GET', '/api/characters?with=classes');
    closeSheet();
    clearInterval(ticker);
    current?.screen.unmount?.();
    current = null;
    state.character = null;
    narrate();
    showChoice(list);
  });
}

// The screen of a new account that waits for the link from its mail.
let emailUnsent = false; // the mail after the registration did not go out
function showAge() {
  setMusicPlace([]);
  show('confirm');
  renderAge($('#confirm-panel'), {
    onConfirmed: () => enterGame({ choose: true }),
    onDeleted: () => enterAuth(ageAsked().gone),
  });
}

function showConfirm() {
  setMusicPlace([]);
  show('confirm');
  renderConfirm($('#confirm-panel'), { onConfirmed: () => enterGame(), onLogout: signOut, unsent: emailUnsent });
  emailUnsent = false;
}

function openGame() {
  notePlayed(true);
  // [Serwery]
  // Where a new phone of the account opens the game.
  const { servers } = state.user;
  if (servers) tellServer(serverHere());
  if (servers && servers.last !== serverHere()) {
    servers.last = serverHere();
    request('POST', '/api/me/server', { server: servers.last }).catch(() => {});
  }
  // [/Serwery]
  // The players online first: the way back to a hidden chat button stands
  // under them (chat-bubble.js), which showing the game already asks for.
  mountOnline($('#view-game'));
  // The series of days on the left edge (1041).
  mountStreakTab($('#view-game'));
  // Szczodre Gody's calendar under it, while the calendar runs (1044).
  mountWinterTab($('#view-game'));
  // Mikołaj's gift under it, while it waits on Christmas Eve (wigilia.js).
  mountWigiliaTab($('#view-game'));
  // The sky of wishes on New Year's Eve and New Year's Day (newyear.js).
  mountNewYearTab($('#view-game'));
  // The help's bubble under them, while someone in the guild waits for the
  // character's help (guild-help.js, #364).
  mountGuildHelpBubble($('#view-game'));
  // "Na górę" over a long screen scrolled down (19.11.2026).
  mountBackToTop();
  show('game');
  for (const type of ['pointerdown', 'keydown', 'input']) document.addEventListener(type, used, { capture: true, passive: true });
  buildTopbar(openSettings);
  setPointsWays({ openSettings, logout, given: route });
  route();
  // An older account without a confirmed e-mail is invited to confirm it,
  // once the narrator is done (email.js).
  setTimeout(inviteToConfirm, 1500);
  clearInterval(ticker);
  ticker = setInterval(() => {
    const now = serverNow();
    updateTopbar(now);
    current?.screen.tick?.(now);
    // All the points to give anew come before the rest of the game, after a
    // new name alone (stat-points.js): the server answers nothing else.
    offerPointsAnew();
    if (pointsFirst()) {
      offerRename();
      return;
    }
    // Given from another device, or by the simplified mode switched on in the
    // Ustawienia over the window: the screen it kept away.
    if (!current) route();
    // The dots of the Walka's squares, as a meditation ends (combat-modes.js).
    updateCombatModes();
    watchConstruction(now);
    watchCrafting(now);
    watchStores(now);
    // A queue of orders whose work ended goes on (work-queue.js).
    watchWorkQueues(now);
    watchQuests(now);
    // A new entry of "Co nowego?" lights the ways to it (news.js).
    watchNews(now);
    // An achievement's reward waiting lights Postać's dot, asked every few
    // minutes (achievements.js).
    checkAchievements();
    checkChat();
    checkOnline();
    // The loot comes before the points to give anew, and before the rest.
    if (lootWaits()) return;
    // A new name in place of one the game does not allow comes before all
    // the rest (rename.js).
    offerRename();
    offerTrade();
    // A live card match: a challenge to answer, one sent, the move (card-duel.js).
    offerDuel();
    offerPointsReset();
    offerNameNotice();
    // The guild's Opiekun is hungry, or what its rage took, told once (keeper-news.js).
    offerKeeperNews();
    // A new week of the year, named once (weeks.js).
    offerWeekNotice();
    // The reward for days in a row, once a visit while it waits (1029).
    offerStreak();
    // Szczodre Gody's calendar after it, in its days (1044).
    offerWinter();
    // Mikołaj's gift after it, on Christmas Eve (wigilia.js).
    offerWigilia();
    // The sky of wishes on New Year's Eve and New Year's Day (newyear.js).
    offerNewYear();
    // The Punkty Systemu for a Discord account linked before they came
    // into the game, given at this visit, said once; then the link from the
    // game's bot on Discord, once (discord.js).
    offerDiscordReward();
    offerDiscordLink();
    // The request to rate the game in the Sklep Play, once, at an entry with
    // a character of level 20 or more, after the windows above (#396,
    // rating.js).
    offerRating();
    // The economical animations, once, where the phone does not keep up
    // (saving-offer.js).
    offerSaving();
    // A minute with the game on the screen (993 A, play-time.js).
    watchPlayTime();
  }, 1000);
  if (!pointsFirst()) checkChat({ now: true });
  checkPlayPurchases();
  watchSmoothness();
}

// The purchases of Punkty Systemu Google Play has that the server did not
// credit yet (the app closed in the middle of one, a promo code redeemed in
// the Sklep Play, a payment Google waited for), given to the server as the
// game starts and when the player comes back to it, as Google's guide to
// its billing asks (play-billing.js; the author's question, 7.12.2026).
// Before, only the Kup Punkty Systemu page did it, as it opened: it still
// does, and it is left to itself, as is a purchase in its window. Only in
// the app from the Sklep Play (elsewhere Google's list is empty), at most
// every 15 seconds; says only the points that came, and a purchase not
// confirmed yet waits for the next time (the server's cron reads it too).
let playLookedAt = 0;
// One Apple has just let through, as after a parent's yes.
window.addEventListener('insight-purchase', () => {
  playLookedAt = 0;
  if (state.character) checkPlayPurchases();
});
async function checkPlayPurchases() {
  // [Autorski Wgląd]
  if (location.hash.startsWith('#/sklep/wglad')) return;
  // [/Autorski Wgląd]
  if (location.hash.startsWith('#/sklep/punkty') || Date.now() - playLookedAt < 15000) return;
  playLookedAt = Date.now();
  // In the iPhone app Apple's, the same way (apple-billing.js).
  const { points, pass, elsewhere } = await (inIosApp() ? settleApplePurchases() : settlePlayPurchases());
  if (points > 0) toast(t('Dodano {points}.', { points: systemPoints(points) }));
  // [Serwery]
  else if (elsewhere) toast(t('Punkty z tego zakupu dostała Twoja postać na drugim serwerze.'));
  // [/Serwery]
  // [Autorski Wgląd]
  if (pass) passCame();
  // [/Autorski Wgląd]
}

// When a camp upgrade ends, the character is fetched again (new levels,
// faster rest, a bigger bag) and a short message says so.
let campRetryAt = 0;
function watchConstruction(now) {
  const building = state.character?.camp.construction;
  if (!building || now < building.endsAt + 1000 || now < campRetryAt) return;
  // Without a connection it tries again every 30 seconds.
  campRetryAt = now + 30000;
  call('GET', '/api/character')
    .then(() => {
      toast(t('{name}: poziom {level} gotowy.', { name: building.name, level: building.level }));
      playSound('done');
    })
    .catch((error) => toast(error.message));
}

// With the Zbieracz Systemu, when a camp store fills the character is
// fetched again: the server collects the store as it loads it, so the
// resources and the store follow at once, with no message. Without a
// connection it tries again every 30 seconds.
let storesRetryAt = 0;
function watchStores(now) {
  if (now < storesRetryAt || !filledForCollector(state.character, now)) return;
  storesRetryAt = now + 30000;
  call('GET', '/api/character', undefined, { quiet: true }).catch(() => {});
}

// When an order on the Stół rozbiórki ends, the character is fetched
// again, with the parts made, and a short message says what is ready. The
// server tells an order's extra parts only once it has ended (taken off and
// ordered again, an order would draw them anew), so the message finds them
// among the parts that came: those of the part beyond what the orders done
// since were to make.
let craftRetryAt = 0;
function watchCrafting(now) {
  const crafting = state.character?.crafting;
  const order = crafting?.queue[0];
  if (!order || now < order.endsAt + 1000 || now < craftRetryAt) return;
  craftRetryAt = now + 30000;
  const held = (view) => view?.parts.find((part) => part.name === order.part)?.count ?? 0;
  call('GET', '/api/character')
    .then(() => {
      const after = state.character.crafting;
      const made = crafting.queue
        .filter((one) => one.part === order.part && !after?.queue.some((next) => next.id === one.id))
        .reduce((sum, one) => sum + one.parts, 0);
      const bonus = held(after) - held(crafting) - made;
      const extra = bonus > 0 && bonus <= made ? t(' i {parts}', { parts: countOf(bonus, 'dodatkowa część', 'dodatkowe części', 'dodatkowych części') }) : '';
      toast(t('Stół rozbiórki skończył: {part} ×{count}{extra}.', { part: order.part, count: order.parts, extra }));
      playSound('done');
    })
    .catch((error) => toast(error.message));
}

function route() {
  if (!state.character) return;
  // Back from the payment gateway's page at the game's own address, the page
  // of the order, once (payment-wait.js).
  const paid = location.hash ? null : takePaymentReturn();
  if (paid) {
    location.replace(paid);
    return;
  }
  const hash = location.hash || HOME;
  const found = ROUTES.map((candidate) => ({ candidate, match: candidate.pattern.exec(hash) })).find(({ match }) => match);
  if (!found) {
    location.replace(HOME);
    return;
  }
  const { candidate, match } = found;
  if (candidate.redirect) {
    location.replace(candidate.redirect);
    return;
  }
  // While all the points wait to be given anew no screen of the game is drawn
  // under their window (stat-points.js) but a report's.
  if (pointsFirst() && candidate.mount !== mountReport) {
    current?.screen.unmount?.();
    current = null;
    clear($('#screen'));
    closeSheet();
    offerPointsAnew();
    return;
  }
  // A screen that keeps itself between two of its own addresses (the Salon
  // Gier's pages, screens/settlement.js) follows the new one without being
  // mounted anew: nothing to load in between, and its games keep what
  // they had.
  if (current?.route === candidate && current.screen.follow?.(match.groups ?? {})) {
    closeSheet();
    showWallet(false);
    showQuests(false);
    keepMainHash(candidate, hash);
    resetCamera();
    window.scrollTo(0, 0);
    renderNav();
    $('#screen .page-title')?.focus({ preventScroll: true });
    narrate(location.hash || hash);
    return;
  }
  current?.screen.unmount?.();
  closeSheet();
  showWallet(false);
  showQuests(false);
  keepMainHash(candidate, hash);
  // Every screen gets its own element, so a late answer meant for the
  // previous screen can only draw into a detached one.
  const container = h('div', { class: 'screen-body' });
  // The narrator's camera leaves the screen before the next one is drawn.
  resetCamera();
  clear($('#screen')).append(container);
  window.scrollTo(0, 0);
  const params = match.groups ?? {};
  // The part shown, which a screen with tabs of its own may change; the
  // computer's menu lights its shortcut.
  const view = { part: candidate.part?.(params) ?? null };
  const setPart = (id) => {
    if (view.part === id) return;
    view.part = id;
    if (current?.view === view && desktopLayout()) renderNav();
  };
  const screen = candidate.mount(container, { params, navigate, backHash: lastTabHash, setPart, switchCharacter, openSettings }) ?? {};
  current = { route: candidate, screen, view };
  inUse = false;
  // An inner region or a region can have its own music, and so can the camp
  // and the tabs with a music place (Umiejętności, Profesje). A report opened
  // right after its exploration plays the music of its result once; opened
  // again, from the Dziennik say, it keeps the usual one.
  const fresh = candidate.mount === mountReport && params.id === state.freshReport;
  if (!fresh) state.freshReport = null;
  const places = [params.area, params.region, candidate.music].filter(Boolean);
  setMusicPlace(places, fresh ? reportCache.get(params.id)?.result : null);
  prefetchMusic();
  renderNav();
  $('.page-title', container)?.focus({ preventScroll: true });
  // A new character's narrator: a card or the place to tap on this screen,
  // at the address the screen has once drawn: one that opens on a tab of
  // its own puts it in the address (the Gildia's Wyprawa, 664).
  narrate(location.hash || hash);
  offerPointsAnew();
  // The question about a bigger change, once, over a quiet screen as it is
  // put up (news-ask.js).
  askAboutChange(location.hash || hash);
}

// The main view's address, for "Powrót" and the menu's tab.
function keepMainHash(candidate, hash) {
  if (candidate.nav !== 'main') return;
  lastMainHash = candidate.kept?.(hash) ?? hash;
  if (candidate.tab) {
    lastMainTab = candidate.tab;
    lastTabHash = lastMainHash;
  }
}

function renderNav() {
  if (!current) return;
  const { route: active } = current;
  const lit = active.nav === 'main' ? active.lit ?? active.tab ?? lastMainTab : active.tab;
  updateNav({
    kind: active.nav,
    active: lit,
    part: current.view.part,
    // "Powrót": from stats, skills or the Core to the equipment, from there to the main menu.
    onBack: () => navigate(active.tab === 'equipment' ? lastMainHash : '#/postac'),
  });
  tabChosen(lit);
}

function navigate(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

// Szczodre Gody's falling snow over the whole game in the character's
// winter look (December, or the switch „Zimowy wygląd” on), at the density
// of data/winter.json (snow).
onCharacterChange((character) => setSnow(character?.winterLook ? (state.content?.winter?.snow ?? null) : null));

// The open screen drawn anew with what has changed, the page where it was.
function updateScreen() {
  inUse = false;
  inPlace($('#screen'), () => current.screen.update?.());
}
// Whether the player has done anything since the open screen was drawn, there or
// in its window: unfolded a list, moved a slider, picked a dish. Then a change of
// nothing but the stores, which the page looks at every minute as the Zbieracz
// Systemu takes them (watchStores), draws it anew no more; the camp's own screens
// show them.
let inUse = false;
const used = () => {
  inUse = true;
};

onCharacterChange((character, { stores }) => {
  if (views.game.hidden || !current) return;
  updateTopbar();
  renderNav();
  // The chat in the side column once the Społeczność opens, or its round
  // button on a phone.
  updateSide();
  updateChatBubble();
  if (!(stores && inUse && current.route.lit !== 'oboz')) updateScreen();
  // A moment later, at the page's address then: a chapter the claim of a
  // report brings begins after the report, not over it (664).
  narrateSoon();
  // The narrator's lines read: the invitation may come once he is done.
  setTimeout(inviteToConfirm, 1500);
});

// The achievements waiting changed in an answer without the character (their
// check, the window's): Postać's dot in the menu, and on the Postać screen
// its "Osiągnięcia" (achievements.js).
onAchievementsWaiting(() => {
  if (views.game.hidden || !current) return;
  renderNav();
  if (current.route.tab === 'equipment') updateScreen();
});

// Coming back to the page after a new version of the game was deployed
// reloads it, so an open page (or the installed app) never runs old code.
// A page kept in front all along (the chat, for one) looks too when the
// player goes to another screen, at most once a minute: a report of
// 12.11.2026 came from a page still running the code from before the fix
// deployed four minutes earlier. Everything that matters is on the server;
// only the music starts anew.
let loadedVersion = null;
let versionLookedAt = 0;
function reloadIfNewer() {
  if (!loadedVersion) return;
  versionLookedAt = Date.now();
  // The iPhone app carries the page's files: it fetches the new ones first.
  if (inIosApp()) {
    newVersionReady().then((ready) => ready && location.reload());
    return;
  }
  request('GET', '/api/health')
    .then((health) => {
      if (health.version !== loadedVersion && firstTimeFor(health.version)) location.reload();
    })
    .catch(() => {});
}
// Once for a version: right after a deployment a place may still serve the
// page of the version before, and the page must not load again every minute.
const RELOADED_KEY = 'insight-reloaded-for';
function firstTimeFor(version) {
  try {
    if (sessionStorage.getItem(RELOADED_KEY) === version) return false;
    sessionStorage.setItem(RELOADED_KEY, version);
  } catch {
    // Without the browser's store it loads again, as before.
  }
  return true;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') reloadIfNewer();
});
window.addEventListener('hashchange', () => {
  if (Date.now() - versionLookedAt > 60000) reloadIfNewer();
});
// A page left on the chat all along looks every two minutes too, while
// nothing is typed there (the author, 18.11.2026: a moderator's phone had no
// „Administracja” tab an hour after 0.4.32 brought it, its page still the
// one from before).
setInterval(() => {
  if (document.visibilityState !== 'visible' || !/^#\/(czat|spolecznosc)/.test(location.hash)) return;
  const typing = [...document.querySelectorAll('input[type="text"], input:not([type]), textarea')].some((field) => field.value.trim() !== '');
  if (!typing) reloadIfNewer();
}, 120000);

// Coming back to the page (for example after the hunt timer ran out) refreshes
// the character, so timers and HP follow the server again.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.character && !views.game.hidden) {
    call('GET', '/api/character').catch((error) => toast(error.message));
    if (!pointsFirst()) checkChat({ now: true });
    checkPlayPurchases();
  }
});

// A Drużyna's exploration moved by another member's "Przewiń" (the trip's
// shared timer, src/server/time.js), or one the leader sent the character
// on (parties.js): the chat's check hears its end, and the character is
// fetched again whenever it is not the activity the page shows
// (activity-sync.js), so the timers and the Walka screen follow. Before
// 10.11.2026 only a trip the page showed already was followed, and a
// member sent out while its page showed it at home stayed there.
onActivityEnds((endsAt) => {
  if (!state.character || !activityMoved(state.character.activity, endsAt)) return;
  call('GET', '/api/character').catch(() => {});
});

// Someone wrote in the chat, or the player read it: the bar shows it. A
// Wymiana proposed asks in a sheet.
onChatNews(() => {
  if (views.game.hidden) return;
  renderNav();
  offerTrade();
});

window.addEventListener('hashchange', route);

// A volume slider for the settings, from 0 (silence) to 100%. `preview`
// plays a sample when the finger lets go.
function volumeRow(id, label, value, change, preview) {
  const output = h('output', { class: 'volume-value', for: id });
  const slider = h('input', {
    type: 'range',
    id,
    class: 'duration-slider volume-slider',
    min: 0,
    max: 100,
    step: 5,
    value,
    onInput: () => {
      change(Number(slider.value));
      show();
    },
    onChange: () => preview?.(),
  });
  const show = () => {
    output.textContent = slider.value === '0' ? t('wył.') : `${slider.value}%`;
    slider.setAttribute('aria-valuetext', slider.value === '0' ? t('wyłączone') : `${slider.value}%`);
    slider.style.setProperty('--fill', `${slider.value}%`);
  };
  show();
  return h('div', { class: 'status-row status-row--volume' }, h('dt', {}, h('label', { for: id, text: label })), h('dd', {}, slider, output));
}

// "Muzyka": a switch that turns the music off for good, not only down (the
// author, 10.11.2026: „Opcja wyłączenia nie tylko wyciszenia głośności
// muzyki, by można było słuchać swojej.”), with a line on what it is for,
// and under it, while the music is on, its volume. Off, no track downloads
// or plays (music.js) and the game's sounds leave the phone's other audio
// playing where the phone lets them (sound.js).
function musicRows() {
  const volume = volumeRow('music-volume', t('Głośność muzyki'), musicVolume(), setMusicVolume);
  volume.hidden = !musicOn();
  // The same switch as "Głos narratora" and "Animacje" (ui.js).
  const toggle = switchButton('music-label', musicOn, setMusicOn, [t('Włączona'), t('Wyłączona')]);
  toggle.setAttribute('aria-describedby', 'music-hint');
  // After the switch's own listener, which has set it.
  toggle.addEventListener('click', () => {
    volume.hidden = !musicOn();
  });
  return [
    h(
      'div',
      { class: 'status-row status-row--hinted' },
      h('dt', { id: 'music-label', text: t('Muzyka') }),
      h('dd', {}, toggle),
      h('dd', { class: 'status-hint', id: 'music-hint', text: t('Wyłącz, żeby słuchać własnej muzyki: gra nie będzie wtedy pobierać ani odtwarzać swojej.') }),
    ),
    volume,
  ];
}

// The size of the game on the screen (zoom.js): "−" takes it farther, "+"
// closer, 5% at a time.
// "Układ ekranu" (473 A): the computer's layout on its own on a wide screen
// with a mouse, or the phone's or the computer's always, on this device.
const LAYOUTS = [
  { id: 'auto', name: 'Sam' },
  { id: 'phone', name: 'Telefon' },
  { id: 'desktop', name: 'Komputer' },
];

function layoutRow() {
  const buttons = LAYOUTS.map((layout) =>
    h('button', {
      type: 'button',
      class: 'segmented-option',
      'aria-pressed': String(layoutChoice() === layout.id),
      text: t(layout.name),
      onClick: () => {
        setLayoutChoice(layout.id);
        for (const [index, button] of buttons.entries()) button.setAttribute('aria-pressed', String(LAYOUTS[index].id === layoutChoice()));
      },
    }),
  );
  return h(
    'div',
    { class: 'status-row status-row--layout' },
    h('dt', { id: 'layout-label', text: t('Układ ekranu') }),
    h('dd', {}, h('div', { class: 'segmented segmented--three', role: 'group', 'aria-labelledby': 'layout-label' }, buttons)),
  );
}

// "Widok eksploracji" (explore-compact.js), for the character in play. The
// Eksploracja and its report under the settings are drawn anew once these
// close.
function exploreViewRow() {
  const names = { basic: t('Podstawowy'), alternative: t('Alternatywny') };
  const shown = exploreView();
  let waits = false;
  const buttons = EXPLORE_VIEWS.map((choice) =>
    h('button', {
      type: 'button',
      class: 'segmented-option',
      text: names[choice],
      onClick: () => {
        setExploreView(choice);
        show();
        if (waits || ![mountCombat, mountReport].includes(current?.route.mount)) return;
        waits = true;
        const under = current;
        afterSheet(() => {
          if (current === under && exploreView() !== shown) route();
        });
      },
    }),
  );
  const show = () => buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(EXPLORE_VIEWS[index] === exploreView())));
  show();
  return h(
    'div',
    { class: 'status-row status-row--hinted status-row--motion' },
    h('dt', { id: 'explore-view-label', text: t('Widok eksploracji') }),
    h('dd', {}, h('div', { class: 'segmented', role: 'group', 'aria-labelledby': 'explore-view-label', 'aria-describedby': 'explore-view-hint' }, buttons)),
    h('dd', { class: 'status-hint', id: 'explore-view-hint', text: t('Podstawowy mieści się na jednym ekranie. Alternatywny pokazuje wszystko od razu, jedno pod drugim.') }),
  );
}

function zoomRow() {
  const output = h('output', { class: 'zoom-value', 'aria-live': 'polite' });
  const step = (direction) => {
    stepZoom(direction);
    show();
  };
  const farther = h('button', { type: 'button', class: 'zoom-button', 'aria-label': t('Oddal widok'), onClick: () => step(-1) }, icon('minus', { size: 20 }));
  const closer = h('button', { type: 'button', class: 'zoom-button', 'aria-label': t('Przybliż widok'), onClick: () => step(1) }, icon('plus', { size: 20 }));
  const show = () => {
    output.textContent = `${zoomLevel()}%`;
    farther.disabled = zoomLevel() <= ZOOM_MIN;
    closer.disabled = zoomLevel() >= zoomMost();
  };
  show();
  return h(
    'div',
    { class: 'status-row status-row--zoom' },
    h('dt', { id: 'zoom-label', text: t('Widok') }),
    h('dd', {}, h('div', { class: 'zoom-control', role: 'group', 'aria-labelledby': 'zoom-label' }, farther, output, closer)),
  );
}

// The look of the character: a free change of its portrait and voice.
function lookRow() {
  const buttons = state.content.appearances.map((appearance) =>
    h('button', {
      type: 'button',
      class: 'segmented-option',
      'aria-pressed': String(state.character.appearance === appearance.id),
      text: appearance.name,
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          await call('POST', '/api/character/appearance', { appearance: appearance.id });
          for (const [index, button] of buttons.entries()) {
            button.setAttribute('aria-pressed', String(state.content.appearances[index].id === state.character.appearance));
          }
        }),
    }),
  );
  return h(
    'div',
    { class: 'status-row status-row--look' },
    h('dt', { id: 'look-label', text: t('Wygląd') }),
    h('dd', {}, h('div', { class: 'segmented', role: 'group', 'aria-labelledby': 'look-label' }, buttons)),
  );
}

// The character's name, with its one free change (the author:
// "jednorazowo, po czym opcja się blokuje") and then every next one for
// Punkty Systemu, its price on the button (#434).
function nameRow() {
  const names = state.content.chat.names;
  return h(
    'div',
    { class: 'status-row status-row--name' },
    h('dt', { text: t('Postać') }),
    h(
      'dd',
      {},
      h('span', { class: 'status-name', text: state.character.name }),
      h('button', {
        type: 'button',
        class: 'button button--world button--small status-rename',
        text: state.character.canRename ? names.change : names.used.replace('{price}', () => formatNumber(names.price)),
        onClick: openNameChange,
      }),
    ),
  );
}

// The skin tone of the portrait: a free change, like the look.
function skinRow() {
  const dots = skinSwatches(state.character.skin, async (skin, dot) => {
    let done = false;
    await withButton(dot, async () => {
      await call('POST', '/api/character/skin', { skin });
      done = true;
    });
    return done;
  });
  return h(
    'div',
    { class: 'status-row status-row--skin' },
    h('dt', { id: 'skin-label', text: t('Kolor skóry') }),
    h('dd', {}, h('div', { class: 'skin-swatches', role: 'radiogroup', 'aria-labelledby': 'skin-label' }, dots)),
  );
}

// „Zimowy wygląd” (the author, 1.12.2026: „jeśli gracz zdobędzie wszystkie
// okienka od 1 do 24 grudnia to powinien móc przełączać tryb gry na zimowy
// jeśli chce (w sensie wygląd Osady, Obozu itp. bez mechanik gry”): for a
// character that took all the windows of Szczodre Gody, the Obóz and the
// Osada under snow outside December too, with the lights and the falling
// snow; the look only. In December the winter look stands for everyone.
function winterLookRow() {
  const words = state.content?.winter?.texts;
  if (!state.character?.winterLookSwitch || !words) return null;
  const toggle = h('button', { type: 'button', class: 'toggle', role: 'switch', 'aria-labelledby': 'winter-look-label', 'aria-describedby': 'winter-look-hint' });
  const show = () => {
    const on = Boolean(state.character?.winterLookSwitch?.on);
    toggle.setAttribute('aria-checked', String(on));
    toggle.textContent = on ? t('Włączony') : t('Wyłączony');
  };
  toggle.addEventListener('click', () =>
    withButton(toggle, async () => {
      await call('POST', '/api/winter/look', { on: !state.character.winterLookSwitch.on });
      show();
    }),
  );
  show();
  return h(
    'div',
    { class: 'status-row status-row--hinted' },
    h('dt', { id: 'winter-look-label', text: words.lookLabel }),
    h('dd', {}, toggle),
    h('dd', { class: 'status-hint', id: 'winter-look-hint', text: words.lookHint }),
  );
}

// Google sign-in for this account: linked, or a button that links it.
function googleRow() {
  if (!state.user.google && (!state.googleLogin || googleHint())) return null;
  return h(
    'div',
    { class: 'status-row status-row--google' },
    h('dt', { text: 'Google' }),
    h(
      'dd',
      {},
      state.user.google
        ? h('span', { class: 'status-ok', text: t('Połączone') })
        : h(
            'a',
            { class: 'google-button google-button--small', href: '/api/auth/google/start?mode=link', onClick: inIosApp() && !state.user.testMode ? googleTap(true) : confirmGoogleOnly },
            h('img', { class: 'google-logo', src: '/google-g.svg', alt: '', width: 18, height: 18 }),
            t('Połącz z Google'),
          ),
    ),
  );
}

// Apple's, in the iPhone app where the server offers it (native-sign-in.js).
function appleRow() {
  if (!inIosApp() || (!state.user.apple && !state.googleLogin)) return null;
  return h(
    'div',
    { class: 'status-row status-row--google' },
    h('dt', { text: 'Apple' }),
    h(
      'dd',
      {},
      state.user.apple
        ? h('span', { class: 'status-ok', text: t('Połączone') })
        : h(
            'button',
            { type: 'button', class: 'button button--world button--small', onClick: (event) => withButton(event.currentTarget, () => signInNatively('apple', { link: true })) },
            t('Połącz'),
          ),
    ),
  );
}

// "Wymiana" (screens/trade.js): whether the player takes trades, and the
// players it takes none from, each with "Odblokuj". From the Społeczność on.
function tradeRows() {
  if (!isUnlocked('community')) return null;
  let off = false;
  const toggle = h('button', { type: 'button', class: 'toggle', role: 'switch', 'aria-labelledby': 'trade-label', 'aria-checked': 'false', disabled: true, text: '…' });
  const blocked = h('div', { class: 'status-row status-row--trade-blocked', hidden: true });
  const show = (settings) => {
    off = settings.off;
    toggle.disabled = false;
    toggle.setAttribute('aria-checked', String(!off));
    toggle.textContent = off ? t('Wyłączona') : t('Włączona');
    blocked.hidden = settings.blocked.length === 0;
    fill(
      blocked,
      h('dt', { text: t('Zablokowane wymiany') }),
      h(
        'dd',
        {},
        h(
          'ul',
          { class: 'trade-blocked' },
          settings.blocked.map((entry) =>
            h(
              'li',
              {},
              h('span', { text: entry.name }),
              h('button', {
                type: 'button',
                class: 'button button--world button--small',
                text: t('Odblokuj'),
                onClick: (event) => withButton(event.currentTarget, async () => show(await call('POST', '/api/trade/block', { user: entry.user, blocked: false }))),
              }),
            ),
          ),
        ),
      ),
    );
  };
  toggle.addEventListener('click', () => withButton(toggle, async () => show(await call('POST', '/api/trade/settings', { off: !off }))));
  call('GET', '/api/trade/settings').then(show, () => {
    toggle.textContent = t('brak połączenia');
  });
  return [h('div', { class: 'status-row' }, h('dt', { id: 'trade-label', text: t('Wymiana') }), h('dd', {}, toggle)), blocked];
}

// "Pomijaj objaśnienia narratora" (the account's, so for each of its
// characters and on every device): the narrator passes each of its chapters
// as their "Pomiń objaśnienie" does, and a new character starts as after
// "Pomiń wprowadzenie" (narrator.js, src/server/tutorial.js). Turned on, it
// passes at once what the narrator is telling now. The line under it says
// what it does (data/tutorial.json, skipSetting).
function tutorialsRow() {
  const setting = state.content.tutorial.skipSetting;
  const toggle = h('button', { type: 'button', class: 'toggle', role: 'switch', 'aria-labelledby': 'tutorials-label', 'aria-describedby': 'tutorials-hint' });
  const show = () => {
    const on = Boolean(state.user.skipTutorials);
    toggle.setAttribute('aria-checked', String(on));
    toggle.textContent = on ? t('Włączone') : t('Wyłączone');
  };
  toggle.addEventListener('click', () =>
    withButton(toggle, async () => {
      const { skip } = await call('POST', '/api/tutorial/settings', { skip: !state.user.skipTutorials });
      state.user = { ...state.user, skipTutorials: skip };
      show();
      if (skip) passTold();
    }),
  );
  show();
  return h(
    'div',
    { class: 'status-row status-row--hinted' },
    h('dt', { id: 'tutorials-label', text: setting.label }),
    h('dd', {}, toggle),
    h('dd', { class: 'status-hint', id: 'tutorials-hint', text: setting.hint }),
  );
}

// "Tryb uproszczony" (1690 A, 1692 B, 1693 A, accepted by the author on
// 12.12.2026: „w Ustawieniach opcja włączenia trybu uproszczonego”), kept
// with the character (POST /api/character/simple), so that it holds on
// every device; off until switched on (power.js).
function simpleRow() {
  const toggle = h('button', { type: 'button', class: 'toggle', role: 'switch', 'aria-labelledby': 'simple-label', 'aria-describedby': 'simple-hint' });
  const show = () => {
    const on = Boolean(state.character?.simpleMode);
    toggle.setAttribute('aria-checked', String(on));
    toggle.textContent = on ? t('Włączony') : t('Wyłączony');
  };
  toggle.addEventListener('click', () =>
    withButton(toggle, async () => {
      await call('POST', '/api/character/simple', { on: !state.character.simpleMode });
      show();
    }),
  );
  show();
  return h(
    'div',
    { class: 'status-row status-row--hinted' },
    h('dt', { id: 'simple-label', text: t('Tryb uproszczony') }),
    h('dd', {}, toggle),
    h('dd', {
      class: 'status-hint',
      id: 'simple-hint',
      text: t('Przedmioty pokazują swoją Moc i to, czy są lepsze od założonych. Statystyki pokazują Moc postaci, a strony Towarzyszy ich Moc. Punkty rozdają się same. Wszystkie liczby są dalej pod „Szczegóły”.'),
    }),
  );
}

// An account with test mode opens only with Google once linked, so the
// player is asked first.
async function confirmGoogleOnly(event) {
  if (!state.user.testMode) return;
  event.preventDefault();
  const { href } = event.currentTarget;
  const sure = await confirmAction({
    title: t('Połączyć z Google?'),
    text: t('To konto ma tryb testowy. Po połączeniu otworzy się już tylko przez Google, bez hasła, a na innych urządzeniach się wyloguje.'),
    confirmLabel: t('Połącz'),
  });
  if (sure && inIosApp()) await signInNatively('google', { link: true });
  else if (sure) location.href = href;
}

function openSettings() {
  const version = h('dd', { text: '…' });
  // Shown only while the server allows test mode ("Pomiń czas" and the like).
  const testToggle =
    state.user.testMode &&
    h('button', {
      type: 'button',
      class: 'toggle',
      role: 'switch',
      'aria-checked': testModeOn(),
      'aria-labelledby': 'test-mode-label',
      onClick: () => {
        setTestMode(!testModeOn());
        testToggle.setAttribute('aria-checked', String(testModeOn()));
        testToggle.textContent = testModeOn() ? t('Włączony') : t('Wyłączony');
        current?.screen.update?.();
      },
      text: testModeOn() ? t('Włączony') : t('Wyłączony'),
    });
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Ustawienia') }),
    // The reports and System messages: the Dziennik has no tab in the bottom
    // bar.
    h('a', { class: 'button button--world settings-journal', href: '#/dziennik', onClick: closeSheet }, icon('book', { size: 20 }), t('Dziennik')),
    // The narrator's lines to read again (1039).
    state.character && h('a', { class: 'button button--world settings-journal', href: '#/samouczki', onClick: closeSheet }, icon('scroll', { size: 20 }), t('Samouczki')),
    // "Zmień postać" above "Zgłoś błąd", not at the bottom (the author,
    // 7.11.2026: "Daj przycisk Zmień postać nad Zgłoś błąd zamiast na samym
    // dole").
    h('button', { type: 'button', class: 'button button--world', onClick: changeCharacter, text: t('Zmień postać') }),
    // [Serwery]
    serverRow(),
    // [/Serwery]
    h('button', { type: 'button', class: 'button button--world', onClick: openBugReport, text: t('Zgłoś błąd') }),
    h(
      'dl',
      { class: 'status-list' },
      // PL | EN, where the server offers English (i18n.js).
      languageRow(),
      // Under the language (1693 A), for the character in play.
      state.character && simpleRow(),
      layoutOffered() && layoutRow(),
      h('div', { class: 'status-row' }, h('dt', { text: t('Konto') }), h('dd', { text: state.user.login })),
      // The account's name for the chat (832 A).
      accountNameRow(),
      emailRow(),
      passwordRow(),
      nameRow(),
      lookRow(),
      skinRow(),
      // „Zimowy wygląd”, once earned by all the windows of Szczodre Gody.
      winterLookRow(),
      googleRow(),
      appleRow(),
      // The game's Discord server, by its invite link, and the Discord
      // account linked for its draws (discord.js).
      discordRow(),
      discordLinkRow(),
      // The game's Facebook, TikTok and Wattpad, right below (social.js).
      socialRows(),
      // "Ocena gry": the game's page in the Sklep Play, in the app from it
      // (#396, rating.js).
      ratingRow(),
      musicRows(),
      volumeRow('effects-volume', t('Efekty dźwiękowe'), effectsVolume(), setEffectsVolume, () => playSound('system')),
      h('div', { class: 'status-row' }, h('dt', { id: 'voice-label', text: t('Głos narratora') }), h('dd', {}, voiceSwitch('voice-label'))),
      tutorialsRow(),
      h(
        'div',
        { class: 'status-row status-row--hinted status-row--motion' },
        h('dt', { id: 'motion-label', text: t('Animacje') }),
        h('dd', {}, motionSwitch('motion-label')),
        h('dd', { class: 'status-hint', id: 'motion-label-hint', text: t('Oszczędne wyłączają padający śnieg oraz iskry i ślady innych z Twojej drużyny na wyprawie.') }),
      ),
      state.character && compactOffered() && exploreViewRow(),
      // The Obóz up there or below, and the places on the top bar beside these settings
      // (shortcut.js).
      state.character &&
        shortcutRows(() => {
          updateTopbar();
          renderNav();
        }),
      chatBubbleRow(),
      pushRow(),
      tradeRows(),
      zoomOffered() && zoomRow(),
      testToggle && h('div', { class: 'status-row' }, h('dt', { id: 'test-mode-label', text: t('Tryb testowy') }), h('dd', {}, testToggle)),
      giftCodeRow(),
      h('div', { class: 'status-row' }, h('dt', { text: t('Dokumenty') }), h('dd', {}, legalLinks())),
      h('div', { class: 'status-row' }, h('dt', { text: t('Wersja gry') }), version),
    ),
    state.user.tutorialTests && h('button', { type: 'button', class: 'button button--system', onClick: openTutorialTests, text: t('Testuj samouczki') }),
    state.user.tutorialTests && h('button', { type: 'button', class: 'button button--system', onClick: openEventTests, text: t('Testuj zdarzenia') }),
    state.user.tutorialTests && state.character && h('button', { type: 'button', class: 'button button--system', onClick: () => openEvolutionTests().catch((error) => toast(error.message)), text: t('Testuj ewolucję') }),
    state.user.tutorialTests && state.character && h('button', { type: 'button', class: 'button button--system', onClick: openSettlementTests, text: t('Testuj Osadę') }),
    installButton(),
    state.user.author &&
      h('a', {
        class: `button button--system${state.user.bugReports > 0 ? ' settings-author--news' : ''}`,
        href: '#/autor',
        onClick: closeSheet,
        text: state.user.bugReports > 0 ? t('Panel autora · nowe zgłoszenia: {count}', { count: state.user.bugReports }) : t('Panel autora'),
      }),
    h('button', { type: 'button', class: 'button button--world', onClick: logout, text: t('Wyloguj się') }),
    h('button', { type: 'button', class: 'button button--danger', onClick: deleteCharacter, text: t('Usuń postać') }),
    h('button', { type: 'button', class: 'button button--danger', onClick: deleteAccount, text: t('Usuń konto') }),
  );
  request('GET', '/api/health')
    .then((health) => {
      version.textContent = health.version;
    })
    .catch(() => {
      version.textContent = t('brak połączenia');
    });
}

// "Język" (490–497 A): PL | EN for the account, where the server offers
// English; the page loads again in the language chosen (i18n.js).
function languageRow() {
  const choice = languageSwitch({ labelledBy: 'language-label', signedIn: true });
  if (!choice) return null;
  return h('div', { class: 'status-row status-row--language' }, h('dt', { id: 'language-label', text: t('Język') }), h('dd', {}, choice));
}

// "Zgłoś błąd" (the author: "Trzeba dodac przycisk Zgłoś błąd i zeby
// przychodzil mi w Panel Autora"): what went wrong, in the player's words;
// the server adds the game's version and the character, and this the screen
// the player was on under the settings and the notifications' state
// (pushDiagnosis: a report that they would not switch on, 12.11.2026, could
// not say why), and how smoothly the game runs there. A screenshot may go with it (screenshot.js), and then the
// report goes as a form; not from an account whose e-mail waits for
// confirmation, as the server takes none from it.
function openBugReport() {
  const screen = location.hash;
  const smooth = smoothFacts();
  const text = h('textarea', { class: 'bug-text', id: 'bug-text', rows: '6', maxlength: '2000', placeholder: t('Np. po stuknięciu „Wyrusz” ekran przestał reagować.') });
  const shot = state.user?.emailRequired && !state.user?.emailConfirmed ? null : screenshotPicker();
  const report = async () => {
    // The version this page runs, which a page kept open since before a
    // deploy shows apart from the server's (the report's own version).
    // Under the line on how smoothly the game runs, which the player reads
    // in this window (3069 A, smoothness-words.js).
    const details = `${smoothLine(smooth)}\n${[`page ${loadedVersion ?? '?'}`, await pushDiagnosis().catch(() => null)].filter(Boolean).join('; ')}`;
    const image = shot ? await shot.image() : null;
    if (!image) return { text: text.value, screen, details };
    const form = new FormData();
    form.append('text', text.value);
    form.append('screen', screen);
    if (details) form.append('details', details);
    form.append('image', image, 'zrzut-ekranu.jpg');
    return form;
  };
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Zgłoś błąd') }),
    h('p', { class: 'sheet-text', text: t('Opisz, co się stało i co było wtedy na ekranie. Gra sama dołączy numer wersji, ekran, na którym jesteś, Twoją postać i stan powiadomień.') }),
    h('label', { class: 'field-label', for: 'bug-text', text: t('Opis błędu') }),
    text,
    shot?.element ?? null,
    h('p', { class: 'muted small bug-smooth', text: `${t('Zgłoszenie powie też, jak płynnie działa tu gra.')} ${smoothLine(smooth, t)}` }),
    h(
      'div',
      { class: 'sheet-actions' },
      h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }),
      h('button', {
        type: 'button',
        class: 'button button--system',
        text: t('Wyślij'),
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            await call('POST', '/api/bug-reports', await report());
            closeSheet();
            toast(t('Dzięki! Zgłoszenie trafiło do autora gry.'));
          }),
      }),
    ),
  );
  text.focus();
}

async function logout(event) {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await signOut(true);
  } catch {
    button.disabled = false;
  }
}

// `rethrow`: the button that asked for it is enabled again on a failure.
async function signOut(rethrow = false) {
  try {
    // This phone stops getting the account's notifications.
    await stopPush();
    await request('POST', '/api/auth/logout');
    leaveGame();
  } catch (error) {
    toast(error.message);
    if (rethrow === true) throw error;
  }
}

// Removes the account for good after its login is typed in, and goes back to
// signing in (Google Play asks for this path inside the app).
async function deleteAccount() {
  const { login } = state.user;
  const sure = await confirmAction({
    title: t('Usunąć konto?'),
    text: t('Konto {login} zniknie na zawsze razem ze wszystkimi postaciami, przedmiotami, raportami i obozem. Tego nie da się cofnąć.', { login }),
    confirmLabel: t('Usuń konto'),
    danger: true,
    typed: login,
  });
  if (!sure) return;
  try {
    await request('DELETE', '/api/me', { login });
    stopPush();
    leaveGame();
    toast(t('Konto zostało usunięte.'));
  } catch (error) {
    toast(error.message);
  }
}

// Removes the character after a question; the account stays.
// "Testuj samouczki" on the test version (testing.js): every tutorial from
// its start, in the order the game brings them. The introduction needs a new
// character, so the player's own waits aside until "Wróć do postaci".
async function openTutorialTests() {
  let parked;
  try {
    ({ parked } = await call('GET', '/api/test/tutorials'));
  } catch (error) {
    toast(error.message);
    return;
  }
  const told = Boolean(state.character.tutorial);
  // The level a part opens at, for its row's words; none where the game has
  // the part switched off, and its row does nothing then.
  const from = (id) => ({ level: unlockInfo(id)?.level ?? unlockInfo(id)?.classLevel ?? '–' });
  const row = (title, note, run, ready) =>
    h(
      'li',
      { class: 'tutorial-test' },
      h('div', { class: 'tutorial-test-text' }, h('strong', { text: title }), h('span', { class: 'muted', text: note })),
      h('button', { type: 'button', class: 'button button--system button--small', text: t('Od nowa'), disabled: !ready, onClick: run }),
    );
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Testuj samouczki') }),
    h('p', { class: 'sheet-text', text: t('Na wersji testowej każdy samouczek zaczniesz tu od początku.') }),
    // With "Pomijaj objaśnienia narratora" on, the narrator passes them too.
    state.user.skipTutorials &&
      h('p', { class: 'sheet-text', text: t('Przełącznik „{label}” jest włączony, więc samouczki miną bez słowa. Wyłącz go w Ustawieniach, żeby je obejrzeć.', { label: state.content.tutorial.skipSetting.label }) }),
    parked && backButton(parked),
    h(
      'ul',
      { class: 'tutorial-tests' },
      row(
        t('Wprowadzenie'),
        parked ? t('Trwa na postaci testowej, {name} czeka z boku.', { name: parked.name }) : t('Nowa postać testowa od pierwszej karty. Twoja postać poczeka z boku.'),
        testIntroduction,
        !parked,
      ),
      row(t('Objaśnienie Szybkiego Polowania'), t('Od {level}. poziomu postaci.', from('quick-hunts')), repeatQuickHuntsTour, told && isUnlocked('quick-hunts')),
      row(t('Objaśnienie Portali'), t('Od {level}. poziomu postaci. Pokonane stopnie zostają.', from('portals')), repeatPortalsTour, told && isUnlocked('portals')),
      row(t('Objaśnienie zakładki Gracze'), t('Od {level}. poziomu postaci.', from('community')), repeatCommunityTour, told && isUnlocked('community')),
      row(t('Objaśnienie Umiejętności'), t('Od {level}. poziomu klasy. Postać zapomni wybrane umiejętności.', from('skills')), repeatSkillsTour, told && isUnlocked('skills')),
      row(t('Objaśnienie Profesji'), t('Od {level}. poziomu postaci. Poziomy profesji zostają.', from('professions')), repeatProfessionsTour, told && Boolean(state.character.professions)),
      row(t('Objaśnienie Rzemiosła'), t('Od {level}. poziomu postaci. Poziomy profesji zostają.', from('crafting')), repeatCraftingTour, told && Boolean(state.character.professions?.workshop)),
      row(t('Objaśnienie Osady'), t('Od {level}. poziomu postaci.', from('settlement')), repeatSettlementTour, told && Boolean(state.character.settlementOpen)),
      row(t('Objaśnienie Górnictwa i Jubilerstwa'), t('Od {level}. poziomu postaci. Poziomy profesji zostają.', from('mining')), repeatMiningTour, told && isUnlocked('mining')),
      row(t('Objaśnienie Labiryntu'), t('Od {level}. poziomu postaci. Dzisiejszy Labirynt zostaje.', from('labyrinth')), repeatLabyrinthTour, told && Boolean(state.character.settlementOpen) && isUnlocked('labyrinth')),
      row(t('Objaśnienie Ewolucji'), t('Od {level}. poziomu klasy, dopóki ewolucja nie jest wybrana.', from('evolution')), repeatEvolutionTour, told && (state.character.evolution?.choices.length ?? 0) > 0),
      row(t('Objaśnienie Wież'), t('Od {level}. poziomu postaci.', from('towers')), repeatTowersTour, told && isUnlocked('towers')),
      // The lines of places (646, 647 and those of 6.11.2026), each told on
      // its first look; the Gildia's all together.
      row(t('Gildia'), t('W gildii, przy pierwszym spojrzeniu na jej stronę i na każdą jej zakładkę.'), repeatGuildTour, told && Boolean(state.character.guildTag)),
      row(t('Warownia'), t('Gdy obóz jest Warownią, przy wejściu do obozu.'), repeatFortressTour, told && Boolean(state.character.camp?.cornerstone?.fortress?.stands)),
      row(t('Kamień węgielny'), t('Po objaśnieniu Osady, przy wejściu do obozu, dopóki obóz nie jest Warownią.'), repeatCornerstoneTour, told && Boolean(state.character.settlementOpen && state.character.camp?.cornerstone?.fortress && !state.character.camp.cornerstone.fortress.stands)),
      row(t('Przymierze'), t('Od {level}. poziomu postaci, przy wejściu do zakładki Gracze.', from('party')), repeatPartyTour, told && isUnlocked('party')),
      row(t('Trudna wyprawa'), t('Od {level}. poziomu postaci, przy wejściu na miejsce wyprawy.', { level: state.content.hardFrom }), repeatHardHuntTour, told && Boolean(state.character.hardHunt)),
      row(t('Skrzynia Konta'), t('Przy wejściu do Skrzyni Konta w obozie.'), repeatAccountChestTour, told),
      // [Bractwa]
      worldOn() && row(state.content.brotherhoodsGlade.name, t('Przy wejściu na polanę i na Łowisko.'), repeatBrotherhoodsTour, told && Boolean(state.character.settlementOpen)),
      // [/Bractwa]
      state.content.invasions && row(t('Najazdy'), t('Od {level}. poziomu postaci, przy wejściu w Najazdy i po otwarciu Szczeliny.', from('arena')), repeatInvasionsTour, told && isUnlocked('arena')),
      row(t('Porażka'), t('Przy pierwszym raporcie z wyprawy zakończonej porażką.'), repeatFaintTour, told),
      row(t('Szczodre Gody'), t('W grudniu: powitanie i zimowe zadania, pierwsze zimowe zadanie i ostatnie okienko kalendarza.'), repeatWinterTour, told),
      state.content.winter?.newyear && row(t('Sylwester i Nowy Rok'), t('31 grudnia przed oknem Nieba życzeń i po północy.'), repeatNewYearTour, told),
    ),
  );
}

// "Testuj zdarzenia" on the test version (testing.js): the event chosen
// here comes at the end of the next exploration that ends as planned,
// without the draw, in the case chosen with it or in a drawn one, or with
// an ending of an option chosen (in a case that leads to it).
async function openEventTests() {
  let data;
  try {
    data = await call('GET', '/api/test/events');
  } catch (error) {
    toast(error.message);
    return;
  }
  const choose = (eventId, caseId = null, endingId = null) => async (event) => {
    await withButton(event.currentTarget, async () => {
      const { next } = await call('POST', '/api/test/events', { eventId, caseId, endingId });
      toast(next ? t('Zdarzenie przyjdzie po następnej wyprawie, przy „Odbierz raport”.') : t('Zdarzenia znów losują się jak w grze.'));
      closeSheet();
    });
  };
  const chosen = (eventId, caseId, endingId) =>
    data.next?.eventId === eventId && (endingId ? data.next.endingId === endingId : data.next.caseId === caseId && !data.next.endingId);
  const pick = (eventId, caseId, text, endingId = null) =>
    h('button', {
      type: 'button',
      class: 'button button--system button--small',
      text: chosen(eventId, caseId, endingId) ? t('{text} (wybrane)', { text }) : text,
      disabled: chosen(eventId, caseId, endingId),
      onClick: choose(eventId, caseId, endingId),
    });
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Testuj zdarzenia') }),
    h('p', {
      class: 'sheet-text',
      text: t('Wybrane zdarzenie przyjdzie po następnej wyprawie, gdy dotkniesz „Odbierz raport”, bez losowania. Możesz też wybrać, co się w nim naprawdę dzieje. Wyprawa musi się skończyć bez porażki.'),
    }),
    h(
      'ul',
      { class: 'tutorial-tests' },
      data.events.map((event) =>
        h(
          'li',
          { class: 'tutorial-test event-test' },
          h('div', { class: 'tutorial-test-text' }, h('strong', { text: event.draft ? t('{title} (szkic)', { title: event.title }) : event.title }), data.next?.eventId === event.id && h('span', { class: 'muted', text: t('Czeka na następny raport.') })),
          h('div', { class: 'event-test-cases' }, [
            pick(event.id, null, t('Losowo')),
            ...event.cases.map((one) => pick(event.id, one.id, one.name)),
            ...event.endings.map((one) => pick(event.id, null, one.name, one.id)),
          ]),
        ),
      ),
    ),
    data.next && h('button', { type: 'button', class: 'button button--world', text: t('Bez wybranego zdarzenia'), onClick: choose(null) }),
  );
}

// "Testuj Osadę" on the test version (settlement.js): the Osada below its
// level, every brotherhood and resident at one standing, new orders on the
// whole board at once, and the Targowisko's trial offers and their end.
async function openSettlementTests() {
  let standings;
  try {
    ({ standings } = await call('GET', '/api/test/settlement'));
  } catch (error) {
    toast(error.message);
    return;
  }
  const run = (body, message, hash = '#/osada') => (event) =>
    withButton(event.currentTarget, async () => {
      await call('POST', '/api/test/settlement', body);
      closeSheet();
      toast(message);
      navigate(hash);
    });
  const unlock = unlockInfo('settlement');
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Testuj Osadę') }),
    h('p', {
      class: 'sheet-text',
      text: t('Na wersji testowej ustawisz tu naraz stopień relacji ze wszystkimi mieszkańcami. „Nowe zlecenia” zmienia od razu wszystkie zlecenia na tablicy, a oddane zlecenie tygodnia wraca.'),
    }),
    !isUnlocked('settlement') &&
      h('button', { type: 'button', class: 'button button--world', text: t('Otwórz Osadę przed {level}. poziomem', { level: unlock.level }), onClick: run({ action: 'open' }, t('Osada otwarta do testu.')) }),
    h(
      'div',
      { class: 'settlement-test-standings' },
      standings.map((standing) =>
        h('button', {
          type: 'button',
          class: 'button button--system button--small',
          text: standing.name,
          onClick: run({ action: 'standing', standing: standing.id }, t('Stopień „{name}” u wszystkich mieszkańców.', { name: standing.name })),
        }),
      ),
    ),
    h('button', { type: 'button', class: 'button button--system', text: t('Nowe zlecenia'), onClick: run({ action: 'orders' }, t('Na tablicy wiszą nowe zlecenia.')) }),
    h('p', {
      class: 'sheet-text',
      text: t('Targowisko: „Próbne oferty” wystawiają przedmiot, zioła i materiał od handlarza próbnego na 15 minut, a wędrowny handlarz przychodzi dziś. „Zakończ licytacje” kończy od razu Twoje oferty i oferty handlarza próbnego.'),
    }),
    h(
      'div',
      { class: 'settlement-test-standings' },
      h('button', { type: 'button', class: 'button button--system button--small', text: t('Próbne oferty'), onClick: run({ action: 'market' }, t('Na Targowisku czekają próbne oferty.'), '#/osada/market') }),
      h('button', { type: 'button', class: 'button button--system button--small', text: t('Zakończ licytacje'), onClick: run({ action: 'marketEnd' }, t('Licytacje zakończone.'), '#/osada/market') }),
    ),
  );
}

const backButton = (parked) =>
  h('button', { type: 'button', class: 'button button--world', text: t('Wróć do postaci {name}', { name: parked.name }), onClick: backFromTest });

async function testIntroduction() {
  const sure = await confirmAction({
    title: t('Wprowadzenie od nowa?'),
    text: t('{name} poczeka z boku. Stworzysz postać testową i przejdziesz wprowadzenie od pierwszej karty. Potem w „Testuj samouczki” wybierz „Wróć do postaci {name}”, a postać testowa zniknie.', { name: state.character.name }),
    confirmLabel: t('Zacznij'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/introduction');
    await characterGone();
  } catch (error) {
    toast(error.message);
  }
}

async function backFromTest() {
  closeSheet();
  try {
    await call('POST', '/api/test/back');
    await characterGone();
  } catch (error) {
    toast(error.message);
  }
}

// On the creation screen of the test version: the way back to the character
// that waits aside, when one does.
async function offerBack(container) {
  try {
    const { parked } = await call('GET', '/api/test/tutorials');
    if (parked) container.append(h('div', { class: 'create-back' }, backButton(parked)));
  } catch {
    // Without it the account makes the test character as usual.
  }
}

// Test mode: the narrator's Umiejętności chapter from the start (testing.js).
async function repeatSkillsTour() {
  const sure = await confirmAction({
    title: t('Objaśnienie Umiejętności od nowa?'),
    text: t('Postać zapomni wybrane umiejętności, a Punkty Umiejętności wrócą. Narrator objaśni Umiejętności od początku.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/skills-tour');
    forgetPart('skills');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's Profesje chapter from the start (testing.js).
async function repeatCraftingTour() {
  const sure = await confirmAction({
    title: t('Objaśnienie Rzemiosła od nowa?'),
    text: t('Poziomy profesji zostaną. Narrator objaśni Rzemiosło od początku.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/crafting-tour');
    forgetPart('crafting');
  } catch (error) {
    toast(error.message);
  }
}

async function repeatProfessionsTour() {
  const sure = await confirmAction({
    title: t('Objaśnienie Profesji od nowa?'),
    text: t('Poziomy profesji zostaną. Narrator objaśni Profesje od początku.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/professions-tour');
    forgetPart('professions');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's Szybkie Polowanie chapter from the start
// (testing.js).
async function repeatQuickHuntsTour() {
  const sure = await confirmAction({
    title: t('Objaśnienie Szybkiego Polowania od nowa?'),
    text: t('Narrator objaśni Szybkie Polowanie od początku.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/quick-hunts-tour');
    forgetPart('quick-hunts');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's Społeczność chapter from the start (testing.js).
async function repeatCommunityTour() {
  const sure = await confirmAction({
    title: t('Objaśnienie zakładki Gracze od nowa?'),
    text: t('Narrator objaśni zakładkę Gracze od początku.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/community-tour');
    forgetPart('community');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's Osada chapter from the start (testing.js).
async function repeatSettlementTour() {
  const sure = await confirmAction({
    title: t('Objaśnienie Osady od nowa?'),
    text: t('Narrator objaśni Osadę od początku.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/settlement-tour');
    forgetPart('settlement');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's Ewolucja chapter from the start (testing.js).
async function repeatEvolutionTour() {
  const sure = await confirmAction({
    title: t('Objaśnienie Ewolucji od nowa?'),
    text: t('Narrator objaśni Ewolucję od początku.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/evolution-tour');
    forgetPart('evolution');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's Wieże chapter from the start (testing.js).
async function repeatTowersTour() {
  const sure = await confirmAction({
    title: t('Objaśnienie Wież od nowa?'),
    text: t('Narrator objaśni Wieże od początku.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/towers-tour');
    forgetPart('towers');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's Portale chapter from the start (testing.js).
async function repeatPortalsTour() {
  const sure = await confirmAction({
    title: t('Objaśnienie Portali od nowa?'),
    text: t('Narrator objaśni Portale od początku.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/portals-tour');
    forgetPart('portals');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's Labirynt chapter from the start (testing.js).
async function repeatLabyrinthTour() {
  const sure = await confirmAction({
    title: t('Objaśnienie Labiryntu od nowa?'),
    text: t('Narrator objaśni Labirynt od początku.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/labyrinth-tour');
    forgetPart('labyrinth');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's Górnictwo and Jubilerstwo chapter from the start
// (testing.js).
async function repeatMiningTour() {
  const sure = await confirmAction({
    title: t('Objaśnienie Górnictwa i Jubilerstwa od nowa?'),
    text: t('Narrator objaśni Górnictwo i Jubilerstwo od początku.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/mining-tour');
    forgetPart('mining');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's lines about the Gildia, its tabs and its
// Wyprawa, from the start (testing.js).
async function repeatGuildTour() {
  const sure = await confirmAction({
    title: t('Objaśnienia Gildii od nowa?'),
    text: t('Narrator powie o zakładkach Gildii przy następnym spojrzeniu na jej stronę, a o każdej zakładce przy pierwszym spojrzeniu na nią.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/guild-tour');
    forgetPart('guild');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's card about the Warownia from the start
// (testing.js).
async function repeatFortressTour() {
  const sure = await confirmAction({
    title: t('Warownia od nowa?'),
    text: t('Narrator powie o Warowni przy następnym wejściu do obozu.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/fortress-tour');
    forgetPart('fortress');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's line about the Kamień węgielny from the start
// (testing.js).
async function repeatCornerstoneTour() {
  const sure = await confirmAction({
    title: t('Kamień węgielny od nowa?'),
    text: t('Narrator powie o Kamieniu węgielnym przy następnym wejściu do obozu.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/cornerstone-tour');
    forgetPart('cornerstone');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's line about the Drużyna from the start
// (testing.js).
async function repeatPartyTour() {
  const sure = await confirmAction({
    title: t('Przymierze od nowa?'),
    text: t('Narrator powie o Przymierzu przy następnym wejściu do zakładki Gracze.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/party-tour');
    forgetPart('party');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's line about the Trudna wyprawa from the start
// (testing.js).
async function repeatHardHuntTour() {
  const sure = await confirmAction({
    title: t('Trudna wyprawa od nowa?'),
    text: t('Narrator powie o Trudnej wyprawie przy następnym wejściu na miejsce wyprawy.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/hard-hunt-tour');
    forgetPart('hard-hunt');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's line about the Skrzynia Konta from the start
// (testing.js).
async function repeatAccountChestTour() {
  const sure = await confirmAction({
    title: t('Skrzynia Konta od nowa?'),
    text: t('Narrator powie o Skrzyni Konta przy następnym wejściu do niej.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/account-chest-tour');
    forgetPart('account-chest');
  } catch (error) {
    toast(error.message);
  }
}

// [Bractwa]
// Test mode: the narrator's lines about the Teren Bractw from the start, with
// the first visit's window (testing.js).
async function repeatBrotherhoodsTour() {
  const sure = await confirmAction({
    title: t('Teren Bractw od nowa?'),
    text: t('Narrator powie o polanie przy następnym wejściu, a po jego pierwszych słowach otworzy się okno „Twoje Bractwa przeniosły się tutaj”.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/brotherhoods-tour');
    forgetPart('brotherhoods');
  } catch (error) {
    toast(error.message);
  }
}
// [/Bractwa]

// Test mode: the narrator's lines about the Najazdy from the start
// (testing.js).
async function repeatInvasionsTour() {
  const sure = await confirmAction({
    title: t('Najazdy od nowa?'),
    text: t('Narrator powie o Szczelinie przy następnym wejściu w Najazdy.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/invasions-tour');
    forgetPart('invasions');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's lines of Szczodre Gody from the start (testing.js).
async function repeatWinterTour() {
  const sure = await confirmAction({
    title: t('Szczodre Gody od nowa?'),
    text: t('Narrator powita Cię Szczodrymi Godami przy następnym wejściu w ich dniach.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/winter-tour');
    forgetPart('winter');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's lines of New Year's Eve and New Year's Day from
// the start (testing.js).
async function repeatNewYearTour() {
  const sure = await confirmAction({
    title: t('Sylwester i Nowy Rok od nowa?'),
    text: t('Narrator powie o fajerwerkach przy następnym wejściu do gry w dniach Nieba życzeń.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/newyear-tour');
    forgetPart('newyear');
  } catch (error) {
    toast(error.message);
  }
}

// Test mode: the narrator's line about a faint from the start (testing.js).
async function repeatFaintTour() {
  const sure = await confirmAction({
    title: t('Porażka od nowa?'),
    text: t('Narrator powie o porażce przy następnym raporcie z wyprawy zakończonej porażką.'),
    confirmLabel: t('Od nowa'),
  });
  if (!sure) return;
  closeSheet();
  try {
    await call('POST', '/api/test/faint-tour');
    forgetPart('faint');
  } catch (error) {
    toast(error.message);
  }
}

// "Usuń postać" (the author: "Dodaj też opcję »Usuń postać«, bo jest tylko
// »Usuń konto«"; it was "Zacznij od nowa"): the character being played goes
// for good after its name is typed in, as the login is for the account.
async function deleteCharacter() {
  let others = 0;
  try {
    others = (await call('GET', '/api/characters')).characters.length - 1;
  } catch (error) {
    toast(error.message);
    return;
  }
  const { id, name } = state.character;
  const sure = await confirmAction({
    title: t('Usunąć postać?'),
    text: t('{name} zniknie na zawsze razem z przedmiotami, złotem i raportami. Tego nie da się cofnąć. {then}', {
      name,
      then: others > 0 ? t('Konto i inne postacie zostają, a zaraz potem wybierzesz postać albo stworzysz nową.') : t('Konto zostaje, a zaraz potem stworzysz nową postać.'),
    }),
    confirmLabel: t('Usuń postać'),
    danger: true,
    typed: name,
  });
  if (!sure) return;
  try {
    await call('DELETE', '/api/character');
    // Gone from the order of the busts kept on this device too.
    forgetCharacter(id);
    await characterGone();
  } catch (error) {
    toast(error.message);
  }
}

// The character is gone from the game (removed or waiting aside): the game
// starts again from the account, with a new character or the one back.
async function characterGone(landing = HOME) {
  clearInterval(ticker);
  current?.screen.unmount?.();
  current = null;
  state.character = null;
  narrate();
  history.replaceState(null, '', landing);
  // The way back of the reports and screens starts anew too.
  lastMainHash = HOME;
  lastMainTab = 'walka';
  lastTabHash = HOME;
  await enterGame();
}

// `note`: the words over the login form (enterAuth), as after a new
// password (password.js), with its `options`.
function leaveGame(note = null, options = {}) {
  closeSheet();
  // The parchments of quests and of the e-mail go with the game (the code
  // review: they stayed over the login screen).
  showQuests(false);
  hideInvite();
  clearInterval(ticker);
  current?.screen.unmount?.();
  current = null;
  state.user = null;
  state.character = null;
  state.freshReport = null;
  forgetNews();
  forgetAchievements();
  // The narrator leaves with the character, and gives the screen back.
  narrate();
  enterAuth(note, options);
}

handleSessionLost(() => {
  if (state.user) leaveGame();
});

// Login and registration

// `note`: how a return from Google went, if the page opened after one.
// `ok`: the note is good news (a new password set, password.js), not a
// warning.
function enterAuth(note = null, { ok = false } = {}) {
  notePlayed(false);
  forgetServer();
  const googleNote = $('#google-note');
  googleNote.textContent = note ?? '';
  googleNote.hidden = !note;
  googleNote.classList.toggle('form-note--ok', ok);
  for (const form of [$('#login-form'), $('#register-form')]) {
    form.reset();
    $('.form-error', form).hidden = true;
  }
  for (const toggle of $$('.password-toggle')) setPasswordVisible(toggle, false);
  setAuthMode('login');
  drawAuthLanguage();
  setMusicPlace([]);
  drawInstall();
  show('auth');
  // Who invites, over the new account's form (referral-invite.js).
  showInvite(() => setAuthMode('register'));
  request('GET', '/api/health')
    .then((health) => {
      for (const element of $$('[data-version]')) element.textContent = health.version;
      state.googleLogin = googleLoginHere(health);
      state.nativePush = health.push === true;
      // Where no new accounts are made, only the login form stays.
      $('#auth-modes').hidden = health.registration === false;
      drawGoogleHint();
    })
    .catch(() => {});
}

function drawInstall() {
  fill($('#install-slot'), installBlock());
}

function drawGoogleHint() {
  if (inIosApp() && !$('#apple-button')) $('#google-block').prepend(appleButton((event) => withButton(event.currentTarget, () => signInNatively('apple'))));
  const hint = state.googleLogin ? googleHint() : null;
  $('#google-block').hidden = !state.googleLogin || hint !== null;
  $('#google-hint').textContent = hint ?? '';
  $('#google-hint').hidden = hint === null;
}

function setAuthMode(mode) {
  for (const button of $$('[data-auth-mode]')) {
    button.setAttribute('aria-pressed', String(button.dataset.authMode === mode));
  }
  $('#login-form').hidden = mode !== 'login';
  $('#register-form').hidden = mode !== 'register';
  // The registration form has a choice of its own ("Język gry").
  $('#auth-language').hidden = mode === 'register' || !englishOffered();
}

// The choices of language on the login screen, where the server offers
// English (i18n.js): PL | EN under the login form, which loads the page
// again, and the "Język gry" of the registration form, the page's own
// language at first. The account is made in the language picked there,
// and the page turns to it at once, keeping what was typed.
function drawAuthLanguage() {
  const switchSlot = $('#auth-language');
  const choice = languageSwitch();
  fill(switchSlot, choice);
  switchSlot.hidden = !choice || !$('#register-form').hidden;
  const field = $('#register-language-field');
  const value = $('#register-language-value');
  field.hidden = !englishOffered();
  value.disabled = field.hidden;
  value.value = language();
  fill(
    $('#register-language'),
    LANGUAGES.map((id) =>
      h('button', {
        type: 'button',
        class: 'segmented-option',
        lang: id,
        'aria-pressed': String(id === language()),
        text: LANGUAGE_NAMES[id],
        onClick: () => pickAuthLanguage(id),
      }),
    ),
  );
}

// The registration form's language picked: the login screen in it, with
// the texts the code writes there drawn again.
let pickingLanguage = false;
async function pickAuthLanguage(id) {
  if (pickingLanguage) return;
  pickingLanguage = true;
  try {
    if (!(await pickLanguage(id))) return;
  } finally {
    pickingLanguage = false;
  }
  drawAuthLanguage();
  $('#register-language [aria-pressed="true"]')?.focus();
  for (const toggle of $$('.password-toggle')) {
    setPasswordVisible(toggle, document.getElementById(toggle.getAttribute('aria-controls')).type === 'text');
  }
  // A message shown before stays in the language it came in: gone.
  for (const box of $$('#view-auth .form-error')) box.hidden = true;
  drawInstall();
  drawGoogleHint();
}

function setPasswordVisible(toggle, visible) {
  const input = document.getElementById(toggle.getAttribute('aria-controls'));
  input.type = visible ? 'text' : 'password';
  toggle.textContent = visible ? t('Ukryj') : t('Pokaż');
  toggle.setAttribute('aria-label', visible ? t('Ukryj hasło') : t('Pokaż hasło'));
}

function bindForm(form, submit) {
  const errorBox = $('.form-error', form);
  const button = $('button[type="submit"]', form);
  // The labels as index.html writes them, shown in the page's language.
  const idleLabel = button.textContent.trim();
  form.addEventListener('input', () => {
    errorBox.hidden = true;
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.hidden = true;
    button.disabled = true;
    button.textContent = t(button.dataset.busyLabel);
    try {
      const { user } = await submit(Object.fromEntries(new FormData(form)));
      form.reset();
      await takeAccount(user, { fresh: true });
      await enterGame({ choose: true });
    } catch (error) {
      errorBox.textContent = error.message;
      errorBox.hidden = false;
    } finally {
      button.disabled = false;
      button.textContent = t(idleLabel);
    }
  });
}

for (const button of $$('[data-auth-mode]')) {
  button.addEventListener('click', () => setAuthMode(button.dataset.authMode));
}

for (const toggle of $$('.password-toggle')) {
  toggle.addEventListener('click', () => {
    const input = document.getElementById(toggle.getAttribute('aria-controls'));
    setPasswordVisible(toggle, input.type === 'password');
  });
}

$('#google-block .google-button[href]').addEventListener('click', googleTap(false));
bindForm($('#login-form'), (data) => request('POST', '/api/auth/login', data));
// "Nie pamiętam hasła" (838 A), with what the login field holds.
$('#forgot-password').addEventListener('click', () => openForgotPassword($('#login-identifier').value.trim()));
// The form's words in the iPhone app, before the page is translated.
if (inIosApp()) $('#register-adult + span').textContent = 'Mam co najmniej 18 lat';
bindForm($('#register-form'), async (data) => {
  // "Mam co najmniej 16 lat", in the iPhone app 18 (age.js).
  const answer = await request('POST', '/api/auth/register', { ...data, adult: data.adult === 'on', ...(data.adult === 'on' && ageAsked().sent), ...(referralCode() && { ref: referralCode() }) });
  emailUnsent = answer.emailSent === false;
  forgetReferral();
  return answer;
});

$('#retry-button').addEventListener('click', start);
// The iPhone app found the server again after its "Brak połączenia" screen.
window.addEventListener('insight-online', () => {
  if (!views.loading.hidden && !$('#retry-button').hidden) start();
});

// Sound effects and music start with a touch (browsers allow sound only
// after one). Then every move to another screen clicks like a tab (the
// menus, a link in the game such as a camp plot or a report, "Powrót"),
// and a button that does something gives a soft tap.
function touched() {
  unlockSound();
  startMusic();
}
document.addEventListener('pointerdown', touched, { capture: true });
document.addEventListener(
  'click',
  (event) => {
    touched();
    const target = event.target.closest('button, a');
    if (!target || target.disabled || target.closest('.arena')) return;
    const move = target.matches('.nav-item, .segmented-option, [role="tab"], .back-button, a[href^="#/"]');
    playSound(move ? 'tab' : 'tap');
  },
  { capture: true },
);

// The service worker makes the game installable and shows a page when there
// is no connection (sw.js). The iPhone app needs neither.
if ('serviceWorker' in navigator && !inIosApp()) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// For start.js: the page's scripts came.
document.documentElement.dataset.started = '';
applyZoom();
applyMotion();
initSheet();
initToast();
keepFixedInPlace();
enableHold();
start();
