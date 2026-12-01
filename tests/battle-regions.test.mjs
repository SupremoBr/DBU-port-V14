import test from 'node:test';
import assert from 'node:assert/strict';
import { applyRegionCombatStats, actorRegionContext, regionContext, weatherBotchThreshold } from '../module/rules/region-environment-v093.mjs';
import { applyRegionRound, applyRegionTurn, currentRegionEffects } from '../module/rules/region-environment-foundry.mjs';

const region = (id, rules) => ({ id, name: id, getFlag: () => rules });
const makeToken = (regions, inside = new Set(regions)) => ({
  parent: { regions }, testInsideRegion: doc => inside.has(doc)
});

test('regions use core containment, highest weather tier, and independent environment', () => {
  const tornado = region('tornado', { weather: 'tornado', tier: 2, changedAt: 2 });
  const heat = region('heat', { weather: 'hot', tier: 3, changedAt: 1 });
  const bog = region('bog', { environment: 'bog', hardness: 1, changedAt: 3 });
  const space = region('space', { environment: 'localSpace', changedAt: 4 });
  const inside = new Set([tornado, heat, bog]);
  const token = makeToken([tornado, heat, bog, space], inside);
  assert.equal(regionContext(token).weather, 'hot');
  assert.equal(regionContext(token).environment, 'bog');
  assert.equal(regionContext(token).hardness, 1);
  inside.delete(heat);
  assert.equal(regionContext(token).effectiveTier, 2);
  const system = { skills: { survival: { rank: 2 } }, wornApparelSlots: { topLayer: 'coat' } };
  const coat = { system: { equipmentType: 'apparel', qualities: [
    { qualityKey: 'weather_resistant', config: { weatherType: 'tornado' }, slotsUsed: 1 }
  ] } };
  assert.equal(regionContext(token, system, new Map([['coat', coat]])).effectiveTier, 1);
  inside.add(space);
  assert.equal(regionContext(token).effectiveTier, 0);
  assert.equal(regionContext(token).highRank, 3);
});

test('Tornado and Bog modify derived movement, defense, Haste and combat rolls', () => {
  const system = {
    baseTier: 2, status: { normalSpeed: 12, boostedSpeed: 16 },
    aptitudes: { defenseValue: 9, haste: 3, strikeBuffTotal: 4 }
  };
  applyRegionCombatStats(system, { weather: 'tornado', effectiveTier: 2, environment: 'bog' });
  assert.deepEqual(system.status, { normalSpeed: 2, boostedSpeed: 4 });
  assert.equal(system.aptitudes.defenseValue, 5);
  assert.equal(system.aptitudes.haste, 1);
  assert.equal(system.aptitudes.strikeBuffTotal, 2);
  assert.equal(weatherBotchThreshold({ _battleRegion: { weather: 'vile', effectiveTier: 3 } }), 6);
});

test('linked copies are never mistaken for the same synthetic token', t => {
  const tornado = region('tornado', { weather: 'tornado', tier: 1 });
  const token = { ...makeToken([tornado]), actorId: 'linked', actorLink: true };
  const system = { rulesVersion: '0.9.3' };
  const scene = { tokens: [token] };
  t.mock.method(console, 'error', assert.fail);
  globalThis.canvas = { scene };
  t.after(() => delete globalThis.canvas);
  assert.equal(actorRegionContext({ id: 'linked' }, system).weather, 'tornado');
  scene.tokens.push({ ...token, id: 'second', testInsideRegion: () => false });
  assert.equal(actorRegionContext({ id: 'linked' }, system).weather, undefined);
  assert.equal(actorRegionContext({ token }, system).weather, 'tornado');
});

test('weather and terrain effects update once and expire on the correct turn or round', async t => {
  const flags = {};
  const storm = region('storm', { weather: 'storm', tier: 3 });
  const lava = region('lava', { environment: 'lava' });
  const inside = new Set([storm, lava]);
  const token = makeToken([storm, lava], inside);
  const actor = {
    type: 'character', system: { rulesVersion: '0.9.3', baseTier: 2, lifePoints: { value: 60 }, conditions: [] },
    getFlag: (_scope, key) => flags[key],
    async update(changes) {
      for (const [key, value] of Object.entries(changes)) {
        if (key.startsWith('flags.')) flags[key.split('.').at(-1)] = value;
        if (key === 'system.lifePoints.value') this.system.lifePoints.value = value;
      }
      return this;
    }
  };
  const combatant = { id: 'c', actor, token };
  const combat = { id: 'combat', round: 1, combatants: [combatant] };
  globalThis.game = { combat };
  globalThis.Roll = class { async evaluate() { return this; } total = 3; };
  const messages = [];
  globalThis.ChatMessage = { getSpeaker: () => ({}), create: async message => messages.push(message) };
  globalThis.foundry = { utils: { escapeHTML: String } };
  t.after(() => ['game', 'Roll', 'ChatMessage', 'foundry'].forEach(key => delete globalThis[key]));

  await applyRegionRound(combat, combatant);
  await applyRegionRound(combat, combatant);
  assert.equal(actor.system.lifePoints.value, 42);
  assert.equal(currentRegionEffects(actor).lightningImpediment, true);
  await applyRegionTurn(combat, combatant, 'start', { round: 1, turn: 0 });
  await applyRegionTurn(combat, combatant, 'end', { round: 1, turn: 0 });
  await applyRegionTurn(combat, combatant, 'end', { round: 1, turn: 0 });
  assert.equal(actor.system.lifePoints.value, 34);
  assert.equal(currentRegionEffects(actor).temporaryBroken, 1);
  combat.round = 2;
  inside.clear();
  assert.equal(currentRegionEffects(actor).lightningImpediment, false);
  await applyRegionTurn(combat, combatant, 'start', { round: 2, turn: 0 });
  assert.equal(currentRegionEffects(actor).temporaryBroken, 0);
  assert.equal(messages.length, 3);
});
