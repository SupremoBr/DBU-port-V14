import { offenseStacks, focused, nearCritical, talentActive } from '../../../../rules/character-options-v093.mjs';
import { weatherBotchThreshold } from "../../../../rules/region-environment-v093.mjs";
import { pinpointInsight093, profileRoll093 } from "../../../../rules/profiles-v093.mjs";
import { uses093 } from "../../../../rules/v093.mjs";
import { dbuClampInt } from "./common.js";

async function dbuRollBonus(prepared) {
  if (!prepared?.translated) {
    return {
      raw: prepared?.raw || "",
      translated: "",
      total: 0,
      roll: null
    };
  }

  const roll = new Roll(prepared.translated);
  await roll.evaluate();

  return {
    raw: prepared.raw,
    translated: prepared.translated,
    total: Number(roll.total || 0),
    roll
  };
}

function dbuRollFromData(data) {
  if (!data) return null;
  try {
    return Roll.fromData(data);
  } catch (error) {
    console.warn("DBU | Não consegui reconstruir Roll.fromData:", error);
    return null;
  }
}

function dbuNaturalFromRoll(roll) {
  return Number(roll?.dice?.[0]?.results?.[0]?.result ?? NaN);
}

async function dbuGetCustomCritRoll({ shouldCrit, originalCritData, sheet, tier, kind }) {
  if (!shouldCrit) return null;

  if (originalCritData) {
    const reused = dbuRollFromData(originalCritData);
    if (reused) return reused;
  }

  if (typeof sheet?._critExtraFormula !== "function") return null;

  const formula = sheet._critExtraFormula(tier, kind);
  if (!formula) return null;

  const roll = new Roll(formula);
  await roll.evaluate();
  return roll;
}

