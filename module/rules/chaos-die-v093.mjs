import { Dialog } from '../helpers/foundry-compat.mjs';
import { rollBreakdownHTML } from '../helpers/roll-breakdown.mjs';
import { hasChaoticMajin093, PURE_FORM_093 } from './majin-transformations-v093.mjs';
import { resolutionOwner } from './racial-resources-v093.mjs';
import { masteryLevel093 } from './transformation-aspects-v093.mjs';
import { uses093 } from './v093.mjs';

const path = 'system.rules093State.chaosDie';
const rolling = new Set();
const prompted = new WeakMap();

function chaosRoundKey(combat) {
  return combat?.active !== false && combat?.round > 0 ? `${combat.id}:${combat.round}` : '';
}

function sameRound(storedKey, key) {
  // Older results stored turn and combatant after the round.
  return !!key && typeof storedKey === 'string' && (storedKey === key || storedKey.startsWith(key + ':'));
}

function activePureForm(system) {
  return system.transformations?.find(form => form.active && form.catalogKey === PURE_FORM_093);
}

function activeInternalizedChaos(system) {
  return hasChaoticMajin093(system) && system.transformations?.some(form =>
    form.active && form.catalogKey === 'r093_chaotic_majin_internalized_chaos');
}

export function hasChaosDie093(system) {
  return uses093(system) && system.race === 'majin' && Boolean(activePureForm(system) || activeInternalizedChaos(system));
}

const extraSources = {
  healing: 'Healing Surge', power: 'Controlled Chaos · Power', ki: 'Legendary Chaos · Ki Surge',
  other: 'Outro efeito autorizado pela mesa'
};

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

function encounterState(actor, combat) {
  const state = actor.system.rules093State?.chaosDie;
  return state?.combatId === combat?.id ? state : null;
}

function currentResult(actor, combat) {
  const state = encounterState(actor, combat);
  return sameRound(state?.key, chaosRoundKey(combat)) ? state : null;
}

function channeledChaosCount(state) {
  return Math.max(0, Math.trunc(Number(state?.channeledChaos) || 0));
}

export function chaosDieView093(actor, combat = globalThis.game?.combat) {
  if (!hasChaosDie093(actor.system)) return null;
  const key = chaosRoundKey(combat);
  const state = currentResult(actor, combat);
  const uses = encounterState(actor, combat);
  const mastery = masteryLevel093(activePureForm(actor.system) || {});
  const participating = !!key && [...combatActors(combat)].some(candidate => candidate.uuid === actor.uuid);
  return {
    result: state?.die, effect: chaosEffect(actor.system, state?.die)?.label,
    channeledChaos: key ? channeledChaosCount(uses) : 0,
    canRoll: participating && !sameRound(uses?.openingKey ?? uses?.key, key),
    canReroll: participating && !!state && !!activeInternalizedChaos(actor.system) && !uses?.rerolled,
    extras: Object.keys(extraSources).filter(source => participating && (
      (source === 'healing' && activePureForm(actor.system) && uses?.healingRound !== combat.round)
      || (source === 'power' && mastery >= 2 && uses?.powerRound !== combat.round)
      || (source === 'ki' && mastery >= 4 && !uses?.kiUsed)
      || source === 'other'
    ))
  };
}

export async function promptChaosDieExtra093(actor, combat = globalThis.game?.combat) {
  const available = chaosDieView093(actor, combat)?.extras || [];
  if (!available.length || !canResolve(actor)) return false;
  const key = chaosRoundKey(combat);
  let source;
  try {
    source = await Dialog.wait({
      title: 'Chaos Die · Rolagem extra',
      content: '<p>Escolha o efeito que permitiu esta rolagem.</p>',
      buttons: Object.fromEntries(available.map(id => [id, { label: extraSources[id], callback: () => id }]))
    }, { classes: ['dbua-system-dialog'] });
  } catch {
    return false;
  }
  return !!source && chaosRoundKey(combat) === key && rollChaosDie093(actor, combat, source);
}

export function addChaosDieBonuses093(bonuses, actor, tier, baseTier, combat = globalThis.game?.combat) {
  const state = hasChaosDie093(actor.system) && currentResult(actor, combat);
  const effect = state && chaosEffect(actor.system, state.die, tier, baseTier);
  for (const [key, value] of Object.entries(effect?.bonuses || {})) bonuses[key] = (bonuses[key] || 0) + value;
}

function canResolve(actor) {
  const owner = resolutionOwner(actor);
  return actor.isOwner && owner && owner.id === globalThis.game?.user?.id;
}

export async function spendChanneledChaos093(actor, combat = globalThis.game?.combat) {
  if (!canResolve(actor) || !chaosRoundKey(combat) || rolling.has(actor.uuid) || !hasChaosDie093(actor.system)) return false;
  const state = encounterState(actor, combat);
  const count = channeledChaosCount(state);
  if (!count) return false;
  rolling.add(actor.uuid);
  try {
    await actor.update({ [`${path}.channeledChaos`]: count - 1 });
    return true;
  } finally {
    rolling.delete(actor.uuid);
  }
}

