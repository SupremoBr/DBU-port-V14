import { awakeningAbilities093 } from "../../rules/awakening-abilities-v093.mjs";
import { adventureManeuvers093, adventureRestActions } from "../../rules/adventure-maneuvers-v093.mjs";
import { Dialog } from "../../helpers/foundry-compat.mjs";
import { inCombat093 } from "../../rules/actions-v093.mjs";
import { acceleratedCraft093, cookingTargets, craftingCost093, craftTargets, trainingBonuses093 } from "../../rules/adventure-v093.mjs";
import { uses093 } from "../../rules/v093.mjs";
import { equipmentCraftDC } from "./equipment.mjs";

const esc = value => foundry.utils.escapeHTML(String(value));
const field = (label, input) => `<label class="dbua-dialog-field">${label}${input}</label>`;
const select = (id, options) => `<select id="${id}">${options.map(([value, label]) =>
  `<option value="${esc(value)}">${esc(label)}</option>`).join("")}</select>`;

function ask(title, content, read, render, validate) {
  return new Promise(resolve => {
    const dialog = new Dialog({
      title,
      content: `<form class="dbua-sheet-content" data-dbu-adventure novalidate>
        ${content}
        <p data-dbu-adventure-error role="alert"></p>
        <button type="submit">Confirmar</button>
      </form>`,
      buttons: { cancel: { label: "Cancelar", callback: () => resolve(null) } },
      default: "none",
      close: () => resolve(null),
      render: html => {
        const form = html.find("[data-dbu-adventure]");
        const errorId = `dbu-adventure-error-${dialog.appId}`;
        const message = form.find("[data-dbu-adventure-error]").attr("id", errorId);
        form.on("keydown", event => {
          if (event.key === "Enter") event.stopPropagation();
        });
        form.on("submit", event => {
          event.preventDefault();
          event.stopPropagation();
          const values = read(form);
          const error = validate(values);
          form.find("[aria-invalid]").removeAttr("aria-invalid aria-describedby");
          if (error) {
            const [selector, text] = error;
            message.text(text);
            form.find(selector).attr({ "aria-invalid": "true", "aria-describedby": errorId })[0]?.focus();
            return;
          }
          resolve(values);
          void dialog.close();
        });
        render?.(form);
      }
    }, { width: 480 });
    dialog.render(true);
  });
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
    }, ({ kitchen, amounts }) => {
      if (!kitchen) return ["#kitchen", "Confirme o acesso a uma cozinha ou ao Chef’s Satchel."];
      const invalid = amounts.findIndex(n => !Number.isInteger(n) || n < 0 || n > 999);
      if (invalid >= 0 || !ingredientTotal(amounts)) {
        return [`#portions-${Math.max(0, invalid) + 1}`, "Informe um número válido de pessoas por porção."];
      }
      return null;
    });
  if (!result || !canUse(sheet)) return;
  const ingredients = ingredientTotal(result.amounts);
  return skillCheck(sheet, "cooking", "", {
    label: "Cozinhar", target: result.target, detail: `1 hora · ${ingredients} ingrediente(s) · descontar mesmo na falha.`
  });
}

const projectTypes = [["basic", "Basic Item"], ["weapon", "Weapon"], ["apparel", "Apparel"], ["vehicle", "Vehicle"], ["jacket", "Battle Jacket"]];
const specialties = { basic: "Basic Item", weapon: "Weapons", apparel: "Apparel", vehicle: "Vehicles", jacket: "Vehicles" };
const gearTypes = { basicItem: "basic", weapon: "weapon", apparel: "apparel" };

function actorAdventureAbilities(actor, sheet = actor.sheet) {
  const context = {};
  sheet?._prepareUniqueData?.(context, actor.system);
  return context.characterUniques ?? awakeningAbilities093(actor.system).abilities;
}

function materializationOptions(sheet) {
  return actorAdventureAbilities(sheet.actor, sheet).filter(ability => ability.abilityKey === "magical_materialization");
}

function materializationAdvancement(abilities, id) {
  return abilities.some(ability => ability.advancements?.some(option => option.advancementId === id));
}

