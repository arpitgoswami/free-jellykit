/* PDF tools */
(function () {
  const { register, esc, fmtBytes, toast, loadImage, canvasBlob, download } = JK;
  const { section, field, checkRow, stats } = UI;

  function fileRow(file, i, onRemove, onUp, onDown, total) {
    return '<div class="mini-row" style="border-color:var(--line-soft)" data-file="' + i + '">' +
      '<span class="cat-icon" style="background:var(--coral)">' + JK.icon('file-pdf', 14) + '</span>' +
      '<div style="min-width:0"><div class="mr-name" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:280px">' + esc(file.name) + '</div>' +
      '<div class="mr-desc">' + fmtBytes(file.size) + '</div></div>' +
      '<div class="grow row" style="gap:2px">' +
      '<button class="btn btn-sm btn-ghost" data-up="' + i + '" ' + (i === 0 ? 'disabled' : '') + ' aria-label="Move up">↑</button>' +
      '<button class="btn btn-sm btn-ghost" data-down="' + i + '" ' + (i === total - 1 ? 'disabled' : '') + ' aria-label="Move down">↓</button>' +
      '<button class="btn btn-sm btn-danger-ghost" data-remove="' + i + '" aria-label="Remove">✕</button></div></div>';
  }

  register({
    id: 'pdf-merge', cat: 'pdf', name: 'Merge PDF', desc: 'Combine multiple PDFs into one file, in any order.', tags: ['pdf', 'merge', 'combine', 'join'], featured: true,
    render(root) {
      let files = [];
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Files</span><div class="grow"><button class="btn btn-sm" data-clear>Clear all</button></div></div><div class="pane-body" style="padding:14px" data-body></div>' +
        '<div class="pane-foot"><span class="hint" data-stat>Add two or more PDFs</span><span class="grow"></span><button class="btn btn-sm btn-primary" data-go disabled>Merge PDFs</button></div></div>',
        section('How it works', '<p class="hint">Pages are copied in the order shown. Reorder with the arrows before merging.</p>') +
        section('Privacy', '<p class="hint">PDFs are parsed and written by pdf-lib inside this tab. Nothing is uploaded.</p>')
      );
      const body = root.querySelector('[data-body]');
      const go = root.querySelector('[data-go]');
      const stat = root.querySelector('[data-stat]');
      const input = document.createElement('input');
      input.type = 'file'; input.accept = 'application/pdf,.pdf'; input.multiple = true; input.hidden = true;
      root.appendChild(input);

      function draw() {
        if (!files.length) {
          body.innerHTML = '<div class="dropzone" data-dz><div class="dz-icon">' + JK.icon('file-pdf', 26) + '</div><div class="dz-title">Drop PDFs here</div><div class="dz-sub">or pick them from your device · order can be changed</div><div class="dz-actions"><button class="btn btn-primary" data-pick>Choose PDFs</button></div></div>';
          const dz = body.querySelector('[data-dz]');
          dz.querySelector('[data-pick]').onclick = () => input.click();
          dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
          dz.addEventListener('dragleave', () => dz.classList.remove('over'));
          dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); add(e.dataTransfer.files); });
        } else {
          body.innerHTML = '<div class="mini-list">' + files.map((f, i) => fileRow(f, i, null, null, null, files.length)).join('') + '</div>' +
            '<button class="btn mt-12" data-pick style="width:100%">+ Add more PDFs</button>';
          body.querySelector('[data-pick]').onclick = () => input.click();
          body.querySelectorAll('[data-remove]').forEach((b) => b.onclick = () => { files.splice(Number(b.dataset.remove), 1); draw(); });
          body.querySelectorAll('[data-up]').forEach((b) => b.onclick = () => { const i = Number(b.dataset.up); [files[i - 1], files[i]] = [files[i], files[i - 1]]; draw(); });
          body.querySelectorAll('[data-down]').forEach((b) => b.onclick = () => { const i = Number(b.dataset.down); [files[i + 1], files[i]] = [files[i], files[i + 1]]; draw(); });
        }
        go.disabled = files.length < 2;
        stat.textContent = files.length ? files.length + ' file(s) · ' + fmtBytes(files.reduce((a, f) => a + f.size, 0)) : 'Add two or more PDFs';
      }
      function add(list) {
        Array.from(list).forEach((f) => {
          if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) { toast('Skipped ' + f.name + ' (not a PDF)'); return; }
          files.push(f);
        });
        draw();
      }
      input.onchange = () => { add(input.files); input.value = ''; };
      root.querySelector('[data-clear]').onclick = () => { files = []; draw(); };
      go.onclick = async () => {
        if (files.length < 2) return;
        go.disabled = true; go.textContent = 'Merging…';
        try {
          const merged = await PDFLib.PDFDocument.create();
          for (const f of files) {
            const doc = await PDFLib.PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
            const pages = await merged.copyPages(doc, doc.getPageIndices());
            pages.forEach((p) => merged.addPage(p));
          }
          const bytes = await merged.save();
          download(new Blob([bytes], { type: 'application/pdf' }), 'merged.pdf');
          stat.textContent = 'Merged ' + files.length + ' files · ' + merged.getPageCount() + ' pages';
        } catch (e) {
          console.error(e);
          toast('Could not merge: ' + e.message);
        } finally { go.disabled = false; go.textContent = 'Merge PDFs'; }
      };
      if (JK.state.pendingFile && /\.pdf$/i.test(JK.state.pendingFile.name)) { files.push(JK.state.pendingFile); JK.state.pendingFile = null; }
      draw();
      return () => { /* nothing persistent */ };
    }
  });

  register({
    id: 'pdf-split', cat: 'pdf', name: 'Split PDF', desc: 'Split by page ranges, every page or every N pages.', tags: ['pdf', 'split', 'extract', 'pages'], featured: true,
    render(root) {
      let file = null;
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>PDF</span><div class="grow"><button class="btn btn-sm" data-reset>New file</button></div></div><div class="pane-body" style="padding:14px" data-body></div>' +
        '<div class="pane-foot"><span class="hint" data-stat>Choose a PDF to split</span><span class="grow"></span><button class="btn btn-sm btn-primary" data-go disabled>Split PDF</button></div></div>',
        section('Split mode',
          field('Mode', '<select class="select" data-mode><option value="ranges">Page ranges (separate files)</option><option value="extract">Extract pages into one PDF</option><option value="each">Every page separately</option><option value="chunks">Every N pages</option></select>') +
          field('Ranges (e.g. 1-3, 5, 8-10)', '<input class="input" data-ranges value="1-3">', 'Only used in ranges mode') +
          field('Pages per file', '<input class="input" type="number" min="1" value="2" data-chunk>') +
          checkRow('Zip the results', 'data-zip checked')) +
          section('About', '<p class="hint">Page numbers start at 1. Each range becomes its own PDF when zipping.</p>')
      );
      const body = root.querySelector('[data-body]');
      const stat = root.querySelector('[data-stat]');
      const go = root.querySelector('[data-go]');
      const mode = root.querySelector('[data-mode]');

      function showDrop() {
        body.innerHTML = '';
        UI.dropzone(body, {
          accept: 'application/pdf,.pdf', icon: 'file-pdf', title: 'Drop a PDF here',
          onFiles(fs) {
            const f = fs[0];
            if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) return toast('That is not a PDF');
            load(f);
          }
        });
      }
      async function load(f) {
        try {
          const doc = await PDFLib.PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
          file = f;
          body.innerHTML = stats([['File', f.name.length > 26 ? f.name.slice(0, 25) + '…' : f.name], ['Size', fmtBytes(f.size)], ['Pages', String(doc.getPageCount())]]);
          stat.textContent = doc.getPageCount() + ' pages ready';
          go.disabled = false;
          root.querySelector('[data-ranges]').placeholder = '1-' + doc.getPageCount();
        } catch (e) { toast('Could not read PDF: ' + e.message); }
      }
      function parseRanges(str, max) {
        const out = [];
        str.split(',').forEach((part) => {
          part = part.trim();
          if (!part) return;
          const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part);
          if (!m) throw new Error('Bad range: ' + part);
          const a = Number(m[1]), b = Number(m[2] || m[1]);
          if (a < 1 || b > max || a > b) throw new Error('Range out of bounds: ' + part);
          out.push([a - 1, b - 1]);
        });
        return out;
      }
      go.onclick = async () => {
        if (!file) return;
        go.disabled = true; go.textContent = 'Working…';
        try {
          const bytes = await file.arrayBuffer();
          const src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
          const total = src.getPageCount();
          const m = mode.value;
          const jobs = [];
          if (m === 'ranges') parseRanges(root.querySelector('[data-ranges]').value, total).forEach(([a, b], i) => jobs.push({ name: 'pages-' + (a + 1) + '-' + (b + 1) + '.pdf', pages: range(a, b) }));
          else if (m === 'extract') {
            const pages = [];
            parseRanges(root.querySelector('[data-ranges]').value, total).forEach(([a, b]) => pages.push(...range(a, b)));
            jobs.push({ name: 'extracted.pdf', pages });
          } else if (m === 'each') {
            for (let i = 0; i < total; i++) jobs.push({ name: 'page-' + (i + 1) + '.pdf', pages: [i] });
          } else {
            const chunk = Math.max(1, Number(root.querySelector('[data-chunk]').value) || 1);
            for (let i = 0; i < total; i += chunk) jobs.push({ name: 'pages-' + (i + 1) + '-' + Math.min(total, i + chunk) + '.pdf', pages: range(i, Math.min(total - 1, i + chunk - 1)) });
          }
          const outputs = [];
          for (const job of jobs) {
            const doc = await PDFLib.PDFDocument.create();
            (await doc.copyPages(src, job.pages)).forEach((p) => doc.addPage(p));
            outputs.push({ name: job.name, bytes: await doc.save() });
          }
          if (outputs.length === 1) download(new Blob([outputs[0].bytes], { type: 'application/pdf' }), outputs[0].name);
          else {
            const zip = new JSZip();
            outputs.forEach((o) => zip.file(o.name, o.bytes));
            const blob = await zip.generateAsync({ type: 'blob' });
            download(blob, 'split-pdfs.zip');
          }
          stat.textContent = outputs.length + ' file(s) created from ' + total + ' pages';
        } catch (e) {
          console.error(e);
          toast(e.message);
        } finally { go.disabled = false; go.textContent = 'Split PDF'; }
      };
      function range(a, b) { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; }
      root.querySelector('[data-reset]').onclick = () => { file = null; go.disabled = true; stat.textContent = 'Choose a PDF to split'; showDrop(); };
      showDrop();
      if (JK.state.pendingFile && /\.pdf$/i.test(JK.state.pendingFile.name)) { load(JK.state.pendingFile); JK.state.pendingFile = null; }
    }
  });

  register({
    id: 'images-to-pdf', cat: 'pdf', name: 'Images to PDF', desc: 'Combine JPG, PNG and WebP images into a single PDF.', tags: ['pdf', 'images', 'jpg', 'png', 'combine'],
    render(root) {
      let files = [];
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Images</span><div class="grow"><button class="btn btn-sm" data-clear>Clear</button></div></div><div class="pane-body" style="padding:14px" data-body></div>' +
        '<div class="pane-foot"><span class="hint" data-stat>No images yet</span><span class="grow"></span><button class="btn btn-sm btn-primary" data-go disabled>Create PDF</button></div></div>',
        section('Page setup',
          field('Page size', '<select class="select" data-page><option value="fit">Fit to image</option><option value="a4">A4 portrait</option><option value="letter">US Letter</option></select>') +
          field('Margin', '<select class="select" data-margin><option value="0">None</option><option value="18" selected>Small</option><option value="36">Medium</option></select>') +
          checkRow('One image per page', 'data-one checked')) +
          section('About', '<p class="hint">Images are re-encoded as JPEG (or PNG when transparent) so any browser can read the result.</p>')
      );
      const body = root.querySelector('[data-body]');
      const stat = root.querySelector('[data-stat]');
      const go = root.querySelector('[data-go]');
      function draw() {
        if (!files.length) {
          body.innerHTML = '';
          UI.dropzone(body, {
            accept: 'image/*', multiple: true, icon: 'image', title: 'Drop images here',
            onFiles: add
          });
        } else {
          body.innerHTML = '<div class="mini-list">' + files.map((f, i) => '<div class="mini-row" style="border-color:var(--line-soft)"><span class="cat-icon" style="background:var(--blue)">' + JK.icon('image', 14) + '</span><div><div class="mr-name">' + esc(f.name) + '</div><div class="mr-desc">' + fmtBytes(f.size) + '</div></div><div class="grow row" style="gap:2px"><button class="btn btn-sm btn-ghost" data-up="' + i + '" ' + (i === 0 ? 'disabled' : '') + '>↑</button><button class="btn btn-sm btn-danger-ghost" data-remove="' + i + '">✕</button></div></div>').join('') + '</div><button class="btn mt-12" data-add style="width:100%">+ Add more images</button>';
          body.querySelector('[data-add]').onclick = () => pick();
          body.querySelectorAll('[data-remove]').forEach((b) => b.onclick = () => { files.splice(Number(b.dataset.remove), 1); draw(); });
          body.querySelectorAll('[data-up]').forEach((b) => b.onclick = () => { const i = Number(b.dataset.up); [files[i - 1], files[i]] = [files[i], files[i - 1]]; draw(); });
        }
        stat.textContent = files.length ? files.length + ' image(s) · ' + fmtBytes(files.reduce((a, f) => a + f.size, 0)) : 'No images yet';
        go.disabled = !files.length;
      }
      function add(list) { Array.from(list).forEach((f) => { if (f.type.startsWith('image/')) files.push(f); }); draw(); }
      const input = document.createElement('input');
      input.type = 'file'; input.accept = 'image/*'; input.multiple = true; input.hidden = true;
      root.appendChild(input);
      function pick() { input.click(); }
      input.onchange = () => { add(input.files); input.value = ''; };
      root.querySelector('[data-clear]').onclick = () => { files = []; draw(); };
      go.onclick = async () => {
        go.disabled = true; go.textContent = 'Building…';
        try {
          const doc = await PDFLib.PDFDocument.create();
          const pageSize = root.querySelector('[data-page]').value;
          const margin = Number(root.querySelector('[data-margin]').value);
          const A4 = [595.28, 841.89], LETTER = [612, 792];
          for (const f of files) {
            const url = URL.createObjectURL(f);
            const img = await loadImage(url);
            URL.revokeObjectURL(url);
            const c = document.createElement('canvas');
            c.width = img.naturalWidth; c.height = img.naturalHeight;
            const ctx = c.getContext('2d');
            if (f.type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
            ctx.drawImage(img, 0, 0);
            const isJpeg = f.type === 'image/jpeg';
            const blob = await canvasBlob(c, isJpeg ? 'image/jpeg' : 'image/png', 0.92);
            const bytes = new Uint8Array(await blob.arrayBuffer());
            const embedded = isJpeg ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
            let pw, ph;
            if (pageSize === 'fit') { pw = embedded.width * 0.75 + margin * 2; ph = embedded.height * 0.75 + margin * 2; }
            else { const d = pageSize === 'a4' ? A4 : LETTER; pw = d[0]; ph = d[1]; }
            const page = doc.addPage([pw, ph]);
            const availW = pw - margin * 2, availH = ph - margin * 2;
            const scale = Math.min(availW / embedded.width, availH / embedded.height);
            const w = embedded.width * scale, h = embedded.height * scale;
            page.drawImage(embedded, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
          }
          const bytes = await doc.save();
          download(new Blob([bytes], { type: 'application/pdf' }), 'images.pdf');
          stat.textContent = 'PDF ready · ' + doc.getPageCount() + ' pages';
        } catch (e) { console.error(e); toast('Could not build PDF: ' + e.message); }
        finally { go.disabled = false; go.textContent = 'Create PDF'; }
      };
      draw();
      if (JK.state.pendingFile && JK.state.pendingFile.type.startsWith('image/')) { files.push(JK.state.pendingFile); JK.state.pendingFile = null; draw(); }
    }
  });
})();
