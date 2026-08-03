import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { validateRegistry, validateCatalog } from './lib/validate.mjs';
import { fitProblems, deriveSupportedYields } from './lib/fit-vocabulary.mjs';

const dataDir = resolve(process.cwd(), 'src/lib/data');
const args = process.argv.slice(2);
const registryOnly = args.includes('--registry-only');
const explicitRegistry = args.find((arg) => !arg.startsWith('--'));

const registryPath = explicitRegistry
  ? resolve(process.cwd(), explicitRegistry)
  : resolve(dataDir, 'ingredients.json');

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

const registry = await readJson(registryPath);
const registryErrors = validateRegistry(registry);

const grouped = new Map();
for (const error of registryErrors) {
  const key = error.match(/^\[([^\]]+)\]/)?.[1] ?? 'other';
  if (!grouped.has(key)) grouped.set(key, []);
  grouped.get(key).push(error);
}

console.log(`Registry: ${registryPath.replace(`${process.cwd()}/`, '')}`);
if (registryErrors.length) {
  console.error(`\n${registryErrors.length} registry error(s):`);
  for (const [key, list] of [...grouped].sort((a, b) => b[1].length - a[1].length)) {
    console.error(`\n  ${key} (${list.length}):`);
    for (const error of list.slice(0, 25)) console.error(`    - ${error.replace(/^\[[^\]]+\] /, '')}`);
    if (list.length > 25) console.error(`    … ${list.length - 25} more`);
  }
} else {
  const count = Array.isArray(registry) ? registry.length : registry.ingredients.length;
  console.log(`  ✓ ${count} canonical ingredients pass all registry checks.`);
}

if (registryOnly) {
  process.exitCode = registryErrors.length ? 1 : 0;
} else {
  const recipes = await readJson(resolve(dataDir, 'recipes.generated.json'));
  const { errors, warnings, coverage } = validateCatalog(recipes, registry, { expectedRecipes: 96 });

  console.log(`\nCatalog: ${recipes.length} recipes`);
  if (errors.length) {
    console.error(`\n${errors.length} catalog error(s):`);
    for (const error of errors.slice(0, 40)) console.error(`  - ${error}`);
    if (errors.length > 40) console.error(`  … ${errors.length - 40} more`);
  } else {
    console.log(`  ✓ every recipe ingredient resolves, with plausible amounts.`);
  }
  for (const warning of warnings) console.log(`  ⚠ ${warning}`);
  console.log(`  Coverage: ${coverage.used} registry entries used by recipes, ${coverage.unused.length} unused.`);

  // --- Fit metadata --------------------------------------------------------------------------
  //
  // Two different checks, and the difference matters.
  //
  // INCOMPLETE fit is not an error. A recipe with no verified difficulty, equipment or heat is a
  // legitimate browse-only catalog entry; target-design-v2 asks only that it never be recommended.
  //
  // INCONSISTENT fit IS an error. A supportedYields list that does not match what
  // deriveSupportedYields() produces from the recipe's own baseServings and scalable value means
  // the committed catalog was hand-edited away from the derivation — which is exactly how an
  // unsupported yield gets laundered into a plan as a verified fact.
  const fitErrors = [];
  const ineligible = [];
  for (const recipe of recipes) {
    const problems = fitProblems(recipe);
    if (problems.length) ineligible.push({ recipe, problems });
    if (!recipe.fit) continue;
    const expected = deriveSupportedYields(recipe.baseServings, recipe.fit.scalable);
    if (JSON.stringify(expected) !== JSON.stringify(recipe.fit.supportedYields)) {
      fitErrors.push(
        `${recipe.id}: supportedYields ${JSON.stringify(recipe.fit.supportedYields)} does not match ` +
        `${JSON.stringify(expected)} derived from baseServings ${recipe.baseServings} and scalable "${recipe.fit.scalable}"`
      );
    }
    if (recipe.fit.confidence === 'low') {
      fitErrors.push(`${recipe.id}: low-confidence fit records must be dropped, not committed`);
    }
  }

  const eligible = recipes.length - ineligible.length;
  console.log(`\nFit metadata: ${eligible} of ${recipes.length} recipes are baseline-eligible.`);
  if (fitErrors.length) {
    console.error(`\n${fitErrors.length} fit error(s):`);
    for (const error of fitErrors.slice(0, 20)) console.error(`  - ${error}`);
    if (fitErrors.length > 20) console.error(`  … ${fitErrors.length - 20} more`);
  }
  if (ineligible.length) {
    const byReason = new Map();
    for (const entry of ineligible) {
      for (const problem of entry.problems) byReason.set(problem, (byReason.get(problem) ?? 0) + 1);
    }
    for (const [reason, count] of [...byReason].sort((a, b) => b[1] - a[1]).slice(0, 10)) {
      console.log(`  ⚠ ${count}× ${reason}`);
    }
  }

  process.exitCode = registryErrors.length + errors.length + fitErrors.length ? 1 : 0;
}
