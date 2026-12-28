import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGS_093 } from '../module/rules/catalogs-v093.mjs';
import { registerConfig } from '../module/helpers/config.mjs';
import { installRules093 } from '../module/rules/config-v093.mjs';
import { roundPools093, convertStandardToCounter093 } from '../module/rules/actions-v093.mjs';
import { awakeningAMB, martialDie } from '../module/rules/path-to-power-v093.mjs';
import { signatureEnergyCharges093, validateTechnique093, validateTechniqueUsage093, techniqueKiCost093, signatureUseIssue093, concentratedStrikeCharge093, mandatoryChargeReleaseUses093 } from '../module/rules/techniques-v093.mjs';
import { applyRacial093, applyRacialAttribute093, applyCatalogPassives093 } from '../module/rules/runtime-v093.mjs';
import { applyLegendRealized093, newLevelOfPower093 } from '../module/rules/transformations-v093.mjs';

function applyUpdate(object, updates) {
  for (const [path,value] of Object.entries(updates)) {
    const parts=path.split('.'); let into=object;
    while(parts.length>1) { const key=parts.shift(); into[key] ??= {}; into=into[key]; }
    into[parts[0]]=structuredClone(value);
  }
}
class ActorStub { constructor(system) { this.system=system; this.uuid='Actor.a'; this.items=[]; } async update(updates) { applyUpdate(this,updates); } }
class SheetStub {
  constructor(actor) { this.actor=actor; this.isEditable=true; }
  activateListeners() {}
  async _updateObject(event, formData) { return this.actor.update(formData); }
}
class DialogStub {
  static lastRendered;
  static async wait() { return 'strike'; }
  static async confirm() { return true; }
  constructor(data, options) { this.data=data; this.options=options; }
  render() { DialogStub.lastRendered=this; }
}
globalThis.Actor=ActorStub; globalThis.ActorSheet=SheetStub;
globalThis.Dialog=DialogStub;
globalThis.foundry={ utils:{deepClone:structuredClone,
  escapeHTML: text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
} };
globalThis.CONFIG={DBU:{}}; registerConfig(); installRules093(CONFIG.DBU);
globalThis.ui={notifications:{warn:()=>{},info:()=>{}}};
globalThis.game={user:{isGM:true},combat:null,actors:new Map()};
const { applyCatalogDescriptions }=await import('../module/rules/catalog-descriptions.mjs');
const { DBUActor }=await import('../module/documents/actor.mjs');
const { DBUCharacterSheet }=await import('../module/sheets/character-sheet.mjs');
const { installRulesSheet093, transformationCanActivate093 }=await import('../module/rules/sheet-v093.mjs');
const { validateActionUse, standardActionBudget }=await import('../module/automation/scripts/action-economy.js');
const { dbuRecordDefend }=await import('../module/automation/scripts/core/round-tracker.js');
installRulesSheet093(DBUCharacterSheet);
function activeCombat(actor) {
  const combatant={actor}; game.combat={id:'combat',round:1,turn:0,started:true,combatant,combatants:[combatant]};
}
const technique=(extra={})=>({foundation:'Energy',profile:'Beam',advantages:[],disadvantages:[],...extra});

