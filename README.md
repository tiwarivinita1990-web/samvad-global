# Samvad Global (संवाद ग्लोबल)

**Automated Bilingual Hindi + English National, International & Community News & Deep-Explainer Platform**

Live GitHub Pages URL: `https://tiwarivinita1990-web.github.io/samvad-global/`

## Architecture Overview

- **Editorial Design (`src/assets/`)**: Zero-framework Vanilla HTML/CSS/JS broadsheet using a crisp archival paper palette (`#FAF9F6` / `#FFFFFF` / `#111827` ink / `#991B1B` crimson / `#1E3A5F` navy slate), Newsreader + Inter + Noto Sans/Serif Devanagari typography, bespoke SVG editorial plates, instant `[हिंदी | EN]` switcher, client-side bilingual search (`⌘K`), and localStorage bookmarks drawer.
- **Mirrored Bilingual Static Site Generator (`scripts/build-site.mjs`)**:
  - `/` — Global Bilingual Broadsheet Frontpage
  - `/en/` & `/hi/` — Dedicated English and Pure Hindi Frontpages
  - `/en/news/<slug>/` & `/hi/news/<slug>/` — Mirrored bilingual explainers with 5-point Citizen & Market Impact, 4-step Timeline, primary source links, `hreflang="en|hi|x-default"`, and JSON-LD (`NewsArticle` + `BreadcrumbList`)
  - `/category/{national,world,economy,tech,community}/` (plus `/en/category/...` & `/hi/category/...`)
  - `/automation-roadmap/` — Interactive telemetry of active RSS feeds, queued backlog, publish audit log, Google News/Discover SEO checks, and AdSense guardrails
  - `/about/`, `/editorial-policy/`, `/privacy/`, `/contact/`
  - `/rss.xml`, `/hi/rss.xml`, `/sitemap.xml`, `/news-sitemap.xml`
- **Automated Multi-Source Ingestion & Drip Publisher (`scripts/auto-publish.mjs`)**:
  - Parses public RSS/Atom feeds (`PIB`, `RBI`, `BBC World`, `Mint`, `Business Standard`, `Google News India EN & HI`) via Node 22 built-in `fetch` + zero-dependency XML parser (`--fetch-rss`)
  - Falls back cleanly to curated bilingual explainers in `data/backlog.json` when offline/rate-limited
  - Enforces SHA-256 `sourceHash` & slug deduplication plus a strict **2–3 post per run drip cap** to prevent Google Scaled Content Abuse.
- **CI/CD Automation (`.github/workflows/`)**:
  - `deploy.yml`: Builds `dist/` and deploys to GitHub Pages on pushes to `main`.
  - `auto-news.yml`: Scheduled twice daily (`30 1,13 * * *` UTC = 7:00 AM & 7:00 PM IST) + manual `workflow_dispatch`.

## Commands

```bash
npm run check         # Syntax-check all Node.js scripts
npm run build         # Build complete static site into dist/
npm run dev           # Serve dist/ locally on http://127.0.0.1:4176/
npm run publish:dry   # Preview next automated drip publish without modifying files
npm run publish:rss   # Fetch live RSS feeds and drip-publish up to 2 explainers
```
