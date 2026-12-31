// The Drużyna in the Społeczność (src/server/parties.js), from the character
// level of data/unlocks.json (the 10th since 0.1.69, 642 B): the
// invitations waiting for this character; its party with the members, under
// each what it is doing and until when, and whether its player is in the
// game (memberLine, ../party-doing.js), and whether its copy would go with
// the character now or why not (copyLine), the founder marked, and for the
// founder "Przekaż rolę założyciela" and "Usuń z drużyny" by each other
// member; the friends to invite at a tap and a name to invite; the
// invitations sent; and "Opuść drużynę". Since 1.12.2026 every member sets
// out with the copies of the others from "Wyrusz" in the Walka
// (screens/combat.js, "Z drużyną"); before, the leader sent the party out,
// and the others chose here the potions and the meal they took along.

import { partySeen } from '../chat-news.js';
import { fill, h, icon } from '../dom.js';
import { formatDecimal, formatMinutes } from '../format.js';
import { t } from '../i18n.js';
import { CLASS_ICONS } from '../icons.js';
import { doingText, presenceText } from '../party-doing.js';
import { openProfile } from '../profile.js';
import { call, isUnlocked, serverNow, state, unlockInfo } from '../state.js';
import { confirmAction, framedName, howItWorks, tagAndCrest, toast, withButton } from '../ui.js';

// A member's dot (the Znajomi's colours, styles.css): green while its copy
// would go with the character, red while their class levels are too far
// apart; the character's own by what it does (green at home, yellow busy).
// Its words say it too (copyText, doingText).
const DOTS = { free: 'online', away: 'busy', working: 'busy', meditating: 'busy' };
const dotOf = (member) => (member.copy ? (member.copy.goes ? 'online' : 'offline') : (DOTS[member.status] ?? member.status));

// Whether a member's copy goes with the character now, or why not (the
// class levels too far apart: parties.js, copyOf).
export const copyText = (copy) =>
  copy.goes ? t('Echo pójdzie z Tobą na wyprawę z przymierzem.') : t('Echo nie pójdzie: poziomy klasy różnią się o {gap}, a mogą najwyżej o {most}.', { gap: copy.gap, most: copy.most });
// The same, short, by a member's name in the Walka's party box
// (screens/combat.js partyChoice).
export const copyShort = (copy) => (copy.goes ? t('echo pójdzie') : t('echo nie pójdzie: różnica poziomów klasy {gap}, najwyżej {most}', { gap: copy.gap, most: copy.most }));

// The rule of the class levels (the author, 1.12.2026: „do 100 poziomu
// maksymalne widełki to +-30 lvli, a powyżej 100ego +-50 lvli”; engine
// partyFits), from the server's `range`.
const spreadText = (range) =>
  range.high
    ? t('Echo sprzymierzeńca idzie z Tobą, gdy Wasze poziomy klasy różnią się najwyżej o {spread}, a gdy niższy z nich jest wyższy niż {above}, najwyżej o {high}. Kto odstanie bardziej, zostaje w przymierzu, ale jego echo nie idzie.', {
        spread: range.spread,
        above: range.high.above,
        high: range.high.spread,
      })
    : t('Echo sprzymierzeńca idzie z Tobą, gdy Wasze poziomy klasy różnią się najwyżej o {spread}. Kto odstanie bardziej, zostaje w przymierzu, ale jego echo nie idzie.', { spread: range.spread });

// The XP the copies take (1284 A), from the server's `copiesXp`; none since
// 1.12.2026 (the author: „usuń z gry karę doświadczenia za grę w
// przymierzu”), when the line says the XP is all the character's.
const xpText = (copiesXp) =>
  copiesXp
    ? [
        copiesXp.one > 0
          ? t('XP, złoto i łupy z wyprawy dostajesz tylko Ty. Echa nic nie zdobywają i nic nie tracą, a każde zabiera część XP: w duecie {one}%, w trio {two}%.', {
              one: formatDecimal(copiesXp.one),
              two: formatDecimal(copiesXp.two),
            })
          : t('XP, złoto i łupy z wyprawy dostajesz tylko Ty, w całości: echa nie zabierają Ci doświadczenia. Same nic nie zdobywają i nic nie tracą.'),
      ]
    : [];

