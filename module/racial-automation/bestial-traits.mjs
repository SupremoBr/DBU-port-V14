/**
 * Bestial Traits automation module.
 *
 * Aggregates active bestial traits from all sources (Dark Vassal, Were-creature,
 * Crusher Form, Dragon Force, Monster Form) and applies passive stat bonuses.
 *
 * Called from actor.mjs after enhancement/legendary form automation.
 *
 * Bestial Limit: max 4 traits active at any time.
 */

// ============================================================
// Name ↔ ID mapping (backward compat for string-based storage)
// ============================================================

import { effectiveRacialTraitIds093 } from '../rules/majin-transformations-v093.mjs';
import { uncannyTraitsView093 } from '../rules/bio-android-v093.mjs';

const NAME_TO_ID = {
  "Alternate Sight": "bestial_alternate_sight",
  "Bestial Build": "bestial_build",
  "Bestial Movement": "bestial_movement",
  "Camouflage": "bestial_camouflage",
  "Claws": "bestial_claws",
  "Extra Limbs": "bestial_extra_limbs",
  "Fangs": "bestial_fangs",
  "Feast": "bestial_feast",
  "Impaling Horns": "bestial_impaling_horns",
  "Environmental Adaptability": "bestial_environmental_adaptability",
  "Return to Heritage": "bestial_return_to_heritage",
  "Tail": "bestial_tail",
  "Treacherous Spikes": "bestial_treacherous_spikes",
  "Weather Resilient": "bestial_weather_resilient"
};

const ID_TO_NAME = Object.fromEntries(
  Object.entries(NAME_TO_ID).map(([name, id]) => [id, name])
);

/** Normalize a trait identifier (name or ID) → catalog ID. */
export function normalizeBestialTraitId(identifier) {
  if (!identifier) return null;
  if (identifier.startsWith("bestial_")) return identifier;
  return NAME_TO_ID[identifier] || null;
}

/** Get display name for a catalog ID. */
export function getBestialTraitName(id) {
  return ID_TO_NAME[id] || id;
}

// ============================================================
// Trait aggregation
// ============================================================

/**
 * Collect all active bestial traits from every source on a character.
 * @returns {Array<{id:string, source:string, level:number, option:string|null}>}
 * Enforces 4-trait Bestial Limit.
 */
