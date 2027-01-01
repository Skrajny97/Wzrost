// The technologies of the Laboratorium Gildii (1349 A, 1390; the server's guild-lab.js) and,
// where the Gildia has no board, the buildings of its Siedziba (src/server/guild-seat.js;
// the author: "616 A - akcept, ale muszą być zwijalne budynki i ludzie muszą móc wpłacać na
// co chcą, lider i zastępca może tylko oznaczyć co jest preferowane"). A pocket for each,
// as in the Encyklopedia, with its picture, its level and a bar of how much of the next one
// is collected, in gold and with a banner on it once the leader or a deputy marked it as
// preferred (the author, 28.12.2026: „takie interfejsy zakładkowe i generyczne musimy je
// powoli zmieniać na kafelki”). Under them the one tapped last: what it gives now and at its
// next level, that level's cost with what is collected for it, the member's donation of gold
// and its resource, with quick amounts and "Do poziomu" (what the level still lacks), and for
// the leader and the deputies the mark to put on or take off. On the bottom the bonuses of
// all of them in one window, "Kto ile wpłacił", which opens the Ranking członków of the
// Gildia tab on "Wpłaty" (897 A), and "Jak to działa?". The words come with the answer
// (data/guilds.json, seat.texts and laboratory.texts), in the page's language; the tab's own
// few go through t() (i18n.js). mountGuildSeat(container) adds it all to the container and
// gives { unmount() }, which takes it away: `path` names its answer and its actions, `picture`
// gives a technology's icon in place of a building's picture (1387.2), and `shrine` puts the
// Kącina's card (guild-shrine.js) over them where it has no place of its own. In the
// Laboratorium a donation plays the machines' effect where GUILD_FX is on (guild-fx.js,
// fxLabDonation; DECISIONS.md, "Efekty w innych modułach", 1).

