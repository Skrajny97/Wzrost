// The journal: past reports of explorations and gatherings, and the history
// of System messages. Its texts are written in Polish and shown in the
// page's language (t(), i18n.js).

import { areaArtUrl, goldArt, journalArt, placeArt, squareArt } from '../art.js';
import { fill, h } from '../dom.js';
import { formatMinutes, formatNumber, timeFormat } from '../format.js';
import { language, t } from '../i18n.js';
import { partRow } from '../part-row.js';
import { pocketRow } from '../pockets.js';
import { call, serverNow, state, unlockInfo } from '../state.js';
import { systemPanel } from '../ui.js';
import { workSummaryText } from './professions.js';
import { cultivationRowMeta } from '../cultivation.js';

// The names below are shown through t(), as the page loads its English
// after this module.
const RESULT_NAMES = { success: 'sukces', fainted: 'porażka', escaped: 'porażka' };
// A profession's work, by the kind of its report, and its chip.
const WORK_CHIPS = { herbs: 'zbieranie', potions: 'warzenie', items: 'wyrób', minerals: 'kopanie', jewels: 'szlifiernia', fish: 'połów', crops: 'uprawa', dishes: 'gotowanie' };

// The scene of a profession's work, the square of its tile on the Profesje.
const WORK_SCENES = { herbs: 'herbalism', potions: 'alchemy', items: 'crafting', minerals: 'mining', jewels: 'jewelcrafting', fish: 'fishing', crops: 'farming', dishes: 'cooking' };

// The picture of where a report is from, as a CSS url: the inner region, the portal, the
// Wieża, the Labirynt or the profession; the map of the Eksploracja for a place gone since.
function sceneOf(report) {
  const url = (address) => (address ? `url("${address}")` : null);
  const scene =
    report.kind === 'cultivation'
      ? url(squareArt('combat-cultivation'))
      : WORK_SCENES[report.kind]
        ? url(squareArt(`professions-${WORK_SCENES[report.kind]}`))
        : report.labyrinth
          ? url(placeArt('labyrinth'))
          : report.tower
            ? url(placeArt(`tower-${report.tower.id}`))
            : report.portal
              ? url(placeArt(`portal-${report.portal.id}`))
              : areaArtUrl(report.area);
  return scene ?? url(squareArt('combat-explore'));
}

// The reports by day, under "Dziś", "Wczoraj" or the date, and a pocket for
// each of their kinds, remembered on this device (the author: 317 A).
const FILTERS = [
  ['all', 'Wszystko'],
  ['hunts', 'Wyprawy'],
  ['portals', 'Portale'],
  ['towers', 'Wieże'],
  ['labyrinth', 'Labirynt'],
  ['work', 'Profesje'],
];
// The Labirynt's filter only where the game has it (its unlock in the content).
const shownFilters = () => FILTERS.filter(([id]) => id !== 'labyrinth' || unlockInfo('labyrinth'));
const FILTER_KEY = 'insight.journalFilter';
// The Dziennik's line of a Drużyna's shared report (data/community.json).
const partyListed = () => state.content.community?.party?.texts?.listed ?? null;
const kindOf = (report) => (report.labyrinth ? 'labyrinth' : report.tower ? 'towers' : report.portal ? 'portals' : WORK_CHIPS[report.kind] ? 'work' : 'hunts');
const dayKey = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' });
// "6 listopada", or "6 November" in English, made once for each language.
const dayNames = new Map();
function dayName(ms) {
  const lang = language();
  if (!dayNames.has(lang)) dayNames.set(lang, new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'pl-PL', { day: 'numeric', month: 'long' }));
  return dayNames.get(lang).format(ms);
}

function dayHeading(ms) {
  const key = dayKey.format(ms);
  const now = serverNow();
  if (key === dayKey.format(now)) return t('Dziś');
  if (key === dayKey.format(now - 86400000)) return t('Wczoraj');
  return dayName(ms);
}

