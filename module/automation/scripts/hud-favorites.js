import { hudPreference, saveHudPreferences } from "./core/player-preferences.js";
import { actorIdentity } from "./core/token-identity.js";
import { HUD_V2_ACTIONS } from "./hud-v2-menu.js";

const preference = "combatHudV2Favorites";

export function favoriteIdForManeuver(key) {
  return HUD_V2_ACTIONS.find(action => action.maneuver === key || (action.id === key && !action.maneuver))?.id
    ?? `maneuver:${key}`;
}

export function hudFavorites(actor, token, legacyKeys) {
  const stored = hudPreference(preference, {})?.[actorIdentity(actor, token)];
  if (Array.isArray(stored?.ids)) return stored.ids;
  return [...new Set([...(Array.isArray(stored) ? stored : ["attack", "transform"]),
    ...legacyKeys.map(favoriteIdForManeuver)])];
}

let queue = Promise.resolve();
export function toggleHudFavorite(actor, token, id, legacyKeys) {
  const key = actorIdentity(actor, token);
  if (!key) return;
  queue = queue.catch(() => {}).then(() => {
    const ids = hudFavorites(actor, token, legacyKeys);
    const next = ids.includes(id) ? ids.filter(entry => entry !== id) : [...ids, id];
    return saveHudPreferences({ [preference]: { ...hudPreference(preference, {}), [key]: { ids: next } } });
  });
  return queue;
}
