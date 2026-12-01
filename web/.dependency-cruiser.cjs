module.exports = {
  forbidden: [{ name: 'no-runtime-cycles', severity: 'error', from: {}, to: { circular: true } }],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.app.json' },
    tsPreCompilationDeps: false,
    enhancedResolveOptions: {
      conditionNames: ['import', 'browser', 'default'],
      mainFields: ['browser', 'module', 'main'],
    },
  },
};
