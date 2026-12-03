---
title: Google Search Console & Privacy Analytics Guide
description: Maintainer instructions to verify ownership of the Maskora documentation site in Google Search Console, submit sitemap.xml, monitor crawl health, and keep the site privacy-friendly.
head:
  - - meta
    - name: robots
      content: noindex, follow
---

# Google Search Console Setup & Privacy Policy

This operational guide explains how maintainers can connect the deployed Maskora documentation site (`https://bharanink.github.io/Maskora/`) to **Google Search Console** after GitHub Pages is live.

> **Current Status:** Google Search Console has **not** yet been configured or verified for this repository. Complete these steps only after merging to `main` and confirming GitHub Pages deployment succeeds.

---

## 1. Prerequisites

1. Merge the documentation website branch to `main`.
2. Ensure GitHub Pages is enabled in repository **Settings -> Pages -> Source: GitHub Actions**.
3. Confirm the deployed site loads cleanly at `https://bharanink.github.io/Maskora/` and that `https://bharanink.github.io/Maskora/sitemap.xml` and `https://bharanink.github.io/Maskora/robots.txt` return HTTP `200 OK`.

---

## 2. Add and Verify Property in Google Search Console

> Never commit, share, or store account passwords in the repository. Verification uses Google Search Console directly under the maintainer's own Google account.

1. Open [Google Search Console](https://search.google.com/search-console) and choose **Add property**.
2. Select **URL prefix** (required for `*.github.io/<repo>/` project sites) and enter:
   `https://bharanink.github.io/Maskora/`
3. Verify ownership using one of Google's supported methods:
   - **HTML file verification (recommended for VitePress static public assets):** Download the verification HTML file provided by Search Console, place it inside `docs/.vitepress/public/`, commit and deploy to `main`, then click **Verify**.
   - **HTML meta tag verification:** Add `<meta name="google-site-verification" content="..." />` in `docs/.vitepress/config.ts` under `head`, deploy to `main`, and click **Verify**.

---

## 3. Submit the XML Sitemap

1. In Search Console, open **Indexing -> Sitemaps** for `https://bharanink.github.io/Maskora/`.
2. Under **Add a new sitemap**, enter `sitemap.xml` (resolving to `https://bharanink.github.io/Maskora/sitemap.xml`).
3. Click **Submit** and verify the status later transitions to **Success** with discovered URLs matching your public docs pages.

> Having a valid sitemap helps search engines discover URLs cleanly, but does **not** guarantee immediate indexing or ranking.

---

## 4. Inspect URLs, Coverage & Crawl Health

- **URL Inspection:** Paste key landing pages (`/Maskora/`, `/Maskora/getting-started`, `/Maskora/api-reference`, `/Maskora/integrations/pino`, `/Maskora/integrations/express`) into the top Search Console bar to verify Googlebot rendering, canonical resolution, and mobile usability, and click **Request Indexing** when needed.
- **Page Indexing Report:** Review **Indexing -> Pages** periodically for `404` links, redirect loops, or accidental `noindex` tags (note: internal/dev pages such as `seo-keyword-map` and `search-console-setup` intentionally carry `noindex, follow`).
- **Search Performance:** Monitor **Search results** for real developer queries, impressions, clicks, and CTR after Google begins indexing pages.

---

## 5. Analytics & Visitor Privacy Policy

By default, Maskora's documentation website runs with:

- **Zero analytics scripts**
- **Zero cookies or local tracking identifiers**
- **Zero third-party ad or telemetry beacons**

### Optional Future Analytics Guidance

If maintainers later consider adding lightweight traffic insights:

1. Require explicit maintainer approval before enabling any script.
2. Prefer **privacy-conscious, cookie-free analytics** (such as Plausible, Umami, or Cloudflare Web Analytics) over cookie-based behavioral trackers.
3. Document clearly in the website privacy notice what aggregate request metadata is collected (never collect form inputs, user tokens, or IP PII).
