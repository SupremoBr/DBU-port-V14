import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefenseCore } from '../module/automation/scripts/combat/defense-core.js';
import { resolveDefenseRequest, defenseProof } from '../module/automation/scripts/combat/gm-defense.js';
import { requestContext } from '../module/automation/scripts/combat/attack/request-context.js';
import { sceneCombat } from '../module/automation/scripts/core/token-identity.js';

test('off-canvas defense uses the owned synthetic actor, matching lock and GM dice only', async () => {
  const player = { id:'user', active:true };
  const gm = { id:'gm', isGM:true };
  const key = 'tok_scene_token';
  const actor = { name:'Hero', system:{}, testUserPermission: u => u === player, update: async () => {} };
  const attack = { sealedRoll:true, attackerRef:{sceneId:'scene'}, targetRefs:[{ key, sceneId:'scene', tokenId:'token' }] };
  const flags = { dbuAttackData:attack, dbuGMDefense:true, dbuDefenseStates:{} };
  const doc = { id:'card', author:gm, getFlag: (scope, k) => flags[k] };
  const scene = { id:'scene', tokens:new Map([['token', { actor }]]) };
  const combat = { id:'main', scene, active:true };
  globalThis.game = { user:gm, combat:{scene:{id:'prep'}}, combats:[combat], scenes:new Map([['scene',scene]]), messages:new Map([['card',doc]]) };
  globalThis.canvas = { scene:game.combat.scene };
  assert.equal(sceneCombat('scene'), combat);
  const state = { pending:true, lockedBy:'user', defenseType:'dodge' };
  const packet = { messageId:'card', defenderId:key, defenseType:'dodge', adjustments:{bonus:2,total:999}, hiddenOutcome:{total:999} };
  const rolls = [];
  globalThis.Roll = class {
    constructor(formula) { this.dice = [{ faces:10,results:[{result:6}] }]; this.total=8; rolls.push(formula); }
    async evaluate() {}
    toJSON() { return {total:this.total}; }
  };
  const { dbuResolveDefense } = createDefenseCore({ dbuPrepareSheet:async a => { assert.equal(a, actor); return {}; } });
  let outcome;
  const deps = { getState: () => state, resolve:dbuResolveDefense, publish:async (message, defender, status, text, result) => {
    assert.equal(status, 'waiting');
    assert.equal(defender, actor);
    outcome = result.hiddenOutcome;
    flags.dbuDefenseStates[key] = {resolved:true};
  }};
  await resolveDefenseRequest(packet,{id:'other'},deps);
  await resolveDefenseRequest({...packet,defenseType:'parry'},player,deps);
  assert.equal(rolls.length,0);
  await resolveDefenseRequest(packet,player,deps);
  await resolveDefenseRequest(packet,player,deps);
  assert.deepEqual(rolls,['(1d10)+(2)']);
  assert.equal(outcome.total,8);
  assert.equal(outcome.success,undefined);
  assert.equal(defenseProof(doc,key,structuredClone(outcome)).total,8);
  assert.equal(defenseProof(doc,key,{...outcome,total:9}),undefined);
});

test('Throw and Exploit use the stored terrain and pending target, ignoring submitted damage', () => {
  globalThis.game = { combat:null };
  const ref = { description:'DBUA_THROW_test', foundation:'Physical', profile:'Simple' };
  const pending = { type:'exploit', status:'resolving', source:{actorId:'b',tokenId:'B',sceneId:'battle'}, reason:'Rapid Movement' };
  const actor = { system:{baseTier:2, attackRefs:[ref], kiPool:{value:20}},
    getFlag:(scope,key) => key.endsWith('pendingActions') ? {id:pending} : {active:true,hardness:2} };
  const targets = [{id:'B',actor:{id:'b'}}];
  const packet = {mode:'throw', source:'ref_0',flatDamageBonus:999,scene:'battle'};
  assert.equal(requestContext(packet,actor,targets,{wager:3}).flatDamageBonus,10);
  assert.equal(requestContext(packet,actor,targets,{wager:6}),null);
  Object.assign(packet, {mode:'exploit',pendingId:'id'});
  assert.equal(requestContext(packet,actor,targets,{}).exploitSource,'Rapid Movement');
  assert.equal(requestContext(packet,actor,[{id:'C',actor:{id:'b'}}],{}),null);
  pending.status = 'used';
  assert.equal(requestContext(packet,actor,targets,{}),null);
});

