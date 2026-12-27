import { availableRevealed, explosiveCharge093 } from "../../../../rules/holding-back-effects-v093.mjs";
import { applyAttackRange, savedRange, temporaryAttack } from "./temporary.js";
import { CATALOGS_093 } from "../../../../rules/catalogs-v093.mjs";
import { attackKiWithBuffs } from "../../../../helpers/custom-buffs.mjs";
import { perfectKiControlTier093 } from "../../../../rules/transformation-aspects-v093.mjs";
import { profileAdvantages093 } from "../../../../rules/profiles-v093.mjs";
import { signatureTriggers093, signatureForUse093, grantChoices093, withFavorite093 } from "../../../../rules/techniques-v093.mjs";
import { offenseStacks, attackOptions } from '../../../../rules/character-options-v093.mjs';
import { adaptationView093, combatBlueprint093, hasUncannyMonster093 } from "../../../../rules/bio-android-v093.mjs";
import { roundKey } from "../../../../rules/racial-resources-v093.mjs";
import { homingRanks093 } from "../homing.js";
import { Dialog } from "../../../../helpers/foundry-compat.mjs";
import { ragingBotch } from "../../../../rules/states-v093.mjs";
import { uses093 } from "../../../../rules/v093.mjs";
import { getAreaSpec } from "../../area-attack.js";
import { dbuEsc, dbuClampInt, dbuNormalizeDamageCategory } from "./common.js";

