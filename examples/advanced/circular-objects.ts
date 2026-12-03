/**
 * Handling circular object/array references and getter properties safely without
 * invoking getters or polluting Object.prototype.
 */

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

const masked = mask(userNode);
console.info('Circular graph output:', masked);
