import { availableRevealed } from "../../../../rules/holding-back-effects-v093.mjs";
import { channeledChaosAttackEffects093 } from "../../../../rules/chaos-die-v093.mjs";
import { effectiveCondition } from "../../../../rules/attack-conditions-v093.mjs";
import { uses093, kiCostTier } from "../../../../rules/v093.mjs";
import { maximumWager093 } from "../../../../rules/techniques-v093.mjs";

// Payment stays on the revealed card. Reject unaffordable attacks before updating the tracker.
export function checkAttackCosts(actor, choice, modifiers) {
  const { selection, source } = choice;
  const tier = kiCostTier(actor.system, choice.tier);
  const { wager, draining } = modifiers;
  const chaos = channeledChaosAttackEffects093(actor, choice.combat);
  let attackKiCost = chaos.freeKi ? 0 : (selection.lastResort ? 0 : Math.max(0, Number(source.kiCost || 0))) + (selection.calledShot ? 2 * tier : 0) + (draining ? 2 * tier : 0)
    + (uses093(actor.system) && effectiveCondition(actor.system, "drained")?.active ? 2 * tier : 0);
  const revealed = selection.revealed || 0;
  if (revealed) {
    const perStack = 4 * (actor.system.baseTier || 1);
    if (!Number.isSafeInteger(revealed) || revealed < 0 || revealed > availableRevealed(actor,choice.blueprintRound)
        || revealed > Math.ceil(attackKiCost / perStack)) {
      return ui.notifications.warn("Revise os stacks de Revealed usados para pagar o ataque.");
    }
    attackKiCost = Math.max(0, attackKiCost-revealed*perStack);
  }
  const attackTotalCost = attackKiCost + Math.max(0, wager);
  if (uses093(actor.system)) {
    const technique = (actor.system.signatureTechniques || []).find(t => 'tech_'+t.id === source.key);
    if (wager > maximumWager093(actor, technique || source, attackKiCost)) return ui.notifications.warn('Ki Wager acima do limite atual de Capacity/Ki.');
  }

  let affordability = null;

  if (typeof globalThis.DBU?.canAfford === "function") {
    affordability = globalThis.DBU.canAfford(
      actor,
      attackTotalCost,
      `${source.name || "Ataque"} (Cost + Wager)`,
      true
    );
  } else {
    const currentKi = Math.max(0, Number(actor.system.kiPool?.value || 0));
    const capacityMax = Math.max(0, Number(actor.system.status?.maxCapacity || 0));
    const capacitySpent = Math.max(0, Number(actor.system.status?.capacitySpent || 0));
    const capacityLeft = Math.max(0, capacityMax - capacitySpent);

    affordability = {
      ok: currentKi >= attackTotalCost
        && (capacityMax <= 0 || capacityLeft >= attackTotalCost),
      amount: attackTotalCost,
      ki: currentKi,
      capacityMax,
      capacitySpent,
      capacityLeft
    };

    if (!affordability.ok) {
      if (currentKi < attackTotalCost) {
        ui.notifications.warn(
          `${actor.name}: Ki insuficiente para ${source.name}. ` +
          `Cost ${attackKiCost} + Wager ${wager} = ${attackTotalCost} KP; disponível ${currentKi}.`
        );
      } else {
        ui.notifications.warn(
          `${actor.name}: Capacity insuficiente para ${source.name}. ` +
          `Cost ${attackKiCost} + Wager ${wager} = ${attackTotalCost}; restante ${capacityLeft}.`
        );
      }
    }
  }

  if (!affordability?.ok) {
    console.warn("DBU | Ataque bloqueado por recursos insuficientes", {
      actor: actor.name,
      attack: source.name,
      kiCost: attackKiCost,
      wager,
      total: attackTotalCost,
      affordability
    });
    return null;
  }
  return { chaos, attackKiCost };
}
