import { rollBreakdownHTML } from "../../../../helpers/roll-breakdown.mjs";
import { DBU_ATTACK_VERSION, dbuEsc, dbuSigned } from "./common.js";

function dbuPatchOriginalRevealHtml(originalHtml, data) {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = String(originalHtml || "");

  const meta = wrapper.querySelector(".dbu-attack-meta");

  if (data.damageCategoryAdjusted && meta) {
    const originalCategory = String(data.originalDamageCategory || "").trim().toLowerCase();
    const categoryChip = Array.from(meta.querySelectorAll(".dbu-meta-chip"))
      .find(chip => String(chip.textContent || "").trim().toLowerCase() === originalCategory);
    if (categoryChip) categoryChip.textContent = data.damageCategory;
  }

  const modChips = [];

  if (data.strikeBonus.raw) {
    modChips.push(
      `<span class="dbu-attack-buff" title="Fórmula processada: ${dbuEsc(data.strikeBonus.translated)}">Strike Extra ${dbuEsc(data.strikeBonus.raw)} = ${dbuSigned(data.strikeBonus.total)}</span>`
    );
  }

  if (data.woundBonus.raw) {
    modChips.push(
      `<span class="dbu-attack-buff" title="Fórmula processada: ${dbuEsc(data.woundBonus.translated)}">Wound Extra ${dbuEsc(data.woundBonus.raw)}${data.woundBonus.total == null ? "" : ` = ${dbuSigned(data.woundBonus.total)}`}</span>`
    );
  }

  if (data.strikeCT !== data.defaultStrikeCT) {
    modChips.push(
      `<span class="dbu-attack-buff">Strike CT ${data.defaultStrikeCT}+ → ${data.strikeCT}+</span>`
    );
  }

  if (data.woundCT !== data.defaultWoundCT) {
    modChips.push(
      `<span class="dbu-attack-buff">Wound CT ${data.defaultWoundCT}+ → ${data.woundCT}+</span>`
    );
  }

  if (data.strikeBotchThreshold !== 1) {
    modChips.push(
      `<span class="dbu-attack-buff">Strike Botch ${data.strikeBotchThreshold === 0 ? "OFF" : `1-${data.strikeBotchThreshold}`}</span>`
    );
  }

  if (data.woundBotchThreshold !== 1) {
    modChips.push(
      `<span class="dbu-attack-buff">Wound Botch ${data.woundBotchThreshold === 0 ? "OFF" : `1-${data.woundBotchThreshold}`}</span>`
    );
  }

  if (data.dimUsedStacks !== data.dimDefaultStacks) {
    modChips.push(
      `<span class="dbu-attack-buff">Diminishing ${data.dimDefaultStacks}(bT) → ${data.dimUsedStacks}(bT)</span>`
    );
  }

  if (data.chargingAssault) {
    modChips.push(
      `<span class="dbu-attack-buff">🏃 Charging Assault</span>`
    );
  }

  if (data.damageCategoryAdjusted) {
    modChips.push(
      `<span class="dbu-attack-buff">🎯 Categoria de dano ${dbuEsc(data.originalDamageCategory)} → ${dbuEsc(data.damageCategory)} · ajuste manual</span>`
    );
  }

  if (modChips.length) {
    const modBlock = document.createElement("div");
    modBlock.className = "dbu-attack-buffs dbu-manual-modifiers";
    modBlock.innerHTML = `<strong>Situational:</strong> ${modChips.join("")}`;

    if (meta) meta.insertAdjacentElement("afterend", modBlock);
    else wrapper.querySelector(".dbu-card-body")?.prepend(modBlock);
  }

  // Diminishing Offense.
  let dimLine = wrapper.querySelector(".dbu-penalty-line");
  const needsDimLine = data.dimUsedPenalty > 0 || data.dimDefaultStacks !== data.dimUsedStacks;

  if (needsDimLine) {
    if (!dimLine) {
      dimLine = document.createElement("div");
      dimLine.className = "dbu-penalty-line";
      const body = wrapper.querySelector(".dbu-card-body");
      const manual = wrapper.querySelector(".dbu-manual-modifiers");
      if (manual) manual.insertAdjacentElement("afterend", dimLine);
      else if (meta) meta.insertAdjacentElement("afterend", dimLine);
      else body?.prepend(dimLine);
    }

    if (data.dimUsedPenalty > 0) {
      dimLine.innerHTML = `<i class="fas fa-angle-double-down"></i> Diminishing Offense −${data.dimUsedPenalty} Strike <span class="dbu-penalty-why">${data.dimUsedStacks}(bT) no ataque #${data.attackNum}${data.dimUsedStacks !== data.dimDefaultStacks ? ` · padrão ${data.dimDefaultStacks}(bT)` : ""}</span>`;
    } else {
      dimLine.innerHTML = `<i class="fas fa-shield-alt"></i> Diminishing Offense ignorado <span class="dbu-penalty-why">ataque #${data.attackNum} · padrão ${data.dimDefaultStacks}(bT)</span>`;
    }
  } else if (dimLine) {
    dimLine.remove();
  }

  const rows = Array.from(wrapper.querySelectorAll(".dbu-roll-row"));

  for (const row of rows) {
    const label = String(row.querySelector(".dbu-roll-label")?.textContent || "").trim().toLowerCase();
    const main = row.querySelector(".dbu-roll-main");
    const totalEl = row.querySelector(".dbu-roll-total");
    const formulaEl = row.querySelector(".dbu-roll-formula");
    const subEl = row.querySelector(".dbu-roll-sub");

    if (label === "strike") {
      if (formulaEl) formulaEl.textContent = data.strikeDisplayFormula + (data.strikeTrigger ? " · Artful Strike" : "");
      if (subEl) {
        subEl.textContent = `Nat ${data.strikeNat}${data.targetingBonus ? ` · Targeting System +${data.targetingAdjustment ?? data.targetingBonus} natural` : ""} · CT ${data.strikeCT}+ · Botch ${data.strikeBotchThreshold === 0 ? "OFF" : `1-${data.strikeBotchThreshold}`}`;
      }
      if (totalEl) totalEl.textContent = String(data.strikeTotal);
      main?.querySelector(".dbu-roll-breakdown")?.remove();
      main?.insertAdjacentHTML("beforeend", rollBreakdownHTML([data.strikeRoll, data.strikeCritRoll, data.strikeBonus.roll], data.strikeTotal));

      main?.querySelectorAll(".dbu-crit,.dbu-botch").forEach(el => el.remove());
      if (main) {
        if (data.strikeCritRoll) {
          main.insertAdjacentHTML(
            "beforeend",
            ` <span class="dbu-crit">CRIT! +${dbuEsc(data.critFormula)}: ${data.strikeCritRoll.total}</span>`
          );
        }
        if (data.strikeBotch) {
          main.insertAdjacentHTML(
            "beforeend",
            ` <span class="dbu-botch">BOTCH -${data.botchPenalty}</span>`
          );
        }
      }
    }

    if (label === "wound") {
      if (formulaEl && data.woundBonus.raw) {
        formulaEl.textContent = `${data.woundOriginalFormula} [Extra ${data.woundBonus.raw}]`;
      }
      if (subEl) {
        subEl.textContent = `Nat ${data.woundNat} · CT ${data.woundCT}+${data.wager > 0 ? ` · Wager +${data.wager}` : ""} · Botch ${data.woundBotchThreshold === 0 ? "OFF" : `1-${data.woundBotchThreshold}`}`;
      }
      if (totalEl) totalEl.textContent = String(data.woundTotal);
      if (formulaEl && data.woundTrigger) formulaEl.textContent += " · Bruising Wound";
      if (formulaEl && data.kata) formulaEl.textContent += " + " + data.kata + " (Precision Kata)";
      main?.querySelector(".dbu-roll-breakdown")?.remove();
      main?.insertAdjacentHTML("beforeend", rollBreakdownHTML([data.woundRoll, data.woundCritRoll, data.woundBonus.roll], data.woundTotal));

      main?.querySelectorAll(".dbu-crit,.dbu-botch").forEach(el => el.remove());
      if (main) {
        if (data.woundCritRoll) {
          main.insertAdjacentHTML(
            "beforeend",
            ` <span class="dbu-crit">CRIT! +${dbuEsc(data.woundCritFormula)}: ${data.woundCritRoll.total}</span>`
          );
        }
        if (data.woundBotch) {
          main.insertAdjacentHTML(
            "beforeend",
            ` <span class="dbu-botch">BOTCH -${data.botchPenalty}</span>`
          );
        }
      }
    }
  }

  return wrapper.innerHTML;
}

