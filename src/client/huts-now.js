// „Co teraz” on the Teren Bractw (huts-view.js): what waits for the player
// there, the most pressing first, each in one plain sentence with what a tap
// does, and when nothing waits, what comes next. The author, 25.12.2026, after
// his first walk: „bardzo to nieintuicyjne”. Reckoned from the place as the
// server shows it; what a tap does (`go`) the screen knows.

import { formatNumber, plural, timeFormat } from './format.js';
import { t } from './i18n.js';

const HOUR = 3600000;

/** A sentence with a number in it: Polish has three forms of it (format.js). */
export const counted = (count, one, few, many) => plural(count, one, few, many).replace('{count}', formatNumber(count));

// Words never broken between two lines.
const tied = (words) => words.replace(/ /g, '\u00a0');

/** „a, b i c”. */
export const listed = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')}${t(' i ')}${parts.at(-1)}` : (parts[0] ?? ''));

/**
 * So many things of a kind: „105 drewna”, „6 jedzenia”, „3 narzędzia”. `of`:
 * after a word that takes the genitive („brakuje 3 narzędzi”, „około 3
 * narzędzi”). `genitive` of the camp's resources comes with the content.
 */
export function amountOf(good, count, resources, { of = false } = {}) {
  const number = formatNumber(count);
  if (good.kind === 'store') {
    const says = {
      food: () => t('{count} jedzenia', { count: number }),
      tools: () => (of && count !== 1 ? t('{count} narzędzi', { count: number }) : of ? t('{count} narzędzia', { count: number }) : counted(count, '{count} narzędzie', '{count} narzędzia', '{count} narzędzi')),
      medicine: () => (of && count !== 1 ? t('{count} leków', { count: number }) : of ? t('{count} leku', { count: number }) : counted(count, '{count} lek', '{count} leki', '{count} leków')),
    };
    return tied(says[good.key]());
  }
  if (good.kind === 'gold') return tied(t('{count} złota', { count: number }));
  // What the wagon brings: „14 Okruchów kryształu”, and an item nobody has
  // seen yet.
  if (good.said) return tied(counted(count, ...good.said.split('|')));
  if (good.kind === 'item') return good.name[0].toLocaleLowerCase() + good.name.slice(1);
  if (good.kind === 'resource') return tied(`${number} ${resources?.find((one) => one.id === good.key)?.genitive ?? good.name}`);
  return count > 1 ? `${good.name} ×${number}` : good.name;
}

/** When a whole hour on the glade comes: today or tomorrow by the clock, later in days. */
export function whenIs(at, now) {
  const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / (24 * HOUR));
  const time = timeFormat.format(new Date(at));
  return days <= 0 ? t('dziś o {time}', { time }) : days === 1 ? t('jutro o {time}', { time }) : t('za {days} dni', { days });
}

// Where, at the beginning of a sentence: „W Zielniku”, never broken between
// two lines.
export const whereIs = (room) => tied(room.in[0].toLocaleUpperCase() + room.in.slice(1));

const roomsOf = (place) => place.huts.flatMap((hut) => [...hut.floors, ...(hut.cellar ? [hut.cellar] : [])]);

/**
 * What somebody has for the player, the most pressing first, or null.
 */
function personMatter(place, one) {
  const { id, name, of } = one;
  const says = (text, act, tone = 'see') => ({ id: `person:${id}`, tone, pic: { folk: id }, text, act, go: ['person', id] });
  if (one.unwell) return says(t('{name} źle się czuje. Pomoże lek albo łóżko.', { name }), t('Pomóż'), 'wrong');
  if (one.taught) return says(t('{name} ma dla Ciebie dobrą nowinę.', { name }), t('Posłuchaj'));
  if (one.ask?.done) return says(t('{name} chce Ci podziękować.', { name }), t('Posłuchaj'));
  if (one.scene) return says(t('{name} Cię potrzebuje.', { name }), t('Podejdź'));
  if (one.ask && !one.ask.now && !one.ask.waits) return says(one.ask.tap && one.ask.enough ? t('Możesz już spełnić prośbę {of}.', { of }) : t('{name} ma do Ciebie prośbę.', { name }), t('Zobacz'));
  if (one.dots) return says(t('{name} chce Ci coś powiedzieć.', { name }), t('Posłuchaj'));
  if (one.tale?.ready) return says(one.tale.done > 0 ? t('{name} opowie Ci, co było dalej.', { name }) : t('{name} chce Ci coś opowiedzieć.', { name }), t('Posłuchaj'));
  if (!one.room && !one.busy && !one.asleep && !one.sick && !one.builds) return says(t('{name} nie ma jeszcze pracy.', { name }), t('Wybierz izbę'));
  if (place.bag?.length > 0 && !one.busy && one.birthday) return says(t('{name} ma dziś urodziny.', { name }), t('Daj podarunek'));
  if (place.bag?.length > 0 && !one.busy && one.wish) return says(t('{name} ma dziś na coś ochotę.', { name }), t('Zobacz'));
  return null;
}
// In which order people come: whoever is unwell, then those with news, a
// request, something to say, no work, a wish.
const PRESSING = [(one) => one.unwell, (one) => one.taught || one.ask?.done, (one) => one.scene, (one) => one.ask && !one.ask.now && !one.ask.waits, (one) => one.dots, (one) => one.tale?.ready, (one) => !one.room];
const pressing = (one) => PRESSING.findIndex((is) => is(one)) >>> 0;