test('the racial factor picker shows race and general options and adds the selected trait manually', async () => {
  const original = globalThis.Handlebars;
  globalThis.Handlebars = { escapeExpression: value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;') };
  try {
    const actor = new ActorStub({ rulesVersion: '0.9.3', race: 'majin', racialTraits: ['existing-trait'] });
    const sheet = new DBUCharacterSheet(actor);
    await sheet._onAddTrait({ preventDefault() {}, currentTarget: { dataset: { racialFactors: '' } } });
    const { data } = DialogStub.lastRendered;
    assert.match(data.title, /Racial Factors — Majin/);
    assert.match(data.content, /Fatores da sua raça.*Assimilation.*Fatores gerais.*Armor Plating/s);
    assert.match(data.content, /Traces of Majin.*Troca Majin Regeneration/s);
    assert.doesNotMatch(data.content, /Mutant Core|Uncanny Monster/);
    const handlers = {};
    let search = '', listing = '';
    data.render({
      find(selector) {
        return selector === '.dbu-factor-search'
          ? { val: () => search, on: (event, callback) => handlers[event] = callback }
          : { html: value => listing = value };
      },
      on(event, selector, callback) { handlers[event] = callback; },
    });
    search = 'diluted';
    handlers.input();
    assert.match(listing, /Traces of Majin/);
    assert.doesNotMatch(listing, /Assimilation/);
    const selected = { currentTarget: { dataset: { traitId: 'r093_diluted_majin_traces_of_majin' } } };
    await handlers.click(selected);
    await handlers.click(selected);
    assert.deepEqual(actor.system.racialTraits, ['existing-trait', 'r093_diluted_majin_traces_of_majin']);
    assert.match(listing, /Na ficha/);
  } finally {
    globalThis.Handlebars = original;
  }
});

test('Difficult tracks individual mastery levels and displays the unlocked traits', async () => {
  const entry = Object.values(CATALOGS_093.transformations).find(form => form.name === 'Power Boost');
  const row = { id: 1, name: entry.name, catalogKey: entry.id, mastered: true, aspects: [] };
  const actor = new ActorStub({ rulesVersion: '0.9.3', transformations: [row] });
  const sheet = new DBUCharacterSheet(actor);
  const change = value => sheet._onTransformationFieldChange({
    currentTarget: { value, closest: () => null, dataset: { transIndex: '0', field: 'masteryLevel' } }
  });
  const view = () => {
    sheet._onViewTransformationTraits({ preventDefault() {}, currentTarget: { dataset: { transIndex: '0' } } });
    return DialogStub.lastRendered.data.content;
  };
  assert.match(view(), /Initial Power \(1\) · Liberada/);
  assert.match(view(), /High Power \(2\) · Requer maestria 2/);
  await change('2');
  assert.equal(actor.system.transformations[0].masteryLevel, 2);
  assert.match(view(), /High Power \(2\) · Liberada/);
  assert.match(view(), /Maximum Power \(3\) · Requer maestria 3/);
  await change('4');
  assert.equal(actor.system.transformations[0].masteryLevel, 2);
  await change('3');
  assert.match(view(), /Maximum Power \(3\) · Liberada/);
  await change('0');
  assert.equal(actor.system.transformations[0].mastered, false);
});

test('transformation details show current summaries and named options for previously saved forms', () => {
  const entry = Object.values(CATALOGS_093.transformations).find(form => form.name === 'Super Saiyan 1');
  const actor = new ActorStub({
    rulesVersion: '0.9.3',
    transformations: [{ catalogKey: entry.id, structuredTraits: [{ name: 'Legacy placeholder', effects: [] }] }],
  });
  new DBUCharacterSheet(actor)._onViewTransformationTraits({ preventDefault() {}, currentTarget: { dataset: { transIndex: '0' } } });
  const { data, options } = DialogStub.lastRendered;
  assert.ok(options.classes.includes('tf-traits-window'));
  assert.match(data.title, /Super Saiyan 1/);
  assert.match(data.content, /S-Cells.*Efeito 1.*4\+ stacks de Battle Born.*Efeito 2.*Power Up/s);
  assert.match(data.content, /Super Surger.*Super Speed.*Super Sturdy.*Super Specialist/s);
  assert.match(data.content, /Golden Power.*Duel Clashes.*Ki Surge/s);
  assert.match(data.content, /Regra completa no site/);
  assert.doesNotMatch(data.content, /Referência 0\.9\.3|Legacy placeholder/);
});

test('actual signature creation uses the full Profile floor and separate half-Profile usage floor',()=>{
  const tech=technique({advantages:[{name:'Efficiency',ranks:2,tpCost:15}],freeTP:20});
  const initial=techniqueKiCost093(tech);
  assert.equal(initial.tpFull,23); assert.equal(initial.creationKP,8); assert.equal(initial.finalKP,8);
  assert.equal(techniqueKiCost093(tech,{usageDiscount:8}).finalKP,4);
  assert.equal(techniqueKiCost093(tech,{usageDiscount:8,usageSurcharge:2}).finalKP,6);
  assert.equal(techniqueKiCost093(technique({profile:'Sphere'})).finalKP,null);
  assert.equal(techniqueKiCost093(technique({profile:'Blitz',foundation:'Physical'})).finalKP,4);
});
test('native and embedded actions share one budget and allow effects that change cost or timing',async()=>{
  const actor=new ActorStub({rulesVersion:'0.9.3',combatTabState:{rounds:[{roundNumber:1,actions:[{type:'attack'},{type:'movement'}]}]}});
  activeCombat(actor);
  assert.equal(standardActionBudget(actor).remaining,1);
  assert.equal((await convertStandardToCounter093(actor)).ok,true);
  assert.equal(roundPools093(actor).counter.remaining,2);
  assert.equal(validateActionUse(actor,{notify:false}).overBudget,true);
  assert.equal(validateActionUse(actor,{notify:false,limitBonus:1}).ok,true);
  assert.equal(validateActionUse(actor,{notify:false,effectiveType:'counter',isAttackTarget:true}).ok,true);
  game.combat.combatant={actor:{uuid:'other'}};
  assert.equal(validateActionUse(actor,{notify:false,limitBonus:1}).ok,true);
  assert.equal(validateActionUse(actor,{notify:false,limitBonus:1,timingOverride:true}).ok,true);
});
test('a defense recorded by the embedded module consumes one Counter Action, represented only once',async()=>{
  const actor=new ActorStub({rulesVersion:'0.9.3',tier:1,combatTabState:{rounds:[{roundNumber:1,actions:[]}]}});
  activeCombat(actor);
  await dbuRecordDefend(actor,'parry');
  assert.equal(roundPools093(actor).counter.spent,1);
  assert.equal(roundPools093(actor).counter.remaining,0);
  assert.equal(validateActionUse(actor,{notify:false,effectiveType:'counter',isAttackTarget:true}).overBudget,true);
  await convertStandardToCounter093(actor);
  assert.equal(validateActionUse(actor,{notify:false,effectiveType:'counter',isAttackTarget:true}).ok,true);
});
test('actual actor saving throw calculation grants Yardrat two racial saves',()=>{
  const actor=new DBUActor({rulesVersion:'0.9.3',race:'yardrat',attributes:{ag:{score:4},te:{score:3},in:{score:5},pe:{score:2}},combatStates:{},aptitudes:{}});
  actor._getSelfBenefitAura=()=>null; actor._getActiveAura=()=>null; actor._getBuffTotal=()=>0;
  actor._calculateSavingThrows(actor.system,2);
  assert.equal(actor.system.savingThrows.impulsive.bonus,6);
  assert.equal(actor.system.savingThrows.cognitive.bonus,7);
  assert.equal(actor.system.savingThrows.corporeal.bonus,3);
  assert.equal(actor.system.savingThrows.impulsive.proficient,true);
  assert.equal(actor.system.savingThrows.cognitive.proficient,true);
});
test('new Saiyan passives replace the old wager bonus and use actual Force Modifier',()=>{
  const traits=CATALOGS_093.racialTraits.saiyan;
  const id=name=>traits.find(t=>t.name===name).id;
  const sys={rulesVersion:'0.9.3',race:'saiyan',racialTraits:['Born for Battle','Blood of the Warrior','Powerful Physique','Warrior’s Pride','Saiyan Heritage'].map(id),racialOptionSelections:{[id('Saiyan Heritage')]:{'5':'Tailless'}},attributes:{fo:{score:8,modifier:2,totalScore:10}},aptitudes:{},status:{soak:0,healingSurge:'2d10+8',powerSurgeKi:20},battleBorn:{strike:1,dodge:0,wound:1},thresholds:{crossedCount:2},tracking:{powerStacks:2},savingThrows:{cognitive:{bonus:3}},transformations:[{active:true,transformationType:'enhancement_standard'}]};
  applyRacialAttribute093(sys,2); assert.equal(sys.attributes.fo.totalScore,12);
  applyRacial093(sys,2,1);
  assert.equal(sys.battleBorn.woundBonus,8); // 2 Born + 4 Blood + 2 Tailless.
  assert.equal(sys.status.soak,9); // 3 Physique + 4 Blood + 2 Tailless.
  assert.equal(sys.status.surgency,4);
  assert.equal(sys.status.powerSurgeKi,24);
  assert.equal(sys.savingThrows.cognitive.bonus,5);
  assert.equal(sys.aptitudes.bloodOfWarriorKiWagerThreshold,undefined);
});
test('compiled current passive honors the same toggle key used by the talent card',()=>{
  const talent=CATALOGS_093.talents.find(t=>t.name==='Focused Strike');
  assert.equal(talent.effects[0].mechanic.target,'strikeCTBonus');
  const sys={rulesVersion:'0.9.3',talents:[talent.id],aptitudes:{},status:{}};
  applyCatalogPassives093(sys,2,1); assert.equal(sys.aptitudes.strikeCTBonus,1);
  sys.aptitudes={}; sys.effectTracking={enabledPassives:{[`talent_${talent.id}_1`]:false}};
  applyCatalogPassives093(sys,2,1); assert.equal(sys.aptitudes.strikeCTBonus,undefined);
});
test('actual sheet delegates current KP and preserves permanent Awakening and slot constraints',()=>{
  const actor=new ActorStub({rulesVersion:'0.9.3',baseTier:1});
  const sheet=new DBUCharacterSheet(actor);
  assert.equal(sheet._calcTechKP(technique()).finalKP,10);
  assert.equal(transformationCanActivate093(actor,[{active:true,transformationType:'form_alternate'},{active:true,transformationType:'enhancement_transcendent'}]).ok,false);
  assert.equal(transformationCanActivate093(actor,Array.from({length:3},()=>({active:true,transformationType:'manifested_power',awakeningType:'Lesser'}))).ok,false);
  assert.equal(sheet._calcCombatCTs(actor.system,{profile:'Cutting'}).woundCT,5);
});
test('Legend Realized groups by Form type and Tier and doubles only for the current NLoP form',async()=>{
  const trans={id:1,name:'Form A',active:true,transformationType:'form_alternate',tierRequirement:'2+'};
  const actor=new ActorStub({rulesVersion:'0.9.3',tier:2,level:5,transformations:[trans],lifePoints:{max:100,value:1},kiPool:{max:100,value:1},transformationMeta:{enteredViaManeuver093:[1],nlopActiveEncounter:['Form A']}});
  const RollClass=class{async evaluate(){this.total=20;return this;}};
  assert.equal(await applyLegendRealized093(actor,trans,{RollClass}),true);
  assert.equal(actor.system.lifePoints.value,41);
  assert.equal(await applyLegendRealized093(actor,{...trans,id:2,name:'Form B'},{RollClass}),false);
  assert.equal(await applyLegendRealized093(actor,trans,{RollClass}),false);
});
test('New Level of Power rejects temporary Awakenings and multiple simultaneous benefits',async()=>{
  const a={id:1,name:'Awakening',active:true,transformationType:'manifested_power'};
  const actor=new ActorStub({transformations:[a],lifePoints:{max:101,value:1},kiPool:{max:51,value:1}});
  assert.equal((await newLevelOfPower093(actor,{...a,temporaryAwakening:true})).ok,false);
  assert.equal((await newLevelOfPower093(actor,a)).ok,true);
  assert.equal(actor.system.lifePoints.value,51);
  assert.equal(actor.system.kiPool.value,26);
  assert.equal((await newLevelOfPower093(actor,{...a,id:2,name:'Other'})).ok,false);
});

test('current Crushing and Cutting formulas preserve Force and use the reviewed Strike rules',()=>{
  const actor=new ActorStub({rulesVersion:'0.9.3',tier:1,baseTier:1,aptitudes:{haste:8,awareness:6},attributes:{fo:{totalScore:10},ma:{totalScore:8}},tracking:{},dicePools:{}});
  actor._getSelfBenefitAura=()=>null;
  const sheet=new DBUCharacterSheet(actor);
  const crushing=sheet._calcTechStrike({foundation:'Physical',profile:'Crushing'},actor.system,1).formula;
  const cutting=sheet._calcTechStrike({foundation:'Energy',profile:'Cutting'},actor.system,1).formula;
  assert.match(crushing,/\+10$/); assert.match(cutting,/\+14$/);
  assert.match(sheet._calcTechWound({foundation:'Physical',profile:'Crushing'},actor.system,1).formula,/\+10$/);
  assert.match(sheet._calcTechWound({foundation:'Energy',profile:'Beam'},actor.system,1).formula,/1d8/);
});

test('Attack Ref uses per-profile Wound CT in the preview', () => {
  const system = {
    rulesVersion: '0.9.3', level: 1, tier: 1, baseTier: 1,
    attackRefs: [{ foundation: 'Energy', profile: 'Cutting' }, { foundation: 'Energy', profile: 'Beam' }],
  };
  const sheet = new DBUCharacterSheet(new DBUActor(system));
  sheet.actor._getSelfBenefitAura = () => null;
  const context = {};
  sheet._prepareAttackRefData(context, system);
  assert.deepEqual(context.attackRefs.map(attack => [attack.strikeCT, attack.woundCT]), [[10, 5], [10, 10]]);
});

test('Dual Wielding Specialist adds current Tier to sheet, Basic Attack and Signature Strike with two usable equipped weapons', () => {
  const system = {
    rulesVersion: '0.9.3', level: 1, tier: 1, baseTier: 1,
    talents: ['r093_weapon_specialist', 'r093_dual_wielding_specialist'],
    aptitudes: { haste: Math.floor(3 / 2), awareness: 3 },
    attackRefs: [{ name: 'Simple', foundation: 'Physical', profile: 'Simple' }],
  };
  const actor = new DBUActor(system);
  actor._getSelfBenefitAura = () => null;
  const weapon = (name, worn) => ({ name, type: 'equipment', system: { equipmentType: 'weapon', weaponSize: 'standard', worn } });
  actor.items = [weapon('Sword', true), weapon('Spear', false)];
  const sheet = new DBUCharacterSheet(actor);
  const verifyStrike = expected => {
    system.aptitudes.strikeBuffTotal = 0;
    applyCatalogPassives093(system, system.tier, system.baseTier, actor.items);
    const context = {};
    sheet._prepareCombatRollsData(context, system);
    sheet._prepareAttackRefData(context, system);
    assert.equal(context.combatRolls.strike.total, `+${expected}`);
    assert.equal(context.attackRefs[0].strikeMod, expected);
    assert.ok(context.attackRefs[0].strikeFormula.endsWith(`+${expected}`));
    assert.ok(sheet._calcTechStrike(technique(), system, system.tier).formula.endsWith(`+${expected}`));
  };
  verifyStrike(4);
  actor.items[1].system.worn = true;
  verifyStrike(5);
  system.tier = 2;
  verifyStrike(6);
  actor.items[1].system.weaponLPDamage = 32;
  verifyStrike(4);
  system.talents = ['r093_weapon_specialist'];
  actor.items[1].system.weaponLPDamage = 0;
  verifyStrike(4);
});

test('Weapon talent passives respect size, count, Weapon Category and armed attack context', () => {
  const system = {
    rulesVersion: '0.9.3', level: 1, tier: 2, baseTier: 1,
    talents: ['r093_twin_weapon_specialist', 'r093_light_weapons_specialist', 'r093_heavy_weapons_specialist',
      'r093_iaijutsu_specialist', 'r093_critical_specialist', 'r093_variable_fighter', 'r093_variable_champion'],
    attackRefs: [{ foundation: 'Energy', profile: 'Beam' }, { foundation: 'Physical', profile: 'Simple', weaponEquipped: 'Sword' }],
  };
  const weapon = (name, weaponSize, weaponCategory) => ({ name, type: 'equipment',
    system: { equipmentType: 'weapon', worn: true, weaponSize, weaponCategory } });
  const sword = weapon('Sword', 'small', 'Sword');
  const dagger = weapon('Dagger', 'small', 'Sword');
  const bow = weapon('Bow', 'big', 'Bow');
  const actor = new DBUActor(system);
  actor._getSelfBenefitAura = () => null;
  const sheet = new DBUCharacterSheet(actor);
  const bonuses = items => {
    actor.items = items;
    system.aptitudes = {};
    applyCatalogPassives093(system, 2, 1, items);
    const apt = system.aptitudes;
    return [apt.strikeBuffTotal || 0, apt.woundBuffTotal || 0, apt.dodgeBuffTotal || 0,
      apt.unarmedAttackStrike || 0, apt.armedStrike || 0];
  };
  assert.deepEqual(bonuses([]), [0, 0, 2, 0, 0]);
  assert.deepEqual(bonuses([bow]), [2, 0, 0, 2, 2]);
  assert.deepEqual(bonuses([sword, dagger]), [0, 2, 0, 2, 0]);
  assert.deepEqual(bonuses([sword, bow]), [0, 0, 0, 2, 0]);
  assert.deepEqual(bonuses([sword]), [0, 4, 0, 2, 2]);
  const context = {};
  sheet._prepareAttackRefData(context, system);
  assert.deepEqual(context.attackRefs.map(attack => attack.strikeCT), [10, 9]);
  assert.equal(context.attackRefs[0].strikeMod, -2);
  assert.match(sheet._calcTechStrike(technique(), system, 2).formula, /-2$/);
  assert.equal(sheet._calcCombatCTs(system, { isWeapon: true }).strikeCT, 9);
});

test('actual native roll applies Clearing natural minimum and records the executed action once',async()=>{
  const messages=[];
  globalThis.ChatMessage={getSpeaker:()=>({}),create:async data=>{messages.push(data);return data;}};
  globalThis.Roll=class {
    constructor(formula){this.formula=formula;this.total=12;this.dice=[{results:[{result:2}]}];}
    async evaluate(){return this;} toJSON(){return {formula:this.formula,total:this.total};}
  };
  const actor=new ActorStub({rulesVersion:'0.9.3',tier:1,baseTier:1,kiPool:{value:30},status:{maxCapacity:20},combatTabState:{rounds:[{roundNumber:1,actions:[{type:'attack',source:'ref_0'}]}]}});
  actor._getActiveAura=()=>null; activeCombat(actor);
  const sheet=new DBUCharacterSheet(actor);
  sheet._trackerSourceGroups=[{sources:[{key:'ref_0',name:'Clearing',profile:'Clearing',foundation:'Energy',damageCat:'Standard',strikeFormula:'1d10+10',woundFormula:'1d10+10',strikeCT:10,woundCT:10}]}];
  const event={preventDefault(){},currentTarget:{dataset:{round:'1',actionIndex:'0'}}};
  game.user.id = 'gm';
  let page;
  game.journal = [{ id: 'journal', ownership: { default: 0, gm: 3 }, getFlag: () => 'gm',
    async createEmbeddedDocuments(_, [data]) { page = data; return [{ id: data._id }]; } }];
  foundry.utils.randomID = () => 'NativeAttackCard';
  await sheet._onRollTrackerAttack(event);
  assert.equal(messages.length,1);
  assert.equal(messages[0].flags['DBU-MRR-OLD'].attackReveal.strikeTotal, undefined);
  assert.equal(JSON.parse(decodeURIComponent(page.text.content)).reveal.strikeTotal, 15);
  assert.equal(actor.system.combatTabState.rounds[0].actions[0].rules093Executed,true);
  await sheet._onRollTrackerAttack(event);
  assert.equal(messages.length,1);
});

test('current defense costs use base Tier, free Flare/Counter, and Guard Down after discounts',async()=>{
  const { defendKiCost093 }=await import('../module/rules/defenses-v093.mjs');
  const system={rulesVersion:'0.9.3',tier:4,baseTier:2,aptitudes:{}};
  assert.equal(defendKiCost093(system,'powerFlare'),0);
  assert.equal(defendKiCost093(system,'crossCounter'),0);
  assert.equal(defendKiCost093(system,'guard',2),20);
  assert.equal(defendKiCost093({...system,baseTier:1,aptitudes:{guardKPReduction:2},conditions:[{id:'guardDown',active:true}]},'guard',1),10);
  const actor=new ActorStub(system),sheet=new DBUCharacterSheet(actor);
  system.damageCalc={incomingEC:2};
  assert.equal(sheet._calcGuardKiCost(system),20);
});

test('Warrior Pride Superior ignores penalties while preserving threshold count and raw conditions',()=>{
  const pride=CATALOGS_093.racialTraits.saiyan.find(t=>t.name==='Warrior’s Pride');
  const system={rulesVersion:'0.9.3',race:'saiyan',racialTraits:[pride.id],combatStates:{superior:true},lifePoints:{max:100,value:5},thresholds:{bruised:{},injured:{},critical:{}},status:{},conditions:[{id:'fatigued',active:true,stacks:2},{id:'impaired',active:true,stacks:1}]};
  const actor=new DBUActor(system);
  actor._calculateThresholds(system,2,1);
  assert.equal(system.thresholds.crossedCount,3);
  assert.equal(system.thresholds.penalties,0);
  assert.equal(actor._getConditionStacks(system,'fatigued'),0);
  assert.equal(system.conditions[0].stacks,2);
  system.combatStates.superior=false;
  actor._calculateThresholds(system,2,1);
  assert.equal(system.thresholds.penalties,3);
  assert.equal(actor._getConditionStacks(system,'fatigued'),2);
});

test('Dramatic Finisher includes the additional Super Profile cost and validates its configuration',async()=>{
  const { superProfileKiUnits093, SUPER_PROFILES_093 }=await import('../module/rules/super-profiles-v093.mjs');
  assert.equal(Object.keys(SUPER_PROFILES_093).length,12);
  const base=technique({type:'dramatic_finisher',superProfile:'Super Beam'});
  assert.equal(techniqueKiCost093(base).profileBaseKP,10); // Beam 8 + Super Beam 2.
  assert.equal(techniqueKiCost093(base).kpCost,13); // 12 TP -> 3(T).
  assert.equal(techniqueKiCost093(technique({type:'dramatic_finisher'})).ok,false);
  assert.equal(techniqueKiCost093({...base,profile:'Blast'}).ok,false);
  assert.equal(superProfileKiUnits093({superProfile:'Giga Flare',superProfileActions:2}),4);
  assert.equal(superProfileKiUnits093({superProfile:'Multi-Profile',profile:'Beam',secondaryProfile:'Blitz'}),1);
  assert.equal(superProfileKiUnits093({superProfile:'Multi-Profile',profile:'Beam',secondaryProfile:'Beam'}),null);
});

test('custom buffs accept saved aliases and combine active signed values using base and current Tier', () => {
  const system = {
    baseTier: 2,
    tier: 3,
    customBuffs: [
      { effect: '  strike   (ALL) ', active: true, flat: '5', bT: -2, T: 1 },
      { effect: 'Strike', active: false, flat: 100 },
      { effect: '', active: true, flat: 100 },
    ],
    _derivedBuffs: [{ effect: 'Strike', active: true, flat: 3 }],
  };
  const actor = new DBUActor(system);
  assert.equal(actor._getBuffTotal(system, 'Strike'), 7);
  assert.equal(actor._getBuffTotal(system, ''), 0);
});

test('Signature-only custom buffs reach Strike and Wound formulas and their Critical Targets', () => {
  const system = {
    rulesVersion: '0.9.3', baseTier: 2, tier: 2,
    combatStates: { superior: true },
    aptitudes: { superiorDiceSize: 1, attackingDamageCategory: 1, strikeCTBonus: -1 },
    dicePools: {
      signature: {
        strikeBonus: 5, woundBonus: 7, ctStrike: 2, ctWound: 1,
        topAll: 1, topWound: 1,
        diceAll: { d6: 1 }, diceWound: { d6: 2 },
      },
    },
  };
  const actor = new ActorStub(system);
  actor._getActiveAura = () => null;
  actor._getSelfBenefitAura = () => null;
  const sheet = new DBUCharacterSheet(actor);
  const tech = technique({ foundation: 'Physical', profile: 'Simple' });
  const strike = sheet._calcTechStrike(tech, system, 2).formula;
  const wound = sheet._calcTechWound(tech, system, 2);
  assert.equal(strike, '1d10+1d4+1d4+1d8+5+1d6');
  assert.equal(wound.formula, '1d10+1d4+1d4+1d4+1d8+7+3d6');
  assert.equal(wound.damageCat, 'Direct');
  assert.equal(sheet._calcTechCT(tech, system).strikeCT, 9);
  assert.equal(sheet._calcTechCT(tech, system).woundCT, 9);
  assert.equal(sheet._calcTechCT({ ...tech, profile: 'Cutting' }, system).woundCT, 5);
  assert.equal(sheet._calcCombatCTs(system).woundCT, 10);
});

test('attack Ki regular discounts respect the floor and no-cap discounts apply after it', async () => {
  const { attackKiWithBuffs, energyChargeDie, manualBuffEffect } = await import('../module/helpers/custom-buffs.mjs');
  assert.equal(attackKiWithBuffs(8, 4, { kiCostAttacks: -7 }), 4);
  assert.equal(attackKiWithBuffs(8, 4, { kiCostAttacks: -7, kiCostAttacksNoCap: -2 }), 2);
  assert.equal(attackKiWithBuffs(8, 4, { kiCostAttacksNoCap: -99 }), 0);
  assert.equal(energyChargeDie({ energyChargeDiceCategory: 1 }), 'd8');
  assert.equal(energyChargeDie({ energyChargeDiceCategory: 1, signatureEnergyChargeDiceCategory: 1 }, { signature: true }), 'd12');
  assert.equal(manualBuffEffect(' I’m being Bludgeoned '), true);
});

test('basic attacks use charged dice and damage category buffs, and the technique tab includes earned bonus TP', () => {
  const system = {
    rulesVersion: '0.9.3', level: 5, tier: 1, baseTier: 1,
    aptitudes: { energyChargeDiceCategory: 1, attackingDamageCategory: -1 },
    customBuffs: [{ effect: 'TP per Skill Improvement', active: true, flat: 3 }],
    attackRefs: [{ name: 'Beam test', profile: 'Beam', foundation: 'Energy', energyCharges: 1 }],
    progressionRows: [
      { level: 3, perkType: 'skill_improvement', tp: 2 },
      { level: 7, perkType: 'skill_improvement', tp: 2 },
    ],
  };
  const actor = new DBUActor(system);
  actor._getSelfBenefitAura = () => null;
  const sheet = new DBUCharacterSheet(actor);
  sheet._calcAurasTotalTP = () => 8;
  const context = {};
  sheet._prepareAttackRefData(context, system);
  sheet._prepareTechniquesData(context, system);
  assert.match(context.attackRefs[0].woundFormula, /\+2d8\b/);
  assert.equal(context.attackRefs[0].damageCat, 'Standard');
  assert.equal(context.tpTotal, 5);
  assert.equal(context.tpSpentAuras, 0);
  assert.equal(context.tpRemaining, 5);
});

test('PL1 awards six slots and 25 TP once and both tabs count earned TP identically', () => {
  const rows = structuredClone(CONFIG.DBU.progressionRows);
  const converted = rows.find(row => row.level === 1 && row.convertible);
  converted.perkType = 'skill_improvement';
  converted.tp = 25; // An old form could save this default on the converted row.
  const system = { rulesVersion: '0.9.3', level: 1, progressionRows: rows };
  const sheet = new DBUCharacterSheet(new ActorStub(system));
  sheet.actor._getBuffTotal = () => 0;
  sheet._calcAurasTotalTP = () => 0;
  sheet._calcUniqueTotalTP = () => 0;
  for (const [level, total] of [[1, 40], [5, 55], [10, 70]]) {
    system.level = level;
    const context = {};
    sheet._prepareProgressionData(context, system);
    sheet._prepareTechniquesData(context, system);
    const improvements = context.progressionRows.filter(row => row.perkType === 'skill_improvement');
    assert.deepEqual(improvements.slice(0, 2).map(row => [row.maxSkillSlots, row.tp]), [[4, 15], [6, 25]]);
    assert.equal(context.totalTP, total);
    assert.equal(context.tpTotal, total);
    assert.equal(context.progressionPreview[0].tp, total);
    assert.equal(converted.tp, 25);
  }
});

test('the starting technique exempts one eligible technique without changing its Ki cost', async () => {
  const system = { rulesVersion: '0.9.3', level: 1, signatureTechniques: [
    technique({ id: 1, type: 'signature', startingTechnique: true }),
    technique({ id: 2, type: 'signature' }),
    technique({ id: 3, type: 'dramatic_finisher' }),
  ] };
  const sheet = new DBUCharacterSheet(new ActorStub(system));
  sheet.actor._getSelfBenefitAura = () => null;
  sheet._calcAurasTotalTP = () => 0;
  sheet._calcUniqueTotalTP = () => 0;
  const context = {};
  sheet._prepareTechniquesData(context, system);
  assert.equal(context.signatureTechniques[0].tpCost, 0);
  assert.equal(context.signatureTechniques[0].finalKP, context.signatureTechniques[1].finalKP);
  const checkbox = id => ({ currentTarget: { closest: () => null, dataset: { techId: String(id), field: 'startingTechnique' }, type: 'checkbox', checked: true } });
  const blocked = checkbox(3);
  await sheet._onTechniqueFieldChange(blocked);
  assert.equal(blocked.currentTarget.checked, false);
  await sheet._onTechniqueFieldChange(checkbox(2));
  assert.deepEqual(system.signatureTechniques.map(entry => Boolean(entry.startingTechnique)), [false, true, false]);
});

test('owned linked buffs stack and a 50% LP trigger switches off on healing to the threshold', async () => {
  const { applyConditionalCustomBuffs, customBuffState, linkedCatalogBuffs } = await import('../module/helpers/custom-buffs.mjs');
  const conditional = { active: true, effect: 'Strike (All)', flat: 2, T: 1, trigger: 'lpBelow', triggerPercent: 50 };
  const system = {
    racialTraits: ['trait-a'], talents: ['talent-a', 'talent-a'],
    tier: 2, baseTier: 1, lifePoints: { value: 49, max: 100 },
    aptitudes: { strikeBuffTotal: 10 },
    customBuffs: [{ active: true, effect: 'Strike', flat: 1 }],
  };
  const actor = new DBUActor(system);
  const always = { active: true, effect: 'Strike', flat: 3 };
  const inactive = { ...conditional, active: false };
  actor.getFlag = () => ({
    traits: { 'trait-a': [always, inactive], 'removed-trait': [always] },
    talents: { 'talent-a': [conditional], 'removed-talent': [always] },
  });
  const linked = linkedCatalogBuffs(actor);
  assert.equal(linked.length, 3);
  assert.equal(actor._getBuffTotal(system, 'Strike'), 4); // Early calculation excludes triggers.
  applyConditionalCustomBuffs(system, linked);
  assert.equal(system.aptitudes.strikeBuffTotal, 14);
  assert.equal(customBuffState(conditional, system), 'active');

  // A new preparation cycle starts from rebuilt attributes.
  system.lifePoints.value = 50;
  system.aptitudes.strikeBuffTotal = 10;
  applyConditionalCustomBuffs(system, linked);
  assert.equal(system.aptitudes.strikeBuffTotal, 10);
  assert.equal(customBuffState(conditional, system), 'waiting');
  assert.equal(customBuffState(inactive, system), 'disabled');
  assert.equal(customBuffState({ ...conditional, effect: 'Max Life Points' }, system), 'unsupported');
  assert.equal(customBuffState({ ...conditional, trigger: 'raging' }, { combatStates: { raging: true } }), 'active');
});

test('Path to Power unlocks the initial progression in order and keeps martial rows when disabled', async () => {
  const rows = structuredClone(CONFIG.DBU.progressionRows);
  rows.push({ id: -5, level: 1, perkType: 'attribute_addition', ag: 1 });
  for (const id of [6, 7, 8, 9, 10]) rows.find(row => row.id === id).ag = id === 9 ? 1 : 2;
  Object.assign(rows.find(row => row.id === 11), { skill0: 'Athletics', skill4: 'Perception', tp: 25 });
  const system = { rulesVersion: '0.9.3', level: 1, progressionRows: rows };
  const sheet = new DBUCharacterSheet(new ActorStub(system));
  sheet.actor._getBuffTotal = () => 0;
  sheet._calcUniqueTotalTP = () => 0;
  const ordinary = {};
  sheet._prepareProgressionData(ordinary, system);
  assert.equal(ordinary.pathToPowerAvailable, true);
  assert.equal(ordinary.totalTP, 25);
  system.pathToPower = { enabled: true, martialLevel: 1 };
  for (const [ml, points, die, lp, kp] of [[1, 6, 0, 40, 30], [2, 7, 4, 45, 35], [3, 9, 6, 50, 40], [4, 10, 8, 55, 45], [5, 10, 10, 60, 50]]) {
    system.pathToPower.martialLevel = ml;
    const context = {};
    sheet._prepareProgressionData(context, system);
    sheet._prepareTechniquesData(context, system);
    const earned = context.progressionRows.filter(row => row.martialEarned && row.level === 1);
    assert.equal(earned.filter(row => row.perkType === 'talent_addition').length, ml >= 4 ? 4 : ml >= 2 ? 3 : 2);
    assert.equal(earned.filter(row => row.convertible).length, ml >= 5 ? 1 : 0);
    assert.equal(earned.filter(row => row.perkType === 'martial_rank').length, ml >= 4 ? 2 : ml >= 2 ? 1 : 0);
    assert.equal(context.totalAttrPoints, points);
    assert.equal(context.totalSkillRanks, 1);
    assert.equal(earned.find(row => row.id === 11).maxSkillSlots, 4);
    assert.equal(context.totalTP, 15);
    assert.equal(context.tpTotal, 15);
    assert.equal(context.startingTechniqueAvailable, ml >= 3);
    assert.deepEqual([martialDie(system), context.martialBaseLife, context.martialBaseKi], [die, lp, kp]);
  }
  const context = {};
  sheet._prepareProgressionData(context, system);
  const martialRank = context.progressionRows.find(row => row.id === -2);
  await sheet._updateObject(null, { [martialRank.skillSlots[0].fieldName]: 'Perception' });
  assert.equal(system.progressionRows.find(row => row.id === -2).skill0, 'Perception');
  await sheet._updateObject(null, { 'system.pathToPower.enabled': false, 'system.progressionRows.6.ag': 2 });
  const disabled = {};
  sheet._prepareProgressionData(disabled, system);
  assert.equal(disabled.totalTP, 25);
  assert.equal(disabled.progressionRows.find(row => row.id === -2).martialHidden, true);
  assert.equal(system.progressionRows.find(row => row.id === -2).skill0, 'Perception');
  system.pathToPower.enabled = true;
  system.level = 2;
  assert.equal(martialDie(system), 0);
  system.pathToPower.remnant = true;
  assert.equal(martialDie(system), 10);
});

test('martial combat formulas and resources include the die and only the allowed charges', () => {
  const system = {
    rulesVersion: '0.9.3', level: 1, tier: 1, baseTier: 1, race: 'earthling',
    pathToPower: { enabled: true, martialLevel: 3 }, attributes: { te: { score: 2 } },
    lifePoints: {}, kiPool: {}, capacity: {}, status: {}, godKi: {}, divineKiPoints: {}, aptitudes: {},
    attackRefs: [{ name: 'Beam', foundation: 'Energy', profile: 'Beam', energyCharges: 5 }],
  };
  const actor = new DBUActor(system);
  actor._getBuffTotal = () => 0;
  actor._getActiveAura = () => null;
  actor._getSelfBenefitAura = () => null;
  actor._calculateResources(system, 1, 1, 1);
  assert.equal(system.lifePoints.max, 50 + 4 + 4);
  assert.equal(system.kiPool.max, 40);
  const sheet = new DBUCharacterSheet(actor);
  const context = {};
  sheet._prepareAttackRefData(context, system);
  const ref = context.attackRefs[0];
  for (const formula of [ref.strikeFormula, ref.woundFormula, ref.dodgeFormula]) assert.match(formula, /\+1d6\b/);
  assert.doesNotMatch(ref.woundFormula, /\+5d\d+/);
  const awakening = { transformationType: 'manifested_power' };
  assert.deepEqual([awakeningAMB(system, awakening, 2), awakeningAMB(system, awakening, 0)], [1, 0]);
  assert.equal(awakeningAMB(system, { transformationType: 'form_alternate' }, 2), 2);
});

test('limited martial techniques use Super costs and once-per-encounter usage', () => {
  const system = { rulesVersion: '0.9.3', level: 1, pathToPower: { enabled: true, martialLevel: 3 },
    thresholds: { crossedCount: 2 }, combatTabState: { rounds: [{ actions: [{ source: 'tech_1' }] }, { actions: [] }] } };
  const plain = technique({ id: 1, type: 'signature', extraEnergyCharges: 6 });
  const ultimate = { ...plain, type: 'ultimate' };
  assert.equal(techniqueKiCost093(ultimate, { system }).tpFull, techniqueKiCost093(plain).tpFull);
  assert.equal(signatureEnergyCharges093(ultimate, system), 3);
  assert.equal(validateTechniqueUsage093({ system }, ultimate).ok, false);
  assert.equal(validateTechniqueUsage093({ system }, { ...plain, id: 2 }).ok, true);
  const expensive = { ...plain, advantages: [{ name: 'Widespread Assault', ranks: 1, tpCost: 8 }] };
  assert.equal(validateTechnique093(expensive, system).ok, false);
  assert.equal(validateTechnique093({ ...expensive, startingTechnique: true }, system).ok, true);
  system.pathToPower.martialLevel = 2;
  assert.equal(validateTechnique093({ ...expensive, startingTechnique: true }, system).ok, false);
  system.pathToPower.martialLevel = 5;
  assert.equal(signatureEnergyCharges093(ultimate, system), 9);
});

test('the subrace selector lists real choices for the chosen race and leaves factors in Traits', () => {
  const options = (race, subrace = '') => {
    const system = { rulesVersion: '0.9.3', race, subrace };
    return new DBUCharacterSheet(new ActorStub(system))._getSubraceOptions(system);
  };
  assert.deepEqual(options('saiyan'), []);
  for (const saved of ['fullBlooded', 'Full-Blooded', 'Full-Blooded Saiyan']) {
    assert.deepEqual(options('saiyan', saved), []);
  }
  assert.deepEqual(options('namekian', 'dragonClan'), [
    { value: 'warriorClan', label: 'Warrior Clan', selected: false },
    { value: 'dragonClan', label: 'Dragon Clan', selected: true },
  ]);
  assert.deepEqual(options('neoTuffle').map(option => option.value), ['hatredEmbodiment', 'parasite']);
  assert.deepEqual(options('yardrat').map(option => option.value), ['tallYardrat', 'bulbousYardrat']);
  assert.deepEqual(options('glassTribe').map(option => option.value), ['glassUser', 'glassWarrior']);
  assert.deepEqual(options('demon').map(option => option.value), ['demonPerson', 'makyan', 'phantom']);
  assert.deepEqual(options('android'), []);
  assert.deepEqual(options('saiyan', 'ancient-saiyan'), options('saiyan'));
  assert.deepEqual(options('earthling', 'Saiyan Ancestry'), []);
  assert.ok(options('namekian', 'Dragon Clan').find(option => option.value === 'dragonClan').selected);
  assert.deepEqual(options('saiyan', 'Saiyan da Terra').find(option => option.selected),
    { value: 'Saiyan da Terra', label: 'Saiyan da Terra', selected: true });

  const trait = CATALOGS_093.racialTraits.saiyan.find(t => t.factor?.id === 'ancient-saiyan');
  assert.ok(trait);
  assert.equal(trait.subrace, '');
  const additional = CATALOGS_093.racialTraits.saiyan.find(t => t.traitCategory === 'secondary');
  const actor = new ActorStub({ subrace: 'Saiyan da Terra', subraceTraits: [additional.id, trait.id],
    racialTraits: [additional.id, trait.id] });
  const [subrace, factor] = applyCatalogDescriptions(actor, 'traits', [additional, trait]);
  assert.equal(subrace.isSubraceTrait, true);
  assert.equal(subrace.traitCategory, 'secondary');
  assert.equal(factor.isSubraceTrait, undefined);
  assert.deepEqual(actor.system.racialTraits, [additional.id, trait.id]);
});

test('an automated attack publishes one card with the native roll and the defense controls', async () => {
  const { attack } = await import('../module/automation/scripts/attack.js');
  const saved = { game, ChatMessage: globalThis.ChatMessage, Roll: globalThis.Roll, Dialog, document: globalThis.document, randomID: foundry.utils.randomID };
  const messages = [];
  const actor = new ActorStub({
    rulesVersion: '0.9.3', tier: 1, baseTier: 1, kiPool: { value: 30 },
    status: { maxCapacity: 20 }, combatTabState: { rounds: [{ roundNumber: 1, actions: [] }] }
  });
  Object.assign(actor, { id: 'attacker', name: 'Atacante', getFlag: () => undefined, _getActiveAura: () => null });
  actor.sheet = new DBUCharacterSheet(actor);
  actor.sheet.getData = async () => ({});
  actor.sheet._trackerSourceGroups = [{ label: 'Attack Refs', sources: [
    { key: 'ref_0', name: 'Dimension Sword', foundation: 'Physical', profile: 'Simple', damageCat: 'Direct', weaponId: 'blade',
      strikeFormula: '1d10+10', woundFormula: '1d10+10', strikeCT: 10, woundCT: 10, kiCost: 2 }
  ] }];
  const weapon = { id: 'blade', system: { qualities: [{ qualityKey: 'dimension_blade' }], weaponLPDamage: 0 },
    async update(updates) { applyUpdate(this, updates); }
  };
  actor.items = [weapon];
  const defender = { id: 'defender', name: 'Defensor', system: {} };
  const scene = { id: 'scene' };
  const attackerToken = { id: 'attacker-token', actor, document: { parent: scene, actorLink: true } };
  const target = { id: 'defender-token', actor: defender, document: { parent: scene, actorLink: true } };
  try {
    let visuals = 0;
    actor.getFlag = (scope, key) => scope === 'DBU-MRR-OLD' && key === 'visualConfig'
      ? { attacks: { ref_0: { visualMode: 'custom', visualMacro: 'Visual Beam' } } } : undefined;
    let savedPage;
    let hasArea = false;
    let blueprintAggressor = false;
    let drainingAttack = false;
    let wager = 0;
    const journal = { id: 'journal', ownership: { gm: 3, default: 0 }, getFlag: () => 'gm',
      async createEmbeddedDocuments(_type, [page]) {
        savedPage = page;
        return [{ id: page._id }];
      } };
    globalThis.game = { combat: null, user: { id: 'gm', isGM: true, targets: new Set() }, actors: new Map(), journal: [journal],
      macros: { getName: () => ({ execute: async data => {
        assert.equal(messages[0]?.data._id, data.attackData.originalAttackMessageId);
        visuals++;
      } }) } };
    foundry.utils.randomID = () => 'UniqueAttackCard';
    globalThis.Dialog = { wait: async (data, options) => {
      assert.equal(data.title, 'Atacante — Ataque');
      assert.ok(options.classes.includes('dbua-system-dialog'));
      assert.doesNotMatch(data.content, /^\s*}\s*$/m);
      assert.match(data.content, /<details class="dbu-attack-advanced"\s*>/);
      assert.match(data.content, /for="dbu-source"/);
      if (blueprintAggressor) assert.match(data.content, /Combat Blueprint · \+1 Energy Charge/);
      return { index: 0, wager, strikeBotch: 1, woundBotch: 1, hasArea, drainingAttack,
        ...(blueprintAggressor ? { blueprintAggressor, adaptStrike: 2 } : {}) };
    } };
    globalThis.ChatMessage = { getSpeaker: () => ({ actor: actor.id }), create: async (data, options) => {
      messages.push({ data, options });
      return { id: data._id };
    } };
    globalThis.Roll = class {
      constructor(formula) { this.formula = formula; this.total = 12; this.dice = [{ results: [{ result: 2 }] }]; }
      async evaluate() { return this; }
      toJSON() { return { formula: this.formula }; }
      static fromData(data) { return new this(data.formula); }
    };
    globalThis.document = { createElement: () => ({
      innerHTML: '', querySelector: () => null, querySelectorAll: () => []
    }) };

    const result = await attack({ attackerToken, targets: [target], __dbuaActionValidated: true });
    assert.equal(messages.length, 1);
    assert.equal(weapon.system.weaponLPDamage, 3);
    assert.equal(visuals, 1);
    const [{ data, options }] = messages;
    assert.deepEqual(options, { keepId: true });
    assert.equal(data._id, result.originalAttackMessageId);
    assert.equal(data._id, result.messageId);
    assert.equal(data.flags.world.dbuUnifiedAttackCard, true);
    assert.equal(data.flags['DBU-MRR-OLD']?.attackReveal, undefined);
    assert.equal(data.flags.world.dbuAttackData.strikeTotal, undefined);
    assert.equal(data.flags.world.dbuAttackData.woundTotal, undefined);
    assert.equal(savedPage._id, data._id);
    assert.match(JSON.parse(decodeURIComponent(savedPage.text.content)).reveal.revealedHtml, /data-dbu-pay="combined"/);
    assert.match(data.content, /data-dbu-secret-attack-results/);
    assert.match(data.content, /data-target-row/);
    assert.doesNotMatch(data.content, /data-dbu-pay="combined"/);
    assert.equal(actor.system.combatTabState.rounds[0].actions.length, 1);

    hasArea = true;
    actor.system.tier = actor.system.baseTier = 2;
    const advantages = [{ name: 'Concentrated Strike' }, { name: 'Minion Destroyer' }];
    actor.system.signatureTechniques = [technique({ id: 1, profile: 'Clearing', advantages })];
    actor.sheet._trackerSourceGroups = [{ label: 'Sig. Techniques', sources: [{
      key: 'tech_1', name: 'Focused Blast', foundation: 'Energy', profile: 'Clearing', damageCat: 'Standard',
      strikeFormula: '1d10+10', woundFormula: '1d10+10', damageAttribute: 10, advantages
    }] }];
    const signature = await attack({ attackerToken, targets: [target], skipAreaTemplate: true, __dbuaActionValidated: true });
    assert.equal(messages.length, 2);
    assert.equal(signature.energyCharges, 1);
    assert.equal(signature.minionDestroyer, 10);
    assert.match(signature.woundBaseFormula, /\+2d8$/);
    assert.match(messages[1].data.content, /Concentrated Strike \+1 EC/);

    const warrior = 'r093_bio_android_artificial_warrior';
    actor.system.race = 'bioAndroid';
    actor.system.racialTraits = [warrior, 'r093_bio_android_combat_blueprint'];
    actor.system.racialOptionSelections = { [warrior]: { 4: 'Genetic Aggressor' } };
    actor.system.rules093State = { adaptation: { points: 2 } };
    blueprintAggressor = true;
    const attempt = () => attack({ attackerToken, targets: [target], skipAreaTemplate: true, __dbuaActionValidated: true });
    const nativeRoll = actor.sheet._onRollTrackerAttack;
    actor.sheet._onRollTrackerAttack = async () => undefined;
    await attempt();
    actor.sheet._onRollTrackerAttack = nativeRoll;
    assert.deepEqual(actor.system.rules093State.adaptation, { points: 2 });
    const create = ChatMessage.create;
    ChatMessage.create = async () => undefined;
    await assert.rejects(attempt, /card de ataque cancelada/);
    assert.equal(actor.system.rules093State.adaptation.points, 2);
    assert.ok(!actor.system.rules093State.adaptation.blueprintUseRound);
    ChatMessage.create = create;
    const charged = await attempt();
    assert.equal(charged.energyCharges, 2);
    assert.match(charged.woundBaseFormula, /\+2d8\+2d8$/);
    assert.equal(actor.system.rules093State.adaptation.points, 0);
    assert.equal(actor.system.rules093State.adaptation.blueprintUseRound, 'sheet:1');
    assert.match(messages[2].data.content, /Combat Blueprint \+1 EC/);

    blueprintAggressor = false;
    hasArea = false;
    wager = 3;
    const combatant = { actor, id: 'caster' };
    game.combat = { id: 'chaos-attack', round: 1, turn: 0, combatant, combatants: [combatant] };
    actor.system.race = 'majin';
    actor.system.kiPool.value = 3;
    actor.system.rules093State = { chaosDie: { combatId: 'chaos-attack', freeKiRound: 'chaos-attack:1', extraDamageRound: 'chaos-attack:1' } };
    actor.sheet._trackerSourceGroups = [{ label: 'Attack Refs', sources: [{
      key: 'ref_0', name: 'Chaos Strike', foundation: 'Physical', profile: 'Simple',
      strikeFormula: '1d10+10', woundFormula: '1d10+10', kiCost: 7, damageAttribute: 6
    }] }];
    const boosted = await attack({ attackerToken, targets: [target], __dbuaActionValidated: true });
    assert.equal(boosted.kiCost, 0);
    assert.equal(boosted.wager, 3);
    assert.match(boosted.woundBaseFormula, /1d10\+10\+\(6\)\+3/);
    assert.match(messages[3].data.content, /Channeled Chaos · atributo de dano extra/);

    game.combat.round++;
    actor.system.kiPool.value = 30;
    const expired = await attack({ attackerToken, targets: [target], __dbuaActionValidated: true });
    assert.equal(expired.kiCost, 7);
    assert.match(expired.woundBaseFormula, /1d10\+10\+3/);

    game.combat = null;
    actor.system.race = 'bioAndroid';
    actor.system.racialTraits = ['r093_bio_android_uncanny_monster'];
    actor.system.rules093State = {};
    wager = 0;
    drainingAttack = true;
    ChatMessage.create = async () => { throw new Error('chat unavailable'); };
    await assert.rejects(attempt, /chat unavailable/);
    assert.ok(!actor.system.rules093State.drainingAttackRound);
    ChatMessage.create = create;
    assert.equal((await attempt()).drainingAttack, true);
    assert.equal(actor.system.rules093State.drainingAttackRound, 'sheet:1');
  } finally {
    const { randomID, ...globals } = saved;
    Object.assign(globalThis, globals);
    foundry.utils.randomID = randomID;
  }
});

