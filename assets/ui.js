/* shared UI helpers for tools */
window.UI = (function () {
  const { esc, icon, toast, download, copyText } = JK;

  function shell(root, main, side) {
    root.classList.toggle('full', !side);
    root.innerHTML = '<div class="main-col">' + main + '</div>' + (side ? '<aside class="side-panel">' + side + '</aside>' : '');
  }
  function section(title, html) {
    return '<div class="sp-section"><div class="sp-title">' + title + '</div>' + html + '</div>';
  }
  function field(label, control, hint) {
    return '<div class="field"><label>' + label + '</label>' + control + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</div>';
  }
  function fieldRow(a, b) { return '<div class="field-row">' + a + b + '</div>'; }
  function checkRow(label, attrs) {
    return '<label class="check"><span>' + label + '</span><input type="checkbox" role="switch" ' + attrs + '></label>';
  }
  function seg(name, options, active) {
    return '<div class="seg" data-seg="' + name + '">' + options.map((o) => {
      const val = typeof o === 'string' ? o : o.v;
      const label = typeof o === 'string' ? o : o.l;
      return '<button type="button" data-val="' + esc(val) + '" class="' + (val === active ? 'on' : '') + '">' + esc(label) + '</button>';
    }).join('') + '</div>';
  }
  function stats(rows) {
    return '<div>' + rows.map((r) => '<div class="stat-row"><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b></div>').join('') + '</div>';
  }
  function notice(text, kind) {
    return '<div class="notice ' + (kind || '') + '">' + esc(text) + '</div>';
  }

  function dropzone(host, opts) {
    host.innerHTML = '<div class="dropzone">' +
      '<div class="dz-icon">' + icon(opts.icon || 'upload', 26) + '</div>' +
      '<div class="dz-title">' + esc(opts.title || 'Drop a file here') + '</div>' +
      '<div class="dz-sub">' + esc(opts.sub || 'or choose one from your device · nothing is uploaded') + '</div>' +
      '<div class="dz-actions"><button class="btn btn-primary" data-pick>' + icon('folder', 15) + ' Choose file</button>' +
      (opts.paste ? '<button class="btn" data-paste>' + icon('copy', 15) + ' Paste</button>' : '') + '</div>' +
      (opts.note ? '<div class="hint">' + esc(opts.note) + '</div>' : '') +
      '</div>';
    const dz = host.querySelector('.dropzone');
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = opts.accept || '';
    input.multiple = !!opts.multiple;
    input.hidden = true;
    host.appendChild(input);
    const handle = (files) => {
      const list = Array.from(files || []);
      if (!list.length) return;
      opts.onFiles(list);
    };
    dz.querySelector('[data-pick]').onclick = () => input.click();
    input.onchange = () => { handle(input.files); input.value = ''; };
    const pasteBtn = dz.querySelector('[data-paste]');
    if (pasteBtn) {
      pasteBtn.onclick = async () => {
        try {
          const items = await navigator.clipboard.read();
          for (const it of items) {
            const type = it.types.find((t) => t.startsWith('image/'));
            if (type) { handle([new File([await it.getType(type)], 'pasted.png', { type })]); return; }
          }
          toast('No image on the clipboard');
        } catch (e) { toast('Use Ctrl/⌘+V to paste a file'); }
      };
    }
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault(); dz.classList.remove('over');
      if (e.dataTransfer.files && e.dataTransfer.files.length) handle(e.dataTransfer.files);
    });
    if (opts.paste) {
      host._pasteHandler = (e) => {
        const f = Array.from(e.clipboardData?.files || []);
        if (f.length) { e.preventDefault(); handle(f); }
      };
      document.addEventListener('paste', host._pasteHandler);
    }
    return dz;
  }

  function textTool(root, o) {
    shell(root, '<div class="split card">' +
      '<div class="pane">' +
        '<div class="pane-head"><span>' + esc(o.inLabel || 'Input') + '</span><div class="grow">' +
          (o.sample ? '<button class="btn btn-sm" data-sample>Sample</button>' : '') +
          '<button class="btn btn-sm" data-clear>Clear</button></div></div>' +
        '<div class="pane-body"><textarea class="editor ' + (o.plain ? 'plain' : '') + '" data-in spellcheck="false" placeholder="' + esc(o.placeholder || 'Type or paste here…') + '"></textarea></div>' +
        '<div class="pane-foot"><span data-instats>0 characters</span></div>' +
      '</div>' +
      '<div class="pane">' +
        '<div class="pane-head"><span>' + esc(o.outLabel || 'Output') + '</span><div class="grow">' +
          '<button class="btn btn-sm" data-copy>Copy</button><button class="btn btn-sm" data-dl>Download</button></div></div>' +
        '<div class="pane-body"><textarea class="editor" data-out readonly spellcheck="false" placeholder="Output appears here…"></textarea></div>' +
        '<div class="pane-foot"><span data-msg class="hint"></span></div>' +
      '</div>' +
    '</div>', o.side || '');

    const inp = root.querySelector('[data-in]');
    const out = root.querySelector('[data-out]');
    const msg = root.querySelector('[data-msg]');
    const instats = root.querySelector('[data-instats]');
    if (o.value) inp.value = o.value;

    let last = { value: '' };
    function run() {
      const opts = o.read ? o.read(root) : {};
      let res;
      try { res = o.run(inp.value, opts) || {}; }
      catch (e) { res = { value: '', msg: e.message || String(e), error: true }; }
      if (typeof res === 'string') res = { value: res };
      last = res;
      out.value = res.value != null ? res.value : (res.text || '');
      msg.textContent = res.msg || '';
      msg.style.color = res.error ? 'var(--danger)' : '';
      instats.textContent = o.instats ? o.instats(inp.value) : (inp.value.length.toLocaleString() + ' characters · ' + (inp.value.trim() ? inp.value.trim().split(/\s+/).length.toLocaleString() : 0) + ' words');
      if (o.after) o.after(root, res, opts);
      return res;
    }
    const debounced = JK.debounce(run, 70);
    inp.addEventListener('input', () => { debounced(); if (o.instant) run(); });
    const sampleBtn = root.querySelector('[data-sample]');
    if (sampleBtn) sampleBtn.onclick = () => { inp.value = o.sample; run(); };
    root.querySelector('[data-clear]').onclick = () => { inp.value = ''; run(); inp.focus(); };
    root.querySelector('[data-copy]').onclick = () => copyText(out.value);
    root.querySelector('[data-dl]').onclick = () => {
      if (!out.value) return toast('Nothing to download yet');
      download(out.value, o.filename || 'jellykit.txt', o.mime || 'text/plain;charset=utf-8');
    };
    root.querySelectorAll('[data-in]').forEach(() => {});
    root.addEventListener('input', (e) => {
      if (e.target === inp) return;
      if (e.target.matches('select, input[type=range], input[type=color]')) run();
    });
    root.addEventListener('change', (e) => {
      if (e.target === inp) return;
      if (e.target.matches('select, input[type=checkbox], input[type=number], input[type=text], input[type=color]')) run();
    });
    run();
    return { run };
  }

  function cleanupPaste(host) {
    if (host && host._pasteHandler) document.removeEventListener('paste', host._pasteHandler);
  }

  return { shell, section, field, fieldRow, checkRow, seg, stats, notice, dropzone, textTool, cleanupPaste };
})();