export async function promptAttack(actor, context, targetTokens, options) {
  const { chargeState, chargeReleaseActive, sources, initialSourceIndex, selectHTML } = options;
  const baseTier = Number(actor.system.baseTier || 1);
  const expectedAttackNum = Number(actor.system.combatTabState?.roundAttackCount || 0) + 1;
  const expectedDimStacks = offenseStacks(actor.system, expectedAttackNum);

  // AREA OF EFFECT — DBU 0.9.2 (.ZIM)
  // O detector é apenas um auxílio. O jogador sempre pode marcar/desmarcar e
  // corrigir Tipo/Magnitude manualmente para Traits/Talents opcionais.
  const initialAreaSpec = getAreaSpec(sources[initialSourceIndex]?.source || {}, actor, targetTokens);
  const initialAreaEnabled = !!initialAreaSpec?.isAoE;
  const initialAreaShape = initialAreaSpec?.shape === "choose"
    ? "cone"
    : ["circle", "cone", "ray"].includes(initialAreaSpec?.shape)
      ? initialAreaSpec.shape
      : "circle";
  const initialAreaMagnitude = Math.max(0, Math.min(5, Number(initialAreaSpec?.magnitude ?? 1)));
  const initialAreaPosition = initialAreaSpec?.centeredOnAttacker ? "attacker" : "map";

  const areaMagnitudeOptions = [
    [0, "Minor — Sphere apenas"],
    [1, "Standard"],
    [2, "Large"],
    [3, "Huge"],
    [4, "Destructive"],
    [5, "Cataclysmic — especial / Battlefield"]
  ].map(([value, label]) => `<option value="${value}" ${Number(value) === initialAreaMagnitude ? "selected" : ""}>${label}</option>`).join("");

  const adaptation = adaptationView093(actor.system);
  const blueprintRound = roundKey(actor, game.combat);
  const blueprintAggressor = combatBlueprint093(actor.system, blueprintRound) === "Genetic Aggressor";
  const drainingAccess = hasUncannyMonster093(actor.system);
  const initialDamageCategory = dbuNormalizeDamageCategory(sources[initialSourceIndex]?.source?.damageCat);
  const damageCategoryOptions = ["Standard", "Direct", "Lethal"]
    .map(category => `<option value="${category}" ${category === initialDamageCategory ? "selected" : ""}>${category}</option>`)
    .join("");

  // DIÁLOGO DO ATAQUE

  const selection = await Dialog.wait({
    title: context?.dialogTitle || `${actor.name} — Ataque`,

    content: `
    <div class="dbu-attack-dialog-body">
      ${context?.attackMode === "exploit" ? `
        <div class="dbu-attack-buffs" style="margin-bottom:10px;padding:8px;border:1px solid rgba(255,180,0,.5);border-radius:6px;">
          <strong><i class="fas fa-bolt"></i> EXPLOIT — BASIC ATTACK OOS</strong><br>
          Alvo travado: <b>${dbuEsc(context?.target?.actor?.name || context?.targetToken?.actor?.name || "oponente que provocou o Exploit")}</b>.
          O uso da Counter Action é apenas registrado; o módulo não bloqueia por economia de Actions.
        </div>` : ""}
      ${context?.attackMode === "throw" ? `
        <div class="dbu-attack-buffs" style="margin-bottom:10px;padding:8px;border:1px solid rgba(0,210,255,.45);border-radius:6px;">
          <strong><i class="fas fa-people-carry"></i> THROW MANEUVER</strong><br>
          ${context?.throwFeatureLabel ? `Feature: <b>${dbuEsc(context.throwFeatureLabel)}</b>${context?.throwHardness ? ` · Hardness <b>${dbuEsc(context.throwHardness)}</b>` : ""}<br>` : ""}
          ${Number(context?.flatDamageBonus) > 0 ? `Collision após o Damage normal: <b>+${Math.max(0, Math.trunc(Number(context.flatDamageBonus)))} LP</b>.` : ""}
        </div>` : ""}
      ${
          chargeState
            ? `
            <div
              class="dbu-attack-buffs"
              style="margin-bottom:10px;padding:8px;border:1px solid rgba(255,215,0,.45);border-radius:6px;"
            >
              <strong>⚡ ENERGY CHARGE ATIVO</strong><br>
              Ataque declarado: <b>${dbuEsc(chargeState.attackName || chargeState.sourceKey)}</b><br>
              EC reunidos: <b>${Number(chargeState.gatheredCharges || 0)}</b>
              · Usos: <b>${Number(chargeState.maneuverUses || 0)}</b><br>
              ${
                  chargeReleaseActive
                    ? `<span class="dbu-attack-buff">✅ Liberando o ataque carregado</span>`
                    : `<span class="dbu-attack-buff">🔒 Somente o ataque carregado está disponível</span>`
                }
            </div>
          `
            : ""
        }

      <div class="form-group" style="margin-bottom:10px;">
        <label for="dbu-source"><b>Ataque</b></label>
        ${selectHTML}
      </div>

      ${drainingAccess ? `<label><input type="checkbox" id="dbu-draining-attack" ${context.drainingAttack ? "checked" : ""}>
        Draining Attack · 1 ação adicional · 2(T) Ki</label>` : ""}
      ${adaptation?.points ? `<div class="dbua-dialog-field">
        <label for="dbu-adapt-strike">Adaptation em Strike (${adaptation.points} disponíveis)</label>
        <input id="dbu-adapt-strike" type="number" min="0" max="${adaptation.points}" value="0">
        <label for="dbu-adapt-wound">Adaptation em Wound</label>
        <input id="dbu-adapt-wound" type="number" min="0" max="${adaptation.points}" value="0">
        ${blueprintAggressor ? '<label><input id="dbu-blueprint-aggressor" type="checkbox"> Combat Blueprint · +1 Energy Charge ao gastar 2+ em Strike</label>' : ""}
      </div>` : ""}
      ${uses093(actor.system) ? `<section class="dbu-attack-adjustments">
        <label><input type="checkbox" id="dbu-long-range"> Long Range · ${Number(actor.system.status?.longRangeNumeric || 9)}+ quadrados · −${2*baseTier} Strike salvo exceções</label>
        <details>
          <summary>Vantagens temporárias <span id="dbu-temp-count"></span></summary>
          <small>Adicione um rank por vez, somente quando uma regra conceder a vantagem. Vale apenas para este ataque.</small>
          <select id="dbu-temp-add" aria-label="Adicionar vantagem temporária"></select>
          <div id="dbu-temp-list"></div>
          <label id="dbu-link-choice" hidden>Twin-Linked <select id="dbu-link-roll"><option>Strike</option><option>Wound</option></select></label>
          <small id="dbu-temp-status" role="status"></small>
        </details>
      </section>` : ""}
      <div id="dbu-attack-triggers"></div>
      ${uses093(actor.system) && (!context.effectiveType || context.effectiveType === "standard") ? '<div class="dbu-called-shot"><label><input type="checkbox" id="dbu-called-shot"> Called Shot · 1 Action + 2(T) KP</label><div class="dbua-dialog-field"><label for="dbu-called-location">Local visado</label><input type="text" id="dbu-called-location"></div></div>' : ""}
      <div class="dbu-auto-damage-category" style="margin-bottom:10px;">
        <div class="form-group">
          <label for="dbu-damage-category"><b>Categoria do dano</b></label>
          <select id="dbu-damage-category" style="width:100%;">${damageCategoryOptions}</select>
        </div>
        <div id="dbu-damage-category-state" class="dbu-auto-damage-category-state">
          ORIGINAL: ${dbuEsc(initialDamageCategory)}
        </div>
      </div>

      <div class="form-group" style="margin-bottom:10px;">
        <label for="dbu-wager"><b>Ki Wager</b></label>
        <input id="dbu-wager" type="number" value="${Math.max(0, Number(context.trackerAttack?.kiWager) || 0)}" min="0" ${Number(context?.wagerMaxOverride) >= 0 ? `max="${Math.max(0, Math.trunc(Number(context.wagerMaxOverride)))}"` : ""} step="1" style="width:100%;">
        ${Number(context?.wagerMaxOverride) >= 0 ? `<p class="notes">Limite desta ação: <b>${Math.max(0, Math.trunc(Number(context.wagerMaxOverride)))}</b> Ki Wager.</p>` : ""}
      </div>

      ${uses093(actor.system) ? `<div id="dbu-homing-option" hidden><label class="dbu-auto-checkline">
        <input id="dbu-use-homing" type="checkbox" checked> Usar Homing se errar
      </label></div>` : ""}

      <div class="dbu-auto-area-inline" id="dbu-area-inline">
        <div class="dbu-auto-area-inline-head">
          <label class="dbu-auto-checkline">
            <input id="dbu-has-area" type="checkbox" ${initialAreaEnabled ? "checked" : ""}>
            <b><i class="fas fa-bullseye"></i> Tem Área de Ataque?</b>
          </label>
          <span id="dbu-area-mode-chip" class="dbu-auto-chip ${initialAreaEnabled ? "warn" : ""}">${initialAreaEnabled ? "AUTO" : "MANUAL DISPONÍVEL"}</span>
        </div>

        <div id="dbu-area-options" ${initialAreaEnabled ? "" : 'style="display:none;"'}>
          <div class="dbu-auto-chip-row" id="dbu-area-detected-row">
            <span class="dbu-auto-chip" id="dbu-area-source-chip">${initialAreaEnabled ? dbuEsc(initialAreaSpec?.reasons?.[0] || "AoE detectada") : "AoE manual"}</span>
          </div>

          <div class="dbu-auto-area-grid">
            <div class="form-group">
              <label for="dbu-area-shape"><b>Tipo da Área</b></label>
              <select id="dbu-area-shape" style="width:100%;">
                <option value="circle" ${initialAreaShape === "circle" ? "selected" : ""}>Sphere</option>
                <option value="cone" ${initialAreaShape === "cone" ? "selected" : ""}>Cone</option>
                <option value="ray" ${initialAreaShape === "ray" ? "selected" : ""}>Line</option>
              </select>
            </div>
            <div class="form-group">
              <label for="dbu-area-magnitude"><b>Magnitude</b></label>
              <select id="dbu-area-magnitude" style="width:100%;">${areaMagnitudeOptions}</select>
            </div>
          </div>

          <div class="form-group" id="dbu-area-position-row">
            <label for="dbu-area-position"><b>Posição da Sphere</b></label>
            <select id="dbu-area-position" style="width:100%;">
              <option value="attacker" ${initialAreaPosition === "attacker" ? "selected" : ""}>Centrada no atacante</option>
              <option value="map" ${initialAreaPosition === "map" ? "selected" : ""}>Escolher Target Square no mapa</option>
            </select>
            <p class="notes">Cone e Line sempre começam na Square do usuário; você escolhe apenas a direção no mapa.</p>
          </div>

          <label class="dbu-auto-checkline">
            <input id="dbu-area-current-targets" type="checkbox">
            Usar Targets atuais em vez de posicionar template
          </label>
          <label class="dbu-auto-checkline">
            <input id="dbu-area-keep" type="checkbox">
            Manter o template no mapa depois de detectar os alvos
          </label>

          <div class="dbu-auto-template-hint" id="dbu-area-hint">
            Posicione a área no mapa. Clique para confirmar ou pressione Esc para cancelar.
          </div>
        </div>
      </div>

      <details class="dbu-attack-advanced" ${context.strikeExtraDefault || context.woundExtraDefault || context.trackerAttack?.charging ? "open" : ""}>
        <summary>Modificadores situacionais</summary>
        <div class="form-group" style="margin-bottom:8px;">
          <label for="dbu-strike-extra"><b>Strike Extra</b></label>
          <input id="dbu-strike-extra" type="text" value="${dbuEsc(context?.strikeExtraDefault || "")}" placeholder="Ex.: +2, +1d6, +1d6(t), -1d4" style="width:100%;">
          <p class="notes">Aceita dados. (t) = Tier; (bT) = Base Tier.</p>
        </div>

        <div class="form-group" style="margin-bottom:8px;">
          <label for="dbu-wound-extra"><b>Wound / Dano Extra</b></label>
          <input id="dbu-wound-extra" type="text" value="${dbuEsc(context?.woundExtraDefault || "")}" placeholder="Ex.: +3, +2d4+1, +1d6(bT)" style="width:100%;">
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
          <div class="form-group">
            <label for="dbu-strike-ct-mod"><b>Strike CT Mod</b></label>
            <input id="dbu-strike-ct-mod" type="number" value="0" step="1" style="width:100%;">
            <p class="notes">-1 facilita crítico; +1 dificulta.</p>
          </div>

          <div class="form-group">
            <label for="dbu-wound-ct-mod"><b>Wound CT Mod</b></label>
            <input id="dbu-wound-ct-mod" type="number" value="0" step="1" style="width:100%;">
            <p class="notes">-1 facilita crítico; +1 dificulta.</p>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
          <div class="form-group">
            <label for="dbu-strike-botch"><b>Strike Botch até</b></label>
            <input id="dbu-strike-botch" type="number" value="${ragingBotch(actor.system)}" min="0" max="10" step="1" style="width:100%;">
            <p class="notes">1 = padrão; 0 = desliga; 2 = natural 1-2.</p>
          </div>

          <div class="form-group">
            <label for="dbu-wound-botch"><b>Wound Botch até</b></label>
            <input id="dbu-wound-botch" type="number" value="1" min="0" max="10" step="1" style="width:100%;">
            <p class="notes">1 = padrão; 0 = desliga; 2 = natural 1-2.</p>
          </div>
        </div>

        <div
          class="form-group"
          style="margin:10px 0;padding:8px;border:1px solid rgba(255,255,255,.18);border-radius:6px;"
        >
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
            <input id="dbu-charging-assault" type="checkbox" ${context.trackerAttack?.charging ? "checked" : ""}>
            <b>🏃 Charging Assault</b>
          </label>
          <p class="notes" style="margin:5px 0 0;">
            Marque se este ataque recebeu a vantagem Charging Assault.
          </p>
        </div>
        <div class="form-group" style="margin-bottom:8px;">
          <label for="dbu-dim-stacks"><b>Diminishing Offense usado (bT)</b></label>
          <input id="dbu-dim-stacks" type="number" value="${expectedDimStacks}" min="0" step="1" style="width:100%;">
          <p class="notes">
            Ataque esperado #${expectedAttackNum}. Padrão do DBU: ${expectedDimStacks}(bT)
            = -${expectedDimStacks * baseTier} Strike.
            Coloque 0 para ignorar a penalidade neste ataque.
          </p>
        </div>
      </details>
    </div>
  `,

    buttons: {
      attack: {
        icon: '<i class="fas fa-fist-raised"></i>',
        label: "Atacar",
        callback: html => ({
          index: Number(html.find("#dbu-source").val()),
          damageCategory: dbuNormalizeDamageCategory(html.find("#dbu-damage-category").val()),
          wager: Math.min(
            Number(context?.wagerMaxOverride) >= 0 ? Math.max(0, Math.trunc(Number(context.wagerMaxOverride))) : Number.POSITIVE_INFINITY,
            Math.max(0, Number(html.find("#dbu-wager").val()) || 0)
          ),
          drainingAttack: !!html.find("#dbu-draining-attack").prop("checked"),
          longRange: !!html.find("#dbu-long-range").prop("checked"),
          temporary: Array.from(html.find("#dbu-temp-list [data-grant]"), el => el.dataset.grant),
          linkWound: html.find("#dbu-link-roll").val() === "Wound",
          quickMaster: html.find("#dbu-quick-master").val() || "",
          revealed: Number(html.find("#dbu-revealed").val()) || 0,
          explosiveCharge: !!html.find("#dbu-explosive-charge").prop("checked"),
          amplifier: !!html.find("#dbu-amplifier").prop("checked"),
          technicianIgnore: !!html.find("#dbu-tech-ignore").prop("checked"),
          lastResort: !!html.find("#dbu-lastResort").prop("checked"),
          enhanced: !!html.find("#dbu-enhanced").prop("checked"),
          combination: !!html.find("#dbu-combination").prop("checked"),
          blueprintAggressor: !!html.find("#dbu-blueprint-aggressor").prop("checked"),
          adaptStrike: Math.max(0, Math.trunc(Number(html.find("#dbu-adapt-strike").val()) || 0)),
          adaptWound: Math.max(0, Math.trunc(Number(html.find("#dbu-adapt-wound").val()) || 0)),
          strikeExtra: String(html.find("#dbu-strike-extra").val() || "").trim(),
          woundExtra: String(html.find("#dbu-wound-extra").val() || "").trim(),
          strikeCTMod: Math.trunc(Number(html.find("#dbu-strike-ct-mod").val()) || 0),
          woundCTMod: Math.trunc(Number(html.find("#dbu-wound-ct-mod").val()) || 0),
          strikeBotch: dbuClampInt(html.find("#dbu-strike-botch").val(), 0, 10),
          woundBotch: dbuClampInt(html.find("#dbu-wound-botch").val(), 0, 10),
          calledShot: !!html.find("#dbu-called-shot").prop("checked"),
          calledLocation: String(html.find("#dbu-called-location").val() || "").trim(),
          chargingAssault: !!html.find("#dbu-charging-assault").prop("checked"),
          useHoming: !!html.find("#dbu-use-homing").prop("checked"),
          hasArea: !!html.find("#dbu-has-area").prop("checked"),
          areaShape: String(html.find("#dbu-area-shape").val() || "circle"),
          areaMagnitude: Math.max(0, Math.min(5, Math.trunc(Number(html.find("#dbu-area-magnitude").val()) || 0))),
          areaPosition: String(html.find("#dbu-area-position").val() || "map"),
          areaUseTargets: !!html.find("#dbu-area-current-targets").prop("checked"),
          areaKeep: !!html.find("#dbu-area-keep").prop("checked"),
          dimStacks: Math.max(0, Math.trunc(Number(html.find("#dbu-dim-stacks").val()) || 0))
        })
      },
      cancel: {
        icon: '<i class="fas fa-times"></i>',
        label: "Cancelar",
        callback: () => null
      }
    },

    default: "attack",
    close: () => null,
    render: html => {
      const root = html instanceof HTMLElement ? html : html?.[0];
      if (!root) return;
      const sourceSelect = root.querySelector("#dbu-source");
      const triggers = root.querySelector("#dbu-attack-triggers");
      const renderTriggers = () => {
        if (!triggers) return;
        const available = attackOptions(actor.system, sources[Number(sourceSelect?.value)]?.source, roundKey(actor, game.combat));
        triggers.innerHTML = [
          ["lastResort", "Last Resort · técnica sem custo de Ki · 1/encontro"],
          ["enhanced", "Enhanced Fist · Power Shot +1 rank neste ataque"],
          ["combination", "Multiple Arms · +1 Strike em Combination"]
        ].filter(([key]) => available[key]).map(([key, title]) =>
          `<label><input type="checkbox" id="dbu-${key}"> ${title}${key === "lastResort" ? "" : " · 1/rodada"}</label>`).join("");
        const source = sources[Number(sourceSelect?.value)]?.source;
        const gate = signatureTriggers093(actor.system, source, roundKey(actor, game.combat));
        const explosiveCharge = explosiveCharge093(actor, roundKey(actor,game.combat));
        if (explosiveCharge) triggers.innerHTML += `<label><input type="checkbox" id="dbu-explosive-charge"> Explosive Power · +${explosiveCharge} EC · 1/rodada</label>`;
        const revealed = availableRevealed(actor, roundKey(actor,game.combat));
        if (revealed) triggers.innerHTML += `<label>Gastar Revealed · 4(bT) Ki por stack
          <input id="dbu-revealed" type="number" min="0" max="${revealed}" step="1" value="0"></label>`;
        if (gate.amplifier) triggers.innerHTML += '<label><input type="checkbox" id="dbu-amplifier"> Signature Amplifier · +1 Energy Charge · 1/encontro</label>';
        if (gate.technician) triggers.innerHTML += '<span>Technician · ' + (gate.room > 0 ? '+1 Energy Charge' : 'limite de cargas') + '</span>';
        if (gate.ignore) triggers.innerHTML += '<label><input type="checkbox" id="dbu-tech-ignore"> Ignorar desvantagens · 1/encontro</label>';
        if (gate.quick) {
          const tech = actor.system.signatureTechniques.find(t => 'tech_' + t.id === source.key);
          const options = grantChoices093(withFavorite093(tech, actor.system), actor.system);
          triggers.innerHTML += '<label>Quick to Master<select id="dbu-quick-master"><option value="">Sem bônus</option>'
            + (gate.room > Number(gate.technician) ? '<option value="charge">+1 Energy Charge</option>' : '')
            + options.map(name => '<option>' + dbuEsc(name) + '</option>').join('') + '</select></label>';
        }
      };
      renderTriggers();
      sourceSelect?.addEventListener("change", renderTriggers);
      const damageCategorySelect = root.querySelector("#dbu-damage-category");
      const damageCategoryState = root.querySelector("#dbu-damage-category-state");
      const enabled = root.querySelector("#dbu-has-area");
      const optionsBox = root.querySelector("#dbu-area-options");
      const shape = root.querySelector("#dbu-area-shape");
      const magnitude = root.querySelector("#dbu-area-magnitude");
      const position = root.querySelector("#dbu-area-position");
      const positionRow = root.querySelector("#dbu-area-position-row");
      const modeChip = root.querySelector("#dbu-area-mode-chip");
      const sourceChip = root.querySelector("#dbu-area-source-chip");

      const picker = root.querySelector("#dbu-temp-add");
      const list = root.querySelector("#dbu-temp-list");
      const range = root.querySelector("#dbu-long-range");
      const link = root.querySelector("#dbu-link-roll");
      const current = () => sources[Number(sourceSelect?.value || 0)]?.source;
      const grants = [];
      const preview = () => {
        const source = current();
        const options = {
          quickMaster: triggers?.querySelector("#dbu-quick-master")?.value,
          enhanced: !!triggers?.querySelector("#dbu-enhanced")?.checked,
          temporary: grants, linkWound: link?.value === "Wound"
        };
        const base = signatureForUse093(actor.system, source, roundKey(actor, game.combat), options);
        const use = temporaryAttack(actor.system, source, base, options);
        if (picker) root.querySelector("#dbu-temp-status").textContent = use.issue || "";
        if (use.ref) return {...source, advantages:use.ref.grantedAdvantages};
        return use.tech ? { ...source, advantages: profileAdvantages093(use.tech, use.tech.advantages) } : source;
      };
      const sourceDamageCategory = () => {
        const idx = Number(sourceSelect?.value || 0);
        return dbuNormalizeDamageCategory(sources[idx]?.source?.damageCat);
      };

      const refreshDamageCategoryState = () => {
        const original = sourceDamageCategory();
        const chosen = dbuNormalizeDamageCategory(damageCategorySelect?.value);
        const adjusted = chosen !== original;
        if (damageCategoryState) {
          damageCategoryState.textContent = adjusted
            ? `AJUSTE MANUAL: ${original} → ${chosen}`
            : `ORIGINAL: ${original}`;
          damageCategoryState.classList.toggle("manual", adjusted);
        }
      };

      const applySourceDamageCategory = () => {
        if (damageCategorySelect) damageCategorySelect.value = sourceDamageCategory();
        refreshDamageCategoryState();
      };

      let applyingAuto = false;
      const refreshShape = () => {
        const shp = String(shape?.value || "circle");
        if (positionRow) positionRow.style.display = shp === "circle" ? "block" : "none";
        const minor = magnitude?.querySelector('option[value="0"]');
        if (minor) minor.disabled = shp !== "circle";
        if (shp !== "circle" && Number(magnitude?.value) === 0) magnitude.value = "1";
      };

      const markManualChange = () => {
        if (applyingAuto || !enabled?.checked) return;
        const auto = getAreaSpec(preview() || {}, actor, targetTokens);
        if (modeChip) {
          modeChip.textContent = auto?.isAoE ? "AUTO + AJUSTE" : "MANUAL";
          modeChip.classList.add("warn");
        }
        refreshShape();
      };

      const applySourceArea = () => {
        const auto = getAreaSpec(preview() || {}, actor, targetTokens);
        applyingAuto = true;
        enabled.checked = !!auto?.isAoE;
        if (optionsBox) optionsBox.style.display = enabled.checked ? "block" : "none";
        if (auto?.isAoE) {
          shape.value = auto.shape === "choose"
            ? "cone"
            : (["circle", "cone", "ray"].includes(auto.shape) ? auto.shape : "circle");
          magnitude.value = String(Math.max(0, Math.min(5, Number(auto.magnitude ?? 1))));
          position.value = auto.centeredOnAttacker ? "attacker" : "map";
          if (modeChip) { modeChip.textContent = "AUTO"; modeChip.classList.add("warn"); }
          if (sourceChip) sourceChip.textContent = (auto.reasons || []).join(" · ") || "AoE detectada";
        } else {
          shape.value = "circle";
          magnitude.value = "1";
          position.value = "map";
          if (modeChip) { modeChip.textContent = "MANUAL DISPONÍVEL"; modeChip.classList.remove("warn"); }
          if (sourceChip) sourceChip.textContent = "Nenhuma AoE detectada — marque manualmente se um efeito conceder uma.";
        }
        refreshShape();
        applyingAuto = false;
      };

      const homingOption = root.querySelector("#dbu-homing-option");
      const refreshHoming = () => {
        if (homingOption) homingOption.hidden = !!enabled?.checked || !homingRanks093(preview());
      };
      if (picker) {
        const defs = CATALOGS_093.advantages;
        const refresh = () => {
          list.replaceChildren();
          for (const [index,name] of grants.entries()) {
            const button = document.createElement("button");
            button.type = "button";
            button.dataset.grant = name;
            button.textContent = name + " ×";
            button.title = "Remover 1 rank de " + name;
            button.onclick = () => { grants.splice(index,1); refresh(); };
            list.append(button);
          }
          root.querySelector("#dbu-temp-count").textContent = grants.length ? "(" + grants.length + ")" : "";
          root.querySelector("#dbu-link-choice").hidden = !grants.includes("Twin-Linked");
          applySourceArea();
          refreshHoming();
        };
        const reset = () => {
          grants.length = 0;
          link.value = "Strike";
          range.checked = savedRange(actor.system,current()) >= (actor.system.status?.longRangeNumeric || 9);
          picker.replaceChildren(new Option("+ Adicionar vantagem", ""));
          for (const name of Object.keys(defs).sort()) {
            const option = new Option(name,name);
            option.title = defs[name].effect || "";
            picker.add(option);
          }
          refresh();
        };
        picker.onchange = () => {
          if (picker.value) grants.push(picker.value);
          picker.value = "";
          refresh();
        };
        link.onchange = refresh;
        sourceSelect.addEventListener("change",reset);
        reset();
      }
      triggers?.addEventListener("change", event => {
        if (!["dbu-quick-master","dbu-enhanced"].includes(event.target.id)) return;
        applySourceArea();
        refreshHoming();
      });
      enabled?.addEventListener("change", refreshHoming);
      sourceSelect?.addEventListener("change", () => {
        applySourceDamageCategory();
        applySourceArea();
        refreshHoming();
      });
      damageCategorySelect?.addEventListener("change", refreshDamageCategoryState);
      enabled?.addEventListener("change", () => {
        if (optionsBox) optionsBox.style.display = enabled.checked ? "block" : "none";
        if (enabled.checked) markManualChange();
        else if (modeChip) { modeChip.textContent = "SEM AOE"; modeChip.classList.remove("warn"); }
      });
      shape?.addEventListener("change", markManualChange);
      magnitude?.addEventListener("change", markManualChange);
      position?.addEventListener("change", markManualChange);
      applySourceDamageCategory();
      applySourceArea();
      refreshHoming();
    }
  }, { width: 640, classes: ["dbu-auto-dialog", "dbu-auto-attack-dialog"] });

  if (!selection) return;

  const selected = sources[selection.index];
  if (!selected) return ui.notifications.error("Ataque selecionado não encontrado.");

  return attackChoice(actor, options, selection, selected);
}

