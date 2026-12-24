// The window „Herb Gildii” (3460, accepted by the author on 24.12.2026;
// src/server/guild-crest.js): the guild's leader or a deputy picks a sign and
// the colour of the cloth, with the banner over them as it will be, large and as
// small as beside a name, and "Zapisz" puts it up for everyone, for free and
// whenever they like. It opens from the crest with a pencil over the gród
// (guild-board.js) and from "Zmień herb" in the Sala Narad (screens/guild.js).

import { crestMark, paintCrest, recrest, shownCrest } from './crest.js';
import { h, icon } from './dom.js';
import { call, setCharacter, state } from './state.js';
import { closeSheet, guildTag, openSheet, toast, withButton } from './ui.js';

const named = (text, name) => text.replace('{name}', name);

// `guild`: { name, tag, crest }. `onSaved(crest)`: it has a new one.
export function openCrestWindow(guild, onSaved = () => {}) {
  const { signs, colours, texts } = state.content.guildCrest;
  const [chosenSign, chosenColour] = shownCrest(guild.crest).split('-');
  let sign = signs.find((one) => one.id === chosenSign);
  let colour = colours.find((one) => one.id === chosenColour);
  const views = [crestMark(null, { look: 'big' }), crestMark(null)];
  const signName = h('p', { class: 'crest-label', id: 'crest-sign' });
  const colourName = h('p', { class: 'crest-label', id: 'crest-colour' });
  const pick = (next) => () => {
    ({ sign = sign, colour = colour } = next);
    show();
  };
  const signMarks = signs.map(() => crestMark(null, { look: 'sign' }));
  const signTiles = signs.map((one, index) => h('button', { type: 'button', class: 'crest-tile crest-tile--sign', 'aria-label': one.name, onClick: pick({ sign: one }) }, signMarks[index]));
  const colourTiles = colours.map((one) => h('button', { type: 'button', class: 'crest-tile crest-tile--colour', 'aria-label': one.name, vars: { '--cloth': one.cloth, '--shade': one.shade }, onClick: pick({ colour: one }) }));
  const signRow = h('div', { class: 'crest-tiles crest-tiles--signs', role: 'group', 'aria-labelledby': 'crest-sign' }, signTiles);

  function show() {
    for (const view of views) paintCrest(view, `${sign.id}-${colour.id}`);
    signName.textContent = named(texts.sign, sign.name);
    colourName.textContent = named(texts.colour, colour.name);
    signRow.style.setProperty('--cloth', colour.cloth);
    signs.forEach((one, index) => {
      signTiles[index].setAttribute('aria-pressed', String(one === sign));
      paintCrest(signMarks[index], `${one.id}-${colour.id}`);
    });
    colourTiles.forEach((tile, index) => tile.setAttribute('aria-pressed', String(colours[index] === colour)));
  }

  async function save() {
    const answer = await call('POST', '/api/guild/crest', { sign: sign.id, colour: colour.id });
    // On the Ramka Sztandaru of one's own portrait, and at once beside the
    // guild's tag wherever it is on the page.
    setCharacter({ ...state.character, guildCrest: answer.crest });
    recrest(guild.tag, answer.crest);
    onSaved(answer.crest);
    closeSheet();
    toast(answer.text);
  }

  show();
  openSheet(
    h('h2', { class: 'sheet-title', text: texts.title }),
    h(
      'div',
      { class: 'crest-window' },
      h('div', { class: 'crest-view' }, views[0], h('div', { class: 'crest-view-line' }, views[1], h('span', {}, `${guild.name} `, guildTag(guild.tag)))),
      h('div', {}, signName, signRow),
      h('div', {}, colourName, h('div', { class: 'crest-tiles crest-tiles--colours', role: 'group', 'aria-labelledby': 'crest-colour' }, colourTiles)),
      h('button', { type: 'button', class: 'button button--system', text: texts.save, onClick: ({ currentTarget }) => withButton(currentTarget, save) }),
      h('p', { class: 'mk-legend', text: texts.rule }),
    ),
  );
}

// The guild's crest over its gród: for its leader and its deputies (`canCrest`)
// with a pencil, and a tap on it opens the window.
export function courtCrest(guild) {
  const mark = crestMark(guild.crest, { look: 'court', guild: guild.tag });
  if (!guild.canCrest || !mark) return mark;
  const { texts } = state.content.guildCrest;
  let { crest } = guild;
  const open = () => openCrestWindow({ ...guild, crest }, (next) => (crest = next));
  return h('button', { type: 'button', class: 'crest-change', 'aria-label': texts.change, onClick: open }, mark, h('span', { class: 'crest-pen' }, icon('pencil', { size: 13 })));
}
