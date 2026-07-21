export type MeadowSoundStatus = 'locked' | 'loading' | 'playing' | 'muted' | 'error';

export interface MeadowSoundConfigV1 {
  version: 1;
  enabled: boolean;
  timeOfDayHours: number;
  masterVolume: number;
  ambienceVolume: number;
  windVolume: number;
  grassVolume: number;
  leavesVolume: number;
  insectsVolume: number;
  wildlifeVolume: number;
  rareEventsVolume: number;
}

export interface MeadowEnvironmentState {
  windTiltDegrees: number;
  windSpeed: number;
  bladeCover: boolean;
  leafCover: boolean;
  leafWindInfluence: number;
}

export interface TimeOfDayMix {
  day: number;
  night: number;
}

export interface WindSoundMix {
  active: boolean;
  air: number;
  grass: number;
  leaves: number;
}

export function createDefaultMeadowSoundConfig(): MeadowSoundConfigV1 {
  return {
    version: 1,
    enabled: true,
    timeOfDayHours: 12,
    masterVolume: 0.65,
    ambienceVolume: 0.42,
    windVolume: 0.7,
    grassVolume: 0.42,
    leavesVolume: 0.36,
    insectsVolume: 0.12,
    wildlifeVolume: 0.24,
    rareEventsVolume: 0.22,
  };
}

function clamp(value: number, minimum = 0, maximum = 1): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function smoothstep(value: number): number {
  const x = clamp(value);
  return x * x * (3 - 2 * x);
}

export function normalizeHour(hour: number): number {
  return ((hour % 24) + 24) % 24;
}

