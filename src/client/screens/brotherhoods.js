// The Świat and the Teren Bractw (#366; DECISIONS.md, „Moduł Bractw: plan
// przyjęty do budowy”, 1797, 2243), where BROTHERHOODS is on and the page
// has the glade (state.content.brotherhoodsGlade):
// - the Osada's tab becomes the Świat, a board of two squares, the Osada
//   and the Teren Bractw (square-doors.js), as the Walka's;
// - the Teren Bractw is the glade beyond the Rozstaje with the seats of the
//   four Bractwa, the Krąg Bractw and the Łowisko, on the pattern of the
//   Osada's board (screens/settlement.js): a seat grows with the
//   character's standing in its brotherhood (1798 A), and its gold dot
//   lights while its master's chapter or the standing's reward waits;
// - a seat's screen holds its master (the bust, who they are), the chapter
//   of their tale (its scene, the trial with what it has counted, the
//   reward and „Odbierz”), the gifts held and the brotherhood's standing
//   with what it gives (the Akceptacja Bractw, moved here from the Osada's
//   board, with the standing's reward);
// - the Krąg Bractw holds the Księga Bractw, the scenes read;
// - the Łowisko lists the creatures met whose trophies the character
//   lacks, by the places of their hunts, and sets out on the hunt for one
//   (2249 B with the author's change; hunting-ground.js in the engine);
// - the Kompania Kupców' seat holds the Kontrakty Kupców after the
//   master's chapter (2250, merchant-contracts.js).

import { brotherhoodPlaceArt, gladeGround, monsterSprite, residentBust, trophySprite } from '../art.js';
import { fill, h, icon } from '../dom.js';
import { formatMinutes, formatNumber } from '../format.js';
import { leaveView, openView } from '../history.js';
import { supplyPickers } from '../hunt-supplies.js';
import { mountHuts } from '../huts-view.js';
import { t } from '../i18n.js';
import { desktopLayout, onLayoutChange } from '../layout-mode.js';
import { contractsCard } from '../merchant-contracts.js';
import { dayPart } from '../scenes.js';
import { squareDoors } from '../square-doors.js';
import { call, isUnlocked, state } from '../state.js';
import { closeSheet, openSheet, pageHeading, systemPanel, toast, withButton } from '../ui.js';

export const WORLD = '#/swiat';
export const GROUNDS = '#/bractwa';
const WORLD_KEY = 'swiat'; // the Osada and the Teren Bractw lie one view below the Świat
const GROUNDS_KEY = 'bractwa'; // a place of the glade lies one view below it

// Whether the Osada's tab is the Świat: the Bractwa module is on.
export const worldOn = () => Boolean(state.content?.brotherhoodsGlade) && isUnlocked('settlement');

// The glade's ground in its pixels: a place's picture keeps its share of
// it (128 of 376, a third of the glade's width for a seat).
const GLADE_UNITS = 376;
const GLADE_SIZE = { width: 320, height: 352 };
// The title and words beside the glade on a computer: the gap and their
// least width, as the Osada's (screens/settlement.js).
const SIDE_MIN = 220;
const SIDE_GAP = 20;
// A seat's look by the standing's index (1798 A): Obcy and Znajomy 1,
// Stały klient 2, Zaufany 3, Przyjaciel and Brat 4, Mistrz 5.
const SEAT_LOOKS = [1, 1, 2, 3, 4, 4, 5];
// The glade's place of the Łowisko (data/settlement.json).
const HUNTING_GROUND = 'hunting-ground';
// The Kompania Kupców: its seat's place on the glade and the brotherhood.
const MERCHANTS = 'merchants';

const say = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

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
          { id: 'bractwa', art: 'world-brotherhoods', name: glade.name, hash: GROUNDS, dot: grounds ? t('nagroda czeka') : null },
        ],
        { label: t('Świat'), guide: 'world', open: (event, hash) => openView(event, hash, WORLD_KEY) },
      ),
    );
  };
  draw();
  return { update: draw };
}

