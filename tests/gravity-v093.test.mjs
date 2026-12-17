import test from 'node:test';
import assert from 'node:assert/strict';
import { actorGravity, gravityEffects, sceneGravity, onProne } from '../module/rules/gravity-v093.mjs';
import { applyRegionCombatStats, regionContext } from '../module/rules/region-environment-v093.mjs';
import { applyRegionTurn } from '../module/rules/region-environment-foundry.mjs';
import { computeSkillBonus } from '../module/helpers/duel.mjs';
import { progressionSkillsMethods } from '../module/sheets/character/progression-skills.mjs';
import { hudV2Panel } from '../module/automation/scripts/hud-v2-menu.js';

const character = () => ({ rulesVersion: '0.9.3', baseTier: 2, tier: 4, gravityAcclimatization: 1 });
test('manual and linked scenes use GI only for present actors and follow planet edits', t => {
  const planet = { type: 'planet', system: { size: 6, abnormalGravity: 1 } };
  globalThis.game = { actors: new Map([['p', planet]]) };
  const scene = { getFlag: () => ({ planetId: 'p', cached: 3 }), tokens: [{ actorLink: true, actorId: 'a' }] };
  globalThis.canvas = { scene };
  t.after(() => { delete globalThis.game; delete globalThis.canvas; });
  assert.equal(actorGravity({ id: 'a' }, character()).effective, 2);
  assert.equal(actorGravity({ id: 'b' }, character()).effective, 0);
  planet.system.abnormalGravity++;
  assert.equal(sceneGravity(scene), 4);
  game.actors.clear();
  assert.equal(sceneGravity(scene), 3);
  canvas.scene = { getFlag: () => ({ manual: 6 }) };
  assert.equal(actorGravity({ id: 'a' }, character()).effective, 0);
  assert.equal(actorGravity({ token: { parent: canvas.scene } }, character()).effective, 5);
  assert.equal(sceneGravity({}), 0);
});

test('acclimatization combines active forms and transcended enhancements, respecting immunity', () => {
  const system = { ...character(), transformations: [
    { active: true, transformationType: 'form_alternate', tierRequirement: '3+' },
    { active: true, transformationType: 'enhancement_transcendent', tierRequirement: '2+' },
    { active: true, transformationType: 'enhancement_standard', tierRequirement: '4+' },
    { active: false, transformationType: 'form_legendary', tierRequirement: '5+' }
  ] };
  assert.equal(gravityEffects(system, 6).effective, 2);
  assert.equal(gravityEffects(system, 1).effective, 0);
  system.transformations.push({ active: true, catalogKey: 'r093_gravity_controller_gravity_controller' });
  assert.equal(gravityEffects(system, 6).effective, 0);
});

test('effective GI scales speed and combat with base Tier, skills and stress with flat GI', t => {
  globalThis.CONFIG = { DBU: { skillsData: [] } };
  globalThis.foundry = { utils: { escapeHTML: String } };
  t.after(() => { delete globalThis.CONFIG; delete globalThis.foundry; });
  const system = { ...character(), status: { normalSpeed: 2, boostedSpeed: 10 }, aptitudes: { stressBonus: 8 } };
  const actor = { system, _getBuffTotal: () => 0 };
  system._gravity = gravityEffects(system, 3);
  applyRegionCombatStats(system, {});
  assert.deepEqual(system.status, { normalSpeed: 0, boostedSpeed: 6 });
  assert.deepEqual(system.aptitudes, { stressBonus: 6, strikeBuffTotal: -4, dodgeBuffTotal: -4, woundBuffTotal: -4 });
  assert.equal(computeSkillBonus(actor, 'acrobatics'), -2);
  assert.equal(progressionSkillsMethods._calcSkillBreakdown.call({actor}, 'acrobatics').total, -2);
  assert.doesNotMatch(hudV2Panel({ actor, tab: 'special', query: 'Soar' }), />Soar</);
  system._gravity = gravityEffects(system, 2);
  assert.match(hudV2Panel({ actor, tab: 'special', query: 'Soar' }), />Soar</);
});

