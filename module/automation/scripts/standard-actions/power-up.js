import { offerDemonTrigger093 } from "../../../rules/demon-triggers-v093.mjs";
import { holdingState, holdingPath, holdingCount, holdingCountForRules, hasHoldingForm, holdingTransition } from "../../../rules/holding-back-effects-v093.mjs";
import { Dialog } from "../../../helpers/foundry-compat.mjs";
import { adaptationGain093 } from "../../../rules/bio-android-v093.mjs";
import { ACTION_WINDOW_DIALOG_OPTIONS, renderActionWindow } from "../ui/action-windows.js";
import { gmOrOwnerUpdate } from "./authority.js";
import { syncGeneratedBuff, timedEffects } from "./buffs.js";
import {
  MODULE_ID, POWER_BUFF_MARKER, STATE_FLAG, actorFromContext, allText, canControl,
  collectModifiers, esc, getCurrentRoundData, inActiveCombat, num, roundTrackingMeta
} from "./core.js";
import { standardActionBudget } from "./economy.js";

export function powerUpRules(actor) {
  let maxStacks = 2 + Math.max(0, Math.trunc(num(actor?.system?.aptitudes?.maxPowerStacksBonus, 0)));
  let gain = 1;
  const activeTransformations = (actor?.system?.transformations || []).filter(t => t?.active);
  const text = allText(activeTransformations).join("\n");

  // Charge Up [Passive] — DBU 0.9.2. No DBU-MRR-OLD 0.9.2 esse
  // efeito aparece como condicional textual e não é materializado no aptitude,
  // então somamos tanto o máximo quanto o ganho aqui.
  if (/increase your maximum amount of power stacks and the amount gained from the power up maneuver by 1/i.test(text)) {
    maxStacks += 1;
    gain += 1;
  }

  const ext = collectModifiers(actor, "powerUp");
  maxStacks += num(ext.maxStacksBonus, 0);
  gain += num(ext.gainBonus, 0);
  return {
    maxStacks: Math.max(1, Math.trunc(maxStacks)),
    gain: Math.max(1, Math.trunc(gain)),
    maxUses: Math.max(1, Math.trunc(num(ext.maxUses, 2)))
  };
}

async function syncPowerBuff(actor, stacks) {
  const buffs = syncGeneratedBuff(actor.system?.customBuffs, POWER_BUFF_MARKER, {
    effect: "Combat Rolls",
    T: Math.max(0, Math.trunc(stacks)),
    name: "Power (DBU Automation)"
  });
  await actor.update({ "system.customBuffs": buffs });
}

function generatedBuffT(actor, marker) {
  const row = (actor?.system?.customBuffs || []).find(b => String(b?.notes || "").includes(marker));
  return row ? Math.trunc(num(row.T, 0)) : 0;
}

export async function ensurePowerBuff(actor) {
  if (!actor) return false;
  const stacks = Math.max(0, Math.trunc(num(actor.system?.tracking?.powerStacks, 0)));
  if (generatedBuffT(actor, POWER_BUFF_MARKER) === stacks) return false;
  if (!game.user?.isGM && !actor.isOwner) return false;
  await syncPowerBuff(actor, stacks);
  return true;
}

function powerRows(cts) {
  const rows = [];
  for (const round of (cts.rounds || [])) {
    for (let i = 0; i < (round.actions || []).length; i++) {
      const a = round.actions[i];
      if (a?.type === "power-up") rows.push({ round, index: i, row: a });
    }
  }
  return rows;
}

function activePowerRows(cts) {
  const current = num(cts.currentRound, cts.rounds?.length || 1);
  return powerRows(cts).filter(x => num(x.round?.roundNumber, 0) >= current - 1);
}

