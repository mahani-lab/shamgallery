import assert from 'node:assert/strict';
import test from 'node:test';
import { isModuleVersionMismatchError } from './lazyWithRetry.ts';

test('isModuleVersionMismatchError detects missing named export SyntaxError from browser', () => {
  const err = new SyntaxError(
    "The requested module 'https://example.run.app/src/utils/storeLogic.ts' doesn't provide an export named: 'resolveOrderLifecycleStage'"
  );
  assert.equal(isModuleVersionMismatchError(err), true);
});

test('isModuleVersionMismatchError detects dynamic module fetch failures', () => {
  assert.equal(
    isModuleVersionMismatchError(new TypeError('Failed to fetch dynamically imported module: /src/pages/AccountPage.tsx')),
    true
  );
  assert.equal(isModuleVersionMismatchError(new Error('ChunkLoadError: Loading chunk 12 failed.')), true);
  assert.equal(isModuleVersionMismatchError(new Error('Network timeout')), false);
});
