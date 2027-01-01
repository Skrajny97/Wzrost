// The frame around every game screen: the fixed top bar (levels, the
// narrator's quests, HP and mana, character and class XP, gold and Punkty
// Systemu with the camp's resources, the camp, current activity with the
// Encyklopedia beside it) and the two bottom bars, the main menu and the
// character bar with its own background. On a computer the menu runs down
// the left, with the camp among its tabs and each open part of the game's
// shortcuts under its tab, and the top bar shows the camp's resources and
// the Punkty Czasu beside the gold (505–508 A).

import { encyclopediaArt, goldArt, narratorFace, navArt, resourceArt, timePointsArt } from './art.js';
import { bestiaryReady } from './bestiary.js';
import { activeBuffs, bonusList, fightsLeft } from './bonuses.js';
import { communityNews, communityNewsText } from './chat-news.js';
import { screenPixels } from './crest.js';
import { $, fill, h, icon, say, setTimer } from './dom.js';
import { formatCountdown, formatMinutes, formatNumber, formatShort } from './format.js';
import { SYSTEM_POINTS_ICON } from './icons.js';
import { CULTIVATION_HASH } from './cultivation.js';
// [Autorski Wgląd]
import { insightWaits, insightWords } from './insight-news.js';
// [/Autorski Wgląd]
import { limitedNews, loweredNews } from './limited-goods.js';
import { combatHome, combatModeList, combatModeNews, combatNews } from './combat-modes.js';
import { anyClaimable, showQuests } from './quests.js';
import { SECTION_ICONS, SECTION_NEWS, sectionHash } from './screens/community.js';
// [Bractwa]
import { GROUNDS, WORLD, worldOn } from './screens/brotherhoods.js';
// [/Bractwa]
import { activityFinished, classTag, currentHp, fullBeds, fullStores, giftWaiting, isUnlocked, placesShown, restRate, serverNow, state, timePointsNow, trainedYard, unlockInfo, walletEntries } from './state.js';
// [Chata]
import { houseWaits } from './state.js';
// [/Chata]
import { meter, meterTooLong, toast } from './ui.js';
import { markUiFx, showPurse, slide, swell } from './ui-fx.js';
import { campBelow, shortcutButton, updateShortcut } from './shortcut.js';
import { endedCount } from './work-state.js';
import { faqTile } from './faq.js';
import { desktopLayout } from './layout-mode.js';
import { t } from './i18n.js';

// A profession's work, by the kind of its activity: its screen, its name
// in the top bar and the profession doing it.
const WORK_SCREENS = {
  herbs: { href: '#/profesje/zielarstwo', label: 'ZIELARSTWO', profession: 'herbalism' },
  potions: { href: '#/profesje/alchemia', label: 'ALCHEMIA', profession: 'alchemy' },
  items: { href: '#/profesje/rzemieslnictwo', label: 'RZEMIOSŁO', profession: 'crafting' },
  minerals: { href: '#/profesje/gornictwo', label: 'GÓRNICTWO', profession: 'mining' },
  jewels: { href: '#/profesje/jubilerstwo', label: 'JUBILERSTWO', profession: 'jewelcrafting' },
  fish: { href: '#/profesje/rybolowstwo', label: 'RYBOŁÓWSTWO', profession: 'fishing' },
  crops: { href: '#/profesje/rolnictwo', label: 'ROLNICTWO', profession: 'farming' },
  dishes: { href: '#/profesje/gotowanie', label: 'GOTOWANIE', profession: 'cooking' },
};

const MAIN_TABS = [
  { id: 'postac', label: 'Postać', icon: 'person', href: '#/postac' },
  { id: 'walka', label: 'Walka', icon: 'swords', href: '#/walka' },
  { id: 'profesje', label: 'Profesje', icon: 'leaf', href: '#/profesje', unlock: 'professions' },
  { id: 'osada', label: 'Osada', icon: 'house', href: '#/osada', unlock: 'settlement' },
  { id: 'spolecznosc', label: 'Gracze', icon: 'people', href: '#/spolecznosc', unlock: 'community' },
];
// The Dziennik is at the top of the settings (app.js); the Społeczność took
// its place in the bar. Its tab has the short name in every layout (the author,
// 29.12.2026: „na widoku Podstawowym tez zmien nazwe zakladki Spolecznosci na
// Gracze”), and so has the screen it opens.

// On a computer the camp is a tab of the menu like the others, under Walka
// (508 A; the player: "obóz dodany, w tym górnym HUD, wydaje się być mało
// intuicyjny"); on a phone it stays the tent in the top bar.
const CAMP_TAB = { id: 'oboz', label: 'Obóz', icon: 'tent', href: '#/oboz' };
const DESKTOP_TABS = [...MAIN_TABS.slice(0, 2), CAMP_TAB, ...MAIN_TABS.slice(2)];
// Unless the player has it below („Układ menu” in the Ustawienia, campBelow in shortcut.js; the
// author, 29.12.2026: „Obóz jest na dole na pasku obok Społeczności, której pewnie trzeba będzie
// zmienić nazwę na krótszą”): six tabs, and „Społeczność” had no room in a sixth of a phone, so
// its tab got its short name („Ja myślę, że Gracze będzie okey”).
const SIX_TABS = [...MAIN_TABS.slice(0, -1), CAMP_TAB, MAIN_TABS.at(-1)];

const CHARACTER_TABS = [
  { id: 'back', label: 'Powrót', icon: 'back' },
  { id: 'stats', label: 'Statystyki', icon: 'stats', href: '#/postac/statystyki', unlock: 'stats' },
  { id: 'skills', label: 'Umiejętności', icon: 'skills', href: '#/postac/umiejetnosci', unlock: 'skills' },
  { id: 'evolution', label: 'Ewolucja', icon: 'evolution', href: '#/postac/ewolucja', unlock: 'evolution' },
  { id: 'core', label: 'Rdzeń', icon: 'core', href: '#/postac/rdzen', unlock: 'core', system: true },
];

let topbar = null;

// The tabs' labels and the works' names are written in Polish and shown in
// the page's language (t(), i18n.js).

// The coin and the core of Punkty Systemu in one size, one over the other, so
// the two numbers start in one column (the author: the coin "wielkościowo i
// pozycją zbliżona do Punktów Systemu").
const TOPBAR_ICON = 20;
// The resources' pictures never go under 24 px (art.js), so the Punkty
// Czasu's hourglass beside them has that size too.
const STOCK_ICON = 24;