for (const remote of [false, true]) test(`HUD sends choices only, GM rolls once, player runs visual (remote scene: ${remote})`, async () => {
  const { attack, registerAttackRequests } = await import('../module/automation/scripts/attack.js');
  const saved = { game, ChatMessage: globalThis.ChatMessage, Roll: globalThis.Roll, Dialog, document: globalThis.document,
    Hooks: globalThis.Hooks, canvas: globalThis.canvas };
  const randomID = foundry.utils.randomID;
  const gm = { id: 'gm', isGM: true, active: true, viewedScene: remote ? 'prep' : 'scene' };
  const player = { id: 'user', isGM: false, active: true, viewedScene: 'scene' };
  const users = [gm, player];
  users.get = id => users.find(u => u.id === id);
  const actor = new ActorStub({ tier: 1, baseTier: 1, rulesVersion: '0.9.3', kiPool: { value: 30 },
    status: { maxCapacity: 20 }, combatTabState: { rounds: [{ roundNumber: 1, actions: [] }] } });
  Object.assign(actor, { id: 'hero', name: 'Hero', _getActiveAura: () => null,
    testUserPermission: (u, level) => u === player && level === 'OWNER',
    getFlag: (scope, key) => key === 'visualConfig' ? { attacks: { ref_0: { visualMode: 'custom', visualMacro: 'Beam' } } } : null });
  actor.sheet = new DBUCharacterSheet(actor);
  actor.sheet.getData = async () => ({});
  actor.sheet._trackerSourceGroups = [{ label: 'Attack Refs', sources: [{ key: 'ref_0', name: 'Blast',
    foundation: 'Energy', profile: 'Simple', strikeFormula: '1d10+10', woundFormula: '1d10+10', kiCost: 2 }] }];
  const scene = { id: 'scene' };
  const attackerToken = { id: 'hero-token', actor, document: { parent: scene, actorLink: true } };
  const target = { id: 'target', actor: { id: 'other', name: 'Other', system: {} }, document: { parent: scene, actorLink: true } };
  const placeables = [attackerToken, target];
  const hooks = {}, cards = [], rolls = [], visuals = [];
  const dispatch = async (type, msg, sender) => {
    for (const fn of hooks[type] || []) await fn(msg, {}, sender.id);
  };
  let request, secret;
  try {
    globalThis.canvas = { scene, tokens: { placeables, get: id => placeables.find(t => t.id === id) } };
    const playerCanvas = canvas;
    const prep = { id: 'prep' };
    const wrong = { actor: { name: 'Hero' } };
    const gmCanvas = remote ? { scene: prep, tokens: { get: () => wrong, placeables: [wrong] } } : playerCanvas;
    scene.tokens = new Map(placeables.map(t => [t.id, { documentName: 'Token', parent: scene, id: t.id, actor: t.actor }]));
    globalThis.Hooks = {
      on(name, fn) { (hooks[name] ??= []).push(fn); return fn; },
      off(name, fn) { hooks[name] = (hooks[name] || []).filter(listener => listener !== fn); }
    };
    globalThis.game = { user: player, users, scenes: new Map([[scene.id,scene]]), combat: null, actors: new Map(), messages: new Map(),
      journal: [{ id: 'journal', ownership: { gm: 3, default: 0 }, getFlag: () => 'gm',
        async createEmbeddedDocuments(type, [page]) {
          secret = JSON.parse(decodeURIComponent(page.text.content));
          return [{ id: page._id }];
        } }],
      macros: { getName: () => ({ execute: () => visuals.push(game.user.id) }) } };
    foundry.utils.randomID = () => '1234567890abcdef';
    globalThis.Dialog = { wait: async () => ({ index: 0, wager: 0, strikeBotch: 1, woundBotch: 1, hasArea: false,
      areaPosition: 'map', chargingAssault: false, calledShot: false, calledLocation: '', useHoming: false,
      damageCategory: 'Standard', strikeCTMod: 0, woundCTMod: 0, dimStacks: 0, strikeExtra: '', woundExtra: '',
      adaptStrike: 0, adaptWound: 0, drainingAttack: false, blueprintAggressor: false }) };
    globalThis.Roll = class {
      constructor(formula) { this.formula = formula; this.total = 12; this.dice = [{ results: [{ result: 2 }] }]; }
      async evaluate() { rolls.push(game.user.id); return this; }
      toJSON() { return { formula: this.formula }; }
      static fromData(data) { return new this(data.formula); }
    };
    globalThis.document = { createElement: () => ({ innerHTML: '', querySelector: () => null, querySelectorAll: () => [] }) };
    globalThis.ChatMessage = { getSpeaker: ({actor}) => ({ actor: actor.id }), create: async data => {
      const author = game.user;
      const msg = { ...data, author, id: data._id || 'request', getFlag: (scope, key) => data.flags[scope]?.[key],
        delete: async () => dispatch('deleteChatMessage', msg, gm) };
      if (author === player && gm.active) {
        request = msg;
        const packet = msg.flags['DBU-MRR-OLD'].combatRequest.packet;
        assert.equal(packet.selection.strikeFormula, undefined);
        Object.assign(packet, { strikeTotal: 999, sourceData: {}, __dbuaActionValidated: true });
        packet.selection.strikeTotal = 999;
        game.user = gm;
        globalThis.canvas = gmCanvas;
        if (remote) game.combat = { id: "prep-fight", scene: prep };
      } else {
        game.messages.set(msg.id, msg);
        cards.push(msg);
      }
      try { await dispatch('createChatMessage', msg, author); } finally {
        game.user = author;
        if (author === player) { globalThis.canvas = playerCanvas; game.combat = null; }
      }
      return msg;
    } };
    registerAttackRequests();
    const result = await attack({ attackerToken, targets: [target] });
    assert.deepEqual(rolls, ['gm', 'gm']);
    assert.deepEqual(visuals, ['user']);
    assert.equal(cards.length, 1);
    assert.equal(cards[0].speaker.actor, actor.id);
    assert.equal(cards[0].author, gm);
    assert.equal(result.strikeTotal, undefined);
    assert.equal(secret.results.strikeTotal, 12);
    assert.equal(result.sourceKey, 'ref_0');
    assert.equal(result.combatId, null);
    assert.equal(cards[0].flags.world.dbuGMDefense, true);
    if (remote) {
      assert.equal(result.attackerRef.sceneId, scene.id);
      assert.equal(result.targetRefs[0].key, 'tok_scene_target');
    }
    globalThis.canvas = gmCanvas;
    game.user = gm;
    await dispatch('createChatMessage', request, player);
    assert.equal(cards.length, 1);
    const packet = request.flags['DBU-MRR-OLD'].combatRequest.packet;
    packet.number++;
    actor.testUserPermission = () => false;
    await dispatch('createChatMessage', request, player);
    assert.equal(cards.length, 1);
    actor.testUserPermission = () => true;
    packet.selection.strikeExtra = 'unknownModifier';
    await dispatch('createChatMessage', request, player);
    assert.equal(cards.length, 1);
    assert.equal(actor.system.combatTabState.rounds[0].actions.length, 1);
    game.user = player;
    globalThis.canvas = playerCanvas;
    gm.active = false;
    game.journal = [];
    const local = await attack({ attackerToken, targets: [target] });
    assert.equal(local.strikeTotal, 12);
    assert.equal(cards.length, 2);
    assert.equal(cards[1].author, player);
    const hidden = cards[1].flags.world.dbuAttackData;
    assert.equal(hidden.sealedRoll, true);
    assert.equal(hidden.strikeTotal, undefined);
    assert.equal(hidden.woundTotal, undefined);
    assert.equal(cards[1].flags.world.dbuGMDefense, undefined);
    assert.equal(cards[1].flags.world.dbuCombatRevealed, false);
    assert.match(cards[1].content, /data-dbu-united-attack-v1/);
    const { openRoll } = await import('../module/automation/scripts/core/private-rolls.js');
    const restored = structuredClone(hidden);
    const privateRoll = openRoll(restored, cards[1]);
    assert.equal(restored.strikeTotal, 12);
    assert.equal(restored.woundTotal, 12);
    await privateRoll.page.delete();
    assert.match(cards[1].content, /data-dbu-defense-v5="dodge"/);
    assert.deepEqual(rolls, ['gm', 'gm', 'user', 'user']);
  } finally {
    Object.assign(globalThis, saved);
    foundry.utils.randomID = randomID;
  }
});

