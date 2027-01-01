// What the page of the Opiekun Grodu says in the states that come seldom (src/client/
// guild-keeper.js; GUILD_KEEPER): the last day of an egg on the day it was laid, the hour of
// the rage a hungry one comes to, the Nocna straż of a guild with only an egg and on a Sunday
// with no fight, which needs take a help with everything full, and the word of what a rage
// took, told once wherever the player is (keeper-news.js). On just enough of a page
// (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const rules = JSON.parse(readFileSync(new URL('../data/keeper.json', import.meta.url), 'utf8'));
const { texts } = rules;
const HOUR = 3600000;
const DAY = 24 * HOUR;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// The page's answer as the server makes it (keeperView in src/server/guild-keeper.js).
function view({ stage = 'adult', warning = null, night = {}, week = { state: 'before', startsAt: null, chest: null }, latest = null, over = {} } = {}) {
  const egg = stage === 'egg';
  const now = Date.now();
  const need = (one) => ({ id: one.id, name: one.name, action: one.action, cost: one.takes ? { kind: 'resource', id: 'wood', rarity: null, count: 84, have: 900, text: '84 drewna' } : null, value: 80, hours: one.hours, after: Boolean(one.after), low: false });
  return {
    guild: { name: 'Jajeczna', tag: 'JAJ' },
    now,
    canName: !egg,
    keeper: { stage, name: egg ? texts.egg : 'Jantar', look: 'Jantar', line: null, art: egg ? 'egg-07' : `jantar-${stage}`, size: [90, 118], play: 'back', mood: { id: 'well', text: texts.well, wish: null }, growth: { value: 40 }, latest, paths: [] },
    needs: rules.needs[egg ? 'egg' : 'beast'].map(need),
    warning,
    care: { left: 3, of: 5, next: null, worth: 73, hours: 4, helped: true },
    event: null,
    bonus: { whole: { gold: 0.12, xp: 0.12, work: 0.08 }, share: 1, low: false, rage: false },
    old: null,
    next: null,
    raised: [],
    kinds: 14,
    toll: null,
    helpers: [],
    foods: [],
    stages: [],
    week,
    night: { at: null, sunday: false, guards: !egg, strength: egg ? null : 90, last: null, record: null, loot: null, fame: [60, 40, 20], ranking: [], ...night },
    laboratory: 0.25,
    growth: { percent: 0, egg, left: 3, perDay: 3, gold: 4000, skills: [], gear: [] },
    texts: { ...texts, wild: rules.week.wild.name },
    ...over,
  };
}

