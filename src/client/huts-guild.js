// A Bractwo's card on the Teren Bractw (huts-view.js), from its square under
// the picture or its roof: that the four Bractwa the player knows from the
// Osada live here now (the author, 25.12.2026: „nie wiem jak aktualne Bractwa
// sie przenosza na ten Teren czy to tylko ten dąb”). Its master; the player's
// standing with it, as the Osada's „Akceptacja Bractw” had it, with the reward
// of a new one; its hut with what can be built next and what it is to become;
// and its bough of the oak.

import { hutsSprite, residentBust } from './art.js';
import { h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { lastDay } from './huts-arrival.js';
import { counted, listed } from './huts-now.js';
import { t } from './i18n.js';
import { playSound } from './sound.js';
import { call } from './state.js';
import { closeSheet, openSheet, toast, withButton } from './ui.js';

const say = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

/** A part of a window under one line, opened by a tap on it. */
export const fold = (title, open, ...children) => h('details', { class: 'huts-fold', open }, h('summary', {}, h('span', { text: title }), icon('chevron', { size: 18, className: 'huts-fold-chevron' })), ...children);

// `now()` is the place as it is; the rest are the screen's own small pieces
// and windows.
export function guildSheets({ now, standings, hearts, personTapped, roomSheet, buildCard, siteCard, wayChoice, waySign, oakSheet }) {
  const hutOf = (id) => now().huts.find((hut) => hut.brotherhood === id);

  // The standing with its bar to the next one, the reward waiting for it, how
  // it grows and what it gives.
  function standingCard(guild) {
    const { panel } = now();
    const { name, points, standing, perks, reward } = guild;
    const floor = standing.points;
    const ceiling = standing.next?.points ?? floor;
    const share = standing.next ? Math.max(0, Math.min(1, (points - floor) / (ceiling - floor))) : 1;
    const bar = h('div', { class: 'meter-fill' });
    bar.style.width = `${share * 100}%`;
    const list = (label, gives) => gives.length > 0 && h('div', { class: 'settlement-standing-perks' }, h('p', { class: 'settlement-standing-label', text: label }), h('ul', {}, gives.map((one) => h('li', { text: one }))));
    return h(
      'section',
      { class: 'huts-build huts-standing' },
      h('h3', { class: 'section-title', text: t('Twoja akceptacja: {standing}', { standing: standing.name }) }),
      h('div', { class: 'meter settlement-standing-meter' }, h('div', { class: 'meter-track', role: 'progressbar', 'aria-label': t('{name}: reputacja', { name }), 'aria-valuemin': floor, 'aria-valuemax': ceiling, 'aria-valuenow': points }, bar)),
      h('p', { class: 'muted', text: standing.next ? t('Masz {points} pkt. Do stopnia {next} brakuje {left}.', { points: formatNumber(points), next: standing.next.name, left: formatNumber(standing.toNext) }) : t('Masz {points} pkt i najwyższy stopień.', { points: formatNumber(points) }) }),
      // The perks of the standing before the glade, while they still count.
      guild.before && h('p', { class: 'huts-standing-before', text: t('Do {date} działają jeszcze zniżki i ułatwienia dawnego stopnia: {standing}.', { date: lastDay(guild.before.until), standing: guild.before.standing }) }),
      reward &&
        h(
          'div',
          { class: 'settlement-standing-reward' },
          h('p', { class: 'settlement-standing-label', text: say(reward.standings.length > 1 ? panel.rewards : panel.reward, { standings: listed(reward.standings) }) }),
          h('ul', {}, reward.goods.map((good) => h('li', { text: `${good.name} ×${formatNumber(good.count)}` }))),
          h('button', { type: 'button', class: 'button button--system', text: panel.claim, onClick: (event) => withButton(event.currentTarget, () => claim(guild)) }),
        ),
      h(
        'div',
        { class: 'huts-standing-how' },
        h('p', { text: t('Akceptację zdobywasz zleceniami z Tablicy w Osadzie, handlem z mieszkańcami i pomocą Bractwu na wyprawach.') }),
        h('button', { type: 'button', class: 'quiet-button', onClick: () => { closeSheet(); location.hash = '#/osada/board'; } }, t('Do Tablicy')),
      ),
      (perks.now.length > 0 || perks.next.length > 0) && fold(t('Co daje ten stopień'), false, list(panel.now, perks.now), standing.next && list(say(panel.next, { next: standing.next.name }), perks.next)),
    );
  }

  async function claim(guild) {
    const answer = await call('POST', '/api/settlement/brotherhoods/reward', { brotherhood: guild.id });
    playSound('collect');
    toast(say(now().panel.claimed, { list: answer.reward.goods.map((good) => `${good.name} ×${formatNumber(good.count)}`).join(', ') }));
    standings(answer.settlement.brotherhoods);
    guildSheet(guild.id);
  }

  // The hut: its rooms, each a tap away, what is being built there and what
  // can be next, and what it has become or is to.
  function hutCard(guild) {
    const place = now();
    const hut = hutOf(guild.id);
    const rooms = [...hut.floors, ...(hut.cellar ? [hut.cellar] : [])];
    const builds = place.builds.filter((one) => one.hut === hut.id && one.level === 1);
    const sites = place.sites.filter((site) => site.hut === hut.id);
    const elsewhere = place.sites.length > 0 && place.builds.length === 0 && sites.length === 0;
    return h(
      'section',
      { class: 'huts-build' },
      h('h3', { class: 'section-title', text: hut.name }),
      hut.way && h('div', { class: 'huts-way-chosen' }, waySign(hut.way.id, 64), h('div', {}, h('strong', { text: hut.way.name }), h('p', { text: hut.way.gives }))),
      h('div', { class: 'huts-room-list' }, rooms.map((room) => h('button', { type: 'button', class: 'quiet-button', onClick: () => roomSheet(room.id) }, h('span', { text: room.name }), h('small', { text: t('poz. {level}', { level: room.level }) })))),
      hut.ways.length > 0 && wayChoice(hut),
      sites.map(siteCard),
      builds.map((build) => fold(t('Zbuduj: {name}', { name: build.name }), build.enough && builds.length === 1, buildCard(build, { bare: true }))),
      elsewhere && h('p', { class: 'muted', text: t('Teraz trwa inna budowa. Następną zaczniesz, kiedy się skończy.') }),
      builds.length === 0 && sites.length === 0 && !elsewhere && rooms.length < 4 && h('p', { class: 'muted', text: t('Piwnicę wykopiesz po {count} budowach na polanie. Skończone budowy: {done}.', { count: place.cellarAfter, done: place.works }) }),
      rooms.length >= 4 && rooms.some((room) => room.level < 3) && h('p', { class: 'muted', text: t('Stoją tu już wszystkie izby. Każdą możesz jeszcze rozbudować: stuknij ją.') }),
    );
  }

  // Its bough: the acorns there are, how far the next one is and what makes
  // it ripen.
  function boughCard(guild) {
    const { oak } = now();
    const count = oak.of[guild.id];
    const share = oak.share[guild.id];
    const percent = Math.floor((share ?? 1) * 100);
    const bar = h('div', { class: 'meter-fill' });
    bar.style.width = `${percent}%`;
    return h(
      'section',
      { class: 'huts-build huts-bough-card' },
      h('div', { class: 'huts-bough-head' }, h('h3', { class: 'section-title', text: t('Konar dębu') }), h('button', { type: 'button', class: 'quiet-button', text: t('Do dębu'), onClick: () => oakSheet(guild.id) })),
      count > 0 && h('p', { class: 'huts-asks huts-wish' }, hutsSprite('oak-acorn', 32), h('span', { text: counted(count, 'Czeka na Ciebie żołądź z tego konaru.', 'Czekają na Ciebie {count} żołędzie z tego konaru.', 'Czeka na Ciebie {count} żołędzi z tego konaru.') })),
      share !== null && h('div', { class: 'huts-bough-way' }, h('span', { text: count > 0 ? t('Następny żołądź') : t('Najbliższy żołądź') }), h('span', { class: 'huts-bough-percent', text: `${percent}%` }), h('div', { class: 'meter settlement-standing-meter' }, h('div', { class: 'meter-track' }, bar))),
      h('p', { class: 'muted', text: t('Żołędzie dojrzewają, gdy ludzie z tej chaty coraz bardziej Cię lubią i gdy ją rozbudowujesz.') }),
    );
  }

  function guildSheet(id) {
    const place = now();
    const guild = place.guilds.find((one) => one.id === id);
    const hut = hutOf(id);
    const master = place.people.find((one) => one.master && one.hut === hut.id);
    openSheet(
      h(
        'div',
        { class: 'huts-guild-head' },
        h('span', { class: 'huts-guild-bust' }, residentBust(master.id)),
        h(
          'div',
          {},
          h('h2', { class: 'sheet-title huts-guild-name' }, hutsSprite(`seal-${hut.id}`, 40, 'huts-seal'), h('span', { text: guild.name })),
          h('p', { class: 'huts-guild-master', text: master.she ? t('Mistrzyni: {name}', { name: master.name }) : t('Mistrz: {name}', { name: master.name }) }),
          hearts(master.id),
          h('button', { type: 'button', class: 'quiet-button', text: master.dots || master.ask || master.scene || master.taught ? t('Porozmawiaj') : t('Zobacz'), onClick: () => personTapped(master.id) }),
        ),
      ),
      standingCard(guild),
      hutCard(guild),
      boughCard(guild),
    );
  }

  return { guildSheet };
}