export function buildTopbar(onSettings) {
  const level = h('span', { class: 'badge badge--system' });
  // The class's name gives way on a narrow phone, its level never does.
  const className = h('span', { class: 'badge-name' });
  const classNumber = h('span', { class: 'badge-number' });
  const classLevel = h('span', { class: 'badge badge--world' }, className, classNumber);
  const gold = h('span', { class: 'gold-value' });
  const points = h('span', { class: 'points-value' });
  // Gold over Punkty Systemu, like the levels on the other side, so the
  // narrator's face fits between them; a tap shows the materials under them.
  const wallet = h('ul', { class: 'wallet-list', id: 'wallet-list', hidden: true });
  // When the next Punkt Czasu comes, under its row, and under it today's
  // points for the time in the game (993 A, mock-up 994).
  const timeNote = h('span', { class: 'wallet-note' });
  const playNote = h('span', { class: 'wallet-note' });
  // The Encyklopedia by the current activity, where the pouch of parts was
  // (the parts have their tab in the backpack); a dot when a chest waits
  // there or in a Bestiariusz.
  const encyclopedia = h('a', { class: 'encyclopedia-button', href: '#/encyklopedia', 'aria-label': t('Encyklopedia') }, encyclopediaArt(28));
  // On a computer the camp's resources and the Punkty Czasu stand beside the
  // gold, always in sight (505 A; the player: "Sporo jest jeszcze miejsca na
  // HUD'zie na PC"); on a phone they wait in the list under it, and
  // styles.css hides them there.
  const stock = [
    ...state.content.resources.map((resource) => ({ id: resource.id, name: resource.name, art: resourceArt(resource.id, STOCK_ICON) })),
    { id: 'time', name: t('Punkty Czasu'), art: timePointsArt(STOCK_ICON) },
  ].map((entry) => {
    const value = h('span', { class: 'gold-stock-value' });
    return { ...entry, value, element: h('span', { class: `gold-stock gold-stock--${entry.id}`, title: entry.name }, entry.art, value) };
  });
  // On a computer nothing opens under them (23.12.2026, the author:
  // „niepotrzebnie klikalne są te rzeczy na komputerowym widoku”): the list
  // would only say again what the bar shows; the whole amounts and the time
  // to the next Punkt Czasu show under the mouse (updateTopbar).
  const goldRow = h('span', { class: 'gold-row', title: t('Złoto') }, goldArt(TOPBAR_ICON), gold);
  const pointsRow = h('span', { class: 'points', title: t('Punkty Systemu') }, icon(SYSTEM_POINTS_ICON, { size: TOPBAR_ICON }), points);
  const goldButton = h(
    'button',
    {
      type: 'button',
      class: 'gold',
      'aria-label': t('Złoto, Punkty Systemu i zasoby'),
      'aria-expanded': 'false',
      'aria-controls': 'wallet-list',
      onClick: () => showWallet(wallet.hidden && !desktopLayout()),
    },
    goldRow,
    pointsRow,
    stock.map((entry) => entry.element),
  );
  // The narrator waits with his quests between the levels and the gold.
  const quests = h(
    'button',
    {
      type: 'button',
      class: 'quest-button',
      'data-guide': 'quests',
      'aria-label': t('Zadania od narratora'),
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      onClick: () => showQuests(),
    },
    narratorFace(),
  );
  // The Sklep Systemu beside him, the System's stall (the author: "jakąś
  // specjalną ikonę"), open since its cosmetics came (screens/shop.js).
  const shop = h('a', { class: 'system-shop', href: '#/sklep', 'aria-label': t('Sklep Systemu') }, icon('shop', { size: 24 }));
  // The camp's golden tent of the tabs (the author, 29.12.2026: „I tę nową ikonkę Obozu daj
  // tam na górę nawet w widoku podstawowym”), in the room its line icon had.
  const campLabel = h('span', { class: 'camp-label' });
  const tent = navArt(CAMP_TAB.id);
  const camp = h('a', { class: 'camp-button', href: '#/oboz', 'aria-label': t('Obóz') }, h('span', { class: 'camp-art' }, tent), campLabel);
  const hp = meter({ label: 'HP', value: 0, max: 0, kind: 'hp' });
  const mana = meter({ label: 'MANA', value: 0, max: 0, kind: 'mana' });
  const xp = meter({ label: t('XP POSTACI'), value: 0, max: 0, kind: 'xp' });
  const classXp = meter({ label: t('XP KLASY'), value: 0, max: 0, kind: 'class-xp' });
  const activityLabel = h('span', { class: 'activity-label' });
  const activityTime = h('span', { class: 'activity-time' });
  const activity = h('a', { class: 'activity', href: '#/walka' }, activityLabel, activityTime);
  // The Awatar Systemu's work beside the character's, in a short strip of
  // its own (1021 B; a player through the author, 16.11.2026: „chodziło też
  // o dodatkowy pasek tak jak jest eksploracja albo profesja gracza tutaj”),
  // while it works or its report waits; a tap leads to its profession.
  const avatarTime = h('span', { class: 'activity-time' });
  const avatarLabel = h('span', { class: 'activity-label', text: t('AWATAR') });
  // With both Awatary at work (1066; 1070.3, the author: „paski mają się
  // rozwijać po kliknięciu przy dwóch Awatarach jak zakładki”) the strip says
  // AWATARY with the time of the one that ends first, and a tap unfolds
  // under the row a tab for each, each leading to its work.
  const avatarDrop = h('div', { class: 'avatar-drop', id: 'avatar-drop', hidden: true });
  const avatarWork = h(
    'a',
    {
      class: 'activity activity--avatar',
      href: '#/profesje',
      hidden: true,
      onClick: (event) => {
        if (avatarWork.dataset.drop !== 'on') return;
        event.preventDefault();
        showAvatarDrop(avatarDrop.hidden);
      },
    },
    avatarLabel,
    avatarTime,
  );
  // The potions for a time drunk from the bag (potions.js): how long the
  // longest of them still works on explorations. A tap unfolds under the
  // row what the bonuses are, as on Postać (the author: „niech po kliknięciu
  // w kafelek bonusów wyświetla się pod spodem co to za bonusy”).
  const speedTime = h('span', { class: 'speed-chip-time' });
  // The fights alone, without the word, beside the Awatar's strip on a
  // phone (1021 B; styles.css, .activity-row--crowded).
  const speedCount = h('span', { class: 'speed-chip-count' });
  const bonusDrop = h('div', { class: 'bonus-drop', id: 'bonus-drop', hidden: true });
  const speed = h(
    'button',
    { type: 'button', class: 'speed-chip', hidden: true, 'aria-expanded': 'false', 'aria-controls': 'bonus-drop', onClick: () => showBonuses(bonusDrop.hidden) },
    icon('flask', { size: 16 }),
    speedTime,
    speedCount,
  );
  const activityRow = h('div', { class: 'activity-row' }, encyclopedia, faqTile(), speed, activity, avatarWork, bonusDrop, avatarDrop);

  // The settings, with a dot for the author when players' bug reports wait.
  // A class of its own, which the narrator points at: the label changes with
  // the bug reports waiting for the author (664).
  const settings = h('button', { type: 'button', class: 'icon-button settings-button', 'aria-label': t('Ustawienia'), onClick: onSettings }, icon('gear'));
  // Beside them the player's own shortcuts, a number with three places of its choice under it
  // (shortcut.js), where the scroll of "Co nowego?" stood until it had its place by the title
  // of the Czat. With the camp below both stand there, 1 and 2, in the tent's place too.
  const shortcut = shortcutButton();
  const secondShortcut = shortcutButton(1);

  markUiFx();
  const element = $('#topbar');
  fill(element,
    h(
      'div',
      { class: 'topbar-row' },
      h('div', { class: 'topbar-badges' }, level, classLevel),
      h('div', { class: 'topbar-middle' }, quests, shop),
      h(
        'div',
        { class: 'topbar-right' },
        goldButton,
        camp,
        shortcut,
        secondShortcut,
        settings,
      ),
    ),
    wallet,
    // Two rows: HP over mana, character XP over class XP.
    h('div', { class: 'meters' }, hp.element, xp.element, mana.element, classXp.element),
    activityRow,
  );
  topbar = {
    settings,
    level,
    classLevel,
    className,
    classNumber,
    quests,
    shop,
    gold,
    points,
    stock,
    goldRow,
    pointsRow,
    goldButton,
    wallet,
    timeNote,
    playNote,
    encyclopedia,
    camp,
    tent,
    campLabel,
    hp,
    mana,
    xp,
    classXp,
    activity,
    activityLabel,
    activityTime,
    activityRow,
    avatarWork,
    avatarTime,
    avatarLabel,
    avatarDrop,
    speed,
    speedTime,
    speedCount,
    bonusDrop,
  };
  updateTopbar();
  rowInSight($('.topbar-row', element));
}

