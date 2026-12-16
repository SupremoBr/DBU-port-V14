import assert from "node:assert/strict";
import test from "node:test";

globalThis.foundry = { abstract: { TypeDataModel: class {} } };
globalThis.ActorSheet = class {
  async submit() {}
};

const { planetStatistics } = await import("../module/data-models/planet.mjs");
const { DBUPlanetSheet } = await import("../module/sheets/planet-sheet.mjs");

const baseline = { size: 4, flora: 3, fauna: 2, advancement: 6, abnormalGravity: 0, lifeforce: null };

test("planet gravity has three size brackets plus any abnormal gravity", () => {
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6].map(size => planetStatistics({ ...baseline, size }).gravity),
    [0, 0, 0, 1, 1, 2]
  );
  assert.equal(planetStatistics({ ...baseline, size: 6, abnormalGravity: 3 }).gravity, 5);
});

test("planet factors affect maximum Lifeforce, while advancement does not", () => {
  assert.equal(planetStatistics(baseline).max, 18);
  assert.equal(planetStatistics({ ...baseline, ravaged: true }).max, 9);
  assert.equal(planetStatistics({ ...baseline, powerfulFauna: true }).max, 22);
  assert.equal(planetStatistics({ ...baseline, multipleStars: true }).max, 22);
  assert.deepEqual(planetStatistics({
    ...baseline, fauna: 0, ravaged: true, powerfulFauna: true, multipleStars: true, lifeforce: 20
  }), { gravity: 1, advancement: 0, lifeforce: 13, max: 13, monthlyRecovery: 3.25 });
});

test("planet sheet writes recovery, rolled attributes and updated limits to the actor", async () => {
  let stored = { ...baseline, lifeforce: 16 };
  const sheet = new DBUPlanetSheet();
  sheet.isEditable = true;
  sheet.actor = {
    get system() {
      return { toObject: () => ({ ...stored }), statistics: planetStatistics(stored) };
    },
    async update(changes) {
      for (const [key, value] of Object.entries(changes)) stored[key.slice("system.".length)] = value;
    }
  };
  const activate = async action => {
    const button = { dataset: { planetAction: action } };
    await sheet._onPlanetAction({ preventDefault() {}, currentTarget: button });
    assert.equal(button.disabled, false);
  };
  await activate("recover");
  assert.equal(stored.lifeforce, 18);
  stored.lifeforce = 10;
  await activate("recover");
  assert.equal(stored.lifeforce, 14.5);

  const rolls = [1, 1, 1, 3, 5];
  globalThis.Roll = class {
    constructor(formula) { assert.equal(formula, "1d6"); }
    async evaluate() { return { total: rolls.shift() }; }
  };
  await activate("roll-attributes");
  assert.deepEqual(stored, { size: 1, flora: 1, fauna: 1, advancement: 3, abnormalGravity: 0, lifeforce: 6 });
  await activate("roll-gravity");
  assert.equal(stored.abnormalGravity, 3);
  assert.deepEqual(sheet._planetLimits({ fauna: 0 }), { "system.advancement": 0, "system.lifeforce": 4 });
});