/** „Z drogi wrócili Żegota i Dzierżka.” */
export function whoIsBack(who) {
  const names = listed(who.map((one) => one.name));
  const she = who.every((one) => one.she);
  return who.length > 1 ? t(she ? 'Z drogi wróciły {names}.' : 'Z drogi wrócili {names}.', { names }) : t(she ? 'Z drogi wróciła {names}.' : 'Z drogi wrócił {names}.', { names });
}

/**
 * Everything that waits for the player on the glade, the most pressing first:
 * { id, tone: 'wrong' | 'take' | 'see', pic, text, act, go }. `pic` is the
 * picture before it: somebody's (`folk`), one of the glade's own (`huts`), a
 * good's (`good`) or a sign.
 */
export function mattersOf(place, resources = []) {
  const list = [];
  const { trouble, oak, wagon, roads, guests, feast } = place;
  const rooms = roomsOf(place);
  if (trouble) {
    const room = rooms.find((one) => one.id === trouble.room);
    const whose = place.people.find((one) => one.id === trouble.person);
    list.push({ id: 'trouble', tone: 'wrong', pic: whose ? { folk: whose.id } : { sign: 'alarm' }, text: whose ? t('{name} potrzebuje pomocy.', { name: whose.name }) : room ? t('{place} jest kłopot i nikt tam teraz nie pracuje.', { place: whereIs(room) }) : t('Na polanie jest kłopot. Zobacz, co się stało.'), act: whose || room ? t('Pomóż') : t('Zobacz'), go: ['trouble'] });
  }
  if (place.start) list.push({ id: 'start', tone: 'take', pic: { huts: 'oak-acorn' }, text: t('Bractwa mają dla Ciebie podarunki.'), act: t('Odbierz'), go: ['start'] });
  const ready = rooms.filter((room) => room.ready);
  if (ready.length > 0) list.push({ id: 'goods', tone: 'take', pic: { good: ready[0].ready }, text: ready.length > 1 ? t('W {count} izbach czeka towar dla Ciebie.', { count: ready.length }) : t('{place} czeka towar dla Ciebie.', { place: whereIs(ready[0]) }), act: t('Zbierz'), go: ['gather', null] });
  if (wagon.ready) list.push({ id: 'wagon', tone: 'take', pic: { huts: 'sign-wagon' }, text: t('Wóz wrócił z targu i przywiózł: {goods}.', { goods: listed(wagon.ready.map((good) => amountOf(good, good.count, resources))) }), act: t('Odbierz'), go: ['gather', 'wagon'] });
  for (const guild of place.guilds) if (guild.reward) list.push({ id: `reward:${guild.id}`, tone: 'take', pic: { seal: guild.id }, text: t('{guild} mają dla Ciebie nagrodę za nowy stopień.', { guild: guild.short }), act: t('Zobacz'), go: ['guild', guild.id] });
  if (oak.left > 0 && oak.ready.length > 0) list.push({ id: 'acorn', tone: 'take', pic: { huts: 'oak-acorn' }, text: counted(oak.left, 'Masz żołądź. Wybierz za niego przywilej.', 'Masz {count} żołędzie. Wybierz za nie przywileje.', 'Masz {count} żołędzi. Wybierz za nie przywileje.'), act: t('Do dębu'), go: ['oak'] });
  const people = place.people.filter((one) => one.id !== trouble?.person).sort((a, b) => pressing(a) - pressing(b));
  for (const one of people) {
    const matter = personMatter(place, one);
    if (matter) list.push(matter);
  }
  if (guests.length > 0) list.push({ id: 'guests', tone: 'see', pic: { folk: guests[0].id }, text: guests.length > 1 ? t('Dwie osoby chcą tu zamieszkać.') : t('{name} chce tu zamieszkać.', { name: guests[0].name }), act: t('Poznaj'), go: ['guests'] });
  const [back] = roads.back ?? [];
  if (back) list.push({ id: 'roads', tone: 'take', pic: { folk: back.who[0].id }, text: whoIsBack(back.who), act: t('Odbierz'), go: ['gather', 'roads'] });
  for (const room of rooms) if (room.aim && !room.told) list.push({ id: `told:${room.id}`, tone: 'see', pic: { sign: 'new' }, text: t('Nowa izba: {name}. Dla kogo ma pracować?', { name: room.name }), act: t('Wybierz'), go: ['room', room.id] });
  for (const hut of place.huts) if (hut.ways.length > 0) list.push({ id: `way:${hut.id}`, tone: 'see', pic: { seal: hut.brotherhood }, text: t('Wybierz, czym stanie się {hut}.', { hut: hut.name }), act: t('Wybierz'), go: ['guild', hut.brotherhood] });
  if (feast?.ready) list.push({ id: 'feast', tone: 'see', pic: { huts: `feast-${feast.id}` }, text: t('Święto: {name}. Możesz nakryć stół pod dębem.', { name: feast.name }), act: t('Do stołu'), go: ['feast'] });
  return list;
}