// Of the row's three parts none gives way: on a 360 px phone a long countdown
// by the tent takes a few pixels of the bar's margin. Letters larger than their
// size says (an app's own browser on a phone with its letters set large) would
// take the row past the screen's edge, and the whole page would slide sideways
// after it: there the last part goes to a line of its own (styles.css,
// .topbar-row--two).
let rowWatch = null;
function rowInSight(row) {
  rowWatch?.disconnect();
  if (!row || typeof ResizeObserver !== 'function') return;
  rowWatch = new ResizeObserver(() => {
    const gaps = (parseFloat(getComputedStyle(row).columnGap) || 0) * (row.children.length - 1);
    const end = [...row.children].reduce((sum, part) => sum + part.offsetWidth, row.getBoundingClientRect().left + gaps);
    row.classList.toggle('topbar-row--two', end > document.documentElement.clientWidth);
  });
  for (const part of [row, ...row.children]) rowWatch.observe(part);
}

// Each pixel of the golden tent takes as many whole pixels of the screen as are nearest to one
// of the page's, as a crest's do (crest.js), but no more than keep the tent, 24 of the
// picture's 32 pixels wide, off the word under it, and on the narrowest phones in its button.
function sizeTent() {
  const ratio = screenPixels();
  const room = (window.innerWidth || 375) > 340 ? 30 : 26;
  const whole = Math.max(1, Math.min(Math.round(ratio), Math.floor((ratio * room) / 24)));
  const width = `${(((32 * whole) / ratio) * 1.00001).toFixed(4)}px`;
  if (topbar.tent.style.width !== width) topbar.tent.style.width = width;
}

// Gold, Punkty Systemu and Punkty Czasu first, then the materials, all in
// one size, so the names stand in one column.
const WALLET_ICON = 24;
function walletRows(timePoints) {
  const [gold, ...materials] = walletEntries();
  const row = (art, name, amount, kind, note) =>
    h(
      'li',
      { class: `wallet-item${kind ? ` wallet-item--${kind}` : ''}` },
      art,
      h('span', { class: 'wallet-name' }, name, note),
      h('span', { class: 'wallet-amount', text: formatNumber(amount) }),
    );
  return [
    row(goldArt(WALLET_ICON), gold.name, gold.amount, 'gold'),
    row(icon(SYSTEM_POINTS_ICON, { size: WALLET_ICON }), t('Punkty Systemu'), state.character.systemPoints, 'system'),
    row(timePointsArt(WALLET_ICON), t('Punkty Czasu'), timePoints, 'time', [topbar.timeNote, topbar.playNote]),
    ...materials.map((entry, index) => row(resourceArt(entry.id, WALLET_ICON), entry.name, entry.amount, index === 0 && 'materials')),
  ];
}

// Today's Punkty Czasu for the time in the game, of the day's limit (993 A),
// or nothing before the server tells it.
const playLine = (character) => (character?.play ? t('Za czas w grze: {points} z {daily} dziś', { points: formatNumber(character.play.points), daily: formatNumber(character.play.daily) }) : '');

// Opens or closes the list of resources under the gold.
export function showWallet(open) {
  if (!topbar) return;
  topbar.wallet.hidden = !open;
  // On a computer it is no button to a reader of the screen either.
  const still = desktopLayout();
  topbar.goldButton.tabIndex = still ? -1 : 0;
  for (const [name, value] of Object.entries({ role: still ? 'group' : null, 'aria-expanded': still ? null : String(open), 'aria-controls': still ? null : 'wallet-list' })) {
    if (value === null) topbar.goldButton.removeAttribute(name);
    else topbar.goldButton.setAttribute(name, value);
  }
  topbar.walletKey = null;
  if (open) refreshWallet();
}

// Redrawn only when an amount changes, not on every tick; the time to the
// next Punkt Czasu counts down on its own.
function refreshWallet(now = serverNow()) {
  const { points, nextAt } = timePointsNow(state.character, now);
  topbar.timeNote.textContent = t('+1 za {time}', { time: formatCountdown(nextAt - now) });
  topbar.playNote.textContent = playLine(state.character);
  topbar.playNote.hidden = !state.character.play;
  const key = JSON.stringify([state.character.systemPoints, points, ...walletEntries().map((entry) => entry.amount)]);
  if (key === topbar.walletKey) return;
  topbar.walletKey = key;
  fill(topbar.wallet, ...walletRows(points));
}

// Opens or closes the bonuses at work under the bonus tile.
function showBonuses(open) {
  if (!topbar) return;
  const list = open ? bonusList(state.character) : null;
  topbar.bonusDrop.hidden = !list;
  topbar.speed.setAttribute('aria-expanded', String(Boolean(list)));
  topbar.bonusKey = list ? JSON.stringify(activeBuffs(state.character)) : null;
  fill(topbar.bonusDrop, list);
}

