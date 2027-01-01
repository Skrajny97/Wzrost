// Discord (the author, 10.11.2026: „Musimy dodać ikonkę Discorda do
// gry.”): the Discord mark by the Społeczność's title and the "Discord" row
// in the Ustawienia open the game's Discord server by its invite link
// (data/community.json, discord.invite) in a new card, or in the Discord
// app where the phone has it. While the link is empty, neither shows.
//
// The draw on the server (the author, 10.12.2026: „chodzi by on to klikał
// na discordzie to biorę udział poprzez jakiegoś bota”): the game's bot
// gives a player whose Discord account is not linked yet a link to the
// game (?discord=…, src/server/discord.js). The game keeps it over the
// sign-in, asks once the game is on the screen and links the accounts; the
// Ustawienia then name the Discord account, with „Odłącz”.
//
// The account's first link brings it Punkty Systemu, once (the author,
// 10.12.2026: „Przygotuj też jednorazową nagrodę za połączenie Discorda z
// grą 50 Punktów Systemu. Niech wejdzie każdemu kto już połączył konta i
// każdemu kto to zrobi.”): the Ustawienia name them while the account has
// not had them, and the game says so when they come, at the link or, for
// an account linked before, at its next visit.

import { ApiError } from './api.js';
import { h } from './dom.js';
import { howButton } from './how.js';
import { t } from './i18n.js';
import { call, state } from './state.js';
import { confirmAction, toast, withButton } from './ui.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
// Discord's mark, "Clyde", as its brand kit draws it (127.14 × 96.36), white
// on Discord's Blurple and unchanged, as Discord's brand guidelines ask.
const BLURPLE = '#5865F2';
const CLYDE =
  'M107.7,8.07A105.15,105.15,0,0,0,81.47,0a72.06,72.06,0,0,0-3.36,6.83A97.68,97.68,0,0,0,49,6.83,72.37,72.37,0,0,0,45.64,0,105.89,105.89,0,0,0,19.39,8.09C2.79,32.65-1.71,56.6.54,80.21h0A105.73,105.73,0,0,0,32.71,96.36,77.7,77.7,0,0,0,39.6,85.25a68.42,68.42,0,0,1-10.85-5.18c.91-.66,1.8-1.34,2.66-2a75.57,75.57,0,0,0,64.32,0c.87.71,1.76,1.39,2.66,2a68.68,68.68,0,0,1-10.87,5.19,77,77,0,0,0,6.89,11.1A105.25,105.25,0,0,0,126.6,80.22h0C129.24,52.84,122.09,29.11,107.7,8.07ZM42.45,65.69C36.18,65.69,31,60,31,53s5-12.74,11.43-12.74S54,46,53.89,53,48.84,65.69,42.45,65.69Zm42.24,0C78.41,65.69,73.25,60,73.25,53s5-12.74,11.44-12.74S96.23,46,96.12,53,91.08,65.69,84.69,65.69Z';

// The mark on its Blurple tile, `size` pixels square, for buttons.
export function discordMark(size = 24) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  const attributes = { class: 'discord-mark', width: size, height: size, viewBox: '0 0 180 180', 'aria-hidden': 'true', focusable: 'false' };
  for (const [key, value] of Object.entries(attributes)) svg.setAttribute(key, String(value));
  const tile = document.createElementNS(SVG_NS, 'rect');
  for (const [key, value] of Object.entries({ width: 180, height: 180, rx: 36, fill: BLURPLE })) tile.setAttribute(key, String(value));
  const clyde = document.createElementNS(SVG_NS, 'path');
  // The mark in the middle of the tile, with its clear space around it.
  for (const [key, value] of Object.entries({ d: CLYDE, fill: '#ffffff', transform: 'translate(26.43 41.82)' })) clyde.setAttribute(key, String(value));
  svg.append(tile, clyde);
  return svg;
}

// The invite link and the words for it ("Dołącz do serwera Discord"), or
// null while there is no link.
function invite() {
  const discord = state.content?.community?.discord;
  return discord?.invite && discord.texts?.join ? { href: discord.invite, label: discord.texts.join, rules: discord.rules ?? null } : null;
}

const inviteLink = ({ href }, attributes, ...children) => h('a', { ...attributes, href, target: '_blank', rel: 'noopener noreferrer' }, children);

// The mark by the Społeczność's title, or null without an invite link.
export function discordButton() {
  const link = invite();
  if (!link) return null;
  return inviteLink(link, { class: 'community-discord', title: link.label }, discordMark(30), h('span', { class: 'visually-hidden', text: link.label }));
}

// The Punkty Systemu for linking a Discord account (src/server/discord.js),
// as "50 Punktów Systemu", while the account has not had them; else null.
function rewardDue() {
  const points = state.content?.discordReward ?? 0;
  if (!state.user || state.user.discord || state.user.discordRewarded || points <= 0) return null;
  return t('{count} Punktów Systemu', { count: points });
}

