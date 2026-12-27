import { luckyRoll } from "./core/lucky-roll.js";
import { requestRoll } from "./core/roll-request.js";
import { createLocalRollCard } from "../../helpers/roll-origin.mjs";
import { rollBreakdownHTML } from "../../helpers/roll-breakdown.mjs";
import { Dialog } from "../../helpers/foundry-compat.mjs";
import { ragingBotch } from "../../rules/states-v093.mjs";

const saves = { impulsive: "Impulsive", corporeal: "Corporeal", cognitive: "Cognitive", morale: "Morale" };

function skillOptions(system) {
  return (CONFIG.DBU?.skillsData || []).flatMap(({ id, name }) => {
    const specialties = (system.skillSpecialties?.[id] || []).filter(row => row.name);
    if (specialties.length) return specialties.map(({ name: specialty }) => ({
      key: id, specialty, label: `${name}: ${specialty}`
    }));
    return [{ key: id, label: name }];
  });
}

export async function rollHudClash(actor, token) {
  const skills = skillOptions(actor.system);
  const esc = foundry.utils.escapeHTML;
  const chosen = await Dialog.wait({
    title: "Clash rápido",
    content: `<div class="dbua-hud-clash-fields">
      <div class="dbua-dialog-field"><label for="dbua-clash-kind">Tipo de Clash</label><select id="dbua-clash-kind">
        <option value="might">Might Clash</option>
        ${skills.length ? '<option value="skill">Clash de Perícia</option>' : ""}
        <option value="save">Clash de Saving Throw</option>
        <option value="manual">Clash manual</option>
      </select></div>
      <div class="dbua-dialog-field" data-clash-choice="skill" hidden><label for="dbua-clash-skill">Perícia</label>
        <select id="dbua-clash-skill">${skills.map((skill, index) => `<option value="${index}">${esc(skill.label)}</option>`).join("")}</select>
      </div>
      <div class="dbua-dialog-field" data-clash-choice="save" hidden><label for="dbua-clash-save">Saving Throw</label>
        <select id="dbua-clash-save">${Object.entries(saves).map(([key, name]) => `<option value="${key}">${name}</option>`).join("")}</select>
      </div>
      <div class="dbua-dialog-field"><label for="dbua-clash-bonus">Ajuste extra</label>
        <input type="number" step="1" id="dbua-clash-bonus" value="0" min="-999" max="999"></div>
    </div>`,
    buttons: {
      roll: { label: "Rolar", callback: html => {
        const value = key => html.find(`#dbua-clash-${key}`).val();
        return { kind: value("kind"), skill: skills[value("skill")], save: value("save"), extra: Number(value("bonus")) };
      } },
      cancel: { label: "Cancelar", callback: () => null }
    },
    default: "roll",
    close: () => null,
    render: html => {
      const kind = html.find("#dbua-clash-kind");
      const refresh = () => {
        html.find('[data-clash-choice="skill"]').prop("hidden", kind.val() !== "skill");
        html.find('[data-clash-choice="save"]').prop("hidden", kind.val() !== "save");
      };
      kind.on("change", refresh);
      refresh();
    }
  }, { width: 410, height: "auto", classes: ["dbua-hud-clash-dialog"] });
  if (!chosen) return;
  const extra = Number.isFinite(chosen.extra) ? Math.trunc(Math.max(-999, Math.min(999, chosen.extra))) : 0;
  const choice = {kind:chosen.kind, save:chosen.save, extra, skill:chosen.skill?.key, specialty:chosen.skill?.specialty};
  return requestRoll(actor, "clash", choice, token) ?? resolveHudClash(actor, choice, token);
}

export function checkedSkill(actor, choice) {
  return skillOptions(actor.system).find(row => row.key === choice.skill && (row.specialty || "") === (choice.specialty || ""));
}

export async function resolveHudClash(actor, choice, token) {
  const { kind, save, extra } = choice;
  if (!["skill","save","might","manual"].includes(kind) || !Number.isSafeInteger(extra) || Math.abs(extra) > 999) return;
  const esc = foundry.utils.escapeHTML;
  const skill = kind === "skill" && checkedSkill(actor,choice);
  if (kind === "skill") {
    if (!skill || typeof actor.sheet?._onRollSkill !== "function") return;
    return actor.sheet._onRollSkill({
      preventDefault() {},
      currentTarget: { dataset: { skill: skill.key, specialty: skill.specialty } },
      clashExtra: extra
    });
  }

  const system = actor.system;
  const saveData = kind === "save" && Object.hasOwn(saves, save) ? system.savingThrows?.[save] : null;
  if (kind === "save" && !saveData) return ui.notifications.warn("Saving Throw indisponível na ficha.");
  const label = kind === "might" ? "Might Clash" : saveData ? `Clash de ${saves[save]}` : "Clash manual";
  const base = Number(kind === "might" ? (system.status?.mightForClashes ?? system.status?.might) : saveData?.bonus) || 0;
  const roll = await new Roll("1d10 + @bonus", { bonus: base + extra }).evaluate();
  await luckyRoll(actor, roll, "Clash");
  const natural = roll.dice[0]?.results?.[0]?.result;
  let critical;
  let botch = 0;
  if (kind !== "manual") {
    if (natural >= (saveData?.ct ?? 10) && actor.sheet?._critExtraFormula) {
      critical = await new Roll(actor.sheet._critExtraFormula(system.tier || 1)).evaluate();
    }
    if (natural <= ragingBotch(system)) botch = 2 * (system.baseTier || 1);
  }
  const total = roll.total + (critical?.total || 0) - botch;
  const flavor = `<div class="dbu-attack-roll"><b>${esc(label)} — ${esc(actor.name)}</b>
    <p>Bônus da ficha ${base} · Ajuste extra ${extra}${critical ? ` · Crítico +${critical.total}` : ""}${botch ? ` · Botch −${botch}` : ""} · Resultado ${total}</p>${rollBreakdownHTML([roll, critical], total)}</div>`;
  return createLocalRollCard(roll, { speaker: ChatMessage.getSpeaker({ actor, token }), flavor,
    rolls: [roll, critical].filter(Boolean) });
}
