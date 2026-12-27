import test from 'node:test';
import assert from 'node:assert/strict';
import { progression093 } from '../module/rules/progression-v093.mjs';
import { monsterView, offenseStacks, attackOptions, foundationModifiers, nearCritical } from '../module/rules/character-options-v093.mjs';
import { roundPools093 } from '../module/rules/actions-v093.mjs';
import { weaponLimit093 } from '../module/helpers/weapon-state.mjs';
import { combatMathMethods } from '../module/sheets/character/combat-math.mjs';
import { resolveAttackRolls } from '../module/automation/scripts/combat/attack/rolls.js';
import { chargeLimit093, signatureEnergyCharges093, validateTechniqueUsage093 } from '../module/rules/techniques-v093.mjs';
import { normalizeCharacterImport } from '../module/rules/character-import-v093.mjs';
import { fireContains, burningSquare, ignite } from '../module/rules/elemental-fire-v093.mjs';
import { getAreaSpec } from '../module/automation/scripts/area-attack.js';
import { leadUpIssue } from '../module/automation/scripts/combat/attack/lead-up.js';
import { finishAttackEffects } from '../module/automation/scripts/combat/attack/effects.js';
import { CATALOGS_093 } from '../module/rules/catalogs-v093.mjs';

const custom = 'r093_monster_custom_monstrosity';
const quick = 'r093_earthlings_quick_to_master';
const base = () => ({ rulesVersion: '0.9.3', race: 'earthling', level: 2, tier: 2, baseTier: 1, talents: [], racialTraits: [quick,custom],
  racialOptionSelections: { [custom]: { bestial: 'bestial_extra_limbs', monster: 'Unrelenting', combat: 'strike' } } });

test('Quick to Master grants 5 per earned Skill Improvement, never for a future row or duplicate trait', () => {
  const sys = base();
  sys.racialTraits.push(quick);
  const rows = [1,2,3].map(level => ({ level, perkType:'skill_improvement' }));
  assert.equal(progression093(sys,rows).totalTP,50);
  sys.effectTracking = {enabledPassives:{racial_primary_quick_to_master_1:false}};
  assert.equal(progression093(sys,rows).totalTP,40);
});

test('Custom Monstrosity derives choices without writing permanent bonuses', () => {
  const system = base(), actor = {system};
  const view = monsterView(system);
  assert.equal(view.bestialChoices.find(o=>o.selected).name,'Extra Limbs');
  assert.equal(view.unrelenting,true);
  assert.equal(view.combat,'strike');
  assert.equal(weaponLimit093(system),4);
  assert.equal(offenseStacks(system,5),1);
  assert.equal(roundPools093(actor).counter.remaining,2);
  system.combatTabState = { rounds: [{ actions:[{effectiveType:'instant',dbuArmsAttack:true}] }] };
  assert.equal(roundPools093(actor).counter.remaining,0);
  assert.equal(roundPools093(actor).standard.remaining,3);
  system.racialTraits = [];
  assert.equal(weaponLimit093(system),2);
  assert.equal(monsterView(system).unrelenting,false);
  assert.equal(offenseStacks(system,5),2);
});

test('Focused Foundation and Favored Element apply once and honor changes to the saved option', () => {
  const system = base(), attack = {foundation:'Magic',profile:'Elemental (Fire)'};
  system.talents = ['r093_archetype_focus','r093_precision_kata','r093_elementalist'];
  system.talentSelections = { archetypeFocusFoundation:'Magic', favoredForce:true, elementalist:attack.profile };
  system.racialOptionSelections[quick] = {3:'Way of the Elements',elementalProfiles:{3:attack.profile}};
  assert.deepEqual(foundationModifiers(system,attack,2),{ strike:2,wound:6,force:true });
  assert.equal(combatMathMethods._calcCombatCTs(system,attack).strikeCT,9);
  assert.equal(combatMathMethods._calcCombatCTs(system,{foundation:'Energy'}).strikeCT,10);
  system.talents = [];
  assert.equal(foundationModifiers(system,attack,2).wound,4);
  system.racialOptionSelections[quick][3]='Way of the Mystic';
  assert.equal(foundationModifiers(system,attack,2).wound,0);
});