// Opens or closes the tabs of both Awatary at work under AWATARY (1070.3).
function showAvatarDrop(open) {
  if (!topbar || topbar.avatarDrop.hidden === !open) return;
  topbar.avatarDrop.hidden = !open;
  if (topbar.avatarWork.dataset.drop === 'on') {
    topbar.avatarLabel.textContent = `${t('AWATARY')} ${open ? '▴' : '▾'}`;
    topbar.avatarWork.setAttribute('aria-expanded', String(open));
  }
  if (open) updateTopbar();
}

// What an Awatar does, in its tab under AWATARY: a work, or a Kultywacja in
// the same slot (cultivation.js, 26.11.2026).
const AVATAR_DOING = {
  herbs: 'Zbiera zioła w Zagajniku',
  potions: 'Warzy mikstury',
  items: 'Wykonuje przedmioty w Warsztacie',
  minerals: 'Kopie w Kopalni',
  jewels: 'Pracuje w Szlifierni',
  fish: 'Łowi ryby',
  crops: 'Uprawia pole',
  dishes: 'Gotuje potrawy',
  cultivation: 'Medytuje w Kultywacji',
};

// Where an Awatar's strip or tab leads: its work's screen, or the
// Kultywacja's while it meditates.
const avatarHref = (work) => (work.kind === 'cultivation' ? CULTIVATION_HASH : (WORK_SCREENS[work.kind]?.href ?? '#/profesje'));

// The tabs of both Awatary (`works`: [work, label], the first's first), each
// with what it does and its time, or that its report waits; a tap on one
// leads to its work. Built once per work, the times updated after.
function avatarTabs(works, now) {
  const key = JSON.stringify(works.map(([work]) => [work.kind, work.startedAt]));
  if (key !== topbar.avatarTabsKey) {
    topbar.avatarTabsKey = key;
    topbar.avatarTabTimes = [];
    fill(
      topbar.avatarDrop,
      works.map(([work, label]) => {
        const time = h('span', { class: 'activity-time' });
        topbar.avatarTabTimes.push([work, time]);
        return h(
          'a',
          { class: 'activity activity--avatar avatar-tab', href: avatarHref(work), onClick: () => showAvatarDrop(false) },
          h('span', { class: 'avatar-tab-head' }, h('span', { class: 'activity-label', text: label }), h('span', { class: 'avatar-tab-what', text: t(AVATAR_DOING[work.kind] ?? 'Pracuje') })),
          time,
        );
      }),
    );
  }
  for (const [work, time] of topbar.avatarTabTimes) {
    const finished = activityFinished(work, now);
    time.parentElement.classList.toggle('activity--done', finished);
    if (finished) time.textContent = t('RAPORT');
    else setTimer(time, formatCountdown(work.endsAt - now));
  }
}

// A tap anywhere else, or Escape, closes the lists.
document.addEventListener('click', (event) => {
  if (topbar && !topbar.wallet.hidden && !topbar.wallet.contains(event.target) && !topbar.goldButton.contains(event.target)) {
    showWallet(false);
  }
  if (topbar && !topbar.bonusDrop.hidden && !topbar.bonusDrop.contains(event.target) && !topbar.speed.contains(event.target)) {
    showBonuses(false);
  }
  if (topbar && !topbar.avatarDrop.hidden && !topbar.avatarDrop.contains(event.target) && !topbar.avatarWork.contains(event.target)) {
    showAvatarDrop(false);
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !topbar) return;
  if (!topbar.wallet.hidden) showWallet(false);
  if (!topbar.bonusDrop.hidden) showBonuses(false);
  if (!topbar.avatarDrop.hidden) showAvatarDrop(false);
});

// The words under the mouse, not changed while it is over them: changed every
// second, they went out and came back each time (a player, 16.11.2026: „co
// sekundę znika stara wartość i się nowa pojawia”); they show the moment the
// mouse came, and count on once it leaves.
function tip(element, words) {
  if (element.title !== words && !element.matches(':hover')) element.title = words;
}

