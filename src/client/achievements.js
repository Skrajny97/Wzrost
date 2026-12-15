// Osiągnięcia (1030; the author: „Osiągnięcia z tytułami”, „wszystko super
// wymyślone”; the list and the window 1036.1–1036.2 accepted, the title
// only in the profile and the Ranking: 1036.3 B): long goals in groups, each
// with a title to wear and a small reward. Each shows a picture the game
// already has (a creature, an item, a profession, an icon, an Andrzejki
// omen), so no new icons. They have a page of their own, opened from their
// square on the Postać's board (#368, character-board.js; the author,
// 15.12.2026: „kafelek "Osiągnięcia" […] dostanie osobny kafelek i
// otwierać się będzie cała strona, zamiast rozwijanej listy wraz z
// osiągnięciami podzielonymi na kategorie tak jak teraz”; until then a
// window under the portrait). The page is a board of squares, one for each
// group, and a group's achievements have a page of their own under its
// square (1793; the author: „Niech kategorie będą jako osobne kafelki
// kwadratowe i po wejściu w nie dopiero osobne listy Osiągnięć. Ale na
// wyborze kategorii można kliknąć Odbierz wszystkie.”). Since
// 3.12.2026 the reward of an achievement reached waits on the page for
// "Odbierz" (and "Odbierz wszystkie" at its top, from 0.6.33 even for one,
// so no scrolling to its card: the author, „Daj przycisk Odbierz wszystkie
// na górę osiągnięć nawet jeśli jest tylko jedno do odebrania”; on the
// board since #368), and while one waits a yellow dot lights Postać in the
// menu, the square of the Osiągnięcia and the square of its group (the
// author: „Niech Achievementy też się świecą żółtą kropką a nagrody będą
// ręcznie do odebrania”).

