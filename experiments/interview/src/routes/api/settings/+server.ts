import { env } from '$env/dynamic/private';
import { json, type RequestHandler } from '@sveltejs/kit';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

type SettingsRequest = {
  deepgramApiKey?: string;
  openaiApiKey?: string;
  openaiModel?: string;
};

const envPath = join(process.cwd(), '.env');

export const GET: RequestHandler = async () => {
  return json(getStatus());
};

export const POST: RequestHandler = async ({ request }) => {
  const payload = (await request.json()) as SettingsRequest;
  const existing = await readEnvFile();

  if (payload.deepgramApiKey?.trim()) {
    existing.DEEPGRAM_API_KEY = payload.deepgramApiKey.trim();
    process.env.DEEPGRAM_API_KEY = existing.DEEPGRAM_API_KEY;
  }

  if (payload.openaiApiKey?.trim()) {
    existing.OPENAI_API_KEY = payload.openaiApiKey.trim();
    process.env.OPENAI_API_KEY = existing.OPENAI_API_KEY;
  }

  if (payload.openaiModel?.trim()) {
    existing.OPENAI_MODEL = payload.openaiModel.trim();
    process.env.OPENAI_MODEL = existing.OPENAI_MODEL;
  }

  await writeFile(envPath, serializeEnv(existing), 'utf8');
  return json(getStatus());
};

async function readEnvFile(): Promise<Record<string, string>> {
  try {
    return parseEnv(await readFile(envPath, 'utf8'));
  } catch {
    return {};
  }
}

function parseEnv(contents: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of contents.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator === -1) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim();
    result[key] = unquote(value);
  }
  return result;
}

function serializeEnv(values: Record<string, string>): string {
  return `${Object.entries(values)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${quote(value)}`)
    .join('\n')}\n`;
}

function quote(value: string): string {
  return JSON.stringify(value);
}

function unquote(value: string): string {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    try {
      return JSON.parse(value);
    } catch {
      return value.slice(1, -1);
    }
  }
  return value;
}

function getStatus() {
  return {
    deepgramConfigured: Boolean(env.DEEPGRAM_API_KEY || process.env.DEEPGRAM_API_KEY),
    openaiConfigured: Boolean(env.OPENAI_API_KEY || process.env.OPENAI_API_KEY),
    openaiModel: env.OPENAI_MODEL || process.env.OPENAI_MODEL || 'gpt-5-mini'
  };
}
