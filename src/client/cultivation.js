// Kultywacja (1230 A; src/server/cultivation.js, src/engine/cultivation.js):
// the character meditates for 10 minutes to 8 hours, as long as a
// profession's work, chosen on the same slider. While its class is ahead
// it gets character XP, up to the class's level, and every meditation
// grows the Kultywacja's own level (0–200), each level a share more
// character XP from explorations. It has a screen of its own
// (#/kultywacja, mountCultivation), a tab of the Walka since 24.11.2026
// (combat-modes.js; the author: „Postrach Krainy i Kultywacja powinny byc
// osobnymi zakładkami w Walce”), with its scene and its music
// (data/music.json, place `cultivation`): its level with the bar to the
// next one and its bonus, the character's and the class's levels, the XP
// of each length split into character XP and the Kultywacja's, and
// "Medytuj"; while it runs, the timer, "Przewiń" and "Przerwij Kultywację";
// then "Odbierz raport". While it runs, the Eksploracja says so with a line
// as for a profession's work (cultivationBusy), as no exploration sets out
// meanwhile; once it has ended, a dot lights its tab. The scene is
// data/animations.json `cultivation`, a sheet as a work's (scenes.js
// loopScene). Its texts are written in Polish and shown in the page's
// language (t(), i18n.js).
// An Awatar Systemu may meditate too (DECISIONS.md, „Kultywacja
// Awatarem (26.11.2026)”): „Kto medytuje” over the length, as the Profesje's
// „Kto pracuje”, with the notes on who is busy and what the chosen one's
// meditation gives (its share of the character XP), and an Awatar's
// meditation shows here under its name, with its claim, "Przewiń" and
// "Przerwij" as its work's. Since 1.01.2027 the character and both Awatary may
// meditate at the same time (point 10 there): one of them stands whole, a
// report to claim first, and each of the rest in a row that unfolds, as an
// Awatar's work in the Rzemiosło.
// Since 29.12.2026 a Kultywacja may be an order of a queue (work-queue.js;
// DECISIONS.md, „Kultywacja w kolejce zleceń”): one at a work, or meditating
// already, takes the next one behind it with „Dodaj do kolejki”, as on the
// screens of the professions, so the choice stays under a Kultywacja under
// way. The queue's window (screens/work-queue.js) asks for the time with the
// same words of what it gives (cultivationGains).

import { combatHeading } from './combat-modes.js';
import { fill, growBar, h, icon, setTimer } from './dom.js';
import { foldingRow } from './folding-row.js';
import { dateTimeFormat, formatCountdown, formatDecimal, formatMinutes, formatNumber, timeFormat } from './format.js';
import { t } from './i18n.js';
import { simpleMode } from './power.js';
import { loopScene } from './scenes.js';
import { DOING, activityFinished, call, isUnlocked, meditationsOf, reportCache, serverNow, state, unlockInfo } from './state.js';
import { skipControl } from './time.js';
import { howItWorks, systemLink, systemPanel, toast, withButton } from './ui.js';
import { JOBS, collectAll, endedCount, endedOf, minutesLeftFor, nextRow, queueFull, queueNote, sendWork, stopButton, workText, workerName, workerNumber, workerState, workersOf } from './work-queue.js';

export const CULTIVATION_HASH = '#/kultywacja';
const WALKA = '#/walka';
// The length last chosen for a Kultywacja on this device.
const CHOICE_KEY = 'wzrost.cultivation-choice';
// Who meditated last on this device: character, avatar or avatar2, as the
// Profesje keep who works (screens/professions.js), by their numbers in the
// queues (work-queue.js).
const WORKER_KEY = 'wzrost.cultivation-worker';
const CULTIVATORS = ['character', 'avatar', 'avatar2'];

function loadChoice() {
  try {
    return Number(localStorage.getItem(CHOICE_KEY)) || null;
  } catch {
    return null;
  }
}

function saveChoice(minutes) {
  try {
    localStorage.setItem(CHOICE_KEY, String(minutes));
  } catch {
    // Without storage the page simply forgets the last choice.
  }
}

function loadWorker() {
  try {
    return localStorage.getItem(WORKER_KEY);
  } catch {
    return null;
  }
}

function saveWorker(worker) {
  try {
    localStorage.setItem(WORKER_KEY, worker);
  } catch {
    // Without storage the page simply forgets who meditated last.
  }
}

const sheet = () => state.content.animations?.cultivation ?? null;

// The scene, looping as a work's, in the light of the hour; an Awatar's in
// the System's light, as its work's.
const scene = (avatar = false) => loopScene(sheet(), 'cultivation-scene', { avatar: Boolean(avatar) });

// "25%": an Awatar's share of the character XP.
const shareText = (share) => `${formatNumber(Math.round(share * 100))}%`;

