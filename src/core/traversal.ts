/**
 * Iterative, immutable, getter-safe traversal engine for Maskora.
 */

import { maskCreditCard, maskEmail, maskPhone, maskToken } from '../strategies/index';
import {
  MaskoraError,
  defineSafeProperty,
  getOwnDataProperty,
  getOwnEnumerableDataEntries,
} from '../utils/safe-object';
import { type ResolvedMaskoraConfig } from './config';
import {
  detectSensitiveField,
  detectSensitiveValue,
  isCreditCardValue,
  isEmailValue,
  isJwtLikeToken,
  isPhoneValue,
} from './detector';
import { applyCategoryMask, matchSensitiveKey, type SensitiveCategory } from './rules';

export interface MaskedError {
  readonly name: string;
  readonly message: string;
  readonly cause?: unknown;
  readonly [key: string]: unknown;
}

interface ProcessFrame {
  readonly kind: 'process';
  readonly value: unknown;
  readonly key: string | undefined;
  readonly inheritedCategory: SensitiveCategory | null;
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

const TRAILING_PUNCTUATION = new Set(['.', ',', ';', ')', ']', '}', '!', '?', ':', '"', "'"]);
const LEADING_PUNCTUATION = new Set(['(', '[', '{', '"', "'"]);

function sanitizeTokenInMessage(token: string): string {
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

  if (isJwtLikeToken(core)) {
    maskedCore = maskToken(core);
  } else if (isEmailValue(core)) {
    maskedCore = maskEmail(core);
  } else if (isCreditCardValue(core)) {
    maskedCore = maskCreditCard(core);
  } else if (isPhoneValue(core)) {
    maskedCore = maskPhone(core);
  }

  if (maskedCore === null) {
    return token;
  }

  return `${token.slice(0, start)}${maskedCore}${token.slice(end)}`;
}

function sanitizeErrorMessage(message: string): string {
  if (message.length === 0) {
    return message;
  }

  // Handle standalone multi-token values such as space-separated card numbers or formatted phones
  if (isCreditCardValue(message)) {
    return maskCreditCard(message);
  }
  if (isPhoneValue(message)) {
    return maskPhone(message);
  }

  const parts = message.split(' ');
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i] ?? '';
    if (part.length > 0) {
      parts[i] = sanitizeTokenInMessage(part);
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

function resolveEffectiveCategory(
  key: string | undefined,
  value: unknown,
  inheritedCategory: SensitiveCategory | null,
): SensitiveCategory | null {
  if (key !== undefined) {
    const keyCategory = matchSensitiveKey(key);
    if (keyCategory !== null) {
      return keyCategory;
    }
  }

  const valueCategory = detectSensitiveValue(value);
  if (valueCategory !== null) {
    return valueCategory;
  }

  return inheritedCategory;
}

function maskPrimitiveOrOpaque(
  value: unknown,
  key: string | undefined,
  inheritedCategory: SensitiveCategory | null,
  replacement: string,
): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'function') {
    return '[Function]';
  }

  const directCategory = detectSensitiveField(key, value);
  if (directCategory !== null) {
    return applyCategoryMask(directCategory, value, replacement);
  }

