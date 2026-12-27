// „Powieś trofea”: the window of the hunter's wall in the Chata (screens/
// house.js). Up to five of the trophies the character has won hang there, each
// at the place the player gives it. There are hundreds of them (the author,
// 27.12.2026: „Tylko trzeba wybór, listę jakoś dobrze zrobić, bo tych trofeów
// jest mnóstwo”), so over the list stand the five places with what hangs on the
// one chosen, always in sight, then the search, the land and the rarities; the
// list begins with the trophy won last and grows a page at a time. A tap on a
// trophy hangs it at the place chosen, at once.

import { HOUSE, trophyPicture } from './house-art.js';
import { fill, h, icon } from './dom.js';
import { countOf, formatNumber } from './format.js';
import { t } from './i18n.js';
import { pickList } from './pick-list.js';
import { state } from './state.js';
import { toast } from './ui.js';

const PAGE = 24;
// Without its marks and letters' tails: "zolw" finds "Skorupa żółwia".
const folded = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[łŁ]/g, 'l').toLowerCase();
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const art = (id) => h('img', { class: 'house-trophy-art', src: trophyPicture(id), alt: '', width: 32, height: 32, decoding: 'async', loading: 'lazy', draggable: 'false' });

// The trophies `wanted` leaves of the list: { text, rarity, land }, each null or
// empty for any.
export function trophiesWanted(trophies, { text = '', rarity = null, land = null }) {
  const words = folded(text).split(/\s+/).filter(Boolean);
  return trophies.filter((one) => (!rarity || one.rarity === rarity) && (!land || one.land === land) && words.every((word) => folded(one.name).includes(word)));
}

/**
 * The parts of the window: { elements, draw }. `trophies`: what the house says
 * of them ({ held, next, wall }); `list`: a promise of { trophies, lands } (GET
 * /api/house/trophies); `picture(over)`: the picture of the room, drawn with the
 * wall it is given; `save(wall)`: keeps the wall, the trophies' creatures place
 * by place, and resolves to it as kept.
 */
