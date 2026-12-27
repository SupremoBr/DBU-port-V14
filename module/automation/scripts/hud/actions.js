import { surge } from "../maneuvers.js";
import { convertStandardToCounter093 } from "../../../rules/actions-v093.mjs";
import { uses093 } from "../../../rules/v093.mjs";
import { adventureActionsForHud, runAdventureActivity } from "../../../sheets/character/adventure.mjs";
import { standardActionBudget, validateActionUse } from "../action-economy.js";
import { getPendingActions } from "../combat-panel.js";
import { sendRequest } from "../core/authorized-request.js";
import { saveHudPreferences } from "../core/player-preferences.js";
import { combatantForIdentity } from "../core/token-identity.js";
import { rollHudClash } from "../hud-clash.js";
import { toggleHudFavorite } from "../hud-favorites.js";
import { hudRacialResources } from "../hud-racial-resources.js";
import { hudV2Action } from "../hud-v2-menu.js";
import { getStandardFavorites, openManeuverCategoryPreview, resolveManeuverAction } from "../standard-actions.js";
import { selectHudTab, showHudDetail } from "./navigation.js";
import { openBattleWeatherDetails, promptCombatStates, promptHudKi, promptSelfCondition } from "./shortcuts.js";
import { state } from "./state.js";
import { canControl } from "./subject.js";

export function resolveHudFavorite(id, actor) {
  if (!id.startsWith("maneuver:")) return null;
  const maneuver = id.slice("maneuver:".length);
  const definition = resolveManeuverAction(maneuver, actor);
  if (!definition) return null;
  return {
    id, maneuver, tab: definition.effectiveType, label: definition.label, icon: definition.icon,
    cost: definition.cost, mode: "integrada", detail: typeof definition.detail === "function" ? definition.detail(actor) || definition.limit : definition.detail || definition.limit
  };
}

export function hudActionIssue(entry, actor, pendingActions) {
  if (!canControl(actor)) return "Você não controla este personagem.";
  if (entry.id === "defend" && !pendingActions.some(row => row.type === "defense")) return "Nenhuma defesa pendente.";
  if (entry.id === "intervene" && !pendingActions.some(row => ["reflect", "intervene"].includes(row.type))) {
    return "Nenhuma oportunidade de Intervene ou Reflect.";
  }
  const key = entry.maneuver || (["attack", "transform"].includes(entry.id) ? entry.id : null);
  if (key) {
    const def = resolveManeuverAction(key, actor);
    if (!def || (def.available && !def.available(actor))) return "Os pré-requisitos desta manobra ainda não foram atendidos.";
    if (!def.deferValidation && Number.isFinite(def.actionCost)) {
      const result = validateActionUse(actor, { label: def.label, actionCost: def.actionCost, effectiveType: def.effectiveType,
        movement: def.movement, attacking: def.attacking, allowPinnedEscape: def.allowPinnedEscape,
        limitBonus: def.modifiers?.actionLimitBonus || 0, notify: false });
      if (!result.ok) return result.message;
    }
  }
  if (["instant-preview", "counter-preview"].includes(entry.method)) return "";
  const method = entry.maneuver ? "maneuver" : entry.method;
  return typeof globalThis.DBUAutomation?.[method] === "function" ? "" : "Automação indisponível.";
}

async function runV2Action(id, actor, token) {
  const entry = hudV2Action(id) || resolveHudFavorite(id, actor);
  if (!entry || (id === "aura" && uses093(actor.system))) return ui.notifications.warn("HUD: ação indisponível.");
  const pendingActions = getPendingActions(actor);
  const issue = hudActionIssue(entry, actor, pendingActions);
  if (issue) return ui.notifications.warn(issue);
  const context = { actor, token };
  if (entry.maneuver) return globalThis.DBUAutomation.maneuver(entry.maneuver, context);
  if (entry.method === "instant-preview") return openManeuverCategoryPreview("instant", context);
  if (entry.method === "counter-preview") return openManeuverCategoryPreview("counter", { ...context, pendingActions });
  return globalThis.DBUAutomation[entry.method](context);
}

const advancing = new Set();
export function turnRequest(actor, token) {
  const combat = game.combat;
  if (!combat?.started || !canControl(actor) || !combat.combatant ||
      combatantForIdentity(actor, token, combat)?.id !== combat.combatant.id) return null;
  return { combatId: combat.id, round: combat.round, turn: combat.turn, combatantId: combat.combatant.id };
}

export async function advanceTurn(request, sender) {
  const combat = game.combat;
  const current = combat?.combatant;
  if (!game.user.isGM || !combat?.started || combat.id !== request.combatId ||
      combat.round !== request.round || combat.turn !== request.turn || current?.id !== request.combatantId ||
      (!sender.isGM && !current.actor?.testUserPermission(sender, "OWNER")) || advancing.has(combat.id)) return;
  advancing.add(combat.id);
  try { await combat.nextTurn(); } finally { advancing.delete(combat.id); }
}

