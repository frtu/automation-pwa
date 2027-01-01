import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/',
      '**/node_modules/',
      'runtime/data/',
      'runtime/exchange/',
      '.specify/',
      '.claude/',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: globals.node } },
  {
    files: ['app/**/*.{ts,tsx,js}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: { ...globals.browser, ...globals.serviceworker } },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // Module boundary: Pi stays behind the adapter (constitution III).
    files: ['engine/src/**/*.ts'],
    ignores: [
      'engine/src/agents/pi-runtime.ts',
      'engine/src/tools/sandbox-tools.ts',
      'engine/src/infrastructure/sandbox-worker.ts',
    ],
    rules: { 'no-restricted-imports': ['error', { patterns: ['@earendil-works/*'] }] },
  },
  {
    // Module boundary: the App knows only the Engine's contract types (constitution II).
    files: ['app/src/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@pa/engine/contract'],
              allowTypeImports: true,
              message: 'Import types only.',
            },
            {
              group: ['@pa/engine', '@pa/engine/!(contract)', '**/engine/**'],
              message: 'Use the API.',
            },
          ],
        },
      ],
    },
  },
);
