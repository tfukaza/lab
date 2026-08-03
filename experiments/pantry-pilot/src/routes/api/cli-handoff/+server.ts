import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/**
 * The bridge between a browser pick session and the terminal that started it.
 *
 * `pantry-pilot browse` spawns this dev server, opens /pick?cli=1, and then polls GET here until
 * the user presses "Finish" on the order page — which POSTs the session snapshot. The CLI reads
 * it once, prints the ingredient list, and shuts the server down.
 *
 * Module state is deliberately the whole storage story: this endpoint only exists on a
 * locally-spawned dev server whose lifetime IS the session. Nothing to clean up, nothing
 * persisted, and a dev-server restart mid-session simply means the CLI keeps polling until the
 * user presses Finish again.
 */

type CliHandoff = {
  selectedIds: string[];
  feeds: number;
  pantry: unknown[];
  finishedAt: string;
};

let handoff: CliHandoff | null = null;

export const POST: RequestHandler = async ({ request }) => {
  const body = (await request.json()) as Partial<CliHandoff>;
  if (!Array.isArray(body.selectedIds) || typeof body.feeds !== 'number') {
    return json({ error: 'selectedIds and feeds are required.' }, { status: 400 });
  }
  handoff = {
    selectedIds: body.selectedIds,
    feeds: body.feeds,
    pantry: Array.isArray(body.pantry) ? body.pantry : [],
    finishedAt: new Date().toISOString()
  };
  return json({ ok: true });
};

export const GET: RequestHandler = async () => {
  if (!handoff) return json({ ready: false });
  // Read-once: the CLI consumes it and exits; a second browse session starts clean.
  const result = handoff;
  handoff = null;
  return json({ ready: true, ...result });
};
