import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeRevealCore } from '../module/automation/scripts/combat/reveal-core.js';
import { privateRollJournal, sealRoll, openRoll } from '../module/automation/scripts/core/private-rolls.js';
import { playerHost, coordinatesCard } from '../module/automation/scripts/core/combat-coordinator.js';
import { defenseNeedsGM } from '../module/automation/scripts/combat/gm-defense.js';
import { impactPlan, confirmImpact, renderImpact } from '../module/automation/scripts/combat/player-damage.js';

function setup() {
  const host = { id:'host', active:true, isGM:false };
  const users = [host, {id:'alice',active:true}, {id:'bob',active:true}];
  users.get = id => users.find(u => u.id === id);
  const actors = new Map(users.map(u => [u.id, { id:u.id, name:u.id, system:{}, testUserPermission: user => user.id === u.id }]));
  globalThis.game = { users, user:host, world:{id:'world'}, actors, messages:new Map() };
  globalThis.foundry = {utils:{deepClone:structuredClone,hasProperty:()=>false}};
  globalThis.ui = {notifications:{info(){},error:assert.fail}};
  globalThis.DBU_BOOTSTRAP = {};
  const events = {};
  globalThis.Hooks = { on(name,fn){ (events[name] ??= []).push(fn); } };
  globalThis.document = {addEventListener(){},createElement:()=>({innerHTML:'', querySelector:()=>null,querySelectorAll:()=>[]})};
  const world = {dbuUnifiedAttackCard:true,dbuCombatRevealed:false,dbuDefenseStates:{}};
  const card = {id:'card',author:host,flags:{world},content:'locked',
    getFlag(scope,key){return this.flags[scope]?.[key];},
    async update(changes){
      for(const [path,value] of Object.entries(changes)){
        const keys=path.split('.');
        let obj=this;
        while(keys.length>1) obj=obj[keys.shift()] ??= {};
        obj[keys[0]]=structuredClone(value);
      }
      return this;
    }
  };
  game.messages.set(card.id,card);
  return {host,world,card,events,users};
}

test('without a GM only the attacker coordinates, waits for both owners, reveals and opens Intervene once',async()=>{
  const {host,world,card,events,users}=setup();
  const store=await privateRollJournal();
  world.dbuAttackData=await sealRoll(store,card.id,{
    attackerId:host.id,attackerTier:1,attackName:'Combo',profile:'Combination',strikeTotal:9,
    targetActorIds:['alice','bob'],strikeCT:10,woundCT:10,baseWoundTotal:0,
    homing:{ranks:1,strikeFormula:'1d10'},combination:{strikeFormula:'1d10',woundFormula:'1d10'}
  },{revealedHtml:'payment'});
  assert.equal(world.dbuAttackData.homing,undefined);
  assert.equal(world.dbuAttackData.combination,undefined);
  assert.equal(playerHost(card),host.id);
  assert.equal(defenseNeedsGM(card),false);
  game.user=users[1];
  assert.equal(coordinatesCard(card),false);
  assert.throws(()=>openRoll(structuredClone(world.dbuAttackData),card));
  game.user=host;
  let rolls=0;
  globalThis.Roll=class {
    constructor(){this.total=13;this.dice=[{faces:10,results:[{result:7}]}];}
    async evaluate(){rolls++;return this;}
    toJSON(){return {total:this.total};}
    static fromData(){return new this();}
  };
  const results=[];
  initializeRevealCore({DBU_SYSTEM_ID:'DBU-MRR-OLD',dbuEsc:String,
    dbuDefenseResult:async defender=>results.push(defender.id),
    dbuGetUnitedAttackContributions:()=>[{actorName:'Ally',attr:'FO',bonus:2,wager:0}],
    dbuApplyDamage:()=>assert.fail('damage before Intervene')
  });
  const send=async(sender,packet)=>{
    const msg={whisper:[host.id], getFlag:()=>({target:host.id,channel:'defense',packet:{messageId:card.id,...packet}})};
    for(const fn of events.createChatMessage) await fn(msg,{},sender);
  };
  await send('alice',{type:'dbuRefreshUnitedAttack',supporterId:'alice'});
  assert.equal(world.dbuAttackData.unitedAttackBonus,2);
  const defend=(sender,defenderId)=>send(sender,{type:'dbuUpdateDefenseCard',defenderId,status:'waiting',
    hiddenOutcome:{name:'Dodge',defenseType:'dodge',total:11}});
  await defend('bob','alice');
  assert.equal(world.dbuDefenseStates.alice,undefined);
  await defend('alice','alice');
  assert.equal(rolls,0);
  assert.equal(world.dbuCombatRevealed,false);
  assert.deepEqual(results,[]);
  await defend('bob','bob');
  assert.equal(world.dbuCombatRevealed,true);
  assert.deepEqual(results,['alice','bob']);
  assert.equal(world.dbuAttackData.woundTotal,15);
  assert.equal(world.dbuAttackData.homingTargets.alice.attempts.length,1);
  assert.equal(world.dbuAttackData.combinationTargets.bob.bonus,6);
  assert.equal(world.dbuDefenseStates.bob.intervention.status,'pending');
  assert.equal(store.pages.get(card.id),null);
  const count=rolls;
  await defend('bob','bob');
  assert.equal(rolls,count);
  assert.equal(results.length,2);
});

