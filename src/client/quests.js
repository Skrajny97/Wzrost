// The narrator's daily, weekly and monthly quests (quests.js in the engine): a
// parchment that unrolls under his face in the top bar, with a tab for each
// period on top, the time to its new quests, the quests with their rewards
// and "Odbierz", the period's chest in the top right corner, and at the
// bottom "Odbierz wszystkie" while a reward of the open tab waits. Its texts
// are written in Polish and shown in the page's language (t(), i18n.js); the
// quests' own words come from the server in it.

import { dishSprite, firBranchArt, fishSprite, herbSprite, labyrinthArt, materialSprite, mineralSprite, monsterSprite, resourceArt, roomPlaceholder, scrollArt, timePointsArt } from './art.js';
import { $, fill, h, icon, setTimer } from './dom.js';
import { countOf, formatCountdown, formatNumber } from './format.js';
import { fxQuestChest, fxQuestsClaimed } from './game-fx.js';
import { claimedQuests } from './game-fx-plan.js';
import { t } from './i18n.js';
import { rod, roll, stopRoll } from './parchment.js';
import { playSound } from './sound.js';
import { call, onCharacterChange, serverNow, state } from './state.js';
import { timePoints } from './time.js';
import { confirmAction, toast, withButton } from './ui.js';

const PERIODS = ['daily', 'weekly', 'monthly'];
// With Szczodre Gody's winter quests in December (winter.js on the server,
// 1044.4) a fourth tab, "Zimowe".
const periodsOf = (quests) => [...PERIODS, ...(quests?.winter ? ['winter'] : [])];

let open = null; // { dialog, sheet, page, timer, endsAt, countdown, closing } while the parchment is out
let tab = 'daily';

export const systemPoints = (count) => countOf(count, 'Punkt Systemu', 'Punkty Systemu', 'Punktów Systemu');

// What can be taken: rewards of quests done and chests ready, by period.
export const claimable = (quests, periodId) =>
  quests[periodId].quests.filter((quest) => quest.done && !quest.claimed).length + (quests[periodId].chest.ready && !quests[periodId].chest.opened ? 1 : 0);

export const anyClaimable = (character = state.character) => Boolean(character?.quests) && periodsOf(character.quests).some((periodId) => claimable(character.quests, periodId) > 0);

// The time to a period's new quests: "5:12:33", with the days of a week in front.
function untilNew(ms) {
  const days = Math.floor(Math.max(0, ms) / 86400000);
  const rest = formatCountdown(ms - days * 86400000);
  return days > 0 ? `${countOf(days, 'dzień', 'dni', 'dni')} ${rest}` : rest;
}

// A reward as its icon and amount, and as words for a message; the herbs,
// minerals, materials and scrolls (#458) come with their names.
function rewardName(reward) {
  if (reward.kind === 'gold') return t('Złoto');
  if (reward.kind === 'timePoints') return t('Punkty Czasu');
  if (reward.kind === 'shards') return t('Odłamki Rdzenia');
  if (reward.name) return reward.name;
  const list = reward.kind === 'resource' ? state.content.resources : state.content.parts;
  return list.find((entry) => entry.id === reward.id)?.name ?? reward.id;
}

// The picture of a reward (#458: the herbs, minerals, materials of the
// land, the Rdzeń's Odłamki and the Zwój utrwalenia too).
function rewardArt(reward) {
  switch (reward.kind) {
    case 'part':
      return materialSprite(reward.id) ?? icon('hammer', { size: 20 });
    case 'timePoints':
      return timePointsArt(18);
    case 'herb':
      return herbSprite(reward.id) ?? icon('leaf', { size: 18 });
    case 'mineral':
      return mineralSprite(reward.id) ?? icon('ore', { size: 18 });
    case 'material':
      return materialSprite(reward.id) ?? icon('hammer', { size: 18 });
    case 'shards':
      return labyrinthArt('shards', 18, icon('core', { size: 18 }));
    case 'scroll':
      return scrollArt(reward.id, 18);
    default:
      return resourceArt(reward.kind === 'gold' ? 'gold' : reward.id, 18);
  }
}

