/* Text tools */
(function () {
  const { register, esc, download, copyText } = JK;
  const { section, field, checkRow } = UI;

  function splitWords(t) { return t.trim() ? t.trim().split(/\s+/) : []; }
  function sentences(t) { return (t.match(/[^.!?…]+[.!?…]+(\s|$)|[^.!?…]+$/g) || []).filter((s) => s.trim()); }
  function paragraphs(t) { return t.split(/\n\s*\n/).filter((p) => p.trim()); }

  function liveStats(root, o) {
    UI.shell(root,
      '<div class="stat-grid" data-stats></div>' +
      '<div class="pane"><div class="pane-head"><span>Text</span><div class="grow">' +
        (o.sample ? '<button class="btn btn-sm" data-sample>Sample</button>' : '') +
        '<button class="btn btn-sm" data-copy>Copy</button><button class="btn btn-sm" data-clear>Clear</button></div></div>' +
      '<div class="pane-body"><textarea class="editor plain" data-in spellcheck="false" placeholder="' + esc(o.placeholder || 'Type or paste text…') + '"></textarea></div>' +
      '<div class="pane-foot"><span class="local-note">Counts update as you type</span></div></div>',
      o.side || '');
    const inp = root.querySelector('[data-in]');
    const tiles = root.querySelector('[data-stats]');
    function update() {
      const data = o.compute(inp.value);
      tiles.innerHTML = data.map((d) => '<div class="stat-tile"><div class="st-k">' + esc(d[0]) + '</div><div class="st-v">' + esc(d[1]) + '</div></div>').join('');
      if (o.after) o.after(inp.value);
    }
    inp.addEventListener('input', JK.debounce(update, 80));
    const s = root.querySelector('[data-sample]');
    if (s) s.onclick = () => { inp.value = o.sample; update(); };
    root.querySelector('[data-copy]').onclick = () => copyText(inp.value);
    root.querySelector('[data-clear]').onclick = () => { inp.value = ''; update(); inp.focus(); };
    update();
    o.extraEls && o.extraEls(root, inp, update);
  }

  register({
    id: 'word-counter', cat: 'text', name: 'Word Counter', desc: 'Count words, characters, sentences and reading time as you type.', tags: ['word count', 'words', 'count'], featured: true,
    render(root) {
      liveStats(root, {
        placeholder: 'Paste an essay, a post, anything…',
        sample: 'Free Jellykit runs entirely in your browser. That means your files never leave your device, and every tool keeps working offline once the page has loaded.',
        compute(t) {
          const w = splitWords(t);
          const chars = t.length;
          return [
            ['Words', w.length.toLocaleString()],
            ['Characters', chars.toLocaleString()],
            ['Sentences', sentences(t).length.toLocaleString()],
            ['Paragraphs', paragraphs(t).length.toLocaleString()],
            ['Reading time', Math.max(1, Math.ceil(w.length / 200)) + ' min'],
            ['Speaking time', Math.max(1, Math.ceil(w.length / 130)) + ' min']
          ];
        },
        side: section('Details', '<p class="hint">Reading time assumes 200 words per minute, speaking 130. Longest word and average word length are measured on the text above.</p><div data-longest class="hint mt-12"></div>')
      });
      const inp = root.querySelector('[data-in]');
      inp.addEventListener('input', JK.debounce(() => {
        const w = splitWords(inp.value);
        const longest = w.slice().sort((a, b) => b.length - a.length)[0] || '—';
        const avg = w.length ? Math.round((w.join('').length / w.length) * 10) / 10 : 0;
        root.querySelector('[data-longest]').innerHTML = 'Longest word: <b>' + esc(longest) + '</b><br>Average word: <b>' + avg + '</b> characters';
      }, 120));
    }
  });

  register({
    id: 'character-counter', cat: 'text', name: 'Character Counter', desc: 'Characters with and without spaces, lines and UTF-8 bytes.', tags: ['characters', 'count', 'bytes', 'length'],
    render(root) {
      liveStats(root, {
        placeholder: 'Paste text to measure it…',
        sample: 'The quick brown fox jumps over the lazy dog. 🦊',
        compute(t) {
          const bytes = new TextEncoder().encode(t).length;
          return [
            ['Characters', t.length.toLocaleString()],
            ['Without spaces', t.replace(/\s/g, '').length.toLocaleString()],
            ['Words', splitWords(t).length.toLocaleString()],
            ['Lines', (t ? t.split('\n').length : 0).toLocaleString()],
            ['Bytes (UTF-8)', bytes.toLocaleString()],
            ['Tweets (280)', (t.length ? Math.ceil(t.length / 280) : 0).toString()]
          ];
        }
      });
    }
  });

  register({
    id: 'text-analyzer', cat: 'text', name: 'Text Analyzer', desc: 'Words, sentences, paragraphs, reading time and top keywords.', tags: ['analyze', 'readability', 'keywords', 'stats'],
    render(root) {
      liveStats(root, {
        placeholder: 'Paste text for a full readout…',
        compute(t) {
          const w = splitWords(t);
          const s = sentences(t).length;
          const avg = s ? Math.round((w.length / s) * 10) / 10 : 0;
          return [
            ['Words', w.length.toLocaleString()],
            ['Sentences', s.toLocaleString()],
            ['Avg words / sentence', String(avg)],
            ['Paragraphs', paragraphs(t).length.toLocaleString()],
            ['Reading time', Math.max(1, Math.ceil(w.length / 200)) + ' min'],
            ['Unique words', new Set(w.map((x) => x.toLowerCase().replace(/[^\w']/g, ''))).size.toLocaleString()]
          ];
        },
        side: section('Top words', '<div data-top class="hint">Add some text to see the most frequent words.</div>')
      });
      const inp = root.querySelector('[data-in]');
      const stop = new Set('the a an and or of to in on for with is are was were be been it this that as at by from its their his her they we you your our not but if then than so'.split(' '));
      inp.addEventListener('input', JK.debounce(() => {
        const counts = {};
        splitWords(inp.value).forEach((w) => {
          const k = w.toLowerCase().replace(/[^\w']/g, '');
          if (!k || k.length < 3 || stop.has(k)) return;
          counts[k] = (counts[k] || 0) + 1;
        });
        const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 10);
        root.querySelector('[data-top]').innerHTML = top.length
          ? top.map((x) => '<div class="stat-row"><span>' + esc(x[0]) + '</span><b>' + x[1] + '</b></div>').join('')
          : 'Add some text to see the most frequent words.';
      }, 150));
    }
  });

  register({
    id: 'case-converter', cat: 'text', name: 'Case Converter', desc: 'UPPER, lower, Title, Sentence, camel, snake and kebab case.', tags: ['case', 'uppercase', 'lowercase', 'camel', 'snake', 'title'],
    render(root) {
      UI.textTool(root, {
        inLabel: 'Text',
        outLabel: 'Converted',
        filename: 'converted.txt',
        placeholder: 'Paste text to change its case…',
        sample: 'the quick brown Fox jumps over the lazy dog',
        side: section('Case',
          field('Convert to', '<select class="select" data-mode>' +
            '<option value="upper">UPPERCASE</option>' +
            '<option value="lower">lowercase</option>' +
            '<option value="title">Title Case</option>' +
            '<option value="sentence">Sentence case</option>' +
            '<option value="camel">camelCase</option>' +
            '<option value="pascal">PascalCase</option>' +
            '<option value="snake">snake_case</option>' +
            '<option value="kebab">kebab-case</option>' +
            '<option value="constant">CONSTANT_CASE</option>' +
            '<option value="alternate">aLtErNaTiNg</option>' +
          '</select>')) +
          section('About', '<p class="hint">Word separators (spaces, dashes, underscores) are normalised for programming cases.</p>'),
        read: (r) => ({ mode: r.querySelector('[data-mode]').value }),
        run(text, o) {
          if (!text) return { value: '', msg: '' };
          const words = text.trim().split(/[\s_\-]+/).filter(Boolean);
          const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
          let v = text;
          switch (o.mode) {
            case 'upper': v = text.toUpperCase(); break;
            case 'lower': v = text.toLowerCase(); break;
            case 'title': v = text.replace(/\S+/g, cap); break;
            case 'sentence': v = text.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, (m) => m.toUpperCase()); break;
            case 'camel': v = words.map((w, i) => i ? cap(w) : w.toLowerCase()).join(''); break;
            case 'pascal': v = words.map(cap).join(''); break;
            case 'snake': v = words.map((w) => w.toLowerCase()).join('_'); break;
            case 'kebab': v = words.map((w) => w.toLowerCase()).join('-'); break;
            case 'constant': v = words.map((w) => w.toUpperCase()).join('_'); break;
            case 'alternate': v = text.split('').map((c, i) => i % 2 ? c.toUpperCase() : c.toLowerCase()).join(''); break;
          }
          return { value: v, msg: words.length + ' words converted' };
        }
      });
    }
  });

  register({
    id: 'remove-duplicate-lines', cat: 'text', name: 'Remove Duplicate Lines', desc: 'Keep the first occurrence of every repeated line.', tags: ['duplicate', 'lines', 'dedupe', 'unique'],
    render(root) {
      UI.textTool(root, {
        inLabel: 'Lines',
        outLabel: 'Unique lines',
        filename: 'unique.txt',
        placeholder: 'One item per line…',
        sample: 'apple\nbanana\napple\ncherry\nBanana\napple',
        side: section('Options',
          checkRow('Ignore case and whitespace', 'data-ci') +
          checkRow('Trim each line', 'data-trim checked') +
          checkRow('Sort the result', 'data-sort')) +
          section('About', '<p class="hint">Blank lines are kept only if the input has them.</p>'),
        read: (r) => ({ ci: r.querySelector('[data-ci]').checked, trim: r.querySelector('[data-trim]').checked, sort: r.querySelector('[data-sort]').checked }),
        run(text, o) {
          if (!text) return { value: '', msg: '' };
          let lines = text.split('\n');
          if (o.trim) lines = lines.map((l) => l.trim());
          const seen = new Set();
          const out = [];
          lines.forEach((l) => {
            const key = o.ci ? l.toLowerCase() : l;
            if (seen.has(key)) return;
            seen.add(key); out.push(l);
          });
          if (o.sort) out.sort((a, b) => a.localeCompare(b));
          return { value: out.join('\n'), msg: (lines.length - out.length) + ' duplicate(s) removed' };
        }
      });
    }
  });

  register({
    id: 'sort-lines', cat: 'text', name: 'Sort Lines', desc: 'Alphabetical, natural, numeric or by length.', tags: ['sort', 'alphabetical', 'lines', 'order'],
    render(root) {
      UI.textTool(root, {
        inLabel: 'Lines',
        outLabel: 'Sorted',
        filename: 'sorted.txt',
        placeholder: 'One item per line…',
        sample: 'item 10\nItem 2\nbanana\nApple\nitem 1',
        side: section('Sorting',
          field('Order', '<select class="select" data-order>' +
            '<option value="asc">A → Z</option><option value="desc">Z → A</option>' +
            '<option value="natural">Natural (item 2 before item 10)</option>' +
            '<option value="numeric">Numeric</option><option value="length">Shortest first</option></select>') +
          checkRow('Case sensitive', 'data-cs') +
          checkRow('Remove duplicates', 'data-dedupe') +
          checkRow('Reverse at the end', 'data-reverse')) +
          section('About', '<p class="hint">Natural sorting understands numbers inside text.</p>'),
        read: (r) => ({ order: r.querySelector('[data-order]').value, cs: r.querySelector('[data-cs]').checked, dedupe: r.querySelector('[data-dedupe]').checked, reverse: r.querySelector('[data-reverse]').checked }),
        run(text, o) {
          if (!text) return { value: '', msg: '' };
          let lines = text.split('\n');
          if (o.dedupe) lines = Array.from(new Set(lines));
          const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: o.cs ? 'variant' : 'base' });
          lines.sort((a, b) => {
            if (o.order === 'numeric') return (parseFloat(a) || 0) - (parseFloat(b) || 0);
            if (o.order === 'length') return a.length - b.length || collator.compare(a, b);
            if (o.order === 'natural') return collator.compare(a, b);
            return o.cs ? (a < b ? -1 : a > b ? 1 : 0) : a.localeCompare(b);
          });
          if (o.order === 'desc') lines.reverse();
          if (o.reverse) lines.reverse();
          return { value: lines.join('\n'), msg: lines.length + ' lines' };
        }
      });
    }
  });

  register({
    id: 'reverse-lines', cat: 'text', name: 'Reverse Lines', desc: 'Flip the order of lines, or reverse every line.', tags: ['reverse', 'lines', 'flip'],
    render(root) {
      UI.textTool(root, {
        inLabel: 'Lines',
        outLabel: 'Reversed',
        filename: 'reversed.txt',
        placeholder: 'One item per line…',
        sample: 'first\nsecond\nthird\nfourth',
        side: section('Mode',
          field('Reverse', '<select class="select" data-mode><option value="order">Line order</option><option value="chars">Characters in each line</option><option value="both">Both</option></select>')) +
          section('About', '<p class="hint">Line order keeps blank lines exactly where they were.</p>'),
        read: (r) => ({ mode: r.querySelector('[data-mode]').value }),
        run(text, o) {
          if (!text) return { value: '', msg: '' };
          let lines = text.split('\n');
          if (o.mode === 'order' || o.mode === 'both') lines.reverse();
          if (o.mode === 'chars' || o.mode === 'both') lines = lines.map((l) => l.split('').reverse().join(''));
          return { value: lines.join('\n'), msg: lines.length + ' lines' };
        }
      });
    }
  });

  register({
    id: 'remove-empty-lines', cat: 'text', name: 'Remove Empty Lines', desc: 'Delete blank lines and tidy up extra whitespace.', tags: ['blank', 'empty', 'lines', 'clean'],
    render(root) {
      UI.textTool(root, {
        inLabel: 'Text',
        outLabel: 'Cleaned',
        filename: 'cleaned.txt',
        placeholder: 'Text with blank lines…',
        sample: 'first paragraph\n\n\nsecond paragraph\n   \nthird paragraph',
        side: section('Options',
          checkRow('Also trim trailing spaces', 'data-trim checked') +
          checkRow('Collapse extra blank lines', 'data-collapse')) +
          section('About', '<p class="hint">Lines that contain only spaces count as empty.</p>'),
        read: (r) => ({ trim: r.querySelector('[data-trim]').checked, collapse: r.querySelector('[data-collapse]').checked }),
        run(text, o) {
          if (!text) return { value: '', msg: '' };
          let lines = text.split('\n');
          if (o.trim) lines = lines.map((l) => l.replace(/\s+$/, ''));
          lines = lines.filter((l) => l.trim() !== '');
          if (o.collapse) lines = lines.filter((l, i) => !(i && l === '' && lines[i - 1] === ''));
          return { value: lines.join('\n'), msg: lines.length + ' non-empty lines' };
        }
      });
    }
  });

  register({
    id: 'extract-emails', cat: 'text', name: 'Extract Emails', desc: 'Find every email address in a block of text.', tags: ['email', 'extract', 'contacts'],
    render(root) {
      UI.textTool(root, {
        inLabel: 'Text',
        outLabel: 'Email addresses',
        filename: 'emails.txt',
        placeholder: 'Paste text containing emails…',
        sample: 'Contact ada@example.com or lin@studio.io for details. Billing: billing@jellykit.site.',
        side: section('Options',
          checkRow('Remove duplicates', 'data-uniq checked') +
          checkRow('Sort alphabetically', 'data-sort')) +
          section('About', '<p class="hint">Matches standard addresses, including plus tags and subdomains.</p>'),
        read: (r) => ({ uniq: r.querySelector('[data-uniq]').checked, sort: r.querySelector('[data-sort]').checked }),
        run(text, o) {
          const found = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
          let list = o.uniq ? Array.from(new Set(found.map((e) => e.toLowerCase()))) : found;
          if (o.sort) list.sort((a, b) => a.localeCompare(b));
          return { value: list.join('\n'), msg: list.length + ' address(es) found' };
        }
      });
    }
  });

  register({
    id: 'extract-urls', cat: 'text', name: 'Extract URLs', desc: 'Pull every link out of text, notes or a chat log.', tags: ['url', 'links', 'extract'],
    render(root) {
      UI.textTool(root, {
        inLabel: 'Text',
        outLabel: 'Links',
        filename: 'links.txt',
        placeholder: 'Paste text containing links…',
        sample: 'Read https://jellykit.site/tools/ and www.example.com/docs, or email hello@example.com.',
        side: section('Options',
          checkRow('Include www. links', 'data-www checked') +
          checkRow('Remove duplicates', 'data-uniq checked') +
          checkRow('Strip trailing punctuation', 'data-punct checked')) +
          section('About', '<p class="hint">Only http(s) and www links are collected.</p>'),
        read: (r) => ({ www: r.querySelector('[data-www]').checked, uniq: r.querySelector('[data-uniq]').checked, punct: r.querySelector('[data-punct]').checked }),
        run(text, o) {
          let rx = o.www ? /(https?:\/\/|www\.)[^\s<>"'`]+/gi : /https?:\/\/[^\s<>"'`]+/gi;
          let list = text.match(rx) || [];
          if (o.punct) list = list.map((u) => u.replace(/[.,;:!?)\]]+$/, ''));
          if (o.uniq) list = Array.from(new Set(list));
          return { value: list.join('\n'), msg: list.length + ' link(s) found' };
        }
      });
    }
  });

  register({
    id: 'find-replace', cat: 'text', name: 'Find & Replace', desc: 'Replace text, with regex and case options.', tags: ['find', 'replace', 'regex', 'search'],
    render(root) {
      UI.textTool(root, {
        inLabel: 'Text',
        outLabel: 'Result',
        filename: 'replaced.txt',
        placeholder: 'Paste the text you want to edit…',
        sample: 'The cat sat on the mat. Another cat watched.',
        side: section('Find & replace',
          field('Find', '<input class="input" data-find placeholder="cat">') +
          field('Replace with', '<input class="input" data-repl placeholder="dog">') +
          checkRow('Treat find as a regular expression', 'data-regex') +
          checkRow('Case sensitive', 'data-case') +
          checkRow('Replace all occurrences', 'data-all checked')) +
          section('About', '<p class="hint">Leave the replacement empty to delete matches.</p>'),
        read: (r) => ({ find: r.querySelector('[data-find]').value, repl: r.querySelector('[data-repl]').value, regex: r.querySelector('[data-regex]').checked, cs: r.querySelector('[data-case]').checked, all: r.querySelector('[data-all]').checked }),
        run(text, o) {
          if (!o.find) return { value: text, msg: text ? 'Enter something to find.' : '' };
          try {
            const rx = o.regex ? new RegExp(o.find, 'g' + (o.cs ? '' : 'i')) : new RegExp(o.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), o.all ? 'g' + (o.cs ? '' : 'i') : (o.cs ? '' : 'i'));
            const count = (text.match(rx) || []).length;
            const value = o.all ? text.replace(rx, o.repl) : text.replace(rx, o.repl);
            return { value, msg: count + ' match(es) replaced' };
          } catch (e) { return { value: '', msg: 'Regex error — ' + e.message, error: true }; }
        }
      });
      root.querySelectorAll('[data-find],[data-repl]').forEach((el) => {
        el.addEventListener('input', () => { const ev = new Event('input'); root.querySelector('[data-in]').dispatchEvent(ev); });
      });
    }
  });

  register({
    id: 'lorem-ipsum', cat: 'text', name: 'Lorem Ipsum Generator', desc: 'Sample paragraphs, sentences or words for mockups.', tags: ['lorem', 'ipsum', 'placeholder', 'dummy text'],
    render(root) {
      const words = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(' ');
      function sentence(n) {
        const out = [];
        for (let i = 0; i < n; i++) out.push(words[Math.floor(Math.random() * words.length)]);
        const s = out.join(' ');
        return s.charAt(0).toUpperCase() + s.slice(1) + '.';
      }
      function generate(count, unit, classic) {
        if (unit === 'words') {
          let out = [];
          for (let i = 0; i < count; i++) out.push(words[i % words.length]);
          if (classic) out = 'lorem ipsum dolor sit amet'.split(' ').concat(out).slice(0, count);
          return out.join(' ');
        }
        const blocks = [];
        if (unit === 'sentences') {
          for (let i = 0; i < count; i++) blocks.push(sentence(8 + Math.floor(Math.random() * 8)));
          return blocks.join(' ');
        }
        for (let p = 0; p < count; p++) {
          const ss = [];
          for (let i = 0; i < 4 + Math.floor(Math.random() * 3); i++) ss.push(sentence(7 + Math.floor(Math.random() * 8)));
          blocks.push(ss.join(' '));
        }
        return blocks.join('\n\n');
      }
      UI.shell(root,
        '<div class="pane"><div class="pane-head"><span>Generated text</span><div class="grow"><button class="btn btn-sm" data-copy>Copy</button><button class="btn btn-sm" data-dl>Download</button></div></div>' +
        '<div class="pane-body"><textarea class="editor plain" data-out style="min-height:440px"></textarea></div>' +
        '<div class="pane-foot"><span data-msg class="hint"></span></div></div>',
        section('Generator',
          field('Amount', '<input class="input" type="number" min="1" max="200" value="3" data-count>') +
          field('Unit', '<select class="select" data-unit><option value="paragraphs">Paragraphs</option><option value="sentences">Sentences</option><option value="words">Words</option></select>') +
          checkRow('Start with “Lorem ipsum dolor sit amet”', 'data-classic checked') +
          '<button class="btn btn-primary mt-12" data-gen style="width:100%">Generate</button>') +
          section('About', '<p class="hint">Generated locally with a classic Latin word list. Regenerate as often as you like.</p>')
      );
      const out = root.querySelector('[data-out]');
      function gen() {
        const count = Math.max(1, Math.min(200, Number(root.querySelector('[data-count]').value) || 3));
        const unit = root.querySelector('[data-unit]').value;
        const classic = root.querySelector('[data-classic]').checked;
        let text = generate(count, unit, classic);
        if (classic && unit !== 'words') {
          const first = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ';
          text = first + text.charAt(0).toUpperCase() + text.slice(1);
        }
        out.value = text;
        root.querySelector('[data-msg]').textContent = count + ' ' + unit + ' · ' + text.split(/\s+/).length + ' words';
      }
      root.querySelector('[data-gen]').onclick = gen;
      root.querySelector('[data-copy]').onclick = () => copyText(out.value);
      root.querySelector('[data-dl]').onclick = () => download(out.value, 'lorem-ipsum.txt');
      gen();
    }
  });
})();
