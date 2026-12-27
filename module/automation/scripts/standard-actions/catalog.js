import { holdingBackAvailable, promptHoldingBack } from "../../../rules/holding-back-v093.mjs";
import { shinjinFocus093 } from "../../../rules/bio-android-v093.mjs";
import { uses093 } from "../../../rules/v093.mjs";
import { readAutomationFlag } from "../../package.mjs";
import { energyCharge, getEnergyChargeAllowedTypes } from "../energy-charge.js";
import { getTerrainLiftState } from "../maneuvers.js";
import { disarm, thrust } from "./clash.js";
import { command, linked } from "./commands.js";
import {
  FAVORITES_SETTING, MODULE_ID, STATE_FLAG, actorFromContext, canControl, collectModifiers,
  createManeuverRegistry, currentGrapple, isActorsTurn, num
} from "./core.js";
import { actorInActiveCombat, economyConditionActive as conditionActive, validateActionUse } from "./economy.js";
import { empower } from "./empower.js";
import { completeLaunch, escapePin, grapple, launch, pin } from "./grapple.js";
import { movement } from "./movement.js";
import { powerUp } from "./power-up.js";
import { suddenStop } from "./priority.js";
import { combatRecovery } from "./recovery.js";
import { throwManeuver, toss } from "./throw.js";

const BASE_STANDARD_ACTIONS = [
  { key: "attack", type: "standard", actionCost: 1, attacking: true, icon: "fas fa-fist-raised", label: "Ataque", cost: "1 Action + KP/Wager", limit: "Profile / técnica", mode: "automated", available: a => !conditionActive(a, "pinned"), run: c => globalThis.DBUAutomation?.attack?.(c) },
  { key: "transform", type: "standard", actionCost: 1, icon: "fas fa-dragon", label: "Transformação", cost: "1 Action", limit: "—", mode: "automated", run: c => globalThis.DBUAutomation?.transform?.(c) },
  { key: "aura", type: "standard", actionCost: 1, icon: "fas fa-sun", label: "Aura", cost: "1 Action + KP da Aura", limit: "1/Round", mode: "automated", available: actor => !uses093(actor?.system), run: c => globalThis.DBUAutomation?.aura?.(c) },
  { key: "energyCharge", type: "standard", actionCost: 1, deferValidation: true, resolveTypes: ({ actor }) => getEnergyChargeAllowedTypes(actor), icon: "fas fa-bolt", label: "Energy Charge", cost: "1 Action + 2(bT) KP", limit: "—", mode: "automated", run: c => globalThis.DBUAutomation?.energyCharge?.(c) },
  { key: "powerUp", type: "standard", actionCost: 1, icon: "fas fa-fire", label: "Power Up", cost: "1 Action", limit: "2/Round", mode: "automated", run: powerUp },
  { key: "combatRecovery", type: "standard", actionCost: 2, icon: "fas fa-heart-pulse", label: "Combat Recovery", cost: "mín. 2 Actions", limit: "1/Round · somente Encounter", mode: "automated", available: a => actorInActiveCombat(a) && !conditionActive(a, "pinned"), run: combatRecovery },
  { key: "empower", type: "standard", actionCost: 1, icon: "fas fa-hands-helping", label: "Empower", cost: "Actions variáveis", limit: "1/Round", mode: "automated", run: empower },
  { key: "grapple", type: "standard", actionCost: 1, icon: "fas fa-hand-rock", label: "Grapple", cost: "1 Action", limit: "1/Round", mode: "automated", available: a => !currentGrapple(a), run: grapple },
  { key: "launch", type: "standard", actionCost: 1, icon: "fas fa-rocket", label: "Launch", cost: "1 Action", limit: "1/Round", mode: "contextual", available: a => currentGrapple(a)?.role === "grappler" && !readAutomationFlag(a, `${STATE_FLAG}.launchReady`)?.active, run: launch },
  { key: "completeLaunch", type: "standard", actionCost: 0, icon: "fas fa-location-arrow", label: "Concluir Launch", cost: "sem custo extra", limit: "continuação", mode: "contextual", available: a => !!readAutomationFlag(a, `${STATE_FLAG}.launchReady`)?.active, run: completeLaunch },
  { key: "pin", type: "standard", actionCost: 1, icon: "fas fa-thumbtack", label: "Pin", cost: "1 Action", limit: "1/Round", mode: "contextual", available: a => currentGrapple(a)?.role === "grappler", run: pin },
  { key: "escapePin", type: "standard", actionCost: 1, allowPinnedEscape: true, icon: "fas fa-unlock", label: "Escapar do Pin", cost: "1 Action", limit: "enquanto Pinned", mode: "contextual", available: a => currentGrapple(a)?.role === "grappled" && !!currentGrapple(a)?.pinned && conditionActive(a, "pinned"), run: escapePin },
  { key: "throw", type: "standard", actionCost: 1, attacking: true, icon: "fas fa-people-arrows-left-right", label: "Throw", cost: "1 Action", limit: "1/Round", mode: "automated", available: a => !conditionActive(a, "pinned"), detail: a => getTerrainLiftState(a) ? `Terrain Lift: H${getTerrainLiftState(a).hardness}` : "Feature/Item/Weapon", run: throwManeuver },
  { key: "thrust", type: "standard", actionCost: 1, icon: "fas fa-arrows-alt-h", label: "Thrust", cost: "1 Action", limit: "1/Round", mode: "automated", run: thrust },
  { key: "movement", type: "standard", actionCost: 1, movement: true, icon: "fas fa-running", label: "Movement", cost: "1 Action", limit: "2/Round", mode: "assisted", available: a => !conditionActive(a, "pinned"), run: movement },
  { key:"holdingBack", type:"instant", actionCost:0, icon:"fas fa-hand", label:"Se contendo", limit:"1/Round", mode:"automated", available:holdingBackAvailable, run:c=>promptHoldingBack(c.actor) },
  { key:"command", type:"instant", actionCost:0, icon:"fas fa-chess-king", label:"Command", cost:"1 ação cedida por Minion", limit:"Minions próprios", mode:"automated", run:command },
  { key:"disarm", type:"standard", actionCost:1, icon:"fas fa-hand", label:"Disarm", cost:"1 Action", limit:"1/Round", mode:"automated", available:a=>uses093(a.system), run:disarm },
  { key:"powerDrain", type:"standard", actionCost:1, icon:"fas fa-droplet", label:"Power Drain", cost:"1–3 ações", limit:"1/Round", mode:"contextual", available:a=>uses093(a.system) && currentGrapple(a)?.role==="grappler", run:c=>linked(c,"powerDrain") },
  { key:"blockade", type:"counter", deferValidation:true, label:"Blockade", available:a=>uses093(a.system), run:c=>linked(c,"blockade") },
  { key:"suddenStop", type:"counter", deferValidation:true, label:"Sudden Stop", available:a=>uses093(a.system), run:c=>suddenStop(c.actor,movement) },
  { key:"energyCancel", type:"counter", deferValidation:true, label:"Energy Cancel", available:a=>uses093(a.system) && a.getFlag?.("world","dbuEnergyChargeState")?.active, run:c=>energyCharge({...c,energyCancel:true}) },
  { key: "toss", type: "standard", actionCost: 1, icon: "fas fa-box", label: "Toss", cost: "1 Action", limit: "1/Round", mode: "chat", run: toss }
];

