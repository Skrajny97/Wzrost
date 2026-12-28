// "Przegląd rang" in the author's panel (src/server/author.js, authorRanks; the author,
// 28.12.2026: „daj mi do Panelu Autora "przegląd rang", żebym łatwiej mógł nadawać rangi
// weteranów i moderatorów, potrzebuję zrobić redukcję i wymianę”): everyone with a rank in
// the chat on one list, the moderators first, each with two switches, "Moderator" and
// "Weteran", that change it at once. What is typed over the list narrows it, and "Szukaj w
// całej grze" finds anyone else by the same words (authorSearch), with the same switches.
// Who has just lost a rank stays in its place, so that a slip is mended with one more tap.

import { fill, h } from '../dom.js';
import { dateFormat, dateTimeFormat, formatNumber } from '../format.js';
import { call, state } from '../state.js';
import { toast, withButton } from '../ui.js';

const PAGE = 40;
const KINDS = [
  { id: 'moderator', name: 'Moderator', path: '/api/author/chat/moderator', on: 'jest teraz moderatorem.', off: 'nie jest już moderatorem.' },
  { id: 'veteran', name: 'Weteran', path: '/api/author/chat/veteran', on: 'ma rangę weterana.', off: 'nie ma już rangi weterana.' },
];
const plain = (text) => text.toLowerCase();

