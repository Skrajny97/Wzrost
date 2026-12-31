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
// żółtą kropką a nagrody będą ręcznie do odebrania”). Since 0.8.114 there are
// about twice as many (the author, 31.12.2026: „Można tych osiągnięć i w ogole
// wielu innnych zrobić więcej.”), so the window opens on a board of squares,
// one a group, with "Odbierz wszystkie" over them, and a group's goals open
// after a tap (1793; the author, 15.12.2026: „Niech kategorie będą jako osobne
// kafelki kwadratowe i po wejściu w nie dopiero osobne listy Osiągnięć. Ale na
// wyborze kategorii można kliknąć Odbierz wszystkie.”).

import { cropSprite, dishSprite, fishSprite, herbSprite, iconArt, itemSprite, mineralSprite, monsterSprite, oakSprite, omenSprite, orderSprite, potionSprite, professionSprite, timePointsArt } from './art.js';
import { h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { fxAchievementsClaimed } from './game-fx.js';
import { t } from './i18n.js';
import { SYSTEM_POINTS_ICON } from './icons.js';
import { openProfile } from './profile.js';
import { systemPoints } from './quests.js';
import { playSound } from './sound.js';
import { squareDoors } from './square-doors.js';
import { call, isUnlocked, state } from './state.js';
import { timePoints } from './time.js';
import { foldPart, openSheet, toast, withButton } from './ui.js';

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

// Where each kind of picture an achievement names comes from; `icon` and
// whatever has no picture of its own is a line icon.
const PICTURES = {
  monster: monsterSprite,
  item: (id) => itemSprite({ base: id }),
  profession: professionSprite,
  omen: omenSprite,
  herb: herbSprite,
  fish: fishSprite,
  mineral: mineralSprite,
  crop: cropSprite,
  dish: dishSprite,
  potion: potionSprite,
  order: orderSprite,
  oak: (id) => oakSprite(id, 32),
  art: (id) => iconArt(id, 32, 'star'),
};

function art(one) {
  const [kind, id] = one.art;
  return PICTURES[kind]?.(id) || icon(id ?? 'star', { size: 28 });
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

// The group whose goals the window shows, null on the board of all, and those
// claimed there since it was opened: they stay in sight, ticked.
let shownGroup = null;
let fresh = new Set();

// The window drawn anew after a claim, on the board or in the group it
// shows, where it was scrolled, so the achievement claimed stays in sight;
// not once it was closed meanwhile.
function redraw(view) {
  const sheet = document.querySelector('#sheet');
  if (!sheet?.open || !(sheet.querySelector('.achievements') ?? sheet.querySelector('.achievement-doors'))) return;
  const at = sheet.scrollTop;
  openAchievements(view, shownGroup);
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
    for (const one of data.claimed ?? []) fresh.add(one.id);
    redraw(data.achievements);
    announce(data);
    // The cards claimed lit, or on the board the squares of their groups
    // (GAME_FX, game-fx.js).
    const ids = new Set(data.claimed?.map((one) => one.id));
    fxAchievementsClaimed([...ids], data.achievements.groups.filter((group) => group.list.some((one) => ids.has(one.id))).map((group) => group.id));
  } catch (error) {
    await call('GET', '/api/achievements').then((data) => redraw(data.achievements), () => {});
    throw error;
  } finally {
    claiming = false;
  }
}

// How many of a group's goals are claimed, and of how many.
const groupCount = (group) => `${formatNumber(group.list.filter((one) => one.done).length)} / ${formatNumber(group.list.length)}`;

// The window of the achievements, drawn anew when a title is worn or a
// reward claimed: the board of its groups, or the goals of one (`groupId`).
function openAchievements(view, groupId = null) {
  const group = view.groups.find((one) => one.id === groupId) ?? null;
  if ((group?.id ?? null) !== shownGroup) fresh = new Set();
  shownGroup = group?.id ?? null;
  const wear = async (id) => {
    const data = await call('POST', '/api/achievements/title', { id });
    openAchievements(data.achievements, group?.id);
  };
  if (group) openGroup(view, group, { wear, claim: (id) => claimRewards('/api/achievements/claim', { id }) });
  else openBoard(view, { wear, claimAll: () => claimRewards('/api/achievements/claim-all', {}) });
}

// The board: how many are claimed, "Odbierz wszystkie (N)" while rewards
// wait, the title worn, and a square for each group with how many of its
// goals are claimed and the gold dot while a reward waits there.
function openBoard(view, { wear, claimAll }) {
  const all = view.groups.flatMap((group) => group.list);
  const done = all.filter((one) => one.done).length;
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Osiągnięcia') }),
    h('p', { class: 'sheet-text', text: t('Zdobyte: {done} z {all}. Każde daje tytuł, który możesz nosić w profilu i w Rankingu.', { done: formatNumber(done), all: formatNumber(all.length) }) }),
    view.waiting > 0 &&
      h('button', {
        type: 'button',
        class: 'button quest-claim achievements-claim-all',
        text: `${t('Odbierz wszystkie')} (${formatNumber(view.waiting)})`,
        onClick: (event) => withButton(event.currentTarget, claimAll),
      }),
    h('p', { class: 'achievement-title-now' }, t('Twój tytuł: '), h('strong', { text: view.worn ?? t('bez tytułu') })),
    h(
      'div',
      { class: 'achievement-title-buttons' },
      view.worn && h('button', { type: 'button', class: 'button button--world button--small', text: t('Zdejmij'), onClick: (event) => withButton(event.currentTarget, () => wear(null)) }),
      // On the card the others open the title stands over the character's
      // description, which is written there (profile.js).
      isUnlocked('community') && h('button', { type: 'button', class: 'button button--world button--small', text: t('Opis postaci'), onClick: (event) => withButton(event.currentTarget, () => openProfile(state.character.name)) }),
    ),
    h(
      'div',
      { class: 'achievement-doors' },
      squareDoors(
        view.groups.map((group) => ({ id: group.id, art: `achievements-${group.id}`, name: group.name, dot: group.list.some((one) => one.ready) && t('czeka do odebrania'), note: groupCount(group) })),
        {
          label: t('Kategorie osiągnięć'),
          guide: 'achievements-door',
          open: (_event, id) => {
            openAchievements(view, id);
            document.querySelector('#sheet').scrollTop = 0;
          },
        },
      ),
    ),
  );
}

