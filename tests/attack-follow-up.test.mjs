import test from 'node:test';
import assert from 'node:assert/strict';
import {
  attackConditionUpdate, attackFollowUps, effectiveCondition, conditionTurnExpiry, expireAttackConditions
} from '../module/rules/attack-conditions-v093.mjs';
import { crossedHealthThresholds093 } from '../module/rules/health-thresholds-v093.mjs';

const hit = { hit: true, damaged: true, crossed: false };
const attack = (profile, extra = {}) => ({ profileRules093: true, profile, ...extra });

test('elemental conditions require a Health Threshold and apply without a clash', () => {
  assert.deepEqual(attackFollowUps(attack('Elemental (Fire)'), hit), []);
  for (const [element, condition] of Object.entries({
    Fire: 'broken', Ice: 'slowed', Lightning: 'impediment', Poison: 'poisoned', Water: 'prone'
  })) {
    const result = attackFollowUps(attack(`Elemental (${element})`), { ...hit, crossed: true });
    assert.deepEqual(result, [{ id: 'elemental', condition, duration: element === 'Water' ? null : 'attackerEnd' }]);
  }
  const system = { lifePoints: { value: 30 }, thresholds: { bruised: { value: 25 }, injured: { value: 15 } } };
  assert.deepEqual(crossedHealthThresholds093(system, 14).map(([id]) => id), ['bruised', 'injured']);
  assert.deepEqual(crossedHealthThresholds093({ ...system, _minionThresholdsNA: true }, 24), []);
});

test('Launching and Plantlife require damage while Earth requires crossing a threshold', () => {
  for (const profile of ['Launching', 'Elemental (Plantlife)', 'Elemental (Earth)']) {
    assert.deepEqual(attackFollowUps(attack(profile), { ...hit, damaged: false }), []);
  }
  assert.deepEqual(attackFollowUps(attack('Launching', {
    strikeCritical: true, followUpAdvantages: [{ name: 'Forceful Launch', ranks: 2 }, { name: 'Precise Strike', ranks: 1 }]
  }), hit), [{ id: 'knockback', clash: true, optional: true, bonus: 2, collisionMultiplier: 2, criticalDistance: true }]);
  assert.deepEqual(attackFollowUps(attack('Elemental (Plantlife)'), hit), [
    { id: 'stagger', condition: 'staggered', clash: true, duration: 'defenderEndCurrent', bonus: 0 }
  ]);
  assert.deepEqual(attackFollowUps(attack('Elemental (Earth)'), { ...hit, crossed: true }), [
    { id: 'weapon', condition: 'prone', clash: true }
  ]);
});

test('signature conditions use their own duration and do not apply a second time to a conditioned target', () => {
  const technique = attack('Simple', { followUpAdvantages: [{ name: 'Condition', notes: 'Poisoned', ranks: 1 }] });
  assert.deepEqual(attackFollowUps(technique, hit), [{ id: 'condition', condition: 'poisoned', duration: 'defenderEnd' }]);
  assert.deepEqual(attackFollowUps(technique, { ...hit, alreadyConditioned: true }), []);
  const penetration = attack('Simple', { followUpAdvantages: [{ name: 'Penetration', ranks: 2 }] });
  assert.deepEqual(attackFollowUps(penetration, { ...hit, damaged: false }), [
    { id: 'penetration', condition: 'broken', stacks: 2, duration: 'attackerStart' }
  ]);
});

