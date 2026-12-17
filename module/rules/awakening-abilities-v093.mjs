import { uses093 } from './v093.mjs';

const spiritKey = 'r093_spirit_control_spirit_control';
const bodyKey = 'r093_body_swapper_body_swapper';
const barrierKey = 'r093_barrier_focus_barrier_focus';

const spiritual = {
  instant_transmission: {
    name: 'Instant Transmission', tpCost: 15, kpCost: '4(T)', maneuverType: 'Instant', actionCost: 'N/A',
    passiveBonus: 'Libera Teleport em Aventura e concede +1(T) em Impulsive.',
    effect: 'Localize um alvo com Clairvoyance e dispute Clairvoyance contra Concealment. Se vencer, teleporte-se para a área ao redor dele.',
    advancements: [
      { id: 'combat_transmitter', name: 'Combat Transmitter', tpCost: 10, prerequisites: 'Insight 8+', effect: 'Ao chegar adjacente a um oponente, pode fazer um Basic Attack fora de sequência contra ele.' },
      { id: 'masterful_combat_transmitter', name: 'Masterful Combat Transmitter', tpCost: 5, prerequisites: 'Combat Transmitter', effect: 'Permite substituir o Basic Attack por uma Signature Technique.' },
      { id: 'sonic_transmission', name: 'Sonic Transmission', tpCost: 8, prerequisites: 'Clairvoyance 3+', effect: 'Aumenta a magnitude da esfera para Destructive.' },
      { id: 'spirit_transporter', name: 'Spirit Transporter', tpCost: 8, prerequisites: 'Clairvoyance 4+, Insight 12+', effect: 'Dispute Cognitive contra Impulsive para trazer o alvo até você.' }
    ]
  },
  instant_transmission_saviour: {
    name: 'Instant Transmission: Saviour', tpCost: 15, kpCost: '8(T)', maneuverType: 'Counter', actionCost: '1 Counter Action',
    prerequisites: 'Instant Transmission', effect: 'Quando um aliado estiver prestes a ser atingido, dispute Impulsive contra o atacante para tentar resgatá-lo.'
  },
  instant_transmission_assault: {
    name: 'Instant Transmission: Assault', tpCost: 15, kpCost: '4(T)', maneuverType: 'Standard', actionCost: '1 Action',
    prerequisites: 'Instant Transmission + Combat Transmitter', effect: 'Dispute Impulsive contra o oponente para se posicionar e atacar após o teleporte.'
  },
  gigantification: {
    name: 'Gigantification', tpCost: 10, kpCost: '4(T)', maneuverType: 'Standard', actionCost: '1 Action', isSustained: true,
    passiveBonus: 'Libera Giant Form e a mudança de tamanho fora de combate, exceto Colossal.',
    effect: 'Aumente seu tamanho até Gigantic e pague a manutenção no começo dos seus turnos.'
  },
  spiritual_healing: {
    name: 'Spiritual Healing', tpCost: 10, kpCost: '10(T)', maneuverType: 'Standard', actionCost: '1 Action',
    effect: 'Restaure 2d10(bT) + Might de LP e Ki em um personagem ao alcance corpo a corpo.'
  },
  spiritual_cloning: {
    name: 'Spiritual Cloning', tpCost: 15, kpCost: '10(T)', maneuverType: 'Standard', actionCost: '3 Actions',
    effect: 'Crie até quatro Duplicate Minions. Você e as cópias perdem um Tier ou sofrem a penalidade de Tier 1.'
  },
  forced_spirit_fission: {
    name: 'Forced Spirit Fission', tpCost: 30, kpCost: '6(T)', maneuverType: 'Instant', actionCost: 'N/A',
    prerequisites: 'Spirit Control 2+', passiveBonus: '+1(bT) em Cognitive e Wound.',
    effect: 'Até o fim do turno, ataques podem drenar Ki e Lifeforce e separar fusões conforme a regra.'
  }
};

const bubble = {
  name: 'Barrier Bubble', prerequisites: 'Barrier Focus', tpCost: 0, kpCost: '8(T)', maneuverType: 'Standard', actionCost: '1 Action',
  effect: 'Crie uma bolha protetora com 5 × Might de BLP sobre os espaços que ocupa.',
  advancements: [
    { id: 'airtight_bubble', name: 'Airtight Bubble', tpCost: 7, prerequisites: 'Insight 6+', effect: 'Dentro da bolha, ignore efeitos do ambiente e qualidades ambientais.' },
    { id: 'massive_bubble', name: 'Massive Bubble', tpCost: 15, prerequisites: 'Force ou Magic 10+', effect: 'Gaste Ki adicional para ampliar a área protegida.' },
    { id: 'solid_bubble', name: 'Solid Bubble', tpCost: 15, prerequisites: 'Massive Bubble', effect: 'Restringe a entrada de oponentes na bolha conforme a regra.' }
  ]
};

function active(system, key) {
  return system.transformations?.find(row => row.active && row.catalogKey === key);
}

function abilityData(id, data, page) {
  return { id, abilityType: 'Technical/Magical', prerequisites: 'Spirit Control', advancements: [], restrictions: [],
    source: 'https://dbu-rpg.com/' + page + '/', ...data };
}

