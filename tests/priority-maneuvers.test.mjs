import test from 'node:test';
import assert from 'node:assert/strict';
import { clearConditions093, undoRecovery093, drain093, suddenStop093, turnId093, movementBlocked093, rapidMovement093, supportBonus093 } from '../module/rules/priority-maneuvers-v093.mjs';
import { validateActionUse } from '../module/automation/scripts/action-economy.js';
import { terrainLift } from '../module/automation/scripts/maneuvers.js';
import { roundPools093 } from '../module/rules/actions-v093.mjs';
import { costUpdate, cancelCounter } from '../module/automation/scripts/standard-actions/priority.js';
import { executeLinked } from '../module/automation/scripts/standard-actions/linked.js';
import { runManeuverAction,resolveManeuverAction,respondSyntheticGrappleClash } from '../module/automation/scripts/standard-actions.js';
import { finishMovement } from '../module/automation/scripts/standard-actions/movement.js';
import { hudV2Action } from '../module/automation/scripts/hud-v2-menu.js';

function setup() {
  const actors = ['A','B'].map(id=>({ id, name:id, documentName:'Actor',type:'character',uuid:'Actor.'+id,isOwner:true,
    system:{ rulesVersion:'0.9.3',tier:2,baseTier:1,rules093State:{}, combatTabState:{rounds:[{actions:[]}]},
      status:{might:7,maxCapacity:30,capacitySpent:0,normalSpeed:3,boostedSpeed:7},
      attributes:{fo:{modifier:7},ma:{modifier:1}},savingThrows:{impulsive:{bonus:3}},
      lifePoints:{value:24,max:30}, kiPool:{value:22,max:30}, conditions:[] },
    getFlag(_s,key){return key==='standardManeuverState'?this.flags:{};},
    async update(changes){for(const [key,value] of Object.entries(changes)){
      const parts=key.split('.');const last=parts.pop();
      parts.reduce((o,k)=>o[k] ??= {},this)[last]=value;
    }return this;}
  }));
  const tokens=actors.map(actor=>({id:actor.id,actor,document:{uuid:'Token.'+actor.id,x:0,y:0,id:actor.id}}));
  globalThis.game={user:{id:'gm',isGM:true},actors:new Map(actors.map(a=>[a.id,a])),combat:{id:'c',round:1,turn:0,started:true,combatants:tokens,combatant:tokens[0]}};
  globalThis.canvas={scene:{id:'s'},tokens:{get:id=>tokens.find(t=>t.id===id),placeables:tokens}};
  globalThis.foundry={utils:{deepClone:structuredClone,randomID:()=>Math.random().toString(36).slice(2)}};
  globalThis.ui={notifications:{warn:()=>null,info:()=>null,error:()=>null}};
  globalThis.ChatMessage={getSpeaker:()=>({}),create:async data=>data};
  const deps={userOwnsActor:()=>true,postRuleCard:async()=>{},gridDistanceSquares:()=>2,registerExploitPending:async()=>{}};
  const request=(key,options={})=>executeLinked({tokenId:'A',scene:'s',turn:turnId093(),key,...options},game.user,deps);
  return {a:actors[0],b:actors[1],tokens,request,deps};
}

test('Command cedes a Standard directly to a linked Minion and grants an extra Counter once',async()=>{
  const {a,b,request}=setup();
  assert.equal(resolveManeuverAction('command',a).effectiveType,'instant');
  await assert.rejects(request('command',{ids:['B']}));
  b.system.minion={enabled:true,masterName:'A'};
  assert.equal(validateActionUse(b,{attacking:true,notify:false}).ok,false);
  assert.equal(roundPools093(b).standard.remaining,2);
  assert.equal(roundPools093(b).counter.remaining,0);
  await request('command',{ids:['B']});
  assert.equal(validateActionUse(b,{attacking:true,notify:false}).ok,true);
  assert.equal(roundPools093(a).standard.remaining,2);
  assert.equal(roundPools093(b).counter.remaining,1);
  await assert.rejects(request('command',{ids:['B']}));
  assert.equal(roundPools093(a).standard.remaining,2);
});

test('Power Drain uses current grapple, rounds Might per action, clamps pools and rejects repeats',async()=>{
  const {a,b,request}=setup();
  b.system.kiPool.value=3;
  assert.deepEqual(drain093(a.system,b.system,3),{ki:3,life:12,gain:3});
  await assert.rejects(request('powerDrain',{actions:1}));
  a.flags={grapple:{active:true,grappleId:'abc',role:'grappler',grappled:{actorId:'B'}}};
  await assert.rejects(request('powerDrain',{actions:1}));
  b.flags={grapple:{active:true,grappleId:'abc',role:'grappled',grappler:{actorId:'A'}}};
  await assert.rejects(request('powerDrain',{actions:4}));
  await request('powerDrain',{actions:3});
  assert.equal(b.system.lifePoints.value,12);
  assert.equal(b.system.kiPool.value,0);
  assert.equal(a.system.kiPool.value,25);
  assert.equal(roundPools093(a).standard.remaining,0);
  await assert.rejects(request('powerDrain',{actions:1}));
});

