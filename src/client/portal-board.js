// The Portale as a map (screens/portals.js; the author, 2.12.2026: „Portale
// też przeróbmy na mapę z PixelLab z 6 portalami i tylko stopniami przy
// nich. Tak żeby klikało się w dany Portal na mapie a nie paski banery”, the
// look chosen in 1437 A): one picture from PixelLab with the six portals of
// the System (portal-board-art.js), each a place on it with only its stage
// on a plate: the stage it fights for next, in the System's light, or, while
// no stage above the one won is open (up to the character's level and the
// portals' last stage), the one won, in gold with a padlock. A tap on a
// portal opens all its card had before the map: its description, the
// highest stage won, the next fight with what a win brings and a few stages
// at one tap, the companions it takes along, and the sweep of the stage won
// with the sweeps left today; in a sheet on a phone and in the panel beside
// the map on a computer, which stays in sight and shows the portal picked
// last. "Wyczyść wszystkie (N z M)" stands over the map on a phone (the author,
// 7.11.2026: „na górze”) and at the top of the column beside it on a
// computer; the rules fold under "Jak to działa?" under the map, as on the
// Wieże's board.
//
// The picture is drawn pixel for pixel (image-rendering: pixelated): once on
// a phone and at 1366 px, twice in windows from 1600 × 900, as the Wieże's
// board. On a phone narrower than it the map reaches the screen's edges; on
// a computer the board is as tall as the room under the top bar, at most as
// the picture, and what does not fit scrolls inside it, the portals in
// sight. The narrator's Portale chapter points at the Portal Złota and at
// its plate (narrator.js). The fight for a stage, alone or a few at one tap,
// is the report's too: its "Walcz o stopień N" at the top of the report of a
// stage won (screens/report.js). The words are in the page's language.

