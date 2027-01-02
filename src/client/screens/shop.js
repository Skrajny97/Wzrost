// The Sklep Systemu (src/server/cosmetics.js; DECISIONS.md, "Sklep Systemu:
// ramki, tła i tygrys szablozębny" and „Sklep Systemu na obrazkach i kafelkach”), from the
// stall in the top bar: frames, backgrounds, auras, trails, the mount's look and pets
// (chowańce) for Punkty Systemu, a pocket each with its picture and how many goods it has,
// as in the Plecak (pockets.js), and as many more: Skórki, for a class with an outfit
// (763 A) or a character after its first evolution, Obóz (#292): the looks of the whole
// camp with the camp's own, the same cards as in the camp's „Ozdoby Obozu”
// (camp-decorations.js), and Rozszerzenia (1633 A, 1634 A, 1635): more places in the bag and
// in the Skrzynia Konta and longer queues in the Obóz and in the Profesje, each bought once
// (space-offers.js); an address with one's name (#/sklep/rozszerzenia/queue), from the queue
// it lengthens, opens its card at once. Under the pockets a tile for each good: it shows
// itself on the character's own portrait, with what else it wears (a trail behind the
// character walking on the path, the mount's look its picture, once it has one), with its
// name and its price, or that the character has it. A tap opens its card in a window, with
// its words and "Kup", which asks first; what is owned has "Załóż" or "Zdejmij" in its place.
// Over the frames, for who has one, the colour of the name, and each frame's on its card
// (name-color.js). Where the account can buy Punkty
// Systemu (the server's payments answer), "Kup Punkty Systemu" by the points opens their
// page, #/sklep/punkty (shop-points.js).
// Over them all, while something can be bought only until some day, the picture
// „Limitowane” (the author, 22.12.2026: „osobna zakładka, wyświetlana na samej górze”):
// every such item, whatever its kind, the soonest to leave first, with until when on it,
// there and in its own part (limited-goods.js). The shop opens on it. Beside it, while
// something the character does not have is cheaper, „Przecenione”.
// The Skórki show two pictures first, „Darmowe” and „Płatne”, and the tiles
// only after a tap on one (the author, 1412: „po kliknięciu jednego z
// przycisków dopiero rozwijać się lista powinna”), never remembered: the
// free looks of evolution (the author, 2.12.2026: „chodzi także o te które
// uzyskujemy w trakcie ewolucji”), the class's look from before the first
// evolution and each form's since, each on the character's portrait, worn
// and taken off as an outfit is, one look at a time, the current form's
// worn while no other is; and the outfits bought for Punkty Systemu.
// The Chowańce begin with the pets the character has: which of them go along
// on an exploration, up to three, and which one stands on the portrait
// (pet-picker.js); under them, „Do kupienia”, the others.
// [Epickie skórki]
// Before the outfits comes the epic skin of the class, across the whole row, on a
// portrait twice as large (epic-card.js).
// [/Epickie skórki]

import { formShown, mountArt, shopArt, walkerSheet } from '../art.js';
import { campStyleCard, campStyles, stylePicture } from '../camp-decorations.js';
import { characterLook, portraitBox, WHOLE_FIGURE } from '../cosmetics.js';
import { fill, h, icon } from '../dom.js';
// [Epickie skórki]
import { livingMap } from '../art.js';
import { epicFirst, epicShows, epicTag } from '../epic-card.js';
import { evenFrame } from '../epic-size.js';
// [/Epickie skórki]
import { formatNumber } from '../format.js';
import { leaveView } from '../history.js';
import { howButton } from '../how.js';
import { t } from '../i18n.js';
import { SYSTEM_POINTS_ICON } from '../icons.js';
import { buyAt, goodsSeen, inShop, limitedItems, limitedLabel, limitedNews, loweredItems, loweredNews, ofLine, saleOf, priceCut, priceLowest, priceNow, priceWas } from '../limited-goods.js';
import { motionOn } from '../motion.js';
import { hasNameColors, nameColorRow, nameInFrame } from '../name-color.js';
import { partRow } from '../part-row.js';
import { ownPets, petPicker } from '../pet-picker.js';
import { inIosApp, offersStore } from '../native-app.js';
import { appBuild, inPlayApp, openedBy, playBilling, webPurchaseHere } from '../play-billing.js';
import { pocketRow } from '../pockets.js';
import { systemPoints } from '../quests.js';
import { SHOP_VIEW, spaceOffers } from '../space-offers.js';
import { call, state } from '../state.js';
import { closeSheet, confirmAction, lockLabel, openSheet, pageHeading, toast, withButton } from '../ui.js';
import { bandPrint, isBand } from '../trail-bands.js';
// [Autorski Wgląd]
import { insightDoor } from './insight-pass.js';
// [/Autorski Wgląd]
import { mountShopPoints } from './shop-points.js';

