import { Dialog } from "../../../helpers/foundry-compat.mjs";

const categories = ["standard", "direct", "lethal"];
const rollDefenses = ["dodge", "parry", "powerFlare", "crossCounter", "block"];

function rollsCombatDice(type) {
  return type === "dodge" || type === "parry" || type === "powerFlare";
}

function boundedInteger(value, min, max) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, Math.trunc(number))) : 0;
}

export function defenseAdjustments(value = {}) {
  return {
    bonus: boundedInteger(value?.bonus, -999, 999),
    soak: boundedInteger(value?.soak, 0, 999),
    reduction: boundedInteger(value?.reduction, 0, 999),
    category: categories.includes(value?.category) ? value.category : ""
  };
}

export function submittedDefense(value, type, maxWager) {
  const clean = defenseAdjustments(value);
  if (!rollDefenses.includes(type)) clean.bonus = 0;
  if (type === "block") clean.shieldId = typeof value.shieldId === "string" ? value.shieldId : "";
  clean.wager = type === "powerFlare" ? boundedInteger(value.wager, 0, maxWager) : 0;
  clean.adaptRoll = rollsCombatDice(type) ? boundedInteger(value.adaptRoll, 0, 999) : 0;
  clean.adaptHit = boundedInteger(value.adaptHit, 0, 999);
  clean.blueprintAgility = value.blueprintAgility === true;
  clean.blueprintSurvivor = value.blueprintSurvivor === true;
  return clean;
}

export async function promptDefenseAdjustments({ title, type, category, maxWager, adaptation = 0, blueprint, shields = [] }) {
  const numberField = (id, label, min = 0, max = 999) => `
    <div class="form-group dbua-dialog-field">
      <label for="dbu-defense-${id}">${label}</label>
      <input id="dbu-defense-${id}" type="number" step="1" min="${min}" max="${max}" value="0">
    </div>`;
  const original = categories.find(key => key === String(category || "").toLowerCase());
  const originalLabel = original ? original[0].toUpperCase() + original.slice(1) : "";
  return Dialog.wait({
    title,
    content: `<div class="dbua-sheet-content">
      ${shields.length ? `<label for="dbu-defense-shield">Escudo</label>
        <select id="dbu-defense-shield">${shields.map(item => `<option value="${foundry.utils.escapeHTML(item.id)}">${foundry.utils.escapeHTML(item.name)}</option>`).join("")}</select>
        <p>1 Counter Action · 0 Ki. Se vencer o Strike do ataque, o escudo recebe o golpe.</p>` : ""}
      <h3>Modificadores situacionais</h3>
      ${rollDefenses.includes(type) ? numberField("bonus", "Bônus de defesa", -999) : ""}
      ${type === "powerFlare" ? numberField("wager", "Ki Wager", 0, maxWager) : ""}
      ${numberField("soak", "Soak extra")}
      ${numberField("reduction", "Redução de dano extra (DR)")}
      ${adaptation > 0 && rollsCombatDice(type) ? numberField("adapt-roll", "Adaptation Points na rolagem", 0, adaptation) : ""}
      ${adaptation > 0 ? numberField("adapt-hit", "Adaptation Points em DR, se atingido", 0, adaptation) : ""}
      ${blueprint === "Genetic Survivor" ? '<label><input id="dbu-defense-blueprint-survivor" type="checkbox"> Combat Blueprint · baixar a categoria do dano ao gastar 2+ em DR</label>' : ""}
      ${blueprint === "Genetic Agility" && type === "dodge" ? '<label><input id="dbu-defense-blueprint-agility" type="checkbox"> Combat Blueprint · ignorar Diminishing Defense ao gastar 2+ em Dodge</label>' : ""}
      <div class="form-group dbua-dialog-field">
        <label for="dbu-defense-category">Categoria do dano recebido</label>
        <select id="dbu-defense-category">
          <option value="">Do ataque${originalLabel ? ` (${originalLabel})` : ""}</option>
          <option value="standard">Standard</option>
          <option value="direct">Direct</option>
          <option value="lethal">Lethal</option>
        </select>
      </div>
    </div>`,
    buttons: {
      apply: { label: "Confirmar defesa", callback: html => {
        const value = key => html.find(`#dbu-defense-${key}`).val();
        return {
          ...defenseAdjustments({ bonus: value("bonus"), soak: value("soak"), reduction: value("reduction"), category: value("category") }),
          ...(adaptation > 0 ? {
            adaptRoll: rollsCombatDice(type) ? boundedInteger(value("adapt-roll"), 0, adaptation) : 0,
            adaptHit: boundedInteger(value("adapt-hit"), 0, adaptation)
          } : {}),
          ...(blueprint === "Genetic Survivor" && html.find("#dbu-defense-blueprint-survivor").prop("checked") ? { blueprintSurvivor: true } : {}),
          ...(blueprint === "Genetic Agility" && type === "dodge" && html.find("#dbu-defense-blueprint-agility").prop("checked") ? { blueprintAgility: true } : {}),
          ...(type === "block" ? {shieldId: value("shield")} : {}),
          wager: boundedInteger(value("wager"), 0, maxWager ?? 0)
        };
      } },
      cancel: { label: "Cancelar", callback: () => null }
    },
    default: "apply",
    close: () => null
  }, { width: 440 });
}
