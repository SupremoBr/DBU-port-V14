import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initializeRacialPassiveMacros,
  migrateRacialPassiveMacroDefaults,
  racialPassiveMacroEvents,
  racialPassiveMacroPreferences,
  saveRacialPassiveMacroPreferences
} from '../module/automation/scripts/core/racial-passive-macros.js';
import { adjustRacialResource093 } from '../module/rules/racial-resources-v093.mjs';
import { CATALOGS_093 } from '../module/rules/catalogs-v093.mjs';
import { openRacialPassiveMacroConfigurator } from '../module/automation/scripts/visual-config.js';
import { Collection } from './helpers/automation-environment.mjs';

function expandObject(fields) {
  const expanded = {};
  for (const [path, value] of Object.entries(fields)) {
    const parts = path.split('.');
    const key = parts.pop();
    parts.reduce((obj, part) => obj[part] ??= {}, expanded)[key] = value;
  }
  return expanded;
}

test('only a committed racial gain runs the chosen macro on the owner’s client', async () => {
  const gm = { id: 'gm', isGM: true, active: true };
  const owner = { id: 'owner', isGM: false, active: true };
  const viewer = { id: 'viewer', isGM: false, active: true };
  const runs = [], warnings = [], registrations = [];
  const values = new Map();
  const macro = { id: 'one', name: 'Effect', canExecute: true, execute: async data => runs.push(data) };
  const otherMacro = { id: 'two', name: 'Another', canExecute: true, execute: async data => runs.push({ ...data, alternate: true }) };
  globalThis.Hooks = { on: (event, handler) => registrations.push({ event, handler }) };
  const users = new Collection([gm, owner, viewer].map(user => [user.id, user]));
  users[Symbol.iterator] = users.values;
  globalThis.game = {
    user: owner, users,
    macros: new Collection([['one', macro], ['two', otherMacro]]),
    settings: { get: (_, key) => values.get(key), set: async (_, key, value) => values.set(key, value) }
  };
  globalThis.foundry = { utils: { expandObject, getProperty: (obj, path) => path.split('.').reduce((res, key) => res?.[key], obj) } };
  globalThis.ui = { notifications: { warn: text => warnings.push(text), info() {} } };
  globalThis.canvas = { tokens: { placeables: [] } };
  const actor = {
    uuid: 'Actor.one', system: { rulesVersion: '0.9.3', race: 'majin' }, isOwner: true,
    testUserPermission: user => user.id === owner.id
  };

  initializeRacialPassiveMacros();
  initializeRacialPassiveMacros();
  assert.deepEqual(registrations.map(row => row.event), ['updateActor']);
  const [{ handler }] = registrations;
  const update = async (fields, events, sender = gm.id) => {
    handler(actor, fields, { dbuRacialPassives: events }, sender);
    await new Promise(resolve => setImmediate(resolve));
  };

  assert.equal(racialPassiveMacroEvents(actor).length, 6);
  globalThis.HTMLElement = class {};
  globalThis.Dialog = { wait: async dialog => {
    assert.match(dialog.content, /Chaos Die · Face 1/);
    assert.match(dialog.content, /Chaos Die · Face 6/);
    assert.doesNotMatch(dialog.content, /Overwhelm|Battle Born/);
    return dialog.buttons.save.callback([{ querySelectorAll: () => [
      { dataset: { racialMacro: 'chaosDie:1' }, value: 'one' },
      { dataset: { racialMacro: 'chaosDie:4' }, value: 'two' },
      { dataset: { racialMacro: 'chaosDie:6' }, value: '' }
    ] }]);
  } };
  await openRacialPassiveMacroConfigurator(actor);
  assert.deepEqual(racialPassiveMacroPreferences(actor), { 'chaosDie:1': 'one', 'chaosDie:4': 'two' });

  const reroll = { id: 'chaosDie:4', rollNumber: 2, face: 4, previousFace: 4, mode: 'reroll' };
  const change = { 'system.rules093State.chaosDie': { rollNumber: 2, die: 4 } };
  await update(change, [reroll]);
  assert.equal(runs[0].alternate, true);
  assert.equal(runs[0].face, 4);
  assert.equal(runs[0].passive, 'chaosDie');
  assert.equal(runs[0].passiveEvent, 'chaosDie:4');
  assert.equal(runs[0].actor, actor);
  await update({ 'system.rules093State.chaosDie.rolled': true }, [reroll]);
  await update(change, [reroll], viewer.id);
  await update(change, [{ id: 'chaosDie:6', rollNumber: 2, face: 6 }]);
  assert.equal(runs.length, 1);

  assert.deepEqual(racialPassiveMacroPreferences({ ...actor, uuid: 'Actor.other' }), {});
  game.user = gm;
  assert.deepEqual(racialPassiveMacroPreferences(actor), {});
  await saveRacialPassiveMacroPreferences(actor, { 'chaosDie:4': 'one' });
  await update(change, [reroll], gm.id);
  assert.equal(runs.length, 1);

  game.user = owner;
  actor.system.race = 'saiyan';
  await saveRacialPassiveMacroPreferences(actor, { battleBorn: 'one' });
  await update({ 'system.battleBorn.wound': 3 }, [
    { id: 'battleBorn', stackType: 'wound', before: 0, total: 3, source: 'Born for Battle 3' }
  ]);
  assert.deepEqual(runs.slice(1).map(({ stack, total, stackType }) => [stack, total, stackType]),
    [[1, 3, 'wound'], [2, 3, 'wound'], [3, 3, 'wound']]);
  await update({ 'system.battleBorn.wound': 0 }, []);
  assert.equal(runs.length, 4);

  actor.system.race = 'arcosian';
  actor.system.racialTraits = [CATALOGS_093.racialTraits.arcosian.find(row => row.name === 'Overwhelming Fighter').id];
  actor.system.rules093State = { racialResources: { overwhelm: 3 } };
  actor.update = async (fields, options) => {
    actor.system.rules093State.racialResources.overwhelm = fields['system.rules093State.racialResources.overwhelm'];
    await update(fields, options.dbuRacialPassives, owner.id);
  };
  await saveRacialPassiveMacroPreferences(actor, { overwhelm: 'one' });
  await adjustRacialResource093(actor, 'overwhelm', 1);
  await adjustRacialResource093(actor, 'overwhelm', 1);
  await adjustRacialResource093(actor, 'overwhelm', -1);
  assert.deepEqual(runs.slice(-1).map(({ passive, actor: subject, stack }) => [passive, subject, stack]), [['overwhelm', actor, 4]]);
  assert.equal(runs.length, 5);
  assert.equal(actor.system.rules093State.racialResources.overwhelm, 3);

  macro.canExecute = false;
  await adjustRacialResource093(actor, 'overwhelm', 1);
  assert.equal(actor.system.rules093State.racialResources.overwhelm, 4);
  assert.equal(runs.length, 5);
  assert.deepEqual(warnings, []);
});

