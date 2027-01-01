// What a rage of the guild's Opiekun Grodu took from the character, told once wherever the
// player is (src/server/guild-keeper.js, tollNews): whoever never looks at the Opiekun would
// only see the purse lighter. While nothing of the narrator's or another window waits, as the
// week's message (weeks.js); which one was told last stays on the device.

import { narratorIdle } from './narrator.js';
import { state } from './state.js';
import { toast } from './ui.js';

const KEY = 'insight-keeper-toll';
let told = null;
try {
  told = localStorage.getItem(KEY);
} catch {
  // Without storage it is told once a visit.
}

export function offerKeeperToll() {
  const { character, keeperToll: news } = state;
  const mark = character && news && `${character.name}:${news.at}`;
  if (!mark || told === mark) return;
  if (document.querySelector('dialog[open]') || !document.querySelector('#toast')?.hidden) return;
  if (character.tutorial !== null && !narratorIdle()) return;
  told = mark;
  toast(news.text);
  try {
    localStorage.setItem(KEY, mark);
  } catch {
    // Told again at the next visit.
  }
}
