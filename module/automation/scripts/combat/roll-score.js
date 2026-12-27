import { rollLinked093 } from "../../../rules/profiles-v093.mjs";

export async function rollScore(formula, linkMode, extraFormula, setup, interpret, inspect) {
  const { roll } = await rollLinked093(formula, linkMode, inspect);
  const natural = roll.dice[0]?.results?.[0]?.result;
  const result = interpret(natural, roll.dice[0]?.faces);
  const criticalRoll = result.critical && setup.critFormula ? await new Roll(setup.critFormula).evaluate() : null;
  const extra = extraFormula ? await new Roll(extraFormula).evaluate() : null;
  const total = roll.total + (result.strikeAdjustment || 0) + (criticalRoll?.total || 0)
    + (extra?.total || 0) - (result.botch ? setup.botchPenalty : 0);
  return { ...result, total, roll, criticalRoll, extra };
}
