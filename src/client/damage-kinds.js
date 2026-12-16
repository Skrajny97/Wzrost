// The kinds of damage in a fight (#405; a player: „brakuje dokładnej
// informacji jakiego rodzaju obrażenia zadaje przeciwnik. Czy to są
// obrażenia od jakiegoś żywiołu czy zwykłe. Ułatwi to dobór odporności.”;
// the author: „efektownie… kolorami odpowiednimi i w tekście walki”).
// A blow's kind as the engine names it (event.of, combat.js damageOf):
// 'physical', an element's id, the ids of several elements (Promień
// Żywiołów), or 'magical' for a spell of none. Each has its name and its
// colour: the elements theirs (data/elements.json), the physical blows
// steel, a spell of no element violet.
import { h } from './dom.js';
import { t } from './i18n.js';
import { state } from './state.js';

const PHYSICAL = '#d9d2c3';
const MAGICAL = '#c6a4ff';

const elementOf = (id) => state.content?.elements?.find((element) => element.id === id) ?? null;

// The kinds in the order a list shows them: the physical first, then the
// elements in the game's order, a spell of none last.
export function kindOrder(kind) {
  if (kind === 'physical') return -1;
  const at = (state.content?.elements ?? []).findIndex((element) => element.id === kind);
  return at < 0 ? 99 : at;
}

export function kindColor(kind) {
  if (kind === 'physical') return PHYSICAL;
  if (Array.isArray(kind)) return MAGICAL;
  return elementOf(kind)?.color ?? MAGICAL;
}

export function kindName(kind) {
  if (kind === 'physical') return t('fizyczne');
  if (Array.isArray(kind)) return t('żywioły');
  return elementOf(kind)?.name ?? t('magiczne');
}

// A kind as a small coloured chip: a dot in its colour and its name, with
// the share of every blow it adds on top where it is extra damage (`share`:
// an enchanted weapon's element, a creature's). Several elements at once
// wear all their colours in the dot.
export function kindChip(kind, { className = '', share = 0 } = {}) {
  const colors = Array.isArray(kind) ? kind.map(kindColor) : null;
  return h('span', {
    class: `damage-kind${className ? ` ${className}` : ''}`,
    vars: {
      '--kind': kindColor(kind),
      ...(colors && { '--kinds': `conic-gradient(${colors.map((color, index) => `${color} ${(index * 360) / colors.length}deg ${((index + 1) * 360) / colors.length}deg`).join(', ')})` }),
    },
    text: share > 0 ? `${kindName(kind)} +${Math.round(share * 100)}%` : kindName(kind),
  });
}

// The damage of an event by kind, [kind, amount] pairs: a blow's own kind
// for its damage less the parts of other kinds in it, the part of its
// weapon's element (`imbued`) and of its lightning (`bolt`) theirs, a blow of
// several elements split evenly between them; an effect over time by its
// element, a bleeding (none) as physical. Events with no kind (before #405,
// an echo of a blow, a reflected one) give none.
export function damageParts(event) {
  if (!(event.damage > 0)) return [];
  if (event.kind === 'tick') return [[event.element ?? 'physical', event.damage]];
  if (!event.of) return [];
  const imbued = event.imbued?.damage ?? 0;
  const bolt = event.bolt ?? 0;
  const own = Math.max(0, event.damage - imbued - bolt);
  const parts = Array.isArray(event.of) ? event.of.map((element) => [element, own / event.of.length]) : [[event.of, own]];
  if (imbued > 0) parts.push([event.imbued.element, imbued]);
  if (bolt > 0) parts.push(['lightning', bolt]);
  return parts.filter(([, amount]) => amount > 0);
}

// Who took the damage of an event: the blow's target, or the summon in front
// of it (kind 'summon'), which is no unit of the fight's table.
const takerOf = (event) => (event.kind === 'summon' ? null : (event.target ?? null));

// A fight's damage taken by each unit, by kind: unit id → Map(kind → amount).
// A blow of several elements counts under each of them. A fight saved
// before its blows carried their kind (0.7.87) gives none: its effects over
// time alone would tell a wrong story.
export function takenByKind(events) {
  const taken = new Map();
  if (!events.some((event) => event.of)) return taken;
  for (const event of events) {
    const id = takerOf(event);
    if (id === null || (event.kind !== 'tick' && event.kind !== 'hit' && event.kind !== 'crit' && event.kind !== 'smite')) continue;
    const parts = damageParts(event);
    if (parts.length === 0) continue;
    const sums = taken.get(id) ?? new Map();
    taken.set(id, sums);
    for (const [kind, amount] of parts) sums.set(kind, (sums.get(kind) ?? 0) + amount);
  }
  return taken;
}

// A unit's damage taken by kind as a bar of its shares in their colours and,
// under it, each kind's chip with its share: „fizyczne 62%”. Kinds under
// half a percent are left out of the words, not of the bar.
export function takenBar(sums) {
  const total = [...sums.values()].reduce((sum, amount) => sum + amount, 0);
  if (!(total > 0)) return h('span', { class: 'muted', text: '–' });
  const kinds = [...sums.entries()].sort(([a], [b]) => kindOrder(a) - kindOrder(b));
  return h(
    'span',
    { class: 'damage-taken' },
    h(
      'span',
      { class: 'damage-taken-bar', 'aria-hidden': 'true' },
      kinds.map(([kind, amount]) => h('span', { class: 'damage-taken-part', vars: { '--kind': kindColor(kind), '--share': String(amount / total) } })),
    ),
    h(
      'span',
      { class: 'damage-taken-kinds' },
      kinds
        .filter(([, amount]) => amount / total >= 0.005)
        .map(([kind, amount]) => h('span', { class: 'damage-taken-kind' }, kindChip(kind), h('span', { class: 'damage-taken-share', text: `${Math.round((amount / total) * 100)}%` }))),
    ),
  );
}

// What an opponent deals, before the fight (a rival on the Arena, a
// creature in the Bestiariusz): its kinds as chips, in the list's order,
// and the elements of its extra damage (`extra`: element → share of every
// blow) with their percent, on the chip of the kind where it strikes with
// the element anyway.
const listed = (kinds, extra) => {
  const shares = Object.entries(extra ?? {}).filter(([, share]) => share > 0);
  return [...new Set([...(kinds ?? []), ...shares.map(([element]) => element)])].sort((a, b) => kindOrder(a) - kindOrder(b));
};

export function kindsLine(label, kinds = [], extra = {}) {
  const all = listed(kinds, extra);
  if (all.length === 0) return null;
  return h(
    'span',
    { class: 'damage-kinds' },
    h('span', { class: 'damage-kinds-label', text: `${label}:` }),
    all.map((kind) => kindChip(kind, { share: extra?.[kind] ?? 0 })),
  );
}

// The same in words, for a screen reader: „fizyczne, ogień +15%”.
export function kindsText(kinds = [], extra = {}) {
  return listed(kinds, extra)
    .map((kind) => (extra?.[kind] > 0 ? `${kindName(kind)} +${Math.round(extra[kind] * 100)}%` : kindName(kind)))
    .join(', ');
}
