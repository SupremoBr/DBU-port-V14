import { luckyRoll } from "../core/lucky-roll.js";
import { finishDefense } from "../core/private-rolls.js";
import { blockShields093, applyShieldImpact093 } from "../../../helpers/weapon-state.mjs";
import { monsterOptions, defenseCritical } from '../../../rules/character-options-v093.mjs';
import { playerHost } from "../core/combat-coordinator.js";
import { createLocalRollCard, sendLocalRoll } from "../../../helpers/roll-origin.mjs";
import { roundUses } from "../standard-actions/context.js";
import { standardActionBudget } from "../action-economy.js";
import { undoRecovery093 } from "../../../rules/priority-maneuvers-v093.mjs";
import { adaptationDamage093, adaptationGain093, adaptationView093, blueprintUsePath093, combatBlueprint093, spendAdaptation093 } from "../../../rules/bio-android-v093.mjs";
import { roundKey } from "../../../rules/racial-resources-v093.mjs";
import { prepareAttackFollowUp, recordAttackFollowUp } from "./attack-follow-up.js";
import { racialPassiveBonuses093 } from "../../../rules/racial-passives-v093.mjs";
import { rollBreakdown as defenseRollBreakdown, rollBreakdownHTML } from "../../../helpers/roll-breakdown.mjs";
export { defenseRollBreakdown };

export async function gainAdaptationOnCombatEvent093(actor, trigger) {
  const changes = adaptationGain093(actor, trigger, roundKey(actor, globalThis.game?.combat));
  if (Object.keys(changes).length) await spendAdaptation093(actor, 0, changes);
}
import { weatherBotchThreshold } from "../../../rules/region-environment-v093.mjs";
import { sceneCombat } from "../core/token-identity.js";
import { rememberDefense, requestDefense } from "./gm-defense.js";
import { submittedDefense, defenseAdjustments, promptDefenseAdjustments } from "./defense-adjustments.js";
import { duelistParryBonus093, parryingArmorBonus093 } from "../../../helpers/weapon-state.mjs";
import { punchingSizeLead093 } from "../../../rules/size-v093.mjs";
import { resolveParticipant } from "../core/token-identity.js";
import { ragingBotch } from "../../../rules/states-v093.mjs";
import { defendKiCost093 } from "../../../rules/defenses-v093.mjs";
import { uses093 } from "../../../rules/v093.mjs";
import { validateActionUse } from "../action-economy.js";
import { SYSTEM_ID as MODULE_ID, readAutomationFlag } from "../../package.mjs";
// DBU Automation — rolagens, resolução e dano de defesa
import { prepareTerrainShield, resolveTerrainShield } from "../maneuvers.js";



export async function grantAttackHit(attack, defender, inflicted) {
  const attacker = resolveParticipant(attack.attackerRef?.key || attack.attackerId, attack);
  if (inflicted && attacker && (attacker.isOwner || globalThis.game?.user?.isGM)) {
    if (attacker !== defender) await gainAdaptationOnCombatEvent093(attacker, "damage");
    if (attack.drainingAttack) {
      const life = attacker.system.lifePoints;
      const ki = attacker.system.kiPool;
      await attacker.update({
        "system.lifePoints.value": Math.min(life.max, life.value + inflicted),
        "system.kiPool.value": Math.min(ki.max, ki.value + Math.ceil(inflicted / 2))
      });
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor: attacker }),
        content: `<div class="dbu-attack-roll"><div class="dbu-card-body">Draining Attack · Recuperação de até ${inflicted} LP e ${Math.ceil(inflicted / 2)} Ki.</div></div>`
      });
    }
  }

}

