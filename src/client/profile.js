// Another player's character, from a tap on its name in the chat, the
// Ranking or the Znajomi: its portrait, large, in the frame and on the
// background it wears, with its aura and its pet (the Sklep Systemu,
// cosmetics.js), its name in the frame's colour when so chosen, what it says of
// itself (descriptions.js; on one's own card one writes it there), levels,
// its player's other characters (#388), what it wears and the skills it has
// learned (characterProfile in src/server/characters.js); its numbers only
// in a fight on the Arena since #479 (pvp-arena.js, rivalStats), with a
// private message to it in the chat, a Wymiana (screens/trade.js) and what
// the player can do with it as a friend (src/server/community.js), an
// invitation to the player's guild for its leader and deputies
// (src/server/guilds.js); last, trades from its player blocked or not. A
// tap on a piece of gear shows its properties, and on a skill what its
// card on the Umiejętności tab tells (screens/skills.js). `onChange` gets
// the Znajomi anew after a friend's action. "Oznacz" puts "@" and its name
// in the line of the chat it was opened from (`mention`,
// screens/community.js), else in the Globalny's in the Społeczność.

import { coreSlotArt, formShown } from './art.js';
import { friendsSeen, wantConversation, wantMention } from './chat-news.js';
import { portraitBox } from './cosmetics.js';
import { crestMark } from './crest.js';
import { described, openDescription } from './descriptions.js';
import { h, icon } from './dom.js';
import { dateTimeFormat, formatNumber, timeFormat } from './format.js';
import { t } from './i18n.js';
import { CLASS_ICONS, SLOT_ICONS } from './icons.js';
import { simpleMode } from './power.js';
import { call, isUnlocked, state } from './state.js';
import { closeSheet, confirmAction, framedName, guildTag, openSheet, toast, withButton } from './ui.js';
import { classLines, gemFold, itemSummary, propertyLines, requirementLines, starsLine } from './screens/character.js';
import { simpleSkillText, skillCardText, skillIcon } from './screens/skills.js';
import { proposeTrade } from './screens/trade.js';
import { duelButton } from './card-duel.js';
import { openGuildCard } from './guild-apply.js';
import { heroBadges } from './guild-heroes.js';
// [Chata]
import { visitButton } from './screens/house.js';
// [/Chata]

// Shown in the page's language (t(), i18n.js).
const PATHS = { main: 'ścieżka główna', second: 'ścieżka poboczna' };

