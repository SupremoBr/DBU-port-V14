import { finishAttackEffects, followUpCriticals } from "./attack/effects.js";
import { authorizeImpact } from "./player-damage.js";
import { playerHost, coordinatesCard } from "../core/combat-coordinator.js";
import { defenseNeedsGM, resolveDefenseRequest, defenseProof } from "./gm-defense.js";
import { updateAttackProgress } from "../../../helpers/roll-origin.mjs";
import { rollHoming } from "./homing.js";
import { storedRollBreakdownHTML } from "../../../helpers/roll-breakdown.mjs";
import { defenseRollBreakdown, gainAdaptationOnCombatEvent093 } from "./defense-core.js";
import { attackForResolvedTarget, rollCombination } from "./combination.js";
import { resolveUrgentWound } from "../intervene.js";
import { sendRequest, listenRequests } from "../core/authorized-request.js";
import { openRoll, finishDefense } from "../core/private-rolls.js";
import { uses093 } from "../../../rules/v093.mjs";
import { onAutomationChatRender } from "../../package.mjs";
// DBU Automation — Reveal, sincronização GM e finalização de defesa
import { attackTargetKeys, resolveParticipant, participantKeyForAttack } from "../core/token-identity.js";

export function initializeRevealCore(deps = {}) {
  const {
    DBU_SYSTEM_ID, DBU_SOCKET, DBU_PENDING_TIMEOUT,
    dbuEsc, dbuSleep, dbuApplyDamage, dbuDefenseResult, dbuResolveDefense, dbuRunDefenseVisual,
    dbuGetDefenseStates, dbuGetDefenseState, dbuSetDefenseState, dbuClearDefensePending,
    dbuGetDuelContext, dbuRefundDuelCounter, dbuGetUnitedAttackContributions
  } = deps;

function dbuIsPrimaryGM() {
  const activeGMs = game.users
    .filter(
      user => user.active && user.isGM
    )
    .sort(
      (a, b) =>
        String(a.id).localeCompare(String(b.id))
    );

  return activeGMs[0]?.id === game.user.id;
}

// ============================================================
// GM ATUALIZA A CARTA
// ============================================================

function dbuCombatTargetIds(attack) {
  return attackTargetKeys(attack);
}

function dbuCombatProgress(attack, states) {
  const ids = dbuCombatTargetIds(attack);
  const selected = ids.filter(id => states?.[id]?.resolved).length;
  return { ids, selected, total: ids.length, allSelected: ids.length > 0 && selected >= ids.length };
}

function dbuResolvedTargetHTML(defender, text, targetKey = defender.id) {
  const safeId = String(targetKey).replace(/[^a-zA-Z0-9_-]/g, "");
  return `
    <div
      class="dbu-area-target"
      data-target-row="${safeId}"
      style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.18);"
    >
      <div class="dbu-attack-meta">
        <span class="dbu-meta-chip">
          <i class="fas fa-crosshairs"></i>
          ${dbuEsc(defender.name)}
        </span>
      </div>
      <div class="dbu-attack-buffs">
        <strong>${dbuEsc(text || "Defesa resolvida")}</strong>
      </div>
    </div>
  `;
}

function dbuDefenseChoiceLabel(type, fallback = "Defesa") {
  const labels = {
    dodge: "Dodge",
    parry: "Parry",
    block: "Block",
    directHit: "Direct Hit",
    powerFlare: "Power Flare",
    crossCounter: "Cross Counter",
    guard: "Guard",
    duelClash: "Duel Clash",
    unitedDuel: "United Duel"
  };
  return labels[String(type || "")] || String(fallback || "Defesa");
}

function dbuWaitingTargetHTML(defender, progress, defenseName = "Defesa", targetKey = defender.id) {
  const safeId = String(targetKey).replace(/[^a-zA-Z0-9_-]/g, "");
  const label = String(defenseName || "Defesa");
  return `
    <div
      class="dbu-area-target"
      data-target-row="${safeId}"
      style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.18);"
    >
      <div class="dbu-attack-meta">
        <span class="dbu-meta-chip">
          <i class="fas fa-crosshairs"></i>
          ${dbuEsc(defender.name)}
        </span>
      </div>
      <div class="dbu-attack-buffs dbu-auto-selected-defense">
        <strong><i class="fas fa-check-circle"></i> ${dbuEsc(label)} selecionado — resultado oculto</strong><br>
        <span>Aguardando os demais alvos (${progress.selected}/${progress.total})</span>
      </div>
    </div>
  `;
}

function dbuWoundDisplay(attack) {
  const targets = dbuCombatTargetIds(attack);
  const hasCombination = Object.keys(attack.combinationTargets || {}).length > 0;
  const base = Number(attack.woundTotal || 0);
  const total = targets.length === 1 ? attackForResolvedTarget(attack, targets[0]).woundTotal ?? base : base;
  return {
    label: hasCombination && targets.length > 1 ? "Wound base" : "Wound",
    total: attack.urgentPending || attack.combinationMissed ? "—" : total,
    bonus: total - base
  };
}

function dbuAttackRevealHTML(attack, reveal) {
  const wound = dbuWoundDisplay(attack);
  const strikeTags = [
    attack?.strikeCritical ? '<span class="dbu-crit">CRIT</span>' : "",
    attack?.strikeBotch ? '<span class="dbu-botch">BOTCH</span>' : ""
  ].filter(Boolean).join(" ");

  const woundTags = [
    attack?.woundCritical ? '<span class="dbu-crit">CRIT</span>' : "",
    attack?.woundBotch ? '<span class="dbu-botch">BOTCH</span>' : ""
  ].filter(Boolean).join(" ");

  return `
    <div class="dbu-roll-row">
      <span class="dbu-roll-label">${Object.keys(attack.homingTargets || {}).length ? "Strike inicial" : "Strike"}</span>
      <span class="dbu-roll-main">
        <code class="dbu-roll-formula">${dbuEsc(attack?.strikeDisplayFormula || "")}</code>
        <span class="dbu-roll-sub">
          Nat ${Number(attack?.strikeNatural || 0)}${attack?.targetingBonus ? ` · Targeting System +${Number(attack.targetingAdjustment ?? attack.targetingBonus)} natural` : ""} · CT ${Number(attack?.strikeCT || 10)}+ · Botch ${Number(attack?.strikeBotchThreshold || 0) === 0 ? "OFF" : `1-${Number(attack?.strikeBotchThreshold || 1)}`}${attack.pinpointInsight ? ` · Pinpoint ignora ${attack.pinpointInsight} Soak` : ""}
        </span>
        ${reveal ? storedRollBreakdownHTML([reveal.strikeRollData, reveal.strikeCritRollData, reveal.strikeExtraRollData], attack.strikeTotal) : ""}
        ${strikeTags}
      </span>
      <span class="dbu-roll-total">${Number(attack?.strikeTotal || 0)}</span>
    </div>

    <div class="dbu-roll-row">
      <span class="dbu-roll-label">${wound.label}</span>
      <span class="dbu-roll-main">
        <code class="dbu-roll-formula">${dbuEsc(attack?.woundDisplayFormula || "")}</code>
        <span class="dbu-roll-sub">
          Nat ${Number(attack?.woundNatural || 0)} · CT ${Number(attack?.woundCT || 10)}+${Number(attack?.wager || 0) > 0 ? ` · Wager +${Number(attack.wager)}` : ""} · Botch ${Number(attack?.woundBotchThreshold || 0) === 0 ? "OFF" : `1-${Number(attack?.woundBotchThreshold || 1)}`}
        </span>
        ${wound.bonus ? `<span class="dbu-roll-sub">${Number(attack.woundTotal || 0)} + ${wound.bonus} Combination</span>` : ""}
        ${reveal ? storedRollBreakdownHTML([reveal.woundRollData, reveal.woundCritRollData, reveal.woundExtraRollData], wound.total) : ""}
        ${woundTags}
      </span>
      <span class="dbu-roll-total" data-dbu-wound-total>${wound.total}</span>
    </div>
  `;
}

function restoreRevealedCard(message, root) {
  if (!root || message.isContentVisible === false || !message.getFlag("world", "dbuCombatRevealed")) return;
  const results = root.querySelector("[data-dbu-secret-attack-results]");
  const attack = message.getFlag("world", "dbuAttackData");
  if (!attack) return;
  if (results && Array.from(results.querySelectorAll(".dbu-roll-total")).some(el => el.textContent.trim() === "?")) {
    const reveal = message.getFlag(DBU_SYSTEM_ID, "attackReveal");
    const native = document.createElement("div");
    if (reveal?.revealed) native.innerHTML = reveal.revealedHtml || "";
    if (!attack.sealedRoll && Number.isFinite(attack.strikeTotal)) {
      results.innerHTML = dbuAttackRevealHTML(attack, reveal?.revealed ? reveal : null);
    } else {
      const rows = native.querySelectorAll(".dbu-roll-row");
      if (rows.length) results.replaceChildren(...rows);
    }
    const pay = native.querySelector("[data-dbu-pay]");
    if (pay && !root.querySelector("[data-dbu-pay]")) results.append(pay.closest(".dbu-attack-actions") || pay);
  }
  const states = message.getFlag("world", "dbuDefenseStates") || {};
  for (const [key, state] of Object.entries(states)) {
    if (!state?.finalized) continue;
    const id = key.replace(/[^a-zA-Z0-9_-]/g, "");
    const waiting = root.querySelector(`[data-target-row="${id}"] .dbu-auto-selected-defense`);
    if (waiting) {
      waiting.classList.remove("dbu-auto-selected-defense");
      waiting.textContent = state.text || "Defesa resolvida";
    }
  }
}

async function dbuRevealNativeAttackMessage(attack) {
  const originalId = attack?.originalAttackMessageId;
  if (!originalId) return;

  const original = game.messages.get(originalId);
  if (!original) return;

  const reveal = foundry.utils.deepClone(
    original.getFlag(DBU_SYSTEM_ID, "attackReveal") || null
  );
  if (!reveal) return;

  // United Attack altera o Wound depois que a rolagem nativa foi criada.
  // Atualiza o reveal nativo para ele mostrar o MESMO total da carta customizada.
  if (Number.isFinite(Number(attack?.woundTotal))) {
    reveal.woundTotal = Number(attack.woundTotal);

    try {
      const wrapper = document.createElement("div");
      wrapper.innerHTML = String(reveal.revealedHtml || "");
      const rows = wrapper.querySelectorAll(".dbu-roll-row");
      const woundRow = Array.from(rows).find(row =>
        String(row.querySelector(".dbu-roll-label")?.textContent || "")
          .trim()
          .toLowerCase() === "wound"
      );
      const total = woundRow?.querySelector(".dbu-roll-total");
      if (total) total.textContent = String(Number(attack.woundTotal));
      const main = woundRow?.querySelector(".dbu-roll-main");
      main?.querySelector(".dbu-roll-breakdown")?.remove();
      main?.insertAdjacentHTML("beforeend", storedRollBreakdownHTML(
        [reveal.woundRollData, reveal.woundCritRollData, reveal.woundExtraRollData], reveal.woundTotal
      ));
      reveal.revealedHtml = wrapper.innerHTML;
    } catch (error) {
      console.warn("DBU | Não consegui sincronizar Wound no reveal nativo:", error);
    }
  }

  reveal.revealed = true;

  const updates = {
    content: reveal.revealedHtml,
    [`flags.${DBU_SYSTEM_ID}.attackReveal`]: reveal,
    "flags.world.dbuAutomationCombatRevealed": true,
    "flags.world.dbuAutomationSecretCombat": false
  };

  await updateAttackProgress(original, updates);
  await dbuShowAttackDice(reveal);
}

async function dbuShowAttackDice(reveal) {
  // Feedback de dados somente depois que todos os defensores escolheram.
  try { foundry.audio.AudioHelper.play({ src: CONFIG.sounds.dice }, true); } catch {}
  if (game.dice3d) {
    try {
      const rollDatas = [
        reveal.strikeRollData,
        reveal.strikeCritRollData,
        ...(reveal.homingRollData || []),
        ...(reveal.combinationRollData || []),
        reveal.woundRollData,
        reveal.woundCritRollData,
        reveal.woundExtraRollData
      ].filter(Boolean);
      for (const data of rollDatas) {
        await game.dice3d.showForRoll(Roll.fromData(data), game.user, true);
      }
    } catch (error) {
      console.warn("DBU | Dice So Nice na revelação conjunta:", error);
    }
  }
}

async function dbuFinalizeHiddenOutcome(defender, attack, outcome, { deferDamage = true, localRoll, peer } = {}) {
  if (!outcome) return { damagePending: false };

  const rolls = (outcome.rollData || []).map(data => Roll.fromData(typeof data === "string" ? JSON.parse(data) : data));
  const breakdown = outcome.breakdown || defenseRollBreakdown(rolls, outcome.total);
  await dbuDefenseResult(
    defender,
    outcome.defenseType,
    outcome.name,
    outcome.total,
    outcome.targetLabel,
    outcome.target,
    !!outcome.success,
    outcome.extra || "",
    rolls,
    breakdown,
    localRoll,
    peer
  );

  if (!peer && outcome.defenseType === "dodge" && outcome.success) await gainAdaptationOnCombatEvent093(defender, "dodge");
  const damagePending = !!outcome.damageDefense;

  // v6.8 / DBU Automation v1.4:
  // o resultado é revelado primeiro. Qualquer dano fica pendente até a janela
  // de Intervene ser encerrada, porque um Deflect bem-sucedido pode cancelar
  // o ataque para TODOS os alvos.
  if (damagePending && !deferDamage) {
    await dbuApplyDamage(defender, attack, outcome.damageDefense, outcome.incomingDamage);
  }

  return { damagePending, breakdown };
}

async function dbuGMRevealCombatResults(messageId) {
  const card = game.messages.get(messageId);
  if (!coordinatesCard(card) || (!playerHost(card) && !dbuIsPrimaryGM())) return;

  globalThis.DBU_COMBAT_REVEAL_LOCKS ||= new Set();
  if (globalThis.DBU_COMBAT_REVEAL_LOCKS.has(messageId)) return;

  let message = game.messages.get(messageId);
  if (!message) return;
  if (message.getFlag("world", "dbuCombatRevealed")) return;
  if (message.getFlag("world", "dbuCombatRevealInProgress")) return;

  const attack = foundry.utils.deepClone(message.getFlag("world", "dbuAttackData") || {});
  let states = foundry.utils.deepClone(message.getFlag("world", "dbuDefenseStates") || {});
  const progress = dbuCombatProgress(attack, states);
  if (!progress.allSelected) return;

  globalThis.DBU_COMBAT_REVEAL_LOCKS.add(messageId);

  try {
    await updateAttackProgress(message, { "flags.world.dbuCombatRevealInProgress": true });

    const secret = attack.sealedRoll ? openRoll(attack, message) : null;
    const outcomes = secret && (attack.homing || attack.combination) ? progress.ids.flatMap(key => {
      const defender = resolveParticipant(key, attack);
      return defender ? [{ key, outcome: states[key]?.hiddenOutcome, rules093: uses093(defender.system) }] : [];
    }) : [];
    const extraCrit = secret && attack.profileRules093 && (attack.homing || attack.combination) ? followUpCriticals(attack) : null;
    if (secret && attack.homing) {
      if (!secret.results.homingResolution) {
        secret.results.homingResolution = await rollHoming(attack, outcomes, extraCrit);
        await secret.page.update({ "text.content": encodeURIComponent(JSON.stringify({
          results: secret.results, reveal: secret.reveal
        })) });
      }
      const { homingTargets, homingRollData } = secret.results.homingResolution;
      attack.homingTargets = homingTargets;
      if (Object.values(homingTargets).some(t => t.strike?.strikeCritical)) {
        attack.extraStrikeCritical = true;
        if (!attack.strikeCritical && extraCrit?.kata && !attack.combination) {
          attack.baseWoundTotal += extraCrit.kata;
          attack.woundTotal += extraCrit.kata;
        }
      }
      secret.reveal.homingRollData = homingRollData;
    }
    if (secret && attack.combination) {
      if (!secret.results.combinationResolution) {
        secret.results.combinationResolution = await rollCombination(attack, outcomes, extraCrit);
        // Persist privately before publishing any outcomes so a retry reuses these dice.
        await secret.page.update({ "text.content": encodeURIComponent(JSON.stringify({
          results: secret.results, reveal: secret.reveal
        })) });
      }
      const { attackData, revealData } = secret.results.combinationResolution;
      Object.assign(attack, attackData);
      Object.assign(secret.reveal, revealData);
      attack.woundTotal = attack.baseWoundTotal + Number(attack.unitedAttackBonus || 0);
      attack.urgentPending = false;
    }

    await extraCrit?.commit();
    // Resolve mensagens e dano apenas agora, quando todos já escolheram.
    for (const actorId of progress.ids) {
      const state = states[actorId];
      if (!state || state.finalized) continue;

      const defender = resolveParticipant(actorId, attack);
      let finalizeInfo = { damagePending: false };
      if (attack.urgentPending && defender && state.hiddenOutcome) {
        const check = finishDefense(attack, state.hiddenOutcome, uses093(defender.system));
        if (check.damageDefense || check.defenseType === "powerFlare") {
          await resolveUrgentWound(attack);
          await updateAttackProgress(message, { "flags.world.dbuAttackData": attack });
        }
      }
      if ((secret || attack.isReflect) && defender && state.hiddenOutcome) {
        state.hiddenOutcome = finishDefense(attackForResolvedTarget(attack, actorId), state.hiddenOutcome, uses093(defender.system));
        const outcome = state.hiddenOutcome;
        state.status = outcome.success ? "defended" : outcome.damageDefense === "guard" ? "guard" : "hit";
        state.text = outcome.name + (Number.isFinite(outcome.total) ? " " + outcome.total : "") + " · " + (outcome.success ? "Sucesso" : "Impacto");
        const homing = attack.homingTargets?.[actorId];
        if (homing) {
          const attempts = homing.attempts.map(({ breakdown, bonus }) => `${breakdown} (Homing +${bonus})`);
          state.text += ` · Homing: ${attempts.join(" / ")} · ${homing.strike ? "Acertou" : "Errou"}`;
        }
        const combination = attack.combinationTargets?.[actorId];
        if (combination) {
          const strikes = combination.totals.map((total, index) => combination.breakdowns?.[index] || total);
          state.text += ` · Combination: ${strikes.join(" / ")} vs ${combination.defenseScore} · Wound ${attackForResolvedTarget(attack, actorId).woundTotal} (+${combination.bonus})`;
        }
      }
      if (defender && state.hiddenOutcome) {
        try {
          finalizeInfo = await dbuFinalizeHiddenOutcome(
            defender,
            attack,
            state.hiddenOutcome,
            { deferDamage: true, peer: !!playerHost(message), localRoll: defenseProof(message, actorId, state.hiddenOutcome) }
          );
        } catch (error) {
          console.error(`DBU | Revelação da defesa de ${defender.name}:`, error);
          ui.notifications.error(`DBU: erro finalizando a defesa de ${defender.name}.`);
        }
      }

      const damagePending = !!finalizeInfo?.damagePending;
      if (finalizeInfo?.breakdown) state.text += ` · ${finalizeInfo.breakdown}`;

      states[actorId] = {
        ...state,
        finalized: true,
        finalizedAt: Date.now(),
        damagePending,
        damageResolved: !damagePending,
        intervention: damagePending
          ? { status: "pending", openedAt: Date.now() }
          : null
      };

      // Salva progresso para evitar reaplicar dano se houver erro depois.
      await updateAttackProgress(message, { "flags.world.dbuDefenseStates": states });
    }

    message = game.messages.get(messageId) || message;
    const wrapper = document.createElement("div");
    wrapper.innerHTML = String(message.content || "");

    const secretResults = wrapper.querySelector("[data-dbu-secret-attack-results]");
    const unified = message.getFlag("world", "dbuUnifiedAttackCard");
    const reveal = secret?.reveal || (unified ? message.getFlag(DBU_SYSTEM_ID, "attackReveal") : null);
    if (secretResults) secretResults.innerHTML = dbuAttackRevealHTML(attack, reveal);
    if (reveal && secretResults) {
      const nativeCard = document.createElement("div");
      nativeCard.innerHTML = reveal.revealedHtml || "";
      const payment = nativeCard.querySelector("[data-dbu-pay]");
      if (payment) secretResults.append(payment.closest(".dbu-attack-actions") || payment);
    }

    const waitStatus = wrapper.querySelector("[data-dbu-secret-wait-status]");
    if (waitStatus) {
      waitStatus.innerHTML = "<strong>🔓 Todos os alvos registraram suas defesas — resultados revelados.</strong>";
    }

    for (const actorId of progress.ids) {
      const defender = resolveParticipant(actorId, attack);
      const state = states[actorId];
      if (!defender || !state) continue;
      const safeId = String(actorId).replace(/[^a-zA-Z0-9_-]/g, "");
      const row = wrapper.querySelector(`[data-target-row="${safeId}"]`);
      if (row) row.outerHTML = dbuResolvedTargetHTML(defender, state.text || "Defesa resolvida", actorId);
    }

    await updateAttackProgress(message, {
      ...(secret ? { "flags.world.dbuAttackData": attack, [`flags.${DBU_SYSTEM_ID}.attackReveal`]: { ...reveal, revealed: true, woundTotal: attack.woundTotal } } : {}),
      content: wrapper.innerHTML,
      "flags.world.dbuDefenseStates": states,
      "flags.world.dbuCombatRevealed": true,
      "flags.world.dbuCombatRevealInProgress": false,
      ...(reveal && !secret ? {
        [`flags.${DBU_SYSTEM_ID}.attackReveal.revealed`]: true,
        [`flags.${DBU_SYSTEM_ID}.attackReveal.woundTotal`]: attack.woundTotal
      } : {})
    });

    if (secret) await secret.page.delete();
    try { await finishAttackEffects(attack, states, messageId); }
    catch (error) { console.error("DBU | Efeitos após o ataque", error); ui.notifications.warn("Confira os efeitos de Archetype Focus e Multiple Arms."); }
    if (reveal) await dbuShowAttackDice(reveal);
    if (!unified) await dbuRevealNativeAttackMessage(attack);

    const pendingIntervenes = Object.values(states).filter(st => st?.damagePending && !st?.damageResolved).length;
    ui.notifications.info(
      pendingIntervenes > 0
        ? `${attack.attackerName || "Ataque"}: resultados revelados. ${pendingIntervenes} impacto(s) aguardando Intervene.`
        : `${attack.attackerName || "Ataque"}: todos escolheram suas defesas. Resultados revelados.`
    );
  } catch (error) {
    console.error("DBU | Revelação conjunta:", error);
    ui.notifications.error(error.message);
    try {
      const current = game.messages.get(messageId);
      if (current) await updateAttackProgress(current, { "flags.world.dbuCombatRevealInProgress": false });
    } catch {}
  } finally {
    globalThis.DBU_COMBAT_REVEAL_LOCKS.delete(messageId);
  }
}

async function dbuGMUpdateDefenseCard({
  messageId,
  defenderId,
  status,
  text,
  defenseType = "",
  defenseName = "",
  hiddenOutcome = null,
  userId = null
}) {
  const message = game.messages.get(messageId);
  if (!coordinatesCard(message)) return;
  const defender = resolveParticipant(defenderId, message?.getFlag("world", "dbuAttackData"));

  if (!message || !defender) return;

  if (userId) {
    const requester = game.users.get(userId);
    if (!requester) return;

    const allowed = requester.isGM || defender.testUserPermission(requester, "OWNER");
    if (!allowed) {
      console.warn("DBU | Socket recusado: usuário sem OWNER.", { userId, defenderId, messageId });
      return;
    }
  }

  const attack = foundry.utils.deepClone(message.getFlag("world", "dbuAttackData") || {});
  const states = foundry.utils.deepClone(message.getFlag("world", "dbuDefenseStates") || {});

  const hasTarget = Object.prototype.hasOwnProperty.call(states, defenderId)
    || dbuCombatTargetIds(attack).includes(defenderId);

  if (!hasTarget) {
    console.warn("DBU | Defensor não pertence a essa carta.");
    return;
  }

  // A socket and the Actor fallback can submit the same defense.
  // Already committed outcomes must not overwrite another target's progress.
  if (states[defenderId]?.resolved && states[defenderId]?.hiddenOutcome) {
    if (dbuCombatProgress(attack, states).allSelected) {
      await dbuGMRevealCombatResults(messageId);
    }
    return;
  }

  const selectedDefenseType = String(
    defenseType
    || hiddenOutcome?.defenseType
    || states[defenderId]?.defenseType
    || ""
  );
  const selectedDefenseName = String(
    defenseName
    || hiddenOutcome?.name
    || states[defenderId]?.defenseName
    || dbuDefenseChoiceLabel(selectedDefenseType)
  );

  states[defenderId] = {
    ...(states[defenderId] || {}),
    resolved: true,
    pending: false,
    status,
    text,
    defenseType: selectedDefenseType || states[defenderId]?.defenseType || null,
    defenseName: selectedDefenseName,
    hiddenOutcome: hiddenOutcome ? foundry.utils.deepClone(hiddenOutcome) : null,
    selectedAt: Date.now()
  };

  const progress = dbuCombatProgress(attack, states);
  const wrapper = document.createElement("div");
  wrapper.innerHTML = String(message.content || "");

  const safeId = String(defenderId).replace(/[^a-zA-Z0-9_-]/g, "");
  const row = wrapper.querySelector(`[data-target-row="${safeId}"]`);
  if (row) {
    row.outerHTML = message.getFlag("world", "dbuCombatRevealed")
      ? dbuResolvedTargetHTML(defender, text, defenderId)
      : dbuWaitingTargetHTML(defender, progress, selectedDefenseName, defenderId);
  }

  const waitStatus = wrapper.querySelector("[data-dbu-secret-wait-status]");
  if (waitStatus && !message.getFlag("world", "dbuCombatRevealed")) {
    waitStatus.innerHTML = `<span><i class="fas fa-lock"></i> Resultados ocultos</span><strong>${progress.selected}/${progress.total} defesas registradas</strong>`;
  }

  await updateAttackProgress(message, {
    content: wrapper.innerHTML,
    "flags.world.dbuDefenseStates": states
  });

  console.log(`DBU | Defesa registrada secretamente: ${defender.name} (${progress.selected}/${progress.total})`);

  if (progress.allSelected) {
    await dbuGMRevealCombatResults(messageId);
  }
}

// Serialize responses for the same ChatMessage. Without this, multiple
// sockets / Actor fallback hooks can read the same old states and each write
// only one resolved target back, leaving 1/N permanently.
const dbuDefenseCardQueues = new Map();

function dbuQueueDefenseCard(payload) {
  return queueCardUpdate(payload, dbuGMUpdateDefenseCard);
}

function queueCardUpdate(payload, update) {
  const key = String(payload?.messageId || "");
  if (!key) return Promise.resolve();
  const previous = dbuDefenseCardQueues.get(key) || Promise.resolve();
  const running = previous.catch(error => {
    console.error("DBU | Erro na fila anterior de defesa:", error);
  }).then(() => update(payload));
  dbuDefenseCardQueues.set(key, running);
  return running.finally(() => {
    if (dbuDefenseCardQueues.get(key) === running) dbuDefenseCardQueues.delete(key);
  });
}

// ============================================================
// GM — UNITED ATTACK / LOCK / ACTIVE DUEL
// ============================================================

function dbuRenderUnitedAttackIntoContent(
  message,
  attack,
  contributions,
  locked
) {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = String(message.content || "");

  const baseWound = Number(
    attack.baseWoundTotal
    ?? (Number(attack.woundTotal || 0) - Number(attack.unitedAttackBonus || 0))
  );

  const totalBonus = contributions.reduce(
    (sum, entry) => sum + Number(entry.bonus || 0) + Number(entry.wager || 0),
    0
  );

  const finalWound = baseWound + totalBonus;
  const secretCombat = !!message.getFlag("world", "dbuCombatSecretMode");
  const combatRevealed = !!message.getFlag("world", "dbuCombatRevealed");
  const hideFinalWound = secretCombat && !combatRevealed;
  const woundDisplay = hideFinalWound ? null : dbuWoundDisplay({ ...attack, woundTotal: finalWound });

  const wound = wrapper.querySelector("[data-dbu-wound-total]");
  if (wound) wound.textContent = hideFinalWound ? "?" : String(woundDisplay.total);

  const list = wrapper.querySelector("[data-dbu-ua-list]");
  if (list) {
    if (!contributions.length) {
      list.innerHTML = `
        <div class="dbu-duel-support-row">
          <span class="dbu-meta-chip">Nenhum aliado entrou ainda.</span>
        </div>
      `;
    } else {
      list.innerHTML = contributions.map(entry => `
        <div class="dbu-duel-support-row">
          <span class="dbu-duel-support-name">
            <i class="fas fa-hands-helping"></i>
            ${dbuEsc(entry.actorName)}
          </span>
          <span class="dbu-meta-chip">
            +${entry.bonus + entry.wager} Wound
            (½${dbuEsc(entry.attr)} ${entry.bonus}${entry.wager ? ` + wager ${entry.wager}` : ""})
          </span>
        </div>
      `).join("") + `
        <div class="dbu-duel-support-row">
          <span class="dbu-meta-chip dbu-chip-hot">
            ${hideFinalWound
              ? `United Attack total: <b>+${totalBonus}</b> · WOUND FINAL 🔒`
              : `${woundDisplay.label}: <b>${woundDisplay.total}</b> (${baseWound} + United ${totalBonus}${woundDisplay.bonus ? ` + Combination ${woundDisplay.bonus}` : ""})`}
          </span>
        </div>
      `;
    }
  }

  const status = wrapper.querySelector("[data-dbu-ua-status]");
  if (status) {
    status.textContent = locked
      ? "United Attack encerrado — uma defesa já começou."
      : contributions.length
        ? `United Attack total: +${totalBonus} Wound. Outros aliados ainda podem entrar.`
        : "Antes da primeira defesa: +½ FO/MA + Ki Wager ao Wound.";
  }

  wrapper
    .querySelectorAll("[data-dbu-united-attack-v1]")
    .forEach(button => {
      button.disabled = !!locked;
      if (locked) {
        button.innerHTML = '<i class="fas fa-lock"></i> United Attack encerrado';
      }
    });

  return {
    content: wrapper.innerHTML,
    baseWound,
    totalBonus,
    finalWound
  };
}

function dbuGMRefreshUnitedAttackCard(payload) {
  return queueCardUpdate(payload, dbuGMRefreshUnitedAttackCardNow);
}

async function dbuGMRefreshUnitedAttackCardNow({
  messageId,
  supporterId = null,
  userId = null
}) {
  const message = game.messages.get(messageId);
  if (!coordinatesCard(message)) return;
  if (!message || message.getFlag("world", "dbuCombatRevealed") || message.getFlag("world", "dbuCombatRevealInProgress")) return;

  const attack = foundry.utils.deepClone(
    message.getFlag("world", "dbuAttackData") || {}
  );

  if (!attack.attackerId) return;

  if (userId && supporterId) {
    const requester = game.users.get(userId);
    const supporter = game.actors.get(supporterId);

    const allowed = !!requester && !!supporter && (
      requester.isGM
      || supporter.testUserPermission(requester, "OWNER")
    );

    if (!allowed) {
      console.warn("DBU | United Attack socket recusado.", {
        messageId,
        supporterId,
        userId
      });
      return;
    }
  }

  const contributions = dbuGetUnitedAttackContributions(
    message,
    attack
  );

  const locked = !!message.getFlag(
    "world",
    "dbuUnitedAttackLocked"
  );

  const rendered = dbuRenderUnitedAttackIntoContent(
    message,
    attack,
    contributions,
    locked
  );

  attack.baseWoundTotal = rendered.baseWound;
  attack.woundTotal = rendered.finalWound;
  attack.unitedAttackBonus = rendered.totalBonus;
  attack.unitedAttackLocked = locked;
  attack.unitedAttackContributions = foundry.utils.deepClone(
    contributions
  );

  await updateAttackProgress(message, {
    content: rendered.content,
    "flags.world.dbuAttackData": attack,
    "flags.world.dbuUnitedAttackContributions": contributions
  });

  console.log(
    `DBU | United Attack atualizado: ${attack.attackName} +${rendered.totalBonus} Wound`
  );
}

function dbuGMSetUnitedAttackLock(payload) {
  return queueCardUpdate(payload, dbuGMSetUnitedAttackLockNow);
}

async function dbuGMSetUnitedAttackLockNow({
  messageId,
  locked = true,
  defenderId = null,
  userId = null,
  safeUnlock = false
}) {
  const message = game.messages.get(messageId);
  if (!coordinatesCard(message)) return;
  if (!message || message.getFlag("world", "dbuCombatRevealed") || message.getFlag("world", "dbuCombatRevealInProgress")) return;

  if (userId && defenderId) {
    const requester = game.users.get(userId);
    const defender = resolveParticipant(defenderId, message?.getFlag("world", "dbuAttackData"));
    const allowed = !!requester && !!defender && (
      requester.isGM
      || defender.testUserPermission(requester, "OWNER")
    );
    if (!allowed) return;
  }

  const attack = foundry.utils.deepClone(
    message.getFlag("world", "dbuAttackData") || {}
  );

  if (safeUnlock && !locked) {
    const cardStates = message.getFlag("world", "dbuDefenseStates") || {};
    const hasOtherDefense = dbuCombatTargetIds(attack).some(key => {
      const actor = resolveParticipant(key, attack);
      const state = actor?.getFlag("world", "dbuDefenseStates")?.[messageId] || cardStates[key];
      return !!(state?.resolved || state?.pending);
    });

    if (hasOtherDefense) return;
  }

  attack.unitedAttackLocked = !!locked;

  const contributions = dbuGetUnitedAttackContributions(
    message,
    attack
  );

  const rendered = dbuRenderUnitedAttackIntoContent(
    message,
    attack,
    contributions,
    !!locked
  );

  attack.baseWoundTotal = rendered.baseWound;
  attack.woundTotal = rendered.finalWound;
  attack.unitedAttackBonus = rendered.totalBonus;
  attack.unitedAttackContributions = contributions;

  await updateAttackProgress(message, {
    content: rendered.content,
    "flags.world.dbuAttackData": attack,
    "flags.world.dbuUnitedAttackLocked": !!locked,
    "flags.world.dbuUnitedAttackContributions": contributions
  });
}

async function dbuRequestUnitedAttackLock(
  message,
  defender,
  locked = true,
  { safeUnlock = false } = {}
) {
  if (!message || message.getFlag("world", "dbuAttackData")?.localAttack) return;

  const payload = {
    type: "dbuSetUnitedAttackLock",
    messageId: message.id,
    defenderId: participantKeyForAttack(defender, message.getFlag("world", "dbuAttackData")) || null,
    locked: !!locked,
    safeUnlock: !!safeUnlock,
    userId: game.user.id
  };

  if (coordinatesCard(message)) {
    await dbuGMSetUnitedAttackLock(payload);
    return;
  }

  await sendRequest("defense", payload, playerHost(message));

  if (locked) {
    for (let attempt = 0; attempt < 12; attempt++) {
      await dbuSleep(25);
      const current = game.messages.get(message.id);
      if (current?.getFlag("world", "dbuUnitedAttackLocked")) break;
    }
  }
}

async function dbuGMSetActiveDuelOnAttack({
  messageId,
  primaryDefenderId,
  duelId,
  sourceName = "Duel Clash",
  userId = null
}) {
  const message = game.messages.get(messageId);
  if (!coordinatesCard(message)) return;
  const primary = resolveParticipant(primaryDefenderId, message?.getFlag("world", "dbuAttackData"));
  if (!message || !primary) return;

  if (userId) {
    const requester = game.users.get(userId);
    const allowed = !!requester && (
      requester.isGM
      || primary.testUserPermission(requester, "OWNER")
    );
    if (!allowed) return;
  }

  const attack = foundry.utils.deepClone(
    message.getFlag("world", "dbuAttackData") || {}
  );

  const activeDuel = {
    duelId,
    primaryDefenderId,
    primaryDefenderName: primary.name,
    sourceName,
    startedAt: Date.now()
  };

  attack.unitedAttackLocked = true;

  const contributions = dbuGetUnitedAttackContributions(
    message,
    attack
  );

  const rendered = dbuRenderUnitedAttackIntoContent(
    message,
    attack,
    contributions,
    true
  );

  const wrapper = document.createElement("div");
  wrapper.innerHTML = rendered.content;

  for (const row of wrapper.querySelectorAll(".dbu-area-target")) {
    const actions = row.querySelector(".dbu-attack-actions");
    if (!actions) continue;

    const anyDefense = actions.querySelector("[data-defender-id]");
    const defenderId = anyDefense?.dataset?.defenderId;
    if (!defenderId || defenderId === primaryDefenderId) continue;
    if (!dbuCombatTargetIds(attack).includes(defenderId)) continue;

    actions
      .querySelectorAll('[data-dbu-defense-v5="duelClash"]')
      .forEach(button => button.remove());

    if (!actions.querySelector("[data-dbu-united-duel-v1]")) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "dbu-pay-btn dbu-united-duel-btn";
      button.dataset.dbuUnitedDuelV1 = "1";
      button.dataset.defenderId = defenderId;
      button.dataset.duelId = duelId;
      button.dataset.primaryDefenderId = primaryDefenderId;
      button.innerHTML = '<i class="fas fa-hands-helping"></i> Join United Duel';
      actions.appendChild(button);
    }
  }

  attack.baseWoundTotal = rendered.baseWound;
  attack.woundTotal = rendered.finalWound;
  attack.unitedAttackBonus = rendered.totalBonus;
  attack.unitedAttackContributions = contributions;

  await updateAttackProgress(message, {
    content: wrapper.innerHTML,
    "flags.world.dbuAttackData": attack,
    "flags.world.dbuUnitedAttackLocked": true,
    "flags.world.dbuUnitedAttackContributions": contributions,
    "flags.world.dbuActiveDuel": activeDuel
  });
}

