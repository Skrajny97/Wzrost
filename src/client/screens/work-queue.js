// A worker's queue of orders in the Profesje (#/profesje/kolejka/…; the look
// the author accepted on 22.12.2026, 3197): the work under way as its
// animated scene, large, and under it the orders waiting, one after another
// along a path; and the steps of a new order, one question on each: what
// work, what of, how much. What is chosen stays in the forms' last choices
// (work-parts.js), so the professions' own screens and the queue remember
// the same. „Co oprawić?” is the Oprawianie's own figure (setting-form.js),
// „Co posiać?” the Systemowe Pole's own board (farm-field.js). A Kultywacja
// stands among the works too (29.12.2026), with its scene and the choice of its
// time as on its own card (cultivation.js), for a character that has it open.

import { classSprite, goldArt, itemSprite, navArt, scrollArt, timePointsArt } from '../art.js';
import { droppedCardsSection } from '../cards.js';
import { atHand, chestTold, inChest, withChest } from '../chest-goods.js';
import { jewelOresAt, patternCost } from '../craft-cost.js';
import { pantryTitle, stockStrip, tierLine } from '../craft-tiles.js';
import { cultivationFoot, cultivationGains, cultivationPlanOf, keepLength, mayMeditate, startLength } from '../cultivation.js';
import { fill, growBar, h, icon, setTimer } from '../dom.js';
import { farmExpected, farmField } from '../farm-field.js';
import { countOf, formatCountdown, formatDecimal, formatMinutes, formatNumber, timeFormat } from '../format.js';
import { t } from '../i18n.js';
import { CLASS_ICONS, SLOT_ICONS, SYSTEM_POINTS_ICON } from '../icons.js';
import { limitedWords } from '../limited-goods.js';
import { orbField } from '../orbs.js';
import { workFigure, workScene } from '../scenes.js';
import { settingForm } from '../setting-form.js';
import { playSound } from '../sound.js';
import { spaceRow } from '../space-offers.js';
import { activityFinished, call, serverNow, state, timePointsNow } from '../state.js';
import { skipControl } from '../time.js';
import { closeSheet, confirmAction, howItWorks, openSheet, systemPanel, toast, wayRow, withButton } from '../ui.js';
import {
  BREW_CHOICE,
  COOK_CHOICE,
  CRAFT_CHOICE,
  FARM_CHOICE,
  FISH_CHOICE,
  HASHES,
  HERB_CHOICE,
  JEWEL_CHOICE,
  MINE_CHOICE,
  PROFESSIONS_HOME,
  amountPicker,
  chestOf,
  cropIcon,
  dishIcon,
  fishIcon,
  goodCells,
  goodChips,
  herbIcon,
  jewelIcon,
  keptLines,
  keptText,
  lackCells,
  loadChoice,
  mineralIcon,
  minutesPicker,
  patternIcon,
  percentText,
  potionIcon,
  saveChoice,
  usedCells,
  workMinutes,
} from '../work-parts.js';
import {
  JOBS,
  activityOf,
  collectBox,
  doingText,
  gainRow,
  jobArt,
  jobOf,
  meditatorOf,
  minutesLeftFor,
  placeOf,
  professionOf,
  queueHash,
  queueTitle,
  repeatButton,
  sendWork,
  spanMinutes,
  startText,
  stopWork,
  whenText,
  workArt,
  workText,
  workerAvatar,
  workerBody,
  workerName,
  workerOfSlug,
  workerState,
  workersOf,
  worksCount,
} from '../work-queue.js';
import { FORM_TILE, TABLE, craftClasses, hiddenRarities, itemLevelChoice, levelCard, shadows } from './professions.js';

const NEW = 'nowe';
const TIME = 'czas';
const SCROLLS = { zwoj: 'scroll', 'zwoj-utrwalenia': 'steadyScroll' };
const clock = (at) => timeFormat.format(new Date(at));
const count = (n) => formatNumber(n);
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
// Each work in the genitive, for its profession's level (levelCard).
const WORKS = { herbalism: 'zbierania', alchemy: 'warzenia', crafting: 'wyrobu', mining: 'kopania', jewelcrafting: 'pracy', fishing: 'łowienia', farming: 'uprawy', cooking: 'gotowania' };

// The order added last, lit on its queue's page until the next look.
let fresh = null;

