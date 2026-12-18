import { readAutomationFlag } from "../../package.mjs";
import { gmOrOwnerSetFlag } from "./authority.js";
import { STATE_FLAG, num } from "./core.js";

function nextBuffId(buffs = []) {
  const ids = buffs.map(b => num(b?.id, 0)).filter(n => Number.isFinite(n));
  return (ids.length ? Math.max(...ids) : 0) + 1;
}

export function syncGeneratedBuff(buffs, marker, { effect, flat = 0, bT = 0, T = 0, name }) {
  const list = foundry.utils.deepClone(buffs || []);
  const idx = list.findIndex(b => String(b?.notes || "").includes(marker));
  const hasValue = !!(flat || bT || T);
  if (!hasValue) {
    if (idx >= 0) list.splice(idx, 1);
    return list;
  }
  const row = {
    id: idx >= 0 ? list[idx].id : nextBuffId(list),
    name,
    active: true,
    effect,
    flat: Math.trunc(flat),
    bT: Math.trunc(bT),
    T: Math.trunc(T),
    notes: marker
  };
  if (idx >= 0) list[idx] = row;
  else list.push(row);
  return list;
}

export function appendGeneratedBuff(buffs, marker, { effect, flat = 0, bT = 0, T = 0, name }) {
  const list = foundry.utils.deepClone(buffs || []);
  list.push({
    id: nextBuffId(list),
    name,
    active: true,
    effect,
    flat: Math.trunc(flat),
    bT: Math.trunc(bT),
    T: Math.trunc(T),
    notes: marker
  });
  return list;
}

export function removeGeneratedBuffByMarker(buffs, marker) {
  return foundry.utils.deepClone(buffs || []).filter(b => !String(b?.notes || "").includes(marker));
}

export function timedEffects(actor) {
  return foundry.utils.deepClone(readAutomationFlag(actor, `${STATE_FLAG}.timedEffects`) || []);
}

export async function writeTimedEffects(actor, timers, options = {}) {
  return gmOrOwnerSetFlag(actor, `${STATE_FLAG}.timedEffects`, timers || [], options);
}
