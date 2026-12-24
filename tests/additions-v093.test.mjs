import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOGS_093 as catalog} from '../module/rules/catalogs-v093.mjs';
import {cyberPrefix, minionFactor, newForms} from '../module/rules/data/additions-v093.mjs';
import {bioPower, geneticForm, superGenetic, savior, legendaryMonster, formFields093, additionBonuses093} from '../module/rules/additions-v093.mjs';
import {adaptationView093,adaptationGain093,adaptationPath093,bioAndroidFormIssue093} from '../module/rules/bio-android-v093.mjs';
import {transformationEntryAspects, transformationAspects} from '../module/rules/transformation-aspects-v093.mjs';
import {racialPassiveBonuses093} from '../module/rules/racial-passives-v093.mjs';
import {signatureForUse093,withFavorite093,techniqueKiCost093} from '../module/rules/techniques-v093.mjs';

const bio = () => ({rulesVersion:'0.9.3',race:'bioAndroid',tier:4,baseTier:4,
  racialTraits:['r093_bio_android_artificial_warrior','r093_genetic_splicing_saiyan_genes_any_you_decide'], transformations:[]});
const row = (key,masteryLevel=0)=>({...newForms[key],catalogKey:key,active:true,masteryLevel});

test('Official additions register seven distinct entries and keep the corrected title and canonical sources',()=>{
  assert.equal(Object.keys(newForms).length,7);
  assert.equal(catalog.transformations[geneticForm].name,'Genetic Form');
  assert.equal(catalog.transformations[legendaryMonster].attrBonuses.in,'+2');
  assert.equal(catalog.racialTraits.factors.filter(t=>t.source==='https://dbu-rpg.com/cybernetic-traits/').length,13);
  assert.ok(catalog.racialTraits.factors.find(t=>t.id===minionFactor).factor.standalone);
  for(const form of Object.values(newForms)) assert.ok(form.traitGroups.length && catalog.transformations[form.id]===form);
});

test('Bio Power increases AP from Power Up only while active and respects the maximum',()=>{
  const s=bio(), t=row(bioPower);
  s.transformations.push(t);
  assert.equal(adaptationView093(s).max,4);
  assert.equal(adaptationGain093({system:s},'power')[adaptationPath093].points,2);
  t.masteryLevel=3;
  assert.equal(adaptationView093(s).max,5);
  s.rules093State={adaptation:{points:4}};
  assert.equal(adaptationGain093({system:s},'power')[adaptationPath093].points,5);
  t.active=false;
  assert.equal(adaptationView093(s).max,3);
  assert.equal(adaptationView093(s).points,3);
});

test('Genetic selections persist in serialized rows and Super Genetic Form requires the corresponding trait',()=>{
  const s=bio(), t=row(geneticForm,2);
  t.formChoices093={gene1:'S-Cell Awakening',save1:'Impulsive',save2:'Morale',aspect1:'High Speed'};
  s.transformations.push(JSON.parse(JSON.stringify(t)));
  const fields = form=>formFields093(s,form,form.masteryLevel,[],catalog.racialTraits.bioAndroid);
  assert.equal(fields(t).filter(f=>f.id.startsWith('gene')).length,3);
  assert.deepEqual(fields(t).find(f=>f.id==='gene1').options.map(o=>o.value),['S-Cell Awakening']);
  assert.ok(transformationAspects(s,s.transformations[0]).includes('Enhanced Save (Impulsive/Morale)'));
  assert.equal(transformationEntryAspects(s,t).scalingLevel,2);
  const evolved=row(superGenetic);
  assert.equal(transformationEntryAspects(s,evolved).stressRequirement,21);
  assert.deepEqual(fields(evolved)[0].options.map(o=>o.value),['S-Cell Ascension']);
  s.transformations[0].masteryLevel=1;
  assert.ok(bioAndroidFormIssue093(s,evolved));
  assert.equal(fields(evolved)[0].options.length,0);
  assert.equal(transformationEntryAspects(s,row(savior,4),{higherScales:0}).stressRequirement,21);
});

test('More than a Minion is disabled for actual minions and does not replace racial traits',()=>{
  const s=bio();
  s.racialTraits.push(minionFactor);
  s.racialOptionSelections={[minionFactor]:{standOut:'Stand Out Guy'}};
  const totals={};
  additionBonuses093(s,totals,2,1);
  assert.deepEqual(totals,{racialLife:2,soak:2,wound:2,poolPerLevel:1});
  s.minion={enabled:true};
  const off={};
  additionBonuses093(s,off,2,1);
  assert.deepEqual(off,{});
});

test('Cybernetic limit counts distinct traits and Cyborg separately, ignoring a fifth benefit',()=>{
  const s=bio();
  s.racialTraits=['cyborg','life_support','life_support','armor_plating','rocket_sleeves','emergency_energy_supplies','synthetic_muscle'].map(n=>cyberPrefix+n);
  assert.deepEqual(racialPassiveBonuses093(s,3,2),{racialLife:0,surgency:4,dr:3,corporealSave:3,soak:3,boostedSpeed:3,extraSurge:1});
});

test('Signature Amplifier grants one free rank only for Physical or Energy and one optional charge per encounter',()=>{
  const s=bio(), t={id:1,profile:'Simple',foundation:'Physical',advantages:[]};
  s.racialTraits.push(cyberPrefix+'signature_amplifier');
  s.signatureTechniques=[t];
  const augmented=withFavorite093(t,s);
  assert.equal(augmented.advantages[0].name,'Power Shot');
  assert.equal(withFavorite093(augmented,s).advantages[0].ranks,1);
  assert.equal(techniqueKiCost093(t,{system:s}).finalKP,techniqueKiCost093(augmented,{system:s}).finalKP);
  const roll=()=>signatureForUse093(s,{key:'tech_1'},'combat:1',{amplifier:true});
  assert.equal(roll().charges,1);
  s.combatTabState={resourceUsage:{encounter:{signatureAmplifier:1}}};
  assert.ok(roll().issue);
  assert.equal(withFavorite093({...t,foundation:'Magic'},s).advantages.length,0);
});

test('Savior from Heaven permits a sixth Wound stack only in the active form',async()=>{
  const {battleBornCaps093}=await import('../module/rules/runtime-v093.mjs');
  const s={...bio(),race:'saiyan',transformations:[row(savior,1)],battleBorn:{wound:5,dodge:1,strike:2}};
  const bonuses={};
  additionBonuses093(s,bonuses,2,2);
  assert.equal(bonuses.woundCT,5);
  assert.equal(bonuses.surgency,-8);
  assert.equal(battleBornCaps093(s).wound,6);
  s.transformations[0].active=false;
  const off={};
  additionBonuses093(s,off,2,2);
  assert.deepEqual(off,{});
  assert.equal(battleBornCaps093(s).wound,2);
});
