// "Włóż do Skrzyni Konta" on the card of a good in the bag (#376; the
// author, 15.12.2026, with a player's idea from the guild chat: „wszystkim
// kategoriom przedmiotów trzeba dać przycisk włóż do skrzyni taki jak w
// przedmiotach ekwipowalnych”): the pieces chosen on the card go into the
// Skrzynia Konta at once (putGoodsInChest in src/server/chest.js), as an
// item does from its own card (itemSheet in screens/character.js), once the
// chest opens to the character (its level, `chestLevel`). The herbs, the
// potions, the minerals and the Spiżarnia's goods have it
// (screens/character.js), the materials (materialSheet in craft-table.js)
// and the parts (partSheet).

import { h } from './dom.js';
import { formatNumber } from './format.js';
import { t } from './i18n.js';
import { call, state } from './state.js';
import { closeSheet, toast, withButton } from './ui.js';

// `good`: its kind and id as the chest takes them (ownGoods in
// screens/chest.js) and its name; `pieces()`: the pieces chosen on the card.
// The button, and `show(count)` to put the pieces chosen on it, or null
// while the chest is shut to the character.
export function chestPut(good, pieces) {
  if (!(state.character.level >= (state.content.chestLevel ?? Infinity))) return null;
  const node = h('button', {
    type: 'button',
    class: 'button button--world',
    onClick: (event) =>
      withButton(event.currentTarget, async () => {
        const count = pieces();
        await call('POST', '/api/chest/goods/put', { kind: good.kind, id: good.id, count });
        closeSheet();
        toast(t('{name}: {count} szt. w Skrzyni Konta.', { name: good.name, count: formatNumber(count) }));
      }),
  });
  const show = (count) => {
    node.textContent = t('Włóż {count} szt. do Skrzyni Konta', { count: formatNumber(count) });
  };
  show(pieces());
  return { node, show };
}
