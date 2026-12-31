// The narrator's introduction for a new character (data/tutorial.json), line
// by line in its order:
// - a card: parchment in the middle of the screen,
// - a pointer: parchment beside the lit place, with "Dalej",
// - a lead: parchment beside the lit place, which has to be tapped,
// - a tap: the narrator alone, with a command in a bubble beside the place
//   to tap.
// Parchment unrolls before its words and rolls up after them, and a line
// with a recording is read aloud. The camera (camera.js) goes to each place
// and the light goes with it; around a lit place the rest of the screen
// waits under a shade. Cards and pointers are read once and the server keeps
// them (src/server/tutorial.js), so a reload or another device goes on from
// there; a lead or a tap is done when the game has moved on, but a lead
// marked `once`, whose tap changes no screen, is kept like a card. "Pomiń
// wprowadzenie" ends the whole introduction. Meanwhile the screen is the
// narrator's: it neither scrolls nor takes a tap, also between the lines.
// After the introduction come its chapters (a line's `chapter`), each at its
// moment of the game: the Szybkie Polowanie at character level 2, right
// after the introduction (1630 A), the Umiejętności at class level 10, the
// Profesje at character level 10, never before the Umiejętności, the
// Społeczność at character level 5, after both when they wait, the Rzemiosło at
// character level 15, the Osada at character level 20, the Ewolucja at
// class level 50, the Wieże at character level 50, the Górnictwo with
// the Jubilerstwo at character level 25, the Portale at character level 3
// and the Labirynt Systemu at character level 30, each after all the
// earlier ones. A chapter's own "Pomiń"
// passes only that chapter, and a line can be told for each class
// (`classes`). A place's line comes on the first look at its place once no
// chapter waits, also to a character that was there before the line was
// written: the Osada's places, the Gildia's page and tabs, the Warownia,
// the Drużyna, the Kamień węgielny, the Trudna wyprawa, the Skrzynia Konta,
// the Najazdy and the report of a faint (the Zbieracz Systemu has no line since 0.2.26:
// the player finds him alone). With "Pomijaj objaśnienia
// narratora" on in the settings (the account's) nothing is told: each line
// due is passed with its part, as its "Pomiń" would pass it, and a part
// begun before the switch went on at once; a part's later lines and a
// place's line go without its message.

import { narratorSprite } from './art.js';
import { COMBAT_HUB } from './combat-modes.js';
import { aim } from './camera.js';
import { $, fill, h, icon } from './dom.js';
import { motionOn } from './motion.js';
import { duckMusic } from './music.js';
import { rod, roll, stopRoll } from './parchment.js';
import { narrationWaits, narratorVoiceOn, playNarration, playSound, preloadNarration, stopNarration } from './sound.js';
import { activityFinished, call, isUnlocked, placeClosed, placeNamed, placeOpen, reportCache, state, unlockInfo } from './state.js';
import { desktopLayout } from './layout-mode.js';
import { language, t } from './i18n.js';
import { toast } from './ui.js';
import { winterLastDay } from './winter-calendar.js';

const running = () => Boolean(state.character.activity) && !activityFinished(state.character.activity);
const finished = () => activityFinished(state.character.activity);
// Before the first exploration: nothing earned yet and nothing under way.
const firstTrip = (read) => !state.character.activity && state.character.level === 1 && state.character.xp === 0 && !read.has('report');
const freePoints = () => state.character.freePoints > 0 && isUnlocked('stats');
const campStarted = () => Boolean(state.character.camp.construction) || state.character.camp.buildings.some((building) => building.level > 0);
const onReport = (hash) => hash.startsWith('#/raport/');
const onBoard = (hash) => hash === '#/oboz';
const calm = () => !motionOn();
const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once === true;
const mark = (id) => `[data-guide="${id}"]`;
// "Pomijaj objaśnienia narratora" in the settings, for all the account's
// characters (src/server/tutorial.js).
const skipsAll = () => Boolean(state.user?.skipTutorials);

// The Umiejętności chapter: once the class reaches them, for a character
// that has not learned one yet, after the report that brought it there. It
// leads to the Umiejętności tab and goes through it.
const noSkill = () => state.character.skills?.pools.every((pool) => pool.chosen.length === 0) ?? false;
const onSkills = (hash) => hash === '#/postac/umiejetnosci';
const skillsWaiting = (read) => isUnlocked('skills') && noSkill() && !read.has('skills-ending');
const skillsDue = (hash, read) => skillsWaiting(read) && !onReport(hash);
const skillsTour = (hash, read) => skillsDue(hash, read) && read.has('skills-welcome');
const skillsHere = (hash, read) => onSkills(hash) && skillsTour(hash, read);

// The Profesje chapter: once the character reaches them, after the report
// that brought it there, and only when the Umiejętności chapter is not
// waiting (it always comes first). Not on the character's screens either,
// where the skills are chosen and the main bar with the Profesje tab is
// hidden. It leads to the Profesje tab and goes through it.
const onProfessions = (hash) => hash === '#/profesje';
// Whether the character has worked in a profession, or works now.
const workedOnce = () => Boolean(state.character.professions?.queue) && (state.character.professions.list.some((one) => one.level > 1 || one.xp > 0) || Object.hasOwn(state.character.activity ?? {}, 'profession'));
const onCharacter = (hash) => hash.startsWith('#/postac');
const professionsDue = (hash, read) =>
  Boolean(state.character.professions) && !onReport(hash) && !onCharacter(hash) && !skillsWaiting(read) && !read.has('professions-ending');
const professionsTour = (hash, read) => professionsDue(hash, read) && read.has('professions-welcome');
const professionsHere = (hash, read) => onProfessions(hash) && professionsTour(hash, read);

// The Społeczność chapter: once the character reaches level 5, after the
// report that brought it there, and only when the Umiejętności and the
// Profesje chapters are not waiting. Not on the character's screens either.
// It leads to the Społeczność tab and points at its tabs. The chat is no
// part of it (the author, 10.11.2026: „tylko z zakładki”), so the narrator
// then opens the Czat itself and points at the chat's rules there; on a
// computer the chat stands in the side column, in sight already, and he
// points there from the Społeczność. Till 1630 A (10.12.2026) its last line
// was the Szybkie Polowanie's (community-ending), which has a chapter of its
// own now, at character level 2; a character that began the Społeczność
// before hears that line still right after the rules.
// The Szybkie Polowanie chapter (1630 A): once it opens, at character level
// 2, its card, not over a report nor on the character's screens. Its line,
// under "Wyrusz", is then told as a place's line, as the Osada's are, so
// that a character always away does not hold up the chapters after it
// (664): right after the card (or the Społeczność's rules, as above) the
// narrator itself opens the inner region the player hunts in and points
// there, with nothing to tap but "Dalej". While the character is away the
// line waits, and goes there from the Walka tab once the character is back
// and no chapter waits. A character that heard the line before has the
// chapter behind it.
const onCommunity = (hash) => hash === '#/spolecznosc';
// The Czat on a screen of its own (screens/chat.js).
const onChat = (hash) => hash === '#/czat';
// The chat in the side column beside the game (side.js), on a computer.
const sideChat = () => document.getElementById('side')?.hidden === false;
const professionsWaiting = (read) => Boolean(state.character.professions) && !read.has('professions-ending');
const communityDue = (hash, read) =>
  isUnlocked('community') && !onReport(hash) && !onCharacter(hash) && !skillsWaiting(read) && !professionsWaiting(read) && !read.has('community-rules');