test('Artful Strike and Bruising Wound use distinct limits and crit dice. Precision Kata and Cutting see the promoted crit', async () => {
  const system=base();
  system.talents=['r093_artful_strike','r093_bruising_wound','r093_precision_kata','r093_archetype_focus'];
  system.talentSelections={archetypeFocusFoundation:'Energy'};
  const sheet={...combatMathMethods,actor:{system}};
  assert.equal(sheet._critExtraFormula(1,'strike'),'1d8');
  assert.equal(sheet._critExtraFormula(1,'wound'),'1d8');
  const die=result=>({dice:[{faces:10,results:[{result}]}],total:result});
  globalThis.Roll=class { static fromData(data){return data;} async evaluate(){this.total=4;return this;} };
  const resolve=()=>resolveAttackRolls({ actor:{system},sheet,choice:{tier:2,baseTier:1,expectedAttackNum:1,
    preExistingDimPenalty:0,blueprintRound:'C:1',selection:{strikeBotch:1,woundBotch:1},source:{profile:'Cutting',foundation:'Energy',strikeCT:9,woundCT:5}},
    modifiers:{chosenDamageCategory:'Direct'},bonuses:{},reveal:{strikeRollData:die(8),woundRollData:die(4)} });
  const result=await resolve();
  assert.equal(result.strikeCrit,true);
  assert.equal(result.chosenDamageCategory,'Lethal');
  assert.equal(result.woundTotal,12);
  system.rules093State={attackUses:{strike:'C:1',wound:'C:1'}};
  assert.equal((await resolve()).strikeBotch,true);
  assert.equal((await resolve()).woundCrit,false);
  assert.ok(nearCritical(system,'wound',4,5,'C:2'));
});

test('Enhanced Fist respects Power Shot cap and Low Penetration',()=>{
  const sys=base(), attack={key:'tech_1',foundation:'Physical'};
  sys.talents=['r093_enhanced_fist'];
  assert.ok(attackOptions(sys,attack,'C:1').enhanced);
  attack.advantages=[{name:'Power Shot',ranks:3}];
  assert.ok(!attackOptions(sys,attack,'C:1').enhanced);
  attack.advantages=[]; attack.disadvantages=[{name:'Low Penetration'}];
  assert.ok(!attackOptions(sys,attack,'C:1').enhanced);
});

test('Ultimate gains threshold charges, a higher cap and per-technique encounter limit',()=>{
  const tech={type:'Ultimate',id:1,profile:'Simple',baseEnergyCharges:2};
  const system={...base(),signatureTechniques:[tech],thresholds:{crossedCount:2},combatTabState:{rounds:[{actions:[{source:'tech_1'}]},{actions:[]}]}};
  assert.equal(signatureEnergyCharges093(tech,system),4);
  assert.equal(chargeLimit093(system,'tech_1'),8);
  assert.equal(validateTechniqueUsage093({system},tech).ok,false);
});

test('JSON resolves named traits, talents and modifiers, preserving granted ranks and canonical ids',()=>{
  const data=normalizeCharacterImport({system:{racialTraits:[{name:'Quick to Master'}],talents:['Precision Kata'],signatureTechniques:[
    {advantages:[{name:'weapon assisted',freeRanks:1,grantSource:'Weapon Style'}],disadvantages:{'Lead Up':1}}]}});
  assert.deepEqual(data.system.racialTraits,[quick]);
  assert.deepEqual(data.system.talents,['r093_precision_kata']);
  assert.match(CATALOGS_093.talents.find(t=>t.id==='r093_precision_kata').prerequisites,/Insight Score of 5/);
  const tech=data.system.signatureTechniques[0];
  assert.equal(tech.advantages[0].freeRanks,1);
  assert.equal(tech.advantages[0].tpCost,2);
  assert.equal(tech.disadvantages[0].tpCost,-6);
  assert.deepEqual(normalizeCharacterImport(structuredClone(data)),data);
});

