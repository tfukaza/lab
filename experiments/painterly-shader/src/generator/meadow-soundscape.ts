import { experimentAssetUrl } from '../asset-url.js';

export type MeadowSoundStatus = 'locked' | 'loading' | 'playing' | 'muted' | 'error';

export interface MeadowSoundConfigV1 {
  version: 1;
  enabled: boolean;
  timeOfDayHours: number;
  masterVolume: number;
  ambienceVolume: number;
  windVolume: number;
  insectsVolume: number;
  wildlifeVolume: number;
  rareEventsVolume: number;
}

export const MEADOW_SOUND_CATEGORY_IDS = ['atmosphere', 'wildlife', 'insects', 'miscellaneous'] as const;
export type MeadowSoundCategoryId = typeof MEADOW_SOUND_CATEGORY_IDS[number];
export type MeadowLoopSoundId = 'meadow1' | 'meadow2' | 'wind' | 'birds' | 'crow' | 'cicadas' | 'crickets';
export type MeadowOneShotSoundId = 'mourningDove' | 'owl' | 'dog' | 'jet';
export type MeadowSoundId = MeadowLoopSoundId | MeadowOneShotSoundId;

export interface MeadowSoundLevel {
  volume: number;
  averageIntervalMinutes?: number;
}

export interface MeadowSoundCategoryConfig {
  volume: number;
  sounds: Partial<Record<MeadowSoundId, MeadowSoundLevel>>;
}

export interface MeadowSoundConfigV2 {
  version: 2;
  enabled: boolean;
  masterVolume: number;
  categories: Record<MeadowSoundCategoryId, MeadowSoundCategoryConfig>;
}

export type MeadowSoundConfig = MeadowSoundConfigV1 | MeadowSoundConfigV2;

export interface MeadowEnvironmentState {
  windTiltDegrees: number;
  windSpeed: number;
  bladeCover: boolean;
  leafCover: boolean;
  leafWindInfluence: number;
}

export interface WindSoundMix {
  active: boolean;
  air: number;
  grass: number;
  leaves: number;
}

export type MeadowAudioContextState = AudioContextState | 'interrupted' | 'unavailable';

export function crossfadeLoopSamples(samples: Float32Array, crossfadeSamples: number): Float32Array {
  const overlap = Math.min(
    Math.max(0, Math.floor(crossfadeSamples)),
    Math.floor((samples.length - 1) / 2),
  );
  if (overlap < 2) return samples.slice();
  const output = new Float32Array(samples.length - overlap);
  const tailStart = samples.length - overlap;
  const middleLength = samples.length - overlap * 2;
  output.set(samples.subarray(overlap, tailStart), 0);
  for (let index = 0; index < overlap; index++) {
    const phase = index / (overlap - 1);
    const tailWeight = Math.cos(phase * Math.PI * 0.5);
    const headWeight = Math.sin(phase * Math.PI * 0.5);
    output[middleLength + index] =
      samples[tailStart + index]! * tailWeight + samples[index]! * headWeight;
  }
  return output;
}

function clamp(value: number, minimum = 0, maximum = 1): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function smoothstep(value: number): number {
  const x = clamp(value);
  return x * x * (3 - 2 * x);
}

function legacyTimeMix(hour: number): { day: number; night: number; cicadas: number } {
  const normalized = ((hour % 24) + 24) % 24;
  let day = 0;
  let night = 0;
  if (normalized >= 21 || normalized < 4.5) return { day: 0, night: 1, cicadas: 0 };
  if (normalized < 7.5) {
    day = smoothstep((normalized - 4.5) / 3);
    night = 1 - day;
  } else if (normalized < 18.5) {
    day = 1;
  } else {
    night = smoothstep((normalized - 18.5) / 2.5);
    day = 1 - night;
  }
  const cicadas = normalized < 16.5 || normalized >= 22
    ? 0
    : normalized < 18
      ? smoothstep((normalized - 16.5) / 1.5)
      : normalized < 20.5
        ? 1
        : 1 - smoothstep((normalized - 20.5) / 1.5);
  return { day, night, cicadas };
}

