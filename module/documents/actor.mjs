import { effectiveHoldingCount, hasHoldingForm, holdingForms, holdingState } from "../rules/holding-back-effects-v093.mjs";
import { kiMultiplierEligible093 } from "../rules/transformations-v093.mjs";
import { holdingBackStacks } from "../rules/holding-back-v093.mjs";
import { minionChoices093, additionBonuses093 } from '../rules/additions-v093.mjs';
import { racialEffectEnabled093 } from '../rules/runtime-v093.mjs';
import { monsterOptions, talentActive } from '../rules/character-options-v093.mjs';
import { rapidMovement093, supportBonus093 } from "../rules/priority-maneuvers-v093.mjs";
import { normalizeCharacterImport } from "../rules/character-import-v093.mjs";
import { prepareCharacterCreation093 } from "../rules/migration-v093.mjs";
import { effectiveCondition } from "../rules/attack-conditions-v093.mjs";
import { actorRegionContext, applyRegionCombatStats } from "../rules/region-environment-v093.mjs";
import { currentRegionEffects } from "../rules/region-environment-foundry.mjs";
import { ignoresBulky093, transformationAspects, transformationEntryAspects, transformationTraitsWithPrelude093 } from "../rules/transformation-aspects-v093.mjs";
import { applyHunger093 } from "../rules/adventure-v093.mjs";
import { actorGravity, onProne } from "../rules/gravity-v093.mjs";
import { uniqueCombatPassives093 } from "../rules/unique-abilities-v093.mjs";
import { stateLevel } from "../rules/states-v093.mjs";
import { healthThresholdChanges093, pendingSteadfast093 } from "../rules/health-thresholds-v093.mjs";
import { awakeningAMB, limitedMartialPower, martialDie, martialLevel, martialResourcePenalty, martialSkillSlots, progressionRowIsEarned, usesPathToPower } from "../rules/path-to-power-v093.mjs";
import { applyConditionalCustomBuffs, buffAmount, buffEffectKey, conditionalBuff, linkedCatalogBuffs } from "../helpers/custom-buffs.mjs";
import { PROFILES_093 } from "../rules/profiles-v093.mjs";
import { uses093 } from "../rules/v093.mjs";
import { racialSaves093, racialLife093, applyRacial093, applyCatalogPassives093, applyRacialAttribute093, canChooseSurgencyAttribute093, ignoresSaiyanPenalties093 } from "../rules/runtime-v093.mjs";
import { applyRacialResources093, applyResilienceSave093, racialResourceBonuses093 } from "../rules/racial-resources-v093.mjs";
import { addChaosDieBonuses093 } from "../rules/chaos-die-v093.mjs";
import { isNullStage093 } from "../rules/majin-transformations-v093.mjs";
import { adaptationPath093, adaptationView093, larvaModifier093, shinjinFocus093, shinjinFocusSkills093 } from "../rules/bio-android-v093.mjs";
import { racialPassiveBonuses093 } from "../rules/racial-passives-v093.mjs";
import { adversaryBenefits093, isAdversary093 } from "../rules/adversaries-v093.mjs";
import { talentPassiveBonus093 } from "../rules/talent-passives-v093.mjs";
import { getDisabledRacialPassives, getRacialStressBonus } from "../helpers/catalog-index.mjs";
/**
 * Extend the base Actor document for the DBU-OLD system.
 * All character stat calculations are ported from app.js.
 * @extends {Actor}
 */
import { applySaiyanBonuses } from "../racial-automation/saiyan.mjs";
import { applyEarthlingBonuses } from "../racial-automation/earthling.mjs";
import { applyMajinBonuses } from "../racial-automation/majin.mjs";
import { applyBioAndroidBonuses } from "../racial-automation/bio-android.mjs";
import { applyAndroidBonuses } from "../racial-automation/android.mjs";
import { applyArcosianBonuses } from "../racial-automation/arcosian.mjs";
import { applyCerealianBonuses } from "../racial-automation/cerealian.mjs";
import { applyNamekianBonuses } from "../racial-automation/namekian.mjs";
import { applyNekoMajinBonuses } from "../racial-automation/neko-majin.mjs";
import { applyNeoTuffleBonuses } from "../racial-automation/neo-tuffle.mjs";
import { applyShadowDragonBonuses } from "../racial-automation/shadow-dragon.mjs";
import { applyShinjinBonuses } from "../racial-automation/shinjin.mjs";
import { applyUndeadBonuses } from "../racial-automation/undead.mjs";
import { applyCustomSpeciesBonuses } from "../racial-automation/custom-species.mjs";
import { applyManifestedPowerBonuses } from "../racial-automation/manifested-powers.mjs";
import { applyEnhancementPowerBonuses } from "../racial-automation/enhancement-powers.mjs";
import { applyAlternateFormBonuses } from "../racial-automation/alternate-forms.mjs";
import { applyLegendaryFormBonuses } from "../racial-automation/legendary-forms.mjs";
import { applyLegendaryTraitBonuses } from "../racial-automation/legendary-traits.mjs";
import { applyTalentBonuses } from "../racial-automation/talents.mjs";
import { accessoryPassiveBonuses } from "../equipment-automation/accessories.mjs";
import { applyEquipmentQualityBonuses } from "../equipment-automation/qualities.mjs";
import { applyBestialTraitBonuses } from "../racial-automation/bestial-traits.mjs";
import { applyCyberneticTraitBonuses, getActiveCyberneticTraits, getCyberneticAttrBonus } from "../racial-automation/cybernetic-traits.mjs";

export class DBUActor extends Actor {

  async importFromJSON(json, ...args) {
    if (this.type !== "character") return super.importFromJSON(json, ...args);
    const data = normalizeCharacterImport(JSON.parse(json));
    if (data.system && (!data.type || data.type === this.type)) {
      const plan = prepareCharacterCreation093(data);
      if (plan) Object.assign(data, plan);
    }
    return super.importFromJSON(JSON.stringify(data), ...args);
  }

