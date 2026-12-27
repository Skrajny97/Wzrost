// "Co nowego?" on a screen of its own (3169–3172, 22.12.2026; the author:
// „do "Co nowego?" dodać taką opcję oceniania, dzięki czemu miałbym wgląd w
// to co gracze sądzą”): the bigger changes as tiles with their thumbs up and
// down and the number of comments, and "Wszystkie", the last entries with
// the small ones each a line that unfolds. A bigger change opens at its own
// address (#/co-nowego/12) with its text, the votes, the author's answer and
// the comments, which are a channel of the chat of their own (src/server/
// chat.js, newsChannel) with the chat's rules, reports, hidden players,
// silences and moderation. The numbers show only after one's own vote.
//
// All of it is one for the game's servers, so the comments have addresses of
// their own, /api/news/talk, beside those of the chat this page is on, and one
// written on another server says so by its writer's level.

import { chatLength, lengthState } from '../chat-length.js';
import { wantConversation } from '../chat-news.js';
import { changeArt, shareBar, shareUp, thumb, voteOn } from '../change-votes.js';
import { fill, h, icon } from '../dom.js';
import { countOf, dateTimeFormat, timeFormat } from '../format.js';
import { language, t } from '../i18n.js';
import { CLASS_ICONS } from '../icons.js';
import { writtenText } from '../links.js';
import { NEWS_HASH, newsSeen } from '../news.js';
import { openProfile } from '../profile.js';
import { call, isUnlocked, serverNow, state, unlockInfo } from '../state.js';
import { askTranslation } from '../translation.js';
import { closeSheet, confirmAction, framedName, openSheet, pageHeading, tagAndCrest, toast, withButton } from '../ui.js';
import { hasWay, untilText, withWays } from './community.js';

const ALL = 'wszystkie';
// The comments shown at first, and how many more a tap brings.
const PAGE = 30;

const dayFormat = { format: (date) => new Intl.DateTimeFormat(language() === 'en' ? 'en-GB' : 'pl-PL', { day: 'numeric', month: 'numeric' }).format(date) };
// "dziś", "wczoraj" or the day, by the player's clock.
function dayOf(ms) {
  const day = new Date(ms);
  const now = new Date(serverNow());
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (day.toDateString() === now.toDateString()) return t('dziś');
  if (day.toDateString() === yesterday.toDateString()) return t('wczoraj');
  return dayFormat.format(day);
}
const stamp = (ms) => (new Date(ms).toDateString() === new Date(serverNow()).toDateString() ? timeFormat : dateTimeFormat).format(new Date(ms));

// "Wersja 0.8.48" alone names nothing: such an entry goes by its first words.
const ONLY_VERSION = /^(?:Wersja|Version) (\d+(?:\.\d+)+)$/;
const firstWords = (body) => body.split('\n').find((line) => line.trim())?.replace(/^\s*- /, '').replace(/\[([^[\]]{1,80})\]\([^\s()]+\)/g, '$1') ?? '';

// Who may vote and comment: a character with the Społeczność.
const mayVote = () => isUnlocked('community');
const opensAt = () => t('Oceniać i komentować zmiany możesz od poziomu {level}.', { level: unlockInfo('community')?.level ?? 5 });

function smallEntry(entry) {
  const version = entry.title.match(ONLY_VERSION)?.[1];
  return h(
    'details',
    { class: 'news-small', 'data-news': entry.id },
    h(
      'summary',
      {},
      h(
        'span',
        { class: 'news-small-words' },
        h('span', { class: 'news-small-name', text: version ? firstWords(entry.body) : entry.title }),
        h('strong', { class: 'news-small-title', text: entry.title }),
        h('span', { class: 'change-meta', text: version ? `${dayOf(entry.publishedAt)} · ${version}` : dayOf(entry.publishedAt) }),
      ),
      h('span', { class: 'faq-marker', 'aria-hidden': 'true' }),
    ),
    h('div', { class: 'news-small-body' }, writtenText(entry.body)),
  );
}

