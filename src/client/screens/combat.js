// The Walka tab: explorations in three steps. The main view lists the regions
// (or shows the running exploration and the report to claim). A region shows
// its inner regions as circles, open from the class level each needs. An
// inner region shows the length, the threat level and the start. The
// Portale, the Wieże, the Postrach Krainy and the Kultywacja are tabs beside
// it (combat-modes.js), shown from the start. The code calls explorations
// hunts and inner regions areas. Its texts are written in Polish and shown
// in the page's language (t(), i18n.js).

import { areaArt } from '../area-art.js';
import { landArt, materialSprite, monsterSprite, oakArt } from '../art.js';
// [Trofea]
import { trophySprite } from '../art.js';
// [/Trofea]
import { bonusList } from '../bonuses.js';
import { kindsLine, kindsText } from '../damage-kinds.js';
import { keptPicks, keptSupplies, suppliesSent, supplyPickers } from '../hunt-supplies.js';
import { lastNews, newsCard } from '../hunt-news.js';
import { leaveView as leaveHistoryView, openView as openHistoryView, openViews as openHistoryViews, swapView } from '../history.js';
import { fill, growBar, h, icon, setTimer } from '../dom.js';
import { countOf, dateTimeFormat, formatCompact, formatCountdown, formatMinutes, formatNumber, timeFormat } from '../format.js';
import { language, t } from '../i18n.js';
import { preloadReportMusic } from '../music.js';
import { systemPoints } from '../quests.js';
import { walkScene } from '../scenes.js';
import { orbField } from '../orbs.js';
import {
  activityFinished,
  avoidRareOn,
  call,
  currentHp,
  hardHuntOn,
  hellHuntOn,
  huntOptionsOpen,
  isUnlocked,
  keepChoice,
  keptChoice,
  lastTrip,
  rememberTrip,
  reportCache,
  restRate,
  seekRareOn,
  serverNow,
  setAvoidRare,
  setHardHunt,
  setHellHunt,
  setHuntOptionsOpen,
  setSeekRare,
  setTrackQuests,
  setTrackUnknown,
  state,
  testModeOn,
  trackQuestsOn,
  trackUnknownOn,
} from '../state.js';
import { pointsTripLine } from '../stat-points.js';
import { playSound } from '../sound.js';
import { skipControl, timePoints } from '../time.js';
import { formatWait, rideText, stableNote, tripWait } from '../stable.js';
import { afterSheet, closeSheet, confirmAction, lockLabel, openSheet, pageHeading, systemPanel, toast, withButton } from '../ui.js';
import { fxChestTile } from '../game-fx.js';
import { simpleMode } from '../power.js';
import { openEvent } from '../event.js';
import { copyShort, partyCopies, partyEchoes, setOutTrip } from './party.js';
import { doingText } from '../party-doing.js';
import { huntManyButton, huntOnce, huntsRunning } from '../quick-hunts.js';
import { COMBAT_HUB, combatHeading, combatHubOn } from '../combat-modes.js';
import { weekLine } from '../weeks.js';
import { omenLines } from '../andrzejki.js';
import { bannerChip, bannerLine, bannerTag } from '../guild-lands.js';
import { signBrief, signCard, signChip, signChipText, signedArea } from '../day-signs.js';
import { yieldBox } from '../hunt-yield.js';
import { cultivationBusy } from '../cultivation.js';
import { compactPages, drawer, finishedPage, landScene, line, placePage, placeScene, runningPage, split, square, squares } from '../explore-compact.js';

// Shown through t(), as the page loads its English after this module.
const THREAT_NAMES = { low: 'niskie', moderate: 'umiarkowane', high: 'wysokie', 'very-high': 'bardzo wysokie' };
// The steps of the threat's gauge, from the lowest (1579).
const THREAT_ORDER = Object.keys(THREAT_NAMES);
// The length last chosen at each place, kept in this browser for the
// character alone (keptChoice in state.js).
const CHOICE_KEY = 'wzrost.hunt-choice';
const HOME = '#/walka';
// How long the box "Z drużyną" stands before it is asked again.
const PARTY_FRESH_MS = 20000;

function loadChoice() {
  try {
    return JSON.parse(keptChoice(CHOICE_KEY)) ?? {};
  } catch {
    return {};
  }
}

const saveChoice = (choice) => keepChoice(CHOICE_KEY, JSON.stringify(choice));

// Whether the narrator's introduction is over (as in the report): „Twoja
// wyprawa” and the marks of the places come after it, so the first steps
// stay as they were.
const introOver = (character) => !character?.tutorial || character.tutorial.includes('ending');

// The length the threat of the places' circles and of „Twoja wyprawa” goes
// by (1575, 1576): an hour, and before an hour is allowed the longest
// length allowed.
function ringMinutes(character) {
  const allowed = character.huntDurations ?? [];
  if (allowed.length === 0 || allowed.includes(60)) return 60;
  const below = allowed.filter((minutes) => minutes < 60);
  return below.length > 0 ? Math.max(...below) : Math.min(...allowed);
}

// A place's threat at `minutes` from the server's answer, with the elite
// and the champion avoided or sought as the boxes of "Opcje wyprawy" are
// kept, as its card counts it; null without one.
const keptRating = (found, minutes) =>
  (avoidRareOn() ? found?.threatAvoiding : seekRareOn() ? (found?.threatSeeking ?? found?.threat) : found?.threat)?.[minutes] ?? null;

// The creatures the character's quests still ask it to beat.
const questTargets = (character) =>
  new Set(Object.values(character.quests ?? {}).flatMap((period) => period.quests.filter((quest) => quest.kind === 'kill' && !quest.done).map((quest) => quest.monsterId)));

// The threat of every open place of a land (GET /api/hunts/options?land=),
// kept for the page's life by what it was asked with (landAsk in
// mountCombat), so the main view, „Twoja wyprawa” and the land ask once
// between changes of the character: { [areaId]: answer } once come
// (landsDone), the request on its way (landsAsked); a failed one resolves
// to null and is asked anew next time.
const landsDone = new Map();
const landsAsked = new Map();

function askLand(land, ask) {
  const key = ask.key(land);
  if (landsDone.has(key)) return Promise.resolve(landsDone.get(key));
  if (!landsAsked.has(key)) {
    if (landsDone.size > 40) landsDone.clear();
    const asked = call('GET', `/api/hunts/options?land=${encodeURIComponent(land.id)}${ask.query}`).then(
      ({ areas }) => {
        const found = Object.fromEntries(areas.map((one) => [one.id, one]));
        landsDone.set(key, found);
        landsAsked.delete(key);
        return found;
      },
      () => {
        landsAsked.delete(key);
        return null;
      },
    );
    landsAsked.set(key, asked);
  }
  return landsAsked.get(key);
}

// The highest of `places` (lowest first) whose threat at `minutes` is low
// or moderate and where the explorations without the elite and the champion,
// which are most of them, are seldom lost (THREAT_LIMITS and
// RECOMMENDED_BELOW in the engine): { place, rating, safe }, or null.
function highestSafe(places, answers, minutes) {
  for (let index = places.length - 1; index >= 0; index -= 1) {
    const answer = answers[places[index].id];
    const rating = keptRating(answer, minutes);
    const seldom = (answer?.faintAvoiding?.[minutes] ?? 0) < (state.content.recommendedBelow ?? 0.1);
    if ((rating === 'low' || rating === 'moderate') && seldom) return { place: places[index], rating, safe: true };
  }
  return null;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

// A smooth line through `points`, bending between each two.
function curve(points) {
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const [x0, y0] = points[index];
    const [x1, y1] = points[index + 1];
    const middle = (y0 + y1) / 2;
    d += ` C ${x0} ${middle}, ${x1} ${middle}, ${x1} ${y1}`;
  }
  return d;
}

// The path of a land (1584) through the centres of its circles, drawn under
// them: gold from the camp to the circle `goldTo`, dashed beyond it to the
// next land.
function drawPath(path, goldTo) {
  if (!path.isConnected) return;
  const box = path.getBoundingClientRect();
  const circles = [...path.querySelectorAll('.area-circle')];
  if (box.width === 0 || circles.length < 2) return;
  const points = circles.map((circle) => {
    const at = circle.getBoundingClientRect();
    return [Math.round(at.left + at.width / 2 - box.left), Math.round(at.top + at.height / 2 - box.top)];
  });
  let svg = path.querySelector('.area-path-line');
  if (!svg) {
    svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'area-path-line');
    svg.setAttribute('aria-hidden', 'true');
    path.prepend(svg);
  }
  svg.setAttribute('viewBox', `0 0 ${Math.round(box.width)} ${Math.round(box.height)}`);
  const line = (list, kind) => {
    const one = document.createElementNS(SVG_NS, 'path');
    one.setAttribute('d', curve(list));
    one.setAttribute('class', kind);
    return one;
  };
  const walked = goldTo > 0 ? points.slice(0, goldTo + 1) : [];
  const ahead = points.slice(Math.max(0, goldTo));
  svg.replaceChildren(
    ...(ahead.length > 1 ? [line(ahead, 'area-path-shade'), line(ahead, 'area-path-ahead')] : []),
    ...(walked.length > 1 ? [line(walked, 'area-path-shade'), line(walked, 'area-path-walked')] : []),
  );
}

// The threat of the safer place a tap on its link opens (1579), handed to
// that place's screen, which shows it at once instead of asking again.
let handedOptions = null;

// A sentence of t() with the value of `key` in bold, as its own element.
function boldIn(text, vars, key) {
  const mark = '\u0001';
  const [before, after = ''] = t(text, { ...vars, [key]: mark }).split(mark);
  return [before, h('strong', { text: String(vars[key]) }), after];
}

// What the threat rating depends on, apart from HP.
// Each item whole (an upgrade, a reforged affix or an element keeps its
// id), the skills and the evolution, which goes by the class's name (the
// code review: the threat stayed as before them). The companions who would
// go along too, by the server's mark of them: a hire, a dismissal, a wound
// or a closer bond asks again (the code review, 13.11.2026: it was picked
// up only when the screen opened again).
const buildKey = (character) =>
  JSON.stringify([
    character.level,
    character.classLevel,
    character.className,
    character.maxHp,
    character.stats.map((stat) => stat.total),
    Object.values(character.equipment),
    character.skills,
    character.companionsKey ?? null,
    // A wanted poster taken, given back or fulfilled (22.12.2026).
    character.wanted ?? null,
  ]);

// Names in a sentence: "A", "A i B", "A, B i C".
const listNames = (all) => (all.length === 1 ? all[0] : t('{first} i {last}', { first: all.slice(0, -1).join(', '), last: all.at(-1) }));

// The companions who wait wounded and will not go along on an exploration
// till the character has rested to full HP, under the rest's time (a
// player, 16.11.2026: „nie wiesz klikając kolejną wyprawę i idziesz sam bez
// nich”).
function woundedLine(character) {
  const companions = character.woundedCompanions?.companions ?? [];
  if (companions.length === 0) return null;
  const all = companions.map((one) => one.name);
  const names = all.length === 1 ? all[0] : t('{first} i {last}', { first: all.slice(0, -1).join(', '), last: all.at(-1) });
  const female = companions.every((one) => one.appearance === 'female');
  const text =
    companions.length === 1
      ? female
        ? t('{name} jest ranna i nie pójdzie z Tobą na wyprawę, dopóki nie odpoczniesz do pełna HP.', { name: names })
        : t('{name} jest ranny i nie pójdzie z Tobą na wyprawę, dopóki nie odpoczniesz do pełna HP.', { name: names })
      : female
        ? t('{names} są ranne i nie pójdą z Tobą na wyprawę, dopóki nie odpoczniesz do pełna HP.', { names })
        : t('{names} są ranni i nie pójdą z Tobą na wyprawę, dopóki nie odpoczniesz do pełna HP.', { names });
  return h('p', { class: 'region-warning wounded-line' }, icon('heart', { size: 18 }), h('span', { text }));
}

// "bardzo krótka", "krótka"… for a length, from the content.
const lengthName = (minutes) => (state.content.lengths.find((length) => length.upTo === undefined || minutes <= length.upTo) ?? {}).name ?? '';

// Open by the class level, or early in the Sala prób (trial-hall.js; 620 B).
const areaOpen = (area, character) => character.classLevel >= area.unlockClassLevel || character.earlyArea === area.id;

const chip = (text, className = '') => h('span', { class: `chip ${className}`.trim(), text });

// A decimal as the page's language writes it: "2,5" in Polish, "2.5" in English.
const decimal = (text) => (language() === 'pl' ? text.replace('.', ',') : text);

// A chance of meeting a creature: whole percents, below 10% to a tenth.
function chanceText(chance) {
  const percent = chance * 100;
  return `${percent >= 10 ? Math.round(percent) : decimal(percent.toFixed(1))}%`;
}

// A known creature's weak points under its levels (1074 A): "Słaby punkt:
// sakrum +50%", each element's name in its colour. `entries` are [element,
// percent text] pairs; none, no line.
function elementLine(label, kind, entries) {
  if (!entries.length) return null;
  return h(
    'span',
    { class: `danger-elements danger-elements--${kind}` },
    h('span', { class: 'danger-elements-label', text: `${label}: ` }),
    entries.map(([element, percent], index) => [
      index > 0 && ', ',
      h('span', { class: 'danger-element', text: element.name, vars: { '--element': element.color } }),
      percent && h('span', { class: 'danger-element-value', text: ` ${percent}` }),
    ]),
  );
}

// The Bestiariusz: the creatures of an inner region with the levels they
// come at and the chance of meeting each in a fight, or of a whole land
// (`land`), all of its inner regions' creatures. One the character has not
// met in a fight yet is only a shadow with "???"; its levels and chance
// show from the start, its weak points and what its Pancerz and its Odporność
// na magię take off (1074 A, #193) once met: the share of more damage from an
// element, and the shares less of the damage of the character's card at its
// level (reduction in formulas.js), whole, so that what a blow does can be
// counted from the two (25.12.2026).
function dangersSheet(place, land = false, lead = null) {
  const met = new Set(state.character.met ?? []);
  // [Trofea]
  // The creatures whose trophies the character has (#343): beside each its
  // trophy, a shadow until won.
  const trophies = new Set(state.character.trophies ?? []);
  // [/Trofea]
  const elements = new Map((state.content.elements ?? []).map((element) => [element.id, element]));
  const { resistK } = state.content;
  const k = resistK ? resistK.base + resistK.perLevel * (state.character.level ?? 1) : Infinity;
  const weakOf = (danger) =>
    Object.entries(danger.weak ?? {})
      .filter(([id, share]) => share > 0 && elements.has(id))
      .map(([id, share]) => [elements.get(id), `+${Math.round(share * 100)}%`]);
  const lessOf = (value = 0) => Math.round((100 * value) / (value + k));
  const said = (label, entries) => (entries.length ? `, ${label}: ${entries.map(([element, percent]) => (percent ? `${element.name} ${percent}` : element.name)).join(', ')}` : '');
  let explained = false;
  let dealing = false;
  openSheet(
    h('h2', { class: 'sheet-title', text: lead ? place.name : t('Bestiariusz') }),
    // On the condensed screens (explore-compact.js) the place's story and
    // its chest come first.
    lead ?? h('p', { class: 'sheet-text', text: place.name }),
    h(
      'ul',
      { class: 'danger-list' },
      place.dangers.map((danger) => {
        const known = met.has(danger.monsterId);
        const levels =
          danger.minLevel === danger.maxLevel ? t('poz. {level}', { level: danger.minLevel }) : t('poz. {min}–{max}', { min: danger.minLevel, max: danger.maxLevel });
        const rank = danger.champion ? t('czempion') : danger.elite ? t('elita') : null;
        const chance = danger.chance === undefined ? null : chanceText(danger.chance);
        const weak = known ? weakOf(danger) : [];
        // Its armour against the blows and its resistance against the spells.
        const less = known ? [[t('Pancerz'), lessOf(danger.armor)], [t('Odporność na magię'), lessOf(danger.magicResist)]].filter(([, share]) => share > 0) : [];
        // What its blows deal (#405): physical or an element, with the extra
        // damage of the element it adds to each blow (#342), the percent left
        // out where it adds none yet.
        const deals = known ? (danger.deals ?? []) : [];
        // [Trofea]
        const trophy = danger.trophy && trophies.has(danger.monsterId);
        const won = trophy ? `, ${t('trofeum zdobyte')}` : '';
        // [Trofea: else]
        // const won = '';
        // [/Trofea]
        if (weak.length || less.length) explained = true;
        if (deals.length) dealing = true;
        return h(
          'li',
          {
            class: `danger-row${known ? '' : ' danger-row--unknown'}`,
            'aria-label': `${known ? danger.name : t('Nieznany stwór')}, ${levels}${rank ? `, ${rank}` : ''}${said(t('Słaby punkt'), weak)}${less.map(([label, share]) => `, ${label}: −${share}%`).join('')}${deals.length ? `, ${t('Zadaje')}: ${kindsText(deals, danger.attack)}` : ''}${chance ? `, ${chance}` : ''}${won}`,
          },
          h('span', { class: 'danger-art' }, monsterSprite(danger.monsterId) ?? icon(danger.family, { size: 28 })),
          h(
            'span',
            { class: 'danger-text' },
            h('span', { class: 'danger-name', text: known ? danger.name : '???' }),
            h('span', { class: `danger-meta${danger.champion ? ' danger-meta--champion' : ''}`, text: rank ? `${levels} · ${rank}` : levels }),
            elementLine(t('Słaby punkt'), 'weak', weak),
            less.length > 0 &&
              h(
                'span',
                { class: 'danger-elements danger-elements--resist' },
                // Each with its share on one line, however narrow the phone.
                less.map(([label, share], index) =>
                  h('span', { class: 'danger-less' }, h('span', { class: 'danger-elements-label', text: `${label}: ` }), h('span', { class: 'danger-element-value', text: `−${share}%` }), index < less.length - 1 && ' · '),
                ),
              ),
            known && kindsLine(t('Zadaje'), deals, danger.attack),
          ),
          // [Trofea]
          danger.trophy && h('span', { class: `danger-trophy${trophy ? '' : ' danger-trophy--missing'}`, 'aria-hidden': 'true' }, trophySprite(danger.trophy)),
          // [/Trofea]
          chance && h('span', { class: 'danger-chance', text: chance }),
        );
      }),
    ),
    // What the two lines mean, under a list that has any.
    explained && h('p', { class: 'muted danger-note', text: t('Słaby punkt: tym żywiołem, czarem albo zaklętą bronią, zadasz stworowi więcej. Pancerz: o tyle mniej zadasz mu ciosami fizycznymi, a Odporność na magię: o tyle mniej czarami (procent na Twoim poziomie).') }),
    // And what the creatures' blows deal (#342, #405).
    dealing &&
      h('p', {
        class: 'muted danger-note',
        text: t(
          'Zadaje: rodzaj obrażeń ciosów stwora. Ciosy fizyczne osłabia Twój Pancerz, a ciosy żywiołem Odporność na magię i pancerz zaklęty u Zaklinaczki na ten żywioł. Procent przy żywiole to dodatkowe obrażenia od niego przy każdym ciosie.',
        ),
      }),
    // The author's sentence, in the feminine for a woman, like the narrator's
    // lines (English has one for both).
    h('p', {
      class: 'muted',
      text:
        state.character.appearance === 'female'
          ? t('Zobaczysz tutaj pełne informacje jedynie o stworach, z którymi stoczyłaś potyczkę.')
          : t('Zobaczysz tutaj pełne informacje jedynie o stworach, z którymi stoczyłeś potyczkę.'),
    }),
    h('p', { class: 'muted', text: t('Gdy poznasz wszystkie stwory {whose}, w Skrzyni Bestiariusza znajdziesz {chest}.', { chest: chestText(place.chest), whose: whose(land) }) }),
  );
}

