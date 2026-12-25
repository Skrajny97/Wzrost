// „Przewiń czas” on the Teren Bractw (huts-view.js; skipAhead in the
// engine): the whole glade lives through some hours at once for Punkty
// Czasu, a point a minute as everywhere in the game (time.js), in whole
// hours, as the glade counts them. One, eight or twenty-four, or till the
// building is done, the wagon or somebody from the road is back; the slider
// takes any number between. Afterwards the window says what happened
// meanwhile. In test mode the same for nothing, with the days and Mondays
// going by too, so a month of the glade can be tried in an evening.

import { timePointsArt } from './art.js';
import { fill, h } from './dom.js';
import { formatNumber } from './format.js';
import { counted, listed, whereIs, whoIsBack } from './huts-now.js';
import { timeLook, timeLooks } from './huts-time-looks.js';
import { t } from './i18n.js';
import { playSound } from './sound.js';
import { state, testModeOn, timePointsNow } from './state.js';
import { timePoints } from './time.js';
import { closeSheet, openSheet, withButton } from './ui.js';

const HOUR = 3600000;
const inHours = (hours) => counted(hours, '{count} godzina', '{count} godziny', '{count} godzin');
const roomsOf = (place) => place.huts.flatMap((hut) => [...hut.floors, ...(hut.cellar ? [hut.cellar] : [])]);

// What the glade has waited for that these hours end, each with its hours:
// a building (`room`), the wagon or somebody on the road (`who`).
function ends(place) {
  const till = (at) => Math.max(1, Math.ceil((at - place.now) / HOUR));
  return [
    ...place.sites.map((site) => ({ hours: till(site.until), room: site.room, level: site.level, of: site.of, text: t('Do końca budowy: {name}', { name: site.name }) })),
    place.wagon.away && { hours: till(place.wagon.away), wagon: true, text: t('Do powrotu wozu') },
    ...(place.roads.going ?? []).map((road) => ({ hours: till(road.until), who: road.who, text: t('Do powrotu z drogi: {names}', { names: listed(road.who.map((id) => place.people.find((one) => one.id === id).name)) }) })),
  ].filter((one) => one && one.hours <= place.skip.most);
}

/**
 * What happened on the glade between two looks at it, in a sentence each with
 * its picture (huts-time-looks.js), the three most important ones.
 */
export function brought(before, after) {
  const said = [];
  const say = (text, art) => said.push({ text, art });
  const level = (place, id) => roomsOf(place).find((room) => room.id === id)?.level ?? 0;
  for (const site of before.sites) if (level(after, site.room) >= site.level) say(site.level > 1 ? t('{name} ma już {level}. poziom.', { name: site.name, level: site.level }) : t('Nowa izba już stoi: {name}.', { name: site.name }), { room: site.room, level: site.level + 1 });
  const acorns = after.oak.left - before.oak.left;
  if (acorns > 0) say(counted(acorns, 'Na dębie dojrzał nowy żołądź.', 'Na dębie dojrzały {count} nowe żołędzie.', 'Na dębie dojrzało {count} nowych żołędzi.'), { acorn: true });
  if (before.wagon.away && !after.wagon.away) say(t('Wóz wrócił z targu.'), { wagon: true });
  if (!before.wagon.away && after.wagon.away) say(t('Wóz odjechał na targ.'), { wagon: true });
  const back = (after.roads.back ?? []).flatMap((road) => road.who).filter((one) => !(before.roads.back ?? []).some((road) => road.who.some((other) => other.id === one.id)));
  if (back.length > 0) say(whoIsBack(back), { who: back.map((one) => one.id) });
  if (before.trouble && !after.trouble) {
    const room = roomsOf(before).find((one) => one.id === before.trouble.room);
    say(room ? t('{place} kłopot minął sam, ale przez ten czas nikt tam nie pracował.', { place: whereIs(room) }) : t('Kłopot minął sam.'), { sign: 'sign-house' });
  }
  if (after.guests.length > 0 && before.guests.length === 0) say(t('Ktoś przyszedł pod dąb i chce tu zamieszkać.'), { who: [after.guests[0].id] });
  const ready = (place) => roomsOf(place).filter((room) => room.ready).length;
  if (ready(after) > ready(before)) say(counted(ready(after), 'W jednej izbie czeka towar dla Ciebie.', 'W {count} izbach czeka towar dla Ciebie.', 'W {count} izbach czeka towar dla Ciebie.'), { sign: 'sign-you' });
  const asleep = (place) => place.people.filter((one) => one.asleep).length;
  if (asleep(after) > asleep(before)) say(t('Zmęczeni poszli spać.'), { hours: 8 });
  else if (asleep(after) < asleep(before)) say(t('Kto spał, wstał wypoczęty.'), { sign: 'sign-house' });
  const more = after.house.food.have - before.house.food.have;
  if (said.length === 0) say(more >= 0 ? t('Wszyscy pracowali. W domu przybyło {count} jedzenia.', { count: formatNumber(more) }) : t('Wszyscy pracowali. W domu ubyło {count} jedzenia.', { count: formatNumber(-more) }), { store: 'food' });
  return said.slice(0, 3);
}
/** The same in words alone. */
export const happened = (before, after) => brought(before, after).map((one) => one.text);

