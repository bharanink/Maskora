import console from 'node:console';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const docsRoot = resolve(workspaceRoot, 'docs');
const distRoot = resolve(docsRoot, '.vitepress', 'dist');
const CANONICAL_PREFIX = 'https://bharanink.github.io/Maskora/';
const NOINDEX_HTML = new Set(['seo-keyword-map.html', 'search-console-setup.html', '404.html']);

function walkFiles(dir, ext, ignoreDirs = new Set()) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    if (ignoreDirs.has(entry)) {
      continue;
    }
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...walkFiles(full, ext, ignoreDirs));
    } else if (entry.endsWith(ext)) {
      results.push(full);
    }
  }
  return results.sort();
}

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exitCode = 1;
}

if (!existsSync(distRoot)) {
  throw new Error('docs/.vitepress/dist does not exist. Run `npm run docs:build` first.');
}

// 1. Validate required static public assets
for (const asset of ['logo.svg', 'favicon.ico', 'og-image.png', 'robots.txt', 'sitemap.xml']) {
  const assetPath = join(distRoot, asset);
  if (!existsSync(assetPath)) {
    fail(`Missing built public asset: ${asset}`);
  }
}

// 2. Validate robots.txt
const robotsTxt = readFileSync(join(distRoot, 'robots.txt'), 'utf8');
if (!robotsTxt.includes('User-agent: *') || !robotsTxt.includes('Allow: /')) {
  fail('robots.txt must allow crawling public documentation routes.');
}
if (!robotsTxt.includes(`Sitemap: ${CANONICAL_PREFIX}sitemap.xml`)) {
  fail(`robots.txt must reference ${CANONICAL_PREFIX}sitemap.xml`);
}

// 3. Validate sitemap.xml
const sitemapXml = readFileSync(join(distRoot, 'sitemap.xml'), 'utf8');
if (!sitemapXml.includes('<urlset') || !sitemapXml.includes('</urlset>')) {
  fail('sitemap.xml does not contain a valid <urlset> root element.');
}
const locMatches = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (locMatches.length === 0) {
  fail('sitemap.xml contains zero <loc> entries.');
}
const seenLocs = new Set();
for (const url of locMatches) {
  if (!url.startsWith(CANONICAL_PREFIX)) {
    fail(`Sitemap URL has unexpected base path: ${url}`);
  }
  if (
    url.includes('seo-keyword-map') ||
    url.includes('search-console-setup') ||
    url.endsWith('/404')
  ) {
    fail(`Sitemap must exclude noindex/404 page: ${url}`);
  }
  if (seenLocs.has(url)) {
    fail(`Duplicate sitemap URL detected: ${url}`);
  }
  seenLocs.add(url);
}

// 4. Validate built HTML SEO metadata, canonicals, JSON-LD, and accessibility attributes
const htmlFiles = walkFiles(distRoot, '.html');
const seenTitles = new Map();
const seenDescriptions = new Map();

