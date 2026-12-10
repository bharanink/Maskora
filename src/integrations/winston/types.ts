import { type MaskoraOptions } from '../../core/config';
import { type MaskoraInstance } from '../../core/mask';

export interface WinstonLogEntry {
  readonly level: string;
  readonly message: string;
  readonly [key: string]: unknown;
}

export interface WinstonLeveledLogMethod {
  (message: string, ...meta: unknown[]): unknown;
  (infoObject: object): unknown;
}

export interface WinstonLogMethod {
  (level: string, message: string, ...meta: unknown[]): unknown;
  (entry: WinstonLogEntry): unknown;
}

export interface WinstonLikeLogger {
  readonly level?: string;
  readonly error: WinstonLeveledLogMethod;
  readonly warn: WinstonLeveledLogMethod;
  readonly info: WinstonLeveledLogMethod;
  readonly http?: WinstonLeveledLogMethod;
  readonly verbose?: WinstonLeveledLogMethod;
  readonly debug: WinstonLeveledLogMethod;
  readonly silly?: WinstonLeveledLogMethod;
  readonly log: WinstonLogMethod;
  readonly child?: (options: object) => WinstonLikeLogger;
}

export type MaskoraWinstonOptions = MaskoraOptions & {
  readonly maskora?: MaskoraInstance;
};

export interface WinstonFormatInfo {
  level: string;
  message: unknown;
  [key: string]: unknown;
  [key: symbol]: unknown;
}

export type WinstonFormatInput = WinstonFormatInfo | Error;

export interface MaskoraWinstonFormat {
  readonly options: Readonly<Record<string, never>>;
  transform(info: WinstonFormatInput, opts?: unknown): WinstonFormatInfo;
}

export interface MaskoraWinstonLeveledLogMethod {
  (infoObject: object): MaskoraWinstonLogger;
  (message: unknown, ...meta: unknown[]): MaskoraWinstonLogger;
}

export interface MaskoraWinstonLogMethod {
  (level: string, message: string, ...meta: unknown[]): MaskoraWinstonLogger;
  (entry: WinstonLogEntry): MaskoraWinstonLogger;
  (levelOrEntry: unknown, ...rest: unknown[]): MaskoraWinstonLogger;
}

export interface MaskoraWinstonLogger {
  readonly level?: string;
  readonly error: MaskoraWinstonLeveledLogMethod;
  readonly warn: MaskoraWinstonLeveledLogMethod;
  readonly info: MaskoraWinstonLeveledLogMethod;
  readonly http?: MaskoraWinstonLeveledLogMethod;
  readonly verbose?: MaskoraWinstonLeveledLogMethod;
  readonly debug: MaskoraWinstonLeveledLogMethod;
  readonly silly?: MaskoraWinstonLeveledLogMethod;
  readonly log: MaskoraWinstonLogMethod;
  readonly child: (defaultMeta: Record<string, unknown>) => MaskoraWinstonLogger;
}
