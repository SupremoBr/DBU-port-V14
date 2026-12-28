import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefenseCore, defenseRollBreakdown } from '../module/automation/scripts/combat/defense-core.js';
import { combatResourcesMethods } from '../module/sheets/character/combat-resources.mjs';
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

test('Healing Surge displays each die and keeps capped recovery separate', async () => {
  const messages = [];
  const updates = [];
  globalThis.game = {};
  globalThis.ChatMessage = { getSpeaker: () => ({}), create: data => messages.push(data) };
  globalThis.Roll = class {
    constructor(formula) {
      assert.equal(formula, '2d10+7');
      this.dice = [{ faces: 10, results: [{ result: 9 }, { result: 8 }] }];
      this.total = 24;
    }
    async evaluate() {}
  };
  const actor = {
    name: 'Majin', system: { status: { healingSurge: '2d10+7' }, lifePoints: { value: 70, max: 75 } },
    update: async data => updates.push(data)
  };
  await combatResourcesMethods._onUseSurge.call({ actor }, {
    preventDefault() {}, currentTarget: { dataset: { surgeType: 'healing' } }
  });
  assert.equal(updates[0]['system.lifePoints.value'], 75);
  assert.match(messages[0].content, /D10 = 9 \+ D10 = 8 \+ 7 → 24/);
  assert.match(messages[0].content, /LP 70 → <b>75<\/b> \/ 75/);
});

test('Adaptation adds tier per point to Dodge and reserves damage reduction for a resolved hit', async () => {
  const { dbuResolveDefense } = createDefenseCore({ dbuPrepareSheet: async () => ({}) });
  const actor = {
    name: 'Bio-Android',
    system: {
      race: 'bioAndroid', rulesVersion: '0.9.3', tier: 2,
      racialTraits: ['r093_bio_android_artificial_warrior'], rules093State: { adaptation: { points: 3 } }
    },
    async update(data) {
      const points = data['system.rules093State.adaptation.points'];
      if (points !== undefined) this.system.rules093State.adaptation.points = points;
    }
  };
  const inputs = { 'adapt-roll': '1', 'adapt-hit': '2' };
  globalThis.Dialog = { wait: async dialog => dialog.buttons.apply.callback({
    find: selector => ({ val: () => inputs[selector.replace('#dbu-defense-', '')] })
  }) };
  globalThis.Roll = class {
    constructor(formula) {
      assert.equal(formula, '(1d10)+(2)');
      this.dice = [{ faces: 10, results: [{ result: 6 }] }];
      this.total = 8;
    }
    async evaluate() {}
    toJSON() { return {}; }
  };
  const result = await dbuResolveDefense(actor, { sealedRoll: true }, 'dodge', { deferReveal: true });
  assert.equal(actor.system.rules093State.adaptation.points, 2);
  assert.equal(result.hiddenOutcome.incomingDamage.adaptHit, 2);
  assert.equal(finishDefense({ strikeTotal: 5 }, result.hiddenOutcome, true).damageDefense, null);
  assert.equal(actor.system.rules093State.adaptation.points, 2);
});

test('Combat Blueprint Agility removes only Diminishing Defense when spending two points on Dodge', async () => {
  const { dbuResolveDefense } = createDefenseCore({ dbuPrepareSheet: async () => ({}) });
  const warrior = 'r093_bio_android_artificial_warrior';
  const state = { points: 2 };
  const actor = {
    name: 'Bio-Android',
    system: {
      race: 'bioAndroid', rulesVersion: '0.9.3', tier: 2, baseTier: 2,
      racialTraits: [warrior, 'r093_bio_android_combat_blueprint'],
      racialOptionSelections: { [warrior]: { 4: 'Genetic Agility' } },
      rules093State: { adaptation: state },
      combatTabState: { currentRound: 1, roundDodgeCount: 3 }
    },
    async update(data) {
      for (const field of ['points', 'blueprintUseRound']) {
        if (Object.hasOwn(data, 'system.rules093State.adaptation.' + field)) state[field] = data['system.rules093State.adaptation.' + field];
      }
    }
  };
  globalThis.Dialog = { wait: async dialog => {
    assert.match(dialog.content, /Combat Blueprint · ignorar Diminishing Defense/);
    return dialog.buttons.apply.callback({ find: selector => ({
      val: () => selector.endsWith('adapt-roll') ? '2' : undefined,
      prop: () => selector.endsWith('blueprint-agility')
    }) });
  } };
  globalThis.Roll = class {
    constructor(formula) {
      assert.equal(formula, '(1d10)+(4)');
      this.dice = [{ faces: 10, results: [{ result: 6 }] }];
      this.total = 10;
    }
    async evaluate() {}
    toJSON() { return {}; }
  };
  const result = await dbuResolveDefense(actor, { sealedRoll: true }, 'dodge', { deferReveal: true });
  assert.equal(state.points, 0);
  assert.equal(state.blueprintUseRound, 'sheet:1');
  assert.match(result.hiddenOutcome.extra, /Diminishing Defense ignorada/);
});

