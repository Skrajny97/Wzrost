// The wagon's window on the Teren Bractw (huts-view.js). The author,
// 25.12.2026: „nie kumam i trudno zrozumieć o co chodzi w wozie”. So it tells
// the wagon's story in the order one asks about it: what it is for; how much
// is on it, in gold, now and by Monday; which rooms load it, switched on and
// off here, without looking for them in the picture; what it is to come back
// with; and who drives it, with what the glade goes without meanwhile.

import { goldArt, hutsSprite, resourceArt } from './art.js';
import { h } from './dom.js';
import { formatNumber } from './format.js';
import { amountOf, listed, whenIs } from './huts-now.js';
import { t } from './i18n.js';
import { state } from './state.js';
import { openSheet } from './ui.js';

const roomsOf = (place) => place.huts.flatMap((hut) => [...hut.floors, ...(hut.cellar ? [hut.cellar] : [])]);
// The kinds of goods the Merchants may give more for.
const kindText = (kind) => ({ dish: t('potrawy'), material: t('materiały ze stworów'), fish: t('ryby'), herb: t('zioła'), crop: t('plony'), potion: t('mikstury'), part: t('części do Rzemiosła'), mineral: t('kruszce i kamienie') })[kind];

// `now()` is the place as it is, `change` asks the server for something done
// here, the rest are the screen's own small pieces.
export function wagonSheets({ now, change, personNow, facesRow, goodArt }) {
  // Whom a room worked for before it was put to the wagon in this window.
  const before = new Map();
  // The rooms as the window opened with them: none goes from under the finger
  // when it is switched.
  let order = [];
  const again = () => wagonSheet({ anew: false });
  const line = (text, more = '') => h('p', { class: `muted${more}`, text });
  const brought = (goods) => listed(goods.map((good) => amountOf(good, good.count, state.content.resources)));
  // A gem is itself, whatever comes with it is about so much.
  const about = ([gem, ...rest]) => (gem.kind === 'mineral' ? (rest.length > 0 ? t('{gem} i około {goods}.', { gem: gem.name, goods: brought(rest) }) : `${gem.name}.`) : t('Około {goods}.', { goods: brought([gem, ...rest]) }));

  // What is on it, now and by Monday, in a sentence or two.
  function loadSays({ gold, goldMonday, load, full, away }) {
    const [now, monday] = [formatNumber(gold), formatNumber(goldMonday)];
    if (away) return gold > 0 ? t('Na następny wyjazd czeka już towar wart {gold} złota.', { gold: now }) : t('Izby odkładają już towar na następny wyjazd.');
    if (goldMonday <= 0) return t('Na razie jest pusty i żadna izba na niego nie pracuje. Włącz niżej choć jedną.');
    if (gold <= 0) return t('Jest jeszcze pusty. Do poniedziałku uzbiera się na nim towar wart około {gold} złota.', { gold: monday });
    if (load > 0.999) return t('Wóz jest pełny, a towar na nim wart {gold} złota. Izby, które na niego pracują, możesz zająć czym innym.', { gold: now });
    if (full) return t('Towar na wozie jest teraz wart {gold} złota. Do poniedziałku wóz będzie pełny, a towar wart około {monday}.', { gold: now, monday });
    if (goldMonday - gold < 1) return t('Towar na wozie jest teraz wart {gold} złota, ale żadna izba nic już nie dokłada.', { gold: now });
    return t('Towar na wozie jest teraz wart {gold} złota. Do poniedziałku będzie wart około {monday}.', { gold: now, monday });
  }

  // Where it is and what is on it, first of all.
  function loadCard({ wagon, now: moment }) {
    const { goldMonday, load, monday, away, by, comes, leaves } = wagon;
    const bar = h('div', { class: 'huts-load', 'aria-hidden': 'true' }, h('span', { class: 'huts-load-monday' }), h('span', { class: 'huts-load-now' }));
    bar.style.setProperty('--now', `${load * 100}%`);
    bar.style.setProperty('--monday', `${monday * 100}%`);
    return h(
      'section',
      { class: 'huts-build huts-wagon-load' },
      away && h('p', { class: 'huts-asks', text: t('Wóz jest na targu, a prowadzi go {name}. Wróci {when} i przywiezie {goods}.', { name: personNow(by)?.name ?? '', when: whenIs(away, moment), goods: comes?.length ? brought(comes) : t('złoto') }) }),
      h('p', { class: !away && goldMonday <= 0 ? 'huts-asks' : '', text: loadSays(wagon) }),
      goldMonday > 0 && bar,
      !away && line(t('Odjeżdża {when}, w poniedziałek rano.', { when: whenIs(leaves, moment) })),
    );
  }

  // A room as a line with a switch, and what a day of its work is worth on
  // the market.
  function roomLine(place, room) {
    const on = room.told && room.aim === 'wagon';
    const gold = room.aDay.wagon;
    const helps = on && (room.helps || room.home);
    const text = helps
      ? t('Teraz pracuje dla domu, bo kończą się zapasy.')
      : room.people.length === 0
        ? t('Nikt tu teraz nie pracuje.')
        : on
          ? t('Daje na wóz około {gold} złota na dobę.', { gold: formatNumber(gold) })
          : t('Może dać około {gold} złota na dobę.', { gold: formatNumber(gold) });
    const back = () => {
      const was = before.get(room.id);
      return was ? { aim: was.aim, ...(was.make && { make: was.make }) } : { aim: 'house' };
    };
    const turn = () => {
      if (!on) before.set(room.id, { aim: room.aim, make: room.aim === 'you' ? room.makes?.key : null });
      return change('aim', { room: room.id, ...(on ? back() : { aim: 'wagon' }) }, again);
    };
    return h(
      'button',
      { type: 'button', class: `huts-switch${on ? ' is-on' : ''}`, role: 'switch', 'aria-checked': String(on), 'data-wagon-room': room.id, onClick: turn },
      h('span', { class: 'huts-switch-art', 'aria-hidden': 'true' }, room.offers[0] ? goodArt(room.offers[0]) : goldArt(32)),
      h('span', { class: 'huts-switch-text' }, h('strong', { text: room.name }), h('span', { text: [text, room.dear && t('W tym tygodniu ten towar jest droższy.')].filter(Boolean).join(' ') })),
      h('span', { class: 'huts-switch-knob', 'aria-hidden': 'true' }),
    );
  }

  // What it can come back with, by Monday's load.
  function cargoLine({ wagon }, back) {
    const names = { gold: t('Złoto'), timber: t('Drewno i kamień'), gem: t('Klejnot') };
    const arts = { gold: () => goldArt(32), timber: () => resourceArt('wood', 32), gem: () => goodArt({ kind: 'mineral', key: wagon.brings.gem[0]?.kind === 'mineral' ? wagon.brings.gem[0].key : 'amethyst' }) };
    const goods = wagon.brings[back];
    const lacks = back === 'gem' && wagon.gemLacks > 0;
    const text = lacks ? t('Do klejnotu zabraknie towaru za około {gold} złota.', { gold: formatNumber(wagon.gemLacks) }) : goods.length > 0 ? about(goods) : t('Zależy od tego, ile towaru będzie na wozie.');
    const on = wagon.back === back;
    return h(
      'button',
      { type: 'button', class: `huts-switch huts-choice${on ? ' is-on' : ''}`, 'aria-pressed': String(on), onClick: () => !on && change('wagon', { back }, again) },
      h('span', { class: 'huts-switch-art', 'aria-hidden': 'true' }, arts[back]()),
      h('span', { class: 'huts-switch-text' }, h('strong', { text: names[back] }), h('span', { class: lacks ? 'is-short' : '', text })),
    );
  }

  // Who drives, how long that takes, and which room misses them.
  function driverCard(place) {
    const { wagon, missed } = place;
    if (wagon.drivers.length === 0) return line(t('Wszyscy są teraz zajęci albo śpią. W poniedziałek musi być wolna jedna osoba, bo bez niej wóz nie odjedzie.'));
    const quick = wagon.quick.includes(wagon.driver);
    const one = personNow(wagon.driver);
    const room = missed[wagon.driver]?.room;
    return [
      facesRow([...wagon.drivers].sort((a, b) => wagon.quick.includes(b) - wagon.quick.includes(a)), () => [wagon.driver], (id) => id !== wagon.driver && change('wagon', { driver: id }, again), wagon.quick),
      h('p', { text: [quick ? t('{name} zna drogę na targ i wróci już po jednym dniu.', { name: one.name }) : t('{name} wróci po dwóch dniach.', { name: one.name }), room && t('{room} będzie przez ten czas pracować bez {of}.', { room, of: one.of })].filter(Boolean).join(' ') }),
    ];
  }

  function wagonSheet({ anew = true } = {}) {
    const place = now();
    const { wagon } = place;
    const rooms = roomsOf(place).filter((room) => room.aim);
    if (anew) order = [...rooms].sort((a, b) => (b.aim === 'wagon') - (a.aim === 'wagon') || b.aDay.wagon - a.aDay.wagon).map((room) => room.id);
    rooms.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    const makers = (kind) => rooms.filter((room) => room.gives === kind).map((room) => room.name);
    const dear = wagon.dear.filter((kind) => makers(kind).length > 0);
    const from = dear.flatMap(makers);
    openSheet(
      h('div', { class: 'huts-title' }, hutsSprite('sign-wagon', 32), h('h2', { class: 'sheet-title', text: t('Wóz') })),
      h('p', { class: 'huts-lead', text: t('Raz w tygodniu, w poniedziałek rano, wóz jedzie na targ. Wiezie to, co zrobiły dla niego izby, a wraca ze złotem, z drewnem i kamieniem albo z klejnotem.') }),
      loadCard(place),
      h('h3', { class: 'section-title', text: t('Które izby pracują na wóz') }),
      dear.length > 0 && line(`${t(wagon.times > 1.6 ? 'W tym tygodniu Kupcy płacą prawie dwa razy więcej za {goods}.' : 'W tym tygodniu Kupcy płacą o połowę więcej za {goods}.', { goods: listed(dear.map(kindText)) })} ${t(from.length > 1 ? 'Robią je {rooms}.' : 'Robi je {rooms}.', { rooms: listed(from) })}`),
      h('div', { class: 'huts-switches' }, rooms.map((room) => roomLine(place, room))),
      wagon.next && wagon.dear.length < 2 && line(t('Za tydzień zapłacą więcej za {goods}.', { goods: kindText(wagon.next) })),
      h('h3', { class: 'section-title', text: t('Z czym ma wrócić') }),
      h('div', { class: 'huts-switches' }, ['gold', 'timber', 'gem'].map((back) => cargoLine(place, back))),
      wagon.back === 'gem' && line(wagon.gemLacks > 0 ? t('Jeśli towaru nie przybędzie, wóz wróci ze złotem. Klejnot możesz dostać raz w tygodniu na całym koncie.') : t('Klejnot możesz dostać raz w tygodniu na całym koncie.')),
      h('h3', { class: 'section-title', text: t('Kto pojedzie') }),
      driverCard(place),
    );
  }

  return { wagonSheet };
}
