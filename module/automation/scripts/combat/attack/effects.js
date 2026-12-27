import { luckyRoll } from "../../core/lucky-roll.js";
import { ignite } from '../../../../rules/elemental-fire-v093.mjs';
import { monsterOptions, focused, talentActive, nearCritical } from '../../../../rules/character-options-v093.mjs';
import { roundPools093 } from '../../../../rules/actions-v093.mjs';
import { roundKey } from '../../../../rules/racial-resources-v093.mjs';
import { participantReference, resolveParticipant } from '../../core/token-identity.js';

export function armsAttackAvailable(actor) {
  return monsterOptions(actor.system).multipleArms && roundPools093(actor).counter.remaining >= 2
    && !actor.system.combatTabState?.rounds?.at(-1)?.actions?.some(row => row.dbuArmsAttack);
}

export function fighterAttack(actor, targets) {
  const fighter = actor.system.rules093State?.fighter;
  if (!fighter?.mode || !actor.system.racialTraits?.includes('r093_earthlings_experienced_fighter')) return '';
  if (targets.length !== 1 || participantReference(targets[0].actor, targets[0]).key !== fighter.target) return '';
  return ['strike', 'wound'].includes(fighter.mode) ? fighter.mode : '';
}

// Homing and Combination roll after defenses. Use a shared once-per-round
// check for these extra dice and persist it with the resolved attack.
export function followUpCriticals(attack) {
  const actor = resolveParticipant(attack.attackerRef?.key || attack.attackerId, attack);
  if (!actor || !attack.profileRules093 || !(game.user.isGM || actor.isOwner)) return null;
  const combat = game.combats?.get?.(attack.combatId) || game.combat;
  const round = roundKey(actor, combat);
  const used = new Set();
  return {
    reroll: (roll, label) => luckyRoll(actor, roll, label, combat),
    promote(kind, natural, target) {
      if (used.has(kind) || !nearCritical(actor.system, kind, natural, target, round)) return false;
      used.add(kind);
      return true;
    },
    kata: focused(actor.system, attack.foundation) && talentActive(actor.system, 'r093_precision_kata', 2)
      ? 2 * attack.attackerTier : 0,
    async commit() {
      if (used.size) await actor.update(Object.fromEntries([...used].map(kind => [`system.rules093State.attackUses.${kind}`, round])));
    }
  };
}

// Run only after the private results are revealed. An attacker never updates
// an unowned defender in a player-coordinated encounter.
export async function finishAttackEffects(attack, states, messageId) {
  const actor = resolveParticipant(attack.attackerRef?.key || attack.attackerId, attack);
  if (!actor || !(actor.isOwner || game.user.isGM) || !attack.profileRules093) return;
  if (attack.areaAttack?.origin || attack.areaAttack?.cataclysmic) await ignite(attack);
  const sys = actor.system;
  const updates = {};
  const uses = sys.rules093State?.attackUses || {};
  if (focused(sys, attack.foundation) && talentActive(sys, 'r093_archetype_focus', 2)
      && (attack.strikeCritical || attack.woundCritical || attack.extraStrikeCritical) && uses.refund !== messageId) {
    const ki = sys.kiPool;
    if (ki?.value < ki?.max) {
      updates['system.kiPool.value'] = Math.min(ki.max, ki.value + 2 * attack.attackerBaseTier);
      updates['system.rules093State.attackUses.refund'] = messageId;
    }
  }
  const combat = game.combats?.get?.(attack.combatId) || game.combat;
  const round = roundKey(actor, combat);
  if (attack.foundation === 'Physical' && monsterOptions(sys).multipleArms && uses.armsHit !== round &&
      (!attack.combatRound || attack.combatRound === combat?.round)) {
    const hit = Object.keys(states).find(key => states[key].hiddenOutcome?.damageDefense);
    const target = hit && resolveParticipant(hit, attack);
    if (target && (target.isOwner || game.user.isGM)) {
      const state = target.system.combatTabState;
      if (state?.armsHitId !== messageId) {
        const count = (Number(state?.roundDodgeCount) || 0) + 1;
        await target.update({ 'system.combatTabState.roundDodgeCount': count,
          'system.combatTabState.armsHitId': messageId, 'system.tracking.diminishingDefense': count - 1 });
      }
      updates['system.rules093State.attackUses.armsHit'] = round;
    }
  }
  if (Object.keys(updates).length) await actor.update(updates);
}