// What "Jak to działa?" says, the same for every member (1286).
const howLines = (view) => [
  t('Gdy wyruszasz z przymierzem, System przywołuje echa sprzymierzeńców, takich, jacy są w chwili „Wyrusz”. Echa walczą obok Ciebie z pełnym HP, bez mikstur i posiłków. Nikt nie musi być wtedy w grze ani wolny, a ich postacie robią dalej swoje.'),
  ...xpText(view.copiesXp),
  spreadText(view.range),
  t('Raport, przewijanie czasu i pełny plecak działają jak na zwykłej wyprawie. Pozostali nie widzą Twojej wyprawy. Stwory są tak samo silne bez względu na to, ile ech idzie z Tobą.'),
  t('Bez „Z przymierzem” wyprawa jest tylko Twoja, a towarzysze z Kwater idą z Tobą jak zawsze. Na wyprawę z przymierzem towarzysze nie idą.'),
  t('Założyciel przymierza zaprasza sprzymierzeńców i usuwa ich z przymierza. Gdy wyjdzie, tę rolę przejmuje ten, kto dołączył najwcześniej.'),
];

// The time other members of a Drużyna's trip of before 1.12.2026 skipped
// for everyone (src/server/time.js), one line each, their skips added up
// (the author: "xxx przewinął czas o xxx").
export function skipLines(skips = []) {
  const byWho = new Map();
  for (const skip of skips) {
    const seen = byWho.get(skip.id);
    byWho.set(skip.id, seen ? { ...seen, minutes: seen.minutes + skip.minutes } : skip);
  }
  return [...byWho.values()].map((skip) => {
    const said = { name: skip.name, time: formatMinutes(skip.minutes) };
    return skip.female ? t('{name} przewinęła czas o {time}.', said) : t('{name} przewinął czas o {time}.', said);
  });
}

// The members whose copies would go with the character now, by name, in a
// party (/api/party's `party`); none otherwise. "Wyrusz" with "Z drużyną"
// (screens/combat.js) and "Wyrusz ponownie" (screens/report.js) take them.
export function partyCopies(party) {
  if (!party || party.members.length < 2) return [];
  return party.members.filter((member) => !member.own && member.copy?.goes).map((member) => member.name);
}

// What the toast says once a party's trip set out (POST /api/party/hunt):
// the copies that went, and the members whose copies stayed home.
export function partyWent(answer) {
  return [
    answer.went?.length > 0 ? t('Wyruszasz z przymierzem: {names}.', { names: answer.went.join(', ') }) : t('Wyruszasz bez przymierza.'),
    answer.left?.length === 1 && t('Echo postaci {name} nie poszło: Wasze poziomy klasy za bardzo się różnią.', { name: answer.left[0] }),
    answer.left?.length > 1 && t('Echa postaci {names} nie poszły: Wasze poziomy klasy za bardzo się różnią.', { names: answer.left.join(', ') }),
  ]
    .filter(Boolean)
    .join(' ');
}

// The question before a trip goes without the echoes of the character's
// Przymierze (partyEchoes, setOutTrip), in the game's own sheet: why, in
// `text`, what more it shows (`details`), and with `retry` "Spróbuj jeszcze
// raz", which resolves to 'again'. True sets out without the echoes, false
// stays.
const askAlone = (text, { details = null, retry = false } = {}) =>
  confirmAction({
    title: t('Wyruszyć bez przymierza?'),
    text,
    details,
    confirmLabel: t('Wyrusz bez przymierza'),
    ...(retry && { other: { label: t('Spróbuj jeszcze raz'), value: 'again' } }),
  });

// Each ally whose echo stays home and why, as the Walka's party box says it
// (screens/combat.js partyChoice), for the question.
const stayingList = (party) =>
  h(
    'ul',
    { class: 'party-copies' },
    party.members
      .filter((member) => !member.own && member.copy && !member.copy.goes)
      .map((member) => h('li', { class: 'party-copies-row party-copies-row--stays' }, h('strong', { class: 'party-copies-name', text: member.name }), h('span', { class: 'party-copies-state', text: copyShort(member.copy) }))),
  );