const HOME = '#/sklep';
// The part over the others, only while something is limited (limited-goods.js).
const LIMITED = { id: 'limitowane', kind: null, name: 'Limitowane' };
// The part beside it, only while something the character does not have is
// cheaper (discounts.js).
const LOWERED = { id: 'przecenione', kind: null, name: 'Przecenione' };
// The parts, their names shown in the page's language (t()).
const TABS = [
  { id: 'ramki', kind: 'frame', name: 'Ramki' },
  { id: 'tla', kind: 'background', name: 'Tła' },
  { id: 'aury', kind: 'aura', name: 'Aury' },
  { id: 'slady', kind: 'trail', name: 'Ślady' },
  { id: 'wierzchowiec', kind: 'mountSkin', name: 'Wierzchowiec' },
  { id: 'chowance', kind: 'pet', name: 'Chowańce' },
  { id: 'skorki', kind: 'outfit', name: 'Skórki' },
  { id: 'oboz', kind: 'campStyle', name: 'Obóz' },
  { id: 'rozszerzenia', kind: 'space', name: 'Rozszerzenia' },
];
// The Skórki's two sides, their names and, for a side with nothing for the
// character, why, in the page's language (t()): no look of evolution
// before the first one, no outfit for a class without any.
const SIDES = [
  { id: 'free', name: 'Darmowe', none: 'po ewolucji' },
  { id: 'paid', name: 'Płatne', none: 'brak dla tej klasy' },
];

// An item's price: the winter set has one only in its days' sale, a standing
// one is cheaper on some days.
const priceOf = (item) => saleOf(item.id)?.price ?? item.price;

// Whether this account can buy Punkty Systemu here, asked once a page load:
// null until the server answers, then 'open', 'none', or, where Google
// Play's billing did not answer in the app from the Sklep Play so neither
// way is offered, a note on why (#477): 'play-silent' when the app said it
// opened the page, 'play-unsure' when an Android window of its own is only
// taken for the app (it may be an icon added from the browser before its
// start_url carried the mark; play-billing.js).
let paymentsOpen = null;