// What an Awatar's meditation gives the character: as much as its own
// (avatar.cultivationShare 1, #437), or its share of the character XP.
const avatarGives = (share) =>
  share >= 1
    ? t('Medytacja Awatara daje Twojej postaci tyle samo XP postaci i XP Kultywacji, co jej własna medytacja.')
    : t('Postać dostaje z medytacji Awatara całe XP Kultywacji i {share} XP postaci, które dałaby jej ta sama medytacja.', { share: shareText(share) });

// An Awatar's whole name, from the Profesje's view: "Awatar Systemu",
// "Drugi Awatar Systemu".
const avatarName = (avatar) =>
  (avatar === 2 ? state.character.professions?.avatar?.second?.name : state.character.professions?.avatar?.name) ?? (avatar === 2 ? t('Drugi Awatar Systemu') : t('Awatar Systemu'));

// What an Awatar does (DOING, state.js), or that its report waits, as the
// Profesje's notes say it.
const busyNote = (one, name) => (activityFinished(one.activity) ? t('{name} czeka na odbiór raportu.', { name }) : `${name} ${t(DOING[one.activity.kind])}.`);

// "+7%": a share in percent.
const percent = (share) => `+${formatNumber(Math.round(share * 1000) / 10)}%`;

// " · poziom 120 → 131" after the XP, or nothing without a new level.
const newLevels = (before, after) => (after > before ? ` · ${t('poziom {before} → {after}', { before, after })}` : '');

// The Kultywacja's bonus, "+7% XP postaci z wypraw", and past its hundredth
// level what the works in the Profesje bring more, here and on the Statystyki
// under the Profesje (screens/stats.js, #400).
export const cultivationBonusText = (view) =>
  view.work > 0
    ? t('{share} XP postaci z wypraw i {work} XP z pracy w Profesjach', { share: percent(view.bonus), work: percent(view.work) })
    : t('{share} XP postaci z wypraw', { share: percent(view.bonus) });

// The Eksploracja's line while a Kultywacja runs or its report waits, as a
// profession's work has its own, with the way to its tab.
export const cultivationBusy = (activity) =>
  systemPanel(
    activityFinished(activity) ? t('Kultywacja zakończona. Raport czeka w Kultywacji.') : t('Twoja postać medytuje w Kultywacji do {time}.', { time: timeFormat.format(new Date(activity.endsAt)) }),
    systemLink(CULTIVATION_HASH, t('Do Kultywacji')),
  );

// The Kultywacja's own level, as a profession's: the level of the top one,
// the bar to the next, the meditation it still takes and its bonus to the
// explorations' character XP. What it adds to the meditation's own is in
// the meditation's XP alone, never a bonus of its own (#381).
function levelCard(view) {
  const top = view.xpToNext === 0;
  const share = top ? 100 : (view.xp / view.xpToNext) * 100;
  return h(
    'section',
    { class: 'cultivation-level', 'aria-label': t('Poziom Kultywacji {level}', { level: view.level }) },
    h(
      'p',
      { class: 'profession-card-head' },
      h('strong', { text: t('Poziom Kultywacji {level}', { level: view.level }) }),
      h('span', { class: 'muted', text: ` ${t('z {max}', { max: view.maxLevel })}` }),
    ),
    h('div', { class: 'bar bar--xp', role: 'presentation' }, h('div', { class: 'bar-fill', style: { width: `${share}%` } })),
    h('p', { class: 'muted', text: top ? t('Najwyższy poziom.') : t('Do następnego poziomu: {time} medytacji.', { time: formatMinutes(view.xpToNext - view.xp) }) }),
    h('p', { class: 'cultivation-bonus', text: t('Premia: {bonus}.', { bonus: cultivationBonusText(view) }) }),
  );
}

// The character's and the class's levels, and the XP between them.
function levelsList(character, plan) {
  const rows = [
    [t('Poziom postaci'), formatNumber(character.level)],
    [t('Poziom klasy'), formatNumber(character.classLevel)],
    plan?.open && !plan.from && [t('Do poziomu klasy'), t('{xp} XP', { xp: formatNumber(plan.cap) })],
  ].filter(Boolean);
  return h(
    'dl',
    { class: 'status-list cultivation-levels' },
    rows.map(([label, value]) => h('div', { class: 'status-row' }, h('dt', { text: label }), h('dd', { text: value }))),
  );
}

