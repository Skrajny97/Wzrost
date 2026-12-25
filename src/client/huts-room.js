// A room's window on the Teren Bractw (huts-view.js). The first sentence says
// what goes on there now; then whom it works for, each choice with what it
// gives; who works there and how they do; and under one line what building
// it up takes. Before that line is opened it all fits a phone's screen (the
// author, 25.12.2026: „bardzo to nieintuicyjne”).

import { hutsSprite } from './art.js';
import { h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { fold } from './huts-guild.js';
import { amountOf, counted, listed, whenIs } from './huts-now.js';
import { t } from './i18n.js';
import { openSheet } from './ui.js';

const AIMS = ['house', 'you', 'wagon'];
const aimName = (aim) => ({ house: t('Dla domu'), you: t('Dla Ciebie'), wagon: t('Na wóz') })[aim];

// `now()` is the place as it is, `change` asks the server for something done
// here, the rest are the screen's own small pieces.
export function roomSheets({ now, roomNow, change, nameOf, personNow, personTapped, bust, goodArt, goodName, gives, outlook, buildCard, siteCard, careCard }) {
  const line = (text) => h('p', { class: 'muted', text });

  // What goes on in it now, in one sentence.
  function saysNow(room) {
    const names = (room.gives === 'beds' ? room.asleep : room.people).map(nameOf);
    const [who, more] = [listed(names), names.length > 1];
    if (room.shut) return t('Dziś nikt tu nie pracuje. Jutro ludzie wrócą do tej izby.');
    if (room.gives === 'beds') return names.length === 0 ? t('Nikt tu teraz nie śpi. Zmęczeni przychodzą tu na noc.') : more ? t('Śpią tu teraz: {who}.', { who }) : t('Śpi tu teraz {who}.', { who });
    if (!room.does) return gives(room);
    if (names.length === 0) return { mood: t('Nikt tu teraz nie pracuje. Gdy ktoś tu zacznie warzyć, wszyscy będą mieli lepszy nastrój.'), cheaper: t('Nikt tu teraz nie pracuje. Gdy ktoś tu zacznie majstrować, budowa będzie tańsza.') }[room.gives] ?? t('Nikt tu teraz nie pracuje.');
    const does = room.does[more ? 1 : 0];
    if (!room.aim) return `${t('{who} {does}.', { who, does })} ${gives(room)}`;
    if (!room.told) return t('To nowa izba. Powiedz, dla kogo ma pracować.');
    if (room.helps) return room.aDay.house.tools !== undefined ? t('W domu skończyły się narzędzia, więc {who} {does} teraz dla domu.', { who, does }) : t('W domu skończyło się jedzenie, więc {who} {does} teraz dla domu.', { who, does });
    if (room.home) return t('W domu kończą się zapasy, więc {who} {does} teraz dla domu.', { who, does });
    return { house: t('{who} {does} dla domu.', { who, does }), you: t('{who} {does} dla Ciebie.', { who, does }), wagon: t('{who} {does}, a towar pojedzie wozem na targ.', { who, does }) }[room.aim];
  }

  // What each choice gives in a day, with the people there now.
  function brings(room, aim) {
    if (room.people.length === 0) return t('Na razie nic, bo nikt tu nie pracuje.');
    if (aim === 'house') return t('{goods} na dobę', { goods: listed(Object.entries(room.aDay.house).map(([key, count]) => amountOf({ kind: 'store', key }, Math.round(count)))) });
    if (aim === 'wagon') return room.dear ? t('Towar za około {gold} złota na dobę, w tym tygodniu droższy niż zwykle', { gold: formatNumber(room.aDay.wagon) }) : t('Towar za około {gold} złota na dobę', { gold: formatNumber(room.aDay.wagon) });
    const good = room.offers.find((one) => one.key === room.makes?.key) ?? room.offers[0];
    if (!good) return '';
    if (good.kind === 'gold') return t('Około {gold} złota na dobę', { gold: formatNumber(good.count) });
    return `${goodName(good)}, ${pieces(good.count)}`;
  }
  const pieces = (count) => counted(count, '{count} sztuka na dobę', '{count} sztuki na dobę', '{count} sztuk na dobę');

  function aimChoice(room) {
    const say = (aim, make) => change('aim', { room: room.id, aim, ...(make && { make }) }, () => roomSheet(room.id));
    const works = room.told && room.aim === 'you';
    // What it makes for the player, to choose from, under that very choice.
    const offers =
      works &&
      room.offers.length > 1 &&
      h(
        'div',
        { class: 'huts-offers', role: 'group', 'aria-label': t('Co ma dla Ciebie robić') },
        room.offers.map((good) => {
          const on = good.key === room.makes?.key;
          return h('button', { type: 'button', class: `huts-offer${on ? ' is-on' : ''}`, 'aria-pressed': String(on), onClick: () => !on && say('you', good.key) }, goodArt(good), h('span', { class: 'huts-offer-name', text: goodName(good) }));
        }),
      );
    return [
      h('h3', { class: 'section-title', text: t('Dla kogo ma pracować') }),
      h(
        'div',
        { class: 'huts-switches' },
        AIMS.map((aim) => {
          const on = room.told && room.aim === aim;
          return [
            h(
              'button',
              { type: 'button', class: `huts-switch huts-choice${on ? ' is-on' : ''}`, 'data-aim': aim, 'aria-pressed': String(on), onClick: () => !on && say(aim, aim === 'you' && !room.makes ? room.offers[0]?.key : null) },
              h('span', { class: 'huts-switch-art', 'aria-hidden': 'true' }, hutsSprite(`sign-${aim}`, 40)),
              h('span', { class: 'huts-switch-text' }, h('strong', { text: aimName(aim) }), h('span', { text: brings(room, aim) })),
            ),
            aim === 'you' && offers,
          ];
        }),
      ),
      works && room.fullAt && line(t('Izba zapełni się {when}, a potem pracuje dla domu, aż zbierzesz towar.', { when: whenIs(room.fullAt, now().now) })),
    ];
  }

  // Somebody at work there: how they do, and their hearts.
  function worker(id, text, onClick) {
    const one = personNow(id);
    const hearts = Math.floor(one.hearts);
    return h(
      'button',
      { type: 'button', class: 'huts-worker', 'data-person': id, onClick },
      h('span', { class: 'huts-worker-face', 'aria-hidden': 'true' }, bust(id)),
      h('span', { class: 'huts-worker-text' }, h('strong', { text: one.name }), h('span', { text })),
      h('span', { class: 'huts-worker-hearts', 'aria-label': t('Serca: {count} z 10', { count: hearts }) }, icon('heart', { size: 16 }), h('span', { text: String(hearts) })),
    );
  }
  function doing(room, id) {
    const one = personNow(id);
    const look = one.prospects[room.id];
    if (one.unwell) return t('źle się dziś czuje');
    if (one.tired) return one.she ? t('jest zmęczona i pracuje o połowę wolniej') : t('jest zmęczony i pracuje o połowę wolniej');
    if (one.master) return t('zna się na tym najlepiej');
    return look?.own ? t('zna się na tej pracy') : look?.afraid ? t('boi się ognia i pracuje o połowę wolniej') : t('radzi sobie, ale wolniej');
  }

  function people(room) {
    const beds = room.gives === 'beds';
    const ids = beds ? room.asleep : room.people;
    const can = now().people.some((one) => one.prospects[room.id] && one.room !== room.id);
    if (!beds && !room.does) return null;
    return [
      h('div', { class: 'huts-row-head' }, h('h3', { class: 'section-title', text: beds ? t('Kto tu śpi') : t('Kto tu pracuje') }), can && h('button', { type: 'button', class: 'quiet-button', 'data-bring': room.id, text: beds ? t('Połóż kogoś spać') : t('Przyprowadź kogoś'), onClick: () => bringSheet(room.id) })),
      ids.length > 0 ? h('div', { class: 'huts-workers' }, ids.map((id) => worker(id, beds ? t('wstanie {when}', { when: whenIs(personNow(id).asleep ?? personNow(id).sick, now().now) }) : doing(room, id), () => personTapped(id)))) : (beds || room.aim) && line(beds ? t('Wszystkie łóżka są wolne.') : t('Ta izba czeka na kogoś do pracy.')),
    ];
  }

  // Whom to bring to a room: those who would do best there first, with where
  // they are now and whose place they would take.
  function bringSheet(id) {
    const place = now();
    const room = roomNow(id);
    const beds = room.gives === 'beds';
    const who = place.people.filter((one) => one.prospects[id] && one.room !== id).sort((a, b) => b.prospects[id].mark - a.prospects[id].mark);
    const text = (one) => {
      const at = roomNow(one.room);
      if (beds) return one.tired ? (one.she ? t('jest zmęczona') : t('jest zmęczony')) : at ? t('teraz jest {place}', { place: at.in }) : t('nie ma teraz pracy');
      return `${outlook(one.prospects[id])} ${at ? t('Teraz jest {place}.', { place: at.in }) : t('Nie ma jeszcze pracy.')}`;
    };
    openSheet(
      h('h2', { class: 'sheet-title', text: beds ? t('Kto ma iść spać') : t('Kto ma tu pracować: {room}', { room: room.name }) }),
      line(beds ? t('Kto się teraz położy, wstanie jutro z nowymi siłami.') : t('Najlepiej radzą sobie ci, którzy znają się na tej pracy.')),
      h('div', { class: 'huts-workers' }, who.map((one) => worker(one.id, text(one), () => change('send', { person: one.id, room: id }, () => roomSheet(id))))),
      h('button', { type: 'button', class: 'button button--world huts-oak-back', text: t('Wróć'), onClick: () => roomSheet(id) }),
    );
  }

  // What its levels have opened, and what the next one takes.
  function levels(room) {
    const place = now();
    const next = place.builds.find((one) => one.room === room.id);
    const site = place.sites.find((one) => one.room === room.id);
    if (site) return siteCard(site);
    const opened = room.opened.length > 0 && room.opened.map((text, at) => line(t('Poziom {level}. {text}', { level: at + 2, text })));
    if (next) return fold(t('Rozbuduj do poziomu {level}', { level: next.level }), false, opened, buildCard(next, { bare: true }));
    if (room.level < 3) return [opened, line(place.sites.length > 0 ? t('Rozbudujesz tę izbę, gdy skończy się budowa: {name}.', { name: place.sites[0].name }) : t('Tej izby nie da się teraz rozbudować.'))];
    return opened && fold(t('Co dają drugi i trzeci poziom'), false, opened);
  }

  function roomSheet(id) {
    const room = roomNow(id);
    if (!room) return;
    openSheet(
      h('div', { class: 'huts-title' }, h('h2', { class: 'sheet-title', text: room.name }), h('span', { class: 'huts-level', text: t('poziom {level}', { level: room.level }) })),
      h('p', { class: `huts-lead${room.aim && !room.told ? ' huts-asks' : ''}`, text: saysNow(room) }),
      room.aim && aimChoice(room),
      people(room),
      levels(room),
      careCard(room),
    );
  }

  return { roomSheet, bringSheet };
}
