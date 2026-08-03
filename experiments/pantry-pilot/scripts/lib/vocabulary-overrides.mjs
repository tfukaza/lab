// Human decisions that override the LLM vocabulary pass.
//
// The model is a good proposer and an unreliable decider. It repeatedly merged "red pepper" into
// "bell pepper" even with an explicit prompt rule against it — British recipe text uses them
// interchangeably, so the training data pulls that way. Re-prompting is a dice roll; a committed
// override is a decision.
//
// This is exact-string authority, not pattern matching. Every entry is a call a human made, and
// it survives re-running the standardizer. When you correct something during review, record it
// here so the correction is not lost the next time the vocabulary is regenerated.

/**
 * raw ingredient string (lowercased) -> canonical id. Applied after the LLM pass.
 *
 * Governing test for every entry: WOULD A SHOPPER BUY A DIFFERENT PRODUCT? If yes, it is a
 * separate canonical, however similar the names look.
 */
export const MAPPING_OVERRIDES = {
  // --- peppers: colour is a different SKU at a different price -----------------------------
  'red pepper': 'red pepper',
  'red peppers': 'red pepper',
  'green pepper': 'green pepper',
  'green peppers': 'green pepper',
  'scotch bonnet': 'scotch bonnet',   // ~30x hotter than a jalapeno; not substitutable
  'red chilli': 'red chilli',
  'green chilli': 'green chilli',

  // --- fresh vs dried: different aisle, different shelf life -------------------------------
  'dried parsley flakes': 'parsley flake',   // 365-day jar, not the 7-day fresh bunch
  'dried apricots': 'dried apricot',

  // --- canned fish is pantry stock, not 3-day-shelf fresh meat -----------------------------
  sardines: 'sardine',
  pilchards: 'pilchard',

  // --- beef cuts differ by several dollars a pound -----------------------------------------
  'ground beef': 'ground beef',
  'sirloin steak': 'sirloin steak',
  'sirloin steak strips': 'sirloin steak',
  'corned beef': 'corned beef',
  oxtail: 'oxtail',

  // --- chicken cuts ------------------------------------------------------------------------
  'chicken wings': 'chicken wing',
  chicken: 'chicken',                 // bare "Chicken" is not specifically breast

  // --- these are simply not the same food --------------------------------------------------
  breadcrumbs: 'breadcrumb',          // breadcrumbs are not bread
  'green olives': 'green olive',
  'broad beans': 'broad bean',        // fava beans are not peas
  'clotted cream': 'clotted cream',   // spoonable, different aisle from pourable cream
  'double cream': 'heavy cream',      // British name for the same product — merge is correct
  'chicken stock cube': 'stock cube',  // bouillon, not liquid broth
  'greek yogurt': 'greek yogurt',     // thicker, pricier, its own SKU
  'plain greek yogurt': 'greek yogurt',
  'brown sugar': 'brown sugar',
  'baby potatoes': 'baby potato',
  'baby new potatoes': 'baby potato',
  'new potatoes': 'baby potato',
  'shiitake mushrooms': 'shiitake mushroom',
  'silken tofu': 'silken tofu',       // a distinct canonical already existed but went unused
  'dijon mustard': 'dijon mustard',   // ditto
  'sesame seed oil': 'sesame oil',    // had been folded into generic cooking oil
  'pita bread': 'pita bread',
  'rye bread': 'rye bread',
  'bryndza cheese': 'feta',           // sheep cheese; feta is the right shelf analogue

  // --- rice: brown is not white ------------------------------------------------------------
  rice: 'white rice',
  'jasmine rice': 'white rice',

  // --- model left these dangling -----------------------------------------------------------
  lentils: 'lentil',
  'lasagne sheets': 'lasagna',
  lasagne: 'lasagna'
};

/** Canonicals to drop entirely — superseded by the splits above. */
export const CANONICAL_DELETIONS = [
  'cheese',          // was a catch-all holding only bryndza; now mapped to feta
  'dry white wine',  // duplicate of white wine
  'apricot',         // only use was dried apricots, now its own entry
  'rice'             // ambiguous catch-all; brown rice and white rice are the real products
];

/**
 * Reviewed and confirmed correct as-is. These were flagged by the model as ambiguous, inspected
 * against the source recipes, and judged right — usually because the ambiguity was removed by a
 * split above. `bread` now only receives baguette/bread/crusty bread; `sugar` only the white
 * sugars; `yogurt` only natural yoghurt.
 *
 * Recorded explicitly so a reviewer can tell "confirmed correct" from "not yet looked at".
 */
