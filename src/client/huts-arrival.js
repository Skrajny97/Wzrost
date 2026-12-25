// The one window of the first visit to the Teren Bractw (huts-view.js), after
// the narrator's first card there, or at once where he is silent. The author,
// 25.12.2026: „nie wiem jak aktualne Bractwa sie przenosza na ten Teren czy to
// tylko ten dąb”, and of the standings moved there as they were: „Myślę, żeby
// jednak tego nie przenosić, tylko jakoś inaczej ugryźć, wynagrodzić raz i
// wszyscy od nowa.” So whoever knew the Bractwa before has „Nowy początek”
// (3523): what each of them gives for the standing of before, one gold button
// that takes it all, and till when the perks of before go on. Till it is taken
// the first line of „Co teraz” brings it back (`start`). For everybody else it
// says that the four Bractwa of the Osada live here now.

import { goldArt, hutsArt, hutsSprite } from './art.js';
import { h, icon } from './dom.js';
import { dayFormat, formatNumber } from './format.js';
import { cutOut } from './huts-draw.js';
import { broughtBy } from './huts-now.js';
import { t } from './i18n.js';
import { SYSTEM_POINTS_ICON } from './icons.js';
import { narrate, narratorIdle } from './narrator.js';
import { sharp } from './sharp.js';
import { playSound } from './sound.js';
import { state } from './state.js';
import { afterSheet, closeSheet, openSheet, toast, withButton } from './ui.js';

const ORDER = ['hunters', 'herbalists', 'smiths', 'merchants'];
const COLOURS = { hunters: '#e8a64c', merchants: '#93b9e6', herbalists: '#a9c46c', smiths: '#e07f5e' };

/** Till when the perks of before go on: the last whole day of them. */
export const lastDay = (until) => dayFormat.format(new Date(until - 1));

// `now()` is the place as it is, `change` asks the server for something done
// here, `goodArt(good)` is the screen's own picture of a good.
export function arrivalSheets({ now, change, goodArt }) {
  let timer = 0;
  let shown = false;

  // Once closed, it does not come by itself again, and the narrator goes on.
  const closed = () =>
    afterSheet(async () => {
      state.glade = { arrives: false };
      if (now()?.arrives) await change('arrive', {}, null);
      narrate();
    });

  // The seal of a Bractwo in its colour, its standing of before and its gifts.
  function giftRow({ id, name, standing, goods }) {
    const hut = now().huts.find((one) => one.brotherhood === id);
    const pictureOf = (good) => {
      const art = good.kind === 'systemPoints' ? icon(SYSTEM_POINTS_ICON, { size: 26 }) : good.kind === 'gold' ? goldArt(32) : goodArt({ ...good, material: good.key });
      const image = art?.matches?.('img') ? art : art?.querySelector?.('img');
      return image ? sharp(image) : art;
    };
    const row = h(
      'div',
      { class: 'huts-gift-row', 'data-gifts': id },
      sharp(hutsSprite(`seal-${hut.id}`, null)),
      h('div', { class: 'huts-gift-who' }, h('strong', { text: name }), h('small', { text: standing })),
      h('ul', { class: 'huts-gift-goods' }, goods.map((good) => h('li', { title: good.name, 'aria-label': `${good.name}: ${formatNumber(good.count)}` }, h('span', { 'aria-hidden': 'true' }, pictureOf(good)), h('b', { text: formatNumber(good.count) })))),
    );
    row.style.setProperty('--bough', COLOURS[id]);
    return row;
  }

  function startSheet() {
    const { start } = now();
    if (!start) return;
    shown = true;
    const rows = [...start.rows].sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
    const take = async () => {
      const answer = await change('start', {}, null);
      if (!answer) return;
      playSound('collect');
      closeSheet();
      toast(answer.started.title ? t('Podarunki są już Twoje, a tytuł „{title}” założysz w Osiągnięciach.', { title: answer.started.title }) : t('Podarunki są już Twoje.'));
    };
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Nowy początek') }),
      h('div', { class: 'huts-grand huts-grand--start' }, cutOut(hutsArt('oak-dusk'), [0, 98, 168, 62])),
      h('p', { class: 'huts-lead', text: t('Na polanie Bractwa poznają Cię od nowa. Za dawną znajomość dostajesz:') }),
      h('div', { class: 'huts-gifts' }, rows.map(giftRow)),
      start.title && h('p', { class: 'huts-gift-title' }, icon('crown', { size: 24 }), h('span', { text: t('Tytuł „{title}”', { title: start.title }) })),
      h('button', { type: 'button', class: 'huts-golden', 'data-start': '', onClick: (event) => withButton(event.currentTarget, take) }, h('span', { text: t('Odbierz') })),
      start.until && h('p', { class: 'huts-ware-more', text: t('Dawne zniżki i ułatwienia działają jeszcze do {date}.', { date: lastDay(start.until) }) }),
    );
    closed();
  }

  function arrivalSheet() {
    const place = now();
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Bractwa przeniosły się tutaj') }),
      h('p', { class: 'huts-lead', text: t('Łowcy, Zielarze, Kowale i Kupcy, których znasz z Osady, mieszkają teraz na tej polanie.') }),
      h(
        'div',
        { class: 'huts-workers huts-arrival' },
        ORDER.map((id) => {
          const guild = place.guilds.find((one) => one.id === id);
          const hut = place.huts.find((one) => one.brotherhood === id);
          return h('div', { class: 'huts-worker' }, h('span', { class: 'huts-switch-art', 'aria-hidden': 'true' }, hutsSprite(`seal-${hut.id}`, 40, 'huts-seal')), h('span', { class: 'huts-worker-text' }, h('strong', { text: `${guild.short}: ${guild.standing.name}` }), h('span', { text: broughtBy(guild, place) })));
        }),
      ),
      h('p', { class: 'muted', text: t('Akceptację zdobywasz zleceniami z Tablicy w Osadzie, a nagrody za nowe stopnie odbierasz tutaj. Ty decydujesz, kto gdzie pracuje, a ludzie odwdzięczają się towarem i żołędziami.') }),
      h('button', { type: 'button', class: 'button button--system', text: t('Rozejrzyj się'), onClick: closeSheet }),
    );
    closed();
  }

  // Waits till the narrator has said his first words here and nothing else
  // stands open. The gifts not taken yet come once each time the page is
  // opened, and stay in „Co teraz” meanwhile.
  function arrive() {
    clearTimeout(timer);
    const place = now();
    if (!place?.arrives && (!place?.start || shown)) return;
    const quiet = state.character?.tutorial === null || narratorIdle();
    if (!quiet || document.querySelector('dialog[open], .guide')) timer = setTimeout(arrive, 350);
    else if (place.start) startSheet();
    else arrivalSheet();
  }

  return { arrive, startSheet, stop: () => clearTimeout(timer) };
}
