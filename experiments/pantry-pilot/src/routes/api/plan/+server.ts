import { json } from '@sveltejs/kit';
import { optimizePlan, type PlanInput } from '$lib/planner';
import type { RequestHandler } from './$types';

// The pantry is a dropdown over the committed registry, so the client sends canonical ids and
// there is nothing left to normalise. The per-request OpenRouter call this route used to make
// (src/lib/server/openrouter.ts) is deleted: no network, no key, no latency, no nondeterminism.
export const POST: RequestHandler = async ({ request }) => {
  const input = await request.json() as PlanInput;
  if (!Array.isArray(input.selectedIds) || input.selectedIds.length === 0) {
    return json({ error: 'Select at least one recipe.' }, { status: 400 });
  }
  return json(optimizePlan(input));
};