test('a GM disconnect never converts a sealed attack to a local reroll', async () => {
  const { defenseNeedsGM, requestDefense } = await import('../module/automation/scripts/combat/gm-defense.js');
  const gm = { id:'gm', active:false, isGM:true };
  globalThis.game = { users:[gm] };
  const message = { getFlag: () => ({sealedRoll:true}) };
  assert.equal(defenseNeedsGM(message),true);
  assert.deepEqual(await requestDefense(message,'target','dodge',{}),{cancelled:true});
  assert.equal(defenseNeedsGM({ getFlag: () => ({localAttack:true}) }),false);
  gm.active = true;
  assert.equal(defenseNeedsGM(message),false);
});

test('defender sends only the selection and waits for confirmation from the chosen GM', async () => {
  const { requestDefense } = await import('../module/automation/scripts/combat/gm-defense.js');
  const gm = { id:'gm', active:true, isGM:true };
  const users = [gm];
  users.get = id => users.find(u => u.id === id);
  globalThis.game = { users, user:{id:'player'} };
  globalThis.foundry = { utils:{randomID: () => 'test'} };
  const listeners = new Map();
  globalThis.Hooks = {
    on(event, fn) { listeners.set(event, fn); return event; },
    off(event, id) { assert.equal(id, event); listeners.delete(event); }
  };
  const state = {resolved:false};
  const message = {id:'card',getFlag: () => ({target:state})};
  globalThis.ChatMessage = {create:async data => {
    const req = data.flags['DBU-MRR-OLD'].combatRequest;
    assert.equal(req.target,gm.id);
    assert.equal(req.packet.defenseType,'dodge');
    assert.deepEqual(req.packet.adjustments,{bonus:3});
    assert.equal(req.packet.hiddenOutcome,undefined);
    state.resolved = true;
    listeners.get("deleteChatMessage")({getFlag:()=>req},{},gm.id);
    return data;
  }};
  assert.deepEqual(await requestDefense(message,'target','dodge',{bonus:3}),{delegated:true});
  assert.equal(listeners.size,0);
});

test('Block uses an equipped shield and a Counter Action, sends a win to the shield, and loses on a tie', async () => {
  const { finishDefense } = await import('../module/automation/scripts/core/private-rolls.js');
  globalThis.game = {user:{isGM:true}};
  globalThis.ui = {notifications:{warn(){}}};
  globalThis.ChatMessage = {getSpeaker:()=>({}),create:async()=>{}};
  const shield = {id:'shield',name:'Shield',type:'equipment',
    system:{equipmentType:'weapon',weaponCategory:'shield',worn:true,weaponSize:'standard'},
    async update(fields){this.system.weaponLPDamage=fields['system.weaponLPDamage'];}};
  const defender = {system:{rulesVersion:'0.9.3',tier:2,baseTier:1,lifePoints:{value:30}},items:[shield]};
  defender.sheet = {_prepareAttackRefData(preview,system){
    assert.equal(system.attackRefs[0].weaponEquipped,shield.id);
    preview.attackRefs=[{strikeFormula:'1d10+4',strikeCT:10}];
  }};
  const costs=[];
  const core=createDefenseCore({dbuPrepareSheet:async()=>defender.sheet,
    dbuRecordDefend:async(actor,type)=>costs.push(type)});
  const attack={strikeTotal:9,woundTotal:15};
  globalThis.Roll=class {
    constructor(formula){assert.equal(formula,'1d10+4');this.total=10;this.dice=[{faces:10,results:[{result:6}]}];}
    async evaluate(){return this;}
    toJSON(){return {};}
  };
  const resolve = () => core.dbuResolveDefense(defender,attack,'block',
    {deferReveal:true,submitted:{shieldId:shield.id}});
  const result=await resolve();
  assert.deepEqual(costs,['block']);
  assert.equal(result.hiddenOutcome.damageDefense,'block');
  assert.equal(shield.system.weaponLPDamage,undefined);
  assert.equal(finishDefense({...attack,strikeTotal:10},result.hiddenOutcome,true).damageDefense,'none');
  await core.dbuApplyDamage(defender,attack,'block',result.hiddenOutcome.incomingDamage);
  assert.equal(shield.system.weaponLPDamage,9);
  assert.equal(defender.system.lifePoints.value,30);
  shield.system.worn=false;
  assert.equal((await resolve()).cancelled,true);
  assert.deepEqual(costs,['block']);
});