test('Widespread Assault Sphere uses a remote Standard origin. Lead Up checks the previous hit and opponent',()=>{
  globalThis.CONFIG={DBU:{rulesVersion:'0.9.3'}};
  const spec=getAreaSpec({profile:'Simple',advantages:[{name:'Widespread Assault',notes:'Sphere'}]});
  assert.equal(spec.shape,'circle'); assert.equal(spec.magnitude,1); assert.equal(spec.centeredOnAttacker,false);
  const flags={dbuAttackData:{attackerId:'A',profile:'Simple'},dbuCombatRevealed:true,dbuDefenseStates:{B:{hiddenOutcome:{damageDefense:'directHit'}}}};
  globalThis.game={messages:new Map([['M',{getFlag:(_,field)=>flags[field]}]])};
  const actor={id:'A',system:{...base(),combatTabState:{rounds:[{actions:[{dbuMessageId:'M'}]}]}}};
  const choice={source:{disadvantages:[{name:'Lead Up',notes:'Simple'}]}};
  assert.equal(leadUpIssue(actor,choice,[{actor:{id:'B'}}]),'');
  assert.ok(leadUpIssue(actor,choice,[{actor:{id:'C'}}]));
});

test('Aflame stays at the original square and expires before the attacker starts their next turn', async()=>{
  let areas=[];
  const combat={id:'C',round:1,getFlag:()=>areas,setFlag:(_,k,value)=>{areas=value;}};
  globalThis.game={user:{isGM:true},combat};
  const token={id:'B',parent:{id:'S',grid:{size:100}},width:1,height:1,x:100,y:0};
  await ignite({profile:'Elemental (Fire)',profileRules093:true,attackerRef:{sceneId:'S',tokenId:'A'},combatId:'C'},token);
  assert.ok(fireContains(areas[0],token));
  assert.ok(!fireContains(areas[0],{...token,x:200}));
  assert.equal(await burningSquare(combat,{...token,id:'A'},'start'),false);
  assert.equal(areas.length,0);
});

test('Archetype Focus refunds once when both rolls crit. Multiple Arms adds one defense stack', async()=>{
  const system={...base(),kiPool:{value:1,max:10},talents:['r093_archetype_focus'],talentSelections:{archetypeFocusFoundation:'Physical'}};
  let refund, count;
  const actor={system,update:data=>{refund=data['system.kiPool.value'];}};
  const target={system:{combatTabState:{roundDodgeCount:1}},update:data=>{count=data['system.combatTabState.roundDodgeCount'];}};
  globalThis.game={user:{isGM:true},actors:new Map([['A',actor],['B',target]])};
  await finishAttackEffects({profileRules093:true,attackerId:'A',foundation:'Physical',strikeCritical:true,woundCritical:true,attackerBaseTier:1},
    {B:{hiddenOutcome:{damageDefense:'guard'}}},'m');
  assert.equal(refund,3);assert.equal(count,2);
});

test('linked equivalents are ignored while independent buffs and saved values remain intact', async () => {
  const { linkedCatalogBuffs } = await import('../module/helpers/custom-buffs.mjs');
  const system=base();
  const buffs = [{effect:'TP per Skill Improvement',flat:5,active:true},{effect:'TP per Skill Improvement',flat:2,active:true}];
  const actor={system,getFlag:()=>({traits:{[quick]:buffs}})};
  assert.deepEqual(linkedCatalogBuffs(actor),[buffs[1]]);
  assert.equal(buffs.length,2);
  system.effectTracking={enabledPassives:{racial_primary_quick_to_master_1:false}};
  assert.deepEqual(linkedCatalogBuffs(actor),buffs);
});

