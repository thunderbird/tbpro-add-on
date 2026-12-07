// Sentry Node SDK v10 (OpenTelemetry 2.x). This module must be the FIRST thing
// src/index.ts imports: the SDK instruments express, http, ioredis, etc. by
// hooking their `require`, so anything required before Sentry.init() runs is
// invisible to tracing. Compiled as CommonJS, so plain import order is enough
// (no `--import ./instrument.js` needed).
import * as Sentry from '@sentry/node';
import { nodeProfilingIntegration } from '@sentry/profiling-node';
import 'dotenv/config';
import { ENVIRONMENT, getEnvironmentName, VERSION } from './config';

const TRACING_LEVELS_PROD = ['error', 'warn'];
const TRACING_LEVELS_DEV = ['error', 'warn', 'debug'];

const isProduction = ENVIRONMENT === 'production';

const ignoredTraces = [{ method: 'GET', endpoint: '/' }];

const excludedUserAgents = ['headless', 'elb'];

// Ignore events from health checks and headless browsers
const hasExcludedUserAgent = (headers: Record<string, string | undefined>) => {
  const userAgent = (
    headers['user-agent'] ||
    headers['User-Agent'] ||
    ''
  ).toLowerCase();
  return excludedUserAgents.some((agent) => userAgent.includes(agent));
};

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  integrations: [
    nodeProfilingIntegration(),
    Sentry.captureConsoleIntegration({
      levels: isProduction ? TRACING_LEVELS_PROD : TRACING_LEVELS_DEV,
    }),
  ],
  // Performance Monitoring
  environment: process.env.NODE_ENV || 'development',
  beforeSendTransaction: (event) => {
    // Root spans that did not come from an HTTP request carry no `request`.
    if (hasExcludedUserAgent(event.request?.headers ?? {})) {
      return null;
    }
    return event;
  },
  tracesSampleRate: 0.5,
  tracesSampler: (samplingContext) => {
    const shouldTrace = !ignoredTraces.some(
      ({ endpoint }) => samplingContext?.attributes['http.route'] === endpoint
    );

    return shouldTrace;
  },

  // Profiling. Keeps v8's transaction-based profiling: `profilesSampleRate` is
  // deprecated in v10 but still selects it. The v10 replacement
  // (`profileSessionSampleRate` + `profileLifecycle`) is Continuous Profiling, a
  // different Sentry product with its own quota: profile chunks are sent on their
  // own, so the health-check filter in beforeSendTransaction no longer applies.
  // Switching to it is a separate decision.
  profilesSampleRate: 1.0,
  release: VERSION,
});

Sentry.setTag('environmentName', getEnvironmentName());

console.log('Sentry initialized with env: ' + ENVIRONMENT);
console.log('Sentry is using release version: ' + VERSION);
