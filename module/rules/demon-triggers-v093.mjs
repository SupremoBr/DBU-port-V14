import { onRenderChatMessage } from "../helpers/foundry-compat.mjs";
import { inCombat093 } from "./actions-v093.mjs";
import { failedPressureThreshold093, pressureAvailable, pressureChoices093, pressureTiming093, pressureTimingMatches093, promptPressureCheck093, racialResourceView093, resolutionOwner, rollPressure093, roundKey, useMakyanPower093 } from "./racial-resources-v093.mjs";

const scope = "DBU-MRR-OLD";
const flag = "demonTrigger093";
const pending = new Set();

export async function offerDemonTrigger093(actor, source, combat, trigger, threshold = "") {
  if (!actor || !combat || !inCombat093(actor, combat)) return;
  const timing = pressureTiming093(actor, combat);
  const view = racialResourceView093(actor, combat);
  if (source === "makyan" ? !view.makyanPower || !view.canUseMakyanPower : !pressureAvailable(actor,source,combat)) return;
  const owner = resolutionOwner(actor);
  if (!owner) return;
  if (source === "attack" && (game.user.isGM || owner.id === game.user.id)
      && !pressureChoices093(actor,combat).length) {
    if (await rollPressure093(actor,source,{trigger},combat,timing)) return;
  }
  if (!pressureTimingMatches093(actor, combat, timing)) return;
  const label = {
    attack:"Pressure Check · Após atacar",
    defense:"Demonic Resilience · Ao ser alvo de ataque",
    steadfast:"Demonic Resilience · Após falhar Steadfast",
    makyan:"Makyan · Ganhar 1 Demonic Power"
  }[source];
  return ChatMessage.create({
    speaker:ChatMessage.getSpeaker({actor}),
    whisper:[owner.id],
    content:`<div class="dbu-attack-roll"><h3 class="dbu-attack-title">${label}</h3>
      <div class="dbu-card-body"><button type="button" data-dbu-demon-trigger>${source === "makyan" ? "Ganhar Power" : "Rolar Pressure Check"}</button></div></div>`,
    flags:{[scope]:{[flag]:{actorUuid:actor.uuid,source,trigger,threshold,...timing}}}
  });
}

export function registerDemonTriggerCards() {
  onRenderChatMessage((message,html) => {
    const data = message.getFlag?.(scope,flag);
    const button = (html?.[0] ?? html)?.querySelector?.("[data-dbu-demon-trigger]");
    if (!data || !button) return;
    button.addEventListener("click",async () => {
      if (pending.has(message.id)) return;
      const actor = await fromUuid(data.actorUuid);
      const combat = game.combats?.get?.(data.combatId) || (game.combat?.id === data.combatId ? game.combat : null);
      if ((!actor?.isOwner && !game.user.isGM) || !actor || !combat || roundKey(actor,combat) !== data.round ||
          (data.source !== "steadfast" && !pressureTimingMatches093(actor, combat, data)) ||
          (data.source === "steadfast" && !failedPressureThreshold093(actor.system,data.threshold))) {
        return ui.notifications.info("O gatilho demoníaco expirou.");
      }
      if (pending.has(message.id)) return;
      pending.add(message.id);
      button.disabled = true;
      try {
        if (data.source === "makyan") {
          if (!await useMakyanPower093(actor,combat)) ui.notifications.info("Makyan já usado nesta rodada ou encontro.");
        } else {
          // Steadfast's card can be opened later in the same round. Once the
          // dialog opens, the choice is tied to its opening turn.
          const timing = data.source === "steadfast" ? pressureTiming093(actor, combat) : data;
          await promptPressureCheck093(actor,data.source,combat,{trigger:data.trigger,threshold:data.threshold,timing});
        }
      } finally {
        pending.delete(message.id);
        button.disabled = false;
      }
    });
  });
}
