import { hudPreference as setting } from "../core/player-preferences.js";
import { sameToken, tokenSceneId } from "../core/token-identity.js";
import { refreshHudRegions, rememberHudRegions } from "../hud-render-state.js";
import { bindHudControls } from "./events.js";
import { hudContent } from "./layout.js";
import { editHudPreferences } from "./preferences.js";
import { HUD_ID, LAUNCHER_ID, state } from "./state.js";
import { canControl, resolveHudSubject } from "./subject.js";

export function applyUiState() {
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

// Keep event handlers independent of the rendering module.
const controls = { renderCombatHud, scheduleHudRender, closeCombatHud, openCombatHudPreferences };

export function attachHudListeners(root, actor, token) {
  bindHudControls(root, actor, token, controls);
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

export function ensureLauncher() {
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

export function syncEnabledState() {
  if (!setting("combatHudEnabled", true)) closeCombatHud();
  ensureLauncher();
  applyUiState();
}

export async function openCombatHudPreferences() {
  const result = await editHudPreferences();
  if (!result) return null;
  syncEnabledState();
  if (state.open) scheduleHudRender(10);
  return result;
}

export function addTokenHudButton(app, html, data) {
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
