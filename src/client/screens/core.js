// The Rdzeń, a tab of the Postać (src/server/core.js; DECISIONS.md,
// "Labirynt Systemu i Rdzeń", 858–865), once the character has beaten its
// first guardian of the Labirynt Systemu; before it, the locked tab's words
// (screens/locked.js). The Rdzeń's picture with its sockets, each absorbed
// Artefakt in its element's colour over as many sockets as it takes, the
// free ones empty (858 v2 A: the sockets, no number); the resonance of the
// elements, the gem set in it (in the Szlifiernia), the Odłamki and what
// the whole Rdzeń gives; an absorbed Artefakt opens with a tap on its
// sockets (Ulepsz, Rozpuść; 1.12.2026), and below the Artefakty of the
// Skrytka Rdzenia (Wchłoń, Ulepsz, Rozbij), with the tabs of their sizes
// over the list. In the simplified mode (#341; the author, 15.12.2026: „W
// trybie uproszczonym trzeba byłoby jakoś jeszcze uprościć Rdzeń.”) by the
// Moc instead of its numbers: what the Rdzeń gives, what each Artefakt adds
// or would add, „Wchłoń najlepsze” and „Ulepsz najlepiej” for a tap, the
// Skrytka the best first, and the numbers under „Szczegóły”. Under each
// number of an Artefakt its rarity's range, and on its card whether its
// numbers have the gem of the Rdzeń in them (16.12.2026). The words are
// shown in the page's language (t(), i18n.js).

import { labyrinthArt } from '../art.js';
import { fill, h, icon } from '../dom.js';
import { countOf, formatNumber } from '../format.js';
import { t } from '../i18n.js';
import { buildLocked, buildLockedText, call, isUnlocked, state } from '../state.js';
import { closeSheet, confirmAction, howItWorks, openSheet, systemLink, systemPanel, toast, withButton } from '../ui.js';
import { detailsFold, powerChange } from '../power.js';
import { playSound } from '../sound.js';
import { sortButtons } from './character.js';
import { lockedScreen } from './locked.js';
import { artifactPlaceholder } from '../labyrinth.js';

const ART = 32;
const CORE_ART = 96;

// The tabs over each list of Artefakty, in the look of the bag's (a player,
// 29.11.2026: „w rdzeniu fajnie gdyby były zakładki (takie jak w
// ekwipunku) na rdzenie i podział duże, średnie małe”): all of them, then
// the large, the medium and the small ones (an Artefakt's `size`), each
// with how many it holds, and the line of a tab with none, for the
// absorbed ones and for the Skrytka's.
const SIZE_TABS = [
  { id: 'all', name: () => t('Wszystkie'), counted: (count) => t('Wszystkie ({count})', { count }) },
  {
    id: 'large',
    name: () => t('Duże'),
    counted: (count) => t('Duże ({count})', { count }),
    none: (absorbed) => (absorbed ? t('Rdzeń nie ma dużych Artefaktów.') : t('W Skrytce nie ma dużych Artefaktów.')),
  },
  {
    id: 'medium',
    name: () => t('Średnie'),
    counted: (count) => t('Średnie ({count})', { count }),
    none: (absorbed) => (absorbed ? t('Rdzeń nie ma średnich Artefaktów.') : t('W Skrytce nie ma średnich Artefaktów.')),
  },
  {
    id: 'small',
    name: () => t('Małe'),
    counted: (count) => t('Małe ({count})', { count }),
    none: (absorbed) => (absorbed ? t('Rdzeń nie ma małych Artefaktów.') : t('W Skrytce nie ma małych Artefaktów.')),
  },
];
// Which tab each list shows, remembered while the page is open (as the
// bag's, screens/character.js).
const sizeTab = { absorbed: 'all', stored: 'all' };

// "Sortuj:" over the Skrytka (a player through the author, 13.12.2026:
// „brakuje możliwości sortowania posiadanych artefaktów według ich
// rzadkości” and „również według rodzaju”): as the game keeps them (the
// oldest first), the rarest first, or by element, the kind of an Artefakt
// ("Artefakt ognia", "Artefakt mrozu"…) in the game's order of elements,
// the rarest first within each. Among equal ones the bigger come first,
// then the game's order: never by upgrade, so a card tapped "Ulepsz" stays
// in its place. The choice is kept on the device, as the bag's.
const CORE_SORTS = [
  { id: 'order', label: () => t('Kolejność') },
  { id: 'rarity', label: () => t('Rzadkość') },
  { id: 'element', label: () => t('Żywioł') },
];
const CORE_SORT_KEY = 'insight-core-sort';
let coreSort = 'order';
try {
  const kept = localStorage.getItem(CORE_SORT_KEY);
  if (CORE_SORTS.some((one) => one.id === kept)) coreSort = kept;
} catch {
  // Without storage the Skrytka keeps the game's order.
}

// The Artefakty of a list in the order chosen; ties keep the game's order.
function sortArtifacts(artifacts) {
  if (coreSort === 'order') return artifacts;
  const rarity = (artifact) => state.content.rarities.findIndex((one) => one.id === artifact.rarity);
  const elements = state.content.elements ?? [];
  const element = (artifact) => {
    const at = elements.findIndex((one) => one.id === artifact.element);
    return at < 0 ? elements.length : at;
  };
  const byRarity = (a, b) => rarity(b) - rarity(a) || b.sockets - a.sockets;
  return [...artifacts].sort(coreSort === 'rarity' ? byRarity : (a, b) => element(a) - element(b) || byRarity(a, b));
}

// The Artefakty of the Rdzeń's sockets: one element after another, as the
// game lists them, the rarest first in each, then the bigger, then the one
// upgraded higher (a moderator, 27.12.2026: „wszystkie ogniste potem
// trucizny itd”, „wkurza to jak są tak losowo rozstawione”).
function inSockets(artifacts) {
  const rarity = (artifact) => (state.content.rarities ?? []).findIndex((one) => one.id === artifact.rarity);
  const elements = state.content.elements ?? [];
  const element = (artifact) => {
    const at = elements.findIndex((one) => one.id === artifact.element);
    return at < 0 ? elements.length : at;
  };
  return [...artifacts].sort((a, b) => element(a) - element(b) || rarity(b) - rarity(a) || b.sockets - a.sockets || b.upgrade - a.upgrade);
}

// A change of the Moc the Rdzeń brings, as the page shows it: whole from ten
// on, to the tenth from one, to the hundredth below it (an Artefakt adds less
// than a whole Moc, a level of upgrade a tenth of that; the server gives it
// to the hundredth).
const coreChange = (change) => powerChange(Math.abs(change) >= 10 ? Math.round(change) : Math.abs(change) >= 1 ? Math.round(change * 10) / 10 : change);