// The echoes a trip takes as it sets out: "Wyrusz" in the Walka and "Wyrusz
// ponownie" in a report. In a Przymierze of two or more, those of the
// allies whose class levels fit (partyCopies) go by default (the author,
// 2.12.2026: „powinno domyślnie jak jesteś w Przymierzu brać echa
// sprzymierzeńców”), and a trip that would go without them for any other
// reason than the player's own choice (`alone`: "Z towarzyszami", or "Z
// przymierzem" unticked) asks first (the author: „kliknięcie kolejna
// bitwa, wyprawa i wszystko ma dawać to domyślnie albo pytać”): no echo
// fits by class level, or the Przymierze did not load, which "Spróbuj
// jeszcze raz" asks for anew. Before, such a trip set out with the
// companions alone, unasked (gracz (poz. 254), 2.12.2026: „Straciłem 6mln
// expa bo nie wczytało mi przymierza tylko wrzuciło towarzyszy jak
// kliknąłem kolejną bitwę”). `load(again)` gives the server's answer (GET
// /api/party, `party` null out of one): the one come or on its way, a new
// one after a failure and with `again`. A character in no Przymierze by its
// own view (`allies`, src/server/characters.js) whose Przymierze did not
// load sets out as it always did. Resolves to the names of the echoes, [] to
// set out without them, or null when the player stayed.
export async function partyEchoes(load, { alone = false } = {}) {
  if (alone) return [];
  for (let again = false; ; again = true) {
    let view = null;
    try {
      view = await load(again);
    } catch {
      // Not loaded: asked below.
    }
    if (view && Object.hasOwn(view, 'party')) {
      const { party } = view;
      if (!party || party.members.length < 2) return [];
      const copies = partyCopies(party);
      if (copies.length > 0) return copies;
      const sure = await askAlone(t('Wyprawa pójdzie bez ech przymierza: Wasze poziomy klasy za bardzo się różnią. Wyruszyć mimo to?'), { details: stayingList(party) });
      return sure === true ? [] : null;
    }
    if (!(state.character?.allies > 0)) return [];
    const answer = await askAlone(t('Wyprawa pójdzie bez ech przymierza: nie udało się wczytać przymierza. Wyruszyć mimo to?'), { retry: true });
    if (answer !== 'again') return answer === true ? [] : null;
  }
}

// Why a trip with the echoes the server refused may still go without them,
// for the question before it (setOutTrip): no echo fits by now, or the
// character is in no Przymierze any more (src/server/parties.js, setOut);
// null for any other refusal, which a trip alone would meet too.
function refusedText(code) {
  if (code === 'nobody_fits') return t('Wyprawa pójdzie bez ech przymierza: Wasze poziomy klasy za bardzo się różnią. Wyruszyć mimo to?');
  if (code === 'no_party') return t('Wyprawa pójdzie bez ech przymierza: nie jesteś już w przymierzu. Wyruszyć mimo to?');
  return null;
}

// Sets out as partyEchoes decided: with the echoes (`along`), POST
// /api/party/hunt, with the toast of who went (partyWent), or without them,
// POST /api/hunts; `body(along)` is what it sends. A Szybkie or a
// Błyskawiczne polowanie sends both to its own path (`path`, `partyPath`:
// /api/hunts/quick, its body with `along` for the echoes; the author,
// 4.12.2026). A trip with the echoes
// the server refuses because a class level or the Przymierze changed since
// it was read (refusedText) asks before it goes without them, and never
// sets out so unasked. Resolves to the server's answer, or null when the
// player stayed.
export async function setOutTrip(along, body, { path = '/api/hunts', partyPath = '/api/party/hunt' } = {}) {
  if (along) {
    try {
      const answer = await call('POST', partyPath, body(true));
      toast(partyWent(answer));
      return answer;
    } catch (error) {
      const why = refusedText(error?.code);
      if (!why) throw error;
      if ((await askAlone(why)) !== true) return null;
    }
  }
  return call('POST', path, body(false));
}

