// The Wymiana with another player's character (src/server/trades.js),
// proposed on its sheet (profile.js) or in a row of the Znajomi while both
// players are online, at home or away (the bags stay at hand on an
// exploration and at a profession's work). The other accepts the
// proposal, both put their offers together (gold, items, herbs, potions,
// materials, parts, the minerals of Górnictwo and the camp's resources), and the
// first confirmation freezes both: the other side then only accepts the
// trade, when all of it moves at once, or rejects it. Each confirmation asks
// first, with what goes and what comes. While the screen is open and the page is in front, it asks
// for the trade every two seconds. A proposal to this character opens a
// sheet wherever the player is, once nothing else is on the screen
// (offerTrade), and waits in the Społeczność too (tradeBanner).

import { goldArt, herbSprite, mineralSprite, pantrySprite, potionSprite, resourceArt, scrollArt } from '../art.js';
import { cardFace, cardThumb } from '../cards.js';
import { liveTrade, tradeSeen } from '../chat-news.js';
import { materialIcon, piecesPicker } from '../craft-table.js';
import { fill, h, icon } from '../dom.js';
import { formatCompact, formatCountdown, formatNumber, formatPocket } from '../format.js';
import { t } from '../i18n.js';
import { narratorIdle } from '../narrator.js';
import { playSound } from '../sound.js';
import { call, serverNow, state, walletEntries } from '../state.js';
import { thingFacts } from '../thing-card.js';
import { closeSheet, confirmAction, openSheet, pageHeading, toast, withButton } from '../ui.js';
import { bagItemTile, bagSortRow, classFits, itemDetails, itemTitle, levelLocked, levelLockText, materialTitle, sortedTiles, waitBadge } from './character.js';

const HASH = '#/wymiana';
const EVERY_MS = 2000;
const LIVE = ['proposed', 'open', 'locked'];

// The trade the screen follows, to show how it ended too; the screen's own
// restart while it is open; and the live trade it shows, which no sheet
// asks about then.
let followed = null;
let restart = null;
let onScreen = null;

function follow(trade) {
  followed = trade.id;
  tradeSeen(trade);
  if (location.hash === HASH && restart) restart();
  else location.hash = HASH;
}

// "Wymiana" on a character's sheet or in the Znajomi: the proposal goes,
// and the trade's screen opens with it. Why it cannot shows in a toast
// (withButton).
export async function proposeTrade(person) {
  const { trade } = await call('POST', '/api/trade/propose', { id: person.id });
  closeSheet();
  follow(trade);
}

async function answer(id, accept) {
  const { trade } = await call('POST', '/api/trade/answer', { id, accept });
  if (accept) follow(trade);
  else {
    tradeSeen(trade);
    toast(t('Propozycja odrzucona.'));
  }
  return trade;
}

const button = (label, kind, run, { disabled = false } = {}) =>
  h('button', { type: 'button', class: `button button--${kind}`, text: label, disabled, onClick: (event) => withButton(event.currentTarget, run) });

// The proposals asked about in a sheet already.
const asked = new Set();

// A proposal to this character, in a sheet over whatever the player does,
// once the narrator (where the character has one) and other sheets are done.
// The app asks every second.
export function offerTrade() {
  const trade = liveTrade();
  if (!trade || trade.state !== 'proposed' || trade.proposer || asked.has(trade.id) || onScreen === trade.id) return;
  if ((state.character?.tutorial !== null && !narratorIdle()) || document.querySelector('dialog[open]')) return;
  asked.add(trade.id);
  const reply = (accept) => async () => {
    try {
      await answer(trade.id, accept);
    } finally {
      closeSheet();
    }
  };
  openSheet(
    h('h2', { class: 'sheet-title trade-sheet-title' }, icon('swap', { size: 22 }), t('Propozycja wymiany')),
    h('p', { class: 'sheet-text', text: t('{name} proponuje Ci wymianę.', { name: trade.other }) }),
    h('p', { class: 'muted', text: t('Bez odpowiedzi propozycja przepadnie po {minutes} min.', { minutes: Math.round(state.content.community.trade.proposalSeconds / 60) }) }),
    h('div', { class: 'sheet-actions' }, button(t('Odrzuć'), 'world', reply(false)), button(t('Przyjmij'), 'system', reply(true))),
  );
}