// ============================================================
// GM — DEVOLVER COUNTER ACTION APÓS DUEL ESCAPE
// ============================================================

async function dbuGMRefundDuelCounter({
  defenderId,
  duelId,
  userId = null
}) {
  if (!game.user.isGM) return;

  const defender = game.actors.get(defenderId);
  if (!defender) return;

  const context = dbuGetDuelContext(defender, duelId);
  if (!context) return;

  if (userId) {
    const requester = game.users.get(userId);
    const attacker = game.actors.get(context.attackerId);

    const allowed = !!requester && (
      requester.isGM
      || attacker?.testUserPermission(requester, "OWNER")
    );

    if (!allowed) {
      console.warn(
        "DBU | Socket recusado: refund de Duel sem permissão.",
        { defenderId, duelId, userId }
      );
      return;
    }
  }

  await dbuRefundDuelCounter(
    defender,
    context
  );
}

// ============================================================
// SOCKET
// ============================================================

const dbuSocketHandler = async data => {
  if (!data) return;
  const peer = data.messageId && playerHost(game.messages.get(data.messageId));
  if (peer ? (game.user.isGM || peer !== game.user.id) : !dbuIsPrimaryGM()) return;

  try {
    if (data.type === "dbuUpdateDefenseCard") {
      await dbuQueueDefenseCard(data);
      return;
    }

    if (data.type === "dbuRefundDuelCounter") {
      await dbuGMRefundDuelCounter(data);
      return;
    }

    if (data.type === "dbuRefreshUnitedAttack") {
      await dbuGMRefreshUnitedAttackCard(data);
      return;
    }

    if (data.type === "dbuSetUnitedAttackLock") {
      await dbuGMSetUnitedAttackLock(data);
      return;
    }

    if (data.type === "dbuSetActiveDuel") {
      await dbuGMSetActiveDuelOnAttack(data);
      return;
    }
  } catch (error) {
    console.error(
      "DBU | Socket:",
      error
    );
  }
};

