import { adaptationView093 } from "../../../../rules/bio-android-v093.mjs";
import { privateRollJournal } from "../../core/private-rolls.js";

export async function rollTrackerAttack({ actor, sheet, context, choice, modifiers, costs }) {
  const { selection, source, chargeState, chargeReleaseActive, adaptStrike, adaptWound } = choice;
  const {
    originalDamageCategory, chosenDamageCategory, damageCategoryAdjusted, bonusCharges,
    calledStrikePenalty, calledWoundBonus, wager, draining
  } = modifiers;
  const { chaos, attackKiCost } = costs;
  const rollJournal = await privateRollJournal();
  const cts = foundry.utils.deepClone(actor.system.combatTabState || {});
  if (!Array.isArray(cts.rounds)) cts.rounds = [];

  if (!cts.rounds.length) {
    cts.rounds.push({
      roundNumber: 1,
      actions: []
    });
  }

  const existing = context.trackerAttack;
  const currentRound = existing
    ? cts.rounds.find(round => round.roundNumber === existing.roundNum)
    : cts.rounds[cts.rounds.length - 1];
  const existingAction = existing && currentRound?.actions?.[existing.actionIndex];
  if (!currentRound || (existing && (existingAction?.type !== "attack" || existingAction.source !== existing.source))) {
    return ui.notifications.warn("A ação da ficha mudou. Selecione o ataque novamente.");
  }
  currentRound.actions ??= [];
  if (!currentRound.roundNumber) currentRound.roundNumber = cts.rounds.length;
  if (!existing || !cts.currentRound) cts.currentRound = currentRound.roundNumber;

  const messageId = foundry.utils.randomID();
  const actionIndex = existing?.actionIndex ?? currentRound.actions.length;
  currentRound.actions[actionIndex] = {
    ...currentRound.actions[actionIndex],
    type: "attack", dbuArmsAttack: context.attackMode === "multipleArms",
    effectiveType: context?.effectiveType || "standard",
    source: source.key, dbuMessageId: messageId, calledWoundBonus, dbuLastResort: !!selection.lastResort,
    ...(selection.calledShot ? { dbuCalledShot: selection.calledLocation, actionCost: 2, calledStrikePenalty } : {}),
    ...(draining ? { actionCost: 2 + Number(selection.calledShot), dbuDrainingAttack: true } : {}),
    kiCost: attackKiCost,
    dkpCost: 0,
    kiWager: wager,
    description: source.name || "",
    charging: !!selection.chargingAssault,

    // Ajuste manual declarado antes do anúncio. O sistema ignora estes campos,
    // enquanto o DBU Automation os usa no dano e no registro do ataque.
    dbuDamageCategory: chosenDamageCategory,
    dbuDamageCategoryOriginal: originalDamageCategory,
    dbuDamageCategoryManual: damageCategoryAdjusted,

    // Metadados do Energy Charge. O DBU ignora campos desconhecidos,
    // mas eles ajudam no histórico e em integrações futuras.
    dbuEnergyChargeRelease: chargeReleaseActive,
    dbuChargeStateId: chargeState?.stateId || null,
    dbuChargeGathered: Number(chargeState?.gatheredCharges || 0),

    // v1.8.0 — permite que Maneuvers que reutilizam o Attack Core (ex.: Throw)
    // mantenham seu próprio limite/identidade sem duplicar o custo de Action.
    dbuStandardKey: String(context?.standardActionKey || ""),
    dbuAttackMode: String(context?.attackMode || ""),
    dbuOutOfSequence: String(context?.effectiveType || "") === "out-of-sequence",
    dbuExploitPendingId: String(context?.exploitPendingId || ""),
    dbuExploitRecoveryActorId: String(context?.exploitRecoveryActorId || "")
  };

  const adaptCost = adaptStrike + adaptWound;
  if (adaptCost > (adaptationView093(actor.system)?.points ?? 0)) {
    return ui.notifications.warn("Pontos de adaptação insuficientes.");
  }
  await actor.update({ "system.combatTabState": cts });
  await sheet.getData();

  // ROLAGEM ORIGINAL DO DBU

  let nativeMessage;
  try {
    nativeMessage = await sheet._onRollTrackerAttack({
      preventDefault() {},
      currentTarget: { dataset: { round: String(currentRound.roundNumber), actionIndex: String(actionIndex) } }
    }, { prepareOnly: true, sourceOverride: source !== choice.selected?.source ? source : undefined, focusCharge: bonusCharges, chaosEffects: chaos, combat: choice.combat, luckyRequest: context.luckyRequest });
  } catch (error) {
    console.error("DBU | _onRollTrackerAttack:", error);
    return ui.notifications.error("Erro executando a rolagem original do DBU.");
  }

  const reveal = nativeMessage?.flags?.["DBU-MRR-OLD"]?.attackReveal;
  if (!reveal) return null;

  // Reserve the chat id so the visual and legacy integrations can refer to the same card.

  return { rollJournal, adaptCost, nativeMessage, reveal, messageId };
}
