// Wieści z wyprawy (1581 A; the author's choice, 8.12.2026; the server's
// huntNewsView in hunts.js, the engine's hunt-news.js; DECISIONS.md): on the
// Walka screen while the character is on its way, what it has met so far,
// newest first: each fight with how it went and the HP it left, each find,
// and when the next news comes. Asked of the server as the screen shows the
// exploration and again once the next news is due; kept between the
// screen's renders. An exploration that set out before the news has none:
// the card stays hidden. It folds under its title (foldPart, as left on
// this device), and stands under "Przewiń" and "Przerwij eksplorację" (the
// author, 9.12.2026: „Przycisk Przewiń i Przerwij eksplorację powinien być
// nad Wieściami z wyprawy, które też powinno móc się zwinąć”).

import { goldArt, itemSprite, materialSprite, monsterSprite, resourceArt, timePointsArt } from './art.js';
import { fill, h, icon } from './dom.js';
import { formatMinutes, timeFormat } from './format.js';
import { t } from './i18n.js';
import { call, state } from './state.js';
import { foldPart } from './ui.js';

// The last answer, of one exploration (`key`): { key, news, asking, failedAt }.
let kept = null;
// The card on the screen, of the screen's last render: { key, show }.
let current = null;
// A moment after the next news is due before asking, so the server has it.
const AFTER_MS = 1500;
// How long a question that failed waits before the next.
const RETRY_MS = 30000;

const keyOf = (activity) => `${state.character?.name}:${activity.startedAt}:${activity.endsAt}`;

// A row: its time, its picture and its words.
const row = (at, art, text, extra = '') => h('li', { class: `hunt-news-item${extra}` }, h('time', { text: timeFormat.format(new Date(at)) }), h('span', { class: 'hunt-news-art' }, art), text);

// A fight's creatures: „Bóbr”, „2 × Chmara komarów”, „Wilk, 2 × Kruk”.
const foesText = (foes) => foes.map((foe) => (foe.count > 1 ? `${foe.count} × ${foe.name}` : foe.name)).join(', ');

function fightRow(item) {
  const result = item.won === true ? t('Wygrana.') : item.won === false ? t('Przegrana.') : t('Odwrót.');
  const detail =
    item.end === 'fainted'
      ? state.character?.oak?.kept
        ? t('Postać mdleje. Z łupów tej wyprawy ocaleje ćwierć.')
        : t('Postać mdleje, a łupy z tej wyprawy przepadają.')
      : item.end === 'escaped'
        ? t('Postać wycofuje się i wraca do obozu.')
        : t('Zostało {hp}% HP.', { hp: item.hp });
  return row(
    item.at,
    monsterSprite(item.foes[0]?.monsterId) ?? icon('sword', { size: 26 }),
    h(
      'p',
      {},
      h('b', { text: t('Walka {number} z {count}: {foes}.', { number: item.number, count: item.of, foes: foesText(item.foes) }) }),
      ' ',
      h('span', { class: `hunt-news-result hunt-news-result--${String(item.won)}`, text: result }),
      h('small', { text: detail }),
      !item.end && h('span', { class: 'hunt-news-hp', 'aria-hidden': 'true' }, h('i', { style: { width: `${item.hp}%` } })),
    ),
  );
}

const findArt = (item) =>
  item.find === 'gold'
    ? goldArt(32)
    : item.find === 'chest'
      ? ((item.base && itemSprite({ base: item.base })) ?? materialSprite('chest') ?? icon('chest', { size: 26 }))
      : item.find === 'resource'
        ? (resourceArt(item.resource, 32) ?? icon('leaf', { size: 26 }))
        : item.find === 'time'
          ? timePointsArt(32)
          : icon('eye', { size: 26 });

const findRow = (item) => row(item.at, findArt(item), h('p', { text: item.text }));

function nextRow(next) {
  const text = next.kind === 'fight' ? t('Następna wieść: walka {number} z {count}.', { number: next.number, count: next.of }) : t('Następna wieść: znalezisko.');
  return row(next.at, icon('hourglass', { size: 26 }), h('p', { text }), ' hunt-news-item--next');
}

const startRow = (activity, startedAt) =>
  row(
    startedAt,
    icon('tent', { size: 26 }),
    h('p', {}, t('Wyruszasz z obozu.'), h('small', { text: t('Cel: {area}, {time}.', { area: activity.areaName, time: formatMinutes(activity.minutes) }) })),
  );

// The last of the news in a few words, for the condensed screen: { art,
// title, note }, or null before the first.
export function lastNews(news) {
  const item = news?.items.at(-1);
  if (!item) return null;
  if (item.kind !== 'fight') return { art: findArt(item), title: item.text, note: null };
  const result = item.won === true ? t('Wygrana.') : item.won === false ? t('Przegrana.') : t('Odwrót.');
  return {
    art: monsterSprite(item.foes[0]?.monsterId) ?? icon('sword', { size: 26 }),
    title: t('Walka {number} z {count}: {foes}.', { number: item.number, count: item.of, foes: foesText(item.foes) }),
    note: item.end ? result : `${result} ${t('Zostało {hp}% HP.', { hp: item.hp })}`,
  };
}

// The card of the exploration on its way (`activity`, the character's), and
// its `tick`, for the screen's every second. `onFaint`: called once the
// news tell a faint, after which the exploration can no longer be called
// back (hunts.js: cancelHunt). `onShow` hears every answer shown, and `list`
// is the list alone, for the condensed screen (explore-compact.js).
export function newsCard(activity, { onFaint, onShow } = {}) {
  const key = keyOf(activity);
  const list = h('ol', { class: 'hunt-news-list' });
  const element = h(
    'section',
    { class: 'card hunt-news', 'aria-labelledby': 'hunt-news-title', hidden: true },
    foldPart({ key: 'hunt-news', title: t('Wieści z wyprawy'), card: true, id: 'hunt-news-title' }, list),
  );
  const mine = () => (kept?.key === key ? kept : null);

  function show(news) {
    element.hidden = !news;
    if (!news) return;
    const items = [...news.items].reverse().map((item) => (item.kind === 'fight' ? fightRow(item) : findRow(item)));
    fill(list, ...(news.next ? [nextRow(news.next)] : []), ...items, startRow(activity, news.startedAt));
    onShow?.(news);
    if (onFaint && news.items.some((item) => item.end === 'fainted')) onFaint();
  }

  // The answer goes to the card on the screen then: the screen may have
  // been drawn again meanwhile.
  async function ask() {
    const before = mine();
    if (before?.asking) return;
    kept = { key, news: before?.news ?? null, asking: true, failedAt: 0 };
    try {
      const answer = await call('GET', '/api/hunts/news');
      kept = { key, news: answer.news ?? null, asking: false, failedAt: 0 };
    } catch {
      kept = { key, news: before?.news ?? null, asking: false, failedAt: Date.now() };
    }
    if (current?.key === key) current.show(kept.news);
  }

  current = { key, show };
  const known = mine();
  if (known?.news) show(known.news);
  if (!known || (!known.news && !known.asking && known.failedAt)) ask();

  return {
    element,
    list,
    tick(now) {
      const last = mine();
      if (!last || last.asking) return;
      if (last.failedAt) {
        if (Date.now() - last.failedAt > RETRY_MS) ask();
        return;
      }
      const next = last.news?.next;
      if (next && now >= next.at + AFTER_MS) ask();
    },
  };
}
