import { hudFavorites, toggleHudFavorite } from "./hud-favorites.js";
import { openGmPanel } from "./gm-panel.js";
import { hudRacialResources } from "./hud-racial-resources.js";
import { adventureActionsForHud, runAdventureActivity } from "../../sheets/character/adventure.mjs";
import { invalidateHudRegion, refreshHudRegions, rememberHudRegions } from "./hud-render-state.js";
import { specialManeuvers093 } from "../../rules/special-maneuvers-v093.mjs";
import { hudPreference as setting, migrateHudPreferences, registerPlayerPreferences, saveHudPreferences } from "./core/player-preferences.js";
import { dbuPayKiAndCapacity } from "./core/resources.js";
import { battleWeatherEffects, environmentNames, weatherNames, weatherSource } from "../../rules/region-environment-v093.mjs";
import { calculateMovement } from "./standard-actions/movement.js";
import { rollHudClash } from "./hud-clash.js";
import { bindRuleSharing } from "../../helpers/rule-share.mjs";
import { Dialog } from "../../helpers/foundry-compat.mjs";
import { attackConditionNames, effectiveCondition } from "../../rules/attack-conditions-v093.mjs";
import { convertStandardToCounter093, roundPools093 } from "../../rules/actions-v093.mjs";
import { canConvertAction, uses093 } from "../../rules/v093.mjs";
import { standardActionBudget, validateActionUse } from "./action-economy.js";
import { listenRequests, sendRequest } from "./core/authorized-request.js";
// ============================================================
// DBU Automation v1.8.12 DEV — HUD de Combate
// ============================================================
// Interface própria inspirada no fluxo de HUDs de combate, sem depender
// do Argon. Os botões apenas encaminham ações para a API pública do módulo.
// ============================================================

import { getPendingActions, isRelevantCombatMessage } from "./combat-panel.js";
import { hudV2Panel, hudV2Tabs, hudV2Action, hudTabsForActor, hudTabHidden, HUD_TAB_OPTIONS, DEFAULT_HIDDEN_HUD_TABS } from "./hud-v2-menu.js";
import { getTerrainLiftState } from "./maneuvers.js";
import { getStandardFavorites, resolveManeuverAction, StandardActions, openManeuverCategoryPreview } from "./standard-actions.js";
import { areAllies as areTeamAllies, combatantForActor, getCombatantTeam } from "./combat-teams.js";
import { MODULE_ID } from "./core/module-id.js";
import { racialResourceView093 } from "../../rules/racial-resources-v093.mjs";
import { actorIdentity, combatantForIdentity, resolveSceneToken, sameToken, tokenForActor, tokenIdentity, tokenSceneId } from "./core/token-identity.js";

const VERSION = "1.9.18 DEV";
const HUD_TABS_SETTING = "combatHudHiddenTabs";
const HUD_SPECIAL_SETTING = "combatHudHiddenSpecialManeuvers";
const HUD_ID = "dbu-combat-hud";
const LAUNCHER_ID = "dbu-combat-hud-launcher";

const state = {
  open: false,
  collapsed: false,
  hudTab: null,
  hudSelected: null,
  hudDetail: false,
  query: "",
  type: "",
  actorId: null,
  tokenId: null,
  sceneId: null,
  relevantTokenKeys: new Set(),
  relevantActorKeys: new Set(),
  rendering: false,
  renderAgain: false,
  renderTimer: null,
  relevantActorIds: new Set(),
  hooks: {}
};

const boundHudControls = new WeakSet();
const pendingHudActions = new Set();