export async function openProfile(name, { onChange, mention } = {}) {
  const { profile } = await call('GET', `/api/profile/${encodeURIComponent(name)}`);
  const { description } = profile;
  const again = () => openProfile(name, { onChange, mention });
  openSheet(
    h(
      'div',
      { class: `profile-head${description ? ' profile-head--described' : ''}` },
      // In the outfit or the look of evolution it wears (art.js formShown).
      portraitBox({ ...profile, evolution: formShown(profile), crest: profile.guild?.crest }, { frame: profile.frame, background: profile.background, aura: profile.aura, pet: profile.pet }, 'profile-portrait'),
      h(
        'div',
        { class: 'profile-title' },
        h(
          'h2',
          { class: 'sheet-title chat-sheet' },
          framedName(h('span', { text: profile.name }), profile.nameColor),
          profile.guild && [' ', guildTag(profile.guild.tag)],
          profile.role && h('span', { class: `chat-role chat-role--${profile.role}`, text: ` (${profile.role})` }),
        ),
        // The title of an achievement it wears (achievements.js, 1036.3 B).
        profile.title && h('p', { class: 'profile-worn-title', text: `„${profile.title}”` }),
        // What it says of itself, and on the card of the character in play the
        // way to write it.
        description && described(description),
        profile.canDescribe &&
          h('button', { type: 'button', class: 'quiet-button profile-describe', text: description ? t('Zmień opis') : t('Dodaj opis'), onClick: () => openDescription('character', description, again) }),
        // Its badges of last week's heroes of its guild (1198 A), named.
        profile.heroes?.length > 0 && h('p', { class: 'profile-heroes' }, heroBadges(profile.heroes, { size: 20, named: true })),
        // The title of a fallen World Boss it wears for a week (1224 A).
        profile.worldBossTitle && h('p', { class: 'profile-boss-title' }, icon('trophy', { size: 16 }), h('span', { text: profile.worldBossTitle })),
        h('p', { class: 'profile-levels', text: t('{className} · poziom {level} · klasa {classLevel}', { className: profile.className, level: profile.level, classLevel: profile.classLevel }) }),
        // Its guild by its crest and name, whose card a tap opens
        // (guild-apply.js).
        profile.guild &&
          h(
            'p',
            { class: 'profile-levels' },
            h(
              'button',
              { type: 'button', class: 'name-button', onClick: (event) => withButton(event.currentTarget, () => openGuildCard(profile.guild.id)) },
              h('span', { class: 'crest-line' }, crestMark(profile.guild.crest, { guild: profile.guild.tag }), h('span', { text: t('Gildia: {name} [{tag}]', { name: profile.guild.name, tag: profile.guild.tag }) })),
            ),
          ),
        // [Chata]
        houseLine(profile),
        // [/Chata]
      ),
    ),
    profile.relation?.state !== 'self' && friendship(profile, onChange, mention),
    profile.others?.length > 0 && otherCharacters(profile.others, { onChange, mention }),
    profile.inspect && inspectPart(profile.inspect),
    h('h3', { class: 'profile-section', text: t('Ekwipunek') }),
    h(
      'ul',
      { class: 'profile-items' },
      profile.equipment.map(({ slot, slotName, item, core }) =>
        h(
          'li',
          {},
          // The Rdzeń once open: its gem and what it gives, as its own tab
          // says (screens/core.js), or that it has none.
          core
            ? h(
                'p',
                { class: 'profile-core' },
                h(
                  'span',
                  { class: 'item-summary-art' },
                  coreSlotArt(),
                  h(
                    'span',
                    { class: 'item-summary' },
                    h('span', { class: 'item-name', text: slotName }),
                    core.gem
                      ? h('span', { class: 'item-name profile-core-gem', vars: { '--rarity': core.gem.color }, text: t('Klejnot: {gem}, +{bonus}% wartości Artefaktów', { gem: core.gem.name, bonus: Math.round(core.gem.bonus * 100) }) })
                      : h('span', { class: 'item-meta', text: t('Bez klejnotu') }),
                  ),
                ),
              )
            : item
            ? h(
                'details',
                { class: 'profile-item' },
                // Its Tier in its head, as in the Targowisko (#365).
                h('summary', {}, itemSummary(item, { tier: true })),
                h(
                  'ul',
                  { class: 'item-properties' },
                  // Its numbers and the gem set in it, as on the item's own
                  // card: with a gem, each number without it and with it.
                  propertyLines(item),
                  item.gem && gemFold(item.gem),
                  item.stars > 0 && starsLine(item),
                  classLines(item),
                  // What wearing it asks for, and whether Żelisław raised
                  // it, as on the item's own card (#365).
                  requirementLines(item),
                ),
              )
            : h('p', { class: 'profile-empty' }, icon(SLOT_ICONS[slot] ?? 'unknown', { size: 20 }), h('span', { text: t('{slot}: pusto', { slot: slotName }) })),
        ),
      ),
    ),
    h('h3', { class: 'profile-section', text: t('Umiejętności') }),
    profile.skills.length === 0
      ? h('p', { class: 'muted', text: t('Jeszcze żadnej.') })
      : h(
          'ul',
          { class: 'profile-skills' },
          // A tap on a skill unfolds what its card on the Umiejętności tab
          // tells (skillCardText), in this character's numbers, as a tap on
          // a piece of gear unfolds its properties (a player, 29.11.2026:
          // „gdyby dałoby sie kliknac w skill wyswietlalo by jego opis”).
          profile.skills.map((skill) =>
            h(
              'li',
              {},
              h(
                'details',
                { class: 'profile-skill-fold' },
                h(
                  'summary',
                  { class: 'profile-skill' },
                  skillIcon(skill, 'row'),
                  h(
                    'span',
                    { class: 'profile-skill-text' },
                    h('strong', { text: skill.name }),
                    h('span', { class: 'profile-skill-meta', text: t('poziom {level} z {max} · {path}', { level: skill.level, max: skill.maxLevel, path: t(PATHS[skill.path]) }) }),
                  ),
                ),
                h(
                  'div',
                  { class: 'profile-skill-card' },
                  h('p', { class: 'skill-style', text: skill.style }),
                  // In the simplified mode of the one who looks, short (#299).
                  simpleMode() ? simpleSkillText(skill) : skillCardText(skill),
                ),
              ),
            ),
          ),
        ),
  );
}

// [Chata]
// The way to its Chata (screens/house.js) with its Wystrój, or that it has none
// yet, so that no card looks as if something were missing (the author, 28.12.2026:
// „nie na wszystkich kartach wyświetlało do tej pory Chate”). Nothing where the
// game has no houses.
function houseLine({ name, house }) {
  if (house === undefined) return null;
  if (!house) return h('p', { class: 'profile-levels', text: t('Nie ma jeszcze Chaty.') });
  const decor = { decor: formatNumber(house.decor) };
  return h('p', { class: 'profile-levels profile-house' }, visitButton(name), h('span', { text: name === state.character.name ? t('Wystrój {decor}', decor) : t('Chata: Wystrój {decor}', decor) }));
}
// [/Chata]