globalThis.DBU_BOOTSTRAP.socketHandler = listenRequests("defense", (packet, sender) => {
  if (packet.type === "rollDefense") {
    if (!dbuIsPrimaryGM()) return;
    return resolveDefenseRequest(packet, sender, {
      getState: dbuGetDefenseState, resolve: dbuResolveDefense, publish: dbuUpdateTargetStatus
    });
  }
  if (packet.type === "dbuUpdateDefenseCard" && game.messages.get(packet.messageId)?.getFlag("world", "dbuGMDefense")) return;
  if (packet.type === "dbuRefreshUnitedAttack" && !packet.supporterId) return;
  if (["dbuSetUnitedAttackLock", "dbuSetActiveDuel"].includes(packet.type)) {
    const attack = game.messages.get(packet.messageId)?.getFlag("world", "dbuAttackData");
    const key = packet.type === "dbuSetUnitedAttackLock" ? packet.defenderId : packet.primaryDefenderId;
    if (!attack || !key || !dbuCombatProgress(attack, {}).ids.includes(key)) return;
  }
  return dbuSocketHandler({ ...packet, userId: sender.id });
});

// ============================================================
// v6.7 — BLOQUEAR REVEAL NATIVO ATÉ TODAS AS DEFESAS
// ============================================================

function dbuSecretCombatFromNativeMessage(message) {
  const defenseMessageId = message?.getFlag("world", "dbuAutomationDefenseMessageId");
  if (!defenseMessageId) return null;

  const defenseMessage = game.messages.get(defenseMessageId);
  if (!defenseMessage) return null;

  const attack = defenseMessage.getFlag("world", "dbuAttackData") || {};
  const states = defenseMessage.getFlag("world", "dbuDefenseStates") || {};
  const progress = dbuCombatProgress(attack, states);

  return {
    defenseMessage,
    revealed: !!defenseMessage.getFlag("world", "dbuCombatRevealed"),
    progress
  };
}

