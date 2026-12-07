import tseslint from 'typescript-eslint';

export default [
  {ignores:['dist/**','node_modules/**','evidence/**','playwright-report/**','test-results/**','tests/fixtures/**']},
  {files:['**/*.mjs'],languageOptions:{ecmaVersion:'latest',sourceType:'module'},rules:{'no-unused-vars':['error',{argsIgnorePattern:'^_'}],'no-unreachable':'error','no-dupe-keys':'error','no-constant-condition':'error','valid-typeof':'error','constructor-super':'error'}},
  ...tseslint.configs.recommended.map(config => ({
    ...config,
    files: ['modules/school-demos/**/*.{ts,tsx}'],
  })),
];
