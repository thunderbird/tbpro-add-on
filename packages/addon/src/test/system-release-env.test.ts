import { spawnSync } from 'child_process';
import * as path from 'path';
import { describe, expect, it } from 'vitest';

import {
  REQUIRED_RELEASE_ENV,
  missingReleaseEnv,
} from '../../scripts/check-release-env.mjs';

const deriveAppEnv = path.resolve(
  __dirname,
  '../../../send/frontend/scripts/derive-app-env.sh'
);
const systemReleaseEnv = path.resolve(
  __dirname,
  '../../scripts/system-release-env.sh'
);

/**
 * Source derive-app-env.sh and then system-release-env.sh, as build.sh does,
 * with only `env` set, and return what ends up exported.
 */
function exportedEnv(env: Record<string, string>): Record<string, string> {
  const result = spawnSync(
    'sh',
    [
      '-c',
      '. "$1" > /dev/null && . "$2" && env',
      'sh',
      deriveAppEnv,
      systemReleaseEnv,
    ],
    { env: { PATH: process.env.PATH ?? '', ...env }, encoding: 'utf8' }
  );
  expect(result.status, result.stderr).toBe(0);
  return Object.fromEntries(
    result.stdout
      .split('\n')
      .filter((line) => line.includes('='))
      .map((line) => [
        line.slice(0, line.indexOf('=')),
        line.slice(line.indexOf('=') + 1),
      ])
  );
}

// The only environment xpi-manifest's manifests/thundermail.yml passes, plus
// the NODE_ENV that `pnpm build` sets.
const taskclusterEnv = {
  NODE_ENV: 'production',
  ADDON_VARIANT: 'system',
  BASE_URL: 'https://send.tb.pro',
  XPI_OUTPUT_NAME: 'thundermail.xpi',
};

describe('system-release-env.sh', () => {
  it('exports the production endpoints for the Taskcluster build', () => {
    const env = exportedEnv(taskclusterEnv);

    expect(env).toMatchObject({
      VITE_SEND_SERVER_URL: 'https://send-backend.tb.pro',
      VITE_SEND_CLIENT_URL: 'https://send.tb.pro',
      VITE_OIDC_ROOT_URL: 'https://auth.tb.pro/realms/tbpro/',
      VITE_OIDC_CLIENT_ID: 'desktop',
    });
    expect(missingReleaseEnv(env)).toEqual([]);
  });

  it('keeps a value the caller already exported', () => {
    const env = exportedEnv({
      ...taskclusterEnv,
      VITE_SEND_SERVER_URL: 'https://override.example',
    });

    expect(env.VITE_SEND_SERVER_URL).toBe('https://override.example');
  });

  it.each([
    [
      'the merge.yml prod build, which reads them from .env',
      { NODE_ENV: 'production', ENV: 'prod', BASE_URL: 'https://send.tb.pro' },
    ],
    [
      'a system build for staging',
      { ...taskclusterEnv, BASE_URL: 'https://send-stage.tb.pro' },
    ],
    [
      'a dev system build',
      { ADDON_VARIANT: 'system', BASE_URL: 'https://send.tb.pro' },
    ],
  ])('exports nothing for %s', (_, buildEnv) => {
    const env = exportedEnv(buildEnv);

    for (const key of REQUIRED_RELEASE_ENV) {
      expect(env).not.toHaveProperty(key);
    }
  });
});