test('the GM’s old choices migrate to shared defaults and remain independent of player overrides', async () => {
  const gm = { id: 'gm', isGM: true };
  const player = { id: 'player', isGM: false };
  const actor = { uuid: 'Actor.majin', name: 'Majin', isOwner: true, system: { rulesVersion: '0.9.3', race: 'majin' } };
  const tokenActor = { ...actor, uuid: 'Scene.scene.Token.token.Actor.majin', token: { actorId: 'majin' } };
  const legacy = { 'racialPassiveMacros:gm:Actor.majin': { 'chaosDie:1': 'sad' } };
  const world = new Map();
  const personal = new Map([[gm.id, legacy]]);
  globalThis.game = {
    user: gm,
    settings: {
      get: (_, key) => key === 'combatHudPlayerPreferences' ? personal.get(game.user.id) : world.get(key),
      set: async (_, key, value) => {
        if (key === 'combatHudPlayerPreferences') personal.set(game.user.id, value);
        else {
          assert.equal(game.user.isGM, true);
          world.set(key, value);
        }
      }
    },
    macros: new Collection([['sad', { id: 'sad', name: 'Tristeza', canExecute: true, execute() {} }]])
  };
  await migrateRacialPassiveMacroDefaults();
  game.user = player;
  assert.deepEqual(racialPassiveMacroPreferences(tokenActor), { 'chaosDie:1': 'sad' });

  globalThis.Dialog = { wait: async dialog => {
    assert.match(dialog.content, /<option value="sad" selected>Tristeza · padrão do mestre/);
    return null;
  } };
  await openRacialPassiveMacroConfigurator(tokenActor);
  await saveRacialPassiveMacroPreferences(tokenActor, { 'chaosDie:1': '' });
  assert.equal(racialPassiveMacroPreferences(actor)['chaosDie:1'], '');

  game.user = gm;
  assert.equal(racialPassiveMacroPreferences(actor)['chaosDie:1'], 'sad');
  await saveRacialPassiveMacroPreferences(actor, { 'chaosDie:1': 'joy', 'chaosDie:2': 'calm' });
  await migrateRacialPassiveMacroDefaults();
  assert.equal(racialPassiveMacroPreferences(actor)['chaosDie:1'], 'joy');

  game.user = player;
  assert.deepEqual(racialPassiveMacroPreferences(actor), { 'chaosDie:1': '', 'chaosDie:2': 'calm' });
  await saveRacialPassiveMacroPreferences(actor, { 'chaosDie:1': 'joy', 'chaosDie:2': 'calm' });
  assert.deepEqual(personal.get(player.id)['racialPassiveMacros:player:Actor.majin'], {});

  game.user = gm;
  await saveRacialPassiveMacroPreferences(actor, {});
  await migrateRacialPassiveMacroDefaults();
  assert.deepEqual(racialPassiveMacroPreferences(actor), {});
});