for (const { scenario, targetCount, combinationTargets, baseWound, expected } of [
  { scenario: 'regular', targetCount: 2, baseWound: 12, expected: /data-dbu-wound-total>12/ },
  { scenario: 'single Combination target', targetCount: 1, baseWound: 7,
    combinationTargets: { first: { bonus: 6 } }, expected: /7 \+ 6 Combination[\s\S]*data-dbu-wound-total>13/ },
  { scenario: 'multiple Combination targets', targetCount: 2, baseWound: 7,
    combinationTargets: { first: { bonus: 6 }, last: { bonus: 2 } },
    expected: /Wound base[\s\S]*data-dbu-wound-total>7/ }
]) test(`the combined card reveals Wound and one payment after the last defense (${scenario})`, async () => {
  const { initializeRevealCore } = await import('../module/automation/scripts/combat/reveal-core.js');
  const saved = { game, document: globalThis.document, Hooks: globalThis.Hooks, DBU_BOOTSTRAP: globalThis.DBU_BOOTSTRAP };
  const targets = [{ id: 'first', name: 'Primeiro' }, { id: 'last', name: 'Último' }].slice(0, targetCount);
  const gm = { id: 'gm', isGM: true, active: true };
  const card = {
    id: 'unified', content: 'secret-results defense-controls',
    flags: {
      'DBU-MRR-OLD': { attackReveal: { revealed: false, revealedHtml: 'native-payment' } },
      world: { dbuUnifiedAttackCard: true, dbuCombatRevealed: false, dbuDefenseStates: {},
        dbuAttackData: { originalAttackMessageId: 'unified', attackerId: 'attacker',
          strikeTotal: 14, woundTotal: baseWound, combinationTargets, targetActorIds: targets.map(target => target.id) } }
    },
    getFlag(scope, key) { return this.flags[scope]?.[key]; },
    async update(changes) { applyUpdate(this, changes); }
  };
  const payment = { closest: () => null };
  let placements = 0;
  try {
    globalThis.Hooks = { on: () => 1 };
    globalThis.DBU_BOOTSTRAP = {};
    globalThis.game = { user: gm, users: Object.assign([gm], { get: () => gm }),
      socket: { on() {} }, messages: new Map([[card.id, card]]), actors: new Map(targets.map(t => [t.id, t])) };
    globalThis.document = { addEventListener() {}, createElement: () => ({
      innerHTML: '',
      querySelector(selector) {
        if (selector === '[data-dbu-pay]' && this.innerHTML === 'native-payment') return payment;
        if (selector !== '[data-dbu-secret-attack-results]' || !this.innerHTML.includes('secret-results')) return null;
        const wrapper = this;
        return {
          set innerHTML(value) { wrapper.innerHTML = wrapper.innerHTML.replace('secret-results', value); },
          append(node) { assert.equal(node, payment); wrapper.innerHTML += ' native-payment'; placements++; }
        };
      }
    }) };
    const reveal = initializeRevealCore({ DBU_SYSTEM_ID: 'DBU-MRR-OLD', dbuEsc: String, dbuSetDefenseState: async () => {} });
    if (targetCount > 1) {
      await reveal.dbuUpdateTargetStatus(card, targets[0], 'defended', 'Dodge');
      assert.equal(card.flags.world.dbuCombatRevealed, false);
      assert.equal(placements, 0);
    }
    await reveal.dbuUpdateTargetStatus(card, targets.at(-1), 'defended', 'Dodge');
    assert.equal(card.flags.world.dbuCombatRevealed, true);
    assert.equal(card.flags['DBU-MRR-OLD'].attackReveal.revealed, true);
    assert.match(card.content, /defense-controls/);
    assert.match(card.content, expected);
    assert.equal(card.flags.world.dbuAttackData.woundTotal, baseWound);
    assert.equal(placements, 1);
  } finally {
    Object.assign(globalThis, saved);
  }
});

