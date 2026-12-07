/* Free Jellykit — private visit counter + the stats dashboard page.
   The counter lives in the site's own worker/D1 at API below. No cookies,
   no IP addresses; a random device id in localStorage is hashed per day. */
(function () {
  const { esc, icon, catById, byId, toast } = JK;
  const API = 'https://jellykit-tools-f4kptn.freebuff.site';

  function deviceId() {
    try {
      let id = localStorage.getItem('jk:did');
      if (!id) {
        id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'd' + Math.random().toString(36).slice(2) + Date.now().toString(36);
        localStorage.setItem('jk:did', id);
      }
      return id;
    } catch (e) { return ''; }
  }

  function track(path) {
    if (location.protocol === 'file:') return;
    try {
      fetch(API + '/api/hit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: path || location.hash || '#/', vid: deviceId() }),
        keepalive: true
      }).catch(() => {});
    } catch (e) { /* counting must never break the page */ }
  }

  const num = (n) => (Number(n) || 0).toLocaleString();

  function labelFor(path) {
    if (!path || path === '#/' || path === '/') return 'Home';
    const m = path.match(/^#\/t\/(.+)$/);
    if (m) {
      const t = byId(m[1]);
      return t ? t.name : m[1];
    }
    const c = path.match(/^#\/c\/(.+)$/);
    if (c) {
      const cat = catById(c[1]);
      return cat ? cat.name + ' (category)' : c[1];
    }
    const map = { '#/recent': 'Recent', '#/favorites': 'Favorites', '#/settings': 'Settings', '#/privacy': 'Privacy', '#/contact': 'Contact', '#/stats': 'Stats' };
    return map[path] || path;
  }

  function tile(k, v, sub) {
    return '<div class="stat-tile"><div class="st-k">' + esc(k) + '</div><div class="st-v">' + esc(v) + '</div>' +
      (sub ? '<div class="hint" style="margin-top:2px">' + esc(sub) + '</div>' : '') + '</div>';
  }

  function renderChart(series) {
    const max = Math.max(1, ...series.map((d) => d.views));
    const step = Math.ceil(series.length / 8);
    const lastIdx = series.length - 1;
    const bars = series.map((d) => {
      const h = d.views ? Math.max(3, Math.round((d.views / max) * 100)) : 1.5;
      const title = d.day + ' · ' + d.views + ' view' + (d.views === 1 ? '' : 's') + ' · ' + d.devices + ' device' + (d.devices === 1 ? '' : 's');
      return '<div class="bar' + (d.views ? '' : ' empty') + '" style="height:' + h + '%" title="' + esc(title) + '" tabindex="0"></div>';
    }).join('');
    const axis = series.map((d, i) => {
      const show = (i % step === 0 && lastIdx - i >= step) || i === lastIdx;
      return '<span>' + (show ? d.day.slice(5) : '') + '</span>';
    }).join('');
    return '<div class="chart" role="img" aria-label="Views per day for the last ' + series.length + ' days">' + bars + '</div>' +
      '<div class="chart-axis">' + axis + '</div>';
  }

  function renderPage(ctx) {
    const { view, footer, setMeta, buildTopbar } = ctx;
    let days = 30;
    let data = null;
    let busy = false;

    setMeta('Site statistics — Free Jellykit', 'How many people visited Free Jellykit, per day, counted anonymously with no cookies and no personal data.', { path: '#/stats' });
    buildTopbar('<span>Stats</span>');

    view.innerHTML = '<div class="view-inner">' +
      '<div class="stats-head">' +
        '<div>' +
          '<h1 class="page-title">Site statistics</h1>' +
          '<p class="page-sub">Every visit to this site, counted anonymously. No cookies, no IP addresses, nothing personal stored.</p>' +
        '</div>' +
        '<div class="row">' +
          '<div class="seg" data-range>' +
            '<button type="button" data-d="7" data-l="7d">7d</button>' +
            '<button type="button" data-d="30" data-l="30d" class="on">30d</button>' +
            '<button type="button" data-d="90" data-l="90d">90d</button>' +
          '</div>' +
          '<button class="btn btn-sm" data-refresh>' + icon('refresh', 13) + ' Refresh</button>' +
        '</div>' +
      '</div>' +
      '<div data-body><div class="card" style="padding:26px;text-align:center"><div class="hint">Loading the counter…</div></div></div>' +
      footer + '</div>';

    const body = view.querySelector('[data-body]');

    view.querySelectorAll('[data-range] button').forEach((btn) => {
      btn.onclick = () => {
        days = Number(btn.dataset.d);
        view.querySelectorAll('[data-range] button').forEach((b) => b.classList.toggle('on', b === btn));
        load();
      };
    });
    view.querySelector('[data-refresh]').onclick = () => { load(); toast('Refreshed'); };

    function draw() {
      const s = data.series;
      const last7 = s.slice(-7).reduce((a, d) => a + d.views, 0);
      const last30 = s.slice(-30).reduce((a, d) => a + d.views, 0);
      const today = s[s.length - 1] || { views: 0, devices: 0 };
      const rawAvg = s.length ? s.reduce((a, d) => a + d.views, 0) / s.length : 0;
      const avg = rawAvg >= 10 ? Math.round(rawAvg) : Math.round(rawAvg * 10) / 10;

      const cards = '<div class="stats-cards">' +
        tile('Total views', num(data.totals.views), 'since the counter started') +
        tile('Views today', num(today.views), (today.devices || 0) + ' device' + (today.devices === 1 ? '' : 's') + ' today') +
        tile('Last 7 days', num(last7), 'sum of the week') +
        tile('Last 30 days', num(last30), 'sum of the month') +
        tile('Average per day', String(avg).replace('.', '.'), 'over ' + s.length + ' days') +
        tile('Busiest day', data.totals.busiestDay ? num(data.totals.busiestDay.views) : '0', data.totals.busiestDay ? data.totals.busiestDay.day : '—') +
        '</div>';

      const chart = '<div class="card chart-card">' +
        '<div class="row" style="margin-bottom:10px"><div class="sp-title" style="margin:0">Views per day</div><span class="grow"></span><span class="hint">' + s.length + ' days · max ' + num(Math.max(...s.map((d) => d.views))) + '</span></div>' +
        renderChart(s) +
        '</div>';

      const topRows = data.top.length
        ? data.top.map((r) => '<div class="stat-row"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(labelFor(r.path)) + '</span><b>' + num(r.views) + '</b></div>').join('')
        : '<div class="hint">No visits recorded yet.</div>';

      const recent = s.slice(-14).reverse();
      const recentRows = recent.map((d) => '<div class="stat-row"><span>' + esc(d.day) + '</span><b>' + num(d.views) + ' <span class="hint">· ' + d.devices + ' dev</span></b></div>').join('');

      const cols = '<div class="stats-cols">' +
        '<div class="card" style="padding:16px"><div class="sp-title">Most visited pages</div>' + topRows + '</div>' +
        '<div class="card" style="padding:16px"><div class="sp-title">Last 14 days</div>' + (recentRows || '<div class="hint">Nothing yet.</div>') + '</div>' +
        '</div>';

      body.innerHTML = cards + chart + cols +
        '<p class="hint mt-16">Updated ' + new Date(data.updatedAt).toLocaleString() + '. Counts are stored on this site’s own server: one row per day per page, plus a hashed device id that is regenerated daily. Clearing your browser storage starts a new device id; nothing identifies you.</p>';
    }

    async function load() {
      if (busy) return;
      busy = true;
      try {
        const res = await fetch(API + '/api/stats?days=' + days, { cache: 'no-store' });
        if (!res.ok) throw new Error('status ' + res.status);
        data = await res.json();
        if (!data.series) throw new Error('bad payload');
        draw();
      } catch (err) {
        body.innerHTML = '<div class="card" style="padding:26px;text-align:center">' +
          '<div class="sp-title" style="margin-bottom:8px">The counter is not reachable right now</div>' +
          '<p class="hint" style="max-width:460px;margin:0 auto 14px">Views are recorded by this site’s own server. If this page cannot reach it — offline, a blocker, or the server being redeployed — the numbers are unavailable rather than wrong.</p>' +
          '<button class="btn btn-sm btn-primary" data-retry>Try again</button>' +
          '<div class="hint" style="margin-top:12px">' + esc(String(err && err.message || err)) + '</div>' +
          '</div>';
        const retry = body.querySelector('[data-retry]');
        if (retry) retry.onclick = load;
      } finally { busy = false; }
    }

    load();
  }

  window.JKStats = { track, renderPage, API };
})();
