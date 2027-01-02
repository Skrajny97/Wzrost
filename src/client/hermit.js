// The Pustelnik's hut on squares (#548; the author, 21.12.2026: „Zbudujmy
// Pustelnika inaczej też - niech będą jego usługi kafelkami jak Walka czy
// Salon Gier. Dwa kafelki - Przestrzeń Rozwoju (w nim kupno Zwoju
// Niepamięci jako kolejny kafelek i zmiana ewolucji jako drugi) oraz drugi
// kafelek - Przestrzeń Czasu (w nim kupno Punktów Czasu […] a drugi kafelek
// to Komora Czasu”). Under Sambor's card two squares, each opening a page a
// view deeper with two squares more, and each of those its own page: the
// Zwój Niepamięci and the change of evolution (before an evolution the
// change of path, which only then there is), the Punkty Czasu and the
// Komora Czasu (time-chamber.js in the engine). The names and words are the
// server's (data/settlement.json, hermit.spaces); screens/settlement.js
// draws the pages as the address names them (#/osada/hermitage/time/chamber).

import { hermitArt, itemSprite, scrollArt, SPRITES, timePointsArt } from './art.js';
import { fill, h, icon } from './dom.js';
import { formatHours, formatMinutes, formatNumber, formatShort } from './format.js';
import { levelPage } from './hermit-level.js';
import { qualityPage, qualityWaits } from './hermit-quality.js';
import { timePointsForm } from './hermit-time.js';
import { t } from './i18n.js';
import { itemIcon } from './icons.js';
import { itemTip } from './item-tip.js';
import { bagItemTile, itemTitle, sortedTiles, sortPlace, upgradeBadge } from './screens/character.js';
import { playSound } from './sound.js';
import { squareDoors } from './square-doors.js';
import { call, serverNow, state } from './state.js';
import { skipControl } from './time.js';
import { closeSheet, confirmAction, openSheet, toast, withButton } from './ui.js';

// The two spaces and the pages each opens, as the address names them.
export const HERMIT_TABS = ['growth', 'time'];
export const HERMIT_PAGES = { growth: ['scroll', 'evolution'], time: ['points', 'chamber', 'quality', 'level'] };

const MINUTE = 60000;

// Whether an item waits in the Komora Czasu with its time up (the dots on
// the Osada's board, on the Przestrzeń Czasu and on the Komora's square).
export const chamberWaits = (hermit, now = serverNow()) => (hermit?.chamber?.items ?? []).some((entry) => entry.until <= now);

// Whether anything waits in the hut, for the dot on the Osada's board: that, or
// a quality drawn that the player has not chosen yet (hermit-quality.js).
export const hermitWaits = (hermit) => chamberWaits(hermit) || qualityWaits(hermit);

// The hut's two squares under Sambor's card; `base` is the hut's address.
export function hermitBoard(hermit, { base, open }) {
  const { spaces } = hermit;
  return squareDoors(
    [
      { id: 'growth', art: 'hermit-growth', name: spaces.growth.name, hash: `${base}/growth` },
      { id: 'time', art: 'hermit-time', name: spaces.time.name, hash: `${base}/time`, dot: chamberWaits(hermit) ? t('przedmiot czeka w Komorze Czasu') : qualityWaits(hermit) ? t('jakość czeka na Twój wybór') : null },
    ],
    { label: t('Usługi Pustelnika'), guide: 'hermit-door', open },
  );
}

// A page's heading: its name, where it lies, and „Powrót” to the page above.
export function hermitHeading(title, where, up, back) {
  return h(
    'div',
    { class: 'page-heading page-heading--back' },
    h('div', { class: 'page-heading-text' }, h('h1', { class: 'page-title', tabindex: '-1', text: title }), h('p', { class: 'page-subtitle', text: where })),
    h('button', { type: 'button', class: 'button button--system back-button', onClick: () => back(up) }, icon('back', { size: 20 }), t('Powrót')),
  );
}

