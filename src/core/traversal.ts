/**
 * Iterative, immutable, getter-safe traversal engine for Maskora.
 */

import { isApiKeyValue, maskPrivateKeyBlocks } from '../detectors/api-key-detector';
import { maskConnectionString } from '../detectors/connection-string-detector';
import {
  readSafeErrorMessage,
  readSafeErrorName,
  readSafeErrorStack,
  sanitizeErrorMessage,
  sanitizeErrorStack,
} from '../detectors/error-detector';
import { detectHeaderCategory, isHeadersInstance } from '../detectors/header-detector';
import { maskJsonString } from '../detectors/json-string-detector';
import { maskTextWithOptions } from '../detectors/text-detector';
import { isUrlCandidate, maskUrlString } from '../detectors/url-detector';
import { maskGeneric } from '../strategies/index';
import {
  MaskoraError,
  defineSafeProperty,
  getOwnEnumerableDataEntries,
} from '../utils/safe-object';
import { type ResolvedMaskoraOptions } from './config';
import { applyCustomPatterns, detectSensitiveValue } from './detector';
import {
  applyCategoryMask,
  executeCustomStrategy,
  matchCustomSensitiveKey,
  matchCustomStrategy,
  matchSensitiveKey,
  type SensitiveCategory,
} from './rules';

export interface MaskedError {
  readonly name: string;
  readonly message: string;
  readonly cause?: unknown;
  readonly stack?: string;
  readonly [key: string]: unknown;
}

interface InheritedContext {
  readonly isCustomKey: boolean;
  readonly category: SensitiveCategory | null;
}

interface ProcessFrame {
  readonly kind: 'process';
  readonly value: unknown;
  readonly key: string | undefined;
  readonly inherited: InheritedContext;
  readonly depth: number;
  readonly assign: (maskedValue: unknown) => void;
}

interface ExitFrame {
  readonly kind: 'exit';
  readonly ref: object;
}

interface FinalizeMapEntryFrame {
  readonly kind: 'finalize-map-entry';
  readonly targetMap: Map<unknown, unknown>;
  readonly slot: { key: unknown; value: unknown };
}

type StackFrame = ProcessFrame | ExitFrame | FinalizeMapEntryFrame;

const NO_INHERITED: InheritedContext = Object.freeze({
  isCustomKey: false,
  category: null,
});

function cloneTypedBuffer(view: ArrayBufferView): Uint8Array | DataView {
  const copy = new Uint8Array(view.byteLength);
  copy.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
  if (view instanceof DataView) {
    return new DataView(copy.buffer);
  }
  return copy;
}

interface KeyRuleResolution {
  readonly customStrategy: ((value: unknown) => string) | null;
  readonly isCustomSensitiveKey: boolean;
  readonly builtInCategory: SensitiveCategory | null;
}

function resolveKeyRules(
  key: string | undefined,
  options: ResolvedMaskoraOptions,
): KeyRuleResolution {
  if (key === undefined) {
    return {
      customStrategy: null,
      isCustomSensitiveKey: false,
      builtInCategory: null,
    };
  }

  return {
    customStrategy: matchCustomStrategy(key, options.customStrategies),
    isCustomSensitiveKey: matchCustomSensitiveKey(key, options.sensitiveKeys),
    builtInCategory: matchSensitiveKey(key),
  };
}

function maskUnmatchedString(value: string, options: ResolvedMaskoraOptions): string {
  if (value.length === 0) {
    return '';
  }

  if (value.length > options.maxInputLength) {
    return options.strategies.generic.replacement;
  }

  // Serialized JSON check (runs before free-text scanning when enabled)
  if (options.detectors.jsonString) {
    const maskedJson = maskJsonString(value, options, traverseAndMask);
    if (maskedJson !== null) {
      return maskedJson;
    }
  }

  const afterCustomPatterns =
    options.customPatterns.length > 0 ? applyCustomPatterns(value, options.customPatterns) : value;

  // Built-in standalone value-based detectors (takes precedence for exact matches e.g. `Bearer <jwt>`)
  const detectedCategory = detectSensitiveValue(afterCustomPatterns, options.detectors);
  if (detectedCategory !== null) {
    return String(applyCategoryMask(detectedCategory, afterCustomPatterns, options));
  }

  if (options.detectors.apiKey && isApiKeyValue(afterCustomPatterns)) {
    return options.strategies.token.replacement;
  }

  if (options.detectors.connectionString) {
    const maskedDb = maskConnectionString(afterCustomPatterns, options);
    if (maskedDb !== afterCustomPatterns) {
      return maskedDb;
    }
  }

  if (options.detectors.url && isUrlCandidate(afterCustomPatterns)) {
    return maskUrlString(afterCustomPatterns, options);
  }

  if (options.detectors.text) {
    return maskTextWithOptions(afterCustomPatterns, { ...options, customPatterns: [] });
  }

  if (options.detectors.apiKey) {
    return maskPrivateKeyBlocks(afterCustomPatterns, options.strategies.generic.replacement);
  }

  return afterCustomPatterns;
}

