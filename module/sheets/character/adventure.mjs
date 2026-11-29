import { Dialog } from "../../helpers/foundry-compat.mjs";
import { inCombat093 } from "../../rules/actions-v093.mjs";
import { cookingTargets, craftingCost093, craftTargets } from "../../rules/adventure-v093.mjs";
import { uses093 } from "../../rules/v093.mjs";
import { equipmentCraftDC } from "./equipment.mjs";

const esc = value => foundry.utils.escapeHTML(String(value));
const field = (label, input) => `<label class="dbua-dialog-field">${label}${input}</label>`;
const select = (id, options) => `<select id="${id}">${options.map(([value, label]) =>
  `<option value="${esc(value)}">${esc(label)}</option>`).join("")}</select>`;

function ask(title, content, callback, render) {
  return Dialog.wait({
    title,
    content: `<div class="dbua-sheet-content">${content}</div>`,
    buttons: { apply: { label: "Confirmar", callback }, cancel: { label: "Cancelar", callback: () => null } },
    default: "apply",
    close: () => null,
    render
  }, { width: 480 });
}

function skillCheck(sheet, skill, specialty, activityCheck) {
  return sheet._onRollSkill({
    preventDefault() {},
    currentTarget: { dataset: { skill, specialty } },
    activityCheck
  });
}

async function cook(sheet) {
  const portions = html => [1, 2, 3].map(n => Number(html.find(`#portions-${n}`).val()));
  const ingredientTotal = amounts => amounts.reduce((sum, amount, index) => sum + amount * (index + 1), 0);
  const target = html => cookingTargets[Number(html.find("#rarity").val())];
  const result = await ask("Cozinhar", `
    <p>1 hora · Cooking 2+ ranks</p>
    <label><input id="kitchen" type="checkbox"> Cozinha, equivalente aprovado ou Chef’s Satchel</label>
    ${[1, 2, 3].map(n => field(`Pessoas que reduzirão ${n} estágio(s)`,
      `<input id="portions-${n}" type="number" min="0" max="999" step="1" value="${n === 1 ? 1 : 0}">`)).join("")}
    ${field("Ingrediente especial mais raro", select("rarity", ["Nenhum", "Uncommon", "Rare", "Legendary"]
      .map((name, i) => [i, `${name} · DC ${cookingTargets[i]}`])))}
    <p id="cook-preview" role="status"></p>
    <p>Desconte os ingredientes mesmo em caso de falha. Aplique Fome e efeitos da refeição manualmente.</p>`, html => ({
      kitchen: html.find("#kitchen").prop("checked"),
      amounts: portions(html),
      target: target(html)
    }), html => {
      const refresh = () => html.find("#cook-preview").text(`${ingredientTotal(portions(html))} ingrediente(s) · DC ${target(html)}`);
      html.find("input, select").on("input change", refresh);
      refresh();
    });
  if (!result || !canUse(sheet)) return;
  if (!result.kitchen) return ui.notifications.warn("Confirme o acesso a uma cozinha ou ao Chef’s Satchel.");
  const ingredients = ingredientTotal(result.amounts);
  if (!ingredients || !result.amounts.every(n => Number.isInteger(n) && n >= 0 && n <= 999)) {
    return ui.notifications.warn("Informe um número válido de pessoas por porção.");
  }
  return skillCheck(sheet, "cooking", "", {
    label: "Cozinhar", target: result.target, detail: `1 hora · ${ingredients} ingrediente(s) · descontar mesmo na falha.`
  });
}

const projectTypes = [["basic", "Basic Item"], ["weapon", "Weapon"], ["apparel", "Apparel"], ["vehicle", "Vehicle"], ["jacket", "Battle Jacket"]];
const specialties = { basic: "Basic Item", weapon: "Weapons", apparel: "Apparel", vehicle: "Vehicles", jacket: "Vehicles" };
const gearTypes = { basicItem: "basic", weapon: "weapon", apparel: "apparel" };

