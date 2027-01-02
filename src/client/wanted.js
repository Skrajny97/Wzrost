// Poszukiwani on the Osada's Tablica zleceń (619 B; src/server/wanted.js):
// the sołtys's wanted posters of the day, two by two, each with its
// target's picture, place and bounty; one in hand at a time, given back or
// its bounty claimed here once its target has fallen on an exploration. An
// open poster has its die, which draws it anew (24.11.2026).

import { monsterSprite, placeArt } from './art.js';
import { signChip, signedArea } from './day-signs.js';
import { h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { howButton } from './how.js';
import { t } from './i18n.js';
import { acornChip } from './oak.js';
import { fxPoster, fxPosterTurned, posterTurning } from './board-fx.js';
import { playSound } from './sound.js';
import { call, state } from './state.js';
import { closeSheet, openSheet, rerollDie, rerollsText, toast, withButton } from './ui.js';

// The red wax seal of the day's harsh poster (3694).
const SEAL = '/art/icons/poster-seal.png';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
// "[female|male]" in the texts, by the target's gender.
const gendered = (text, female) => text.replace(/\[([^[\]|]*)\|([^[\]|]*)\]/g, (_, she, he) => (female ? she : he));

/**
 * The strip of the poster in hand (the character's `wanted`, characters.js): its target
 * and where to seek it, a tap away from its place (`way`, null where it leads nowhere;
 * `open`, how it goes there), and once the target has fallen the way to its bounty on
 * the Tablica (a player's remark, 12.11.2026: „w okienku wypraw fajnie byłoby widzieć,
 * które zlecenie na elitę obecnie mamy wybrane z tablicy zleceń”).
 */
export function wantedStrip(poster, way = null, open = null) {
  const link = poster.beaten ? '#/osada/board/wanted' : way;
  return h(
    link ? 'a' : 'div',
    {
      class: `wanted-strip${poster.beaten ? ' wanted-strip--beaten' : ''}`,
      ...(link && { href: link }),
      ...(link && !poster.beaten && open && { onClick: (event) => open(event, link) }),
    },
    h('span', { class: 'wanted-strip-art' }, monsterSprite(poster.monsterId)),
    h(
      'span',
      { class: 'wanted-strip-text' },
      h('span', { class: 'wanted-strip-label', text: poster.label }),
      h('strong', { class: 'wanted-strip-name', text: poster.name }),
      h('span', { class: 'wanted-strip-note', text: poster.note }),
    ),
    link && icon('chevron', { size: 20 }),
  );
}

/**
 * The same in the report of the exploration the target fell in, while its bounty waits
 * (a moderator, 29.12.2026: „po zakonczeniu wyprawy i znalezieniu poszukiwanego w
 * raporcie (…) nie wyswietla sie ze jest pokonany (…) przydaloby sie jakies info lub
 * odsylacz do tablicy od razu w ekranie raportu”), or null.
 */
export function fallenStrip(report) {
  const poster = state.character?.wanted;
  const fell = (fight) => fight.wanted && fight.won && fight.enemies.some((enemy) => enemy.monsterId === poster.monsterId);
  return poster?.beaten && report.fights?.some(fell) ? wantedStrip(poster) : null;
}

// One poster: what it says and what can be done with it now.
function posterCard(poster, view, apply, label = null) {
  const { texts } = view;
  const act = (path, body) => (event) =>
    withButton(event.currentTarget, async () => {
      const answer = await call('POST', path, body ?? undefined);
      if (answer.claimed) toast(filled(texts.claimed, { gold: formatNumber(answer.claimed.gold), time: answer.claimed.timePoints, reputation: answer.claimed.reputation }));
      apply(answer);
      if (path.endsWith('/claim')) fxPoster('done');
      else if (path === '/api/settlement/wanted') fxPoster('taken');
    });
  const button = (text, path, body, extra = {}) => h('button', { type: 'button', class: 'button wanted-poster-button', text, onClick: act(path, body), ...extra });
  // The die (24.11.2026): the poster drawn anew at once, for free, while
  // today's rerolls last.
  const reroll = () =>
    view.reroll &&
    rerollDie({
      label: t('Przelosuj list: {name}', { name: poster.name }),
      rerolls: view.reroll,
      reroll: async () => {
        const answer = await call('POST', '/api/settlement/wanted/reroll', { posterId: poster.id });
        playSound('system');
        toast(t('Nowy list gończy na tablicy.'));
        const old = posterTurning(poster.id);
        apply(answer);
        fxPosterTurned(old);
      },
    });
  const action = {
    open: () => h('div', { class: 'wanted-poster-actions' }, button(texts.take, '/api/settlement/wanted', { posterId: poster.id }, { disabled: view.holding }), reroll()),
    taken: () => [h('p', { class: 'wanted-poster-note', text: gendered(filled(texts.hunting, { area: poster.areaName }), poster.female) }), button(texts.drop, '/api/settlement/wanted/drop', null, { class: 'button button--system wanted-poster-button' })],
    beaten: () => [h('p', { class: 'wanted-poster-note wanted-poster-note--beaten', text: gendered(texts.beaten, poster.female) }), button(texts.claim, '/api/settlement/wanted/claim')],
    done: () => h('p', { class: 'wanted-poster-stamp', text: texts.done }),
  }[poster.state];
  const outlaw = poster.kind === 'outlaw';
  return h(
    'article',
    { class: `wanted-poster wanted-poster--${poster.state}${outlaw ? ' wanted-poster--outlaw' : ''}${poster.harsh ? ' wanted-poster--harsh' : ''}`, 'data-poster': poster.id },
    label && h('p', { class: 'wanted-poster-earlier', text: label }),
    h('p', { class: 'wanted-poster-label', text: gendered(outlaw ? texts.outlaw : poster.harsh ? texts.harsh : texts.wanted, poster.female) }),
    h('span', { class: 'wanted-poster-art' }, monsterSprite(poster.monsterId), poster.harsh && h('img', { class: 'wanted-poster-seal', src: SEAL, width: 64, height: 64, alt: '', draggable: 'false' })),
    h('h3', { class: 'wanted-poster-name', text: poster.name }),
    h('p', { class: 'wanted-poster-place', text: filled(texts.place, { area: poster.areaName, levels: poster.levels }) }),
    h('p', { class: 'wanted-poster-reward', text: filled(outlaw ? texts.lootReward : texts.trophyReward, { gold: formatNumber(poster.gold), material: poster.material ?? '' }) }),
    poster.state !== 'done' && acornChip(poster.acorn ?? view.acorn),
    action?.(),
  );
}

// Wybrany region, a privilege of the brotherhoods' oak: where the day's
// posters are from (the author, 26.12.2026: „chodzi by móc sobie ustawić pod
// znak dnia albo najwyższy dostępny region itp.”): the highest region open
// and the one under the Znak dnia, both followed from day to day, or one from
// a list of the two highest lands. Null without the privilege. The harsh
// poster (`harsh`) stays with the highest region whatever is chosen.
function placeChoice(choice, apply, harsh) {
  if (!choice) return null;
  const places = new Map(state.content.regions.flatMap((land) => land.areas.map((area) => [area.id, { ...area, land }])));
  const levels = ({ minLevel, maxLevel }) => `${minLevel}–${maxLevel}`;
  const later = t('Dzisiejsze listy już się nie zmienią. Nowy region będzie od jutra.');
  const pick = (place) => (event) =>
    withButton(event.currentTarget, async () => {
      const answer = await call('POST', '/api/settlement/wanted/place', { place });
      closeSheet();
      apply(answer);
      if (!choice.now) toast(later);
    });
  const option = (on, text, onClick) => h('button', { type: 'button', class: `oak-choice-kind${on ? ' is-on' : ''}`, 'aria-pressed': String(on), text, onClick });
  const followed = [
    [null, t('Wybiera sołtys')],
    ['highest', t('Najwyższy dostępny')],
    ['sign', t('Znak dnia')],
  ];
  const at = places.get(choice.place);
  const own = Boolean(at) && !followed.some(([id]) => id === choice.chosen);
  const openList = () => {
    const open = choice.places.map((id) => places.get(id)).filter(Boolean);
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Region listów gończych') }),
      [...new Set(open.map(({ land }) => land))].map((land) =>
        h(
          'section',
          { class: 'poster-places' },
          h('h3', { class: 'section-title', text: land.name }),
          open
            .filter((one) => one.land === land)
            .map((one) =>
              h(
                'button',
                { type: 'button', class: `oak-choice-kind poster-place${own && one === at ? ' is-on' : ''}`, onClick: pick(one.id) },
                h('span', { class: 'poster-place-name', text: one.name }),
                signedArea(land.id, one.id) && signChip(),
                h('span', { class: 'poster-place-levels', text: levels(one) }),
              ),
            ),
        ),
      ),
    );
  };
  return h(
    'section',
    { class: 'oak-choice', 'data-choice': 'own-posters', 'aria-label': t('Region listów gończych') },
    h('h3', { class: 'section-title', text: t('Region listów gończych') }),
    h('p', {
      class: 'muted small',
      text: !choice.now ? later : at ? [t('Dzisiejsze listy: {place}, poziomy {levels}.', { place: at.name, levels: levels(at) }), harsh && t('Groźny list zawsze prowadzi do najwyższego regionu.')].filter(Boolean).join(' ') : t('Sołtys wybiera regiony trochę poniżej Twojego najwyższego.'),
    }),
    h(
      'div',
      { class: 'oak-choice-kinds oak-choice-kinds--places' },
      followed.map(([id, text]) => option(id === choice.chosen, text, id === choice.chosen ? null : pick(id))),
      option(own, own ? at.name : t('Inny region'), openList),
    ),
  );
}