export const ACCEPTED_AS_IS = [
  'beef', 'black olive', 'black pepper', 'bread', 'brown rice', 'cannellini bean', 'caraway',
  'cavatappi', 'chicken breast', 'chicken broth', 'chicken sausage', 'chili bean paste',
  'chili powder', 'cider', 'cooking oil', 'daikon', 'egg', 'fish', 'five spice', 'flour',
  'green pepper', 'jalapeno', 'lamb', 'mushroom', 'mustard', 'pastry', 'peanut', 'potato',
  'red pepper flake', 'sesame sauce', 'sherry', 'sugar', 'tofu', 'turkey', 'vegetable',
  'vinegar', 'white wine', 'yogurt'
];

/**
 * Canonical -> canonical rewrites, applied to whatever the model assigned. MAPPING_OVERRIDES is
 * keyed on the raw string; this catches the other direction, where the model invents a variant id
 * (a plural, or a near-synonym) for a raw string we did not anticipate.
 */
export const CANONICAL_RENAMES = {
  lentils: 'lentil',
  lasagne: 'lasagna',
  peppers: 'bell pepper',
  pepper: 'black pepper',
  // singular form — the registry is singular by rule
  capers: 'caper',
  chives: 'chive',
};

/**
 * Definitions for canonicals introduced by the overrides above. Merged into the vocabulary only
 * when the id is not already present.
 */
export const CANONICAL_OVERRIDES = [
  // peppers and chillies
  { canonical: 'red pepper', label: 'Red pepper', unit: 'count', eachOunces: 6, category: 'produce', shelfLifeDays: 14, assumedOwned: false },
  { canonical: 'green pepper', label: 'Green pepper', unit: 'count', eachOunces: 6, category: 'produce', shelfLifeDays: 14, assumedOwned: false },
  { canonical: 'scotch bonnet', label: 'Scotch bonnet chilli', unit: 'count', eachOunces: 0.3, category: 'produce', shelfLifeDays: 14, assumedOwned: false },
  { canonical: 'red chilli', label: 'Red chilli', unit: 'count', eachOunces: 0.5, category: 'produce', shelfLifeDays: 14, assumedOwned: false },
  { canonical: 'green chilli', label: 'Green chilli', unit: 'count', eachOunces: 0.5, category: 'produce', shelfLifeDays: 14, assumedOwned: false },

  // fresh vs dried
  { canonical: 'parsley flake', label: 'Dried parsley flakes', unit: 'oz', eachOunces: null, category: 'pantry', shelfLifeDays: 365, assumedOwned: false },
  { canonical: 'dried apricot', label: 'Dried apricots', unit: 'oz', eachOunces: null, category: 'pantry', shelfLifeDays: 365, assumedOwned: false },

  // canned fish — pantry stock, NOT 3-day fresh meat
  { canonical: 'sardine', label: 'Sardines', unit: 'oz', eachOunces: null, category: 'pantry', shelfLifeDays: 730, assumedOwned: false },
  { canonical: 'pilchard', label: 'Pilchards', unit: 'oz', eachOunces: null, category: 'pantry', shelfLifeDays: 730, assumedOwned: false },

  // beef cuts
  { canonical: 'ground beef', label: 'Ground beef', unit: 'oz', eachOunces: null, category: 'meat', shelfLifeDays: 3, assumedOwned: false },
  { canonical: 'sirloin steak', label: 'Sirloin steak', unit: 'oz', eachOunces: null, category: 'meat', shelfLifeDays: 3, assumedOwned: false },
  { canonical: 'corned beef', label: 'Corned beef', unit: 'oz', eachOunces: null, category: 'meat', shelfLifeDays: 14, assumedOwned: false },
  { canonical: 'oxtail', label: 'Oxtail', unit: 'oz', eachOunces: null, category: 'meat', shelfLifeDays: 3, assumedOwned: false },
  { canonical: 'chicken wing', label: 'Chicken wings', unit: 'oz', eachOunces: null, category: 'meat', shelfLifeDays: 3, assumedOwned: false },
  { canonical: 'chicken', label: 'Chicken', unit: 'oz', eachOunces: null, category: 'meat', shelfLifeDays: 3, assumedOwned: false },

  // distinct products previously merged
  { canonical: 'breadcrumb', label: 'Breadcrumbs', unit: 'oz', eachOunces: null, category: 'pantry', shelfLifeDays: 180, assumedOwned: false },
  { canonical: 'green olive', label: 'Green olives', unit: 'oz', eachOunces: null, category: 'pantry', shelfLifeDays: 365, assumedOwned: false },
  { canonical: 'broad bean', label: 'Broad beans', unit: 'oz', eachOunces: null, category: 'produce', shelfLifeDays: 7, assumedOwned: false },
  { canonical: 'clotted cream', label: 'Clotted cream', unit: 'oz', eachOunces: null, category: 'dairy', shelfLifeDays: 14, assumedOwned: false },
  { canonical: 'stock cube', label: 'Stock cubes', unit: 'count', eachOunces: 0.4, category: 'pantry', shelfLifeDays: 365, assumedOwned: false },
  { canonical: 'greek yogurt', label: 'Greek yogurt', unit: 'oz', eachOunces: null, category: 'dairy', shelfLifeDays: 14, assumedOwned: false },
  { canonical: 'brown sugar', label: 'Brown sugar', unit: 'oz', eachOunces: null, category: 'pantry', shelfLifeDays: 365, assumedOwned: false },
  { canonical: 'baby potato', label: 'Baby potatoes', unit: 'oz', eachOunces: null, category: 'produce', shelfLifeDays: 14, assumedOwned: false },
  { canonical: 'shiitake mushroom', label: 'Shiitake mushrooms', unit: 'oz', eachOunces: null, category: 'produce', shelfLifeDays: 7, assumedOwned: false },
  { canonical: 'pita bread', label: 'Pita bread', unit: 'count', eachOunces: 2, category: 'pantry', shelfLifeDays: 7, assumedOwned: false },
  { canonical: 'rye bread', label: 'Rye bread', unit: 'oz', eachOunces: null, category: 'pantry', shelfLifeDays: 7, assumedOwned: false },
  { canonical: 'white rice', label: 'White rice', unit: 'oz', eachOunces: null, category: 'pantry', shelfLifeDays: 365, assumedOwned: false },

  { canonical: 'lentil', label: 'Lentils', unit: 'oz', eachOunces: null, category: 'pantry', shelfLifeDays: 365, assumedOwned: false },
  { canonical: 'lasagna', label: 'Lasagna sheets', unit: 'oz', eachOunces: null, category: 'pantry', shelfLifeDays: 365, assumedOwned: false }
];

