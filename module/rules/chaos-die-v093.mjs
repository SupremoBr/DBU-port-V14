import { Dialog } from '../helpers/foundry-compat.mjs';
import { rollBreakdownHTML } from '../helpers/roll-breakdown.mjs';
import { hasChaoticMajin093, PURE_FORM_093 } from './majin-transformations-v093.mjs';
import { resolutionOwner } from './racial-resources-v093.mjs';
import { masteryLevel093 } from './transformation-aspects-v093.mjs';
import { uses093 } from './v093.mjs';

const IMMEMORIAL_CHAOS_093 = 'r093_immemorial_chaos_immemorial_chaos';
const path = 'system.rules093State.chaosDie';
const initialEncounterState = {
  key: '', die: null, openingKey: '', rerolled: false, healingRound: null,
  powerRound: null, kiUsed: false, rollNumber: 0, channeledChaos: 0
};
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

function channeledChaosUses(system, combat) {
  const pure = activePureForm(system);
  const internalized = activeInternalizedChaos(system);
  const legendary = !pure && !internalized && system.transformations?.some(form =>
    form.catalogKey === PURE_FORM_093 && masteryLevel093(form) >= 3);
  const uses = [];

  if (pure || internalized || legendary) {
    const source = pure ? 'Pure Form · Unpredictable' : internalized ? 'Internalized Chaos · Unpredictable' : 'Sensation of Purity';
    uses.push({
      source, name: 'Ajustar o Chaos Die', cost: '1 stack',
      timing: 'Após ver o resultado do Chaos Die',
      effect: 'Aumente ou reduza o resultado em 1.'
    });
  }
  if (pure) {
    uses.push({
      source: 'Pure Form · Unpredictable', name: 'Ataques sem custo de Ki', cost: '2 stacks',
      timing: 'No início da rodada',
      effect: 'Reduza a 0 o custo de Ki das suas manobras de ataque até o fim da rodada.'
    }, {
      source: 'Pure Form · Unpredictable', name: 'Atributo de dano extra', cost: '3 stacks',
      timing: 'No início da rodada',
      effect: 'Aplique seu Damage Attribute uma vez a mais em todas as suas manobras de ataque até o fim da rodada.'
    });
    if (masteryLevel093(pure) >= 3) uses.push({
      source: 'Pure Form · Pure Chaos (Maestria 3)', name: 'Reduzir dano pela metade', cost: '1 stack',
      timing: 'Ao sofrer dano de uma manobra de ataque',
      effect: 'Reduza pela metade o dano recebido.'
    });
  }
  const grand = system.rules093State?.grandAwakening;
  if (combat && grand?.catalogKey === IMMEMORIAL_CHAOS_093 && grand.combatId === combat.id
    && system.transformations?.some(form => form.catalogKey === IMMEMORIAL_CHAOS_093)) {
    uses.push({
      source: 'Immemorial Chaos · Chaotic Jackpot', name: 'Adicionar Energy Charges', cost: '1 ou mais stacks',
      timing: 'Ao usar uma manobra de ataque',
      effect: 'Aplique uma Energy Charge a essa manobra para cada stack gasto.'
    });
    if (pure) uses.push({
      source: 'Immemorial Chaos · Chaotic Jackpot', name: 'Fortalecer Pure Form', cost: '2 stacks',
      timing: 'Durante Power, uma vez por rodada',
      effect: 'Aumente o bônus de AG/FO/TE/MA de Pure Form em +1(T), até o máximo de +3(T). O bônus dura até sair da forma ou acabar o encontro.'
    });
  }
  return uses;
}

export function chaosDieView093(actor, combat = globalThis.game?.combat) {
  const { system } = actor;
  if (!uses093(system) || system.race !== 'majin') return null;
  const key = chaosRoundKey(combat);
  const state = currentResult(actor, combat);
  const encounter = encounterState(actor, combat);
  const mastery = masteryLevel093(activePureForm(system) || {});
  const participating = !!key && [...combatActors(combat)].some(candidate => candidate.uuid === actor.uuid);
  const dieActive = hasChaosDie093(system);
  const canControl = Boolean(canResolve(actor));
  const hasReroll = !!activeInternalizedChaos(system);
  const spendUses = channeledChaosUses(system, participating ? combat : null);
  if (!spendUses.length) return null;
  return {
    dieActive, spendUses,
    canControl, hasReroll,
    canAdjustStacks: canControl && participating,
    controlOwner: participating ? resolutionOwner(actor)?.name : undefined,
    participating,
    result: dieActive ? state?.die : undefined,
    effect: dieActive ? chaosEffect(system, state?.die)?.label : undefined,
    channeledChaos: participating ? channeledChaosCount(encounter) : 0,
    canRoll: dieActive && participating && !sameRound(encounter?.openingKey ?? encounter?.key, key),
    canReroll: participating && !!state && hasReroll && !encounter?.rerolled,
    extras: dieActive && participating ? Object.keys(extraSources).filter(source =>
      (source === 'healing' && activePureForm(system) && encounter?.healingRound !== combat.round)
      || (source === 'power' && mastery >= 2 && encounter?.powerRound !== combat.round)
      || (source === 'ki' && mastery >= 4 && !encounter?.kiUsed)
      || source === 'other'
    ) : []
  };
}