export function windSoundMix(environment: MeadowEnvironmentState): WindSoundMix {
  const active = environment.windTiltDegrees > 0 && environment.windSpeed > 0;
  if (!active) return { active: false, air: 0, grass: 0, leaves: 0 };
  const strength = clamp(
    Math.sqrt((environment.windTiltDegrees / 18) * (environment.windSpeed / 11)),
    0,
    1.25,
  );
  return {
    active: true,
    air: strength,
    grass: environment.bladeCover ? strength : 0,
    leaves:
      environment.leafCover && environment.leafWindInfluence > 0
        ? strength * clamp(environment.leafWindInfluence / 0.55, 0, 1.25)
        : 0,
  };
}

export interface MeadowSoundCredit {
  label: string;
  authorLabel: string;
  authorUrl: string;
  sourceLabel: string;
  sourceUrl: string;
}

export interface MeadowSoundDefinition {
  id: MeadowSoundId;
  label: string;
  category: MeadowSoundCategoryId;
  mode: 'loop' | 'one-shot';
  assets: readonly string[];
  distant?: boolean;
  sweep?: boolean;
  credit?: MeadowSoundCredit;
}

const meadowAsset = (fileName: string): string =>
  experimentAssetUrl(`audio/meadow/${fileName}`);

export const MEADOW_SOUND_CATALOG: readonly MeadowSoundDefinition[] = [
  { id: 'meadow1', label: 'Meadow 1', category: 'atmosphere', mode: 'loop', assets: [meadowAsset('meadow-1.mp3')] },
  { id: 'meadow2', label: 'Meadow 2', category: 'atmosphere', mode: 'loop', assets: [meadowAsset('meadow-2.mp3')] },
  { id: 'wind', label: 'Wind', category: 'atmosphere', mode: 'loop', assets: [meadowAsset('open-wind-loop.mp3')] },
  { id: 'birds', label: 'Birds', category: 'wildlife', mode: 'loop', assets: [meadowAsset('birds.mp3')] },
  {
    id: 'crow', label: 'Crow', category: 'wildlife', mode: 'loop', assets: [meadowAsset('crow.mp3')],
    credit: {
      label: 'Crow sound effect',
      authorLabel: 'Spin Opel',
      authorUrl: 'https://pixabay.com/users/spinopel-46570060/?utm_source=link-attribution&utm_medium=referral&utm_campaign=music&utm_content=321419',
      sourceLabel: 'Pixabay',
      sourceUrl: 'https://pixabay.com//?utm_source=link-attribution&utm_medium=referral&utm_campaign=music&utm_content=321419',
    },
  },
  { id: 'mourningDove', label: 'Mourning dove', category: 'wildlife', mode: 'one-shot', assets: [meadowAsset('mourning-dove-dawn.mp3')], distant: true },
  { id: 'owl', label: 'Owl', category: 'wildlife', mode: 'one-shot', assets: [meadowAsset('owl-night.mp3')], distant: true },
  { id: 'dog', label: 'Distant dog', category: 'wildlife', mode: 'one-shot', assets: [meadowAsset('distant-dog.mp3')], distant: true },
  {
    id: 'cicadas', label: 'Cicadas', category: 'insects', mode: 'loop', assets: [meadowAsset('cicada.mp3')],
    credit: {
      label: 'Cicada sound effect',
      authorLabel: 'freesound_community',
      authorUrl: 'https://pixabay.com/users/freesound_community-46691455/?utm_source=link-attribution&utm_medium=referral&utm_campaign=music&utm_content=72075',
      sourceLabel: 'Pixabay',
      sourceUrl: 'https://pixabay.com/sound-effects//?utm_source=link-attribution&utm_medium=referral&utm_campaign=music&utm_content=72075',
    },
  },
  { id: 'crickets', label: 'Crickets', category: 'insects', mode: 'loop', assets: [meadowAsset('night-crickets-loop.mp3')] },
  { id: 'jet', label: 'High jet', category: 'miscellaneous', mode: 'one-shot', assets: [meadowAsset('high-jet.mp3')], distant: true, sweep: true },
];

