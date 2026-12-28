// The Sala Narad of the guild's gród (guild-board.js) in squares, in place of its five
// tabs (the author, 28.12.2026: „Wszędzie tam gdzie są takie interfejsy zakładkowe i
// generyczne musimy je powoli zmieniać na kafelki itp. ładniejsze, przystępniejsze GUI jak
// w Tablicy zleceń w Osadzie”; DECISIONS.md, „Sala Narad w kafelkach”).
//
// Its first page (#/gildia/hall), which the gród opens: the guild's newest announcement and
// a square for each part, the Członkowie, the Ogłoszenia i pomoc (the tab "Gildia" of
// before; the author's 3787 B), the Forum, the Kronika and the Kram, each with a line of
// what is there now (src/server/guild-hall.js) and the dot its tab had. A square opens its
// part a view deeper, as it was, at the address its tab had, so the links and the
// notifications lead there as before.

import { checkGuildTodo, guildHelpWaiting, onChatNews } from './chat-news.js';
import { fill, h } from './dom.js';
import { formatNumber } from './format.js';
import { partNews } from './guild-board.js';
import { noticeCard } from './guild-notice.js';
import { hermitHeading } from './hermit.js';
import { leaveView, openView } from './history.js';
import { t } from './i18n.js';
import { squareDoors } from './square-doors.js';
import { call, state } from './state.js';
import { held } from './threads.js';

const GUILD = '#/gildia';
const HALL = 'hall';
// The views' depth in the browser's history, the gród's (guild-board.js).
const HISTORY_KEY = 'gildia';
// The scene of each part's square: the announcements' is the Gildia's in the Społeczność.
const SCENES = { members: 'guild-members', guild: 'community-guilds', forum: 'guild-forum', chronicle: 'guild-chronicle', stall: 'guild-stall' };

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

/** The Sala Narad among the gród's places, where it has the part `part`, or null. */
export const hallOf = (board, part) => board.places.find((place) => place.id === HALL && place.parts.includes(part)) ?? null;

// What is there now, as the last look told it, so that the next one is drawn at once;
// `of`: whose it is.
let told = { of: null, hall: null };

/** `mounts`: the parts' mounts by id (screens/guild.js), as guild-board.js takes them. */
export function mountGuildHall(container, place, part, mounts) {
  const { partNames, hall: words } = state.content.guildBoard;
  const nameOf = (id) => partNames[id] ?? state.content.guildTabs.find((tab) => tab.id === id).name;
  const back = (hash) => leaveView(hash, 1, HISTORY_KEY);
  if (part !== HALL) {
    const body = h('div', { class: 'guild-body' });
    fill(container, hermitHeading(nameOf(part), place.name, `${GUILD}/${HALL}`, back), body);
    const shown = mounts[part](body);
    checkGuildTodo({ now: true });
    return { unmount: () => shown.unmount() };
  }

  const body = h('div', { class: 'stack guild-hall' });
  fill(container, hermitHeading(place.name, place.line, GUILD, back), body);
  if (told.of !== state.character.id) told = { of: state.character.id, hall: null };
  let gone = false;

  // A part's line, none until the first answer.
  const say = (id, vars) => filled(words[id], Object.fromEntries(Object.entries(vars).map(([name, number]) => [name, formatNumber(number)])));
  const LINES = {
    members: ({ members }) => (members.waiting > 0 ? say('applications', { count: members.waiting }) : say('members', members)),
    guild: () => (guildHelpWaiting() > 0 ? say('help', { count: guildHelpWaiting() }) : words.guild),
    forum: ({ forum }) => (forum?.fresh > 0 ? say('forumNew', { count: forum.fresh }) : forum?.topics > 0 ? say('forum', { count: forum.topics }) : words.forumNone),
    chronicle: ({ chronicle }) => chronicle?.text ?? words.chronicleNone,
    stall: ({ marks }) => say('stall', { count: marks }),
  };
  function draw() {
    if (gone) return;
    const { hall } = told;
    fill(
      body,
      hall?.notice && noticeCard(hall.notice),
      squareDoors(
        place.parts.filter((id) => id !== HALL).map((id) => ({ id, art: SCENES[id], name: held(nameOf(id)), hash: `${GUILD}/${id}`, note: hall && held(LINES[id](hall)), dot: partNews(id) ? t('do zrobienia') : null })),
        { label: place.name, guide: 'hall-door', open: (event, hash) => openView(event, hash, HISTORY_KEY) },
      ),
    );
  }
  draw();
  // Without an answer the squares lead on, only without their lines.
  call('GET', '/api/guild/hall')
    .then((hall) => {
      if (state.character?.id === told.of) told.hall = hall;
      draw();
    })
    .catch(() => {});
  checkGuildTodo({ now: true });
  const stopNews = onChatNews(draw);
  return {
    unmount() {
      gone = true;
      stopNews();
    },
  };
}