export function getActiveBestialTraits(system) {
  const mutState = system.transformationMeta?.mutationState || {};
  const config = mutState.bestialTraitConfig || {};
  const collected = [];
  const seen = new Set();

  function addTraits(arr, source) {
    if (!Array.isArray(arr)) return;
    for (const raw of arr) {
      const id = normalizeBestialTraitId(raw);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const traitCfg = config[id] || {};
      collected.push({
        id,
        source,
        level: traitCfg.level || 1,
        option: traitCfg.option || null
      });
    }
  }

  const custom = 'r093_monster_custom_monstrosity';
  const chosen = system.racialOptionSelections?.[custom]?.bestial;
  if (system.rulesVersion === '0.9.3' && typeof chosen === 'string' && effectiveRacialTraitIds093(system).includes(custom)
      && system.effectTracking?.enabledPassives?.racial_factor_custom_monstrosity_3 !== false) {
    addTraits([chosen], "Custom Monstrosity");
  }
  if (system.rulesVersion === "0.9.3") {
    const traits = effectiveRacialTraitIds093(system);
    const selections = system.racialOptionSelections || {};
    if (traits.includes("r093_beast_man_part_beast")) {
      const picks = selections.r093_beast_man_part_beast;
      addTraits([picks?.first ?? mutState.partBeastBestialTraits?.[0], picks?.second ?? mutState.partBeastBestialTraits?.[1]], "Part Beast");
    }
    for (const [factor, id, fixed] of [
      ["troll", "bestial_build", "thick_hide"], ["vampire", "bestial_fangs", "savage"],
      ["plant_monster", "bestial_arboreal"], ["devil", "bestial_winged_beast"], ["fairy", "bestial_winged_beast"]
    ]) {
      if (!traits.includes("r093_monster_" + factor)) continue;
      addTraits([id], factor);
      if (fixed) collected.find(t => t.id === id).option = fixed;
    }
  }
  const uncanny = uncannyTraitsView093(system);
  if (uncanny && !uncanny.selection.monster) addTraits(uncanny.selection.bestial, "Uncanny Monster");

  // Earthling "Part Beast" (Beastman subrace): gain two Bestial Traits at
  // Character Creation — permanent, no transformation required. Added first
  // so the Bestial Limit never cuts them.
  const PART_BEAST_ID = "979b43c2cb80c474";
  if (system.race === "earthling" && (system.racialTraits || []).includes(PART_BEAST_ID)) {
    addTraits((mutState.partBeastBestialTraits || []).slice(0, 2), "partBeast");
  }

  // Shapeshift Unique Ability: exchange a Body-Category Secondary Racial Trait
  // for a chosen Bestial Trait while the Shapeshift effects are active.
  // Magical Girl "A Different Me" (trait level 5+): may gain a second trait.
  const ssState = system.transformationMeta?.shapeshiftState || {};
  if (ssState.active && ssState.effects?.bestial && ssState.giveTraitId
      && (system.uniqueAbilities || []).some(u => u.abilityKey === "shapeshift")) {
    const ssTraits = [ssState.bestialTraitId];
    const mgL5 = (system.transformations || []).some(t =>
      t?.active && t?.catalogKey === "magical_girl" && (t.level || 0) >= 5);
    if (mgL5 && ssState.bestialTraitId2) ssTraits.push(ssState.bestialTraitId2);
    addTraits(ssTraits.filter(Boolean), "shapeshift");
  }

  // Mutation-sourced traits require the Mutation transformation to be ACTIVE
  // with the matching Mutation Trait selected (mirrors the Dark Vassal LP
  // reduction guard in actor.mjs).
  const mutIdx = (system.transformations || []).findIndex(t => t?.active && t?.catalogKey === "mutation");
  const mutTrait = mutIdx >= 0
    ? (system.transformationOptionSelections?.[String(mutIdx)]?.mutationTrait || "")
    : "";

  // Dark Vassal — active while the Mutation trait is Dark Vassal
  if (mutTrait === "dark_vassal") {
    addTraits(mutState.darkVassalBestialTraits, "darkVassal");
  }

  // Were-creature — only when transformed (and Were-creature trait selected)
  if (mutTrait === "were_creature" && mutState.wereCreatureActive) {
    addTraits(mutState.wereCreatureBestialTraits, "wereCreature");
  }

  // Dark Evolution mutation with the "Bestial Monster" Monster Trait chosen
  if (mutTrait === "dark_evolution"
      && (mutState.darkEvolutionMonsterTraits || []).includes("Bestial Monster")) {
    addTraits((mutState.darkEvolutionBestialTraits || []).slice(0, 1), "darkEvolution");
  }

  // Dragon Force "Draconization": 1 chosen bestial trait, only while the form
  // is active (transformations-catalog: "While in the Dragon Force
  // Transformation, you have access to your selected Bestial Trait").
  const _formActive = (key) => (system.transformations || []).some(t => t?.active && t?.catalogKey === key);
  if (_formActive("dragon_force")) {
    addTraits((mutState.dragonForceBestialTraits || []).slice(0, 1), "dragonForce");
  }

  // Monster Form "Bestial Monster" Monster Trait: 1 chosen bestial trait while
  // Monster Form is active. (Crusher Form grants NO bestial traits — it only
  // enhances ones you already have, so it is not a source here.)
  if (_formActive("monster_form")
      && (mutState.monsterFormMonsterTraits || []).includes("Bestial Monster")) {
    addTraits((mutState.monsterFormBestialTraits || []).slice(0, 1), "monsterForm");
  }

  // Arcosian Meta Trait "Bestial Evolution": grants one chosen bestial trait
  // while its Metamorphosis stage is active (or via Divergent Evolution).
  const metaState = system.transformationMeta?.metaTraitState || {};
  const METAMORPHOSIS_KEYS = ["full_suppression", "limited_suppression", "partial_suppression", "true_form"];
  for (const trans of (system.transformations || [])) {
    if (!trans?.active || !METAMORPHOSIS_KEYS.includes(trans.catalogKey)) continue;
    const stage = metaState.stages?.[trans.catalogKey];
    if (stage?.traits?.includes("meta_bestial_evolution")) {
      const chosen = stage.config?.meta_bestial_evolution?.bestialTrait;
      if (chosen) addTraits([chosen], "metaTrait");
    }
  }
  if (metaState.divergent?.trait === "meta_bestial_evolution") {
    const chosen = metaState.divergent?.config?.bestialTrait;
    if (chosen) addTraits([chosen], "divergentMeta");
  }

  // Enforce Bestial Limit (max 4)
  return collected.slice(0, 4);
}

// ============================================================
// Main automation entry point
// ============================================================

/**
 * Apply all passive bestial trait bonuses to the character.
 * Stat bonuses are additive on top of already-computed values.
 *
 * Unconditional passives are applied directly.
 * Conditional bonuses (environment, charging, ranged) are stored
 * as `system._bestial*` for display/roll-time use.
 */