export async function promptChaosDieExtra093(actor, combat = globalThis.game?.combat) {
  const available = chaosDieView093(actor, combat)?.extras || [];
  if (!available.length || !canResolve(actor)) return false;
  const key = chaosRoundKey(combat);
  const openedInActiveCombat = globalThis.game?.combat?.id === combat.id;
  let selection;
  try {
    selection = await Dialog.wait({
      title: 'Chaos Die · Rolagem extra',
      content: `<div class="dbua-sheet-content">
        <div class="form-group dbua-dialog-field">
          <label for="dbu-chaos-source">Origem da rolagem</label>
          <select id="dbu-chaos-source">${available.map(id => `<option value="${id}">${extraSources[id]}</option>`).join('')}</select>
        </div>
        <div class="form-group dbua-dialog-field">
          <label for="dbu-chaos-face">Resultado do D6</label>
          <select id="dbu-chaos-face">
            <option value="">Rolar o dado</option>
            ${[1, 2, 3, 4, 5, 6].map(face => `<option value="${face}">Registrar ${face} manualmente</option>`).join('')}
          </select>
        </div>
      </div>`,
      buttons: {
        apply: { label: 'Confirmar', callback: html => ({
          source: html.find('#dbu-chaos-source').val(),
          face: html.find('#dbu-chaos-face').val()
        }) },
        cancel: { label: 'Cancelar', callback: () => null }
      },
      default: 'apply',
      close: () => null
    }, { width: 400, classes: ['dbua-system-dialog'] });
  } catch {
    return false;
  }
  if (!selection || !available.includes(selection.source) || chaosRoundKey(combat) !== key
      || (openedInActiveCombat && globalThis.game?.combat?.id !== combat.id)) return false;
  const face = selection.face === '' ? undefined : Number(selection.face);
  return rollChaosDie093(actor, combat, selection.source, { face });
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

async function adjustChanneledChaos093(actor, delta, combat) {
  if (rolling.has(actor.uuid)) return false;
  const view = chaosDieView093(actor, combat);
  if (!view?.canAdjustStacks || (delta < 0 && !view.channeledChaos)) return false;
  const channeledChaos = view.channeledChaos + delta;
  const state = encounterState(actor, combat);
  rolling.add(actor.uuid);
  try {
    await actor.update(state
      ? { [`${path}.channeledChaos`]: channeledChaos }
      : { [path]: { ...initialEncounterState, combatId: combat.id, channeledChaos } });
    return true;
  } finally {
    rolling.delete(actor.uuid);
  }
}

export async function addChanneledChaos093(actor, combat = globalThis.game?.combat) {
  return adjustChanneledChaos093(actor, 1, combat);
}

export async function spendChanneledChaos093(actor, combat = globalThis.game?.combat) {
  return adjustChanneledChaos093(actor, -1, combat);
}

export async function rollChaosDie093(actor, combat = globalThis.game?.combat, mode = 'opening', { face } = {}) {
  const manual = face !== undefined;
  if (manual && (!Object.hasOwn(extraSources, mode) || !Number.isInteger(face) || face < 1 || face > 6)) return false;
  const key = chaosRoundKey(combat);
  const available = () => {
    const view = chaosDieView093(actor, combat);
    return mode === 'opening' ? view?.canRoll : mode === 'reroll' ? view?.canReroll : view?.extras.includes(mode);
  };
  if (!canResolve(actor) || !key || !available() || rolling.has(actor.uuid)) return false;
  rolling.add(actor.uuid);
  try {
    const roll = manual ? null : await new Roll('1d6').evaluate();
    const result = manual ? face : roll.total;
    if (key !== chaosRoundKey(combat) || !available()) return false;
    const effect = chaosEffect(actor.system, result);
    if (!effect) return false;
    const previous = currentResult(actor, combat)?.die;
    const encounter = encounterState(actor, combat) ?? initialEncounterState;
    const rollNumber = (encounter?.rollNumber || 0) + 1;
    const state = { ...encounter, openingKey: encounter?.openingKey ?? encounter?.key ?? "", key, combatId: combat.id, die: result, rollNumber };
    const gainedChaos = result === 6;
    if (gainedChaos) state.channeledChaos = channeledChaosCount(encounter) + 1;
    if (mode === 'opening') state.openingKey = key;
    if (mode === 'reroll') state.rerolled = true;
    if (mode === 'healing') state.healingRound = combat.round;
    if (mode === 'power') state.powerRound = combat.round;
    if (mode === 'ki') state.kiUsed = true;
    await actor.update({ [path]: state }, { dbuRacialPassives: [{
      id: `chaosDie:${result}`, face: result, previousFace: previous, rollNumber, mode, effect: effect.label
    }] });
    const detail = mode === 'reroll' ? `Internalized Chaos · ${previous} → ${result}` : extraSources[mode];
    const escape = foundry.utils.escapeHTML;
    const message = {
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<article class="dbu-attack-roll">
        <h3 class="dbu-attack-title"><span class="dbu-card-title-text"><i class="fas fa-dice-d6" aria-hidden="true"></i> ${escape(actor.name || '')} — Chaos Die</span></h3>
        <div class="dbu-card-body">
          ${detail || manual ? `<div class="dbu-attack-meta">
            ${detail ? `<span class="dbu-meta-chip">${escape(detail)}</span>` : ''}
            ${manual ? '<span class="dbu-meta-chip">Resultado manual</span>' : ''}
          </div>` : ''}
          <div class="dbu-roll-row">
            <span class="dbu-roll-label">D6</span>
            <span class="dbu-roll-main">
              ${manual ? '' : `<code class="dbu-roll-formula">1d6</code>${rollBreakdownHTML([roll], result)}`}
            </span>
            <strong class="dbu-roll-total">${result}</strong>
          </div>
          <div class="dbu-attack-buffs"><strong>${escape(effect.label)}</strong> até o fim da rodada</div>
          ${gainedChaos ? `<div class="dbu-attack-buffs"><strong>+1 Channeled Chaos</strong> · Total ${state.channeledChaos}</div>` : ''}
        </div>
      </article>`
    };
    if (manual) await ChatMessage.create(message);
    else await roll.toMessage(message);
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
