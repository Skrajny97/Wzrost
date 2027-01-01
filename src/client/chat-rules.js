// The chat's rules on the parchment of „Jak to działa?” (how.js), with the button that accepts
// them: once, before the first words that others will read, wherever they are written (the chat,
// under an announcement, in a Forum, in a description, in a house's guest book).

import { h } from './dom.js';
import { howList } from './how.js';
import { t } from './i18n.js';
import { fact, noteWindow } from './note-board.js';
import { call, state } from './state.js';
import { closeSheet, withButton } from './ui.js';

/**
 * Opens them. `lead`: that they hold in this place too. `path` takes the yes, and `accepted`
 * goes on after it.
 * @param {{ lead?: string | null, path?: string, accepted: () => unknown }} way
 */
export const openChatRules = ({ lead = null, path = '/api/chat/rules', accepted }) =>
  noteWindow(
    { look: 'list', label: t('Czat'), title: t('Zasady czatu') },
    lead && fact(lead),
    howList(state.content.chat.rules),
    h('button', {
      type: 'button',
      class: 'order-button',
      text: t('Akceptuję zasady czatu'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          await call('POST', path);
          closeSheet();
          await accepted();
        }),
    }),
  );
