/* Free Jellykit clone — core registry + helpers */
window.JK = (function () {
  const cats = [
    { id: 'images', name: 'Images', icon: 'image', color: '#a9b5ef', desc: 'Edit, convert, optimize and transform images locally.' },
    { id: 'pdf', name: 'PDF', icon: 'file-pdf', color: '#f3b1a8', desc: 'Work with PDFs privately. Merge, split, organize and convert.' },
    { id: 'data', name: 'Data', icon: 'database', color: '#d6ecaa', desc: 'Format, convert and inspect CSV and JSON.' },
    { id: 'developer', name: 'Developer', icon: 'code', color: '#d2c9f0', desc: 'Formatters, encoders, decoders, generators and references.' },
    { id: 'text', name: 'Text', icon: 'type', color: '#f6dc84', desc: 'Write, clean, count and transform text.' },
    { id: 'design', name: 'Design', icon: 'palette', color: '#f2c0d6', desc: 'Color, gradients, CSS, SVG and typography.' },
    { id: 'career', name: 'Career', icon: 'briefcase', color: '#e0c7aa', desc: 'Application and workplace helpers.' },
    { id: 'files', name: 'Files', icon: 'folder', color: '#f4c79a', desc: 'Zip, inspect and identify files without uploading.' },
    { id: 'utilities', name: 'Utilities', icon: 'calculator', color: '#aee3c6', desc: 'Converters and everyday calculators.' },
    { id: 'business', name: 'Business', icon: 'building', color: '#e2b1ec', desc: 'Invoices, margins and the numbers behind a business.' },
    { id: 'social', name: 'Social', icon: 'share', color: '#f1b3cb', desc: 'Captions, hashtags and character limits per platform.' },
    { id: 'security', name: 'Security', icon: 'shield', color: '#a8dde3', desc: 'Passwords, passphrases and random secrets.' },
    { id: 'media', name: 'Media', icon: 'play', color: '#c3dcf7', desc: 'Inspect audio and video right in the browser.' }
  ];

  /* Font Awesome Free solid icon names, mapped from the app's icon keys */
  const FA = {
    home: 'house', clock: 'clock', star: 'star', search: 'magnifying-glass',
    image: 'image', 'file-pdf': 'file-pdf', database: 'database', code: 'code',
    type: 'font', palette: 'palette', briefcase: 'briefcase', folder: 'folder',
    calculator: 'calculator', building: 'building', share: 'share-nodes',
    shield: 'shield-halved', play: 'play', 'chevron-right': 'chevron-right',
    'chevron-down': 'chevron-down', 'arrow-right': 'arrow-right', plus: 'plus',
    upload: 'arrow-up-from-bracket', download: 'download', copy: 'copy',
    check: 'check', sun: 'sun', moon: 'moon', settings: 'gear', keyboard: 'keyboard',
    x: 'xmark', coffee: 'mug-hot', mail: 'envelope', menu: 'bars', refresh: 'rotate',
    wand: 'wand-magic-sparkles', trash: 'trash-can', grid: 'table-cells-large',
    lock: 'lock', key: 'key', hash: 'hashtag', link: 'link', crop: 'crop-simple',
    rotate: 'rotate-right', sort: 'sort', filter: 'filter', percent: 'percent',
    scale: 'scale-balanced', diff: 'code-compare', qr: 'qrcode',
    case: 'text-height', eraser: 'eraser', external: 'arrow-up-right-from-square',
    eye: 'eye', archive: 'box-archive', wand2: 'wand-sparkles', help: 'circle-question'
  };

  function icon(name, size) {
    const cls = FA[name] || FA.grid;
    const px = size || 18;
    return '<i class="fa-solid fa-' + cls + '" style="font-size:' + px + 'px;line-height:1" aria-hidden="true"></i>';
  }

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function toast(msg) {
    const wrap = document.getElementById('toast-wrap');
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    wrap.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .25s'; }, 1900);
    setTimeout(() => t.remove(), 2300);
  }

  function fmtBytes(n) {
    if (!n && n !== 0) return '—';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 2 : 1) + ' KB';
    if (n < 1073741824) return (n / 1048576).toFixed(2) + ' MB';
    return (n / 1073741824).toFixed(2) + ' GB';
  }

  function download(data, filename, type) {
    let blob;
    if (data instanceof Blob) blob = data;
    else blob = new Blob([data], { type: type || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename || 'download';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied to clipboard');
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('Copied to clipboard'); }
      catch (err) { toast('Copy failed'); }
      ta.remove();
    }
  }

  const readText = (file) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsText(file);
  });
  const readDataURL = (file) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
  const readBuffer = (file) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsArrayBuffer(file);
  });

  function loadImage(src) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('Could not read that image'));
      img.crossOrigin = 'anonymous';
      img.src = src;
    });
  }

  function canvasBlob(canvas, type, quality) {
    return new Promise((res) => canvas.toBlob((b) => res(b), type || 'image/png', quality));
  }

  function debounce(fn, ms) {
    let t; return function (...a) { clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms || 150); };
  }

  /* ---- storage ---- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem('jk:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('jk:' + k, JSON.stringify(v)); } catch (e) {} }
  };
  function addRecent(id) {
    let r = store.get('recent', []).filter((x) => x !== id);
    r.unshift(id); r = r.slice(0, 18); store.set('recent', r);
  }
  const getRecent = () => store.get('recent', []);
  const getFavs = () => store.get('favs', []);
  function toggleFav(id) {
    let f = getFavs();
    if (f.includes(id)) f = f.filter((x) => x !== id); else f.push(id);
    store.set('favs', f);
    return f.includes(id);
  }
  const isFav = (id) => getFavs().includes(id);

  /* ---- registry ---- */
  const tools = [];
  function register(t) {
    if (!t.id || !t.cat || !t.name) throw new Error('bad tool: ' + JSON.stringify(t));
    tools.push(t);
  }
  const byId = (id) => tools.find((t) => t.id === id);
  const inCat = (c) => tools.filter((t) => t.cat === c);
  const catById = (id) => cats.find((c) => c.id === id);

  function searchTools(q) {
    q = q.trim().toLowerCase();
    if (!q) return tools.slice();
    const words = q.split(/\s+/);
    return tools
      .map((t) => {
        const hay = (t.name + ' ' + t.desc + ' ' + (t.tags || []).join(' ') + ' ' + catById(t.cat).name).toLowerCase();
        let score = 0;
        for (const w of words) {
          if (!hay.includes(w)) return null;
          if (t.name.toLowerCase().startsWith(w)) score += 3;
          else if (t.name.toLowerCase().includes(w)) score += 2;
          else score += 1;
        }
        return { t, score };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score || a.t.name.localeCompare(b.t.name))
      .map((x) => x.t);
  }

  return {
    cats, tools, register, byId, inCat, catById, searchTools,
    icon, esc, toast, fmtBytes, download, copyText, readText, readDataURL, readBuffer,
    loadImage, canvasBlob, debounce, store, addRecent, getRecent, getFavs, toggleFav, isFav,
    state: { pendingFile: null }
  };
})();
