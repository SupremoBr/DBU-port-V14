import { awakeningAbilities093 } from "../../rules/awakening-abilities-v093.mjs";
import { shinjinFocus093 } from "../../rules/bio-android-v093.mjs";
import { hudRacialResources } from "./hud-racial-resources.js";
import { adventureActionsForHud } from "../../sheets/character/adventure.mjs";
import { specialManeuvers093, specialManeuversSource093 } from "../../rules/special-maneuvers-v093.mjs";
import { ruleShareButton } from "../../helpers/rule-share.mjs";
import { applyCatalogDescriptions } from "../../rules/catalog-descriptions.mjs";
import { uses093 } from "../../rules/v093.mjs";
import { prepareCharacterTalents, prepareCharacterTraits } from "../../sheets/character-data.mjs";

const actionTypes = { standard: "Padrão", counter: "Counter", instant: "Instant" };
export const HUD_V2_TABS=[
  {id:"actions",label:"AÇÕES",icon:"fas fa-fist-raised"},
  {id:"favorites",label:"FAVORITOS",icon:"fas fa-star"},
  {id:"rules",label:"TRAÇOS E TALENTOS",icon:"fas fa-book-open"},
  {id:"unique",label:"HABILIDADES ÚNICAS",icon:"fas fa-gem"}
];
const specialTab = { id: "special", label: "ESPECIAIS", icon: "fas fa-bookmark" };
const villainTab = { id: "villain", label: "VILÃS", icon: "fas fa-skull-crossbones" };
const resourcesTab = { id: "resources", label: "RECURSOS", icon: "fas fa-fire" };
const adventureTab = { id: "adventure", label: "AVENTURA", icon: "fas fa-compass" };
const gmTab = { id: "gm-panel", label: "MESTRE", icon: "fas fa-user-shield", gmOnly: true };
export const HUD_TAB_OPTIONS = [...HUD_V2_TABS, resourcesTab, adventureTab, specialTab, villainTab, gmTab];
export const DEFAULT_HIDDEN_HUD_TABS = { special: true };

export function hudTabHidden(id, hiddenTabs) {
  if (id === "actions" && hiddenTabs?.actions == null) return Object.keys(actionTypes).every(key => hiddenTabs?.[key] === true);
  return hiddenTabs?.[id] ?? DEFAULT_HIDDEN_HUD_TABS[id] ?? false;
}
const villainActions = [
  ["solo-duel", "1-on-1 Duel", "Instant · 1/encontro", "Convide um personagem jogador para um duelo. Se aceitar, suspenda Narrative Stamina e One-Man Army até a derrota dele ou a intervenção de terceiros, com a exceção de Spectator. Se vencer, recupere ¼ do LP e Ki máximos (arredonde para cima) e restaure o uso."],
  ["insta-kill", "Insta-Kill", "Standard · 2 ações · 1/encontro", "Elimine um Buddy ou Minion. Special Minions são imunes, exceto Duplicate Minions. Oponentes adjacentes podem usar Exploit. Se o Exploit causar dano, a manobra falha."],
  ["area-wipe", "Area Wipe", "Standard · 2 ações · 1/encontro", "Faça um ataque Simple de qualquer Foundation contra todos os demais personagens, inclusive Hidden. Ao concluir, destrua as Features e remova as Environmental Qualities do campo. Oponentes adjacentes podem usar Exploit e cancelar a manobra se causarem dano."],
  ["planet-burst", "Planet Burst", "Standard · 3 ações · Ki igual à Narrative Stamina · 1/rodada, 2/encontro", "Ameace destruir o planeta atual ou um planeta próximo se estiver no espaço. Os personagens jogadores podem iniciar um Duel contra Mega Flare com PCC Energy Charges e metade do PCC em Power Shot. Se perderem, o dano é aplicado e o planeta é destruído."],
  ["get-serious", "Time to Get Serious", "Instant · 1 Karma · 1/encontro", "Remova suas condições de combate, exceto Suffocating. Encerre qualquer Grapple em que você esteja como Grappled e aplique Legend Realized."],
  ["act-again", "Act Again", "Out-of-Sequence · 1/rodada", "Quando outro personagem termina o turno, jogue um turno adicional logo depois dele. Nesse turno, use Adversary Actions para pagar suas manobras."],
  ["get-up", "Get Up!", "Standard · 1 ação · 1/rodada", "Um oponente derrotado volta com 1/10 do LP máximo. Conta para Will to Survive. Você só pode voltar a atacá-lo após o fim do próximo turno dele."],
  ["full-power", "Face Me at Full Power", "Out-of-Sequence · início da rodada · 1/encontro", "Use Transformation. Depois, remova suas condições de combate, exceto Pinned e Suffocating."],
  ["stop-wasting-time", "Stop Wasting My Time", "Out-of-Sequence · início do turno do oponente · 1/encontro", "O oponente pode usar Transformation fora de sequência. Se ele aceitar, você pode aplicar Legend Realized."]
];
const referencePanels = {
  villain: { name: "Manobras Vilanescas", rows: villainActions, source: "https://dbu-rpg.com/adversaries/", icon: villainTab.icon },
  special: { name: "Manobras Especiais", rows: specialManeuvers093, source: specialManeuversSource093, icon: specialTab.icon }
};