// One group: "Powrót" to the board, its name, how many of its goals are
// claimed and since when they count, then the goals on their cards: those
// whose rewards wait, those just claimed here (`fresh`) and the next one of
// each chain; the further ones and those claimed before folded under them (the
// author, 31.12.2026: „zrobić te osiągnięcia na o wiele wieksze ich ilości,
// wszystkie”, so a group has up to 38 of them).
function openGroup(view, group, { wear, claim }) {
  const next = new Map();
  for (const one of group.list) if (!one.done && !one.ready && !next.has(one.chain ?? one.id)) next.set(one.chain ?? one.id, one.id);
  const near = new Set(next.values());
  const now = group.list.filter((one) => one.ready || fresh.has(one.id) || near.has(one.id));
  const rest = group.list.filter((one) => !now.includes(one));
  const cards = (list) => h('ol', { class: 'achievements' }, list.map((one) => card(one, view, { wear, claim })));
  const folded = (key, title, list) => list.length > 0 && foldPart({ key: `achievements-${key}`, title: `${title} (${formatNumber(list.length)})`, open: false, className: 'achievements-fold' }, cards(list));
  const back = () => {
    openAchievements(view);
    document.querySelector(`#sheet [data-guide="achievements-door-${group.id}"]`)?.scrollIntoView({ block: 'center' });
  };
  openSheet(
    h(
      'div',
      { class: 'achievements-head' },
      h('button', { type: 'button', class: 'button button--world button--small achievements-back', onClick: back }, icon('back', { size: 16 }), h('span', { text: t('Powrót') })),
      h('h2', { class: 'sheet-title', text: group.name }),
    ),
    h('p', { class: 'sheet-text', text: t('Zdobyte: {count}', { count: groupCount(group) }) }),
    group.since && h('p', { class: 'sheet-text muted', text: group.since }),
    now.length > 0 && cards(now),
    folded('later', t('Dalsze cele'), rest.filter((one) => !one.done)),
    folded('earned', t('Zdobyte'), rest.filter((one) => one.done)),
  );
}

// The window from the Postać tab.
export async function showAchievements() {
  const data = await call('GET', '/api/achievements');
  fresh = new Set();
  openAchievements(data.achievements);
}
