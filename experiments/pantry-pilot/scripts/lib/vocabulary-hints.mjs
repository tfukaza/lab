// Seed data and sanity bounds for the LLM vocabulary pass.
//
// DELIBERATELY CONTAINS NO MATCHING LOGIC. An earlier iteration of this file had regex rules for
// deriving canonical names from raw ingredient text and for classifying duplicate pairs. That is
// the same approach that produced `of scallion`, `ginger,`, `carrots, thinly` and a bell pepper
// modelled as a 6-tbsp spice jar — regex cannot tell "red pepper (flakes)" from "red pepper
// (bell)", and every near-miss silently invents a new ingredient.
//
// Mapping raw text to canonical ingredients is done by an LLM at BUILD time, constrained by a
// JSON-schema enum so it cannot emit a name outside the vocabulary, then reviewed and committed.
// Everything below is hints and bounds for that pass — never a substitute for it.

/** Approximate ounces per unit for discrete items. Used to seed and sanity-check the LLM. */
export const EACH_OUNCES_HINTS = {
  lemon: 3, lime: 2.5, orange: 6, apple: 6, avocado: 6, banana: 4,
  egg: 1.8, 'yellow onion': 6, 'red onion': 6, shallot: 1.5,
  'bell pepper': 6, cucumber: 8, 'corn tortilla': 1.2, 'flour tortilla': 1.6,
  'green onion': 0.5, garlic: 0.18, potato: 6, 'baby potato': 1.5, 'sweet potato': 8,
  carrot: 2.5, celery: 1.4
};

/**
 * Ounces per SLICE. Recipe text says "8 slices" for bread, bacon, tomato and cheese — 202
 * ingredient lines in the provider data use a slice measure. Without this, "8 slices of bread"
 * converts through ounces-per-WHOLE-unit and orders eight loaves.
 */
export const SLICE_OUNCES = {
  bread: 1, 'rye bread': 1, baguette: 1.2,
  bacon: 0.5, ham: 0.7, prosciutto: 0.35,
  tomato: 0.5, onion: 0.5, 'red onion': 0.5, cucumber: 0.4,
  mozzarella: 0.7, cheddar: 0.7, feta: 0.7, 'swiss cheese': 0.7,
  lemon: 0.3, lime: 0.25, ginger: 0.05, jalapeno: 0.1
};
export const DEFAULT_SLICE_OUNCES = 0.75;

/** Known synonym pairs, given to the LLM as worked examples of consolidation. */
export const SYNONYM_EXAMPLES = {
  aubergine: 'eggplant', courgette: 'zucchini', coriander: 'cilantro', rocket: 'arugula',
  prawn: 'shrimp', 'corn flour': 'cornstarch', 'kosher salt': 'salt', 'sea salt': 'salt',
  'canola oil': 'cooking oil', 'vegetable oil': 'cooking oil', 'sunflower oil': 'cooking oil',
  'tinned tomatos': 'crushed tomato', 'buffalo wing sauce': 'buffalo sauce',
  'shredded parmesan': 'parmesan', 'feta cheese': 'feta', 'salmon fillet': 'salmon',
  'penne pasta': 'penne', 'broccoli floret': 'broccoli', 'baby spinach': 'spinach'
};

/** Pairs that look like duplicates but are genuinely different products. */
export const DISTINCT_EXAMPLES = [
  ['brown rice', 'white rice'], ['butter', 'peanut butter'], ['beef', 'beef broth'],
  ['apple', 'apple cider vinegar'], ['bread', 'pita bread'], ['onion', 'red onion'],
  ['potato', 'sweet potato'], ['black pepper', 'bell pepper'], ['oil', 'olive oil'],
  ['tomato', 'tomato paste'], ['tomato', 'crushed tomato']
];

/** Sanity bounds the LLM output must satisfy; enforced by scripts/lib/validate.mjs. */
export const BOUNDS = {
  eachOunces: [0.01, 64],  // a bay leaf really is ~0.02 oz
  shelfLifeDays: { produce: 30, meat: 21, dairy: 90, pantry: 3650 },
  categories: ['produce', 'meat', 'pantry', 'dairy'],
  units: ['count', 'oz']
};