// The page of a space or of one of its squares (`tab`, `sub`), with its
// heading. `load` asks the server for the Osada again after a change;
// `clocks` takes what keeps the Komora's times right every second, and
// `companions` are the hired ones, whose items the Losowanie jakości takes too.
export function hermitPage(hermit, { tab, sub, base, place, open, back, load, clocks, companions }) {
  const { spaces } = hermit;
  const space = spaces[tab];
  // Without the Losowanie jakości its address shows the squares there are.
  if (!sub || (sub === 'quality' && !hermit.quality) || (sub === 'level' && !spaces.level)) {
    return [
      hermitHeading(space.name, place, base, back),
      h('p', { class: 'hermit-lead', text: space.description }),
      tab === 'growth' ? growthDoors(hermit, { base, open }) : timeDoors(hermit, { base, open }),
    ];
  }
  const up = `${base}/${tab}`;
  if (sub === 'scroll') return [hermitHeading(spaces.scroll.name, space.name, up, back), scrollPage(hermit, load)];
  if (sub === 'evolution') {
    const name = hermit.evolution ? spaces.evolution.name : spaces.path.name;
    return [hermitHeading(name, space.name, up, back), evolutionPage(hermit, load)];
  }
  if (sub === 'points') return [hermitHeading(spaces.points.name, space.name, up, back), pointsPage(hermit, load)];
  if (sub === 'quality') return [hermitHeading(spaces.quality.name, space.name, up, back), qualityPage(hermit, { load, companions })];
  if (sub === 'level') return [hermitHeading(spaces.level.name, space.name, up, back), levelPage(hermit, { load })];
  return [hermitHeading(spaces.chamber.name, space.name, up, back), chamberPage(hermit, { load, clocks })];
}

// The Przestrzeń Rozwoju's squares: the Zwój Niepamięci, with its price or
// that the character holds one (below the free reset's level the reset is
// free in the Statystyki, so the square is grey), and the change of
// evolution, or of path before one. The free first change says what the
// next one will cost (the author, 27.12.2026).
function growthDoors(hermit, { base, open }) {
  const { spaces, scroll, evolution, path } = hermit;
  const scrollDoor = scroll
    ? { note: scroll.owned > 0 ? t('Masz już jeden') : t('{gold} zł', { gold: formatNumber(scroll.gold) }) }
    : { lock: { words: t('Za darmo w Statystykach'), said: t('{name}: za darmo w Statystykach', { name: spaces.scroll.name }) } };
  const changeName = evolution ? spaces.evolution.name : spaces.path.name;
  const changeDoor = evolution
    ? { note: evolution.price > 0 ? t('{gold} zł', { gold: formatNumber(evolution.price) }) : t('Pierwsza za darmo, kolejna {gold} zł', { gold: formatShort(evolution.next) }) }
    : path !== null
      ? { note: t('{gold} zł', { gold: formatNumber(path) }) }
      : { lock: { words: t('Niedostępna'), said: t('{name}: niedostępna', { name: changeName }) } };
  return squareDoors(
    [
      { id: 'scroll', art: 'hermit-scroll', name: spaces.scroll.name, hash: `${base}/growth/scroll`, ...scrollDoor },
      { id: 'evolution', art: 'hermit-evolution', name: changeName, hash: `${base}/growth/evolution`, ...changeDoor },
    ],
    { label: spaces.growth.name, guide: 'hermit-door', open },
  );
}

// The Przestrzeń Czasu's squares: the Punkty Czasu with today's price, the
// Komora Czasu with its places taken, or a dot when an item is ready, the
// Losowanie jakości (hermit-quality.js), with a dot while a choice waits, and
// the Obniżanie poziomu (hermit-level.js), for the account's other characters.
function timeDoors(hermit, { base, open }) {
  const { spaces, time, chamber, quality } = hermit;
  const ready = chamberWaits(hermit);
  const waits = qualityWaits(hermit);
  return squareDoors(
    [
      {
        id: 'points',
        art: 'hermit-time-points',
        name: spaces.points.name,
        hash: `${base}/time/points`,
        note: time.left > 0 ? t('{gold} zł/szt.', { gold: formatNumber(time.gold) }) : t('Dziś kupione wszystkie'),
      },
      {
        id: 'chamber',
        art: 'hermit-chamber',
        name: spaces.chamber.name,
        hash: `${base}/time/chamber`,
        note: ready ? t('Przedmiot gotowy') : t('Zajęte: {taken} z {places}', { taken: chamber.items.length, places: chamber.places }),
        dot: ready ? t('przedmiot czeka w Komorze Czasu') : null,
      },
      quality && {
        id: 'quality',
        art: 'hermit-quality',
        name: spaces.quality.name,
        hash: `${base}/time/quality`,
        note: waits ? t('Wybierz jakość') : t('Za złoto i Punkty Czasu'),
        dot: waits ? t('jakość czeka na Twój wybór') : null,
      },
      spaces.level && { id: 'level', art: 'hermit-level', name: spaces.level.name, hash: `${base}/time/level`, note: t('Dla innej Twojej postaci') },
    ].filter(Boolean),
    { label: spaces.time.name, guide: 'hermit-door', open },
  );
}