// The browsers other than Chrome that can run the app from the Sklep Play,
// by the mark in their user agent, and their names.
const OTHER_BROWSERS = [
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/Firefox\//, 'Firefox'],
  [/OPR\//, 'Opera'],
  [/EdgA\//, 'Edge'],
  [/YaBrowser\//, 'Yandex'],
  [/DuckDuckGo\//, 'DuckDuckGo'],
  [/MiuiBrowser\//, 'Mi Browser'],
  [/HuaweiBrowser\//, 'Huawei Browser'],
];

// What to do where Google Play's billing did not answer (#477). Google
// Play's payments reach the page only in Chrome. The app from PWABuilder
// runs the game in the phone's default browser when that browser can host
// it (Samsung Internet, Firefox and others): its players get the app's new
// version, which opens the game in Chrome whenever the phone has it, so no
// one has to change the default browser (#480, the author: „nie moze tak
// byc”). With the new version (appBuild) another browser or a WebView means
// a phone without Chrome, or with it turned off. With no browser at all the
// app from PWABuilder falls back to a WebView, which has no payments either
// (#478). The user agent tells them apart.
function playNote(kind) {
  const agent = String(globalThis.navigator?.userAgent ?? '');
  const webView = /; wv\)/.test(agent);
  const browser = OTHER_BROWSERS.find(([mark]) => mark.test(agent))?.[1] ?? null;
  if (appBuild() !== null) {
    return webView || browser
      ? t('Płatności Google Play działają w aplikacji tylko w Chrome, a na tym telefonie go nie ma albo jest wyłączony. Zainstaluj albo włącz Chrome w Sklepie Play i uruchom grę ponownie.')
      : t('Punkty Systemu kupujesz tu przez Google Play, ale Google Play na tym telefonie teraz nie odpowiada. Zaktualizuj Sklep Play oraz Chrome i uruchom grę ponownie.');
  }
  if (webView) {
    return t('Aplikacja nie znalazła na tym telefonie Chrome, a bez niego płatności Google Play nie działają. Zainstaluj albo zaktualizuj Chrome w Sklepie Play i uruchom grę ponownie.');
  }
  if (kind === 'play-silent') {
    return browser
      ? t('Płatności Google Play działają w aplikacji tylko w Chrome, a ta wersja aplikacji Insight otwiera grę w domyślnej przeglądarce telefonu ({browser}). Nowa wersja sama otwiera grę w Chrome: zaktualizuj aplikację Insight w Sklepie Play i uruchom grę ponownie.', { browser })
      : t('Punkty Systemu kupujesz tu przez Google Play, ale Google Play na tym telefonie teraz nie odpowiada. Zaktualizuj aplikację Insight, Sklep Play oraz Chrome i uruchom grę ponownie.');
  }
  return browser
    ? t('Punkty Systemu kupisz przez Google Play w aplikacji Insight ze Sklepu Play. Grasz z ikony dodanej z przeglądarki? Zainstaluj tę aplikację. Grasz już w niej? Płatności Google Play działają w niej tylko w Chrome, a ta wersja otwiera grę w domyślnej przeglądarce telefonu ({browser}). Nowa wersja sama otwiera grę w Chrome: zaktualizuj aplikację w Sklepie Play i uruchom grę ponownie.', { browser })
    : t('Punkty Systemu kupisz przez Google Play w aplikacji Insight ze Sklepu Play. Grasz z ikony dodanej z przeglądarki? Zainstaluj tę aplikację. Grasz już w niej? Zaktualizuj ją, Sklep Play oraz Chrome i uruchom grę ponownie.');
}

export function mountShop(container, { params }) {
  if (params.tab === 'punkty') return mountShopPoints(container);
  // The part of the address, or the first one there is (render).
  let tab = [LIMITED, LOWERED, ...TABS].find((each) => each.id === params.tab) ?? null;
  // The Skórki's side tapped, none till a tap: a new visit, or another part,
  // starts with the two pictures alone.
  let side = null;
  let picker = null;
  // [Epickie skórki]
  // The epic skin on its tile, and the same on its card in the window.
  const epicOnTile = epicShows();
  const epicOnCard = epicShows();
  // [/Epickie skórki]
  // [Autorski Wgląd]
  const door = insightDoor();
  // [/Autorski Wgląd]
  if (paymentsOpen === null) {
    // Through Google Play only in the app from the Sklep Play (867 A): a
    // browser has nothing to buy with there (play-billing.js); on Stripe's
    // page only in a browser, never in that app (1589 B).
    call('GET', '/api/payments')
      .then(
        async (shop) => {
          if (inIosApp()) return offersStore() ? 'open' : 'none';
          const play = shop.provider === 'google-play' ? (await playBilling()) !== null : Boolean(shop.provider);
          if (play || (Boolean(shop.web) && (await webPurchaseHere()))) return 'open';
          if (shop.provider !== 'google-play' || !inPlayApp()) return 'none';
          return openedBy() === 'app' ? 'play-silent' : 'play-unsure';
        },
        () => 'none',
      )
      .then((open) => {
        paymentsOpen = open;
        if (open !== 'none' && container.isConnected) render();
      });
  }

  function render() {
    const character = state.character;
    const { items, texts } = state.content.cosmetics;
    // The looks of evolution (the server's formLooksView), none before the
    // first evolution.
    const looks = character.formLooks ?? [];
    // The parts with something for the character: Skórki for a class with an
    // outfit, or with looks of evolution; Rozszerzenia for every one.
    const tabs = TABS.filter((each) => each.kind === 'space' || (each.kind === 'outfit' && looks.length > 0) || items.some((item) => item.kind === each.kind && inShop(item, character)));
    const limited = limitedItems(character);
    const lowered = loweredItems(character);
    if (lowered.length > 0) tabs.unshift(LOWERED);
    if (limited.length > 0) tabs.unshift(LIMITED);
    if (!tabs.includes(tab)) [tab] = tabs;
    // The two over the others hold goods of every kind.
    const all = tab === LIMITED ? limited : tab === LOWERED ? lowered : null;
    if (all) goodsSeen(all);
    const pets = tab.kind === 'pet' && ownPets(character).length > 0;
    const sold = all ?? items.filter((item) => item.kind === tab.kind && inShop(item, character) && !(pets && character.cosmetics.owned.includes(item.id)));
    if (pets) {
      picker ??= petPicker();
      picker.render();
    }
    // In the Skórki, „Darmowe” (the looks of evolution) and „Płatne” (the
    // outfits), each while it has something.
    const skins = tab.kind === 'outfit';
    // [Epickie skórki]
    if (skins) sold.sort(epicFirst);
    // [/Epickie skórki]
    const open = { free: looks.length > 0, paid: sold.length > 0 };
    if (side && !open[side]) side = null;
    fill(
      container,
      shopHeading(),
      h(
        'p',
        { class: 'shop-points' },
        icon(SYSTEM_POINTS_ICON, { size: 20 }),
        h('span', { text: t('Punkty Systemu:') }),
        h('strong', { text: formatNumber(character.systemPoints) }),
        howButton({ label: t('Sklep Systemu'), rules: texts.rules }),
      ),
      paymentsOpen === 'open' && h('a', { class: 'button button--system shop-buy-points', href: '#/sklep/punkty' }, icon(SYSTEM_POINTS_ICON, { size: 18 }), h('span', { text: t('Kup Punkty Systemu') })),
      // Google Play's rules: in the app no word of another way of paying.
      (paymentsOpen === 'play-silent' || paymentsOpen === 'play-unsure') && h('p', { class: 'shop-points-note', text: playNote(paymentsOpen) }),
      // [Autorski Wgląd]
      door,
      // [/Autorski Wgląd]
      h('div', { class: 'shop-sections' }, topRow(limited, lowered), partsRow(tabs.filter((each) => each !== LIMITED && each !== LOWERED), items, character)),
      tab.kind === 'frame' && hasNameColors(character) && nameColorRow(character),
      skins && sidesRow(looks, sold, character),
      pets && picker.element,
      pets && sold.length > 0 && h('h2', { class: 'shop-more', text: t('Do kupienia') }),
      (!skins || side) &&
        h(
          'ul',
          { class: 'shop-goods' },
          tab.kind === 'space'
            ? spaceOffers(character).map(spaceTile)
            : side === 'free'
              ? looks.map((look) => formTile(look, character))
              : (tab.kind === 'campStyle' ? campStyles(character) : sold).map((item) => itemTile(item, character)),
        ),
    );
    if (opened?.list.isConnected) fill(opened.list, opened.draw(character));
  }

  // The good whose card is in the window, drawn anew with the page: "Załóż" becomes
  // "Zdejmij" in its place.
  let opened = null;
  function openCard(draw) {
    opened = { list: h('ul', { class: 'shop-items shop-items--one' }, draw(state.character)), draw };
    openSheet(opened.list);
  }

  // The shop's name; opened from a queue, with „Powrót” to it.
  const fromQueue = Boolean(history.state?.[SHOP_VIEW]);
  const shopHeading = () =>
    fromQueue
      ? h(
          'div',
          { class: 'page-heading page-heading--back' },
          h('div', { class: 'page-heading-text' }, h('h1', { class: 'page-title', tabindex: '-1', text: t('Sklep Systemu') })),
          h('button', { type: 'button', class: 'button button--system back-button', onClick: () => leaveView(HOME, 1, SHOP_VIEW) }, icon('back', { size: 20 }), t('Powrót')),
        )
      : pageHeading(t('Sklep Systemu'));

  // The part changes here; the address keeps it for a reload, the first
  // one's without its name. The Skórki open again with their two pictures
  // alone.
  function openTab(each) {
    tab = each;
    side = null;
    const first = limitedItems(state.character).length > 0 ? LIMITED : loweredItems(state.character).length > 0 ? LOWERED : TABS[0];
    history.replaceState(history.state, '', each === first ? HOME : `${HOME}/${each.id}`);
    render();
  }
  // „Limitowane” and „Przecenione” over the other parts, each as a picture while it has
  // something, with a dot while some of it is new to the player.
  function topRow(limited, lowered) {
    const parts = [
      limited.length > 0 && { id: LIMITED.id, name: t(LIMITED.name), art: 'shop-limited', count: limited.length, dot: limitedNews() ? t('nowe przedmioty') : null },
      lowered.length > 0 && { id: LOWERED.id, name: t(LOWERED.name), art: 'shop-lowered', count: lowered.length, dot: loweredNews() ? t('nowe obniżki') : null },
    ].filter(Boolean);
    return parts.length > 0 && partRow(parts, { open: tab.id, label: t('Działy Sklepu Systemu'), onPick: (id) => openTab(id === LIMITED.id ? LIMITED : LOWERED) });
  }

  // The other parts, a pocket each with how many goods it has for the character.
  function partsRow(parts, items, character) {
    const countOf = ({ kind }) => {
      if (kind === 'space') return spaceOffers(character).length;
      if (kind === 'campStyle') return campStyles(character).length;
      const sold = items.filter((item) => item.kind === kind && inShop(item, character)).length;
      return kind === 'outfit' ? sold + (character.formLooks ?? []).length : sold;
    };
    return pocketRow({
      pockets: parts.map((each) => {
        const count = formatNumber(countOf(each));
        return { id: each.id, name: t(each.name), art: () => shopArt(each.kind), count, words: count };
      }),
      chosen: tab.id,
      label: t('Działy Sklepu Systemu'),
      look: 'shop-pockets',
      named: true,
      onPick: (id) => openTab(TABS.find((each) => each.id === id)),
    });
  }

  // „Darmowe” and „Płatne” as the character itself: in its form's look and in the first
  // outfit there is; a tap shows its tiles, the other one's in their place. One with nothing
  // for the character says why (1412).
  function sidesRow(looks, sold, character) {
    const { background, aura, pet } = character.cosmetics;
    const own = characterLook(character);
    const has = { free: looks, paid: sold };
    const worn = { free: null, paid: sold[0]?.id ?? null };
    return partRow(
      SIDES.map(({ id, name, none }) => ({
        id,
        name: t(name),
        figure: () => portraitBox({ ...own, outfit: worn[id] }, { frame: null, background, aura, pet }, 'part-row-figure', WHOLE_FIGURE),
        count: has[id].length,
        off: has[id].length > 0 ? null : t(none),
      })),
      {
        open: side,
        label: t('Skórki darmowe i płatne'),
        onPick: (id) => {
          side = id;
          render();
        },
      },
    );
  }

  // A good's tile: how it looks (`art`), its name with its `tag` beside it, until when it is
  // sold, and its price, or that the character has it or wears it. A tap opens its card.
  function tileOf({ id, art, name, tag = null, wide = false, until = null, price, owned, worn }, open) {
    const have = worn ? t('W użyciu') : owned ? t('Masz') : null;
    return h(
      'li',
      { class: wide ? 'shop-goods-wide' : null },
      h(
        'button',
        { type: 'button', class: `shop-good${worn ? ' shop-good--worn' : ''}`, 'data-good': id ?? 'plain', onClick: open },
        h('span', { class: 'shop-good-art' }, art),
        h('span', { class: 'shop-good-name' }, name, tag && [' ', tag]),
        until,
        have ? h('span', { class: 'shop-good-state' }, icon('check', { size: 14 }), have) : h('span', { class: 'shop-price' }, icon(SYSTEM_POINTS_ICON, { size: 15 }), price),
      ),
    );
  }

  function itemTile(item, character) {
    // (The camp's own look has no id.)
    const owned = item.id === null || character.cosmetics.owned.includes(item.id);
    const sale = owned ? null : saleOf(item.id);
    return tileOf(
      {
        id: item.id,
        // [Epickie skórki]
        ...(item.living && { tag: epicTag(), wide: true }),
        // [/Epickie skórki]
        art: preview(item, character, 'tile'),
        name: item.name,
        until: item.id !== null && limitedLabel(item, owned),
        price: [priceWas(sale), h('span', { text: t('{price} PS', { price: formatNumber(priceOf(item)) }) }), priceLowest(sale, 'span')],
        owned,
        worn: (character.cosmetics[item.kind] ?? null) === item.id,
      },
      () => openCard((now) => (item.kind === 'campStyle' ? campStyleCard(item, now) : card(item, now))),
    );
  }

  const formTile = (look, character) =>
    tileOf({ id: look.id, art: formPicture(look, character), name: look.name, owned: true, worn: formWorn(look, character) }, () => openCard((now) => formCard(look, now)));

  const spaceTile = (offer) =>
    tileOf(
      {
        id: offer.kind,
        art: h('img', { src: `/${offer.art}`, alt: '', width: 32, height: 32, class: 'sprite shop-good-icon' }),
        name: offer.name,
        price: h('span', { text: t('{price} PS', { price: formatNumber(offer.price) }) }),
        owned: offer.has,
        worn: false,
      },
      () => openSpace(offer.kind),
    );
  // (Bought in steps, the Profesje's queue has another offer after each.)
  const openSpace = (kind) => openCard((now) => spaceOffers(now).filter((offer) => offer.kind === kind).map((offer) => spaceCard(offer, now)));

  // A Rozszerzenie (space-offers.js): the places now and after it, or as
  // bought, and for the Profesje's queue how many hours ahead it goes; the
  // steps after the next one said under it.
  function spaceCard(offer, character) {
    const short = offer.price - character.systemPoints;
    const change = (from, to) => h('span', { class: 'shop-space-change' }, `${from} → `, h('strong', { text: to }));
    const line = (label, value, ...more) => h('p', { class: 'shop-space-count' }, h('span', { text: `${label}: ` }), value, more);
    const { hours, later } = offer;
    return h(
      'li',
      { class: ['card', 'shop-item', 'shop-item--space', offer.has && 'shop-item--worn'].filter(Boolean).join(' '), 'data-space': offer.kind },
      h('div', { class: 'shop-space-art', 'aria-hidden': 'true' }, h('img', { src: `/${offer.art}`, alt: '', width: 32, height: 32, class: 'sprite' })),
      h(
        'div',
        { class: 'shop-item-text' },
        h('h2', { class: 'shop-item-name' }, offer.name, offer.has && [' ', h('span', { class: 'chip chip--success', text: t('Kupione') })]),
        h('p', { class: 'muted', text: offer.description }),
        offer.has ? line(offer.label, h('strong', { text: offer.words(offer.to) }), ' ', h('span', { class: 'muted', text: offer.owner })) : line(offer.label, change(formatNumber(offer.from), offer.words(offer.to))),
        hours && line(t('Łączny czas'), offer.has ? h('strong', { text: t('{hours} h', { hours: hours.to }) }) : change(hours.from, t('{hours} h', { hours: hours.to }))),
        !offer.has && h('p', { class: 'shop-price' }, icon(SYSTEM_POINTS_ICON, { size: 16 }), systemPoints(offer.price)),
        !offer.has &&
          h('button', {
            type: 'button',
            class: 'button button--system button--small',
            text: short > 0 ? t('Brakuje {count} PS', { count: formatNumber(short) }) : t('Kup ({price} PS)', { price: formatNumber(offer.price) }),
            disabled: short > 0,
            onClick: (event) => buySpace(event.currentTarget, offer),
          }),
        later && h('p', { class: 'muted small', text: t('Potem możesz dokupić miejsca do {places} zleceń i {hours} h, za kolejne {price}.', { places: later.places, hours: later.hours, price: formatNumber(later.price) }) }),
      ),
    );
  }

  // "Kup" asks first, as for a cosmetic: the chest's stays with the
  // account, the others with the character. The Profesje's queue is bought
  // in steps, so its name says which one.
  async function buySpace(button, offer) {
    const name = offer.kind === 'places' ? `${offer.name} (${offer.words(offer.to)})` : offer.name;
    const words = { name, price: systemPoints(offer.price) };
    const sure = await confirmAction({
      title: t('Kupić rozszerzenie?'),
      text:
        offer.kind === 'chest'
          ? t('{name} za {price}. Rozszerzenie zostanie na tym koncie na stałe, dla wszystkich jego postaci.', words)
          : t('{name} za {price}. Rozszerzenie zostanie przy tej postaci na stałe.', words),
      confirmLabel: t('Kup'),
    });
    if (!sure) return;
    await withButton(button, async () => {
      await call('POST', ...offer.buy);
      toast(t('Kupiono: {name}.', { name }));
    });
  }

  function card(item, character) {
    const { cosmetics } = character;
    const owned = cosmetics.owned.includes(item.id);
    const worn = cosmetics[item.kind] === item.id;
    return h(
      'li',
      {
        class: [
          'card',
          'shop-item',
          item.kind === 'mountSkin' && 'shop-item--mount',
          worn && 'shop-item--worn',
          // [Epickie skórki]
          item.living && 'shop-item--epic',
          // [/Epickie skórki]
        ]
          .filter(Boolean)
          .join(' '),
      },
      preview(item, character),
      h(
        'div',
        { class: 'shop-item-text' },
        h('h2', { class: 'shop-item-name' }, item.name, worn && [' ', h('span', { class: 'chip chip--success', text: t('W użyciu') })]),
        // [Epickie skórki]
        item.living && epicTag(),
        // [/Epickie skórki]
        limitedLabel(item, owned),
        h('p', { class: 'muted', text: item.description }),
        item.kind === 'frame' && nameInFrame(item),
        !owned && h('p', { class: 'shop-price' }, icon(SYSTEM_POINTS_ICON, { size: 16 }), priceWas(saleOf(item.id)), priceNow(saleOf(item.id)) ?? h('span', { class: 'shop-price-full', text: systemPoints(priceOf(item)) }), priceCut(saleOf(item.id))),
        !owned && priceLowest(saleOf(item.id)),
        action(item, character, { owned, worn }),
      ),
    );
  }

  // A look of evolution: the character in it, on its portrait with the
  // frame, the background, the aura and the pet it wears, the form's name
  // (its class's, before the first evolution) and when it came, and
  // "Załóż", or "Zdejmij" while worn, which goes back to the current form's
  // look; that one, worn while no other is, has nothing to take off.
  function formCard(look, character) {
    const current = isForm(look, character);
    const worn = formWorn(look, character);
    const when = current ? t('Twoja obecna forma.') : look.level ? t('Ewolucja na {level}. poziomie klasy.', { level: look.level }) : t('Wygląd sprzed pierwszej ewolucji.');
    return h(
      'li',
      { class: ['card', 'shop-item', worn && 'shop-item--worn'].filter(Boolean).join(' '), 'data-form': look.id },
      formPicture(look, character),
      h(
        'div',
        { class: 'shop-item-text' },
        h('h2', { class: 'shop-item-name' }, look.name, worn && [' ', h('span', { class: 'chip chip--success', text: t('W użyciu') })]),
        h('p', { class: 'muted', text: when }),
        !(worn && current) &&
          h('button', {
            type: 'button',
            class: `button button--small ${worn ? 'button--world' : 'button--system'}`,
            text: worn ? t('Zdejmij') : t('Załóż'),
            onClick: (event) => withButton(event.currentTarget, () => wearForm(look, worn ? null : look.id)),
          }),
      ),
    );
  }

  const isForm = (look, character) => look.id === (character.evolution?.current?.id ?? null);
  const formWorn = (look, character) => (isForm(look, character) ? !character.cosmetics.outfit && !character.cosmetics.form : character.cosmetics.form === look.id);
  function formPicture(look, character) {
    const { frame, background, aura, pet } = character.cosmetics;
    return portraitBox({ ...characterLook(character), evolution: formShown({ classId: character.classId, form: look.id }), outfit: null }, { frame, background, aura, pet }, 'shop-preview', WHOLE_FIGURE);
  }

  async function wearForm(look, id) {
    await call('POST', '/api/cosmetics/wear', { kind: 'form', id });
    toast(id ? t('Założono: {name}.', { name: look.name }) : t('Zdjęto: {name}.', { name: look.name }));
  }

  // The item on the character's own portrait, with the frame, the
  // background, the aura and the pet it wears besides; a trail behind the
  // character on the path; the mount's look as its picture, or none while it
  // has none; a piece of the camp in a look of the whole of it. On its
  // tile, or on its card.
  function preview(item, character, place = 'card') {
    // [Epickie skórki]
    if (item.living) return (place === 'tile' ? epicOnTile : epicOnCard)(item, character);
    // [/Epickie skórki]
    if (item.kind === 'campStyle') return h('img', { src: stylePicture(item.look), alt: '', width: 96, height: 144, decoding: 'async', draggable: 'false' });
    if (item.kind === 'mountSkin') return mountArt(item.art);
    if (item.kind === 'trail') return trailPreview(item, character);
    const { frame, background, aura, pet } = character.cosmetics;
    // An outfit on the character itself, in its skin tone.
    if (item.kind === 'outfit') return portraitBox({ ...characterLook(character), outfit: item.id }, { frame, background, aura, pet }, 'shop-preview', WHOLE_FIGURE);
    return portraitBox(characterLook(character), { frame, background, aura, pet, [item.kind]: item.id }, 'shop-preview');
  }

  // A trail as the Walka scene shows it: the character on a bit of the path,
  // still, with its footprints glowing behind it, fainter the further.
  function trailPreview(item, character) {
    const look = characterLook(character);
    const sheet = walkerSheet(look.classId, look.appearance, look.skin, look.evolution, look.outfit);
    const box = h('div', { class: 'shop-trail', 'aria-hidden': 'true' });
    box.style.setProperty('--trail', item.trail.color);
    box.style.setProperty('--path', `url("/${state.content.animations.walk.path}")`);
    // Its kind (#432): the smoke of the Cieniste ślady, or two bands of a
    // ribbon along the ground (trail-bands.js), the further fainter.
    if (isBand(item.trail.style)) {
      for (let index = 0; index < 2; index += 1) {
        const print = h('span', { class: 'shop-trail-step shop-trail-step--band' }, bandPrint(item.trail.style, index));
        print.style.left = `calc(50% - ${48 * (index + 1) - 4}px)`;
        print.style.opacity = String(1 - index * 0.35);
        box.append(print);
      }
    }
    const style = item.trail.style && item.trail.style !== 'glow' ? ` shop-trail-step--${item.trail.style}` : '';
    for (let index = 0; index < (isBand(item.trail.style) ? 0 : 4); index += 1) {
      const print = h('span', { class: `shop-trail-step${style}${index % 2 ? ' shop-trail-step--far' : ''}` });
      print.style.left = `${46 - index * 12}%`;
      print.style.opacity = String(1 - index * 0.22);
      box.append(print);
    }
    const walker = sheet && h('span', { class: 'shop-trail-walker', style: { backgroundImage: `url("/${sheet}")` } });
    // [Epickie skórki]
    if (walker && livingMap('walkers', look.appearance, look.outfit)) evenFrame(walker, state.content.animations.walk.walker, 96);
    // [/Epickie skórki]
    if (walker) box.append(walker);
    return box;
  }

  // "Kup" for its price, or what is missing; "Załóż" and "Zdejmij" once owned. An
  // outfit made for a line of evolution the character has left since stays its
  // own, and is put on again in that line alone (the author, 2.01.2027).
  function action(item, character, { owned, worn }) {
    if (owned && !ofLine(item, character)) return h('p', { class: 'muted small', text: t('Należy do Twojej postaci, ale założysz ją tylko w linii ewolucji, dla której powstała.') });
    if (owned) {
      return h('button', {
        type: 'button',
        class: `button button--small ${worn ? 'button--world' : 'button--system'}`,
        text: worn ? t('Zdejmij') : t('Załóż'),
        onClick: (event) => withButton(event.currentTarget, () => wear(item, worn ? null : item.id)),
      });
    }
    const noMount = item.kind === 'mountSkin' && !character.mount;
    const price = priceOf(item);
    const short = price - character.systemPoints;
    return h('button', {
      type: 'button',
      class: 'button button--system button--small',
      text: noMount
        ? t('Najpierw kup wierzchowca w Stajni')
        : short > 0
          ? t('Brakuje {count} PS', { count: formatNumber(short) })
          : t('Kup ({price} PS)', { price: formatNumber(price) }),
      disabled: noMount || short > 0,
      onClick: (event) => buy(event.currentTarget, item),
    });
  }

  async function buy(button, item) {
    const price = priceOf(item);
    const sure = await confirmAction({
      title: t('Kupić przedmiot?'),
      text: item.line
        ? t('{name} za {price}. Skórka zostanie przy tej postaci na stałe, ale założysz ją tylko w tej linii ewolucji.', { name: item.name, price: systemPoints(price) })
        : t('{name} za {price}. Przedmiot zostanie przy tej postaci na stałe.', { name: item.name, price: systemPoints(price) }),
      confirmLabel: t('Kup'),
    });
    if (!sure) return;
    await withButton(button, async () => {
      await buyAt(item.id, price);
      if (item.kind === 'pet') {
        // Its tile is gone from under the thumb: it waits at the top.
        toast(t('Kupiono: {name}. Wybierz, czy idzie na wyprawę.', { name: item.name }));
        picker?.element.scrollIntoView({ block: 'start', behavior: motionOn() ? 'smooth' : 'auto' });
        return;
      }
      toast(t('Kupiono: {name}.', { name: item.name }));
      // The question stood in the window: the card is there again, with "Załóż".
      if (container.isConnected) openCard((now) => card(item, now));
    });
  }

  async function wear(item, id) {
    await call('POST', '/api/cosmetics/wear', { kind: item.kind, id });
    toast(id ? t('Założono: {name}.', { name: item.name }) : t('Zdjęto: {name}.', { name: item.name }));
  }

  render();
  // Opened from a queue (space-offers.js): the card of what lengthens it, at once.
  if (tab.kind === 'space' && spaceOffers(state.character).some((offer) => offer.kind === params.card)) openSpace(params.card);
  return { update: render };
}