// Rewards in words, those of one name added up: "Drewno +6, Złoto +16".
function rewardsText(rewards) {
  const totals = new Map();
  for (const reward of rewards) totals.set(rewardName(reward), (totals.get(rewardName(reward)) ?? 0) + reward.amount);
  return [...totals].map(([name, amount]) => `${name} +${formatNumber(amount)}`).join(', ');
}

function rewardChip(reward) {
  const art = rewardArt(reward);
  return h(
    'span',
    { class: `quest-reward quest-reward--${reward.kind}`, title: rewardName(reward) },
    h('span', { class: 'quest-reward-art', 'aria-hidden': 'true' }, art),
    h('span', { text: `+${formatNumber(reward.amount)}` }),
  );
}

// The picture of a quest: the creature to beat (a shadow until met), any
// creature's for beating many, or what the work is done with (the
// professions' catch, crop and dish, the hunts' hourglass, the wanted
// poster, the Arena's trophy and the cards' dice; the star of an elite, the
// crown of a Postrach, the Kowadło's sword, a present and the Kultywacja's
// spirit).
const QUEST_ICONS = {
  explore: 'swords',
  killAny: 'beast',
  unlock: 'unlocked',
  gather: 'leaf',
  gatherAny: 'leaf',
  brew: 'flask',
  brewAny: 'flask',
  process: 'pouch',
  orders: 'house',
  mineAny: 'ore',
  jewelAny: 'ring',
  fishAny: 'fish',
  farmAny: 'sprout',
  cookAny: 'pot',
  quickHunts: 'hourglass',
  wanted: 'scroll',
  arena: 'trophy',
  cards: 'dice',
  rareAny: 'star',
  worldBoss: 'crown',
  upgrade: 'sword',
  residentGifts: 'gift',
  cultivate: 'spirit',
};

// The winter quests' pictures: the fir branch, the carp, the kutia.
const WINTER_ART = { 'winter-explore': () => firBranchArt(24), 'winter-fish': () => fishSprite('carp'), 'winter-cook': () => dishSprite('kutia') };
// The Labirynt's quests (#401): the room of a fight and of a guardian, as on
// its board, at their own size.
const LABYRINTH_ROOMS = { labyrinthFights: 'fight', labyrinthLevels: 'guardian' };

function questArt(quest) {
  if (WINTER_ART[quest.kind]) return h('span', { class: 'quest-art', 'aria-hidden': 'true' }, WINTER_ART[quest.kind]() ?? icon('hammer', { size: 24 }));
  const room = LABYRINTH_ROOMS[quest.kind];
  if (room) return h('span', { class: 'quest-art', 'aria-hidden': 'true' }, labyrinthArt(`room-${room}`, 32, roomPlaceholder(room)));
  if (quest.kind === 'kill') {
    const known = (state.character.met ?? []).includes(quest.monsterId);
    const sprite = monsterSprite(quest.monsterId);
    return h('span', { class: `quest-art${known ? '' : ' quest-art--unknown'}`, 'aria-hidden': 'true' }, sprite ?? icon('beast', { size: 24 }));
  }
  return h('span', { class: 'quest-art', 'aria-hidden': 'true' }, icon(QUEST_ICONS[quest.kind] ?? 'hammer', { size: 24 }));
}