function maskLeafValue(
  value: unknown,
  rules: KeyRuleResolution,
  inherited: InheritedContext,
  options: ResolvedMaskoraOptions,
): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'function') {
    if (rules.customStrategy !== null) {
      return executeCustomStrategy(
        rules.customStrategy,
        value,
        options.strategies.generic.replacement,
      );
    }
    if (rules.isCustomSensitiveKey) {
      return maskGeneric(value, options.strategies.generic.replacement);
    }
    if (rules.builtInCategory !== null) {
      return applyCategoryMask(rules.builtInCategory, value, options);
    }
    return '[Function]';
  }

  // Rule priority:
  // 1-3: Explicit custom sensitive keys, built-in sensitive keys, field-specific custom strategies
  if (rules.customStrategy !== null) {
    return executeCustomStrategy(
      rules.customStrategy,
      value,
      options.strategies.generic.replacement,
    );
  }

  if (rules.isCustomSensitiveKey) {
    return maskGeneric(value, options.strategies.generic.replacement);
  }

  if (rules.builtInCategory !== null) {
    return applyCategoryMask(rules.builtInCategory, value, options);
  }

  // Inherited container sensitivity
  if (inherited.isCustomKey) {
    return maskGeneric(value, options.strategies.generic.replacement);
  }

  if (
    inherited.category !== null &&
    (typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint')
  ) {
    return applyCategoryMask(inherited.category, value, options);
  }

  // 4-5: Built-in value detectors and advanced text/format detectors
  if (typeof value === 'string') {
    return maskUnmatchedString(value, options);
  }

  // 6: Preserve unrelated non-string values
  return value;
}

function maskDirectSpecialObject(
  value: unknown,
  rules: KeyRuleResolution,
  inherited: InheritedContext,
  options: ResolvedMaskoraOptions,
): unknown {
  if (rules.customStrategy !== null) {
    return executeCustomStrategy(
      rules.customStrategy,
      value,
      options.strategies.generic.replacement,
    );
  }

  if (rules.isCustomSensitiveKey || inherited.isCustomKey) {
    return maskGeneric(value, options.strategies.generic.replacement);
  }

  const category = rules.builtInCategory ?? inherited.category;
  if (category !== null) {
    return applyCategoryMask(category, value, options);
  }

  return undefined;
}

/**
 * Traverses an arbitrary JavaScript value iteratively and returns a deeply sanitized copy.
 * Never mutates the original input, never invokes getters, and guards against circular references.
 */