async function craft(sheet) {
  const items = [...sheet.actor.items].filter(item => item.type === "equipment" && Object.hasOwn(gearTypes, item.system.equipmentType));
  const result = await ask("Fabricar", `
    ${field("Usar item de Equipment como referência", select("gear", [["", "Novo projeto"], ...items.map(item => [item.id, item.name])]))}
    ${field("Projeto", '<input id="project" type="text" maxlength="120">')}
    ${field("Tipo", select("project-type", projectTypes))}
    ${field("Craft DC", select("target", [["", "Escolher dificuldade"], ...craftTargets.map((dc, index) =>
      [dc, `${["Novice", "Apprentice", "Qualified", "Expert", "Master", "Grandmaster"][index]} (${dc})`])]))}
    <label><input id="tech" type="checkbox"> [Tech]</label>
    ${field("Perícia para Basic Item", select("skill", [["crafting", "Craft"], ["medicine", "[Medicine]"], ["cooking", "[Food]"]]))}
    <label><input id="blueprint" type="checkbox"> Blueprint da receita disponível</label>
    <p>1 uso por sessão. Confirme tempo e materiais com o mestre. O teste registra o resultado no chat.</p>`, html => ({
      name: String(html.find("#project").val() || "").trim(),
      type: html.find("#project-type").val(),
      target: Number(html.find("#target").val()),
      tech: html.find("#tech").prop("checked"),
      blueprint: html.find("#blueprint").prop("checked"),
      skill: html.find("#skill").val()
    }), html => html.find("#gear").on("change", () => {
      const item = items.find(item => item.id === html.find("#gear").val());
      if (!item) return;
      const label = equipmentCraftDC(item);
      html.find("#project").val(item.name);
      html.find("#project-type").val(gearTypes[item.system.equipmentType]);
      html.find("#target").val(label.match(/\((\d+)\)$/)?.[1] || "");
      html.find("#tech").prop("checked", !!CONFIG.DBU?.basicItemsCatalog?.[item.system.basicItemKey]?.isTech);
    }));
  if (!result || !canUse(sheet)) return;
  const skill = result.type === "basic" ? result.skill : "crafting";
  const cost = craftingCost093(result.type, result.target, { tech: result.tech, food: skill === "cooking" });
  if (!cost || !result.name) return ui.notifications.warn("Informe o projeto e o Craft DC antes de fabricar.");
  const specialty = skill === "crafting" ? specialties[result.type] : "";
  const detail = [cost.time, cost.scrap ? `${cost.scrap} Scrap` : "", cost.ingredients ? "1 ingrediente" : ""].filter(Boolean).join(" · ");
  const system = sheet.actor.system;
  const craftingRanks = Math.max(Number(system.skills?.crafting?.rank ?? system.skills?.crafting) || 0,
    (system.skillSpecialties?.crafting || []).reduce((sum, row) => sum + (Number(row.rank) || 0), 0));
  const automatic = result.blueprint || (skill === "crafting" &&
    (craftingRanks >= 5 ? result.target <= 18 : craftingRanks >= 4 && result.target <= 14));
  return skillCheck(sheet, skill, specialty, {
    label: `Fabricar ${result.name}`, target: result.target, detail,
    successDetail: "Registre o item criado e o Blueprint.",
    automatic
  });
}

async function train(sheet) {
  const result = await ask("Treinar", `
    ${field("Objetivo", '<input id="train-goal" type="text" maxlength="160">')}
    ${field("Recompensa ou bônus aprovado pelo mestre", '<textarea id="train-reward" rows="2" maxlength="500"></textarea>')}
    ${field("Duração ou combate de encerramento", '<input id="train-duration" type="text" maxlength="160">')}
    <p>Use as ferramentas de progressão da ficha para aplicar a recompensa aprovada.</p>`, html =>
      Object.fromEntries(["goal", "reward", "duration"].map(key => [key, String(html.find(`#train-${key}`).val() || "").trim()])));
  if (!result || !canUse(sheet)) return;
  if (!result.goal || !result.reward || !result.duration) return ui.notifications.warn("Informe o objetivo, a recompensa e a duração do treino.");
  const history = sheet.actor.system.rules093State?.adventureTraining || [];
  await sheet.actor.update({ "system.rules093State.adventureTraining": [...history, result] });
}

function canUse(sheet) {
  if (inCombat093(sheet.actor)) {
    ui.notifications.warn("Esta atividade está disponível fora de combate.");
    return false;
  }
  return true;
}

export function bindAdventureActivities(sheet, html) {
  if (!sheet.isEditable || !uses093(sheet.actor.system)) return;
  let running = false;
  const actions = { cook, craft, train };
  html.on("click", "[data-adventure-activity]", async event => {
    event.preventDefault();
    const action = event.currentTarget.dataset.adventureActivity;
    if (!Object.hasOwn(actions, action) || running || !canUse(sheet)) return;
    running = true;
    try {
      await actions[action](sheet);
    } finally {
      running = false;
    }
  });
  html.on("change", "[data-adventure-hunger]", async event => {
    const stage = Number(event.currentTarget.value);
    if ([0, 1, 2, 3].includes(stage)) await sheet.actor.update({ "system.hungerStage": stage });
  });
}
