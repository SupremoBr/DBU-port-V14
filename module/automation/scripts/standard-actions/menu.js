import { Dialog } from "../../../helpers/foundry-compat.mjs";
import { favoriteIdForManeuver, hudFavorites, toggleHudFavorite } from "../hud-favorites.js";
import { getTerrainLiftState } from "../maneuvers.js";
import { getStandardFavorites, listManeuverActions, runManeuverAction } from "./catalog.js";
import {
  actorFromContext, canControl, currentGrapple, esc, inActiveCombat, num, powerUpUseCount,
  tokenFromContext
} from "./core.js";
import { actorInActiveCombat } from "./economy.js";
import { powerUpRules } from "./power-up.js";

function modeLabel(mode) {
  return { automated: "AUTOMÁTICA", contextual: "CONTEXTUAL", assisted: "ASSISTIDA", chat: "REGRA/CHAT" }[mode] || "AÇÃO";
}

export async function openStandardMenu(context = {}) {
  const actor = actorFromContext(context);
  if (!actor || !canControl(actor)) return ui.notifications.warn("DBU Standard: selecione seu personagem.");
  const token = tokenFromContext(context, actor);
  const favorites = hudFavorites(actor, token, getStandardFavorites());
  const actions = listManeuverActions("standard", actor);
  const gr = currentGrapple(actor);
  const power = Math.max(0, num(actor.system?.tracking?.powerStacks, 0));
  const rules = powerUpRules(actor);
  const terrain = getTerrainLiftState(actor);

  const rows = actions.map(a => {
    const fav = favorites.includes(favoriteIdForManeuver(a.key));
    const detail = typeof a.detail === "function" ? a.detail(actor) : "";
    let stateText = detail || "";
    if (a.key === "powerUp") stateText = inActiveCombat(actor)
      ? `Power ${power}/${rules.maxStacks} · usos ${powerUpUseCount(actor)}/${rules.maxUses}`
      : `Power ${power}/${rules.maxStacks} · fora de Encounter`;
    if (a.key === "grapple" && gr) stateText = `Em Grapple: ${gr.role}`;
    if (a.key === "throw" && terrain) stateText = `${terrain.label || "Feature"} · H${terrain.hardness} · Shield ${terrain.shieldReduction ?? 5 * terrain.hardness}`;
    return `<div class="dbua-standard-row" data-key="${esc(a.key)}">
      <button type="button" class="dbua-standard-fav ${fav ? "active" : ""}" data-dbua-standard-fav="${esc(a.key)}" title="${fav ? "Remover dos favoritos" : "Adicionar aos favoritos"}"><i class="${fav ? "fas" : "far"} fa-star"></i></button>
      <span class="dbua-standard-icon"><i class="${esc(a.icon)}"></i></span>
      <span class="dbua-standard-copy"><b>${esc(a.label)}</b><small>${esc(a.cost)} · ${esc(a.limit)}${stateText ? ` · ${esc(stateText)}` : ""}</small></span>
      <span class="dbua-standard-mode ${esc(a.mode)}">${modeLabel(a.mode)}</span>
      <button type="button" class="dbua-standard-use" data-dbua-standard-use="${esc(a.key)}">USAR</button>
    </div>`;
  }).join("");

  return new Promise(resolve => {
    const dialog = new Dialog({
      title: `${actor.name} — Standard Maneuvers`,
      content: `<div class="dbua-system-dialog-content dbua-standard-menu"><div class="combat-panel combat-conditions-panel"><div class="section-header"><span><i class="fas fa-circle"></i> Standard Maneuvers</span><span>DBU 0.9.2</span></div><div class="combat-panel-body"><p class="dbua-system-note">Standard Maneuvers normalmente são usadas no próprio turno e gastam Standard Actions. O módulo não bloqueia uso fora do turno, pois Traits, Talents, Transformations e outros efeitos podem mudar o timing para Instant/Out-of-Sequence. ★ adiciona ou remove a manobra da aba Favoritos do HUD.</p><div class="dbua-standard-list">${rows}</div></div></div></div>`,
      buttons: { close: { label: "Fechar", callback: () => resolve(null) } },
      close: () => resolve(null),
      render: html => {
        const root = html instanceof HTMLElement ? html : html?.[0];
        root?.querySelectorAll?.("[data-dbua-standard-fav]").forEach(btn => btn.addEventListener("click", async ev => {
          ev.preventDefault(); ev.stopPropagation();
          await toggleHudFavorite(actor, token, favoriteIdForManeuver(btn.dataset.dbuaStandardFav), getStandardFavorites());
          globalThis.DBU_COMBAT_HUD_AUTOMATION?.render?.();
          dialog.close();
          setTimeout(() => openStandardMenu(context), 30);
        }));
        root?.querySelectorAll?.("[data-dbua-standard-use]").forEach(btn => btn.addEventListener("click", async ev => {
          ev.preventDefault(); ev.stopPropagation();
          const key = btn.dataset.dbuaStandardUse;
          dialog.close();
          try { resolve(await runManeuverAction(key, { ...context, actor })); }
          catch (error) { console.error("DBU Standard | action", error); ui.notifications.error(error?.message || "Erro na Standard Maneuver."); resolve(null); }
        }));
      }
    }, { width: 720, classes: ["dbu-old", "sheet", "dbua-system-dialog", "dbua-standard-dialog"] });
    dialog.render(true);
  });
}