// What it is, in a few words, and the rest under "Jak to działa?"; `plan`,
// the plan of whoever may meditate. Once an Awatar is bought, also that the
// Awatary may meditate, beside the character too (`avatarShare`). In the simplified mode
// one short line of what it gives and what it does not, with the whole first
// paragraph first under "Jak to działa?" (#299).
const about = (view, plan) => {
  const lead = t('Twoja postać medytuje zamiast wyprawy. Póki klasa ją wyprzedza, zdobywa XP postaci: {factor} razy tyle, ile dałaby jej wyprawa tej samej długości w miejscu {place}. Każda medytacja rozwija też poziom Kultywacji. Każdy poziom do {turn}. daje {per} XP postaci z wypraw, a każdy następny {work} XP z pracy w Profesjach, dla postaci i dla Profesji. Im wyższy poziom, tym więcej XP postaci daje też medytacja.', {
    factor: formatDecimal(plan.factor),
    place: plan.area.name,
    per: percent(view.perLevel),
    turn: view.turn,
    work: percent(view.perWork),
  });
  const rest = [
    t('Kultywacja trwa od {min} do {max}, jak praca w profesji. W tym czasie postać nie wyrusza na wyprawy, także z przymierzem, i nie pracuje w profesji, ale odpoczywa. Nie zdobywa XP klasy, łupów ani złota.', {
      min: formatMinutes(plan.lengths[0].minutes),
      max: formatMinutes(plan.lengths.at(-1).minutes),
    }),
    t('Kultywacja nigdy nie da postaci wyższego poziomu niż klasa: daje najwyżej tyle XP, ile w chwili odbioru raportu brakuje do poziomu klasy. Gdy poziomy się zrównają, medytacja rozwija już tylko poziom Kultywacji.'),
    t('Każda minuta medytacji to punkt XP Kultywacji. Pierwszy poziom zajmuje {first}, a każdy następny trochę dłużej. Od {turn}. poziomu ten czas rośnie szybciej, a ostatni, {max}., zajmuje {last}. Premia z wypraw działa na każdej wyprawie, także z przymierzem, ale nie na XP klasy.', {
      max: view.maxLevel,
      turn: view.turn,
      first: formatMinutes(view.firstMinutes),
      last: formatMinutes(view.lastMinutes),
    }),
    view.avatarShare !== undefined && t('Medytować mogą też Awatary Systemu, nawet w tym samym czasie co postać. Każda medytacja ma swój czas i swój raport, a wszystkie rozwijają tę samą Kultywację. Gdy medytuje tylko Awatar, postać jest wolna. Medytujący Awatar nie pracuje w profesjach.'),
    view.avatarShare !== undefined && avatarGives(view.avatarShare),
    state.character.professions?.queue && t('Kultywację możesz też dodać do kolejki zleceń, nawet kilka razy z rzędu. Ruszy sama, gdy skończy się poprzednia praca, i dopiero wtedy gra policzy, ile da.'),
    t('Punkty Czasu przewijają ją jak wyprawę. Przerwana nie daje nic.'),
  ].filter(Boolean);
  return simpleMode()
    ? howItWorks(t('Medytacja daje {factor} razy tyle XP postaci co wyprawa, póki klasa wyprzedza postać. Nie daje XP klasy, łupów ani złota.', { factor: formatDecimal(plan.factor) }), [lead, ...rest])
    : howItWorks(lead, rest);
};

// What one of them (its number in the queues) would get of each length, after all
// the Kultywacje not claimed yet: the character's plan or an Awatar's.
export const cultivationPlanOf = (number, character = state.character) => (number === 0 ? character.cultivation?.plan : character.cultivation?.avatarPlan) ?? null;

// The lengths one of them has room for: every one now, and behind its work
// those that the hours of its queue still hold.
const lengthsFor = (number, character) => {
  const left = minutesLeftFor(number, JOBS.find((job) => job.id === 'cultivation'), character);
  return (cultivationPlanOf(number, character)?.lengths ?? []).map((length) => length.minutes).filter((minutes) => minutes <= left);
};

// Whether one of them may take a Kultywacja, now or behind its work into its
// queue, whatever the others do; and whether there is room for the shortest one.
export const mayMeditate = (number, character = state.character) => Boolean(cultivationPlanOf(number, character)) && workerState(number, character).takes;
const takesCultivation = (number, character) => mayMeditate(number, character) && lengthsFor(number, character).length > 0;

// The length to begin with, in minutes: the one chosen last on this device,
// else the shortest that catches the class up, else the longest.
export function startLength(plan) {
  const allowed = plan.lengths.map((length) => length.minutes);
  const chosen = loadChoice();
  return allowed.includes(chosen) ? chosen : ((plan.open && allowed.find((minutes) => minutes >= plan.minutes)) || allowed.at(-1));
}
export const keepLength = (minutes) => saveChoice(minutes);

