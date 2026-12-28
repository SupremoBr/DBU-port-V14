import { bioPower, geneticForm, superGenetic } from './additions-v093.mjs';
import { BESTIAL_TRAITS_CATALOG } from '../data/bestial-traits-catalog.mjs';
import { CATALOGS_093 } from './catalogs-v093.mjs';
import { uses093 } from './v093.mjs';
import { effectiveHoldingCount, holdingCountForRules } from './holding-back-effects-v093.mjs';

const warrior = 'r093_bio_android_artificial_warrior';
const uncanny = 'r093_bio_android_uncanny_monster';
const baseForm = 'r093_bio_super_saiyan_bio_super_saiyan';
const larva = 'r093_larva_form_larva_form';
const evolved = 'r093_super_perfect_form_super_perfect_form';
export const suppressedGenetics093 = 'r093_awoken_genetics_suppressed_genetics';
export const adaptationPath093 = 'system.rules093State.adaptation';
export const blueprintUsePath093 = `${adaptationPath093}.blueprintUseRound`;
const blueprintGainPath = `${adaptationPath093}.blueprintGainRound`;
const spending = new WeakSet();
const integer = value => Number.isFinite(Number(value)) ? Math.max(0, Math.trunc(Number(value))) : 0;

const savingThrows = {
  corporeal: 'Corporeal', impulsive: 'Impulsive', cognitive: 'Cognitive', morale: 'Morale'
};

// Genetic Splicing lists the granted save in brackets, including restricted pairs.
const genes = CATALOGS_093.racialTraits.bioAndroid
  .filter(trait => trait.id.startsWith('r093_genetic_splicing_'))
  .map(({ id, name }) => {
    const listed = name.match(/\[([^\]]+)\]/)?.[1].toLowerCase() || '';
    const choices = Object.keys(savingThrows).filter(key => listed.startsWith('any ') || listed.includes(key));
    return { id, name: name.split(' [')[0], choices };
  });

export function geneticSaves093(system) {
  if (!uses093(system) || system.race !== 'bioAndroid') return [];
  return genes.filter(gene => system.racialTraits?.includes(gene.id)).map(gene => {
    const saved = system.racialOptionSelections?.[gene.id]?.savingThrow;
    const fixed = gene.choices.length === 1;
    const selected = fixed ? gene.choices[0] : gene.choices.find(key => key === saved);
    const options = Object.fromEntries(gene.choices.map(key => [key, savingThrows[key]]));
    return { id: gene.id, name: gene.name, fixed, options, selected, label: savingThrows[selected] };
  });
}

export const shinjinFocusSkills093 = ['clairvoyance', 'creature_handling', 'investigation', 'perception', 'use_magic'];

export function shinjinFocus093(system) {
  if (!uses093(system) || system.race !== 'bioAndroid'
    || !system.racialTraits?.includes('r093_bio_focus_genetic_focus_shinjin')) return null;
  const missingGene = !system.racialTraits.includes('r093_genetic_splicing_shinjin_genes_cognitive');
  const enabled = level => !missingGene
    && system.effectTracking?.enabledPassives?.[`racial_factor_genetic_focus__shinjin_${level}`] !== false;
  return { missingGene, ranks: enabled(3), recovery: enabled(4) };
}

export function hasUncannyMonster093(system, level = 3) {
  return uses093(system) && system.race === 'bioAndroid' && system.racialTraits?.includes(uncanny)
    && system.effectTracking?.enabledPassives?.[`racial_primary_uncanny_monster_${level}`] !== false;
}

export function adaptationView093(system, transformations = system.transformations || []) {
  if (!uses093(system) || system.race !== 'bioAndroid' || !system.racialTraits?.includes(warrior)) return null;
  const option = system.racialOptionSelections?.[warrior]?.[4];
  const hasWeapon = system.racialTraits.includes('r093_weapon_of_mass_destruction_biological_weapon');
  const holdingForm = transformations.some(form => form.catalogKey === suppressedGenetics093 && form.active);
  const perfection = transformations
    .filter(form => form.catalogKey === 'r093_perfection_perfection' && form.active)
    .reduce((sum, form) => sum + Math.min(2, parseInt(form.gradeOrStacks, 10) || 1), 0);
  const power = transformations.find(t=>t.active && t.catalogKey === bioPower);
  const formBonus = power ? 1 + Number(power.masteryLevel >= 3)
    : Number(transformations.some(t=>t.active && [geneticForm,superGenetic].includes(t.catalogKey)));
  const max = 3 + formBonus + Number(option === 'Pursuit of Perfection') + Number(hasWeapon) + Number(!!holdingForm) + Math.min(2, perfection);
  const state = system.rules093State?.adaptation || {};
  return { points: Math.min(max, integer(state.points)), max, option, state };
}