// The Poszukiwani card on its page of the Tablica zleceń, whose heading names
// it (so the scene over it has no words of its own): `view` is the Osada's
// wanted, `apply` takes the server's answer (screens/settlement.js).
export function wantedCard(view, apply) {
  if (!view) return null;
  const art = view.backdrop && placeArt(view.backdrop);
  const banner = h('div', { class: `wanted-banner${art ? ' wanted-banner--art' : ''}` }, h('h2', { class: 'visually-hidden', id: 'wanted-title', text: view.texts.title }));
  if (art) banner.style.setProperty('--place-art', `url("${art}")`);
  return h(
    'section',
    { class: 'card wanted-card', 'aria-labelledby': 'wanted-title', 'data-guide': 'board-wanted' },
    banner,
    // The sołtys's words behind „Jak to działa?”, so the posters come first (the author's
    // screenshot, 5.11.2026: „Ten opis schowaj pod »Jak to działa?«”).
    howButton({ label: view.texts.title, rules: view.texts.how }),
    // What one takes on with a poster, said before it is taken (22.12.2026).
    view.texts.strength && h('p', { class: 'wanted-strength', text: view.texts.strength }),
    // The dice's rerolls left today, while a poster has its die.
    view.reroll && view.posters.some((poster) => poster.state === 'open') && h('p', { class: 'board-rerolls wanted-rerolls', text: rerollsText(view.reroll) }),
    placeChoice(view.choice, apply, view.posters.some((poster) => poster.harsh)),
    h(
      'div',
      { class: 'wanted-posters' },
      view.earlier && posterCard(view.earlier, view, apply, view.texts.earlier),
      view.posters.map((poster) => posterCard(poster, view, apply)),
    ),
    h('p', { class: 'muted small wanted-footer', text: view.texts.footer }),
  );
}