export function traverseAndMask(input: unknown, options: ResolvedMaskoraOptions): unknown {
  let rootResult: unknown;
  const activeAncestors = new WeakSet();

  const stack: StackFrame[] = [
    {
      kind: 'process',
      value: input,
      key: undefined,
      inherited: NO_INHERITED,
      depth: 0,
      assign: (masked) => {
        rootResult = masked;
      },
    },
  ];

  try {
    while (stack.length > 0) {
      const frame = stack.pop();
      if (!frame) {
        continue;
      }

      if (frame.kind === 'exit') {
        activeAncestors.delete(frame.ref);
        continue;
      }

      if (frame.kind === 'finalize-map-entry') {
        frame.targetMap.set(frame.slot.key, frame.slot.value);
        continue;
      }

      const { value, key, inherited, depth, assign } = frame;
      const keyRules = resolveKeyRules(key, options);

      // Primitives, null, undefined, functions
      if (value === null || typeof value !== 'object') {
        assign(maskLeafValue(value, keyRules, inherited, options));
        continue;
      }

      // Field-specific custom strategy overrides container traversal for that field
      if (keyRules.customStrategy !== null) {
        assign(
          executeCustomStrategy(
            keyRules.customStrategy,
            value,
            options.strategies.generic.replacement,
          ),
        );
        continue;
      }

      // Special built-in non-container objects
      if (Buffer.isBuffer(value)) {
        const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
        assign(masked !== undefined ? masked : Buffer.from(value));
        continue;
      }

      if (value instanceof Date) {
        const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
        assign(masked !== undefined ? masked : new Date(value.getTime()));
        continue;
      }

      if (value instanceof RegExp) {
        const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
        assign(masked !== undefined ? masked : new RegExp(value.source, value.flags));
        continue;
      }

      if (value instanceof URL) {
        const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
        if (masked !== undefined) {
          assign(masked);
        } else {
          const maskedUrl = maskUrlString(value.href, options);
          const clonedUrl = new URL(maskedUrl);
          if (value.password.length > 0) {
            clonedUrl.password = options.strategies.password.replacement;
          }
          assign(clonedUrl);
        }
        continue;
      }

      if (isHeadersInstance(value)) {
        const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
        if (masked !== undefined) {
          assign(masked);
        } else {
          const clonedHeaders = new Headers();
          for (const [headerName, headerValue] of Headers.prototype.entries.call(value)) {
            const customStrategy = matchCustomStrategy(headerName, options.customStrategies);
            if (customStrategy !== null) {
              clonedHeaders.append(
                headerName,
                executeCustomStrategy(
                  customStrategy,
                  headerValue,
                  options.strategies.generic.replacement,
                ),
              );
              continue;
            }
            const headerCategory = detectHeaderCategory(headerName, options.sensitiveKeys);
            if (headerCategory === 'custom') {
              clonedHeaders.append(headerName, options.strategies.generic.replacement);
            } else if (headerCategory !== null) {
              clonedHeaders.append(
                headerName,
                String(applyCategoryMask(headerCategory, headerValue, options)),
              );
            } else {
              clonedHeaders.append(headerName, maskUnmatchedString(headerValue, options));
            }
          }
          assign(clonedHeaders);
        }
        continue;
      }

      if (value instanceof ArrayBuffer) {
        const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
        assign(masked !== undefined ? masked : value.slice(0));
        continue;
      }

      if (ArrayBuffer.isView(value)) {
        const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
        assign(masked !== undefined ? masked : cloneTypedBuffer(value));
        continue;
      }

      if (value instanceof WeakMap) {
        const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
        assign(masked !== undefined ? masked : '[WeakMap]');
        continue;
      }

      if (value instanceof WeakSet) {
        const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
        assign(masked !== undefined ? masked : '[WeakSet]');
        continue;
      }

      if (value instanceof Promise) {
        const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
        assign(masked !== undefined ? masked : '[Promise]');
        continue;
      }

      // Circular reference detection for traversable objects
      if (activeAncestors.has(value)) {
        assign('[Circular]');
        continue;
      }

      // Guard against excessive nesting depth
      if (depth >= options.maxDepth) {
        assign(options.strategies.generic.replacement);
        continue;
      }

      // Error instances -> sanitized plain object (or redacted if under sensitive key)
      if (value instanceof Error) {
        const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
        if (masked !== undefined) {
          assign(masked);
          continue;
        }

        const sanitizedError: Record<string, unknown> = {
          name: readSafeErrorName(value),
          message: sanitizeErrorMessage(readSafeErrorMessage(value), options),
        };

        const rawStack = readSafeErrorStack(value);
        if (rawStack !== undefined) {
          Object.defineProperty(sanitizedError, 'stack', {
            value: sanitizeErrorStack(rawStack, options),
            writable: true,
            enumerable: false,
            configurable: true,
          });
        }

        assign(sanitizedError);

        activeAncestors.add(value);
        stack.push({ kind: 'exit', ref: value });

        const ownEntries = getOwnEnumerableDataEntries(value);
        for (let i = ownEntries.length - 1; i >= 0; i -= 1) {
          const entry = ownEntries[i];
          if (!entry) {
            continue;
          }
          const [propKey, propValue] = entry;
          if (propKey === 'name' || propKey === 'message' || propKey === 'stack') {
            continue;
          }
          stack.push({
            kind: 'process',
            value: propValue,
            key: propKey,
            inherited: NO_INHERITED,
            depth: depth + 1,
            assign: (maskedProp) => {
              defineSafeProperty(sanitizedError, propKey, maskedProp);
            },
          });
        }

        const causeDescriptor = Object.getOwnPropertyDescriptor(value, 'cause');
        if (causeDescriptor && 'value' in causeDescriptor) {
          stack.push({
            kind: 'process',
            value: causeDescriptor.value,
            key: 'cause',
            inherited: NO_INHERITED,
            depth: depth + 1,
            assign: (maskedCause) => {
              defineSafeProperty(sanitizedError, 'cause', maskedCause);
            },
          });
        }

        continue;
      }

      const nextInherited: InheritedContext = {
        isCustomKey: inherited.isCustomKey || keyRules.isCustomSensitiveKey,
        category: keyRules.builtInCategory ?? inherited.category,
      };

      // Arrays
      if (Array.isArray(value)) {
        const clonedArray = new Array<unknown>(value.length);
        assign(clonedArray);

        activeAncestors.add(value);
        stack.push({ kind: 'exit', ref: value });

        const entries = getOwnEnumerableDataEntries(value);
        for (let i = entries.length - 1; i >= 0; i -= 1) {
          const entry = entries[i];
          if (!entry) {
            continue;
          }
          const [propKey, propValue] = entry;
          const numericIndex = Number(propKey);
          const isArrayIndex =
            Number.isInteger(numericIndex) && numericIndex >= 0 && String(numericIndex) === propKey;

          stack.push({
            kind: 'process',
            value: propValue,
            key: isArrayIndex ? undefined : propKey,
            inherited: nextInherited,
            depth: depth + 1,
            assign: (maskedItem) => {
              if (isArrayIndex) {
                clonedArray[numericIndex] = maskedItem;
              } else {
                defineSafeProperty(
                  clonedArray as unknown as Record<string, unknown>,
                  propKey,
                  maskedItem,
                );
              }
            },
          });
        }

        continue;
      }

      // Map
      if (value instanceof Map) {
        const clonedMap = new Map<unknown, unknown>();
        assign(clonedMap);

        activeAncestors.add(value);
        stack.push({ kind: 'exit', ref: value });

        const mapEntries = Array.from(
          Map.prototype.entries.call(value) as Iterable<[unknown, unknown]>,
        );
        for (let i = mapEntries.length - 1; i >= 0; i -= 1) {
          const entry = mapEntries[i];
          if (!entry) {
            continue;
          }
          const [mapKey, mapVal] = entry;
          const slot = { key: undefined as unknown, value: undefined as unknown };
          const keyHint = typeof mapKey === 'string' ? mapKey : undefined;

          stack.push({
            kind: 'finalize-map-entry',
            targetMap: clonedMap,
            slot,
          });
          stack.push({
            kind: 'process',
            value: mapVal,
            key: keyHint,
            inherited: nextInherited,
            depth: depth + 1,
            assign: (maskedVal) => {
              slot.value = maskedVal;
            },
          });
          stack.push({
            kind: 'process',
            value: mapKey,
            key: undefined,
            inherited: NO_INHERITED,
            depth: depth + 1,
            assign: (maskedKey) => {
              slot.key = maskedKey;
            },
          });
        }

        continue;
      }

      // Set
      if (value instanceof Set) {
        const clonedSet = new Set<unknown>();
        assign(clonedSet);

        activeAncestors.add(value);
        stack.push({ kind: 'exit', ref: value });

        const items = Array.from(Set.prototype.values.call(value) as Iterable<unknown>);
        for (let i = items.length - 1; i >= 0; i -= 1) {
          const item: unknown = items[i];
          stack.push({
            kind: 'process',
            value: item,
            key: undefined,
            inherited: nextInherited,
            depth: depth + 1,
            assign: (maskedItem) => {
              clonedSet.add(maskedItem);
            },
          });
        }

        continue;
      }

      // Plain objects and objects with custom prototypes (own enumerable data properties only)
      const clonedObject: Record<string, unknown> = {};
      assign(clonedObject);

      activeAncestors.add(value);
      stack.push({ kind: 'exit', ref: value });

      const entries = getOwnEnumerableDataEntries(value);
      for (let i = entries.length - 1; i >= 0; i -= 1) {
        const entry = entries[i];
        if (!entry) {
          continue;
        }
        const [propKey, propValue] = entry;
        stack.push({
          kind: 'process',
          value: propValue,
          key: propKey,
          inherited: nextInherited,
          depth: depth + 1,
          assign: (maskedProp) => {
            defineSafeProperty(clonedObject, propKey, maskedProp);
          },
        });
      }
    }

    return rootResult;
  } catch (error) {
    if (error instanceof MaskoraError) {
      throw error;
    }
    throw new MaskoraError('Maskora failed to safely sanitize the provided value.');
  }
}