export function timeOfDayMix(hour: number): TimeOfDayMix {
  const normalized = normalizeHour(hour);
  if (normalized >= 21 || normalized < 4.5) return { day: 0, night: 1 };
  if (normalized < 7.5) {
    const day = smoothstep((normalized - 4.5) / 3);
    return { day, night: 1 - day };
  }
  if (normalized < 18.5) return { day: 1, night: 0 };
  const night = smoothstep((normalized - 18.5) / 2.5);
  return { day: 1 - night, night };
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

export function isEventEligible(event: MeadowEventName, hour: number): boolean {
  const normalized = normalizeHour(hour);
  switch (event) {
    case 'songbird':
      return normalized >= 7 && normalized < 19;
    case 'crow':
    case 'mourningDove':
      return normalized >= 5 && normalized < 8;
    case 'owl':
      return normalized >= 20 || normalized < 5;
    case 'dog':
      return normalized >= 8 && normalized < 22;
    case 'jet':
      return normalized >= 8 && normalized < 20;
  }
}

export type MeadowEventName = 'songbird' | 'crow' | 'mourningDove' | 'owl' | 'dog' | 'jet';

interface EventSpec {
  minimumDelaySeconds: number;
  maximumDelaySeconds: number;
  bus: 'wildlife' | 'rare';
  volume: number;
  assets: readonly string[];
  distant?: boolean;
  sweep?: boolean;
}

const LOOP_ASSETS = {
  day: ['/audio/meadow/day-meadow-loop.mp3'],
  night: ['/audio/meadow/night-crickets-loop.mp3'],
  dayInsects: ['/audio/meadow/day-insects-loop.mp3'],
  air: ['/audio/meadow/open-wind-loop.mp3'],
  grass: ['/audio/meadow/grass-rustle-loop.mp3', '/audio/meadow/grass-rustle-loop-b.mp3'],
  leaves: ['/audio/meadow/leaf-rustle-loop.mp3', '/audio/meadow/leaf-rustle-loop-b.mp3'],
} as const;

const EVENT_SPECS: Record<MeadowEventName, EventSpec> = {
  songbird: {
    minimumDelaySeconds: 30,
    maximumDelaySeconds: 75,
    bus: 'wildlife',
    volume: 0.54,
    assets: ['/audio/meadow/songbird-a.mp3', '/audio/meadow/songbird-b.mp3'],
  },
  crow: {
    minimumDelaySeconds: 45,
    maximumDelaySeconds: 120,
    bus: 'wildlife',
    volume: 0.38,
    assets: ['/audio/meadow/crow-dawn.mp3'],
    distant: true,
  },
  mourningDove: {
    minimumDelaySeconds: 45,
    maximumDelaySeconds: 120,
    bus: 'wildlife',
    volume: 0.42,
    assets: ['/audio/meadow/mourning-dove-dawn.mp3'],
    distant: true,
  },
  owl: {
    minimumDelaySeconds: 90,
    maximumDelaySeconds: 240,
    bus: 'wildlife',
    volume: 0.36,
    assets: ['/audio/meadow/owl-night.mp3'],
    distant: true,
  },
  dog: {
    minimumDelaySeconds: 180,
    maximumDelaySeconds: 420,
    bus: 'rare',
    volume: 0.28,
    assets: ['/audio/meadow/distant-dog.mp3'],
    distant: true,
  },
  jet: {
    minimumDelaySeconds: 240,
    maximumDelaySeconds: 480,
    bus: 'rare',
    volume: 0.34,
    assets: ['/audio/meadow/high-jet.mp3'],
    distant: true,
    sweep: true,
  },
};

type LoopName = keyof typeof LOOP_ASSETS;
type BusName = 'ambience' | 'wind' | 'grass' | 'leaves' | 'insects' | 'wildlife' | 'rare';

export class MeadowSoundscape {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private buses = new Map<BusName, GainNode>();
  private buffers = new Map<string, AudioBuffer>();
  private loopGains = new Map<LoopName, GainNode>();
  private loopSources: AudioBufferSourceNode[] = [];
  private eventTimers = new Map<MeadowEventName, number>();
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

  constructor(
    private readonly onStatus?: (status: MeadowSoundStatus) => void,
    private readonly onError?: (message: string) => void,
    private readonly random: () => number = Math.random,
  ) {}

  getStatus(): MeadowSoundStatus {
    return this.status;
  }

  apply(config: MeadowSoundConfigV1, environment: MeadowEnvironmentState): void {
    this.config = structuredClone(config);
    this.config.timeOfDayHours = normalizeHour(this.config.timeOfDayHours);
    this.environment = { ...environment };
    this.updateMix();
    if (this.context) this.setStatus(config.enabled ? 'playing' : 'muted');
    else this.setStatus(config.enabled ? 'locked' : 'muted');
  }

  setTimeOfDay(hours: number): void {
    this.config.timeOfDayHours = normalizeHour(hours);
    this.updateMix();
  }

  async activate(): Promise<void> {
    if (this.disposed || !this.config.enabled) {
      this.setStatus('muted');
      return;
    }
    if (this.context) {
      await this.context.resume();
      this.setStatus('playing');
      this.updateMix();
      return;
    }

    this.setStatus('loading');
    try {
      this.context = new AudioContext();
      this.masterGain = this.context.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.context.destination);
      for (const bus of ['ambience', 'wind', 'grass', 'leaves', 'insects', 'wildlife', 'rare'] as const) {
        const node = this.context.createGain();
        node.gain.value = 0;
        node.connect(this.masterGain);
        this.buses.set(bus, node);
      }

      const urls = [
        ...Object.values(LOOP_ASSETS).flat(),
        ...Object.values(EVENT_SPECS).flatMap((spec) => spec.assets),
      ];
      const results = await Promise.allSettled(urls.map((url) => this.loadBuffer(url)));
      const failed = results.filter((result) => result.status === 'rejected').length;
      if (failed > 0) this.onError?.(`${failed} meadow sound asset${failed === 1 ? '' : 's'} failed to load.`);
      if (this.buffers.size === 0) throw new Error('No meadow sound assets could be decoded.');

      this.startLoops();
      this.startEventSchedulers();
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      await this.context.resume();
      this.setStatus('playing');
      this.updateMix(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.setStatus('error');
      this.onError?.(`Meadow audio: ${message}`);
    }
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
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
    if (this.context && this.context.state !== 'closed') await this.context.close();
    this.context = null;
  }

  private async loadBuffer(url: string): Promise<void> {
    if (!this.context) return;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    const buffer = await this.context.decodeAudioData(await response.arrayBuffer());
    this.buffers.set(url, buffer);
  }

  private startLoops(): void {
    if (!this.context) return;
    for (const [name, urls] of Object.entries(LOOP_ASSETS) as [LoopName, readonly string[]][]) {
      const parts = urls.map((url) => this.buffers.get(url)).filter((buffer): buffer is AudioBuffer => Boolean(buffer));
      if (parts.length === 0) continue;
      const buffer = this.joinBuffers(parts);
      const gain = this.context.createGain();
      gain.gain.value = 0;
      const bus: BusName =
        name === 'day'
          ? 'ambience'
          : name === 'night' || name === 'dayInsects'
            ? 'insects'
            : name === 'air'
              ? 'wind'
              : name;
      gain.connect(this.buses.get(bus)!);
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      source.start(0, this.random() * Math.max(0.01, buffer.duration));
      this.loopGains.set(name, gain);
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

  private updateMix(immediate = false): void {
    if (!this.context || !this.masterGain) return;
    const ramp = immediate ? 0.05 : 0.75;
    this.ramp(this.masterGain.gain, this.config.enabled ? clamp(this.config.masterVolume) : 0, ramp);
    this.ramp(this.buses.get('ambience')?.gain, clamp(this.config.ambienceVolume), ramp);
    this.ramp(this.buses.get('wind')?.gain, clamp(this.config.windVolume), ramp);
    this.ramp(this.buses.get('grass')?.gain, clamp(this.config.grassVolume), ramp);
    this.ramp(this.buses.get('leaves')?.gain, clamp(this.config.leavesVolume), ramp);
    this.ramp(this.buses.get('insects')?.gain, clamp(this.config.insectsVolume), ramp);
    this.ramp(this.buses.get('wildlife')?.gain, clamp(this.config.wildlifeVolume), ramp);
    this.ramp(this.buses.get('rare')?.gain, clamp(this.config.rareEventsVolume), ramp);

    const time = timeOfDayMix(this.config.timeOfDayHours);
    const wind = windSoundMix(this.environment);
    this.ramp(this.loopGains.get('day')?.gain, time.day, ramp);
    this.ramp(this.loopGains.get('night')?.gain, time.night, ramp);
    this.ramp(this.loopGains.get('dayInsects')?.gain, time.day, ramp);
    this.ramp(this.loopGains.get('air')?.gain, wind.air, ramp);
    this.ramp(this.loopGains.get('grass')?.gain, wind.grass * 0.72, ramp);
    this.ramp(this.loopGains.get('leaves')?.gain, wind.leaves * 0.6, ramp);
  }

  private ramp(parameter: AudioParam | undefined, value: number, duration: number): void {
    if (!parameter || !this.context) return;
    const now = this.context.currentTime;
    parameter.cancelScheduledValues(now);
    parameter.setValueAtTime(parameter.value, now);
    parameter.linearRampToValueAtTime(value, now + duration);
  }

  private startEventSchedulers(): void {
    for (const event of Object.keys(EVENT_SPECS) as MeadowEventName[]) this.scheduleEvent(event);
  }

  private scheduleEvent(event: MeadowEventName): void {
    const spec = EVENT_SPECS[event];
    const delay = spec.minimumDelaySeconds + this.random() * (spec.maximumDelaySeconds - spec.minimumDelaySeconds);
    const timer = window.setTimeout(() => {
      this.eventTimers.delete(event);
      if (
        this.config.enabled &&
        !document.hidden &&
        isEventEligible(event, this.config.timeOfDayHours) &&
        performance.now() - this.lastEventAt >= 5000
      ) {
        this.playEvent(event);
      }
      if (!this.disposed) this.scheduleEvent(event);
    }, delay * 1000);
    this.eventTimers.set(event, timer);
  }

  private playEvent(event: MeadowEventName): void {
    if (!this.context) return;
    const spec = EVENT_SPECS[event];
    const url = spec.assets[Math.floor(this.random() * spec.assets.length)]!;
    const buffer = this.buffers.get(url);
    const bus = this.buses.get(spec.bus);
    if (!buffer || !bus) return;

    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const gain = this.context.createGain();
    gain.gain.value = spec.volume;
    const panner = this.context.createStereoPanner();
    const initialPan = this.random() * 1.4 - 0.7;
    panner.pan.value = initialPan;
    source.connect(gain);

    if (spec.distant) {
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = event === 'jet' ? 2600 : 3400;
      gain.connect(filter);
      filter.connect(panner);
    } else {
      gain.connect(panner);
    }
    panner.connect(bus);
    if (spec.sweep) {
      panner.pan.setValueAtTime(initialPan < 0 ? -0.8 : 0.8, this.context.currentTime);
      panner.pan.linearRampToValueAtTime(initialPan < 0 ? 0.8 : -0.8, this.context.currentTime + buffer.duration);
    }
    source.start();
    this.lastEventAt = performance.now();
  }

  private readonly onVisibilityChange = (): void => {
    if (!this.context) return;
    if (document.hidden) void this.context.suspend();
    else if (this.config.enabled) void this.context.resume();
  };

  private setStatus(status: MeadowSoundStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.onStatus?.(status);
  }
}
