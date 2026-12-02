import { describe, expect, it } from 'vitest';
import { createMaskora, mask, maskText } from '../../src/index';

describe('API keys, PEM private keys, and database connection string detection', () => {
  it('detects recognizable synthetic API key and cloud/webhook token formats', () => {
    const syntheticKeys = {
      stripe: 'sk_example_1234567890abcd',
      github: 'ghp_ExampleSyntheticToken123456',
      githubPat: 'github_pat_ExampleSynthetic1234567890',
      aws: 'AKIAEXAMPLE123456789',
      slack: 'xoxb-1234567890-example-token',
      google: 'AIzaSyExampleSyntheticKey12345678',
      webhook: 'whsec_example_synthetic_12345',
    };

    expect(mask(syntheticKeys)).toEqual({
      stripe: '[REDACTED]',
      github: '[REDACTED]',
      githubPat: '[REDACTED]',
      aws: '[REDACTED]',
      slack: '[REDACTED]',
      google: '[REDACTED]',
      webhook: '[REDACTED]',
    });
  });

  it('masks PEM private-key blocks while preserving public keys and certificates', () => {
    const privatePem = [
      'Prefix text',
      '-----BEGIN RSA PRIVATE KEY-----',
      'MIIEowIBAAKCAQEAexampleSyntheticKeyBodyLine1',
      'exampleSyntheticKeyBodyLine2==',
      '-----END RSA PRIVATE KEY-----',
      'Suffix text',
    ].join('\n');

    expect(maskText(privatePem)).toBe('Prefix text\n[REDACTED]\nSuffix text');

    const truncatedPrivatePem = '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhki';
    expect(maskText(truncatedPrivatePem)).toBe('[REDACTED]');

    const publicPem = [
      '-----BEGIN PUBLIC KEY-----',
      'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A',
      '-----END PUBLIC KEY-----',
    ].join('\n');
    expect(maskText(publicPem)).toBe(publicPem);
  });

  it('masks passwords in supported database connection strings and preserves structure', () => {
    expect(mask('mongodb://admin:secret123@localhost:27017/shop')).toBe(
      'mongodb://admin:[REDACTED]@localhost:27017/shop',
    );
    expect(mask('postgresql://user:p%40ssword123@localhost:5432/store?sslmode=require')).toBe(
      'postgresql://user:[REDACTED]@localhost:5432/store?sslmode=require',
    );
    expect(mask('mysql://root:root123@localhost:3306/database')).toBe(
      'mysql://root:[REDACTED]@localhost:3306/database',
    );
    expect(mask('mongodb+srv://app:pass@cluster.example.net/db?password=p1')).toBe(
      'mongodb+srv://app:[REDACTED]@cluster.example.net/db?password=********',
    );
  });

  it('ignores passwordless, malformed, or non-database URI schemes safely', () => {
    expect(mask('mongodb://localhost:27017/shop')).toBe('mongodb://localhost:27017/shop');
    expect(mask('mongodb://admin:@localhost:27017/shop')).toBe(
      'mongodb://admin:@localhost:27017/shop',
    );
    expect(mask('customproto://user:label@host/path')).toBe('customproto://user:label@host/path');
  });

  it('prevents false positives on ordinary prose and respects detector toggles', () => {
    expect(maskText('The API key detection feature is enabled.')).toBe(
      'The API key detection feature is enabled.',
    );
    expect(maskText('sk_short')).toBe('sk_short');

    const disabledDb = createMaskora({ detectors: { connectionString: false } });
    expect(disabledDb.mask('mongodb://admin:secret123@localhost:27017/shop')).toBe(
      'mongodb://admin:secret123@localhost:27017/shop',
    );
  });
});
