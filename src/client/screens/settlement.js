// The Osada, part I (src/server/settlement.js): a board of places to tap in
// the camp's style (question 73 A), twice as tall as the camp's, and a
// screen for each place with its resident's bust, story and greeting
// (question 76): the Tablica zleceń with its three orders, the week's big
// one and the brotherhoods' standings, the Zaklinaczka's reforging, the
// Pustelnik's prices and the Karczma's rumors (part II). The places of the
// later parts show what is to come.
//
// Where the deployment has no Osada yet, or the character is below its
// level, the tab says so as the other locked modules do.

import { cropSprite, dishSprite, fishSprite, goldArt, herbSprite, itemSprite, materialSprite, mineralSprite, placeArt, potionSprite, resourceArt, residentBust, scrollArt, settlementGround, settlementPlaceArt, settlementTorchArt } from '../art.js';
import { boardFireworks } from '../board-fireworks.js';
import { andrzejkiCard, fortuneWaits } from '../andrzejki.js';
import { materialIcon, piecesPicker } from '../craft-table.js';
import { fill, h, icon } from '../dom.js';
import { countOf, dayFormat, formatCountdown, formatDecimal, formatHours, formatNumber, saleGold, tradePace } from '../format.js';
import { leaveView, openView, pushView, swapView } from '../history.js';
import { t } from '../i18n.js';
import { detailsFold, powerChange, simpleMode } from '../power.js';
import { desktopLayout, onLayoutChange } from '../layout-mode.js';
import { setMusicPlace } from '../music.js';
import { dayPart } from '../scenes.js';
import { call, isUnlocked, serverNow, state, unlockInfo } from '../state.js';
import { closeSheet, confirmAction, howItWorks, openSheet, pageHeading, rerollDie, rerollsText, systemPanel, toast, wayRow, withButton } from '../ui.js';
import { companionItemId } from '../companions.js';
import { askGuildButton } from '../guild-requests.js';
import { mountCasino } from '../casino.js';
import { mountCards } from '../cards.js';
import { mountLabyrinth } from '../labyrinth.js';
import { trialHallCards } from '../trial-hall.js';
import { mountPvpArena } from '../pvp-arena.js';
import { stableCard } from '../stable.js';
import { chestTold, chestUse, costUse, haveText, inChest, needAtHand, withChest } from '../chest-goods.js';
import { stackName, stitchChange, tanneryCard } from '../tannery.js';
import { wantedCard } from '../wanted.js';
import { chamberWaits, HERMIT_PAGES, HERMIT_TABS, hermitBoard, hermitPage } from '../hermit.js';
import { residentGifts } from '../resident-gifts.js';
import { bagSortRow, itemSummary, piecesText, sortedTiles, starWords } from './character.js';
import { playSound } from '../sound.js';
import { rewardGoodArt } from '../goods.js';
import { SYSTEM_POINTS_ICON } from '../icons.js';
import { sharp } from '../sharp.js';
import { goodsFacts, goodsMeta, stackArt } from './market.js';
import { MARKET, marketPage, mountMarket } from '../market-screens.js';
import { buyPanel, goldPrice, shopTiles } from '../shop-tiles.js';
// [Bractwa]
import { GROUNDS, WORLD, worldOn } from './brotherhoods.js';
// [/Bractwa]

// Whether "Akceptacja Bractw" over the board is open, kept on the device.
const STANDINGS_KEY = 'insight-standings-open';
let standingsOpen = false;
try {
  standingsOpen = localStorage.getItem(STANDINGS_KEY) === '1';
} catch {
  // Folded at first without storage.
}

// A rarity's colour in the game (data/rarities.json), as items show it.
const rarityColor = (id) => state.content.rarities.find((rarity) => rarity.id === id)?.color;

// What is left of an order's week on the board: days, then hours.
function timeLeft(ms) {
  const hours = Math.max(0, ms) / 3600000;
  const days = Math.floor(hours / 24);
  return days > 0 ? countOf(days, 'dzień', 'dni', 'dni') : formatHours(Math.max(hours, 1 / 60));
}

// "Kup wszystkie" in a shop's sheet: all of today's stock that is left, or
// as many as the gold allows when it does not reach that far.
const buyAllText = (most, left, price) =>
  most === left
    ? t('Kup wszystkie ({count} szt.) za {gold} zł.', { count: formatNumber(most), gold: formatNumber(most * price) })
    : t('Kup {count} szt. za {gold} zł.', { count: formatNumber(most), gold: formatNumber(most * price) });

const SETTLEMENT = '#/osada';
const HISTORY_KEY = 'osada'; // a place's screen lies one view below the board
// The Karczma's tabs, the first one opened by default; the address may
// name another (#/osada/tavern/companions). Its third, the mercenaries,
// went on 1.12.2026 (the new Drużyny).
const TAVERN_TABS = ['mug', 'companions'];
// The Sala prób's tabs where the character has the Labirynt Systemu: the
// Labirynt first, opened by default, then the trials (#/osada/trial-hall/trials).
const TRIAL_HALL_TABS = ['labyrinth', 'trials'];
// The Salon Gier's pages the address may name (#354): the Loteria, the
// Koło Fortuny and Talia Systemu's Karty (cards.js), each opened from its
// square on the Salon's board (casino.js), and the Karty's own pages
// (#/osada/casino/cards/play). With none named, the board.
const CASINO_TABS = ['lottery', 'wheel', 'cards', 'bandit'];
const CARDS_PAGES = ['play', 'packs', 'deck'];
// The Arena's pages the address may name (#386): Walki, Drużyny, Karty and
// the Tabela tygodnia (#/osada/arena/table), each opened from its square on
// the Arena's board (pvp-arena.js). With none named, the board; a page the
// Arena does not have leads there.
const ARENA_TABS = ['fights', 'teams', 'cards', 'table'];
// The Tablica zleceń's tabs (boardTabs), the first without a name in the
// address.
const BOARD_TABS = ['orders', 'wanted'];
// What the orders may ask for (Zlecenia po Twojemu), by the kind of goods.
const ORDER_KINDS = { herb: 'zioła', potion: 'mikstury', fish: 'ryby', crop: 'plony', dish: 'potrawy', mineral: 'minerały', material: 'materiały', resource: 'surowce', part: 'części', craft: 'przedmioty', jewel: 'biżuteria' };
// A resident's card table (904 B, cards.js) the address may name
// (#/osada/herbalist/cards): it opens with the place.
const RESIDENT_CARDS = 'cards';
// Whether the Sala prób holds the Labirynt: where the game has it on and
// the character has reached it (data/unlocks.json, 855 A).
const labyrinthHere = () => Boolean(unlockInfo('labyrinth')) && isUnlocked('labyrinth');
// The board's ground, in its pixels: a place's picture keeps its own size on it.
const BOARD_WIDTH = 384;
// Its shape, as styles.css draws it (.settlement-map, aspect-ratio 384 / 768).
const MAP_SIZE = { width: BOARD_WIDTH, height: 768 };
// On a computer: the room left beside the board for its title and the
// Akceptacja Bractw, and the gap between (styles.css, .settlement-board-view).
const SIDE_MIN = 220;
const SIDE_GAP = 20;
// How close to the board's edge a place's name may come (keepNamesOnBoard).
const NAME_EDGE = 4;

