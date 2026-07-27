import { MEADOW_SOUND_CATALOG, type MeadowSoundCredit } from '../generator/meadow-soundscape.js';

export const GRASS_VIDEO_CREDITS = [
  {
    title: 'Anime Grass Tutorial | 2026 Update | Blender (include Project Files)',
    videoUrl: 'https://www.youtube.com/watch?v=3F5qaLC8TRY',
    author: 'trungduyng',
    authorUrl: 'https://www.youtube.com/@trungduyng',
  },
  {
    title: 'How do Major Video Games Render Grass?',
    videoUrl: 'https://www.youtube.com/watch?v=bp7REZBV4P4',
    author: 'SimonDev',
    authorUrl: 'https://www.youtube.com/@simondev758',
  },
] as const;

export const TOUR_MUSIC_CREDIT = {
  title: 'Always with Me — Spirited Away',
  performer: 'Ru’s Piano',
  videoUrl: 'https://www.youtube.com/watch?v=7Ia6meT4fKU',
  embedUrl:
    'https://www.youtube-nocookie.com/embed/7Ia6meT4fKU?autoplay=1&loop=1&playlist=7Ia6meT4fKU&controls=0&playsinline=1',
} as const;

export const MEADOW_AUDIO_CREDITS: readonly MeadowSoundCredit[] = Array.from(
  new Map(
    MEADOW_SOUND_CATALOG.flatMap((sound) =>
      sound.credit ? [[sound.credit.sourceUrl, sound.credit] as const] : [],
    ),
  ).values(),
);
