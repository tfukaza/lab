import { error } from '@sveltejs/kit';
import { RECIPES } from '$lib/recipes';
import { buildRecipeDoc } from '$lib/recipe-doc';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ params }) => {
  const recipe = RECIPES.find((candidate) => candidate.id === params.id);
  if (!recipe) throw error(404, 'No such recipe');
  return { doc: buildRecipeDoc(recipe) };
};
