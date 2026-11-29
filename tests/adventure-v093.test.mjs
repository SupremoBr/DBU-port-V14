import test from 'node:test';
import assert from 'node:assert/strict';
import { hungerEffects093, applyHunger093, craftingCost093 } from '../module/rules/adventure-v093.mjs';
import { bindAdventureActivities } from '../module/sheets/character/adventure.mjs';

test('Hunger applies the listed Surgency, Soak and combat penalties', () => {
  assert.deepEqual([0, 1, 2, 3].map(stage => hungerEffects093(stage, 2, 11)), [
    { penalty: 0, surgency: 11 }, { penalty: 0, surgency: 5 },
    { penalty: 2, surgency: 2 }, { penalty: 6, surgency: 0 }
  ]);
  const system = { rulesVersion: '0.9.3', hungerStage: 2, aptitudes: { strikeBuffTotal: 4 },
    status: { surgency: 11, soak: 7, powerSurgeKi: 23, healingSurge: '2d10+11' } };
  applyHunger093(system, 2);
  assert.deepEqual(system.aptitudes, { strikeBuffTotal: 2, dodgeBuffTotal: -2, woundBuffTotal: -2 });
  assert.deepEqual(system.status, { surgency: 2, soak: 5, powerSurgeKi: 14, healingSurge: '2d10+11-9' });
});

test('Create uses its type, difficulty and tags to calculate time and materials', () => {
  assert.deepEqual(craftingCost093('jacket', 26), { time: '5 dias', scrap: 12, ingredients: 0 });
  assert.deepEqual(craftingCost093('basic', 14, { tech: true }), { time: '8 horas', scrap: 3, ingredients: 0 });
  assert.deepEqual(craftingCost093('basic', 10, { food: true }), { time: '8 horas', scrap: 0, ingredients: 1 });
  assert.deepEqual(craftingCost093('weapon', 18), { time: '1 dia', scrap: 0, ingredients: 0 });
  assert.equal(craftingCost093('apparel', 17), null);
});

test('Cook uses rarity for DC and sums different portions in the sheet skill roll', async () => {
  const checks = [], handlers = new Map(), updates = [];
  const actor = { uuid: 'Actor.a', system: { rulesVersion: '0.9.3' }, update: async data => updates.push(data) };
  const sheet = { actor, isEditable: true, _onRollSkill: async event => checks.push(event) };
  globalThis.game = {};
  globalThis.foundry = { utils: { escapeHTML: String } };
  globalThis.Dialog = { wait: async dialog => {
    const inputs = { '#portions-1': '3', '#portions-2': '1', '#portions-3': '0', '#rarity': '2' };
    return dialog.buttons.apply.callback({ find: key => ({ val: () => inputs[key], prop: () => key === '#kitchen' }) });
  } };
  bindAdventureActivities(sheet, { on: (_, selector, listener) => handlers.set(selector, listener) });
  await handlers.get('[data-adventure-activity]')({ preventDefault() {}, currentTarget: { dataset: { adventureActivity: 'cook' } } });
  assert.equal(checks[0].currentTarget.dataset.skill, 'cooking');
  assert.equal(checks[0].activityCheck.target, 18);
  assert.match(checks[0].activityCheck.detail, /5 ingrediente/);
  await handlers.get('[data-adventure-hunger]')({ currentTarget: { value: '2' } });
  assert.deepEqual(updates, [{ 'system.hungerStage': 2 }]);
});
