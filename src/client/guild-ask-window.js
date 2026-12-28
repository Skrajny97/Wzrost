// "Poproś gildię" where NOTICE_TILES is on, in the game's own look (the author,
// 28.12.2026: „kliknięcie danego przedmiotu powinno otwierać pełną jego kartę z gry, a
// nie tworzymy nowe ekrany. Ogólnie klimatycznie karta Poproś gildię też powinna pasować
// bardziej do reszty rzeczy.”): the Plecak's pockets and tiles (pockets.js) with what the
// character may ask for, which the server says; a tap on one opens its full card
// (thing-card.js), and under it how many to ask for, "Poproś" and the way back to the
// list. By an order, on the Kowadło, in the Kuźnia and at the Zaklinaczka, where the
// goods are named already, the card alone. The same request as the sheet of before
// (guild-requests.js, openAskSheet), which opens this one where the switch is on.

import { amountSteps } from './amount-pick.js';
import { fill, h } from './dom.js';
import { dateTimeFormat, formatNumber, formatPocket } from './format.js';
import { askList, held, KINDS } from './guild-requests.js';
import { t } from './i18n.js';
import { dishesApart, goodArt, pocketRow, POCKET_ART, tileGroups } from './pockets.js';
import { call, state } from './state.js';
import { openThing } from './thing-card.js';
import { closeSheet, openSheet, toast, withButton } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const colorOf = ({ rarity }) => state.content.rarities.find((one) => one.id === rarity)?.color;

// The pocket chosen last, while the page is open.
let pocket = null;

/** `ask`: what is missing there (guild-requests.js, askGuildButton); `onAsked` gets the answer. */
export async function openAskWindow(ask = {}, onAsked = null) {
  const title = () => h('h2', { class: 'sheet-title', text: state.content.guildAsk });
  const box = h('div', { class: 'guild-ask-sheet' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  openSheet(title(), box);
  const view = await call('GET', '/api/guild/requests').catch((error) => ({ failed: error.message }));
  if (!box.isConnected) return;
  const { failed, texts, rules } = view;
  const words = state.content.guildNotice;
  // Why it cannot ask now, with the way to the Prośby.
  const say = (text, toBoard = false) => fill(box, h('p', { class: 'sheet-text', text }), toBoard && h('a', { class: 'button button--world', href: '#/gildia/requests', onClick: closeSheet, text: texts.title }));
  if (failed) return say(failed);
  if (!view.guild) return say(texts.noGuild);
  if (view.locked) return say(texts.level);
  if (view.waiting) return say(words.askWaiting, true);
  if (view.nextAt) return say(filled(texts.waitNext, { at: dateTimeFormat.format(new Date(view.nextAt)) }), true);
  const goods = askList(view.known, ask).map((one) => ({ ...one, count: held(one), color: colorOf(one) }));
  if (goods.length === 0) return say(texts.noGoods);

  // Every pocket, also one with nothing to ask for yet; the goods named at the place
  // that asks have none.
  const inPocket = (kind) => goods.filter((one) => one.kind === kind);
  function openList() {
    if (!KINDS.includes(pocket)) pocket = KINDS.find((kind) => inPocket(kind).length > 0);
    const inside = inPocket(pocket);
    openSheet(
      title(),
      h('p', { class: 'sheet-text', text: words.askLead }),
      pocketRow({
        pockets: KINDS.map((kind) => {
          const pieces = inPocket(kind).reduce((sum, one) => sum + one.count, 0);
          return { id: kind, name: texts.kindGroups[kind], art: POCKET_ART[kind], words: formatNumber(pieces), count: formatPocket(pieces) };
        }),
        chosen: pocket,
        label: texts.goods,
        onPick: (kind) => {
          pocket = kind;
          openList();
        },
      }),
      inside.length > 0 ? tileGroups(pocket === 'pantry' ? dishesApart(inside) : [[null, inside]], openCard) : h('p', { class: 'muted', text: words.askNone }),
    );
  }

  // The thing's full card; what the request starts at: what is missing, of the stack
  // picked where one stack must hold it all.
  function openCard(one) {
    const start = Math.max(1, Math.min(rules.most, ask.need !== undefined ? ask.need - one.count : (ask.missing ?? 1)));
    const amount = amountSteps(rules.most, { start, look: 'potion-pick-value', words: (count) => t('{count} z {all}', { count: formatNumber(count), all: formatNumber(rules.most) }) });
    const send = async () => {
      const answer = await call('POST', '/api/guild/requests', { kind: one.kind, key: one.key, count: amount.count() });
      closeSheet();
      toast(answer.text);
      onAsked?.(answer);
    };
    openThing(one, goodArt(one, 28), [
      h('p', { class: 'sheet-text', text: filled(texts.have, { have: formatNumber(one.count) }) }),
      h('div', { class: 'potion-pick', role: 'group', 'aria-label': texts.count }, h('span', { class: 'potion-pick-name', text: texts.count }), amount.parts),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { type: 'button', class: 'button button--world', ...(goods.length > 1 ? { text: t('Wróć do listy'), onClick: openList } : { text: t('Anuluj'), onClick: closeSheet }) }),
        h('button', { type: 'button', class: 'button button--system', text: texts.send, onClick: (event) => withButton(event.currentTarget, send) }),
      ),
    ]);
  }

  if (goods.length === 1) openCard(goods[0]);
  else openList();
}
