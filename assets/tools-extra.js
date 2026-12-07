/* Extra popular tools: crop, screenshot studio, EXIF, PDF viewer, ZIP extractor, redactor */
(function () {
  const { register, esc, fmtBytes, loadImage, canvasBlob, toast, download, readBuffer, icon } = JK;
  const { section, field, checkRow, seg, stats } = UI;

  function baseName(name) { return (name || 'file').replace(/\.[^.]+$/, ''); }
  function truncate(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  /* ---------------------------------------------------------------
     Shared image bench: drop a file, get original + result panes
     --------------------------------------------------------------- */
  function imageBench(root, cfg) {
    let file = null, img = null, origUrl = null, outUrl = null, outBlob = null, outName = 'result.png', busy = false;

    UI.shell(root,
      '<div class="pane">' +
        '<div class="pane-head"><span>' + esc(cfg.title) + '</span><div class="grow"><button class="btn btn-sm" data-reset>New file</button></div></div>' +
        '<div class="pane-body"><div data-stage style="padding:14px"></div></div>' +
        '<div class="pane-foot"><span data-stat class="hint">Waiting for an image</span><span class="grow"></span><button class="btn btn-sm btn-primary" data-dl disabled>Download</button></div>' +
      '</div>',
      (cfg.controls || '') + section('File', '<div data-info class="hint">No file yet.</div>') +
      section('Privacy', '<p class="hint">Everything is read and rebuilt inside this tab. Nothing is uploaded.</p>')
    );

    const stage = root.querySelector('[data-stage]');
    const info = root.querySelector('[data-info]');
    const stat = root.querySelector('[data-stat]');
    const dl = root.querySelector('[data-dl]');
    const side = root.querySelector('.side-panel');

    function showDrop() {
      UI.dropzone(stage, {
        accept: 'image/*', paste: true, icon: 'image',
        title: cfg.dropTitle || 'Drop an image here',
        sub: 'PNG, JPEG or WebP · processed on this device',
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
      try { img = await loadImage(origUrl); }
      catch (e) { toast('Could not read that image'); return; }
      info.innerHTML = stats([
        ['Name', truncate(f.name, 22)],
        ['Type', f.type || 'image'],
        ['Size', fmtBytes(f.size)],
        ['Dimensions', img.naturalWidth + ' × ' + img.naturalHeight]
      ]);
      stage.innerHTML = '<div class="preview-wrap">' +
        '<div><div class="preview-label">Original</div><div class="preview-box"><img src="' + origUrl + '" alt="Original"></div></div>' +
        '<div><div class="preview-label" data-afterlabel>Result</div><div class="preview-box"><img data-after alt="Result"></div></div>' +
        '</div>';
      dl.disabled = true;
      run();
    }

    async function run() {
      if (!img || busy) return;
      busy = true;
      try {
        const state = cfg.read ? cfg.read(root) : {};
        const res = await cfg.run(img, file, state);
        if (!res) return;
        if (res.html) {
          stage.innerHTML = res.html;
          stat.textContent = res.note || '';
          dl.disabled = true;
          return;
        }
        outBlob = res.blob;
        outName = res.name || baseName(file && file.name) + '-result.png';
        if (outUrl) URL.revokeObjectURL(outUrl);
        outUrl = URL.createObjectURL(outBlob);
        const after = stage.querySelector('[data-after]');
        if (after) after.src = outUrl;
        const label = stage.querySelector('[data-afterlabel]');
        if (label) label.textContent = 'Result · ' + (res.w || img.naturalWidth) + ' × ' + (res.h || img.naturalHeight) + ' · ' + fmtBytes(outBlob.size);
        stat.textContent = fmtBytes(outBlob.size) + (file ? ' (original ' + fmtBytes(file.size) + ')' : '');
        dl.disabled = false;
      } catch (e) {
        console.error(e);
        stat.textContent = 'Could not process: ' + e.message;
      } finally { busy = false; }
    }

    side.addEventListener('input', JK.debounce(run, 160));
    side.addEventListener('change', run);
    root.querySelector('[data-reset]').onclick = () => { showDrop(); dl.disabled = true; stat.textContent = 'Waiting for an image'; };
    dl.onclick = () => { if (outBlob) download(outBlob, outName); };
    showDrop();
    if (JK.state.pendingFile && JK.state.pendingFile.type.startsWith('image/')) {
      const f = JK.state.pendingFile; JK.state.pendingFile = null; load(f);
    }
    return () => { if (origUrl) URL.revokeObjectURL(origUrl); if (outUrl) URL.revokeObjectURL(outUrl); UI.cleanupPaste(stage); };
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, Math.min(w, h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ---------------------------- Image Cropper ---------------------------- */
  register({
    id: 'image-crop', cat: 'images', name: 'Image Cropper',
    desc: 'Crop to a square, story, post or any custom ratio with a live preview.',
    tags: ['crop', 'aspect', 'ratio', 'square', 'trim', 'photo'], featured: true,
    render(root) {
      return imageBench(root, {
        title: 'Crop image',
        controls: section('Crop',
          field('Aspect ratio', seg('ratio', [{ v: 'free', l: 'Free' }, { v: '1', l: '1:1' }, { v: '1.25', l: '4:5' }, { v: '1.7778', l: '16:9' }, { v: '0.5625', l: '9:16' }], '1')) +
          field('Zoom <span data-zv class="muted">100%</span>', '<input type="range" class="range" data-zoom min="100" max="300" value="100">') +
          field('Horizontal position', '<input type="range" class="range" data-x min="-100" max="100" value="0">') +
          field('Vertical position', '<input type="range" class="range" data-y min="-100" max="100" value="0">')) +
          section('About', '<p class="hint">The crop keeps the pixels of your original. Nothing is upscaled unless you zoom out first.</p>'),
        read(r) {
          const ratio = Number(r.querySelector('[data-seg="ratio"] .on').dataset.val);
          return {
            ratio: isNaN(ratio) ? 0 : ratio,
            zoom: Number(r.querySelector('[data-zoom]').value) / 100,
            px: Number(r.querySelector('[data-x]').value) / 100,
            py: Number(r.querySelector('[data-y]').value) / 100
          };
        },
        run(img, file, s) {
          const sw = img.naturalWidth, sh = img.naturalHeight;
          const ratio = s.ratio || sw / sh;
          let cw = sw, ch = Math.round(sw / ratio);
          if (ch > sh) { ch = sh; cw = Math.round(sh * ratio); }
          cw = Math.max(1, Math.round(cw / s.zoom));
          ch = Math.max(1, Math.round(ch / s.zoom));
          const slackX = Math.max(0, sw - cw), slackY = Math.max(0, sh - ch);
          const sx = Math.round(slackX * (s.px + 1) / 2);
          const sy = Math.round(slackY * (s.py + 1) / 2);
          const c = document.createElement('canvas');
          c.width = cw; c.height = ch;
          c.getContext('2d').drawImage(img, sx, sy, cw, ch, 0, 0, cw, ch);
          return canvasBlob(c, 'image/png').then((blob) => ({
            blob, w: cw, h: ch,
            name: baseName(file && file.name) + '-crop.png'
          }));
        }
      });
    }
  });

  /* --------------------------- Screenshot Studio --------------------------- */
  const BG = {
    sunset: ['#ffb37b', '#ff6f91'],
    ocean: ['#4facfe', '#00f2fe'],
    mint: ['#a8e6cf', '#3ba99c'],
    dusk: ['#5b247a', '#1bcedf'],
    paper: ['#faf9f6', '#e6dfd2'],
    ink: ['#232526', '#414345'],
    candy: ['#fbc2eb', '#a6c1ee']
  };

  register({
    id: 'screenshot-studio', cat: 'images', name: 'Screenshot Studio',
    desc: 'Frame a screenshot with a gradient backdrop, padding, rounded corners and shadow.',
    tags: ['screenshot', 'mockup', 'frame', 'background', 'shadow', 'presentation'], featured: true,
    render(root) {
      return imageBench(root, {
        title: 'Frame a screenshot',
        dropTitle: 'Drop a screenshot',
        controls: section('Frame',
          field('Backdrop', '<select class="select" data-bg>' +
            Object.keys(BG).map((k) => '<option value="' + k + '">' + k.charAt(0).toUpperCase() + k.slice(1) + '</option>').join('') +
            '<option value="transparent">Transparent</option></select>') +
          field('Padding <span data-pv class="muted">80 px</span>', '<input type="range" class="range" data-pad min="0" max="240" value="80">') +
          field('Corner radius <span data-rv class="muted">16 px</span>', '<input type="range" class="range" data-radius min="0" max="60" value="16">') +
          checkRow('Soft shadow', 'data-shadow checked') +
          checkRow('Force 16:9 canvas', 'data-wide')) +
          section('About', '<p class="hint">Handy for portfolios, changelogs and social posts. Output is PNG, so text stays sharp.</p>'),
        read(r) {
          return {
            bg: r.querySelector('[data-bg]').value,
            pad: Number(r.querySelector('[data-pad]').value),
            radius: Number(r.querySelector('[data-radius]').value),
            shadow: r.querySelector('[data-shadow]').checked,
            wide: r.querySelector('[data-wide]').checked
          };
        },
        run(img, file, s) {
          const iw = img.naturalWidth, ih = img.naturalHeight;
          let w = iw + s.pad * 2, h = ih + s.pad * 2;
          if (s.wide) {
            const target = 16 / 9;
            if (w / h < target) w = Math.round(h * target);
            else h = Math.round(w / target);
          }
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          if (s.bg !== 'transparent') {
            const pair = BG[s.bg] || BG.paper;
            const g = ctx.createLinearGradient(0, 0, w, h);
            g.addColorStop(0, pair[0]);
            g.addColorStop(1, pair[1]);
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, w, h);
          }
          const x = Math.round((w - iw) / 2), y = Math.round((h - ih) / 2);
          ctx.save();
          if (s.shadow) {
            ctx.shadowColor = 'rgba(15, 12, 8, .35)';
            ctx.shadowBlur = Math.max(18, s.pad * 0.6);
            ctx.shadowOffsetY = Math.max(6, s.pad * 0.18);
          }
          roundRectPath(ctx, x, y, iw, ih, s.radius);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.restore();
          ctx.save();
          roundRectPath(ctx, x, y, iw, ih, s.radius);
          ctx.clip();
          ctx.drawImage(img, x, y, iw, ih);
          ctx.restore();
          return canvasBlob(c, 'image/png').then((blob) => ({
            blob, w, h,
            name: baseName(file && file.name) + '-framed.png'
          }));
        }
      });
    }
  });

  /* ------------------------------ EXIF viewer ------------------------------ */
  const TAGS = {
    0x010F: 'Camera make', 0x0110: 'Camera model', 0x0131: 'Software', 0x0132: 'Modified',
    0x829A: 'Exposure time', 0x829D: 'Aperture', 0x8827: 'ISO', 0x9003: 'Taken',
    0x920A: 'Focal length', 0xA434: 'Lens', 0xA002: 'Pixel width', 0xA003: 'Pixel height'
  };
  const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

  function readValue(dv, tiff, entry, little) {
    const type = dv.getUint16(entry + 2, little);
    const count = dv.getUint32(entry + 4, little);
    const size = (TYPE_SIZE[type] || 1) * count;
    let at = size > 4 ? tiff + dv.getUint32(entry + 8, little) : entry + 8;
    if (at + size > dv.byteLength) return null;
    if (type === 2) {
      let s = '';
      for (let i = 0; i < count; i++) {
        const ch = dv.getUint8(at + i);
        if (!ch) break;
        s += String.fromCharCode(ch);
      }
      return s.trim();
    }
    if (type === 3) return dv.getUint16(at, little);
    if (type === 4) return dv.getUint32(at, little);
    if (type === 5) {
      const list = [];
      for (let i = 0; i < count; i++) {
        const num = dv.getUint32(at + i * 8, little);
        const den = dv.getUint32(at + i * 8 + 4, little);
        list.push(den ? num / den : 0);
      }
      return list.length === 1 ? list[0] : list;
    }
    return null;
  }

  function parseExif(buf) {
    const dv = new DataView(buf);
    if (dv.byteLength < 4 || dv.getUint16(0) !== 0xFFD8) return { error: 'Not a JPEG' };
    let off = 2;
    while (off + 10 < dv.byteLength) {
      if (dv.getUint8(off) !== 0xFF) { off++; continue; }
      const marker = dv.getUint8(off + 1);
      if (marker === 0xDA || marker === 0xD9) break;
      const size = dv.getUint16(off + 2);
      if (marker === 0xE1 && dv.getUint32(off + 4) === 0x45786966) {
        const tiff = off + 10;
        const little = dv.getUint16(tiff) === 0x4949;
        const ifd0 = tiff + dv.getUint32(tiff + 4, little);
        const out = {};
        const count = dv.getUint16(ifd0, little);
        const sub = {};
        for (let i = 0; i < count; i++) {
          const entry = ifd0 + 2 + i * 12;
          const tag = dv.getUint16(entry, little);
          if (tag === 0x8769) sub.exif = tiff + dv.getUint32(entry + 8, little);
          else if (tag === 0x8825) sub.gps = tiff + dv.getUint32(entry + 8, little);
          else out[tag] = readValue(dv, tiff, entry, little);
        }
        if (sub.exif) {
          const n = dv.getUint16(sub.exif, little);
          for (let i = 0; i < n; i++) {
            const entry = sub.exif + 2 + i * 12;
            out[dv.getUint16(entry, little)] = readValue(dv, tiff, entry, little);
          }
        }
        if (sub.gps) {
          const n = dv.getUint16(sub.gps, little);
          const g = {};
          for (let i = 0; i < n; i++) {
            const entry = sub.gps + 2 + i * 12;
            g[dv.getUint16(entry, little)] = readValue(dv, tiff, entry, little);
          }
          if (g[2] && g[4] && Array.isArray(g[2]) && Array.isArray(g[4])) {
            const dec = (dms) => dms[0] + (dms[1] || 0) / 60 + (dms[2] || 0) / 3600;
            const lat = dec(g[2]) * (g[1] === 'S' ? -1 : 1);
            const lon = dec(g[4]) * (g[3] === 'W' ? -1 : 1);
            out.gps = lat.toFixed(6) + ', ' + lon.toFixed(6);
          }
        }
        return { tags: out };
      }
      off += 2 + size;
    }
    return { tags: {} };
  }

  function prettyTag(k, v) {
    if (k === 'Exposure time') return (typeof v === 'number' && v > 0 && v < 1) ? '1/' + Math.round(1 / v) + ' s' : v + ' s';
    if (k === 'Aperture') return 'ƒ/' + (Math.round(v * 10) / 10);
    if (k === 'Focal length') return (Math.round(v * 10) / 10) + ' mm';
    return String(v);
  }

  register({
    id: 'image-metadata', cat: 'images', name: 'EXIF Viewer & Remover',
    desc: 'See the camera, date and GPS data hidden in a photo, then download a clean copy.',
    tags: ['exif', 'metadata', 'gps', 'privacy', 'strip', 'camera'], featured: true,
    render(root) {
      let cleanBlob = null, cleanName = 'photo-clean.jpg';
      const bench = imageBench(root, {
        title: 'Photo metadata',
        dropTitle: 'Drop a photo',
        controls: section('What to do',
          '<p class="hint">Read the metadata below, then save a copy without it. Re-encoding removes EXIF, GPS, device and software tags.</p>' +
          field('Clean copy quality <span data-qv class="muted">95%</span>', '<input type="range" class="range" data-q min="70" max="100" value="95">') +
          '<button class="btn btn-primary mt-12" data-strip style="width:100%">' + icon('download', 15) + ' Save without metadata</button>'),
        read(r) { return { q: Number(r.querySelector('[data-q]').value) / 100 }; },
        async run(img, file, s) {
          const buf = await file.arrayBuffer();
          const parsed = parseExif(buf);
          const rows = Object.keys(parsed.tags || {})
            .filter((tag) => TAGS[tag] || tag === 'gps')
            .map((tag) => [tag === 'gps' ? 'GPS location' : TAGS[tag], prettyTag(tag === 'gps' ? '' : TAGS[tag], parsed.tags[tag])]);
          const c = document.createElement('canvas');
          c.width = img.naturalWidth; c.height = img.naturalHeight;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0);
          cleanBlob = await canvasBlob(c, 'image/jpeg', s.q);
          cleanName = baseName(file.name) + '-clean.jpg';

          const table = rows.length
            ? '<div class="pane" style="margin:0"><div class="pane-head"><span>Found in this file</span></div><div class="pane-body" style="padding:12px">' +
              rows.map((r) => '<div class="stat-row"><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b></div>').join('') + '</div></div>'
            : UI.notice(parsed.error ? 'This file has no EXIF block (' + parsed.error + '). Nothing to remove.' : 'No camera, date or GPS tags found — this photo is already clean.', 'ok');

          return {
            html: '<div style="display:grid;gap:12px">' +
              '<div class="preview-wrap">' +
                '<div><div class="preview-label">Original</div><div class="preview-box"><img src="' + URL.createObjectURL(file) + '" alt="Original"></div></div>' +
                '<div><div class="preview-label">Clean copy</div><div class="preview-box"><img src="' + URL.createObjectURL(cleanBlob) + '" alt="Clean copy"></div></div>' +
              '</div>' + table + '</div>',
            note: rows.length + ' metadata field' + (rows.length === 1 ? '' : 's') + ' found'
          };
        }
      });
      const stripBtn = root.querySelector('[data-strip]');
      if (stripBtn) stripBtn.onclick = () => { if (cleanBlob) download(cleanBlob, cleanName); else toast('Add a photo first'); };
      return bench;
    }
  });

  /* ------------------------------- PDF Viewer ------------------------------- */
  let pdfjsPromise = null;
  function getPdfjs() {
    if (!pdfjsPromise) {
      pdfjsPromise = import(new URL('assets/vendor/pdf.min.mjs', document.baseURI).href).then((m) => {
        const lib = m.default || m;
        if (lib.GlobalWorkerOptions) lib.GlobalWorkerOptions.workerSrc = new URL('assets/vendor/pdf.worker.min.mjs', document.baseURI).href;
        return lib;
      });
    }
    return pdfjsPromise;
  }

  register({
    id: 'pdf-viewer', cat: 'pdf', name: 'PDF Viewer',
    desc: 'Read a PDF page by page with zoom — the file never leaves your tab.',
    tags: ['pdf', 'viewer', 'read', 'preview', 'zoom'], featured: true,
    render(root) {
      let pdf = null, bytes = null, page = 1, scale = 1.2, name = 'document.pdf', renderTask = null;
      UI.shell(root,
        '<div class="pane">' +
          '<div class="pane-head"><span>Pages</span><div class="grow">' +
            '<button class="btn btn-sm" data-prev>Prev</button>' +
            '<button class="btn btn-sm" data-next>Next</button>' +
            '<button class="btn btn-sm" data-zoom-out>−</button>' +
            '<button class="btn btn-sm" data-zoom-in>+</button>' +
            '<button class="btn btn-sm" data-new>New file</button>' +
          '</div></div>' +
          '<div class="pane-body"><div data-stage style="padding:14px"></div></div>' +
          '<div class="pane-foot"><span data-count class="hint">No document</span><span class="grow"></span><span data-zoom class="hint">120%</span></div>' +
        '</div>',
        section('Navigation', '<div class="field"><label>Go to page</label><input class="input" type="number" min="1" data-goto value="1"></div>') +
        section('About', '<p class="hint">Rendering uses PDF.js inside the page. There is no upload and no server-side conversion.</p>')
      );
      const stage = root.querySelector('[data-stage]');
      const countEl = root.querySelector('[data-count]');
      const zoomEl = root.querySelector('[data-zoom]');
      const goto = root.querySelector('[data-goto]');

      function showDrop() {
        UI.dropzone(stage, {
          accept: 'application/pdf,.pdf', icon: 'file-pdf', title: 'Drop a PDF here',
          sub: 'Rendered locally with PDF.js',
          async onFiles(files) {
            const f = files[0];
            if (!f || !/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) return toast('That is not a PDF');
            name = f.name;
            bytes = await readBuffer(f);
            await open();
          }
        });
      }

      async function open() {
        if (pdf) { try { pdf.destroy(); } catch (e) {} }
        const lib = await getPdfjs();
        pdf = await lib.getDocument({ data: new Uint8Array(bytes.slice(0)), isEvalSupported: false }).promise;
        page = 1;
        goto.max = pdf.numPages;
        goto.value = 1;
        countEl.textContent = pdf.numPages + ' page' + (pdf.numPages === 1 ? '' : 's') + ' · ' + name;
        stage.innerHTML = '<div class="canvas-holder"><canvas data-canvas></canvas></div>';
        draw();
      }

      async function draw() {
        if (!pdf) return;
        const p = await pdf.getPage(page);
        const viewport = p.getViewport({ scale });
        const canvas = stage.querySelector('[data-canvas]');
        if (!canvas) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = Math.floor(viewport.width) + 'px';
        canvas.style.height = Math.floor(viewport.height) + 'px';
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, viewport.width, viewport.height);
        if (renderTask && renderTask.cancel) { try { renderTask.cancel(); } catch (e) {} }
        renderTask = p.render({ canvasContext: ctx, viewport });
        try { await renderTask.promise; } catch (e) { if (e && e.name !== 'RenderingCancelledException') console.error(e); }
        zoomEl.textContent = Math.round(scale * 100) + '%';
        goto.value = page;
      }

      function go(n) {
        if (!pdf) return;
        page = Math.max(1, Math.min(pdf.numPages, n));
        draw();
      }

      root.querySelector('[data-prev]').onclick = () => go(page - 1);
      root.querySelector('[data-next]').onclick = () => go(page + 1);
      root.querySelector('[data-zoom-in]').onclick = () => { scale = Math.min(3, scale + 0.2); draw(); };
      root.querySelector('[data-zoom-out]').onclick = () => { scale = Math.max(0.4, scale - 0.2); draw(); };
      root.querySelector('[data-new]').onclick = () => { showDrop(); countEl.textContent = 'No document'; };
      goto.onchange = () => go(Number(goto.value) || 1);

      showDrop();
      if (JK.state.pendingFile && /pdf$/i.test(JK.state.pendingFile.type)) {
        const f = JK.state.pendingFile; JK.state.pendingFile = null;
        name = f.name;
        readBuffer(f).then((buf) => { bytes = buf; open(); });
      }
      return () => { if (pdf) { try { pdf.destroy(); } catch (e) {} } UI.cleanupPaste(stage); };
    }
  });

  /* ------------------------------ ZIP Extractor ------------------------------ */
  register({
    id: 'zip-extract', cat: 'files', name: 'ZIP Extractor',
    desc: 'Open a ZIP archive, see what is inside and pull out the files you want.',
    tags: ['zip', 'archive', 'extract', 'unzip', 'files'], featured: true,
    render(root) {
      let zip = null, entries = [], zipName = 'archive';
      UI.shell(root,
        '<div class="pane">' +
          '<div class="pane-head"><span>Archive contents</span><div class="grow"><button class="btn btn-sm" data-new>New file</button></div></div>' +
          '<div class="pane-body"><div data-stage style="padding:14px"></div></div>' +
          '<div class="pane-foot"><span data-stat class="hint">Waiting for an archive</span><span class="grow"></span><button class="btn btn-sm btn-primary" data-all disabled>Extract all</button></div>' +
        '</div>',
        section('About', '<p class="hint">The archive is unpacked with JSZip in this tab. Files never leave the device.</p>')
      );
      const stage = root.querySelector('[data-stage]');
      const stat = root.querySelector('[data-stat]');
      const allBtn = root.querySelector('[data-all]');

      function showDrop() {
        UI.dropzone(stage, {
          accept: '.zip,application/zip', icon: 'folder', title: 'Drop a ZIP file',
          sub: 'ZIP and most deflate archives',
          async onFiles(files) {
            const f = files[0];
            if (!f) return;
            try {
              zip = await JSZip.loadAsync(await f.arrayBuffer());
            } catch (e) {
              return toast('Could not read that archive');
            }
            zipName = baseName(f.name);
            entries = Object.values(zip.files).filter((e) => !e.dir);
            if (!entries.length) { stage.innerHTML = UI.notice('This archive is empty.', 'err'); return; }
            stage.innerHTML = '<div class="card" style="padding:0;overflow:hidden">' +
              entries.map((e, i) => '<div class="stat-row" style="padding:9px 12px;border-bottom:1px solid var(--line-soft)">' +
                '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(e.name) + '</span>' +
                '<b style="display:flex;align-items:center;gap:10px;flex:0 0 auto">' +
                  (e._data && e._data.uncompressedSize ? fmtBytes(e._data.uncompressedSize) : '') +
                  '<button class="btn btn-sm" data-get="' + i + '">Save</button>' +
                '</b></div>').join('') + '</div>';
            stage.querySelectorAll('[data-get]').forEach((btn) => {
              btn.onclick = () => save(entries[Number(btn.dataset.get)]);
            });
            stat.textContent = entries.length + ' file' + (entries.length === 1 ? '' : 's') + ' in ' + f.name;
            allBtn.disabled = false;
          }
        });
      }

      async function save(entry) {
        const blob = await entry.async('blob');
        download(blob, entry.name.split('/').pop() || 'file');
      }

      allBtn.onclick = async () => {
        for (const e of entries) { await save(e); await new Promise((r) => setTimeout(r, 250)); }
      };
      root.querySelector('[data-new]').onclick = () => { showDrop(); stat.textContent = 'Waiting for an archive'; allBtn.disabled = true; };

      showDrop();
      return () => UI.cleanupPaste(stage);
    }
  });

  /* ------------------------------ Text Redactor ------------------------------ */
  register({
    id: 'text-redactor', cat: 'security', name: 'Text Redactor',
    desc: 'Black out emails, phone numbers, card numbers and links before you share text.',
    tags: ['redact', 'privacy', 'mask', 'hide', 'share', 'security'], featured: true,
    render(root) {
      return UI.textTool(root, {
        inLabel: 'Original text',
        outLabel: 'Redacted',
        placeholder: 'Paste the text you want to share safely…',
        sample: 'Hi team, reach me on ada@example.com or +1 415 555 0132.\nCard on file: 4111 1111 1111 1111 — expiry 04/28.\nDocs: https://internal.example.com/plan?token=abc123',
        filename: 'redacted.txt',
        side: UI.section('Patterns',
          UI.checkRow('Emails', 'data-email checked') +
          UI.checkRow('Phone numbers', 'data-phone checked') +
          UI.checkRow('Card numbers', 'data-card checked') +
          UI.checkRow('Links', 'data-url') +
          UI.field('Replace with', '<select class="select" data-mask><option value="block">██████</option><option value="label">[REDACTED]</option><option value="star">******</option></select>')) +
          UI.section('About', '<p class="hint">Redaction happens in this tab. Nothing is sent anywhere — including the text itself.</p>'),
        read: (r) => ({
          email: r.querySelector('[data-email]').checked,
          phone: r.querySelector('[data-phone]').checked,
          card: r.querySelector('[data-card]').checked,
          url: r.querySelector('[data-url]').checked,
          mask: r.querySelector('[data-mask]').value
        }),
        run(text, s) {
          const masks = { block: '██████', label: '[REDACTED]', star: '******' };
          const mask = masks[s.mask] || masks.block;
          let out = text;
          let count = 0;
          const sub = (re, label) => {
            out = out.replace(re, () => { count++; return s.mask === 'label' ? '[' + label + ']' : mask; });
          };
          if (s.email) sub(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, 'EMAIL');
          if (s.card) sub(/\b(?:\d[ -]?){13,19}\b/g, 'CARD');
          if (s.phone) sub(/(?:\+?\d[\d\s().-]{7,}\d)/g, 'PHONE');
          if (s.url) sub(/https?:\/\/[^\s)]+/g, 'LINK');
          return { value: out, msg: count ? count + ' item' + (count === 1 ? '' : 's') + ' redacted' : 'Nothing matched — the text is unchanged' };
        }
      });
    }
  });
})();