describe('the page of the Opiekun Grodu', () => {
  const page = narratorPage();
  let mountGuildKeeper;
  let answer;
  let mounted = null;

  before(async () => {
    await page.ready;
    // The clocks of the page and of what it imports hold nobody up.
    const every = globalThis.setInterval;
    globalThis.setInterval = (run, wait, ...more) => every(run, wait, ...more).unref();
    globalThis.window.devicePixelRatio = 2;
    globalThis.window.removeEventListener = () => {};
    globalThis.HTMLElement ??= globalThis.Node;
    globalThis.SVGElement ??= class {};
    globalThis.fetch = async () => new Response(JSON.stringify(answer), { status: 200 });
    page.state.character = { id: 1, name: 'Liderka', level: 40, gold: 1000, tutorial: null };
    ({ mountGuildKeeper } = await import('../src/client/guild-keeper.js'));
  });

  // The page as it stands with an answer: its words, and the boxes of what happens.
  async function shown(next) {
    mounted?.unmount();
    answer = next;
    const container = globalThis.document.createElement('div');
    globalThis.document.body.append(container);
    mounted = mountGuildKeeper(container);
    await settled();
    const words = (name) => container.find((node) => node.classList.contains(name)).map((node) => node.textContent);
    // The needs that take no help now, by what their rings say.
    const closed = container.find((node) => node.classList.contains('keeper-need-button') && typeof node.getAttribute('disabled') === 'string').map((node) => node.find((one) => one.classList.contains('keeper-need-action'))[0].textContent);
    return { bonus: words('keeper-bonus'), events: words('keeper-event'), watch: words('keeper-watch'), care: words('keeper-care'), closed };
  }

  test('an egg names its last day, and a week from now where that has the name of today', async () => {
    const now = Date.now();
    const egg = (latest) => view({ stage: 'egg', latest });
    const named = texts.days[(new Date(now + 3 * DAY).getDay() + 6) % 7];
    assert.deepEqual((await shown(egg(now + 3 * DAY))).bonus, [filled(texts.eggHatches, { day: named })]);
    assert.deepEqual((await shown(egg(now + 7 * DAY))).bonus, [filled(texts.eggHatches, { day: texts.inWeek })]);
    assert.deepEqual((await shown(egg(now + 60000))).bonus, [filled(texts.eggHatches, { day: texts.days[(new Date(now + 60000).getDay() + 6) % 7] })]);
  });

  test('a hungry one says when it rages, with its bowl at hand', async () => {
    const warning = filled(texts.hungry, { day: 'jutro', hour: '13:40' });
    const { events } = await shown(view({ warning }));
    assert.equal(events.length, 1);
    assert.ok(events[0].startsWith(warning) && events[0].endsWith('Nakarm'), events[0]);
    assert.deepEqual((await shown(view())).events, []);
  });

  test('the Nocna straż promises nothing that will not come', async () => {
    const last = { at: 1, waves: 12, text: '12 fal', record: false, recent: true };
    const at = Date.now() + HOUR;
    const watch = async (more) => (await shown(view(more))).watch[0];
    assert.ok((await watch({ night: { at, last } })).includes(filled(texts.nightLast, { waves: '12 fal' })));
    // One in a rage guards nothing; an egg neither rages nor guards.
    assert.ok((await watch({ night: { at, guards: false } })).includes(texts.nightRage));
    const egg = await watch({ stage: 'egg', latest: at, night: { at, guards: false, last: { ...last, recent: false } } });
    assert.equal(egg, `${texts.night}${filled(texts.nightBefore, { waves: '12 fal' })}`);
    assert.equal(await watch({ stage: 'egg', latest: at, night: { at, guards: false } }), undefined, 'nobody has stood yet');
    // On a Sunday the fight, while it is to come, and no word of one for a guild without it.
    const side = (name) => ({ name, guild: 'Jajeczna', tag: 'JAJ', wild: false, won: 2, art: 'jantar-adult', size: [152, 122], play: 'back', move: { fx: 'amber', tones: [] } });
    const on = { state: 'on', endsAt: at, own: side('Jantar'), other: side('Olm'), duels: { left: 0, next: null }, chest: null };
    assert.ok((await watch({ night: { sunday: true }, week: on })).includes(texts.nightSunday));
    for (const week of [undefined, { ...on, state: 'after', won: true }]) assert.ok(!(await watch({ night: { sunday: true }, week })).includes(texts.nightSunday));
  });

  // A player with two characters in a guild, 1.01.2027: the first had filled everything.
  test('with everything full only whoever has not helped in the last day may help, and reads that it counts', async () => {
    const left = filled(texts.care, { left: 3 });
    const of = (stage, { values = {}, ...care }) => {
      const answer = view({ stage, latest: Date.now() + DAY });
      return shown({ ...answer, needs: answer.needs.map((need) => ({ ...need, value: values[need.id] ?? 100 })), care: { ...answer.care, ...care } });
    };
    const actions = (stage) => rules.needs[stage].map((need) => need.action);
    // The bowl opens its window anyway, and there says it is full.
    const beast = actions('beast').filter((action) => action !== 'Nakarm');
    for (const [stage, closed] of [['egg', actions('egg')], ['young', beast]]) {
      const helped = await of(stage, { helped: true });
      assert.deepEqual([helped.closed, helped.care], [closed, [left]]);
      const fresh = await of(stage, { helped: false });
      assert.deepEqual([fresh.closed, fresh.care], [[], [`${left}${texts.careCounts}`]]);
    }
    // With something lacking there is no need to say so, and the full ones take the help as well.
    const some = await of('young', { helped: false, values: { play: 60 } });
    assert.deepEqual([some.closed, some.care], [[], [left]]);
    assert.deepEqual((await of('young', { helped: true, values: { play: 60 } })).closed, ['Umyj', 'Ulecz']);
    // No help left: nothing is open, and nothing is promised.
    const none = await of('egg', { helped: false, left: 0, next: Date.now() + HOUR });
    assert.deepEqual(none.closed, actions('egg'));
    assert.ok(!none.care[0].includes(texts.careCounts));
    // Nor while it is away.
    const away = view({ stage: 'young' });
    const gone = await shown({ ...away, needs: away.needs.map((need) => ({ ...need, value: 100 })), care: { ...away.care, helped: false }, event: { id: 'runaway', away: true, text: 'Nie ma go.', action: null } });
    assert.deepEqual([gone.closed, gone.care], [actions('beast'), [left]]);
  });

  test('its hunger and what a rage took are told once each, wherever the player is', async () => {
    const { offerKeeperNews } = await import('../src/client/keeper-news.js');
    const { toastBox, state } = page;
    const hungry = { mark: 'hungry:2027-01-11', text: filled(texts.hungryTold, { day: 'jutro', hour: '13:40' }) };
    const toll = { mark: 'toll:1000', text: filled(texts.tollTold, { amounts: '5000 złota' }) };
    const offered = () => {
      toastBox.textContent = '';
      toastBox.hidden = true;
      offerKeeperNews();
      return toastBox.textContent;
    };
    assert.equal(offered(), '');
    state.keeperNews = [hungry, toll];
    assert.deepEqual([offered(), offered(), offered()], [hungry.text, toll.text, ''], 'one at a time, none twice');
    state.keeperNews = [{ ...hungry, mark: 'hungry:2027-01-12' }, { ...toll, mark: 'toll:2000' }];
    assert.deepEqual([offered(), offered()], [hungry.text, toll.text], 'the next ones again');
    // Not over a message on the screen.
    state.keeperNews = [{ ...toll, mark: 'toll:3000' }];
    toastBox.textContent = 'Inna wiadomość';
    toastBox.hidden = false;
    offerKeeperNews();
    assert.equal(toastBox.textContent, 'Inna wiadomość');
  });
});
