export const PLANET_ATTRIBUTES = {
  size: "Tamanho",
  flora: "Flora",
  fauna: "Fauna",
  advancement: "Nível de avanço"
};

export function planetStatistics(planet) {
  const baseGravity = planet.size === 6 ? 2 : Number(planet.size >= 4);
  const effectiveFauna = planet.fauna + (planet.powerfulFauna ? 2 : 0);
  const baseLifeforce = 2 * (planet.size + planet.flora + effectiveFauna);
  const max = (planet.ravaged ? baseLifeforce / 2 : baseLifeforce) + (planet.multipleStars ? 4 : 0);
  return {
    gravity: baseGravity + planet.abnormalGravity,
    advancement: planet.fauna === 0 ? 0 : planet.advancement,
    lifeforce: Math.max(0, Math.min(planet.lifeforce ?? max, max)),
    max,
    monthlyRecovery: max / 4
  };
}

export default class DBUPlanetData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const { NumberField, BooleanField, StringField } = foundry.data.fields;
    const rating = min => new NumberField({ required: true, integer: true, min, max: 6, initial: min });
    return {
      size: rating(1),
      flora: rating(0),
      fauna: rating(0),
      advancement: rating(0),
      abnormalGravity: new NumberField({ required: true, integer: true, min: 0, max: 3, initial: 0 }),
      ravaged: new BooleanField(),
      powerfulFauna: new BooleanField(),
      multipleStars: new BooleanField(),
      inhospitable: new BooleanField(),
      lifeforce: new NumberField({ required: true, nullable: true, min: 0, initial: null }),
      customFactors: new StringField({ initial: "" }),
      species: new StringField({ initial: "" }),
      societies: new StringField({ initial: "" }),
      locations: new StringField({ initial: "" }),
      figures: new StringField({ initial: "" }),
      notes: new StringField({ initial: "" })
    };
  }

  get statistics() {
    return planetStatistics(this);
  }
}