export function mountParty(container) {
  let view = null;
  let friends = [];
  let gone = false;
  const body = h('div', { class: 'friends party' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  fill(container, body);

  if (!isUnlocked('party')) {
    const unlock = unlockInfo('party');
    fill(body, h('section', { class: 'card' }, h('p', { class: 'muted', text: t('Przymierze odblokujesz na poziomie postaci {level}. Twój poziom: {own}.', { level: unlock.level, own: state.character.level }) })));
    return { unmount() {} };
  }

  const name = h('input', {
    type: 'text',
    id: 'party-name',
    maxlength: '20',
    autocomplete: 'off',
    autocapitalize: 'none',
    enterkeyhint: 'send',
    placeholder: t('Imię postaci'),
    'aria-label': t('Imię postaci do zaproszenia do przymierza'),
  });
  const inviteButton = h('button', { type: 'submit', class: 'button button--system chat-send', text: t('Zaproś') });
  const inviteForm = h(
    'form',
    {
      class: 'chat-form',
      onSubmit: (event) => {
        event.preventDefault();
        withButton(inviteButton, async () => {
          const value = name.value.trim();
          if (!value || !(await companionsAgree('make'))) return;
          await act('/api/party/invite', { name: value })();
          name.value = '';
        });
      },
    },
    name,
    inviteButton,
  );

  function show(next) {
    if (gone) return;
    view = next;
    partySeen(view);
    fill(body, invitesCard(), partyCard(), inviteCard(), sentCard(), leaveCard());
  }

  // Before a party is made (`way` 'make': the first invitation) or joined
  // ('join'), one question naming the companions who go on the character's
  // explorations: they do not go on the party's trips (828 B; the server's
  // `companions`, null when no companion goes, and in a party).
  const companionsAgree = async (way) => {
    const asked = view.companions;
    if (!asked) return true;
    return confirmAction({ title: asked[way].title, text: asked.text, confirmLabel: asked[way].confirm });
  };
  // An action that makes or joins a party, once the question is answered.
  const agreed = (way, run) => async () => {
    if (await companionsAgree(way)) await run();
  };

  // An action answered with the Drużyna anew, its words in a toast.
  const act = (path, data, said) => async () => {
    const answer = await call('POST', path, data);
    show(answer);
    const words = answer.text ?? said;
    if (words) toast(words);
  };
  const button = (label, run, kind = 'world') => h('button', { type: 'button', class: `button button--${kind} button--small`, text: label, onClick: (event) => withButton(event.currentTarget, run) });

  // A member's dot says in words whether its copy goes, or what the
  // character itself is doing; a friend's from the Znajomi (inviteCard) its
  // own state.
  const dotWords = (person) => (person.copy ? copyText(person.copy) : Object.hasOwn(person, 'leader') ? doingText(person, serverNow()) : person.status);
  const who = (person, ...more) =>
    h(
      'div',
      { class: 'friend-who' },
      person.status && h('span', { class: `friend-status friend-status--${dotOf(person)}`, role: 'img', 'aria-label': dotWords(person), title: dotWords(person) }),
      icon(CLASS_ICONS[person.classId] ?? 'person', { size: 16, className: 'chat-class' }),
      framedName(
        h('button', {
          type: 'button',
          class: 'chat-name',
          text: person.name,
          'aria-label': t('{name}: zobacz postać', { name: person.name }),
          onClick: (event) => withButton(event.currentTarget, () => openProfile(person.name)),
        }),
        person.nameColor,
      ),
      tagAndCrest(person.guildTag, person.guildCrest),
      // The class level too, as the profile says it: the party's range is
      // of class levels.
      person.level &&
        h('span', {
          class: 'chat-level',
          text: person.classLevel ? t('poz. {level} · klasa {classLevel}', { level: person.level, classLevel: person.classLevel }) : t('poz. {level}', { level: person.level }),
        }),
      more,
    );

  // Under a member's name, on a line of its own: what it is doing and until
  // when, and, but for the character itself, whether its player is in the
  // game (../party-doing.js): „na wyprawie drużyny: Smolne Doły, wróci o
  // 13:31 · poza grą od 25 min”.
  const memberLine = (member) => {
    const now = serverNow();
    const presence = member.own ? null : presenceText(member, now);
    return h('span', { class: 'party-doing' }, h('span', { text: doingText(member, now) }), presence && h('span', { class: 'party-presence', text: presence }));
  };
  // And under it whether its copy would go with the character now (1286).
  const copyLine = (member) => member.copy && h('span', { class: `party-copy${member.copy.goes ? '' : ' party-copy--stays'}`, text: copyText(member.copy) });

  function invitesCard() {
    if (view.invites.length === 0) return null;
    return h(
      'section',
      { class: 'card', 'aria-labelledby': 'party-invites-title' },
      h('h2', { class: 'card-title', id: 'party-invites-title', text: t('Zaproszenia do przymierza') }),
      h(
        'ul',
        { class: 'friends-list' },
        view.invites.map((invite) =>
          h(
            'li',
            { class: 'friend' },
            h('p', { class: 'party-invite', text: t('{name} zaprasza. W przymierzu: {members}.', { name: invite.invitedBy, members: invite.members }) }),
            h(
              'div',
              { class: 'friend-actions' },
              button(t('Dołącz'), agreed('join', act('/api/party/accept', { partyId: invite.partyId })), 'system'),
              button(t('Odrzuć'), act('/api/party/decline', { partyId: invite.partyId }, t('Zaproszenie odrzucone.'))),
            ),
          ),
        ),
      ),
    );
  }

  function partyCard() {
    const party = view.party;
    if (!party) {
      return h(
        'section',
        { class: 'card', 'aria-labelledby': 'party-title' },
        h('h2', { class: 'card-title', id: 'party-title' }, icon('swords', { size: 22 }), t('Przymierze')),
        // The author's words (1.11.2026), but its middle sentence: the
        // leader's trips are gone since 1.12.2026. The last one is new since
        // 31.12.2026 (3983): the echoes bring nothing home.
        h('p', {
          class: 'muted',
          text: t('Przymierze może składać się z maksymalnie 3 osób. Wyruszasz, kiedy chcesz: System zapamiętuje Twoje przymierze i przywołuje echa sprzymierzeńców. Łupy z wyprawy dostaje ten, kto wyrusza.'),
        }),
      );
    }
    const own = party.members.find((member) => member.own);
    // The hand-over of the founder's role (the author, 20.11.2026: „Dodaj
    // też opcje przekazania pozycji lidera w drużynie”), as the guild's: its
    // words from data/community.json.
    const lead = state.content.community?.party?.texts;
    return h(
      'section',
      { class: 'card', 'aria-labelledby': 'party-title' },
      h('h2', { class: 'card-title', id: 'party-title' }, icon('swords', { size: 22 }), t('Przymierze ({count}/{max})', { count: party.members.length, max: party.size })),
      h(
        'ul',
        { class: 'friends-list' },
        party.members.map((member) =>
          h(
            'li',
            { class: 'friend' },
            who(member, member.leader && h('span', { class: 'party-leader', text: t('Założyciel') }), memberLine(member), copyLine(member)),
            own?.leader &&
              !member.own &&
              h(
                'div',
                { class: 'friend-actions' },
                lead &&
                  button(lead.lead, async () => {
                    if (!(await confirmAction({ title: lead.leadTitle, text: lead.leadText.replace('{name}', member.name), confirmLabel: lead.leadConfirm }))) return;
                    await act('/api/party/lead', { characterId: member.id })();
                  }),
                button(t('Usuń z przymierza'), async () => {
                  if (!(await confirmAction({ title: t('Usunąć z przymierza?'), text: t('{name} opuści przymierze.', { name: member.name }), confirmLabel: t('Usuń') }))) return;
                  await act('/api/party/kick', { characterId: member.id }, t('{name} nie jest już w przymierzu.', { name: member.name }))();
                }),
              ),
          ),
        ),
      ),
      // How it works (1286), folded under "Jak to działa?" (the author: "ten
      // taki długi tekst o Drużynie schowaj pod "Jak to działa?"") with the
      // first sentence in sight.
      howItWorks(t('Na wyprawę z przymierzem wyruszasz w Walce: wybierz miejsce i naciśnij „Wyrusz”, a „Z przymierzem” zostaw zaznaczone.'), howLines(view)),
    );
  }

  function inviteCard() {
    const party = view.party;
    const own = party?.members.find((member) => member.own);
    if (party && (!own?.leader || party.members.length >= party.size)) return null;
    const inParty = new Set(party ? party.members.map((member) => member.name) : []);
    const invited = new Set(party ? party.invited.map((one) => one.name) : []);
    // Only the friends whose class level fits with every member.
    const { from, to } = view.range;
    const ready = friends.filter(
      (friend) => !inParty.has(friend.name) && !invited.has(friend.name) && friend.level >= view.unlockLevel && friend.classLevel >= from && friend.classLevel <= to,
    );
    return h(
      'section',
      { class: 'card', 'aria-labelledby': 'party-invite-title' },
      h('h2', { class: 'card-title', id: 'party-invite-title', text: t('Zaproś do przymierza') }),
      // The author's words (1.11.2026), over the friends and the name field.
      h('p', { class: 'muted', text: t('Zaproś postaci od {level}. poziomu wzwyż. Poniżej możesz to zrobić z listy znajomych lub dodać kogokolwiek ręcznie spoza niej.', { level: view.unlockLevel }) }),
      h('p', {
        class: 'muted',
        text:
          from > to
            ? t('Teraz nikt nie dołączy: poziomy klas sprzymierzeńców za bardzo się różnią.')
            : t('Teraz dołączy postać z poziomem klasy od {from} do {to}, bo musi pasować do każdego w przymierzu.', { from, to }),
      }),
      ready.length > 0 &&
        h(
          'ul',
          { class: 'friends-list' },
          ready.map((friend) => h('li', { class: 'friend' }, who(friend), h('div', { class: 'friend-actions' }, button(t('Zaproś'), agreed('make', act('/api/party/invite', { name: friend.name })), 'system')))),
        ),
      inviteForm,
    );
  }

  function sentCard() {
    const party = view.party;
    if (!party || party.invited.length === 0) return null;
    const own = party.members.find((member) => member.own);
    return h(
      'section',
      { class: 'card', 'aria-labelledby': 'party-sent-title' },
      h('h2', { class: 'card-title', id: 'party-sent-title', text: t('Wysłane zaproszenia') }),
      h(
        'ul',
        { class: 'friends-list' },
        party.invited.map((one) =>
          h('li', { class: 'friend' }, who(one), own?.leader && h('div', { class: 'friend-actions' }, button(t('Cofnij'), act('/api/party/cancel', { characterId: one.id }, t('Zaproszenie cofnięte.'))))),
        ),
      ),
    );
  }

  function leaveCard() {
    if (!view.party) return null;
    return h(
      'div',
      { class: 'party-leave' },
      button(t('Opuść przymierze'), async () => {
        const own = view.party.members.find((member) => member.own);
        const text = own?.leader && view.party.members.length > 1 ? t('Rolę założyciela przejmie ta postać, która dołączyła najwcześniej.') : t('Wyprawa, która już trwa, skończy się jak zaczęła.');
        if (!(await confirmAction({ title: t('Opuścić przymierze?'), text, confirmLabel: t('Opuść') }))) return;
        await act('/api/party/leave')();
      }),
    );
  }

  Promise.all([call('GET', '/api/party'), call('GET', '/api/friends?peek=1').catch(() => null)])
    .then(([party, known]) => {
      friends = known?.friends ?? [];
      show(party);
    })
    .catch((error) => {
      if (!gone) fill(body, h('section', { class: 'card' }, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać przymierza.') })));
    });

  return {
    unmount() {
      gone = true;
    },
  };
}
