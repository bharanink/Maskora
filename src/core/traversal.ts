/**
 * Iterative, immutable, getter-safe traversal engine for Maskora.
 */

import { maskGeneric } from '../strategies/index';
import {
  MaskoraError,
  defineSafeProperty,
  getOwnDataProperty,
  getOwnEnumerableDataEntries,
} from '../utils/safe-object';
import { type ResolvedMaskoraOptions } from './config';
import {
  applyCustomPatterns,
  detectSensitiveValue,
  isCreditCardValue,
  isEmailValue,
  isJwtLikeToken,
  isPhoneValue,
} from './detector';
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

const TRAILING_PUNCTUATION = new Set(['.', ',', ';', ')', ']', '}', '!', '?', ':', '"', "'"]);
const LEADING_PUNCTUATION = new Set(['(', '[', '{', '"', "'"]);

function sanitizeTokenInMessage(token: string, options: ResolvedMaskoraOptions): string {
  let start = 0;
  let end = token.length;

  while (start < end && LEADING_PUNCTUATION.has(token[start] ?? '')) {
    start += 1;
  }
  while (end > start && TRAILING_PUNCTUATION.has(token[end - 1] ?? '')) {
    end -= 1;
  }

  if (start >= end) {
    return token;
  }

  const core = token.slice(start, end);
  let maskedCore: string | null = null;

  if (options.detectors.jwt && isJwtLikeToken(core)) {
    maskedCore = String(applyCategoryMask('token', core, options));
  } else if (options.detectors.email && isEmailValue(core)) {
    maskedCore = String(applyCategoryMask('email', core, options));
  } else if (options.detectors.creditCard && isCreditCardValue(core)) {
    maskedCore = String(applyCategoryMask('creditCard', core, options));
  } else if (options.detectors.phone && isPhoneValue(core)) {
    maskedCore = String(applyCategoryMask('phone', core, options));
  }

  if (maskedCore === null) {
    return token;
  }

  return `${token.slice(0, start)}${maskedCore}${token.slice(end)}`;
}

function sanitizeErrorMessage(message: string, options: ResolvedMaskoraOptions): string {
  if (message.length === 0) {
    return message;
  }

  const afterCustomPatterns =
    options.customPatterns.length > 0
      ? applyCustomPatterns(message, options.customPatterns)
      : message;

  if (options.detectors.creditCard && isCreditCardValue(afterCustomPatterns)) {
    return String(applyCategoryMask('creditCard', afterCustomPatterns, options));
  }
  if (options.detectors.phone && isPhoneValue(afterCustomPatterns)) {
    return String(applyCategoryMask('phone', afterCustomPatterns, options));
  }

  const parts = afterCustomPatterns.split(' ');
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i] ?? '';
    if (part.length > 0) {
      parts[i] = sanitizeTokenInMessage(part, options);
    }
  }

  return parts.join(' ');
}

function readSafeErrorName(err: Error): string {
  const ownName = getOwnDataProperty(err, 'name');
  if (typeof ownName === 'string' && ownName.length > 0) {
    return ownName;
  }

  let proto: unknown = Object.getPrototypeOf(err);
  while (proto !== null && typeof proto === 'object') {
    const protoName = getOwnDataProperty(proto, 'name');
    if (typeof protoName === 'string' && protoName.length > 0) {
      return protoName;
    }
    proto = Object.getPrototypeOf(proto);
  }

  return 'Error';
}

function readSafeErrorMessage(err: Error): string {
  const ownMessage = getOwnDataProperty(err, 'message');
  if (typeof ownMessage === 'string') {
    return ownMessage;
  }
  return '';
}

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

  // 5: Custom detection patterns and enabled built-in value detectors
  if (typeof value === 'string') {
    const afterCustomPatterns =
      options.customPatterns.length > 0
        ? applyCustomPatterns(value, options.customPatterns)
        : value;

    const detectedCategory = detectSensitiveValue(afterCustomPatterns, options.detectors);
    if (detectedCategory !== null) {
      return applyCategoryMask(detectedCategory, afterCustomPatterns, options);
    }

    return afterCustomPatterns;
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
          const clonedUrl = new URL(value.href);
          if (clonedUrl.password.length > 0) {
            clonedUrl.password = options.strategies.password.replacement;
          }
          assign(clonedUrl);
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