// A service's picture beside its words on its page.
const pageArt = (art, ...words) => h('div', { class: 'hermit-service' }, h('span', { class: 'hermit-service-art' }, art), h('div', { class: 'hermit-service-words' }, ...words));

// A Pustelnik's service for gold, after the player says yes (`ask`: its
// question's title, text and button; `done(gold)`: what the toast says).
function serviceButton(label, { service, ask, done, load, disabled = false }) {
  return h('button', {
    type: 'button',
    class: 'button button--world',
    text: label,
    disabled,
    onClick: async (event) => {
      const button = event.currentTarget;
      if (!(await confirmAction(ask))) return;
      withButton(button, async () => {
        const answer = await call('POST', '/api/settlement/hermit', { service });
        toast(done(formatNumber(answer.gold)));
        load();
      });
    },
  });
}

// The Zwój Niepamięci's page (the author, 15.11.2026: „niech sprzedaje go
// Sambor”): one while the character holds none, past the free reset's level.
function scrollPage(hermit, load) {
  const { spaces, scroll } = hermit;
  const words = [h('p', { text: spaces.scroll.description })];
  if (!scroll) words.push(h('p', { class: 'muted', text: t('Na Twoim poziomie punkty statystyk wyzerujesz za darmo w Statystykach.') }));
  else if (scroll.owned > 0) words.push(h('p', { class: 'muted', text: t('Masz już Zwój Niepamięci. Pustelnik sprzeda Ci kolejny, gdy go zużyjesz.') }));
  return h(
    'div',
    { class: 'card stack hermit-panel', 'data-guide': 'hermit-services' },
    pageArt(scrollArt('oblivion-scroll', 48), ...words),
    scroll &&
      serviceButton(scroll.owned > 0 ? t('Masz już jeden') : t('Kup za {gold} zł', { gold: formatNumber(scroll.gold) }), {
        service: 'scroll',
        disabled: scroll.owned > 0 || state.character.gold < scroll.gold,
        ask: { title: t('Zwój Niepamięci od Pustelnika'), text: spaces.scroll.description, confirmLabel: t('Kupuję') },
        done: (gold) => t('Pustelnik sprzedał Ci Zwój Niepamięci za {gold} złota.', { gold }),
        load,
      }),
  );
}

// The change of evolution (question 123 A, priced by the character's
// development since #546), or of path before an evolution (question 122 A).
function evolutionPage(hermit, load) {
  const { spaces, evolution, path } = hermit;
  if (!evolution) {
    return h(
      'div',
      { class: 'card stack hermit-panel', 'data-guide': 'hermit-services' },
      h('p', { text: spaces.path.description }),
      path === null
        ? h('p', { class: 'muted', text: t('Nie masz teraz ścieżki do zmiany.') })
        : serviceButton(t('Wyzeruj ścieżkę za {gold} zł', { gold: formatNumber(path) }), {
            service: 'path',
            disabled: state.character.gold < path,
            ask: { title: t('Zerowanie u Pustelnika'), text: spaces.path.description, confirmLabel: t('Zeruj') },
            done: (gold) => t('Pustelnik wziął {gold} złota. Gotowe.', { gold }),
            load,
          }),
    );
  }
  const price = evolution.price > 0 ? t('{gold} złota', { gold: formatNumber(evolution.price) }) : t('za darmo, pierwszy raz');
  const next = t('Kolejna zmiana na Twoim poziomie: {gold} złota.', { gold: formatNumber(evolution.next) });
  return h(
    'div',
    { class: 'card stack hermit-panel', 'data-guide': 'hermit-services' },
    h('p', { text: spaces.evolution.description }),
    h('p', { class: 'hermit-facts' }, t('Teraz: {current}.', { current: evolution.current }), ' ', h('strong', { text: t('Cena: {price}.', { price }) })),
    h('p', { class: 'muted', text: next }),
    h(
      'div',
      { class: 'settlement-actions' },
      evolution.choices.map((choice) =>
        h('button', {
          type: 'button',
          class: 'button button--world',
          text: choice.name,
          disabled: state.character.gold < evolution.price,
          onClick: async (event) => {
            const button = event.currentTarget;
            if (!(await confirmAction({ title: t('Zmienić ewolucję na: {name}?', { name: choice.name }), text: `${t('Koszt: {price}.', { price })} ${next}`, confirmLabel: t('Zmień') }))) return;
            withButton(button, async () => {
              await call('POST', '/api/settlement/hermit', { service: 'evolution', evolutionId: choice.id });
              // With the Zwój Niepamięci every evolution brings.
              toast(t('Nowa ewolucja: {name}. System daje Ci Zwój Niepamięci.', { name: choice.name }));
              load();
            });
          },
        }),
      ),
    ),
  );
}

