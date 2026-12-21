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

import { itemSprite, scrollArt, timePointsArt } from './art.js';
import { h, icon } from './dom.js';
import { formatHours, formatMinutes, formatNumber } from './format.js';
import { timePointsForm } from './hermit-time.js';
import { t } from './i18n.js';
import { itemIcon } from './icons.js';
import { itemTip } from './item-tip.js';
import { itemTitle, upgradeBadge } from './screens/character.js';
import { playSound } from './sound.js';
import { squareDoors } from './square-doors.js';
import { call, serverNow, state } from './state.js';
import { skipControl } from './time.js';
import { closeSheet, confirmAction, openSheet, toast, withButton } from './ui.js';

// The two spaces and the pages each opens, as the address names them.
export const HERMIT_TABS = ['growth', 'time'];
export const HERMIT_PAGES = { growth: ['scroll', 'evolution'], time: ['points', 'chamber'] };

const MINUTE = 60000;

// Whether an item waits in the Komora Czasu with its time up (the dots on
// the Osada's board, on the Przestrzeń Czasu and on the Komora's square).
export const chamberWaits = (hermit, now = serverNow()) => (hermit?.chamber?.items ?? []).some((entry) => entry.until <= now);

// The hut's two squares under Sambor's card; `base` is the hut's address.
export function hermitBoard(hermit, { base, open }) {
  const { spaces } = hermit;
  return squareDoors(
    [
      { id: 'growth', art: 'hermit-growth', name: spaces.growth.name, hash: `${base}/growth` },
      { id: 'time', art: 'hermit-time', name: spaces.time.name, hash: `${base}/time`, dot: chamberWaits(hermit) ? t('przedmiot czeka w Komorze Czasu') : null },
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
// `clocks` takes what keeps the Komora's times right every second.
export function hermitPage(hermit, { tab, sub, base, place, open, back, load, clocks }) {
  const { spaces } = hermit;
  const space = spaces[tab];
  if (!sub) {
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
  return [hermitHeading(spaces.chamber.name, space.name, up, back), chamberPage(hermit, { load, clocks })];
}

// The Przestrzeń Rozwoju's squares: the Zwój Niepamięci, with its price or
// that the character holds one (below the free reset's level the reset is
// free in the Statystyki, so the square is grey), and the change of
// evolution, or of path before one.
function growthDoors(hermit, { base, open }) {
  const { spaces, scroll, evolution, path } = hermit;
  const scrollDoor = scroll
    ? { note: scroll.owned > 0 ? t('Masz już jeden') : t('{gold} zł', { gold: formatNumber(scroll.gold) }) }
    : { lock: { words: t('Za darmo w Statystykach'), said: t('{name}: za darmo w Statystykach', { name: spaces.scroll.name }) } };
  const changeName = evolution ? spaces.evolution.name : spaces.path.name;
  const changeDoor = evolution
    ? { note: evolution.price > 0 ? t('{gold} zł', { gold: formatNumber(evolution.price) }) : t('Pierwsza za darmo') }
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

// The Przestrzeń Czasu's squares: the Punkty Czasu with today's price, and
// the Komora Czasu with its places taken, or a dot when an item is ready.
function timeDoors(hermit, { base, open }) {
  const { spaces, time, chamber } = hermit;
  const ready = chamberWaits(hermit);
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
    ],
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
  return h(
    'div',
    { class: 'card stack hermit-panel', 'data-guide': 'hermit-services' },
    h('p', { text: spaces.evolution.description }),
    h('p', { class: 'hermit-facts' }, t('Teraz: {current}.', { current: evolution.current }), ' ', h('strong', { text: t('Cena: {price}.', { price }) })),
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
            if (!(await confirmAction({ title: t('Zmienić ewolucję na: {name}?', { name: choice.name }), text: t('Koszt: {price}.', { price }), confirmLabel: t('Zmień') }))) return;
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

// The Komora Czasu (#548): how long each rarity lies there, then its
// places, each empty with „Włóż przedmiot” or holding an item with the time
// left until its mark comes off, the slider of Punkty Czasu and „Wyjmij”,
// or „Odbierz” once the time is up.
function chamberPage(hermit, { load, clocks }) {
  const { spaces, chamber } = hermit;
  const rarities = state.content.rarities.filter((rarity) => chamber.hours[rarity.id]);
  const places = Array.from({ length: chamber.places }, (_, index) => chamber.items[index] ?? null);
  return h(
    'div',
    { class: 'card stack hermit-panel', 'data-guide': 'hermit-chamber' },
    h('p', { text: spaces.chamber.description }),
    h(
      'ul',
      { class: 'chamber-hours', 'aria-label': t('Ile przedmiot leży w Komorze') },
      rarities.map((rarity) =>
        h('li', { class: 'chamber-hour', vars: { '--rarity': rarity.color } }, h('span', { class: 'chamber-hour-name', text: rarity.forms?.n ?? rarity.name }), h('span', { class: 'chamber-hour-time', text: formatHours(chamber.hours[rarity.id]) })),
      ),
    ),
    h(
      'ol',
      { class: 'chamber-places' },
      places.map((entry, index) => h('li', { class: `chamber-place${entry ? '' : ' chamber-place--empty'}` }, entry ? chamberItem(entry, { load, clocks }) : emptyPlace(hermit, index, load))),
    ),
  );
}

// An empty place: „Włóż przedmiot” opens the bag's items bound to the
// account (#453).
function emptyPlace(hermit, index, load) {
  return [
    h('span', { class: 'slot chamber-slot chamber-slot--empty', 'aria-hidden': 'true' }, icon('plus', { size: 22 })),
    h('div', { class: 'chamber-words' }, h('p', { class: 'chamber-name', text: t('Miejsce {number}: wolne', { number: index + 1 }) }), h('p', { class: 'muted', text: t('Przedmiot przypisany do konta z plecaka.') })),
    h('button', { type: 'button', class: 'button button--world button--small', text: t('Włóż przedmiot'), onClick: () => putSheet(hermit, load) }),
  ];
}

// The bag's items bound to the account, the rarest first, as the bag's
// tiles; a tap asks and puts the item in.
function putSheet(hermit, load) {
  const { chamber, spaces } = hermit;
  const order = (item) => state.content.rarities.findIndex((rarity) => rarity.id === item.rarity);
  const bound = (state.character.bag ?? []).filter((item) => item.bound && chamber.hours[item.rarity]).sort((a, b) => order(b) - order(a) || b.level - a.level);
  const tile = (item) =>
    h(
      'li',
      {},
      itemTip(
        h(
          'button',
          {
            type: 'button',
            class: 'slot slot--bag',
            vars: { '--rarity': item.color },
            'aria-label': [itemTitle(item), item.rarityName, t('poziom {level}', { level: item.level })].join(', '),
            onClick: (event) => put(event.currentTarget, item),
          },
          itemSprite(item) ?? icon(itemIcon(item), { size: 24 }),
          upgradeBadge(item),
        ),
        item,
      ),
    );
  async function put(button, item) {
    const hours = formatHours(chamber.hours[item.rarity]);
    const sure = await confirmAction({
      title: t('Włożyć do Komory Czasu: {name}?', { name: itemTitle(item) }),
      text: t('Znamię zejdzie z przedmiotu po {hours}. Do tego czasu leży w Komorze, nie w plecaku.', { hours }),
      confirmLabel: t('Włóż'),
    });
    if (!sure) return;
    withButton(button, async () => {
      await call('POST', '/api/settlement/hermit', { service: 'chamber-put', itemId: item.id });
      playSound('system');
      toast(t('{name} leży w Komorze Czasu. Znamię zejdzie za {hours}.', { name: itemTitle(item), hours }));
      load();
    });
  }
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Włóż do Komory Czasu') }),
    h('p', { class: 'sheet-text', text: spaces.chamber.description }),
    bound.length === 0 ? h('p', { class: 'muted', text: t('W plecaku nie masz przedmiotów przypisanych do konta.') }) : h('ul', { class: 'bag-grid' }, bound.map(tile)),
    h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet })),
  );
}

// An item in a place: its tile and name, the time left and a bar of it,
// kept right every second (`clocks`; the page is drawn anew when the time
// is up), the slider of Punkty Czasu and „Wyjmij”, or „Odbierz” when ready.
function chamberItem(entry, { load, clocks }) {
  const { item } = entry;
  const left = (now) => entry.until - now;
  const ready = left(serverNow()) <= 0;
  const status = h('p', { class: 'chamber-status' });
  const fill = h('span', { class: 'chamber-bar-fill' });
  const bar = h('span', { class: 'chamber-bar', role: 'progressbar', 'aria-label': t('Upływ czasu w Komorze') }, fill);
  const skip = ready ? null : skipControl(`chamber:${entry.id}`, left, itemTitle(item), { done: load });
  let asked = false;
  const show = (now) => {
    const ms = left(now);
    const share = Math.min(1, Math.max(0, (now - entry.since) / Math.max(1, entry.until - entry.since)));
    fill.style.width = `${(share * 100).toFixed(1)}%`;
    bar.setAttribute('aria-valuenow', String(Math.round(share * 100)));
    status.textContent = ms > 0 ? t('Znamię zejdzie za {time}', { time: formatMinutes(Math.ceil(ms / MINUTE)) }) : t('Znamię zeszło. Przedmiot nie jest już przypisany.');
    skip?.update(now);
    // The time is up while the page is on: drawn anew with „Odbierz”.
    if (!ready && ms <= 0 && !asked) {
      asked = true;
      load();
    }
  };
  show(serverNow());
  if (!ready) clocks.push(show);
  return [
    itemTip(
      h('span', { class: 'slot chamber-slot', vars: { '--rarity': item.color } }, itemSprite(item) ?? icon(itemIcon(item), { size: 24 }), upgradeBadge(item)),
      item,
    ),
    h('div', { class: 'chamber-words' }, h('p', { class: 'chamber-name', vars: { '--rarity': item.color }, text: itemTitle(item) }), status, bar),
    h(
      'div',
      { class: 'chamber-actions' },
      ready
        ? h('button', {
            type: 'button',
            class: 'button button--system button--small',
            text: t('Odbierz'),
            onClick: (event) =>
              withButton(event.currentTarget, async () => {
                await call('POST', '/api/settlement/hermit', { service: 'chamber-take', id: entry.id });
                playSound('collect');
                toast(t('{name} wraca do plecaka bez przypisania do konta.', { name: itemTitle(item) }));
                load();
              }),
          })
        : [
            skip.element,
            h('button', {
              type: 'button',
              class: 'button button--world button--small',
              text: t('Wyjmij'),
              onClick: async (event) => {
                const button = event.currentTarget;
                const sure = await confirmAction({
                  title: t('Wyjąć teraz: {name}?', { name: itemTitle(item) }),
                  text: t('Przedmiot wróci do plecaka nadal przypisany do konta, a czas w Komorze przepadnie.'),
                  confirmLabel: t('Wyjmij'),
                  danger: true,
                });
                if (!sure) return;
                withButton(button, async () => {
                  await call('POST', '/api/settlement/hermit', { service: 'chamber-take', id: entry.id });
                  toast(t('Przedmiot wraca do plecaka, nadal przypisany do konta.'));
                  load();
                });
              },
            }),
          ],
    ),
  ];
}
