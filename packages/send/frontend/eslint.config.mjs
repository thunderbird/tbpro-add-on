import pluginJs from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import pluginVue from 'eslint-plugin-vue';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import tsParser from '@typescript-eslint/parser';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default [
  // The translations submodule (#1090) is owned by the l10n repo.
  { ignores: ['src/l10n/locales/translations/**'] },
  {
    languageOptions: {
      parserOptions: {
        parser: tsParser,
        tsconfigRootDir: __dirname,
      },
      globals: {
        ...globals.browser, // Existing browser globals
        ...globals.webextensions, // Existing browser globals
        __dirname: 'readonly', // Setting __dirname as a global variable
        __filename: 'readonly', // Commonly used alongside __dirname
        process: 'readonly', // Another common Node.js global
        require: 'readonly', // If using CommonJS modules
        __APP_VERSION__: 'readonly', // Project version
        __APP_NAME__: 'readonly', // Project name
      },
    },
  },
  pluginJs.configs.recommended,
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/recommended'],
  eslintConfigPrettier,
  {
    rules: {
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/no-explicit-any': 'warn',
      'no-extra-boolean-cast': 'off',
      'preserve-caught-error': 'off',
      'vue/no-use-v-if-with-v-for': 'warn',
    },
  },
];