export async function openManeuverCategoryPreview(type, context = {}) {
  const actor = actorFromContext(context);
  if (!actor || !canControl(actor)) return ui.notifications.warn("DBU Maneuvers: selecione seu personagem.");
  const normalized = String(type || "").toLowerCase();

  const row = ({ icon, label, detail, action = "", disabled = false, badge = "" }) => `
    <div class="dbua-standard-row dbua-category-row ${disabled ? "disabled" : ""}">
      <span class="dbua-standard-icon"><i class="${esc(icon)}"></i></span>
      <div class="dbua-standard-copy">
        <div class="dbua-category-heading"><b>${esc(label)}</b>
          ${badge ? `<span class="dbua-standard-mode assisted">${esc(badge)}</span>` : ""}
        </div>
        <small>${esc(detail)}</small>
      </div>
      ${action ? `<button type="button" class="dbua-standard-use" data-dbua-category-action="${esc(action)}" ${disabled ? "disabled" : ""}>ABRIR</button>` : ""}
    </div>`;

  if (normalized === "instant") {
    const inEncounter = actorInActiveCombat(actor);
    const gr = currentGrapple(actor);
    const rows = [
      row({
        icon: "fas fa-heart-pulse",
        label: "Surge",
        detail: `${inEncounter ? "Disponível pelo handler nativo da ficha" : "Somente em Encounter ativo"} · o DBU nativo controla usos extras concedidos por outros efeitos.`,
        action: "surge",
        disabled: !inEncounter,
        badge: "REUSO"
      }),
      row({icon:"fas fa-chess-king",label:"Command",detail:"Ceda ações aos seus Minions.",action:"command"}),
      row({
        icon: "fas fa-hand-rock",
        label: "End Grapple / Pulled In",
        detail: gr?.active && gr.role === "grappler"
          ? "Contexto de Grapple detectado. Permanecem na automação de Grapple nesta etapa de teste."
          : "Só se aplicam quando você é o Grappler e o contexto permitir.",
        badge: "CONTEXTUAL"
      }),
      row({ icon: "fas fa-crosshairs", label: "Called Shot", detail: "Entrada preparada. Automação específica ainda não foi duplicada/criada nesta etapa.", badge: "PREPARADO" }),
      row({ icon: "fas fa-feather-alt", label: "No Effort", detail: "Entrada preparada para atalhos/chat. Cancel Energy Charge continua dentro de Energy Charge.", badge: "PREPARADO" }),
      row({ icon: "fas fa-clock", label: "Triggered", detail: "Entrada preparada para futura resolução semi-automática de gatilhos.", badge: "PREPARADO" }),
      row({ icon: "fas fa-hands-helping", label: "United Attack", detail: "Já existe no Attack Core e continua aparecendo na carta do ataque quando aplicável.", badge: "NO ATTACK CORE" })
    ].join("");

    return new Promise(resolve => {
      let dialog = null;
      dialog = new Dialog({
        title: `${actor.name} — Instant Maneuvers`,
        content: `<div class="dbua-system-dialog-content"><div class="combat-panel combat-conditions-panel"><div class="section-header"><span><i class="fas fa-bolt"></i> Instant Maneuvers</span><span>DBU 0.9.2</span></div><div class="combat-panel-body"><p class="dbua-system-note">Esta tela reutiliza as automações já existentes. Não cria um segundo Surge, Revert, Terrain Lift ou United Attack.</p><div class="dbua-standard-list">${rows}</div></div></div></div>`,
        buttons: { close: { label: "Fechar", callback: () => resolve(null) } },
        close: () => resolve(null),
        render: html => {
          const root = html instanceof HTMLElement ? html : html?.[0];
          root?.querySelectorAll?.("[data-dbua-category-action]").forEach(btn => btn.addEventListener("click", async ev => {
            ev.preventDefault(); ev.stopPropagation();
            const action = btn.dataset.dbuaCategoryAction;
            dialog.close();
            try {
              const api = globalThis.DBUAutomation;
              if (action === "surge") return resolve(await api?.surge?.({ ...context, actor }));
              if (action === "command") return resolve(await runManeuverAction("command",{...context,actor}));
              if (action === "terrainLift") return resolve(await api?.terrainLift?.({ ...context, actor }));
              if (action === "transformation") return resolve(await api?.transform?.({ ...context, actor }));
              resolve(null);
            } catch (error) {
              console.error("DBU Instant | action", error);
              ui.notifications.error(error?.message || "Erro na Instant Maneuver.");
              resolve(null);
            }
          }));
        }
      }, { width: 700, classes: ["dbu-old", "sheet", "dbua-system-dialog", "dbua-standard-dialog"] });
      dialog.render(true);
    });
  }

  if (normalized === "counter") {
    const pending = Array.isArray(context.pendingActions) ? context.pendingActions : [];
    const defenses = pending.filter(entry => entry?.type === "defense");
    const intervenes = pending.filter(entry => entry?.type === "intervene");
    const exploits = pending.filter(entry => entry?.type === "exploit");
    const reflects = pending.filter(entry => entry?.type === "reflect");
    const duelEligible = defenses.filter(entry => entry?.duelEligible);
    const available = [];
    if (defenses.length) available.push(row({ icon: "fas fa-shield-alt", label: "Defend", detail: `${defenses.length} defesa(s) pendente(s).`, action: "defend", badge: "PENDENTE" }));
    if (duelEligible.length) available.push(row({ icon: "fas fa-bolt", label: "Duel", detail: `${duelEligible.length} ataque(s) pendente(s) atendem aos requisitos do Duel.`, action: "duel", badge: "PENDENTE" }));
    if (intervenes.length) available.push(row({ icon: "fas fa-people-arrows", label: "Intervene", detail: `${intervenes.length} oportunidade(s) válida(s) de Intervene.`, action: "intervene", badge: "PENDENTE" }));
    if (exploits.length) available.push(row({ icon: "fas fa-fist-raised", label: "Exploit", detail: `${exploits.length} oportunidade(s) de Exploit.`, action: "exploit", badge: "PENDENTE" }));
    if (reflects.length) available.push(row({ icon: "fas fa-reply", label: "Reflect", detail: `${reflects.length} oportunidade(s) após Parry/Deflect bem-sucedido.`, action: "reflect", badge: "OUT-OF-SEQUENCE" }));

    const infoRows = [
      row({ icon: "fas fa-running", label: "Duel Escape", detail: "Permanece no card nativo do Duel e só pode ser selecionado quando alguém tenta iniciar Duel contra você.", badge: "CONTEXTUAL" }),
      row({ icon: "fas fa-ban", label: "Energy Cancel", detail: "Use em Ações no início do turno ou ao responder a um ataque.", badge: "VIA CHARGE" }),
      row({ icon: "fas fa-road-barrier", label: "Blockade", detail: "Marque quem declarou Movement e use Blockade em Ações.", badge: "COUNTER" })
    ].join("");

    const availableHtml = available.length
      ? available.join("")
      : `<div class="dbu-auto-empty"><i class="fas fa-check-circle"></i> Nenhum Counter contextual disponível agora.</div>`;

    return new Promise(resolve => {
      let dialog = null;
      dialog = new Dialog({
        title: `${actor.name} — Counter Maneuvers`,
        content: `<div class="dbua-system-dialog-content"><div class="combat-panel combat-conditions-panel"><div class="section-header"><span><i class="fas fa-shield-alt"></i> Counter Maneuvers</span><span>CONTEXTUAL</span></div><div class="combat-panel-body"><p class="dbua-system-note">Defend, Duel, Intervene e Exploit só ficam selecionáveis quando existe uma pendência válida. Reflect também aparece aqui quando houver oportunidade após Parry/Deflect, mas continua sendo registrado como <b>Out-of-Sequence</b>, não como Counter. O contador de Counter Actions é informativo e não bloqueia efeitos especiais que alterem a economia de Actions.</p><div class="dbua-standard-list">${availableHtml}${infoRows}</div></div></div></div>`,
        buttons: { close: { label: "Fechar", callback: () => resolve(null) } },
        close: () => resolve(null),
        render: html => {
          const root = html instanceof HTMLElement ? html : html?.[0];
          root?.querySelectorAll?.("[data-dbua-category-action]").forEach(btn => btn.addEventListener("click", async ev => {
            ev.preventDefault(); ev.stopPropagation();
            const action = btn.dataset.dbuaCategoryAction;
            dialog.close();
            try {
              const api = globalThis.DBUAutomation;
              if (typeof api?.counterAction !== "function") throw new Error("Resolver de Counter não foi inicializado.");
              resolve(await api.counterAction(action, { ...context, actor }));
            } catch (error) {
              console.error("DBU Counter | action", error);
              ui.notifications.error(error?.message || "Erro na Counter Maneuver.");
              resolve(null);
            }
          }));
        }
      }, { width: 700, classes: ["dbu-old", "sheet", "dbua-system-dialog", "dbua-standard-dialog"] });
      dialog.render(true);
    });
  }

  return ui.notifications.warn(`DBU Maneuvers: categoria '${type}' ainda não preparada.`);
}