// Where a quest leads (the author: 313 A): a creature's to the newest place
// open to the class where it lives, named even while the creature is "???",
// the rest to their screen.
export const WAYS = {
  killAny: '#/walka',
  explore: '#/walka',
  unlock: '#/walka',
  process: '#/oboz/craft-table',
  salvage: '#/oboz/craft-table',
  gather: '#/profesje/zielarstwo',
  gatherAny: '#/profesje/zielarstwo',
  brew: '#/profesje/alchemia',
  brewAny: '#/profesje/alchemia',
  make: '#/profesje/rzemieslnictwo',
  makeAny: '#/profesje/rzemieslnictwo',
  mineAny: '#/profesje/gornictwo',
  jewelAny: '#/profesje/jubilerstwo',
  fishAny: '#/profesje/rybolowstwo',
  farmAny: '#/profesje/rolnictwo',
  cookAny: '#/profesje/gotowanie',
  quickHunts: '#/walka',
  wanted: '#/osada/board/wanted',
  orders: '#/osada/board',
  arena: '#/osada/arena/fights',
  cards: '#/osada/casino/cards/play',
  labyrinthFights: '#/osada/trial-hall/labyrinth',
  labyrinthLevels: '#/osada/trial-hall/labyrinth',
  rareAny: '#/walka',
  worldBoss: '#/postrach',
  upgrade: '#/oboz/anvil',
  residentGifts: '#/osada',
  cultivate: '#/kultywacja',
  'winter-explore': '#/walka',
  'winter-fish': '#/profesje/rybolowstwo',
  'winter-cook': '#/profesje/gotowanie',
};

function questWay(quest) {
  if (quest.kind === 'kill' && quest.monsterId) {
    const place = state.content.regions
      .flatMap((region) => region.areas.map((area) => ({ region, area })))
      .filter(({ area }) => area.unlockClassLevel <= state.character.classLevel && area.dangers.some((danger) => danger.monsterId === quest.monsterId))
      .sort((a, b) => b.area.minLevel - a.area.minLevel)[0];
    if (place) return { href: `#/walka/${place.region.id}/${place.area.id}`, where: place.area.name };
  }
  // Without matches for a stake (the iPhone app, src/server/parlour.js).
  if (quest.kind === 'cards' && (state.content.parlour === false || state.user?.parlour === 'no')) return { href: '#/osada/arena/cards', where: null };
  return WAYS[quest.kind] ? { href: WAYS[quest.kind], where: null } : null;
}

