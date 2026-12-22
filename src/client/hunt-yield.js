// „Co przyniesie wyprawa” (1578; the server's huntYieldView in hunts.js,
// the engine's hunt-yield.js; DECISIONS.md): under the threat on a place's
// screen, what an exploration of the length chosen brings on average when
// it goes as planned: the character's XP with its share of a level and the
// class's XP, the gold, the camp's resources, the materials it may bring in
// their rarities' colours, and how many of the place's creatures the
// Bestiariusz still misses. Asked of the server once for each length and
// set of choices, a moment after the slider stops, and kept while the page
// is open.

import { goldArt, resourceArt } from './art.js';
import { materialIcon } from './craft-table.js';
import { fill, h, icon } from './dom.js';
import { countOf, formatMinutes, formatNumber } from './format.js';
import { t } from './i18n.js';
import { call, state } from './state.js';

// The answers by the character's build, the place, the length and the
// choices: an answer, or the question on its way.
const answers = new Map();
const MOST_KEPT = 200;
// How long the slider rests before the server is asked.
const WAIT_MS = 350;

// The XP as the share of the next level: "2% poziomu", "<1% poziomu",
// past a whole level "130% poziomu".
function levelShare(xp, character) {
  const share = character.xpToNext > 0 ? xp / character.xpToNext : 0;
  return share < 0.01 ? t('<1% poziomu') : t('{share}% poziomu', { share: formatNumber(Math.round(share * 100)) });
}

// The place's creatures the Bestiariusz misses: "Bestiariusz: brakuje
// 1 stwora (elita)", or all known.
function bestiaryLine(place, character) {
  const dangers = place.dangers ?? [];
  if (dangers.length === 0) return null;
  const met = new Set(character.met ?? []);
  const missing = dangers.filter((danger) => !met.has(danger.monsterId));
  if (missing.length === 0) return h('li', {}, icon('book', { size: 20 }), h('small', { text: t('Bestiariusz: znasz wszystkie stwory stąd') }), icon('check', { size: 16 }));
  const elite = missing.some((danger) => danger.elite);
  const champion = missing.some((danger) => danger.champion);
  const rare = elite && champion ? t('elita i czempion') : elite ? t('elita') : champion ? t('czempion') : '';
  const count = countOf(missing.length, 'stwora', 'stworów', 'stworów');
  return h(
    'li',
    {},
    icon('book', { size: 20 }),
    h('small', { text: rare ? t('Bestiariusz: brakuje {count} ({rare})', { count, rare }) : t('Bestiariusz: brakuje {count}', { count }) }),
  );
}

// The frame and its `show`, called with every change of the length or of
// the choices that change the rewards (`query`: "&avoid=1&hard=1&meal=…").
// `told` hears each answer shown, null for none (explore-compact.js).
export function yieldBox({ told = null } = {}) {
  const note = h('span', { class: 'hunt-yield-note' });
  const list = h('ul', { class: 'hunt-yield-list' });
  const element = h(
    'section',
    { class: 'hunt-yield', 'aria-label': t('Co przyniesie wyprawa'), hidden: true },
    h('p', { class: 'hunt-yield-head' }, h('span', { class: 'hunt-yield-title', text: t('Co przyniesie wyprawa') }), note),
    list,
  );
  let timer = null;
  let wanted = '';

  function render(found, place) {
    element.classList.remove('hunt-yield--loading');
    told?.(found ?? null);
    // None of the samples went as planned: the threat above says why.
    if (!found) {
      element.hidden = true;
      return;
    }
    const character = state.character;
    const resources = state.content.resources.filter((resource) => found.resources?.[resource.id] > 0);
    element.hidden = false;
    fill(
      list,
      h(
        'li',
        {},
        h('b', { text: t('ok. {xp} XP', { xp: formatNumber(found.xp) }) }),
        // How far one exploration usually goes from the average (#244).
        found.xpRange?.[1] > found.xpRange?.[0] &&
          h('small', { class: 'hunt-yield-range', text: t('zwykle {low}–{high}', { low: formatNumber(found.xpRange[0]), high: formatNumber(found.xpRange[1]) }) }),
        h(
          'small',
          {
            text:
              found.classXp === found.xp
                ? t('{share}, tyle samo XP klasy', { share: levelShare(found.xp, character) })
                : t('{share}, {classXp} XP klasy', { share: levelShare(found.xp, character), classXp: formatNumber(found.classXp) }),
          },
        ),
      ),
      h(
        'li',
        { class: 'hunt-yield-haul' },
        found.gold > 0 && h('span', { class: 'hunt-yield-gold' }, goldArt(20), h('b', { text: t('ok. {count} złota', { count: formatNumber(found.gold) }) })),
        resources.map((resource) =>
          h(
            'span',
            { class: 'hunt-yield-resource', 'aria-label': `${resource.name}: ${formatNumber(found.resources[resource.id])}` },
            resourceArt(resource.id, 20),
            formatNumber(found.resources[resource.id]),
          ),
        ),
      ),
      found.materials?.length > 0 &&
        h(
          'li',
          {},
          h(
            'span',
            { class: 'hunt-yield-materials' },
            found.materials.map((material) =>
              h(
                'span',
                { class: 'hunt-yield-material', title: material.label, 'aria-label': material.label, vars: { '--rarity': material.color } },
                materialIcon(material, 32),
                h('span', { text: material.rarityName }),
              ),
            ),
          ),
        ),
      bestiaryLine(place, character),
    );
  }

  function show({ place, minutes, query, build }) {
    const key = `${build}|${place.id}|${minutes}|${query}`;
    wanted = key;
    note.textContent = t('średnio, przy {time} i pełnym HP', { time: formatMinutes(minutes) });
    const known = answers.get(key);
    clearTimeout(timer);
    if (known && !(known instanceof Promise)) {
      render(known.yield, place);
      return;
    }
    element.classList.add('hunt-yield--loading');
    timer = setTimeout(() => {
      const asked = known ?? call('GET', `/api/hunts/yield?area=${encodeURIComponent(place.id)}&minutes=${minutes}${query}`);
      if (!known) {
        if (answers.size >= MOST_KEPT) answers.delete(answers.keys().next().value);
        answers.set(key, asked);
      }
      asked.then(
        (answer) => {
          answers.set(key, answer);
          if (wanted === key) render(answer.yield, place);
        },
        () => {
          answers.delete(key);
          if (wanted === key) element.hidden = true;
        },
      );
    }, WAIT_MS);
  }

  return { element, show };
}