export function applyBestialTraitBonuses(system, tier, baseTier) {
  const level = system.level || 1;
  const traits = getActiveBestialTraits(system);
  if (traits.length === 0) return;

  // Store on system for UI display
  system._activeBestialTraits = traits;

  for (const trait of traits) {
    switch (trait.id) {
      case "bestial_build":
        _applyBestialBuild(system, tier, trait.option);
        break;
      case "bestial_movement":
        _applyBestialMovement(system, tier, trait.option);
        break;
      case "bestial_alternate_sight":
        _applyAlternateSight(system);
        break;
      case "bestial_environmental_adaptability":
        _applyEnvironmentalAdaptability(system, tier, level, trait.option);
        break;
      case "bestial_return_to_heritage":
        _applyReturnToHeritage(system);
        break;
      case "bestial_treacherous_spikes":
        _applyTreacherousSpikes(system, tier);
        break;
      case "bestial_impaling_horns":
        _applyImpalingHorns(system, tier);
        break;
      // Traits that are rules text / maneuver access only (no stat automation):
      // bestial_claws, bestial_extra_limbs, bestial_fangs,
      // bestial_feast, bestial_tail, bestial_camouflage, bestial_weather_resilient
      default:
        break;
    }
  }
}

// ============================================================
// Individual trait automation
// ============================================================

/** Bestial Build: Thick Hide (+2T Soak, +1T Corp Save) or Slender (+1T DV, +1T Imp Save). */
function _applyBestialBuild(system, tier, option) {
  if (option === "thick_hide") {
    // Soak lives on status.soak (aptitudes.soakValue is not read anywhere)
    system.status.soak = (system.status.soak || 0) + 2 * tier;
    // Saves live on savingThrows[key].bonus (.total is not read anywhere)
    system.savingThrows.corporeal.bonus = (system.savingThrows.corporeal.bonus || 0) + tier;
  } else if (option === "slender") {
    system.aptitudes.defenseValue = (system.aptitudes.defenseValue || 0) + tier;
    system.savingThrows.impulsive.bonus = (system.savingThrows.impulsive.bonus || 0) + tier;
  }
}

/** Bestial Movement: +1(T) Speed in chosen environment. */
function _applyBestialMovement(system, tier, option) {
  // Speed bonus applied for non-Burrowing options
  // Environment condition is situational — player/GM tracks active environment
  if (option === "feral_agility" || option === "swimming" || option === "wings") {
    system.status.normalSpeed = (system.status.normalSpeed || 0) + tier;
    system.status.boostedSpeed = (system.status.boostedSpeed || 0) + tier;
  }
  // Store option for display
  system._bestialMovementOption = option || null;
}

/** Alternate Sight: +1 Perception dice score, +1 Dodge natural result. */
function _applyAlternateSight(system) {
  // Effect 1: improved sight rules (text only)
  // Effect 2: +1 Perception dice score
  system._bestialPerceptionBonus = (system._bestialPerceptionBonus || 0) + 1;
  // Effect 3: +1 Dodge natural result
  system._bestialDodgeNaturalBonus = (system._bestialDodgeNaturalBonus || 0) + 1;
}

/** Environmental Adaptability: +2 RLM (→ +2×PL LP), conditional DV, Aquatic Empowerment. */
function _applyEnvironmentalAdaptability(system, tier, level, option) {
  // Effect 1: +2 RLM → translates to +2*level LP (applied post-hoc since LP already calculated)
  system.lifePoints.max = (system.lifePoints.max || 0) + 2 * level;

  // Effect 2: +1(T) DV in chosen environment — stored as conditional
  if (option) {
    system._bestialEnvDVBonus = { environment: option, bonus: tier };
  }

  // Effect 3: Aquatic Empowerment — stored as flag (only for Underwater choice)
  if (option === "underwater_environment") {
    system._bestialAquaticEmpowerment = true;
  }
}

/** Return to Heritage: −1 Dodge crit target. Feral Fist access (text). */
function _applyReturnToHeritage(system) {
  system._bestialDodgeCritReduction = (system._bestialDodgeCritReduction || 0) + 1;
}

/** Treacherous Spikes: +2(T) DR vs ranged. */
function _applyTreacherousSpikes(system, tier) {
  system._bestialRangedDR = (system._bestialRangedDR || 0) + 2 * tier;
}

/** Impaling Horns: +2(T) Wound on Charging Assault. */
function _applyImpalingHorns(system, tier) {
  system._bestialChargingWoundBonus = (system._bestialChargingWoundBonus || 0) + 2 * tier;
}
