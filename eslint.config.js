import js from '@eslint/js'
import globals from 'globals'
import astro from 'eslint-plugin-astro'
import ts from 'typescript-eslint'

export default [
  { ignores: ['example/public/**', '**/.astro/**', '**/dist/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  ...astro.configs.recommended,
  {
    files: ['index.js', 'live.js', 'example/src/**/*'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['assets/*.js'],
    languageOptions: {
      globals: {
        ...globals.worker,
        AudioWorkletProcessor: 'readonly',
        registerProcessor: 'readonly',
      },
    },
  },
  { files: ['test/*.js', 'copy.js'], languageOptions: { globals: globals.node } },
  {
    rules: {
      'no-empty': ['error', { allowEmptyCatch: false }],
      eqeqeq: 'error',
      'prefer-const': 'error',
    },
  },
]