export function adaptationGain093(actor, trigger, round) {
  const view = adaptationView093(actor.system);
  if (!view || view.points >= view.max) return {};
  const choices = { dodge: 'Genetic Agility', survive: 'Genetic Survivor', damage: 'Genetic Aggressor' };
  if (trigger !== 'power' && (!choices[trigger] || !round || view.option !== choices[trigger] || view.state.gainRound === round)) return {};
  return { [adaptationPath093]: {
    ...view.state, points: Math.min(view.max,view.points + 1 + Number(trigger === 'power' &&
      actor.system.transformations?.some(t=>t.active && t.catalogKey === bioPower) === true)), ...(trigger === 'power' ? {} : { gainRound: round })
  } };
}

export function combatBlueprint093(system, round) {
  const adaptation = adaptationView093(system);
  const hasTrait = system.racialTraits?.includes('r093_bio_android_combat_blueprint');
  if (!adaptation || !hasTrait || !round) return null;
  if (adaptation.option === 'Pursuit of Perfection') return adaptation.option;
  return adaptation.points >= 2 && adaptation.state.blueprintUseRound !== round ? adaptation.option : null;
}

export async function combatBlueprintRound093(actor, round) {
  if (combatBlueprint093(actor.system, round) !== 'Pursuit of Perfection') return false;
  const view = adaptationView093(actor.system);
  if (view.state.blueprintGainRound === round) return false;
  return spendAdaptation093(actor, 0, {
    [blueprintGainPath]: round,
    [`${adaptationPath093}.points`]: Math.min(view.max, view.points + 1)
  });
}

export function adaptationDamage093(system, adjustments, category, round) {
  const points = Math.min(adaptationView093(system)?.points || 0, integer(adjustments?.adaptHit));
  const survivor = category !== 'standard' && points >= 2 && adjustments?.blueprintSurvivor === true
    && combatBlueprint093(system, round) === 'Genetic Survivor';
  return {
    points,
    reduction: points * (system.tier || 1),
    category: survivor ? (category === 'lethal' ? 'direct' : 'standard') : category,
    updates: survivor ? { [blueprintUsePath093]: round } : {}
  };
}

export async function spendAdaptation093(actor, points, updates = {}) {
  if (spending.has(actor) || !Number.isInteger(points) || points < 0) return false;
  const view = adaptationView093(actor.system);
  if (points > (view?.points || 0)) return false;
  if (!points && !Object.keys(updates).length) return true;
  const drainingRound = updates['system.rules093State.drainingAttackRound'];
  if (drainingRound && drainingRound === actor.system.rules093State?.drainingAttackRound) return false;
  if (updates[blueprintUsePath093] && updates[blueprintUsePath093] === view?.state.blueprintUseRound) return false;
  if (updates[blueprintGainPath] && updates[blueprintGainPath] === view?.state.blueprintGainRound) return false;
  spending.add(actor);
  try {
    await actor.update({ ...updates, ...(points ? {
      [`${adaptationPath093}.points`]: view.points - points
    } : {}) });
    return true;
  } finally {
    spending.delete(actor);
  }
}

export async function adjustAdaptation093(actor, delta) {
  if ((!actor.isOwner && !globalThis.game?.user?.isGM) || spending.has(actor)) return false;
  const view = adaptationView093(actor.system);
  if (!view || ![-1, 1].includes(delta)) return false;
  const points = Math.max(0, Math.min(view.max, view.points + delta));
  if (view.points === points) return false;
  return spendAdaptation093(actor, 0, { [`${adaptationPath093}.points`]: points });
}

export function larvaModifier093(system, transformation, attribute) {
  if (!uses093(system) || transformation.catalogKey !== larva || !['ag', 'fo', 'te', 'ma'].includes(attribute)) return null;
  return 0 - effectiveHoldingCount(system);
}

export function bioAndroidStress093(system, transformation) {
  if (uses093(system) && transformation.catalogKey === superGenetic) {
    const base = system.transformations?.find(t=>t.catalogKey === geneticForm);
    return (Number(base?.stressTest) || 12) + 9;
  }
  if (!uses093(system) || transformation.catalogKey !== evolved) return null;
  const base = system.transformations?.find(form => form.catalogKey === baseForm);
  return (Number(base?.stressTest) || CATALOGS_093.transformations[baseForm].stressTest) + 4;
}

export function bioAndroidFormIssue093(system, transformation) {
  if (!uses093(system)) return '';
  if ([bioPower,geneticForm,superGenetic].includes(transformation.catalogKey) && system.race !== 'bioAndroid') return 'Esta forma exige Bio-Android.';
  if (transformation.catalogKey === geneticForm && !system.racialTraits?.some(id=>id.startsWith('r093_genetic_splicing_')))
    return 'Genetic Form exige o fator Genetic Splicing.';
  if (transformation.catalogKey === superGenetic && !system.transformations?.some(t=>t.catalogKey === geneticForm && t.masteryLevel >= 2))
    return 'Super Genetic Form exige Genetic Form com maestria completa.';
  if (transformation.catalogKey === larva && (!hasUncannyMonster093(system, 1) || !holdingCountForRules(system)))
    return 'Larva Form exige Uncanny Monster e pelo menos 1 stack de Holding Back.';
  if (transformation.catalogKey === suppressedGenetics093 || transformation.catalogKey === 'r093_awoken_genetics_true_genetics') {
    const traits = ['combat_blueprint', 'offensive_design', 'defensive_design'];
    if (system.race !== 'bioAndroid' || traits.filter(id => system.racialTraits?.includes('r093_bio_android_' + id)).length < 2)
      return 'Awoken Genetics exige dois traços entre Combat Blueprint, Offensive Design e Defensive Design.';
  }
  if (transformation.catalogKey === evolved) {
    const master = system.transformations?.find(form => form.catalogKey === baseForm && Number(form.masteryLevel ?? Number(!!form.mastered)) > 0);
    const perfection = system.transformations?.some(form => form.catalogKey === 'r093_perfection_perfection' && form.active && parseInt(form.gradeOrStacks, 10) >= 2);
    if (!master || !perfection) return 'Super Perfect Form exige Bio Super Saiyan dominada e 2 stacks de Perfection.';
  }
  return '';
}

