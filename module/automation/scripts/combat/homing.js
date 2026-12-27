import { rollBreakdown } from "../../../helpers/roll-breakdown.mjs";
import { profileRoll093 } from "../../../rules/profiles-v093.mjs";
import { finishDefense } from "../core/private-rolls.js";
import { rollScore } from "./roll-score.js";

export function homingRanks093(source) {
  if (!source?.key?.startsWith("tech_")) return 0;
  const advantage = source.advantages?.find(entry => entry.name === "Homing");
  return advantage ? Math.min(3, Math.max(0, Math.trunc(Number(advantage.ranks ?? 1) || 0))) : 0;
}

export function attackAfterHoming(attack, key) {
  const strike = attack.homingTargets?.[key]?.strike;
  return strike ? { ...attack, ...strike } : attack;
}

export async function rollHoming(attack, targetsAndDefenses, extraCrit) {
  const setup = attack.homing;
  const homingTargets = {};
  const homingRollData = [];
  if (attack.hasAoE) return { homingTargets, homingRollData };
  for (const { key, outcome, rules093 } of targetsAndDefenses) {
    if (!["dodge", "parry", "crossCounter"].includes(outcome?.defenseType) || !Number.isFinite(outcome.total)) continue;
    if (!finishDefense(attack, outcome, rules093).success) continue;

    const attempts = [];
    let strike = null;
    for (let miss = 1; miss <= setup.ranks; miss++) {
      const result = await rollScore(setup.strikeFormula, setup.strikeLinkMode, setup.strikeExtra, setup,
        (natural, faces) => {
          const options = { strikeNatural: natural, faces, strikeCT: attack.strikeCT,
            strikeBotchThreshold: attack.strikeBotchThreshold, targetingBonus: attack.targetingBonus,
            damageCat: setup.damageCategory };
          const result = profileRoll093(attack.profile, options);
          return extraCrit?.promote("strike", result.natural, attack.strikeCT)
            ? profileRoll093(attack.profile, { ...options, strikeCT: attack.strikeCT - 1 }) : result;
        }, roll => extraCrit?.reroll?.(roll, "Strike") ?? roll);
      const bonus = miss * attack.attackerTier;
      const pinpoint = setup.pinpointBase || 0;
      const total = result.total + (setup.strikeFlatAdjustment || 0) + bonus + (result.critical ? pinpoint : 0);
      const rolls = [result.roll, result.criticalRoll, result.extra].filter(Boolean);
      attempts.push({ bonus, total, breakdown: rollBreakdown(rolls, total) });
      homingRollData.push(...rolls.map(roll => roll.toJSON()));
      if (!finishDefense({ ...attack, strikeTotal: total }, outcome, rules093).success) {
        strike = {
          strikeTotal: total, strikeNatural: result.natural, strikeCritical: result.critical, strikeBotch: result.botch,
          targetingAdjustment: result.targetingAdjustment, pinpointInsight: result.critical ? pinpoint * 2 : pinpoint,
          damageCategory: result.damageCat, damageCat: result.damageCat
        };
        break;
      }
    }
    homingTargets[key] = { attempts, strike };
  }
  return { homingTargets, homingRollData };
}