export function hudTabsForActor(system, hiddenTabs) {
  const tabs = [...HUD_V2_TABS];
  if (uses093(system)) {
    tabs.push(resourcesTab, adventureTab, specialTab);
    if (system.adversary?.enabled && system.adversary.category !== "mook") tabs.push(villainTab);
  }
  if (globalThis.game?.user?.isGM) tabs.push(gmTab);
  return tabs.filter(tab => !hudTabHidden(tab.id, hiddenTabs));
}
export const HUD_V2_ACTIONS=[
  {id:"attack",tab:"standard",label:"Ataque",icon:"fas fa-crosshairs",cost:"1 Action · Ki variável",mode:"automática",method:"attack",detail:"Attack Core existente. Escolha ataque e alvo; o Ki e a Capacity são resolvidos pela automação."},
  {id:"power",tab:"standard",label:"Power Up",icon:"fas fa-fire",cost:"1 Action",mode:"automática",maneuver:"powerUp",detail:"Usa o registro Standard Maneuvers e seus limites de Power Stacks."},
  {id:"energy",tab:"standard",label:"Energy Charge",icon:"fas fa-bolt",cost:"1 Action · 2(bT) Ki",mode:"automática",maneuver:"energyCharge",detail:"Automação existente de Energy Charge com tipos permitidos."},
  {id:"grapple",tab:"standard",label:"Grapple",icon:"fas fa-hand-rock",cost:"1 Action",mode:"automática",maneuver:"grapple",detail:"Grapple e Clash pelo fluxo integrado."},
  {id:"movement",tab:"standard",label:"Movement",icon:"fas fa-running",cost:"1 Action",mode:"assistida",maneuver:"movement",detail:"Até 2 usos por rodada. Debita Ki e Capacity. Mova o token após possíveis reações."},
  {id:"recovery",tab:"standard",label:"Combat Recovery",icon:"fas fa-heart",cost:"mínimo 2 Actions",mode:"automática",maneuver:"combatRecovery",detail:"Recuperação de combate existente, com as condições e limites do sistema."},
  {id:"standard-all",tab:"standard",label:"Outras manobras",icon:"fas fa-th-large",cost:"Catálogo completo",mode:"integrada",method:"standard",detail:"Abre o menu completo, incluindo as manobras assistidas."},
  {id:"defend",tab:"counter",label:"Defend / Dodge / Guard",icon:"fas fa-shield-alt",cost:"Counter · contextual",mode:"contextual",method:"panel",detail:"Mostra defesas pendentes e permite selecionar as opções válidas."},
  {id:"intervene",tab:"counter",label:"Intervene / Reflect",icon:"fas fa-people-arrows",cost:"Counter · contextual",mode:"contextual",method:"panel",detail:"Encaminha para oportunidades de intervenção e reflexão existentes."},
  {id:"duel",tab:"counter",label:"Duel / Exploit",icon:"fas fa-bolt",cost:"Reação · contextual",mode:"contextual",method:"counter-preview",detail:"Reações disponíveis apenas quando o gatilho for válido."},
  {id:"transform",tab:"standard",label:"Transformação",icon:"fas fa-dragon",cost:"1 Action · regra DBU 0.9.2",mode:"integrada",method:"transform",detail:"Transformation Maneuver é Standard. A manutenção e a saída da forma usam o fluxo de transformações já implementado."},
  {id:"aura",tab:"instant",label:"Signature Aura",icon:"fas fa-sun",cost:"Ki conforme Aura",mode:"integrada",method:"aura",detail:"Ativação e desativação pela automação existente."},
  {id:"disarm",tab:"standard",label:"Disarm",icon:"fas fa-hand",cost:"1 ação · 1/rodada",mode:"automática",maneuver:"disarm",detail:"Marque quem empunha uma arma em alcance corpo a corpo. Strike contra Strike ou Dodge."},
  {id:"holdingBack",tab:"instant",label:"Se contendo",icon:"fas fa-hand",cost:"0 Ki · 1/rodada",mode:"automática",maneuver:"holdingBack",detail:"Ajuste os stacks de Holding Back."},
  {id:"maneuver:command",tab:"instant",label:"Command",icon:"fas fa-chess-king",cost:"1 ação cedida por Minion",mode:"automática",maneuver:"command",detail:"Selecione seus Minions em combate para liberar Act Phase e conceder 1 Counter."},
  {id:"energyCancel",tab:"counter",label:"Energy Cancel",icon:"fas fa-ban",cost:"1 Counter · 1/rodada",mode:"contextual",maneuver:"energyCancel",detail:"No início do turno ou ao responder a um ataque, descarte suas cargas."},
  {id:"blockade",tab:"counter",label:"Blockade",icon:"fas fa-road-barrier",cost:"1 Counter · 2(T) Ki",mode:"contextual",maneuver:"blockade",detail:"Marque quem acaba de declarar Movement antes do deslocamento. Dispute Impulsive."},
  {id:"suddenStop",tab:"counter",label:"Sudden Stop",icon:"fas fa-hand",cost:"1 Counter",mode:"contextual",maneuver:"suddenStop",detail:"Reduza um deslocamento forçado e o dano de colisão."},
  {id:"powerDrain",tab:"standard",label:"Power Drain",icon:"fas fa-droplet",cost:"1–3 ações · 1/rodada",mode:"contextual",maneuver:"powerDrain",detail:"Manobra especial para personagens com acesso. Exige ser o agarrador."},
  {id:"terrain",tab:"standard",label:"Terrain Lift",icon:"fas fa-mountain",cost:"1 ação · 1/rodada",mode:"integrada",method:"terrainLift",detail:"Abre o Terrain Lift já implementado."},
  {id:"instant-all",tab:"instant",label:"Outras Instant",icon:"fas fa-th-large",cost:"Catálogo completo",mode:"integrada",method:"instant-preview",detail:"Mostra opções disponíveis e suas instruções assistidas."}
];
const byId=new Map(HUD_V2_ACTIONS.map(x=>[x.id,x]));
export const hudV2Action=id=>byId.get(String(id||""))||null;
export function hudV2Actions(tab,favorites=[]){
  if(tab==="actions")return HUD_V2_ACTIONS;
  if(tab==="favorites")return favorites.map(id=>byId.get(id)).filter(Boolean);
  return HUD_V2_ACTIONS.filter(a=>a.tab===tab);
}
const esc=x=>String(x??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
function effectText(effect) {
  const text = effect.summary || effect.text || "";
  if (effect.summary || !text.includes("<") || !globalThis.document) return text;
  const template = document.createElement("template");
  template.innerHTML = text;
  return template.content.textContent;
}

function ruleEffect(effect) {
  const body = effectText(effect);
  const level = effect.level == null ? "" : `<strong>Efeito ${esc(effect.level)}</strong>`;
  const kind = effect.keyword ? `<span>[${esc(effect.keyword)}]</span>` : "";
  const choices = (effect.options || []).filter(option => option.selected).map(option => {
    const element = option.elementalProfiles?.find(profile => profile.selected)?.name;
    const text = [effectText(option), element].filter(Boolean).join(" · ");
    return `<p class="dbua-rule-choice" data-dbu-share-text><strong>${esc(option.name)}</strong>${text ? ` · ${esc(text)}` : ""}</p>`;
  }).join("");
  if (!body?.trim() && !level && !kind && !choices) return "";
  return `<div class="dbua-rule-effect">
    ${level || kind || body?.trim() ? `<p data-dbu-share-text>${level || kind ? `<span class="dbua-rule-effect-label">${level} ${kind}</span> ` : ""}${body ? `<span>${esc(body)}</span>` : ""}</p>` : ""}
    ${choices}
  </div>`;
}

function ruleEntry(entry, group, action = "") {
  const intro = [
    entry.prerequisites ? `Pré-requisitos: ${entry.prerequisites}` : "",
    entry.description
  ].filter(text => text?.trim()).map(text => `<p class="dbua-rule-intro" data-dbu-share-text>${esc(text)}</p>`).join("");
  const effects = (entry.effects || []).map(ruleEffect).join("");
  const content = intro + effects;
  const name = entry.name || entry.id;
  return `<div class="dbua-v2-rule-entry" data-hud-rule="${esc(group)}:${esc(entry.id || name)}" data-dbu-share-scope data-dbu-share-source="${esc(entry.source)}">
    <details data-hud-rule="${esc(group)}:${esc(entry.id || name)}"><summary>${esc(name)}</summary>
      ${content || "<p>Sem descrição cadastrada.</p>"}
      ${group === "adventure" ? `<p><a href="${esc(entry.source)}" target="_blank" rel="noopener noreferrer">Regra completa no site</a></p>` : ""}
    </details>
    ${action}
    ${content ? ruleShareButton(name) : ""}
  </div>`;
}

function uniqueHudEntries(actor) {
  const context = {};
  actor.sheet?._prepareUniqueData?.(context, actor.system);
  const catalog = globalThis.CONFIG?.DBU?.uniqueAbilitiesCatalog || {};
  const fallback = context.characterUniques ? null : awakeningAbilities093(actor.system);
  const abilities = context.characterUniques ?? fallback.abilities.map(ability =>
    ({ ...ability, data: fallback.catalog[ability.abilityKey] ?? catalog[ability.abilityKey] }));
  return abilities.filter(ability => ability.data).map(ability => ({
    id: ability.isGained ? ability.abilityKey : ability.id, name: ability.data.name, source: ability.data.source,
    description: [
      [ability.data.actionCost, ability.kpEffective == null ? ability.data.kpCost : `${ability.kpEffective} KP`].filter(Boolean).join(' · '),
      ability.grantedBy || ability.gainedFrom,
      ability.data.effect
    ].filter(Boolean).join(' · '),
    effects: [
      { summary: ability.data.passiveBonus },
      ...(ability.selectedAdvancements || []).map(option => ({ summary: `${option.name} · ${option.effect}` })),
      ...(ability.selectedRestrictions || []).map(option => ({ summary: `${option.name} · ${option.effect}` }))
    ]
  }));
}

function hudRulePanel(actor, tab) {
  const system = actor.system;
  const unique = tab === "unique";
  const title = unique ? "Habilidades Únicas" : "Traços e talentos";
  const groups = unique ? [{ entries: uniqueHudEntries(actor) }] : [
    { label: "Traços", type: "traits", entries: prepareCharacterTraits(system) },
    { label: "Talentos", type: "talents", entries: prepareCharacterTalents(system) }
  ];
  return `<section class="dbua-v2-panel dbua-v2-rules-panel" id="dbua-v2-action-panel" data-dbu-hud-region="panel" data-dbu-hud-view="${tab}" aria-label="${title}">
    <div class="dbua-v2-panel-head"><strong>${title}</strong><span>${esc(actor.name)}</span>
      <button type="button" data-dbu-hud-action="hud-tab-close" title="Fechar menu" aria-label="Fechar menu"><i class="fas fa-times" aria-hidden="true"></i></button></div>
    <div class="dbua-v2-rules-body${unique ? " dbua-v2-unique-body" : ""}">
      ${groups.map(({ label, type, entries }) => `<section>${label ? `<h3>${label}</h3>` : ""}
        ${(type && uses093(system) ? applyCatalogDescriptions(actor, type, entries) : entries).map(entry => ruleEntry(entry, type || tab)).join("")
          || '<p class="dbua-v2-empty">Nenhuma entrada na ficha.</p>'}
      </section>`).join("")}
    </div>
  </section>`;
}

function hudAdventurePanel(actor) {
  const entries = adventureActionsForHud(actor);
  return `<section class="dbua-v2-panel dbua-v2-rules-panel" id="dbua-v2-action-panel"
    data-dbu-hud-region="panel" data-dbu-hud-view="adventure" aria-label="Ações de aventura">
    <div class="dbua-v2-panel-head"><strong>Aventura</strong><span>${esc(actor.name)}</span>
      <button type="button" data-dbu-hud-action="hud-tab-close" aria-label="Fechar menu"><i class="fas fa-times" aria-hidden="true"></i></button></div>
    <div class="dbua-v2-rules-body dbua-v2-unique-body"><section>
      ${entries.map(entry => ruleEntry({
        ...entry, description: [entry.time, entry.limit, entry.description].filter(Boolean).join(" · ")
      }, "adventure", entry.activity ? `<button type="button" class="dbua-v2-adventure-run" data-dbu-hud-action="adventure-use"
        data-hud-id="${esc(entry.id)}" aria-label="Abrir ${esc(entry.name)}">Abrir</button>` : "")).join("")
        || '<p class="dbua-v2-empty">As ações de aventura ficam disponíveis fora de combate.</p>'}
    </section></div>
  </section>`;
}

function hudResourcesPanel(actor) {
  const resources = hudRacialResources(actor);
  const isRollButton = row => row.id === "chaos" || row.id === "extra";
  const button = row => `<button type="button" class="dbua-v2-utility" data-dbu-hud-action="racial-use"
    data-hud-id="${esc(row.id)}" ${row.title ? `title="${esc(row.title)}" aria-label="${esc(row.title)}"` : ""}
    ${row.enabled ? "" : "disabled"}>${esc(row.label)}</button>`;
  return `<section class="dbua-v2-panel" id="dbua-v2-action-panel" data-dbu-hud-region="panel" data-dbu-hud-view="resources" aria-label="Recursos raciais">
    <div class="dbua-v2-panel-head"><strong>Recursos raciais</strong><span>${esc(actor.name)}</span>
      <button type="button" data-dbu-hud-action="hud-tab-close" aria-label="Fechar menu"><i class="fas fa-times" aria-hidden="true"></i></button></div>
    <div class="dbua-resource-list">${resources.map(({ id, name, counters, rule, source, controls, spendUses, rollHistory, adjustHint }) => `
      <details class="dbua-racial-tools" data-hud-rule="resource:${esc(id)}">
        <summary><i class="fas fa-chevron-right" aria-hidden="true"></i><strong>${esc(name)}</strong>
          ${counters.length ? `<span class="dbua-resource-counters">${counters.map(value => `<span>${esc(value)}</span>`).join("")}</span>` : ""}</summary>
        <div class="dbua-resource-details">
          ${id === "chaos-die" ? `<div class="dbua-resource-controls">${controls.filter(isRollButton).map(button).join("")}</div>` : ""}
          ${rollHistory.length ? `<div class="dbua-chaos-history">
            <strong>Rolagens desta rodada</strong>
            <ul>${[...rollHistory].sort((a, b) => Number(b.active) - Number(a.active)).map(entry => `<li${entry.active ? ' class="is-active"' : ""}>
              <div class="dbua-chaos-history-result">
                <b>Dado ${entry.number} · ${esc(entry.faceLabel)}</b>
                <small>${esc(entry.source)}${entry.rerolled ? " · Rerrolado" : ""}${entry.manual ? " · Manual" : ""}</small>
                ${entry.active ? "<span>Efeito ativo</span>" : ""}
              </div>
              <div>${esc(entry.effect)}</div>
              ${entry.adjusted ? '<small class="dbua-chaos-hint">Ajuste já usado neste dado.</small>' : ""}
              <div class="dbua-resource-controls">${controls.filter(row => row.rollId === entry.id).map(button).join("")}</div>
            </li>`).join("")}</ul>
            <small class="dbua-chaos-hint">${esc(adjustHint)}</small>
          </div>` : ""}
          ${rule ? `<p>${esc(rule)}</p>` : ""}
          <div class="dbua-resource-controls">${controls.filter(row => row.rollId == null && (id !== "chaos-die" || !isRollButton(row))).map(button).join("")}
            ${source ? `<a href="${esc(source)}" target="_blank" rel="noopener noreferrer">Regra completa</a>` : ""}</div>
          ${spendUses.length ? `<div class="dbua-channeled-chaos-uses">
            <strong>Usos de Channeled Chaos</strong>
            <ul>${spendUses.map(use => `<li>
              <strong>${esc(use.name)}</strong><span class="dbua-chaos-cost">${esc(use.cost)}</span>
              <small>${esc(use.source)} · ${esc(use.timing)}</small>
              <div>${esc(use.effect)}</div>
              ${use.active ? '<strong>Ativo nesta rodada</strong>' : ""}
            </li>`).join("")}</ul>
          </div>` : ""}
        </div>
      </details>`).join("") || '<p class="dbua-v2-empty">Nenhum recurso racial ativável disponível.</p>'}</div>
  </section>`;
}

function actionFacts(entry, type) {
  const parts = entry.cost.split(" · ").slice(entry.source ? 1 : 0);
  const labels = new Map([["Tipo", type]]);
  for (const part of parts) {
    if (part === type) continue;
    const label = /\b(ação|ações|actions?)\b/i.test(part) ? "Ações"
      : /\b(Ki|KP)\b/i.test(part) ? "Ki" : /\bKarma\b/i.test(part) ? "Karma"
      : /\/|limita/i.test(part) ? "Limite" : "Uso";
    labels.set(label, [labels.get(label), part].filter(Boolean).join(" · "));
  }
  return `<dl class="dbua-action-facts">${[...labels].filter(([, value]) => value).map(([label, value]) =>
    `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>`;
}

export function hudV2Panel({
  tab, actor, selected, favorites = [], resolveFavorite = () => null, pending = 0,
  available = () => true, unavailableReason = () => "", showVillain = false, hiddenSpecial = {},
  query = "", type = "", detailOpen = false
} = {}) {
  if (!tab) return "";
  if (tab === "resources" && uses093(actor?.system)) return hudResourcesPanel(actor);
  if (tab === "adventure") return uses093(actor?.system) ? hudAdventurePanel(actor) : "";
  if (tab === "rules" || tab === "unique") return actor ? hudRulePanel(actor, tab) : "";
  if ((tab === "villain" && !showVillain) || (tab === "special" && !uses093(actor?.system))) return "";
  const reference = Object.hasOwn(referencePanels, tab) ? referencePanels[tab] : null;
  const references = Object.entries(referencePanels).flatMap(([group, panel]) => {
    if (group === "special" ? !uses093(actor?.system) : !showVillain) return [];
    return panel.rows.filter(([id]) => group !== "special" || (!hiddenSpecial[id] && !(id === "soar" && actor.system._gravity?.noSoar)))
      .map(([id, label, cost, detail]) => ({ id, label, cost, detail, icon: panel.icon, group,
        favoriteKey: group + ":" + id, source: panel.source, mode: "consulta" }));
  });
  const catalog = reference ? references.filter(entry => entry.group === tab)
    : tab === "favorites" ? favorites.map(key => hudV2Action(key) || references.find(entry => entry.favoriteKey === key) || resolveFavorite(key))
      .filter(entry => entry && (entry.source || available(entry))) : hudV2Actions(tab, favorites).filter(available);
  if (shinjinFocus093(actor?.system)?.recovery) {
    const index = catalog.findIndex(entry => entry.id === "recovery");
    if (index >= 0) catalog[index] = { ...catalog[index], cost: "mínimo 1 Action" };
  }
  const normalize = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const actionType = entry => entry.source ? entry.cost.split(" · ")[0] : (actionTypes[entry.tab] || entry.tab);
  const types = tab === "actions" ? Object.values(actionTypes) : [...new Set(catalog.map(actionType))];
  const actions = catalog.filter(entry => (!type || actionType(entry) === type)
    && normalize([actionType(entry), entry.tab, entry.label, entry.cost, entry.detail].join(" ")).includes(normalize(query.trim())));
  if (reference) actions.sort((a,b) => Number(favorites.includes(b.favoriteKey)) - Number(favorites.includes(a.favoriteKey)));
  const issues = new Map(actions.filter(entry => !entry.source).map(entry => [entry.id, unavailableReason(entry)]));
  const active = actions.find(entry => entry.id === selected) || actions.find(entry => !issues.get(entry.id)) || actions[0];
  const issue = active && issues.get(active.id);
  const name = reference?.name ?? (HUD_V2_TABS.find(x => x.id === tab)?.label || "");
  const items=actions.map(a=>{
    const current=active?.id===a.id;
    const favorite=favorites.includes(a.favoriteKey || a.id);
    const issue = issues.get(a.id);
    return `<div class="dbua-v2-entry${current ? " selected" : ""}${issue ? " unavailable" : ""}">
      <button type="button" class="dbua-v2-action-choice" data-dbu-hud-action="hud-select" data-hud-id="${esc(a.id)}" aria-pressed="${current}">
        <i class="${esc(a.icon)}" aria-hidden="true"></i><span><b>${esc(a.label)}</b><small>${tab === "actions" ? esc(actionType(a)) + " · " : ""}${esc(a.cost)}</small></span>
        ${issue ? '<i class="fas fa-lock dbua-action-lock" title="Indisponível" role="img" aria-label="Indisponível"></i>' : ""}
      </button>
      <button type="button" class="dbua-v2-star${favorite?" on":""}" data-dbu-hud-action="hud-favorite" data-hud-id="${esc(a.favoriteKey || a.id)}" aria-pressed="${favorite}"
       aria-label="${favorite?"Remover dos":"Adicionar aos"} favoritos">${favorite?"★":"☆"}</button>
    </div>`;
  }).join("");
  return `<section class="dbua-v2-panel dbua-v2-maneuvers${reference ? " dbua-v2-reference-panel" : ""}" aria-label="${esc(name)}"
    id="dbua-v2-action-panel" data-dbu-hud-region="panel" data-dbu-hud-view="${esc(tab)}" data-hud-detail="${Boolean(detailOpen && active)}">
    <div class="dbua-v2-panel-head"><strong>${esc(name)}</strong><span>${actions.length} de ${catalog.length} opções${tab==="actions"&&pending?` · ${pending} pendência(s)`:""}</span>
      <button type="button" data-dbu-hud-action="hud-tab-close" aria-label="Fechar menu"><i class="fas fa-times" aria-hidden="true"></i></button></div>
    <div class="dbua-menu-search">
      <label class="dbua-search-field"><i class="fas fa-search" aria-hidden="true"></i><input type="search" data-hud-search value="${esc(query)}" aria-label="Buscar manobra" placeholder="Buscar manobra…"></label>
      <select data-hud-type aria-label="Filtrar por tipo"><option value="">Todos os tipos</option>${types.map(value => `<option value="${esc(value)}" ${value === type ? "selected" : ""}>${esc(value)}</option>`).join("")}</select></div>
    <div class="dbua-v2-panel-body">
      <div class="dbua-v2-list">${items || (query || type ? '<div class="dbua-v2-empty">Nenhuma manobra corresponde ao filtro.</div>' : tab === "actions" ? '<div class="dbua-v2-empty">Nenhuma ação disponível.</div>' : reference ? '<div class="dbua-v2-empty">Nenhuma manobra visível. Confira as preferências do HUD.</div>' : '<div class="dbua-v2-empty">Nenhum favorito. Marque ☆ em outra aba.</div>')}</div>
      ${active ? `<aside class="dbua-v2-detail"${active.source ? ' data-dbu-share-scope' : ""}>
        <button class="dbua-v2-back" type="button" data-dbu-hud-action="hud-back"><i class="fas fa-arrow-left" aria-hidden="true"></i> Voltar</button>
        <div class="dbua-v2-detail-content" data-hud-scroll-item="${esc(active.id)}">
          <div class="dbua-v2-detail-heading"><i class="${esc(active.icon)}" aria-hidden="true"></i><h3>${esc(active.label)}</h3></div>
          ${actionFacts(active, actionType(active))}
          ${active.source ? `<span data-dbu-share-text hidden>${esc(active.cost)}</span>` : ""}
          <p${active.source ? " data-dbu-share-text" : ""}>${esc(active.detail)}</p>
        </div>
        <div class="dbua-v2-detail-footer">${active.source
          ? `${active.id==="power-drain" ? '<button type="button" class="dbua-v2-execute" data-dbu-hud-action="hud-run" data-hud-id="powerDrain">Usar no Grapple</button>' : ''}${ruleShareButton(active.label).replace('</button>', ' Enviar ao chat</button>')}
             <a data-dbu-share-source href="${esc(active.source)}" target="_blank" rel="noopener noreferrer">Regra completa</a>`
          : `${issue ? `<div id="dbua-hud-action-issue" class="dbua-action-issue"><i class="fas fa-lock" aria-hidden="true"></i> ${esc(issue)}</div>` : ""}
             <button type="button" class="dbua-v2-execute" data-dbu-hud-action="hud-run" data-hud-id="${esc(active.id)}"
               ${issue ? 'disabled aria-describedby="dbua-hud-action-issue"' : ""}>
               <i class="fas fa-play" aria-hidden="true"></i> ${active.mode === "assistida" ? "Abrir resolução" : "Executar"}</button>`}</div>
      </aside>` : ""}
    </div>
  </section>`;
}
export function hudV2Tabs(activeTab,pending=0,tabs=HUD_V2_TABS){
  return tabs.map((t,index)=>`<button type="button" class="dbua-v2-tab${activeTab===t.id?" active":""}${t.id==="actions"&&pending?" attention":""}"
    data-dbu-hud-action="hud-tab" title="${esc(t.label)} (${index+1})" data-hud-tab="${t.id}" ${t.gmOnly ? 'aria-haspopup="dialog"' : `aria-expanded="${activeTab===t.id}" aria-controls="dbua-v2-action-panel"`} aria-label="${t.id === "special" ? "Manobras especiais" : t.label}">
    <i class="${t.icon}" aria-hidden="true"></i><span>${t.id === "rules" ? "TRAÇOS E<br>TALENTOS" : t.id === "unique" ? "HABILIDADES<br>ÚNICAS" : esc(t.label)}</span>${t.id==="actions"&&pending?`<b>${pending}</b>`:""}</button>`).join("");
}
