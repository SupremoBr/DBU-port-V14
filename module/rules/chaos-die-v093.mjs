import { sendLocalRoll } from "../helpers/roll-origin.mjs";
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
  powerRound: null, kiUsed: false, rollNumber: 0, channeledChaos: 0,
  adjustedRoll: null, freeKiRound: '', extraDamageRound: '', rollHistory: []
};
const rolling = new Set();
const prompted = new WeakMap();
const roundSpends = {
  freeKi: { label: 'Ataques sem custo de Ki', cost: 2, field: 'freeKiRound' },
  extraDamage: { label: 'Atributo de dano extra', cost: 3, field: 'extraDamageRound' }
};

function roundOpening(combat) {
  if (!chaosRoundKey(combat) || (combat.turn ?? 0) > 0) return false;
  return [...combatActors(combat)].every(actor => {
    const round = actor.system?.combatTabState?.rounds?.at(-1);
    return round?.roundNumber !== combat.round || !round.actions?.some(action => !action?.dbuOutsideCombat);
  });
}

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

function roundRollHistory(system, state) {
  if (Array.isArray(state?.rollHistory) && state.rollHistory.length) return state.rollHistory;
  // Sheets updated mid-round can still display the last result saved by earlier versions.
  const effect = chaosEffect(system, state?.die);
  return effect ? [{
    id: state.rollNumber ?? 0, rolled: state.die, result: state.die, effect: effect.label, source: 'Resultado da ficha',
    adjusted: state.adjustedRoll != null && state.adjustedRoll === (state.rollNumber ?? 0)
  }] : [];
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
      source, id: 'adjust', name: 'Ajustar o Chaos Die', cost: '1 stack',
      timing: 'Após ver o resultado do Chaos Die',
      effect: 'Aumente ou reduza o resultado em 1.'
    });
  }
  if (pure) {
    uses.push({
      source: 'Pure Form · Unpredictable', id: 'freeKi', name: 'Ataques sem custo de Ki', cost: '2 stacks',
      timing: 'No início da rodada',
      effect: 'Reduza a 0 o custo de Ki das suas manobras de ataque até o fim da rodada.'
    }, {
      source: 'Pure Form · Unpredictable', id: 'extraDamage', name: 'Atributo de dano extra', cost: '3 stacks',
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

export function channeledChaosAttackEffects093(actor, combat = globalThis.game?.combat) {
  const state = encounterState(actor, combat);
  const key = chaosRoundKey(combat);
  return {
    freeKi: sameRound(state?.freeKiRound, key),
    extraDamage: sameRound(state?.extraDamageRound, key)
  };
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
  const points = participating ? channeledChaosCount(encounter) : 0;
  const attackEffects = channeledChaosAttackEffects093(actor, combat);
  const canSpendAtStart = canControl && participating && !!activePureForm(system) && roundOpening(combat);

  for (const use of spendUses) {
    if (Object.hasOwn(roundSpends, use.id)) {
      use.active = attackEffects[use.id];
      use.actions = [{ id: use.id, label: `Ativar · ${use.cost}`,
        enabled: canSpendAtStart && !use.active && points >= roundSpends[use.id].cost }];
    }
  }
  const effect = dieActive ? chaosEffect(system, state?.die)?.label : undefined;
  const history = participating ? roundRollHistory(system, state) : [];
  const canReroll = participating && !!history.length && hasReroll && !encounter?.rerolled;
  let rerollHint = 'Internalized Chaos · 1 rerrolagem por encontro.';
  if (!hasReroll) rerollHint = 'Rerrolar o Chaos Die exige Internalized Chaos ativo. Lucky só afeta d10.';
  else if (encounter?.rerolled) rerollHint = 'Rerrolagem já usada neste encontro.';
  const canAdjust = canControl && dieActive && points > 0 && spendUses.some(use => use.id === 'adjust');
  const rollHistory = history.map((entry, index) => {
    const active = !!effect && index === history.length - 1;
    const faces = [...(entry.previousFaces || []), entry.rolled];
    if (entry.rolled !== entry.result) faces.push(entry.result);
    return {
      ...entry, active, number: index + 1,
      faceLabel: `D6 ${faces.join(' → ')}`,
      effect: active ? effect : entry.effect,
      actions: [
        { id: 'adjustDown', label: '−1', title: 'Reduzir o D6 em 1 · 1 stack', enabled: canAdjust && !entry.adjusted && entry.result > 1 },
        { id: 'adjustUp', label: '+1', title: 'Aumentar o D6 em 1 · 1 stack', enabled: canAdjust && !entry.adjusted && entry.result < 6 },
        { id: 'reroll', label: 'Rerrolar', title: rerollHint, enabled: canControl && canReroll }
      ]
    };
  });
  const canRoll = dieActive && participating && !sameRound(encounter?.openingKey ?? encounter?.key, key);
  const controlOwner = participating ? resolutionOwner(actor)?.name : undefined;
  let rollStatus = '';
  if (!participating) rollStatus = 'Disponível durante um combate com este personagem.';
  else if (!canControl) rollStatus = controlOwner ? `Controles disponíveis para ${controlOwner}.` : 'Controles disponíveis para o responsável pela rolagem.';
  else if (dieActive && !canRoll) rollStatus = 'Chaos Die inicial já rolado nesta rodada.';
  return {
    dieActive, spendUses, rollHistory, rollStatus,
    adjustHint: [points ? 'Cada ajuste custa 1 stack.' : 'Sem stacks para ajustar os dados.', rerollHint].join(' '),
    canControl, hasReroll,
    canAdjustStacks: canControl && participating,
    controlOwner,
    participating,
    result: dieActive ? state?.die : undefined,
    effect,
    channeledChaos: points, attackEffects,
    canRoll, canRollOpening: canControl && canRoll,
    canReroll,
    extras: dieActive && participating ? Object.keys(extraSources).filter(source =>
      (source === 'healing' && activePureForm(system) && encounter?.healingRound !== combat.round)
      || (source === 'power' && mastery >= 2 && encounter?.powerRound !== combat.round)
      || (source === 'ki' && mastery >= 4 && !encounter?.kiUsed)
      || source === 'other'
    ) : []
  };
}

export async function useChanneledChaos093(actor, action, combat = globalThis.game?.combat, rollId) {
  if (action === 'reroll') return rollChaosDie093(actor, combat, action, { rollId });
  return applyChanneledChaosUses093(actor, [action], combat, rollId);
}

async function applyChanneledChaosUses093(actor, requested, combat, rollId) {
  if (!requested.length || rolling.has(actor.uuid)) return false;
  const view = chaosDieView093(actor, combat);
  const actions = [...new Set(requested)];
  const selected = rollId == null ? view?.rollHistory.at(-1) : view?.rollHistory.find(row => row.id === rollId);
  const enabled = [...(view?.spendUses.flatMap(use => use.actions || []) || []), ...(selected?.actions || [])]
    .filter(button => button.enabled).map(button => button.id);
  if (!actions.every(action => enabled.includes(action))) return false;
  const roundEffects = actions.filter(action => Object.hasOwn(roundSpends, action)).map(action => roundSpends[action]);
  if (actions.length > 1 && actions.length !== roundEffects.length) return false;
  const cost = roundEffects.length ? roundEffects.reduce((sum, effect) => sum + effect.cost, 0) : 1;
  if (cost > view.channeledChaos) return false;

  const updates = {};
  let description;
  if (roundEffects.length) {
    for (const effect of roundEffects) updates[`${path}.${effect.field}`] = chaosRoundKey(combat);
    description = `${roundEffects.map(effect => effect.label).join(' · ')} até o fim da rodada`;
  } else {
    const result = selected.result + (actions[0] === 'adjustUp' ? 1 : -1);
    const history = roundRollHistory(actor.system, currentResult(actor, combat));
    const effect = chaosEffect(actor.system, result).label;
    const index = selected.number - 1;
    if (selected.active) updates[`${path}.die`] = result;
    updates[`${path}.rollHistory`] = history.map((entry, position) =>
      position === index ? { ...entry, result, effect, adjusted: true } : entry);
    description = `Chaos Die ${selected.result} → ${result} · Dado ${selected.number} · ${effect}`;
  }

  const balance = view.channeledChaos - cost;
  rolling.add(actor.uuid);
  try {
    await actor.update({ ...updates, [`${path}.channeledChaos`]: balance });
    const escape = foundry.utils.escapeHTML;
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<article class="dbu-attack-roll">
        <h3 class="dbu-attack-title"><span class="dbu-card-title-text">${escape(actor.name || '')} — Channeled Chaos</span></h3>
        <div class="dbu-card-body">
          <div class="dbu-attack-buffs"><strong>${escape(description)}</strong></div>
          <div class="dbu-attack-buffs">−${cost} Channeled Chaos · Saldo ${balance}</div>
        </div>
      </article>`
    });
    return true;
  } finally {
    rolling.delete(actor.uuid);
  }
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

export async function rollChaosDie093(actor, combat = globalThis.game?.combat, mode = 'opening', { face, rollId } = {}) {
  const manual = face !== undefined;
  if (manual && (!Object.hasOwn(extraSources, mode) || !Number.isInteger(face) || face < 1 || face > 6)) return false;
  const key = chaosRoundKey(combat);
  const available = () => {
    const view = chaosDieView093(actor, combat);
    if (mode === 'opening') return view?.canRoll;
    if (mode === 'reroll') return view?.canReroll && (rollId == null || view.rollHistory.some(row => row.id === rollId));
    return view?.extras.includes(mode);
  };
  if (!canResolve(actor) || !key || !available() || rolling.has(actor.uuid)) return false;
  rolling.add(actor.uuid);
  try {
    const roll = manual ? null : await new Roll('1d6').evaluate();
    const result = manual ? face : roll.total;
    if (key !== chaosRoundKey(combat) || !available()) return false;
    const effect = chaosEffect(actor.system, result);
    if (!effect) return false;
    const current = currentResult(actor, combat);
    const history = [...roundRollHistory(actor.system, current)];
    const rerollIndex = mode !== 'reroll' ? -1 : rollId == null
      ? history.length - 1 : history.findIndex(row => row.id === rollId);
    const rerolled = history[rerollIndex];
    const previous = rerolled?.result ?? current?.die;
    const encounter = encounterState(actor, combat) ?? initialEncounterState;
    const rollNumber = (encounter?.rollNumber || 0) + 1;
    const source = mode === 'opening' ? 'Início da rodada' : extraSources[mode];
    const entry = { id: rollNumber, rolled: result, result, source, manual, effect: effect.label };
    if (rerolled) {
      const previousFaces = [...(rerolled.previousFaces || []), rerolled.rolled];
      if (rerolled.rolled !== rerolled.result) previousFaces.push(rerolled.result);
      history[rerollIndex] = { ...entry, id: rerolled.id, source: rerolled.source,
        manual: false, previousFaces, rerolled: true };
    } else {
      history.push(entry);
    }
    const state = {
      ...encounter, openingKey: encounter?.openingKey ?? encounter?.key ?? "", key, combatId: combat.id,
      die: history.at(-1).result, rollNumber, rollHistory: history
    };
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
    const detail = mode === 'reroll' ? `Internalized Chaos · ${previous} → ${result} · Dado ${rerollIndex + 1}` : extraSources[mode];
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
    else await sendLocalRoll(roll, message);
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
    await actor.update(key ? {
      [`${path}.key`]: '', [`${path}.die`]: null, [`${path}.rollHistory`]: []
    } : { [path]: null });
  }
}

export async function clearChaosDieEncounter093(combat) {
  await Promise.all(Array.from(combatActors(combat), actor => clearExpired(actor, combat, '')));
}

async function askChaosRoundStart(actor, combat, view) {
  const title = `${actor.name} — Chaos Die`;
  const choices = view.spendUses.filter(use => Object.hasOwn(roundSpends, use.id) && use.actions?.[0]?.enabled);
  if (!choices.length) {
    return Dialog.confirm({
      title, content: '<p>Role 1d6 para aplicar o efeito até o fim desta rodada.</p>', defaultYes: true
    }, { classes: ['dbua-system-dialog'] });
  }

  const key = chaosRoundKey(combat);
  const actions = await Dialog.wait({
    title,
    content: `<p>Role 1d6 e escolha se quer gastar Channeled Chaos no início da rodada. Saldo ${view.channeledChaos}.</p>
      <div class="dbua-dialog-field">
        <label for="dbu-chaos-round-spend">Usar Channeled Chaos</label>
        <select id="dbu-chaos-round-spend">
          <option value="">Só rolar o dado</option>
          ${choices.map(use => `<option value="${use.id}">${use.name} · ${use.cost}</option>`).join('')}
          ${choices.length === 2 && view.channeledChaos >= 5 ? '<option value="freeKi,extraDamage">Aplicar os dois efeitos · 5 stacks</option>' : ''}
        </select>
      </div>`,
    buttons: {
      roll: { label: 'Confirmar e rolar', callback: html => String(html.find('#dbu-chaos-round-spend').val() || '').split(',').filter(Boolean) },
      cancel: { label: 'Agora não', callback: () => null }
    },
    default: 'roll',
    close: () => null
  }, { width: 440, classes: ['dbua-system-dialog'] });
  if (!actions || chaosRoundKey(combat) !== key) return false;
  if (actions.length && (!actions.every(action => choices.some(use => use.id === action))
      || !await applyChanneledChaosUses093(actor, actions, combat))) {
    globalThis.ui?.notifications?.warn('Este uso de Channeled Chaos está indisponível.');
  }
  return true;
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
    const view = chaosDieView093(actor, combat);
    if (!view?.canControl || !view.canRoll || asked.has(actor.uuid)) continue;
    asked.add(actor.uuid);
    if (await askChaosRoundStart(actor, combat, view) && chaosRoundKey(combat) === key) {
      await rollChaosDie093(actor, combat);
    }
  }
}