export function createRanksPart(render) {
  let open = false;
  let ranks = null;
  let failure = null;
  // Which of them: 'all', or a rank's id.
  let shown = 'all';
  let words = '';
  let pages = 1;
  // Whom "Szukaj w całej grze" found with none of the ranks, and what it was asked.
  let others = null;
  const list = h('div', { class: 'stack author-ranks-list' });

  const load = async () => {
    try {
      ({ ranks } = await call('GET', '/api/author/chat/ranks'));
      failure = null;
    } catch (error) {
      failure = error.message;
    }
    others = null;
    draw();
  };
  const nameOf = (one) => one.name ?? one.accountName ?? one.login;
  const has = (one, text) => [one.name, one.accountName, one.login].some((name) => name && plain(name).includes(text));

  // One switch: the rank given or taken back at once, the row staying where it is.
  const toggle = (one, kind) =>
    h('button', {
      type: 'button',
      class: 'button button--world button--small author-rank',
      'aria-pressed': String(one[kind.id]),
      'aria-label': `${kind.name}: ${nameOf(one)}`,
      text: kind.name,
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          const next = !one[kind.id];
          await call('POST', kind.path, { login: one.login, [kind.id]: next });
          one[kind.id] = next;
          if (!ranks.includes(one)) ranks.push(one);
          toast(`${nameOf(one)} ${next ? kind.on : kind.off}`);
          draw();
        }),
    });
  const row = (one) =>
    h(
      'li',
      { class: 'author-rank-row' },
      h(
        'div',
        { class: 'author-rank-who' },
        h('strong', { text: nameOf(one) }),
        h('span', {
          class: 'muted small',
          text: [one.level !== null && `poz. ${one.level}`, one.accountName && one.name && `konto: ${one.accountName}`, `w grze: ${one.seenAt ? dateTimeFormat.format(new Date(one.seenAt)) : 'brak zapisu'}`, `od ${dateFormat.format(new Date(one.createdAt))}`].filter(Boolean).join(' · '),
        }),
      ),
      one.login === state.user?.login ? h('span', { class: 'muted small', text: 'Twoje konto' }) : h('div', { class: 'author-rank-switches' }, KINDS.map((kind) => toggle(one, kind))),
    );

  // Anyone else in the game by the words typed.
  const seek = async () => {
    const asked = words.trim();
    const { accounts } = await call('GET', `/api/author/search?q=${encodeURIComponent(asked)}`);
    const known = new Set(ranks.map((one) => one.login));
    others = {
      asked,
      found: accounts
        .filter((one) => !known.has(one.login))
        .map((one) => {
          const played = one.characters.find((character) => character.playing) ?? one.characters[0];
          return { login: one.login, accountName: one.accountName, name: played?.name ?? null, level: played?.level ?? null, createdAt: one.createdAt, seenAt: one.seenAt, moderator: one.chatModerator, veteran: one.chatVeteran };
        }),
    };
    draw();
  };

  function draw() {
    if (failure) return void fill(list, h('p', { class: 'muted', text: failure }));
    if (!ranks) return void fill(list, h('p', { class: 'muted', text: 'Wczytywanie…' }));
    const text = plain(words.trim());
    const counted = (id) => formatNumber(id === 'all' ? ranks.length : ranks.filter((one) => one[id]).length);
    // The moderators first; the rest as the server gave them, the last in the game first.
    const fitting = ranks.filter((one) => (shown === 'all' || one[shown]) && (!text || has(one, text)));
    const some = shown === 'all' ? [...fitting.filter((one) => one.moderator), ...fitting.filter((one) => !one.moderator)] : fitting;
    const left = some.length - pages * PAGE;
    fill(
      list,
      h(
        'div',
        { class: 'segmented author-rank-kinds', role: 'group', 'aria-label': 'Które rangi' },
        [['all', 'Wszyscy'], ['moderator', 'Moderatorzy'], ['veteran', 'Weterani']].map(([id, name]) =>
          h('button', {
            type: 'button',
            class: 'segmented-option',
            'aria-pressed': String(shown === id),
            text: `${name} (${counted(id)})`,
            onClick: () => {
              shown = id;
              pages = 1;
              draw();
            },
          }),
        ),
      ),
      some.length === 0 ? h('p', { class: 'muted', text: text ? 'Nikt z rangą nie pasuje do tych słów.' : 'Nikt nie ma teraz tej rangi.' }) : h('ul', { class: 'author-rank-rows' }, some.slice(0, pages * PAGE).map(row)),
      left > 0 &&
        h('button', {
          type: 'button',
          class: 'button button--world button--small',
          text: `Pokaż kolejne (${formatNumber(Math.min(left, PAGE))})`,
          onClick: () => {
            pages += 1;
            draw();
          },
        }),
      text.length >= 2 && h('button', { type: 'button', class: 'button button--system button--small', text: `Szukaj „${words.trim()}” w całej grze`, onClick: (event) => withButton(event.currentTarget, seek) }),
      others && others.asked === words.trim() && (others.found.length === 0 ? h('p', { class: 'muted', text: 'W grze nie ma nikogo więcej o takiej nazwie.' }) : h('ul', { class: 'author-rank-rows' }, others.found.map(row))),
    );
  }

  const field = h('input', {
    id: 'author-ranks-words',
    type: 'search',
    maxlength: '64',
    autocomplete: 'off',
    placeholder: 'Imię postaci, nazwa konta, login',
    onInput: () => {
      words = field.value;
      pages = 1;
      draw();
    },
  });

  return {
    toggle: () =>
      h('button', {
        type: 'button',
        class: 'button button--system',
        'aria-expanded': String(open),
        text: open ? 'Schowaj Przegląd rang' : 'Przegląd rang',
        onClick: () => {
          open = !open;
          if (open) {
            draw();
            load();
          }
          render();
        },
      }),
    part: () =>
      open &&
      h(
        'section',
        { class: 'card stack author-ranks', 'aria-label': 'Przegląd rang' },
        h('h2', { class: 'card-title', text: 'Przegląd rang' }),
        h('p', { class: 'muted', text: 'Stuknij „Moderator” albo „Weteran” przy imieniu, żeby nadać albo odebrać rangę. Działa od razu. Moderator usuwa wiadomości i wycisza, a weteran ma tylko znak przy imieniu i zakładkę „Weterani” na czacie.' }),
        h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'author-ranks-words', text: 'Szukaj' }), field),
        list,
      ),
  };
}
