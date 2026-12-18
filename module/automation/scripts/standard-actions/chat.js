import { turnId093 } from "../../../rules/priority-maneuvers-v093.mjs";
import { readAutomationFlag } from "../../package.mjs";
import { areEnemies } from "../combat-teams.js";
import { pickGroundPoint } from "../maneuvers.js";
import { gridDistanceSquares, meleeSquares } from "./context.js";
import { registerExploitPending } from "./exploit.js";
import { respondGrappleEscape, respondSyntheticGrappleClash } from "./grapple.js";
import { finishMovement } from "./movement.js";
import { STATE_FLAG } from "./state.js";

async function checkMovementExploits(source, origin, dest, action) {
  for (const other of canvas.tokens.placeables) {
    if (!other.actor || !areEnemies(source, other, game.combat)) continue;
    const range = meleeSquares(other.actor);
    if (gridDistanceSquares({ center: origin }, other) <= range && gridDistanceSquares({ center: dest }, other) > range) {
      await registerExploitPending(other.actor, {
        sourceActor: source.actor, sourceToken: source, recipientToken: other,
        reason: action.rapid ? "Rapid Movement" : "Movement"
      });
    }
  }
}

function bindGrappleResponse(button, key, respond, missing, failure) {
  button.addEventListener("click", async event => {
    event.preventDefault();
    const pendingId = button.dataset[key];
    const actors = [
      ...(game.actors?.contents || []),
      ...(canvas?.tokens?.placeables || []).map(token => token.actor).filter(Boolean)
    ];
    const actor = actors.find(candidate => readAutomationFlag(candidate, `${STATE_FLAG}.pendingActions.${pendingId}`));
    if (!actor) return ui.notifications.warn(missing);
    button.disabled = true;
    try {
      await respond(actor, pendingId, button.dataset.dbuaChoice);
    } catch (error) {
      console.error("DBU Standard | Grapple", error);
      ui.notifications.error(error?.message || failure);
    } finally {
      button.disabled = false;
    }
  });
}

export function bindManeuverChat(_message, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  root?.querySelectorAll?.("[data-dbu-finish-move]").forEach(button => {
    const token = canvas.tokens?.get(button.dataset.tokenId);
    if (!token?.actor?.isOwner) { button.remove(); return; }
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await finishMovement(token, button.dataset.dbuFinishMove, turnId093, pickGroundPoint, checkMovementExploits);
      } finally {
        button.disabled = false;
      }
    });
  });
  root?.querySelectorAll?.("[data-dbua-grapple-escape]").forEach(button => {
    bindGrappleResponse(button, "dbuaGrappleEscape", respondGrappleEscape,
      "A pendência de escape não foi encontrada.", "Falha ao responder ao escape.");
  });
  root?.querySelectorAll?.("[data-dbua-grapple-clash]").forEach(button => {
    bindGrappleResponse(button, "dbuaGrappleClash", respondSyntheticGrappleClash,
      "O Grapple Check pendente não foi encontrado.", "Falha ao responder ao Grapple Check.");
  });
}
