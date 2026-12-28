import { ignite } from '../../../rules/elemental-fire-v093.mjs';
import { attackConditionNames, attackConditionSelection, attackConditionUpdate, attackFollowUps, conditionTurnExpiry, effectiveCondition, expireAttackConditions } from '../../../rules/attack-conditions-v093.mjs';
import { crossedHealthThresholds093 } from '../../../rules/health-thresholds-v093.mjs';
import { hasImpediment093, superiorDiceAvailable } from '../../../rules/region-environment-v093.mjs';
import { evalClashRoll } from '../../../helpers/duel.mjs';
import { SYSTEM_ID, chatRenderHook } from '../../package.mjs';
import { playerHost } from "../core/combat-coordinator.js";
import { sendRequest, listenRequests } from '../core/authorized-request.js';
import { combatantForIdentity, participantKeyForAttack, participantReference, resolveParticipant, resolveSceneToken } from '../core/token-identity.js';

const channel = 'attackFollowUp';
const busy = new Set();
let pendingActions = Promise.resolve();
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const author = message => message?.author ?? message?.user;
const permission = (actor, user) => !!actor && (user.isGM || actor.testUserPermission(user, 'OWNER'));
const primaryGM = () => game.users.filter(user => user.active && user.isGM).sort((a, b) => a.id.localeCompare(b.id))[0];

export function prepareAttackFollowUp(defender, attack) {
  if (!attack.profileRules093 || !attack.messageId) return { attack };
  const system = defender.system;
  const selected = attackConditionSelection(attack);
  const alreadyConditioned = !!selected && !!effectiveCondition(system, selected)?.active;
  return {
    attack: alreadyConditioned ? { ...attack, woundTotal: Number(attack.woundTotal || 0) + 3 * (attack.attackerTier || 1) } : attack,
    alreadyConditioned,
    targetKey: attack.damageTargetKey,
    before: {
      lifePoints: { value: system.lifePoints.value },
      thresholds: foundry.utils.deepClone(system.thresholds),
      _minionThresholdsNA: system._minionThresholdsNA
    }
  };
}

function plannedExpiry(effect, combat, attacker, defender, attack, targetRef) {
  if (!effect.duration) return null;
  const attackerTurn = effect.duration.startsWith('attacker');
  const ref = attackerTurn ? attack.attackerRef : targetRef;
  const token = ref?.tokenId ? resolveSceneToken(ref.sceneId, ref.tokenId) : null;
  const entry = combatantForIdentity(attackerTurn ? attacker : defender, token, combat);
  return conditionTurnExpiry(combat, entry?.id,
    effect.duration === 'attackerStart' ? 'start' : 'end', effect.duration === 'defenderEndCurrent');
}

async function applyCondition(defender, effect, sourceId, attacker) {
  if (effect.expiry?.combatId && !effectIsCurrent(effect)) return 'expired';
  const rows = attackConditionUpdate(defender.system, effect.condition,
    effect.expiry && { id: sourceId, attackerUuid: attacker?.uuid, ...effect.expiry }, effect.stacks);
  if (!rows) return 'atCapacity';
  await defender.update({ 'system.conditions': rows });
  return 'applied';
}

function effectIsCurrent(effect) {
  const expiry = effect.expiry;
  if (!expiry?.combatId) return true;
  const combat = game.combats.get(expiry.combatId);
  if (!combat?.round || combat.round > expiry.round) return false;
  const turn = combat.turns?.findIndex(entry => entry.id === expiry.combatantId) ?? -1;
  return turn >= 0 && (combat.round < expiry.round || combat.turn < turn
    || (combat.turn === turn && expiry.phase === 'end'));
}

