/**
 * Handling circular object/array references and getter properties safely without
 * invoking getters or polluting Object.prototype.
 */

import assert from 'node:assert/strict';
import { mask } from '../../src/index';

const userNode: Record<string, unknown> = {
  username: 'arun',
  password: 'example-password',
  items: [] as unknown[],
};

userNode.self = userNode;
(userNode.items as unknown[]).push({ token: 'tok_sample_123' }, userNode.items);

Object.defineProperty(userNode, 'computedGetter', {
  enumerable: true,
  get() {
    throw new Error('Getters must never be invoked by Maskora');
  },
});

const masked = mask(userNode) as {
  username: unknown;
  password: unknown;
  self: unknown;
  items: unknown[];
};
assert.equal(masked.username, 'arun');
assert.equal(masked.password, '********');
assert.equal(masked.self, '[Circular]');
assert.deepEqual(masked.items[0], { token: '[REDACTED]' });
assert.equal(masked.items[1], '[Circular]');
console.info('Verified circular reference markers and getter-safe object traversal.');
