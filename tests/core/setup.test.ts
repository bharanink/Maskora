import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG,
  DEFAULT_REDACTION_TEXT,
  PACKAGE_METADATA,
  createMaskContext,
  resolveConfig,
  type MaskoraConfig,
} from '../../src/index';

describe('Maskora Phase 1 setup', () => {
  it('exposes accurate package metadata', () => {
    expect(PACKAGE_METADATA.name).toBe('maskora');
    expect(PACKAGE_METADATA.version).toBe('0.1.0');
  });

  it('resolves default configuration without mutating caller input', () => {
    const userConfig: MaskoraConfig = { maxDepth: 8 };
    const snapshot = { ...userConfig };

    const resolved = resolveConfig(userConfig);

    expect(resolved.replacement).toBe(DEFAULT_REDACTION_TEXT);
    expect(resolved.maxDepth).toBe(8);
    expect(userConfig).toEqual(snapshot);
    expect(Object.isFrozen(resolved)).toBe(true);
  });

  it('creates a frozen mask context using defaults', () => {
    const context = createMaskContext();

    expect(context.config).toEqual(DEFAULT_CONFIG);
    expect(Object.isFrozen(context)).toBe(true);
  });
});
