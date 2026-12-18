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