function questRow(periodId, quest, period) {
  const share = Math.min(1, quest.progress / quest.count);
  // A winter quest of a profession not open yet: its level, and no way.
  const way = !quest.done && !quest.claimed && !quest.closed ? questWay(quest) : null;
  const status = quest.claimed
    ? h('span', { class: 'quest-taken', text: t('Odebrano') })
    : quest.done
      ? h('button', { type: 'button', class: 'button quest-claim', text: t('Odbierz'), onClick: (event) => withButton(event.currentTarget, () => claimReward(periodId, quest)) })
      : way &&
        h('button', {
          type: 'button',
          class: 'button quest-go',
          text: t('Idź'),
          'aria-label': way.where ? t('Idź: {where}', { where: way.where }) : t('Idź do zadania: {quest}', { quest: quest.text }),
          onClick: () => {
            showQuests(false);
            location.hash = way.href;
          },
        });
  return h(
    'li',
    { class: `quest${quest.done ? ' quest--done' : ''}${quest.claimed ? ' quest--claimed' : ''}${quest.closed ? ' quest--closed' : ''}` },
    questArt(quest),
    h(
      'div',
      { class: 'quest-body' },
      h('p', { class: 'quest-text', text: quest.text }),
      way?.where && h('p', { class: 'quest-where', text: t('Gdzie: {where}', { where: way.where }) }),
      (quest.closed || quest.hint) && h('p', { class: 'quest-where', text: quest.closed ?? quest.hint }),
      h(
        'div',
        { class: 'quest-progress' },
        h('div', { class: 'quest-track', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': quest.count, 'aria-valuenow': quest.progress, 'aria-label': quest.text }, h('div', { class: 'quest-fill', style: { width: `${share * 100}%` } })),
        h('span', { class: 'quest-count', text: `${formatNumber(quest.progress)}/${formatNumber(quest.count)}` }),
      ),
    ),
    h('div', { class: 'quest-side' }, h('div', { class: 'quest-side-top' }, rerollButton(periodId, quest, period), (quest.rewards ?? [quest.reward]).map(rewardChip)), status),
  );
}

// The die beside a quest not done yet: it draws that one quest anew, once a
// quest (1023 B, the question 1023.3; a player, poz. 48, through the author:
// „będzie opcja, żeby przelosować pojedyncze zadanie?”). None for a quest
// drawn anew already, nor in a period drawn anew all at once before 0.3.91
// or whose chest is open.
function rerollButton(periodId, quest, period) {
  if (period.fixed || quest.done || quest.claimed || quest.rerolled || period.rerolled || period.chest.opened) return null;
  return h(
    'button',
    {
      type: 'button',
      class: 'button quest-reroll',
      'aria-label': t('Przelosuj zadanie: {quest}', { quest: quest.text }),
      onClick: (event) => withButton(event.currentTarget, () => reroll(periodId, quest)),
    },
    icon('dice', { size: 20 }),
  );
}

// What the chest holds, in words.
const cardPacks = (count) => countOf(count, 'pakiet kart', 'pakiety kart', 'pakietów kart');

function chestText(chest) {
  return [chest.item && t('przedmiot'), chest.gold > 0 && t('{gold} złota', { gold: formatNumber(chest.gold) }), chest.timePoints > 0 && timePoints(chest.timePoints), chest.systemPoints > 0 && systemPoints(chest.systemPoints), chest.packs > 0 && cardPacks(chest.packs)]
    .filter(Boolean)
    .join(', ');
}

function chestButton(periodId, period) {
  const { chest } = period;
  // A winter quest still closed does not count (1044.4).
  const counted = period.quests.filter((quest) => !quest.closed);
  const done = counted.filter((quest) => quest.done).length;
  const look = chest.opened ? 'opened' : chest.ready ? 'ready' : 'locked';
  const caption = chest.opened ? t('Otwarta') : chest.ready ? t('Otwórz') : `${done}/${counted.length}`;
  const label = chest.opened
    ? t('Skrzynia otwarta')
    : chest.ready
      ? t('Otwórz skrzynię: {inside}', { inside: chestText(chest) })
      : t('Skrzynia za wszystkie zadania: {inside}. Wykonane: {done} z {all}', { inside: chestText(chest), done, all: counted.length });
  return h(
    'button',
    {
      type: 'button',
      class: `quest-chest quest-chest--${look}`,
      'aria-label': label,
      onClick: (event) => withButton(event.currentTarget, () => openChest(periodId, period)),
    },
    h('span', { class: 'quest-chest-art', 'aria-hidden': 'true' }, materialSprite('chest') ?? icon('pouch', { size: 28 })),
    h('span', { class: 'quest-chest-caption', text: caption }),
  );
}

function tabButton(periodId, quests, id) {
  const count = claimable(quests, periodId);
  return h(
    'button',
    {
      type: 'button',
      role: 'tab',
      id: `${id}-tab-${periodId}`,
      class: `quests-tab${count > 0 ? ' quests-tab--ready' : ''}`,
      'aria-selected': String(tab === periodId),
      'aria-controls': `${id}-panel`,
      tabindex: tab === periodId ? '0' : '-1',
      onClick: () => {
        tab = periodId;
        draw();
      },
    },
    quests[periodId].name,
  );
}

// The quests drawn into the open parchment, with its ids (`id`) and its
// countdown; it closes with "Zwiń" (`fold`). On a computer too it unrolls
// from the narrator's face in the top bar, and the side column keeps the
// chat alone (562 B).
function drawPage(place, now = serverNow()) {
  const quests = state.character.quests;
  const period = quests[tab];
  const waiting = period.quests.some((quest) => quest.done && !quest.claimed);
  const { id } = place;
  place.endsAt = period.endsAt;
  place.countdown = h('span', { class: 'quests-timer', text: untilNew(period.endsAt - now) });
  fill(
    place.page,
    h('p', { class: 'narrator-label quests-label', id: `${id}-label`, text: t('Zadania od narratora') }),
    h(
      'div',
      { class: 'quests-head' },
      h('div', { class: `quests-tabs${periodsOf(quests).length > 3 ? ' quests-tabs--four' : ''}`, role: 'tablist', 'aria-labelledby': `${id}-label` }, periodsOf(quests).map((periodId) => tabButton(periodId, quests, id))),
      chestButton(tab, period),
    ),
    h(
      'div',
      { class: 'quests-panel', id: `${id}-panel`, role: 'tabpanel', 'aria-labelledby': `${id}-tab-${tab}` },
      h('p', { class: 'quests-reset' }, t('Nowe zadania za '), place.countdown),
      // A week drawn while it was under way asks for less (quests.json, late).
      period.late && h('p', { class: 'quests-note', text: period.late }),
      period.quests.length > 0
        ? h('ul', { class: 'quests-list' }, period.quests.map((quest) => questRow(tab, quest, period)))
        : h('p', { class: 'quests-empty', text: t('Na razie nie mam dla Ciebie zadań.') }),
      rerollPart(tab, period),
      h('p', { class: 'quests-note', text: period.chest.text }),
    ),
    (waiting || place.fold) &&
      h(
        'div',
        { class: 'narrator-actions' },
        waiting &&
          h('button', {
            type: 'button',
            class: 'button quest-claim quests-claim-all',
            text: t('Odbierz wszystkie'),
            onClick: (event) => withButton(event.currentTarget, () => claimAll(tab)),
          }),
        place.fold && h('button', { type: 'button', class: 'button narrator-next', text: t('Zwiń'), onClick: () => showQuests(false) }),
      ),
  );
}

// The page of the open parchment, drawn again on every change.
function draw(now = serverNow()) {
  if (open) drawPage(open, now);
}

function tickPlace(place) {
  if (place.countdown) setTimer(place.countdown, untilNew(place.endsAt - serverNow()));
}

// Every second the time to the new quests counts down.
function tick() {
  if (open && !open.closing) tickPlace(open);
}

// When a period ends, the character is fetched again with its new quests
// (from the app's clock, every second). Without a connection it tries again
// every 30 seconds.
let questsRetryAt = 0;
export function watchQuests(now) {
  const quests = state.character?.quests;
  if (!quests || now < Math.min(...PERIODS.map((periodId) => quests[periodId].endsAt)) + 1000 || now < questsRetryAt) return;
  questsRetryAt = now + 30000;
  call('GET', '/api/character').catch((error) => toast(error.message));
}

// Under the quests, what the dice do (1023 B), while a quest has its die;
// in a period drawn anew all at once before 0.3.91, the period's words.
function rerollPart(periodId, period) {
  // The winter quests: no dice, their own words.
  if (period.fixed) return period.note ? h('p', { class: 'quests-note', text: period.note }) : null;
  if (period.rerolled) return h('p', { class: 'quests-note', text: period.texts.rerolled });
  if (period.chest.opened || !period.quests.some((quest) => !quest.done && !quest.claimed && !quest.rerolled)) return null;
  return h('p', { class: 'quests-note', text: t('Kostka przy zadaniu zmienia je na inne. Każde zadanie możesz przelosować raz, a jego postęp przepada.') });
}

// The question 1023.3, then the one quest drawn anew.
async function reroll(periodId, quest) {
  const sure = await confirmAction({
    title: t('Przelosować to zadanie?'),
    text: t('„{quest}” zmieni się na inne zadanie, a jego postęp przepadnie. Każde zadanie możesz przelosować tylko raz.', { quest: quest.text }),
    confirmLabel: t('Przelosuj'),
  });
  if (!sure) return;
  await call('POST', '/api/quests/reroll', { period: periodId, index: quest.index });
  playSound('system');
  toast(t('Narrator ma dla Ciebie nowe zadanie.'));
}

// The rewards taken lit on the parchment drawn anew (GAME_FX, game-fx.js),
// from the period as it stood before (`before`).
const claimedFx = (periodId, before) => fxQuestsClaimed(open?.page, claimedQuests(before, state.character?.quests?.[periodId]));

async function claimReward(periodId, quest) {
  const before = state.character.quests[periodId];
  const { reward, rewards } = await call('POST', '/api/quests/claim', { period: periodId, index: quest.index });
  playSound('collect');
  if (rewards) toast(t('Nagrody za zadania: {rewards}.', { rewards: rewardsText(rewards) }));
  else toast(t('Nagroda za zadanie: {reward} +{amount}.', { reward: rewardName(reward), amount: formatNumber(reward.amount) }));
  claimedFx(periodId, before);
}

// Every reward of the period's quests done, in one go; the chest opens on its own.
async function claimAll(periodId) {
  const before = state.character.quests[periodId];
  const { rewards } = await call('POST', '/api/quests/claim-all', { period: periodId });
  playSound('collect');
  toast(t('Nagrody za zadania: {rewards}.', { rewards: rewardsText(rewards) }));
  claimedFx(periodId, before);
}

async function openChest(periodId, period) {
  if (period.chest.opened) {
    toast(t('Ta skrzynia jest już otwarta. Nowa przyjdzie z nowymi zadaniami.'));
    return;
  }
  if (!period.chest.ready) {
    toast(t('Wykonaj wszystkie zadania, a skrzynia się otworzy. W środku: {inside}.', { inside: chestText(period.chest) }));
    return;
  }
  const { chest } = await call('POST', '/api/quests/chest', { period: periodId });
  // Coins spilling from the chest (data/sounds.json).
  playSound('chest');
  const inside = [chest.item && chest.item.name, chest.gold > 0 && t('{gold} złota', { gold: formatNumber(chest.gold) }), chest.timePoints > 0 && timePoints(chest.timePoints), chest.systemPoints > 0 && systemPoints(chest.systemPoints), chest.packs > 0 && cardPacks(chest.packs)];
  toast(t('Skrzynia otwarta: {inside}.', { inside: inside.filter(Boolean).join(', ') }));
  fxQuestChest(open?.page);
}

// Opens or closes the parchment of quests; it opens on the tab with
// something to take.
export function showQuests(show = true) {
  if (!show) {
    closeQuests();
    return;
  }
  if (open || !state.character?.quests) return;
  const quests = state.character.quests;
  if (!quests[tab]) tab = 'daily';
  if (claimable(quests, tab) === 0) tab = periodsOf(quests).find((periodId) => claimable(quests, periodId) > 0) ?? tab;
  const dialog = h('dialog', { class: 'quests', 'aria-labelledby': 'quests-label' });
  const page = h('div', { class: 'narrator-page quests-page' });
  const sheet = h('div', { class: 'narrator-sheet' }, page);
  dialog.append(h('div', { class: 'narrator-scroll' }, rod(), sheet, rod()));
  // A tap beside the parchment, or Escape, rolls it up.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closeQuests();
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeQuests();
  });
  document.body.append(dialog);
  open = { id: 'quests', fold: true, dialog, sheet, page, timer: setInterval(tick, 1000) };
  draw();
  dialog.showModal();
  playSound('open');
  roll(sheet, true);
  $('[aria-selected="true"]', page)?.focus({ preventScroll: true });
  document.querySelector('.quest-button')?.setAttribute('aria-expanded', 'true');
}

async function closeQuests() {
  if (!open || open.closing) return;
  const current = open;
  current.closing = true;
  clearInterval(current.timer);
  document.querySelector('.quest-button')?.setAttribute('aria-expanded', 'false');
  await roll(current.sheet, false);
  stopRoll(current.sheet);
  if (current.dialog.open) current.dialog.close();
  current.dialog.remove();
  if (open === current) open = null;
}

// An open parchment follows the character: progress, rewards taken.
onCharacterChange((character, { stores }) => {
  if (!state.character?.quests) return;
  if (open && !open.closing && !stores) draw();
});
