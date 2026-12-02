/**
 * Iterative, immutable, getter-safe, fail-closed traversal engine for Maskora.
 * Enforces resource limits (`maxDepth`, `maxNodes`, `maxStringLength`, `maxArrayLength`),
 * protects against prototype pollution (`__proto__`, `constructor`, `prototype`),
 * avoids closure/tuple allocations on hot paths, and reports errors safely without leaking raw secrets.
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
  getOwnEnumerableDataEntries,
  setSafePlainProperty,
} from '../utils/safe-object';
import { type ResolvedMaskoraOptions } from './config';
import { applyCustomPatterns, detectSensitiveValue } from './detector';
import {
  EMPTY_KEY_RULES,
  applyCategoryMask,
  executeCustomStrategy,
  matchCustomStrategy,
  reportMaskoraFailure,
  resolveKeyRules,
  type KeyRuleResolution,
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

type AssignTarget =
  | { readonly kind: 'root' }
  | { readonly kind: 'object'; readonly target: Record<string, unknown>; readonly key: string }
  | { readonly kind: 'array'; readonly target: unknown[]; readonly index: number }
  | { readonly kind: 'set'; readonly target: Set<unknown> }
  | { readonly kind: 'map-key'; readonly slot: MapEntrySlot }
  | { readonly kind: 'map-value'; readonly slot: MapEntrySlot };

interface MapEntrySlot {
  key: unknown;
  value: unknown;
}

interface ProcessFrame {
  readonly kind: 'process';
  readonly value: unknown;
  readonly key: string | undefined;
  readonly inherited: InheritedContext;
  readonly depth: number;
  readonly target: AssignTarget;
}

interface ExitFrame {
  readonly kind: 'exit';
  readonly ref: object;
}

interface FinalizeMapEntryFrame {
  readonly kind: 'finalize-map-entry';
  readonly targetMap: Map<unknown, unknown>;
  readonly slot: MapEntrySlot;
}

type StackFrame = ProcessFrame | ExitFrame | FinalizeMapEntryFrame;

const NO_INHERITED: InheritedContext = Object.freeze({
  isCustomKey: false,
  category: null,
});

const ROOT_TARGET: AssignTarget = Object.freeze({ kind: 'root' });

function cloneTypedBuffer(view: ArrayBufferView): Uint8Array | DataView {
  const copy = new Uint8Array(view.byteLength);
  copy.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
  if (view instanceof DataView) {
    return new DataView(copy.buffer);
  }
  return copy;
}

function parseNonNegativeArrayIndex(key: string): number {
  const len = key.length;
  if (len === 0) {
    return -1;
  }
  if (len === 1) {
    const code = key.charCodeAt(0);
    return code >= 48 && code <= 57 ? code - 48 : -1;
  }
  // Leading zero cannot be a canonical array index (e.g. "01")
  const first = key.charCodeAt(0);
  if (first < 49 || first > 57) {
    return -1;
  }
  let acc = first - 48;
  for (let i = 1; i < len; i += 1) {
    const code = key.charCodeAt(i);
    if (code < 48 || code > 57) {
      return -1;
    }
    acc = acc * 10 + (code - 48);
  }
  return acc <= 4_294_967_294 ? acc : -1;
}

function maskUnmatchedString(value: string, options: ResolvedMaskoraOptions): string {
  if (value.length === 0) {
    return '';
  }

  if (value.length > options.limits.maxStringLength) {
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
    options.detectors.customPatterns && options.customPatterns.length > 0
      ? applyCustomPatterns(value, options.customPatterns)
      : value;

  // Built-in standalone value-based detectors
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
    return maskTextWithOptions(afterCustomPatterns, options, undefined, true);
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
      return executeCustomStrategy(rules.customStrategy, value, options);
    }
    if (rules.isCustomSensitiveKey) {
      return maskGeneric(value, options.strategies.generic.replacement);
    }
    if (rules.builtInCategory !== null) {
      return applyCategoryMask(rules.builtInCategory, value, options);
    }
    return '[Function]';
  }

  // Rule priority: custom strategy -> custom sensitive key -> built-in category
  if (rules.customStrategy !== null) {
    return executeCustomStrategy(rules.customStrategy, value, options);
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

  // Value & format detectors
  if (typeof value === 'string') {
    return maskUnmatchedString(value, options);
  }

  // Preserve unrelated non-string primitives (number, boolean, symbol, bigint)
  return value;
}

function maskDirectSpecialObject(
  value: unknown,
  rules: KeyRuleResolution,
  inherited: InheritedContext,
  options: ResolvedMaskoraOptions,
): unknown {
  if (rules.customStrategy !== null) {
    return executeCustomStrategy(rules.customStrategy, value, options);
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

function nextInheritedContext(inherited: InheritedContext, rules: KeyRuleResolution): InheritedContext {
  const isCustomKey = inherited.isCustomKey || rules.isCustomSensitiveKey;
  const category = rules.builtInCategory ?? inherited.category;
  if (!isCustomKey && category === null) {
    return NO_INHERITED;
  }
  if (isCustomKey === inherited.isCustomKey && category === inherited.category) {
    return inherited;
  }
  return { isCustomKey, category };
}

function assignToTarget(target: AssignTarget, value: unknown, rootSetter: (val: unknown) => void): void {
  switch (target.kind) {
    case 'root':
      rootSetter(value);
      return;
    case 'object':
      setSafePlainProperty(target.target, target.key, value);
      return;
    case 'array':
      target.target[target.index] = value;
      return;
    case 'set':
      target.target.add(value);
      return;
    case 'map-key':
      target.slot.key = value;
      return;
    case 'map-value':
      target.slot.value = value;
  }
}

function handleNodeInspectionError(
  _error: unknown,
  target: AssignTarget,
  rootSetter: (val: unknown) => void,
  options: ResolvedMaskoraOptions,
): void {
  const sanitizedError = new MaskoraError('Unable to safely inspect object properties.');
  reportMaskoraFailure(options, sanitizedError);
  if (options.failureMode === 'redact') {
    assignToTarget(target, options.strategies.generic.replacement, rootSetter);
    return;
  }
  throw sanitizedError;
}

function countEnumerableDataKeys(obj: object, keys: readonly string[]): number {
  let count = 0;
  for (const key of keys) {
    const desc = Object.getOwnPropertyDescriptor(obj, key);
    if (desc && 'value' in desc && desc.enumerable) {
      count += 1;
    }
  }
  return count;
}

/**
 * Traverses an arbitrary JavaScript value iteratively and returns a deeply sanitized copy.
 * Never mutates the original input, never invokes getters, enforces resource limits,
 * and fails closed on errors without exposing raw sensitive values.
 */
