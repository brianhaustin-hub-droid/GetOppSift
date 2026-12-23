# OppSift Google Search Console Cleanup Guide

Cloudflare is the only hosting platform. Canonical domain is `https://getoppsift.com`. `https://www.getoppsift.com` redirects with 301 to the canonical domain. Old Render and any Vercel preview URLs must not be presented as canonical.

## 1. Property setup

1. Sign in to Google Search Console with the owner account for OppSift.
2. Add and verify the property for the canonical domain `https://getoppsift.com` (Domain property is preferred; URL-prefix property for `https://getoppsift.com/` is acceptable).
3. If a property exists for `https://www.getoppsift.com`, keep it but mark `https://getoppsift.com` as canonical via redirects (already implemented in `worker.ts`).
4. Do not verify or submit properties for `oppsift.onrender.com` or any `*.vercel.app` host as OppSift properties; those hosts should only be removed from the index.

## 2. Sitemap

- Live sitemap: `https://getoppsift.com/sitemap.xml` (HTTP 200, valid urlset).
- Robots file: `https://getoppsift.com/robots.txt` references the absolute sitemap URL.
- In Search Console, submit only `https://getoppsift.com/sitemap.xml`. Do not submit any other sitemap URL and do not submit Render/Vercel sitemaps.

## 3. Robots directives

Current `robots.txt`:

```
User-agent: *
Allow: /
Disallow: /admin/
Disallow: /company/
Disallow: /contributor/
Sitemap: https://getoppsift.com/sitemap.xml
```

- Do not change these directives without a code review; they keep admin, company and contributor areas out of the index.
- If old Render/Vercel URLs must be de-indexed, add a temporary `noindex` only on those hosts (not on the Cloudflare site).

## 4. Identify stale URLs

Use Search Console → Indexing → Pages and the URL Inspection tool to find:

- Old indexed URLs that show stale OppSift text (government tenders, grants, RFPs, workspace tiers) that is not in the current repository or live site. That text came from the previous app on `getoppsift.com`.
- Old Render links: any `https://oppsift.onrender.com/*` URL in the index.
- Obsolete Vercel preview URLs: any `https://oppsift-*.vercel.app/*` or `https://getoppsift-*.vercel.app/*` URL in the index.
- Incorrect or obsolete preview URLs: any `https://oppsift-staging.brianm-haustin.workers.dev/*` or `https://oppsift.brianm-haustin.workers.dev/*` URL that was indexed.
- Duplicate host variants: `http://getoppsift.com/*` and `https://www.getoppsift.com/*` entries that should canonicalise to `https://getoppsift.com/*`.

## 5. Removal actions (manual, in Search Console)

1. For each stale URL, use URL Inspection → Request indexing after confirming the live page no longer serves the stale text, or use Removals → Temporary removals for urgent cases.
2. Use Removals → Outdated content for pages where Google still shows old snippets.
3. For old Render links and obsolete Vercel preview URLs, use Removals → Temporary removals, then ensure those hosts return 410/404 or are removed. Render should be decommissioned (runbook section 7); Vercel integration should be disconnected.
4. Do not remove valid indexed OppSift pages on `https://getoppsift.com`.
5. Do not submit fake sitemap URLs.

## 6. Canonical-domain consistency checks

- Every internal link and redirect must use `https://getoppsift.com` as the canonical host.
- `https://www.getoppsift.com/*` returns 301 to `https://getoppsift.com/*` (verified).
- `https://getoppsift.com` is the Supabase Auth Site URL.
- Confirm no production traffic or auth callback depends on Render or Vercel URLs.

## 7. Verification

After cleanup, confirm in Search Console:

- Sitemap `https://getoppsift.com/sitemap.xml` shows Success with no errors.
- Coverage shows `https://getoppsift.com/*` URLs as canonical.
- No `oppsift.onrender.com` or `*.vercel.app` URLs remain indexed for OppSift.
- Stale tender/grant/RFP text no longer appears in search snippets.

## 8. Account access note

Google Search Console account access is not available to this agent. The owner must perform the steps above manually. This document provides the complete manual procedure.
