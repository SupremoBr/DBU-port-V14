import { Dialog } from "../../../helpers/foundry-compat.mjs";
import { talentActive } from "../../../rules/character-options-v093.mjs";
import { roundKey } from "../../../rules/racial-resources-v093.mjs";
import { sendRequest, listenRequests } from "./authorized-request.js";
import { sceneCombat } from "./token-identity.js";
import { ownerFor } from "./transformation-decision.js";

const path = "system.rules093State.luckyRound";
const pending = new Map();
const rolling = new WeakSet();

function chooseDie(title, faces) {
  return Dialog.wait({
    title: `Lucky · ${title}`,
    content: `<div class="dbua-system-dialog-content"><label>D10 para rerrolar
      <select id="dbu-lucky-die">${faces.map((face, i) => `<option value="${i}">Dado ${i + 1} · ${face}</option>`).join("")}</select></label></div>`,
    buttons: {
      reroll: {label:"Usar Lucky", callback:html=>Number(html.find("#dbu-lucky-die").val())},
      keep: {label:"Manter resultado",callback:()=>null}
    },
    default:"keep",
    close:()=>null
  });
}

export function registerLuckyRolls() {
  listenRequests("lucky-choice", async ({id, title, faces}, sender) => {
    if (!sender.isGM || !["Strike","Wound","Dodge","Stress Test","Perícia","Clash","Pressure Check","Healing Surge","Steadfast","Legend Realized"].includes(title)
      || !Array.isArray(faces) || !faces.length || !faces.every(face=>Number.isInteger(face) && face>=1 && face<=10)) return;
    const choice = await chooseDie(title, faces);
    await sendRequest("lucky-answer", {id, choice}, sender.id);
  });
  listenRequests("lucky-answer", ({id, choice}, sender) => {
    const request = pending.get(id);
    if (request?.owner === sender.id) request.resolve(choice);
  });
}

async function decision(actor, title, faces) {
  const owner = game.user.isGM ? ownerFor(actor) : null;
  if (!owner || owner.id === game.user.id) return chooseDie(title, faces);
  const id = foundry.utils.randomID();
  let timer;
  const answer = new Promise(resolve => {
    pending.set(id, {owner:owner.id, resolve});
    timer = setTimeout(()=>resolve(null), 18000);
  });
  try {
    const message = await sendRequest("lucky-choice", {id,title,faces}, owner.id);
    return await answer.finally(()=>message.delete?.().catch(()=>{}));
  } finally {
    clearTimeout(timer);
    pending.delete(id);
  }
}

export async function luckyRoll(actor, roll, title, combat) {
  if (!talentActive(actor.system,"r093_lucky") || rolling.has(actor) || typeof roll._evaluateTotal !== "function") return roll;
  const currentCombat = () => combat ?? (actor.token?.parent?.id ? sceneCombat(actor.token.parent.id) : game.combat);
  const key = roundKey(actor,currentCombat());
  if (actor.system.rules093State?.luckyRound === key) return roll;
  const dice = (roll.dice || []).flatMap(die => {
    if (die.faces !== 10 || die.method === "manual") return [];
    const modifiers = die.modifiers || [];
    const keepHighest = modifiers.length === 1 && /^kh1?$/.test(modifiers[0]);
    if (modifiers.length && !keepHighest) return [];
    return die.results.filter(result => Number.isInteger(result.result) && (keepHighest || result.active !== false))
      .map(result => ({result, die, keepHighest}));
  });
  if (!dice.length) return roll;
  rolling.add(actor);
  try {
    const index = await decision(actor,title,dice.map(die=>die.result.result));
    if (!Number.isInteger(index) || !dice[index] || key !== roundKey(actor,currentCombat())
      || actor.system.rules093State?.luckyRound === key) return roll;
    const replacement = await new Roll("1d10").evaluate();
    await actor.update({[path]:key});
    // Keep the selected term and every other die, then recalculate the formula.
    const {result, die, keepHighest} = dice[index];
    result.result = replacement.total;
    if (keepHighest) {
      const highest = die.results.reduce((best, next) => next.result > best.result ? next : best);
      for (const entry of die.results) {
        entry.active = entry === highest;
        entry.discarded = entry !== highest;
      }
    }
    function refreshTotal(current) {
      for (const term of current.terms || []) {
        if (typeof term.roll?._evaluateTotal === "function") refreshTotal(term.roll);
      }
      current._total = current._evaluateTotal();
    }
    refreshTotal(roll);
    return roll;
  } finally {
    rolling.delete(actor);
  }
}
