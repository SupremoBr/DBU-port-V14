import { blockShields093 } from "../../../../helpers/weapon-state.mjs";
import { sealRoll } from "../../core/private-rolls.js";
import { magnitudeLabel } from "../../area-attack.js";
import { participantReference } from "../../core/token-identity.js";
import { dbuEsc, dbuSigned } from "./common.js";
import { dbuAttackGifHTML } from "./visuals.js";

export async function prepareDefenseCard({ actor, choice, targets, modifiers, costs, tracker, rolls, attackData, updatedReveal }) {
  const { chargeState, chargeReleaseActive, selection, source, adaptStrike, adaptWound } = choice;
  const { targetTokens, chosenShape, chosenMagnitude, areaMode, areaEnabled, areaResolution } = targets;
  const {
    originalDamageCategory, damageCategoryAdjusted, concentratedCharge, blueprintCharge, bonusCharges, draining
  } = modifiers;
  const { chaos } = costs;
  const { visual: visualMacroName, gif } = choice.selected;
  const attackGifHTML = dbuAttackGifHTML(gif);
  const { rollJournal, nativeMessage, messageId } = tracker;
  const {
    chosenDamageCategory, combination, actualAttackNum, dimDefaultStacks, dimUsedStacks, dimUsedPenalty,
    strikeBonus, woundBonus, defaultStrikeCT, defaultWoundCT, strikeCT, woundCT, strikeBotchThreshold,
    woundBotchThreshold
  } = rolls;
  const defenseStates = {};

  for (const targetToken of targetTokens) {
    const defender = targetToken.actor;
    if (!defender) continue;

    defenseStates[participantReference(defender, targetToken).key] = {
      resolved: false,
      pending: false,
      status: "waiting"
    };
  }

  // TARGET ROWS

  const targetRows = targetTokens
    .map(targetToken => {
      const defender = targetToken.actor;
      if (!defender) return "";

      const targetKey = participantReference(defender, targetToken).key;
      const safeId = String(targetKey).replace(/[^a-zA-Z0-9_-]/g, "");

      return `
      <!-- DBU-TARGET-START-${safeId} -->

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
          <span class="dbu-meta-chip dbu-auto-wait-chip">
            <i class="fas fa-hourglass-half"></i> Aguardando defesa
          </span>
        </div>

        <div class="dbu-attack-actions" style="display:flex;flex-wrap:wrap;gap:4px;">
          <button type="button" class="dbu-pay-btn" data-dbu-defense-v5="dodge" data-defender-id="${targetKey}">
            <i class="fas fa-running"></i> Dodge
          </button>

          <button type="button" class="dbu-pay-btn" data-dbu-defense-v5="parry" data-defender-id="${targetKey}">
            <i class="fas fa-shield-alt"></i> Parry
          </button>

          ${blockShields093(defender).length ? `<button type="button" class="dbu-pay-btn" data-dbu-defense-v5="block" data-defender-id="${targetKey}">
            <i class="fas fa-shield-alt"></i> Block
          </button>` : ""}
          <button type="button" class="dbu-pay-btn" data-dbu-defense-v5="directHit" data-defender-id="${targetKey}">
            <i class="fas fa-bullseye"></i> Direct Hit
          </button>

          <button type="button" class="dbu-pay-btn" data-dbu-defense-v5="powerFlare" data-defender-id="${targetKey}">
            <i class="fas fa-fire"></i> Power Flare
          </button>

          <button type="button" class="dbu-pay-btn" data-dbu-defense-v5="crossCounter" data-defender-id="${targetKey}">
            <i class="fas fa-fist-raised"></i> Cross Counter
          </button>

          <button type="button" class="dbu-pay-btn" data-dbu-defense-v5="guard" data-defender-id="${targetKey}">
            <i class="fas fa-shield-alt"></i> Guard
          </button>
        </div>
      </div>

      <!-- DBU-TARGET-END-${safeId} -->
    `;
    })
    .join("");

  // META / MODIFICADORES NA CARTA DE DEFESA

  const metaChips = [
    `${source.foundation || ""}${source.profile ? ` / ${source.profile}` : ""}`.trim(),
    chosenDamageCategory,
    (source.energyCharges || bonusCharges) ? `EC ${Number(source.energyCharges || 0) + bonusCharges}` : "",
    source.longRange ? (source.rangePenalty ? "Long Range · −" + source.rangePenalty + " Strike" : "Long Range · sem penalidade") : "",
    ...(selection.temporary || []).map(name => "Temporária · " + name + " +1"),
    selection.enhanced ? "Enhanced Fist · Power Shot +1" : "",
    selection.combination ? "Multiple Arms · +1 Strike" : "",
    source.advantages?.some(row => row.grantSource === "Favored Technique") ? "Favored Technique" : "",
    (source.weaponCategory === "slashing" || source.profile === "Elemental (Wind)") ? "Slashing · Diminishing Defense na declaração" : "",
    selection.revealed ? `Revealed · −${selection.revealed} stacks` : "",
    selection.explosiveCharge ? "Explosive Power · Energy Charge" : "",
    selection.amplifier ? "Signature Amplifier +1 EC" : "",
    choice.use?.technician ? "Technician" : "",
    selection.technicianIgnore ? "Desvantagens ignoradas" : "",
    selection.quickMaster ? "Quick to Master · " + (selection.quickMaster === "charge" ? "+1 EC" : selection.quickMaster) : "",
    selection.lastResort ? "Last Resort · técnica sem KP" : "",
    concentratedCharge ? "Concentrated Strike +1 EC" : "",
    blueprintCharge ? "Combat Blueprint +1 EC" : "",
    chaos.freeKi ? "Channeled Chaos · custo 0 KP" : "",
    chaos.extraDamage ? "Channeled Chaos · atributo de dano extra" : "",
    source.powerShot ? `Power Shot ${source.powerShot}` : "",
    areaEnabled ? `🎯 ${areaResolution?.areaData?.label || `${magnitudeLabel(chosenMagnitude)} ${chosenShape === "circle" ? "Sphere" : chosenShape === "cone" ? "Cone" : "Line"} AoE`} · ${areaMode === "auto" ? "AUTO" : areaMode === "auto-adjusted" ? "AUTO + AJUSTE" : "MANUAL"}` : "",
    selection.calledShot ? "Called Shot · " + dbuEsc(selection.calledLocation) : "",
    draining ? "Draining Attack" : "",
    adaptStrike || adaptWound ? `Adaptation · Strike ${adaptStrike} · Wound ${adaptWound}` : "",
    selection.chargingAssault ? "🏃 Charging Assault" : "",
    chargeState
      ? `⚡ Charge +${Number(chargeState.gatheredCharges || 0)} EC${chargeReleaseActive ? " · LIBERANDO" : ""}`
      : "",
    visualMacroName ? `Visual: ${visualMacroName}` : ""
  ]
    .filter(Boolean)
    .map(value => `<span class="dbu-meta-chip">${dbuEsc(value)}</span>`)
    .join("");

  const situationalChips = [];

  if (damageCategoryAdjusted) {
    situationalChips.push(
      `<span class="dbu-attack-buff">🎯 Categoria de dano ${dbuEsc(originalDamageCategory)} → ${dbuEsc(chosenDamageCategory)} · ajuste manual</span>`
    );
  }

  if (chargeState) {
    situationalChips.push(
      `<span class="dbu-attack-buff">⚡ Energy Charge: +${Number(chargeState.gatheredCharges || 0)} EC${chargeReleaseActive ? " · liberado" : ""}</span>`
    );
  }

  if (strikeBonus.raw) {
    situationalChips.push(
      `<span class="dbu-attack-buff" title="${dbuEsc(strikeBonus.translated)}">Strike Extra ${dbuEsc(strikeBonus.raw)} = ${dbuSigned(strikeBonus.total)}</span>`
    );
  }

  if (woundBonus.raw && !combination) {
    situationalChips.push(
      `<span class="dbu-attack-buff" title="${dbuEsc(woundBonus.translated)}">Wound Extra ${dbuEsc(woundBonus.raw)} = ${dbuSigned(woundBonus.total)}</span>`
    );
  }

  if (strikeCT !== defaultStrikeCT) {
    situationalChips.push(`<span class="dbu-attack-buff">Strike CT ${defaultStrikeCT}+ → ${strikeCT}+</span>`);
  }

  if (woundCT !== defaultWoundCT) {
    situationalChips.push(`<span class="dbu-attack-buff">Wound CT ${defaultWoundCT}+ → ${woundCT}+</span>`);
  }

  if (strikeBotchThreshold !== 1) {
    situationalChips.push(
      `<span class="dbu-attack-buff">Strike Botch ${strikeBotchThreshold === 0 ? "OFF" : `1-${strikeBotchThreshold}`}</span>`
    );
  }

  if (woundBotchThreshold !== 1) {
    situationalChips.push(
      `<span class="dbu-attack-buff">Wound Botch ${woundBotchThreshold === 0 ? "OFF" : `1-${woundBotchThreshold}`}</span>`
    );
  }

  if (dimUsedStacks !== dimDefaultStacks) {
    situationalChips.push(
      `<span class="dbu-attack-buff">Diminishing ${dimDefaultStacks}(bT) → ${dimUsedStacks}(bT)</span>`
    );
  }

  if (selection.chargingAssault) {
    situationalChips.push(
      `<span class="dbu-attack-buff">🏃 Charging Assault</span>`
    );
  }

  const situationalHTML = situationalChips.length
    ? `<div class="dbu-attack-buffs"><strong>Situational:</strong> ${situationalChips.join("")}</div>`
    : "";

  const publicAttack = await sealRoll(rollJournal, messageId, attackData, updatedReveal);
  return {
    _id: messageId,
    speaker: nativeMessage.speaker,

    flags: {

      world: {
        dbuUnifiedAttackCard: true,
        dbuAttackPaymentRef: attackData.attackerRef,
        dbuAttackData: publicAttack,
        dbuDefenseStates: defenseStates,
        dbuUnitedAttackLocked: false,
        dbuUnitedAttackContributions: [],
        dbuCombatSecretMode: true,
        dbuCombatRevealed: false,
        dbuCombatRevealInProgress: false
      }
    },

    content: `
    <div class="dbu-attack-roll dbu-defend-card" data-actor-id="${actor.id}">
      <h3 class="dbu-attack-title">
        <span class="dbu-card-title-text">
          ${dbuEsc(actor.name)} — ${dbuEsc(source.name)}
        </span>
        <span class="dbu-action-count">ATK ${actualAttackNum}</span>
      </h3>

      <div class="dbu-card-body">
        ${attackGifHTML}

        <div class="dbu-attack-meta">
          ${metaChips}
        </div>

        ${situationalHTML}

        ${
            dimUsedPenalty > 0
              ? `<div class="dbu-penalty-line"><i class="fas fa-angle-double-down"></i> Diminishing Offense −${dimUsedPenalty} Strike <span class="dbu-penalty-why">${dimUsedStacks}(bT) · ataque #${actualAttackNum}${dimUsedStacks !== dimDefaultStacks ? ` · padrão ${dimDefaultStacks}(bT)` : ""}</span></div>`
              : dimDefaultStacks !== dimUsedStacks
                ? `<div class="dbu-penalty-line"><i class="fas fa-shield-alt"></i> Diminishing Offense ignorado <span class="dbu-penalty-why">padrão ${dimDefaultStacks}(bT)</span></div>`
                : ""
          }

        <div data-dbu-secret-attack-results>
          <div class="dbu-roll-row">
            <span class="dbu-roll-label">Strike</span>
            <span class="dbu-roll-main">
              <code class="dbu-roll-formula">🔒 Resultado oculto</code>
              <span class="dbu-roll-sub">Revelado quando todos os alvos registrarem suas defesas.</span>
            </span>
            <span class="dbu-roll-total">?</span>
          </div>

          <div class="dbu-roll-row">
            <span class="dbu-roll-label">Wound</span>
            <span class="dbu-roll-main">
              <code class="dbu-roll-formula">🔒 Resultado oculto</code>
              <span class="dbu-roll-sub">United Attack pode entrar antes da primeira defesa.</span>
            </span>
            <span class="dbu-roll-total" data-dbu-wound-total>?</span>
          </div>
        </div>

        <div
          class="dbu-duel-united dbu-united-attack-panel"
          data-dbu-united-attack-panel
          style="margin-top:10px;"
        >
          <div class="dbu-duel-united-title">
            🤝 UNITED ATTACK
          </div>

          <div data-dbu-ua-list>
            <div class="dbu-duel-support-row">
              <span class="dbu-meta-chip">
                Nenhum aliado entrou ainda.
              </span>
            </div>
          </div>

          <div class="dbu-attack-actions" style="margin-top:6px;">
            <button
              type="button"
              class="dbu-pay-btn dbu-united-attack-join-custom"
              data-dbu-united-attack-v1
              data-attacker-id="${actor.id}"
              title="United Attack [1/Round]: um aliado ajuda este ataque antes da primeira defesa ser resolvida."
            >
              <i class="fas fa-hands-helping"></i>
              United Attack
            </button>
          </div>

          <div class="dbu-penalty-why" data-dbu-ua-status style="margin-top:4px;">
            Antes da primeira defesa: +½ FO/MA + Ki Wager ao Wound.
          </div>
        </div>

        <div class="dbu-attack-buffs">
          <strong>Escolha a defesa de cada alvo:</strong>
        </div>

        <div class="dbu-auto-defense-progress" data-dbu-secret-wait-status>
          <span><i class="fas fa-lock"></i> Resultados ocultos</span>
          <strong>0/${targetTokens.length} defesas registradas</strong>
        </div>

        ${targetRows}
      </div>
    </div>
  `
  };
}