export async function recordAttackFollowUp(defender, context, damage = 0) {
  if (!context.before) return;
  if (!game.user.isGM && (!defender.isOwner || !playerHost(game.messages.get(context.attack.messageId)))) return;
  const { attack, before, alreadyConditioned } = context;
  const nextLP = defender.system.lifePoints.value;
  const crossed = damage > 0 && crossedHealthThresholds093(before, nextLP).length > 0;
  if (damage > 0 && attack.profile === "Elemental (Fire)" && !attack.areaAttack?.origin && !attack.areaAttack?.cataclysmic) {
    const ref = attack.targetRefs?.find(row => row.key === context.targetKey) ?? attack.targetRefs?.find(row => row.actorId === defender.id);
    const target = ref && resolveSceneToken(ref.sceneId, ref.tokenId);
    await ignite(attack, target?.document || target);
  }
  const effects = attackFollowUps(attack, { hit: true, damaged: damage > 0, crossed, alreadyConditioned });
  if (!effects.length) return;
  const attackerRef = attack.attackerRef || participantReference(resolveParticipant(attack.attackerId));
  const attacker = resolveParticipant(attackerRef.key, { attackerRef });
  if (!attacker) return;
  const receivedKey = context.targetKey || participantKeyForAttack(defender, attack);
  const targetRef = attack.targetRefs?.find(ref => ref.key === receivedKey) || participantReference(defender);
  const combat = attack.combatId && game.combats.get(attack.combatId);
  const key = `${attack.messageId}_${targetRef.key}`;
  const scope = message => message.getFlag(SYSTEM_ID, channel);
  if (busy.has(key) || game.messages.find(message => scope(message)?.key === key && attackFollowUpData(message))) return;
  busy.add(key);
  try {
    for (const effect of effects) effect.expiry = plannedExpiry(effect, combat, attacker, defender, attack, targetRef);
    const message = await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: attacker }),
      content: `<div class="dbu-attack-roll"><h3 class="dbu-attack-title"><span class="dbu-card-title-text">${escape(attack.attackName)} · ${escape(defender.name)}</span></h3><div class="dbu-card-body dbu-attack-follow-up"></div></div>`,
      flags: { [SYSTEM_ID]: { [channel]: { key, attackId: attack.messageId, attackerRef, targetRef, combatId: combat?.id || null,
        hasAoE: !!attack.hasAoE, tier: attack.attackerTier || 1, effects } } }
    });
    const id = message.id;
    busy.add(id);
    try {
      for (const effect of effects.filter(entry => !entry.clash)) {
        effect.result = await applyCondition(defender, effect, `${key}_${effect.id}`, attacker);
      }
      await message.setFlag(SYSTEM_ID, channel, { ...scope(message), effects });
    } finally {
      busy.delete(id);
    }
  } catch (error) {
    console.error('DBU | Efeitos secundários do ataque', error);
    ui.notifications.error('Falha ao registrar os efeitos secundários. Confira o card e a ficha do alvo.');
  } finally {
    busy.delete(key);
  }
}

function participants(data) {
  return {
    attacker: resolveParticipant(data.attackerRef.key, { attackerRef: data.attackerRef }),
    defender: resolveParticipant(data.targetRef.key, { targetRefs: [data.targetRef] })
  };
}

export function attackFollowUpData(message) {
  const data = message?.getFlag?.(SYSTEM_ID, channel);
  if (!data || author(message)?.isGM) return data ?? null;
  // A player can publish follow-ups only for their own target in a player-hosted attack.
  const parent = game.messages?.get?.(data.attackId);
  if (!playerHost(parent) || !data.targetRef?.key || !data.attackerRef?.key) return null;
  const attack = parent.getFlag("world", "dbuAttackData");
  if (attack.attackerRef?.key !== data.attackerRef.key) return null;
  const key = data.targetRef.key;
  const targets = attack.targetRefs?.some(ref => ref.key === key);
  const intervened = Object.values(parent.getFlag("world", "dbuDefenseStates") || {})
    .some(state => state.intervention?.intervenerId === key);
  if (!targets && !intervened) return null;
  const defender = resolveParticipant(key, attack);
  if (!defender || participants(data).defender?.uuid !== defender.uuid) return null;
  return author(message) && permission(defender, author(message)) ? data : null;
}

export function hasPendingAttackFollowUp(message, actor) {
  const data = attackFollowUpData(message);
  if (!data || message.visible === false || (data.combatId && !game.combats?.get(data.combatId)?.round)) return false;
  const { attacker, defender } = participants(data);
  if (!attacker || !defender) return false;
  return data.effects.some(effect => !effect.result && effectIsCurrent(effect) && (
    (attacker.uuid === actor.uuid && effect.clash && !effect.attacker)
    || (defender.uuid === actor.uuid && (!effect.clash || (!effect.defender && (!effect.optional || effect.attacker))))
  ));
}

