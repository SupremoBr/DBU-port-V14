import { geneticTraits, superGeneticTraits, minionFactor, standOut, cyberPrefix } from './data/additions-v093.mjs';
import { uses093 } from './v093.mjs';

export const bioPower = 'r093_bio_power_bio_power';
export const geneticForm = 'r093_genetic_form_genetic_form';
export const superGenetic = 'r093_super_genetic_form_super_genetic_form';
export const savior = 'r093_savior_from_heaven_savior_from_heaven';
export const legendaryMonster = 'r093_legendary_monster_legendary_monster';
export const peak = 'r093_peak_of_power_peak_of_power';
export const sword = 'r093_super_saiyan_sword_super_saiyan_sword';
const saves = ['Corporeal','Cognitive','Impulsive','Morale'];
const first = ['Bulky','Raging','Mindful','High Speed'];
const second = ['Bursting','Draining','Long Transformation (LV1)','Rampaging (LV1)'];

export function formFields093(system, row, mastery, monsterNames, geneFactors) {
  const key = row.catalogKey;
  const fields = [];
  const add = (id,label,options) => fields.push({id,label,options:options.map(item=>{
    const [value,requirement] = Array.isArray(item) ? item : [item];
    return { value, label:requirement ? value+' · '+requirement : value };
  })});
  if (key === legendaryMonster) add('monster','Monstrous Trait',monsterNames);
  if ([bioPower,geneticForm].includes(key)) {
    add('save1','Enhanced Save 1',saves);
    add('save2','Enhanced Save 2',saves);
  }
  if (key === geneticForm) {
    add('aspect1','Aspecto principal',first);
    if (!mastery) add('aspect2','Aspecto anterior à maestria',second);
    const owned = new Set(geneFactors.filter(g=>system.racialTraits?.includes(g.id)).map(g=>g.name.split(' [')[0]+' Factor Trait'));
    const available = geneticTraits.filter(([,required])=>owned.has(required));
    for (let i=1;i<=(mastery>=2 ? 3 : 2);i++) add('gene'+i,'Genetic Trait '+i,available);
  }
  if (key === superGenetic) {
    const parent = system.transformations?.find(t=>t.catalogKey === geneticForm && t.masteryLevel >= 2)?.formChoices093 || {};
    const selected = [parent.gene1,parent.gene2,parent.gene3].filter(Boolean).map(n=>n+' Genetic Trait');
    add('superGene','Super Genetic Trait',superGeneticTraits.filter(([,required])=>selected.includes(required)));
  }
  return fields;
}

export function formExtras093(row, mastery) {
  const key = row.catalogKey;
  const config = row.formChoices093 || {};
  const aspects = [];
  if ([bioPower,geneticForm].includes(key)) {
    const selected = saves.filter(s => s === config.save1 || s === config.save2);
    if (selected.length) aspects.push('Enhanced Save ('+selected.join('/')+')');
  }
  if (key === geneticForm) {
    if (first.includes(config.aspect1)) aspects.push(config.aspect1);
    if (!mastery && second.includes(config.aspect2)) aspects.push(config.aspect2 === 'Draining' ? 'Draining (LV2)' : config.aspect2);
    if (mastery >= 2 && ['Mindful','Raging'].includes(config.aspect1)) aspects.push('Innate State ('+config.aspect1+')');
  }
  if (mastery && [bioPower,geneticForm,savior].includes(key)) {
    aspects.push('Realization','Scaling (LV'+(key === savior && mastery >= 4 ? 4 : Math.min(2,mastery))+')');
  }
  if (mastery && key === superGenetic) aspects.push('Scaling (LV2)');
  if (key === bioPower && mastery >= 3) aspects.push('Natural (LV1)');
  return aspects;
}

export function minionChoices093(system) {
  if (!uses093(system) || system.minion?.enabled || !system.racialTraits?.includes(minionFactor)) return null;
  return system.racialOptionSelections?.[minionFactor] || {};
}

export function factorFields093(system, skills) {
  const opts = minionChoices093(system);
  const fields = [];
  function add(id,key,label,values,other) {
    const saved = system.racialOptionSelections?.[id]?.[key];
    fields.push({path:'racialOptionSelections.'+id+'.'+key,label,
      options:values.filter(([v])=>v!==other).map(([id,name])=>({id,name,selected:saved===id}))});
  }
  if (opts) {
    for (const n of [1,2]) {
      add(minionFactor,'attribute'+n,'More than a Minion · atributo '+n,
        ['ag','fo','te','sc','in','ma','pe'].map(k=>[k,k.toUpperCase()]),opts['attribute'+(3-n)]);
      add(minionFactor,'skill'+n,'Perícia gratuita '+n,skills.map(s=>[s.id,s.name]),opts['skill'+(3-n)]);
    }
    add(minionFactor,'standOut','Stand Out Trait',standOut.map(name=>[name,name]));
  }
  const limb = cyberPrefix+'robotic_limb';
  if (system.racialTraits?.includes(limb)) add(limb,'limb','Robotic Limb',[['offensive','Offensive Limb'],['defensive','Defensive Limb']]);
  return fields;
}

export function additionBonuses093(system, totals, tier, baseTier) {
  if (!uses093(system)) return;
  const add = (key,n) => { totals[key] = (totals[key] || 0)+n; };
  const minion = minionChoices093(system);
  if (minion) {
    add('racialLife',2);
    if (minion.standOut === 'Stand Out Guy') {
      add('wound',tier); add('soak',tier); add('poolPerLevel',1);
    }
  }
  const forms = system.transformations || [];
  const active = key => forms.find(t=>t.active && t.catalogKey === key);
  if (active(legendaryMonster)) {
    add('poolPerLevel',2); add('wound',baseTier); add('soak',baseTier);
  }
  if (active(peak)) {
    add('poolPerLevel',2);
    if (!forms.some(t=>/^(form|enhancement)/.test(t.transformationType))) {
      for (const key of ['ag','fo','te','in','ma',...saves.map(s=>s.toLowerCase()+'Save')]) add(key,baseTier);
    }
  }
  if (active(bioPower)?.masteryLevel >= 1 && system.tracking?.powerStacks >= 2) {
    for (const roll of ['strike','dodge','wound']) add(roll+'CT',1);
  }
  if (active(bioPower)?.masteryLevel >= 2 && system.tracking?.powerStacks >= 3) {
    add('soak',tier); add('surgency',tier);
  }
  if (active(savior) && system.race === 'saiyan') {
    const bb = system.battleBorn || {};
    const unstable = bb.wound || 0;
    const mastery = active(savior).masteryLevel ?? Number(!!active(savior).mastered);
    if (mastery < 3 && unstable) add('surgency',-unstable*tier);
    if (mastery && (bb.strike || 0)+(bb.dodge || 0)+unstable >= 4) {
      add('soak',tier); add('surgency',tier);
    }
    for (const roll of ['strike','dodge','wound']) if (bb[roll]) add(roll+'CT',bb[roll]);
  }
  if (active(savior)?.masteryLevel >= 3) {
    for (const key of ['ag','fo','te','in','ma']) add(key,tier);
  }
  if (active(geneticForm)?.masteryLevel >= 2 && active(geneticForm).formChoices093?.aspect1 === 'High Speed') add('ag',tier);
}