export function attackChoice(actor, { chargeState, chargeReleaseActive }, selection, selected, combat = game.combat) {
  const blueprintRound = roundKey(actor, combat);
  const tier = Number(actor.system.tier || 1);
  const baseTier = Number(actor.system.baseTier || 1);
  const expectedAttackNum = Number(actor.system.combatTabState?.roundAttackCount || 0) + 1;

  // A fórmula preparada pelo DBU também pode carregar o tracking do ataque anterior.
  // Guardamos esse valor para retirar a penalidade já embutida e substituir pelo
  // valor escolhido no diálogo, evitando somar Diminishing duas vezes.
  const preExistingDimStacks = Math.max(0, Number(actor.system.tracking?.diminishingOffense || 0));
  const preExistingDimPenalty = preExistingDimStacks * baseTier;

  const base = signatureForUse093(actor.system, selected.source, blueprintRound, selection);
  const use = temporaryAttack(actor.system, selected.source, base, selection);
  const source = applyAttackRange(actor, attackSourceForUse(actor, selected.source, use, selection), use, selection);
  const adaptStrike = selection.adaptStrike || 0;
  const adaptWound = selection.adaptWound || 0;
  return {
    combat, selection, selected, source, use, chargeState, chargeReleaseActive, tier, baseTier,
    expectedAttackNum, preExistingDimStacks, preExistingDimPenalty, blueprintRound,
    adaptStrike, adaptWound
  };
}