function resolveAction(packet, requester) {
  const next = pendingActions.then(() => applyAction(packet, requester));
  pendingActions = next.catch(error => {
    console.error('DBU | Efeito do ataque', error);
    ui.notifications.warn('Falha ao resolver o efeito do ataque.');
  });
  return pendingActions;
}

async function applyAction({ messageId, effectId, role }, requester) {
  if (busy.has(messageId)) return;
  if (!['attacker', 'defender', 'apply'].includes(role)) return;
  const message = game.messages.get(messageId);
  const host = author(message)?.isGM ? primaryGM()?.id : author(message)?.id;
  if (game.user.id !== host) return;
  const stored = attackFollowUpData(message);
  if (!stored) return;
  const data = foundry.utils.deepClone(stored);
  const { attacker, defender } = participants(data);
  if (!game.user.isGM && !defender?.isOwner) return;
  const actor = role === 'attacker' ? attacker : defender;
  const effect = data.effects.find(entry => entry.id === effectId);
  if (!permission(actor, requester) || !attacker || !defender || !effect || effect.result) return;
  if ((role === 'apply') === !!effect.clash || effect[role] || (effect.optional && role === 'defender' && !effect.attacker)) return;
  busy.add(messageId);
  try {
    if ((data.combatId && !game.combats.get(data.combatId)?.round) || !effectIsCurrent(effect)) {
      effect.result = 'expired';
    } else if (role === 'apply') {
      effect.result = await applyCondition(defender, effect, `${data.key}_${effect.id}`, attacker);
    } else {
      const attackerTotal = sharedAttackerRoll(data.attackId, effect.id);
      if (role === 'attacker' && attackerTotal) effect.attacker = attackerTotal;
      else {
        const { system, sheet } = actor;
        const tier = system.tier || 1;
        const might = system.status?.mightForClashes ?? system.status?.might ?? 0;
        const bonus = role === 'attacker' ? (effect.bonus || 0) * data.tier : 0;
        const tierDice = sheet._resolveExtraDice(tier, 0, system.dicePools?.topCatBonus?.global || 0);
        const top = sheet._applyTopCount(system, 'might', tierDice);
        const greater = superiorDiceAvailable(system) ? sheet._resolveExtraDice(tier, 1) : '';
        const penalty = hasImpediment093(system) && !system.combatStates?.superior && !tierDice ? 2 * (system.baseTier || 1) : 0;
        effect[role] = await evalClashRoll(actor, sheet._buildFormula(top, greater, might + bonus - penalty), 10);
      }
      if (effect.attacker && effect.defender) {
        if (effect.attacker.total <= effect.defender.total) effect.result = 'defended';
        else if (effect.condition) effect.result = await applyCondition(defender, effect, `${data.key}_${effect.id}`, attacker);
        else {
          const distance = Math.max(0, (Number(attacker.system.status?.might) || 0) + (effect.bonus || 0) * data.tier);
          effect.distance = effect.criticalDistance ? Math.floor(1.5 * distance) : distance;
          effect.result = 'knockback';
        }
      }
    }
    await message.setFlag(SYSTEM_ID, channel, data);
  } finally {
    busy.delete(messageId);
  }
}

function sharedAttackerRoll(attackId, effectId) {
  for (const message of game.messages) {
    const state = attackFollowUpData(message);
    if (state?.attackId !== attackId) continue;
    const roll = state.effects.find(effect => effect.id === effectId)?.attacker;
    if (roll) return roll;
  }
  return null;
}

