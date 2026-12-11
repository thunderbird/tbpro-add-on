import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  REQUIRED_RELEASE_ENV,
  missingReleaseEnv,
  missingReleaseEnvIn,
} from '../../scripts/check-release-env.mjs';

const prodEnv = {
  VITE_SEND_SERVER_URL: 'https://send-backend.tb.pro',
  VITE_SEND_CLIENT_URL: 'https://send.tb.pro',
  VITE_OIDC_ROOT_URL: 'https://auth.tb.pro/realms/tbpro/',
  VITE_OIDC_CLIENT_ID: 'desktop',
};

describe('missingReleaseEnv', () => {
  it('reports every required key for an empty env', () => {
    expect(missingReleaseEnv({})).toEqual([...REQUIRED_RELEASE_ENV]);
  });

  it('reports nothing when every required key is set', () => {
    expect(missingReleaseEnv(prodEnv)).toEqual([]);
  });

  it('treats a blank value as missing', () => {
    expect(
      missingReleaseEnv({ ...prodEnv, VITE_SEND_SERVER_URL: '  ' })
    ).toEqual(['VITE_SEND_SERVER_URL']);
  });
});

describe('missingReleaseEnvIn', () => {
  let envDir: string;

  beforeEach(() => {
    envDir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-release-env-'));
    // Start from a clean slate: the test runner's own env must not leak in.
    for (const key of REQUIRED_RELEASE_ENV) {
      vi.stubEnv(key, undefined);
    }
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    fs.rmSync(envDir, { recursive: true, force: true });
  });

  it('reports every required key for a fresh clone with no .env', () => {
    expect(missingReleaseEnvIn(envDir)).toEqual([...REQUIRED_RELEASE_ENV]);
  });

  it('accepts values from .env, as merge.yml provides them', () => {
    fs.writeFileSync(
      path.join(envDir, '.env'),
      Object.entries(prodEnv)
        .map(([key, value]) => `${key}=${value}`)
        .join('\n')
    );

    expect(missingReleaseEnvIn(envDir)).toEqual([]);
  });

  it('accepts exported values, as build.sh provides them for Taskcluster', () => {
    for (const [key, value] of Object.entries(prodEnv)) {
      vi.stubEnv(key, value);
    }

    expect(missingReleaseEnvIn(envDir)).toEqual([]);
  });

  it('reports a key that .env leaves empty', () => {
    fs.writeFileSync(
      path.join(envDir, '.env'),
      'VITE_SEND_SERVER_URL=\nVITE_SEND_CLIENT_URL=https://send.tb.pro\n' +
        'VITE_OIDC_ROOT_URL=https://auth.tb.pro/realms/tbpro/\nVITE_OIDC_CLIENT_ID=desktop\n'
    );

    expect(missingReleaseEnvIn(envDir)).toEqual(['VITE_SEND_SERVER_URL']);
  });
});
