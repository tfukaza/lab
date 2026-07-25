export const CAMERA_PRESETS = ['top', 'high', 'rts', 'close', 'low', 'grazing'] as const;
export type CameraPreset = (typeof CAMERA_PRESETS)[number];
