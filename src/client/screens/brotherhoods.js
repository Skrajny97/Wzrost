// The Świat and the Teren Bractw (#366; 1797, 2243), where BROTHERHOODS is on
// and the page has the glade (state.content.brotherhoodsGlade):
// - the Osada's tab becomes the Świat, a board of two squares, the Osada
//   and the Teren Bractw (square-doors.js), as the Walka's;
// - the Teren Bractw is the glade beyond the Rozstaje with the four huts cut
//   open and their people (huts-view.js);
// - the Łowisko, below it, lists the creatures met whose trophies the
//   character lacks, by the places of their hunts, and sets out on the hunt
//   for one (2249 B with the author's change; hunting-ground.js in the
//   engine).

import { brotherhoodPlaceArt, monsterSprite, trophySprite } from '../art.js';
import { fill, h, icon } from '../dom.js';
import { formatMinutes } from '../format.js';
import { leaveView, openView } from '../history.js';
import { howButton } from '../how.js';
import { suppliesHow, supplyPickers } from '../hunt-supplies.js';
import { mountHuts } from '../huts-view.js';
import { t } from '../i18n.js';
import { squareDoors } from '../square-doors.js';
import { call, isUnlocked, state } from '../state.js';
import { closeSheet, openSheet, pageHeading, systemPanel, withButton } from '../ui.js';

export const WORLD = '#/swiat';
export const GROUNDS = '#/bractwa';
const WORLD_KEY = 'swiat'; // the Osada and the Teren Bractw lie one view below the Świat
const GROUNDS_KEY = 'bractwa'; // the Łowisko lies one view below the glade
// The Łowisko's address below the glade's.
const HUNTING_GROUND = 'hunting-ground';

// Whether the Osada's tab is the Świat: the Bractwa module is on.
export const worldOn = () => Boolean(state.content?.brotherhoodsGlade) && isUnlocked('settlement');

// The Świat (1797): the Osada and the Teren Bractw as squares, each with
// its gold dot while something waits there.
export function mountWorld(container) {
  if (!worldOn()) {
    location.replace('#/osada');
    return {};
  }
  const draw = () => {
    const glade = state.content.brotherhoodsGlade;
    const grounds = Boolean(state.character?.brotherhoodsWaiting);
    const osada = Boolean(state.character?.osadaWaiting);
    fill(
      container,
      pageHeading(t('Świat')),
      squareDoors(
        [
          { id: 'osada', art: 'world-settlement', name: t('Osada'), hash: '#/osada', dot: osada ? t('coś czeka') : null },
          { id: 'bractwa', art: 'world-brotherhoods', name: glade.name, hash: GROUNDS, dot: grounds ? t('coś czeka') : null },
        ],
        { label: t('Świat'), guide: 'world', open: (event, hash) => openView(event, hash, WORLD_KEY) },
      ),
    );
  };
  draw();
  return { update: draw };
}