export function buildAttackReveal(reveal, choice, modifiers, rolls) {
  const { selection, source } = choice;
  const { originalDamageCategory, damageCategoryAdjusted, wager } = modifiers;
  const {
    actualAttackNum, strikeTotal, woundTotal, strikeCritRoll, woundCritRoll, strikeBonus,
    woundBonus, defaultStrikeCT, strikeCT, defaultWoundCT, woundCT, strikeBotchThreshold,
    woundBotchThreshold, dimDefaultStacks, dimUsedStacks, dimDefaultPenalty, dimUsedPenalty,
    chosenDamageCategory
  } = rolls;
  const patchedRevealHtml = dbuPatchOriginalRevealHtml(reveal.revealedHtml, {
    ...rolls,
    attackNum: actualAttackNum,
    wager,
    strikeNat: rolls.profileRoll?.natural ?? rolls.strikeNat,
    targetingBonus: source.targetingBonus || 0,
    targetingAdjustment: rolls.profileRoll?.targetingAdjustment,
    chargingAssault: !!selection.chargingAssault,
    originalDamageCategory,
    damageCategory: chosenDamageCategory,
    damageCategoryAdjusted
  });

  const updatedReveal = foundry.utils.deepClone(reveal);
  updatedReveal.strikeTotal = strikeTotal;
  updatedReveal.woundTotal = woundTotal;
  updatedReveal.strikeCritRollData = strikeCritRoll ? strikeCritRoll.toJSON() : null;
  updatedReveal.woundCritRollData = woundCritRoll ? woundCritRoll.toJSON() : null;
  updatedReveal.strikeExtraRollData = strikeBonus.roll?.toJSON() || null;
  updatedReveal.woundExtraRollData = woundBonus.roll?.toJSON() || null;
  updatedReveal.revealedHtml = patchedRevealHtml;
  updatedReveal.damageCategory = chosenDamageCategory;
  updatedReveal.damageCat = chosenDamageCategory;

  // Dados extras para outros macros / debug.
  updatedReveal.manualModifiers = {
    version: DBU_ATTACK_VERSION,
    attackNum: actualAttackNum,
    strikeExtraFormula: strikeBonus.raw,
    strikeExtraTranslated: strikeBonus.translated,
    strikeExtraTotal: strikeBonus.total,
    woundExtraFormula: woundBonus.raw,
    woundExtraTranslated: woundBonus.translated,
    woundExtraTotal: woundBonus.total || 0,
    defaultStrikeCT,
    strikeCT,
    defaultWoundCT,
    woundCT,
    strikeBotchThreshold,
    woundBotchThreshold,
    diminishingDefaultBT: dimDefaultStacks,
    diminishingUsedBT: dimUsedStacks,
    diminishingDefaultPenalty: dimDefaultPenalty,
    diminishingUsedPenalty: dimUsedPenalty,
    chargingAssault: !!selection.chargingAssault,
    originalDamageCategory,
    damageCategory: chosenDamageCategory,
    damageCategoryAdjusted
  };
  return updatedReveal;
}