test('temporary stacks respect the cap and expire independently of manual conditions', () => {
  const combat = { id: 'encounter', round: 3, turn: 1, turns: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
  const exactEnd = conditionTurnExpiry(combat, 'b', 'end', true);
  assert.equal(exactEnd.round, 3);
  assert.equal(conditionTurnExpiry(combat, 'c', 'end').round, 3);
  const next = conditionTurnExpiry(combat, 'b', 'end');
  assert.equal(next.round, 4);

  const system = { conditions: [{ id: 'broken', active: true, stacks: 1 }] };
  const source = { id: 'firstAttack', ...next };
  system.conditions = attackConditionUpdate(system, 'broken', source, 3);
  assert.equal(effectiveCondition(system, 'broken').stacks, 3);
  assert.equal(attackConditionUpdate(system, 'broken', source), null);
  assert.equal(attackConditionUpdate(system, 'broken', { ...source, id: 'anotherAttack' }), null);
  assert.equal(expireAttackConditions(system.conditions, combat.id, { combatantId: 'b', round: 3 }, {}, false), null);
  system.conditions = expireAttackConditions(system.conditions, combat.id, { combatantId: 'b', round: 4 }, {}, false);
  assert.equal(effectiveCondition(system, 'broken').stacks, 1);
  assert.equal(effectiveCondition(system, 'broken').active, true);
});

test('GM-owned attack cards authorize each actor and share one Launching roll across targets', async () => {
  const { initializeAttackFollowUps, prepareAttackFollowUp, recordAttackFollowUp } =
    await import('../module/automation/scripts/combat/attack-follow-up.js');
  const gm = { id: 'gm', isGM: true, active: true };
  const players = ['source', 'first', 'second'].map(id => ({ id }));
  const users = [gm, ...players];
  users.get = id => users.find(user => user.id === id);
  const actors = new Map(players.map(player => [player.id, {
    id: player.id, name: player.id,
    system: { lifePoints: { value: 30 }, thresholds: {}, status: { might: 6, mightForClashes: 8 } },
    testUserPermission: user => user.id === player.id,
    sheet: {
      _resolveExtraDice: () => '', _applyTopCount: () => '',
      _buildFormula: (_top, _greater, modifier) => `1d10+${modifier}`
    }
  }]));
  const messages = [];
  messages.get = id => messages.find(message => message.id === id);
  let request;
  globalThis.Hooks = { on(event, fn) { if (event === 'createChatMessage') request = fn; } };
  globalThis.foundry = { utils: { deepClone: structuredClone } };
  globalThis.game = { user: gm, users, actors, messages };
  const scores = [8, 8, 4];
  const dice = [];
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    async evaluate() {
      const result = scores.shift();
      this.dice = [{ faces: 10, results: [{ result }] }];
      this.total = Number(this.formula.split('+')[1]) + result;
      dice.push(this.total);
    }
  };
  globalThis.ChatMessage = {
    getSpeaker() { return {}; },
    async create({ flags }) {
      const message = {
        id: String(messages.length), author: gm,
        getFlag: (scope, key) => flags[scope]?.[key],
        async setFlag(scope, key, data) { flags[scope][key] = structuredClone(data); }
      };
      messages.push(message);
      return message;
    }
  };
  initializeAttackFollowUps();
  const common = attack('Launching', { attackerId: 'source', messageId: 'root', attackName: 'Launching' });
  for (const id of ['first', 'second']) {
    const target = actors.get(id);
    await recordAttackFollowUp(target, prepareAttackFollowUp(target, common), 5);
  }
  assert.equal(messages.length, 2);
  const press = (message, role, userId) => request({
    whisper: [gm.id], delete() {},
    getFlag: () => ({ channel: 'attackFollowUp', target: gm.id,
      packet: { messageId: message.id, effectId: 'knockback', role } })
  }, {}, userId);
  await press(messages[0], 'attacker', 'first');
  await press(messages[0], 'defender', 'first');
  assert.deepEqual(dice, []);
  await press(messages[0], 'attacker', 'source');
  await press(messages[1], 'attacker', 'source');
  assert.deepEqual(dice, [16]);
  await press(messages[0], 'defender', 'first');
  await press(messages[1], 'defender', 'second');
  await press(messages[1], 'defender', 'second');
  const resolve = message => message.getFlag('DBU-MRR-OLD', 'attackFollowUp').effects[0];
  assert.equal(resolve(messages[0]).result, 'defended');
  assert.equal(resolve(messages[1]).result, 'knockback');
  assert.equal(resolve(messages[1]).distance, 6);
  assert.deepEqual(dice, [16, 16, 12]);
});