// `now()` is the place as it is, `change` asks the server for something done
// here, `around` shows the living glade at an hour (huts-view.js).
export function timeSheets({ now, change, around }) {
  // The hours asked of the server; what they brought, or null where it did not come.
  async function pass(what, count) {
    const before = now();
    const answer = await change(what, { hours: count }, null);
    if (!answer) return null;
    playSound('system');
    return brought(before, now());
  }
  const trying = () => Boolean(state.user?.testMode) && testModeOn();
  // The test mode's own buttons in a look to choose from: `go(what, hours)`.
  function test(go) {
    if (!trying()) return null;
    const { wagon, now: moment } = now();
    const free = h('button', { type: 'button', class: 'button button--test', onClick: (event) => withButton(event.currentTarget, () => go('/api/test/skip-glade')) });
    const box = h('div', { class: 'test-tools' }, h('p', { class: 'test-tools-text', text: t('Tryb testowy: za darmo. Po całej dobie przychodzi też nowy dzień, a w poniedziałek odjeżdża wóz.') }), free, h('button', { type: 'button', class: 'quiet-button', text: t('Do odjazdu wozu'), onClick: () => withButton(free, () => go('/api/test/skip-glade', Math.max(1, Math.ceil((wagon.leaves - moment) / HOUR)))) }));
    return { box, show: (hours) => (free.textContent = t('Pomiń czas za darmo: {time}', { time: inHours(hours) })) };
  }
  const looks = timeLooks({ now, ends, pass, test, around });

  function timeSheet() {
    // A look to choose from (3500-5) in the stead of today's window.
    const chosen = timeLook();
    if (chosen) return looks[chosen]();
    const place = now();
    const { hours: usual, most } = place.skip;
    const free = trying();
    const presets = [...usual.map((hours) => ({ hours, text: inHours(hours) })), ...ends(place).map((one) => ({ ...one, till: true }))];
    const points = timePointsNow().points;
    const can = Math.min(most, Math.floor(points / 60));
    let hours = Math.min(ends(place)[0]?.hours ?? usual[1] ?? usual[0], Math.max(1, free ? most : can));
    // Of two that last the same the one tapped is marked, or the end that
    // comes then.
    let picked = null;
    const choices = h('div', { class: 'huts-hours', role: 'group', 'aria-label': t('Ile przewinąć') });
    const slider = h('input', { type: 'range', class: 'duration-slider skip-slider', min: 1, step: 1, 'aria-label': t('Ile godzin przewinąć'), onInput: () => choose(Number(slider.value)) });
    const less = h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': t('Mniej'), text: '−', onClick: () => choose(hours - 1) });
    const more = h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': t('Więcej'), text: '+', onClick: () => choose(hours + 1) });
    const row = h('div', { class: 'duration-row' }, less, slider, more);
    const label = h('span', {});
    const cost = h('span', { class: 'time-cost' });
    const button = h('button', { type: 'button', class: 'button button--time', onClick: (event) => withButton(event.currentTarget, () => skip('skip')) }, timePointsArt(20), label, cost);
    const purse = h('p', { class: 'muted huts-purse' });
    const test = free && h('button', { type: 'button', class: 'button button--test', onClick: (event) => withButton(event.currentTarget, () => skip('/api/test/skip-glade')) });
    const choose = (count, one = null) => {
      hours = Math.max(1, Math.min(most, count));
      picked = one;
      show();
    };
    function show() {
      const spend = hours * 60;
      const top = Math.max(1, free ? most : Math.max(can, hours));
      const marked = picked ?? presets.findLast((one) => one.hours === hours);
      fill(choices, presets.map((one) => h('button', { type: 'button', class: `huts-hour${one === marked ? ' is-on' : ''}${one.till ? ' huts-hour--till' : ''}`, 'aria-pressed': String(one === marked), onClick: () => choose(one.hours, one) }, h('span', { text: one.text }), one.till && h('small', { text: inHours(one.hours) }))));
      slider.max = String(top);
      slider.value = String(hours);
      slider.setAttribute('aria-valuetext', inHours(hours));
      slider.style.setProperty('--fill', `${((hours - 1) / Math.max(1, top - 1)) * 100}%`);
      less.disabled = hours <= 1;
      more.disabled = hours >= top;
      label.textContent = t('Przewiń: {time}', { time: inHours(hours) });
      cost.textContent = formatNumber(spend);
      button.disabled = spend > points;
      button.setAttribute('aria-label', `${label.textContent}, ${timePoints(spend)}`);
      purse.textContent = spend > points ? t('Masz {have}. Brakuje jeszcze {missing}.', { have: timePoints(points), missing: formatNumber(spend - points) }) : t('Masz {have}. Jeden punkt to jedna minuta.', { have: timePoints(points) });
      purse.classList.toggle('is-short', spend > points);
      if (test) test.textContent = t('Pomiń czas za darmo: {time}', { time: inHours(hours) });
    }
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Przewiń czas') }),
      h('p', { class: 'huts-lead', text: t('Na całej polanie minie tyle godzin, ile wybierzesz. Izby popracują, zmęczeni się wyśpią, a budowy i drogi dobiegną końca.') }),
      place.trouble?.room && h('p', { class: 'huts-asks', text: t('Najpierw zajmij się kłopotem. Dopóki trwa, nikt tam nie pracuje.') }),
      choices,
      row,
      button,
      purse,
      h('p', { class: 'muted', text: t('Rozmowy, prośby i podarunki przychodzą z nowym dniem, a wóz odjeżdża w poniedziałek. Tego przewijanie nie przyspieszy.') }),
      test && h('div', { class: 'test-tools' }, h('p', { class: 'test-tools-text', text: t('Tryb testowy: za darmo. Po całej dobie przychodzi też nowy dzień, a w poniedziałek odjeżdża wóz.') }), test, h('button', { type: 'button', class: 'quiet-button', text: t('Do odjazdu wozu'), onClick: () => withButton(test, () => skip('/api/test/skip-glade', Math.max(1, Math.ceil((place.wagon.leaves - place.now) / HOUR)))) })),
    );
    show();

    async function skip(what, count = hours) {
      const said = await pass(what, count);
      if (said) passedSheet(count, said.map((one) => one.text));
    }
  }

  // What those hours brought.
  function passedSheet(hours, said) {
    openSheet(
      h('h2', { class: 'sheet-title', text: counted(hours, 'Minęła {count} godzina', 'Minęły {count} godziny', 'Minęło {count} godzin') }),
      said.map((text) => h('p', { class: 'huts-happened', text })),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Przewiń dalej'), onClick: timeSheet }), h('button', { type: 'button', class: 'button button--system', text: t('Dobrze'), onClick: closeSheet })),
    );
  }

  return { timeSheet };
}
