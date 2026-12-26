// What waits in „Autorski Wgląd”, as the server last told it with the news
// (news.js, watchNews; src/server/insight-news.js, insightDot): "answer", the
// author's word in a topic of the player's own not read yet, "vote", a new vote,
// "news", an announcement of the author's, or for the author himself "ideas", a
// new post of anyone's. It lights the dot of the Sklep Systemu's stall in the
// top bar (layout.js) and goes out as the player opens the place it is about
// (screens/insight-talks.js).

import { t } from './i18n.js';

let waits = null;
export const insightWaits = () => waits;
export const insightHeard = (what) => {
  waits = what ?? null;
};
// The player has just opened the place of `what`.
export const insightLooked = (what) => {
  if (waits === what) waits = null;
};

// The stall's dot in words, for a screen reader.
export const insightWords = () =>
  ({
    answer: t('Sklep Systemu, autor gry odpisał w Twoim temacie'),
    vote: t('Sklep Systemu, nowe głosowanie w Autorskim Wglądzie'),
    news: t('Sklep Systemu, nowa zapowiedź autora gry'),
    ideas: t('Sklep Systemu, nowe wpisy w rozmowach z autorem'),
  })[waits] ?? null;
