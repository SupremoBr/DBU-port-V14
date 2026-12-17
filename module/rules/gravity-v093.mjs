import { isNullStage093 } from "./majin-transformations-v093.mjs";
import { planetGravity } from './planet-gravity.mjs';
import { transformationEntryAspects } from './transformation-aspects-v093.mjs';
import { uses093 } from './v093.mjs';

export const gravityScope = 'DBU-MRR-OLD';
export const gravitySource = 'https://dbu-rpg.com/gravity/';
export const gravityRanges = ['1–4×', '5–10×', '11–50×', '51–100×', '101–200×', '201–500×', '501× ou mais'];
export const rank = value => Math.min(6, Math.max(0, Math.trunc(Number(value) || 0)));

export function sceneGravity(scene) {
  const config = scene?.getFlag?.(gravityScope, 'gravity');
  if (!config?.planetId) return rank(config?.manual);
  const planet = globalThis.game?.actors?.get?.(config.planetId);
  // Players without access to the planet only need its public GI.
  return planet?.type === 'planet' ? planetGravity(planet.system) : rank(config.cached);
}

export function gravityEffects(system, intensity) {
  const base = rank(system.gravityAcclimatization);
  let bonus = 0;
  let immune = false;
  for (const row of system.transformations || []) {
    if (!row.active || isNullStage093(row)) continue;
    if (row.catalogKey === 'r093_gravity_controller_gravity_controller') immune = true;
    const type = row.transformationType || '';
    if (type.startsWith('form_') || type === 'enhancement_transcendent' || (type === 'enhancement_power' && row.transcended)) {
      bonus += Math.ceil(transformationEntryAspects(system, row).tierRequirement / 2);
    }
  }
  const ga = rank(base + bonus);
  const gi = rank(intensity);
  const effective = immune ? 0 : Math.max(0, gi - ga);
  return { base, bonus, ga, gi, immune, effective, penalty: effective * (system.baseTier || 1),
    noSoar: effective >= 2, prone: effective >= 3, damage: effective >= 4 };
}

export function actorGravity(actor, system) {
  const scene = actor.token?.parent ?? globalThis.canvas?.scene ?? globalThis.game?.combat?.scene;
  const gi = sceneGravity(scene);
  const present = actor.token || (gi && Array.from(scene?.tokens || []).some(t => t.actorLink && t.actorId === actor.id));
  return gravityEffects(system, present ? gi : 0);
}

export function gravityDamage(system) {
  return Math.ceil((system.lifePoints?.max || 0) / 4);
}

// For other knockdowns (attacks, manual conditions). End-of-turn
// gravity is handled separately because it also knocks down already prone actors.
export function onProne(actor, changes, options) {
  if (options?.dbuGravityResolved || actor.type !== 'character' || !uses093(actor.system)) return;
  const rows = changes.system?.conditions ?? changes['system.conditions'];
  const prone = row => row.id === 'prone' && row.active;
  if (!Array.isArray(rows) || !rows.some(prone) || actor.system.conditions?.some(prone) || !actor.system._gravity?.damage) return;
  const lp = changes.system?.lifePoints?.value ?? changes['system.lifePoints.value'] ?? actor.system.lifePoints.value;
  const value = Math.max(0, lp - gravityDamage(actor.system));
  if (changes.system) (changes.system.lifePoints ??= {}).value = value;
  else changes['system.lifePoints.value'] = value;
}