// What a length of a plan gives, under its slider here and in the queue's
// window: the character's XP up to the class's level, the Kultywacja's own XP,
// and how long is enough to catch the class up. After other Kultywacje, not
// claimed yet, it counts on from what they give (`from`).
export function cultivationGains(plan, minutes, character = state.character) {
  const length = plan.lengths.find((one) => one.minutes === minutes);
  const from = plan.from ?? { level: character.level, cultivationLevel: character.cultivation.level };
  const longest = plan.lengths.at(-1).minutes;
  const caught = plan.open && length.xp >= plan.cap;
  // Those before it bring the character to its class by themselves.
  const sooner = !plan.open && character.level < character.classLevel;
  const gain = plan.open
    ? `${t('XP postaci: +{xp}', { xp: formatNumber(length.xp) })}${newLevels(from.level, length.level)}`
    : sooner
      ? t('XP postaci: +0, bo wcześniejsza Kultywacja wystarczy, żeby dogonić klasę')
      : t('XP postaci: +0, bo postać dogoniła klasę');
  const grow =
    length.cultivationXp > 0 ? `${t('Kultywacja: +{xp} XP', { xp: formatNumber(length.cultivationXp) })}${newLevels(from.cultivationLevel, length.cultivationLevel)}` : t('Kultywacja: najwyższy poziom');
  // How long is enough to catch the class up, and that a longer one gives no
  // more character XP.
  const note = sooner
    ? t('Twoja postać dogoni klasę już po wcześniejszej Kultywacji. Ta rozwinie tylko poziom Kultywacji.')
    : !plan.open
      ? t('Twoja postać dogoniła klasę (poziom {level}): medytacja rozwija teraz tylko poziom Kultywacji.', { level: character.classLevel })
      : caught
        ? length.minutes > plan.minutes
          ? t('Twoja postać dogoni klasę. Wystarczy {time}: dłuższa Kultywacja nie da więcej XP postaci.', { time: formatMinutes(plan.minutes) })
          : t('Twoja postać dogoni klasę.')
        : plan.minutes <= longest
          ? t('Wystarczy {time}, żeby Twoja postać dogoniła klasę.', { time: formatMinutes(plan.minutes) })
          : t('Twoja postać dogoni klasę po {time} Kultywacji.', { time: formatMinutes(plan.minutes) });
  return [
    h(
      'div',
      { class: 'cultivation-gains' },
      h('p', { class: 'cultivation-gains-title', text: t('Zdobędziesz:') }),
      h('p', { class: `cultivation-gain${caught ? ' cultivation-gain--caught' : ''}`, text: gain }),
      h('p', { class: 'cultivation-gain cultivation-gain--level', text: grow }),
    ),
    h('p', { class: 'muted cultivation-note', text: note }),
  ];
}

// Under the choice of the time in the queue's window: the Kultywacja's level
// and how it works, as a profession's.
export const cultivationFoot = (plan, view = state.character.cultivation) => h('section', { class: 'card cultivation-card' }, levelCard(view), about(view, plan));

