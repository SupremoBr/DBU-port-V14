import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefenseCore, defenseRollBreakdown } from '../module/automation/scripts/combat/defense-core.js';
import { finishDefense } from '../module/automation/scripts/core/private-rolls.js';

test('defense dialog cancels before rolling and carries per-target adjustments through revelation', async () => {
  const { dbuResolveDefense } = createDefenseCore({ dbuPrepareSheet: async () => ({}) });
  const updates = [];
  const actor = { name: 'Player', system: {}, update: async data => updates.push(data) };
  const attack = { sealedRoll: true, damageCategory: 'Lethal' };
  const context = { deferReveal: true };
  globalThis.Dialog = { wait: async dialog => dialog.buttons.cancel.callback() };
  assert.deepEqual(await dbuResolveDefense(actor, attack, 'dodge', context), { cancelled: true });
  assert.deepEqual(updates, []);

  const fields = { bonus: '4', soak: '5', reduction: '3', category: 'direct' };
  globalThis.Dialog.wait = async (dialog, options) => {
    assert.match(dialog.content, /Do ataque \(Lethal\)/);
    assert.ok(options.classes.includes('dbua-system-dialog'));
    return dialog.buttons.apply.callback({ find: selector => ({ val: () => fields[selector.replace('#dbu-defense-', '')] }) });
  };
  globalThis.Roll = class {
    constructor(formula) {
      assert.equal(formula, '(1d10)+(4)');
      this.dice = [{ faces: 10, results: [{ result: 6 }] }];
      this.total = 10;
    }
    async evaluate() {}
    toJSON() { return {}; }
  };
  const result = await dbuResolveDefense(actor, attack, 'dodge', context);
  const outcome = finishDefense({ strikeTotal: 12, woundTotal: 15 }, result.hiddenOutcome, true);
  assert.equal(outcome.success, false);
  assert.equal(outcome.breakdown, "D10 = 6 + 4 → 10");
  assert.equal(outcome.damageDefense, 'none');
  assert.deepEqual(outcome.incomingDamage, { soak: 5, reduction: 3, category: 'direct' });
  assert.equal(attack.damageCategory, 'Lethal');
});

test('defense breakdown includes kept dice, modifiers, critical dice and the final penalty', () => {
  const main = { total: 17, dice: [{ faces: 8, results: [{ result: 2, active: false }, { result: 8 }] }] };
  const critical = { total: 10, dice: [{ faces: 10, results: [{ result: 10 }] }] };
  assert.equal(defenseRollBreakdown([main, critical], 27), 'D8 = 8 + 9 + D10 = 10 → 27');
  assert.equal(defenseRollBreakdown([main, critical], 25), 'D8 = 8 + 9 + D10 = 10 − 2 → 25');
  assert.equal(defenseRollBreakdown([], 12), '');
});
