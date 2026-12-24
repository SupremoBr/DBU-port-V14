// Official choice names and prerequisites. Full effects are linked from the sheet.
export const geneticTraits = [
  ["Bio-Overdrive", "Android Cybernetics Factor Trait"],
  ["Angelic Awakening", "Angel Genes Factor Trait"],
  ["Evolutionary Awakening", "Arcosian Genes Factor Trait"],
  ["Gaze Awakening", "Cerealian Genes Factor Trait"],
  ["Demonic Awakening", "Demon Genes Factor Trait"],
  ["Earthling Awakening", "Earthling Genes Factor Trait"],
  ["Glass Awakening", "Glass Genes Factor Trait"],
  ["Unbound Awakening", "Heran Genes Factor Trait"],
  ["Heroic Awakening", "Konatsian Genes Factor Trait"],
  ["Majin Awakening", "Majin Genes Factor Trait"],
  ["Namekian Awakening", "Namekian Genes Factor Trait"],
  ["Feline Awakening", "Neko Majin Genes Factor Trait"],
  ["Neo Awakening", "Neo-Tuffle Genes Factor Trait"],
  ["Custom Awakening", "Other Genes Factor Trait"],
  ["S-Cell Awakening", "Saiyan Genes Factor Trait"],
  ["Shadow Awakening", "Shadow Dragon Genes Factor Trait"],
  ["Shinjin Awakening", "Shinjin Genes Factor Trait"],
  ["Yardrat Awakening", "Yardrat Genes Factor Trait"],
];
export const superGeneticTraits = [
  ["Ultimate Overdrive", "Bio-Overdrive Genetic Trait"],
  ["Angelic Instinct", "Angelic Awakening Genetic Trait"],
  ["Evolutionary Brilliance", "Evolutionary Awakening Genetic Trait"],
  ["Gaze Ascension", "Gaze Awakening Genetic Trait"],
  ["Demonic Ascension", "Demonic Awakening Genetic Trait"],
  ["No Ego Ascension", "Earthling Awakening Genetic Trait"],
  ["Glass Ascension", "Glass Awakening Genetic Trait"],
  ["Unbound Ascension", "Unbound Awakening Genetic Trait"],
  ["Heroic Ascension", "Heroic Awakening Genetic Trait"],
  ["Pure Majin Genetics", "Majin Awakening Genetic Trait"],
  ["Ajisa Ascension", "Namekian Awakening Genetic Trait"],
  ["Feline Ascension", "Feline Awakening Genetic Trait"],
  ["Hatred Ascension", "Neo Awakening Genetic Trait"],
  ["Legendary Ascension", "Custom Awakening Genetic Trait"],
  ["S-Cell Ascension", "S-Cell Awakening Genetic Trait"],
  ["Shadow Ascension", "Shadow Awakening Genetic Trait"],
  ["Divine Bio-Ascension", "Shinjin Awakening Genetic Trait"],
  ["Yardrat Ascension", "Yardrat Awakening Genetic Trait"],
];