// The length with a slider over its lengths, 10 minutes to 8 hours as a
// profession's work has (cultivationMinutes), what the one chosen gives, and
// "Medytuj". With an Awatar Systemu bought, „Kto medytuje” over it, as the
// Profesje's „Kto pracuje” (1070.4): the character or an Awatar, each while
// it takes one (the last choice remembered), first those free now, and with
// none free the one whose queue gets to it the soonest, with „Dodaj do
// kolejki”; under them why the others cannot and an Awatar's share. The
// length then gives what the chosen one's plan says (`avatarPlan` for an
// Awatar's, 26.11.2026).
function picker(character) {
  const avatar = character.professions?.avatar?.owned ? character.professions.avatar : null;
  const second = avatar?.second?.owned ? avatar.second : null;
  // With two Awatary the options and the notes name them shortly, as on the
  // Profesje; with one, by its whole name.
  const names = second ? { avatar: t('Awatar'), avatar2: t('Drugi Awatar') } : { avatar: avatar?.name };
  const options = [['character', t('Postać')], ...(avatar ? [['avatar', names.avatar]] : []), ...(second ? [['avatar2', names.avatar2]] : [])];
  const numberOf = (id) => CULTIVATORS.indexOf(id);
  const states = Object.fromEntries(options.map(([id]) => [id, workerState(numberOf(id), character)]));
  const takes = Object.fromEntries(options.map(([id]) => [id, takesCultivation(numberOf(id), character)]));
  const able = CULTIVATORS.filter((id) => takes[id]);
  const free = able.filter((id) => !states[id].queued);
  const from = free.length > 0 ? free : [...able].sort((a, b) => (states[a].endsAt ?? Infinity) - (states[b].endsAt ?? Infinity));
  const remembered = loadWorker();
  let worker = from.includes(remembered) ? remembered : from[0];
  let plan = cultivationPlanOf(numberOf(worker), character);
  let allowed = lengthsFor(numberOf(worker), character);
  // As long as chosen last, or as the queue still has room for.
  const near = (minutes) => allowed.filter((one) => one <= minutes).length - 1;
  let index = near(startLength(plan));

  const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
  const gives = h('div', { class: 'stack' });
  const start = h('button', { type: 'button', class: 'button button--system', 'data-guide': 'cultivation-start' });
  const slider = h('input', {
    type: 'range',
    class: 'duration-slider',
    min: 0,
    max: allowed.length - 1,
    step: 1,
    value: index,
    'aria-label': t('Czas Kultywacji'),
    onInput: () => set(Number(slider.value)),
    onChange: () => saveChoice(allowed[index]),
  });
  const stepButton = (sign, label) =>
    h('button', {
      type: 'button',
      class: 'button button--world duration-step',
      'aria-label': label,
      text: sign < 0 ? '−' : '+',
      onClick: () => {
        set(index + sign);
        saveChoice(allowed[index]);
      },
    });
  const less = stepButton(-1, t('Krócej'));
  const more = stepButton(1, t('Dłużej'));
  // The end of the slider, and why it comes before the longest length.
  const longest = h('span', {});
  const short = h('p', { class: 'muted small', text: t('Cała kolejka może trwać najwyżej {hours} h.', { hours: character.professions?.queue?.hours }) });
  // „Kto medytuje”, its buttons and the notes under them; without an Awatar
  // only what becomes of one given to the character at a work.
  const who = (avatar || states.character.queued) && h('div', { class: 'stack worker-picker' });
  const whyNot = ([id, name]) =>
    id === 'character' && states.character.away
      ? t('Postać {doing}, więc medytować będzie {name}.', { doing: t(DOING[character.activity.kind] ?? 'jest na wyprawie'), name: names[worker] ?? names.avatar })
      : character.professions?.queue
        ? queueFull(numberOf(id))
        : busyNote(id === 'avatar' ? avatar : id === 'avatar2' ? second : character, name);
  function showWho() {
    if (!who) return;
    const notes = [
      queueNote(numberOf(worker)),
      ...options.filter(([id]) => !takes[id]).map(whyNot),
      worker !== 'character' && avatarGives(plan.share),
    ].filter(Boolean);
    fill(
      who,
      avatar && [
        h('p', { class: 'duration-title', text: t('Kto medytuje') }),
        h(
          'div',
          { class: `segmented${second ? ' segmented--three' : ''}`, role: 'group', 'aria-label': t('Kto medytuje') },
          options.map(([id, name]) =>
            h('button', {
              type: 'button',
              class: 'segmented-option',
              'aria-pressed': worker === id,
              disabled: !takes[id],
              text: name,
              onClick: () => {
                worker = id;
                saveWorker(id);
                plan = cultivationPlanOf(numberOf(id), character);
                allowed = lengthsFor(numberOf(id), character);
                showWho();
                set(near(startLength(plan)));
              },
            }),
          ),
        ),
      ],
      notes.map((line) => h('p', { class: 'muted', text: line })),
    );
  }
  function set(next) {
    index = Math.min(allowed.length - 1, Math.max(0, next));
    const minutes = allowed[index];
    slider.max = String(allowed.length - 1);
    slider.value = String(index);
    longest.textContent = formatMinutes(allowed.at(-1));
    short.hidden = allowed.length === plan.lengths.length;
    slider.setAttribute('aria-valuetext', formatMinutes(minutes));
    slider.style.setProperty('--fill', `${(index / Math.max(1, allowed.length - 1)) * 100}%`);
    value.textContent = formatMinutes(minutes);
    less.disabled = index === 0;
    more.disabled = index === allowed.length - 1;
    fill(gives, cultivationGains(plan, minutes, character));
    start.textContent = states[worker].queued ? t('Dodaj do kolejki') : t('Medytuj · {time}', { time: formatMinutes(minutes) });
  }
  showWho();
  set(index);
  start.addEventListener('click', (event) =>
    withButton(event.currentTarget, async () => {
      saveChoice(allowed[index]);
      const added = await sendWork(numberOf(worker), '/api/cultivation', { minutes: allowed[index] });
      // The meditation is at the top, above the choice of the next one.
      window.scrollTo(0, 0);
      if (added) toast(t('Zlecenie czeka w kolejce.'));
    }),
  );
  return h(
    'div',
    { class: 'stack cultivation-picker' },
    who,
    h(
      'div',
      { class: 'duration-picker' },
      h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, t('Czas Kultywacji')), value),
      h('div', { class: 'duration-row' }, less, slider, more),
      h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: formatMinutes(allowed[0]) }), longest),
    ),
    short,
    gives,
    h('div', { class: 'start-bar' }, start),
  );
}

