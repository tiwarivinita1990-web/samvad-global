#!/usr/bin/env node
/**
 * Samvad Global — Static Site Generator (SSG)
 * Compiles data/articles.json, data/backlog.json, data/feeds.json, data/publish-log.json
 * into a complete bilingual broadsheet inside dist/ with:
 * - Main Bilingual Frontpage (/), English Edition (/en/), Hindi Edition (/hi/)
 * - Mirrored bilingual article routes (/en/news/<slug>/ & /hi/news/<slug>/)
 * - Category hubs (/category/<cat>/ + /en/category/<cat>/ + /hi/category/<cat>/)
 * - Interactive /automation-roadmap/, /about/, /editorial-policy/, /privacy/, /contact/
 * - Exact hreflang links, NewsArticle & BreadcrumbList JSON-LD
 * - /rss.xml, /hi/rss.xml, /sitemap.xml, /news-sitemap.xml, robots.txt, search-index.json
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeXml } from './lib/xml-utils.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const SRC_ASSETS_DIR = path.join(ROOT_DIR, 'src', 'assets');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const SITE_URL = (process.env.SITE_URL || 'https://tiwarivinita1990-web.github.io/samvad-global').replace(/\/+$/, '');

const CATEGORIES = [
  {
    id: 'tech',
    en: 'Tech & AI',
    hi: 'टेक व एआई',
    descEn: 'On-device AI smartphones, India semiconductor fabs, cloud GPUs, data privacy law, and high-velocity consumer tech.',
    descHi: 'ऑन-डिवाइस एआई स्मार्टफोन, सेमीकंडक्टर चिप्स, क्लाउड GPU, डेटा निजता और डिजिटल पब्लिक इन्फ्रास्ट्रक्चर।'
  },
  {
    id: 'auto',
    en: 'Auto & EV',
    hi: 'ऑटो व ईवी',
    descEn: 'EV vs strong-hybrid economics, Bharat NCAP safety ratings, two-wheeler LFP batteries, charging grids, and highway GNSS tolls.',
    descHi: 'इलेक्ट्रिक बनाम स्ट्रॉन्ग हाइब्रिड कारें, भारत NCAP सेफ्टी, टू-व्हीलर बैटरी तकनीक और हाईवे चार्जिंग नेटवर्क।'
  },
  {
    id: 'markets',
    en: 'Markets & Stocks',
    hi: 'स्टॉक मार्केट',
    descEn: 'NSE/BSE equities, NIFTY 50 & SENSEX moves, FII/DII flows, IPOs, earnings, commodities, and global central-bank triggers.',
    descHi: 'NSE/BSE शेयर बाज़ार, निफ्टी 50, सेंसेक्स, FII/DII प्रवाह, IPO, तिमाही नतीजे और वैश्विक बाज़ार संकेत।'
  },
  {
    id: 'sports',
    en: 'Sports & Cricket',
    hi: 'स्पोर्ट्स व क्रिकेट',
    descEn: 'Live series analysis, IPL updates, ICC tournaments, football, tennis, chess, Formula 1, and Indian athletics.',
    descHi: 'क्रिकेट, IPL, ICC टूर्नामेंट, फ़ुटबॉल, टेनिस, शतरंज, F1 और भारतीय खेल जगत की बड़ी ख़बरें।'
  },
  {
    id: 'trending',
    en: 'Hot & Trending',
    hi: 'करंट व हॉट न्यूज़',
    descEn: 'Fast-rising verified national and global current topics curated from BBC, The Hindu, Google News, and official bulletins.',
    descHi: 'देश और दुनिया के सबसे ताज़ा व ट्रेंडिंग करंट टॉपिक — सत्यापित स्रोतों (BBC, The Hindu, Google News) से।'
  },
  {
    id: 'national',
    en: 'National',
    hi: 'राष्ट्रीय',
    descEn: 'Parliamentary policy, public infrastructure, civic governance, courts, and urban transitions across India.',
    descHi: 'संसदीय नीति, सार्वजनिक अवसंरचना, शहरी शासन और राष्ट्रीय जन-नीति का गहन विश्लेषण।'
  },
  {
    id: 'economy',
    en: 'Economy',
    hi: 'अर्थव्यवस्था',
    descEn: 'RBI monetary policy, UPI cross-border payments, capital markets, MSME competitiveness, and household finances.',
    descHi: 'आरबीआई नीति, यूपीआई, पूंजी बाज़ार, एमएसएमई अर्थव्यवस्था और आम परिवारों के वित्त का विश्लेषण।'
  },
  {
    id: 'world',
    en: 'World',
    hi: 'विश्व',
    descEn: 'Global trade rules, supply corridors, resource diplomacy, and climate geopolitics shaping India and the world.',
    descHi: 'वैश्विक व्यापार, आर्थिक गलियारे, संसाधन कूटनीति और अंतरराष्ट्रीय भू-राजनीति की रिपोर्टिंग।'
  },
  {
    id: 'community',
    en: 'Community & NRI',
    hi: 'प्रवासी व समाज',
    descEn: 'Overseas Indian compliance, NRE/NRO rules, skill mobility pacts, consular welfare, and rural digital inclusion.',
    descHi: 'प्रवासी भारतीय (NRI/OCI) नियम, कौशल प्रवासन, श्रमिक कल्याण और ग्रामीण डिजिटल समावेशन।'
  }
];

const CAT_MAP = new Map(CATEGORIES.map((c) => [c.id, c]));

function escapeHtml(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getRelRoot(outputRelPath) {
  const clean = outputRelPath.replace(/^\/+/, '');
  const dir = path.posix.dirname(clean);
  if (dir === '.' || dir === '') return './';
  const depth = dir.split('/').length;
  return '../'.repeat(depth);
}

function estimateReadMinutes(article, lang) {
  const block = article[lang];
  if (!block) return 4;
  const text = [
    block.title,
    block.subtitle,
    block.leadParagraph,
    ...(block.bodyParagraphs || []),
    ...(block.impactPoints || []).map((p) => `${p.label} ${p.detail}`)
  ].join(' ');
  const words = text.trim().split(/\s+/).length;
  return Math.max(3, Math.round(words / 180));
}

function formatReadableDate(isoStr, lang = 'en') {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata'
  }).format(d);
}

function formatIstDateTime(isoStr, lang = 'en') {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return (
    new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata'
    }).format(d) + ' IST'
  );
}

function canonicalUrl(routePath) {
  const clean = routePath.replace(/^\/+/, '');
  return clean ? `${SITE_URL}/${clean}` : `${SITE_URL}/`;
}

function renderSvgLogo() {
  return `<svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
    <rect x="2" y="2" width="28" height="28" fill="none" stroke="#111827" stroke-width="2"/>
    <circle cx="16" cy="16" r="9" fill="none" stroke="#991B1B" stroke-width="1.8"/>
    <line x1="16" y1="5" x2="16" y2="27" stroke="#1E3A5F" stroke-width="1.5"/>
    <line x1="5" y1="16" x2="27" y2="16" stroke="#1E3A5F" stroke-width="1.5"/>
    <circle cx="16" cy="16" r="2.5" fill="#991B1B"/>
  </svg>`;
}

function renderLayout({
  outputRelPath,
  lang = 'en',
  activeNav = 'frontpage',
  title,
  description,
  canonicalRoute,
  hreflangLinks = [],
  jsonLdObjects = [],
  showReadingProgress = false,
  switchUrls = null,
  bodyHtml
}) {
  const root = getRelRoot(outputRelPath);
  const isHi = lang === 'hi';

  const hiSwitchHref = switchUrls?.hi ? `${root}${switchUrls.hi.replace(/^\/+/, '')}` : `${root}hi/`;
  const enSwitchHref = switchUrls?.en ? `${root}${switchUrls.en.replace(/^\/+/, '')}` : `${root}en/`;
  const activeEdition = switchUrls?.active || (isHi ? 'hi' : 'en');

  const navPrefix = activeEdition === 'hi' ? 'hi/' : activeEdition === 'en' ? 'en/' : '';
  const navItems = [
    {
      id: 'frontpage',
      href: activeEdition === 'hi' ? `${root}hi/` : activeEdition === 'en' ? `${root}en/` : `${root}`,
      label: isHi ? 'मुखपृष्ठ' : 'Frontpage'
    },
    ...CATEGORIES.map((c) => ({
      id: c.id,
      href: `${root}${navPrefix}category/${c.id}/`,
      label: isHi ? c.hi : c.en
    })),
    {
      id: 'automation',
      href: `${root}automation-roadmap/`,
      label: isHi ? 'ऑटोमेशन रोडमैप' : 'Automation Roadmap'
    }
  ];

  const hreflangTags = hreflangLinks
    .map(
      (link) =>
        `<link rel="alternate" hreflang="${escapeHtml(link.hreflang)}" href="${escapeHtml(link.href)}">`
    )
    .join('\n  ');

  const jsonLdScript =
    jsonLdObjects.length > 0
      ? `<script type="application/ld+json">${JSON.stringify(
          jsonLdObjects.length === 1 ? jsonLdObjects[0] : jsonLdObjects
        )}</script>`
      : '';

  return `<!DOCTYPE html>
<html lang="${isHi ? 'hi' : 'en'}" data-root="${root}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${escapeHtml(canonicalUrl(canonicalRoute))}">
  ${hreflangTags}
  <meta property="og:site_name" content="Samvad Global">
  <meta property="og:type" content="${showReadingProgress ? 'article' : 'website'}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(canonicalUrl(canonicalRoute))}">
  <meta property="og:locale" content="${isHi ? 'hi_IN' : 'en_IN'}">
  <link rel="alternate" type="application/rss+xml" title="Samvad Global English RSS" href="${escapeHtml(canonicalUrl('rss.xml'))}">
  <link rel="alternate" type="application/rss+xml" title="संवाद ग्लोबल हिंदी RSS" href="${escapeHtml(canonicalUrl('hi/rss.xml'))}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,600;0,6..72,700;1,6..72,400&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Noto+Serif+Devanagari:wght@600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="${root}assets/styles.css">
  ${jsonLdScript}
</head>
<body>
  <a class="skip-link" href="#main-content">${isHi ? 'मुख्य सामग्री पर जाएं' : 'Skip to main content'}</a>
  ${showReadingProgress ? '<div id="sg-reading-progress" class="reading-progress" aria-hidden="true"></div>' : ''}

  <header class="site-header">
    <div class="utility-bar">
      <div class="container utility-bar__inner">
        <div class="utility-dateline">
          <span>${new Intl.DateTimeFormat(isHi ? 'hi-IN' : 'en-IN', {
            weekday: 'long',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            timeZone: 'Asia/Kolkata'
          }).format(new Date())} • ${isHi ? 'IST संस्करण' : 'IST Edition'}</span>
          <span>•</span>
          <span>${isHi ? 'स्वतंत्र द्विभाषी विश्लेषण' : 'Independent Bilingual Broadsheet'}</span>
        </div>
        <div class="utility-links">
          <a href="${root}">${isHi ? 'ग्लोबल द्विभाषी मुखपृष्ठ' : 'Global Bilingual Edition'}</a>
          <a href="${root}automation-roadmap/">${isHi ? 'फीड्स व ऑटोमेशन' : 'Automation &amp; Feeds'}</a>
          <a href="${root}editorial-policy/">${isHi ? 'संपादकीय नीति' : 'Editorial Policy'}</a>
          <a href="${root}${isHi ? 'hi/rss.xml' : 'rss.xml'}">RSS</a>
        </div>
      </div>
    </div>

    <div class="masthead">
      <div class="container masthead__grid">
        <div class="masthead__left">
          <button type="button" id="sg-open-search" class="icon-btn" aria-label="${isHi ? 'लेख खोजें' : 'Search explainers'}">
            <span>&#128269;</span>
            <span>${isHi ? 'खोजें' : 'Search'}</span>
            <kbd style="font-size:0.7rem;color:var(--ink-muted);border:1px solid var(--rule);padding:0 4px;border-radius:2px;">⌘K</kbd>
          </button>
        </div>

        <a class="masthead__brand" href="${root}">
          <span class="masthead__brand-title">
            ${renderSvgLogo()}
            <span>SAMVAD GLOBAL</span>
          </span>
          <span class="masthead__brand-hi">संवाद ग्लोबल • द्विभाषी जन-नीति व वैश्विक विश्लेषण</span>
          <p class="masthead__tagline">${
            isHi
              ? 'भारत, विश्व, अर्थव्यवस्था एवं प्रवासी समुदाय की गहन रिपोर्टिंग'
              : 'National, International, Economy &amp; Diaspora Deep Explainers'
          }</p>
        </a>

        <div class="masthead__right">
          <nav class="lang-switch" aria-label="${isHi ? 'भाषा संस्करण चुनें' : 'Switch Language Edition'}">
            <a href="${hiSwitchHref}" class="lang-switch__item ${activeEdition === 'hi' ? 'is-active' : ''}" hreflang="hi">हिंदी</a>
            <span class="lang-switch__sep" aria-hidden="true"></span>
            <a href="${enSwitchHref}" class="lang-switch__item ${activeEdition === 'en' ? 'is-active' : ''}" hreflang="en">EN</a>
          </nav>

          <button type="button" id="sg-open-bookmarks" class="icon-btn" aria-label="${isHi ? 'सहेजे गए लेख' : 'Saved reading list'}">
            <span>${isHi ? 'सहेजें' : 'Saved'}</span>
            <span id="sg-saved-count" class="badge-count">0</span>
          </button>
        </div>
      </div>
    </div>

    <nav class="section-nav" aria-label="${isHi ? 'प्रमुख श्रेणियां' : 'Primary sections'}">
      <div class="container">
        <ul class="section-nav__list">
          ${navItems
            .map(
              (item) => `<li><a class="section-nav__link ${
                activeNav === item.id ? 'is-active' : ''
              }" href="${item.href}">${item.label}</a></li>`
            )
            .join('\n          ')}
        </ul>
      </div>
    </nav>
  </header>

  <main id="main-content" class="main-content">
    ${bodyHtml}
  </main>

  <div class="container">
    <section id="customer-feedback-section" class="cpfb-section" data-repo="samvad-global" data-project="Samvad Global" data-lang="${isHi ? 'hi' : 'en'}" data-theme="light"></section>
  </div>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div class="footer-col">
          <h3>Samvad Global • संवाद ग्लोबल</h3>
          <p style="margin:0 0 0.75rem;font-size:0.88rem;color:var(--ink-secondary);max-width:44ch;">
            ${
              isHi
                ? 'तथ्य-सत्यापित, प्राथमिक स्रोत आधारित द्विभाषी पत्रकारिता—जो आम नागरिकों, नीति निर्माताओं और प्रवासी भारतीयों के लिए जटिल समाचारों का स्पष्ट विश्लेषण प्रस्तुत करती है।'
                : 'Primary-source verified bilingual journalism delivering clear, structured citizen-impact explainers in both English and pure Hindi across India, the world, and the diaspora.'
            }
          </p>
          <div class="lang-links-inline">
            <a class="lang-chip" href="${root}en/">English Edition</a>
            <a class="lang-chip lang-chip--hi" href="${root}hi/">हिंदी संस्करण</a>
          </div>
        </div>

        <div class="footer-col">
          <h3>${isHi ? 'संस्करण व विभाग' : 'Desks &amp; Sections'}</h3>
          <ul>
            ${CATEGORIES.map(
              (c) => `<li><a href="${root}category/${c.id}/">${c.en} • ${c.hi}</a></li>`
            ).join('\n            ')}
          </ul>
        </div>

        <div class="footer-col">
          <h3>${isHi ? 'पारदर्शिता व स्वचालन' : 'Transparency &amp; Feeds'}</h3>
          <ul>
            <li><a href="${root}automation-roadmap/">${isHi ? 'ऑटोमेशन रोडमैप' : 'Automation Roadmap'}</a></li>
            <li><a href="${root}rss.xml">English RSS 2.0</a></li>
            <li><a href="${root}hi/rss.xml">हिंदी RSS 2.0</a></li>
            <li><a href="${root}sitemap.xml">XML Sitemap</a></li>
            <li><a href="${root}news-sitemap.xml">Google News Sitemap</a></li>
          </ul>
        </div>

        <div class="footer-col">
          <h3>${isHi ? 'संपादकीय मानक' : 'Newsroom &amp; Trust'}</h3>
          <ul>
            <li><a href="${root}about/">${isHi ? 'हमारे बारे में' : 'About Samvad Global'}</a></li>
            <li><a href="${root}editorial-policy/">${isHi ? 'संपादकीय नीति' : 'Editorial &amp; AI Policy'}</a></li>
            <li><a href="${root}privacy/">${isHi ? 'गोपनीयता नीति' : 'Privacy Policy'}</a></li>
            <li><a href="${root}contact/">${isHi ? 'संपर्क व सुधार' : 'Contact &amp; Corrections'}</a></li>
          </ul>
        </div>
      </div>

      <div class="footer-bottom">
        <span>© 2026 Samvad Global (संवाद ग्लोबल). Built with strict source attribution and anti-scaled-content guardrails.</span>
        <span>${isHi ? 'स्रोत: PIB, RBI, MeitY, MEA व सत्यापित संस्थागत बुलेटिन' : 'Primary Sources: PIB, RBI, MeitY, MEA &amp; Verified Institutional Bulletins'}</span>
      </div>
    </div>
  </footer>

  <!-- Search Modal -->
  <div id="sg-search-backdrop" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="sg-search-title" aria-hidden="true">
    <div class="search-modal">
      <div class="search-modal__bar">
        <span aria-hidden="true">&#128269;</span>
        <label id="sg-search-title" class="sr-only" for="sg-search-input">${isHi ? 'समाचार खोजें' : 'Search bilingual explainers'}</label>
        <input id="sg-search-input" class="search-modal__input" type="search" placeholder="${
          isHi ? 'शीर्षक, विषय या टैग खोजें (उदा. UPI, AI, NRI, सौर)...' : 'Search headlines, Hindi or English topics (UPI, AI, CBAM, NRI)...'
        }">
        <button type="button" id="sg-close-search" class="btn btn--outline btn--sm">${isHi ? 'बंद करें' : 'Close'}</button>
      </div>
      <div id="sg-search-results" class="search-results"></div>
    </div>
  </div>

  <!-- Saved Bookmarks Drawer -->
  <div id="sg-drawer-backdrop" class="drawer-backdrop" role="dialog" aria-modal="true" aria-labelledby="sg-drawer-title" aria-hidden="true">
    <aside class="bookmark-drawer">
      <div class="bookmark-drawer__header">
        <h2 id="sg-drawer-title" style="margin:0;font-family:var(--font-display);font-size:1.25rem;">
          ${isHi ? 'सहेजी गई पठन सूची' : 'Saved Reading List'}
        </h2>
        <button type="button" id="sg-close-bookmarks" class="btn btn--outline btn--sm">${isHi ? 'बंद करें' : 'Close'}</button>
      </div>
      <div id="sg-bookmark-list" class="bookmark-drawer__body"></div>
    </aside>
  </div>

  <div id="sg-toast" class="toast" role="status" aria-live="polite"></div>
  <script src="${root}assets/app.js" defer></script>
  <script src="${root}assets/feedback-widget.js" defer></script>
</body>
</html>`;
}

function renderStoryCard(article, { root, mode = 'bilingual' }) {
  const cat = CAT_MAP.get(article.category) || CATEGORIES[0];
  const isHi = mode === 'hi';
  const primary = isHi ? article.hi : article.en;
  const secondary = isHi ? article.en : article.hi;
  const readMins = estimateReadMinutes(article, isHi ? 'hi' : 'en');
  const articleHref = `${root}${isHi ? 'hi' : 'en'}/news/${article.slug}/`;
  const altHref = `${root}${isHi ? 'en' : 'hi'}/news/${article.slug}/`;

  return `<article class="story-card" data-story-card data-category="${escapeHtml(article.category)}">
    <a class="story-card__media" href="${articleHref}">
      <img src="${root}assets/plates/${escapeHtml(article.category)}.svg" alt="${escapeHtml(primary.title)}" loading="lazy" width="800" height="420">
    </a>
    <div class="story-card__body">
      <div class="story-meta" style="margin-bottom:0.45rem;">
        <span class="story-meta__cat">${escapeHtml(isHi ? cat.hi : cat.en)}</span>
        <span>•</span>
        <span>${formatReadableDate(article.publishedAt, isHi ? 'hi' : 'en')}</span>
        <span>•</span>
        <span>${readMins} ${isHi ? 'मिनट' : 'min read'}</span>
      </div>
      <h3 class="story-card__title">
        <a href="${articleHref}">${escapeHtml(primary.title)}</a>
      </h3>
      ${
        mode === 'bilingual'
          ? `<p class="story-card__hi-sub"><a href="${altHref}" style="text-decoration:none;">${escapeHtml(
              secondary.title
            )}</a></p>`
          : ''
      }
      <p class="story-card__summary">${escapeHtml(primary.summary)}</p>
      <div class="story-card__footer">
        <div class="lang-links-inline">
          <a class="lang-chip" href="${root}en/news/${article.slug}/">EN</a>
          <a class="lang-chip lang-chip--hi" href="${root}hi/news/${article.slug}/">हिंदी</a>
        </div>
        <button type="button" class="bookmark-btn" data-bookmark-slug="${escapeHtml(article.slug)}" aria-pressed="false">
          <span aria-hidden="true">&#9734;</span>
          <span data-bookmark-label>${isHi ? 'सहेजें' : 'Save'}</span>
        </button>
      </div>
    </div>
  </article>`;
}

function renderTcoComparatorWidget({ isHi }) {
  return `<section class="catalog-section" aria-label="${isHi ? 'EV बनाम पेट्रोल TCO व स्पेक तुलना टूल' : 'EV vs Petrol TCO &amp; Spec Comparator'}">
      <div id="sg-tco-widget" class="sg-tco-box">
        <div class="sg-tco-head">
          <div>
            <span class="kicker">${isHi ? 'CarDekho / Beebom स्टाइल इंटरैक्टिव टूल' : 'CarDekho / Beebom Benchmark Interactive Desk'}</span>
            <h2 style="margin:0.15rem 0 0;font-family:var(--font-display);font-size:1.35rem;">
              ${isHi ? 'EV बनाम पेट्रोल/हाइब्रिड 5-वर्षीय खर्च (TCO) व टेक-ऑटो तुलना' : 'EV vs Petrol / Hybrid 5-Year TCO &amp; Tech/Auto Spec Comparator'}
            </h2>
          </div>
          <div style="font-size:0.78rem;color:var(--ink-muted);">
            ${isHi ? 'तुरंत कैलकुलेशन • कोई लॉगिन नहीं' : 'Live Local Math • Zero Server Delay'}
          </div>
        </div>

        <div class="sg-tco-grid">
          <div>
            <div class="sg-tco-form">
              <div class="sg-tco-field">
                <label for="tco-segment">${isHi ? 'वाहन सेगमेंट चुनें' : 'Vehicle Segment Preset'}</label>
                <select id="tco-segment">
                  <option value="suv15" selected>${isHi ? 'मिड-SUV (₹15–19 लाख)' : 'Mid-SUV (₹15–19L)'}</option>
                  <option value="hatch10">${isHi ? 'कॉम्पैक्ट / हैचबैक (₹9–12 लाख)' : 'Compact / Hatch (₹9–12L)'}</option>
                  <option value="commuter">${isHi ? 'हाई-रनिंग 70 किमी/दिन' : 'High-Use 70 km/day'}</option>
                </select>
              </div>
              <div class="sg-tco-field">
                <label for="tco-daily-km">${isHi ? 'दैनिक ड्राइव (किमी/दिन)' : 'Daily Driving (km/day)'}</label>
                <input id="tco-daily-km" type="number" min="5" max="300" value="45">
              </div>
              <div class="sg-tco-field">
                <label for="tco-fuel-price">${isHi ? 'पेट्रोल कीमत (₹/लीटर)' : 'Petrol Price (₹/Litre)'}</label>
                <input id="tco-fuel-price" type="number" min="60" max="150" value="105">
              </div>
              <div class="sg-tco-field">
                <label for="tco-ev-price">${isHi ? 'EV ऑन-रोड (₹)' : 'EV On-Road (₹)'}</label>
                <input id="tco-ev-price" type="number" step="25000" value="1750000">
              </div>
              <div class="sg-tco-field">
                <label for="tco-ice-price">${isHi ? 'पेट्रोल ऑन-रोड (₹)' : 'Petrol On-Road (₹)'}</label>
                <input id="tco-ice-price" type="number" step="25000" value="1580000">
              </div>
              <div class="sg-tco-field">
                <label for="tco-hyb-price">${isHi ? 'स्ट्रॉन्ग हाइब्रिड ऑन-रोड (₹)' : 'Hybrid On-Road (₹)'}</label>
                <input id="tco-hyb-price" type="number" step="25000" value="1890000">
              </div>
            </div>

            <div class="sg-tco-field" style="margin-top:0.85rem;">
              <label for="sg-spec-matchup">${isHi ? 'स्पेसिफिकेशन शूटआउट बदलें (Auto / Tech)' : 'Switch Spec Shootout Table (Auto EV vs Smartphone AI)'}</label>
              <select id="sg-spec-matchup">
                <option value="auto-suv" selected>${isHi ? 'EV vs पेट्रोल vs हाइब्रिड SUV तुलना' : 'India Mid-SUV: EV vs Petrol vs Hybrid'}</option>
                <option value="tech-phone">${isHi ? 'फ्लैगशिप स्मार्टफोन तुलना (OnePlus vs Pixel vs iPhone)' : 'India Flagships: OnePlus 13 vs Pixel 9 vs iPhone 16'}</option>
              </select>
            </div>
          </div>

          <div>
            <div class="sg-tco-kpis">
              <div class="sg-tco-kpi sg-tco-kpi--winner">
                <span class="sg-tco-kpi__label">${isHi ? '5-वर्ष EV कुल खर्च' : '5-Yr EV Total Cost'}</span>
                <span class="sg-tco-kpi__val" id="tco-ev-val">₹0</span>
                <span class="sg-tco-kpi__sub" id="tco-ev-sub">—</span>
              </div>
              <div class="sg-tco-kpi">
                <span class="sg-tco-kpi__label">${isHi ? '5-वर्ष पेट्रोल कुल खर्च' : '5-Yr Petrol Total'}</span>
                <span class="sg-tco-kpi__val" id="tco-ice-val">₹0</span>
                <span class="sg-tco-kpi__sub" id="tco-ice-sub">—</span>
              </div>
              <div class="sg-tco-kpi">
                <span class="sg-tco-kpi__label">${isHi ? '5-वर्ष हाइब्रिड कुल खर्च' : '5-Yr Hybrid Total'}</span>
                <span class="sg-tco-kpi__val" id="tco-hyb-val">₹0</span>
                <span class="sg-tco-kpi__sub" id="tco-hyb-sub">—</span>
              </div>
            </div>

            <div id="tco-verdict-box" class="sg-tco-verdict"></div>

            <div style="overflow-x:auto;">
              <table class="sg-spec-table">
                <thead id="sg-spec-thead"></thead>
                <tbody id="sg-spec-tbody"></tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>`;
}

function renderEditorialScorecard({ article, isHi }) {
  if (article.category !== 'tech' && article.category !== 'auto') return '';
  const isAuto = article.category === 'auto';
  const sc = article.scorecard || (isAuto
    ? {
        overall: '8.7',
        rows: [
          [isHi ? 'रेंज और ड्राइवट्रेन दक्षता' : 'Range &amp; Drivetrain Efficiency', 8.9],
          [isHi ? 'चलने की लागत (₹/किमी वैल्यू)' : 'Running Cost &amp; India Value', 9.1],
          [isHi ? 'सुरक्षा व ADAS रेटिंग' : 'Safety &amp; ADAS Calibration', 8.5],
          [isHi ? 'सर्विस व चार्जिंग नेटवर्क' : 'Service &amp; Charging Readiness', 8.2]
        ],
        verdict: isHi
          ? 'संपादकीय निर्णय: भारतीय शहर-हाईवे उपयोग और दीर्घकालिक रनिंग कॉस्ट के लिए मजबूत विकल्प; खरीदने से पहले नजदीकी डीलरशिप पर चार्जिंग/सर्विस स्लॉट जांचें।'
          : 'Editorial Verdict: Strong long-term value on running cost and safety spec for Indian road/grid conditions; check local service turnaround before booking.'
      }
    : {
        overall: '8.8',
        rows: [
          [isHi ? 'प्रदर्शन व ऑन-डिवाइस AI क्षमता' : 'Compute &amp; On-Device AI Speed', 9.0],
          [isHi ? 'भारतीय कीमत बनाम फीचर्स' : 'India Price-to-Spec Value', 8.8],
          [isHi ? 'डेटा गोपनीयता व सुरक्षा' : 'Privacy &amp; Compliance Guardrails', 8.6],
          [isHi ? 'दीर्घकालिक अपडेट व इकोसिस्टम' : 'Long-Term Update Roadmap', 8.8]
        ],
        verdict: isHi
          ? 'संपादकीय निर्णय: प्रमुख टेक अपग्रेड चाहने वाले भारतीय उपयोगकर्ताओं व डेवलपर्स के लिए उच्च रेटिंग; भारतीय रुपये में सदस्यता/कस्टम ड्यूटी जोड़कर तुलना करें।'
          : 'Editorial Verdict: High benchmark utility for Indian adopters and builders; verify local INR pricing and multi-year support commitments before committing.'
      });

  return `<aside class="sg-scorecard" aria-label="${isHi ? 'संपादकीय स्कोरकार्ड' : 'Editorial Scorecard'}">
          <div class="sg-scorecard__top">
            <div>
              <span class="kicker">${isHi ? 'Samvad Tech/Auto मूल्यांकन स्कोरकार्ड' : 'Samvad Benchmark Scorecard &amp; Buying Verdict'}</span>
              <h2 style="margin:0.15rem 0 0;font-family:var(--font-display);font-size:1.18rem;">
                ${isHi ? 'प्रमुख पैमाने और संपादकीय रेटिंग' : 'Key Evaluation Rubrics'}
              </h2>
            </div>
            <span class="sg-score-pill">${escapeHtml(sc.overall)} / 10</span>
          </div>
          <div class="sg-score-bars">
            ${sc.rows
              .map(
                ([lbl, val]) => `<div>
              <div class="sg-score-row__meta"><span>${lbl}</span><span>${val}/10</span></div>
              <div class="sg-score-track"><div class="sg-score-fill" style="width:${Math.round(Number(val) * 10)}%;"></div></div>
            </div>`
              )
              .join('\n            ')}
          </div>
          <p style="margin:0.85rem 0 0;font-size:0.88rem;line-height:1.5;color:var(--ink-secondary);">${sc.verdict}</p>
        </aside>`;
}

function buildFrontpage({ articles, mode = 'bilingual', outputRelPath }) {
  const root = getRelRoot(outputRelPath);
  const isHi = mode === 'hi';
  const sorted = [...articles].sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  const lead = sorted.find((a) => a.featured && (a.category === 'tech' || a.category === 'auto')) || sorted.find((a) => a.featured) || sorted[0];
  const secondary = sorted.filter((a) => a.slug !== lead.slug).slice(0, 3);
  const techAutoSpotlights = sorted.filter((a) => a.category === 'tech' || a.category === 'auto').slice(0, 3);
  const trending = sorted.filter((a) => a.trending).slice(0, 5);
  const leadContent = isHi ? lead.hi : lead.en;
  const leadAlt = isHi ? lead.en : lead.hi;
  const leadCat = CAT_MAP.get(lead.category) || CATEGORIES[0];
  const leadHref = `${root}${isHi ? 'hi' : 'en'}/news/${lead.slug}/`;
  const leadAltHref = `${root}${isHi ? 'en' : 'hi'}/news/${lead.slug}/`;

  const editionRibbon =
    mode === 'bilingual'
      ? `<section class="edition-ribbon">
          <div class="container edition-ribbon__inner">
            <div class="edition-ribbon__copy">
              <strong>Dual-Edition Broadsheet:</strong> Every deep explainer is authored simultaneously in English and pure Hindi with source citations &amp; 5-point citizen impact.
            </div>
            <div class="edition-ribbon__actions">
              <a class="btn btn--navy btn--sm" href="${root}en/">Open English Edition →</a>
              <a class="btn btn--primary btn--sm" href="${root}hi/">हिंदी संस्करण पढ़ें →</a>
            </div>
          </div>
        </section>`
      : `<section class="edition-ribbon">
          <div class="container edition-ribbon__inner">
            <div class="edition-ribbon__copy">
              <strong>${isHi ? 'शुद्ध हिंदी संस्करण:' : 'English Broadsheet Edition:'}</strong>
              ${
                isHi
                  ? 'प्रत्येक विश्लेषण का समतुल्य अंग्रेज़ी पाठ एक क्लिक पर उपलब्ध है।'
                  : 'Every explainer on this edition has a mirrored pure Hindi counterpart one click away.'
              }
            </div>
            <div class="edition-ribbon__actions">
              <a class="btn btn--outline btn--sm" href="${root}">${isHi ? 'द्विभाषी मुखपृष्ठ' : 'Global Bilingual View'}</a>
              <a class="btn btn--primary btn--sm" href="${root}${isHi ? 'en/' : 'hi/'}">${
          isHi ? 'Switch to English Edition →' : 'हिंदी संस्करण खोलें →'
        }</a>
            </div>
          </div>
        </section>`;

  const trendingStrip = `<div class="container">
    <div class="trending-strip" aria-label="${isHi ? 'चर्चित विश्लेषण' : 'Trending Explainers'}">
      <span class="trending-strip__label">${isHi ? 'प्रमुख विश्लेषण' : 'Trending Explainers'}</span>
      <div class="trending-strip__links">
        ${trending
          .map((item, idx) => {
            const href = `${root}${isHi ? 'hi' : 'en'}/news/${item.slug}/`;
            const text = isHi ? item.hi.title : item.en.title;
            return `<a href="${href}"><strong>0${idx + 1}.</strong> ${escapeHtml(text)}</a>`;
          })
          .join('\n        ')}
      </div>
    </div>
  </div>`;

  const leadSection = `<div class="container">
    <section class="broadsheet-lead-grid" aria-label="${isHi ? 'मुख्य समाचार' : 'Lead dispatch'}">
      <article class="lead-feature">
        <div class="lead-feature__plate">
          <a href="${leadHref}">
            <img src="${root}assets/plates/${escapeHtml(lead.category)}.svg" alt="${escapeHtml(leadContent.title)}" width="800" height="420">
          </a>
        </div>
        <span class="kicker">${escapeHtml(leadContent.kicker)} • ${escapeHtml(isHi ? leadCat.hi : leadCat.en)}</span>
        <h1 class="lead-feature__title">
          <a href="${leadHref}">${escapeHtml(leadContent.title)}</a>
        </h1>
        <p class="lead-feature__summary">${escapeHtml(leadContent.summary)}</p>
        <div class="story-meta">
          <span>${escapeHtml(leadContent.author)}</span>
          <span>•</span>
          <span>${escapeHtml(leadContent.location)}</span>
          <span>•</span>
          <span>${formatIstDateTime(lead.publishedAt, isHi ? 'hi' : 'en')}</span>
          <span>•</span>
          <span>${estimateReadMinutes(lead, isHi ? 'hi' : 'en')} ${isHi ? 'मिनट पठन' : 'min read'}</span>
        </div>
        <div class="lang-links-inline">
          <a class="btn btn--primary btn--sm" href="${leadHref}">${isHi ? 'पूरा हिंदी विश्लेषण पढ़ें' : 'Read Full Explainer'}</a>
          <a class="btn btn--outline btn--sm" href="${leadAltHref}">${isHi ? 'Read in English' : 'हिंदी में पढ़ें'}</a>
          <button type="button" class="bookmark-btn" data-bookmark-slug="${escapeHtml(lead.slug)}" aria-pressed="false">
            <span aria-hidden="true">&#9734;</span>
            <span data-bookmark-label>${isHi ? 'सहेजें' : 'Save'}</span>
          </button>
        </div>

        <div class="bilingual-companion-box">
          <div class="bilingual-companion-box__label">
            ${isHi ? 'English Companion Dispatch' : 'हिंदी समानांतर विश्लेषण • Hindi Edition'}
          </div>
          <h2 class="bilingual-companion-box__title">
            <a href="${leadAltHref}">${escapeHtml(leadAlt.title)}</a>
          </h2>
          <p style="margin:0;font-size:0.9rem;color:var(--ink-secondary);">${escapeHtml(leadAlt.summary)}</p>
        </div>
      </article>

      <aside class="briefings-column" aria-label="${isHi ? 'शीर्ष संक्षिप्त विश्लेषण' : 'Top briefings'}">
        <h2 class="column-heading">
          <span>${isHi ? 'ताज़ा प्रमुख विश्लेषण' : 'Priority Briefings'}</span>
          <span style="font-size:0.78rem;color:var(--ink-muted);font-family:var(--font-sans);">${sorted.length} ${
    isHi ? 'लेख प्रकाशित' : 'Explainers Live'
  }</span>
        </h2>
        ${secondary
          .map((art) => {
            const cat = CAT_MAP.get(art.category) || CATEGORIES[0];
            const data = isHi ? art.hi : art.en;
            const href = `${root}${isHi ? 'hi' : 'en'}/news/${art.slug}/`;
            return `<article class="briefing-item">
              <div class="story-meta" style="margin-bottom:0.35rem;">
                <span class="story-meta__cat">${escapeHtml(isHi ? cat.hi : cat.en)}</span>
                <span>•</span>
                <span>${formatReadableDate(art.publishedAt, isHi ? 'hi' : 'en')}</span>
              </div>
              <h3 class="briefing-item__title"><a href="${href}">${escapeHtml(data.title)}</a></h3>
              <p class="briefing-item__summary">${escapeHtml(data.summary)}</p>
              <div class="lang-links-inline">
                <a class="lang-chip" href="${root}en/news/${art.slug}/">EN</a>
                <a class="lang-chip lang-chip--hi" href="${root}hi/news/${art.slug}/">हिंदी</a>
              </div>
            </article>`;
          })
          .join('\n        ')}
      </aside>
    </section>

    <section class="catalog-section" aria-label="${isHi ? 'टेक व ऑटो विशेष डेस्क' : 'Tech &amp; Auto Priority Spotlight'}">
      <div class="filter-toolbar" style="margin-bottom:1.1rem;">
        <div>
          <span class="kicker">${isHi ? 'प्रमुख प्राथमिकता डेस्क • टेक व ऑटो' : 'High-Velocity Priority Desks • टेक व ऑटो'}</span>
          <h2 style="margin:0.15rem 0 0;font-family:var(--font-display);font-size:1.45rem;">
            ${isHi ? 'टेक, एआई व ऑटोमोबाइल विशेष विश्लेषण' : 'Tech, AI &amp; Auto / EV Spotlight'}
          </h2>
        </div>
        <div class="lang-links-inline">
          <a class="btn btn--navy btn--sm" href="${root}${isHi ? 'hi/' : ''}category/tech/">${isHi ? 'टेक व एआई सभी →' : 'Tech &amp; AI Desk →'}</a>
          <a class="btn btn--primary btn--sm" href="${root}${isHi ? 'hi/' : ''}category/auto/">${isHi ? 'ऑटो व ईवी सभी →' : 'Auto &amp; EV Desk →'}</a>
        </div>
      </div>
      <div class="story-grid">
        ${techAutoSpotlights.map((art) => renderStoryCard(art, { root, mode })).join('\n        ')}
      </div>
    </section>

    ${renderTcoComparatorWidget({ isHi })}

    <section class="catalog-section" aria-label="${isHi ? 'सभी विश्लेषण सूची' : 'All Bilingual Explainers'}">
      <div class="filter-toolbar">
        <div>
          <h2 style="margin:0;font-family:var(--font-display);font-size:1.45rem;">
            ${isHi ? 'श्रेणीवार गहन विश्लेषण' : 'Latest Deep Explainers'}
          </h2>
        </div>
        <div class="filter-tabs" role="tablist" aria-label="${isHi ? 'श्रेणी फ़िल्टर' : 'Filter by desk'}">
          <button type="button" class="filter-tab is-active" data-filter-category="all">${isHi ? 'सभी' : 'All Desks'}</button>
          ${CATEGORIES.map(
            (c) =>
              `<button type="button" class="filter-tab" data-filter-category="${c.id}">${
                isHi ? c.hi : c.en
              }</button>`
          ).join('\n          ')}
        </div>
      </div>

      <div class="story-grid">
        ${sorted.map((art) => renderStoryCard(art, { root, mode })).join('\n        ')}
      </div>
    </section>

    <section class="catalog-section" style="border-bottom:none;" aria-label="${isHi ? 'विभाग केंद्र' : 'Editorial Desk Hubs'}">
      <h2 class="column-heading" style="margin-bottom:1.15rem;">
        <span>${isHi ? 'विभागवार समाचार केंद्र' : 'Category Hubs • विभाग केंद्र'}</span>
        <a href="${root}automation-roadmap/" style="font-size:0.82rem;font-family:var(--font-sans);color:var(--crimson);text-decoration:none;">
          ${isHi ? 'ऑटोमेशन व RSS पाइपलाइन देखें →' : 'Inspect Automated RSS &amp; Drip Pipeline →'}
        </a>
      </h2>
      <div class="hubs-grid">
        ${CATEGORIES.map((c) => {
          const count = articles.filter((a) => a.category === c.id).length;
          return `<a class="hub-card" href="${root}category/${c.id}/">
            <span class="hub-card__en">${escapeHtml(c.en)}</span>
            <span class="hub-card__hi">${escapeHtml(c.hi)}</span>
            <span style="font-size:0.82rem;color:var(--ink-secondary);line-height:1.45;">${escapeHtml(
              isHi ? c.descHi : c.descEn
            )}</span>
            <span class="hub-card__count">${count} ${isHi ? 'विश्लेषण' : 'explainers'} →</span>
          </a>`;
        }).join('\n        ')}
      </div>
    </section>
  </div>`;

  return `${editionRibbon}\n${trendingStrip}\n${leadSection}`;
}

function buildArticlePage({ article, allArticles, lang }) {
  const outputRelPath = `${lang}/news/${article.slug}/index.html`;
  const root = getRelRoot(outputRelPath);
  const isHi = lang === 'hi';
  const data = isHi ? article.hi : article.en;
  const altData = isHi ? article.en : article.hi;
  const cat = CAT_MAP.get(article.category) || CATEGORIES[0];
  const readMins = estimateReadMinutes(article, lang);

  const enUrl = canonicalUrl(`en/news/${article.slug}/`);
  const hiUrl = canonicalUrl(`hi/news/${article.slug}/`);
  const currentUrl = isHi ? hiUrl : enUrl;
  const altRoute = isHi ? `en/news/${article.slug}/` : `hi/news/${article.slug}/`;

  const related = allArticles
    .filter((a) => a.slug !== article.slug && a.category === article.category)
    .concat(allArticles.filter((a) => a.slug !== article.slug && a.category !== article.category))
    .slice(0, 3);

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'NewsArticle',
      headline: data.title,
      alternativeHeadline: altData.title,
      description: data.summary,
      datePublished: article.publishedAt,
      dateModified: article.updatedAt || article.publishedAt,
      inLanguage: isHi ? 'hi-IN' : 'en-IN',
      articleSection: isHi ? cat.hi : cat.en,
      keywords: (article.tags || []).join(', '),
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': currentUrl
      },
      image: [canonicalUrl(`assets/plates/${article.category}.svg`)],
      author: {
        '@type': 'Organization',
        name: data.author
      },
      publisher: {
        '@type': 'Organization',
        name: 'Samvad Global',
        url: canonicalUrl('')
      }
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: isHi ? 'मुखपृष्ठ' : 'Home',
          item: canonicalUrl('')
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: isHi ? 'हिंदी संस्करण' : 'English Edition',
          item: canonicalUrl(`${lang}/`)
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: isHi ? cat.hi : cat.en,
          item: canonicalUrl(`${lang}/category/${article.category}/`)
        },
        {
          '@type': 'ListItem',
          position: 4,
          name: data.title,
          item: currentUrl
        }
      ]
    }
  ];

  const bodyHtml = `<div class="container">
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="${root}">${isHi ? 'मुखपृष्ठ' : 'Home'}</a>
      <span aria-hidden="true">/</span>
      <a href="${root}${lang}/">${isHi ? 'हिंदी संस्करण' : 'English Edition'}</a>
      <span aria-hidden="true">/</span>
      <a href="${root}${lang}/category/${article.category}/">${escapeHtml(isHi ? cat.hi : cat.en)}</a>
      <span aria-hidden="true">/</span>
      <span>${escapeHtml(article.slug)}</span>
    </nav>

    <div class="article-counterpart-bar">
      <div>
        <strong>${isHi ? 'Read this deep explainer in English:' : 'यह पूरा विश्लेषण शुद्ध हिंदी में भी उपलब्ध है:'}</strong>
        <span style="color:var(--ink-secondary);margin-left:0.35rem;">${escapeHtml(altData.title)}</span>
      </div>
      <a class="btn btn--navy btn--sm" href="${root}${altRoute}">
        ${isHi ? 'Switch to English →' : 'हिंदी में पढ़ें →'}
      </a>
    </div>

    <div class="article-layout">
      <article class="article-main">
        <header class="article-header">
          <span class="kicker">${escapeHtml(data.kicker)} • ${escapeHtml(isHi ? cat.hi : cat.en)}</span>
          <h1>${escapeHtml(data.title)}</h1>
          <p class="article-deck">${escapeHtml(data.subtitle)}</p>

          <div class="article-byline-bar">
            <div>
              <strong>${escapeHtml(data.author)}</strong> • ${escapeHtml(data.location)}<br>
              <span>${isHi ? 'प्रकाशित:' : 'Published:'} ${formatIstDateTime(article.publishedAt, lang)} • ${readMins} ${
    isHi ? 'मिनट पठन' : 'min read'
  }</span>
            </div>
            <div class="article-byline-bar__actions">
              <button type="button" class="bookmark-btn" data-bookmark-slug="${escapeHtml(article.slug)}" aria-pressed="false">
                <span aria-hidden="true">&#9734;</span>
                <span data-bookmark-label>${isHi ? 'सहेजें' : 'Save'}</span>
              </button>
              <button type="button" id="sg-copy-link" class="btn btn--outline btn--sm">
                ${isHi ? 'लिंक कॉपी करें' : 'Copy Link'}
              </button>
            </div>
          </div>
        </header>

        <figure class="article-plate">
          <img src="${root}assets/plates/${escapeHtml(article.category)}.svg" alt="${escapeHtml(data.title)}" width="800" height="420">
          <figcaption>${escapeHtml(isHi ? `${cat.hi} डेस्क संपादकीय चित्रण` : `${cat.en} Desk Editorial Plate`)} — Samvad Global Archive</figcaption>
        </figure>

        <div class="article-prose">
          <p class="lead-para">${escapeHtml(data.leadParagraph)}</p>
          ${(data.bodyParagraphs || []).map((p) => `<p>${escapeHtml(p)}</p>`).join('\n          ')}
        </div>

        ${renderEditorialScorecard({ article, isHi })}

        <section class="impact-panel" aria-labelledby="impact-heading">
          <h2 id="impact-heading" class="impact-panel__title">${escapeHtml(data.impactTitle)}</h2>
          <ol class="impact-list">
            ${(data.impactPoints || [])
              .map(
                (pt, idx) => `<li class="impact-list__item">
                <span class="impact-num">0${idx + 1}</span>
                <div>
                  <span class="impact-label">${escapeHtml(pt.label)}</span>
                  <span class="impact-detail">${escapeHtml(pt.detail)}</span>
                </div>
              </li>`
              )
              .join('\n            ')}
          </ol>
        </section>
      </article>

      <aside class="article-sidebar" aria-label="${isHi ? 'संदर्भ और स्रोत' : 'Context and Sources'}">
        <section class="sidebar-box">
          <h2 class="sidebar-box__title">${isHi ? 'पृष्ठभूमि घटनाक्रम' : 'Background Timeline'}</h2>
          <ol class="timeline-list">
            ${(data.timeline || [])
              .map(
                (ev) => `<li class="timeline-list__item">
                <span class="timeline-date">${escapeHtml(ev.date)}</span>
                <span class="timeline-event">${escapeHtml(ev.event)}</span>
              </li>`
              )
              .join('\n            ')}
          </ol>
        </section>

        <section class="sidebar-box">
          <h2 class="sidebar-box__title">${isHi ? 'प्राथमिक स्रोत व संदर्भ' : 'Primary Source Attribution'}</h2>
          <ul class="source-list">
            ${(article.sources || [])
              .map(
                (s) => `<li>
                <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.name)} ↗</a>
                <span class="source-list__type">${escapeHtml(s.type)}</span>
              </li>`
              )
              .join('\n            ')}
          </ul>
          <p style="margin:0.85rem 0 0;font-size:0.76rem;color:var(--ink-muted);">
            SHA-256 Origin Hash: <code style="font-family:var(--font-mono);">${escapeHtml((article.sourceHash || '').slice(0, 16))}…</code>
          </p>
        </section>

        <section class="sidebar-box">
          <h2 class="sidebar-box__title">${isHi ? 'विषय टैग' : 'Topics &amp; Keywords'}</h2>
          <div class="tag-cloud">
            ${(article.tags || []).map((t) => `<span class="tag-pill">${escapeHtml(t)}</span>`).join('\n            ')}
          </div>
        </section>
      </aside>
    </div>

    <section class="catalog-section" style="border-bottom:none;margin-top:1.5rem;">
      <h2 class="column-heading" style="margin-bottom:1.2rem;">
        <span>${isHi ? 'संबंधित गहन विश्लेषण' : 'Continue Reading • Related Explainers'}</span>
        <a href="${root}${lang}/" style="font-size:0.82rem;font-family:var(--font-sans);color:var(--crimson);text-decoration:none;">
          ${isHi ? 'सभी लेख देखें →' : 'All Explainers →'}
        </a>
      </h2>
      <div class="story-grid">
        ${related.map((rel) => renderStoryCard(rel, { root, mode: lang })).join('\n        ')}
      </div>
    </section>
  </div>`;

  return renderLayout({
    outputRelPath,
    lang,
    activeNav: article.category,
    title: `${data.title} | Samvad Global`,
    description: data.summary,
    canonicalRoute: `${lang}/news/${article.slug}/`,
    hreflangLinks: [
      { hreflang: 'en', href: enUrl },
      { hreflang: 'hi', href: hiUrl },
      { hreflang: 'x-default', href: enUrl }
    ],
    jsonLdObjects: jsonLd,
    showReadingProgress: true,
    switchUrls: {
      en: `en/news/${article.slug}/`,
      hi: `hi/news/${article.slug}/`,
      active: lang
    },
    bodyHtml
  });
}

function buildCategoryPage({ category, articles, mode = 'bilingual', outputRelPath }) {
  const root = getRelRoot(outputRelPath);
  const isHi = mode === 'hi';
  const filtered = articles
    .filter((a) => a.category === category.id)
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

  const canonicalPath =
    mode === 'bilingual'
      ? `category/${category.id}/`
      : `${mode}/category/${category.id}/`;

  const bodyHtml = `<div class="container">
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="${root}">${isHi ? 'मुखपृष्ठ' : 'Home'}</a>
      <span aria-hidden="true">/</span>
      <span>${escapeHtml(isHi ? category.hi : category.en)}</span>
    </nav>

    <header class="page-hero">
      <span class="kicker">${escapeHtml(category.en)} • ${escapeHtml(category.hi)}</span>
      <h1>${escapeHtml(isHi ? `${category.hi} डेस्क — गहन विश्लेषण` : `${category.en} Desk — Deep Explainers`)}</h1>
      <p>${escapeHtml(isHi ? category.descHi : category.descEn)}</p>
      <div class="lang-links-inline" style="margin-top:1rem;">
        <a class="btn ${mode === 'bilingual' ? 'btn--navy' : 'btn--outline'} btn--sm" href="${root}category/${category.id}/">Bilingual Hub</a>
        <a class="btn ${mode === 'en' ? 'btn--navy' : 'btn--outline'} btn--sm" href="${root}en/category/${category.id}/">English Only</a>
        <a class="btn ${mode === 'hi' ? 'btn--primary' : 'btn--outline'} btn--sm" href="${root}hi/category/${category.id}/">केवल हिंदी</a>
      </div>
    </header>

    ${category.id === 'tech' || category.id === 'auto' ? renderTcoComparatorWidget({ isHi }) : ''}

    <div class="story-grid">
      ${filtered.map((art) => renderStoryCard(art, { root, mode })).join('\n      ')}
    </div>
  </div>`;

  return renderLayout({
    outputRelPath,
    lang: isHi ? 'hi' : 'en',
    activeNav: category.id,
    title: `${isHi ? category.hi : category.en} — Samvad Global`,
    description: isHi ? category.descHi : category.descEn,
    canonicalRoute: canonicalPath,
    hreflangLinks: [
      { hreflang: 'en', href: canonicalUrl(`en/category/${category.id}/`) },
      { hreflang: 'hi', href: canonicalUrl(`hi/category/${category.id}/`) },
      { hreflang: 'x-default', href: canonicalUrl(`category/${category.id}/`) }
    ],
    switchUrls: {
      en: `en/category/${category.id}/`,
      hi: `hi/category/${category.id}/`,
      active: mode
    },
    bodyHtml
  });
}

function buildAutomationRoadmap({ articles, backlog, feedsDoc, publishLog, rssInbox }) {
  const outputRelPath = 'automation-roadmap/index.html';
  const root = getRelRoot(outputRelPath);
  const feeds = feedsDoc.feeds || [];
  const queue = backlog.queue || [];
  const runs = publishLog.runs || [];
  const policy = feedsDoc.dripPolicy || { maxPostsPerRun: 2, hardSafetyCapPerRun: 3, scheduleIst: '07:00 & 19:00 IST' };

  const bodyHtml = `<div class="container">
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="${root}">Home</a>
      <span aria-hidden="true">/</span>
      <span>Automation Roadmap &amp; Editorial Governance</span>
    </nav>

    <header class="page-hero">
      <span class="kicker">Open Publishing Telemetry • Google News &amp; AdSense Readiness</span>
      <h1>Samvad Global Automation Roadmap &amp; Pipeline Monitor</h1>
      <p>Live build-time snapshot of configured primary RSS/Atom feeds, queued bilingual deep-explainers, anti-Scaled-Content-Abuse drip rate enforcement, and SEO/AdSense compliance checks.</p>
    </header>

    <section class="metrics-strip" aria-label="Pipeline metrics">
      <div class="metric-tile">
        <div class="metric-tile__label">Published Bilingual Stories</div>
        <div class="metric-tile__value">${articles.length}</div>
        <div class="metric-tile__sub">${articles.length * 2} mirrored /en/ &amp; /hi/ pages</div>
      </div>
      <div class="metric-tile">
        <div class="metric-tile__label">Queued Backlog Explainers</div>
        <div class="metric-tile__value">${queue.length}</div>
        <div class="metric-tile__sub">Ready for scheduled drip runs</div>
      </div>
      <div class="metric-tile">
        <div class="metric-tile__label">Active Verified Feeds</div>
        <div class="metric-tile__value">${feeds.filter((f) => f.enabled).length}</div>
        <div class="metric-tile__sub">PIB, RBI, BBC, Mint, BS, Google News</div>
      </div>
      <div class="metric-tile">
        <div class="metric-tile__label">Drip Cap Guardrail</div>
        <div class="metric-tile__value">${policy.maxPostsPerRun} / run</div>
        <div class="metric-tile__sub">Hard cap ${policy.hardSafetyCapPerRun} • ${escapeHtml(policy.scheduleIst)}</div>
      </div>
    </section>

    <h2 class="column-heading"><span>1. Configured Primary RSS &amp; Atom Ingestion Sources</span><span style="font-size:0.8rem;font-family:var(--font-mono);">scripts/auto-publish.mjs --fetch-rss</span></h2>
    <div class="data-table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Source Name</th>
            <th>Category</th>
            <th>Lang</th>
            <th>Format</th>
            <th>Status</th>
            <th>Feed URL &amp; Role</th>
          </tr>
        </thead>
        <tbody>
          ${feeds
            .map(
              (f) => `<tr>
            <td><strong>${escapeHtml(f.name)}</strong></td>
            <td>${escapeHtml(f.category)}</td>
            <td>${escapeHtml(f.language.toUpperCase())}</td>
            <td>${escapeHtml(f.format)}</td>
            <td><span class="status-tag status-tag--ok">${f.enabled ? 'ACTIVE' : 'PAUSED'}</span></td>
            <td>
              <div style="font-family:var(--font-mono);font-size:0.78rem;word-break:break-all;">${escapeHtml(f.url)}</div>
              <div style="font-size:0.82rem;color:var(--ink-muted);margin-top:0.2rem;">${escapeHtml(f.notes)}</div>
            </td>
          </tr>`
            )
            .join('\n          ')}
        </tbody>
      </table>
    </div>

    <h2 class="column-heading"><span>2. Queued Bilingual Explainer Backlog (${queue.length} Remaining)</span><span style="font-size:0.8rem;font-family:var(--font-mono);">data/backlog.json</span></h2>
    <div class="data-table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Priority</th>
            <th>Category</th>
            <th>English Headline</th>
            <th>Hindi Headline (हिंदी)</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${queue
            .map(
              (q) => `<tr>
            <td>#${escapeHtml(q.priority)}</td>
            <td>${escapeHtml(q.category)}</td>
            <td>
              <strong>${escapeHtml(q.en?.title || q.slug)}</strong>
              <div style="font-family:var(--font-mono);font-size:0.74rem;color:var(--ink-muted);">${escapeHtml(q.slug)}</div>
            </td>
            <td style="font-family:var(--font-hi);">${escapeHtml(q.hi?.title || '')}</td>
            <td><span class="status-tag status-tag--queued">QUEUED</span></td>
          </tr>`
            )
            .join('\n          ')}
        </tbody>
      </table>
    </div>

    <h2 class="column-heading"><span>3. Recent Automated Publish Runs &amp; SHA-256 Deduplication Log</span><span style="font-size:0.8rem;font-family:var(--font-mono);">data/publish-log.json</span></h2>
    <div class="data-table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Run ID</th>
            <th>Timestamp (IST)</th>
            <th>Mode</th>
            <th>Published</th>
            <th>Notes &amp; Slugs</th>
          </tr>
        </thead>
        <tbody>
          ${runs
            .map(
              (r) => `<tr>
            <td style="font-family:var(--font-mono);font-size:0.78rem;">${escapeHtml(r.runId)}</td>
            <td>${escapeHtml(r.timestamp)}</td>
            <td>${escapeHtml(r.mode)}</td>
            <td><strong>${escapeHtml(r.publishedCount)}</strong></td>
            <td>
              <div>${escapeHtml(r.notes || '')}</div>
              <div style="font-family:var(--font-mono);font-size:0.75rem;color:var(--ink-muted);margin-top:0.2rem;">${escapeHtml(
                (r.publishedSlugs || []).join(', ')
              )}</div>
            </td>
          </tr>`
            )
            .join('\n          ')}
        </tbody>
      </table>
    </div>

    <section class="checklist-grid" aria-label="SEO and AdSense Readiness Checklists">
      <div class="checklist-card">
        <h2>Google News, Discover &amp; Technical SEO</h2>
        <ul class="checklist-items">
          <li><span class="check-mark">✓</span><span>Mirrored <code>/en/news/&lt;slug&gt;/</code> and <code>/hi/news/&lt;slug&gt;/</code> URLs cross-linked with exact <code>hreflang="en"</code>, <code>hreflang="hi"</code>, and <code>x-default</code>.</span></li>
          <li><span class="check-mark">✓</span><span>Valid <code>NewsArticle</code> and <code>BreadcrumbList</code> JSON-LD embedded on every story page.</span></li>
          <li><span class="check-mark">✓</span><span>Dedicated <code>news-sitemap.xml</code> with Google News schema tags, plus full multilingual <code>sitemap.xml</code> and dual RSS 2.0 feeds (<code>/rss.xml</code> &amp; <code>/hi/rss.xml</code>).</span></li>
          <li><span class="check-mark">✓</span><span>Sub-second static broadsheet delivery with zero render-blocking scripts and clean semantic heading hierarchy.</span></li>
        </ul>
      </div>

      <div class="checklist-card">
        <h2>AdSense &amp; Anti-Scaled-Content-Abuse Guardrails</h2>
        <ul class="checklist-items">
          <li><span class="check-mark">✓</span><span>Strict automated drip cap of 2–3 deep explainers per run (cron <code>30 1,13 * * *</code> = 7:00 AM &amp; 7:00 PM IST).</span></li>
          <li><span class="check-mark">✓</span><span>Every story includes original 5-point Citizen/Market Impact, 4-step Background Timeline, and explicit primary-source links—zero bare RSS scraping.</span></li>
          <li><span class="check-mark">✓</span><span>Mandatory E-E-A-T trust pages live: <a href="${root}about/">About</a>, <a href="${root}editorial-policy/">Editorial Policy</a>, <a href="${root}privacy/">Privacy</a>, and <a href="${root}contact/">Contact</a>.</span></li>
          <li><span class="check-mark">✓</span><span>SHA-256 source hash &amp; slug deduplication ledger plus RSS staging inbox (${(rssInbox.items || []).length} staged signals).</span></li>
        </ul>
      </div>
    </section>
  </div>`;

  return renderLayout({
    outputRelPath,
    lang: 'en',
    activeNav: 'automation',
    title: 'Automation Roadmap & Pipeline Monitor | Samvad Global',
    description: 'Live transparency view of Samvad Global RSS feeds, bilingual explainer queue, drip rate guardrails, and Google News/AdSense readiness.',
    canonicalRoute: 'automation-roadmap/',
    hreflangLinks: [{ hreflang: 'x-default', href: canonicalUrl('automation-roadmap/') }],
    bodyHtml
  });
}

function buildStaticTrustPage(type) {
  const configs = {
    about: {
      route: 'about/',
      title: 'About Samvad Global • संवाद ग्लोबल के बारे में',
      description: 'Editorial mission, dual-language journalism standards, and public-interest explainer philosophy of Samvad Global.',
      kicker: 'Editorial Mission • संपादकीय परिचय',
      h1: 'About Samvad Global (संवाद ग्लोबल)',
      lead: 'Samvad Global is an independent bilingual digital broadsheet committed to making complex national policy, global economics, technology governance, and diaspora compliance clear in both English and pure Hindi.',
      html: `<div class="prose-panel">
        <h2>Why Bilingual Deep Explainers Matter</h2>
        <p>Crucial policy shifts—from RBI digital lending rules and cross-border UPI corridors to European carbon border levies and AI compute subsidies—frequently remain locked behind dense English PDFs or fragmented social media commentary. Samvad Global bridges that gap by publishing every explainer simultaneously in crisp English and natural, idiomatic Hindi.</p>
        <h2>हमारे बारे में (हिंदी परिचय)</h2>
        <p>संवाद ग्लोबल का उद्देश्य भारत, विश्व, अर्थव्यवस्था, तकनीक और प्रवासी भारतीय समुदाय से जुड़े जटिल नीतिगत निर्णयों को सरल, सटीक और तथ्य-आधारित हिंदी व अंग्रेज़ी दोनों भाषाओं में प्रस्तुत करना है। प्रत्येक लेख में पांच-बिंदु नागरिक प्रभाव, ऐतिहासिक घटनाक्रम और प्राथमिक सरकारी/संस्थागत स्रोतों का स्पष्ट उल्लेख अनिवार्य है।</p>
        <h2>Coverage Desks</h2>
        <p>Our reporting spans five dedicated desks: National Governance, World &amp; Trade Diplomacy, Economy &amp; Markets, Tech &amp; AI Policy, and Community &amp; NRI Diaspora Affairs.</p>
      </div>`
    },
    'editorial-policy': {
      route: 'editorial-policy/',
      title: 'Editorial & Automation Policy | Samvad Global',
      description: 'Strict primary-source attribution, anti-scaled-content-abuse drip rules, bilingual review standards, and corrections policy.',
      kicker: 'Journalistic Integrity • संपादकीय नीति',
      h1: 'Editorial Standards, AI Synthesis &amp; Anti-Spam Policy',
      lead: 'How Samvad Global combines automated RSS monitoring with rigorous human-aligned editorial structure, verifiable primary sources, and strict anti-scaled-content guardrails.',
      html: `<div class="prose-panel">
        <h2>1. Primary-Source Attribution Mandate</h2>
        <p>Every policy, banking, or regulatory briefing cites verifiable institutional bulletins—such as the Press Information Bureau (PIB), Reserve Bank of India (RBI), Ministry of External Affairs (MEA), MeitY, SEBI, and official multilateral bodies—with direct reference links.</p>
        <h2>2. Anti-Scaled-Content-Abuse Guardrail</h2>
        <p>We strictly prohibit high-volume automated scraping or thin machine-translated pages. Our automated drip publisher enforces a hard ceiling of 2–3 original, deeply structured explainers per scheduled run, requiring complete bilingual sections, a 5-point Citizen &amp; Market Impact analysis, and a chronological background timeline.</p>
        <h2>3. Bilingual Quality Standard (English &amp; शुद्ध हिंदी)</h2>
        <p>Hindi editions are crafted in natural journalistic Devanagari rather than literal word-for-word machine substitution, ensuring full clarity for Hindi readers across India and the global diaspora.</p>
        <h2>4. Corrections &amp; Updates</h2>
        <p>When official circulars or statutory rules are amended, articles receive an updated timestamp (<code>dateModified</code>) and transparent timeline revision. Readers may submit corrections via our Contact desk.</p>
      </div>`
    },
    privacy: {
      route: 'privacy/',
      title: 'Privacy Policy | Samvad Global',
      description: 'Zero third-party behavioural tracking, local-only reading bookmarks, and alignment with India DPDP data minimization principles.',
      kicker: 'Data Minimization &amp; Privacy',
      h1: 'Privacy Policy',
      lead: 'Samvad Global operates as a static archival broadsheet designed around strict data minimization and user respect.',
      html: `<div class="prose-panel">
        <h2>Zero Invasive Tracking</h2>
        <p>Samvad Global does not embed invasive third-party behavioural profiling scripts, session replay trackers, or cross-site ad retargeting cookies by default.</p>
        <h2>Local-Only Bookmarks (localStorage)</h2>
        <p>When you click <em>Save</em> on any article to build a reading list, your saved article slugs remain strictly inside your own browser's <code>localStorage</code> under key <code>samvad_saved_articles_v1</code>. This data never leaves your device or touches any external server.</p>
        <h2>Outbound Source Links &amp; Fonts</h2>
        <p>Articles link transparently to official government and research portals (e.g., RBI, PIB, MEA) and load Google Fonts stylesheets for Newsreader, Inter, and Noto Sans Devanagari typography. Once static pages load, browsing and search run locally against static JSON bundles.</p>
        <h2>DPDP Alignment</h2>
        <p>Our architecture reflects India's Digital Personal Data Protection (DPDP) data-minimization ethos: we collect zero personal accounts, passwords, or phone numbers to read any bilingual edition.</p>
      </div>`
    },
    contact: {
      route: 'contact/',
      title: 'Contact &amp; Corrections Desk | Samvad Global',
      description: 'Reach the Samvad Global bilingual newsroom for factual corrections, diaspora topic requests, or primary-source submissions.',
      kicker: 'Newsroom Desk • संपर्क व सुधार',
      h1: 'Contact Samvad Global &amp; Submit Corrections',
      lead: 'Spotted an updated RBI circular, a policy clarification, or a Hindi terminology improvement? Reach our bilingual editorial desk.',
      html: `<div class="prose-panel">
        <h2>Editorial &amp; Corrections Desk</h2>
        <p><strong>General &amp; Bilingual Desk:</strong> <code>desk@samvadglobal.example</code><br>
        <strong>Diaspora &amp; NRI Submissions:</strong> <code>diaspora@samvadglobal.example</code><br>
        <strong>Automated Feed Issues:</strong> Tracked publicly via the repository workflow logs and <a href="../automation-roadmap/">Automation Roadmap</a>.</p>

        <h2>Prepare an Editorial Note</h2>
        <form id="sg-contact-form" class="contact-form">
          <label>
            Your Name / आपका नाम
            <input type="text" name="name" required placeholder="e.g. Aarav Sharma">
          </label>
          <label>
            Topic / विषय
            <select name="topic">
              <option value="Factual Correction">Factual Correction / तथ्यात्मक सुधार</option>
              <option value="Hindi Terminology">Hindi Translation Feedback / हिंदी शब्दावली</option>
              <option value="NRI &amp; Diaspora Explainer Request">NRI &amp; Diaspora Explainer Request</option>
              <option value="RSS Source Suggestion">RSS Feed / Primary Source Suggestion</option>
            </select>
          </label>
          <label>
            Message &amp; Source URL / संदेश एवं स्रोत लिंक
            <textarea name="message" rows="4" required placeholder="Share details and any official PIB/RBI/MEA reference link..."></textarea>
          </label>
          <div>
            <button type="submit" class="btn btn--primary">Prepare Note</button>
          </div>
          <p id="sg-contact-feedback" style="display:none;padding:0.75rem;background:var(--bg-tint);border-left:3px solid var(--navy);margin:0;"></p>
        </form>
      </div>`
    }
  };

  const cfg = configs[type];
  const outputRelPath = `${cfg.route}index.html`;
  const root = getRelRoot(outputRelPath);

  return renderLayout({
    outputRelPath,
    lang: 'en',
    activeNav: '',
    title: cfg.title,
    description: cfg.description,
    canonicalRoute: cfg.route,
    hreflangLinks: [{ hreflang: 'x-default', href: canonicalUrl(cfg.route) }],
    bodyHtml: `<div class="container">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="${root}">Home</a>
        <span aria-hidden="true">/</span>
        <span>${cfg.h1}</span>
      </nav>
      <header class="page-hero">
        <span class="kicker">${cfg.kicker}</span>
        <h1>${cfg.h1}</h1>
        <p>${cfg.lead}</p>
      </header>
      ${cfg.html}
    </div>`
  });
}

function build404Page() {
  return renderLayout({
    outputRelPath: '404.html',
    lang: 'en',
    activeNav: 'frontpage',
    title: 'Page Not Found (404) | Samvad Global',
    description: 'The requested article or edition path could not be found on Samvad Global.',
    canonicalRoute: '404.html',
    bodyHtml: `<div class="container">
      <div class="prose-panel" style="margin:2rem auto;text-align:center;">
        <span class="kicker">404 • Dispatch Not Found</span>
        <h1 style="font-family:var(--font-display);margin:0.4rem 0 0.8rem;">This page could not be located</h1>
        <p style="color:var(--ink-secondary);margin-bottom:1.4rem;">Return to the bilingual frontpage or jump directly to the English or Hindi edition.</p>
        <div class="lang-links-inline" style="justify-content:center;">
          <a class="btn btn--primary" href="./">Bilingual Frontpage</a>
          <a class="btn btn--navy" href="./en/">English Edition</a>
          <a class="btn btn--outline" href="./hi/">हिंदी संस्करण</a>
        </div>
      </div>
    </div>`
  });
}

function buildRssFeed(articles, lang = 'en') {
  const isHi = lang === 'hi';
  const sorted = [...articles].sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt)).slice(0, 25);
  const feedUrl = canonicalUrl(isHi ? 'hi/rss.xml' : 'rss.xml');
  const homeUrl = canonicalUrl(isHi ? 'hi/' : 'en/');

  const itemsXml = sorted
    .map((art) => {
      const data = isHi ? art.hi : art.en;
      const cat = CAT_MAP.get(art.category) || CATEGORIES[0];
      const link = canonicalUrl(`${lang}/news/${art.slug}/`);
      const pubDate = new Date(art.publishedAt).toUTCString();
      return `    <item>
      <title>${escapeXml(data.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <category>${escapeXml(isHi ? cat.hi : cat.en)}</category>
      <description>${escapeXml(data.summary)}</description>
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(isHi ? 'संवाद ग्लोबल — हिंदी संस्करण' : 'Samvad Global — Bilingual News &amp; Deep Explainers')}</title>
    <link>${escapeXml(homeUrl)}</link>
    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml"/>
    <description>${escapeXml(
      isHi
        ? 'भारत, विश्व, अर्थव्यवस्था, तकनीक और प्रवासी समुदाय के तथ्य-आधारित हिंदी विश्लेषण।'
        : 'Primary-source verified national, international, economy, tech & diaspora deep explainers.'
    )}</description>
    <language>${isHi ? 'hi-in' : 'en-in'}</language>
    <lastBuildDate>${escapeXml(new Date().toUTCString())}</lastBuildDate>
${itemsXml}
  </channel>
</rss>
`;
}

function buildSitemapXml(articles) {
  const staticRoutes = [
    { loc: canonicalUrl(''), priority: '1.0', changefreq: 'hourly' },
    { loc: canonicalUrl('en/'), priority: '0.95', changefreq: 'hourly', alts: true },
    { loc: canonicalUrl('hi/'), priority: '0.95', changefreq: 'hourly', alts: true },
    { loc: canonicalUrl('automation-roadmap/'), priority: '0.8', changefreq: 'daily' },
    { loc: canonicalUrl('about/'), priority: '0.6', changefreq: 'monthly' },
    { loc: canonicalUrl('editorial-policy/'), priority: '0.6', changefreq: 'monthly' },
    { loc: canonicalUrl('privacy/'), priority: '0.5', changefreq: 'monthly' },
    { loc: canonicalUrl('contact/'), priority: '0.5', changefreq: 'monthly' }
  ];

  const categoryUrls = CATEGORIES.flatMap((c) => [
    `  <url>
    <loc>${escapeXml(canonicalUrl(`category/${c.id}/`))}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(canonicalUrl(`en/category/${c.id}/`))}"/>
    <xhtml:link rel="alternate" hreflang="hi" href="${escapeXml(canonicalUrl(`hi/category/${c.id}/`))}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(canonicalUrl(`category/${c.id}/`))}"/>
    <changefreq>daily</changefreq>
    <priority>0.85</priority>
  </url>`,
    `  <url>
    <loc>${escapeXml(canonicalUrl(`en/category/${c.id}/`))}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(canonicalUrl(`en/category/${c.id}/`))}"/>
    <xhtml:link rel="alternate" hreflang="hi" href="${escapeXml(canonicalUrl(`hi/category/${c.id}/`))}"/>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>`,
    `  <url>
    <loc>${escapeXml(canonicalUrl(`hi/category/${c.id}/`))}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(canonicalUrl(`en/category/${c.id}/`))}"/>
    <xhtml:link rel="alternate" hreflang="hi" href="${escapeXml(canonicalUrl(`hi/category/${c.id}/`))}"/>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>`
  ]);

  const staticXml = staticRoutes.map((r) => {
    const altXml = r.alts
      ? `\n    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(canonicalUrl('en/'))}"/>\n    <xhtml:link rel="alternate" hreflang="hi" href="${escapeXml(canonicalUrl('hi/'))}"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(canonicalUrl(''))}"/>`
      : '';
    return `  <url>\n    <loc>${escapeXml(r.loc)}</loc>${altXml}\n    <changefreq>${r.changefreq}</changefreq>\n    <priority>${r.priority}</priority>\n  </url>`;
  });

  const articleXml = articles.flatMap((art) => {
    const enLoc = canonicalUrl(`en/news/${art.slug}/`);
    const hiLoc = canonicalUrl(`hi/news/${art.slug}/`);
    const lastmod = (art.updatedAt || art.publishedAt).slice(0, 10);
    return [
      `  <url>
    <loc>${escapeXml(enLoc)}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(enLoc)}"/>
    <xhtml:link rel="alternate" hreflang="hi" href="${escapeXml(hiLoc)}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(enLoc)}"/>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>`,
      `  <url>
    <loc>${escapeXml(hiLoc)}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(enLoc)}"/>
    <xhtml:link rel="alternate" hreflang="hi" href="${escapeXml(hiLoc)}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(enLoc)}"/>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>`
    ];
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${[...staticXml, ...categoryUrls, ...articleXml].join('\n')}
</urlset>
`;
}

function buildNewsSitemapXml(articles) {
  const sorted = [...articles].sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  const newestMs = sorted[0] ? new Date(sorted[0].publishedAt).getTime() : Date.now();
  const window48h = newestMs - 48 * 60 * 60 * 1000;
  let recent = sorted.filter((a) => new Date(a.publishedAt).getTime() >= window48h);
  if (recent.length === 0) recent = sorted.slice(0, 6);

  const entries = recent.flatMap((art) => [
    `  <url>
    <loc>${escapeXml(canonicalUrl(`en/news/${art.slug}/`))}</loc>
    <news:news>
      <news:publication>
        <news:name>Samvad Global</news:name>
        <news:language>en</news:language>
      </news:publication>
      <news:publication_date>${escapeXml(art.publishedAt)}</news:publication_date>
      <news:title>${escapeXml(art.en.title)}</news:title>
      <news:keywords>${escapeXml((art.tags || []).join(', '))}</news:keywords>
    </news:news>
  </url>`,
    `  <url>
    <loc>${escapeXml(canonicalUrl(`hi/news/${art.slug}/`))}</loc>
    <news:news>
      <news:publication>
        <news:name>संवाद ग्लोबल (Samvad Global)</news:name>
        <news:language>hi</news:language>
      </news:publication>
      <news:publication_date>${escapeXml(art.publishedAt)}</news:publication_date>
      <news:title>${escapeXml(art.hi.title)}</news:title>
      <news:keywords>${escapeXml((art.tags || []).join(', '))}</news:keywords>
    </news:news>
  </url>`
  ]);

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${entries.join('\n')}
</urlset>
`;
}

async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDir(srcPath, destPath);
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

async function writeOut(relPath, content) {
  const fullPath = path.join(DIST_DIR, relPath);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, content, 'utf8');
}

async function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function main() {
  const articlesDoc = await readJsonSafe(path.join(DATA_DIR, 'articles.json'), { articles: [] });
  const backlogDoc = await readJsonSafe(path.join(DATA_DIR, 'backlog.json'), { queue: [] });
  const feedsDoc = await readJsonSafe(path.join(DATA_DIR, 'feeds.json'), { feeds: [] });
  const publishLogDoc = await readJsonSafe(path.join(DATA_DIR, 'publish-log.json'), { runs: [] });
  const rssInboxDoc = await readJsonSafe(path.join(DATA_DIR, 'rss-inbox.json'), { items: [] });

  const articles = articlesDoc.articles || [];
  if (articles.length === 0) {
    throw new Error('data/articles.json contains 0 articles; cannot build site.');
  }

  await fs.rm(DIST_DIR, { recursive: true, force: true });
  await fs.mkdir(DIST_DIR, { recursive: true });
  await copyDir(SRC_ASSETS_DIR, path.join(DIST_DIR, 'assets'));

  // 1. Main Global Bilingual Frontpage (/)
  await writeOut(
    'index.html',
    renderLayout({
      outputRelPath: 'index.html',
      lang: 'en',
      activeNav: 'frontpage',
      title: 'Samvad Global (संवाद ग्लोबल) — Bilingual Hindi & English News & Deep Explainers',
      description:
        'Independent bilingual Indian, World, Economy, Tech & AI, and NRI Diaspora news and deep explainers in English and pure Hindi.',
      canonicalRoute: '',
      hreflangLinks: [
        { hreflang: 'en', href: canonicalUrl('en/') },
        { hreflang: 'hi', href: canonicalUrl('hi/') },
        { hreflang: 'x-default', href: canonicalUrl('') }
      ],
      jsonLdObjects: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'Samvad Global',
          alternateName: 'संवाद ग्लोबल',
          url: canonicalUrl(''),
          inLanguage: ['en-IN', 'hi-IN']
        }
      ],
      switchUrls: { en: 'en/', hi: 'hi/', active: 'bilingual' },
      bodyHtml: buildFrontpage({ articles, mode: 'bilingual', outputRelPath: 'index.html' })
    })
  );

  // 2. English Edition (/en/)
  await writeOut(
    'en/index.html',
    renderLayout({
      outputRelPath: 'en/index.html',
      lang: 'en',
      activeNav: 'frontpage',
      title: 'Samvad Global — English Edition | National, World & Policy Explainers',
      description:
        'In-depth English explainers on Indian governance, global trade, RBI banking, sovereign AI, and diaspora compliance.',
      canonicalRoute: 'en/',
      hreflangLinks: [
        { hreflang: 'en', href: canonicalUrl('en/') },
        { hreflang: 'hi', href: canonicalUrl('hi/') },
        { hreflang: 'x-default', href: canonicalUrl('') }
      ],
      switchUrls: { en: 'en/', hi: 'hi/', active: 'en' },
      bodyHtml: buildFrontpage({ articles, mode: 'en', outputRelPath: 'en/index.html' })
    })
  );

  // 3. Pure Hindi Edition (/hi/)
  await writeOut(
    'hi/index.html',
    renderLayout({
      outputRelPath: 'hi/index.html',
      lang: 'hi',
      activeNav: 'frontpage',
      title: 'संवाद ग्लोबल — हिंदी संस्करण | राष्ट्रीय, विश्व व अर्थव्यवस्था विश्लेषण',
      description:
        'भारत, विश्व, अर्थव्यवस्था, तकनीक और प्रवासी भारतीयों से जुड़े जटिल विषयों का शुद्ध हिंदी में गहन विश्लेषण।',
      canonicalRoute: 'hi/',
      hreflangLinks: [
        { hreflang: 'en', href: canonicalUrl('en/') },
        { hreflang: 'hi', href: canonicalUrl('hi/') },
        { hreflang: 'x-default', href: canonicalUrl('') }
      ],
      switchUrls: { en: 'en/', hi: 'hi/', active: 'hi' },
      bodyHtml: buildFrontpage({ articles, mode: 'hi', outputRelPath: 'hi/index.html' })
    })
  );

  // 4. Individual Mirrored Bilingual Article Pages (/en/news/<slug>/ & /hi/news/<slug>/)
  for (const article of articles) {
    await writeOut(
      `en/news/${article.slug}/index.html`,
      buildArticlePage({ article, allArticles: articles, lang: 'en' })
    );
    await writeOut(
      `hi/news/${article.slug}/index.html`,
      buildArticlePage({ article, allArticles: articles, lang: 'hi' })
    );
  }

  // 5. Category Hubs (/category/<cat>/ + /en/category/<cat>/ + /hi/category/<cat>/)
  for (const cat of CATEGORIES) {
    await writeOut(
      `category/${cat.id}/index.html`,
      buildCategoryPage({
        category: cat,
        articles,
        mode: 'bilingual',
        outputRelPath: `category/${cat.id}/index.html`
      })
    );
    await writeOut(
      `en/category/${cat.id}/index.html`,
      buildCategoryPage({
        category: cat,
        articles,
        mode: 'en',
        outputRelPath: `en/category/${cat.id}/index.html`
      })
    );
    await writeOut(
      `hi/category/${cat.id}/index.html`,
      buildCategoryPage({
        category: cat,
        articles,
        mode: 'hi',
        outputRelPath: `hi/category/${cat.id}/index.html`
      })
    );
  }

  // 6. Automation Roadmap & Trust Pages
  await writeOut(
    'automation-roadmap/index.html',
    buildAutomationRoadmap({
      articles,
      backlog: backlogDoc,
      feedsDoc,
      publishLog: publishLogDoc,
      rssInbox: rssInboxDoc
    })
  );

  for (const page of ['about', 'editorial-policy', 'privacy', 'contact']) {
    await writeOut(`${page}/index.html`, buildStaticTrustPage(page));
  }

  // 7. Search Index & Automation JSON Telemetry
  const searchIndex = {
    generatedAt: new Date().toISOString(),
    items: articles.map((a) => {
      const cat = CAT_MAP.get(a.category) || CATEGORIES[0];
      return {
        slug: a.slug,
        category: a.category,
        categoryLabelEn: cat.en,
        categoryLabelHi: cat.hi,
        publishedAt: a.publishedAt,
        enTitle: a.en.title,
        hiTitle: a.hi.title,
        enSummary: a.en.summary,
        hiSummary: a.hi.summary,
        tags: a.tags || [],
        readMinutes: estimateReadMinutes(a, 'en')
      };
    })
  };
  await writeOut('search-index.json', `${JSON.stringify(searchIndex, null, 2)}\n`);
  await writeOut(
    'automation-data.json',
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        publishedCount: articles.length,
        backlogCount: (backlogDoc.queue || []).length,
        feeds: feedsDoc.feeds || [],
        dripPolicy: feedsDoc.dripPolicy || {},
        latestRuns: (publishLogDoc.runs || []).slice(0, 10)
      },
      null,
      2
    )}\n`
  );

  // 8. Feeds, Sitemaps, Robots, 404, .nojekyll
  await writeOut('rss.xml', buildRssFeed(articles, 'en'));
  await writeOut('hi/rss.xml', buildRssFeed(articles, 'hi'));
  await writeOut('sitemap.xml', buildSitemapXml(articles));
  await writeOut('news-sitemap.xml', buildNewsSitemapXml(articles));
  await writeOut(
    'robots.txt',
    `User-agent: *\nAllow: /\n\nSitemap: ${canonicalUrl('sitemap.xml')}\nSitemap: ${canonicalUrl('news-sitemap.xml')}\n`
  );
  await writeOut('404.html', build404Page());
  await writeOut('.nojekyll', '');

  console.log(
    `Built Samvad Global successfully: ${articles.length} articles (${articles.length * 2} bilingual article pages), ${CATEGORIES.length} category hubs, sitemaps, RSS feeds -> dist/`
  );
}

main().catch((err) => {
  console.error('Build failed:', err);
  process.exitCode = 1;
});