test('Movement charges Ki, consumes Capacity and stops at two uses',async()=>{
  const {a,tokens}=setup();
  globalThis.Dialog={wait:async()=>({distance:4,cost:6,valid:true,rapidCost:0})};
  for(let i=0;i<3;i++) await runManeuverAction('movement',{actor:a,token:tokens[0]});
  assert.equal(a.system.kiPool.value,10);
  assert.equal(a.system.status.capacitySpent,12);
  assert.equal(roundPools093(a).standard.remaining,1);
  assert.throws(()=>costUpdate(a,'movement','Movement',1,12));
});

test('Blockade refunds only the declared movement, debits defender and clears on turn change',async()=>{
  const {a,b,request}=setup();
  const results=[9,4];
  globalThis.Roll=class{async evaluate(){return {total:results.shift()};}};
  await b.update(costUpdate(b,'movement','Movement',1,6,'standard',{moveId:'m',moveTurn:turnId093(),originX:0,originY:0,tokenUuid:'Token.B',rapid:true}));
  assert.equal(rapidMovement093(b.system),true);
  await request('blockade',{targetId:'B',moveId:'m'});
  assert.equal(a.system.kiPool.value,18);
  assert.equal(roundPools093(a).counter.remaining,0);
  assert.equal(b.system.kiPool.value,22);
  assert.equal(b.system.status.capacitySpent,0);
  assert.equal(roundPools093(b).standard.remaining,3);
  assert.equal(movementBlocked093(b),true);
  assert.ok(!rapidMovement093(b.system));
  await assert.rejects(request('blockade',{targetId:'B',moveId:'m'}));
  game.combat.turn++;
  assert.equal(movementBlocked093(b),false);
});

test('Sudden Stop respects half Might, distance and collision damage',()=>{
  assert.equal(suddenStop093(7,8,4,8),null);
  assert.equal(suddenStop093(10,2,3,0),null);
  assert.deepEqual(suddenStop093(7,8,3,10),{distance:5,damage:5});
});

test('Condition Recovery excludes protected conditions and Exploit restores only removed stacks',()=>{
  const {a}=setup();
  const rows=['pinned','suffocating','transfigured','broken'].map(id=>({id,active:true,stacks:2}));
  assert.equal(clearConditions093(rows,2,rows.map(c=>c.id),3).removed.length,0);
  const result=clearConditions093(rows,2,['broken','@dot','broken'],2);
  assert.equal(result.rows.at(-1).stacks,1);
  a.system.conditions=result.rows;
  a.system.combatTabState.dotStacks=result.dot;
  const undo=undoRecovery093(a.system,result.removed);
  assert.deepEqual(undo['system.conditions'],rows);
  assert.equal(undo['system.combatTabState.dotStacks'],2);
});

test('Energy Cancel uses one Counter without consuming a Standard and cannot repeat',async()=>{
  const {a}=setup();
  globalThis.Dialog={wait:async()=>true};
  a.getFlag=()=>({active:true});
  let calls=0;
  for(let i=0;i<2;i++) await cancelCounter(a,{},()=>calls++);
  assert.equal(calls,1);
  assert.equal(roundPools093(a).counter.remaining,0);
  assert.equal(roundPools093(a).standard.remaining,3);
});

test('Spectator support is linked to the encounter and expires on exit',()=>{
  const {a,b,tokens}=setup();
  tokens.get=id=>tokens.find(t=>t.id===id);
  a.system.rules093State={spectator:'c',supportTarget:'B'};
  assert.equal(supportBonus093(b),1);
  a.system.rules093State.spectator='';
  assert.equal(supportBonus093(b),0);
});

test('HUD classifies priority maneuvers by official category',()=>{
  for (const id of ['disarm','terrain','powerDrain']) assert.equal(hudV2Action(id).tab,'standard');
  for (const id of ['suddenStop','energyCancel','blockade']) assert.equal(hudV2Action(id).tab,'counter');
  assert.equal(hudV2Action('maneuver:command').tab,'instant');
});

test('Terrain Lift spends one Standard, compares Force strictly and does not roll in 0.9.3',async()=>{
  for(const score of [6,7]){
    const {a,tokens}=setup();
    a.system.attributes.fo.modifier=score;
    a.setFlag=async()=>{};
    canvas.tokens.placeables=[tokens[0]];
    globalThis.Roll=class{constructor(){throw Error('unexpected roll');}};
    globalThis.Dialog={wait:async()=>({standardEnvironment:true,sourceType:'ground',hardness:2,attribute:'force',label:'Solo'})};
    const context={actor:a,token:tokens[0],groundPoint:{x:50,y:150}};
    const result=await terrainLift(context);
    assert.equal(result.success,score===7);
    assert.equal(roundPools093(a).standard.remaining,2);
    await terrainLift(context);
    assert.equal(roundPools093(a).standard.remaining,2);
  }
});

