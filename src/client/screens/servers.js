// Choosing the server (3614-B, 3645 A; GET /api/servers, src/server/servers.js):
// a new player sees the game's servers as two cards on a screen of their own
// before his first character, each with its picture, its name, what it is like
// and the way in; one who plays opens them from the Ustawienia, with the
// character he has on each. Under every one of them it is the same account.

import { eventScene } from '../art.js';
import { $, fill, h, icon } from '../dom.js';
import { t } from '../i18n.js';
import { closeSheet, openSheet, systemPanel, withButton } from '../ui.js';
import { bust } from './select.js';

const scene = (server) => ({ '--server-art': `url('${eventScene(server.art)}')` });
const NONE_YET = 'Nie masz tu jeszcze postaci.';
const AWAY = 'Teraz nie odpowiada. Spróbuj ponownie za chwilę.';

// `mark`: why this one, or that he plays there now; `person`: the character
// whose bust goes with it. `own`: whether the card says who the player is
// there, in place of what the server is like. `action`: the words of the way
// in, for a card that leads anywhere (`onChoose`).
function serverCard(server, { mark = null, person = null, own = false, best = false, action = null, onChoose = null }) {
  const { own: character } = server;
  const look = `server-card server-card--${server.id}${best ? ' server-card--best' : ''}`;
  const inside = [
    h(
      'span',
      { class: `server-scene server-scene--${server.art}`, vars: scene(server) },
      mark && h('span', { class: 'server-mark' }, person && h('span', { class: 'server-mark-bust' }, bust(person)), h('span', { text: mark })),
      h('span', { class: 'server-name', text: server.name }),
    ),
    h(
      'span',
      { class: 'server-body' },
      own && character
        ? h(
            'span',
            { class: 'server-own' },
            h('span', { class: 'server-own-bust' }, bust(character)),
            h('span', { class: 'server-own-text' }, h('strong', { text: character.name }), h('span', { text: t('{className} · poziom {level}', { className: character.className, level: character.level }) })),
          )
        : h('span', { class: own || server.away ? 'server-own-text' : 'server-text', text: server.away ? t(AWAY) : own ? t(NONE_YET) : server.text }),
      action && !server.away && h('span', { class: `server-go${best ? ' server-go--best' : ''}` }, h('span', { text: action }), icon('chevron', { size: 16 })),
    ),
  ];
  if (!onChoose || server.away) return h('div', { class: look }, inside);
  return h('button', { type: 'button', class: look, dataset: { server: server.id }, onClick: (event) => withButton(event.currentTarget, () => onChoose(server)) }, inside);
}

// The screen before the first character. Without a friend's link the server for
// new players comes first; one who came by a link (`inviter`) sees first where
// that friend plays, as only there they both get the rewards for it.
export function renderServers(container, { servers, inviter }, onChoose) {
  const best = inviter?.server ?? servers.find((server) => server.recommended).id;
  const theirs = servers.find((server) => server.id === best);
  const card = (server) =>
    serverCard(server, {
      ...(server === theirs && (inviter ? { mark: t('Tu gra {name}', { name: inviter.name }), person: inviter } : { mark: t('Polecany nowym graczom') })),
      best: server === theirs,
      action: t('Zacznij tutaj'),
      onChoose,
    });
  fill(
    container,
    h('header', { class: 'hero hero--small servers-hero' }, h('h1', { class: 'hero-title', tabindex: '-1', text: t('Wybierz serwer') })),
    systemPanel(
      inviter
        ? t('{name} gra na {server}. Nagrody za zaproszenie dostaniecie tylko tam.', { name: inviter.name, server: theirs.at })
        : t('Na każdym serwerze grasz osobną postacią. Nie da się jej potem przenieść.'),
    ),
    h('div', { class: 'server-cards' }, [theirs, ...servers.filter((server) => server !== theirs)].map(card)),
    h('p', { class: 'servers-note', text: inviter ? t('Postaci nie da się potem przenieść na drugi serwer.') : t('Serwer zmienisz później w Ustawieniach.') }),
  );
  $('.hero-title', container).focus();
}

// Where the page is, over „Nowa postać” and „Wybierz postać” and in the
// Ustawienia, with the way to change it.
export function serverLine(server, onChange) {
  return h(
    'div',
    { class: 'server-line' },
    h('span', { class: 'server-line-scene', vars: scene(server) }),
    h('span', { class: 'server-line-name', text: server.name }),
    h('button', { type: 'button', class: 'quiet-button server-line-change', 'aria-label': t('Zmień serwer'), onClick: (event) => withButton(event.currentTarget, onChange), text: t('Zmień') }),
  );
}

// The servers of one who has a character on any of them: `here`, the number of
// the one the page is on, first; `playing`: the game is open there. `onGo`
// takes the page to another, after a question when that one means beginning
// anew.
export function openServers({ servers }, { here, playing, onGo }) {
  const current = servers.find((server) => server.id === here);
  const go = (server) => (server.own || !current.own ? onGo(server.id) : askToGo(server, current, onGo));
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Wybierz serwer') }),
    h(
      'div',
      { class: 'server-cards' },
      serverCard({ ...current, away: false }, { mark: playing ? t('Grasz teraz') : t('Jesteś tutaj'), own: true, best: true }),
      servers.filter((server) => server !== current).map((server) => serverCard(server, { own: true, action: t('Przejdź'), onChoose: go })),
    ),
  );
}

function askToGo(server, { own, at }, onGo) {
  const stays = own.appearance === 'female' ? '{name} zostaje na {server}, a jej wyprawy i prace trwają dalej.' : '{name} zostaje na {server}, a jego wyprawy i prace trwają dalej.';
  openSheet(
    h('h2', { class: 'sheet-title server-title', text: t('Przejść na {server}?', { server: server.name }) }),
    h('div', { class: 'server-picture', vars: scene(server) }),
    h('p', { class: 'sheet-text', text: t('Zaczniesz tam od początku, z nową postacią. Złoto, przedmioty i Punkty Systemu masz na każdym serwerze osobne.') }),
    h('p', { class: 'sheet-text server-title', text: t(stays, { name: own.name, server: at }) }),
    h(
      'div',
      { class: 'sheet-actions' },
      h('button', { type: 'button', class: 'button button--world', onClick: closeSheet, text: t('Zostań') }),
      h('button', { type: 'button', class: 'button button--system', onClick: (event) => withButton(event.currentTarget, () => onGo(server.id)), text: t('Przejdź') }),
    ),
  );
}