export function createDefenseCore(deps = {}) {
  const {
    dbuEsc, dbuPrepareSheet, dbuGetDefenseGif, dbuDefenseGifHTML,
    dbuRunDefenseVisual, dbuInitiateDuelClash, dbuPayKiAndCapacity,
    dbuRecordDefend
  } = deps;

async function dbuCritRoll(actor, sheet, kind) {
  if (
    typeof sheet._critExtraFormula !== "function"
  ) {
    return null;
  }

  const tier = Number(
    actor.system.tier || 1
  );

  let formula = null;

  try {
    formula = sheet._critExtraFormula(tier, kind);
  } catch {
    try {
      formula = sheet._critExtraFormula();
    } catch {
      formula = null;
    }
  }

  if (!formula) return null;

  const roll = new Roll(formula);
  await roll.evaluate();

  return roll;
}

// ============================================================
// DODGE
// ============================================================

async function dbuRollDodge(defender, { silent = false, bonus = 0, ignoreDiminishing = false, doubleDiminishing = false, combat, round = roundKey(defender, combat ?? globalThis.game?.combat), slashingId, luckyRequest } = {}) {
  const sheet = await dbuPrepareSheet(defender);

  const td = sheet._trackerDodge || {
    formula: "1d10",
    ct: 10
  };

  const baseTier = Number(
    defender.system.baseTier ||
    defender.system.tier ||
    1
  );

  const currentCount = Number(
    defender.system.combatTabState
      ?.roundDodgeCount || 0
  );

  const pending = defender.system.combatTabState?.slashingDeclarations || [];
  const prepaid = slashingId && currentCount > 0 && pending.includes(slashingId);
  const dodgeNum = currentCount + (prepaid ? 0 : 1);
  const stacks = slashingId ? dodgeNum : dodgeNum - 1;
  const perStack = Math.ceil(baseTier / 2);
  const penalty = ignoreDiminishing ? 0 : stacks * perStack * (doubleDiminishing ? 2 : 1);

  const modifier = bonus - penalty;
  const formula = modifier ? `(${td.formula})+(${modifier})` : String(td.formula);

  const roll = new Roll(formula);
  await roll.evaluate();

  await luckyRoll(defender, roll, "Dodge", combat, {request: luckyRequest});
  const rawNatural = Number(
    roll.dice?.[0]
      ?.results?.[0]
      ?.result || 0
  );

  const naturalBonus = Number(
    defender.system
      ._bestialDodgeNaturalBonus || 0
  );

  const natural = Math.min(
    10,
    rawNatural + naturalBonus
  );

  const kind = "dodge";
  const { critical, label, updates } = defenseCritical(defender.system, kind, natural, Number(td.ct || 10), round);

  const botch = rawNatural <= ragingBotch(defender.system);

  let critRoll = null;

  if (critical) {
    critRoll = await dbuCritRoll(defender, sheet, kind);
  }

  const total =
    Number(roll.total || 0)
    + (natural - rawNatural)
    + Number(critRoll?.total || 0)
    - (botch ? 2 * baseTier : 0);

  await defender.update({
    ...updates,
    "system.combatTabState.roundDodgeCount":
      dodgeNum,

    ...(prepaid ? { "system.combatTabState.slashingDeclarations": pending.filter(id => id !== slashingId) } : {}),
    "system.tracking.diminishingDefense": stacks
  });

  if (!silent) await sendLocalRoll(roll, {
    speaker: ChatMessage.getSpeaker({
      actor: defender
    }),

    flavor: `
      <div class="dbu-attack-roll dbu-dodge-card">
        <h3 class="dbu-attack-title">
          <span class="dbu-card-title-text">
            ${dbuEsc(defender.name)} — Dodge
          </span>
          <span class="dbu-action-count">
            DGE ${dodgeNum}
          </span>
        </h3>

        <div class="dbu-card-body">
          <div class="dbu-roll-row">
            <span class="dbu-roll-label">Dodge</span>

            <span class="dbu-roll-main">
              <code class="dbu-roll-formula">
                ${dbuEsc(formula)}
              </code>

              <span class="dbu-roll-sub">
                Nat ${natural} · CT ${td.ct}+${label}
              </span>
              ${rollBreakdownHTML([roll, critRoll], total)}
            </span>

            <span class="dbu-roll-total">
              ${total}
            </span>
          </div>
        </div>
      </div>
    `
  });

  return {
    total,
    label,
    localRoll: roll,
    rollData: [roll, critRoll].filter(Boolean).map(die => die.toJSON()),
    breakdown: defenseRollBreakdown([roll, critRoll].filter(Boolean), total),
    natural,
    critical,
    botch
  };
}

// ============================================================
// PARRY / POWER FLARE
// ============================================================

async function dbuRollDefend(
  defender,
  type,
  attack,
  wager = 0,
  { silent = false, bonus = 0, shield, luckyRequest } = {}
) {
  const sheet = await dbuPrepareSheet(defender);

  const tier = Number(
    defender.system.tier || 1
  );

  const baseTier = Number(
    defender.system.baseTier || tier
  );

  const isParry = type === "parry";

  let strikeCT = 10;
  let woundCT = 10;

  if (
    typeof sheet._calcCombatCTs === "function"
  ) {
    const calculated = sheet._calcCombatCTs(
      defender.system
    );

    strikeCT = Number(
      calculated?.strikeCT || 10
    );

    woundCT = Number(
      calculated?.woundCT || 10
    );
  }

  const isStrike = isParry || !!shield;
  let shieldStrike;
  if (shield) {
    const preview = {};
    sheet._prepareAttackRefData(preview, {...defender.system, attackRefs:[
      { name: shield.name, foundation: "Physical", profile: "Simple", weaponEquipped: shield.id }
    ]});
    shieldStrike = preview.attackRefs[0];
  }
  const rollCT = shieldStrike?.strikeCT ?? (isStrike ? strikeCT : woundCT);

  const penaltyRanks = isParry
    ? Math.max(
        0,
        Number(attack.energyCharges || 0)
      )
      + Math.max(
        0,
        Number(attack.powerShot || 0)
      )
    : 0;

  const penalty = penaltyRanks * (uses093(defender.system) ? baseTier : tier);

  const baseFormula = isParry
    ? (
        sheet._trackerDefend
          ?.strikeFormula ||
        "1d10"
      )
    : (
        sheet._trackerDefend
          ?.woundFormula ||
        "1d10"
      );

  let formula = String(shieldStrike?.strikeFormula || baseFormula);

  if (penalty > 0) {
    formula = `(${formula})-${penalty}`;
  }

  if (!isParry && wager > 0) {
    formula = `(${formula})+${wager}`;
  }

  const cyberParry = Number(
    defender.system._cyberParryStrike
    ?? defender.system._cyberParryStrikeBonus
    ?? 0
  );

  const fierceCounter = Number(
    defender.system.aptitudes
      ?.fierceCounterStrike
    ?? defender.system.aptitudes
      ?.fierceCounterStrikeBonus
    ?? 0
  );

  const parryBonus = isParry
    ? cyberParry + fierceCounter + duelistParryBonus093(defender) + parryingArmorBonus093(defender) + (defender.system.aspectEffects?.mindfulParryBonus || 0)
    : 0;

  if (parryBonus) {
    formula = `(${formula})+${parryBonus}`;
  }

  if (bonus) formula = `(${formula})+(${bonus})`;

  const counterNum = await dbuRecordDefend(
    defender,
    type,
    {
      penaltyRanks,
      wager,
      incomingEC: attack.energyCharges
    }
  );

  const roll = new Roll(formula);
  await roll.evaluate();

  await luckyRoll(defender, roll, isStrike ? "Strike" : "Wound", sceneCombat(attack.attackerRef?.sceneId), {request: luckyRequest});
  const natural = Number(
    roll.dice?.[0]
      ?.results?.[0]
      ?.result || 0
  );

  const kind = isStrike ? "strike" : "wound";
  const round = roundKey(defender, sceneCombat(attack.attackerRef?.sceneId));
  const { critical, label, updates } = defenseCritical(defender.system, kind, natural, rollCT, round);
  const botch = natural <= (isStrike ? ragingBotch(defender.system) : weatherBotchThreshold(defender.system));

  let critRoll = null;

  if (critical) {
    critRoll = await dbuCritRoll(defender, sheet, kind);
  }

  const total =
    Number(roll.total || 0)
    + Number(critRoll?.total || 0)
    - (botch ? 2 * baseTier : 0);

  if (label) await defender.update(updates);
  const name = shield ? "Block" : isParry ? "Parry" : "Power Flare";

  if (!silent) await sendLocalRoll(roll, {
    speaker: ChatMessage.getSpeaker({
      actor: defender
    }),

    flavor: `
      <div class="dbu-attack-roll dbu-defend-card">
        <h3 class="dbu-attack-title">
          <span class="dbu-card-title-text">
            ${dbuEsc(defender.name)} — ${name}
          </span>

          <span class="dbu-action-count">
            CTR ${counterNum}
          </span>
        </h3>

        <div class="dbu-card-body">
          <div class="dbu-roll-row">
            <span class="dbu-roll-label">
              ${name}
            </span>

            <span class="dbu-roll-main">
              <code class="dbu-roll-formula">
                ${dbuEsc(formula)}
              </code>

              <span class="dbu-roll-sub">
                Nat ${natural} · CT ${rollCT}+${label}
              </span>
              ${rollBreakdownHTML([roll, critRoll], total)}
            </span>

            <span class="dbu-roll-total">
              ${total}
            </span>
          </div>
        </div>
      </div>
    `
  });

  return {
    total,
    label,
    localRoll: roll,
    rollData: [roll, critRoll].filter(Boolean).map(die => die.toJSON()),
    breakdown: defenseRollBreakdown([roll, critRoll].filter(Boolean), total),
    counterNum,
    penaltyRanks
  };
}

// ============================================================
// DAMAGE
// ============================================================

async function dbuApplyDamage(
  defender,
  attack,
  defense = "none",
  adjustments
) {
  if (defense === "block") {
    const damage = await applyShieldImpact093(defender, adjustments?.shieldId, attack.woundTotal);
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: defender }),
      content: `<div class="dbu-attack-roll"><b>Block</b> · Escudo recebe ${damage} de dano.</div>`
    });
    return;
  }
  const { soak, reduction: extraReduction, category: categoryOverride } = defenseAdjustments(adjustments);
  const sheet = defender.sheet;

  if (!sheet) {
    throw new Error(
      "Ficha do defensor não encontrada."
    );
  }

  const monster = monsterOptions(defender.system);
  const options = defender.system.racialOptionSelections?.monsterConfig;
  const vulnerability = monster.elemental && (monster.plant || options?.element === "Counter Elemental")
    && attack.profile && attack.profile === options?.vulnerability
    && attack.profile !== (monster.plant ? "Elemental (Plantlife)" : defender.system.talentSelections?.elementalAssault);
  const rawCategory = String(
    categoryOverride || attack.damageCategory
    || attack.damageCat
    || "standard"
  ).toLowerCase();

  let category = "standard";

  if (rawCategory.includes("direct")) {
    category = "direct";
  } else if (rawCategory.includes("lethal")) {
    category = "lethal";
  }

  if (vulnerability) category = category === "standard" ? "direct" : "lethal";
  if (
    typeof sheet._onApplyDamage !== "function"
  ) {
    throw new Error(
      "_onApplyDamage não encontrada."
    );
  }

  const adaptation = adaptationDamage093(defender.system, adjustments, category, roundKey(defender, sceneCombat(attack.attackerRef?.sceneId)));
  const reduction = extraReduction + adaptation.reduction;
  category = adaptation.category;
  const followUp = prepareAttackFollowUp(defender, attack);
  attack = followUp.attack;

  // Terrain Lift 0.9.2 — Shielding é automático quando o personagem é atingido.
  // A redução altera o Dice Score do Wound ANTES do cálculo nativo de Damage.
  const terrainShield = prepareTerrainShield(
    defender,
    Math.max(0, Number(attack.woundTotal || 0))
  );
  const woundForDamage = terrainShield
    ? terrainShield.reducedWound
    : Math.max(0, Number(attack.woundTotal || 0));
  const lifeBefore = Math.max(0, Number(defender.system.lifePoints?.value || 0));

  const spent = await spendAdaptation093(defender, adaptation.points, {
    ...adaptation.updates,
    "system.damageCalc.source": "wound",

    "system.damageCalc.woundRoll":
      woundForDamage,

    "system.damageCalc.category":
      category,

    "system.damageCalc.defense":
      defense,

    "system.damageCalc.incomingEC":
      Math.max(
        0,
        Number(attack.energyCharges || 0)
      ),

    "system.damageCalc.guardPaidViaCard":
      defense === "guard",

    "system.damageCalc.isRanged":
      String(attack.foundation || "")
        .toLowerCase() !== "physical"
  });

  if (!spent) throw new Error("Os Adaptation Points do defensor mudaram. Tente aplicar o dano novamente.");


  const attacker = resolveParticipant(attack.attackerRef?.key || attack.attackerId, attack);
  let sizeDamage = 0;
  if (punchingSizeLead093(attacker, defender, "down") >= 2) {
    const roll = await new Roll(`${Math.max(1, Number(attacker.system.tier) || 1)}d6`).evaluate();
    sizeDamage = roll.total;
    await sendLocalRoll(roll, { speaker: ChatMessage.getSpeaker({ actor: attacker }), flavor: "Punching Down" });
  }
  const damage = await sheet._onApplyDamage({
    preventDefault() {},
    stopPropagation() {},
    dbuSizeDamage: sizeDamage,
    dbuResistedElement: !!attack.profile && monster.bestial?.some(t => t.id === "bestial_elemental_adaptation" && t.option === attack.profile),
    dbuMinionDestroyer: attack.minionDestroyer,
    dbuDamageCalc: attack.profileRules093 || soak || reduction
      ? defender._calculateDamageCalc(defender.system, defender.system.tier, defender.system.baseTier,
        { ...attack, defenseDamageReduction: reduction }, soak)
      : undefined,
    dbuAttackingManeuver: true
  });

  // v1.8.0 — Throw / Collision. O DBU 0.9.2 adiciona ao Damage do
  // Throw a redução típica de LP de uma Collision com a Hardness do objeto.
  // Essa parcela acontece DEPOIS do cálculo normal de Wound/Soak e respeita
  // a aptidão nativa collisionDamageMultiplier (ex.: Android / Custom Species).
  const rawFlatDamage = Math.max(0, Math.trunc(Number(attack.flatDamageBonus || 0)));
  let appliedFlatDamage = 0;
  if (rawFlatDamage > 0) {
    const multRaw = Number(defender.system?.aptitudes?.collisionDamageMultiplier);
    const multiplier = Number.isFinite(multRaw) ? Math.max(0, multRaw) : 1;
    appliedFlatDamage = Math.max(0, Math.floor(rawFlatDamage * multiplier));
    if (appliedFlatDamage > 0) {
      const currentLife = Math.max(0, Number(defender.system.lifePoints?.value || 0));
      const afterCollision = Math.max(0, currentLife - appliedFlatDamage);
      const actualCollision = Math.max(0, currentLife - afterCollision);
      appliedFlatDamage = actualCollision;
      await defender.update({ "system.lifePoints.value": afterCollision }, { dbuHealthDamage: "effect" });
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor: defender }),
        content: `<div class="dbu-attack-roll"><div class="dbu-card-body"><div class="dbu-defend-guide"><b>${String(attack.flatDamageLabel || "Collision")}</b>: ${defender.name} perde <b>${actualCollision} LP</b>${multiplier !== 1 ? ` (multiplicador de Collision ×${multiplier})` : ""}.</div></div></div>`
      });
    }
  }

  const lifeAfter = Math.max(0, Number(defender.system.lifePoints?.value || 0));
  const inflicted = Math.max(0, lifeBefore - lifeAfter);
  const crossedThreshold = Object.values(defender.system.thresholds || {}).some(({ value }) =>
    Number(value) > 0 && lifeBefore > Number(value) && lifeAfter <= Number(value));
  if (!crossedThreshold) await gainAdaptationOnCombatEvent093(defender, "survive");
  if (!playerHost(globalThis.game?.messages?.get?.(attack.messageId))) {
    await grantAttackHit(attack, defender, inflicted);
  }

  await recordAttackFollowUp(defender, followUp, (damage || 0) + appliedFlatDamage);

  // O Terrain Shield precisa avaliar somente o Damage causado pelo Attacking
  // Maneuver/Collision. A perda posterior de LP recuperados pelo Combat Recovery
  // é uma consequência do Exploit e não deve destruir/desgastar a Feature.
  if (terrainShield) {
    const lifeAfterAttack = Math.max(0, Number(defender.system.lifePoints?.value || 0));
    const damageTaken = Math.max(0, lifeBefore - lifeAfterAttack);
    await resolveTerrainShield(defender, terrainShield, damageTaken);
  }

  // v1.8.5 TEST — Exploit provocado por Combat Recovery. Pela DBU 0.9.2,
  // se o personagem for atingido pelo Attacking Maneuver usado através desse
  // Exploit, perde os LP que recuperou com Combat Recovery neste Round.
  if (
    String(attack.attackMode || "") === "exploit"
    && inflicted > 0 && /Combat Recovery/i.test(attack.exploitSource || "")
    && String(attack.exploitRecoveryActorId || "") === String(defender.id)
  ) {
    const standardState = readAutomationFlag(defender, "standardManeuverState") || {};
    const recovery = standardState?.combatRecovery || null;
    if (recovery?.active && recovery.conditionRecovery && recovery.removed?.length && !recovery.exploitLpLost) {
      await defender.update({ ...undoRecovery093(defender.system, recovery.removed),
        [`flags.${MODULE_ID}.standardManeuverState.combatRecovery.exploitLpLost`]: true });
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({actor:defender}), content:"Exploit · Steadfast falhou. Condições restauradas." });
    }
    const recoveredLp = Math.max(0, Number(recovery?.recoveredLp || 0));
    if (recovery?.active && recoveredLp > 0 && !recovery?.exploitLpLost) {
      const beforeLoss = Math.max(0, Number(defender.system.lifePoints?.value || 0));
      const afterLoss = Math.max(0, beforeLoss - recoveredLp);
      const actualLoss = Math.max(0, beforeLoss - afterLoss);
      await defender.update({ "system.lifePoints.value": afterLoss });
      await defender.setFlag(MODULE_ID, "standardManeuverState.combatRecovery", {
        ...recovery,
        recoveredLp: 0,
        exploitLpLost: true,
        exploitLpLostAmount: actualLoss,
        exploitHitAt: Date.now(),
        exploitAttackMessageId: attack.messageId || null
      });
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor: defender }),
        content: `<div class="dbu-attack-roll"><div class="dbu-card-body"><div class="dbu-defend-guide"><b>Combat Recovery — Exploit:</b> ${dbuEsc(defender.name)} foi atingido pelo Basic Attack do Exploit e perde <b>${actualLoss} LP</b> recuperados pelo Combat Recovery deste Round.</div></div></div>`
      });
    }
  }
}