// The trade in the Społeczność, over its parts: a proposal to answer, or
// the way back to a trade going on. Null without one.
export function tradeBanner() {
  const trade = liveTrade();
  if (!trade) return null;
  const open = () => h('a', { class: 'button button--system button--small', href: HASH, onClick: () => (followed = trade.id), text: t('Otwórz') });
  const parts =
    trade.state === 'proposed' && !trade.proposer
      ? [
          h('p', { text: t('{name} proponuje Ci wymianę.', { name: trade.other }) }),
          h('div', { class: 'trade-banner-actions' }, button(t('Odrzuć'), 'world', () => answer(trade.id, false)), button(t('Przyjmij'), 'system', () => answer(trade.id, true))),
        ]
      : [
          h('p', { text: trade.state === 'proposed' ? t('Czekasz, aż {name} przyjmie wymianę.', { name: trade.other }) : t('Trwa wymiana z postacią {name}.', { name: trade.other }) }),
          open(),
        ];
  return h('section', { class: 'card trade-banner', 'aria-label': t('Wymiana') }, icon('swap', { size: 22, className: 'trade-banner-icon' }), parts);
}

// The kinds of an offer's stacks, each marked on them by its name.
const STACK_KINDS = ['herb', 'potion', 'material', 'part', 'mineral', 'resource', 'pantry', 'scroll'];

// The herbs, potions, materials, parts, minerals and camp resources of an
// offer, each with its name.
const stacksOf = (offer) => [
  ...offer.herbs.map((stack) => ({ ...stack, herb: true })),
  ...offer.potions.map((stack) => ({ ...stack, potion: true })),
  ...(offer.materials ?? []).map((stack) => ({ ...stack, name: materialTitle(stack), material: true })),
  // The Stół rozbiórki's parts (the author, 2.12.2026).
  ...(offer.parts ?? []).map((stack) => ({ ...stack, part: true })),
  ...(offer.minerals ?? []).map((stack) => ({ ...stack, mineral: true })),
  ...(offer.resources ?? []).map((stack) => ({ ...stack, resource: true })),
  // The Spiżarnia's fish, crops and dishes (the author, 18.11.2026).
  ...(offer.pantry ?? []).map((stack) => ({ ...stack, pantry: true })),
  // The scrolls (1061).
  ...(offer.scrolls ?? []).map((stack) => ({ ...stack, scroll: true })),
  // Talia Systemu's cards (DECISIONS.md, "Karty Talii: Skrzynia Konta,
  // Targowisko i Wymiana"), each with its face for its small picture.
  ...(offer.cards ?? []).map((card) => ({ ...card, name: card.cardName, card: true })),
];

