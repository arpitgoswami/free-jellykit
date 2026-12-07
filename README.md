# Free Jellykit

**74 free browser tools for images, PDFs, data, code, text and files — no sign-up, no uploads, no server.**

[![Publish site](https://github.com/arpitgoswami/free-jellykit/actions/workflows/pages.yml/badge.svg)](https://github.com/arpitgoswami/free-jellykit/actions/workflows/pages.yml)
![tools](https://img.shields.io/badge/tools-74-3554f5)
![dependencies](https://img.shields.io/badge/runtime-vanilla%20JS-111111)
![uploads](https://img.shields.io/badge/uploads-none-12804a)

**[Open the live site →](https://arpitgoswami.github.io/free-jellykit/)**

If a tool here saves you a minute, you can [buy me a coffee](https://buymeacoffee.com/arpitgoswami) — it keeps the site free and ad-free.

Every tool runs inside the tab. Files you pick are read with the browser's File API, processed in
memory and handed back to you — they are never sent anywhere, because there is no backend to send
them to. The whole thing is a static page: HTML, CSS and plain JavaScript.

---

## Screenshots

**Dashboard** — one search box for all 74 tools, categories in the sidebar, the tools people use
most up front.

![Free Jellykit dashboard](https://arpitgoswami.github.io/free-jellykit/assets/img/home.jpg)

**Every category, browsable** — colour-coded cards, a live filter on each category page, favourites
and a ⌘K command palette.

![Tool categories](https://arpitgoswami.github.io/free-jellykit/assets/img/tools.jpg)

**A tool page** — drop a file, adjust the options on the right, the result updates as you go.

![Image compressor tool page](https://arpitgoswami.github.io/free-jellykit/assets/img/tool.jpg)

---

## What you get

- **74 working tools** across 13 categories — not links, not placeholders. Each one does the real job
  in the browser.
- **No account, no email, no limits.** Nothing to sign up to, nothing to pay for.
- **No uploads.** Images never leave your device, PDFs are rebuilt with `pdf-lib` locally, and text
  tools never touch the network.
- **Dark mode, favourites and recent tools**, kept in `localStorage` on your device.
- **⌘K / Ctrl+K search** over every tool, plus a `/` shortcut.
- **Universal drop** — drop any file on the dashboard and it opens the right tool for it.
- **Works offline** once the page has loaded, and on phones as well as desktops.
- **No trackers, no analytics, no third-party scripts** at runtime apart from the web font.

## All 74 tools

| Category | Tools |
| --- | --- |
| **Images** (10) | Image Compressor · Image Converter · Image Resizer · Image Rotator · Photo Filters · Favicon Generator · Photo Editor · Image Cropper · Screenshot Studio · EXIF Viewer & Remover |
| **PDF** (6) | Merge PDF · Split PDF · Images to PDF · PDF Page Editor · Compress PDF · PDF Viewer |
| **Data** (5) | JSON Formatter · CSV to JSON · JSON to CSV · CSV Analyzer · CSV Studio |
| **Developer** (11) | Base64 Encoder · URL Encoder · HTML Entities · Hash Generator · UUID Generator · Timestamp Converter · Regex Tester · Diff Checker · JWT Decoder · SQL Formatter · YAML to JSON |
| **Text** (13) | Word Counter · Character Counter · Text Analyzer · Case Converter · Remove Duplicate Lines · Sort Lines · Reverse Lines · Remove Empty Lines · Extract Emails · Extract URLs · Find & Replace · Lorem Ipsum Generator · Markdown Editor |
| **Design** (7) | Color Picker · Gradient Generator · Shadow Generator · Border Radius · Contrast Checker · Palette Generator · Type Scale |
| **Career** (1) | Cover Letter Builder |
| **Files** (3) | ZIP Creator · ZIP Extractor · File Type Detector |
| **Utilities** (6) | Unit Converter · Percentage Calculator · Aspect Ratio Calculator · Unix Timestamp · QR Code Generator · Scientific Calculator |
| **Business** (3) | Invoice Generator · Profit Margin Calculator · Compound Interest |
| **Social** (2) | Social Character Counter · Caption Formatter |
| **Security** (4) | Password Generator · Passphrase Generator · Random String Generator · Text Redactor |
| **Media** (3) | Audio Inspector · Video Frame Extractor · Audio Trimmer |

## How the "no upload" part actually works

| What you do | What runs it |
| --- | --- |
| Compress, crop, resize, frame, convert images | `<canvas>` + `toBlob()` in your tab |
| Read EXIF, GPS and camera tags, then strip them | a small tag parser over the JPEG bytes |
| Merge, split, rotate, sign PDFs, images → PDF | `pdf-lib` (vendored) |
| Render, read and edit PDF pages | `pdf.js` (vendored) |
| Read and write ZIPs | `JSZip` (vendored) |
| QR codes | `qrcode.js` (vendored) |
| YAML ↔ JSON | `js-yaml` (vendored) |
| Everything else | plain JavaScript |

Nothing in that list opens a network connection. You can load the page, switch off your Wi-Fi and
keep working.

## Project layout

```
index.html              the whole app shell + SEO metadata and structured data
robots.txt              crawl rules
sitemap.xml             sitemap for search engines
assets/
  styles.css            design system: tokens, layout, components, dark mode, print, mobile
  core.js               tool registry, icons, storage, file helpers, toasts
  ui.js                 shared UI pieces (panes, fields, dropzones, text tools)
  app.js                router, dashboard, category pages, tool pages, ⌘K palette, SEO per page
  tools-data.js         data tools
  tools-text.js         text tools
  tools-dev.js          developer tools
  tools-images.js       image tools
  tools-pdf.js          PDF tools
  tools-design.js       design tools
  tools-utils.js        utilities
  tools-misc.js         business, social, security, media, files, career
  tools-popular.js      the popular tools rebuilt as full workspaces
  tools-extra.js        cropper, screenshot studio, EXIF viewer, PDF viewer, ZIP extractor, redactor
  vendor/               pdf-lib, pdf.js, JSZip, js-yaml, qrcode — checked in, no CDN
  img/                  screenshots and social preview image
```

There is no build step. No bundler, no `node_modules`, no framework. Open `index.html` and it runs.

## Run it locally

```bash
git clone https://github.com/arpitgoswami/free-jellykit.git
cd free-jellykit
python3 -m http.server 8080
# then open http://localhost:8080
```

Any static file server works — `npx serve`, nginx, GitHub Pages. The PDF tools load a web worker, so
use a real server rather than opening the file with `file://`.

## How publishing works

GitHub Pages serves the `gh-pages` branch. That branch is generated, not edited by hand:

1. `main` holds this README and the workflow in `.github/workflows/pages.yml`.
2. On every push to `main` (or a manual **Run workflow**), the workflow downloads the published
   build of the site file by file, adds `.nojekyll`, and force-pushes the result to `gh-pages`.
3. Pages then serves `gh-pages` at <https://arpitgoswami.github.io/free-jellykit/>.

The workflow has an explicit file list. When a new asset is added to the site, add its path to that
list in `.github/workflows/pages.yml`, otherwise it will not be mirrored across.

## Search engine readiness

- Descriptive `<title>` and meta description, rewritten per page as you navigate.
- Canonical URL, Open Graph and Twitter card tags, plus a 1200×630 preview image.
- `WebApplication`, `WebSite`, `FAQPage` and per-tool `WebApplication` + `BreadcrumbList` structured
  data in JSON-LD.
- `robots.txt` and `sitemap.xml`, semantic headings (`h1` per page), alt text on images.
- A `<noscript>` fallback describing the tools for crawlers that do not run JavaScript.

## Credits

Built as a clean-room reimplementation of the [Jellykit](https://jellykit.site) dashboard, with an
independent tool set written from scratch for this repository. Uses
[pdf-lib](https://pdf-lib.js.org/), [PDF.js](https://mozilla.github.io/pdf.js/),
[JSZip](https://stuk.github.io/jszip/), [js-yaml](https://github.com/nodeca/js-yaml) and
[qrcode.js](https://github.com/soldair/node-qrcode), all vendored locally. Type is
[Inter](https://rsms.me/inter/) and [JetBrains Mono](https://www.jetbrains.com/lp/mono/) via Google
Fonts.
