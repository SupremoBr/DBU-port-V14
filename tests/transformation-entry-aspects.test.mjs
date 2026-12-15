import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGS_093 } from '../module/rules/catalogs-v093.mjs';
import { transformationEntryAspects, transformationTraitsWithPrelude093 } from '../module/rules/transformation-aspects-v093.mjs';
import { combatTrackerMethods } from '../module/sheets/character/combat-tracker.mjs';

const rules = { rulesVersion: '0.9.3', tier: 1, baseTier: 1 };
function form(catalogKey) {
  return { ...structuredClone(CATALOGS_093.transformations[catalogKey]), catalogKey, id: 1 };
}
const monster = () => form('r093_monster_form_monster_form');

test('Prelude makes a Tier 2 form available at Tier 1 and reduces Stress by 3', () => {
  const trans = monster();
  const base = transformationEntryAspects(rules, trans);
  const prelude = transformationEntryAspects(rules, trans, { preludeActive: true });
  assert.equal(base.tierRequirement, 2);
  assert.equal(base.stressRequirement, 12);
  assert.equal(prelude.tierRequirement, 1);
  assert.equal(prelude.stressRequirement, 9);
  assert.equal(transformationEntryAspects({}, trans, { preludeActive: true }).preludeActive, false);
});

test('Prelude leaves Permanent effects and the Mastery Trait available', () => {
  const trans = monster();
  trans.preludeActive = true;
  const resolved = transformationTraitsWithPrelude093(trans, trans.traitGroups);
  assert.equal(resolved.find(group => group.name === 'Violent Monster').effects.length, 1);
  assert.match(resolved.find(group => group.name === 'Violent Monster').effects[0].keyword, /Permanent/);
  assert.equal(resolved.find(group => group.name === 'Controlled Monster (1)').effects.length, 4);
  assert.equal(trans.traitGroups.find(group => group.name === 'Violent Monster').effects.length, 7);
});

test('Scaling can be off, respects original Tier, and includes eligible Mastery levels', () => {
  const trans = { ...monster(), masteryLevel: 2 };
  const underTier = transformationEntryAspects(rules, trans, { preludeActive: true, higherScales: 2 });
  assert.equal(underTier.higherScales, 0);
  const higherTier = { ...rules, tier: 5 };
  const full = transformationEntryAspects(higherTier, trans, { preludeActive: true, higherScales: 2 });
  assert.equal(full.tierRequirement, 3);
  assert.equal(full.stressRequirement, 13);
  assert.equal(transformationEntryAspects(higherTier, trans, { higherScales: 0 }).higherScales, 0);
  const angel = form('r093_true_angel_true_angel');
  assert.equal(transformationEntryAspects(higherTier, angel, { higherScales: 4 }).higherScales, 4);
  angel.active = true;
  angel.higherScales = 0;
  assert.equal(transformationEntryAspects(higherTier, angel).higherScales, 0);
});

test('the native tracker previews entry choices and saves them with the successful entry', async () => {
  const trans = { ...monster(), masteryLevel: 2 };
  const updates = [];
  globalThis.foundry = { utils: { deepClone: structuredClone } };
  const sheet = {
    actor: { system: { ...rules, tier: 5, transformations: [trans] }, update: async data => updates.push(data) },
    _buildTransformationEntrySnapshot: () => ({}),
    _syncPersistentTransformationCombatStates: async () => {},
    _syncPersistentTransformationResources: async () => {},
    _syncPersistentTransformationFlags: async () => {},
    _applyTransformationEntryEffects: async () => {}
  };
  const plan = combatTrackerMethods._computeTransformManeuver.call(sheet, 0, {
    transformPrelude: true, transformHigherScales: 1
  });
  assert.equal(plan.required, 11);
  assert.equal(updates.length, 0);
  assert.equal(trans.preludeActive, undefined);
  await combatTrackerMethods._activateTransformationAtIndex.call(sheet, 0, [], plan.aspects);
  const saved = updates[0]['system.transformations'][0];
  assert.equal(saved.active, true);
  assert.equal(saved.higherScales, 1);
  assert.equal(saved.preludeActive, true);
});

test('the transformation menu lets a Tier 1 player select a form available through Prelude', async () => {
  const { transformation } = await import('../module/automation/scripts/transformations.js');
  const trans = { ...monster(), name: 'Monster Form', masteryLevel: 2 };
  const system = { ...rules, transformations: [trans] };
  const actor = { id: 'actor', name: 'Player', documentName: 'Actor', isOwner: true, system,
    sheet: { getData: async () => ({}) } };
  globalThis.foundry = { utils: { deepClone: structuredClone } };
  globalThis.game = { user: {}, combat: null };
  globalThis.canvas = { tokens: { controlled: [] } };
  globalThis.CONFIG = { DBU: { transformationsCatalog: CATALOGS_093.transformations } };
  let body;
  globalThis.Dialog = { wait: async data => { body = data.content; return null; } };
  await transformation({ actor });
  assert.match(body, /<option value="0" selected\s*>Monster Form<\/option>/);
  assert.match(body, /id="dbu-tf-prelude"/);
  assert.match(body, /<summary>Ajustes avançados · histórico<\/summary>/);
  assert.match(body, /id="dbu-tf-save-nlop"/);
  assert.match(body, /id="dbu-tf-save-lr"/);
  assert.match(body, /id="dbu-tf-scales" disabled/);
  system.tier = 4;
  await transformation({ actor });
  assert.match(body, /id="dbu-tf-scales">/);
  assert.match(body, /<option value="0">Desligado<\/option>/);
  assert.match(body, /<option value="2">2 Higher Scales<\/option>/);
});

test('the HUD offers the saved secondary trait as part of Pure Form entry', async () => {
  const { transformation } = await import('../module/automation/scripts/transformations.js');
  const trans = { ...form('r093_pure_form_pure_form'), pureFormTraitId: 'r093_majins_elastic_tentacle' };
  const actor = {
    id: 'actor', name: 'Majin', documentName: 'Actor', isOwner: true,
    system: { ...rules, tier: 3, race: 'majin', transformations: [trans], kiPool: { value: 12 } },
    sheet: { getData: async () => ({}) }
  };
  globalThis.foundry = { utils: { deepClone: structuredClone } };
  globalThis.game = { user: {}, combat: null };
  globalThis.canvas = { tokens: { controlled: [] } };
  globalThis.CONFIG = { DBU: { transformationsCatalog: CATALOGS_093.transformations } };
  let rendered;
  globalThis.Dialog = { wait: async data => { rendered = data; return null; } };
  await transformation({ actor });
  assert.match(rendered.content, /id="dbu-tf-majin-trait"/);
  assert.match(rendered.content, /value="r093_majins_elastic_tentacle" selected/);
  assert.doesNotMatch(rendered.content, /value="r093_majins_rubbery_body"/);
  const choices = rendered.buttons.activate.callback({
    find: key => ({
      val: () => ({ '#dbu-tf-select': '0', '#dbu-tf-majin-trait': 'r093_majins_magical_being' })[key],
      prop: () => false
    })
  });
  assert.equal(choices.majinTraitId, 'r093_majins_magical_being');
});
