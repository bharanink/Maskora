import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type HeadConfig } from 'vitepress';

const SITE_ORIGIN = 'https://bharanink.github.io';
const SITE_BASE_PATH = '/Maskora';
const CANONICAL_BASE_URL = `${SITE_ORIGIN}${SITE_BASE_PATH}`;
const GITHUB_REPO_URL = 'https://github.com/bharanink/Maskora';
const BUY_ME_A_COFFEE_URL = 'https://buymeacoffee.com/bharanink';
const OG_IMAGE_URL = `${CANONICAL_BASE_URL}/og-image.png`;
const OG_IMAGE_ALT =
  'Maskora — Protect Sensitive Data. Simplify Development. Zero-dependency Node.js and TypeScript data masking library.';

const NOINDEX_PAGES = new Set(['seo-keyword-map.md', 'search-console-setup.md']);

function toCanonicalUrl(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/');
  if (normalized === 'index.md') {
    return `${CANONICAL_BASE_URL}/`;
  }
  if (normalized.endsWith('/index.md')) {
    const dir = normalized.slice(0, -'/index.md'.length);
    return `${CANONICAL_BASE_URL}/${dir}/`;
  }
  return `${CANONICAL_BASE_URL}/${normalized.replace(/\.md$/, '')}`;
}

function buildBreadcrumbs(relativePath: string, pageTitle: string): Record<string, unknown> {
  const cleanTitle = pageTitle.replace(/\s*\|\s*Maskora$/, '');
  const items: {
    '@type': string;
    position: number;
    name: string;
    item: string;
  }[] = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Maskora',
      item: `${CANONICAL_BASE_URL}/`,
    },
  ];

  const normalized = relativePath.replace(/\\/g, '/');
  if (normalized.startsWith('integrations/')) {
    items.push({
      '@type': 'ListItem',
      position: 2,
      name: 'Integrations',
      item: `${CANONICAL_BASE_URL}/integrations/pino`,
    });
    items.push({
      '@type': 'ListItem',
      position: 3,
      name: cleanTitle,
      item: toCanonicalUrl(normalized),
    });
  } else if (normalized.startsWith('security/')) {
    items.push({
      '@type': 'ListItem',
      position: 2,
      name: 'Security',
      item: `${CANONICAL_BASE_URL}/security`,
    });
    items.push({
      '@type': 'ListItem',
      position: 3,
      name: cleanTitle,
      item: toCanonicalUrl(normalized),
    });
  } else if (normalized.startsWith('performance/')) {
    items.push({
      '@type': 'ListItem',
      position: 2,
      name: 'Performance',
      item: `${CANONICAL_BASE_URL}/performance`,
    });
    items.push({
      '@type': 'ListItem',
      position: 3,
      name: cleanTitle,
      item: toCanonicalUrl(normalized),
    });
  } else {
    items.push({
      '@type': 'ListItem',
      position: 2,
      name: cleanTitle,
      item: toCanonicalUrl(normalized),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items,
  };
}

export default defineConfig({
  base: `${SITE_BASE_PATH}/`,
  lang: 'en-US',
  title: 'Maskora',
  titleTemplate: ':title | Maskora',
  description:
    'Protect Sensitive Data. Simplify Development. A zero-dependency Node.js and TypeScript library for sensitive data masking and redaction.',
  cleanUrls: true,
  lastUpdated: true,
  appearance: 'dark',

  vite: {
    publicDir: resolve(dirname(fileURLToPath(import.meta.url)), 'public'),
  },

  head: [
    ['meta', { name: 'theme-color', content: '#0f766e' }],
    ['link', { rel: 'icon', href: `${SITE_BASE_PATH}/favicon.ico`, sizes: 'any' }],
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${SITE_BASE_PATH}/logo.svg` }],
    ['meta', { property: 'og:site_name', content: 'Maskora' }],
    ['meta', { property: 'og:locale', content: 'en_US' }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
  ],

  sitemap: {
    hostname: `${CANONICAL_BASE_URL}/`,
    lastmodDateOnly: false,
    transformItems(items) {
      return items.filter((item) => {
        const cleanUrl = item.url.replace(/^\/+|\/+$/g, '');
        return (
          cleanUrl !== 'seo-keyword-map' &&
          cleanUrl !== 'search-console-setup' &&
          cleanUrl !== '404'
        );
      });
    },
  },

  transformHead(context) {
    const { pageData, title, description } = context;
    if (pageData.isNotFound) {
      return [];
    }

    const relativePath = pageData.relativePath.replace(/\\/g, '/');
    const canonicalUrl = toCanonicalUrl(relativePath);
    const resolvedTitle = title || 'Maskora';
    const resolvedDescription =
      description ||
      'Protect Sensitive Data. Simplify Development. Zero-dependency Node.js and TypeScript data masking library.';
    const isHome = relativePath === 'index.md';
    const isNoindex = NOINDEX_PAGES.has(relativePath);

    const headTags: HeadConfig[] = [
      ['link', { rel: 'canonical', href: canonicalUrl }],
      ['meta', { property: 'og:type', content: isHome ? 'website' : 'article' }],
      ['meta', { property: 'og:title', content: resolvedTitle }],
      ['meta', { property: 'og:description', content: resolvedDescription }],
      ['meta', { property: 'og:url', content: canonicalUrl }],
      ['meta', { property: 'og:image', content: OG_IMAGE_URL }],
      ['meta', { property: 'og:image:width', content: '1200' }],
      ['meta', { property: 'og:image:height', content: '630' }],
      ['meta', { property: 'og:image:alt', content: OG_IMAGE_ALT }],
      ['meta', { name: 'twitter:title', content: resolvedTitle }],
      ['meta', { name: 'twitter:description', content: resolvedDescription }],
      ['meta', { name: 'twitter:image', content: OG_IMAGE_URL }],
      ['meta', { name: 'twitter:image:alt', content: OG_IMAGE_ALT }],
    ];

    if (!isNoindex) {
      if (isHome) {
        const homeSchemas = [
          {
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: 'Maskora',
            url: `${CANONICAL_BASE_URL}/`,
            description: resolvedDescription,
            inLanguage: 'en-US',
          },
          {
            '@context': 'https://schema.org',
            '@type': 'SoftwareApplication',
            name: 'Maskora',
            applicationCategory: 'DeveloperApplication',
            operatingSystem: 'Node.js >= 18.0.0',
            softwareVersion: '0.1.1',
            description: resolvedDescription,
            url: `${CANONICAL_BASE_URL}/`,
            codeRepository: GITHUB_REPO_URL,
            license: `${GITHUB_REPO_URL}/blob/main/LICENSE`,
            programmingLanguage: ['TypeScript', 'JavaScript'],
          },
        ];
        headTags.push(['script', { type: 'application/ld+json' }, JSON.stringify(homeSchemas)]);
      } else {
        const pageSchemas = [
          buildBreadcrumbs(relativePath, resolvedTitle),
          {
            '@context': 'https://schema.org',
            '@type': 'TechArticle',
            headline: resolvedTitle.replace(/\s*\|\s*Maskora$/, ''),
            description: resolvedDescription,
            url: canonicalUrl,
            inLanguage: 'en-US',
            isPartOf: {
              '@type': 'WebSite',
              name: 'Maskora',
              url: `${CANONICAL_BASE_URL}/`,
            },
            author: {
              '@type': 'Organization',
              name: 'Maskora',
              url: GITHUB_REPO_URL,
            },
          },
        ];
        headTags.push(['script', { type: 'application/ld+json' }, JSON.stringify(pageSchemas)]);
      }
    }

    return headTags;
  },

  themeConfig: {
    logo: { src: '/logo.svg', alt: 'Maskora logo' },
    siteTitle: 'Maskora',

    nav: [
      { text: 'Home', link: '/' },
      { text: 'Guide', link: '/getting-started' },
      { text: 'API Reference', link: '/api-reference' },
      {
        text: 'Integrations',
        items: [
          { text: 'Pino', link: '/integrations/pino' },
          { text: 'Winston', link: '/integrations/winston' },
          { text: 'Node.js Console', link: '/integrations/console' },
          { text: 'Express', link: '/integrations/express' },
          { text: 'Fastify', link: '/integrations/fastify' },
          { text: 'NestJS', link: '/integrations/nestjs' },
        ],
      },
      { text: 'Security', link: '/security' },
      { text: 'GitHub', link: GITHUB_REPO_URL },
      { text: 'Buy Me a Coffee', link: BUY_ME_A_COFFEE_URL },
    ],

    sidebar: [
      {
        text: 'Getting Started',
        items: [
          { text: 'Introduction', link: '/getting-started' },
          { text: 'Installation', link: '/installation' },
          { text: 'Runnable Examples', link: '/examples' },
        ],
      },
      {
        text: 'Core Concepts',
        items: [
          { text: 'Detection', link: '/detection' },
          { text: 'Masking Strategies', link: '/masking-strategies' },
          { text: 'Configuration', link: '/configuration' },
          { text: 'API Reference', link: '/api-reference' },
          { text: 'TypeScript Guide', link: '/typescript' },
        ],
      },
      {
        text: 'Integrations',
        items: [
          { text: 'Pino', link: '/integrations/pino' },
          { text: 'Winston', link: '/integrations/winston' },
          { text: 'Console', link: '/integrations/console' },
          { text: 'Express', link: '/integrations/express' },
          { text: 'Fastify', link: '/integrations/fastify' },
          { text: 'NestJS', link: '/integrations/nestjs' },
        ],
      },
      {
        text: 'Advanced',
        items: [
          { text: 'Security', link: '/security' },
          { text: 'Threat Model', link: '/security/threat-model' },
          { text: 'Security Guidelines', link: '/security/security-guidelines' },
          { text: 'Performance', link: '/performance' },
          { text: 'Detailed Benchmarks', link: '/performance/benchmarks' },
          { text: 'Optimization Guide', link: '/performance/optimization-guide' },
          { text: 'Performance Limitations', link: '/performance/performance-limitations' },
          { text: 'Testing', link: '/testing' },
        ],
      },
      {
        text: 'Help',
        items: [
          { text: 'FAQ', link: '/faq' },
          { text: 'Troubleshooting', link: '/troubleshooting' },
          { text: 'Contributing', link: '/contributing' },
          { text: 'Developer Guide', link: '/developer-guide' },
          { text: 'Release Process', link: '/release-process' },
          { text: 'Release Recovery', link: '/release-recovery' },
          { text: 'Buy Me a Coffee', link: BUY_ME_A_COFFEE_URL },
        ],
      },
    ],

    search: {
      provider: 'local',
    },

    socialLinks: [
      { icon: 'github', link: GITHUB_REPO_URL },
      {
        icon: {
          svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 3h11v2H5V3Zm13 5h1a3 3 0 0 1 0 6h-1v1a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8h15Zm0 4h1a1 1 0 1 0 0-2h-1v2ZM5 10v5a3 3 0 0 0 3 3h5a3 3 0 0 0 3-3v-5H5Z"/></svg>',
        },
        link: BUY_ME_A_COFFEE_URL,
        ariaLabel: 'Buy Me a Coffee',
      },
    ],

    editLink: {
      pattern: `${GITHUB_REPO_URL}/edit/main/docs/:path`,
      text: 'Edit this page on GitHub',
    },

    footer: {
      message: `Protect Sensitive Data. Simplify Development. Released under the MIT License. · <a href="${BUY_ME_A_COFFEE_URL}" target="_blank" rel="noopener noreferrer">Buy Me a Coffee</a>`,
      copyright: 'Maskora Open Source Contributors',
    },
  },
});
