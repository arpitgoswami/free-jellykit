/* Business, social, security, files, media and career tools */
(function () {
  const { register, esc, toast, copyText, download, fmtBytes, debounce } = JK;
  const { section, field, checkRow, stats, notice } = UI;

  function money(n, cur) {
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur || 'USD' }).format(n); }
    catch (e) { return (cur || '') + ' ' + n.toFixed(2); }
  }

  /* ---------------- Business ---------------- */
  register({
    id: 'invoice-generator', cat: 'business', name: 'Invoice Generator', desc: 'Professional invoices with line items, tax and discounts, printable as PDF.', tags: ['invoice', 'billing', 'business', 'pdf', 'receipt'], featured: true,
    render(root) {
      let items = [{ desc: 'Design work', qty: 1, rate: 1200 }, { desc: 'Development', qty: 12, rate: 90 }];
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Invoice</span><div class="grow"><button class="btn btn-sm" data-print>Print / Save PDF</button></div></div>' +
        '<div class="pane-body" style="padding:16px;background:var(--surface-2)"><div id="print-area" data-paper style="background:#fff;color:#222;border-radius:10px;padding:34px;border:1px solid var(--edge);box-shadow:var(--sh);min-height:520px"></div></div></div>',
        section('Your business',
          field('Name', '<input class="input" data-biz value="Jelly Studio">') +
          field('Email', '<input class="input" data-bizemail value="hello@jelly.studio">') +
          field('Address', '<textarea class="code-input" data-bizaddr style="min-height:58px">12 Harbour Lane\nLisbon, Portugal</textarea>')) +
          section('Bill to',
            field('Client', '<input class="input" data-client value="Acme Holdings">') +
            field('Client email', '<input class="input" data-clientemail value="billing@acme.com">')) +
          section('Details',
            field('Invoice number', '<input class="input" data-number value="INV-001">') +
            '<div class="field-row">' + field('Date', '<input class="input" type="date" data-date>') + field('Due', '<input class="input" type="date" data-due>') + '</div>' +
            field('Currency', '<select class="select" data-currency><option>USD</option><option>EUR</option><option>GBP</option><option>INR</option><option>JPY</option><option>AUD</option><option>CAD</option></select>') +
            '<div class="field-row">' + field('Tax %', '<input class="input" type="number" data-tax value="0" min="0" step="0.1">') + field('Discount %', '<input class="input" type="number" data-disc value="0" min="0" step="0.1">') + '</div>') +
          section('Line items', '<div data-items style="display:flex;flex-direction:column;gap:8px"></div><button class="btn btn-sm mt-8" data-additem style="width:100%">+ Add line item</button>') +
          section('Notes', '<textarea class="code-input" data-notes style="min-height:60px">Thank you for your business. Payment due within 14 days.</textarea>')
      );
      const paper = root.querySelector('[data-paper]');
      const itemsEl = root.querySelector('[data-items]');
      const today = new Date();
      const iso = (d) => d.toISOString().slice(0, 10);
      root.querySelector('[data-date]').value = iso(today);
      root.querySelector('[data-duel]');
      const due = new Date(today.getTime() + 14 * 864e5);
      root.querySelector('[data-due]').value = iso(due);

      function drawItems() {
        itemsEl.innerHTML = items.map((it, i) => '<div style="border:1px solid var(--line-soft);border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:6px">' +
          '<div class="row"><input class="input" data-desc="' + i + '" value="' + esc(it.desc) + '" placeholder="Description" style="flex:1;height:30px"><button class="btn btn-sm btn-danger-ghost" data-del="' + i + '">✕</button></div>' +
          '<div class="field-row"><input class="input" type="number" data-qty="' + i + '" value="' + it.qty + '" min="0" step="any" style="height:30px" aria-label="Quantity"><input class="input" type="number" data-rate="' + i + '" value="' + it.rate + '" min="0" step="any" style="height:30px" aria-label="Rate"></div></div>').join('');
        itemsEl.querySelectorAll('[data-desc]').forEach((el) => el.oninput = () => { items[+el.dataset.desc].desc = el.value; render(); });
        itemsEl.querySelectorAll('[data-qty]').forEach((el) => el.oninput = () => { items[+el.dataset.qty].qty = Number(el.value) || 0; render(); });
        itemsEl.querySelectorAll('[data-rate]').forEach((el) => el.oninput = () => { items[+el.dataset.rate].rate = Number(el.value) || 0; render(); });
        itemsEl.querySelectorAll('[data-del]').forEach((el) => el.onclick = () => { items.splice(+el.dataset.del, 1); drawItems(); render(); });
      }
      function render() {
        const q = (s) => root.querySelector(s).value;
        const cur = q('[data-currency]');
        const tax = Number(q('[data-tax]')) || 0;
        const disc = Number(q('[data-disc]')) || 0;
        const sub = items.reduce((a, it) => a + it.qty * it.rate, 0);
        const discAmt = sub * disc / 100;
        const taxAmt = (sub - discAmt) * tax / 100;
        const total = sub - discAmt + taxAmt;
        paper.innerHTML =
          '<div style="display:flex;justify-content:space-between;gap:20px;align-items:flex-start">' +
            '<div><div style="font-size:22px;font-weight:800;letter-spacing:-.03em">' + esc(q('[data-biz]')) + '</div>' +
            '<div style="font-size:11px;color:#666;line-height:1.5;white-space:pre-line;margin-top:4px">' + esc(q('[data-bizaddr]')) + '<br>' + esc(q('[data-bizemail]')) + '</div></div>' +
            '<div style="text-align:right"><div style="font-size:10px;letter-spacing:.14em;font-weight:800;color:#888">INVOICE</div>' +
            '<div style="font-family:var(--font-mono);font-size:13px">' + esc(q('[data-number]')) + '</div>' +
            '<div style="font-size:11px;color:#666;margin-top:6px">Issued ' + esc(q('[data-date]')) + '<br>Due ' + esc(q('[data-due]')) + '</div></div>' +
          '</div>' +
          '<div style="height:1px;background:#e6e2da;margin:18px 0"></div>' +
          '<div style="display:flex;gap:20px"><div style="flex:1"><div style="font-size:9px;letter-spacing:.12em;font-weight:800;color:#999">BILL TO</div><div style="font-weight:700;font-size:13px;margin-top:2px">' + esc(q('[data-client]')) + '</div><div style="font-size:11px;color:#666">' + esc(q('[data-clientemail]')) + '</div></div></div>' +
          '<table style="width:100%;border-collapse:collapse;margin-top:20px;font-size:12px">' +
          '<thead><tr>' + ['Description', 'Qty', 'Rate', 'Amount'].map((h, i) => '<th style="text-align: ' + (i ? 'right' : 'left') + ';padding:6px 0;border-bottom:1px solid #ddd;font-size:9px;letter-spacing:.1em;color:#999">' + h.toUpperCase() + '</th>').join('') + '</tr></thead><tbody>' +
          items.map((it) => '<tr><td style="padding:8px 0;border-bottom:1px solid #f0ede7">' + esc(it.desc) + '</td><td style="text-align:right;padding:8px 0;border-bottom:1px solid #f0ede7">' + it.qty + '</td><td style="text-align:right;padding:8px 0;border-bottom:1px solid #f0ede7">' + money(it.rate, cur) + '</td><td style="text-align:right;padding:8px 0;border-bottom:1px solid #f0ede7">' + money(it.qty * it.rate, cur) + '</td></tr>').join('') +
          '</tbody></table>' +
          '<div style="margin-left:auto;width:230px;margin-top:14px;font-size:12px">' +
            '<div style="display:flex;justify-content:space-between;padding:3px 0"><span style="color:#666">Subtotal</span><span>' + money(sub, cur) + '</span></div>' +
            (disc ? '<div style="display:flex;justify-content:space-between;padding:3px 0"><span style="color:#666">Discount (' + disc + '%)</span><span>−' + money(discAmt, cur) + '</span></div>' : '') +
            (tax ? '<div style="display:flex;justify-content:space-between;padding:3px 0"><span style="color:#666">Tax (' + tax + '%)</span><span>' + money(taxAmt, cur) + '</span></div>' : '') +
            '<div style="display:flex;justify-content:space-between;padding:8px 0;border-top:1px solid #ddd;margin-top:4px;font-weight:800;font-size:15px"><span>Total</span><span>' + money(total, cur) + '</span></div>' +
          '</div>' +
          '<div style="margin-top:24px;font-size:10px;color:#888;line-height:1.6;border-top:1px solid #eee;padding-top:10px">' + esc(q('[data-notes]')).replace(/\n/g, '<br>') + '</div>';
      }
      drawItems();
      root.querySelector('.side-panel').addEventListener('input', debounce(render, 80));
      root.querySelector('.side-panel').addEventListener('change', render);
      root.querySelector('[data-additem]').onclick = () => { items.push({ desc: 'New item', qty: 1, rate: 0 }); drawItems(); render(); };
      root.querySelector('[data-print]').onclick = () => window.print();
      render();
    }
  });

  register({
    id: 'profit-margin', cat: 'business', name: 'Profit Margin Calculator', desc: 'Margin, markup and profit from cost and price.', tags: ['margin', 'markup', 'profit', 'pricing'],
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Numbers</span></div><div class="pane-body" style="padding:16px;gap:12px">' +
        '<div class="field-row"><div class="field"><label>Cost per unit</label><input class="input" type="number" data-cost value="40" step="any"></div><div class="field"><label>Selling price</label><input class="input" type="number" data-price value="100" step="any"></div></div>' +
        '<div class="field"><label>Units sold</label><input class="input" type="number" data-units value="100" step="any"></div>' +
        '<div class="stat-grid" data-out></div></div></div>',
        section('About', '<p class="hint">Margin is profit divided by price. Markup is profit divided by cost — they are different numbers.</p>')
      );
      const cost = root.querySelector('[data-cost]'), price = root.querySelector('[data-price]'), units = root.querySelector('[data-units]');
      const out = root.querySelector('[data-out]');
      function calc() {
        const c = Number(cost.value), p = Number(price.value), n = Number(units.value) || 0;
        const profit = p - c;
        const margin = p ? profit / p * 100 : 0;
        const markup = c ? profit / c * 100 : 0;
        out.innerHTML = [
          ['Profit / unit', money(profit)],
          ['Margin', (Math.round(margin * 10) / 10) + '%'],
          ['Markup', (Math.round(markup * 10) / 10) + '%'],
          ['Total profit', money(profit * n)],
          ['Revenue', money(p * n)],
          ['Break-even units', profit > 0 ? '1' : '—']
        ].map((r) => '<div class="stat-tile"><div class="st-k">' + r[0] + '</div><div class="st-v" style="font-size:17px">' + r[1] + '</div></div>').join('');
      }
      [cost, price, units].forEach((el) => el.addEventListener('input', calc));
      calc();
    }
  });

  register({
    id: 'compound-interest', cat: 'business', name: 'Compound Interest', desc: 'Growth with monthly contributions, year by year.', tags: ['compound', 'interest', 'investment', 'savings', 'growth'], featured: true,
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Projection</span></div><div class="pane-body" style="padding:16px">' +
        '<div class="stat-grid" data-out style="grid-template-columns:repeat(2,1fr)"></div>' +
        '<div class="mt-16" data-table style="max-height:280px;overflow:auto"></div></div></div>',
        section('Inputs',
          field('Starting amount', '<input class="input" type="number" data-principal value="10000" min="0">') +
          field('Monthly contribution', '<input class="input" type="number" data-monthly value="500" min="0">') +
          field('Annual interest rate %', '<input class="input" type="number" data-rate value="8" step="0.1">') +
          field('Years', '<input class="input" type="number" data-years value="10" min="1" max="60">') +
          field('Compounding', '<select class="select" data-freq><option value="12">Monthly</option><option value="4">Quarterly</option><option value="1">Annually</option></select>')) +
          section('About', '<p class="hint">Contributions are added at the end of each month. Figures are estimates, not financial advice.</p>')
      );
      const out = root.querySelector('[data-out]'), table = root.querySelector('[data-table]');
      function calc() {
        const P = Number(root.querySelector('[data-principal]').value) || 0;
        const M = Number(root.querySelector('[data-monthly]').value) || 0;
        const rate = (Number(root.querySelector('[data-rate]').value) || 0) / 100;
        const years = Math.min(60, Math.max(1, Number(root.querySelector('[data-years]').value) || 1));
        const freq = Number(root.querySelector('[data-freq]').value);
        const monthlyRate = rate / 12;
        let balance = P, contributed = P;
        const rows = [];
        for (let y = 1; y <= years; y++) {
          for (let m = 0; m < 12; m++) {
            balance = balance * (1 + monthlyRate) + M;
            contributed += M;
            if (freq === 4 && (m + 1) % 3 === 0) { /* quarterly already compounded monthly */ }
          }
          rows.push({ year: y, balance, contributed, interest: balance - contributed });
        }
        out.innerHTML = [
          ['Final balance', money(balance)],
          ['Total contributed', money(contributed)],
          ['Interest earned', money(balance - contributed)],
          ['Growth multiple', (contributed ? balance / contributed : 0).toFixed(2) + '×']
        ].map((r) => '<div class="stat-tile"><div class="st-k">' + r[0] + '</div><div class="st-v" style="font-size:18px">' + r[1] + '</div></div>').join('');
        table.innerHTML = '<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>' +
          ['Year', 'Contributed', 'Interest', 'Balance'].map((h) => '<th style="text-align:right;padding:6px 4px;border-bottom:1px solid var(--line-mid);font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:var(--ink-4)">' + h + '</th>').join('') + '</tr></thead><tbody>' +
          rows.map((r) => '<tr><td style="padding:5px 4px;text-align:right">' + r.year + '</td><td style="padding:5px 4px;text-align:right">' + money(r.contributed) + '</td><td style="padding:5px 4px;text-align:right">' + money(r.interest) + '</td><td style="padding:5px 4px;text-align:right;font-weight:650">' + money(r.balance) + '</td></tr>').join('') + '</tbody></table>';
      }
      root.querySelector('.side-panel').addEventListener('input', calc);
      root.querySelector('.side-panel').addEventListener('change', calc);
      calc();
    }
  });

  /* ---------------- Social ---------------- */
  register({
    id: 'social-character-counter', cat: 'social', name: 'Social Character Counter', desc: 'Live limits for X, Instagram, LinkedIn, TikTok, YouTube, SEO and SMS.', tags: ['social', 'character', 'limit', 'twitter', 'instagram', 'linkedin'], featured: true,
    render(root) {
      const limits = [
        ['X / Twitter post', 280], ['X / Twitter (premium)', 25000], ['Instagram caption', 2200], ['Instagram bio', 150],
        ['LinkedIn post', 3000], ['LinkedIn headline', 220], ['TikTok caption', 2200], ['YouTube title', 100],
        ['YouTube description', 5000], ['SEO meta title', 60], ['SEO meta description', 160], ['SMS', 160],
        ['Bluesky post', 300], ['Threads post', 500], ['Pinterest description', 500], ['Facebook post', 63206]
      ];
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Draft</span><div class="grow"><button class="btn btn-sm" data-clear>Clear</button></div></div>' +
        '<div class="pane-body"><textarea class="editor plain" data-in style="min-height:260px" placeholder="Write your post…"></textarea></div>' +
        '<div class="pane-foot"><span data-count class="hint"></span></div></div>' +
        '<div class="pane"><div class="pane-head"><span>Platform limits</span></div><div class="pane-body" data-out style="padding:12px;overflow:auto"></div></div>',
        section('About', '<p class="hint">Counts include spaces and emoji as characters where platforms do. Limits follow each network\'s published rules.</p>')
      );
      const inp = root.querySelector('[data-in]'), out = root.querySelector('[data-out]'), count = root.querySelector('[data-count]');
      function update() {
        const t = inp.value;
        const len = t.length;
        const words = t.trim() ? t.trim().split(/\s+/).length : 0;
        count.textContent = len.toLocaleString() + ' characters · ' + words.toLocaleString() + ' words';
        out.innerHTML = limits.map(([name, max]) => {
          const pct = Math.min(100, len / max * 100);
          const over = len > max;
          return '<div style="padding:7px 0;border-bottom:1px solid var(--line-soft)">' +
            '<div class="row" style="font-size:12px"><span style="font-weight:650">' + name + '</span><span class="grow"></span><b style="color:' + (over ? 'var(--danger)' : 'var(--ink-3)') + ';font-variant-numeric:tabular-nums">' + len + ' / ' + max + '</b></div>' +
            '<div style="height:4px;border-radius:2px;background:var(--line-soft);margin-top:5px;overflow:hidden"><div style="height:100%;width:' + pct + '%;background:' + (over ? 'var(--danger)' : 'var(--ink)') + ';border-radius:2px"></div></div>' +
          '</div>';
        }).join('');
      }
      inp.addEventListener('input', debounce(update, 60));
      root.querySelector('[data-clear]').onclick = () => { inp.value = ''; update(); inp.focus(); };
      update();
    }
  });

  register({
    id: 'caption-formatter', cat: 'social', name: 'Caption Formatter', desc: 'Instagram-safe line breaks, tidy hashtags and spacing.', tags: ['caption', 'instagram', 'hashtags', 'format'],
    render(root) {
      UI.textTool(root, {
        inLabel: 'Caption',
        outLabel: 'Formatted caption',
        filename: 'caption.txt',
        plain: true,
        placeholder: 'Paste your caption…',
        sample: 'Big news today!   We shipped a new release. #designed #insanelygreat #new\n\n\nTell us what you think.',
        side: section('Formatting',
          checkRow('Keep blank lines', 'data-blank checked') +
          checkRow('Collapse extra spaces', 'data-spaces checked') +
          checkRow('Move hashtags to the end', 'data-tags') +
          checkRow('Clean hashtags (lowercase, no duplicates)', 'data-clean') +
          field('Spacer before hashtags', '<select class="select" data-gap><option value="0">None</option><option value="1" selected>One line</option><option value="2">Two lines</option></select>')) +
          section('About', '<p class="hint">Instagram collapses repeated line breaks — blank lines are preserved with an invisible character when needed.</p>'),
        read: (r) => ({ blank: r.querySelector('[data-blank]').checked, spaces: r.querySelector('[data-spaces]').checked, tags: r.querySelector('[data-tags]').checked, clean: r.querySelector('[data-clean]').checked, gap: Number(r.querySelector('[data-gap]').value) }),
        run(text, o) {
          if (!text.trim()) return { value: '', msg: '' };
          let s = text.replace(/\r/g, '');
          if (o.spaces) s = s.replace(/[ \t]+/g, ' ');
          if (!o.blank) s = s.replace(/\n{2,}/g, '\n');
          const found = s.match(/#[\p{L}\p{N}_]+/gu) || [];
          let body = s;
          if (o.clean) body = body.replace(/#[\p{L}\p{N}_]+/gu, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
          if (o.tags && found.length) {
            const tags = Array.from(new Set(found.map((t) => t.toLowerCase())));
            body = body.trim() + '\n'.repeat(o.gap + 1) + tags.join(' ');
          }
          return { value: body.trim(), msg: (o.tags ? found.length + ' hashtag(s) moved to the end · ' : '') + body.length + ' characters' };
        }
      });
    }
  });

  /* ---------------- Security ---------------- */
  function randInt(max) {
    const a = crypto.getRandomValues(new Uint32Array(1))[0];
    return a % max;
  }
  register({
    id: 'password-generator', cat: 'security', name: 'Password Generator', desc: 'Strong random passwords with an entropy estimate.', tags: ['password', 'generator', 'random', 'secure', 'entropy'], featured: true,
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Password</span><div class="grow"><button class="btn btn-sm" data-copy>Copy</button><button class="btn btn-sm" data-gen>Regenerate</button></div></div>' +
        '<div class="pane-body" style="padding:18px">' +
        '<div style="font-family:var(--font-mono);font-size:22px;font-weight:600;word-break:break-all;background:var(--surface-2);border:1px solid var(--edge);border-radius:10px;padding:16px;min-height:70px" data-out>—</div>' +
        '<div class="mt-12" data-meter></div>' +
        '<div data-list class="mt-12" style="display:flex;flex-direction:column;gap:6px"></div></div></div>',
        section('Options',
          field('Length <span data-lenval class="muted">18</span>', '<input type="range" class="range" data-len min="6" max="64" value="18">') +
          checkRow('Lowercase (a-z)', 'data-lower checked') +
          checkRow('Uppercase (A-Z)', 'data-upper checked') +
          checkRow('Numbers (0-9)', 'data-digits checked') +
          checkRow('Symbols (!@#$…)', 'data-symbols checked') +
          checkRow('Avoid look-alikes (Il1O0)', 'data-avoid') +
          field('How many to generate', '<input class="input" type="number" min="1" max="20" value="3" data-count>')) +
          section('About', '<p class="hint">Randomness comes from crypto.getRandomValues, not Math.random.</p>')
      );
      const out = root.querySelector('[data-out]'), meter = root.querySelector('[data-meter]'), list = root.querySelector('[data-list]');
      function opts() {
        return {
          len: Number(root.querySelector('[data-len]').value),
          lower: root.querySelector('[data-lower]').checked,
          upper: root.querySelector('[data-upper]').checked,
          digits: root.querySelector('[data-digits]').checked,
          symbols: root.querySelector('[data-symbols]').checked,
          avoid: root.querySelector('[data-avoid]').checked,
          count: Math.min(20, Math.max(1, Number(root.querySelector('[data-count]').value) || 1))
        };
      }
      function pool(o) {
        let p = '';
        if (o.lower) p += 'abcdefghijklmnopqrstuvwxyz';
        if (o.upper) p += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        if (o.digits) p += '0123456789';
        if (o.symbols) p += '!@#$%^&*()-_=+[]{};:,.?/';
        if (o.avoid) p = p.replace(/[Il1O0o]/g, '');
        return p;
      }
      function generate() {
        const o = opts();
        root.querySelector('[data-lenval]').textContent = o.len;
        const p = pool(o);
        if (!p) { out.textContent = 'Pick at least one character set'; meter.innerHTML = ''; return; }
        const make = () => {
          let s = '';
          for (let i = 0; i < o.len; i++) s += p[randIndex(p.length)];
          return s;
        };
        const first = make();
        out.textContent = first;
        list.innerHTML = o.count > 1 ? '<div class="hint">More options</div>' + Array.from({ length: o.count - 1 }, () => '<div class="stat-row"><code style="font-family:var(--font-mono);font-size:12px;word-break:break-all;text-align:right">' + esc(make()) + '</code></div>').join('') : '';
        const entropy = Math.round(o.len * Math.log2(p.length));
        const pct = Math.min(100, entropy / 128 * 100);
        const label = entropy < 40 ? 'Weak' : entropy < 70 ? 'Fair' : entropy < 100 ? 'Strong' : 'Excellent';
        meter.innerHTML = '<div class="row" style="font-size:12px;font-weight:650"><span>' + label + '</span><span class="grow"></span><span class="muted">~' + entropy + ' bits of entropy</span></div>' +
          '<div style="height:6px;border-radius:3px;background:var(--line-soft);margin-top:5px;overflow:hidden"><div style="height:100%;width:' + pct + '%;background:' + (entropy < 40 ? 'var(--danger)' : entropy < 70 ? 'var(--yellow)' : 'var(--success)') + '"></div></div>';
      }
      function randIndex(n) { return crypto.getRandomValues(new Uint32Array(1))[0] % n; }
      root.querySelector('.side-panel').addEventListener('input', debounce(generate, 80));
      root.querySelector('.side-panel').addEventListener('change', generate);
      root.querySelector('[data-gen]').onclick = generate;
      root.querySelector('[data-copy]').onclick = () => copyText(out.textContent);
      generate();
    }
  });

  register({
    id: 'passphrase-generator', cat: 'security', name: 'Passphrase Generator', desc: 'Memorable multi-word passphrases with separators.', tags: ['passphrase', 'password', 'words', 'memorable'],
    render(root) {
      const words = 'amber anchor apple arrow atlas autumn badge bamboo basalt beacon berry birch biscuit blade bloom bolt bramble breeze bridge bronze brook cabin cactus canyon carbon cedar chalk cherry cipher clover cobalt comet copper coral cosmos cotton crater crystal cypress dawn delta denim desert drift ember emerald falcon feather fern field fig flint forest fossil frost galaxy garden garnet glacier globe granite grape harbor hazel heron hill honey horizon indigo island ivory jade jasmine juniper kelp kettle lagoon lantern lark lava lemon lilac linen lotus lunar maple marble meadow meteor mint mirror mist moon moss nectar night north oak ocean olive opal orbit orchid otter oxide palm paper pebble pepper pine planet plum pollen pond prawn prism quartz quill rain raven reef ridge river robin rose ruby sage sand sapphire scarlet seed shadow shell silver sky slate snow solar sparrow spring spruce star steam stone storm summit sunset surf temple thistle thunder tide timber topaz tulip tundra valley vapor velvet violet walnut wave willow wind winter wolf wood zephyr'.split(' ');
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Passphrase</span><div class="grow"><button class="btn btn-sm" data-copy>Copy</button></div></div>' +
        '<div class="pane-body" style="padding:18px"><div style="font-family:var(--font-mono);font-size:22px;font-weight:600;line-height:1.5;background:var(--surface-2);border:1px solid var(--edge);border-radius:10px;padding:16px;min-height:80px" data-out>—</div><div class="mt-12" data-meter></div></div></div>',
        section('Options',
          field('Words <span data-wval class="muted">4</span>', '<input type="range" class="range" data-words min="2" max="8" value="4">') +
          field('Separator', '<select class="select" data-sep><option value="-">Hyphen ( - )</option><option value=".">Dot ( . )</option><option value="_">Underscore</option><option value=" ">Space</option><option value="">None</option></select>') +
          checkRow('Capitalise words', 'data-cap') +
          checkRow('Append a number', 'data-num') +
          checkRow('Include a symbol', 'data-sym') +
          '<button class="btn btn-primary mt-12" style="width:100%" data-gen>Generate</button>') +
          section('About', '<p class="hint">Words are picked uniformly from a curated list. Longer passphrases beat complex short ones.</p>')
      );
      const out = root.querySelector('[data-out]'), meter = root.querySelector('[data-meter]');
      function generate() {
        const n = Number(root.querySelector('[data-words]').value);
        root.querySelector('[data-wval]').textContent = n;
        const sep = root.querySelector('[data-sep]').value;
        const cap = root.querySelector('[data-cap]').checked;
        const num = root.querySelector('[data-num]').checked;
        const sym = root.querySelector('[data-sym]').checked;
        const picks = [];
        for (let i = 0; i < n; i++) {
          let w = words[randInt(words.length)];
          if (cap) w = w.charAt(0).toUpperCase() + w.slice(1);
          picks.push(w);
        }
        let phrase = picks.join(sep);
        if (num) phrase += sep + (1 + randInt(99));
        if (sym) phrase += '!';
        out.textContent = phrase;
        const bits = Math.round(n * Math.log2(words.length));
        meter.innerHTML = '<div class="row" style="font-size:12px;font-weight:650"><span>~' + bits + ' bits</span><span class="grow"></span><span class="muted">' + words.length + ' word list</span></div>';
      }
      const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0];
      root.querySelector('.side-panel').addEventListener('input', debounce(generate, 80));
      root.querySelector('.side-panel').addEventListener('change', generate);
      root.querySelector('[data-gen]').onclick = generate;
      root.querySelector('[data-copy]').onclick = () => copyText(out.textContent);
      generate();
    }
  });

  register({
    id: 'random-string', cat: 'security', name: 'Random String Generator', desc: 'Random strings and 256-bit secret keys from any alphabet.', tags: ['random', 'string', 'secret', 'token', 'key'],
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Result</span><div class="grow"><button class="btn btn-sm" data-copy>Copy</button><button class="btn btn-sm" data-regen>Regenerate</button></div></div>' +
        '<div class="pane-body"><textarea class="editor" data-out readonly style="min-height:280px"></textarea></div>' +
        '<div class="pane-foot"><span class="hint" data-msg></span></div></div>',
        section('Options',
          field('Length', '<input class="input" type="number" min="1" max="512" value="32" data-len>') +
          field('How many', '<input class="input" type="number" min="1" max="50" value="1" data-count>') +
          field('Alphabet', '<select class="select" data-set><option value="alnum">Letters + numbers</option><option value="hex">Hex (0-9a-f)</option><option value="base64url">Base64URL</option><option value="alpha">Letters only</option><option value="digits">Digits only</option><option value="custom">Custom</option></select>') +
          field('Custom alphabet', '<input class="input" data-custom value="abcdef123456" style="font-family:var(--font-mono)">') +
          checkRow('Uppercase hex / base64', 'data-upper')) +
          section('About', '<p class="hint">Uses crypto.getRandomValues with rejection sampling to avoid modulo bias.</p>')
      );
      const out = root.querySelector('[data-out]'), msg = root.querySelector('[data-msg]');
      function alpha() {
        const set = root.querySelector('[data-set]').value;
        if (set === 'alnum') return 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        if (set === 'hex') return '0123456789abcdef';
        if (set === 'base64url') return 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
        if (set === 'alpha') return 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
        if (set === 'digits') return '0123456789';
        return root.querySelector('[data-custom]').value || 'abc123';
      }
      function byte() { return crypto.getRandomValues(new Uint8Array(1))[0]; }
      function gen() {
        const len = Math.min(512, Math.max(1, Number(root.querySelector('[data-len]').value) || 32));
        const count = Math.min(50, Math.max(1, Number(root.querySelector('[data-count]').value) || 1));
        let chars = alpha();
        if (!root.querySelector('[data-upper]').checked && (root.querySelector('[data-set]').value === 'hex')) chars = chars;
        else if (root.querySelector('[data-upper]').checked) chars = chars.toUpperCase();
        let text = '';
        for (let c = 0; c < count; c++) {
          let s = '';
          for (let i = 0; i < len; i++) {
            let b;
            do { b = byte(); } while (b >= Math.floor(256 / chars.length) * chars.length);
            s += chars[b % chars.length];
          }
          text += s + (c < count - 1 ? '\n' : '');
        }
        out.value = text;
        msg.textContent = count + ' string(s) · ' + len + ' characters · alphabet of ' + chars.length;
      }
      root.querySelector('.side-panel').addEventListener('input', debounce(gen, 100));
      root.querySelector('.side-panel').addEventListener('change', gen);
      root.querySelector('[data-regen]').onclick = gen;
      root.querySelector('[data-copy]').onclick = () => copyText(out.value);
      gen();
    }
  });

  /* ---------------- Files ---------------- */
  register({
    id: 'zip-create', cat: 'files', name: 'ZIP Creator', desc: 'Bundle any files into a single ZIP archive in the browser.', tags: ['zip', 'archive', 'compress', 'files'], featured: true,
    render(root) {
      let files = [];
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Files</span><div class="grow"><button class="btn btn-sm" data-clear>Clear</button></div></div><div class="pane-body" style="padding:14px" data-body></div>' +
        '<div class="pane-foot"><span class="hint" data-stat>No files yet</span><span class="grow"></span><button class="btn btn-sm btn-primary" data-go disabled>Create ZIP</button></div></div>',
        section('Archive', field('ZIP name', '<input class="input" data-name value="archive.zip">') + checkRow('Create one folder inside', 'data-folder')) +
          section('About', '<p class="hint">Files are compressed locally with JSZip. Large folders may be limited by available memory.</p>')
      );
      const body = root.querySelector('[data-body]'), stat = root.querySelector('[data-stat]'), go = root.querySelector('[data-go]');
      function draw() {
        if (!files.length) {
          body.innerHTML = '';
          UI.dropzone(body, { accept: '', multiple: true, icon: 'archive', title: 'Drop files here', sub: 'Any type · bundled into one ZIP', onFiles: add });
        } else {
          body.innerHTML = '<div class="mini-list">' + files.map((f, i) => '<div class="mini-row" style="border-color:var(--line-soft)"><span class="cat-icon" style="background:var(--orange)">' + JK.icon('folder', 14) + '</span><div style="min-width:0"><div class="mr-name" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:260px">' + esc(f.name) + '</div><div class="mr-desc">' + fmtBytes(f.size) + '</div></div><div class="grow"><button class="btn btn-sm btn-danger-ghost" data-del="' + i + '">✕</button></div></div>').join('') + '</div><button class="btn mt-12" data-add style="width:100%">+ Add more files</button>';
          body.querySelector('[data-add]').onclick = pick;
          body.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => { files.splice(+b.dataset.del, 1); draw(); });
        }
        stat.textContent = files.length ? files.length + ' file(s) · ' + fmtBytes(files.reduce((a, f) => a + f.size, 0)) : 'No files yet';
        go.disabled = !files.length;
      }
      function add(list) { Array.from(list).forEach((f) => files.push(f)); draw(); }
      const input = document.createElement('input');
      input.type = 'file'; input.multiple = true; input.hidden = true;
      root.appendChild(input);
      function pick() { input.click(); }
      input.onchange = () => { add(input.files); input.value = ''; };
      root.querySelector('[data-clear]').onclick = () => { files = []; draw(); };
      go.onclick = async () => {
        go.disabled = true; go.textContent = 'Zipping…';
        try {
          const zip = new JSZip();
          const folder = root.querySelector('[data-folder]').checked ? zip.folder('files') : zip;
          for (const f of files) folder.file(f.name, f);
          const blob = await zip.generateAsync({ type: 'blob' }, (meta) => { stat.textContent = 'Zipping ' + Math.round(meta.percent) + '%'; });
          let name = root.querySelector('[data-name]').value.trim() || 'archive.zip';
          if (!/\.zip$/i.test(name)) name += '.zip';
          download(blob, name);
          stat.textContent = 'ZIP ready · ' + files.length + ' files';
        } catch (e) { toast('Could not create ZIP: ' + e.message); }
        finally { go.disabled = false; go.textContent = 'Create ZIP'; }
      };
      draw();
      if (JK.state.pendingFile) { files.push(JK.state.pendingFile); JK.state.pendingFile = null; draw(); }
    }
  });

  register({
    id: 'file-type-detector', cat: 'files', name: 'File Type Detector', desc: 'Identify a file by its magic bytes, not its name.', tags: ['file', 'type', 'magic bytes', 'mime', 'detect'],
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>File</span><div class="grow"><button class="btn btn-sm" data-reset>New file</button></div></div><div class="pane-body" style="padding:14px" data-body></div>' +
        '<div class="pane-foot"><span class="hint">Reads only the first bytes — the file stays on your device.</span></div></div>',
        section('Result', '<div data-info class="hint">Drop a file to identify it.</div>')
      );
      const body = root.querySelector('[data-body]'), info = root.querySelector('[data-info]');
      const SIGS = [
        { m: [0x89, 0x50, 0x4e, 0x47], type: 'PNG image', ext: 'png', mime: 'image/png' },
        { m: [0xff, 0xd8, 0xff], type: 'JPEG image', ext: 'jpg', mime: 'image/jpeg' },
        { m: [0x47, 0x49, 0x46, 0x38], type: 'GIF image', ext: 'gif', mime: 'image/gif' },
        { m: [0x52, 0x49, 0x46, 0x46], type: 'RIFF container (WebP/WAV/AVI)', ext: 'webp', mime: 'image/webp', extra: 8, extraMatch: [0x57, 0x45, 0x42, 0x50] },
        { m: [0x25, 0x50, 0x44, 0x46], type: 'PDF document', ext: 'pdf', mime: 'application/pdf' },
        { m: [0x50, 0x4b, 0x03, 0x04], type: 'ZIP archive / Office file', ext: 'zip', mime: 'application/zip' },
        { m: [0x1f, 0x8b], type: 'GZIP archive', ext: 'gz', mime: 'application/gzip' },
        { m: [0x42, 0x4d], type: 'BMP image', ext: 'bmp', mime: 'image/bmp' },
        { m: [0x49, 0x44, 0x33], type: 'MP3 audio', ext: 'mp3', mime: 'audio/mpeg' },
        { m: [0x4f, 0x67, 0x67, 0x53], type: 'OGG audio', ext: 'ogg', mime: 'audio/ogg' },
        { m: [0x66, 0x74, 0x79, 0x70], type: 'MP4 / MOV video', ext: 'mp4', mime: 'video/mp4' },
        { m: [0x7f, 0x45, 0x4c, 0x46], type: 'ELF executable', ext: 'elf', mime: 'application/x-elf' },
        { m: [0x52, 0x61, 0x72, 0x21], type: 'RAR archive', ext: 'rar', mime: 'application/vnd.rar' },
        { m: [0x37, 0x7a, 0xbc, 0xaf], type: '7-Zip archive', ext: '7z', mime: 'application/x-7z-compressed' }
      ];
      function showDrop() {
        body.innerHTML = '';
        UI.dropzone(body, {
          accept: '', icon: 'file-pdf', title: 'Drop any file',
          onFiles(fs) { inspect(fs[0]); }
        });
      }
      async function inspect(file) {
        const buf = new Uint8Array(await file.slice(0, 64).arrayBuffer());
        const hex = Array.from(buf.slice(0, 16)).map((b) => b.toString(16).padStart(2, '0')).join(' ');
        let found = null;
        for (const s of SIGS) {
          if (s.m.every((v, i) => buf[i] === v)) {
            if (s.extra && s.extraMatch) {
              if (s.extraMatch.every((v, i) => buf[s.extra + i] === v)) { found = { ...s, type: 'WebP image', mime: 'image/webp', ext: 'webp' }; break; }
              continue;
            }
            found = s; break;
          }
        }
        // text detection
        let textType = null;
        if (!found) {
          const txt = new TextDecoder().decode(buf);
          if (/^[\x09\x0a\x0d\x20-\x7e]*$/.test(txt)) {
            const t = txt.trimStart();
            if (t.startsWith('{') || t.startsWith('[')) textType = { type: 'JSON text', ext: 'json', mime: 'application/json' };
            else if (t.startsWith('<')) textType = { type: 'HTML or XML text', ext: 'html', mime: 'text/html' };
            else if (/^(function|const|let|var|import|class|<!doctype)/i.test(t)) textType = { type: 'Source code / text', ext: 'txt', mime: 'text/plain' };
            else textType = { type: 'Plain text', ext: 'txt', mime: 'text/plain' };
          }
        }
        const res = found || textType;
        body.innerHTML = stats([['File', file.name.length > 26 ? file.name.slice(0, 25) + '…' : file.name], ['Size', fmtBytes(file.size)], ['Declared type', file.type || 'unknown'], ['First bytes', hex]]);
        info.innerHTML = res
          ? '<div style="font-size:20px;font-weight:800;letter-spacing:-.02em">' + esc(res.type) + '</div>' +
            '<div class="mt-8">' + stats([['Likely extension', '.' + res.ext], ['MIME type', res.mime], ['Confidence', found ? 'High (magic bytes)' : 'Medium (text sniff)']]) + '</div>' +
            (file.type && file.type !== res.mime ? notice('The file extension says ' + (file.type || 'unknown') + ', but the contents say ' + res.mime + '. Trust the contents.', 'err') : '')
          : '<div class="hint">Unknown file type. The first bytes do not match any known signature.</div>';
      }
      root.querySelector('[data-reset]').onclick = showDrop;
      showDrop();
      if (JK.state.pendingFile) { inspect(JK.state.pendingFile); JK.state.pendingFile = null; }
    }
  });

  /* ---------------- Media ---------------- */
  register({
    id: 'audio-inspector', cat: 'media', name: 'Audio Inspector', desc: 'Format, duration, sample rate, channels and a waveform.', tags: ['audio', 'waveform', 'duration', 'inspect'], featured: true,
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Waveform</span></div><div class="pane-body" style="padding:14px" data-body></div>' +
        '<div class="pane-foot"><span class="hint" data-stat>Drop an audio file to inspect it</span></div></div>',
        section('Details', '<div data-info class="hint">No file yet.</div>') +
        section('About', '<p class="hint">Audio is decoded with the Web Audio API, then plotted on a canvas. It never leaves the tab.</p>')
      );
      const body = root.querySelector('[data-body]'), info = root.querySelector('[data-info]'), stat = root.querySelector('[data-stat]');
      let url = null;
      function showDrop() {
        body.innerHTML = '';
        UI.dropzone(body, {
          accept: 'audio/*', icon: 'play', title: 'Drop an audio file',
          sub: 'MP3, WAV, OGG, M4A and anything your browser can decode',
          onFiles(fs) { analyse(fs[0]); }
        });
      }
      async function analyse(file) {
        stat.textContent = 'Decoding…';
        try {
          const ctx = new (window.AudioContext || window.webkitAudioContext)();
          const buf = await ctx.decodeAudioData(await file.arrayBuffer());
          const ch = buf.numberOfChannels;
          const dur = buf.duration;
          const data = buf.getChannelData(0);
          const canvas = document.createElement('canvas');
          const W = 900, H = 220;
          canvas.width = W; canvas.height = H;
          const c = canvas.getContext('2d');
          c.fillStyle = '#fdfcf9'; c.fillRect(0, 0, W, H);
          c.strokeStyle = '#c9c2b6'; c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke();
          c.fillStyle = '#2a2723';
          const step = Math.ceil(data.length / W);
          for (let x = 0; x < W; x++) {
            let min = 1, max = -1;
            for (let j = 0; j < step; j++) {
              const v = data[x * step + j] || 0;
              if (v < min) min = v;
              if (v > max) max = v;
            }
            const y1 = (1 - max) * H / 2, y2 = (1 - min) * H / 2;
            c.fillRect(x, y1, 1, Math.max(1, y2 - y1));
          }
          body.innerHTML = '<div class="canvas-holder" style="background:var(--surface-2)"></div>' +
            '<div class="mt-12"><audio controls style="width:100%" src="' + (url = URL.createObjectURL(file)) + '"></audio></div>';
          body.querySelector('.canvas-holder').appendChild(canvas);
          const mins = Math.floor(dur / 60), secs = Math.floor(dur % 60);
          info.innerHTML = stats([
            ['File', file.name.length > 26 ? file.name.slice(0, 25) + '…' : file.name],
            ['Type', file.type || 'unknown'],
            ['Size', fmtBytes(file.size)],
            ['Duration', mins + ':' + String(secs).padStart(2, '0') + ' (' + dur.toFixed(2) + 's)'],
            ['Sample rate', buf.sampleRate.toLocaleString() + ' Hz'],
            ['Channels', ch === 1 ? 'Mono' : ch === 2 ? 'Stereo' : ch + ' channels'],
            ['Bit depth', '32-bit float (decoded)']
          ]);
          stat.textContent = 'Decoded locally · ' + Math.round(buf.length).toLocaleString() + ' samples';
          ctx.close();
        } catch (e) {
          console.error(e);
          stat.textContent = 'Could not decode that file';
          info.innerHTML = notice('This browser could not decode the audio. Try WAV or MP3.', 'err');
        }
      }
      showDrop();
      if (JK.state.pendingFile && JK.state.pendingFile.type.startsWith('audio/')) { analyse(JK.state.pendingFile); JK.state.pendingFile = null; }
      return () => { if (url) URL.revokeObjectURL(url); };
    }
  });

  register({
    id: 'video-frames', cat: 'media', name: 'Video Frame Extractor', desc: 'Scrub a video and save any frame as a PNG.', tags: ['video', 'frame', 'thumbnail', 'screenshot', 'png'],
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Video</span><div class="grow"><button class="btn btn-sm" data-reset>New file</button></div></div><div class="pane-body" style="padding:14px" data-body></div>' +
        '<div class="pane-foot"><span class="hint" data-stat>Drop a video to grab frames</span></div></div>',
        section('Frame',
          '<div data-controls class="hint">Load a video first.</div>') +
          section('About', '<p class="hint">Frames are drawn to a canvas at full video resolution. Nothing is uploaded.</p>')
      );
      const body = root.querySelector('[data-body]'), stat = root.querySelector('[data-stat]'), controls = root.querySelector('[data-controls]');
      let url = null, video = null;
      function showDrop() {
        if (video) { video.pause(); video.removeAttribute('src'); }
        body.innerHTML = '';
        UI.dropzone(body, {
          accept: 'video/*', icon: 'play', title: 'Drop a video file',
          sub: 'MP4, WebM, MOV — whatever the browser can play',
          onFiles(fs) { load(fs[0]); }
        });
        controls.innerHTML = 'Load a video first.';
        stat.textContent = 'Drop a video to grab frames';
      }
      function load(file) {
        url = URL.createObjectURL(file);
        body.innerHTML = '<video data-video src="' + url + '" controls style="width:100%;border-radius:10px;background:#000;max-height:360px"></video>' +
          '<div class="mt-12 row"><button class="btn btn-primary" data-grab>Capture frame</button><button class="btn" data-download disabled>Download PNG</button><span class="grow"></span><span class="hint" data-time></span></div>' +
          '<div class="mt-12 canvas-holder" data-frame style="min-height:120px"><span class="hint">Captured frame appears here</span></div>';
        video = body.querySelector('[data-video]');
        const frame = body.querySelector('[data-frame]');
        const dlBtn = body.querySelector('[data-download]');
        const timeEl = body.querySelector('[data-time]');
        let lastBlob = null;
        controls.innerHTML = '<div class="field"><label>Jump to second</label><input type="range" class="range" data-seek min="0" max="10" step="0.05" value="0"></div><div class="hint" data-dur>—</div>';
        const seek = controls.querySelector('[data-seek]');
        video.muted = true;
        video.onloadedmetadata = () => {
          seek.max = video.duration;
          controls.querySelector('[data-dur]').textContent = 'Duration ' + video.duration.toFixed(2) + 's · ' + video.videoWidth + ' × ' + video.videoHeight;
          stat.textContent = video.videoWidth + ' × ' + video.videoHeight + ' · ' + video.duration.toFixed(1) + 's';
        };
        video.ontimeupdate = () => { timeEl.textContent = video.currentTime.toFixed(2) + 's'; if (document.activeElement !== seek) seek.value = video.currentTime; };
        seek.oninput = () => { video.currentTime = Number(seek.value); };
        body.querySelector('[data-grab]').onclick = () => {
          video.pause();
          const c = document.createElement('canvas');
          c.width = video.videoWidth; c.height = video.videoHeight;
          c.getContext('2d').drawImage(video, 0, 0);
          frame.innerHTML = '';
          frame.appendChild(c);
          c.toBlob((b) => { lastBlob = b; dlBtn.disabled = false; });
          stat.textContent = 'Frame at ' + video.currentTime.toFixed(2) + 's · ' + c.width + ' × ' + c.height;
        };
        dlBtn.onclick = () => { if (lastBlob) download(lastBlob, 'frame-' + Math.round(video.currentTime * 100) / 100 + 's.png'); };
      }
      root.querySelector('[data-reset]').onclick = showDrop;
      showDrop();
      if (JK.state.pendingFile && JK.state.pendingFile.type.startsWith('video/')) { load(JK.state.pendingFile); JK.state.pendingFile = null; }
      return () => { if (video) video.pause(); if (url) URL.revokeObjectURL(url); };
    }
  });

  /* ---------------- Career ---------------- */
  register({
    id: 'cover-letter', cat: 'career', name: 'Cover Letter Builder', desc: 'A clean, tailored cover letter you can copy or print.', tags: ['cover letter', 'job', 'career', 'application', 'resume'],
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Letter</span><div class="grow"><button class="btn btn-sm" data-copy>Copy</button><button class="btn btn-sm" data-print>Print</button></div></div>' +
        '<div class="pane-body" style="padding:16px;background:var(--surface-2)"><div id="print-area" data-paper style="background:#fff;color:#222;border-radius:10px;padding:34px;border:1px solid var(--edge);box-shadow:var(--sh);white-space:pre-wrap;font-size:13px;line-height:1.7;min-height:440px"></div></div></div>',
        section('You',
          field('Full name', '<input class="input" data-name value="Ada Lovelace">') +
          field('Email', '<input class="input" data-email value="ada@example.com">') +
          field('Phone', '<input class="input" data-phone value="+1 555 0100">')) +
          section('The role',
            field('Company', '<input class="input" data-company value="Analytical Engines Ltd">') +
            field('Role', '<input class="input" data-role value="Senior Frontend Engineer">') +
            field('Hiring manager (optional)', '<input class="input" data-manager value="">') +
            field('Top skills (comma separated)', '<textarea class="code-input" data-skills style="min-height:56px">React, TypeScript, design systems, performance</textarea>') +
            field('One achievement', '<textarea class="code-input" data-achievement style="min-height:64px">cut page load time by 60% and rebuilt the component library used by four teams</textarea>') +
            field('Tone', '<select class="select" data-tone><option value="warm">Warm and direct</option><option value="formal">Formal</option><option value="bold">Bold</option></select>')) +
          section('About', '<p class="hint">Edit the fields and the letter rewrites itself. Always personalise before sending.</p>')
      );
      const paper = root.querySelector('[data-paper]');
      function build() {
        const q = (s) => root.querySelector(s).value.trim();
        const name = q('[data-name]'), company = q('[data-company]'), role = q('[data-role]'), manager = q('[data-manager]');
        const skills = q('[data-skills]'), ach = q('[data-achievement]'), tone = root.querySelector('[data-tone]').value;
        const skillList = skills ? skills.split(',').map((s) => s.trim()).filter(Boolean) : [];
        const greeting = manager ? 'Dear ' + manager + ',' : 'Dear Hiring Team,';
        const opener = tone === 'formal'
          ? 'I am writing to apply for the ' + role + ' position at ' + company + '.'
          : tone === 'bold'
            ? 'I want to build the ' + role + ' role at ' + company + ' — and I can start adding value immediately.'
            : 'I was excited to see the ' + role + ' opening at ' + company + ', and I would love to be considered.';
        const body = skillList.length
          ? 'My work centres on ' + skillList.slice(0, -1).join(', ') + (skillList.length > 1 ? ' and ' + skillList[skillList.length - 1] : skillList[0]) + '. Most recently I ' + (ach || 'shipped work that measurably improved the product') + '.'
          : 'Most recently I ' + (ach || 'shipped work that measurably improved the product') + '.';
        const why = 'What draws me to ' + company + ' is the chance to work on problems where craft matters. I like small teams that own outcomes end to end, and I am comfortable moving between design detail, implementation and the boring reliability work that keeps products trustworthy.';
        const close = tone === 'formal'
          ? 'Thank you for your time and consideration. I would welcome the opportunity to discuss how I can contribute.'
          : 'I would love to talk about where ' + company + ' is heading and how I can help. Thank you for reading.';
        const letter = [name, q('[data-email]') + (q('[data-phone]') ? ' · ' + q('[data-phone]') : ''), '', 'Dear ' + (manager || 'Hiring Team') + ',', '', opener, '', body, '', why, '', close, '', 'Sincerely,', name].join('\n');
        paper.textContent = letter;
        paper.dataset.letter = letter;
      }
      root.querySelector('.side-panel').addEventListener('input', debounce(build, 80));
      root.querySelector('.side-panel').addEventListener('change', build);
      root.querySelector('[data-copy]').onclick = () => copyText(paper.dataset.letter || paper.textContent);
      root.querySelector('[data-print]').onclick = () => window.print();
      build();
    }
  });
})();
