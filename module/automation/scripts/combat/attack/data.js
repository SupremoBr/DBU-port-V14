import { homingRanks093 } from "../homing.js";
import { pinpointInsight093 } from "../../../../rules/profiles-v093.mjs";
import { uses093 } from "../../../../rules/v093.mjs";
import { magnitudeLabel } from "../../area-attack.js";
import { participantReference } from "../../core/token-identity.js";
import { DBU_ATTACK_VERSION } from "./common.js";

export function buildAttackData({ actor, attackerToken, context, choice, targets, modifiers, costs, bonuses, rolls, messageId }) {
  const {
    chargeState, chargeReleaseActive, tier, baseTier, preExistingDimStacks, preExistingDimPenalty,
    selection, selected, source
  } = choice;
  const { targetTokens, areaSpec, chosenShape, chosenMagnitude, areaMode, areaEnabled, areaResolution } = targets;
  const { originalDamageCategory, damageCategoryAdjusted, bonusCharges, wager, draining } = modifiers;
  const { attackKiCost } = costs;
  const { manualStrikeBonus } = bonuses;
  const {
    chosenDamageCategory, combination, strikeRoll, strikeNat, woundNat, actualAttackNum,
    dimDefaultStacks, dimDefaultPenalty, dimUsedStacks, dimUsedPenalty, strikeBonus, woundBonus,
    defaultStrikeCT, defaultWoundCT, strikeCT, woundCT, strikeBotchThreshold, woundBotchThreshold,
    profileRoll, strikeCrit, woundCrit, strikeBotch, woundBotch, critFormula, botchPenalty,
    isPinpoint, pinpointInsight, strikeTotal, woundTotal, strikeDisplayFormula, woundOriginalFormula
  } = rolls;
  const reflectProfileInfo = CONFIG.DBU?.profileData?.[source.profile] || source.profileInfo || {};
  const reflectAdvantages = Array.isArray(source.advantages) ? source.advantages : [];
  const attackHasAoE = !!areaEnabled
    || /\bAoE\b/i.test(String(reflectProfileInfo?.range || source.profileRange || ""))
    || reflectAdvantages.some(adv => /widespread assault/i.test(String(adv?.name || adv || "")));
  const selectedWeapon = source.weaponId ? actor.items.get?.(source.weaponId) : null;
  const followUpAdvantages = reflectAdvantages.filter(advantage => [
    "Condition", "Forceful Launch", "Hefty Stagger", "Knockback", "Penetration",
    "Pinpoint Precision", "Precise Strike", "Staggering Attack"
  ].includes(advantage.name)).map(({ name, ranks, notes }) => ({ name, ranks: ranks || 1, notes: notes || "" }));
  const suddenBlast = reflectAdvantages.some(adv => /sudden blast/i.test(String(adv?.name || adv || "")));

  const homingRanks = uses093(actor.system) && selection.useHoming && !attackHasAoE && !areaSpec.isAoE
    ? homingRanks093(source) : 0;

  return {
    version: DBU_ATTACK_VERSION,
    createdAt: Date.now(),
    combatId: choice.combat?.id || null,
    combatRound: Number(choice.combat?.round || 0),

    attackerId: actor.id,
    attackerTokenId: attackerToken.id,
    attackerName: actor.name,
    attackerTier: tier,
    attackerBaseTier: baseTier,

    attackName: source.name,
    sourceKey: source.key,
    sourceGroup: selected.group,

    strikeTotal,

    // v11.5 — o Inicializador 6.6 usa o Wound base para recalcular
    // United Attack sem acumular o bônus duas vezes.
    baseWoundTotal: woundTotal,
    woundTotal,
    unitedAttackBonus: 0,
    unitedAttackContributions: [],
    unitedAttackLocked: false,

    originalAttackMessageId: messageId,

    strikeNatural: profileRoll?.natural ?? strikeNat,
    targetingBonus: source.targetingBonus || 0,
    targetingAdjustment: profileRoll?.targetingAdjustment,
    woundNatural: woundNat,

    fighter: modifiers.fighter,
    foundation: source.foundation || "",
    profile: source.profile || "",
    profileRules093: uses093(actor.system),
    followUpAdvantages,
    calledShot: !!selection.calledShot,
    staggeringWeapon: !!selectedWeapon && (source.weaponCategory === "bludgeoning"
      || selectedWeapon.system.qualities?.some(quality => quality.qualityKey === "staggering")),
    weaponCategory: source.weaponCategory,
    pinpointInsight,
    armorPiercing: isPinpoint && source.advantages?.some(advantage => advantage.name === "Armor-Piercing"),
    ...(homingRanks ? { homing: {
      ranks: homingRanks,
      strikeFormula: strikeRoll.formula,
      strikeLinkMode: source.twinLinked === "strike" ? "high" : source.deadLinked === "strike" ? "low" : "",
      strikeExtra: manualStrikeBonus.translated || "",
      strikeFlatAdjustment: preExistingDimPenalty + dimDefaultPenalty - dimUsedPenalty,
      critFormula, botchPenalty,
      damageCategory: selection.damageCategory || originalDamageCategory,
      pinpointBase: isPinpoint ? pinpointInsight093(actor.system, false) : 0
    } } : {}),
    ...(combination ? { combination: {
      ...combination,
      woundFormula: combination.woundFormula + (rolls.kata ? "+" + rolls.kata : ""),
      woundCritFormula: rolls.woundCritFormula,
      critFormula,
      botchPenalty,
      strikeFlatAdjustment: preExistingDimPenalty + dimDefaultPenalty - dimUsedPenalty,
      extraChecks: Number(!!selection.combination) + Math.min(3, Math.max(0, Math.trunc(Number(source.advantages?.find(advantage => advantage.name === "Alotta Lotta Attacks")?.ranks) || 0))),
      strikeExtra: manualStrikeBonus.translated || "",
      woundExtra: woundBonus.translated || ""
    } } : {}),

    damageCategory: chosenDamageCategory,
    damageCat: chosenDamageCategory,
    originalDamageCategory,
    damageCategoryAdjusted,

    energyCharges: Number(source.energyCharges || 0) + bonusCharges,
    drainingAttack: draining,
    minionDestroyer: uses093(actor.system) && source.key?.startsWith("tech_")
      && reflectAdvantages.some(row => row.name === "Minion Destroyer") ? source.damageAttribute : undefined,
    determined: uses093(actor.system) && !!actor.system.combatStates?.determined,
    powerShot: Number(source.powerShot || 0),

    kiCost: attackKiCost,
    wager,

    gif: selected.gif,
    visualMacro: selected.visual,

    // Modificadores situacionais.
    attackNumber: actualAttackNum,

    manualStrikeFormula: strikeBonus.raw,
    manualStrikeTranslated: strikeBonus.translated,
    strikeBonusTotal: strikeBonus.total,

    manualWoundFormula: woundBonus.raw,
    manualWoundTranslated: woundBonus.translated,
    woundBonusTotal: woundBonus.total || 0,

    defaultStrikeCT,
    strikeCT,
    strikeCTModifier: Number(selection.strikeCTMod || 0),

    defaultWoundCT,
    woundCT,
    woundCTModifier: Number(selection.woundCTMod || 0),

    strikeBotchThreshold,
    woundBotchThreshold,

    strikeCritical: strikeCrit,
    woundCritical: woundCrit,
    strikeBotch,
    woundBotch,

    diminishingDefaultBT: dimDefaultStacks,
    diminishingUsedBT: dimUsedStacks,
    diminishingDefaultPenalty: dimDefaultPenalty,
    diminishingUsedPenalty: dimUsedPenalty,
    diminishingPreExistingBT: preExistingDimStacks,
    diminishingPreExistingPenalty: preExistingDimPenalty,

    // Charging Assault — gravado também em action.charging para o DBU nativo.
    chargingAssault: !!selection.chargingAssault,

    // Energy Charge.
    energyChargeActive: !!chargeState,
    energyChargeRelease: chargeReleaseActive,
    energyChargeStateId: chargeState?.stateId || null,
    energyChargeDeclaredAttack: chargeState?.attackName || "",
    energyChargeGathered: Number(chargeState?.gatheredCharges || 0),
    energyChargeManeuverUses: Number(chargeState?.maneuverUses || 0),

    // v11.6 — dados necessários para revelar a carta somente após todas as defesas.
    strikeDisplayFormula,
    woundBaseFormula: woundOriginalFormula,
    woundDisplayFormula: woundBonus.raw
      ? `${woundOriginalFormula} [Extra ${woundBonus.raw}]`
      : woundOriginalFormula,
    secretCombat: true,

    isAreaAttack: !!areaEnabled || targetTokens.length > 1,
    areaAttack: areaResolution?.areaData || (areaEnabled ? {
      ...(targets.fireOrigin ? { origin: targets.fireOrigin } : {}),
      shape: chosenShape,
      magnitude: chosenMagnitude,
      magnitudeLabel: magnitudeLabel(chosenMagnitude),
      label: `${magnitudeLabel(chosenMagnitude)} ${chosenShape === "circle" ? "Sphere" : chosenShape === "cone" ? "Cone" : "Line"} AoE`,
      mode: areaMode,
      source: selection.areaUseTargets ? "current-targets" : "manual-no-template"
    } : null),
    hasAoE: attackHasAoE,
    reflectBlocked: attackHasAoE || suddenBlast,
    reflectBlockedReason: attackHasAoE
      ? "AoE"
      : suddenBlast
        ? "Sudden Blast"
        : "",

    // v11.12 — metadados para Standard Maneuvers que reutilizam o Attack Core.
    attackMode: String(context?.attackMode || ""),
    flatDamageBonus: Math.max(0, Math.trunc(Number(context?.flatDamageBonus) || 0)),
    flatDamageLabel: String(context?.flatDamageLabel || ""),
    throwHardness: Math.max(0, Math.trunc(Number(context?.throwHardness) || 0)),
    throwFeatureLabel: String(context?.throwFeatureLabel || ""),
    exploitSource: String(context?.exploitSource || ""),
    exploitPendingId: String(context?.exploitPendingId || ""),
    exploitRecoveryActorId: String(context?.exploitRecoveryActorId || ""),
    outOfSequence: String(context?.effectiveType || "") === "out-of-sequence",
    basicOnly: !!context?.basicOnly,

    attackerRef: participantReference(actor, attackerToken),
    targetRefs: targetTokens.filter(token => token?.actor).map(token => participantReference(token.actor, token)),
    targetActorIds: targetTokens
      .map(token => token.actor?.id)
      .filter(Boolean)
  };
}