test('a failed Blockade grants Exploit and leaves the movement and its payment intact',async()=>{
  const {b,request,deps}=setup();
  let count=0;
  deps.registerExploitPending=async target=>{assert.equal(target,b); count++;};
  globalThis.Roll=class{async evaluate(){return {total:5};}};
  await b.update(costUpdate(b,'movement','Movement',1,6,'standard',{moveId:'m',moveTurn:turnId093(),originX:0,originY:0,tokenUuid:'Token.B'}));
  await request('blockade',{targetId:'B',moveId:'m'});
  assert.equal(count,1);
  assert.equal(b.system.kiPool.value,16);
  assert.equal(roundPools093(b).standard.remaining,2);
  await assert.rejects(request('blockade',{targetId:'B',moveId:'m'}));
});

test('movement card validates distance, walls, current turn and prior use before moving',async()=>{
  const {a,tokens}=setup();
  const token=tokens[0];
  Object.assign(token,{center:{x:50,y:50},w:100,h:100,checkCollision:()=>true});
  token.document.update=async pos=>Object.assign(token.document,pos);
  Object.assign(canvas,{grid:{size:100},dimensions:{rect:{contains:()=>true}}});
  await a.update(costUpdate(a,'movement','Movement',1,0,'standard',{distance:3,moveId:'move',moveTurn:turnId093(),originX:0,originY:0,tokenUuid:token.document.uuid}));
  let moved=0;
  const finish=x=>finishMovement(token,'move',turnId093,async()=>({x,y:50}),async()=>{moved++});
  await finish(250);
  token.checkCollision=()=>false;
  await finish(650);
  assert.equal(moved,0);
  await finish(250);
  assert.equal(token.document.x,200);
  await finish(150);
  assert.equal(moved,1);
});

test('temporary attack sources survive Condition Recovery reversal with original expiry',()=>{
  const {a}=setup();
  const rows=[{id:'broken',active:false,stacks:0,attackSources:[{id:'x',stacks:1,round:3}]}];
  const result=clearConditions093(rows,0,['broken'],1);
  assert.deepEqual(result.rows[0].attackSources,[]);
  a.system.conditions=result.rows;
  assert.deepEqual(undoRecovery093(a.system,result.removed)['system.conditions'],rows);
});

test('Disarm waits for an opposed roll before removing the selected weapon',async()=>{
  const {a,b,tokens}=setup();
  const blade={id:'sword',name:'Blade',system:{equipmentType:'weapon',worn:true},async update(data){this.system.worn=data['system.worn'];}};
  b.items=[blade];b.items.get=id=>b.items.find(i=>i.id===id);
  b.flags={};
  b.setFlag=async (_,path,value)=>{b.flags[path]=value;};
  b.getFlag=(_,path)=>path.startsWith('standardManeuverState.pendingActions.') ?
    b.flags['standardManeuverState.pendingActions'][path.split('.').at(-1)] : b.flags[path];
  game.user.targets=new Set([tokens[1]]);
  tokens[0].center={x:0,y:0}; tokens[1].center={x:100,y:0};
  globalThis.Dialog={wait:async()=>'sword'};
  const dice=[8,4];
  globalThis.Roll=class{async evaluate(){return {total:dice.shift(),dice:[]};}};
  await runManeuverAction('disarm',{actor:a,token:tokens[0]});
  assert.equal(blade.system.worn,true);
  const pending=b.flags['standardManeuverState.pendingActions'];
  assert.equal(Object.keys(pending).length,1);
  await respondSyntheticGrappleClash(b,Object.keys(pending)[0],'dodge');
  assert.equal(blade.system.worn,false);
  assert.equal(roundPools093(a).standard.remaining,2);
});

test('Combat Recovery can trade LP for Steadfast and spend the remaining Standard on Spectate', async()=>{
  const {a,tokens}=setup();
  a.system.aptitudes={steadfastBonus:1};
  a.system.customBuffs=[];
  a.system.conditions=[{id:'broken',stacks:2,active:true}];
  a._source={system:structuredClone(a.system)};
  canvas.tokens.placeables=[tokens[0]];
  game.combat.combatants=[tokens[0]];
  const choices=[{actions:2,condition:true,spectate:true},['broken','broken']];
  globalThis.Dialog={wait:async()=>choices.shift()};
  globalThis.Roll=class{async evaluate(){return {total:7,dice:[]};}};
  const flag=await runManeuverAction('combatRecovery',{actor:a,token:tokens[0]});
  assert.equal(flag.removed.length,2);
  assert.equal(a.system.lifePoints.value,24);
  assert.equal(a.system.kiPool.value,29);
  assert.equal(a.system.conditions[0].active,false);
  assert.equal(roundPools093(a).standard.remaining,0);
  assert.equal(a.system.rules093State.spectator,'c');
  assert.equal(validateActionUse(a,{attacking:true,notify:false}).ok,false);
});
