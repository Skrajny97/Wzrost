// „Twoje Bractwa przeniosły się tutaj” (huts-view.js): the one window of the
// first visit to the Teren Bractw. The author, 25.12.2026: „nie wiem jak
// aktualne Bractwa sie przenosza na ten Teren czy to tylko ten dąb”. So it
// says that the four Bractwa of the Osada live here now, and what the
// standing with each has given at the start: its master's hearts and an
// acorn on its bough. It opens after the narrator's first card there, or at
// once where he is silent, and the place keeps that it was closed.

import { hutsSprite } from './art.js';
import { h } from './dom.js';
import { broughtBy } from './huts-now.js';
import { t } from './i18n.js';
import { narrate, narratorIdle } from './narrator.js';
import { state } from './state.js';
import { afterSheet, closeSheet, openSheet } from './ui.js';

const ORDER = ['hunters', 'herbalists', 'smiths', 'merchants'];

// `now()` is the place as it is, `seen` tells the server that the window has
// been closed.
export function arrivalSheets({ now, seen }) {
  let timer = 0;

  function arrivalSheet() {
    const place = now();
    const known = place.guilds.some((guild) => guild.points > 0);
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Twoje Bractwa przeniosły się tutaj') }),
      h('p', { class: 'huts-lead', text: known ? t('Łowcy, Zielarze, Kowale i Kupcy, których znasz z Osady, mieszkają teraz na tej polanie. Twoja akceptacja u nich zostaje taka sama.') : t('Łowcy, Zielarze, Kowale i Kupcy, których znasz z Osady, mieszkają teraz na tej polanie.') }),
      h(
        'div',
        { class: 'huts-workers huts-arrival' },
        ORDER.map((id) => {
          const guild = place.guilds.find((one) => one.id === id);
          const hut = place.huts.find((one) => one.brotherhood === id);
          return h('div', { class: 'huts-worker' }, h('span', { class: 'huts-switch-art', 'aria-hidden': 'true' }, hutsSprite(`seal-${hut.id}`, 40, 'huts-seal')), h('span', { class: 'huts-worker-text' }, h('strong', { text: `${guild.short}: ${guild.standing.name}` }), h('span', { text: broughtBy(guild, place) })));
        }),
      ),
      h('p', { class: 'muted', text: t('Akceptację zdobywasz jak dotąd, zleceniami z Tablicy w Osadzie, a nagrody za nowe stopnie odbierasz tutaj. Nowe jest to, że Ty decydujesz, kto gdzie pracuje, a ludzie odwdzięczają się towarem i żołędziami.') }),
      h('button', { type: 'button', class: 'button button--system', text: t('Rozejrzyj się'), onClick: closeSheet }),
    );
    afterSheet(async () => {
      state.glade = { arrives: false };
      await seen();
      narrate();
    });
  }

  // Waits till the narrator has said his first words here and nothing else
  // stands open.
  function arrive() {
    clearTimeout(timer);
    if (!now()?.arrives) return;
    const quiet = state.character?.tutorial === null || narratorIdle();
    if (quiet && !document.querySelector('dialog[open], .guide')) arrivalSheet();
    else timer = setTimeout(arrive, 350);
  }

  return { arrive, stop: () => clearTimeout(timer) };
}
