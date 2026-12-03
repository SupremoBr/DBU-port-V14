import { Dialog } from '../helpers/foundry-compat.mjs';
import { rollBreakdownHTML } from '../helpers/roll-breakdown.mjs';
import { isOwnTurn093 } from './actions-v093.mjs';
import { hasChaoticMajin093, PURE_FORM_093 } from './majin-transformations-v093.mjs';
import { resolutionOwner } from './racial-resources-v093.mjs';
import { masteryLevel093 } from './transformation-aspects-v093.mjs';
import { uses093 } from './v093.mjs';

const path = 'system.rules093State.chaosDie';
const rolling = new Set();
const prompted = new WeakMap();

function turnKey(combat) {
  const combatant = combat?.combatant;
  return combat?.active !== false && combat?.round > 0 && combatant ? `${combat.id}:${combat.round}:${combat.turn}:${combatant.id}` : '';
}

function activePureForm(system) {
  return system.transformations?.find(form => form.active && form.catalogKey === PURE_FORM_093);
}

export function hasChaosDie093(system) {
  return uses093(system) && system.race === 'majin' && Boolean(activePureForm(system)
    || (hasChaoticMajin093(system) && system.transformations?.some(form =>
      form.active && form.catalogKey === 'r093_chaotic_majin_internalized_chaos')));
}

function chaosEffect(system, die, currentTier = system.tier, currentBaseTier = system.baseTier) {
  const multiplier = masteryLevel093(activePureForm(system) || {}) >= 3 ? 2 : 1;
  const tier = (currentTier || 1) * multiplier;
  const baseTier = (currentBaseTier || 1) * multiplier;
  return [
    null,
    { bonuses: { defense: -baseTier, soak: -baseTier }, label: `Defense Value e Soak −${baseTier}` },
    { bonuses: { strike: -baseTier, wound: -baseTier }, label: `Strike e Wound −${baseTier}` },
    { bonuses: { surgency: 2 * tier }, label: `Surgency +${2 * tier}` },
    { bonuses: { fo: tier, ma: tier }, label: `Modificadores de Force e Magic +${tier}` },
    { bonuses: { ag: tier, te: tier }, label: `Modificadores de Agility e Tenacity +${tier}` },
    { bonuses: { strike: tier, dodge: tier, wound: tier, soak: tier }, label: `Combat Rolls e Soak +${tier}` }
  ][die];
}

function currentResult(actor, combat) {
  const state = actor.system.rules093State?.chaosDie;
  return state?.key && state.key === turnKey(combat) && isOwnTurn093(actor, combat) ? state : null;
}

export function chaosDieView093(actor, combat = globalThis.game?.combat) {
  if (!hasChaosDie093(actor.system)) return null;
  const state = currentResult(actor, combat);
  return { result: state?.die, effect: chaosEffect(actor.system, state?.die)?.label,
    canRoll: !!turnKey(combat) && isOwnTurn093(actor, combat) && !state };
}

export function addChaosDieBonuses093(bonuses, actor, tier, baseTier, combat = globalThis.game?.combat) {
  const state = hasChaosDie093(actor.system) && currentResult(actor, combat);
  const effect = state && chaosEffect(actor.system, state.die, tier, baseTier);
  for (const [key, value] of Object.entries(effect?.bonuses || {})) bonuses[key] = (bonuses[key] || 0) + value;
}

function canResolve(actor) {
  return actor.isOwner && resolutionOwner(actor)?.id === globalThis.game?.user?.id;
}

export async function rollChaosDie093(actor, combat = globalThis.game?.combat) {
  const key = turnKey(combat);
  if (!canResolve(actor) || !key || !chaosDieView093(actor, combat)?.canRoll || rolling.has(actor.uuid)) return false;
  rolling.add(actor.uuid);
  try {
    const roll = await new Roll('1d6').evaluate();
    if (key !== turnKey(combat) || !chaosDieView093(actor, combat)?.canRoll) return false;
    const effect = chaosEffect(actor.system, roll.total);
    if (!effect) return false;
    await actor.update({ [path]: { key, combatId: combat.id, die: roll.total } });
    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor }),
      flavor: `Chaos Die · ${effect.label} até o fim do turno${rollBreakdownHTML([roll], roll.total)}`
    });
    return true;
  } finally {
    rolling.delete(actor.uuid);
  }
}

async function clearExpired(actor, combat, key) {
  const state = actor?.system.rules093State?.chaosDie;
  if (state?.combatId === combat.id && state.key !== key && canResolve(actor)) await actor.update({ [path]: null });
}

export async function clearChaosDieEncounter093(combat) {
  const actors = new Set(Array.from(combat.combatants || [], row => row.actor));
  await Promise.all(Array.from(actors, actor => clearExpired(actor, combat, '')));
}

export async function updateChaosDieTurn093(combat) {
  const key = turnKey(combat);
  if (!key) return clearChaosDieEncounter093(combat);
  const outgoing = combat.combatants?.get?.(combat.previous?.combatantId)?.actor;
  await clearExpired(outgoing, combat, key);
  if (turnKey(combat) !== key) return;
  const actor = combat.combatant?.actor;
  if (!actor || !canResolve(actor) || !chaosDieView093(actor, combat)?.canRoll || prompted.get(combat) === key) return;
  prompted.set(combat, key);
  const confirmed = await Dialog.confirm({
    title: `${actor.name} — Chaos Die`,
    content: '<p>Role 1d6 para aplicar o efeito até o fim deste turno.</p>',
    defaultYes: true
  }, { classes: ['dbua-system-dialog'] });
  if (confirmed && turnKey(combat) === key) await rollChaosDie093(actor, combat);
}
