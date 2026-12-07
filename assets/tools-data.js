/* Data tools */
(function () {
  const { register } = JK;
  const { section, field, checkRow, stats } = UI;

  function parseCSV(text, delim) {
    delim = delim || ',';
    const rows = [];
    let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === delim) { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (c === '\r') { /* ignore */ }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter((r) => r.some((v) => v !== ''));
  }
  function toCSV(rows, delim) {
    delim = delim || ',';
    return rows.map((r) => r.map((v) => {
      const s = String(v == null ? '' : v);
      return /[",\n\r]/.test(s) || s.includes(delim) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(delim)).join('\n');
  }
  JK.csv = { parse: parseCSV, toCSV: toCSV };

  function sortKeys(v) {
    if (Array.isArray(v)) return v.map(sortKeys);
    if (v && typeof v === 'object') {
      const out = {};
      Object.keys(v).sort((a, b) => a.localeCompare(b)).forEach((k) => { out[k] = sortKeys(v[k]); });
      return out;
    }
    return v;
  }

  register({
    id: 'json-formatter', cat: 'data', name: 'JSON Formatter', desc: 'Pretty-print, validate and minify JSON with clear errors.', tags: ['json', 'beautify', 'pretty', 'validate', 'minify', 'format'], featured: true,
    render(root) {
      UI.textTool(root, {
        inLabel: 'JSON',
        outLabel: 'Formatted JSON',
        placeholder: 'Paste JSON here…  {"tool":"json","local":true}',
        filename: 'formatted.json',
        mime: 'application/json',
        sample: '{"name":"Free Jellykit","local":true,"tools":[1,2,3],"nested":{"ok":true,"count":42}}',
        side: section('Formatting',
          field('Indentation', '<select class="select" data-indent><option value="2">2 spaces</option><option value="4">4 spaces</option><option value="tab">Tab</option></select>') +
          checkRow('Sort keys alphabetically', 'data-sort') +
          field('Action', '<select class="select" data-mode><option value="pretty">Beautify</option><option value="min">Minify</option></select>')) +
          section('About', '<p class="hint">Everything is parsed on this device. Invalid JSON never leaves the page.</p>'),
        read: (r) => ({
          indent: r.querySelector('[data-indent]').value,
          sort: r.querySelector('[data-sort]').checked,
          mode: r.querySelector('[data-mode]').value
        }),
        run(text, o) {
          if (!text.trim()) return { value: '', msg: 'Paste or drop JSON to see it formatted.' };
          let data;
          try { data = JSON.parse(text); }
          catch (e) {
            const m = /position (\d+)/.exec(e.message);
            const pos = m ? Number(m[1]) : null;
            let detail = '';
            if (pos != null) {
              const before = text.slice(0, pos);
              const line = before.split('\n').length;
              const col = pos - before.lastIndexOf('\n');
              detail = ' at line ' + line + ', column ' + col;
            }
            return { value: '', msg: 'Invalid JSON' + detail + ' — ' + e.message.replace(/^JSON\.parse: /, ''), error: true };
          }
          if (o.sort) data = sortKeys(data);
          const space = o.indent === 'tab' ? '\t' : Number(o.indent);
          const value = o.mode === 'min' ? JSON.stringify(data) : JSON.stringify(data, null, space);
          const lines = value.split('\n').length;
          return { value, msg: 'Valid JSON · ' + lines.toLocaleString() + ' lines · ' + value.length.toLocaleString() + ' characters' };
        }
      });
    }
  });

  register({
    id: 'csv-to-json', cat: 'data', name: 'CSV to JSON', desc: 'Turn CSV rows into a clean JSON array of objects.', tags: ['csv', 'json', 'convert', 'spreadsheet'],
    render(root) {
      UI.textTool(root, {
        inLabel: 'CSV',
        outLabel: 'JSON',
        placeholder: 'name,city,qty\nAda,Paris,12\nLin,Oslo,8',
        filename: 'data.json',
        mime: 'application/json',
        sample: 'name,city,qty\nAda,Paris,12\nLin,Oslo,8\nMo,Rome,21',
        side: section('Parsing',
          field('Delimiter', '<select class="select" data-delim><option value=",">Comma ( , )</option><option value=";">Semicolon ( ; )</option><option value="\t">Tab</option><option value="|">Pipe ( | )</option></select>') +
          checkRow('First row is the header', 'data-header checked') +
          checkRow('Convert numbers and booleans', 'data-types checked') +
          checkRow('Pretty print', 'data-pretty checked')) +
          section('About', '<p class="hint">Quoted fields, escaped quotes and line breaks inside cells are handled.</p>'),
        read: (r) => ({
          delim: r.querySelector('[data-delim]').value,
          header: r.querySelector('[data-header]').checked,
          types: r.querySelector('[data-types]').checked,
          pretty: r.querySelector('[data-pretty]').checked
        }),
        instats: (t) => (t ? (t.length.toLocaleString() + ' characters') : '0 characters'),
        run(text, o) {
          if (!text.trim()) return { value: '', msg: '' };
          const rows = parseCSV(text, o.delim);
          if (!rows.length) return { value: '', msg: 'No rows found', error: true };
          let out;
          if (o.header) {
            const head = rows[0];
            out = rows.slice(1).map((r) => {
              const obj = {};
              head.forEach((h, i) => { obj[h || ('column_' + (i + 1))] = coerce(r[i], o.types); });
              return obj;
            });
          } else {
            out = rows.map((r) => r.map((v) => coerce(v, o.types)));
          }
          const value = JSON.stringify(out, null, o.pretty ? 2 : 0);
          return { value, msg: out.length.toLocaleString() + ' rows converted' };
        }
      });
      function coerce(v, types) {
        if (!types) return v == null ? '' : v;
        if (v === 'true') return true;
        if (v === 'false') return false;
        if (v !== '' && !isNaN(Number(v)) && /^-?\d*\.?\d+(e[+-]?\d+)?$/i.test(v.trim())) return Number(v);
        return v == null ? '' : v;
      }
    }
  });

  register({
    id: 'json-to-csv', cat: 'data', name: 'JSON to CSV', desc: 'Flatten a JSON array of objects into spreadsheet-ready CSV.', tags: ['json', 'csv', 'convert', 'excel'],
    render(root) {
      UI.textTool(root, {
        inLabel: 'JSON',
        outLabel: 'CSV',
        placeholder: '[{"name":"Ada","city":"Paris"},{"name":"Lin","city":"Oslo"}]',
        filename: 'data.csv',
        mime: 'text/csv',
        sample: '[{"id":1,"name":"Ada","city":"Paris","qty":12},{"id":2,"name":"Lin","city":"Oslo","qty":8},{"id":3,"name":"Mo","city":"Rome","qty":21}]',
        side: section('Output',
          field('Delimiter', '<select class="select" data-delim><option value=",">Comma ( , )</option><option value=";">Semicolon ( ; )</option><option value="\t">Tab</option></select>') +
          checkRow('Quote every field', 'data-quote') +
          checkRow('Include header row', 'data-header checked')) +
          section('About', '<p class="hint">Nested objects are flattened with dot notation, arrays become JSON text.</p>'),
        read: (r) => ({ delim: r.querySelector('[data-delim]').value, quote: r.querySelector('[data-quote]').checked, header: r.querySelector('[data-header]').checked }),
        run(text, o) {
          if (!text.trim()) return { value: '', msg: '' };
          let data;
          try { data = JSON.parse(text); } catch (e) { return { value: '', msg: 'Invalid JSON — ' + e.message, error: true }; }
          const arr = Array.isArray(data) ? data : [data];
          if (!arr.length) return { value: '', msg: 'Empty array' };
          const flat = arr.map((row) => {
            const out = {};
            (function walk(obj, prefix) {
              if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
                Object.keys(obj).forEach((k) => walk(obj[k], prefix ? prefix + '.' + k : k));
              } else if (Array.isArray(obj)) {
                out[prefix] = JSON.stringify(obj);
              } else {
                out[prefix] = obj == null ? '' : obj;
              }
            })(row, '');
            return out;
          });
          const cols = [];
          flat.forEach((r) => Object.keys(r).forEach((k) => { if (!cols.includes(k)) cols.push(k); }));
          const esc = (v) => {
            const s = String(v == null ? '' : v);
            return o.quote || /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
          };
          const lines = [];
          if (o.header) lines.push(cols.map(esc).join(o.delim));
          flat.forEach((r) => lines.push(cols.map((c) => esc(r[c])).join(o.delim)));
          return { value: lines.join('\n'), msg: flat.length.toLocaleString() + ' rows · ' + cols.length + ' columns' };
        }
      });
    }
  });

  register({
    id: 'csv-analyzer', cat: 'data', name: 'CSV Analyzer', desc: 'Column types, statistics, missing values and outliers at a glance.', tags: ['csv', 'analyze', 'stats', 'profile', 'columns'], featured: true,
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>CSV data</span><div class="grow"><button class="btn btn-sm" data-sample>Sample</button><button class="btn btn-sm" data-clear>Clear</button></div></div>' +
        '<div class="pane-body"><textarea class="editor" data-in spellcheck="false" placeholder="Paste CSV with a header row…"></textarea></div>' +
        '<div class="pane-foot"><span class="hint">Nothing is uploaded. Rows are profiled in this tab.</span></div></div>' +
        '<div class="pane"><div class="pane-head"><span>Column profile</span></div><div class="pane-body" data-out style="padding:12px;overflow:auto"></div></div>',
        section('Overview', '<div data-overview class="hint">Paste a CSV to see statistics.</div>') +
        section('About', '<p class="hint">Numeric columns get min, max, mean and median. Text columns get unique counts and the most common value.</p>')
      );
      const inp = root.querySelector('[data-in]');
      const out = root.querySelector('[data-out]');
      const ov = root.querySelector('[data-overview]');
      const sample = 'id,name,city,qty,price,joined\n1,Ada,Paris,12,19.99,2024-01-12\n2,Lin,Oslo,8,24.50,2023-11-03\n3,Mo,Rome,21,9.75,2024-06-30\n4,Ada,Paris,,19.99,2024-01-12\n5,Zoe,Berlin,15,31.00,2022-08-19\n6,Mo,Rome,21,9.75,2024-06-30';
      function profile() {
        const text = inp.value;
        if (!text.trim()) { out.innerHTML = '<div class="hint">No data yet.</div>'; ov.innerHTML = '<div class="hint">Paste a CSV to see statistics.</div>'; return; }
        const rows = parseCSV(text);
        if (rows.length < 2) { out.innerHTML = '<div class="hint">Need a header row and at least one data row.</div>'; return; }
        const head = rows[0];
        const body = rows.slice(1);
        const cols = head.map((h, i) => {
          const vals = body.map((r) => (r[i] == null ? '' : r[i]));
          const filled = vals.filter((v) => v !== '');
          const nums = filled.map(Number).filter((n) => !isNaN(n) && filled.length);
          const isNum = filled.length > 0 && nums.length === filled.length;
          const uniq = new Set(filled);
          const counts = {};
          filled.forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
          const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
          const col = { name: h, type: isNum ? 'number' : 'text', filled: filled.length, missing: vals.length - filled.length, uniq: uniq.size, top, topCount: top ? counts[top] : 0 };
          if (isNum) {
            const sorted = nums.slice().sort((a, b) => a - b);
            col.min = sorted[0]; col.max = sorted[sorted.length - 1];
            col.mean = nums.reduce((a, b) => a + b, 0) / nums.length;
            col.median = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
          }
          return col;
        });
        ov.innerHTML = UI.stats([['Rows', body.length.toLocaleString()], ['Columns', String(cols.length)], ['Numeric columns', String(cols.filter((c) => c.type === 'number').length)], ['Cells', (body.length * cols.length).toLocaleString()]]);
        out.innerHTML = '<table style="width:100%;border-collapse:collapse;font-size:12px">' +
          '<thead><tr>' + ['Column', 'Type', 'Filled', 'Missing', 'Unique', 'Min / Common', 'Max / Count', 'Mean'].map((h) => '<th style="text-align:left;padding:6px 8px;border-bottom:1px solid var(--line-mid);font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--ink-4)">' + h + '</th>').join('') + '</tr></thead><tbody>' +
          cols.map((c) => '<tr>' +
            '<td style="padding:6px 8px;border-bottom:1px solid var(--line-soft);font-weight:650">' + JK.esc(c.name) + '</td>' +
            '<td style="padding:6px 8px;border-bottom:1px solid var(--line-soft)"><span class="tc-badge">' + c.type + '</span></td>' +
            '<td style="padding:6px 8px;border-bottom:1px solid var(--line-soft)">' + c.filled + '</td>' +
            '<td style="padding:6px 8px;border-bottom:1px solid var(--line-soft)">' + c.missing + '</td>' +
            '<td style="padding:6px 8px;border-bottom:1px solid var(--line-soft)">' + c.uniq + '</td>' +
            '<td style="padding:6px 8px;border-bottom:1px solid var(--line-soft)">' + (c.type === 'number' ? c.min : JK.esc(String(c.top || '—'))) + '</td>' +
            '<td style="padding:6px 8px;border-bottom:1px solid var(--line-soft)">' + (c.type === 'number' ? c.max : (c.topCount || '—')) + '</td>' +
            '<td style="padding:6px 8px;border-bottom:1px solid var(--line-soft)">' + (c.type === 'number' ? (Math.round(c.mean * 100) / 100) : '—') + '</td>' +
          '</tr>').join('') + '</tbody></table>';
      }
      inp.addEventListener('input', JK.debounce(profile, 150));
      root.querySelector('[data-sample]').onclick = () => { inp.value = sample; profile(); };
      root.querySelector('[data-clear]').onclick = () => { inp.value = ''; profile(); };
      profile();
    }
  });
})();
