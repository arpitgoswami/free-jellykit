/* Image tools */
(function () {
  const { register, esc, fmtBytes, loadImage, canvasBlob, toast } = JK;
  const { section, field, fieldRow, checkRow, seg, stats } = UI;

  const MIME = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' };

  function imageWorkspace(root, cfg) {
    let file = null, img = null, blob = null, origUrl = null, resultUrl = null, busy = false;
    UI.shell(root,
      '<div class="pane">' +
        '<div class="pane-head"><span>' + esc(cfg.title || 'Workspace') + '</span><div class="grow"><button class="btn btn-sm" data-reset>New file</button></div></div>' +
        '<div class="pane-body"><div data-stage style="padding:14px"></div></div>' +
        '<div class="pane-foot"><span data-stat class="hint">Waiting for an image</span><span class="grow"></span><button class="btn btn-sm btn-primary" data-dl disabled>Download</button></div>' +
      '</div>',
      (cfg.controls || '') + section('File', '<div data-info class="hint">No file yet.</div>') +
      section('Privacy', '<p class="hint">Pixels are read and re-encoded inside this tab. The image is never uploaded.</p>')
    );
    const stage = root.querySelector('[data-stage]');
    const info = root.querySelector('[data-info]');
    const stat = root.querySelector('[data-stat]');
    const dl = root.querySelector('[data-dl]');
    const side = root.querySelector('.side-panel');

    function showDrop() {
      UI.dropzone(stage, {
        accept: 'image/*',
        paste: true,
        icon: cfg.dropIcon || 'image',
        title: cfg.dropTitle || 'Drop an image here',
        sub: 'PNG, JPEG, WebP, GIF or BMP · processed on this device',
        onFiles(files) {
          const f = files[0];
          if (!f.type.startsWith('image/')) return toast('That is not an image file');
          load(f);
        }
      });
    }

    async function load(f) {
      file = f;
      JK.state.pendingFile = null;
      if (origUrl) URL.revokeObjectURL(origUrl);
      origUrl = URL.createObjectURL(f);
      try {
        img = await loadImage(origUrl);
      } catch (e) { toast('Could not read that image'); return; }
      info.innerHTML = stats([['Name', truncate(f.name, 24)], ['Type', f.type || 'image'], ['Size', fmtBytes(f.size)], ['Dimensions', img.naturalWidth + ' × ' + img.naturalHeight], ['Megapixels', ((img.naturalWidth * img.naturalHeight) / 1e6).toFixed(2)]]);
      stage.innerHTML = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
        '<div><div class="preview-label">Original</div><div class="preview-box"><img src="' + origUrl + '" alt="Original"></div></div>' +
        '<div><div class="preview-label" data-afterlabel>Result</div><div class="preview-box"><img data-after alt="Result"></div></div>' +
        '</div>';
      dl.disabled = true;
      busy = false;
      process();
    }

    async function process() {
      if (!img || busy) return;
      busy = true;
      try {
        const state = cfg.read ? cfg.read(root) : {};
        const res = await cfg.process(img, state, file);
        if (resultUrl) URL.revokeObjectURL(resultUrl);
        blob = res.blob;
        resultUrl = URL.createObjectURL(blob);
        const after = stage.querySelector('[data-after]');
        if (after) after.src = resultUrl;
        const label = stage.querySelector('[data-afterlabel]');
        if (label) label.textContent = (res.label || 'Result') + ' · ' + (res.w || img.naturalWidth) + ' × ' + (res.h || img.naturalHeight) + ' · ' + fmtBytes(blob.size);
        const delta = img && file ? Math.round((1 - blob.size / file.size) * 100) : 0;
        stat.textContent = (blob.size ? fmtBytes(blob.size) : '—') + (file ? ' (was ' + fmtBytes(file.size) + ', ' + (delta > 0 ? delta + '% smaller' : Math.abs(delta) + '% larger') + ')' : '');
        dl.disabled = false;
        dl.textContent = 'Download ' + (cfg.ext ? cfg.ext(state, file) : '');
      } catch (e) {
        console.error(e);
        stat.textContent = 'Could not process: ' + e.message;
      } finally { busy = false; }
    }

    function truncate(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }

    side.addEventListener('input', JK.debounce(() => { if (img) process(); }, 140));
    side.addEventListener('change', () => { if (img) process(); });
    root.querySelector('[data-reset]').onclick = () => { side.querySelectorAll('input,select').forEach(() => {}); showDrop(); dl.disabled = true; stat.textContent = 'Waiting for an image'; };
    dl.onclick = () => {
      if (!blob) return;
      const state = cfg.read ? cfg.read(root) : {};
      JK.download(blob, cfg.name ? cfg.name(state, file) : 'jellykit-' + Date.now() + '.png');
    };
    showDrop();
    if (JK.state.pendingFile && JK.state.pendingFile.type.startsWith('image/')) {
      const f = JK.state.pendingFile;
      JK.state.pendingFile = null;
      load(f);
    }
    return () => { if (origUrl) URL.revokeObjectURL(origUrl); if (resultUrl) URL.revokeObjectURL(resultUrl); UI.cleanupPaste(stage); };
  }

  function baseName(name) { return (name || 'image').replace(/\.[^.]+$/, ''); }
  function pickMime(fmt) { return MIME[fmt] || 'image/png'; }

  register({
    id: 'image-compress', cat: 'images', name: 'Image Compressor', desc: 'Make images smaller with a live quality preview.', tags: ['compress', 'optimize', 'smaller', 'webp', 'jpeg'], featured: true,
    render(root) {
      return imageWorkspace(root, {
        title: 'Compress image',
        controls: section('Compression',
          field('Output format', '<select class="select" data-format><option value="webp">WebP (best)</option><option value="jpeg">JPEG</option><option value="png">PNG (lossless)</option></select>') +
          field('Quality <span data-qv class="muted">75%</span>', '<input type="range" class="range" data-q min="20" max="100" value="75">') +
          checkRow('Match the original format', 'data-match')) +
          section('About', '<p class="hint">Quality below 90% usually cuts file size by half with no visible change.</p>'),
        read(r) {
          const f = r.querySelector('[data-format]').value;
          return { format: f, q: Number(r.querySelector('[data-q]').value) / 100, match: r.querySelector('[data-match]').checked };
        },
        process(img, s, file) {
          const fmt = s.match ? (file.type === 'image/jpeg' ? 'jpeg' : file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'webp') : s.format;
          const c = document.createElement('canvas');
          c.width = img.naturalWidth; c.height = img.naturalHeight;
          const ctx = c.getContext('2d');
          if (fmt === 'jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
          ctx.drawImage(img, 0, 0);
          return canvasBlob(c, pickMime(fmt), fmt === 'png' ? undefined : s.q).then((blob) => ({ blob, w: c.width, h: c.height, label: fmt.toUpperCase() }));
        },
        ext(s) { return s.format === 'jpeg' ? 'JPG' : s.format.toUpperCase(); },
        name(s, file) { const fmt = s.match ? (file.type.split('/')[1] || 'webp') : s.format; return baseName(file && file.name) + '-min.' + (fmt === 'jpeg' ? 'jpg' : fmt); }
      });
    }
  });

  register({
    id: 'image-convert', cat: 'images', name: 'Image Converter', desc: 'Convert between PNG, JPEG and WebP in the browser.', tags: ['convert', 'png', 'jpeg', 'webp', 'format'],
    render(root) {
      return imageWorkspace(root, {
        title: 'Convert image',
        controls: section('Conversion',
          field('Convert to', '<select class="select" data-format><option value="png">PNG</option><option value="jpeg">JPEG</option><option value="webp">WebP</option></select>') +
          field('Quality (JPEG / WebP)', '<input type="range" class="range" data-q min="30" max="100" value="92">') +
          checkRow('Fill transparency with white (JPEG)', 'data-white checked')) +
          section('About', '<p class="hint">PNG keeps transparency. JPEG is smaller but has no alpha channel.</p>'),
        read: (r) => ({ format: r.querySelector('[data-format]').value, q: Number(r.querySelector('[data-q]').value) / 100, white: r.querySelector('[data-white]').checked }),
        process(img, s) {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth; c.height = img.naturalHeight;
          const ctx = c.getContext('2d');
          if (s.format === 'jpeg' && s.white) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
          ctx.drawImage(img, 0, 0);
          return canvasBlob(c, pickMime(s.format), s.format === 'png' ? undefined : s.q).then((blob) => ({ blob, w: c.width, h: c.height, label: s.format.toUpperCase() }));
        },
        ext: (s) => s.format === 'jpeg' ? 'JPG' : s.format.toUpperCase(),
        name: (s, file) => baseName(file && file.name) + '.' + (s.format === 'jpeg' ? 'jpg' : s.format)
      });
    }
  });

  register({
    id: 'image-resize', cat: 'images', name: 'Image Resizer', desc: 'Resize by pixels, percentage or a maximum dimension.', tags: ['resize', 'scale', 'dimensions', 'pixels'], featured: true,
    render(root) {
      return imageWorkspace(root, {
        title: 'Resize image',
        controls: section('Size',
          field('Mode', seg('mode', [{ v: 'pct', l: '%' }, { v: 'px', l: 'Pixels' }, { v: 'max', l: 'Max' }], 'pct')) +
          '<div data-pct><div class="field"><label>Percentage <span data-pv class="muted">100%</span></label><input type="range" class="range" data-percent min="5" max="200" value="100"></div></div>' +
          '<div data-px class="hidden">' + fieldRow(field('Width', '<input class="input" type="number" data-w min="1">'), field('Height', '<input class="input" type="number" data-h min="1">')) + checkRow('Lock aspect ratio', 'data-lock checked') + '</div>' +
          '<div data-max class="hidden">' + field('Longest side (px)', '<input class="input" type="number" data-maxv value="1600" min="16">') + '</div>') +
          section('About', '<p class="hint">Upscaling never adds detail; for sharpest results resize down from a larger original.</p>'),
        read(r) {
          const mode = r.querySelector('[data-seg="mode"] .on').dataset.val;
          return { mode, pct: Number(r.querySelector('[data-percent]').value), w: Number(r.querySelector('[data-w]').value), h: Number(r.querySelector('[data-h]').value), lock: r.querySelector('[data-lock]').checked, max: Number(r.querySelector('[data-maxv]').value) };
        },
        process(img, s) {
          let w = img.naturalWidth, h = img.naturalHeight;
          if (s.mode === 'pct') { w = Math.round(w * s.pct / 100); h = Math.round(h * s.pct / 100); }
          else if (s.mode === 'px') {
            if (s.w && s.h) { w = s.w; h = s.h; }
            else if (s.w) { w = s.w; h = Math.round(img.naturalHeight * (s.w / img.naturalWidth)); }
            else if (s.h) { h = s.h; w = Math.round(img.naturalWidth * (s.h / img.naturalHeight)); }
          } else {
            const longest = Math.max(img.naturalWidth, img.naturalHeight);
            if (longest > s.max) { const k = s.max / longest; w = Math.round(img.naturalWidth * k); h = Math.round(img.naturalHeight * k); }
          }
          w = Math.max(1, w); h = Math.max(1, h);
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);
          return canvasBlob(c, 'image/png').then((blob) => ({ blob, w, h, label: 'PNG' }));
        },
        ext: () => 'PNG',
        name: (s, file) => baseName(file && file.name) + '-' + (s.w || 'resized') + 'w.png'
      });
    }
  });

  register({
    id: 'image-rotate', cat: 'images', name: 'Image Rotator', desc: 'Rotate by 90°, straighten, and flip images.', tags: ['rotate', 'flip', 'straighten', 'mirror'],
    render(root) {
      return imageWorkspace(root, {
        title: 'Rotate & flip',
        controls: section('Transform',
          field('Quarter turns', seg('rot', [{ v: '0', l: '0°' }, { v: '90', l: '90°' }, { v: '180', l: '180°' }, { v: '270', l: '270°' }], '90')) +
          field('Fine angle <span data-av class="muted">0°</span>', '<input type="range" class="range" data-angle min="-45" max="45" value="0">') +
          checkRow('Flip horizontally', 'data-fh') +
          checkRow('Flip vertically', 'data-fv')) +
          section('About', '<p class="hint">Fine rotation is applied with a transparent background, so use PNG or WebP output.</p>'),
        read(r) {
          return {
            rot: Number(r.querySelector('[data-seg="rot"] .on').dataset.val),
            angle: Number(r.querySelector('[data-angle]').value),
            fh: r.querySelector('[data-fh]').checked,
            fv: r.querySelector('[data-fv]').checked
          };
        },
        process(img, s) {
          const rad = (s.rot + s.angle) * Math.PI / 180;
          const sw = img.naturalWidth, sh = img.naturalHeight;
          const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
          const w = Math.round(sw * cos + sh * sin), h = Math.round(sw * sin + sh * cos);
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          ctx.translate(w / 2, h / 2);
          ctx.rotate(rad);
          ctx.scale(s.fh ? -1 : 1, s.fv ? -1 : 1);
          ctx.drawImage(img, -sw / 2, -sh / 2);
          return canvasBlob(c, 'image/png').then((blob) => ({ blob, w, h, label: 'PNG' }));
        },
        ext: () => 'PNG',
        name: (s, file) => baseName(file && file.name) + '-rotated.png'
      });
    }
  });

  register({
    id: 'image-filters', cat: 'images', name: 'Photo Filters', desc: 'Adjust brightness, contrast, saturation, blur and tone.', tags: ['filter', 'photo', 'brightness', 'contrast', 'saturation', 'grayscale'],
    render(root) {
      return imageWorkspace(root, {
        title: 'Adjust photo',
        controls: section('Adjustments',
          field('Brightness <span data-v1 class="muted">100%</span>', '<input type="range" class="range" data-bright min="20" max="200" value="100">') +
          field('Contrast <span data-v2 class="muted">100%</span>', '<input type="range" class="range" data-contrast min="20" max="200" value="100">') +
          field('Saturation <span data-v3 class="muted">100%</span>', '<input type="range" class="range" data-sat min="0" max="200" value="100">') +
          field('Blur <span data-v4 class="muted">0px</span>', '<input type="range" class="range" data-blur min="0" max="20" value="0">') +
          field('Grayscale', '<input type="range" class="range" data-gray min="0" max="100" value="0">') +
          field('Sepia', '<input type="range" class="range" data-sepia min="0" max="100" value="0">')) +
          section('Presets', '<div class="badge-grid"><button class="chip" data-preset="none">Original</button><button class="chip" data-preset="warm">Warm</button><button class="chip" data-preset="cool">Cool</button><button class="chip" data-preset="mono">Mono</button><button class="chip" data-preset="punch">Punch</button></div>') +
          section('About', '<p class="hint">Filters use the canvas 2D filter pipeline, applied to full-resolution pixels.</p>'),
        read(r) {
          return {
            bright: r.querySelector('[data-bright]').value, contrast: r.querySelector('[data-contrast]').value,
            sat: r.querySelector('[data-sat]').value, blur: r.querySelector('[data-blur]').value,
            gray: r.querySelector('[data-gray]').value, sepia: r.querySelector('[data-sepia]').value
          };
        },
        process(img, s) {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth; c.height = img.naturalHeight;
          const ctx = c.getContext('2d');
          ctx.filter = 'brightness(' + s.bright + '%) contrast(' + s.contrast + '%) saturate(' + s.sat + '%) blur(' + s.blur + 'px) grayscale(' + s.gray + '%) sepia(' + s.sepia + '%)';
          ctx.drawImage(img, 0, 0);
          return canvasBlob(c, 'image/png').then((blob) => ({ blob, w: c.width, h: c.height, label: 'PNG' }));
        },
        ext: () => 'PNG',
        name: (s, file) => baseName(file && file.name) + '-filtered.png'
      });
    }
  });

  register({
    id: 'favicon-generator', cat: 'images', name: 'Favicon Generator', desc: 'Square PNG favicons and a ready-to-use ZIP for any site.', tags: ['favicon', 'icon', 'png', 'site', 'zip'],
    render(root) {
      const sizes = [16, 32, 48, 64, 128, 180, 192, 512];
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Preview</span><div class="grow"><button class="btn btn-sm" data-reset>New image</button></div></div><div class="pane-body"><div data-stage style="padding:14px"></div></div>' +
        '<div class="pane-foot"><span data-stat class="hint">Drop a square image to begin</span><span class="grow"></span><button class="btn btn-sm btn-primary" data-zip disabled>Download ZIP</button></div></div>',
        section('Sizes', '<div class="badge-grid" data-sizes>' + sizes.map((s) => '<label class="chip"><input type="checkbox" data-size="' + s + '" ' + ([16, 32, 180, 192, 512].includes(s) ? 'checked' : '') + '> ' + s + 'px</label>').join('') + '</div>') +
        section('Options', field('Background', '<select class="select" data-bg><option value="transparent">Transparent</option><option value="#ffffff">White</option><option value="#111111">Dark</option></select>') + checkRow('Round the corners', 'data-round')) +
        section('About', '<p class="hint">Non-square images are centre-cropped. The ZIP includes favicon.ico-ready 32px PNGs and a snippet of HTML.</p>')
      );
      const stage = root.querySelector('[data-stage]');
      const stat = root.querySelector('[data-stat]');
      const zipBtn = root.querySelector('[data-zip]');
      let img = null, name = 'icon', files = [];

      function showDrop() {
        stage.innerHTML = '';
        UI.dropzone(stage, {
          accept: 'image/*', paste: true, icon: 'image', title: 'Drop a square logo or image',
          onFiles(fs) { if (!fs[0].type.startsWith('image/')) return toast('That is not an image'); load(fs[0]); }
        });
      }
      async function load(f) {
        name = baseName(f.name);
        const url = URL.createObjectURL(f);
        try { img = await loadImage(url); } catch (e) { toast('Could not read image'); return; }
        await build();
      }
      async function build() {
        if (!img) return;
        const checked = Array.from(root.querySelectorAll('[data-size]:checked')).map((c) => Number(c.dataset.size));
        if (!checked.length) { stat.textContent = 'Choose at least one size'; zipBtn.disabled = true; return; }
        const bg = root.querySelector('[data-bg]').value;
        const round = root.querySelector('[data-round]').checked;
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - side) / 2, sy = (img.naturalHeight - side) / 2;
        files = [];
        const zip = new JSZip();
        const gallery = [];
        for (const size of checked) {
          const c = document.createElement('canvas');
          c.width = size; c.height = size;
          const ctx = c.getContext('2d');
          if (round) {
            ctx.beginPath();
            ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
            ctx.clip();
          }
          if (bg !== 'transparent') { ctx.fillStyle = bg; ctx.fillRect(0, 0, size, size); }
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
          const blob = await canvasBlob(c, 'image/png');
          files.push({ size, blob });
          zip.file('favicon-' + size + '.png', blob);
          gallery.push('<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><div class="preview-box" style="min-height:0;width:' + Math.min(120, size) + 'px;height:' + Math.min(120, size) + 'px;padding:6px"><img src="' + URL.createObjectURL(blob) + '" style="max-width:' + Math.min(96, size - 8) + 'px;max-height:' + Math.min(96, size - 8) + 'px" alt="' + size + 'px favicon"></div><span class="hint">' + size + 'px</span></div>');
        }
        zip.file('README.txt', 'Favicons generated with Free Jellykit (local, no upload).\n\n<link rel="icon" sizes="32x32" href="/favicon-32.png">\n<link rel="apple-touch-icon" sizes="180x180" href="/favicon-180.png">\n<link rel="icon" sizes="512x512" href="/favicon-512.png">\n');
        stat.textContent = files.length + ' PNG file(s) ready';
        zipBtn.disabled = false;
        stage.innerHTML = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:start"><div><div class="preview-label">Source</div><div class="preview-box"><img src="' + img.src + '" alt="Source"></div></div><div><div class="preview-label">Generated</div><div class="preview-box" style="flex-wrap:wrap;gap:10px;align-content:flex-start">' + gallery.join('') + '</div></div></div>';
      }
      root.querySelector('.side-panel').addEventListener('change', build);
      root.querySelector('[data-reset]').onclick = () => { img = null; files = []; zipBtn.disabled = true; stat.textContent = 'Drop a square image to begin'; showDrop(); };
      zipBtn.onclick = async () => {
        if (!files.length) return;
        const zip = new JSZip();
        files.forEach((f) => zip.file('favicon-' + f.size + '.png', f.blob));
        zip.file('README.txt', 'Favicons generated with Free Jellykit.\n<link rel="icon" sizes="32x32" href="/favicon-32.png">\n<link rel="apple-touch-icon" sizes="180x180" href="/favicon-180.png">\n');
        const blob = await zip.generateAsync({ type: 'blob' });
        JK.download(blob, name + '-favicons.zip');
      };
      showDrop();
    }
  });
})();
