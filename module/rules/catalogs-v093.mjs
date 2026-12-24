// Generated factual index; full rules remain at the linked official sources.
import { RACIAL_TRAITS_093 } from './data/racial-traits-v093.mjs';
import { TALENTS_093 } from './data/talents-v093.mjs';
import { TRANSFORMATIONS_093 } from './data/transformations-v093.mjs';
import { SIGNATURE_MODIFIERS_093 } from './data/signature-modifiers-v093.mjs';
import { REFERENCE_METADATA_093 } from './data/migration-maps-v093.mjs';
import { newForms, updatedFactors } from './data/additions-v093.mjs';
export const CATALOGS_093 = {
  racialTraits: { ...RACIAL_TRAITS_093, factors:updatedFactors(RACIAL_TRAITS_093.factors) }, talents: TALENTS_093,
  transformations: { ...TRANSFORMATIONS_093, ...newForms },
  advantages: {
    ...SIGNATURE_MODIFIERS_093.Advantages,
    'Drain Life': {
      tpPerRank: [8], maxRanks: 1, requirement: 'Physical com acesso a Draining Attack',
      effect: 'Permite aplicar Draining Attack a esta Signature Technique.',
      source: 'https://dbu-rpg.com/monstrous-traits/#drain-life'
    }
  },
  disadvantages: SIGNATURE_MODIFIERS_093.Disadvantages,
  ...REFERENCE_METADATA_093
};
