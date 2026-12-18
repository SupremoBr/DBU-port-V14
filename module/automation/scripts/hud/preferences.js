import { Dialog } from "../../../helpers/foundry-compat.mjs";
import { specialManeuvers093 } from "../../../rules/special-maneuvers-v093.mjs";
import { MODULE_ID } from "../core/module-id.js";
import {
  registerPlayerPreferences, saveHudPreferences, hudPreference as setting
} from "../core/player-preferences.js";
import { DEFAULT_HIDDEN_HUD_TABS, HUD_TAB_OPTIONS, hudTabHidden } from "../hud-v2-menu.js";
import { esc } from "./helpers.js";
import { clampSetting, hudPlacement } from "./placement.js";
import { HUD_SPECIAL_SETTING, HUD_TABS_SETTING } from "./state.js";

let settingsRegistered = false;

export function registerSettingsNow({ applyUiState, syncEnabledState, openCombatHudPreferences }) {
  if (settingsRegistered || !globalThis.game?.settings) return;
  registerPlayerPreferences();
  const BaseMenu = globalThis.foundry?.applications?.api?.ApplicationV2 ?? globalThis.FormApplication;
  if (BaseMenu && game.settings.registerMenu) game.settings.registerMenu(MODULE_ID, "combatHudMenu", {
    name: "HUD de Combate DBU",
    label: "Preferências do HUD",
    hint: "Configure as abas e os painéis do seu HUD.",
    icon: "fas fa-gamepad",
    restricted: false,
    type: class extends BaseMenu {
      render() { return openCombatHudPreferences(); }
    }
  });
  const registry = game.settings.settings;
  const has = key => registry?.has?.(`${MODULE_ID}.${key}`);

  if (!has("combatHudEnabled")) game.settings.register(MODULE_ID, "combatHudEnabled", {
    name: "HUD de Combate DBU",
    hint: "Exibe um lançador para abrir o HUD personalizado do personagem.",
    scope: "client",
    config: false,
    type: Boolean,
    default: true,
    onChange: syncEnabledState
  });
  if (!has("combatHudAutoOpen")) game.settings.register(MODULE_ID, "combatHudAutoOpen", {
    name: "HUD DBU: abrir ao selecionar token",
    hint: "Abre ou troca automaticamente o HUD quando você seleciona um token controlável.",
    scope: "client",
    config: false,
    type: Boolean,
    default: false
  });
  if (!has("combatHudHideHotbar")) game.settings.register(MODULE_ID, "combatHudHideHotbar", {
    name: "HUD DBU: ocultar hotbar padrão",
    hint: "Oculta apenas visualmente a hotbar normal enquanto o HUD DBU estiver aberto.",
    scope: "client",
    config: false,
    type: Boolean,
    default: false,
    onChange: applyUiState
  });
  const registerClientHidden = (key, type, defaultValue) => {
    if (has(key)) return;
    game.settings.register(MODULE_ID, key, {
      name: `HUD DBU: ${key}`,
      scope: "client",
      config: false,
      type,
      default: defaultValue
    });
  };
  registerClientHidden("combatHudV2Favorites", Object, {});
  registerClientHidden(HUD_TABS_SETTING, Object, DEFAULT_HIDDEN_HUD_TABS);
  registerClientHidden("combatHudVitalsAnchor", String, "top-left");
  registerClientHidden("combatHudVitalsX", Number, 72);
  registerClientHidden("combatHudVitalsY", Number, 82);
  registerClientHidden("combatHudVitalsScale", Number, 100);
  registerClientHidden("combatHudVitalsOpacity", Number, 100);
  registerClientHidden("combatHudShowAllies", Boolean, true);
  registerClientHidden("combatHudAlliesIndependent", Boolean, false);
  registerClientHidden("combatHudAlliesAnchor", String, "top-right");
  registerClientHidden("combatHudAlliesX", Number, 24);
  registerClientHidden("combatHudAlliesY", Number, 82);
  registerClientHidden("combatHudAlliesScale", Number, 100);
  registerClientHidden("combatHudAlliesOpacity", Number, 100);
  settingsRegistered = true;
}