export async function rollChaosDie093(actor, combat = globalThis.game?.combat, mode = 'opening') {
  const key = chaosRoundKey(combat);
  const available = () => {
    const view = chaosDieView093(actor, combat);
    return mode === 'opening' ? view?.canRoll : mode === 'reroll' ? view?.canReroll : view?.extras.includes(mode);
  };
  if (!canResolve(actor) || !key || !available() || rolling.has(actor.uuid)) return false;
  rolling.add(actor.uuid);
  try {
    const roll = await new Roll('1d6').evaluate();
    if (key !== chaosRoundKey(combat) || !available()) return false;
    const effect = chaosEffect(actor.system, roll.total);
    if (!effect) return false;
    const previous = currentResult(actor, combat)?.die;
    const encounter = encounterState(actor, combat);
    const rollNumber = (encounter?.rollNumber || 0) + 1;
    const state = { ...encounter, openingKey: encounter?.openingKey ?? encounter?.key ?? "", key, combatId: combat.id, die: roll.total, rollNumber };
    const gainedChaos = roll.total === 6;
    if (gainedChaos) state.channeledChaos = channeledChaosCount(encounter) + 1;
    if (mode === 'opening') state.openingKey = key;
    if (mode === 'reroll') state.rerolled = true;
    if (mode === 'healing') state.healingRound = combat.round;
    if (mode === 'power') state.powerRound = combat.round;
    if (mode === 'ki') state.kiUsed = true;
    await actor.update({ [path]: state }, { dbuRacialPassives: [{
      id: `chaosDie:${roll.total}`, face: roll.total, previousFace: previous, rollNumber, mode, effect: effect.label
    }] });
    const detail = mode === 'reroll' ? `Internalized Chaos · ${previous} → ${roll.total}` : extraSources[mode];
    const escape = foundry.utils.escapeHTML;
    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<article class="dbu-attack-roll">
        <h3 class="dbu-attack-title"><span class="dbu-card-title-text"><i class="fas fa-dice-d6" aria-hidden="true"></i> ${escape(actor.name || '')} — Chaos Die</span></h3>
        <div class="dbu-card-body">
          ${detail ? `<div class="dbu-attack-meta"><span class="dbu-meta-chip">${escape(detail)}</span></div>` : ''}
          <div class="dbu-roll-row">
            <span class="dbu-roll-label">D6</span>
            <span class="dbu-roll-main">
              <code class="dbu-roll-formula">1d6</code>
              ${rollBreakdownHTML([roll], roll.total)}
            </span>
            <strong class="dbu-roll-total">${roll.total}</strong>
          </div>
          <div class="dbu-attack-buffs"><strong>${escape(effect.label)}</strong> até o fim da rodada</div>
          ${gainedChaos ? `<div class="dbu-attack-buffs"><strong>+1 Channeled Chaos</strong> · Total ${state.channeledChaos}</div>` : ''}
        </div>
      </article>`
    });
    return true;
  } finally {
    rolling.delete(actor.uuid);
  }
}

function combatActors(combat) {
  return new Set(Array.from(combat.combatants?.contents || combat.combatants || [], row => row.actor).filter(Boolean));
}

async function clearExpired(actor, combat, key) {
  const state = encounterState(actor, combat);
  if (state && canResolve(actor) && (!key || (state.key && !sameRound(state.key, key)))) {
    await actor.update(key ? { [`${path}.key`]: '', [`${path}.die`]: null } : { [path]: null });
  }
}

export async function clearChaosDieEncounter093(combat) {
  await Promise.all(Array.from(combatActors(combat), actor => clearExpired(actor, combat, '')));
}

export async function updateChaosDieRound093(combat) {
  const key = chaosRoundKey(combat);
  if (!key) return combat.round > 0 ? undefined : clearChaosDieEncounter093(combat);
  const actors = combatActors(combat);
  await Promise.all(Array.from(actors, actor => clearExpired(actor, combat, key)));

  if (chaosRoundKey(combat) !== key) return;
  const round = prompted.get(combat);
  const asked = round?.key === key ? round.actors : new Set();
  prompted.set(combat, { key, actors: asked });
  for (const actor of actors) {
    if (chaosRoundKey(combat) !== key) return;
    if (!canResolve(actor) || !chaosDieView093(actor, combat)?.canRoll || asked.has(actor.uuid)) continue;
    asked.add(actor.uuid);
    const confirmed = await Dialog.confirm({
      title: `${actor.name} — Chaos Die`,
      content: '<p>Role 1d6 para aplicar o efeito até o fim desta rodada.</p>',
      defaultYes: true
    }, { classes: ['dbua-system-dialog'] });
    if (confirmed && chaosRoundKey(combat) === key) await rollChaosDie093(actor, combat);
  }
}
