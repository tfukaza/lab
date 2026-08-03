import { error } from '@sveltejs/kit';
import { RECIPES } from '$lib/recipes';
import type { RequestHandler } from './$types';

/**
 * Same-origin bytes for a recipe photo, so the PDF renderer can embed it. The remote hosts
 * (TheMealDB, Unsplash) don't reliably send CORS headers, which would taint any client-side fetch;
 * displaying the photo in an <img> never needed this — only reading its bytes does.
 *
 * Only catalog ids resolve — this must never become an open proxy.
 */
export const GET: RequestHandler = async ({ params, setHeaders }) => {
  const recipe = RECIPES.find((candidate) => candidate.id === params.id);
  if (!recipe) throw error(404, 'No such recipe');

  let upstream: Response;
  try {
    upstream = await fetch(recipe.image, {
      headers: { Accept: 'image/jpeg,image/png;q=0.9,image/*;q=0.8' },
      signal: AbortSignal.timeout(10_000)
    });
  } catch {
    throw error(502, 'Could not reach the image host');
  }
  if (!upstream.ok || !upstream.body) throw error(502, 'Image host refused the request');

  setHeaders({
    'Content-Type': upstream.headers.get('Content-Type') ?? 'image/jpeg',
    'Cache-Control': 'public, max-age=86400'
  });
  return new Response(upstream.body);
};
