// A hunt report: the summary at the top, the event at its end if one came,
// then every fight of the hunt to play back (tabs, or a swipe on the arena),
// the finds, and the full text account on request. The report opens on its
// key fight. Its own texts are written in Polish and shown in the page's
// language (t(), i18n.js); what the server wrote comes in it already.

import { createArena } from '../arena.js';
import { eventFigure, goldArt, itemSprite, materialSprite, monsterSprite, resourceArt } from '../art.js';
// [Trofea]
import { trophySprite } from '../art.js';
// [/Trofea]
import { fill, h, icon } from '../dom.js';
import { fightManaLine } from '../fight-mana.js';
import { countOf, dateTimeFormat, formatMinutes, formatNumber, formatOffset } from '../format.js';
import { t } from '../i18n.js';
import { playSound } from '../sound.js';
import {
  activityFinished,
  avoidRareOn,
  call,
  classTag,
  hardHuntOn,
  hellHuntOn,
  isUnlocked,
  rememberTrip,
  reportCache,
  seekRareOn,
  state,
  trackQuestsOn,
  trackUnknownOn,
  unlockInfo,
} from '../state.js';
import { goToPoints, lootFirst, pointsSheet } from '../stat-points.js';
import { guided, openSheet, systemPanel, toast, withButton } from '../ui.js';
import { materialIcon } from '../craft-table.js';
import { droppedCardsSection } from '../cards.js';
import { LABYRINTH_BOARD, labyrinthReportOn, setLabyrinthReport } from '../labyrinth.js';
import { narrate } from '../narrator.js';
import { powerBox, simpleMode } from '../power.js';
import { scrapperSheet } from '../scrapper.js';
import { classFits, findMark, itemDetails, itemSheet, itemSummary, ownedCopy, storedCopy } from './character.js';
import { partyCopies, partyEchoes, setOutTrip, skipLines } from './party.js';
import { portalFightButtons } from '../portal-board.js';
import { cropsReport, dishesReport, fishReport, herbsReport, itemsReport, jewelsReport, mineralsReport, potionsReport } from './professions.js';
import { cultivationReport } from '../cultivation.js';
import { keptSupplies, mealEnds } from '../hunt-supplies.js';
import { rewardGoodsRow } from '../goods.js';
import { compactPages, drawer, square, squares } from '../explore-compact.js';
import { huntManyButton, huntOnce, huntsLeftText, huntsOfKind, huntsRunning } from '../quick-hunts.js';
import { invasionLine } from '../invasions.js';
import { fallenStrip } from '../wanted.js';
import { threatLine } from '../threat.js';

// "skóra wilka ×2, rzadkie pióro kruka": what beaten creatures left.
const materialsText = (materials) => materials.map((material) => (material.count > 1 ? `${material.label} ×${material.count}` : material.label)).join(', ');
const capitalized = (text) => text.charAt(0).toUpperCase() + text.slice(1);
// A text of the game's data with its {name} filled in.
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

const RESULT_CLASS = { success: 'result--success', fainted: 'result--fainted', escaped: 'result--escaped' };

// The introduction is over (or the character never had one): the narrator
// leads it with the buttons where they always stood.
const introOver = (character) => !character?.tutorial || character.tutorial.includes('ending');

// The free points of a report that raised a level, spent from its System
// words (894.5 A, 13.11.2026): "Rozdaj według klasy" at once, or "Rozdaj
// ręcznie" in the Statystyki; after the introduction only, and not while
// the character is away on an exploration, whose points wait for its
// return (the server says "Postać jest na wyprawie";
// the code review, 13.11.2026: a Labirynt's or a party event's new level
// comes then too).
function pointsBox(report) {
  const character = state.character;
  const summary = report.summary;
  if (!introOver(character) || !isUnlocked('stats') || !(character.freePoints > 0)) return null;
  if (character.activity?.kind === 'hunt') return null;
  if (!(summary?.levelAfter > summary?.levelBefore) && !(summary?.classLevelAfter > summary?.classLevelBefore)) return null;
  const box = h('div', { class: 'report-points' });
  const auto = h('button', {
    type: 'button',
    class: 'button button--system button--small system-action',
    text: t('Rozdaj według klasy'),
    onClick: (event) =>
      withButton(event.currentTarget, async () => {
        const spent = state.character.freePoints;
        await call('POST', '/api/character/points/auto');
        box.replaceChildren(h('p', { class: 'system-text report-points-done', text: t('Rozdano według klasy: {count}. Zmienisz je w Statystykach.', { count: formatNumber(spent) }) }));
        toast(t('Punkty rozdane według klasy.'));
      }),
  });
  box.append(
    h('p', { class: 'system-text', text: t('Wolne punkty statystyk: {count}.', { count: formatNumber(character.freePoints) }) }),
    h('div', { class: 'report-points-buttons' }, auto, character.giving
        ? h('button', { type: 'button', class: 'button button--world button--small system-action', text: t('Rozdaj suwakami'), onClick: () => pointsSheet({ onSent: () => box.replaceChildren(h('p', { class: 'system-text report-points-done', text: t('Punkty rozdane.') })) }) })
        : h('a', { class: 'button button--world button--small system-action', href: '#/postac/statystyki', text: t('Rozdaj ręcznie') })),
  );
  return box;
}
// Shown through t(), as the page loads its English after this module.
const FIGHT_RESULTS = { true: 'wygrana', false: 'przegrana', null: 'remis' };
const fightResult = (won) => t(FIGHT_RESULTS[String(won)]);
const SWIPE_DISTANCE = 60;
// The failed work cracks once the hammer's blows have rung out, and a gem
// once the grinding has.
const CRAFT_FAIL_AFTER_MS = 1400;
const JEWEL_FAIL_AFTER_MS = 1200;

// Playback data of a fight. Reports from before every fight was kept have it
// only for the key fight.
function playable(report, index) {
  const fight = report.fights?.[index];
  if (fight?.events) return { allies: fight.allies, enemies: fight.enemies, events: fight.events, won: fight.won };
  if (report.keyFight?.index === index && report.keyFight.events) {
    return { ...report.keyFight, won: fight?.won ?? report.result === 'success' };
  }
  return null;
}


// The boxes of "Opcje wyprawy" a trip set out with, from its report's
// `again` (#359), for "Wyrusz ponownie" and "Poluj jeszcze raz"; on a
// report of before 0.7.66 (null) as this browser keeps them.
const boxesOf = (asked) => ({
  avoidRare: asked ? asked.avoidRare === true : avoidRareOn(),
  seekRare: asked ? asked.seekRare === true : seekRareOn(),
  trackQuests: asked ? asked.trackQuests === true : trackQuestsOn(),
  trackUnknown: asked ? asked.trackUnknown === true : trackUnknownOn(),
});

// The Trudna or the Piekielna as the trip set out, else as the boxes are
// kept, with the Drużyna too (parties.js), where the character has them.
const challengeOf = (asked, character) => ({
  ...(character.hardHunt && (asked ? asked.hard === true : hardHuntOn()) && { hard: true }),
  ...(character.hellHunt && (asked ? asked.hell === true : hellHuntOn()) && { hell: true }),
});

// The player's pick in a Przymierze, "Z przymierzem" or "Z towarzyszami",
// sent on with the trip again so that its own report keeps it; nothing
// where the trip had none.
const pactOf = (asked) => (typeof asked?.pact === 'boolean' ? { pact: asked.pact } : {});