  /** @override */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false || this.type !== "character") return allowed;
    const normalized = normalizeCharacterImport(structuredClone(data));
    const changes = prepareCharacterCreation093(normalized);
    if (changes) this.updateSource(changes);
    else if (normalized.system) {
      const patch = {};
      for (const key of ["racialTraits", "talents", "signatureTechniques"]) {
        if (JSON.stringify(normalized.system[key]) !== JSON.stringify(data.system[key])) patch[key] = normalized.system[key];
      }
      if (Object.keys(patch).length) this.updateSource({ system: patch });
    }
    return allowed;
  }

  /** @override */
  async _preUpdate(changes, options, user) {
    const allowed = await super._preUpdate(changes, options, user);
    if (allowed === false || this.type !== "character" || !uses093(this.system)) return allowed;
    onProne(this, changes, options);
    const resolution = options.dbuSteadfast;
    if (resolution) {
      const threshold = this.system.thresholds[resolution.key];
      if (!threshold?.crossed || threshold.steadfast !== resolution.pending) return false;
    }

    const nextForms = changes["system.transformations"] ?? changes.system?.transformations;
    const adaptation = this.system.rules093State?.adaptation;
    if (adaptation && Array.isArray(nextForms)) {
      const next = adaptationView093(this.system, nextForms);
      if (next && next.points < adaptation.points) {
        foundry.utils.setProperty(changes, `${adaptationPath093}.points`, next.points);
      }
    }

    const nextLP = changes.system?.lifePoints?.value ?? changes["system.lifePoints.value"];
    if (!Number.isFinite(nextLP) || nextLP === this.system.lifePoints.value) return allowed;
    if (options.dbuHealthDamage && nextLP <= 0 && this.system.lifePoints.value > 0 && monsterOptions(this.system).unrelenting) {
      options.dbuUnrelenting = true;
    }
    const eventId = foundry.utils.randomID();
    const thresholds = healthThresholdChanges093(this.system, nextLP, options.dbuHealthDamage, eventId);
    for (const [key, fields] of Object.entries(thresholds)) {
      for (const [field, value] of Object.entries(fields)) {
        const path = `system.thresholds.${key}.${field}`;
        const explicit = changes[path] ?? changes.system?.thresholds?.[key]?.[field];
        if (explicit !== undefined && explicit !== this.system.thresholds[key][field]) continue;
        if (Object.hasOwn(changes, path)) changes[path] = value;
        else foundry.utils.setProperty(changes, path, value);
      }
    }
    const damageLog = changes.system?.combatTabState?.damageLog ?? changes["system.combatTabState.damageLog"];
    const entry = damageLog?.at(-1);
    if (options.dbuHealthDamage && entry && Object.keys(thresholds).length) {
      entry.steadfastEvent = eventId;
      entry.steadfastResults = Object.entries(thresholds)
        .filter(([, row]) => row.checked || row.steadfast === "automatic")
        .map(([key, row]) => ({ threshold: key, passed: row.checked, autoFail: !row.checked }));
    }
    return allowed;
  }


  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();
    if (this.type === "character") {
      try {
        this._prepareCharacterData(this.system);
      } catch (err) {
        console.error("DBU-OLD | prepareDerivedData failed:", err);
      }
    }
    if (this.type === "battleJacket") {
      try {
        this._prepareBattleJacketData(this.system);
      } catch (err) {
        console.error("DBU-OLD | BJ prepareDerivedData failed:", err);
      }
    }
  }

  // =============================================================
  // Character Data Preparation
  // =============================================================

  _prepareCharacterData(system) {
    system._masterMartialLevel = 0;
    system._masterMartialRemnant = false;
    if (uses093(system) && system.minion?.enabled && system.minion.masterName) {
      const master = globalThis.game?.actors?.getName?.(system.minion.masterName.trim());
      if (master?.system) {
        system._masterMartialLevel = martialLevel(master.system);
        system._masterMartialRemnant = !system._masterMartialLevel && usesPathToPower(master.system) && martialDie(master.system) === 10;
      }
    }
    system._martialTalents = undefined;
    if (usesPathToPower(system)) {
      const rows = system.progressionRows || [];
      const ids = new Map((CONFIG.DBU?.talentsCatalog || []).map(talent => [talent.name, talent.id]));
      const selectedIds = new Set(rows.map(row => ids.get(row.talent)).filter(Boolean));
      const manualIds = (system.talents || []).filter(id => !selectedIds.has(id));
      const earnedIds = rows.filter(row => progressionRowIsEarned(system, row))
        .filter(row => row.perkType === "talent_addition" || row.perkType === "character_perk")
        .map(row => ids.get(row.talent)).filter(Boolean);
      system._martialTalents = [...new Set([...manualIds, ...earnedIds])];
    }
    system._linkedCustomBuffs = linkedCatalogBuffs(this, system);
    let tier = system.tier;
    let baseTier = system.baseTier;
    const level = system.level || 1;

    // Stale-data migration (derived-only): Metamorphosis stage rows created
    // before the catalog fix stored tierRequirement "1+" (the manual's printed
    // access value), but Weakest State treats the requirement as S+1 "for all
    // effects" (Draining tier multiplier, Step-by-Step, Exhausting exception).
    // Only the known-stale "1+"/empty is refreshed — custom values are kept.
    {
      const _metaCat = CONFIG.DBU?.transformationsCatalog ?? {};
      for (const trans of system.transformations || []) {
        if (!["limited_suppression", "partial_suppression", "true_form"].includes(trans?.catalogKey)) continue;
        const stored = String(trans.tierRequirement || "").trim();
        if (stored === "" || stored === "1+" || stored === "1") {
          trans.tierRequirement = _metaCat[trans.catalogKey]?.tierRequirement || stored;
        }
      }
    }

    // ---- Player Minion: Weakness rule (minions.txt) ----
    // "All Minions have their base Tier of Power reduced by 1 (if their base
    // ToP is already 1, reduce their Saving Throws and Combat Rolls by 2)."
    system._minionWeakPenalty = 0;
    system._minionZ = 0;
    system._minionClassOpt = "";
    system._minionAscended = false;
    if (system.minion?.enabled) {
      // Minion Class Minion Trait (Commander MP): resolve the chosen option
      // and Z = the Master's Commander stacks (looked up by masterName).
      // "Duplicate Minions are not considered Minions for the effects of the
      // Commander Manifested Power" — skipped for Duplicates.
      if (!system.minion.isDuplicate && (system.minion.traits || []).includes("mt_minion_class015")) {
        system._minionClassOpt = String(system.minion.traitOptions?.["mt_minion_class015"] || "").toLowerCase();
        system._minionAscended = system._minionClassOpt.includes("ascended");
        try {
          const master = game.actors?.getName?.(String(system.minion.masterName || "").trim());
          const cmd = (master?.system?.transformations || []).find(t => t?.catalogKey === "commander" && t.active);
          if (cmd) system._minionZ = parseInt(String(cmd.gradeOrStacks)) || 0;
        } catch (e) { /* game/master not ready — Z stays 0 */ }
      }
      // Ascended Minion ignores the Weakness rule entirely
      if (!system._minionAscended) {
        if (baseTier > 1) {
          baseTier -= 1;
          tier = Math.max(1, tier - 1);
          system.baseTier = baseTier;
          system.tier = tier;
        } else {
          system._minionWeakPenalty = 2;
        }
      }
    }
    // Thresholds-NA display/logic flag: Ascended Minions keep normal Thresholds
    system._minionThresholdsNA = !!(system.minion?.enabled && !system._minionAscended);

    // Cache gained active transformations from OSF once for all calculations
    system._gainedActiveTransformations = DBUActor._getActiveGainedTransformations(system);

    // ---- Initiative Advantage / lowest Initiative (combat state) ----
    // Consumed by talents (Lightning Initiative, Patient Fighter). Guarded:
    // prep can run before the game/combat is ready.
    system._hasInitiativeAdvantage = false;
    system._isLowestInitiative = false;
    try {
      if (typeof game !== "undefined" && game.combat) {
        const _cb = game.combat.combatants.find(c => c.actorId === this.id);
        system._hasInitiativeAdvantage = !!_cb?.getFlag("DBU-MRR-OLD", "initiativeAdvantage");
        const _inits = game.combat.combatants.filter(c => c.initiative != null);
        if (_cb?.initiative != null && _inits.length > 1) {
          system._isLowestInitiative = !_inits.some(c => c.id !== _cb.id && c.initiative < _cb.initiative);
        }
      }
    } catch (e) { /* not ready */ }

    // ---- Shapeshift (Unique Ability): Bestial-exchange effect ----
    // While active, the chosen Body-Category Secondary Racial Trait is exchanged
    // away — filter it from derived racialTraits so its automation doesn't apply.
    // Original list stashed for the sheet's "give" dropdown (OSF pattern).
    {
      const ss = DBUActor.getShapeshiftState(system);
      if (ss?.effects?.bestial && ss.giveTraitId) {
        system._shapeshiftOriginalTraits = [...(system.racialTraits || [])];
        system.racialTraits = (system.racialTraits || []).filter(id => id !== ss.giveTraitId);
      }
    }

    // ---- New Level of Power: +1 Tier while in a NLoP-marked transformation ----
    const nlopActive = system.transformationMeta?.nlopActiveEncounter || [];
    let nlopTierBoost = 0;
    if (nlopActive.length > 0) {
      const allTransForNlop = [...(system.transformations || []), ...system._gainedActiveTransformations];
      for (const trans of allTransForNlop) {
        if (trans.active && nlopActive.includes(trans.name)) {
          nlopTierBoost = 1;
          break;
        }
      }
    }
    if (nlopTierBoost > 0) {
      tier += nlopTierBoost;
      // baseTier stays unchanged — only modified by PL, not NLOP
      system.tier = tier;
      system.nlopTierBoost = nlopTierBoost;
    }

    // ---- Custom buff: ToP (Breakthrough) — adds flat tier bumps ----
    const breakthroughBuff = this._getBuffTotal(system, "ToP (Breakthrough)");
    if (uses093(system)) {
      const selected = Number(system.combatTabState?.resourceUsage?.encounter?.breakthrough);
      system.breakthrough = [1, 2].includes(selected) ? selected : 0;
      tier = Math.max(1, Math.min(baseTier + 2, tier + breakthroughBuff + system.breakthrough));
      const stacks = effectiveHoldingCount(system);
      tier = stacks >= baseTier ? 1 : Math.max(1, tier - stacks);
      system.tier = tier;
    } else if (breakthroughBuff !== 0) {
      tier += breakthroughBuff;
      system.tier = tier;
    }

    // ---- Aggregate skill ranks from progression rows ----
    // Build name→id map (progression stores names like "Clairvoyance", skills tab uses IDs like "clairvoyance")
    const skillNameToId = {};
    for (const sd of (CONFIG.DBU?.skillsData || [])) {
      skillNameToId[sd.name] = sd.id;
      skillNameToId[sd.id] = sd.id; // also accept id directly
    }
    const skillRanks = {};
    const progRows = system.progressionRows || [];
    for (const row of progRows) {
      if (!progressionRowIsEarned(system, row)) continue;
      const skillSlots = usesPathToPower(system)
        ? martialSkillSlots(row, CONFIG.DBU?.racialSkillRanks?.[system.race] || 2) : 6;
      for (let i = 0; i < skillSlots; i++) {
        const val = row[`skill${i}`];
        if (val && String(val).trim()) {
          const skillId = skillNameToId[val] || val.toLowerCase();
          skillRanks[skillId] = (skillRanks[skillId] || 0) + 1;
        }
      }
    }
    // Downtime activity skill-rank gains (Resting / Studying)
    for (const [sid, n] of Object.entries(system.downtime?.gains?.skillRanks || {})) {
      if (n > 0) skillRanks[sid] = (skillRanks[sid] || 0) + n;
    }
    // For regular fusion actors, preserve DB-saved fusion skills (highest of both)
    const fusionData = system.fusion || {};
    const isRegularFusion = fusionData.isFusion
      && fusionData.type !== "one-sided-absorption"
      && fusionData.type !== "one-sided-possession"
      && (fusionData.fusedCharacterIds || []).length > 0;
    const baseSkills = isRegularFusion ? (system.skills || {}) : {};
    const skillsObj = {};
    for (const [key, data] of Object.entries(baseSkills)) {
      const r = typeof data === "object" ? (data.rank || 0) : (Number(data) || 0);
      if (r > 0) skillsObj[key] = { rank: r };
    }
    for (const [key, count] of Object.entries(skillRanks)) {
      const existing = skillsObj[key]?.rank || 0;
      skillsObj[key] = { rank: Math.max(existing, count) };
    }
    // Add temporary ranks after rebuilding earned ranks. Never write them into progression.
    const standOut = minionChoices093(system);
    if (!isRegularFusion && standOut) {
      for (const key of new Set([standOut.skill1,standOut.skill2])) {
        if (key && Object.hasOwn(skillNameToId,key)) skillsObj[key] = {rank:(skillsObj[key]?.rank || 0)+1};
      }
    }
    if (!isRegularFusion && shinjinFocus093(system)?.ranks) {
      for (const key of shinjinFocusSkills093) {
        skillsObj[key] = { rank: (skillsObj[key]?.rank || 0) + 1 };
      }
    }
    system.skills = skillsObj;
    system._gravity = uses093(system) ? actorGravity(this, system) : null;
    const monster = monsterOptions(system);
    system._weatherEnvironment093 = monster.monsters?.includes("Weather Environment");
    system._activeBestialTraits = monster.bestial || [];
    system._battleRegion = uses093(system) ? { ...actorRegionContext(this, system), ...currentRegionEffects(this) } : {};

    // Rebuild the demon's Steadfast total before racial and transformation effects.
    if (uses093(system) && system.race === "demon") system.aptitudes.steadfastBonus = 0;

    // ---- Attribute Modifiers (with transformations, auras, buffs) ----
    const racialBonuses = racialPassiveBonuses093(system, tier, baseTier);
    additionBonuses093(system,racialBonuses,tier,baseTier);
    if (monster.bestial?.some(t => t.id === "bestial_build")) racialBonuses.racialLife = (racialBonuses.racialLife || 0) + 2;
    if (monster.combat) racialBonuses[monster.combat] = (racialBonuses[monster.combat] || 0) + tier;
    const uniqueBonuses = uniqueCombatPassives093(this, system, tier);
    for (const key of ["impulsiveSave", "cognitiveSave", "wound"]) {
      if (uniqueBonuses[key]) racialBonuses[key] = (racialBonuses[key] || 0) + uniqueBonuses[key];
    }
    addChaosDieBonuses093(racialBonuses, this, tier, baseTier);
    this._calculateAttributeModifiers(system, tier);
    if (talentActive(system, "r093_balanced_warrior")) {
      const force = system.attributes.fo?.score;
      if (force > 0 && force === system.attributes.ma?.score) {
        const bonus = Math.max(0, Math.min(force, 8 + 3 * (tier - 1) - force));
        for (const key of ["fo", "ma"]) racialBonuses[key] = (racialBonuses[key] || 0) + bonus;
      }
    }
    applyRacialAttribute093(system, tier, racialBonuses);

    // ---- One-Sided Fusion Attribute Bonuses ----
    this._applyOneSidedFusionBonuses(system, tier, baseTier);

    // ---- Regular Fusion / Fission Bonuses ----
    this._applyRegularFusionBonuses(system, tier, baseTier);
    if (uses093(system)) {
      if (effectiveHoldingCount(system) >= baseTier) system.tier = 1;
      tier = system.tier;
    }

    // ---- Racial proficient save ----
    // Fusion: use stored multi-save from composite races. Possession: host race. Normal: own race.
    if (system.fusion?._fusionProficientSaves?.length) {
      system.proficientSave = system.fusion._fusionProficientSaves[0];
      system.fusion._allProficientSaves = system.fusion._fusionProficientSaves;
    } else {
      const effectiveRace = system.fusion?._possessionRace || system.race;
      if (effectiveRace === "customSpecies") {
        system.proficientSave = system.customSpeciesSave || "corporeal";
      } else {
        system.proficientSave = (uses093(system) ? racialSaves093({ ...system, race: effectiveRace })[0] : DBUActor.RACIAL_SAVES[effectiveRace]) || "corporeal";
      }
    }

    // ---- Early Mutation Effects (must run before resources/thresholds/combat stats) ----
    this._applyEarlyMutationEffects(system, tier, baseTier);

    // ---- Resources ----
    this._calculateResources(system, level, tier, baseTier, racialBonuses);
    if (uses093(system)) this._calculateAdversaryStats(system, level, tier, baseTier);
    if (martialLevel(system) || system._masterMartialLevel) {
      system.lifePoints.value = Math.min(system.lifePoints.value, system.lifePoints.max);
      system.kiPool.value = Math.min(system.kiPool.value, system.kiPool.max);
    }

    system._accessoryBonuses093 = uses093(system)
      ? accessoryPassiveBonuses(this.items, system.wornApparelSlots, baseTier)
      : undefined;

    // ---- Saving Throws ----
    this._calculateSavingThrows(system, tier, racialBonuses);

    // ---- Health Thresholds ----
    this._calculateThresholds(system, tier, baseTier);
    if (monster.unrelenting) racialBonuses.soak = (racialBonuses.soak || 0) + system.thresholds.crossedCount * tier;
    if (uses093(system) && racialEffectEnabled093(system, "Earthling Resolve")) {
      for (const key of ["strike", "wound"]) racialBonuses[key] = (racialBonuses[key] || 0) + system.thresholds.crossedCount * tier;
    }

    // ---- Combat Stats (size-dependent) ----
    const racialResources = uses093(system) && ["demon", "arcosian"].includes(system.race)
      ? racialResourceBonuses093(system, tier) : {};
    this._calculateCombatStats(system, tier, baseTier, racialBonuses, racialResources);

    // ---- Custom buff: ToP / Greater Extra Dice Category bonuses ----
    // Each variant routes to a specific sub-bucket of system.dicePools.
    // Use `=` (not `+=`) since system.dicePools is a persistent SchemaField that
    // doesn't get reset between prep cycles in memory.
    if (!system.dicePools) system.dicePools = {};
    system.dicePools.topCatBonus = {
      global: this._getBuffTotal(system, "ToP Extra Dice Cat."),
      strike: this._getBuffTotal(system, "ToP Extra Dice Cat. (Strike)"),
      wound:  this._getBuffTotal(system, "ToP Extra Dice Cat. (Wound)"),
      dodge:  this._getBuffTotal(system, "ToP Extra Dice Cat. (Dodge)")
    };
    system.dicePools.greaterCatBonus = {
      global: this._getBuffTotal(system, "Greater Dice Category")
            + this._getBuffTotal(system, "Greater Dice (All)"),
      strike: this._getBuffTotal(system, "Greater Dice (Strike)"),
      wound:  this._getBuffTotal(system, "Greater Dice (Wound)"),
      dodge:  this._getBuffTotal(system, "Greater Dice (Dodge)")
    };
    // ToP Extra Dice — number of times the ToP dice apply (default 1 for global)
    system.dicePools.topApplyCount = {
      global: 1 + this._getBuffTotal(system, "ToP Extra Dice (All)") + Number(!!system.transformationRules?.superSaiyanForm),
      strike: this._getBuffTotal(system, "ToP Extra Dice (Strike)"),
      wound:  this._getBuffTotal(system, "ToP Extra Dice (Wound)"),
      dodge:  this._getBuffTotal(system, "ToP Extra Dice (Dodge)")
    };
    // Extra dN dice pools — flat additions of specific dice sizes per roll type
    if (!system.dicePools.extraDice) {
      system.dicePools.extraDice = {
        combatRolls: { d4: 0, d6: 0, d8: 0, d10: 0 },
        strike: { d4: 0, d6: 0, d8: 0, d10: 0 },
        dodge: { d4: 0, d6: 0, d8: 0, d10: 0 },
        wound: { d4: 0, d6: 0, d8: 0, d10: 0 }
      };
    }
    for (const die of ["d4", "d6", "d8", "d10"]) {
      system.dicePools.extraDice.combatRolls[die] = this._getBuffTotal(system, `Extra ${die} (Combat Rolls)`);
      system.dicePools.extraDice.strike[die] = this._getBuffTotal(system, `Extra ${die} (Strike)`);
      system.dicePools.extraDice.dodge[die]  = this._getBuffTotal(system, `Extra ${die} (Dodge)`);
      system.dicePools.extraDice.wound[die]  = this._getBuffTotal(system, `Extra ${die} (Wound)`);
    }
    // Surging Extra Dice — bonus dice for Surging state
    system.aptitudes.surgingExtraDice = this._getBuffTotal(system, "Surging Extra Dice");
    // Signature Technique bonuses — applied when rolling a Signature Tech
    system.dicePools.signature = {
      ctStrike: this._getBuffTotal(system, "Signature CT (Strike)"),
      strikeBonus: this._getBuffTotal(system, "Signature Strike"),
      ctWound: this._getBuffTotal(system, "Signature CT (Wound)"),
      woundBonus: this._getBuffTotal(system, "Signature Wound"),
      topAll: this._getBuffTotal(system, "Signature Extra ToP Dice (All)"),
      topStrike: this._getBuffTotal(system, "Signature Extra ToP Dice (Strike)"),
      topWound: this._getBuffTotal(system, "Signature Extra ToP Dice (Wound)"),
      diceAll: { d4: 0, d6: 0, d8: 0, d10: 0 },
      diceStrike: { d4: 0, d6: 0, d8: 0, d10: 0 },
      diceWound: { d4: 0, d6: 0, d8: 0, d10: 0 }
    };
    for (const die of ["d4","d6","d8","d10"]) {
      system.dicePools.signature.diceAll[die] = this._getBuffTotal(system, `Signature ${die} (All)`);
      system.dicePools.signature.diceStrike[die] = this._getBuffTotal(system, `Signature ${die} (Strike)`);
      system.dicePools.signature.diceWound[die] = this._getBuffTotal(system, `Signature ${die} (Wound)`);
    }

    // Misc late-stage buffs (#157-174)
    system.aptitudes.duelClashBonus = this._getBuffTotal(system, "Duel Clash Bonus");
    system.aptitudes.armedStrike = this._getBuffTotal(system, "Armed Strike");
    system.aptitudes.armedStrikeCT = 0;
    system.aptitudes.unarmedAttackStrike = 0;
    system.aptitudes.armedWound = this._getBuffTotal(system, "Armed Wound");
    system.aptitudes.unarmedStrike = this._getBuffTotal(system, "Unarmed Strike");
    system.aptitudes.unarmedWound = this._getBuffTotal(system, "Unarmed Wound");
    system.aptitudes.kiCostAttacks = this._getBuffTotal(system, "Ki Point Cost Attacks");
    system.aptitudes.kiCostAttacksNoCap = this._getBuffTotal(system, "Ki Point Cost Attacks (no cap)");
    system.aptitudes.kiCostUnique = this._getBuffTotal(system, "Ki Point Cost Unique Abilities");
    system.aptitudes.kiCostUniqueMagical = this._getBuffTotal(system, "Ki Point Cost Unique Abilities (Magical)");
    system.aptitudes.kiCostUniqueTechnical = this._getBuffTotal(system, "Ki Point Cost Unique Abilities (Technical)");
    system.aptitudes.energyChargeDiceCategory = this._getBuffTotal(system, "Energy Charge Dice Category")
      + (racialBonuses.energyChargeDiceCategory || 0);
    system.aptitudes.signatureEnergyChargeDiceCategory = this._getBuffTotal(system, "Signature Energy Charge Dice Category");
    system.aptitudes.ragingDiceSize = this._getBuffTotal(system, "Raging Dice Size");
    system.aptitudes.surgingDiceSize = this._getBuffTotal(system, "Surging Dice Size");
    system.aptitudes.superiorDiceSize = this._getBuffTotal(system, "Superior Dice Size");
    system.aptitudes.attackingDamageCategory = this._getBuffTotal(system, "Attacking Damage Category");
    system.aptitudes.ignoreTransformationLite = this._getBuffTotal(system, "Ignore Transformation Lite") > 0;
    system.aptitudes.bludgeonedFlag = this._getBuffTotal(system, "I'm being Bludgeoned") > 0;
    // "States" — added to combat rolls while any combat state is active (header-style buff)
    const anyStateActive = !!(system.combatStates?.raging || system.combatStates?.surging
      || system.combatStates?.mindful || system.combatStates?.superior || system.combatStates?.undying);
    system.aptitudes.statesBonus = anyStateActive ? this._getBuffTotal(system, "States") : 0;

    // ---- Transformation Aspect Automation ----
    this._applyTransformationAspects(system, tier, baseTier);

    // ---- Mastery Conditional Effects ----
    this._applyMasteryConditionals(system, tier, baseTier);

    // ---- Legendary Trait Automation (permanent, always active) ----
    applyLegendaryTraitBonuses(system, tier, baseTier);

    // ---- Compute disabled racial passives (effect panel toggles) ----
    system._disabledRacialPassives = this._computeDisabledRacialPassives(system);

    // ---- Racial Trait Automation ----
    if (uses093(system)) applyRacial093(system, tier, baseTier);
    else this._calculateRacialTraitBonuses(system, tier, baseTier);

    // ---- Manifested Power Trait Automation ----
    applyManifestedPowerBonuses(system, tier, baseTier);

    // ---- Enhancement Power Trait Automation ----
    applyEnhancementPowerBonuses(system, tier, baseTier);

    // ---- Alternate Form Trait Automation ----
    applyAlternateFormBonuses(system, tier, baseTier);

    // ---- Legendary Form Trait Automation ----
    applyLegendaryFormBonuses(system, tier, baseTier);

    // ---- Bestial Trait Automation ----
    applyBestialTraitBonuses(system, tier, baseTier);

    // ---- Cybernetic Enhancement trait bonuses ----
    applyCyberneticTraitBonuses(system, tier, baseTier);

    // ---- Talent Automation ----
    applyTalentBonuses(system, tier, baseTier);
    applyCatalogPassives093(system, tier, baseTier, this.items);
    if (hasHoldingForm(system,"connoisseur") && holdingState(system).revealed > 0) {
      for (const field of ["strikeBuffTotal","woundBuffTotal","dodgeBuffTotal"]) system.aptitudes[field] += baseTier;
    }
    system.aptitudes.holdingAttackDiscount = hasHoldingForm(system,"restrained") ? holdingBackStacks(system)*tier : 0;
    system.aptitudes.slowStarterKiReduction = talentActive(system, "slow_starter", 2)
      && holdingBackStacks(system) > 0 ? tier : 0;
    applyRacialResources093(system, tier, racialResources);

    // ---- Damage Reduction Finalizer ----
    // Now that racial + talent + bestial DR additions are accumulated in
    // system.status.dr and talentBonuses.totals.dr, fold them into the displayed total.
    system.status.damageReduction = (system.status.damageReduction || 0)
      + (system.status.dr || 0)
      + (system.talentBonuses?.totals?.dr || 0)
      + (racialResources.dr || 0) + (racialBonuses.dr || 0)
      + (hasHoldingForm(system,"enthusiast") && holdingBackStacks(system) ? baseTier : 0)
      + (racialBonuses.drHalfInsight || 0) * Math.floor(Math.max(1, system.attributes.in?.totalScore ?? 0) / 2);

    // ---- Super Stack wound dice FINAL recompute (post-automation) ----
    // The combat-stats pass computes a first value, but category/count bonuses
    // can be written later in the chain (Pushing for Power's
    // superStackExtraDiceCategoryBonus in legendary-forms) — recompute here so
    // every source lands: Hefty Muscle (+1 cat, own toggle), the "Super Stack
    // Dice Category" buff, form bonuses, and the "Super Stack Extra Dice"
    // buff (extra dice COUNT).
    {
      const _ssStacks = system.status?.superStacks || 0;
      if (_ssStacks > 0) {
        const _ssSizes = ["d4", "d6", "d8", "d10"];
        const _heftyOn = (system._martialTalents ?? system.talents ?? []).includes("hefty_muscle")
          && system.effectTracking?.enabledPassives?.["talent_hefty_muscle_1"] !== false;
        const _ssCat = (system.aptitudes.superStackDiceCategoryBonus || 0)
          + (system.aptitudes.superStackExtraDiceCategoryBonus || 0)
          + (_heftyOn ? 1 : 0);
        const _ssDie = _ssSizes[Math.max(0, Math.min(_ssStacks - 1 + _ssCat, 3))];
        const _ssCount = tier + (system.aptitudes.superStackExtraDice || 0);
        system.aptitudes.superStackWoundDice = `${_ssCount}${_ssDie}`;
      }
    }

    // ---- Player Minion trait Soak adjustments (post-automation) ----
    // Healthy Minion +1(T) Soak; No-Good Minion −2(bT) Soak.
    // Minion Class (Commander): Big Tough +Z Soak; Weird One +Z Might.
    if (system.minion?.enabled && system.status) {
      const _mT = system.minion.traits || [];
      if (_mT.includes("mt_healthy_000007")) system.status.soak += tier;
      if (_mT.includes("mt_no_good_000012")) system.status.soak = Math.max(0, system.status.soak - 2 * baseTier);
      const _mcZ = system._minionZ || 0;
      if (_mcZ > 0 && system._minionClassOpt?.includes("big tough")) system.status.soak += _mcZ;
      if (_mcZ > 0 && system._minionClassOpt?.includes("weird")) system.status.might = (system.status.might || 0) + _mcZ;
    }

    // ---- Equipment Quality Automation (apparel/weapon qualities) ----
    applyEquipmentQualityBonuses(this, system, tier, baseTier);
    if (uses093(system)) system.status.damageReduction += system.equipmentFlags?.wardingDR || 0;

    // ---- Clamp Attribute totalScores to minimum ----
    // Applied after ALL automation that can modify totalScore
    // (transformations, fusions, aspects, manifested/alternate/legendary/talent bonuses).
    // Insight (IN) has a minimum of 1; all others minimum 0.
    for (const key of ["ag", "fo", "te", "ma", "pe", "sc", "in"]) {
      const attr = system.attributes[key];
      if (!attr) continue;
      const floor = key === "in" ? 1 : 0;
      if (attr.totalScore < floor) attr.totalScore = floor;
    }

    // ---- Stress Bonus Finalizers ----
    // Base (level + PE/10) was set in _calculateCombatStats.
    // Racial automation functions accumulated their bonuses above.
    // Now add remaining sources that don't belong in any single automation file.

    // Mastered transformation count: +1 per mastered transformation (own + gained active).
    // Peaked aspect: "cannot be Mastered, but is always considered Mastered
    // for effects" (transformation-aspects.txt:158) — count Peaked forms too.
    const _isMasteredOrPeaked = (t) => t.mastered
      || (t.aspects || []).some(a => String(a).trim() === "Peaked");
    const masteredCount = (system.transformations || []).filter(_isMasteredOrPeaked).length
      + (system._gainedActiveTransformations || []).filter(_isMasteredOrPeaked).length;
    system.aptitudes.stressBonus = (system.aptitudes.stressBonus || 0) + masteredCount;

    // Transformation Lite (auras.txt:42): while in an Aura, reduce your Stress
    // Bonus by 2 — unless the aura has the Strainless Aura Advantage ("Ignore
    // the Transformation Lite rules") or an "Ignore Transformation Lite" buff.
    const activeAuraForStress = this._getActiveAura(system);
    if (activeAuraForStress) {
      const strainless = (activeAuraForStress.advantages || []).some(a => a.name === "Strainless Aura");
      if (!strainless && !system.aptitudes.ignoreTransformationLite) {
        system.aptitudes.stressBonus -= 2;
      }
      // Stressful Aura: -1 Stress Test rolls per rank (disadvantage — applies
      // even with Infusion)
      for (const dis of (activeAuraForStress.disadvantages || [])) {
        if (dis.name === "Stressful Aura") system.aptitudes.stressBonus -= (dis.ranks || 1);
      }
    }

    // Buff system: custom buffs + derived buffs with effect "Stress Bonus"
    system.aptitudes.stressBonus += this._getBuffTotal(system, "Stress Bonus");

    // NLoP: +1(bT) if NLoP transformation is active this encounter
    // Reuses nlopTierBoost computed at line 51 (> 0 means active NLoP trans found)
    if (nlopTierBoost > 0) system.aptitudes.stressBonus += (system.baseTier || 1);

    // Catalog metadata is prepared once; actor preparation only sums selected IDs.
    system.aptitudes.stressBonus += getRacialStressBonus(
      CONFIG.DBU?.racialTraitsCatalog, system.racialTraits
    );

    // ---- Battle Born: add stack bonuses to combat roll totals ----
    // bb.strikeBonus/dodgeBonus/woundBonus are computed in applySaiyanBonuses (racial automation)
    // but need to be added to the buff totals AFTER all automation has run.
    // "States" buff: +X to Combat Rolls while any Combat State is active —
    // statesBonus is already gated on anyStateActive at compute time; it was
    // previously computed but never added anywhere (dead field revived).
    if (system.aptitudes.statesBonus) {
      system.aptitudes.strikeBuffTotal = (system.aptitudes.strikeBuffTotal || 0) + system.aptitudes.statesBonus;
      system.aptitudes.dodgeBuffTotal = (system.aptitudes.dodgeBuffTotal || 0) + system.aptitudes.statesBonus;
      system.aptitudes.woundBuffTotal = (system.aptitudes.woundBuffTotal || 0) + system.aptitudes.statesBonus;
    }

    const bb = system.battleBorn || {};
    if (bb.strikeBonus) system.aptitudes.strikeBuffTotal = (system.aptitudes.strikeBuffTotal || 0) + bb.strikeBonus;
    if (bb.dodgeBonus) system.aptitudes.dodgeBuffTotal = (system.aptitudes.dodgeBuffTotal || 0) + bb.dodgeBonus;
    if (bb.woundBonus) system.aptitudes.woundBuffTotal = (system.aptitudes.woundBuffTotal || 0) + bb.woundBonus;

    // ---- Adversary stat modifications ----
    if (!uses093(system)) this._calculateAdversaryStats(system, level, tier, baseTier);

    if (system.race === 'demon') applyResilienceSave093(system, tier);

    // Health triggers read the final maximum LP, including adversary modifiers.
    applyConditionalCustomBuffs(system, [...(system.customBuffs || []), ...system._linkedCustomBuffs]);

    applyHunger093(system, baseTier);
    if (uses093(system)) applyRegionCombatStats(system, system._battleRegion);

    if (uses093(system) && system.status.effectiveBrokenStacks) {
      const penalty = 2 * baseTier * system.status.effectiveBrokenStacks;
      const before = Math.max(0, system.status.soak);
      system.status.brokenOverflow093 = Math.max(0, penalty - before);
      system.status.soak = Math.min(before, Math.max(baseTier, before - penalty));
    }

    // ---- Damage Calculator derived values ----
    this._calculateDamageCalc(system, tier, baseTier);

    // ---- Battle Jacket piloting overrides (must be last) ----
    this._applyBattleJacketPiloting(system);
  }

  // =============================================================
  // Attribute Modifiers
  // =============================================================

  /**
   * Calculate full attribute modifiers including bonuses from
   * active transformations, active auras, and custom buffs.
   */
  _calculateAttributeModifiers(system, tier) {
    const currentRules = uses093(system);
    const entryAspects = new Map((system.transformations || []).filter(trans => trans.active)
      .map(trans => [trans, transformationEntryAspects(system, trans)]));

    // Knowledge passive (skills.txt:153-154): per Knowledge specialty, every 2
    // ranks give +1 Dice Score to ALL Skill Checks (each specialty counted
    // separately); a specialty's 5th rank instead gives +1 Scholarship Score.
    {
      let kSkillBonus = 0, kScScore = 0;
      // Only specialty ranks count — Knowledge is Encompassing, so all its
      // ranks live in specialties (legacy base ranks are ignored).
      const kBuckets = (system.skillSpecialties?.science || []).map(s => Number(s.rank) || 0);
      for (const r of kBuckets) {
        kSkillBonus += Math.floor(Math.min(r, 4) / 2);
        if (r >= 5) kScScore += 1;
      }
      system.aptitudes = system.aptitudes || {};
      system.aptitudes.knowledgeSkillBonus = kSkillBonus;
      system._knowledgeScScoreBonus = kScScore;
    }

    // Martial Focus — Honed Skill Option (permanent choice, stored via the
    // transformation traits dialog): +1(T) AMB to the chosen style's attribute.
    // Turtle=TE, Crane=IN, Wolf=AG, Dragon=FO & MA (transformations-catalog).
    {
      const mfIdx = (system.transformations || []).findIndex(t => t?.active && t?.catalogKey === "martial_focus");
      system._mfStyle = mfIdx >= 0
        ? (system.transformationOptionSelections?.[String(mfIdx)]?.["Honed Skill_1"] || null)
        : null;
    }
    const MF_STYLE_ATTRS = {
      "Turtle Style": ["te"], "Crane Style": ["in"],
      "Wolf Style": ["ag"], "Dragon Style": ["fo", "ma"]
    };
    const _mfAttrs = system._mfStyle ? (MF_STYLE_ATTRS[system._mfStyle] || []) : [];

    // Unification (Unify Maneuver): each Secondary Character granted 2(bT of the
    // Secondary) Attribute Points, allocated to Attribute SCORES (tracked per
    // secondary so Forced Spirit Fission can remove them).
    const _unifyAttrBonus = { ag: 0, fo: 0, te: 0, sc: 0, in: 0, ma: 0, pe: 0 };
    for (const sec of DBUActor.getUnificationSecondaries(system)) {
      for (const [k, v] of Object.entries(sec.attrAlloc || {})) {
        if (k in _unifyAttrBonus) _unifyAttrBonus[k] += Number(v) || 0;
      }
    }

    const hasScoreLimit = !isAdversary093(system);
    for (const key of ["ag", "fo", "te", "sc", "in", "ma", "pe"]) {
      const attr = system.attributes[key];
      if (!attr) continue;

      // Base score is already computed by TypeDataModel (racial + progression)
      // Knowledge specialty 5th rank: +1 Scholarship Score (skills.txt:154)
      if (key === "sc" && system._knowledgeScScoreBonus) {
        attr.score += system._knowledgeScScoreBonus;
      }
      // Unification attribute points (applied to Score, subject to the cap)
      if (_unifyAttrBonus[key]) attr.score += _unifyAttrBonus[key];
      // Score Limit: "At ToP 1, Attribute Scores cannot exceed 8. For every ToP
      // after the first, increase this limit by 3." (attributes.txt)
      const scoreCap = 8 + (tier - 1) * 3;
      if (hasScoreLimit) attr.score = Math.min(attr.score, scoreCap);

      let modifier = 0;

      // Transformation bonuses
      // Pre-scan: check if any Enhancement Power is active (for Pure Resolve doubling)
      const _hasActiveEnhancement = (system.transformations || []).some(t =>
        t.active && t.transformationType && t.transformationType.startsWith("enhancement"));
      const _optionSels = system.transformationOptionSelections || {};

      for (const [_tIdx, trans] of (system.transformations || []).entries()) {
        if (!trans.active) continue;
        const { preludeActive, higherScales } = entryAspects.get(trans);
        const grade = parseInt(String(trans.gradeOrStacks || "").match(/(\d+)/)?.[1] || "0");
        const scaling = (currentRules ? !["sc", "in", "pe"].includes(key) : key !== "in") ? higherScales * tier : 0;
        let amb = larvaModifier093(system, trans, key) ?? DBUActor.parseAttrBonus(trans.attrBonuses?.[key], tier, system.baseTier, grade);
        if (uses093(system) && [holdingForms.hidden, holdingForms.restrained].includes(trans.catalogKey)
          && ["ag","fo","te","ma"].includes(key)) amb -= holdingBackStacks(system);
        if (currentRules) amb += scaling;
        if (preludeActive && amb > 0) amb = Math.max(tier, amb - tier);
        if (amb) modifier += awakeningAMB(system, trans, amb);
        if (!currentRules) modifier += scaling;

        // Pure Resolve: chosen AMBs +1, and doubling in Enhancement
        if (trans.catalogKey === "pure_resolve") {
          const prOpts = _optionSels[String(_tIdx)] || {};
          const chosenAttrs = prOpts.pureResolveChosenAttrs || [];
          let prExtra = 0;
          // +1 for each chosen attribute that matches this key
          if (chosenAttrs.includes(key)) prExtra += 1;
          // FO/MA linked: if FO is chosen, MA also gets +1 (and vice versa)
          if (key === "ma" && chosenAttrs.includes("fo")) prExtra += 1;
          if (key === "fo" && chosenAttrs.includes("ma")) prExtra += 1;
          modifier += prExtra;
          // In Enhancement: double ALL Pure Resolve AMBs (base + chosen extras)
          if (_hasActiveEnhancement) {
            const baseVal = trans.attrBonuses?.[key];
            const baseParsed = baseVal ? DBUActor.parseAttrBonus(baseVal, tier, system.baseTier) : 0;
            modifier += baseParsed + prExtra; // add again to double
          }
        }

        // Cybernetic Enhancement (Scientific Upgrade): +1 AMB to the listed
        // Attribute of each chosen Cybernetic Trait
        if (trans.catalogKey === "cybernetic_enhancement") {
          modifier += getCyberneticAttrBonus(system, key);
        }

        // Mastery additional attribute bonuses
        if (trans.mastered && trans.catalogKey) {
          const masteryCat = CONFIG.DBU?.masteryEffectsCatalog ?? {};
          const mastery = masteryCat[trans.catalogKey];
          if (mastery?.attrBonuses?.[key]) {
            modifier += DBUActor.parseAttrBonus(mastery.attrBonuses[key], tier, system.baseTier);
          }
          // Conditional attribute bonuses
          if (mastery?.conditionals) {
            for (const cond of mastery.conditionals) {
              if (cond.type === "attrBonus" && cond.attr === key) {
                if (DBUActor._evaluateMasteryCondition(cond.condition, system)) {
                  modifier += DBUActor.parseAttrBonus(cond.value, tier, system.baseTier);
                }
              }
            }
          }
        }
      }

      // Metamorphosis "Weakest State": if baseTier < S+1, reduce AG/FO/TE/MA by 1(T)
      if (["ag", "fo", "te", "ma"].includes(key)) {
        const METAMORPHOSIS_STAGES = { full_suppression: 0, limited_suppression: 1, partial_suppression: 2, true_form: 3 };
        for (const trans of (system.transformations || [])) {
          if (!trans.active) continue;
          const stage = METAMORPHOSIS_STAGES[trans.catalogKey];
          if (stage !== undefined) {
            const effectiveReq = stage + 1;
            if (system.baseTier < effectiveReq) {
              modifier -= tier;
            }
          }
        }
      }

      // Gained transformation bonuses (from OSF suppressed actors)
      const fusionForAttr = system.fusion || {};
      if (fusionForAttr.isFusion && (fusionForAttr.type === "one-sided-absorption" || fusionForAttr.type === "one-sided-possession")) {
        const activeGainedIds = fusionForAttr.activeGainedTransformationIds || [];
        for (const gainedKey of activeGainedIds) {
          const sepIdx = gainedKey.indexOf("_");
          if (sepIdx < 0) continue;
          const suppId = gainedKey.substring(0, sepIdx);
          const transId = Number(gainedKey.substring(sepIdx + 1));
          const suppActor = game.actors?.get(suppId);
          if (!suppActor) continue;
          const gainedTrans = (suppActor.system?.transformations || []).find(t => t.id === transId);
          if (!gainedTrans) continue;

          // Normal transformation attribute bonuses (Grade feeds "G(T)" AMBs)
          if (gainedTrans.attrBonuses?.[key]) {
            const _gGrade = parseInt(String(gainedTrans.gradeOrStacks || "").match(/(\d+)/)?.[1] || "0");
            const amb = DBUActor.parseAttrBonus(gainedTrans.attrBonuses[key], tier, system.baseTier, _gGrade);
            modifier += awakeningAMB(system, gainedTrans, amb);
          }
          // Mastery attribute bonuses
          if (gainedTrans.mastered && gainedTrans.catalogKey) {
            const masteryCat = CONFIG.DBU?.masteryEffectsCatalog ?? {};
            const mastery = masteryCat[gainedTrans.catalogKey];
            if (mastery?.attrBonuses?.[key]) {
              modifier += DBUActor.parseAttrBonus(mastery.attrBonuses[key], tier, system.baseTier);
            }
            if (mastery?.conditionals) {
              for (const cond of mastery.conditionals) {
                if (cond.type === "attrBonus" && cond.attr === key) {
                  if (DBUActor._evaluateMasteryCondition(cond.condition, system)) {
                    modifier += DBUActor.parseAttrBonus(cond.value, tier, system.baseTier);
                  }
                }
              }
            }
          }
        }
      }

      // Hakai Unique Ability: +1(T) to FO and MA Modifiers (own or gained from OSF)
      if (key === "fo" || key === "ma") {
        let hasHakai = (system.uniqueAbilities || []).some(ua => ua.abilityKey === "hakai");
        if (!hasHakai && system.fusion?.isFusion && (system.fusion.type === "one-sided-absorption" || system.fusion.type === "one-sided-possession")) {
          for (const suppId of (system.fusion.suppressedCharacterIds || [])) {
            const suppActor = game.actors?.get(suppId);
            if (suppActor?.system?.uniqueAbilities?.some(ua => ua.abilityKey === "hakai")) { hasHakai = true; break; }
          }
        }
        if (hasHakai) modifier += tier;
      }

      // Custom buff bonuses (unified: flat + bT×baseTier + T×tier)
      // "X Score" buffs raise the underlying Attribute Score (affects Skills + Saves
      // since those use score, not totalScore — see attributes.txt).
      // "X Modifier" buffs raise the modifier only (affects totalScore but not Skills/Saves).
      const attrModKey = key.toUpperCase() + " Modifier";
      const attrScoreKey = key.toUpperCase() + " Score";
      attr.score += this._getBuffTotal(system, attrScoreKey);
      modifier += this._getBuffTotal(system, attrModKey);

      // Aura "Boosting" advantage bonuses (benefits — skipped with Infusion)
      const aura = this._getSelfBenefitAura(system);
      if (aura) {
        // Sparking aura base: +1(T) to FO and MA modifiers (modifiers only, skip score)
        if (aura.type === "Sparking" && (key === "fo" || key === "ma")) {
          modifier += tier;
        }

        // Boosting advantage: +ranks(T) to specific attribute in notes.
        // Token match (not substring): "Magic" contains "ag"/"ma" and would
        // otherwise hit Agility too.
        for (const adv of (aura.advantages || [])) {
          if (adv.name === "Boosting" && adv.notes) {
            const direct = this._notesMentionAttribute(adv.notes, key) > 0;
            // "If you would select Force or Magic, the other Attribute also
            // gains this bonus" (auras.txt Boosting effect)
            const twin = (key === "fo" && this._notesMentionAttribute(adv.notes, "ma") > 0)
              || (key === "ma" && this._notesMentionAttribute(adv.notes, "fo") > 0);
            if (direct || twin) {
              modifier += (adv.ranks || 1) * tier;
            }
          }
        }
      }

      // Aura "Stat Drain" disadvantage: −1(bT) per time the attribute was
      // selected (notes list selections, e.g. "Force, Force, Agility").
      // Disadvantages hit the user even with Infusion → _getActiveAura.
      const drainAura = this._getActiveAura(system);
      if (drainAura && key !== "sc" && key !== "pe") {
        for (const dis of (drainAura.disadvantages || [])) {
          if (dis.name === "Stat Drain" && dis.notes) {
            const times = this._notesMentionAttribute(dis.notes, key);
            modifier -= times * (system.baseTier || 1);
          }
        }
      }

      // Martial Focus — Honed Skill: +1(T) AMB to the chosen style's attribute
      if (_mfAttrs.includes(key)) modifier += tier;

      // Store results
      attr.modifier = modifier;
      attr.totalScore = attr.score + modifier;
    }
  }

  // =============================================================
  // Early Mutation Effects (before resources/thresholds/combat stats)
  // =============================================================

  /**
   * Apply mutation trait effects that must resolve before the main calculation chain.
   * Golden Fruit → permanent God Ki (before God Ki detection in _calculateResources)
   * Giant Gene → size override (before _calculateCombatStats)
   * Legendary → wound cap bonus (before _calculateRacialTraitBonuses/saiyan)
   */
  _applyEarlyMutationEffects(system, tier, baseTier) {
    const mutTrans = (system.transformations || []).find(t => t.active && t.catalogKey === "mutation");
    if (!mutTrans) return;

    const mutIdx = (system.transformations || []).indexOf(mutTrans);
    const mutOpts = system.transformationOptionSelections?.[String(mutIdx)] || {};
    const traitId = mutOpts.mutationTrait;
    if (!traitId) return;

    if (traitId === "golden_fruit" && system.godKi) {
      system.godKi.permanent = true;
    }
    if (traitId === "giant_gene") {
      system.baseSize = "enormous";
    }
    if (traitId === "legendary") {
      if (!system.transformationMeta) system.transformationMeta = {};
      if (!system.transformationMeta.mutationState) system.transformationMeta.mutationState = {};
      system.transformationMeta.mutationState.legendaryWoundCapBonus = 2;
    }

    // DNA Absorption: score-class attribute bonuses (must run before resources/combat stats)
    if (traitId === "dna_absorption") {
      const mutState = system.transformationMeta?.mutationState || {};
      const dnaStacks = Array.isArray(mutState.dnaStacks) ? mutState.dnaStacks : [];
      const activeIdx = typeof mutState.activeDnaStackIndex === "number" ? mutState.activeDnaStackIndex : -1;
      if (activeIdx >= 0 && activeIdx < dnaStacks.length) {
        const activeStack = dnaStacks[activeIdx];
        const attrKeys = ["ag", "fo", "te", "sc", "in", "ma", "pe"];
        for (const key of attrKeys) {
          const suppScore = activeStack?.attributes?.[key] ?? 0;
          if (suppScore <= 0) continue;
          const bonus = Math.min(Math.ceil(suppScore / 4), baseTier);
          if (bonus > 0 && system.attributes[key]) {
            system.attributes[key].score = (system.attributes[key].score || 0) + bonus;
            system.attributes[key].totalScore = (system.attributes[key].score || 0) + (system.attributes[key].modifier || 0);
          }
        }
      }
    }

    // Were-creature Traditional: modifier-class attribute bonuses (must run before combat stats)
    if (traitId === "were_creature") {
      const mutState = system.transformationMeta?.mutationState || {};
      if (mutState.wereCreatureActive && mutState.wereCreatureOption === "traditional") {
        const selectedAttrs = Array.isArray(mutState.wereCreatureAttributes) ? mutState.wereCreatureAttributes : [];
        const validAttrs = ["ag", "fo", "te", "ma"];
        for (const key of selectedAttrs) {
          if (!validAttrs.includes(key)) continue;
          if (system.attributes[key]) {
            system.attributes[key].modifier = (system.attributes[key].modifier || 0) + tier;
            system.attributes[key].totalScore = (system.attributes[key].score || 0) + system.attributes[key].modifier;
          }
        }
      }
    }
  }

  // =============================================================
  // Resources: LP, Ki, Capacity
  // =============================================================

  _calculateResources(system, level, tier, baseTier, racialBonuses = racialPassiveBonuses093(system, tier, baseTier)) {
    // Unification (Unify Maneuver): each Secondary Character increases Max LP,
    // Max Ki Pool and Capacity "as if they had just gained a Power Level" —
    // effective PL for those three formulas ONLY (not for other level-scaled effects).
    const _unifyLevels = DBUActor.getUnificationSecondaries(system).length;
    const resLevel = level + _unifyLevels;
    const martialPenalty = martialResourcePenalty(system);

    // --- Max Life Points ---
    // Formula: 48 + PL × (12 + RLM + 2×TE score) + modifyLife
    // Fusion: use stored highest RLM. Possession: host race. Normal: own race.
    // Rule: "add twice your Tenacity Score" (attributes.txt) — Score, not Modifier
    const teScore = system.attributes.te?.score ?? 0;
    let rlm;
    if (system.fusion?._fusionRLM != null) {
      rlm = system.fusion._fusionRLM;
    } else {
      const effectiveRaceForLP = system.fusion?._possessionRace || system.race;
      rlm = uses093(system) ? racialLife093(system, effectiveRaceForLP) : (DBUActor.RACIAL_LIFE_MODIFIERS[effectiveRaceForLP] || 3);
    }
    const modifyLife = system.lifePoints?.modify || 0;
    // Custom buff "Racial Life Modifier" — added to rlm before the formula uses it (scales by level)
    rlm += this._getBuffTotal(system, "Racial Life Modifier") + (racialBonuses.racialLife || 0);
    system.lifePoints.max = 48 + (resLevel * (12 + rlm + (2 * teScore))) + modifyLife - martialPenalty;
    // Custom buff "Max Life Points" (unified: flat + bT×baseTier + T×tier)
    system.lifePoints.max += this._getBuffTotal(system, "Max Life Points") + (racialBonuses.poolPerLevel || 0) * level;
    // Custom buff "Max Life Points ±1/4" — each unit adds 1/4 of base max (pre-buff)
    const lpQuarterBuff = this._getBuffTotal(system, "Max Life Points ±1/4");
    if (lpQuarterBuff !== 0) {
      const baseLpMax = system.lifePoints.max;
      system.lifePoints.max += lpQuarterBuff * Math.floor(baseLpMax / 4);
    }
    // Mutation Evolutionary Peak: +2 LP per Power Level (check own + gained transformations)
    const allTransForMutation = [...(system.transformations || []), ...(system._gainedActiveTransformations || [])];
    let hasMutationActive = false;
    for (const trans of allTransForMutation) {
      if (trans.active && trans.catalogKey === "mutation") {
        system.lifePoints.max += 2 * level;
        hasMutationActive = true;
        break;
      }
    }
    // Mutation Dark Vassal: reduce LP by (numBestialTraits × PL) — must happen before thresholds
    // Only apply if the selected mutation trait is actually dark_vassal (stale data guard)
    if (hasMutationActive) {
      const dvTrans = (system.transformations || []).find(t => t.active && t.catalogKey === "mutation");
      const dvIdx = dvTrans ? (system.transformations || []).indexOf(dvTrans) : -1;
      const dvOpts = dvIdx >= 0 ? (system.transformationOptionSelections?.[String(dvIdx)] || {}) : {};
      if (dvOpts.mutationTrait === "dark_vassal") {
        const mutState = system.transformationMeta?.mutationState || {};
        const bestialTraitsRaw = Array.isArray(mutState.darkVassalBestialTraits) ? mutState.darkVassalBestialTraits : [];
        // Count only valid bestial trait IDs (normalize legacy names, filter invalid)
        const _btCatalog = CONFIG.DBU?.bestialTraitsCatalog || [];
        const _btNameMap = {};
        for (const t of _btCatalog) _btNameMap[t.name] = t.id;
        const _btValidIds = new Set(_btCatalog.map(t => t.id));
        const validCount = bestialTraitsRaw.filter(v => {
          const id = v?.startsWith("bestial_") ? v : (_btNameMap[v] || null);
          return id && _btValidIds.has(id);
        }).length;
        if (validCount > 0) {
          system.lifePoints.max = Math.max(1, system.lifePoints.max - (validCount * level));
        }
      }
    }
    // Strenuous downtime modifier: -1/4 or -1/2 Max LP for the next N combat encounters
    const strenuous = system.downtime?.strenuous || {};
    if ((strenuous.encountersLeft || 0) > 0 && (strenuous.fraction || 0) > 0) {
      system.lifePoints.max = Math.max(1, system.lifePoints.max - Math.floor(system.lifePoints.max * strenuous.fraction));
    }
    // ---- Player Minion Rules (minions.txt) ----
    // Life Points ×1/5 (Minion Races ×1/2), Ki Points ×1/2 — then the
    // post-calculation Minion Trait adjustments (Healthy/Trained/No-Good).
    if (system.minion?.enabled) {
      const mTraits = system.minion.traits || [];
      const countOf = (id) => mTraits.filter(t => t === id).length;
      const lpDivisor = system.minion.isMinionRace ? 2 : 5;
      system.lifePoints.max = Math.max(1, Math.floor(system.lifePoints.max / lpDivisor));
      // No-Good Minion: halve Life Points (post-calculation)
      if (countOf("mt_no_good_000012") > 0) {
        system.lifePoints.max = Math.max(1, Math.floor(system.lifePoints.max / 2));
      }
      // Healthy Minion: +1 LP per Power Level (after calculation)
      if (countOf("mt_healthy_000007") > 0) {
        system.lifePoints.max += (system.level || 1);
      }
      // Trained Minion (stackable): +2 Max LP per copy (KP handled after the
      // Ki Pool is computed below)
      system.lifePoints.max += 2 * countOf("mt_trained_000014");
      // Minion Class (Commander MP) LP effects
      if (system._minionClassOpt.includes("big tough")) {
        system.lifePoints.max += 2 * (system.level || 1);
      }
      if (system._minionAscended) {
        system.lifePoints.max *= 2;
      }
    }

    // Default current LP to max only when truly unset (null/undefined), not when 0
    if (system.lifePoints.value == null) system.lifePoints.value = system.lifePoints.max;

    // --- Max Ki Pool ---
    // Formula: 50 + (PL - 1) × 12 + modifyKi
    const modifyKi = system.kiPool?.modify || 0;
    system.kiPool.max = 50 + ((resLevel - 1) * 12) + modifyKi - martialPenalty;
    // Custom buff "Max Ki Points" / "Max Ki Pool" (unified: flat + bT×baseTier + T×tier)
    // Accept both names — the catalog dropdown offers "Max Ki Pool" while
    // older data may use "Max Ki Points" (previously only the latter worked)
    // (single call — the aliasMap in _getBuffTotal already accepts both names;
    // calling both spellings DOUBLE-COUNTED one buff row)
    system.kiPool.max += this._getBuffTotal(system, "Max Ki Points") + (racialBonuses.poolPerLevel || 0) * level;
    // Custom buff "Max Ki Pool ±1/4" — each unit adds 1/4 of base max (pre-buff)
    const kpQuarterBuff = this._getBuffTotal(system, "Max Ki Pool ±1/4");
    if (kpQuarterBuff !== 0) {
      const baseKpMax = system.kiPool.max;
      system.kiPool.max += kpQuarterBuff * Math.floor(baseKpMax / 4);
    }
    // Mutation Evolutionary Peak: +2 KP per Power Level (check own + gained transformations)
    for (const trans of allTransForMutation) {
      if (trans.active && trans.catalogKey === "mutation") {
        system.kiPool.max += 2 * level;
        break;
      }
    }
    // Player Minion Rules: Maximum Ki Points ×1/2, then Trained Minion +2/copy.
    // Ascended Minion (Minion Class) ignores the Ki Points & Capacity rule.
    if (system.minion?.enabled) {
      if (!system._minionAscended) {
        system.kiPool.max = Math.max(0, Math.floor(system.kiPool.max / 2));
      }
      const mTrained = (system.minion.traits || []).filter(t => t === "mt_trained_000014").length;
      system.kiPool.max += 2 * mTrained;
    }

    // Default current KP to max only when truly unset (null/undefined), not when 0
    if (system.kiPool.value == null) system.kiPool.value = system.kiPool.max;

    // --- Max Capacity ---
    // Formula: (16 + 4 × PL) × Power_Capacity_Multiplier × ... / 2^Fatigued
    // Power_Capacity_Multiplier = 1 + 0.25 × Power_Stacks (each stack = +25% capacity)
    // Halved per Fatigued stack
    const powerStacks = system.tracking?.powerStacks || 0;
    const powerCapMult = 1 + 0.25 * powerStacks;
    let capacity = Math.floor((20 + ((resLevel - 1) * 4)) * powerCapMult);
    const fatiguedStacks = this._getConditionStacks(system, "fatigued");
    for (let i = 0; i < fatiguedStacks; i++) {
      capacity = Math.floor(capacity / 2);
    }
    system.capacity.max = capacity;
    // Custom buff "Max Capacity" (flat add)
    system.capacity.max += this._getBuffTotal(system, "Max Capacity");
    // Custom buff "Max Capacity ±1/4" — each unit adds 1/4 of base max (pre-buff)
    const capQuarterBuff = this._getBuffTotal(system, "Max Capacity ±1/4");
    if (capQuarterBuff !== 0) {
      const baseCap = system.capacity.max;
      system.capacity.max += capQuarterBuff * Math.floor(baseCap / 4);
    }

    // --- Resolve Aspects for active transformations (with catalog fallback) ---
    const catalog = CONFIG.DBU?.transformationsCatalog || {};
    for (const trans of (system.transformations || [])) {
      if (!trans.active) continue;
      if ((!trans.aspects || trans.aspects.length === 0) && trans.catalogKey) {
        const catEntry = catalog[trans.catalogKey];
        if (catEntry?.aspects?.length) trans.aspects = [...catEntry.aspects];
      }
    }
    // Also resolve for gained active transformations (OSF)
    const gainedActiveTrans = system._gainedActiveTransformations || [];
    for (const trans of gainedActiveTrans) {
      if ((!trans.aspects || trans.aspects.length === 0) && trans.catalogKey) {
        const catEntry = catalog[trans.catalogKey];
        if (catEntry?.aspects?.length) trans.aspects = [...catEntry.aspects];
      }
    }

    // --- Ki Multiplier (Alternate Forms & Legendary Forms) ---
    // While in an AF or LF: max KP doubled, max Capacity increased by 1/2
    const meta = system.transformationMeta || {};
    let kiMultActive = false;
    let turbulentPowerActive = false;
    let stepByStepReduction = 0;

    const allActiveTransForRules = [...(system.transformations || []), ...gainedActiveTrans];
    // Strainless: "Ignore the effects of Turbulent Power for this Transformation.
    // Temporarily remove this Aspect if this Transformation is used in conjunction
    // with another Transformation that does not have the Strainless or Natural
    // Aspects." (transformation-aspects.txt:105)
    const _hasAspect = (t, name) =>
      (t.aspects || []).some(a => String(a).trim().startsWith(name));
    const _activeForRules = allActiveTransForRules.filter(t => t.active);
    const _allStrainlessOrNatural = _activeForRules.every(
      t => _hasAspect(t, "Strainless") || _hasAspect(t, "Natural")
    );
    for (const trans of allActiveTransForRules) {
      if (!trans.active || isNullStage093(trans)) continue;
      const tt = trans.transformationType || "";
      if (tt === "form_alternate" || tt === "form_legendary") {
        if (uses093(system)) {
          const automatic = meta.kiMultOverride !== "off" && meta.kiMultOverride !== "0"
            && meta.enteredViaManeuver093?.includes(trans.id);
          if (kiMultiplierEligible093(system, trans)
            && (trans.kiMultiplierSetting093 === "on" || (trans.kiMultiplierSetting093 !== "off" && automatic))) kiMultActive = true;
        } else if (trans.catalogKey !== "full_suppression") {
          kiMultActive = true;
        }
        const trMatch = String(trans.tierRequirement || "").match(/(\d+)/);
        if (trMatch) stepByStepReduction = Math.max(stepByStepReduction, parseInt(trMatch[1]));
      }
      if (["enhancement_standard", "enhancement_special", "enhancement_transcendent"].includes(tt)) {
        const effStrainless = _hasAspect(trans, "Strainless") && _allStrainlessOrNatural;
        if (!effStrainless && !_hasAspect(trans, "Natural")) {
          turbulentPowerActive = true;
        }
      }
    }

    // Allow user override (e.g., "off" disables Ki Multiplier, or via Surging Strength)
    if (!uses093(system) && (meta.kiMultOverride === "off" || meta.kiMultOverride === "0")) kiMultActive = false;

    // Store base KP max before Ki Multiplier (for DKP calculation)
    const superSaiyanForm = uses093(system) && allActiveTransForRules.some(trans =>
      trans.active && transformationAspects(system, trans).includes("Super Saiyan Form"));
    if (superSaiyanForm) {
      system.kiPool.max += Math.floor(system.kiPool.max / 4);
      system.capacity.max += Math.floor(system.capacity.max / 4);
    }
    const baseKiMax = system.kiPool.max;

    if (kiMultActive) {
      system.kiPool.max *= 2;
      system.capacity.max = Math.floor(system.capacity.max * 1.5);
    }

    // --- Combined Stress Test ---
    // Highest stress test + 1/2 of other active transformations' stress tests (own + gained)
    let combinedStressTest = 0;
    const activeStressTests = (system.transformations || []).filter(trans => trans.active && !isNullStage093(trans))
      .map(trans => transformationEntryAspects(system, trans).stressRequirement);
    for (const trans of (system._gainedActiveTransformations || [])) {
      if (!trans.active || isNullStage093(trans)) continue;
      activeStressTests.push(transformationEntryAspects(system, trans, { higherScales: trans.higherScales ?? 0 }).stressRequirement);
    }
    if (activeStressTests.length > 0) {
      activeStressTests.sort((a, b) => b - a);
      combinedStressTest = activeStressTests[0];
      for (let i = 1; i < activeStressTests.length; i++) {
        combinedStressTest += Math.floor(activeStressTests[i] / 2);
      }
    }

    // Crimson Acclimation: +2 Combined ST when co-active transformation lacks Perfect Ki Control
    if (system.aspectEffects?.crimsonAcclimationActive) {
      combinedStressTest += 2;
    }

    // Store computed transformation rules for sheet display
    system.transformationRules = {
      kiMultiplierActive: kiMultActive,
      superSaiyanForm,
      turbulentPowerActive,
      stepByStepReduction,
      combinedStressTest,
      baseCapacityRestore: Math.floor(20 + ((level - 1) * 4)) // base max capacity for Ki Multiplier restore
    };

    // --- God Ki Detection & DKP ---
    // Access: permanent flag, OR OWNING any transformation with the "God Ki"
    // aspect (active or not) — gates whether Divine Ki UI shows at all.
    // Active: permanent flag, OR any ACTIVE transformation with the aspect.
    const _isGodKiAspect = (a) => a.replace(/\s*\[LV~?\d*\]/i, "").replace(/\s*\([^)]*\)/g, "").trim() === "God Ki";
    let godKiAccess = system.godKi?.permanent || false;
    let godKiActive = system.godKi?.permanent || false;
    for (const trans of [...(system.transformations || []), ...(system._gainedActiveTransformations || [])]) {
      if (transformationAspects(system, trans, catalog[trans.catalogKey]?.aspects).some(_isGodKiAspect)) {
        godKiAccess = true;
        if (trans.active) godKiActive = true;
      }
    }
    system.godKi.hasAccess = godKiAccess;
    system.godKi.active = godKiActive;

    // DKP max = 6 × Power Level per god-ki.txt:20 ("starts each Combat Encounter
    // with their maximum amount of DKP – 6x, x = Power Level"). Characters with
    // no God Ki access have no DKP pool at all (max 0 also hides the UI).
    system.divineKiPoints.max = godKiAccess ? (uses093(system) ? Math.floor(baseKiMax / 2) : 6 * level) : 0;
    if (system.divineKiPoints.value == null && godKiActive) {
      system.divineKiPoints.value = system.divineKiPoints.max;
    }
    // Clamp current value if max decreased (e.g. PL down)
    if ((system.divineKiPoints.value || 0) > system.divineKiPoints.max) {
      system.divineKiPoints.value = system.divineKiPoints.max;
    }

    // God Ki State bonus: +3(T) to Wound and Soak (stored for formula use)
    system.godKi.woundBonus = godKiActive ? 3 * tier : 0;
    system.godKi.soakBonus = godKiActive ? 3 * tier : 0;

    // --- Derived status fields ---
    system.status.maxCapacity = system.capacity.max;
    system.status.capacityLeft = Math.max(0, system.capacity.max - (system.status.capacitySpent || 0));

    // --- Might = max(FO mod, MA mod) ---
    const foTotal = (system.attributes.fo?.score ?? 0) + (system.attributes.fo?.modifier ?? 0);
    const maTotal = (system.attributes.ma?.score ?? 0) + (system.attributes.ma?.modifier ?? 0);
    let might = Math.max(foTotal, maTotal);

    // --- Application of Skill talent: +ceil(IN_Mod/4) to Might ---
    // "While 3+ Attributes (including Insight) have a higher Score than FO and MA,
    //  increase Might Checks by 1/4 (rounded up) of your Insight Modifier." (talents.txt)
    const talents0 = system._martialTalents ?? system.talents ?? [];
    if (talents0.includes("application_of_skill")) {
      const scores = ["ag", "fo", "te", "sc", "in", "ma", "pe"].map(k => ({
        key: k, score: system.attributes[k]?.score ?? 0
      }));
      const foScore = scores.find(s => s.key === "fo")?.score ?? 0;
      const maScore = scores.find(s => s.key === "ma")?.score ?? 0;
      const maxFoMa = Math.max(foScore, maScore);
      const inScore = scores.find(s => s.key === "in")?.score ?? 0;
      // Count attributes with higher score than both FO and MA
      const higherCount = scores.filter(s => s.key !== "fo" && s.key !== "ma" && s.score > maxFoMa).length;
      if (higherCount >= 3 && inScore > maxFoMa) {
        const inMod = (system.attributes.in?.score ?? 0) + (system.attributes.in?.modifier ?? 0);
        let aosBonus = Math.ceil(inMod / 4);
        // Combat Wisdom: doubles the bonus
        if (talents0.includes("combat_wisdom")) aosBonus *= 2;
        might += aosBonus;
      }
    }
    // Custom buff "Might"
    might += this._getBuffTotal(system, "Might") + (racialBonuses.might || 0);
    system.status.might = might;
    // Custom buff "Might for Clashes" — separate stat used in Might Clashes only.
    // Penetrating Fist L1: +1(T) Might Clash Dice Score (clashes ONLY, not Might).
    system.status.mightForClashes = might + this._getBuffTotal(system, "Might for Clashes")
      + ((system._martialTalents ?? system.talents ?? []).includes("penetrating_fist") ? tier : 0);
    // Custom buff "Threshold Breaker" — bonus when crossing health thresholds (stored for downstream)
    system.aptitudes.thresholdBreaker = this._getBuffTotal(system, "Threshold Breaker");

    // --- Surgency ---
    const talents = system._martialTalents ?? system.talents ?? [];
    const insight = Math.max(1, system.attributes.in?.totalScore ?? 0);
    const racialSurgency = (racialBonuses.surgency || 0) + (racialBonuses.surgencyHalfInsight || 0) * Math.ceil(insight / 2);
    const surgeModifier = system.surgencyAttribute === "ma" && canChooseSurgencyAttribute093(system) ? maTotal : foTotal;
    let surgency = surgeModifier + (talents.includes("archetype_focus") ? 2 * tier : 0)
      + talentPassiveBonus093(system, "surgency", tier)
      + (!(system.transformations || []).some(row => row.active && /^(form|enhancement)/.test(row.transformationType || ''))
        ? talentPassiveBonus093(system, "normalStateSurgency", tier) : 0) + racialSurgency;
    if (uses093(system)) {
      if (holdingBackStacks(system)) {
        if (hasHoldingForm(system,"enthusiast")) surgency += 2*baseTier;
        if (hasHoldingForm(system,"explosive")) surgency += tier;
      }
      if (monsterOptions(system).unrelenting) {
        const limits = system._minionThresholdsNA ? [4] : [2, 4, 10];
        surgency += tier * limits.filter(n => system.lifePoints.value <= Math.floor(system.lifePoints.max / n)).length;
      }
      if (this._isConditionActive(system, "drained")) surgency = Math.floor(surgency / 2);
      system.status.surgency = surgency;
    }

    // --- Healing Surge ---
    // Base: "2d10(T) Life Points" + Surgency (Force Modifier) (actions-combat.txt)
    // Talent bonuses: Resilience +1d4(T), Second Wind +2(T), Lion's Heart +2(T)/threshold
    // Never Surrender: treat ToP as +1 for (T) in surges
    const surgeToP = talents.includes("never_surrender") ? tier + 1 : tier;
    // Compute thresholds crossed inline (thresholds.crossedCount isn't set until _calculateThresholds runs later)
    const _curLP = system.lifePoints?.value ?? system.lifePoints.max;
    const _maxLP = system.lifePoints.max;
    const _crossed = (_curLP <= Math.floor(_maxLP / 2) ? 1 : 0)
                   + (_curLP <= Math.floor(_maxLP / 4) ? 1 : 0)
                   + (_curLP <= Math.floor(_maxLP / 10) ? 1 : 0);
    let healParts = [`${2 * surgeToP}d10`];
    if (talents.includes("resilience")) healParts.push(`${surgeToP}d4`);
    let healFlat = surgency;
    if (talents.includes("second_wind")) healFlat += 2 * surgeToP;
    if (talents.includes("lions_heart")) {
      healFlat += 2 * surgeToP * _crossed;
    }
    healFlat += this._getBuffTotal(system, "Healing Surge");
    // Cybernetic Enhancement — Emergency Energy Supplies: +3(bT) LP/KP per Surge
    const _cyberSurge = getActiveCyberneticTraits(system).includes("cyber_emergency_energy")
      ? 3 * (system.baseTier || 1) : 0;
    healFlat += _cyberSurge;
    const healFlatStr = healFlat >= 0 ? `+${healFlat}` : `${healFlat}`;
    system.status.healingSurge = healParts.join("+") + healFlatStr;

    // --- Power Surge Ki = floor(maxKi/4) + Surgency + talents ---
    // Manual: "You regain Ki Points and Capacity equal to 1/4 of their maximums." +
    // Surgency: "+Force Modifier" (attributes.txt)
    let psFlat = Math.floor(system.kiPool.max / 4) + surgency;
    if (talents.includes("second_wind")) psFlat += 2 * surgeToP;
    if (talents.includes("lions_heart")) {
      psFlat += 2 * surgeToP * _crossed;
    }
    psFlat += this._getBuffTotal(system, "Power Surge");
    psFlat += _cyberSurge;
    system.status.powerSurgeKi = psFlat;
    system.status.powerSurgeCapacity = Math.floor(system.capacity.max / 4);

    // --- Primal Surge (SS4 Legendary Trait: Primal Saiyan Legacy) ---
    // "Regain 2d10(T) Life Points and Ki Points." Counts as BOTH Healing and Power Surge.
    // All surge talent bonuses apply to both LP and KP recovery.
    let hasPrimalSurge = false;
    for (const trans of [...(system.transformations || []), ...(system._gainedActiveTransformations || [])]) {
      if (trans.active && trans.aspects) {
        for (const asp of trans.aspects) {
          if (typeof asp === "string" && asp.trim() === "Primal Saiyan Legacy") {
            hasPrimalSurge = true;
          }
        }
      }
    }
    if (hasPrimalSurge) {
      // Same dice as Healing Surge but recovers BOTH LP and KP
      const primalFlatStr = healFlat >= 0 ? `+${healFlat}` : `${healFlat}`;
      system.status.primalSurge = healParts.join("+") + primalFlatStr + " LP & KP";
    } else {
      system.status.primalSurge = "";
    }
  }

  // =============================================================
  // Saving Throws
  // =============================================================

  _calculateSavingThrows(system, tier, racialBonuses = racialPassiveBonuses093(system, tier, system.baseTier || 1)) {
    const saveMap = {
      impulsive: "ag",
      corporeal: "te",
      cognitive: "in",
      morale: "pe"
    };

    system.savingThrows = {};

    // Loop-invariant values (Infusion: Protective benefit skipped, Dangerous kept)
    const aura = this._getSelfBenefitAura(system);
    const auraAny = this._getActiveAura(system);
    let auraBonus = 0;
    if (aura) {
      for (const adv of (aura.advantages || [])) {
        if (adv.name === "Protective") auraBonus += (adv.ranks || 1) * tier;
      }
    }
    if (auraAny) {
      for (const dis of (auraAny.disadvantages || [])) {
        if (dis.name === "Dangerous Aura") auraBonus -= (dis.ranks || 1) * tier;
      }
    }
    const drunkPenalty = system.combatStates?.drunk ? tier : 0;
    const talents = system._martialTalents ?? system.talents ?? [];
    const isBelowBruised = system.status?.healthStatus && system.status.healthStatus !== "healthy";
    const valorBonus = (talents.includes("valor_of_the_dragon_team") && isBelowBruised) ? tier : 0;
    const allSavesBuff = this._getBuffTotal(system, "All Saves");

    const proficient = system.fusion?._allProficientSaves
      ?? (uses093(system) ? racialSaves093(system) : [system.proficientSave]);
    for (const [saveKey, attrKey] of Object.entries(saveMap)) {
      // Rules (attributes.txt:36): Skills and Saving Throws use Attribute Score, not Modifier
      const attrScore = system.attributes[attrKey]?.score ?? 0;
      // Fusion: multiple proficient saves from composite races (don't stack same save)
      const isProficient = proficient.includes(saveKey);
      const profBonus = isProficient ? tier : 0;

      // Custom buff saves — accept singular AND plural ("Impulsive Save" /
      // "Impulsive Saves"; the catalog dropdown offers the plural form, which
      // previously did nothing) + "All Saves"
      const saveCap = saveKey.charAt(0).toUpperCase() + saveKey.slice(1);
      // (single call — the aliasMap accepts singular AND plural; calling both
      // spellings DOUBLE-COUNTED one buff row)
      const customSaveBonus = this._getBuffTotal(system, `${saveCap} Save`) + allSavesBuff;

      // Enhanced Save aspect — applied later via _applyTransformationAspects (removed dead code here)

      // Struggling stacks bonus: suppressed characters gain +floor(stacks/3)×dominantTier to Cognitive saves
      let strugglingBonus = 0;
      if (saveKey === "cognitive" && system.fusion?.isSuppressed && system.fusion?.dominantCharacterId) {
        const dominant = game.actors?.get(system.fusion.dominantCharacterId);
        const stacks = dominant?.system?.fusion?.strugglingStacks || {};
        const myStacks = stacks[this.id] || 0;
        const dominantTier = dominant?.system?.tier || tier;
        strugglingBonus = Math.floor(myStacks / 3) * dominantTier;
      }

      // Lightning Initiative L1: +1(T) Impulsive Saves while Initiative Advantage
      const lightningInitBonus = (saveKey === "impulsive"
        && talents.includes("lightning_initiative") && system._hasInitiativeAdvantage) ? tier : 0;

      // Player Minion Weakness fallback (bT already 1): −2 Saving Throws.
      // Minion Class (Commander): Weird One / Ascended gain +Z Saving Throws.
      const minionSavePenalty = system._minionWeakPenalty || 0;
      const minionClassSaves = (system._minionClassOpt?.includes("weird") || system._minionAscended)
        ? (system._minionZ || 0) : 0;

      const bonus = attrScore + profBonus + auraBonus + customSaveBonus + valorBonus + strugglingBonus + lightningInitBonus
        - drunkPenalty - minionSavePenalty + minionClassSaves + (racialBonuses[`${saveKey}Save`] || 0)
        + (system._accessoryBonuses093?.[`${saveKey}Save`] || 0);
      // CT formula: max(7, 10 - proficiency(1) - mindful(1))
      // CT is only reduced by boolean flags (1 each), NOT by the full save bonus
      const profCT = isProficient ? 1 : 0;
      const mindfulCT = stateLevel(system, "mindful");
      const ct = Math.max(7, 10 - profCT - mindfulCT);

      system.savingThrows[saveKey] = {
        bonus,
        ct,
        proficient: isProficient,
        attribute: attrKey
      };
    }
  }

  // =============================================================
  // Health Thresholds
  // =============================================================

  _calculateThresholds(system, tier, baseTier) {
    const maxLP = system.lifePoints.max;

    // Threshold values
    system.thresholds.bruised.value = Math.floor(maxLP / 2);
    system.thresholds.injured.value = Math.floor(maxLP / 4);
    system.thresholds.critical.value = Math.floor(maxLP / 10);

    // Determine which thresholds are crossed based on current LP.
    const currentLP = system.lifePoints?.value ?? 0;
    system.thresholds.bruised.crossed = currentLP <= system.thresholds.bruised.value;
    system.thresholds.injured.crossed = currentLP <= system.thresholds.injured.value;
    system.thresholds.critical.crossed = currentLP <= system.thresholds.critical.value;

    // Player Minion: "Minions only possess the Healthy and Injured Health
    // Thresholds" (minions.txt) — Bruised and Critical never apply.
    // Ascended Minions (Commander's Minion Class) keep normal Thresholds.
    const isMinionActor = !!system._minionThresholdsNA;
    if (isMinionActor) {
      system.thresholds.bruised.crossed = false;
      system.thresholds.critical.crossed = false;
    }

    let penaltyCount = 0;
    for (const key of ["bruised", "injured", "critical"]) {
      const row = system.thresholds[key];
      row.pending = uses093(system) && row.crossed && pendingSteadfast093(row);
      if (row.crossed && !row.checked && !row.pending) penaltyCount++;
    }
    if (uses093(system) && (stateLevel(system, "mindful") === 3 || stateLevel(system, "raging") === 3 || system.combatStates?.determined)) penaltyCount = 0;
    const poisonMult = this._isConditionActive(system, "poisoned") ? 2 : 1;
    system.thresholds.penalties = penaltyCount * baseTier * poisonMult;
    system.thresholds.stressPenalty = penaltyCount * poisonMult;
    // Transformation Stressor: do not reduce Stress Bonus from Health Threshold penalties.
    if ((system._martialTalents ?? system.talents ?? []).includes("transformation_stressor")) {
      system.thresholds.stressPenalty = 0;
    }

    if (ignoresSaiyanPenalties093(system)) { system.thresholds.penalties = 0; system.thresholds.stressPenalty = 0; }

    // Count of crossed thresholds (regardless of save), used by talents/transformations.
    system.thresholds.crossedCount = (system.thresholds.bruised.crossed ? 1 : 0)
      + (system.thresholds.injured.crossed ? 1 : 0)
      + (system.thresholds.critical.crossed ? 1 : 0);

    // Auto-sync health status from current LP, matching MVP behavior.
    // Minions skip Bruised/Critical (they only have Healthy and Injured).
    const _hsLabels = { healthy: "Healthy", bruised: "Bruised", injured: "Injured", critical: "Critical" };
    if (system.status) {
      if (isMinionActor) {
        system.status.healthStatus = currentLP <= system.thresholds.injured.value ? "injured" : "healthy";
      } else if (currentLP <= system.thresholds.critical.value) system.status.healthStatus = "critical";
      else if (currentLP <= system.thresholds.injured.value) system.status.healthStatus = "injured";
      else if (currentLP <= system.thresholds.bruised.value) system.status.healthStatus = "bruised";
      else system.status.healthStatus = "healthy";
      system.status.healthStatusLabel = _hsLabels[system.status.healthStatus] || "Healthy";
    }
  }

  // =============================================================
  // Combat Stats (Speed, Soak, Reach, Range, Defense)
  // =============================================================

  _calculateCombatStats(system, tier, baseTier, racialBonuses = racialPassiveBonuses093(system, tier, baseTier), racialResources = {}) {
    let size = system.status?.currentSize || system.baseSize || "medium";
    if (racialBonuses.giantGeneSize && !system.fusion?._possessionSize) {
      size = "enormous";
      system.status.currentSize = size;
    }
    // Growth Aspect (transformation-aspects.txt:46): LV1 sets Size Category to
    // Large; each further level +1 (LV2 Enormous, LV3 Gigantic). Cannot lower
    // your Size Category below what it would be otherwise. Applied here so all
    // size-dependent combat stats (Soak/DV/Speed/Melee/Push) use the new size.
    {
      const order = DBUActor.SIZE_ORDER;
      const growthTrans = [...(system.transformations || []), ...(system._gainedActiveTransformations || [])];
      let growthLevel = 0;
      for (const t of growthTrans) {
        if (!t?.active) continue;
        const _tGrade = parseInt(String(t.gradeOrStacks || "").match(/(\d+)/)?.[1] || "0");
        for (const asp of transformationAspects(system, t)) {
          // Accept "Growth", "Growth (LV2)", "Growth (Level 2)" and the Graded
          // forms' "Growth (Level G)" / "Growth (LVG)" — G = the row's Grade
          // (previously fell back to level 1 regardless of Grade).
          const m = String(asp).trim().match(/^Growth(?:\s*\(?\s*(?:LV|Level)\s*(\d+|G)\s*\)?)?/i);
          if (m) {
            const lv = m[1] === undefined ? 1
              : (/^g$/i.test(m[1]) ? Math.max(1, _tGrade) : parseInt(m[1]));
            growthLevel = uses093(system) ? Math.min(3, growthLevel + lv) : Math.max(growthLevel, Math.min(3, lv));
          }
        }
      }
      if (growthLevel > 0) {
        const targetIdx = order.indexOf("large") + (growthLevel - 1);
        const curIdx = order.indexOf(size);
        const newIdx = Math.min(order.length - 1, Math.max(curIdx, targetIdx));
        if (newIdx > curIdx) {
          size = order[newIdx];
          if (system.status) system.status.currentSize = size;
        }
      }
    }
    // King's Stature Meta Trait: Size Category set to Enormous (cannot lower).
    // Read from metaTraitState directly — alternate-form automation runs later.
    {
      const metaState = system.transformationMeta?.metaTraitState || {};
      const META_KEYS = ["full_suppression", "limited_suppression", "partial_suppression", "true_form"];
      let kingsStature = (system.transformations || []).some(t =>
        t?.active && META_KEYS.includes(t.catalogKey) &&
        (metaState.stages?.[t.catalogKey]?.traits || []).includes("meta_kings_stature"));
      if (!kingsStature && system.race === "arcosian" &&
          (system.racialTraits || []).includes("b252198d4bafa7c6") &&
          metaState.divergent?.trait === "meta_kings_stature") kingsStature = true;
      if (kingsStature) {
        const order = DBUActor.SIZE_ORDER;
        if (order.indexOf("enormous") > order.indexOf(size)) {
          size = "enormous";
          if (system.status) system.status.currentSize = size;
        }
      }
    }
    // Shapeshift size effect: "Change your Size Category to any other Size
    // Category" — direct set (can raise OR lower, unlike Growth/King's Stature).
    {
      const ss = DBUActor.getShapeshiftState(system);
      if (ss?.effects?.size && ss.sizeChoice && DBUActor.SIZE_DATA[ss.sizeChoice]) {
        size = ss.sizeChoice;
        if (system.status) system.status.currentSize = size;
      }
    }
    // Player Minion — Different Scale trait (minions.txt): direct size set.
    // 1 copy → Enormous/Tiny; 2 copies (same option) → Gigantic/Nano.
    if (system.minion?.enabled) {
      const dsCount = (system.minion.traits || []).filter(t => t === "mt_diff_scale_0005").length;
      const dsOpt = system.minion.traitOptions?.["mt_diff_scale_0005"] || "";
      if (dsCount > 0 && dsOpt) {
        const target = /massive/i.test(dsOpt)
          ? (dsCount >= 2 ? "gigantic" : "enormous")
          : (dsCount >= 2 ? "nano" : "tiny");
        if (DBUActor.SIZE_DATA[target]) {
          size = target;
          if (system.status) system.status.currentSize = size;
        }
      }
    }
    // Avatar Aura type: "Increase your Size Category to Gigantic" (auras.txt:78)
    // — raise-only, benefit (skipped with Infusion). Small Avatar disadvantage
    // reduces the gained Size by 1 per rank ("cannot reduce your Size Category"
    // — the raise-only guard covers that).
    {
      const avatarAura = this._getSelfBenefitAura(system);
      if (avatarAura?.type === "Avatar") {
        const order = DBUActor.SIZE_ORDER;
        let smallRanks = 0;
        for (const dis of (avatarAura.disadvantages || [])) {
          if (dis.name === "Small Avatar") smallRanks += (dis.ranks || 1);
        }
        const targetIdx = order.indexOf("gigantic") - smallRanks;
        if (targetIdx > order.indexOf(size)) {
          size = order[targetIdx];
          if (system.status) system.status.currentSize = size;
        }
      }
    }
    // Custom buff "Size Category" — shift size by N categories
    const sizeBuff = this._getBuffTotal(system, "Size Category");
    if (sizeBuff !== 0) {
      const order = DBUActor.SIZE_ORDER;
      const idx = order.indexOf(size);
      if (idx >= 0) {
        const newIdx = Math.max(0, Math.min(order.length - 1, idx + sizeBuff));
        size = order[newIdx];
        if (system.status) system.status.currentSize = size;
      }
    }
    const sizeData = DBUActor.SIZE_DATA[size] || DBUActor.SIZE_DATA.medium;

    const agTotal = system.attributes.ag?.totalScore ?? 0;
    const teTotal = system.attributes.te?.totalScore ?? 0;
    const inTotal = (system.attributes.in?.score ?? 0) + (system.attributes.in?.modifier ?? 0);
    const quarterInsight = Math.ceil(Math.max(1, inTotal) / 4);

    // --- Super Stacks ---
    // Rule: "For every multiple of 5 your Force Score exceeds your Agility Score by,
    // gain a Super Stack (max. 3). For each stack: -1(T) Strike/Dodge, +1(T) Soak,
    // +1d4(T) Wound (increasing dice category per stack after first)." (attributes.txt)
    const foScoreForStacks = system.attributes.fo?.score ?? 0;
    const agScoreForStacks = system.attributes.ag?.score ?? 0;
    let superStacks = Math.min(3, Math.max(0, Math.floor((foScoreForStacks - agScoreForStacks) / 5)));
    // Bulky transformation aspect: "Gain 1 Super Stack while in this Transformation" (own + gained)
    for (const trans of [...(system.transformations || []), ...(system._gainedActiveTransformations || [])]) {
      if (!trans.active) continue;
      const ignoreBulky = ignoresBulky093(system, trans);
      if (!ignoreBulky && transformationAspects(system, trans).includes("Bulky")) superStacks += 1;
    }
    // Custom buff Super Stacks
    superStacks += this._getBuffTotal(system, "Super Stacks");
    // Hefty Aura advantage: +1 Super Stack per rank while in the aura
    // (auras.txt — benefit, skipped with Infusion)
    {
      const heftyAura = this._getSelfBenefitAura(system);
      for (const adv of (heftyAura?.advantages || [])) {
        if (adv.name === "Hefty Aura") superStacks += (adv.ranks || 1);
      }
    }
    superStacks = Math.min(3, Math.max(0, superStacks));
    system.status.superStacks = superStacks;

    // Super Stack derived values
    const superStackSoak = superStacks * tier;
    const superStackStrikePenalty = superStacks * tier;
    const superStackDodgePenalty = superStacks * tier;
    // Talent halving flags (set by talents.mjs via _applyTransformationAspects)
    // Custom buff "No Super Stack Pen." — any positive value zeroes out SS strike/dodge penalty
    const noSSPen = this._getBuffTotal(system, "No Super Stack Pen.") > 0;
    if (noSSPen) {
      system.aptitudes.superStackStrikePenalty = 0;
      system.aptitudes.superStackDodgePenalty = 0;
    } else {
      if (system.aptitudes?.halveSuperStackStrikePenalty) {
        system.aptitudes.superStackStrikePenalty = Math.floor(superStackStrikePenalty / 2);
      } else {
        system.aptitudes.superStackStrikePenalty = superStackStrikePenalty;
      }
      if (system.aptitudes?.halveSuperStackDVPenalty) {
        system.aptitudes.superStackDodgePenalty = Math.floor(superStackDodgePenalty / 2);
      } else {
        system.aptitudes.superStackDodgePenalty = superStackDodgePenalty;
      }
    }
    // Custom buff "Power Burst S. Stacks" — bonus stacks consumed by Power Burst
    system.aptitudes.powerBurstSuperStackBonus = this._getBuffTotal(system, "Power Burst S. Stacks");
    // Custom buff "Super Stack Extra Dice" — flat additional dice for SS wound roll
    system.aptitudes.superStackExtraDice = this._getBuffTotal(system, "Super Stack Extra Dice");
    // Custom buff "Super Stack Dice Category" — bumps the SS dice category up (0 = unchanged, 1 = +1 cat, etc.)
    system.aptitudes.superStackDiceCategoryBonus = this._getBuffTotal(system, "Super Stack Dice Category");
    system.aptitudes.superStackSoak = superStackSoak;
    // Super Stack Extra Dice: 1d4(T) base, +1 category per stack after first
    // 1 stack=1d4, 2 stacks=1d6, 3 stacks=1d8 (scaled by tier).
    // Hefty Muscle talent L1: +1 Dice Category (gated on its effect toggle);
    // "Super Stack Dice Category" buffs stack on top (the aptitude was
    // previously computed but never consumed here — dead field revived).
    if (superStacks > 0) {
      const ssDieSizes = ["d4", "d6", "d8", "d10"];
      const heftyOn = (system._martialTalents ?? system.talents ?? []).includes("hefty_muscle")
        && system.effectTracking?.enabledPassives?.["talent_hefty_muscle_1"] !== false;
      const ssCatBonus = (system.aptitudes.superStackDiceCategoryBonus || 0) + (heftyOn ? 1 : 0);
      const ssDie = ssDieSizes[Math.max(0, Math.min(superStacks - 1 + ssCatBonus, 3))];
      system.aptitudes.superStackWoundDice = `${tier}${ssDie}`;
    } else {
      system.aptitudes.superStackWoundDice = "";
    }

    // --- Soak ---
    // Manual: "Your Soak Value is equal to your Tenacity Modifier" with minimum 1(T)
    // Formula: TE_Mod + (SizeMod × T) + AuraDR - (Broken × 2T) + SuperStackSoak

    // Aura DR. Infusion: benefits go to the ally (skip them for self via
    // _getSelfBenefitAura). Attribute reductions from the Stat Drain
    // disadvantage already flow in through TE/AG modifiers.
    let auraDR = 0;
    const aura = this._getSelfBenefitAura(system);
    const auraAny = this._getActiveAura(system);
    if (aura) {
      // Absorption advantage: +1(T) DR per rank (auras.txt:105)
      for (const adv of (aura.advantages || [])) {
        if (adv.name === "Absorption") auraDR += (adv.ranks || 1) * tier;
      }
    }

    // Broken stacks = condition stacks + Vulnerable Aura ranks ("you suffer a
    // number of Stacks of the Broken Combat Condition equal to the Ranks",
    // auras.txt — disadvantage, applies even with Infusion). Capped at the
    // condition's 3-stack maximum; stored for the damage-calc consumer.
    let brokenStacks = this._getConditionStacks(system, "broken") + (system._battleRegion?.temporaryBroken || 0);
    if (auraAny) {
      for (const dis of (auraAny.disadvantages || [])) {
        if (dis.name === "Vulnerable Aura") brokenStacks += (dis.ranks || 1);
      }
    }
    brokenStacks = Math.min(3, brokenStacks);
    if (system.status) system.status.effectiveBrokenStacks = brokenStacks;
    // In 0.9.3 Broken is resolved after other Soak reductions.
    const brokenPenalty = uses093(system) ? 0 : brokenStacks * 2 * tier;

    // Custom buff soak (unified: flat + bT×baseTier + T×tier)
    const customBuffSoak = this._getBuffTotal(system, "Soak")
      + this._getBuffTotal(system, "Soak (from Exceed Trait)");

    const godKiSoak = system.godKi?.soakBonus || 0;
    const fissionSoak = system.fusion?._fissionSoakBonus || 0;
    // "Double Base Soak" — each unit doubles the base portion (TE + size mod + auraDR)
    const doubleBaseBuff = this._getBuffTotal(system, "Double Base Soak");
    const rage = stateLevel(system, "raging");
    const basePortion = (rage >= 2 ? rage * tier : 0) + teTotal + (sizeData.soakMod * tier) + auraDR;
    const doubledPortion = basePortion * doubleBaseBuff;
    const baseSoak = basePortion + doubledPortion - brokenPenalty
      + this._getEquipmentSoakBonus() + godKiSoak + superStackSoak + customBuffSoak + fissionSoak
      + (racialBonuses.soak || 0) + (racialResources.soak || 0)
      + (hasHoldingForm(system,"connoisseur") && holdingState(system).revealed > 0 ? baseTier : 0);
    // Damage & Recovery sets the 0.9.3 minimum to 1(bT).
    system.status.rawSoak = baseSoak;  // Pre-minimum value for Broken extra damage check
    system.status.soak = Math.max(uses093(system) ? baseTier : tier, baseSoak);

    // --- Normal Speed ---
    // Formula: 2 + floor(AG total / 2) + SizeMod + AuraBonus
    let normalSpeed = Math.max(0, 2 + Math.floor(agTotal / 2) + sizeData.speedMod
      + (racialBonuses.normalSpeed || 0) + (system._accessoryBonuses093?.normalSpeed || 0));
    if (this._isConditionActive(system, "prone")) normalSpeed = Math.floor(normalSpeed / 2);

    // Aura Speed Bonus (benefit — skipped with Infusion)
    if (aura) {
      if (aura.type === "Sparking") {
        for (const adv of (aura.advantages || [])) {
          if (adv.name === "High Speed Aura") normalSpeed += (adv.ranks || 1) * tier;
        }
      }
    }
    // Heavy Aura penalty applies even with Infusion
    if (auraAny) {
      for (const dis of (auraAny.disadvantages || [])) {
        if (dis.name === "Heavy Aura") normalSpeed -= (dis.ranks || 1) * tier;
      }
    }

    const slowedStacks = this._getConditionStacks(system, "slowed");
    if (uses093(system)) normalSpeed = Math.floor(normalSpeed * (1 - slowedStacks / 4));
    else for (let i = 0; i < slowedStacks; i++) normalSpeed -= Math.floor(normalSpeed / 3);
    // Custom buffs: Normal Speed, Both Speeds, ±1/4, Halve
    normalSpeed += this._getBuffTotal(system, "Normal Speed");
    normalSpeed += this._getBuffTotal(system, "Both Speeds");
    const nsQuarterBuff = this._getBuffTotal(system, "Normal Speed ±1/4");
    const bsQuarterBuff = this._getBuffTotal(system, "Both Speeds ±1/4");
    if (nsQuarterBuff !== 0 || bsQuarterBuff !== 0) {
      const baseNs = normalSpeed;
      normalSpeed += (nsQuarterBuff + bsQuarterBuff) * Math.floor(baseNs / 4);
    }
    if (this._getBuffTotal(system, "Halve Normal Speed") > 0
        || this._getBuffTotal(system, "Halve Both Speeds") > 0) {
      normalSpeed = Math.floor(normalSpeed / 2);
    }
    system.status.normalSpeed = Math.max(0, normalSpeed);

    // --- Boosted Speed ---
    // Formula: 2 + AG total + SizeMod + AuraBonus
    const uniquePassives = uniqueCombatPassives093(this, system, tier);
    let boostedSpeed = Math.max(0, 2 + agTotal + sizeData.speedMod
      + (racialBonuses.boostedSpeed || 0) + (system._accessoryBonuses093?.boostedSpeed || 0) + uniquePassives.boostedSpeed);
    if (this._isConditionActive(system, "prone")) boostedSpeed = Math.floor(boostedSpeed / 2);

    // Aura Speed Bonus (Boosted; benefit skipped with Infusion, penalty kept)
    if (aura && aura.type === "Sparking") {
      for (const adv of (aura.advantages || [])) {
        if (adv.name === "High Speed Aura") boostedSpeed += (adv.ranks || 1) * tier;
      }
    }
    if (auraAny) {
      for (const dis of (auraAny.disadvantages || [])) {
        if (dis.name === "Heavy Aura") boostedSpeed -= (dis.ranks || 1) * tier;
      }
    }

    if (uses093(system)) boostedSpeed = Math.floor(boostedSpeed * (1 - slowedStacks / 4));
    else for (let i = 0; i < slowedStacks; i++) boostedSpeed -= Math.floor(boostedSpeed / 3);
    // Custom buffs: Boosted Speed, Both Speeds, ±1/4, Halve
    boostedSpeed += this._getBuffTotal(system, "Boosted Speed");
    boostedSpeed += this._getBuffTotal(system, "Both Speeds");
    const bsBoosterQuarter = this._getBuffTotal(system, "Boosted Speed ±1/4");
    const bsBothQuarter = this._getBuffTotal(system, "Both Speeds ±1/4");
    if (bsBoosterQuarter !== 0 || bsBothQuarter !== 0) {
      const baseBs = boostedSpeed;
      boostedSpeed += (bsBoosterQuarter + bsBothQuarter) * Math.floor(baseBs / 4);
    }
    if (this._getBuffTotal(system, "Halve Boosted Speed") > 0
        || this._getBuffTotal(system, "Halve Both Speeds") > 0) {
      boostedSpeed = Math.floor(boostedSpeed / 2);
    }
    system.status.boostedSpeed = Math.max(0, boostedSpeed);

    // Lightning Initiative L1: +1(T) Speed while Initiative Advantage
    if ((system._martialTalents ?? system.talents ?? []).includes("lightning_initiative") && system._hasInitiativeAdvantage) {
      system.status.normalSpeed += tier;
      system.status.boostedSpeed += tier;
    }

    // --- Melee Reach ---
    let rangeBonus = 0;
    if (aura) {
      for (const adv of (aura.advantages || [])) {
        if (adv.name === "Range Extension") rangeBonus += (adv.ranks || 1);
      }
    }
    const meleeExtra = sizeData.meleeExtra + rangeBonus;
    system.status.meleeReach = meleeExtra > 0 ? `1+${meleeExtra} sq.` : "1 sq.";

    // --- Long Range ---
    const sizeOrder = DBUActor.SIZE_ORDER;
    const sizeIndex = sizeOrder.indexOf(size);
    const largeIndex = sizeOrder.indexOf("large");
    const sizesAboveLarge = Math.max(0, sizeIndex - largeIndex);
    // Rule: "For every Size Category after Large, increase the distance until an Opponent
    // is at Long Range ... by 1" (size.txt)
    // Custom buff "Long Range Distance" — adds extra squares to the threshold
    const longRangeBuff = this._getBuffTotal(system, "Long Range Distance");
    const longRangeNum = 9 + sizesAboveLarge * (uses093(system) ? 2 : 1) + longRangeBuff;
    system.status.longRangeNumeric = longRangeNum;
    system.status.longRange = `${longRangeNum}+ sq.`;

    // --- Squares Occupied ---
    system.status.squaresOccupied = sizeData.squares;

    // --- Size Skill Modifiers (relative to Medium) ---
    const mediumIndex = sizeOrder.indexOf("medium");
    const sizeDiffFromMedium = sizeIndex - mediumIndex;
    system.status.sizeStealthMod = -sizeDiffFromMedium;       // below medium = +, above = -
    system.status.sizeIntimidationMod = sizeDiffFromMedium;    // above medium = +, below = -

    // --- Defense Value ---
    // Formula: AG totalScore + SizeMod(T) + AuraPenalties
    // Note: Sparking adds +1(T) to Strike, NOT to DV (per official sheet)
    // Heavy Aura is a DISADVANTAGE — it applies even with Infusion (auraAny)
    let auraDefense = 0;
    if (auraAny) {
      for (const dis of (auraAny.disadvantages || [])) {
        if (dis.name === "Heavy Aura") auraDefense -= (dis.ranks || 1) * tier;
      }
    }

    const customBuffDefense = this._getBuffTotal(system, "Defense Value");
    const defenseSize = racialBonuses.giantGeneDefenseSize && sizeIndex > largeIndex ? DBUActor.SIZE_DATA.large : sizeData;
    let defenseValue = agTotal + (defenseSize.defenseMod * tier) + auraDefense + this._getEquipmentDefenseBonus() + customBuffDefense
      - (racialResources.defensePenalty || 0) + (racialBonuses.defense || 0) + (racialBonuses.defenseQuarterInsight || 0) * quarterInsight;
    // Raging state: "Reduce your Defense Value by 1(T)" (states.txt)
    defenseValue += talentPassiveBonus093(system, "defenseValue");
    if (!uses093(system) && system.combatStates?.raging) defenseValue -= tier;
    // Guard Down condition: reduce Defense Value by 2(T)
    if (this._isConditionActive(system, "guardDown")) defenseValue -= 2 * tier;
    if (this._isConditionActive(system, "prone")) defenseValue = Math.floor(defenseValue / 2);
    system.aptitudes.defenseValue = Math.max(0, defenseValue);

    // --- Haste ---
    // Rule: "Add 1/2 of your Agility Modifier to Strike Rolls" (attributes.txt)
    // DBU "Attribute Modifier" = totalScore (score + bonuses)
    system.aptitudes.haste = Math.floor(agTotal / 2)
      + this._getBuffTotal(system, "Haste");
    // Prone: "Reduce your Speed, Defense Value and Haste by 1/2" (damage-conditions.txt)
    if (this._isConditionActive(system, "prone")) {
      system.aptitudes.haste = Math.floor(system.aptitudes.haste / 2);
    }

    // --- Awareness ---
    // Rule: "Add your Insight Modifier to Strike Rolls" (attributes.txt)
    system.aptitudes.awareness = inTotal
      + this._getBuffTotal(system, "Awareness");

    // --- Initiative ---
    // Rule: "Add 1/2 of your Agility Score to your Initiative Check" (attributes.txt)
    system.aptitudes.initiative = Math.floor((system.attributes.ag?.score ?? 0) / 2)
      + this._getBuffTotal(system, "Initiative") + uniquePassives.initiative;

    // Initiative Value (separate bonus for Initiative Advantage determination only,
    // NOT added to the d10 roll — from transformations like SSJ, Golden Power, etc.)
    // Derived-only field, populated by alternate-forms/legendary-forms/manifested-powers.
    system.aptitudes.initiativeValue = (racialBonuses.initiativeQuarterInsight || 0) * quarterInsight;

    // Initiative Roll Bonus (bonuses to the d10 roll, e.g. Improved Initiative +2bT)
    // Derived-only field (not in TypeDataModel schema), populated by talents.mjs
    system.aptitudes.initiativeRollBonus = system.aptitudes.initiativeRollBonus ?? 0;

    // Alert Reroll flag (Alert L1: roll 2d10kh instead of 1d10)
    // Derived-only field (not in TypeDataModel schema), populated by talents.mjs
    system.aptitudes.alertReroll = system.aptitudes.alertReroll ?? false;

    // --- Stress Bonus ---
    // Rules (transformation-rules.txt:35-38): "The sum of your Power Level and
    // Determination is known as your Stress Bonus." The flat +1 from the
    // "1d10+1" roll is added at ROLL TIME (all stress-test handlers roll
    // `1d10 + 1 + stressBonus`), NOT baked in here — otherwise it double-counts.
    // Determination (attributes.txt:154): PE 4+ → +1, doubled to +2 at PE 8+
    // (capped — it does NOT keep scaling past 8).
    const peScore = system.attributes.pe?.score ?? 0;
    const determination = peScore >= 8 ? 2 : (peScore >= 4 ? 1 : 0);
    const ml = martialLevel(system);
    system.aptitudes.stressBonus = (system.level || 1) + determination - (ml === 1 || ml === 2 ? 1 : 0)
      + (system.downtime?.gains?.stressBonus || 0)
      - (system.thresholds?.stressPenalty || 0)
      // Unification: "+1 Stress Test Dice Score" per Secondary Character
      + DBUActor.getUnificationSecondaries(system).length;

    // Gifted Student starts at SC 4 and doubles at SC 8. In 0.9.3 the base check bonus is +1.
    const scScoreGS = system.attributes.sc?.score ?? 0;
    const giftedStudentCheckBonus = uses093(system) ? 1 : 2;
    if (scScoreGS >= 8) {
      system.aptitudes.giftedStudentSkillBonus = 2 * giftedStudentCheckBonus;
      system.aptitudes.giftedStudentTPPerSI = 6;
    } else if (scScoreGS >= 4) {
      system.aptitudes.giftedStudentSkillBonus = giftedStudentCheckBonus;
      system.aptitudes.giftedStudentTPPerSI = 3;
    } else {
      system.aptitudes.giftedStudentSkillBonus = 0;
      system.aptitudes.giftedStudentTPPerSI = 0;
    }

    // --- Combat Expertise (talent) ---
    // "Reduce your Awareness or Defense Value by up to 2(bT) to increase the other.
    //  You cannot reduce an Aptitude to any value less than 2(bT)." (talents.txt)
    const bT = system.baseTier || 1;
    const talents = system._martialTalents ?? system.talents ?? [];
    if (talents.includes("combat_expertise")) {
      let ceShift = system.combatStates?.combatExpertiseShift ?? 0;
      const ceMax = 2 * bT;
      ceShift = Math.max(-ceMax, Math.min(ceMax, ceShift));
      // Positive = +Awareness/-DV, Negative = +DV/-Awareness
      if (ceShift > 0) ceShift = Math.min(ceShift, Math.max(0, system.aptitudes.defenseValue - 2 * bT));
      if (ceShift < 0) ceShift = Math.max(ceShift, -Math.max(0, system.aptitudes.awareness - 2 * bT));
      system.aptitudes.awareness += ceShift;
      system.aptitudes.defenseValue -= ceShift;
      // Aggressive Style: "If you reduce DV by at least 1(bT), +1(bT) Awareness" (talents.txt)
      if (ceShift >= bT && talents.includes("aggressive_style")) {
        system.aptitudes.awareness += bT;
      }
      // Defensive Style: "If you reduce Awareness by at least 1(bT), +1(bT) DV" (talents.txt)
      if (ceShift <= -bT && talents.includes("defensive_style")) {
        system.aptitudes.defenseValue += bT;
      }
      system.aptitudes.combatExpertiseApplied = ceShift;
    } else {
      system.aptitudes.combatExpertiseApplied = 0;
    }

    // --- Balanced Defender (talent) ---
    // "Reduce your DV or Soak by up to 2(bT), increase the other by equal amount.
    //  You cannot reduce either Aptitude to 0." (talents.txt)
    if (talents.includes("balanced_defender")) {
      let bdShift = system.combatStates?.balancedDefenderShift ?? 0;
      const bdMax = 2 * bT;
      bdShift = Math.max(-bdMax, Math.min(bdMax, bdShift));
      // Positive = +Soak/-DV, Negative = +DV/-Soak
      if (bdShift > 0) bdShift = Math.min(bdShift, Math.max(0, system.aptitudes.defenseValue - 1));
      if (bdShift < 0) bdShift = Math.max(bdShift, -Math.max(0, system.status.soak - 1));
      system.status.soak += bdShift;
      system.aptitudes.defenseValue -= bdShift;
      system.aptitudes.balancedDefenderApplied = bdShift;
      // Passive (AG=TE → +1T DV & Soak) is applied in talents.mjs to avoid double application
    } else {
      system.aptitudes.balancedDefenderApplied = 0;
    }

    // --- Generate derived buffs from talents, states, and maneuvers ---
    // Converts hardcoded talent/state bonuses into unified buff entries so
    // _getBuffTotal("Strike"/"Dodge"/"Wound") aggregates everything.
    this._generateDerivedBuffs(system);

    // Martial Focus — Honed Skill Turtle: +2(T) Soak per Health Threshold below
    // (doubled while Martial Mastery is also active).
    if (system._mfStyle === "Turtle Style" && (system.thresholds?.crossedCount || 0) > 0) {
      const mmActiveT = (system.transformations || []).some(t => t?.active && t?.catalogKey === "martial_mastery");
      system.status.soak += 2 * tier * system.thresholds.crossedCount * (mmActiveT ? 2 : 1);
    }

    // --- Active temp effects on passive stats (activable automation engine) ---
    for (const fx of (system.combatTabState?.activeTempEffects || [])) {
      if (!fx?.amount) continue;
      if (fx.stat === "soak") system.status.soak = (system.status.soak || 0) + fx.amount;
      else if (fx.stat === "defense") system.aptitudes.defenseValue = (system.aptitudes.defenseValue || 0) + fx.amount;
    }

    // --- Aggregate combat roll buff totals (custom + derived) ---
    // Single pre-computed total per combat roll type for the sheet to consume.
    // Fission combat roll penalty (-2 if base ToP is 1)
    const fissionCRPenalty = system.fusion?._fissionCombatRollPenalty || 0;
    // Health Threshold Penalties: -1(bT) per failed Steadfast Check (doubled if Poisoned)
    const thresholdCRPenalty = system.thresholds?.penalties || 0;
    // "Combat Rolls" buff applies to all three (Strike, Dodge, Wound).
    // "Strike (All)" / "Wound (All)" are the catalog dropdown's names for the
    // plain Strike/Wound buffs — accept both (the (All) forms did nothing).
    const combatRollsBuff = this._getBuffTotal(system, "Combat Rolls") + supportBonus093(this)
      + (hasHoldingForm(system,"base") && !holdingBackStacks(system) ? tier : 0)
      + (hasHoldingForm(system,"enthusiast") && !holdingBackStacks(system)
        && system.lifePoints.value <= Math.floor(system.lifePoints.max / 4) ? tier : 0)
      - (uses093(system) && effectiveHoldingCount(system) >= baseTier ? baseTier : 0);
    if (rapidMovement093(system)) system.aptitudes.rapidMovementBonus = tier;
    else system.aptitudes.rapidMovementBonus = 0;
    system.aptitudes.strikeBuffTotal = this._getBuffTotal(system, "Strike") + system.aptitudes.rapidMovementBonus + combatRollsBuff - fissionCRPenalty - thresholdCRPenalty + (racialBonuses.strike || 0);
    system.aptitudes.dodgeBuffTotal = this._getBuffTotal(system, "Dodge") + combatRollsBuff - fissionCRPenalty - thresholdCRPenalty + (racialBonuses.dodge || 0);
    system.aptitudes.woundBuffTotal = this._getBuffTotal(system, "Wound") + combatRollsBuff - fissionCRPenalty - thresholdCRPenalty
      + (system.fusion?._fissionWoundBonus || 0) + (racialBonuses.wound || 0);
    // "No Strike/Dodge/Wound Penalties" — cancel penalty subtractions for that roll type
    if (this._getBuffTotal(system, "No Strike Penalties") > 0) {
      system.aptitudes.strikeBuffTotal += fissionCRPenalty + thresholdCRPenalty + (system.aptitudes.superStackStrikePenalty || 0);
    }
    if (this._getBuffTotal(system, "No Dodge Penalties") > 0) {
      system.aptitudes.dodgeBuffTotal += fissionCRPenalty + thresholdCRPenalty + (system.aptitudes.superStackDodgePenalty || 0);
    }
    if (this._getBuffTotal(system, "No Wound Penalties") > 0) {
      system.aptitudes.woundBuffTotal += fissionCRPenalty + thresholdCRPenalty;
    }
    // Hype / Analysis Maneuver bonuses (stored for downstream display + roll)
    system.aptitudes.hypeBonus = this._getBuffTotal(system, "Hype Maneuver");
    system.aptitudes.analysisInvestigation = this._getBuffTotal(system, "Analysis Maneuver (Investigation)");
    system.aptitudes.analysisIntuition = this._getBuffTotal(system, "Analysis Maneuver (Intuition)");

    // Damage-type-specific Strike/Wound variants (applied at roll time based on attack type)
    system.aptitudes.strikePhysical = this._getBuffTotal(system, "Strike (Physical)") + (racialBonuses.strikePhysical || 0);
    system.aptitudes.strikeEnergy = this._getBuffTotal(system, "Strike (Energy)");
    system.aptitudes.strikeMagic = this._getBuffTotal(system, "Strike (Magic)");
    system.aptitudes.woundPhysical = this._getBuffTotal(system, "Wound (Physical)") + (racialBonuses.limbWound || 0);
    if (uses093(system)) system._cyberParryStrike = racialBonuses.limbParry || 0;
    system.aptitudes.woundEnergy = this._getBuffTotal(system, "Wound (Energy)");
    system.aptitudes.woundMagic = this._getBuffTotal(system, "Wound (Magic)");

    // Aura skill effects (auras.txt): Distracting Aura −1 Skill Dice per rank
    // (disadvantage — applies even with Infusion); Sensory Refinement +1 to
    // Insight-attribute Skill Checks per rank (benefit — Infusion-gated).
    {
      const sbAura = this._getSelfBenefitAura(system);
      const anyAura = this._getActiveAura(system);
      let distracting = 0, sensory = 0;
      if (anyAura) {
        for (const dis of (anyAura.disadvantages || [])) {
          if (dis.name === "Distracting Aura") distracting += (dis.ranks || 1);
        }
      }
      if (sbAura) {
        for (const adv of (sbAura.advantages || [])) {
          if (adv.name === "Sensory Refinement") sensory += (adv.ranks || 1);
        }
      }
      system.aptitudes.auraSkillPenalty = distracting;
      system.aptitudes.auraInSkillBonus = sensory;
    }
    // Critical Target adjustments (subtract from CT threshold to widen crit range; default CT is 6)
    system.aptitudes.strikeCTBonus = this._getBuffTotal(system, "Strike CT (All)") + (racialBonuses.strikeCT || 0);
    system.aptitudes.strikeCTPhysical = this._getBuffTotal(system, "Strike CT (Physical)");
    system.aptitudes.strikeCTEnergy = this._getBuffTotal(system, "Strike CT (Energy)");
    system.aptitudes.strikeCTMagic = this._getBuffTotal(system, "Strike CT (Magic)");
    system.aptitudes.dodgeCTBonus = this._getBuffTotal(system, "Dodge CT") + (racialBonuses.dodgeCT || 0);
    system.aptitudes.intimidationRacialBonus093 = racialBonuses.intimidation || 0;
    system.aptitudes.woundCTBonus = this._getBuffTotal(system, "Wound CT (All)") + (racialBonuses.woundCT || 0);
    system.aptitudes.woundCTPhysical = this._getBuffTotal(system, "Wound CT (Physical)");
    system.aptitudes.woundCTEnergy = this._getBuffTotal(system, "Wound CT (Energy)");
    system.aptitudes.woundCTMagic = this._getBuffTotal(system, "Wound CT (Magic)");

    // --- Equipment Derived ---
    system.equipment = system.equipment || {};
    system.equipment.dr = this._getEquipmentDR() + (system._accessoryBonuses093?.damageReduction || 0);
    system.equipment.combatPenalty = this._getEquipmentCombatPenalty();
    system.equipment.layerPenalty = this._calcLayerPenalty();

    // --- Comprehensive Damage Reduction ---
    // Aggregates: equipment DR + racial/talent DR + God Ki DR + custom buff DR + transformation DR
    let totalDR = system.equipment.dr || 0;
    // Racial/talent automations that wrote to status.dr (e.g., Saiyan Inherited Resolve).
    totalDR += system.status.dr || 0;
    // Talent totals.dr (e.g., Superhuman Physique).
    totalDR += system.talentBonuses?.totals?.dr || 0;
    // God Ki: "+2(T) Damage Reduction against Attacking Maneuvers" (god-ki.txt)
    const godKiActive = system.godKi?.active;
    if (godKiActive && !uses093(system)) totalDR += 2 * tier;
    // Custom buff "Damage Reduction" (unified: flat + bT×baseTier + T×tier)
    totalDR += this._getBuffTotal(system, "Damage Reduction");
    // Transformation DR aspects (aspects are strings like "Damage Reduction (LV2)") — own + gained
    for (const trans of [...(system.transformations || []), ...(system._gainedActiveTransformations || [])]) {
      if (!trans.active || !trans.aspects) continue;
      for (const asp of trans.aspects) {
        if (typeof asp !== "string") continue;
        const drMatch = asp.trim().match(/^Damage Reduction(?:\s*\(LV(\d+)\))?$/i);
        if (drMatch) {
          const ranks = drMatch[1] ? parseInt(drMatch[1]) : 1;
          totalDR += ranks * tier;
        }
      }
    }
    system.status.damageReduction = Math.max(0, totalDR);

    // --- Size Combat Rules (pre-calculated values) ---
    // bT already declared above for Combat Expertise section
    const sizeCombatRules = [];

    // Gigantic Grip (Large+): +1(T) per size cat larger, max 3(T). 3+ larger = no Guard Down
    if (uses093(system) || sizeIndex >= largeIndex) {
      sizeCombatRules.push({
        id: "gigantic_grip", name: "Gigantic Grip",
        text: `+${tier} Grapple per Size Category larger (max +${3 * tier}). If 3+ larger: no Guard Down.`
      });
    }

    // Giant Strike (Gigantic/Colossal)
    if (size === "gigantic") {
      sizeCombatRules.push({
        id: "giant_strike", name: "Giant Strike",
        text: `Attacking Maneuvers without AoE gain Minor Sphere AoE (not vs Gigantic+ targets).`
      });
    } else if (size === "colossal") {
      sizeCombatRules.push({
        id: "giant_strike", name: "Giant Strike",
        text: `Attacking Maneuvers without AoE gain Standard Sphere AoE (not vs Gigantic+ targets).`
      });
    }

    // Giant Magnitude (Enormous+)
    const catsAfterLarge = Math.max(0, sizeIndex - largeIndex);
    if (catsAfterLarge > 0) {
      sizeCombatRules.push({
        id: "giant_magnitude", name: "Giant Magnitude",
        text: `+${catsAfterLarge} AoE Magnitude on all AoE Attacking Maneuvers.`
      });
    }

    // Expanding Blow (Enormous+)
    if (sizeIndex >= sizeOrder.indexOf("enormous")) {
      sizeCombatRules.push({
        id: "expanding_blow", name: "Expanding Blow",
        text: `Sphere AoE targeting your own square expands from all ${sizeData.squares} squares you occupy.`
      });
    }

    // Punching Down (any, vs 2+ smaller)
    sizeCombatRules.push({
      id: "punching_down", name: "Punching Down",
      text: `+${tier}d6 damage on a hit against a target at least 2 Size Categories smaller.`
    });

    // Punching Up (any, vs 2+ larger)
    sizeCombatRules.push({
      id: "punching_up", name: "Punching Up",
      text: `No Called Shot penalty. +${tier} Wound Roll per Size Category target is larger (when 2+ larger).`
    });

    // Size and Movement (any)
    sizeCombatRules.push({
      id: "size_movement", name: "Size & Movement",
      text: `Forced movement: +${bT}/−${bT} per Size Category difference (max ±${3 * bT}).`
    });

    // Slip Through (any, vs ally 2+ larger)
    sizeCombatRules.push({
      id: "slip_through", name: "Slip Through",
      text: `May share a square with an ally at least 2 categories larger. Growing there must preserve this difference.`
    });

    // Tiny Target (any, vs opponent 2+ larger)
    sizeCombatRules.push({
      id: "tiny_target", name: "Tiny Target",
      text: `Rapid Movement near opponents 2+ larger: Skill Clash (Acrobatics/Stealth vs Perception) → Hidden.`
    });

    system.sizeCombatRules = sizeCombatRules;
  }

  // =============================================================
  // Transformation Aspect Automation
  // =============================================================

  /**
   * Parse an aspect level from strings like "LV2", "LV 3", "Level 1",
   * "LVG" (Grade-based), "LV*" (variable). Returns a number or null.
   */
  static _parseAspectLevel(aspectStr, grade) {
    // Match "LV 2", "LV2", "Level 3"
    const fixedMatch = aspectStr.match(/(?:LV|Level)\s*(\d+)/i);
    if (fixedMatch) return parseInt(fixedMatch[1]);
    // Match "LVG" — level equals the Grade
    if (/LVG/i.test(aspectStr) && grade > 0) return grade;
    // Match "Level G" — level equals the Grade
    if (/Level\s+G/i.test(aspectStr) && grade > 0) return grade;
    // LV* = variable, cannot auto-resolve
    return null;
  }

  /**
   * Evaluate a mastery conditional's condition against the current system state.
   */
  static _evaluateMasteryCondition(condition, system) {
    if (!condition) return true;
    if (condition.always) return true;
    if (condition.state) return system.combatStates?.[condition.state] === true;
    if (condition.notState) return system.combatStates?.[condition.notState] !== true;
    if (condition.threshold) {
      const order = ["healthy", "bruised", "injured", "critical"];
      const currentIdx = order.indexOf(system.status?.healthStatus ?? "healthy");
      const targetIdx = order.indexOf(condition.threshold);
      return currentIdx >= targetIdx;
    }
    if (condition.aboveThreshold) {
      const order = ["healthy", "bruised", "injured", "critical"];
      const currentIdx = order.indexOf(system.status?.healthStatus ?? "healthy");
      const targetIdx = order.indexOf(condition.aboveThreshold);
      return currentIdx < targetIdx;
    }
    return false;
  }

  /**
   * Apply attribute bonuses from One-Sided Fusion (Absorption / Possession).
   * Called immediately after _calculateAttributeModifiers.
   *
   * Absorption: +ceil(highestSuppressedScore / 4) per attribute.
   *   Multiple absorbed: take highest score per-attr across all absorbed.
   * Possession: set modifiers to Host's scores, then +ceil(OWN scores / 4).
   *
   * Rules: one-sided-fusions.txt lines 9, 36, 55
   */
  _applyOneSidedFusionBonuses(system, tier, baseTier) {
    const fusion = system.fusion;
    if (!fusion?.isFusion) return;
    const fusionType = fusion.type;
    if (fusionType !== "one-sided-absorption" && fusionType !== "one-sided-possession") return;

    const attrKeys = ["ag", "fo", "te", "sc", "in", "ma", "pe"];
    const suppIds = fusion.suppressedCharacterIds || [];
    if (suppIds.length === 0) return;

    // Derived storage for display
    fusion._appliedAttrBonuses = {};
    fusion._possessionRace = null;
    fusion._possessionSize = null;

    if (fusionType === "one-sided-absorption") {
      // ---- ABSORPTION ----
      // "Select the highest Attribute Scores from the various Absorbed Characters"
      // "Increase your Attribute Modifiers by 1/4 (rounded up) of those scores"
      const highestScores = Object.fromEntries(attrKeys.map(k => [k, 0]));

      for (const suppId of suppIds) {
        const suppActor = game.actors?.get(suppId);
        if (!suppActor) continue;
        const suppSys = suppActor.system || {};
        for (const key of attrKeys) {
          // Rules: "1/4 of the Attribute Scores of the Suppressed Character"
          // DBU "Attribute Score" = raw attr.score (not totalScore which includes modifiers)
          const score = suppSys.attributes?.[key]?.score ?? 0;
          if (score > highestScores[key]) highestScores[key] = score;
        }
      }

      // Insatiable (Favored Snack Lv2): "double the increase to your Attribute Modifiers
      // from that Absorbed Character" — multiply absorption bonus by 2.
      const hasInsatiable = (system.transformations || []).some(
        t => t.active && t.catalogKey === "insatiable"
      );
      const absorbMult = hasInsatiable ? 2 : 1;

      for (const key of attrKeys) {
        const bonus = Math.ceil(highestScores[key] / 4) * absorbMult;
        fusion._appliedAttrBonuses[key] = bonus;
        const attr = system.attributes[key];
        if (attr) {
          attr.modifier += bonus;
          attr.totalScore += bonus;
        }
      }

      // Absorption: non-qualifying or already-owned transformations → +1(T) FO/MA each
      // Uses catalog racialRequirement for proper checking
      const ownRace = system.race || "";
      const transCatalog = CONFIG.DBU?.transformationsCatalog || {};
      const absRaceMap = {
        saiyan: "saiyan", earthling: "earthling", namekian: "namekian",
        android: "android", bioAndroid: "bio-android", majin: "majin",
        arcosian: "arcosian", shinjin: "shinjin", cerealian: "cerealian",
        neoTuffle: "neo-tuffle", nekoMajin: "neko majin",
        shadowDragon: "shadow dragon", undead: "undead"
      };
      const normalizedOwn = (absRaceMap[ownRace] || ownRace).toLowerCase();

      const ownTransKeys = new Set();
      for (const t of (system.transformations || [])) {
        if (t.catalogKey) ownTransKeys.add(t.catalogKey);
        else if (t.name) ownTransKeys.add(t.name.toLowerCase());
      }
      const seenKeys = new Set();
      let nonQualifyingCount = 0;

      for (const suppId of suppIds) {
        const suppActor = game.actors?.get(suppId);
        if (!suppActor) continue;
        for (const st of (suppActor.system?.transformations || [])) {
          const dedupKey = st.catalogKey || (st.name || "").toLowerCase();
          if (!dedupKey || seenKeys.has(dedupKey)) continue;
          seenKeys.add(dedupKey);

          const alreadyOwned = ownTransKeys.has(dedupKey);
          let raciallyEligible = true;
          if (st.catalogKey && transCatalog[st.catalogKey]) {
            const req = (transCatalog[st.catalogKey].racialRequirement || "").trim();
            if (req && req !== "Any" && req !== "Any Race") {
              const exceptMatch = req.match(/^Any\s*\(except\s+(.+)\)$/i);
              if (exceptMatch) {
                const excluded = exceptMatch[1].trim().toLowerCase().replace(/s$/, "");
                raciallyEligible = normalizedOwn !== excluded && normalizedOwn !== excluded.replace(/-/g, " ");
              } else {
                const target = req.toLowerCase().replace(/s$/, "");
                raciallyEligible = normalizedOwn === target || normalizedOwn === target.replace(/-/g, " ");
              }
            }
          }
          if (!raciallyEligible || alreadyOwned) nonQualifyingCount++;
        }
      }

      if (nonQualifyingCount > 0) {
        const nonQualifyingBonus = nonQualifyingCount * tier;
        fusion._absorptionNonQualifyingBonus = nonQualifyingBonus;
        fusion._absorptionNonQualifyingCount = nonQualifyingCount;
        for (const key of ["fo", "ma"]) {
          const attr = system.attributes[key];
          if (attr) {
            attr.modifier += nonQualifyingBonus;
            attr.totalScore = attr.score + attr.modifier;
          }
        }
      }

      // Absorption: Shared Mutation MP — if both dominant and suppressed have Mutation,
      // dominant gains suppressed's Mutation Trait (rules line 38)
      const mutSourceId = fusion.chosenMutationSourceId || "";
      const dominantHasMutation = (system.transformations || []).some(t => t.catalogKey === "mutation");
      if (mutSourceId && dominantHasMutation && suppIds.includes(mutSourceId)) {
        const mutSuppActor = game.actors?.get(mutSourceId);
        if (mutSuppActor) {
          const mutSuppTrans = mutSuppActor.system?.transformations || [];
          const mutSuppIdx = mutSuppTrans.findIndex(t => t.catalogKey === "mutation");
          if (mutSuppIdx >= 0) {
            const mutSuppOptions = mutSuppActor.system?.transformationOptionSelections?.[String(mutSuppIdx)] || {};
            fusion._gainedMutationTraitName = Object.values(mutSuppOptions).find(v => typeof v === "string" && v !== "") || "";
            fusion._gainedMutationSourceName = mutSuppActor.name;
          }
        }
      }

    } else if (fusionType === "one-sided-possession") {
      // ---- POSSESSION ----
      // "Set your Attribute Modifiers to the Host Character's Attribute Scores
      //  and then increase your Attribute Modifiers by 1/4 of your Attribute Scores instead."
      const hostId = suppIds[0];
      const hostActor = game.actors?.get(hostId);
      if (!hostActor) return;
      const hostSys = hostActor.system || {};

      // Store own scores before overwrite (base score from TypeDataModel)
      const ownScores = {};
      for (const key of attrKeys) {
        ownScores[key] = system.attributes[key]?.score ?? 0;
      }

      // Race swap: "You are also treated as the Race of your Host Character"
      fusion._possessionRace = hostSys.race || null;

      // Size swap: "Your Size Category becomes equal to that of the Host Character"
      fusion._possessionSize = hostSys.baseSize || hostSys.status?.currentSize || null;
      if (fusion._possessionSize && system.status) {
        system.status.currentSize = fusion._possessionSize;
      }

      // Host LP tracking for damage sharing
      if (fusion.hostCurrentLP == null) {
        fusion._hostMaxLP = hostSys.lifePoints?.max ?? 0;
        fusion._hostCurrentLP = hostSys.lifePoints?.value ?? fusion._hostMaxLP;
      } else {
        fusion._hostMaxLP = hostSys.lifePoints?.max ?? 0;
        fusion._hostCurrentLP = fusion.hostCurrentLP;
      }

      // Neo-Tuffle Parasite: lose Liquid Form, gain chosen host trait (one-sided-fusions.txt line 60)
      const liquidFormId = "0dda96aa0a5a229f";
      const traits = system.racialTraits || [];
      if (traits.includes(liquidFormId)) {
        system.racialTraits = traits.filter(id => id !== liquidFormId);
        const hostTraitId = fusion.parasiteHostTraitId;
        if (hostTraitId && !system.racialTraits.includes(hostTraitId)) {
          system.racialTraits.push(hostTraitId);
        }
        // Ensure Neo-Tuffle automation still runs alongside host race
        fusion._possessorOriginalRace = "neoTuffle";
      }

      // Possession full replacement only applies to AG/FO/TE/MA (rules line 55).
      // SC/IN/PE get standard One-Sided Fusion bonus: +ceil(hostScore/4).
      const possessionFullAttrs = new Set(["ag", "fo", "te", "ma"]);

      for (const key of attrKeys) {
        // Rules: "set your Attribute Modifiers to the Host Character's Attribute Scores"
        // DBU "Attribute Score" = raw attr.score (not totalScore which includes modifiers)
        const hostScore = hostSys.attributes?.[key]?.score ?? 0;
        const attr = system.attributes[key];
        if (!attr) continue;

        if (possessionFullAttrs.has(key)) {
          // AG/FO/TE/MA: Host body replaces possessor's base score.
          // "set your Attribute Modifiers to the Host's Attribute Scores, then +ceil(ownScore/4)"
          // Existing modifier has transformation/aura/buff bonuses — add them on top.
          const existingModifier = attr.modifier; // from _calculateAttributeModifiers
          const ownBonus = Math.ceil(ownScores[key] / 4);
          fusion._appliedAttrBonuses[key] = { hostScore, ownBonus, total: hostScore + ownBonus, mode: "possession" };
          attr.score = hostScore; // Host body replaces possessor's base score
          attr.modifier = ownBonus + existingModifier;
          attr.totalScore = attr.score + attr.modifier;
        } else {
          // SC/IN/PE: standard +ceil(hostScore/4) bonus
          const bonus = Math.ceil(hostScore / 4);
          fusion._appliedAttrBonuses[key] = bonus;
          attr.modifier += bonus;
          attr.totalScore += bonus;
        }
      }

      // Possession: Primary Racial Trait exchange (rules line 56)
      // Stash pre-exchange traits so getData() can build the "Give" dropdown correctly
      fusion._originalRacialTraits = [...(system.racialTraits || [])];
      const traitExchange = fusion.possessionTraitExchange || {};
      if (traitExchange.givenTraitId && traitExchange.takenTraitId) {
        const idx = system.racialTraits.indexOf(traitExchange.givenTraitId);
        if (idx >= 0) system.racialTraits.splice(idx, 1);
        if (!system.racialTraits.includes(traitExchange.takenTraitId)) {
          system.racialTraits.push(traitExchange.takenTraitId);
        }
      }
    }

    // Both Absorption and Possession: gain 1 secondary racial trait per suppressed character
    // (skip if Pursuit of Perfection without Insatiable — only attribute mods allowed)
    if (!this._blockGainedAbilities(system)) {
      const chosenTraits = fusion.absorptionChosenTraits || {};
      for (const suppId of suppIds) {
        const traitId = chosenTraits[suppId];
        if (traitId && !system.racialTraits.includes(traitId)) {
          system.racialTraits.push(traitId);
        }
      }
    }
  }

  /**
   * Apply bonuses for Regular Fusion (Character Combination) and Fission.
   * Handles: composite race RLM/saves, +1(bT) boost attrs, Same Race bonuses,
   * Lasting missing-trait bonus, PL>30 overflow, Fission ToP/soak/wound.
   * Called after _applyOneSidedFusionBonuses, before proficientSave and resources.
   */
  _applyRegularFusionBonuses(system, tier, baseTier) {
    const fusion = system.fusion;
    if (!fusion?.isFusion) return;
    if (fusion.type !== "regular" && fusion.type !== "fission") return;

    const fusedIds = fusion.fusedCharacterIds || [];
    const actors = fusedIds.map(id => game.actors?.get(id)).filter(Boolean);
    const method = (CONFIG.DBU?.fusionMethods || {})[fusion.method];
    const isTemporary = method?.fusionType === "temporary";
    const isLasting = method?.fusionType === "lasting";

    // --- A4/A5/A6: Fusion RLM and proficient saves from composite races ---
    if (actors.length > 0 && fusion.type === "regular") {
      const races = actors.map(a => a.system?.race).filter(Boolean);
      const uniqueRaces = [...new Set(races)];
      const allSameRace = uniqueRaces.length === 1 && races.length > 0;

      // Highest RLM among fused characters (+3 if all same race)
      let highestRLM = 0;
      for (const r of uniqueRaces) {
        const rlm = DBUActor.RACIAL_LIFE_MODIFIERS[r] || 3;
        if (rlm > highestRLM) highestRLM = rlm;
      }
      if (allSameRace) highestRLM += 3;
      fusion._fusionRLM = highestRLM;

      // All distinct proficient saves from composite races
      const profSaves = new Set();
      for (const r of uniqueRaces) {
        const save = DBUActor.RACIAL_SAVES[r];
        if (save) profSaves.add(save);
      }
      fusion._fusionProficientSaves = [...profSaves];

      // --- B3/B4/B5: Temporary Same Race/Subrace bonuses ---
      if (isTemporary && allSameRace) {
        const subraces = actors.map(a => a.system?.subrace || "");
        const noSubraceExists = subraces.every(s => !s);
        const allSameSubrace = noSubraceExists || (new Set(subraces.filter(Boolean)).size === 1);
        const boostBT = allSameSubrace ? (2 * baseTier) : (1 * baseTier);
        for (const key of ["ag", "fo", "te", "ma"]) {
          const attr = system.attributes[key];
          if (attr) {
            attr.score += boostBT;
            attr.totalScore = attr.score + attr.modifier;
          }
        }
        fusion._sameRaceBonus = boostBT;
        // Breakthrough: same race+subrace → +1 Tier
        if (allSameSubrace && !fusion._fusionBreakthrough) {
          const boosted = (system.tier || tier) + 1;
          system.tier = uses093(system) ? Math.min(baseTier + 2, boosted) : boosted;
          fusion._fusionBreakthrough = true;
        }
      }

      // --- C2: Lasting — missing traits → +attr mod bonus ---
      if (isLasting) {
        const selectedCount = (fusion.selectedRacialTraitIds || []).length;
        const missingBonus = Math.max(0, 7 - selectedCount);
        if (missingBonus > 0) {
          for (const key of ["ag", "fo", "te", "ma"]) {
            const attr = system.attributes[key];
            if (attr) {
              attr.modifier += missingBonus;
              attr.totalScore = attr.score + attr.modifier;
            }
          }
          fusion._lastingMissingTraitBonus = missingBonus;
        }

        // --- C3: Lasting — matching races among fused → +1 to AG/FO/TE/MA per duplicate ---
        // Formula: totalRaceEntries - uniqueRaces (e.g. [Saiyan, Saiyan, Namekian] → 3 - 2 = 1)
        const races = actors.map(a => a.system?.race).filter(Boolean);
        const uniqueRaces = new Set(races).size;
        let matchBonus = races.length - uniqueRaces;
        if (matchBonus > 0) {
          for (const key of ["ag", "fo", "te", "ma"]) {
            const attr = system.attributes[key];
            if (attr) {
              attr.modifier += matchBonus;
              attr.totalScore = attr.score + attr.modifier;
            }
          }
          fusion._lastingMatchRaceBonus = matchBonus;
        }
      }
    }

    // --- A2: +1(bT) to 3 chosen attributes ---
    const boostAttrs = fusion.fusionBoostAttrs || [];
    if (boostAttrs.length > 0) {
      for (const key of boostAttrs.slice(0, 3)) {
        const attr = system.attributes[key];
        if (attr) {
          attr.score += baseTier;
          attr.totalScore = attr.score + attr.modifier;
        }
      }
      fusion._boostAttrAmount = baseTier;
    }

    // --- A17: PL>30 overflow → +1 to ALL attr modifiers per PL beyond 30 ---
    const overflow = fusion.plOverflow || 0;
    if (overflow > 0) {
      for (const key of ["ag", "fo", "te", "sc", "in", "ma", "pe"]) {
        const attr = system.attributes[key];
        if (attr) {
          attr.modifier += overflow;
          attr.totalScore = attr.score + attr.modifier;
        }
      }
    }

    // --- Metamorese Plump/Frail penalty (fusion.txt lines 71-81) ---
    const variant = fusion.fusionVariant || "";
    if (variant === "plump" || variant === "frail") {
      const divisor = variant === "plump" ? 2 : 4;  // plump: 1/2, frail: 1/4 (reduce by 3/4 → keep 1/4)
      const affectedKeys = variant === "plump" ? ["ag", "fo", "ma"] : ["ag", "fo", "te", "ma"];
      for (const key of affectedKeys) {
        const attr = system.attributes[key];
        if (attr) {
          attr.modifier = Math.floor(attr.modifier / divisor);
          attr.totalScore = attr.score + attr.modifier;
        }
      }
      // Cannot use Auras, Signature Techniques, Unique Abilities, or Transformations
      fusion._plumpFrailRestricted = true;
    }

    // --- Fission bonuses (J5/J6) ---
    if (fusion.type === "fission" && fusion.splitType) {
      // Level 1: Reduce ToP by 1 (if base ToP is 1, -2 Combat Rolls instead)
      if (baseTier <= 1) {
        fusion._fissionCombatRollPenalty = 2;
      } else {
        system.tier = Math.max(1, (system.tier || tier) - 1);
        fusion._fissionTierReduced = true;
      }
      // Level 2: Paragon +2(bT) Soak, Renegade +2(bT) Wound
      if (fusion.splitType === "paragon") {
        fusion._fissionSoakBonus = 2 * baseTier;
      } else if (fusion.splitType === "renegade") {
        fusion._fissionWoundBonus = 2 * baseTier;
      }
    }
  }

  /**
   * Apply mechanical effects of Transformation Aspects.
   * Called after _calculateCombatStats so speed, saves, size are already set.
   */
  _applyTransformationAspects(system, tier, baseTier) {
    let highSpeedLevel = 0;
    let highSpeed093 = 0;
    const currentRules = uses093(system);
    const enhancedSaves = new Set();
    let bulkyCount = 0;
    let armoredActive = false;
    let drainingLevel = 0;
    let weakeningActive = false;
    let lightDependentActive = false;
    let exhaustingActive = false;
    let powerHighLevel = 0;
    let rampagingLevel = 0;
    let temporaryLevel = 0;
    let heartbeatActive = false;
    let longTransformationActive = false;
    let realizationActive = false;
    let noLpRegen = false;
    const gradedTransformations = [];
    let crimsonAcclimationActive = false;
    let hasPerfectKiControl = false;
    let maxTierReq = 0; // For Draining: use highest Tier of Power Requirement
    const masteryConditionals = [];
    let mindfulAspectLevel = 0;
    let ragingAspectLevel = 0;
    let strainlessActive = false;

    const allTransForAspects = [...(system.transformations || []), ...(system._gainedActiveTransformations || [])];
    for (const trans of allTransForAspects) {
      if (!trans.active) continue;
      // Resolve catalog and saved aspects without mutating the transformation row.
      // Stale-data migration: Metamorphosis stage rows created before the
      // catalog fix stored ["Natural","Dedicated"] (the old wrong aspects for
      // limited/partial/true_form) — treat those as stale and re-read the
      // catalog. Full Suppression legitimately IS Natural+Dedicated.
      const _catForAspects = trans.catalogKey ? (CONFIG.DBU?.transformationsCatalog ?? {})[trans.catalogKey] : null;
      const _staleMetaAspects = ["limited_suppression", "partial_suppression", "true_form"].includes(trans.catalogKey)
        && Array.isArray(trans.aspects) && trans.aspects.length === 2
        && trans.aspects.includes("Natural") && trans.aspects.includes("Dedicated");
      const aspects = transformationAspects(system, _staleMetaAspects ? { ...trans, aspects: [] } : trans, _catForAspects?.aspects);
      // Prelude rule: "you do not benefit from ... the Strainless Aspect while in this Transformation"
      const preludeBlocksStrainless = !currentRules && trans.preludeActive && aspects.some(a => String(a).trim() === "Prelude");

      // Apply mastery aspect changes before standard processing
      if (trans.mastered && trans.catalogKey) {
        const masteryCat = CONFIG.DBU?.masteryEffectsCatalog ?? {};
        const mastery = masteryCat[trans.catalogKey];
        if (mastery) {
          // Remove aspects
          if (mastery.aspectsToRemove?.length) {
            const toRemove = mastery.aspectsToRemove.map(r => r.toLowerCase());
            const filtered = aspects.filter(a =>
              !toRemove.some(r => a.toLowerCase().includes(r))
            );
            aspects.length = 0;
            aspects.push(...filtered);
          }
          // Add aspects
          if (mastery.aspectsToAdd?.length) {
            for (const add of mastery.aspectsToAdd) {
              if (!aspects.some(a => a.toLowerCase().includes(add.toLowerCase()))) {
                aspects.push(add);
              }
            }
          }
          // Collect conditionals (exclude attrBonus — already handled in _calculateAttributeModifiers)
          if (mastery.conditionals?.length) {
            for (const cond of mastery.conditionals) {
              if (cond.type !== "attrBonus") {
                masteryConditionals.push(cond);
              }
            }
          }
        }
      }
      // Parse grade from gradeOrStacks (e.g., "3", "2/5", "Grade 3")
      let grade = 0;
      const gs = String(trans.gradeOrStacks || "");
      const gMatch = gs.match(/(\d+)/);
      if (gMatch) grade = parseInt(gMatch[1]);

      // Track max Tier of Power Requirement (for Draining)
      const trMatch = String(trans.tierRequirement || "").match(/(\d+)/);
      if (currentRules) maxTierReq = Math.max(maxTierReq, transformationEntryAspects(system, trans).tierRequirement);
      else if (trMatch) maxTierReq = Math.max(maxTierReq, parseInt(trMatch[1]));

      for (const a of aspects) {
        const clean = a.trim();

        // --- High Speed [LV~3] ---
        const hsMatch = clean.match(/High[\s-]?Speed\s*\(([^)]+)\)/i);
        if (currentRules && /^High[\s-]?Speed\b/i.test(clean)) {
          const entry = transformationEntryAspects(system, trans);
          let bonus = DBUActor.parseAttrBonus(trans.attrBonuses?.ag, tier, baseTier, grade) + entry.higherScales * tier;
          if (entry.preludeActive && bonus > 0) bonus = Math.max(tier, bonus - tier);
          highSpeed093 = Math.max(highSpeed093, bonus);
        } else if (!currentRules && hsMatch) {
          const lv = DBUActor._parseAspectLevel(hsMatch[1], grade);
          if (lv !== null) highSpeedLevel = Math.max(highSpeedLevel, Math.min(lv, 3));
        }

        // --- Enhanced Save (type/type) ---
        const esMatch = clean.match(/Enhanced Save\s*\(([^)]+)\)/i);
        if (esMatch) {
          const saves = esMatch[1].split('/').map(s => s.trim().toLowerCase());
          for (const s of saves) {
            if (s === 'all') {
              enhancedSaves.add('impulsive');
              enhancedSaves.add('corporeal');
              enhancedSaves.add('cognitive');
              enhancedSaves.add('morale');
            } else if (['impulsive', 'corporeal', 'cognitive', 'morale'].includes(s)) {
              enhancedSaves.add(s);
            }
          }
        }

        // --- Bulky ---
        if (clean === 'Bulky' && !ignoresBulky093(system, trans)) bulkyCount++;

        // --- Armored ---
        if (clean === 'Armored') armoredActive = true;

        // --- Draining [LV] ---
        const drMatch = clean.match(/Draining\s*\(([^)]+)\)/i);
        if (drMatch) {
          const lv = DBUActor._parseAspectLevel(drMatch[1], grade);
          if (lv !== null) drainingLevel += lv;
        }

        // --- Weakening ---
        if (clean === 'Weakening') weakeningActive = true;

        // --- Light Dependent ---
        if (/^Light Dependent\b/i.test(clean)) lightDependentActive = true;

        // --- Exhausting ---
        if (/^Exhausting\b/i.test(clean)) exhaustingActive = true;

        // --- Power High [LV~3] ---
        const phMatch = clean.match(/Power\s+High\s*\(([^)]+)\)/i);
        if (/^Power\s+High\b/i.test(clean)) {
          const lv = phMatch ? DBUActor._parseAspectLevel(phMatch[1], grade) ?? 0 : 1;
          powerHighLevel = Math.min(3, currentRules ? powerHighLevel + lv : Math.max(powerHighLevel, lv));
        }

        // --- Rampaging [LV~2] ---
        const rpMatch = clean.match(/Rampaging\s*\(([^)]+)\)/i);
        if (rpMatch) {
          const lv = DBUActor._parseAspectLevel(rpMatch[1], grade);
          if (lv !== null) rampagingLevel = Math.max(rampagingLevel, Math.min(lv, 2));
        } else if (/^Rampaging\b/i.test(clean)) {
          rampagingLevel = Math.max(rampagingLevel, 1);
        }

        // --- Temporary [LV~5] --- (also matches "Temporary Form (LVx)" —
        // the plain /Temporary\s*\(/ regex missed the "Form" infix and fell
        // back to level 1 regardless of the written level)
        const tmpMatch = clean.match(/Temporary(?:\s+Form)?\s*\(([^)]+)\)/i);
        if (tmpMatch) {
          const lv = DBUActor._parseAspectLevel(tmpMatch[1], grade);
          if (lv !== null) temporaryLevel = Math.max(temporaryLevel, Math.min(lv, 5));
        } else if (/^Temporary\b/i.test(clean)) {
          temporaryLevel = Math.max(temporaryLevel, 1);
        }

        // --- Heartbeat ---
        if (clean === 'Heartbeat') heartbeatActive = true;

        // --- Long Transformation ---
        if (/^Long Transformation\b/i.test(clean)) longTransformationActive = true;

        // --- Realization ---
        if (clean === 'Realization') realizationActive = true;

        // --- Perfect Ki Control ---
        if (clean === 'Perfect Ki Control') hasPerfectKiControl = true;

        // --- Strainless aspect — present unless suppressed by Prelude
        if (clean === 'Strainless' && !preludeBlocksStrainless) strainlessActive = true;

        // --- Mindful [LV~3] aspect — bumps Critical Result Extra Dice category by LV per active TF
        // (only takes effect while combatStates.mindful is on; we accumulate the level here)
        const mfMatch = clean.match(/^Mindful\s*\(([^)]+)\)/i) || (clean === 'Mindful' ? [null, '1'] : null);
        if (mfMatch) {
          const lv = currentRules ? 1 : DBUActor._parseAspectLevel(mfMatch[1], grade);
          if (lv !== null) mindfulAspectLevel = Math.max(mindfulAspectLevel, Math.min(lv, 3));
        }

        // --- Raging [LV~3] aspect — bumps Raging State Extra Dice category by LV
        // (only takes effect while combatStates.raging is on)
        const rgMatch = clean.match(/^Raging\s*\(([^)]+)\)/i) || (clean === 'Raging' ? [null, '1'] : null);
        if (rgMatch) {
          const lv = currentRules ? 1 : DBUActor._parseAspectLevel(rgMatch[1], grade);
          if (lv !== null) ragingAspectLevel = Math.max(ragingAspectLevel, Math.min(lv, 3));
        }
      }

      // --- Graded with LP Cost (from catalog gradesTable) ---
      const catalog = CONFIG.DBU?.transformationsCatalog || {};
      const catEntry = trans.catalogKey ? catalog[trans.catalogKey] : null;
      if (catEntry?.gradesTable && grade > 0) {
        const gradeEntry = catEntry.gradesTable.find(g => g.grade === grade) || catEntry.gradesTable[0];
        const lpCostNum = DBUActor._parseLpCostFormula(gradeEntry.lpCost, baseTier, tier);
        gradedTransformations.push({
          catalogKey: trans.catalogKey,
          name: trans.name || catEntry.name,
          grade,
          gradeEntry,
          lpCostFormula: gradeEntry.lpCost,
          lpCostNum,
          topExtraDice: gradeEntry.topExtraDice,
          crimsonAcclimation: !!catEntry.crimsonAcclimation
        });
      }

      // --- No LP Regen (scan trait text) ---
      if (catEntry?.traitGroups) {
        const traitGroups = currentRules && transformationEntryAspects(system, trans).preludeActive
          ? transformationTraitsWithPrelude093(trans, catEntry.traitGroups) : catEntry.traitGroups;
        for (const group of traitGroups) {
          for (const eff of (group.effects || [])) {
            if (eff.activationType === "passive" && (eff.text || "").toLowerCase().includes("cannot regain life points")) {
              noLpRegen = true;
            }
          }
        }
      }
    }

    // --- Crimson Acclimation: +2 Combined ST, +2(bT) LP if co-active lacks Perfect Ki Control ---
    const hasCrimsonTrans = gradedTransformations.some(g => g.crimsonAcclimation);
    if (hasCrimsonTrans && !hasPerfectKiControl) {
      crimsonAcclimationActive = true;
      for (const gt of gradedTransformations) {
        if (gt.crimsonAcclimation) {
          gt.crimsonPenalty = 2 * baseTier;
          gt.lpCostNum += gt.crimsonPenalty;
        }
      }
    }

    const highSpeedBonus = currentRules ? highSpeed093 : highSpeedLevel * tier;
    if (highSpeedBonus > 0) {
      system.status.normalSpeed = Math.max(0, (system.status.normalSpeed || 0) + highSpeedBonus);
      system.status.boostedSpeed = Math.max(0, (system.status.boostedSpeed || 0) + highSpeedBonus);
    }

    // Apply Light Dependent: -5(bT) Max Capacity when no Power stacks
    // "While you have no stacks of Power, reduce your Max Capacity by 5(bT)." (transformation-aspects.txt)
    if (!currentRules && lightDependentActive) {
      const powerStacks = system.tracking?.powerStacks || 0;
      if (powerStacks === 0) {
        system.capacity.max = Math.max(0, system.capacity.max - 5 * baseTier);
      }
    }

    // Apply Enhanced Save: +1(T) to each listed saving throw
    if (enhancedSaves.size > 0 && system.savingThrows) {
      for (const saveKey of enhancedSaves) {
        if (system.savingThrows[saveKey]) {
          system.savingThrows[saveKey].bonus += tier;
          // The legacy Enhanced Save rule also reduced CT.
          if (!currentRules) system.savingThrows[saveKey].ct = Math.max(5, system.savingThrows[saveKey].ct - 1);
        }
      }
    }

    // --- Weakening: halve transformation Attribute Modifier Bonuses ---
    // "If your KP < 1/4 max KP, reduce this Transformation's Attribute Modifier Bonuses
    //  (after all calculations) by 1/2. Exception: entered via Surging Strength.
    //  Also if God Ki and DKP < 1/4 max DKP." (transformation-aspects.txt)
    let weakeningTriggered = false;
    if (weakeningActive && !system.combatStates?.surging) {
      const currentKP = system.kiPool?.value ?? 0;
      const maxKP = system.kiPool?.max ?? 0;
      const isKPLow = currentKP < Math.floor(maxKP / 4);
      const godKiActive = system.godKi?.active;
      const currentDKP = system.divineKiPoints?.value ?? 0;
      // "below 1/4 of the amount of Divine Ki Points you started the Combat Encounter with" (transformation-aspects.txt)
      const encounterStartDKP = system.transformationMeta?.encounterStartDKP;
      const dkpThreshold = encounterStartDKP != null ? encounterStartDKP : (system.divineKiPoints?.max ?? 0);
      const isDKPLow = godKiActive && currentDKP < Math.floor(dkpThreshold / 4);

      if (isKPLow || isDKPLow) {
        weakeningTriggered = true;
        for (const key of ["ag", "fo", "te", "sc", "in", "ma", "pe"]) {
          let weakeningBonus = 0;
          for (const trans of allTransForAspects) {
            if (!trans.active) continue;
            const hasWeakening = (trans.aspects || []).some(a => a.trim() === "Weakening");
            if (!hasWeakening) continue;
            if (trans.attrBonuses?.[key]) {
              const _wGrade = parseInt(String(trans.gradeOrStacks || "").match(/(\d+)/)?.[1] || "0");
              weakeningBonus += DBUActor.parseAttrBonus(trans.attrBonuses[key], tier, system.baseTier, _wGrade);
            }
            if (trans.mastered && trans.catalogKey) {
              const mCat = CONFIG.DBU?.masteryEffectsCatalog ?? {};
              const mData = mCat[trans.catalogKey];
              if (mData?.attrBonuses?.[key]) {
                weakeningBonus += DBUActor.parseAttrBonus(mData.attrBonuses[key], tier, system.baseTier);
              }
            }
          }
          if (weakeningBonus > 0) {
            const reduction = Math.floor(weakeningBonus / 2);
            const attr = system.attributes[key];
            if (attr) {
              attr.modifier -= reduction;
              attr.totalScore -= reduction;
            }
          }
        }
      }
    }

    // Metamorphosis "Weakest State": if baseTier < S+1, increase Draining by 1 level
    const METAMORPHOSIS_STAGES = { full_suppression: 0, limited_suppression: 1, partial_suppression: 2, true_form: 3 };
    for (const trans of allTransForAspects) {
      if (!trans.active) continue;
      const stage = METAMORPHOSIS_STAGES[trans.catalogKey];
      if (stage !== undefined) {
        const effectiveReq = stage + 1;
        if (baseTier < effectiveReq) {
          drainingLevel += 1;
        }
        break; // Only one Metamorphosis stage can be active
      }
    }

    // Store aspect effects on system for sheet display and reference
    system.aspectEffects = {
      highSpeedLevel,
      highSpeedBonus,
      enhancedSaves: [...enhancedSaves],
      bulkyCount,
      armoredActive,
      drainingLevel,
      drainingTier: maxTierReq || tier,
      drainingKiPerTurn: drainingLevel * 3 * (maxTierReq || tier),
      weakeningActive,
      weakeningTriggered,
      lightDependentActive,
      exhaustingActive,
      powerHighLevel,
      rampagingLevel,
      temporaryLevel,
      temporaryRoundsLeft: temporaryLevel > 0 ? 6 - temporaryLevel : 0,
      heartbeatActive,
      longTransformationActive,
      realizationActive,
      gradedTransformations,
      crimsonAcclimationActive,
      noLpRegen,
      masteryConditionals,
      mindfulAspectLevel,
      mindfulParryBonus: currentRules && system.combatStates?.mindful && mindfulAspectLevel > 0 ? tier : 0,
      ragingAspectLevel,
      strainlessActive,
      perfectKiControlActive: hasPerfectKiControl
    };

    if (currentRules) {
      system.aptitudes.dodgeBuffTotal += system.aspectEffects.mindfulParryBonus;
      if (system.combatStates?.raging && ragingAspectLevel > 0) system.aptitudes.woundBuffTotal += 2 * tier;
    }

    // Apply Mindful aspect: only effective while in Mindful Combat State.
    // "Increase the Dice Category of the Extra Dice gained through a Critical Result by 1 per LV"
    system.aptitudes.criticalExtraDiceCatBonus = (!currentRules && system.combatStates?.mindful && mindfulAspectLevel > 0)
      ? mindfulAspectLevel : 0;
    // Apply Raging aspect: only effective while in Raging Combat State.
    // "Increase the Dice Category of Extra Dice gained through Raging State effects by 1 per LV"
    system.aptitudes.ragingExtraDiceCatBonus = (!currentRules && system.combatStates?.raging && ragingAspectLevel > 0)
      ? ragingAspectLevel : 0;
  }

  /**
   * Apply mastery conditional effects to combat stats.
   * Must run AFTER _applyTransformationAspects() which collects masteryConditionals.
   *
   * Note: Some conditional types store values on system.aptitudes for future UI display
   * (masteryComRollBonus, masteryWoundBonus, masteryDRBonus, masteryStressTestMod,
   * masteryScalingBonus, masteryExtraDice, masteryKiCostReduction). These are not yet
   * consumed by templates but are available for combat tab / damage calc enhancements.
   */
  _applyMasteryConditionals(system, tier, baseTier) {
    const conditionals = system.aspectEffects?.masteryConditionals ?? [];
    if (!conditionals.length) return;

    for (const cond of conditionals) {
      if (!DBUActor._evaluateMasteryCondition(cond.condition, system)) continue;

      const val = cond.value ? DBUActor.parseAttrBonus(String(cond.value), tier, system.baseTier) : 0;

      switch (cond.type) {
        case "combatRollBonus":
          system.aptitudes.masteryComRollBonus = (system.aptitudes.masteryComRollBonus ?? 0) + val;
          break;

        case "soakBonus":
          system.status.soak = (system.status.soak ?? 0) + val;
          break;

        case "woundRollBonus":
          system.aptitudes.masteryWoundBonus = (system.aptitudes.masteryWoundBonus ?? 0) + val;
          break;

        case "damageReductionBonus":
          system.aptitudes.masteryDRBonus = (system.aptitudes.masteryDRBonus ?? 0) + val;
          break;

        case "defenseValueBonus":
          system.aptitudes.defenseValue = (system.aptitudes.defenseValue ?? 0) + val;
          break;

        case "defenseValuePenaltyHalve":
          if (cond.source === "sizeCategory") {
            const sizeData = DBUActor.SIZE_DATA[system.status?.currentSize ?? "medium"] || DBUActor.SIZE_DATA.medium;
            const fullPenalty = sizeData.defenseMod * tier;
            if (fullPenalty < 0) {
              system.aptitudes.defenseValue += Math.floor(Math.abs(fullPenalty) / 2);
            }
          }
          if (cond.source === "superStack") {
            system.aptitudes.halveSuperStackDVPenalty = true;
          }
          break;

        case "strikePenaltyHalve":
          if (cond.source === "superStack") {
            system.aptitudes.halveSuperStackStrikePenalty = true;
          }
          break;

        case "speedBonus":
          system.status.normalSpeed = (system.status.normalSpeed ?? 0) + val;
          system.status.boostedSpeed = (system.status.boostedSpeed ?? 0) + val;
          break;

        case "stressTestMod":
          system.aptitudes.masteryStressTestMod = (system.aptitudes.masteryStressTestMod ?? 0) + val;
          break;

        case "drainingReduction": {
          const reduce = cond.value ?? 0;
          if (system.aspectEffects) {
            system.aspectEffects.drainingLevel = Math.max(0, (system.aspectEffects.drainingLevel ?? 0) - reduce);
            system.aspectEffects.drainingKiPerTurn = system.aspectEffects.drainingLevel * 3 * (system.aspectEffects.drainingTier ?? tier);
          }
          break;
        }

        case "highSpeedLevel": {
          const addLevels = cond.value ?? 0;
          if (system.aspectEffects) {
            const currentHS = system.aspectEffects.highSpeedLevel ?? 0;
            const newHS = Math.min(currentHS + addLevels, 3);
            const addedBonus = (newHS - currentHS) * tier;
            system.aspectEffects.highSpeedLevel = newHS;
            system.aspectEffects.highSpeedBonus = newHS * tier;
            system.status.normalSpeed = (system.status.normalSpeed ?? 0) + addedBonus;
            system.status.boostedSpeed = (system.status.boostedSpeed ?? 0) + addedBonus;
          }
          break;
        }

        case "scalingAspectLevel":
          system.aptitudes.masteryScalingBonus = (system.aptitudes.masteryScalingBonus ?? 0) + (cond.value ?? 0);
          break;

        case "enhancedSave": {
          const saveKey = cond.value;
          if (saveKey && system.savingThrows?.[saveKey]) {
            system.savingThrows[saveKey].bonus += tier;
            system.savingThrows[saveKey].ct = Math.max(5, system.savingThrows[saveKey].ct - 1);
            if (system.aspectEffects && !system.aspectEffects.enhancedSaves.includes(saveKey)) {
              system.aspectEffects.enhancedSaves.push(saveKey);
            }
          }
          break;
        }

        case "extraDice":
          system.aptitudes.masteryExtraDice = (system.aptitudes.masteryExtraDice ?? 0) + val;
          break;

        case "kiCostReduction":
          system.aptitudes.masteryKiCostReduction = (system.aptitudes.masteryKiCostReduction ?? 0) + val;
          break;

        case "kiMultiplier": {
          const fraction = cond.value ?? 0;
          if (fraction > 0 && system.kiPool) {
            system.kiPool.max = Math.floor(system.kiPool.max * (1 + fraction));
          }
          break;
        }
      }
    }

    // Store summary for UI display
    system.masteryEffects = {
      hasActiveEffects: conditionals.some(c => DBUActor._evaluateMasteryCondition(c.condition, system)),
      conditionals: conditionals.map(c => ({
        ...c,
        active: DBUActor._evaluateMasteryCondition(c.condition, system)
      }))
    };
  }

  /**
   * Parse LP Cost formula like "3(bT)+2" → 3*baseTier + 2, "4(bT)" → 4*baseTier.
   */
  static _parseLpCostFormula(formula, baseTier, tier) {
    if (!formula) return 0;
    tier = tier || baseTier; // fallback if caller doesn't pass tier
    let total = 0;
    const btMatch = formula.match(/(\d+)\(bT\)/);
    const tMatch = formula.match(/(\d+)\(T\)/);
    if (btMatch) total += parseInt(btMatch[1]) * baseTier;
    else if (tMatch) total += parseInt(tMatch[1]) * tier;
    const addMatch = formula.match(/\+(\d+)$/);
    if (addMatch) total += parseInt(addMatch[1]);
    return total;
  }

  // =============================================================
  // Roll Data (for initiative formula and other roll expressions)
  // =============================================================

  /** @override */
  getRollData() {
    const data = super.getRollData();
    // Explicitly pull derived aptitudes from this.system (computed in prepareDerivedData)
    // because super.getRollData() may return source schema defaults (all 0s).
    const apt = this.system?.aptitudes ?? {};
    data.aptitudes = data.aptitudes || {};
    data.aptitudes.initiative = apt.initiative ?? 0;
    data.aptitudes.initiativeValue = apt.initiativeValue ?? 0;
    data.aptitudes.initiativeRollBonus = apt.initiativeRollBonus ?? 0;
    return data;
  }

  // =============================================================
  // Damage Calculator
  // =============================================================

  _calculateDamageCalc(system, tier, baseTier, attack, extraSoak = 0) {
    if (!system.damageCalc) return;
    const dc = attack ? { ...system.damageCalc } : system.damageCalc;

    const profile = attack?.profileRules093 ? PROFILES_093[attack.profile] : null;
    const weaponCategory = attack?.profileRules093 ? attack.weaponCategory : undefined;
    let soak = (system.status?.soak || 0) + extraSoak;
    let woundRoll = Number(dc.woundRoll) || 0;
    // Superior state: increase damage received by 2(T)
    if (system.combatStates?.superior) woundRoll += 2 * tier;
    let dmgCategory = dc.category || "standard";
    const defense = dc.defense || "none";

    // Guard: halve wound and reduce damage category by 1 step.
    if (defense === "guard") {
      woundRoll = Math.floor(woundRoll / 2);
      if (dmgCategory === "lethal") dmgCategory = "direct";
      else if (dmgCategory === "direct") dmgCategory = "standard";
    }

    // Armored aspect: "Reduce the Damage Category of all Damage you would take
    // from Attacking Maneuvers by 1" (transformation-aspects.txt)
    if (system.aspectEffects?.armoredActive) {
      if (dmgCategory === "lethal") dmgCategory = "direct";
      else if (dmgCategory === "direct") dmgCategory = "standard";
    }

    // Prone: increase damage category by 1 step.
    if (this._isConditionActive(system, "prone")) {
      if (dmgCategory === "standard") dmgCategory = "direct";
      else if (dmgCategory === "direct") dmgCategory = "lethal";
    }

    // Penetration uses the target’s Soak Value before Damage Category.
    const pinpointInsight = profile?.ignoreSoakAttribute ? Math.max(0, Number(attack.pinpointInsight) || 0) : 0;
    const penetratesSoak = pinpointInsight > 0 || weaponCategory === "piercing";
    if (penetratesSoak) {
      if (defense === "directHit") soak += Math.floor(soak / 2);
      const piercing = weaponCategory === "piercing" ? Math.ceil(soak / 4) : 0;
      soak = Math.max(0, soak - piercing - pinpointInsight);
    }
    let effectiveSoak = soak;
    if (dmgCategory === "direct") effectiveSoak = Math.floor(soak / 2);
    else if (dmgCategory === "lethal") effectiveSoak = 0;
    if (defense === "directHit" && !penetratesSoak) effectiveSoak = Math.floor(effectiveSoak * 1.5);

    // DR = innate Damage Reduction (status.damageReduction — the comprehensive
    // total: equipment + racial + talents + God Ki + buffs + aspects, finalized
    // before this runs) + manual "Extra DR" input. Unlike Soak, DR is NOT
    // reduced by the Damage Category (attacking.txt:63).
    const innateDR = system.status?.damageReduction || 0;
    // Treacherous Spikes (bestial trait): +2(T) DR vs attacks from outside Melee Range
    const bestialRangedDR = dc.isRanged ? (Number(system._bestialRangedDR) || 0) : 0;
    // Armor Plating (cybernetic trait): +2(bT) DR vs Standard-damage attacks
    const cyberStandardDR = (dc.category || "standard") === "standard"
      ? (Number(system._cyberStandardDR) || 0) : 0;
    const damageReduction = innateDR + bestialRangedDR + cyberStandardDR + (Number(dc.damageReduction) || 0)
      + (Number(attack?.defenseDamageReduction) || 0);
    const ignoreDRFraction = weaponCategory === "bludgeoning" ? 0.5 : profile?.ignoreDRFraction || 0;
    const piercingDR = pinpointInsight && attack.armorPiercing ? Math.floor(pinpointInsight / 2) : 0;
    const availableDR = Math.max(0, damageReduction);
    const ignoredDR = Math.min(availableDR, Math.floor(availableDR * ignoreDRFraction) + piercingDR);
    const totalReduction = damageReduction - ignoredDR + effectiveSoak;
    dc.totalReduction = totalReduction;
    dc.effectiveSoak = effectiveSoak;
    dc.innateDR = innateDR;
    dc.bestialRangedDR = bestialRangedDR;
    dc.hasBestialRangedDR = (Number(system._bestialRangedDR) || 0) > 0;
    dc.cyberStandardDR = cyberStandardDR;

    let healthReduction = Math.max(0, woundRoll - totalReduction);

    // Broken: "If your Soak Value is 0, either before or after applying any number of
    // stacks from Broken, increase the Damage you receive by 2(T) for each stack" (damage-conditions.txt)
    // Check rawSoak (pre-minimum) since the tier minimum clamp would otherwise prevent this from firing.
    const rawSoak = system.status?.rawSoak ?? system.status?.soak ?? 0;
    if (uses093(system)) {
      if (system.status?.effectiveBrokenStacks) healthReduction += system.status.brokenOverflow093 || 0;
    } else if (rawSoak <= 0) {
      // effectiveBrokenStacks includes Vulnerable Aura ranks (set in _calculateCombatStats)
      const brokenStacks = system.status?.effectiveBrokenStacks
        ?? this._getConditionStacks(system, "broken");
      healthReduction += brokenStacks * 2 * tier;
    }

    dc.healthReduction = healthReduction;
    return dc;
  }

  // =============================================================
  // Disabled racial passive computation (effect panel toggles)
  // =============================================================

  _computeDisabledRacialPassives(system) {
    return getDisabledRacialPassives(
      CONFIG.DBU?.racialTraitsCatalog, system.effectTracking?.enabledPassives
    );
  }

  // Racial Trait Automation (dispatches to per-race modules)
  // =============================================================

  _calculateRacialTraitBonuses(system, tier, baseTier) {
    // Emit aptitude flag per selected racial-trait option so every multi-option racial trait
    // produces a trackable state change. Flag name: `racial_<traitId>_<option_slug>_active`.
    if (system.racialOptionSelections) {
      for (const traitId of Object.keys(system.racialOptionSelections)) {
        const sel = system.racialOptionSelections[traitId];
        if (!sel || typeof sel !== "object") continue;
        for (const lvl of Object.keys(sel)) {
          const val = sel[lvl];
          const apply = (v) => {
            if (!v || typeof v !== "string" || v === "none") return;
            const slug = v.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
            if (slug) system.aptitudes[`racial_${traitId}_${slug}_active`] = true;
          };
          if (Array.isArray(val)) {
            for (const v of val) apply(v);
          } else {
            apply(val);
          }
        }
      }
    }
    // Possession: use host's race for racial trait dispatch
    const raceRaw = system.fusion?._possessionRace || system.race;
    // Support composite race strings (e.g. "saiyan / earthling") from Regular Fusion
    const races = (raceRaw || "").split(" / ").map(r => r.trim()).filter(Boolean);
    const raceDispatch = {
      saiyan: applySaiyanBonuses,
      earthling: applyEarthlingBonuses,
      majin: applyMajinBonuses,
      bioAndroid: applyBioAndroidBonuses,
      android: applyAndroidBonuses,
      arcosian: applyArcosianBonuses,
      cerealian: applyCerealianBonuses,
      namekian: applyNamekianBonuses,
      nekoMajin: applyNekoMajinBonuses,
      neoTuffle: applyNeoTuffleBonuses,
      shadowDragon: applyShadowDragonBonuses,
      shinjin: applyShinjinBonuses,
      undead: applyUndeadBonuses,
      customSpecies: applyCustomSpeciesBonuses
    };
    for (const race of races) {
      const fn = raceDispatch[race];
      if (fn) fn(system, tier, baseTier);
    }
    // Possession: also dispatch possessor's original race so their retained traits still function
    const origRace = system.fusion?._possessorOriginalRace;
    if (origRace && !races.includes(origRace)) {
      const fn = raceDispatch[origRace];
      if (fn) fn(system, tier, baseTier);
    }
  }

  // =============================================================
  // Adversary System Calculations
  // =============================================================

  _calculateAdversaryStats(system, level, tier, baseTier) {
    const adv = system.adversary;
    if (!adv?.enabled) return;

    const benefits = adversaryBenefits093(system, level, baseTier);
    if (benefits) {
      system.lifePoints.max = benefits.legacyMook ? Math.floor(system.lifePoints.max / 4) : system.lifePoints.max + benefits.life;
      system.kiPool.max = benefits.legacyMook ? Math.floor(system.kiPool.max / 2) : system.kiPool.max + benefits.ki;
      adv.traitSlots = benefits.traitSlots;
      return;
    }

    const pl = level;

    // ---- Adversary Category: LP/KP modifications ----
    switch (adv.category) {
      case "villain":
        if (!uses093(system)) system.lifePoints.max += 4 * pl;
        system.kiPool.max += 4 * pl;
        break;
      case "superior":
        if (!uses093(system)) system.lifePoints.max += 2 * pl;
        system.kiPool.max += 2 * pl;
        break;
      case "mook":
        if (!uses093(system)) system.lifePoints.max = Math.floor(system.lifePoints.max / 4);
        system.kiPool.max = Math.floor(system.kiPool.max / 2);
        break;
      // "standard" = no change
    }

    // ---- Difficulty Level: PL-equivalent bonuses (display only) ----
    let plBonus = 0;
    switch (adv.difficultyLevel) {
      case "medium": plBonus = Math.max(1, (1 * baseTier) - 1); break;
      case "hard":   plBonus = (1 * baseTier) + 1; break;
      case "super":  plBonus = (1 * baseTier) + 2; break;
    }
    adv.plBonus = plBonus;

    // Trait slots from difficulty + weaknesses
    const difficultyTraitSlots = { easy: 0, medium: 1, hard: 2, super: 3 };
    const weaknessCount = (adv.weaknesses || []).length;
    adv.traitSlots = (difficultyTraitSlots[adv.difficultyLevel] || 0) + weaknessCount;

    // ---- Party Rules derived values ----
    const partySize = adv.partySize || 1;

    if (adv.partyRules?.narrativeStamina) {
      adv.narrativeStaminaLP = Math.floor(system.lifePoints.max / 20) * Math.max(0, partySize - 1);
      adv.narrativeStaminaKP = Math.floor(system.kiPool.max / 20) * Math.max(0, partySize - 1);
    } else {
      adv.narrativeStaminaLP = 0;
      adv.narrativeStaminaKP = 0;
    }

    if (adv.partyRules?.oneManArmy) {
      adv.extraCounterActions = Math.max(0, partySize - 1);
      adv.oneManArmyMightBonus = (adv.category === "villain") ? tier : 0;
    } else {
      adv.extraCounterActions = 0;
      adv.oneManArmyMightBonus = 0;
    }

    if (adv.partyRules?.villainousKarma) {
      adv.karmaPoints = (adv.category === "villain" || adv.category === "superior") ? 6 : 3;
    } else {
      adv.karmaPoints = 0;
    }

    // ---- Dangerous Minion modifications ----
    const minion = adv.minion;
    if (minion?.enabled) {
      let minionPLMod = 0;
      let minionLPMod = 0;
      switch (minion.dangerLevel) {
        case "very-easy": minionPLMod = -2; minionLPMod = -1; break;
        case "easy":      minionPLMod = -1; minionLPMod = 0; break;
        case "medium":    minionPLMod = 0;  minionLPMod = 1; break;
        case "hard":      minionPLMod = 1;  minionLPMod = 2; break;
        case "very-hard": minionPLMod = 2;  minionLPMod = 3; break;
      }
      minion.plModifier = minionPLMod;
      minion.lpModifier = minionLPMod;
    }
  }

  // =============================================================
  // Equipment Bonus Helpers
  // =============================================================

  _calcApparelBonus(item) {
    const baseTier = this.system.baseTier || 1;
    const config = CONFIG.DBU ?? {};
    const gradeData = config.craftsmanshipGrades?.[item.system.craftsmanshipGrade || 1] || {};
    const apparelGrade = config.apparelGrades?.[gradeData.apparelGrade || "low"] || { multiplier: 1 };
    let bonus = apparelGrade.multiplier * baseTier;
    const quals = item.system.qualities || [];
    if (quals.some(q => q.qualityKey === "dense_armor")) bonus += baseTier;
    if (quals.some(q => q.qualityKey === "divine_apparel")) bonus += baseTier;
    return bonus;
  }

  _getEquipmentSoakBonus() {
    const system = this.system;
    const baseTier = system.baseTier || 1;
    let soak = 0;
    const slots = system.wornApparelSlots || {};
    const seen = new Set();
    for (const key of ["topLayer", "middleLayer", "bottomLayer"]) {
      const itemId = slots[key];
      if (!itemId || (uses093(this.system) && seen.has(itemId))) continue;
      seen.add(itemId);
      const item = this.items.get(itemId);
      if (!item || (uses093(this.system) && item.system.breakValueCurrent === 0)) continue;
      const quals = item.system.qualities || [];
      const jacket = quals.find(q => q.qualityKey === "jacket");
      if (jacket) soak += baseTier * (uses093(system) ? Math.min(3, Number(jacket.slotsUsed) || 1) : 1);
      if ((key === "topLayer" || uses093(system)) && quals.some(q => q.qualityKey === "enchanted")) {
        soak += this._calcApparelBonus(item);
      }
    }
    return soak;
  }

  _getEquipmentDR() {
    const system = this.system;
    const slots = system.wornApparelSlots || {};
    const top = slots.topLayer ? this.items.get(slots.topLayer) : null;
    const coversArmor = uses093(system) && top?.system.qualities?.some(q => q.qualityKey === "jacket");
    const item = coversArmor && slots.middleLayer ? this.items.get(slots.middleLayer) : top;
    if (!item || item.system.apparelCategory !== "armor" || (uses093(system) && item.system.breakValueCurrent === 0)) return 0;
    let bonus = this._calcApparelBonus(item);
    const quals = item.system.qualities || [];
    if (quals.some(q => q.qualityKey === "sleek_design")) bonus = Math.floor(bonus / 2);
    return bonus;
  }

  _getEquipmentDefenseBonus() {
    const system = this.system;
    const slots = system.wornApparelSlots || {};
    const topId = slots.topLayer;
    if (!topId) return 0;
    const item = this.items.get(topId);
    if (!item || item.system.apparelCategory !== "combat_clothing" || (uses093(system) && item.system.breakValueCurrent === 0)) return 0;
    return Math.ceil(this._calcApparelBonus(item) / 2);
  }

  _getEquipmentCombatPenalty() {
    const system = this.system;
    const slots = system.wornApparelSlots || {};
    let penalty = this._calcLayerPenalty();
    const seen = new Set();
    for (const key of ["topLayer", "middleLayer", "bottomLayer"]) {
      const itemId = slots[key];
      if (!itemId || (uses093(this.system) && seen.has(itemId))) continue;
      seen.add(itemId);
      const item = this.items.get(itemId);
      if (!item || item.system.apparelCategory !== "weights" || (uses093(system) && item.system.breakValueCurrent === 0)) continue;
      const quals = item.system.qualities || [];
      if (uses093(system) && system.tracking?.holdingBackStacks > 0
        && system.skills?.concealment?.rank >= 2 && quals.some(q => q.qualityKey === "training_support")) continue;
      if (!quals.some(q => q.qualityKey === "focal")) {
        penalty += this._calcApparelBonus(item);
      }
    }
    return penalty;
  }

  _calcLayerPenalty() {
    const baseTier = this.system.baseTier || 1;
    const slots = this.system.wornApparelSlots || {};
    let penalizingLayers = 0;
    const seen = new Set();
    for (const key of ["topLayer", "middleLayer", "bottomLayer"]) {
      const itemId = slots[key];
      if (!itemId || (uses093(this.system) && seen.has(itemId))) continue;
      seen.add(itemId);
      const item = this.items.get(itemId);
      if (!item || (uses093(this.system) && item.system.breakValueCurrent === 0)) continue;
      if (item.system.apparelCategory === "standard_clothing") continue;
      const quals = item.system.qualities || [];
      if (quals.some(q => q.qualityKey === "lightweight")) continue;
      if (quals.some(q => q.qualityKey === "sleek_design")) continue;
      penalizingLayers++;
    }
    return Math.max(0, penalizingLayers - 1) * Math.ceil(baseTier / 2);
  }

  // =============================================================
  // Condition & Aura Helpers
  // =============================================================

  /**
   * Get the currently active aura (own or gained from one-sided fusion).
   */
  _getActiveAura(system) {
    const auras = system.signatureAuras || [];
    const ownActive = auras.find(a => a.active) || null;
    if (ownActive) return ownActive;

    // Check for active gained aura from suppressed actor
    const fusion = system.fusion || {};
    const gainedKey = fusion.activeGainedAuraId || "";
    if (!gainedKey) return null;
    // gainedKey format: "suppActorId_auraId"
    const sepIdx = gainedKey.indexOf("_");
    if (sepIdx < 0) return null;
    const suppId = gainedKey.substring(0, sepIdx);
    const auraId = Number(gainedKey.substring(sepIdx + 1));
    const suppActor = game.actors?.get(suppId);
    if (!suppActor) return null;
    const suppAuras = suppActor.system?.signatureAuras || [];
    const found = suppAuras.find(a => a.id === auraId);
    return found ? foundry.utils.deepClone(found) : null;
  }

  /**
   * Count how many tokens in a notes string name the given attribute key.
   * Tokenized (split on non-letters) so "Magic" doesn't substring-match
   * "ag"/"ma". Accepts abbreviations ("FO") and full names ("Force").
   */
  _notesMentionAttribute(notes, key) {
    const fullNames = {
      ag: "agility", fo: "force", te: "tenacity", in: "insight",
      sc: "scholarship", pe: "personality", ma: "magic"
    };
    const full = fullNames[key] || key;
    let count = 0;
    for (const token of String(notes).toLowerCase().split(/[^a-z]+/)) {
      if (token === key || token === full) count++;
    }
    return count;
  }

  /**
   * Active aura whose benefits apply to THIS actor. Infusion (auras.txt:205)
   * sends the aura's effects to an ally: the user pays the costs but gains no
   * benefits — so bonus consumers (Sparking, Powerful Aura, skill effects)
   * must use this instead of _getActiveAura.
   */
  _getSelfBenefitAura(system) {
    const aura = this._getActiveAura(system);
    if (!aura) return null;
    const hasInfusion = (aura.advantages || []).some(a => a.name === "Infusion");
    return hasInfusion ? null : aura;
  }

  _isConditionActive(system, id) {
    if (["impaired", "fatigued"].includes(id) && ignoresSaiyanPenalties093(system)) return false;
    const c = effectiveCondition(system, id);
    return c ? c.active : false;
  }

  _getConditionStacks(system, id) {
    if (["impaired", "fatigued"].includes(id) && ignoresSaiyanPenalties093(system)) return 0;
    const c = effectiveCondition(system, id);
    return (c && c.active) ? (c.stacks || 1) : 0;
  }

  /**
   * Unified buff total: scan both manual custom buffs and auto-derived buffs.
   * Formula per buff: flat + (bT × baseTier) + (T × tier)
   * Returns the fully-scaled total — callers should NOT multiply by tier.
   *
   * @param {object} system - The actor's system data
   * @param {string} effectName - The effect name to match (e.g. "Max Life Points", "Strike")
   * @returns {number} The total buff value (already tier-scaled)
   */
  // ============================================================
  // Absorption helpers (Insatiable / Pursuit of Perfection)
  // ============================================================

  /** Insatiable Manifested Power active (catalogKey "insatiable") */
  _hasInsatiableActive(system) {
    return (system.transformations || []).some(t => t.active && t.catalogKey === "insatiable");
  }

  /** Pursuit of Perfection option from Genetic Splicing trait */
  _hasPursuitOfPerfection(system) {
    const GENETIC_SPLICING_ID = "535d352a96774d48";
    const sel = system.racialOptionSelections?.[GENETIC_SPLICING_ID];
    const raw = sel?.["1"] ?? sel?.[1] ?? system.geneticSplicingOption ?? "";
    return String(raw).toLowerCase().includes("perfection");
  }

  /**
   * Max number of Absorbed Characters allowed:
   *  - Insatiable active → 1 (overrides everything)
   *  - Pursuit of Perfection (without Insatiable) → 2
   *  - Otherwise → baseTier
   */
  _getAbsorptionLimit(system) {
    if (this._hasInsatiableActive(system)) return 1;
    if (this._hasPursuitOfPerfection(system)) return 2;
    return system.baseTier || 1;
  }

  /**
   * Whether to block gained abilities (sigs/auras/uniques/transforms/secondary trait)
   * from absorbed characters. Pursuit of Perfection alone restricts to attribute mods only;
   * Insatiable lifts that restriction when both are present.
   */
  _blockGainedAbilities(system) {
    return this._hasPursuitOfPerfection(system) && !this._hasInsatiableActive(system);
  }

  _getBuffTotal(system, effectName) {
    const tier = system.tier || 1;
    const baseTier = system.baseTier || 1;
    const key = buffEffectKey(effectName);
    if (!key) return 0;
    const kiCost = uses093(system) && effectName.startsWith("Ki Point Cost ");
    let total = 0;
    for (const buffs of [system.customBuffs, system._linkedCustomBuffs ?? linkedCatalogBuffs(this, system), system._derivedBuffs]) {
      for (const buff of buffs || []) {
        if (buff.active && !conditionalBuff(buff) && buffEffectKey(buff.effect) === key) {
          const scale = kiCost && buff.T > 0 ? baseTier : tier;
          total += buffAmount(buff, scale, baseTier);
        }
      }
    }
    return total;
  }

  // =============================================================
  // Derived Buff Generation
  // =============================================================

  /**
   * Auto-generate virtual buff entries from active talents, combat states,
   * and maneuvers. Stored in system._derivedBuffs and scanned by _getBuffTotal
   * alongside manual custom buffs.
   *
   * Each entry uses the same {effect, flat, bT, T} structure as custom buffs.
   * The "source" field is for debugging/display only.
   */
  _generateDerivedBuffs(system) {
    const buffs = [];
    const talents = system._martialTalents ?? system.talents ?? [];

    // --- Combat State Buffs ---

    // Sparking Aura type: +1(T) to ALL Combat Rolls (auras.txt:54). Benefit —
    // skipped with Infusion. The FO/MA modifier half of the effect lives in
    // _calculateAttributeModifiers. DV stays untouched (not a Combat Roll).
    {
      const benefitAura = this._getSelfBenefitAura(system);
      if (benefitAura?.type === "Sparking") {
        for (const eff of ["Strike", "Dodge", "Wound"]) {
          buffs.push({ active: true, effect: eff, T: 1, bT: 0, flat: 0, source: "Sparking Aura" });
        }
      }
      // Push Through It: +1(T) Wound Rolls per rank of Tiring on this aura
      if (benefitAura && (benefitAura.advantages || []).some(a => a.name === "Push Through It")) {
        let tiringRanks = 0;
        for (const dis of (benefitAura.disadvantages || [])) {
          if (dis.name === "Tiring") tiringRanks += (dis.ranks || 1);
        }
        if (tiringRanks > 0) {
          buffs.push({ active: true, effect: "Wound", T: tiringRanks, bT: 0, flat: 0, source: "Push Through It" });
        }
      }
      // Defiant Aura: +1(T) Combat Rolls while below the Critical (R1),
      // Injured (R2) or Bruised (R3) Health Threshold (auras.txt)
      if (benefitAura) {
        const hs = system.status?.healthStatus || "healthy";
        for (const adv of (benefitAura.advantages || [])) {
          if (adv.name !== "Defiant Aura") continue;
          const r = adv.ranks || 1;
          const gate = r >= 3 ? ["bruised", "injured", "critical"]
            : r === 2 ? ["injured", "critical"] : ["critical"];
          if (gate.includes(hs)) {
            for (const eff of ["Strike", "Dodge", "Wound"]) {
              buffs.push({ active: true, effect: eff, T: 1, bT: 0, flat: 0, source: "Defiant Aura" });
            }
          }
        }
      }
    }

    // Player Minion: Weakness fallback (−2 Combat Rolls at bT1) + Combat-Roll
    // Minion Traits (Trained +1/copy, No-Good −2(bT))
    if (system.minion?.enabled) {
      const mTraits = system.minion.traits || [];
      if (system._masterMartialLevel === 1 || system._masterMartialLevel === 2) {
        for (const effect of ["Strike", "Wound", "Dodge", "Soak"]) {
          buffs.push({ active: true, effect, flat: -1, bT: 0, T: 0, source: "Path to Power" });
        }
      }
      if (system._minionWeakPenalty) {
        for (const eff of ["Strike", "Dodge", "Wound"]) {
          buffs.push({ active: true, effect: eff, flat: -system._minionWeakPenalty, bT: 0, T: 0, source: "Minion Weakness (bT 1)" });
        }
      }
      const mTrained = mTraits.filter(t => t === "mt_trained_000014").length;
      if (mTrained > 0) {
        for (const eff of ["Strike", "Dodge", "Wound"]) {
          buffs.push({ active: true, effect: eff, flat: mTrained, bT: 0, T: 0, source: "Trained Minion" });
        }
      }
      if (mTraits.includes("mt_no_good_000012")) {
        for (const eff of ["Strike", "Dodge", "Wound"]) {
          buffs.push({ active: true, effect: eff, bT: -2, T: 0, flat: 0, source: "No-Good Minion" });
        }
      }
      // Minion Class (Commander MP) roll effects — Z resolved from the Master
      const mcZ = system._minionZ || 0;
      const mcOpt = system._minionClassOpt || "";
      if (mcOpt.includes("pretty")) {
        const peBonus = Math.ceil((system.attributes?.pe?.totalScore ?? 0) / 4);
        if (peBonus > 0) {
          for (const eff of ["Strike", "Dodge", "Wound"]) {
            buffs.push({ active: true, effect: eff, flat: peBonus, bT: 0, T: 0, source: "Minion Class (Pretty One)" });
          }
        }
        if (mcZ > 0) {
          buffs.push({ active: true, effect: "Strike", flat: mcZ, bT: 0, T: 0, source: "Minion Class (Pretty One, Z)" });
          buffs.push({ active: true, effect: "Dodge", flat: mcZ, bT: 0, T: 0, source: "Minion Class (Pretty One, Z)" });
        }
      }
      if (mcOpt.includes("big tough") && mcZ > 0) {
        buffs.push({ active: true, effect: "Wound", flat: mcZ, bT: 0, T: 0, source: "Minion Class (Big Tough, Z)" });
      }
      if (system._minionAscended && mcZ > 0) {
        for (const eff of ["Strike", "Dodge", "Wound"]) {
          buffs.push({ active: true, effect: eff, flat: mcZ, bT: 0, T: 0, source: "Minion Class (Ascended, Z)" });
        }
      }
    }

    // Evasive Stance: +1(T) Dodge Rolls (fighting-styles.txt)
    if (system.combatStates?.evasiveStance) {
      buffs.push({ active: true, effect: "Dodge", T: 1, bT: 0, flat: 0, source: "Evasive Stance" });
    }

    // Drunk: -1(T) to all Combat Rolls (special-states.txt)
    if (system.combatStates?.drunk) {
      for (const eff of ["Strike", "Dodge", "Wound"]) {
        buffs.push({ active: true, effect: eff, T: -1, bT: 0, flat: 0, source: "Drunk" });
      }
    }

    // --- Talent Buffs ---

    // Valor of the Dragon Team: +1(T) Combat Rolls below Bruised (talents.txt)
    const isBelowBruised = system.status?.healthStatus && system.status.healthStatus !== "healthy";
    if (talents.includes("valor_of_the_dragon_team") && isBelowBruised) {
      for (const eff of ["Strike", "Dodge", "Wound"]) {
        buffs.push({ active: true, effect: eff, T: 1, bT: 0, flat: 0, source: "Valor of the Dragon Team" });
      }
    }

    // Lord of Balance: +1(T) Strike/Dodge, +2(T) Wound when FO=MA and AG=TE (talents.txt)
    const foScore = system.attributes.fo?.score ?? 0;
    const maScore = system.attributes.ma?.score ?? 0;
    const agScore = system.attributes.ag?.score ?? 0;
    const teScore = system.attributes.te?.score ?? 0;
    if (talents.includes("lord_of_balance") && foScore === maScore && agScore === teScore) {
      buffs.push({ active: true, effect: "Strike", T: 1, bT: 0, flat: 0, source: "Lord of Balance" });
      buffs.push({ active: true, effect: "Dodge", T: 1, bT: 0, flat: 0, source: "Lord of Balance" });
      buffs.push({ active: true, effect: "Wound", T: 2, bT: 0, flat: 0, source: "Lord of Balance" });
    }

    // Balanced Warrior: +FO_Score to Wound when FO=MA (talents.txt)
    if (talents.includes("balanced_warrior") && foScore === maScore) {
      buffs.push({ active: true, effect: "Wound", flat: Math.max(foScore, maScore), bT: 0, T: 0, source: "Balanced Warrior" });
    }

    // Balanced Mind: +1(bT) Combat Rolls when PE=SC (talents.txt)
    const peScore = system.attributes.pe?.score ?? 0;
    const scScore = system.attributes.sc?.score ?? 0;
    if (talents.includes("balanced_mind") && peScore === scScore && peScore > 0) {
      buffs.push({ active: true, effect: "Strike", bT: 1, T: 0, flat: 0, source: "Balanced Mind" });
      buffs.push({ active: true, effect: "Dodge", bT: 1, T: 0, flat: 0, source: "Balanced Mind" });
      buffs.push({ active: true, effect: "Wound", bT: 1, T: 0, flat: 0, source: "Balanced Mind" });
    }

    // Martial Focus — Honed Skill second effect: per Health Threshold below,
    // Crane +1(T) Strike / Wolf +1(T) Dodge / Dragon +2(T) Wound. While
    // Martial Mastery is also active, these bonuses are doubled (its L9 note).
    {
      const mfStyle = system._mfStyle;
      const mfThresholds = system.thresholds?.crossedCount || 0;
      if (mfStyle && mfThresholds > 0) {
        const mmActive = (system.transformations || []).some(t => t?.active && t?.catalogKey === "martial_mastery");
        const mult = mmActive ? 2 : 1;
        if (mfStyle === "Crane Style") buffs.push({ active: true, effect: "Strike", T: mfThresholds * mult, bT: 0, flat: 0, source: "Martial Focus (Crane)" });
        if (mfStyle === "Wolf Style") buffs.push({ active: true, effect: "Dodge", T: mfThresholds * mult, bT: 0, flat: 0, source: "Martial Focus (Wolf)" });
        if (mfStyle === "Dragon Style") buffs.push({ active: true, effect: "Wound", T: 2 * mfThresholds * mult, bT: 0, flat: 0, source: "Martial Focus (Dragon)" });
      }
    }

    // Patient Fighter L2: +1(T) Combat Rolls while you have the lowest Initiative
    if (talents.includes("patient_fighter") && system._isLowestInitiative) {
      for (const eff of ["Strike", "Dodge", "Wound"]) {
        buffs.push({ active: true, effect: eff, T: 1, bT: 0, flat: 0, source: "Patient Fighter (Lowest Initiative)" });
      }
    }

    // Jump Start: +1(bT) Wound while NOT Holding Back (0 Holding Back stacks)
    if (talents.includes("jump_start") && (system.tracking?.holdingBackStacks || 0) === 0) {
      buffs.push({ active: true, effect: "Wound", bT: 1, T: 0, flat: 0, source: "Jump Start (Not Holding Back)" });
    }

    // Cruel Intentions (Arcosian): +1(T) Wound per Cruelty Stack (max 3, or 6
    // with Super Evolution active; stacks lost at the end of your turns).
    {
      const cruelty = Math.min(DBUActor.getCrueltyMax(system), system.tracking?.crueltyStacks || 0);
      if (cruelty > 0 && (system.racialTraits || []).includes("db303ead803660ff")) {
        buffs.push({ active: true, effect: "Wound", T: cruelty, bT: 0, flat: 0, source: "Cruelty Stacks" });
      }
    }

    // --- Maneuver Buffs ---

    // Hype Maneuver: +floor(PE_Score/2) to all Combat Rolls (special-maneuvers.txt)
    if (system.combatStates?.hypeActive) {
      const peScore = system.attributes.pe?.score ?? 0;
      const hypeVal = Math.floor(peScore / 2);
      for (const eff of ["Strike", "Dodge", "Wound"]) {
        buffs.push({ active: true, effect: eff, flat: hypeVal, bT: 0, T: 0, source: "Hype Maneuver" });
      }
    }

    // Analysis Maneuver: +floor(SC_Score/2) to Combat Rolls (special-maneuvers.txt)
    if (system.combatStates?.analysisActive) {
      const scScore = system.attributes.sc?.score ?? 0;
      const analysisVal = Math.floor(scScore / 2);
      for (const eff of ["Strike", "Dodge", "Wound"]) {
        buffs.push({ active: true, effect: eff, flat: analysisVal, bT: 0, T: 0, source: "Analysis" });
      }
    }

    // --- Active Temp Effects (activable automation engine) ---
    // Roll-stat effects become derived buffs; soak/defense are applied
    // separately after this call in _prepareCharacterData.
    const rollStatMap = { strike: ["Strike"], dodge: ["Dodge"], wound: ["Wound"], combatRolls: ["Strike", "Dodge", "Wound"] };
    for (const fx of (system.combatTabState?.activeTempEffects || [])) {
      const effects = rollStatMap[fx?.stat];
      if (!effects || !fx.amount) continue;
      for (const eff of effects) {
        buffs.push({ active: true, effect: eff, flat: fx.amount, bT: 0, T: 0, source: fx.source || "Activable" });
      }
    }

    system._derivedBuffs = buffs;
  }

  // =============================================================
  // Static Helpers
  // =============================================================

  /**
   * Resolve active gained transformations from OSF suppressedCharacterIds.
   * Returns array of transformation objects (cloned) that are in activeGainedTransformationIds.
   */
  static _getActiveGainedTransformations(system) {
    const fusion = system.fusion || {};
    if (!fusion.isFusion) return [];
    if (fusion.type !== "one-sided-absorption" && fusion.type !== "one-sided-possession") return [];
    const activeGainedIds = fusion.activeGainedTransformationIds || [];
    if (activeGainedIds.length === 0) return [];
    const results = [];
    for (const gainedKey of activeGainedIds) {
      const sepIdx = gainedKey.indexOf("_");
      if (sepIdx < 0) continue;
      const suppId = gainedKey.substring(0, sepIdx);
      const transId = Number(gainedKey.substring(sepIdx + 1));
      const suppActor = game.actors?.get(suppId);
      if (!suppActor) continue;
      const trans = (suppActor.system?.transformations || []).find(t => t.id === transId);
      if (trans) results.push(foundry.utils.deepClone(trans));
    }
    return results;
  }

  /**
   * Parse attribute bonus strings: "+2", "+1(T)", "+1(bT)", "–"
   */
  static parseAttrBonus(val, tier, baseTier, grade = 0) {
    if (!val || val === "–" || val === "-" || val === "—") return 0;
    const str = String(val).trim();
    // "G(T)" / "+G(bT)" — scales with the transformation's Grade (Graded
    // forms: Giant Form, Crusher Form, Great Namekian). Previously parsed
    // silently to 0.
    const gMatch = str.match(/^\+?\s*G\s*\((bT|T)\)$/i);
    if (gMatch) return (grade || 0) * (/bt/i.test(gMatch[1]) ? (baseTier || tier) : tier);
    const bTMatch = str.match(/([+-]?\d+)\s*\(bT\)/i);
    if (bTMatch) return parseInt(bTMatch[1]) * (baseTier || tier);
    const tMatch = str.match(/([+-]?\d+)\s*\(T\)/i);
    if (tMatch) return parseInt(tMatch[1]) * tier;
    const num = parseInt(str);
    return isNaN(num) ? 0 : num;
  }

  // =============================================================
  // Static Data Tables
  // =============================================================

  static RACIAL_LIFE_MODIFIERS = {
    saiyan: 3, earthling: 4, namekian: 5, android: 4, bioAndroid: 3, majin: 3,
    arcosian: 3, shinjin: 4, cerealian: 3, neoTuffle: 4,
    nekoMajin: 4, shadowDragon: 7, undead: 1,
    customSpecies: 3
  };

  static RACIAL_SAVES = {
    saiyan: "corporeal", earthling: "morale", namekian: "corporeal",
    android: "cognitive", bioAndroid: "corporeal", majin: "morale",
    arcosian: "corporeal", shinjin: "cognitive", cerealian: "impulsive",
    neoTuffle: "cognitive", nekoMajin: "cognitive", shadowDragon: "morale",
    undead: "corporeal",
    customSpecies: "corporeal"
  };

  static SIZE_DATA = {
    nano: { meleeExtra: 0, speedMod: -6, defenseMod: 3, soakMod: -3, squares: "1" },
    tiny: { meleeExtra: 0, speedMod: -3, defenseMod: 2, soakMod: -2, squares: "1" },
    small: { meleeExtra: 0, speedMod: 0, defenseMod: 1, soakMod: -1, squares: "1" },
    medium: { meleeExtra: 0, speedMod: 0, defenseMod: 0, soakMod: 0, squares: "1" },
    large: { meleeExtra: 0, speedMod: 0, defenseMod: -1, soakMod: 1, squares: "1" },
    enormous: { meleeExtra: 1, speedMod: 3, defenseMod: -2, soakMod: 2, squares: "2×2" },
    gigantic: { meleeExtra: 3, speedMod: 6, defenseMod: -3, soakMod: 3, squares: "4×4" },
    colossal: { meleeExtra: 6, speedMod: 10, defenseMod: -5, soakMod: 5, squares: "7×7" }
  };

  static SIZE_ORDER = ["nano", "tiny", "small", "medium", "large", "enormous", "gigantic", "colossal"];

  /**
   * Maximum Cruelty Stacks (Cruel Intentions): 3 by default; Super Evolution
   * raises it to 6 while active ("Increase your maximum number of Cruelty
   * Stacks to 6", super-evolution.txt:70).
   */
  static getCrueltyMax(system) {
    const all = [...(system.transformations || []), ...(system._gainedActiveTransformations || [])];
    return all.some(t => t?.active && t?.catalogKey === "super_evolution") ? 6 : 3;
  }

  /**
   * Unification (Unify Maneuver): snapshot entries for this Primary Character's
   * Secondary Characters. Uses stored snapshots — the secondary actors may no
   * longer exist in the world ("stop existing as an individual character").
   */
  static getUnificationSecondaries(system) {
    const f = system.fusion || {};
    if (!f.isFusion || f.type !== "unification") return [];
    const snaps = f.unifySecondaries || {};
    return (f.secondaryCharacterIds || [])
      .map(id => snaps[id] ? { id, ...snaps[id] } : null)
      .filter(Boolean);
  }

  /**
   * Shapeshift Unique Ability active-effects state, or null when inactive
   * or the character doesn't own the Shapeshift UA.
   */
  static getShapeshiftState(system) {
    const st = system.transformationMeta?.shapeshiftState;
    if (!st?.active) return null;
    if (!(system.uniqueAbilities || []).some(u => u.abilityKey === "shapeshift")) return null;
    return st;
  }

  // =============================================================
  // Battle Jacket Methods
  // =============================================================

  _prepareBattleJacketData(system) {
    // Clamp LP/KP to max
    if (system.lp.value > system.lp.max) system.lp.value = system.lp.max;
    if (system.kp.value > system.kp.max) system.kp.value = system.kp.max;
  }

  _applyBattleJacketPiloting(system) {
    if (!system.isPiloting || !system.pilotedJacketId) return;

    const bjActor = game.actors?.get(system.pilotedJacketId);
    if (!bjActor || bjActor.type !== "battleJacket" || bjActor.system.pilotId !== this.id) return;

    const bjSys = bjActor.system;

    // Store pre-piloting values for debugging and potential future "Your Stats vs Jacket" display
    system._prePilotingStats = {
      awareness: system.aptitudes?.awareness,
      haste: system.aptitudes?.haste,
      soak: system.status?.soak,
      defenseValue: system.aptitudes?.defenseValue,
      damageReduction: system.status?.damageReduction,
      normalSpeed: system.status?.normalSpeed,
      boostedSpeed: system.status?.boostedSpeed,
      tier: system.tier
    };

    // Override combat stats with BJ values
    if (system.aptitudes) {
      system.aptitudes.awareness = bjSys.awareness ?? 0;
      system.aptitudes.haste = bjSys.haste ?? 0;
      system.aptitudes.defenseValue = bjSys.defenseValue ?? 0;
    }
    if (system.status) {
      system.status.soak = bjSys.soak ?? 0;
      system.status.damageReduction = bjSys.damageReduction ?? 0;
      system.status.normalSpeed = bjSys.normalSpeed ?? 0;
      system.status.boostedSpeed = bjSys.boostedSpeed ?? 0;
      system.status.currentSize = bjSys.effectiveSizeCategory || "enormous";
    }

    // Store BJ-specific values on system for display
    system._bjMight = bjSys.might ?? 0;
    system._bjTier = bjSys.jacketTier ?? 1;

    // Override Tier with JT for (T)/(bT) scaling
    system.tier = bjSys.jacketTier ?? system.tier;

    // Battle Jacket Penalty: -2(JT) to Combat Rolls
    const hasExpertPilot = (system._martialTalents ?? system.talents ?? []).includes("expertPilot");
    if (!hasExpertPilot) {
      system._bjPenalty = 2 * (bjSys.jacketTier ?? 1);
      system._bjPenaltyApplied = true;
    } else {
      system._bjPenalty = 0;
      system._bjPenaltyApplied = false;
    }

    // Store BJ reference for template access
    system._pilotedJacket = {
      id: bjActor.id,
      name: bjActor.name,
      img: bjActor.img,
      lp: bjSys.lp,
      kp: bjSys.kp,
      jacketTier: bjSys.jacketTier,
      healthThresholds: bjSys.healthThresholds,
      weakPoints: bjSys.weakPoints,
      might: bjSys.might,
      awareness: bjSys.awareness,
      haste: bjSys.haste,
      soak: bjSys.soak,
      defenseValue: bjSys.defenseValue,
      damageReduction: bjSys.damageReduction,
      normalSpeed: bjSys.normalSpeed,
      boostedSpeed: bjSys.boostedSpeed,
      effectiveSizeCategory: bjSys.effectiveSizeCategory,
      installedModules: bjSys.installedModules,
      frameUniqueModule: bjSys.frameUniqueModule,
      engineUniqueModule: bjSys.engineUniqueModule,
      signatureTechniques: bjSys.signatureTechniques || [],
      signatureAuras: bjSys.signatureAuras || [],
      uniqueAbilities: bjSys.uniqueAbilities || []
    };
  }
}
