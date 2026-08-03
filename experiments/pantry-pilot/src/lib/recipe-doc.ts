import { getIngredient, type Recipe } from './recipes';

/**
 * The recipe as a document — one flat model consumed by the recipe page, the pick-page preview,
 * and the PDF renderer, so all three surfaces agree on labels, step numbering and attribution.
 * Mirrors handoff.ts: pure functions over the catalog, no DOM, unit-tested.
 */

export type RecipeDocIngredient = {
  label: string;
  /** "4 oz" for weight rows, "2" for count rows. Display-ready. */
  amountLabel: string;
  optional: boolean;
};

export type RecipeDoc = {
  id: string;
  title: string;
  /** "~25 min · serves 2 · moderate · adjustable · Pork · American" */
  metaLine: string;
  sourceLine: string;
  sourceUrl: string | null;
  /** The remote photo, for <img> display — no CORS needed to show it. */
  imageUrl: string;
  /** Same photo through our own origin, for embedding bytes into a PDF. */
  imageProxyPath: string;
  ingredients: RecipeDocIngredient[];
  /** One entry per numbered step. Empty when the catalog has no verified steps. */
  steps: string[];
  attribution: string;
};

/** Collapse a chunk's internal line breaks — a step reads as one flowing paragraph. */
function flatten(chunk: string): string {
  return chunk.replace(/\s+/g, ' ').trim();
}

/**
 * The catalog stores instructions as ONE blob in four dialects:
 *
 *   `step N` line markers   (TheMealDB/BBC imports)
 *   `1.` / `1)` markers      (HelloFresh-style, sometimes with a "Serves N" preamble)
 *   blank-line paragraphs    (each paragraph is one step)
 *   a single paragraph       (honestly one step — never fake sentence splitting)
 *
 * Empty instructions mean the catalog has none; the caller shows a fallback, so `[]` here.
 */
export function splitInstructions(instructions: string): string[] {
  const text = instructions.replace(/\r\n/g, '\n').trim();
  if (!text) return [];

  const stepMarker = /^[ \t]*step\s+\d+[.:]?[ \t]*$/im;
  if (stepMarker.test(text)) {
    return text
      .split(/^[ \t]*step\s+\d+[.:]?[ \t]*$/gim)
      .map(flatten)
      .filter(Boolean);
  }

  const numberedMarker = /^\s*\d+[.)]\s*/gm;
  if ((text.match(numberedMarker) ?? []).length >= 2) {
    const chunks = text.split(numberedMarker).map(flatten);
    // Text before the first marker is dropped only when it is meta the doc already carries
    // ("Serves 2"); anything else is a real un-numbered first step and stays.
    if (chunks.length && (!chunks[0] || /^serves\s+\d+$/i.test(chunks[0]))) chunks.shift();
    return chunks.filter(Boolean);
  }

  if (/\n\s*\n/.test(text)) {
    return text.split(/\n\s*\n/).map(flatten).filter(Boolean);
  }

  return [flatten(text)];
}

/** "4 oz" / "0.5 oz" / "2" — trailing zeros trimmed by Number's own formatting. */
function amountLabel(amount: number, unit: 'oz' | 'count'): string {
  const n = Number(amount.toFixed(2));
  return unit === 'oz' ? `${n} oz` : `${n}`;
}

export function buildRecipeDoc(recipe: Recipe): RecipeDoc {
  const meta: string[] = [
    `${recipe.minutesEstimated ? '~' : ''}${recipe.minutes} min`,
    `serves ${recipe.baseServings}`
  ];
  if (recipe.fit) {
    meta.push(recipe.fit.difficulty);
    if (recipe.fit.heat !== 'not_spicy') meta.push(recipe.fit.heat.replace('_', ' '));
  }
  if (recipe.category) meta.push(recipe.category);
  if (recipe.area) meta.push(recipe.area);

  const fromMealDb = recipe.source.toLowerCase().includes('themealdb');
  return {
    id: recipe.id,
    title: recipe.name,
    metaLine: meta.join(' · '),
    sourceLine: recipe.source,
    sourceUrl: recipe.sourceUrl,
    imageUrl: recipe.image,
    imageProxyPath: `/api/recipe-image/${recipe.id}`,
    ingredients: recipe.ingredients.map((ingredient) => ({
      label: getIngredient(ingredient.canonical).label,
      amountLabel: amountLabel(ingredient.amount, ingredient.unit),
      optional: ingredient.optional
    })),
    steps: splitInstructions(recipe.instructions),
    attribution: fromMealDb
      ? 'Recipe data and imagery from TheMealDB (themealdb.com).'
      : `Recipe: ${recipe.source}. Photo via Unsplash.`
  };
}
