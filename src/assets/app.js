/**
 * Samvad Global — Client-Side Editorial Interactions
 * Handles:
 * - Instant Bilingual Search Modal (Ctrl/Cmd+K or button) using search-index.json
 * - Persistent Read-Later / Bookmarks Drawer (localStorage)
 * - Category & Language View Filtering on Frontpage / Editions
 * - Reading Progress indicator on Article pages
 * - Copy-Link feedback & Automation Roadmap filter controls
 */

(() => {
  const STORAGE_KEY = 'samvad_saved_articles_v1';
  const rootPath = document.documentElement.dataset.root || './';
  const pageLang = document.documentElement.lang === 'hi' ? 'hi' : 'en';

  let cachedIndex = null;

  function showToast(msg) {
    const toast = document.getElementById('sg-toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('is-visible');
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 2200);
  }

  function getSavedSlugs() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function setSavedSlugs(slugs) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...new Set(slugs)]));
    } catch {
      // Ignore storage quota failures
    }
  }

  async function loadSearchIndex() {
    if (cachedIndex) return cachedIndex;
    try {
      const resp = await fetch(`${rootPath}search-index.json`);
      if (!resp.ok) return [];
      const data = await resp.json();
      cachedIndex = Array.isArray(data.items) ? data.items : [];
      return cachedIndex;
    } catch {
      return [];
    }
  }

  function syncBookmarkUI() {
    const saved = new Set(getSavedSlugs());
    const countEl = document.getElementById('sg-saved-count');
    if (countEl) countEl.textContent = String(saved.size);

    document.querySelectorAll('[data-bookmark-slug]').forEach((btn) => {
      const slug = btn.getAttribute('data-bookmark-slug');
      const isSaved = saved.has(slug);
      btn.classList.toggle('is-saved', isSaved);
      btn.setAttribute('aria-pressed', isSaved ? 'true' : 'false');
      const labelEl = btn.querySelector('[data-bookmark-label]');
      if (labelEl) {
        labelEl.textContent =
          pageLang === 'hi'
            ? isSaved
              ? 'सहेजा गया'
              : 'सहेजें'
            : isSaved
            ? 'Saved'
            : 'Save';
      }
    });
  }

  async function renderBookmarkDrawer() {
    const body = document.getElementById('sg-bookmark-list');
    if (!body) return;
    const saved = getSavedSlugs();
    if (saved.length === 0) {
      body.innerHTML = `<p style="color: var(--ink-muted); font-size: 0.92rem;">${
        pageLang === 'hi'
          ? 'अभी कोई लेख सहेजा नहीं गया है। किसी भी विश्लेषण कार्ड पर "सहेजें" दबाएं।'
          : 'No stories saved yet. Click "Save" on any explainer to keep it in your reading list.'
      }</p>`;
      return;
    }

    const index = await loadSearchIndex();
    const bySlug = new Map(index.map((item) => [item.slug, item]));
    body.innerHTML = '';

    for (const slug of saved) {
      const item = bySlug.get(slug);
      const card = document.createElement('div');
      card.className = 'search-result-card';

      if (!item) {
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
            <a href="${rootPath}${pageLang}/news/${slug}/" style="font-weight:700;">${slug}</a>
            <button type="button" class="bookmark-btn is-saved" data-remove-slug="${slug}">Remove</button>
          </div>`;
      } else {
        card.innerHTML = `
          <div class="kicker" style="margin-bottom:0.2rem;">${item.categoryLabelEn} • ${item.categoryLabelHi}</div>
          <div class="search-result-card__title">
            <a href="${rootPath}${pageLang === 'hi' ? 'hi' : 'en'}/news/${item.slug}/">
              ${pageLang === 'hi' ? item.hiTitle : item.enTitle}
            </a>
          </div>
          <p style="margin:0 0 0.6rem;font-size:0.84rem;color:var(--ink-muted);">
            ${pageLang === 'hi' ? item.enTitle : item.hiTitle}
          </p>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
            <span class="lang-links-inline">
              <a class="lang-chip" href="${rootPath}en/news/${item.slug}/">EN</a>
              <a class="lang-chip lang-chip--hi" href="${rootPath}hi/news/${item.slug}/">हिंदी</a>
            </span>
            <button type="button" class="bookmark-btn is-saved" data-remove-slug="${item.slug}">
              ${pageLang === 'hi' ? 'हटाएं' : 'Remove'}
            </button>
          </div>`;
      }
      body.appendChild(card);
    }

    body.querySelectorAll('[data-remove-slug]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-remove-slug');
        const next = getSavedSlugs().filter((s) => s !== target);
        setSavedSlugs(next);
        syncBookmarkUI();
        renderBookmarkDrawer();
        showToast(pageLang === 'hi' ? 'पठन सूची से हटाया गया' : 'Removed from reading list');
      });
    });
  }

  function setupBookmarks() {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-bookmark-slug]');
      if (!btn) return;
      const slug = btn.getAttribute('data-bookmark-slug');
      const current = getSavedSlugs();
      const exists = current.includes(slug);
      const next = exists ? current.filter((s) => s !== slug) : [slug, ...current];
      setSavedSlugs(next);
      syncBookmarkUI();
      if (document.getElementById('sg-drawer-backdrop')?.classList.contains('is-open')) {
        renderBookmarkDrawer();
      }
      showToast(
        exists
          ? pageLang === 'hi'
            ? 'लेख सूची से हटाया गया'
            : 'Removed from saved stories'
          : pageLang === 'hi'
          ? 'पठन सूची में सहेजा गया'
          : 'Saved to reading list'
      );
    });

    const openBtn = document.getElementById('sg-open-bookmarks');
    const closeBtn = document.getElementById('sg-close-bookmarks');
    const backdrop = document.getElementById('sg-drawer-backdrop');

    if (openBtn && backdrop) {
      openBtn.addEventListener('click', () => {
        backdrop.classList.add('is-open');
        backdrop.setAttribute('aria-hidden', 'false');
        renderBookmarkDrawer();
      });
    }

    if (closeBtn && backdrop) {
      closeBtn.addEventListener('click', () => {
        backdrop.classList.remove('is-open');
        backdrop.setAttribute('aria-hidden', 'true');
      });
    }

    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          backdrop.classList.remove('is-open');
          backdrop.setAttribute('aria-hidden', 'true');
        }
      });
    }

    syncBookmarkUI();
  }

  function setupSearch() {
    const openBtn = document.getElementById('sg-open-search');
    const closeBtn = document.getElementById('sg-close-search');
    const backdrop = document.getElementById('sg-search-backdrop');
    const input = document.getElementById('sg-search-input');
    const resultsEl = document.getElementById('sg-search-results');

    if (!backdrop || !input || !resultsEl) return;

    async function runSearch(query) {
      const items = await loadSearchIndex();
      const q = query.trim().toLowerCase();
      const filtered = q
        ? items.filter((item) => {
            const haystack = [
              item.enTitle,
              item.hiTitle,
              item.enSummary,
              item.hiSummary,
              item.categoryLabelEn,
              item.categoryLabelHi,
              ...(item.tags || [])
            ]
              .join(' ')
              .toLowerCase();
            return haystack.includes(q);
          })
        : items.slice(0, 6);

      resultsEl.innerHTML = '';
      if (filtered.length === 0) {
        resultsEl.innerHTML = `<p style="color:var(--ink-muted);margin:0.5rem 0;">${
          pageLang === 'hi'
            ? 'कोई मेल खाता लेख नहीं मिला। कोई अन्य विषय खोजें।'
            : 'No matching stories found. Try UPI, AI, CBAM, NRI, or Solar.'
        }</p>`;
        return;
      }

      for (const item of filtered.slice(0, 12)) {
        const card = document.createElement('article');
        card.className = 'search-result-card';
        card.innerHTML = `
          <div class="kicker" style="margin-bottom:0.2rem;">${item.categoryLabelEn} • ${item.categoryLabelHi} • ${item.readMinutes} min</div>
          <h3 class="search-result-card__title">
            <a href="${rootPath}${pageLang}/news/${item.slug}/">${pageLang === 'hi' ? item.hiTitle : item.enTitle}</a>
          </h3>
          <p style="margin:0 0 0.55rem;font-size:0.86rem;color:var(--ink-secondary);">${
            pageLang === 'hi' ? item.enTitle : item.hiTitle
          }</p>
          <div class="lang-links-inline">
            <a class="lang-chip" href="${rootPath}en/news/${item.slug}/">Read English</a>
            <a class="lang-chip lang-chip--hi" href="${rootPath}hi/news/${item.slug}/">हिंदी में पढ़ें</a>
          </div>
        `;
        resultsEl.appendChild(card);
      }
    }

    function openSearch() {
      backdrop.classList.add('is-open');
      backdrop.setAttribute('aria-hidden', 'false');
      input.focus();
      runSearch(input.value);
    }

    function closeSearch() {
      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
    }

    if (openBtn) openBtn.addEventListener('click', openSearch);
    if (closeBtn) closeBtn.addEventListener('click', closeSearch);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeSearch();
    });
    input.addEventListener('input', () => runSearch(input.value));

    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSearch();
      } else if (e.key === 'Escape') {
        closeSearch();
        document.getElementById('sg-drawer-backdrop')?.classList.remove('is-open');
      }
    });
  }

  function setupCategoryFilters() {
    const tabs = document.querySelectorAll('[data-filter-category]');
    const cards = document.querySelectorAll('[data-story-card]');
    if (tabs.length === 0 || cards.length === 0) return;

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.getAttribute('data-filter-category');
        tabs.forEach((t) => t.classList.toggle('is-active', t === tab));
        cards.forEach((card) => {
          const cat = card.getAttribute('data-category');
          const visible = target === 'all' || cat === target;
          card.classList.toggle('is-hidden', !visible);
        });
      });
    });
  }

  function setupReadingProgress() {
    const bar = document.getElementById('sg-reading-progress');
    if (!bar) return;
    window.addEventListener(
      'scroll',
      () => {
        const docHeight = document.documentElement.scrollHeight - window.innerHeight;
        const pct = docHeight > 0 ? Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100)) : 0;
        bar.style.width = `${pct.toFixed(1)}%`;
      },
      { passive: true }
    );
  }

  function setupCopyLink() {
    const btn = document.getElementById('sg-copy-link');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        showToast(pageLang === 'hi' ? 'लिंक कॉपी हो गया' : 'Article link copied');
      } catch {
        showToast(pageLang === 'hi' ? 'ब्राउज़र पता बार से कॉपी करें' : 'Copy from address bar');
      }
    });
  }

  function setupContactForm() {
    const form = document.getElementById('sg-contact-form');
    const feedback = document.getElementById('sg-contact-feedback');
    if (!form || !feedback) return;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const name = String(fd.get('name') || '').trim();
      const topic = String(fd.get('topic') || 'Editorial Inquiry');
      const message = String(fd.get('message') || '').trim();
      if (!name || !message) return;
      feedback.textContent = `Draft prepared for ${name} (${topic}). Since Samvad Global is a static transparency site, please send directly to desk@samvadglobal.example or open a GitHub editorial correction issue.`;
      feedback.style.display = 'block';
      showToast('Editorial message ready');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    setupBookmarks();
    setupSearch();
    setupCategoryFilters();
    setupReadingProgress();
    setupCopyLink();
    setupContactForm();
  });
})();