const communityTour = (hash, read) => communityDue(hash, read) && read.has('community-welcome');
const communityHere = (hash, read) => onCommunity(hash) && communityTour(hash, read);
// The chat's rules, after the tabs: on the Czat, or by the side column's chat
// from the Społeczność.
const rulesHere = (hash, read) => communityTour(hash, read) && read.has('community-tabs') && (onChat(hash) || (onCommunity(hash) && sideChat()));
const rulesTrip = (hash, read) => (onCommunity(hash) && communityTour(hash, read) && read.has('community-tabs') && !sideChat() ? '#/czat' : null);
// An inner region the class has opened, while the character is at home: its
// screen has "Wyrusz" with the exploration's options (screens/combat.js),
// and Szybkie Polowanie once the character has it.
function onHomeArea(hash) {
  const [, regionId, areaId] = hash.match(/^#\/walka\/([^/]+)\/([^/]+)$/) ?? [];
  const area = state.content.regions.find((region) => region.id === regionId)?.areas.find((candidate) => candidate.id === areaId);
  return Boolean(area) && !state.character.activity && state.character.classLevel >= area.unlockClassLevel;
}
const onOpenArea = (hash) => onHomeArea(hash) && Boolean(state.character.quickHunts);
const quickHuntsDue = (hash, read) =>
  isUnlocked('quick-hunts') && !onReport(hash) && !onCharacter(hash) && !read.has('quick-hunts-welcome') && !read.has('community-ending');
// Szybkie Polowanie's line, with the character at home and nothing else to
// tell.
const quickHuntDue = (read) =>
  (read.has('quick-hunts-welcome') || read.has('community-rules')) &&
  !read.has('community-ending') &&
  Boolean(state.character.quickHunts) &&
  !state.character.activity &&
  chaptersDone(read);
const quickHuntHere = (hash, read) => onOpenArea(hash) && quickHuntDue(read);

// The Rzemiosło chapter: once the Warsztat opens (character level 15,
// where the game has Rzemiosło), after the report that brought it there
// and only when no other chapter waits. Not on the character's screens
// either. It leads to the Profesje tab, from where the narrator itself opens
// the Warsztat, points at its patterns and ends there.
const onWorkshop = (hash) => hash === '#/profesje/rzemieslnictwo';
const communityWaiting = (read) => isUnlocked('community') && !read.has('community-rules');
// The Warsztat's, the Kopalnia's and the Szlifiernia's forms show only while
// someone can take the work (professions.js): the character, or its Awatar
// Systemu. Till then their chapters wait for it, rather than pass their
// pointers over on a screen without them (the tutorials' review of
// 5.11.2026: on an exploration the chapter lost its lines).
const workerFree = () =>
  !state.character.activity ||
  Boolean(state.character.professions?.avatar?.owned && !state.character.professions.avatar.activity) ||
  Boolean(state.character.professions?.avatar?.second?.owned && !state.character.professions.avatar.second.activity);
const craftingDue = (hash, read) =>
  Boolean(state.character.professions?.workshop) &&
  workerFree() &&
  !onReport(hash) &&
  !onCharacter(hash) &&
  !skillsWaiting(read) &&
  !professionsWaiting(read) &&
  !communityWaiting(read) &&
  (read.has('crafting-welcome') || !laterHalfway(read)) &&
  !read.has('crafting-ending');
const craftingTour = (hash, read) => craftingDue(hash, read) && read.has('crafting-welcome');
const craftingHere = (hash, read) => onWorkshop(hash) && craftingTour(hash, read);
// From the Profesje tab, which the lead opens, on to the Warsztat.
const craftingTrip = (hash, read) => (hash === '#/profesje' && craftingTour(hash, read) && !read.has('crafting-patterns') ? '#/profesje/rzemieslnictwo' : null);
// The Osada chapter: once the Osada opens (character level 20, where the
// game has it), after the report that brought it there and only when no
// other chapter waits. Not on the character's screens either. It leads to
// the Osada tab and points there at the Tablica zleceń, and to the other
// residents once one of them has a door open: the Osada's places open one
// module after another (placeOpen), so at first the Tablica is alone. The
// chapter is told once its line is, holds nothing up till the first of the
// RESIDENTS after the sołtys opens a door, and then leads back there with the
// line that sends the player to them all.
const onSettlement = (hash) => hash === '#/osada';
const RESIDENTS = ['tavern', 'enchanter', 'hermitage', 'herbalist', 'market', 'forge', 'tannery', 'stable', 'casino', 'trial-hall'];
const settlementTold = (read) => read.has('settlement-ending') || (read.has('settlement-board') && !RESIDENTS.some(placeOpen));
// Of a line about a place: whether the place is still to come there (lineHere).
const toCome = (placeId) => placeClosed(placeNamed(placeId));
// A Rzemiosło not begun yet waits only while it could begin: with a
// free worker and no later chapter told halfway. Meanwhile it holds up none
// of the chapters after it (664: a character always away never let them
// come), and it does not cut short one of them begun meanwhile.
const craftingWaiting = (read) =>
  Boolean(state.character.professions?.workshop) && !read.has('crafting-ending') && (read.has('crafting-welcome') || (workerFree() && !laterHalfway(read)));
const laterHalfway = (read) =>
  (read.has('settlement-welcome') && settlementWaiting(read)) ||
  (read.has('evolution-welcome') && evolutionWaiting(read)) ||
  (read.has('towers-welcome') && towersWaiting(read)) ||
  (read.has('mining-welcome') && miningWaiting(read)) ||
  (read.has('portals-welcome') && portalsWaiting(read)) ||
  (read.has('labyrinth-welcome') && labyrinthWaiting(read));
const settlementDue = (hash, read) =>
  Boolean(state.character.settlementOpen) &&
  !onReport(hash) &&
  !onCharacter(hash) &&
  !skillsWaiting(read) &&
  !professionsWaiting(read) &&
  !communityWaiting(read) &&
  !craftingWaiting(read) &&
  !settlementTold(read);
const settlementTour = (hash, read) => settlementDue(hash, read) && read.has('settlement-welcome');
const settlementHere = (hash, read) => onSettlement(hash) && settlementTour(hash, read);
// [Bractwa]
// Where the Bractwa module is on, the Osada's tab opens the Świat with its
// two squares (screens/brotherhoods.js): the narrator goes on from there.
const onWorld = (hash) => hash === '#/swiat';
// [Bractwa: else]
// const onWorld = () => false;
// [/Bractwa]
const settlementTrip = (hash, read) => (onWorld(hash) && settlementTour(hash, read) && !read.has('settlement-board') ? '#/osada' : null);
// After the board's tour, each of the Osada's places is told on its first
// visit, step by step (the author: "Samouczek Osady by obejmował wszystko
// krok po kroku"): the Karczma, the Zaklinaczka, the Pustelnik, the
// Zielarka, the Targowisko, the Kuźnia, the Garbarnia, the Stajnia, and
// the camp's Kwatery once they stand.
const placesDue = (read) => Boolean(state.character.settlementOpen) && settlementTold(read) && noChapterWaits(read);
// A place's screen, also at one of its tabs (the Karczma's, settlement.js).
// [Bractwa]
// Whether the Bractwa module is on (its glade in the content, as
// screens/brotherhoods.js's worldOn).
const gladeOn = () => Boolean(state.content?.brotherhoodsGlade);
// The glade itself, on its first visit, one line after another (3382),
// whatever other chapter waits (the author, 25.12.2026, after his first walk
// there: „nie wyświetlił mi się też samouczek”). After the first card the
// page has a window of its own, „Twoje Bractwa przeniosły się tutaj”
// (huts-arrival.js), and says when it has been closed (state.glade): the
// lines that point at the glade come after it.
const onGlade = (hash) => gladeOn() && hash === '#/bractwa' && Boolean(state.character.settlementOpen);
const gladeArrives = () => Boolean(state.glade?.arrives);
const onGladeSeen = (hash) => onGlade(hash) && !gladeArrives();
const onHuntingGround = (hash) => gladeOn() && hash === '#/bractwa/hunting-ground' && Boolean(state.character.settlementOpen);
// [/Bractwa]
const onPlace = (placeId) => Object.assign((hash, read) => (hash === `#/osada/${placeId}` || hash.startsWith(`#/osada/${placeId}/`)) && placeOpen(placeId) && placesDue(read), { later: () => toCome(placeId) });
// The oak's window over the board, whose address goes back to the board's as it
// opens (app.js), once its level has come (data/unlocks.json).
const oakToCome = () => state.character.level < (unlockInfo('oak')?.level ?? Infinity);
const oakShown = () => Boolean(document.querySelector('dialog[open] .oak-window'));
const onOak = Object.assign((hash, read) => oakShown() && !oakToCome() && placesDue(read), { later: oakToCome });
// The Targowisko's lines point at its four squares, so they wait for its start.
const onMarketStart = Object.assign((hash, read) => hash === '#/osada/market' && placeOpen('market') && placesDue(read), { later: () => toCome('market') });
const onQuarters = (hash, read) =>
  hash === '#/oboz/quarters' && placesDue(read) && (state.character.camp.buildings.find((building) => building.id === 'quarters')?.level ?? 0) > 0;

// The Ewolucja chapter: once the class can evolve (class level 50) and has
// not yet, after the report that brought it there and only when no other
// chapter waits. It leads to the Postać tab, from where the narrator itself
// opens the Ewolucja, points at the two evolutions and ends there.
const onEvolution = (hash) => hash === '#/postac/ewolucja';
const settlementWaiting = (read) => Boolean(state.character.settlementOpen) && !settlementTold(read);
const evolutionDue = (hash, read) =>
  isUnlocked('evolution') &&
  (state.character.evolution?.choices.length ?? 0) > 0 &&
  !onReport(hash) &&
  !skillsWaiting(read) &&
  !professionsWaiting(read) &&
  !communityWaiting(read) &&
  !craftingWaiting(read) &&
  !settlementWaiting(read) &&
  !read.has('evolution-ending');
const evolutionTour = (hash, read) => evolutionDue(hash, read) && read.has('evolution-welcome');
const evolutionHere = (hash, read) => onEvolution(hash) && evolutionTour(hash, read);
// From the character's other screens, which the lead opens, on to the Ewolucja.
const evolutionTrip = (hash, read) =>
  hash.startsWith('#/postac') && !onEvolution(hash) && evolutionTour(hash, read) && !read.has('evolution-choice') ? '#/postac/ewolucja' : null;

// The Wieże chapter (515): once the towers open (character level 50), after
// the report that brought it there and only when no other chapter waits.
// Not on the character's screens either. It leads to the Walka tab, from
// where the narrator itself opens the Wieże, points at the entries, the
// Wieża Solo, what waits on its floor and the Wieża Drużyn, and ends there.
const onTowers = (hash) => hash === '#/wieze';
const evolutionWaiting = (read) => isUnlocked('evolution') && (state.character.evolution?.choices.length ?? 0) > 0 && !read.has('evolution-ending');
const towersDue = (hash, read) =>
  isUnlocked('towers') &&
  !onReport(hash) &&
  !onCharacter(hash) &&
  !skillsWaiting(read) &&
  !professionsWaiting(read) &&
  !communityWaiting(read) &&
  !craftingWaiting(read) &&
  !settlementWaiting(read) &&
  !evolutionWaiting(read) &&
  !read.has('towers-ending');
const towersTour = (hash, read) => towersDue(hash, read) && read.has('towers-welcome');
const towersHere = (hash, read) => onTowers(hash) && towersTour(hash, read);
// Where the Walka tab leads: its board of squares (combat-modes.js, 1778 A),
// or the Eksploracja before a second part opens; the leads below point at
// the tab by its id, as its address changes with the board.
const onCombatHome = (hash) => hash === '#/walka' || hash === COMBAT_HUB;
// From the Walka tab, which the lead opens, on to the Wieże.
const towersTrip = (hash, read) => (onCombatHome(hash) && towersTour(hash, read) && !read.has('towers-entries') ? '#/wieze' : null);
// The Górnictwo chapter (557): once Górnictwo and Jubilerstwo open
// (character level 25), after the report that brought it there and only
// when no other chapter waits. Not on the character's screens either. It
// leads to the Profesje tab, from where the narrator itself opens the
// Systemowa Kopalnia and points at the digging, then opens the Systemowa
// Szlifiernia, points at its jewellery and at its Oprawianie, names the
// other three professions of that level (3054 A) and ends there. A character
// that heard the ending before has the whole chapter behind it.
const onMine = (hash) => hash === '#/profesje/gornictwo';
const onLapidary = (hash) => hash === '#/profesje/jubilerstwo';
const towersWaiting = (read) => isUnlocked('towers') && !read.has('towers-ending');
// As the Rzemiosło's: not begun yet, it holds nothing up while the
// worker is busy (664).
const miningWaiting = (read) => isUnlocked('mining') && !read.has('mining-ending') && (read.has('mining-welcome') || workerFree());
// The Portale chapter (738): once the portals open (character level 3 since
// 1630 A, 10.12.2026), after the report that brought it there and only when
// no other chapter waits. Not on the character's screens either. It leads
// to the Walka tab, from where the narrator itself opens the Portale,
// points at the first portal and at its next stage, and ends there with
// its sweeps.
const onPortals = (hash) => hash === '#/portale';
const portalsWaiting = (read) => isUnlocked('portals') && !read.has('portals-sweep');
const portalsDue = (hash, read) =>
  isUnlocked('portals') &&
  !onReport(hash) &&
  !onCharacter(hash) &&
  !skillsWaiting(read) &&
  !professionsWaiting(read) &&
  !communityWaiting(read) &&
  !craftingWaiting(read) &&
  !settlementWaiting(read) &&
  !evolutionWaiting(read) &&
  !towersWaiting(read) &&
  !miningWaiting(read) &&
  !read.has('portals-sweep');
const portalsTour = (hash, read) => portalsDue(hash, read) && read.has('portals-welcome');
const portalsHere = (hash, read) => onPortals(hash) && portalsTour(hash, read);
// From the Walka tab, which the lead opens, on to the Portale.
const portalsTrip = (hash, read) => (onCombatHome(hash) && portalsTour(hash, read) && !read.has('portals-lands') ? '#/portale' : null);
// The Labirynt chapter (878): once the Labirynt Systemu opens (character
// level 30, where the game has it), after the report that brought it there
// and only when no other chapter waits. Not on the character's screens
// either. It leads to the Osada tab, from where the narrator itself opens
// the Sala prób at its Labirynt tab, points at the map, at the fighters'
// wounds, at the day's levels and at its rewards, and ends there.
const onLabyrinth = (hash) => hash === '#/osada/trial-hall';
const labyrinthOpen = () => placeOpen('trial-hall') && isUnlocked('labyrinth');
const labyrinthWaiting = (read) => labyrinthOpen() && !read.has('labyrinth-guardians');
const labyrinthDue = (hash, read) =>
  labyrinthOpen() &&
  !onReport(hash) &&
  !onCharacter(hash) &&
  !skillsWaiting(read) &&
  !professionsWaiting(read) &&
  !communityWaiting(read) &&
  !craftingWaiting(read) &&
  !settlementWaiting(read) &&
  !evolutionWaiting(read) &&
  !towersWaiting(read) &&
  !miningWaiting(read) &&
  !portalsWaiting(read) &&
  !read.has('labyrinth-guardians');
const labyrinthTour = (hash, read) => labyrinthDue(hash, read) && read.has('labyrinth-welcome');
const labyrinthHere = (hash, read) => onLabyrinth(hash) && labyrinthTour(hash, read);
// From any of the Osada's screens, which the lead opens, on to the Sala prób
// at its Labirynt tab (its first, screens/settlement.js).
const labyrinthTrip = (hash, read) =>
  (hash.startsWith('#/osada') || onWorld(hash)) && !onLabyrinth(hash) && labyrinthTour(hash, read) && !read.has('labyrinth-map') ? '#/osada/trial-hall' : null;
// No chapter waits: only then a line of a single place comes (the Osada's,
// Szybkie Polowanie's, the Gildia's, the Warownia's and the other places').
const chaptersDone = (read) =>
  !skillsWaiting(read) &&
  !professionsWaiting(read) &&
  !communityWaiting(read) &&
  !craftingWaiting(read) &&
  !settlementWaiting(read) &&
  !evolutionWaiting(read) &&
  !towersWaiting(read) &&
  !miningWaiting(read) &&
  !portalsWaiting(read) &&
  !labyrinthWaiting(read);
// Szybkie Polowanie's chapter (1630 A), from its card till its line: it
// holds the other lines of a single place back (Szczodre Gody's among them),
// so that its line comes right after its card.
const quickHuntsWaiting = (read) => read.has('quick-hunts-welcome') && !read.has('community-ending') && Boolean(state.character.quickHunts);
const noChapterWaits = (read) => chaptersDone(read) && !quickHuntsWaiting(read);
// After the introduction, with no chapter waiting: a line of its own place
// told on the place's first visit, as the Osada's are (641-647): the
// Gildia's, the Warownia's, and those of 6.11.2026 below.
const quietDue = (read) => read.has('ending') && noChapterWaits(read);
// Szczodre Gody run: the character has the winter quests, and their calendar
// has days to come or today's. After Christmas Eve the quests go on to the end
// of December, and the lines that promise the days to it are over (the
// author, 27.12.2026).
const winterRuns = () => Boolean(state.character?.quests?.winter?.calendar);
// The Niebo życzeń's day now: New Year's Eve ("eve") or New Year's Day
// ("day"), as the server gives it with the character.
const newYearRuns = (day) => Boolean(state.character?.newyear?.on) && state.character.newyear.eve === (day === 'eve');
// The show of midnight plays in its window (newyear.js).
const midnightShow = () => Boolean(document.querySelector('.newyear--show'));
const winterQuestDone = () => Boolean(state.character?.quests?.winter?.quests?.some((quest) => quest.done));

// The lines of the Gildia's places of which only some are there, by what is
// switched on (features.js on the server): an old place's line is told no
// more and a new one's not yet, and the Samouczki leave both out too
// (screens/tutorials.js).
const HERE = {
  'guild-tabs': (content) => !content.guildBoard,
  'guild-court': (content) => Boolean(content.guildBoard),
  'guild-fame': (content) => Boolean(content.guildBoard),
  'guild-seat': (content) => !content.guildBoard,
  'guild-lab': (content) => Boolean(content.guildBoard),
  'guild-siege': (content) => Boolean(content.guildBoard) && !content.guildKeeper,
  'guild-keeper': (content) => Boolean(content.guildKeeper),
  'guild-beast': (content) => !content.guildDen,
  'guild-expedition': (content) => !content.guildGate,
  'guild-gate': (content) => Boolean(content.guildGate) && !content.guildDen,
  'guild-den': (content) => Boolean(content.guildDen),
  'guild-map': (content) => Boolean(content.guildMap) && !content.guildTeams,
  'guild-teams': (content) => Boolean(content.guildTeams),
  'invasions-rift': (content) => Boolean(content.invasions),
  'invasions-last-fight': (content) => Boolean(content.invasions),
  // [Bractwa]
  // Orders and trade raise the standing with the Bractwa, as they say, only with the glade.
  'settlement-brotherhoods': (content) => Boolean(content.brotherhoodsGlade),
  'settlement-herbalist-relation': (content) => Boolean(content.brotherhoodsGlade),
  'brotherhoods-glade': (content) => Boolean(content.brotherhoodsGlade),
  'brotherhoods-rooms': (content) => Boolean(content.brotherhoodsGlade),
  'brotherhoods-people': (content) => Boolean(content.brotherhoodsGlade),
  'brotherhoods-oak': (content) => Boolean(content.brotherhoodsGlade),
  'brotherhoods-hunting-ground': (content) => Boolean(content.brotherhoodsGlade),
  // [/Bractwa]
};
// A line the page has no moment for is of a module left out of it, and one
// whose moment comes with a part this server opens later (`later`: of the beat,
// or of a place's `when`) is not there before that part.
export const lineHere = (id) => Boolean(BEATS[id]) && (HERE[id]?.(state.content) ?? true) && !(BEATS[id].later ?? BEATS[id].when.later)?.();

// The Gildia (646, and the author's lines of 6.11.2026), for a member: its
// page's tabs on the first look at any of them, then each tab's own line on
// the first look at that tab. The page tells the narrator of each tab it
// shows (screens/guild.js).
const onGuildPage = (hash) => hash === '#/gildia' || hash.startsWith('#/gildia/');
const inGuild = (read) => Boolean(state.character.guildTag) && quietDue(read);
const guildTab = (tab) => (hash, read) => hash === `#/gildia/${tab}` && inGuild(read);

// The Najazdy (3456, 24.12.2026), once their page shows the module, which
// says so itself (invasions.js, state.rift): the first line on the first look
// at it, before the character chooses, the other as soon as its Szczelina is
// open. One that chose before the lines were written hears them on its next
// look.
const riftShown = (hash, read) => hash === '#/najazdy' && Boolean(state.rift) && quietDue(read);

// The Drużyna (6.11.2026): on the first look at the Społeczność's board
// (#372) from the level it opens at; while Szybkie Polowanie's line waits
// for the narrator to take the player there, after it.
const partyHere = (hash, read) => onCommunity(hash) && isUnlocked('party') && quietDue(read) && !quickHuntDue(read);

// The Kamień węgielny Warowni on the camp's board (6.11.2026): once the Osada
// is told, as the Kwatery's line, while the camp is no Warownia yet and the
// game has the Warownia.
const stoneWaits = () => Boolean(state.character.camp.cornerstone?.fortress) && !state.character.camp.cornerstone.fortress.stands;
const stoneHere = (hash, read) => onBoard(hash) && placesDue(read) && stoneWaits();

// A report of an exploration that ended in a faint, under the rules of
// 651 C, whose summary says nothing of it is left (`forfeit`), once the page
// has it: the claim puts it there before the report opens, and a report
// opened from the Dziennik once it comes (screens/report.js).
function faintReport(hash) {
  const [, id] = hash.match(/^#\/raport\/(\d+)$/) ?? [];
  const report = id ? reportCache.get(id) : null;
  return report?.result === 'fainted' && Boolean(report.summary?.forfeit);
}
const miningDue = (hash, read) =>
  isUnlocked('mining') &&
  workerFree() &&
  !onReport(hash) &&
  !onCharacter(hash) &&
  !skillsWaiting(read) &&
  !professionsWaiting(read) &&
  !communityWaiting(read) &&
  !craftingWaiting(read) &&
  !settlementWaiting(read) &&
  !evolutionWaiting(read) &&
  !towersWaiting(read) &&
  !read.has('mining-ending');
const miningTour = (hash, read) => miningDue(hash, read) && read.has('mining-welcome');
const atLapidary = (hash, read) => onLapidary(hash) && miningTour(hash, read) && read.has('mining-dig');
// The professions the chapter's "mining-more" says are there from today: on a
// server that opens one of them later than the Górnictwo (data/pace.json) the
// line goes untold till then. The chapter has mostly ended by that time, so it is
// told on the Profesje tab, at the level that brings the last of them or the next
// one („Od dziś”; before 0.8.115 only who came to the Szlifiernia late heard it).
const laterWorks = () => (state.content.unlocks ?? []).filter(({ id, level }) => ['fishing', 'farming', 'cooking'].includes(id) && level > unlockInfo('mining').level);
const worksToCome = () => laterWorks().some(({ id }) => !isUnlocked(id));
const worksToday = (hash, read) =>
  onProfessions(hash) &&
  read.has('mining-ending') &&
  laterWorks().length > 0 &&
  !worksToCome() &&
  state.character.level <= Math.max(...laterWorks().map(({ level }) => level)) + 1 &&
  quietDue(read);
// From the Profesje tab, which the lead opens, on to the Kopalnia, and from
// there, after its digging, on to the Szlifiernia.
const mineTrip = (hash, read) => (hash === '#/profesje' && miningTour(hash, read) && !read.has('mining-dig') ? '#/profesje/gornictwo' : null);
const lapidaryTrip = (hash, read) => ((hash === '#/profesje' || onMine(hash)) && miningTour(hash, read) && read.has('mining-dig') ? '#/profesje/jubilerstwo' : null);
// Right after the chapter's card, from anywhere, and from the chat only
// right after its rules, so a later visit stays there; from the Walka
// whenever, its board of squares too (1778 A).
const quickHuntTrip = (hash, read, passed) =>
  (passed === 'quick-hunts-welcome' || ((onChat(hash) || onCommunity(hash)) && passed === 'community-rules') || hash.startsWith('#/walka') || hash === COMBAT_HUB) &&
  quickHuntDue(read)
    ? huntingGround()
    : null;

// The inner region the player hunts in now: of the open ones the character
// has reached, the one with the highest level.
function huntingGround() {
  const { level, classLevel } = state.character;
  let best = null;
  for (const region of state.content.regions) {
    for (const area of region.areas) {
      if (classLevel < area.unlockClassLevel || area.minLevel > level || (best && best.area.minLevel >= area.minLevel)) continue;
      best = { region, area };
    }
  }
  return best && `#/walka/${best.region.id}/${best.area.id}`;
}

function affordable(buildingId) {
  const building = state.character.camp.buildings.find((candidate) => candidate.id === buildingId);
  const have = { gold: state.character.gold, ...state.character.resources };
  return Boolean(building?.next) && Object.entries(building.next.cost).every(([id, amount]) => (have[id] ?? 0) >= amount);
}

// After the first building, or when there is nothing to build it with.
const campDone = (hash, read) => read.has('camp') && (campStarted() || !affordable('campfire'));

// When each line shows (`hash` is the screen's address, `read` the lines
// read) and, for all but a card, its place: a selector of the elements to
// light. A line shows when it is the first in the order that is due. `free`
// leaves the lit places to the player until the moment passes, `above` puts
// the narrator above the first of them, `whole` lights them all in one ring,
// which the camera takes in whole even if it has to draw back, `unfold`
// opens what folds there first (the place's own fold, told by an "unfold"
// event, and a "Jak to działa?" inside it), `delay` lets the screen be seen
// first, and `browse` has the fights' tabs take turns while the line is told.
// `sweep` has the camera ride, at the screen's own size, from place to
// place in their order, each as the line tells its name (the text of the
// element `sweep` names in it), and back to the first after the line; the
// light rides along on one place at a time, the narrator above it. A line
// with `go` (an address for the moment, given the line just passed) takes
// the player to that screen by itself when nothing else is due where they
// are.
// `survey` has the camera take in the whole of a place for a moment before
// the light, with nothing lit: the camp's board before its plots. A `late`
// line is told also after the ending, once, to a character that finished
// the introduction before the line was written. `tab` names the button of
// the tab that holds the places, opened first: a tab not open is not drawn
// at all, so its places would be missing (the Karczma's, settlement.js); or
// the button of a fold (aria-expanded) whose places stay hidden till it
// opens ("Opcje wyprawy", screens/combat.js).
const BEATS = {
  ask: { when: (hash, read) => read.size === 0 },
  intro: { when: () => true },
  purpose: { when: () => true },
  test: { when: () => true },
  'tap-region': { place: mark('region-windfalls'), when: (hash, read) => hash === '#/walka' && firstTrip(read) },
  'tap-area': { place: mark('area-windfalls-edge'), when: (hash, read) => hash === '#/walka/windfalls' && firstTrip(read) },
  // The author: the introduction shows the Bestiariusz too, before the
  // first exploration, while every creature in it is still a shadow.
  bestiary: { place: mark('bestiary-windfalls-edge'), when: (hash, read) => hash === '#/walka/windfalls/windfalls-edge' && firstTrip(read) },
  trial: { place: mark('duration'), when: (hash, read) => hash === '#/walka/windfalls/windfalls-edge' && firstTrip(read) },
  'tap-start': { place: mark('start'), when: (hash, read) => hash === '#/walka/windfalls/windfalls-edge' && firstTrip(read) },
  skip: { place: mark('skip-activity'), when: (hash) => hash.startsWith('#/walka') && running() },
  'tap-skip': { place: mark('skip-activity'), when: (hash, read) => hash.startsWith('#/walka') && running() && !read.has('report') },
  'tap-claim': { place: mark('claim'), when: (hash, read) => hash.startsWith('#/walka') && finished() && !read.has('report') },
  report: { when: onReport },
  'report-summary': { place: mark('report-summary'), when: onReport },
  'report-system': { place: mark('report-system'), when: onReport },
  'report-fights': { place: `${mark('report-fights')}, ${mark('report-fight')}`, whole: true, browse: true, when: onReport },
  'report-items': { place: mark('report-items'), when: onReport },
  'report-account': { place: mark('report-account'), whole: true, unfold: true, when: onReport },
  'lead-character': {
    place: '.nav-item[href="#/postac"]',
    when: (hash, read) => read.has('report') && !read.has('character') && !hash.startsWith('#/postac'),
  },
  character: { place: mark('slot-weapon'), when: (hash) => hash === '#/postac' },
  'lead-stats': {
    place: '.nav-item[href="#/postac/statystyki"]',
    when: (hash, read) => hash === '#/postac' && read.has('character') && !read.has('stats') && isUnlocked('stats'),
  },
  stats: { place: mark('auto-points'), when: (hash, read) => hash === '#/postac/statystyki' && read.has('character') },
  'free-points': {
    place: `${mark('auto-points')}, .stat-add, .pending-bar`,
    free: true,
    above: true,
    when: (hash, read) => hash === '#/postac/statystyki' && read.has('stats') && freePoints(),
  },
  // The tent in the top bar on a phone, the camp's tab in the menu on a
  // computer (508 A) or below on a phone whose player has it there (campBelow
  // in shortcut.js); the one not shown is not lit.
  'lead-camp': {
    place: '.camp-button, #nav-main > .nav-item[href="#/oboz"]',
    when: (hash, read) => read.has('character') && !read.has('camp') && !freePoints() && !hash.startsWith('#/oboz'),
  },
  // The resources over the board, on a computer in the top bar (505 A).
  camp: { place: `${mark('camp-stock')}, .gold-stock--wood, .gold-stock--stone, .gold-stock--iron-ore`, when: onBoard },
  'camp-sawmill': { place: mark('plot-sawmill'), survey: '.camp-board, .camp-scene', when: (hash) => onBoard(hash) && !campStarted() },
  'camp-quarry': { place: `${mark('plot-quarry')}, ${mark('plot-mine')}`, when: (hash) => onBoard(hash) && !campStarted() },
  'camp-lake': { place: mark('plot-midas-lake'), when: (hash) => onBoard(hash) && !campStarted() },
  'camp-anvil': { place: mark('plot-anvil'), when: (hash) => onBoard(hash) && !campStarted() },
  'camp-loot-shed': { place: `${mark('plot-loot-shed')}, ${mark('plot-scrap-bench')}`, when: (hash) => onBoard(hash) && !campStarted() },
  'camp-craft-table': { place: mark('plot-craft-table'), when: (hash) => onBoard(hash) && !campStarted() },
  'camp-level': { place: mark('camp-level'), when: (hash) => onBoard(hash) && !campStarted() },
  'lead-campfire': {
    place: mark('plot-campfire'),
    when: (hash, read) => onBoard(hash) && read.has('camp') && !campStarted() && affordable('campfire'),
  },
  'tap-build': {
    place: mark('build'),
    when: (hash, read) => hash === '#/oboz/campfire' && read.has('camp') && !campStarted() && affordable('campfire'),
  },
  'camp-countdown': { place: mark('build-countdown'), when: (hash) => hash.startsWith('#/oboz') && campStarted() },
  // The author: the gold and the Punkty Systemu, and under them the list
  // with the rest, Punkty Czasu among it, before the settings; a tap on the
  // gold unfolds the list, which stays in sight a moment before the next line.
  wallet: { place: '.topbar .gold', when: campDone },
  // The gear by its class: its label tells the author's bug reports (664).
  settings: { place: '.topbar .settings-button', delay: 2500, when: campDone },
  quests: { place: mark('quests'), late: true, when: campDone },
  // The author: and the Encyklopedia. The book in the top bar opens it, and
  // there the narrator points at the class's first set, with the weapon of
  // the first exploration. Told also to those who finished before, as the
  // quests were.
  'encyclopedia-lead': {
    place: '.encyclopedia-button',
    late: true,
    when: (hash, read) => campDone(hash, read) && !hash.startsWith('#/encyklopedia') && !read.has('encyclopedia'),
  },
  encyclopedia: { place: mark('encyclopedia-set'), unfold: true, late: true, when: (hash, read) => campDone(hash, read) && hash.startsWith('#/encyklopedia') },
  // The author (6.11.2026): and the Sklep Systemu, its stall in the top bar.
  // Told also to those who finished before, as the Encyklopedia was, but
  // never over a report they have not seen.
  'shop-system': { place: '.topbar .system-shop', late: true, when: (hash, read) => campDone(hash, read) && !onReport(hash) },
  ending: { when: campDone },
  // The Szybkie Polowanie chapter, right after the introduction (1630 A).
  'quick-hunts-welcome': { when: quickHuntsDue },
  'community-ending': { place: mark('quick-hunt'), go: quickHuntTrip, when: quickHuntHere },
  // The Umiejętności chapter, after the introduction.
  'skills-welcome': { when: skillsDue },
  'skills-lead-character': { place: '.nav-item[href="#/postac"]', when: (hash, read) => skillsTour(hash, read) && !hash.startsWith('#/postac') },
  'skills-lead': { place: '.nav-item[href="#/postac/umiejetnosci"]', when: (hash, read) => skillsTour(hash, read) && hash.startsWith('#/postac') && !onSkills(hash) },
  'skills-intro': { place: mark('skills-intro'), when: skillsHere },
  'skills-paths': { place: mark('skills-path'), sweep: '.skill-path-name', when: skillsHere },
  'skills-card': { when: skillsHere },
  'skills-choice': { when: skillsHere },
  'skills-points': { place: mark('skills-points'), when: skillsHere },
  'skills-evolution': { when: skillsHere },
  'skills-ending': { when: skillsHere },
  // The Profesje chapter, after the Umiejętności.
  'professions-welcome': { when: professionsDue },
  'professions-lead': { place: '.nav-item[href="#/profesje"]', when: (hash, read) => professionsTour(hash, read) && !onProfessions(hash) },
  // The line asks to read the System's words, most of them folded under
  // "Jak to działa?" (315 A): they unfold (664).
  'professions-intro': { place: mark('professions-intro'), unfold: true, when: professionsHere },
  'professions-list': { place: mark('professions-list'), when: professionsHere },
  'professions-ending': { when: professionsHere },
  // Orders one after another (3144 A, 22.12.2026), on a line of its own once
  // the character has worked: at who works on the tab (work-queue.js).
  'professions-queue': { place: mark('professions-queue'), whole: true, when: (hash, read) => onProfessions(hash) && workedOnce() && quietDue(read) },
  // The Społeczność chapter, after the Profesje.
  'community-welcome': { when: communityDue },
  'community-lead': {
    place: '.nav-item[href="#/spolecznosc"]',
    when: (hash, read) => communityTour(hash, read) && !onCommunity(hash) && !onChat(hash) && !read.has('community-rules'),
  },
  // The parts first (the author: "Przebuduj Samouczek społecznosci pod nowy
  // tryb zakładek"), the squares of the board since #372, then the chat's
  // rules on the Czat.
  'community-tabs': { place: mark('community-doors'), when: communityHere },
  'community-rules': { place: mark('community-rules'), go: rulesTrip, when: rulesHere },
  // The Rzemiosło chapter, after all the others.
  'crafting-welcome': { when: craftingDue },
  'crafting-lead': { place: '.nav-item[href="#/profesje"]', when: (hash, read) => craftingTour(hash, read) && !hash.startsWith('#/profesje') },
  'crafting-patterns': { place: mark('workshop-patterns'), go: craftingTrip, when: craftingHere },
  'crafting-ending': { when: craftingHere },
  // The Osada chapter, after the Rzemiosło.
  'settlement-welcome': { when: settlementDue },
  // Its tab, whatever it opens.
  'settlement-lead': { place: '#nav-main > .nav-item[data-tab="osada"]', when: (hash, read) => settlementTour(hash, read) && !hash.startsWith('#/osada') && !onWorld(hash) },
  'settlement-board': { place: mark('osada-board'), go: settlementTrip, when: settlementHere },
  // [Bractwa]
  // With the glade, at the line that leads there.
  'settlement-brotherhoods': { place: mark('osada-standings'), when: (hash, read) => lineHere('settlement-brotherhoods') && settlementHere(hash, read) },
  // [/Bractwa]
  'settlement-ending': {
    place: RESIDENTS.map((id) => mark(`osada-${id}`)).join(', '),
    whole: true,
    when: settlementHere,
    later: () => RESIDENTS.every(toCome),
  },
  // The places, each on its first visit after the board's tour.
  // The Karczma's lines each open the tab of their place (the author: "zrób
  // zakładki, bo też trzeba scrollować").
  'settlement-tavern-mug': { place: mark('tavern-mug'), tab: mark('tavern-tab-mug'), when: onPlace('tavern') },
  'settlement-tavern-hire': { place: mark('tavern-companions'), tab: mark('tavern-tab-companions'), when: onPlace('tavern') },
  'settlement-tavern-quarters': { place: mark('tavern-quarters'), tab: mark('tavern-tab-companions'), when: onPlace('tavern') },
  // The Tablica zleceń's Poszukiwani (644).
  'settlement-board-wanted': { place: mark('board-door-wanted'), when: onPlace('board') },
  // The oak of the Bractwa (its window, oak.js), on the first look at it once
  // it is awake: a card, which opens over the window.
  'settlement-oak': { when: onOak },
  // [Bractwa]
  // The Teren Bractw and its Łowisko (#366, 2619–2622), each on its first
  // visit, where the Bractwa module is on.
  'brotherhoods-glade': { when: onGlade },
  'brotherhoods-rooms': { place: mark('bractwa-kitchen'), when: onGladeSeen },
  'brotherhoods-people': { place: mark('bractwa-counting-room'), when: onGladeSeen },
  'brotherhoods-oak': { place: mark('bractwa-dab'), when: onGladeSeen },
  'brotherhoods-hunting-ground': { when: onHuntingGround },
  // [/Bractwa]
  'settlement-enchanter-affix': { place: mark('enchanter-services'), when: onPlace('enchanter') },
  'settlement-enchanter-element': { place: mark('enchanter-services'), when: onPlace('enchanter') },
  'settlement-enchanter-relation': { place: mark('resident-card'), when: onPlace('enchanter') },
  'settlement-hermit-reset': { place: mark('hermit-door-growth'), when: onPlace('hermitage') },
  'settlement-hermit-evolution': { place: mark('hermit-door-growth'), when: onPlace('hermitage') },
  'settlement-herbalist-buy': { place: mark('herbalist-buy'), when: onPlace('herbalist') },
  'settlement-herbalist-sell': { place: mark('herbalist-tab-sell'), when: onPlace('herbalist') },
  // [Bractwa]
  // Of the standing with the Bractwo Zielarzy, which is there only with the
  // glade; without it the two lines before say all of Jagna (3739-4).
  'settlement-herbalist-relation': { place: mark('resident-card'), when: (hash, read) => lineHere('settlement-herbalist-relation') && onPlace('herbalist')(hash, read) },
  // [/Bractwa]
  'settlement-market-offers': { place: mark('market-door-buy'), when: onMarketStart },
  'settlement-market-mine': { place: mark('market-door-mine'), when: onMarketStart },
  'settlement-market-residents': { place: mark('market-door-merchants'), when: onMarketStart },
  // Gościwit's card has the relation, as the other residents' have theirs.
  'settlement-market-company': { place: mark('resident-card'), when: onMarketStart },
  // The Kuźnia, the Garbarnia and the Stajnia (the author: "Zrób też
  // Samouczki analogiczne do reszty lokacji w Osadzie").
  // Both scrolls, the Zwój ochronny and the Zwój utrwalenia, in one ring.
  'settlement-forge-scrolls': { place: mark('forge-scrolls'), whole: true, when: onPlace('forge') },
  'settlement-forge-raise': { place: mark('forge-raise'), when: onPlace('forge') },
  'settlement-forge-relation': { place: mark('resident-card'), when: onPlace('forge') },
  // The Kup tab rather than its list, which is taller than a phone's screen.
  'settlement-tannery-buy': { place: mark('tannery-tab-buy'), when: onPlace('tannery') },
  'settlement-tannery-sell': { place: mark('tannery-tab-sell'), when: onPlace('tannery') },
  'settlement-tannery-relation': { place: mark('resident-card'), when: onPlace('tannery') },
  'settlement-stable-mounts': { place: mark('stable-mounts'), when: onPlace('stable') },
  'settlement-stable-party': { place: mark('stable-mounts'), when: onPlace('stable') },
  // The Salon Gier (543.2 A): each game at its square on the Salon's board (#354).
  'settlement-casino-lottery': { place: mark('casino-door-lottery'), when: onPlace('casino') },
  'settlement-casino-wheel': { place: mark('casino-door-wheel'), when: onPlace('casino') },
  // The Sala prób (645), its trials' tab opened where it has the Labirynt.
  'settlement-trial-hall': { place: mark('trial-hall'), tab: mark('trial-hall-tab-trials'), when: onPlace('trial-hall') },
  'settlement-quarters': { place: mark('quarters-companions'), when: onQuarters, later: () => toCome('tavern') },
  // The Ewolucja chapter, after all the others.
  'evolution-welcome': { when: evolutionDue },
  'evolution-lead': { place: '.nav-item[href="#/postac"]', when: (hash, read) => evolutionTour(hash, read) && !hash.startsWith('#/postac') },
  'evolution-choice': { place: mark('evolution-choice'), go: evolutionTrip, when: evolutionHere },
  'evolution-points': { when: evolutionHere },
  'evolution-ending': { when: evolutionHere },
  // The Wieże chapter, after all the others (515).
  'towers-welcome': { when: towersDue },
  'towers-lead': {
    place: '#nav-main > .nav-item[data-tab="walka"]',
    when: (hash, read) => towersTour(hash, read) && !onCombatHome(hash) && !onTowers(hash) && !read.has('towers-entries'),
  },
  'towers-entries': { place: mark('towers-entries'), go: towersTrip, when: towersHere },
  'towers-floor': { place: mark('tower-solo-floor'), when: towersHere },
  'towers-party': { place: mark('tower-party'), when: towersHere },
  'towers-ending': { when: towersHere },
  // The Górnictwo and Jubilerstwo chapter, after all the others (557). The
  // lead shows wherever else the player is, so a chapter left halfway goes on.
  'mining-welcome': { when: miningDue },
  'mining-lead': {
    place: '.nav-item[href="#/profesje"]',
    when: (hash, read) => miningTour(hash, read) && hash !== '#/profesje' && !onMine(hash) && !onLapidary(hash),
  },
  'mining-dig': { place: mark('mining-form'), go: mineTrip, when: (hash, read) => onMine(hash) && miningTour(hash, read) },
  'mining-jewels': { place: mark('jewel-patterns'), go: lapidaryTrip, when: atLapidary },
  'mining-setting': { place: mark('jewel-tab-set'), go: lapidaryTrip, when: atLapidary },
  'mining-more': { go: lapidaryTrip, when: (hash, read) => (atLapidary(hash, read) && !worksToCome()) || worksToday(hash, read), later: worksToCome },
  'mining-ending': { go: lapidaryTrip, when: atLapidary },
  // The Portale chapter, after all the others (738).
  'portals-welcome': { when: portalsDue },
  'portals-lead': {
    place: '#nav-main > .nav-item[data-tab="walka"]',
    when: (hash, read) => portalsTour(hash, read) && !onCombatHome(hash) && !onPortals(hash) && !read.has('portals-lands'),
  },
  'portals-lands': { place: mark('portal-gold'), go: portalsTrip, when: portalsHere },
  'portals-stages': { place: mark('portal-gold-stage'), when: portalsHere },
  'portals-sweep': { when: portalsHere },
  // The Labirynt chapter, after all the others (878): the map, the
  // fighters with the HP they carry, the day's levels and its rewards.
  'labyrinth-welcome': { when: labyrinthDue },
  'labyrinth-lead': {
    place: '#nav-main > .nav-item[data-tab="osada"]',
    when: (hash, read) => labyrinthTour(hash, read) && !hash.startsWith('#/osada') && !onWorld(hash) && !read.has('labyrinth-map'),
  },
  'labyrinth-map': { place: mark('labyrinth-map'), go: labyrinthTrip, when: labyrinthHere },
  'labyrinth-wounds': { place: mark('labyrinth-party'), when: labyrinthHere },
  'labyrinth-levels': { place: mark('labyrinth-steps'), when: labyrinthHere },
  'labyrinth-guardians': { place: mark('labyrinth-gains'), when: labyrinthHere },
  // The Gildia, for a member (6.11.2026): its tabs on the first look at its
  // page, then each tab on its first look, the Wyprawa Gildii (646) too.
  // Not where the Gildia is a board (GUILD_BOARD): it has no tabs, so the
  // court and its Fame strip have lines of their own (the author's 1443).
  'guild-tabs': { place: mark('guild-tabs'), when: (hash, read) => lineHere('guild-tabs') && onGuildPage(hash) && inGuild(read) },
  'guild-court': { place: mark('guild-tabs'), when: (hash, read) => lineHere('guild-court') && hash === '#/gildia' && inGuild(read) },
  'guild-fame': { place: mark('guild-fame'), when: (hash, read) => lineHere('guild-fame') && hash === '#/gildia' && inGuild(read) },
  // The four buildings, folded, in one ring. Not where the Gildia is a board
  // (GUILD_BOARD): the Laboratorium took the Siedziba's place, and the line
  // still tells of its four buildings; a new one comes with the board's own
  // tutorials (the author, 2.12.2026: „Stare kwestie narratora i samouczki
  // pójdą do utylizacji raczej”).
  'guild-seat': { place: mark('guild-seat-building'), when: (hash, read) => lineHere('guild-seat') && guildTab('seat')(hash, read) },
  // Its place on the board, the Laboratorium (1443).
  'guild-lab': { place: mark('guild-seat-building'), when: (hash, read) => lineHere('guild-lab') && guildTab('seat')(hash, read) },
  // The Oblężenie's head; its tutorial opens once the narrator is quiet
  // (siege-tutorial.js, 1444).
  'guild-siege': { place: mark('siege-head'), when: (hash, read) => lineHere('guild-siege') && guildTab('siege')(hash, read) },
  // The Opiekun in its home, in the Oblężenia's place (GUILD_KEEPER).
  'guild-keeper': { place: mark('guild-keeper'), whole: true, when: (hash, read) => lineHere('guild-keeper') && guildTab('keeper')(hash, read) },
  // The beast with its HP bar and "Atakuj", in one ring.
  'guild-beast': { place: mark('guild-beast'), whole: true, when: (hash, read) => lineHere('guild-beast') && guildTab('beast')(hash, read) },
  // The board's title and the words under it, "Liczy się to, co zrobisz od
  // pojawienia się próby na tablicy.", in one ring: the board itself is
  // taller than a screen. On the Tablica in squares and notes (NOTICE_TILES) the
  // guild's bar with its chests, over the notes.
  'guild-trials': {
    place: `${mark('guild-trials-board')} .fold-part-summary, ${mark('guild-trials-board')} .fold-part > p:first-of-type, ${mark('guild-trials-week')}`,
    whole: true,
    when: guildTab('trials'),
  },
  // The character's own request and the others', in one ring; the same in
  // the Wymiana.
  'guild-requests': { place: mark('guild-requests'), whole: true, when: guildTab('requests') },
  'guild-exchange': { place: mark('guild-exchange'), whole: true, when: guildTab('exchange') },
  'guild-expedition': { place: mark('guild-expedition-route'), when: (hash, read) => lineHere('guild-expedition') && guildTab('expedition')(hash, read) },
  // The same place in a week of the Brama's bosses (guild-gate.js): the
  // days' tiles, whose words are the author's (3057, 22.12.2026).
  'guild-gate': { place: mark('guild-gate-week'), whole: true, when: (hash, read) => lineHere('guild-gate') && guildTab('expedition')(hash, read) },
  // The week of bosses in the Leże Bestii and the Mapa za Bramą in the
  // Brama's place (3409, 3410, 23.12.2026).
  'guild-den': { place: mark('guild-gate-week'), whole: true, when: (hash, read) => lineHere('guild-den') && guildTab('beast')(hash, read) },
  'guild-map': { place: mark('guild-map-week'), whole: true, when: (hash, read) => lineHere('guild-map') && guildTab('expedition')(hash, read) },
  // Its teams in its place (GUILD_TEAMS; 3754, 27.12.2026): one line for
  // whoever comes, with a team or without, at the picture on top of the page.
  'guild-teams': { place: mark('guild-teams-week'), whole: true, when: (hash, read) => lineHere('guild-teams') && guildTab('expedition')(hash, read) },
  // The Warownia (647), on the first visit of the camp once it stands.
  'fortress-welcome': { when: (hash, read) => hash === '#/oboz' && Boolean(state.character.camp?.cornerstone?.fortress?.stands) && quietDue(read) },
  // The places of 6.11.2026, each a part of its own. The Drużyna: the
  // Przymierze's square on the Społeczność's board (#372).
  'party-intro': { place: mark('community-door-party'), when: partyHere },
  'fortress-stone': { place: mark('plot-cornerstone'), when: stoneHere },
  // The Trudna wyprawa, in the folded "Opcje wyprawy", which the narrator
  // opens; after Szybkie Polowanie's line where both are due.
  'hard-hunt': { place: mark('hard-hunt'), tab: '.hunt-options-toggle', when: (hash, read) => onHomeArea(hash) && Boolean(state.character.hardHunt) && quietDue(read) },
  // Only once the chest opens (843: the padlock below its level); a closed
  // chest's screen has no "W skrzyni" to point at.
  'account-chest': { place: mark('account-chest'), when: (hash, read) => hash === '#/oboz/skrzynia-konta' && !state.character.chestLock && quietDue(read) },
  // The Najazdy: the Szczelina's picture, and the square with what the
  // Odłamki Szczeliny buy.
  'invasions-rift': { place: mark('rift-scene'), when: riftShown },
  'invasions-last-fight': { place: mark('rift-rewards'), when: (hash, read) => riftShown(hash, read) && state.rift.open === true },
  // At the top of the report, where it says what the faint took, a moment
  // after the report opens: the player sees it first.
  'faint-first': { place: mark('report-summary'), delay: 2500, when: (hash, read) => faintReport(hash) && quietDue(read) },
  // Szczodre Gody (1044.8, 1046): on the first visit while the calendar
  // runs (to Christmas Eve), the welcome and the winter quests; the first
  // winter quest done; and the calendar's last window, Christmas Eve.
  'winter-welcome': { when: (hash, read) => winterRuns() && !onReport(hash) && quietDue(read) },
  'winter-quests': { when: (hash, read) => winterRuns() && !onReport(hash) && quietDue(read) },
  'winter-first-quest': { when: (hash, read) => winterRuns() && read.has('winter-quests') && winterQuestDone() && !onReport(hash) && quietDue(read) },
  'winter-eve': { when: (hash, read) => read.has('winter-quests') && winterLastDay() && !onReport(hash) && quietDue(read) },
  // The Niebo życzeń (newyear.js, 3094): on New Year's Eve before its window
  // opens, while the day's firework waits, as he asks for it; and at the first
  // moment of the new year, right after the show of midnight where the window
  // plays it, never over the year written in the sky.
  'newyear-eve': { when: (hash, read) => newYearRuns('eve') && !state.character.newyear.lit && !onReport(hash) && quietDue(read) },
  'newyear-midnight': { when: (hash, read) => newYearRuns('day') && !midnightShow() && !onReport(hash) && quietDue(read) },
};

let place = '#/walka';
let scroll = null; // the open card: { dialog, sheet, line, busy }
let light = null; // { line, root, note, frame, tapped, closing } while a place is lit
let waiting = null; // the timer looking for the place of the next line
let pause = null; // { id, at, timer } of a line waiting for its delay
let lastSpot = null; // { hash, line, at }: the last pointer, whose places the next light comes from
let surveying = null; // the line whose light waits while the camera takes in the whole of a place
const surveyed = new Set(); // the lines whose survey was seen on this page
let missed = null; // { id, hash }: a lead or a tap whose place this screen lacked

// While the introduction lasts the screen is the narrator's, also in the
// short pauses between the lines: it neither scrolls nor takes a tap, as if
// touch were off. Taps reach only the narrator, the places a lead or a tap
// asks for and a dialog the game opens meanwhile; a free light leaves its
// places and the scrolling to the player. A moment after the narrator has
// nothing more to show (a place this screen lacks, say) the player has the
// screen back, so the game never stops dead.
const HOLD = 2500;
// After 2 s, how long more a pointer's place is looked for: SLOW_TRIES
// looks SLOW_STEP ms apart (8 s).
const SLOW_STEP = 250;
const SLOW_TRIES = 32;
const SURVEY = 1000;
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' ']);
const blocker = h('div', { class: 'narrator-hold', hidden: true, 'aria-hidden': 'true', onClick: () => light?.nudge() });
let held = false;
let letGo = null; // the timer that gives the screen back

