import { uses093 } from "./v093.mjs";

export const cookingTargets = [10, 14, 18, 22];
export const craftTargets = [6, 10, 14, 18, 22, 26];

export function hungerEffects093(stage, baseTier, surgency) {
  const current = [1, 2, 3].includes(stage) ? stage : 0;
  return {
    penalty: (current === 3 ? 3 : current === 2 ? 1 : 0) * baseTier,
    surgency: current === 3 ? 0 : Math.floor(surgency / (2 ** current))
  };
}

export function applyHunger093(system, baseTier) {
  if (!uses093(system) || !system.hungerStage) return;
  const { status, aptitudes } = system;
  const { penalty, surgency } = hungerEffects093(system.hungerStage, baseTier, status.surgency || 0);
  const delta = surgency - (status.surgency || 0);
  status.surgency = surgency;
  status.soak = Math.max(0, (status.soak || 0) - penalty);
  for (const roll of ["strike", "dodge", "wound"]) {
    const key = `${roll}BuffTotal`;
    aptitudes[key] = (aptitudes[key] || 0) - penalty;
  }
  if (delta) {
    const term = delta > 0 ? `+${delta}` : String(delta);
    status.healingSurge += term;
    if (status.primalSurge) status.primalSurge = status.primalSurge.replace(" LP & KP", term + " LP & KP");
    status.powerSurgeKi = Math.max(0, status.powerSurgeKi + delta);
  }
}

export function craftingCost093(type, target, { tech = false, food = false } = {}) {
  const index = craftTargets.indexOf(target);
  if (index < 0) return null;
  const time = { basic: "8 horas", weapon: "1 dia", apparel: "1 dia", vehicle: "5 dias", jacket: "5 dias" }[type];
  if (!time) return null;
  return {
    time,
    scrap: type === "jacket" ? 2 * (index + 1) : type === "vehicle" || (type === "basic" && tech) ? index + 1 : 0,
    ingredients: type === "basic" && food ? 1 : 0
  };
}