test('all Intervene decisions precede damage, only the affected owner can acknowledge each hit and spill',async()=>{
  const {card,world,users}=setup();
  world.dbuAttackData={rollJournalId:'dbu-player-rolls'};
  const hit=status=>({damagePending:true,hiddenOutcome:{damageDefense:'none'},intervention:{status}});
  world.dbuDefenseStates={alice:hit('declined'),bob:hit('pending')};
  const plan=()=>impactPlan(world.dbuDefenseStates,'alice');
  assert.equal(plan(),undefined);
  world.dbuDefenseStates.bob.intervention.status='declined';
  assert.equal(plan().recipient,'alice');
  let gains=0;
  const confirm=(user,kind,spill)=>confirmImpact(card,{targetId:'alice',kind,spill,inflicted:4},user,async()=>gains++);
  await confirm(users[2],'normal');
  assert.equal(gains,0);
  await confirm(users[1],'normal');
  await confirm(users[1],'normal');
  assert.equal(gains,1);
  assert.equal(world.dbuIntervenePhaseComplete,false);
  world.dbuDefenseStates.alice=hit('wall');
  world.dbuDefenseStates.alice.intervention.intervenerId='bob';
  await confirm(users[2],'wall',3);
  assert.deepEqual(plan(),{recipient:'alice',kind:'spill',spill:3});
  await confirm(users[1],'spill');
  assert.equal(plan(),undefined);
});

test('a retried receipt never charges the defender twice',async()=>{
  const {card,world,users}=setup();
  game.user=users[1];
  const actor=game.actors.get('alice');
  let receipts={}, damage=0;
  Object.assign(actor,{isOwner:true,getFlag:()=>receipts,setFlag:async (s,k,v)=>{receipts=v;}});
  actor.system.lifePoints={value:50};
  world.dbuAttackData={rollJournalId:'dbu-player-rolls',woundTotal:7};
  world.dbuDefenseStates={alice:{damagePending:true,hiddenOutcome:{damageDefense:'none'},intervention:{status:'declined'}}};
  globalThis.DBU={applyDamage:async a=>{a.system.lifePoints.value-=7;damage++;}};
  let click;
  document.createElement=()=>({addEventListener:(name,fn)=>{click=fn;}});
  for(let i=0;i<2;i++){
    renderImpact({append(){}},card,'alice',world.dbuDefenseStates,{send:async packet=>assert.equal(packet.inflicted,7)});
    await click();
  }
  assert.equal(damage,1);
  assert.equal(actor.system.lifePoints.value,43);
});

test('pending dice survive a client reload and stay with the same host when the GM returns',async()=>{
  const {host,world,card,users}=setup();
  const data=new Map();
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)
  }});
  try {
    const store=await privateRollJournal();
    world.dbuAttackData=await sealRoll(store,card.id,{strikeTotal:9,baseWoundTotal:7},{});
    const {playerRollStore}=await import('../module/automation/scripts/core/player-rolls.js?reloaded');
    const fresh=playerRollStore().pages.get(card.id);
    assert.equal(JSON.parse(decodeURIComponent(fresh.text.content)).results.strikeTotal,9);
    const gm={id:'gm',active:true,isGM:true};
    users.push(gm);
    game.user=gm;
    assert.equal(coordinatesCard(card),false);
    assert.equal(playerRollStore().pages.get(card.id),null);
    game.user=host;
    assert.equal(coordinatesCard(card),true);
    await store.pages.get(card.id).delete();
    assert.equal(data.size,0);
    assert.equal(playerRollStore().pages.get(card.id),null);
  } finally {
    if(before) Object.defineProperty(globalThis,'localStorage',before);
    else delete globalThis.localStorage;
  }
});

test('confirmed defense handles spill and failed Distant Deflect automatically with the chat closed', async () => {
  const {authorizeImpact, resolveAuthorizedImpacts} = await import('../module/automation/scripts/combat/player-damage.js');
  for (const status of ['spill','distantDeflectFailed','declined','wall','deflectFailed']) {
    const {card,world,users,host}=setup();
    game.user=users[1];
    const actor=game.actors.get('alice');
    Object.assign(actor,{isOwner:true,getFlag:()=>null,setFlag:async()=>{}});
    actor.system.lifePoints={value:50};
    world.dbuCombatRevealed=true;
    world.dbuAttackData={rollJournalId:'dbu-player-rolls',woundTotal:7};
    const key=['wall','deflectFailed'].includes(status)?'bob':'alice';
    world.dbuDefenseStates={[key]:{damagePending:true,hiddenOutcome:{damageDefense:'none'},
      intervention:{status,intervenerId:'alice',spill:3}}};
    let applied=0, sent=0;
    const damage=async (a,attack)=>{assert.equal(a,actor);assert.equal(attack.woundTotal,status==='spill'?3:7);applied++;return {spill:0};};
    globalThis.DBU={applyDamage:damage};
    const handlers={prepared:damage,wall:(a,protectedActor,attack)=>damage(a,attack),upgrade:()=> 'direct',send:async()=>sent++};
    await resolveAuthorizedImpacts(card,host.id,handlers);
    assert.equal(applied,0);
    authorizeImpact(card,key,({wall:'wall',deflectFailed:'deflect',declined:'decline'})[status]||'defense','alice');
    await resolveAuthorizedImpacts(card,'other',handlers);
    assert.equal(applied,0);
    await resolveAuthorizedImpacts(card,host.id,handlers);
    await resolveAuthorizedImpacts(card,host.id,handlers);
    assert.equal(applied,1,status);
    assert.equal(sent,1,status);
  }
});