// The Kultywacja's screen, under its name with "Powrót" to the Walka's
// squares (combat-modes.js) as the Portale and the Wieże: while one runs, the
// character's or an Awatar's (under its name), the timer with the bar,
// what comes after it in the queue, "Przewiń" and "Przerwij Kultywację"; once it
// has ended, "Odbierz raport", also of one whose queue went on to something
// else; of several at once one stands so, and the rest in rows under it; and
// while someone takes one, now or into its queue, what it is, its
// own level, the character's and the class's levels, who meditates, the length
// and "Medytuj" (or the word that a meditation would give nothing now).
// The scene stands on top of each, and the music of the place plays (app.js:
// the route's music).
export function mountCultivation(container, { navigate }) {
  // What goes on with the time: each Kultywacja's countdown and bar, and „Przewiń”.
  let timers = [];
  let shownWorks = null;

  const heading = () => combatHeading('cultivation');
  // What the screen depends on besides the character: what each one's work is
  // at, and whether it has ended.
  const worksNow = (now = serverNow()) =>
    workersOf()
      .map((number) => {
        const { running, ended, waiting } = workerState(number, state.character, now);
        return [running?.startedAt, ended.length, waiting.length].join();
      })
      .join(' ');

  function render() {
    const character = state.character;
    const view = character.cultivation;
    timers = [];
    shownWorks = worksNow();
    if (!isUnlocked('cultivation') || !view) {
      const unlock = unlockInfo('cultivation');
      fill(
        container,
        heading(),
        systemPanel(t('Dostęp zablokowany. {name}: od poziomu postaci {level}. Twój poziom: {own}.', { name: unlock?.name ?? t('Kultywacja'), level: unlock?.level ?? '', own: character.level })),
      );
      return;
    }
    // A report to claim comes first, then the character's before the Awatary's.
    const meditations = meditationsOf(character);
    const ended = meditations.filter(({ activity }) => activityFinished(activity));
    const [first = null, ...others] = [...ended, ...meditations.filter((one) => !ended.includes(one))];
    // One that ended before its queue went on waits for its report here too,
    // as the works do on the screens of their professions.
    const waits = ended.length === 0 && endedOf(character).some((work) => work.kind === 'cultivation');
    const top = [heading(), waits && systemPanel(t('Gotowe zlecenia czekają na odbiór.'), claimButton()), first && activityView(first, view), others.map((one) => meditationRow(one, view))];
    const taker = workersOf(character).find((number) => takesCultivation(number, character)) ?? null;
    if (taker === null) {
      // Nobody takes one: it waits for the end of something else.
      fill(container, top, !first && [scene(), levelCard(view), !waits && busyPanel(character)]);
    } else {
      const plan = cultivationPlanOf(taker, character);
      fill(
        container,
        top,
        h(
          'article',
          { class: 'card cultivation-card', 'aria-label': t('Kultywacja') },
          !first && scene(),
          about(view, plan),
          levelCard(view),
          levelsList(character, plan),
          plan.possible ? picker(character) : systemPanel(t('Twoja postać dogoniła klasę, a Kultywacja ma najwyższy poziom: medytacja nic teraz nie da.')),
        ),
      );
    }
  }

  // Nobody takes one: the character is busy, and each Awatar bought at its
  // work, as the Profesje say it, with no place left in their queues.
  function busyPanel(character) {
    const avatar = character.professions?.avatar?.owned ? character.professions.avatar : null;
    const queue = character.professions?.queue;
    const full = queue ? workersOf(character).filter((number) => workerState(number, character).taken >= queue.places) : [];
    if (!avatar) return systemPanel(t('Twoja postać jest teraz zajęta. Kultywację zaczniesz, gdy skończy.'), ...full.map(queueFull), systemLink(WALKA, t('Do Walki')));
    const second = avatar.second?.owned ? avatar.second : null;
    const doing = t(DOING[character.activity?.kind] ?? 'jest na wyprawie');
    return systemPanel(
      second
        ? t('Postać {doing}, a oba Awatary są zajęte. Kultywację zaczniesz, gdy któreś z nich będzie wolne.', { doing })
        : t('Postać {doing}, a Awatar jest zajęty. Kultywację zaczniesz, gdy któreś z nich będzie wolne.', { doing }),
      ...[
        [avatar, second ? t('Awatar') : avatar.name],
        [second, t('Drugi Awatar')],
      ]
        .filter(([one]) => one?.activity)
        .map(([one, name]) => busyNote(one, name)),
      ...full.map(queueFull),
      systemLink(WALKA, t('Do Walki')),
    );
  }

  // "Odbierz raport" of a Kultywacja that ended: with all else that is ready,
  // as on the screens of the professions (collectAll); where there are no
  // queues, its own claim.
  function claimButton(avatar = false, body = undefined) {
    return h('button', {
      type: 'button',
      class: 'button button--system',
      'data-guide': 'cultivation-claim',
      text: endedCount() > 1 ? t('Odbierz wszystko') : t('Odbierz raport'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          if (state.character.professions?.queue) {
            await collectAll(navigate);
            return;
          }
          const { report } = await call('POST', avatar ? '/api/avatar/claim' : '/api/hunts/claim', body);
          if (!report) return;
          reportCache.set(String(report.id), report);
          state.freshReport = String(report.id);
          navigate(`#/raport/${report.id}`);
        }),
    });
  }

  // A Kultywacja under way or ended, the character's, or an Awatar's under
  // its name, as its work on the Profesje; an Awatar's is claimed, rewound
  // and called back as its work (the server's avatar.js).
  function activityView(meditation, view) {
    const element = meditationView(meditation, view);
    if (!meditation.avatar) return element;
    const name = avatarName(meditation.avatar);
    return h('section', { class: 'stack', 'aria-label': name }, h('h2', { class: 'section-title', text: name }), element);
  }

  // One more of them, in a row as an Awatar's work in the Rzemiosło (workRow
  // in screens/professions.js): whose it is, how long yet, or that its report
  // waits, and how far it is; under it, once unfolded, all of it.
  function meditationRow(meditation, view) {
    const { activity, avatar } = meditation;
    const finished = activityFinished(activity);
    const countdown = h('span', { class: 'work-row-left', 'aria-live': 'off', text: finished ? t('raport czeka') : null });
    const progress = h('span', { class: 'bar-fill bar-fill--system' });
    if (!finished) goesOn({ activity, countdown, progress });
    return foldingRow(
      `meditation-${workerNumber(avatar)}`,
      'work-row',
      [
        h('span', { class: 'work-row-art', 'aria-hidden': 'true' }, icon('spirit', { size: 32 })),
        h('span', { class: 'work-row-text' }, h('strong', { text: workerName(workerNumber(avatar)) }), h('span', { text: workText(activity) })),
        countdown,
        h('span', { class: 'work-row-bar', 'aria-hidden': 'true' }, progress),
      ],
      () => meditationView(meditation, view),
    );
  }

  function meditationView({ activity, avatar }, view) {
    // What its claim would give (the server's `running`, a list; the version
    // before, which may still answer as the new one comes, has one alone).
    const running = [view.running ?? []].flat().find((one) => (one.avatar ?? false) === avatar) ?? null;
    // Its levels go on from those that the Kultywacje ending before it leave.
    const from = running?.from ?? { level: state.character.level, cultivationLevel: view.level };
    const gainLines = running
      ? [
          (running.xp > 0 || running.level > from.level) &&
            h('p', { class: 'system-hint', text: `${t('Twoja postać zdobędzie +{xp} XP postaci', { xp: formatNumber(running.xp) })}${newLevels(from.level, running.level)}.` }),
          running.cultivationXp > 0 && h('p', { class: 'system-hint', text: `${t('Kultywacja: +{xp} XP', { xp: formatNumber(running.cultivationXp) })}${newLevels(from.cultivationLevel, running.cultivationLevel)}.` }),
        ].filter(Boolean)
      : [];
    if (activityFinished(activity)) {
      return h('div', { class: 'stack' }, scene(avatar), systemPanel(t('Kultywacja zakończona: {time}.', { time: formatMinutes(activity.minutes) }), ...gainLines, t('Raport czeka na odbiór.'), claimButton(avatar, avatar === 2 ? { avatar: 2 } : undefined)));
    }
    const countdown = h('p', { class: 'countdown', 'aria-live': 'off' });
    const progress = h('div', { class: 'bar-fill bar-fill--system' });
    const skipper = skipControl(avatar === 2 ? 'avatar2' : avatar ? 'avatar' : 'activity', (now) => activity.endsAt - now, t('Kultywacja'));
    goesOn({ activity, countdown, progress, skipper });
    const time = timeFormat.format(new Date(activity.endsAt));
    return h(
      'div',
      { class: 'stack' },
      scene(avatar),
      systemPanel(
        t('Kultywacja w toku: {time}.', { time: formatMinutes(activity.minutes) }),
        countdown,
        h('div', { class: 'bar bar--system' }, progress),
        ...gainLines,
        h('p', {
          class: 'system-hint',
          // An Awatar meditating takes no work, and the character is free,
          // unless it meditates too.
          text: !avatar
            ? t('Raport będzie gotowy o {time}. Do tego czasu postać odpoczywa, a wyprawy, także z przymierzem, i profesje poczekają.', { time })
            : state.character.activity?.kind === 'cultivation'
              ? t('Raport będzie gotowy o {time}. Do tego czasu Awatar nie podejmie pracy w profesji.', { time })
              : t('Raport będzie gotowy o {time}. Do tego czasu Awatar nie podejmie pracy w profesji, a Twoja postać jest wolna.', { time }),
        }),
      ),
      nextRow(avatar),
      skipper.element,
      stopButton(activity, avatar, navigate),
    );
  }

  // What goes on with the time, right from the start.
  function goesOn(timer) {
    timers.push(timer);
    showTimer(timer, serverNow());
  }
  function showTimer({ activity, countdown, progress, skipper }, now) {
    skipper?.update(now);
    setTimer(countdown, formatCountdown(activity.endsAt - now));
    growBar(progress, (now - activity.startedAt) / (activity.endsAt - activity.startedAt));
  }

  function tick(now) {
    if (shownWorks !== null && worksNow(now) !== shownWorks) render();
    else for (const timer of timers) showTimer(timer, now);
  }

  render();
  return { update: render, tick };
}