import { fill, h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { language, t } from './i18n.js';
import { desktopLayout, onLayoutChange } from './layout-mode.js';
import { PORTAL_MAP as look } from './portal-board-art.js';
import { call, reportCache, setCharacter, state } from './state.js';
import { afterSheet, howItWorks, openSheet, systemPanel, toast, withButton } from './ui.js';

// On a computer: the gap kept under the board, and its lowest height.
const BELOW = 16;
const LOWEST = 240;
// "Stuknij portal…" under the map on a phone, until the first tap on this
// device.
const TAPPED_KEY = 'insight.portalBoardTapped';
// The portal picked last, kept while the page is open: a computer's panel
// shows it again on the way back from its fight's report.
let picked = null;

const tappedBefore = () => {
  try {
    return localStorage.getItem(TAPPED_KEY) === '1';
  } catch {
    return false;
  }
};
const rememberTap = () => {
  try {
    localStorage.setItem(TAPPED_KEY, '1');
  } catch {
    // The hint shows again on the next visit.
  }
};

// A name inside a sentence: small in Polish ("drewno +9"), as written in
// English ("Wood +9").
const inText = (name) => (language() === 'en' ? name : name.toLowerCase());

// Whether the character takes its companions into the portals (the author:
// "Możliwość zabrania towarzyszy"), remembered on this device; at first yes.
const COMPANIONS_KEY = 'insight.portalCompanions';
function takesCompanions() {
  try {
    return localStorage.getItem(COMPANIONS_KEY) !== 'off';
  } catch {
    return true;
  }
}
function setTakesCompanions(value) {
  try {
    localStorage.setItem(COMPANIONS_KEY, value ? 'on' : 'off');
  } catch {
    // Without storage the box starts ticked on the next visit.
  }
}

// The box that takes the companions along, with their names, in a portal's
// sheet or panel.
function companionsBox(names) {
  const box = h('input', { type: 'checkbox', id: 'portal-companions', class: 'avoid-rare-box', checked: takesCompanions(), onChange: () => setTakesCompanions(box.checked) });
  return h('label', { class: 'avoid-rare', for: 'portal-companions' }, box, h('span', { text: t('Zabierz towarzyszy: {names}', { names: names.join(', ') }) }));
}

// A loot of `pieces` in words: its gold, or so many pieces of the portal's
// goods (the server counts them: portalAmount in the engine); a Portal
// Części's of `part`, the part of the stage the loot is for (the server's
// nextPart or sweepPart: since 1451 A higher stages pay rarer parts).
function lootText(portal, pieces, part) {
  const resource = portal.resource && state.content.resources.find((one) => one.id === portal.resource);
  if (portal.loot === 'gold') return t('{gold} złota', { gold: formatNumber(pieces) });
  if (portal.loot === 'resource') return `${inText(resource?.name ?? portal.resource)} +${formatNumber(pieces)}`;
  if (portal.loot === 'material') return t('materiały stworów ×{count}', { count: formatNumber(pieces) });
  return `${inText(part)} ×${formatNumber(pieces)}`;
}

// The Portale's rules under "Jak to działa?", `view` as GET /api/portals
// gives it.
function portalsHow(view) {
  return howItWorks(
    t('Walcz o kolejne stopnie portali, ile chcesz. Pokonane stopnie czyścisz: łup od razu, bez walki, {count} razy dziennie w każdym portalu.', { count: view.sweepsPerDay }),
    [
      t(
        'Postać walczy z pełnym HP i bez mikstur, a może zabrać towarzyszy z Kwater (bez przymierza). Wejść można zawsze, także w czasie wyprawy i pracy w profesji. W każdym portalu za wygraną zgarniesz tylko jego łup: złoto, zasób obozu, materiały stworów albo części do rzemiosła. Na stopniu czekają zwykłe stwory jego poziomu, silniejsze niż w Eksploracji, bez elit i czempionów. Pokonany stopień otwiera następny, najwyżej do stopnia równego poziomowi postaci i do {max}. Za wygraną i za czyszczenie zgarniesz tyle, ile daje około {minutes} minut wyprawy na poziomie stopnia, a w Portalu Złota na wyższych stopniach nawet kilka razy więcej złota, więc im wyższy stopień, tym większy łup. Czyszczenie daje łup najwyższego pokonanego stopnia. Portale nie dają doświadczenia ani przedmiotów.',
        { max: view.maxStage, minutes: view.lootMinutes },
      ),
      // A few stages at one tap (data/portals.json, series.page).
      state.content.portalSeries?.page.about,
    ].filter(Boolean),
  );
}

// A fight for a portal's next stage, with or without the companions as the
// box in its sheet or panel says, its report opened at once: from the map
// and from the top of the report of a stage won (the author, 7.11.2026:
// "dodaj opcje następny portal po pokonaniu jednego stopnia jesli jest
// dostępny […] na samej górze raportu"). `series`: a few stages at one tap
// (data/portals.json, series.options), from stage `from` as the page shows
// it, so that the server fights nothing for a page gone old.
export async function fightPortal(portalId, navigate, { series = null, from = null } = {}) {
  const { report } = await call('POST', '/api/portals/enter', { portal: portalId, companions: takesCompanions(), ...(series && { series, from }) });
  reportCache.set(String(report.id), report);
  state.freshReport = String(report.id);
  navigate(`#/raport/${report.id}`);
}

// "Walcz o stopień N" and, beside it, a few stages at one tap (a player's
// idea, the author: „mądre pomysły”, 19.11.2026: ×5, ×10 and "Do oporu",
// data/portals.json, series) while at least two stages are open, up to the
// character's level and the portals' last stage: in a portal's sheet or
// panel and at the top of the report of a stage won. While one fights, none
// of them can be tapped. `failed`: what the screen does after a refusal.
export function portalFightButtons(portalId, next, navigate, { className = '', guide = null, failed = null } = {}) {
  const series = state.content.portalSeries;
  const open = Math.min(series?.maxStage ?? next, state.character.level) - next + 1;
  const fight = (event, options) => {
    const buttons = [...row.querySelectorAll('button')];
    return withButton(event.currentTarget, async () => {
      for (const button of buttons) button.disabled = true;
      try {
        await fightPortal(portalId, navigate, options);
      } catch (error) {
        failed?.(error);
        throw error;
      } finally {
        for (const button of buttons) if (button.isConnected) button.disabled = false;
      }
    });
  };
  const row = h(
    'div',
    { class: `portal-fight${className ? ` ${className}` : ''}` },
    h('button', { type: 'button', class: 'button button--system portal-fight-one', 'data-guide': guide, text: t('Walcz o stopień {stage}', { stage: next }), onClick: (event) => fight(event) }),
    series &&
      open >= 2 &&
      h(
        'div',
        { class: 'portal-series', role: 'group', 'aria-label': series.page.group },
        series.options.map((option) =>
          h('button', { type: 'button', class: 'button button--system button--small', title: option.hint, 'aria-label': option.hint, text: option.label, onClick: (event) => fight(event, { series: option.id, from: next }) }),
        ),
      ),
  );
  return row;
}

export function mountPortalBoard(container, { navigate, heading }) {
  let view = null;
  let gone = false;
  let level = state.character.level;
  // The portal in a phone's sheet now, drawn anew after a sweep.
  let sheetOf = null;
  // A computer's board as last measured, its picture's scale and its room:
  // the map is scrolled to its portals only when they change.
  let fitted = '';

  const portalOf = (id) => view.portals.find((one) => one.id === id) ?? null;
  // The portal in a computer's panel: the one picked last, else the first
  // with a stage to fight for, else the first.
  const shown = () => (picked && portalOf(picked)) || view.portals.find((one) => one.next !== null) || view.portals[0];

  // --- The page -----------------------------------------------------------

  const map = h('div', { class: 'portal-board-map' });
  const stage = h('div', { class: 'portal-board-stage' }, map);
  const bar = h('div', { class: 'portal-board-bar' });
  const hint = h('p', { class: 'portal-board-hint', hidden: tappedBefore(), text: t('Stuknij portal, żeby go otworzyć.') });
  const frame = h('section', { class: 'portal-board', 'aria-label': t('Mapa Portali') }, bar, stage, hint);
  const sweepSide = h('div', { class: 'portal-board-sweep' });
  const panel = h('section', { class: 'card portal-board-panel', 'aria-live': 'polite' });
  const summary = h('section', { class: 'card portal-board-summary' });
  const side = h('div', { class: 'portal-board-side' }, sweepSide, panel, summary);
  const board = h('div', { class: 'portal-board-view' }, h('div', { class: 'portal-board-head' }, heading()), frame, side);
  map.style.backgroundImage = `url("${look.art}")`;
  frame.style.setProperty('--portal-edge', look.edge);

  // --- The portals on the map ---------------------------------------------

  // A portal's place: the part of the picture it stands on, a button with
  // its plate on the flat stones in front of it.
  function place(portal) {
    const spot = look.places[portal.id];
    if (!spot) return null;
    const [left, top, width, height] = spot.box;
    const open = portal.next !== null;
    const stageNow = formatNumber(open ? portal.next : portal.best);
    const plate = h(
      'span',
      {
        class: `portal-board-plate portal-board-plate--${open ? 'open' : 'top'}`,
        // The narrator's line on the stages points at the Portal Złota's.
        'data-guide': `portal-${portal.id}-stage`,
        vars: { '--plate-x': String(spot.plate[0] - left), '--plate-y': String(spot.plate[1] - top) },
      },
      !open && h('span', { class: 'portal-board-plate-lock' }, icon('lock', { size: 12 })),
      h('span', { text: t('stopień {stage}', { stage: stageNow }) }),
    );
    const button = h(
      'button',
      {
        type: 'button',
        class: 'portal-board-place',
        'data-portal': portal.id,
        // The narrator's first line points at the Portal Złota.
        'data-guide': `portal-${portal.id}`,
        'aria-label': open ? t('{portal}: stopień {stage}', { portal: portal.name, stage: stageNow }) : t('{portal}: stopień {stage}, kolejny na razie zamknięty', { portal: portal.name, stage: stageNow }),
        vars: { '--x': String(left), '--y': String(top), '--w': String(width), '--h': String(height) },
        onClick: () => pick(portal.id),
      },
      plate,
    );
    if (desktopLayout()) button.setAttribute('aria-pressed', String(portal.id === shown().id));
    return button;
  }

  function drawMap() {
    fill(map, view.portals.map(place));
  }

  // --- A portal opened ----------------------------------------------------

  // A refused fight (the portal moved on elsewhere, a new day): the map
  // again, as the server has it.
  const refused = (error) => error.status === 409 && load().catch(() => {});

  // All a portal's card had before the map: its name and description,
  // the highest stage won, the next fight with what a win brings and the
  // companions it takes, and the sweep (`sheet`: in a phone's sheet, else in
  // the panel).
  function portalParts(portal, sheet) {
    const fight =
      portal.next === null
        ? h('p', {
            class: 'muted',
            text: portal.best >= view.maxStage ? t('To ostatni stopień tego portalu. Kolejne stopnie przyjdą później.') : t('Kolejny stopień otworzy się na poziomie postaci {level}.', { level: portal.best + 1 }),
          })
        : [
            h(
              'div',
              { class: 'portal-stage' },
              h('p', { class: 'tower-floor-title', text: t('Stopień {stage} · poz. {level}', { stage: portal.next, level: portal.next }) }),
              h('p', { text: t('Za wygraną zgarniesz: {loot}.', { loot: lootText(portal, portal.nextLoot, portal.nextPart) }) }),
            ),
            view.companions.length > 0 && companionsBox(view.companions),
            portalFightButtons(portal.id, portal.next, navigate, { failed: refused }),
          ];
    const sweep =
      portal.best > 0 && [
        h('p', {
          class: 'muted portal-sweeps-left',
          text: t('Czyszczenie stopnia {stage}: {loot}. Na dziś zostało: {left} z {perDay}.', { stage: portal.best, loot: lootText(portal, portal.sweepLoot, portal.sweepPart), left: portal.sweepsLeft, perDay: view.sweepsPerDay }),
        }),
        h(
          'div',
          { class: 'portal-sweeps' },
          h('button', {
            type: 'button',
            class: 'button button--world portal-sweeps-one',
            disabled: portal.sweepsLeft === 0,
            text: t('Wyczyść stopień {stage}', { stage: portal.best }),
            onClick: (event) => withButton(event.currentTarget, () => swept(call('POST', '/api/portals/sweep', { portal: portal.id }))),
          }),
          // All that are left here today at one tap, as ×5 and ×10 of the
          // fights (since 25.12.2026 there are ten a day).
          portal.sweepsLeft > 1 &&
            h('button', {
              type: 'button',
              class: 'button button--world portal-sweeps-all',
              title: t('Wyczyść stopień {stage} {count} razy naraz.', { stage: portal.best, count: portal.sweepsLeft }),
              'aria-label': t('Wyczyść stopień {stage} {count} razy naraz.', { stage: portal.best, count: portal.sweepsLeft }),
              text: `×${portal.sweepsLeft}`,
              onClick: (event) => withButton(event.currentTarget, () => swept(call('POST', '/api/portals/sweep', { portal: portal.id, all: true }))),
            }),
        ),
      ];
    return [
      h('h2', { class: sheet ? 'sheet-title' : 'card-title', text: portal.name }),
      h('p', { class: 'muted', text: portal.description }),
      h('p', { class: 'muted', text: t('Najwyżej pokonany: {best}.', { best: portal.best > 0 ? t('stopień {stage}', { stage: formatNumber(portal.best) }) : t('jeszcze żaden') }) }),
      fight,
      sweep,
    ];
  }

  // A tap on a portal: its panel beside the map on a computer, its sheet on
  // a phone.
  function pick(id) {
    picked = id;
    if (!hint.hidden) {
      hint.hidden = true;
      rememberTap();
    }
    if (desktopLayout()) {
      for (const button of map.querySelectorAll('.portal-board-place')) button.setAttribute('aria-pressed', String(button.getAttribute('data-portal') === id));
      drawPanel();
      return;
    }
    sheetOf = id;
    drawSheet();
    afterSheet(() => {
      if (sheetOf === id) sheetOf = null;
    });
  }

  function drawSheet() {
    const portal = sheetOf && portalOf(sheetOf);
    if (portal) openSheet(h('div', { class: 'portal-board-sheet' }, portalParts(portal, true)));
  }

  function drawPanel() {
    fill(panel, portalParts(shown(), false));
  }

  // A sweep's answer, of one portal or of all: the map, the sweeps and the
  // portal opened as they are now, and the loot in a toast.
  async function swept(request) {
    const result = await request;
    view = result.portals;
    setCharacter(result.character);
    if (gone) return;
    drawAll();
    toast(result.sweep.text);
  }

  // --- Around the map -----------------------------------------------------

  // "Wyczyść wszystkie" (the author, 7.11.2026): every sweep left today in
  // every portal with a stage won, with how many are left of the day's (the
  // author read the number alone as the limit, 25.12.2026: „wyczysc wszystkie
  // ma liczbe 30”); over the map on a phone, at the top of the column beside
  // it on a computer.
  function drawSweepAll() {
    const won = view.portals.filter((portal) => portal.best > 0);
    const left = won.reduce((sum, portal) => sum + portal.sweepsLeft, 0);
    const button =
      won.length > 0 &&
      h('button', {
        type: 'button',
        class: 'button button--world portal-sweep-all',
        'data-guide': 'portal-sweep-all',
        disabled: left === 0,
        text: t('Wyczyść wszystkie ({left} z {all})', { left, all: won.length * view.sweepsPerDay }),
        onClick: (event) => withButton(event.currentTarget, () => swept(call('POST', '/api/portals/sweep-all'))),
      });
    const desktop = desktopLayout();
    fill(bar, desktop ? null : button);
    fill(sweepSide, desktop ? button : null);
    bar.hidden = desktop || !button;
    sweepSide.hidden = !desktop || !button;
  }

  function drawSummary() {
    fill(summary, portalsHow(view));
  }

  // Everything anew: after a sweep, a reload or a change of the layout.
  function drawAll() {
    drawMap();
    drawSweepAll();
    drawSummary();
    if (desktopLayout()) drawPanel();
    else if (sheetOf) drawSheet();
    fit();
  }

  // --- The board's size ---------------------------------------------------

  // Twice the pixels in a big computer window, else once; on a phone whose page
  // is narrower than the picture (letters set large, zoom.js), as much as it
  // has room for, edge to edge (27.12.2026). On a computer the
  // board as tall as the room under the top bar, at most the picture's
  // height, scrolled to the portals' band where it is lower, once for each
  // size it takes.
  function fit() {
    if (gone) return;
    const desktop = desktopLayout();
    // The picture's pixels to the screen's.
    const large = desktop && window.innerWidth >= 1600 && window.innerHeight >= 900;
    const scale = large ? 2 : desktop ? 1 : Math.min(1, document.documentElement.clientWidth / look.width);
    board.style.setProperty('--portal-scale', String(scale));
    board.style.setProperty('--portal-map-width', `${look.width * scale}px`);
    board.style.setProperty('--portal-map-height', `${look.height * scale}px`);
    board.classList.toggle('portal-board-view--x2', scale === 2);
    if (!desktop) {
      stage.style.maxHeight = '';
      fitted = '';
      return;
    }
    const topbar = document.getElementById('topbar')?.offsetHeight ?? 0;
    const page = container.closest('.screen--game');
    const padding = page ? parseFloat(getComputedStyle(page).paddingTop) || 0 : 0;
    const room = Math.max(LOWEST, Math.floor(window.innerHeight - topbar - padding - BELOW - 2));
    stage.style.maxHeight = `${room}px`;
    const height = look.height * scale;
    if (fitted === `${scale} ${room}`) return;
    fitted = `${scale} ${room}`;
    const middle = ((look.focus[0] + look.focus[1]) / 2) * scale;
    stage.scrollTop = height > room ? Math.max(0, Math.min(height - room, Math.round(middle - room / 2))) : 0;
  }

  const relayout = () => {
    if (view && !gone) drawAll();
  };
  window.addEventListener('resize', fit);
  const stopLayout = onLayoutChange(relayout);

  // --- Loading ------------------------------------------------------------

  fill(container, ...heading(), h('p', { class: 'muted', text: t('Wczytywanie…') }));
  const load = () =>
    call('GET', '/api/portals').then(({ portals }) => {
      if (gone) return;
      view = portals;
      fill(container, board);
      drawAll();
    });
  load().catch((error) => {
    if (!gone) fill(container, ...heading(), systemPanel(error.message ?? t('Nie udało się wczytać Portali.')));
  });

  return {
    // The character changed: with a new level a stage higher opens, so the
    // map again, as it is now.
    update() {
      if (!view || state.character.level === level) return;
      level = state.character.level;
      load().catch(() => {});
    },
    unmount() {
      gone = true;
      window.removeEventListener?.('resize', fit);
      stopLayout();
    },
  };
}
