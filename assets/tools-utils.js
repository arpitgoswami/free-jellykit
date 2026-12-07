/* Utility tools */
(function () {
  const { register, esc, toast, copyText, download, debounce } = JK;
  const { section, field, checkRow, stats } = UI;

  const UNITS = {
    length: { name: 'Length', base: 'm', units: { Millimetre: 0.001, Centimetre: 0.01, Metre: 1, Kilometre: 1000, Inch: 0.0254, Foot: 0.3048, Yard: 0.9144, Mile: 1609.344, 'Nautical mile': 1852 } },
    mass: { name: 'Mass', base: 'kg', units: { Milligram: 1e-6, Gram: 0.001, Kilogram: 1, Tonne: 1000, Ounce: 0.028349523125, Pound: 0.45359237, Stone: 6.35029318 } },
    temperature: { name: 'Temperature', special: true, units: { Celsius: 1, Fahrenheit: 1, Kelvin: 1 } },
    data: { name: 'Data', base: 'byte', units: { Bit: 0.125, Byte: 1, Kilobyte: 1000, Kibibyte: 1024, Megabyte: 1e6, Mebibyte: 1048576, Gigabyte: 1e9, Gibibyte: 1073741824, Terabyte: 1e12 } },
    speed: { name: 'Speed', base: 'm/s', units: { 'Metres/second': 1, 'Kilometres/hour': 0.2777778, 'Miles/hour': 0.44704, Knot: 0.514444, 'Feet/second': 0.3048 } },
    area: { name: 'Area', base: 'm²', units: { 'Square metre': 1, 'Square centimetre': 0.0001, Hectare: 10000, 'Square foot': 0.09290304, 'Square yard': 0.83612736, Acre: 4046.8564224, 'Square mile': 2589988.11 } },
    volume: { name: 'Volume', base: 'litre', units: { Millilitre: 0.001, Litre: 1, 'Cubic metre': 1000, Teaspoon: 0.00492892, Tablespoon: 0.0147868, 'Cup (US)': 0.236588, 'Pint (US)': 0.473176, 'Gallon (US)': 3.785411784 } },
    time: { name: 'Time', base: 'second', units: { Millisecond: 0.001, Second: 1, Minute: 60, Hour: 3600, Day: 86400, Week: 604800, Year: 31557600 } }
  };

  function convertTemp(v, from, to) {
    let c = from === 'Celsius' ? v : from === 'Fahrenheit' ? (v - 32) * 5 / 9 : v - 273.15;
    return to === 'Celsius' ? c : to === 'Fahrenheit' ? c * 9 / 5 + 32 : c + 273.15;
  }

  register({
    id: 'unit-converter', cat: 'utilities', name: 'Unit Converter', desc: 'Length, mass, temperature, data, speed, area and volume.', tags: ['unit', 'convert', 'length', 'weight', 'temperature', 'metric'], featured: true,
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Convert</span></div><div class="pane-body" style="padding:16px;gap:14px">' +
        '<div class="field"><label>Value</label><input class="input" data-val type="number" value="1" step="any" style="height:52px;font-size:26px;font-weight:750;font-family:var(--font-mono)"></div>' +
        '<div class="field-row"><div class="field"><label>From</label><select class="select" data-from></select></div><div class="field"><label>To</label><select class="select" data-to></select></div></div>' +
        '<div class="pane" style="box-shadow:none"><div class="pane-body" style="padding:16px" data-out></div></div>' +
        '</div></div>',
        section('Category', '<div class="badge-grid" data-cats>' + Object.keys(UNITS).map((k, i) => '<button class="chip ' + (i === 0 ? 'on' : '') + '" data-cat="' + k + '">' + UNITS[k].name + '</button>').join('') + '</div>') +
          section('About', '<p class="hint">Conversions use precise international definitions. Temperature handles Celsius, Fahrenheit and Kelvin.</p>')
      );
      const valEl = root.querySelector('[data-val]');
      const fromEl = root.querySelector('[data-from]');
      const toEl = root.querySelector('[data-to]');
      const out = root.querySelector('[data-out]');
      let cat = 'length';
      function fillUnits() {
        const u = UNITS[cat];
        const names = Object.keys(u.units);
        fromEl.innerHTML = names.map((n) => '<option>' + n + '</option>').join('');
        toEl.innerHTML = names.map((n) => '<option>' + n + '</option>').join('');
        fromEl.selectedIndex = 0;
        toEl.selectedIndex = Math.min(1, names.length - 1);
        convert();
      }
      function convert() {
        const v = parseFloat(valEl.value);
        const u = UNITS[cat];
        if (isNaN(v)) { out.innerHTML = '<div class="hint">Enter a number to convert.</div>'; return; }
        const from = fromEl.value, to = toEl.value;
        let result;
        if (u.special) result = convertTemp(v, from, to);
        else result = v * u.units[from] / u.units[to];
        const pretty = Math.abs(result) >= 1e9 || (Math.abs(result) < 1e-4 && result !== 0) ? result.toExponential(6) : String(Math.round(result * 1e8) / 1e8);
        out.innerHTML = '<div class="st-k hint">' + esc(from) + ' → ' + esc(to) + '</div>' +
          '<div style="font-size:34px;font-weight:800;letter-spacing:-.04em;font-family:var(--font-mono);word-break:break-all;margin:4px 0 10px">' + esc(pretty) + '</div>' +
          '<div class="hint">' + esc(v + ' ' + from + ' = ' + pretty + ' ' + to) + '</div>' +
          '<button class="btn btn-sm mt-12" data-copy>Copy result</button>';
        out.querySelector('[data-copy]').onclick = () => copyText(pretty);
      }
      root.querySelectorAll('[data-cat]').forEach((b) => b.onclick = () => {
        cat = b.dataset.cat;
        root.querySelectorAll('[data-cat]').forEach((x) => x.classList.toggle('on', x === b));
        fillUnits();
      });
      [valEl, fromEl, toEl].forEach((el) => el.addEventListener('input', convert));
      fillUnits();
    }
  });

  register({
    id: 'percentage-calculator', cat: 'utilities', name: 'Percentage Calculator', desc: 'Percent of, what percent, change and difference.', tags: ['percent', 'percentage', 'calculator', 'change'], 
    render(root) {
      const html = '<div class="pane"><div class="pane-head"><span>Calculate</span></div><div class="pane-body" style="padding:16px;gap:14px">' +
        '<div class="field"><label data-l1>Percent</label><input class="input" data-a type="number" value="15" step="any"></div>' +
        '<div class="field"><label data-l2>Of value</label><input class="input" data-b type="number" value="200" step="any"></div>' +
        '<div class="pane" style="box-shadow:none"><div class="pane-body" style="padding:16px" data-out></div></div></div></div>';
      UI.shell(root, html,
        section('Mode', '<div class="badge-grid" data-modes>' +
          '<button class="chip on" data-mode="of">X% of Y</button>' +
          '<button class="chip" data-mode="what">X is what % of Y</button>' +
          '<button class="chip" data-mode="change">% change X → Y</button>' +
          '<button class="chip" data-mode="add">Increase X by Y%</button>' +
          '<button class="chip" data-mode="sub">Decrease X by Y%</button>' +
          '<button class="chip" data-mode="diff">% difference X ↔ Y</button></div>') +
          section('About', '<p class="hint">Use any numbers, including decimals and values below zero.</p>')
      );
      const a = root.querySelector('[data-a]'), b = root.querySelector('[data-b]');
      const l1 = root.querySelector('[data-l1]'), l2 = root.querySelector('[data-l2]');
      const out = root.querySelector('[data-out]');
      let mode = 'of';
      const labels = { of: ['Percent', 'Of value'], what: ['Value X', 'Value Y'], change: ['From X', 'To Y'], add: ['Value X', 'Increase by %'], sub: ['Value X', 'Decrease by %'], diff: ['Value X', 'Value Y'] };
      function calc() {
        const x = parseFloat(a.value), y = parseFloat(b.value);
        if (isNaN(x) || isNaN(y)) { out.innerHTML = '<div class="hint">Enter both values.</div>'; return; }
        let result, formula;
        if (mode === 'of') { result = x / 100 * y; formula = x + '% of ' + y + ' = ' + round(result); }
        else if (mode === 'what') { result = y === 0 ? NaN : x / y * 100; formula = x + ' is ' + round(result) + '% of ' + y; }
        else if (mode === 'change') { result = x === 0 ? NaN : (y - x) / Math.abs(x) * 100; formula = (result >= 0 ? 'Increase' : 'Decrease') + ' of ' + round(Math.abs(result)) + '%'; }
        else if (mode === 'add') { result = x * (1 + y / 100); formula = x + ' + ' + y + '% = ' + round(result); }
        else if (mode === 'sub') { result = x * (1 - y / 100); formula = x + ' − ' + y + '% = ' + round(result); }
        else { result = ((x + y) / 2) === 0 ? NaN : Math.abs(x - y) / Math.abs((x + y) / 2) * 100; formula = round(result) + '% difference between ' + x + ' and ' + y; }
        out.innerHTML = '<div style="font-size:36px;font-weight:800;letter-spacing:-.04em;font-family:var(--font-mono)">' + (isNaN(result) ? '—' : round(result)) + '</div>' +
          '<div class="hint mt-8">' + esc(formula) + '</div>' +
          (isNaN(result) ? '' : '<button class="btn btn-sm mt-12" data-copy>Copy result</button>');
        const c = out.querySelector('[data-copy]');
        if (c) c.onclick = () => copyText(String(round(result)));
      }
      function round(n) { return Math.round(n * 1e6) / 1e6; }
      root.querySelectorAll('[data-mode]').forEach((btn) => btn.onclick = () => {
        mode = btn.dataset.mode;
        root.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('on', x === btn));
        l1.textContent = labels[mode][0]; l2.textContent = labels[mode][1];
        calc();
      });
      [a, b].forEach((el) => el.addEventListener('input', calc));
      calc();
    }
  });

  register({
    id: 'aspect-ratio', cat: 'utilities', name: 'Aspect Ratio Calculator', desc: 'Scale dimensions and simplify any ratio.', tags: ['aspect ratio', 'dimensions', 'scale', '16:9'],
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Dimensions</span></div><div class="pane-body" style="padding:16px;gap:12px">' +
        '<div class="field-row"><div class="field"><label>Width</label><input class="input" data-w type="number" value="1920" step="any"></div><div class="field"><label>Height</label><input class="input" data-h type="number" value="1080" step="any"></div></div>' +
        '<div class="field"><label>New width</label><input class="input" data-nw type="number" value="1280" step="any"></div>' +
        '<div class="pane" style="box-shadow:none"><div class="pane-body" style="padding:16px" data-out></div></div></div></div>',
        section('Presets', '<div class="badge-grid" data-presets>' +
          ['16:9', '9:16', '4:3', '3:2', '1:1', '21:9', '3:4', '2:3'].map((p) => '<button class="chip" data-preset="' + p + '">' + p + '</button>').join('') + '</div>') +
          section('About', '<p class="hint">Enter a new width to get the matching height, or a new height for the matching width.</p>')
      );
      const w = root.querySelector('[data-w]'), h = root.querySelector('[data-h]'), nw = root.querySelector('[data-nw]'), out = root.querySelector('[data-out]');
      function gcd(a, b) { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) { [a, b] = [b, a % b]; } return a || 1; }
      function calc() {
        const W = parseFloat(w.value), H = parseFloat(h.value), NW = parseFloat(nw.value);
        if (!W || !H) { out.innerHTML = '<div class="hint">Enter width and height.</div>'; return; }
        const g = gcd(W, H);
        const ratio = W / H;
        const newH = NW ? Math.round((NW / ratio) * 100) / 100 : null;
        out.innerHTML = '<div class="st-k hint">Simplified ratio</div><div style="font-size:32px;font-weight:800;letter-spacing:-.03em;font-family:var(--font-mono)">' + Math.round(W / g) + ' : ' + Math.round(H / g) + '</div>' +
          '<div class="hint mt-8">Decimal: <b>' + (Math.round(ratio * 1000) / 1000) + ':1</b></div>' +
          (newH ? '<div class="hint">Width <b>' + NW + '</b> → height <b>' + newH + '</b></div>' : '') +
          '<div class="hint">' + (W + ' × ' + H) + ' = ' + (W * H).toLocaleString() + ' pixels</div>';
      }
      [w, h, nw].forEach((el) => el.addEventListener('input', calc));
      root.querySelectorAll('[data-preset]').forEach((b) => b.onclick = () => {
        const [a, bb] = b.dataset.preset.split(':').map(Number);
        h.value = String(Math.round((parseFloat(w.value) || 1920) * bb / a));
        calc();
      });
      calc();
    }
  });

  register({
    id: 'unix-timestamp', cat: 'utilities', name: 'Unix Timestamp', desc: 'Current epoch time with quick conversions.', tags: ['unix', 'timestamp', 'epoch', 'clock', 'now'],
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Now</span></div><div class="pane-body" style="padding:18px">' +
        '<div class="st-k hint">Seconds since 1 Jan 1970</div>' +
        '<div style="font-size:44px;font-weight:800;letter-spacing:-.04em;font-family:var(--font-mono);margin:2px 0 4px" data-epoch>—</div>' +
        '<div class="hint" data-iso>—</div>' +
        '<div class="row mt-12"><button class="btn btn-sm" data-copy>Copy epoch</button><button class="btn btn-sm" data-pause>Pause</button></div>' +
        '<div style="height:1px;background:var(--line-soft);margin:18px 0"></div>' +
        '<div class="field"><label>Convert a timestamp or date</label><div class="row"><input class="input" data-in placeholder="1700000000 or 2024-06-01" style="flex:1"><button class="btn btn-sm" data-convert>Convert</button></div></div>' +
        '<div data-res class="mt-12"></div></div></div>',
        section('Units', '<p class="hint">Unix time is in seconds. Milliseconds are 13 digits, so they are detected automatically.</p>') +
          section('Handy values', '<div class="hint" data-handy></div>')
      );
      const epoch = root.querySelector('[data-epoch]');
      const iso = root.querySelector('[data-iso]');
      const handy = root.querySelector('[data-handy]');
      let paused = false;
      let timer = null;
      const now = () => new Date();
      function tick() {
        if (paused) return;
        const d = now();
        epoch.textContent = String(Math.floor(d.getTime() / 1000));
        iso.textContent = d.toISOString() + ' · ' + d.toLocaleString();
        const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 1000;
        handy.innerHTML = 'Start of today: <b>' + Math.floor(dayStart) + '</b><br>In one hour: <b>' + (Math.floor(d.getTime() / 1000) + 3600) + '</b><br>In 24 hours: <b>' + (Math.floor(d.getTime() / 1000) + 86400) + '</b>';
      }
      tick();
      timer = setInterval(tick, 1000);
      root.querySelector('[data-pause]').onclick = () => {
        paused = !paused;
        root.querySelector('[data-pause]').textContent = paused ? 'Resume' : 'Pause';
        if (!paused) tick();
      };
      root.querySelector('[data-copy]').onclick = () => copyText(String(Math.floor(Date.now() / 1000)));
      root.querySelector('[data-convert]').onclick = () => {
        const v = root.querySelector('[data-in]').value.trim();
        if (!v) return;
        let d;
        if (/^-?\d+(\.\d+)?$/.test(v)) {
          const n = Number(v);
          d = new Date(Math.abs(n) > 1e11 ? n : n * 1000);
        } else d = new Date(v);
        const res = root.querySelector('[data-res]');
        if (isNaN(d)) { res.innerHTML = UI.notice('Could not read that value', 'err'); return; }
        res.innerHTML = stats([['Epoch', String(Math.floor(d.getTime() / 1000))], ['ISO', d.toISOString()], ['Local', d.toLocaleString()]]);
      };
      return () => clearInterval(timer);
    }
  });

  register({
    id: 'qr-generator', cat: 'utilities', name: 'QR Code Generator', desc: 'Links, text and Wi-Fi QR codes, exported as PNG or SVG.', tags: ['qr', 'qr code', 'generator', 'svg', 'png'], featured: true,
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Preview</span><div class="grow"><button class="btn btn-sm" data-png>Download PNG</button><button class="btn btn-sm" data-svg>SVG</button></div></div>' +
        '<div class="pane-body" style="padding:18px"><div class="qr-holder" data-holder></div><div class="hint center mt-12" data-msg></div></div></div>',
        section('Content',
          field('Type', '<select class="select" data-type><option value="text">Text or URL</option><option value="wifi">Wi-Fi network</option><option value="email">Email</option><option value="tel">Phone</option></select>') +
          '<div data-fields></div>' +
          field('Error correction', '<select class="select" data-ec><option value="L">Low (7%)</option><option value="M" selected>Medium (15%)</option><option value="Q">Quartile (25%)</option><option value="H">High (30%)</option></select>') +
          field('Size', '<select class="select" data-size><option value="256">256 px</option><option value="512" selected>512 px</option><option value="1024">1024 px</option></select>')) +
          section('About', '<p class="hint">Generated offline with the qrcode-generator library. Nothing is sent to a server.</p>')
      );
      const holder = root.querySelector('[data-holder]');
      const fields = root.querySelector('[data-fields]');
      const msg = root.querySelector('[data-msg]');
      let svgMarkup = '';
      const templates = {
        text: '<div class="field"><label>Text or URL</label><textarea class="code-input" data-text placeholder="https://example.com" style="min-height:78px">https://jellykit.site</textarea></div>',
        wifi: '<div class="field"><label>Network name (SSID)</label><input class="input" data-ssid value="My network"></div><div class="field"><label>Password</label><input class="input" data-pass value=""></div><div class="field"><label>Security</label><select class="select" data-sec><option value="WPA">WPA/WPA2</option><option value="WEP">WEP</option><option value="nopass">Open</option></select></div>',
        email: '<div class="field"><label>Email</label><input class="input" data-email value="hello@example.com"></div><div class="field"><label>Subject</label><input class="input" data-subject value=""></div>',
        tel: '<div class="field"><label>Phone number</label><input class="input" data-tel value="+1 555 0100"></div>'
      };
      function content() {
        const type = root.querySelector('[data-type]').value;
        if (type === 'wifi') {
          const ssid = (root.querySelector('[data-ssid]') || {}).value || '';
          const pass = (root.querySelector('[data-pass]') || {}).value || '';
          const sec = (root.querySelector('[data-sec]') || {}).value || 'WPA';
          return 'WIFI:T:' + sec + ';S:' + ssid + ';P:' + pass + ';;';
        }
        if (type === 'email') {
          const e = (root.querySelector('[data-email]') || {}).value || '';
          const s = (root.querySelector('[data-subject]') || {}).value || '';
          return 'mailto:' + e + (s ? '?subject=' + encodeURIComponent(s) : '');
        }
        if (type === 'tel') return 'tel:' + ((root.querySelector('[data-tel]') || {}).value || '').replace(/\s/g, '');
        return (root.querySelector('[data-text]') || {}).value || '';
      }
      function build() {
        const text = content();
        if (!text) { holder.innerHTML = '<div class="hint">Enter content to generate a code.</div>'; svgMarkup = ''; return; }
        try {
          const ec = root.querySelector('[data-ec]').value;
          const qr = qrcode(0, ec);
          qr.addData(text);
          qr.make();
          svgMarkup = qr.createSvgTag({ cellSize: 4, margin: 12, scalable: true });
          holder.innerHTML = svgMarkup;
          const size = Number(root.querySelector('[data-size]').value);
          const mods = qr.getModuleCount();
          msg.textContent = mods + ' × ' + mods + ' modules · exported at ' + size + 'px';
          holder.querySelector('svg').setAttribute('style', 'width:220px;height:220px');
        } catch (e) { holder.innerHTML = '<div class="hint">' + esc(e.message || 'Could not generate') + '</div>'; svgMarkup = ''; }
      }
      root.querySelector('[data-type]').addEventListener('change', () => {
        fields.innerHTML = templates[root.querySelector('[data-type]').value];
        build();
      });
      fields.innerHTML = templates.text;
      root.querySelector('.side-panel').addEventListener('input', debounce(build, 120));
      root.querySelector('.side-panel').addEventListener('change', build);
      root.querySelector('[data-svg]').onclick = () => {
        if (!svgMarkup) return toast('Generate a code first');
        download(svgMarkup, 'qr-code.svg', 'image/svg+xml');
      };
      root.querySelector('[data-png]').onclick = () => {
        if (!svgMarkup) return toast('Generate a code first');
        const size = Number(root.querySelector('[data-size]').value);
        const svg = holder.querySelector('svg').outerHTML;
        const blob = new Blob([svg], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = size; c.height = size;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
          ctx.drawImage(img, 0, 0, size, size);
          URL.revokeObjectURL(url);
          c.toBlob((b) => download(b, 'qr-code.png'));
        };
        img.onerror = () => toast('Could not export PNG');
        img.src = url;
      };
      build();
    }
  });
})();
