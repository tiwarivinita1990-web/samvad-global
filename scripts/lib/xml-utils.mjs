/**
 * Zero-dependency XML/RSS/Atom parser and XML escaping helpers
 * Built for Samvad Global automated news ingestion and feed generation.
 */

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  copy: '©',
  reg: '®'
};

export function decodeHtmlEntities(input = '') {
  if (!input) return '';
  return String(input)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-zA-Z]+);/g, (full, name) => NAMED_ENTITIES[name] ?? full);
}

export function stripHtml(input = '') {
  if (!input) return '';
  return decodeHtmlEntities(input)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeXml(input = '') {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function extractTag(block, tagNames) {
  for (const tag of tagNames) {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
    const match = block.match(regex);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return '';
}

function extractAtomLink(block) {
  const linkTags = [...block.matchAll(/<link\b([^>]*?)(?:\/>|>([\s\S]*?)<\/link>)/gi)];
  for (const m of linkTags) {
    const attrs = m[1] || '';
    const inner = (m[2] || '').trim();
    if (inner && /^https?:\/\//i.test(inner)) return inner;
    const relMatch = attrs.match(/rel=["']([^"']+)["']/i);
    const hrefMatch = attrs.match(/href=["']([^"']+)["']/i);
    if (hrefMatch && (!relMatch || relMatch[1] === 'alternate')) {
      return decodeHtmlEntities(hrefMatch[1]);
    }
  }
  return '';
}

export function parseRssOrAtom(xmlText = '') {
  const text = String(xmlText || '');
  const items = [];

  const rssItems = [...text.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)];
  if (rssItems.length > 0) {
    for (const match of rssItems) {
      const block = match[1];
      const title = stripHtml(extractTag(block, ['title']));
      const rawLink = extractTag(block, ['link', 'guid']);
      const link = decodeHtmlEntities(rawLink).trim();
      const guid = stripHtml(extractTag(block, ['guid'])) || link;
      const pubDate = stripHtml(extractTag(block, ['pubDate', 'dc:date', 'published', 'updated']));
      const summary = stripHtml(extractTag(block, ['description', 'content:encoded', 'summary']));
      if (title && link) {
        items.push({ title, link, guid, pubDate, summary });
      }
    }
    return items;
  }

  const atomEntries = [...text.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)];
  for (const match of atomEntries) {
    const block = match[1];
    const title = stripHtml(extractTag(block, ['title']));
    const link = extractAtomLink(block);
    const guid = stripHtml(extractTag(block, ['id'])) || link;
    const pubDate = stripHtml(extractTag(block, ['published', 'updated']));
    const summary = stripHtml(extractTag(block, ['summary', 'content']));
    if (title && link) {
      items.push({ title, link, guid, pubDate, summary });
    }
  }

  return items;
}