import { itemSprite, monsterSprite, omenSprite, professionSprite, timePointsArt } from './art.js';
import { characterHeading } from './character-board.js';
import { fill, h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { fxAchievementsClaimed } from './game-fx.js';
import { t } from './i18n.js';
import { SYSTEM_POINTS_ICON } from './icons.js';
import { systemPoints } from './quests.js';
import { playSound } from './sound.js';
import { call, state } from './state.js';
import { squareDoors } from './square-doors.js';
import { timePoints } from './time.js';
import { pageHeading, toast, withButton } from './ui.js';

// The board's address, and the Polish word of each group's page under it
// (the game's addresses are Polish); a group added later without one goes
// by its id.
export const ACHIEVEMENTS_HASH = '#/postac/osiagniecia';
const GROUP_SLUGS = { combat: 'walka', lands: 'krainy', character: 'postac', professions: 'profesje', cards: 'karty', arena: 'arena', guild: 'gildia', towers: 'wieze', social: 'handel', events: 'wydarzenia' };
const groupSlug = (id) => GROUP_SLUGS[id] ?? id;

// How many of a group's achievements are reached: "3 / 11".
const groupCount = (group) => `${formatNumber(group.list.filter((one) => one.done).length)} / ${formatNumber(group.list.length)}`;

// A text of the game's data in the page's language with its {name} filled in.
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

// A reward in words: "25 Punktów Czasu, 10 Punktów Systemu".
const rewardWords = (reward) => [reward.timePoints > 0 && timePoints(reward.timePoints), reward.systemPoints > 0 && systemPoints(reward.systemPoints)].filter(Boolean).join(', ');

// How many wait, asked of the server (GET /api/achievements/waiting) at
// most every five minutes while the game is in front (app.js, every
// second), and no sooner than `within` after an answer told it (GET
// /api/character, the page's answers): a goal reached on an exploration
// lights the dot within that time, without counting the achievements at
// every action. The Postać's board asks with a minute (character-board.js).
const EVERY = 5 * 60000;
let askedAt = -Infinity;
export function checkAchievements(within = EVERY) {
  const now = Date.now();
  if (!state.character || document.hidden || now - Math.max(state.achievementsAt, askedAt) < within) return;
  askedAt = now;
  call('GET', '/api/achievements/waiting').catch(() => {});
}

// Leaving the game: the next account starts afresh.
export function forgetAchievements() {
  askedAt = -Infinity;
  state.achievementsWaiting = 0;
  state.achievementsAt = -Infinity;
}

function art(one) {
  const [kind, id] = one.art;
  const sprite =
    kind === 'monster' ? monsterSprite(id) : kind === 'item' ? itemSprite({ base: id }) : kind === 'profession' ? professionSprite(id) : kind === 'omen' ? omenSprite(id) : null;
  return sprite ?? icon(id ?? 'star', { size: 28 });
}

// An achievement on the page: its picture, name, goal, the bar of its
// count while under way, its title and reward; reached, "Odbierz" in place
// of the bar; claimed, ticked, its title to wear.
function card(one, view, { wear, claim }) {
  const reward = one.reward ?? {};
  const underWay = !one.done && !one.ready;
  return h(
    'li',
    { class: `achievement${one.done ? ' achievement--done' : ''}${one.ready ? ' achievement--ready' : ''}`, 'data-achievement': one.id },
    h('span', { class: 'achievement-art' }, art(one)),
    h(
      'div',
      { class: 'achievement-body' },
      h('p', { class: 'achievement-name' }, h('strong', { text: one.name }), one.done && h('span', { class: 'achievement-check' }, icon('check', { size: 14 }))),
      h('p', { class: 'achievement-goal', text: one.goal }),
      underWay && h('div', { class: 'bar achievement-bar' }, h('div', { class: 'bar-fill bar-fill--system', style: { width: `${Math.min(100, (one.count / Math.max(1, one.target)) * 100)}%` } })),
      underWay && h('p', { class: 'achievement-count', text: `${formatNumber(one.count)} / ${formatNumber(one.target)}` }),
      h(
        'p',
        { class: 'achievement-reward' },
        t('Tytuł: „{title}”', { title: one.title }),
        reward.timePoints > 0 && [' · ', timePointsArt(14), ` ${formatNumber(reward.timePoints)}`],
        reward.systemPoints > 0 && [' · ', icon(SYSTEM_POINTS_ICON, { size: 14 }), ` ${formatNumber(reward.systemPoints)}`],
      ),
      one.ready && h('button', { type: 'button', class: 'button quest-claim achievement-claim', text: t('Odbierz'), onClick: (event) => withButton(event.currentTarget, () => claim(one.id)) }),
      one.done &&
        (view.wornId === one.id
          ? h('p', { class: 'achievement-worn', text: t('Nosisz ten tytuł') })
          : h('button', { type: 'button', class: 'button button--world button--small', text: t('Noś ten tytuł'), onClick: (event) => withButton(event.currentTarget, () => wear(one.id)) })),
    ),
  );
}

// The rewards just claimed (`claimed`, together `reward`), with the sound
// of what is collected and a message: one achievement's title and reward,
// or several ones' rewards together.
function announce({ claimed, reward, achievements }) {
  playSound('collect');
  const words = rewardWords(reward);
  if (claimed.length === 1) {
    const [one] = claimed;
    toast(words ? t('Osiągnięcie „{name}”: tytuł „{title}” i {reward}.', { name: one.name, title: one.title, reward: words }) : t('Tytuł: „{title}”', { title: one.title }));
  } else if (words) toast(filled(achievements.texts.claimedAll, { reward: words }));
}

// The page shown (mountAchievements), drawn anew with what a claim
// answers; null once it is left.
let drawn = null;

// A claim (POST `path`), one at a time from the page, so two answers never
// come back in the wrong order and light the dot again. Refused (claimed on
// another device, the character changed meanwhile), the page is drawn anew
// as the server has it, and the refusal said (withButton).
let claiming = false;
async function claimRewards(path, body) {
  if (claiming) return;
  claiming = true;
  try {
    const data = await call('POST', path, body);
    drawn?.(data.achievements);
    announce(data);
    // The cards claimed lit (GAME_FX, game-fx.js).
    fxAchievementsClaimed(data.claimed?.map((one) => one.id));
  } catch (error) {
    await call('GET', '/api/achievements').then((data) => drawn?.(data.achievements), () => {});
    throw error;
  } finally {
    claiming = false;
  }
}

// The board: how many are reached and the title worn on its first card,
// with "Odbierz wszystkie (N)" while rewards wait, then a square for each
// group (its scene art/squares/achievements-*), its name with the gold dot
// while a reward of it waits, and how many of it are reached under it.
function boardCards(view, actions) {
  const all = view.groups.flatMap((group) => group.list);
  const done = all.filter((one) => one.done).length;
  return [
    h(
      'section',
      { class: 'card achievements-summary' },
      h('p', { text: t('Zdobyte: {done} z {all}. Każde daje tytuł, który możesz nosić w profilu i w Rankingu.', { done: formatNumber(done), all: formatNumber(all.length) }) }),
      h('p', { class: 'muted', text: view.since }),
      view.waiting > 0 &&
        h('button', {
          type: 'button',
          class: 'button quest-claim achievements-claim-all',
          text: `${t('Odbierz wszystkie')} (${formatNumber(view.waiting)})`,
          onClick: (event) => withButton(event.currentTarget, actions.claimAll),
        }),
      h(
        'p',
        { class: 'achievement-title-now' },
        t('Twój tytuł: '),
        h('strong', { text: view.worn ?? t('bez tytułu') }),
        view.worn && [' ', h('button', { type: 'button', class: 'button button--world button--small', text: t('Zdejmij'), onClick: (event) => withButton(event.currentTarget, () => actions.wear(null)) })],
      ),
    ),
    squareDoors(
      view.groups.map((group) => ({
        id: group.id,
        art: `achievements-${group.id}`,
        name: group.name,
        hash: `${ACHIEVEMENTS_HASH}/${groupSlug(group.id)}`,
        dot: group.list.some((one) => one.ready) && t('czeka do odebrania'),
        note: groupCount(group),
      })),
      { label: t('Kategorie osiągnięć'), guide: 'achievements-door', open: () => {} },
    ),
  ];
}

// A group's page: its achievements, each on its card.
const groupCards = (view, group, actions) => h('section', { class: 'card achievements-group', 'aria-label': group.name }, h('ol', { class: 'achievements' }, group.list.map((one) => card(one, view, actions))));

// The board of the achievements (#/postac/osiagniecia), with "Powrót" to
// the Postać's board, or a group's page under it (`params.group`, its
// Polish word), with "Powrót" to the board; drawn anew when a title is worn
// or a reward claimed. A word no group has shows the board.
export function mountAchievements(container, { params = {} } = {}) {
  let view = null;
  let gone = false;
  let loading = false;
  const groupOf = (next) => (params.group && next?.groups.find((group) => groupSlug(group.id) === params.group)) || null;
  const heading = (group) =>
    group
      ? pageHeading(group.name, t('Zdobyte: {count}', { count: groupCount(group) }), { back: ACHIEVEMENTS_HASH, backGuide: 'achievements-back' })
      : params.group && !view
        ? pageHeading(t('Osiągnięcia'), null, { back: ACHIEVEMENTS_HASH, backGuide: 'achievements-back' })
        : characterHeading(t('Osiągnięcia'));
  const actions = {
    wear: async (id) => {
      const data = await call('POST', '/api/achievements/title', { id });
      draw(data.achievements);
    },
    claim: (id) => claimRewards('/api/achievements/claim', { id }),
    claimAll: () => claimRewards('/api/achievements/claim-all', {}),
  };
  // Drawn anew where it was scrolled, so the achievement claimed stays in
  // sight.
  function draw(next) {
    if (gone) return;
    view = next;
    const group = groupOf(view);
    const at = window.scrollY;
    fill(container, heading(group), group ? groupCards(view, group, actions) : boardCards(view, actions));
    if (window.scrollY !== at) window.scrollTo({ top: at });
  }
  // The list as the server has it (GET /api/achievements), which tells how
  // many rewards wait too (state.js).
  function load() {
    loading = true;
    return call('GET', '/api/achievements')
      .then((data) => draw(data.achievements))
      .catch((error) => {
        if (!gone && !view) fill(container, heading(null), h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać osiągnięć.') }));
      })
      .finally(() => {
        loading = false;
      });
  }
  drawn = draw;
  fill(container, heading(null), h('p', { class: 'muted', text: t('Wczytywanie…') }));
  load();
  return {
    // A reward come to wait while the page is open (a goal reached on an
    // exploration, the count's check: app.js) shows at once; a claim's own
    // answer draws the page itself.
    update() {
      if (view && !claiming && !loading && (state.achievementsWaiting ?? 0) !== view.waiting) load();
    },
    unmount() {
      gone = true;
      if (drawn === draw) drawn = null;
    },
  };
}