export async function resolveAttackRolls({ actor, sheet, choice, modifiers, bonuses, reveal }) {
  const { tier, baseTier, expectedAttackNum, preExistingDimPenalty, selection, source } = choice;
  const { preparedStrikeBonus, preparedWoundBonus } = bonuses;
  let { chosenDamageCategory } = modifiers;
  const combination = reveal.combination;
  const strikeRoll = dbuRollFromData(reveal.strikeRollData);
  const woundRoll = dbuRollFromData(reveal.woundRollData);

  if (!strikeRoll || (!woundRoll && !combination)) {
    return ui.notifications.error("Não consegui reconstruir os dados originais de Strike/Wound.");
  }

  const strikeNat = dbuNaturalFromRoll(strikeRoll);
  const woundNat = combination ? null : dbuNaturalFromRoll(woundRoll);

  if (!Number.isFinite(strikeNat) || (!combination && !Number.isFinite(woundNat))) {
    return ui.notifications.error("Não consegui identificar o dado natural de Strike/Wound.");
  }

  // O DBU acabou de incrementar roundAttackCount.
  const actualAttackNum = Number(actor.system.combatTabState?.roundAttackCount || expectedAttackNum);
  const dimDefaultStacks = offenseStacks(actor.system, actualAttackNum);
  const dimDefaultPenalty = dimDefaultStacks * baseTier;
  const dimUsedStacks = Math.max(0, Number(selection.dimStacks) || 0);
  const dimUsedPenalty = dimUsedStacks * baseTier;

  // ROLAR BÔNUS EXTRAS

  let strikeBonus;
  let woundBonus;

  try {
    strikeBonus = await dbuRollBonus(preparedStrikeBonus);
    woundBonus = combination ? preparedWoundBonus : await dbuRollBonus(preparedWoundBonus);
  } catch (error) {
    console.error("DBU | Erro rolando bônus situacional:", error);
    return ui.notifications.error("Erro rolando bônus situacional.");
  }

  // CT / BOTCH PERSONALIZADOS

  const defaultStrikeCT = Number(source.strikeCT || 10);
  const defaultWoundCT = Number(source.woundCT || 10);

  // Não limitamos o máximo: CT 11+ pode representar crítico impossível em d10.
  const strikeCT = Math.max(1, defaultStrikeCT + Number(selection.strikeCTMod || 0));
  const woundCT = Math.max(1, defaultWoundCT + Number(selection.woundCTMod || 0));

  const strikeBotchThreshold = weatherBotchThreshold(actor.system, dbuClampInt(selection.strikeBotch, 0, 10));
  const woundBotchThreshold = weatherBotchThreshold(actor.system, dbuClampInt(selection.woundBotch, 0, 10));

  let profileRoll = uses093(actor.system) ? profileRoll093(source.profile, {
    strikeNatural: strikeNat,
    faces: strikeRoll.dice[0]?.faces || 10,
    targetingBonus: source.targetingBonus || 0,
    strikeCT, strikeBotchThreshold, damageCat: chosenDamageCategory
  }) : null;
  const round = choice.blueprintRound;
  const strikeTrigger = nearCritical(actor.system, "strike", profileRoll?.natural ?? strikeNat, strikeCT, round);
  const woundTrigger = !combination && nearCritical(actor.system, "wound", woundNat, woundCT, round);
  if (strikeTrigger) profileRoll = profileRoll093(source.profile, {
    strikeNatural: strikeNat, faces: strikeRoll.dice[0]?.faces || 10, targetingBonus: source.targetingBonus || 0,
    strikeCT: strikeCT - 1, strikeBotchThreshold, damageCat: chosenDamageCategory
  });
  if (profileRoll) chosenDamageCategory = profileRoll.damageCat;
  const strikeCrit = profileRoll ? profileRoll.critical : strikeNat >= strikeCT;
  const woundCrit = !combination && (woundTrigger || woundNat >= woundCT);

  const strikeBotch = profileRoll ? profileRoll.botch : strikeBotchThreshold > 0 && strikeNat <= strikeBotchThreshold;
  const woundBotch = !combination && woundBotchThreshold > 0 && woundNat <= woundBotchThreshold;

  const critFormula = typeof sheet._critExtraFormula === "function"
    ? sheet._critExtraFormula(tier, "strike")
    : "";

  const woundCritFormula = sheet._critExtraFormula?.(tier, "wound") || critFormula;
  const kata = strikeCrit && focused(actor.system, source.foundation) && talentActive(actor.system, "r093_precision_kata", 2) ? 2 * tier : 0;
  const botchPenalty = 2 * baseTier;

  const strikeCritRoll = await dbuGetCustomCritRoll({
    kind: "strike", shouldCrit: strikeCrit,
    originalCritData: reveal.strikeCritRollData,
    sheet,
    tier
  });

  const woundCritRoll = await dbuGetCustomCritRoll({
    kind: "wound", shouldCrit: woundCrit,
    originalCritData: reveal.woundCritRollData,
    sheet,
    tier
  });

  // TOTAIS FINAIS
  //
  // strikeRoll.total JÁ possui o Diminishing padrão aplicado pelo DBU.
  // Portanto:
  //   + devolvemos o Diminishing padrão
  //   - aplicamos o Diminishing escolhido
  //   + aplicamos o bônus situacional
  //   + crítico reinterpretado
  //   - botch reinterpretado
  //
  // Wound não recebe Diminishing Offense.

  const fighterBonus = modifiers.fighter === "strike" ? 2 * tier : 0;
  const strikeBaseAdjusted = fighterBonus +
    Number(strikeRoll.total || 0)
    + preExistingDimPenalty
    + dimDefaultPenalty
    - dimUsedPenalty
    + Number(strikeBonus.total || 0);

  const woundBaseAdjusted =
    Number(woundRoll?.total || 0)
    + Number(woundBonus.total || 0);

  const isPinpoint = uses093(actor.system) && source.profile === "Pinpoint";
  const pinpointInsight = isPinpoint ? pinpointInsight093(actor.system, strikeCrit) : 0;
  const strikeTotal =
    strikeBaseAdjusted + (profileRoll?.strikeAdjustment || 0)
    + (isPinpoint && strikeCrit ? pinpointInsight / 2 : 0)
    + Number(strikeCritRoll?.total || 0)
    - (strikeBotch ? botchPenalty : 0);

  const woundTotal =
    woundBaseAdjusted + (combination ? 0 : kata)
    + Number(woundCritRoll?.total || 0)
    - (woundBotch ? botchPenalty : 0);

  // Fórmula mostrada na carta original.
  const sourceStrikeBaseFormula = String(source.strikeFormula || strikeRoll.formula || "1d10");
  let strikeDisplayFormula = sourceStrikeBaseFormula + (fighterBonus ? " + " + fighterBonus + " (Experienced Fighter)" : "");

  // A source preparada pode ter a penalidade anterior já embutida. Para a fórmula
  // exibida, cancelamos essa parcela e aplicamos somente o Diminishing escolhido.
  if (preExistingDimPenalty > 0) {
    strikeDisplayFormula = `(${strikeDisplayFormula})+${preExistingDimPenalty}`;
  }
  if (dimUsedPenalty > 0) {
    strikeDisplayFormula = `(${strikeDisplayFormula})-${dimUsedPenalty}`;
  }

  if (isPinpoint && strikeCrit && pinpointInsight) strikeDisplayFormula += ` + ${pinpointInsight / 2} (Pinpoint)`;

  if (strikeBonus.raw) {
    strikeDisplayFormula += ` [Extra ${strikeBonus.raw}]`;
  }

  const woundOriginalFormula = String(woundRoll?.formula || combination?.woundFormula || source.woundFormula || "1d10");
  return {
    combination, strikeRoll, woundRoll, strikeNat, woundNat, actualAttackNum, dimDefaultStacks,
    dimDefaultPenalty, dimUsedStacks, dimUsedPenalty, strikeBonus, woundBonus, defaultStrikeCT,
    defaultWoundCT, strikeCT, woundCT, strikeBotchThreshold, woundBotchThreshold, profileRoll,
    strikeCrit, woundCrit, strikeTrigger, woundTrigger, kata, woundCritFormula, strikeBotch, woundBotch, critFormula, botchPenalty, strikeCritRoll,
    woundCritRoll, isPinpoint, pinpointInsight, strikeTotal, woundTotal, strikeDisplayFormula,
    woundOriginalFormula, chosenDamageCategory
  };
}
