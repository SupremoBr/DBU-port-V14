import { rollScore } from "./roll-score.js";
import { attackAfterHoming } from "./homing.js";
import { rollBreakdown } from "../../../helpers/roll-breakdown.mjs";
import { combinationDefenseScore, combinationWoundBonus, PROFILES_093, profileRoll093 } from "../../../rules/profiles-v093.mjs";
import { finishDefense } from "../core/private-rolls.js";

export async function rollCombination(attack, targetsAndDefenses, extraCrit) {
  const setup = attack.combination;
  const targets = {};
  const combinationRollData = [];
  let hit = false;
  let extraStrikeCritical = !!attack.extraStrikeCritical;
  for (const { key, outcome, rules093 } of targetsAndDefenses) {
    if (!outcome) continue;
    // Power Flare contests Wound, so it can only be resolved after Wound exists.
    if (outcome.defenseType !== "powerFlare" && !finishDefense(attackAfterHoming(attack, key), outcome, rules093).damageDefense) continue;
    hit = true;
    const defenseScore = combinationDefenseScore(outcome);
    if (defenseScore === null) continue;
    const totals = [];
    const breakdowns = [];
    for (let i = 0; i < PROFILES_093.Combination.additionalStrikeChecks + (setup.extraChecks || 0); i++) {
      const strike = await rollScore(setup.strikeFormula, setup.strikeLinkMode, setup.strikeExtra, setup,
        (natural, faces) => {
          const result = profileRoll093("Combination", { strikeNatural: natural, faces, strikeCT: attack.strikeCT,
            strikeBotchThreshold: attack.strikeBotchThreshold, targetingBonus: attack.targetingBonus });
          if (extraCrit?.promote("strike", result.natural, attack.strikeCT)) result.critical = true;
          return result;
        }, roll => extraCrit?.reroll?.(roll, "Strike") ?? roll);
      if (strike.critical) extraStrikeCritical = true;
      const total = strike.total + (setup.strikeFlatAdjustment || 0);
      const rolls = [strike.roll, strike.criticalRoll, strike.extra].filter(Boolean);
      totals.push(total);
      breakdowns.push(rollBreakdown(rolls, total));
      combinationRollData.push(...rolls.map(roll => roll.toJSON()));
    }
    const bonus = combinationWoundBonus(totals, defenseScore, attack.attackerTier);
    targets[key] = { totals, defenseScore, bonus, breakdowns };
  }
  if (!hit) return { attackData: { combinationMissed: true }, revealData: {} };

  const woundSetup = attack.isReflect || setup.woundCritFormula
    ? { critFormula: setup.woundCritFormula, botchPenalty: setup.woundBotchPenalty ?? setup.botchPenalty } : setup;
  const kata = !attack.strikeCritical && extraStrikeCritical && extraCrit?.kata;
  const wound = await rollScore(setup.woundFormula + (kata ? "+" + kata : ""), setup.woundLinkMode, setup.woundExtra, woundSetup,
    natural => ({ natural, critical: natural >= attack.woundCT || !!extraCrit?.promote("wound", natural, attack.woundCT),
      botch: attack.woundBotchThreshold > 0 && natural <= attack.woundBotchThreshold }),
    roll => extraCrit?.reroll?.(roll, "Wound") ?? roll);
  return {
    attackData: {
      ...(extraStrikeCritical ? { extraStrikeCritical } : {}), combinationTargets: targets, baseWoundTotal: wound.total, woundNatural: wound.natural,
      woundCritical: wound.critical, woundBotch: wound.botch, woundBonusTotal: wound.extra?.total || 0
    },
    revealData: {
      combinationRollData, woundRollData: wound.roll.toJSON(), woundCritRollData: wound.criticalRoll?.toJSON(),
      woundExtraRollData: wound.extra?.toJSON()
    }
  };
}

export function attackForResolvedTarget(attack, key) {
  const bonus = attack.combinationTargets?.[key]?.bonus;
  const result = attackAfterHoming(attack, key);
  return bonus ? { ...result, woundTotal: result.woundTotal + bonus } : result;
}
