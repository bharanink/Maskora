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
  readonly child?: (bindings: Record<string, unknown>) => PinoLikeLogger;
}

export interface MaskoraPinoOptions {
  readonly maskora?: MaskoraInstance;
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