// The player's other characters (#388), as a row of the Znajomi names one
// (screens/friends.js): its class, its name in its colour and its level. A
// tap on a name opens that character's card in this one's place.
function otherCharacters(others, options) {
  return h(
    'section',
    { class: 'profile-others' },
    h('h3', { class: 'profile-section', text: t('Inne postacie gracza') }),
    h(
      'ul',
      { class: 'profile-others-list' },
      others.map((other) =>
        h(
          'li',
          { class: 'profile-other' },
          icon(CLASS_ICONS[other.classId] ?? 'person', { size: 16, className: 'chat-class' }),
          framedName(
            h('button', {
              type: 'button',
              class: 'chat-name',
              text: other.name,
              'aria-label': t('{name}: zobacz postać', { name: other.name }),
              onClick: (event) => withButton(event.currentTarget, () => openProfile(other.name, options)),
            }),
            other.nameColor,
          ),
          h('span', { class: 'chat-level', text: t('poz. {level}', { level: other.level }) }),
        ),
      ),
    ),
  );
}

// What only the author sees (1019): the character's own numbers as its
// player sees them, to check what players report. The server sends them to
// the author alone (characterProfile in src/server/characters.js).
function inspectPart(inspect) {
  const { activity } = inspect;
  const now = activity
    ? t('{what} do {time}', { what: activity.kind === 'hunt' ? t('Eksploracja: {place}', { place: activity.place ?? '' }) : (activity.place ?? t('praca')), time: timeFormat.format(new Date(activity.endsAt)) })
    : t('odpoczynek');
  const rows = [
    [t('HP'), `${formatNumber(inspect.hp)} / ${formatNumber(inspect.maxHp)}`],
    [t('Mana'), `${formatNumber(inspect.mana)} / ${formatNumber(inspect.maxMana)}`],
    [t('Obrażenia'), `${inspect.damage} (${inspect.damageKind})`],
    // As under „Obrażenia” in its Statystyki (real-damage.js).
    [t('Średnio w walce'), formatNumber(inspect.realDamage.average)],
    [t('Redukcja obrażeń'), `${inspect.reduction}%`],
    ...inspect.stats.map((stat) => [stat.name, formatNumber(stat.total)]),
    [t('Wolne punkty'), formatNumber(inspect.freePoints)],
    [t('Złoto'), formatNumber(inspect.gold)],
    [t('Punkty Czasu'), formatNumber(inspect.timePoints)],
    [t('Punkty Systemu'), formatNumber(inspect.systemPoints)],
    [t('Teraz'), now],
    [t('Ostatnio w grze'), inspect.seenAt ? dateTimeFormat.format(new Date(inspect.seenAt)) : '—'],
  ];
  return h(
    'section',
    { class: 'profile-inspect', 'aria-label': t('Podgląd autora') },
    h('h3', { class: 'profile-section', text: t('Podgląd autora') }),
    h('dl', { class: 'profile-inspect-list' }, rows.flatMap(([label, value]) => [h('dt', { text: label }), h('dd', { text: value })])),
  );
}

// Inviting the character, the invitation either way, or the friendship with
// its Upominek for today. After each the sheet shows the character anew.
function friendship(profile, onChange, mention) {
  const { relation, name } = profile;
  const again = () => openProfile(name, { onChange, mention });
  const act = (path, data, said) => async () => {
    const answer = await call('POST', path, data);
    friendsSeen(answer);
    onChange?.(answer);
    toast(answer.text ?? said);
    await again();
  };
  const button = (label, run, kind = 'world') =>
    h('button', { type: 'button', class: `button button--${kind} button--small`, text: label, onClick: (event) => withButton(event.currentTarget, run) });
  const note = (...children) => h('span', { class: 'profile-relation' }, children);
  const parts = !relation
    ? [button(t('Dodaj do znajomych'), act('/api/friends/invite', { name }), 'system')]
    : relation.state === 'sent'
      ? [note(t('Zaproszenie wysłane.')), button(t('Cofnij'), act('/api/friends/remove', { id: relation.id }, t('Zaproszenie dla postaci {name} cofnięte.', { name })))]
      : relation.state === 'received'
        ? [
            button(t('Przyjmij zaproszenie'), act('/api/friends/accept', { id: relation.id }), 'system'),
            button(t('Odrzuć'), act('/api/friends/remove', { id: relation.id }, t('Zaproszenie od postaci {name} odrzucone.', { name }))),
          ]
        : [
            relation.sentToday
              ? note(icon('gift', { size: 16 }), t('{gift} wysłany dziś.', { gift: state.content.community.gift.name }))
              : button(t('Wyślij {gift}', { gift: state.content.community.gift.name }), act('/api/friends/gift', { id: relation.id }), 'system'),
            button(
              t('Usuń ze znajomych'),
              async () => {
                const sure = await confirmAction({
                  title: t('Usunąć ze znajomych?'),
                  text: t('{name} zniknie z Twoich znajomych, a Ty z listy tej postaci.', { name }),
                  confirmLabel: t('Usuń'),
                  danger: true,
                });
                if (sure) await act('/api/friends/remove', { id: relation.id }, t('{name} nie jest już wśród Twoich znajomych.', { name }))();
                else await again();
              },
              'danger',
            ),
          ];
  // "Zaproś do gildii", for the leader or a deputy, to a character in no
  // guild (the server's profile says when: guildInvite).
  const guildInvite =
    profile.guildInvite === 'can'
      ? button(
          t('Zaproś do gildii'),
          async () => {
            const answer = await call('POST', '/api/guild/invite', { name });
            toast(answer.text);
            await again();
          },
          'system',
        )
      : profile.guildInvite === 'sent'
        ? note(t('Zaproszenie do gildii wysłane.'))
        : null;
  return h('div', { class: 'profile-friend' }, whisper(profile), tagButton(profile, mention), tradeButton(profile), duelButton(profile), parts, guildInvite, tradeBlock(profile, again), reportButton(profile, again));
}

