// „Średnio w walce” under „Obrażenia” in the Statystyki (DECISIONS.md, „Średnio
// w walce: druga liczba przy „Obrażeniach””): a card with what the character
// takes on average in a real fight, so that classes can be compared, and a „?”
// that tells what it is. The server fights the fights (real-damage.js in the
// engine) when the Statystyki are looked at, and the page keeps the last
// answer with the mark of the character it is of (`combat.mark`, which only a
// character with an evolution has): another mark, another number.

import { fill, h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { t } from './i18n.js';
import { call } from './state.js';
import { openSheet } from './ui.js';

// The last answer: { mark, average, alone }, and the mark asked for now.
let known = null;
let asked = null;
// The card on the screen now: the page draws the Statystyki anew with every
// news of the character, also while the answer is on its way.
let line = null;

const said = (text) => h('p', { class: 'sheet-text', text });
const explain = ({ alone }) =>
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Średnio w walce') }),
    said(t('Tyle HP średnio zabierasz w walce zwykłemu stworowi na Twoim poziomie, zanim on znów się ruszy. Liczą się trafienia krytyczne, umiejętności i Twoja szybkość, a pancerz stwora jest już odjęty.')),
    said(t('„Obrażenia” to tylko jeden zwykły cios, więc różne klasy porównuj po średniej. Leczenia ani wytrzymałości w niej nie ma.')),
    // A form with Samotność (a trait's `alone` in evolutions.json).
    alone !== null && said(t('Tak bijesz z towarzyszem u boku. W pojedynkę bijesz mocniej: średnio {damage}.', { damage: formatNumber(alone) })),
  );

function draw() {
  const answer = known?.mark === line.mark ? known : null;
  fill(
    line.element,
    h('span', { class: 'value-label value-average-label' }, t('Średnio w walce'), answer && h('button', { type: 'button', class: 'value-help', 'aria-label': t('Jak to działa?'), onClick: () => explain(answer) }, icon('help', { size: 18 }))),
    h('span', { class: 'value-number', text: answer ? formatNumber(answer.average) : '…' }),
    h('span', { class: 'value-note', text: t('z krytykami, umiejętnościami i szybkością') }),
  );
}

// The card of a character, or null for one without a mark: { element, ask }.
// `ask` asks the server once the card is in sight, unless the number is known
// or on its way; without an answer the card goes.
export function realDamageLine({ combat: { mark } }) {
  if (!mark) return null;
  const element = h('div', { class: 'value-card value-card--wide value-average' });
  line = { mark, element };
  draw();
  const ask = async () => {
    if (known?.mark === mark || asked === mark) return;
    asked = mark;
    try {
      const { realDamage } = await call('GET', '/api/character/real-damage');
      known = { mark, ...realDamage };
      draw();
    } catch {
      line.element.remove();
    } finally {
      if (asked === mark) asked = null;
    }
  };
  return { element, ask };
}