// The Punkty Czasu for gold: their price at the character's level and the
// day's limit, bought with the slider of hermit-time.js.
function pointsPage(hermit, load) {
  const { spaces, time } = hermit;
  return h(
    'div',
    { class: 'card stack hermit-panel', 'data-guide': 'hermit-services' },
    pageArt(
      timePointsArt(48),
      h('p', { text: spaces.points.description }),
      h(
        'p',
        { class: 'hermit-facts' },
        h('strong', { text: t('{gold} zł za Punkt Czasu.', { gold: formatNumber(time.gold) }) }),
        ' ',
        t('Dziś kupisz jeszcze {left} z {daily}.', { left: formatNumber(time.left), daily: formatNumber(time.daily) }),
      ),
    ),
    ...timePointsForm(time, load),
  );
}

// The Komora Czasu (#548; 3021, the author: „To musi być jakoś wizualnie
// rozwiązane, rzeczywiście wyświetlać się komora z 3 slotami, które można
// kliknąć i wtedy wyświetla się widok plecaka by wybrać itemy”): the
// chamber's picture with a slot in each of its niches (SPRITES.hermit), an
// empty one opening the bag to pick a bound item, one holding an item with
// the time left under it, opening the item's sheet; below, how long each
// rarity lies there.
function chamberPage(hermit, { load, clocks }) {
  const { spaces, chamber } = hermit;
  const rarities = state.content.rarities.filter((rarity) => chamber.hours[rarity.id]);
  const places = Array.from({ length: chamber.places }, (_, index) => chamber.items[index] ?? null);
  const room = hermitArt('chamber-room');
  const spots = SPRITES.hermit.niches;
  return h(
    'div',
    { class: 'card stack hermit-panel', 'data-guide': 'hermit-chamber' },
    h(
      'div',
      { class: `chamber-room${room ? '' : ' chamber-room--plain'}`, vars: room ? { '--room': `url(${room})` } : {} },
      h(
        'ol',
        { class: 'chamber-niches', 'aria-label': spaces.chamber.name },
        places.map((entry, index) => {
          const [x, y] = spots[index] ?? spots[spots.length - 1];
          const vars = { '--x': `${((x / SPRITES.hermit.width) * 100).toFixed(2)}%`, '--y': `${((y / SPRITES.hermit.height) * 100).toFixed(2)}%` };
          return h('li', { class: 'chamber-niche', vars }, entry ? heldNiche(hermit, entry, index, { load, clocks }) : emptyNiche(hermit, index, load));
        }),
      ),
    ),
    h('p', { class: 'chamber-hint', text: t('Stuknij wolne miejsce, by wybrać z plecaka przedmiot przypisany do konta. Stuknij przedmiot w Komorze, by przewinąć jego czas albo go odebrać.') }),
    h(
      'ul',
      { class: 'chamber-hours', 'aria-label': t('Ile przedmiot leży w Komorze') },
      rarities.map((rarity) =>
        h('li', { class: 'chamber-hour', vars: { '--rarity': rarity.color } }, h('span', { class: 'chamber-hour-name', text: rarity.forms?.n ?? rarity.name }), h('span', { class: 'chamber-hour-time', text: formatHours(chamber.hours[rarity.id]) })),
      ),
    ),
  );
}

// An empty niche: its slot opens the bag.
function emptyNiche(hermit, index, load) {
  return [
    h(
      'button',
      {
        type: 'button',
        class: 'slot chamber-slot chamber-slot--empty',
        'aria-label': t('Miejsce {number}: wolne. Włóż przedmiot z plecaka', { number: index + 1 }),
        onClick: () => bagSheet(hermit, index, load),
      },
      icon('plus', { size: 22 }),
    ),
    h('span', { class: 'chamber-note', 'aria-hidden': 'true', text: t('Wolne') }),
  ];
}

