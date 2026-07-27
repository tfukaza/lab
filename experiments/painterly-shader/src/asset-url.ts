const configuredBase =
  typeof import.meta.env === 'object' &&
  typeof import.meta.env.BASE_URL === 'string'
    ? import.meta.env.BASE_URL
    : '/';

export function experimentAssetUrl(path: string): string {
  const base = configuredBase.endsWith('/') ? configuredBase : `${configuredBase}/`;
  return `${base}${path.replace(/^\/+/, '')}`;
}