test('Back Flip discounts Ki only with Charging Assault, including a grant from Blitz', () => {
  const system = { rulesVersion: '0.9.3' };
  const cost = (profile, names) => techniqueKiCost093(technique({
    foundation: 'Physical', profile, advantages: names.map(name => ({ name, ranks: 1 }))
  }), { system });
  assert.equal(cost('Simple',['Back Flip']).ok,false);
  const single = cost('Soaring', ['Back Flip','Hit and Run']);
  assert.equal(single.finalKP, single.kpCost);
  const both = cost('Simple', ['Back Flip', 'Hit and Run', 'Charging Assault']);
  assert.equal(both.finalKP, both.kpCost - 1);
  assert.equal(cost('Blitz', ['Back Flip', 'Hit and Run']).kpReduction, cost('Blitz', []).kpReduction + 1);
});

test('Concentrated Strike respects the selected area, final target count and charge limits', () => {
  const system = { rulesVersion: '0.9.3' };
  const source = { key: 'tech_1', profile: 'Clearing', energyCharges: 6, advantages: [{ name: 'Concentrated Strike' }] };
  assert.equal(concentratedStrikeCharge093(system, source, true, 1), 1);
  assert.equal(concentratedStrikeCharge093(system, source, false, 1), 0);
  assert.equal(concentratedStrikeCharge093(system, source, true, 2), 0);
  assert.equal(concentratedStrikeCharge093(system, source, true, 1, 1), 0);
  assert.equal(concentratedStrikeCharge093(system, { ...source, key: 'ref_0' }, true, 1), 0);
});

test('Restricted – Weapon matches a category or a specific item and still requires wielding it', () => {
  const blade = { id: 'blade', name: 'Espada', type: 'equipment', system: {
    equipmentType: 'weapon', weaponType: 'physical', weaponCategory: 'slashing', worn: true
  } };
  const dagger = { ...blade, id: 'dagger', name: 'Adaga', system: { ...blade.system } };
  const actor = new ActorStub({ rulesVersion: '0.9.3' });
  actor.items = [blade, dagger];
  const restriction = { name: 'Restricted – Weapon', ranks: 1, notes: 'Slashing' };
  const signature = technique({
    foundation: 'Physical', profile: 'Simple', isWeapon: true, weaponEquipped: blade.id,
    advantages: [{ name: 'Weapon Assisted', ranks: 1 }], disadvantages: [restriction]
  });
  assert.equal(signatureUseIssue093(actor, signature), '');
  restriction.notes = 'Piercing';
  assert.match(signatureUseIssue093(actor, signature), /categoria/);
  Object.assign(restriction, { ranks: 2, notes: blade.name });
  assert.equal(signatureUseIssue093(actor, signature), '');
  assert.match(signatureUseIssue093(actor, { ...signature, weaponEquipped: dagger.id }), /arma específica/);
  Object.assign(dagger, { name: blade.name });
  assert.match(signatureUseIssue093(actor, signature), /arma específica/);
  restriction.notes = blade.id;
  assert.equal(signatureUseIssue093(actor, signature), '');
  blade.system.worn = false;
  assert.match(signatureUseIssue093(actor, signature), /Equipe/);
});

test('Restricted – Untransformed allows Awakenings and a Null Stage but blocks Forms and Enhancements', () => {
  const signature = technique({ disadvantages: [{ name: 'Restricted – Untransformed' }] });
  const system = { rulesVersion: '0.9.3', transformations: [
    { active: true, transformationType: 'manifested_power' },
    { active: true, transformationType: 'form_alternate', catalogKey: 'r093_chaotic_majin_internalized_chaos' }
  ] };
  const actor = new ActorStub(system);
  assert.equal(signatureUseIssue093(actor, signature), '');
  system.transformations.push({ active: true, transformationType: 'enhancement_standard' });
  assert.match(signatureUseIssue093(actor, signature), /Normal State/);
  system.transformations.at(-1).active = false;
  system._gainedActiveTransformations = [{ transformationType: 'form_alternate' }];
  assert.match(signatureUseIssue093(actor, signature), /Normal State/);
});

test('Mandatory Charge validates actual maneuver uses for the same release and blocks the sheet shortcut', async () => {
  const signature = technique({ id: 1, disadvantages: [{ name: 'Mandatory Charge', ranks: 2 }] });
  const actor = new ActorStub({ rulesVersion: '0.9.3', signatureTechniques: [signature], combatTabState: {
    rounds: [{ roundNumber: 1, actions: [{ type: 'attack', source: 'tech_1' }] }]
  } });
  actor.id = 'attacker';
  const state = { active: true, stateId: 'state', sourceKey: 'tech_1', gatheredCharges: 6, maneuverUses: 3 };
  actor.getFlag = () => state;
  const saved = globalThis.DBU_CHARGE_RELEASE;
  const warn = ui.notifications.warn;
  const warnings = [];
  ui.notifications.warn = text => warnings.push(text);
  globalThis.DBU_CHARGE_RELEASE = { actorId: actor.id, sourceKey: state.sourceKey, stateId: state.stateId };
  try {
    const releaseIssue = () => signatureUseIssue093(actor, signature, { chargeUses: mandatoryChargeReleaseUses093(actor, 'tech_1') });
    assert.match(releaseIssue(), /4 vezes/);
    state.maneuverUses++;
    assert.equal(releaseIssue(), '');
    const sheet = new DBUCharacterSheet(actor);
    await sheet._onRollTrackerAttack({ preventDefault() {}, currentTarget: { dataset: { round: '1', actionIndex: '0' } } });
    assert.match(warnings.at(-1), /Mandatory Charge/);
    assert.equal(actor.system.combatTabState.roundAttackCount, undefined);
    assert.equal(mandatoryChargeReleaseUses093(actor, 'tech_2'), 0);
    globalThis.DBU_CHARGE_RELEASE.stateId = 'stale';
    assert.match(releaseIssue(), /4 vezes/);
  } finally {
    globalThis.DBU_CHARGE_RELEASE = saved;
    ui.notifications.warn = warn;
  }
});

test('Minion Destroyer adds the Damage Attribute to damage that reaches a Minion', async () => {
  const previousChat = globalThis.ChatMessage;
  const previousUsers = game.users;
  const messages = [];
  globalThis.ChatMessage = { getSpeaker: () => ({}), create: data => messages.push(data) };
  game.users = [];
  try {
    for (const [minion, damage, expected] of [[true, 3, 11], [false, 3, 3], [true, 0, 0]]) {
      const actor = new ActorStub({ rulesVersion: '0.9.3', lifePoints: { value: 20, max: 20 }, minion: { enabled: minion } });
      const sheet = new DBUCharacterSheet(actor);
      await sheet._onApplyDamage({
        preventDefault() {}, dbuDamageCalc: { healthReduction: damage }, dbuMinionDestroyer: 8
      });
      assert.equal(actor.system.lifePoints.value, 20 - expected);
    }
    assert.equal(messages.filter(({ content }) => content.includes('Minion Destroyer +8')).length, 1);
  } finally {
    globalThis.ChatMessage = previousChat;
    game.users = previousUsers;
  }
});

test('secondary weapon applies its own size, category, quality and damage attribute', () => {
  const system = {
    rulesVersion: '0.9.3', level: 2, tier: 1, baseTier: 1,
    talents: [], aptitudes: {}, attributes: { fo: { totalScore: 5 }, sc: { totalScore: 12 } },
    equipmentFlags: { weaponWoundBonus: { sword: 8, knife: 1 }, weaponTargetingSystem: { sword: 1, knife: 2 } },
    attackRefs: [{
      name: 'Ataque', foundation: 'Physical', profile: 'Simple',
      weaponEquipped: 'Sword', offHand: 'knife', offHandCheckbox: true
    }]
  };
  const actor = new DBUActor(system);
  actor.items = [
    { id: 'sword', name: 'Sword', type: 'equipment', system: {
      equipmentType: 'weapon', weaponType: 'physical', worn: true, weaponSize: 'big', weaponLPDamage: 100
    } },
    { id: 'knife', name: 'Knife', type: 'equipment', system: {
      equipmentType: 'weapon', weaponType: 'physical', worn: true, weaponSize: 'small', weaponCategory: 'slashing',
      qualities: [{ qualityKey: 'high_tech' }]
    } }
  ];
  const sheet = new DBUCharacterSheet(actor);
  const context = {};
  sheet._prepareAttackRefData(context, system);
  const [attack] = context.attackRefs;
  assert.equal(attack.selectedWeapon.id, 'knife');
  assert.equal(attack.targetingBonus, 2);
  assert.equal(attack.weaponStrikeMod, -1);
  assert.equal(attack.weaponWoundMod, 1);
  assert.equal(attack.damageAttr, 12);
  system.attackRefs[0].offHandCheckbox = false;
  sheet._prepareAttackRefData(context, system);
  assert.match(context.attackRefs[0].weaponIssue, /quebrada/);
  assert.equal(context.attackRefs[0].targetingBonus, 0);
});

test('manual skill attributes apply in the sheet and in clashes while preserving ranks and defaults', async () => {
  const { computeSkillBonus } = await import('../module/helpers/duel.mjs');
  const actor = new DBUActor({
    rulesVersion: '0.9.3',
    attributes: { ma: { score: 4 }, fo: { score: 10 } },
    skills: { use_magic: { rank: 2 } },
    skillSpecialties: { crafting: [{ name: 'Weapons', rank: 1 }] },
    skillAttributes: { use_magic: 'fo', crafting: 'fo' }
  });
  const sheet = new DBUCharacterSheet(actor);
  assert.equal(sheet._calcSkillBreakdown('use_magic').attrKey, 'fo');
  assert.equal(sheet._calcSkillBreakdown('use_magic').total, 9);
  assert.equal(computeSkillBonus(actor, 'use_magic'), 9);
  assert.equal(sheet._calcSkillBreakdown('crafting', 'Weapons').total, 7);

  actor.system.skillAttributes.use_magic = '';
  assert.equal(sheet._calcSkillBreakdown('use_magic').total, 6);
  actor.system.skillAttributes.use_magic = ['fo'];
  assert.equal(computeSkillBonus(actor, 'use_magic'), 6);
});

test('Legendary Saiyan raises only the Wound cap and the stack picker permits four', async t => {
  const factor = 'r093_mutation_legendary_saiyan';
  const born = 'r093_saiyans_born_for_battle';
  const { racialFactorsForRace } = await import('../module/sheets/character/racial-factors.mjs');
  assert.ok(racialFactorsForRace(CATALOGS_093.racialTraits, 'saiyan').some(trait => trait.id === factor));
  assert.ok(!racialFactorsForRace(CATALOGS_093.racialTraits, 'earthling').some(trait => trait.id === factor));

  const system = {
    rulesVersion: '0.9.3', race: 'saiyan', racialTraits: [born, factor],
    aptitudes: {}, status: { soak: 0 }, battleBorn: { strike: 3, dodge: 2, wound: 3 }
  };
  const actor = new ActorStub(system);
  const gains = [];
  actor.update = async (fields, options) => {
    gains.push(...(options?.dbuRacialPassives || []));
    applyUpdate(actor, fields);
  };
  const sheet = new DBUCharacterSheet(actor);
  const prepare = () => applyRacial093(system, 2, 2);
  prepare();
  assert.equal(system.battleBorn.strike, 2);
  assert.equal(system.battleBorn.dodge, 2);
  assert.equal(system.battleBorn.woundCap, 4);
  assert.equal(system.battleBorn.maxTotal, 8);
  const context = {};
  sheet._prepareRacialBonusData(context, system);
  assert.equal(context.bbWoundPips.length, 4);
  assert.equal(context.bbStrikePips.length, 2);
  const wait = DialogStub.wait;
  t.after(() => { DialogStub.wait = wait; });
  DialogStub.wait = async ({ buttons }) => {
    assert.deepEqual(Object.keys(buttons), ['wound']);
    assert.equal(buttons.wound.label, 'wound (3/4)');
    return 'wound';
  };
  assert.equal(await sheet._battleBornGrantStack('Racial Trait'), 'wound');
  prepare();
  assert.equal(system.battleBorn.wound, 4);
  assert.equal(system.battleBorn.woundBonus, 8);
  assert.equal(await sheet._battleBornGrantStack('Racial Trait'), 'maxed');
  await sheet._onBBIncrement({ preventDefault() {}, currentTarget: { dataset: { bbType: 'wound' } } });
  assert.equal(system.battleBorn.wound, 4);
  assert.deepEqual(gains, [{ id: 'battleBorn', stackType: 'wound', before: 3, total: 4, source: 'Racial Trait' }]);

  system.battleBorn.wound = 3;
  await sheet._onBBIncrement({ preventDefault() {}, currentTarget: { dataset: { bbType: 'wound' } } });
  assert.deepEqual(gains.at(-1), { id: 'battleBorn', stackType: 'wound', before: 3, total: 4, source: 'Ficha' });

  system.rules093State = { bornLimitOverride: true };
  system.battleBorn.strike = 3;
  system.battleBorn.dodge = 3;
  prepare();
  assert.equal(system.battleBorn.wound, 4);
  assert.equal(system.battleBorn.woundCap, 4);
  assert.equal(system.battleBorn.maxTotal, 10);
  assert.equal(await sheet._battleBornGrantStack('Racial Trait'), 'maxed');

  delete system.rules093State;
  system.racialTraits = [born];
  prepare();
  assert.equal(system.battleBorn.wound, 2);
  assert.equal(system.battleBorn.maxTotal, 6);
});

