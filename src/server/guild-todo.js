// What waits for the character in its guild, for the yellow dots on the
// Społeczność tab, its Gildia part and the guild page's tabs (the author:
// "Jeśli żadna próba jest niewzięta z Prób gildii niech podświetla się
// ikonka powiadomienia żółtą kropką i podobnie inne rzeczy w Gildii do
// zrobienia"): a trials' chest to open (since 617 the trials run without
// taking, so none waits to be taken); an attack on the Bestia Gildii left
// today while it lives, or its chest to open; an attack left today on the
// Wyprawa's guardian barring the way, for one who added minutes this week,
// or a guardian's chest to open, and in a week of the Brama's bosses
// (guild-gate.js) an attack left while one of them stands, or a chest;
// (in the Leże where GUILD_DEN is on, and on the Brama's place then a chest
// or a seat to take on the Mapa za Bramą, guild-map.js);
// a gift to its request not thanked for yet, and a request of another
// member it may give to and has not seen (the author, 22.12.2026: „Prośby od
// Gildii powinny wywoływać powiadomienie u innych graczy”; `asked` of
// guild-requests.js, held by the page against its mark); an item waiting
// for it in the Skrzynia Gildii (guild-chest.js; the author, 10.11.2026: an item left
// for one member lights its dot); a build or a work of another member the
// character may help (guild-help.js, 1196 A and B), on the Gildia tab, with
// how many of them for the shortcut on the Walka screen (20.11.2026); its
// vote of the week in the Kącina not cast yet (guild-shrine.js, 1201 A), on
// the Siedziba's; where the Gildia is a board, its Skrzynia Sławy of the
// week before to open (guild-fame-chest.js, 1385 A), on the Sława's strip
// over the board (`fame`); where CONQUEST is on, a chest of Podbój to open
// or an attack left today while the guild strikes a guardian whose
// territory it may still take (conquest.js), on its part of the Namiot
// Wojenny; for those who take people in an application to the guild waiting
// (guild-applications.js), on the Członkowie; where GUILD_FORUM is on, a topic of the
// Forum with something new since the member last looked at it (guild-topics.js); where
// GUILD_KEEPER is on, the guild's Opiekun lacking something the character may give it,
// its adventure, a duel left or a chest (keeperTodo); where GUILD_BET is on, gold won in the
// guild's bet with the Czart, a catch not seen or a new contract (betTodo), on the Kącina. The page asks for it about once a minute (src/client/chat-news.js) and after its
// actions in the guild. The cards of Talia Systemu left by the Próby
// finished since the last look (903, trialCards in guild-trials.js) come
// with it, for the page's toast. A threshold of the Próby reached since is
// told then by the Kronika (1195 A, guild-chronicle.js).

import { conquestTodo } from './conquest.js';
import { applicationsTodo } from './guild-applications.js';
import { beastView } from './guild-beast.js';
import { betTodo } from './guild-bet.js';
import { chestWaiting } from './guild-chest.js';
import { trialsChronicle } from './guild-chronicle.js';
import { expeditionView } from './guild-expedition.js';
import { lastChest } from './guild-fame-chest.js';
import { conquestOn, guildBetOn, guildBoardOn, guildDenOn, guildForumOn, guildKeeperOn, guildMapOn } from './features.js';
import { helpTodo } from './guild-help.js';
import { keeperTodo } from './guild-keeper.js';
import { mapTodo } from './guild-map.js';
import { requestsView } from './guild-requests.js';
import { shrineTodo } from './guild-shrine.js';
import { forumTodo } from './guild-topics.js';
import { guildPlayer, trialCards, trialsView } from './guild-trials.js';
import { json } from './http.js';

// GET /api/guild/todo: {todo: {trials, beast, expedition, requests,
// chest, guild, seat, members, fame?, conquest?, forum?, keeper?, bet?}, help, asked, cards?}, or {todo: null}
// outside a guild; each key of `todo` the id of the tab whose dot it lights
// (`fame` the board's Sława strip), `help` how many builds and works the
// character may help now, `asked` when the newest request it may give to
// came to it, 0 with none: past the page's mark it lights the Prośby's too.
export async function getGuildTodo(context) {
  const { session, player, guild, db } = await guildPlayer(context);
  if (!guild) return json({ todo: null });
  const board = guildBoardOn();
  const [cards, trials, beast, expedition, requests, chest, help, vote, fame, conquest, applied, map, forum, keeper, bet] = await Promise.all([
    trialCards(db, player, context.now),
    trialsView(db, player, guild, context.now),
    // The bosses of the Leże stand on the same tab instead (GUILD_DEN).
    guildDenOn() ? null : beastView(db, player.row, context.now),
    expeditionView(db, player.row, guild, context.now),
    requestsView(db, player, guild, context.now),
    chestWaiting(db, player.row, guild.id),
    // A build or a work of another member to help (1196 A and B), on the
    // Gildia tab, and this week's vote in the Kącina not cast yet (1201 A),
    // on the Siedziba's, which counts the week's patron first.
    helpTodo(db, player, guild, context.now),
    shrineTodo(db, player.row, guild.id, context.now),
    board ? lastChest(db, player, guild, context.now) : null,
    conquestTodo(db, player.row, guild, context.now),
    applicationsTodo(db, guild, context.now),
    // The Mapa za Bramą: a chest to open or a seat to take now.
    guildMapOn() && mapTodo(db, player.row, guild, context.now),
    forumTodo(db, player.row.id, session.userId),
    keeperTodo(db, player.row.id, guild.id, context.now),
    betTodo(db, player.row, guild.id, context.now),
  ]);
  await trialsChronicle(db, guild.id, trials.bar, context.now);
  const ready = (bar) => Boolean(bar?.thresholds.some((threshold) => threshold.ready));
  // An attack it may make now.
  const canAttack = (attacks) => attacks.left > 0;
  // An attack left on a guardian or a boss of the week, or a chest of them.
  const week =
    Boolean(expedition.expedition?.barred && expedition.contributor && canAttack(expedition.attacks)) ||
    Boolean(expedition.gate?.bosses.some((boss) => boss.standing) && canAttack(expedition.attacks)) ||
    expedition.chests.length > 0;
  return json({
    todo: {
      // A chest to open: the trials themselves run without taking (617).
      trials: ready(trials.bar) || ready(trials.previous) || trials.elsewhere.some(ready),
      beast: beast ? Boolean(beast.beast && !beast.beast.fallen && canAttack(beast.attacks)) || beast.chests.length > 0 : week,
      expedition: beast ? week : map,
      requests: Boolean(requests.mine?.gifts.some((gift) => !gift.thanked)),
      chest,
      guild: help > 0,
      seat: vote,
      // An application to accept or refuse, for those who take people in.
      members: applied,
      ...(board && { fame: fame?.state === 'ready' }),
      ...(conquestOn() && { conquest }),
      ...(guildForumOn() && { forum }),
      ...(guildKeeperOn() && { keeper }),
      ...(guildBetOn() && { bet }),
    },
    help,
    asked: requests.asked,
    ...(cards.length > 0 && { cards }),
  });
}
