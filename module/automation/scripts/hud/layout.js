import { roundPools093 } from "../../../rules/actions-v093.mjs";
import { attackConditionNames, effectiveCondition } from "../../../rules/attack-conditions-v093.mjs";
import { racialResourceView093 } from "../../../rules/racial-resources-v093.mjs";
import { environmentNames, weatherNames } from "../../../rules/region-environment-v093.mjs";
import { canConvertAction, uses093 } from "../../../rules/v093.mjs";
import { standardActionBudget } from "../action-economy.js";
import { getPendingActions } from "../combat-panel.js";
import { hudPreference as setting } from "../core/player-preferences.js";
import { actorIdentity, combatantForIdentity, tokenIdentity } from "../core/token-identity.js";
import { hudFavorites } from "../hud-favorites.js";
import { hudTabsForActor, hudV2Panel, hudV2Tabs } from "../hud-v2-menu.js";
import { getTerrainLiftState } from "../maneuvers.js";
import { StandardActions, getStandardFavorites } from "../standard-actions.js";
import { calculateMovement } from "../standard-actions/movement.js";
import { hudActionIssue, resolveHudFavorite, turnRequest } from "./actions.js";
import { alliedActorEntries, allyRows } from "./allies.js";
import { esc, number, percent, safeCall } from "./helpers.js";
import { placementAttrs } from "./placement.js";
import { HUD_ID, HUD_SPECIAL_SETTING, HUD_TABS_SETTING, state } from "./state.js";

function getCapacity(actor) {
  try {
    if (globalThis.DBU?.getCapacity) return globalThis.DBU.getCapacity(actor);
  } catch { /* Fall back to the sheet values. */ }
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

function resource(label, value, max, kind, title = "") {
  const icons = { lp: "fas fa-heart", ki: "fas fa-bolt", capacity: "fas fa-fire" };
  const valuePercent = percent(value, max);
  return `<div class="dbu-hud-resource ${esc(kind)}${valuePercent <= 25 ? " low" : ""}"${title ? ` title="${esc(title)}"` : ""}>
    <div class="dbu-hud-resource-line"><span><i class="${icons[kind] || "fas fa-circle"}"></i>${esc(label)}</span><b>${esc(value)} <em>/ ${esc(max)}</em></b></div>
    <div class="dbu-hud-resource-bar"><span style="width:${valuePercent}%"></span><i></i></div>
  </div>`;
}

export function hudContent(actor, token) {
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
  const turn = combatLabel(actor, token);
  const activeForm = transformations.length ? transformations.join(" + ") : "Forma base";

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
          <button type="button" class="dbua-v2-utility" data-dbu-hud-action="surge" aria-haspopup="dialog" title="Healing Surge ou Power Surge">
            <i class="fas fa-meteor" aria-hidden="true"></i> Surge
          </button>
          <button type="button" class="dbua-v2-utility" data-dbu-hud-action="combat-states" aria-haspopup="dialog" title="Estados de combate">
            <i class="fas fa-sliders" aria-hidden="true"></i> Estados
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