const dbuSecretRevealHandler = event => {
  const button = event.target.closest?.("[data-dbu-reveal]");
  if (!button) return;

  const messageElement = button.closest?.("[data-message-id]");
  const messageId = messageElement?.dataset?.messageId;
  const message = messageId ? game.messages.get(messageId) : null;
  if (!message) return;

  const secret = dbuSecretCombatFromNativeMessage(message);
  if (!secret || secret.revealed || secret.progress.allSelected) return;

  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();

  ui.notifications.warn(
    `Ataque oculto: aguardando defesas (${secret.progress.selected}/${secret.progress.total}).`
  );
};

document.addEventListener("click", dbuSecretRevealHandler, true);
globalThis.DBU_BOOTSTRAP.secretRevealHandler = dbuSecretRevealHandler;

const secretRevealHookId = onAutomationChatRender((message, html) => {
  try {
    const root = html instanceof HTMLElement ? html : (html?.[0] || html);
    restoreRevealedCard(message, root);
    const secret = dbuSecretCombatFromNativeMessage(message);
    if (!secret || secret.revealed) return;
    const button = root?.querySelector?.("[data-dbu-reveal]");
    if (!button) return;

    if (!secret.progress.allSelected) {
      button.disabled = true;
      button.innerHTML = `<i class="fas fa-lock"></i> Aguardando defesas ${secret.progress.selected}/${secret.progress.total}`;
      button.title = "O resultado será revelado automaticamente quando todos os alvos registrarem suas defesas.";
    }
  } catch (error) {
    console.error("DBU | Secret Reveal render:", error);
  }
});

