// The Znajomi in the Społeczność (src/server/community.js): the Upominki
// waiting to be collected, the invitations to accept, the Pojedynki
// towarzyskie where they are on (1586, src/server/friend-duels.js), the
// friends with a Wymiana to propose (trade.js), today's Upominek to send, a
// duel to challenge to and the Chata to look into, a name to invite, the
// characters the System suggests to invite and the invitations sent. The
// friends stand by their level, the highest first, each with when it was last
// online (the author, 10.11.2026: „Sortowanie listy znajomych po poziomach
// oraz wskazywanie u każdego kiedy ostatnio był online.”). A tap on a name
// shows that character (profile.js), where a friendship also ends; „Usuń
// kilku” over the list marks as many as one likes and ends them all at once
// (marking.js).

import { createArena } from '../arena.js';
import { friendsSeen } from '../chat-news.js';
import { fill, h, icon } from '../dom.js';
import { countOf, dateTimeFormat, formatNumber } from '../format.js';
import { howButton } from '../how.js';
import { t } from '../i18n.js';
import { CLASS_ICONS } from '../icons.js';
import { lastSeen } from '../last-seen.js';
import { markBar, markRoom } from '../marking.js';
import { canShare, copyText, shareLink } from '../native-app.js';
import { openProfile } from '../profile.js';
import { playSound } from '../sound.js';
import { call, isUnlocked, serverNow, state, walletEntries } from '../state.js';
import { afterSheet, foldPart, framedName, howItWorks, openSheet, tagAndCrest, toast, withButton } from '../ui.js';
// [Chata]
import { visitButton } from './house.js';
// [/Chata]
import { proposeTrade } from './trade.js';

const resourceName = (id) => walletEntries().find((entry) => entry.id === id)?.name ?? id;
// A friend's dot in words: green, yellow and red (styles.css), shown in
// the page's language (t()).
const STATUS = { online: 'online', busy: 'zajęty, teraz bez wymiany', offline: 'offline' };
// When a friend was last online (last-seen.js), in the page's language.
const SEEN = { now: 'teraz', minutes: '{count} min temu', hours: '{count} godz. temu', yesterday: 'wczoraj', days: '{count} dni temu' };

// A text of the data with its {…} filled.
const say = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));

// How long ago something was, in words: "teraz" for what lasts (`online`),
// nothing for what never was.
export function agoText(at, now, online = false) {
  const seen = lastSeen(at, now, online);
  return seen && t(SEEN[seen.unit], { count: formatNumber(seen.count) });
}
// A character's last time online, beside its level: "teraz" while online,
// else how long ago; nothing for one never seen. Also beside the Gildia's
// members (guild.js).
export function seenTag(seenAt, online) {
  const text = agoText(seenAt, serverNow(), online);
  return text && h('span', { class: 'friend-seen', title: t('Ostatnio online'), text });
}

// A friend's: "teraz" while its dot is green or yellow; a character the
// System suggests has no dot, and "teraz" while its player plays (`online`).
const seenLine = (person) => seenTag(person.lastSeen, person.status ? person.status !== 'offline' : Boolean(person.online));

// What the Upominki collected held: "Punkty Czasu +3, Złoto +40, Drewno +5".
export const giftText = (reward) =>
  [
    t('Punkty Czasu +{count}', { count: formatNumber(reward.timePoints) }),
    reward.gold > 0 && t('Złoto +{count}', { count: formatNumber(reward.gold) }),
    ...Object.entries(reward.resources).map(([id, amount]) => `${resourceName(id)} +${formatNumber(amount)}`),
  ]
    .filter(Boolean)
    .join(', ');

