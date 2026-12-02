import { sentryVitePlugin } from '@sentry/vite-plugin';
import { fileURLToPath, URL } from 'node:url';
import { resolve } from 'path';
import { defineConfig, loadEnv } from 'vite';
import {
  packageJson,
  sharedViteConfig,
  removeEmptySourcemapsPlugin,
} from './sharedViteConfig';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd());
  return {
    ...sharedViteConfig,
    plugins: [
      removeEmptySourcemapsPlugin(),
      sentryVitePlugin({
        org: 'thunderbird',
        project: 'tbpro-addon',
        authToken: env.VITE_SENTRY_AUTH_TOKEN,
        release: { name: packageJson.version },
        moduleMetadata: {
          version: packageJson.version,
          appHost: 'background',
        },
      }),
    ],
    define: {
      // Preserve the shared defines (__APP_VERSION__, __APP_NAME__); a bare
      // `define` here would otherwise shadow the ones spread from
      // sharedViteConfig and break code that references __APP_VERSION__.
      ...sharedViteConfig.define,
      'process.env.NODE_ENV': JSON.stringify(mode),
    },
    resolve: {
      alias: {
        // Must precede the '@send-frontend' prefix alias.
        '@send-frontend/plugins/posthog': resolve(
          __dirname,
          'src/lib/posthog-background.ts'
        ),
        '@send-frontend': resolve(__dirname, 'node_modules/send-frontend/src'),
        '@addon': resolve(__dirname, 'src'),
      },
    },
    build: {
      lib: {
        entry: fileURLToPath(
          new URL('src/background-entry.ts', import.meta.url)
        ),
        name: 'ExtensionBackground',
        // Emit ES modules with a .mjs extension. Thunderbird's static
        // browser_parsable_script.js check parses every packaged *.js as a
        // classic script and fails on our top-level import/export; .mjs (and
        // .sys.mjs) files are parsed as modules instead. See Bug 2036665.
        fileName: () => 'background.mjs',
        formats: ['es'],
      },
      minify: false,
      sourcemap: 'inline',
      outDir: 'dist/background',
      rollupOptions: {
        output: {
          chunkFileNames: '[name].mjs',
        },
      },
    },
  };
});