export function updateTopbar(now = serverNow()) {
  const character = state.character;
  if (!topbar || !character) return;
  say(topbar.level, t('POZ. {level}', { level: character.level }));
  slide('level', character.level, () => swell(topbar.level));
  // The class by its short name, so the bar fits a phone (classTag).
  say(topbar.className, classTag(character));
  say(topbar.classNumber, String(character.classLevel));
  topbar.classLevel.setAttribute('aria-label', `${character.className} ${character.classLevel}`);
  showPurse('gold', { element: topbar.gold, row: topbar.goldRow, picture: () => goldArt(TOPBAR_ICON), value: character.gold, format: formatShort });
  showPurse('points', { element: topbar.points, row: topbar.pointsRow, picture: () => icon(SYSTEM_POINTS_ICON, { size: TOPBAR_ICON }), value: character.systemPoints, format: formatShort });
  // The resources and the Punkty Czasu beside the gold on a computer, the
  // hourglass saying under the mouse when the next point comes.
  const time = timePointsNow(character, now);
  tip(topbar.goldRow, `${t('Złoto')}: ${formatNumber(character.gold)}`);
  tip(topbar.pointsRow, `${t('Punkty Systemu')}: ${formatNumber(character.systemPoints)}`);
  const stocked = topbar.stock.map((entry) => {
    const amount = entry.id === 'time' ? time.points : (character.resources[entry.id] ?? 0);
    say(entry.value, formatShort(amount));
    const play = entry.id === 'time' ? playLine(character) : '';
    tip(entry.element, entry.id === 'time' ? t('{name}: +1 za {time}', { name: entry.name, time: formatCountdown(time.nextAt - now) }) + (play ? `\n${play}` : '') : `${entry.name}: ${formatNumber(amount)}`);
    return `, ${entry.name}: ${formatNumber(amount)}`;
  });
  topbar.goldButton.setAttribute(
    'aria-label',
    t('Złoto: {gold}, Punkty Systemu: {points}{stock}. Zasoby', { gold: formatNumber(character.gold), points: formatNumber(character.systemPoints), stock: desktopLayout() ? stocked.join('') : '' }),
  );
  // With the Zbieracz Systemu the camp's resources pulse with the System's
  // blue, as over the camp's board on a phone (753 A; styles.css).
  topbar.goldButton.classList.toggle('gold--collector', Boolean(character.camp?.collector?.owned));
  if (!topbar.wallet.hidden) refreshWallet(now);
  // A dot on the settings when players' bug reports wait for the author.
  const reports = state.user?.bugReports ?? 0;
  topbar.settings.classList.toggle('settings-button--ready', reports > 0);
  topbar.settings.setAttribute('aria-label', reports > 0 ? t('Ustawienia, nowe zgłoszenia błędów: {count}', { count: reports }) : t('Ustawienia'));
  // The player's shortcuts: closed or open now, and with something waiting there.
  updateShortcut();
  // A dot on the Sklep Systemu while something it sells only until some day
  // is new to the player, or a Friday's discount (limited-goods.js).
  const limited = limitedNews();
  const lowered = loweredNews();
  topbar.shop.classList.toggle('system-shop--ready', limited || lowered);
  topbar.shop.setAttribute('aria-label', limited ? t('Sklep Systemu, nowe przedmioty w Limitowanych') : lowered ? t('Sklep Systemu, nowe obniżki') : t('Sklep Systemu'));
  // [Autorski Wgląd]
  // And while something waits in „Autorski Wgląd” (insight-news.js).
  if (insightWaits() !== null) {
    topbar.shop.classList.add('system-shop--ready');
    topbar.shop.setAttribute('aria-label', insightWords());
  }
  // [/Autorski Wgląd]
  // A dot when a chest of the Encyklopedia or a Bestiariusz waits.
  const chests = (character.encyclopedia?.ready ?? 0) + bestiaryReady(character, state.content);
  topbar.encyclopedia.classList.toggle('encyclopedia-button--ready', chests > 0);
  topbar.encyclopedia.setAttribute('aria-label', chests > 0 ? t('Encyklopedia, skrzynie do otwarcia') : t('Encyklopedia'));
  // A dot when a quest's reward or a chest waits.
  const waiting = anyClaimable(character);
  topbar.quests.classList.toggle('quest-button--ready', waiting);
  topbar.quests.setAttribute('aria-label', waiting ? t('Zadania od narratora, nagrody do odebrania') : t('Zadania od narratora'));
  // The camp shows the time left of the building being upgraded, and a dot
  // when a production building's store is full or a training has ended, and
  // waits.
  const camp = campNow(now);
  topbar.camp.hidden = campBelow();
  sizeTent();
  topbar.camp.classList.toggle('camp-button--busy', camp.busy);
  topbar.camp.classList.toggle('camp-button--ready', camp.ready);
  if (camp.busy) setTimer(topbar.campLabel, formatCountdown(camp.building.endsAt - now));
  else say(topbar.campLabel, t(CAMP_TAB.label));
  topbar.camp.setAttribute('aria-label', camp.said);
  updateNavTimers(now);
  topbar.hp.set(currentHp(character, now), character.maxHp);
  topbar.mana.set(character.mana, character.maxMana);
  // The two XP bars in one form (the author, 16.12.2026: „jeśli jedno xp
  // pokazuje sie w procentach to czemu drugie w liczbach”): both as a
  // percentage once either's numbers are too long to show whole.
  // On a phone under 375 px fewer characters fit beside „XP POSTACI”: ten on
  // one of 320 px.
  const room = Math.min(15, Math.floor(((window.innerWidth || 375) - 178) / 13));
  const percent = meterTooLong(character.xp, character.xpToNext, room) || meterTooLong(character.classXp, character.classXpToNext, room);
  topbar.xp.set(character.xp, character.xpToNext, { percent });
  topbar.classXp.set(character.classXp, character.classXpToNext, { percent });

  // The strengthening potions at work: the most fights one has left (they
  // go when a report is claimed).
  const buffs = activeBuffs(character);
  const left = Math.max(0, ...buffs.map((buff) => buff.fights));
  topbar.speed.hidden = !(left > 0);
  if (left > 0) {
    say(topbar.speedTime, fightsLeft(left));
    say(topbar.speedCount, String(left));
    topbar.speed.setAttribute('aria-label', buffs.map((buff) => t('{name}, jeszcze {fights}', { name: buff.label, fights: fightsLeft(buff.fights) })).join('; '));
  }
  // The open list follows the bonuses: redrawn when one changes, closed
  // when none is left.
  if (!topbar.bonusDrop.hidden && JSON.stringify(buffs) !== topbar.bonusKey) showBonuses(left > 0);

  const activity = character.activity;
  const { activityLabel, activityTime } = topbar;
  topbar.activity.classList.toggle('activity--done', activityFinished(activity, now));
  // A profession's work leads to its screen, a Kultywacja to its screen
  // (cultivation.js), the rest to Walka.
  const work = WORK_SCREENS[activity?.kind];
  const meditating = activity?.kind === 'cultivation';
  topbar.activity.setAttribute('href', work ? work.href : meditating ? CULTIVATION_HASH : '#/walka');
  const professions = character.professions;
  const works = [
    [professions?.avatar?.activity, t('AWATAR')],
    [professions?.avatar?.second?.activity, t('AWATAR II')],
  ].filter(([work]) => work);
  if (activity) {
    say(
      activityLabel,
      work
        ? t('{work} · {place}', { work: t(work.label), place: activity.placeName })
        : meditating
          ? t('KULTYWACJA')
          : t('EKSPLORACJA · {area}', { area: activity.areaName }),
    );
    if (!activityFinished(activity, now)) setTimer(activityTime, formatCountdown(activity.endsAt - now));
    // Beside the Awatar's strip the shorter word, as that one says it: there is
    // no room for both „KULTYWACJA” and the longer one on a phone.
    else say(activityTime, works.length > 0 ? t('RAPORT') : t('RAPORT GOTOWY'));
  } else {
    const hpNow = currentHp(character, now);
    say(activityLabel, t('ODPOCZYNEK'));
    say(
      activityTime,
      hpNow >= character.maxHp
        ? t('PEŁNE HP')
        : t('PEŁNE HP ZA {time}', { time: formatMinutes(Math.ceil((character.maxHp - hpNow) / restRate(character))) }).toUpperCase(),
    );
  }

  // The Awatar's work (1021 B): how long it still works, or that its report
  // waits, as the character's strip says it. With the second Awatar (1066)
  // the one at work alone has the strip as the first one has it ("AWATAR
  // II"), and both together share it as AWATARY (1070.3, above).
  topbar.avatarWork.hidden = works.length === 0;
  const both = works.length === 2;
  topbar.avatarWork.dataset.drop = both ? 'on' : 'off';
  if (!both) showAvatarDrop(false);
  if (works.length > 0) {
    // The one that ends first (a report waiting first of all).
    const [shown, label] = works.length === 1 ? works[0] : [...works].sort(([a], [b]) => a.endsAt - b.endsAt)[0];
    const screen = WORK_SCREENS[shown.kind];
    const finished = activityFinished(shown, now);
    topbar.avatarWork.classList.toggle('activity--done', finished);
    // One Awatar meditating (cultivation.js) leads to the Kultywacja.
    topbar.avatarWork.setAttribute('href', both ? '#/profesje' : avatarHref(shown));
    say(topbar.avatarLabel, both ? `${t('AWATARY')} ${topbar.avatarDrop.hidden ? '▾' : '▴'}` : label);
    if (finished) say(topbar.avatarTime, t('RAPORT'));
    else setTimer(topbar.avatarTime, formatCountdown(shown.endsAt - now));
    const left = finished ? t('raport czeka') : topbar.avatarTime.textContent;
    const what = [screen && t(screen.label), shown.placeName].filter(Boolean).join(' · ');
    topbar.avatarWork.setAttribute('aria-label', shown.kind === 'cultivation' ? `${t('Awatar medytuje w Kultywacji')}, ${left}` : `${t('praca Awatara')}: ${what}, ${left}`);
    if (both) {
      topbar.avatarWork.setAttribute('aria-expanded', String(!topbar.avatarDrop.hidden));
      topbar.avatarWork.setAttribute('aria-controls', 'avatar-drop');
      avatarTabs(works, now);
    } else {
      topbar.avatarWork.removeAttribute('aria-expanded');
      topbar.avatarWork.removeAttribute('aria-controls');
    }
  }
  // A potion's tile and the Awatar's strip both in the row: on a phone the
  // tile grows shorter (styles.css).
  topbar.activityRow.classList.toggle('activity-row--crowded', !topbar.speed.hidden && !topbar.avatarWork.hidden);
}