export async function powerUp(context = {}) {
  const actor = actorFromContext(context);
  if (!actor || !canControl(actor)) return ui.notifications.warn("DBU Power Up: selecione seu personagem.");
  const { cts, round } = getCurrentRoundData(actor);
  const free = ["warmPending","restrainedPending"].includes(context.holdingFollowUp) && holdingState(actor.system)[context.holdingFollowUp];
  const costLabel = free ? "Fora de sequência · 0 Ações" : "1 Action";
  const rules = powerUpRules(actor);
  const state = holdingState(actor.system);
  const candidates = ["base","enthusiast"].filter(key => inActiveCombat(actor) && !holdingCountForRules(actor.system)
    && hasHoldingForm(actor.system,key) && !state[key+"PowerUsed"]);
  const release = inActiveCombat(actor) && holdingCount(actor.system)>0
    && hasHoldingForm(actor.system,"restrained") && !state.restrainedHealUsed;
  const useRows = inActiveCombat(actor)
    ? (round.actions || []).filter(a => !a?.dbuOutsideCombat && (a?.dbuPowerUpUse === true || (a?.type === "power-up" && !a?.dbuExtraPowerStack)))
    : [];
  if (useRows.length >= rules.maxUses) return ui.notifications.warn(`${actor.name}: Power Up já usado ${rules.maxUses}/${rules.maxUses} neste Round.`);

  let activeRows = activePowerRows(cts);
  let stacks = Math.max(0, num(actor.system?.tracking?.powerStacks, activeRows.length));
  let timers = timedEffects(actor);
  const atMax = stacks >= rules.maxStacks;
  const canRefresh = stacks > 0;

  const usesText = inActiveCombat(actor) ? `${useRows.length}/${rules.maxUses} neste Round` : "Livre fora de Encounter";
  const budget = standardActionBudget(actor);
  const previewPower = refresh => {
    const before = Math.max(0, stacks - (refresh && canRefresh ? 1 : 0));
    const added = Math.min(rules.gain, Math.max(0, rules.maxStacks-before));
    return before + added;
  };
  const windowContent = renderActionWindow({
    actorName:actor.name,actionName:"POWER UP",icon:"fas fa-fire",
    portrait:actor.img,type:"STANDARD MANEUVER",
    description:"Concentre seu poder e aumente temporariamente seus Power Stacks, respeitando os limites do personagem.",
    status: inActiveCombat(actor)?"Disponível durante Encounter":"Livre fora de Encounter",
    statusTone:"green",cost:costLabel,usage:usesText,conditions:"Max Power Stacks",
    current:[
      {label:"Power atual",value:`${stacks}/${rules.maxStacks}`,icon:"fas fa-signal"},
      {label:"Usos neste Round",value:usesText,icon:"fas fa-history"},
      {label:"Actions registradas",value:inActiveCombat(actor)?`${budget.spent}/${budget.limit}`:"Fora de Encounter",icon:"fas fa-running"}
    ],
    effects:[
      {label:"Ganho deste uso",value:`+${rules.gain} stack${rules.gain===1?"":"s"} (máx. permitido)`,tone:"orange",icon:"fas fa-fire"},
      {label:"Bônus de Capacity",value:"¼ Max Capacity por stack",icon:"fas fa-gauge-high"},
      {label:"Combat Rolls",value:"+1(T) por stack",icon:"fas fa-dice-d20"}
    ],
    preview:[
      {label:"Power após executar",valueHTML:`<strong data-dbua-power-preview>${previewPower(atMax)}/${rules.maxStacks}</strong>`,tone:"orange",icon:"fas fa-angle-double-right"},
      {label:"Bônus total de Combat Rolls",valueHTML:`<strong data-dbua-power-rolls>+${previewPower(atMax)}(T)</strong>`,icon:"fas fa-dice-d20"},
      {label:"Custo registrado",value:inActiveCombat(actor)?costLabel:"Uso livre fora de Encounter",icon:"fas fa-hourglass-half"}
    ],
    extra:(canRefresh ? `<label class="dbua-aw-checkbox">
      <input id="dbua-power-refresh" type="checkbox" ${atMax?"checked":""}>
      Renovar duração: remover 1 stack antes de aplicar o Power Up</label>`:"")
      + candidates.map(key=>`<label class="dbua-aw-checkbox"><input type="checkbox" id="dbua-power-holding-${key}"> ${key==="base" ? "Base Form" : "Combat Enthusiast"} · +1 Power · 1/encontro</label>`).join("")
      + (release ? '<label class="dbua-aw-checkbox"><input type="checkbox" id="dbua-power-release"> Restrained Form · Soltar Holding Back e recuperar LP</label>' : ""),
    notes:[
      "Por stack: +¼ Max Capacity e +1(T) em Combat Rolls.",
      "Respeita o limite de usos por Round durante Encounter; livre fora de Encounter.",
      "Stacks e ganhos podem ser alterados por Traits e transformações.",
      ...(atMax?["Máximo atingido: para produzir efeito, renove uma stack antes de aplicar."]:[])
    ],
    help:"Os valores exibidos usam a ficha atual. Ao executar, o cálculo e o registro continuam sendo realizados pelo sistema de Power Up."
  });
  const result = await Dialog.wait({
    title: `${actor.name} — Power Up`,
    content: windowContent,
    render: html => {
      const box = html.find("#dbua-power-refresh");
      const updatePreview = () => {
        const next = previewPower(!!box.prop("checked"));
        html.find("[data-dbua-power-preview]").text(`${next}/${rules.maxStacks}`);
        html.find("[data-dbua-power-rolls]").text(`+${next}(T)`);
      };
      box.on("change",updatePreview);
      updatePreview();
    },
    buttons: {
      use: { icon: '<i class="fas fa-fire"></i>', label: "Power Up", callback: html => ({
        refresh: !!html.find("#dbua-power-refresh").prop("checked"),
        extraPower:candidates.filter(key=>html.find("#dbua-power-holding-"+key).prop("checked")),
        release:release && !!html.find("#dbua-power-release").prop("checked")
      }) },
      cancel: { label: "Cancelar", callback: () => null }
    },
    default: "use",
    close: () => null
  }, ACTION_WINDOW_DIALOG_OPTIONS);
  if (!result) return null;

  if (result.refresh && activeRows.length) {
    // Remove a stack mais antiga; se estiver no Round atual, remove a row extra
    // preferencialmente para não apagar o custo da Maneuver por acidente.
    activeRows.sort((a, b) => num(a.round.roundNumber) - num(b.round.roundNumber) || a.index - b.index);
    const victim = activeRows[0];
    const victimStackId = String(victim.row?.dbuPowerStackId || "");
    // Preservamos a linha no tracker para não apagar o Action Cost histórico;
    // apenas essa stack deixa de ser contada como Power ativo.
    victim.row.type = "power-up-refreshed";
    victim.row.dbuPowerRemovedForRefresh = true;
    victim.row.dbuPowerRemovedAt = Date.now();
    victim.row.description = `${victim.row.description || "Power Up"} — stack renovada/removida`;
    if (victimStackId) timers = timers.filter(t => !(t?.kind === "powerStack" && t?.stackId === victimStackId));
    stacks = Math.max(0, stacks - 1);
  }

  const room = Math.max(0, rules.maxStacks - stacks);
  const selectedPower = (result.extraPower || []).filter(key=>!holdingState(actor.system)[key+"PowerUsed"]
    && hasHoldingForm(actor.system,key) && !holdingCountForRules(actor.system));
  const gain = Math.min(rules.gain + selectedPower.length, room);
  if (gain <= 0) return ui.notifications.warn(`${actor.name}: nenhuma stack de Power pode ser adicionada; marque a opção de renovar uma stack.`);

  const useId = foundry.utils.randomID(10);
  for (let i = 0; i < gain; i++) {
    const stackId = foundry.utils.randomID(12);
    round.actions.push({
      type: "power-up",
      source: "",
      kiCost: 0,
      dkpCost: 0,
      kiWager: 0,
      description: `Power Up${i ? " — stack adicional" : ""}`,
      actionCost: i === 0 && !free ? 1 : 0,
      dbuStandardKey: "powerUp",
      ...roundTrackingMeta(actor),
      dbuPowerUpUse: i === 0,
      dbuExtraPowerStack: i > 0,
      dbuPowerUpUseId: useId,
      dbuPowerStackId: stackId
    });
    timers.push({
      id: `power:${stackId}`,
      kind: "powerStack",
      stackId,
      awaitingNextTurn: true,
      activeTurn: false,
      createdAt: Date.now()
    });
  }
  const newStacks = Math.min(rules.maxStacks, stacks + gain);
  const powerBuffs = syncGeneratedBuff(actor.system?.customBuffs, POWER_BUFF_MARKER, {
    effect: "Combat Rolls",
    T: newStacks,
    name: "Power (DBU Automation)"
  });
  const holdingChanges = {};
  for (const key of selectedPower.slice(0,Math.max(0,gain-rules.gain))) holdingChanges[holdingPath+"."+key+"PowerUsed"] = true;
  if (result.release && holdingCount(actor.system) && hasHoldingForm(actor.system,"restrained")
    && !holdingState(actor.system).restrainedHealUsed) {
    const system = actor.system;
    Object.assign(holdingChanges,holdingTransition(system,0),{
      "system.tracking.holdingBackStacks":0,
      "system.lifePoints.value":Math.min(system.lifePoints.max,system.lifePoints.value+2*(system.baseTier || 1)*holdingCount(system)),
      [holdingPath+".restrainedHealUsed"]:true
    });
  }
  await actor.update({
    ...adaptationGain093(actor, "power"),
    ...holdingChanges,
    "system.combatTabState": cts,
    "system.tracking.powerStacks": newStacks,
    "system.customBuffs": powerBuffs,
    [`flags.${MODULE_ID}.${STATE_FLAG}.timedEffects`]: timers
  });
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="dbu-attack-roll"><h3 class="dbu-attack-title"><span class="dbu-card-title-text"><i class="fas fa-fire"></i> ${esc(actor.name)} — Power Up</span></h3><div class="dbu-card-body"><div class="dbu-attack-meta"><span class="dbu-meta-chip">${costLabel}</span><span class="dbu-meta-chip">${inActiveCombat(actor) ? `${useRows.length + 1}/${rules.maxUses} Round` : "Fora de Encounter"}</span></div><div class="dbu-defend-guide"><b>Power ${newStacks}/${rules.maxStacks}</b> · Max Capacity +${newStacks * 25}% · Combat Rolls +${newStacks}(T).${result.refresh ? " Uma stack foi renovada antes do ganho." : ""}</div></div></div>`
  });
  void offerDemonTrigger093(actor,"makyan",game.combat,`power:${useId}`)
    .catch(error=>console.warn("DBU | Makyan Power",error));
  return { stacks: newStacks, gain, refreshed: !!result.refresh };
}

export async function expirePowerStack(actor, timer) {
  if (actor?.system?.aptitudes?.cannotLosePowerStacks) return { expired: false, defer: true };
  const cts = foundry.utils.deepClone(actor?.system?.combatTabState || {});
  let found = false;
  for (const round of (cts.rounds || [])) {
    for (const row of (round.actions || [])) {
      if (row?.type === "power-up" && String(row?.dbuPowerStackId || "") === String(timer?.stackId || "")) {
        row.type = "power-up-expired";
        row.dbuPowerExpired = true;
        row.dbuPowerExpiredAt = Date.now();
        row.description = `${row.description || "Power Up"} — expirado`;
        found = true;
      }
    }
  }
  const current = Math.max(0, Math.trunc(num(actor?.system?.tracking?.powerStacks, 0)));
  const next = found ? Math.max(0, current - 1) : current;
  const buffs = syncGeneratedBuff(actor.system?.customBuffs, POWER_BUFF_MARKER, {
    effect: "Combat Rolls",
    T: next,
    name: "Power (DBU Automation)"
  });
  await gmOrOwnerUpdate(actor, {
    "system.combatTabState": cts,
    "system.tracking.powerStacks": next,
    "system.customBuffs": buffs
  });
  if (found) globalThis.DBUAutomation?.renderCombatHud?.();
  return { expired: true, found };
}
