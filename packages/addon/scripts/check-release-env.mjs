// Fails a production build that would bake in no configuration. Run by
// scripts/build.sh with `node` (Bun 1.1 cannot load Vite 8).
//
// An XPI has no /config.js to read at runtime, so its baked VITE_* values (see
// .env.sample) are its only configuration. Without the server URL the background
// page throws "No Server URL provided." at startup; without the client URL share
// links point at `undefined/share/...`; without the OIDC pair sign-in is
// unconfigured.
import { pathToFileURL } from 'node:url';
import { loadEnv } from 'vite';

export const REQUIRED_RELEASE_ENV = [
  'VITE_SEND_SERVER_URL',
  'VITE_SEND_CLIENT_URL',
  'VITE_OIDC_ROOT_URL',
  'VITE_OIDC_CLIENT_ID',
];

/** The required keys that `env` leaves unset or blank. */
export function missingReleaseEnv(env) {
  return REQUIRED_RELEASE_ENV.filter((key) => !env[key]?.trim());
}

/**
 * The required keys a production `vite build` run from `envDir` would bake in
 * empty. Resolves the env the way Vite does: the .env files in `envDir`, with
 * exported VITE_* variables taking precedence.
 */
export function missingReleaseEnvIn(envDir) {
  return missingReleaseEnv(loadEnv('production', envDir));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const missing = missingReleaseEnvIn(process.argv[2] ?? process.cwd());
  if (missing.length) {
    console.error(
      `ERROR: production build is missing ${missing.join(', ')}. ` +
        'Set them in .env or export them before building; ' +
        'an XPI built without them does not work.'
    );
    process.exit(1);
  }
}