export function awakeningAbilities093(system) {
  const owned = system.uniqueAbilities || [];
  const result = { abilities: owned, slots: [], stacks: 0, catalog: {}, purchasable: [] };
  if (!uses093(system)) return result;
  const spirit = active(system, spiritKey);
  const barrier = active(system, barrierKey);
  const body = active(system, bodyKey);
  // Paid abilities remain on the sheet at full cost when the Awakening is inactive.
  if (!spirit) {
    for (const { abilityKey } of owned) {
      if (Object.hasOwn(spiritual, abilityKey)) result.catalog[abilityKey] = abilityData(abilityKey, spiritual[abilityKey], 'spirit-control');
    }
  }
  if (!spirit && !barrier && !body) return result;

  const grants = new Map();
  if (body) grants.set('holstein_shock', body);
  if (barrier) {
    grants.set('barrier_bubble', barrier);
    result.catalog.barrier_bubble = abilityData('barrier_bubble', bubble, 'barrier-focus');
  }
  if (spirit) {
    const stacks = Math.min(3, Math.max(1, parseInt(spirit.gradeOrStacks, 10) || 1));
    result.stacks = stacks;
    const choices = Array.isArray(spirit.awakeningAbilities?.choices) ? spirit.awakeningAbilities.choices.slice(0, stacks) : [];
    const transmission = owned.find(row => row.abilityKey === 'instant_transmission');
    const knowsTransmission = transmission || choices.includes('instant_transmission');
    const advances = transmission?.advancements ?? spirit.awakeningAbilities?.instant_transmission?.advancements;
    const combat = advances?.some(row => row.advancementId === 'combat_transmitter');
    const options = {};
    for (const [id, data] of Object.entries(spiritual)) {
      result.catalog[id] = abilityData(id, data, 'spirit-control');
      if (id === 'forced_spirit_fission' && stacks < 2) continue;
      if (id === 'instant_transmission_saviour' && !knowsTransmission) continue;
      if (id === 'instant_transmission_assault' && !(knowsTransmission && combat)) continue;
      options[id] = data.name;
    }
    for (let index = 0; index < stacks; index++) {
      const key = choices[index];
      const selected = Object.hasOwn(options, key) && !grants.has(key) ? key : '';
      if (selected) grants.set(selected, spirit);
      result.slots.push({ index, number: index + 1, formId: spirit.id, selected, options });
    }
    for (const slot of result.slots) {
      slot.options = Object.fromEntries(Object.entries(options).filter(([id]) => id === slot.selected || !grants.has(id)));
    }
    result.purchasable = Object.keys(options).filter(id => !grants.has(id));
  }

  // Preserve saved indices and paid upgrades. Only the base cost is waived.
  result.abilities = owned.map(row => {
    const form = grants.get(row.abilityKey);
    return form ? { ...row, free: true, grantedBy: form.name } : row;
  });
  for (const [abilityKey, form] of grants) {
    if (owned.some(row => row.abilityKey === abilityKey)) continue;
    const config = form.awakeningAbilities?.[abilityKey];
    result.abilities.push({
      id: 'awakening-' + abilityKey, abilityKey, free: true, isGained: true,
      gainedFrom: form.name, awakeningId: form.id, abilityType: config?.abilityType || '',
      advancements: config?.advancements || [], restrictions: []
    });
  }
  return result;
}

export async function updateAwakeningAbility093(actor, input) {
  const view = awakeningAbilities093(actor.system);
  const { awakeningId, spiritSlot, abilityKey, advancement } = input.dataset;
  const forms = structuredClone(actor._source?.system?.transformations ?? actor.system.transformations);
  const form = forms.find(row => String(row.id) === awakeningId && row.active);
  if (!form) return;
  const settings = form.awakeningAbilities ??= {};
  if (spiritSlot !== undefined) {
    const slot = view.slots[Number(spiritSlot)];
    if (!slot || slot.formId !== form.id || (input.value && !Object.hasOwn(slot.options, input.value))) return;
    if (!Array.isArray(settings.choices)) settings.choices = [];
    const choices = settings.choices;
    while (choices.length <= slot.index) choices.push('');
    choices[slot.index] = input.value;
    // Clear dependent picks if their prerequisite was just removed.
    const next = awakeningAbilities093({ rulesVersion: actor.system.rulesVersion, uniqueAbilities: actor.system.uniqueAbilities, transformations: forms });
    for (const row of next.slots) choices[row.index] = row.selected;
  } else {
    const ability = view.abilities.find(row => row.abilityKey === abilityKey && row.awakeningId === form.id);
    if (!ability) return;
    const data = view.catalog[abilityKey] ?? CONFIG.DBU.uniqueAbilitiesCatalog[abilityKey];
    const config = settings[abilityKey] ??= {};
    if (!data) return;
    if (advancement) {
      if (!data.advancements.some(row => !row.legacy && row.id === advancement)) return;
      const selected = (config.advancements || []).filter(row => row.advancementId !== advancement);
      if (input.checked) selected.push({ advancementId: advancement, amount: 1 });
      config.advancements = selected;
    } else {
      if (!['', 'Technical', 'Magical'].includes(input.value)) return;
      config.abilityType = input.value;
    }
  }
  await actor.update({ 'system.transformations': forms });
}
