import { Dialog } from "../../../helpers/foundry-compat.mjs";
import { battleWeatherEffects, weatherNames, weatherSource } from "../../../rules/region-environment-v093.mjs";
import { dbuPayKiAndCapacity } from "../core/resources.js";
import { esc } from "./helpers.js";
import { canControl } from "./subject.js";

export function openBattleWeatherDetails(actor) {
  const { weather, weatherTier, effectiveTier } = actor.system._battleRegion ?? {};
  if (!Object.hasOwn(weatherNames, weather)) return;
  const effects = battleWeatherEffects(weather, effectiveTier, actor.system.baseTier || 1);
  const protection = effectiveTier < weatherTier ? `<p>A proteção do personagem reduziu o clima do Tier ${esc(weatherTier)} para o Tier ${esc(effectiveTier)}.</p>` : "";
  return Dialog.wait({
    title: `${weatherNames[weather]} · Tier ${effectiveTier}`,
    content: `<div class="dbua-system-dialog-content">${protection}
      ${effects.length ? `<ul>${effects.map(effect => `<li>${esc(effect)}</li>`).join("")}</ul>` : "<p>O clima não afeta este personagem.</p>"}
      <p><a href="${weatherSource}" target="_blank" rel="noopener noreferrer">Regra oficial de Battle Weather</a></p>
    </div>`,
    buttons: { close: { label: "Fechar" } },
    default: "close",
    close: () => null
  }, { width: 400 });
}

export async function payHudKi(actor, amount) {
  if (!canControl(actor) || !Number.isSafeInteger(amount) || amount < 1) return false;
  const payment = await dbuPayKiAndCapacity(actor, amount, "Gasto manual pelo HUD");
  if (!payment.ok) return false;
  ui.notifications.info(`Gasto de ${payment.amount} KP registrado. Ki restante: ${payment.ki}.`);
  return true;
}

export async function promptHudKi(actor) {
  const amount = await Dialog.wait({
    title: "Gastar Ki",
    content: '<div class="form-group"><label for="dbu-hud-ki-cost">Custo em KP</label><input id="dbu-hud-ki-cost" type="number" min="1" step="1" autofocus></div>',
    buttons: {
      spend: { label: "Gastar", callback: html => Number(html.find("#dbu-hud-ki-cost").val()) },
      cancel: { label: "Cancelar", callback: () => null }
    },
    default: "spend",
    close: () => null
  }, { width: 320, classes: ["dbua-system-dialog"] });
  if (amount == null) return;
  if (!Number.isSafeInteger(amount) || amount < 1) return ui.notifications.warn("Informe um custo inteiro de pelo menos 1 KP.");
  return payHudKi(actor, amount);
}

export async function promptSelfCondition(actor) {
  if (!canControl(actor)) return;
  const sheet = actor.sheet;
  if (!sheet?._getCombatConditions || !sheet._addSelfConditions) {
    return ui.notifications.warn("Este personagem não tem controles de condições na ficha.");
  }

  const available = () => sheet._getCombatConditions(actor.system).filter(condition => !condition.active);
  const choices = available();
  if (!choices.length) return ui.notifications.info("Todas as condições da ficha já estão ativas.");

  const selected = await Dialog.wait({
    title: `Adicionar condição · ${actor.name}`,
    content: `<div class="dbua-dialog-field"><label for="dbua-condition-select">Condição</label>
      <select id="dbua-condition-select">${choices.map(({ id, name }) => `<option value="${esc(id)}">${esc(name)}</option>`).join("")}</select></div>`,
    buttons: {
      apply: { label: "Aplicar", callback: html => html.find("#dbua-condition-select").val() },
      cancel: { label: "Cancelar", callback: () => null }
    },
    default: "cancel",
    close: () => null
  }, { width: 360, height: "auto" });
  if (selected && canControl(actor) && available().some(condition => condition.id === selected)) {
    await sheet._addSelfConditions([selected]);
  }
}

export async function promptCombatStates(actor) {
  if (!canControl(actor)) return;
  const current = actor.system.combatStates || {};
  const revised = actor.system.rulesVersion === "0.9.3";
  const keys = [...(revised ? ["determined"] : []), "raging", "surging", "mindful", "superior", "undying"];
  const levels = revised ? ["ragingLevel", "mindfulLevel"] : [];
  const targets = (globalThis.canvas?.tokens?.placeables || [])
    .filter(token => token.visible && token.actor && token.actor.uuid !== actor.uuid && token.document?.uuid)
    .map(token => ({id: token.document.uuid, name: token.name}));
  const focus = current.surgingFocus;
  if (focus && !targets.some(target => target.id === focus)) targets.push({id:focus,name:"Focus fora da cena"});

  const updates = await Dialog.wait({
    title: "Estados de combate",
    content: `<div class="dbua-system-dialog-content">
      ${keys.map(key => `<div class="form-group"><label><input type="checkbox" id="dbua-state-${key}" ${current[key] ? "checked" : ""}> ${key[0].toUpperCase() + key.slice(1)}</label></div>`).join("")}
      ${levels.map(key => `<div class="dbua-dialog-field"><label for="dbua-state-${key}">Nível ${key === "ragingLevel" ? "Raging" : "Mindful"}</label>
        <select id="dbua-state-${key}">${[1,2,3].map(level => `<option ${level === (Number(current[key]) || 1) ? "selected" : ""}>${level}</option>`).join("")}</select></div>`).join("")}
      ${revised ? `<div class="dbua-dialog-field"><label for="dbua-state-focus">Focus de Surging</label><select id="dbua-state-focus">
        <option value="">Escolha o oponente</option>${targets.map(target => `<option value="${esc(target.id)}" ${target.id === focus ? "selected" : ""}>${esc(target.name)}</option>`).join("")}
      </select></div>` : ""}
    </div>`,
    buttons: {
      save: {label:"Salvar", callback: html => {
        const fields = Object.fromEntries(keys.map(key => [`system.combatStates.${key}`, !!html.find(`#dbua-state-${key}`).prop("checked")]));
        for (const key of levels) fields[`system.combatStates.${key}`] = Number(html.find(`#dbua-state-${key}`).val()) || 1;
        if (revised) fields["system.combatStates.surgingFocus"] = html.find("#dbua-state-focus").val() || "";
        return fields;
      }},
      cancel: {label:"Cancelar", callback:()=>null}
    },
    default:"save",
    close:()=>null
  }, {width:390});
  if (updates && canControl(actor)) await actor.update(updates);
}