globalThis.DBU_BOOTSTRAP.secretRevealHookId = secretRevealHookId;

// ============================================================
// FINALIZAR DEFESA
// ============================================================

// A non-GM coordinator cannot modify the defender's sheet or run the
// defender's macros. Finish only choices made on this client, once revealed.
const ownChoices = new WeakMap();
Hooks.on("updateChatMessage", async (message, changes, options, senderId) => {
  const choices = ownChoices.get(message);
  if (!choices || playerHost(message) !== senderId || !message.getFlag("world", "dbuCombatRevealed")) return;
  const states = message.getFlag("world", "dbuDefenseStates");
  for (const [key, choice] of choices) {
    const outcome = states?.[key]?.hiddenOutcome;
    if (!outcome || choice.type !== outcome.defenseType || choice.total !== outcome.total) continue;
    choices.delete(key);
    if (!choice.defender.isOwner) continue;
    if (outcome.defenseType === "dodge" && outcome.success) {
      await gainAdaptationOnCombatEvent093(choice.defender, "dodge");
    }
    await dbuRunDefenseVisual?.(choice.defender, choice.type, outcome);
  }
});

async function dbuUpdateTargetStatus(
  message,
  defender,
  status,
  text,
  details = null
) {
  const hiddenOutcome = details?.hiddenOutcome
    ? foundry.utils.deepClone(details.hiddenOutcome)
    : null;
  const defenseType = String(
    details?.selectedDefenseType
    || hiddenOutcome?.defenseType
    || ""
  );
  const defenseName = String(
    details?.selectedDefenseName
    || hiddenOutcome?.name
    || dbuDefenseChoiceLabel(defenseType)
  );

  const targetKey = details?.targetKey || participantKeyForAttack(defender, message.getFlag("world", "dbuAttackData"));
  if (!targetKey) throw new Error("DBU: token de defesa não corresponde aos alvos do ataque.");
  if (playerHost(message) && defender.isOwner && hiddenOutcome) {
    const choices = ownChoices.get(message) ?? new Map();
    choices.set(targetKey, { defender, type: defenseType, total: hiddenOutcome.total });
    ownChoices.set(message, choices);
    authorizeImpact(message, targetKey, "defense", targetKey);
  }
  await dbuSetDefenseState(
    defender,
    message.id,
    {
      resolved: true,
      pending: false,
      status,
      text,
      defenseType,
      defenseName,
      hiddenOutcome,
      resolvedBy: game.user.id,
      resolvedAt: Date.now()
    }
  );

  if (message.getFlag("world", "dbuAttackData")?.localAttack) return;
  const payload = {
    type: "dbuUpdateDefenseCard",
    messageId: message.id,
    defenderId: targetKey,
    status,
    text,
    defenseType,
    defenseName,
    hiddenOutcome,
    userId: game.user.id
  };

  if (coordinatesCard(message)) {
    await dbuQueueDefenseCard(payload);
  } else {
    await sendRequest("defense", payload, playerHost(message));
  }
}

