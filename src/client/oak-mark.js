// The sign of the oak's privileges: a golden oak leaf beside each thing one of
// them changes (the author, 26.12.2026: „nieintuicyjne te bonusy z dębu w
// większości widzę, dziadowsko się je ogarnia”), the same one everywhere.

import { omenSprite } from './art.js';
import { h } from './dom.js';
import { t } from './i18n.js';

export const oakLeaf = (className = '') => h('span', { class: `oak-sign ${className}`.trim(), role: 'img', 'aria-label': t('Z Dębu Bractw') }, omenSprite('leaf'));
