import { type MaskoraOptions } from '../../core/config';
import { type MaskoraInstance } from '../../core/mask';

export interface ConsoleDirOptions {
  readonly showHidden?: boolean;
  readonly depth?: number | null;
  readonly colors?: boolean;
}

export interface ConsoleLike {
  readonly log: (...data: unknown[]) => void;
  readonly info: (...data: unknown[]) => void;
  readonly warn: (...data: unknown[]) => void;
  readonly error: (...data: unknown[]) => void;
  readonly debug: (...data: unknown[]) => void;
  readonly trace?: (...data: unknown[]) => void;
  readonly dir?: (item?: unknown, options?: ConsoleDirOptions) => void;
}

export type MaskoraConsoleOptions = MaskoraOptions & {
  readonly maskora?: MaskoraInstance;
  readonly target?: ConsoleLike;
};

export type SafeConsoleOptions = MaskoraConsoleOptions;
export type SafeConsole = MaskoraConsole;

export interface MaskoraConsole {
  readonly log: (...data: unknown[]) => void;
  readonly info: (...data: unknown[]) => void;
  readonly warn: (...data: unknown[]) => void;
  readonly error: (...data: unknown[]) => void;
  readonly debug: (...data: unknown[]) => void;
  readonly trace: (...data: unknown[]) => void;
  readonly dir: (item?: unknown, options?: ConsoleDirOptions) => void;
}