export const monstrousNames = [
  'Adaptive Toughness', 'Bloodlust', 'Brood Parent', 'Dissipating Dodge', 'Elemental Assault',
  'Extension Attack', 'Feast', 'Innate Weaponry', 'Light Consumption', 'Petrification Plating',
  'Ravaging Charger', 'Shedding Transformation', 'Slimy Consistency', 'Spectral Monster',
  'Super Elastic Body', 'Terrifying Visage', 'Unique Monstrosity', 'Unrelenting', 'Weather Environment'
];
// Keep old IDs readable for existing sheets, but offer current names for new picks.
export const bestialTraits = [
  ...BESTIAL_TRAITS_CATALOG.filter(trait => trait.id !== 'bestial_feast'),
  ...['Arboreal', 'Blood in the Water', 'Burrowing Beast', 'Elemental Adaptation',
    'Grippy Grabbers', 'Land-Based Beast', 'Regenerating Beast', 'Retractable Limbs',
    'Silk Production', 'Sturdy Shell', 'Underwater Beast', 'Winged Beast']
    .map(name => ({ name, id: 'bestial_' + name.toLowerCase().replace(/[ -]/g, '_') }))
].map(t => t.id === 'bestial_impaling_horns' ? { ...t, name:'Impaling Horn' } : t);
const uncannyPath = `system.racialOptionSelections.${uncanny}.2`;

export function uncannyTraitsView093(system) {
  if (!hasUncannyMonster093(system, 2)) return null;
  const selection = system.racialOptionSelections?.[uncanny]?.[2] || {};
  const names = selection.monster ? [selection.monster] :
    (selection.bestial || []).map(id => bestialTraits.find(trait => trait.id === id)?.name).filter(Boolean);
  return { selection, names };
}

export async function editUncannyTraits093(actor) {
  const view = uncannyTraitsView093(actor.system);
  if (!view || (!actor.isOwner && !globalThis.game?.user?.isGM)) return false;
  const options = (entries, selection) => '<option value="">Selecione</option>' +
    entries.map(([value, name]) => `<option value="${value}" ${selection === value ? 'selected' : ''}>${name}</option>`).join('');
  const bestial = bestialTraits.map(trait => [trait.id, trait.name]);
  const { Dialog } = await import('../helpers/foundry-compat.mjs');
  const result = await Dialog.wait({
    title: 'Uncanny Monster',
    content: `<div class="dbua-sheet-content">
      <label>Bestial Trait 1 <select id="dbu-uncanny-first">${options(bestial, view.selection.bestial?.[0])}</select></label>
      <label>Bestial Trait 2 <select id="dbu-uncanny-second">${options(bestial, view.selection.bestial?.[1])}</select></label>
      <label>Ou um Monstrous Trait <select id="dbu-uncanny-monster">${options(monstrousNames.map(name => [name, name]), view.selection.monster)}</select></label>
      <p><a href="https://dbu-rpg.com/bestial-traits/" target="_blank" rel="noopener noreferrer">Bestial Traits</a>
      · <a href="https://dbu-rpg.com/monstrous-traits/" target="_blank" rel="noopener noreferrer">Monstrous Traits</a></p>
    </div>`,
    buttons: {
      save: { label: 'Salvar', callback: html => ({
        first: html.find('#dbu-uncanny-first').val(), second: html.find('#dbu-uncanny-second').val(),
        monster: html.find('#dbu-uncanny-monster').val()
      }) },
      clear: { label: 'Limpar escolha', callback: () => ({}) },
      cancel: { label: 'Cancelar', callback: () => null }
    },
    default: 'save',
    close: () => null
  }, { classes: ['dbua-system-dialog'] });
  if (!result || !hasUncannyMonster093(actor.system, 2)) return false;
  if (result.monster && monstrousNames.includes(result.monster)) {
    await actor.update({ [uncannyPath]: { monster: result.monster, bestial: [] } });
    return true;
  }
  const chosen = [result.first, result.second].filter(Boolean);
  if (chosen.length && (chosen.length !== 2 || chosen[0] === chosen[1] || chosen.some(id => !bestial.some(([key]) => key === id)))) {
    ui.notifications.warn('Escolha dois Bestial Traits diferentes ou um Monstrous Trait.');
    return false;
  }
  await actor.update({ [uncannyPath]: { monster: '', bestial: chosen } });
  return true;
}