/**
 * Field-level corrections applied to whatever the model produced, by canonical id.
 * Used for the handful of entries whose unit or weight came back wrong or missing.
 */
export const FIELD_OVERRIDES = {
  'bay leaf': { unit: 'count', eachOunces: 0.02 },
  lettuce: { unit: 'count', eachOunces: 12 },
  orange: { unit: 'count', eachOunces: 6 },
  papaya: { unit: 'count', eachOunces: 16 },
  pea: { unit: 'oz', eachOunces: null },          // peas are bought by weight, never counted
  parsley: { category: 'produce', shelfLifeDays: 7 }, // the FRESH herb; flakes are their own entry

  // Stale labels left over from before the splits. The alias index includes lowercased labels,
  // so "Red Chilli" on the jalapeno entry collided with the real `red chilli` ingredient.
  jalapeno: { label: 'Jalapeño' },
  yogurt: { label: 'Yogurt' },

  // Category / shelf-life corrections caught by validation.
  soybean: { category: 'pantry' },                    // dried soybeans are shelf-stable
  'corned beef': { category: 'pantry', shelfLifeDays: 730 }, // the canned product
  'caesar dressing': { shelfLifeDays: 180 },          // bottled dressing keeps far longer than 30d
  pumpkin: { packages: [{ size: 1, label: 'each', price: 4.99, confidence: 'estimate' }] }, // was mixing fresh and canned

  // Was `count` with eachOunces 16 — i.e. one unit = one loaf — while its packages were sized in
  // ounces. Recipes say "8 slices", which then ordered EIGHT LOAVES. Bread is bought by weight.
  bread: { unit: 'oz', eachOunces: null },

  // Package `size` must be in the ingredient's own unit. The package proposer read "size" as a
  // CONTAINER COUNT for these, so "1 pint" of grape tomatoes became size:1 -> $2.99 per OUNCE,
  // and the at-risk banner claimed $27.96 of food where the truth is about $8.
  'grape tomato': { unit: 'oz', eachOunces: null, packages: [
    { size: 10, label: '1 pint', price: 2.99, confidence: 'estimate' },
    { size: 20, label: '2 pint', price: 4.99, confidence: 'estimate' }
  ] },
  beet: { packages: [
    { size: 5, label: 'each', price: 0.99, confidence: 'estimate' },
    { size: 16, label: '3 count bag', price: 2.49, confidence: 'estimate' }
  ] },
  daikon: { packages: [{ size: 16, label: 'each', price: 1.29, confidence: 'estimate' }] },
  radish: { packages: [{ size: 6, label: '1 bunch', price: 1.29, confidence: 'estimate' }] },
  pea: { packages: [
    { size: 16, label: '16 oz bag', price: 2.49, confidence: 'estimate' },
    { size: 32, label: '32 oz bag', price: 3.99, confidence: 'estimate' }
  ] },
  'white wine': { packages: [
    { size: 25.4, label: '750 ml bottle', price: 9.99, confidence: 'estimate' },
    { size: 50.7, label: '1.5 L bottle', price: 14.99, confidence: 'estimate' }
  ] },

  // Sold by pack weight, not counted. As `count` these produced nonsense: "6 oz grape tomatoes"
  // became 12 tomatoes, "8 oz baby carrots" became 3.2 carrots.
  carrot: { unit: 'oz', eachOunces: null, packages: [
    { size: 16, label: '1 lb bag', price: 1.99, confidence: 'estimate' },
    { size: 32, label: '2 lb bag', price: 3.49, confidence: 'estimate' }
  ] }
};

