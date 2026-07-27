import { loadEnv, type Plugin } from 'vite';

const SITE_ORIGIN_TOKEN = '__EXIST_LAB_SITE_ORIGIN__';

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

export function socialMetadataPlugin({
  mode,
  repositoryRoot,
  localOrigin,
}: {
  mode: string;
  repositoryRoot: string;
  localOrigin: string;
}): Plugin {
  const fileEnvironment = loadEnv(mode, repositoryRoot, '');
  const siteOrigin = normalizeOrigin(
    process.env.VITE_SITE_URL ?? fileEnvironment.VITE_SITE_URL ?? localOrigin,
  );

  return {
    name: 'exist-lab-social-metadata',
    transformIndexHtml(html) {
      return html.replaceAll(SITE_ORIGIN_TOKEN, siteOrigin);
    },
  };
}