function renderCard(message, html) {
  const data = attackFollowUpData(message);
  if (!data) return;
  const content = (html instanceof HTMLElement ? html : html?.[0])?.querySelector('.dbu-attack-follow-up');
  if (!content) return;
  const actors = participants(data);
  const results = {
    expired: 'Efeito expirado.',
    defended: 'Defensor venceu o Might Clash (empates favorecem o defensor).',
    atCapacity: 'A condição já atingiu o máximo de stacks.'
  };
  for (const effect of data.effects) {
    const section = document.createElement('div');
    section.className = 'dbu-defend-guide';
    const title = attackConditionNames[effect.condition] || (effect.collisionMultiplier === 2 ? 'Launching' : 'Knockback');
    section.innerHTML = `<strong>${title}</strong>${effect.clash ? ' · Might Clash' : ''}`;
    for (const role of ['attacker', 'defender']) {
      if (!effect[role]) continue;
      const roll = effect[role];
      section.insertAdjacentHTML('beforeend', `<div>${role === 'attacker' ? 'Ataque' : 'Defesa'} · <b>${roll.total}</b>
        <span class="dbu-roll-breakdown">${escape(roll.breakdown)}</span></div>`);
    }
    if (effect.result) {
      let result = results[effect.result];
      if (effect.result === 'applied') {
        result = 'Condição aplicada na ficha.';
        if (effect.expiry && !effect.expiry.combatId) result += ' Ajuste a duração na ficha.';
      }
      if (effect.result === 'knockback') {
        result = `Pode mover o alvo até ${effect.distance} quadrados em linha reta, afastando-o ${data.hasAoE ? 'da casa-alvo' : 'do atacante'}.`;
        if (effect.collisionMultiplier === 2) result += ' Dobre o dano de colisão causado por esse movimento.';
      }
      const status = document.createElement('div');
      status.textContent = result;
      section.append(status);
    } else {
      for (const [role, label] of [['attacker', 'Rolar Might do ataque'], ['defender', 'Rolar Might da defesa'], ['apply', 'Aplicar condição']]) {
        if ((role === 'apply') === !!effect.clash || effect[role]) continue;
        if (effect.optional && role === 'defender' && !effect.attacker) continue;
        if (!permission(actors[role === 'apply' ? 'defender' : role], game.user)) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'dbu-pay-btn';
        button.textContent = label;
        button.addEventListener('click', async () => {
          button.disabled = true;
          const packet = { messageId: message.id, effectId: effect.id, role };
          try {
            const recipient = author(message)?.isGM ? primaryGM()?.id : author(message)?.id;
            if (game.user.id === recipient) await resolveAction(packet, game.user);
            else await sendRequest(channel, packet, recipient);
          } catch (error) {
            console.error('DBU | Might Clash do ataque', error);
            ui.notifications.warn(error.message);
          } finally {
            button.disabled = false;
          }
        });
        section.append(button);
      }
      if (!section.querySelector('button')) {
        const waiting = document.createElement('div');
        waiting.textContent = effect.clash ? 'Aguardando rolagem.' : 'Condição pendente.';
        section.append(waiting);
      }
    }
    content.append(section);
  }
}

export function initializeAttackFollowUps() {
  if (globalThis.DBU_ATTACK_FOLLOW_UP) return;
  globalThis.DBU_ATTACK_FOLLOW_UP = true;
  listenRequests(channel, resolveAction);
  Hooks.on(chatRenderHook(), renderCard);
  Hooks.on("deleteCombat", combat => {
    if (game.user.id === primaryGM()?.id) return updateAttackConditionTurns(combat, true);
  });
}

export async function updateAttackConditionTurns(combat, ended = false) {
  const previous = combat.previous;
  const current = { combatantId: combat.combatant?.id, round: combat.round, turn: combat.turn };
  if (!ended && current.round > 0 && (current.round < previous?.round
    || (current.round === previous?.round && current.turn <= previous?.turn))) return;
  if (!ended && current.round > 0) {
    const outgoing = combat.combatants.get(previous?.combatantId)?.actor;
    const sources = effectiveCondition(outgoing?.system || {}, 'poisoned')?.attackSources;
    if (sources?.some(source => source.combatId === combat.id)) {
      const { value, max } = outgoing.system.lifePoints;
      const next = Math.max(0, value - Math.floor(max / 10));
      if (value > next) {
        await outgoing.update({ 'system.lifePoints.value': next }, { dbuHealthDamage: 'effect' });
        await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: outgoing }),
          content: `<div class="dbu-attack-roll"><div class="dbu-card-body"><b>Poisoned</b> · ${escape(outgoing.name)} perde ${value - next} LP.</div></div>` });
      }
    }
  }
  const scene = combat.scene || game.scenes?.get(combat.sceneId);
  const actors = [...game.actors, ...Array.from(scene?.tokens || [], token => token.actor).filter(Boolean),
    ...Array.from(combat.combatants, entry => entry.actor).filter(Boolean)];
  for (const actor of new Map(actors.map(actor => [actor.uuid, actor])).values()) {
    const rows = expireAttackConditions(actor.system.conditions || [], combat.id, previous, current, ended || !combat.round);
    if (rows) await actor.update({ 'system.conditions': rows });
  }
}