export const MEADOW_SOUND_CATEGORY_LABELS: Record<MeadowSoundCategoryId, string> = {
  atmosphere: 'Atmosphere',
  wildlife: 'Wildlife',
  insects: 'Insects',
  miscellaneous: 'Miscellaneous',
};

const SOUND_BY_ID = new Map<MeadowSoundId, MeadowSoundDefinition>(
  MEADOW_SOUND_CATALOG.map((sound) => [sound.id, sound]),
);
export const MEADOW_LOOP_SOUNDS = MEADOW_SOUND_CATALOG.filter((sound) => sound.mode === 'loop') as readonly (
  MeadowSoundDefinition & { id: MeadowLoopSoundId; mode: 'loop' }
)[];
export const MEADOW_ONE_SHOT_SOUNDS = MEADOW_SOUND_CATALOG.filter((sound) => sound.mode === 'one-shot') as readonly (
  MeadowSoundDefinition & { id: MeadowOneShotSoundId; mode: 'one-shot' }
)[];

function level(volume: number, averageIntervalMinutes?: number): MeadowSoundLevel {
  return averageIntervalMinutes === undefined ? { volume } : { volume, averageIntervalMinutes };
}

export function createDefaultMeadowSoundConfig(): MeadowSoundConfigV2 {
  return {
    version: 2,
    enabled: true,
    masterVolume: 0.65,
    categories: {
      atmosphere: { volume: 0.7, sounds: { meadow1: level(0.6), meadow2: level(0.19), wind: level(1) } },
      wildlife: {
        volume: 0.24,
        sounds: {
          birds: level(0.55), crow: level(0.38), mourningDove: level(0.42, 1.5),
          owl: level(0, 2.75), dog: level(0.26, 5),
        },
      },
      insects: { volume: 0.12, sounds: { cicadas: level(0), crickets: level(0) } },
      miscellaneous: { volume: 0.22, sounds: { jet: level(0.34, 6) } },
    },
  };
}

function legacyEventEligible(event: MeadowOneShotSoundId | 'crow', hour: number): boolean {
  const normalized = ((hour % 24) + 24) % 24;
  if (event === 'crow' || event === 'mourningDove') return normalized >= 5 && normalized < 8;
  if (event === 'owl') return normalized >= 20 || normalized < 5;
  if (event === 'dog') return normalized >= 8 && normalized < 22;
  return normalized >= 8 && normalized < 20;
}

export function migrateMeadowSoundConfig(config: MeadowSoundConfig): MeadowSoundConfigV2 {
  if (config.version === 2) return structuredClone(config);
  const time = legacyTimeMix(config.timeOfDayHours);
  const active = (id: MeadowOneShotSoundId | 'crow', volume: number) => legacyEventEligible(id, config.timeOfDayHours) ? volume : 0;
  return {
    version: 2,
    enabled: config.enabled,
    masterVolume: clamp(config.masterVolume),
    categories: {
      atmosphere: {
        volume: 1,
        sounds: {
          meadow1: level(clamp(config.ambienceVolume) * time.day),
          meadow2: level(clamp(config.ambienceVolume) * time.day * 0.32),
          wind: level(clamp(config.windVolume)),
        },
      },
      wildlife: {
        volume: 1,
        sounds: {
          birds: level(clamp(config.wildlifeVolume) * time.day * 0.55),
          crow: level(active('crow', clamp(config.wildlifeVolume) * 0.38)),
          mourningDove: level(active('mourningDove', clamp(config.wildlifeVolume) * 0.42), 1.5),
          owl: level(active('owl', clamp(config.wildlifeVolume) * 0.36), 2.75),
          dog: level(active('dog', clamp(config.rareEventsVolume) * 0.28), 5),
        },
      },
      insects: {
        volume: 1,
        sounds: {
          cicadas: level(clamp(config.insectsVolume) * time.cicadas),
          crickets: level(clamp(config.insectsVolume) * time.night),
        },
      },
      miscellaneous: {
        volume: 1,
        sounds: { jet: level(active('jet', clamp(config.rareEventsVolume) * 0.34), 6) },
      },
    },
  };
}