// A niche holding an item: its slot, with a glow once the time is up, and
// the time left under it, kept right every second (`clocks`; the page is
// drawn anew when the time is up).
function heldNiche(hermit, entry, index, { load, clocks }) {
  const { item } = entry;
  const ready = entry.until <= serverNow();
  const note = h('span', { class: `chamber-note${ready ? ' chamber-note--ready' : ''}`, 'aria-hidden': 'true' });
  const fill = h('span', { class: 'chamber-bar-fill' });
  let asked = false;
  const show = (now) => {
    const ms = entry.until - now;
    fill.style.width = `${(share(entry, now) * 100).toFixed(1)}%`;
    note.textContent = ms > 0 ? formatMinutes(Math.ceil(ms / MINUTE)) : t('Gotowe');
    if (!ready && ms <= 0 && !asked) {
      asked = true;
      load();
    }
  };
  show(serverNow());
  if (!ready) clocks.push(show);
  return [
    h(
      'button',
      {
        type: 'button',
        class: `slot chamber-slot${ready ? ' chamber-slot--ready' : ''}`,
        vars: { '--rarity': item.color },
        'aria-label': [t('Miejsce {number}', { number: index + 1 }), itemTitle(item), ready ? t('gotowe do odebrania') : null].filter(Boolean).join(', '),
        onClick: () => itemSheet(hermit, entry, load),
      },
      itemSprite(item) ?? icon(itemIcon(item), { size: 24 }),
      upgradeBadge(item),
    ),
    ready ? note : h('span', { class: 'chamber-meter', 'aria-hidden': 'true' }, note, h('span', { class: 'chamber-bar' }, fill)),
  ];
}

// How much of an item's time in the Komora has passed, 0 to 1.
const share = (entry, now) => Math.min(1, Math.max(0, (now - entry.since) / Math.max(1, entry.until - entry.since)));

// Asks the server to put an item in or take one out. When it refuses, or
// its answer is lost on the way, the Komora is loaded again: it may hold
// the item, or no longer hold it, already.
async function chamberCall(body, load) {
  try {
    return await call('POST', '/api/settlement/hermit', body);
  } catch (error) {
    load();
    throw error;
  }
}

// The bag as on the Plecak screen, in its order, the items the Komora takes
// (bound to the account, #453, and never brought down to a lower level nor won
// at the Koło Fortuny) first and the rest dimmed; a tap on one it takes asks
// and puts it in.
function bagSheet(hermit, index, load) {
  const { chamber } = hermit;
  const bag = state.character.bag ?? [];
  const fits = (item) => Boolean(item.bound && !item.lowered && !item.wheel && chamber.hours[item.rarity]);
  const whyNot = (item) =>
    item.lowered
      ? t('Pustelnik obniżył poziom tego przedmiotu, więc zostaje on przypisany do konta na stałe.')
      : item.wheel
        ? t('To nagroda z Koła Fortuny, więc zostaje przypisana do konta na stałe.')
        : t('Do Komory Czasu trafiają tylko przedmioty przypisane do konta.');
  const fitting = bag.filter(fits);
  const others = bag.filter((item) => !fits(item));
  const capacity = state.character.bagCapacity;
  const used = state.character.bagUsed ?? bag.length;
  const tile = (item) => h('li', {}, bagItemTile(item, { onClick: (event) => put(event.currentTarget, item) }));
  const dimmed = (item) =>
    h(
      'li',
      { class: 'chamber-bag-off' },
      bagItemTile(item, {
        onClick: () => toast(whyNot(item)),
      }),
    );
  async function put(button, item) {
    const hours = formatHours(chamber.hours[item.rarity]);
    const sure = await confirmAction({
      title: t('Włożyć do Komory Czasu: {name}?', { name: itemTitle(item) }),
      text: t('Znamię zejdzie z przedmiotu po {hours}. Do tego czasu leży w Komorze, nie w plecaku.', { hours }),
      confirmLabel: t('Włóż'),
    });
    // „Anuluj” goes back to the bag.
    if (!sure) {
      bagSheet(hermit, index, load);
      return;
    }
    withButton(button, async () => {
      await chamberCall({ service: 'chamber-put', itemId: item.id }, load);
      playSound('system');
      toast(t('{name} leży w Komorze Czasu. Znamię zejdzie za {hours}.', { name: itemTitle(item), hours }));
      load();
    });
  }
  const grid = h('ul', { class: 'bag-grid salvage-grid' });
  const sorter = sortPlace('items', bag.length, () => fill(grid, [...sortedTiles('items', fitting, tile), ...sortedTiles('items', others, dimmed)]));
  openSheet(
    h(
      'section',
      { class: 'bag bag--pack ornate chamber-bag', 'aria-labelledby': 'chamber-bag-title' },
      h(
        'div',
        { class: 'bag-head' },
        h(
          'h2',
          { class: 'section-title', id: 'chamber-bag-title' },
          `${t('Plecak')} `,
          h('span', { class: 'section-count', text: `(${formatNumber(used)}/${formatNumber(capacity)})` }),
        ),
      ),
      h('p', { class: 'bag-note', text: t('Miejsce {number} w Komorze Czasu: wybierz przedmiot przypisany do konta.', { number: index + 1 }) }),
      bag.length === 0
        ? h('p', { class: 'muted', text: t('Plecak jest pusty. Łupy z wypraw trafiają tutaj.') })
        : [
            fitting.length === 0 && h('p', { class: 'muted', text: t('W plecaku nie masz przedmiotów przypisanych do konta.') }),
            sorter,
            grid,
          ],
    ),
    h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet })),
  );
}