/**
 * What comes next when nothing waits: a building there is everything for, the
 * one under way, what the next one lacks and where that comes from, or when a
 * room is full.
 */
export function hintOf(place, resources = []) {
  if (place.evening) return { id: 'evening', tone: 'hint', pic: { huts: `feast-${place.evening.id}` }, text: t('{name}: wszyscy świętują pod dębem. Do pracy wrócą rano.', { name: place.evening.name }), act: t('Zobacz'), go: ['oak'] };
  const rooms = roomsOf(place);
  const build = place.builds.find((one) => one.level === 1) ?? place.builds[0];
  if (build?.enough && place.builders.length > 0) {
    const { brotherhood } = place.huts.find((hut) => hut.id === build.hut);
    return build.level === 1
      ? { id: 'build', tone: 'hint', pic: { sign: 'hammer' }, text: t('Możesz już zbudować nową izbę: {name}.', { name: build.name }), act: t('Zbuduj'), go: ['guild', brotherhood] }
      : { id: 'build', tone: 'hint', pic: { sign: 'hammer' }, text: t('Masz wszystko, czego trzeba do rozbudowy {of}.', { of: build.of }), act: t('Rozbuduj'), go: ['room', build.room] };
  }
  const [site] = place.sites;
  if (site) return { id: 'site', tone: 'hint', pic: { sign: 'hammer' }, text: t(site.level > 1 ? 'Rozbudowa {of} skończy się {when}.' : 'Budowa {of} skończy się {when}.', { of: site.of, when: whenIs(site.until, place.now) }), act: t('Przewiń'), go: ['time'] };
  if (build) {
    const short = build.costs.filter((cost) => cost.held < cost.count);
    const wood = short.some((cost) => cost.kind === 'resource');
    const list = listed(short.map((cost) => amountOf(cost, cost.count - cost.held, resources, { of: true })));
    if (short.length > 0) {
      const { brotherhood } = place.huts.find((hut) => hut.id === build.hut);
      const text = build.level > 1 ? t('Do rozbudowy {of} brakuje {list}.', { of: build.of, list }) : t('Do budowy {of} brakuje {list}.', { of: build.of, list });
      return { id: 'short', tone: 'hint', pic: { sign: 'hammer' }, text, act: wood ? t('Do Obozu') : t('Zobacz'), go: wood ? ['camp'] : build.level > 1 ? ['room', build.room] : ['guild', brotherhood] };
    }
  }
  const [filling] = rooms.filter((room) => room.aim === 'you' && room.fullAt).sort((a, b) => a.fullAt - b.fullAt);
  if (filling) return { id: 'filling', tone: 'hint', pic: { good: filling.makes ?? { kind: 'gold', key: 'gold' } }, text: t('Wszyscy pracują. {place} zbierzesz towar {when}.', { place: whereIs(filling), when: whenIs(filling.fullAt, place.now) }), act: t('Zobacz'), go: ['room', filling.id] };
  return { id: 'calm', tone: 'hint', pic: { huts: 'store-food' }, text: t('Wszyscy pracują i nikt teraz niczego nie potrzebuje.'), act: t('Zapasy'), go: ['house'] };
}

/** What the player's standing with a Bractwo has given on the glade, in one sentence (huts-arrival.js). */
export function broughtBy(guild, { people, huts, oak }) {
  const hut = huts.find((one) => one.brotherhood === guild.id);
  const master = people.find((one) => one.master && one.hut === hut.id);
  const hearts = Math.floor(master.hearts);
  const acorn = oak.of[guild.id] > 0;
  if (hearts < 1) return acorn ? t('Na konarze czeka już na Ciebie żołądź.') : t('{name} dopiero Cię pozna.', { name: master.name });
  const likes = counted(hearts, 'lubi Cię już na {count} serce', 'lubi Cię już na {count} serca', 'lubi Cię już na {count} serc');
  return acorn ? t('{name} {likes}, a na konarze czeka żołądź.', { name: master.name, likes }) : t('{name} {likes}.', { name: master.name, likes });
}