// "Discord" in the Ustawienia: the invite link as a game button with the
// mark, or null without an invite link. Under them, while the account may
// still get its Punkty Systemu for linking, a line on them and the way; in
// the iPhone app also the rules of the draws there (src/server/platform.js).
export function discordRow() {
  const link = invite();
  if (!link) return null;
  const points = rewardDue();
  return h(
    'div',
    { class: `status-row status-row--discord${points || link.rules ? ' status-row--hinted' : ''}` },
    h('dt', { text: 'Discord' }),
    h('dd', {}, inviteLink(link, { class: 'button button--world button--small discord-button' }, discordMark(22), h('span', { text: link.label }))),
    points &&
      h('dd', {
        class: 'status-hint',
        text: `${t('Za połączenie konta z Discordem dostaniesz jednorazowo {points}.', { points })} ${t('Kliknij „Biorę udział” w losowaniu na Discordzie, a bot da Ci link do połączenia.')}`,
      }),
    link.rules && h('dd', { class: 'status-hint' }, howButton({ label: 'Discord', rules: link.rules })),
  );
}

// The bot's link, kept for this card of the browser until the account
// answers it: a sign-in with Google leaves the page and comes back.
const LINK_KEY = 'insight-discord-link';
let waiting = null;
let asking = false;

function forgetLink() {
  waiting = null;
  try {
    sessionStorage.removeItem(LINK_KEY);
  } catch {
    // Nothing kept.
  }
}

// ?discord=… taken off the address as the page starts (as the reset link,
// password.js) and kept.
export function takeDiscordLink() {
  const params = new URLSearchParams(location.search);
  const token = params.get('discord');
  if (token === null) return;
  params.delete('discord');
  const query = params.toString();
  history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}${location.hash}`);
  waiting = token;
  try {
    sessionStorage.setItem(LINK_KEY, token);
  } catch {
    // Without storage it waits only in this page.
  }
}

function waitingLink() {
  if (waiting) return waiting;
  try {
    return sessionStorage.getItem(LINK_KEY);
  } catch {
    return null;
  }
}

// The question about the bot's link, asked every second while the game is
// on the screen (app.js) once no window is open: which Discord account, and
// the one it replaces. Asked once; a link the server no longer takes says
// how to get a new one.
export async function offerDiscordLink() {
  if (asking || !state.user || !state.character || document.querySelector('dialog[open]')) return;
  const token = waitingLink();
  if (!token) return;
  asking = true;
  try {
    const { name, linked } = await call('POST', '/api/discord/link/check', { token });
    const points = rewardDue();
    const text = linked
      ? t('Połączysz konto Discord {name} ze swoim kontem w grze w miejsce konta {before}. Nagrody z losowań na Discordzie trafią do postaci, którą grasz.', { name, before: linked.name })
      : t('Połączysz konto Discord {name} ze swoim kontem w grze. Nagrody z losowań na Discordzie trafią do postaci, którą grasz.', { name });
    const yes = await confirmAction({
      title: t('Połączyć z Discordem?'),
      text: points ? `${text} ${t('Za połączenie konta z Discordem dostaniesz jednorazowo {points}.', { points })}` : text,
      confirmLabel: t('Połącz'),
    });
    forgetLink();
    if (!yes) return;
    const answer = await call('POST', '/api/discord/link', { token });
    const reward = answer.discord.reward ?? 0;
    state.user = { ...state.user, discord: { name: answer.discord.name }, discordRewarded: Boolean(state.user.discordRewarded || reward > 0) };
    const note = answer.entered
      ? t('Połączono z Discordem. Bierzesz udział w najbliższym losowaniu.')
      : t('Połączono z Discordem. Żeby wziąć udział w losowaniu, kliknij „Biorę udział” na Discordzie.');
    toast(reward > 0 ? t('{note} Za połączenie: {points}.', { note, points: t('{count} Punktów Systemu', { count: reward }) }) : note);
    // The character with its new Punkty Systemu.
    if (reward > 0) call('GET', '/api/character').catch(() => {});
  } catch (error) {
    forgetLink();
    if (error instanceof ApiError) toast(error.message);
  } finally {
    asking = false;
  }
}

// The Punkty Systemu an account linked before they came into the game got
// at this visit (/api/me or the sign-in, src/server/discord.js
// accountDiscord), said once the game is on the screen with no window
// open, as the bot's link (app.js). The page read the character after
// them, so its Punkty Systemu are already shown with them.
export function offerDiscordReward() {
  const reward = state.user?.discord?.reward ?? 0;
  if (reward <= 0 || !state.character || document.querySelector('dialog[open]')) return;
  state.user = { ...state.user, discord: { name: state.user.discord.name } };
  toast(t('Za połączenie konta z Discordem dostajesz {points}.', { points: t('{count} Punktów Systemu', { count: reward }) }));
}

// "Konto Discord" in the Ustawienia while one is linked: its name and
// „Odłącz”, which takes it out of the draws until it is linked again.
export function discordLinkRow() {
  const linked = state.user?.discord;
  if (!linked) return null;
  const row = h(
    'div',
    { class: 'status-row status-row--discord-link' },
    h('dt', { text: t('Konto Discord') }),
    h(
      'dd',
      {},
      h('span', { class: 'status-name', text: linked.name }),
      h('button', {
        type: 'button',
        class: 'button button--world button--small',
        text: t('Odłącz'),
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            await call('DELETE', '/api/discord/link');
            state.user = { ...state.user, discord: null };
            row.remove();
            toast(t('Odłączono konto Discord.'));
          }),
      }),
    ),
  );
  return row;
}