export function mountSettlement(container, { params = {} } = {}) {
  const placeId = params.place ?? null;
  // The item brought from its card stays brought only at the Zaklinaczka's.
  if (placeId !== 'enchanter') delete state.enchantItem;
  let data = null;
  // How many pieces each order could take from the Skrzynia Konta (#534),
  // by its id, from the last answer that counted them.
  let orderChest = {};
  let failure = null;
  let gone = false;
  let timer = null;
  // The countdowns of the empty slots on the Tablica zleceń, each with its
  // line and when its order comes, kept right every second (tick; the code
  // review, 13.11.2026: they stood still until the screen was drawn again).
  let slotClocks = [];
  // The orders the player unfolded: the Tablica lists them folded to their
  // names (the author: "powinny być zwinięte do nazw").
  const unfolded = new Set();
  // Jagna's tab: Kup first (the author: "trzeba zacząć u niej od zakładki
  // Kup/Sprzedaj"), kept while the screen redraws.
  let herbalistTab = 'buy';
  // Wszebor's tab in the Garbarnia (tannery.js), as Jagna's.
  let tanneryTab = 'buy';
  // The Tablica zleceń's tab: the sołtys's orders first, then Poszukiwani
  // (the author: "Podziel tablicę zleceń na dwie zakładki - zlecenia i
  // poszukiwani bo za dużo scrollowania"), kept while the screen redraws.
  // The address may name it (the Walka screen's strip of a wanted poster
  // leads to its bounty, #/osada/board/wanted) and follows the tab chosen.
  let boardTab = BOARD_TABS.includes(params.tab) ? params.tab : BOARD_TABS[0];
  // The Karczma's tab: the mug with the rumor first, then the companions
  // (the author: "zrób zakładki, bo też trzeba scrollować"), kept while the
  // screen redraws. The address may name it and follows the tab chosen, as
  // the Encyklopedia's does.
  let tavernTab = TAVERN_TABS.includes(params.tab) ? params.tab : 'mug';
  // The Sala prób's tab (the author: "można by podzielic Salę Prób w Osadzie
  // - na zakładkę Labiryntu i samych Prób otwarcia nowego Regiony
  // Wewnętrznego danej Krainy"), named by the address as the Karczma's is.
  let trialHallTab = TRIAL_HALL_TABS.includes(params.tab) ? params.tab : TRIAL_HALL_TABS[0];
  // The Targowisko (market-screens.js), mounted once and kept while the screen
  // redraws itself, so that a redraw does not ask the server for it again: its
  // start under the place's address, or the page the address names, each a view
  // deeper, which it follows while it is on the screen (follow, app.js).
  let marketAt = { tab: params.tab ?? null, sub: params.sub ?? null };
  let market = null;
  const marketView = (place, resident) => {
    if (market) {
      market.go(marketAt);
      market.refresh({ resident });
      return;
    }
    market = mountMarket(container, {
      at: marketAt,
      place,
      resident,
      open: (event, hash) => openView(event, hash, HISTORY_KEY),
      swap: (hash) => swapView({ preventDefault() {} }, hash),
      back: (hash) => leaveView(hash ?? SETTLEMENT, 1, HISTORY_KEY),
      gifts: () => residentGifts(data.residents.find((one) => one.id === resident.id), data.gifts, apply),
      plays: playsCards(place, resident),
      // The dot of the place on the board follows what waits there.
      onWaiting: (waiting) => {
        if (data?.market) data.market.waiting = waiting;
      },
    });
  };
  // The Salon Gier (casino.js), kept so too: its board under Szczęsny's
  // card, or the page of a game or of the Karty the address names (#354),
  // each a view deeper, which it follows while the Salon is on the screen
  // (follow, app.js).
  let casinoAt = { tab: params.tab ?? null, sub: params.sub ?? null };
  let casino = null;
  const casinoPanel = () => {
    if (!casino) {
      const holder = h('div', { class: 'casino' });
      casino = {
        holder,
        ...mountCasino(holder, {
          at: casinoAt,
          open: (event, hash) => openView(event, hash, HISTORY_KEY),
          push: (hash) => pushView(hash, HISTORY_KEY),
          back: (hash) => leaveView(hash, 1, HISTORY_KEY),
        }),
      };
    } else casino.go(casinoAt);
    return casino.holder;
  };
  // The Labirynt Systemu in the Sala prób (labyrinth.js), kept so too; asked
  // for together with the Osada when its tab opens first.
  let labyrinth = null;
  const labyrinthPanel = () => {
    if (!labyrinth) {
      const holder = h('div', { class: 'stack labyrinth-panel' });
      labyrinth = { holder, ...mountLabyrinth(holder, { navigate: (hash) => (location.hash = hash) }) };
    } else labyrinth.refresh();
    return labyrinth.holder;
  };
  if (placeId === 'trial-hall' && trialHallTab === 'labyrinth' && labyrinthHere()) labyrinthPanel();
  // The resident's card table under its bust (904 B, cards.js): opened by
  // "Zagraj w karty" or by the address (#/osada/herbalist/cards), mounted
  // once and kept while the screen redraws. While its match is on, the
  // table takes the screen: the resident's card and services fold away, as
  // Szczęsny's in the Salon.
  let cardsOpen = params.tab === RESIDENT_CARDS;
  let residentCards = null;
  const residentCardsPanel = (resident) => {
    if (!residentCards) {
      const holder = h('div', { class: 'cards resident-cards-holder' });
      residentCards = { holder, ...mountCards(holder, { resident: resident.id, onLayout: () => !gone && data && render() }) };
    } else residentCards.refresh();
    return residentCards.holder;
  };
  // Whether the place's resident plays cards there (904 B).
  const playsCards = (place, resident) => Boolean(resident?.cards) && !place.soon && place.id !== 'casino';
  // The Arena (pvp-arena.js, 762 A), kept so too: its board of squares, or
  // the page the address names (#386), each a view deeper, which it follows
  // while the Arena is on the screen, as the Salon Gier's.
  let arenaAt = { tab: params.tab ?? null, sub: params.sub ?? null };
  // The Pustelnik's hut (#548, hermit.js): its space and that space's page
  // the address names, each a view deeper, followed while the hut is on the
  // screen as the Salon's are; and what keeps the Komora Czasu's times right
  // every second.
  let hermitAt = { tab: params.tab ?? null, sub: params.sub ?? null };
  let hermitClocks = [];
  let pvpArena = null;
  const pvpArenaPanel = (place) => {
    if (!pvpArena) {
      const holder = h('div', { class: 'pvp-arena-holder' });
      pvpArena = {
        holder,
        ...mountPvpArena(holder, place, {
          at: arenaAt.tab,
          open: (event, hash) => openView(event, hash, HISTORY_KEY),
          back: (hash) => leaveView(hash, 1, HISTORY_KEY),
        }),
      };
    } else pvpArena.go(arenaAt.tab);
    return pvpArena.holder;
  };

  async function load() {
    try {
      const answer = await call('GET', '/api/settlement');
      data = answer.settlement;
      if (answer.orderChest) orderChest = answer.orderChest;
      failure = null;
    } catch (error) {
      // With the Osada already on the screen, it stays and the game asks
      // again in half a minute (the code review: one refresh failed as the
      // phone woke without a network left an error for good).
      if (data && error.status !== 403 && error.status !== 404) {
        if (gone) return;
        clearTimeout(timer);
        timer = setTimeout(load, 30000);
        return;
      }
      failure = error;
    }
    if (gone) return;
    if (data) music();
    render();
  }

  // The Osada's own music (the author's, question 78 A), once it is open,
  // or a place's own, as the Salon Gier's (the author's of 3.11.2026), and
  // on the Sala prób's Labirynt tab the Labirynt's, as on its board (the
  // author's of 13.12.2026: „do Labiryntu w Sali Prób”).
  function music() {
    const places = placeId ? [`settlement:${placeId}`, 'settlement'] : ['settlement'];
    if (placeId === 'trial-hall' && trialHallTab === 'labyrinth' && labyrinthHere()) places.unshift('labyrinth');
    setMusicPlace(places);
  }

  // What an action answers with: the Osada as it is after it.
  const apply = (answer) => {
    if (answer.settlement) data = answer.settlement;
    if (answer.orderChest) orderChest = answer.orderChest;
    if (!gone) render();
  };

  function locked() {
    const unlock = unlockInfo('settlement');
    const message =
      failure.status === 403
        ? t('Dostęp zablokowany. {name}: od poziomu postaci {level}. Twój poziom: {own}.', { name: unlock.name, level: unlock.level, own: state.character.level })
        : t('Moduł {name} pojawi się w jednej z kolejnych aktualizacji gry.', { name: unlock.name });
    fill(container, pageHeading(t('Osada')), systemPanel(message));
  }

  // The picture of what an order asks for (#459; the author, 18.12.2026:
  // „niech też przy każdym zleceniu będzie ikona danego przedmiotu który
  // jest oczekiwany”): an order for any materials of a rarity shows the
  // material of that rarity, a Warsztat's or a jeweler's one the pattern.
  function orderArt({ kind, key }) {
    const art =
      kind === 'herb'
        ? herbSprite(key)
        : kind === 'potion'
          ? potionSprite(key)
          : kind === 'material'
            ? materialSprite(key.startsWith('any:') ? `material:${key.slice(4)}` : key)
            : kind === 'part'
              ? materialSprite(key)
              : kind === 'resource'
                ? resourceArt(key, 32)
                : kind === 'fish'
                  ? fishSprite(key)
                  : kind === 'crop'
                    ? cropSprite(key)
                    : kind === 'dish'
                      ? dishSprite(key)
                      : kind === 'mineral'
                        ? mineralSprite(key)
                        : kind === 'craft' || kind === 'jewel'
                          ? itemSprite({ base: key })
                          : null;
    return art && h('span', { class: 'settlement-order-art', 'aria-hidden': 'true' }, art);
  }

  function orderCard(order) {
    const enough = order.have >= order.count;
    // What the character lacks may come from the Skrzynia Konta (#534, the
    // author, 20.12.2026): the game asks before it takes anything from it.
    const inChest = orderChest[order.id] ?? 0;
    const missing = Math.max(0, order.count - order.have);
    const withChest = !enough && missing <= inChest;
    const deliver = h('button', {
      type: 'button',
      class: 'button button--world',
      text: t('Oddaj'),
      disabled: !enough && !withChest,
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          if (withChest) {
            const sure = await confirmAction({
              title: t('Wziąć ze Skrzyni Konta?'),
              text: t('Brakuje Ci {count} szt. Weźmiesz je ze Skrzyni Konta i od razu oddasz zlecenie.', { count: formatNumber(missing) }),
              confirmLabel: t('Weź i oddaj'),
            });
            if (!sure) return;
          }
          const answer = await call('POST', '/api/settlement/deliver', { orderId: order.id, ...(withChest && { fromChest: true }) });
          const { gold, systemPoints, generous, parts, gem } = answer.delivered;
          const paid = systemPoints
            ? t('Zlecenie oddane: +{gold} złota, +{points} PS.', { gold: formatNumber(gold), points: systemPoints })
            : t('Zlecenie oddane: +{gold} złota.', { gold: formatNumber(gold) });
          // What the oak's privileges added (oakPayment on the server).
          const more = [
            generous && t('Hojny klient: zapłata jest podwójna.'),
            parts && t('Części: {list}.', { list: parts.map((one) => `${one.name} ×${one.count}`).join(', ') }),
            gem && t('Kamień tygodnia: {gem}.', { gem }),
          ].filter(Boolean);
          toast([paid, ...more].join(' '));
          apply(answer);
        }),
    });
    const ask = order.forms ? countOf(order.count, ...order.forms) : `${formatNumber(order.count)} × ${order.label}`;
    // The die (24.11.2026): the order drawn anew at once, for free, while
    // today's rerolls last; not the week's. It is the only way to change an
    // order: „Odrzuć” is gone (the author, 24.11.2026: „Usuń odrzuć z tablicy
    // zleceń zostaw samo przelosowanie”). The new order stays unfolded where
    // this one was.
    const reroll =
      !order.weekly &&
      data.board.reroll &&
      rerollDie({
        label: t('Przelosuj zlecenie: {order}', { order: ask }),
        rerolls: data.board.reroll,
        className: 'settlement-reroll',
        reroll: async () => {
          const index = data.board.slots.findIndex((slot) => slot.order?.id === order.id);
          const answer = await call('POST', '/api/settlement/reroll', { orderId: order.id });
          const fresh = answer.settlement?.board.slots[index]?.order;
          if (fresh && unfolded.has(order.id)) unfolded.add(fresh.id);
          playSound('system');
          toast(t('Nowe zlecenie na tablicy.'));
          apply(answer);
        },
      });
    // Folded, an order shows its name, and a gold dot when it can be delivered.
    return h(
      'details',
      {
        class: 'card settlement-order settlement-fold',
        open: unfolded.has(order.id),
        onToggle: (event) => (event.currentTarget.open ? unfolded.add(order.id) : unfolded.delete(order.id)),
      },
      h(
        'summary',
        { class: 'settlement-fold-head' },
        orderArt(order),
        h(
          'span',
          { class: 'settlement-fold-name' },
          order.weekly && h('span', { class: 'settlement-weekly', text: t('Zlecenie tygodnia') }),
          order.special && h('span', { class: 'settlement-weekly', text: t('Zlecenie specjalne') }),
          order.extra && h('span', { class: 'settlement-weekly', text: t('Dodatkowe zlecenie') }),
          h('span', { class: 'settlement-ask', text: ask }),
        ),
        (enough || withChest) && [h('span', { class: 'settlement-fold-dot', 'aria-hidden': 'true' }), h('span', { class: 'visually-hidden', text: t('Można oddać') })],
        icon('chevron', { size: 18, className: 'settlement-fold-chevron' }),
      ),
      h(
        'div',
        { class: 'settlement-fold-body' },
        h('p', { class: 'settlement-story', text: t('„{line}”', { line: order.story }) }),
        h('p', { class: 'settlement-ask', text: t('Masz {have} z {count}', { have: formatNumber(order.have), count: formatNumber(order.count) }) }),
        !enough && inChest > 0 && h('p', { class: 'muted', text: t('W Skrzyni Konta: {count}', { count: formatNumber(inChest) }) }),
        // With the Punkty Systemu it pays: a special order's, the week's
        // order's (the server's orderView).
        h('p', {
          class: 'muted',
          text: t(order.systemPoints > 0 ? 'Zapłata: {gold} złota, +{reputation} reputacji: {brotherhood}, +{points} PS' : 'Zapłata: {gold} złota, +{reputation} reputacji: {brotherhood}', {
            gold: formatNumber(order.gold),
            reputation: order.reputation,
            brotherhood: order.brotherhoodName,
            points: order.systemPoints,
          }),
        }),
        order.extra && h('p', { class: 'muted', text: t('Dodatkowe zlecenie nie daje Punktów Systemu.') }),
        order.expiresAt && h('p', { class: 'muted', text: t('Termin: jeszcze {time}', { time: timeLeft(order.expiresAt - serverNow()) }) }),
        order.kind === 'craft' && h('p', { class: 'muted', text: t('Wyroby z Warsztatu oddajesz z plecaka, najpierw najsłabsze. Z Przechowalni włożysz je do plecaka w Warsztacie.') }),
        order.kind === 'jewel' && h('p', { class: 'muted', text: t('Biżuterię od jubilera oddajesz z plecaka, najpierw najsłabszą. Liczy się ta zrobiona od wersji 0.8.11.') }),
        // Materials of a rarity: what delivering takes, once there are
        // enough (#295: the one material of the rarity; „Pasuje każdy…”
        // went with the creatures' own materials).
        order.forms &&
          order.takes &&
          h('p', { class: 'muted', text: t('Oddasz: {list}.', { list: order.takes.map((one) => `${formatNumber(one.count)} × ${one.name}`).join(', ') }) }),
        h('div', { class: `settlement-actions${reroll ? ' settlement-actions--reroll' : ''}` }, deliver, reroll),
        !enough && !withChest && orderAsk(order),
      ),
    );
  }

  // "Poproś gildię" for what an order lacks (346 A): its herb or potion, its
  // material, or for materials of a rarity the material of that rarity.
  function orderAsk(order) {
    const missing = order.count - order.have;
    if (order.kind === 'herb' || order.kind === 'potion' || order.kind === 'mineral') return askGuildButton({ kind: order.kind, key: order.key, name: order.label, missing });
    // Fish, crops and dishes as the guild's requests name them (#459).
    if (order.kind === 'fish' || order.kind === 'crop' || order.kind === 'dish') return askGuildButton({ kind: 'pantry', key: order.key, name: order.label, missing });
    if (order.kind !== 'material') return null;
    const rarity = order.key.slice(order.key.lastIndexOf(':') + 1);
    return order.forms ? askGuildButton({ kind: 'material', rarity, missing }) : askGuildButton({ kind: 'material', key: order.key, name: order.label, missing });
  }

  // An empty slot's line: when its new order comes.
  const showSlotClock = ({ line, readyAt }, now) => (line.textContent = t('Nowe zlecenie za {time}.', { time: formatCountdown(readyAt - now) }));

  // Zlecenia po Twojemu, a privilege of the brotherhoods' oak: the kinds of
  // goods the next orders ask for, each a tap; none chosen for any.
  function wishesCard({ kinds, chosen }) {
    const now = new Set(chosen);
    const toggle = (kind) => (event) =>
      withButton(event.currentTarget, async () => {
        if (!now.delete(kind)) now.add(kind);
        apply(await call('POST', '/api/settlement/wishes', { kinds: [...now] }));
      });
    return h(
      'section',
      { class: 'oak-choice', 'aria-label': t('Zlecenia po Twojemu') },
      h('h3', { class: 'section-title', text: t('Zlecenia po Twojemu') }),
      h('p', { class: 'muted', text: now.size > 0 ? t('W nowych zleceniach będzie tylko to, co tu zaznaczysz.') : t('Zaznacz, co chcesz oddawać w nowych zleceniach.') }),
      h(
        'div',
        { class: 'oak-choice-kinds' },
        kinds.map((kind) => h('button', { type: 'button', class: `oak-choice-kind${now.has(kind) ? ' is-on' : ''}`, 'aria-pressed': String(now.has(kind)), text: t(ORDER_KINDS[kind]), onClick: toggle(kind) })),
      ),
    );
  }

  function boardCard() {
    const slots = data.board.slots.map((slot) => {
      if (slot.order) return orderCard(slot.order);
      const clock = { line: h('p', { class: 'muted' }), readyAt: slot.readyAt };
      showSlotClock(clock, serverNow());
      slotClocks.push(clock);
      return h('div', { class: 'card settlement-order settlement-order--empty' }, clock.line);
    });
    const weekly = data.board.weekly ? orderCard({ ...data.board.weekly, weekly: true }) : data.board.weeklyDone && h('p', { class: 'muted', text: t('Zlecenie tygodnia oddane. Następne w poniedziałek.') });
    // Beside the title, the dice's rerolls left today, while an order has
    // its die (24.11.2026).
    const rerolls = data.board.reroll && data.board.slots.some((slot) => slot.order) && h('p', { class: 'board-rerolls', text: rerollsText(data.board.reroll) });
    // The second of the week and the choice of what the orders ask for, with
    // the oak's privileges.
    const { weeklyMore, wishes } = data.board;
    return h('section', { class: 'settlement-board' }, h('div', { class: 'board-head' }, h('h2', { class: 'section-title', text: t('Tablica zleceń') }), rerolls), slots, weekly, weeklyMore && orderCard({ ...weeklyMore, weekly: true }), wishes && wishesCard(wishes));
  }

  // The gifts from the Bractwa for the standings of 25.12.2026, for whoever
  // had not taken them that evening (giftsLeft on the server; the author:
  // „daj te podarunki wszystkim pozostałym”): the goods with their counts, a
  // Przyjaciel's title and "Odbierz", once.
  function giftsCard() {
    const gifts = data.standingGifts;
    if (!gifts) return null;
    const pictureOf = (good) => {
      if (good.kind === 'systemPoints') return icon(SYSTEM_POINTS_ICON, { size: 24 });
      const art = good.kind === 'gold' ? goldArt(28) : good.kind === 'material' ? materialIcon(good.key, 24) : rewardGoodArt({ ...good, id: good.key }, 24);
      const image = art?.matches?.('img') ? art : art?.querySelector?.('img');
      return image ? sharp(image) : art;
    };
    const take = async () => {
      const answer = await call('POST', '/api/settlement/brotherhoods/gifts', {});
      const { title } = answer.gifts;
      playSound('collect');
      toast(title ? t('Podarunki są już Twoje, a tytuł „{title}” założysz w Osiągnięciach.', { title }) : t('Podarunki są już Twoje.'));
      apply(answer);
    };
    return h(
      'section',
      { class: 'card standing-gifts' },
      h('h2', { class: 'standing-gifts-title', text: t('Podarunki od Bractw') }),
      h('p', { class: 'standing-gifts-for', text: t('Za Twoje stopnie u Bractw z 25 grudnia. Odbierasz je raz.') }),
      h(
        'ul',
        { class: 'standing-gifts-goods' },
        gifts.goods.map((good) => h('li', { title: good.name, 'aria-label': `${good.name}: ${formatNumber(good.count)}` }, h('span', { 'aria-hidden': 'true' }, pictureOf(good)), h('b', { text: formatNumber(good.count) }))),
      ),
      gifts.title && h('p', { class: 'standing-gifts-honour' }, icon('crown', { size: 20 }), h('span', { text: t('Tytuł „{title}”', { title: gifts.title }) })),
      h('button', { type: 'button', class: 'button button--world', text: t('Odbierz'), onClick: (event) => withButton(event.currentTarget, take) }),
    );
  }

  // "Akceptacja Bractw" over the board (the author: "Niech przy wejściu do
  // Osady wyświetla się gdzieś łatwo dostepny (zwijalny) poziom akceptacji
  // przez Bractwa"): folded, each brotherhood's standing in one line;
  // unfolded, its bar to the next standing with the points, what the
  // standing gives now and what the next adds. Open or folded as the player
  // left it, on this device.
  function standingsPanel() {
    const words = data.brotherhoodsPanel;
    if (!words) return null;
    // [Bractwa]
    // With the Bractwa module the standings live on the Teren Bractw, each on
    // its Bractwo's card with its rewards (huts-guild.js), and one line leads
    // there from here. Whoever knew the Bractwa before the glade reads of the
    // gifts waiting there, not of four at which it is a stranger again, and
    // after them till when the old discounts go on.
    if (worldOn()) {
      const old = data.brotherhoods.find((one) => one.before)?.before;
      const said = data.brotherhoodsGifts || !old ? t('Stopnie i nagrody są teraz na Terenie Bractw.') : t('Dawne zniżki i ułatwienia działają jeszcze do {date}.', { date: dayFormat.format(new Date(old.until - 1)) });
      return h(
        'a',
        { class: 'card settlement-standings settlement-standings--moved', 'data-guide': 'osada-standings', href: GROUNDS },
        h(
          'span',
          {},
          h('span', { class: 'settlement-standings-title', text: words.title }),
          h('span', { class: 'settlement-standings-line', text: data.brotherhoodsGifts ? t('Bractwa mają dla Ciebie podarunki.') : data.brotherhoods.map((one) => `${one.short ?? one.name}: ${one.standing.name}`).join(' · ') }),
          h('span', { class: 'settlement-standings-line', text: data.brotherhoods.some((one) => one.reward) ? t('Nagroda czeka na Terenie Bractw.') : said }),
        ),
        icon('chevron', { size: 20 }),
      );
    }
    // [/Bractwa]
    const say = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
    const perkList = (label, perks, muted) =>
      perks.length > 0 &&
      h('div', { class: `settlement-standing-perks${muted ? ' settlement-standing-perks--next' : ''}` }, h('p', { class: 'settlement-standing-label', text: label }), h('ul', {}, perks.map((perk) => h('li', { text: perk }))));
    // The reward for the standings reached and not rewarded yet (593 A and
    // B): what comes, and "Odbierz".
    const goodsText = (goods) => goods.map((good) => `${good.name} ×${formatNumber(good.count)}`).join(', ');
    const listOf = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')}${t(' i ')}${names.at(-1)}` : names[0]);
    const rewardBlock = (brotherhood) =>
      brotherhood.reward &&
      h(
        'div',
        { class: 'settlement-standing-reward' },
        h('p', { class: 'settlement-standing-label', text: say(brotherhood.reward.standings.length > 1 ? words.rewards : words.reward, { standings: listOf(brotherhood.reward.standings) }) }),
        h('ul', {}, brotherhood.reward.goods.map((good) => h('li', { text: `${good.name} ×${formatNumber(good.count)}` }))),
        h('button', {
          type: 'button',
          class: 'button button--world',
          text: words.claim,
          onClick: (event) =>
            withButton(event.currentTarget, async () => {
              const answer = await call('POST', '/api/settlement/brotherhoods/reward', { brotherhood: brotherhood.id });
              toast(say(words.claimed, { list: goodsText(answer.reward.goods) }));
              apply(answer);
            }),
        }),
      );
    const row = (brotherhood) => {
      const { name, points, standing, perks } = brotherhood;
      const floor = standing.points;
      const ceiling = standing.next?.points ?? floor;
      const share = standing.next ? Math.max(0, Math.min(1, (points - floor) / (ceiling - floor))) : 1;
      const bar = h('div', { class: 'meter-fill' });
      bar.style.width = `${share * 100}%`;
      const where = standing.next ? say(words.toNext, { toNext: formatNumber(standing.toNext), next: standing.next.name }) : words.top;
      return h(
        'li',
        { class: 'settlement-standing' },
        h('p', { class: 'settlement-standing-head' }, h('strong', { text: name }), h('span', { class: 'chip settlement-standing-chip', text: standing.name })),
        h('div', { class: 'meter settlement-standing-meter' }, h('div', { class: 'meter-track', role: 'progressbar', 'aria-label': t('{name}: reputacja', { name }), 'aria-valuemin': floor, 'aria-valuemax': ceiling, 'aria-valuenow': points }, bar)),
        h('p', { class: 'muted settlement-standing-points', text: `${say(words.points, { points: formatNumber(points) })} · ${where}` }),
        rewardBlock(brotherhood),
        perkList(words.now, perks.now, false),
        standing.next && perkList(say(words.next, { next: standing.next.name }), perks.next, true),
      );
    };
    const fold = h(
      'details',
      {
        class: 'card settlement-standings',
        // The narrator's line about the brotherhoods points here.
        'data-guide': 'osada-standings',
        open: standingsOpen,
        onToggle: () => {
          standingsOpen = fold.open;
          try {
            localStorage.setItem(STANDINGS_KEY, standingsOpen ? '1' : '0');
          } catch {
            // Kept while the page is open.
          }
          fitMap();
        },
      },
      h(
        'summary',
        { class: 'settlement-standings-summary' },
        h('span', { class: 'settlement-standings-title', text: words.title }),
        h('span', { class: 'settlement-standings-line', text: data.brotherhoods.map((one) => `${one.short ?? one.name}: ${one.standing.name}`).join(' · ') }),
        data.brotherhoods.some((one) => one.reward) &&
          h('span', { class: 'settlement-standings-waiting' }, h('span', { class: 'settlement-fold-dot', 'aria-hidden': 'true' }), words.waiting),
      ),
      h('ul', { class: 'settlement-standings-list' }, data.brotherhoods.map(row)),
      h('p', { class: 'muted settlement-standings-how', text: words.how }),
    );
    return fold;
  }

  const brotherhoodsCard = () =>
    h(
      'section',
      { class: 'card settlement-brotherhoods' },
      h('h2', { class: 'section-title', text: t('Bractwa') }),
      data.brotherhoods.map(({ name, standing, goods }) =>
        h(
          'p',
          {},
          h('strong', { text: name }),
          `: ${standing.name}`,
          standing.next ? `, ${t('{points} pkt do stopnia {name}', { points: formatNumber(standing.toNext), name: standing.next.name })}` : '',
          goods.length === 0 ? ` ${t('(handel na Targowisku)')}` : '',
        ),
      ),
    );

  // An item the Zaklinaczka can reforge as the bag and the equipment show
  // it, or as the Kwatery show one a hired companion wears (its id in the
  // lists, companionItemId), with its picture and rarity, or its name alone.
  const itemView = (id) => (state.character.bag ?? []).find((one) => one.id === id) ?? Object.values(state.character.equipment ?? {}).find((one) => one?.id === id) ?? companionWorn(id);
  const companionWorn = (id) =>
    (data?.companions?.hired ?? []).flatMap((companion) => companion.wear.filter((place) => place.item && companionItemId(companion.id, place.slot) === id).map((place) => place.item))[0];
  const itemHead = (item) => {
    const view = itemView(item.id);
    return view ? itemSummary(view) : h('span', { class: 'item-name', text: item.name });
  };
  // The items a service takes, with "Sortuj:" over them: the worn first, as
  // the server gives them, until another order is chosen (`draw` then draws
  // the list again). Each is sorted by its card (itemView); one a companion
  // wears has no number of its own for "Najnowsze", so it comes last there.
  const servicePicks = (items, draw, row) => {
    const entries = items.map((item) => ({ level: 0, ...itemView(item.id), id: typeof item.id === 'number' ? item.id : 0, pick: item }));
    return [items.length > 1 && bagSortRow('service', draw), h('ul', { class: 'item-list' }, sortedTiles('service', entries, ({ pick }) => h('li', {}, row(pick))))];
  };
  const pickMark = () => h('span', { class: 'trade-pick-mark', 'aria-hidden': 'true' }, icon('check', { size: 18 }));
  // Who wears an item of a service's list: „Założony” for the character's
  // own, and „Nosi Dobrogost” for one a hired companion wears (1.12.2026).
  const wornChip = (item) =>
    item.companion ? h('span', { class: 'chip', text: t('Nosi {name}', { name: item.companion.name }) }) : item.equipped && h('span', { class: 'chip', text: t('Założony') });
  // In the Zaklinaczka's list, over it „Za darmo” for one with an affix she
  // changes free (3338): one under the other, as both side by side pushed
  // the window wider than a small phone (23.12.2026).
  const affixChips = (item) => {
    const free = item.hints?.some((hint) => hint.free) && h('span', { class: 'chip chip--free', text: t('Za darmo') });
    const worn = wornChip(item);
    return free && worn ? h('span', { class: 'item-row-chips' }, free, worn) : free || worn;
  };
  // What a service's request names: the character's item by its id, or the
  // companion and the slot of one a companion wears.
  const itemTarget = (item) => (item.companion ? { companionId: item.companion.id, slot: item.slot } : { itemId: item.id });

  // What a service takes, as the Kowadło shows it: gold and the materials,
  // each as had / needed, red while short, and what is missing (a tester
  // via the author: "Co masz ile ci czego brakuje", "Może żeby jakoś
  // graficznie to przedstawić"). `need` is the materials' count and rarity
  // with the pieces of that rarity held (`have`; since #295 the one material
  // of the rarity) and those the server takes (`takes`, null while too
  // few), or null, the Skrzynia Konta's counted with them (chest-goods.js);
  // `takes` and `rule` are the
  // sentences on them (t(), with {pieces}, and {count} and {rarity}).
  function costPart({ gold, need: own, title, takes, rule }) {
    const need = needAtHand(own);
    const goldShort = Math.max(0, gold - state.character.gold);
    const chip = (art, label, have, wanted) =>
      h('li', { class: `cost${have < wanted ? ' cost--missing' : ''}` }, art, h('span', { text: label }), h('strong', { text: `${formatNumber(have)} / ${formatNumber(wanted)}` }));
    const materialShort = need && !need.takes ? Math.max(1, need.count - need.have) : 0;
    const materialChip =
      // The material of the rarity asked for (#295: one in each rarity).
      need && chip(materialIcon(`material:${need.rarity}`, 16), t('Materiały ({rarity})', { rarity: need.rarityName }), need.have, need.count);
    const missing = [
      goldShort > 0 && t('{gold} złota', { gold: formatNumber(goldShort) }),
      materialShort > 0 && t('{count} szt. materiałów ({rarity})', { count: formatNumber(materialShort), rarity: need.rarityName }),
    ].filter(Boolean);
    return {
      goldShort,
      // The materials there to give, or none needed.
      materialReady: !need || Boolean(need.takes),
      element: [
        h('p', { class: 'field-label', text: title }),
        h('ul', { class: 'cost-list', 'aria-label': title }, chip(resourceArt('gold', 16), t('Złoto'), state.character.gold, gold), materialChip),
        // Which pieces go, the server's pick, or the rule while too few.
        need &&
          h('p', {
            class: 'muted',
            text: need.takes ? t(takes, { pieces: piecesText(need.takes) }) : t(rule, { count: formatNumber(need.count), rarity: need.rarityName }),
          }),
        costUse({}, need) && h('p', { class: 'muted', text: costUse({}, need) }),
        missing.length > 0 && h('p', { class: 'region-warning', text: t('Brakuje: {what}.', { what: missing.join(', ') }) }),
        materialShort > 0 && h('p', { class: 'system-hint', text: t('Materiały tej rzadkości wypadają ze stworów na wyprawach. Kupisz je też na Targowisku.') }),
        // A material of the rarity, from the guild (346 A): what is missing
        // in all, of whichever material is asked for.
        materialShort > 0 && askGuildButton({ kind: 'material', rarity: need.rarity, missing: materialShort }),
      ],
    };
  }

  // The Zaklinaczka's reforging in a sheet, a step at a time, in the game's
  // own rows (the author: "ekran wyboru przy afiksie powinien być
  // ingameowy"): the item, then its affix with what it takes, then what
  // the affix became, or the affixes she drew to keep one of.
  // The zaklęcie żywiołu in a sheet (part III, question 101 A): a weapon or
  // an armour piece (#342), then its element, each with what it gives and
  // costs: gold and parts of the item's rarity (#308; up to 0.7.36 the
  // element's material, or parts chosen above the elements in its place).
  function imbueSheet() {
    const body = h('div', { class: 'settlement-reforge' });
    const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
    openSheet(h('h2', { class: 'sheet-title', text: t('Zaklęcie żywiołu') }), body);
    const chosen = cardItem(data.imbue.items);
    if (chosen) pickElement(chosen.id);
    else pickItem();

    function pickItem() {
      const { items } = data.imbue;
      fill(
        body,
        items.length === 0
          ? h('p', { class: 'muted', text: t('Nie masz broni ani pancerza do zaklęcia.') })
          : [
              h('p', { class: 'sheet-text', text: t('Wybierz broń albo część pancerza. Broń doda do każdego ciosu obrażenia od żywiołu, a pancerz da odporność na ten żywioł.') }),
              servicePicks(items, pickItem, (item) => h('button', { type: 'button', class: 'item-row', onClick: () => pickElement(item.id) }, itemHead(item), wornChip(item))),
            ],
      );
    }

    function pickElement(itemId) {
      const item = data.imbue.items.find((one) => one.id === itemId);
      if (!item) return pickItem();
      const now = item.element && data.imbue.elements.find((one) => one.element === item.element);
      // The same parts of the item's rarity, whatever the element (#308), the
      // Skrzynia Konta's among those at hand (chest-goods.js).
      const chest = inChest('part', item.part.id);
      const cost = { ...item.part, have: item.part.have + chest, chest };
      const head = h('div', { class: 'settlement-reforge-item' }, itemHead(item));
      chestTold(['part'], () => head.isConnected && pickElement(itemId));
      fill(
        body,
        h('button', { type: 'button', class: 'button button--world button--small step-back', onClick: pickItem }, icon('back', { size: 18 }), t('Inny przedmiot')),
        head,
        // A new element takes the place of the old one, on a weapon and on
        // armour alike (#342; from #193 armour kept its first).
        now && h('p', { class: 'muted', text: t('Ma już żywioł: {element}. Nowy zastąpi stary.', { element: now.name }) }),
        // Where the parts come from, while they are short (#308).
        cost.have < cost.count &&
          h('p', { class: 'system-hint', text: t('Części tej rzadkości kupisz na Ladzie złomiarza i na Targowisku, a Stół rozbiórki robi je z rozebranych przedmiotów tej rzadkości.') }),
        data.imbue.elements.map((element) => {
          // What it gives (#342): a weapon extra damage of the element on top
          // of every blow, an armour piece resistance to it.
          const gives = item.gives.share !== undefined ? `${element.damage} +${Math.round(item.gives.share * 100)}%` : `${element.resist} +${formatNumber(item.gives.resist)}`;
          const ready = cost.have >= cost.count && state.character.gold >= item.gold && item.element !== element.element;
          return h(
            'div',
            { class: 'settlement-choice' },
            h('p', {}, h('strong', { text: capital(element.name) }), ` · ${gives}`),
            h('p', {
              class: 'muted',
              text: t('{gold} zł. i {count} × {material} (masz {have})', { gold: formatNumber(item.gold), count: cost.count, material: cost.name, have: haveText(cost.have, cost.chest) }),
            }),
            h('button', {
              type: 'button',
              class: 'button button--world button--small',
              text: t('Zaklnij: {element}', { element: element.name }),
              disabled: !ready,
              onClick: (event) =>
                withButton(event.currentTarget, async () => {
                  const answer = await call('POST', '/api/settlement/imbue', { ...itemTarget(item), element: element.element });
                  apply(answer);
                  closeSheet();
                  toast(t('Zaklinaczka zaklęła żywioł w przedmiot {item}: {element}.', { item: answer.imbued.item, element: answer.imbued.element }));
                }),
            }),
          );
        }),
      );
    }
  }

  // The free changes of affixes of stats outside the wearer's class, for two
  // weeks after the players began to give the points by hand (3338; the
  // server's `freeUntil`): until when, on her card and over her work.
  const freeNote = () =>
    data.reforge.freeUntil &&
    h('p', { class: 'system-hint settlement-free', text: t('Do {date} afiksy statystyk spoza Twojej klasy zmienisz za darmo. Każdy afiks raz.', { date: dayFormat.format(new Date(data.reforge.freeUntil - 1)) }) });

  // The words after an affix of a stat the player's form counts as another,
  // as after a line of an item's card (countedNote in character.js).
  const countedAs = (stat) => stat && h('span', { class: 'item-counted', text: `, ${t('u Ciebie jako {stat}', { stat })}` });

  function reforgeSheet() {
    const body = h('div', { class: 'settlement-reforge' });
    openSheet(h('h2', { class: 'sheet-title', text: t('Zaklęcie afiksu') }), body);
    const chosen = cardItem(data.reforge.items);
    if (data.reforge.pending) choose(data.reforge.pending);
    else if (chosen) pickAffix(chosen.id);
    else pickItem();

    function pickItem() {
      const items = data.reforge.items;
      fill(
        body,
        items.length === 0
          ? h('p', { class: 'muted', text: t('Nie masz przedmiotów z afiksami do zaklęcia.') })
          : [
              h('p', { class: 'sheet-text', text: t('Wybierz przedmiot. Zaklinaczka zaklnie jeden jego afiks: wylosuje go od nowa.') }),
              freeNote(),
              servicePicks(items, pickItem, (item) => h('button', { type: 'button', class: 'item-row', onClick: () => pickAffix(item.id) }, itemHead(item), affixChips(item))),
            ],
      );
    }

    function pickAffix(itemId, affix = null) {
      const item = data.reforge.items.find((one) => one.id === itemId);
      if (!item) return pickItem();
      // An item with one affix has nothing to choose.
      let chosen = affix ?? (item.affixes.length === 1 ? 0 : null);
      const draw = () => {
        const cost = costPart({
          gold: item.gold,
          need: item.materials,
          title: t('Koszt zaklęcia'),
          takes: 'Zaklęcie weźmie: {pieces}.',
          rule: 'Zaklęcie bierze {count} szt. materiałów o rzadkości „{rarity}”.',
        });
        // One of a stat outside the class, in the weeks of the free changes.
        const free = chosen !== null && item.hints?.[chosen]?.free === true;
        const ready = chosen !== null && (free || (cost.goldShort === 0 && cost.materialReady));
        fill(
          body,
          h('button', { type: 'button', class: 'button button--world button--small step-back', onClick: pickItem }, icon('back', { size: 18 }), t('Inny przedmiot')),
          h('div', { class: 'settlement-reforge-item' }, itemHead(item)),
          // The cost first, seen at once.
          free ? h('p', { class: 'settlement-free-cost', text: t('Ten afiks zmienisz za darmo, raz.') }) : cost.element,
          freeNote(),
          h('p', { class: 'field-label', text: t('Afiks do zaklęcia') }),
          h(
            'div',
            { class: 'settlement-picks' },
            item.affixes.map((label, index) => {
              // ★ for a stat the class needs, and the one worth reforging
              // (319 A).
              const hint = item.hints?.[index] ?? {};
              return h(
                'button',
                {
                  type: 'button',
                  class: 'item-row trade-pick settlement-pick',
                  'aria-pressed': String(index === chosen),
                  'aria-label': [label, hint.as && t('u Ciebie jako {stat}', { stat: hint.as }), hint.important && t('ważne dla Twojej klasy'), hint.worth && t('warto zakląć'), hint.free && t('za darmo')].filter(Boolean).join(', '),
                  onClick: () => {
                    chosen = index;
                    draw();
                  },
                },
                h(
                  'span',
                  { class: 'settlement-pick-text' },
                  hint.important && h('span', { class: 'affix-star', 'aria-hidden': 'true', text: '★ ' }),
                  label,
                  countedAs(hint.as),
                  hint.worth && h('span', { class: 'affix-worth', text: t('Warto zakląć') }),
                  hint.free && h('span', { class: 'affix-worth', text: t('Za darmo') }),
                ),
                pickMark(),
              );
            }),
          ),
          data.reforge.choices > 1 && h('p', { class: 'muted', text: t('Zaklinaczka wylosuje {count} nowe afiksy, a Ty zatrzymasz jeden z nich.', { count: data.reforge.choices }) }),
          h('button', {
            type: 'button',
            class: 'button button--world',
            text: chosen === null ? t('Wybierz afiks') : free ? t('Zaklnij za darmo') : cost.goldShort > 0 ? t('Brakuje złota') : !cost.materialReady ? t('Brakuje materiału') : t('Zaklnij'),
            disabled: !ready,
            onClick: (event) =>
              withButton(event.currentTarget, async () => {
                const answer = await call('POST', '/api/settlement/reforge', { ...itemTarget(item), affix: chosen, ...(free && { free: true }) });
                await load();
                if (answer.pending) choose(answer.pending, { affix: chosen });
                else showResult(answer.result, { affix: chosen });
              }),
          }),
        );
        shown = body.lastElementChild;
      };
      let shown = null;
      draw();
      chestTold(['material'], () => shown.isConnected && draw());
    }

    // The affixes she drew: the one tapped goes on the item.
    function choose(pending, again = {}) {
      const powers = simpleMode() && pending.powers ? pending.powers : null;
      fill(
        body,
        h('div', { class: 'settlement-reforge-item' }, itemHead({ id: pending.itemId, name: pending.name })),
        h('p', { class: 'sheet-text', text: t('Zaklinaczka wylosowała {count} afiksy. Wybierz ten, który zastąpi „{old}”.', { count: pending.options.length, old: pending.old }) }),
        // In the simplified mode, how each changes the item's Moc against
        // the affix it replaces (the server's `powers`).
        powers && h('p', { class: 'muted', text: t('Liczba przy afiksie mówi, o ile zmieni się Moc przedmiotu.') }),
        h(
          'div',
          { class: 'settlement-picks' },
          pending.options.map((label, option) =>
            h(
              'button',
              {
                type: 'button',
                class: 'item-row settlement-pick',
                onClick: (event) =>
                  withButton(event.currentTarget, async () => {
                    const answer = await call('POST', '/api/settlement/reforge/choose', { option });
                    await load();
                    showResult(answer.result, again);
                  }),
              },
              h('span', { class: 'settlement-pick-text' }, label, countedAs(pending.as?.[option])),
              powers && powerChange(powers[option]),
              icon('chevron', { size: 18 }),
            ),
          ),
        ),
      );
    }

    // What the affix became; the same affix can be reforged again at once.
    function showResult(result, { affix = null } = {}) {
      fill(
        body,
        h('p', { class: 'settlement-result-title', text: t('Zaklinaczka zaklęła afiks') }),
        h('div', { class: 'settlement-reforge-item' }, itemHead({ id: result.itemId, name: result.name })),
        h(
          'p',
          { class: 'settlement-change' },
          h('span', { class: 'settlement-change-old', text: result.old }),
          icon('chevron', { size: 18 }),
          h('span', { class: 'settlement-change-new', text: result.new }),
        ),
        h(
          'div',
          { class: 'sheet-actions' },
          h('button', { type: 'button', class: 'button button--world', text: t('Zaklnij ponownie'), onClick: () => pickAffix(result.itemId, affix) }),
          h('button', { type: 'button', class: 'button button--system', text: t('Gotowe'), onClick: closeSheet }),
        ),
      );
    }
  }

  // The affixes a reforging drew, waiting in the Osada for the one the
  // player keeps: the sheet picks up there.
  const choiceCard = ({ name, old }) =>
    h(
      'div',
      { class: 'settlement-choice' },
      h('p', {}, h('strong', { text: name }), `: ${t('Zaklinaczka czeka, aż wybierzesz afiks w miejsce „{old}”.', { old })}`),
      h('button', { type: 'button', class: 'button button--world', text: t('Wybierz afiks'), onClick: reforgeSheet }),
    );

  // The Karczma (question 116): a mug and, with it, today's rumor of an
  // elite or a champion; one a day.
  // The rumor is the innkeeper's words alone: what it means, the player
  // finds out (the author: "nie informuj z pozycji Systemu co oznacza
  // plotka, zeby gracz sie domyślił").
  function tavernCard() {
    const { mug, rumor } = data.tavern;
    if (!rumor) {
      return h(
        'div',
        { class: 'settlement-choice', 'data-guide': 'tavern-mug' },
        h('p', { class: 'muted', text: t('Za kufel Zbylut chętnie podzieli się plotką z traktu.') }),
        h('button', {
          type: 'button',
          class: 'button button--world',
          text: t('Postaw kufel ({gold} zł.)', { gold: formatNumber(mug) }),
          disabled: state.character.gold < mug,
          onClick: (event) =>
            withButton(event.currentTarget, async () => {
              apply(await call('POST', '/api/settlement/tavern'));
            }),
        }),
      );
    }
    return h(
      'div',
      { class: 'settlement-choice', 'data-guide': 'tavern-mug' },
      h('p', { class: 'settlement-greeting', text: rumor.text }),
      h('p', { class: 'muted', text: t('Następną plotkę Zbylut usłyszy jutro.') }),
    );
  }

  // The werbunek: this week's candidates; the companions hired live in the
  // camp's Kwatery (the author: "Po zwerbowaniu postac powinna zniknąć z
  // Karczmy i pojawić się w Kwaterach"), each with a bed there.
  function companionsCard() {
    const { places, moreBeds, hired, candidates, redraw } = data.companions;
    const full = hired.length >= places;
    // The author's words, the camp's Kwatery stressed in them; every
    // standing with Zbylut may hire, a lower one for more gold.
    const intro = howItWorks(
      t('Towarzysze idą z tobą na każdą wyprawę.'),
      h(
        'p',
        { class: 'muted' },
        t('Rosną w siłę razem z tobą. Opłata za werbunek jest jednorazowa, a im lepiej zna cię Zbylut, tym jest tańsza. Towarzysz potrzebuje posłania: '),
        h('strong', { class: 'text-stress', 'data-guide': 'tavern-quarters', text: t('zbuduj Kwatery w obozie') }),
        '.',
      ),
    );
    const beds =
      places > 0 &&
      [
        h('p', { class: 'muted', text: `${t('Posłania: {count} z {all}.', { count: hired.length, all: places })}${full && moreBeds ? ` ${t('Kolejne da rozbudowa Kwater.')}` : ''}` }),
        hired.length > 0 && wayRow('#/oboz/quarters', hired.length === 1 ? t('Twój towarzysz czeka w Kwaterach.') : t('Twoi towarzysze czekają w Kwaterach.')),
      ];
    // "Nowi kandydaci" (890 B; the players' idea passed on by the author,
    // 12.11.2026): four others for the rest of the week, for gold, a few
    // times a week, each dearer; the companions hired stay.
    const redrawRow =
      redraw &&
      h(
        'div',
        { class: 'tavern-redraw' },
        redraw.left > 0
          ? [
              h('button', {
                type: 'button',
                class: 'button button--world button--small',
                text: t('Nowi kandydaci ({gold} zł.)', { gold: formatNumber(redraw.gold) }),
                disabled: state.character.gold < redraw.gold,
                onClick: (event) =>
                  withButton(event.currentTarget, async () => {
                    if (
                      !(await confirmAction({
                        title: t('Nowi kandydaci'),
                        text: t('Zbylut przyprowadzi czterech innych kandydatów za {gold} zł. Ci, którzy czekają teraz, odejdą, a zwerbowani zostają.', { gold: formatNumber(redraw.gold) }),
                        confirmLabel: t('Losuj'),
                      }))
                    )
                      return;
                    apply(await call('POST', '/api/settlement/redraw', {}));
                    toast(t('Nowi kandydaci czekają w Karczmie.'));
                  }),
              }),
              h('p', { class: 'muted', text: t('Losowania w tym tygodniu: zostało {left} z {all}. Każde kolejne jest droższe.', { left: redraw.left, all: redraw.perWeek }) }),
            ]
          : h('p', { class: 'muted', text: t('W tym tygodniu nie wylosujesz już nowych kandydatów. Nowi przyjdą w poniedziałek.') }),
      );
    return h(
      'section',
      { class: 'stack', 'data-guide': 'tavern-companions' },
      h('h2', { class: 'section-title', text: t('Towarzysze') }),
      intro,
      beds,
      h('h2', { class: 'section-title', text: t('Szukają pracy w tym tygodniu') }),
      candidates.length === 0
        ? h('p', { class: 'muted', text: t('Nikt więcej nie szuka pracy. Nowi przyjdą w poniedziałek.') })
        : candidates.map((candidate) => {
            // One line each, its whole card on a page of its own as a hired
            // companion's in the Kwatery (#454; 316 A had it under a tap).
            const hash = `#/kandydat/${encodeURIComponent(candidate.id)}`;
            return h(
              'a',
              { class: 'tavern-candidate tavern-candidate-line', href: hash, onClick: (event) => openView(event, hash, HISTORY_KEY) },
              h(
                'span',
                { class: 'tavern-candidate-name' },
                t('{name}, {className}, poz. {level}', { name: candidate.name, className: candidate.className, level: candidate.level }),
                // In the simplified mode its Moc on the line, to compare
                // the candidates at a glance (#287).
                simpleMode() && candidate.power !== undefined && h('span', { class: 'tavern-candidate-power', text: t('Moc {power}', { power: formatNumber(candidate.power) }) }),
              ),
              h('span', { class: 'tavern-candidate-price', text: t('{gold} zł.', { gold: formatNumber(candidate.price) }) }),
              icon('chevron', { size: 18 }),
            );
          }),
      redrawRow,
    );
  }

  // Jagna's herb open under its tile (#429): its price, what it is and gives
  // and how many the character has, and as many as the gold allows on a
  // slider beside "−" and "+" (#330) with the gold they take on "Kup za"
  // (herbs take none of the bag's places since 29.11.2026).
  function herbPanel(good) {
    return buyPanel('herbalist', {
      art: stackArt(good, 32),
      color: rarityColor(good.rarity),
      name: good.name,
      meta: [h('strong', { class: 'shop-price', text: t('{gold} złota za sztukę', { gold: formatNumber(good.price) }) }), h('span', { text: goodsMeta(good) })],
      facts: goodsFacts(good),
      most: Math.floor(state.character.gold / good.price),
      price: good.price,
      why: t('Brakuje złota: jedna sztuka kosztuje {gold} złota.', { gold: formatNumber(good.price) }),
      buy: async (count) => {
        const answer = await call('POST', '/api/settlement/herbalist/buy', { id: good.key, count });
        apply(answer);
        const { name, count: bought, gold, points } = answer.bought;
        toast(
          `${t('Kupione: {name} ×{count} za {gold} zł.', { name, count: formatNumber(bought), gold: formatNumber(gold) })}${points > 0 ? ` ${t('Relacja z Jagną i reputacja Bractwa Zielarzy +{points}.', { points })}` : ''}`,
        );
      },
    });
  }

  // Jagna's Kup tab: the herbs she sells at the relation with her (the
  // author: "Niech ma na początku 3 podstawowe zioła, a w miarę zwiekszania
  // znajomości coraz więcej"), as tiles that open under a tap (#429),
  // dearer than anyone buys them ("Kup oczywiście zawsze drożej"), and the
  // standing that brings more.
  function herbalistShop() {
    const { shop, trade } = data.herbalist;
    return h(
      'section',
      { class: 'stack', 'data-guide': 'herbalist-buy' },
      h('h2', { class: 'section-title', text: t('Zioła Jagny') }),
      h('p', {
        class: 'muted',
        text: `${t('Jagna sprzedaje zioła drożej, niż je skupuje, a na wyższych poziomach postaci jej ceny rosną.')} ${shop.discount > 0 ? t('Dzięki relacji z nią ceny są niższe o {discount}% i rosną z poziomem o {slower}% wolniej.', { discount: formatDecimal(shop.discount * 100), slower: formatDecimal(shop.slower * 100) }) : t('Z lepszą relacją ceny będą niższe i będą wolniej rosnąć z poziomem.')} ${t('Handel daje relację z nią i reputację Bractwa Zielarzy: dziś {today} z {daily} punktów.', { today: trade.today, daily: trade.daily })}${tradePace(trade)}`,
      }),
      shopTiles('herbalist', shop.goods, {
        key: (good) => good.key,
        art: (good) => stackArt(good, 32),
        color: (good) => rarityColor(good.rarity),
        price: (good) => goldPrice(good.price),
        label: (good) => t('{name}: {gold} złota za sztukę', { name: good.name, gold: formatNumber(good.price) }),
        panel: herbPanel,
      }),
      shop.next && h('p', { class: 'muted', text: t('Od stopnia relacji {standing} dojdą: {herbs}.', { standing: shop.next.standing, herbs: shop.next.herbs.join(', ') }) }),
    );
  }

  // The Chata zielarki (part III, questions 120 A and 121 A): the tabs Kup
  // and Sprzedaj. In Sprzedaj Jagna buys the bag's herbs and potions for more
  // than the scrapper, and the trade raises the relation with her and the
  // herbalists' reputation up to the day's limit.
  function herbalistCard() {
    const tabs = h(
      'div',
      { class: 'chat-tabs market-tabs', role: 'tablist', 'aria-label': t('Chata zielarki') },
      [
        ['buy', 'Kup'],
        ['sell', 'Sprzedaj'],
      ].map(([id, label]) =>
        h(
          'button',
          {
            type: 'button',
            class: 'chat-tab',
            role: 'tab',
            'data-guide': `herbalist-tab-${id}`,
            'aria-selected': String(herbalistTab === id),
            onClick: () => {
              herbalistTab = id;
              render();
            },
          },
          h('span', { class: 'chat-tab-name', text: t(label) }),
        ),
      ),
    );
    return h('div', { class: 'stack' }, tabs, herbalistTab === 'buy' ? herbalistShop() : herbalistSale());
  }

  // Selling to Jagna: as many pieces as chosen, one at first (the author:
  // "Powinno się móc tez sprzedać pojedyncze sztuki tego co mam u Zielarki
  // a nie tylko wszystko"), as at the scrapper's in the bag, on a slider
  // beside "−" and "+" (#330).
  function herbalistSellSheet(good) {
    let count = 1;
    const sell = h('button', { type: 'button', class: 'button button--system' });
    const pieces = piecesPicker(good.count, t('Ile sztuk'), (next) => set(next));
    function set(next) {
      count = Math.min(good.count, Math.max(1, next));
      pieces.show(count);
      sell.textContent = t('Sprzedaj za {gold} zł.', { gold: formatNumber(saleGold(good.price, count)) });
    }
    set(count);
    sell.addEventListener('click', (event) =>
      withButton(event.currentTarget, async () => {
        const answer = await call('POST', '/api/settlement/herbalist', { kind: good.kind, id: good.id, count });
        closeSheet();
        apply(answer);
        const { gold, points } = answer.sold;
        toast(
          `${t('Jagna płaci {gold} zł.', { gold: formatNumber(gold) })}${points > 0 ? ` ${t('Relacja z nią i reputacja Bractwa Zielarzy +{points}.', { points })}` : ''}`,
        );
      }),
    );
    openSheet(
      h('h2', { class: 'sheet-title', text: good.name }),
      h('p', {
        class: 'sheet-text',
        text: t('Masz {count} szt. Jagna płaci {price} zł. za sztukę, złomiarz {scrap} zł.', {
          count: formatNumber(good.count),
          price: formatDecimal(good.price),
          scrap: formatDecimal(good.scrap),
        }),
      }),
      pieces.node,
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }), sell),
    );
  }

  function herbalistSale() {
    const { premium, best, goods, trade } = data.herbalist;
    return h(
      'section',
      { class: 'stack', 'data-guide': 'herbalist-sell' },
      h('h2', { class: 'section-title', text: t('Skup ziół i mikstur') }),
      h('p', {
        class: 'muted',
        text: `${best ? t('Jagna płaci o {percent}% więcej niż złomiarz.', { percent: Math.round(premium * 100) }) : t('Jagna płaci o {percent}% więcej niż złomiarz, a z lepszą relacją jeszcze więcej.', { percent: Math.round(premium * 100) })} ${t('Handel daje relację z nią i reputację Bractwa Zielarzy: dziś {today} z {daily} punktów.', { today: trade.today, daily: trade.daily })}${tradePace(trade)}`,
      }),
      goods.length === 0
        ? h('p', { class: 'muted', text: t('W plecaku nie ma ziół ani mikstur.') })
        : h(
            'ul',
            { class: 'settlement-goods' },
            goods.map((good) =>
              h(
                'li',
                { class: 'settlement-good' },
                // The herb's or the potion's icon by its name (the author: "niech
                // u Zielarki będą ikony danych przedmiotów przy ich nazwach").
                h(
                  'p',
                  { class: 'settlement-good-name' },
                  h('span', { class: 'potion-pick-art' }, stackArt({ kind: good.kind, key: good.id })),
                  h('strong', { text: `${good.name} × ${formatNumber(good.count)}` }),
                ),
                h('p', { class: 'muted', text: t('{price} zł. za sztukę, u złomiarza {scrap} zł.', { price: formatDecimal(good.price), scrap: formatDecimal(good.scrap) }) }),
                h('button', {
                  type: 'button',
                  class: 'button button--world button--small',
                  text: t('Sprzedaj'),
                  onClick: () => herbalistSellSheet(good),
                }),
              ),
            ),
          ),
    );
  }

  // The Kuźnia's two scrolls for the Kowadło: the Zwój ochronny (`scroll`)
  // and the Zwój utrwalenia (`steadyScroll`, the author's of 4.11.2026), each
  // with its plural name, the words of its card and its icon (Polish, shown
  // through t()).
  const SCROLLS = {
    scroll: { kind: 'ward', icon: 'ward-scroll', name: 'Zwój ochronny', plural: 'Zwoje ochronne', does: 'Zwój ochronny chroni przedmiot przed rozpadem na Kowadle.' },
    steadyScroll: {
      kind: 'steady',
      icon: 'steady-scroll',
      name: 'Zwój utrwalenia',
      plural: 'Zwoje utrwalenia',
      does: 'Zwój utrwalenia chroni przed spadkiem ulepszenia na Kowadle: po nieudanej próbie przedmiot zostaje na swoim poziomie.',
      // The simplified mode's words (#299).
      short: 'Zwój utrwalenia chroni przed spadkiem ulepszenia na Kowadle.',
    },
  };

  // A scroll of the Kuźnia open under its tile (#429): what it does, its
  // price and how many the character has, how many the kowal still sells
  // today, and as many as that and the gold allow on a slider beside "−"
  // and "+" (#330), or the most at once under "Kup wszystkie" (a
  // moderator's idea the author passed on, 4.12.2026: "Na ogół i tak się
  // kupuje cały zapas"), which leaves the slider without its own link to
  // the most.
  function scrollPanel(which) {
    const scroll = data.forge[which];
    const words = SCROLLS[which];
    const most = Math.min(scroll.left, Math.floor(state.character.gold / scroll.price));
    return buyPanel('forge', {
      art: scrollArt(words.icon, 32),
      name: t(words.name),
      meta: [
        h('strong', { class: 'shop-price', text: t('{gold} złota za sztukę', { gold: formatNumber(scroll.price) }) }),
        h('span', { text: t('masz {count}', { count: formatNumber(scroll.have) }) }),
      ],
      facts: h('p', { class: 'sheet-text', text: t((simpleMode() && words.short) || words.does) }),
      left: t('Dziś zostało: {left} z {all}', { left: formatNumber(scroll.left), all: formatNumber(scroll.daily) }),
      most,
      price: scroll.price,
      all: buyAllText(most, scroll.left, scroll.price),
      count: t('Ile zwojów'),
      why: scroll.left === 0 ? t('Na dziś kowal nie ma już tych zwojów. Wróć jutro.') : t('Brakuje złota: jedna sztuka kosztuje {gold} złota.', { gold: formatNumber(scroll.price) }),
      buy: async (count) => {
        const answer = await call('POST', '/api/settlement/forge/scrolls', { count, kind: words.kind });
        apply(answer);
        const { count: bought, gold, points } = answer.bought;
        toast(
          `${t('Kupione: {name} ×{count} za {gold} zł.', { name: t(words.name), count: formatNumber(bought), gold: formatNumber(gold) })}${points > 0 ? ` ${t('Relacja z Żelisławem i reputacja Bractwa Kowali +{points}.', { points })}` : ''}`,
        );
      },
    });
  }

  // The raise of an item's rarity in a sheet, as the Zaklinaczka's
  // reforging: the item, then what it takes, then what the item became.
  function raiseSheet() {
    const body = h('div', { class: 'settlement-reforge' });
    openSheet(h('h2', { class: 'sheet-title', text: t('Przekucie na wyższą rzadkość') }), body);
    pickItem();

    function pickItem() {
      const items = data.forge.items.filter((item) => item.gold !== undefined);
      fill(
        body,
        h('p', { class: 'sheet-text', text: t('Kowal przekuje przedmiot o stopień rzadkości wyżej, raz na przedmiot, teraz najwyżej do rzadkości „{rarity}”.', { rarity: data.forge.topName }) }),
        items.length === 0
          ? h('p', { class: 'muted', text: t('Nie masz przedmiotu, który kowal może teraz przekuć.') })
          : servicePicks(items, pickItem, (item) => h('button', { type: 'button', class: 'item-row', onClick: () => raiseItem(item.id) }, itemHead(item), wornChip(item))),
      );
    }

    function raiseItem(itemId) {
      const item = data.forge.items.find((one) => one.id === itemId && one.gold !== undefined);
      if (!item) return pickItem();
      const draw = () => {
        const need = { count: item.materials, rarity: item.material, rarityName: item.materialName, have: item.have, takes: item.takes };
        const cost = costPart({
          gold: item.gold,
          need,
          title: t('Koszt przekucia'),
          takes: 'Kowal weźmie: {pieces}.',
          rule: 'Kowal bierze {count} szt. materiałów o rzadkości „{rarity}”.',
        });
        const ready = cost.goldShort === 0 && cost.materialReady;
        fill(
          body,
          h('button', { type: 'button', class: 'button button--world button--small step-back', onClick: pickItem }, icon('back', { size: 18 }), t('Inny przedmiot')),
          h('div', { class: 'settlement-reforge-item' }, itemHead(item)),
          h(
            'p',
            { class: 'settlement-change' },
            h('span', { class: 'settlement-change-old settlement-change-rarity', vars: { '--rarity': rarityColor(item.rarity) }, text: item.rarityName }),
            icon('chevron', { size: 18 }),
            h('span', { class: 'settlement-change-new settlement-change-rarity', vars: { '--rarity': rarityColor(item.next) }, text: item.nextName }),
          ),
          h('p', { class: 'muted', text: t('Afiksy urosną do wartości nowej rzadkości, a przedmiot dostanie jeden nowy afiks. Drugi raz kowal go nie przekuje.') }),
          cost.element,
          h('button', {
            type: 'button',
            class: 'button button--world',
            text: cost.goldShort > 0 ? t('Brakuje złota') : !cost.materialReady ? t('Brakuje materiału') : t('Przekuj'),
            disabled: !ready,
            onClick: (event) =>
              withButton(event.currentTarget, async () => {
                const answer = await call('POST', '/api/settlement/forge/raise', itemTarget(item));
                apply(answer);
                showResult(answer.raised);
              }),
          }),
        );
        shown = cost.element[0];
      };
      let shown = null;
      draw();
      chestTold(['material'], () => shown.isConnected && draw());
    }

    function showResult(raised) {
      fill(
        body,
        h('p', { class: 'settlement-result-title', text: t('Kowal przekuł przedmiot') }),
        h('div', { class: 'settlement-reforge-item' }, itemHead({ id: raised.itemId, name: raised.name })),
        h(
          'p',
          { class: 'settlement-change' },
          h('span', { class: 'settlement-change-old settlement-change-rarity', vars: { '--rarity': rarityColor(raised.before) }, text: raised.beforeName }),
          icon('chevron', { size: 18 }),
          h('span', { class: 'settlement-change-new settlement-change-rarity', vars: { '--rarity': rarityColor(raised.after) }, text: raised.afterName }),
        ),
        raised.points > 0 && h('p', { class: 'muted', text: t('Relacja z Żelisławem i reputacja Bractwa Kowali +{points}.', { points: raised.points }) }),
        h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--system', text: t('Gotowe'), onClick: closeSheet })),
      );
    }
  }

  // Wszebor's Przeszywanie materiału (#258; of materials since #259) in a
  // sheet: how many pieces of the stack, one at first, and the gold they
  // take, then what they became, with the next stitch of them a tap away.
  function stitchSheet(good) {
    const body = h('div', { class: 'settlement-reforge' });
    openSheet(h('h2', { class: 'sheet-title', text: t('Przeszywanie materiału') }), body);
    pickCount(good);

    function pickCount(stack) {
      // As many pieces as the stack has and the gold pays for, one at least.
      // On a slider beside "−" and "+", as his buying and selling (#330).
      // The Skrzynia Konta's pieces count too (chest-goods.js).
      const chest = inChest('material', stack.key);
      const have = stack.count + chest;
      const most = Math.max(1, Math.min(have, Math.floor(state.character.gold / stack.gold)));
      let count = 1;
      const cost = h('div', { class: 'stack' });
      const go = h('button', { type: 'button', class: 'button button--world' });
      const pieces = piecesPicker(most, t('Ile sztuk'), (next) => set(next));
      function set(next) {
        count = Math.min(most, Math.max(1, next));
        pieces.show(count);
        const part = costPart({ gold: stack.gold * count, need: null, title: t('Koszt przeszycia') });
        const fromChest = chestUse([{ name: stack.name, count, have, chest }]);
        fill(cost, part.element, fromChest && h('p', { class: 'muted', text: fromChest }));
        go.textContent = part.goldShort > 0 ? t('Brakuje złota') : t('Przeszyj');
        go.disabled = part.goldShort > 0;
      }
      go.addEventListener('click', (event) =>
        withButton(event.currentTarget, async () => {
          const answer = await call('POST', '/api/settlement/tannery/stitch', { key: stack.key, count });
          apply(answer);
          showResult(answer.stitched);
        }),
      );
      fill(
        body,
        stackName({ ...stack, count: have }),
        stitchChange(stack.rarity, stack.rarityName, stack.next, stack.nextName),
        h('p', { class: 'muted', text: t('Przeszycie jednej sztuki kosztuje {gold} zł.', { gold: formatNumber(stack.gold) }) }),
        pieces.node,
        cost,
        go,
      );
      set(count);
    }

    function showResult(stitched) {
      // The same pieces again, one rarity up, while there is a rarity above.
      const again = data.tannery.stitch.goods.find((one) => one.key === stitched.key && one.gold !== undefined);
      fill(
        body,
        h('p', { class: 'settlement-result-title', text: t('Wszebor przeszył materiał') }),
        h('p', { class: 'sheet-text', text: t('{name} × {count} za {gold} zł.', { name: stitched.name, count: formatNumber(stitched.count), gold: formatNumber(stitched.gold) }) }),
        stitchChange(stitched.before, stitched.beforeName, stitched.after, stitched.afterName),
        stitched.points > 0 && h('p', { class: 'muted', text: t('Relacja ze Wszeborem i reputacja Bractwa Łowców +{points}.', { points: stitched.points }) }),
        h(
          'div',
          { class: 'sheet-actions' },
          again && h('button', { type: 'button', class: 'button button--world', text: t('Przeszyj dalej'), onClick: () => pickCount(again) }),
          h('button', { type: 'button', class: 'button button--system', text: t('Gotowe'), onClick: closeSheet }),
        ),
      );
    }
  }

  // The Kuźnia (question 326 A): Żelisław's Zwoje ochronne, a few a day,
  // and the raise of an item's rarity by one step, once per item; the
  // Bractwo Kowali's reputation lowers his gold prices (the author: "Kowal i
  // to i rzadkość, niech to Bractwo ma zastosowanie jakieś").
  function forgeCard() {
    const { topName, best, discount, trade, items } = data.forge;
    const raisable = items.some((item) => item.gold !== undefined);
    // The scrolls as tiles (#429), as the Lada złomiarza's: each its icon
    // with its price under it, dimmed once the kowal has none left today;
    // the Zwój utrwalenia's waits for a Kuźnia that sells it.
    const scrolls = Object.keys(SCROLLS).filter((which) => data.forge[which]);
    return h(
      'div',
      { class: 'stack' },
      h(
        'section',
        { class: 'card stack', 'data-guide': 'forge-scrolls' },
        h('h2', { class: 'section-title', text: t('Zwoje Żelisława') }),
        shopTiles('forge', scrolls, {
          key: (which) => which,
          art: (which) => scrollArt(SCROLLS[which].icon, 32),
          price: (which) => goldPrice(data.forge[which].price),
          out: (which) => data.forge[which].left === 0,
          label: (which) =>
            t('{name}: {gold} złota za sztukę, masz {count}, dziś zostało {left} z {all}', {
              name: t(SCROLLS[which].name),
              gold: formatNumber(data.forge[which].price),
              count: formatNumber(data.forge[which].have),
              left: formatNumber(data.forge[which].left),
              all: formatNumber(data.forge[which].daily),
            }),
          panel: scrollPanel,
        }),
      ),
      h(
        'section',
        { class: 'card stack', 'data-guide': 'forge-raise' },
        h('h2', { class: 'section-title', text: t('Przekucie na wyższą rzadkość') }),
        h('p', {
          class: 'muted',
          // The simplified mode's words drop what happens to the affixes (#299).
          text: `${
            simpleMode()
              ? t('Kowal raz na przedmiot podnosi jego rzadkość o stopień. Teraz najwyżej do rzadkości „{rarity}”.', { rarity: topName })
              : t('Kowal przekuwa przedmiot o stopień rzadkości wyżej, raz na przedmiot: afiksy rosną do wartości nowej rzadkości i dochodzi jeden nowy. Teraz najwyżej do rzadkości „{rarity}”.', { rarity: topName })
          }${best ? '' : ` ${t('Lepsza relacja z nim pozwoli iść wyżej.')}`}`,
        }),
        h('button', { type: 'button', class: 'button button--world', text: raisable ? t('Wybierz przedmiot') : t('Brak przedmiotów do przekucia'), disabled: !raisable, onClick: raiseSheet }),
      ),
      h('p', {
        class: 'muted',
        // The simplified mode keeps only the prices' line (#299).
        text: `${discount > 0 ? t('Reputacja Bractwa Kowali obniża ceny kowala w złocie o {discount}%.', { discount: formatDecimal(discount * 100) }) : t('Z lepszą reputacją Bractwa Kowali ceny kowala w złocie będą niższe.')}${simpleMode() ? '' : ` ${t('Handel daje relację z kowalem i reputację Bractwa Kowali: dziś {today} z {daily} punktów.', { today: trade.today, daily: trade.daily })}${tradePace(trade)}`}`,
      }),
    );
  }

  // A chance as the page writes it: "15%", "12,5%".
  const chanceText = (share) => `${formatDecimal(share * 100)}%`;

  // An item's stars in a row: those it has in gold, those still to take dim,
  // and with `fresh` the star just set glowing.
  const starsRow = (stars, max, fresh = 0) =>
    h(
      'span',
      { class: 'stars-row stars-row--large', role: 'img', 'aria-label': starWords('label', { stars, max }) },
      Array.from({ length: max }, (_, index) =>
        h('span', { class: `stars-row-star${index < stars ? ' stars-row-star--lit' : ''}${index + 1 === fresh ? ' stars-row-star--new' : ''}`, 'aria-hidden': 'true', text: '★' }),
      ),
    );

  // The parts of a star at hand, the Skrzynia Konta's among them
  // (chest-goods.js), and what it would take out of the chest.
  const partsFor = (next) => next.have + inChest('part', next.part);
  const starChest = (next) => chestUse([{ name: next.partName, count: next.count, have: partsFor(next), chest: partsFor(next) < next.count ? 0 : inChest('part', next.part) }]);
  // What the next star takes, as had / needed, red while short (as costPart).
  const starCost = (next) => {
    const chip = (art, label, have, wanted) =>
      h('li', { class: `cost${have < wanted ? ' cost--missing' : ''}` }, art, h('span', { text: label }), h('strong', { text: `${formatNumber(have)} / ${formatNumber(wanted)}` }));
    return h(
      'ul',
      { class: 'cost-list', 'aria-label': starWords('cost') },
      chip(resourceArt('gold', 16), t('Złoto'), state.character.gold, next.gold),
      chip(materialIcon(next.part, 16), next.partName, partsFor(next), next.count),
    );
  };

  // Why "Spróbuj" waits, in its own words, or null when it is ready: a
  // relation with her below the standing, too little gold, too few parts.
  const starWait = (next) =>
    !data.ascension.open
      ? starWords('lockedButton', { standing: data.ascension.standing })
      : state.character.gold < next.gold
        ? starWords('noGold')
        : partsFor(next) < next.count
          ? starWords('noParts')
          : null;

  // One try at an item's next star; the result in its sheet. Refused (409),
  // the place is read anew, so a page gone stale shows the stars as they are.
  const tryStar = async (item) => {
    let answer;
    try {
      answer = await call('POST', '/api/settlement/stars', { ...itemTarget(item), stars: item.stars });
    } catch (error) {
      if (error.status === 409) load();
      throw error;
    }
    apply(answer);
    playSound(answer.stars.result === 'success' ? 'done' : 'defeat');
    return answer.stars;
  };

  // The Zaklinaczka's stars (1180 B–1184 A, src/server/ascension.js): each
  // item at +10, worn ones first and the one brought from its card before
  // them, with its stars, the next star's chance and price, and "Spróbuj";
  // until her relation allows it, what is missing to it.
  function starsCard() {
    const view = data.ascension;
    const content = state.content?.ascension;
    if (!view || !content) return null;
    const { max, upgrade } = content;
    const brought = view.items.filter((item) => String(item.id) === String(state.enchantItem));
    const items = [...brought, ...view.items.filter((item) => !brought.includes(item))];
    const row = (item) => {
      const { next } = item;
      const wait = next && starWait(next);
      return h(
        'li',
        { class: `stars-item${brought.includes(item) ? ' stars-item--brought' : ''}` },
        h('div', { class: 'stars-item-head' }, itemHead(item), wornChip(item)),
        starsRow(item.stars, max),
        next
          ? [
              h('p', { class: 'stars-next', text: starWords('next', { star: next.star, max, chance: chanceText(next.chance) }) }),
              starCost(next),
              starChest(next) && h('p', { class: 'muted', text: starChest(next) }),
              view.open && partsFor(next) < next.count && h('p', { class: 'system-hint', text: starWords('partsHint') }),
              h('button', {
                type: 'button',
                class: 'button button--world',
                text: wait ?? starWords('try'),
                disabled: Boolean(wait),
                onClick: (event) => withButton(event.currentTarget, async () => starResult(await tryStar(item))),
              }),
            ]
          : h('p', { class: 'muted', text: starWords('full') }),
      );
    };
    return h(
      'section',
      { class: 'card stack stars-card', 'data-guide': 'enchanter-stars' },
      h('h2', { class: 'section-title stars-title' }, h('span', { class: 'stars-title-mark', 'aria-hidden': 'true', text: '★' }), starWords('title')),
      // In the simplified mode the stars in one line, the rules under
      // "Pełny opis" (#299).
      simpleMode()
        ? [
            h('p', { class: 'muted', text: t('Przedmiot ulepszony do +{upgrade} przyjmie gwiazdki: każda dodaje {percent}% jego wartości. Nieudana próba nie psuje przedmiotu.', { upgrade, percent: Math.round(content.bonus * 100) }) }),
            detailsFold(t('Pełny opis'), [
              h('p', { class: 'muted', text: starWords('intro', { upgrade, max, percent: Math.round(content.bonus * 100) }) }),
              h('p', { class: 'muted', text: starWords('rule') }),
            ], { keep: 'stars' }),
          ]
        : [
            h('p', { class: 'muted', text: starWords('intro', { upgrade, max, percent: Math.round(content.bonus * 100) }) }),
            h('p', { class: 'muted', text: starWords('rule') }),
          ],
      !view.open && [
        h('p', { class: 'region-warning', text: starWords('locked', { standing: view.standing, points: formatNumber(view.toGo) }) }),
        h('p', { class: 'system-hint', text: starWords('lockedHint') }),
      ],
      items.length === 0 ? h('p', { class: 'muted', text: starWords('none', { upgrade }) }) : h('ul', { class: 'stars-list' }, items.map(row)),
    );
  }

  // A try's result in a sheet (the author: a success shows the new star, a
  // failure what it took, and that the item lost nothing), and the next try
  // at once, with what it takes.
  function starResult(done) {
    const body = h('div', { class: 'settlement-reforge stars-result' });
    openSheet(h('h2', { class: 'sheet-title', text: starWords('title') }), body);
    draw(done);

    function draw(result) {
      const success = result.result === 'success';
      const item = data.ascension?.items.find((one) => one.id === result.itemId);
      const next = item?.next;
      const wait = next && starWait(next);
      fill(
        body,
        h('p', { class: `settlement-result-title${success ? '' : ' stars-result-failed'}`, text: starWords(success ? 'success' : 'failure') }),
        h('div', { class: 'settlement-reforge-item' }, itemHead({ id: result.itemId, name: result.name })),
        starsRow(result.to, result.max, success ? result.to : 0),
        h('p', { class: 'sheet-text', text: starWords(success ? 'successText' : 'failureText', { stars: result.to, max: result.max }) }),
        h('p', { class: 'muted', text: starWords('spent', { gold: formatNumber(result.gold), parts: `${result.part.count} × ${result.part.name}` }) }),
        // Each number of the item before the star and with it.
        success && [
          h('p', { class: 'field-label', text: starWords('numbers') }),
          h(
            'ul',
            { class: 'preview-list stars-gains' },
            result.gains.map(({ label, before, after }) =>
              h('li', { class: 'preview-up' }, h('span', { text: label }), h('span', { class: 'num' }, before !== null && h('span', { class: 'stars-gain-before', text: `${before} → ` }), after)),
            ),
          ),
        ],
        next && h('p', { class: 'muted stars-again', text: starWords('again', { star: next.star, max: result.max, chance: chanceText(next.chance), gold: formatNumber(next.gold), parts: `${next.count} × ${next.partName}` }) }),
        h(
          'div',
          { class: 'sheet-actions' },
          next &&
            h('button', {
              type: 'button',
              class: 'button button--world',
              text: wait ?? starWords(success ? 'tryNext' : 'tryAgain'),
              disabled: Boolean(wait),
              // The item as the place shows it now, also after a refusal read it anew.
              onClick: (event) => withButton(event.currentTarget, async () => draw(await tryStar(data.ascension?.items.find((one) => one.id === result.itemId) ?? item))),
            }),
          h('button', { type: 'button', class: 'button button--system', text: t('Gotowe'), onClick: closeSheet }),
        ),
      );
    }
  }

  // An item brought from its card for a star alone ("Gwiazdki u
  // Zaklinaczki": no affix nor element of hers for it): its row in the
  // Gwiazdki comes into view, once.
  let starsShown = false;
  function showBroughtStar() {
    if (starsShown || !data?.ascension || cardItem(data.reforge.items) || cardItem(data.imbue?.items ?? [])) return;
    const row = container.querySelector('.stars-item--brought');
    if (!row) return;
    starsShown = true;
    row.scrollIntoView({ block: 'center' });
  }

  // The item brought from its card (character.js, "Zaklnij u Zaklinaczki"),
  // among those a service takes, while it is still there to enchant.
  function cardItem(items) {
    return state.enchantItem === undefined ? null : (items.find((one) => String(one.id) === String(state.enchantItem)) ?? null);
  }

  // A resident's services, on their place's screen.
  function services(resident) {
    if (resident.service === 'reforge')
      return [
        h(
          'div',
          { class: 'stack', 'data-guide': 'enchanter-services' },
          // The item brought from its card, which both zaklęcia take first.
          (cardItem(data.reforge.items) || cardItem(data.imbue?.items ?? [])) &&
            h(
              'div',
              { class: 'settlement-reforge-item' },
              h('p', { class: 'field-label', text: t('Przyniesiony przedmiot') }),
              itemHead(cardItem(data.reforge.items) ?? cardItem(data.imbue.items)),
            ),
          data.reforge.pending ? choiceCard(data.reforge.pending) : h('button', { type: 'button', class: 'button button--world', text: t('Zaklnij afiks'), onClick: reforgeSheet }),
          freeNote(),
          data.imbue && h('button', { type: 'button', class: 'button button--world', text: t('Zaklnij żywioł'), onClick: imbueSheet }),
        ),
        withChest(['part'], starsCard),
      ];
    if (resident.service === 'tavern') return tavernTabs();
    if (resident.service === 'herbalist') return herbalistCard();
    if (resident.service === 'forge') return forgeCard();
    if (resident.service === 'tannery') {
      const pick = (id) => {
        tanneryTab = id;
        render();
      };
      return tanneryCard(data.tannery, { tab: tanneryTab, pick, apply, stitch: stitchSheet });
    }
    // The Pustelnik's services are squares under his card (hermitBoard,
    // #548), each a page of its own.
    return null;
  }

  // The relation with a resident under their bust (a player asked where to
  // see when Szczęsny's packs get cheaper; the author, 19.11.2026: "może
  // dodam i ją [punktację] albo jakiś pasek progressu"): the standing and
  // the points against the next standing's ("180 / 250"), a thin bar to it,
  // full at the top, and what the nearest standing that changes anything
  // with them gives (resident-relation.js in the engine; the words in
  // data/settlement.json residentRelation). A view without the relation
  // (an older server) shows the standing alone, as before.
  const relationBlock = (resident) => {
    const label = t('Relacja: {standing}', { standing: resident.standing.name });
    const words = data.residentRelation;
    if (!words || !resident.relation) return h('p', { class: 'muted', text: label });
    const { points, next, line } = resident.relation;
    const fillWords = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
    const bar = h('div', { class: 'meter-fill' });
    bar.style.width = `${(next ? Math.max(0, Math.min(1, points / next)) : 1) * 100}%`;
    return h(
      'div',
      { class: 'resident-relation' },
      h(
        'p',
        { class: 'resident-relation-head' },
        h('span', { class: 'resident-relation-standing', text: label }),
        h('span', {
          class: 'resident-relation-points',
          text: next ? fillWords(words.points, { points: formatNumber(points), next: formatNumber(next) }) : fillWords(words.pointsTop, { points: formatNumber(points) }),
        }),
      ),
      h('div', { class: 'meter resident-relation-meter' }, h('div', { class: 'meter-track', role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': next ?? points, 'aria-valuenow': points }, bar)),
      line && h('p', { class: 'muted resident-relation-next', text: line }),
    );
  };

  // The resident of a place (question 76): the bust, who they are, their
  // story, the relation with them (relationBlock) and how they greet the
  // character at its relation, then the gift of the day for them and a
  // friend's present of the week (818.1 and
  // 818.2), and "Zagraj w karty" where the resident plays cards (904 B,
  // mock-up 910.1) until its table opens under the card; the place's room
  // dim behind, where it has one (the Salon Gier's, 550.5 D), as the
  // professions' places behind their cards.
  const residentCard = (resident, backdrop, plays = false) => {
    const art = backdrop && placeArt(backdrop);
    const card = h(
      'section',
      { class: `card settlement-resident${art ? ' place-card place-card--art' : ''}`, 'data-guide': 'resident-card' },
      h(
        'div',
        { class: 'settlement-resident-head' },
        h('span', { class: 'settlement-resident-bust' }, residentBust(resident.id)),
        h(
          'div',
          {},
          h('p', { class: 'settlement-resident-name', text: `${resident.name}, ${resident.title}` }),
          // In the simplified mode what the resident does, in one line, and
          // the story under "Pełny opis" (#299).
          simpleMode() && resident.brief
            ? [h('p', { class: 'muted settlement-resident-story', text: resident.brief }), detailsFold(t('Pełny opis'), h('p', { class: 'muted settlement-resident-story', text: resident.story }), { keep: 'story' })]
            : h('p', { class: 'muted settlement-resident-story', text: resident.story }),
        ),
      ),
      relationBlock(resident),
      h('p', { class: 'settlement-greeting', text: t('„{line}”', { line: resident.greeting }) }),
      residentGifts(resident, data.gifts, apply),
      plays &&
        !cardsOpen &&
        h(
          'button',
          {
            type: 'button',
            class: 'button button--world resident-cards-button',
            'data-guide': 'resident-cards-button',
            onClick: () => {
              cardsOpen = true;
              render();
            },
          },
          icon('dice', { size: 18 }),
          h('span', { text: t('Zagraj w karty') }),
        ),
    );
    if (art) card.style.setProperty('--place-art', `url("${art}")`);
    return card;
  };

  // Whether the Tablica has an order to deliver now, or a wanted poster's
  // bounty waits (wanted.js), for its dot on the board and on its tabs.
  const ordersReady = () => [...data.board.slots.map((slot) => slot.order), data.board.weekly, data.board.weeklyMore].some((order) => order && order.have >= order.count);
  const bountyReady = () => [data.wanted?.earlier, ...(data.wanted?.posters ?? [])].some((poster) => poster?.state === 'beaten');
  const deliverable = () => ordersReady() || bountyReady();

  // The Tablica's two tabs: the sołtys's orders with the brotherhoods, and
  // the wanted posters (619 B), each with a dot while something waits to be
  // handed in there. Without the posters, the orders alone.
  function boardTabs() {
    const wanted = wantedCard(data.wanted, apply);
    if (!wanted) return [boardCard(), brotherhoodsCard()];
    const tab = (id, label, waiting) =>
      h(
        'button',
        {
          type: 'button',
          class: 'chat-tab',
          role: 'tab',
          'data-guide': `board-tab-${id}`,
          'aria-selected': String(boardTab === id),
          onClick: () => {
            boardTab = id;
            history.replaceState(history.state, '', id === BOARD_TABS[0] ? `${SETTLEMENT}/board` : `${SETTLEMENT}/board/${id}`);
            render();
          },
        },
        h('span', { class: 'chat-tab-name', text: label }),
        waiting && h('span', { class: 'community-dot', role: 'img', 'aria-label': t('do odebrania') }),
      );
    return h(
      'div',
      { class: 'stack' },
      h(
        'div',
        { class: 'chat-tabs market-tabs', role: 'tablist', 'aria-label': t('Tablica zleceń') },
        tab('orders', t('Zlecenia'), ordersReady()),
        tab('wanted', t('Poszukiwani'), bountyReady()),
      ),
      boardTab === 'wanted' ? wanted : [boardCard(), brotherhoodsCard()],
    );
  }

  // The Sala prób's two tabs, as the Tablica's and the Salon Gier's: the
  // Labirynt Systemu and the trials that open a land's inner region early
  // (620 B). Without the Labirynt (below its level, or where the game does
  // not have it) the trials alone, as before.
  function trialHallTabs(place) {
    const trials = () => trialHallCards(data.trialHall, place, (hash) => (location.hash = hash));
    if (!labyrinthHere()) return trials();
    const tab = (id, label) =>
      h(
        'button',
        {
          type: 'button',
          class: 'chat-tab',
          role: 'tab',
          'data-guide': `trial-hall-tab-${id}`,
          'aria-selected': String(trialHallTab === id),
          onClick: () => trialHallTab !== id && pickTrialHallTab(id),
        },
        h('span', { class: 'chat-tab-name', text: label }),
      );
    return h(
      'div',
      { class: 'stack' },
      h('div', { class: 'chat-tabs market-tabs', role: 'tablist', 'aria-label': place.name }, tab('labyrinth', t('Labirynt')), tab('trials', t('Próby'))),
      trialHallTab === 'labyrinth' ? labyrinthPanel() : trials(),
    );
  }

  function pickTrialHallTab(id) {
    trialHallTab = id;
    history.replaceState(history.state, '', id === TRIAL_HALL_TABS[0] ? `${SETTLEMENT}/trial-hall` : `${SETTLEMENT}/trial-hall/${id}`);
    music();
    render();
  }

  // The Karczma's tabs: the mug with today's rumor and the companions. The
  // narrator's lines open the tab that holds their place (narrator.js).
  function tavernTabs() {
    const names = data.tavern.tabs;
    const shown = tavernTab;
    const tab = (id, label, dot = null) =>
      h(
        'button',
        {
          type: 'button',
          class: 'chat-tab',
          role: 'tab',
          'data-guide': `tavern-tab-${id}`,
          'aria-selected': String(shown === id),
          onClick: () => pickTavernTab(id),
        },
        h('span', { class: 'chat-tab-name', text: label }),
        dot && h('span', { class: 'community-dot', role: 'img', 'aria-label': dot }),
      );
    const body = {
      mug: () => tavernCard(),
      companions: () => companionsCard(),
    }[shown]();
    const name = data.places.find((place) => place.id === 'tavern')?.name;
    return h(
      'div',
      { class: 'stack' },
      h(
        'div',
        { class: 'chat-tabs market-tabs', role: 'tablist', 'aria-label': name },
        tab('mug', names.mug),
        tab('companions', names.companions),
      ),
      body,
    );
  }

  function pickTavernTab(id) {
    tavernTab = id;
    history.replaceState(history.state, '', id === TAVERN_TABS[0] ? `${SETTLEMENT}/tavern` : `${SETTLEMENT}/tavern/${id}`);
    render();
  }

  // A torch on the board, at its own size, standing on its spot: its flame
  // flickers and glows as the camp's fire does, more at dusk and at night
  // (the author: "pochodnie [...] które będą działać jak małe ogniska");
  // each keeps its own beat. Still with the animations off. By day it is
  // put out (the author: "Niech za dnia beda zgaszone te pochodnie całkiem").
  function torchLight({ x, y }, index, lit) {
    const art = settlementTorchArt(lit);
    if (!art) return null;
    const torch = h(
      'span',
      { class: 'settlement-torch', style: { left: `${x}%`, top: `${y}%` }, 'aria-hidden': 'true' },
      art,
      lit && h('span', { class: 'settlement-torch-glow', style: { animationDelay: `${-index * 0.61}s` } }),
      lit && h('span', { class: 'settlement-torch-flame', style: { animationDelay: `${-index * 0.29}s` } }),
    );
    const size = () => (torch.style.width = `${(art.naturalWidth / BOARD_WIDTH) * 100}%`);
    if (art.complete && art.naturalWidth) size();
    else art.addEventListener('load', size, { once: true });
    return torch;
  }

  // A place on the board: its picture at its own size on the ground, its
  // name, and a dot on the Tablica when an order waits, on the Targowisko
  // when a parcel does, and on the Zaklinaczka's workshop when tonight's
  // Andrzejki fortune does
  // (andrzejki.js, 24.11.2026).
  function placeLink(place) {
    const hash = `${SETTLEMENT}/${place.id}`;
    // Under snow in the winter look (December, 1063, or the switch in the
    // Ustawienia earned by all the windows of Szczodre Gody).
    const art = settlementPlaceArt(place.id, Boolean(state.character?.winterLook));
    const link = h(
      'a',
      {
        // `flip`: the building's picture mirrored, its front to the main road.
        class: `settlement-place${place.soon ? ' settlement-place--soon' : ''}${place.flip ? ' settlement-place--flip' : ''}`,
        href: hash,
        style: { left: `${place.x}%`, top: `${place.y}%` },
        'aria-label': place.soon ? t('{name}, wkrótce', { name: place.name }) : place.name,
        // Where the narrator's Osada chapter points (narrator.js).
        'data-guide': `osada-${place.id}`,
        onClick: (event) => openView(event, hash, HISTORY_KEY),
      },
      art ? h('span', { class: 'settlement-place-art-box' }, art) : h('span', { class: 'settlement-place-empty' }),
      h('span', { class: 'settlement-place-label', text: place.name }),
      ((place.id === 'board' && deliverable()) ||
        (place.id === 'market' && data.market?.waiting > 0) ||
        (place.id === 'enchanter' && !place.soon && fortuneWaits()) ||
        (place.id === 'hermitage' && !place.soon && chamberWaits(data.hermit))) &&
        h('span', { class: 'settlement-place-dot', 'aria-hidden': 'true' }),
    );
    if (art) {
      const size = () => (link.style.width = `${(art.naturalWidth / BOARD_WIDTH) * 100}%`);
      if (art.complete && art.naturalWidth) size();
      else art.addEventListener('load', size, { once: true });
    }
    return link;
  }

  // The board (question 73 A): the ground of Rozstaje, twice as tall as the
  // camp's (the author: "Ja to bym dał nawet z 2 razy większą tę Osadę"),
  // scrolling with the page, and its places.
  function boardView() {
    const ground = settlementGround(Boolean(state.character?.winterLook));
    const part = dayPart();
    fill(
      container,
      h(
        'div',
        { class: 'settlement-board-view' },
        // [Bractwa]
        // On a computer the title and the Akceptacja Bractw stand beside the
        // board (styles.css), on a phone above it. With the Bractwa module
        // (#366) the Osada lies under the Świat.
        // [Bractwa: else]
        // // On a computer the title and the Akceptacja Bractw stand beside the
        // // board (styles.css), on a phone above it.
        // [/Bractwa]
        h(
          'div',
          { class: 'settlement-board-side' },
          // [Bractwa]
          pageHeading(t('Osada: {name}', { name: data.name }), data.description, { back: worldOn() ? WORLD : null }),
          // [Bractwa: else]
          // pageHeading(t('Osada: {name}', { name: data.name }), data.description, { back: null }),
          // [/Bractwa]
          giftsCard(),
          standingsPanel(),
        ),
        h(
          'div',
          // The camp's light of the hour in Poland (scenes.js), as on its board.
          { class: `settlement-map settlement-map--${part}`, role: 'group', 'aria-label': t('Plansza Osady') },
          ground && h('img', { class: 'settlement-map-ground', src: ground, alt: '', decoding: 'async', draggable: 'false' }),
          (data.torches ?? []).map((torch, index) => torchLight(torch, index, part !== 'day')),
          data.places.map(placeLink),
          // Fireworks on New Year's Eve and New Year's Day (board-fireworks.js).
          boardFireworks(),
        ),
      ),
    );
    fitMap();
  }

  // On a computer the board fits the screen's height, shrunk evenly, as the
  // camp's does (screens/camp.js; a player: "wyświetlanie osady jakbyś mógł
  // zrobić bez scrollowania na pc, obóz już pokazuje ładnie"): with the title
  // and the Akceptacja Bractw beside it, as wide as its shape allows in the
  // room from its top down to the screen's bottom, past its own margin and
  // the page's, and leaving them SIDE_MIN beside it. styles.css keeps it
  // between the narrowest phone's board and its usual width.
  function fitMap() {
    const view = container.querySelector('.settlement-board-view');
    const map = view?.querySelector('.settlement-map');
    if (!map) return;
    if (desktopLayout()) {
      const page = container.closest('.screen--game');
      const below = (page ? parseFloat(getComputedStyle(page).paddingBottom) || 0 : 0) + (parseFloat(getComputedStyle(map).marginBottom) || 0);
      const room = window.innerHeight - (map.getBoundingClientRect().top + window.scrollY) - below;
      const { width, height } = MAP_SIZE;
      const beside = view.clientWidth - SIDE_GAP - SIDE_MIN;
      view.style.setProperty('--board-fit', `${Math.floor(Math.min((room * width) / height, beside))}px`);
    }
    keepNamesOnBoard(map);
  }

  // A place's name stays on the board: a long one near its edge (an English
  // name, the narrowest phones) moves inwards instead of sticking out past
  // it, as "Enchantress's Workshop" did at 360 px, and its place comes above
  // the buildings next to it, so none covers the moved name.
  function keepNamesOnBoard(map) {
    const board = map.getBoundingClientRect();
    if (!board.width) return;
    for (const name of map.querySelectorAll('.settlement-place-label')) {
      name.style.removeProperty('--name-shift');
      const box = name.getBoundingClientRect();
      const shift = Math.max(0, board.left + NAME_EDGE - box.left) - Math.max(0, box.right - (board.right - NAME_EDGE));
      if (shift) name.style.setProperty('--name-shift', `${Math.round(shift)}px`);
      name.parentElement?.classList.toggle('settlement-place--name-moved', Boolean(shift));
    }
  }
  window.addEventListener('resize', fitMap);
  const stopLayout = onLayoutChange(fitMap);
  // The page's letters, loaded after the first look, may move the board.
  document.fonts?.ready.then(() => !gone && fitMap());

  // A place's screen: its resident and what they do, the Tablica's orders
  // and the brotherhoods; a place of a later part says so.
  function placeView(place) {
    // A page of the Salon Gier's (#354): its own heading and what it holds
    // (casino.js), Szczęsny's card staying on the Salon's board.
    if (place.id === 'casino' && !place.soon && casinoAt.tab) {
      fill(container, casinoPanel());
      return;
    }
    // A page of the Arena's (#386) the same way (pvp-arena.js).
    if (place.id === 'arena' && !place.soon && arenaAt.tab) {
      fill(container, pvpArenaPanel(place));
      return;
    }
    // A page of the Pustelnik's hut (#548): a space's squares, or one of
    // its pages (hermit.js); his card table (RESIDENT_CARDS) stays under
    // his bust.
    if (place.id === 'hermitage' && !place.soon && HERMIT_TABS.includes(hermitAt.tab) && data.hermit?.spaces) {
      fill(
        container,
        ...hermitPage(data.hermit, {
          ...hermitAt,
          base: `${SETTLEMENT}/${place.id}`,
          place: place.name,
          open: (event, hash) => openView(event, hash, HISTORY_KEY),
          back: (hash) => leaveView(hash, 1, HISTORY_KEY),
          load,
          clocks: hermitClocks,
        }),
      );
      return;
    }
    const resident = data.residents.find((one) => one.id === place.resident);
    // The Targowisko draws all of its screen itself, but at its resident's
    // card table (RESIDENT_CARDS), which stands under his card as everywhere.
    if (place.id === 'market' && !place.soon && marketAt.tab !== RESIDENT_CARDS) return marketView(place, resident);
    const plays = playsCards(place, resident);
    // While a card match is on, its table alone under the heading: the
    // resident's at its place.
    const compact = plays && Boolean(residentCards?.playing());
    fill(
      container,
      h(
        'div',
        { class: 'page-heading page-heading--back' },
        h(
          'div',
          { class: 'page-heading-text' },
          h('h1', { class: 'page-title', tabindex: '-1', text: place.name }),
          h('p', { class: 'page-subtitle', text: resident ? `${resident.name}, ${resident.title}` : t('Osada: {name}', { name: data.name }) }),
        ),
        // From Gościwit's card table back to where it was opened.
        h('button', { type: 'button', class: 'button button--system back-button', onClick: () => leaveView(place.id === 'market' ? `${MARKET}/merchants` : SETTLEMENT, 1, HISTORY_KEY) }, icon('back', { size: 20 }), t('Powrót')),
      ),
      place.soon && systemPanel(t('{name} otworzy się w jednej z kolejnych aktualizacji gry.', { name: place.name })),
      // Andrzejki's fortune evening at the Zaklinaczka's, first on her
      // screen, while an evening is on (andrzejki.js; the author, 24.11.2026:
      // „To powinno pojawić się w zakładce Osada jak się wejdzie do
      // Zaklinaczki w jakimś dodatkowym głównym oknie”).
      place.id === 'enchanter' && !place.soon && !compact && andrzejkiCard(state.character),
      // While Talia Systemu's match is on, its table instead (cards.js).
      resident && !compact && residentCard(resident, place.backdrop, plays),
      // The Salon Gier's board (#354): its games as squares, right under
      // Szczęsny's card (#380, the author, 16.12.2026: „W Salonie Gier
      // powinny się kafelki wyświetlać pod Szczęsnym nie nad nim”).
      place.id === 'casino' && !place.soon && casinoPanel(),
      // The Pustelnik's two spaces as squares under his card (#548), not
      // over his card table while a match is on it.
      place.id === 'hermitage' && !place.soon && !compact && data.hermit?.spaces && hermitBoard(data.hermit, { base: `${SETTLEMENT}/${place.id}`, open: (event, hash) => openView(event, hash, HISTORY_KEY) }),
      // The resident's card table under its bust (904 B, mock-up 910.2).
      plays && cardsOpen && residentCardsPanel(resident),
      !place.soon && resident && !compact && services(resident),
      // The sołtys's orders and Poszukiwani (619 B), each in its tab.
      place.id === 'board' && !compact && boardTabs(),
      // The Stajnia's mounts (327 A), under Mirosław's card.
      place.id === 'stable' && !place.soon && !compact && data.stable && stableCard(data.stable, apply),
      // The Sala prób: the Labirynt Systemu, and the trial of the day (620 B)
      // with its report at once, each in its tab.
      place.id === 'trial-hall' && !place.soon && trialHallTabs(place),
      // The Arena's board (762 A, #386): its fights, teams, cards and the
      // week's table as squares.
      place.id === 'arena' && !place.soon && pvpArenaPanel(place),
    );
    if (place.id === 'enchanter') showBroughtStar();
  }

  function render() {
    clearTimeout(timer);
    slotClocks = [];
    hermitClocks = [];
    if (failure && (failure.status === 403 || failure.status === 404)) return locked();
    if (failure) return fill(container, pageHeading(t('Osada')), systemPanel(failure.message));
    if (!data) return fill(container, pageHeading(t('Osada')), h('p', { class: 'muted', text: t('Wczytywanie…') }));
    const place = placeId && data.places.find((one) => one.id === placeId);
    // An unknown place in the address leads back to the board, and a tab
    // the place does not have to the place.
    if (placeId && !place) return location.replace(SETTLEMENT);
    const placeTabs =
      place?.id === 'tavern'
        ? TAVERN_TABS
        : place?.id === 'trial-hall' && labyrinthHere()
          ? TRIAL_HALL_TABS
          : place?.id === 'casino'
            ? CASINO_TABS
            : place?.id === 'arena'
              ? ARENA_TABS
              : place?.id === 'hermitage'
                ? HERMIT_TABS
              : place?.id === 'board' && data.wanted
                ? BOARD_TABS
                : [];
    // A resident who plays cards there: its table by the address (904 B).
    const tabs = place && playsCards(place, data.residents.find((one) => one.id === place.resident)) ? [...placeTabs, RESIDENT_CARDS] : placeTabs;
    // The Salon's page and the Arena's as they follow the address (casinoAt,
    // arenaAt); a page deeper only the Karty have.
    const { tab, sub } = place?.id === 'casino' ? casinoAt : place?.id === 'arena' ? arenaAt : place?.id === 'hermitage' ? hermitAt : place?.id === 'market' ? marketAt : params;
    const market_ = place?.id === 'market' && marketPage(tab, sub);
    if (place && tab && !market_ && !tabs.includes(tab)) return location.replace(`${SETTLEMENT}/${place.id}`);
    const deeper = (place?.id === 'casino' && tab === 'cards' && CARDS_PAGES.includes(sub)) || (place?.id === 'hermitage' && HERMIT_PAGES[tab]?.includes(sub)) || market_;
    if (place && sub && !deeper) return location.replace(`${SETTLEMENT}/${place.id}${tab ? `/${tab}` : ''}`);
    if (place) placeView(place);
    else boardView();
    // An empty slot fills when its time comes, and a wounded companion is
    // ready again when the character has rested to full HP (their dots).
    const wounds = (data.companions?.hired ?? []).map((companion) => companion.healsAt).filter((at) => at > serverNow());
    const next = Math.min(...data.board.slots.filter((slot) => slot.readyAt).map((slot) => slot.readyAt), ...wounds);
    if (Number.isFinite(next)) timer = setTimeout(load, Math.max(1000, next - serverNow() + 1000));
  }

  render();
  load();
  return {
    update: render,
    tick: (now) => {
      slotClocks.forEach((clock) => showSlotClock(clock, now));
      hermitClocks.forEach((show) => show(now));
    },
    // Another page of the Salon Gier's or of the Arena's on its own screen
    // (app.js): drawn at once, without the Osada mounted anew, so neither
    // asks the server again and a card match being laid stays. Any other
    // address mounts it anew.
    follow(next) {
      if (gone || !data || next.place !== placeId) return false;
      if (placeId === 'casino' && casino) casinoAt = { tab: next.tab ?? null, sub: next.sub ?? null };
      // The Targowisko's, but not to or from its resident's card table.
      else if (placeId === 'market' && market && ![marketAt.tab, next.tab].includes(RESIDENT_CARDS)) marketAt = { tab: next.tab ?? null, sub: next.sub ?? null };
      else if (placeId === 'arena' && pvpArena) arenaAt = { tab: next.tab ?? null, sub: next.sub ?? null };
      // Not to his card table's address or from it, which opens or closes
      // the table as the hut is mounted.
      else if (placeId === 'hermitage' && ![hermitAt.tab, next.tab].includes(RESIDENT_CARDS)) hermitAt = { tab: next.tab ?? null, sub: next.sub ?? null };
      else return false;
      render();
      return true;
    },
    unmount() {
      gone = true;
      clearTimeout(timer);
      window.removeEventListener('resize', fitMap);
      stopLayout();
      market?.unmount();
      casino?.unmount();
      residentCards?.unmount();
      labyrinth?.unmount();
      pvpArena?.unmount();
    },
  };
}