// What an offer holds, in words: "120 złota, Amulet Dębu, Żywokost ×5".
function offerText(offer) {
  const parts = [
    offer.gold > 0 && t('{gold} złota', { gold: formatNumber(offer.gold) }),
    ...offer.items.map(itemTitle),
    ...stacksOf(offer).map((stack) => `${stack.name} ×${formatNumber(stack.count)}`),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : t('nic');
}

const isEmpty = (offer) => offer.gold === 0 && offer.items.length === 0 && stacksOf(offer).length === 0;

export function mountTrade(container, { backHash }) {
  let view = null;
  let seen = '';
  let gone = false;
  let asking = false;
  let timer = null;
  const countdown = h('p', { class: 'muted trade-countdown' });
  const body = h('div', { class: 'trade' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  fill(container, pageHeading(t('Wymiana')), body);

  async function refresh() {
    if (gone || asking || document.hidden) return;
    asking = true;
    try {
      let { trade } = await call('GET', view ? `/api/trade?id=${view.id}` : '/api/trade');
      if (!trade && !view && followed) ({ trade } = await call('GET', `/api/trade?id=${followed}`));
      show(trade);
    } catch (error) {
      if (!view && !gone) fill(body, h('p', { class: 'chat-error', role: 'status', text: error.message }));
    } finally {
      asking = false;
    }
  }

  function start() {
    view = null;
    seen = '';
    clearInterval(timer);
    timer = setInterval(refresh, EVERY_MS);
    refresh();
  }

  // `own`: the answer to this player's confirmation, which brings the
  // character with what it got.
  function show(next, own = false) {
    if (gone) return;
    const was = view;
    view = next;
    tradeSeen(view);
    const live = Boolean(view) && LIVE.includes(view.state);
    onScreen = live ? view.id : null;
    if (!live) clearInterval(timer);
    if (view?.state === 'done' && was && was.state !== 'done') {
      playSound('collect');
      if (!own) {
        toast(t('Wymiana zakończona.'));
        call('GET', '/api/character').catch(() => {});
      }
    }
    const text = JSON.stringify(view);
    if (text === seen) return;
    seen = text;
    // The offer being put together stays as the player left it while the
    // trade is open; the other's changes show once it is saved or left.
    if (editing && view?.state === 'open') return;
    editing = null;
    render();
  }

  // An action on the trade: on a refusal its words, and the trade as it is
  // now.
  const act = (run) => async () => {
    try {
      await run();
    } catch (error) {
      toast(error.message);
      refresh();
    }
  };
  const end = act(async () => show((await call('POST', '/api/trade/cancel', { id: view.id })).trade));
  const reply = (accept) => act(async () => show(await answer(view.id, accept)));
  const confirm = act(async () => {
    const final = view.state === 'locked';
    // The offers as the player saw them: changed meanwhile, the server says so.
    const { id, version, mine, theirs, other } = view;
    const offers = { give: offerText(mine), get: offerText(theirs) };
    const sure = await confirmAction({
      title: final ? t('Przyjąć wymianę?') : t('Zatwierdzić wymianę?'),
      text: final
        ? t('Oddasz: {give}. Dostaniesz: {get}.', offers)
        : t('Oddasz: {give}. Dostaniesz: {get}. Potem żadna z ofert już się nie zmieni, a {name} przyjmie wymianę albo ją odrzuci.', { ...offers, name: other.name }),
      confirmLabel: final ? t('Przyjmij') : t('Zatwierdź'),
    });
    if (!sure || gone) return;
    const result = await call('POST', '/api/trade/confirm', { id, version });
    if (result.text) toast(result.text);
    show(result.trade, true);
  });

  function statusText() {
    const name = view.other.name;
    switch (view.state) {
      case 'proposed':
        return view.proposer ? t('Propozycja wysłana. Czekasz, aż {name} ją przyjmie.', { name }) : t('{name} proponuje Ci wymianę.', { name });
      case 'open':
        return t('Dodajcie do ofert, co chcecie dać. Kto pierwszy zatwierdzi wymianę, ten zamrozi obie oferty, a druga strona już tylko ją przyjmie albo odrzuci.');
      case 'locked':
        return view.lockedBy === 'me'
          ? t('Wymiana zatwierdzona. Oferty już się nie zmienią. Czekasz, aż {name} ją przyjmie albo odrzuci.', { name })
          : t('Postać {name} zatwierdziła wymianę. Oferty już się nie zmienią: przyjmij ją albo odrzuć.', { name });
      case 'done':
        return t('Wymiana zakończona. Wszystko jest już w plecakach.');
      case 'rejected':
        return view.proposer ? t('Postać {name} odrzuciła wymianę.', { name }) : t('Wymiana odrzucona.');
      case 'cancelled':
        return t('Wymiana anulowana.');
      default:
        return t('Wymiana przepadła, bo za długo nic się w niej nie działo.');
    }
  }

  // The player's offer while it is put together on the screen (#417), null
  // while the screen shows both offers: the pocket shown, the gold, the
  // items picked and how many of each stack.
  let editing = null;

  function render() {
    if (!view) {
      fill(
        body,
        h('p', { class: 'sheet-text', text: t('Nie trwa żadna wymiana. Zaproponujesz ją w karcie postaci innego gracza albo na liście Znajomych.') }),
        h('a', { class: 'button button--world', href: '#/spolecznosc', text: t('Społeczność') }),
      );
      return;
    }
    if (editing) {
      renderEditor();
      return;
    }
    const live = LIVE.includes(view.state);
    fill(
      body,
      h('p', { class: 'trade-with' }, icon('swap', { size: 18 }), t('Z postacią {name}', { name: view.other.name })),
      h('p', { class: 'trade-status', role: 'status', text: statusText() }),
      view.state === 'proposed' && countdown,
      live && !view.other.online && h('p', { class: 'region-warning', text: t('Gracz {name} nie jest teraz online.', { name: view.other.name }) }),
      ['open', 'locked', 'done'].includes(view.state) && h('div', { class: 'trade-offers' }, offerCard(true), offerCard(false)),
      actions(),
    );
    tick(serverNow());
  }

  // An offer as the bag shows its goods (#417): the gold over a grid of
  // tiles, the items on the glow of their rarity and the stacks with their
  // count; a tap shows what a tile is.
  function offerCard(mine) {
    const offer = mine ? view.mine : view.theirs;
    const stacks = stacksOf(offer);
    const warned = !mine && offer.items.some((item) => itemNotes(item).length > 0);
    return h(
      'section',
      { class: `card ornate trade-offer${mine ? ' trade-offer--mine' : ''}` },
      h('h2', {
        class: 'card-title',
        text: view.state === 'done' ? (mine ? t('Oddano') : t('Otrzymano')) : mine ? t('Twoja oferta') : t('Oferta: {name}', { name: view.other.name }),
      }),
      isEmpty(offer) && h('p', { class: 'muted', text: t('Na razie pusto.') }),
      offer.gold > 0 && h('p', { class: 'trade-gold' }, goldArt(20), t('{gold} złota', { gold: formatNumber(offer.gold) })),
      (offer.items.length > 0 || stacks.length > 0) &&
        h(
          'ul',
          { class: 'bag-grid trade-grid' },
          offer.items.map((item) => h('li', {}, bagItemTile(item, { onClick: () => itemSheet(item, mine) }))),
          stacks.map((stack) => h('li', {}, stackTile(stack, mine))),
        ),
      warned && h('p', { class: 'region-warning trade-note', text: t('Nie każdy przedmiot z tej oferty założysz od razu. Stuknij go, żeby zobaczyć dlaczego.') }),
      // Cards got in a trade: their level, not the Encyklopedia (the
      // author, 19.11.2026), said once under the other's offer.
      !mine && (offer.cards ?? []).length > 0 && view.cards?.texts?.rule && h('p', { class: 'muted trade-note', text: view.cards.texts.rule }),
      mine && view.state === 'open' && h('button', { type: 'button', class: 'button button--world trade-edit', text: isEmpty(offer) ? t('Dodaj do oferty') : t('Zmień ofertę'), onClick: startEditing }),
    );
  }

  // When the character could not wear an item it gets: from its Tier and
  // its own level (the level lock), as every item (src/server/inventory.js).
  function itemNotes(item) {
    const character = state.character;
    return [
      !classFits(item, character) && t('Twoja klasa nie może go używać.'),
      // From its Tier's level of the class on, as every item is.
      character.classLevel < (item.classLevel ?? 1) && t('Założysz go od poziomu klasy {level}.', { level: item.classLevel }),
      // And its own level, for the level lock.
      classFits(item, character) && levelLocked(item, character) && levelLockText(item),
    ].filter(Boolean);
  }

  // An item of an offer, as on its own card; one the character gets says
  // when it can wear it.
  function itemSheet(item, mine) {
    openSheet(
      itemDetails(item),
      !mine && itemNotes(item).map((note) => h('p', { class: 'region-warning trade-note', text: note })),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet })),
    );
  }

  // The picture of a stack of an offer, or of the bag's goods.
  const stackArt = (stack) =>
    stack.card
      ? cardThumb(stack.face)
      : stack.material || stack.part
        ? materialIcon(stack.id, 32)
        : stack.scroll
          ? scrollArt(stack.id, 32)
          : stack.pantry
            ? (pantrySprite(stack.id) ?? icon('fish', { size: 24 }))
            : stack.resource
              ? resourceArt(stack.id, 32)
              : stack.mineral
                ? (mineralSprite(stack.id) ?? icon('ore', { size: 24 }))
                : ((stack.herb ? herbSprite(stack.id) : potionSprite(stack.id)) ?? icon(stack.herb ? 'leaf' : 'flask', { size: 24 }));

  // Herbs, potions, materials, parts, minerals, scrolls, the Spiżarnia's
  // goods, camp resources or cards of an offer: a tile with the count, its
  // name and, for a potion the character could not use yet, from which
  // level of the character, or of Alchemia, it may (1272) under a tap.
  // What a stack gives, on its card and as the character picks how many of it
  // to give (thing-card.js); a card of Talia Systemu shows its face.
  const factsOf = (stack) => (stack.card ? stack.face && h('div', { class: 'chest-card-show' }, cardFace(stack.face)) : thingFacts(STACK_KINDS.find((kind) => stack[kind] === true), stack.id));

  function stackTile(stack, mine) {
    const late = !mine && stack.potion && stack.usable === false;
    return h(
      'button',
      {
        type: 'button',
        class: `slot slot--bag trade-tile${late ? ' trade-tile--late' : ''}`,
        'aria-label': t('{name}, {count} szt.', { name: stack.name, count: formatNumber(stack.count) }),
        onClick: () =>
          openSheet(
            h('div', { class: 'item-head' }, h('span', { class: 'item-art' }, stackArt(stack)), h('div', {}, h('h2', { class: 'item-title', text: stack.name }), h('p', { class: 'item-meta', text: t('{count} szt.', { count: formatNumber(stack.count) }) }))),
            factsOf(stack),
            late && h('p', { class: 'region-warning trade-note', text: t('Tej mikstury użyjesz od {level}. poziomu postaci albo gdy poznasz jej przepis w Alchemii.', { level: stack.level }) }),
            h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet })),
          ),
      },
      stackArt(stack),
      h('span', { class: 'slot-level', text: formatCompact(stack.count) }),
      late && waitBadge({ level: stack.level }),
    );
  }

  // The buttons of a trade going on, in a bar at the bottom of the screen
  // (#417), as the bag's "Zaznacz do sprzedaży".
  function actions() {
    const bar = (...buttons) => h('div', { class: 'sale-bar trade-bar' }, h('div', { class: 'trade-bar-buttons' }, buttons));
    switch (view.state) {
      case 'proposed':
        return view.proposer ? bar(button(t('Cofnij propozycję'), 'world', end)) : bar(button(t('Odrzuć'), 'world', reply(false)), button(t('Przyjmij'), 'system', reply(true)));
      case 'open':
        return bar(button(t('Odrzuć wymianę'), 'world', end), button(t('Zatwierdź wymianę'), 'system', confirm, { disabled: isEmpty(view.mine) && isEmpty(view.theirs) }));
      case 'locked':
        return bar(button(t('Odrzuć wymianę'), 'world', end), view.lockedBy === 'them' && button(t('Przyjmij wymianę'), 'system', confirm));
      default:
        return h('div', { class: 'sheet-actions' }, h('a', { class: 'button button--world', href: backHash ?? '#/spolecznosc', text: t('Wróć') }));
    }
  }

  // A stack of an offer as the editor counts it: its pocket and its id.
  const stackKey = (stack) =>
    stack.card
      ? `cards:${stack.kind}:${stack.id}`
      : `${stack.herb ? 'herbs' : stack.potion ? 'potions' : stack.material ? 'materials' : stack.part ? 'parts' : stack.mineral ? 'minerals' : stack.resource ? 'resources' : stack.pantry ? 'pantry' : 'scrolls'}:${stack.id}`;

  // "Dodaj do oferty" or "Zmień ofertę": the offer as saved, to change on
  // the screen itself (#417), not in a sheet over it. Only with what the
  // character can still give, as its pockets show it: a good used up since
  // the offer was saved, a card a match plays now or an item bound since
  // (put on and taken off) leaves it, and a count comes down to what the
  // character has, so "Zapisz ofertę" never sends what the server refuses
  // with no tile left to take it out (the code review, #370).
  function startEditing() {
    const character = state.character;
    const pockets = pocketsOf();
    const left = new Map(pockets.flatMap((pocket) => (pocket.entries ?? []).filter((entry) => !entry.busy).map((entry) => [entry.key, entry.have])));
    const tradable = new Set((pockets.find((pocket) => pocket.id === 'items')?.items ?? []).map((item) => item.id));
    editing = {
      pocket: 'items',
      gold: Math.min(view.mine.gold, character.gold),
      items: new Set(view.mine.items.map((item) => item.id).filter((id) => tradable.has(id))),
      counts: new Map(
        stacksOf(view.mine).flatMap((stack) => {
          const key = stackKey(stack);
          const most = left.get(key) ?? 0;
          return most > 0 ? [[key, Math.min(stack.count, most)]] : [];
        }),
      ),
    };
    render();
    globalThis.scrollTo?.(0, 0);
  }

  // What the character could give, in the bag's pockets (1878 A): its items
  // (not those worn, nor those bound to the account), and each kind of its
  // goods with the picture and the count of each.
  function pocketsOf() {
    const character = state.character;
    const of = (pocket, entries, extra = {}) =>
      entries.map((entry) => ({ ...extra, ...entry, key: `${pocket}:${entry.id}`, have: entry.count }));
    const stores = walletEntries(character)
      .filter((entry) => entry.id !== 'gold' && entry.amount > 0)
      .map((entry) => ({ id: entry.id, name: entry.name, count: entry.amount }));
    const materials = (character.crafting?.materials ?? []).map((material) => ({ id: material.key, name: materialTitle(material), count: material.count }));
    const parts = (character.crafting?.parts ?? []).filter((part) => part.count > 0).map((part) => ({ id: part.id, name: part.name, count: part.count }));
    // Talia Systemu's cards of the collection (the trade's `cards`); a card
    // a match running now plays stays, and says so.
    const cards = (view.cards?.own ?? []).map((entry) => ({ id: `${entry.kind}:${entry.id}`, kind: entry.kind, name: entry.cardName, count: entry.copies, face: entry.face, busy: entry.busy }));
    const goods = [
      ['resources', t('Zasoby obozu'), of('resources', stores, { resource: true })],
      ['materials', t('Materiały'), of('materials', materials, { material: true })],
      ['parts', t('Części'), of('parts', parts, { part: true })],
      ['herbs', t('Zioła'), of('herbs', character.herbs ?? [], { herb: true })],
      ['potions', t('Mikstury'), of('potions', character.potions ?? [], { potion: true })],
      ['minerals', t('Minerały'), of('minerals', character.minerals ?? [], { mineral: true })],
      ['scrolls', t('Zwoje'), of('scrolls', character.scrollGoods ?? [], { scroll: true })],
      ['pantry', t('Spiżarnia'), of('pantry', character.pantry ?? [], { pantry: true })],
      view.cards && ['cards', view.cards.texts?.group ?? t('Karty'), cards.map((entry) => ({ ...entry, card: true, key: `cards:${entry.id}`, have: entry.count, id: entry.id.slice(entry.kind.length + 1) }))],
    ]
      .filter((pocket) => pocket && pocket[2].length > 0)
      // The cards' pocket shows the deck's back, as the Skrzynia Konta does;
      // a card's face is taller than the pocket.
      .map(([id, label, entries]) => ({ id, label, entries, art: () => (id === 'cards' ? h('span', { class: 'trade-cards-back', 'aria-hidden': 'true' }) : stackArt(entries[0])) }));
    const tradable = character.bag.filter((item) => !item.bound);
    return [
      { id: 'items', label: t('Przedmioty'), items: tradable, bound: character.bag.length - tradable.length, art: () => h('img', { src: '/art/icons/space-backpack.png', alt: '', width: 32, height: 32, class: 'sprite sprite--item', draggable: 'false' }) },
      ...goods,
    ];
  }

  // The offer being put together: the gold, the bag's pockets with what is
  // in the offer marked, and a bar at the bottom with what the offer holds,
  // "Anuluj" and "Zapisz ofertę".
  function renderEditor() {
    const character = state.character;
    const pockets = pocketsOf();
    const shown = pockets.find((pocket) => pocket.id === editing.pocket) ?? pockets[0];
    const sum = h('p', { class: 'sale-bar-sum', role: 'status' });
    const showSum = () => {
      sum.textContent = t('Przedmioty: {items} · Inne: {stacks} · Złoto: {gold}', { items: formatNumber(editing.items.size), stacks: formatNumber(editing.counts.size), gold: formatNumber(editing.gold) });
    };
    const goldInput = h('input', {
      type: 'number',
      id: 'trade-gold',
      class: 'trade-number',
      min: '0',
      max: String(character.gold),
      step: '1',
      inputmode: 'numeric',
      value: String(editing.gold),
      onInput: () => {
        const value = Number(goldInput.value);
        editing.gold = Number.isInteger(value) && value >= 0 ? Math.min(value, character.gold) : 0;
        showSum();
      },
    });
    const pocketButton = (pocket) => {
      const chosen = pocket.items ? editing.items.size : pocket.entries.filter((entry) => editing.counts.has(entry.key)).length;
      const have = pocket.items ? pocket.items.length : pocket.entries.reduce((total, entry) => total + entry.have, 0);
      return h(
        'button',
        {
          type: 'button',
          class: 'bag-pocket',
          'aria-pressed': String(pocket === shown),
          'aria-label': `${pocket.label}: ${formatNumber(have)}`,
          onClick: () => {
            editing.pocket = pocket.id;
            render();
          },
        },
        h('span', { class: 'bag-pocket-art', 'aria-hidden': 'true' }, pocket.art()),
        h('span', { class: 'bag-pocket-count', text: formatPocket(have) }),
        chosen > 0 && h('span', { class: 'trade-pocket-chosen', 'aria-hidden': 'true' }, icon('check', { size: 10 }), formatNumber(chosen)),
      );
    };
    const save = async () => {
      const gold = goldInput.value.trim() === '' ? 0 : Number(goldInput.value);
      if (!Number.isInteger(gold) || gold < 0 || gold > character.gold) {
        toast(t('{name}: wpisz od 0 do {max}.', { name: t('Złoto'), max: formatNumber(character.gold) }));
        return;
      }
      const group = (pocket) =>
        Object.fromEntries([...editing.counts].filter(([key]) => key.startsWith(`${pocket}:`)).map(([key, count]) => [key.slice(pocket.length + 1), count]));
      const offer = { gold, resources: group('resources'), items: [...editing.items], herbs: group('herbs'), potions: group('potions'), materials: group('materials'), parts: group('parts'), minerals: group('minerals'), pantry: group('pantry'), scrolls: group('scrolls') };
      if (view.cards) {
        offer.cards = group('cards:card');
        offer.effectCards = group('cards:effect-card');
      }
      try {
        const { trade } = await call('POST', '/api/trade/offer', { id: view.id, offer });
        editing = null;
        seen = '';
        show(trade);
      } catch (error) {
        toast(error.message);
        refresh();
      }
    };
    showSum();
    fill(
      body,
      h('div', { class: 'trade-editor-head' }, h('h2', { class: 'section-title', text: t('Twoja oferta') }), h('p', { class: 'muted', text: t('Co dasz postaci {name}? Zapisana oferta od razu pokaże się po drugiej stronie.', { name: view.other.name }) })),
      h(
        'div',
        { class: 'trade-field trade-field--gold' },
        h('span', { class: 'potion-pick-art' }, goldArt(20)),
        h('label', { for: 'trade-gold', class: 'trade-field-label', text: t('Złoto') }),
        goldInput,
        h('span', { class: 'muted trade-field-most', text: t('z {max}', { max: formatNumber(character.gold) }) }),
      ),
      h(
        'section',
        { class: 'bag bag--pack ornate trade-pack', 'aria-label': t('Twoja oferta') },
        h('div', { class: 'bag-pockets', role: 'group', 'aria-label': t('Zawartość plecaka') }, pockets.map(pocketButton)),
        h('p', { class: 'bag-pocket-caption', text: shown.label }),
        shown.items ? itemsPocket(shown) : stacksPocket(shown),
      ),
      h(
        'div',
        { class: 'sale-bar trade-bar' },
        h('div', { class: 'sale-bar-head' }, sum),
        h(
          'div',
          { class: 'trade-bar-buttons' },
          h('button', {
            type: 'button',
            class: 'button button--world',
            text: t('Anuluj'),
            onClick: () => {
              editing = null;
              render();
            },
          }),
          button(t('Zapisz ofertę'), 'system', save),
        ),
      ),
    );
  }

  // The bag's items: a tap puts one in the offer or takes it out, up to the
  // trade's most, as the bag's "Zaznacz do sprzedaży" marks them.
  function itemsPocket(pocket) {
    const { maxItems } = state.content.community.trade;
    if (pocket.items.length === 0 && pocket.bound === 0) return h('p', { class: 'muted', text: t('W plecaku nie ma przedmiotów. Założonych nie wymienisz.') });
    const toggle = (item) => {
      if (editing.items.has(item.id)) editing.items.delete(item.id);
      else if (editing.items.size >= maxItems) {
        toast(t('W jednej wymianie najwyżej {count} przedmiotów.', { count: maxItems }));
        return;
      } else editing.items.add(item.id);
      render();
    };
    return [
      h('p', { class: 'bag-note', text: t('Wybrane: {count} z {max}.', { count: editing.items.size, max: maxItems }) }),
      pocket.bound > 0 && h('p', { class: 'bag-note', text: t('Przedmiotów przypisanych do konta nie wymienisz.') }),
      pocket.items.length > 1 && bagSortRow('items', render),
      h('ul', { class: 'bag-grid salvage-grid trade-picks' }, sortedTiles('items', pocket.items, (item) => h('li', {}, bagItemTile(item, { pick: editing.items.has(item.id), onClick: () => toggle(item) })))),
    ];
  }

  // A pocket of goods: a tap asks how many go in the offer.
  function stacksPocket(pocket) {
    const words = view.cards?.texts ?? {};
    const tile = (entry) => {
      const chosen = editing.counts.get(entry.key) ?? 0;
      return h(
        'button',
        {
          type: 'button',
          class: `slot slot--bag salvage-pick trade-tile${entry.busy ? ' salvage-pick--favorite' : ''}`,
          'aria-pressed': String(chosen > 0),
          'aria-disabled': entry.busy ? 'true' : null,
          'aria-label':
            chosen > 0
              ? t('{name}: w ofercie {count} z {have}', { name: entry.name, count: formatNumber(chosen), have: formatNumber(entry.have) })
              : t('{name}, {count} szt.', { name: entry.name, count: formatNumber(entry.have) }),
          onClick: () => (entry.busy ? toast(words.busy) : pickStack(entry)),
        },
        stackArt(entry),
        h('span', { class: 'slot-level', text: formatCompact(entry.have) }),
        chosen > 0 && h('span', { class: 'trade-tile-chosen', text: `×${formatCompact(chosen)}` }),
        h('span', { class: 'salvage-check', 'aria-hidden': 'true' }, icon('check', { size: 14 })),
      );
    };
    return [
      pocket.id === 'cards' && words.rule && h('p', { class: 'bag-note', text: words.rule }),
      h('ul', { class: 'bag-grid salvage-grid trade-picks' }, pocket.entries.map((entry) => h('li', {}, tile(entry)))),
    ];
  }

  // How many of a stack go in the offer: one to start with, or as many as
  // are in it already, on the slider of the merchants (piecesPicker).
  function pickStack(entry) {
    const current = editing.counts.get(entry.key) ?? 0;
    let count = Math.max(1, Math.min(current, entry.have));
    const pieces = piecesPicker(entry.have, t('Ile sztuk'), (next) => set(next));
    const set = (next) => {
      count = Math.min(entry.have, Math.max(1, next));
      pieces.show(count);
    };
    set(count);
    const done = (next) => () => {
      // The other side confirmed or called off the trade meanwhile (the
      // poll, show): no offer to change any more.
      if (!editing) {
        closeSheet();
        return;
      }
      if (next > 0) editing.counts.set(entry.key, next);
      else editing.counts.delete(entry.key);
      closeSheet();
      render();
    };
    openSheet(
      h('div', { class: 'item-head' }, h('span', { class: 'item-art' }, stackArt(entry)), h('div', {}, h('h2', { class: 'item-title', text: entry.name }), h('p', { class: 'item-meta', text: t('Masz: {count} szt.', { count: formatNumber(entry.have) }) }))),
      factsOf(entry),
      h('p', { class: 'sheet-text', text: t('Ile dasz postaci {name}?', { name: view.other.name }) }),
      pieces.node,
      h(
        'div',
        { class: 'sheet-actions' },
        current > 0
          ? h('button', { type: 'button', class: 'button button--world', text: t('Zabierz z oferty'), onClick: () => done(0)() })
          : h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }),
        h('button', { type: 'button', class: 'button button--system', text: current > 0 ? t('Zmień') : t('Dodaj do oferty'), onClick: () => done(count)() }),
      ),
    );
  }

  // A proposal waits a while for its answer.
  function tick(now) {
    if (view?.state === 'proposed') countdown.textContent = t('Propozycja przepadnie za {time}.', { time: formatCountdown(view.endsAt - now) });
  }

  restart = start;
  start();
  return {
    tick,
    unmount() {
      gone = true;
      clearInterval(timer);
      restart = null;
      onScreen = null;
      if (view && !LIVE.includes(view.state)) followed = null;
    },
  };
}