// Builds a bottom bar; `active` is the id of the highlighted tab.
// Free stat points light Postać and Statystyki with a gold dot, a skill to
// choose or a Skill Point to spend lights Postać and Umiejętności, an
// evolution to choose lights Postać and Ewolucja, an achievement's reward to
// claim lights Postać (and its "Osiągnięcia", achievements.js), an
// invitation, an Upominek or a Wymiana lights Społeczność (chat-news.js; a
// message in the chat lights the round chat button instead,
// chat-bubble.js), an order of the Osada that can be delivered lights Osada,
// as a quest's reward lights the narrator's face in the top bar.
const pointsWaiting = () => (state.character?.freePoints ?? 0) > 0 && isUnlocked('stats');
const skillsWaiting = () => Boolean(state.character?.skills?.ready) && isUnlocked('skills');
// The evolutions to choose from, or the form the evolution grows into.
const evolutionWaiting = () => ((state.character?.evolution?.choices?.length ?? 0) > 0 || Boolean(state.character?.evolution?.next)) && isUnlocked('evolution');
const settlementWaiting = () => Boolean(state.character?.settlementWaiting) && isUnlocked('settlement');
// How many achievements wait to be claimed, as the server last told it
// (state.js, achievements.js).
const achievementsWaiting = () => Boolean(state.character) && (state.achievementsWaiting ?? 0) > 0;
// While the character explores or works in a profession, the tab of that
// activity counts its time down in the System's light, as the camp counts a
// build; then a dot says the report waits (updateNavTimers, every second).
// The Awatar Systemu's work, once done, lights the Profesje tab too. The
// Walka tab lights while any square of its board does (combatNews: an
// exploration's or a Kultywacja's report, the Awatar's too, or a Skrzynia
// Bossa; #423). A Kultywacja's report lights both since 29.12.2026: it waits in
// the Walka and, as an order of the queues, under „Kto pracuje” too.
const TIMED = {
  walka: { label: 'Walka', kinds: ['hunt', 'cultivation'], doing: 'eksploracja' },
  profesje: { label: 'Profesje', kinds: Object.keys(WORK_SCREENS), doing: 'praca' },
};
// Profesje counts down the Awatar's work too while the character's own is
// not under way (a player, 16.11.2026: „żeby jak np. awatar systemu nam
// łowi czy tam cokolwiek robi w profesjach to żeby też było widać ten czas
// na pasku po lewej”, „tak jak wtedy gdy nasza postać to robi”); `byAvatar`
// says it is the Awatar's. With two Awatary (1066) the one that ends first.
// An Awatar's Kultywacja counts here too, as it takes the Awatar's slot of
// the Profesje (cultivation.js, 26.11.2026).
function tabTime(id, now = serverNow()) {
  const activity = state.character?.activity;
  const own = activity && TIMED[id].kinds.includes(activity.kind) ? activity : null;
  const ownRunning = Boolean(own) && !activityFinished(own, now);
  const avatars = id === 'profesje' ? [state.character?.professions?.avatar?.activity, state.character?.professions?.avatar?.second?.activity].filter(Boolean) : [];
  const running = avatars.filter((work) => !activityFinished(work, now)).sort((a, b) => a.endsAt - b.endsAt);
  const avatar = running[0] ?? null;
  const avatarRunning = Boolean(avatar);
  const byAvatar = !ownRunning && avatarRunning;
  const work = byAvatar ? avatar : own;
  const ready = id === 'walka' ? Boolean(combatNews()) : Boolean(state.character?.professions) && endedCount(state.character, now) > 0;
  return { work, running: ownRunning || avatarRunning, ready, byAvatar };
}
// The build under way in the camp and whether a production building's
// store is full and waits: the tent in the top bar shows both on a phone,
// the camp's tab in the menu on a computer.
function campNow(now = serverNow()) {
  const building = state.character.camp.construction;
  const busy = Boolean(building) && now < building.endsAt;
  const waits = [
    fullStores(state.character, now).length > 0 && t('pełny magazyn'),
    trainedYard(state.character, now) && t('trening do odebrania'),
    fullBeds(state.character, now).length > 0 && t('zioła do zebrania'),
    giftWaiting() && t('prezent w Kwaterach'),
    // [Chata]
    houseWaits(now) && t('coś czeka w Chacie'),
    // [/Chata]
  ].filter(Boolean);
  return { building, busy, ready: waits.length > 0, waits, said: [t(CAMP_TAB.label), busy && t('budowa: {name}', { name: building.name }), ...waits].filter(Boolean).join(', ') };
}
const WAITING = {
  postac: () => pointsWaiting() || skillsWaiting() || evolutionWaiting() || achievementsWaiting(),
  stats: pointsWaiting,
  skills: skillsWaiting,
  evolution: evolutionWaiting,
  spolecznosc: communityNews,
  osada: settlementWaiting,
  walka: () => tabTime('walka').ready,
  profesje: () => tabTime('profesje').ready,
  oboz: () => Boolean(state.character) && campNow().ready,
};
const WAITING_TEXTS = { profesje: 'raport czeka', evolution: 'ewolucja czeka', osada: 'zlecenie czeka' };
function waitingText(id) {
  if (id === 'spolecznosc') return communityNewsText();
  if (id === 'oboz') return campNow().waits.join(', ');
  if (id === 'walka') return combatNews() ?? t('raport czeka');
  if (WAITING_TEXTS[id]) return t(WAITING_TEXTS[id]);
  if (id === 'postac' && !pointsWaiting() && !skillsWaiting()) return evolutionWaiting() ? t(WAITING_TEXTS.evolution) : t('czeka do odebrania');
  return id === 'skills' || (id === 'postac' && !pointsWaiting()) ? t('umiejętność czeka') : t('wolne punkty do rozdania');
}