export function mountFriends(container) {
  const { gift } = state.content.community;
  let view = null;
  // The card „Poleć grę” (/api/referrals), asked for beside the Znajomi.
  let referral = null;
  // The Propozycje Systemu (/api/friends/suggestions) as drawn, null until
  // they come; whether they were asked for, and why the first ask failed.
  let suggested = null;
  let suggestedAsked = false;
  // The friendships marked to end, by their id, while „Usuń kilku” is open.
  let removing = null;
  let suggestedError = null;
  let gone = false;
  // A duel played back now (arena.js), stopped once its sheet closes or
  // the Znajomi go.
  let watching = null;
  const body = h('div', { class: 'friends' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));

  // The line to invite a character by its name stays as typed between the
  // answers.
  const name = h('input', {
    type: 'text',
    id: 'friend-name',
    maxlength: '20',
    autocomplete: 'off',
    autocapitalize: 'none',
    enterkeyhint: 'send',
    placeholder: t('Imię postaci'),
    'aria-label': t('Imię postaci do zaproszenia'),
  });
  const inviteButton = h('button', { type: 'submit', class: 'button button--system chat-send', text: t('Zaproś') });
  const inviteForm = h(
    'form',
    {
      class: 'chat-form',
      onSubmit: (event) => {
        event.preventDefault();
        withButton(inviteButton, async () => {
          const value = name.value.trim();
          if (!value) return;
          await act('/api/friends/invite', { name: value })();
          name.value = '';
        });
      },
    },
    name,
    inviteButton,
  );
  fill(container, body);

  function show(next) {
    if (gone) return;
    view = next;
    friendsSeen(view);
    // The Propozycje Systemu are asked for once, when the list has room.
    if (!suggestedAsked && !listFull()) {
      suggestedAsked = true;
      suggest().catch((error) => {
        suggestedError = error.message;
        show(view);
      });
    }
    if (removing) fill(body, removeCard());
    else fill(body, giftsCard(), incomingCard(), duelsCard(), friendsCard(), inviteCard(), suggestionsCard(), referralCard(), outgoingCard());
  }

  // Whether the friends and the invitations sent fill the list: then the
  // System suggests nobody, and the server is not asked.
  const listFull = () => view.friends.length + view.outgoing.length >= view.max;

  // A new set of the Propozycje Systemu, drawn by the server.
  async function suggest() {
    const answer = await call('GET', '/api/friends/suggestions');
    suggested = answer.suggestions;
    suggestedError = null;
    show(view);
  }

  // An action answered with the Znajomi anew, its words in a toast.
  const act = (path, data, said) => async () => {
    const answer = await call('POST', path, data);
    show(answer);
    const words = answer.text ?? said;
    if (words) toast(words);
  };
  const button = (label, run, kind = 'world', extra = {}) =>
    h('button', { type: 'button', class: `button button--${kind} button--small`, text: label, onClick: (event) => withButton(event.currentTarget, run), ...extra });

  // A character in a row: a friend's dot first (online, busy, offline), its
  // class, its name to tap and its level.
  const who = (person, ...more) =>
    h(
      'div',
      { class: 'friend-who' },
      person.status && h('span', { class: `friend-status friend-status--${person.status}`, role: 'img', 'aria-label': t(STATUS[person.status]), title: t(STATUS[person.status]) }),
      icon(CLASS_ICONS[person.classId] ?? 'person', { size: 16, className: 'chat-class' }),
      framedName(
        removing
          ? h('span', { class: 'chat-name', text: person.name })
          : h('button', {
              type: 'button',
              class: 'chat-name',
              text: person.name,
              'aria-label': t('{name}: zobacz postać', { name: person.name }),
              onClick: (event) => withButton(event.currentTarget, () => openProfile(person.name, { onChange: show })),
            }),
        person.nameColor,
      ),
      tagAndCrest(person.guildTag, person.guildCrest),
      // A friend's level and its last time online stay together on a line.
      Object.hasOwn(person, 'lastSeen')
        ? h('span', { class: 'friend-level' }, h('span', { class: 'chat-level', text: t('poz. {level}', { level: person.level }) }), seenLine(person))
        : h('span', { class: 'chat-level', text: t('poz. {level}', { level: person.level }) }),
      more,
    );

  function giftsCard() {
    const { waiting, claimedToday, claimsPerDay } = view.gifts;
    const left = Math.max(0, claimsPerDay - claimedToday);
    const ready = Math.min(waiting, left);
    // The friends not given today's Upominek yet, for "Wyślij wszystkie".
    const unsent = view.friends.filter((person) => !person.sentToday).length;
    return h(
      'section',
      { class: 'card friends-gifts', 'aria-labelledby': 'friends-gifts-title' },
      h('h2', { class: 'card-title', id: 'friends-gifts-title' }, icon('gift', { size: 22 }), t('Upominki')),
      // The author: all of it under "Jak to działa?".
      howItWorks(null, [
        t('Każdego dnia możesz wysłać każdemu znajomemu jeden {gift}: {points} i trochę złota albo surowców.', {
          gift: gift.name,
          points: countOf(gift.timePoints, 'Punkt Czasu', 'Punkty Czasu', 'Punktów Czasu'),
        }),
        t('Dziennie odbierzesz do {count}.', { count: claimsPerDay }),
      ]),
      h('p', {
        class: 'friends-gifts-count',
        text: t('{waiting} Dziś odebrano {count} z {max}.', {
          waiting: waiting === 0 ? t('Żaden upominek nie czeka.') : t('Czeka: {gifts}.', { gifts: countOf(waiting, 'upominek', 'upominki', 'upominków') }),
          count: claimedToday,
          max: claimsPerDay,
        }),
      }),
      ready > 0 && button(t('Odbierz upominki ({count})', { count: ready }), claim, 'system', { class: 'button button--system' }),
      waiting > 0 && left === 0 && h('p', { class: 'muted', text: t('Kolejne odbierzesz od północy.') }),
      unsent > 0 && button(t('Wyślij wszystkie ({count})', { count: unsent }), sendAll, 'world', { class: 'button button--world' }),
    );
  }

  // Today's Upominek to every friend not given one yet (the author: "Wyślij
  // wszystkie w Upominkach tak jak Odbierz wszystkie").
  async function sendAll() {
    const answer = await call('POST', '/api/friends/gift-all');
    show(answer);
    toast(t('Wysłano {gifts}.', { gifts: countOf(answer.sent, 'upominek', 'upominki', 'upominków') }));
  }

  async function claim() {
    const answer = await call('POST', '/api/friends/claim');
    playSound('collect');
    show(answer);
    toast(t('Odebrano {gifts}: {reward}.', { gifts: countOf(answer.reward.count, 'upominek', 'upominki', 'upominków'), reward: giftText(answer.reward) }));
  }

  // The Pojedynki towarzyskie (1586): open where the server gives the
  // Znajomi their duels (friend-duels.js), to a character with the Arena.
  const duelsOpen = () => Boolean(view.duels) && isUnlocked('arena');
  const duelWords = () => state.content.community.duels.texts;

  // A duel's action answered with the duels anew, its words in a toast.
  const duelAct = (path, data) => async () => {
    const answer = await call('POST', path, data);
    show({ ...view, duels: answer.duels });
    if (answer.text) toast(answer.text);
  };

  // A friend's „Pojedynek”, a challenge to a duel, while the friend has the
  // Arena too (`duels`) and no challenge waits between the two:
  // „Wyzwano” while the character's own waits, and „Odpowiedz” while the
  // friend's waits, which leads to it in the card Pojedynki towarzyskie
  // above, on its „Przyjmij”.
  function duelButton(person) {
    if (!duelsOpen() || !person.duels) return null;
    const words = duelWords();
    const same = (one) => one.characterId === person.characterId;
    const waiting = view.duels.incoming.find(same);
    if (waiting)
      return h(
        'button',
        {
          type: 'button',
          class: 'button button--world button--small friend-gift',
          'aria-label': say(words.answerLabel, { name: person.name }),
          onClick: () => {
            const row = container.querySelector(`.friend-duel[data-duel="${waiting.id}"]`);
            if (!row) return;
            row.scrollIntoView({ block: 'center' });
            row.querySelector('.friend-actions button')?.focus({ preventScroll: true });
          },
        },
        icon('swords', { size: 16 }),
        words.answer,
      );
    if (view.duels.outgoing.some(same)) return h('span', { class: 'friend-sent' }, icon('swords', { size: 16 }), words.challengedTag);
    return h(
      'button',
      {
        type: 'button',
        class: 'button button--world button--small friend-gift',
        'aria-label': say(words.challengeLabel, { name: person.name }),
        onClick: (event) => withButton(event.currentTarget, duelAct('/api/friends/duel', { id: person.characterId })),
      },
      icon('swords', { size: 16 }),
      words.challenge,
    );
  }

  // A duel played back in a sheet under its title and result, on the
  // Arena's sand (as pvp-arena.js plays a fight), from the side of the one
  // who watches: its character among the allies at the bottom.
  function playDuel(duel) {
    const words = duelWords();
    const playback = createArena(duel.fight, { autoplay: 'now', board: state.content.community.duels.fightBoard });
    watching = playback;
    openSheet(h('h2', { class: 'sheet-title', text: say(words.watchTitle, { name: duel.name }) }), h('p', { class: 'pvp-arena-result', text: say(words[duel.result], { name: duel.name }) }), playback.element);
    afterSheet(() => {
      playback.stop();
      if (watching === playback) watching = null;
    });
  }

  // A challenge accepted: the duel is fought at once on the server and
  // played back here.
  async function acceptDuel(one) {
    const answer = await call('POST', '/api/friends/duel/accept', { id: one.id });
    show({ ...view, duels: answer.duels });
    if (!gone) playDuel(answer.duel);
  }

  // A duel fought, its log fetched at the tap.
  async function watchDuel(one) {
    const answer = await call('GET', `/api/friends/duels/${one.id}`);
    if (!gone) playDuel(answer.duel);
  }

  // The card Pojedynki towarzyskie, only while something is in it: the
  // challenges waiting for the character's answer, each with „Przyjmij”
  // and „Odrzuć”; its own waiting for a friend's, with „Wycofaj”; and its
  // last duels, folded under their title, each with its result, when it
  // was fought, „Nowy” while not seen and „Obejrzyj walkę”. A friend's
  // „Pojedynek” in the list under it starts one.
  function duelsCard() {
    if (!duelsOpen()) return null;
    const { incoming, outgoing, recent, hours, keepDays } = view.duels;
    if (incoming.length + outgoing.length + recent.length === 0) return null;
    const words = duelWords();
    const time = (at) => dateTimeFormat.format(new Date(at));
    const badges = { win: t('Wygrana'), loss: t('Przegrana'), draw: t('Remis') };
    const fresh = recent.filter((one) => one.fresh).length;
    const waiting = (list, line, actions) =>
      list.length > 0 &&
      h(
        'ul',
        { class: 'friends-list' },
        list.map((one) =>
          h(
            'li',
            { class: 'friend friend-duel', 'data-duel': one.id },
            h('div', { class: 'friend-duel-text' }, who(one), h('p', { class: 'friend-duel-line', text: say(line, { time: time(one.until) }) })),
            h('div', { class: 'friend-actions' }, actions(one)),
          ),
        ),
      );
    const result = (one) =>
      h(
        'li',
        { class: 'friend friend-duel' },
        h(
          'div',
          { class: 'friend-duel-text' },
          who(one),
          h(
            'p',
            { class: 'friend-duel-line' },
            h('span', { class: `pvp-arena-badge pvp-arena-badge--${one.result} friend-duel-badge`, text: badges[one.result] }),
            one.fresh && h('span', { class: 'pvp-arena-new', text: words.fresh }),
            time(one.at),
          ),
        ),
        h(
          'button',
          {
            type: 'button',
            class: 'button button--world button--small pvp-arena-watch',
            'aria-label': `${t('Obejrzyj walkę')}: ${one.name}`,
            onClick: (event) => withButton(event.currentTarget, () => watchDuel(one)),
          },
          icon('eye', { size: 16 }),
          h('span', { text: t('Obejrzyj walkę') }),
        ),
      );
    return h(
      'section',
      { class: 'card friends-duels', 'aria-labelledby': 'friends-duels-title' },
      h('h2', { class: 'card-title', id: 'friends-duels-title' }, icon('swords', { size: 22 }), words.title),
      howButton({ label: words.title, rules: words.how, vars: { time: countOf(hours, 'godzina', 'godziny', 'godzin'), days: keepDays } }),
      waiting(incoming, words.incoming, (one) => [button(t('Przyjmij'), () => acceptDuel(one), 'system'), button(t('Odrzuć'), duelAct('/api/friends/duel/decline', { id: one.id }))]),
      waiting(outgoing, words.outgoing, (one) => button(words.withdraw, duelAct('/api/friends/duel/decline', { id: one.id }))),
      recent.length > 0 &&
        foldPart(
          { key: 'friend-duels', title: `${words.recent} (${recent.length})`, open: true, force: fresh > 0, dot: fresh > 0, className: 'friends-duels-recent' },
          h('ul', { class: 'friends-list' }, recent.map(result)),
        ),
    );
  }

  function incomingCard() {
    if (view.incoming.length === 0) return null;
    return h(
      'section',
      { class: 'card', 'aria-labelledby': 'friends-incoming-title' },
      h('h2', { class: 'card-title', id: 'friends-incoming-title', text: t('Zaproszenia') }),
      h(
        'ul',
        { class: 'friends-list' },
        view.incoming.map((person) =>
          h(
            'li',
            { class: 'friend' },
            who(person),
            h(
              'div',
              { class: 'friend-actions' },
              button(t('Przyjmij'), act('/api/friends/accept', { id: person.id }), 'system'),
              button(t('Odrzuć'), act('/api/friends/remove', { id: person.id }, t('Zaproszenie od postaci {name} odrzucone.', { name: person.name }))),
            ),
          ),
        ),
      ),
    );
  }

  function friendsCard() {
    // How many buttons a friend may have, each kind in a column of its own.
    const buttons = 2 + (duelsOpen() ? 1 : 0) + (view.friends.some((person) => person.house) ? 1 : 0);
    return h(
      'section',
      { class: 'card', 'aria-labelledby': 'friends-title' },
      h(
        'div',
        { class: 'friends-head' },
        h('h2', { class: 'card-title', id: 'friends-title', text: t('Znajomi ({count}/{max})', { count: view.friends.length, max: view.max }) }),
        view.friends.length > 0 && button(t('Usuń kilku'), startRemoving),
      ),
      view.friends.length === 0
        ? h('p', {
            class: 'muted',
            text: t('Nie masz jeszcze znajomych. Wybierz imię postaci na czacie albo w Rankingu i zaproś ją w jej karcie. Możesz też wpisać imię poniżej.'),
          })
        : h(
            'ul',
            { class: `friends-list${buttons > 2 ? ' friends-list--columns' : ''}${buttons > 3 ? ' friends-list--four' : ''}`, vars: { '--buttons': buttons } },
            view.friends.map((person) =>
              h(
                'li',
                { class: 'friend' },
                who(person, person.waiting > 0 && h('span', { class: 'friend-waiting', title: t('Upominek od tej postaci czeka') }, icon('gift', { size: 14 }))),
                h(
                  'div',
                  { class: 'friend-actions' },
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'button button--world button--small friend-gift',
                      'aria-label': t('Wymiana: {name}', { name: person.name }),
                      onClick: (event) => withButton(event.currentTarget, () => proposeTrade({ id: person.characterId, name: person.name })),
                    },
                    icon('swap', { size: 16 }),
                    t('Wymiana'),
                  ),
                  person.sentToday
                    ? h('span', { class: 'friend-sent' }, icon('gift', { size: 16 }), t('Wysłany'))
                    : h(
                        'button',
                        {
                          type: 'button',
                          class: 'button button--system button--small friend-gift',
                          'aria-label': t('Wyślij {gift}: {name}', { gift: gift.name, name: person.name }),
                          onClick: (event) => withButton(event.currentTarget, act('/api/friends/gift', { id: person.id })),
                        },
                        icon('gift', { size: 16 }),
                        t('Wyślij'),
                      ),
                  duelButton(person),
                  // [Chata]
                  person.house && visitButton(person.name, 'friend-gift'),
                  // [/Chata]
                ),
              ),
            ),
          ),
    );
  }

  // „Usuń kilku” (a player, 1.01.2027: „żeby też była możliwość szybkiego
  // usunięcia”, with no card to open for each and no question after): the
  // friends alone, a tap marks one or takes the mark off, and the bar at the
  // bottom ends the friendships marked. Their names stand in it, so nothing
  // more is asked.
  function startRemoving() {
    removing = new Set();
    show(view);
    container.scrollIntoView?.({ block: 'start' });
  }

  function removeCard() {
    const here = new Set(view.friends.map(({ id }) => id));
    for (const id of removing) if (!here.has(id)) removing.delete(id);
    const leave = () => {
      removing = null;
      show(view);
    };
    const go = h('button', {
      type: 'button',
      class: 'button button--danger',
      'data-friends': 'remove',
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          const ids = [...removing];
          const answer = await call('POST', '/api/friends/remove', { ids });
          removing = null;
          show(answer);
          toast(t('Usunięto znajomych: {count}.', { count: ids.length }));
        }),
    });
    const bar = markBar({
      names: () => view.friends.filter(({ id }) => removing.has(id)).map(({ name }) => name),
      go,
      goText: (count) => (count > 0 ? t('Usuń ({count})', { count }) : t('Usuń')),
      onCancel: leave,
    });
    const row = (person) => {
      const mark = h(
        'button',
        {
          type: 'button',
          class: 'friend-mark',
          'aria-pressed': String(removing.has(person.id)),
          onClick: () => {
            if (!removing.delete(person.id)) removing.add(person.id);
            mark.setAttribute('aria-pressed', String(removing.has(person.id)));
            bar.update();
          },
        },
        h('span', { class: 'friend-mark-box', 'aria-hidden': 'true' }, icon('check', { size: 16 })),
        who(person),
      );
      return h('li', { class: 'friend' }, mark);
    };
    return markRoom(
      h(
        'section',
        { class: 'card', 'aria-labelledby': 'friends-title' },
        h('h2', { class: 'card-title', id: 'friends-title', text: t('Znajomi ({count}/{max})', { count: view.friends.length, max: view.max }) }),
        h('p', { class: 'muted', text: t('Dotknij tych, których chcesz usunąć.') }),
        h('ul', { class: 'friends-list' }, view.friends.map(row)),
      ),
      bar.node,
    );
  }

  const inviteCard = () =>
    h('section', { class: 'card', 'aria-labelledby': 'friends-invite-title' }, h('h2', { class: 'card-title', id: 'friends-invite-title', text: t('Zaproś postać') }), inviteForm);

  // „Propozycje Systemu” (1455; the author, 3.12.2026: „Dodaj funkcje
  // proponowania losowych osób z gry przez System w liście znajomych”),
  // under „Zaproś postać”: the System's line and a few characters drawn at
  // random each time the Znajomi open, each in a friend's row with „Zaproś”,
  // which invites it by its name as the line above does. One invited stays
  // in its place with „Zaproszono” (so does one invited from its card, or a
  // friend meanwhile); „Inne propozycje” draws a new set. With the list
  // full, one line says so instead.
  function suggestionsCard() {
    const words = state.content.community.suggestions.texts;
    const invited = new Set([...view.friends, ...view.outgoing].map((person) => person.characterId));
    const more = () =>
      h(
        'button',
        { type: 'button', class: 'button button--world friends-suggestions-more', onClick: (event) => withButton(event.currentTarget, suggest) },
        icon('dice', { size: 18 }),
        words.more,
      );
    const row = (person) =>
      h(
        'li',
        { class: 'friend' },
        who(person),
        h(
          'div',
          { class: 'friend-actions' },
          invited.has(person.characterId)
            ? h('button', { type: 'button', class: 'button button--system button--small friend-invited', disabled: true }, icon('check', { size: 16 }), words.invited)
            : button(t('Zaproś'), act('/api/friends/invite', { name: person.name }), 'system'),
        ),
      );
    let parts;
    if (listFull()) parts = [h('p', { class: 'muted', text: t('Masz już {count} znajomych i zaproszeń. Usuń kogoś, żeby zaprosić nową postać.', { count: view.max }) })];
    else if (suggestedError !== null) parts = [h('p', { class: 'chat-error', role: 'status', text: suggestedError }), more()];
    else if (suggested === null) parts = [h('p', { class: 'muted', text: t('Wczytywanie…') })];
    else if (suggested.length === 0) parts = [h('p', { class: 'muted', text: words.none })];
    else parts = [h('p', { class: 'friends-suggestions-intro', text: words.intro }), h('ul', { class: 'friends-list' }, suggested.map(row)), more()];
    return h(
      'section',
      { class: 'card friends-suggestions', 'aria-labelledby': 'friends-suggestions-title' },
      h('h2', { class: 'card-title', id: 'friends-suggestions-title', text: words.title }),
      parts,
    );
  }

  // „Poleć grę” (982 A with the author's note, 15.11.2026; mock-ups 985;
  // src/server/referrals.js): the player's own link to the game with
  // „Kopiuj link” (and „Udostępnij” where the phone shares), the rewards
  // taken this month, the players who came by the link with their rewards
  // (given, „Odbierz”, or waiting for their level or a confirmed e-mail),
  // and, for one who came by another's link, who invited it with its own
  // reward.
  function referralCard() {
    if (!referral) return null;
    const words = state.content.community.referral.texts;
    const filled = (text, vars) => String(text ?? '').replace(/\{(\w+)\}/g, (_, key) => String(vars[key] ?? ''));
    const points = (count) => t('{count} PS', { count: formatNumber(count) });
    const [first, second] = referral.rules.milestones;
    const later = referral.rules.milestones.find((milestone) => milestone.newcomer > 0);
    const take = (body) => async () => {
      const answer = await call('POST', '/api/referrals/claim', body);
      referral = answer.referral;
      playSound('chest');
      if (view) show(view);
      if (answer.text) toast(answer.text);
    };
    // The link as shown, kept here: the button's helper runs the copy
    // without the click (withButton), so the copy must not look for it
    // there (a player's report, 24.11.2026: „Cannot read properties of
    // undefined (reading 'currentTarget')”).
    const url = h('span', { class: 'referral-url', text: referral.link.replace(/^https?:\/\//, '') });
    const copyLink = async () => {
      try {
        await copyText(referral.link);
        toast(words.copied);
      } catch {
        // Where the phone refuses the clipboard, the link is selected for a
        // long press to copy it.
        getSelection()?.selectAllChildren(url);
      }
    };
    const share = () => shareLink({ title: 'Insight', text: words.shareText, url: referral.link });
    // A reward of a player who came by the link.
    const reward = (person, one) =>
      one.state === 'given'
        ? h('span', { class: 'referral-reward referral-reward--given' }, icon('check', { size: 14 }), filled(words.given, { level: one.level, points: points(one.points) }))
        : one.state === 'ready'
          ? button(filled(words.claim, { points: points(one.points) }), take({ account: person.account, level: one.level }))
          : h('span', { class: 'referral-reward', text: filled(words.waiting, { level: one.level, points: points(one.points) }) });
    const invited = referral.invitedBy;
    return h(
      'section',
      { class: 'card referral-card', 'aria-labelledby': 'friends-referral-title' },
      h('h2', { class: 'card-title', id: 'friends-referral-title', text: words.title }),
      invited &&
        h(
          'div',
          { class: 'referral-invited' },
          h('p', { text: invited.state && invited.state !== 'given' ? filled(words.invited, { name: invited.name, level: invited.level, points: points(invited.points) }) : filled(words.invitedDone, { name: invited.name }) }),
          invited.state === 'ready' && button(filled(words.claim, { points: points(invited.points) }), take({ level: invited.level })),
        ),
      h('p', {
        text: filled(words.rules, {
          first: points(first?.referrer ?? 0),
          firstLevel: first?.level ?? 0,
          second: points(second?.referrer ?? 0),
          secondLevel: second?.level ?? 0,
          start: points(referral.rules.start),
          later: points(later?.newcomer ?? 0),
          laterLevel: later?.level ?? 0,
        }),
      }),
      h(
        'div',
        { class: 'referral-link' },
        url,
        h('div', { class: 'referral-actions' }, button(words.copy, copyLink, 'system'), canShare() && button(words.share, share, 'system')),
      ),
      h('p', { class: 'muted small', text: filled(words.month, { given: referral.month.given, limit: referral.month.limit }) }),
      referral.players.length > 0 && h('h3', { class: 'referral-subtitle', text: filled(words.players, { count: formatNumber(referral.players.length) }) }),
      referral.players.length > 0 &&
        h(
          'ul',
          { class: 'friends-list referral-list' },
          referral.players.map((person) =>
            h(
              'li',
              { class: 'friend referral-player' },
              person.name ? who(person) : h('div', { class: 'friend-who' }, h('span', { class: 'chat-level', text: words.noCharacter })),
              h('div', { class: 'referral-rewards' }, person.emailConfirmed ? null : h('span', { class: 'referral-reward referral-reward--wait', text: words.unconfirmed }), person.rewards.map((one) => reward(person, one))),
            ),
          ),
        ),
    );
  }

  function outgoingCard() {
    if (view.outgoing.length === 0) return null;
    return h(
      'section',
      { class: 'card', 'aria-labelledby': 'friends-outgoing-title' },
      h('h2', { class: 'card-title', id: 'friends-outgoing-title', text: t('Wysłane zaproszenia') }),
      h(
        'ul',
        { class: 'friends-list' },
        view.outgoing.map((person) =>
          h('li', { class: 'friend' }, who(person), button(t('Cofnij'), act('/api/friends/remove', { id: person.id }, t('Zaproszenie dla postaci {name} cofnięte.', { name: person.name })))),
        ),
      ),
    );
  }

  call('GET', '/api/referrals').then(
    (answer) => {
      referral = answer.referral;
      if (view && !gone) show(view);
    },
    () => {},
  );
  call('GET', '/api/friends').then(show, (error) => {
    if (!gone) fill(body, h('p', { class: 'chat-error', role: 'status', text: error.message }));
  });
  // The friends' dots follow who plays now: the list comes anew every 30
  // seconds while it is in front, but not while a name is being typed.
  const refresh = setInterval(() => {
    if (document.hidden || document.activeElement === name || !view) return;
    call('GET', '/api/friends').then(show, () => {});
  }, 30000);
  return {
    unmount() {
      gone = true;
      clearInterval(refresh);
      watching?.stop();
    },
  };
}