async function craft(sheet) {
  const materialization = materializationOptions(sheet);
  const items = [...sheet.actor.items].filter(item => item.type === "equipment" && Object.hasOwn(gearTypes, item.system.equipmentType));
  const result = await ask("Fabricar", `
    ${field("Usar item de Equipment como referência", select("gear", [["", "Novo projeto"], ...items.map(item => [item.id, item.name])]))}
    ${field("Projeto", '<input id="project" type="text" maxlength="120">')}
    ${field("Tipo", select("project-type", projectTypes))}
    ${field("Craft DC", select("target", [["", "Escolher dificuldade"], ...craftTargets.map((dc, index) =>
      [dc, `${["Novice", "Apprentice", "Qualified", "Expert", "Master", "Grandmaster"][index]} (${dc})`])]))}
    <label><input id="tech" type="checkbox"> [Tech]</label>
    ${field("Perícia para Basic Item", select("skill", [["crafting", "Craft"], ["medicine", "[Medicine]"], ["cooking", "[Food]"]]))}
    ${materialization.length ? field("Magical Materialization", select("materialization", [
      ["", "Não usar"], ["skill", "Use Magic · tempo normal"], ["accelerated", "Use Magic · 1 minuto"]
    ])) : ""}
    ${materializationAdvancement(materialization, "power_builder")
      ? '<label><input id="power-builder" type="checkbox"> Power Builder · usar Force neste teste</label>' : ""}
    <label><input id="blueprint" type="checkbox"> Blueprint da receita disponível</label>
    <p>1 uso por sessão. Confirme tempo e materiais com o mestre. O teste registra o resultado no chat.</p>`, html => ({
      name: String(html.find("#project").val() || "").trim(),
      type: html.find("#project-type").val(),
      target: Number(html.find("#target").val()),
      tech: html.find("#tech").prop("checked"),
      blueprint: html.find("#blueprint").prop("checked"),
      skill: html.find("#skill").val(),
      materialization: html.find("#materialization").val(),
      powerBuilder: html.find("#power-builder").prop("checked")
    }), html => html.find("#gear").on("change", () => {
      const item = items.find(item => item.id === html.find("#gear").val());
      if (!item) return;
      const label = equipmentCraftDC(item);
      html.find("#project").val(item.name);
      html.find("#project-type").val(gearTypes[item.system.equipmentType]);
      html.find("#target").val(label.match(/\((\d+)\)$/)?.[1] || "");
      html.find("#tech").prop("checked", !!CONFIG.DBU?.basicItemsCatalog?.[item.system.basicItemKey]?.isTech);
    }), values => {
      if (!values.name) return ["#project", "Informe o nome do projeto."];
      const skill = values.type === "basic" ? values.skill : "crafting";
      if (!craftingCost093(values.type, values.target, { tech: values.tech, food: skill === "cooking" })) {
        return ["#target", "Escolha o Craft DC para este projeto."];
      }
      if (values.materialization && skill !== "crafting") {
        return ["#skill", "Magical Materialization substitui Craft por Use Magic."];
      }
      if (values.materialization === "accelerated" && !["basic", "weapon", "apparel"].includes(values.type)) {
        return ["#project-type", "A criação em 1 minuto é para itens básicos, armas e vestimentas."];
      }
      return null;
    });
  if (!result || !canUse(sheet)) return;
  let skill = result.type === "basic" ? result.skill : "crafting";
  const cost = craftingCost093(result.type, result.target, { tech: result.tech, food: skill === "cooking" });

  const system = sheet.actor.system;
  let target = result.target;
  let penalty = 0;
  let ki = 0;
  let attribute;
  const accelerated = result.materialization === "accelerated";
  let weaponSummoner = false;
  if (result.materialization) {
    const abilities = materializationOptions(sheet);
    if (!abilities.length || skill !== "crafting") {
      return ui.notifications.warn("Magical Materialization substitui Craft por Use Magic.");
    }
    skill = "use_magic";
    if (result.powerBuilder && materializationAdvancement(abilities, "power_builder")) attribute = "fo";
    if (accelerated) {
      const rules = acceleratedCraft093(target, system.baseTier || 1);
      target = rules.target;
      penalty = rules.penalty;
      ki = abilities[0].kpEffective ?? rules.ki;
      Object.assign(cost, craftingCost093(result.type, target, { tech: result.tech }), { time: rules.time });
    }
    if (result.type === "weapon" && materializationAdvancement(abilities, "weapon_summoner")) {
      const weaponGrade = craftTargets.indexOf(result.target);
      weaponSummoner = weaponGrade > 0 && sheet._calcSkillBreakdown(skill).rankNum >= weaponGrade;
    }
  }

  const specialty = skill === "crafting" ? specialties[result.type] : "";
  const detail = [
    cost.time, cost.scrap ? `${cost.scrap} Scrap` : "", cost.ingredients ? "1 ingrediente" : "",
    accelerated ? `${ki} Ki, descontar manualmente · sem Blueprint` : ""
  ].filter(Boolean).join(" · ");
  const craftingRanks = Math.max(Number(system.skills?.crafting?.rank ?? system.skills?.crafting) || 0,
    (system.skillSpecialties?.crafting || []).reduce((sum, row) => sum + (Number(row.rank) || 0), 0));
  const automatic = weaponSummoner || (!accelerated && result.blueprint) || (skill === "crafting" &&
    (craftingRanks >= 5 ? target <= 18 : craftingRanks >= 4 && target <= 14));
  return skillCheck(sheet, skill, specialty, {
    label: `Fabricar ${result.name}`, target, detail, penalty, attribute,
    successDetail: accelerated ? "Registre o item criado." : "Registre o item criado e o Blueprint.",
    automatic
  });
}