test('Warrior of Two Worlds adds its own Wound bonus twice on Signatures and honors Injured and saved toggles', () => {
  const system = {
    rulesVersion: '0.9.3', race: 'saiyan', tier: 2, baseTier: 2,
    racialTraits: ['r093_saiyans_born_for_battle', 'r093_half_saiyan_warrior_of_two_worlds'],
    battleBorn: { strike: 2, dodge: 1, wound: 0 }, thresholds: { injured: { crossed: false } },
    status: { soak: 0 }
  };
  const actor = new ActorStub(system);
  actor._getSelfBenefitAura = () => null;
  const sheet = new DBUCharacterSheet(actor);
  const baseAttack = technique({ foundation: 'Physical', profile: 'Simple' });
  const stats = () => {
    system.aptitudes = { strikeBuffTotal: 1, woundBuffTotal: 3 };
    applyRacial093(system, 2, 2);
    return [
      system.aptitudes.strikeBuffTotal, system.aptitudes.woundBuffTotal,
      sheet._calcTechWound(baseAttack, system, 2).formula
    ];
  };
  assert.deepEqual(stats(), [1, 3, '1d10+1d4+3']);
  system.battleBorn.dodge = 2;
  assert.deepEqual(stats(), [1, 7, '1d10+1d4+11']);
  system.thresholds.injured.crossed = true;
  assert.deepEqual(stats(), [3, 9, '1d10+1d4+13']);
  system.effectTracking = { enabledPassives: { racial_factor_warrior_of_two_worlds_1: false } };
  assert.deepEqual(stats(), [3, 5, '1d10+1d4+5']);
  system.racialTraits.pop();
  assert.deepEqual(stats(), [1, 3, '1d10+1d4+3']);
});

test('HUD transformation previews recover catalog summaries for saved placeholder effects', async () => {
  const { transformationTraitPreviews } = await import('../module/automation/scripts/transformations.js');
  const pureForm = CATALOGS_093.transformations.r093_pure_form_pure_form;
  const saved = structuredClone(pureForm.traitGroups);
  for (const group of saved) for (const effect of group.effects) delete effect.summary;
  const previews = transformationTraitPreviews({ structuredTraits: saved }, pureForm);
  assert.ok(previews.length > 30);
  assert.ok(previews.every(effect => effect.text && !effect.text.startsWith('Referência')));
  assert.match(previews.find(effect => effect.group.includes('Directed Chaos') && effect.level === 2).text, /Superior State/);

  const classUp = CATALOGS_093.transformations.r093_class_up_class_up;
  const options = transformationTraitPreviews({}, classUp).flatMap(effect => effect.options);
  assert.ok(options.length > 0 && options.every(option => option.summary));
  const custom = transformationTraitPreviews({ structuredTraits: [{ name: 'Custom', effects: [{ level: 1, text: 'Custom effect' }] }] });
  assert.equal(custom[0].text, 'Custom effect');
});

test('Pure Form saves a secondary Majin trait and grants it only while active', async () => {
  const { prepareCharacterTraits } = await import('../module/sheets/character-data.mjs');
  const { linkedCatalogBuffs } = await import('../module/helpers/custom-buffs.mjs');
  const { racialEffectEnabled093 } = await import('../module/rules/runtime-v093.mjs');
  const { racialPassiveBonuses093 } = await import('../module/rules/racial-passives-v093.mjs');
  const traitId = 'r093_majins_elastic_tentacle';
  const actor = new ActorStub({
    race: 'majin', rulesVersion: '0.9.3', racialTraits: [],
    transformations: [{ id: 1, catalogKey: 'r093_pure_form_pure_form', active: false }]
  });
  const sheet = new DBUCharacterSheet(actor);
  const linked = { effect: 'Strike', T: 1, active: true };
  actor.getFlag = () => ({ traits: { [traitId]: [linked] } });
  sheet._onViewTransformationTraits({ preventDefault() {}, currentTarget: { dataset: { transIndex: '0' } } });
  const dialog = DialogStub.lastRendered.data;
  assert.match(dialog.content, /data-majin-transform-trait/);
  assert.match(dialog.content, /Elastic Tentacle/);
  let change;
  const select = { value: 'r093_majins_rubbery_body', addEventListener: (_, callback) => { change = callback; } };
  dialog.render({ querySelector: () => select });
  await change();
  assert.equal(actor.system.transformations[0].pureFormTraitId, undefined);
  select.value = traitId;
  await change();
  assert.equal(actor.system.transformations[0].pureFormTraitId, traitId);
  assert.equal(prepareCharacterTraits(actor.system).length, 0);
  assert.deepEqual(linkedCatalogBuffs(actor), []);
  actor.system.transformations[0].active = true;
  assert.deepEqual(prepareCharacterTraits(actor.system).map(trait => trait.id), [traitId]);
  assert.equal(racialPassiveBonuses093(actor.system, 2, 2).strikePhysical, 2);
  assert.deepEqual(linkedCatalogBuffs(actor), [linked]);
  assert.equal(racialEffectEnabled093(actor.system, 'Elastic Tentacle', 2), true);
  assert.equal(prepareCharacterTraits(actor.system)[0].grantedByTransformation, 'Pure Form');
  assert.deepEqual(actor.system.racialTraits, []);
  actor.system.transformations[0].active = false;
  assert.equal(racialPassiveBonuses093(actor.system, 2, 2).strikePhysical, undefined);
  assert.equal(racialEffectEnabled093(actor.system, 'Elastic Tentacle', 2), false);
  assert.deepEqual(linkedCatalogBuffs(actor), []);
  actor.system.racialTraits = [traitId];
  assert.deepEqual(linkedCatalogBuffs(actor), [linked]);
  assert.equal(prepareCharacterTraits(actor.system)[0].grantedByTransformation, undefined);
});

test('Super Majin has its own secondary trait choice for the life of the Awakening', async () => {
  const { prepareCharacterTraits } = await import('../module/sheets/character-data.mjs');
  const { saveMajinTransformationTrait093 } = await import('../module/rules/majin-transformations-v093.mjs');
  const trait = 'r093_majins_elastic_tentacle';
  const awakening = { id: 1, catalogKey: 'r093_super_majin_super_majin', transformationType: 'manifested_power', active: true };
  const actor = new ActorStub({
    race: 'majin', rulesVersion: '0.9.3', racialTraits: [],
    transformations: [awakening, { id: 2, catalogKey: 'r093_pure_form_pure_form', active: false }]
  });
  const sheet = new DBUCharacterSheet(actor);
  sheet._onViewTransformationTraits({ preventDefault() {}, currentTarget: { dataset: { transIndex: '0' } } });
  assert.match(DialogStub.lastRendered.data.content, /Majin Mania Efeito 5 · Traço secundário/);
  assert.equal(await saveMajinTransformationTrait093(actor, awakening, trait), true);
  assert.equal(actor.system.transformations[0].grantedMajinTraitId, trait);
  assert.equal(actor.system.transformations[1].pureFormTraitId, undefined);
  assert.equal(prepareCharacterTraits(actor.system)[0].grantedByTransformation, 'Super Majin');
  actor.system.transformations.shift();
  assert.deepEqual(prepareCharacterTraits(actor.system), []);
});

test('Internalized Chaos requires the factor and occupies a Form slot', () => {
  const actor = new ActorStub({ race: 'majin', rulesVersion: '0.9.3', racialTraits: [] });
  const nullStage = { active: true, catalogKey: 'r093_chaotic_majin_internalized_chaos', transformationType: 'form_alternate' };
  assert.match(transformationCanActivate093(actor, [nullStage]).reason, /Chaotic Majin/);
  actor.system.racialTraits.push('r093_chaotic_majin_absolute_chaos');
  assert.equal(transformationCanActivate093(actor, [nullStage]).ok, true);
  assert.equal(transformationCanActivate093(actor, [nullStage, { active: true, transformationType: 'form_alternate' }]).ok, false);
});

test('Chaos Die keeps independent opening, extra and reroll limits with round expiry', async () => {
  const { addChanneledChaos093, addChaosDieBonuses093, chaosDieView093, clearChaosDieEncounter093, rollChaosDie093, spendChanneledChaos093, updateChaosDieRound093 } =
    await import('../module/rules/chaos-die-v093.mjs');
  const actor = new ActorStub({
    rulesVersion: '0.9.3', race: 'majin', tier: 3, baseTier: 2,
    transformations: [{ catalogKey: 'r093_pure_form_pure_form', active: true }]
  });
  const events = [];
  actor.update = async (fields, options) => {
    events.push(...(options?.dbuRacialPassives || []));
    applyUpdate(actor, fields);
  };
  actor.isOwner = true;
  actor.testUserPermission = user => user.id === 'owner';
  const owner = { id: 'owner', isGM: false, active: true };
  const gm = { id: 'gm', isGM: true, active: true };
  const old = { user: game.user, users: game.users, Roll: globalThis.Roll, ChatMessage: globalThis.ChatMessage, confirm: DialogStub.confirm };
  let prompts = 0, rolls = 0, face = 4;
  const messages = [];
  actor.name = 'Majin <Ruu>';
  globalThis.ChatMessage = { getSpeaker: () => ({}) };
  globalThis.Roll = class {
    async evaluate() {
      this.total = face;
      this.dice = [{ faces: 6, results: [{ result: face }] }];
      rolls++;
      return this;
    }
    async toMessage(data) { messages.push(data); }
  };
  DialogStub.confirm = async () => { prompts++; return true; };
  const combatant = { actor, id: 'maj' };
  const other = { id: 'other', actor: { uuid: 'Actor.other', system: {} } };
  const combat = { id: 'combat-chaos', round: 1, turn: 0, combatant: other, combatants: [other, combatant] };
  try {
    game.users = [gm, owner];
    game.user = gm;
    await updateChaosDieRound093(combat);
    assert.equal(prompts, 0);
    assert.equal(await addChanneledChaos093(actor, combat), false);
    game.user = owner;
    await updateChaosDieRound093(combat);
    await updateChaosDieRound093(combat);
    assert.equal(prompts, 1);
    assert.equal(rolls, 1);
    assert.equal(messages.length, 1);
    assert.match(messages[0].content, /class="dbu-attack-roll"/);
    assert.match(messages[0].content, /Majin &lt;Ruu&gt; — Chaos Die/);
    assert.match(messages[0].content, /D6 = 4 → 4/);
    assert.match(messages[0].content, /class="dbu-roll-total">4/);
    assert.match(messages[0].content, /Modificadores de Force e Magic \+3<\/strong> até o fim da rodada/);
    assert.equal(await rollChaosDie093(actor, combat), false);
    assert.equal(chaosDieView093(actor, combat).result, 4);
    assert.deepEqual(events.map(({ id, face, rollNumber, mode }) => [id, face, rollNumber, mode]),
      [['chaosDie:4', 4, 1, 'opening']]);

    const expected = [
      { defense: -2, soak: -2 }, { strike: -2, wound: -2 }, { surgency: 6 },
      { fo: 3, ma: 3 }, { ag: 3, te: 3 }, { strike: 3, dodge: 3, wound: 3, soak: 3 }
    ];
    for (const [index, result] of expected.entries()) {
      actor.system.rules093State.chaosDie.die = index + 1;
      const bonuses = {};
      addChaosDieBonuses093(bonuses, actor, 3, 2, combat);
      assert.deepEqual(bonuses, result);
    }
    actor.system.transformations[0].masteryLevel = 3;
    const mastered = {};
    addChaosDieBonuses093(mastered, actor, 3, 2, combat);
    assert.equal(mastered.soak, 6);

    assert.equal(await rollChaosDie093(actor, combat, 'healing'), true);
    assert.equal(await rollChaosDie093(actor, combat, 'healing'), false);
    assert.equal(await rollChaosDie093(actor, combat, 'power'), true);
    assert.equal(await rollChaosDie093(actor, combat, 'power'), false);
    actor.system.racialTraits = ['r093_chaotic_majin_absolute_chaos'];
    actor.system.transformations = [{ catalogKey: 'r093_chaotic_majin_internalized_chaos', active: true }];
    assert.equal(await rollChaosDie093(actor, combat, 'reroll'), true);
    assert.match(messages.at(-1).content, /Internalized Chaos · 4 → 4/);
    assert.equal(await rollChaosDie093(actor, combat, 'reroll'), false);
    assert.deepEqual(chaosDieView093(actor, combat).rollHistory.map(row => [row.source, row.result, row.active]), [
      ['Início da rodada', 4, false], ['Healing Surge', 4, false], ['Controlled Chaos · Power', 4, true]
    ]);
    assert.equal(chaosDieView093(actor, combat).rollHistory.at(-1).faceLabel, 'D6 4 → 4');
    assert.deepEqual(events.map(({ id, face, previousFace, rollNumber, mode }) => [id, face, previousFace, rollNumber, mode]), [
      ['chaosDie:4', 4, undefined, 1, 'opening'], ['chaosDie:4', 4, 6, 2, 'healing'],
      ['chaosDie:4', 4, 4, 3, 'power'], ['chaosDie:4', 4, 4, 4, 'reroll']
    ]);
    const savedChaos = actor.system.rules093State.chaosDie;
    savedChaos.key += ':0:other';
    savedChaos.openingKey += ':0:other';
    combat.previous = { combatantId: combatant.id };
    combat.turn = 1;
    combat.combatant = combatant;
    assert.equal(chaosDieView093(actor, combat).result, 4);
    assert.equal(await rollChaosDie093(actor, combat), false);
    await updateChaosDieRound093(combat);
    assert.equal(actor.system.rules093State.chaosDie.die, 4);
    assert.equal(events.length, 4);
    const stillActive = {};
    addChaosDieBonuses093(stillActive, actor, 3, 2, combat);
    assert.deepEqual(stillActive, { fo: 3, ma: 3 });
    combat.round++;
    combat.turn = 0;
    assert.deepEqual(chaosDieView093(actor, combat).rollHistory, []);
    combat.combatant = other;
    const expired = {};
    addChaosDieBonuses093(expired, actor, 3, 2, combat);
    assert.deepEqual(expired, {});
    await updateChaosDieRound093(combat);
    assert.equal(prompts, 2);
    assert.equal(chaosDieView093(actor, combat).result, 4);
    assert.equal(await rollChaosDie093(actor, combat, 'reroll'), false);

    actor.system.transformations = [{ catalogKey: 'r093_pure_form_pure_form', active: true, masteryLevel: 3 }];
    face = 6;
    assert.equal(await rollChaosDie093(actor, combat, 'healing'), true);
    assert.match(messages.at(-1).content, /\+1 Channeled Chaos<\/strong> · Total 1/);
    assert.equal(await rollChaosDie093(actor, combat, 'healing'), false);
    assert.equal(await rollChaosDie093(actor, combat, 'other'), true);
    assert.equal(chaosDieView093(actor, combat).channeledChaos, 2);
    assert.match(messages.at(-1).content, /Total 2/);

    face = 5;
    assert.equal(await rollChaosDie093(actor, combat, 'other'), true);
    assert.equal(chaosDieView093(actor, combat).channeledChaos, 2);
    assert.doesNotMatch(messages.at(-1).content, /Channeled Chaos/);
    assert.equal(await spendChanneledChaos093(actor, combat), true);
    assert.equal(chaosDieView093(actor, combat).channeledChaos, 1);

    combat.round++;
    DialogStub.confirm = async () => false;
    await updateChaosDieRound093(combat);
    assert.equal(chaosDieView093(actor, combat).result, undefined);
    assert.equal(chaosDieView093(actor, combat).channeledChaos, 1);
    await clearChaosDieEncounter093(combat);
    assert.equal(chaosDieView093(actor, combat).channeledChaos, 0);
    assert.equal(await spendChanneledChaos093(actor, combat), false);
    assert.equal(await addChanneledChaos093(actor, null), false);
    assert.equal(await addChanneledChaos093(actor, combat), true);
    assert.equal(chaosDieView093(actor, combat).channeledChaos, 1);
    assert.equal(chaosDieView093(actor, combat).result, undefined);
    assert.equal(chaosDieView093(actor, combat).canRoll, true);
    assert.equal(await rollChaosDie093(actor, combat), true);
    assert.equal(chaosDieView093(actor, combat).channeledChaos, 1);
  } finally {
    game.user = old.user;
    game.users = old.users;
    globalThis.Roll = old.Roll;
    globalThis.ChatMessage = old.ChatMessage;
    DialogStub.confirm = old.confirm;
  }
});

