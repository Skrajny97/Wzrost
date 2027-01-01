// The Kącina of the guild (src/server/guild-shrine.js; the author's 1201 A, accepted on the
// review page on 19.11.2026): the patron of this week with its seal, its bonus and its domain
// in the Próby, or the line that the guild has none, and under it the vote for the next one.
// Its three gods stand side by side with their votes (the author, 28.12.2026: „takie
// interfejsy zakładkowe i generyczne musimy je powoli zmieniać na kafelki”), the one that
// leads in gold and the character's own with a tick; the one tapped last tells what it gives
// under them, with the names of those who voted for it and "Głosuj" while the character has
// not voted (asked first, as a vote stays to the week's end). Then who leads now, a tie said
// so, and "Jak to działa?". The words come with the answer (data/guilds.json, shrine.texts),
// in the page's language; the card's own few go through t() (i18n.js). guildShrineCard()
// makes it, which asks for its part itself. Where GUILD_BET is on, the way to the guild's
// bet with the Czart (guild-bet.js) is on top.

import { godBust, godSeal } from './art.js';
import { checkGuildTodo } from './chat-news.js';
import { fill, h, icon } from './dom.js';
import { formatNumber, plural } from './format.js';
import { betWay } from './guild-bet.js';
import { t } from './i18n.js';
import { noteWindow, wayButton } from './note-board.js';
import { call } from './state.js';
import { confirmAction, toast, withButton } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

export function guildShrineCard() {
  let view = null;
  // The god looked at, by its id; at first the character's own, the one that leads, or the first.
  let looked = null;
  const card = h('div', { class: 'guild-shrine' }, h('section', { class: 'card' }, h('p', { class: 'muted', text: t('Wczytywanie…') })));

  const votes = (count) => `${formatNumber(count)} ${plural(count, ...view.texts.voteForms)}`;
  const bust = (god) => h('span', { class: 'shrine-bust', 'aria-hidden': 'true' }, godBust(god.id) ?? icon('spirit', { size: 32 }));
  const gives = (god) => [
    h('p', { class: 'shrine-bonus', text: filled(view.texts.bonus, { bonus: god.bonus }) }),
    h('p', { class: 'shrine-domain', text: filled(view.texts.domain, { domain: god.domain }) }),
  ];

  // This week's patron, to Sunday, or the line that the guild has none.
  function patronPart() {
    const { texts, patron } = view;
    return h(
      'section',
      { class: 'card shrine-patron', 'aria-labelledby': 'shrine-patron-title' },
      h('h2', { class: 'shrine-title', id: 'shrine-patron-title' }, texts.patron, patron && h('small', { text: texts.until })),
      patron
        ? h(
            'div',
            { class: 'shrine-patron-row' },
            h('span', { class: 'shrine-patron-art' }, bust(patron), h('span', { class: 'shrine-seal', 'aria-hidden': 'true' }, godSeal(patron.id))),
            h('div', {}, h('p', { class: 'shrine-name' }, h('strong', { text: patron.name }), h('span', { text: patron.title })), gives(patron)),
          )
        : h('p', { class: 'muted', text: texts.patronNone }),
    );
  }

  async function vote(god) {
    const { texts } = view;
    if (!(await confirmAction({ title: texts.castTitle, text: filled(texts.castText, { god: god.name }), confirmLabel: texts.cast }))) return;
    // A vote refused as the card stood (cast already, a week gone, 409)
    // brings the card as it is now, under the words why.
    const answer = await call('POST', '/api/guild/shrine/vote', { god: god.id, week: view.week }).catch((error) => {
      if (error?.status === 409) card.reload();
      throw error;
    });
    view = answer;
    render();
    checkGuildTodo({ now: true });
    if (answer.text) toast(answer.text);
  }

  // A god of the vote: its bust, its name and its votes.
  const godTile = (god, open) =>
    h(
      'button',
      {
        type: 'button',
        class: `shrine-god${god.id === view.vote.leading ? ' shrine-god--leading' : ''}`,
        role: 'tab',
        'data-god': god.id,
        'aria-selected': String(god === open),
        'aria-label': [god.name, votes(god.votes), god.mine && view.texts.mine].filter(Boolean).join('. '),
        onClick: () => {
          looked = god.id;
          render();
        },
      },
      bust(god),
      god.mine && h('span', { class: 'shrine-mine', 'aria-hidden': 'true' }, icon('check', { size: 16 })),
      h('b', { 'aria-hidden': 'true', text: god.name }),
      h('small', { 'aria-hidden': 'true', text: votes(god.votes) }),
    );

  // The vote for next week: the gods offered, the one looked at, who leads and the end.
  function votePart() {
    const { texts, vote: ballot } = view;
    const leader = ballot.gods.find((god) => god.id === ballot.leading);
    const open = ballot.gods.find((god) => god.id === (looked ?? ballot.mine ?? ballot.leading)) ?? ballot.gods[0];
    const status = !leader ? texts.noVotes : ballot.tied ? filled(texts.tied, { god: leader.name }) : filled(texts.leading, { god: leader.name });
    return h(
      'section',
      { class: 'card shrine-vote', 'aria-labelledby': 'shrine-vote-title' },
      h('h2', { class: 'shrine-title', id: 'shrine-vote-title' }, texts.vote, !ballot.mine && h('span', { class: 'community-dot', role: 'img', 'aria-label': t('do zrobienia') })),
      h('p', { class: 'muted small', text: texts.voteUntil }),
      h('div', { class: 'shrine-gods', role: 'tablist', 'aria-labelledby': 'shrine-vote-title' }, ballot.gods.map((god) => godTile(god, open))),
      h(
        'div',
        { class: 'shrine-open', role: 'tabpanel', 'aria-label': open.name },
        h('p', { class: 'shrine-name' }, h('strong', { text: open.name }), h('span', { text: open.title })),
        gives(open),
        open.voters.length > 0 && h('p', { class: 'shrine-voters', text: filled(texts.voters, { names: open.voters.join(', ') }) }),
        !ballot.mine && h('button', { type: 'button', class: 'button button--system shrine-cast', text: texts.cast, onClick: (event) => withButton(event.currentTarget, () => vote(open)) }),
      ),
      h('p', { class: 'shrine-status', text: status }),
      ballot.mine && h('p', { class: 'muted small', text: filled(texts.voted, { god: ballot.gods.find((god) => god.id === ballot.mine)?.name ?? '' }) }),
    );
  }

  function render() {
    if (!view) return;
    const { texts } = view;
    if (!view.guild) {
      fill(card, h('section', { class: 'card' }, h('h2', { class: 'card-title', text: texts.title }), h('p', { class: 'muted', text: texts.noGuild })));
      return;
    }
    const how = t('Jak to działa?');
    const openHow = () => noteWindow({ look: 'list', label: texts.title, title: how }, h('p', { text: texts.intro }), texts.how.map((line) => h('p', { text: line })));
    fill(card, betWay(), patronPart(), votePart(), h('div', { class: 'notice-ways' }, wayButton('help', how, null, openHow)));
  }

  card.reload = () =>
    call('GET', '/api/guild/shrine')
      .then((answer) => {
        view = answer;
        render();
      })
      .catch((error) => {
        if (!view) fill(card, h('section', { class: 'card' }, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać Kąciny.') })));
      });
  card.reload();
  return card;
}
