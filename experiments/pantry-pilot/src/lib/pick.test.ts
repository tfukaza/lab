import { describe, expect, it } from 'vitest';
import { pickForMe, weekFromSelection, coversMeals, PICK_FOR_ME_COUNT } from './pick';
import { checkVariety } from './variety';
import { RECIPES, ELIGIBLE_RECIPES } from './recipes';
import { resolvePantry } from './planner';
import { estimateWeek } from './estimate';
import { weekProblems } from './week';
import { DEFAULT_TASK, byDefault } from './task';
import { buildCostAudit } from './audit';

/**
 * The adapter between the three-step UI and the engine. What matters here is that the
 * simplification did not quietly drop the engine guarantees: "Pick for me" still inherits the
 * budget gate and completeness, and a manual selection still prices and audits through the same
 * arithmetic as everything else.
 */

describe('pick for me', () => {
  it('returns the requested number instantly, from bundled data', () => {
    const started = performance.now();
    const ids = pickForMe({ count: PICK_FOR_ME_COUNT });
    expect(performance.now() - started).toBeLessThan(100);
    expect(ids).toHaveLength(PICK_FOR_ME_COUNT);
  });

  it('honours the requested count', () => {
    expect(pickForMe({ count: 1 })).toHaveLength(1);
    expect(pickForMe({ count: 5 })).toHaveLength(5);
    expect(pickForMe({ count: 7 })).toHaveLength(7);
  });

  it('only ever picks recommendable recipes', () => {
    const eligible = new Set(ELIGIBLE_RECIPES.map((recipe) => recipe.id));
    for (const id of pickForMe({ count: 5 })) expect(eligible.has(id), id).toBe(true);
  });

  it('respects the pool — the applied filters, not the whole catalog', () => {
    // A seafood filter hands over only seafood ids; every pick must come from them.
    const seafood = ELIGIBLE_RECIPES.filter((recipe) => recipe.category === 'Seafood').map((recipe) => recipe.id);
    const ids = pickForMe({ count: 3, pool: seafood });
    for (const id of ids) expect(seafood).toContain(id);
  });

  it('answers short rather than padding from outside the pool', () => {
    // Two allowed recipes, three requested: the honest answer is two, not two plus a stowaway.
    const tiny = ELIGIBLE_RECIPES.slice(0, 2).map((recipe) => recipe.id);
    const ids = pickForMe({ count: 3, pool: tiny });
    expect(ids).toHaveLength(2);
    for (const id of ids) expect(tiny).toContain(id);
  });

  it('deals a different hand when the salt changes, and the same hand when it does not', () => {
    const first = pickForMe({ count: 3, salt: 0 });
    const again = pickForMe({ count: 3, salt: 0 });
    const rerolled = pickForMe({ count: 3, salt: 1 });
    expect(again).toEqual(first);
    // With a 16-wide window and 3 picks, an identical reroll would be a broken shuffle.
    expect(rerolled).not.toEqual(first);
  });

  it('enforces pairwise variety when the pool allows it', () => {
    const picks = pickForMe({ count: 3 })
      .map((id) => ELIGIBLE_RECIPES.find((recipe) => recipe.id === id)!)
      .filter(Boolean);
    expect(checkVariety(picks).passes).toBe(true);
  });

  it('still fills the count when variety is impossible within the filters', () => {
    // A pool of near-identical dishes: variety cannot hold, but a user who asked for N filtered
    // meals gets N — the second pass fills rather than shrugging.
    const seafood = ELIGIBLE_RECIPES.filter((recipe) => recipe.category === 'Seafood').map((recipe) => recipe.id);
    const wanted = Math.min(5, seafood.length);
    expect(pickForMe({ count: wanted, pool: seafood })).toHaveLength(wanted);
  });
});

describe('a manual selection as a week', () => {
  const someIds = () => RECIPES.slice(0, 3).map((recipe) => recipe.id);

  it('accounts for every produced portion with zero unresolved surplus', () => {
    const week = weekFromSelection(someIds(), 2, resolvePantry([]));
    // The task shape below mirrors the selection so weekProblems can check the allocation ledger.
    const task = {
      ...DEFAULT_TASK,
      dinners: byDefault(3),
      cookCount: byDefault(3),
      leftoverDinners: byDefault(0),
      peopleFed: byDefault(2)
    };
    const problems = weekProblems(week, task).filter((problem) => problem.message.includes('portion'));
    expect(problems).toEqual([]);
  });

  it('prices identically to the batch math the cards show', () => {
    const ids = someIds();
    const week = weekFromSelection(ids, 2, resolvePantry([]));
    for (const cook of week.cooks) {
      const recipe = RECIPES.find((candidate) => candidate.id === cook.recipeId)!;
      expect(cook.producedPortions).toBe(coversMeals(recipe, 2).makes);
    }
  });

  it('still reconciles in the cost audit', () => {
    const week = weekFromSelection(someIds(), 2, resolvePantry([]));
    const estimate = estimateWeek(week, resolvePantry([]));
    expect(buildCostAudit(week, estimate).reconciles).toBe(true);
  });

  it('skips ids that are not in the catalog rather than crashing', () => {
    const week = weekFromSelection(['not-a-recipe', someIds()[0]], 1, resolvePantry([]));
    expect(week.cooks).toHaveLength(1);
  });
});

describe('covers-meals information', () => {
  it('says covers 2 when a 4-serving cook feeds 2', () => {
    const fourServing = RECIPES.find((recipe) => recipe.baseServings === 4)!;
    const info = coversMeals(fourServing, 2);
    expect(info.makes).toBe(4);
    expect(info.covers).toBe(2);
    expect(info.label).toBe('makes 4 · covers 2 meals');
  });

  it('drops the covers clause when it covers only this meal', () => {
    const twoServing = RECIPES.find((recipe) => recipe.baseServings === 2)!;
    expect(coversMeals(twoServing, 2).label).toBe('makes 2');
  });
});