// The Teren Bractw: the glade, or one of its places.
export function mountGrounds(container, { params = {}, navigate = null } = {}) {
  if (!worldOn()) {
    location.replace('#/osada');
    return {};
  }
  const placeId = params.place ?? null;
  // The glade itself is the huts cut open, with their people (huts-view.js).
  if (!placeId) return mountHuts(container, { title: state.content.brotherhoodsGlade.name, back: WORLD });
  let data = null;
  // The Łowisko's hunt and creatures (/api/brotherhoods/hunting-ground),
  // on its screen alone.
  let ground = null;
  // The Kontrakty Kupców (/api/brotherhoods/contracts) and their tab open,
  // on the Kompania's seat alone.
  let contracts = null;
  let contractsTab = null;
  let failure = null;
  let gone = false;

  async function load() {
    try {
      const [answer, hunting, merchants] = await Promise.all([
        call('GET', '/api/brotherhoods'),
        placeId === HUNTING_GROUND ? call('GET', '/api/brotherhoods/hunting-ground') : null,
        placeId === MERCHANTS ? call('GET', '/api/brotherhoods/contracts') : null,
      ]);
      if (gone) return;
      data = answer.brotherhoods;
      ground = hunting?.huntingGround ?? null;
      contracts = merchants?.contracts ?? null;
      failure = null;
    } catch (error) {
      if (gone) return;
      failure = error;
    }
    render();
  }

  const glade = () => state.content.brotherhoodsGlade;
  const masterOf = (place) => place.master && data.masters.find((one) => one.id === place.master);
  // Whether a seat's master has something to hand over: the chapter's
  // reward or the standing's.
  const waits = (master) => Boolean(master && (master.chapter?.ready || master.standing?.reward));

  // A place on the glade: its picture at its share of the ground, its name
  // under it, and the gold dot of a seat whose master waits.
  function placeLink(place) {
    const hash = `${GROUNDS}/${place.id}`;
    const master = masterOf(place);
    const look = master ? (SEAT_LOOKS[master.standing?.standing.index ?? 0] ?? 1) : 1;
    const art = brotherhoodPlaceArt(place.id, look);
    const link = h(
      'a',
      {
        class: 'settlement-place brotherhoods-place',
        href: hash,
        style: { left: `${place.x}%`, top: `${place.y}%` },
        'aria-label': waits(master) ? t('{name}, nagroda czeka', { name: place.name }) : place.name,
        'data-guide': `bractwa-${place.id}`,
        onClick: (event) => openView(event, hash, GROUNDS_KEY),
      },
      art ? h('span', { class: 'settlement-place-art-box' }, art) : h('span', { class: 'settlement-place-empty' }),
      h('span', { class: 'settlement-place-label', text: place.name }),
      waits(master) && h('span', { class: 'settlement-place-dot', 'aria-hidden': 'true' }),
    );
    if (art) {
      const size = () => (link.style.width = `${(art.naturalWidth / GLADE_UNITS) * 100}%`);
      if (art.complete && art.naturalWidth) size();
      else art.addEventListener('load', size, { once: true });
    }
    return link;
  }

  // The four brotherhoods' standings in one line under the glade's words,
  // as the Akceptacja Bractw's folded line on the Osada's board.
  const standingsLine = () =>
    h(
      'p',
      { class: 'muted brotherhoods-standings-line' },
      data.masters.map((master) => `${master.brotherhood.name}: ${master.standing?.standing.name ?? master.brotherhood.standing?.name ?? ''}`).join(' · '),
    );

  // The glade: on a computer its title and words beside it, as the Osada's
  // board has them, on a phone above it.
  function gladeView() {
    const ground = gladeGround();
    fill(
      container,
      h(
        'div',
        { class: 'settlement-board-view brotherhoods-view' },
        h('div', { class: 'settlement-board-side' }, pageHeading(glade().name, glade().description, { back: WORLD }), standingsLine()),
        h(
          'div',
          { class: `settlement-map brotherhoods-map settlement-map--${dayPart()}`, role: 'group', 'aria-label': t('Plansza: {name}', { name: glade().name }) },
          ground && h('img', { class: 'settlement-map-ground', src: ground, alt: '', decoding: 'async', draggable: 'false' }),
          glade().places.map(placeLink),
        ),
      ),
    );
    fitMap();
  }

  // On a computer the glade fits the screen's height, as the Osada's board
  // does (fitMap in screens/settlement.js).
  function fitMap() {
    const view = container.querySelector('.brotherhoods-view');
    const map = view?.querySelector('.brotherhoods-map');
    if (!map) return;
    if (desktopLayout()) {
      const page = container.closest('.screen--game');
      const below = (page ? parseFloat(getComputedStyle(page).paddingBottom) || 0 : 0) + (parseFloat(getComputedStyle(map).marginBottom) || 0);
      const room = window.innerHeight - (map.getBoundingClientRect().top + window.scrollY) - below;
      const beside = view.clientWidth - SIDE_GAP - SIDE_MIN;
      view.style.setProperty('--board-fit', `${Math.floor(Math.min((room * GLADE_SIZE.width) / GLADE_SIZE.height, beside))}px`);
    }
  }
  window.addEventListener('resize', fitMap);
  const stopLayout = onLayoutChange(fitMap);

  // A place's heading with „Powrót” to the glade.
  const placeHeading = (title, subtitle) =>
    h(
      'div',
      { class: 'page-heading page-heading--back' },
      h('div', { class: 'page-heading-text' }, h('h1', { class: 'page-title', tabindex: '-1', text: title }), subtitle && h('p', { class: 'page-subtitle', text: subtitle })),
      h('button', { type: 'button', class: 'button button--system back-button', onClick: () => leaveView(GROUNDS, 1, GROUNDS_KEY) }, icon('back', { size: 20 }), t('Powrót')),
    );

  // A bar of `now` out of `of`, in the gold of the Akceptacja Bractw.
  const bar = (now, of, label) => {
    const fillBar = h('div', { class: 'meter-fill' });
    fillBar.style.width = `${(of > 0 ? Math.max(0, Math.min(1, now / of)) : 1) * 100}%`;
    return h('div', { class: 'meter resident-relation-meter' }, h('div', { class: 'meter-track', role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': of, 'aria-valuenow': Math.min(now, of) }, fillBar));
  };

  // The master's card: the bust, who they are, and the brotherhood's
  // standing with the bar to the next.
  function masterCard(master) {
    const row = master.standing;
    const words = data.panel;
    const standing = row?.standing;
    const floor = standing?.points ?? 0;
    const ceiling = standing?.next?.points ?? floor;
    const rank = row?.rank > 0 ? `, ${t('ranga {rank}', { rank: row.rank })}` : '';
    return h(
      'section',
      { class: 'card settlement-resident brotherhoods-master' },
      h(
        'div',
        { class: 'settlement-resident-head' },
        h('span', { class: 'settlement-resident-bust' }, residentBust(master.id)),
        h('div', {}, h('p', { class: 'settlement-resident-name', text: `${master.name}, ${master.title}` }), h('p', { class: 'muted settlement-resident-story', text: master.description })),
      ),
      row &&
        h(
          'div',
          { class: 'resident-relation' },
          h(
            'p',
            { class: 'resident-relation-head' },
            h('span', { class: 'resident-relation-standing', text: `${row.name}: ${standing.name}${rank}` }),
            h('span', { class: 'resident-relation-points', text: say(words.points, { points: formatNumber(row.points) }) }),
          ),
          bar(row.points - floor, ceiling - floor, t('{name}: reputacja', { name: row.name })),
          h('p', { class: 'muted resident-relation-next', text: standing.next ? say(words.toNext, { toNext: formatNumber(standing.toNext), next: standing.next.name }) : words.top }),
        ),
    );
  }

  // The chapter of the master's tale (2244–2248): its scene once it has
  // opened, the trial with what it has counted, the reward and „Odbierz”;
  // before its standing, the standing it waits for; after the seventh,
  // the tale told.
  function chapterCard(master) {
    const chapter = master.chapter;
    const head = h('h2', { class: 'section-title', text: t('Opowieść mistrza') });
    if (!chapter) return h('section', { class: 'card brotherhoods-chapter' }, head, h('p', { class: 'muted', text: t('Opowieść skończona: wszystkie rozdziały są już w Księdze Bractw.') }));
    const number = h('p', { class: 'brotherhoods-chapter-number', text: t('Rozdział {index} z {count}', { index: chapter.index + 1, count: master.chapters }) });
    if (!chapter.scene)
      return h(
        'section',
        { class: 'card brotherhoods-chapter' },
        head,
        number,
        h('p', { class: 'brotherhoods-chapter-title', text: chapter.title }),
        h('p', { class: 'muted', text: t('Ten rozdział otworzy się na stopniu {standing}.', { standing: chapter.standing?.name ?? '' }) }),
      );
    const trial = chapter.trial;
    const count = trial ? (trial.minutes ? Math.round(trial.count / 60) : trial.count) : 0;
    const progress = trial ? (trial.minutes ? Math.floor(Math.min(trial.progress, trial.count) / 60) : Math.min(trial.progress, trial.count)) : 0;
    const reward = [t('+{points} pkt reputacji', { points: formatNumber(chapter.reputation) }), chapter.gift && t('dar: {name}', { name: chapter.gift.name })].filter(Boolean).join(', ');
    return h(
      'section',
      { class: `card brotherhoods-chapter${chapter.ready ? ' brotherhoods-chapter--ready' : ''}` },
      head,
      number,
      h('p', { class: 'brotherhoods-chapter-title', text: chapter.title }),
      h('blockquote', { class: 'brotherhoods-scene', text: chapter.scene }),
      trial &&
        h(
          'div',
          { class: 'brotherhoods-trial' },
          h('p', { class: 'brotherhoods-trial-head' }, h('span', { class: 'brotherhoods-trial-label', text: t('Próba') }), h('span', { class: 'resident-relation-points', text: `${formatNumber(progress)} / ${formatNumber(count)}` })),
          h('p', { class: 'brotherhoods-trial-text', text: trial.text }),
          bar(progress, count, t('Próba: {text}', { text: trial.text })),
        ),
      h('p', { class: 'brotherhoods-reward' }, h('span', { class: 'muted', text: t('Nagroda:') }), ` ${reward}`),
      chapter.gift && h('p', { class: 'muted brotherhoods-gift-text', text: chapter.gift.text }),
      chapter.ready
        ? h('button', {
            type: 'button',
            class: 'button button--world',
            text: t('Odbierz'),
            onClick: (event) =>
              withButton(event.currentTarget, async () => {
                const answer = await call('POST', '/api/brotherhoods/chapter', { master: master.id });
                toast(t('{title}: +{points} pkt reputacji ({brotherhood}).', { title: answer.claimed.title, points: formatNumber(answer.claimed.reputation), brotherhood: answer.claimed.brotherhood }));
                if (answer.character) state.character = answer.character;
                await load();
              }),
          })
        : h('p', { class: 'muted brotherhoods-trial-note', text: t('Próba liczy się sama z tego, co robisz w grze. Gdy będzie gotowa, przy siedzibie zaświeci kropka.') }),
    );
  }

  // The brotherhood's standing: its reward waiting, what the standing gives
  // and what the next adds, as in the Akceptacja Bractw.
  function standingCard(master) {
    const row = master.standing;
    if (!row) return null;
    const words = data.panel;
    const list = (label, perks, muted) =>
      perks.length > 0 &&
      h('div', { class: `settlement-standing-perks${muted ? ' settlement-standing-perks--next' : ''}` }, h('p', { class: 'settlement-standing-label', text: label }), h('ul', {}, perks.map((perk) => h('li', { text: perk }))));
    const goodsText = (goods) => goods.map((good) => `${good.name} ×${formatNumber(good.count)}`).join(', ');
    return h(
      'section',
      { class: 'card brotherhoods-standing' },
      h('h2', { class: 'section-title', text: t('Stopień: {standing}', { standing: row.standing.name }) }),
      row.reward &&
        h(
          'div',
          { class: 'settlement-standing-reward' },
          h('p', { class: 'settlement-standing-label', text: say(words.reward, { standings: row.reward.standings.join(', ') }) }),
          h('ul', {}, row.reward.goods.map((good) => h('li', { text: `${good.name} ×${formatNumber(good.count)}` }))),
          h('button', {
            type: 'button',
            class: 'button button--world',
            text: words.claim,
            onClick: (event) =>
              withButton(event.currentTarget, async () => {
                const answer = await call('POST', '/api/settlement/brotherhoods/reward', { brotherhood: row.id });
                toast(say(words.claimed, { list: goodsText(answer.reward.goods) }));
                if (answer.character) state.character = answer.character;
                await load();
              }),
          }),
        ),
      list(words.now, row.perks.now, false),
      row.standing.next && list(say(words.next, { next: row.standing.next.name }), row.perks.next, true),
      h('p', { class: 'muted settlement-standings-how', text: words.how }),
    );
  }

  // The master's gifts held (1812), each with what it does.
  const giftsCard = (master) =>
    master.gifts.length > 0 &&
    h(
      'section',
      { class: 'card brotherhoods-gifts' },
      h('h2', { class: 'section-title', text: t('Dary mistrza') }),
      h('ul', { class: 'brotherhoods-gift-list' }, master.gifts.map((gift) => h('li', {}, h('strong', { text: gift.name }), h('span', { class: 'muted', text: ` ${gift.text}` })))),
    );

  // The Kontrakty Kupców on the Kompania's seat: a trade's answer brings
  // them anew (and the character, which call() takes).
  const contractsPart = (master) =>
    master.brotherhood.id === MERCHANTS &&
    contracts &&
    contractsCard(contracts, {
      tab: contractsTab,
      pick: (id) => {
        contractsTab = id;
        render();
      },
      apply: (answer) => {
        if (answer.contracts) contracts = answer.contracts;
        if (!gone) render();
      },
    });

  function seatView(place, master) {
    fill(container, placeHeading(place.name, master.brotherhood.name), masterCard(master), chapterCard(master), contractsPart(master), giftsCard(master), standingCard(master));
  }

  // The Krąg Bractw: the Księga Bractw, each master's chapters read.
  function circleView(place) {
    const pages = data.book;
    fill(
      container,
      placeHeading(place.name, place.description),
      pages.length === 0
        ? systemPanel(t('Księga Bractw jest jeszcze pusta. Zapisze się w niej każdy rozdział, który usłyszysz od mistrzów.'))
        : pages.map((page) =>
            h(
              'section',
              { class: 'card brotherhoods-book-page' },
              h('h2', { class: 'section-title', text: page.name }),
              h(
                'ol',
                { class: 'brotherhoods-book-list' },
                page.chapters.map((chapter) => h('li', {}, h('p', { class: 'brotherhoods-chapter-title', text: chapter.title }), h('p', { class: 'muted brotherhoods-book-scene', text: chapter.scene }))),
              ),
            ),
          ),
    );
  }

  // A place's levels, as at the Walka's Bestiariusz.
  const levelsOf = (area) =>
    area.minLevel === area.maxLevel ? t('poz. {level}', { level: area.minLevel }) : t('poz. {min}–{max}', { min: area.minLevel, max: area.maxLevel });
  const awayText = () => t('Twoja postać jest teraz w drodze. Na łowy ruszysz, gdy wróci.');

  // The Łowisko (2249 B with the author's change; hunting-ground.js in the
  // engine): the creatures met whose trophies the character lacks, by the
  // places of their hunts in the order of their levels, each a row as in
  // the Bestiariusz with its trophy beside it; a tap shows its hunt.
  function huntingGroundView(place) {
    const groups = [];
    for (const creature of ground.creatures) {
      const last = groups.at(-1);
      if (last?.area.id === creature.area.id) last.creatures.push(creature);
      else groups.push({ area: creature.area, creatures: [creature] });
    }
    const art = brotherhoodPlaceArt(place.id);
    fill(
      container,
      placeHeading(place.name, place.description),
      h(
        'section',
        { class: 'card brotherhoods-hunt-intro' },
        art && h('span', { class: 'brotherhoods-hunt-art' }, art),
        h(
          'div',
          { class: 'brotherhoods-hunt-how' },
          h('p', { text: t('Wybierz stwora, którego trofeum jeszcze nie masz. Łowy trwają {time}, a w każdej walce spotkasz tylko jego. Za wygraną zgarniesz jego trofeum na pewno.', { time: formatMinutes(ground.minutes) }) }),
          state.character?.activity && h('p', { class: 'muted', text: awayText() }),
        ),
      ),
      groups.length === 0
        ? systemPanel(t('Nie ma teraz stwora na łowy. Łowisko proponuje stwory spotkane już na wyprawach, których trofeum jeszcze nie masz.'))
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
  // the choice kept for the Walka's explorations too) and „Ruszaj na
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
      h('p', { class: 'muted', text: t('Łowy trwają {time}, a w każdej walce spotkasz tylko tego stwora. Za wygraną zgarniesz jego trofeum na pewno, a do tego złoto, doświadczenie i łupy jak z wyprawy.', { time: formatMinutes(ground.minutes) }) }),
      potions && h('div', { class: 'brotherhoods-hunt-potions' }, potions.element),
      away && h('p', { class: 'muted', text: awayText() }),
      h('button', {
        type: 'button',
        class: 'button button--world',
        disabled: away,
        text: t('Ruszaj na łowy'),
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
    if (failure) return fill(container, pageHeading(glade().name, null, { back: WORLD }), systemPanel(failure.message));
    if (!data) return fill(container, pageHeading(glade().name, null, { back: WORLD }), h('p', { class: 'muted', text: t('Wczytywanie…') }));
    const place = placeId && glade().places.find((one) => one.id === placeId);
    if (placeId && !place) return location.replace(GROUNDS);
    if (!place) return gladeView();
    if (place.id === HUNTING_GROUND && !ground) return fill(container, placeHeading(place.name, place.description), h('p', { class: 'muted', text: t('Wczytywanie…') }));
    const master = masterOf(place);
    if (master) return seatView(place, master);
    if (place.id === 'circle') return circleView(place);
    return huntingGroundView(place);
  }

  render();
  load();
  return {
    update: render,
    unmount() {
      gone = true;
      window.removeEventListener('resize', fitMap);
      stopLayout();
    },
  };
}