test('Channeled Chaos lists the uses for the current form, mastery and activated Grand Awakening', async () => {
  const { chaosDieView093 } = await import('../module/rules/chaos-die-v093.mjs');
  const { fullAwakening093 } = await import('../module/rules/sheet-v093.mjs');
  const { hudV2Panel } = await import('../module/automation/scripts/hud-v2-menu.js');
  const pure = { catalogKey: 'r093_pure_form_pure_form', active: true };
  const internalized = { catalogKey: 'r093_chaotic_majin_internalized_chaos', active: false };
  const immemorial = { catalogKey: 'r093_immemorial_chaos_immemorial_chaos', name: 'Immemorial Chaos', awakeningType: 'Super' };
  const actor = new ActorStub({
    rulesVersion: '0.9.3', race: 'majin', racialTraits: ['r093_chaotic_majin_absolute_chaos'],
    transformations: [pure, internalized, immemorial], lifePoints: { value: 5, max: 20 }, kiPool: { value: 5, max: 20 }
  });
  const previousCombat = game.combat;
  const previousConfirm = DialogStub.confirm;
  try {
    activeCombat(actor);
    const combat = game.combat;
    actor.system.rules093State = { chaosDie: { combatId: combat.id, channeledChaos: 2 } };
    const view = () => chaosDieView093(actor);
    const costs = () => view().spendUses.map(use => use.cost);
    const panel = () => hudV2Panel({ tab: 'resources', actor });
    assert.deepEqual(costs(), ['1 stack', '2 stacks', '3 stacks']);
    assert.equal(view().channeledChaos, 2);
    assert.match(panel(), /Ataques sem custo de Ki/);
    assert.doesNotMatch(panel(), /Reduzir dano pela metade|Chaotic Jackpot/);

    pure.masteryLevel = 3;
    assert.deepEqual(costs(), ['1 stack', '2 stacks', '3 stacks', '1 stack']);
    assert.match(panel(), /Reduzir dano pela metade/);
    DialogStub.confirm = async () => false;
    assert.equal(await fullAwakening093(actor, 2), false);
    assert.doesNotMatch(panel(), /Chaotic Jackpot/);
    DialogStub.confirm = async () => true;
    assert.equal(await fullAwakening093(actor, 2), true);
    assert.deepEqual(costs(), ['1 stack', '2 stacks', '3 stacks', '1 stack', '1 ou mais stacks', '2 stacks']);
    assert.match(panel(), /Adicionar Energy Charges/);
    assert.match(panel(), /Fortalecer Pure Form/);

    pure.active = false;
    internalized.active = true;
    assert.deepEqual(costs(), ['1 stack', '1 ou mais stacks']);
    assert.match(panel(), /Internalized Chaos · Unpredictable/);
    assert.doesNotMatch(panel(), /Ataques sem custo de Ki|Fortalecer Pure Form/);
    internalized.active = false;
    assert.match(panel(), /Sensation of Purity/);
    assert.equal(view().canRoll, false);
    assert.deepEqual(view().extras, []);

    assert.equal(chaosDieView093(actor, { ...combat, id: 'new-combat' }).spendUses.length, 1);
    combat.active = false;
    assert.deepEqual(costs(), ['1 stack']);
    assert.equal(view().channeledChaos, 0);
    pure.masteryLevel = 2;
    assert.equal(view(), null);
  } finally {
    game.combat = previousCombat;
    DialogStub.confirm = previousConfirm;
  }
});

test('Mutation passives adjust skill dice, signature costs and size by their own rules', async () => {
  const { racialPassiveBonuses093, mutationSkillRollBonus093 } = await import('../module/rules/racial-passives-v093.mjs');
  const { punchingSizeLead093, sizeLead } = await import('../module/rules/size-v093.mjs');
  const system = { rulesVersion: '0.9.3', race: 'saiyan', racialTraits: ['r093_mutation_captain', 'r093_mutation_tactician'] };
  assert.equal(mutationSkillRollBonus093(system, 'pe'), 1);
  assert.equal(mutationSkillRollBonus093(system, 'sc'), 1);
  assert.equal(mutationSkillRollBonus093(system, 'ma'), 0);

  system.racialTraits = ['r093_mutation_technician'];
  assert.equal(racialPassiveBonuses093(system, 3, 2).energyChargeDiceCategory, 1);
  const attack = technique();
  const before = techniqueKiCost093(attack).finalKP;
  assert.equal(techniqueKiCost093(attack, { system }).finalKP, before - 1);
  system.effectTracking = { enabledPassives: { racial_secondary_technician_3: false } };
  assert.equal(techniqueKiCost093(attack, { system }).finalKP, before);

  system.racialTraits = ['r093_mutation_legendary_saiyan'];
  assert.equal(racialPassiveBonuses093(system, 3, 2).soak, undefined);
  system.combatStates = { raging: true, superior: true };
  assert.deepEqual(racialPassiveBonuses093(system, 3, 2), { battleBornWoundCap: 2, might: 3, wound: 3, soak: 3 });

  system.racialTraits = ['r093_mutation_giant_gene'];
  system.status = { currentSize: 'enormous' };
  const giant = { system };
  const medium = { system: { rulesVersion: '0.9.3', baseSize: 'medium' } };
  assert.equal(sizeLead(giant, medium), 2);
  assert.equal(punchingSizeLead093(giant, medium, 'up'), 1);
  assert.equal(punchingSizeLead093(giant, medium, 'down'), 3);
});

test('Bio-Focus Shinjin sets the Combat Recovery minimum in the HUD and action registry', async () => {
  const { resolveManeuverAction } = await import('../module/automation/scripts/standard-actions.js');
  const { hudV2Panel } = await import('../module/automation/scripts/hud-v2-menu.js');
  const actor = new ActorStub({
    rulesVersion: '0.9.3', race: 'bioAndroid', racialTraits: ['r093_bio_focus_genetic_focus_shinjin']
  });
  const minimum = () => resolveManeuverAction('combatRecovery', actor).actionCost;
  assert.equal(minimum(), 2);
  actor.system.racialTraits.push('r093_genetic_splicing_shinjin_genes_cognitive');
  assert.equal(minimum(), 1);
  assert.match(hudV2Panel({ actor, tab: 'actions', selected: 'recovery' }), /mínimo 1 Action/);
  actor.system.effectTracking = { enabledPassives: { racial_factor_genetic_focus__shinjin_4: false } };
  assert.equal(minimum(), 2);
  assert.match(hudV2Panel({ actor, tab: 'actions', selected: 'recovery' }), /mínimo 2 Actions/);
});

test('Bio-Android adaptation tracks the option, the cap, encounter triggers and spending', async () => {
  const { adaptationView093, adaptationGain093, spendAdaptation093 } = await import('../module/rules/bio-android-v093.mjs');
  const { racialEncounterReset093 } = await import('../module/rules/racial-resources-v093.mjs');
  const { hudV2Panel } = await import('../module/automation/scripts/hud-v2-menu.js');
  const warrior = 'r093_bio_android_artificial_warrior';
  const actor = new ActorStub({
    rulesVersion: '0.9.3', race: 'bioAndroid', racialTraits: [warrior],
    racialOptionSelections: { [warrior]: { 4: 'Genetic Agility' } }
  });
  const points = () => adaptationView093(actor.system).points;
  assert.equal(adaptationView093(actor.system).max, 3);
  assert.deepEqual(adaptationGain093(actor, 'damage', 'fight:1'), {});
  await actor.update(adaptationGain093(actor, 'power'));
  await actor.update(adaptationGain093(actor, 'dodge', 'fight:1'));
  assert.equal(points(), 2);
  assert.deepEqual(adaptationGain093(actor, 'dodge', 'fight:1'), {});
  assert.match(hudV2Panel({ tab: 'resources', actor }), /Adaptation Points[^]*2\/3/);
  await actor.update(adaptationGain093(actor, 'dodge', 'fight:2'));
  assert.equal(points(), 3);
  assert.deepEqual(adaptationGain093(actor, 'power'), {});
  assert.equal(await spendAdaptation093(actor, 4), false);
  assert.equal(await spendAdaptation093(actor, 2), true);
  assert.equal(points(), 1);
  await actor.update(racialEncounterReset093(actor.system));
  assert.equal(points(), 0);
  actor.system.racialOptionSelections[warrior][4] = 'Pursuit of Perfection';
  assert.equal(adaptationView093(actor.system).max, 4);
});

test('Bio-Android forms use the right Null Stage, Holding Back AMB and base Stress', async () => {
  const { bioAndroidFormIssue093, larvaModifier093 } = await import('../module/rules/bio-android-v093.mjs');
  const { isNullStage093 } = await import('../module/rules/majin-transformations-v093.mjs');
  const { transformationEntryAspects } = await import('../module/rules/transformation-aspects-v093.mjs');
  const { requiresTransformationReview093 } = await import('../module/rules/transformations-v093.mjs');
  const row = key => ({ ...CATALOGS_093.transformations[key], catalogKey: key, active: true, transformationType: 'form_alternate' });
  const suppressed = row('r093_awoken_genetics_suppressed_genetics');
  const larva = row('r093_larva_form_larva_form');
  const evolved = row('r093_super_perfect_form_super_perfect_form');
  const legendary = row('r093_super_perfecter_form_super_perfect_form');
  const system = { rulesVersion: '0.9.3', race: 'bioAndroid', tier: 3, baseTier: 3, racialTraits: [
    'r093_bio_android_uncanny_monster', 'r093_bio_android_offensive_design', 'r093_bio_android_defensive_design'
  ], tracking: { holdingBackStacks: 2 } };
  const actor = new ActorStub(system);
  assert.equal(isNullStage093(suppressed), true);
  assert.equal(transformationCanActivate093(actor, [suppressed]).ok, true);
  assert.equal(larvaModifier093(system, larva, 'ag'), -2);
  assert.equal(larvaModifier093(system, larva, 'in'), null);
  assert.equal(transformationCanActivate093(actor, [larva]).ok, true);
  assert.equal(requiresTransformationReview093(larva), false);
  system.tracking.holdingBackStacks = 0;
  assert.match(bioAndroidFormIssue093(system, larva), /Holding Back/);
  assert.equal(transformationCanActivate093(actor, [evolved]).ok, false);
  system.transformations = [
    { ...row('r093_bio_super_saiyan_bio_super_saiyan'), masteryLevel: 1, stressTest: 13 },
    { ...row('r093_perfection_perfection'), gradeOrStacks: '2/2' }
  ];
  assert.equal(transformationCanActivate093(actor, [evolved]).ok, true);
  assert.equal(transformationEntryAspects(system, evolved).stressRequirement, 17);
  assert.notEqual(evolved.name, legendary.name);
  assert.equal(CATALOGS_093.advantages['Drain Life'].tpPerRank[0], 8);
});

test('Combat Blueprint grants Pursuit once at round start and Survivor only on a qualifying spend', async () => {
  const { adaptationDamage093, combatBlueprintRound093, spendAdaptation093 } = await import('../module/rules/bio-android-v093.mjs');
  const warrior = 'r093_bio_android_artificial_warrior';
  const actor = new ActorStub({
    rulesVersion: '0.9.3', race: 'bioAndroid', tier: 2,
    racialTraits: [warrior, 'r093_bio_android_combat_blueprint'],
    racialOptionSelections: { [warrior]: { 4: 'Pursuit of Perfection' } },
    rules093State: { adaptation: { points: 3 } }
  });
  const points = () => actor.system.rules093State.adaptation.points;
  assert.equal(await combatBlueprintRound093(actor, 'battle:1'), true);
  assert.equal(await combatBlueprintRound093(actor, 'battle:1'), false);
  assert.equal(points(), 4);
  await combatBlueprintRound093(actor, 'battle:2');
  await spendAdaptation093(actor, 1);
  assert.equal(await combatBlueprintRound093(actor, 'battle:2'), false);
  assert.equal(points(), 3);
  actor.system.racialOptionSelections[warrior][4] = 'Genetic Survivor';
  const incoming = { adaptHit: 2, blueprintSurvivor: true };
  const damage = (category, round = 'battle:2') => adaptationDamage093(actor.system, incoming, category, round);
  const effect = damage('lethal');
  assert.equal(effect.category, 'direct');
  assert.equal(effect.reduction, 4);
  assert.deepEqual(damage('standard').updates, {});
  await spendAdaptation093(actor, effect.points, effect.updates);
  await actor.update({ 'system.rules093State.adaptation.points': 3 });
  assert.equal(damage('lethal').category, 'lethal');
  assert.equal(damage('direct', 'battle:3').category, 'standard');
  actor.system.racialTraits.pop();
  assert.equal(damage('lethal', 'battle:3').category, 'lethal');
});

