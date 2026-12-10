import { type MaskoraOptions } from '../../core/config';
import { type MaskoraInstance } from '../../core/mask';

export interface PinoLogMethod {
  (obj: object, msg?: string, ...args: unknown[]): void;
  (msg: string, ...args: unknown[]): void;
}

export interface PinoLikeLogger {
  readonly level?: string;
  readonly trace: PinoLogMethod;
  readonly debug: PinoLogMethod;
  readonly info: PinoLogMethod;
  readonly warn: PinoLogMethod;
  readonly error: PinoLogMethod;
  readonly fatal: PinoLogMethod;
  readonly silent?: PinoLogMethod;
  readonly bindings?: () => Record<string, unknown>;
  readonly child?: (bindings: Record<string, unknown>) => PinoLikeLogger;
}

export type MaskoraPinoOptions = MaskoraOptions & {
  readonly maskora?: MaskoraInstance;
};

export type PinoLogMethodHook = (
  this: unknown,
  inputArgs: unknown[],
  method: (...args: unknown[]) => void,
  level: number,
) => void;

export type PinoBindingsFormatter = (bindings: Record<string, unknown>) => Record<string, unknown>;

export interface PinoFormattersConfig {
  readonly bindings?: PinoBindingsFormatter;
  readonly level?: (label: string, number: number) => Record<string, unknown>;
  readonly log?: (obj: Record<string, unknown>) => Record<string, unknown>;
  readonly [key: string]: unknown;
}

export interface PinoHooksConfig {
  readonly logMethod?: PinoLogMethodHook;
  readonly [key: string]: unknown;
}

export type PinoOnChildHook = (child: PinoLikeLogger) => void;

export interface PinoOptionsInput {
  readonly level?: string;
  readonly name?: string;
  readonly hooks?: PinoHooksConfig;
  readonly formatters?: PinoFormattersConfig;
  readonly onChild?: PinoOnChildHook;
  readonly [key: string]: unknown;
}

export interface MaskoraPinoLoggerOptions {
  readonly hooks: {
    readonly logMethod: PinoLogMethodHook;
    readonly [key: string]: unknown;
  };
  readonly formatters: {
    readonly bindings: PinoBindingsFormatter;
    readonly [key: string]: unknown;
  };
  readonly onChild: PinoOnChildHook;
  readonly [key: string]: unknown;
}

export interface MaskoraPinoLogMethod {
  (msg: string, ...args: unknown[]): void;
  (obj: unknown, msg?: string, ...args: unknown[]): void;
}

export interface MaskoraPinoLogger {
  readonly level?: string;
  readonly trace: MaskoraPinoLogMethod;
  readonly debug: MaskoraPinoLogMethod;
  readonly info: MaskoraPinoLogMethod;
  readonly warn: MaskoraPinoLogMethod;
  readonly error: MaskoraPinoLogMethod;
  readonly fatal: MaskoraPinoLogMethod;
  readonly silent?: MaskoraPinoLogMethod;
  readonly child: (
    bindings: Record<string, unknown>,
    options?: Record<string, unknown>,
  ) => MaskoraPinoLogger;
}