export function wallParts({ trophies: { held, next, wall: hanging }, list, picture, save }) {
  let safe = hanging;
  let wall = hanging;
  let place = Math.max(0, wall.findIndex((hung) => !hung));
  let all = null;
  const wanted = { text: '', rarity: null, land: null };
  let size = PAGE;
  let kept = Promise.resolve();

  const piece = picture((_, { at, px }) =>
    HOUSE.wall.slice(0, wall.length).map((spot, index) =>
      h('button', { type: 'button', class: `house-spot${index === place ? ' is-on' : ''}`, 'aria-label': t('Miejsce {place}', { place: index + 1 }), vars: { ...at(spot), '--size': `${30 * px}px` }, onClick: () => choose(index) }),
    ),
  );
  const strip = h('div', { class: 'house-places', role: 'group', 'aria-label': t('Miejsca na ścianie') });
  const said = h('div', { class: 'house-place-said' });
  const count = h('strong', {});
  const narrow = h('div', { class: 'house-narrow' });
  const grid = h('div', { class: 'house-found' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));

  function choose(index) {
    place = index;
    drawWall();
  }
  // The wall as it will be, shown at once; the server keeps the last of several
  // quick taps, and what it refuses goes back to what hangs there.
  function hang(mine) {
    wall = mine;
    drawWall();
    drawFound();
    kept = kept.then(async () => {
      if (wall !== mine) return;
      try {
        safe = await save(mine.map((hung) => hung?.monster ?? null));
      } catch (error) {
        toast(error.message);
        if (wall !== mine) return;
        wall = safe;
        drawWall();
        drawFound();
      }
    });
  }
  // A trophy of the list to the place chosen, and the next empty place after
  // it; one that hangs already only shows where.
  function pick(trophy) {
    const there = wall.findIndex((hung) => hung?.monster === trophy.monster);
    if (there >= 0) return choose(there);
    const next = wall.map((hung, index) => (index === place ? trophy : hung));
    const empty = next.findIndex((hung) => !hung);
    if (empty >= 0) place = empty;
    hang(next);
  }

  function drawWall() {
    const hung = wall[place];
    fill(
      strip,
      wall.map((one, index) =>
        h(
          'button',
          { type: 'button', class: `house-place${index === place ? ' is-on' : ''}${one ? '' : ' house-place--empty'}`, 'aria-pressed': String(index === place), 'aria-label': one ? one.name : t('Puste miejsce {place}', { place: index + 1 }), onClick: () => choose(index) },
          one ? art(one.id) : h('span', { 'aria-hidden': 'true', text: '+' }),
        ),
      ),
    );
    fill(
      said,
      hung ? h('span', { class: 'house-place-name', text: hung.name }) : h('span', { class: 'muted', text: t('Puste miejsce. Wybierz trofeum z listy.') }),
      hung && h('button', { type: 'button', class: 'quiet-button', text: t('Zdejmij'), onClick: () => hang(wall.map((one, index) => (index === place ? null : one))) }),
    );
    count.textContent = t('Na ścianie: {count} z {places}', { count: wall.filter(Boolean).length, places: wall.length });
    piece.draw({ wall });
  }

  const chip = (text, on, press, color = null) =>
    h('button', { type: 'button', class: 'house-chip', 'aria-pressed': String(on), text, onClick: press, ...(color && { vars: { '--rarity': color } }) });
  const narrowed = (change) => {
    Object.assign(wanted, change);
    size = PAGE;
    drawFound();
  };
  function drawRarities(box) {
    const rarities = state.content.rarities.filter(({ id }) => all.trophies.some((one) => one.rarity === id));
    if (rarities.length < 2) return;
    fill(
      box,
      [{ id: null, color: null, forms: { pl: t('Wszystkie') } }, ...rarities].map(({ id, forms, color }) =>
        chip(capital(forms.pl), wanted.rarity === id, () => {
          narrowed({ rarity: id });
          drawRarities(box);
        }, color),
      ),
    );
  }
  // The search and the choices stand over the list and stay as it changes.
  function drawNarrow() {
    const field = h('input', { type: 'search', id: 'house-trophy-find', maxlength: '40', autocomplete: 'off', enterkeyhint: 'search', placeholder: t('Np. skóra'), 'aria-label': t('Szukaj trofeum'), onInput: () => narrowed({ text: field.value }) });
    const rarities = h('div', { class: 'house-chips', role: 'group', 'aria-label': t('Rzadkość') });
    drawRarities(rarities);
    const lands = all.lands.length > 1 && pickList({ id: 'house-trophy-land', label: t('Kraina'), options: [{ id: null, name: t('Każda kraina') }, ...all.lands], picked: null, onPick: (id) => narrowed({ land: id }) });
    fill(narrow, h('div', { class: `house-seek${lands ? ' house-seek--land' : ''}` }, h('div', { class: 'field' }, field), lands), rarities);
  }
  function drawFound() {
    if (!all) return;
    const found = trophiesWanted(all.trophies, wanted);
    const colors = Object.fromEntries(state.content.rarities.map(({ id, color }) => [id, color]));
    fill(
      grid,
      found.length === 0
        ? h('p', { class: 'muted', role: 'status', text: t('Nie masz takiego trofeum.') })
        : h(
            'ul',
            { class: 'house-trophies' },
            found.slice(0, size).map((one) => {
              const hung = wall.some((there) => there?.monster === one.monster);
              return h('li', {}, h('button', { type: 'button', class: `house-trophy${hung ? ' is-hung' : ''}`, 'aria-pressed': String(hung), vars: { '--rarity': colors[one.rarity] }, onClick: () => pick(one) }, art(one.id), h('span', { text: one.name }), hung && h('i', { 'aria-hidden': 'true' }, icon('check', { size: 11 }))));
            }),
          ),
      found.length > size &&
        h('button', {
          type: 'button',
          class: 'button button--world',
          text: t('Pokaż kolejne ({count})', { count: formatNumber(found.length - size) }),
          onClick: () => {
            size += PAGE;
            drawFound();
          },
        }),
    );
  }

  const trophies = countOf(held, 'trofeum', 'trofea', 'trofeów');
  list.then(
    (answer) => {
      all = answer;
      if (all.trophies.length > PAGE / 2) drawNarrow();
      drawFound();
    },
    (error) => fill(grid, h('p', { class: 'chat-error', role: 'status', text: error.message })),
  );
  return {
    draw: drawWall,
    elements: [
      piece.element,
      h('div', { class: 'house-count' }, count, h('p', { text: next ? t('Masz {trophies}. Jeszcze {left} do następnej skrzyni.', { trophies, left: formatNumber(next.left) }) : t('Masz {trophies}.', { trophies }) })),
      held > 0
        ? [h('div', { class: 'house-stand' }, strip, said), narrow, grid]
        : h('p', { class: 'sheet-text', text: t('Trofea zostawiają pokonane stwory. Elity, czempioni i poszukiwani robią to zawsze.') }),
    ],
  };
}
