import { confirmSelectedAttackTargets } from "../../core/player-preferences.js";
import { Dialog } from "../../../../helpers/foundry-compat.mjs";
import { surgingTargetsAllowed093 } from "../../../../rules/states-v093.mjs";
import { getAreaSpec, resolveAreaTargets } from "../../area-attack.js";
import { dbuEsc } from "./common.js";

export async function chooseAttackTargets(attacker, selected) {
  const scene = canvas.scene;
  const candidates = () => (canvas.tokens?.placeables || []).filter(token =>
    token.id !== attacker.id && token.actor && (game.user.isGM || (token.visible && !token.document.hidden)) &&
    (!canvas.level || !token.document.includedInLevel || token.document.includedInLevel(canvas.level)));
  const tokens = candidates();
  const selectedIds = new Set(selected.map(token => token.id));
  if (!confirmSelectedAttackTargets() && selectedIds.size) {
    const byId = new Map(tokens.map(token => [token.id, token]));
    const validSelection = [...selectedIds].map(id => byId.get(id));
    if (validSelection.every(Boolean)) return validSelection;
  }
  if (!tokens.length) {
    ui.notifications.warn("Nenhum alvo disponível nesta cena.");
    return null;
  }

  const ids = await Dialog.wait({
    title: "Confirmar alvos",
    content: `<div class="dbua-system-dialog-content">
      <p>Marque os alvos deste ataque.</p>
      <fieldset style="max-height: 45vh; overflow-y: auto">
        <legend>Alvos na cena</legend>
        ${tokens.map(token => `<label style="display: flex; align-items: center; gap: .4rem">
          <input type="checkbox" name="target" value="${dbuEsc(token.id)}" ${selectedIds.has(token.id) ? "checked" : ""}>
          ${dbuEsc(token.name || token.actor.name)}
        </label>`).join("")}
      </fieldset>
    </div>`,
    buttons: {
      confirm: { label: "Confirmar alvos", callback: html => Array.from(html.find('[name="target"]:checked'), input => input.value) },
      cancel: { label: "Cancelar", callback: () => null }
    },
    default: "confirm",
    close: () => null,
    render: html => {
      const inputs = html.find('[name="target"]');
      const confirm = html.closest(".dialog").find('[data-button="confirm"]');
      const update = () => confirm.prop("disabled", !inputs.is(":checked"));
      inputs.on("change", update);
      update();
    }
  }, { classes: ["dbua-system-dialog"], width: 360 });

  if (!ids) return null;
  const available = new Map((canvas.scene === scene ? candidates() : []).map(token => [token.id, token]));
  const confirmed = ids.map(id => available.get(id));
  if (!confirmed.length || confirmed.some(token => !token)) {
    ui.notifications.warn("A seleção de alvos mudou. Selecione novamente.");
    return null;
  }
  return confirmed;
}

export async function resolveAttackTargets({
  actor, attackerToken, context, choice, initialTargets, hasExplicitTargets
}) {
  let targetTokens = initialTargets;
  const { chargeState, selection, source } = choice;
  let areaSpec = getAreaSpec(source, actor, targetTokens);
  let newGiantStrike = false;
  if (!hasExplicitTargets && (!selection.hasArea || selection.areaUseTargets || context.skipAreaTemplate)) {
    const declaredArea = areaSpec;
    targetTokens = await chooseAttackTargets(attackerToken, targetTokens);
    if (!targetTokens) return null;
    areaSpec = getAreaSpec(source, actor, targetTokens);
    newGiantStrike = !declaredArea.isAoE && areaSpec.source === "giant-strike";
  }
  const chosenShape = !newGiantStrike && ["cone", "ray"].includes(selection.areaShape) ? selection.areaShape : "circle";
  let chosenMagnitude = newGiantStrike ? areaSpec.magnitude : Math.max(0, Math.min(5, Number(selection.areaMagnitude ?? 1)));
  if (chosenShape !== "circle" && chosenMagnitude === 0) chosenMagnitude = 1;

  const autoShape = ["circle", "cone", "ray"].includes(areaSpec?.shape) ? areaSpec.shape : null;
  const autoPosition = areaSpec?.centeredOnAttacker ? "attacker" : "map";
  const areaAdjusted = !!areaSpec?.isAoE && (
    chosenShape !== autoShape
    || chosenMagnitude !== Number(areaSpec?.magnitude ?? 1)
    || (chosenShape === "circle" && String(selection.areaPosition || "map") !== autoPosition)
  );
  const areaMode = !areaSpec?.isAoE ? "manual" : areaAdjusted ? "auto-adjusted" : "auto";
  const areaEnabled = !!selection.hasArea || newGiantStrike;
  let areaResolution = null;

  if (areaEnabled && !context?.skipAreaTemplate) {
    areaResolution = await resolveAreaTargets({
      actor,
      attackerToken,
      source,
      existingTargets: targetTokens,
      config: {
        enabled: true,
        shape: chosenShape,
        magnitude: chosenMagnitude,
        position: selection.areaPosition,
        keep: !!selection.areaKeep,
        useSelected: !!selection.areaUseTargets,
        mode: areaMode,
        excludeAllies: areaSpec?.excludeAllies ?? false
      }
    });
    if (areaResolution?.cancelled) return null;
    targetTokens = Array.from(areaResolution?.targets || []);
  }

  if (!targetTokens.length) {
    return ui.notifications.warn(
      areaEnabled
        ? "Nenhum alvo foi detectado/selecionado para este Area Attack."
        : "Marque pelo menos um alvo."
    );
  }

  // Segurança extra: com Energy Charge ativo, nenhuma outra source pode ser usada.
  if (
    chargeState
    && String(source.key) !== String(chargeState.sourceKey)
  ) {
    return ui.notifications.error(
      `Energy Charge está preso a ${chargeState.attackName || chargeState.sourceKey}. ` +
      "Cancele o Charge antes de usar outro ataque."
    );
  }

  const targetKeys = targetTokens.map(token => token.document?.uuid);
  if (!surgingTargetsAllowed093(actor.system, targetKeys, areaEnabled)) return ui.notifications.warn("Surging: inclua o Focus selecionado na ficha. Outros alvos exigem área.");
  return { targetTokens, areaSpec, chosenShape, chosenMagnitude, areaMode, areaEnabled, areaResolution };
}