// A bigger change on the list. The thumbs draw the tile anew with what the
// server says; a tap on the rest opens the change.
function changeTile(entry) {
  const tile = h('article', { class: 'card change-tile', 'data-news': entry.id });
  const draw = () => {
    const onVote = async (way) => {
      await voteOn(entry, way);
      draw();
      tile.querySelector(`.change-thumb--${way === 'down' ? 'down' : 'up'}`)?.focus({ preventScroll: true });
    };
    const votes = ['up', 'down'].map((way) => thumb(way, { mine: entry.mine, count: entry.mine ? entry[way] : null, onVote }));
    fill(
      tile,
      h(
        'a',
        { class: 'change-open', href: `${NEWS_HASH}/${entry.id}` },
        changeArt(entry.art),
        h(
          'span',
          { class: 'change-words' },
          h('strong', { text: entry.name }),
          h(
            'span',
            { class: 'change-meta' },
            dayOf(entry.publishedAt),
            entry.comments !== undefined && [' · ', icon('chat', { size: 14 }), h('span', { 'aria-label': countOf(entry.comments, 'komentarz', 'komentarze', 'komentarzy'), text: ` ${entry.comments}` })],
          ),
        ),
      ),
      mayVote() && h('div', { class: 'change-votes' }, votes),
      entry.mine && shareBar(entry.up, entry.down, 'change-bar--edge'),
    );
  };
  draw();
  return tile;
}

