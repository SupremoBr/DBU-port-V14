import test from 'node:test';
import assert from 'node:assert/strict';
import { registerConfig } from '../module/helpers/config.mjs';
import { mergeQualityCatalog } from '../module/data/equipment-qualities.mjs';
import { APPAREL_QUALITIES_CATALOG } from '../module/data/apparel-qualities-catalog.mjs';
import { WEAPON_QUALITIES_CATALOG } from '../module/data/weapon-qualities-catalog.mjs';
import { equipmentMethods } from '../module/sheets/character/equipment.mjs';
import { applyEquipmentQualityBonuses } from '../module/equipment-automation/qualities.mjs';
import { parryingArmorBonus093 } from '../module/helpers/weapon-state.mjs';

globalThis.CONFIG = {};
registerConfig();
const { DBU } = CONFIG;
DBU.apparelQualities = mergeQualityCatalog(DBU.apparelQualities, APPAREL_QUALITIES_CATALOG, true);
DBU.weaponQualities = mergeQualityCatalog(DBU.weaponQualities, WEAPON_QUALITIES_CATALOG, false);

test('equipment card offers current compatible qualities and preserves legacy entries', () => {
  const sheet = { ...equipmentMethods, actor: { system: { rulesVersion: '0.9.3' } } };
  const item = { system: { equipmentType: 'weapon', weaponType: 'physical', weaponCategory: 'bludgeoning',
    craftsmanshipGrade: 5, qualities: [{ qualityKey: 'hidden', slotsUsed: 1 }] } };
  const available = () => {
    sheet._enrichItemQualities(item);
    return [...item.availableStandard, ...item.availableSpecial].map(q => q.id);
  };
  let ids = available();
  assert.ok(ids.includes('concealed'));
  assert.ok(!ids.includes('staggering'));
  assert.equal(item.grantedQuality.id, 'staggering');
  assert.ok(!ids.includes('barrage_weapon'));
  assert.equal(item.qualitiesEnriched[0].catalogName, 'Hidden');

  item.system.qualities.push({ qualityKey: 'throwing_weapon', slotsUsed: 1 });
  ids = available();
  for (const id of ['barrage_weapon', 'boomerang', 'multi_storage']) assert.ok(ids.includes(id));
  item.system.qualities.push({ qualityKey: 'boomerang', slotsUsed: 1 });
  assert.ok(!available().includes('multi_storage'));

  item.system.weaponType = 'energy';
  item.system.weaponCategory = 'efficient';
  item.system.qualities.length = 0;
  ids = available();
  assert.ok(!ids.includes('durable'));
  assert.ok(ids.includes('elemental_blade'));

  item.system.equipmentType = 'apparel';
  item.system.apparelCategory = 'armor';
  ids = available();
  for (const id of ['beautiful_attire', 'parrying_armor', 'spiked', 'terrifying_design', 'weather_resistant']) assert.ok(ids.includes(id));
  assert.ok(!ids.includes('unbreakable'));
  assert.ok(!ids.includes('environmental_protection'));

  sheet.actor.system.rulesVersion = '0.9.2';
  assert.ok(!available().includes('beautiful_attire'));
});

test('apparel bonuses honor equipment, prerequisites and Parry weapon state', () => {
  const system = { rulesVersion: '0.9.3', level: 1, attributes: { pe: { score: 4 } },
    equipmentFlags: {}, aptitudes: {}, skills: { intimidation: { rank: 2 } },
    wornApparelSlots: { topLayer: 'armor' } };
  const armor = { id: 'armor', type: 'equipment', system: { equipmentType: 'apparel', apparelCategory: 'armor',
    breakValueCurrent: 3, qualities: [
      { qualityKey: 'beautiful_attire', config: { skillId: 'persuasion' } },
      { qualityKey: 'terrifying_design' },
      { qualityKey: 'parrying_armor' },
      { qualityKey: 'combat_ready' }
    ] } };
  const actor = { system, items: [armor], _calcApparelBonus: () => 3 };
  applyEquipmentQualityBonuses(actor, system, 1, 1);
  assert.deepEqual(system.equipmentFlags.skillBonuses, { persuasion: 2, intimidation: 2 });
  assert.deepEqual(system.aptitudes, { strikeBuffTotal: 2, dodgeBuffTotal: 2 });
  assert.equal(parryingArmorBonus093(actor), 2);

  const weapon = { type: 'equipment', system: { equipmentType: 'weapon', worn: true, weaponLPDamage: 0 } };
  actor.items.push(weapon);
  assert.equal(parryingArmorBonus093(actor), 0);

  weapon.system.weaponLPDamage = 32;
  assert.equal(parryingArmorBonus093(actor), 0);

  weapon.system.worn = false;
  system.attributes.pe.score = 3;
  system.skills.intimidation.rank = 1;
  applyEquipmentQualityBonuses(actor, system, 1, 1);
  assert.deepEqual(system.equipmentFlags.skillBonuses, {});
  assert.equal(parryingArmorBonus093(actor), 2);

  armor.system.breakValueCurrent = 0;
  applyEquipmentQualityBonuses(actor, system, 1, 1);
  assert.equal(parryingArmorBonus093(actor), 0);
});
