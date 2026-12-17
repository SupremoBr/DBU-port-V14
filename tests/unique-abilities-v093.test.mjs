import test from 'node:test';
import assert from 'node:assert/strict';
import { UNIQUE_ABILITIES_DATA } from '../module/data/unique-abilities-catalog.mjs';
import { uniqueAbilityCatalog093, uniqueAbilityOptions, uniqueAbilityUsage, uniqueCombatPassives093, uniqueSkillPassives093 } from '../module/rules/unique-abilities-v093.mjs';
import { uniquePowersMethods } from '../module/sheets/character/unique-powers.mjs';

import { computeSkillBonus } from '../module/helpers/duel.mjs';
import { progressionSkillsMethods } from '../module/sheets/character/progression-skills.mjs';

const catalog = uniqueAbilityCatalog093(UNIQUE_ABILITIES_DATA);
globalThis.CONFIG = { DBU: { uniqueAbilitiesCatalog: catalog } };
globalThis.foundry = { utils: { deepClone: structuredClone, escapeHTML: String } };

test('official Unique Abilities have summaries, costs and links alongside preserved legacy entries', () => {
  const current = Object.values(catalog).filter(row => !row.legacy);
  assert.equal(current.length, 66);
  assert.ok(current.every(row => row.effect && row.source.startsWith('https://dbu-rpg.com/unique-abilities/')));
  assert.equal(current.flatMap(row => row.advancements).filter(row => !row.legacy).length, 100);
  assert.equal(current.flatMap(row => row.restrictions).filter(row => !row.legacy).length, 16);
  assert.equal(catalog.binding.tpCost, 20);
  assert.equal(catalog.telekinesis.kpCost, '6(T)');
  assert.equal(catalog.time_freeze.kpCost, '14(bT)');
  assert.equal(catalog.mafuba.legacy, true);
  assert.equal(catalog.sealing.restrictions.find(row => row.id === 'mafuba').tpCost, -5);
  assert.ok(catalog.binding.advancements.find(row => row.id === 'galactic_donut').legacy);
  assert.ok(!uniqueAbilityOptions(catalog.binding).advancements.some(row => row.id === 'galactic_donut'));
});

test('sheet uses current costs, presents saved legacy advancements and filters locked options', () => {
  const system = {
    rulesVersion: '0.9.3', tier: 3, baseTier: 2,
    aptitudes: { kiCostUniqueTechnical: -20 },
    uniqueAbilities: [{
      abilityKey: 'binding',
      abilityType: 'Technical',
      advancements: [{ advancementId: 'galactic_donut' }],
      restrictions: [{ restrictionId: 'gentle_hold' }]
    }]
  };
  const sheet = { ...uniquePowersMethods, actor: { _getActiveAura: () => null } };
  const context = {};
  sheet._prepareUniqueData(context, system);
  const [binding] = context.characterUniques;
  assert.equal(binding.chooseType, true);
  assert.equal(binding.kpResolved, 30);
  assert.equal(binding.kpEffective, 15);
  assert.equal(binding.tpCost, 21);
  assert.equal(binding.selectedAdvancements[0].name, 'Galactic Donut');
  assert.equal(binding.selectedAdvancements[0].unavailable, true);
  assert.ok(!binding.availableAdvancements.some(option => option.id === 'binding_volley'));
  assert.equal(sheet._calcUniqueTotalTP(system), 21);
});

test('a free Unique Ability still charges for paid advancements', () => {
  const sheet = { ...uniquePowersMethods };
  const free = { abilityKey: 'binding', free: true,
    advancements: [{ advancementId: 'psychic_grip' }, { advancementId: 'energy_web', free: true }],
    restrictions: [{ restrictionId: 'gentle_hold' }] };
  assert.equal(sheet._calcUniqueTPCost(free, catalog.binding), 5);
  assert.equal(sheet._calcUniqueTotalTP({ uniqueAbilities: [free] }), 5);
  assert.equal(sheet._calcUniqueTPCost({ ...free, free: false }, catalog.binding), 20);
});

test('a manual TP adjustment is per ability and respects the minimum and free base cost', () => {
  const sheet = { ...uniquePowersMethods, actor: { _getActiveAura: () => null } };
  const binding = {
    abilityKey: 'binding', abilityType: 'Magical', tpAdjustment: -3,
    advancements: [{ advancementId: 'psychic_grip' }]
  };
  const system = { rulesVersion: '0.9.3', tier: 2, baseTier: 2, uniqueAbilities: [binding] };
  const context = {};
  sheet._prepareUniqueData(context, system);
  assert.equal(context.characterUniques[0].tpCost, 22);
  assert.equal(context.characterUniques[0].kpEffective, 20);
  assert.equal(sheet._calcUniqueTotalTP(system), 22);
  assert.equal(sheet._calcUniqueTPCost({ ...binding, tpAdjustment: 3 }, catalog.binding), 28);
  assert.equal(sheet._calcUniqueTPCost({ ...binding, tpAdjustment: -50 }, catalog.binding), 10);
  assert.equal(sheet._calcUniqueTPCost({ ...binding, free: true }, catalog.binding), 5);
});