const freeLight = () => Boolean(light && BEATS[light.line.id].free);
// What may take a tap while the screen is held: the narrator, a dialog and
// the lit places of a lead or a tap.
const reachable = (target) =>
  Boolean(target.closest?.('.guide, dialog[open]')) ||
  Boolean(light && light.line.kind !== 'point' && places(light.line).some((element) => element.contains(target)));

// Meanwhile the rows of tabs that stay under the top bar as the page scrolls
// (the Społeczność's and the Gildia's) scroll with it (styles.css,
// .narrator-held), so the camera never frames a place behind them (the
// Gildia's tabs of 6.11.2026: the Siedziba's first building and the top of
// the Próby's board were hidden).
function hold() {
  clearTimeout(letGo);
  letGo = null;
  if (!held) {
    held = true;
    document.documentElement.classList.add('narrator-held');
    document.addEventListener('touchmove', still, { capture: true, passive: false });
    document.addEventListener('wheel', still, { capture: true, passive: false });
  }
  if (!blocker.isConnected) document.body.append(blocker);
  blocker.hidden = freeLight();
}

// The screen back to the player, at once or after a moment unless the
// narrator shows something meanwhile.
function release(after = HOLD) {
  clearTimeout(letGo);
  letGo = null;
  if (!held) return;
  if (after > 0) {
    letGo = setTimeout(() => release(0), after);
    return;
  }
  held = false;
  document.documentElement.classList.remove('narrator-held');
  blocker.hidden = true;
  blocker.style.clipPath = '';
  document.removeEventListener('touchmove', still, { capture: true });
  document.removeEventListener('wheel', still, { capture: true });
}

