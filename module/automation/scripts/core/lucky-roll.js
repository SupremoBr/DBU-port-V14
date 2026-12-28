import { Dialog } from "../../../helpers/foundry-compat.mjs";
import { talentActive } from "../../../rules/character-options-v093.mjs";
import { roundKey } from "../../../rules/racial-resources-v093.mjs";
import { sendRequest, listenRequests } from "./authorized-request.js";
import { sceneCombat } from "./token-identity.js";
import { ownerFor } from "./transformation-decision.js";

const path = "system.rules093State.luckyRound";
const pending = new Map();
const rolling = new WeakSet();
const choiceTimeoutMs = 18000;

function chooseDie(title, faces, remote) {
  const config = {
    title: `Lucky · ${title}`,
    content: `<div class="dbua-system-dialog-content"><label>D10 para rerrolar
      <select id="dbu-lucky-die">${faces.map((face, i) => `<option value="${i}">Dado ${i + 1} · ${face}</option>`).join("")}</select></label></div>`,
    buttons: {
      reroll: {label:"Usar Lucky", callback:html=>Number(html.find("#dbu-lucky-die").val())},
      keep: {label:"Manter resultado",callback:()=>null}
    },
    default:"keep",
    close:()=>null
  };
  if (!remote?.messageId) return Dialog.wait(config);
  return new Promise(resolve => {
    let timeout;
    let settled = false;
    const settle = choice => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      Hooks.off("deleteChatMessage", hook);
      resolve(choice);
    };
    const expire = () => {
      settle(null);
      void Promise.resolve().then(()=>dialog.close()).catch(error=>console.warn("DBU | Fechar Lucky",error));
    };
    const hook = Hooks.on("deleteChatMessage", (message, options, senderId) => {
      if (message.id === remote.messageId && senderId === remote.gmId) expire();
    });
    const dialog = new Dialog({
      ...config,
      buttons: Object.fromEntries(Object.entries(config.buttons).map(([key,button]) => [
        key, {...button, callback: html => settle(button.callback(html))}
      ])),
      close:()=>settle(null)
    });
    timeout = setTimeout(expire, choiceTimeoutMs);
    dialog.render(true);
  });
}

export function registerLuckyRolls() {
  listenRequests("lucky-choice", async ({id, title, faces}, sender, message) => {
    if (!sender.isGM || !["Strike","Wound","Dodge","Stress Test","Perícia","Clash","Pressure Check","Healing Surge","Steadfast","Legend Realized"].includes(title)
      || !Array.isArray(faces) || !faces.length || !faces.every(face=>Number.isInteger(face) && face>=1 && face<=10)) return;
    const choice = await chooseDie(title, faces, {messageId:message?.id, gmId:sender.id});
    await sendRequest("lucky-answer", {id, choice}, sender.id);
  });
  listenRequests("lucky-answer", ({id, choice}, sender) => {
    const request = pending.get(id);
    if (request?.owner === sender.id) request.resolve(choice);
  });
}

async function decision(actor, title, faces, request) {
  // A delegated roll already checked ownership. Prefer the requester if still
  // authorized, so the same Lucky prompt can renew that client's reply window.
  const requester = game.user.isGM && request && game.users?.get?.(request.ownerId);
  const delegated = requester?.active && actor.testUserPermission?.(requester, "OWNER");
  const owner = delegated ? requester : game.user.isGM ? ownerFor(actor) : null;
  if (!owner || owner.id === game.user.id) return chooseDie(title, faces);
  const id = foundry.utils.randomID();
  let timer;
  const answer = new Promise(resolve => {
    pending.set(id, {owner:owner.id, resolve});
    timer = setTimeout(()=>resolve(null), choiceTimeoutMs);
  });
  try {
    const message = await sendRequest("lucky-choice", {id, title, faces, ...(delegated ? {combatRequestId:request.id} : {})}, owner.id);
    return await answer.finally(()=>message.delete?.().catch(()=>{}));
  } finally {
    clearTimeout(timer);
    pending.delete(id);
  }
}

export async function luckyRoll(actor, roll, title, combat, {request, canReroll = () => true} = {}) {
  if (!canReroll() || !talentActive(actor.system,"r093_lucky") || rolling.has(actor) || typeof roll._evaluateTotal !== "function") return roll;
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
    const index = await decision(actor,title,dice.map(die=>die.result.result),request);
    if (!Number.isInteger(index) || !dice[index] || key !== roundKey(actor,currentCombat())
      || actor.system.rules093State?.luckyRound === key || !canReroll()) return roll;
    const replacement = await new Roll("1d10").evaluate();
    if (!canReroll() || key !== roundKey(actor,currentCombat())) return roll;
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
