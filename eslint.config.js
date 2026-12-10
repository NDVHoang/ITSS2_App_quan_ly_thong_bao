import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {ignores:['dist/**','server/dist/**','node_modules/**','server/node_modules/**','artifacts/**','playwright-report/**','test-results/**']},
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {files:['**/*.ts','**/*.tsx'], rules:{'@typescript-eslint/no-unused-vars':['error',{argsIgnorePattern:'^_'}]}},
);
