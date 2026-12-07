/* Developer tools */
(function () {
  const { register, esc, toast, copyText, download, debounce } = JK;
  const { section, field, checkRow, stats, notice } = UI;

  function b64encode(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
  }
  function b64decode(str) {
    const bin = atob(str.replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  JK.b64 = { encode: b64encode, decode: b64decode };

  register({
    id: 'base64', cat: 'developer', name: 'Base64 Encoder', desc: 'Encode or decode text and files as Base64, including URL-safe.', tags: ['base64', 'encode', 'decode', 'data url'], featured: true,
    render(root) {
      UI.textTool(root, {
        inLabel: 'Text',
        outLabel: 'Base64 / text',
        filename: 'base64.txt',
        placeholder: 'Type text to encode, or paste Base64 to decode…',
        sample: 'Free Jellykit runs in your browser.',
        side: section('Options',
          field('Direction', '<select class="select" data-mode><option value="encode">Text → Base64</option><option value="decode">Base64 → Text</option></select>') +
          checkRow('URL-safe alphabet', 'data-url') +
          checkRow('Wrap lines at 76 characters', 'data-wrap')) +
          section('About', '<p class="hint">Unicode is handled through UTF-8, so emoji survive the round trip.</p>'),
        read: (r) => ({ mode: r.querySelector('[data-mode]').value, url: r.querySelector('[data-url]').checked, wrap: r.querySelector('[data-wrap]').checked }),
        run(text, o) {
          if (!text) return { value: '', msg: '' };
          if (o.mode === 'encode') {
            let v = b64encode(text);
            if (o.url) v = v.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
            if (o.wrap) v = v.replace(/(.{76})/g, '$1\n');
            return { value: v, msg: v.replace(/\s/g, '').length + ' Base64 characters' };
          }
          try {
            let src = text.replace(/-/g, '+').replace(/_/g, '/').trim();
            while (src.length % 4) src += '=';
            const v = b64decode(src);
            return { value: v, msg: 'Decoded ' + text.length + ' characters' };
          } catch (e) { return { value: '', msg: 'That does not look like valid Base64', error: true }; }
        }
      });
    }
  });

  register({
    id: 'url-encoder', cat: 'developer', name: 'URL Encoder', desc: 'Percent-encode text or decode URLs and query strings.', tags: ['url', 'encode', 'decode', 'percent', 'query'],
    render(root) {
      UI.textTool(root, {
        inLabel: 'Input',
        outLabel: 'Output',
        filename: 'url.txt',
        placeholder: 'Paste a URL or some text…',
        sample: 'https://example.com/search?q=hello world&lang=en',
        side: section('Options',
          field('Direction', '<select class="select" data-mode><option value="encode">Encode</option><option value="decode">Decode</option></select>') +
          field('Scope', '<select class="select" data-part><option value="component">Component (encode / : ? & =)</option><option value="uri">Whole URL (keep : / ? & =)</option></select>')) +
          section('About', '<p class="hint">Malformed percent sequences are reported instead of silently breaking.</p>'),
        read: (r) => ({ mode: r.querySelector('[data-mode]').value, part: r.querySelector('[data-part]').value }),
        run(text, o) {
          if (!text) return { value: '', msg: '' };
          try {
            const v = o.mode === 'encode'
              ? (o.part === 'uri' ? encodeURI(text) : encodeURIComponent(text))
              : (o.part === 'uri' ? decodeURI(text) : decodeURIComponent(text));
            return { value: v, msg: v.length + ' characters' };
          } catch (e) { return { value: '', msg: 'Malformed input — ' + e.message, error: true }; }
        }
      });
    }
  });

  register({
    id: 'html-entities', cat: 'developer', name: 'HTML Entities', desc: 'Escape text as HTML entities or turn them back into characters.', tags: ['html', 'entities', 'escape', 'encode'],
    render(root) {
      UI.textTool(root, {
        inLabel: 'Input',
        outLabel: 'Output',
        filename: 'html.txt',
        placeholder: 'Paste HTML or plain text…',
        sample: '<div class="card">Tom & Jerry\'s "quotes"</div>',
        side: section('Options',
          field('Direction', '<select class="select" data-mode><option value="encode">Escape → entities</option><option value="decode">Entities → text</option></select>') +
          checkRow('Encode all non-ASCII characters', 'data-all')) +
          section('About', '<p class="hint">Decoding accepts named and numeric entities.</p>'),
        read: (r) => ({ mode: r.querySelector('[data-mode]').value, all: r.querySelector('[data-all]').checked }),
        run(text, o) {
          if (!text) return { value: '', msg: '' };
          if (o.mode === 'encode') {
            let v = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
            if (o.all) v = v.replace(/[^\x00-\x7F]/g, (c) => '&#' + c.charCodeAt(0) + ';');
            return { value: v, msg: 'Escaped' };
          }
          const ta = document.createElement('textarea');
          ta.innerHTML = text;
          return { value: ta.value, msg: 'Decoded' };
        }
      });
    }
  });

  register({
    id: 'hash-generator', cat: 'developer', name: 'Hash Generator', desc: 'SHA-1, SHA-256, SHA-384, SHA-512 and HMAC digests.', tags: ['hash', 'sha256', 'sha512', 'hmac', 'digest'],
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Input text</span><div class="grow"><button class="btn btn-sm" data-sample>Sample</button><button class="btn btn-sm" data-clear>Clear</button></div></div>' +
        '<div class="pane-body"><textarea class="editor" data-in spellcheck="false" placeholder="Type text to hash…"></textarea></div>' +
        '<div class="pane-foot"><span class="hint">Hashes are computed with the browser\'s Web Crypto API.</span></div></div>' +
        '<div class="pane"><div class="pane-head"><span>Digest</span><div class="grow"><button class="btn btn-sm" data-copy>Copy</button></div></div>' +
        '<div class="pane-body" data-out style="padding:12px;overflow:auto"></div>' +
        '<div class="pane-foot"><span data-msg class="hint"></span></div></div>',
        section('Options',
          field('Algorithm for the copy button', '<select class="select" data-alg><option>SHA-256</option><option>SHA-1</option><option>SHA-384</option><option>SHA-512</option></select>') +
          field('HMAC secret (optional)', '<input class="input" data-key placeholder="leave empty for plain hash">') +
          '<p class="hint">With a secret, an HMAC digest is produced for the selected algorithm.</p>') +
          section('About', '<p class="hint">Nothing is sent to a server; all digests are computed locally.</p>')
      );
      const inp = root.querySelector('[data-in]');
      const out = root.querySelector('[data-out]');
      const msg = root.querySelector('[data-msg]');
      let current = {};
      async function compute() {
        const text = inp.value;
        if (!text) { out.innerHTML = '<div class="hint">Type something to hash.</div>'; msg.textContent = ''; return; }
        const enc = new TextEncoder();
        const algs = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
        const keyStr = root.querySelector('[data-key]').value;
        const rows = [];
        current = {};
        for (const alg of algs) {
          let buf;
          if (keyStr) {
            const key = await crypto.subtle.importKey('raw', enc.encode(keyStr), { name: 'HMAC', hash: alg }, false, ['sign']);
            buf = await crypto.subtle.sign('HMAC', key, enc.encode(text));
          } else {
            buf = await crypto.subtle.digest(alg, enc.encode(text));
          }
          const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
          current[alg] = hex;
          rows.push('<div class="stat-row" style="align-items:flex-start;gap:14px"><span style="white-space:nowrap;font-weight:650">' + (keyStr ? 'HMAC-' : '') + alg + '</span><code style="font-size:11px;word-break:break-all;text-align:right;font-family:var(--font-mono)">' + hex + '</code></div>');
        }
        out.innerHTML = rows.join('');
        msg.textContent = (keyStr ? 'HMAC' : '') + ' digest of ' + text.length + ' characters';
      }
      inp.addEventListener('input', debounce(compute, 160));
      root.querySelector('[data-key]').addEventListener('input', debounce(compute, 160));
      root.querySelector('[data-sample]').onclick = () => { inp.value = 'hello world'; compute(); };
      root.querySelector('[data-clear]').onclick = () => { inp.value = ''; compute(); };
      root.querySelector('[data-copy]').onclick = () => {
        const alg = root.querySelector('[data-alg]').value;
        if (!current[alg]) return toast('Nothing to copy yet');
        copyText(current[alg]);
      };
      compute();
    }
  });

  register({
    id: 'uuid-generator', cat: 'developer', name: 'UUID Generator', desc: 'Generate UUID v4 or time-ordered v7 identifiers in bulk.', tags: ['uuid', 'guid', 'v4', 'v7', 'id'],
    render(root) {
      function uuidv4() {
        if (crypto.randomUUID) return crypto.randomUUID();
        const b = crypto.getRandomValues(new Uint8Array(16));
        b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
        const h = Array.from(b).map((x) => x.toString(16).padStart(2, '0')).join('');
        return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
      }
      function uuidv7() {
        const ts = Date.now().toString(16).padStart(12, '0');
        const rand = Array.from(crypto.getRandomValues(new Uint8Array(10))).map((x) => x.toString(16).padStart(2, '0')).join('');
        let hex = ts + rand;
        hex = hex.slice(0, 12) + '7' + hex.slice(13, 16) + ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16) + hex.slice(17);
        return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
      }
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Generated IDs</span><div class="grow"><button class="btn btn-sm" data-copy>Copy all</button><button class="btn btn-sm" data-dl>Download</button></div></div>' +
        '<div class="pane-body"><textarea class="editor" data-out readonly style="min-height:420px"></textarea></div>' +
        '<div class="pane-foot"><span data-msg class="hint"></span></div></div>',
        section('Generator',
          field('Version', '<select class="select" data-version><option value="v4">v4 — random</option><option value="v7">v7 — time ordered</option><option value="both">Both, paired</option></select>') +
          field('How many', '<input class="input" type="number" min="1" max="500" value="8" data-count>') +
          checkRow('Uppercase', 'data-upper') +
          checkRow('Without hyphens', 'data-nohyphen') +
          '<button class="btn btn-primary mt-12" style="width:100%" data-gen>Generate</button>') +
          section('About', '<p class="hint">v4 is fully random. v7 starts with a millisecond timestamp, so IDs sort by creation time.</p>')
      );
      const out = root.querySelector('[data-out]');
      function gen() {
        const n = Math.max(1, Math.min(500, Number(root.querySelector('[data-count]').value) || 8));
        const ver = root.querySelector('[data-version]').value;
        const upper = root.querySelector('[data-upper]').checked;
        const nohyphen = root.querySelector('[data-nohyphen]').checked;
        const list = [];
        for (let i = 0; i < n; i++) {
          if (ver === 'v4') list.push(uuidv4());
          else if (ver === 'v7') list.push(uuidv7());
          else list.push(uuidv4() + '  ' + uuidv7());
        }
        out.value = list.map((x) => {
          let v = x;
          if (upper) v = v.toUpperCase();
          if (nohyphen) v = v.replace(/-/g, '');
          return v;
        }).join('\n');
        root.querySelector('[data-msg]').textContent = n + ' identifier(s) generated';
      }
      root.querySelector('[data-gen]').onclick = gen;
      root.querySelectorAll('select,input[type=number],input[type=checkbox]').forEach((el) => el.addEventListener('change', gen));
      root.querySelector('[data-copy]').onclick = () => copyText(out.value);
      root.querySelector('[data-dl]').onclick = () => download(out.value, 'uuids.txt');
      gen();
    }
  });

  register({
    id: 'timestamp-converter', cat: 'developer', name: 'Timestamp Converter', desc: 'Unix time, ISO 8601, local time and time zones.', tags: ['unix', 'epoch', 'timestamp', 'date', 'iso'],
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Convert</span></div><div class="pane-body" style="padding:14px;gap:12px" data-body>' +
        '<div class="field"><label>Timestamp or date</label><input class="input" data-val placeholder="1700000000, 2024-01-01 or 2024-01-01T12:00:00Z"></div>' +
        '<div class="row"><button class="btn btn-sm" data-now>Use now</button><button class="btn btn-sm" data-ms>Treat as milliseconds</button></div>' +
        '<div data-res></div>' +
        '</div></div>',
        section('Live clock', '<div class="hint" data-clock>—</div><button class="btn btn-sm mt-12" data-copy style="width:100%">Copy current epoch</button>') +
        section('About', '<p class="hint">Unix time counts seconds since 1 January 1970 UTC. Milliseconds are detected automatically for 13-digit values.</p>')
      );
      const inp = root.querySelector('[data-val]');
      const res = root.querySelector('[data-res]');
      const clock = root.querySelector('[data-clock]');
      let asMs = false;
      function convert() {
        const raw = inp.value.trim();
        if (!raw) { res.innerHTML = '<div class="hint">Enter a value above.</div>'; return; }
        let d;
        if (/^-?\d+(\.\d+)?$/.test(raw)) {
          const n = Number(raw);
          const ms = asMs || Math.abs(n) > 1e11;
          d = new Date(ms ? n : n * 1000);
          if (isNaN(d)) { res.innerHTML = notice('Invalid number', 'err'); return; }
        } else {
          d = new Date(raw);
          if (isNaN(d)) { res.innerHTML = notice('Could not parse that date', 'err'); return; }
        }
        res.innerHTML = stats([
          ['Unix seconds', String(Math.floor(d.getTime() / 1000))],
          ['Unix milliseconds', String(d.getTime())],
          ['ISO 8601 (UTC)', d.toISOString()],
          ['Local time', d.toLocaleString()],
          ['Date only', d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })],
          ['UTC string', d.toUTCString()],
          ['Relative', relative(d)]
        ]);
      }
      function relative(d) {
        const s = Math.round((d.getTime() - Date.now()) / 1000);
        const abs = Math.abs(s);
        const units = [[31536000, 'year'], [2592000, 'month'], [604800, 'week'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
        for (const [size, name] of units) {
          if (abs >= size) {
            const n = Math.floor(abs / size);
            return n + ' ' + name + (n > 1 ? 's' : '') + (s < 0 ? ' ago' : ' from now');
          }
        }
        return abs + ' seconds' + (s < 0 ? ' ago' : ' from now');
      }
      inp.addEventListener('input', debounce(convert, 120));
      root.querySelector('[data-now]').onclick = () => { inp.value = String(Math.floor(Date.now() / 1000)); asMs = false; convert(); };
      root.querySelector('[data-ms]').onclick = () => { asMs = !asMs; convert(); };
      root.querySelector('[data-copy]').onclick = () => copyText(String(Math.floor(Date.now() / 1000)));
      const tick = () => {
        const now = new Date();
        clock.innerHTML = '<b style="font-size:18px;font-family:var(--font-mono);color:var(--ink)">' + Math.floor(now.getTime() / 1000) + '</b><br>' + now.toISOString() + '<br>' + now.toLocaleString();
      };
      tick();
      const timer = setInterval(tick, 1000);
      convert();
      return () => clearInterval(timer);
    }
  });

  register({
    id: 'regex-tester', cat: 'developer', name: 'Regex Tester', desc: 'Live matching, capture groups, replace and highlighted hits.', tags: ['regex', 'regular expression', 'match', 'test'], featured: true,
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Test string</span></div><div class="pane-body"><textarea class="editor" data-text spellcheck="false" placeholder="Paste the text to search…">due 2025-03 or 2025-04</textarea></div>' +
        '<div class="pane-foot"><span data-count class="hint"></span></div></div>' +
        '<div class="pane"><div class="pane-head"><span>Matches</span><div class="grow"><button class="btn btn-sm" data-copy>Copy matches</button></div></div><div class="pane-body" data-res style="padding:12px;overflow:auto"></div></div>',
        section('Pattern',
          field('Regular expression', '<input class="input" data-pattern value="\\d{4}-\\d{2}" style="font-family:var(--font-mono)">') +
          '<div class="check"><span>Flags</span><span style="font-family:var(--font-mono);font-size:12px">' +
          '<label class="row" style="gap:4px"><input type="checkbox" data-flag="g" checked>g</label> ' +
          '<label class="row" style="gap:4px"><input type="checkbox" data-flag="i">i</label> ' +
          '<label class="row" style="gap:4px"><input type="checkbox" data-flag="m">m</label> ' +
          '<label class="row" style="gap:4px"><input type="checkbox" data-flag="s">s</label></span></div>') +
          section('Replace', field('Replacement', '<input class="input" data-replace placeholder="$1">') + '<button class="btn btn-sm" data-replace-run style="width:100%">Replace all</button><div data-replaced class="hint mt-12"></div>') +
          section('Cheatsheet', '<p class="hint"><code>\\\\d</code> digit · <code>\\\\w</code> word · <code>\\\\s</code> space · <code>.</code> any · <code>(...)</code> group · <code>+</code> one or more · <code>*</code> zero or more</p>')
      );
      const pattern = root.querySelector('[data-pattern]');
      const text = root.querySelector('[data-text]');
      const res = root.querySelector('[data-res]');
      const countEl = root.querySelector('[data-count]');
      let matches = [];
      function flags() {
        return Array.from(root.querySelectorAll('[data-flag]')).filter((c) => c.checked).map((c) => c.dataset.flag).join('');
      }
      function run() {
        const p = pattern.value;
        if (!p) { res.innerHTML = '<div class="hint">Enter a regular expression to start matching.</div>'; countEl.textContent = ''; matches = []; return; }
        let rx;
        try { rx = new RegExp(p, flags()); }
        catch (e) { res.innerHTML = notice(e.message, 'err'); countEl.textContent = 'Invalid pattern'; matches = []; return; }
        const src = text.value;
        matches = [];
        if (rx.global) {
          let m; let guard = 0;
          while ((m = rx.exec(src)) && guard++ < 5000) {
            matches.push({ index: m.index, value: m[0], groups: m.slice(1) });
            if (m[0] === '') rx.lastIndex++;
          }
        } else {
          const m = rx.exec(src);
          if (m) matches.push({ index: m.index, value: m[0], groups: m.slice(1) });
        }
        countEl.textContent = matches.length + ' match(es)' + (rx.global ? '' : ' (add g for all)');
        if (!matches.length) { res.innerHTML = '<div class="hint">No matches.</div>'; return; }
        let html = '';
        let cursor = 0;
        matches.slice(0, 300).forEach((m, i) => {
          html += '<span>' + esc(src.slice(cursor, m.index)) + '</span>';
          html += '<mark style="background:var(--yellow);color:#111;border-radius:3px;padding:0 2px">' + esc(m.value || '∅') + '</mark>';
          cursor = m.index + m.value.length;
        });
        html += '<span>' + esc(src.slice(cursor)) + '</span>';
        res.innerHTML = '<div style="font-family:var(--font-mono);font-size:12px;line-height:1.7;white-space:pre-wrap;border:1px solid var(--line-soft);border-radius:8px;padding:10px;background:var(--field);max-height:220px;overflow:auto">' + html + '</div>' +
          '<div class="mt-12">' + matches.slice(0, 100).map((m, i) => '<div class="stat-row"><span>#' + (i + 1) + ' @ ' + m.index + (m.groups.length ? ' · ' + m.groups.map((g, j) => '$' + (j + 1) + '=' + (g == null ? '—' : esc(g))).join(' ') : '') + '</span><b>' + esc(m.value) + '</b></div>').join('') + '</div>';
      }
      [pattern, text].forEach((el) => el.addEventListener('input', debounce(run, 90)));
      root.querySelectorAll('[data-flag]').forEach((c) => c.addEventListener('change', run));
      root.querySelector('[data-copy]').onclick = () => copyText(matches.map((m) => m.value).join('\n'));
      root.querySelector('[data-replace-run]').onclick = () => {
        try {
          const rx = new RegExp(pattern.value, flags().includes('g') ? flags() : flags() + 'g');
          const out = text.value.replace(rx, root.querySelector('[data-replace]').value);
          root.querySelector('[data-replaced]').innerHTML = '<div class="notice ok" style="white-space:pre-wrap;max-height:180px;overflow:auto">' + esc(out) + '</div>';
        } catch (e) { root.querySelector('[data-replaced]').innerHTML = notice(e.message, 'err'); }
      };
      run();
    }
  });

  register({
    id: 'diff-checker', cat: 'developer', name: 'Diff Checker', desc: 'Compare two texts line by line and see what changed.', tags: ['diff', 'compare', 'text', 'changes'],
    render(root) {
      UI.shell(root,
        '<div class="split card" style="min-height:0">' +
        '<div class="pane" style="min-height:200px"><div class="pane-head"><span>Original</span></div><div class="pane-body"><textarea class="editor" data-a style="min-height:220px" spellcheck="false"></textarea></div></div>' +
        '<div class="pane" style="min-height:200px"><div class="pane-head"><span>Changed</span></div><div class="pane-body"><textarea class="editor" data-b style="min-height:220px" spellcheck="false"></textarea></div></div></div>' +
        '<div class="pane"><div class="pane-head"><span>Difference</span><div class="grow"><button class="btn btn-sm" data-copy>Copy</button></div></div><div class="pane-body" data-res style="padding:12px;overflow:auto;font-family:var(--font-mono);font-size:12px"></div>' +
        '<div class="pane-foot"><span data-msg class="hint"></span></div></div>',
        section('Options', checkRow('Ignore whitespace', 'data-ws') + checkRow('Ignore case', 'data-case') + '<button class="btn btn-sm mt-12" style="width:100%" data-sample>Load sample</button>') +
        section('About', '<p class="hint">Lines are compared with a longest-common-subsequence diff. Additions are green, removals are red.</p>')
      );
      const a = root.querySelector('[data-a]'), b = root.querySelector('[data-b]'), res = root.querySelector('[data-res]'), msg = root.querySelector('[data-msg]');
      a.value = 'The quick brown fox\njumps over the lazy dog\nline three stays\nold line to remove';
      b.value = 'The quick brown fox\njumps over the lazy dog\nline three stays\nbrand new line\nand another';
      function norm(l) {
        let s = l;
        if (root.querySelector('[data-ws]').checked) s = s.trim().replace(/\s+/g, ' ');
        if (root.querySelector('[data-case]').checked) s = s.toLowerCase();
        return s;
      }
      function diff() {
        const A = a.value.split('\n'), B = b.value.split('\n');
        const n = A.length, m = B.length;
        if (n * m > 900000) { res.textContent = 'Input is too large to compare here.'; return; }
        const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
        for (let i = n - 1; i >= 0; i--) {
          for (let j = m - 1; j >= 0; j--) {
            dp[i][j] = norm(A[i]) === norm(B[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
          }
        }
        const out = [];
        let i = 0, j = 0, add = 0, del = 0;
        while (i < n && j < m) {
          if (norm(A[i]) === norm(B[j])) { out.push({ t: ' ', v: A[i] }); i++; j++; }
          else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ t: '-', v: A[i] }); i++; del++; }
          else { out.push({ t: '+', v: B[j] }); j++; add++; }
        }
        while (i < n) { out.push({ t: '-', v: A[i++] }); del++; }
        while (j < m) { out.push({ t: '+', v: B[j++] }); add++; }
        res.innerHTML = out.map((l) => {
          const color = l.t === '+' ? 'background:color-mix(in srgb,var(--success) 14%,transparent)' : l.t === '-' ? 'background:color-mix(in srgb,var(--danger) 12%,transparent)' : '';
          return '<div style="' + color + ';padding:2px 6px;white-space:pre-wrap;border-radius:3px"><span style="display:inline-block;width:14px;color:var(--ink-4)">' + l.t + '</span>' + esc(l.v) + '</div>';
        }).join('');
        msg.textContent = add + ' added · ' + del + ' removed · ' + (out.length - add - del) + ' unchanged';
      }
      [a, b].forEach((el) => el.addEventListener('input', debounce(diff, 120)));
      root.querySelectorAll('[data-ws],[data-case]').forEach((el) => el.addEventListener('change', diff));
      root.querySelector('[data-sample]').onclick = () => {
        a.value = 'alpha\nbeta\ngamma\ndelta';
        b.value = 'alpha\nbeta changed\ngamma\nepsilon';
        diff();
      };
      root.querySelector('[data-copy]').onclick = () => copyText(res.innerText);
      diff();
    }
  });

  register({
    id: 'jwt-decoder', cat: 'developer', name: 'JWT Decoder', desc: 'Read a token’s header, claims and expiry, and verify HMAC signatures.', tags: ['jwt', 'token', 'decode', 'claims', 'auth'],
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Token</span><div class="grow"><button class="btn btn-sm" data-sample>Sample</button></div></div><div class="pane-body"><textarea class="editor" data-token spellcheck="false" placeholder="Paste a JWT (header.payload.signature)…" style="min-height:150px"></textarea></div>' +
        '<div class="pane-foot"><span data-status class="hint"></span></div></div>' +
        '<div class="split card"><div class="pane" style="min-height:180px"><div class="pane-head"><span>Header</span></div><div class="pane-body"><textarea class="editor" data-header readonly style="min-height:160px"></textarea></div></div>' +
        '<div class="pane" style="min-height:180px"><div class="pane-head"><span>Payload</span></div><div class="pane-body"><textarea class="editor" data-payload readonly style="min-height:160px"></textarea></div></div></div>',
        section('Signature', field('HMAC secret', '<input class="input" data-secret placeholder="HS256 secret">') + '<div data-sig class="hint">Paste a secret to verify HS256 / HS384 / HS512.</div>') +
          section('About', '<p class="hint">Decoding needs no key. Tokens are never transmitted anywhere.</p>')
      );
      const token = root.querySelector('[data-token]');
      const header = root.querySelector('[data-header]');
      const payload = root.querySelector('[data-payload]');
      const status = root.querySelector('[data-status]');
      const sig = root.querySelector('[data-sig]');
      const secretEl = root.querySelector('[data-secret]');
      function b64u(s) {
        s = s.replace(/-/g, '+').replace(/_/g, '/');
        while (s.length % 4) s += '=';
        return decodeURIComponent(Array.from(atob(s)).map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
      }
      async function verify(h, p, signature, key) {
        if (!key) { sig.textContent = 'Paste a secret to verify HS256 / HS384 / HS512.'; return; }
        try {
          const alg = h.alg;
          const enc = new TextEncoder();
          const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: alg.replace('HS', 'SHA-') }, false, ['sign']);
          const mac = await crypto.subtle.sign('HMAC', k, enc.encode(p));
          const b64 = btoa(String.fromCharCode(...new Uint8Array(mac))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
          sig.innerHTML = b64 === signature
            ? '<span style="color:var(--success);font-weight:700">Signature verified</span>'
            : '<span style="color:var(--danger);font-weight:700">Signature does not match</span>';
        } catch (e) { sig.innerHTML = notice('Could not verify: ' + e.message, 'err'); }
      }
      function decode() {
        const t = token.value.trim();
        if (!t) { header.value = ''; payload.value = ''; status.textContent = ''; return; }
        const parts = t.split('.');
        if (parts.length < 2) { status.textContent = 'Not a JWT — expected three dot-separated parts.'; return; }
        try {
          const h = JSON.parse(b64u(parts[0]));
          const p = JSON.parse(b64u(parts[1]));
          header.value = JSON.stringify(h, null, 2);
          payload.value = JSON.stringify(p, null, 2);
          let s = 'Header and payload decoded.';
          if (p.exp) {
            const exp = new Date(p.exp * 1000);
            s += ' Expires ' + exp.toLocaleString() + (exp.getTime() < Date.now() ? ' — EXPIRED' : '');
          }
          status.textContent = s;
          if (parts[2]) {
            if (parts[2].length && parts.length === 3) verify(h, parts[0] + '.' + parts[1], parts[2], secretEl.value);
          } else sig.textContent = 'This token has no signature.';
        } catch (e) { status.textContent = 'Could not decode this token: ' + e.message; header.value = ''; payload.value = ''; }
      }
      token.addEventListener('input', debounce(decode, 120));
      secretEl.addEventListener('input', debounce(decode, 160));
      root.querySelector('[data-sample]').onclick = () => {
        token.value = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoxOTAwMDAwMDAwfQ.3l0h2fS3c6fU2C7bRZi0TXwFyD4z8pJ0m6q1yGxKk4o';
        secretEl.value = 'secret';
        decode();
      };
      decode();
    }
  });

  register({
    id: 'sql-formatter', cat: 'developer', name: 'SQL Formatter', desc: 'Format SQL keywords, clauses and indentation for readability.', tags: ['sql', 'format', 'database', 'query'],
    render(root) {
      const keywords = 'SELECT|FROM|WHERE|INNER JOIN|LEFT JOIN|RIGHT JOIN|FULL JOIN|JOIN|GROUP BY|ORDER BY|HAVING|LIMIT|OFFSET|INSERT INTO|VALUES|UPDATE|SET|DELETE FROM|CREATE TABLE|ALTER TABLE|DROP TABLE|UNION ALL|UNION|ON|AS|AND|OR|NOT|IN|CASE|WHEN|THEN|ELSE|END';
      UI.textTool(root, {
        inLabel: 'SQL',
        outLabel: 'Formatted SQL',
        filename: 'query.sql',
        placeholder: 'SELECT * FROM users WHERE active = 1;',
        sample: 'select u.id, u.name, count(o.id) as orders from users u left join orders o on o.user_id = u.id where u.active = 1 and u.created_at > \'2024-01-01\' group by u.id, u.name order by orders desc limit 20;',
        side: section('Options', checkRow('Uppercase keywords', 'data-upper checked') + checkRow('New line per clause', 'data-lines checked') + field('Indent size', '<select class="select" data-indent><option value="2">2 spaces</option><option value="4">4 spaces</option></select>')) +
          section('About', '<p class="hint">A lightweight formatter: it splits clauses, one per line, and indents conditions.</p>'),
        read: (r) => ({ upper: r.querySelector('[data-upper]').checked, lines: r.querySelector('[data-lines]').checked, indent: r.querySelector('[data-indent]').value }),
        run(text, o) {
          if (!text.trim()) return { value: '', msg: '' };
          const ind = ' '.repeat(Number(o.indent));
          const rx = new RegExp('\\s*\\b(' + keywords + ')\\b\\s*', 'gi');
          let out = text.replace(/;?\s*$/, ';').replace(rx, (m, kw) => {
            let k = kw.replace(/\s+/g, ' ');
            if (o.upper) k = k.toUpperCase();
            const maj = /^(SELECT|FROM|WHERE|GROUP BY|ORDER BY|HAVING|LIMIT|OFFSET|INSERT INTO|VALUES|UPDATE|SET|DELETE FROM|CREATE TABLE|ALTER TABLE|DROP TABLE|UNION ALL|UNION|INNER JOIN|LEFT JOIN|RIGHT JOIN|FULL JOIN|JOIN)$/i.test(k);
            return (o.lines && maj ? '\n' : ' ') + k + ' ';
          }).trim();
          if (o.lines) {
            out = out.split('\n').map((line) => {
              const t = line.trim();
              if (/^(WHERE|AND|OR|ON|HAVING)\b/i.test(t)) return ind + t;
              return t;
            }).join('\n');
          }
          return { value: out, msg: out.split('\n').length + ' lines' };
        }
      });
    }
  });
})();
