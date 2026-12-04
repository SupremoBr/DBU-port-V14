import test from 'node:test';
import assert from 'node:assert/strict';
import { uniquePowersMethods } from '../module/sheets/character/unique-powers.mjs';
import { techniquesMethods } from '../module/sheets/character/techniques.mjs';
import { transformationStateMethods } from '../module/sheets/character/transformation-state.mjs';

const click = dataset => ({ preventDefault() {}, currentTarget: { dataset, closest: () => null } });

test('confirmation removes the chosen ID after reordering and keeps edits to other cards', async () => {
  globalThis.CONFIG = { DBU: {} };
  const cases = [
    ['uniqueAbilities', uniquePowersMethods._onDeleteUnique, { uniqueIndex: '0' }],
    ['signatureTechniques', techniquesMethods._onDeleteTechnique, { techniqueId: '1' }],
    ['transformations', transformationStateMethods._onDeleteTransformation, { transIndex: '0' }]
  ];
  for (const [field, remove, dataset] of cases) {
    const existing = [{ id: 1, name: 'Remove', abilityKey: 'test' }, { id: 2, name: 'Keep', value: 0 }];
    let confirm, initialName, updates;
    const actor = { system: { [field]: existing }, update: async changes => { updates = changes; } };
    const sheet = { actor, _confirmDelete: (_kind, name) => {
      initialName = name;
      return new Promise(resolve => { confirm = resolve; });
    } };
    const pending = remove.call(sheet, click(dataset));
    assert.equal(initialName, field === 'uniqueAbilities' ? 'test' : 'Remove');
    const updated = [{ id: 3, name: 'New' }, { ...existing[1], value: 7 }, existing[0]];
    actor.system[field] = updated;
    confirm(true);
    await pending;
    assert.deepEqual(updates[`system.${field}`], updated.slice(0, 2), field);
  }
});

test('two confirmations on the same actor preserve both deletions', async () => {
  const confirms = [];
  const actor = { system: { uniqueAbilities: [{ id: 1 }, { id: 2 }, { id: 3 }] },
    async update(changes) {
      await Promise.resolve();
      this.system.uniqueAbilities = changes['system.uniqueAbilities'];
    } };
  const sheet = { actor, _confirmDelete: () => new Promise(resolve => confirms.push(resolve)) };
  const remove = uniquePowersMethods._onDeleteUnique;
  const first = remove.call(sheet, click({ uniqueIndex: '0' }));
  const second = remove.call(sheet, click({ uniqueIndex: '1' }));
  for (const confirm of confirms) confirm(true);
  await Promise.all([first, second]);
  assert.deepEqual(actor.system.uniqueAbilities, [{ id: 3 }]);
});