export async function dispatchHudAction(button, actor, token, controls) {
  const { renderCombatHud, scheduleHudRender, closeCombatHud, openCombatHudPreferences } = controls;
  const action = button.dataset.dbuHudAction;
  const api = globalThis.DBUAutomation;
  const context = { actor, token };

  if (action === "hud-tab" || action === "hud-tab-close") return selectHudTab(button, actor, renderCombatHud);
  if (action === "hud-select" || action === "hud-back") return showHudDetail(button, renderCombatHud);
  if (action === "adventure-use") {
    const id = button.dataset.hudId;
    if (!canControl(actor) || !adventureActionsForHud(actor).some(entry => entry.id === id && entry.activity)) {
      return ui.notifications.warn("Esta atividade de aventura está indisponível.");
    }
    return runAdventureActivity(actor.sheet, id);
  }
  if (action === "hud-favorite") {
    const id = button.dataset.hudId || "";
    if (!hudV2Action(id) && !resolveHudFavorite(id, actor) && !/^(special|villain):/.test(id)) return;
    await toggleHudFavorite(actor, token, id, getStandardFavorites());
    return renderCombatHud();
  }
  if (action === "hud-run") return runV2Action(button.dataset.hudId, actor, token);
  if (action === "skip-turn") {
    const request = turnRequest(actor, token);
    if (!request) return ui.notifications.warn("O turno deste personagem já terminou.");
    const gm = Array.from(game.users).filter(u => u.active && u.isGM).sort((a,b) => a.id.localeCompare(b.id))[0];
    if (gm?.id === game.user.id) await advanceTurn(request, game.user);
    else if (gm) await sendRequest("advance-turn", request, gm.id);
    else ui.notifications.warn("Pular turno exige um mestre conectado.");
    return;
  }
  if (action === "spend-ki") return promptHudKi(actor);
  if (action === "hud-clash") return rollHudClash(actor, token);
  if (action === "add-condition") return promptSelfCondition(actor);
  if (action === "surge") return surge({actor, token});
  if (action === "combat-states") return promptCombatStates(actor);
  if (action === "weather-details") return openBattleWeatherDetails(actor);
  if (action === "convert-counter" && canControl(actor) && uses093(actor.system) && standardActionBudget(actor).inCombat) {
    const result = await convertStandardToCounter093(actor);
    if (!result.ok) ui.notifications.warn(result.reason);
    return;
  }
  if (action === "racial-use" && canControl(actor) && uses093(actor.system)) {
    const resource = hudRacialResources(actor).flatMap(group => group.controls).find(row => row.id === button.dataset.hudId);
    if (resource?.enabled) return resource.run();
    return ui.notifications.warn("Recurso racial indisponível.");
  }
  if (action === "hud-allies-detach" || action === "hud-allies-attach") {
    await saveHudPreferences({ combatHudAlliesIndependent: action === "hud-allies-detach" });
    return renderCombatHud();
  }
  if (action === "close") return closeCombatHud();
  if (action === "collapse") {
    state.collapsed = !state.collapsed;
    return renderCombatHud();
  }
  if (action === "sheet") return actor.sheet?.render?.(true);
  if (action === "settings") return openCombatHudPreferences();
  if (action === "targets") {
    const targets = Array.from(game.user?.targets || []);
    if (!targets.length) return ui.notifications.info("DBU HUD: nenhum alvo marcado.");
    for (const target of targets) {
      await target.setTarget?.(false, { user: game.user, releaseOthers: false, groupSelection: false });
    }
    return scheduleHudRender(20);
  }

  if (action === "standard") {
    if (typeof api?.standard !== "function") return ui.notifications.error("DBU HUD: Standard Maneuvers indisponíveis.");
    return api.standard(context);
  }
  if (action === "instant-preview") return openManeuverCategoryPreview("instant", context);
  if (action === "counter-preview") return openManeuverCategoryPreview("counter", { ...context, pendingActions: getPendingActions(actor) });
  if (action === "standard-favorite") {
    const key = button.dataset.standardKey || "";
    if (!key || typeof api?.maneuver !== "function") return ui.notifications.error("DBU HUD: favorito Standard indisponível.");
    return api.maneuver(key, context);
  }

  const method = {
    panel: "panel",
    visualConfig: "visualConfig"
  }[action];

  if (!method || typeof api?.[method] !== "function") {
    return ui.notifications.error(`DBU HUD: ação ${action || "desconhecida"} indisponível.`);
  }

  return api[method](context);
}
