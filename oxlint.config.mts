import autoAntiSlop from 'auto-anti-slop';
import { defineConfig } from 'oxlint';

// The example apps keep ESLint, because they run the story-test ESLint plugins this repo publishes.
export default defineConfig({
  ...autoAntiSlop,
  ignorePatterns: [
    ...autoAntiSlop.ignorePatterns,
    'apps/**',
    '**/dist/**',
    '**/coverage/**',
    '**/storybook-static/**',
    '**/.turbo/**',
    '**/src/generated/**',
    // Scaffolding shipped to users, run in their project.
    '**/templates/**',
    '**/reports/**',
    '**/.executable-stories/**',
    'packages/executable-stories-cypress/reporter.cjs',
  ],
  jsPlugins: [
    ...(autoAntiSlop.jsPlugins ?? []),
    {
      name: 'stories',
      specifier: import.meta.resolve('./scripts/oxlint-plugin.mjs'),
    },
    '@shadcn/lint',
  ],
  plugins: [...autoAntiSlop.plugins, 'react'],
  rules: {
    ...autoAntiSlop.rules,
    'stories/no-dynamic-import': 'error',
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['**/index', '**/index.js', '**/index.ts'],
            message: 'Import from the concrete module file, not a barrel.',
          },
        ],
      },
    ],
  },
  overrides: [
    ...autoAntiSlop.overrides,
    {
      // Tests and config import a package the way a consumer does.
      files: [
        '**/*.test.{ts,tsx}',
        '**/*.spec.ts',
        '**/test/**',
        '**/tests/**',
        '**/__tests__/**',
        '**/*.config.{ts,mts}',
        '**/.storybook/**',
      ],
      rules: { 'no-restricted-imports': 'off' },
    },
    {
      // Optional peers load on first use: @actions/core in reporters, msw and Playwright in showcase.
      files: [
        '**/reporter.ts',
        '**/__tests__/error-handling.test.ts',
        'packages/executable-stories-cypress/src/__tests__/**',
        'packages/executable-stories-showcase*/**',
      ],
      rules: { 'stories/no-dynamic-import': 'off' },
    },
    {
      files: ['packages/executable-stories-react/src/**/*.{ts,tsx}'],
      rules: {
        'react/rules-of-hooks': 'error',
        'react/exhaustive-deps': 'warn',
        // Restyling goes in a variant of the component, not on one use of it.
        'shadcn/no-restyle': [
          'error',
          {
            allow: ['layout'],
            contracts: [
              { pattern: '^Card(Header|Content)?$', allow: ['layout', 'spacing'] },
              // Room for an icon inside the field.
              { pattern: '^Input$', allow: ['layout', 'pl', 'pr'] },
              // Unstyled on purpose, so each trigger brings its own look.
              {
                pattern: '^DropdownMenuTrigger$',
                allow: ['layout', 'color', 'typography', 'spacing', 'shape', 'effects', 'motion'],
              },
            ],
          },
        ],
        'shadcn/no-raw-colors': 'error',
        'shadcn/require-static-classes': 'error',
        'shadcn/no-unknown-classes': [
          'error',
          {
            // Hooks for scripts, tests and other stylesheets; they carry no CSS of their own.
            allow: [
              'es-failure-banner-text',
              'es-report-share',
              'es-run-details',
              'es-shortcuts-help',
              'es-span-graph',
              'language-json',
              'toc-drawer-story',
            ],
          },
        ],
      },
    },
    {
      // The components themselves own their look.
      files: ['packages/executable-stories-react/src/components/ui/**'],
      rules: { 'shadcn/no-restyle': 'off' },
    },
  ],
});
