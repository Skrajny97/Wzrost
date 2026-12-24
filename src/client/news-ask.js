// The question about a bigger change (3169, 22.12.2026): one line at the top
// of a screen, „Jak Ci się podobają nowe ekrany eksploracji?”, with the
// thumbs to answer in one tap. The server gives it from the day after the
// change, once an account for each and one a day (src/server/news.js,
// latestNews); told that it was asked, it never gives it again. It comes
// only with a new screen, never into one the player is already on, so
// nothing moves under a finger, only on the quiet ones (CALM: no fight, no
// report), and not while a window is open, the narrator has something to say
// or the introduction lasts. It goes with the screen.

import { thumb, voteOn } from './change-votes.js';
import { h, icon } from './dom.js';
import { t } from './i18n.js';
import { NEWS_HASH, newsQuestion, questionAsked } from './news.js';
import { narratorIdle } from './narrator.js';
import { call, isUnlocked, state } from './state.js';

const CALM = new Set(['#/postac', '#/walki', '#/walka', '#/profesje', '#/spolecznosc']);

const quiet = () => (state.character.tutorial === null || narratorIdle()) && !document.querySelector('dialog[open], .guide');

// Called as a screen is put up (app.js, route), at `hash`.
export function askAboutChange(hash) {
  const question = newsQuestion();
  if (!question || !CALM.has(hash) || !state.character || !isUnlocked('community') || !quiet()) return;
  questionAsked();
  call('POST', '/api/news/asked', { id: question.id }).catch(() => {});
  const change = { id: question.id, mine: null };
  const words = h('p', { text: question.question });
  const answers = h('div', { class: 'change-votes' });
  const line = h('aside', { class: 'change-ask', 'aria-label': t('Oceń zmianę') }, words, answers);
  const shut = (label) => h('button', { type: 'button', class: 'change-ask-shut', 'aria-label': label, onClick: () => line.remove() }, icon('close', { size: 18 }));
  const onVote = async (way) => {
    await voteOn(change, way);
    words.textContent = t('Dziękujemy za głos.');
    answers.replaceChildren(h('a', { class: 'button button--world button--small', href: `${NEWS_HASH}/${change.id}`, text: question.talk ? t('Zostaw komentarz') : t('Zobacz wynik') }), shut(t('Zamknij')));
  };
  answers.append(thumb('up', { onVote }), thumb('down', { onVote }), shut(t('Nie teraz')));
  document.querySelector('#screen')?.prepend(line);
}