// The page keeps still. A dialog of the game scrolls on its own, and so does
// a parchment too long for its words (styles.css keeps the page out of it).
function still(event) {
  if (freeLight() || event.target.closest?.('dialog[open]:not(.narrator)')) return;
  const page = event.target.closest?.('.narrator-page, .guide-page');
  if (page && page.scrollHeight > page.clientHeight) return;
  if (event.cancelable) event.preventDefault();
}

// A tap from the keyboard, or one that slips past the layer, reaches only
// what is open; the narrator's own clicks (a lead's "Dalej") always do.
document.addEventListener(
  'click',
  (event) => {
    if (!held || !event.isTrusted || freeLight() || event.target === blocker || reachable(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  },
  true,
);
document.addEventListener(
  'keydown',
  (event) => {
    if (!held || freeLight() || reachable(event.target) || (event.key !== 'Tab' && event.key !== 'Enter' && !SCROLL_KEYS.has(event.key))) return;
    event.preventDefault();
  },
  true,
);
document.addEventListener(
  'contextmenu',
  (event) => {
    if (held && !freeLight()) event.preventDefault();
  },
  true,
);

// After a change of the character (app.js): a moment later, at the address
// the page is at then. An answer that opens a report ("Odbierz raport", an
// event's choice, Szybkie Polowanie, a Wieża, the Sala prób, a profession's
// work) brings the character a moment before the page goes to the report,
// and a chapter due with it (a new level, the character free again) began
// on the screen being left, its card staying over the report (664).
let soon = null;
export function narrateSoon() {
  clearTimeout(soon);
  soon = setTimeout(() => {
    soon = null;
    narrate(location.hash || place);
  });
}

// Called after every screen is drawn and every change of the character.
export function narrate(hash = place) {
  place = hash;
  const read = state.character?.tutorial;
  if (!read || !state.content?.tutorial) {
    // Without a character, as after "Usuń postać", its lines go too, and so
    // does the moment a line was waiting for: the next character's line
    // waits its own.
    if (!state.character) passedHere.clear();
    if (pause) {
      clearTimeout(pause.timer);
      pause = null;
    }
    closeCard();
    stopLight();
    aim([]);
    release(0);
    return;
  }
  // An open card goes on by itself, and so does a pointer rolling up after
  // "Dalej" and a survey: a change of the character meanwhile (its read line
  // saved, say) must not start the next line under it.
  if (scroll || light?.closing || surveying) return;
  // "Pomijaj objaśnienia narratora": a part begun before it was turned on
  // goes at once, wherever the player is, rather than when its next line
  // comes due (664: meanwhile the parts after it waited, and their messages
  // came all together later). Its first line was told, so without a word.
  if (skipsAll()) {
    const read = readNow();
    const part = [null, ...Object.keys(state.content.tutorial.chapters)].find((chapter) => begun(chapter, read));
    if (part === null) {
      skipAll();
      return;
    }
    if (part) {
      skipChapter(part, { quiet: true });
      return;
    }
  }
  const passed = justPassed;
  justPassed = null;
  const line = nextLine();
  if (pause && pause.id !== line?.id) {
    clearTimeout(pause.timer);
    pause = null;
  }
  if (!line) {
    stopLight();
    aim([]);
    // With "Pomijaj objaśnienia narratora" on, the narrator takes nobody
    // anywhere: a part begun before it was turned on went at once (above).
    const trip = skipsAll() ? null : tripTarget(passed);
    if (trip) {
      location.hash = trip;
      return;
    }
    release(readNow().has('ending') ? 0 : HOLD);
    return;
  }
  // "Pomijaj objaśnienia narratora": the line's part goes before anything
  // of it shows.
  if (skipsAll()) {
    passUntold(line);
    return;
  }
  // A line with a delay waits on its screen for a moment first.
  const delay = BEATS[line.id].delay ?? 0;
  if (delay > 0) {
    if (!pause) {
      stopLight();
      aim([]);
      hold();
      // The timer alone ends the wait: it can come a millisecond before
      // Date.now() says the delay is over (two clocks), and nothing else
      // would call again, so the line would never show.
      const waiting = { id: line.id, at: Date.now() + delay, timer: undefined };
      waiting.timer = setTimeout(() => {
        waiting.at = 0;
        narrate();
      }, delay);
      pause = waiting;
      return;
    }
    if (Date.now() < pause.at) return;
  }
  // A chapter begins when the game is opened, often before anything was
  // touched, and the browser lets no sound out until then: its line with a
  // recording waits for that first touch, so it is heard from the start. The
  // touch does what it was for first, e.g. opens a tab.
  if (line.chapter && told(line).voice && !touched && narrationWaits()) {
    stopLight();
    aim([]);
    release(0);
    return;
  }
  if (line.kind === 'card') {
    stopLight();
    aim([]);
    openCard(line);
  } else if (line.chapter && light?.line !== line && underWindow()) {
    stopLight();
    aim([]);
    release(0);
  } else lightUp(line);
}

// Whether a window is open over the screen. A chapter's pointer does not come
// then: its light and its parchment would lie under the window, with the
// narrator reading on (a page's first tap, which lets the sound out, often
// opens one). It comes as the window closes.
let covered = null;
function underWindow() {
  const above = document.querySelector('dialog[open]:not(.narrator)');
  if (above && above !== covered) {
    covered = above;
    const closed = () => {
      covered = null;
      narrate();
    };
    above.addEventListener('close', closed, { once: true });
  }
  return Boolean(above);
}

// The lines passed on this page. Each "Dalej" is saved on its own, and its
// answer can come late, after the next "Dalej": the list in it then lacks
// the line just passed, which must not show again (its parchment would
// unroll a second time). They go with the character.
const passedHere = new Set();
// The card or the pointer passed with "Dalej" just now, for the next line's `go`.
let justPassed = null;
const readNow = () => new Set([...state.character.tutorial, ...passedHere]);

// The introduction is over, the Społeczność chapter is not halfway (up to
// its rules), the Szybkie Polowanie's line is not due with the character at
// home (where the narrator takes the player, unless "Pomijaj objaśnienia
// narratora" will pass that; with the character away that line holds
// nothing up, 664), and
// nothing of the narrator's is on the screen or due here, so another
// parchment may open (email.js).
export function narratorIdle() {
  if (!state.character?.tutorial || !state.content?.tutorial) return false;
  const read = readNow();
  const halfway = !skipsAll() && ((read.has('community-welcome') && !read.has('community-rules')) || quickHuntDue(read));
  return !scroll && !light && !pause && !surveying && read.has('ending') && !halfway && !nextLine();
}

// The id of his line on the screen, or of the first one due here though it
// does not show yet (its words wait for the first touch of the page, its place
// is still drawn); null when he has nothing to say here. A window that opens
// by itself goes by it (newyear.js).
export function narratorLine() {
  if (!state.character?.tutorial || !state.content?.tutorial) return null;
  return (scroll?.line ?? light?.line ?? surveying ?? nextLine())?.id ?? null;
}

// The first line in the order that is due: a lead or a tap whenever its
// moment holds, a card or a pointer only until it is read, or while it is
// lit (a late line is read as soon as it lights up). After the ending only a
// late line is left, and the chapters' lines come.
function nextLine() {
  const read = readNow();
  const over = read.has('ending');
  const due = (line) =>
    (!kept(line) || !read.has(line.id) || light?.line === line) &&
    (line.chapter ? over : !over || BEATS[line.id]?.late) &&
    BEATS[line.id]?.when(place, read);
  const { lines } = state.content.tutorial;
  // [Bractwa]
  // On the glade and the Łowisko their own lines come before any other part's,
  // and none in the middle of them: also not while the page's own window
  // waits, nor right after them, while the player looks round the glade.
  if (over && (onGlade(place) || onHuntingGround(place))) {
    const own = lines.find((line) => line.chapter === 'brotherhoods' && due(line));
    if (own || (onGlade(place) && (gladeArrives() || passedHere.has('brotherhoods-oak')))) return own;
  }
  // [/Bractwa]
  return lines.find(due);
}

// Where a chapter's line with `go` takes the player now, if anywhere.
function tripTarget(passed) {
  const read = readNow();
  if (!read.has('ending')) return null;
  for (const line of state.content.tutorial.lines) {
    const go = line.chapter && BEATS[line.id]?.go;
    if (!go || (kept(line) && read.has(line.id))) continue;
    const target = go(place, read, passed);
    if (target && target !== place) return target;
  }
  return null;
}

// A line is read as soon as it is passed: the page counts it at once, and
// the server keeps it.
function markRead(id) {
  passedHere.add(id);
  if (!state.character.tutorial.includes(id)) state.character.tutorial = [...state.character.tutorial, id];
  call('POST', '/api/tutorial', { card: id }).catch(() => {});
}

// The chapters' lines stay as they were, for their own moments. After the
// ending (a late line, passed by "Pomijaj objaśnienia narratora") there are
// no first steps left to play, and nothing to say about them.
function skipAll() {
  const over = readNow().has('ending');
  closeCard();
  stopLight();
  aim([]);
  release(0);
  const read = new Set(state.character.tutorial);
  state.character.tutorial = state.content.tutorial.lines.filter((line) => kept(line) && (!line.chapter || read.has(line.id))).map((line) => line.id);
  for (const id of state.character.tutorial) passedHere.add(id);
  // The server plays the first steps meanwhile (an exploration, its report
  // and the Ognisko), and the screen draws the character it sends back.
  call('POST', '/api/tutorial', { skip: true })
    .then(() => over || toast(state.content.tutorial.skippedText))
    .catch((error) => toast(error.message));
}

// A chapter's "Pomiń": its lines are read, and nothing else happens.
// `quiet`: without the chapter's message (the switch's, below).
function skipChapter(chapter, { quiet = false } = {}) {
  closeCard();
  stopLight();
  aim([]);
  release(0);
  const ids = state.content.tutorial.lines.filter((line) => line.chapter === chapter && kept(line)).map((line) => line.id);
  state.character.tutorial = [...new Set([...state.character.tutorial, ...ids])];
  for (const id of ids) passedHere.add(id);
  call('POST', '/api/tutorial', { skip: true, chapter })
    .then(() => quiet || toast(state.content.tutorial.chapters[chapter].skippedText))
    .catch((error) => toast(error.message));
}

// A part's lines kept once read, in their order: the introduction's (null)
// or a chapter's.
const partLines = (chapter) => state.content.tutorial.lines.filter((line) => kept(line) && (line.chapter ?? null) === chapter);
// A part begun and not finished: its first line read, another still to come.
// A single place's line (the Warownia's, the Skrzynia Konta's) is a part of
// its own, which never is.
function begun(chapter, read) {
  const [first, ...more] = partLines(chapter);
  return more.length > 0 && read.has(first.id) && more.some((line) => !read.has(line.id));
}

// "Testuj samouczki" (app.js): a chapter told anew from its start. Its lines
// passed on this page are forgotten here too, or they would stay read until
// the page is opened again (the Wyprawa Gildii's line passed, then "Od
// nowa": nothing came on the next look at its tab).
export function forgetPart(chapter) {
  for (const line of partLines(chapter)) passedHere.delete(line.id);
}

// What "Pomiń" passes on a line: the introduction until its ending, or the
// line's chapter, but not on the last line of either; a late line after the
// ending has nothing left to pass.
function skipping(line) {
  const tutorial = state.content.tutorial;
  if (line.chapter) {
    const last = tutorial.lines.filter((other) => other.chapter === line.chapter).at(-1);
    return line === last ? null : { label: tutorial.chapters[line.chapter].skipLabel, pass: () => skipChapter(line.chapter) };
  }
  return line.id === 'ending' || readNow().has('ending') ? null : { label: tutorial.skipLabel, pass: skipAll };
}

// What "Pomijaj objaśnienia narratora" passes for a line due, its last one
// too: the line's chapter, as "Pomiń objaśnienie" does, or else the
// introduction, as "Pomiń wprowadzenie" does. The chapter's message says
// where its part waits, so it comes only with a part's first line, the card
// that opens it wherever the player is: a later one, as a place's line of an
// Osada toured before, a single place's line and the lines of a part told
// at its places alone (the Gildia's) go without a word (664: the message
// pointed where the player stood).
function passUntold(line) {
  if (!line.chapter) {
    skipAll();
    return;
  }
  const [first, ...more] = partLines(line.chapter);
  skipChapter(line.chapter, { quiet: more.length === 0 || first.kind !== 'card' || readNow().has(first.id) });
}

// "Pomijaj objaśnienia narratora" turned on in the settings (app.js): the
// line on the screen goes at once with its part, and so does a line that
// waits for its moment here.
export function passTold() {
  if (!state.character?.tutorial || !state.content?.tutorial) return;
  const line = scroll?.line ?? light?.line;
  if (line) passUntold(line);
  else narrate();
}

// A line as told to this character: its class's text for a line told per
// class, and for a female look its female version, with that version's own
// recording (none until it is recorded). A page in English plays the
// English recordings (audio/narration/en/, data/en/tutorial.json), the same
// for both looks as their words are; a line without one stays silent there
// rather than speak Polish (696 A, 715).
const englishVoice = (path) => (typeof path === 'string' && path.startsWith('audio/narration/en/') ? path : undefined);
function told(line) {
  const forClass = line.classes?.[state.character?.classId] ?? line;
  // On a computer a line may say it otherwise (519: "Kliknij" for
  // "Stuknij", the resources in the top bar).
  const own = (desktopLayout() && forClass.desktop) || forClass;
  const female = own.female && state.character?.appearance === 'female';
  const voice = language() === 'pl' ? (female ? own.female.voice : own.voice) : englishVoice(own.voice);
  return { ...line, text: female ? own.female.text : own.text, voice };
}
const words = (line) => told(line).text.map((text) => text.replaceAll('{points}', String(state.content.tutorial.startTimePoints)));
// A line's words and recording as told to this character, for the
// Samouczki, where the narrator's lines wait to be read again (1039).
export const lineWords = words;
export const lineVoice = (line) => told(line).voice;

// The line's recording, over quieter music. The next line's recording is
// fetched meanwhile, so it starts on time. `onStart` learns how long it is.
function speak(line, onStart) {
  if (!narratorVoiceOn()) return;
  const lines = state.content.tutorial.lines;
  const following = lines
    .slice(lines.indexOf(line) + 1)
    .map(told)
    .find((candidate) => candidate.voice);
  if (following) preloadNarration(following.voice);
  const { voice } = told(line);
  if (!voice) return;
  duckMusic(true);
  playNarration(voice, { onStart, onEnd: () => duckMusic(false) });
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The first touch of the page lets the sound out (app.js), and a chapter's
// line that waited for it comes a moment later.
const AFTER_TOUCH = 400;
let touched = false;
function firstTouch() {
  if (touched) return;
  touched = true;
  setTimeout(() => narrate(), AFTER_TOUCH);
}
document.addEventListener('pointerdown', firstTouch, { capture: true });
document.addEventListener('keydown', firstTouch, { capture: true });

// The card: the figure above a scroll in the middle of the screen. A card
// from the author of the game (speaker "author") has no figure.
function openCard(line) {
  const dialog = h('dialog', { class: 'narrator', 'aria-labelledby': 'narrator-label' });
  // Escape passes the card, like "Dalej".
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    next();
  });
  const sheet = h('div', { class: 'narrator-sheet' });
  const show = h('button', { type: 'button', class: 'button narrator-show', onClick: showCard }, icon('eye', { size: 18 }), state.content.tutorial.showLabel);
  const art = h('div', { class: 'narrator-art' }, narratorSprite());
  dialog.append(art, h('div', { class: 'narrator-scroll' }, rod(), sheet, rod()), show);
  document.body.append(dialog);
  hold();
  scroll = { dialog, sheet, art, line, busy: true, hidden: false };
  const { voice } = told(line);
  if (voice && narratorVoiceOn()) preloadNarration(voice);
  write(line);
  dialog.showModal();
  playSound('open');
  unrollCard();
}

function write(line) {
  const tutorial = state.content.tutorial;
  const author = line.speaker === 'author';
  const skip = skipping(line);
  scroll.art.hidden = author;
  fill(
    scroll.sheet,
    h(
      'div',
      { class: 'narrator-page' },
      h(
        'div',
        { class: 'narrator-head' },
        h('p', { class: 'narrator-label', id: 'narrator-label', text: author ? tutorial.authorLabel : t('Narrator') }),
        h('button', { type: 'button', class: 'narrator-hide', onClick: hideCard }, icon('eye-off', { size: 16 }), tutorial.hideLabel),
      ),
      h('div', { class: 'narrator-text' }, words(line).map((text) => h('p', { text }))),
      line.id === 'ask'
        ? choice(tutorial)
        : h(
            'div',
            { class: 'narrator-actions' },
            skip && h('button', { type: 'button', class: 'narrator-skip', text: skip.label, onClick: skip.pass }),
            h('button', { type: 'button', class: 'button narrator-next', text: tutorial.nextLabel, onClick: next }),
          ),
    ),
  );
}

// The first card asks whether to go through the introduction at all:
// "Wprowadź mnie", the recommended way, goes on like "Dalej".
function choice(tutorial) {
  return h(
    'div',
    { class: 'narrator-choice' },
    h('button', { type: 'button', class: 'button narrator-next', text: tutorial.startLabel, onClick: next }),
    h('span', { class: 'narrator-recommended', text: tutorial.recommendedLabel }),
    h('button', { type: 'button', class: 'button narrator-pass', text: tutorial.skipLabel, onClick: skipAll }),
  );
}

// The card unrolls and then is read. "Dalej" works at once, also while the
// parchment unrolls.
async function unrollCard() {
  const current = scroll;
  const line = current.line;
  current.busy = false;
  await roll(current.sheet, true);
  if (scroll !== current || current.line !== line || current.busy) return;
  $('.narrator-next', current.sheet)?.focus();
  speak(line);
}

// "Ukryj": the scroll rolls up and the screen behind it shows, while the
// narrator reads on; "Pokaż pergamin" unrolls it again.
async function hideCard() {
  if (!scroll || scroll.busy || scroll.hidden) return;
  const current = scroll;
  current.hidden = true;
  await roll(current.sheet, false);
  if (scroll !== current || !current.hidden) return;
  current.dialog.classList.add('narrator--hidden');
  $('.narrator-show', current.dialog)?.focus();
}

async function showCard() {
  if (!scroll || !scroll.hidden) return;
  const current = scroll;
  current.hidden = false;
  current.dialog.classList.remove('narrator--hidden');
  await roll(current.sheet, true);
  if (scroll === current && !current.hidden) $('.narrator-next', current.sheet)?.focus();
}

// "Dalej": the scroll rolls up, and unrolls again for the next card, or the
// game goes on.
async function next() {
  if (!scroll || scroll.busy) return;
  const current = scroll;
  current.busy = true;
  current.hidden = false;
  current.dialog.classList.remove('narrator--hidden');
  stopNarration();
  markRead(current.line.id);
  await roll(current.sheet, false);
  if (scroll !== current) return;
  const after = current.line.id === 'ending' ? null : nextLine();
  if (after?.kind === 'card' && !BEATS[after.id].delay) {
    current.line = after;
    write(after);
    unrollCard();
    return;
  }
  closeCard();
  // For the next line's `go`, as after a pointer (quickHuntTrip): from any
  // screen, the Encyklopedia the introduction ends on among them.
  justPassed = current.line.id;
  narrate();
}

function closeCard() {
  if (!scroll) return;
  stopNarration();
  stopRoll(scroll.sheet);
  if (scroll.dialog.open) scroll.dialog.close();
  scroll.dialog.remove();
  scroll = null;
}

// The places of a line drawn on the screen now.
function places(line) {
  const found = [...document.querySelectorAll(BEATS[line.id].place)];
  // A place folded under "Jak to działa?" (ui.js, howItWorks) opens for him.
  for (const element of found) {
    const folded = element.closest('details:not([open])');
    if (folded) folded.open = true;
  }
  return found.filter((element) => !element.hidden && element.getClientRects().length > 0);
}

// A place the player can see and tap: on the screen and not under a bar that
// stays in place, such as the navigation at the bottom.
function inView(element) {
  const rect = element.getBoundingClientRect();
  const x = (rect.left + rect.right) / 2;
  const y = (rect.top + rect.bottom) / 2;
  if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return false;
  const top = document.elementsFromPoint(x, y).find((hit) => !hit.closest('.guide') && hit !== blocker);
  return !top || element.contains(top) || top.contains(element);
}

// The light travels between two places as the camera does: gently at both
// ends.
const ease = (done) => (1 - Math.cos(Math.PI * done)) / 2;

// One box around a few, or between two at `done` (0 to 1) of the way.
const union = (boxes) =>
  boxes.reduce((all, box) => ({
    top: Math.min(all.top, box.top),
    bottom: Math.max(all.bottom, box.bottom),
    left: Math.min(all.left, box.left),
    right: Math.max(all.right, box.right),
  }));
const between = (from, to, done) =>
  Object.fromEntries(['top', 'bottom', 'left', 'right'].map((side) => [side, from[side] + (to[side] - from[side]) * done]));

// What a place covers on the screen, with whatever hangs out of it, such as
// a camp plot's name tag, unless the place clips it.
function boxOf(element) {
  const rect = element.getBoundingClientRect();
  const box = { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
  if (getComputedStyle(element).overflow !== 'visible') return box;
  for (const child of element.children) {
    const part = child.getBoundingClientRect();
    if (part.width === 0 || part.height === 0) continue;
    box.top = Math.min(box.top, part.top);
    box.bottom = Math.max(box.bottom, part.bottom);
    box.left = Math.min(box.left, part.left);
    box.right = Math.max(box.right, part.right);
  }
  return box;
}

// The light: a shade with a hole for each place, which takes every other
// tap, a ring around each place and the narrator beside them. A tap on the
// shade nudges the rings.
function lightUp(line) {
  if (light?.line === line) return;
  stopLight();
  // A place this screen lacked is looked for again without holding it.
  if (missed?.id !== line.id || missed.hash !== place) hold();
  let tries = 0;
  const look = () => {
    waiting = null;
    openTab(line);
    if (places(line).length > 0) {
      missed = null;
      if (BEATS[line.id].survey && !surveyed.has(line.id)) survey(line);
      else startLight(line);
      return;
    }
    // The screen may still be drawing.
    if (++tries < 20) {
      waiting = setTimeout(look, 100);
      return;
    }
    // A pointer's screen may wait for the server on a slow connection (the
    // Osada's places, the Targowisko, the Salon Gier: the tutorials' review
    // found their pointers passed over): the screen goes back to the player
    // while the place is looked for a while more.
    if (line.kind === 'point' && tries < 20 + SLOW_TRIES) {
      if (tries === 20) release(0);
      waiting = setTimeout(look, SLOW_STEP);
      return;
    }
    // A pointer at a place this screen does not have is passed over; for a
    // lead or a tap the player has the screen back.
    if (line.kind === 'point') {
      markRead(line.id);
      narrate();
      return;
    }
    missed = { id: line.id, hash: place };
    release(0);
  };
  look();
}

// The tab that holds a line's places, opened if another one is (`tab`):
// its button is tapped for the player, once the screen has drawn it. A
// fold's button says by aria-expanded whether it is open, a tab's by
// aria-selected.
function openTab(line) {
  const selector = BEATS[line.id].tab;
  const tab = selector && document.querySelector(selector);
  if (!tab) return;
  const expanded = tab.getAttribute('aria-expanded');
  if ((expanded === null ? tab.getAttribute('aria-selected') : expanded) !== 'true') tab.click();
}

// The camera takes in the whole of a place for a moment, with nothing lit,
// and then the line's light follows.
async function survey(line) {
  const whole = [...document.querySelectorAll(BEATS[line.id].survey)].filter((element) => element.getClientRects().length > 0);
  surveying = line;
  surveyed.add(line.id);
  lastSpot = null;
  hold();
  await aim(whole, { travel: true, whole: true }).done;
  await wait(SURVEY);
  if (surveying !== line) return;
  surveying = null;
  narrate();
}

function startLight(line) {
  const beat = BEATS[line.id];
  // A late line, told to those who finished the introduction before it was
  // written, is told once: it is read as soon as it lights up, so a game
  // closed meanwhile does not bring it back (the author: "odtwarza mi sie
  // samouczek encyklopedii [...] co jakis czas jak wchodze").
  const tellOnce = beat.late && kept(line);
  const shade = h('div', { class: 'guide-shade', onClick: nudge });
  const rings = h('div', { class: 'guide-rings', 'aria-hidden': 'true' });
  const note = line.kind === 'tap' ? bubbleNote(line) : scrollNote(line);
  const passing = skipping(line);
  const skip = passing && h('button', { type: 'button', class: 'guide-skip', text: passing.label, onClick: passing.pass });
  const root = h('div', { class: 'guide' }, shade, rings, note.element, skip);
  document.body.append(root);
  light = { line, root, note, frame: 0, closing: false, nudge, sweep: beat.sweep ? { at: 0, move: null } : null };
  if (tellOnce) markRead(line.id);
  hold();
  const corners = skip && skipCorners(skip);
  // The camera goes to the place, framing it with room for the narrator
  // (beside it on a bar, the camera goes home). On the same screen as the
  // pointer before, it travels from there and the light travels with it.
  // Then the narrator steps in and the parchment unrolls, slowly.
  const before = lastSpot?.hash === place && performance.now() - lastSpot.at < 3000 && !calm() ? lastSpot.line : null;
  lastSpot = null;
  if (beat.unfold) {
    for (const element of places(line)) {
      element.dispatchEvent(new Event('unfold'));
      for (const fold of element.querySelectorAll('details.how-more:not([open])')) fold.open = true;
    }
  }
  // A sweep starts on the first place.
  const shot = aim(beat.sweep ? places(line).slice(0, 1) : places(line), { zoom: !beat.free && !beat.sweep, travel: Boolean(before), keep: beat.above ? 0 : note.height() + 20, above: Boolean(beat.sweep), whole: beat.whole });
  light.slide = before && { from: before, start: shot.start, duration: Math.max(shot.duration, 700) };
  note.element.classList.add('guide-note--waiting');
  Promise.all([shot.done, wait(light.slide?.duration ?? 0)]).then(async () => {
    if (light?.line !== line) return;
    note.element.classList.remove('guide-note--waiting');
    if (!calm()) {
      note.element.classList.add('guide-note--arriving');
      await wait(300);
      if (light?.line !== line) return;
    }
    note.open();
  });

  // A tap on a place goes through to the game. After a lead or a tap the
  // next line follows the screen or the character it changes; a free light
  // stays until its moment passes.
  const tapped = (event) => {
    if (line.kind === 'point' || beat.free || !light || light.line !== line) return;
    if (places(line).filter(inView).some((element) => element.contains(event.target))) {
      if (kept(line)) markRead(line.id);
      stopLight();
      setTimeout(() => narrate(), 700);
    }
  };
  document.addEventListener('click', tapped, true);
  light.tapped = tapped;
  // With the places left to the player the screen still scrolls under the
  // shade, which only dims it; taps outside the places are held back here.
  if (beat.free) {
    shade.classList.add('guide-shade--see-through');
    const holdBack = (event) => {
      if (event.target.closest('.guide') || places(line).some((element) => element.contains(event.target))) return;
      event.preventDefault();
      event.stopPropagation();
      nudge();
    };
    document.addEventListener('click', holdBack, true);
    light.holdBack = holdBack;
  }

  const follow = () => {
    if (!light || light.line !== line) return;
    const found = places(line);
    if (found.length === 0) {
      // Drawn anew without the place: the next line decides.
      stopLight();
      narrate();
      return;
    }
    const pad = 6;
    const width = window.innerWidth;
    const height = window.innerHeight;
    // While the places are out of sight (the screen still scrolling to
    // them), the shade has no holes and the narrator waits by the first.
    const fit = (box) => ({
      top: Math.max(0, box.top),
      bottom: Math.min(height, box.bottom),
      left: Math.max(0, box.left),
      right: Math.min(width, box.right),
    });
    const padded = (element) => {
      const rect = boxOf(element);
      return { top: rect.top - pad, bottom: rect.bottom + pad, left: rect.left - pad, right: rect.right + pad };
    };
    // While the light travels from the last pointer's places, it goes from
    // where the camera shows them to where it shows these; otherwise it
    // stands only on places in sight.
    const slide = light.slide;
    const done = slide ? Math.min(1, (performance.now() - slide.start) / slide.duration) : 1;
    if (slide && done >= 1) light.slide = null;
    const seen = found.filter(inView);
    const left = slide && done < 1 ? places(slide.from).map(padded) : [];
    const gliding = left.length > 0;
    // A whole light is one ring around all its places. A sweeping one stands
    // on one place at a time and rides on with the camera (see `sweep`).
    const sweep = light.sweep;
    if (sweep?.shares) {
      const next = Math.min(found.length - 1, sweepTarget(sweep, performance.now()));
      if (next !== sweep.at) {
        const shot = aim([found[next]], { zoom: false, keep: note.height() + 20, above: true, slow: SWEEP.ride });
        sweep.move = { from: sweep.at, start: shot.start, duration: shot.duration };
        sweep.at = next;
      }
    }
    const swept = () => {
      const here = padded(found[Math.min(sweep.at, found.length - 1)]);
      const { move } = sweep;
      const along = move && move.duration > 0 ? Math.min(1, (performance.now() - move.start) / move.duration) : 1;
      return along < 1 ? between(padded(found[Math.min(move.from, found.length - 1)]), here, ease(along)) : here;
    };
    const ringed = (elements) => (beat.whole ? [union(elements.map(padded))] : sweep ? [swept()] : elements.map(padded));
    const boxes = gliding
      ? ringed(found).map((box) => fit(between(union(left), box, ease(done))))
      : ringed(seen.length > 0 ? seen : found.slice(0, 1)).map(fit);
    const lit = gliding ? boxes.length : seen.length > 0 ? boxes.length : 0;
    const holes = boxes.slice(0, lit).map((box) => `M${box.left} ${box.top}H${box.right}V${box.bottom}H${box.left}Z`).join('');
    shade.style.clipPath = `path(evenodd, 'M0 0H${width}V${height}H0Z${holes}')`;
    // The held screen lets taps through only to the places of a lead or a tap.
    blocker.style.clipPath = line.kind === 'point' || beat.free ? '' : shade.style.clipPath;
    light.drawn = boxes.slice(0, lit);
    while (rings.children.length < lit) rings.append(h('div', { class: 'guide-ring' }));
    while (rings.children.length > lit) rings.lastChild.remove();
    boxes.slice(0, lit).forEach((box, index) => {
      Object.assign(rings.children[index].style, {
        top: `${box.top}px`,
        left: `${box.left}px`,
        width: `${box.right - box.left}px`,
        height: `${box.bottom - box.top}px`,
      });
    });
    // The narrator stands below the places, or above them when there is more
    // room there or the beat wants it there; it never leaves the screen.
    const above = beat.above || Boolean(sweep);
    const anchor = above
      ? boxes[0]
      : boxes.reduce((all, box) => ({
          top: Math.min(all.top, box.top),
          bottom: Math.max(all.bottom, box.bottom),
          left: Math.min(all.left, box.left),
          right: Math.max(all.right, box.right),
        }));
    const tall = note.height();
    const gap = 14;
    const roomBelow = height - anchor.bottom - gap;
    const underneath = !above && (roomBelow >= tall || roomBelow >= anchor.top - gap);
    const element = note.element;
    element.classList.toggle('guide-note--below', underneath);
    element.classList.toggle('guide-note--above', !underneath);
    const limit = height - tall - 8;
    if (underneath) Object.assign(element.style, { top: `${Math.max(8, Math.min(anchor.bottom + gap, limit))}px`, bottom: '' });
    else Object.assign(element.style, { top: '', bottom: `${Math.max(8, Math.min(height - anchor.top + gap, limit))}px` });
    // A bubble's tail points at the middle of the places.
    if (note.tail) {
      const box = note.tail.getBoundingClientRect();
      const middle = (anchor.left + anchor.right) / 2 - box.left;
      note.tail.style.setProperty('--tail-x', `${Math.min(box.width - 18, Math.max(18, middle))}px`);
    }
    if (corners) keepClear(skip, corners, element.getBoundingClientRect(), boxes.slice(0, lit));
    light.frame = requestAnimationFrame(follow);
  };
  follow();

  function nudge() {
    for (const ring of rings.children) {
      ring.classList.remove('guide-ring--nudge');
      // Restarts the animation.
      void ring.offsetWidth;
      ring.classList.add('guide-ring--nudge');
    }
  }
}

// A command: the narrator alone with a bubble.
function bubbleNote(line) {
  const bubble = h('div', { class: 'guide-bubble', role: 'status' }, words(line).map((text) => h('p', { text })));
  const element = h('div', { class: 'guide-note' }, narratorSprite(), bubble);
  return { element, tail: bubble, height: () => element.offsetHeight, open: () => speak(line) };
}

// A pointer or a lead: the narrator with a small scroll that unrolls.
// "Dalej" passes a pointer; on a lead it does what a tap on the place does.
function scrollNote(line) {
  const tutorial = state.content.tutorial;
  const pointer = line.kind === 'point';
  const go = () => (places(line).find(inView) ?? places(line)[0])?.click();
  const sheet = h(
    'div',
    { class: 'guide-sheet' },
    h(
      'div',
      { class: 'guide-page', role: 'status' },
      words(line).map((text) => h('p', { text })),
      h(
        'div',
        { class: 'guide-actions' },
        h('button', { type: 'button', class: 'narrator-hide', onClick: hide }, icon('eye-off', { size: 16 }), tutorial.hideLabel),
        h('button', { type: 'button', class: 'button guide-next', text: tutorial.nextLabel, onClick: pointer ? onward : go }),
      ),
    ),
  );
  const element = h('div', { class: 'guide-note guide-note--scroll' }, narratorSprite(), h('div', { class: 'guide-scroll' }, rod(), sheet, rod()));
  // Rolled up until it unrolls: the narrator steps in with the rods
  // together, so the parchment does not show open and then unroll again.
  if (!calm()) sheet.style.height = '0px';
  const show = h('button', { type: 'button', class: 'button narrator-show guide-show', onClick: unhide }, icon('eye', { size: 18 }), tutorial.showLabel);
  // "Ukryj": the parchment rolls up and the lit places stay; the narrator
  // reads on. "Pokaż pergamin" brings it back.
  let hidden = false;
  async function hide() {
    if (hidden || !light || light.line !== line || light.closing) return;
    hidden = true;
    await roll(sheet, false);
    if (!hidden || light?.line !== line) return;
    element.classList.add('guide-note--hidden');
    light.root.append(show);
    show.focus({ preventScroll: true });
  }
  async function unhide() {
    if (!hidden) return;
    hidden = false;
    show.remove();
    element.classList.remove('guide-note--hidden');
    await roll(sheet, true);
    if (!hidden && light?.line === line) $('.guide-next', sheet)?.focus({ preventScroll: true });
  }
  // The rods and the whole parchment, whether rolled or not, so the
  // narrator does not jump while it unrolls.
  const height = () => Math.max(element.offsetHeight, sheet.scrollHeight + 24);
  const open = async () => {
    const unrolling = roll(sheet, true, 1000);
    sheet.style.height = '';
    await unrolling;
    if (light?.line !== line || light.closing) return;
    $('.guide-next', sheet)?.focus({ preventScroll: true });
    const sweep = light.sweep && startSweep(line);
    speak(line, sweep && ((seconds) => Object.assign(sweep, { start: performance.now(), duration: seconds * 1000 })));
    if (BEATS[line.id].browse) browseFights(line);
  };
  // "Dalej": the parchment rolls up and the narrator steps away, then the
  // next line.
  async function onward() {
    if (!light || light.line !== line || light.closing) return;
    light.closing = true;
    stopNarration();
    markRead(line.id);
    await roll(sheet, false);
    if (!calm()) {
      element.classList.add('guide-note--leaving');
      await wait(250);
    }
    // The next pointer's camera and light travel from here.
    if (light?.drawn?.length) lastSpot = { hash: place, line, at: performance.now() };
    stopLight();
    justPassed = line.id;
    narrate();
  }
  return { element, tail: null, height, open };
}

// While the narrator tells of the fights' tabs, they take turns as if
// tapped: the other fights one by one while it says they can be chosen,
// then the starred one, which the report opens on, as it speaks of the star.
// The times are those of the line's recordings (report-fights.mp3), from the
// start of the voice; without the voice the text shows as long. A line
// passed sooner stops the turns.
const BROWSE = { from: 4600, until: 7400, back: 8200, most: 3 };

function browseFights(line) {
  const tabs = () => [...document.querySelectorAll(`${mark('report-fights')} [role="tab"]`)];
  const all = tabs();
  const key = Math.max(0, all.findIndex((tab) => tab.querySelector('.fight-tab-key')));
  const others = all.map((_, index) => index).filter((index) => index !== key).slice(0, BROWSE.most);
  if (others.length === 0) return;
  const step = (BROWSE.until - BROWSE.from) / others.length;
  // The tabs are drawn anew after each choice, so each turn finds its own.
  const turn = (index) => {
    if (light?.line === line && !light.closing) tabs()[index]?.click();
  };
  others.forEach((index, order) => setTimeout(() => turn(index), BROWSE.from + step * order));
  setTimeout(() => turn(key), BROWSE.back);
}

// A sweep (`sweep`) goes at the line's pace: that of its recording once it
// plays, or as long as the words take to read without it. Each place has
// its share of the line, where its name is told (without the name, its turn
// in the order), and the camera sets off one slow ride before it.
const SWEEP = { ride: 2000, letters: 11 };

function startSweep(line) {
  const text = words(line).join(' ');
  let last = 0;
  const shares = places(line).map((element, index, all) => {
    const name = element.querySelector(BEATS[line.id].sweep)?.textContent;
    const at = name ? text.indexOf(name) : -1;
    last = Math.max(last, at >= 0 ? at / text.length : index / all.length);
    return last;
  });
  return Object.assign(light.sweep, { shares, start: performance.now(), duration: (text.length / SWEEP.letters) * 1000 });
}

// The place the camera is at or on its way to: each from a ride before its
// name is told (with the animations off, as it is told), and the first again
// after the line.
function sweepTarget(sweep, now) {
  const time = now - sweep.start;
  if (time >= sweep.duration) return 0;
  const lead = calm() ? 0 : SWEEP.ride;
  let at = 0;
  sweep.shares.forEach((share, index) => {
    if (index > 0 && time >= share * sweep.duration - lead) at = index;
  });
  return at;
}

function stopLight() {
  clearTimeout(waiting);
  waiting = null;
  if (!light) return;
  stopNarration();
  cancelAnimationFrame(light.frame);
  document.removeEventListener('click', light.tapped, true);
  if (light.holdBack) document.removeEventListener('click', light.holdBack, true);
  light.root.remove();
  light = null;
  blocker.style.clipPath = '';
  blocker.hidden = !held;
}

// "Pomiń wprowadzenie" keeps to a corner clear of the lit places and the
// narrator: the top left one, or else the bottom left, the top right or the
// bottom right. When every corner touches one of them, it never covers the
// narrator's words: a corner over a lit place will do (the author: "pomiń
// objaśnienie zasłania nierzadko tekst, powinno być mniejsze i w
// odpowiednim miejscu"). The corners are measured once for each light.
const CORNERS = ['', 'guide-skip--bottom', 'guide-skip--right', 'guide-skip--bottom guide-skip--right'];

function skipCorners(skip) {
  const corners = CORNERS.map((name) => {
    skip.className = `guide-skip ${name}`.trim();
    return { name: skip.className, box: skip.getBoundingClientRect() };
  });
  skip.className = corners[0].name;
  return corners;
}

const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

function keepClear(skip, corners, note, lit) {
  const clearOf = (taken) => corners.find(({ box }) => !taken.some((other) => overlap(box, other)));
  const corner = clearOf([note, ...lit]) ?? clearOf([note]) ?? corners[0];
  if (skip.className !== corner.name) skip.className = corner.name;
}
