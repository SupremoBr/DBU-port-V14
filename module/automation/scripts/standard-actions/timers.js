import { gmOrOwnerSetFlag, gmOrOwnerUpdate, primaryGM } from "./authority.js";
import { removeGeneratedBuffByMarker, syncGeneratedBuff, timedEffects, writeTimedEffects } from "./buffs.js";
import { RECOVERY_BUFF_MARKER, STATE_FLAG, currentGrapple, num, state } from "./core.js";
import { expireMiracleEmpowerment } from "./empower.js";
import { endGrapple } from "./grapple-state.js";
import { expirePowerStack } from "./power-up.js";
import { recoveryState } from "./recovery.js";

export function combatCursor(combat) {
  return {
    round: num(combat?.round, -1),
    turn: num(combat?.turn, -1),
    actorId: combat?.combatant?.actor?.id || null
  };
}

function cursorChanged(a, b) {
  if (!a || !b) return true;
  return a.round !== b.round || a.turn !== b.turn || a.actorId !== b.actorId;
}

async function expireTimedEffect(actor, timer) {
  if (timer?.kind === "powerStack") return expirePowerStack(actor, timer);
  if (timer?.kind === "miracleEmpowerment") return expireMiracleEmpowerment(actor, timer);
  return { expired: true };
}

export function combatActorById(combat, actorId) {
  if (!actorId) return null;
  return (combat?.combatants?.contents || combat?.combatants || []).find?.(combatant => combatant?.actor?.id === actorId)?.actor
    || game.actors?.get?.(actorId)
    || null;
}

function timedEffectActorsForTransition(combat, prev, next) {
  const ids = new Set([prev?.actorId, next?.actorId].filter(Boolean));
  return [...ids].map(actorId => combatActorById(combat, actorId)).filter(Boolean);
}

export async function processTimedEffectsAtTurnChange(combat, changes) {
  if (!foundry.utils.hasProperty(changes || {}, "turn") && !foundry.utils.hasProperty(changes || {}, "round")) return;
  const next = combatCursor(combat);
  const prev = state.lastCombatCursor || null;
  if (!prev) {
    state.lastCombatCursor = next;
    return;
  }
  if (!cursorChanged(prev, next)) return;

  const gm = primaryGM();
  // v1.8.12: somente o Actor que saiu do turno e o Actor que entrou podem
  // alterar timers de "próximo turno". Evita percorrer game.actors inteiro.
  for (const actor of timedEffectActorsForTransition(combat, prev, next)) {
    // Um único cliente é autoridade quando há GM. Sem GM, cada owner cuida do próprio Actor.
    if (gm ? game.user.id !== gm.id : !actor.isOwner) continue;
    const timers = timedEffects(actor);
    if (!timers.length) continue;
    let changed = false;
    const kept = [];
    for (const original of timers) {
      const timer = { ...original };
      // Primeiro encerramos o "próximo turno" que estava ativo.
      if (timer.activeTurn && prev.actorId === actor.id) {
        const res = await expireTimedEffect(actor, timer);
        if (res?.defer) {
          timer.activeTurn = false;
          timer.awaitingNextTurn = true;
          timer.deferredByCannotLosePower = true;
          kept.push(timer);
        }
        changed = true;
        continue;
      }
      // Depois marcamos a entrada no próximo turno daquele Actor.
      if (timer.awaitingNextTurn && next.actorId === actor.id) {
        timer.awaitingNextTurn = false;
        timer.activeTurn = true;
        timer.startedRound = next.round;
        timer.startedTurn = next.turn;
        timer.deferredByCannotLosePower = false;
        kept.push(timer);
        changed = true;
        continue;
      }
      kept.push(timer);
    }
    if (changed) await writeTimedEffects(actor, kept);
  }
  state.lastCombatCursor = next;
}

export async function cleanupStandardActor(actor) {
  if (!actor) return 0;
  let changed = 0;
  const gr = currentGrapple(actor);
  if (gr?.active) {
    await endGrapple(gr);
    changed += 1;
  }
  const rec = recoveryState(actor);
  if (rec) {
    const buffs = syncGeneratedBuff(actor.system?.customBuffs, RECOVERY_BUFF_MARKER, { effect: "Defense Value", T: 0, name: "Combat Recovery (DBU Automation)" });
    await gmOrOwnerUpdate(actor, { "system.customBuffs": buffs });
    await gmOrOwnerSetFlag(actor, `${STATE_FLAG}.combatRecovery`, null);
    changed += 1;
  }
  const timers = timedEffects(actor);
  const miracles = timers.filter(t => t?.kind === "miracleEmpowerment");
  if (miracles.length) {
    let buffs = foundry.utils.deepClone(actor.system?.customBuffs || []);
    for (const timer of miracles) buffs = removeGeneratedBuffByMarker(buffs, String(timer.marker || ""));
    await gmOrOwnerUpdate(actor, { "system.customBuffs": buffs });
    await writeTimedEffects(actor, timers.filter(t => t?.kind !== "miracleEmpowerment"));
    changed += miracles.length;
  }
  // Remove pendências auxiliares da camada Standard sem tocar nos Power Ups
  // registrados no Round Tracker.
  await gmOrOwnerSetFlag(actor, `${STATE_FLAG}.pendingClashes`, null).catch(() => {});
  await gmOrOwnerSetFlag(actor, `${STATE_FLAG}.exploitPending`, null).catch(() => {});
  await gmOrOwnerSetFlag(actor, `${STATE_FLAG}.pendingActions`, null).catch(() => {});
  await gmOrOwnerSetFlag(actor, `${STATE_FLAG}.launchReady`, null).catch(() => {});
  return changed;
}