// The Teren Bractw: the glade, or the Łowisko.
export function mountGrounds(container, { params = {}, navigate = null } = {}) {
  if (!worldOn()) {
    location.replace('#/osada');
    return {};
  }
  const glade = state.content.brotherhoodsGlade;
  if (!params.place) return mountHuts(container, { title: glade.name, back: WORLD });
  if (params.place !== HUNTING_GROUND) {
    location.replace(GROUNDS);
    return {};
  }
  const place = glade.huntingGround;
  // The hunt and its creatures (/api/brotherhoods/hunting-ground).
  let ground = null;
  let failure = null;
  let gone = false;

  async function load() {
    try {
      ground = (await call('GET', '/api/brotherhoods/hunting-ground')).huntingGround;
      failure = null;
    } catch (error) {
      failure = error;
    }
    if (!gone) render();
  }

  // The heading with „Powrót” to the glade.
  const heading = () =>
    h(
      'div',
      { class: 'page-heading page-heading--back' },
      h('div', { class: 'page-heading-text' }, h('h1', { class: 'page-title', tabindex: '-1', text: place.name }), h('p', { class: 'page-subtitle', text: place.description })),
      h('button', { type: 'button', class: 'button button--system back-button', onClick: () => leaveView(GROUNDS, 1, GROUNDS_KEY) }, icon('back', { size: 20 }), t('Powrót')),
    );

  // A place's levels, as at the Walka's Bestiariusz.
  const levelsOf = (area) =>
    area.minLevel === area.maxLevel ? t('poz. {level}', { level: area.minLevel }) : t('poz. {min}–{max}', { min: area.minLevel, max: area.maxLevel });
  const awayText = () => t('Twoja postać jest teraz w drodze. Na łowy pójdzie, gdy wróci.');

  // The Łowisko (2249 B with the author's change; hunting-ground.js in the
  // engine): the creatures met whose trophies the character lacks, by the
  // places of their hunts in the order of their levels, each a row as in
  // the Bestiariusz with its trophy beside it; a tap shows its hunt.
  function creaturesView() {
    const groups = [];
    for (const creature of ground.creatures) {
      const last = groups.at(-1);
      if (last?.area.id === creature.area.id) last.creatures.push(creature);
      else groups.push({ area: creature.area, creatures: [creature] });
    }
    const art = brotherhoodPlaceArt(HUNTING_GROUND);
    fill(
      container,
      heading(),
      h(
        'section',
        { class: 'card brotherhoods-hunt-intro' },
        art && h('span', { class: 'brotherhoods-hunt-art' }, art),
        h(
          'div',
          { class: 'brotherhoods-hunt-how' },
          h('p', { text: t('Wybierz stwora, którego trofeum jeszcze nie masz. Łowy trwają {time}, a w każdej walce spotkasz tylko jego. Za wygraną na pewno zgarniesz jego trofeum.', { time: formatMinutes(ground.minutes) }) }),
          state.character?.activity && h('p', { class: 'muted', text: awayText() }),
        ),
      ),
      groups.length === 0
        ? systemPanel(t('Nie masz teraz na kogo polować. Znajdziesz tu stwory, które już znasz, ale nie masz jeszcze ich trofeów.'))
        : groups.map((group) =>
            h(
              'section',
              { class: 'card brotherhoods-hunt-place' },
              h('h2', { class: 'section-title', text: group.area.name }),
              h('p', { class: 'muted brotherhoods-hunt-levels', text: levelsOf(group.area) }),
              h(
                'ul',
                { class: 'danger-list' },
                group.creatures.map((creature) =>
                  h(
                    'li',
                    { class: 'danger-row' },
                    h(
                      'button',
                      { type: 'button', class: 'brotherhoods-hunt-pick', onClick: () => huntSheet(creature) },
                      h('span', { class: 'danger-art' }, monsterSprite(creature.id) ?? icon('beast', { size: 28 })),
                      h(
                        'span',
                        { class: 'danger-text' },
                        h('span', { class: 'danger-name', text: creature.name }),
                        h('span', { class: 'danger-meta', text: t('Trofeum: {trophy}', { trophy: creature.trophy.name }) }),
                      ),
                      h('span', { class: 'danger-trophy', 'aria-hidden': 'true' }, trophySprite(creature.trophy.id)),
                    ),
                  ),
                ),
              ),
            ),
          ),
    );
  }

  // A creature's hunt: its place, its trophy with its words, the hunt's
  // length, the potions to take as in "Opcje wyprawy" (hunt-supplies.js,
  // the choice kept for the Walka's explorations too) and „Wyrusz na
  // łowy”, after which the Walka shows the hunt under way.
  function huntSheet(creature) {
    const away = Boolean(state.character?.activity);
    const { potions } = supplyPickers(state.character);
    potions?.update(ground.minutes);
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Łowy: {creature}', { creature: creature.name }) }),
      h(
        'div',
        { class: 'brotherhoods-hunt-sheet' },
        h('span', { class: 'danger-art brotherhoods-hunt-creature' }, monsterSprite(creature.id) ?? icon('beast', { size: 28 })),
        h(
          'div',
          { class: 'brotherhoods-hunt-facts' },
          h('p', { class: 'brotherhoods-hunt-where', text: `${creature.area.name} · ${levelsOf(creature.area)}` }),
          h(
            'p',
            { class: 'brotherhoods-hunt-trophy' },
            h('span', { class: 'danger-trophy', 'aria-hidden': 'true' }, trophySprite(creature.trophy.id)),
            h('span', {}, h('strong', { text: creature.trophy.name }), creature.trophy.description && h('span', { class: 'muted', text: ` ${creature.trophy.description}` })),
          ),
        ),
      ),
      h('p', { class: 'muted', text: t('Łowy trwają {time}, a w każdej walce spotkasz tylko tego stwora. Za wygraną na pewno zgarniesz jego trofeum, a do tego złoto, XP i łupy jak z eksploracji.', { time: formatMinutes(ground.minutes) }) }),
      potions && h('div', { class: 'brotherhoods-hunt-potions' }, potions.element, howButton({ ...suppliesHow({ potions }), back: () => huntSheet(creature) })),
      away && h('p', { class: 'muted', text: awayText() }),
      h('button', {
        type: 'button',
        class: 'button button--world',
        disabled: away,
        text: t('Wyrusz na łowy'),
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            const answer = await call('POST', '/api/brotherhoods/hunting-ground', {
              monsterId: creature.id,
              ...(potions && { potions: potions.taken(), healBelow: potions.below() }),
            });
            state.character = answer.character;
            closeSheet();
            if (navigate) navigate('#/walka');
            else location.hash = '#/walka';
          }),
      }),
    );
  }

  function render() {
    if (failure) return fill(container, heading(), systemPanel(failure.message));
    if (!ground) return fill(container, heading(), h('p', { class: 'muted', text: t('Wczytywanie…') }));
    return creaturesView();
  }

  render();
  load();
  return {
    update: render,
    unmount() {
      gone = true;
    },
  };
}