// Rebuild on the rolling client (including the GM), never accept formulas from the request.
function attackSourceForUse(actor, source, use, selection) {
  if (use.issue) return { ...source, triggerIssue: use.issue };
  if (!use.tech || (!selection.temporary?.length && !selection.enhanced && !selection.technicianIgnore && (!selection.quickMaster || selection.quickMaster === "charge"))) return source;
  const { system, sheet } = actor;
  const tech = use.tech;
  const tier = system.tier || 1;
  const baseTier = system.baseTier || 1;
  const strike = sheet._calcTechStrike(tech, system, tier);
  const wound = sheet._calcTechWound(tech, system, tier);
  const ct = sheet._calcTechCT(tech, system);
  // Disadvantage TP remains part of the purchase even when its effect is ignored.
  const original = system.signatureTechniques.find(t => t.id === tech.id);
  const cost = sheet._calcTechKP({ ...tech, disadvantages: original.disadvantages, ignoreDisadvantages: !!selection.technicianIgnore });
  const units = cost.finalKP;
  return { ...source, advantages: profileAdvantages093(tech, tech.advantages || []),
    disadvantages: tech.disadvantages || [], ignoreDisadvantages: !!selection.technicianIgnore,
    deadLinked: selection.technicianIgnore ? null : source.deadLinked,
    kiCost: attackKiWithBuffs(units * baseTier, cost.profileBaseKP * baseTier / 2, system.aptitudes, perfectKiControlTier093(system)),
    powerShot: tech.advantages?.find(a => a.name === "Power Shot")?.ranks || 0,
    strikeFormula: strike.formula, woundFormula: wound.formula, damageCat: wound.damageCat,
    strikeCT: ct.strikeCT, woundCT: ct.woundCT };
}