for (const htmlFile of htmlFiles) {
  const rel = relative(distRoot, htmlFile).replace(/\\/g, '/');
  const html = readFileSync(htmlFile, 'utf8');

  if (!html.includes('lang="en-US"')) {
    fail(`${rel}: missing lang="en-US" attribute.`);
  }
  if (!html.includes('name="viewport"')) {
    fail(`${rel}: missing viewport meta tag.`);
  }

  if (NOINDEX_HTML.has(rel)) {
    if (rel !== '404.html' && !html.includes('content="noindex, follow"')) {
      fail(`${rel}: expected noindex, follow directive on internal maintainer doc.`);
    }
    continue;
  }

  if (html.includes('content="noindex')) {
    fail(`${rel}: unexpected noindex directive on public page.`);
  }

  const titleMatch = /<title>([^<]+)<\/title>/.exec(html);
  const title = titleMatch?.[1]?.trim() ?? '';
  if (!title) {
    fail(`${rel}: missing <title> tag.`);
  } else if (seenTitles.has(title)) {
    fail(`${rel}: duplicate <title> "${title}" also found in ${seenTitles.get(title)}.`);
  } else {
    seenTitles.set(title, rel);
  }

  const descMatch = /<meta name="description" content="([^"]*)"/.exec(html);
  const description = descMatch?.[1]?.trim() ?? '';
  if (!description || description.length < 40) {
    fail(`${rel}: missing or too short meta description.`);
  } else if (seenDescriptions.has(description)) {
    fail(`${rel}: duplicate meta description also found in ${seenDescriptions.get(description)}.`);
  } else {
    seenDescriptions.set(description, rel);
  }

  const canonicalMatch = /<link rel="canonical" href="([^"]+)"/.exec(html);
  const canonicalUrl = canonicalMatch?.[1] ?? '';
  if (!canonicalUrl.startsWith(CANONICAL_PREFIX)) {
    fail(`${rel}: missing or invalid canonical URL (${canonicalUrl}).`);
  }
  if (!seenLocs.has(canonicalUrl)) {
    fail(`${rel}: canonical URL ${canonicalUrl} missing from sitemap.xml.`);
  }

  for (const requiredMeta of [
    'property="og:title"',
    'property="og:description"',
    'property="og:url"',
    'property="og:image"',
    'name="twitter:card"',
    'name="twitter:image"',
  ]) {
    if (!html.includes(requiredMeta)) {
      fail(`${rel}: missing ${requiredMeta}`);
    }
  }

  const ldMatch = /<script type="application\/ld\+json">([^<]+)<\/script>/.exec(html);
  if (!ldMatch) {
    fail(`${rel}: missing JSON-LD structured data script.`);
  } else {
    try {
      const parsed = JSON.parse(ldMatch[1]);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        fail(`${rel}: JSON-LD must be a non-empty schema array.`);
      }
      const rawJson = ldMatch[1];
      if (rawJson.includes('aggregateRating') || rawJson.includes('"reviewCount"')) {
        fail(`${rel}: JSON-LD must not contain fabricated ratings or reviews.`);
      }
    } catch (error) {
      fail(`${rel}: invalid JSON-LD (${error instanceof Error ? error.message : String(error)}).`);
    }
  }

  const h1Matches = html.match(/<h1[\s>]/g) ?? [];
  if (h1Matches.length !== 1) {
    fail(`${rel}: expected exactly 1 <h1>, found ${h1Matches.length}.`);
  }
}

// 5. Validate internal Markdown relative links across all workspace Markdown files
const mdFiles = walkFiles(
  workspaceRoot,
  '.md',
  new Set(['node_modules', '.git', 'dist', 'coverage', 'cache']),
);
let linkCount = 0;

for (const mdFile of mdFiles) {
  const lines = readFileSync(mdFile, 'utf8').split(/\r?\n/);
  let inFence = false;
  const re = /\[[^\]]*\]\(([^)]+)\)/g;

  for (const line of lines) {
    if (line.trimStart().startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      continue;
    }
    let m;
    while ((m = re.exec(line)) !== null) {
      const target = m[1].trim().split(' ')[0];
      if (
        !target ||
        target.startsWith('http://') ||
        target.startsWith('https://') ||
        target.startsWith('mailto:') ||
        target.startsWith('#')
      ) {
        continue;
      }
      const cleanPath = target.split('#')[0];
      if (!cleanPath) {
        continue;
      }
      linkCount += 1;
      const resolved = cleanPath.startsWith('/')
        ? resolve(
            docsRoot,
            cleanPath.slice(1).endsWith('.md') ? cleanPath.slice(1) : `${cleanPath.slice(1)}.md`,
          )
        : resolve(dirname(mdFile), cleanPath);
      if (!existsSync(resolved) && !existsSync(resolve(dirname(mdFile), cleanPath))) {
        fail(`Broken markdown link in ${relative(workspaceRoot, mdFile)}: ${target}`);
      }
    }
  }
}

if (process.exitCode !== 1) {
  console.info(
    `SEO & Docs Check PASSED: ${seenLocs.size} sitemap URLs, ${htmlFiles.length} built HTML pages, ${linkCount} relative links verified across ${mdFiles.length} Markdown files.`,
  );
}