// `list` by day, in its order, newest first.
function byDay(list) {
  const days = [];
  for (const one of list) {
    const heading = dayHeading(one.createdAt);
    if (days.at(-1)?.heading !== heading) days.push({ heading, list: [] });
    days.at(-1).list.push(one);
  }
  return days;
}

function loadFilter() {
  try {
    const kept = localStorage.getItem(FILTER_KEY);
    return FILTERS.some(([id]) => id === kept) ? kept : 'all';
  } catch {
    return 'all';
  }
}

export function mountJournal(container, { params }) {
  const tab = params.tab === 'system' ? 'system' : 'reports';
  let reports = null;
  let error = null;
  let filter = loadFilter();

  async function load() {
    try {
      reports = (await call('GET', '/api/reports')).reports;
    } catch (failure) {
      error = failure.message;
    }
    render();
  }

  function render() {
    fill(container,
      h('div', { class: 'page-heading' }, h('h1', { class: 'page-title', tabindex: '-1', text: t('Dziennik') })),
      partRow(
        [
          { id: 'reports', name: t('Raporty'), art: 'journal-reports' },
          { id: 'system', name: 'System', art: 'journal-system' },
        ],
        { open: tab, label: t('Część dziennika'), onPick: (id) => (location.hash = id === 'system' ? '#/dziennik/system' : '#/dziennik') },
      ),
      error ? systemPanel(error) : reports === null ? h('p', { class: 'muted', text: t('Wczytywanie…') }) : tab === 'reports' ? reportList() : systemList(),
    );
  }

  function reportList() {
    if (reports.length === 0) return h('p', { class: 'muted', text: t('Brak raportów. Wyrusz na pierwszą eksplorację w zakładce Walka.') });
    const shown = reports.filter((report) => filter === 'all' || kindOf(report) === filter);
    const pockets = shownFilters().map(([id, label]) => {
      const count = id === 'all' ? reports.length : reports.filter((report) => kindOf(report) === id).length;
      return { id, name: t(label), art: () => journalArt(id), count: formatNumber(count), words: formatNumber(count) };
    });
    const filters = pocketRow({
      pockets,
      chosen: pockets.some(({ id }) => id === filter) ? filter : 'all',
      label: t('Rodzaj raportów'),
      look: 'journal-pockets',
      named: true,
      onPick: (id) => {
        filter = id;
        try {
          localStorage.setItem(FILTER_KEY, id);
        } catch {
          // Remembered for this visit only.
        }
        render();
      },
    });
    if (shown.length === 0) return [filters, h('p', { class: 'muted', text: t('Nie ma tu jeszcze takich raportów.') })];
    return [filters, byDay(shown).map((day) => h('section', { class: 'journal-days' }, h('h2', { class: 'journal-day', text: day.heading }), reportRows(day.list)))];
  }

  // The report's name: a party event's title (party-events.js), the Labirynt's room, the
  // Wieża's floor, the portal's stages, the place of a trial, or the region and how long.
  function titleOf(report) {
    if (report.partyEvent) return report.partyEvent.title;
    if (report.labyrinth) return t('Labirynt · {level} · {room}', { level: report.labyrinth.levelName, room: report.labyrinth.typeName });
    if (report.tower) return t('{tower} · piętro {floor}', { tower: report.tower.name, floor: report.tower.floor });
    // A series of stages at one tap: the stages fought.
    if (report.portal) return report.portal.series ? `${report.portal.name} · ${report.portal.series.range}` : t('{portal} · stopień {stage}', { portal: report.portal.name, stage: report.portal.stage });
    if (report.hall) return t('Sala prób · {area}', { area: report.hall.areaName });
    if (report.kind === 'cultivation') return t('Kultywacja');
    return `${report.areaName ?? report.regionName ?? report.placeName} · ${formatMinutes(report.minutes).replaceAll(' ', '\u00a0')}`;
  }

  // How it ended: a floor of a Wieża and a portal's stage are won or lost, not explored.
  function resultOf(report) {
    if (report.result !== 'success') return t(RESULT_NAMES[report.result] ?? 'porażka');
    if (report.portal) return report.portal.series?.chip ?? t('pokonany');
    if (report.labyrinth) return t('zdobyta');
    if (report.tower) return t('zdobyte');
    if (report.hall) return t('zdana');
    return t('sukces');
  }

  const gold = (amount) => h('span', { class: 'journal-gold' }, goldArt(16), h('span', { 'aria-label': t('{gold} złota', { gold: formatNumber(amount) }), text: formatNumber(amount) }));
  const xpWords = (amount) => h('span', { text: `+${formatNumber(amount)} XP` });

  // What it brought, on one line.
  function gainsOf(report) {
    if (report.kind === 'cultivation') return cultivationRowMeta(report);
    if (WORK_CHIPS[report.kind]) return h('span', { class: 'report-row-meta' }, h('span', { class: `chip chip--${report.kind}`, text: t(WORK_CHIPS[report.kind]) }), xpWords(report.xp), h('span', { text: `${report.professionName} ${report.professionLevel}` }));
    const chip = h('span', { class: `chip chip--${report.result}`, text: resultOf(report) });
    // After a faint the exploration brought nothing (651 C), or with the oak's Ocalone łupy
    // a quarter, and cost XP.
    if (report.forfeit) {
      const lost = h('span', { class: 'journal-lost', text: `−${formatNumber(report.penalty ?? 0)} XP` });
      return h('span', { class: 'report-row-meta' }, chip, lost, report.kept ? gold(report.gold) : h('span', { text: t('łupy przepadły') }));
    }
    if (report.portal) return h('span', { class: 'report-row-meta' }, chip, report.result === 'success' && h('span', { text: report.portal.loot }));
    return h('span', { class: 'report-row-meta' }, chip, report.xp > 0 && xpWords(report.xp), report.gold > 0 && gold(report.gold));
  }

  function reportRows(list) {
    return h(
      'ul',
      { class: 'report-list journal-list' },
      list.map((report) =>
        h(
          'li',
          {},
          h(
            'a',
            { class: `report-row journal-tile${report.result && report.result !== 'success' ? ' journal-tile--lost' : ''}`, href: `#/raport/${report.id}` },
            h('span', { class: 'journal-scene', vars: { '--scene': sceneOf(report) }, 'aria-hidden': 'true' }),
            h(
              'span',
              { class: 'report-row-main' },
              h('span', { class: 'journal-line' }, h('span', { class: 'report-row-title', text: titleOf(report) }), h('span', { class: 'report-row-date', text: timeFormat.format(new Date(report.createdAt)) })),
              gainsOf(report),
              WORK_CHIPS[report.kind] && h('span', { class: 'report-row-herbs', text: workSummaryText(report) }),
              // A Drużyna's trip of before 1.12.2026 claimed once for
              // everyone, and by whom, still kept in the Dziennik.
              report.partyClaim && partyListed() && h('span', { class: 'report-row-herbs', text: partyListed().replace('{name}', report.partyClaim.by) }),
              report.bestFind && h('span', { class: 'item-name', vars: { '--rarity': report.bestFind.color }, text: report.bestFind.name }),
            ),
          ),
        ),
      ),
    );
  }

  function systemList() {
    const messages = reports.flatMap((report) => (report.system ?? []).map((text) => ({ text, createdAt: report.createdAt })));
    if (messages.length === 0) return h('p', { class: 'muted', text: t('System nie wysłał jeszcze żadnych komunikatów.') });
    return byDay(messages).map((day) =>
      h(
        'section',
        { class: 'journal-days' },
        h('h2', { class: 'journal-day', text: day.heading }),
        h(
          'ul',
          { class: 'system-history journal-list' },
          day.list.map((message) =>
            h(
              'li',
              { class: 'system-history-item' },
              h('span', { class: 'system-text', text: message.text }),
              h('span', { class: 'system-history-date', text: timeFormat.format(new Date(message.createdAt)) }),
            ),
          ),
        ),
      ),
    );
  }

  render();
  load();
  return {};
}