export async function editHudPreferences() {
  const hiddenTabs = setting(HUD_TABS_SETTING);
  const hiddenSpecial = setting(HUD_SPECIAL_SETTING, {});
  const vitals = hudPlacement("combatHudVitals", { anchor: "top-left", x: 72, y: 82 });
  const allies = hudPlacement("combatHudAllies", { anchor: "top-right", x: 24, y: 82 });
  const vitalsScale = clampSetting(setting("combatHudVitalsScale", 100), 50, 150, 100);
  const vitalsOpacity = clampSetting(setting("combatHudVitalsOpacity", 100), 25, 100, 100);
  const alliesScale = clampSetting(setting("combatHudAlliesScale", 100), 50, 150, 100);
  const alliesOpacity = clampSetting(setting("combatHudAlliesOpacity", 100), 25, 100, 100);
  const anchorOptions = (selected) => [
    ["top-left", "Superior esquerda"],
    ["top-right", "Superior direita"],
    ["bottom-left", "Inferior esquerda"],
    ["bottom-right", "Inferior direita"]
  ].map(([value, label]) => `<option value="${value}" ${selected === value ? "selected" : ""}>${label}</option>`).join("");

  const visibleTabOptions = HUD_TAB_OPTIONS.filter(tab => !tab.gmOnly || game.user?.isGM);
  const result = await Dialog.wait({
    title: "DBU HUD — Preferências",
    content: `<div class="dbu-auto-window dbu-hud-preferences">
      <div class="dbu-auto-section"><div class="dbu-auto-section-title"><span>HUD por jogador</span></div><div class="dbu-auto-section-body">
        <div class="form-group"><label><input id="dbu-hud-pref-enabled" type="checkbox" ${setting("combatHudEnabled", true) ? "checked" : ""}> Ativar HUD de Combate</label></div>
        <div class="form-group"><label><input id="dbu-hud-pref-auto" type="checkbox" ${setting("combatHudAutoOpen", false) ? "checked" : ""}> Abrir ao selecionar meu token</label></div>
        <div class="form-group"><label><input id="dbu-hud-pref-hotbar" type="checkbox" ${setting("combatHudHideHotbar", false) ? "checked" : ""}> Ocultar hotbar padrão enquanto o HUD estiver aberto</label></div>
      </div></div>

      <div class="dbu-auto-section"><div class="dbu-auto-section-title"><span>Abas visíveis</span></div><div class="dbu-auto-section-body dbu-hud-pref-offsets">
        ${visibleTabOptions.map(tab => `<div class="form-group"><label><input id="dbu-hud-pref-tab-${tab.id}" type="checkbox" ${hudTabHidden(tab.id, hiddenTabs) ? "" : "checked"}> ${tab.label}</label></div>`).join("")}
      </div></div>

      <details class="dbu-auto-section dbu-hud-pref-special">
        <summary class="dbu-auto-section-title"><span>Manobras Especiais visíveis</span><i class="fas fa-chevron-down" aria-hidden="true"></i></summary>
        <div class="dbu-auto-section-body">
          <button type="button" data-hud-special-select="all">Marcar todas</button>
          <button type="button" data-hud-special-select="none">Desmarcar todas</button>
          <div class="dbu-hud-pref-offsets">
            ${specialManeuvers093.map(([id, name]) => `<div class="form-group"><label><input id="dbu-hud-pref-special-${id}" type="checkbox" data-hud-special-maneuver ${hiddenSpecial[id] ? "" : "checked"}> ${esc(name)}</label></div>`).join("")}
          </div>
        </div>
      </details>

      <div class="dbu-auto-section"><div class="dbu-auto-section-title"><span>HP, Ki e Capacidade</span></div><div class="dbu-auto-section-body">
        <div class="form-group"><label>Posição base</label><select id="dbu-hud-pref-vitals-anchor">${anchorOptions(vitals.anchor)}</select></div>
        <div class="dbu-hud-pref-offsets">
          <div class="form-group"><label>Distância horizontal (px)</label><input id="dbu-hud-pref-vitals-x" type="number" min="0" max="2000" step="1" value="${vitals.x}"></div>
          <div class="form-group"><label>Distância vertical (px)</label><input id="dbu-hud-pref-vitals-y" type="number" min="0" max="2000" step="1" value="${vitals.y}"></div>
        </div>
        <div class="dbu-hud-pref-offsets">
          <div class="form-group"><label>Tamanho (%)</label><input id="dbu-hud-pref-vitals-scale" type="number" min="50" max="150" step="5" value="${vitalsScale}"></div>
          <div class="form-group"><label>Transparência / visibilidade (%)</label><input id="dbu-hud-pref-vitals-opacity" type="number" min="25" max="100" step="5" value="${vitalsOpacity}"></div>
        </div>
        <p class="notes"><i class="fas fa-grip-lines"></i> Você também pode arrastar o bloco de HP/Ki/Capacidade pela alça; a nova posição é salva automaticamente só para você.</p>
      </div></div>

      <div class="dbu-auto-section"><div class="dbu-auto-section-title"><span>HP dos aliados</span></div><div class="dbu-auto-section-body">
        <div class="form-group"><label><input id="dbu-hud-pref-allies" type="checkbox" ${setting("combatHudShowAllies", true) ? "checked" : ""}> Mostrar barras de vida dos aliados</label></div>
        <div class="form-group"><label><input id="dbu-hud-pref-allies-independent" type="checkbox" ${setting("combatHudAlliesIndependent", false) ? "checked" : ""}> Desacoplar do HUD principal — painel independente e arrastável</label></div>
        <p class="notes">Desmarcado: as barras permanecem logo abaixo dos seus recursos. Marcado: use a alça para movê-las ou configure a posição abaixo. É uma preferência individual do jogador.</p>
        <div class="form-group"><label>Posição do painel desacoplado</label><select id="dbu-hud-pref-allies-anchor">${anchorOptions(allies.anchor)}</select></div>
        <div class="dbu-hud-pref-offsets">
          <div class="form-group"><label>Distância horizontal (px)</label><input id="dbu-hud-pref-allies-x" type="number" min="0" max="2000" step="1" value="${allies.x}"></div>
          <div class="form-group"><label>Distância vertical (px)</label><input id="dbu-hud-pref-allies-y" type="number" min="0" max="2000" step="1" value="${allies.y}"></div>
        </div>
        <div class="dbu-hud-pref-offsets">
          <div class="form-group"><label>Tamanho (%)</label><input id="dbu-hud-pref-allies-scale" type="number" min="50" max="150" step="5" value="${alliesScale}"></div>
          <div class="form-group"><label>Transparência / visibilidade (%)</label><input id="dbu-hud-pref-allies-opacity" type="number" min="25" max="100" step="5" value="${alliesOpacity}"></div>
        </div>
        <p class="notes">As barras se atualizam normalmente nos dois modos. Com o painel desacoplado, suas posições, escala e transparência ficam salvas para o seu usuário.</p>
      </div></div>

      <p class="notes">As preferências são individuais.</p>
    </div>`,
    buttons: {
      reset: {
        icon: '<i class="fas fa-undo"></i>',
        label: "Padrão",
        callback: () => ({
          enabled: true, autoOpen: false, hideHotbar: false, hiddenTabs: DEFAULT_HIDDEN_HUD_TABS, hiddenSpecial: {},
          vitalsAnchor: "top-left", vitalsX: 72, vitalsY: 82, vitalsScale: 100, vitalsOpacity: 100,
          showAllies: true, alliesIndependent: false, alliesAnchor: "top-right", alliesX: 24, alliesY: 82, alliesScale: 100, alliesOpacity: 100
        })
      },
      save: {
        icon: '<i class="fas fa-save"></i>',
        label: "Salvar",
        callback: html => ({
          enabled: !!html.find("#dbu-hud-pref-enabled").prop("checked"),
          autoOpen: !!html.find("#dbu-hud-pref-auto").prop("checked"),
          hideHotbar: !!html.find("#dbu-hud-pref-hotbar").prop("checked"),
          hiddenTabs: Object.fromEntries(visibleTabOptions.map(tab => [
            tab.id, !html.find(`#dbu-hud-pref-tab-${tab.id}`).prop("checked")
          ])),
          hiddenSpecial: Object.fromEntries(specialManeuvers093
            .filter(([id]) => !html.find(`#dbu-hud-pref-special-${id}`).prop("checked"))
            .map(([id]) => [id, true])),
          vitalsAnchor: String(html.find("#dbu-hud-pref-vitals-anchor").val() || "top-left"),
          vitalsX: clampSetting(html.find("#dbu-hud-pref-vitals-x").val(), 0, 2000, 72),
          vitalsY: clampSetting(html.find("#dbu-hud-pref-vitals-y").val(), 0, 2000, 82),
          vitalsScale: clampSetting(html.find("#dbu-hud-pref-vitals-scale").val(), 50, 150, 100),
          vitalsOpacity: clampSetting(html.find("#dbu-hud-pref-vitals-opacity").val(), 25, 100, 100),
          showAllies: !!html.find("#dbu-hud-pref-allies").prop("checked"),
          alliesIndependent: !!html.find("#dbu-hud-pref-allies-independent").prop("checked"),
          alliesAnchor: String(html.find("#dbu-hud-pref-allies-anchor").val() || "top-right"),
          alliesX: clampSetting(html.find("#dbu-hud-pref-allies-x").val(), 0, 2000, 24),
          alliesY: clampSetting(html.find("#dbu-hud-pref-allies-y").val(), 0, 2000, 82),
          alliesScale: clampSetting(html.find("#dbu-hud-pref-allies-scale").val(), 50, 150, 100),
          alliesOpacity: clampSetting(html.find("#dbu-hud-pref-allies-opacity").val(), 25, 100, 100)
        })
      },
      cancel: { label: "Cancelar", callback: () => null }
    },
    default: "save",
    close: () => null,
    render: html => {
      html.find("[data-hud-special-select]").on("click", event => {
        html.find("[data-hud-special-maneuver]").prop("checked", event.currentTarget.dataset.hudSpecialSelect === "all");
      });
    }
  }, { width: 520, classes: ["dbu-auto-dialog", "dbu-hud-preferences-dialog"] });

  if (!result) return null;
  await saveHudPreferences({
    combatHudAutoOpen: result.autoOpen,
    combatHudHideHotbar: result.hideHotbar,
    [HUD_TABS_SETTING]: result.hiddenTabs,
    [HUD_SPECIAL_SETTING]: result.hiddenSpecial,
    combatHudVitalsAnchor: result.vitalsAnchor,
    combatHudVitalsX: result.vitalsX,
    combatHudVitalsY: result.vitalsY,
    combatHudVitalsScale: result.vitalsScale,
    combatHudVitalsOpacity: result.vitalsOpacity,
    combatHudShowAllies: result.showAllies,
    combatHudAlliesIndependent: result.alliesIndependent,
    combatHudAlliesAnchor: result.alliesAnchor,
    combatHudAlliesX: result.alliesX,
    combatHudAlliesY: result.alliesY,
    combatHudAlliesScale: result.alliesScale,
    combatHudAlliesOpacity: result.alliesOpacity,
    combatHudEnabled: result.enabled,
  });
  return result;
}