// ============================================================
// RESULTADO DA DEFESA + GIF PERSONALIZADO
// ============================================================

async function dbuDefenseResult(
  defender,
  defenseType,
  name,
  total,
  targetLabel,
  target,
  success,
  extra = "",
  rolls = [],
  breakdown = defenseRollBreakdown(rolls, total),
  localRoll = null,
  deferVisual = false
) {
  const defenseGif = dbuGetDefenseGif(
    defender,
    defenseType
  );

  const defenseGifHTML = dbuDefenseGifHTML(
    defenseGif,
    name
  );

  console.log(
    "DBU | Defense GIF",
    {
      actor: defender.name,
      defenseType,
      gif: defenseGif || "Nenhum"
    }
  );

  if (!deferVisual) await dbuRunDefenseVisual(defender, defenseType, {
    name, total, targetLabel, target, success, extra
  });

  // Revealed defenses may originate on another client. Never use stored rolls as proof.
  await createLocalRollCard(localRoll, {
    rolls,
    speaker: ChatMessage.getSpeaker({
      actor: defender
    }),

    content: `
      <div class="dbu-attack-roll dbu-defend-card">
        <h3 class="dbu-attack-title">
          <span class="dbu-card-title-text">
            ${dbuEsc(defender.name)} — ${dbuEsc(name)}
          </span>
        </h3>

        <div class="dbu-card-body">
          ${defenseGifHTML}

          ${
            total !== null
              ? `
                <div class="dbu-roll-row">
                  <span class="dbu-roll-label">
                    ${dbuEsc(name)}
                  </span>

                  <span class="dbu-roll-main">
                    vs ${dbuEsc(targetLabel)}
                  </span>

                  <span class="dbu-roll-total">
                    ${total} / ${target}
                  </span>
                </div>
              `
              : ""
          }

          ${
            extra
              ? `
                <div class="dbu-attack-meta">
                  <span class="dbu-meta-chip">
                    ${dbuEsc(extra)}
                  </span>
                </div>
              `
              : ""
          }

          ${breakdown ? `<div class="dbu-defend-guide dbu-roll-breakdown">${dbuEsc(breakdown)}</div>` : ""}

          <div class="dbu-attack-buffs">
            <strong>
              ${
                success
                  ? "✅ DEFESA BEM-SUCEDIDA"
                  : name === "Guard"
                    ? "🛡 GUARD"
                    : name === "Direct Hit"
                      ? "🎯 DIRECT HIT"
                      : "❌ DEFESA FALHOU"
              }
            </strong>
          </div>
        </div>
      </div>
    `
  });
}