// "Zgłoś opis": the character's description, a message of the chat, to the
// moderation, or no more words of its player to the one who looks (chat.js).
function reportButton({ name, description }, again) {
  if (!description) return null;
  const button = (label, kind, run) => h('button', { type: 'button', class: `button button--${kind}`, text: label, onClick: (event) => withButton(event.currentTarget, run) });
  const ask = () =>
    openSheet(
      h('h2', { class: 'sheet-title', text: name }),
      h('p', { class: 'sheet-text description-text', text: description.text }),
      h(
        'div',
        { class: 'chat-sheet-actions' },
        button(t('Zgłoś moderacji'), 'danger', async () => {
          await call('POST', '/api/chat/report', { messageId: description.id });
          toast(t('Zgłoszone. Dziękujemy.'));
          await again();
        }),
        button(t('Ukryj wiadomości tej postaci'), 'world', async () => {
          await call('POST', '/api/chat/block', { messageId: description.id });
          toast(t('Wiadomości postaci {name} są ukryte. Pokażesz je znowu w ustawieniach czatu, pod zębatką przy tytule.', { name }));
          await again();
        }),
        button(t('Wróć'), 'world', again),
      ),
    );
  return h('button', { type: 'button', class: 'button button--world button--small', text: t('Zgłoś opis'), onClick: ask });
}

// "Oznacz": "@" and the character's name in the line of the chat the sheet
// was opened from, else in the Globalny's of the chat in sight (the side
// column on a computer, taken at once), else of the Czat's own screen
// (screens/chat.js), which it opens. Only for a character that reads the
// chat.
function tagButton(profile, mention) {
  const level = state.content.unlocks.find((unlock) => unlock.id === 'community')?.level ?? 0;
  if (!isUnlocked('community') || profile.level < level) return null;
  return h('button', {
    type: 'button',
    class: 'button button--system button--small',
    text: state.content.chat.mentions.texts.button,
    onClick: () => {
      closeSheet();
      if (mention) mention(profile.name);
      else if (!wantMention(profile.name)) location.hash = '#/czat';
    },
  });
}

// "Wymiana": a trade proposed to the character, while both players are
// online.
const tradeButton = (profile) =>
  h('button', {
    type: 'button',
    class: 'button button--system button--small',
    text: t('Wymiana'),
    onClick: (event) => withButton(event.currentTarget, () => proposeTrade({ id: profile.id, name: profile.name })),
  });

// No trades proposed by the character's player, or trades again.
function tradeBlock(profile, again) {
  const blocked = profile.tradeBlocked;
  return h('button', {
    type: 'button',
    class: 'button button--world button--small',
    text: blocked ? t('Odblokuj wymianę') : t('Zablokuj wymianę'),
    onClick: (event) =>
      withButton(event.currentTarget, async () => {
        await call('POST', '/api/trade/block', { id: profile.id, blocked: !blocked });
        toast(blocked ? t('{name} znów może zaproponować Ci wymianę.', { name: profile.name }) : t('{name} nie zaproponuje Ci już wymiany.', { name: profile.name }));
        await again();
      }),
  });
}

// "Prywatna wiadomość": the chat opens the conversation with the character,
// the side column's on a computer at once, else the Czat's own screen
// (screens/chat.js), which it opens.
function whisper(profile) {
  return h('button', {
    type: 'button',
    class: 'button button--system button--small',
    text: t('Prywatna wiadomość'),
    onClick: () => {
      closeSheet();
      if (!wantConversation({ id: profile.id, name: profile.name })) location.hash = '#/czat';
    },
  });
}
