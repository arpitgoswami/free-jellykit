/* App shell: navigation, dashboard, category pages, tool pages, palette */
(function () {
  const { cats, tools, icon, esc, catById, inCat, byId, addRecent, getRecent, getFavs, toggleFav, isFav, searchTools, store, download, copyText, toast } = JK;

  const view = document.getElementById('view');
  const sidebar = document.getElementById('sidebar');
  const topbar = document.getElementById('topbar');
  const app = document.getElementById('app');
  const paletteEl = document.getElementById('palette');
  const paletteInput = document.getElementById('palette-input');
  const paletteList = document.getElementById('palette-list');
  let cleanup = null;
  let paletteIndex = 0;
  let paletteResults = [];
  let catFilter = '';

  /* ---------------- SEO: per-page title, description, canonical, schema ---------------- */
  const SITE = 'https://arpitgoswami.github.io/free-jellykit/';
  function setMeta(title, description, opts) {
    opts = opts || {};
    const url = SITE + (opts.path || '');
    document.title = title;
    const put = (sel, attr, val) => { const el = document.querySelector(sel); if (el && val) el.setAttribute(attr, val); };
    put('meta[name="description"]', 'content', description);
    put('link[rel="canonical"]', 'href', url);
    put('meta[property="og:title"]', 'content', title);
    put('meta[property="og:description"]', 'content', description);
    put('meta[property="og:url"]', 'content', url);
    put('meta[name="twitter:title"]', 'content', title);
    put('meta[name="twitter:description"]', 'content', description);
    let el = document.getElementById('page-jsonld');
    if (opts.jsonld) {
      if (!el) { el = document.createElement('script'); el.type = 'application/ld+json'; el.id = 'page-jsonld'; document.head.appendChild(el); }
      el.textContent = JSON.stringify(opts.jsonld);
    } else if (el) { el.remove(); }
  }

  /* ---------------- theme ---------------- */
  let theme = store.get('theme', 'light');
  function applyTheme(t) {
    theme = t;
    document.documentElement.dataset.theme = t;
    store.set('theme', t);
    const btn = document.querySelector('[data-theme-toggle]');
    if (btn) btn.innerHTML = icon(t === 'dark' ? 'sun' : 'moon', 17);
  }
  applyTheme(theme);

  /* ---------------- sidebar ---------------- */
  function catCount(id) { return inCat(id).length; }

  function buildSidebar() {
    sidebar.innerHTML =
      '<div class="side-top">' +
        '<a class="brand" href="#/">' +
          '<span class="brand-mark" aria-hidden="true">' +
            '<span style="background:#3554f5"></span><span style="background:#f3b1a8"></span><span style="background:#aee3c6"></span><span style="background:#f6dc84"></span>' +
          '</span>' +
          '<span class="brand-name">Free Jellykit</span>' +
        '</a>' +
        '<button class="side-search" data-search-open aria-label="Search all tools">' + icon('search', 16) + '<span>Search all tools</span><span class="k"><kbd>⌘</kbd><kbd>K</kbd></span></button>' +
      '</div>' +
      '<div class="side-scroll">' +
        '<div class="nav">' +
          '<a class="nav-item" data-nav="home" href="#/">' + icon('home', 18) + ' Home</a>' +
          '<a class="nav-item" data-nav="recent" href="#/recent">' + icon('clock', 18) + ' Recent</a>' +
          '<a class="nav-item" data-nav="favorites" href="#/favorites">' + icon('star', 18) + ' Favorites</a>' +
        '</div>' +
        '<div class="side-label">Tools</div>' +
        '<div class="cat-list">' +
          cats.map((c) => {
            const list = inCat(c.id);
            return '<button class="cat-row" data-cat-row="' + c.id + '">' +
              '<span class="cat-icon" style="background:' + c.color + '">' + icon(c.icon, 15) + '</span>' +
              '<span class="cat-name">' + esc(c.name) + '</span>' +
              '<span class="cat-count">' + list.length + '</span>' +
              '<span class="chev">' + icon('chevron-right', 14) + '</span>' +
            '</button>' +
            '<div class="cat-sub">' +
              list.slice(0, 3).map((t) => '<a href="#/t/' + t.id + '">' + esc(t.name) + '</a>').join('') +
              '<a class="more" href="#/c/' + c.id + '">All ' + list.length + ' →</a>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="side-foot">' +
        '<a class="coffee-btn" href="https://buymeacoffee.com/arpitgoswami" target="_blank" rel="noopener">' + icon('coffee', 15) + ' Buy me a coffee</a>' +
        '<a class="ghost-btn" href="https://github.com/arpitgoswami/free-jellykit" target="_blank" rel="noopener">' + icon('star', 15) + ' Star on GitHub</a>' +
        '<div class="side-links"><a href="#/stats">Stats</a><a href="#/privacy">Privacy</a><a href="#/settings">Settings</a><a href="#/contact">Contact</a></div>' +
      '</div>';

    sidebar.querySelector('[data-search-open]').onclick = openPalette;
    sidebar.querySelectorAll('[data-cat-row]').forEach((row) => {
      row.addEventListener('click', () => {
        const open = row.classList.contains('open');
        sidebar.querySelectorAll('[data-cat-row]').forEach((r) => r.classList.remove('open'));
        if (!open) row.classList.add('open');
        location.hash = '#/c/' + row.dataset.catRow;
      });
    });
  }

  function updateSidebar(route) {
    sidebar.querySelectorAll('[data-nav]').forEach((el) => el.classList.remove('active'));
    if (route.page === 'home') sidebar.querySelector('[data-nav="home"]').classList.add('active');
    if (route.page === 'recent') sidebar.querySelector('[data-nav="recent"]').classList.add('active');
    if (route.page === 'favorites') sidebar.querySelector('[data-nav="favorites"]').classList.add('active');
    sidebar.querySelectorAll('[data-cat-row]').forEach((row) => {
      const on = route.page === 'cat' && route.id === row.dataset.catRow;
      row.classList.toggle('open', !!on);
    });
    app.classList.remove('nav-open');
  }

  /* ---------------- topbar ---------------- */
  function buildTopbar(crumb) {
    topbar.innerHTML =
      '<button class="icon-btn side-toggle" data-side-toggle aria-label="Menu">' + icon('menu', 17) + '</button>' +
      '<div class="crumb">' + crumb + '</div>' +
      '<button class="top-search" data-search-open>' + icon('search', 15) + '<span class="label-txt">Search</span><kbd>⌘</kbd><kbd>K</kbd></button>' +
      '<div class="top-right">' +
        '<span class="pill local" title="Your files never leave this device">Local</span>' +
        '<button class="icon-btn" data-theme-toggle aria-label="Toggle dark mode">' + icon(theme === 'dark' ? 'sun' : 'moon', 17) + '</button>' +
        '<a class="icon-btn" href="#/settings" aria-label="Settings">' + icon('settings', 17) + '</a>' +
      '</div>';
    topbar.querySelector('[data-search-open]').onclick = openPalette;
    topbar.querySelector('[data-theme-toggle]').onclick = () => applyTheme(theme === 'dark' ? 'light' : 'dark');
    topbar.querySelector('[data-side-toggle]').onclick = () => app.classList.toggle('nav-open');
  }

  /* ---------------- artwork for featured cards ---------------- */
  function featuredArt(t) {
    switch (t.id) {
      case 'image-compress': return '<div class="art-frame tall"><div style="font-size:22px;font-weight:800;letter-spacing:-.02em">4.2MB <span style="color:var(--ink-4)">→</span> 980K</div><div class="hint" style="margin-top:2px">WebP · quality 75</div></div>';
      case 'image-convert': return '<div class="art-frame">PNG · JPG · WEBP · AVIF</div>';
      case 'pdf-merge': return '<div class="art-frame tall"><div style="display:flex;gap:6px;align-items:center;font-weight:800"><span>1</span><span style="opacity:.3">+</span><span>2</span><span style="opacity:.3">+</span><span>3</span><span style="opacity:.3">→</span><span>PDF</span></div><div class="hint">Combine in any order</div></div>';
      case 'pdf-split': return '<div class="art-frame tall"><div style="display:flex;gap:5px"><span style="padding:2px 6px;border:1px solid var(--edge-strong);border-radius:3px">1</span><span style="padding:2px 6px;border:1px solid var(--edge-strong);border-radius:3px">2</span><span style="padding:2px 6px;border:1px solid var(--edge-strong);border-radius:3px">3</span><span style="opacity:.4">↻</span></div><div class="hint">Split by ranges</div></div>';
      case 'csv-analyzer': return '<div class="art-frame tall"><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:3px 10px;font-size:10px"><span class="muted">id</span><span class="muted">name</span><span class="muted">qty</span><span>1</span><span>Ada</span><span>12</span><span>2</span><span>Lin</span><span>8</span><span>3</span><span>Mo</span><span>21</span></div></div>';
      case 'json-formatter': return '<div class="art-frame tall"><div class="art-code">{ "tool": "json",\n  "local": true }</div></div>';
      case 'regex-tester': return '<div class="art-frame tall"><div class="art-code">/\\d{4}-\\d{2}/g</div><div class="hint">due 2025-03 or 2025-04</div></div>';
      case 'color-tools': return '<div class="art-frame tall"><div style="display:flex;gap:6px"><span style="width:24px;height:24px;border-radius:5px;background:#ff8fc7;border:1px solid var(--edge-strong)"></span><span style="width:24px;height:24px;border-radius:5px;background:#f6dc84;border:1px solid var(--edge-strong)"></span><span style="width:24px;height:24px;border-radius:5px;background:#a9b5ef;border:1px solid var(--edge-strong)"></span></div><div class="hint" style="margin-top:5px">#FF8FC7 · rgb(255 143 199)</div></div>';
      case 'gradient-generator': return '<div class="art-frame tall" style="padding:0;overflow:hidden"><div style="height:60px;background:linear-gradient(135deg,#f6dc84,#f3b1a8 60%,#d2c9f0)"></div></div>';
      case 'qr-generator': return '<div class="art-frame tall" style="display:flex;align-items:center;gap:10px"><span style="display:grid;grid-template-columns:repeat(5,6px);gap:2px">' + Array.from({ length: 25 }, (_, i) => '<span style="width:6px;height:6px;border-radius:1px;background:' + ([0, 1, 2, 5, 7, 10, 12, 14, 17, 19, 20, 22, 24].includes(i) ? '#2a2723' : 'transparent') + '"></span>').join('') + '</span><div><div style="font-weight:750;font-size:12px">URL · Wi-Fi</div><div class="hint">PNG or SVG</div></div></div>';
      case 'unit-converter': return '<div class="art-frame tall"><div style="font-size:15px;font-weight:750">1 mi = 1.609 km</div><div class="hint">8 categories</div></div>';
      case 'password-generator': return '<div class="art-frame tall"><div style="font-family:var(--font-mono);font-size:12px">v3Lx!q9Pm@2rTz</div><div class="hint">~92 bits of entropy</div></div>';
      case 'invoice-generator': return '<div class="art-frame tall"><div style="display:flex;justify-content:space-between;font-size:9px;letter-spacing:.1em;color:var(--ink-3);font-weight:800"><span>INVOICE</span><span>#001</span></div><div style="font-size:20px;font-weight:800;margin-top:4px">$3,480</div><div class="hint">Print or save as PDF</div></div>';
      case 'compound-interest': return '<div class="art-frame tall"><div style="font-size:20px;font-weight:800">$10k → $31k</div><div class="hint">8% · 10 years</div></div>';
      case 'social-character-counter': return '<div class="art-frame tall"><div style="font-size:18px;font-weight:800">1,248 <span class="muted" style="font-size:11px">/ 2,200</span></div><div class="hint">Instagram caption</div></div>';
      case 'images-to-pdf': return '<div class="art-frame tall"><div style="display:flex;gap:3px"><span style="width:16px;height:22px;background:#a9b5ef;border-radius:2px"></span><span style="width:16px;height:22px;background:#f3b1a8;border-radius:2px"></span><span style="width:16px;height:22px;background:#d6ecaa;border-radius:2px"></span></div><div class="hint">→ one PDF</div></div>';
      case 'zip-create': return '<div class="art-frame tall"><div style="display:flex;gap:6px;align-items:center"><span class="cat-icon" style="background:var(--orange)">' + icon('folder', 14) + '</span><span style="font-weight:750">archive.zip</span></div><div class="hint">Any files, one archive</div></div>';
      case 'audio-inspector': return '<div class="art-frame tall"><div style="display:flex;align-items:flex-end;gap:2px;height:34px">' + Array.from({ length: 28 }, () => { const h = 6 + Math.round(Math.random() * 26); return '<span style="width:3px;height:' + h + 'px;background:#2a2723;opacity:.7;border-radius:1px"></span>'; }).join('') + '</div><div class="hint">waveform · 44.1 kHz</div></div>';
      default:
        return '<div class="art-frame tall" style="display:flex;align-items:center;gap:8px"><span class="cat-icon" style="background:var(--surface-2);width:34px;height:34px">' + icon(catById(t.cat).icon, 17) + '</span><span style="font-weight:700;font-size:12px">' + esc(t.name) + '</span></div>';
    }
  }

  function toolCard(t, featured) {
    const cat = catById(t.cat);
    if (featured) {
      return '<a class="tool-card featured" href="#/t/' + t.id + '" style="--cat:' + cat.color + '">' +
        '<div class="tc-art">' + featuredArt(t) + '</div>' +
        '<div class="tc-body"><div class="tc-kind">' + esc(t.tags && t.tags[0] || cat.name) + '</div>' +
        '<div class="tc-name">' + esc(t.name) + '</div>' +
        '<div class="tc-desc">' + esc(t.desc) + '</div></div></a>';
    }
    return '<a class="tool-card" href="#/t/' + t.id + '">' +
      '<div class="tc-top"><span class="tc-icon" style="--cat:' + cat.color + '">' + icon(cat.icon, 14) + '</span><span class="tc-badge">' + esc(cat.name) + '</span></div>' +
      '<div class="tc-name">' + esc(t.name) + '</div>' +
      '<div class="tc-desc">' + esc(t.desc) + '</div>' +
      '<div class="tc-open">Open tool ' + icon('arrow-right', 12) + '</div></a>';
  }

  /* ---------------- home ---------------- */
  const POPULAR_IDS = ['image-compress', 'image-convert', 'pdf-merge', 'pdf-split', 'photo-editor', 'json-formatter', 'csv-analyzer', 'csv-studio', 'color-tools', 'qr-generator', 'password-generator', 'word-counter', 'markdown-editor', 'unit-converter'];
  function popularTools(n) {
    const seen = new Set();
    const out = [];
    POPULAR_IDS.forEach((id) => { const t = byId(id); if (t && !seen.has(id)) { seen.add(id); out.push(t); } });
    tools.forEach((t) => { if (out.length < n && t.featured && !seen.has(t.id)) { seen.add(t.id); out.push(t); } });
    return out.slice(0, n);
  }

  function homePage() {
    setMeta(
      'Free Jellykit — 74 free browser tools for images, PDF, data and code',
      '74 free online tools that run entirely in your browser: compress images, merge and split PDFs, format JSON, clean CSV, trim audio, make QR codes. No sign-up, no upload.',
      { path: '' }
    );
    buildTopbar('<span>All tools</span>');
    const popular = popularTools(12);
    const recent = getRecent().slice(0, 3);

    const hero =
      '<section class="hero">' +
        '<span class="eyebrow"><span class="dot"></span>' + tools.length + ' free tools · no sign-up</span>' +
        '<h1>Every tool you need,<br>right in your <span class="mark">browser.</span></h1>' +
        '<p class="lead"><b>Shrink a photo, merge a PDF, clean up a CSV, format some JSON</b> — all of it happens inside this tab. Your files never leave your device.</p>' +
        '<button class="hero-search" data-search-open>' + icon('search', 18) + '<span>Search ' + tools.length + ' tools</span><span class="hs-hint"><kbd>⌘</kbd><kbd>K</kbd></span></button>' +
        '<div class="chip-row">' + cats.slice(0, 8).map((c) => '<a href="#/c/' + c.id + '"><span class="cat-icon" style="background:' + c.color + '">' + icon(c.icon, 12) + '</span>' + esc(c.name) + '</a>').join('') + '</div>' +
      '</section>';

    const dropCard =
      '<div class="drop-card" id="drop-card">' +
        '<div class="drop-head"><div class="drop-plus">+</div><span class="tag">Universal drop</span></div>' +
        '<h3>Drop anything</h3>' +
        '<div class="dc-sub">We’ll pick the right tool for it.</div>' +
        '<div class="type-chips">' + ['Image', 'PDF', 'CSV', 'JSON', 'ZIP', 'Text', 'Audio'].map((t) => '<span class="type-chip">' + t + '</span>').join('') + '</div>' +
        '<div class="drop-actions">' +
          '<button class="btn btn-primary btn-lg" data-drop-pick>' + icon('folder', 16) + ' Choose file</button>' +
          '<button class="btn btn-lg" data-drop-paste>' + icon('copy', 16) + ' Paste</button>' +
        '</div>' +
        '<div class="drop-note local-note">Nothing leaves this device</div>' +
      '</div>';

    const recentCard = recent.length ? '<div class="card mt-16" style="padding:14px">' +
      '<div class="sp-title">Recently opened</div>' +
      '<div class="mini-list">' + recent.map((id) => {
        const t = byId(id);
        if (!t) return '';
        const c = catById(t.cat);
        return '<a class="mini-row" href="#/t/' + t.id + '"><span class="cat-icon" style="background:' + c.color + '">' + icon(c.icon, 13) + '</span><span><div class="mr-name">' + esc(t.name) + '</div><div class="mr-desc">' + esc(c.name) + '</div></span></a>';
      }).join('') + '</div></div>' : '';

    const popularSection =
      '<section class="section section-inline" id="popular">' +
        '<div class="section-head">' +
          '<div><div class="section-num">Most used</div><h2 class="section-title">Start here</h2><div class="section-desc">The handful of tools people open first — each one runs on your device.</div></div>' +
          '<span class="section-count">' + tools.length + ' tools · ' + cats.length + ' categories</span>' +
        '</div>' +
        '<div class="tool-grid">' + popular.map((t) => toolCard(t, false)).join('') + '</div>' +
      '</section>';

    view.innerHTML = '<div class="view-inner">' +
      '<div class="home-grid">' +
        '<div class="home-main">' + hero + popularSection + '</div>' +
        '<aside class="home-side">' + dropCard + recentCard + '</aside>' +
      '</div>' +
      cats.map((c) => {
        const list = inCat(c.id);
        if (!list.length) return '';
        const featured = list.filter((t) => t.featured).slice(0, 2);
        const rest = list.filter((t) => !featured.includes(t)).slice(0, 6);
        return '<section class="section" id="cat-' + c.id + '">' +
          '<div class="section-head">' +
            '<span class="cat-icon" style="background:' + c.color + '">' + icon(c.icon, 15) + '</span>' +
            '<div><h2 class="section-title">' + esc(c.name) + '</h2><div class="section-desc">' + esc(c.desc) + '</div></div>' +
            '<a class="section-count" href="#/c/' + c.id + '">' + list.length + ' tools →</a>' +
          '</div>' +
          (featured.length ? '<div class="tool-grid featured">' + featured.map((t) => toolCard(t, true)).join('') + '</div>' : '') +
          '<div class="tool-grid">' + rest.map((t) => toolCard(t, false)).join('') + '</div>' +
        '</section>';
      }).join('') +
      footerHTML() +
      '</div>';

    view.querySelector('[data-search-open]').onclick = openPalette;
    wireDropCard();
  }

  function footerHTML() {
    return '<footer class="footer">' +
      '<div class="footer-top">' +
        '<h4>Free Jellykit.<span>Nothing leaves your device.</span></h4>' +
        '<div class="footer-links">' +
          '<a href="https://buymeacoffee.com/arpitgoswami" target="_blank" rel="noopener">Buy me a coffee</a>' +
          '<a href="https://github.com/arpitgoswami/free-jellykit" target="_blank" rel="noopener">GitHub</a>' +
          cats.map((c) => '<a href="#/c/' + c.id + '">' + esc(c.name) + '</a>').join('') +
          '<a href="#/recent">Recent</a><a href="#/favorites">Favorites</a><a href="#/stats">Stats</a><a href="#/settings">Settings</a><a href="#/privacy">Privacy</a><a href="#/contact">Contact</a>' +
        '</div>' +
      '</div>' +
      '<div class="footer-bottom"><span>' + tools.length + ' free tools · runs entirely in your browser</span><span>No accounts, no uploads, no tracking.</span></div>' +
    '</footer>';
  }

  function wireDropCard() {
    const card = document.getElementById('drop-card');
    if (!card) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.hidden = true;
    card.appendChild(input);
    card.querySelector('[data-drop-pick]').onclick = () => input.click();
    input.onchange = () => { if (input.files[0]) routeFile(input.files[0]); input.value = ''; };
    card.querySelector('[data-drop-paste]').onclick = async () => {
      try {
        const items = await navigator.clipboard.read();
        for (const it of items) {
          for (const type of it.types) {
            if (type.startsWith('image/') || type.startsWith('text/')) {
              const blob = await it.getType(type);
              const ext = type.split('/')[1].split('+')[0];
              routeFile(new File([blob], 'pasted.' + ext, { type }));
              return;
            }
          }
        }
        toast('Nothing pastable on the clipboard');
      } catch (e) { toast('Use Ctrl/⌘+V after copying a file'); }
    };
    card.addEventListener('dragover', (e) => { e.preventDefault(); card.classList.add('over'); });
    card.addEventListener('dragleave', () => card.classList.remove('over'));
    card.addEventListener('drop', (e) => {
      e.preventDefault(); card.classList.remove('over');
      if (e.dataTransfer.files[0]) routeFile(e.dataTransfer.files[0]);
    });
  }

  function routeFile(file) {
    const name = (file.name || '').toLowerCase();
    const type = file.type || '';
    let id = 'file-type-detector';
    if (type.startsWith('image/')) id = 'image-compress';
    else if (type === 'application/pdf' || name.endsWith('.pdf')) id = 'pdf-split';
    else if (name.endsWith('.csv')) id = 'csv-to-json';
    else if (name.endsWith('.json')) id = 'json-formatter';
    else if (name.endsWith('.zip') || name.endsWith('.gz') || name.endsWith('.rar') || name.endsWith('.7z')) id = 'zip-create';
    else if (type.startsWith('audio/')) id = 'audio-inspector';
    else if (type.startsWith('video/')) id = 'video-frames';
    else if (type.startsWith('text/') || name.endsWith('.txt') || name.endsWith('.md')) id = 'word-counter';
    JK.state.pendingFile = file;
    location.hash = '#/t/' + id;
  }

  /* ---------------- category page ---------------- */
  function categoryPage(id) {
    const cat = catById(id);
    if (!cat) return notFound();
    const list = inCat(id);
    setMeta(
      cat.name + ' tools — free, private, in your browser | Free Jellykit',
      'Free ' + cat.name.toLowerCase() + ' tools that run entirely in your browser. ' + cat.desc + ' No sign-up and no upload.',
      { path: '#/c/' + cat.id }
    );
    buildTopbar('<span>' + esc(cat.name) + '</span>');
    view.innerHTML = '<div class="view-inner">' +
      '<div class="cat-hero">' +
        '<span class="cat-icon big" style="background:' + cat.color + '">' + icon(cat.icon, 30) + '</span>' +
        '<div><h1>' + esc(cat.name) + ' tools</h1><div class="ch-desc">' + esc(cat.desc) + '</div></div>' +
        '<div class="ch-meta"><span class="big-num">' + list.length + '</span>tools · everything runs locally</div>' +
      '</div>' +
      '<div class="filter-bar">' +
        '<input class="input" data-filter placeholder="Filter ' + esc(cat.name.toLowerCase()) + ' tools…" style="min-width:240px">' +
        '<span class="grow"></span>' +
        '<span class="hint">' + list.filter((t) => t.featured).length + ' featured</span>' +
      '</div>' +
      '<div class="tool-grid" data-grid>' + list.map((t) => toolCard(t, false)).join('') + '</div>' +
      footerHTML() + '</div>';
    const input = view.querySelector('[data-filter]');
    const grid = view.querySelector('[data-grid]');
    input.addEventListener('input', () => {
      const q = input.value.toLowerCase().trim();
      const found = list.filter((t) => (t.name + ' ' + t.desc + ' ' + (t.tags || []).join(' ')).toLowerCase().includes(q));
      grid.innerHTML = found.length ? found.map((t) => toolCard(t, false)).join('') : '<div class="hint" style="grid-column:1/-1;padding:20px 0">No tools match “' + esc(input.value) + '”.</div>';
    });
  }

  /* ---------------- tool page ---------------- */
  function toolPage(id) {
    const t = byId(id);
    if (!t) return notFound();
    const cat = catById(t.cat);
    setMeta(
      t.name + ' — free online tool, no upload | Free Jellykit',
      t.desc + ' Runs entirely in your browser: no sign-up and your file is never uploaded.',
      {
        path: '#/t/' + t.id,
        jsonld: {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'WebApplication',
              name: t.name,
              description: t.desc,
              url: SITE + '#/t/' + t.id,
              applicationCategory: 'UtilitiesApplication',
              isAccessibleForFree: true,
              offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
              isPartOf: { '@type': 'WebSite', name: 'Free Jellykit', url: SITE }
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Free Jellykit', item: SITE },
                { '@type': 'ListItem', position: 2, name: cat.name, item: SITE + '#/c/' + cat.id },
                { '@type': 'ListItem', position: 3, name: t.name, item: SITE + '#/t/' + t.id }
              ]
            }
          ]
        }
      }
    );
    addRecent(t.id);
    buildTopbar('<a href="#/c/' + cat.id + '" style="color:var(--ink-3)">' + esc(cat.name) + '</a><span class="sep">/</span><strong>' + esc(t.name) + '</strong>');
    const related = inCat(t.cat).filter((x) => x.id !== t.id).slice(0, 8);
    view.innerHTML = '<div class="view-inner">' +
      '<div class="tool-head">' +
        '<span class="cat-icon big" style="background:' + cat.color + '">' + icon(cat.icon, 25) + '</span>' +
        '<div><div class="th-cat">' + esc(cat.name) + '</div><h1 class="th-title">' + esc(t.name) + '</h1></div>' +
        '<div class="th-actions">' +
          '<button class="btn btn-sm" data-fav>' + icon('star', 14) + ' ' + (isFav(t.id) ? 'Saved' : 'Save') + '</button>' +
          '<button class="btn btn-sm" data-copylink>' + icon('link', 14) + ' Copy link</button>' +
          '<span class="pill local">Local</span>' +
        '</div>' +
      '</div>' +
      '<p class="th-desc">' + esc(t.desc) + '</p>' +
      '<div class="tool-body" id="tool-body"></div>' +
      '<div class="tool-extra">' +
        '<div class="prose">' +
          '<h3>How to use ' + esc(t.name) + '</h3>' +
          '<ol>' +
            '<li>Open <b>' + esc(t.name) + '</b> and add your text, numbers or file.</li>' +
            '<li>Adjust the options on the right — the result updates instantly.</li>' +
            '<li>Copy the result or download it to your device.</li>' +
          '</ol>' +
          '<h3>Why it stays on your device</h3>' +
          '<p>All the work happens in this tab using the browser’s own APIs. There is no upload step, no account and no server that could keep a copy. Close the tab and nothing remains.</p>' +
          '<h3>Questions</h3>' +
          '<p><b>Is it free?</b> Yes, with no account and no daily limits.</p>' +
          '<p><b>Does it work on mobile?</b> Yes — any modern browser on iPhone, Android, Mac or Windows.</p>' +
          '<p><b>What are the limits?</b> Only your device’s memory, which matters for very large files.</p>' +
        '</div>' +
        '<div class="card" style="padding:16px">' +
          '<div class="sp-title">Related ' + esc(cat.name.toLowerCase()) + ' tools</div>' +
          '<div class="related-list">' + related.map((r) => '<a href="#/t/' + r.id + '">' + esc(r.name) + '</a>').join('') + '</div>' +
          '<div class="mt-16"><div class="sp-title">All categories</div><div class="related-list">' + cats.filter((c) => c.id !== cat.id).slice(0, 8).map((c) => '<a href="#/c/' + c.id + '">' + esc(c.name) + '</a>').join('') + '</div></div>' +
        '</div>' +
      '</div>' +
      footerHTML() + '</div>';

    const body = document.getElementById('tool-body');
    try {
      const maybeCleanup = t.render(body);
      cleanup = typeof maybeCleanup === 'function' ? maybeCleanup : null;
    } catch (e) {
      console.error(e);
      body.innerHTML = '<div class="pane" style="grid-column:1/-1;padding:20px">' + UI.notice('This tool failed to load: ' + e.message, 'err') + '</div>';
    }
    // pending file / text from universal drop
    if (JK.state.pendingFile) {
      const f = JK.state.pendingFile;
      const textish = f.type.startsWith('text/') || /\.(txt|md|csv|json|srt|log)$/i.test(f.name);
      if (textish && !f.type.startsWith('image/')) {
        const r = new FileReader();
        r.onload = () => {
          const inp = body.querySelector('[data-in]');
          if (inp) { inp.value = String(r.result); inp.dispatchEvent(new Event('input')); }
        };
        r.readAsText(f);
        JK.state.pendingFile = null;
      }
    }
    view.querySelector('[data-fav]').onclick = (e) => {
      const on = toggleFav(t.id);
      e.currentTarget.innerHTML = icon('star', 14) + ' ' + (on ? 'Saved' : 'Save');
      toast(on ? 'Saved to favorites' : 'Removed from favorites');
    };
    view.querySelector('[data-copylink]').onclick = () => copyText(location.href);
  }

  /* ---------------- recent / favorites ---------------- */
  function listPage(kind) {
    const ids = kind === 'recent' ? getRecent() : getFavs();
    const list = ids.map(byId).filter(Boolean);
    setMeta((kind === 'recent' ? 'Recent tools' : 'Favorite tools') + ' — Free Jellykit', kind === 'recent' ? 'The free browser tools you opened most recently.' : 'The free browser tools you saved, kept privately in this browser.', { path: '#/' + kind });
    buildTopbar('<span>' + (kind === 'recent' ? 'Recent' : 'Favorites') + '</span>');
    view.innerHTML = '<div class="view-inner">' +
      '<h1 class="page-title">' + (kind === 'recent' ? 'Recent tools' : 'Favorites') + '</h1>' +
      '<p class="page-sub">' + (kind === 'recent' ? 'The last ' + list.length + ' tools you opened.' : 'Tools you saved, kept in this browser.') + '</p>' +
      '<div class="mt-24">' + (list.length
        ? '<div class="tool-grid">' + list.map((t) => toolCard(t, false)).join('') + '</div>'
        : '<div class="card" style="padding:26px;text-align:center"><div class="hint">' + (kind === 'recent' ? 'No recent tools yet. Open anything from the dashboard.' : 'No favorites yet — tap Save on any tool page.') + '</div><a class="btn btn-primary mt-16" href="#/">Browse tools</a></div>') + '</div>' +
      footerHTML() + '</div>';
  }

  /* ---------------- static pages ---------------- */
  function settingsPage() {
    setMeta('Settings — Free Jellykit', 'Appearance and local data settings for Free Jellykit. Everything is stored in your browser only.', { path: '#/settings' });
    buildTopbar('<span>Settings</span>');
    view.innerHTML = '<div class="view-inner" style="max-width:760px">' +
      '<h1 class="page-title">Settings</h1><p class="page-sub">Everything here is stored in this browser only.</p>' +
      '<div class="card mt-24" style="padding:18px">' +
        '<div class="sp-title">Appearance</div>' +
        '<div class="row"><button class="chip ' + (theme === 'light' ? 'on' : '') + '" data-theme="light">' + icon('sun', 14) + ' Light</button>' +
        '<button class="chip ' + (theme === 'dark' ? 'on' : '') + '" data-theme="dark">' + icon('moon', 14) + ' Dark</button></div>' +
      '</div>' +
      '<div class="card mt-16" style="padding:18px">' +
        '<div class="sp-title">Local data</div>' +
        '<p class="hint">Recent tools and favorites live in this browser’s storage. Clearing them cannot be undone.</p>' +
        '<div class="row mt-12"><button class="btn btn-sm" data-clear-recent>Clear recent tools</button><button class="btn btn-sm" data-clear-favs>Clear favorites</button></div>' +
        '<div class="hint mt-12">Recently used: ' + getRecent().length + ' · Favorites: ' + getFavs().length + '</div>' +
      '</div>' +
      '<div class="card mt-16" style="padding:18px">' +
        '<div class="sp-title">About</div>' +
        '<p class="prose" style="font-size:13px">This is a clean-room rebuild of the Free Jellykit dashboard and a working subset of its tools. ' + tools.length + ' tools across ' + cats.length + ' categories run entirely in the browser: canvas for images, pdf-lib for PDFs, JSZip for archives, and plain JavaScript for everything else.</p>' +
        '<p class="hint mt-8">Files never leave the page. No accounts, no uploads, no analytics.</p>' +
      '</div>' +
      footerHTML() + '</div>';
    view.querySelectorAll('[data-theme]').forEach((b) => b.onclick = () => { applyTheme(b.dataset.theme); settingsPage(); });
    view.querySelector('[data-clear-recent]').onclick = () => { store.set('recent', []); toast('Recent tools cleared'); settingsPage(); };
    view.querySelector('[data-clear-favs]').onclick = () => { store.set('favs', []); toast('Favorites cleared'); settingsPage(); };
  }

  function infoPage(kind) {
    const isContact = kind === 'contact';
    setMeta((isContact ? 'Contact — Free Jellykit' : 'Privacy — Free Jellykit'), isContact ? 'Ideas, bug reports and tool requests for Free Jellykit.' : 'What Free Jellykit does with your data: nothing. No uploads, no accounts, no tracking.', { path: '#/' + kind });
    buildTopbar('<span>' + (isContact ? 'Contact' : 'Privacy') + '</span>');
    view.innerHTML = '<div class="view-inner" style="max-width:720px">' +
      '<h1 class="page-title">' + (isContact ? 'Get in touch' : 'Your files stay yours') + '</h1>' +
      '<p class="page-sub">' + (isContact ? 'Ideas, bugs, or a tool you wish existed.' : 'A plain-language account of what this site does with your data.') + '</p>' +
      '<div class="card mt-24" style="padding:22px">' +
        (isContact
          ? '<div class="prose"><h3>Email</h3><p><a href="mailto:hello@example.com">hello@example.com</a></p><h3>What to include</h3><p>A link to the tool, what you expected and what happened. Screenshots help.</p><h3>Feature requests</h3><p>Tell me the task, not the tool. The best additions come from real workflows.</p></div>'
          : '<div class="prose"><h3>No uploads</h3><p>Files you choose are read with the browser’s File API and processed in memory. Nothing is transmitted, because there is no server endpoint to transmit to.</p><h3>No account</h3><p>There is nothing to sign in to. Recent tools and favorites are kept in your browser’s local storage and can be cleared at any time in Settings.</p><h3>One anonymous counter</h3><p>Each page view sends a number to this site’s own server: the page you opened and a random id that lives in your browser and is hashed with the date. No cookies, no IP address, no content, no third-party analytics. You can see the totals on the <a href="#/stats">stats page</a>.</p><h3>Memory limits</h3><p>Very large files can exhaust the tab’s memory. If a tool stalls, close other tabs and try a smaller file.</p></div>') +
      '</div>' + footerHTML() + '</div>';
  }

  function notFound() {
    setMeta('Tool not found — Free Jellykit', 'That Free Jellykit tool could not be found. Browse all free browser tools instead.', { path: '' });
    buildTopbar('<span>Not found</span>');
    view.innerHTML = '<div class="view-inner center" style="padding-top:80px"><h1 class="page-title">That tool is not here</h1><p class="page-sub">It may have moved, or this rebuild does not include it yet.</p><a class="btn btn-primary mt-24" href="#/">Back to the dashboard</a></div>';
  }

  /* ---------------- router ---------------- */
  function parseRoute() {
    const raw = location.hash.replace(/^#\/?/, '');
    const parts = raw.split('?')[0].split('/').filter(Boolean);
    if (!parts.length) return { page: 'home' };
    if (parts[0] === 'c') return { page: 'cat', id: parts[1] };
    if (parts[0] === 't') return { page: 'tool', id: parts[1] };
    if (parts[0] === 'recent') return { page: 'recent' };
    if (parts[0] === 'favorites') return { page: 'favorites' };
    if (parts[0] === 'settings') return { page: 'settings' };
    if (parts[0] === 'contact') return { page: 'contact' };
    if (parts[0] === 'privacy') return { page: 'privacy' };
    if (parts[0] === 'stats') return { page: 'stats' };
    return { page: '404' };
  }

  function route() {
    if (typeof cleanup === 'function') { try { cleanup(); } catch (e) {} }
    cleanup = null;
    const route = parseRoute();
    if (route.page === 'home') homePage();
    else if (route.page === 'cat') categoryPage(route.id);
    else if (route.page === 'tool') toolPage(route.id);
    else if (route.page === 'recent' || route.page === 'favorites') listPage(route.page);
    else if (route.page === 'settings') settingsPage();
    else if (route.page === 'contact' || route.page === 'privacy') infoPage(route.page);
    else if (route.page === 'stats') window.JKStats.renderPage({ view, footer: footerHTML(), setMeta, buildTopbar });
    else notFound();
    updateSidebar(route);
    window.scrollTo(0, 0);
    if (window.JKStats) window.JKStats.track(location.hash || '#/');
  }

  /* ---------------- command palette ---------------- */
  function openPalette() {
    paletteEl.hidden = false;
    paletteInput.value = '';
    paletteInput.focus();
    renderPalette('');
  }
  function closePalette() {
    paletteEl.hidden = true;
    paletteInput.blur();
  }
  function renderPalette(q) {
    paletteResults = searchTools(q).slice(0, 40);
    paletteIndex = 0;
    paletteList.innerHTML = paletteResults.length
      ? paletteResults.map((t, i) => {
        const cat = catById(t.cat);
        return '<div class="pal-item ' + (i === 0 ? 'sel' : '') + '" data-i="' + i + '">' +
          '<span class="cat-icon" style="background:' + cat.color + ';width:24px;height:24px;flex-basis:24px">' + icon(cat.icon, 13) + '</span>' +
          '<span class="pl-name">' + esc(t.name) + '</span><span class="pl-cat">' + esc(cat.name) + '</span></div>';
      }).join('')
      : '<div class="pal-empty">No tools match “' + esc(q) + '”.</div>';
    paletteList.querySelectorAll('.pal-item').forEach((el) => {
      el.onmouseenter = () => setPaletteIndex(Number(el.dataset.i));
      el.onclick = () => goPalette(Number(el.dataset.i));
    });
  }
  function setPaletteIndex(i) {
    paletteIndex = i;
    paletteList.querySelectorAll('.pal-item').forEach((el, j) => el.classList.toggle('sel', j === i));
  }
  function goPalette(i) {
    const t = paletteResults[i];
    if (!t) return;
    closePalette();
    location.hash = '#/t/' + t.id;
  }
  paletteInput.addEventListener('input', () => renderPalette(paletteInput.value));
  paletteEl.addEventListener('click', (e) => { if (e.target === paletteEl) closePalette(); });
  document.addEventListener('keydown', (e) => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); paletteEl.hidden ? openPalette() : closePalette(); return; }
    if (paletteEl.hidden) {
      if (e.key === '/' && !typing) { e.preventDefault(); openPalette(); }
      return;
    }
    if (e.key === 'Escape') { closePalette(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setPaletteIndex(Math.min(paletteResults.length - 1, paletteIndex + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setPaletteIndex(Math.max(0, paletteIndex - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); goPalette(paletteIndex); }
  });

  /* ---------------- boot ---------------- */
  buildSidebar();
  window.addEventListener('hashchange', route);
  if (!location.hash) location.replace('#/');
  route();
})();