const whose = (land) => (land ? t('tej krainy') : t('tego regionu'));

// The way to a Bestiariusz, of an inner region or a whole land, with its chest.
export function bestiaryRow(place, land = false) {
  return h(
    'div',
    { class: 'bestiary-row', 'data-guide': `bestiary-${place.id}` },
    h(
      'button',
      { type: 'button', class: 'danger-link', onClick: () => dangersSheet(place, land) },
      icon('beast', { size: 20 }),
      h('span', { text: t('Bestiariusz') }),
      icon('chevron', { size: 18 }),
    ),
    chestButton(place, land),
  );
}

const chestText = (chest) =>
  t('+{gold} złota, +{time} i +{points}', { gold: formatNumber(chest.gold), time: timePoints(chest.timePoints), points: systemPoints(chest.systemPoints) });

// The Bestiariusz chest beside its name, as at the quests: shut, with the
// creatures met so far, until all are met, then ready to open, then open.
// `land`: the chest of a whole land.
function chestButton(place, land = false) {
  const met = new Set(state.character.met ?? []);
  const known = place.dangers.filter((danger) => met.has(danger.monsterId)).length;
  const all = place.dangers.length;
  const opened = (state.character.bestiary ?? []).includes(place.id);
  const ready = !opened && known === all;
  const inside = chestText(place.chest);
  const label = opened
    ? t('Skrzynia Bestiariusza otwarta')
    : ready
      ? t('Otwórz skrzynię Bestiariusza: {inside}', { inside })
      : t('Skrzynia Bestiariusza: {inside}. Poznane stwory: {known} z {all}', { inside, known, all });
  const open = async () => {
    if (opened) {
      toast(t('Ta skrzynia jest już otwarta.'));
      return;
    }
    if (!ready) {
      toast(t('Poznaj wszystkie stwory {whose} ({known} z {all}), a skrzynia się otworzy. W środku: {inside}.', { whose: whose(land), known, all, inside }));
      return;
    }
    const { chest } = await call('POST', '/api/bestiary/chest', land ? { region: place.id } : { area: place.id });
    // Coins spilling from the chest (data/sounds.json).
    playSound('chest');
    toast(t('Skrzynia otwarta: {inside}.', { inside: chestText(chest) }));
    fxChestTile(document.querySelector(`[data-chest="${CSS.escape(place.id)}"]`));
  };
  return h(
    'button',
    {
      type: 'button',
      class: `quest-chest quest-chest--${opened ? 'opened' : ready ? 'ready' : 'locked'} bestiary-chest`,
      'data-chest': place.id,
      'aria-label': label,
      onClick: (event) => withButton(event.currentTarget, open),
    },
    h('span', { class: 'quest-chest-art', 'aria-hidden': 'true' }, materialSprite('chest') ?? icon('pouch', { size: 28 })),
    h('span', { class: 'quest-chest-caption', text: opened ? t('Otwarta') : ready ? t('Otwórz') : `${known}/${all}` }),
  );
}

// The region and inner region views go on the browser history (history.js),
// and starting an exploration returns to the main view.
const openView = (event, hash) => openHistoryView(event, hash, 'walka');
const leaveView = (hash, levels) => leaveHistoryView(hash, levels, 'walka');

