import { PLANET_ATTRIBUTES, planetStatistics } from "../data-models/planet.mjs";
import { ActorSheet } from "../helpers/foundry-compat.mjs";
import { captureSheetEdits, omitUnchangedFields } from "./sheet-edits.mjs";

const FACTORS = {
  ravaged: ["Ambiente devastado", "Reduz a Lifeforce máxima à metade."],
  powerfulFauna: ["Fauna poderosa", "Soma 2 à Fauna no cálculo da Lifeforce."],
  multipleStars: ["Múltiplas estrelas", "Soma 4 à Lifeforce máxima."],
  inhospitable: ["Inóspito", "O planeta é um ambiente irrespirável."]
};

export class DBUPlanetSheet extends ActorSheet {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["dbu-old", "sheet", "actor", "dbu-planet"],
      template: "systems/DBU-MRR-OLD/templates/actor/planet.hbs",
      width: 660,
      height: 740,
      submitOnChange: true
    });
  }

  async getData(options) {
    const context = await super.getData(options);
    const system = this.actor.system;
    const statistics = system.statistics;
    return {
      ...context,
      system,
      statistics,
      canRecover: statistics.lifeforce < statistics.max,
      attributes: Object.entries(PLANET_ATTRIBUTES).map(([key, label]) => ({
        key, label, min: key === "size" ? 1 : 0,
        value: key === "advancement" ? statistics.advancement : system[key],
        locked: key === "advancement" && system.fauna === 0
      })),
      factors: Object.entries(FACTORS).map(([key, [label, description]]) => ({
        key, label, description, checked: system[key]
      }))
    };
  }

  activateListeners(html) {
    super.activateListeners(html);
    if (!this.isEditable) return;
    captureSheetEdits(this, html, []);
    html.find("[data-planet-action]").on("click", event => this._onPlanetAction(event));
  }

  async _updateObject(event, formData) {
    omitUnchangedFields(this, formData);
    const { system } = foundry.utils.expandObject(formData);
    if (system) Object.assign(formData, this._planetLimits(system));
    if (Object.keys(formData).length) return super._updateObject(event, formData);
  }

  _planetLimits(changes) {
    const source = this.actor.system.toObject();
    const next = { ...source, ...changes };
    const statistics = planetStatistics(next);
    const limits = {};
    if (next.advancement !== statistics.advancement) limits["system.advancement"] = statistics.advancement;
    if (next.lifeforce !== null && next.lifeforce !== statistics.lifeforce) {
      limits["system.lifeforce"] = statistics.lifeforce;
    }
    return limits;
  }

  async _onPlanetAction(event) {
    event.preventDefault();
    if (!this.isEditable || this._planetActionPending) return;
    const button = event.currentTarget;
    button.disabled = true;
    this._planetActionPending = true;
    try {
      await this.submit({ preventClose: true });
      const changes = {};
      switch (button.dataset.planetAction) {
        case "roll-attributes":
          for (const key of Object.keys(PLANET_ATTRIBUTES)) {
            const roll = await new Roll("1d6").evaluate();
            changes[key] = roll.total;
          }
          break;
        case "roll-gravity": {
          const roll = await new Roll("1d6").evaluate();
          changes.abnormalGravity = Math.ceil(roll.total / 2);
          break;
        }
        case "recover": {
          const { lifeforce, max, monthlyRecovery } = this.actor.system.statistics;
          changes.lifeforce = Math.min(max, lifeforce + monthlyRecovery);
          break;
        }
        default: return;
      }
      const update = Object.fromEntries(Object.entries(changes).map(([key, value]) => [`system.${key}`, value]));
      await this.actor.update({ ...update, ...this._planetLimits(changes) });
    } finally {
      this._planetActionPending = false;
      button.disabled = false;
    }
  }
}