export function meadowSoundLevel(config: MeadowSoundConfigV2, soundId: MeadowSoundId): MeadowSoundLevel {
  const sound = SOUND_BY_ID.get(soundId)!;
  return config.categories[sound.category].sounds[soundId] ?? level(0);
}

export function randomizedEventDelaySeconds(averageIntervalMinutes: number, randomValue: number): number {
  if (!Number.isFinite(averageIntervalMinutes) || averageIntervalMinutes <= 0) return 0;
  return averageIntervalMinutes * 60 * (0.5 + clamp(randomValue));
}

type BusName = MeadowSoundCategoryId;
const LONG_AMBIENCE_CROSSFADE_SECONDS = 2;
export const AUDIO_REQUESTED_LATENCY_SECONDS = 0.15;
export const MEADOW_NORMALIZATION_TARGET_DB = -18;
export const MEADOW_NORMALIZATION_PEAK_DB = -1;

/**
 * Finds a loudness-normalizing gain without letting silence in sparse one-shots
 * (for example a distant bark) make the audible portion excessively loud.
 */
export function meadowNormalizationGain(
  channels: readonly Float32Array[],
  sampleRate: number,
  targetDb = MEADOW_NORMALIZATION_TARGET_DB,
  peakDb = MEADOW_NORMALIZATION_PEAK_DB,
): number {
  const length = Math.max(0, ...channels.map((channel) => channel.length));
  if (length === 0 || channels.length === 0 || sampleRate <= 0) return 1;
  const blockLength = Math.max(1, Math.floor(sampleRate * 0.05));
  const blockEnergies: number[] = [];
  let peak = 0;
  for (let offset = 0; offset < length; offset += blockLength) {
    const end = Math.min(length, offset + blockLength);
    let energy = 0;
    let samples = 0;
    for (const channel of channels) {
      const channelEnd = Math.min(channel.length, end);
      for (let index = offset; index < channelEnd; index++) {
        const value = channel[index]!;
        energy += value * value;
        peak = Math.max(peak, Math.abs(value));
        samples++;
      }
    }
    if (samples > 0) blockEnergies.push(energy / samples);
  }
  if (peak <= 1e-7 || blockEnergies.length === 0) return 1;
  const maximumBlockEnergy = Math.max(...blockEnergies);
  const gateEnergy = Math.max(10 ** (-50 / 10), maximumBlockEnergy * 10 ** (-20 / 10));
  const audibleBlocks = blockEnergies.filter((energy) => energy >= gateEnergy);
  const gatedEnergy = audibleBlocks.reduce((sum, energy) => sum + energy, 0) / Math.max(1, audibleBlocks.length);
  const targetRms = 10 ** (targetDb / 20);
  const peakCeiling = 10 ** (peakDb / 20);
  return clamp(Math.min(targetRms / Math.sqrt(Math.max(gatedEnergy, 1e-12)), peakCeiling / peak), 0.125, 8);
}

export class MeadowSoundscape {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private buses = new Map<BusName, GainNode>();
  private buffers = new Map<string, AudioBuffer>();
  private loopGains = new Map<MeadowLoopSoundId, GainNode>();
  private loopSources: AudioBufferSourceNode[] = [];
  private eventTimers = new Map<MeadowOneShotSoundId, number>();
  private config = createDefaultMeadowSoundConfig();
  private environment: MeadowEnvironmentState = {
    windTiltDegrees: 0,
    windSpeed: 0,
    bladeCover: false,
    leafCover: false,
    leafWindInfluence: 0,
  };
  private status: MeadowSoundStatus = 'locked';
  private lastEventAt = -Infinity;
  private disposed = false;
  private parameterTargets = new WeakMap<AudioParam, number>();
  private resumePromise: Promise<void> | null = null;
  private recoveryListenersAttached = false;
  private contextState: MeadowAudioContextState = 'unavailable';