// The report of a Kultywacja (screens/report.js): its length, the
// character's XP and levels, the Kultywacja's own XP, level and bonus, the
// System's lines with the free points to spend (`points`, the report
// screen's own box), and the way back.
export function cultivationReport(report, heading, points = null) {
  const { summary } = report;
  const grown = report.cultivation ?? null;
  // An Awatar's Kultywacja names it, as its work's report (26.11.2026).
  const worker = report.avatar === 2 ? t('Drugi Awatar Systemu') : report.avatar ? t('Awatar Systemu') : null;
  const rows = [
    worker && [t('Wykonawca'), worker],
    [t('XP postaci'), t('+{xp} XP', { xp: formatNumber(report.xp) })],
    [t('Poziom postaci'), summary.levelAfter > summary.levelBefore ? `${formatNumber(summary.levelBefore)} → ${formatNumber(summary.levelAfter)}` : formatNumber(summary.levelBefore)],
    [t('Poziom klasy'), formatNumber(report.classLevel)],
    summary.timePoints > 0 && [t('Punkty Czasu'), `+${formatNumber(summary.timePoints)}`],
    grown && [t('XP Kultywacji'), t('+{xp} XP', { xp: formatNumber(grown.xp) })],
    grown && [t('Poziom Kultywacji'), grown.levelAfter > grown.levelBefore ? `${formatNumber(grown.levelBefore)} → ${formatNumber(grown.levelAfter)}` : formatNumber(grown.levelAfter)],
    // The bonus to the explorations alone: the meditation's growth is in its
    // XP (#381; reports of 0.7.70 to 0.7.78 also kept it as a percent).
    grown && [t('Premia z Kultywacji'), cultivationBonusText(grown)],
  ].filter(Boolean);
  return [
    heading(t('Raport z Kultywacji'), `${formatMinutes(report.minutes)} · ${dateTimeFormat.format(new Date(report.endsAt))}`),
    h(
      'section',
      { class: 'card report-summary', 'aria-label': t('Podsumowanie') },
      h('p', {
        class: 'herb-line',
        text:
          report.avatar === 2
            ? t('Drugi Awatar Systemu medytował {time}.', { time: formatMinutes(report.minutes) })
            : report.avatar
              ? t('Awatar Systemu medytował {time}.', { time: formatMinutes(report.minutes) })
              : t('Twoja postać medytowała {time}.', { time: formatMinutes(report.minutes) }),
      }),
      h(
        'dl',
        { class: 'status-list' },
        rows.map(([label, value]) => h('div', { class: 'status-row' }, h('dt', { text: label }), h('dd', { text: value }))),
      ),
      report.capped && h('p', { class: 'muted', text: t('Twoja postać dogoniła klasę: Kultywacja dała tyle XP postaci, ile brakowało do poziomu klasy.') }),
    ),
    report.system.length > 0 && systemPanel(...report.system, ...[points].filter(Boolean)),
    h('a', { class: 'button button--system', href: CULTIVATION_HASH, text: t('Do Kultywacji') }),
  ];
}

// Its line in the Dziennik (screens/journal.js), under its name and length,
// "Awatar Systemu · " before an Awatar's, as before its work's.
export const cultivationRowMeta = (report) =>
  h(
    'span',
    { class: 'report-row-meta' },
    h('span', { class: 'chip chip--cultivation', text: t('kultywacja') }),
    ` ${report.avatar ? `${report.avatar === 2 ? t('Drugi Awatar Systemu') : t('Awatar Systemu')} · ` : ''}${t('+{xp} XP postaci', { xp: formatNumber(report.xp) })}${newLevels(report.levelBefore, report.levelAfter)}`,
    report.cultivation && ` · ${t('Kultywacja +{xp} XP', { xp: formatNumber(report.cultivation.xp) })}${newLevels(report.cultivation.levelBefore, report.cultivation.levelAfter)}`,
  );