// ============================================================
// v6.10 — FALLBACK DE SINCRONIZAÇÃO DA DEFESA VIA ACTOR
// ============================================================
//
// O player é dono do próprio Actor e consegue salvar dbuDefenseStates mesmo
// quando não tem permissão para editar a ChatMessage do atacante. O socket é
// a via principal; este hook no GM observa a flag do Actor e sincroniza a
// carta como fallback, evitando que o combate fique preso aguardando uma
// defesa que já foi escolhida.
// ============================================================

const defenseActorSyncHookId = Hooks.on(
  "updateActor",
  async (actor, changes, options, senderId) => {
    if (!senderId || (game.user.isGM && !dbuIsPrimaryGM())) return;

    const touched =
      foundry.utils.hasProperty(changes, "flags.world.dbuDefenseStates")
      || Object.keys(changes || {}).some(key =>
        String(key).startsWith("flags.world.dbuDefenseStates")
      );

    if (!touched) return;

    const actorStates = dbuGetDefenseStates(actor);

    for (const [messageId, state] of Object.entries(actorStates || {})) {
      if (!state?.resolved) continue;

      // Se foi o próprio GM que resolveu, a rota direta já atualiza a carta.
      if (state.resolvedBy === game.user.id) continue;

      const message = game.messages.get(messageId);
      if (!message) continue;

      if (!coordinatesCard(message) || message.getFlag("world", "dbuGMDefense") || message.getFlag("world", "dbuAttackData")?.localAttack) continue;
      const attack = message.getFlag("world", "dbuAttackData");
      const targetKey = attack ? participantKeyForAttack(actor, attack) : null;
      if (!targetKey) continue;

      const messageStates = message.getFlag("world", "dbuDefenseStates") || {};
      if (messageStates?.[targetKey]?.resolved) continue;

      try {
        await dbuQueueDefenseCard({
          messageId,
          defenderId: targetKey,
          status: state.status || "selected",
          text: state.text || `${state.defenseName || "Defesa"} selecionada`,
          defenseType: state.defenseType || "",
          defenseName: state.defenseName || "",
          hiddenOutcome: state.hiddenOutcome || null,
          userId: senderId
        });

        console.log(
          `DBU | Defesa sincronizada via Actor fallback: ${actor.name}`
        );
      } catch (error) {
        console.error(
          "DBU | Falha sincronizando defesa via Actor:",
          error
        );
      }
    }
  }
);