test('Chaos Die extras record a manual D6 result and enforce the selected source limit', async () => {
  const { chaosDieView093, promptChaosDieExtra093 } = await import('../module/rules/chaos-die-v093.mjs');
  const actor = new ActorStub({
    rulesVersion: '0.9.3', race: 'majin', tier: 2,
    transformations: [{ catalogKey: 'r093_pure_form_pure_form', active: true }]
  });
  const owner = { id: 'owner', active: true, isGM: false };
  actor.isOwner = true;
  actor.testUserPermission = user => user === owner;
  const combat = { id: 'chaos-test', round: 1, combatants: [{ actor }] };
  const old = { user: game.user, users: game.users, combat: game.combat, roll: globalThis.Roll,
    chat: globalThis.ChatMessage, wait: DialogStub.wait };
  const messages = [];
  let source = 'healing';
  let face = '6';
  let dice = 0;
  try {
    Object.assign(game, { combat, user: owner, users: [owner] });
    globalThis.ChatMessage = { getSpeaker: () => ({}), create: async data => messages.push(data) };
    globalThis.Roll = class {
      async evaluate() { dice++; this.total = 3; return this; }
      async toMessage(data) { messages.push(data); }
    };
    DialogStub.wait = async ({ content, buttons }) => {
      assert.match(content, /<option value="other">Outro efeito autorizado pela mesa/);
      assert.match(content, /Registrar 6 manualmente/);
      return buttons.apply.callback({ find: selector => ({ val: () => selector.endsWith('face') ? face : source }) });
    };
    assert.equal(await promptChaosDieExtra093(actor), true);
    assert.equal(dice, 0);
    assert.equal(chaosDieView093(actor).result, 6);
    assert.equal(chaosDieView093(actor).channeledChaos, 1);
    assert.match(messages[0].content, /Healing Surge/);
    assert.match(messages[0].content, /Resultado manual/);
    assert.equal(await promptChaosDieExtra093(actor), false);
    source = 'other';
    face = '7';
    assert.equal(await promptChaosDieExtra093(actor), false);
    face = '';
    assert.equal(await promptChaosDieExtra093(actor), true);
    assert.equal(dice, 1);
    assert.equal(chaosDieView093(actor).result, 3);
    assert.equal(chaosDieView093(actor).channeledChaos, 1);
    assert.doesNotMatch(messages[1].content, /Resultado manual/);
    assert.deepEqual(chaosDieView093(actor).rollHistory.map(row => [row.faceLabel, row.manual, row.active, row.effect]), [
      ['D6 6', true, false, 'Combat Rolls e Soak +2'],
      ['D6 3', false, true, 'Surgency +4']
    ]);
  } finally {
    Object.assign(game, { combat: old.combat, user: old.user, users: old.users });
    globalThis.ChatMessage = old.chat;
    globalThis.Roll = old.roll;
    DialogStub.wait = old.wait;
  }
});

test('Channeled Chaos applies the chosen start-of-round effects and adjusts a result only once', async () => {
  const { addChaosDieBonuses093, chaosDieView093, channeledChaosAttackEffects093, useChanneledChaos093,
    updateChaosDieRound093 } = await import('../module/rules/chaos-die-v093.mjs');
  const owner = { id: 'owner', active: true };
  const actor = new ActorStub({
    rulesVersion: '0.9.3', race: 'majin', tier: 2,
    transformations: [{ catalogKey: 'r093_pure_form_pure_form', active: true }],
    rules093State: { chaosDie: { combatId: 'chaos-spend', channeledChaos: 6 } }
  });
  actor.isOwner = true;
  actor.testUserPermission = user => user === owner;
  const combat = { id: 'chaos-spend', round: 1, turn: 0, combatants: [{ actor }] };
  const old = { user: game.user, users: game.users, combat: game.combat, chat: globalThis.ChatMessage,
    wait: DialogStub.wait, roll: globalThis.Roll };
  const messages = [];
  try {
    Object.assign(game, { user: owner, users: [owner], combat });
    globalThis.ChatMessage = { getSpeaker: () => ({}), create: async data => messages.push(data) };
    globalThis.Roll = class {
      async evaluate() { this.total = 4; return this; }
      async toMessage(data) { messages.push(data); }
    };
    DialogStub.wait = async ({ content, buttons }) => {
      assert.match(content, /Aplicar os dois efeitos · 5 stacks/);
      return buttons.roll.callback({ find: () => ({ val: () => 'freeKi,extraDamage' }) });
    };
    await updateChaosDieRound093(combat);
    assert.deepEqual(channeledChaosAttackEffects093(actor), { freeKi: true, extraDamage: true });
    assert.equal(chaosDieView093(actor).channeledChaos, 1);
    assert.equal(await useChanneledChaos093(actor, 'adjustUp'), true);
    assert.equal(chaosDieView093(actor).result, 5);
    assert.equal(chaosDieView093(actor).channeledChaos, 0);
    assert.match(messages.at(-1).content, /Chaos Die 4 → 5/);
    const [adjusted] = chaosDieView093(actor).rollHistory;
    assert.equal(adjusted.faceLabel, 'D6 4 → 5');
    assert.equal(adjusted.effect, 'Modificadores de Agility e Tenacity +2');
    assert.equal(adjusted.active, true);
    const bonuses = {};
    addChaosDieBonuses093(bonuses, actor, 2, 1);
    assert.deepEqual(bonuses, { ag: 2, te: 2 });

    actor.system.rules093State.chaosDie.channeledChaos = 6;
    assert.equal(await useChanneledChaos093(actor, 'adjustUp'), false);
    assert.equal(await useChanneledChaos093(actor, 'freeKi'), false);
    combat.round++;
    combat.turn = 1;
    assert.deepEqual(channeledChaosAttackEffects093(actor), { freeKi: false, extraDamage: false });
    assert.equal(await useChanneledChaos093(actor, 'extraDamage'), false);
  } finally {
    Object.assign(game, { user: old.user, users: old.users, combat: old.combat });
    globalThis.ChatMessage = old.chat;
    globalThis.Roll = old.roll;
    DialogStub.wait = old.wait;
  }
});

test('Chaos Die controls target a die in the current round from the resource panel', async () => {
  const { addChaosDieBonuses093, chaosDieView093, rollChaosDie093, useChanneledChaos093 } =
    await import('../module/rules/chaos-die-v093.mjs');
  const { hudRacialResources } = await import('../module/automation/scripts/hud-racial-resources.js');
  const { hudV2Panel } = await import('../module/automation/scripts/hud-v2-menu.js');
  const actor = new ActorStub({
    rulesVersion: '0.9.3', race: 'majin', tier: 2, baseTier: 1,
    racialTraits: ['r093_chaotic_majin_absolute_chaos'],
    transformations: [{ catalogKey: 'r093_chaotic_majin_internalized_chaos', active: true }],
    rules093State: { chaosDie: { combatId: 'chaos-dice', channeledChaos: 2 } }
  });
  actor.isOwner = true;
  const owner = { id: 'owner', active: true };
  actor.testUserPermission = user => user === owner;
  const combat = { id: 'chaos-dice', round: 1, turn: 0, combatants: [{ actor }] };
  const old = { user: game.user, users: game.users, combat: game.combat, chat: globalThis.ChatMessage, roll: globalThis.Roll };
  const dice = [1, 4, 5];
  try {
    Object.assign(game, { user: owner, users: [owner], combat });
    globalThis.ChatMessage = { getSpeaker: () => ({}), create: async () => {} };
    globalThis.Roll = class {
      async evaluate() { this.total = dice.shift(); return this; }
      async toMessage() {}
    };
    assert.equal(await rollChaosDie093(actor), true);
    assert.equal(await rollChaosDie093(actor, combat, 'other'), true);
    const [first, second] = chaosDieView093(actor).rollHistory;
    assert.deepEqual([first.effect, second.effect], ['Defense Value e Soak −1', 'Modificadores de Force e Magic +2']);
    const panel = hudV2Panel({ tab: 'resources', actor });
    assert.ok(panel.indexOf('Rolar Chaos Die') >= 0 && panel.indexOf('Rolar Chaos Die') < panel.indexOf('Dado 1'));
    assert.match(panel, /Dado 1 · D6 1[^]*data-hud-id="chaos-roll-1-adjustUp"/);
    assert.match(panel, /Dado 2 · D6 4[^]*data-hud-id="chaos-roll-2-reroll"/);
    const control = hudRacialResources(actor).flatMap(group => group.controls)
      .find(entry => entry.id === 'chaos-roll-1-adjustUp');
    assert.equal(await control.run(), true);
    assert.equal(await useChanneledChaos093(actor, 'adjustUp', combat, first.id), false);
    assert.equal(chaosDieView093(actor).result, 4);
    const reroll = hudRacialResources(actor).flatMap(group => group.controls)
      .find(entry => entry.id === 'chaos-roll-1-reroll');
    assert.equal(reroll.enabled, true);
    assert.equal(await reroll.run(), true);
    assert.equal(await useChanneledChaos093(actor, 'reroll', combat, second.id), false);
    const view = chaosDieView093(actor);
    assert.deepEqual(view.rollHistory.map(row => [row.faceLabel, row.active]), [
      ['D6 1 → 2 → 5', false], ['D6 4', true]
    ]);
    const bonuses = {};
    addChaosDieBonuses093(bonuses, actor, 2, 1);
    assert.deepEqual(bonuses, { fo: 2, ma: 2 });
    combat.round++;
    assert.deepEqual(chaosDieView093(actor).rollHistory, []);
    assert.equal(await useChanneledChaos093(actor, 'adjustUp', combat, first.id), false);
  } finally {
    Object.assign(game, { user: old.user, users: old.users, combat: old.combat });
    globalThis.ChatMessage = old.chat;
    globalThis.Roll = old.roll;
  }
});

test('Wind, Favored Element and Slashing use Force once and display the derived defenses', () => {
  const ref = { foundation:'Magic', profile:'Elemental (Wind)' };
  const system = { rulesVersion:'0.9.3', tier:1, baseTier:1, attackRefs:[ref],
    talents:['r093_elementalist'], talentSelections:{ elementalist:ref.profile, favoredForce:true },
    aptitudes:{haste:5, awareness:3, defenseValue:11}, status:{soak:7}, attributes:{fo:{totalScore:9}, ma:{totalScore:4}} };
  const sheet = new DBUCharacterSheet(new DBUActor(system));
  sheet.actor._getSelfBenefitAura = () => null;
  const data = {};
  sheet._prepareAttackRefData(data,system);
  const row=data.attackRefs[0];
  assert.deepEqual([row.defense,row.soak],[11,7]);
  for(const formula of [row.strikeFormula,sheet._calcTechStrike(ref,system,1).formula]) assert.match(formula,/\+9$/);
  for(const formula of [row.woundFormula,sheet._calcTechWound(ref,system,1).formula]) assert.match(formula,/\+13$/);
});

test('Quick to Master and Technician rebuild a single attack without changing future rolls', async () => {
  const {attackChoice} = await import('../module/automation/scripts/combat/attack/dialog.js');
  const tech = {id:1,name:'Test',foundation:'Physical',profile:'Simple',advantages:[],disadvantages:[{name:'Inaccurate',ranks:1}]};
  const system = {rulesVersion:'0.9.3',tier:1,baseTier:1,aptitudes:{haste:5,awareness:3},signatureTechniques:[tech],
    racialTraits:['r093_mutation_technician','r093_earthlings_quick_to_master']};
  const actor = new ActorStub(system);
  actor._getSelfBenefitAura=()=>null;
  actor.sheet = new DBUCharacterSheet(actor);
  const source = {key:'tech_1',...tech};
  const result = attackChoice(actor,{}, {quickMaster:'Power Shot',technicianIgnore:true}, {source}, null);
  assert.equal(result.use.charges,1);
  assert.match(result.source.strikeFormula,/\+8$/);
  assert.match(result.source.woundFormula,/\+2$/);
  assert.equal(result.source.disadvantages.length,0);
  assert.equal(tech.disadvantages.length,1);
  assert.equal(tech.advantages.length,0);
  assert.ok(attackChoice(actor,{}, {quickMaster:'Accurate'}, {source},null).source.triggerIssue);
});

test('Slashing charges at declaration only once, or on Dodge when the attacker cannot update the target', async () => {
  const {declareSlashing}=await import('../module/automation/scripts/attack.js');
  const {createDefenseCore}=await import('../module/automation/scripts/combat/defense-core.js');
  const actor=new ActorStub({rulesVersion:'0.9.3',combatTabState:{roundDodgeCount:0},baseTier:1});
  const {dbuRollDodge}=createDefenseCore({dbuPrepareSheet:async()=>({})});
  const previous=globalThis.Roll;
  globalThis.Roll=class {
    constructor(formula){this.formula=formula;this.dice=[{results:[{result:5}]}];this.total=4}
    async evaluate(){return this}
    toJSON(){return {formula:this.formula,total:this.total}}
  };
  try {
    await declareSlashing(actor,'a');
    await declareSlashing(actor,'a');
    assert.equal(actor.system.combatTabState.roundDodgeCount,1);
    const dodge=id=>dbuRollDodge(actor,{silent:true,slashingId:id});
    assert.match((await dodge('a')).localRoll.formula,/\(-1\)/);
    assert.equal(actor.system.combatTabState.roundDodgeCount,1);
    assert.match((await dodge('b')).localRoll.formula,/\(-2\)/);
    assert.equal(actor.system.combatTabState.roundDodgeCount,2);
  } finally {globalThis.Roll=previous}
});

test('Long Range and temporary ranks apply once on Attack Ref and never persist', async () => {
  const {attackChoice} = await import('../module/automation/scripts/combat/attack/dialog.js');
  const ref = { foundation:'Energy',profile:'Simple',targetRange:9,grantedAdvantages:[] };
  const system = {rulesVersion:'0.9.3',tier:2,baseTier:1,attackRefs:[ref],
    aptitudes:{haste:5,awareness:3},status:{longRangeNumeric:9},attributes:{fo:{totalScore:4}}};
  const actor = new DBUActor(system);
  actor._getSelfBenefitAura=()=>null;
  actor.sheet = new DBUCharacterSheet(actor);
  const context={};
  actor.sheet._prepareAttackRefData(context,system);
  const source={...context.attackRefs[0],key:'ref_0'};
  const choose = selection=>attackChoice(actor,{},selection,{source},null).source;
  assert.match(choose({longRange:true}).strikeFormula,/\+6$/);
  assert.match(choose({longRange:false}).strikeFormula,/\+8$/);
  const boosted=choose({longRange:true,temporary:['Accurate','Long Shot','Power Shot']});
  assert.match(boosted.strikeFormula,/\+10$/);
  assert.match(boosted.woundFormula,/\+10$/);
  assert.equal(boosted.powerShot,1);
  assert.equal(ref.targetRange,9);
  assert.equal(ref.grantedAdvantages.length,0);
  assert.match(choose({}).strikeFormula,/\+6$/);
});

test('Long Range uses base Tier. Temporary Signature ranks stack with Enhanced Fist within the cap',async()=>{
  const {attackChoice}=await import('../module/automation/scripts/combat/attack/dialog.js');
  const tech={id:1,foundation:'Physical',profile:'Simple',advantages:[],disadvantages:[]};
  const system={rulesVersion:'0.9.3',tier:2,baseTier:1,signatureTechniques:[tech],talents:['r093_enhanced_fist'],aptitudes:{haste:5,awareness:3}};
  const actor=new ActorStub(system);
  actor._getSelfBenefitAura=()=>null;
  actor.sheet=new DBUCharacterSheet(actor);
  const source={key:'tech_1',...tech,strikeFormula:'1d10+8',woundFormula:'1d10'};
  const choose=(selection,overrides={})=>attackChoice(actor,{},selection,{source:{...source,...overrides}},null).source;
  assert.equal(choose({longRange:true}).strikeFormula,'1d10+8-2');
  assert.equal(choose({longRange:true},{weaponCategory:'precision'}).strikeFormula,'1d10+8');
  const attack=choose({temporary:['Power Shot','Accurate'],enhanced:true});
  assert.equal(attack.powerShot,2);
  assert.match(attack.woundFormula,/\+8$/);
  assert.equal(attack.kiCost,choose({enhanced:true}).kiCost);
  assert.ok(choose({temporary:['Power Shot','Power Shot','Power Shot'],enhanced:true}).triggerIssue);
  assert.ok(choose({temporary:['invalid']}).triggerIssue);
  assert.deepEqual(tech.advantages,[]);
});
