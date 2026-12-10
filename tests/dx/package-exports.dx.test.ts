import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

interface PackageJsonShape {
  readonly name: string;
  readonly version: string;
  readonly license?: string;
  readonly publishConfig?: { readonly access?: string };
  readonly repository?: { readonly url?: string };
  readonly homepage?: string;
  readonly bugs?: { readonly url?: string };
  readonly dependencies?: Record<string, string>;
  readonly files: readonly string[];
  readonly exports: Record<
    string,
    | string
    | {
        readonly import: { readonly types: string; readonly default: string };
        readonly require: { readonly types: string; readonly default: string };
      }
  >;
}

const rootDir = resolve(__dirname, '..', '..');
const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8')) as PackageJsonShape;

describe('DX: Package metadata, exports, ESM and CommonJS compatibility', () => {
  it('defines accurate package metadata, zero runtime dependencies, and scoped shipped files', () => {
    expect(pkg.name).toBe('maskora');
    expect(pkg.license).toBe('MIT');
    expect(pkg.publishConfig?.access).toBe('public');
    expect(pkg.dependencies).toBeUndefined();
    expect(pkg.repository?.url).toBe('git+https://github.com/bharanink/Maskora.git');
    expect(pkg.homepage).toBe('https://bharanink.github.io/Maskora/');
    expect(pkg.bugs?.url).toBe('https://github.com/bharanink/Maskora/issues');

    expect(pkg.files).toEqual(
      expect.arrayContaining(['dist', 'README.md', 'LICENSE', 'SECURITY.md', 'CHANGELOG.md']),
    );
    expect(pkg.files).not.toContain('src');
    expect(pkg.files).not.toContain('tests');
    expect(pkg.files).not.toContain('benchmarks');
    expect(pkg.files).not.toContain('examples');
    expect(pkg.files).not.toContain('docs');
    expect(existsSync(resolve(rootDir, '.github/workflows/publish-npm.yml'))).toBe(true);
    expect(existsSync(resolve(rootDir, 'docs/release-process.md'))).toBe(true);
    expect(existsSync(resolve(rootDir, 'docs/release-recovery.md'))).toBe(true);

    const distFiles = readdirSync(resolve(rootDir, 'dist'));
    expect(distFiles.some((file) => file.endsWith('.map'))).toBe(false);
  });

  it('ships valid ESM, CJS, and declaration files for every package subpath', async () => {
    const subpaths = [
      '.',
      './pino',
      './winston',
      './console',
      './express',
      './fastify',
      './nestjs',
    ];
    const cjsRequire = createRequire(import.meta.url);

    for (const subpath of subpaths) {
      const entry = pkg.exports[subpath];
      expect(entry).toBeDefined();
      if (!entry || typeof entry === 'string') {
        throw new Error(`Expected object export for ${subpath}`);
      }

      const esmPath = resolve(rootDir, entry.import.default);
      const esmTypesPath = resolve(rootDir, entry.import.types);
      const cjsPath = resolve(rootDir, entry.require.default);
      const cjsTypesPath = resolve(rootDir, entry.require.types);

      expect(existsSync(esmPath)).toBe(true);
      expect(existsSync(esmTypesPath)).toBe(true);
      expect(existsSync(cjsPath)).toBe(true);
      expect(existsSync(cjsTypesPath)).toBe(true);

      const esmMod = (await import(pathToFileURL(esmPath).href)) as Record<string, unknown>;
      expect(Object.keys(esmMod).length).toBeGreaterThan(0);

      try {
        const cjsMod = cjsRequire(cjsPath) as Record<string, unknown>;
        expect(Object.keys(cjsMod).length).toBeGreaterThan(0);
      } catch (err) {
        // @nestjs/common@12+ ships ESM-only, which Node < 22 cannot require() synchronously
        const code = (err as { code?: unknown }).code;
        if (subpath === './nestjs' && code === 'ERR_REQUIRE_ESM') {
          continue;
        }
        throw err;
      }
    }

    // Verify root ESM and CJS functional parity
    const rootExport = pkg.exports['.'];
    if (!rootExport || typeof rootExport === 'string') {
      throw new Error('Root export missing');
    }

    const rootEsm = (await import(
      pathToFileURL(resolve(rootDir, rootExport.import.default)).href
    )) as {
      mask: (v: unknown) => unknown;
      createMaskora: () => { diagnostics: () => { version: string } };
    };
    const rootCjs = cjsRequire(resolve(rootDir, rootExport.require.default)) as {
      mask: (v: unknown) => unknown;
      createMaskora: () => { diagnostics: () => { version: string } };
    };

    expect(rootEsm.mask({ password: 'abc' })).toEqual({ password: '********' });
    expect(rootCjs.mask({ password: 'abc' })).toEqual({ password: '********' });
    expect(rootEsm.createMaskora().diagnostics().version).toBe(pkg.version);
    expect(rootCjs.createMaskora().diagnostics().version).toBe(pkg.version);
  }, 15_000);
});
