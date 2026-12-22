// The Systemowe Pole (1005): its board with the plots, and choosing what
// grows on each, for Rolnictwo's screen (screens/professions.js) and for an
// order of the queue (screens/work-queue.js).

import { farmArt } from './art.js';
import { fill, h, icon } from './dom.js';
import { countOf, formatDecimal, formatNumber } from './format.js';
import { language, t } from './i18n.js';
import { closeSheet, openSheet } from './ui.js';
import { FARM_CHOICE, cropIcon, saveChoice } from './work-parts.js';

// "50. i 100." in Polish, "50 and 100" in English: the levels of
// Rolnictwo that give the field more plots.
function levelList(levels) {
  const english = language() === 'en';
  const parts = levels.map((level) => (english ? String(level) : `${level}.`));
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} ${english ? 'and' : 'i'} ${parts.at(-1)}` : parts[0];
}

// The Systemowe Pole's title: its plots, and while later levels (`locked`)
// give more, of how many the board shows, all of them (#412: "Pole · 6 z 16
// grządek").
export const fieldTitle = (count, locked) =>
  locked.length > 0
    ? t('Pole · {count} z {all} grządek', { count: formatNumber(count), all: formatNumber(locked[locked.length - 1].plots) })
    : t('Pole · {plots}', { plots: countOf(count, 'grządka', 'grządki', 'grządek') });

// One plot of the Systemowe Pole (1005): its tilled ground and over it, by
// `kind`, the crop chosen for it ('sown', `crop`; with `stage`, the plants
// of that stage of growth and the crop's icon in the corner, and with
// `count` what it brought), a "+" to sow it ('empty'), nothing ('fallow',
// left empty) or a lock ('locked'); under it `label`. With `onClick` it is
// a button.
export function farmPlot(kind, { crop = null, stage = 0, count = null, label = '', onClick = null, ariaLabel = null } = {}) {
  const ground = h('span', { class: 'farm-plot-ground' }, h('img', { class: 'farm-plot-art', src: farmArt.plot, alt: '', width: 48, height: 48, draggable: 'false' }));
  if (kind === 'sown') {
    if (stage > 0) ground.append(h('img', { class: 'farm-stage', src: farmArt.stage(stage), alt: '', width: 48, height: 48, draggable: 'false' }));
    const art = cropIcon(crop.id);
    art.classList.add(stage > 0 ? 'farm-badge' : 'farm-crop');
    ground.append(art);
    if (count !== null) ground.append(h('span', { class: 'farm-count', text: `×${formatNumber(count)}` }));
  }
  if (kind === 'locked') ground.append(h('span', { class: 'farm-lock' }, icon('lock', { size: 22 })));
  const children = [ground, h('span', { class: 'farm-plot-name', text: label })];
  const className = `farm-plot farm-plot--${kind}`;
  return onClick ? h('button', { type: 'button', class: className, 'aria-label': ariaLabel ?? label, onClick }, children) : h('div', { class: className }, children);
}

// The Systemowe Pole's board (1005): the meadow with the field's plots
// (`cells`) and after them every plot the levels not reached yet give
// (`locked`, the tiers of data/professions.json farming.plots above the
// field), each locked with the level that opens it (#412, the author,
// 16.12.2026: „Niech pokazują się zatem od razu wszystkie grządki ale
// kolejne niech będą zablokowane w zależności od poziomu”). `small`: the
// report's, four plots in a row.
export function farmBoard(cells, locked = [], { small = false } = {}) {
  const shut = [];
  for (const tier of locked) while (cells.length + shut.length < tier.plots) shut.push(farmPlot('locked', { label: t('poz. {level}', { level: tier.level }) }));
  return h(
    'div',
    { class: `farm-board${small ? ' farm-board--small' : ''}`, vars: { '--farm-board': `url("${farmArt.board}")` } },
    h('div', { class: 'farm-grid' }, cells, shut),
  );
}

// The field before the work (1005.1): a plot for each the level gives, each
// plot's crop chosen in its sheet (1005.2), "Obsiej puste" and "Wyczyść
// pole". It begins as it was left (`choice`, the form's last one, where the
// plots and the crop chosen last are kept), without crops no longer known,
// as many plots as the level gives now (new ones empty); the first time, all
// of the first crop. `onSow()` follows every change.
export function farmField(farming, choice, { onSow }) {
  const known = farming.crops.filter((crop) => !crop.hidden);
  const byId = new Map(known.map((crop) => [crop.id, crop]));
  const count = farming.plots;
  const locked = farming.plotLevels.filter((tier) => tier.plots > count);
  const saved = Array.isArray(choice.plots) ? choice.plots : null;
  let plots = Array.from({ length: count }, (_, index) => (saved ? (byId.has(saved[index]) ? saved[index] : null) : known[0].id));
  // The last one chosen, which "Obsiej puste" sows.
  let crop = byId.has(choice.crop) ? choice.crop : known[0].id;
  const sow = (next) => {
    plots = next;
    choice.plots = plots;
    choice.crop = crop;
    saveChoice(FARM_CHOICE, choice);
    show();
    onSow();
  };
  const board = h('div', { class: 'farm-holder' });
  const later = locked.map((tier) => tier.level);
  const legend = h('p', {
    class: 'muted farm-legend',
    text: [
      t('Stuknij grządkę, żeby wybrać, co na niej wyrośnie. Każda grządka może mieć inną roślinę.'),
      later.length > 0 && t('Więcej grządek odblokujesz na {levels} poziomie Rolnictwa.', { levels: levelList(later) }),
    ]
      .filter(Boolean)
      .join(' '),
  });
  const sowEmpty = h('button', { type: 'button', class: 'button button--world button--small', onClick: () => sow(plots.map((id) => id ?? crop)) });
  const clear = h('button', { type: 'button', class: 'button button--world button--small', text: t('Wyczyść pole'), onClick: () => sow(plots.map(() => null)) });

  // A plot's sheet (1005.2): the crops known, each with its level and
  // about how many it brings an hour from this plot (each sown plot grows
  // on its own, since 0.7.97); the next crops the System still hides, as
  // shadows; "Anuluj" and "Obsiej: …".
  function chooser(index) {
    let picked = plots[index] ?? crop;
    const rows = h('ul', { class: 'choice-rows farm-choices', 'aria-label': t('Rośliny') });
    const confirm = h('button', {
      type: 'button',
      class: 'button button--system',
      onClick: () => {
        crop = picked;
        closeSheet();
        sow(plots.map((id, other) => (other === index ? picked : id)));
      },
    });
    // The soonest of the crops still hidden, one row each (1005.2).
    const hidden = farming.crops
      .filter((one) => one.hidden)
      .slice(0, 3)
      .map((one) =>
        h(
          'li',
          { class: 'choice-hidden', role: 'img', 'aria-label': one.hint },
          h('span', { class: 'choice-shadows' }, h('span', { class: 'choice-shadow' }, cropIcon(one.id))),
          h('span', { class: 'choice-meta', text: one.hint }),
        ),
      );
    function showRows() {
      fill(
        rows,
        known.map((one) =>
          h(
            'li',
            {},
            h(
              'button',
              {
                type: 'button',
                class: 'choice-row',
                'aria-pressed': one.id === picked,
                onClick: () => {
                  picked = one.id;
                  showRows();
                },
              },
              h('span', { class: 'choice-art' }, cropIcon(one.id)),
              h(
                'span',
                { class: 'choice-text' },
                h('span', { class: 'choice-name', text: one.name }),
                // How many the Spiżarnia has, as the fish's sheet shows it
                // (the author, 1.12.2026: „Przy wybieraniu co się uprawia co
                // się łowi itp powinno być widoczne zawsze ile czego jest w
                // Spiżarni”).
                h('span', {
                  class: 'choice-meta',
                  text: `${t('od poz. {level} · ok. {count} szt. na godzinę z grządki', { level: one.level, count: formatDecimal(one.perHour) })} · ${t('w Spiżarni: {count}', { count: formatNumber(one.count ?? 0) })}`,
                }),
              ),
              one.id === picked && icon('check', { size: 18 }),
            ),
          ),
        ),
        hidden,
      );
      confirm.textContent = t('Obsiej: {crop}', { crop: byId.get(picked).name });
    }
    showRows();
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Grządka {number}: co tu wyrośnie?', { number: index + 1 }) }),
      rows,
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }), confirm),
    );
  }

  function show() {
    fill(
      board,
      farmBoard(
        plots.map((id, index) =>
          id
            ? farmPlot('sown', { crop: byId.get(id), label: byId.get(id).name, ariaLabel: t('Grządka {number}: {crop}', { number: index + 1, crop: byId.get(id).name }), onClick: () => chooser(index) })
            : farmPlot('empty', { label: t('Obsiej'), ariaLabel: t('Grządka {number}: pusta', { number: index + 1 }), onClick: () => chooser(index) }),
        ),
        locked,
      ),
    );
    sowEmpty.textContent = t('Obsiej puste: {crop}', { crop: byId.get(crop).name });
    sowEmpty.disabled = plots.every(Boolean);
    clear.disabled = plots.every((id) => !id);
  }
  show();
  return { title: fieldTitle(count, locked), elements: [board, legend, h('div', { class: 'farm-actions' }, sowEmpty, clear)], plots: () => plots, sown: () => plots.filter(Boolean).length };
}

// What a field sown so should bring in `minutes`: each crop with its range,
// from all its plots, each growing on its own (perHour: one plot's).
export function farmExpected(farming, plots, minutes) {
  const byId = new Map(farming.crops.map((crop) => [crop.id, crop]));
  const counts = new Map();
  for (const id of plots) if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].map(([id, many]) => {
    const middle = ((byId.get(id).perHour * minutes) / 60) * many;
    const low = Math.max(0, Math.floor(middle * (1 - farming.spread)));
    const high = Math.ceil(middle * (1 + farming.spread));
    return { crop: byId.get(id), range: low === high ? formatNumber(low) : `${formatNumber(low)}–${formatNumber(high)}` };
  });
}
export function farmYield(farming, plots, minutes) {
  const expected = farmExpected(farming, plots, minutes);
  return expected.length === 0 ? t('Obsiej co najmniej jedną grządkę.') : t('Spodziewane plony: {crops}.', { crops: expected.map(({ crop, range }) => `${crop.name} ${range}`).join(', ') });
}