let settingsPrepared = false;
let settingsRegistered = false;

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clampSetting(value, min, max, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function hudPlacement(prefix, defaults = {}) {
  const anchor = String(setting(`${prefix}Anchor`, defaults.anchor || "top-left"));
  const allowed = new Set(["top-left", "top-right", "bottom-left", "bottom-right"]);
  return {
    anchor: allowed.has(anchor) ? anchor : (defaults.anchor || "top-left"),
    x: clampSetting(setting(`${prefix}X`, defaults.x ?? 24), 0, 2000, defaults.x ?? 24),
    y: clampSetting(setting(`${prefix}Y`, defaults.y ?? 82), 0, 2000, defaults.y ?? 82)
  };
}

function placementAttrs(prefix, defaults = {}) {
  const pos = hudPlacement(prefix, defaults);
  const scale = clampSetting(setting(`${prefix}Scale`, defaults.scale ?? 100), 50, 150, defaults.scale ?? 100);
  const opacity = clampSetting(setting(`${prefix}Opacity`, defaults.opacity ?? 100), 25, 100, defaults.opacity ?? 100);
  return `data-dbu-anchor="${esc(pos.anchor)}" style="--dbu-hud-pos-x:${pos.x}px;--dbu-hud-pos-y:${pos.y}px;--dbu-hud-scale:${scale / 100};--dbu-hud-opacity:${opacity / 100}"`;
}

function actorOwnedByPlayer(actor, user) {
  if (!actor || !user || user.isGM) return false;
  try {
    const level = Number(actor.ownership?.[user.id] ?? actor.permission?.[user.id] ?? 0);
    return user.character?.id === actor.id || level >= 3;
  } catch {
    return user.character?.id === actor?.id;
  }
}

function alliedActorEntries(subjectActor, selectedToken = null) {
  const sceneTokens = Array.from(canvas?.tokens?.placeables || []);
  const subjectToken = selectedToken || tokenForActor(subjectActor);
  const subjectKey = actorIdentity(subjectActor, subjectToken);
  const combat = game.combat;
  const subjectCombatant = safeCall(() => combatantForIdentity(subjectActor, subjectToken, combat), null, "combatant lookup");
  const subjectTeam = safeCall(() => getCombatantTeam(subjectCombatant), "", "team lookup");

  // During an Encounter, use the same relation as combat reactions.
  if (combat && subjectCombatant) {
    const seen = new Set();
    const result = [];
    const combatants = Array.from(combat.combatants?.contents || combat.combatants || []);

    for (const combatant of combatants) {
      if (combatant.id === subjectCombatant.id) continue;

      const combatTokenId = combatant.tokenId || combatant.token?.id || null;
      const token = combatTokenId
        ? sceneTokens.find(entry => entry?.id === combatTokenId || entry?.document?.id === combatTokenId) || null
        : tokenForActor(combatant?.actor);
      const team = getCombatantTeam(combatant);
      const allied = subjectTeam && team
        ? subjectTeam === team
        : areTeamAllies(subjectToken || subjectCombatant.token, token || combatant.token, combat);
      if (!allied) continue;
      const actor = token?.actor || combatant?.actor;
      if (!actor) continue;
      const key = actorIdentity(actor, token);
      if (!key || key === subjectKey || seen.has(key)) continue;

      // Não usar outra cópia da mesma ficha como fallback do Token do Combatant.
      if (canvas?.ready && sceneTokens.length && !token) continue;
      if (!game.user?.isGM && token?.document?.hidden) continue;

      seen.add(key);
      result.push({ actor, token, user: null, team });
    }

    return result;
  }

  // Outside the Encounter, show player characters present in the scene.
  const users = Array.from(game.users?.contents || game.users || []).filter(user => !user?.isGM);
  const seen = new Set();
  const result = [];

  for (const user of users) {
    let actor = user?.character || null;
    if (!actor) {
      actor = (game.actors?.contents || []).find(candidate => actorOwnedByPlayer(candidate, user)) || null;
    }
    if (!actor || actorIdentity(actor) === subjectKey || seen.has(actorIdentity(actor))) continue;

    const token = sceneTokens.find(entry => entry?.actor?.id === actor.id) || null;
    if (canvas?.ready && sceneTokens.length && !token) continue;
    if (!game.user?.isGM && token?.document?.hidden) continue;
    if (subjectToken && token && !areTeamAllies(subjectToken, token, combat)) continue;

    seen.add(actorIdentity(token?.actor || actor, token));
    result.push({ actor: token?.actor || actor, token, user });
  }

  return result;
}

function allyRows(subjectActor, preparedEntries = null) {
  const entries = Array.isArray(preparedEntries) ? preparedEntries : alliedActorEntries(subjectActor);
  if (!entries.length) {
    return `<div class="dbu-hud-allies-empty"><i class="fas fa-user-friends"></i><span>Nenhum aliado na cena</span></div>`;
  }

  return entries.map(({ actor, user }) => {
    const lp = {
      value: number(actor.system?.lifePoints?.value, 0),
      max: number(actor.system?.lifePoints?.max, 0)
    };
    const pct = percent(lp.value, lp.max);
    const low = pct <= 25;
    const down = lp.max > 0 && lp.value <= 0;
    return `<div class="dbu-hud-ally${low ? " low" : ""}${down ? " down" : ""}" title="${esc(actor.name)} · LP ${esc(lp.value)} / ${esc(lp.max)}">
      <img src="${esc(actor.img || "icons/svg/mystery-man.svg")}" alt="${esc(actor.name)}">
      <div class="dbu-hud-ally-copy">
        <strong>${esc(actor.name)}</strong>
        <div class="dbu-hud-ally-bar"><span style="width:${pct}%"></span></div>
      </div>
    </div>`;
  }).join("");
}

function safeCall(fn, fallback, label = "HUD") {
  try {
    return fn();
  } catch (error) {
    console.warn(`DBU HUD | ${label}:`, error);
    return fallback;
  }
}

function canControl(actor) {
  return !!actor && !!(game.user?.isGM || actor.isOwner);
}

function tokenFromContext(context = {}) {
  const direct = context?.token?.object ?? context?.token ?? null;
  if (direct?.actor) return direct;
  const tokenId = context?.tokenId || null;
  if (tokenId) {
    const byId = canvas?.tokens?.get?.(tokenId);
    if (byId?.actor) return byId;
  }
  return null;
}

function actorFromContext(context = {}) {
  const direct = context?.actor;
  if (direct?.documentName === "Actor") return direct;
  if (direct?.actor?.documentName === "Actor") return direct.actor;
  const token = tokenFromContext(context);
  if (token?.actor) return token.actor;
  if (context?.actorId) {
    const byId = game.actors?.get?.(context.actorId);
    if (byId) return byId;
  }
  return null;
}

function selectedToken() {
  return (canvas?.tokens?.controlled || []).find(token => canControl(token?.actor)) || null;
}

function resolveHudSubject(context = {}, { keepCurrent = false } = {}) {
  // A bound scene Token is authoritative, even if its Synthetic Actor shares
  // actor.id with several other creatures. Never silently revert to the base.
  if (keepCurrent && state.tokenId) {
    const token = resolveSceneToken(state.sceneId, state.tokenId);
    if (!token?.actor || (state.sceneId && canvas?.scene?.id !== state.sceneId)) {
      return { actor: null, token: null, missingToken: true };
    }
    return { actor: token.actor, token };
  }

  const explicitToken = tokenFromContext(context);
  if (explicitToken?.actor) return { actor: explicitToken.actor, token: explicitToken };

  if (keepCurrent && state.actorId) {
    const actor = game.actors?.get?.(state.actorId) || null;
    return { actor, token: null };
  }

  const actor = actorFromContext(context);
  if (actor) return { actor, token: tokenForActor(actor) };

  const controlled = selectedToken();
  if (controlled?.actor) return { actor: controlled.actor, token: controlled };

  const character = game.user?.character || null;
  return { actor: character, token: tokenForActor(character) };
}

function getCapacity(actor) {
  try {
    if (globalThis.DBU?.getCapacity) return globalThis.DBU.getCapacity(actor);
  } catch {}
  const max = number(actor?.system?.status?.maxCapacity, 0);
  const spent = number(actor?.system?.status?.capacitySpent, 0);
  return { max, spent, left: Math.max(0, max - spent) };
}

function isManifestedPowerEntry(entry) {
  const type = String(
    entry?.transformationType
      ?? entry?.type
      ?? entry?.transformation_type
      ?? ""
  ).trim().toLowerCase().replace(/[\s-]+/g, "_");
  const catalogKey = String(entry?.catalogKey || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  const name = String(entry?.name || "").trim();

  return type === "manifested_power"
    || catalogKey === "manifested_power"
    || /^manifested\s+power(?:\b|\s*[:—-])/i.test(name);
}

function activeTransformNames(actor) {
  return (actor?.system?.transformations || [])
    .filter(entry => entry?.active && !isManifestedPowerEntry(entry))
    .map(entry => entry?.name || "Transformation");
}

function activeAuraName(actor) {
  return (actor?.system?.signatureAuras || []).find(entry => entry?.active)?.name || "Sem aura";
}

function energyChargeState(actor) {
  try {
    const charge = actor?.getFlag?.("world", "dbuEnergyChargeState") || null;
    return charge?.active ? charge : null;
  } catch {
    return null;
  }
}

function combatLabel(actor, token = null) {
  const combat = game.combat;
  if (!combat) return "Fora de combate";
  const combatant = combatantForIdentity(actor, token, combat);
  if (!combatant) return `Round ${number(combat.round, 0)} · fora da iniciativa`;
  return `Round ${number(combat.round, 0)}${combat.combatant?.id === combatant.id ? " · SEU TURNO" : ""}`;
}

function percent(value, max) {
  return max > 0 ? Math.max(0, Math.min(100, Math.round(value / max * 100))) : 0;
}

function resource(label, value, max, kind, title = "") {
  const icons = { lp: "fas fa-heart", ki: "fas fa-bolt", capacity: "fas fa-fire" };
  const valuePercent = percent(value, max);
  return `<div class="dbu-hud-resource ${esc(kind)}${valuePercent <= 25 ? " low" : ""}"${title ? ` title="${esc(title)}"` : ""}>
    <div class="dbu-hud-resource-line"><span><i class="${icons[kind] || "fas fa-circle"}"></i>${esc(label)}</span><b>${esc(value)} <em>/ ${esc(max)}</em></b></div>
    <div class="dbu-hud-resource-bar"><span style="width:${valuePercent}%"></span><i></i></div>
  </div>`;
}

function actionButton(action, icon, label, options = {}) {
  const classes = ["dbu-hud-action", options.primary ? "primary" : "", options.alert ? "alert" : ""]
    .filter(Boolean).join(" ");
  const badge = options.badge ? `<span class="dbu-hud-badge">${esc(options.badge)}</span>` : "";
  return `<button type="button" class="${classes}" data-dbu-hud-action="${esc(action)}" title="${esc(options.title || label)}">
    <i class="${esc(icon)}"></i><span>${esc(label)}</span>${badge}
  </button>`;
}

function standardFavoriteButtons(actor) {
  const favorites = getStandardFavorites();
  return favorites.map((key, index) => {
    const def = resolveManeuverAction(key, actor);
    if (!def || (key === "aura" && uses093(actor.system))) return "";
    const available = typeof def.available !== "function" || def.available(actor);
    const detail = typeof def.detail === "function" ? def.detail(actor) : "";
    return `<button type="button" class="dbu-hud-action ${index === 0 ? "primary" : ""} dbua-hud-favorite" data-dbu-hud-action="standard-favorite" data-standard-key="${esc(key)}" ${available ? "" : "disabled"} title="${esc(available ? (detail || `${def.label} — favorito Standard`) : `${def.label} não está disponível agora`)}">
      <i class="${esc(def.icon || "fas fa-star")}"></i><span>${esc(def.label)}</span><span class="dbua-favorite-star"><i class="fas fa-star"></i></span>
    </button>`;
  }).join("");
}

function resolveHudFavorite(id, actor) {
  if (!id.startsWith("maneuver:")) return null;
  const maneuver = id.slice("maneuver:".length);
  const definition = resolveManeuverAction(maneuver, actor);
  if (!definition) return null;
  return {
    id, maneuver, tab: definition.effectiveType, label: definition.label, icon: definition.icon,
    cost: definition.cost, mode: "integrada", detail: typeof definition.detail === "function" ? definition.detail(actor) || definition.limit : definition.detail || definition.limit
  };
}

function hudActionIssue(entry, actor, pendingActions) {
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
function turnRequest(actor, token) {
  const combat = game.combat;
  if (!combat?.started || !canControl(actor) || !combat.combatant ||
      combatantForIdentity(actor, token, combat)?.id !== combat.combatant.id) return null;
  return { combatId: combat.id, round: combat.round, turn: combat.turn, combatantId: combat.combatant.id };
}

async function advanceTurn(request, sender) {
  const combat = game.combat;
  const current = combat?.combatant;
  if (!game.user.isGM || !combat?.started || combat.id !== request.combatId ||
      combat.round !== request.round || combat.turn !== request.turn || current?.id !== request.combatantId ||
      (!sender.isGM && !current.actor?.testUserPermission(sender, "OWNER")) || advancing.has(combat.id)) return;
  advancing.add(combat.id);
  try { await combat.nextTurn(); } finally { advancing.delete(combat.id); }
}

function hudContent(actor, token) {
  const tabs = hudTabsForActor(actor.system, setting(HUD_TABS_SETTING));
  if (state.hudTab && !tabs.some(tab => tab.id === state.hudTab)) {
    state.hudTab = null;
    state.hudSelected = null;
    state.hudDetail = false;
  }
  const lp = {
    value: number(actor.system?.lifePoints?.value, 0),
    max: number(actor.system?.lifePoints?.max, 0)
  };
  const ki = {
    value: number(actor.system?.kiPool?.value, 0),
    max: number(actor.system?.kiPool?.max, 0)
  };
  const capacity = getCapacity(actor);
  const weather = actor.system._battleRegion;
  const weatherLabel = weatherNames[weather?.weather];
  const { normal, boosted } = calculateMovement(actor.system);
  const tier = number(actor.system?.tier, 1);
  const baseTier = number(actor.system?.baseTier, tier);
  const transformations = activeTransformNames(actor);
  const aura = activeAuraName(actor);
  const charge = energyChargeState(actor);
  const terrain = getTerrainLiftState(actor);
  const terrainShield = terrain ? Math.max(0, number(terrain.shieldReduction, 5 * Math.max(1, number(terrain.hardness, 1)))) : 0;
  const grapple = safeCall(() => StandardActions.getGrappleState(actor), null, "Grapple state");
  const powerStacks = Math.max(0, number(actor.system?.tracking?.powerStacks, 0));
  const pressure = racialResourceView093(actor);
  const pendingSteadfast = Object.values(actor.system?.thresholds || {}).some(threshold => threshold?.pending);
  const budget = standardActionBudget(actor);
  const threshold = [["critical", "Crítico"], ["injured", "Ferido"], ["bruised", "Machucado"]]
    .find(([key]) => actor.system.thresholds?.[key]?.crossed)?.[1] || "Saudável";
  const pendingActions = safeCall(() => getPendingActions(actor), [], "pending actions");
  const pending = pendingActions.length;
  const targets = game.user?.targets?.size || 0;
  const turn = combatLabel(actor, token);
  const activeForm = transformations.length ? transformations.join(" + ") : "Forma base";
  const chargeLabel = charge
    ? `Energy Charge ${number(charge.gatheredCharges, 0)} · ${charge.attackName || "Ataque"}`
    : "Sem Energy Charge";

  const showAllies = !!setting("combatHudShowAllies", true);
  const allyEntries = showAllies
    ? safeCall(() => alliedActorEntries(actor, token), [], "allies panel")
    : [];
  state.relevantActorIds = new Set([
    actor.id,
    ...allyEntries.map(entry => entry?.actor?.id).filter(Boolean)
  ]);
  state.relevantActorKeys = new Set([
    actorIdentity(actor, token),
    ...allyEntries.map(entry => actorIdentity(entry.actor, entry.token))
  ].filter(Boolean));
  state.relevantTokenKeys = new Set([
    tokenIdentity(token),
    ...allyEntries.map(entry => tokenIdentity(entry.token))
  ].filter(Boolean));
  const allies = showAllies ? allyRows(actor, allyEntries) : "";
  const independentAllies = showAllies && !!setting("combatHudAlliesIndependent", false);


  const conditions = (actor.system.conditions || []).map(row => effectiveCondition(actor.system, row.id)).filter(row => row?.active);
  const combatStatus = [
    budget.inCombat ? `<span>Padrão <b>${budget.remaining}/${budget.limit}</b></span>
      ${budget.counter ? `<span>Counter <b>${budget.counter.remaining}/${budget.counter.granted}</b></span>
      <button type="button" data-dbu-hud-action="convert-counter" ${canConvertAction(roundPools093(actor)) ? "" : "disabled"} title="Converter uma ação padrão em Counter">Padrão → Counter</button>` : ""}
      <span>Ataques <b>${number(actor.system.combatTabState?.roundAttackCount, 0)}</b></span>
      <span>Esquivas <b>${number(actor.system.combatTabState?.roundDodgeCount, 0)}</b></span>
      ${actor.system.transformationMeta?.burstLimitUsed ? "<span>Burst Limit <b>usado</b></span>" : ""}` : "",
    pendingSteadfast ? '<button type="button" data-dbu-hud-action="panel">Steadfast pendente</button>' : "",
    ...conditions.map(row => `<span class="dbua-condition-tag">${esc(attackConditionNames[row.id] || row.name || row.id)}${row.stacks > 1 ? " ×" + number(row.stacks) : ""}</span>`)
  ].join("");
  const favoriteIds = hudFavorites(actor, token, getStandardFavorites());
  return `<section id="${HUD_ID}" class="dbu-combat-hud dbua-hud-v2" data-actor-id="${esc(actor.id)}" data-token-id="${esc(token?.id||"")}"
      data-dbu-hud-subject="${esc(actorIdentity(actor, token))}" aria-label="DBU Automation — HUD DBZ 2.0">
    <aside class="dbu-hud-player-card" data-dbu-hud-region="vitals" ${placementAttrs("combatHudVitals",{anchor:"top-left",x:72,y:82,scale:100,opacity:100})}>
      <button type="button" class="dbu-hud-drag-handle" data-dbu-hud-drag="vitals" title="Arrastar bloco de recursos">
      <i class="fas fa-grip-lines"></i></button>
      <button type="button" class="dbu-hud-identity" data-dbu-hud-action="sheet" title="Abrir ficha">
        <span class="dbu-hud-portrait-frame"><span class="dbu-hud-portrait">
        <img src="${esc(actor.img || "icons/svg/mystery-man.svg")}" alt="${esc(actor.name)}"></span></span>
        <span class="dbu-hud-character">
          <span class="dbu-hud-nameplate"><b>T${esc(tier)}</b><strong>${esc(actor.name)}</strong><em>BT ${esc(baseTier)}</em></span>
          <small class="${/SEU TURNO/.test(turn)?"turn":""}">${esc(turn)}</small>
        </span>
      </button>
      <div class="dbu-hud-resources">
        ${resource("VIDA · LP",lp.value,lp.max,"lp")}
        ${resource("KI",ki.value,ki.max,"ki")}
        ${resource("CAPACITY",capacity.left,capacity.max,"capacity",`${capacity.spent} gastos`)}
      </div>
      <div class="dbua-v2-vital-tags dbua-v2-speeds" role="group" aria-label="Velocidade de movimento">
        <span><i class="fas fa-walking" aria-hidden="true"></i>Normal Speed <b>${normal}</b> quad.</span>
        <span><i class="fas fa-running" aria-hidden="true"></i>Boosted Speed <b>${boosted}</b> quad.</span>
      </div>
      ${pressure.pressure ? `<div class="dbua-v2-pressure" aria-label="Demonic Pressure">
        <span title="Demonic Power"><i class="fas fa-fire" aria-hidden="true"></i> Power <b>${pressure.power}</b></span>
        <span title="Demonic Fatigue"><i class="fas fa-hourglass-half" aria-hidden="true"></i> Fatigue <b>${pressure.fatigue}</b></span>
      </div>` : ""}
      <div class="dbua-v2-vital-tags">
        ${pendingSteadfast ? `<button type="button" class="dbua-v2-weather-tag" data-dbu-hud-action="panel" title="Abrir pendências de combate"><i class="fas fa-dice-d10" aria-hidden="true"></i>Steadfast pendente</button>` : ""}
        ${weatherLabel ? `<button type="button" class="dbua-v2-weather-tag" data-dbu-hud-action="weather-details" aria-haspopup="dialog"
          title="Ver efeitos de ${esc(weatherLabel)}"><i class="fas fa-cloud" aria-hidden="true"></i>${esc(weatherLabel)} · Tier ${esc(weather.effectiveTier)}</button>` : ""}
        ${actor.system._battleRegion?.environment ? `<span title="Battle Environment${actor.system._battleRegion.hardness == null ? "" : ` · Hardness ${esc(actor.system._battleRegion.hardness)}`}"><i class="fas fa-mountain" aria-hidden="true"></i>${esc(environmentNames[actor.system._battleRegion.environment])}</span>` : ""}
        ${actor.system._battleRegion?.temporaryBroken ? `<span title="Até o início do próximo turno">Broken · ${esc(actor.system._battleRegion.temporaryBroken)}</span>` : ""}
        ${actor.system._battleRegion?.lightningImpediment ? '<span title="Até o fim da rodada">Impediment · Raio</span>' : ""}
        <span title="Transformation"><i class="fas fa-dragon"></i>${esc(activeForm)}</span>
        ${uses093(actor.system) ? "" : `<span title="Signature Aura"><i class="fas fa-sun"></i>${esc(aura)}</span>`}
        ${charge?`<span title="Energy Charge"><i class="fas fa-bolt"></i>${esc(number(charge.gatheredCharges,0))} EC</span>`:""}
        ${powerStacks?`<span title="Power Stacks"><i class="fas fa-fire"></i>POWER ${powerStacks}</span>`:""}
        ${terrain?`<span title="Terrain Lift"><i class="fas fa-mountain"></i>H${esc(terrain.hardness)} S${esc(terrainShield)}</span>`:""}
        ${grapple?`<span title="Grapple"><i class="fas fa-hand-rock"></i>${esc(grapple.role==="grappler"?"Grappler":"Grappled")}</span>`:""}
      </div>
      ${showAllies && !independentAllies?`<div class="dbua-v2-allies">
        <h4><i class="fas fa-users"></i> VIDA DOS ALIADOS
          <button type="button" class="dbua-v2-allies-detach" data-dbu-hud-action="hud-allies-detach"
          title="Desacoplar as barras de vida dos aliados e mover livremente">
            <i class="fas fa-external-link-alt"></i>
          </button>
        </h4>
        <div class="dbu-hud-allies-list">${allies}</div>
      </div>`:""}
    </aside>
    ${independentAllies?`<aside class="dbu-hud-allies-panel dbua-v2-allies-floating" data-dbu-hud-region="allies"
      ${placementAttrs("combatHudAllies",{anchor:"top-left",x:72,y:325,scale:100,opacity:100})}
      aria-label="Vida dos aliados — painel independente">
      <div class="dbua-v2-allies-floating-header">
        <button type="button" class="dbu-hud-drag-handle ally" data-dbu-hud-drag="allies"
          title="Arrastar painel dos aliados"><i class="fas fa-grip-lines"></i></button>
        <strong><i class="fas fa-users"></i> VIDA DOS ALIADOS</strong>
        <button type="button" class="dbua-v2-allies-attach" data-dbu-hud-action="hud-allies-attach"
          title="Recolocar as barras de vida abaixo dos seus recursos">
          <i class="fas fa-compress-arrows-alt"></i>
        </button>
      </div>
      <div class="dbu-hud-allies-list">${allies}</div>
    </aside>`:""}

    <div class="dbu-hud-dock" data-dbu-hud-region="dock">
      ${!state.collapsed ? hudV2Panel({
        tab: state.hudTab, actor, query: state.query, type: state.type, selected: state.hudSelected, detailOpen: state.hudDetail,
        favorites: favoriteIds, resolveFavorite: id => resolveHudFavorite(id, actor), pending, hiddenSpecial: setting(HUD_SPECIAL_SETTING, {}),
        showVillain: tabs.some(tab => tab.id === "villain"),
        available: entry => entry.id !== "aura" || !uses093(actor.system),
        unavailableReason: entry => hudActionIssue(entry, actor, pendingActions)
      }) : ""}
      <div class="dbua-v2-dock-row" data-dbu-hud-region="dock-row" role="navigation" aria-label="Menu de combate DBU">
        ${tabs.length ? `<div class="dbua-v2-dock-tabs" style="--tab-columns-wide:${tabs.length > 6 ? Math.ceil(tabs.length / 2) : tabs.length};--tab-columns-medium:${Math.ceil(tabs.length / Math.ceil(tabs.length / 4))}">
          ${hudV2Tabs(state.collapsed ? null : state.hudTab, pending, tabs)}</div>` : ""}
        ${combatStatus ? `<div class="dbua-dock-status dbua-dock-combat" role="group" aria-label="Estado de combate">${combatStatus}</div>` : ""}
        <div class="dbua-v2-dock-footer">
          <div class="dbua-dock-status" role="group" aria-label="Estado do personagem">
            <span>Limiar <b>${threshold}</b></span>
            <span>Karma <b>${number(actor.system.zsoul?.karma, 0)}</b></span>
          </div>
          <div class="dbua-v2-dock-tools">
          ${turnRequest(actor, token) ? '<button type="button" class="dbua-v2-utility" data-dbu-hud-action="skip-turn" title="Pular turno" aria-label="Pular turno"><i class="fas fa-forward-step"></i></button>' : ""}
          <button type="button" class="dbua-v2-utility" data-dbu-hud-action="spend-ki" title="Gastar Ki" aria-label="Gastar Ki">
            <i class="fas fa-bolt" aria-hidden="true"></i> Gastar Ki
          </button>
          <button type="button" class="dbua-v2-clash" data-dbu-hud-action="hud-clash" title="Clash de Might, Perícia ou Saving Throw">
            <i class="fas fa-dice-d10" aria-hidden="true"></i> Clash
          </button>
          <button type="button" class="dbua-v2-utility" data-dbu-hud-action="add-condition" aria-haspopup="dialog">
            <i class="fas fa-plus" aria-hidden="true"></i> Condição
          </button>
          <button type="button" class="dbua-v2-utility" data-dbu-hud-action="panel" title="Pendências e reações" aria-label="Pendências e reações">
            <i class="fas fa-shield-alt"></i> Pendências ${pending?`<sup>${pending}</sup>`:""}
          </button>
          <button type="button" class="dbua-v2-utility" data-dbu-hud-action="visualConfig"
            title="Configurar macros visuais, animações e efeitos do personagem" aria-label="Macros visuais">
            <i class="fas fa-palette"></i>
          </button>
          <button type="button" class="dbua-v2-utility" data-dbu-hud-action="settings" title="Configurar HUD" aria-label="Configurar HUD"><i class="fas fa-cog"></i></button>
          <button type="button" class="dbua-v2-utility" data-dbu-hud-action="close" title="Fechar HUD" aria-label="Fechar HUD"><i class="fas fa-times"></i></button>
          </div>
        </div>
      </div>
    </div>
  </section>`;
}

function applyUiState() {
  const body = document.body;
  body?.classList.toggle("dbu-combat-hud-open", state.open);
  body?.classList.toggle(
    "dbu-combat-hud-hotbar-hidden",
    state.open && !!setting("combatHudHideHotbar", false)
  );
  const launcher = document.getElementById(LAUNCHER_ID);
  if (launcher) {
    launcher.classList.toggle("active", state.open);
    launcher.hidden = state.open;
  }
}

function clearHudElement() {
  document.getElementById(HUD_ID)?.remove();
}

function openBattleWeatherDetails(actor) {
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

async function promptHudKi(actor) {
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

async function promptSelfCondition(actor) {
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

async function dispatchHudAction(button, actor, token) {
  const action = button.dataset.dbuHudAction;
  const api = globalThis.DBUAutomation;
  const context = { actor, token };

  if (action === "hud-tab") {
    const tab=String(button.dataset.hudTab||"");
    if (!hudTabsForActor(actor.system, setting(HUD_TABS_SETTING)).some(entry => entry.id === tab)) return;
    if (tab === "gm-panel") return openGmPanel({ toggle: false });
    state.hudTab=state.hudTab===tab?null:tab;
    state.hudSelected = null;
    state.hudDetail = false;
    state.query = state.type = "";
    return renderCombatHud();
  }
  if (action === "hud-tab-close") {
    state.hudTab=null;
    state.hudSelected = null;
    state.hudDetail = false;
    state.query = state.type = "";
    return renderCombatHud();
  }
  if (action === "hud-select" || action === "hud-back") {
    state.hudDetail = action === "hud-select";
    if (state.hudDetail) state.hudSelected = button.dataset.hudId;
    const root = await renderCombatHud();
    const back = root?.querySelector('[data-dbu-hud-action="hud-back"]');
    if (state.hudDetail && back?.getClientRects().length) back.focus({ preventScroll: true });
    if (!state.hudDetail) {
      root?.querySelector('[data-dbu-hud-action="hud-select"][aria-pressed="true"]')?.focus({ preventScroll: true });
    }
    return root;
  }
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
  if (action === "hud-run")return runV2Action(button.dataset.hudId,actor,token);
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
  if (action === "hud-clash")return rollHudClash(actor,token);
  if (action === "add-condition") return promptSelfCondition(actor);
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

async function saveHudPlacement(prefix, anchor, x, y) {
  await saveHudPreferences({
    [`${prefix}Anchor`]: anchor,
    [`${prefix}X`]: Math.max(0, Math.round(x)),
    [`${prefix}Y`]: Math.max(0, Math.round(y))
  });
}

function attachHudDrag(root, selector, prefix) {
  const panel = root.querySelector(selector);
  const handle = panel?.querySelector(`[data-dbu-hud-drag="${prefix === "combatHudVitals" ? "vitals" : "allies"}"]`);
  if (!panel || !handle || boundHudControls.has(handle)) return;
  boundHudControls.add(handle);

  handle.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    const rect = panel.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const startLeft = rect.left;
    const startTop = rect.top;
    const pointerId = event.pointerId;
    panel.classList.add("dragging");
    invalidateHudRegion(panel);

    // Durante o arraste usamos origem superior esquerda para que o movimento
    // continue natural mesmo quando o jogador alterou a escala do bloco.
    panel.setAttribute("data-dbu-anchor", "top-left");
    panel.style.setProperty("left", `${Math.round(startLeft)}px`, "important");
    panel.style.setProperty("top", `${Math.round(startTop)}px`, "important");
    panel.style.setProperty("right", "auto", "important");
    panel.style.setProperty("bottom", "auto", "important");
    handle.setPointerCapture?.(pointerId);

    const move = moveEvent => {
      if (moveEvent.pointerId !== pointerId) return;
      const currentRect = panel.getBoundingClientRect();
      const maxLeft = Math.max(6, window.innerWidth - currentRect.width - 6);
      const maxTop = Math.max(6, window.innerHeight - currentRect.height - 6);
      const left = Math.max(6, Math.min(maxLeft, startLeft + moveEvent.clientX - startX));
      const top = Math.max(6, Math.min(maxTop, startTop + moveEvent.clientY - startY));
      panel.style.setProperty("left", `${Math.round(left)}px`, "important");
      panel.style.setProperty("top", `${Math.round(top)}px`, "important");
      panel.style.setProperty("right", "auto", "important");
      panel.style.setProperty("bottom", "auto", "important");
    };

    const end = async endEvent => {
      if (endEvent.pointerId !== pointerId) return;
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      try { handle.releasePointerCapture?.(pointerId); } catch {}

      const finalRect = panel.getBoundingClientRect();
      const horizontal = finalRect.left + finalRect.width / 2 <= window.innerWidth / 2 ? "left" : "right";
      const vertical = finalRect.top + finalRect.height / 2 <= window.innerHeight / 2 ? "top" : "bottom";
      const anchor = `${vertical}-${horizontal}`;
      const x = horizontal === "left" ? finalRect.left : window.innerWidth - finalRect.right;
      const y = vertical === "top" ? finalRect.top : window.innerHeight - finalRect.bottom;
      try {
        await saveHudPlacement(prefix, anchor, x, y);
      } finally {
        panel.classList.remove("dragging");
        scheduleHudRender(10);
      }
    };

    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  });
}

function hudActionKey(root, button) {
  const { dbuHudAction, hudId, hudTab, standardKey } = button.dataset;
  return JSON.stringify([root.dataset?.dbuHudSubject, dbuHudAction, hudId, hudTab, standardKey]);
}

export function attachHudListeners(root, actor, token) {
  if (!boundHudControls.has(root)) {
    bindRuleSharing(root, actor);
    root.addEventListener?.("input", event => {
      const input = event.target;
      if (!input.matches("[data-hud-search], [data-hud-type]") || event.isComposing) return;
      const search = input.hasAttribute("data-hud-search");
      state[search ? "query" : "type"] = input.value;
      const cursor = search ? input.selectionStart : null;
      void renderCombatHud().then(() => {
        const next = root.querySelector(search ? "[data-hud-search]" : "[data-hud-type]");
        next?.focus({ preventScroll: true });
        if (cursor != null) next?.setSelectionRange(cursor, cursor);
      });
    });
    root.addEventListener?.("keydown", event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (event.key === "Escape" && state.hudTab) {
        event.preventDefault(); event.stopPropagation();
        const back = root.querySelector('[data-dbu-hud-action="hud-back"]');
        if (state.hudDetail && back?.getClientRects().length) back.click();
        else root.querySelector('[data-dbu-hud-action="hud-tab-close"]')?.click();
      } else if (event.key === "/" && !event.target.matches("input,select,textarea")) {
        const search = root.querySelector("[data-hud-search]");
        if (search) {
          event.preventDefault();
          if (search.getClientRects().length) search.focus();
          else {
            state.hudDetail = false;
            void renderCombatHud().then(menu => menu?.querySelector("[data-hud-search]")?.focus());
          }
        }
      } else if (!event.target.matches("input,select,textarea") && /^[1-9]$/.test(event.key)) {
        const tab = root.querySelectorAll("[data-hud-tab]")[Number(event.key) - 1];
        if (tab) { event.preventDefault(); tab.click(); }
      }
    });
    boundHudControls.add(root);
  }
  for (const button of root.querySelectorAll("[data-dbu-hud-action]")) {
    const key = hudActionKey(root, button);
    if (pendingHudActions.has(key)) button.setAttribute?.("aria-busy", "true");
    if (boundHudControls.has(button)) continue;
    boundHudControls.add(button);
    button.addEventListener("click", async event => {
      event.preventDefault();
      event.stopPropagation();
      if (button.disabled || pendingHudActions.has(key)) return;
      pendingHudActions.add(key);
      button.setAttribute?.("aria-busy", "true");
      try {
        await dispatchHudAction(button, actor, token);
      } catch (error) {
        console.error("DBU HUD | Ação", error);
        ui.notifications.error(error?.message || "Erro executando ação do HUD.");
      } finally {
        pendingHudActions.delete(key);
        for (const control of root.querySelectorAll('[aria-busy="true"]')) {
          if (hudActionKey(root, control) === key) control.removeAttribute?.("aria-busy");
        }
      }
    });
  }

  attachHudDrag(root, ".dbu-hud-player-card", "combatHudVitals");
  attachHudDrag(root, ".dbu-hud-allies-panel", "combatHudAllies");
}

export async function renderCombatHud() {
  if (!state.open || !setting("combatHudEnabled", true)) {
    clearHudElement();
    applyUiState();
    return null;
  }

  if (state.rendering) {
    state.renderAgain = true;
    return null;
  }

  state.rendering = true;
  try {
    const { actor, token } = resolveHudSubject({}, { keepCurrent: true });
    if (!actor || !canControl(actor)) return closeCombatHud();

    state.actorId = actor.id;
    state.tokenId = token?.id || null;
    state.sceneId = token ? tokenSceneId(token) || canvas?.scene?.id : null;
    const wrapper = document.createElement("div");
    wrapper.innerHTML = hudContent(actor, token);
    const next = wrapper.firstElementChild;
    if (!next) return null;

    const current = document.getElementById(HUD_ID);
    let root = next;
    if (current?.dataset.dbuHudSubject === next.dataset.dbuHudSubject) {
      refreshHudRegions(current, next);
      root = current;
    } else {
      rememberHudRegions(next);
      current?.remove();
      document.body.appendChild(next);
    }
    attachHudListeners(root, actor, token);
    applyUiState();
    return root;
  } catch (error) {
    console.error("DBU HUD | render failed:", error);
    ui.notifications?.error?.("DBU HUD: ocorreu um erro ao renderizar o HUD. Veja o console para detalhes.");
    return null;
  } finally {
    state.rendering = false;
    if (state.renderAgain) {
      state.renderAgain = false;
      queueMicrotask(renderCombatHud);
    }
  }
}

export function scheduleHudRender(delay = 60) {
  if (!state.open) return;
  if (state.renderTimer) clearTimeout(state.renderTimer);
  state.renderTimer = setTimeout(() => {
    state.renderTimer = null;
    renderCombatHud();
  }, delay);
}

export async function openCombatHud(context = {}) {
  if (!setting("combatHudEnabled", true)) {
    ui.notifications.warn("DBU HUD: ative o HUD nas Configurações do Módulo.");
    return null;
  }

  const { actor, token } = resolveHudSubject(context);
  if (!actor) {
    ui.notifications.warn("DBU HUD: selecione um token ou configure um personagem para o usuário.");
    return null;
  }
  if (!canControl(actor)) {
    ui.notifications.warn(`Você não controla ${actor.name}.`);
    return null;
  }

  state.open = true;
  state.query = state.type = "";
  state.hudTab = null;
  state.hudDetail = false;
  state.hudSelected = null;
  state.actorId = actor.id;
  state.tokenId = token?.id || null;
  state.sceneId = token ? tokenSceneId(token) || canvas?.scene?.id : null;
  return renderCombatHud();
}

export function closeCombatHud() {
  state.open = false;
  state.hudTab = null;
  state.hudSelected = null;
  state.hudDetail = false;
  state.relevantActorIds = new Set();
  state.relevantTokenKeys = new Set();
  state.relevantActorKeys = new Set();
  state.sceneId = null;
  state.tokenId = null;
  if (state.renderTimer) clearTimeout(state.renderTimer);
  state.renderTimer = null;
  clearHudElement();
  applyUiState();
  return true;
}

export async function toggleCombatHud(context = {}) {
  if (state.open) return closeCombatHud();
  return openCombatHud(context);
}

function ensureLauncher() {
  const enabled = setting("combatHudEnabled", true);
  const existing = document.getElementById(LAUNCHER_ID);
  if (!enabled) {
    existing?.remove();
    closeCombatHud();
    return null;
  }
  if (existing) {
    applyUiState();
    return existing;
  }

  const button = document.createElement("button");
  button.type = "button";
  button.id = LAUNCHER_ID;
  button.className = "dbu-combat-hud-launcher";
  button.title = "Abrir HUD de Combate DBU";
  button.innerHTML = '<i class="fas fa-dragon"></i><span>DBU HUD</span>';
  button.addEventListener("click", event => {
    event.preventDefault();
    toggleCombatHud();
  });
  document.body.appendChild(button);
  applyUiState();
  return button;
}

function syncEnabledState() {
  if (!setting("combatHudEnabled", true)) closeCombatHud();
  ensureLauncher();
  applyUiState();
}

function registerSettingsNow() {
  if (settingsRegistered || !globalThis.game?.settings) return;
  registerPlayerPreferences();
  const BaseMenu = globalThis.foundry?.applications?.api?.ApplicationV2 ?? globalThis.FormApplication;
  if (BaseMenu && game.settings.registerMenu) game.settings.registerMenu(MODULE_ID, "combatHudMenu", {
    name: "HUD de Combate DBU",
    label: "Preferências do HUD",
    hint: "Configure as abas e os painéis do seu HUD.",
    icon: "fas fa-gamepad",
    restricted: false,
    type: class extends BaseMenu {
      render() { return openCombatHudPreferences(); }
    }
  });
  const registry = game.settings.settings;
  const has = key => registry?.has?.(`${MODULE_ID}.${key}`);

  if (!has("combatHudEnabled")) game.settings.register(MODULE_ID, "combatHudEnabled", {
    name: "HUD de Combate DBU",
    hint: "Exibe um lançador para abrir o HUD personalizado do personagem.",
    scope: "client",
    config: false,
    type: Boolean,
    default: true,
    onChange: syncEnabledState
  });
  if (!has("combatHudAutoOpen")) game.settings.register(MODULE_ID, "combatHudAutoOpen", {
    name: "HUD DBU: abrir ao selecionar token",
    hint: "Abre ou troca automaticamente o HUD quando você seleciona um token controlável.",
    scope: "client",
    config: false,
    type: Boolean,
    default: false
  });
  if (!has("combatHudHideHotbar")) game.settings.register(MODULE_ID, "combatHudHideHotbar", {
    name: "HUD DBU: ocultar hotbar padrão",
    hint: "Oculta apenas visualmente a hotbar normal enquanto o HUD DBU estiver aberto.",
    scope: "client",
    config: false,
    type: Boolean,
    default: false,
    onChange: applyUiState
  });
  const registerClientHidden = (key, type, defaultValue) => {
    if (has(key)) return;
    game.settings.register(MODULE_ID, key, {
      name: `HUD DBU: ${key}`,
      scope: "client",
      config: false,
      type,
      default: defaultValue
    });
  };
  registerClientHidden("combatHudV2Favorites", Object, {});
  registerClientHidden(HUD_TABS_SETTING, Object, DEFAULT_HIDDEN_HUD_TABS);
  registerClientHidden("combatHudVitalsAnchor", String, "top-left");
  registerClientHidden("combatHudVitalsX", Number, 72);
  registerClientHidden("combatHudVitalsY", Number, 82);
  registerClientHidden("combatHudVitalsScale", Number, 100);
  registerClientHidden("combatHudVitalsOpacity", Number, 100);
  registerClientHidden("combatHudShowAllies", Boolean, true);
  registerClientHidden("combatHudAlliesIndependent", Boolean, false);
  registerClientHidden("combatHudAlliesAnchor", String, "top-right");
  registerClientHidden("combatHudAlliesX", Number, 24);
  registerClientHidden("combatHudAlliesY", Number, 82);
  registerClientHidden("combatHudAlliesScale", Number, 100);
  registerClientHidden("combatHudAlliesOpacity", Number, 100);
  settingsRegistered = true;
}

export function registerCombatHudSettings() {
  if (settingsPrepared) return;
  settingsPrepared = true;
  registerSettingsNow();
}

export async function openCombatHudPreferences() {
  const hiddenTabs = setting(HUD_TABS_SETTING);
  const hiddenSpecial = setting(HUD_SPECIAL_SETTING, {});
  const vitals = hudPlacement("combatHudVitals", { anchor: "top-left", x: 72, y: 82 });
  const allies = hudPlacement("combatHudAllies", { anchor: "top-right", x: 24, y: 82 });
  const vitalsScale = clampSetting(setting("combatHudVitalsScale", 100), 50, 150, 100);
  const vitalsOpacity = clampSetting(setting("combatHudVitalsOpacity", 100), 25, 100, 100);
  const alliesScale = clampSetting(setting("combatHudAlliesScale", 100), 50, 150, 100);
  const alliesOpacity = clampSetting(setting("combatHudAlliesOpacity", 100), 25, 100, 100);
  const anchorOptions = (selected) => [
    ["top-left", "Superior esquerda"],
    ["top-right", "Superior direita"],
    ["bottom-left", "Inferior esquerda"],
    ["bottom-right", "Inferior direita"]
  ].map(([value, label]) => `<option value="${value}" ${selected === value ? "selected" : ""}>${label}</option>`).join("");

  const visibleTabOptions = HUD_TAB_OPTIONS.filter(tab => !tab.gmOnly || game.user?.isGM);
  const result = await Dialog.wait({
    title: "DBU HUD — Preferências",
    content: `<div class="dbu-auto-window dbu-hud-preferences">
      <div class="dbu-auto-section"><div class="dbu-auto-section-title"><span>HUD por jogador</span></div><div class="dbu-auto-section-body">
        <div class="form-group"><label><input id="dbu-hud-pref-enabled" type="checkbox" ${setting("combatHudEnabled", true) ? "checked" : ""}> Ativar HUD de Combate</label></div>
        <div class="form-group"><label><input id="dbu-hud-pref-auto" type="checkbox" ${setting("combatHudAutoOpen", false) ? "checked" : ""}> Abrir ao selecionar meu token</label></div>
        <div class="form-group"><label><input id="dbu-hud-pref-hotbar" type="checkbox" ${setting("combatHudHideHotbar", false) ? "checked" : ""}> Ocultar hotbar padrão enquanto o HUD estiver aberto</label></div>
      </div></div>

      <div class="dbu-auto-section"><div class="dbu-auto-section-title"><span>Abas visíveis</span></div><div class="dbu-auto-section-body dbu-hud-pref-offsets">
        ${visibleTabOptions.map(tab => `<div class="form-group"><label><input id="dbu-hud-pref-tab-${tab.id}" type="checkbox" ${hudTabHidden(tab.id, hiddenTabs) ? "" : "checked"}> ${tab.label}</label></div>`).join("")}
      </div></div>

      <details class="dbu-auto-section dbu-hud-pref-special">
        <summary class="dbu-auto-section-title"><span>Manobras Especiais visíveis</span><i class="fas fa-chevron-down" aria-hidden="true"></i></summary>
        <div class="dbu-auto-section-body">
          <button type="button" data-hud-special-select="all">Marcar todas</button>
          <button type="button" data-hud-special-select="none">Desmarcar todas</button>
          <div class="dbu-hud-pref-offsets">
            ${specialManeuvers093.map(([id, name]) => `<div class="form-group"><label><input id="dbu-hud-pref-special-${id}" type="checkbox" data-hud-special-maneuver ${hiddenSpecial[id] ? "" : "checked"}> ${esc(name)}</label></div>`).join("")}
          </div>
        </div>
      </details>

      <div class="dbu-auto-section"><div class="dbu-auto-section-title"><span>HP, Ki e Capacidade</span></div><div class="dbu-auto-section-body">
        <div class="form-group"><label>Posição base</label><select id="dbu-hud-pref-vitals-anchor">${anchorOptions(vitals.anchor)}</select></div>
        <div class="dbu-hud-pref-offsets">
          <div class="form-group"><label>Distância horizontal (px)</label><input id="dbu-hud-pref-vitals-x" type="number" min="0" max="2000" step="1" value="${vitals.x}"></div>
          <div class="form-group"><label>Distância vertical (px)</label><input id="dbu-hud-pref-vitals-y" type="number" min="0" max="2000" step="1" value="${vitals.y}"></div>
        </div>
        <div class="dbu-hud-pref-offsets">
          <div class="form-group"><label>Tamanho (%)</label><input id="dbu-hud-pref-vitals-scale" type="number" min="50" max="150" step="5" value="${vitalsScale}"></div>
          <div class="form-group"><label>Transparência / visibilidade (%)</label><input id="dbu-hud-pref-vitals-opacity" type="number" min="25" max="100" step="5" value="${vitalsOpacity}"></div>
        </div>
        <p class="notes"><i class="fas fa-grip-lines"></i> Você também pode arrastar o bloco de HP/Ki/Capacidade pela alça; a nova posição é salva automaticamente só para você.</p>
      </div></div>

      <div class="dbu-auto-section"><div class="dbu-auto-section-title"><span>HP dos aliados</span></div><div class="dbu-auto-section-body">
        <div class="form-group"><label><input id="dbu-hud-pref-allies" type="checkbox" ${setting("combatHudShowAllies", true) ? "checked" : ""}> Mostrar barras de vida dos aliados</label></div>
        <div class="form-group"><label><input id="dbu-hud-pref-allies-independent" type="checkbox" ${setting("combatHudAlliesIndependent", false) ? "checked" : ""}> Desacoplar do HUD principal — painel independente e arrastável</label></div>
        <p class="notes">Desmarcado: as barras permanecem logo abaixo dos seus recursos. Marcado: use a alça para movê-las ou configure a posição abaixo. É uma preferência individual do jogador.</p>
        <div class="form-group"><label>Posição do painel desacoplado</label><select id="dbu-hud-pref-allies-anchor">${anchorOptions(allies.anchor)}</select></div>
        <div class="dbu-hud-pref-offsets">
          <div class="form-group"><label>Distância horizontal (px)</label><input id="dbu-hud-pref-allies-x" type="number" min="0" max="2000" step="1" value="${allies.x}"></div>
          <div class="form-group"><label>Distância vertical (px)</label><input id="dbu-hud-pref-allies-y" type="number" min="0" max="2000" step="1" value="${allies.y}"></div>
        </div>
        <div class="dbu-hud-pref-offsets">
          <div class="form-group"><label>Tamanho (%)</label><input id="dbu-hud-pref-allies-scale" type="number" min="50" max="150" step="5" value="${alliesScale}"></div>
          <div class="form-group"><label>Transparência / visibilidade (%)</label><input id="dbu-hud-pref-allies-opacity" type="number" min="25" max="100" step="5" value="${alliesOpacity}"></div>
        </div>
        <p class="notes">As barras se atualizam normalmente nos dois modos. Com o painel desacoplado, suas posições, escala e transparência ficam salvas para o seu usuário.</p>
      </div></div>

      <p class="notes">As preferências são individuais.</p>
    </div>`,
    buttons: {
      reset: {
        icon: '<i class="fas fa-undo"></i>',
        label: "Padrão",
        callback: () => ({
          enabled: true, autoOpen: false, hideHotbar: false, hiddenTabs: DEFAULT_HIDDEN_HUD_TABS, hiddenSpecial: {},
          vitalsAnchor: "top-left", vitalsX: 72, vitalsY: 82, vitalsScale: 100, vitalsOpacity: 100,
          showAllies: true, alliesIndependent: false, alliesAnchor: "top-right", alliesX: 24, alliesY: 82, alliesScale: 100, alliesOpacity: 100
        })
      },
      save: {
        icon: '<i class="fas fa-save"></i>',
        label: "Salvar",
        callback: html => ({
          enabled: !!html.find("#dbu-hud-pref-enabled").prop("checked"),
          autoOpen: !!html.find("#dbu-hud-pref-auto").prop("checked"),
          hideHotbar: !!html.find("#dbu-hud-pref-hotbar").prop("checked"),
          hiddenTabs: Object.fromEntries(visibleTabOptions.map(tab => [
            tab.id, !html.find(`#dbu-hud-pref-tab-${tab.id}`).prop("checked")
          ])),
          hiddenSpecial: Object.fromEntries(specialManeuvers093
            .filter(([id]) => !html.find(`#dbu-hud-pref-special-${id}`).prop("checked"))
            .map(([id]) => [id, true])),
          vitalsAnchor: String(html.find("#dbu-hud-pref-vitals-anchor").val() || "top-left"),
          vitalsX: clampSetting(html.find("#dbu-hud-pref-vitals-x").val(), 0, 2000, 72),
          vitalsY: clampSetting(html.find("#dbu-hud-pref-vitals-y").val(), 0, 2000, 82),
          vitalsScale: clampSetting(html.find("#dbu-hud-pref-vitals-scale").val(), 50, 150, 100),
          vitalsOpacity: clampSetting(html.find("#dbu-hud-pref-vitals-opacity").val(), 25, 100, 100),
          showAllies: !!html.find("#dbu-hud-pref-allies").prop("checked"),
          alliesIndependent: !!html.find("#dbu-hud-pref-allies-independent").prop("checked"),
          alliesAnchor: String(html.find("#dbu-hud-pref-allies-anchor").val() || "top-right"),
          alliesX: clampSetting(html.find("#dbu-hud-pref-allies-x").val(), 0, 2000, 24),
          alliesY: clampSetting(html.find("#dbu-hud-pref-allies-y").val(), 0, 2000, 82),
          alliesScale: clampSetting(html.find("#dbu-hud-pref-allies-scale").val(), 50, 150, 100),
          alliesOpacity: clampSetting(html.find("#dbu-hud-pref-allies-opacity").val(), 25, 100, 100)
        })
      },
      cancel: { label: "Cancelar", callback: () => null }
    },
    default: "save",
    close: () => null,
    render: html => {
      html.find("[data-hud-special-select]").on("click", event => {
        html.find("[data-hud-special-maneuver]").prop("checked", event.currentTarget.dataset.hudSpecialSelect === "all");
      });
    }
  }, { width: 520, classes: ["dbu-auto-dialog", "dbu-hud-preferences-dialog"] });

  if (!result) return null;
  await saveHudPreferences({
    combatHudAutoOpen: result.autoOpen,
    combatHudHideHotbar: result.hideHotbar,
    [HUD_TABS_SETTING]: result.hiddenTabs,
    [HUD_SPECIAL_SETTING]: result.hiddenSpecial,
    combatHudVitalsAnchor: result.vitalsAnchor,
    combatHudVitalsX: result.vitalsX,
    combatHudVitalsY: result.vitalsY,
    combatHudVitalsScale: result.vitalsScale,
    combatHudVitalsOpacity: result.vitalsOpacity,
    combatHudShowAllies: result.showAllies,
    combatHudAlliesIndependent: result.alliesIndependent,
    combatHudAlliesAnchor: result.alliesAnchor,
    combatHudAlliesX: result.alliesX,
    combatHudAlliesY: result.alliesY,
    combatHudAlliesScale: result.alliesScale,
    combatHudAlliesOpacity: result.alliesOpacity,
    combatHudEnabled: result.enabled,
  });
  syncEnabledState();
  if (state.open) scheduleHudRender(10);
  return result;
}

function addTokenHudButton(app, html, data) {
  if (!setting("combatHudEnabled", true)) return;
  const tokenId = data?._id || data?.id || app?.object?.id || app?.object?.document?.id;
  const token = tokenId ? canvas?.tokens?.get?.(tokenId) : app?.object;
  const actor = token?.actor;
  if (!actor || !canControl(actor)) return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root || root.querySelector("[data-dbu-combat-hud-button]")) return;
  const column = root.querySelector(".col.right") || root.querySelector(".right") || root;
  const control = document.createElement("button");
  control.type = "button";
  control.className = "control-icon";
  control.dataset.dbuCombatHudButton = "1";
  control.title = "DBU — HUD de Combate";
  control.innerHTML = '<i class="fas fa-gamepad"></i>';
  control.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    // Tokens that share the same base Actor must not toggle each other off.
    // Compare the actual scene Token identity instead of the Actor ID.
    const isCurrentSubject = state.tokenId
      ? sameToken({ tokenId: state.tokenId, sceneId: state.sceneId }, token)
      : !token && state.actorId === actor.id;
    if (state.open && isCurrentSubject) closeCombatHud();
    else openCombatHud({ actor, token });
  });
  column.appendChild(control);
}

function isHudRelevantActorId(actorId) {
  if (!actorId) return false;
  return actorId === state.actorId || state.relevantActorIds?.has?.(actorId);
}

function refreshAdventureEquipment(item) {
  if (state.hudTab !== "adventure" || !item.parent) return;
  const actor = item.parent;
  if (tokenIdentity(actor) ? state.relevantActorKeys.has(actorIdentity(actor)) : actor.id === state.actorId) scheduleHudRender(80);
}

function removeOldHooks() {
  const old = globalThis.DBU_COMBAT_HUD_AUTOMATION;
  for (const [hook, id] of Object.entries(old?.hooks || {})) {
    try { Hooks.off(hook === "createChatMessageTurn" ? "createChatMessage" : hook, id); } catch {}
  }
}

export function initializeCombatHudAutomation() {
  registerSettingsNow();
  void migrateHudPreferences().catch(error => console.warn("DBU HUD | Preferências", error));
  removeOldHooks();

  state.hooks = {
    createChatMessageTurn: listenRequests("advance-turn", advanceTurn),
    renderTokenHUD: Hooks.on("renderTokenHUD", addTokenHudButton),
    controlToken: Hooks.on("controlToken", (token, controlled) => {
      if (!controlled || !canControl(token?.actor)) return;
      if (state.open || setting("combatHudAutoOpen", false)) {
        state.open = true;
        state.actorId = token.actor.id;
        state.tokenId = token.id;
        state.sceneId = tokenSceneId(token) || canvas?.scene?.id;
        scheduleHudRender(30);
      }
    }),
    dbuBattleRegionChanged: Hooks.on("dbuBattleRegionChanged", () => scheduleHudRender()),
    updateActor: Hooks.on("updateActor", actor => {
      if (tokenIdentity(actor)) {
        if (state.relevantActorKeys.has(actorIdentity(actor))) scheduleHudRender(80);
      } else if (isHudRelevantActorId(actor?.id)) {
        // Base Actor updates can affect linked Tokens, but not other unlinked
        // Synthetic Actors that happen to share its ID.
        scheduleHudRender(80);
      }
    }),
    updateToken: Hooks.on("updateToken", tokenDocument => {
      if (state.relevantTokenKeys.has(tokenIdentity(tokenDocument))) scheduleHudRender(80);
    }),
    createItem: Hooks.on("createItem", refreshAdventureEquipment),
    updateItem: Hooks.on("updateItem", refreshAdventureEquipment),
    deleteItem: Hooks.on("deleteItem", refreshAdventureEquipment),
    deleteToken: Hooks.on("deleteToken", tokenDocument => {
      if (state.tokenId && tokenIdentity(tokenDocument) === `Scene.${state.sceneId}.Token.${state.tokenId}`) {
        closeCombatHud();
      } else if (state.relevantTokenKeys.has(tokenIdentity(tokenDocument))) {
        scheduleHudRender(80);
      }
    }),
    updateCombat: Hooks.on("updateCombat", () => scheduleHudRender(60)),
    updateCombatant: Hooks.on("updateCombatant", () => scheduleHudRender(60)),
    deleteCombat: Hooks.on("deleteCombat", () => scheduleHudRender(60)),
    targetToken: Hooks.on("targetToken", user => {
      if (user?.id === game.user?.id) scheduleHudRender(30);
    }),
    createChatMessage: Hooks.on("createChatMessage", message => {
      if (isRelevantCombatMessage(message)) scheduleHudRender(90);
    }),
    updateChatMessage: Hooks.on("updateChatMessage", message => {
      if (isRelevantCombatMessage(message)) scheduleHudRender(90);
    }),
    deleteChatMessage: Hooks.on("deleteChatMessage", message => {
      if (isRelevantCombatMessage(message)) scheduleHudRender(90);
    }),
    canvasReady: Hooks.on("canvasReady", () => {
      ensureLauncher();
      scheduleHudRender(100);
    }),
    deleteActor: Hooks.on("deleteActor", actor => {
      if (actor?.id === state.actorId) closeCombatHud();
    })
  };

  ensureLauncher();
  globalThis.DBU_COMBAT_HUD_AUTOMATION = {
    version: VERSION,
    initialized: true,
    state,
    hooks: state.hooks,
    open: openCombatHud,
    close: closeCombatHud,
    toggle: toggleCombatHud,
    render: renderCombatHud,
    preferences: openCombatHudPreferences
  };
  console.log(`DBU Automation ${VERSION} | HUD de Combate pronto`);
  return globalThis.DBU_COMBAT_HUD_AUTOMATION;
}