import { goldArt, guildSeatSprite, resourceArt } from './art.js';
import { haveText } from './chest-goods.js';
import { fill, h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { fxLabDonation, guildFxOn } from './guild-fx.js';
import { technologyChange } from './guild-fx-plan.js';
import { askDonations } from './guild-ranking.js';
import { guildShrineCard } from './guild-shrine.js';
import { openHow } from './how.js';
import { t } from './i18n.js';
import { noteWindow, wayButton } from './note-board.js';
import { call } from './state.js';
import { confirmAction, toast, withButton } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const KINDS = ['gold', 'resource'];
// The pocket open last in each of the two, while the game is open: by the answer's path.
const opened = new Map();

export function mountGuildSeat(container, { path = '/api/guild/seat', shrine: withShrine = true, picture = (building) => guildSeatSprite(building.id) } = {}) {
  let view = null;
  let gone = false;
  const body = h('div', { class: 'guild-seat' }, h('section', { class: 'card' }, h('p', { class: 'muted', text: t('Wczytywanie…') })));
  container.append(body);

  function show(next) {
    if (gone) return;
    view = next;
    render();
  }

  // An action answered with the Siedziba anew, its words in a toast.
  async function act(path, data) {
    const answer = await call('POST', path, data);
    show(answer);
    if (answer.text) toast(answer.text);
  }

  // "5000 złota", "300 drewna", "5000 złota i 300 drewna": the amounts above
  // nothing, in the answer's words; null for none.
  function amountsText(building, gold, resource) {
    const { texts } = view;
    const parts = [
      gold > 0 && filled(texts.goldAmount, { count: formatNumber(gold) }),
      resource > 0 && filled(texts.resourceAmount, { count: formatNumber(resource), genitive: building.resource.genitive }),
    ].filter(Boolean);
    return parts.length === 2 ? filled(texts.both, { first: parts[0], second: parts[1] }) : (parts[0] ?? null);
  }

  // Gold or the building's resource: its picture and its name.
  const kindArt = (building, kind, size) => (kind === 'gold' ? goldArt(size) : resourceArt(building.resource.id, size));
  const kindName = (building, kind) => (kind === 'gold' ? view.texts.gold : building.resource.name);

  // The one open: tapped last, or the one the leader marked, or the first.
  const openOne = () => view.buildings.find((one) => one.id === opened.get(path)) ?? view.buildings.find((one) => one.preferred) ?? view.buildings[0];
  // How much of the next level is collected: gold and the resource count the same.
  const share = ({ next }) => (next ? KINDS.reduce((sum, kind) => sum + Math.min(1, next.collected[kind] / Math.max(1, next.cost[kind])), 0) / KINDS.length : 1);

  // A pocket for each, with its level and a bar of what the next one still needs.
  function pockets() {
    const { texts } = view;
    const open = openOne();
    return h(
      'section',
      { class: 'card seat-pockets', role: 'tablist', 'aria-label': texts.title },
      view.buildings.map((building) => {
        const level = filled(texts.level, { level: building.level, max: building.maxLevel });
        return h(
          'button',
          {
            type: 'button',
            class: `seat-pocket${building.preferred ? ' seat-pocket--preferred' : ''}`,
            role: 'tab',
            'data-building': building.id,
            'aria-selected': String(building === open),
            'aria-label': [building.name, building.preferred && texts.preferred, level, building.effect ?? texts.none].filter(Boolean).join('. '),
            onClick: () => {
              opened.set(path, building.id);
              render();
            },
          },
          h('span', { class: 'seat-pocket-art', 'aria-hidden': 'true' }, picture(building)),
          building.preferred && h('span', { class: 'seat-pocket-flag', 'aria-hidden': 'true' }, icon('banner', { size: 14 })),
          h('span', { class: 'seat-pocket-level', text: `${building.level}/${building.maxLevel}` }),
          h('span', { class: 'seat-pocket-name', text: building.name }),
          h('span', { class: 'seat-pocket-bar', 'aria-hidden': 'true' }, h('span', { style: { width: `${Math.round(share(building) * 100)}%` } })),
        );
      }),
    );
  }

  // Under the pockets: the bonuses of all of them, who gave what and the rules.
  function ways() {
    const { texts } = view;
    const list = (title, ...content) => noteWindow({ look: 'list', label: texts.title, title }, content);
    const given = view.buildings.filter((building) => building.effect);
    return h(
      'div',
      { class: 'notice-ways' },
      given.length > 0 && wayButton('keep', texts.bonusesTitle, null, () => list(texts.bonusesTitle, h('ul', { class: 'seat-bonuses' }, given.map((building) => h('li', {}, h('span', { class: 'seat-bonus-art', 'aria-hidden': 'true' }, picture(building)), h('span', {}, h('b', { text: building.name }), h('span', { text: building.effect }))))))),
      // Who gave what: the Ranking członków of the Gildia tab, on "Wpłaty"
      // from the start (guild-ranking.js, 897 A).
      wayButton('coin', texts.whoGave, null, () => {
        askDonations();
        location.hash = '#/gildia/guild';
      }),
      // (The Siedziba of before has no rules of its own.)
      texts.how && wayButton('help', t('Jak to działa?'), null, () => openHow({ label: texts.title, rules: texts.how })),
    );
  }

  // What the building gives now and at its next level.
  function effectsPart(building) {
    const { texts } = view;
    return h(
      'div',
      { class: 'guild-seat-effects' },
      h('p', { class: 'guild-seat-effect' }, h('strong', { text: `${texts.now} ` }), building.effect ?? texts.none),
      building.nextEffect &&
        h('p', { class: 'guild-seat-effect guild-seat-effect--next' }, h('strong', { text: `${filled(texts.next, { level: building.next.level })} ` }), building.nextEffect),
    );
  }

  // What is collected for the next level against its cost, gold and the
  // resource each on a bar, and the surplus that goes on to the levels after.
  function progressPart(building) {
    const { texts } = view;
    const { next } = building;
    const bar = (kind) => {
      const value = next.collected[kind];
      const max = next.cost[kind];
      const name = kindName(building, kind);
      const fillBar = h('div', { class: 'meter-fill' });
      fillBar.style.width = `${max > 0 ? Math.min(1, value / max) * 100 : 0}%`;
      return h(
        'div',
        { class: `meter guild-meter guild-seat-meter guild-seat-meter--${kind}` },
        h(
          'div',
          { class: 'meter-label' },
          h('span', { class: 'guild-seat-meter-name' }, kindArt(building, kind, 16), h('span', { text: name })),
          h('span', { class: 'meter-value', text: filled(texts.collected, { collected: formatNumber(value), cost: formatNumber(max) }) }),
        ),
        h('div', { class: 'meter-track', role: 'progressbar', 'aria-label': name, 'aria-valuemin': 0, 'aria-valuemax': max, 'aria-valuenow': value }, fillBar),
      );
    };
    const surplus = amountsText(building, next.surplus.gold, next.surplus.resource);
    return h(
      'div',
      { class: 'guild-part guild-seat-progress' },
      h('h3', { class: 'guild-subtitle', text: filled(texts.raising, { level: next.level }) }),
      KINDS.map(bar),
      surplus && h('p', { class: 'guild-seat-note', text: filled(texts.surplus, { amounts: surplus }) }),
    );
  }

  // The member's donation: a field for gold and one for the resource, each
  // with what the character holds (of the resource with what lies in the
  // Skrzynia Konta), the quick amounts and "Do poziomu",
  // what the next level still lacks of it; each up to what the character
  // holds and the building can still take. "Wpłać" asks first, as the
  // donation never comes back.
  function donationPart(building) {
    const { texts, rules } = view;
    const fields = KINDS.map((kind) => {
      const inChest = kind === 'resource' ? (building.have.inChest ?? 0) : 0;
      const have = building.have[kind] + inChest;
      const most = Math.min(have, building.room[kind]);
      const lacking = Math.max(0, building.next.cost[kind] - building.next.collected[kind]);
      const id = `guild-seat-${building.id}-${kind}`;
      const input = h('input', { type: 'number', id, class: 'trade-number guild-seat-number', min: '0', max: String(most), step: '1', inputmode: 'numeric', placeholder: '0', disabled: most === 0 });
      const set = (amount) => {
        input.value = String(amount);
      };
      const quick = rules.quick[kind].map((amount) =>
        h('button', { type: 'button', class: 'button button--world button--small guild-seat-quick', text: formatNumber(amount), disabled: amount > most, onClick: () => set(amount) }),
      );
      const rest = Math.min(lacking, most);
      const genitive = kind === 'gold' ? texts.goldGenitive : building.resource.genitive;
      return {
        kind,
        input,
        element: h(
          'div',
          { class: 'guild-seat-field' },
          h(
            'div',
            { class: 'guild-seat-field-head' },
            h('label', { for: id, class: 'guild-seat-field-name' }, kindArt(building, kind, 20), h('span', { text: kindName(building, kind) })),
            h('span', { class: 'guild-ask-have', text: filled(texts.have, { have: haveText(have, inChest) }) }),
          ),
          building.room[kind] === 0
            ? h('p', { class: 'guild-seat-note', text: filled(texts.enough, { what: genitive.charAt(0).toUpperCase() + genitive.slice(1) }) })
            : [
                input,
                h(
                  'div',
                  { class: 'guild-seat-quicks' },
                  quick,
                  h('button', { type: 'button', class: 'button button--world button--small guild-seat-quick guild-seat-quick--rest', text: texts.rest, disabled: rest === 0, onClick: () => set(rest) }),
                ),
              ],
        ),
      };
    });
    const send = h('button', {
      type: 'button',
      class: 'button button--system guild-seat-send',
      text: texts.donate,
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          const [gold, resource] = fields.map((field) => (field.input.value.trim() === '' ? 0 : Number(field.input.value)));
          const amounts = [gold, resource].every((amount) => Number.isInteger(amount) && amount >= 0) ? amountsText(building, gold, resource) : null;
          // What the server refuses (nothing, not a whole number) it says
          // itself; a donation goes only once the player confirms it.
          if (amounts && !(await confirmAction({ title: filled(texts.donateTitle, { name: building.accusative }), text: filled(texts.donateText, { amounts }), confirmLabel: texts.donate }))) return;
          // Where "Wpłać" stands, for the Laboratorium's effect (GUILD_FX,
          // guild-fx.js), the technology as it stood before.
          const tapped = guildFxOn() && send.getBoundingClientRect();
          await act(`${path}/donate`, { buildingId: building.id, gold, resource });
          // Its gold and resource flying into its bars.
          if (tapped) {
            const change = technologyChange(building, view.buildings.find((one) => one.id === building.id), { gold, resource });
            fxLabDonation(body, { id: building.id, change, collected: texts.collected, tapped: { x: tapped.left + tapped.width / 2, y: tapped.top + tapped.height / 2 } });
          }
        }),
    });
    return h('div', { class: 'guild-part guild-seat-donation' }, h('h3', { class: 'guild-subtitle', text: texts.donation }), h('div', { class: 'guild-seat-fields' }, fields.map((field) => field.element)), send);
  }

  // Below the players' Wymiana's level, a line in the donation's place:
  // from which level the character donates (the author's 835 A).
  function lockedPart() {
    const { texts } = view;
    return h('div', { class: 'guild-part guild-seat-donation' }, h('h3', { class: 'guild-subtitle', text: texts.donation }), h('p', { class: 'guild-seat-note', text: texts.donateLevel }));
  }

  // The leader's and the deputies' mark (616 A), on or off.
  function markButton(building) {
    const { texts } = view;
    return h(
      'button',
      {
        type: 'button',
        class: 'button button--world button--small guild-seat-mark',
        'aria-pressed': String(building.preferred),
        onClick: (event) => withButton(event.currentTarget, () => act(`${path}/prefer`, { buildingId: building.id, preferred: !building.preferred })),
      },
      icon('banner', { size: 18 }),
      h('span', { text: building.preferred ? texts.unprefer : texts.prefer }),
    );
  }

  // The one open under the pockets. The narrator's line about the Siedziba and the
  // Laboratorium lights it (narrator.js).
  function buildingCard(building) {
    const { texts } = view;
    const titleId = `guild-seat-${building.id}-title`;
    return h(
      'section',
      { class: 'card guild-seat-building', role: 'tabpanel', 'aria-labelledby': titleId, 'data-guide': 'guild-seat-building' },
      h(
        'div',
        { class: 'guild-seat-top-row' },
        h('span', { class: 'guild-seat-art', 'aria-hidden': 'true' }, picture(building)),
        h(
          'div',
          { class: 'guild-seat-name-box' },
          h('h2', { class: 'card-title', id: titleId, text: building.name }),
          h('p', { class: 'guild-seat-line', text: filled(texts.level, { level: building.level, max: building.maxLevel }) }),
          building.preferred && h('span', { class: 'chip guild-seat-preferred' }, icon('banner', { size: 14 }), h('span', { text: texts.preferred })),
        ),
      ),
      h(
        'div',
        { class: 'guild-seat-body' },
        effectsPart(building),
        building.next ? [progressPart(building), view.locked ? lockedPart() : donationPart(building)] : h('p', { class: 'muted guild-seat-top', text: texts.top }),
        view.canMark && markButton(building),
      ),
    );
  }

  // The Kącina (guild-shrine.js, 1201 A) over them where it has no place of its own: it
  // asks for its own part, once for the tab.
  let shrine = null;
  function render() {
    if (!view.guild) {
      fill(body, h('section', { class: 'card' }, h('h2', { class: 'card-title', text: view.texts.title }), h('p', { class: 'muted', text: view.texts.noGuild })));
      return;
    }
    if (withShrine && !shrine) shrine = guildShrineCard();
    // Dearer while the guild's Opiekun rages (guild-keeper.js).
    const dearer = view.dearer && h('p', { class: 'card guild-seat-dearer', text: view.dearer });
    fill(body, shrine, dearer, pockets(), buildingCard(openOne()), ways());
  }

  call('GET', path)
    .then(show)
    .catch((error) => {
      if (!gone) fill(body, h('section', { class: 'card' }, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać Siedziby.') })));
    });

  return {
    unmount() {
      gone = true;
      body.remove();
    },
  };
}