// An Artefakt's traits and ability with their numbers, each number with its
// rarity's range under it, at the Artefakt's size and upgrade, as the
// server gives it (the author, 16.12.2026: „Zakresy powinny być różne i
// wraz z poziomem rzadkości - Artefakty silniejsze”).
function traitList(artifact) {
  const range = (text) => text && h('span', { class: 'core-range muted small', text: t('Zakres rzadkości: {range}', { range: text }) });
  return h(
    'ul',
    { class: 'core-traits' },
    artifact.traits.map((trait) => h('li', {}, trait.text, range(trait.range))),
    artifact.ability && h('li', { class: 'core-ability' }, h('strong', { text: `${artifact.ability.name}: ` }), artifact.ability.text, range(artifact.ability.range)),
  );
}

// How high in its rarity's range an Artefakt's numbers were drawn: the bar of
// it, and on a card the share with it (a player through the author,
// 23.12.2026: it stood only in the Synteza, „Byłoby to przydatne pod kątem
// wyboru samego artefaktu. Tak samo już wchłonięte artefakty nie pokazują
// poziomu wartości, a chętnie bym powymieniała wszystkie słabsze”).
const rollShare = (artifact) => Math.round((artifact.roll ?? 0) * 100);
const rollBar = (artifact, className = '') => h('span', { class: ['core-roll', className].filter(Boolean).join(' '), vars: { '--rarity': artifact.rarityColor, '--roll': `${rollShare(artifact)}%` }, 'aria-hidden': 'true' });
const rollNote = (artifact) => h('div', { class: 'core-roll-note muted small' }, h('span', { text: t('Wylosowane wartości: {percent}% zakresu', { percent: rollShare(artifact) }) }), rollBar(artifact));

// Whether an Artefakt's numbers have the gem of the Rdzeń in them, where the
// Rdzeń has one: those absorbed have, those of the Skrytka not yet (a
// moderator, 16.12.2026, of a pospolity Artefakt in the Rdzeń and a rzadki
// one in the Skrytka, both at 0,20%: „Czy to normalne?”).
function gemNote(artifact, gem) {
  if (artifact.gem > 0) return h('p', { class: 'muted small core-gem-note', text: t('Wartości z klejnotem Rdzenia: +{bonus}%.', { bonus: Math.round(artifact.gem * 100) }) });
  if (gem?.bonus > 0) return h('p', { class: 'muted small core-gem-note', text: t('Wartości bez klejnotu Rdzenia: po wchłonięciu wzrosną o {bonus}%.', { bonus: Math.round(gem.bonus * 100) }) });
  return null;
}