export function mountNews(container, { params, backHash }) {
  if (params.at && params.at !== ALL) return mountChange(container, Number(params.at));
  const all = params.at === ALL;
  let gone = false;
  const tab = (hash, text, here) => h('a', { class: 'segmented-option', href: hash, 'aria-current': here ? 'page' : null, text });
  const body = h('div', { class: all ? 'change-list change-list--all' : 'change-list' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  fill(
    container,
    h(
      'div',
      { class: 'news-screen' },
      pageHeading(t('Co nowego?'), mayVote() ? t('Oceń większe zmiany w grze') : opensAt(), { back: backHash }),
      h('nav', { class: 'segmented news-tabs', 'aria-label': t('Które wpisy') }, tab(NEWS_HASH, t('Większe zmiany'), !all), tab(`${NEWS_HASH}/${ALL}`, t('Wszystkie'), all)),
      body,
    ),
  );
  call('GET', '/api/news')
    .then(({ entries, big, seen }) => {
      if (gone) return;
      const shown = all ? entries : big;
      fill(body, shown.length === 0 ? h('p', { class: 'muted', text: all ? t('Na razie nie ma tu wpisów.') : t('Na razie nie ma tu większych zmian. Drobne znajdziesz w zakładce „Wszystkie”.') }) : shown.map((entry) => (entry.name ? changeTile(entry) : smallEntry(entry))));
      newsSeen(entries, seen);
    })
    .catch((error) => {
      if (!gone) fill(body, h('p', { class: 'chat-error', role: 'status', text: error.message }));
    });
  return {
    unmount() {
      gone = true;
    },
  };
}

// One entry: a bigger change with the votes, the answer and the comments, or
// a small one with its text alone.
function mountChange(container, id) {
  let gone = false;
  let talk = null;
  const page = h('div', { class: 'news-screen' }, pageHeading(t('Co nowego?'), null, { back: NEWS_HASH }), h('p', { class: 'muted', text: t('Wczytywanie…') }));
  fill(container, page);

  function show(entry) {
    const when = `${dayOf(entry.publishedAt)}, ${timeFormat.format(new Date(entry.publishedAt))}`;
    const text = h('div', { class: 'change-text' }, writtenText(entry.body));
    if (!entry.name) {
      fill(page, pageHeading(entry.title, when, { back: `${NEWS_HASH}/${ALL}` }), h('section', { class: 'card change-about' }, text));
      return;
    }
    // A long text is folded, so the votes and the comments stay near.
    const more = h('button', {
      type: 'button',
      class: 'quiet-button change-more',
      'aria-expanded': 'false',
      text: t('Pokaż całość'),
      hidden: true,
      onClick: () => {
        const whole = text.classList.toggle('change-text--folded') === false;
        more.setAttribute('aria-expanded', String(whole));
        more.textContent = whole ? t('Zwiń') : t('Pokaż całość');
      },
    });
    const rate = h('div', { class: 'change-rate' });
    const drawRate = () => {
      const onVote = async (way) => {
        await voteOn(entry, way);
        drawRate();
      };
      fill(
        rate,
        h('div', { class: 'change-rate-row' }, h('p', { text: t('Jak Ci się podoba?') }), mayVote() && ['up', 'down'].map((way) => thumb(way, { mine: entry.mine, count: entry.mine ? entry[way] : null, big: true, onVote }))),
        entry.mine && shareBar(entry.up, entry.down, 'change-bar--big'),
        h('p', {
          class: 'change-note',
          text: !mayVote()
            ? opensAt()
            : entry.mine
              ? t('{share}% w górę, {votes}. Głos możesz zmienić albo cofnąć.', { share: shareUp(entry.up, entry.down), votes: countOf(entry.up + entry.down, 'głos', 'głosy', 'głosów') })
              : t('Wynik zobaczysz po oddaniu głosu.'),
        }),
      );
    };
    drawRate();
    const about = h(
      'div',
      { class: 'change-column' },
      h('section', { class: 'card change-about' }, text, more, rate),
      entry.answer &&
        h(
          'section',
          { class: 'card change-answer' },
          h('p', { class: 'change-answer-head' }, icon('pin', { size: 16 }), h('strong', { text: t('Odpowiedź autora') }), h('span', { class: 'change-meta', text: dayOf(entry.answeredAt) })),
          writtenText(entry.answer),
        ),
    );
    talk = entry.talk && mayVote() ? mountTalk(entry.id) : null;
    fill(page, pageHeading(entry.name, `${entry.title} · ${when}`, { back: NEWS_HASH }), h('div', { class: talk ? 'change-entry change-entry--talk' : 'change-entry' }, about, talk?.element));
    text.classList.add('change-text--folded');
    if (text.scrollHeight > text.clientHeight + 24) more.hidden = false;
    else text.classList.remove('change-text--folded');
  }

  call('GET', `/api/news/entry?id=${id}`)
    .then(({ entry }) => {
      if (!gone) show(entry);
    })
    .catch((error) => {
      if (!gone) fill(page, pageHeading(t('Co nowego?'), null, { back: NEWS_HASH }), h('p', { class: 'chat-error', role: 'status', text: error.message }));
    });
  return {
    unmount() {
      gone = true;
      talk?.stop();
    },
  };
}

// The comments under a change: a line to write in, or the chat's rules to
// accept, or until when the chat is silenced, and the comments, the newest
// first. They are asked for once, as the change opens, and after one's own.
function mountTalk(id) {
  const channel = `news:${id}`;
  const comment = '/api/news/talk';
  const { chat } = state.content;
  let account = null;
  let comments = [];
  let shown = PAGE;
  let gone = false;
  const count = h('span', { text: '' });
  const list = h('ol', { class: 'chat-list' });
  const empty = h('p', { class: 'muted', text: t('Wczytywanie…') });
  const more = h('button', {
    type: 'button',
    class: 'button button--world button--small change-older',
    text: t('Pokaż starsze'),
    hidden: true,
    onClick: () => {
      shown += PAGE;
      drawList();
    },
  });
  const footer = h('div', { class: 'change-write' });
  const element = h('section', { class: 'change-talk', 'aria-label': t('Komentarze') }, h('h2', { class: 'change-talk-title' }, t('Komentarze'), ' ', count), footer, empty, list, more);

  const limit = () => (account?.role === 'admin' ? chat.adminMaxLength : chat.maxLength);
  const text = h('input', { type: 'text', id: 'news-comment', autocomplete: 'off', enterkeyhint: 'send', 'aria-label': t('Zostaw komentarz'), placeholder: t('Zostaw komentarz…'), onInput: () => countSigns() });
  const counter = h('span', { class: 'chat-count', hidden: true });
  function countSigns() {
    const used = chatLength(text.value, account?.role === 'admin');
    const look = lengthState(used, limit());
    counter.hidden = !look;
    counter.classList.toggle('chat-count--near', look === 'near');
    counter.classList.toggle('chat-count--full', look === 'full');
    counter.textContent = look ? `${used}/${limit()}` : '';
  }
  const send = h('button', { type: 'submit', class: 'button button--system chat-send', text: t('Wyślij') });
  const form = h(
    'form',
    {
      class: 'chat-form',
      onSubmit: (event) => {
        event.preventDefault();
        withButton(send, async () => {
          if (!text.value.trim()) return;
          const { message } = await call('POST', comment, { channel, text: text.value });
          text.value = '';
          countSigns();
          comments = [message, ...comments.filter((one) => one.id !== message.id)];
          drawList();
        });
      },
    },
    h('div', { class: 'chat-form-row' }, h('span', { class: 'chat-field' }, text, counter), send),
  );

  function drawFooter() {
    if (account.mutedUntil) {
      fill(footer, h('p', { class: 'chat-muted', text: t('Czat jest dla Ciebie wyciszony {until}.', { until: untilText(account.mutedUntil) }) }));
      return;
    }
    if (account.rulesAccepted) {
      text.maxLength = account.role === 'admin' ? chat.linkMaxLength : chat.maxLength;
      fill(footer, form);
      return;
    }
    fill(
      footer,
      h('button', {
        type: 'button',
        class: 'button button--world',
        text: t('Zostaw komentarz'),
        onClick: () =>
          fill(
            footer,
            h(
              'section',
              { class: 'card chat-rules', 'aria-label': t('Zasady czatu') },
              h('h2', { class: 'card-title', text: t('Zasady czatu') }),
              h('p', { class: 'muted', text: t('W komentarzach obowiązują te same zasady co na czacie.') }),
              chat.rules.map((line) => h('p', { text: line })),
              h('button', {
                type: 'button',
                class: 'button button--system',
                text: t('Akceptuję zasady czatu'),
                onClick: (event) =>
                  withButton(event.currentTarget, async () => {
                    await call('POST', `${comment}/rules`);
                    account.rulesAccepted = true;
                    drawFooter();
                    text.focus();
                  }),
              }),
            ),
          ),
      }),
    );
  }

  const drop = (gone) => {
    comments = comments.filter((one) => !gone(one));
    drawList();
  };
  const act = (label, run, kind = 'world') => h('button', { type: 'button', class: `button button--${kind}`, text: label, onClick: (event) => withButton(event.currentTarget, run) });

  async function remove(message) {
    const sure = await confirmAction({ title: t('Usunąć komentarz?'), text: t('Komentarz zniknie u wszystkich. Tego nie da się cofnąć.'), confirmLabel: t('Usuń'), danger: true });
    if (!sure) return;
    try {
      await call('POST', `${comment}/delete`, { messageId: message.id });
    } finally {
      // Gone already, it goes from this page too.
      await load();
    }
    toast(t('Komentarz usunięty.'));
  }

  // The sheet of someone else's comment, as of a message of the chat. One who
  // plays on another server cannot be looked at from here, nor written to.
  function openComment(message) {
    const moderates = account.role === 'admin' || (account.role === 'moderator' && !message.role);
    const decide = (action, words) => async () => {
      await call('POST', `${comment}/moderate`, { messageId: message.id, action });
      closeSheet();
      toast(words);
      if (action === 'hide') drop((one) => one.id === message.id);
    };
    openSheet(
      h('h2', { class: 'sheet-title chat-sheet', text: message.name }),
      h('p', { class: 'sheet-text chat-sheet-text' }, withWays(message)),
      // [Serwery]
      message.server && h('p', { class: 'sheet-text muted', text: t('Ta postać gra na Serwerze {server}.', { server: message.server }) }),
      // [/Serwery]
      h(
        'div',
        { class: 'chat-sheet-actions' },
        !message.server && [
          act(t('Zobacz postać'), () => openProfile(message.name)),
          act(t('Prywatna wiadomość'), () => {
            closeSheet();
            if (!wantConversation({ id: message.characterId, name: message.name })) location.hash = '#/czat';
          }),
        ],
        act(
          t('Zgłoś'),
          async () => {
            const { text: done } = await call('POST', `${comment}/report`, { messageId: message.id });
            closeSheet();
            toast(done);
          },
          'danger',
        ),
        act(t('Ukryj wiadomości tej postaci'), async () => {
          await call('POST', `${comment}/block`, { messageId: message.id });
          closeSheet();
          drop((one) => one.name === message.name && !one.own);
          toast(t('Wiadomości postaci {name} są ukryte. Pokażesz je znowu w ustawieniach czatu, pod zębatką przy tytule.', { name: message.name }));
        }),
        moderates && [
          h('p', { class: 'chat-sheet-label', text: t('Moderacja') }),
          act(t('Usuń komentarz'), decide('hide', t('Komentarz usunięty.')), 'danger'),
          act(t('Wycisz na dobę'), decide('muteDay', t('Czat wyciszony na dobę.'))),
          act(t('Wycisz na stałe'), decide('muteForever', t('Czat wyciszony na stałe.')), 'danger'),
        ],
      ),
    );
  }

  // "A→ Przetłumacz" under a comment in the other language, as in the chat.
  function translation(message) {
    if (message.own || !message.language || message.language === language()) return [];
    const words = h('div', { class: 'chat-translation', hidden: true });
    let made = false;
    const button = h('button', {
      type: 'button',
      class: 'chat-translate',
      text: t('A→ Przetłumacz'),
      onClick: () =>
        withButton(button, async () => {
          if (!made) {
            const translated = await askTranslation(message.id, `${comment}/translate`);
            if (translated === null) return;
            fill(words, h('p', { class: 'chat-translation-text', text: translated }), h('small', { class: 'chat-translation-note', text: t('Tłumaczenie maszynowe') }));
            made = true;
          }
          words.hidden = !words.hidden;
          button.textContent = words.hidden ? t('A→ Przetłumacz') : t('A→ Oryginał');
        }),
    });
    return [words, button];
  }

  const levelOf = ({ level, server }) => {
    // [Serwery]
    if (server) return t('poz. {level} · Serwer {server}', { level, server });
    // [/Serwery]
    return t('poz. {level}', { level });
  };

  const commentItem = (message) =>
    h(
      'li',
      { class: message.own ? 'chat-message change-comment chat-message--own' : 'chat-message change-comment', 'data-id': message.id },
      h(
        'div',
        { class: 'chat-head' },
        icon(CLASS_ICONS[message.classId] ?? 'person', { size: 14, className: 'chat-class' }),
        framedName(
          message.server
            ? h('strong', { class: 'chat-name', text: message.name })
            : h('button', { type: 'button', class: 'chat-name', 'aria-label': t('{name}: zobacz postać', { name: message.name }), onClick: (event) => withButton(event.currentTarget, () => openProfile(message.name)), text: message.name }),
          message.nameColor,
          message.name,
        ),
        tagAndCrest(message.guildTag, message.guildCrest),
        message.role && h('span', { class: `chat-role chat-role--${message.role}`, text: `(${message.role})` }),
        h('span', { class: 'chat-level', text: levelOf(message) }),
        h('time', { class: 'chat-time', datetime: new Date(message.createdAt).toISOString(), text: stamp(message.createdAt) }),
        h('button', { type: 'button', class: 'quiet-button', text: message.own ? t('Usuń') : t('Zgłoś'), onClick: (event) => withButton(event.currentTarget, async () => (message.own ? remove(message) : openComment(message))) }),
      ),
      h('p', { class: 'chat-text' }, hasWay(message) ? withWays(message) : message.text),
      ...translation(message),
    );

  function drawList() {
    count.textContent = String(comments.length);
    empty.hidden = comments.length > 0;
    empty.textContent = t('Nikt jeszcze nic nie napisał. Twój komentarz może być pierwszy.');
    fill(list, comments.slice(0, shown).map(commentItem));
    more.hidden = comments.length <= shown;
  }

  async function load() {
    const answer = await call('GET', `${comment}?channel=${channel}`);
    if (gone) return;
    account = { role: answer.role, rulesAccepted: answer.rulesAccepted, mutedUntil: answer.mutedUntil };
    comments = answer.messages.reverse();
    if (!form.isConnected) drawFooter();
    drawList();
  }
  load().catch((error) => {
    empty.textContent = error.message;
  });

  return {
    element,
    stop() {
      gone = true;
    },
  };
}
