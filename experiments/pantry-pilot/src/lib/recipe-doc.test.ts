import { describe, expect, it } from 'vitest';
import { buildRecipeDoc, splitInstructions } from './recipe-doc';
import { RECIPES } from './recipes';

/**
 * The catalog stores instructions in four dialects; these tests pin one real recipe per dialect so
 * an importer change that reshapes the blobs breaks loudly here rather than quietly rendering
 * "step 1" or "Serves 2" as cooking text on the page and in the PDF.
 */

const byId = (id: string) => {
  const recipe = RECIPES.find((candidate) => candidate.id === id);
  if (!recipe) throw new Error(`Catalog no longer has ${id} — repin these tests`);
  return recipe;
};

describe('splitInstructions', () => {
  it('splits `step N` line markers and leaves no marker residue', () => {
    const steps = splitInstructions(byId('themealdb-53278').instructions);
    expect(steps.length).toBeGreaterThanOrEqual(2);
    for (const step of steps) {
      expect(step).not.toMatch(/^step\s+\d+/i);
      expect(step.trim()).toBeTruthy();
    }
  });

  it('splits numbered markers and drops the "Serves N" preamble (skillet pork chops)', () => {
    const steps = splitInstructions(byId('themealdb-52994').instructions);
    expect(steps.length).toBeGreaterThanOrEqual(5);
    for (const step of steps) {
      expect(step).not.toMatch(/^\d+[.)]/);
      expect(step).not.toMatch(/^serves\s+\d+/i);
    }
    expect(steps[0]).toContain('preheat oven');
  });

  it('splits blank-line paragraphs (chicken quinoa greek salad)', () => {
    const steps = splitInstructions(byId('themealdb-53011').instructions);
    expect(steps.length).toBeGreaterThanOrEqual(3);
    expect(steps[0]).toContain('quinoa');
    // Internal line breaks collapse: each step is one flowing paragraph.
    for (const step of steps) expect(step).not.toMatch(/\n/);
  });

  it('keeps a single undelimited paragraph as exactly one step', () => {
    expect(splitInstructions(byId('themealdb-53078').instructions)).toHaveLength(1);
  });

  it('returns [] for the seed recipes with no verified steps', () => {
    expect(splitInstructions(byId('beef-broccoli').instructions)).toEqual([]);
  });

  it('keeps a real un-numbered lead-in ahead of numbered steps', () => {
    const steps = splitInstructions('Get everything ready first.\n1. Chop.\n2. Cook.');
    expect(steps).toEqual(['Get everything ready first.', 'Chop.', 'Cook.']);
  });
});

describe('buildRecipeDoc', () => {
  it('resolves ingredient registry labels and display amounts', () => {
    const doc = buildRecipeDoc(byId('themealdb-53011'));
    expect(doc.ingredients.length).toBeGreaterThan(0);
    for (const ingredient of doc.ingredients) {
      expect(ingredient.label).toBeTruthy();
      // canonical keys are kebab-case; labels are human words
      expect(ingredient.label).not.toMatch(/-/);
      expect(ingredient.amountLabel).toMatch(/^\d+(\.\d+)?( oz)?$/);
    }
  });

  it('builds the meta line from real fields', () => {
    const doc = buildRecipeDoc(byId('themealdb-53011'));
    expect(doc.metaLine).toContain('25 min');
    expect(doc.metaLine).toContain('serves 4');
    expect(doc.metaLine).toContain('moderate');
  });

  it('points the PDF at the same-origin image proxy, not the remote host', () => {
    const doc = buildRecipeDoc(byId('themealdb-52994'));
    expect(doc.imageProxyPath).toBe('/api/recipe-image/themealdb-52994');
    expect(doc.imageUrl).toMatch(/^https:\/\//);
  });

  it('always carries attribution', () => {
    expect(buildRecipeDoc(byId('themealdb-53011')).attribution).toContain('TheMealDB');
    expect(buildRecipeDoc(byId('beef-broccoli')).attribution).toBeTruthy();
  });
});
