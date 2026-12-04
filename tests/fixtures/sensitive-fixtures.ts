/**
 * Shared synthetic (entirely fake) sensitive-data fixtures for Maskora Phase 10 tests.
 * Never store real passwords, API keys, PII, payment cards, or tokens in test fixtures.
 */

export const FAKE_CREDENTIALS = {
  password: 'TestOnlyPassword#991',
  passwd: 'TestOnlyPasswd#992',
  pwd: 'TestOnlyPwd#993',
  email: 'qa.engineer@example.test',
  phone: '+1-555-019-4821',
  barePhone: '9876543210',
  creditCardFormatted: '4111-1111-1111-1111',
  creditCardPlain: '4111111111111111',
  cvv: '734',
  jwt: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ0ZXN0X3VzZXJfMSIsInJvbGUiOiJxYSJ9.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
  stripeKey: 'sk_example_51TestOnlySecretKey99887766',
  githubToken: 'ghp_TestOnlyGitHubToken1234567890ab',
  awsKey: 'AKIAIOSFODNN7EXAMPLE',
  slackToken: 'xoxb-1234567890-1234567890123-TestOnly',
  googleApiKey: 'AIzaSyTestOnlyExampleKey1234567890',
  bearerAuth: 'Bearer TestOnlyBearerTokenValue12345',
  mongoUri: 'mongodb://appuser:TestMongoPass123@db.example.test:27017/appdb?authSource=admin',
  postgresUri: 'postgresql://pguser:TestPgPass456@pg.example.test:5432/orders?api_key=TestKey99',
} as const;

export const FAKE_NON_SENSITIVE = {
  tokenCount: 12,
  passwordEnabled: true,
  emailNotificationsEnabled: false,
  hasPassword: true,
  passwordStrength: 'strong',
  CookieConsent: 'accepted',
  releaseVersion: 'v2.14.0-rc.1',
  ordinaryMessage: 'The API key validation feature is enabled and healthy.',
} as const;