test('Cross Counter only offers Adaptation for damage reduction', async () => {
  const { promptDefenseAdjustments } = await import('../module/automation/scripts/combat/defense-adjustments.js');
  globalThis.Dialog = {
    wait: async dialog => {
      assert.doesNotMatch(dialog.content, /id="dbu-defense-adapt-roll"/);
      assert.match(dialog.content, /id="dbu-defense-adapt-hit"/);
      return dialog.buttons.apply.callback({ find: () => ({ val: () => '2' }) });
    }
  };
  const result = await promptDefenseAdjustments({ title: 'Cross Counter', type: 'crossCounter', adaptation: 3 });
  assert.equal(result.adaptRoll, 0);
  assert.equal(result.adaptHit, 2);
});

test('Power Flare does not spend Adaptation when cancelled or its Ki payment fails', async () => {
  const updates = [];
  const actor = {
    name: 'Bio-Android',
    system: {
      rulesVersion: '0.9.3', race: 'bioAndroid', tier: 2, status: { maxCapacity: 20 },
      racialTraits: ['r093_bio_android_artificial_warrior'],
      rules093State: { adaptation: { points: 3 } }
    },
    update: async data => updates.push(data)
  };
  const { dbuResolveDefense } = createDefenseCore({
    dbuPrepareSheet: async () => ({}),
    dbuPayKiAndCapacity: async () => ({ ok: false })
  });
  globalThis.Dialog = { wait: async dialog => dialog.buttons.cancel.callback() };
  assert.deepEqual(await dbuResolveDefense(actor, {}, 'powerFlare'), { cancelled: true });
  globalThis.Dialog.wait = async dialog => dialog.buttons.apply.callback({
    find: () => ({ val: () => '1' })
  });
  assert.deepEqual(await dbuResolveDefense(actor, {}, 'powerFlare'), { cancelled: true });
  assert.deepEqual(updates, []);
});

test('Surge cost is selected in one window and records exactly one Standard Action when paid', async () => {
  const { chooseSurge } = await import('../module/automation/scripts/maneuvers.js');
  const updates = [];
  const actor = {
    id:'sg', uuid:'Actor.sg', name:'Surge User',
    system:{rulesVersion:'0.9.3',baseTier:1,kiPool:{value:10,max:30},capacity:{max:20},status:{},
      combatTabState:{rounds:[{roundNumber:2,actions:[]}],resourceUsage:{encounter:{'surge:maneuver':1}}}},
    update:async fields=>updates.push(fields)
  };
  const combatant = { actor };
  globalThis.game = {user:{isGM:true},combat:{round:2,combatant,combatants:[combatant]}};
  globalThis.foundry={utils:{deepClone:structuredClone}};
  globalThis.ChatMessage={getSpeaker:()=>({}),create:async()=>{}};
  globalThis.Dialog={wait:async dialog=>{
    assert.match(dialog.content,/Sem gastar ação/);
    assert.match(dialog.content,/Gastar 1 Ação Padrão/);
    return dialog.buttons.power.callback({find:()=>({val:()=> 'standard'})});
  }};
  const choice = await chooseSurge(actor);
  const event = {preventDefault(){},currentTarget:{dataset:{surgeType:choice.type}}};
  await combatResourcesMethods._onUseSurge.call({actor},event,{mode:choice.mode});
  assert.equal(updates[0]['system.combatTabState.rounds'][0].actions[0].actionCost,1);
  assert.equal(updates[0]['system.kiPool.value'],17);
  await combatResourcesMethods._onUseSurge.call({actor},event,{mode:'granted'});
  assert.equal(updates[1]['system.combatTabState.rounds'],undefined);
});

test('local Healing Surge and Power Surge cannot spend the same encounter use', async () => {
  const healingStarted = Promise.withResolvers();
  const healingReady = Promise.withResolvers();
  const messages = [];
  const actor = {
    name:'Surge User',
    system:{status:{healingSurge:'2d10'},lifePoints:{value:10,max:30},kiPool:{value:10,max:32},capacity:{max:20}},
    async update(fields) {
      for (const [path, value] of Object.entries(fields)) {
        const keys = path.split('.');
        const last = keys.pop();
        keys.reduce((object, key) => object[key] ??= {}, this)[last] = value;
      }
      return this;
    }
  };
  globalThis.game = {user:{id:'player'},users:new Map()};
  globalThis.ChatMessage = {getSpeaker:()=>({}),create:data=>messages.push(data)};
  globalThis.Roll = class {
    total = 8;
    dice = [];
    async evaluate() {
      healingStarted.resolve();
      await healingReady.promise;
    }
  };
  const surge = type => combatResourcesMethods._onUseSurge.call({actor}, {
    preventDefault(){},currentTarget:{dataset:{surgeType:type}}
  });
  const healing = surge('healing');
  await healingStarted.promise;
  const power = surge('power');
  healingReady.resolve();
  await Promise.all([healing,power]);
  assert.equal(messages.length,1);
  assert.match(messages[0].content,/Healing Surge/);
  assert.equal(actor.system.lifePoints.value,18);
  assert.equal(actor.system.kiPool.value,10);
  assert.equal(actor.system.combatTabState.resourceUsage.encounter['surge:maneuver'],1);
});
