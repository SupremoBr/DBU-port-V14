// FÓRMULAS DE BÔNUS SITUACIONAL

/**
 * Converte a notação amigável para uma fórmula do Foundry.
 *
 * +1d6(t)  -> 0+(1d6)*TIER
 * +1d6(bT) -> 0+(1d6)*BASE_TIER
 * +2(t)    -> 0+(2)*TIER
 * +1(bT)   -> 0+(1)*BASE_TIER
 */
function dbuTranslateBonusFormula(rawFormula, tier, baseTier) {
  let raw = String(rawFormula ?? "").trim();
  if (!raw || raw === "0" || raw === "+0" || raw === "-0") return "";

  let translated = raw;

  // Base Tier primeiro para não colidir com (t).
  translated = translated.replace(
    /(\d*d\d+|\d+(?:\.\d+)?)\s*\(\s*bt\s*\)/gi,
    `($1)*${baseTier}`
  );

  translated = translated.replace(
    /(\d*d\d+|\d+(?:\.\d+)?)\s*\(\s*t\s*\)/gi,
    `($1)*${tier}`
  );

  // Facilita fórmulas começando com + ou -.
  if (/^[+-]/.test(translated)) translated = `0${translated}`;

  return translated;
}

function dbuValidateBonusFormula(rawFormula, tier, baseTier, label) {
  const translated = dbuTranslateBonusFormula(rawFormula, tier, baseTier);
  if (!translated) return { raw: "", translated: "" };

  try {
    // Apenas constrói. Não rola ainda, para não gastar dados caso o DBU bloqueie o ataque.
    new Roll(translated);
    return {
      raw: String(rawFormula).trim(),
      translated
    };
  } catch (error) {
    console.error(`DBU | Fórmula inválida (${label}):`, error);
    throw new Error(`${label} inválido: ${rawFormula}`);
  }
}

export function prepareAttackBonuses(choice) {
  const { tier, baseTier, selection, adaptStrike, adaptWound } = choice;
  // Valida as fórmulas ANTES de registrar o ataque.
  let preparedStrikeBonus;
  let preparedWoundBonus;
  let manualStrikeBonus;
  const addAdaptation = (formula, points) => [formula, points ? `+${points * tier}` : ""].filter(Boolean).join(" ");

  try {
    manualStrikeBonus = dbuValidateBonusFormula(selection.strikeExtra, tier, baseTier, "Strike Extra");
    preparedStrikeBonus = dbuValidateBonusFormula(
      addAdaptation(selection.strikeExtra, adaptStrike),
      tier,
      baseTier,
      "Strike Extra"
    );

    preparedWoundBonus = dbuValidateBonusFormula(
      addAdaptation(selection.woundExtra, adaptWound),
      tier,
      baseTier,
      "Wound Extra"
    );
  } catch (error) {
    return ui.notifications.error(error.message || "Fórmula de bônus inválida.");
  }
  return { manualStrikeBonus, preparedStrikeBonus, preparedWoundBonus };
}
