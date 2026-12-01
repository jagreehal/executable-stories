// Rules this repo adds to the auto-anti-slop preset, loaded by oxlint.config.mts.
export default {
  meta: { name: 'stories' },
  rules: {
    'no-dynamic-import': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'Static imports only, for predictable bundling and tree-shaking.',
        },
      },
      create(context) {
        return {
          ImportExpression(node) {
            context.report({
              node,
              message: 'Use a static import instead of import().',
            });
          },
        };
      },
    },
  },
};
