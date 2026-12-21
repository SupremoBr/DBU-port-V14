import { createLocalRollCard } from "../../../../helpers/roll-origin.mjs";
import { adaptationPath093, adaptationView093, blueprintUsePath093, combatBlueprint093, hasUncannyMonster093, spendAdaptation093 } from "../../../../rules/bio-android-v093.mjs";
import { roundKey } from "../../../../rules/racial-resources-v093.mjs";

export async function publishAttack(actor, choice, modifiers, tracker, card, strikeRoll) {
  const { blueprintRound } = choice;
  const { blueprintCharge, drainingRound, draining } = modifiers;
  const { rollJournal, adaptCost, messageId } = tracker;
  // Charge only after the native roll, modifiers and private journal have succeeded.
  const drainingPath = "system.rules093State.drainingAttackRound";
  const previous = actor.system.rules093State;
  const previousBlueprint = previous?.adaptation?.blueprintUseRound ?? null;
  const previousDrain = previous?.drainingAttackRound ?? null;
  let charged = false;
  let published = false;
  try {
    if (adaptCost || draining) {
      if (roundKey(actor, choice.combat) !== drainingRound ||
          (blueprintCharge && combatBlueprint093(actor.system, blueprintRound) !== "Genetic Aggressor") ||
          (draining && !hasUncannyMonster093(actor.system))) {
        return ui.notifications.warn("A rodada ou os traços mudaram. Abra o ataque novamente.");
      }
      charged = await spendAdaptation093(actor, adaptCost, {
        ...(blueprintCharge ? { [blueprintUsePath093]: blueprintRound } : {}),
        ...(draining ? { [drainingPath]: drainingRound } : {})
      });
      if (!charged) return ui.notifications.warn("Saldo ou uso por rodada indisponível. Abra o ataque novamente.");
    }
    if (!await createLocalRollCard(strikeRoll, card, { keepId: true })) throw new Error("Criação do card de ataque cancelada.");
    published = true;
  } catch (error) {
    if (charged) {
      const view = adaptationView093(actor.system);
      await actor.update({
        ...(adaptCost && view ? { [`${adaptationPath093}.points`]: Math.min(view.max, view.points + adaptCost) } : {}),
        ...(blueprintCharge && view?.state.blueprintUseRound === blueprintRound ? { [blueprintUsePath093]: previousBlueprint } : {}),
        ...(draining && actor.system.rules093State?.drainingAttackRound === drainingRound ? { [drainingPath]: previousDrain } : {})
      });
    }
    throw error;
  } finally {
    if (!published) await rollJournal?.pages?.get(messageId)?.delete();
  }
  return true;
}