  constructor(
    private readonly onStatus?: (status: MeadowSoundStatus) => void,
    private readonly onError?: (message: string) => void,
    private readonly random: () => number = Math.random,
  ) {}

  getStatus(): MeadowSoundStatus {
    return this.status;
  }

  apply(
    config: MeadowSoundConfig,
    environment: MeadowEnvironmentState,
    immediate = false,
  ): void {
    const previousSchedule = this.scheduleSignature(this.config);
    this.config = migrateMeadowSoundConfig(config);
    this.environment = { ...environment };
    this.updateMix(immediate);
    if (this.context && previousSchedule !== this.scheduleSignature(this.config)) this.syncEventSchedulers();
    if (this.context) {
      this.contextState = this.readContextState();
      this.setStatus(config.enabled ? (this.contextState === 'running' ? 'playing' : 'locked') : 'muted');
    }
    else this.setStatus(config.enabled ? 'locked' : 'muted');
  }

  /** Auditions any catalog sound through its current master/category/sound mix. */
  async auditionSound(soundId: MeadowSoundId): Promise<void> {
    if (!this.config.enabled || !SOUND_BY_ID.has(soundId)) return;
    await this.activate();
    const sound = SOUND_BY_ID.get(soundId)!;
    if (sound.mode === 'one-shot') this.playOneShot(soundId as MeadowOneShotSoundId, false);
    else this.playLoopPreview(soundId as MeadowLoopSoundId);
  }

  /**
   * Creates and resumes the audio graph while preserving a disabled, silent
   * mix. Tour entry uses this inside its click gesture so later authored sound
   * chapters can start reliably without leaking ambience onto the landing page.
   */
  async prime(): Promise<void> {
    await this.activateInternal(true);
  }

  async activate(): Promise<void> {
    await this.activateInternal(false);
  }

  private async activateInternal(allowMuted: boolean): Promise<void> {
    if (this.disposed || (!this.config.enabled && !allowMuted)) {
      this.setStatus('muted');
      return;
    }
    if (this.context) {
      await this.ensureContextRunning('activation', allowMuted);
      this.setStatus(
        this.config.enabled
          ? this.contextState === 'running'
            ? 'playing'
            : 'locked'
          : 'muted',
      );
      this.updateMix();
      return;
    }

    this.setStatus(this.config.enabled ? 'loading' : 'muted');
    try {
      this.context = new AudioContext({ latencyHint: AUDIO_REQUESTED_LATENCY_SECONDS });
      this.contextState = this.readContextState();
      this.context.addEventListener('statechange', this.onContextStateChange);
      this.masterGain = this.context.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.context.destination);
      for (const bus of MEADOW_SOUND_CATEGORY_IDS) {
        const node = this.context.createGain();
        node.gain.value = 0;
        node.connect(this.masterGain);
        this.buses.set(bus, node);
      }

      // Start the resume request synchronously within the originating gesture.
      // Asset fetching and decoding may outlive the browser's transient user
      // activation window, but the graph remains inaudible while disabled.
      const contextReady = this.ensureContextRunning(
        allowMuted ? 'muted tour preparation' : 'activation',
        allowMuted,
      );
      const urls = MEADOW_SOUND_CATALOG.flatMap((sound) => sound.assets);
      const results = await Promise.allSettled(urls.map((url) => this.loadBuffer(url)));
      const failed = results.filter((result) => result.status === 'rejected').length;
      if (failed > 0) this.onError?.(`${failed} meadow sound asset${failed === 1 ? '' : 's'} failed to load.`);
      if (this.buffers.size === 0) throw new Error('No meadow sound assets could be decoded.');

      this.startLoops();
      this.syncEventSchedulers();
      this.attachContextRecoveryListeners();
      await contextReady;
      this.setStatus(
        this.config.enabled
          ? this.contextState === 'running'
            ? 'playing'
            : 'locked'
          : 'muted',
      );
      this.updateMix(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.setStatus('error');
      this.onError?.(`Meadow audio: ${message}`);
    }
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    this.detachContextRecoveryListeners();
    for (const timer of this.eventTimers.values()) window.clearTimeout(timer);
    this.eventTimers.clear();
    for (const source of this.loopSources) {
      try {
        source.stop();
      } catch {
        // A source may already have stopped while the page was unloading.
      }
    }
    this.loopSources = [];
    this.parameterTargets = new WeakMap<AudioParam, number>();
    if (this.context) {
      this.context.removeEventListener('statechange', this.onContextStateChange);
      if (this.context.state !== 'closed') await this.context.close();
    }
    this.contextState = 'closed';
    this.context = null;
  }

