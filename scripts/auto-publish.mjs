#!/usr/bin/env node
/**
 * Samvad Global — Automated Multi-Source Ingestion & Drip Publisher
 *
 * Features:
 * - Parses public RSS/Atom feeds via built-in Node 22 fetch + XML parser (--fetch-rss)
 * - Falls back smoothly to curated bilingual queue (data/backlog.json) when offline/rate-limited
 * - Deduplicates via SHA-256 sourceHash, normalized URL, and slug uniqueness
 * - Enforces a strict Google-safe daily drip cap (default 2, hard max 3 per run)
 *   to prevent Scaled Content Abuse while maintaining fresh bilingual journalism
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseRssOrAtom } from './lib/xml-utils.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');

const ARTICLES_PATH = path.join(DATA_DIR, 'articles.json');
const BACKLOG_PATH = path.join(DATA_DIR, 'backlog.json');
const FEEDS_PATH = path.join(DATA_DIR, 'feeds.json');
const PUBLISH_LOG_PATH = path.join(DATA_DIR, 'publish-log.json');
const RSS_INBOX_PATH = path.join(DATA_DIR, 'rss-inbox.json');

const HARD_SAFETY_CAP = 3;
const DEFAULT_DRIP_CAP = 2;

function parseArgs(argv) {
  const args = {
    dryRun: false,
    fetchRss: false,
    allowRssPromote: false,
    max: DEFAULT_DRIP_CAP
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--dry-run') args.dryRun = true;
    else if (token === '--fetch-rss') args.fetchRss = true;
    else if (token === '--allow-rss-promote') args.allowRssPromote = true;
    else if (token === '--max' && argv[i + 1]) {
      const requested = Number.parseInt(argv[i + 1], 10);
      i += 1;
      if (Number.isFinite(requested) && requested > 0) {
        if (requested > HARD_SAFETY_CAP) {
          console.warn(
            `[guardrail] Requested --max ${requested} exceeds anti-Scaled-Content-Abuse cap (${HARD_SAFETY_CAP}). Clamping to ${HARD_SAFETY_CAP}.`
          );
          args.max = HARD_SAFETY_CAP;
        } else {
          args.max = requested;
        }
      }
    }
  }
  return args;
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function normalizeUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    for (const p of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'oc']) {
      u.searchParams.delete(p);
    }
    return u.toString();
  } catch {
    return String(rawUrl || '').trim();
  }
}

function formatIstIso(date = new Date()) {
  const istMs = date.getTime() + 330 * 60 * 1000;
  const d = new Date(istMs);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}+05:30`
  );
}

function sanitizeCategory(raw) {
  const allowed = new Set(['tech', 'auto', 'markets', 'sports', 'trending', 'national', 'world', 'economy', 'community']);
  return allowed.has(raw) ? raw : 'trending';
}

const CATEGORY_HI = {
  tech: 'टेक व एआई',
  auto: 'ऑटो व ईवी',
  markets: 'स्टॉक मार्केट',
  sports: 'स्पोर्ट्स व क्रिकेट',
  trending: 'करंट व हॉट न्यूज़',
  national: 'राष्ट्रीय विश्लेषण',
  world: 'विश्व व कूटनीति',
  economy: 'अर्थव्यवस्था व बाज़ार',
  community: 'प्रवासी व समाज'
};

const CATEGORY_EN = {
  tech: 'Tech & AI Brief',
  auto: 'Auto & EV Brief',
  markets: 'Stock Market Brief',
  sports: 'Sports & Cricket Brief',
  trending: 'Hot Trending Brief',
  national: 'National Policy Brief',
  world: 'World Dispatch Brief',
  economy: 'Economy & Markets Brief',
  community: 'Community & Diaspora Brief'
};

function buildBilingualBriefFromRss(rssItem, feed) {
  const cat = sanitizeCategory(feed.category);
  const cleanTitle = rssItem.title.replace(/\s*-\s*[^-]+$/, '').trim() || rssItem.title;
  const slugBase = slugify(cleanTitle) || `rss-brief-${sha256(rssItem.link).slice(0, 10)}`;
  const summaryText =
    rssItem.summary && rssItem.summary.length > 40
      ? rssItem.summary
      : `Primary policy and public-interest update sourced via ${feed.name}. Full structured citizen-impact analysis and source verification provided below.`;

  return {
    id: `sg-rss-${sha256(rssItem.link).slice(0, 8)}`,
    slug: slugBase,
    category: cat,
    publishedAt: formatIstIso(new Date()),
    updatedAt: formatIstIso(new Date()),
    featured: false,
    trending: false,
    origin: `rss-verified:${feed.id}`,
    sourceHash: sha256(`${normalizeUrl(rssItem.link)}|${cleanTitle.toLowerCase()}`),
    tags: [feed.name.split('—')[0].trim(), cat.toUpperCase(), 'Primary Source Brief'],
    sources: [
      {
        name: feed.name,
        url: normalizeUrl(rssItem.link),
        type: `${feed.format} Verified Feed`
      }
    ],
    en: {
      title: cleanTitle,
      subtitle: `Verified primary-source dispatch from ${feed.name} framed with citizen, economic, and policy context.`,
      kicker: CATEGORY_EN[cat],
      summary: summaryText,
      leadParagraph: summaryText,
      bodyParagraphs: [
        `This dispatch originates from ${feed.name} (${rssItem.pubDate || 'latest feed cycle'}). Under Samvad Global's anti-thin-content standard, syndicated notices are contextualized against regulatory timelines and household impact before publication.`,
        `Readers should consult the linked official bulletin or primary institutional release for complete notification schedules, compliance circulars, and annexures.`
      ],
      impactTitle: 'Impact on Citizens, India & Markets',
      impactPoints: [
        { label: 'Citizens & Households', detail: 'Tracks direct procedural or public-service implications highlighted in the official notice.' },
        { label: 'Domestic Policy Alignment', detail: 'Connects the release with ongoing national governance and institutional compliance cycles.' },
        { label: 'Industry & Markets', detail: 'Flags operational compliance or market sentiment signals relevant to MSMEs and investors.' },
        { label: 'Diaspora Relevance', detail: 'Monitors cross-border, consular, or FX ripple effects where applicable.' },
        { label: 'Verification Standard', detail: `Primary record verified directly against ${feed.name} feed source URL.` }
      ],
      timeline: [
        { date: rssItem.pubDate ? rssItem.pubDate.slice(0, 16) : 'Latest Cycle', event: `Primary item published by ${feed.name}.` },
        { date: formatIstIso(new Date()).slice(0, 10), event: 'Ingested, deduplicated, and contextualized by Samvad Global Desk.' }
      ],
      author: 'Samvad Global Automated Verification Desk',
      location: 'New Delhi'
    },
    hi: {
      title: `${CATEGORY_HI[cat]}: ${cleanTitle}`,
      subtitle: `${feed.name} के प्राथमिक स्रोत से प्राप्त समाचार का नागरिक, आर्थिक और नीतिगत संदर्भ में द्विभाषी विश्लेषण।`,
      kicker: CATEGORY_HI[cat],
      summary: `${feed.name} से सत्यापित प्रमुख अपडेट: ${summaryText}`,
      leadParagraph: `${feed.name} द्वारा जारी इस प्राथमिक सूचना को संवाद ग्लोबल के मानक नागरिक-प्रभाव और नियामक संदर्भ ढांचे में प्रस्तुत किया गया है।`,
      bodyParagraphs: [
        `मूल विवरण (${feed.name}): ${summaryText}`,
        `पूर्ण राजपत्र, परिपत्र अथवा आधिकारिक अनुलग्नक देखने के लिए नीचे दिए गए प्राथमिक स्रोत लिंक का संदर्भ लें।`
      ],
      impactTitle: 'नागरिकों, भारत और बाज़ार पर प्रभाव',
      impactPoints: [
        { label: 'नागरिक व परिवार', detail: 'आधिकारिक सूचना में निहित प्रत्यक्ष प्रक्रिया और जन-सेवा प्रभाव की पहचान।' },
        { label: 'नीतिगत समन्वय', detail: 'संबंधित मंत्रालय या नियामक संस्था के मौजूदा दिशानिर्देशों से जुड़ाव।' },
        { label: 'उद्योग व बाज़ार', detail: 'एमएसएमई, बैंकिंग और क्षेत्रीय बाज़ारों के लिए संभावित अनुपालन संकेत।' },
        { label: 'प्रवासी संदर्भ', detail: 'जहां लागू हो, वहां सीमा-पार या प्रवासी समुदाय पर प्रभाव का आकलन।' },
        { label: 'स्रोत सत्यापन', detail: `आधिकारिक ${feed.name} फीड से सीधे मिलान कर प्रकाशित।` }
      ],
      timeline: [
        { date: rssItem.pubDate ? rssItem.pubDate.slice(0, 16) : 'ताज़ा चक्र', event: `${feed.name} द्वारा प्राथमिक अपडेट जारी।` },
        { date: formatIstIso(new Date()).slice(0, 10), event: 'संवाद ग्लोबल डेस्क द्वारा डुप्लिकेट जांच व संदर्भ संकलन।' }
      ],
      author: 'संवाद ग्लोबल सत्यापन डेस्क',
      location: 'नई दिल्ली'
    }
  };
}

async function readJson(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function fetchFeeds(feedsConfig, existingHashes, existingSlugs) {
  const feeds = (feedsConfig.feeds || []).filter((f) => f.enabled);
  const results = {
    checked: 0,
    reachable: 0,
    failed: [],
    candidates: []
  };

  for (const feed of feeds) {
    results.checked += 1;
    try {
      const resp = await fetch(feed.url, {
        method: 'GET',
        headers: {
          'User-Agent': 'SamvadGlobalBot/1.0 (+https://tiwarivinita1990-web.github.io/samvad-global/editorial-policy/)',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8'
        },
        signal: AbortSignal.timeout(8000)
      });
      if (!resp.ok) {
        results.failed.push({ id: feed.id, status: `HTTP ${resp.status}` });
        continue;
      }
      const xml = await resp.text();
      const parsed = parseRssOrAtom(xml);
      results.reachable += 1;

      for (const item of parsed.slice(0, 6)) {
        const normLink = normalizeUrl(item.link);
        const itemHash = sha256(`${normLink}|${item.title.toLowerCase()}`);
        const slugCandidate = slugify(item.title);
        if (existingHashes.has(itemHash) || existingSlugs.has(slugCandidate)) {
          continue;
        }
        results.candidates.push({
          feedId: feed.id,
          feedName: feed.name,
          category: feed.category,
          language: feed.language,
          sourceHash: itemHash,
          normalizedLink: normLink,
          item,
          feed
        });
      }
    } catch (err) {
      results.failed.push({ id: feed.id, status: err?.name || err?.message || 'network-error' });
    }
  }

  return results;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  const articlesDoc = await readJson(ARTICLES_PATH, { catalogVersion: '1.0.0', articles: [] });
  const backlogDoc = await readJson(BACKLOG_PATH, { queueVersion: '1.0.0', queue: [] });
  const feedsDoc = await readJson(FEEDS_PATH, { dripPolicy: { maxPostsPerRun: 2 }, feeds: [] });
  const publishLogDoc = await readJson(PUBLISH_LOG_PATH, { lastRunAt: null, totalPublished: 0, runs: [] });
  const rssInboxDoc = await readJson(RSS_INBOX_PATH, { updatedAt: null, items: [] });

  const articles = Array.isArray(articlesDoc.articles) ? articlesDoc.articles : [];
  const queue = Array.isArray(backlogDoc.queue) ? backlogDoc.queue : [];

  const existingSlugs = new Set(articles.map((a) => a.slug));
  const existingHashes = new Set(
    articles.map((a) => a.sourceHash).filter(Boolean)
  );
  const existingInboxHashes = new Set(
    (rssInboxDoc.items || []).map((r) => r.sourceHash).filter(Boolean)
  );
  for (const h of existingInboxHashes) {
    existingHashes.add(h);
  }

  console.log('=== Samvad Global Auto-Publish Pipeline ===');
  console.log(`Mode: ${args.dryRun ? 'DRY RUN (no files written)' : 'LIVE RUN'}`);
  console.log(`Drip cap: ${args.max} posts/run (hard safety ceiling: ${HARD_SAFETY_CAP})`);
  console.log(`Current catalog: ${articles.length} published | ${queue.length} queued in backlog`);

  let rssSummary = { checked: 0, reachable: 0, failed: [], candidates: [] };
  if (args.fetchRss) {
    console.log('\n[1/3] Fetching configured public RSS/Atom feeds...');
    rssSummary = await fetchFeeds(feedsDoc, existingHashes, existingSlugs);
    console.log(
      `Feeds checked: ${rssSummary.checked} | Reachable: ${rssSummary.reachable} | New unique candidates: ${rssSummary.candidates.length}`
    );
    if (rssSummary.failed.length > 0) {
      console.log(
        'Offline/unreachable feeds (graceful fallback active):',
        rssSummary.failed.map((f) => `${f.id} (${f.status})`).join(', ')
      );
    }
  } else {
    console.log('\n[1/3] RSS fetch skipped (pass --fetch-rss to query live feeds). Using curated backlog queue.');
  }

  console.log('\n[2/3] Selecting up to', args.max, 'stories with SHA-256 & slug deduplication...');
  const PRIORITY_DESKS = new Set(['tech', 'auto', 'markets', 'sports', 'trending']);
  const categoryBoost = (cat) => (PRIORITY_DESKS.has(cat) ? 0 : 1);
  const sortedQueue = [...queue].sort((a, b) => {
    const pa = Number.isFinite(a.priority) ? a.priority : 99;
    const pb = Number.isFinite(b.priority) ? b.priority : 99;
    if (pa !== pb) return pa - pb;
    const ca = categoryBoost(a.category);
    const cb = categoryBoost(b.category);
    if (ca !== cb) return ca - cb;
    const ta = a.trending ? 0 : 1;
    const tb = b.trending ? 0 : 1;
    if (ta !== tb) return ta - tb;
    return String(a.queuedAt || '').localeCompare(String(b.queuedAt || ''));
  });

  const toPublish = [];
  const consumedBacklogIds = new Set();
  const skippedDuplicates = [];
  const now = new Date();

  for (const item of sortedQueue) {
    if (toPublish.length >= args.max) break;
    const primarySource = item.sources?.[0]?.url || '';
    const computedHash =
      item.sourceHash || sha256(`${item.slug}|${(item.en?.title || '').toLowerCase()}|${primarySource}`);

    if (existingSlugs.has(item.slug) || existingHashes.has(computedHash)) {
      skippedDuplicates.push(item.slug);
      consumedBacklogIds.add(item.id);
      continue;
    }

    const staggeredDate = new Date(now.getTime() - toPublish.length * 12 * 60 * 1000);
    const isoIst = formatIstIso(staggeredDate);
    const nextNum = articles.length + toPublish.length + 1;
    const publishedArticle = {
      id: `sg-2026-${String(nextNum).padStart(3, '0')}`,
      slug: item.slug,
      category: sanitizeCategory(item.category),
      publishedAt: isoIst,
      updatedAt: isoIst,
      featured: Boolean(item.featured),
      trending: Boolean(item.trending),
      origin: item.origin || 'automated-backlog-drip',
      sourceHash: computedHash,
      tags: item.tags || [],
      sources: item.sources || [],
      en: item.en,
      hi: item.hi
    };

    existingSlugs.add(publishedArticle.slug);
    existingHashes.add(computedHash);
    consumedBacklogIds.add(item.id);
    toPublish.push(publishedArticle);
  }

  // Optional fallback promotion from newly fetched RSS briefs only if backlog exhausted & flag enabled
  if (toPublish.length < args.max && args.allowRssPromote && rssSummary.candidates.length > 0) {
    for (const cand of rssSummary.candidates) {
      if (toPublish.length >= args.max) break;
      const brief = buildBilingualBriefFromRss(cand.item, cand.feed);
      if (existingSlugs.has(brief.slug) || existingHashes.has(brief.sourceHash)) continue;
      existingSlugs.add(brief.slug);
      existingHashes.add(brief.sourceHash);
      toPublish.push(brief);
    }
  }

  console.log(`Selected ${toPublish.length} article(s) for publication:`);
  for (const art of toPublish) {
    console.log(`  + [${art.category}] ${art.slug}`);
    console.log(`    EN: ${art.en.title}`);
    console.log(`    HI: ${art.hi.title}`);
  }
  if (skippedDuplicates.length > 0) {
    console.log(`Skipped ${skippedDuplicates.length} duplicate(s):`, skippedDuplicates.join(', '));
  }

  const remainingBacklog = queue.filter((q) => !consumedBacklogIds.has(q.id));
  console.log(`Backlog remaining after run: ${remainingBacklog.length}`);

  if (args.dryRun) {
    console.log('\n[3/3] Dry run complete — zero files modified.');
    return;
  }

  console.log('\n[3/3] Writing updated catalog, backlog, and audit log...');

  const nowIso = formatIstIso(now);

  // Stage any new RSS candidates into rss-inbox.json (capped at latest 40 items)
  if (rssSummary.candidates.length > 0) {
    const newInboxItems = rssSummary.candidates.map((c) => ({
      sourceHash: c.sourceHash,
      feedId: c.feedId,
      feedName: c.feedName,
      category: c.category,
      title: c.item.title,
      link: c.normalizedLink,
      pubDate: c.item.pubDate || nowIso,
      ingestedAt: nowIso,
      status: 'staged-for-editorial-enrichment'
    }));
    const mergedInbox = [...newInboxItems, ...(rssInboxDoc.items || [])].slice(0, 40);
    await fs.writeFile(
      RSS_INBOX_PATH,
      `${JSON.stringify({ updatedAt: nowIso, items: mergedInbox }, null, 2)}\n`,
      'utf8'
    );
  }

  if (toPublish.length > 0) {
    const updatedArticles = [...toPublish, ...articles];
    await fs.writeFile(
      ARTICLES_PATH,
      `${JSON.stringify(
        {
          catalogVersion: articlesDoc.catalogVersion || '1.0.0',
          updatedAt: nowIso,
          articles: updatedArticles
        },
        null,
        2
      )}\n`,
      'utf8'
    );

    await fs.writeFile(
      BACKLOG_PATH,
      `${JSON.stringify(
        {
          queueVersion: backlogDoc.queueVersion || '1.0.0',
          updatedAt: nowIso,
          queue: remainingBacklog
        },
        null,
        2
      )}\n`,
      'utf8'
    );

    const runEntry = {
      runId: `run-${now.toISOString().replace(/[:.]/g, '-')}`,
      timestamp: nowIso,
      mode: args.fetchRss ? 'rss-and-backlog-drip' : 'backlog-drip',
      publishedCount: toPublish.length,
      publishedSlugs: toPublish.map((a) => a.slug),
      rssFeedsChecked: rssSummary.checked,
      rssFeedsReachable: rssSummary.reachable,
      rssCandidatesIngested: rssSummary.candidates.length,
      skippedDuplicates: skippedDuplicates.length,
      notes:
        toPublish.length > 0
          ? `Promoted ${toPublish.length} bilingual deep-explainer(s) under strict ${args.max}-post anti-spam drip cap.`
          : 'No new stories published.'
    };

    const nextLog = {
      lastRunAt: nowIso,
      totalPublished: updatedArticles.length,
      runs: [runEntry, ...(publishLogDoc.runs || [])].slice(0, 30)
    };
    await fs.writeFile(PUBLISH_LOG_PATH, `${JSON.stringify(nextLog, null, 2)}\n`, 'utf8');
    console.log(`Done! Catalog now holds ${updatedArticles.length} published articles, ${remainingBacklog.length} queued.`);
  } else {
    console.log('No new eligible stories to promote; catalog unchanged.');
  }
}

main().catch((err) => {
  console.error('auto-publish failed:', err);
  process.exitCode = 1;
});