export function mountCore(container, options) {
  if (!isUnlocked('core')) return lockedScreen('core', 'Rdzeń')(container, options);
  let view = null;
  let gone = false;
  // The Synteza (#422) while it is open over the Skrytka: the rarity shown
  // and the ids of the Artefakty marked; null while the Skrytka shows its
  // list. The Skrytka's card draws itself anew (redrawStash).
  let synthesis = null;
  let redrawStash = null;

  const heading = () => h('div', { class: 'page-heading' }, h('h1', { class: 'page-title', tabindex: '-1', text: t('Rdzeń') }));

  function show(message) {
    if (gone) return;
    if (message) {
      fill(container, heading(), systemPanel(message));
      return;
    }
    const away = buildLocked(state.character);
    // The server counts the Rdzeń by the Moc in the simplified mode alone.
    const simple = Boolean(view.power);
    fill(
      container,
      heading(),
      coreCard(simple),
      away && systemPanel(buildLockedText(state.character, t('Artefakty w Rdzeniu zmienisz'))),
      simple ? numbersCard() : [resonanceCard(), effectsCard()],
      listCard(t('Skrytka Rdzenia'), view.stored, false, t('Skrytka jest pusta. Artefakty zostawiają strażnicy Labiryntu Systemu i czempioni Wież.'), simple),
      h(
        'section',
        { class: 'card towers-intro' },
        // The explanation in short points, one thing each (the author,
        // 14.11.2026: „ten opis jest niezrozumiały, pierwsze zdanie pod Jak to
        // działa w ogóle jakies kalekie”; „po co pisac nigdy mniej niż 3, skoro
        // Rdzeń odblokowuje sie na 30tym?”).
        howItWorks(t('Artefakty z Labiryntu Systemu wchłaniasz do Rdzenia na stałe. Każdy daje postaci cechy swojego żywiołu.'), [
          t('Gniazda: Rdzeń ma jedno gniazdo na każde {per} poziomów postaci.', { per: view.perSockets }),
          t('Wielkość: mały Artefakt zajmuje 1 gniazdo i ma 1 cechę. Średni zajmuje 2 gniazda i ma 2 cechy. Duży zajmuje 3 gniazda i ma 2 cechy oraz zdolność.'),
          t('Rzadkość: każda rzadkość ma swój zakres wartości, a im wyższa rzadkość, tym wyższy zakres. Wartości Artefaktu losują się z tego zakresu, gdy go zdobywasz.'),
          t('Ulepszanie: Odłamki ulepszają Artefakt aż do +10 i to zawsze się udaje. Każdy stopień to +10% do jego wartości. Odłamki zdobędziesz z Labiryntu lub dodatkowe – rozbijając Artefakt ze Skrytki.'),
          t('Rezonans: 2, 4 i 6 Artefaktów tego samego żywiołu dają coraz większą premię tego żywiołu.'),
          t('Klejnot: klejnot oprawiony w Rdzeń w Szlifierni podnosi wartości wszystkich Artefaktów w Rdzeniu.'),
          t('Rozpuszczanie: Artefakt zostaje w Rdzeniu, dopóki go nie rozpuścisz. Wtedy znika, a Ty odzyskujesz połowę Odłamków włożonych w jego ulepszanie.'),
          t('Artefakty i Odłamki należą tylko do tej postaci.'),
          simple && t('„Wchłoń najlepsze” i „Ulepsz najlepiej” wybierają za Ciebie to, co najbardziej podniesie Moc postaci.'),
        ].filter(Boolean)),
      ),
    );
  }

  // The Rdzeń's picture over its sockets: each absorbed Artefakt over its
  // sockets in its element's colour, then the free sockets; the Odłamki and
  // the gem beside it.
  // An absorbed Artefakt shows only as its picture in its sockets, and a tap
  // on them opens its traits, ability, upgrade and Rozpuść (the author,
  // 1.12.2026: „Wchłonięte Artefakty w Rdzeniu powinny być reprezentowane
  // tylko graficznie a ich statystyki itp wyświetlane po kliknięciu w
  // zajmowane przez nie gniazda”, so that they no longer look like the
  // Skrytka's list).
  function coreCard(simple = false) {
    // Each in its rarity's frame with its upgrade on a badge (#510): which
    // to swap shows at a glance.
    const taken = inSockets(view.absorbed).map((artifact) => {
      const name = `${artifact.upgrade > 0 ? `${artifact.name} +${artifact.upgrade}` : artifact.name} (${artifact.rarityName})`;
      const chip = h(
        'button',
        {
          type: 'button',
          class: `core-socket core-socket--taken core-socket--${artifact.sockets}`,
          title: name,
          'aria-label': t('{name}: zobacz cechy', { name }),
          vars: { '--element': artifact.color, '--rarity': artifact.rarityColor },
          onClick: () => openAbsorbed(artifact),
        },
        labyrinthArt(`artifact-${artifact.element}`, 24, artifactPlaceholder(artifact.color)),
        rollBar(artifact, 'core-socket-roll'),
        artifact.upgrade > 0 && h('span', { class: 'core-socket-level', 'aria-hidden': 'true', text: `+${artifact.upgrade}` }),
      );
      return chip;
    });
    const free = Array.from({ length: view.free }, () => h('span', { class: 'core-socket core-socket--free', 'aria-hidden': 'true' }));
    const corePicture = labyrinthArt('core', CORE_ART, h('span', { class: 'core-placeholder' }, icon('core', { size: 56 })));
    return h(
      'section',
      { class: 'card core-card', 'aria-label': t('Rdzeń') },
      h('div', { class: 'core-picture' }, corePicture),
      h('div', { class: 'core-sockets', role: 'group', 'aria-label': t('Gniazda Rdzenia: zajęte przez Artefakty i wolne') }, taken, free),
      h('p', {
        class: 'muted small core-sockets-hint',
        text:
          view.absorbed.length > 0
            ? `${t('Ramka pokazuje rzadkość Artefaktu, liczba ulepszenie, a pasek to, jak wysoko wylosowały się jego wartości.')} ${simple ? t('Stuknij Artefakt w gnieździe, żeby zobaczyć, ile daje Mocy.') : t('Stuknij Artefakt w gnieździe, żeby zobaczyć jego cechy.')}`
            : t('Rdzeń nie ma jeszcze Artefaktów. Wchłoń je ze Skrytki poniżej.'),
      }),
      simple && view.absorbed.length > 0 && h('p', { class: 'core-power' }, h('span', { text: t('Rdzeń daje postaci Mocy:') }), ' ', coreChange(view.power.core)),
      h(
        'div',
        { class: 'core-stock' },
        h('span', { class: 'core-shards' }, labyrinthArt('shards', ART, h('span', { class: 'shards-placeholder' }, icon('ore', { size: 20 }))), h('span', { text: t('Odłamki Rdzenia: {count}', { count: formatNumber(view.shards) }) })),
        h(
          'span',
          { class: 'core-gem' },
          view.gem
            ? h('span', { class: 'item-name', vars: { '--rarity': view.gem.color }, text: t('Klejnot: {gem}, +{bonus}% wartości Artefaktów', { gem: view.gem.name, bonus: Math.round(view.gem.bonus * 100) }) })
            : t('Bez klejnotu. Oprawisz go w Szlifierni.'),
        ),
      ),
      !view.gem && state.character.professions?.jewelcrafting && systemLink('#/profesje/jubilerstwo', t('Do Szlifierni')),
      simple && bestButtons(),
    );
  }

  // „Wchłoń najlepsze” while a free socket can take an Artefakt of the
  // Skrytka that raises the Moc, and „Ulepsz najlepiej” while the Odłamki
  // pay for a level that does (#341); each opens its plan.
  function bestButtons() {
    const away = buildLocked(state.character);
    const absorb = view.free > 0 && view.stored.some((artifact) => artifact.fits && artifact.power > 0);
    const upgrade = view.absorbed.some((artifact) => artifact.upgradePower > 0 && artifact.nextCost !== null && artifact.nextCost <= view.shards);
    if (!absorb && !upgrade) return null;
    return h(
      'div',
      { class: 'core-best' },
      absorb && h('button', { type: 'button', class: 'button button--system button--small', disabled: away, text: t('Wchłoń najlepsze'), onClick: (event) => withButton(event.currentTarget, absorbBest) }),
      upgrade && h('button', { type: 'button', class: 'button button--system button--small', disabled: away, text: t('Ulepsz najlepiej'), onClick: (event) => withButton(event.currentTarget, upgradeBest) }),
    );
  }

  // An Artefakt in a plan's list: its picture, its name in its rarity's
  // colour and a line under it.
  function pickLine(artifact, name, line) {
    return h(
      'span',
      { class: 'core-artifact-head core-pick' },
      labyrinthArt(`artifact-${artifact.element}`, ART, artifactPlaceholder(artifact.color)),
      h('span', { class: 'core-artifact-title' }, h('span', { class: 'item-name', vars: { '--rarity': artifact.rarityColor }, text: name }), h('span', { class: 'muted small', text: line })),
    );
  }

  // The plan of „Wchłoń najlepsze”: the Artefakty it absorbs, each with its
  // share of the rise, the Moc before and after; on a tap it absorbs them,
  // or, when the Rdzeń changed meanwhile, shows the plan anew.
  async function absorbBest() {
    const plan = await call('GET', '/api/core/best-absorb');
    if (plan.picks.length === 0) {
      toast(t('Żaden Artefakt ze Skrytki nie podniesie teraz Mocy postaci.'));
      return;
    }
    const absorb = async () => {
      let result;
      try {
        result = await call('POST', '/api/core/best-absorb', { ids: plan.picks.map((pick) => pick.id) });
      } catch (error) {
        if (error.code !== 'picks_changed') throw error;
        toast(error.message);
        closeSheet();
        return absorbBest();
      }
      view = result.core;
      closeSheet();
      show();
      toast(t('Wchłonięto: {artifacts}. Moc postaci: {power}.', { artifacts: countOf(plan.picks.length, 'Artefakt', 'Artefakty', 'Artefaktów'), power: formatNumber(view.power?.now ?? plan.after) }));
    };
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Wchłoń najlepsze') }),
      h('p', { class: 'best-total' }, h('span', { text: t('Moc postaci: {before} → {after}', { before: formatNumber(plan.before), after: formatNumber(plan.after) }) }), ' ', powerChange(plan.after - plan.before)),
      h(
        'ul',
        { class: 'item-list best-picks' },
        plan.picks.map((pick) =>
          h(
            'li',
            { class: 'best-pick' },
            pickLine(pick, pick.upgrade > 0 ? `${pick.name} +${pick.upgrade}` : pick.name, t('{rarity} · gniazda: {sockets}', { rarity: pick.rarityName, sockets: pick.sockets })),
            coreChange(pick.change),
          ),
        ),
      ),
      h('p', { class: 'muted', text: t('Wchłonięte Artefakty zajmą gniazda Rdzenia na stałe. Zwolnisz je, tylko rozpuszczając je.') }),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }),
        h('button', { type: 'button', class: 'button button--system', text: t('Wchłoń'), onClick: (event) => withButton(event.currentTarget, absorb) }),
      ),
    );
  }

  // The plan of „Ulepsz najlepiej”: each absorbed Artefakt it upgrades, from
  // which level to which, for how many Odłamki and with its share of the
  // rise; the Odłamki and the Moc before and after. On a tap as absorbBest.
  async function upgradeBest() {
    const plan = await call('GET', '/api/core/best-upgrade');
    if (plan.steps.length === 0) {
      toast(t('Odłamki nie podniosą teraz Mocy postaci.'));
      return;
    }
    const upgrade = async () => {
      let result;
      try {
        result = await call('POST', '/api/core/best-upgrade', { levels: Object.fromEntries(plan.steps.map((step) => [step.id, step.to])) });
      } catch (error) {
        if (error.code !== 'picks_changed') throw error;
        toast(error.message);
        closeSheet();
        return upgradeBest();
      }
      view = result.core;
      closeSheet();
      show();
      toast(t('Ulepszono: {artifacts}. Moc postaci: {power}.', { artifacts: countOf(plan.steps.length, 'Artefakt', 'Artefakty', 'Artefaktów'), power: formatNumber(view.power?.now ?? plan.after) }));
    };
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Ulepsz najlepiej') }),
      h('p', { class: 'best-total' }, h('span', { text: t('Moc postaci: {before} → {after}', { before: formatNumber(plan.before), after: formatNumber(plan.after) }) }), ' ', powerChange(plan.after - plan.before)),
      h('p', { class: 'muted', text: t('Odłamki Rdzenia: {before} → {after}', { before: formatNumber(plan.shards), after: formatNumber(plan.shards - plan.cost) }) }),
      h(
        'ul',
        { class: 'item-list best-picks' },
        plan.steps.map((step) =>
          h('li', { class: 'best-pick' }, pickLine(step, step.name, t('+{from} → +{to} · {cost} Odł.', { from: step.from, to: step.to, cost: formatNumber(step.cost) })), coreChange(step.change)),
        ),
      ),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }),
        h('button', { type: 'button', class: 'button button--system', text: t('Ulepsz'), onClick: (event) => withButton(event.currentTarget, upgrade) }),
      ),
    );
  }

  // The simplified mode's numbers of the whole Rdzeń, its resonance and what
  // it gives, folded under „Szczegóły” (#341).
  function numbersCard() {
    const parts = [resonanceCard(true), effectsCard(true)].filter(Boolean);
    if (parts.length === 0) return null;
    return h('section', { class: 'card core-numbers' }, detailsFold(t('Szczegóły: wszystkie liczby'), parts, { keep: 'core' }));
  }

  function resonanceCard(folded = false) {
    if (view.resonance.length === 0) return null;
    return h(
      folded ? 'div' : 'section',
      { class: folded ? 'core-resonance' : 'card core-resonance', 'aria-labelledby': 'core-resonance-title' },
      h('h2', { class: 'section-title', id: 'core-resonance-title', text: t('Rezonans') }),
      h(
        'ul',
        { class: 'core-resonance-list' },
        view.resonance.map((one) => {
          const dot = h('span', { class: 'core-element-dot' });
          dot.style.setProperty('--element', one.color);
          return h(
            'li',
            {},
            dot,
            h('span', { class: 'core-resonance-name', text: `${one.elementName}: ${one.count}` }),
            h('span', { class: one.text ? 'core-resonance-on' : 'muted', text: one.text ?? t('rezonans od {count}', { count: one.next }) }),
            one.text && one.next !== null && h('span', { class: 'muted small', text: t('przy {count}: {bonus}', { count: one.next, bonus: one.nextText }) }),
          );
        }),
      ),
    );
  }

  function effectsCard(folded = false) {
    if (view.effects.length === 0) return null;
    return h(
      folded ? 'div' : 'section',
      { class: folded ? 'core-effects' : 'card core-effects', 'aria-labelledby': 'core-effects-title' },
      h('h2', { class: 'section-title', id: 'core-effects-title', text: t('Rdzeń daje postaci') }),
      h('ul', { class: 'core-effect-list' }, view.effects.map((line) => h('li', { text: line }))),
    );
  }

  // A list of Artefakty with the tabs of their sizes over it, while it has
  // any, and "Sortuj:" under them, while it has two or more; a tap on a tab
  // or an order draws the list anew in its place. In the simplified mode
  // (`simple`) neither: the Artefakty that add the most Moc come first.
  function listCard(title, artifacts, absorbed, empty, simple = false) {
    const list = absorbed ? 'absorbed' : 'stored';
    const card = h('section', { class: `card core-list${absorbed ? '' : ' core-list--stash'}`, 'aria-label': title });
    const ofSize = (tab) => (tab.id === 'all' ? artifacts : artifacts.filter((artifact) => artifact.size === tab.id));
    function draw() {
      if (!absorbed) redrawStash = draw;
      if (!absorbed && synthesis && view.synthesis) {
        card.classList.add('core-synthesis');
        fill(card, synthesisParts());
        return;
      }
      card.classList.remove('core-synthesis');
      if (simple) {
        fill(
          card,
          h('h2', { class: 'section-title', text: artifacts.length > 0 ? `${title} (${formatNumber(artifacts.length)})` : title }),
          !absorbed && synthesisEntry(artifacts),
          artifacts.length === 0
            ? h('p', { class: 'muted', text: empty })
            : h('ul', { class: 'core-artifacts' }, [...artifacts].sort((a, b) => b.power - a.power).map((artifact) => artifactCard(artifact, absorbed))),
        );
        return;
      }
      const chosen = SIZE_TABS.find((tab) => tab.id === sizeTab[list]) ?? SIZE_TABS[0];
      const shown = sortArtifacts(ofSize(chosen));
      const sorting =
        artifacts.length > 1 &&
        sortButtons({
          orders: CORE_SORTS.map((one) => ({ id: one.id, label: one.label() })),
          chosen: coreSort,
          label: t('Kolejność Artefaktów: {list}', { list: title }),
          onPick: (id) => {
            coreSort = id;
            try {
              localStorage.setItem(CORE_SORT_KEY, id);
            } catch {
              // Kept while the page is open.
            }
            draw();
            card.querySelector('.bag-sort .segmented-option[aria-pressed="true"]')?.focus({ preventScroll: true });
          },
        });
      const tabs =
        artifacts.length > 0 &&
        h(
          'div',
          { class: 'segmented bag-tabs core-tabs', role: 'group', 'aria-label': t('Wielkość Artefaktów: {list}', { list: title }) },
          SIZE_TABS.map((tab) => {
            const count = ofSize(tab).length;
            return h('button', {
              type: 'button',
              class: 'segmented-option',
              'aria-pressed': tab === chosen,
              text: count > 0 ? tab.counted(formatNumber(count)) : tab.name(),
              onClick: () => {
                sizeTab[list] = tab.id;
                draw();
                card.querySelector('.core-tabs .segmented-option[aria-pressed="true"]')?.focus({ preventScroll: true });
              },
            });
          }),
        );
      fill(
        card,
        h('h2', { class: 'section-title', text: artifacts.length > 0 ? `${title} (${formatNumber(artifacts.length)})` : title }),
        !absorbed && synthesisEntry(artifacts),
        tabs,
        sorting,
        artifacts.length === 0
          ? h('p', { class: 'muted', text: empty })
          : shown.length === 0
            ? h('p', { class: 'muted', text: chosen.none(absorbed) })
            : h('ul', { class: 'core-artifacts' }, shown.map((artifact) => artifactCard(artifact, absorbed))),
      );
    }
    draw();
    return card;
  }

  // The Synteza (#422; the author, 17.12.2026: „Zróbmy też w Rdzeniu opcję
  // Syntezy - łączenie jakiejś ilości (np. 3, czy ile tam sensownie by było
  // musisz pomyśleć) jednej rzadkości artefaktów w nową rzadkość”): over the
  // Skrytka, its Artefakty of one rarity as tiles, the weakest first, marked
  // with a tap as in "Rozbierz kilka", and a bar at the bottom with what
  // they make, "Zakończ" and "Połącz"; the new ones in a sheet after.

  // The Skrytka's Artefakty a Synteza takes, by rarity, in the game's order
  // of rarities (not those of the top one).
  function synthesisGroups(artifacts) {
    return state.content.rarities
      .map((rarity) => ({ rarity, artifacts: artifacts.filter((artifact) => artifact.rarity === rarity.id && artifact.nextRarity) }))
      .filter((group) => group.artifacts.length > 0);
  }

  // "Synteza" under the Skrytka's title, once a rarity has enough Artefakty
  // for it, and before that what it needs.
  function synthesisEntry(artifacts) {
    if (!view.synthesis) return null;
    const { count } = view.synthesis;
    const groups = synthesisGroups(artifacts);
    if (groups.length === 0) return null;
    const ready = groups.filter((group) => group.artifacts.length >= count);
    const needed = countOf(count, 'Artefakt', 'Artefakty', 'Artefaktów');
    return h(
      'div',
      { class: 'core-synthesis-entry' },
      h('button', {
        type: 'button',
        class: 'button button--system button--small',
        disabled: ready.length === 0,
        text: t('Synteza'),
        onClick: () => {
          synthesis = { rarity: ready[0].rarity.id, chosen: new Set() };
          redrawStash?.();
          container.querySelector('.core-synthesis')?.scrollIntoView?.({ block: 'start' });
        },
      }),
      h('p', {
        class: 'muted small',
        text: ready.length > 0 ? t('Połącz po {needed} jednej rzadkości w jeden rzadszy.', { needed }) : t('Zbierz {needed} jednej rzadkości, a w Syntezie połączysz je w jeden rzadszy.', { needed }),
      }),
    );
  }

  // The weakest first: by the Moc it would add in the simplified mode, else
  // the smallest, the least upgraded and the lowest in its rarity's range.
  function weakestFirst(artifacts) {
    const weakness = (artifact) => (view.power ? [artifact.power ?? 0] : [artifact.sockets, artifact.upgrade, artifact.roll ?? 0]);
    return [...artifacts].sort((a, b) => {
      const [x, y] = [weakness(a), weakness(b)];
      const at = x.findIndex((value, index) => value !== y[index]);
      return at < 0 ? a.id - b.id : x[at] - y[at];
    });
  }

  // The Synteza over the Skrytka: the rarities to choose from, what three
  // of the chosen one make, "Zaznacz najsłabsze", the tiles, and the bar.
  function synthesisParts() {
    const { count, most } = view.synthesis;
    const groups = synthesisGroups(view.stored);
    const group = groups.find((one) => one.rarity.id === synthesis.rarity) ?? groups[0];
    const close = (small) =>
      h('button', {
        type: 'button',
        class: small ? 'button button--world button--small' : 'button button--world',
        text: t('Zakończ'),
        onClick: () => {
          synthesis = null;
          redrawStash?.();
        },
      });
    if (!group) {
      return [h('h2', { class: 'section-title', text: t('Synteza') }), h('p', { class: 'muted', text: t('W Skrytce nie ma już Artefaktów do połączenia.') }), close(false)];
    }
    synthesis.rarity = group.rarity.id;
    const next = state.content.rarities.find((rarity) => rarity.id === group.artifacts[0].nextRarity);
    const sorted = weakestFirst(group.artifacts);
    const chosen = sorted.filter((artifact) => synthesis.chosen.has(artifact.id));
    synthesis.chosen = new Set(chosen.map((artifact) => artifact.id));
    const made = Math.floor(chosen.length / count);
    const shards = chosen.reduce((sum, artifact) => sum + (artifact.dissolveShards ?? 0), 0);
    const weakest = Math.floor(Math.min(sorted.length, most) / count) * count;
    const ready = chosen.length > 0 && chosen.length % count === 0 && chosen.length <= most;
    const redraw = () => redrawStash?.();
    const plural = (rarity) => {
      const words = rarity.forms?.pl ?? rarity.name;
      return words.charAt(0).toUpperCase() + words.slice(1);
    };
    const gain = ready
      ? [t('Dostaniesz: {made} × Artefakt {rarity}', { made: formatNumber(made), rarity: next.forms?.m ?? next.name }), shards > 0 && t('Odłamki: +{shards}', { shards: formatNumber(shards) })]
          .filter(Boolean)
          // The dot stays at the end of a line, not at the start of the next.
          .join('\u00a0· ')
      : null;
    const hint =
      chosen.length > most
        ? t('Naraz połączysz najwyżej {most}.', { most: formatNumber(most) })
        : chosen.length % count !== 0
          ? t('Łączysz po {count}: zaznacz jeszcze {missing}.', { count, missing: count - (chosen.length % count) })
          : null;
    // A tile as the bag's, with the sockets the Artefakt takes in its corner
    // and under it the bar of its roll in its rarity's range.
    const tile = (artifact) => {
      const marked = synthesis.chosen.has(artifact.id);
      const sockets = Array.from({ length: artifact.sockets }, () => h('span', { class: 'core-synthesis-socket' }));
      const button = h(
        'button',
        {
          type: 'button',
          class: 'slot slot--bag salvage-pick core-synthesis-tile',
          vars: { '--rarity': artifact.rarityColor },
          'aria-pressed': String(marked),
          'aria-label': [artifact.upgrade > 0 ? `${artifact.name} +${artifact.upgrade}` : artifact.name, artifact.sizeName, ...artifact.traits.map((trait) => trait.text)].join(', '),
          onClick: () => {
            if (marked) synthesis.chosen.delete(artifact.id);
            else synthesis.chosen.add(artifact.id);
            redraw();
          },
        },
        labyrinthArt(`artifact-${artifact.element}`, ART, artifactPlaceholder(artifact.color)),
        artifact.upgrade > 0 && h('span', { class: 'slot-level', text: `+${artifact.upgrade}` }),
        h('span', { class: 'core-synthesis-sockets', 'aria-hidden': 'true' }, sockets),
        h('span', { class: 'salvage-check', 'aria-hidden': 'true' }, icon('check', { size: 14 })),
      );
      return h('li', { class: 'core-synthesis-cell' }, button, rollBar(artifact));
    };
    return [
      h('h2', { class: 'section-title', text: t('Synteza') }),
      h('p', {
        class: 'muted',
        text: t('Za każde {needed} jednej rzadkości dostaniesz 1 losowy Artefakt rzadkości wyższej. Żywioł, wielkość i cechy wylosują się na nowo.', {
          needed: countOf(count, 'Artefakt', 'Artefakty', 'Artefaktów'),
        }),
      }),
      groups.length > 1 &&
        h(
          'div',
          { class: 'core-synthesis-rarities', role: 'group', 'aria-label': t('Rzadkość Artefaktów do Syntezy') },
          groups.map((one) =>
            h(
              'button',
              {
                type: 'button',
                class: 'core-synthesis-rarity',
                vars: { '--rarity': one.rarity.color },
                'aria-pressed': String(one === group),
                onClick: () => {
                  synthesis = { rarity: one.rarity.id, chosen: new Set() };
                  redraw();
                },
              },
              h('span', { class: 'core-synthesis-rarity-name', text: plural(one.rarity) }),
              h('span', { class: 'core-synthesis-rarity-count', text: formatNumber(one.artifacts.length) }),
            ),
          ),
        ),
      h(
        'p',
        { class: 'core-synthesis-way' },
        h('span', { class: 'item-name', vars: { '--rarity': group.rarity.color }, text: `${count} × ${group.rarity.forms?.m ?? group.rarity.name}` }),
        h('span', { class: 'core-synthesis-arrow', 'aria-hidden': 'true', text: '→' }),
        h('span', { class: 'item-name', vars: { '--rarity': next.color }, text: `1 × ${next.forms?.m ?? next.name}` }),
      ),
      h(
        'div',
        { class: 'core-synthesis-tools' },
        weakest >= count &&
          h('button', {
            type: 'button',
            class: 'quiet-button',
            text: t('Zaznacz najsłabsze: {count}', { count: formatNumber(weakest) }),
            onClick: () => {
              synthesis.chosen = new Set(sorted.slice(0, weakest).map((artifact) => artifact.id));
              redraw();
            },
          }),
        chosen.length > 0 &&
          h('button', {
            type: 'button',
            class: 'quiet-button',
            text: t('Odznacz wszystkie'),
            onClick: () => {
              synthesis.chosen = new Set();
              redraw();
            },
          }),
      ),
      group.artifacts.length < count && h('p', { class: 'muted small', text: t('Potrzebujesz co najmniej {count} Artefaktów tej rzadkości.', { count }) }),
      h('p', { class: 'muted small core-synthesis-note', text: t('Najsłabsze są na początku. Pasek pod Artefaktem pokazuje, jak wysoko w zakresie swojej rzadkości wylosowały się jego wartości.') }),
      h('ul', { class: 'bag-grid salvage-grid core-synthesis-grid' }, sorted.map(tile)),
      h(
        'div',
        { class: 'sale-bar core-synthesis-bar' },
        h('div', { class: 'sale-bar-head' }, h('p', { class: 'sale-bar-sum', role: 'status', text: t('Zaznaczone: {count}', { count: formatNumber(chosen.length) }) }), close(true)),
        gain && h('p', { class: 'core-synthesis-gain', text: gain }),
        hint && h('p', { class: 'muted small core-synthesis-hint', text: hint }),
        h('button', {
          type: 'button',
          class: 'button button--system',
          disabled: !ready,
          text: ready ? t('Połącz zaznaczone ({count})', { count: formatNumber(chosen.length) }) : t('Połącz zaznaczone'),
          onClick: (event) => combine(event.currentTarget, chosen, group, next, made, shards),
        }),
      ),
    ];
  }

  // "Połącz": asked first, then the new Artefakty in a sheet, as the plan of
  // "Wchłoń najlepsze" lists them, with their traits; the Synteza stays open
  // for more, and the Skrytka has them for the rest.
  async function combine(button, chosen, group, next, made, shards) {
    const sure = await confirmAction({
      title: t('Połączyć Artefakty?'),
      text: [
        t('Zaznaczone Artefakty ({count}) znikną na zawsze. W ich miejsce dostaniesz: {made} × losowy Artefakt {rarity}.', {
          count: formatNumber(chosen.length),
          made: formatNumber(made),
          rarity: next.forms?.m ?? next.name,
        }),
        shards > 0 && t('Wróci połowa Odłamków włożonych w ich ulepszanie: {shards}.', { shards: formatNumber(shards) }),
      ]
        .filter(Boolean)
        .join(' '),
      confirmLabel: t('Połącz zaznaczone'),
      danger: true,
    });
    if (!sure) return;
    await withButton(button, async () => {
      const result = await call('POST', '/api/core/synthesize', { ids: chosen.map((artifact) => artifact.id) });
      view = result.core;
      // On with the same rarity while it has enough for one more, else with
      // the one just made, once there are enough of it (common, then rare…).
      const left = synthesisGroups(view.stored);
      const enough = (id) => (left.find((one) => one.rarity.id === id)?.artifacts.length ?? 0) >= view.synthesis.count;
      synthesis = { rarity: enough(group.rarity.id) || !enough(next.id) ? group.rarity.id : next.id, chosen: new Set() };
      show();
      playSound('collect');
      const fresh = view.stored.filter((artifact) => result.made.includes(artifact.id));
      openSheet(
        h('h2', { class: 'sheet-title', text: t('Synteza udana') }),
        h('p', { class: 'sheet-text', text: fresh.length === 1 ? t('Nowy Artefakt czeka w Skrytce:') : t('Nowe Artefakty czekają w Skrytce:') }),
        h(
          'ul',
          { class: 'item-list core-synthesis-made' },
          fresh.map((artifact) =>
            h(
              'li',
              {},
              pickLine(artifact, artifact.name, t('{rarity} · {element} · gniazda: {sockets}', { rarity: artifact.rarityName, element: artifact.elementName, sockets: artifact.sockets })),
              h('span', { class: 'small core-synthesis-traits', text: [...artifact.traits.map((trait) => trait.text), artifact.ability?.name].filter(Boolean).join(' · ') }),
            ),
          ),
        ),
        result.shards > 0 && h('p', { class: 'muted small core-sheet-shards', text: t('Wróciło Odłamków: {shards}. Masz ich teraz: {count}.', { shards: formatNumber(result.shards), count: formatNumber(view.shards) }) }),
        h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet })),
      );
    });
  }

  // An absorbed Artefakt's sheet: its card as the Skrytka's are, with
  // Ulepsz and Rozpuść, and the Odłamki left under it. After "Ulepsz" it
  // stays open, drawn anew with the next level and its cost (a player
  // through the author, 13.12.2026: „za każdym ulepszeniem trzeba na nowo
  // klikać artefakt i dopiero opcję ulepszenia. Dobrze by było, gdyby okno
  // ulepszania się nie zamykało za każdym razem”, act).
  function openAbsorbed(artifact) {
    return openSheet(
      h('ul', { class: 'core-artifacts core-artifacts--sheet' }, artifactCard(artifact, true)),
      h('p', { class: 'muted small core-sheet-shards', text: t('Odłamki Rdzenia: {count}', { count: formatNumber(view.shards) }) }),
    );
  }

  // An Artefakt: its picture, name in its rarity's colour, size, sockets and
  // upgrade, its traits and ability, and what can be done with it. In the
  // simplified mode by the Moc (simpleArtifactCard).
  function artifactCard(artifact, absorbed) {
    if (view.power) return simpleArtifactCard(artifact, absorbed);
    const away = buildLocked(state.character);
    const fits = view.free >= artifact.sockets;
    const upgrade = artifact.nextCost === null
      ? h('button', { type: 'button', class: 'button button--world button--small', disabled: true, text: t('Ulepszony do końca') })
      : h('button', {
          type: 'button',
          class: 'button button--world button--small core-upgrade',
          disabled: view.shards < artifact.nextCost || (absorbed && away),
          text: t('Ulepsz do +{level}: {cost} Odł.', { level: artifact.upgrade + 1, cost: formatNumber(artifact.nextCost) }),
          onClick: (event) => withButton(event.currentTarget, () => act('/api/core/upgrade', artifact.id, absorbed)),
        });
    const actions = absorbed
      ? [
          upgrade,
          h('button', {
            type: 'button',
            class: 'button button--world button--small',
            disabled: away,
            text: t('Rozpuść'),
            onClick: async (event) => {
              const button = event.currentTarget;
              const sure = await confirmAction({
                title: t('Rozpuścić Artefakt?'),
                text: t('{name} zniknie na zawsze i zwolni gniazda. Wróci połowa Odłamków włożonych w jego ulepszanie: {shards}.', { name: artifact.name, shards: formatNumber(artifact.dissolveShards) }),
                confirmLabel: t('Rozpuść'),
                danger: true,
              });
              if (sure) await withButton(button, () => act('/api/core/dissolve', artifact.id));
            },
          }),
        ]
      : [
          h('button', {
            type: 'button',
            class: 'button button--system button--small',
            disabled: !fits || away,
            text: fits ? t('Wchłoń') : t('Za mało wolnych gniazd'),
            onClick: async (event) => {
              const button = event.currentTarget;
              const sure = await confirmAction({
                title: t('Wchłonąć Artefakt?'),
                text: t('{name} zajmie gniazda Rdzenia na stałe. Zwolnisz je, tylko rozpuszczając go.', { name: artifact.name }),
                confirmLabel: t('Wchłoń'),
              });
              if (sure) await withButton(button, () => act('/api/core/absorb', artifact.id));
            },
          }),
          upgrade,
          h('button', {
            type: 'button',
            class: 'button button--world button--small',
            text: t('Rozbij: +{shards} Odł.', { shards: formatNumber(artifact.breakShards) }),
            onClick: async (event) => {
              const button = event.currentTarget;
              const sure = await confirmAction({
                title: t('Rozbić Artefakt?'),
                text: t('{name} rozpadnie się na Odłamki Rdzenia: {shards}.', { name: artifact.name, shards: formatNumber(artifact.breakShards) }),
                confirmLabel: t('Rozbij'),
                danger: true,
              });
              if (sure) await withButton(button, () => act('/api/core/break', artifact.id));
            },
          }),
        ];
    const art = labyrinthArt(`artifact-${artifact.element}`, ART, artifactPlaceholder(artifact.color));
    return h(
      'li',
      { class: 'core-artifact' },
      h(
        'div',
        { class: 'core-artifact-head' },
        art,
        h(
          'div',
          { class: 'core-artifact-title' },
          h('span', { class: 'item-name', vars: { '--rarity': artifact.rarityColor }, text: artifact.upgrade > 0 ? `${artifact.name} +${artifact.upgrade}` : artifact.name }),
          h('span', { class: 'muted small', text: t('{rarity} · {element} · gniazda: {sockets}', { rarity: artifact.rarityName, element: artifact.elementName, sockets: artifact.sockets }) }),
        ),
      ),
      rollNote(artifact),
      traitList(artifact),
      gemNote(artifact, view.gem),
      h('div', { class: 'core-actions' }, actions),
    );
  }

  // An Artefakt in the simplified mode (#341): the Moc it adds to the
  // character (absorbed) or would add (in the Skrytka) and, absorbed, what
  // its next level of upgrade would; the name of a large one's ability, its
  // traits under „Cechy”. In the Skrytka Wchłoń and Rozbij, absorbed Ulepsz
  // and Rozpuść, as in the normal mode.
  function simpleArtifactCard(artifact, absorbed) {
    const away = buildLocked(state.character);
    const fits = view.free >= artifact.sockets;
    const power = absorbed
      ? artifact.power > 0
        ? h('p', { class: 'core-artifact-power' }, h('span', { text: t('Daje postaci Mocy:') }), ' ', coreChange(artifact.power))
        : h('p', { class: 'muted small', text: t('Nie zmienia Mocy postaci.') })
      : artifact.power > 0
        ? h('p', { class: 'core-artifact-power' }, h('span', { text: t('Doda postaci Mocy:') }), ' ', coreChange(artifact.power))
        : h('p', { class: 'muted small', text: t('Nie zmieni Mocy postaci.') });
    const next =
      absorbed &&
      artifact.nextCost !== null &&
      (artifact.upgradePower > 0
        ? h('p', { class: 'core-artifact-power core-artifact-next' }, h('span', { text: t('Następny stopień doda Mocy:') }), ' ', coreChange(artifact.upgradePower))
        : h('p', { class: 'muted small', text: t('Następny stopień nie zmieni Mocy.') }));
    const upgrade =
      artifact.nextCost === null
        ? h('button', { type: 'button', class: 'button button--world button--small', disabled: true, text: t('Ulepszony do końca') })
        : h('button', {
            type: 'button',
            class: 'button button--world button--small core-upgrade',
            disabled: view.shards < artifact.nextCost || away,
            text: t('Ulepsz do +{level}: {cost} Odł.', { level: artifact.upgrade + 1, cost: formatNumber(artifact.nextCost) }),
            onClick: (event) => withButton(event.currentTarget, () => act('/api/core/upgrade', artifact.id, true)),
          });
    const actions = absorbed
      ? [
          upgrade,
          h('button', {
            type: 'button',
            class: 'button button--world button--small',
            disabled: away,
            text: t('Rozpuść'),
            onClick: async (event) => {
              const button = event.currentTarget;
              const sure = await confirmAction({
                title: t('Rozpuścić Artefakt?'),
                text:
                  artifact.power > 0
                    ? t('{name} zniknie na zawsze i zwolni gniazda. Wróci połowa Odłamków włożonych w jego ulepszanie: {shards}. Moc postaci spadnie o {power}.', {
                        name: artifact.name,
                        shards: formatNumber(artifact.dissolveShards),
                        power: formatNumber(artifact.power),
                      })
                    : t('{name} zniknie na zawsze i zwolni gniazda. Wróci połowa Odłamków włożonych w jego ulepszanie: {shards}.', { name: artifact.name, shards: formatNumber(artifact.dissolveShards) }),
                confirmLabel: t('Rozpuść'),
                danger: true,
              });
              if (sure) await withButton(button, () => act('/api/core/dissolve', artifact.id));
            },
          }),
        ]
      : [
          h('button', {
            type: 'button',
            class: 'button button--system button--small',
            disabled: !fits || away,
            text: fits ? t('Wchłoń') : t('Za mało wolnych gniazd'),
            onClick: async (event) => {
              const button = event.currentTarget;
              const sure = await confirmAction({
                title: t('Wchłonąć Artefakt?'),
                text: t('{name} zajmie gniazda Rdzenia na stałe. Zwolnisz je, tylko rozpuszczając go.', { name: artifact.name }),
                confirmLabel: t('Wchłoń'),
              });
              if (sure) await withButton(button, () => act('/api/core/absorb', artifact.id));
            },
          }),
          h('button', {
            type: 'button',
            class: 'button button--world button--small',
            text: t('Rozbij: +{shards} Odł.', { shards: formatNumber(artifact.breakShards) }),
            onClick: async (event) => {
              const button = event.currentTarget;
              const sure = await confirmAction({
                title: t('Rozbić Artefakt?'),
                text: t('{name} rozpadnie się na Odłamki Rdzenia: {shards}.', { name: artifact.name, shards: formatNumber(artifact.breakShards) }),
                confirmLabel: t('Rozbij'),
                danger: true,
              });
              if (sure) await withButton(button, () => act('/api/core/break', artifact.id));
            },
          }),
        ];
    return h(
      'li',
      { class: 'core-artifact' },
      h(
        'div',
        { class: 'core-artifact-head' },
        labyrinthArt(`artifact-${artifact.element}`, ART, artifactPlaceholder(artifact.color)),
        h(
          'div',
          { class: 'core-artifact-title' },
          h('span', { class: 'item-name', vars: { '--rarity': artifact.rarityColor }, text: artifact.upgrade > 0 ? `${artifact.name} +${artifact.upgrade}` : artifact.name }),
          h('span', { class: 'muted small', text: t('{rarity} · gniazda: {sockets}', { rarity: artifact.rarityName, sockets: artifact.sockets }) }),
        ),
      ),
      power,
      next,
      rollNote(artifact),
      artifact.ability && h('p', { class: 'core-ability small', text: t('Zdolność: {name}', { name: artifact.ability.name }) }),
      detailsFold(t('Cechy'), [traitList(artifact), gemNote(artifact, view.gem)]),
      h('div', { class: 'core-actions' }, actions),
    );
  }

  // A change to an Artefakt, then the Rdzeń anew; with `keepSheet` (an
  // absorbed one's "Ulepsz") its sheet stays open, drawn anew, while the
  // Artefakt is still in the Rdzeń.
  async function act(path, id, keepSheet = false) {
    const result = await call('POST', path, { id });
    view = result.core;
    const again = keepSheet ? view.absorbed.find((artifact) => artifact.id === id) : null;
    if (again) openAbsorbed(again).querySelector('.core-upgrade:not(:disabled)')?.focus({ preventScroll: true });
    else closeSheet();
    show();
  }

  // From the Labirynt's "Odbierz Artefakty" (940, labyrinth.js), the Skrytka
  // in sight under the top bar, once the Rdzeń is shown.
  let toStash = options?.params?.part === 'skrytka';
  function stashInSight() {
    const stash = toStash && container.querySelector('.core-list--stash');
    toStash = false;
    if (!stash) return;
    const covered = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
    window.scrollTo({ top: Math.max(0, window.scrollY + stash.getBoundingClientRect().top - Math.max(0, covered) - 8) });
  }

  fill(container, heading(), h('p', { class: 'muted', text: t('Wczytywanie…') }));
  call('GET', '/api/core')
    .then(({ core }) => {
      view = core;
      show();
      stashInSight();
    })
    .catch((error) => show(error.message ?? t('Nie udało się wczytać Rdzenia.')));

  return {
    update() {
      if (view) show();
    },
    unmount() {
      gone = true;
    },
  };
}