// ============================================================
// RESOLVER DEFESA
// ============================================================

async function dbuResolveDefense(defender, attack, type, context = {}) {
  if (attack.localAttack) context = { ...context, deferReveal: false };
  const result = await rollDefense(defender, attack, type, context);
  if (!result) return { cancelled: true };
  if (result?.hiddenOutcome && context.message && context.targetKey && globalThis.game?.user?.isGM) {
    rememberDefense(context.message, context.targetKey, result.hiddenOutcome, result.localRoll);
  }
  if (result.localRoll) delete result.localRoll;
  if (attack.sealedRoll && result?.hiddenOutcome) {
    result.status = "waiting";
    result.text = "Defesa registrada.";
    delete result.hiddenOutcome.target;
    delete result.hiddenOutcome.success;
    delete result.hiddenOutcome.damageDefense;
  }
  return result;
}

async function rollDefense(
  defender,
  attack,
  defenseType,
  context = {}
) {
  if (!context.submitted && uses093(defender.system) && defender.getFlag?.("world","dbuEnergyChargeState")?.active
      && !roundUses(defender, "energyCancel") && standardActionBudget(defender).counter?.remaining > 0) {
    const { energyCharge } = await import("../energy-charge.js");
    await energyCharge({ actor:defender, token:defender.getActiveTokens?.()[0], energyCancel:true, attackTarget:true });
  }
  const deferReveal = !!context?.deferReveal;

  const strike = Number(
    attack.strikeTotal || 0
  );

  const wound = Number(
    attack.woundTotal || 0
  );

  if (uses093(defender.system) && !["dodge", "duelClash"].includes(defenseType)) {
    const check = validateActionUse(defender, { label: "Defend", effectiveType: "counter", actionCost: 1, isAttackTarget: true });
    if (!check.ok) return null;
  }

  // DUEL CLASH — v6.5
  if (defenseType === "duelClash") {
    if (!context.message) {
      throw new Error(
        "ChatMessage do ataque é necessária para iniciar o Duel Clash."
      );
    }

    return dbuInitiateDuelClash(
      defender,
      attack,
      context.message
    );
  }

  let maxWager;
  if (defenseType === "powerFlare") {
    const sheet = await dbuPrepareSheet(defender);
    const fallback = Math.floor(Number(defender.system.status?.maxCapacity || 0) / 5);
    maxWager = Math.max(0, Math.trunc(Number(sheet._trackerDefend?.maxFlareWager ?? fallback) || 0));
  }
  const labels = { dodge: "Dodge", parry: "Parry", powerFlare: "Power Flare",
    crossCounter: "Cross Counter", guard: "Guard", directHit: "Direct Hit", block: "Block" };
  if (!Object.hasOwn(labels, defenseType)) return { cancelled: true };
  const blueprintRound = roundKey(defender, sceneCombat(attack.attackerRef?.sceneId));
  const shields = defenseType === "block" ? blockShields093(defender) : [];
  if (defenseType === "block" && !shields.length) {
    ui.notifications.warn("Block exige um escudo equipado e em condições de uso.");
    return {cancelled:true};
  }
  const adjustments = context.submitted && game.user.isGM
    ? submittedDefense(context.submitted, defenseType, maxWager)
    : await promptDefenseAdjustments({
      title: `${defender.name} — ${labels[defenseType]}`, type: defenseType, maxWager,
      category: attack.damageCategory || attack.damageCat, adaptation: adaptationView093(defender.system)?.points,
      blueprint: combatBlueprint093(defender.system, blueprintRound), shields
    });
  if (!adjustments) return { cancelled: true };
  const { bonus: extraBonus, wager, adaptRoll = 0, adaptHit = 0, blueprintAgility, blueprintSurvivor, ...incomingDamage } = adjustments;
  if (adaptRoll + adaptHit > (adaptationView093(defender.system)?.points || 0)) {
    ui.notifications.warn("Adaptation Points insuficientes para a rolagem e a redução de dano escolhidas.");
    return { cancelled: true };
  }
  const blueprint = combatBlueprint093(defender.system, blueprintRound);
  if ((blueprintAgility && (defenseType !== "dodge" || adaptRoll < 2 || blueprint !== "Genetic Agility"))
      || (blueprintSurvivor && (adaptHit < 2 || blueprint !== "Genetic Survivor"))) {
    ui.notifications.warn("Combat Blueprint exige 2 ou mais Adaptation Points no uso escolhido e está limitado a um uso por rodada.");
    return { cancelled: true };
  }
  if (deferReveal && context.message?.getFlag?.("world", "dbuGMDefense") && !game.user.isGM) {
    return requestDefense(context.message, context.targetKey, defenseType, adjustments);
  }
  const commitAdaptationRoll = () => !adaptRoll || spendAdaptation093(defender, adaptRoll, blueprintAgility ? {
    [blueprintUsePath093]: blueprintRound
  } : {});
  if (adaptHit) incomingDamage.adaptHit = adaptHit;
  if (blueprintSurvivor) incomingDamage.blueprintSurvivor = true;
  const bonus = extraBonus + adaptRoll * (defender.system.tier || 1);
  const fighter = defender.system.rules093State?.fighter;
  const instinct = fighter?.mode === "dodge" && fighter.target === attack.attackerRef?.key &&
    defender.system.racialTraits?.includes("r093_earthlings_experienced_fighter");
  if (instinct && defenseType !== "dodge") await defender.update({ "system.rules093State.fighter.mode": "" });
  const exploitDefense = attack.attackMode === "exploit"
    ? racialPassiveBonuses093(defender.system, defender.system.tier || 1, defender.system.baseTier || 1).exploitDefense || 0 : 0;

  // DODGE
  if (defenseType === "dodge") {
    const roll = await dbuRollDodge(defender, { silent: deferReveal, round: blueprintRound,
      combat: sceneCombat(attack.attackerRef?.sceneId), luckyRequest: context.luckyRequest,
      slashingId: attack.profileRules093 && (attack.profile === "Elemental (Wind)" || attack.weaponCategory === "slashing")
        ? attack.originalAttackMessageId || attack.messageId : undefined,
      doubleDiminishing: attack.fighter === "strike", bonus: (instinct ? 2 * defender.system.tier : 0) + bonus + exploitDefense + (attack.attackMode === "exploit" && attack.exploitSource === "Rapid Movement" ? defender.system.tier : 0), ignoreDiminishing: blueprintAgility || instinct });
    if (!await commitAdaptationRoll()) return { cancelled: true };
    if (instinct) await defender.update({ "system.rules093State.fighter.mode": "" });
    const success = roll.total >= strike;

    if (!deferReveal) {
      if (success) await gainAdaptationOnCombatEvent093(defender, "dodge");
      await dbuDefenseResult(
        defender,
        "dodge",
        "Dodge" + roll.label,
        roll.total,
        "Strike",
        strike,
        success,
        blueprintAgility ? "Combat Blueprint · Diminishing Defense ignorada" : "",
        [],
        roll.breakdown,
        roll.localRoll
      );

      if (!success) {
        await dbuApplyDamage(defender, attack, "none", incomingDamage);
      }
    }

    return {
      localRoll: deferReveal ? roll.localRoll : null,
      status: success ? "defended" : "hit",
      text: success
        ? `✅ Dodge — ${roll.total} vs ${strike}`
        : `❌ Dodge — ${roll.total} vs ${strike}`,
      hiddenOutcome: deferReveal ? {
        incomingDamage,
        defenseType: "dodge", rollData: roll.rollData, breakdown: roll.breakdown, name: "Dodge" + roll.label, total: roll.total,
        targetLabel: "Strike", target: strike, success,
        extra: blueprintAgility ? "Combat Blueprint · Diminishing Defense ignorada" : "",
        damageDefense: success ? null : "none"
      } : null
    };
  }

  // PARRY
  if (defenseType === "parry") {
    const roll = await dbuRollDefend(
      defender,
      "parry",
      attack,
      0,
      { silent: deferReveal, bonus, luckyRequest: context.luckyRequest }
    );

    if (!await commitAdaptationRoll()) return { cancelled: true };
    const success = roll.total >= strike;

    if (!deferReveal) {
      await dbuDefenseResult(
        defender,
        "parry",
        "Parry" + roll.label,
        roll.total,
        "Strike",
        strike,
        success,
        "",
        [],
        roll.breakdown,
        roll.localRoll
      );

      if (!success) {
        await dbuApplyDamage(defender, attack, "none", incomingDamage);
      }
    }

    return {
      localRoll: deferReveal ? roll.localRoll : null,
      status: success ? "defended" : "hit",
      text: success
        ? `✅ Parry — ${roll.total} vs ${strike}`
        : `❌ Parry — ${roll.total} vs ${strike}`,
      hiddenOutcome: deferReveal ? {
        incomingDamage,
        defenseType: "parry", rollData: roll.rollData, breakdown: roll.breakdown, name: "Parry" + roll.label, total: roll.total,
        targetLabel: "Strike", target: strike, success, extra: "",
        damageDefense: success ? null : "none"
      } : null
    };
  }

  if (defenseType === "block") {
    const shield = blockShields093(defender).find(item => item.id === adjustments.shieldId);
    if (!shield) return {cancelled:true};
    const roll = await dbuRollDefend(defender, "block", attack, 0, {silent:true, bonus, shield, luckyRequest: context.luckyRequest});
    if (!await commitAdaptationRoll()) return {cancelled:true};
    const outcome = finishDefense(attack, {
      defenseType: "block", name: "Block" + roll.label, total: roll.total, targetLabel: "Strike",
      breakdown: roll.breakdown, rollData: roll.rollData, incomingDamage: {...incomingDamage, shieldId: shield.id}
    }, true);
    if (!deferReveal) {
      await dbuDefenseResult(defender, "block", outcome.name, roll.total, "Strike", strike,
        outcome.success, outcome.extra, [], roll.breakdown, roll.localRoll);
      await dbuApplyDamage(defender, attack, outcome.damageDefense, outcome.incomingDamage);
    }
    return {localRoll:deferReveal ? roll.localRoll : null, status:outcome.success ? "defended" : "hit",
      text:`Block · ${roll.total} vs ${strike} · ${outcome.success ? "Escudo atingido" : "Impacto"}`,
      hiddenOutcome:deferReveal ? outcome : null};
  }

  // DIRECT HIT
  if (defenseType === "directHit") {
    await dbuRecordDefend(
      defender,
      "directHit",
      {
        incomingEC: attack.energyCharges
      }
    );

    if (!deferReveal) {
      await dbuDefenseResult(
        defender,
        "directHit",
        "Direct Hit",
        null,
        "Wound",
        wound,
        false,
        `Wound ${wound}`
      );

      await dbuApplyDamage(defender, attack, "directHit", incomingDamage);
    }

    return {
      status: "hit",
      text: `🎯 Direct Hit — Wound ${wound}`,
      hiddenOutcome: deferReveal ? {
        incomingDamage,
        defenseType: "directHit", name: "Direct Hit", total: null,
        targetLabel: "Wound", target: wound, success: false,
        extra: `Wound ${wound}`, damageDefense: "directHit"
      } : null
    };
  }

  // POWER FLARE
  if (defenseType === "powerFlare") {
    const tier = Number(
      defender.system.tier || 1
    );

    const cost = (uses093(defender.system) ? 0 : 2 * tier) + wager;

    const payment = await dbuPayKiAndCapacity(
      defender,
      cost,
      "Power Flare"
    );

    if (!payment.ok) {
      return {
        cancelled: true
      };
    }

    const roll = await dbuRollDefend(
      defender,
      "powerFlare",
      attack,
      wager,
      { silent: deferReveal, bonus, luckyRequest: context.luckyRequest }
    );

    if (!await commitAdaptationRoll()) return { cancelled: true };
    const success = uses093(defender.system) ? roll.total > wound : roll.total >= wound;

    if (!deferReveal) {
      await dbuDefenseResult(
        defender,
        "powerFlare",
        "Power Flare" + roll.label,
        roll.total,
        "Wound",
        wound,
        success,
        `Cost ${cost} KP / Capacity`,
        [],
        roll.breakdown,
        roll.localRoll
      );

      if (!success) {
        await dbuApplyDamage(defender, attack, "none", incomingDamage);
      }
    }

    return {
      localRoll: deferReveal ? roll.localRoll : null,
      status: success ? "defended" : "hit",
      text: success
        ? `✅ Power Flare — ${roll.total} vs ${wound}`
        : `❌ Power Flare — ${roll.total} vs ${wound}`,
      hiddenOutcome: deferReveal ? {
        incomingDamage,
        defenseType: "powerFlare", rollData: roll.rollData, breakdown: roll.breakdown, name: "Power Flare" + roll.label, total: roll.total,
        targetLabel: "Wound", target: wound, success,
        extra: `Cost ${cost} KP / Capacity`,
        damageDefense: success ? null : "none"
      } : null
    };
  }

  // CROSS COUNTER
  if (defenseType === "crossCounter") {
    const tier = Number(
      defender.system.tier || 1
    );

    const cost = uses093(defender.system) ? 0 : 2 * tier;

    const payment = await dbuPayKiAndCapacity(
      defender,
      cost,
      "Cross Counter"
    );

    if (!payment.ok) {
      return {
        cancelled: true
      };
    }

    await dbuRecordDefend(
      defender,
      "crossCounter",
      {
        incomingEC: attack.energyCharges
      }
    );

    const defenseValue = Number(
      defender.system.aptitudes?.defenseValue || 0
    );

    const halfDefense = Math.floor(
      (defenseValue + exploitDefense) / 2
    ) + bonus;

    const success = strike < halfDefense;

    if (!deferReveal) {
      await dbuDefenseResult(
        defender,
        "crossCounter",
        "Cross Counter",
        halfDefense,
        "Strike",
        strike,
        success,
        `Cost ${cost} KP / Capacity`
      );

      if (!success) {
        await dbuApplyDamage(defender, attack, "none", incomingDamage);
      }
    }

    return {
      status: success ? "defended" : "hit",
      text: success
        ? `✅ Cross Counter — ${halfDefense} vs ${strike}`
        : `❌ Cross Counter — ${halfDefense} vs ${strike}`,
      hiddenOutcome: deferReveal ? {
        incomingDamage,
        defenseType: "crossCounter", name: "Cross Counter", total: halfDefense,
        targetLabel: "Strike", target: strike, success,
        extra: `Cost ${cost} KP / Capacity`,
        damageDefense: success ? null : "none"
      } : null
    };
  }

  // GUARD
  if (defenseType === "guard") {
    await dbuPrepareSheet(defender);

    const tier = Number(
      defender.system.tier || 1
    );

    const ec = Math.min(
      4,
      Math.max(
        0,
        Number(attack.energyCharges || 0)
      )
    );

    let cost = uses093(defender.system) ? defendKiCost093(defender.system, 'guard', ec) : (8 + ec) * tier;

    if (!uses093(defender.system) &&
      defender._isConditionActive?.(
        defender.system,
        "guardDown"
      )
    ) {
      cost = Math.ceil(cost * 1.5);
    }

    const reduction = Number(
      defender.system.aptitudes
        ?.guardKPReduction || 0
    );

    if (!uses093(defender.system)) cost = Math.max(
      0,
      cost - reduction
    );

    const payment = await dbuPayKiAndCapacity(
      defender,
      cost,
      "Guard"
    );

    if (!payment.ok) {
      return {
        cancelled: true
      };
    }

    await dbuRecordDefend(
      defender,
      "guard",
      {
        incomingEC: attack.energyCharges
      }
    );

    if (!deferReveal) {
      await dbuDefenseResult(
        defender,
        "guard",
        "Guard",
        null,
        "Wound",
        wound,
        false,
        `Cost ${cost} KP / Capacity · EC ${ec}`
      );

      await dbuApplyDamage(defender, attack, "guard", incomingDamage);
    }

    return {
      status: "guard",
      text: `🛡 Guard — Wound ${wound} · Cost ${cost}`,
      hiddenOutcome: deferReveal ? {
        incomingDamage,
        defenseType: "guard", name: "Guard", total: null,
        targetLabel: "Wound", target: wound, success: false,
        extra: `Cost ${cost} KP / Capacity · EC ${ec}`,
        damageDefense: "guard"
      } : null
    };
  }

  throw new Error(
    `Defesa desconhecida: ${defenseType}`
  );
}

// ============================================================
// ESTADO DA DEFESA NO ACTOR
// ============================================================


  return {
    dbuCritRoll,
    dbuRollDodge,
    dbuRollDefend,
    dbuApplyDamage,
    dbuDefenseResult,
    dbuResolveDefense
  };
}