// An item's sheet: its tile and name, the time left and a bar of it, kept
// right every second while the sheet shows it (the page under it may be
// drawn anew meanwhile, with clocks of its own), the slider of Punkty
// Czasu and „Wyjmij”, or „Odbierz” when its time is up, at once when it
// runs out under the player's eyes.
function itemSheet(hermit, entry, load) {
  const { item } = entry;
  const left = (now) => entry.until - now;
  const ready = left(serverNow()) <= 0;
  const status = h('p', { class: 'chamber-status' });
  const fill = h('span', { class: 'chamber-bar-fill' });
  const bar = h('span', { class: 'chamber-bar chamber-bar--wide', role: 'progressbar', 'aria-label': t('Upływ czasu w Komorze') }, fill);
  const done = () => {
    closeSheet();
    load();
  };
  const skip = ready ? null : skipControl(`chamber:${entry.id}`, left, itemTitle(item), { done });
  const show = (now) => {
    const ms = left(now);
    const part = share(entry, now);
    fill.style.width = `${(part * 100).toFixed(1)}%`;
    bar.setAttribute('aria-valuenow', String(Math.round(part * 100)));
    status.textContent = ms > 0 ? t('Znamię zejdzie za {time}', { time: formatMinutes(Math.ceil(ms / MINUTE)) }) : t('Znamię zeszło. Przedmiot nie jest już przypisany.');
    skip?.update(now);
  };
  show(serverNow());
  if (!ready) {
    const timer = setInterval(() => {
      if (!status.isConnected) clearInterval(timer);
      else if (left(serverNow()) > 0) show(serverNow());
      else {
        clearInterval(timer);
        itemSheet(hermit, entry, load);
      }
    }, 1000);
  }
  // „Odbierz” says it is `ready`, so a page whose clock runs ahead of the
  // server's never takes the item out bound, its time lost.
  const take = (button) =>
    withButton(button, async () => {
      const { taken } = await chamberCall({ service: 'chamber-take', id: entry.id, ...(ready && { ready }) }, load);
      if (taken.unbound) playSound('collect');
      toast(taken.unbound ? t('{name} wraca do plecaka bez przypisania do konta.', { name: itemTitle(item) }) : t('Przedmiot wraca do plecaka, nadal przypisany do konta.'));
      done();
    });
  openSheet(
    h('h2', { class: 'sheet-title', text: hermit.spaces.chamber.name }),
    h(
      'div',
      { class: 'chamber-item' },
      itemTip(h('span', { class: 'slot chamber-slot', vars: { '--rarity': item.color } }, itemSprite(item) ?? icon(itemIcon(item), { size: 24 }), upgradeBadge(item)), item),
      h('div', { class: 'chamber-words' }, h('p', { class: 'chamber-name', vars: { '--rarity': item.color }, text: itemTitle(item) }), status, bar),
    ),
    ready
      ? h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--system', text: t('Odbierz'), onClick: (event) => take(event.currentTarget) }))
      : [
          skip.element,
          h(
            'div',
            { class: 'sheet-actions' },
            h('button', {
              type: 'button',
              class: 'button button--world',
              text: t('Wyjmij'),
              onClick: async (event) => {
                const button = event.currentTarget;
                const sure = await confirmAction({
                  title: t('Wyjąć teraz: {name}?', { name: itemTitle(item) }),
                  text: t('Przedmiot wróci do plecaka nadal przypisany do konta, a czas w Komorze przepadnie.'),
                  confirmLabel: t('Wyjmij'),
                  danger: true,
                });
                // „Anuluj” goes back to the item's sheet.
                if (sure) take(button);
                else itemSheet(hermit, entry, load);
              },
            }),
          ),
        ],
  );
}
