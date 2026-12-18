import { channeledChaosAttackEffects093 } from "../../../../rules/chaos-die-v093.mjs";
import { dbuEsc } from "./common.js";
import { attackVisuals } from "./visuals.js";

export function attackSources(actor, sheet, context) {
  const chargeStateRaw = actor.getFlag("world", "dbuEnergyChargeState") || null;
  const chargeState = chargeStateRaw?.active ? chargeStateRaw : null;

  const chargeReleaseContext = globalThis.DBU_CHARGE_RELEASE || null;

  const chargeReleaseActive = !!(
    chargeState
    && chargeReleaseContext
    && chargeReleaseContext.actorId === actor.id
    && chargeReleaseContext.sourceKey === chargeState.sourceKey
    && (
      !chargeReleaseContext.stateId
      || !chargeState.stateId
      || chargeReleaseContext.stateId === chargeState.stateId
    )
  );

  if (chargeState) {
    console.log("DBU v11.4 | Energy Charge detectado:", {
      actor: actor.name,
      attackName: chargeState.attackName,
      sourceKey: chargeState.sourceKey,
      gatheredCharges: Number(chargeState.gatheredCharges || 0),
      maneuverUses: Number(chargeState.maneuverUses || 0),
      releasing: chargeReleaseActive
    });
  }

  // SOURCES PREPARADAS PELO DBU

  const sourceGroups = sheet._trackerSourceGroups || [];
  const normalizedGroupLabel = group => String(group?.label || "").trim().toLowerCase();
  const isAttackReferenceGroup = group => {
    const label = normalizedGroupLabel(group);
    return label === "attack refs"
      || label === "attack references"
      || label.startsWith("attack ref")
      || String(group?.key || group?.id || "").toLowerCase().includes("attackref");
  };
  const isSignatureTechniqueGroup = group => {
    const label = normalizedGroupLabel(group);
    return label === "sig. techniques"
      || label === "signature techniques"
      || label.startsWith("sig. technique")
      || label.startsWith("signature technique");
  };
  const allowedGroups = sourceGroups.filter(group => {
    if (context?.basicOnly) return isAttackReferenceGroup(group);
    return isAttackReferenceGroup(group) || isSignatureTechniqueGroup(group);
  });

  if (!allowedGroups.length) {
    return ui.notifications.warn(context?.basicOnly
      ? "Nenhum Attack Reference disponível para este Basic Attack."
      : "Nenhum Attack Reference ou Signature Technique disponível.");
  }

  // Se existe Energy Charge ativo, somente a source declarada fica disponível.
  if (chargeState && context.trackerAttack && chargeState.sourceKey !== context.trackerAttack.source) {
    return ui.notifications.warn("Libere ou cancele o Energy Charge antes de usar outro ataque.");
  }
  const requiredSourceKey = chargeState?.sourceKey || context.trackerAttack?.source;
  const availableGroups = requiredSourceKey
    ? allowedGroups
        .map(group => ({
          ...group,
          sources: (group.sources || []).filter(source =>
            String(source.key) === String(requiredSourceKey)
          )
        }))
        .filter(group => group.sources.length)
    : allowedGroups;

  if (chargeState && !availableGroups.length) {
    return ui.notifications.error(
      `Energy Charge ativo em ${chargeState.attackName || chargeState.sourceKey}, ` +
      "mas esse ataque não foi encontrado na ficha. Abra DBU - Energy Charge e cancele o Charge."
    );
  }

  if (!availableGroups.length) return ui.notifications.warn("Ataque selecionado indisponível.");

  const sources = [];
  const preferredSourceKey = String(context?.sourceKey || "");
  let initialSourceIndex = 0;
  let selectHTML = `<select id="dbu-source" style="width:100%;">`;

  for (const group of availableGroups) {
    selectHTML += `<optgroup label="${dbuEsc(group.label)}">`;

    for (const source of group.sources) {
      const index = sources.length;
      const { description, gif, visual } = attackVisuals(actor, source);

      sources.push({ group: group.label, source, description, gif, visual });

      if (preferredSourceKey && String(source.key) === preferredSourceKey) {
        initialSourceIndex = index;
      }

      const cost = channeledChaosAttackEffects093(actor).freeKi ? 0 : Number(source.kiCost || 0);
      const markers = [gif ? "🎞" : "", visual ? "✨" : ""].filter(Boolean).join(" ");

      selectHTML += `
      <option value="${index}" ${preferredSourceKey && String(source.key) === preferredSourceKey ? "selected" : ""}>
        ${markers ? `${markers} ` : ""}${dbuEsc(source.name)}${cost ? ` — ${cost} KP` : ""}
      </option>
    `;
    }

    selectHTML += `</optgroup>`;
  }

  selectHTML += `</select>`;
  return { chargeState, chargeReleaseActive, sources, initialSourceIndex, selectHTML };
}
