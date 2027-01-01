// What the guild's Opiekun Grodu has to tell the character, wherever the player is
// (src/server/guild-keeper.js, keeperNews): that it is hungry and when it will rage, and what a
// rage took. Whoever never looks at the Opiekun would only see the purse lighter. One at a time,
// while nothing of the narrator's or another window waits, as the week's message (weeks.js);
// which were told stays on the device.

import { narratorIdle } from './narrator.js';
import { state } from './state.js';
import { toast } from './ui.js';

const KEY = 'insight-keeper-news';
// As many as may still come again: a few days' hunger and the last toll, of each character.
const KEPT = 20;
let told = [];
try {
  told = JSON.parse(localStorage.getItem(KEY) ?? '[]');
} catch {
  // Without storage each is told once a visit.
}

export function offerKeeperNews() {
  const { character, keeperNews } = state;
  const markOf = (news) => `${character.name}:${news.mark}`;
  const news = character && keeperNews.find((one) => !told.includes(markOf(one)));
  if (!news) return;
  if (document.querySelector('dialog[open]') || !document.querySelector('#toast')?.hidden) return;
  if (character.tutorial !== null && !narratorIdle()) return;
  told = [...told, markOf(news)].slice(-KEPT);
  toast(news.text);
  try {
    localStorage.setItem(KEY, JSON.stringify(told));
  } catch {
    // Told again at the next visit.
  }
}
