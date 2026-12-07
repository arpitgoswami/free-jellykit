/* Design tools */
(function () {
  const { register, esc, copyText, toast } = JK;
  const { section, field, checkRow } = UI;

  function clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }
  function hexToRgb(hex) {
    let h = String(hex).replace('#', '').trim();
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    if (isNaN(n) || h.length !== 6) return { r: 0, g: 0, b: 0 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0; const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0));
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h, s: s * 100, l: l * 100 };
  }
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs((h / 60) % 2 - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
  }
  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: Math.round((h + 360) % 360), s: Math.round((max ? d / max : 0) * 100), v: Math.round(max * 100) };
  }
  function luminance(rgb) {
    const a = [rgb.r, rgb.g, rgb.b].map((v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
  }
  function contrast(a, b) {
    const l1 = luminance(hexToRgb(a)), l2 = luminance(hexToRgb(b));
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }
  JK.color = { hexToRgb, rgbToHex, rgbToHsl, hslToRgb, rgbToHsv, contrast, luminance };

  register({
    id: 'color-tools', cat: 'design', name: 'Color Picker', desc: 'Pick a color and convert between HEX, RGB, HSL and HSV.', tags: ['color', 'picker', 'hex', 'rgb', 'hsl', 'convert'], featured: true,
    render(root) {
      const start = '#ff8fc7';
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Color</span></div><div class="pane-body" style="padding:0">' +
        '<div data-swatch style="height:210px;border-bottom:1px solid var(--line-soft)"></div>' +
        '<div style="padding:14px;display:flex;flex-direction:column;gap:10px" data-fields>' +
        '<div class="field"><label>HEX</label><div class="row"><input class="input" data-hex value="' + start + '" style="flex:1;font-family:var(--font-mono)"><button class="btn btn-sm" data-copy="hex">Copy</button></div></div>' +
        '<div class="field"><label>RGB</label><div class="row"><input class="input" data-rgb readonly style="flex:1;font-family:var(--font-mono)"><button class="btn btn-sm" data-copy="rgb">Copy</button></div></div>' +
        '<div class="field"><label>HSL</label><div class="row"><input class="input" data-hsl readonly style="flex:1;font-family:var(--font-mono)"><button class="btn btn-sm" data-copy="hsl">Copy</button></div></div>' +
        '<div class="field"><label>HSV</label><div class="row"><input class="input" data-hsv readonly style="flex:1;font-family:var(--font-mono)"><button class="btn btn-sm" data-copy="hsv">Copy</button></div></div>' +
        '<div class="field"><label>CSS custom property</label><div class="row"><input class="input" data-css readonly style="flex:1;font-family:var(--font-mono)"><button class="btn btn-sm" data-copy="css">Copy</button></div></div>' +
        '</div></div></div>',
        section('Pick',
          field('Color picker', '<input type="color" class="swatch" data-picker value="' + start + '" style="width:100%;height:44px">') +
          field('Red', '<input type="range" class="range" data-r min="0" max="255" value="255">') +
          field('Green', '<input type="range" class="range" data-g min="0" max="255" value="143">') +
          field('Blue', '<input type="range" class="range" data-b min="0" max="255" value="199">')) +
          section('About', '<p class="hint">Conversions use sRGB. Paste a HEX value in any common format (with or without #).</p>')
      );
      const sw = root.querySelector('[data-swatch]');
      const picker = root.querySelector('[data-picker]');
      const hexIn = root.querySelector('[data-hex]');
      const rgbIn = root.querySelector('[data-rgb]');
      const hslIn = root.querySelector('[data-hsl]');
      const hsvIn = root.querySelector('[data-hsv]');
      const cssIn = root.querySelector('[data-css]');
      const rs = root.querySelector('[data-r]'), gs = root.querySelector('[data-g]'), bs = root.querySelector('[data-b]');
      let current = { hex: start, rgb: '', hsl: '', hsv: '', css: '' };
      function apply(hex, from) {
        const rgb = hexToRgb(hex);
        const h = rgbToHex(rgb.r, rgb.g, rgb.b);
        const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
        const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
        current = {
          hex: h,
          rgb: 'rgb(' + rgb.r + ' ' + rgb.g + ' ' + rgb.b + ')',
          hsl: 'hsl(' + Math.round(hsl.h) + ' ' + Math.round(hsl.s) + '% ' + Math.round(hsl.l) + '%)',
          hsv: 'hsv(' + hsv.h + ' ' + hsv.s + '% ' + hsv.v + '%)',
          css: '--color: ' + h + ';'
        };
        sw.style.background = h;
        if (from !== 'hex') hexIn.value = h;
        if (from !== 'picker') picker.value = h;
        rgbIn.value = current.rgb; hslIn.value = current.hsl; hsvIn.value = current.hsv; cssIn.value = current.css;
        rs.value = rgb.r; gs.value = rgb.g; bs.value = rgb.b;
      }
      hexIn.addEventListener('input', () => { if (/^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(hexIn.value.trim())) apply(hexIn.value.trim().startsWith('#') ? hexIn.value.trim() : '#' + hexIn.value.trim(), 'hex'); });
      picker.addEventListener('input', () => apply(picker.value, 'picker'));
      [rs, gs, bs].forEach((el) => el.addEventListener('input', () => apply(rgbToHex(+rs.value, +gs.value, +bs.value), 'rgb')));
      root.querySelectorAll('[data-copy]').forEach((b) => b.onclick = () => copyText(current[b.dataset.copy]));
      apply(start);
    }
  });

  register({
    id: 'gradient-generator', cat: 'design', name: 'Gradient Generator', desc: 'Linear, radial and conic CSS gradients with live preview.', tags: ['gradient', 'css', 'linear', 'radial', 'conic'], featured: true,
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Preview</span></div><div class="pane-body" style="padding:14px"><div class="gradient-preview" data-preview></div></div>' +
        '<div class="pane"><div class="pane-head"><span>CSS</span><div class="grow"><button class="btn btn-sm" data-copy>Copy CSS</button></div></div><div class="pane-body"><textarea class="editor" data-out readonly style="min-height:110px"></textarea></div></div></div>',
        section('Gradient',
          field('Type', '<select class="select" data-type><option value="linear">Linear</option><option value="radial">Radial</option><option value="conic">Conic</option></select>') +
          '<div class="field-row"><div class="field"><label>From</label><input type="color" class="swatch" data-c1 value="#f6dc84" style="width:100%"></div><div class="field"><label>To</label><input type="color" class="swatch" data-c2 value="#f3b1a8" style="width:100%"></div></div>' +
          field('Angle <span data-av class="muted">135°</span>', '<input type="range" class="range" data-angle min="0" max="360" value="135">') +
          checkRow('Add a middle stop', 'data-mid')) +
          section('About', '<p class="hint">Copy-paste CSS with vendor-free syntax. Radial and conic gradients use the same two colors.</p>')
      );
      const preview = root.querySelector('[data-preview]');
      const out = root.querySelector('[data-out]');
      function build() {
        const type = root.querySelector('[data-type]').value;
        const c1 = root.querySelector('[data-c1]').value, c2 = root.querySelector('[data-c2]').value;
        const angle = root.querySelector('[data-angle]').value;
        const mid = root.querySelector('[data-mid]').checked;
        root.querySelector('[data-av]').textContent = angle + '°';
        const stops = c1 + ', ' + (mid ? c2 + '80, ' : '') + c2;
        const css = type === 'linear' ? 'linear-gradient(' + angle + 'deg, ' + stops + ')'
          : type === 'radial' ? 'radial-gradient(circle at 50% 50%, ' + stops + ')'
          : 'conic-gradient(from ' + angle + 'deg at 50% 50%, ' + stops + ')';
        preview.style.background = css;
        out.value = 'background: ' + css + ';\n\n/* fallback */\nbackground-color: ' + c1 + ';';
      }
      root.querySelector('.side-panel').addEventListener('input', build);
      root.querySelector('.side-panel').addEventListener('change', build);
      root.querySelector('[data-copy]').onclick = () => copyText(out.value);
      build();
    }
  });

  register({
    id: 'css-shadow', cat: 'design', name: 'Shadow Generator', desc: 'Layered CSS box-shadows with a live preview.', tags: ['shadow', 'box-shadow', 'css', 'depth'],
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Preview</span></div><div class="pane-body"><div class="shadow-preview"><div class="shadow-box" data-box></div></div></div></div>' +
        '<div class="pane"><div class="pane-head"><span>CSS</span><div class="grow"><button class="btn btn-sm" data-copy>Copy CSS</button></div></div><div class="pane-body"><textarea class="editor" data-out readonly style="min-height:110px"></textarea></div></div></div>',
        section('Shadow',
          field('Horizontal offset <span data-xv class="muted">0px</span>', '<input type="range" class="range" data-x min="-60" max="60" value="0">') +
          field('Vertical offset <span data-yv class="muted">18px</span>', '<input type="range" class="range" data-y min="-60" max="60" value="18">') +
          field('Blur <span data-bv class="muted">38px</span>', '<input type="range" class="range" data-blur min="0" max="120" value="38">') +
          field('Spread <span data-sv class="muted">-8px</span>', '<input type="range" class="range" data-spread min="-40" max="40" value="-8">') +
          field('Opacity <span data-ov class="muted">22%</span>', '<input type="range" class="range" data-op min="0" max="100" value="22">') +
          field('Color', '<input type="color" class="swatch" data-color value="#2a2723" style="width:100%">') +
          checkRow('Inset shadow', 'data-inset') +
          checkRow('Add a second tight layer', 'data-layer checked')) +
          section('About', '<p class="hint">Two layers (tight + wide) read more naturally than one big blur.</p>')
      );
      const box = root.querySelector('[data-box]'), out = root.querySelector('[data-out]');
      function build() {
        const v = (k) => root.querySelector('[data-' + k + ']').value;
        const x = v('x'), y = v('y'), blur = v('blur'), spread = v('spread'), op = v('op'), color = v('color'), inset = root.querySelector('[data-inset]').checked, layer = root.querySelector('[data-layer]').checked;
        root.querySelector('[data-xv]').textContent = x + 'px';
        root.querySelector('[data-yv]').textContent = y + 'px';
        root.querySelector('[data-bv]').textContent = blur + 'px';
        root.querySelector('[data-sv]').textContent = spread + 'px';
        root.querySelector('[data-ov]').textContent = op + '%';
        const rgb = hexToRgb(color);
        const main = (inset ? 'inset ' : '') + x + 'px ' + y + 'px ' + blur + 'px ' + spread + 'px rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + (op / 100).toFixed(2) + ')';
        const second = layer ? ', ' + (inset ? 'inset ' : '') + Math.round(x / 4) + 'px ' + Math.round(y / 4) + 'px ' + Math.round(blur / 4) + 'px ' + Math.round(spread / 3) + 'px rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + (op / 100 * 0.9).toFixed(2) + ')' : '';
        const val = main + second;
        box.style.boxShadow = val;
        out.value = 'box-shadow: ' + val + ';';
      }
      root.querySelector('.side-panel').addEventListener('input', build);
      root.querySelector('.side-panel').addEventListener('change', build);
      root.querySelector('[data-copy]').onclick = () => copyText(out.value);
      build();
    }
  });

  register({
    id: 'border-radius', cat: 'design', name: 'Border Radius', desc: 'Per-corner border-radius with a live CSS preview.', tags: ['border radius', 'css', 'rounded', 'corners'],
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Preview</span></div><div class="pane-body"><div class="shadow-preview"><div class="shadow-box" data-box style="background:var(--yellow);border-color:rgba(42,39,35,.3)"></div></div></div></div>' +
        '<div class="pane"><div class="pane-head"><span>CSS</span><div class="grow"><button class="btn btn-sm" data-copy>Copy CSS</button></div></div><div class="pane-body"><textarea class="editor" data-out readonly style="min-height:100px"></textarea></div></div></div>',
        section('Corners',
          field('Top left <span data-tlv class="muted">24px</span>', '<input type="range" class="range" data-tl min="0" max="100" value="24">') +
          field('Top right <span data-trv class="muted">24px</span>', '<input type="range" class="range" data-tr min="0" max="100" value="24">') +
          field('Bottom right <span data-brv class="muted">24px</span>', '<input type="range" class="range" data-br min="0" max="100" value="24">') +
          field('Bottom left <span data-blv class="muted">24px</span>', '<input type="range" class="range" data-bl min="0" max="100" value="24">') +
          checkRow('Link all corners', 'data-link checked')) +
          section('About', '<p class="hint">Values above 50% clip toward a pill shape, matching browser behaviour.</p>')
      );
      const box = root.querySelector('[data-box]'), out = root.querySelector('[data-out]');
      function build(changed) {
        const keys = ['tl', 'tr', 'br', 'bl'];
        if (root.querySelector('[data-link]').checked && changed) {
          keys.forEach((k) => { if (k !== changed) root.querySelector('[data-' + k + ']').value = root.querySelector('[data-' + changed + ']').value; });
        }
        const vals = keys.map((k) => Number(root.querySelector('[data-' + k + ']').value));
        keys.forEach((k, i) => { root.querySelector('[data-' + k + 'v]').textContent = vals[i] + 'px'; });
        box.style.borderRadius = vals.map((v) => v + 'px').join(' ');
        out.value = 'border-radius: ' + vals.map((v) => v + 'px').join(' ') + ';';
      }
      root.querySelector('.side-panel').addEventListener('input', (e) => build(e.target.dataset.tl !== undefined ? 'tl' : e.target.dataset.tr !== undefined ? 'tr' : e.target.dataset.br !== undefined ? 'br' : e.target.dataset.bl !== undefined ? 'bl' : null));
      root.querySelector('[data-copy]').onclick = () => copyText(out.value);
      build();
    }
  });

  register({
    id: 'contrast-checker', cat: 'design', name: 'Contrast Checker', desc: 'WCAG contrast ratio for text and UI colors.', tags: ['contrast', 'accessibility', 'wcag', 'a11y', 'ratio'],
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Preview</span></div><div class="pane-body" style="padding:14px">' +
        '<div data-preview style="border-radius:14px;padding:22px;border:1px solid var(--edge-strong)">' +
        '<div style="font-size:30px;font-weight:800;letter-spacing:-.03em" data-t1>Large heading</div>' +
        '<div style="font-size:17px;font-weight:600;margin-top:8px" data-t2>Body copy at 17 pixels</div>' +
        '<div style="font-size:13px;margin-top:8px" data-t3>Small print at 13 pixels for fine details.</div>' +
        '</div></div></div>' +
        '<div class="pane"><div class="pane-head"><span>Result</span></div><div class="pane-body" data-res style="padding:14px"></div></div></div>',
        section('Colors',
          '<div class="field-row"><div class="field"><label>Text</label><input type="color" class="swatch" data-fg value="#2a2723" style="width:100%"></div>' +
          '<div class="field"><label>Background</label><input type="color" class="swatch" data-bg value="#f6dc84" style="width:100%"></div></div>' +
          '<div class="row"><input class="input" data-fghex value="#2a2723" style="flex:1;font-family:var(--font-mono)"><input class="input" data-bghex value="#f6dc84" style="flex:1;font-family:var(--font-mono)"></div>' +
          checkRow('Swap colors', 'data-swap')) +
          section('About', '<p class="hint">AA needs 4.5:1 for body text and 3:1 for large text (18.66px bold or 24px+).</p>')
      );
      const prev = root.querySelector('[data-preview]');
      const res = root.querySelector('[data-res]');
      const fg = root.querySelector('[data-fg]'), bg = root.querySelector('[data-bg]');
      const fgHex = root.querySelector('[data-fghex]'), bgHex = root.querySelector('[data-bghex]');
      function render() {
        const a = fg.value, b = bg.value;
        prev.style.color = a; prev.style.background = b;
        fgHex.value = a; bgHex.value = b;
        const ratio = contrast(a, b);
        const r = Math.round(ratio * 100) / 100;
        const badge = (ok, label) => '<span class="chip" style="' + (ok ? 'background:var(--ink);color:var(--paper);border-color:var(--ink)' : '') + '">' + label + (ok ? ' ✓' : ' ✕') + '</span>';
        res.innerHTML = '<div class="stat-tile" style="margin-bottom:10px"><div class="st-k">Contrast ratio</div><div class="st-v">' + r + ':1</div></div>' +
          '<div class="badge-grid">' + badge(ratio >= 7, 'AAA body') + badge(ratio >= 4.5, 'AA body') + badge(ratio >= 3, 'AA large') + '</div>' +
          '<p class="hint mt-12">' + (ratio >= 4.5 ? 'This pair is readable as body text.' : ratio >= 3 ? 'Usable for large text only.' : 'Too low for text. Increase the lightness difference.') + '</p>';
      }
      fg.addEventListener('input', render); bg.addEventListener('input', render);
      [fgHex, bgHex].forEach((el) => el.addEventListener('input', () => {
        if (/^#[0-9a-f]{6}$/i.test(el.value)) {
          if (el === fgHex) fg.value = el.value; else bg.value = el.value;
          render();
        }
      }));
      root.querySelector('[data-swap]').addEventListener('change', () => { const t = fg.value; fg.value = bg.value; bg.value = t; render(); });
      render();
    }
  });

  register({
    id: 'palette-generator', cat: 'design', name: 'Palette Generator', desc: 'Harmonies, shades and tints from a single color.', tags: ['palette', 'color', 'harmony', 'shades', 'tints'],
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Palette</span><div class="grow"><button class="btn btn-sm" data-copyall>Copy all HEX</button></div></div><div class="pane-body" style="padding:14px"><div class="result-grid" data-out></div></div></div>',
        section('Generate',
          field('Base color', '<input type="color" class="swatch" data-base value="#3554f5" style="width:100%;height:44px">') +
          field('Harmony', '<select class="select" data-harmony><option value="complementary">Complementary</option><option value="analogous">Analogous</option><option value="triadic">Triadic</option><option value="tetradic">Tetradic</option><option value="mono">Monochrome</option><option value="shades">Shades &amp; tints</option></select>')) +
          section('About', '<p class="hint">Click any swatch to copy its HEX value.</p>')
      );
      const out = root.querySelector('[data-out]');
      let colors = [];
      function build() {
        const hex = root.querySelector('[data-base]').value;
        const mode = root.querySelector('[data-harmony]').value;
        const rgb = hexToRgb(hex);
        const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
        colors = [];
        const push = (h, s, l) => colors.push(rgbToHex(...Object.values(hslToRgb(h, s, l))));
        if (mode === 'complementary') { push(hsl.h, hsl.s, hsl.l); push(hsl.h + 180, hsl.s, hsl.l); push(hsl.h, hsl.s, clamp(hsl.l + 18, 0, 100)); push(hsl.h + 180, hsl.s, clamp(hsl.l - 18, 0, 100)); }
        else if (mode === 'analogous') { [-40, -20, 0, 20, 40].forEach((d) => push(hsl.h + d, hsl.s, hsl.l)); }
        else if (mode === 'triadic') { [0, 120, 240].forEach((d) => push(hsl.h + d, hsl.s, hsl.l)); colors.push(rgbToHex(...Object.values(hslToRgb(hsl.h + 60, hsl.s, clamp(hsl.l + 12, 0, 100))))); }
        else if (mode === 'tetradic') { [0, 90, 180, 270].forEach((d) => push(hsl.h + d, hsl.s, hsl.l)); }
        else if (mode === 'mono') { [85, 70, 55, 40, 25, 10].forEach((l) => push(hsl.h, hsl.s, l)); }
        else {
          for (let i = 0; i < 10; i++) push(hsl.h, hsl.s, clamp(95 - i * 10, 3, 99));
        }
        out.innerHTML = colors.map((c) => '<button class="swatch-card" data-hex="' + c + '" style="text-align:left;background:none;padding:0"><div class="sc-color" style="background:' + c + '"></div><div class="sc-meta"><span>' + c + '</span><span class="muted" style="font-size:10px">' + lumLabel(c) + '</span></div></button>').join('');
        out.querySelectorAll('[data-hex]').forEach((b) => b.onclick = () => copyText(b.dataset.hex));
      }
      function lumLabel(hex) {
        const rgb = hexToRgb(hex);
        return 'rgb(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ')';
      }
      root.querySelector('[data-base]').addEventListener('input', build);
      root.querySelector('[data-harmony]').addEventListener('change', build);
      root.querySelector('[data-copyall]').onclick = () => copyText(colors.join('\n'));
      build();
    }
  });

  register({
    id: 'type-scale', cat: 'design', name: 'Type Scale', desc: 'Modular typographic scale exported as CSS.', tags: ['type', 'scale', 'typography', 'css', 'font size'],
    render(root) {
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Scale</span></div><div class="pane-body" style="padding:14px"><div data-out></div></div></div>' +
        '<div class="pane"><div class="pane-head"><span>CSS variables</span><div class="grow"><button class="btn btn-sm" data-copy>Copy CSS</button></div></div><div class="pane-body"><textarea class="editor" data-css readonly style="min-height:150px"></textarea></div></div></div>',
        section('Settings',
          field('Base size (px)', '<input class="input" type="number" min="8" max="40" value="16" data-base>') +
          field('Ratio', '<select class="select" data-ratio><option value="1.125">1.125 — Major second</option><option value="1.2">1.2 — Minor third</option><option value="1.25" selected>1.25 — Major third</option><option value="1.333">1.333 — Perfect fourth</option><option value="1.414">1.414 — Augmented fourth</option><option value="1.5">1.5 — Perfect fifth</option><option value="1.618">1.618 — Golden ratio</option></select>') +
          field('Steps above base', '<input class="input" type="number" min="2" max="8" value="5" data-steps>')) +
          section('About', '<p class="hint">Sizes are rounded to two decimals and named from --text-xs upward.</p>')
      );
      const out = root.querySelector('[data-out]');
      const css = root.querySelector('[data-css]');
      function build() {
        const base = Number(root.querySelector('[data-base]').value) || 16;
        const ratio = Number(root.querySelector('[data-ratio]').value);
        const steps = Number(root.querySelector('[data-steps]').value) || 5;
        const names = ['sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl'];
        const sizes = [];
        for (let i = -1; i < steps; i++) sizes.push({ step: i, px: Math.round(base * Math.pow(ratio, i) * 100) / 100, name: names[i + 1] || ('s' + i) });
        out.innerHTML = sizes.reverse().map((s) => '<div style="display:flex;align-items:baseline;gap:12px;border-bottom:1px solid var(--line-soft);padding:8px 0"><span class="hint" style="width:56px">' + s.px + 'px</span><span style="font-size:' + Math.min(s.px, 52) + 'px;font-weight:750;letter-spacing:-.03em;line-height:1.1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">Heading</span><span class="grow"></span><span class="tc-badge">--text-' + s.name + '</span></div>').join('');
        css.value = ':root {\n' + sizes.slice().reverse().map((s) => '  --text-' + s.name + ': ' + s.px + 'px;').join('\n') + '\n}';
      }
      root.querySelector('.side-panel').addEventListener('input', build);
      root.querySelector('.side-panel').addEventListener('change', build);
      root.querySelector('[data-copy]').onclick = () => copyText(css.value);
      build();
    }
  });
})();
