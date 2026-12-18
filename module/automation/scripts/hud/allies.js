import { areAllies as areTeamAllies, getCombatantTeam } from "../combat-teams.js";
import { actorIdentity, combatantForIdentity, tokenForActor } from "../core/token-identity.js";
import { esc, number, percent, safeCall } from "./helpers.js";

function actorOwnedByPlayer(actor, user) {
  if (!actor || !user || user.isGM) return false;
  try {
    const level = Number(actor.ownership?.[user.id] ?? actor.permission?.[user.id] ?? 0);
    return user.character?.id === actor.id || level >= 3;
  } catch {
    return user.character?.id === actor?.id;
  }
}

export function alliedActorEntries(subjectActor, selectedToken = null) {
  const sceneTokens = Array.from(canvas?.tokens?.placeables || []);
  const subjectToken = selectedToken || tokenForActor(subjectActor);
  const subjectKey = actorIdentity(subjectActor, subjectToken);
  const combat = game.combat;
  const subjectCombatant = safeCall(() => combatantForIdentity(subjectActor, subjectToken, combat), null, "combatant lookup");
  const subjectTeam = safeCall(() => getCombatantTeam(subjectCombatant), "", "team lookup");

  // During an Encounter, use the same relation as combat reactions.
  if (combat && subjectCombatant) {
    const seen = new Set();
    const result = [];
    const combatants = Array.from(combat.combatants?.contents || combat.combatants || []);

    for (const combatant of combatants) {
      if (combatant.id === subjectCombatant.id) continue;

      const combatTokenId = combatant.tokenId || combatant.token?.id || null;
      const token = combatTokenId
        ? sceneTokens.find(entry => entry?.id === combatTokenId || entry?.document?.id === combatTokenId) || null
        : tokenForActor(combatant?.actor);
      const team = getCombatantTeam(combatant);
      const allied = subjectTeam && team
        ? subjectTeam === team
        : areTeamAllies(subjectToken || subjectCombatant.token, token || combatant.token, combat);
      if (!allied) continue;
      const actor = token?.actor || combatant?.actor;
      if (!actor) continue;
      const key = actorIdentity(actor, token);
      if (!key || key === subjectKey || seen.has(key)) continue;

      // Não usar outra cópia da mesma ficha como fallback do Token do Combatant.
      if (canvas?.ready && sceneTokens.length && !token) continue;
      if (!game.user?.isGM && token?.document?.hidden) continue;

      seen.add(key);
      result.push({ actor, token, user: null, team });
    }

    return result;
  }

  // Outside the Encounter, show player characters present in the scene.
  const users = Array.from(game.users?.contents || game.users || []).filter(user => !user?.isGM);
  const seen = new Set();
  const result = [];

  for (const user of users) {
    let actor = user?.character || null;
    if (!actor) {
      actor = (game.actors?.contents || []).find(candidate => actorOwnedByPlayer(candidate, user)) || null;
    }
    if (!actor || actorIdentity(actor) === subjectKey || seen.has(actorIdentity(actor))) continue;

    const token = sceneTokens.find(entry => entry?.actor?.id === actor.id) || null;
    if (canvas?.ready && sceneTokens.length && !token) continue;
    if (!game.user?.isGM && token?.document?.hidden) continue;
    if (subjectToken && token && !areTeamAllies(subjectToken, token, combat)) continue;

    seen.add(actorIdentity(token?.actor || actor, token));
    result.push({ actor: token?.actor || actor, token, user });
  }

  return result;
}

export function allyRows(subjectActor, preparedEntries = null) {
  const entries = Array.isArray(preparedEntries) ? preparedEntries : alliedActorEntries(subjectActor);
  if (!entries.length) {
    return `<div class="dbu-hud-allies-empty"><i class="fas fa-user-friends"></i><span>Nenhum aliado na cena</span></div>`;
  }

  return entries.map(({ actor }) => {
    const lp = {
      value: number(actor.system?.lifePoints?.value, 0),
      max: number(actor.system?.lifePoints?.max, 0)
    };
    const pct = percent(lp.value, lp.max);
    const low = pct <= 25;
    const down = lp.max > 0 && lp.value <= 0;
    return `<div class="dbu-hud-ally${low ? " low" : ""}${down ? " down" : ""}" title="${esc(actor.name)} · LP ${esc(lp.value)} / ${esc(lp.max)}">
      <img src="${esc(actor.img || "icons/svg/mystery-man.svg")}" alt="${esc(actor.name)}">
      <div class="dbu-hud-ally-copy">
        <strong>${esc(actor.name)}</strong>
        <div class="dbu-hud-ally-bar"><span style="width:${pct}%"></span></div>
      </div>
    </div>`;
  }).join("");
}
