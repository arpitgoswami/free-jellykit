/* Popular tools from the original Jellykit set, rebuilt to run locally */
(function () {
  const { register, esc, toast, copyText, download, fmtBytes, loadImage, canvasBlob, icon } = JK;
  const { section, field, checkRow, stats, notice, dropzone, shell } = UI;

  /* ------------------------------------------------------------------ */
  /* lazy pdf.js loader (rendering + thumbnails)                        */
  /* ------------------------------------------------------------------ */
  let pdfjsPromise = null;
  function getPdfjs() {
    if (!pdfjsPromise) {
      pdfjsPromise = import(new URL('assets/vendor/pdf.min.mjs', document.baseURI).href).then((m) => {
        m.GlobalWorkerOptions.workerSrc = new URL('assets/vendor/pdf.worker.min.mjs', document.baseURI).href;
        return m;
      });
    }
    return pdfjsPromise;
  }
  async function openPdfJs(bytes) {
    const pdfjs = await getPdfjs();
    return pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)), isEvalSupported: false }).promise;
  }
  function bytesOf(file) { return JK.readBuffer(file); }

  /* ================================================================== */
  /* 1. Photo Editor                                                    */
  /* ================================================================== */
  const PRESETS = {
    none: { name: 'Original' }, vivid: { name: 'Vivid', b: 102, c: 114, s: 138 }, warm: { name: 'Warm', b: 104, c: 104, s: 110, w: 26 },
    cool: { name: 'Cool', b: 102, s: 104, w: -24 }, mono: { name: 'Mono', s: 0, c: 112 }, sepia: { name: 'Sepia', sep: 1, s: 82 },
    fade: { name: 'Fade', b: 107, c: 86, s: 74 }
  };

  register({
    id: 'photo-editor', cat: 'images', name: 'Photo Editor', desc: 'Adjust light and colour, apply looks, crop and rotate, then save.', tags: ['photo', 'editor', 'crop', 'filter', 'brightness', 'contrast', 'saturation', 'rotate', 'edit'], featured: true,
    render(root) {
      const st = { b: 100, c: 100, s: 100, sep: 0, w: 0, rotate: 0, flipH: false, flipV: false, aspect: 'free', zoom: 100, ox: 0.5, oy: 0.5, format: 'image/jpeg', quality: 0.9, preset: 'none' };
      let img = null, file = null, outBlob = null, outUrl = null, srcUrl = null;

      const slider = (key, label, min, max, val, unit) =>
        '<div class="field"><label>' + label + ' <b data-lbl="' + key + '" style="font-family:var(--font-mono)">' + val + (unit || '') + '</b></label>' +
        '<input type="range" data-adj="' + key + '" min="' + min + '" max="' + max + '" value="' + val + '" step="1"></div>';

      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Editor</span><div class="grow"><button class="btn btn-sm" data-reset>New photo</button></div></div>' +
        '<div class="pane-body" style="padding:14px" data-body></div>' +
        '<div class="pane-foot"><span class="hint" data-stat>Drop a photo to start</span><span class="grow"></span><button class="btn btn-sm btn-primary" data-dl disabled>Download</button></div></div>',
        section('Adjust', slider('b', 'Brightness', 20, 200, 100, '%') + slider('c', 'Contrast', 20, 200, 100, '%') + slider('s', 'Saturation', 0, 250, 100, '%') + slider('w', 'Warmth', -100, 100, 0, '')) +
        section('Look', '<div class="badge-grid" data-presets>' + Object.keys(PRESETS).map((k) => '<button class="chip ' + (k === 'none' ? 'on' : '') + '" data-preset="' + k + '">' + PRESETS[k].name + '</button>').join('') + '</div>') +
        section('Crop & orientation',
          '<div class="badge-grid" data-aspects>' + [['free', 'Free'], ['1', '1:1'], ['1.7778', '16:9'], ['0.5625', '9:16'], ['0.8', '4:5'], ['1.5', '3:2']].map((a, i) => '<button class="chip ' + (i === 0 ? 'on' : '') + '" data-aspect="' + a[0] + '">' + a[1] + '</button>').join('') + '</div>' +
          slider('zoom', 'Crop zoom', 100, 300, 100, '%') + slider('ox', 'Crop X', 0, 100, 50, '%') + slider('oy', 'Crop Y', 0, 100, 50, '%') +
          '<div class="field-row mt-12"><button class="btn btn-sm" data-rot="-90">' + icon('rotate', 14) + ' Left</button><button class="btn btn-sm" data-rot="90">Right ' + icon('rotate', 14) + '</button></div>' +
          '<div class="field-row mt-8"><button class="btn btn-sm" data-flip="h">Flip H</button><button class="btn btn-sm" data-flip="v">Flip V</button></div>') +
        section('Export',
          field('Format', '<select class="select" data-format><option value="image/jpeg">JPEG</option><option value="image/png">PNG</option><option value="image/webp">WebP</option></select>') +
          field('Quality', '<input class="input" data-quality type="range" min="40" max="100" value="90">')) +
        section('Privacy', '<p class="hint">The photo is decoded, adjusted and re-encoded inside this tab. It is never uploaded.</p>')
      );

      const body = root.querySelector('[data-body]');
      const stat = root.querySelector('[data-stat]');
      const dl = root.querySelector('[data-dl]');

      function showDrop() {
        body.innerHTML = '';
        dropzone(body, {
          accept: 'image/*', paste: true, icon: 'image', title: 'Drop a photo here',
          sub: 'JPG, PNG, WebP or GIF · edits happen on this device',
          onFiles(fs) {
            const f = fs[0];
            if (!f || !f.type.startsWith('image/')) return toast('That is not an image file');
            load(f);
          }
        });
      }

      async function load(f) {
        file = f;
        JK.state.pendingFile = null;
        if (srcUrl) URL.revokeObjectURL(srcUrl);
        srcUrl = URL.createObjectURL(f);
        try { img = await loadImage(srcUrl); } catch (e) { toast('Could not read that photo'); return; }
        body.innerHTML = '<div class="preview-label">Preview</div><div class="preview-box" style="background:var(--surface-2)"><canvas data-canvas style="max-width:100%;height:auto;display:block"></canvas></div>';
        apply();
      }

      function filters() {
        return 'brightness(' + st.b + '%) contrast(' + st.c + '%) saturate(' + st.s + '%)' + (st.sep ? ' sepia(' + st.sep + ')' : '');
      }

      function build() {
        if (!img) return null;
        const W = img.naturalWidth, H = img.naturalHeight;
        let cw = W, ch = H;
        if (st.aspect !== 'free') {
          const a = parseFloat(st.aspect);
          if (W / H > a) { cw = Math.round(H * a); ch = H; } else { cw = W; ch = Math.round(W / a); }
        }
        const z = st.zoom / 100;
        cw = Math.max(1, Math.round(cw / z)); ch = Math.max(1, Math.round(ch / z));
        const sx = Math.round((W - cw) * st.ox), sy = Math.round((H - ch) * st.oy);
        const turned = Math.abs(st.rotate) % 180 !== 0;
        const canvas = document.createElement('canvas');
        canvas.width = turned ? ch : cw;
        canvas.height = turned ? cw : ch;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((st.rotate * Math.PI) / 180);
        ctx.scale(st.flipH ? -1 : 1, st.flipV ? -1 : 1);
        ctx.filter = filters();
        ctx.drawImage(img, sx, sy, cw, ch, -cw / 2, -ch / 2, cw, ch);
        ctx.restore();
        if (st.w) {
          ctx.save();
          ctx.globalCompositeOperation = 'soft-light';
          const a = Math.min(1, Math.abs(st.w) / 100 + 0.15);
          ctx.fillStyle = st.w > 0 ? 'rgba(255,138,46,' + a + ')' : 'rgba(56,132,255,' + a + ')';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.restore();
        }
        return canvas;
      }

      const apply = JK.debounce(async () => { refresh(); }, 60);

      async function refresh() {
        const canvas = build();
        if (!canvas) return;
        const shown = body.querySelector('[data-canvas]');
        if (shown) {
          shown.width = canvas.width; shown.height = canvas.height;
          shown.getContext('2d').drawImage(canvas, 0, 0);
        }
        const type = st.format;
        const q = type === 'image/png' ? undefined : Number(st.quality) / 100;
        outBlob = await canvasBlob(canvas, type, q);
        if (!outBlob) { toast('This browser cannot encode ' + type.split('/')[1]); return; }
        if (outUrl) URL.revokeObjectURL(outUrl);
        outUrl = URL.createObjectURL(outBlob);
        const ext = type === 'image/jpeg' ? 'jpg' : type === 'image/png' ? 'png' : 'webp';
        const saved = file.size ? Math.round((1 - outBlob.size / file.size) * 100) : 0;
        stat.textContent = canvas.width + ' × ' + canvas.height + ' · ' + fmtBytes(outBlob.size) + (saved > 0 ? ' · ' + saved + '% smaller' : '');
        dl.disabled = false;
        dl.dataset.ext = ext;
      }

      function syncSliders() {
        root.querySelectorAll('[data-adj]').forEach((el) => {
          const k = el.dataset.adj;
          el.value = k === 'zoom' ? st.zoom : k === 'ox' ? st.ox * 100 : k === 'oy' ? st.oy * 100 : st[k];
          const lbl = root.querySelector('[data-lbl="' + k + '"]');
          if (lbl) lbl.textContent = el.value + (k === 'w' ? '' : '%');
        });
      }

      root.addEventListener('input', (e) => {
        const k = e.target.dataset && e.target.dataset.adj;
        if (k) {
          const v = Number(e.target.value);
          if (k === 'ox') st.ox = v / 100;
          else if (k === 'oy') st.oy = v / 100;
          else if (k === 'zoom') st.zoom = v;
          else st[k] = v;
          const lbl = root.querySelector('[data-lbl="' + k + '"]');
          if (lbl) lbl.textContent = v + (k === 'w' ? '' : '%');
          apply();
          return;
        }
        if (e.target.matches('[data-quality]')) { st.quality = Number(e.target.value); apply(); }
      });
      root.addEventListener('change', (e) => {
        if (e.target.matches('[data-format]')) { st.format = e.target.value; refresh(); }
      });
      root.querySelectorAll('[data-preset]').forEach((b) => b.onclick = () => {
        st.preset = b.dataset.preset;
        const p = PRESETS[st.preset];
        st.b = p.b || 100; st.c = p.c || 100; st.s = p.s == null ? 100 : p.s; st.w = p.w || 0; st.sep = p.sep || 0;
        root.querySelectorAll('[data-preset]').forEach((x) => x.classList.toggle('on', x === b));
        syncSliders(); refresh();
      });
      root.querySelectorAll('[data-aspect]').forEach((b) => b.onclick = () => {
        st.aspect = b.dataset.aspect;
        root.querySelectorAll('[data-aspect]').forEach((x) => x.classList.toggle('on', x === b));
        refresh();
      });
      root.querySelectorAll('[data-rot]').forEach((b) => b.onclick = () => { st.rotate = (st.rotate + Number(b.dataset.rot) + 360) % 360; refresh(); });
      root.querySelectorAll('[data-flip]').forEach((b) => b.onclick = () => {
        if (b.dataset.flip === 'h') st.flipH = !st.flipH; else st.flipV = !st.flipV;
        b.classList.toggle('on'); refresh();
      });
      root.querySelector('[data-reset]').onclick = () => {
        Object.assign(st, { b: 100, c: 100, s: 100, sep: 0, w: 0, rotate: 0, flipH: false, flipV: false, aspect: 'free', zoom: 100, ox: 0.5, oy: 0.5, preset: 'none' });
        root.querySelectorAll('[data-preset]').forEach((x) => x.classList.toggle('on', x.dataset.preset === 'none'));
        root.querySelectorAll('[data-aspect]').forEach((x) => x.classList.toggle('on', x.dataset.aspect === 'free'));
        root.querySelectorAll('[data-flip]').forEach((x) => x.classList.remove('on'));
        syncSliders(); img = null; showDrop(); stat.textContent = 'Drop a photo to start'; dl.disabled = true;
      };
      dl.onclick = () => {
        if (!outBlob) return toast('Nothing to download yet');
        const base = (file && file.name ? file.name.replace(/\.[^.]+$/, '') : 'photo') + '-edited.' + (dl.dataset.ext || 'jpg');
        download(outBlob, base);
      };

      showDrop();
      if (JK.state.pendingFile && JK.state.pendingFile.type.startsWith('image/')) load(JK.state.pendingFile);
      return () => { if (outUrl) URL.revokeObjectURL(outUrl); if (srcUrl) URL.revokeObjectURL(srcUrl); };
    }
  });

  /* ================================================================== */
  /* 2. PDF Page Editor                                                 */
  /* ================================================================== */
  register({
    id: 'pdf-page-editor', cat: 'pdf', name: 'PDF Page Editor', desc: 'Reorder, rotate, duplicate, delete and extract pages, then save.', tags: ['pdf', 'pages', 'reorder', 'rotate', 'delete', 'extract', 'organize', 'editor'], featured: true,
    render(root) {
      let bytes = null, srcDoc = null, pages = [], thumbs = {}, selected = new Set(), name = 'document.pdf', scale = 0.34;

      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Pages</span><div class="grow"><button class="btn btn-sm" data-reset>New PDF</button></div></div>' +
        '<div class="pane-body" style="padding:14px" data-body></div>' +
        '<div class="pane-foot"><span class="hint" data-stat>Drop a PDF to organise it</span><span class="grow"></span><button class="btn btn-sm" data-extract disabled>Extract</button><button class="btn btn-sm btn-primary" data-save disabled>Save PDF</button></div></div>',
        section('How it works', '<p class="hint">Pages are rebuilt in the order shown. Use ↺ ↻ to rotate, ⧉ to duplicate and ✕ to remove. Tick pages to extract just those, or click a page to tick it.</p>') +
        section('Privacy', '<p class="hint">Parsed and written by pdf-lib in this tab. The file never leaves your device.</p>')
      );
      const body = root.querySelector('[data-body]');
      const stat = root.querySelector('[data-stat]');
      const saveBtn = root.querySelector('[data-save]');
      const extractBtn = root.querySelector('[data-extract]');

      function showDrop() {
        body.innerHTML = '';
        dropzone(body, {
          accept: 'application/pdf,.pdf', icon: 'file-pdf', title: 'Drop a PDF here',
          sub: 'Any size this browser can hold · nothing is uploaded',
          onFiles(fs) { load(fs[0]); }
        });
      }

      async function load(f) {
        if (!f) return;
        name = f.name || 'document.pdf';
        stat.textContent = 'Reading pages…';
        try {
          bytes = await bytesOf(f);
          srcDoc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
          const n = srcDoc.getPageCount();
          pages = Array.from({ length: n }, (_, i) => ({ i, rot: 0 }));
          selected.clear();
          thumbs = {};
          stat.textContent = n + ' page' + (n === 1 ? '' : 's') + ' · ' + fmtBytes(f.size);
          renderGrid();
        } catch (e) {
          console.error(e);
          stat.textContent = 'Could not read that PDF';
          body.innerHTML = notice('This PDF could not be opened. It may be password protected, which browsers cannot decrypt without the password.', 'err');
        }
      }

      async function thumbFor(entry) {
        const key = entry.i + ':' + entry.rot;
        if (thumbs[key]) return thumbs[key];
        const pdf = await openPdfJs(bytes);
        const page = await pdf.getPage(entry.i + 1);
        const base = page.getViewport({ scale: 1 });
        const rotation = ((base.rotation || 0) + entry.rot) % 360;
        const probe = page.getViewport({ scale: 1, rotation });
        const viewport = page.getViewport({ scale: 480 / Math.max(probe.width, probe.height), rotation });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        const url = canvas.toDataURL('image/jpeg', 0.72);
        thumbs[key] = url;
        pdf.destroy();
        return url;
      }

      async function renderGrid() {
        body.innerHTML = '<div data-grid style="display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:10px"></div>';
        const grid = body.querySelector('[data-grid]');
        saveBtn.disabled = false;
        extractBtn.disabled = false;
        updateStat();
        for (let k = 0; k < pages.length; k++) {
          const entry = pages[k];
          const card = document.createElement('div');
          card.className = 'page-card';
          card.style.cssText = 'border:1px solid ' + (selected.has(k) ? 'var(--ink)' : 'var(--line-mid)') + ';border-radius:10px;padding:6px;background:var(--surface-2)';
          card.innerHTML =
            '<div data-thumb style="aspect-ratio:3/4;display:grid;place-items:center;overflow:hidden;border-radius:6px;background:#fff">' +
            '<span class="hint">…</span></div>' +
            '<div class="row" style="justify-content:space-between;align-items:center;margin-top:6px;gap:2px">' +
            '<span class="hint" style="font-family:var(--font-mono)">' + (k + 1) + '</span>' +
            '<span class="row" style="gap:0">' +
            '<button class="btn btn-sm btn-ghost" data-act="left" title="Move left">←</button>' +
            '<button class="btn btn-sm btn-ghost" data-act="rotl" title="Rotate left">↺</button>' +
            '<button class="btn btn-sm btn-ghost" data-act="rotr" title="Rotate right">↻</button>' +
            '<button class="btn btn-sm btn-ghost" data-act="dup" title="Duplicate">⧉</button>' +
            '<button class="btn btn-sm btn-danger-ghost" data-act="del" title="Delete">✕</button>' +
            '</span></div>';
          grid.appendChild(card);
          thumbFor(entry).then((url) => { const t = card.querySelector('[data-thumb]'); if (t) t.innerHTML = '<img src="' + url + '" alt="Page ' + (k + 1) + '" style="max-width:100%;max-height:100%">'; });
          card.onclick = (e) => {
            if (e.target.closest('button')) return;
            if (selected.has(k)) selected.delete(k); else selected.add(k);
            card.style.borderColor = selected.has(k) ? 'var(--ink)' : 'var(--line-mid)';
            updateStat();
          };
          card.querySelectorAll('[data-act]').forEach((b) => b.onclick = () => {
            const act = b.dataset.act;
            if (act === 'left') { if (k === 0) return; [pages[k - 1], pages[k]] = [pages[k], pages[k - 1]]; }
            else if (act === 'rotr') { pages[k].rot = (pages[k].rot + 90) % 360; }
            else if (act === 'rotl') { pages[k].rot = (pages[k].rot + 270) % 360; }
            else if (act === 'dup') { pages.splice(k + 1, 0, { i: entry.i, rot: entry.rot }); }
            else if (act === 'del') {
              if (pages.length === 1) return toast('Keep at least one page');
              pages.splice(k, 1); selected.clear();
            }
            renderGrid();
          });
        }
      }
      function updateStat() {
        stat.textContent = pages.length + ' page' + (pages.length === 1 ? '' : 's') + (selected.size ? ' · ' + selected.size + ' selected' : '');
      }

      async function writePages(list, suffix) {
        const out = await PDFLib.PDFDocument.create();
        const copies = await out.copyPages(srcDoc, list.map((p) => p.i));
        copies.forEach((pg, k) => {
          const base = pg.getRotation().angle || 0;
          pg.setRotation(PDFLib.degrees((base + (list[k].rot || 0)) % 360));
          out.addPage(pg);
        });
        const data = await out.save();
        return new Blob([data], { type: 'application/pdf' });
      }

      saveBtn.onclick = async () => {
        if (!srcDoc) return;
        saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
        try {
          const blob = await writePages(pages);
          download(blob, (name || 'document').replace(/\.pdf$/i, '') + '-edited.pdf');
          toast('Saved ' + pages.length + ' pages');
          stat.textContent = 'Saved · ' + fmtBytes(blob.size);
        } catch (e) { console.error(e); toast('Could not save that PDF'); }
        saveBtn.disabled = false; saveBtn.textContent = 'Save PDF';
      };
      extractBtn.onclick = async () => {
        if (!srcDoc || !selected.size) return toast('Tick the pages you want first');
        const list = [...selected].sort((a, b) => a - b).map((k) => pages[k]);
        extractBtn.disabled = true;
        try {
          const blob = await writePages(list);
          download(blob, (name || 'document').replace(/\.pdf$/i, '') + '-pages.pdf');
          toast('Extracted ' + list.length + ' pages');
        } catch (e) { console.error(e); toast('Could not extract those pages'); }
        extractBtn.disabled = false;
      };
      root.querySelector('[data-reset]').onclick = () => {
        bytes = null; srcDoc = null; pages = []; selected.clear(); thumbs = {};
        saveBtn.disabled = true; extractBtn.disabled = true;
        stat.textContent = 'Drop a PDF to organise it';
        showDrop();
      };

      showDrop();
      if (JK.state.pendingFile && (JK.state.pendingFile.type === 'application/pdf' || /\.pdf$/i.test(JK.state.pendingFile.name))) load(JK.state.pendingFile);
    }
  });

  /* ================================================================== */
  /* 3. Compress PDF                                                    */
  /* ================================================================== */
  register({
    id: 'pdf-compress', cat: 'pdf', name: 'Compress PDF', desc: 'Shrink image-heavy PDFs by rebuilding the pages at a smaller size.', tags: ['pdf', 'compress', 'shrink', 'reduce', 'size', 'optimize'], featured: true,
    render(root) {
      let file = null, blobUrl = null, outBlob = null, pageCount = 0;
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Compress</span><div class="grow"><button class="btn btn-sm" data-reset>New PDF</button></div></div>' +
        '<div class="pane-body" style="padding:14px" data-body></div>' +
        '<div class="pane-foot"><span class="hint" data-stat>Drop a PDF to shrink it</span><span class="grow"></span><button class="btn btn-sm btn-primary" data-dl disabled>Download</button></div></div>',
        section('Quality',
          '<div class="badge-grid" data-q>' +
          '<button class="chip" data-q="low">Smallest file</button>' +
          '<button class="chip on" data-q="balanced">Balanced</button>' +
          '<button class="chip" data-q="high">Best quality</button></div>' +
          '<div class="mt-12">' + checkRow('Convert to greyscale', 'data-grey') + '</div>') +
        section('Good to know', '<p class="hint">Pages are re-rendered as images at the size you pick, which is what makes scanned and image-heavy PDFs much smaller. Text stops being selectable, so keep the original if you need searchable text.</p>') +
        section('Privacy', '<p class="hint">Rendering happens with pdf.js and the new file is written with pdf-lib, all inside this tab.</p>')
      );
      const body = root.querySelector('[data-body]');
      const stat = root.querySelector('[data-stat]');
      const dl = root.querySelector('[data-dl]');
      let quality = 'balanced';

      function showDrop() {
        outBlob = null; dl.disabled = true; pageCount = 0;
        body.innerHTML = '';
        dropzone(body, {
          accept: 'application/pdf,.pdf', icon: 'file-pdf', title: 'Drop a PDF here',
          sub: 'Compression happens on this device · nothing is uploaded',
          onFiles(fs) { load(fs[0]); }
        });
      }

      async function load(f) {
        if (!f) return;
        file = f; outBlob = null; dl.disabled = true;
        body.innerHTML = '<div class="hint">Reading ' + esc(f.name) + '…</div>';
        stat.textContent = 'Reading…';
        try { await run(); } catch (e) { console.error(e); stat.textContent = 'Could not read that PDF'; body.innerHTML = notice('This PDF could not be opened. Password-protected files cannot be decrypted in the browser.', 'err'); }
      }

      async function run() {
        if (!file) return;
        if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }
        const bytes = await bytesOf(file);
        const pdf = await openPdfJs(bytes);
        pageCount = pdf.numPages;
        const gr = root.querySelector('[data-grey]').checked;
        const map = { low: { scale: 0.9, q: 0.45 }, balanced: { scale: 1.35, q: 0.68 }, high: { scale: 1.9, q: 0.86 } }[quality];
        const out = await PDFLib.PDFDocument.create();
        stat.textContent = 'Compressing ' + pageCount + ' pages…';
        for (let n = 1; n <= pageCount; n++) {
          const page = await pdf.getPage(n);
          const unit = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: map.scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(vp.width));
          canvas.height = Math.max(1, Math.round(vp.height));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          if (gr) {
            const d = ctx.getImageData(0, 0, canvas.width, canvas.height);
            for (let i = 0; i < d.data.length; i += 4) {
              const g = 0.299 * d.data[i] + 0.587 * d.data[i + 1] + 0.114 * d.data[i + 2];
              d.data[i] = d.data[i + 1] = d.data[i + 2] = g;
            }
            ctx.putImageData(d, 0, 0);
          }
          const jpgBlob = await canvasBlob(canvas, 'image/jpeg', map.q);
          const jpg = await out.embedJpg(await jpgBlob.arrayBuffer());
          const p = out.addPage([unit.width, unit.height]);
          p.drawImage(jpg, { x: 0, y: 0, width: unit.width, height: unit.height });
          body.innerHTML = '<div class="hint">Page ' + n + ' of ' + pageCount + '…</div>' +
            '<div style="height:8px;border-radius:99px;background:var(--line-soft);overflow:hidden;margin-top:10px"><div style="height:100%;width:' + Math.round((n / pageCount) * 100) + '%;background:var(--ink)"></div></div>';
          stat.textContent = 'Page ' + n + ' of ' + pageCount;
          await new Promise((r) => setTimeout(r, 0));
        }
        pdf.destroy();
        const data = await out.save({ useObjectStreams: true });
        outBlob = new Blob([data], { type: 'application/pdf' });
        const saved = Math.round((1 - outBlob.size / file.size) * 100);
        blobUrl = URL.createObjectURL(outBlob);
        body.innerHTML =
          '<div class="row" style="gap:16px;flex-wrap:wrap;align-items:flex-start;margin-bottom:12px">' +
          '<div class="preview-box" style="width:150px;background:var(--surface-2)"><iframe src="' + blobUrl + '#toolbar=0&navpanes=0" style="width:100%;height:200px;border:0" title="Compressed preview"></iframe></div>' +
          '<div style="min-width:200px;flex:1">' +
          stats([['Before', fmtBytes(file.size)], ['After', fmtBytes(outBlob.size)], ['Pages', pageCount], ['Saved', saved > 0 ? saved + '%' : 'none — already optimised']]) +
          '<button class="btn btn-sm mt-12" data-open>Open preview</button></div></div>' +
          (saved > 0 ? '' : notice('This PDF is already small, so re-encoding did not help. The original is the better copy.', ''));
        body.querySelector('[data-open]').onclick = () => window.open(blobUrl, '_blank');
        stat.textContent = saved > 0 ? 'Saved ' + saved + '% (' + fmtBytes(file.size - outBlob.size) + ')' : 'No savings — the original is already optimised';
        dl.disabled = saved <= 0;
        dl.textContent = saved > 0 ? 'Download' : 'Already optimised';
      }

      root.querySelectorAll('[data-q]').forEach((b) => b.onclick = () => {
        quality = b.dataset.q;
        root.querySelectorAll('[data-q]').forEach((x) => x.classList.toggle('on', x === b));
        if (file) run().catch((e) => { console.error(e); toast('Compression failed'); });
      });
      root.querySelector('[data-grey]').onchange = () => { if (file) run().catch(() => toast('Compression failed')); };
      root.querySelector('[data-reset]').onclick = () => { file = null; stat.textContent = 'Drop a PDF to shrink it'; showDrop(); };
      dl.onclick = () => {
        if (!outBlob) return toast('Nothing to download yet');
        download(outBlob, (file && file.name ? file.name : 'document.pdf').replace(/\.pdf$/i, '') + '-compressed.pdf');
      };
      showDrop();
      if (JK.state.pendingFile && (JK.state.pendingFile.type === 'application/pdf' || /\.pdf$/i.test(JK.state.pendingFile.name))) load(JK.state.pendingFile);
      return () => { if (blobUrl) URL.revokeObjectURL(blobUrl); };
    }
  });

  /* ================================================================== */
  /* 4. CSV Studio                                                      */
  /* ================================================================== */
  function parseCSV(text, delim) {
    const d = delim || ',';
    const rows = [];
    let row = [], field = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else quoted = false;
        } else field += c;
      } else if (c === '"') quoted = true;
      else if (c === d) { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (c !== '\r') field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter((r) => r.some((v) => v.trim() !== ''));
  }
  function toCSV(rows) {
    return rows.map((r) => r.map((v) => {
      const s = String(v == null ? '' : v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(',')).join('\n');
  }

  register({
    id: 'csv-studio', cat: 'data', name: 'CSV Studio', desc: 'Open a CSV, sort, filter, clean duplicates and export the result.', tags: ['csv', 'table', 'sort', 'filter', 'dedupe', 'clean', 'spreadsheet', 'studio'], featured: true,
    render(root) {
      let headers = [], rows = [], hidden = new Set(), query = '', sortCol = -1, sortAsc = true, dedupe = false, fileName = 'data.csv';

      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span data-name>CSV</span><div class="grow"><button class="btn btn-sm" data-reset>New file</button></div></div>' +
        '<div class="pane-body" style="padding:14px" data-body></div>' +
        '<div class="pane-foot"><span class="hint" data-stat>Open a CSV to start</span></div></div>',
        section('Tools', '<div data-controls class="hint">Load a CSV first.</div>') +
        section('Columns', '<div class="badge-grid" data-cols><span class="hint">—</span></div>') +
        section('Export', '<div data-export class="hint">—</div>') +
        section('Privacy', '<p class="hint">Rows are parsed and kept in this tab only.</p>')
      );
      const body = root.querySelector('[data-body]');
      const stat = root.querySelector('[data-stat]');
      const controls = root.querySelector('[data-controls]');
      const colsEl = root.querySelector('[data-cols]');
      const exportEl = root.querySelector('[data-export]');
      const nameEl = root.querySelector('[data-name]');

      function showDrop() {
        body.innerHTML = '';
        dropzone(body, {
          accept: '.csv,text/csv,text/plain', icon: 'database', title: 'Drop a CSV here',
          sub: 'or paste rows below · commas, semicolons and tabs are detected',
          onFiles(fs) { readFile(fs[0]); }
        });
        const ta = document.createElement('textarea');
        ta.className = 'editor mt-12'; ta.placeholder = '…or paste CSV text here'; ta.style.minHeight = '120px';
        body.appendChild(ta);
        ta.oninput = JK.debounce(() => { if (ta.value.trim()) loadText(ta.value, 'pasted.csv'); }, 350);
      }

      async function readFile(f) {
        if (!f) return;
        fileName = f.name || 'data.csv';
        loadText(await JK.readText(f), fileName);
      }

      function loadText(text, name) {
        const head = text.split('\n')[0] || '';
        const counts = { ',': (head.match(/,/g) || []).length, ';': (head.match(/;/g) || []).length, '\t': (head.match(/\t/g) || []).length };
        const delim = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
        const parsed = parseCSV(text, delim);
        if (!parsed.length) { toast('No rows found in that file'); return; }
        headers = parsed[0].map((h, i) => h.trim() || 'Column ' + (i + 1));
        rows = parsed.slice(1).map((r) => headers.map((_, i) => r[i] == null ? '' : r[i]));
        hidden = new Set();
        sortCol = -1; query = ''; dedupe = false;
        nameEl.textContent = name || 'CSV';
        buildControls();
        render();
      }

      function buildControls() {
        controls.innerHTML =
          '<div class="field"><label>Search rows</label><input class="input" data-search placeholder="Filter by any value…"></div>' +
          '<div class="field-row"><div class="field"><label>Sort by</label><select class="select" data-sort>' +
          '<option value="-1">Original order</option>' + headers.map((h, i) => '<option value="' + i + '">' + esc(h) + '</option>').join('') + '</select></div>' +
          '<div class="field"><label>Direction</label><select class="select" data-dir><option value="asc">A → Z</option><option value="desc">Z → A</option></select></div></div>' +
          '<div class="mt-8">' + checkRow('Remove duplicate rows', 'data-dedupe') + '</div>';
        controls.querySelector('[data-search]').oninput = (e) => { query = e.target.value.toLowerCase(); render(); };
        controls.querySelector('[data-sort]').onchange = (e) => { sortCol = Number(e.target.value); render(); };
        controls.querySelector('[data-dir]').onchange = (e) => { sortAsc = e.target.value === 'asc'; render(); };
        controls.querySelector('[data-dedupe]').onchange = (e) => { dedupe = e.target.checked; render(); };
        colsEl.innerHTML = headers.map((h, i) => '<button class="chip ' + (hidden.has(i) ? '' : 'on') + '" data-col="' + i + '">' + esc(h) + '</button>').join('');
        colsEl.querySelectorAll('[data-col]').forEach((b) => b.onclick = () => {
          const i = Number(b.dataset.col);
          if (hidden.has(i)) hidden.delete(i); else { if (headers.length - hidden.size <= 1) return toast('Keep at least one column'); hidden.add(i); }
          b.classList.toggle('on', !hidden.has(i));
          render();
        });
        exportEl.innerHTML = '<button class="btn btn-sm" data-csv>Download CSV</button> <button class="btn btn-sm" data-json>Download JSON</button>' +
          '<p class="hint mt-8">Copies only the rows and columns you can see.</p>';
        exportEl.querySelector('[data-csv]').onclick = () => download(toCSV([visibleHeaders()].concat(view())), (fileName || 'data').replace(/\.[^.]+$/, '') + '-clean.csv', 'text/csv;charset=utf-8');
        exportEl.querySelector('[data-json]').onclick = () => {
          const hs = visibleHeaders();
          const out = view().map((r) => { const o = {}; hs.forEach((h, k) => { o[h] = r[k]; }); return o; });
          download(JSON.stringify(out, null, 2), (fileName || 'data').replace(/\.[^.]+$/, '') + '.json', 'application/json');
        };
      }

      function visibleIdx() { return headers.map((_, i) => i).filter((i) => !hidden.has(i)); }
      function visibleHeaders() { return visibleIdx().map((i) => headers[i]); }

      function view() {
        let out = rows.slice();
        if (query) out = out.filter((r) => r.join(' ').toLowerCase().includes(query));
        if (dedupe) {
          const seen = new Set();
          out = out.filter((r) => { const k = r.join('\u0001'); if (seen.has(k)) return false; seen.add(k); return true; });
        }
        if (sortCol >= 0) {
          out.sort((a, b) => {
            const x = a[sortCol] || '', y = b[sortCol] || '';
            const nx = parseFloat(x), ny = parseFloat(y);
            const cmp = !isNaN(nx) && !isNaN(ny) && String(nx) === x.trim() && String(ny) === y.trim() ? nx - ny : x.localeCompare(y, undefined, { numeric: true });
            return sortAsc ? cmp : -cmp;
          });
        }
        return out.map((r) => visibleIdx().map((i) => r[i]));
      }

      function render() {
        const hs = visibleHeaders(), data = view();
        stat.textContent = data.length + ' of ' + rows.length + ' rows · ' + hs.length + ' of ' + headers.length + ' columns';
        if (!hs.length) { body.innerHTML = '<div class="hint">Pick at least one column.</div>'; return; }
        const head = '<tr>' + hs.map((h) => '<th style="text-align:left;padding:6px 8px;border-bottom:1px solid var(--line-mid);position:sticky;top:0;background:var(--surface);white-space:nowrap">' + esc(h) + '</th>').join('') + '</tr>';
        const shown = data.slice(0, 300);
        const bodyRows = shown.map((r, i) => '<tr style="background:' + (i % 2 ? 'var(--surface-2)' : 'transparent') + '">' +
          r.map((v) => '<td style="padding:5px 8px;border-bottom:1px solid var(--line-soft);max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(v) + '</td>').join('') + '</tr>').join('');
        body.innerHTML = '<div style="overflow:auto;max-height:62vh;border:1px solid var(--line-soft);border-radius:10px">' +
          '<table style="border-collapse:collapse;width:100%;font-size:12px;font-family:var(--font-mono)"><thead>' + head + '</thead><tbody>' + bodyRows + '</tbody></table></div>' +
          (data.length > 300 ? '<div class="hint mt-8">Showing the first 300 of ' + data.length + ' rows. Export gets everything.</div>' : '');
      }

      root.querySelector('[data-reset]').onclick = () => {
        headers = []; rows = []; hidden = new Set(); query = ''; sortCol = -1; dedupe = false;
        nameEl.textContent = 'CSV'; stat.textContent = 'Open a CSV to start';
        controls.innerHTML = '<span class="hint">Load a CSV first.</span>';
        colsEl.innerHTML = '<span class="hint">—</span>';
        exportEl.innerHTML = '<span class="hint">—</span>';
        showDrop();
      };

      showDrop();
      if (JK.state.pendingFile && /csv|text/i.test(JK.state.pendingFile.type + JK.state.pendingFile.name)) readFile(JK.state.pendingFile);
    }
  });

  /* ================================================================== */
  /* 5. Markdown Editor                                                 */
  /* ================================================================== */
  function mdToHtml(src) {
    const lines = src.replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let inCode = false, codeBuf = [], listType = null;
    const closeList = () => { if (listType) { out.push('</' + listType + '>'); listType = null; } };
    const inline = (s) => {
      let t = esc(s);
      t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
      t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img src="$2" alt="$1" style="max-width:100%">');
      t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
      t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      t = t.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
      t = t.replace(/~~([^~]+)~~/g, '<del>$1</del>');
      t = t.replace(/==([^=]+)==/g, '<mark>$1</mark>');
      return t;
    };
    for (let raw of lines) {
      if (/^```/.test(raw)) {
        if (inCode) { out.push('<pre><code>' + esc(codeBuf.join('\n')) + '</code></pre>'); codeBuf = []; inCode = false; }
        else { closeList(); inCode = true; }
        continue;
      }
      if (inCode) { codeBuf.push(raw); continue; }
      if (!raw.trim()) { closeList(); continue; }
      const h = raw.match(/^(#{1,6})\s+(.*)$/);
      if (h) { closeList(); out.push('<h' + h[1].length + '>' + inline(h[2]) + '</h' + h[1].length + '>'); continue; }
      if (/^\s*([-*_])\s*\1\s*\1[\s\S]*$/.test(raw)) { closeList(); out.push('<hr>'); continue; }
      if (/^\s*>\s?/.test(raw)) { closeList(); out.push('<blockquote>' + inline(raw.replace(/^\s*>\s?/, '')) + '</blockquote>'); continue; }
      const ul = raw.match(/^\s*[-*+]\s+(.*)$/);
      const ol = raw.match(/^\s*\d+[.)]\s+(.*)$/);
      if (ul || ol) {
        const want = ul ? 'ul' : 'ol';
        if (listType !== want) { closeList(); out.push('<' + want + '>'); listType = want; }
        out.push('<li>' + inline((ul || ol)[1]) + '</li>');
        continue;
      }
      closeList();
      out.push('<p>' + inline(raw) + '</p>');
    }
    if (inCode && codeBuf.length) out.push('<pre><code>' + esc(codeBuf.join('\n')) + '</code></pre>');
    closeList();
    return out.join('\n');
  }

  register({
    id: 'markdown-editor', cat: 'text', name: 'Markdown Editor', desc: 'Write Markdown with a live preview and export HTML or .md.', tags: ['markdown', 'md', 'editor', 'preview', 'html', 'readme', 'docs'], featured: true,
    render(root) {
      const sample = '# Project notes\n\nA quick **Markdown** editor that renders as you type.\n\n- Lists, `code`, *italics*\n- [Links](https://example.com)\n- Quotes and headings\n\n> Nothing is uploaded. The preview is built in this tab.\n\n## Next steps\n\n1. Write your text\n2. Copy the HTML\n3. Publish it anywhere\n';
      UI.shell(root,
        '<div class="split card">' +
        '<div class="pane"><div class="pane-head"><span>Markdown</span><div class="grow"><button class="btn btn-sm" data-md>Download .md</button></div></div>' +
        '<div class="pane-body"><textarea class="editor" data-in spellcheck="true" placeholder="# Start writing…"></textarea></div>' +
        '<div class="pane-foot"><span class="hint" data-count>0 words</span></div></div>' +
        '<div class="pane"><div class="pane-head"><span>Preview</span><div class="grow"><button class="btn btn-sm" data-copy>Copy HTML</button><button class="btn btn-sm" data-html>Download .html</button></div></div>' +
        '<div class="pane-body"><div class="prose" data-preview style="padding:6px 4px"></div></div></div></div>',
        section('Markdown', '<div class="badge-grid"><button class="chip" data-ins="**bold**">Bold</button><button class="chip" data-ins="*italic*">Italic</button>' +
          '<button class="chip" data-ins="## Heading">Heading</button><button class="chip" data-ins="- item">List</button>' +
          '<button class="chip" data-ins="[text](https://)">Link</button><button class="chip" data-ins="`code`">Code</button>' +
          '<button class="chip" data-ins="> quote">Quote</button></div>') +
        section('Shortcuts', '<p class="hint">**bold**, *italic*, `code`, # heading, - list, &gt; quote, ``` for a code block.</p>') +
        section('Privacy', '<p class="hint">Rendering happens in this tab. Drafts are never sent anywhere.</p>')
      );
      const inp = root.querySelector('[data-in]');
      const prev = root.querySelector('[data-preview]');
      const count = root.querySelector('[data-count]');
      inp.value = sample;
      const renderMd = () => {
        prev.innerHTML = mdToHtml(inp.value);
        const words = inp.value.trim() ? inp.value.trim().split(/\s+/).length : 0;
        count.textContent = words.toLocaleString() + ' words · ' + inp.value.length.toLocaleString() + ' characters';
      };
      inp.addEventListener('input', JK.debounce(renderMd, 120));
      root.querySelectorAll('[data-ins]').forEach((b) => b.onclick = () => {
        const text = b.dataset.ins;
        const start = inp.selectionStart, end = inp.selectionEnd;
        const sel = inp.value.slice(start, end);
        const insert = text.includes('text') ? text.replace('text', sel || 'text') : text;
        inp.value = inp.value.slice(0, start) + insert + inp.value.slice(end);
        inp.focus();
        inp.selectionStart = inp.selectionEnd = start + insert.length;
        renderMd();
      });
      root.querySelector('[data-copy]').onclick = () => copyText(mdToHtml(inp.value));
      root.querySelector('[data-md]').onclick = () => download(inp.value, 'notes.md', 'text/markdown;charset=utf-8');
      root.querySelector('[data-html]').onclick = () => {
        const html = '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Document</title>' +
          '<style>body{max-width:44rem;margin:3rem auto;padding:0 1.2rem;font:16px/1.65 system-ui,sans-serif;color:#2a2723}code{background:#f0eee8;padding:.15em .35em;border-radius:4px}pre{background:#f0eee8;padding:1rem;overflow:auto;border-radius:8px}blockquote{border-left:3px solid #ddd;margin:0;padding-left:1rem;color:#555}img{max-width:100%}</style>' +
          '</head><body>\n' + mdToHtml(inp.value) + '\n</body></html>';
        download(html, 'document.html', 'text/html;charset=utf-8');
      };
      renderMd();
      if (JK.state.pendingFile && /\.(md|markdown|txt)$/i.test(JK.state.pendingFile.name)) {
        JK.readText(JK.state.pendingFile).then((t) => { inp.value = t; renderMd(); });
      }
    }
  });

  /* ================================================================== */
  /* 6. YAML ↔ JSON                                                     */
  /* ================================================================== */
  register({
    id: 'yaml-json', cat: 'developer', name: 'YAML to JSON', desc: 'Convert YAML to JSON and back, with clear error messages.', tags: ['yaml', 'yml', 'json', 'convert', 'format', 'config', 'kubernetes'], featured: true,
    render(root) {
      const yaml = window.jsyaml;
      UI.textTool(root, {
        inLabel: 'Input',
        outLabel: 'Output',
        filename: 'converted.json',
        placeholder: 'Paste YAML or JSON here…',
        sample: 'name: jellykit\nlocal: true\ntools:\n  - json\n  - pdf\nlimits:\n  upload: none\n',
        side: section('Options',
          field('Direction', '<select class="select" data-mode><option value="y2j">YAML → JSON</option><option value="j2y">JSON → YAML</option></select>') +
          field('Indent', '<select class="select" data-indent><option value="2">2 spaces</option><option value="4">4 spaces</option></select>') +
          checkRow('Sort keys', 'data-sort')) +
          section('About', '<p class="hint">Parsing is done by js-yaml in this tab, so multi-document files and anchors work.</p>'),
        read: (r) => ({ mode: r.querySelector('[data-mode]').value, indent: Number(r.querySelector('[data-indent]').value), sort: r.querySelector('[data-sort]').checked }),

        run(v, o) {
          if (!v.trim()) return { value: '', msg: '' };
          if (o.mode === 'y2j') {
            let data;
            try { data = yaml.loadAll(v); } catch (e) { return { value: '', msg: e.message.split('\n')[0], error: true }; }
            data = data.length === 1 ? data[0] : data;
            if (o.sort) data = sortDeep(data);
            return { value: JSON.stringify(data, null, o.indent), msg: 'Valid YAML · converted to JSON' };
          }
          let data;
          try { data = JSON.parse(v); } catch (e) { return { value: '', msg: e.message, error: true }; }
          if (o.sort) data = sortDeep(data);
          return { value: yaml.dump(data, { indent: o.indent, lineWidth: 120, noRefs: true }), msg: 'Valid JSON · converted to YAML' };
        }
      });
      function sortDeep(v) {
        if (Array.isArray(v)) return v.map(sortDeep);
        if (v && typeof v === 'object') {
          const o = {};
          Object.keys(v).sort().forEach((k) => { o[k] = sortDeep(v[k]); });
          return o;
        }
        return v;
      }
      const dl = root.querySelector('[data-dl]');
      const outEl = root.querySelector('[data-out]');
      if (dl) dl.onclick = () => {
        if (!outEl.value) return toast('Nothing to download yet');
        const toJson = root.querySelector('[data-mode]').value === 'y2j';
        download(outEl.value, toJson ? 'converted.json' : 'converted.yaml', toJson ? 'application/json' : 'text/yaml');
      };
    }
  });

  /* ================================================================== */
  /* 7. Audio Trimmer                                                   */
  /* ================================================================== */
  function encodeWav(buffer) {
    const ch = buffer.numberOfChannels, len = buffer.length, sr = buffer.sampleRate;
    const data = new DataView(new ArrayBuffer(44 + len * ch * 2));
    const write = (off, s) => { for (let i = 0; i < s.length; i++) data.setUint8(off + i, s.charCodeAt(i)); };
    write(0, 'RIFF'); data.setUint32(4, 36 + len * ch * 2, true); write(8, 'WAVE');
    write(12, 'fmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, ch, true);
    data.setUint32(24, sr, true); data.setUint32(28, sr * ch * 2, true); data.setUint16(32, ch * 2, true); data.setUint16(34, 16, true);
    write(36, 'data'); data.setUint32(40, len * ch * 2, true);
    let off = 44;
    const chans = [];
    for (let c = 0; c < ch; c++) chans.push(buffer.getChannelData(c));
    for (let i = 0; i < len; i++) {
      for (let c = 0; c < ch; c++) {
        let s = Math.max(-1, Math.min(1, chans[c][i]));
        data.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        off += 2;
      }
    }
    return new Blob([data.buffer], { type: 'audio/wav' });
  }

  register({
    id: 'audio-trimmer', cat: 'media', name: 'Audio Trimmer', desc: 'Cut a clip, fade the edges, change speed and save as WAV.', tags: ['audio', 'trim', 'cut', 'fade', 'speed', 'wav', 'mp3', 'clip'], featured: true,
    render(root) {
      let file = null, buf = null, outBlob = null, outUrl = null, srcUrl = null;
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Waveform</span><div class="grow"><button class="btn btn-sm" data-reset>New file</button></div></div>' +
        '<div class="pane-body" style="padding:14px" data-body></div>' +
        '<div class="pane-foot"><span class="hint" data-stat>Drop an audio file to trim it</span><span class="grow"></span><button class="btn btn-sm" data-render disabled>Create WAV</button></div></div>',
        section('Trim',
          field('Start (seconds)', '<input class="input" data-start type="number" min="0" step="0.05" value="0" disabled>') +
          field('End (seconds)', '<input class="input" data-end type="number" min="0" step="0.05" value="0" disabled>') +
          '<div class="field-row mt-8"><button class="btn btn-sm" data-full>Whole clip</button><button class="btn btn-sm" data-play>Preview</button></div>') +
        section('Sound',
          field('Speed', '<input class="input" data-speed type="range" min="50" max="200" value="100">') +
          field('Volume', '<input class="input" data-vol type="range" min="0" max="200" value="100">') +
          field('Fade in (s)', '<input class="input" data-fadein type="number" min="0" step="0.1" value="0">') +
          field('Fade out (s)', '<input class="input" data-fadeout type="number" min="0" step="0.1" value="0">')) +
        section('Privacy', '<p class="hint">Decoded and re-encoded with the Web Audio API on this device.</p>')
      );
      const body = root.querySelector('[data-body]');
      const stat = root.querySelector('[data-stat]');
      const startEl = root.querySelector('[data-start]');
      const endEl = root.querySelector('[data-end]');
      const renderBtn = root.querySelector('[data-render]');

      function showDrop() {
        body.innerHTML = '';
        dropzone(body, {
          accept: 'audio/*', icon: 'play', title: 'Drop an audio file',
          sub: 'MP3, WAV, OGG or M4A · nothing is uploaded',
          onFiles(fs) { load(fs[0]); }
        });
      }

      async function load(f) {
        if (!f) return;
        file = f; outBlob = null; renderBtn.disabled = true;
        stat.textContent = 'Decoding…';
        try {
          const ctx = new (window.AudioContext || window.webkitAudioContext)();
          buf = await ctx.decodeAudioData(await f.arrayBuffer());
          ctx.close();
          if (srcUrl) URL.revokeObjectURL(srcUrl);
          srcUrl = URL.createObjectURL(f);
          startEl.max = endEl.max = buf.duration.toFixed(2);
          startEl.value = 0; endEl.value = buf.duration.toFixed(2);
          startEl.disabled = endEl.disabled = false;
          renderBtn.disabled = false;
          draw();
          stat.textContent = f.name + ' · ' + fmtBytes(f.size) + ' · ' + buf.duration.toFixed(2) + 's';
        } catch (e) {
          console.error(e);
          stat.textContent = 'Could not decode that file';
          body.innerHTML = notice('This browser cannot decode that audio. Try MP3 or WAV.', 'err');
        }
      }

      function draw() {
        if (!buf) return;
        const W = 900, H = 150;
        const canvas = document.createElement('canvas');
        canvas.width = W; canvas.height = H;
        const c = canvas.getContext('2d');
        c.fillStyle = '#fdfcf9'; c.fillRect(0, 0, W, H);
        const data = buf.getChannelData(0);
        const s = Math.max(0, Number(startEl.value)), e = Math.min(buf.duration, Number(endEl.value));
        const step = Math.ceil(data.length / W);
        for (let x = 0; x < W; x++) {
          const t = (x / W) * buf.duration;
          const inside = t >= s && t <= e;
          let min = 1, max = -1;
          for (let j = 0; j < step; j++) {
            const v = data[x * step + j] || 0;
            if (v < min) min = v; if (v > max) max = v;
          }
          c.fillStyle = inside ? '#2a2723' : '#d8d2c6';
          const y1 = (1 - max) * H / 2, y2 = (1 - min) * H / 2;
          c.fillRect(x, y1, 1, Math.max(1, y2 - y1));
        }
        body.innerHTML = '<div class="canvas-holder" style="background:var(--surface-2)"></div>' +
          '<div class="mt-12 row" style="gap:8px;flex-wrap:wrap"><span class="hint" data-sel></span><span class="grow"></span><button class="btn btn-sm" data-playhere>Play selection</button></div>' +
          (outUrl ? '<div class="mt-12"><div class="preview-label">Result</div><audio controls style="width:100%" src="' + outUrl + '"></audio><div class="hint" data-outinfo></div></div>' : '');
        body.querySelector('.canvas-holder').appendChild(canvas);
        body.querySelector('[data-sel]').textContent = 'Selection ' + s.toFixed(2) + 's → ' + e.toFixed(2) + 's (' + Math.max(0, e - s).toFixed(2) + 's)';
        const play = body.querySelector('[data-playhere]');
        if (play) play.onclick = () => {
          const a = new Audio(srcUrl);
          a.currentTime = s; a.play();
          setTimeout(() => { a.pause(); a.currentTime = 0; }, Math.max(100, (e - s) * 1000));
        };
        if (outUrl && outBlob) {
          const info = body.querySelector('[data-outinfo]');
          if (info) info.textContent = 'WAV · ' + fmtBytes(outBlob.size);
        }
      }

      async function renderWav() {
        if (!buf) return;
        const s = Math.max(0, Math.min(Number(startEl.value), Number(endEl.value)));
        const e = Math.min(buf.duration, Math.max(Number(startEl.value), Number(endEl.value)));
        if (e - s < 0.02) return toast('Pick a longer selection');
        const speed = Number(root.querySelector('[data-speed]').value) / 100;
        const vol = Number(root.querySelector('[data-vol]').value) / 100;
        const fi = Math.max(0, Number(root.querySelector('[data-fadein]').value));
        const fo = Math.max(0, Number(root.querySelector('[data-fadeout]').value));
        const srcLen = e - s;
        const outLen = Math.max(0.02, srcLen / speed);
        renderBtn.disabled = true;
        stat.textContent = 'Rendering audio…';
        await new Promise((r) => setTimeout(r, 30));
        try {
          const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
          const ctx = new Offline(buf.numberOfChannels, Math.ceil(outLen * buf.sampleRate), buf.sampleRate);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.playbackRate.value = speed;
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(fi > 0 ? 0.0001 : vol, 0);
          if (fi > 0) gain.gain.linearRampToValueAtTime(vol, Math.min(outLen, fi));
          const fadeStart = Math.max(0, outLen - fo);
          if (fo > 0) {
            gain.gain.setValueAtTime(vol, Math.max(0, fadeStart));
            gain.gain.linearRampToValueAtTime(0.0001, outLen);
          }
          src.connect(gain).connect(ctx.destination);
          src.start(0, s, srcLen);
          const rendered = await ctx.startRendering();
          if (outUrl) URL.revokeObjectURL(outUrl);
          outBlob = encodeWav(rendered);
          outUrl = URL.createObjectURL(outBlob);
          stat.textContent = 'Ready · ' + outLen.toFixed(2) + 's · ' + fmtBytes(outBlob.size);
          draw();
          download(outBlob, (file ? file.name.replace(/\.[^.]+$/, '') : 'clip') + '-trimmed.wav');
        } catch (err) {
          console.error(err);
          toast('Rendering failed in this browser');
          stat.textContent = 'Rendering failed';
        }
        renderBtn.disabled = false;
      }

      startEl.oninput = endEl.oninput = JK.debounce(draw, 120);
      root.querySelector('[data-full]').onclick = () => { if (!buf) return; startEl.value = 0; endEl.value = buf.duration.toFixed(2); draw(); };
      root.querySelector('[data-play]').onclick = () => { if (srcUrl) new Audio(srcUrl).play(); };
      renderBtn.onclick = renderWav;
      root.querySelector('[data-reset]').onclick = () => {
        if (outUrl) URL.revokeObjectURL(outUrl);
        outUrl = null; outBlob = null; buf = null; file = null;
        startEl.disabled = endEl.disabled = true; renderBtn.disabled = true;
        stat.textContent = 'Drop an audio file to trim it';
        showDrop();
      };
      showDrop();
      if (JK.state.pendingFile && JK.state.pendingFile.type.startsWith('audio/')) load(JK.state.pendingFile);
      return () => { if (outUrl) URL.revokeObjectURL(outUrl); if (srcUrl) URL.revokeObjectURL(srcUrl); };
    }
  });

  /* ================================================================== */
  /* 8. Scientific Calculator                                           */
  /* ================================================================== */
  const FUNCS = { sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, ln: Math.log, log: (x) => Math.log10(x), sqrt: Math.sqrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, exp: Math.exp, cbrt: Math.cbrt };
  const CONSTS = { pi: Math.PI, e: Math.E };

  function evaluate(expr, deg) {
    const s = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/,/g, '').replace(/\s+/g, '');
    if (!s) return null;
    const tokens = [];
    let i = 0;
    const prevEndsValue = () => {
      const p = tokens[tokens.length - 1];
      return p && (p.t === 'num' || p.t === 'const' || p.t === ')' || p.t === 'post');
    };
    while (i < s.length) {
      const c = s[i];
      if (/[0-9.]/.test(c)) {
        let j = i;
        while (j < s.length && /[0-9.]/.test(s[j])) j++;
        if (s[j] === 'e' && /[0-9-]/.test(s[j + 1] || '')) { j++; if (s[j] === '-') j++; while (/[0-9]/.test(s[j])) j++; }
        tokens.push({ t: 'num', v: parseFloat(s.slice(i, j)) }); i = j; continue;
      }
      if (/[a-z]/i.test(c)) {
        let j = i;
        while (j < s.length && /[a-z0-9]/i.test(s[j])) j++;
        const name = s.slice(i, j).toLowerCase();
        if (name in FUNCS) { if (prevEndsValue()) tokens.push({ t: 'op', v: '*' }); tokens.push({ t: 'func', v: name }); }
        else if (name in CONSTS) { if (prevEndsValue()) tokens.push({ t: 'op', v: '*' }); tokens.push({ t: 'const', v: CONSTS[name] }); }
        else throw new Error('Unknown name: ' + name);
        i = j; continue;
      }
      if ('+-*/^%'.includes(c)) { tokens.push({ t: 'op', v: c }); i++; continue; }
      if (c === '(') { if (prevEndsValue()) tokens.push({ t: 'op', v: '*' }); tokens.push({ t: '(' }); i++; continue; }
      if (c === ')') { tokens.push({ t: ')' }); i++; continue; }
      if (c === '!') { tokens.push({ t: 'post', v: '!' }); i++; continue; }
      throw new Error('Unexpected “' + c + '”');
    }
    // shunting-yard
    const prec = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '^': 3 };
    const outQ = [], ops = [];
    for (const tk of tokens) {
      if (tk.t === 'num' || tk.t === 'const') outQ.push({ t: 'num', v: tk.v });
      else if (tk.t === 'func') ops.push(tk);
      else if (tk.t === 'post') outQ.push(tk);
      else if (tk.t === '(') ops.push(tk);
      else if (tk.t === ')') {
        while (ops.length && ops[ops.length - 1].t !== '(') outQ.push(ops.pop());
        if (!ops.length) throw new Error('Unbalanced parentheses');
        ops.pop();
        if (ops.length && ops[ops.length - 1].t === 'func') outQ.push(ops.pop());
      } else {
        if (tk.v === '-' && (!outQ.length || (outQ[outQ.length - 1].t === 'op'))) { outQ.push({ t: 'num', v: 0 }); }
        while (ops.length && ops[ops.length - 1].t === 'op' && (prec[ops[ops.length - 1].v] > prec[tk.v] || (prec[ops[ops.length - 1].v] === prec[tk.v] && tk.v !== '^'))) outQ.push(ops.pop());
        ops.push(tk);
      }
    }
    while (ops.length) { const o = ops.pop(); if (o.t === '(') throw new Error('Unbalanced parentheses'); outQ.push(o); }
    // evaluate
    const st = [];
    const trig = (fn) => {
      const f = deg ? (x) => fn((x * Math.PI) / 180) : fn;
      return f;
    };
    for (const tk of outQ) {
      if (tk.t === 'num') st.push(tk.v);
      else if (tk.t === 'post') {
        const x = st.pop();
        if (x < 0 || Math.floor(x) !== x) throw new Error('Factorial needs a whole number');
        let r = 1;
        for (let k = 2; k <= Math.min(x, 170); k++) r *= k;
        st.push(r);
      } else if (tk.t === 'op') {
        const b = st.pop(), a = st.pop();
        if (a == null || b == null) throw new Error('Incomplete expression');
        st.push(tk.v === '+' ? a + b : tk.v === '-' ? a - b : tk.v === '*' ? a * b : tk.v === '/' ? a / b : tk.v === '%' ? a % b : Math.pow(a, b));
      } else if (tk.t === 'func') {
        const x = st.pop();
        if (x == null) throw new Error('Missing argument');
        let f = FUNCS[tk.v];
        if (deg && (tk.v === 'sin' || tk.v === 'cos' || tk.v === 'tan')) f = trig(f);
        if (tk.v === 'asin' || tk.v === 'acos' || tk.v === 'atan') {
          const r = f(x);
          st.push(deg ? (r * 180) / Math.PI : r);
        } else st.push(f(x));
      }
    }
    if (st.length !== 1) throw new Error('Incomplete expression');
    return st[0];
  }

  register({
    id: 'scientific-calculator', cat: 'utilities', name: 'Scientific Calculator', desc: 'Powers, roots, trig, logs and factorials with a running history.', tags: ['calculator', 'scientific', 'math', 'trig', 'log', 'power', 'sqrt', 'factorial'], featured: true,
    render(root) {
      let expr = '', deg = false, history = [];
      const keys = [
        ['sin', 'cos', 'tan', 'ln'],
        ['log', '√', '^', '!'],
        ['(', ')', 'π', 'e'],
        ['7', '8', '9', '÷'],
        ['4', '5', '6', '×'],
        ['1', '2', '3', '−'],
        ['0', '.', '%', '+']
      ];
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Calculator</span><div class="grow"><button class="btn btn-sm" data-deg>DEG</button><button class="btn btn-sm" data-clear>C</button></div></div>' +
        '<div class="pane-body" style="padding:14px">' +
        '<div style="text-align:right;min-height:74px;display:flex;flex-direction:column;justify-content:flex-end;gap:4px">' +
        '<div class="hint" data-expr style="font-family:var(--font-mono);word-break:break-all">&nbsp;</div>' +
        '<div data-result style="font-family:var(--font-mono);font-size:34px;font-weight:800;letter-spacing:-.03em;word-break:break-all">0</div></div>' +
        '<div data-keys style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:14px"></div>' +
        '<div style="display:grid;grid-template-columns:2fr 1fr;gap:6px;margin-top:6px">' +
        '<button class="btn" data-eq style="height:44px">=</button><button class="btn" data-back style="height:44px">⌫</button></div>' +
        '<div class="hint mt-12">Type with your keyboard too — Enter to evaluate, Esc to clear.</div></div></div>',
        section('History', '<div data-history class="related-list"><span class="hint">Nothing yet.</span></div>') +
        section('Functions', '<p class="hint">sin cos tan (use DEG for degrees), ln, log (base 10), √, ^, ! and % (remainder).</p>') +
        section('Privacy', '<p class="hint">Plain JavaScript arithmetic in this tab. Nothing is sent anywhere.</p>')
      );
      const exprEl = root.querySelector('[data-expr]');
      const resEl = root.querySelector('[data-result]');
      const keysEl = root.querySelector('[data-keys]');
      const histEl = root.querySelector('[data-history]');
      const degBtn = root.querySelector('[data-deg]');

      keysEl.innerHTML = keys.map((row) => row.map((k) => {
        const fn = ['sin', 'cos', 'tan', 'ln', 'log', '√'].includes(k);
        return '<button class="btn ' + (fn ? 'btn-ghost' : '') + '" data-key="' + k + '" style="height:42px;font-weight:700;font-family:var(--font-mono)">' + k + '</button>';
      }).join('')).join('');

      function current() {
        return expr.replace(/√/g, 'sqrt').replace(/π/g, 'pi');
      }
      function live() {
        exprEl.textContent = expr || '\u00a0';
        try {
          const v = evaluate(expr, deg);
          resEl.textContent = v == null ? '0' : format(v);
          resEl.style.color = '';
        } catch (e) {
          resEl.textContent = '…';
          resEl.style.color = 'var(--ink-3)';
        }
      }
      function format(v) {
        if (!isFinite(v)) return v > 0 ? '∞' : '-∞';
        const r = Math.round(v * 1e10) / 1e10;
        return Math.abs(r) >= 1e12 || (Math.abs(r) < 1e-9 && r !== 0) ? r.toExponential(6) : String(r);
      }
      function insert(k) {
        if (k === '×') expr += '*';
        else if (k === '÷') expr += '/';
        else if (k === '−') expr += '-';
        else if (k === '√') expr += 'sqrt(';
        else if (['sin', 'cos', 'tan', 'ln', 'log'].includes(k)) expr += k + '(';
        else expr += k;
        live();
      }
      function equals() {
        try {
          const v = evaluate(expr, deg);
          if (v == null) return;
          const result = format(v);
          history.unshift({ expr: expr, result: result });
          history = history.slice(0, 12);
          expr = result;
          live();
          drawHistory();
        } catch (e) {
          resEl.textContent = 'Error';
          resEl.style.color = 'var(--danger)';
        }
      }
      function drawHistory() {
        histEl.innerHTML = history.length ? history.map((h, i) =>
          '<button class="mini-row" data-h="' + i + '" style="width:100%;text-align:left;border-color:var(--line-soft)">' +
          '<span style="min-width:0;flex:1"><span class="mr-name" style="font-family:var(--font-mono);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block">' + esc(h.expr) + '</span>' +
          '<span class="mr-desc">= ' + esc(h.result) + '</span></span></button>').join('') : '<span class="hint">Nothing yet.</span>';
        histEl.querySelectorAll('[data-h]').forEach((b) => b.onclick = () => { expr = history[Number(b.dataset.h)].result; live(); });
      }

      root.querySelectorAll('[data-key]').forEach((b) => b.onclick = () => insert(b.dataset.key));
      root.querySelector('[data-eq]').onclick = equals;
      root.querySelector('[data-back]').onclick = () => { expr = expr.slice(0, -1); live(); };
      root.querySelector('[data-clear]').onclick = () => { expr = ''; live(); };
      degBtn.onclick = () => { deg = !deg; degBtn.textContent = deg ? 'DEG' : 'RAD'; degBtn.classList.toggle('on', deg); live(); };
      const onKey = (e) => {
        if (e.key === 'Enter') { equals(); e.preventDefault(); }
        else if (e.key === 'Escape') { expr = ''; live(); }
        else if (/^[0-9+\-*/^().%!e]$/.test(e.key)) { expr += e.key; live(); }
        else if (e.key === 'Backspace') { expr = expr.slice(0, -1); live(); }
      };
      document.addEventListener('keydown', onKey);
      live();
      drawHistory();
      return () => document.removeEventListener('keydown', onKey);
    }
  });
})();
