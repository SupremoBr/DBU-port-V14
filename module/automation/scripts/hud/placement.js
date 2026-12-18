import { saveHudPreferences, hudPreference as setting } from "../core/player-preferences.js";
import { invalidateHudRegion } from "../hud-render-state.js";
import { esc } from "./helpers.js";
import { boundHudControls } from "./state.js";

export function clampSetting(value, min, max, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

export function hudPlacement(prefix, defaults = {}) {
  const anchor = String(setting(`${prefix}Anchor`, defaults.anchor || "top-left"));
  const allowed = new Set(["top-left", "top-right", "bottom-left", "bottom-right"]);
  return {
    anchor: allowed.has(anchor) ? anchor : (defaults.anchor || "top-left"),
    x: clampSetting(setting(`${prefix}X`, defaults.x ?? 24), 0, 2000, defaults.x ?? 24),
    y: clampSetting(setting(`${prefix}Y`, defaults.y ?? 82), 0, 2000, defaults.y ?? 82)
  };
}

export function placementAttrs(prefix, defaults = {}) {
  const pos = hudPlacement(prefix, defaults);
  const scale = clampSetting(setting(`${prefix}Scale`, defaults.scale ?? 100), 50, 150, defaults.scale ?? 100);
  const opacity = clampSetting(setting(`${prefix}Opacity`, defaults.opacity ?? 100), 25, 100, defaults.opacity ?? 100);
  return `data-dbu-anchor="${esc(pos.anchor)}" style="--dbu-hud-pos-x:${pos.x}px;--dbu-hud-pos-y:${pos.y}px;--dbu-hud-scale:${scale / 100};--dbu-hud-opacity:${opacity / 100}"`;
}

async function saveHudPlacement(prefix, anchor, x, y) {
  await saveHudPreferences({
    [`${prefix}Anchor`]: anchor,
    [`${prefix}X`]: Math.max(0, Math.round(x)),
    [`${prefix}Y`]: Math.max(0, Math.round(y))
  });
}

export function attachHudDrag(root, selector, prefix, scheduleHudRender) {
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
      try { handle.releasePointerCapture?.(pointerId); } catch { /* Pointer capture may already be released. */ }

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
