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

  function setupTcoAndSpecComparator() {
    const box = document.getElementById('sg-tco-widget');
    if (!box) return;

    const presets = {
      suv15: {
        dailyKm: 45,
        petrolPrice: 105,
        elecRate: 8,
        evOnRoad: 1750000,
        iceOnRoad: 1580000,
        hybridOnRoad: 1890000,
        petrolKmpl: 15,
        hybridKmpl: 23.5,
        evKmPerKwh: 6.8
      },
      hatch10: {
        dailyKm: 35,
        petrolPrice: 105,
        elecRate: 8,
        evOnRoad: 1090000,
        iceOnRoad: 890000,
        hybridOnRoad: 1180000,
        petrolKmpl: 18.5,
        hybridKmpl: 26,
        evKmPerKwh: 7.5
      },
      commuter: {
        dailyKm: 70,
        petrolPrice: 105,
        elecRate: 7.5,
        evOnRoad: 1950000,
        iceOnRoad: 1650000,
        hybridOnRoad: 2050000,
        petrolKmpl: 14.5,
        hybridKmpl: 24,
        evKmPerKwh: 6.6
      }
    };

    const elDaily = document.getElementById('tco-daily-km');
    const elFuel = document.getElementById('tco-fuel-price');
    const elEvPrice = document.getElementById('tco-ev-price');
    const elIcePrice = document.getElementById('tco-ice-price');
    const elHybPrice = document.getElementById('tco-hyb-price');
    const elPreset = document.getElementById('tco-segment');
    const specSelect = document.getElementById('sg-spec-matchup');
    const specBody = document.getElementById('sg-spec-tbody');

    const formatInrShort = (val) => `₹${Math.round(val).toLocaleString('en-IN')}`;

    function computeTco() {
      const dailyKm = Math.max(5, parseFloat(elDaily?.value) || 45);
      const petrolPrice = Math.max(50, parseFloat(elFuel?.value) || 105);
      const elecRate = 8.0;
      const seg = presets[elPreset?.value] || presets.suv15;
      const evOnRoad = Math.max(300000, parseFloat(elEvPrice?.value) || seg.evOnRoad);
      const iceOnRoad = Math.max(300000, parseFloat(elIcePrice?.value) || seg.iceOnRoad);
      const hybOnRoad = Math.max(300000, parseFloat(elHybPrice?.value) || seg.hybridOnRoad);

      const km5y = dailyKm * 365 * 5;
      const evEnergy5y = (km5y / seg.evKmPerKwh) * elecRate;
      const evMaint5y = 26000;
      const evTotal = evOnRoad + evEnergy5y + evMaint5y;

      const iceFuel5y = (km5y / seg.petrolKmpl) * petrolPrice;
      const iceMaint5y = 68000;
      const iceTotal = iceOnRoad + iceFuel5y + iceMaint5y;

      const hybFuel5y = (km5y / seg.hybridKmpl) * petrolPrice;
      const hybMaint5y = 56000;
      const hybTotal = hybOnRoad + hybFuel5y + hybMaint5y;

      const evRunCostPerKm = (elecRate / seg.evKmPerKwh).toFixed(2);
      const iceRunCostPerKm = (petrolPrice / seg.petrolKmpl).toFixed(2);
      const hybRunCostPerKm = (petrolPrice / seg.hybridKmpl).toFixed(2);

      const outEvVal = document.getElementById('tco-ev-val');
      const outIceVal = document.getElementById('tco-ice-val');
      const outHybVal = document.getElementById('tco-hyb-val');
      const outEvSub = document.getElementById('tco-ev-sub');
      const outIceSub = document.getElementById('tco-ice-sub');
      const outHybSub = document.getElementById('tco-hyb-sub');
      const outVerdict = document.getElementById('tco-verdict-box');

      if (outEvVal) outEvVal.textContent = formatInrShort(evTotal);
      if (outIceVal) outIceVal.textContent = formatInrShort(iceTotal);
      if (outHybVal) outHybVal.textContent = formatInrShort(hybTotal);

      if (outEvSub) {
        outEvSub.textContent =
          pageLang === 'hi'
            ? `₹${evRunCostPerKm}/किमी बिजली + ₹26k रखरखाव`
            : `₹${evRunCostPerKm}/km power + ₹26k service`;
      }
      if (outIceSub) {
        outIceSub.textContent =
          pageLang === 'hi'
            ? `₹${iceRunCostPerKm}/किमी पेट्रोल + ₹68k सर्विस`
            : `₹${iceRunCostPerKm}/km fuel + ₹68k service`;
      }
      if (outHybSub) {
        outHybSub.textContent =
          pageLang === 'hi'
            ? `₹${hybRunCostPerKm}/किमी हाइब्रिड + ₹56k सर्विस`
            : `₹${hybRunCostPerKm}/km hybrid + ₹56k service`;
      }

      const evVsIceDiff = iceTotal - evTotal;
      const monthlyFuelSaving = ((dailyKm * 30) * (parseFloat(iceRunCostPerKm) - parseFloat(evRunCostPerKm)));
      const pricePremium = Math.max(0, evOnRoad - iceOnRoad);
      const breakEvenMonths = monthlyFuelSaving > 0 ? Math.ceil(pricePremium / monthlyFuelSaving) : 0;

      if (outVerdict) {
        if (evVsIceDiff > 0) {
          outVerdict.innerHTML =
            pageLang === 'hi'
              ? `<strong>निर्णय (${Math.round(km5y).toLocaleString('en-IN')} किमी / 5 वर्ष):</strong> EV कुल खर्च में पेट्रोल SUV से <strong>${formatInrShort(evVsIceDiff)} सस्ती</strong> पड़ेगी। अतिरिक्त खरीद कीमत मात्र <strong>${breakEvenMonths} महीने</strong> में वसूल होगी।`
              : `<strong>5-Year Verdict (${Math.round(km5y).toLocaleString('en-IN')} km):</strong> EV saves <strong>${formatInrShort(evVsIceDiff)}</strong> vs Petrol over 5 years; upfront EV premium recovers in <strong>${breakEvenMonths} months</strong>.`;
        } else {
          outVerdict.innerHTML =
            pageLang === 'hi'
              ? `<strong>निर्णय:</strong> आपकी कम दैनिक दूरी (${dailyKm} किमी/दिन) पर पेट्रोल या हाइब्रिड <strong>${formatInrShort(Math.abs(evVsIceDiff))} अधिक किफायती</strong> है।`
              : `<strong>5-Year Verdict:</strong> At ${dailyKm} km/day, Petrol/Hybrid remains cheaper by <strong>${formatInrShort(Math.abs(evVsIceDiff))}</strong> over 5 years.`;
        }
      }
    }

    const specMatchups = {
      'auto-suv': {
        colsEn: ['Spec', 'Tata Curvv.ev / Nexon 45', 'Hyundai Creta Petrol', 'Grand Vitara Strong Hybrid'],
        colsHi: ['विशेषता', 'Tata Nexon.ev / Curvv 45', 'Hyundai Creta पेट्रोल', 'Grand Vitara स्ट्रॉन्ग हाइब्रिड'],
        rows: [
          ['Real Range / Mileage', '365–420 km / charge', '14.5 km/l city-highway', '23.8 km/l mixed'],
          ['Running Cost (₹/km)', '₹1.18 / km', '₹7.24 / km', '₹4.41 / km'],
          ['Fast Charge / Refuel', '40 min (10–80% DC)', '4 min Pump', '4 min Pump'],
          ['Safety & ADAS', '5-Star BNCAP + Level 2 ADAS', 'Level 2 ADAS + 6 Airbags', '4-Star + 6 Airbags'],
          ['Best Buyer Profile', '40+ km/day Home Charging', 'Long Highway / Single Car', 'High City Run, Zero Range Anxiety']
        ]
      },
      'tech-phone': {
        colsEn: ['Spec', 'OnePlus 13R / 13 India', 'Google Pixel 9a / 9', 'Apple iPhone 16e / 16'],
        colsHi: ['विशेषता', 'OnePlus 13 / 13R', 'Google Pixel 9a / 9', 'Apple iPhone 16 / 16e'],
        rows: [
          ['India Launch Band', '₹42,999 – ₹69,999', '₹49,999 – ₹74,999', '₹59,900 – ₹79,900'],
          ['On-Device AI Engine', 'Snapdragon 8 Gen 3/Elite NPU', 'Tensor G4 Gemini Nano', 'A18 16-Core Neural Engine'],
          ['Battery & Charging', '6000mAh • 100W (Charger Incl.)', '5100mAh • 23W Wired', '4005mAh • 20W USB-C'],
          ['OS Update Promise', '4 Yrs OS + 6 Yrs Security', '7 Yrs OS & Feature Drops', '5–6 Yrs iOS Support'],
          ['India Service Verdict', 'Fastest Service + Best Charging', 'Cleanest AI Camera & Software', 'Highest Resale Value After 3 Yrs']
        ]
      }
    };

    function renderSpecTable() {
      if (!specSelect || !specBody) return;
      const m = specMatchups[specSelect.value] || specMatchups['auto-suv'];
      const thead = document.getElementById('sg-spec-thead');
      const cols = pageLang === 'hi' ? m.colsHi : m.colsEn;
      if (thead) {
        thead.innerHTML = `<tr>${cols.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr>`;
      }
      specBody.innerHTML = m.rows
        .map((r) => `<tr>${r.map((cell, idx) => (idx === 0 ? `<td><strong>${escapeHtml(cell)}</strong></td>` : `<td>${escapeHtml(cell)}</td>`)).join('')}</tr>`)
        .join('');
    }

    if (elPreset) {
      elPreset.addEventListener('change', () => {
        const p = presets[elPreset.value];
        if (!p) return;
        elDaily.value = p.dailyKm;
        elFuel.value = p.petrolPrice;
        elEvPrice.value = p.evOnRoad;
        elIcePrice.value = p.iceOnRoad;
        elHybPrice.value = p.hybridOnRoad;
        computeTco();
      });
    }

    [elDaily, elFuel, elEvPrice, elIcePrice, elHybPrice].forEach((el) => {
      if (el) el.addEventListener('input', computeTco);
    });
    if (specSelect) specSelect.addEventListener('change', renderSpecTable);

    computeTco();
    renderSpecTable();
  }

  document.addEventListener('DOMContentLoaded', () => {
    setupBookmarks();
    setupSearch();
    setupCategoryFilters();
    setupReadingProgress();
    setupCopyLink();
    setupContactForm();
    setupTcoAndSpecComparator();
  });
})();