export function traverseAndMask(input: unknown, options: ResolvedMaskoraOptions): unknown {
  // Fast path for root primitives, null, undefined, and functions without allocating stack or WeakSet
  if (input === null || typeof input !== 'object') {
    return maskLeafValue(input, EMPTY_KEY_RULES, NO_INHERITED, options);
  }

  let rootResult: unknown;
  const setRootResult = (val: unknown): void => {
    rootResult = val;
  };

  let visitedNodes = 0;
  let activeAncestors: WeakSet<object> | null = null;
  const stack: StackFrame[] = [
    {
      kind: 'process',
      value: input,
      key: undefined,
      inherited: NO_INHERITED,
      depth: 0,
      target: ROOT_TARGET,
    },
  ];

  const maxNodes = options.limits.maxNodes;
  const maxDepth = options.limits.maxDepth;
  const genericReplacement = options.strategies.generic.replacement;

  try {
    while (stack.length > 0) {
      const frame = stack.pop();
      if (!frame) {
        continue;
      }

      if (frame.kind === 'exit') {
        activeAncestors?.delete(frame.ref);
        continue;
      }

      if (frame.kind === 'finalize-map-entry') {
        frame.targetMap.set(frame.slot.key, frame.slot.value);
        continue;
      }

      const { value, key, inherited, depth, target } = frame;

      visitedNodes += 1;
      if (visitedNodes > maxNodes) {
        assignToTarget(target, genericReplacement, setRootResult);
        continue;
      }

      const keyRules = resolveKeyRules(key, options);

      if (value === null || typeof value !== 'object') {
        assignToTarget(target, maskLeafValue(value, keyRules, inherited, options), setRootResult);
        continue;
      }

      if (keyRules.customStrategy !== null) {
        assignToTarget(target, executeCustomStrategy(keyRules.customStrategy, value, options), setRootResult);
        continue;
      }

      const isArr = Array.isArray(value);
      let isPlainProto = false;
      if (!isArr) {
        let proto: unknown;
        try {
          proto = Object.getPrototypeOf(value);
        } catch (err) {
          handleNodeInspectionError(err, target, setRootResult, options);
          continue;
        }
        isPlainProto = proto === Object.prototype || proto === null;
      }

      if (!isArr && !isPlainProto) {
        // Special non-plain objects checked only when prototype is not plain Object.prototype/null
        if (Buffer.isBuffer(value)) {
          const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
          assignToTarget(target, masked !== undefined ? masked : Buffer.from(value), setRootResult);
          continue;
        }

        if (value instanceof Date) {
          const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
          assignToTarget(
            target,
            masked !== undefined ? masked : new Date(value.getTime()),
            setRootResult,
          );
          continue;
        }

        if (value instanceof RegExp) {
          const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
          assignToTarget(
            target,
            masked !== undefined ? masked : new RegExp(value.source, value.flags),
            setRootResult,
          );
          continue;
        }

        if (value instanceof URL) {
          const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
          if (masked !== undefined) {
            assignToTarget(target, masked, setRootResult);
          } else {
            const maskedUrl = maskUrlString(value.href, options);
            const clonedUrl = new URL(maskedUrl);
            if (value.password.length > 0) {
              clonedUrl.password = options.strategies.password.replacement;
            }
            assignToTarget(target, clonedUrl, setRootResult);
          }
          continue;
        }

        if (isHeadersInstance(value)) {
          const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
          if (masked !== undefined) {
            assignToTarget(target, masked, setRootResult);
          } else {
            const clonedHeaders = new Headers();
            for (const [headerName, headerValue] of Headers.prototype.entries.call(value)) {
              const customStrategy = matchCustomStrategy(headerName, options.customStrategies);
              if (customStrategy !== null) {
                clonedHeaders.append(
                  headerName,
                  executeCustomStrategy(customStrategy, headerValue, options),
                );
                continue;
              }
              const headerCategory = detectHeaderCategory(headerName, options.sensitiveKeys);
              if (headerCategory === 'custom') {
                clonedHeaders.append(headerName, genericReplacement);
              } else if (headerCategory !== null) {
                clonedHeaders.append(
                  headerName,
                  String(applyCategoryMask(headerCategory, headerValue, options)),
                );
              } else {
                clonedHeaders.append(headerName, maskUnmatchedString(headerValue, options));
              }
            }
            assignToTarget(target, clonedHeaders, setRootResult);
          }
          continue;
        }

        if (value instanceof ArrayBuffer) {
          const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
          assignToTarget(target, masked !== undefined ? masked : value.slice(0), setRootResult);
          continue;
        }

        if (ArrayBuffer.isView(value)) {
          const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
          assignToTarget(target, masked !== undefined ? masked : cloneTypedBuffer(value), setRootResult);
          continue;
        }

        if (value instanceof WeakMap) {
          const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
          assignToTarget(target, masked !== undefined ? masked : '[WeakMap]', setRootResult);
          continue;
        }

        if (value instanceof WeakSet) {
          const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
          assignToTarget(target, masked !== undefined ? masked : '[WeakSet]', setRootResult);
          continue;
        }

        if (value instanceof Promise) {
          const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
          assignToTarget(target, masked !== undefined ? masked : '[Promise]', setRootResult);
          continue;
        }
      }

      if (activeAncestors !== null && activeAncestors.has(value)) {
        assignToTarget(target, '[Circular]', setRootResult);
        continue;
      }

      if (depth >= maxDepth) {
        assignToTarget(target, genericReplacement, setRootResult);
        continue;
      }

      // Error instances (including AggregateError) -> sanitized plain object
      if (!isArr && !isPlainProto && value instanceof Error) {
        const masked = maskDirectSpecialObject(value, keyRules, inherited, options);
        if (masked !== undefined) {
          assignToTarget(target, masked, setRootResult);
          continue;
        }

        let ownEntries: [string, unknown][];
        try {
          ownEntries = getOwnEnumerableDataEntries(value);
        } catch (err) {
          handleNodeInspectionError(err, target, setRootResult, options);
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

        assignToTarget(target, sanitizedError, setRootResult);

        activeAncestors ??= new WeakSet();
        activeAncestors.add(value);
        stack.push({ kind: 'exit', ref: value });

        let hasErrorsProp = false;
        for (let i = ownEntries.length - 1; i >= 0; i -= 1) {
          const entry = ownEntries[i];
          if (!entry) {
            continue;
          }
          const [propKey, propValue] = entry;
          if (propKey === 'name' || propKey === 'message' || propKey === 'stack') {
            continue;
          }
          if (propKey === 'errors') {
            hasErrorsProp = true;
          }
          stack.push({
            kind: 'process',
            value: propValue,
            key: propKey,
            inherited: NO_INHERITED,
            depth: depth + 1,
            target: { kind: 'object', target: sanitizedError, key: propKey },
          });
        }

        if (!hasErrorsProp) {
          const errorsDescriptor = Object.getOwnPropertyDescriptor(value, 'errors');
          if (errorsDescriptor && 'value' in errorsDescriptor) {
            stack.push({
              kind: 'process',
              value: errorsDescriptor.value,
              key: 'errors',
              inherited: NO_INHERITED,
              depth: depth + 1,
              target: { kind: 'object', target: sanitizedError, key: 'errors' },
            });
          }
        }

        const causeDescriptor = Object.getOwnPropertyDescriptor(value, 'cause');
        if (causeDescriptor && 'value' in causeDescriptor) {
          stack.push({
            kind: 'process',
            value: causeDescriptor.value,
            key: 'cause',
            inherited: NO_INHERITED,
            depth: depth + 1,
            target: { kind: 'object', target: sanitizedError, key: 'cause' },
          });
        }

        continue;
      }

      const nextInherited = nextInheritedContext(inherited, keyRules);

      // Arrays (enforces maxArrayLength, avoids giant sparse array OOM, skips frames for primitives)
      if (isArr) {
        let keys: string[];
        try {
          keys = Object.keys(value);
        } catch (err) {
          handleNodeInspectionError(err, target, setRootResult, options);
          continue;
        }

        const maxLen = options.limits.maxArrayLength;
        const isTruncated = value.length > maxLen;
        const cappedLength = Math.min(value.length, maxLen);
        const clonedArray = new Array<unknown>(cappedLength);
        if (isTruncated) {
          clonedArray[cappedLength] = genericReplacement;
        }

        assignToTarget(target, clonedArray, setRootResult);

        let containerIndices: number[] | undefined;
        let containerKeys: string[] | undefined;
        let containerValues: unknown[] | undefined;
        let extraNamedCount = 0;
        let inspectionFailed = false;

        for (let i = 0; i < keys.length; i += 1) {
          const propKey = keys[i];
          if (propKey === undefined) {
            continue;
          }
          let desc: PropertyDescriptor | undefined;
          try {
            desc = Object.getOwnPropertyDescriptor(value, propKey);
          } catch (err) {
            handleNodeInspectionError(err, target, setRootResult, options);
            inspectionFailed = true;
            break;
          }
          if (!desc || !('value' in desc) || !desc.enumerable) {
            continue;
          }

          const propValue: unknown = desc.value;
          const numericIndex = parseNonNegativeArrayIndex(propKey);
          const isArrayIndex = numericIndex !== -1;

          if (isArrayIndex) {
            if (numericIndex >= maxLen) {
              continue;
            }
          } else {
            extraNamedCount += 1;
            if (extraNamedCount > maxLen) {
              continue;
            }
          }

          if (propValue === null || typeof propValue !== 'object') {
            visitedNodes += 1;
            const maskedItem =
              visitedNodes > maxNodes
                ? genericReplacement
                : maskLeafValue(
                    propValue,
                    isArrayIndex ? EMPTY_KEY_RULES : resolveKeyRules(propKey, options),
                    nextInherited,
                    options,
                  );
            if (isArrayIndex) {
              clonedArray[numericIndex] = maskedItem;
            } else {
              setSafePlainProperty(
                clonedArray as unknown as Record<string, unknown>,
                propKey,
                maskedItem,
              );
            }
          } else {
            containerIndices ??= [];
            containerKeys ??= [];
            containerValues ??= [];
            containerIndices.push(isArrayIndex ? numericIndex : -1);
            containerKeys.push(propKey);
            containerValues.push(propValue);
          }
        }

        if (inspectionFailed) {
          continue;
        }

        if (containerValues !== undefined && containerValues.length > 0 && containerIndices && containerKeys) {
          activeAncestors ??= new WeakSet();
          activeAncestors.add(value);
          stack.push({ kind: 'exit', ref: value });

          for (let i = containerValues.length - 1; i >= 0; i -= 1) {
            const idx = containerIndices[i] ?? -1;
            const propKey = containerKeys[i] ?? '';
            const isIndex = idx !== -1;
            stack.push({
              kind: 'process',
              value: containerValues[i],
              key: isIndex ? undefined : propKey,
              inherited: nextInherited,
              depth: depth + 1,
              target: isIndex
                ? { kind: 'array', target: clonedArray, index: idx }
                : {
                    kind: 'object',
                    target: clonedArray as unknown as Record<string, unknown>,
                    key: propKey,
                  },
            });
          }
        }

        continue;
      }

      // Map
      if (!isPlainProto && value instanceof Map) {
        const remainingBudget = Math.max(0, maxNodes - visitedNodes);
        const mapEntries: [unknown, unknown][] = [];
        let exceededBudget = false;
        try {
          for (const entry of Map.prototype.entries.call(value) as Iterable<[unknown, unknown]>) {
            if (mapEntries.length >= remainingBudget) {
              exceededBudget = true;
              break;
            }
            mapEntries.push(entry);
          }
        } catch (err) {
          handleNodeInspectionError(err, target, setRootResult, options);
          continue;
        }

        if (exceededBudget) {
          assignToTarget(target, genericReplacement, setRootResult);
          continue;
        }

        const clonedMap = new Map<unknown, unknown>();
        assignToTarget(target, clonedMap, setRootResult);

        if (mapEntries.length > 0) {
          activeAncestors ??= new WeakSet();
          activeAncestors.add(value);
          stack.push({ kind: 'exit', ref: value });

          for (let i = mapEntries.length - 1; i >= 0; i -= 1) {
            const entry = mapEntries[i];
            if (!entry) {
              continue;
            }
            const [mapKey, mapVal] = entry;
            const slot: MapEntrySlot = { key: undefined, value: undefined };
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
              target: { kind: 'map-value', slot },
            });
            stack.push({
              kind: 'process',
              value: mapKey,
              key: undefined,
              inherited: NO_INHERITED,
              depth: depth + 1,
              target: { kind: 'map-key', slot },
            });
          }
        }

        continue;
      }

      // Set
      if (!isPlainProto && value instanceof Set) {
        const remainingBudget = Math.max(0, maxNodes - visitedNodes);
        const items: unknown[] = [];
        let exceededBudget = false;
        try {
          for (const item of Set.prototype.values.call(value) as Iterable<unknown>) {
            if (items.length >= remainingBudget) {
              exceededBudget = true;
              break;
            }
            items.push(item);
          }
        } catch (err) {
          handleNodeInspectionError(err, target, setRootResult, options);
          continue;
        }

        if (exceededBudget) {
          assignToTarget(target, genericReplacement, setRootResult);
          continue;
        }

        const clonedSet = new Set<unknown>();
        assignToTarget(target, clonedSet, setRootResult);

        if (items.length > 0) {
          activeAncestors ??= new WeakSet();
          activeAncestors.add(value);
          stack.push({ kind: 'exit', ref: value });

          for (let i = items.length - 1; i >= 0; i -= 1) {
            stack.push({
              kind: 'process',
              value: items[i],
              key: undefined,
              inherited: nextInherited,
              depth: depth + 1,
              target: { kind: 'set', target: clonedSet },
            });
          }
        }

        continue;
      }

      // Plain objects and objects with custom prototypes (own enumerable data properties only)
      let keys: string[];
      try {
        keys = Object.keys(value);
        const remainingBudget = Math.max(0, maxNodes - visitedNodes);
        if (keys.length > remainingBudget && countEnumerableDataKeys(value, keys) > remainingBudget) {
          assignToTarget(target, genericReplacement, setRootResult);
          continue;
        }
      } catch (err) {
        handleNodeInspectionError(err, target, setRootResult, options);
        continue;
      }

      const clonedObject: Record<string, unknown> = {};
      assignToTarget(target, clonedObject, setRootResult);

      if (keys.length === 0) {
        continue;
      }

      let containerKeys: string[] | undefined;
      let containerValues: unknown[] | undefined;
      let inspectionFailed = false;

      for (let i = 0; i < keys.length; i += 1) {
        const propKey = keys[i];
        if (propKey === undefined) {
          continue;
        }
        let desc: PropertyDescriptor | undefined;
        try {
          desc = Object.getOwnPropertyDescriptor(value, propKey);
        } catch (err) {
          handleNodeInspectionError(err, target, setRootResult, options);
          inspectionFailed = true;
          break;
        }
        if (!desc || !('value' in desc) || !desc.enumerable) {
          continue;
        }

        const propValue: unknown = desc.value;
        if (propValue === null || typeof propValue !== 'object') {
          visitedNodes += 1;
          const maskedProp =
            visitedNodes > maxNodes
              ? genericReplacement
              : maskLeafValue(
                  propValue,
                  resolveKeyRules(propKey, options),
                  nextInherited,
                  options,
                );
          setSafePlainProperty(clonedObject, propKey, maskedProp);
        } else {
          containerKeys ??= [];
          containerValues ??= [];
          containerKeys.push(propKey);
          containerValues.push(propValue);
        }
      }

      if (inspectionFailed) {
        continue;
      }

      if (containerKeys !== undefined && containerValues !== undefined && containerKeys.length > 0) {
        activeAncestors ??= new WeakSet();
        activeAncestors.add(value);
        stack.push({ kind: 'exit', ref: value });

        for (let i = containerKeys.length - 1; i >= 0; i -= 1) {
          const propKey = containerKeys[i] ?? '';
          stack.push({
            kind: 'process',
            value: containerValues[i],
            key: propKey,
            inherited: nextInherited,
            depth: depth + 1,
            target: { kind: 'object', target: clonedObject, key: propKey },
          });
        }
      }
    }

    return rootResult;
  } catch (error) {
    if (error instanceof MaskoraError) {
      throw error;
    }
    const sanitized = new MaskoraError('Maskora failed to safely sanitize the provided value.');
    reportMaskoraFailure(options, sanitized);
    throw sanitized;
  }
}
