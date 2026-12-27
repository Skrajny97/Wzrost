// Szybkie Polowanie and Błyskawiczne polowanie once more at one tap, and all
// of a kind still left at one tap (a player's idea, 6.12.2026: „Przydałaby
// się możliwość zrobienia kilku na raz, bądź wykonania od razu kolejnego -
// zamiast za każdym razem wracać i zjeżdżać na spód strony”): from the
// Walka's box under "Wyrusz" (screens/combat.js) and from the top of a
// fresh hunt's report (screens/report.js). The bulk goes one after another
// as so many taps would, each answered by the server as one tap's
// (/api/hunts/quick, src/server/hunts.js), and one sheet sums them up with
// a way to each report (bulk.js, as the bulk buttons of 1491 B).

import { bulkSheet, repeated } from './bulk.js';
import { h, icon } from './dom.js';
import { dateTimeFormat, formatNumber } from './format.js';
import { t } from './i18n.js';
import { call, reportCache, setCharacter, state } from './state.js';
import { closeSheet, withButton } from './ui.js';
import { setOutTrip } from './screens/party.js';

const PATHS = { path: '/api/hunts/quick', partyPath: '/api/hunts/quick' };

// The kind's count as the character has it ({ left, count, minutes,
// refillHours, backAt }), or null while the kind is not open.
export function huntsOfKind(kind, character = state.character) {
  const quick = character?.quickHunts;
  if (!quick) return null;
  return kind === 'flash' ? (quick.flash ?? null) : quick;
}

// What one hunt sends: `choices(along)` with the kind.
const bodyOf = (kind, choices) => (along) => ({ ...choices(along), ...(kind === 'flash' && { kind: 'flash' }) });

// How many of the kind are left, or when they come back once all are used.
export function huntsLeftText(kind, character = state.character) {
  const hunts = huntsOfKind(kind, character);
  if (!hunts) return '';
  if (hunts.left > 0) return t('Zostało: {left} z {all}.', { left: hunts.left, all: hunts.count });
  const when = hunts.backAt ? dateTimeFormat.format(new Date(hunts.backAt)) : '';
  return kind === 'flash' ? t('Błyskawiczne polowania się skończyły. Wrócą {when}.', { when }) : t('Szybkie Polowania się skończyły. Wrócą {when}.', { when });
}

// While hunts go (one, or all at one tap), the screens' buttons for them
// stand disabled: each hunt's character redraws the screen under them, and
// a tap on its fresh buttons would start more beside them.
let running = false;
export const huntsRunning = () => running;

// `work()` alone, null while other hunts go.
async function alone(work) {
  if (running) return null;
  running = true;
  try {
    return await work();
  } finally {
    running = false;
  }
}

// One hunt of `kind` ("quick" or "flash"), with the echoes of the
// Przymierze when `along` (setOutTrip asks before it goes without them),
// its report opened at once as a fresh one. False when the player stayed.
export async function huntOnce(kind, choices, along, navigate) {
  const answer = await alone(() => setOutTrip(along, bodyOf(kind, choices), PATHS));
  if (!answer) return false;
  const { report } = answer;
  reportCache.set(String(report.id), report);
  state.freshReport = String(report.id);
  navigate(`#/raport/${report.id}`);
  return true;
}

// All of `kind` still left, one after another. The first goes as one tap
// (with the question when the echoes are refused, and the toast of who
// went); the others as it went, with the echoes or without them. One sheet
// sums them up: each hunt's result, place, XP and gold and its best find,
// with „Raport” to open it; then all of them together and what is left.
// `done()` runs once the sheet closes.
export async function huntMany(kind, choices, along, navigate, done = null) {
  const hunts = huntsOfKind(kind);
  if (!hunts || hunts.left === 0) return;
  let withEchoes = along;
  const body = bodyOf(kind, choices);
  const went = await alone(() =>
    repeated(hunts.left, async (index) => {
      const answer = index === 0 ? await setOutTrip(along, body, PATHS) : await call('POST', PATHS.path, body(withEchoes));
      if (!answer) return null;
      // Echoes went with the first: so with the others (`went`, the
      // server's word on who went; none after the player chose to go alone).
      if (index === 0) withEchoes = along && Array.isArray(answer.went);
      reportCache.set(String(answer.report.id), answer.report);
      return answer.report;
    }),
  );
  if (!went) return;
  // The screen once more with its buttons free (huntsRunning).
  setCharacter(state.character);
  const { done: reports, error } = went;
  if (reports.length === 0) {
    if (error) throw error;
    return;
  }
  const badges = { success: t('Udane'), fainted: t('Porażka'), escaped: t('Porażka') };
  const kinds = { success: 'win', fainted: 'loss', escaped: 'loss' };
  const sum = (pick) => reports.reduce((total, report) => total + (pick(report.summary) ?? 0), 0);
  bulkSheet({
    title: kind === 'flash' ? t('Błyskawiczne polowania') : t('Szybkie Polowania'),
    rows: reports.map((report) => {
      const { summary } = report;
      const best = summary.forfeit ? null : summary.bestFind;
      return {
        badge: { text: badges[report.result] ?? report.resultText, kind: kinds[report.result] ?? 'draw' },
        title: report.areaName ?? report.regionName,
        text: summary.forfeit || t('+{xp} XP, +{gold} złota', { xp: formatNumber(summary.xp), gold: formatNumber(summary.gold) }),
        // A faint's penalty, as the report's own row says it.
        sub:
          summary.penalty > 0
            ? `${t('Kara za porażkę')}: ${t('−{xp} XP postaci', { xp: formatNumber(summary.penalty) })}`
            : best
              ? t('Najlepsze znalezisko: {name}', { name: best.name })
              : null,
        action: {
          text: t('Raport'),
          icon: 'scroll',
          label: t('Raport z polowania: {place}', { place: report.areaName ?? report.regionName }),
          onClick: () => {
            closeSheet();
            navigate(`#/raport/${report.id}`);
          },
        },
      };
    }),
    total: t('Razem: +{xp} XP postaci, +{classXp} XP klasy, +{gold} złota.', {
      xp: formatNumber(sum((summary) => (summary.forfeit ? 0 : summary.xp))),
      classXp: formatNumber(sum((summary) => (summary.forfeit ? 0 : (summary.classXp ?? summary.xp)))),
      gold: formatNumber(sum((summary) => (summary.forfeit ? 0 : summary.gold))),
    }),
    notes: [huntsLeftText(kind)],
    error,
    onClose: done,
  });
}

// „Poluj {count} razy” for all of `kind` still left, from two of them;
// `echoes()` gives the echoes that go, as "Wyrusz" asks for them (null: the
// player stayed).
export function huntManyButton(kind, choices, echoes, navigate, { className = '', done = null } = {}) {
  const hunts = huntsOfKind(kind);
  if (!hunts || hunts.left < 2) return null;
  return h(
    'button',
    {
      type: 'button',
      class: `button button--world quick-hunt-many${className ? ` ${className}` : ''}`,
      disabled: running,
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          const going = await echoes();
          if (!going) return;
          await huntMany(kind, choices, going.length > 0, navigate, done);
        }),
    },
    icon('swords', { size: 16 }),
    h('span', { text: t('Poluj {count} razy', { count: hunts.left }) }),
  );
}