const actionRegistry = createManeuverRegistry({ collectModifiers });
for (const action of BASE_STANDARD_ACTIONS) actionRegistry.register(action);

export function registerManeuverAction(definition) {
  return actionRegistry.register(definition);
}
export function getManeuverAction(key) {
  return actionRegistry.get(key);
}
export function resolveManeuverAction(keyOrDefinition, actor = null, context = {}) {
  return applyRecoveryMinimum(actionRegistry.resolve(keyOrDefinition, actor, context), actor);
}
export function listManeuverActions(type = "standard", actor = null, context = {}) {
  return actionRegistry.list(type, actor, context).map(def => applyRecoveryMinimum(def, actor));
}

function applyRecoveryMinimum(def, actor) {
  if (def?.key !== "combatRecovery" || !shinjinFocus093(actor?.system)?.recovery) return def;
  return { ...def, actionCost: 1, cost: "mín. 1 Action" };
}

export function getStandardFavorites() {
  let value = '["attack","transform"]';
  try { value = game.settings.get(MODULE_ID, FAVORITES_SETTING) || value; } catch { /* Use the default favorites. */ }
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(String).filter(k => actionRegistry.has(k)).slice(0, 5);
  } catch { /* Use the default favorites. */ }
  return ["attack", "transform"];
}

export async function setStandardFavorites(keys = []) {
  const next = [...new Set(keys.map(String).filter(k => actionRegistry.has(k)))].slice(0, 5);
  await game.settings.set(MODULE_ID, FAVORITES_SETTING, JSON.stringify(next));
  globalThis.DBUAutomation?.renderCombatHud?.();
  return next;
}

export async function toggleStandardFavorite(key) {
  const favorites = getStandardFavorites();
  const idx = favorites.indexOf(key);
  if (idx >= 0) favorites.splice(idx, 1);
  else {
    if (favorites.length >= 5) return ui.notifications.warn("HUD DBU: máximo de 5 favoritos.");
    favorites.push(key);
  }
  return setStandardFavorites(favorites);
}

// Aliases genéricos: as próximas categorias reutilizam o mesmo armazenamento
// de favoritos sem migração de configuração do jogador.
export const getManeuverFavorites = getStandardFavorites;
export const setManeuverFavorites = setStandardFavorites;
export const toggleManeuverFavorite = toggleStandardFavorite;

export async function runManeuverAction(key, context = {}) {
  const actor = actorFromContext(context);
  const def = resolveManeuverAction(key, actor, context);
  if (!def) return ui.notifications.error(`DBU: Maneuver '${key}' não registrada.`);
  if (!uses093(actor?.system) && def.effectiveType === "standard" && !context?.timingOverride && !isActorsTurn(actor)) {
    ui.notifications.warn(`${def.label}: esta é normalmente uma Standard Maneuver usada no turno de ${actor?.name || "seu personagem"}. O módulo permitiu o uso fora do turno para respeitar Traits, Talents, Transformations e efeitos que mudam o timing para Instant/Out-of-Sequence.`);
  }
  if (typeof def.available === "function" && !def.available(actor)) return ui.notifications.warn(`${def.label} não está disponível neste estado.`);
  if (typeof def.run !== "function") return ui.notifications.warn(`${def.label}: sem automação registrada.`);
  const actionCost = typeof def.actionCost === "function" ? def.actionCost({ actor, context, definition: def }) : num(def.actionCost, 0);
  if (!def.deferValidation) {
    const validation = validateActionUse(actor, {
      label: def.label,
      actionCost,
      effectiveType: def.effectiveType,
      attacking: !!def.attacking,
      movement: !!def.movement,
      allowPinnedEscape: !!def.allowPinnedEscape,
      limitBonus: num(def.modifiers?.actionLimitBonus, 0)
    });
    if (!validation.ok) return null;
  }
  if (!canControl(actor)) return;
  try { return await def.run({ ...context, actor, __dbuaActionValidated: true, effectiveType: def.effectiveType }); }
  catch (error) { console.error("DBU",error); ui.notifications.warn(error.message); }
}
