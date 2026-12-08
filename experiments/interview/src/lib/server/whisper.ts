import { env } from '$env/dynamic/private';
import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { promisify } from 'node:util';

export const SAMPLE_RATE = 16_000;
export const MAX_AUDIO_BYTES = 44 + SAMPLE_RATE * 2 * 30;
const run = promisify(execFile);

export async function whisperStatus() {
  if (process.platform !== 'darwin' && process.platform !== 'linux') {
    return { message: 'Local transcription requires macOS or Linux.' };
  }

  const executable = env.WHISPER_CPP_BIN || 'whisper-cli';
  const model = env.WHISPER_CPP_MODEL;
  if (!model) return { message: 'Set WHISPER_CPP_MODEL to a local Whisper model file.' };

  const candidates = executable.includes('/')
    ? [resolve(executable)]
    : (process.env.PATH ?? '').split(delimiter).filter(Boolean).map((dir) => resolve(dir, executable));
  const available = await Promise.all(candidates.map(async (path) =>
    access(path, constants.X_OK).then(() => path, () => null)
  ));
  const binary = available.find(Boolean);
  if (!binary) return { message: 'Install whisper-cli or set WHISPER_CPP_BIN to its executable path.' };

  const modelPath = resolve(model);
  try {
    await access(modelPath, constants.R_OK);
  } catch {
    return { message: 'The file at WHISPER_CPP_MODEL could not be read.' };
  }
  return { binary, modelPath };
}

export function wavDurationMs(audio: Buffer) {
  if (audio.length <= 44 || audio.length > MAX_AUDIO_BYTES || audio.length % 2 !== 0) return null;
  if (
    audio.toString('ascii', 0, 4) !== 'RIFF' ||
    audio.toString('ascii', 8, 16) !== 'WAVEfmt ' ||
    audio.readUInt32LE(4) !== audio.length - 8 ||
    audio.readUInt32LE(16) !== 16 ||
    audio.readUInt16LE(20) !== 1 ||
    audio.readUInt16LE(22) !== 1 ||
    audio.readUInt32LE(24) !== SAMPLE_RATE ||
    audio.readUInt16LE(32) !== 2 ||
    audio.readUInt16LE(34) !== 16 ||
    audio.toString('ascii', 36, 40) !== 'data' ||
    audio.readUInt32LE(40) !== audio.length - 44
  ) return null;

  return Math.round((audio.length - 44) * 1000 / (SAMPLE_RATE * 2));
}

export async function transcribeWav(
  audio: Buffer,
  binary: string,
  modelPath: string,
  signal: AbortSignal
): Promise<unknown> {
  const directory = await mkdtemp(join(tmpdir(), 'interview-whisper-'));
  const input = join(directory, 'capture.wav');
  const output = join(directory, 'transcript');
  try {
    await writeFile(input, audio, { mode: 0o600 });
    await run(binary, [
      '-m', modelPath, '-f', input, '-l', 'en', '-oj', '-of', output,
      '-nth', '0.6', '-ml', '60', '-sow'
    ], { signal, timeout: 90_000, killSignal: 'SIGKILL' });
    return JSON.parse(await readFile(`${output}.json`, 'utf8'));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