export function mountWorkQueue(container, { params, navigate }) {
  const character = () => state.character;
  const collected = params.worker === 'odebrane';
  const number = workerOfSlug(params.worker);
  if (!character().professions?.queue || (collected ? !state.collected : !workersOf().includes(number))) {
    location.replace(PROFESSIONS_HOME);
    return {};
  }
  const steps = (params.picks ?? '').split('/').filter(Boolean);
  const job = JOBS.find((one) => one.slug === params.step) ?? null;
  const name = collected ? '' : workerName(number);
  // What goes on with the page's clock: the scene, the countdown, the bar.
  let ticks = [];
  let paths = [];
  const lines = new ResizeObserver(() => paths.forEach((path) => path.draw()));

  // --- The page and its parts --------------------------------------------

  function page(title, subtitle, back, ...body) {
    fill(
      container,
      h(
        'div',
        { class: 'page-heading page-heading--back' },
        h('div', { class: 'page-heading-text' }, h('h1', { class: 'page-title', tabindex: '-1', text: title }), subtitle && h('p', { class: 'page-subtitle', text: subtitle })),
        h('a', { class: 'button button--system back-button', href: back }, icon('back', { size: 20 }), t('Powrót')),
      ),
      h('div', { class: 'wq' }, body),
    );
  }
  const step = (title, back, ...body) => page(title, `${name}, ${t(job.name)}`, back, ...body);
  const jobHash = (...more) => queueHash(number, job.slug, ...more);

  // A tile to pick, a link to the next step: its picture, name and a few
  // words under it.
  const pick = ({ art, name: label, small, off = false, href, good = false }) =>
    h(href ? 'a' : 'span', { class: `wq-pick${off ? ' wq-pick--off' : ''}`, href }, art, h('strong', { text: label }), [small].flat().filter(Boolean).map((text) => h('small', { class: good ? 'wq-good' : null, text })));
  // What the System still hides, as one tile: how many, and from which level
  // the next one shows; a tap tells each one's level, with its shadow.
  const hiddenPick = (hidden, art, wide = false) => {
    if (hidden.length === 0) return null;
    const words = [h('strong', { text: countOf(hidden.length, 'ukryty', 'ukryte', 'ukrytych') }), h('small', { text: t('od {level}. poz.', { level: Math.min(...hidden.map((one) => one.level)) }) })];
    return h(
      'button',
      {
        type: 'button',
        class: wide ? 'wq-recipe wq-recipe--hidden' : 'wq-pick wq-pick--off',
        'aria-label': `${countOf(hidden.length, 'ukryty', 'ukryte', 'ukrytych')}. ${hidden[0].hint}`,
        onClick: () => openSheet(h('h2', { class: 'sheet-title', text: t('Ukryte przez System') }), shadows(hidden, art, (n) => countOf(n, 'ukryty', 'ukryte', 'ukrytych'))),
      },
      icon('lock', { size: wide ? 22 : 30 }),
      wide ? h('span', { class: 'wq-recipe-text' }, words) : words,
    );
  };
  // Under the first step of a work: the level of its profession, how far to
  // the next, what it adds to the stats, and how the work goes, folded.
  const levelFoot = () => {
    const { list } = character().professions;
    const profession = list.find((one) => one.id === professionOf(job));
    const about = viewOf(profession.id)?.about;
    const card = levelCard(profession, t(WORKS[profession.id]));
    if (about) card.append(howItWorks(null, job.id === 'setting' ? about.set : (about.craft ?? about)));
    return card;
  };

  // The last step's card: the figure at that work in its place, what it
  // makes in the corner, and under them the choice, what it takes, when it
  // begins and the button.
  function orderCard(art, ...body) {
    return cardOf('', art, body);
  }
  // With more to choose under it, a lower picture.
  const longCard = (art, ...body) => cardOf(' wq-stage--short', art, body);
  function cardOf(size, art, body) {
    const profession = professionOf(job);
    const place = placeOf(profession);
    const figure = workFigure(profession, { avatar: number > 0 });
    return h(
      'section',
      { class: 'card wq-card' },
      h('div', { class: `wq-stage${size}`, 'aria-hidden': 'true', vars: place ? { '--sides': `url("${place}")` } : {} }, figure, art && h('span', { class: 'wq-badge' }, art)),
      h('div', { class: 'wq-under' }, body),
    );
  }
  const viewOf = (profession) => {
    const { professions } = character();
    return professions[{ herbalism: 'gathering', alchemy: 'brewing', crafting: 'workshop' }[profession] ?? profession];
  };
  // „Dalej” under a long choice, in sight over the bottom tabs.
  const nextBar = (...children) => h('div', { class: 'wq-nextbar' }, children);
  const row = (label, value) => h('p', { class: 'wq-row' }, h('span', { text: label }), h('b', { text: value }));
  // How long the order takes, one piece of it too (`each`), and when it begins; under it what it
  // brings its profession.
  const timeRow = (minutes, each = null) => [
    h('p', { class: 'wq-row' }, h('span', {}, t('Potrwa {time}', { time: formatMinutes(spanMinutes(minutes, job)) }), each !== null && h('small', { text: t('po {time} na sztukę', { time: formatMinutes(spanMinutes(workMinutes(1, each))) }) })), h('b', { text: startText(number) })),
    gainRow(professionOf(job), minutes),
  ];
  const small = (text) => text && h('p', { class: 'muted small', text });
  // Where what an order lacks comes from, by the group of the good.
  const SOURCES = {
    herb: { href: HASHES.herbalism, name: 'Do Zielarstwa' },
    fish: { href: HASHES.fishing, name: 'Do Rybołówstwa' },
    crop: { href: HASHES.farming, name: 'Do Rolnictwa' },
    part: { href: TABLE, name: 'Do Stołu rozbiórki', note: 'Części zrobisz z materiałów na Stole rozbiórki albo kupisz w Skupie złomu.' },
    mineral: { href: HASHES.mining, name: 'Do Górnictwa', note: 'Kamienie i kruszce wydobędziesz w Górnictwie.' },
  };
  const lacking = (goods) => [
    lackCells(goods),
    [...new Set(goods.filter((one) => one.have < one.need).map((one) => one.group ?? 'herb'))]
      .map((group) => SOURCES[group])
      .filter(Boolean)
      .map(({ href, name: label, note }) => [note && small(t(note)), h('a', { class: 'button button--world', href, text: t(label) })]),
  ];
  // Why the slider ends before the goods do: the hours the queue has left.
  const shortQueue = (fits, most) => fits < most && small(t('Cała kolejka może trwać najwyżej {hours} h.', { hours: character().professions.queue.hours }));
  // The last step's button, in sight over the bottom tabs however long the
  // step is.
  const goBar = (button) => h('div', { class: 'wq-go' }, button);
  const addButton = () => h('button', { type: 'button', class: 'button button--system', text: workerState(number).queued ? t('Dodaj do kolejki') : t('Zacznij pracę') });

  // Sends the order and shows the queue with it.
  async function add(path, body) {
    const before = new Set(workerState(number).waiting.map((order) => order.id));
    const queued = await sendWork(number, path, body);
    playSound('collect');
    fresh = queued ? (workerState(number).waiting.find((order) => !before.has(order.id))?.id ?? null) : null;
    location.replace(queueHash(number));
  }

  // How long an order for this queue may last yet, in minutes of work.
  const minutesLeft = () => minutesLeftFor(number, job);
  const tooLong = () => {
    const { hours } = character().professions.queue;
    return h('p', { class: 'herb-room herb-room--full', text: job.id === 'cultivation' ? t('Cała kolejka może trwać najwyżej {hours} h. Kultywacja już się nie zmieści.', { hours }) : t('Cała kolejka może trwać najwyżej {hours} h. Ta praca już się nie zmieści.', { hours }) });
  };
  // The most of a work of `each` minutes a piece that fits there.
  function mostInQueue(most, each) {
    const left = minutesLeft();
    if (left === Infinity) return most;
    let fits = Math.min(most, Math.floor(left / each) + 1);
    while (fits > 0 && workMinutes(fits, each) > left) fits -= 1;
    return fits;
  }
  const allowedMinutes = (allowed) => allowed.filter((minutes) => minutes <= minutesLeft());

  // --- The queue ----------------------------------------------------------

  function showQueue() {
    const worker = workerState(number);
    const { running, ended, waiting, away, stands, taken, places, endsAt } = worker;
    const last = endsAt !== null ? t('koniec o {at}', { at: clock(endsAt) }) : null;
    const ready = ended.length > 0 && countOf(ended.length, 'zlecenie gotowe', 'zlecenia gotowe', 'zleceń gotowych');
    const subtitle = running ? [ready || worksCount(taken), last].filter(Boolean).join(', ') : ready || (stands ? t('kolejka stoi') : t('nic nie czeka'));
    const [first, ...others] = ended;
    const from = ended.length + (running ? 1 : 0);
    const tiles = [...(running ? [] : others.map((order, index) => orderTile(order, index + 1, true))), ...waiting.map((order, index) => orderTile(order, from + index, false))];
    if (worker.takes) tiles.push(addTile(worker));
    page(
      queueTitle(number),
      subtitle,
      PROFESSIONS_HOME,
      running && ended.map((order) => endedRow(order)),
      running ? runningCard(running, ended.length + 1) : first && endedCard(first),
      away && systemPanel(`${name} ${doingText(number)}.`, t('Zlecenia dodasz tu, gdy skończy.')),
      stands && !away && standsCard(),
      tiles.length > 0 && path(tiles, Boolean(running || first), !running && others.length > 0),
      running && ended.length > 0 && collectBox(navigate),
      // „Powtórz ostatnie”: its last order once more, behind what waits, lit
      // as any order just added.
      againRow(),
      // The places to buy: five, then eight (3143 A), in the Sklep Systemu.
      spaceRow('places', 'queue-places'),
      givenPlaces(),
    );
    fresh = null;
  }

  function againRow() {
    const before = new Set(workerState(number).waiting.map((order) => order.id));
    return repeatButton(
      number,
      { class: 'wq-more wq-more--again' },
      (last) => [icon('swap', { size: 22 }), h('span', {}, h('strong', { text: t('Powtórz ostatnie') }), h('small', { text: `${t(jobOf(last).name)}: ${workText(last)}` }))],
      (queued) => {
        playSound('collect');
        fresh = queued ? (workerState(number).waiting.find((order) => !before.has(order.id))?.id ?? null) : null;
        render();
      },
    );
  }

  // The work under way: its scene as its profession's screen has it, as
  // large, with its Kulki Profesji and the shelf of what is done, „Przewiń”
  // and „Przerwij” beside it.
  function runningCard(work, index) {
    const avatar = workerAvatar(number);
    const profession = professionOf(jobOf(work));
    const scene = workScene(profession, work, { avatar: Boolean(avatar) });
    const stage = scene?.element.querySelector('.scene-stage');
    const shelf = scene?.element.querySelector('.scene-shelf');
    const countdown = h('p', { class: 'countdown', 'aria-live': 'off' });
    const progress = h('div', { class: 'bar-fill bar-fill--system' });
    const costs = [];
    const skip = () => tool(timePointsArt(30), t('Przewiń'), () => skipSheet(work, avatar), costs);
    const stop = () => tool(navArt('oboz') ?? icon('close', { size: 24 }), t('Przerwij'), (event) => stopWork(event.currentTarget, work, avatar, navigate));
    const tick = (now) => {
      setTimer(countdown, formatCountdown(Math.max(0, work.endsAt - now)));
      const done = (now - work.startedAt) / (work.endsAt - work.startedAt);
      growBar(progress, done);
      scene?.update(done);
      const minutes = Math.min(Math.ceil(Math.max(0, work.endsAt - now) / 60000), timePointsNow(character(), now).points);
      for (const { button, cost } of costs) {
        cost.textContent = count(minutes);
        button.disabled = minutes < 1;
      }
    };
    ticks.push(tick);
    const place = placeOf(profession);
    return h(
      'section',
      { class: 'card wq-run', 'aria-label': t(jobOf(work).name) },
      h(
        'div',
        { class: 'wq-stagerow', vars: place ? { '--sides': `url("${place}")` } : {} },
        h('div', { class: 'wq-side' }, skip(), stop()),
        h('div', { class: 'wq-stagebox' }, stage && (avatar ? stage : orbField(work, stage, 'profession')), h('span', { class: 'wq-number', text: String(index) })),
        h('div', { class: 'wq-side' }, shelf),
      ),
      h(
        'div',
        { class: 'wq-info' },
        h('div', { class: 'wq-timerow' }, countdown, h('p', {}, h('b', { text: `${t(jobOf(work).name)}, ${t('do {at}', { at: clock(work.endsAt) })}` }), h('span', { text: workText(work) }))),
        h('div', { class: 'bar bar--system' }, progress),
        h('div', { class: 'wq-toolrow' }, skip(), stop()),
      ),
    );
  }
  function tool(art, label, onClick, costs = null) {
    const cost = costs && h('small', {});
    const button = h('button', { type: 'button', class: 'wq-tool', onClick }, art, h('span', { text: label }), cost);
    if (costs) costs.push({ button, cost });
    return button;
  }
  function skipSheet(work, avatar) {
    const control = skipControl(avatar === 2 ? 'avatar2' : avatar ? 'avatar' : 'activity', (now) => work.endsAt - now, t(jobOf(work).name), { done: closeSheet });
    const tick = (now) => control.element.isConnected && control.update(now);
    ticks.push(tick);
    openSheet(h('h2', { class: 'sheet-title', text: t('Przewiń') }), control.element);
  }

  // The first of the works ready to collect, with nothing under way: its
  // scene still, and the button for all.
  function endedCard(work) {
    const profession = professionOf(jobOf(work));
    const place = placeOf(profession);
    const scene = workScene(profession, work, { avatar: number > 0 });
    scene?.update(1);
    return h(
      'section',
      { class: 'card wq-run wq-run--done', 'aria-label': t(jobOf(work).name) },
      h(
        'div',
        { class: 'wq-stagerow', vars: place ? { '--sides': `url("${place}")` } : {} },
        h('div', { class: 'wq-side' }),
        h('div', { class: 'wq-stagebox' }, scene?.element.querySelector('.scene-stage'), h('span', { class: 'wq-number' }, icon('check', { size: 16 }))),
        h('div', { class: 'wq-side' }, scene?.element.querySelector('.scene-shelf')),
      ),
      h('div', { class: 'wq-info' }, h('div', { class: 'wq-timerow' }, h('p', { class: 'countdown wq-gold', text: t('Gotowe') }), h('p', {}, h('b', { text: t(jobOf(work).name) }), h('span', { text: workText(work) }))), collectBox(navigate)),
    );
  }
  const endedRow = (work) => h('div', { class: 'wq-more wq-more--done' }, h('span', { class: 'wq-check wq-check--in' }, icon('check', { size: 16 })), h('span', {}, h('strong', { text: t(jobOf(work).name) }), h('small', { text: workText(work) })), h('b', { text: t('gotowe') }));

  // Orders waiting with nothing to go on after: the character was called
  // back from its work.
  const standsCard = () =>
    h(
      'section',
      { class: 'card wq-stands' },
      h('p', { text: t('Kolejka stoi i nic w niej nie rusza. Wznów ją, a od razu zacznie się pierwsze czekające zlecenie.') }),
      h('button', { type: 'button', class: 'button button--system', text: t('Wznów'), onClick: (event) => withButton(event.currentTarget, () => call('POST', '/api/professions/queue/resume', workerBody(number))) }),
    );

  function orderTile(order, index, done) {
    const art = jobArt(jobOf(order));
    const time = done ? t('gotowe') : order.startedAt === null ? t('potrwa {time}', { time: formatMinutes(Math.ceil(order.span / 60000)) }) : t('od {from} do {to}', { from: clock(order.startedAt), to: clock(order.endsAt) });
    const body = [
      h('span', { class: 'wq-scene', vars: art ? { '--scene': `url("${art}")` } : {} }, h('span', { class: 'wq-number' }, done ? icon('check', { size: 15 }) : String(index + 1)), h('span', { class: 'wq-thing' }, workArt(order))),
      h('span', { class: 'wq-words' }, h('strong', { text: t(jobOf(order).name) }), h('span', { class: 'wq-what', text: workText(order) }), h('span', { class: 'wq-time', text: time })),
    ];
    if (done) return h('div', { class: 'wq-order wq-order--done' }, body);
    return h('button', { type: 'button', class: `wq-order${order.id === fresh ? ' wq-order--lit' : ''}`, 'data-order': String(order.id), onClick: () => orderSheet(order, time) }, body);
  }
  const addTile = (worker) =>
    h(
      'a',
      { class: 'wq-order wq-order--add', href: queueHash(number, NEW), 'data-guide': 'queue-add' },
      h('span', { class: 'wq-plus', 'aria-hidden': 'true', text: '+' }),
      h('strong', { text: t('Dodaj zlecenie') }),
      h('span', { class: 'wq-time', text: worker.queued && worker.endsAt === null ? t('poczeka w kolejce') : startText(number) }),
    );

  // An order waiting: what it is, and out of the queue with it. What it took
  // comes back whole.
  function orderSheet(order, time) {
    const takes = ['potions', 'dishes', 'items', 'jewels'].includes(order.kind);
    const { waiting } = workerState(number);
    const remove = async (button, body, sure) => {
      if (sure && !(await confirmAction(sure))) return;
      await withButton(button, async () => {
        await call('POST', '/api/professions/queue/remove', body);
        closeSheet();
        toast(takes || body.all ? t('Usunięto z kolejki. Zabrane rzeczy wróciły do postaci.') : t('Usunięto z kolejki.'));
      });
    };
    openSheet(
      h('h2', { class: 'sheet-title', text: t(jobOf(order).name) }),
      h('div', { class: 'set-chosen' }, workArt(order).length > 0 && h('span', { class: 'set-chosen-art' }, workArt(order)[0]), h('div', {}, h('p', { class: 'item-title', text: workText(order) }), h('p', { class: 'muted small', text: time }))),
      takes && h('p', { class: 'sheet-text', text: t('Zlecenie zabrało już wszystko, czego potrzebuje. Gdy usuniesz je z kolejki, wszystko wróci do postaci.') }),
      h('button', { type: 'button', class: 'button button--world', text: t('Usuń z kolejki'), onClick: (event) => remove(event.currentTarget, { id: order.id }) }),
      waiting.length > 1 &&
        h('button', {
          type: 'button',
          class: 'quiet-button',
          text: t('Usuń wszystkie czekające ({count})', { count: count(waiting.length) }),
          onClick: (event) =>
            remove(event.currentTarget, { all: true, ...workerBody(number) }, {
              title: t('Usunąć wszystkie czekające zlecenia?'),
              text: t('Praca, która trwa, zostanie. Wszystko, co zabrały czekające zlecenia, wróci do postaci.'),
              confirmLabel: t('Usuń'),
              danger: true,
            }),
        }),
    );
  }

  // The tiles in their order with the path between them, drawn again as
  // the page's width changes. `above`: a card over them it comes from.
  function path(tiles, above, done) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'wq-lines');
    svg.setAttribute('aria-hidden', 'true');
    const box = h('div', { class: `wq-path${above ? ' wq-path--after' : ''}${tiles.length > 4 ? ' wq-path--many' : ''}` }, svg, tiles);
    const draw = () => {
      const { left, top } = box.getBoundingClientRect();
      const at = tiles.map((tile) => {
        const r = tile.getBoundingClientRect();
        return { l: r.left - left, r: r.right - left, t: r.top - top, b: r.bottom - top, y: r.top - top + 23, x: r.left - left + r.width / 2, done: tile.classList.contains('wq-order--done') };
      });
      const shapes = [];
      const go = (d, tip, gone) => shapes.push([d, gone ? 'wq-gone' : 'wq-go'], [tip, gone ? 'wq-tip wq-tip--gone' : 'wq-tip']);
      if (above && at[0]) go(`M${at[0].x} 1V${at[0].t - 9}`, `M${at[0].x} ${at[0].t - 1}l-7 -10h14z`, done);
      for (let i = 0; i + 1 < at.length; i += 1) {
        const [a, b] = [at[i], at[i + 1]];
        if (b.l > a.l) go(`M${a.r} ${a.y}H${b.l - 9}`, `M${b.l - 1} ${a.y}l-10 -7v14z`, a.done && b.done);
        else {
          const mid = (a.b + b.t) / 2 - 2;
          go(`M${a.x} ${a.b}V${mid}H${b.x}V${b.t - 9}`, `M${b.x} ${b.t - 1}l-7 -10h14z`, a.done && b.done);
        }
      }
      svg.replaceChildren(
        ...shapes.map(([d, className]) => {
          const shape = document.createElementNS(NS, 'path');
          shape.setAttribute('d', d);
          shape.setAttribute('class', className);
          return shape;
        }),
      );
    };
    paths.push({ draw });
    lines.observe(box);
    return box;
  }

  // The bought places given back, for a week after the queues got their
  // hours (the author, 22.12.2026).
  function givenPlaces() {
    const { returns } = character().professions.queue;
    if (!returns || returns.endsAt <= serverNow()) return null;
    return h(
      'button',
      { type: 'button', class: 'wq-more', onClick: () => returnSheet(returns) },
      icon(SYSTEM_POINTS_ICON, { size: 20 }),
      h('span', {}, h('strong', { text: t('Oddaj kupione miejsca') }), h('small', { text: t('{points} Punktów Systemu z powrotem. {until}.', { points: count(returns.points), until: limitedWords(returns.endsAt) }) })),
      icon('chevron', { size: 18 }),
    );
  }
  function returnSheet({ points, places, hours }) {
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Oddaj kupione miejsca') }),
      h('p', { class: 'sheet-text', text: t('Po Twoim zakupie zmieniliśmy, na ile godzin naprzód ustawisz kolejkę. Dlatego możesz oddać kupione miejsca.') }),
      h('p', { class: 'sheet-text', text: t('Dostaniesz z powrotem {points} Punktów Systemu. Każda Twoja kolejka pomieści znowu {places} zlecenia, ustawione na {hours} h naprzód.', { points: count(points), places, hours }) }),
      h('p', { class: 'sheet-text', text: t('Zlecenia, które już czekają w kolejce, zostaną w niej do końca.') }),
      h('button', {
        type: 'button',
        class: 'button button--system',
        text: t('Oddaj za {points} Punktów Systemu', { points: count(points) }),
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            await call('POST', '/api/professions/queue/places/return');
            closeSheet();
            playSound('system');
            toast(t('Masz z powrotem {points} Punktów Systemu.', { points: count(points) }));
          }),
      }),
    );
  }

  // --- A new order: what work ---------------------------------------------

  function showJobs() {
    const { list } = character().professions;
    page(
      t('Jaka praca?'),
      `${name}, ${t('nowe zlecenie')}`,
      queueHash(number),
      h(
        'div',
        { class: 'wq-picks wq-picks--jobs' },
        JOBS.map((one) => {
          const profession = list.find((each) => each.id === professionOf(one));
          const cultivation = one.id === 'cultivation';
          if (cultivation ? !character().cultivation : !profession || profession.soon) return null;
          // Why it is no work for now: its level, or who has the one Kultywacja.
          const shut = cultivation ? hasIt() : profession.locked && t('od poz. {level}', { level: profession.unlockLevel });
          const art = jobArt(one);
          const body = [
            h('span', { class: 'wq-job-art', vars: art ? { '--scene': `url("${art}")` } : {} }, one.id === 'setting' && h('span', { class: 'wq-gem' }, mineralIcon('sapphire')), shut && icon('lock', { size: 24 })),
            h('strong', { text: t(one.name) }),
            shut && h('small', { text: shut }),
          ];
          return shut ? h('span', { class: 'wq-job wq-pick--off' }, body) : h('a', { class: 'wq-job', href: queueHash(number, one.slug), 'data-job': one.id }, body);
        }),
      ),
    );
  }

  // Another one has a Kultywacja, so this one cannot take any: who, in a few words.
  function hasIt() {
    const other = meditatorOf();
    if (other === null || other === number) return null;
    return [t('ma ją już postać'), t('ma ją już Awatar'), t('ma ją już Drugi Awatar')][other];
  }

  // --- The Kultywacja -------------------------------------------------------

  function showCultivation() {
    const plan = cultivationPlanOf(number);
    const every = plan.lengths.map((length) => length.minutes);
    if (!plan.possible) {
      return step(t('Jak długo?'), queueHash(number, NEW), orderCard(null, h('p', { class: 'wq-about', text: t('Twoja postać dogoniła klasę, a Kultywacja ma najwyższy poziom: medytacja nic teraz nie da.') })), cultivationFoot(plan));
    }
    return timeStep({
      back: queueHash(number, NEW),
      art: null,
      allowed: every,
      // As long as chosen last, or as the queue still has room for.
      choice: { minutes: Math.min(startLength(plan), allowedMinutes(every).at(-1) ?? 0) },
      keep: keepLength,
      title: 'Czas Kultywacji',
      facts: (minutes) => cultivationGains(plan, minutes),
      begin: (minutes) => t('Medytuj · {time}', { time: formatMinutes(minutes) }),
      foot: cultivationFoot(plan),
      send: (minutes) => add('/api/cultivation', { minutes }),
    });
  }

  // --- Potions and dishes --------------------------------------------------

  const RECIPES = {
    alchemy: {
      kinds: ['herb', 'pantry', 'part', 'potion'],
      path: '/api/professions/brew',
      question: 'Jaka mikstura?',
      choice: BREW_CHOICE,
      icon: potionIcon,
      list: (mine) => mine.professions.brewing.recipes,
      each: () => character().professions.brewing.potionMinutes,
      takes: (recipe) => [...recipe.herbs, ...(recipe.ingredients ?? [])],
      about: (recipe) => [recipe.description],
      title: 'Liczba mikstur',
      count: (n) => countOf(n, 'mikstura', 'mikstury', 'mikstur'),
      notes: () => [t('Każda uwarzona mikstura ma {chance}% szans na jedną dodatkową.', { chance: formatDecimal(Math.round(character().professions.brewing.bonusChance * 1000) / 10) })],
    },
    cooking: {
      kinds: ['herb', 'pantry'],
      path: '/api/professions/cook',
      question: 'Jaka potrawa?',
      choice: COOK_CHOICE,
      icon: dishIcon,
      list: (mine) => mine.professions.cooking.dishes,
      each: () => character().professions.cooking.dishMinutes,
      takes: (recipe) => recipe.ingredients,
      about: (recipe) => [recipe.description, t('Posiłek: {bonus} przez {time} wypraw.', { bonus: recipe.bonus, time: formatMinutes(character().professions.cooking.mealMinutes) })],
      title: 'Liczba potraw',
      count: (n) => countOf(n, 'potrawa', 'potrawy', 'potraw'),
      notes: () => [character().professions.cooking.mastery, t('Potrawy trafią do Spiżarni.')],
    },
  };

  function showRecipes(kind) {
    step(
      t(kind.question),
      queueHash(number, NEW),
      withChest(kind.kinds, () => {
        const all = kind.list(atHand(character()));
        return h(
          'div',
          { class: 'wq-recipes' },
          h('p', { class: 'wq-recipes-note', text: t('Przy składniku: ile zużyjesz na jedną sztukę i ile masz.') }),
          all
            .filter((recipe) => !recipe.hidden)
            .reverse()
            .map((recipe) => recipeRow(kind, recipe)),
          hiddenPick(all.filter((recipe) => recipe.hidden), kind.icon, true),
        );
      }),
      levelFoot(),
    );
  }
  // One recipe: its picture, name and level, how many of it the character
  // has and could make, and what one takes of what it has.
  const recipeRow = (kind, recipe) =>
    h(
      'a',
      { class: `wq-recipe${recipe.most === 0 ? ' wq-recipe--short' : ''}`, href: jobHash(recipe.id), 'data-recipe': recipe.id },
      h('span', { class: 'wq-recipe-art', 'aria-hidden': 'true' }, kind.icon(recipe.id)),
      h(
        'span',
        { class: 'wq-recipe-text' },
        h('span', { class: 'wq-recipe-head' }, h('strong', { text: recipe.name }), h('small', { text: t('poz. {level}', { level: count(recipe.level) }) })),
        h('small', { text: `${capital(keptText(recipe))} · ${recipe.most > 0 ? t('starczy na {count}', { count: count(recipe.most) }) : t('brak składników')}` }),
        goodChips(kind.takes(recipe)),
      ),
    );

  function showRecipe(kind, id) {
    const known = kind.list(character()).find((recipe) => recipe.id === id && !recipe.hidden);
    if (!known) return location.replace(jobHash());
    const choice = loadChoice(kind.choice);
    return step(
      known.name,
      jobHash(),
      withChest(kind.kinds, () => {
        const recipe = kind.list(atHand(character())).find((one) => one.id === id);
        const takes = kind.takes(recipe);
        const each = kind.each();
        const about = [
          h('p', { class: 'wq-about', text: kind.about(recipe).filter(Boolean).join(' ') }),
          h('p', { class: 'wq-owned', text: `${capital(keptText(recipe))} · ${t('poz. {level}', { level: count(recipe.level) })}` }),
        ];
        if (recipe.most === 0) return longCard(kind.icon(id), about, lacking(takes));
        const most = mostInQueue(recipe.most, each);
        if (most < 1) return longCard(kind.icon(id), about, tooLong());
        let amount = Math.min(most, Math.max(1, choice.recipe === id ? (choice.count ?? 6) : 6));
        const facts = h('div', { class: 'wq-facts' });
        const picker = amountPicker(most, amount, t(kind.title), kind.count, (next) => {
          amount = next;
          fill(facts, usedCells(takes, amount), small(chestOf(takes, amount)), timeRow(workMinutes(amount, each), each));
        });
        picker.start();
        const button = addButton();
        button.addEventListener('click', () =>
          withButton(button, () => {
            saveChoice(kind.choice, { ...choice, recipe: id, count: amount });
            return add(kind.path, { recipe: id, count: amount });
          }),
        );
        return longCard(kind.icon(id), about, picker.element, shortQueue(most, recipe.most), facts, goBar(button), kind.notes(recipe).filter(Boolean).map(small));
      }),
    );
  }

  // --- Herbs and fish: several at once, then the time ----------------------

  const GATHERED = {
    herbalism: {
      path: '/api/professions/gather',
      question: 'Jakie zioła?',
      choice: HERB_CHOICE,
      key: 'herbs',
      slot: 'herbs',
      icon: herbIcon,
      view: (mine) => mine.professions.gathering,
      list: (view) => view.herbs,
      many: (n) => countOf(n, 'zioło', 'zioła', 'ziół'),
      time: 'Czas zbierania',
      brings: 'Spodziewany zbiór',
      kept: 'herb',
    },
    fishing: {
      path: '/api/professions/fish',
      question: 'Jakie ryby?',
      choice: FISH_CHOICE,
      key: 'fish',
      slot: 'fish',
      icon: fishIcon,
      view: (mine) => mine.professions.fishing,
      list: (view) => view.fish,
      many: (n) => countOf(n, 'rodzaj ryb', 'rodzaje ryb', 'rodzajów ryb'),
      time: 'Czas połowu',
      brings: 'Spodziewany połów',
      kept: 'pantry',
    },
  };
  const range = (middle, spread) => {
    const low = Math.max(0, Math.floor(middle * (1 - spread)));
    const high = Math.ceil(middle * (1 + spread));
    return low === high ? count(low) : `${count(low)}–${count(high)}`;
  };
  function chosenOf(kind) {
    const view = kind.view(atHand(character()));
    const known = kind.list(view).filter((one) => !one.hidden);
    const choice = loadChoice(kind.choice);
    const chosen = (choice[kind.key] ?? []).filter((id) => known.some((one) => one.id === id)).slice(0, view.slots);
    return { view, known, choice, chosen: chosen.length > 0 ? chosen : [known[0].id] };
  }

  function showGathered(kind) {
    const { view, known, choice, chosen: before } = chosenOf(kind);
    let all = known;
    let chosen = before;
    // The level that lets one more kind be gathered at once.
    const more = view.slotLevels?.find((slot) => slot[kind.slot] > view.slots);
    const grid = h('div', { class: 'wq-picks' });
    const next = h('a', { class: 'button button--system', href: jobHash(TIME), text: t('Dalej') });
    const note = h('p', { class: 'muted small' });
    const save = () => saveChoice(kind.choice, { ...choice, [kind.key]: chosen });
    const show = () => {
      fill(
        grid,
        [...all].reverse().map((one) => {
          const on = chosen.includes(one.id);
          return h(
            'button',
            {
              type: 'button',
              class: 'wq-pick',
              'aria-pressed': String(view.slots > 1 && on),
              onClick: () => {
                if (view.slots === 1) {
                  chosen = [one.id];
                  save();
                  navigate(jobHash(TIME));
                  return;
                }
                if (on) chosen = chosen.length > 1 ? chosen.filter((id) => id !== one.id) : chosen;
                else if (chosen.length < view.slots) chosen = [...chosen, one.id];
                else {
                  toast(t('Naraz wybierzesz najwyżej: {count}.', { count: kind.many(view.slots) }));
                  return;
                }
                save();
                show();
              },
            },
            kind.icon(one.id),
            h('strong', { text: one.name }),
            keptLines(one).map((text) => h('small', { text })),
          );
        }),
        hiddenPick(kind.list(view).filter((one) => one.hidden), kind.icon),
      );
      note.textContent = [view.slots > 1 && t('Wybrano {count} z {max}.', { count: chosen.length, max: view.slots }), more && t('Kolejny rodzaj naraz od {level}. poziomu.', { level: count(more.level) })].filter(Boolean).join(' ');
    };
    show();
    step(t(kind.question), queueHash(number, NEW), grid, view.slots > 1 ? nextBar(note, next) : note, levelFoot());
    chestTold([kind.kept], () => {
      all = chosenOf(kind).known;
      show();
    });
  }

  // The last step of a work by time: a slider of the times the queue still
  // has room for, what it should bring (again once the Skrzynia Konta's goods
  // of the kind `kept` are told), and the button. The time chosen goes into the
  // form's last choice (`key`), or as `keep` has it; `begin`: the button's words
  // for one that begins at once, where it has its own.
  function timeStep({ back, art, allowed: every, choice, key, keep = (minutes) => saveChoice(key, { ...loadChoice(key), minutes }), title, facts, kept = null, notes = [], foot = null, begin = null, send }) {
    const allowed = allowedMinutes(every);
    const usual = allowed.indexOf(choice.minutes) === -1 ? Math.max(0, allowed.indexOf(60)) : allowed.indexOf(choice.minutes);
    if (allowed.length === 0) return step(t('Jak długo?'), back, orderCard(art, tooLong()), foot);
    let minutes = allowed[usual];
    const below = h('div', { class: 'wq-facts' });
    const button = addButton();
    const picker = minutesPicker(
      allowed,
      usual,
      t(title),
      (next) => {
        minutes = next;
        fill(below, facts(minutes), timeRow(minutes));
        if (begin && !workerState(number).queued) button.textContent = begin(minutes);
      },
      () => {},
    );
    picker.start();
    if (kept) chestTold([kept], () => fill(below, facts(minutes), timeRow(minutes)));
    button.addEventListener('click', () =>
      withButton(button, () => {
        keep(minutes);
        return send(minutes);
      }),
    );
    return step(t('Jak długo?'), back, orderCard(art, picker.element, shortQueue(allowed.length, every.length), below, goBar(button), notes.filter(Boolean).map(small)), foot);
  }
  function showGatheredTime(kind) {
    const { view, choice, chosen } = chosenOf(kind);
    const picked = () => {
      const { known } = chosenOf(kind);
      return chosen.map((id) => known.find((one) => one.id === id));
    };
    return timeStep({
      back: jobHash(),
      art: kind.icon(chosen[0]),
      allowed: view.minutes,
      choice,
      key: kind.choice,
      title: kind.time,
      facts: (minutes) => goodCells(t(kind.brings), picked().map((one) => ({ art: kind.icon(one.id), name: one.name, value: h('b', { text: range((one.perHour * minutes) / 60, view.spread) }), notes: keptLines(one) }))),
      kept: kind.kept,
      notes: [view.mastery],
      send: (minutes) => add(kind.path, { [kind.key]: chosen, minutes }),
    });
  }

  // --- Mining --------------------------------------------------------------

  function showMining() {
    const { mining } = character().professions;
    const known = () => atHand(character()).professions.mining.minerals.filter((mineral) => !mineral.hidden);
    return timeStep({
      back: queueHash(number, NEW),
      art: null,
      allowed: mining.minutes,
      choice: loadChoice(MINE_CHOICE),
      key: MINE_CHOICE,
      title: 'Czas kopania',
      facts: (minutes) => [
        goodCells(
          t('Spodziewany urobek'),
          known().map((mineral) => {
            const expected = (mineral.perHour * minutes) / 60;
            return { art: mineralIcon(mineral.id), name: mineral.name, value: h('b', { text: expected < 1 ? t('szansa ok. {chance}', { chance: percentText(expected) }) : range(expected, mining.spread) }), notes: keptLines(mineral) };
          }),
        ),
        h('p', { class: 'wq-about' }, goldArt(20), ` ${t('Żyły złota: średnio {gold} złota.', { gold: count(Math.round((mining.goldPerHour * minutes) / 60)) })}`),
      ],
      kept: 'mineral',
      notes: [mining.mastery, mining.moved],
      foot: [hiddenPick(mining.minerals.filter((mineral) => mineral.hidden), mineralIcon, true), levelFoot()],
      send: (minutes) => add('/api/professions/mine', { minutes }),
    });
  }

  // --- The field -----------------------------------------------------------

  function showField() {
    const { farming } = character().professions;
    const choice = loadChoice(FARM_CHOICE);
    const next = h('a', { class: 'button button--system', href: jobHash(TIME), text: t('Dalej') });
    const show = () => {
      next.hidden = field.sown() === 0;
    };
    const field = farmField(farming, choice, { onSow: show });
    const cropsKept = () => {
      const crops = atHand(character()).professions.farming.crops.filter((crop) => !crop.hidden);
      return stockStrip(pantryTitle(crops), crops.map((crop) => ({ art: cropIcon(crop.id), name: crop.name, count: crop.count ?? 0, chest: crop.chest })));
    };
    // The field as shown is what the next step sows, touched or not.
    saveChoice(FARM_CHOICE, { ...choice, plots: field.plots() });
    show();
    step(t('Co posiać?'), queueHash(number, NEW), h('section', { class: 'card farm-card' }, h('h2', { class: 'section-title', text: field.title }), withChest(['pantry'], cropsKept), field.elements), nextBar(next), levelFoot());
  }
  function showFieldTime() {
    const { farming } = character().professions;
    const choice = loadChoice(FARM_CHOICE);
    const known = new Set(farming.crops.filter((crop) => !crop.hidden).map((crop) => crop.id));
    const plots = (choice.plots ?? []).slice(0, farming.plots).map((id) => (known.has(id) ? id : null));
    const sown = plots.find(Boolean);
    if (!sown) return location.replace(jobHash());
    return timeStep({
      back: jobHash(),
      art: cropIcon(sown),
      allowed: farming.minutes,
      choice,
      key: FARM_CHOICE,
      title: 'Czas uprawy',
      facts: (minutes) => goodCells(t('Spodziewane plony'), farmExpected(farming, plots, minutes).map(({ crop, range: brings }) => ({ art: cropIcon(crop.id), name: crop.name, value: h('b', { text: brings }), notes: [t('w Spiżarni: {count}', { count: count(crop.count ?? 0) })] }))),
      notes: [farming.mastery],
      send: (minutes) => add('/api/professions/farm', { plots, minutes }),
    });
  }

  // --- Items and jewels: the place, the pattern, then how many -------------

  // The Warsztat's patterns of the class shown last, at first the
  // character's own (craftClasses).
  function craftShop() {
    const { workshop } = character().professions;
    const classes = state.content.classes ?? [];
    const choice = loadChoice(CRAFT_CHOICE);
    const { ids, ownGear, fits, pickable } = craftClasses(character(), classes, workshop.slots);
    const classId = pickable(choice.classId) ? choice.classId : ownGear ? FORM_TILE : character().classId;
    return { workshop, classes, ids, classId, choice, patterns: (slot) => slot.patterns.filter((pattern) => fits(pattern, classId)) };
  }
  const known = (patterns) => patterns.filter((pattern) => !pattern.hidden);
  const className = (id, classes) => (id === FORM_TILE ? character().className : (classes.find((one) => one.id === id)?.name ?? ''));

  function showSlots(slots, patterns, art, more = null) {
    step(
      t('Jaki przedmiot?'),
      queueHash(number, NEW),
      h(
        'div',
        { class: 'wq-picks' },
        slots.map((slot) => {
          const mine = known(patterns(slot));
          return pick({ art: mine.at(-1) ? art(mine.at(-1).id) : icon(SLOT_ICONS[slot.id] ?? 'unknown', { size: 30 }), name: slot.name, small: countOf(mine.length, 'wzór', 'wzory', 'wzorów'), off: mine.length === 0, href: mine.length > 0 ? jobHash(slot.id) : null });
        }),
        more,
      ),
      levelFoot(),
    );
  }
  function showCraftSlots() {
    const { workshop, classes, classId, patterns } = craftShop();
    const scrolls = Object.entries(SCROLLS)
      .map(([slug, id]) => [slug, workshop[id]])
      .filter(([, scroll]) => scroll);
    showSlots(workshop.slots, patterns, patternIcon, [
      ...scrolls.map(([slug, { id }]) =>
        withChest(['scroll'], () => {
          const scroll = scrollKept(id);
          return pick({ art: scrollArt(id, 48), name: scroll.name, small: scroll.hidden ? t('od {level}. poz.', { level: scroll.level }) : keptLines({ count: scroll.owned, chest: scroll.chest }), off: scroll.hidden, href: scroll.hidden ? null : jobHash(slug) });
        }),
      ),
      classes.length > 1 && pick({ art: classSprite(classId) ?? icon(CLASS_ICONS[classId] ?? 'unknown', { size: 30 }), name: className(classId, classes), small: t('zmień klasę'), href: jobHash('klasa') }),
    ]);
  }
  function showClasses() {
    const { classes, ids, classId, choice } = craftShop();
    step(
      t('Dla jakiej klasy?'),
      jobHash(),
      h(
        'div',
        { class: 'wq-picks' },
        ids.map((id) =>
          h(
            'button',
            {
              type: 'button',
              class: 'wq-pick',
              'aria-pressed': String(id === classId),
              onClick: () => {
                saveChoice(CRAFT_CHOICE, { ...choice, classId: id, pattern: null });
                location.replace(jobHash());
              },
            },
            classSprite(id === FORM_TILE ? character().classId : id) ?? icon(CLASS_ICONS[id] ?? 'unknown', { size: 30 }),
            h('strong', { text: className(id, classes) }),
          ),
        ),
      ),
    );
  }
  function showPatterns(slot, patterns, art) {
    step(
      slot.name,
      jobHash(),
      h(
        'div',
        { class: 'wq-picks' },
        [...known(patterns)].reverse().map((pattern) => pick({ art: art(pattern.id), name: pattern.name, small: t('poz. klasy {level}', { level: count(pattern.classLevel ?? 1) }), href: jobHash(slot.id, pattern.id) })),
        hiddenPick(patterns.filter((pattern) => pattern.hidden).sort((a, b) => (a.level ?? 0) - (b.level ?? 0)), art),
      ),
    );
  }

  // What a pattern is: for whom, from which class level, at which levels it is
  // made, and whether it came from a piece taken apart.
  const patternText = (pattern) =>
    [
      pattern.classNames ? t('Dla klas: {names}.', { names: [...pattern.classNames, ...(pattern.formNames ?? [])].join(', ') }) : t('Dla każdej klasy.'),
      tierLine(pattern),
      pattern.levels.least < pattern.levels.most
        ? t('Zrobisz go na poziomie od {least} do {most}.', { least: count(pattern.levels.least), most: count(pattern.levels.most) })
        : t('Zrobisz go na poziomie {level}.', { level: count(pattern.levels.most) }),
      pattern.learned && t('Wzór poznany z rozbiórki.'),
    ]
      .filter(Boolean)
      .join(' ');

  // How many pieces of a pattern, of which rarity (`rarities`: a gem's name
  // for a jewel) and level, with what they take.
  function patternCard({ slot, pattern, art, choiceKey, rarities, label, title, pieces, plan, texts, send, facts: more, notes }) {
    const choice = loadChoice(choiceKey);
    let rarity = rarities.find((one) => one.id === choice.rarity) ?? rarities[0];
    const { least, most: top } = pattern.levels;
    let itemLevel = top;
    const own = () => loadChoice(choiceKey).topLevel !== false;
    const box = h('div', { class: 'wq-steps' });
    const draw = () => {
      const each = rarity.itemMinutes;
      itemLevel = own() ? top : Math.min(top, Math.max(least, itemLevel));
      const { most, goods, capped = null } = plan(rarity, itemLevel);
      const fits = most > 0 ? mostInQueue(most, each) : 0;
      const save = (more) => saveChoice(choiceKey, { ...loadChoice(choiceKey), slot: slot.id, pattern: pattern.id, rarity: rarity.id, ...more });
      const levels = least < top && itemLevelChoice({
        id: 'queue-top-level',
        least,
        most: top,
        level: itemLevel,
        top: own(),
        texts,
        onTop: (on) => {
          save({ topLevel: on });
          draw();
        },
        onLevel: (level) => {
          itemLevel = level;
          draw();
        },
      });
      const row1 = h(
        'div',
        { class: 'workshop-rarities', role: 'group', 'aria-label': label },
        rarities.map((one) =>
          h('button', {
            type: 'button',
            class: `rarity-option${one.gem ? ' rarity-option--gem' : ''}`,
            'aria-pressed': one.id === rarity.id,
            vars: { '--rarity': one.color },
            onClick: () => {
              rarity = one;
              save({});
              draw();
            },
          }, one.gem?.name ?? one.name, one.gem && h('small', { text: one.name })),
        ),
      );
      // What the piece is and its chances, under the button.
      const about = h('div', { class: 'wq-details' }, small(patternText(pattern)), more(rarity, itemLevel));
      if (most === 0) return fill(box, row1, lacking(goods), levels, about);
      if (fits < 1) return fill(box, row1, tooLong(), levels, about);
      let amount = Math.min(fits, Math.max(1, choice.pattern === pattern.id ? (choice.count ?? 1) : 1));
      const facts = h('div', { class: 'wq-facts' });
      const picker = amountPicker(fits, amount, title, pieces, (next) => {
        amount = next;
        fill(facts, usedCells(goods, amount), small(chestOf(goods, amount)), timeRow(workMinutes(amount, each), each));
      });
      picker.start();
      const button = addButton();
      // With the rarity it orders, as in the Warsztat and Jubilerstwo.
      button.textContent = workerState(number).queued ? t('Dodaj do kolejki: {rarity}', { rarity: rarity.name }) : t('Zacznij wyrób: {rarity}', { rarity: rarity.name });
      button.addEventListener('click', () =>
        withButton(button, () => {
          save({ count: amount });
          return send({ baseId: pattern.id, rarity: rarity.id, count: amount, level: itemLevel });
        }),
      );
      return fill(box, row1, picker.element, small(capped), shortQueue(fits, most), facts, goBar(button), levels, about, notes(rarity).filter(Boolean).map(small));
    };
    draw();
    return longCard(art(pattern.id), box);
  }
  // The card of a pattern, drawn again once the Skrzynia Konta's goods of
  // these kinds are told.
  const patternStep = (slot, pattern, kinds, parts) => step(pattern.name, jobHash(slot.id), withChest(kinds, () => patternCard({ slot, pattern, ...parts(atHand(character())) })));

  function showCraft(slotId, patternId) {
    const scroll = SCROLLS[slotId];
    if (scroll) return showScroll(scroll);
    const { workshop, patterns } = craftShop();
    const slot = workshop.slots.find((one) => one.id === slotId);
    if (!slot) return location.replace(jobHash());
    if (!patternId) return showPatterns(slot, patterns(slot), patternIcon);
    const pattern = slot.patterns.find((one) => one.id === patternId && !one.hidden);
    if (!pattern) return location.replace(jobHash(slotId));
    const partOf = (mine, id) => mine.crafting.parts.find((one) => one.id === id) ?? { count: 0, chest: 0 };
    return patternStep(slot, pattern, ['part', 'resource'], (mine) => ({
      art: patternIcon,
      choiceKey: CRAFT_CHOICE,
      rarities: workshop.rarities.filter((rarity) => !rarity.hidden),
      label: t('Rzadkość'),
      title: t('Liczba przedmiotów'),
      pieces: (n) => countOf(n, 'przedmiot', 'przedmioty', 'przedmiotów'),
      plan(rarity, level) {
        const cost = patternCost(pattern, level, workshop.levelCost);
        const part = partOf(mine, rarity.part.id);
        return planOf([
          { id: rarity.part.id, group: 'part', name: rarity.part.name, need: cost.parts, have: part.count, chest: part.chest },
          ...cost.resources.map((resource) => ({ id: resource.id, group: 'resource', name: resource.name, need: resource.amount * rarity.step, have: mine.resources[resource.id] ?? 0, chest: inChest('resource', resource.id) })),
        ]);
      },
      texts: { box: t('Wytwarzaj przedmioty na najwyższy dostępny poziom postaci'), title: t('Poziom przedmiotów'), note: t('Niższy poziom przyda się, gdy robisz przedmioty dla słabszych postaci. Taki wyrób zużywa mniej części i zasobów.') },
      send: (body) => add('/api/professions/craft', body),
      // The luck and the upgrades of Rzemiosło, in numbers.
      facts: (rarity, level) => [
        row(t('Wyższa rzadkość'), `${formatDecimal(workshop.luck.oneUp * 100)}%`),
        row(t('Wyższa o 2 stopnie'), `${formatDecimal(workshop.luck.twoUp * 100)}%`),
        small(t('Szanse na wyższą rzadkość rosną co 20 poziomów Rzemiosła.')),
        row(t('Od razu ulepszony'), workshop.upgrades.length === 0 ? t('od {level}. poziomu Rzemiosła', { level: workshop.upgradesFrom }) : workshop.upgrades.map((tier) => `+${tier.upgrade}:\u00a0${formatDecimal(tier.chance * 100)}%`).join(', ')),
        row(t('Poziom przedmiotu'), count(level)),
        // A rarity that can fail says so; all come out since 0.5.98 (1401 A).
        small(rarity.chance < 1 && t('Każdy przedmiot ma {chance}% szans na powodzenie. Nieudany zabiera swoje części, a zasoby wracają.', { chance: Math.round(rarity.chance * 100) })),
      ],
      notes: () => [hiddenRarities(workshop.rarities, 'crafting')?.textContent, storedNote(t('Gotowe przedmioty trafią do plecaka, a gdy zabraknie w nim miejsca, do Przechowalni.'), t('Gotowe przedmioty poczekają w Przechowalni, poza plecakiem.'))],
    }));
  }
  // How many pieces the goods allow, one of which takes `need` of each.
  const planOf = (goods) => ({ goods, most: Math.min(...goods.map((one) => Math.floor(one.have / one.need))) });
  const storedNote = (toBag, toStorage) => (character().professions.storage?.toBag ? toBag : toStorage);

  // A scroll of the Warsztat with those in the Skrzynia Konta.
  const scrollKept = (id) => Object.values(SCROLLS).map((which) => atHand(character()).professions.workshop[which]).find((scroll) => scroll?.id === id);
  function showScroll(which) {
    const scroll = character().professions.workshop[which];
    if (!scroll || scroll.hidden) return location.replace(jobHash());
    return step(scroll.name, jobHash(), withChest(['part', 'scroll'], () => scrollCard(which, scrollKept(scroll.id))));
  }
  function scrollCard(which, scroll) {
    const { count: have = 0, chest = 0 } = atHand(character()).crafting.parts.find((part) => part.id === scroll.part.id) ?? {};
    const { most, goods } = planOf([{ id: scroll.part.id, group: 'part', name: scroll.part.name, need: scroll.parts, have, chest }]);
    const fits = most > 0 ? mostInQueue(most, scroll.minutes) : 0;
    const about = [h('p', { class: 'wq-about', text: scroll.description }), h('p', { class: 'wq-owned', text: capital(keptText({ count: scroll.owned, chest: scroll.chest })) })];
    if (fits < 1) return longCard(scrollArt(scroll.id, 48), about, most === 0 ? lacking(goods) : tooLong());
    let amount = 1;
    const facts = h('div', { class: 'wq-facts' });
    const picker = amountPicker(fits, 1, t('Liczba zwojów'), (n) => countOf(n, 'zwój', 'zwoje', 'zwojów'), (next) => {
      amount = next;
      fill(facts, usedCells(goods, amount), small(chestOf(goods, amount)), timeRow(workMinutes(amount, scroll.minutes), scroll.minutes));
    });
    picker.start();
    const button = addButton();
    button.addEventListener('click', () => withButton(button, () => add('/api/professions/craft', { scroll: which === 'steadyScroll' ? 'steady' : true, count: amount })));
    return longCard(scrollArt(scroll.id, 48), about, picker.element, shortQueue(fits, most), facts, goBar(button), small(t('Zwoje nie zajmują miejsca w plecaku.')));
  }

  function showJewels(slotId, patternId) {
    const { jewelcrafting } = character().professions;
    if (!slotId) return showSlots(jewelcrafting.slots, (slot) => slot.patterns, jewelIcon);
    const slot = jewelcrafting.slots.find((one) => one.id === slotId);
    if (!slot) return location.replace(jobHash());
    if (!patternId) return showPatterns(slot, slot.patterns, jewelIcon);
    const pattern = slot.patterns.find((one) => one.id === patternId && !one.hidden);
    if (!pattern) return location.replace(jobHash(slotId));
    return patternStep(slot, pattern, ['mineral'], (mine) => ({
      art: jewelIcon,
      choiceKey: JEWEL_CHOICE,
      rarities: mine.professions.jewelcrafting.rarities.filter((rarity) => !rarity.hidden),
      label: t('Kamień'),
      title: t('Liczba sztuk'),
      pieces: (n) => countOf(n, 'sztuka', 'sztuki', 'sztuk'),
      plan(rarity, level) {
        const { goods, most } = planOf([
          { ...rarity.gem, group: 'mineral', need: 1 },
          { ...rarity.ore, group: 'mineral', need: jewelOresAt(slot, level, jewelcrafting.oreLevelStep) },
        ]);
        // When one order's time holds fewer than the gems and the ore allow.
        const top = rarity.maxCount ?? Infinity;
        return {
          goods,
          most: Math.min(top, most),
          capped: top < most && jewelcrafting.maxMinutes ? t('Jedno zlecenie trwa najwyżej {hours} h, więc zrobisz w nim najwyżej {count} szt.', { hours: Math.floor(jewelcrafting.maxMinutes / 60), count: count(top) }) : null,
        };
      },
      texts: { box: t('Wytwarzaj biżuterię na najwyższy dostępny poziom postaci'), title: t('Poziom biżuterii'), note: t('Niższy poziom przyda się, gdy robisz biżuterię dla słabszych postaci. Taka biżuteria zużywa mniej kruszcu.') },
      send: (body) => add('/api/professions/jewel', body),
      facts: (rarity, level) => [
        row(t('Rzadkość'), rarity.name),
        row(t('Poziom biżuterii'), count(level)),
        small(rarity.chance < 1 && t('Każda sztuka ma {chance} szans na powodzenie. Nieudana zabiera swój kamień, a kruszec wraca.', { chance: percentText(rarity.chance) })),
      ],
      notes: () => [jewelcrafting.mastery, hiddenRarities(jewelcrafting.rarities, 'jewelcrafting')?.textContent, jewelcrafting.moved, storedNote(t('Gotowa biżuteria trafi do plecaka, a gdy zabraknie w nim miejsca, do Przechowalni.'), t('Gotowa biżuteria poczeka w Przechowalni, poza plecakiem.'))],
    }));
  }

  // --- Oprawianie: the character's own figure ------------------------------

  function showSetting() {
    const who = {
      send: (path, body) => add(path, body),
      start: (button, words) => (button.textContent = workerState(number).queued ? t('Dodaj do kolejki') : words),
      when: (minutes) => (minutes > minutesLeft() ? t('Cała kolejka może trwać najwyżej {hours} h. Ta praca już się nie zmieści.', { hours: character().professions.queue.hours }) : whenText(number, minutes)),
    };
    step(
      t('Co oprawić?'),
      queueHash(number, NEW),
      withChest(['mineral'], () => {
        const mine = atHand(character());
        const form = settingForm(mine, mine.professions.jewelcrafting, { who, tiles: true });
        if (form.empty) return h('p', { class: 'muted', text: form.empty });
        // Away, only the bag's items take a gem, and the line says so.
        const away = character().activity?.kind === 'hunt';
        return h('div', { class: 'wq-dollpage' }, h('div', { class: 'wq wq-doll' }, away && h('p', { class: 'herb-estimate set-hint', text: form.hint }), form.waiting, form.figure, form.legend), h('div', { class: 'wq wq-others' }, form.companions, form.bag));
      }),
      levelFoot(),
    );
  }

  // --- What was collected at once ------------------------------------------

  // The finds of all the reports together, the gems set, the mini-game, the
  // XP and the levels; each report itself is in the Dziennik.
  function showCollected() {
    const reports = state.collected;
    const finds = new Map();
    const find = (key, art, label, n, color = null) => {
      if (!(n > 0)) return;
      const one = finds.get(key) ?? { art, label, n: 0, color };
      one.n += n;
      finds.set(key, one);
    };
    for (const report of reports) {
      if (report.potion) find(`potion:${report.potion.id}`, () => potionIcon(report.potion.id), report.potion.name, report.potion.count);
      if (report.dish) find(`dish:${report.dish.id}`, () => dishIcon(report.dish.id), report.dish.name, report.dish.count);
      for (const item of report.items ?? []) find(`item:${item.base}:${item.rarity}`, () => itemSprite(item) ?? icon('sword', { size: 30 }), item.name, 1, item.color);
      if (report.scrolls) find(`scroll:${report.base.id}`, () => scrollArt(report.base.id, 42), report.base.name, report.scrolls);
      for (const [list, art] of [[report.herbs, herbIcon], [report.minerals, mineralIcon], [report.fish, fishIcon], [report.crops, cropIcon]]) {
        for (const one of list ?? []) find(`${art.name}:${one.id}`, () => art(one.id), one.name, one.count);
      }
    }
    const gold = reports.reduce((sum, report) => sum + (report.gold ?? 0), 0);
    const xp = reports.reduce((sum, report) => sum + (report.summary?.xp ?? 0), 0);
    const points = reports.reduce((sum, report) => sum + (report.summary?.timePoints ?? 0), 0);
    const level = Math.max(0, ...reports.filter((report) => report.summary?.levelAfter > report.summary?.levelBefore).map((report) => report.summary.levelAfter));
    const levels = new Map();
    for (const { profession } of reports) if (profession?.levelAfter > profession?.levelBefore) levels.set(profession.name, profession.levelAfter);
    // The Kultywacje: their own XP together, with the level it brought.
    const grown = reports.flatMap((report) => report.cultivation ?? []);
    const cultivated = [`+${count(grown.reduce((sum, one) => sum + one.xp, 0))} XP`, grown.at(-1)?.levelAfter > grown[0]?.levelBefore && t('poziom {level}', { level: count(grown.at(-1).levelAfter) })].filter(Boolean).join(', ');
    const game = reports.find((report) => report.minigame)?.minigame;
    const shared = reports.find((report) => report.minigame?.bonus?.includes('%') && !['items', 'jewels'].includes(report.kind));
    const line = (label, value) => h('li', {}, h('span', { text: label }), value && h('b', { text: value }));
    page(
      t('Odebrane zlecenia'),
      null,
      PROFESSIONS_HOME,
      h(
        'section',
        { class: 'card wq-collected' },
        h('p', { class: 'wq-title', text: countOf(reports.length, 'zlecenie gotowe', 'zlecenia gotowe', 'zleceń gotowych') }),
        finds.size > 0 && h('ul', { class: 'wq-finds' }, [...finds.values()].map((one) => h('li', { class: 'wq-find', title: one.label, 'aria-label': `${one.label} ×${count(one.n)}`, vars: one.color ? { '--rarity': one.color } : {} }, one.art(), h('b', { text: `×${count(one.n)}` })))),
        h(
          'ul',
          { class: 'wq-sum' },
          reports.filter((report) => report.set).map((report) => line(report.set.text, null)),
          game && line(t('Minigra: {hits} z {tries}', { hits: game.hits, tries: game.tries }), shared ? `+${shared.minigame.bonus.replace(/[^\d%]/g, '')}` : null),
          gold > 0 && line(t('Złoto'), `+${count(gold)}`),
          line(t('XP postaci'), `+${count(xp)}`),
          points > 0 && line(t('Punkty Czasu'), `+${count(points)}`),
          level > 0 && line(t('Postać'), t('poziom {level}', { level: count(level) })),
          grown.length > 0 && line(t('Kultywacja'), cultivated),
          [...levels].map(([label, value]) => line(label, t('poziom {level}', { level: count(value) }))),
        ),
        h('a', { class: 'button button--system', href: PROFESSIONS_HOME, text: t('Gotowe') }),
        wayRow('#/dziennik', t('Pełne raporty są w Dzienniku')),
      ),
      droppedCardsSection(reports.flatMap((report) => report.cards ?? [])),
    );
  }

  // --- The page --------------------------------------------------------------

  // What the page shows of the character: drawn anew only as it changes, so
  // a slider under the finger stays where it is.
  const shape = (now = serverNow()) => {
    const { professions, equipment, bag } = character();
    const works = workersOf().map((one) => {
      const activity = activityOf(one);
      return [activity?.startedAt, activity?.kind, activityFinished(activity, now)];
    });
    if (collected) return 'collected';
    return JSON.stringify([works, professions.queue, params.step ? [equipment, bag?.length, professions.list.map((one) => one.level)] : character().systemPoints]);
  };
  let shown = null;

  function render() {
    if (!character().professions?.queue) return location.replace(PROFESSIONS_HOME);
    shown = shape();
    ticks = [];
    paths = [];
    lines.disconnect();
    if (collected) return showCollected();
    // No new order without a place for it: back to the queue.
    if (params.step && (!workerState(number).takes || (!job && params.step !== NEW))) return location.replace(queueHash(number));
    if (!params.step) showQueue();
    else if (params.step === NEW) showJobs();
    else if (job.id === 'cultivation') {
      if (!mayMeditate(number)) return location.replace(queueHash(number, NEW));
      showCultivation();
    } else {
      const profession = character().professions.list.find((one) => one.id === professionOf(job));
      if (!profession || profession.locked || profession.soon) return location.replace(queueHash(number, NEW));
      const [first, second] = steps;
      if (RECIPES[job.id]) first ? showRecipe(RECIPES[job.id], first) : showRecipes(RECIPES[job.id]);
      else if (GATHERED[job.id]) first === TIME ? showGatheredTime(GATHERED[job.id]) : showGathered(GATHERED[job.id]);
      else if (job.id === 'mining') showMining();
      else if (job.id === 'farming') first === TIME ? showFieldTime() : showField();
      else if (job.id === 'crafting') first === 'klasa' ? showClasses() : first ? showCraft(first, second) : showCraftSlots();
      else if (job.id === 'jewelcrafting') showJewels(first, second);
      else showSetting();
    }
    for (const tick of ticks) tick(serverNow());
    return undefined;
  }

  render();
  return {
    update: () => shape() !== shown && render(),
    tick(now) {
      if (shape(now) !== shown) render();
      else for (const each of ticks) each(now);
    },
    unmount: () => lines.disconnect(),
  };
}
