// The Arkanista's Żywiołak in the element it strikes with (27.12.2026). The
// author: „Żywiołak Arkanisty wygląda na ognistego a animacja jego ataku
// przypomina strzał armatką wodną (jeśli atakuje wodą czy innym żywiołem to
// powinien mieć innego sprite'a - damy radę to zrobić?)”. It strikes each time
// with the element its foe is weakest to, of fire, frost and lightning
// (combat.js), has a picture for each (art.js summonSprite) and stands from the
// start in the element of its first blow (summon-element.js); arena.js turns it
// before a blow of another.

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { firstElement } from '../src/client/summon-element.js';
import { createRng, monsterCombatant, playerCombatant, simulateFight } from '../src/engine/index.js';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';
import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const SKILL = 'elemental-summon';
const BLOWS = ['hit', 'crit', 'dodge'];
const ELEMENTS = ['fire', 'frost', 'lightning'];

// A fight of an Arkanista against foes weakest to different elements.
function fight(seed, foes = ['chochol', 'zmij', 'bronze-sentinel']) {
  const { character, equipped } = typicalCharacter('mage', 60, content);
  const own = playerCombatant({ character: { ...character, evolution: 'arcanist', skills: { [SKILL]: 20 } }, equipped, name: 'Arkanista' }, content);
  const enemies = foes.map((monsterId, index) => monsterCombatant({ monsterId, level: 60, id: `e${index}` }, content));
  return simulateFight({ allies: [{ ...own, maxHp: own.maxHp * 30, hp: own.maxHp * 30 }], enemies: enemies.map((foe) => ({ ...foe, maxHp: foe.maxHp * 30, hp: foe.maxHp * 30 })), rng: createRng(seed), content, record: true, maxActions: 120 }).events;
}

describe('the Arkanista’s Żywiołak in the element it strikes with', () => {
  let summonSprite;
  let summonTurns;
  before(async () => {
    await page.ready;
    ({ summonSprite, summonTurns } = await import('../src/client/art.js'));
  });
  const picture = (skill, figure, element) => summonSprite(skill, figure, element).getAttribute('src');

  test('it stands from the start in the element of its first blow, each time it is called', () => {
    const met = new Set();
    let calls = 0;
    for (let seed = 0; seed < 12; seed++) {
      const events = fight(`zywiolak-${seed}`);
      for (const [at, call] of events.entries()) {
        if (call.kind !== 'summon' || call.state !== 'up') continue;
        calls += 1;
        // Its blows, till it falls or goes.
        const after = events.slice(at + 1);
        const end = after.findIndex((event) => event.kind === 'summon' && ['gone', 'fell'].includes(event.state));
        const blow = (end < 0 ? after : after.slice(0, end)).find((event) => event.skill === SKILL && BLOWS.includes(event.kind));
        assert.equal(firstElement(events, call), blow?.of ?? null);
        if (!blow) continue;
        assert.ok(ELEMENTS.includes(blow.of), blow.of);
        met.add(blow.of);
      }
    }
    assert.ok(calls >= 12, `${calls} calls`);
    assert.deepEqual([...met].sort(), ELEMENTS);
  });

  test('one that falls before it strikes, and one of an older report, stands as fire', () => {
    const call = { kind: 'summon', state: 'up', target: 'a0', skill: SKILL };
    const blow = { kind: 'hit', actor: 'a0', skill: SKILL, of: 'frost' };
    assert.equal(firstElement([call, blow], call), 'frost');
    assert.equal(firstElement([call, { kind: 'summon', state: 'fell', target: 'a0', summonSkill: SKILL }, { ...call }, blow], call), null);
    assert.equal(firstElement([call, { ...blow, of: undefined }], call), null);
    assert.equal(firstElement([call, { ...blow, actor: 'a1' }], call), null);
    assert.equal(picture(SKILL, 'elemental', null), `/art/summons/${SKILL}.png`);
  });

  test('it has a picture for each element; the other summons, the Stwórca’s Żywiołak too, have one', () => {
    assert.deepEqual(ELEMENTS.map((element) => picture(SKILL, 'elemental', element)), ['', '-frost', '-lightning'].map((end) => `/art/summons/${SKILL}${end}.png`));
    assert.deepEqual(ELEMENTS.map((element) => summonTurns(SKILL, element)), [false, true, true]);
    for (const skill of content.skills.filter((one) => one.kind === 'summon' && one.id !== SKILL)) {
      const figure = skill.params.summon ?? skill.params.pack[0].summon;
      const [first, ...rest] = [null, ...ELEMENTS, 'physical', 'sacred'].map((element) => picture(skill.id, figure, element));
      assert.ok(rest.every((source) => source === first), `${skill.id}: ${rest}`);
    }
  });
});