const url = slug => 'https://dbu-rpg.com/' + slug + '/';
const idFor = slug => 'r093_' + slug.replaceAll('-', '_');
function effect(source, keyword, summary, level) {
  const passive = keyword.includes('Passive');
  return { level, keyword, summary, source, text:summary,
    activationType: passive ? 'passive' : 'triggered', usageLimit:null, maxUses:null };
}
function entry(name, slug, race, type, tier, stress, prerequisites, stats, aspects, groups) {
  const key = idFor(slug), id = key + key.slice(4);
  const source = url(slug);
  const awakening = ['Greater','Lesser'].includes(type);
  const keys = ['ag','fo','te','sc','in','ma','pe'];
  const attrBonuses = Object.fromEntries(keys.map(k=>[k,stats.includes(k) ?
    '+' + (name === 'Legendary Monster' && k === 'in' ? 2 : 1) + (awakening ? '' : '(T)') : '–']));
  return [id, { id, name, source, rulesVersion:'0.9.3', racialRequirement:race,
    category:awakening ? 'manifested_power' : type, awakeningType:awakening ? type : '',
    awakeningOrigin:awakening ? 'Body' : '', maxStacks:1, tierRequirement:tier,
    stressFormula:String(stress), stressTest:Number(stress), prerequisites, attrBonuses,
    aspects:[], referenceAspects:aspects, automation:'attributes-only', requiresReview:false, transcended:false,
    traitGroups:groups.map(([title, summary, kind='traits']) => ({
      name:title, kind, effects:[effect(source,'Referência',summary,1)]
    })) }];
}
const physical = ['ag','fo','te','in','ma'];
export const newForms = Object.fromEntries([
  entry('Legendary Monster','legendary-monster','Animal, Creature, Demon (Phantom)','Greater','1+',0,
    'Base Size Category Gigantic ou maior',['fo','te','in','ma'],[],[
      ['Embodiment of Disaster','+2 LP e KP máximos por nível, +1(bT) Wound e Soak. Escolha um Monstrous Trait. Confira Feral, AoE e os gatilhos abaixo de Bruised no site.']
    ]),
  entry('Peak of Power','peak-of-power','Any','Lesser','3+',0,
    'Cultivation of the Self e Built Different em Enhancement of the Self',['ag','fo','te','ma'],[],[
      ['No Need for Transformation','+2 LP e KP máximos por nível. Sem acesso a Form ou Enhancement, +1(bT) em AG, FO, TE, IN, MA e Saves. Legend Realized como Instant 1/rodada e 2/encontro, com Surging ou Superior 1/encontro.']
    ]),
  entry('Bio Power','bio-power','Bio-Android','form_alternate','2+',12,'N/A',physical,
    ['Variant (Power Boost)','Draining (LV1)','Glowing','Difficult (LV2)','Light Dependent','Exhausting'],[
      ['Adapting Power (Overflowing Power)','Escolha até dois Enhanced Saves. +1 AP máximo e +1 AP pelo primeiro efeito de Artificial Warrior. Gaste 2+ AP para os gatilhos de Strike/Dodge ou Wound. Em Power Up com AP cheio, confira o ganho adicional de Power.'],
      ['Initial Bio Power (1)','Remove Exhausting e Draining. Realization e Scaling por maestria até 2. Com Power 2+, CT −1. Gastar 3+ AP em Combat Roll permite recuperar 1 AP uma vez por rodada.','mastery'],
      ['High Bio Power (2)','Com Power 3+, +1(T) em Surgency e Soak. O sexto efeito de Adapting Power passa a M usos por encontro.','mastery'],
      ['Maximum Bio Power (3)','Natural 1, +1 ao máximo de Power e AP. Consulte as opções de Power Up e o gatilho com zero AP.','mastery']
    ]),
  entry('Genetic Form','genetic-form','Bio-Android','form_alternate','2+',12,'Genetic Splicing Factor',physical,
    ['Draining (LV1)','Exhausting','Difficult (LV1)'],[
      ['Genetic Transformation','Escolha dois Genetic Traits, até dois Enhanced Saves e um aspecto de cada grupo. +1 AP máximo. Repetições liberam Twinned e Tripled.'],
      ['Completed Adaptation','Gastar 3+ AP de uma vez concede Revamped 1/rodada, máximo 3. Cada stack aumenta Soak e Wound em 1(T) e Greater Dice em uma categoria. Consulte os gatilhos de Combat Roll e Power.'],
      ['Perfection of Genetic Powers (1)','Realization e Scaling por maestria. Remove Exhausting, Draining e a segunda escolha de aspecto. Altera Superior e Completed Adaptation.','mastery'],
      ['Expanded Adaptation (2)','Escolha mais um Genetic Trait. O benefício adicional depende do primeiro aspecto escolhido.','mastery']
    ]),
  entry('Super Genetic Form','super-genetic-form','Bio-Android','form_legendary','4+','+9','Genetic Form com maestria completa. Estágio evoluído único, some o Stress à forma original.',physical,
    ['Pinnacle (LV1)'],[
      ['Super Genetic Transformation','Escolha um Super Genetic Trait. As partes marcadas Mastery exigem maestria. +1 ao máximo de Revamped.'],
      ['Genetic Mastery','Scaling 2 e +1 categoria de Greater Dice. Modifica Completed Adaptation e o custo de Legendary Adaptation.','mastery'],
      ['Legendary Adaptation','Uma vez por rodada, pode gastar até 3 AP além do saldo. Cada AP excedente custa 2(bT) LP e KP ao fim da rodada. Consulte o uso extra com Drained.','legendary']
    ]),
  entry('Savior from Heaven','savior-from-heaven','Saiyan','form_legendary','2+',12,'N/A',physical,
    ['Enhanced Save (Impulsive/Corporeal)','Innate State (Feral/Raging)','Super Saiyan Form','Blutz Wave','Prelude','Glowing','Light Dependent','Rampaging (LV1)','Draining (LV1)','Exhausting','Difficult (LV3)'],[
      ['Primal Light','Battle Born em Wound não tem limite. Unstable Battle Born custa 2(bT) LP por stack no início do turno e reduz Surgency. Consulte os gatilhos de crítico e técnica.'],
      ['Awakened to Emptiness','Bônus por Battle Born, Duel com 3+ cargas e recuperação sem stacks instáveis. Veja também Power Up e United Attack.'],
      ['Borrowed Light','Confira as condições de entrada e os efeitos de gastar Unstable Battle Born.'],
      ['Steel Muscles, Iron Bones (1)','Remove Draining e Exhausting. Realization e Scaling por maestria até 2.','mastery'],
      ['Monkey King, Pilgrim (2)','A terceira maestria exige Tier base 4+. Muda os limites de Primal Light e Awakened to Emptiness.','mastery'],
      ['Great Sage, Equal to Heaven (3)','+9 Stress e +1(T) em AG, FO, TE, IN e MA. Ignora o segundo efeito de Primal Light.','mastery'],
      ['Victorious Fighting Buddha (4)','Remove Rampaging e adiciona dois níveis de Scaling.','mastery'],
      ['Scarring Light','Os stacks de Battle Born em Wound são Unstable. Sem stacks, +1(T) Soak e Surgency. Com 2+, +1(T) Wound.','legendary']
    ]),
  entry('Super Saiyan Sword','super-saiyan-sword','Any','form_alternate','Original','+2',
    'Estágio genérico de forma com Super Saiyan Form. Use tipo, Tier e Stress da original, com +2 Stress.',['fo','ma'],['Linked (Ki Blade)','Peaked'],[
      ['Golden Blade','Remove Super Saiyan Form. Aplique os dados extras de Tier mais uma vez em Strike com Ki Weapon e em Parry. Energy Weapon 7 passa a 1/rodada por 4(bT) KP.'],
      ['Super Saiyan Light','A arma de Ki recebe esta qualidade grátis. Aplique os dados extras de Tier mais duas vezes em Wound com a arma.']
    ])
]);