async function train(sheet) {
  const result = await ask("Treinar", `
    ${field("Objetivo", '<input id="train-goal" type="text" maxlength="160">')}
    ${field("Bônus de treino", select("train-bonus", [["", "Personalizado ou sem bônus"], ...Object.entries(trainingBonuses093).map(([key, row]) => [key, row.name])]))}
    <p id="train-bonus-effect" role="status"></p>
    ${field("Recompensa ou observações", '<textarea id="train-reward" rows="2" maxlength="500"></textarea>')}
    ${field("Duração ou combate de encerramento", '<input id="train-duration" type="text" maxlength="160">')}
    <p>O mestre aprova a recompensa e determina o encerramento do bônus.</p>`, html => {
      const bonus = trainingBonuses093[html.find("#train-bonus").val()];
      return {
        ...Object.fromEntries(["goal", "reward", "duration"].map(key => [key, String(html.find(`#train-${key}`).val() || "").trim()])),
        bonus: bonus?.name || "", effect: bonus?.effect || ""
      };
    }, html => html.find("#train-bonus").on("change", () => {
      html.find("#train-bonus-effect").text(trainingBonuses093[html.find("#train-bonus").val()]?.effect || "");
    }), values => {
      if (!values.goal) return ["#train-goal", "Informe o objetivo do treino."];
      if (!values.reward && !values.bonus) return ["#train-reward", "Escolha um bônus ou informe a recompensa."];
      if (!values.duration) return ["#train-duration", "Informe quando o treino termina."];
      return null;
    });
  if (!result || !canUse(sheet)) return;
  const history = sheet.actor.system.rules093State?.adventureTraining || [];
  await sheet.actor.update({ "system.rules093State.adventureTraining": [...history, result] });
}

async function recoverFromRest(sheet, action) {
  const actor = sheet.actor;
  const confirmed = await Dialog.confirm({
    title: action.name,
    content: `<p>${action.description}</p>
      <p>Confirme após completar ${action.time} de descanso. Limite de um uso por sessão de aventura.</p>`,
    defaultYes: false
  });
  if (!confirmed || !sheet.isEditable || !canUse(sheet)) return;
  const updates = {};
  const gains = [];
  for (const [key, label] of [["lifePoints", "LP"], ["kiPool", "KP"]]) {
    const pool = actor.system[key];
    if (!Number.isFinite(pool?.max) || !Number.isFinite(pool.value)) continue;
    const gain = Math.max(0, Math.min(pool.max - pool.value, Math.floor(pool.max / action.divisor)));
    if (gain > 0) updates[`system.${key}.value`] = pool.value + gain;
    gains.push(`${gain} ${label}`);
  }
  if (!Object.keys(updates).length) return ui.notifications.info("Nenhum LP ou KP a recuperar.");
  await actor.update(updates);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<p><strong>${action.name}</strong> · Recuperou ${gains.join(" e ")}.</p>`
  });
}

function canUse(sheet) {
  if (inCombat093(sheet.actor)) {
    ui.notifications.warn("Esta atividade está disponível fora de combate.");
    return false;
  }
  return true;
}

const running = new WeakSet();
const activities = {
  cook, craft, train,
  breather: sheet => recoverFromRest(sheet, adventureRestActions.breather),
  rest: sheet => recoverFromRest(sheet, adventureRestActions.rest)
};

export function adventureActionsForHud(actor) {
  if (!uses093(actor?.system) || inCombat093(actor)) return [];
  return adventureManeuvers093(actor.system, actorAdventureAbilities(actor), {
    skillNames: globalThis.CONFIG?.DBU?.skillsData,
    items: actor.items?.contents
  });
}

export async function runAdventureActivity(sheet, action) {
  if (!sheet?.isEditable || !uses093(sheet.actor.system) || !Object.hasOwn(activities, action)
    || running.has(sheet.actor) || !canUse(sheet)) return;
  running.add(sheet.actor);
  try {
    return await activities[action](sheet);
  } finally {
    running.delete(sheet.actor);
  }
}

export function bindAdventureActivities(sheet, html) {
  if (!sheet.isEditable || !uses093(sheet.actor.system)) return;
  html.on("click", "[data-adventure-activity]", async event => {
    event.preventDefault();
    await runAdventureActivity(sheet, event.currentTarget.dataset.adventureActivity);
  });
  html.on("change", "[data-adventure-hunger]", async event => {
    const stage = Number(event.currentTarget.value);
    if ([0, 1, 2, 3].includes(stage)) await sheet.actor.update({ "system.hungerStage": stage });
  });
}