export function mountCombat(container, { params, navigate }) {
  const region = params.region && state.content.regions.find((candidate) => candidate.id === params.region);
  const area = region && params.area && region.areas.find((candidate) => candidate.id === params.area);
  // An unknown place in the address leads back to the regions.
  if ((params.region && !region) || (params.area && !area)) {
    location.replace(HOME);
    return {};
  }
  const regionHash = region && `${HOME}/${region.id}`;

  const options = handedOptions ?? {}; // { [areaId]: { build, hp, threat } } from the server
  handedOptions = null;
  const choice = loadChoice(); // { [areaId]: minutes }
  let shownArea = null; // the inner region whose threat is on the screen
  let shownMinutes = null; // and the length its slider stands at
  let showThreat = null;
  // The potions to take along on the screen (hunt-supplies.js), whose
  // healing ones count in the threat.
  let potions = null;
  // The meal to eat as it sets out (hunt-supplies.js), or null.
  let meal = null;
  // What their lists keep as the screen is drawn anew.
  const picks = keptPicks();
  let loading = false;
  let loadAgain = false;
  let countdown = null;
  let progress = null;
  let shownFinished = null;
  let shownSkip = null;
  // "Przewiń" for the exploration or the rest on the screen, kept right every second.
  let skipper = null;
  // The clock time a trip set out now would end at, under the length on a
  // place's screen (#395), kept right every second while it is there: the
  // function that shows it, or null.
  let endClock = null;
  // The Wieści z wyprawy of the exploration on the screen (hunt-news.js),
  // asked again every second once due.
  let news = null;
  // The Drużyna for "Z drużyną", asked once a visit, and the box's tick,
  // kept over the screen's renders (the code review: each render asked the
  // server again and ticked the box anew, also after the player unticked it).
  let partyAsked = null;
  let partyTicked = true;
  // When it was asked, whether the character is in a party of two or more
  // by the last answer, and how the box on the screen asks again: every
  // PARTY_FRESH_MS while a place is on the screen (tick), so a member whose
  // class level changed meanwhile shows up right in it.
  let partyAskedAt = 0;
  let partyIn = false;
  let partyAgain = null;
  // The members whose copies a party's trip would take now while "Z
  // drużyną" is ticked (partyChoice), or null: the threat is then the whole
  // party's (gracz (poz. 95), 24.11.2026: „żeby system przeliczał ryzyko
  // wyprawy dla drużyny razem z innymi graczami w drużynie”; partyQuery).
  let partyGoers = null;

  // HP in tenths of the maximum: resting moves the threat now and then.
  const hpStep = (character, now) => Math.floor((currentHp(character, now) / character.maxHp) * 10);

  // The threat of the inner region on the screen, one request at a time, so
  // each stays within the server's CPU limit. The rating follows the whole
  // character, so a change of level, class level, stats, equipment or HP
  // asks again. Until the new answer comes, a new build shows "…", while
  // resting keeps the old rating.
  // After a failed request the threat waits half a minute before asking
  // again and says so once (the code review: offline, it asked and showed a
  // message every second).
  let retryAt = 0;
  let failed = false;
  // A place's answer, kept with what it was asked for: the threat of each
  // length, plain and with the elite and the champion avoided or sought,
  // the chance of a faint under each (1579), the Strażnica's chances.
  const optionsEntry = (found, asked) => ({
    ...asked,
    // Whether the server counted the party: without a member to take the
    // threat is the character's own.
    partyCounted: Boolean(found.party),
    threat: found.threat,
    threatAvoiding: found.threatAvoiding,
    threatSeeking: found.threatSeeking,
    faint: found.faint,
    faintAvoiding: found.faintAvoiding,
    faintSeeking: found.faintSeeking,
    // Which of the two the chance counts as met, the elite or the champion,
    // and the poster in hand for the place, with the chances without it.
    foe: found.foe ?? null,
    wanted: found.wanted ?? null,
    chances: found.chances,
    chancesSeeking: found.chancesSeeking,
    scout: found.scout,
  });
  // The threat of every open place of the land, asked once for a build
  // while the place on the screen is too dangerous at the length chosen:
  // the gauge points to the highest of them that is safer (1579). Without
  // an answer the gauge goes without it.
  let landAsked = null;
  async function loadLand() {
    const character = state.character;
    if (!region || !character || character.activity) return;
    const asked = { build: buildKey(character), hp: hpStep(character, serverNow()), healing: healingQuery(), hard: hardQuery(), party: partyKey(), upTo: null };
    const key = JSON.stringify([asked.build, asked.healing, asked.hard, asked.party]);
    if (landAsked === key) return;
    landAsked = key;
    try {
      const { areas } = await call('GET', `/api/hunts/options?land=${encodeURIComponent(region.id)}${asked.healing}${asked.hard}${asked.party ? '&party=1' : ''}`);
      for (const found of areas) options[found.id] = optionsEntry(found, asked);
      showThreat?.();
    } catch {
      // The gauge shows no safer place this time.
    }
  }
  async function loadOptions() {
    if (loading) {
      loadAgain = true;
      return;
    }
    if (Date.now() < retryAt) return;
    loading = true;
    try {
      do {
        loadAgain = false;
        const areaId = shownArea;
        const character = state.character;
        if (!areaId || !character || character.activity) return;
        const build = buildKey(character);
        const hp = hpStep(character, serverNow());
        const healing = healingQuery();
        const hard = hardQuery();
        const party = partyKey();
        const known = options[areaId];
        const same = known && known.build === build && known.hp === hp && known.healing === healing && known.hard === hard && known.party === party;
        if (same && known.upTo === null) continue;
        // The threat at the length the slider stands at comes first, and
        // then all the lengths, for the advice and the slider: the first
        // takes the fewer fights the shorter the length (24.12.2026).
        const upTo = !same && shownMinutes < character.huntDurations.at(-1) ? shownMinutes : null;
        const { areas } = await call('GET', `/api/hunts/options?area=${encodeURIComponent(areaId)}${healing}${hard}${party ? '&party=1' : ''}${upTo === null ? '' : `&minutes=${upTo}`}`);
        const [found] = areas;
        options[areaId] = optionsEntry(found, { build, hp, healing, hard, party, upTo });
        if (upTo !== null) loadAgain = true;
        showThreat?.();
      } while (loadAgain);
      failed = false;
    } catch (error) {
      retryAt = Date.now() + 30000;
      if (!failed) toast(error.message);
      failed = true;
    } finally {
      loading = false;
    }
  }

  // The threat of a Drużyna's trip: while "Z drużyną" is ticked with copies
  // to take, the server counts them all as the trip would go ("&party=1",
  // hunts.js: huntOptions: at full HP, without potions), and a change of
  // who goes asks again; before 24.11.2026 it was the character's alone
  // (926 B).
  const partyKey = () => (partyGoers?.length > 0 ? partyGoers.join('|') : '');

  // A Trudna wyprawa for the threat (629 A): "&hard=1" while its box is
  // ticked, where the character has it; a Piekielna's "&hell=1" the same.
  // So with "Z drużyną" ticked too, as the party's trip goes in it
  // (parties.js), for the whole party (partyKey).
  function hardQuery() {
    if (state.character?.hellHunt && hellHuntOn()) return '&hell=1';
    return state.character?.hardHunt && hardHuntOn() ? '&hard=1' : '';
  }

  // The healing potions taken along, for the threat: "&heal=2&below=0.4",
  // with the kind chosen from the list (959); and the mana potions,
  // "&mana=3&manaKind=mana", which its explorations drink too, as the mana
  // goes on from fight to fight (1220 B; alone too since 1429 B).
  function healingQuery(picker = potions) {
    const healing = picker?.healing();
    const mana = picker?.mana();
    const heal = healing && healing.count > 0 ? `&heal=${healing.count}&below=${healing.below}${healing.kind ? `&kind=${encodeURIComponent(healing.kind)}` : ''}` : '';
    return heal + (mana && mana.count > 0 ? `&mana=${mana.count}${mana.kind ? `&manaKind=${encodeURIComponent(mana.kind)}` : ''}` : '');
  }

  // How the lands are asked for the circles' threat and „Twoja wyprawa”
  // (1575, 1576), as a place's card counts it before any tap: with the
  // potions this browser keeps for the character, the Trudna or the
  // Piekielna kept, and the echoes of the Przymierze, whom the server finds
  // itself ("&party=1": the character alone without any), at the HP of now.
  // At the circles' length alone, a third of the server's work (24.12.2026).
  // { query, key(land) }.
  function landAsk(character) {
    const query = `${healingQuery(supplyPickers(character).potions)}${hardQuery()}${isUnlocked('party') ? '&party=1' : ''}&minutes=${ringMinutes(character)}`;
    const asked = [character.id, buildKey(character), hpStep(character, serverNow()), query];
    return { query, key: (land) => JSON.stringify([...asked, land.id]) };
  }

  // The Przymierze for a start of „Twoja wyprawa”, asked as it is tapped
  // (partyEchoes in ./party.js), as "Wyrusz ponownie" asks it.
  const askParty = () => {
    const asked = call('GET', '/api/party');
    partyAsked = asked;
    partyAskedAt = Date.now();
    asked.catch(() => {
      if (partyAsked === asked) partyAsked = null;
    });
    return asked;
  };

  function render() {
    const character = state.character;
    const activity = character.activity;
    shownFinished = activityFinished(activity);
    shownSkip = skipKind(character);
    countdown = null;
    progress = null;
    skipper = null;
    news = null;
    shownArea = null;
    showThreat = null;
    potions = null;
    meal = null;

    // While the character is away, every view shows the exploration. The
    // main view has the week of the year (weeks.js) and the Andrzejki omens
    // running under it (andrzejki.js, 1082 C); the help in the guild went
    // from here to its bubble over the game (guild-help.js, #364). The fortune evenings' card is at the
    // Zaklinaczka's in the Osada (24.11.2026).
    const compact = compactPages();
    if (compact && activity?.kind === 'hunt') {
      fill(container, compactHeading(activity.areaName, activityFinished(activity) ? t('Eksploracja') : `${t('Eksploracja')} · ${formatMinutes(activity.minutes)}`), testTools(), activityCard(activity));
      return;
    }
    if (compact && !activity && !region) {
      fill(container, combatHeading('explore'), testTools(), h('div', { class: 'stack ex-lands' }, weekLine(character), omenLines(character), compactRest(character), compactLands(character)));
      return;
    }
    if (activity || !region) {
      fill(
        container,
        weekLine(character),
        omenLines(character),
        combatHeading('explore'),
        testTools(),
        activity ? [activityCard(activity), wantedStrip(character)] : regionList(character),
      );
      return;
    }
    if (!area) {
      fill(
        container,
        backHeading(region.name, t('poz. {min}–{max}', { min: region.minLevel, max: region.maxLevel }), () => leaveView(HOME, 1)),
        testTools(),
        compact ? h('div', { class: 'stack' }, compactRest(character), compactLand(character)) : regionView(character),
      );
      return;
    }
    const open = areaOpen(area, character);
    fill(
      container,
      backHeading(area.name, region.name, () => leaveView(regionHash, 1)),
      testTools(),
      open ? areaView(character) : systemPanel(t('To miejsce odblokujesz na poziomie klasy {level}.', { level: area.unlockClassLevel })),
    );
    if (open) loadOptions();
  }

  // The condensed screens' heading while away: the place, with the way back
  // to the Walka's board (explore-compact.js).
  const compactHeading = (title, subtitle) => pageHeading(title, subtitle, combatHubOn() ? { back: COMBAT_HUB } : {});

  // A title with a large "Powrót" on the right, as in the report.
  function backHeading(title, subtitle, onBack) {
    return h(
      'div',
      { class: 'page-heading page-heading--back' },
      h(
        'div',
        { class: 'page-heading-text' },
        h('h1', { class: 'page-title', tabindex: '-1', text: title }),
        h('p', { class: 'page-subtitle', text: subtitle }),
      ),
      h('button', { type: 'button', class: 'button button--system back-button', onClick: onBack }, icon('back', { size: 20 }), t('Powrót')),
    );
  }

  // What "Pomiń czas" would skip now: the hunt, the rest, or nothing.
  function skipKind(character, now = serverNow()) {
    if (!state.user.testMode || !testModeOn()) return null;
    if (character.activity) return activityFinished(character.activity, now) || character.activity.kind !== 'hunt' ? null : 'hunt';
    return currentHp(character, now) < character.maxHp ? 'rest' : null;
  }

  // Test mode only: one button that ends the current wait.
  function testTools() {
    if (!shownSkip) return null;
    return h(
      'div',
      { class: 'test-tools' },
      h('p', {
        class: 'test-tools-text',
        text:
          shownSkip === 'hunt'
            ? t('Tryb testowy: wyprawa skończy się od razu, z tym samym wynikiem.')
            : t('Tryb testowy: HP wróci od razu do pełna.'),
      }),
      h('button', {
        type: 'button',
        class: 'button button--test',
        text: t('Pomiń czas'),
        onClick: (event) => withButton(event.currentTarget, () => call('POST', '/api/test/skip-time')),
      }),
    );
  }

  function activityCard(activity) {
    // A Kultywacja lives on its own tab (cultivation.js): here a line, as
    // the character sets out on no exploration meanwhile, with the way there.
    if (activity.kind === 'cultivation') return cultivationBusy(activity);
    // A gathering of herbs, a brewing of potions and an order of items live
    // on their own screens; here they only say so.
    if (activity.kind === 'herbs') {
      return systemPanel(
        activityFinished(activity) ? t('Zbieranie ziół zakończone. Raport czeka w Zielarstwie.') : t('Postać zbiera zioła w miejscu: {place}.', { place: activity.placeName }),
        h('a', { class: 'button button--system', href: '#/profesje/zielarstwo', text: t('Do Zielarstwa') }),
      );
    }
    if (activity.kind === 'potions') {
      return systemPanel(
        activityFinished(activity) ? t('Warzenie mikstur zakończone. Raport czeka w Alchemii.') : t('Postać warzy mikstury w miejscu: {place}.', { place: activity.placeName }),
        h('a', { class: 'button button--system', href: '#/profesje/alchemia', text: t('Do Alchemii') }),
      );
    }
    if (activity.kind === 'items') {
      return systemPanel(
        activityFinished(activity) ? t('Wyrób przedmiotów zakończony. Raport czeka w Rzemiośle.') : t('Postać wykonuje przedmioty w miejscu: {place}.', { place: activity.placeName }),
        h('a', { class: 'button button--system', href: '#/profesje/rzemieslnictwo', text: t('Do Rzemiosła') }),
      );
    }
    if (activity.kind === 'minerals') {
      return systemPanel(
        activityFinished(activity) ? t('Kopanie zakończone. Raport czeka w Górnictwie.') : t('Postać kopie w miejscu: {place}.', { place: activity.placeName }),
        h('a', { class: 'button button--system', href: '#/profesje/gornictwo', text: t('Do Górnictwa') }),
      );
    }
    if (activity.kind === 'jewels') {
      return systemPanel(
        activityFinished(activity) ? t('Praca w Szlifierni zakończona. Raport czeka w Jubilerstwie.') : t('Postać pracuje w miejscu: {place}.', { place: activity.placeName }),
        h('a', { class: 'button button--system', href: '#/profesje/jubilerstwo', text: t('Do Jubilerstwa') }),
      );
    }
    if (activity.kind === 'fish') {
      return systemPanel(
        activityFinished(activity) ? t('Połów zakończony. Raport czeka w Rybołówstwie.') : t('Postać łowi ryby w miejscu: {place}.', { place: activity.placeName }),
        h('a', { class: 'button button--system', href: '#/profesje/rybolowstwo', text: t('Do Rybołówstwa') }),
      );
    }
    if (activity.kind === 'dishes') {
      return systemPanel(
        activityFinished(activity) ? t('Gotowanie zakończone. Raport czeka w Gotowaniu.') : t('Postać gotuje w miejscu: {place}.', { place: activity.placeName }),
        h('a', { class: 'button button--system', href: '#/profesje/gotowanie', text: t('Do Gotowania') }),
      );
    }
    if (activity.kind === 'crops') {
      return systemPanel(
        activityFinished(activity) ? t('Uprawa zakończona. Raport czeka w Rolnictwie.') : t('Postać uprawia pole w miejscu: {place}.', { place: activity.placeName }),
        h('a', { class: 'button button--system', href: '#/profesje/rolnictwo', text: t('Do Rolnictwa') }),
      );
    }
    preloadReportMusic();
    if (activityFinished(activity)) {
      const claim = h('button', {
        type: 'button',
        class: 'button button--system',
        'data-guide': 'claim',
        text: t('Odbierz raport'),
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            const open = (report) => {
              reportCache.set(String(report.id), report);
              state.freshReport = String(report.id);
              navigate(`#/raport/${report.id}`);
            };
            // An event at the exploration's end comes before the report.
            const answer = await call('POST', '/api/hunts/claim');
            if (answer.event) openEvent(answer.event, open);
            else open(answer.report);
          }),
      });
      if (compactPages()) return h('div', { class: 'stack' }, finishedPage(activity.areaId ?? activity.regionId, `${t('Eksploracja zakończona: {area}, {time}.', { area: activity.areaName, time: formatMinutes(activity.minutes) })}`, claim, pointsTripLine()));
      return h(
        'div',
        { class: 'stack' },
        systemPanel(t('Eksploracja zakończona: {area}, {time}.', { area: activity.areaName, time: formatMinutes(activity.minutes) }), t('Raport czeka na odbiór.'), claim, ...[pointsTripLine()].filter(Boolean)),
      );
    }

    countdown = h('p', { class: 'countdown', 'aria-live': 'off' });
    progress = h('div', { class: 'bar-fill bar-fill--system' });
    const cancel = h('button', {
      type: 'button',
      class: 'button button--world',
      text: t('Przerwij eksplorację'),
      onClick: async (event) => {
        const button = event.currentTarget;
        const sure = await confirmAction({
          title: t('Przerwać eksplorację?'),
          text: t('Postać wróci od razu, bez doświadczenia, złota i łupów.'),
          confirmLabel: t('Przerwij'),
          danger: true,
        });
        if (sure) await withButton(button, () => call('POST', '/api/hunts/cancel'));
      },
    });
    skipper = skipControl('activity', (now) => activity.endsAt - now, activity.party ? t('Wyprawa z przymierzem') : t('Eksploracja'));
    // Once the news tell a faint, the exploration can no longer be called
    // back (1581 A).
    let page = null;
    news = newsCard(activity, {
      onFaint: () => {
        cancel.hidden = true;
        page?.fainted();
      },
      onShow: (answer) => page?.news(lastNews(answer)),
    });
    if (compactPages()) {
      page = compactRunning(activity, cancel);
      tick(serverNow());
      return h('div', { class: 'stack' }, page.element);
    }
    const scene = walkScene(activity, state.character, { far: true });
    const card = h(
      'div',
      { class: 'stack' },
      // With the Kulki Systemu over it (orbs.js).
      ...(scene ? [orbField(activity, scene.element)] : []),
      systemPanel(
        t('Eksploracja w toku: {area}, {time}.', { area: activity.areaName, time: formatMinutes(activity.minutes) }),
        countdown,
        h('div', { class: 'bar bar--system' }, progress),
        ...[pointsTripLine()].filter(Boolean),
        ...(activity.avoidRare ? [h('p', { class: 'system-hint', text: t('Postać omija elity i czempionów.') })] : []),
        ...(activity.seekRare ? [h('p', { class: 'system-hint', text: t('Postać tropi elity i czempiony.') })] : []),
        ...(activity.hard ? [h('p', { class: 'system-hint', text: t('Trudna wyprawa: silniejsze stwory, więcej XP i złota.') })] : []),
        ...(activity.hell ? [h('p', { class: 'system-hint', text: t('Piekielna wyprawa: dużo silniejsze stwory, więcej XP, złota i łupów.') })] : []),
        ...(activity.tracksQuests ? [h('p', { class: 'system-hint', text: t('Postać tropi stwory z zadań.') })] : []),
        // The Stajnia's mount made the wait shorter than the length (327 A).
        ...(activity.endsAt - activity.startedAt < activity.minutes * 60000
          ? [h('p', { class: 'system-hint', text: `${quickerRide(activity)}.` })]
          : []),
        // A trip with the copies of the others (1.12.2026, parties.js).
        ...(activity.party?.copies && activity.party.names?.length > 1
          ? [h('p', { class: 'system-hint', text: t('Z przymierzem: {names}. Idą z Tobą ich echa.', { names: activity.party.names.filter((name) => name !== state.character.name).join(', ') }) })]
          : []),
        h('p', {
          class: 'system-hint',
          text: t('Raport będzie gotowy o {time}. Do tego czasu rozbuduj obóz albo sprawdź zadania.', { time: timeFormat.format(new Date(activity.endsAt)) }),
        }),
      ),
      // "Przewiń" and "Przerwij eksplorację" over the news, which grow long
      // (the author, 9.12.2026).
      skipper.element,
      cancel,
      news.element,
    );
    tick(serverNow());
    return card;
  }

  // Why an exploration on its way ends sooner than its length: the mount,
  // the shorter way of the day (3369), or both.
  const quickerRide = (activity) => rideText(formatWait(activity.endsAt - activity.startedAt), { mount: !activity.shortcut || activity.endsAt - activity.startedAt < (activity.minutes - activity.shortcut) * 60000, shortcut: Boolean(activity.shortcut) });

  // The same condensed (explore-compact.js): the scene, the time, the last
  // of the Wieści and three squares; the choices the trip set out with and
  // the week wait under "Szczegóły".
  function compactRunning(activity, cancel) {
    const shorter = activity.endsAt - activity.startedAt < activity.minutes * 60000;
    const said = [
      activity.avoidRare && t('Postać omija elity i czempionów.'),
      activity.seekRare && t('Postać tropi elity i czempiony.'),
      activity.hard && t('Trudna wyprawa: silniejsze stwory, więcej XP i złota.'),
      activity.hell && t('Piekielna wyprawa: dużo silniejsze stwory, więcej XP, złota i łupów.'),
      activity.tracksQuests && t('Postać tropi stwory z zadań.'),
      shorter && `${quickerRide(activity)}.`,
      activity.party?.copies &&
        activity.party.names?.length > 1 &&
        t('Z przymierzem: {names}. Idą z Tobą ich echa.', { names: activity.party.names.filter((name) => name !== state.character.name).join(', ') }),
    ].filter(Boolean);
    const about = h(
      'div',
      { class: 'ex-window' },
      h('p', { text: t('Eksploracja w toku: {area}, {time}.', { area: activity.areaName, time: formatMinutes(activity.minutes) }) }),
      said.length > 0 && h('ul', { class: 'ex-facts' }, said.map((text) => h('li', { text }))),
      weekLine(state.character),
      omenLines(state.character),
    );
    const scene = walkScene(activity, state.character, { far: true });
    const page = runningPage({
      stale: render,
      intro: !introOver(state.character),
      // With the Kulki Systemu over it (orbs.js).
      scene: scene && orbField(activity, scene.element),
      countdown,
      bar: h('div', { class: 'bar bar--system' }, progress),
      points: pointsTripLine(),
      ready: t('Raport o {time}', { time: timeFormat.format(new Date(activity.endsAt)) }),
      news: news.list,
      poster: state.character.wanted && (state.character.wanted.beaten || state.character.wanted.areaId === activity.areaId) && wantedStrip(state.character, true),
      about,
      skip: skipper.element,
      onCancel: () => cancel.click(),
    });
    const inner = skipper;
    skipper = {
      element: inner.element,
      update: (now) => {
        inner.update(now);
        const cost = inner.element.querySelector('.time-cost')?.textContent;
        page.skip(inner.element.hidden ? '' : (cost ?? ''));
      },
    };
    return page;
  }

  // The rest, condensed: one line with the time left, and "Przewiń" with the
  // wounded companions in its window.
  function compactRest(character) {
    const panel = restSkip(character);
    const inner = skipper;
    const box = drawer(t('Odpoczynek'), [panel], { stale: render });
    const row = line({ onClick: box.open, className: 'ex-line--rest' });
    const update = (now) => {
      inner.update(now);
      row.element.hidden = panel.hidden;
      const said = panel.querySelector('.rest-skip-text')?.textContent ?? '';
      if (row.name.textContent !== said) row.set(said, t('Przewiń'));
    };
    update();
    skipper = { element: row.element, update };
    return [row.element, box.element];
  }

  // The lands condensed: „Twoja wyprawa” with the place's picture, the lands
  // nearest the character's level as the Walka's squares, and all of them in
  // a window.
  function compactLands(character) {
    const lands = state.content.regions;
    const open = lands.filter((candidate) => candidate.areas.some((place) => areaOpen(place, character)));
    const yours = open.find((candidate) => character.level >= candidate.minLevel && character.level <= candidate.maxLevel) ?? open.at(-1);
    const near = open.slice(-3);
    if (yours && !near.includes(yours)) near.splice(0, 1, yours);
    const landTile = (candidate) => {
      const hash = `${HOME}/${candidate.id}`;
      const art = landArt(candidate.id);
      return h(
        'a',
        { class: `combat-door ex-land-door${candidate === yours ? ' ex-land-door--yours' : ''}`, href: hash, 'data-guide': `region-${candidate.id}`, onClick: (event) => openView(event, hash) },
        h('span', { class: 'combat-door-scene' }, art && h('img', { class: 'combat-door-art', src: art, alt: '', decoding: 'async', draggable: 'false' })),
        h('span', { class: 'combat-door-name', text: candidate.name }),
        h('span', { class: 'combat-door-level', text: t('poz. {min}–{max}', { min: candidate.minLevel, max: candidate.maxLevel }) }),
        // The guild whose banner stands over the land this week (1200 A).
        bannerTag(candidate.id),
      );
    };
    const landRow = (candidate) => {
      const hash = `${HOME}/${candidate.id}`;
      const shut = !open.includes(candidate);
      const thumb = h('span', { class: 'region-later-art' });
      const art = landArt(candidate.id);
      if (art) thumb.style.setProperty('--land-art', `url("${art}")`);
      return h(
        'a',
        { class: `region-later-row${shut ? ' ex-land-row--shut' : ''}`, href: hash, onClick: (event) => openView(event, hash) },
        thumb,
        h('span', { class: 'region-later-text' }, h('strong', { text: candidate.name }), h('span', { text: t('poz. {min}–{max}', { min: candidate.minLevel, max: candidate.maxLevel }) })),
        shut ? lockLabel(t('poz. klasy {level}', { level: candidate.areas[0].unlockClassLevel })) : [bannerChip(candidate.id), icon('chevron', { size: 18 })],
      );
    };
    const all = line({ onClick: () => openSheet(h('h2', { class: 'sheet-title', text: t('Krainy') }), h('div', { class: 'region-later-list ex-land-list' }, lands.map(landRow))) });
    all.set(t('Wszystkie krainy'), t('otwarte: {open} z {all}', { open: open.length, all: lands.length }));
    return [
      introOver(character) && yours && compactTrip(character, open),
      // The poster in hand with its target's picture, as on the old screen (the
      // author, 22.12.2026: „List gończy w nowej Eksploracji musi być podpisany
      // ikonką stwora też, najlepiej starym paskiem tak naprawdę”).
      wantedStrip(character),
      h('nav', { class: 'combat-doors ex-land-doors', 'aria-label': t('Krainy') }, h('div', { class: 'combat-doors-row' }, near.map(landTile))),
      h('div', { class: 'ex-lines' }, all.element),
    ];
  }

  // „Twoja wyprawa” (1575) condensed: the same place, start and repeat as
  // tripCard's.
  function compactTrip(character, lands) {
    const ask = landAsk(character);
    const card = h('section', { class: 'card ex-card ex-trip', 'data-guide': 'trip-card' }, h('div', { class: 'ex-body' }, h('p', { class: 'ex-caption', text: t('Szukam miejsca na Twój poziom…') })));
    const show = (pick) => {
      if (!pick) {
        fill(card, h('div', { class: 'ex-body' }, h('p', { class: 'ex-caption', text: t('Nie udało się sprawdzić zagrożenia. Wybierz miejsce w krainie poniżej.') })));
        return;
      }
      const { place, land, rating, minutes } = pick;
      const landHash = `${HOME}/${land.id}`;
      const hash = `${landHash}/${place.id}`;
      const last = lastTrip(character);
      const lastPlace = last && state.content.regions.flatMap((candidate) => candidate.areas).find((one) => one.id === last.areaId);
      const again = lastPlace && areaOpen(lastPlace, character) && character.huntDurations.includes(last.minutes) && !(lastPlace === place && last.minutes === minutes);
      const repeat = again && line({ mark: 'swap', onClick: (event) => withButton(event.currentTarget, () => setOutNow(lastPlace.id, last.minutes, last.pact)) });
      if (repeat) repeat.set([t('Powtórz ostatnią'), ': ', h('strong', { text: lastPlace.name })], formatMinutes(last.minutes));
      const open = (event) => openHistoryViews(event, [landHash, hash], 'walka');
      const chosen = line({ href: hash, onClick: open, guide: 'trip-place', className: `ex-threat-line threat--${rating}` });
      chosen.set(h('strong', { class: 'ex-trip-name', text: place.name }), t('zagrożenie {level}', { level: t(THREAT_NAMES[rating]) }));
      fill(
        card,
        split(
          placeScene(place.id, { href: hash, onClick: open, label: place.name, marks: [t('Polecane'), t('poz. {min}–{max}', { min: place.minLevel, max: place.maxLevel }), signedArea(land.id, place.id) && signChipText()] }),
          h(
            'div',
            { class: 'ex-body' },
            chosen.element,
            h('button', {
              type: 'button',
              class: 'button button--system',
              'data-guide': 'trip-start',
              text: t('Wyrusz · {time}', { time: formatMinutes(minutes) }),
              onClick: (event) => withButton(event.currentTarget, () => setOutNow(place.id, minutes)),
            }),
            repeat && repeat.element,
          ),
        ),
      );
    };
    const now = tripPick(character, lands, (land) => landsDone.get(ask.key(land)));
    if (now !== undefined) show(now);
    else
      tripPickAsked(character, lands, ask).then((pick) => {
        if (card.isConnected) show(pick);
      });
    return card;
  }

  // A land condensed: its picture with the places on the path from the camp
  // (1584), each with its levels and its threat in words, and the squares:
  // the Bestiariusz, the day's sign, what the land is and the next one.
  function compactLand(character) {
    const minutes = ringMinutes(character);
    const met = new Set(character.met ?? []);
    const tiles = region.areas.map((place) => areaTile(place, character));
    for (const [index, node] of tiles.entries()) {
      node.classList.add('ex-node', index % 2 === 0 ? 'ex-node--low' : 'ex-node--high');
      node.style.setProperty('--x', `${17 + (index * 66) / Math.max(1, tiles.length - 1)}%`);
      // Its words on a plate of their own, over the path (as the captions of
      // the Komora Czasu's niches).
      const circle = node.querySelector('.area-circle');
      node.append(h('span', { class: 'ex-node-plate' }, [...node.children].filter((child) => child !== circle)));
    }
    // A gold dot by a place where a creature its quests ask for lives, or the
    // target of the wanted poster in hand.
    const wanted = questTargets(character);
    const sought = character.wanted && !character.wanted.beaten ? character.wanted.areaId : null;
    for (const [index, place] of introOver(character) ? region.areas.entries() : []) {
      if (!areaOpen(place, character) || !(place.id === sought || (place.dangers ?? []).some((danger) => wanted.has(danger.monsterId)))) continue;
      tiles[index].append(h('span', { class: 'ex-node-dot', role: 'img', 'aria-label': place.id === sought ? t('List gończy') : t('zadanie') }));
    }
    // The place the oak's Ślad elity marks today, by its own picture.
    for (const [index, place] of region.areas.entries()) {
      if (areaOpen(place, character) && eliteTrail(place.id)) tiles[index].append(h('img', { class: 'ex-node-trail', src: oakArt('perk-elite-mark'), alt: t('Ślad elity'), width: 32, height: 32, draggable: 'false' }));
    }
    const path = h('div', { class: 'area-path ex-nodes' }, tiles);
    let goldTo = -1;
    for (const [index, place] of region.areas.entries()) if ((place.dangers ?? []).some((danger) => met.has(danger.monsterId))) goldTo = index;
    const draw = () => drawPath(path, goldTo);
    if (typeof ResizeObserver === 'function') {
      const watch = new ResizeObserver(() => (path.isConnected ? draw() : watch.disconnect()));
      watch.observe(path);
    }
    const opened = region.areas.filter((place) => areaOpen(place, character));
    if (introOver(character) && opened.length > 0) {
      const ask = landAsk(character);
      const mark = (answers) => {
        if (!answers) return;
        for (const [index, place] of region.areas.entries()) {
          const rating = areaOpen(place, character) ? keptRating(answers[place.id], minutes) : null;
          if (THREAT_ORDER.includes(rating)) tiles[index].querySelector('.area-levels')?.after(h('span', { class: `ex-node-threat threat--${rating}`, text: t(THREAT_NAMES[rating]) }));
        }
        const best = highestSafe(
          opened.filter((place) => answers[place.id]),
          answers,
          minutes,
        );
        if (best) tiles[region.areas.indexOf(best.place)].classList.add('ex-node--best');
      };
      const known = landsDone.get(ask.key(region));
      if (known !== undefined) mark(known);
      else
        askLand(region, ask).then((answers) => {
          if (path.isConnected) mark(answers);
        });
    }
    const dangers = region.dangers ?? [];
    const known = dangers.filter((danger) => met.has(danger.monsterId)).length;
    // The land the path leads to (nextLand), as the last square.
    const following = state.content.regions[state.content.regions.indexOf(region) + 1];
    const nextOpen = following?.areas.some((place) => areaOpen(place, character));
    const brief = signBrief(region);
    const sign = brief && drawer(t('Znak dnia'), [signCard(region)], { stale: render });
    const about = drawer(
      region.name,
      [
        h('p', { class: 'region-description', text: region.description }),
        h('p', {}, h('strong', { text: `${region.trait.name}. ` }), region.trait.description),
        bannerLine(region.id),
        h('p', { class: 'muted', text: t('Zagrożenie pod nazwą miejsca jest dla wyprawy na {time}.', { time: formatMinutes(minutes) }) }),
        h('p', { class: 'muted', text: t('Złota kropka: żyje tam stwór z Twojego zadania albo listu gończego.') }),
      ],
      { stale: render },
    );
    return h(
      'section',
      { class: 'card ex-card', 'aria-label': region.name },
      landScene(region.id, 'ex-land--places', path),
      h(
        'div',
        { class: 'ex-body' },
        region.areas.some((place) => place.id === sought) && wantedStrip(character),
        squares([
          dangers.length > 0 &&
            square({
              id: 'creatures',
              name: t('Bestiariusz'),
              short: t('Stwory'),
              value: `${known}/${dangers.length}`,
              dot: known === dangers.length && !(character.bestiary ?? []).includes(region.id),
              guide: `bestiary-${region.id}`,
              onClick: () => dangersSheet(region, true, h('div', { class: 'ex-window' }, chestButton(region, true))),
            }),
          sign && square({ id: 'sign', art: brief.art, name: t('Znak dnia'), value: brief.place, onClick: sign.open }),
          square({ id: 'about', art: thumbOf(region.id), name: t('O krainie'), onClick: about.open }),
          following &&
            square({
              id: 'next',
              art: thumbOf(following.id),
              name: t('Dalej'),
              value: nextOpen ? t('poz. {min}–{max}', { min: following.minLevel, max: following.maxLevel }) : t('poz. klasy {level}', { level: following.areas[0].unlockClassLevel }),
              label: t('Dalej: {name}', { name: following.name }),
              className: nextOpen ? '' : 'ex-square--shut',
              href: `${HOME}/${following.id}`,
              onClick: (event) => swapView(event, `${HOME}/${following.id}`),
            }),
        ]),
      ),
      sign?.element,
      about.element,
    );
  }

  // A land's picture in a square.
  const thumbOf = (landId) => {
    const art = landArt(landId);
    return art && h('img', { class: 'ex-square-land', src: art, alt: '', decoding: 'async', draggable: 'false' });
  };

  // Step one: the regions.
  function regionList(character) {
    const first = character.level === 1 && character.xp === 0;
    const unarmed = !character.equipment.weapon;
    return h(
      'div',
      { class: 'stack' },
      restSkip(character),
      first
        ? systemPanel(t('Wiatrołomy to najbezpieczniejsze miejsce na start. Wybierz czas eksploracji i wyrusz.'))
        : unarmed && systemPanel(t('Walczysz gołymi rękami. Załóż broń z plecaka w zakładce Postać, jeśli już ją masz.')),
      landList(character),
    );
  }

  // The lands open to the character as cards, the one of its level marked,
  // and the lands still shut folded into one row under them (993). After
  // the introduction „Twoja wyprawa” stands on top (1575), and of the open
  // lands only the land of the character's level and those above it stay
  // cards, the lower ones folded into „Wcześniejsze krainy”.
  function landList(character) {
    const lands = state.content.regions;
    const open = lands.filter((candidate) => candidate.areas.some((place) => areaOpen(place, character)));
    const shut = lands.filter((candidate) => !open.includes(candidate));
    const yours =
      open.find((candidate) => character.level >= candidate.minLevel && character.level <= candidate.maxLevel) ?? open.at(-1);
    const later =
      shut.length > 0 &&
      foldedLands(shut, t('Kolejne krainy ({count})', { count: shut.length }), t('od poz. klasy {level}', { level: shut[0].areas[0].unlockClassLevel }), true);
    if (!introOver(character) || !yours) {
      return [wantedStrip(character), ...open.map((candidate) => regionLink(candidate, character, candidate === yours)), later];
    }
    const at = open.indexOf(yours);
    const earlier = open.slice(0, at);
    return [
      tripCard(character, open),
      wantedStrip(character),
      ...open.slice(at).map((candidate) => regionLink(candidate, character, candidate === yours)),
      earlier.length > 0 &&
        foldedLands(
          earlier,
          t('Wcześniejsze krainy ({count})', { count: earlier.length }),
          t('poz. {min}–{max}', { min: earlier[0].minLevel, max: earlier.at(-1).maxLevel }),
          false,
        ),
      later,
    ];
  }

  // Lands folded into one row: those still shut (`shut`), each with the
  // class level that opens it (993), or the open ones below the
  // character's level (1575), each a tap away.
  function foldedLands(folded, title, from, shut) {
    return h(
      'details',
      { class: `card region-later${shut ? '' : ' region-later--earlier'}` },
      h(
        'summary',
        { class: 'region-later-head' },
        h('span', { class: 'region-later-title', text: title }),
        h('span', { class: 'region-later-from', text: from }),
        icon('chevron', { size: 20 }),
      ),
      h(
        'div',
        { class: 'region-later-list' },
        folded.map((candidate) => {
          const hash = `${HOME}/${candidate.id}`;
          const art = landArt(candidate.id);
          const thumb = h('span', { class: 'region-later-art' });
          if (art) thumb.style.setProperty('--land-art', `url("${art}")`);
          return h(
            'a',
            { class: 'region-later-row', href: hash, onClick: (event) => openView(event, hash) },
            thumb,
            h(
              'span',
              { class: 'region-later-text' },
              h('strong', { text: candidate.name }),
              h('span', { text: t('poz. {min}–{max}', { min: candidate.minLevel, max: candidate.maxLevel }) }),
            ),
            shut ? lockLabel(t('poz. klasy {level}', { level: candidate.areas[0].unlockClassLevel })) : icon('chevron', { size: 18 }),
          );
        }),
      ),
    );
  }

  // „Twoja wyprawa” on top of Eksploracja (1575): the place to go now, a
  // tap away from its screen, and the start there at one tap. The place is
  // the highest open one whose threat at the circles' length (ringMinutes:
  // an hour) is low or moderate (highestSafe), as its card counts it before
  // any tap (landAsk). The lands go from the highest open one down, three at most,
  // each asked once (askLand), till one has such a place; without any, the
  // place of the lowest threat among them, the lower on a tie.
  // `lands`: the open lands, lowest first; `known(land)`: a land's answers,
  // null for a failed one, undefined before it came. Undefined while one
  // still to come decides; null with no answer at all.
  function tripPick(character, lands, known) {
    const minutes = ringMinutes(character);
    const rated = [];
    for (const land of lands.slice(-3).reverse()) {
      const answers = known(land);
      if (answers === undefined) return undefined;
      if (!answers) continue;
      const places = land.areas.filter((place) => areaOpen(place, character) && answers[place.id]);
      const best = highestSafe(places, answers, minutes);
      if (best) return { ...best, land, minutes };
      for (const place of places) {
        const rating = keptRating(answers[place.id], minutes);
        if (THREAT_ORDER.includes(rating)) rated.push({ place, rating, land, minutes });
      }
    }
    const rank = (one) => THREAT_ORDER.indexOf(one.rating);
    return rated.reduce((best, one) => (!best || rank(one) < rank(best) || (rank(one) === rank(best) && one.place.minLevel < best.place.minLevel) ? one : best), null);
  }

  // The same, asking the lands it needs one by one (a failed one counts as
  // null).
  async function tripPickAsked(character, lands, ask) {
    const got = new Map();
    const known = (land) => (got.has(land) ? got.get(land) : landsDone.get(ask.key(land)));
    for (;;) {
      const pick = tripPick(character, lands, known);
      if (pick !== undefined) return pick;
      const land = lands
        .slice(-3)
        .reverse()
        .find((candidate) => known(candidate) === undefined);
      got.set(land, await askLand(land, ask));
    }
  }

  // The card: the place with its land, levels and threat; „Wyrusz” there
  // for the circles' length with the choices, the potions and the meal kept,
  // and „Powtórz ostatnią”, the last trip again, the same place and length
  // (lastTrip), unless it is the same as „Wyrusz”.
  function tripCard(character, lands) {
    const ask = landAsk(character);
    const body = h('div', { class: 'trip-card-body' });
    const card = h('section', { class: 'card trip-card', 'data-guide': 'trip-card' }, h('p', { class: 'trip-kicker', text: t('Twoja wyprawa · polecane miejsce') }), body);
    const show = (pick) => {
      if (!pick) {
        fill(body, h('p', { class: 'muted trip-note', text: t('Nie udało się sprawdzić zagrożenia. Wybierz miejsce w krainie poniżej.') }));
        return;
      }
      const { place, land, rating, minutes, safe = false } = pick;
      const landHash = `${HOME}/${land.id}`;
      const hash = `${landHash}/${place.id}`;
      const art = landArt(land.id);
      if (art) {
        card.classList.add('trip-card--art');
        card.style.setProperty('--land-art', `url("${art}")`);
      }
      const last = lastTrip(character);
      const lastLand = last && state.content.regions.find((candidate) => candidate.areas.some((one) => one.id === last.areaId));
      const lastPlace = lastLand?.areas.find((one) => one.id === last.areaId);
      const again =
        lastPlace &&
        areaOpen(lastPlace, character) &&
        character.huntDurations.includes(last.minutes) &&
        !(lastPlace === place && last.minutes === minutes);
      fill(
        body,
        h(
          'a',
          { class: 'trip-place', href: hash, 'data-guide': 'trip-place', onClick: (event) => openHistoryViews(event, [landHash, hash], 'walka') },
          h('span', { class: 'area-circle' }, areaArt(place.id)),
          h(
            'span',
            { class: 'trip-text' },
            h('strong', { class: 'trip-name', text: place.name }),
            h('span', { class: 'trip-land', text: land.name }),
            h(
              'span',
              { class: 'trip-chips' },
              chip(t('poz. {min}–{max}', { min: place.minLevel, max: place.maxLevel })),
              chip(t('zagrożenie: {level}', { level: t(THREAT_NAMES[rating]) }), `chip--threat chip--threat-${rating}`),
            ),
          ),
          icon('chevron', { size: 22 }),
        ),
        h(
          'div',
          { class: 'trip-buttons' },
          h('button', {
            type: 'button',
            class: 'button button--system',
            'data-guide': 'trip-start',
            text: t('Wyrusz · {time}', { time: formatMinutes(minutes) }),
            onClick: (event) => withButton(event.currentTarget, () => setOutNow(place.id, minutes)),
          }),
          again &&
            h(
              'button',
              {
                type: 'button',
                class: 'button button--world trip-again',
                onClick: (event) => withButton(event.currentTarget, () => setOutNow(lastPlace.id, last.minutes, last.pact)),
              },
              icon('swap', { size: 18 }),
              h('span', { text: t('Powtórz ostatnią: {area}, {time}', { area: lastPlace.name, time: formatMinutes(last.minutes).replace(/ /g, '\u00a0') }) }),
            ),
        ),
        h('p', {
          class: 'muted trip-note',
          text: safe
            ? t('Polecane to najwyższe miejsce, w którym rzadko przegrasz. Stuknij w nie, żeby wybrać inne opcje.')
            : t('Wszędzie łatwo teraz o porażkę, a tu zagrożenie jest najniższe. Stuknij w miejsce, żeby wybrać krótszą wyprawę.'),
        }),
      );
    };
    const now = tripPick(character, lands, (land) => landsDone.get(ask.key(land)));
    if (now !== undefined) show(now);
    else {
      fill(body, h('p', { class: 'muted trip-note', text: t('Szukam miejsca na Twój poziom…') }));
      tripPickAsked(character, lands, ask).then((pick) => {
        if (card.isConnected) show(pick);
      });
    }
    return card;
  }

  // A start from „Twoja wyprawa” (1575), as "Wyrusz ponownie" on a report
  // sets out: with the echoes of the Przymierze once it is known, or after
  // a question without them (partyEchoes; null: the player stayed), the
  // boxes of "Opcje wyprawy", the potions and the meal kept for the
  // character, and the Trudna or the Piekielna as kept. `pact`: the pick
  // of „Powtórz ostatnią”'s trip in a Przymierze (lastTrip; #359), whose
  // false, "Z towarzyszami", sets out without the echoes again.
  async function setOutNow(areaId, minutes, pact) {
    const character = state.character;
    const echoes = isUnlocked('party') ? await partyEchoes((again) => (!again && Date.now() - partyAskedAt <= PARTY_FRESH_MS && partyAsked) || askParty(), { alone: pact === false }) : [];
    if (!echoes) return;
    const answer = await setOutTrip(echoes.length > 0, () => ({
      areaId,
      minutes,
      avoidRare: avoidRareOn(),
      seekRare: seekRareOn(),
      trackQuests: trackQuestsOn(),
      trackUnknown: trackUnknownOn(),
      ...keptSupplies(character, minutes),
      ...(character.hardHunt && hardHuntOn() && { hard: true }),
      ...(character.hellHunt && hellHuntOn() && { hell: true }),
      ...(typeof pact === 'boolean' && { pact }),
    }));
    if (answer) rememberTrip(areaId, minutes, character, pact);
  }

  // The wanted poster in hand from the Osada's Tablica zleceń (the
  // character's `wanted`, characters.js): its target and where to seek it,
  // a tap away from its place, and once the target has fallen, the way to
  // its bounty on the Tablica (a player's remark, 12.11.2026: „w okienku
  // wypraw fajnie byłoby widzieć, które zlecenie na elitę obecnie mamy
  // wybrane z tablicy zleceń”). On its own place's screen (`here`) it
  // leads nowhere while its target stands.
  function wantedStrip(character, here = false) {
    const poster = character.wanted;
    if (!poster) return null;
    const land = state.content.regions.find((candidate) => candidate.areas.some((place) => place.id === poster.areaId));
    const link = poster.beaten ? '#/osada/board/wanted' : !here && land ? `${HOME}/${land.id}/${poster.areaId}` : null;
    return h(
      link ? 'a' : 'div',
      {
        class: `wanted-strip${poster.beaten ? ' wanted-strip--beaten' : ''}`,
        ...(link && { href: link }),
        ...(link && !poster.beaten && { onClick: (event) => openView(event, link) }),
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

  function regionLink(candidate, character, yours = false) {
    const hash = `${HOME}/${candidate.id}`;
    const open = candidate.areas.filter((place) => areaOpen(place, character)).length;
    const art = landArt(candidate.id);
    const card = h(
      'a',
      {
        class: `card region-card region-link${art ? ' region-card--art' : ''}${yours ? ' region-card--yours' : ''}`,
        href: hash,
        'data-guide': `region-${candidate.id}`,
        onClick: (event) => openView(event, hash),
      },
      h(
        'div',
        { class: 'region-head' },
        h('h2', { class: 'card-title', text: candidate.name }),
        h(
          'span',
          { class: 'region-chips' },
          yours && chip(t('Twój poziom'), 'chip--yours'),
          chip(t('poz. {min}–{max}', { min: candidate.minLevel, max: candidate.maxLevel })),
          candidate.safe && chip(t('bezpieczny'), 'chip--safe'),
          // The banner of the guild that holds the land this week (1200 A).
          bannerChip(candidate.id),
        ),
      ),
      h('p', { class: 'region-trait' }, h('strong', { text: `${candidate.trait.name}. ` }), candidate.trait.description),
      h(
        'p',
        { class: 'region-foot' },
        open > 0
          ? h('span', { text: t('Otwarte miejsca: {open} z {all}', { open, all: candidate.areas.length }) })
          : lockLabel(t('poz. klasy {level}', { level: candidate.areas[0].unlockClassLevel })),
        icon('chevron', { size: 20 }),
      ),
    );
    // The land's scene, dim behind the text (styles.css).
    if (art) card.style.setProperty('--land-art', `url("${art}")`);
    return card;
  }

  // Step two: the inner regions of a region as circles along a path from
  // the camp deep into the land (1584), under the Bestiariusz of the whole
  // land, and at its end the next land. After the introduction each open
  // place's circle has the colour of its threat at the circles' length
  // (1576; ringMinutes), as its card counts it before any tap (landAsk),
  // with a line saying so above them; the highest place of low or moderate
  // threat has the ribbon „Polecane”; under each name stand its marks
  // (placeMarks). The path is gold from the camp to the farther of the last
  // place where the character met a creature and the recommended one, and
  // dashed beyond.
  function regionView(character) {
    const marked = introOver(character);
    const met = new Set(character.met ?? []);
    const wanted = questTargets(character);
    const minutes = ringMinutes(character);
    const tiles = region.areas.map((place) => areaTile(place, character, marked && placeMarks(place, character, met, wanted)));
    const next = nextLand(character);
    for (const [index, element] of [...tiles, next].filter(Boolean).entries()) element.classList.add(index % 2 === 0 ? 'area-path-left' : 'area-path-right');
    const path = h('div', { class: 'area-grid area-path' }, tiles, next);
    // The farthest place where the character met one of its creatures.
    let walked = -1;
    for (const [index, place] of region.areas.entries()) {
      if ((place.dangers ?? []).some((danger) => met.has(danger.monsterId))) walked = index;
    }
    let goldTo = walked;
    const draw = () => drawPath(path, goldTo);
    if (typeof ResizeObserver === 'function') {
      const watch = new ResizeObserver(() => {
        if (!path.isConnected) watch.disconnect();
        else draw();
      });
      watch.observe(path);
    }
    const opened = region.areas.filter((place) => areaOpen(place, character));
    if (marked && opened.length > 0) {
      const ask = landAsk(character);
      const mark = (answers) => {
        if (!answers) return;
        for (const [index, place] of region.areas.entries()) {
          const rating = areaOpen(place, character) ? keptRating(answers[place.id], minutes) : null;
          if (THREAT_ORDER.includes(rating)) tiles[index].classList.add(`area-tile--threat-${rating}`);
        }
        const best = highestSafe(
          opened.filter((place) => answers[place.id]),
          answers,
          minutes,
        );
        if (best) {
          const index = region.areas.indexOf(best.place);
          tiles[index].prepend(h('span', { class: 'area-ribbon', text: t('Polecane') }));
          goldTo = Math.max(walked, index);
          draw();
        }
      };
      const known = landsDone.get(ask.key(region));
      if (known !== undefined) mark(known);
      else
        askLand(region, ask).then((answers) => {
          if (path.isConnected) mark(answers);
        });
    }
    return h(
      'div',
      { class: 'stack' },
      restSkip(character),
      h('p', { class: 'region-description', text: region.description }),
      // Whose banner stands over the land this week, and its bonus for the
      // character's own guild (1200 A).
      bannerLine(region.id),
      h('p', { class: 'region-trait' }, h('strong', { text: `${region.trait.name}. ` }), region.trait.description),
      region.dangers?.length > 0 && bestiaryRow(region, true),
      // The place under the day's Znak dnia, its omen and its bonus (1583).
      signCard(region),
      marked &&
        opened.length > 0 &&
        h(
          'p',
          { class: 'area-legend' },
          h('span', { text: t('Obwódka: zagrożenie przy {time}', { time: formatMinutes(minutes) }) }),
          THREAT_ORDER.map((level) => h('span', { class: 'area-legend-step' }, h('i', { class: `area-legend-dot area-legend-dot--${level}` }), t(THREAT_NAMES[level]))),
        ),
      h('p', { class: 'area-path-start' }, icon('tent', { size: 16 }), h('span', { text: t('Z obozu w głąb krainy') })),
      path,
    );
  }

  // The marks under an open place's name (1576): how many of its creatures
  // are in the Bestiariusz („5/6”, with a tick for all), or „nowe” where the
  // character has met none of them yet (the game keeps no list of the places
  // explored: the creatures met are its record), and „zadanie” where a
  // creature its quests ask for lives.
  function placeMarks(place, character, met, wanted) {
    if (!areaOpen(place, character)) return null;
    const dangers = place.dangers ?? [];
    const known = dangers.filter((danger) => met.has(danger.monsterId)).length;
    const quest = dangers.some((danger) => wanted.has(danger.monsterId));
    const marks = [];
    if (dangers.length > 0 && known === 0) marks.push(h('span', { class: 'area-badge area-badge--new' }, icon('eye', { size: 13 }), t('nowe')));
    else if (dangers.length > 0) {
      const all = known === dangers.length;
      marks.push(
        h(
          'span',
          { class: `area-badge${all ? ' area-badge--done' : ''}`, 'aria-label': t('Bestiariusz: {known} z {all}', { known, all: dangers.length }) },
          icon('book', { size: 13 }),
          `${known}/${dangers.length}`,
          all && icon('check', { size: 12 }),
        ),
      );
    }
    if (quest) marks.push(h('span', { class: 'area-badge area-badge--quest' }, icon('scroll', { size: 13 }), t('zadanie')));
    return marks.length > 0 ? h('span', { class: 'area-badges' }, marks) : null;
  }

  // The next land at the end of the path (1584): in fog with its lock and
  // the class level that opens it while shut, a tap away once open.
  function nextLand(character) {
    const lands = state.content.regions;
    const following = lands[lands.indexOf(region) + 1];
    if (!following) return null;
    const art = landArt(following.id);
    const picture = art && h('img', { class: 'area-art', src: art, alt: '' });
    const name = h('span', { class: 'area-tile-name', text: t('Dalej: {name}', { name: following.name }) });
    if (!following.areas.some((place) => areaOpen(place, character))) {
      const level = following.areas[0].unlockClassLevel;
      return h(
        'div',
        { class: 'area-tile area-next-land area-next-land--shut', role: 'img', 'aria-label': t('{name}: od poziomu klasy {level}', { name: following.name, level }) },
        h('span', { class: 'area-circle' }, picture, h('span', { class: 'area-fog' }, icon('lock', { size: 26 }))),
        name,
        lockLabel(t('poz. klasy {level}', { level })),
      );
    }
    const hash = `${HOME}/${following.id}`;
    return h(
      'a',
      { class: 'area-tile area-next-land', href: hash, onClick: (event) => swapView(event, hash) },
      h('span', { class: 'area-circle' }, picture),
      name,
      h('span', { class: 'area-levels', text: t('poz. {min}–{max}', { min: following.minLevel, max: following.maxLevel }) }),
    );
  }

  // The place the oak's Ślad elity marks today (`oak.mark`, eliteMark on the
  // server), until an exploration there has used it.
  const eliteTrail = (areaId) => state.character.oak?.mark === areaId;

  function areaTile(place, character, marks = null) {
    const circle = h('span', { class: 'area-circle' }, areaArt(place.id));
    // The place under the day's Znak dnia glows (1583), and once open says
    // its bonus under its name.
    const signed = signedArea(region.id, place.id);
    if (!areaOpen(place, character)) {
      circle.append(h('span', { class: 'area-lock' }, icon('lock', { size: 28 })));
      return h(
        'div',
        { class: `area-tile area-tile--locked${signed ? ' area-tile--sign' : ''}`, role: 'img', 'aria-label': t('{name}: od poziomu klasy {level}', { name: place.name, level: place.unlockClassLevel }) },
        circle,
        h('span', { class: 'area-tile-name', text: place.name }),
        lockLabel(t('poz. klasy {level}', { level: place.unlockClassLevel })),
      );
    }
    const hash = `${regionHash}/${place.id}`;
    // The place of the wanted poster in hand, while its target stands.
    const sought = character.wanted && !character.wanted.beaten && character.wanted.areaId === place.id;
    return h(
      'a',
      { class: `area-tile${signed ? ' area-tile--sign' : ''}`, href: hash, 'data-guide': `area-${place.id}`, onClick: (event) => openView(event, hash) },
      circle,
      h('span', { class: 'area-tile-name', text: place.name }),
      h('span', { class: 'area-levels', text: t('poz. {min}–{max}', { min: place.minLevel, max: place.maxLevel }) }),
      marks,
      signed && signChip(),
      sought && h('span', { class: 'area-wanted-tag', text: t('List gończy') }),
      eliteTrail(place.id) && h('span', { class: 'area-wanted-tag area-elite-tag', text: t('Ślad elity') }),
    );
  }

  // Step three: the length, the threat level and the start.
  function areaView(character) {
    const allowed = character.huntDurations;
    const longer = character.huntNext;
    // The slider moves over the allowed lengths (1, 5, 10… minutes). The last
    // length is kept for each inner region (before them: for each region).
    // The narrator sends the first exploration out for the longest time,
    // whatever this browser remembers from an earlier character.
    const first = character.tutorial && !character.tutorial.includes('skip') && character.xp === 0 && character.level === 1;
    let index = first ? allowed.length - 1 : allowed.indexOf(choice[area.id] ?? choice[region.id]);
    if (index === -1) index = Math.max(0, allowed.indexOf(15));
    let minutes = allowed[index];
    shownArea = area.id;
    shownMinutes = minutes;

    // With "Z drużyną" ticked, the line under it says whom the threat
    // counts: the whole party as it would go (gracz (poz. 95), 24.11.2026),
    // or the character alone where the server had no copy to take (the
    // author's 926 B, 13.11.2026, before the party's threat); hidden while
    // the exploration is the character's own.
    const threatAlone = h('p', { class: 'threat-alone', hidden: true });
    // The Warownia's Strażnica: the chances of the length chosen under the
    // threat, and from its 2nd level one of the place's creatures to track
    // (fortress.js in the engine). Not on a Drużyna's trip, whose fights are
    // shared.
    const watchLine = h('p', { class: 'watch-chances', hidden: true });
    // The creatures tracked, one, or two with the oak's Drugi trop.
    let scouted = [];
    let scoutShown = false;
    const scoutBox = h('div', { class: 'hunt-scout', hidden: true });
    const showScout = (scout) => {
      if (scoutShown || !scout || first) return;
      scoutShown = true;
      const most = scout.count ?? 1;
      const pick = (id) => {
        // Another in place of the first one, or with room for two beside it;
        // a second tap lets one go.
        if (id === null) scouted = [];
        else if (scouted.includes(id) && most > 1) scouted = scouted.filter((one) => one !== id);
        else scouted = [...scouted.filter((one) => one !== id), id].slice(-most);
        for (const button of scoutBox.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.id ? scouted.includes(button.dataset.id) : scouted.length === 0));
        showSummary();
      };
      fill(
        scoutBox,
        h('p', { class: 'hunt-scout-title', text: t(most > 1 ? 'Strażnica: 2 tropione stwory, spotkasz je o {share}% częściej' : 'Strażnica: tropiony stwór, spotykany o {share}% częściej', { share: Math.round(scout.share * 100) }) }),
        h(
          'div',
          { class: 'fortress-choices' },
          [{ id: '', name: t('Żaden') }, ...scout.creatures].map((creature) =>
            h('button', { type: 'button', class: 'button button--world button--small', 'data-id': creature.id, 'aria-pressed': creature.id === '', text: creature.name, onClick: () => pick(creature.id || null) }),
          ),
        ),
      );
      scoutBox.hidden = false;
    };
    const percent = (share) => `${Math.round(share * 100)}%`;
    // "Opcje wyprawy" in three rows (1580, 8.12.2026): "Elity i czempiony"
    // (Unikaj, Zwykle, Szukaj), "Trop" (two switches) and "Trudność"
    // (Zwykła, Trudna, Piekielna), each with one sentence on what the
    // choice gives; the rules as before. The first exploration meets
    // neither the elite nor the champion, so it has none of them.
    const odds = { seekRare: 2, questTrack: 0.5, unknownTrack: 0.1, ...state.content.huntOdds };
    const avoiding = () => !first && avoidRareOn();
    const seeking = () => !first && seekRareOn();
    // A row: its title over the choice and the sentence under it.
    const choiceRow = (title, control, note, marks = {}) =>
      h('div', { class: 'hunt-choice', ...marks }, h('p', { class: 'hunt-choice-title', text: title }), control, note);
    // Buttons of which one is pressed, as the Walka's parts; a tap picks
    // one and `pick` does what it means.
    function pressed(choices, picked, pick) {
      const buttons = choices.map((one) =>
        h('button', {
          type: 'button',
          class: 'segmented-option',
          id: one.id,
          'aria-pressed': one.value === picked(),
          text: one.label,
          onClick: () => {
            pick(one.value);
            for (const [at, button] of buttons.entries()) button.setAttribute('aria-pressed', String(choices[at].value === picked()));
          },
        }),
      );
      return h('div', { class: `segmented hunt-choice-options${choices.length === 3 ? ' segmented--three' : ''}`, role: 'group' }, buttons);
    }
    // The elite and the champion: kept away, which lowers the threat, met
    // as usual, or sought rareSeekFactor times as often, which raises it.
    const rarePicked = () => (avoidRareOn() ? 'avoid' : seekRareOn() ? 'seek' : 'plain');
    const rareNote = h('p', { class: 'hunt-choice-note' });
    // A poster in hand for this place: its target comes all the same.
    const wantedHere = () => {
      const poster = options[area.id]?.wanted;
      if (!poster) return null;
      return poster.female ? t('Poszukiwaną z Twojego listu i tak możesz spotkać.') : t('Poszukiwanego z Twojego listu i tak możesz spotkać.');
    };
    const showRare = () => {
      const picked = rarePicked();
      rareNote.textContent =
        picked === 'avoid'
          ? [t('Nie spotkasz elit ani czempionów, a wyprawa robi się łatwiejsza.'), wantedHere()].filter(Boolean).join(' ')
          : picked === 'seek'
            ? t('Spotkasz je {times} razy częściej, ale wyprawa robi się trudniejsza.', { times: decimal(String(odds.seekRare)) })
            : t('Elity i czempiony spotkasz tak często jak zwykle.');
    };
    const rare = pressed(
      [
        { id: 'avoid-rare', value: 'avoid', label: t('Unikaj') },
        { id: 'plain-rare', value: 'plain', label: t('Zwykle') },
        { id: 'seek-rare', value: 'seek', label: t('Szukaj') },
      ],
      rarePicked,
      (picked) => {
        setAvoidRare(picked === 'avoid');
        setSeekRare(picked === 'seek');
        showRare();
        showThreat();
      },
    );
    showRare();
    // "Trop": the creatures its quests still ask for, half as often again
    // (questTrackBonus), and those not in the Bestiariusz yet, a tenth
    // (unknownTrackBonus). Each switch stays as the player set it, and goes
    // grey where nothing here answers it, with the reason under it.
    const tracking = () => !first && trackQuestsOn();
    const tracingUnknown = () => !first && trackUnknownOn();
    const wanted = questTargets(character);
    const met = new Set(character.met ?? []);
    const questsHere = (area.dangers ?? []).some((danger) => wanted.has(danger.monsterId));
    const unknownHere = (area.dangers ?? []).some((danger) => !met.has(danger.monsterId));
    const trackNote = h('p', { class: 'hunt-choice-note' });
    const switchButton = (id, label, on, set, here) => {
      const button = h('button', {
        type: 'button',
        class: 'hunt-switch',
        id,
        disabled: !here,
        'aria-pressed': here && on(),
        text: label,
        onClick: () => {
          set(!on());
          button.setAttribute('aria-pressed', String(on()));
          showTrack();
          showSummary();
        },
      });
      return button;
    };
    const questsSwitch = switchButton('track-quests', t('Stwory z zadań'), trackQuestsOn, setTrackQuests, questsHere);
    const unknownSwitch = switchButton('track-unknown', t('Nieznane stwory'), trackUnknownOn, setTrackUnknown, unknownHere);
    // The switches that work here, for the sentence and the folded bar.
    const questsTraced = () => tracking() && questsHere;
    const unknownTraced = () => tracingUnknown() && unknownHere;
    function showTrack() {
      const quests = Math.round(odds.questTrack * 100);
      const unknown = Math.round(odds.unknownTrack * 100);
      trackNote.textContent = [
        questsTraced() && unknownTraced()
          ? t('Stwory z zadań spotkasz o {quests}% częściej, a nieznane o {unknown}% częściej.', { quests, unknown })
          : questsTraced()
            ? t('Stwory z Twoich zadań spotkasz o {share}% częściej.', { share: quests })
            : unknownTraced()
              ? t('Stwory, których nie ma jeszcze w Bestiariuszu, spotkasz o {share}% częściej.', { share: unknown })
              : t('Bez tropu spotkasz stwory tego miejsca jak zwykle.'),
        !questsHere && t('Żaden stwór z Twoich zadań nie żyje w tym miejscu.'),
        !unknownHere && t('Wszystkie stwory z tego miejsca są już w Bestiariuszu.'),
      ]
        .filter(Boolean)
        .join(' ');
    }
    showTrack();
    // "Trudność": the Trudna wyprawa (629 A), from the level the server
    // opens it at, stronger creatures for more XP and gold, and the
    // Piekielna (the author, 19.11.2026: „2 razy trudniejsza niz Trudna
    // wyprawa 1,5x lepszy drop”), on "Wyrusz" alone or with the Drużyna
    // (the author, 19.11.2026: „Trudne i Piekielne wyprawy zrób tak by
    // można je bylo robić z drużyną”), not on a Szybkie or a Błyskawiczne
    // polowanie.
    const hardRules = !first && character.hardHunt;
    const hellRules = !first && character.hellHunt;
    const hardOn = () => Boolean(hardRules) && hardHuntOn();
    const hellOn = () => Boolean(hellRules) && hellHuntOn();
    const times = (value) => `×${decimal(String(value))}`;
    const hardPicked = () => (hellOn() ? 'hell' : hardOn() ? 'hard' : 'plain');
    const hardNote = h('p', { class: 'hunt-choice-note' });
    const showHard = () => {
      const picked = hardPicked();
      hardNote.textContent =
        picked === 'hell'
          ? t('Stwory: obrażenia {damage}, HP {hp}. Nagroda: +{xp}% XP, +{gold}% złota i {drop} raza więcej przedmiotów i materiałów. Nie na Szybkim i Błyskawicznym polowaniu.', {
              damage: times(hellRules.damage),
              hp: times(hellRules.hp),
              xp: Math.round(hellRules.xp * 100),
              gold: Math.round(hellRules.gold * 100),
              drop: decimal(String(1 + hellRules.drop)),
            })
          : picked === 'hard'
            ? t('Stwory: obrażenia {damage}, HP {hp}. Nagroda: +{xp}% XP i +{gold}% złota. Nie na Szybkim i Błyskawicznym polowaniu.', {
                damage: times(hardRules.damage),
                hp: times(hardRules.hp),
                xp: Math.round(hardRules.xp * 100),
                gold: Math.round(hardRules.gold * 100),
              })
            : t('Stwory i nagrody jak zwykle.');
    };
    const challenge =
      hardRules &&
      pressed(
        [
          { id: 'plain-hunt', value: 'plain', label: t('Zwykła') },
          { id: 'hard-hunt', value: 'hard', label: t('Trudna') },
          ...(hellRules ? [{ id: 'hell-hunt', value: 'hell', label: t('Piekielna') }] : []),
        ],
        hardPicked,
        (picked) => {
          setHardHunt(picked === 'hard');
          setHellHunt(picked === 'hell');
          showHard();
          loadOptions();
          showThreat();
        },
      );
    if (hardRules) showHard();
    // The rows of the exploration; they go into "Opcje wyprawy" below. The
    // narrator opens it and points at "Trudność" (narrator.js).
    const choices =
      !first &&
      h(
        'div',
        { class: 'hunt-options-boxes hunt-choices' },
        choiceRow(t('Elity i czempiony'), rare, rareNote),
        choiceRow(t('Trop'), h('div', { class: 'hunt-switches' }, questsSwitch, unknownSwitch), trackNote),
        challenge && choiceRow(t('Trudność'), challenge, hardNote, { 'data-guide': 'hard-hunt' }),
      );
    // Potions to take along, once the character carries some that work in
    // fights, and a dish of the Spiżarnia to eat as it sets out (cooking.js),
    // in place of the meal at work once asked (hunt-supplies.js); not on the
    // narrator's first exploration. A change of the potions asks for the
    // threat again.
    ({ potions, meal } = first
      ? { potions: null, meal: null }
      : supplyPickers(
          character,
          () => {
            loadOptions();
            showThreat?.();
          },
          picks,
        ));
    // The threat of the length chosen as a gauge (1579, 8.12.2026): four
    // steps with a marker by the chance of a faint, the chance itself with
    // what a faint costs, and advice: how much longer the exploration may
    // go while the threat stays low, or at what length a threat too high
    // comes down, with the highest place of the land that is safer at this
    // length (loadLand).
    const fresh = (known) =>
      Boolean(known) && known.build === buildKey(state.character) && known.healing === healingQuery() && known.hard === hardQuery() && known.party === partyKey();
    const ratingsOf = (known) => (avoiding() ? known.threatAvoiding : seeking() ? (known.threatSeeking ?? known.threat) : known.threat);
    const faintsOf = (known) => (avoiding() ? known.faintAvoiding : seeking() ? (known.faintSeeking ?? known.faint) : known.faint);
    const limits = state.content.threatLimits ?? [0.05, 0.2, 0.5];
    const levelOf = (chance) => THREAT_ORDER[limits.findIndex((limit) => chance < limit)] ?? THREAT_ORDER.at(-1);
    const percentOf = (chance) => Math.min(99, Math.max(1, Math.round((chance ?? 0) * 100)));
    // The chance itself, not its step ("niskie" goes up to 5%). Kept in one
    // line, "ok." with its number.
    const under = (chance) => (chance ?? 0) < 0.01;
    const faintText = (chance) => (under(chance) ? t('poniżej 1%') : t('ok. {percent}%', { percent: percentOf(chance) })).replaceAll(' ', '\u00a0');
    // The marker within its level's step, by where the chance lies between
    // the step's limits.
    function markerAt(level, chance) {
      const step = THREAT_ORDER.indexOf(level);
      const from = step === 0 ? 0 : limits[step - 1];
      const to = limits[step] ?? 1;
      const share = chance === undefined ? 0.5 : Math.min(1, Math.max(0, (chance - from) / (to - from)));
      return (step + 0.12 + 0.76 * share) * 25;
    }
    function adviceFor(known, ratings, faints) {
      const level = ratings[minutes];
      if (level === 'low') {
        let longest = index;
        while (longest + 1 < allowed.length && ratings[allowed[longest + 1]] === 'low') longest += 1;
        return longest > index ? { good: true, text: t('Możesz śmiało iść nawet na {time}: zagrożenie zostaje niskie.', { time: formatMinutes(allowed[longest]) }) } : null;
      }
      if (level !== 'high' && level !== 'very-high') return null;
      // Where only the elite or the champion is too strong, it says so.
      const calm = calmer(known, level);
      const lead =
        level === 'high'
          ? t('Spore ryzyko.')
          : calm && ['low', 'moderate'].includes(calm.level)
            ? known.foe === 'champion'
              ? t('Czempion jest na razie za silny.')
              : t('Elita jest na razie za silna.')
            : t('Za trudne na teraz.');
      for (let shorter = index - 1; shorter >= 0; shorter -= 1) {
        const at = allowed[shorter];
        if (ratings[at] !== 'low' && ratings[at] !== 'moderate') continue;
        const values = { time: formatMinutes(at), percent: percentOf(faints?.[at]), level: t(THREAT_NAMES[ratings[at]]) };
        return { good: false, text: `${lead} ${under(faints?.[at]) ? t('Przy {time} szansa porażki spada poniżej 1% ({level}).', values) : t('Przy {time} szansa porażki spada do ok. {percent}% ({level}).', values)}` };
      }
      const shortest = ratings[allowed[0]] ?? level;
      return { good: false, text: `${lead} ${t('Nawet przy {time} zagrożenie zostaje {level}.', { time: formatMinutes(allowed[0]), level: t(THREAT_NAMES[shortest]) })}` };
    }
    // The highest other open place of the land whose threat at this length
    // is low, or else moderate, among those the server answered for.
    function saferPlace() {
      const others = region.areas.filter((other) => other.id !== area.id && areaOpen(other, state.character)).sort((one, two) => two.minLevel - one.minLevel);
      for (const level of ['low', 'moderate']) {
        const found = others.find((other) => fresh(options[other.id]) && ratingsOf(options[other.id])?.[minutes] === level);
        if (found) return { place: found, level };
      }
      return null;
    }
    const gaugeTitle = h('span', { class: 'threat-gauge-title' });
    const gaugeLevel = h('strong', {});
    const gaugeSteps = THREAT_ORDER.map(() => h('i', {}));
    const gaugeMarker = h('span', { class: 'threat-gauge-marker', hidden: true });
    const chanceLine = h('p', { class: 'threat-gauge-chance', hidden: true });
    // Of what the chance is, whole sentences (22.12.2026; the author: „Po
    // prostu powinno liczyć zawsze jakbyś spotkał elitę lub czempiona
    // (silniejszego)”): of an exploration that meets the elite or the
    // champion, or with them avoided of one without them; in a place without
    // either, or a safe one, of any. The simplified mode without what a
    // defeat takes (#299).
    const chanceSentence = (known) => {
      if (avoiding()) return 'Szansa porażki bez elit i czempionów: {chance}.';
      if (known.foe === 'champion') return 'Szansa porażki, gdy trafisz na czempiona: {chance}.';
      if (known.foe === 'elite') return 'Szansa porażki, gdy trafisz na elitę: {chance}.';
      return 'Szansa porażki: {chance}.';
    };
    // The same beside the threat's level on the condensed screen; with a
    // poster in hand for the place its target, met whatever is avoided.
    const chanceShort = (known) => {
      if (known.wanted) return known.wanted.female ? 'z poszukiwaną {chance}' : 'z poszukiwanym {chance}';
      return avoiding() || !known.foe ? 'porażka {chance}' : known.foe === 'champion' ? 'z czempionem {chance}' : 'z elitą {chance}';
    };
    // The poster in hand for this place: that its target is counted, and the
    // chance without it where that is another step of the gauge or at least
    // ten points less, as for "Unikaj" (calmer).
    const wantedLine = h('p', { class: 'threat-gauge-wanted', hidden: true });
    const showWanted = (known, chance) => {
      const poster = known?.wanted;
      wantedLine.hidden = !poster;
      if (!poster) return;
      const without = (avoiding() ? poster.faintAvoiding : seeking() ? poster.faintSeeking : poster.faint)?.[minutes] ?? chance;
      const other = levelOf(without) !== levelOf(chance) || chance - without >= 0.1;
      const values = { name: poster.name, chance: faintText(without) };
      wantedLine.textContent = other
        ? poster.female
          ? t('Liczymy też poszukiwaną z Twojego listu: {name}. Bez niej {chance}.', values)
          : t('Liczymy też poszukiwanego z Twojego listu: {name}. Bez niego {chance}.', values)
        : poster.female
          ? t('Liczymy też poszukiwaną z Twojego listu: {name}.', values)
          : t('Liczymy też poszukiwanego z Twojego listu: {name}.', values);
    };
    // What "Unikaj" brings the chance down to, where that is another step of
    // the gauge or at least ten points less (the steps are wide: 47% and 25%
    // are both "wysokie"), so „bardzo wysokie” because of the elite alone does
    // not read as „do not go” ({ level, chance }, or null); a tap leads to
    // the choice.
    const calmer = (known, threat) => {
      if (!known?.foe || avoiding() || !threat) return null;
      const chance = known.faintAvoiding?.[minutes];
      if (chance === undefined) return null;
      const lower = THREAT_ORDER.indexOf(levelOf(chance)) < THREAT_ORDER.indexOf(threat);
      if (!lower && (faintsOf(known)?.[minutes] ?? 0) - chance < 0.1) return null;
      return { level: levelOf(chance), chance: faintText(chance) };
    };
    const toAvoid = () => {
      const show = () => {
        if (openOptions) openOptions();
        else {
          const fold = rare.closest('.hunt-options')?.querySelector('.hunt-options-toggle');
          if (fold?.getAttribute('aria-expanded') === 'false') fold.click();
        }
        rare.scrollIntoView?.({ block: 'center' });
      };
      // From the threat's own window: once it has closed.
      if (!gauge.closest('dialog')) return show();
      afterSheet(show);
      closeSheet();
    };
    // Opens the condensed screen's "Opcje wyprawy" (compactPage below).
    let openOptions = null;
    const avoidLink = h('button', { type: 'button', class: 'quiet-button threat-avoid', onClick: toAvoid });
    const adviceLine = h('p', { class: 'threat-gauge-advice', hidden: true });
    let safer = null;
    const saferLink = h('a', {
      class: 'threat-safer',
      hidden: true,
      onClick: (event) => {
        if (!safer) return;
        // The safer place opens at the length chosen here, its threat at
        // once, in place of this one: "Powrót" leads to the land.
        choice[safer.place.id] = minutes;
        saveChoice(choice);
        handedOptions = { [safer.place.id]: options[safer.place.id] };
        swapView(event, `${HOME}/${region.id}/${safer.place.id}`);
      },
    });
    const gauge = h(
      'section',
      { class: 'threat-gauge', 'aria-label': t('Zagrożenie') },
      h('p', { class: 'threat-gauge-head' }, gaugeTitle, gaugeLevel),
      h('div', { class: 'threat-gauge-bar', 'aria-hidden': 'true' }, gaugeSteps, gaugeMarker),
      h(
        'div',
        { class: 'threat-gauge-scale', 'aria-hidden': 'true' },
        THREAT_ORDER.map((level) => h('span', { text: t(THREAT_NAMES[level]) })),
      ),
      chanceLine,
      wantedLine,
      adviceLine,
      saferLink,
    );
    // „Co przyniesie wyprawa” (1578, 8.12.2026; ../hunt-yield.js): under
    // the threat, what the length chosen brings on average with the choices
    // that change the rewards (the elite and the champion, the Trudna or the
    // Piekielna, the meal, the potions that carry it to its end); not on the
    // narrator's first exploration.
    // What the condensed screen's squares say (compactPlace below), kept
    // right by every change.
    let compact = null;
    let brings = null;
    const haul = first
      ? null
      : yieldBox({
          told: (found) => {
            brings = found;
            compact?.();
          },
        });
    const yieldQuery = () => {
      const dish = meal?.chosen();
      return `${avoiding() ? '&avoid=1' : seeking() ? '&seek=1' : ''}${hardQuery()}${healingQuery()}${dish ? `&meal=${encodeURIComponent(dish)}&portions=${meal.portions()}` : ''}${meal?.side?.() ? `&side=${encodeURIComponent(meal.side())}` : ''}`;
    };
    showThreat = () => {
      const known = options[area.id];
      const ratings = fresh(known) ? ratingsOf(known) : undefined;
      const faints = ratings ? faintsOf(known) : undefined;
      const threat = ratings?.[minutes];
      gauge.className = `threat-gauge threat--${threat ?? 'unknown'}`;
      gaugeTitle.textContent = t('Zagrożenie przy {time}', { time: formatMinutes(minutes) });
      gaugeLevel.textContent = threat ? t(THREAT_NAMES[threat]) : '…';
      for (const [step, element] of gaugeSteps.entries()) {
        element.className = `threat-gauge-step threat-gauge-step--${THREAT_ORDER[step]}${THREAT_ORDER[step] === threat ? ' threat-gauge-step--on' : ''}`;
      }
      gaugeMarker.hidden = !threat;
      if (threat) gaugeMarker.style.setProperty('left', `${markerAt(threat, faints?.[minutes]).toFixed(1)}%`);
      chanceLine.hidden = !threat;
      if (threat) {
        const sentence = boldIn(chanceSentence(known), { chance: faintText(faints?.[minutes]) }, 'chance');
        const calm = calmer(known, threat);
        fill(
          chanceLine,
          calm
            ? h('button', { type: 'button', class: 'threat-gauge-both', onClick: toAvoid }, h('span', {}, ...sentence, ' ', ...boldIn('Z „Unikaj elit i czempionów”: {chance}.', { chance: calm.chance }, 'chance')), icon('chevron', { size: 18 }))
            : h('span', {}, ...sentence),
          simpleMode() ? null : ' ',
          simpleMode()
            ? null
            : h('span', {
                text: state.character.oak?.kept
                  ? t('Po porażce zostaje Ci ćwierć łupów z tej wyprawy, ale tracisz część doświadczenia.')
                  : t('Po porażce wracasz bez łupów z tej wyprawy i tracisz część doświadczenia.'),
              }),
        );
      }
      showWanted(threat ? known : null, faints?.[minutes]);
      showRare();
      const advice = threat ? adviceFor(known, ratings, faints) : null;
      adviceLine.hidden = !advice;
      if (advice) {
        adviceLine.className = `threat-gauge-advice${advice.good ? '' : ' threat-gauge-advice--bad'}`;
        fill(adviceLine, icon(advice.good ? 'check' : 'eye', { size: 18 }), h('span', { text: advice.text }));
      }
      const tooHigh = !first && (threat === 'high' || threat === 'very-high');
      safer = tooHigh ? saferPlace() : null;
      if (tooHigh && !safer) loadLand();
      saferLink.hidden = !safer;
      if (safer) {
        saferLink.setAttribute('href', `${HOME}/${region.id}/${safer.place.id}`);
        fill(
          saferLink,
          h('span', { class: 'threat-safer-art' }, areaArt(safer.place.id)),
          h('span', { text: compactPages() ? t('Bezpieczniej: {place}', { place: safer.place.name }) : t('Bezpieczniej: {place}, zagrożenie {level}', { place: safer.place.name, level: t(THREAT_NAMES[safer.level]) }) }),
        );
      }
      threatAlone.hidden = !partyKey() || !ratings;
      threatAlone.textContent = known?.partyCounted ? t('Zagrożenie liczone z echami sprzymierzeńców.') : t('Zagrożenie liczone dla Ciebie samego.');
      const chances = !first && known ? (seeking() ? known.chancesSeeking : known.chances)?.[minutes] : null;
      watchLine.hidden = !chances;
      if (chances) {
        watchLine.textContent = t('Strażnica: {chances}.', {
          chances: [
            !avoiding() && t('elita {chance}', { chance: percent(chances.elite) }),
            !avoiding() && chances.champion > 0 && t('czempion {chance}', { chance: percent(chances.champion) }),
            t('zdarzenie {chance}', { chance: percent(chances.event) }),
          ]
            .filter(Boolean)
            .join(', '),
        });
      }
      showScout(known?.scout);
      showSummary();
      haul?.show({ place: area, minutes, query: yieldQuery(), build: buildKey(state.character) });
      compact?.();
    };
    // The folded "Opcje wyprawy" tells the length, the potions taken and
    // how many choices differ from the usual: the switches only where they
    // work.
    const summary = h('span', { class: 'hunt-options-summary' });
    function showSummary() {
      const taken = Object.values(potions?.taken() ?? {}).reduce((sum, count) => sum + count, 0);
      const ticked = [avoiding(), seeking(), questsTraced(), unknownTraced(), scouted.length > 0, hardOn(), hellOn()].filter(Boolean).length;
      summary.textContent = [
        formatMinutes(minutes),
        taken > 0 && countOf(taken, 'mikstura', 'mikstury', 'mikstur'),
        ticked > 0 && countOf(ticked, 'opcja', 'opcje', 'opcji'),
      ]
        .filter(Boolean)
        .join(' · ');
      compact?.();
    }

    // A slider with buttons for one step at a time, and the length's name.
    const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
    const kind = h('span', { class: 'duration-kind' });
    // With the Stajnia's mount the wait is shorter than the length (327 A),
    // on a Drużyna's trip too since 1.12.2026: the character's own mount.
    // Beside it, or alone without one, the clock time the trip would end at
    // if it set out now (a player's idea, 16.12.2026, #395: „o której
    // dokładnie skończy się wyprawa”), by the device's own clock and
    // calendar, „jutro” on the next day; it follows the clock while the
    // screen stays open.
    const riding = h('p', { class: `duration-lock duration-end${character.mount ? ' duration-mount' : ''}` });
    const showRide = (now = serverNow()) => {
      const end = new Date(now + tripWait(minutes, character));
      const time = timeFormat.format(end);
      const moment = end.toDateString() === new Date(now).toDateString() ? t('o {time}', { time }) : t('jutro o {time}', { time });
      const ride = stableNote(minutes, character);
      const text = ride ? t('{ride} · koniec {moment}', { ride, moment }) : t('Koniec wyprawy {moment}', { moment });
      if (riding.textContent !== text) riding.textContent = text;
    };
    // Gone with the place's screen: tick lets it go.
    endClock = (now) => (riding.isConnected ? showRide(now) : (endClock = null));
    const slider = h('input', {
      type: 'range',
      class: 'duration-slider',
      'data-guide': 'duration',
      min: 0,
      max: allowed.length - 1,
      step: 1,
      value: index,
      'aria-label': t('Czas wyprawy: {area}', { area: area.name }),
      onInput: () => set(Number(slider.value)),
      onChange: () => remember(),
    });
    const stepButton = (sign, label) =>
      h('button', {
        type: 'button',
        class: 'button button--world duration-step',
        'aria-label': label,
        text: sign < 0 ? '−' : '+',
        onClick: () => {
          set(index + sign);
          remember();
        },
      });
    const less = stepButton(-1, t('Krócej'));
    const more = stepButton(1, t('Dłużej'));
    const remember = () => {
      choice[area.id] = minutes;
      saveChoice(choice);
    };
    function set(next) {
      index = Math.min(allowed.length - 1, Math.max(0, next));
      minutes = allowed[index];
      shownMinutes = minutes;
      slider.value = String(index);
      slider.setAttribute('aria-valuetext', `${formatMinutes(minutes)}, ${lengthName(minutes)}`);
      slider.style.setProperty('--fill', `${(index / Math.max(1, allowed.length - 1)) * 100}%`);
      value.textContent = formatMinutes(minutes);
      kind.textContent = lengthName(minutes);
      showRide();
      less.disabled = index === 0;
      more.disabled = index === allowed.length - 1;
      potions?.update(minutes);
      showThreat();
      startLabel();
    }
    // "Wyrusz" with the length chosen, as it stays in sight (312 A).
    let start = null;
    const startLabel = () => {
      if (start) start.textContent = t('Wyrusz · {time}', { time: formatMinutes(minutes) });
    };
    set(index);

    const durations = h(
      'div',
      { class: 'duration-picker' },
      h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, t('Czas wyprawy'), kind), value),
      h('div', { class: 'duration-row' }, less, slider, more),
      h(
        'p',
        { class: 'duration-scale', 'aria-hidden': 'true' },
        h('span', { text: formatMinutes(allowed[0]) }),
        h('span', { text: formatMinutes(allowed.at(-1)) }),
      ),
      riding,
      longer && h('p', { class: 'duration-lock', text: t('Dłuższe wyprawy, do {time}, od poziomu {level}.', { time: formatMinutes(longer.minutes), level: longer.level }) }),
    );

    // A member of a Drużyna takes the copies of the others along (1.12.2026,
    // parties.js): the box comes once the party is known, ticked. Not on the
    // narrator's first exploration: there the box is null, never false,
    // since "Wyrusz" asks it for along() (since 0.0.71 a false here threw
    // "party?.along is not a function" and the introduction stopped at its
    // first exploration; the author's video).
    const party = first
      ? null
      : partyChoice(() => {
          // The threat of the trip as it would go now: the party's, or the
          // character's own.
          loadOptions();
          showThreat?.();
        });
    start = h('button', {
      type: 'button',
      class: 'button button--system',
      'data-guide': 'start',
      text: t('Wyrusz'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          remember();
          // The echoes of the Przymierze, once it is known, or a question
          // before the trip goes without them (partyChoice, partyEchoes in
          // ./party.js); null: the player stayed.
          const echoes = party ? await party.along() : [];
          if (!echoes) return;
          // With the toast of the echoes that went, as the server says: a
          // member's class level may have changed meanwhile (setOutTrip).
          const answer = await setOutTrip(echoes.length > 0, (along) => ({
            areaId: area.id,
            minutes,
            avoidRare: avoiding(),
            seekRare: seeking(),
            trackQuests: tracking(),
            trackUnknown: tracingUnknown(),
            // The potions and the meal, as "Wyrusz ponownie" sends them too
            // (hunt-supplies.js): the character's own, also with the
            // Drużyna, whose copies take none (1.12.2026).
            ...suppliesSent({ potions, meal }),
            ...(scouted.length > 0 && !along && { scout: scouted[0], ...(scouted[1] && { scoutAlso: scouted[1] }) }),
            // The Trudna or the Piekielna, alone or with the Drużyna
            // (parties.js).
            ...(hardOn() && { hard: true }),
            ...(hellOn() && { hell: true }),
            // In a Przymierze the player's pick, "Z przymierzem" or "Z
            // towarzyszami", which "Wyrusz ponownie" on the report and
            // „Powtórz ostatnią” keep (#359).
            ...(partyIn && { pact: partyTicked }),
          }));
          if (!answer) return;
          // For „Powtórz ostatnią” in „Twoja wyprawa” (1575).
          rememberTrip(area.id, minutes, character, partyIn ? partyTicked : undefined);
          leaveView(HOME, 2);
        }),
    });
    startLabel();

    // Szybkie Polowanie and Błyskawiczne polowanie: the same choices as
    // "Wyrusz", their own lengths and the report at once, a few times a day
    // and a few times every 12 hours (hunts.js). With the echoes of the
    // Przymierze as "Wyrusz" takes them (the author, 4.12.2026: „Powinny
    // byc szybkie/blyskawiczne ze sprzymierzeńcami”): by default, without
    // them by the player's choice or after a question (partyEchoes).
    const quick =
      character.quickHunts &&
      quickHuntBox(
        character.quickHunts,
        (along) => ({
          areaId: area.id,
          avoidRare: avoiding(),
          seekRare: seeking(),
          trackQuests: tracking(),
          trackUnknown: tracingUnknown(),
          ...suppliesSent({ potions, meal }),
          ...(scouted.length > 0 && !along && { scout: scouted[0], ...(scouted[1] && { scoutAlso: scouted[1] }) }),
          ...(partyIn && { pact: partyTicked }),
          ...(along && { along: true }),
        }),
        () => (party ? party.along() : Promise.resolve([])),
      );

    const levelNote =
      character.level < area.minLevel
        ? h('p', { class: 'region-warning', text: t('Przeciwnicy mają tu poziom {min}–{max}, wyżej niż Twoja postać.', { min: area.minLevel, max: area.maxLevel }) })
        : character.level > area.maxLevel + (state.content.easyAbove ?? 3)
          ? h('p', { class: 'region-warning', text: t('To miejsce jest już dla Ciebie za łatwe: dostaniesz mało doświadczenia.') })
          : null;

    if (compactPages()) return compactPlace();

    // The same parts condensed (explore-compact.js): the picture, the threat
    // in one line, the length and "Wyrusz", the rest in the windows of the
    // squares, each square with what it holds now.
    function compactPlace() {
      const page = placePage({
        area,
        first,
        stale: render,
        marks: [t('poz. {min}–{max}', { min: area.minLevel, max: area.maxLevel }), signedArea(region.id, area.id) && signChipText(), eliteTrail(area.id) && t('Ślad elity')],
        openCreatures: () =>
          dangersSheet(area, false, h('div', { class: 'ex-window' }, h('p', { class: 'region-description', text: area.description }), chestButton(area))),
        poster: character.wanted?.areaId === area.id && wantedStrip(character, true),
        gauge,
        threatAlone,
        watchLine,
        notes: [levelNote, area.companionsAdvice && h('p', { class: 'region-warning', text: area.companionsAdvice })],
        less,
        slider,
        more,
        kind,
        value,
        riding,
        longer: longer && h('p', { class: 'duration-lock', text: t('Dłuższe wyprawy, do {time}, od poziomu {level}.', { time: formatMinutes(longer.minutes), level: longer.level }) }),
        bonuses: bonusList(character),
        potions: potions?.element,
        meal: meal?.element,
        choices,
        scoutBox,
        party: party?.element,
        haul: haul?.element,
        start,
        quick,
      });
      const dangers = area.dangers ?? [];
      const known = dangers.filter((danger) => met.has(danger.monsterId)).length;
      openOptions = page.openOptions;
      // Under the length: the way to a lower chance, "Unikaj" where that is
      // low or moderate, else a safer place; or that this one is too easy.
      const hintOf = (answer, threat) => {
        const calm = calmer(answer, threat);
        if (calm && (['low', 'moderate'].includes(calm.level) || !safer)) {
          avoidLink.textContent = t('Z „Unikaj elit i czempionów”: {chance}', { chance: calm.chance });
          return avoidLink;
        }
        if (safer) return saferLink;
        return threat === 'low' && character.level > area.maxLevel + (state.content.easyAbove ?? 3) ? t('Za łatwe miejsce: mało doświadczenia') : null;
      };
      compact = () => {
        const answer = options[area.id];
        const threat = fresh(answer) ? ratingsOf(answer)?.[minutes] : undefined;
        const chosen =
          Object.values(potions?.taken() ?? {}).filter((count) => count > 0).length +
          [Boolean(meal?.chosen()), avoiding(), seeking(), questsTraced(), unknownTraced(), scouted.length > 0, hardOn(), hellOn()].filter(Boolean).length;
        page.show({
          threat,
          threatName: threat ? t(THREAT_NAMES[threat]) : '…',
          chance: threat ? t(chanceShort(answer), { chance: faintText(faintsOf(answer)?.[minutes]) }) : '',
          hint: hintOf(answer, threat),
          time: formatMinutes(minutes),
          options: chosen > 0 ? t('wybrane: {count}', { count: chosen }) : '',
          party: partyIn ? (partyGoers ? countOf(partyGoers.length, 'echo', 'echa', 'ech') : t('bez ech')) : '',
          loot: brings ? `${formatCompact(brings.xp >= 1e4 && brings.xp < 1e6 ? Math.round(brings.xp / 1000) * 1000 : brings.xp)}${partyIn ? '' : ' XP'}` : '',
          creatures: `${known}/${dangers.length}`,
          chest: dangers.length > 0 && known === dangers.length && !(character.bestiary ?? []).includes(area.id),
          quick: character.quickHunts ? t('{known} z {all}', { known: character.quickHunts.left + (character.quickHunts.flash?.left ?? 0), all: character.quickHunts.count + (character.quickHunts.flash?.count ?? 0) }) : '',
        });
      };
      compact();
      return h('div', { class: 'stack' }, compactRest(character), page.element);
    }

    return h(
      'div',
      { class: 'stack' },
      restSkip(character),
      h(
        'article',
        { class: 'card area-card', 'aria-label': area.name },
        h(
          'div',
          { class: 'area-hero' },
          h('span', { class: 'area-circle area-circle--large' }, areaArt(area.id)),
          h(
            'span',
            { class: 'region-chips' },
            chip(t('poz. {min}–{max}', { min: area.minLevel, max: area.maxLevel })),
            region.safe && chip(t('bezpieczny'), 'chip--safe'),
            // The day's Znak dnia over the place (1583).
            signedArea(region.id, area.id) && chip(signChipText(), 'chip--sign'),
            eliteTrail(area.id) && chip(t('Ślad elity: dziś łatwiej o elitę albo czempiona'), 'chip--elite'),
          ),
        ),
        h('p', { class: 'region-description', text: area.description }),
        area.dangers?.length > 0 && bestiaryRow(area),
        character.wanted?.areaId === area.id && wantedStrip(character, true),
        levelNote,
        // From the strong inner regions on (content.js, 438.2 A).
        area.companionsAdvice && h('p', { class: 'region-warning', text: area.companionsAdvice }),
        // The bonuses that will work on this exploration, before it is set
        // up (the author: "powinny byc bonusy przed wyprawą napisane").
        bonusList(character),
        // Everything the exploration is set up with in one frame, above the
        // threat it changes and "Wyrusz" (the author: not scattered over the
        // card). The narrator's first exploration has only its length.
        first ? durations : huntOptions(summary, [durations, potions?.element, meal?.element, choices, scoutBox]),
        gauge,
        threatAlone,
        watchLine,
        haul?.element,
        party?.element,
        // Held in sight above the tabs while the card goes on below (the
        // author: 312 A); the narrator's first exploration keeps it plain.
        first ? start : h('div', { class: 'start-bar' }, start),
        quick,
      ),
    );
  }

  // The box "Z drużyną" over "Wyrusz" for a member of a Drużyna of two or
  // more: since 1.12.2026 every member sets out with the copies of the
  // others (parties.js), and along() gives the names of those that go while
  // it is ticked, [] to set out without them, or null when the player stayed
  // at the question before a trip without them (partyEchoes in ./party.js).
  // Under it each other member, with whether its copy goes or why not (its
  // class level too far: ./party.js copyShort), and what the member does
  // now (../party-doing.js; the author, 25.11.2026: „powinno być widoczne co
  // robi dany gracz z drużyny”). `told` hears every change of who goes, for
  // the threat. The box is asked again now and then (partyAskedAt), and
  // drawn again only when what it says changed, so it does not jump under
  // the finger.
  function partyChoice(told) {
    const element = h('div', { class: 'party-choice', hidden: true });
    let copies = [];
    let said = null;
    // Who the trip takes for the threat (partyGoers).
    const goers = () => {
      partyGoers = partyTicked && copies.length > 0 ? [...copies] : null;
      told();
    };
    const show = ({ party, ownCompanions = [] }) => {
      // A box of a view drawn over since is left as it is.
      if (!element.isConnected) return;
      partyIn = Boolean(party && party.members.length > 1);
      copies = partyCopies(party);
      // The companions who go on the character's own explorations in a
      // Drużyna too (hunts.js companionsGoing; players and the author,
      // 18.11.2026: „z drużyną/z towarzyszami”), named.
      const mates = ownCompanions.length > 0 ? listNames(ownCompanions) : null;
      if (!partyIn) {
        if (said !== null) {
          said = null;
          partyGoers = null;
          told();
        }
        element.hidden = true;
        return;
      }
      const at = serverNow();
      const rows = party.members
        .filter((member) => !member.own)
        .map((member) => ({ name: member.name, goes: Boolean(member.copy?.goes), state: member.copy ? copyShort(member.copy) : '', doing: doingText(member, at, { place: false }) }));
      const now = JSON.stringify([rows, mates]);
      if (now === said) return;
      said = now;
      const list = h(
        'ul',
        { class: 'party-copies' },
        rows.map((row) =>
          h(
            'li',
            { class: `party-copies-row${row.goes ? '' : ' party-copies-row--stays'}` },
            h('strong', { class: 'party-copies-name', text: row.name }),
            h('span', { class: 'party-copies-state', text: row.state }),
            h('span', { class: 'party-copies-doing', text: row.doing }),
          ),
        ),
      );
      if (copies.length === 0) {
        goers();
        fill(element, h('p', { class: 'muted', text: t('Z przymierza nie pójdzie teraz żadne echo: Wasze poziomy klasy za bardzo się różnią. Wyprawa będzie tylko Twoja.') }), list);
        element.hidden = false;
        return;
      }
      // What goes with the character on the exploration it picks: the
      // copies, its companions staying in the Kwatery, or its companions.
      const goes = h('p', { class: 'muted' });
      const say = () => {
        goes.textContent = partyTicked
          ? [t('Z Tobą idą echa sprzymierzeńców: walczą obok Ciebie, ale nic nie zdobywają.'), mates && t('Towarzysze zostają w Kwaterach.')].filter(Boolean).join(' ')
          : mates
            ? t('Wyprawa będzie tylko Twoja: pójdą z Tobą towarzysze {names}.', { names: mates })
            : t('Wyprawa będzie tylko Twoja.');
        list.hidden = !partyTicked;
      };
      const pick = (along) => {
        partyTicked = along;
        goers();
        say();
      };
      if (mates) {
        // "Z drużyną" or "Z towarzyszami", side by side (1099 B, accepted
        // by the author 18.11.2026); without companions the box as before.
        const options = [
          [true, t('Z przymierzem')],
          [false, t('Z towarzyszami')],
        ].map(([along, label]) =>
          h('button', {
            type: 'button',
            class: 'segmented-option',
            'aria-pressed': String(partyTicked === along),
            text: label,
            onClick: () => {
              pick(along);
              for (const [index, button] of options.entries()) button.setAttribute('aria-pressed', String(partyTicked === (index === 0)));
            },
          }),
        );
        const who = h('p', { class: 'party-pick-who', text: t('Przymierze: {party} · Towarzysze: {mates}', { party: copies.join(', '), mates }) });
        fill(element, h('div', { class: 'segmented party-pick', role: 'group', 'aria-label': t('Z kim wyruszasz') }, options), who, list, goes);
      } else {
        const box = h('input', {
          type: 'checkbox',
          id: 'party-along',
          class: 'avoid-rare-box',
          checked: partyTicked,
          onChange: () => pick(box.checked),
        });
        fill(element, h('label', { class: 'avoid-rare', for: 'party-along' }, box, h('span', { text: t('Z przymierzem: {names}', { names: copies.join(', ') }) })), list, goes);
      }
      goers();
      say();
      element.hidden = false;
    };
    // The Przymierze's answer: the one on its way or come while fresh, else
    // (or `again`) a new one; a failed one is asked anew next time.
    const ask = (again = false) => {
      if (!isUnlocked('party')) return Promise.resolve({ party: null });
      if (again || !partyAsked || Date.now() - partyAskedAt > PARTY_FRESH_MS) {
        partyAsked = call('GET', '/api/party');
        partyAskedAt = Date.now();
      }
      const asked = partyAsked;
      asked.then(show).catch(() => {
        if (partyAsked === asked) partyAsked = null;
      });
      return asked;
    };
    ask();
    partyAgain = () => ask();
    // along() waits for the Przymierze's answer still on its way, and asks
    // anew for one that failed: a tap on "Wyrusz" before it came set out
    // with the companions alone, and the echoes stayed home (gracz (poz.
    // 254), 2.12.2026: „nie wczytało mi przymierza tylko wrzuciło
    // towarzyszy”; the author: „powinno domyślnie jak jesteś w Przymierzu
    // brać echa sprzymierzeńców”). The echoes go by default; without them
    // only by the player's choice here ("Z towarzyszami", the box
    // unticked), or after a question (partyEchoes in ./party.js). The
    // answer come is taken as it is: the server sends the echoes that fit
    // as the trip sets out (setOutTrip).
    const along = () => partyEchoes((again) => (!again && partyAsked) || ask(true), { alone: !partyTicked });
    return { element, along };
  }

  // "Szybkie Polowanie" and "Błyskawiczne polowanie" under "Wyrusz", each
  // with how many are left and when they come back once all are used, and
  // beside it, from two left, „Poluj {count} razy” for all of them at one
  // tap with one summary (quick-hunts.js; a player's idea, 6.12.2026).
  // `choices(along)`: what it sends, with the echoes or without them;
  // `echoes()`: the echoes that go, as "Wyrusz" asks for them (null: the
  // player stayed).
  function quickHuntBox(quick, choices, echoes) {
    const { flash } = quick;
    const start = (label, kind, none) =>
      h('button', {
        type: 'button',
        class: 'button button--world quick-hunt-one',
        text: label,
        disabled: none,
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            const going = await echoes();
            if (!going) return;
            // With the toast of the echoes that went, as the server says
            // (setOutTrip).
            await huntOnce(kind, choices, going.length > 0, navigate);
          }),
      });
    const row = (label, kind, hunts) => h('div', { class: 'quick-hunt-row' }, start(label, kind, hunts.left === 0 || huntsRunning()), huntManyButton(kind, choices, echoes, navigate));
    return h(
      'div',
      { class: 'quick-hunt', 'data-guide': 'quick-hunt' },
      row(t('Szybkie Polowanie'), 'quick', quick),
      h('p', { class: 'muted', text: leftText(quick, t('Szybkie Polowania się skończyły. Wrócą {when}.', { when: quick.backAt && dateTimeFormat.format(new Date(quick.backAt)) })) }),
      // A second button (the author): shorter ones, back sooner.
      flash && row(t('Błyskawiczne polowanie'), 'flash', flash),
      flash && h('p', { class: 'muted', text: leftText(flash, t('Błyskawiczne polowania się skończyły. Wrócą {when}.', { when: flash.backAt && dateTimeFormat.format(new Date(flash.backAt)) })) }),
    );
  }

  // How many of a kind are left and when they come back, or `none` once
  // all are used.
  function leftText(kind, none) {
    if (kind.left > 0 && simpleMode()) return t('Raport od razu. Zostało: {left} z {all}.', { left: kind.left, all: kind.count });
    return kind.left > 0
      ? t('Wyprawa jak na {time}, z raportem od razu. Zostało: {left} z {all}. Gdy zużyjesz wszystkie, wrócą po {hours} godzinach.', {
          time: formatMinutes(kind.minutes),
          left: kind.left,
          all: kind.count,
          hours: kind.refillHours,
        })
      : none;
  }

  // "Opcje wyprawy" as a tab that unfolds (the author: "niech staną się
  // rozwijaną zakładką"): a bar with the summary, the choices under it.
  // Folded as the player left it last.
  function huntOptions(summary, parts) {
    const body = h('div', { class: 'hunt-options-body', id: 'hunt-options-body', hidden: !huntOptionsOpen() }, parts);
    const toggle = h(
      'button',
      {
        type: 'button',
        class: 'hunt-options-toggle',
        'aria-expanded': String(huntOptionsOpen()),
        'aria-controls': 'hunt-options-body',
        onClick: () => {
          const open = body.hidden;
          body.hidden = !open;
          toggle.setAttribute('aria-expanded', String(open));
          setHuntOptionsOpen(open);
        },
      },
      h('span', { class: 'hunt-options-title', text: t('Opcje wyprawy') }),
      summary,
      icon('chevron', { size: 18, className: 'hunt-options-chevron' }),
    );
    return h('section', { class: 'hunt-options', 'aria-label': t('Opcje wyprawy') }, toggle, body);
  }

  // Resting can be skipped with Punkty Czasu on every Walka screen, from the
  // regions to the start: at the top, by what it shortens, so it does not
  // read as part of the exploration. Hidden once HP is full.
  function restSkip(character) {
    const left = (now) => ((character.maxHp - currentHp(state.character, now)) / Math.max(1e-9, restRate(state.character))) * 60000;
    const control = skipControl('rest', left, t('Odpoczynek'));
    const text = h('p', { class: 'rest-skip-text' });
    const panel = h('div', { class: 'rest-skip', 'aria-live': 'off' }, text, woundedLine(character), control.element);
    const update = (now = serverNow()) => {
      control.update(now);
      panel.hidden = control.element.hidden;
      text.textContent = t('Odpoczynek: pełne HP za {time}.', { time: formatMinutes(Math.max(1, Math.ceil(left(now) / 60000))) });
    };
    update();
    skipper = { element: panel, update };
    return panel;
  }

  function tick(now) {
    const activity = state.character.activity;
    if (skipKind(state.character, now) !== shownSkip) {
      render();
      return;
    }
    skipper?.update(now);
    endClock?.(now);
    if (!activity) {
      loadOptions();
      // A member of a Drużyna on a place's screen: its box asked again now
      // and then.
      if (partyIn && Date.now() - partyAskedAt > PARTY_FRESH_MS) partyAgain?.();
      return;
    }
    if (activityFinished(activity, now) !== shownFinished) {
      render();
      return;
    }
    if (countdown) {
      setTimer(countdown, formatCountdown(activity.endsAt - now));
      const done = (now - activity.startedAt) / (activity.endsAt - activity.startedAt);
      growBar(progress, done);
    }
    news?.tick(now);
  }

  render();
  return {
    update: render,
    tick,
  };
}