export function logAttack(choice, modifiers, rolls) {
  const { chargeState, chargeReleaseActive, preExistingDimStacks, selection, source, selected } = choice;
  const { gif: attackGif, visual: visualMacroName } = selected;
  const { originalDamageCategory, damageCategoryAdjusted } = modifiers;
  const {
    chosenDamageCategory, strikeNat, woundNat, actualAttackNum, dimDefaultStacks, dimUsedStacks,
    strikeBonus, woundBonus, defaultStrikeCT, defaultWoundCT, strikeCT, woundCT, strikeBotchThreshold,
    woundBotchThreshold, strikeTotal, woundTotal
  } = rolls;
  console.log("==========================================");
  console.log(`DBU | Ataque v${DBU_ATTACK_VERSION}`);
  console.log("Ataque:", source.name);
  console.log("ATK #:", actualAttackNum);
  console.log("Strike natural:", strikeNat);
  console.log("Strike CT:", `${defaultStrikeCT} -> ${strikeCT}`);
  console.log("Strike Extra:", strikeBonus.raw || "Nenhum", "=", strikeBonus.total);
  console.log("Strike Botch até:", strikeBotchThreshold);
  console.log("Diminishing:", `${dimDefaultStacks}(bT) -> ${dimUsedStacks}(bT)`, "pré-embutido:", `${preExistingDimStacks}(bT)`);
  console.log("Strike final:", strikeTotal);
  console.log("Wound natural:", woundNat);
  console.log("Wound CT:", `${defaultWoundCT} -> ${woundCT}`);
  console.log("Wound Extra:", woundBonus.raw || "Nenhum", "=", woundBonus.total);
  console.log("Wound Botch até:", woundBotchThreshold);
  console.log("Wound base/final antes de United Attack:", woundTotal);
  console.log("Charging Assault:", !!selection.chargingAssault);
  console.log("Categoria de dano:", `${originalDamageCategory} -> ${chosenDamageCategory}`, damageCategoryAdjusted ? "(ajuste manual)" : "(original)");
  console.log("GIF:", attackGif || "Nenhum");
  console.log("Visual:", visualMacroName || "Nenhum");
  console.log("Energy Charge ativo:", !!chargeState);
  console.log("Energy Charge liberando:", chargeReleaseActive);
  if (chargeState) {
    console.log("Charge attack:", chargeState.attackName || chargeState.sourceKey);
    console.log("Charge EC reunidos:", Number(chargeState.gatheredCharges || 0));
  }
  console.log("==========================================");
}