  if (
    inheritedCategory !== null &&
    (typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint')
  ) {
    return applyCategoryMask(inheritedCategory, value, replacement);
  }

  return value;
}

function cloneTypedBuffer(view: ArrayBufferView): Uint8Array | DataView {
  const copy = new Uint8Array(view.byteLength);
  copy.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
  if (view instanceof DataView) {
    return new DataView(copy.buffer);
  }
  return copy;
}

/**
 * Traverses an arbitrary JavaScript value iteratively and returns a deeply sanitized copy.
 * Never mutates the original input, never invokes getters, and guards against circular references.
 */
export function traverseAndMask(input: unknown, config: ResolvedMaskoraConfig): unknown {
  let rootResult: unknown;
  const activeAncestors = new WeakSet();

  const stack: StackFrame[] = [
    {
      kind: 'process',
      value: input,
      key: undefined,
      inheritedCategory: null,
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

      const { value, key, inheritedCategory, depth, assign } = frame;

      // Primitives, null, undefined, functions
      if (value === null || typeof value !== 'object') {
        assign(maskPrimitiveOrOpaque(value, key, inheritedCategory, config.replacement));
        continue;
      }

      const keyOrInherited =
        key !== undefined ? (matchSensitiveKey(key) ?? inheritedCategory) : inheritedCategory;

      // Special built-in non-container objects
      if (Buffer.isBuffer(value)) {
        if (keyOrInherited !== null) {
          assign(applyCategoryMask(keyOrInherited, value, config.replacement));
        } else {
          assign(Buffer.from(value));
        }
        continue;
      }

      if (value instanceof Date) {
        if (keyOrInherited !== null) {
          assign(applyCategoryMask(keyOrInherited, value, config.replacement));
        } else {
          assign(new Date(value.getTime()));
        }
        continue;
      }

      if (value instanceof RegExp) {
        if (keyOrInherited !== null) {
          assign(applyCategoryMask(keyOrInherited, value, config.replacement));
        } else {
          assign(new RegExp(value.source, value.flags));
        }
        continue;
      }

      if (value instanceof URL) {
        if (keyOrInherited !== null) {
          assign(applyCategoryMask(keyOrInherited, value, config.replacement));
        } else {
          const clonedUrl = new URL(value.href);
          if (clonedUrl.password.length > 0) {
            clonedUrl.password = '********';
          }
          assign(clonedUrl);
        }
        continue;
      }

      if (value instanceof ArrayBuffer) {
        assign(
          keyOrInherited !== null
            ? applyCategoryMask(keyOrInherited, value, config.replacement)
            : value.slice(0),
        );
        continue;
      }

      if (ArrayBuffer.isView(value)) {
        assign(
          keyOrInherited !== null
            ? applyCategoryMask(keyOrInherited, value, config.replacement)
            : cloneTypedBuffer(value),
        );
        continue;
      }

      if (value instanceof WeakMap) {
        assign('[WeakMap]');
        continue;
      }

      if (value instanceof WeakSet) {
        assign('[WeakSet]');
        continue;
      }

      if (value instanceof Promise) {
        assign('[Promise]');
        continue;
      }

      // Circular reference detection for traversable objects
      if (activeAncestors.has(value)) {
        assign('[Circular]');
        continue;
      }

      // Guard against excessive nesting depth
      if (depth >= config.maxDepth) {
        assign(config.replacement);
        continue;
      }

      // Error instances -> sanitized plain object
      if (value instanceof Error) {
        if (keyOrInherited !== null) {
          assign(applyCategoryMask(keyOrInherited, value, config.replacement));
          continue;
        }

        const sanitizedError: Record<string, unknown> = {
          name: readSafeErrorName(value),
          message: sanitizeErrorMessage(readSafeErrorMessage(value)),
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
            inheritedCategory: null,
            depth: depth + 1,
            assign: (masked) => {
              defineSafeProperty(sanitizedError, propKey, masked);
            },
          });
        }

        const causeDescriptor = Object.getOwnPropertyDescriptor(value, 'cause');
        if (causeDescriptor && 'value' in causeDescriptor) {
          stack.push({
            kind: 'process',
            value: causeDescriptor.value,
            key: 'cause',
            inheritedCategory: null,
            depth: depth + 1,
            assign: (masked) => {
              defineSafeProperty(sanitizedError, 'cause', masked);
            },
          });
        }

        continue;
      }

      const nextInherited = resolveEffectiveCategory(key, value, inheritedCategory);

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
            inheritedCategory: nextInherited,
            depth: depth + 1,
            assign: (masked) => {
              if (isArrayIndex) {
                clonedArray[numericIndex] = masked;
              } else {
                defineSafeProperty(
                  clonedArray as unknown as Record<string, unknown>,
                  propKey,
                  masked,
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
            inheritedCategory: nextInherited,
            depth: depth + 1,
            assign: (maskedVal) => {
              slot.value = maskedVal;
            },
          });
          stack.push({
            kind: 'process',
            value: mapKey,
            key: undefined,
            inheritedCategory: null,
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

        const items = Array.from(Set.prototype.values.call(value));
        for (let i = items.length - 1; i >= 0; i -= 1) {
          const item: unknown = items[i];
          stack.push({
            kind: 'process',
            value: item,
            key: undefined,
            inheritedCategory: nextInherited,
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
          inheritedCategory: nextInherited,
          depth: depth + 1,
          assign: (masked) => {
            defineSafeProperty(clonedObject, propKey, masked);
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