// When a closed part opens, in as few words as a tab has room for.
const lockWords = ({ level, classLevel }) => (level ? t('poz. {level}', { level }) : classLevel ? t('poz. kl. {level}', { level: classLevel }) : t('zablokowane'));

function navButton(tab, active, onBack) {
  const unlocked = !tab.unlock || isUnlocked(tab.unlock);
  const lockText = unlocked ? null : lockWords(unlockInfo(tab.unlock));
  const ready = WAITING[tab.id]?.() ?? false;
  // [Bractwa]
  // With the Bractwa module the Osada's tab is the Świat (#366, 1797).
  const world = tab.id === 'osada' && worldOn();
  const label = t(world ? 'Świat' : tab.label);
  // [Bractwa: else]
  // const label = t(tab.label);
  // [/Bractwa]
  const children = [
    h('span', { class: 'nav-icon' }, navArt(tab.id) ?? icon(tab.icon), !unlocked && icon('lock', { size: 12, className: 'nav-lock' })),
    h('span', { class: 'nav-label', text: label }),
    lockText && h('span', { class: 'nav-hint', text: lockText }),
  ];
  const props = {
    class: ['nav-item', tab.system && 'nav-item--system', !unlocked && 'nav-item--locked', ready && 'nav-item--ready'].filter(Boolean).join(' '),
    'data-tab': tab.id,
    'aria-current': tab.id === active ? 'page' : undefined,
    'aria-label': lockText ? t('{label}, zablokowane ({lock})', { label, lock: lockText }) : ready ? t('{label}, {waiting}', { label, waiting: waitingText(tab.id) }) : label,
  };
  if (tab.id === 'back') return h('button', { ...props, type: 'button', onClick: onBack }, children);
  // The Walka tab opens its board of squares once it has one (1778 A).
  // [Bractwa]
  return h('a', { ...props, href: tab.id === 'walka' ? combatHome() : world ? WORLD : tab.href }, children);
  // [Bractwa: else]
  // return h('a', { ...props, href: tab.id === 'walka' ? combatHome() : tab.href }, children);
  // [/Bractwa]
}

// The shortcuts under a tab of the computer's menu while its part of the
// game is open, as the character's tabs stand under Postać (507 A; the
// player: "fajnie jakby w HUD na PC po lewej stronie walka, profesje,
// osada itp były rozwijane tak jak postać z dodatkowymi skrótami"): the
// screen's own tabs or places, in their order. Each is { id, label, icon,
// href, lock, ready }: `lock` names, in a few words, what one the game does
// not open yet waits for; it is no link then, as its tab on the screen
// cannot be pressed either. `ready` lights it with the gold dot its main
// tab has for it (a report, news), as Statystyki under Postać.
const PROFESSION_ICONS = { herbalism: 'leaf', alchemy: 'flask', crafting: 'hammer', mining: 'ore', jewelcrafting: 'ring', fishing: 'fish', farming: 'sprout', cooking: 'pot' };
const PLACE_ICONS = { board: 'check', oak: 'tree', enchanter: 'skills', hermitage: 'hood', stable: 'beast', tavern: 'chat', market: 'coin', tannery: 'pouch', herbalist: 'leaf', forge: 'hammer', casino: 'dice', arena: 'swords' };
const PARTS = {
  // Eksploracja, Portale, Wieże, Postrach Krainy and Kultywacja, as on the
  // Walka's board (combat-modes.js), with the dots of its squares.
  walka: () =>
    combatModeList().map((mode) => {
      const news = combatModeNews(mode.id);
      return { id: mode.id, label: t(mode.label), icon: mode.icon, href: mode.hash, lock: mode.lock, ready: Boolean(news), readyText: news };
    }),
  // The professions as their squares on the tab (screens/professions.js),
  // a work's report lighting its own.
  profesje: () => {
    const professions = state.character.professions;
    if (!professions) return [];
    const now = serverNow();
    const done = [state.character.activity, professions.avatar?.activity, professions.avatar?.second?.activity].filter((work) => WORK_SCREENS[work?.kind] && activityFinished(work, now));
    return professions.list.map((profession) => {
      const screen = Object.values(WORK_SCREENS).find((one) => one.profession === profession.id);
      return (
        screen && {
          id: screen.href.split('/').pop(),
          label: profession.name,
          icon: PROFESSION_ICONS[profession.id] ?? 'leaf',
          href: screen.href,
          lock: profession.soon ? t('wkrótce') : profession.locked && t('poz. {level}', { level: profession.unlockLevel }),
          ready: done.some((work) => WORK_SCREENS[work.kind] === screen),
          readyText: t('raport czeka'),
        }
      );
    });
  },
  // [Bractwa]
  // The places of the Osada's board (placesShown); with the Bractwa
  // module the Świat's two squares, the Osada and the Teren Bractw (#366,
  // 1797: „Na komputerze menu po lewej dostaje te same dwa skróty”).
  // [Bractwa: else]
  // // The places of the Osada's board (placesShown).
  // [/Bractwa]
  osada: () => {
    if (!state.character.settlementOpen) return [];
    // [Bractwa]
    if (worldOn()) {
      const grounds = Boolean(state.character.brotherhoodsWaiting);
      return [
        { id: 'osada', label: t('Osada'), icon: 'house', href: '#/osada', ready: Boolean(state.character.osadaWaiting), readyText: t('coś czeka') },
        { id: 'bractwa', label: state.content.brotherhoodsGlade.name, icon: 'banner', href: GROUNDS, ready: grounds, readyText: t('coś czeka') },
      ];
    }
    // [/Bractwa]
    return placesShown().map((place) => ({ id: place.id, label: place.name, icon: PLACE_ICONS[place.id] ?? 'house', href: `#/osada/${place.id}`, lock: place.soon ? t('wkrótce') : place.lock && lockWords(place.lock) }));
  },
  // The parts of the Społeczność, as the squares of its board
  // (screens/community.js), each with the light of its news.
  spolecznosc: () =>
    isUnlocked('community')
      ? state.content.community.sections.map((section) => ({
          id: section.id,
          label: section.name,
          icon: SECTION_ICONS[section.id] ?? 'unknown',
          href: sectionHash(section.id),
          lock: section.soon && t('wkrótce'),
          ready: Boolean(SECTION_NEWS[section.id]?.()),
          readyText: t('nowe'),
        }))
      : [],
};

