export type ViewMode = 'vertical' | 'horizontal' | 'preview';
export type AppMode = 'public' | 'dev';

const VIEW_MODES: ViewMode[] = ['vertical', 'horizontal', 'preview'];

export function initialAppMode(search: string): AppMode {
  return new URLSearchParams(search).get('dev') === 'true' ? 'dev' : 'public';
}

export function nextViewMode(current: ViewMode): ViewMode {
  const currentIndex = VIEW_MODES.indexOf(current);
  return VIEW_MODES[(currentIndex + 1) % VIEW_MODES.length] ?? 'vertical';
}

export function initialViewMode(
  search: string,
  appMode: AppMode = initialAppMode(search),
): ViewMode {
  if (appMode === 'public') return 'preview';
  const value = new URLSearchParams(search).get('view');
  return value === 'vertical' || value === 'horizontal' || value === 'preview'
    ? value
    : 'vertical';
}