globalThis.DBU_BOOTSTRAP.defenseActorSyncHookId =
  defenseActorSyncHookId;

// ============================================================
// v7.0 — DEFESA PELO PAINEL (MESMO CORE DA CARTA)
// ============================================================

async function dbuDefendFromPanel(messageId, defenderId, defenseType) {
  const message = game.messages.get(String(messageId || ""));
  const defender = typeof defenderId === "object" ? defenderId : resolveParticipant(String(defenderId || ""), message?.getFlag("world", "dbuAttackData"));
  const type = String(defenseType || "");
  if (!message || !defender || !type) {
    return ui.notifications.error("DBU Painel: dados da defesa incompletos.");
  }
  if (!game.user.isGM && !defender.isOwner) {
    return ui.notifications.warn(`Você não controla ${defender.name}.`);
  }

  const attack = message.getFlag("world", "dbuAttackData");
  const targetKey = participantKeyForAttack(defender, attack);
  if (!attack || !targetKey || !dbuCombatTargetIds(attack).includes(targetKey)) {
    return ui.notifications.warn(`${defender.name} não é alvo deste ataque.`);
  }

  if (defenseNeedsGM(message)) {
    return ui.notifications.warn("Aguarde a reconexão de quem coordena este ataque para defender.");
  }
  await dbuRequestUnitedAttackLock(message, defender, true);
  const lockKey = `${message.id}:${targetKey}`;
  if (globalThis.DBU_DEFENSE_LOCKS.has(lockKey)) {
    return ui.notifications.warn(`${defender.name} já está resolvendo esta defesa.`);
  }
  globalThis.DBU_DEFENSE_LOCKS.add(lockKey);

  if (message.getFlag("world", "dbuDefenseStates")?.[targetKey]?.resolved) {
    globalThis.DBU_DEFENSE_LOCKS.delete(lockKey);
    return ui.notifications.warn(`${defender.name} já resolveu esta defesa.`);
  }
  let currentState = dbuGetDefenseState(defender, message.id);
  if (currentState?.resolved) {
    globalThis.DBU_DEFENSE_LOCKS.delete(lockKey);
    return ui.notifications.warn(`${defender.name} já resolveu esta defesa.`);
  }
  if (currentState?.pending) {
    const age = Date.now() - Number(currentState.lockedAt || 0);
    if (age < DBU_PENDING_TIMEOUT) {
      globalThis.DBU_DEFENSE_LOCKS.delete(lockKey);
      return ui.notifications.warn(`${defender.name} já está resolvendo esta defesa.`);
    }
    await dbuClearDefensePending(defender, message.id);
  }

  const lockToken = `${game.user.id}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  try {
    await dbuSetDefenseState(defender, message.id, {
      resolved:false, pending:true, defenseType:type,
      lockedBy:game.user.id, lockToken, lockedAt:Date.now()
    });
    await dbuSleep(50);
    currentState = dbuGetDefenseState(defender, message.id);
    if (currentState?.lockToken !== lockToken) {
      globalThis.DBU_DEFENSE_LOCKS.delete(lockKey);
      return ui.notifications.warn(`${defender.name} já está sendo defendido por outro usuário.`);
    }

    const result = await dbuResolveDefense(defender, attack, type, { message, targetKey, deferReveal:true });
    if (result?.delegated) {
      globalThis.DBU_DEFENSE_LOCKS.delete(lockKey);
      return result;
    }
    if (result?.cancelled) {
      await dbuClearDefensePending(defender, message.id);
      await dbuRequestUnitedAttackLock(message, defender, false, {safeUnlock:true});
      globalThis.DBU_DEFENSE_LOCKS.delete(lockKey);
      return null;
    }

    const selectedDefenseName = String(result?.hiddenOutcome?.name || dbuDefenseChoiceLabel(type));
    await dbuUpdateTargetStatus(message, defender, result.status, result.text, {
      ...result,
      selectedDefenseType:type,
      selectedDefenseName,
      targetKey
    });
    globalThis.DBU_DEFENSE_LOCKS.delete(lockKey);
    return result;
  } catch (error) {
    console.error("DBU | Defesa pelo painel:", error);
    try {
      await dbuClearDefensePending(defender, message.id);
      await dbuRequestUnitedAttackLock(message, defender, false, {safeUnlock:true});
    } catch {}
    globalThis.DBU_DEFENSE_LOCKS.delete(lockKey);
    ui.notifications.error(error?.message || "Erro resolvendo defesa pelo painel.");
    return null;
  }
}

  return {
    dbuIsPrimaryGM,
    dbuCombatProgress,
    dbuDefenseChoiceLabel,
    dbuWaitingTargetHTML,
    dbuGMRefreshUnitedAttackCard,
    dbuRequestUnitedAttackLock,
    dbuGMSetActiveDuelOnAttack,
    dbuGMRefundDuelCounter,
    dbuUpdateTargetStatus,
    dbuDefendFromPanel
  };
}
