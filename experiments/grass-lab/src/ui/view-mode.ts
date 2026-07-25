export type ViewMode = 'vertical' | 'horizontal' | 'preview';

const VIEW_MODES: ViewMode[] = ['vertical', 'horizontal', 'preview'];

export function nextViewMode(current: ViewMode): ViewMode {
  const currentIndex = VIEW_MODES.indexOf(current);
  return VIEW_MODES[(currentIndex + 1) % VIEW_MODES.length] ?? 'vertical';
}
