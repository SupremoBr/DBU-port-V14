import test from 'node:test';
import assert from 'node:assert/strict';
import { equipmentCraftDC } from '../module/sheets/character/equipment.mjs';
import { registerConfig } from '../module/helpers/config.mjs';
import { BASIC_ITEMS_CATALOG } from '../module/data/basic-items-catalog.mjs';

test('equipment displays its Craft DC and does not guess a number for variable or custom items', () => {
  globalThis.CONFIG = {};
  registerConfig();
  CONFIG.DBU.basicItemsCatalog = BASIC_ITEMS_CATALOG;
  const dc = (equipmentType, fields, name) => equipmentCraftDC({ name, system: { equipmentType, ...fields } });
  assert.equal(dc('weapon', { craftsmanshipGrade: 3 }), 'Expert (18)');
  assert.equal(dc('apparel', { craftsmanshipGrade: 1, apparelCategory: 'standard_clothing' }), 'Novice (6)');
  assert.equal(dc('apparel', { craftsmanshipGrade: 5, apparelCategory: 'armor' }), 'Grandmaster (26)');
  assert.equal(dc('accessory', { accessoryKey: 'scouter' }, 'Renamed Scouter'), 'Qualified (14)');
  assert.equal(dc('accessory', {}, 'Scouter'), 'Qualified (14)');
  assert.equal(dc('accessory', { accessoryKey: 'potara_earring' }), 'N/A');
  assert.equal(dc('basicItem', { basicItemKey: 'communicator' }), 'Apprentice (10)');
  assert.equal(dc('basicItem', { basicItemKey: 'bomb' }), 'Variable');
  assert.equal(dc('basicItem', {}), 'Não definido');
});