/**
 * Pairs that look like duplicates to the subset check but are genuinely different products.
 * Keeps `validateRegistry`'s duplicate detector from flagging deliberate distinctions.
 */
export const DISTINCT_OVERRIDES = [
  ['parsley', 'parsley flake'],   // fresh herb vs dried jar
  ['bell pepper', 'red pepper'],
  ['bell pepper', 'green pepper'],
  ['bell pepper', 'yellow pepper'],
  ['red pepper', 'red pepper flake'],
  ['black pepper', 'red pepper'],
  ['pepper', 'sichuan pepper']
];

/**
 * Reviewed subset pairs that are DELIBERATELY distinct products. Baselined once, after manually
 * confirming all 50 — they are the splits recorded above (beef/ground beef,
 * chicken/chicken breast, mustard/dijon mustard, ...) plus pre-existing legitimate pairs
 * (lemon/lemon juice, milk/coconut milk, vinegar/balsamic vinegar).
 *
 * With this baseline in place, the duplicate check now earns its keep: any NEW subset pair is an
 * accidental duplicate nobody has looked at.
 */
export const REVIEWED_DISTINCT_PAIRS = [
  ['apple', 'apple cider vinegar'],
  ['apple cider vinegar', 'cider'],
  ['apple cider vinegar', 'vinegar'],
  ['baby potato', 'potato'],
  ['balsamic vinegar', 'vinegar'],
  ['beef', 'beef broth'],
  ['beef', 'corned beef'],
  ['beef', 'ground beef'],
  ['bread', 'pita bread'],
  ['bread', 'rye bread'],
  ['brown sugar', 'sugar'],
  ['butter', 'peanut butter'],
  ['butter', 'vegan butter'],
  ['chicken', 'chicken breast'],
  ['chicken', 'chicken broth'],
  ['chicken', 'chicken sausage'],
  ['chicken', 'chicken thigh'],
  ['chicken', 'chicken wing'],
  ['chicken sausage', 'sausage'],
  ['coconut milk', 'milk'],
  ['corn tortilla', 'tortilla'],
  ['crushed tomato', 'tomato'],
  ['dijon mustard', 'mustard'],
  ['fish', 'fish sauce'],
  ['flour', 'flour tortilla'],
  ['flour', 'tempura flour'],
  ['flour tortilla', 'tortilla'],
  ['grape tomato', 'tomato'],
  ['greek yogurt', 'yogurt'],
  ['green onion', 'onion'],
  ['lemon', 'lemon juice'],
  ['milk', 'soy milk'],
  ['mushroom', 'shiitake mushroom'],
  ['onion', 'red onion'],
  ['onion', 'yellow onion'],
  ['parsley', 'parsley flakes'],
  ['pea', 'snow pea'],
  ['pea', 'yellow split pea'],
  ['peanut', 'peanut butter'],
  ['potato', 'sweet potato'],
  ['red pepper', 'red pepper flake'],
  ['rice vinegar', 'vinegar'],
  ['silken tofu', 'tofu'],
  ['tomato', 'tomato paste'],
  ['tomato', 'tomato sauce'],
  ['vegetable', 'vegetable stock'],
  ['vinegar', 'white vinegar'],
  ['vinegar', 'white wine vinegar'],
  ['white vinegar', 'white wine vinegar'],
  ['white wine', 'white wine vinegar']
];
