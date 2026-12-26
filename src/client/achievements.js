// Osiągnięcia (1030; the author: „Osiągnięcia z tytułami”, „wszystko super
// wymyślone”; the list and the window 1036.1–1036.2 accepted, the title
// only in the profile and the Ranking: 1036.3 B): long goals in groups, each
// with a title to wear and a small reward. Each shows a picture the game
// already has (a creature, an item, a profession, an icon, an Andrzejki
// omen), so no new icons. The window opens from the Postać tab, under the
// portrait. Since 3.12.2026 the reward of an achievement reached waits in
// the window for "Odbierz" (and "Odbierz wszystkie" at its top, from
// 0.6.33 even for one, so no scrolling to its card: the author, „Daj
// przycisk Odbierz wszystkie na górę osiągnięć nawet jeśli jest tylko jedno
// do odebrania”), and while one waits a yellow dot lights Postać in the menu
// and its "Osiągnięcia" (the author: „Niech Achievementy też się świecą
// żółtą kropką a nagrody będą ręcznie do odebrania”).

import { itemSprite, monsterSprite, omenSprite, professionSprite, timePointsArt } from './art.js';
import { h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { fxAchievementsClaimed } from './game-fx.js';
import { t } from './i18n.js';
import { SYSTEM_POINTS_ICON } from './icons.js';
import { openProfile } from './profile.js';
import { systemPoints } from './quests.js';
import { playSound } from './sound.js';
import { call, isUnlocked, state } from './state.js';
import { timePoints } from './time.js';
import { openSheet, toast, withButton } from './ui.js';

// A text of the game's data in the page's language with its {name} filled in.
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

// A reward in words: "25 Punktów Czasu, 10 Punktów Systemu".
const rewardWords = (reward) => [reward.timePoints > 0 && timePoints(reward.timePoints), reward.systemPoints > 0 && systemPoints(reward.systemPoints)].filter(Boolean).join(', ');

// The yellow dot on "Osiągnięcia" while a reward waits (screens/character.js),
// as the dots of the other things waiting to be collected; Postać's in the
// menu reads the same count (layout.js).
export const achievementsDot = () =>
  Boolean(state.character) && state.achievementsWaiting > 0 && h('span', { class: 'community-dot', role: 'img', 'aria-label': t('czeka do odebrania') });

// How many wait, asked of the server (GET /api/achievements/waiting) at
// most every five minutes while the game is in front (app.js, every
// second), and no sooner than `within` after an answer told it (GET
// /api/character, the window's answers): a goal reached on an exploration
// lights the dot within that time, without counting the achievements at
// every action. Postać asks with a minute (screens/character.js).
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

// An achievement in the window: its picture, name, goal, the bar of its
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

// The window drawn anew after a claim where it was scrolled, so the
// achievement claimed stays in sight; not once it was closed meanwhile.
function redraw(view) {
  const sheet = document.querySelector('#sheet');
  if (!sheet?.open || !sheet.querySelector('.achievements')) return;
  const at = sheet.scrollTop;
  openAchievements(view);
  sheet.scrollTop = at;
}

// A claim (POST `path`), one at a time from the page, so two answers never
// come back in the wrong order and light the dot again. Refused (claimed on
// another device, the character changed meanwhile), the window is drawn
// anew as the server has it, and the refusal said (withButton).
let claiming = false;
async function claimRewards(path, body) {
  if (claiming) return;
  claiming = true;
  try {
    const data = await call('POST', path, body);
    redraw(data.achievements);
    announce(data);
    // The cards claimed lit (GAME_FX, game-fx.js).
    fxAchievementsClaimed(data.claimed?.map((one) => one.id));
  } catch (error) {
    await call('GET', '/api/achievements').then((data) => redraw(data.achievements), () => {});
    throw error;
  } finally {
    claiming = false;
  }
}

// The window of the achievements, drawn anew when a title is worn or a
// reward claimed.
function openAchievements(view) {
  const wear = async (id) => {
    const data = await call('POST', '/api/achievements/title', { id });
    openAchievements(data.achievements);
  };
  const claim = (id) => claimRewards('/api/achievements/claim', { id });
  const claimAll = () => claimRewards('/api/achievements/claim-all', {});
  const all = view.groups.flatMap((group) => group.list);
  const done = all.filter((one) => one.done).length;
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Osiągnięcia') }),
    h('p', { class: 'sheet-text', text: t('Zdobyte: {done} z {all}. Każde daje tytuł, który możesz nosić w profilu i w Rankingu.', { done: formatNumber(done), all: formatNumber(all.length) }) }),
    h('p', { class: 'sheet-text muted', text: view.since }),
    view.waiting > 0 &&
      h('button', {
        type: 'button',
        class: 'button quest-claim achievements-claim-all',
        text: `${t('Odbierz wszystkie')} (${formatNumber(view.waiting)})`,
        onClick: (event) => withButton(event.currentTarget, claimAll),
      }),
    h(
      'p',
      { class: 'achievement-title-now' },
      t('Twój tytuł: '),
      h('strong', { text: view.worn ?? t('bez tytułu') }),
      view.worn && [' ', h('button', { type: 'button', class: 'button button--world button--small', text: t('Zdejmij'), onClick: (event) => withButton(event.currentTarget, () => wear(null)) })],
      // On the card the others open the title stands over the character's
      // description, which is written there (profile.js).
      isUnlocked('community') && [' ', h('button', { type: 'button', class: 'button button--world button--small', text: t('Opis postaci'), onClick: (event) => withButton(event.currentTarget, () => openProfile(state.character.name)) })],
    ),
    view.groups.map((group) => [h('h3', { class: 'achievement-group', text: group.name }), h('ol', { class: 'achievements' }, group.list.map((one) => card(one, view, { wear, claim })))]),
  );
}

// The window from the Postać tab.
export async function showAchievements() {
  const data = await call('GET', '/api/achievements');
  openAchievements(data.achievements);
}