test('GI 4+ deducts rounded up quarter LP only on a new knockdown and stacks with other damage', () => {
  const system = { ...character(), lifePoints: { value: 50, max: 81 }, conditions: [] };
  const actor = { type: 'character', system };
  const changes = { system: { lifePoints: { value: 40 }, conditions: [{ id: 'prone', active: true }] } };
  system._gravity = gravityEffects(system, 4);
  onProne(actor, changes);
  assert.equal(changes.system.lifePoints.value, 40);
  system._gravity = gravityEffects(system, 5);
  onProne(actor, changes);
  assert.equal(changes.system.lifePoints.value, 19);
  system.conditions = changes.system.conditions;
  onProne(actor, changes);
  assert.equal(changes.system.lifePoints.value, 19);
});

test('end of turn grounds high environments at 2, knocks prone at 3 and damages once at 4', async t => {
  const flags = {};
  let gi = 3;
  const token = { elevation: 9, parent: { getFlag: () => ({ manual: gi }),
    regions: [{ id: 'high', getFlag: () => ({ environment: 'highSky' }) }] },
    testInsideRegion: () => true, getFlag: (_, key) => flags[key],
    async update(data) { this.elevation = data.elevation; flags.gravityGround = data['flags.DBU-MRR-OLD.gravityGround']; } };
  const system = { ...character(), lifePoints: { value: 70, max: 81 }, conditions: [] };
  const actor = { type: 'character', system, getFlag: (_, key) => flags[key],
    async update(changes, options) {
      onProne(this, changes, options);
      for (const [key, value] of Object.entries(changes)) {
        if (key.startsWith('flags.')) flags[key.split('.').at(-1)] = value;
        if (key === 'system.lifePoints.value') system.lifePoints.value = value;
        if (key === 'system.conditions') system.conditions = value;
      }
      return this;
    }
  };
  const entry = { actor, token };
  const combat = { id: 'c', combatants: [entry] };
  globalThis.foundry = { utils: { escapeHTML: String, deepClone: structuredClone } };
  globalThis.ChatMessage = { getSpeaker: () => ({}), create: async () => {} };
  t.after(() => { delete globalThis.foundry; delete globalThis.ChatMessage; });
  const end = round => applyRegionTurn(combat, entry, 'end', { round, turn: 0 });
  await end(1);
  assert.equal(token.elevation, 0);
  assert.equal(regionContext(token, system).highRank, 0);
  assert.deepEqual(system.conditions, []);
  gi++;
  await end(2);
  assert.equal(system.conditions[0].id, 'prone');
  assert.equal(system.lifePoints.value, 70);
  gi++;
  await end(3);
  await end(3);
  assert.equal(system.lifePoints.value, 49);
});

test('a GM synchronizes linked scenes and preserves the last GI as manual when a planet is deleted', async t => {
  const { registerGravity } = await import('../module/rules/gravity-foundry.mjs');
  const hooks = {};
  globalThis.Hooks = { on: (key, callback) => { hooks[key] = callback; } };
  const changes = [];
  const config = { planetId: 'p', cached: 2 };
  const scene = { getFlag: () => config, setFlag: (_scope, key, value) => {
    changes.push([key, value]);
    if (key === 'gravity.cached') config.cached = value;
  }};
  const user = { id: 'gm', isGM: true };
  globalThis.game = { user, users: { activeGM: user }, scenes: [scene] };
  t.after(() => { delete globalThis.Hooks; delete globalThis.game; });
  const refreshed = [];
  registerGravity(doc => refreshed.push(doc));
  const planet = { type: 'planet', id: 'p', system: { size: 6, abnormalGravity: 2 } };
  await hooks.updateActor(planet);
  await hooks.updateActor({ ...planet, id: 'other' });
  await hooks.deleteActor(planet);
  assert.deepEqual(refreshed, [scene, scene]);
  assert.deepEqual(changes, [['gravity.cached', 4], ['gravity', { planetId: '', manual: 4, cached: 4 }]]);
});