test('Shapeshift uses base Tier for activation and recovery, and current Tier for the Diploma discount', () => {
  const system = { rulesVersion: '0.9.3', tier: 3, baseTier: 2,
    uniqueAbilities: [{ abilityKey: 'shapeshift', advancements: [] }] };
  assert.deepEqual(uniquePowersMethods._shapeshiftCosts(system), { kpActivate: 16, kpSustain: 8, kpRegain: 12 });
  system.uniqueAbilities[0].advancements.push({ advancementId: 'shapeshift_diploma' });
  assert.deepEqual(uniquePowersMethods._shapeshiftCosts(system), { kpActivate: 10, kpSustain: 5, kpRegain: 12 });
  assert.deepEqual(uniquePowersMethods._shapeshiftCosts({ ...system, rulesVersion: '0.9.2' }),
    { kpActivate: 18, kpSustain: 9, kpRegain: 18 });
});

test('the combat tracker supports encounter limits and Petrification Barrage ranks', () => {
  assert.deepEqual(uniqueAbilityUsage(catalog.fake_death, {}), { usageLimit: 'encounter', maxUses: 1 });
  assert.deepEqual(uniqueAbilityUsage(catalog.petrification, {
    advancements: [{ advancementId: 'petrification_barrage', amount: 2 }]
  }), { usageLimit: 'round', maxUses: 3 });
  assert.deepEqual(uniqueAbilityUsage(catalog.barrier, {}), { usageLimit: 'round', maxUses: 1 });
});

test('combat passives scale with Tier and recalculate when access changes', () => {
  const actor = { system: { rulesVersion: '0.9.3', uniqueAbilities: [
    { abilityKey: 'dragon_dash' }, { abilityKey: 'precognition' }, { abilityKey: 'dragon_dash' }
  ] } };
  assert.deepEqual(uniqueCombatPassives093(actor, actor.system, 3), { boostedSpeed: 3, initiative: 3 });
  actor.system.uniqueAbilities.shift();
  assert.deepEqual(uniqueCombatPassives093(actor, actor.system, 1), { boostedSpeed: 1, initiative: 1 });
  actor.system.uniqueAbilities.pop();
  assert.deepEqual(uniqueCombatPassives093(actor, actor.system, 1), { boostedSpeed: 0, initiative: 1 });
  actor.system.rulesVersion = '0.9.2';
  assert.deepEqual(uniqueCombatPassives093(actor, actor.system, 3), { boostedSpeed: 0, initiative: 0 });
});

test('Skill Bonuses and check modifiers apply separately in the sheet and together in Skill Clashes', async t => {
  const actor = { _getBuffTotal: () => 0, system: {
    rulesVersion: '0.9.3', skillMisc: { bluff: 2 }, uniqueAbilities: [
      'bluff_attack', 'down_burst', 'illusion', 'healing_hands', 'metamoran_fusion_dance', 'para_para_dance'
    ].map(abilityKey => ({ abilityKey }))
  } };
  const sheet = { ...progressionSkillsMethods, actor, _scaleDiceByTier: formula => formula };
  assert.equal(sheet._calcSkillBreakdown('bluff').total, 4);
  assert.equal(computeSkillBonus(actor, 'bluff'), 5);
  assert.equal(sheet._calcSkillBreakdown('concealment').total, 1);
  assert.equal(sheet._calcSkillBreakdown('medicine').total, 0);
  assert.equal(computeSkillBonus(actor, 'medicine'), 1);
  assert.deepEqual(uniqueSkillPassives093(actor, 'performance'), { bonus: 0, check: 1, critical: 1 });
  const content = [];
  const globals = { Roll: globalThis.Roll, ChatMessage: globalThis.ChatMessage, game: globalThis.game };
  t.after(() => Object.assign(globalThis, globals));
  globalThis.game = {};
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    async evaluate() {
      this.dice = [{ results: [{ result: 9 }] }];
      this.total = this.formula === '1d4' ? 2 : 10;
    }
  };
  globalThis.ChatMessage = { getSpeaker: () => ({}), create: async message => content.push(message.content) };
  const event = { preventDefault() {}, currentTarget: { dataset: { skill: 'performance' } } };
  await sheet._onRollSkill(event);
  assert.match(content[0], /1d10\+1/);
  assert.match(content[0], /CT 9\+.*CRIT/);
});