function partItem(part, current) {
  const children = [
    h('span', { class: 'nav-icon' }, icon(part.icon), part.lock && icon('lock', { size: 12, className: 'nav-lock' })),
    h('span', { class: 'nav-label', text: part.label }),
    part.lock && h('span', { class: 'nav-hint', text: part.lock }),
  ];
  const props = {
    class: ['nav-item', part.lock && 'nav-item--locked', part.ready && 'nav-item--ready'].filter(Boolean).join(' '),
    'aria-label': part.lock ? t('{label}, zablokowane ({lock})', { label: part.label, lock: part.lock }) : part.ready ? t('{label}, {waiting}', { label: part.label, waiting: part.readyText }) : part.label,
  };
  if (part.lock) return h('span', { ...props, 'aria-disabled': 'true' }, children);
  return h('a', { ...props, href: part.href, 'aria-current': part.id === current ? 'page' : undefined }, children);
}

// The shortcuts under the tab lit, or nothing while its part is closed.
function partsList(tab, current) {
  const parts = (PARTS[tab.id]?.() ?? []).filter(Boolean);
  if (parts.length === 0) return null;
  return h('div', { class: 'nav-parts', role: 'group', 'aria-label': t(tab.label) }, parts.map((part) => partItem(part, current)));
}

// `part` is the part of the game shown on the screen (app.js): the
// shortcut lit under its tab on a computer.
export function updateNav({ kind, active, part = null, onBack }) {
  // The camp's tab is the tent in the top bar, on a computer its tab in the
  // menu, as it is on a phone whose player has it below.
  const camp = $('.camp-button');
  if (active === 'oboz') camp?.setAttribute('aria-current', 'page');
  else camp?.removeAttribute('aria-current');
  const encyclopedia = $('.encyclopedia-button');
  const faq = topbar?.activityRow.querySelector('.faq-button');
  if (active === 'faq') faq?.setAttribute('aria-current', 'page');
  else faq?.removeAttribute('aria-current');
  updateShortcut();
  if (active === 'encyklopedia') encyclopedia?.setAttribute('aria-current', 'page');
  else encyclopedia?.removeAttribute('aria-current');
  const shop = $('.system-shop');
  if (active === 'sklep') shop?.setAttribute('aria-current', 'page');
  else shop?.removeAttribute('aria-current');
  const main = $('#nav-main');
  const character = $('#nav-character');
  // On a computer the main menu stays down the left, with the character's
  // own tabs under its Postać while they are open (474 A), and the
  // shortcuts of another part of the game under its tab (507 A).
  const desktop = desktopLayout();
  main.hidden = kind !== 'main' && !desktop;
  character.hidden = kind !== 'character';
  // A tab whose part the deployment has off (no unlock in the content, as
  // the Ewolucja in the live game) is not there.
  const characterTabs = CHARACTER_TABS.filter((tab) => !tab.unlock || unlockInfo(tab.unlock));
  if (desktop) {
    const lit = kind === 'main' ? active : 'postac';
    fill(main, ...DESKTOP_TABS.map((tab) => [navButton(tab, lit), tab.id === lit && partsList(tab, part)]));
  } else if (kind === 'main') fill(main, ...(campBelow() ? SIX_TABS : MAIN_TABS).map((tab) => navButton(tab, active)));
  main.classList.toggle('nav--six', campBelow());
  if (kind === 'character') fill(character, ...characterTabs.map((tab) => navButton(tab, active, onBack)));
  updateNavTimers();
  for (const bar of [main, character]) bar.classList.remove('nav--tight', 'nav--tighter');
  if (!desktop) requestAnimationFrame(() => fitBars([main, character]));
}
// The browser inside another app enlarges only the letters, not the page, and
// the longest names ("Professions", "Settlement") then push the last tab past
// the edge: a bar wider than the screen has smaller words, and the English ones on
// a small phone smaller still (styles.css).
function fitBars(bars) {
  for (const bar of bars) {
    bar.classList.remove('nav--tight', 'nav--tighter');
    if (bar.hidden) continue;
    for (const step of ['nav--tight', 'nav--tighter']) if (bar.scrollWidth > bar.clientWidth) bar.classList.add(step);
  }
}
// Measured anew for another width, as when a phone is turned on its side, with the
// camp's tab as it is there.
globalThis.window?.addEventListener?.('resize', () =>
  requestAnimationFrame(() => {
    if (desktopLayout()) return;
    updateNavTimers();
    fitBars([$('#nav-main'), $('#nav-character')]);
  }),
);

// The narrowest phones have no room for a third time on their six tabs: there the
// camp's one is only lit while it builds, as the tent in the top bar (styles.css).
const campTimed = () => desktopLayout() || (window.innerWidth || 375) > 340;

// The time left of the exploration on the Walka tab and of the work in a
// profession on the Profesje tab, and their dots once a report waits. A tab
// still locked keeps its level. The camp's tab, on a computer or below on a phone,
// counts a build down too, and has its dot while a store is full.
export function updateNavTimers(now = serverNow()) {
  for (const [id, tab] of Object.entries(TIMED)) {
    const item = $(`#nav-main > .nav-item[data-tab="${id}"]`);
    const label = item && $('.nav-label', item);
    if (!label || item.classList.contains('nav-item--locked')) continue;
    const { work, running, ready, byAvatar } = tabTime(id, now);
    item.classList.toggle('nav-item--busy', running);
    item.classList.toggle('nav-item--ready', ready);
    if (running) setTimer(label, formatCountdown(work.endsAt - now));
    else say(label, t(tab.label));
    // An Awatar meditating counts down on Profesje too, as its slot's.
    const whose = byAvatar ? (work.kind === 'cultivation' ? t('Kultywacja Awatara') : t('praca Awatara')) : t(tab.doing);
    item.setAttribute('aria-label', [t(tab.label), running && `${whose}: ${label.textContent}`, ready && waitingText(id)].filter(Boolean).join(', '));
  }
  const camp = $(`#nav-main > .nav-item[href="${CAMP_TAB.href}"]`);
  const label = camp && $('.nav-label', camp);
  if (!label || !state.character) return;
  const { building, busy, ready, said } = campNow(now);
  camp.classList.toggle('nav-item--busy', busy);
  camp.classList.toggle('nav-item--ready', ready);
  if (busy && campTimed()) setTimer(label, formatCountdown(building.endsAt - now));
  else say(label, t(CAMP_TAB.label));
  camp.setAttribute('aria-label', said);
}