  private async loadBuffer(url: string): Promise<void> {
    if (!this.context) return;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    const buffer = await this.context.decodeAudioData(await response.arrayBuffer());
    if (url.includes('/audio/meadow/')) {
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, channel) => buffer.getChannelData(channel));
      const gain = meadowNormalizationGain(channels, buffer.sampleRate);
      for (const channel of channels) {
        for (let index = 0; index < channel.length; index++) channel[index] = channel[index]! * gain;
      }
    }
    this.buffers.set(url, buffer);
  }

  private startLoops(): void {
    if (!this.context) return;
    for (const sound of MEADOW_LOOP_SOUNDS) {
      const parts = sound.assets.map((url) => this.buffers.get(url)).filter((buffer): buffer is AudioBuffer => Boolean(buffer));
      if (parts.length === 0) continue;
      const joined = this.joinBuffers(parts);
      const buffer = this.createSeamlessLoopBuffer(joined, LONG_AMBIENCE_CROSSFADE_SECONDS);
      const gain = this.context.createGain();
      gain.gain.value = 0;
      gain.connect(this.buses.get(sound.category)!);
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      source.start(0, this.random() * Math.max(0.01, buffer.duration));
      this.loopGains.set(sound.id, gain);
      this.loopSources.push(source);
    }
  }

  private joinBuffers(parts: readonly AudioBuffer[]): AudioBuffer {
    if (parts.length === 1 || !this.context) return parts[0]!;
    const sampleRate = parts[0]!.sampleRate;
    const channels = Math.max(...parts.map((part) => part.numberOfChannels));
    const totalLength = parts.reduce((total, part) => total + part.length, 0);
    const joined = this.context.createBuffer(channels, totalLength, sampleRate);
    let offset = 0;
    for (const part of parts) {
      for (let channel = 0; channel < channels; channel++) {
        joined.getChannelData(channel).set(part.getChannelData(Math.min(channel, part.numberOfChannels - 1)), offset);
      }
      offset += part.length;
    }
    return joined;
  }

  private createBufferFromChannels(channels: readonly Float32Array[], sampleRate: number): AudioBuffer {
    if (!this.context) throw new Error('Audio context is unavailable.');
    const result = this.context.createBuffer(channels.length, channels[0]!.length, sampleRate);
    for (let channel = 0; channel < channels.length; channel++)
      result.getChannelData(channel).set(channels[channel]!);
    return result;
  }

  private createSeamlessLoopBuffer(source: AudioBuffer, crossfadeSeconds: number): AudioBuffer {
    if (!this.context) return source;
    const crossfadeFrames = Math.floor(source.sampleRate * crossfadeSeconds);
    const channels = Array.from({ length: source.numberOfChannels }, (_, channel) =>
      crossfadeLoopSamples(source.getChannelData(channel), crossfadeFrames));
    return this.createBufferFromChannels(channels, source.sampleRate);
  }

  private updateMix(immediate = false): void {
    if (!this.context || !this.masterGain) return;
    const ramp = immediate ? 0.05 : 0.75;
    this.ramp(this.masterGain.gain, this.config.enabled ? clamp(this.config.masterVolume) : 0, ramp);
    for (const category of MEADOW_SOUND_CATEGORY_IDS)
      this.ramp(this.buses.get(category)?.gain, clamp(this.config.categories[category].volume), ramp);
    const wind = windSoundMix(this.environment);
    for (const sound of MEADOW_LOOP_SOUNDS) {
      const authored = clamp(meadowSoundLevel(this.config, sound.id).volume);
      this.ramp(this.loopGains.get(sound.id)?.gain, sound.id === 'wind' ? authored * wind.air : authored, ramp);
    }
  }

  private ramp(
    parameter: AudioParam | undefined,
    value: number,
    duration: number,
    epsilon = 0.002,
  ): void {
    if (!parameter || !this.context || !Number.isFinite(value)) return;
    const previous = this.parameterTargets.get(parameter);
    if (previous !== undefined && Math.abs(previous - value) < epsilon) return;
    this.parameterTargets.set(parameter, value);
    const now = this.context.currentTime;
    const rampDuration = Number.isFinite(duration) ? Math.max(0, duration) : 0;
    try {
      parameter.cancelAndHoldAtTime(now);
    } catch {
      parameter.cancelScheduledValues(now);
      parameter.setValueAtTime(parameter.value, now);
    }
    if (rampDuration <= 0.001) parameter.setValueAtTime(value, now);
    else parameter.linearRampToValueAtTime(value, now + rampDuration);
  }

  private scheduleSignature(config: MeadowSoundConfigV2): string {
    return JSON.stringify({
      enabled: config.enabled,
      events: MEADOW_ONE_SHOT_SOUNDS.map((sound) => ({
        id: sound.id,
        categoryVolume: config.categories[sound.category].volume,
        ...meadowSoundLevel(config, sound.id),
      })),
    });
  }

  private eventIsActive(event: MeadowOneShotSoundId): boolean {
    const sound = SOUND_BY_ID.get(event)!;
    const setting = meadowSoundLevel(this.config, event);
    return this.config.enabled && this.config.categories[sound.category].volume > 0 &&
      setting.volume > 0 && (setting.averageIntervalMinutes ?? 0) > 0;
  }

  private syncEventSchedulers(): void {
    for (const timer of this.eventTimers.values()) window.clearTimeout(timer);
    this.eventTimers.clear();
    if (this.disposed) return;
    for (const sound of MEADOW_ONE_SHOT_SOUNDS)
      if (this.eventIsActive(sound.id)) this.scheduleEvent(sound.id);
  }

  private scheduleEvent(event: MeadowOneShotSoundId): void {
    if (!this.eventIsActive(event)) return;
    const setting = meadowSoundLevel(this.config, event);
    const delay = randomizedEventDelaySeconds(setting.averageIntervalMinutes ?? 0, this.random());
    if (delay <= 0) return;
    const timer = window.setTimeout(() => {
      this.eventTimers.delete(event);
      if (
        this.eventIsActive(event) &&
        !document.hidden &&
        performance.now() - this.lastEventAt >= 5000
      ) {
        this.playOneShot(event, true);
      }
      if (!this.disposed && this.eventIsActive(event)) this.scheduleEvent(event);
    }, delay * 1000);
    this.eventTimers.set(event, timer);
  }

  private playLoopPreview(soundId: MeadowLoopSoundId): void {
    if (!this.context) return;
    const sound = SOUND_BY_ID.get(soundId)!;
    const url = sound.assets[Math.floor(this.random() * sound.assets.length)]!;
    const buffer = this.buffers.get(url);
    const bus = this.buses.get(sound.category);
    if (!buffer || !bus) return;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = clamp(meadowSoundLevel(this.config, soundId).volume);
    source.connect(gain);
    gain.connect(bus);
    source.start();
    source.stop(this.context.currentTime + 5);
  }

  private playOneShot(event: MeadowOneShotSoundId, automated: boolean): void {
    if (!this.context) return;
    const sound = SOUND_BY_ID.get(event)!;
    const url = sound.assets[Math.floor(this.random() * sound.assets.length)]!;
    const buffer = this.buffers.get(url);
    const bus = this.buses.get(sound.category);
    if (!buffer || !bus) return;

    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const gain = this.context.createGain();
    gain.gain.value = clamp(meadowSoundLevel(this.config, event).volume);
    const panner = this.context.createStereoPanner();
    const initialPan = this.random() * 1.4 - 0.7;
    panner.pan.value = initialPan;
    source.connect(gain);

    if (sound.distant) {
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = event === 'jet' ? 2600 : 3400;
      gain.connect(filter);
      filter.connect(panner);
    } else {
      gain.connect(panner);
    }
    panner.connect(bus);
    if (sound.sweep) {
      panner.pan.setValueAtTime(initialPan < 0 ? -0.8 : 0.8, this.context.currentTime);
      panner.pan.linearRampToValueAtTime(initialPan < 0 ? 0.8 : -0.8, this.context.currentTime + buffer.duration);
    }
    source.start();
    if (automated) this.lastEventAt = performance.now();
  }

  private readContextState(): MeadowAudioContextState {
    if (!this.context) return 'unavailable';
    const state = String(this.context.state);
    if (state === 'running' || state === 'suspended' || state === 'closed' || state === 'interrupted')
      return state;
    return 'suspended';
  }

  private ensureContextRunning(reason: string, allowMuted = false): Promise<void> {
    const context = this.context;
    this.contextState = this.readContextState();
    if (
      !context ||
      this.disposed ||
      (!this.config.enabled && !allowMuted) ||
      document.hidden ||
      this.contextState === 'running' ||
      this.contextState === 'closed'
    ) return Promise.resolve();
    if (this.resumePromise) return this.resumePromise;

    const promise = context.resume()
      .then(() => {
        this.contextState = this.readContextState();
        this.setStatus(this.contextState === 'running' ? 'playing' : 'locked');
      })
      .catch((error: unknown) => {
        this.contextState = this.readContextState();
        this.setStatus('locked');
        const message = error instanceof Error ? error.message : String(error);
        this.onError?.(`Meadow audio could not resume after ${reason}: ${message}`);
      })
      .finally(() => {
        if (this.resumePromise === promise) this.resumePromise = null;
        this.updateMix(true);
      });
    this.resumePromise = promise;
    return promise;
  }

  private attachContextRecoveryListeners(): void {
    if (this.recoveryListenersAttached) return;
    this.recoveryListenersAttached = true;
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('focus', this.onAudioRecoverySignal);
    window.addEventListener('pageshow', this.onAudioRecoverySignal);
    window.addEventListener('pointerdown', this.onAudioRecoverySignal, { passive: true });
    window.addEventListener('keydown', this.onAudioRecoverySignal);
  }

  private detachContextRecoveryListeners(): void {
    if (!this.recoveryListenersAttached) return;
    this.recoveryListenersAttached = false;
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('focus', this.onAudioRecoverySignal);
    window.removeEventListener('pageshow', this.onAudioRecoverySignal);
    window.removeEventListener('pointerdown', this.onAudioRecoverySignal);
    window.removeEventListener('keydown', this.onAudioRecoverySignal);
  }

  private readonly onContextStateChange = (): void => {
    this.contextState = this.readContextState();
    if (!this.config.enabled) this.setStatus('muted');
    else this.setStatus(this.contextState === 'running' ? 'playing' : 'locked');
    if (!document.hidden && this.config.enabled && this.contextState !== 'running')
      void this.ensureContextRunning('an audio-context state change');
    this.updateMix(true);
  };

  private readonly onAudioRecoverySignal = (): void => {
    if (!this.context || !this.config.enabled || document.hidden) return;
    this.contextState = this.readContextState();
    if (this.contextState !== 'running') void this.ensureContextRunning('page activity');
  };

  private readonly onVisibilityChange = (): void => {
    if (!this.context) return;
    if (document.hidden) {
      void this.context.suspend().catch(() => {
        // A context can close between the visibility event and this request.
      });
    } else if (this.config.enabled) {
      void this.ensureContextRunning('the page becoming visible');
    }
  };

  private setStatus(status: MeadowSoundStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.onStatus?.(status);
  }
}