const cyberEffects = {
  armor_plating:['+1(T) DR e Corporeal.', 'Ao ser atingido, reduza a categoria de dano em 1, uma vez por rodada.'],
  cloaking_system:['1/rodada, 1 ação e 8(bT) KP para Invisible. Saída Instant.', 'Manutenção de 6(bT) KP no início do turno.'],
  emergency_energy_supplies:['+2(T) Surgency.', 'Um Surge adicional por encontro.'],
  integrated_weapon:['Integre uma arma de grau 5 com Regenerating sem ocupar slot.'],
  life_support:['Unnatural.', '+2 Racial Life Modifier.', '+1(T) Soak.'],
  mental_supercomputer:['+1(T) Scholarship e Personality.', '1/rodada, Hype ou Analysis pode beneficiar um aliado.'],
  metallic_exoskeleton:['Natural Armor Metal Exoskeleton.', 'Durable sem custo de slot.', '1/rodada em Guard ou Direct Hit, some o Apparel Bonus ao Soak.'],
  nanomachine_repair:['Início da rodada, recupere 2(bT) LP mais 1(bT) por limiar cruzado.', 'Ao ser derrotado, troque até Surgency KP por LP no próximo turno.'],
  onboard_computer:['Integre um Scouter Master.', '+2 em Perception e Clairvoyance.', 'No início da rodada, escolha oponente para +1(T) Strike ou Dodge.'],
  robotic_limb:['Escolha Offensive Limb para +1(T) Wound físico ou Defensive Limb para +1(T) Strike em Parry.', 'Acesso a Tail Attack.'],
  rocket_sleeves:['Boosted Speed sem aumento de custo no Movement.', '+1(T) Boosted Speed.', '1/rodada, Rapid Movement concede +1(T) Dodge até o início do próximo turno.'],
  signature_amplifier:['Power Shot +1 rank nas Signature Techniques físicas ou de energia.', '1/encontro, aplique uma carga à técnica física ou de energia.'],
  synthetic_muscle:['Sem Super Stacks.', '+1(T) DR e Greater Dice em Wound físico ou de energia.', '1/encontro, repita os Greater Dice em Wound após acertar.']
};
export const cyberPrefix = 'r093_cybernetic_enhancement_';
export const minionFactor = 'r093_minion_no_more_more_than_a_minion';
export const standOut = ['Guy','Alien','Animal','Arlian','Creature','Oni','Robot','Saibaman','Tuffle','Zooner'].map(n=>'Stand Out '+n);

