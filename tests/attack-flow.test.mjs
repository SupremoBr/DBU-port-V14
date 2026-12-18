import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareAttackBonuses } from '../module/automation/scripts/combat/attack/modifiers.js';
import { resolveAttackRolls } from '../module/automation/scripts/combat/attack/rolls.js';
import { checkAttackCosts } from '../module/automation/scripts/combat/attack/costs.js';

test('a manual Strike bonus stays separate from Adaptation for repeat Strikes', t => {
  globalThis.Roll = class {
    async evaluate() { assert.fail('Preparing a formula should not roll it'); }
  };
  t.after(() => { delete globalThis.Roll; });
  const bonuses = prepareAttackBonuses({
    tier: 3, baseTier: 2, adaptStrike: 2, adaptWound: 1,
    selection: { strikeExtra: '+1d6(bT)', woundExtra: '+2(T)' }
  });
  assert.equal(bonuses.manualStrikeBonus.translated, '0+(1d6)*2');
  assert.equal(bonuses.preparedStrikeBonus.translated, '0+(1d6)*2 +6');
  assert.equal(bonuses.preparedWoundBonus.translated, '0+(2)*3 +3');
});

test('a Cutting critical uses the native dice and upgrades damage only for the resolved roll', async t => {
  globalThis.Roll = class {
    static fromData(data) { return data; }
    async evaluate() { assert.fail('Native dice must not be rolled again'); }
  };
  t.after(() => { delete globalThis.Roll; });
  const die = (natural, total) => ({ total, dice: [{ faces: 10, results: [{ result: natural }] }] });
  const choice = {
    tier: 3, baseTier: 2, preExistingDimPenalty: 2,
    selection: { dimStacks: 1 }, source: { profile: 'Cutting' }
  };
  const modifiers = { chosenDamageCategory: 'Standard' };
  const rolls = await resolveAttackRolls({
    actor: { system: { rulesVersion: '0.9.3', combatTabState: { roundAttackCount: 5 } } },
    sheet: {}, choice, modifiers, bonuses: prepareAttackBonuses(choice),
    reveal: { strikeRollData: die(10, 20), woundRollData: die(5, 14), strikeCritRollData: die(3, 3) }
  });
  assert.equal(rolls.strikeTotal, 20 + 2 + 4 - 2 + 3);
  assert.equal(rolls.woundTotal, 14);
  assert.equal(rolls.chosenDamageCategory, 'Direct');
  assert.equal(modifiers.chosenDamageCategory, 'Standard');
});

test('Ki and Capacity are checked with the wager without charging during preparation', t => {
  const actor = { system: { kiPool: { value: 10 }, status: { maxCapacity: 12, capacitySpent: 2 } } };
  const choice = { tier: 2, source: { kiCost: 5 }, selection: { calledShot: true } };
  const warnings = [];
  globalThis.ui = { notifications: { warn: message => warnings.push(message) } };
  t.after(() => { delete globalThis.ui; });
  assert.equal(checkAttackCosts(actor, choice, { wager: 1 }).attackKiCost, 9);
  assert.equal(actor.system.kiPool.value, 10);
  assert.equal(actor.system.status.capacitySpent, 2);
  actor.system.status.capacitySpent++;
  assert.equal(checkAttackCosts(actor, choice, { wager: 1 }), null);
  assert.match(warnings.pop(), /Capacity insuficiente/);
  actor.system.kiPool.value = 8;
  assert.equal(checkAttackCosts(actor, choice, { wager: 0 }), null);
  assert.match(warnings.pop(), /Ki insuficiente/);
});