test('Spirit Control choices persist, gate dependent abilities and keep advancement TP separate', async () => {
  const { awakeningAbilities093, updateAwakeningAbility093 } = await import('../module/rules/awakening-abilities-v093.mjs');
  const { adventureManeuvers093 } = await import('../module/rules/adventure-maneuvers-v093.mjs');
  const { hudV2Panel } = await import('../module/automation/scripts/hud-v2-menu.js');
  const actor = {
    system: { rulesVersion: '0.9.3', tier: 3, baseTier: 2, uniqueAbilities: [], transformations: [
      { id: 1, name: 'Spirit Control', catalogKey: 'r093_spirit_control_spirit_control', active: true, gradeOrStacks: '1/3' }
    ] },
    async update(changes) { this.system.transformations = JSON.parse(JSON.stringify(changes['system.transformations'])); },
    _getActiveAura() { return null; }
  };
  const sheet = { ...uniquePowersMethods, actor };
  const view = () => awakeningAbilities093(actor.system);
  const pick = (index, value) => updateAwakeningAbility093(actor, { dataset: { awakeningId: '1', spiritSlot: String(index) }, value });
  assert.equal(view().slots.length, 1);
  await pick(0, 'forced_spirit_fission');
  assert.equal(view().abilities.length, 0);
  await pick(0, 'instant_transmission');
  assert.equal(view().abilities.length, 1);
  assert.equal(sheet._calcUniqueTotalTP(actor.system), 0);
  assert.equal(uniqueCombatPassives093(actor, actor.system, 3).impulsiveSave, 3);
  assert.ok(adventureManeuvers093(actor.system, view().abilities).some(row => row.name === 'Teleport'));
  assert.match(hudV2Panel({ tab: 'unique', actor }), /Instant Transmission/);
  const context = {};
  sheet._prepareUniqueData(context, actor.system);
  assert.equal(context.characterUniques[0].kpEffective, 12);
  actor.system.transformations[0].gradeOrStacks = '3/3';
  await pick(1, 'instant_transmission');
  assert.equal(view().abilities.length, 1);
  await pick(1, 'forced_spirit_fission');
  assert.equal(uniqueCombatPassives093(actor, actor.system, 3).wound, 2);
  assert.equal(view().slots[2].options.instant_transmission_assault, undefined);
  await updateAwakeningAbility093(actor, { dataset: { awakeningId: '1', abilityKey: 'instant_transmission', advancement: 'combat_transmitter' }, checked: true });
  await pick(2, 'instant_transmission_assault');
  assert.equal(view().abilities.length, 3);
  assert.equal(sheet._calcUniqueTotalTP(actor.system), 10);
  sheet._prepareUniqueData(context, actor.system);
  assert.equal(context.characterUniques[0].kpEffective, 6);
  actor.system.transformations[0].gradeOrStacks = '1/3';
  assert.equal(view().abilities.length, 1);
  await pick(0, 'spiritual_healing');
  assert.equal(view().abilities[0].abilityKey, 'spiritual_healing');
  assert.equal(sheet._calcUniqueTotalTP(actor.system), 0);
  assert.equal(actor.system.uniqueAbilities.length, 0);
  assert.equal(uniqueCombatPassives093(actor, actor.system, 3).impulsiveSave, undefined);
});

test('Body Swapper and Barrier Focus grant once and leave purchased abilities intact', async () => {
  const { awakeningAbilities093 } = await import('../module/rules/awakening-abilities-v093.mjs');
  const system = { rulesVersion: '0.9.3', uniqueAbilities: [{ id: 7, abilityKey: 'holstein_shock', free: false }],
    transformations: [
      { id: 1, name: 'Body Swapper', catalogKey: 'r093_body_swapper_body_swapper', active: true },
      { id: 2, name: 'Barrier Focus', catalogKey: 'r093_barrier_focus_barrier_focus', active: true }
    ] };
  assert.deepEqual(awakeningAbilities093(system).abilities.map(row => row.abilityKey), ['holstein_shock', 'barrier_bubble']);
  assert.equal(uniquePowersMethods._calcUniqueTotalTP(system), 0);
  system.transformations = [];
  assert.equal(uniquePowersMethods._calcUniqueTotalTP(system), 5);
  assert.equal(system.uniqueAbilities[0].free, false);
});

test('disabling Spirit Control restores paid costs and reactivation restores the saved choice', async () => {
  const { awakeningAbilities093 } = await import('../module/rules/awakening-abilities-v093.mjs');
  const form = { id: 1, active: true, catalogKey: 'r093_spirit_control_spirit_control',
    awakeningAbilities: { choices: ['spiritual_healing'] } };
  const system = { rulesVersion: '0.9.3', uniqueAbilities: [{ id: 5, abilityKey: 'spiritual_healing' }], transformations: [form] };
  assert.equal(uniquePowersMethods._calcUniqueTotalTP(system), 0);
  form.active = false;
  assert.equal(uniquePowersMethods._calcUniqueTotalTP(system), 10);
  assert.equal(awakeningAbilities093(system).catalog.spiritual_healing.name, 'Spiritual Healing');
  form.active = true;
  assert.equal(awakeningAbilities093(system).abilities.length, 1);
  assert.equal(uniquePowersMethods._calcUniqueTotalTP(system), 0);
});