export function updatedFactors(rows) {
  const result = rows.map(row => {
    if (!row.id.startsWith(cyberPrefix)) return row;
    const summaries = cyberEffects[row.id.slice(cyberPrefix.length)];
    if (!summaries) return row;
    const source = url('cybernetic-traits');
    return { ...row, source, description:summaries.join('\n'),
      factor:{ ...row.factor, id:'cybernetic-traits', name:'Cybernetic Traits', limit:4, standalone:true,
        prerequisites:'Acesso por Cyborg ou outro efeito. Cyborg concede de 1 a 3.' },
      effects:summaries.map((s,i)=>effect(source, /^(Ao |1\/|Manutenção|No início|Início)/.test(s) ? 'Triggered' : 'Passive',s,i+1)) };
  });
  function factor(slug, name, title, summaries, requirements, standalone) {
    const source = url(slug);
    result.push({ id:idFor(slug)+'_'+name.toLowerCase().replaceAll(' ','_'), name, race:'factors', category:'body',
      traitCategory:'factor', subrace:'', source, rulesVersion:'0.9.3', automation:'manual', isSelectable:true,
      factor:{ id:slug,name:title,limit:1,raceRequirement:'Any', prerequisites:requirements, standalone },
      description:summaries.join('\n'), effects:summaries.map((s,i)=>effect(source,'Passive',s,i+1)) });
  }
  factor('cybernetic-enhancement','Cyborg','Cybernetic Enhancement',[
    'Escolha 1 a 3 Cybernetic Traits. Cada escolha após a primeira custa 2 Racial Life Modifier e 1(bT) Surgency.',
    '+2 Racial Life Modifier e +1(bT) Surgency.'],'N/A',false);
  factor('minion-no-more','More than a Minion','Minion No More',[
    '+2 Racial Life Modifier.', 'Escolha dois atributos e duas perícias diferentes para +1 Score e +1 rank gratuito.',
    'Escolha um Stand Out Trait compatível com sua raça.'],'Raça de Minion, personagem não Minion. Não substitui outro traço.',true);
  return result;
}