test('Last Resort requires Injured, a signature, the trait and an unused encounter activation',()=>{
  const system=base(), attack={key:'tech_1',foundation:'Physical'};
  system.racialTraits.push('r093_earthlings_last_resort');
  assert.ok(!attackOptions(system,attack,'C:1').lastResort);
  system.thresholds={injured:{crossed:true}};
  assert.ok(attackOptions(system,attack,'C:1').lastResort);
  assert.ok(!attackOptions(system,{key:'ref_0'},'C:1').lastResort);
  system.combatTabState={resourceUsage:{encounter:{lastResort:1}}};
  assert.ok(!attackOptions(system,attack,'C:2').lastResort);
});

test('Favored Technique grants are personal, respect dependencies and do not change purchased ranks', async()=>{
  const { withFavorite093, grantChoices093, techniqueKiCost093 }=await import('../module/rules/techniques-v093.mjs');
  const s=base(), t={id:5,profile:'Combination',foundation:'Physical',advantages:[{name:'Accurate',ranks:1}]};
  s.talents=['r093_favored_technique'];
  s.talentSelections={favoredTechnique:'5',favoredAdvantage:'Accurate'};
  const effective=withFavorite093(t,s);
  assert.equal(effective.advantages[0].ranks,2);
  assert.equal(effective.advantages[0].freeRanks,1);
  assert.equal(techniqueKiCost093(effective,{system:s}).finalKP, techniqueKiCost093(t,{system:s}).finalKP);
  assert.equal(signatureEnergyCharges093(t,s),1);
  assert.equal(signatureEnergyCharges093({...t,id:6},s),0);
  assert.equal(withFavorite093(t,base()),t);
  assert.equal(t.advantages[0].ranks,1);
  assert.ok(!grantChoices093(t,s).includes('Rebound'));
});

test('Technician, Quick to Master, Balanced Warrior and United Attack respect separate limits', async()=>{
  const {signatureForUse093,technicianUnited093,techniqueKiCost093,attackReferenceKiCost093}=await import('../module/rules/techniques-v093.mjs');
  const s=base(), t={id:1,name:'Test',foundation:'Physical',profile:'Combination',disadvantages:[{name:'Inefficiency',ranks:1}]};
  s.signatureTechniques=[t];
  const source={key:'tech_1',energyCharges:0};
  const cost=()=>techniqueKiCost093(t,{system:s}).finalKP;
  const initial=cost();
  s.racialTraits.push('r093_mutation_technician');
  assert.equal(cost(),initial-1);
  s.talents=['r093_balanced_warrior'];
  assert.equal(cost(),initial-2);
  assert.equal(attackReferenceKiCost093(t,s),2);
  const choice={quickMaster:'charge',technicianIgnore:true};
  assert.equal(signatureForUse093(s,source,'C:1',choice).charges,2);
  s.rules093State={attackUses:{technician:'C:1'}};
  assert.ok(signatureForUse093(s,source,'C:1',choice).issue);
  assert.equal(signatureForUse093(s,source,'C:1',{quickMaster:'charge'}).charges,1);
  s.combatTabState={resourceUsage:{encounter:{technicianIgnore:1}}};
  assert.ok(signatureForUse093(s,source,'C:2',choice).issue);
  assert.equal(signatureForUse093(s,source,'C:2',{}).charges,1);
  assert.ok(signatureForUse093(s,{...source,energyCharges:7},'C:2',{quickMaster:'charge'}).issue);
  assert.equal(technicianUnited093(s,s,'tech_1').cost,initial-6);
  s.combatTabState.resourceUsage.encounter.technicianUnited=1;
  assert.equal(technicianUnited093(s,s,'tech_1'),null);
});

test('Part Beast and Custom Monstrosity keep individual options without granting duplicate Extra Limbs',()=>{
  const s=base();
  s.racialTraits.push('r093_beast_man_part_beast');
  s.racialOptionSelections.r093_beast_man_part_beast={first:'bestial_build',second:'bestial_extra_limbs'};
  s.transformationMeta={mutationState:{bestialTraitConfig:{bestial_build:{option:'slender'}}}};
  const view=monsterView(s);
  assert.equal(view.bestial.length,2);
  assert.ok(view.fields.find(f=>f.label==='Bestial Build').options.find(o=>o.id==='slender').selected);
  assert.ok(view.bestialChoices.some(o=>o.name==='Winged Beast'));
  assert.ok(view.unrelenting && view.multipleArms);
});