export function mountReport(container, { params, navigate, backHash = '#/walka' }) {
  let arena = null;
  let report = reportCache.get(params.id) ?? null;
  let selected = null;
  let firstPlayback = true;
  // The report of a fight just fought (not one opened from the Dziennik).
  const fresh = state.freshReport === String(params.id);
  // The character's Drużyna (/api/party's `party`), for "Wyrusz ponownie":
  // null out of a party or until it is known. `partyAsked`: the server's
  // answer on its way or come, null before it is asked and after it failed,
  // when the tap asks anew (partyEchoes in ./party.js).
  let party = null;
  let partyAsked = null;
  const askParty = () => {
    const asked = call('GET', '/api/party');
    partyAsked = asked;
    asked
      .then((answer) => {
        party = answer.party ?? null;
        if (!gone && report) renderActions();
      })
      .catch(() => {
        if (partyAsked === asked) partyAsked = null;
      });
    return asked;
  };
  if (isUnlocked('party')) askParty();
  const actionBox = h('div', { class: 'stack' });
  // "Wyrusz ponownie" held above the bottom tabs while the report scrolls,
  // after the introduction (894.4 A, 13.11.2026).
  const againBar = h('div', { class: 'start-bar report-again-bar', hidden: true });
  // The threat of the trip it would send now, over it (a player's idea,
  // 1.01.2027; ../threat.js).
  const againThreat = threatLine();
  // A fresh Szybkie Polowanie's or Błyskawiczne polowanie's report goes on
  // at once, at its very top like a tower's "Następny poziom" (a player's
  // idea, 6.12.2026: „Przydałaby się możliwość zrobienia kilku na raz, bądź
  // wykonania od razu kolejnego - zamiast za każdym razem wracać i
  // zjeżdżać na spód strony”): „Poluj jeszcze raz” in the same place with
  // the choices kept, the echoes of the Przymierze as "Wyrusz ponownie"
  // takes them, and from two left „Poluj {count} razy” beside it
  // (quick-hunts.js); under them how many are left, or when they come back,
  // and over them the threat of the next one, in the answer that "Wyrusz
  // ponownie" asked for: the same place, length and choices.
  const huntAgainBox = h('div', { class: 'report-next-stage report-hunt-again', hidden: true });
  const huntThreat = threatLine();
  const fightBox = h('div', { class: 'fight-view' });
  // The narrator points at the tabs, or at the title of a single fight.
  const tabList = h('div', { class: 'fight-tabs', role: 'tablist', 'aria-label': t('Walki wyprawy'), 'data-guide': 'report-fights' });

  // "Powrót" leads back to the tab the report was opened from: Walka or
  // Dziennik; `back`, somewhere else instead.
  const heading = (title, subtitle, back = backHash) =>
    h(
      'div',
      { class: 'page-heading page-heading--back' },
      h(
        'div',
        { class: 'page-heading-text' },
        h('h1', { class: 'page-title', tabindex: '-1', text: title }),
        subtitle && h('p', { class: 'page-subtitle', text: subtitle }),
      ),
      h('a', { class: 'button button--system back-button', href: back }, icon('back', { size: 20 }), t('Powrót')),
    );
  // An exploration's report opened from the Walka goes back to the choice of
  // explorations of its inner region, not to the lands (the author,
  // 13.11.2026: „Powrót po odebraniu raportu z walki na wyprawie powinien
  // cofać do opcji wyprawy w tym samym regionie wewnętrznym a nie do
  // początku”); the Walka itself when the game no longer has the place.
  const huntBack = (one) => {
    if (backHash !== '#/walka') return backHash;
    const region = state.content.regions.find((each) => each.id === one.regionId);
    return region?.areas?.some((area) => area.id === one.areaId) ? `#/walka/${region.id}/${one.areaId}` : backHash;
  };

  // A report that comes after the player has left the screen is only kept
  // for later, not shown and not played (the code review: its sounds played
  // on the next screen).
  let gone = false;
  async function load() {
    try {
      const data = await call('GET', `/api/reports/${params.id}`);
      report = data.report;
      reportCache.set(params.id, report);
      if (!gone) render();
    } catch (error) {
      if (!gone) fill(container, heading(t('Raport')), systemPanel(error.message));
      return;
    }
    // Fetched after the screen was drawn (opened from the Dziennik, say):
    // the narrator looks at it now, for its line about a faint.
    if (!gone) narrate(location.hash);
  }

  function render() {
    if (!report) {
      fill(container, heading(t('Raport z wyprawy')), h('p', { class: 'muted', text: t('Wczytywanie raportu…') }));
      return;
    }
    // A gathering of herbs, a brewing of potions, an order in the Warsztat,
    // a digging, a work of the Szlifiernia, a fishing, a farming or a
    // cooking has no fights: its own short report.
    // A Kultywacja's too (cultivation.js), with the free points to spend.
    const work = { herbs: herbsReport, potions: potionsReport, items: itemsReport, minerals: mineralsReport, jewels: jewelsReport, fish: fishReport, crops: cropsReport, dishes: dishesReport, cultivation: (one, head) => cultivationReport(one, head, pointsBox(one)) }[report.kind];
    if (work) {
      fill(container, ...work(report, heading, findSheet));
      // The cauldron bubbles once over a finished brewing, and the hammer
      // strikes over an order of the Warsztat: the work that cracked after
      // the items that came out. The Szlifiernia grinds its jewels and
      // cracks the failed ones after them, or sets a gem into an item.
      if (report.kind === 'potions' && firstPlayback) playSound('brew');
      // The veins' gold rings as the scrapper's coins do.
      if (report.kind === 'minerals' && report.gold > 0 && firstPlayback) playSound('coin');
      if (report.kind === 'items' && firstPlayback) {
        const made = report.items.length > 0 || report.scrolls > 0;
        if (made) playSound('craft');
        if (report.failed > 0) setTimeout(() => playSound('craft-fail'), made ? CRAFT_FAIL_AFTER_MS : 0);
      }
      if (report.kind === 'jewels' && firstPlayback) {
        if (report.set) {
          if (report.set.item) playSound('gem-set');
        } else {
          const made = report.items.length > 0;
          if (made) playSound('jewel');
          if (report.failed > 0) setTimeout(() => playSound('jewel-fail'), made ? JEWEL_FAIL_AFTER_MS : 0);
        }
      }
      if (report.system.length > 0 && firstPlayback) playSound('system');
      firstPlayback = false;
      return;
    }
    const count = report.fights?.length ?? 0;
    selected ??= report.keyFight?.index ?? 0;
    if (compactReport()) {
      renderCompact(count);
      return;
    }

    fill(
      container,
      // A Drużyna's party event (party-events.js): its title and the land
      // of the trip, no length.
      report.partyEvent
        ? heading(report.partyEvent.title, `${report.areaName ?? report.regionName} · ${dateTimeFormat.format(new Date(report.endsAt))}`)
        : // A room of the Labirynt Systemu (labyrinth.js): its level and room.
      report.labyrinth
        ? heading(t('Labirynt Systemu'), t('{level} · {room} · {date}', { level: report.labyrinth.levelName, room: report.labyrinth.typeName, date: dateTimeFormat.format(new Date(report.endsAt)) }))
        : // An entry to a Wieża (towers.js): its tower, floor and the floor's
          // level, no length (since the endless Wieże of 2.12.2026 a floor
          // has creatures of many lands, so no land's place).
      report.tower
        ? heading(report.tower.name, t('Piętro {floor} · poz. {level} · {date}', { floor: report.tower.floor, level: report.tower.level, date: dateTimeFormat.format(new Date(report.endsAt)) }))
        : // An entry to a Portal Systemu (portals.js): its portal and stage,
          // a series' stages from the first fought to the last.
          report.portal
          ? heading(
              report.portal.name,
              report.portal.series
                ? `${capitalized(report.portal.series.range)} · ${dateTimeFormat.format(new Date(report.endsAt))}`
                : t('Stopień {stage} · {date}', { stage: report.portal.stage, date: dateTimeFormat.format(new Date(report.endsAt)) }),
            )
          : // A trial of the Sala prób (trial-hall.js): its place, no length.
          report.hall
          ? heading(t('Sala prób'), `${report.hall.areaName} · ${dateTimeFormat.format(new Date(report.endsAt))}`)
          : heading(
            // [Bractwa]
            // The Łowisko's hunt (#366) by its creature.
            report.quarry
              ? t('Łowisko: {creature}', { creature: report.quarry.name })
              : report.flash
            // [Bractwa: else]
            // report.flash
            // [/Bractwa]
                ? t('Błyskawiczne polowanie')
                : report.quick
                  ? t('Szybkie Polowanie')
                  : t('Raport z wyprawy'),
            `${report.areaName ?? report.regionName} · ${formatMinutes(report.minutes)} · ${dateTimeFormat.format(new Date(report.endsAt))}`,
            huntBack(report),
          ),
      // A stage just won with the next one open: its fight at the very top
      // (the author, 7.11.2026), with a few stages at one tap beside it, as
      // on the portal's card.
      fresh &&
        report.portal?.won &&
        report.portal.next &&
        portalFightButtons(report.portal.id, report.portal.next, navigate, { className: 'report-next-stage', guide: 'report-next-stage' }),
      // A room's fight of the Labirynt just fought, its report first
      // (labyrinth.js): the way past it to the board, where its result, the
      // blessing's choice and the next level wait, and the switch of the
      // report first.
      fresh && report.labyrinth && labyrinthSkip(),
      // A tower's fresh report goes on at once, at its very top like a
      // portal's next stage (the author, 2.12.2026: „do tych wież trzeba
      // przycisk zrobić po raporcie od razu "Następny poziom"” and „ten
      // przycisk ma być na górze raportu”, on a player's idea, since 0.5.93
      // with no daily limit): after a win to the next floor, after a loss the
      // same one again; the server picks the first floor not won yet. Not on
      // an exploration, where the Wieże wait for the character (towers.js).
      fresh && report.tower?.id && state.character.activity?.kind !== 'hunt' && towerClimb(report),
      huntAgainBox,
      report.portal?.companions?.length > 0 && h('p', { class: 'report-party', text: t('Z postacią: {names}.', { names: report.portal.companions.join(', ') }) }),
      report.labyrinth?.companions?.length > 0 && h('p', { class: 'report-party', text: t('Z postacią: {names}.', { names: report.labyrinth.companions.join(', ') }) }),
      report.tower &&
        (report.tower.partners.length > 0 || report.tower.companions.length > 0) &&
        h('p', { class: 'report-party', text: t('Z postacią: {names}.', { names: [...report.tower.partners, ...report.tower.companions].join(', ') }) }),
      // An exploration of a Drużyna names those who went (parties.js).
      report.party?.length > 1 && h('p', { class: 'report-party', text: t('W przymierzu: {names}.', { names: report.party.join(', ') }) }),
      // A Drużyna's trip of before 1.12.2026 claimed once for everyone, and
      // by whom (the author, 24.11.2026: „niech lider odbiera raport za
      // wszystkich”), as its reports are still kept in the Dziennik.
      report.partyClaim && partyTexts()?.claimedBy && h('p', { class: 'report-party', text: filled(partyTexts().claimedBy, { name: report.partyClaim.by }) }),
      // The time the others skipped for the whole party (the author: "xxx
      // przewinął czas o xxx").
      skipLines(report.skips).map((line) => h('p', { class: 'report-party', text: line })),
      report.portal?.series ? seriesCard(report) : summaryCard(report),
      partyPartsSection(report),
      fallenStrip(report),
      report.invasion && invasionLine(report.invasion, () => watchInvasion(tabList)),
      report.event && eventCard(report.event),
      report.system.length > 0 && guided(systemPanel(...report.system, ...[pointsBox(report)].filter(Boolean)), 'report-system'),
      count > 0 &&
        h(
          'section',
          { class: 'report-section', 'aria-labelledby': 'fights-title' },
          h('h2', {
            class: 'section-title',
            id: 'fights-title',
            'data-guide': count === 1 && 'report-fights',
            // A series of a portal's stages plays its last fight.
            text: report.portal?.series && state.content.portalSeries ? filled(state.content.portalSeries.page.lastFight, { stage: report.portal.stage }) : t('Walki ({count})', { count }),
          }),
          count > 1 && tabList,
          fightBox,
        ),
      itemsSection(report),
      materialsSection(report),
      // Talia Systemu's cards the creatures left (cards.js).
      droppedCardsSection(report.cards),
      accountSection(report),
      actionBox,
      againBar,
    );
    renderTabs();
    showFight(selected);
    renderActions();
    if (report.system.length > 0 && firstPlayback) playSound('system');
  }

  // An exploration's own report on the condensed screens (EXPLORE_COMPACT;
  // explore-compact.js), once the introduction is over: the narrator points
  // at the parts of the long one.
  const compactReport = () =>
    compactPages() && introOver(state.character) && !report.partyEvent && !report.labyrinth && !report.tower && !report.portal && !report.hall && !report.partyClaim;

  // The result, what it brought and "Wyrusz ponownie" on one screen; the
  // fights, the finds one by one, the System's words and the whole account
  // each behind its square.
  function renderCompact(count) {
    const { summary } = report;
    const lost = Boolean(summary.forfeit);
    const tile = (art, { label, color = null, many = '', open = null }) =>
      h(open ? 'button' : 'span', { ...(open && { type: 'button', onClick: open }), class: 'ex-find', title: label, 'aria-label': label, vars: color ? { '--rarity': color } : {} }, art, many && h('span', { class: 'ex-find-count', text: many }));
    const place = state.content.regions.flatMap((region) => region.areas).find((one) => one.id === report.areaId);
    const finds = [
      // [Trofea]
      // The trophies won first, as a hunt may be for one (#366).
      ...(report.trophies ?? []).map((trophy) => tile(trophySprite(trophy.id), { label: t('Trofeum: {trophy}', { trophy: trophy.name }) })),
      // [/Trofea]
      ...report.items.map((item) => tile(itemSprite(item) ?? icon('chest', { size: 28 }), { label: item.name, color: item.color, open: () => findSheet(item) })),
      ...(summary.materials ?? []).map((material) => tile(materialIcon(material, 32), { label: capitalized(material.label), color: material.color, many: `×${formatNumber(material.count)}` })),
      ...(summary.firstMet ?? []).map((id) => tile(monsterSprite(id) ?? icon('beast', { size: 28 }), { label: `${t('Nowe w Bestiariuszu')}: ${place?.dangers?.find((danger) => danger.monsterId === id)?.name ?? ''}`, many: t('nowy') })),
    ];
    const resources = state.content.resources.filter((resource) => summary.resources?.[resource.id] > 0);
    const goods = [
      h('span', { class: 'report-haul-gold', 'aria-label': t('Złoto: +{count}', { count: formatNumber(summary.gold) }) }, goldArt(20), `+${formatNumber(summary.gold)}`),
      ...resources.map((resource) => h('span', { 'aria-label': `${resource.name}: +${formatNumber(summary.resources[resource.id])}` }, resourceArt(resource.id, 20), `+${formatNumber(summary.resources[resource.id])}`)),
    ];
    const system = report.system.length > 0 && drawer(t('Komunikat Systemu'), [guided(systemPanel(...report.system, ...[pointsBox(report)].filter(Boolean)), 'report-system')]);
    const details = drawer(t('Szczegóły'), [
      report.party?.length > 1 && h('p', { class: 'report-party', text: t('W przymierzu: {names}.', { names: report.party.join(', ') }) }),
      skipLines(report.skips).map((words) => h('p', { class: 'report-party', text: words })),
      report.event && eventCard(report.event),
      summaryCard(report),
      itemsSection(report),
      materialsSection(report),
      droppedCardsSection(report.cards),
    ]);
    const more = drawer(t('Więcej'), [accountSection(report), actionBox]);
    const fights = h('section', { class: 'report-section', hidden: true, 'aria-label': t('Walki ({count})', { count }) }, count > 1 && tabList, fightBox);
    const won = (report.fights ?? []).filter((fight) => fight.won).length;
    const openFights = () => {
      fights.hidden = !fights.hidden;
      if (fights.hidden) {
        arena?.stop();
        return;
      }
      renderTabs();
      showFight(selected);
      bring(fights);
    };
    fill(
      container,
      heading(
        // [Bractwa]
        report.quarry ? t('Łowisko: {creature}', { creature: report.quarry.name }) :
        // [/Bractwa]
        report.flash ? t('Błyskawiczne polowanie') : report.quick ? t('Szybkie Polowanie') : t('Raport z wyprawy'),
        `${report.areaName ?? report.regionName} · ${formatMinutes(report.minutes)}`,
        huntBack(report),
      ),
      huntAgainBox,
      h(
        'section',
        { class: 'card ex-card ex-report', 'aria-label': t('Podsumowanie'), 'data-guide': 'report-summary' },
        h(
          'div',
          { class: 'ex-body' },
          h('p', { class: `result ${RESULT_CLASS[report.result] ?? ''}`, text: report.resultText }),
          // What a defeat takes (the narrator's „faint-first” points here).
          lost && h('p', { class: 'ex-caption', text: summary.forfeit }),
          summary.penalty > 0 && h('p', { class: 'ex-caption ex-caption--loss', text: `${t('Kara za porażkę')}: ${t('−{xp} XP postaci', { xp: formatNumber(summary.penalty) })}` }),
          !lost &&
            h(
              'div',
              { class: 'ex-gains' },
              levelTile({ gain: summary.xp, label: t('XP postaci'), after: summary.xpAfter, next: summary.xpNext, target: t('do poz. {level}', { level: summary.levelAfter + 1 }) }),
              levelTile({
                gain: summary.classXp ?? summary.xp,
                label: t('XP klasy'),
                after: summary.classXpAfter,
                next: summary.classXpNext,
                target: classTag(state.character) ? t('do {tag} {level}', { tag: classTag(state.character), level: summary.classLevelAfter + 1 }) : t('do poz. {level}', { level: summary.classLevelAfter + 1 }),
                className: 'report-bar--class',
              }),
            ),
          // A meal that ended on the road, so the XP was less than with one for
          // all of it (ticket #0015: a player took it for the echo's doing).
          !lost && report.mealMinutes > 0 && h('p', { class: 'ex-caption ex-caption--meal', text: t('Posiłek działał przez {time} z {whole}', { time: formatMinutes(report.mealMinutes), whole: formatMinutes(report.minutes) }) }),
          (!lost || summary.kept) && h('div', { class: 'report-haul' }, goods),
          finds.length > 0 && h('div', { class: 'ex-finds' }, finds),
          // The target of a wanted poster that fell, on the way to its bounty.
          fallenStrip(report),
          // The Najeźdźca or the echo at its end (invasions.js), if one came.
          report.invasion &&
            invasionLine(report.invasion, () => {
              fights.hidden = false;
              watchInvasion(fights);
            }),
          againBar,
          squares([
            count > 0 && square({ id: 'fights', name: t('Walki'), value: t('{known} z {all}', { known: won, all: count }), guide: 'report-fights', onClick: openFights }),
            system && square({ id: 'system', name: t('System'), value: String(report.system.length), dot: Boolean(pointsBox(report)), onClick: system.open }),
            square({ id: 'details', name: t('Szczegóły'), onClick: details.open }),
            square({ id: 'more', name: t('Więcej'), onClick: more.open }),
          ]),
        ),
      ),
      fights,
      system && system.element,
      details.element,
      more.element,
    );
    renderActions();
    if (report.system.length > 0 && firstPlayback) playSound('system');
  }

  function towerClimb(report) {
    return h(
      'div',
      { class: 'report-next-stage report-next-floor' },
      h('button', {
        type: 'button',
        class: 'button button--system',
        'data-guide': 'report-next-floor',
        text: report.tower.won ? t('Następny poziom') : t('Spróbuj jeszcze raz'),
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            // The same way in as this entry (#325): with the companions
            // alone where the player chose them.
            const { report: next } = await call('POST', '/api/towers/enter', { tower: report.tower.id, ...(report.tower.way && { way: report.tower.way }) });
            reportCache.set(String(next.id), next);
            state.freshReport = String(next.id);
            navigate(`#/raport/${next.id}`);
          }),
      }),
    );
  }

  // "Pomiń raport" and "Raport walki od razu" over a Labirynt's fight (the
  // author, 19.11.2026: „automatycznie otwierał się raport walki każdej,
  // który można wyłączyć lub pominąć”): the box kept in this browser; off,
  // the report waits under "Obejrzyj walkę" in the result, where it opens
  // with the box again.
  function labyrinthSkip() {
    const box = h('input', {
      type: 'checkbox',
      id: 'labyrinth-report',
      class: 'avoid-rare-box',
      checked: labyrinthReportOn(),
      onChange: () => setLabyrinthReport(box.checked),
    });
    return h(
      'div',
      { class: 'report-skip' },
      h('a', { class: 'button button--system', href: LABYRINTH_BOARD, text: t('Pomiń raport') }),
      h('label', { class: 'avoid-rare', for: 'labyrinth-report' }, box, h('span', { text: t('Raport walki od razu') })),
    );
  }

  const fightKind = (fight) => (fight.champion ? 'champion' : fight.elite ? 'elite' : fight.event ? 'event' : fight.invasion ? 'invasion' : fight.tough ? 'tough' : null);

  function renderTabs() {
    const count = report.fights?.length ?? 0;
    fill(
      tabList,
      Array.from({ length: count }, (_, index) => {
        const fight = report.fights[index];
        const isKey = report.keyFight?.index === index;
        return h(
          'button',
          {
            type: 'button',
            class: `fight-tab fight-tab--${String(fight.won)}`,
            role: 'tab',
            'aria-selected': index === selected,
            'aria-label': isKey
              ? t('Walka {number}: {result}, najważniejsza', { number: index + 1, result: fightResult(fight.won) })
              : t('Walka {number}: {result}', { number: index + 1, result: fightResult(fight.won) }),
            onClick: () => select(index),
          },
          h('span', { text: index + 1 }),
          isKey && h('span', { class: 'fight-tab-key', 'aria-hidden': 'true', text: '★' }),
          // What kind of fight it was, at a glance (993): the champion, an
          // elite, a demanding one or the exploration's event.
          fightKind(fight) && h('span', { class: `fight-tab-kind fight-tab-kind--${fightKind(fight)}`, 'aria-hidden': 'true' }),
        );
      }),
    );
    // The chosen tab in the middle of its row. The row alone scrolls: the page
    // would open with its top, how the exploration went, under the bar.
    const chosen = tabList.querySelector('[aria-selected="true"]');
    if (chosen) tabList.scrollLeft = chosen.offsetLeft - tabList.offsetLeft - (tabList.clientWidth - chosen.offsetWidth) / 2;
  }

  // The Najeźdźca's fight from its start, whatever fight was open, brought
  // into view at `place` (invasions.js).
  function watchInvasion(place) {
    selected = report.invasion.fight;
    renderTabs();
    showFight(selected, { autoplay: 'now' });
    bring(place);
  }

  // A part of the page brought into view whole: under the top bar, which lies
  // over it and covered the fight's number and whose it was.
  function bring(place) {
    place.style.scrollMarginTop = `${(document.querySelector('.topbar')?.offsetHeight ?? 0) + 8}px`;
    place.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function select(index) {
    const count = report.fights?.length ?? 0;
    if (index < 0 || index >= count || index === selected) return;
    selected = index;
    renderTabs();
    showFight(index, { autoplay: 'now' });
  }

  function showFight(index, { autoplay } = {}) {
    arena?.stop();
    arena = null;
    const fight = report.fights?.[index];
    if (!fight) {
      fill(fightBox);
      return;
    }
    const count = report.fights.length;
    const data = playable(report, index);
    const enemies = (fight.enemies ?? []).map((enemy) => `${enemy.name} (${enemy.level})`).join(', ');
    // Reports from before materials count the items dropped (`loot`).
    const left = fight.materials?.length > 0 ? t(' · łup: {loot}', { loot: materialsText(fight.materials) }) : fight.loot ? t(' · łup: {loot}', { loot: fight.loot }) : '';
    // An event's foes leave items, not chests.
    const chest =
      fight.chests > 0
        ? ` · ${fight.event ? t('przedmioty: {count}', { count: fight.chests }) : fight.chests === 1 ? t('skrzynia') : t('skrzynie: {count}', { count: fight.chests })}`
        : '';
    // A portal's stage pays only its loot (portals.js), in the words of the
    // report's language.
    const portalLoot = report.portal && fight.won === true && report.portal.loot;
    // The Najeźdźca's fight, or the echo's, brings what its own row tells
    // (invasions.js).
    const outcome = fight.invasion
      ? `HP ${fight.hpBefore} → ${fight.hpAfter} · ${fightResult(fight.won)}`
      : portalLoot
      ? t('HP {before} → {after} · łup: {loot}', { before: fight.hpBefore, after: fight.hpAfter, loot: portalLoot })
      : fight.won === true
        ? t('HP {before} → {after} · +{xp} XP · +{gold} złota{loot}{chests}', {
            before: fight.hpBefore,
            after: fight.hpAfter,
            xp: formatNumber(fight.xp),
            gold: formatNumber(fight.gold),
            loot: left,
            chests: chest,
          })
        : `HP ${fight.hpBefore} → ${fight.hpAfter} · ${fightResult(fight.won)}`;
    // The character's mana as the fight began and ended, where the
    // exploration keeps it (21.11.2026): „Mana: 1552 → 340”.
    const manaLine = fightManaLine(fight);
    const header = h(
      'div',
      { class: 'fight-header' },
      // A series of a portal's stages has its last fight named above.
      !report.portal?.series &&
        h(
          'p',
          { class: 'fight-title' },
          t('Walka {number} z {count}', { number: index + 1, count }),
          report.keyFight?.index === index && h('span', { class: 'chip chip--key', text: t('najważniejsza') }),
          fight.champion && h('span', { class: 'chip chip--champion', text: t('czempion') }),
          fight.elite && h('span', { class: 'chip chip--elite', text: t('elita') }),
          fight.tough && h('span', { class: 'chip chip--tough', text: t('wymagająca') }),
          fight.event && h('span', { class: 'chip chip--event', text: t('zdarzenie') }),
          fight.invasion && h('span', { class: 'chip chip--invasion', text: fight.echo ? t('echo ze Szczeliny') : t('Najeźdźca') }),
        ),
      h('p', {
        class: 'fight-meta',
        // A fight of no exploration's time (a Portal's stage, a party
        // event's: `minutes` 0) has no moment of it to name: „po 1 min” said
        // nothing true there (the code review, 13.11.2026).
        text: [
          report.labyrinth ? report.labyrinth.typeName : report.tower ? t('Piętro {floor}', { floor: report.tower.floor }) : report.hall ? t('{number}. walka', { number: fight.index + 1 }) : report.minutes > 0 ? formatOffset(fight.t) : null,
          enemies,
        ]
          .filter(Boolean)
          .join(' · '),
      }),
      h('p', { class: `fight-outcome fight-outcome--${String(fight.won)}`, text: outcome }),
      manaLine && h('p', { class: 'fight-mana', text: manaLine }),
    );

    const pager =
      count > 1 &&
      h(
        'div',
        { class: 'fight-pager' },
        h('button', {
          type: 'button',
          class: 'button button--world button--small',
          disabled: index === 0,
          onClick: () => select(index - 1),
          text: t('‹ Poprzednia'),
        }),
        h('button', {
          type: 'button',
          class: 'button button--world button--small',
          disabled: index === count - 1,
          onClick: () => select(index + 1),
          text: t('Następna ›'),
        }),
      );

    if (!data) {
      fill(fightBox, header, systemPanel(t('Ta walka nie ma zapisu do odtworzenia: raport powstał przed tą aktualizacją gry.')), pager);
      return;
    }
    // An exploration's fights play on its land's board (data/regions.json,
    // fightBoard); a tower's, a portal's and the Sala prób's keep the plain
    // ground of the playback.
    const board = report.tower || report.portal || report.hall || report.labyrinth ? null : (state.content.regions.find((region) => region.id === report.regionId)?.fightBoard ?? null);
    arena = createArena(data, { autoplay: autoplay ?? (firstPlayback ? 'visible' : 'now'), board });
    firstPlayback = false;
    // The narrator lights the fight playing here together with the tabs.
    arena.arena.dataset.guide = 'report-fight';
    swipe(arena.arena);
    fill(fightBox, header, arena.element, pager);
  }

  // A horizontal swipe on the arena moves to the next or previous fight.
  function swipe(element) {
    let start = null;
    element.addEventListener('pointerdown', (event) => {
      start = { x: event.clientX, y: event.clientY };
    });
    element.addEventListener('pointerup', (event) => {
      if (!start) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      start = null;
      if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy) * 2) select(selected + (dx < 0 ? 1 : -1));
    });
    element.addEventListener('pointercancel', () => {
      start = null;
    });
  }

  // "Drewno +6 · Kamień +3", in the order of the content; none before the camp.
  function resourcesRow(found = {}) {
    const parts = state.content.resources
      .filter((resource) => found[resource.id] > 0)
      .map((resource) => `${resource.name} +${formatNumber(found[resource.id])}`);
    return parts.length > 0 && [t('Zasoby'), parts.join(' · ')];
  }

  // The event at the exploration's end: who was met, the options chosen,
  // one after another when one led to a further choice, and what came of
  // them.
  function eventCard(event) {
    return h(
      'section',
      { class: 'card report-event', 'aria-labelledby': 'report-event-title' },
      eventFigure(event.art) && h('div', { class: 'report-event-art' }, eventFigure(event.art)),
      h(
        'div',
        { class: 'report-event-text' },
        h('h2', { class: 'section-title', id: 'report-event-title', text: event.title }),
        h('p', { class: 'muted', text: event.text }),
        (event.steps ?? []).map((step) => h('p', {}, h('strong', { text: `${step.label}. ` }), step.text)),
        h('p', {}, h('strong', { text: `${event.option.label}. ` }), event.option.text),
      ),
    );
  }

  // A few stages of a portal at one tap (portals.js, 19.11.2026): the stages
  // won, the loot of all of them, and where and why the series stopped, in
  // the server's words; its last fight below.
  function seriesCard(report) {
    const { series } = report.portal;
    return h(
      'section',
      { class: 'card report-summary', 'aria-label': t('Podsumowanie'), 'data-guide': 'report-summary' },
      h('p', { class: `result ${RESULT_CLASS[report.result] ?? ''}`, text: report.resultText }),
      series.won > 0 && h('dl', { class: 'status-list' }, h('div', { class: 'status-row' }, h('dt', { text: t('Łup') }), h('dd', { text: capitalized(series.loot) }))),
      h('p', { class: `report-series-stop${report.portal.won ? '' : ' report-series-stop--lost'}`, text: series.stop }),
    );
  }

  function summaryCard(report) {
    const summary = report.summary;
    // After a faint nothing of the exploration is left (651 C): its line
    // says so, and the rows show only the penalty, the fights and the HP.
    const lost = Boolean(summary.forfeit);
    // A portal pays only its loot, in one fight, and keeps no HP
    // (portals.js): its line instead of the XP, gold, goods and HP.
    const below = Boolean(report.portal);
    // A party event's report (party-events.js) shows only what its option
    // gave: no "+0 XP" or "+0" gold rows.
    const shown = (value) => !report.partyEvent || value > 0;
    // What it brought first, as tiles (1582, 8.12.2026); a party event's
    // report keeps its rows of what its option gave.
    const tiles = !lost && !below && !report.partyEvent;
    const rows = [
      below && report.result === 'success' && [t('Łup'), capitalized(report.portal.loot)],
      !tiles && !lost && !below && shown(summary.xp) && [t('XP postaci'), `+${formatNumber(summary.xp)} XP`],
      summary.penalty > 0 && [t('Kara za porażkę'), t('−{xp} XP postaci', { xp: formatNumber(summary.penalty) })],
      // Reports from before the split have no classXp: the class got the same XP.
      !tiles && !lost && !below && shown(summary.classXp ?? summary.xp) && [t('XP klasy'), `+${formatNumber(summary.classXp ?? summary.xp)} XP`],
      !tiles && (!lost || summary.kept) && !below && shown(summary.gold) && [t('Złoto'), `+${formatNumber(summary.gold)}`],
      !tiles && (!lost || summary.kept) && !below && resourcesRow(summary.resources),
      !tiles && !below && summary.materials?.length > 0 && [t('Materiały'), capitalized(materialsText(summary.materials))],
      report.cards?.length > 0 && [t('Karty'), report.cards.map((card) => card.name).join(', ')],
      summary.timePoints > 0 && [t('Punkty Czasu'), `+${formatNumber(summary.timePoints)}`],
      // A Wieża's floor is one fight, and the tower keeps no HP (towers.js).
      // A party event has a fight only when its event had one, and HP only
      // of a character at home (party-events.js).
      !report.tower && !report.labyrinth && !below && !(report.partyEvent && !summary.fights) && [t('Walki'), formatNumber(summary.fights)],
      !report.tower && !below && summary.hpEnd !== null && ['HP', `${summary.hpStart} → ${summary.hpEnd} / ${summary.maxHp}`],
    ].filter(Boolean);
    const best = summary.bestFind;
    return h(
      'section',
      { class: 'card report-summary', 'aria-label': t('Podsumowanie'), 'data-guide': 'report-summary' },
      h('p', { class: `result ${RESULT_CLASS[report.result] ?? ''}`, text: report.resultText }),
      tiles && rewardTiles(report),
      lost && h('p', { class: 'report-potions', text: summary.forfeit }),
      // A Trudna wyprawa (629 A), or a Piekielna.
      report.hard && h('p', { class: 'report-potions', text: t('Trudna wyprawa: silniejsze stwory, więcej XP i złota.') }),
      report.hell && h('p', { class: 'report-potions', text: t('Piekielna wyprawa: dużo silniejsze stwory, więcej XP, złota i łupów.') }),
      // The potions drunk and the fights a speed potion sped up.
      (summary.potions ?? []).map((line) => h('p', { class: 'report-potions', text: line })),
      h(
        'dl',
        { class: 'status-list' },
        rows.map(([label, value]) => h('div', { class: 'status-row' }, h('dt', { text: label }), h('dd', { text: value }))),
        !lost &&
          !below &&
          !report.partyEvent &&
          h(
            'div',
            { class: 'status-row' },
            h('dt', { text: t('Najlepsze znalezisko') }),
            h(
              'dd',
              {},
              best
                ? h(
                    'button',
                    {
                      type: 'button',
                      class: 'name-button item-name',
                      vars: { '--rarity': best.color },
                      'aria-label': t('{name}: pokaż przedmiot', { name: best.name }),
                      onClick: () => findSheet(best),
                    },
                    itemSprite(best),
                    best.name,
                  )
                : t('brak'),
            ),
          ),
      ),
    );
  }

  // The rewards on the report's top (1582, 8.12.2026: the author accepted
  // the report without „Co dalej”): the XP of the character and of its
  // class, each with a bar to the next level („do poz. 63: 8% drogi”), the
  // gold and the resources in one row, the creatures new in the
  // Bestiariusz with their pictures and how many of the place's are known,
  // and the materials. Reports from before 0.6.67 have no bars and no new
  // creatures.
  function rewardTiles(report) {
    const summary = report.summary;
    const resources = state.content.resources.filter((resource) => summary.resources?.[resource.id] > 0);
    const materials = summary.materials ?? [];
    // The supplies of a Wieża's floor (since 0.6.93: herbs, fish, crops,
    // dishes, potions; reward-goods.js in the engine).
    const goods = summary.goods ?? [];
    return h(
      'div',
      { class: 'report-tiles' },
      levelTile({
        gain: summary.xp,
        label: t('XP postaci'),
        after: summary.xpAfter,
        next: summary.xpNext,
        target: t('do poz. {level}', { level: summary.levelAfter + 1 }),
      }),
      levelTile({
        gain: summary.classXp ?? summary.xp,
        label: t('XP klasy'),
        after: summary.classXpAfter,
        next: summary.classXpNext,
        target: classTag(state.character)
          ? t('do {tag} {level}', { tag: classTag(state.character), level: summary.classLevelAfter + 1 })
          : t('do poz. {level}', { level: summary.classLevelAfter + 1 }),
        className: 'report-bar--class',
      }),
      h(
        'div',
        { class: 'report-tile report-tile--wide' },
        h(
          'span',
          { class: 'report-haul' },
          h('span', { class: 'report-haul-gold', 'aria-label': t('Złoto: +{count}', { count: formatNumber(summary.gold) }) }, goldArt(20), `+${formatNumber(summary.gold)}`),
          resources.map((resource) =>
            h(
              'span',
              { 'aria-label': `${resource.name}: +${formatNumber(summary.resources[resource.id])}` },
              resourceArt(resource.id, 20),
              `+${formatNumber(summary.resources[resource.id])}`,
            ),
          ),
        ),
      ),
      newCreaturesTile(report),
      materials.length > 0 &&
        h(
          'div',
          { class: 'report-tile report-tile--wide' },
          h('b', { class: 'report-tile-title', text: t('Materiały') }),
          h(
            'span',
            { class: 'report-tile-row' },
            materials.map((material) =>
              h(
                'span',
                { class: 'report-tile-material' },
                materialIcon(material, 24),
                h('span', { class: 'item-name', vars: { '--rarity': material.color }, text: material.count > 1 ? `${capitalized(material.label)} ×${formatNumber(material.count)}` : capitalized(material.label) }),
              ),
            ),
          ),
        ),
      goods.length > 0 &&
        h(
          'div',
          { class: 'report-tile report-tile--wide' },
          h('b', { class: 'report-tile-title', text: t('Zapasy') }),
          h('span', { class: 'report-tile-row' }, rewardGoodsRow(goods, 'report-tile-material')),
        ),
    );
  }

  // The XP gained and, where the report knows it, the bar of the level
  // reached: how far toward the next one the character or its class has
  // come, full while a class waits for its evolution.
  function levelTile({ gain, label, after, next, target, className = '' }) {
    const share = next > 0 && typeof after === 'number' ? Math.min(1, Math.max(0, after / next)) : null;
    return h(
      'div',
      { class: 'report-tile' },
      h('span', { class: 'report-tile-big', text: `+${formatNumber(gain)}` }),
      h('span', { class: 'report-tile-label', text: label }),
      share !== null && h('span', { class: `report-bar ${className}`.trim(), 'aria-hidden': 'true' }, h('i', { style: { width: `${(share * 100).toFixed(1)}%` } })),
      share !== null &&
        h('small', {
          class: 'report-tile-note',
          text: share >= 1 ? t('czeka na ewolucję') : t('{target}: {share}% drogi', { target, share: Math.floor(share * 100) }),
        }),
    );
  }

  // The creatures met for the first time, with their pictures, and how
  // many of the place's creatures the Bestiariusz knows now; what is
  // missing, where only its elite or champion is.
  function newCreaturesTile(report) {
    const first = report.summary.firstMet ?? [];
    if (first.length === 0) return null;
    const place = state.content.regions.flatMap((region) => region.areas).find((one) => one.id === report.areaId);
    const dangers = place?.dangers ?? [];
    const met = new Set([...(state.character.met ?? []), ...first]);
    const missing = dangers.filter((danger) => !met.has(danger.monsterId));
    const known = dangers.length - missing.length;
    const rare = missing.length > 0 && missing.every((danger) => danger.elite || danger.champion);
    const count =
      dangers.length === 0
        ? null
        : missing.length === 0
          ? t('{known} z {all}, wszystkie poznane', { known, all: dangers.length })
          : rare && missing.every((danger) => danger.elite)
            ? t('{known} z {all}, brakuje elity', { known, all: dangers.length })
            : rare && missing.every((danger) => danger.champion)
              ? t('{known} z {all}, brakuje czempiona', { known, all: dangers.length })
              : rare
                ? t('{known} z {all}, brakuje elity i czempiona', { known, all: dangers.length })
                : t('{known} z {all}', { known, all: dangers.length });
    return h(
      'div',
      { class: 'report-tile report-tile--wide' },
      h('b', { class: 'report-tile-title', text: t('Nowe w Bestiariuszu') }),
      h(
        'span',
        { class: 'report-tile-row' },
        first.map((monsterId) => {
          const name = dangers.find((danger) => danger.monsterId === monsterId)?.name ?? '';
          return h('span', { class: 'report-tile-creature', title: name, 'aria-label': name }, monsterSprite(monsterId) ?? icon('beast', { size: 28 }));
        }),
        count && h('span', { class: 'report-tile-note', text: count }),
      ),
    );
  }

  // The words of a Drużyna's shared report (data/community.json, party.texts).
  const partyTexts = () => state.content.community?.party?.texts ?? null;

  // A Drużyna's trip of before 1.12.2026 claimed once for everyone (the
  // author, 24.11.2026: „niech wszyscy mają wspólny”): what each member
  // got, the same list in every member's report, the character's own
  // marked. A find of its own opens as in the bag; another's, its card.
  function partyPartsSection(report) {
    const members = report.partyClaim?.members;
    const texts = partyTexts();
    if (!members?.length || !texts?.partsTitle) return null;
    return h(
      'section',
      { class: 'report-section', 'aria-labelledby': 'party-parts-title' },
      h('h2', { class: 'section-title', id: 'party-parts-title', text: texts.partsTitle }),
      h(
        'ul',
        { class: 'party-parts' },
        members.map((part) => h('li', { class: `card party-part${part.own ? ' party-part--own' : ''}` }, partView(part, texts))),
      ),
    );
  }

  function partView(part, texts) {
    const levels = [
      part.levelAfter > part.levelBefore && filled(texts.partLevel, { from: part.levelBefore, to: part.levelAfter }),
      part.classLevelAfter > part.classLevelBefore && filled(texts.partClassLevel, { from: part.classLevelBefore, to: part.classLevelAfter }),
    ].filter(Boolean);
    const lost = Boolean(part.forfeit);
    const rows = [
      !lost && [t('XP postaci'), `+${formatNumber(part.xp)} XP`],
      part.penalty > 0 && [t('Kara za porażkę'), t('−{xp} XP postaci', { xp: formatNumber(part.penalty) })],
      !lost && [t('XP klasy'), `+${formatNumber(part.classXp)} XP`],
      !lost && [t('Złoto'), `+${formatNumber(part.gold)}`],
      !lost && resourcesRow(part.resources),
      part.materials?.length > 0 && [t('Materiały'), capitalized(materialsText(part.materials))],
      part.cards?.length > 0 && [t('Karty'), part.cards.join(', ')],
      part.timePoints > 0 && [t('Punkty Czasu'), `+${formatNumber(part.timePoints)}`],
      part.potions?.length > 0 && [texts.partPotions, part.potions.map((potion) => `${potion.count} × ${potion.name}`).join(', ')],
    ].filter(Boolean);
    return [
      h(
        'p',
        { class: 'party-part-head' },
        h('strong', { class: 'party-part-name', text: part.name }),
        part.own && h('span', { class: 'chip', text: texts.partYou }),
        levels.length > 0 && h('span', { class: 'party-part-levels', text: levels.join(' · ') }),
      ),
      rows.length > 0 && h('dl', { class: 'status-list' }, rows.map(([label, value]) => h('div', { class: 'status-row' }, h('dt', { text: label }), h('dd', { text: value })))),
      part.items?.length > 0 &&
        h(
          'ul',
          { class: 'party-part-items' },
          part.items.map((item) =>
            h(
              'li',
              {},
              h(
                'button',
                {
                  type: 'button',
                  class: 'name-button item-name',
                  vars: { '--rarity': item.color },
                  'aria-label': t('{name}: pokaż przedmiot', { name: item.name }),
                  onClick: () => (part.own ? findSheet(item) : openSheet(itemDetails(item))),
                },
                itemSprite(item),
                item.name,
              ),
              // Worn at once in an empty slot, bought by the scrapper, or
              // lost to a full bag.
              item.worn && h('span', { class: 'chip', text: texts.partWorn }),
              item.sold && h('span', { class: 'chip chip--dashed', text: t('sprzedany') }),
              item.lost && h('span', { class: 'chip chip--dashed', text: texts.partLost }),
            ),
          ),
        ),
    ];
  }

  // A find the character still has opens like in the bag: with what wearing
  // it changes and the buttons.
  function findSheet(item) {
    const owned = ownedCopy(item);
    if (owned) {
      itemSheet(owned.item, { equipped: owned.equipped });
      return;
    }
    // What the Warsztat and the Szlifiernia made waits in the Przechowalnia:
    // in the simplified mode (1690 A) with its Moc, as on its card there, and
    // its numbers under "Szczegóły" (powerBox).
    const stored = storedCopy(item);
    const team = state.character.team ?? [];
    const card = itemDetails(stored ?? item);
    const properties = stored && simpleMode() && (classFits(stored, state.character) || team.length > 0) ? card.querySelector('.item-properties') : null;
    properties?.remove();
    const moc = properties && powerBox(() => call('GET', `/api/professions/storage/power?id=${encodeURIComponent(stored.id)}`), { team, details: [properties] });
    openSheet(
      card,
      moc && moc.box,
      h('p', { class: 'muted', text: stored ? t('Ten przedmiot czeka w Przechowalni Warsztatu i Szlifierni.') : t('Tego przedmiotu nie ma już w plecaku ani w ekwipunku.') }),
    );
    moc?.start();
  }

  function itemsSection(report) {
    if (report.items.length === 0) return null;
    return h(
      'section',
      { class: 'report-section', 'aria-labelledby': 'items-title', 'data-guide': 'report-items' },
      // Before materials, monsters also dropped items.
      h(
        'h2',
        { class: 'section-title section-title--art', id: 'items-title' },
        report.summary.materials && materialSprite('chest'),
        report.summary.materials ? t('Skrzynie skarbów ({count})', { count: report.items.length }) : t('Łupy i znaleziska ({count})', { count: report.items.length }),
      ),
      h(
        'ul',
        { class: 'item-list' },
        report.items.map((item) =>
          h(
            'li',
            {},
            h(
              'button',
              { type: 'button', class: 'item-row', onClick: () => findSheet(item) },
              itemSummary(item),
              // Bought by the scrapper at once, because the bag was full, or
              // on a Drużyna's trip lost for want of room in it.
              item.sold
                ? h('span', { class: 'chip chip--dashed', text: t('sprzedany') })
                : item.lost
                  ? h('span', { class: 'chip chip--dashed', text: partyTexts()?.partLost ?? t('sprzedany') })
                  : findMark(item),
              icon('chevron', { size: 18 }),
            ),
          ),
        ),
      ),
    );
  }

  // What beaten creatures left, and the way to the Stół rozbiórki.
  function materialsSection(report) {
    const materials = report.summary.materials ?? [];
    if (materials.length === 0) return null;
    const table = state.character.camp.buildings.find((building) => building.crafts);
    return h(
      'section',
      { class: 'report-section', 'aria-labelledby': 'materials-title' },
      h('h2', { class: 'section-title', id: 'materials-title', text: t('Materiały ({count})', { count: materials.reduce((sum, material) => sum + material.count, 0) }) }),
      h(
        'ul',
        { class: 'craft-list' },
        materials.map((material) =>
          h(
            'li',
            { class: 'craft-row' },
            h('span', { class: 'craft-art' }, materialIcon(material)),
            h(
              'span',
              { class: 'craft-text' },
              h('span', { class: 'item-name', vars: { '--rarity': material.color }, text: `${material.name} ×${formatNumber(material.count)}` }),
              h('span', { class: 'item-meta', text: t('daje: {what}', { what: `${material.part} ×${formatNumber(material.count)}` }) }),
            ),
          ),
        ),
      ),
      table &&
        h(
          'a',
          { class: 'button button--world', href: `#/oboz/${table.id}` },
          table.level > 0 ? t('Przerób na stole: {name}', { name: table.name }) : t('Zbuduj w obozie: {name}', { name: table.name }),
        ),
    );
  }

  // The narrator lights the button with the whole account under it, and
  // unfolds the account first ("unfold"). Its lines say when on the way
  // each came, on an exploration only: a fight with its report at once (a
  // Wieża, a Portal, the Sala prób, the Labirynt, a party event: `minutes`
  // 0) has no way to tell of.
  function accountSection(report) {
    const list = h(
      'ol',
      { class: 'account', hidden: true, 'data-guide': 'report-account' },
      report.entries.map((entry) => h('li', {}, report.minutes > 0 && h('span', { class: 'account-time', text: formatOffset(entry.t) }), h('span', { text: entry.text }))),
    );
    const show = (open) => {
      list.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    };
    const toggle = h('button', {
      type: 'button',
      class: 'button button--world',
      'data-guide': 'report-account',
      'aria-expanded': false,
      text: t('Pełna relacja ({entries})', { entries: countOf(report.entries.length, 'wpis', 'wpisy', 'wpisów') }),
      onClick: () => show(list.hidden),
    });
    toggle.addEventListener('unfold', () => show(true));
    return h('section', { class: 'report-section' }, toggle, list);
  }

  // `trip`: that of "Wyrusz ponownie", null where it is not on show.
  function renderHuntAgain(trip) {
    const kind = report.flash ? 'flash' : report.quick ? 'quick' : null;
    const hunts = kind && huntsOfKind(kind);
    huntAgainBox.hidden = !(fresh && hunts && !state.character.activity);
    const next = trip && !huntAgainBox.hidden && hunts.left > 0 ? { ...trip, quick: true } : null;
    huntThreat.show(next);
    if (huntAgainBox.hidden) {
      fill(huntAgainBox);
      return;
    }
    // With the choices the hunt set out with, as "Wyrusz ponownie" (#359).
    const asked = report.again ?? null;
    const choices = (along) => ({
      areaId: report.areaId ?? report.regionId,
      ...boxesOf(asked),
      ...keptSupplies(state.character, report.minutes),
      ...(asked?.scout && !along && { scout: asked.scout, ...(asked.scoutAlso && { scoutAlso: asked.scoutAlso }) }),
      ...pactOf(asked),
      ...(along && { along: true }),
    });
    // Not before the Przymierze is known, as "Wyrusz ponownie" (null: the
    // player stayed); without its echoes after "Z towarzyszami".
    const echoes = () => (isUnlocked('party') ? partyEchoes((anew) => (!anew && partyAsked) || askParty(), { alone: asked?.pact === false }) : Promise.resolve([]));
    fill(
      huntAgainBox,
      next && huntThreat.element,
      h(
        'div',
        { class: 'quick-hunt-row' },
        h('button', {
          type: 'button',
          class: 'button button--system quick-hunt-one',
          'data-guide': 'report-hunt-again',
          text: t('Poluj jeszcze raz'),
          disabled: hunts.left === 0 || huntsRunning(),
          onClick: (event) =>
            withButton(event.currentTarget, async () => {
              const going = await echoes();
              if (!going) return;
              await huntOnce(kind, choices, going.length > 0, navigate);
            }),
        }),
        huntManyButton(kind, choices, echoes, navigate),
      ),
      h('p', { class: 'muted report-hunt-left', text: huntsLeftText(kind) }),
    );
  }

  function renderActions() {
    // The points to give anew come next, once this report is looked through
    // (stat-points.js): nothing else can be done until then.
    if (lootFirst()) {
      huntAgainBox.hidden = true;
      againBar.hidden = false;
      for (const line of [againThreat, huntThreat]) line.show(null);
      fill(
        againBar,
        h('p', { class: 'points-trip', text: t('Obejrzyj łupy, a potem rozdaj punkty.') }),
        h('button', { type: 'button', class: 'button button--system', text: t('Rozdaj punkty na nowo'), onClick: goToPoints }),
      );
      fill(actionBox);
      return;
    }
    const character = state.character;
    const idle = !character.activity;
    // A member of a Drużyna with copies to take sets out again with them,
    // as "Wyrusz" with "Z drużyną" ticked (every member since 1.12.2026,
    // parties.js); in a party otherwise the button says the trip goes
    // without the party (a player's bug report, 12.11.2026: „Po wyruszeniu
    // na wyprawę z drużyną czasem nie załącza się jazda w 2 tylko solo”),
    // and asks before it does (partyEchoes).
    // The choices the trip set out with (#359; the server's `again`, none
    // on a report of before 0.7.66): "Wyrusz ponownie" sets out with
    // exactly these, the Przymierze's echoes too, which stay home only
    // after "Z towarzyszami" (`pact` false).
    const asked = report.again ?? null;
    const along = asked?.pact !== false && partyCopies(party).length > 0;
    const place = { area: report.areaName ?? report.regionName, time: formatMinutes(report.minutes) };
    // [Bractwa]
    // None after the Łowisko's hunt (#366): its next creature is chosen
    // on the Łowisko.
    // [/Bractwa]
    const again =
      idle &&
      // [Bractwa]
      !report.quarry &&
      // [/Bractwa]
      character.huntDurations.includes(report.minutes) &&
      h('button', {
        type: 'button',
        class: 'button button--system',
        // The condensed report has the place and the time over it.
        text: compactReport()
          ? along
            ? t('Wyrusz ponownie z przymierzem')
            : party
              ? t('Wyrusz ponownie bez przymierza')
              : t('Wyrusz ponownie')
          : along
            ? t('Wyrusz ponownie z przymierzem: {area}, {time}', place)
            : party
              ? t('Wyrusz ponownie bez przymierza: {area}, {time}', place)
              : t('Wyrusz ponownie: {area}, {time}', place),
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            // Not before the Drużyna is known: a tap in the first moment
            // would set out alone. With the echoes of the Przymierze by
            // default, and without them only after a question: when none
            // fits by class level, or the Przymierze did not load even when
            // asked anew (partyEchoes; gracz (poz. 254), 2.12.2026: „nie
            // wczytało mi przymierza tylko wrzuciło towarzyszy”, and the
            // author: „Wyrusz ponownie nie wczytało Przymierza”). Null: the
            // player stayed.
            const echoes = isUnlocked('party') ? await partyEchoes((anew) => (!anew && partyAsked) || askParty(), { alone: asked?.pact === false }) : [];
            if (!echoes) return;
            const answer = await setOutTrip(echoes.length > 0, (going) => ({
              areaId: report.areaId ?? report.regionId,
              minutes: report.minutes,
              // The boxes of "Opcje wyprawy" as the trip set out with them,
              // and on a report of before 0.7.66 as this browser keeps them.
              ...boxesOf(asked),
              // The potions and the meal of "Opcje wyprawy" as this browser
              // keeps them for the character (each its own, like the boxes
              // above and below: state.js, keptChoice; gracz, 26.11.2026),
              // as "Wyrusz" sends them, alone and with the Drużyna (gracz
              // (poz. 202), 26.11.2026: „Jak jesteś liderem drużyny i
              // klikasz powtórz wyprawę, to nie dodaje z automatu
              // jedzenia”), whose copies take none (1.12.2026).
              ...keptSupplies(state.character, report.minutes),
              ...challengeOf(asked, character),
              // The creature the Strażnica tracked, on a trip alone.
              ...(asked?.scout && !going && { scout: asked.scout, ...(asked.scoutAlso && { scoutAlso: asked.scoutAlso }) }),
              ...pactOf(asked),
            }));
            // With the toast of the echoes that went (setOutTrip); kept for
            // „Powtórz ostatnią” in „Twoja wyprawa” (1575).
            if (!answer) return;
            rememberTrip(report.areaId ?? report.regionId, report.minutes, character, asked?.pact);
            navigate('#/walka');
          }),
      });
    const waiting = character.activity && activityFinished(character.activity);
    const scrap =
      idle &&
      character.bag.length > 0 &&
      h('button', { type: 'button', class: 'button button--world', onClick: scrapperSheet, text: t('Sprzedaj zbędne przedmioty u złomiarza') });
    const held = Boolean(again) && introOver(character);
    const trip = held ? { areaId: report.areaId ?? report.regionId, minutes: report.minutes, ...boxesOf(asked), ...challengeOf(asked, character), along: asked?.pact !== false } : null;
    againThreat.show(trip);
    // And that the meal will not last it (ticket #0015).
    const meal = held && mealEnds(character, report.minutes);
    fill(againBar, held && [againThreat.element, meal && h('p', { class: 'trip-meal', text: meal }), again]);
    againBar.hidden = !held;
    renderHuntAgain(trip);
    fill(
      actionBox,
      report.tower && h('a', { class: 'button button--system', href: '#/wieze', text: t('Wróć do Wież') }),
      // A room of the Labirynt goes back to its board, where the next room
      // waits (labyrinth.js; the code review, 13.11.2026: it led to the
      // Sala prób's door, a tap away from the board); a trial to the trials,
      // a tab of the Sala prób where the character has the Labirynt
      // (screens/settlement.js).
      report.labyrinth && h('a', { class: 'button button--system', href: LABYRINTH_BOARD, text: t('Wróć do Labiryntu') }),
      report.portal && h('a', { class: 'button button--system', href: '#/portale', text: t('Wróć do Portali') }),
      report.hall && h('a', { class: 'button button--system', href: unlockInfo('labyrinth') && isUnlocked('labyrinth') ? '#/osada/trial-hall/trials' : '#/osada/trial-hall', text: t('Wróć do Sali prób') }),
      !held && again,
      scrap,
      waiting && h('a', { class: 'button button--system', href: '#/walka', text: t('Kolejny raport czeka na odbiór') }),
      h('a', { class: 'button button--world', href: '#/postac', text: t('Postać i plecak') }),
      h('a', { class: 'button button--world', href: '#/dziennik', text: t('Dziennik') }),
    );
  }

  render();
  if (!report) load();
  return {
    // A change of the character (e.g. a new hunt) only changes the buttons.
    update: () => {
      if (report) renderActions();
    },
    tick: (now) => {
      for (const line of [againThreat, huntThreat]) line.tick(now);
    },
    unmount: () => {
      gone = true;
      arena?.stop();
    },
  };
}
