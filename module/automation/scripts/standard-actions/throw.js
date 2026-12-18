import { Dialog } from "../../../helpers/foundry-compat.mjs";
import { unsetAutomationFlag } from "../../migration.mjs";
import { getTerrainLiftState } from "../maneuvers.js";
import {
  MODULE_ID, actorFromContext, baseTier, canControl, clampInt, esc, gridDistanceSquares,
  meleeSquares, num, postRuleCard, roundUses, targetOne, tokenFromContext
} from "./core.js";
import { recordStandardAction } from "./economy.js";

export function collisionDamage(hardness, bt) {
  const h = clampInt(hardness, 0, 4);
  return (1 + 2 * h) * Math.max(1, bt);
}

export async function throwManeuver(context = {}) {
  let actor = actorFromContext(context);
  if (!actor || !canControl(actor)) return ui.notifications.warn("DBU Throw: selecione seu personagem.");

  // Synthetic Actors podem guardar a flag do Terrain Lift no Token Actor.
  // Se o Token do contexto estiver carregando a Feature, ele passa a ser a fonte do Throw.
  const contextToken = tokenFromContext(context, actor);
  const tokenActor = contextToken?.actor || null;
  const actorTerrain = getTerrainLiftState(actor);
  const tokenTerrain = tokenActor ? getTerrainLiftState(tokenActor) : null;
  if (!actorTerrain && tokenTerrain) actor = tokenActor;

  if (roundUses(actor, "throw") > 0) return ui.notifications.warn(`${actor.name}: Throw já usado neste Round.`);
  const terrain = getTerrainLiftState(actor);
  if (!terrain) {
    return postRuleCard(actor, "Throw Maneuver", "Nenhuma Feature do Terrain Lift está sendo carregada. O Throw automático desta etapa usa a Feature carregada pelo Terrain Lift. Basic Items/Weapons permanecem como resolução assistida e serão conectados ao inventário depois.");
  }

  const sourceChoice = await Dialog.wait({
    title: `${actor.name} — Throw`,
    content: `<div class="dbua-system-dialog-content"><div class="combat-panel combat-conditions-panel"><div class="section-header"><span><i class="fas fa-people-arrows-left-right"></i> Throw Maneuver</span><span>1/Round · 1 Action</span></div><div class="combat-panel-body"><p>Feature disponível para Throw:</p><div class="dbua-state-readonly active" style="margin:8px 0"><i class="fas fa-mountain"></i><span><small>Terrain Lift</small><b>${esc(terrain.label || "Feature")} · Hardness ${esc(terrain.hardness)} · Shield ${esc(terrain.shieldReduction ?? 5 * terrain.hardness)}</b></span></div><p class="dbua-system-note">Ao confirmar, esta Feature será usada no Attack Core. Se o ataque for declarado, ela deixa de ser carregada e o Terrain Shield termina conforme a resolução do Throw.</p></div></div></div>`,
    buttons: {
      terrain: { icon: '<i class="fas fa-mountain"></i>', label: "Arremessar Terrain Lift", callback: () => "terrain" },
      cancel: { label: "Cancelar", callback: () => null }
    },
    default: "terrain",
    close: () => null
  }, { width: 520, classes: ["dbu-old", "sheet", "dbua-system-dialog"] });
  if (sourceChoice !== "terrain") return null;

  const targetToken = targetOne({ ...context, actor }, "Throw");
  if (!targetToken) return null;
  const attackApi = globalThis.DBUAutomation?.attack;
  if (typeof attackApi !== "function") return ui.notifications.error("DBU Throw: Attack Core indisponível.");

  const actorToken = tokenFromContext(context, actor);
  const dist = gridDistanceSquares(actorToken, targetToken);
  const longRange = dist >= Math.max(1, num(actor.system?.status?.longRangeNumeric, 9));
  const refs = foundry.utils.deepClone(actor.system?.attackRefs || []);
  const syntheticId = Math.max(0, ...refs.map(r => num(r?.id, 0))) + 100000 + Math.floor(Math.random() * 1000);
  const marker = `DBUA_THROW_${foundry.utils.randomID(8)}`;
  refs.push({
    id: syntheticId,
    name: `Throw — ${terrain.label || "Feature"} H${terrain.hardness}`,
    foundation: "Physical",
    profile: "Simple",
    extraProfile: "",
    targetRange: Math.max(0, Math.ceil(dist)),
    inMelee: dist <= meleeSquares(actor),
    energyCharges: 0,
    kiWager: 0,
    powerShot: 0,
    miscStrike: "",
    miscWound: "",
    miscDodge: "",
    miscBonuses: "",
    weaponEquipped: "",
    weaponCheckbox: false,
    offHand: "",
    offHandCheckbox: false,
    description: marker
  });
  await actor.update({ "system.attackRefs": refs });
  const index = refs.length - 1;
  const h = clampInt(terrain.hardness, 1, 4);
  const bonus = collisionDamage(h, baseTier(actor));
  // O prep nativo classifica qualquer Physical sem Weapon como "Unarmed".
  // Throw usa Simple Profile, mas não deve herdar bônus específicos de Unarmed
  // apenas por a Feature não ser uma Weapon. Neutralizamos esses aptitudes aqui.
  const unarmedStrike = Math.trunc(num(actor.system?.aptitudes?.unarmedStrike, 0));
  const unarmedWound = Math.trunc(num(actor.system?.aptitudes?.unarmedWound, 0));
  const strikeParts = [];
  if (!longRange) strikeParts.push("-1(bT)");
  if (unarmedStrike) strikeParts.push(`${-unarmedStrike >= 0 ? "+" : ""}${-unarmedStrike}`);
  const woundDefault = unarmedWound ? `${-unarmedWound >= 0 ? "+" : ""}${-unarmedWound}` : "";
  let result = null;
  try {
    result = await attackApi({
      actor,
      token: actorToken,
      __dbuaActionValidated: true,
      effectiveType: context?.effectiveType || "standard",
      target: targetToken,
      sourceKey: `ref_${index}`,
      attackMode: "throw",
      standardActionKey: "throw",
      dialogTitle: `Throw — ${terrain.label || "Feature"} H${h}`,
      strikeExtraDefault: strikeParts.join(""),
      woundExtraDefault: woundDefault,
      wagerMaxOverride: Math.ceil(Math.max(0, num(actor.system?.kiPool?.value, 0)) / 4),
      flatDamageBonus: bonus,
      flatDamageLabel: `Collision H${h}`,
      throwHardness: h,
      throwFeatureLabel: terrain.label || "Feature",
      throwTerrainState: foundry.utils.deepClone(terrain)
    });
    if (result !== null && result !== undefined) {
      await unsetAutomationFlag(actor, MODULE_ID, "terrainLiftState").catch(() => {});
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="dbu-attack-roll"><div class="dbu-card-body"><div class="dbu-defend-guide"><b>Throw — ${esc(terrain.label || "Feature")} H${h}:</b> a Feature deixou de ser carregada e o Terrain Shield foi encerrado. <b>Se acertar</b>, ela cai em uma Square adjacente ao alvo escolhida pelo arremessador. <b>Se errar</b>, continua além do alvo e o ARC escolhe a Square final. O posicionamento físico da Feature permanece manual nesta versão.</div></div></div>`
      });
    }
  } finally {
    // Remove somente a ref sintética, preservando qualquer alteração legítima feita
    // pelo jogador enquanto a janela estava aberta.
    const current = foundry.utils.deepClone(actor.system?.attackRefs || []);
    const filtered = current.filter(r => !(num(r?.id, -1) === syntheticId && String(r?.description || "").includes(marker)));
    if (filtered.length !== current.length) await actor.update({ "system.attackRefs": filtered });
  }
  return result;
}

export async function toss(context = {}) {
  const actor = actorFromContext(context);
  if (!actor) return ui.notifications.warn("DBU Toss: selecione seu personagem.");
  if (roundUses(actor, "toss") > 0) return ui.notifications.warn(`${actor.name}: Toss já usado neste Round.`);
  await recordStandardAction(actor, { type: "toss", dbuStandardKey: "toss", actionCost: 1, kiCost: 0, description: "Toss (assistido)" });
  return postRuleCard(actor, "Toss Maneuver", "Standard · 1/Round · 1 Action. Entregue/arremesse um Basic Item, Accessory, Weapon ou Apparel para outro personagem. O receptor faz Apprentice Perception; sucesso recebe o item, falha faz o item passar e ficar perdido. <br><br><b>v1.8.1:</b> gasto registrado; a transferência de inventário permanece assistida para não alterar itens sem confirmação.");
}