test('Technique restrictions consider granted areas, incompatible shapes, ranks and skill prerequisites', async()=>{
  const {validateTechnique093}=await import('../module/rules/techniques-v093.mjs');
  const system=base();
  system.skills={bluff:{rank:1}};
  const t={foundation:'Energy',profile:'Beam',advantages:[{name:'Homing',ranks:1}],disadvantages:[{name:'Hostile Chase'}]};
  const issues=()=>validateTechnique093(t,system).issues.join(' ');
  assert.match(issues(),/Homing 2/);
  t.advantages[0].ranks=2;
  assert.equal(issues(),'');
  t.advantages.push({name:'Widespread Assault',notes:'Sphere'});
  assert.match(issues(),/Homing exige/);
  t.advantages=[{name:'Controlled Blast'}];
  t.disadvantages=[];
  t.profile='Clearing';
  assert.match(issues(),/Controlled Blast/);
  t.profile='Blast';
  assert.equal(issues(),'');
  t.advantages=[{name:'Trick Attack'}];
  assert.match(issues(),/Acrobatics/);
  system.skills.bluff.rank=2;
  assert.equal(issues(),'');
});

test('Dodge, Parry and Power Flare share the corresponding attack triggers, never spending them on a normal critical', async t => {
  const { createDefenseCore } = await import('../module/automation/scripts/combat/defense-core.js');
  const system = { ...base(), tier:1, combatTabState:{currentRound:1}, rules093State:{attackUses:{}},
    talents:['r093_artful_strike','r093_bruising_wound','r093_cunning_dodge'] };
  const actor = { system, items:[], async update(changes) {
    for (const [key,value] of Object.entries(changes)) {
      if (key.startsWith('system.rules093State.attackUses.')) system.rules093State.attackUses[key.split('.').at(-1)] = value;
    }
  }};
  const sheet = {...combatMathMethods, actor, _trackerDodge:{formula:'1d10',ct:9}, _calcCombatCTs:()=>({strikeCT:9,woundCT:9})};
  const { dbuRollDodge, dbuRollDefend } = createDefenseCore({ dbuPrepareSheet:async()=>sheet, dbuRecordDefend:async()=>1 });
  const old = globalThis.Roll;
  t.after(()=>{globalThis.Roll=old;});
  let natural = 9;
  globalThis.Roll = class {
    constructor(formula) {
      this.formula=formula;
      this.total=formula==='1d10' ? natural : 3;
      this.dice=[{results:[{result:this.total}]}];
    }
    async evaluate(){return this;}
    toJSON(){return {formula:this.formula,total:this.total};}
  };
  const dodge = () => dbuRollDodge(actor,{silent:true});
  const defend = kind => dbuRollDefend(actor,kind,{},0,{silent:true});
  assert.equal((await dodge()).rollData[1].formula,'1d8');
  assert.deepEqual(system.rules093State.attackUses,{});
  natural = 7;
  assert.equal((await dodge()).critical,false);
  natural = 8;
  assert.equal((await dodge()).label,' · Cunning Dodge');
  assert.equal((await dodge()).critical,false);
  assert.equal((await defend('parry')).label,' · Artful Strike');
  assert.equal((await defend('powerFlare')).label,' · Bruising Wound');
  assert.equal(nearCritical(system,'strike',8,9,'sheet:1'),false);
  assert.equal(nearCritical(system,'wound',8,9,'sheet:1'),false);
  system.combatTabState.currentRound++;
  system.rules093State.attackUses.strike='sheet:2';
  assert.equal((await defend('parry')).rollData.length,1);
  assert.equal((await dodge()).critical,true);
  system.effectTracking={enabledPassives:{talent_r093_cunning_dodge_2:false}};
  system.combatTabState.currentRound++;
  assert.equal((await dodge()).critical,false);
  assert.equal(sheet._critExtraFormula(1,'dodge'),'1d8');
});
