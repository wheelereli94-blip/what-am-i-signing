// Checks the install / offline / preview files fit together. Reads files only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const html = read('index.html');
const sw = read('sw.js');
const css = read('styles.css');

function shellList() {
  const m = sw.match(/const SHELL = \[([\s\S]*?)\];/);
  assert.ok(m, 'SHELL list found in sw.js');
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
}

test('service worker precaches relative paths that exist', () => {
  const shell = shellList();
  for (const p of shell) {
    assert.ok(p.startsWith('./'), `${p} must be relative`);
    if (p === './') continue;
    assert.ok(existsSync(join(root, p)), `${p} exists`);
  }
  for (const f of readdirSync(join(root, 'js')).filter((f) => f.endsWith('.js'))) {
    assert.ok(shell.includes(`./js/${f}`), `js/${f} is precached so the app opens offline`);
  }
  for (const p of ['./', './index.html', './styles.css', './manifest.webmanifest']) assert.ok(shell.includes(p));
  assert.match(sw, /CACHE_VERSION = '[^']+'/);
});

test('service worker never handles the Gemini API', () => {
  assert.match(sw, /generativelanguage\.googleapis\.com/);
  const bypass = sw.indexOf('if (url.hostname === AI_HOST) return;');
  assert.ok(bypass > 0, 'AI host returns before any respondWith');
  assert.ok(bypass < sw.indexOf('event.respondWith('), 'bypass comes first');
  assert.ok(!/['"]\/(?!\/)/.test(sw.replace(/\/\/.*$/gm, '')), 'no root-absolute paths');
});

test('app registers the service worker with a relative path', () => {
  const app = read('js/app.js');
  assert.match(app, /serviceWorker' in navigator/);
  assert.match(app, /register\(new URL\('\.\.\/sw\.js', import\.meta\.url\)\.href\)/);
});

test('manifest is valid and its icons exist', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.start_url, './');
  assert.equal(m.scope, './');
  assert.equal(m.display, 'standalone');
  assert.ok(m.name && m.short_name);
  const accent = css.match(/--accent:\s*(#[0-9a-f]{6})/i)[1];
  assert.equal(m.theme_color.toLowerCase(), accent.toLowerCase());
  const sizes = m.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192') && sizes.includes('512x512'));
  for (const i of m.icons) assert.ok(existsSync(join(root, i.src)), `${i.src} exists`);
  assert.equal(m.share_target.method, 'GET');
  assert.ok(!m.share_target.enctype && !m.share_target.params.files, 'share target is text/url only');
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
});

test('link preview tags are present with absolute https image', () => {
  for (const tag of ['og:title', 'og:description', 'og:type', 'og:image', 'og:url']) {
    assert.ok(html.includes(`property="${tag}"`), tag);
  }
  assert.match(html, /property="og:type" content="website"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /property="og:image" content="https:\/\/[^"]+\/og-image\.png"/);
  assert.ok(existsSync(join(root, 'og-image.png')));
  const png = readFileSync(join(root, 'og-image.png'));
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
});

test('page basics: BY5 credit, photo input, safe areas, .nojekyll', () => {
  assert.match(html, /<a href="https:\/\/by5\.app\/\?utm_source=what-am-i-signing[^"]*" target="_blank" rel="noopener">Made with BY5<\/a>/);
  assert.ok(!/CREDIT LINE PLACEHOLDER/.test(html));
  assert.match(html, /id="photoFiles" type="file" accept="image\/\*/);
  assert.match(html, /id="pdfFile" type="file" accept="application\/pdf,\.pdf,image\/\*/);
  assert.match(html, /viewport-fit=cover/);
  assert.match(css, /safe-area-inset-bottom/);
  assert.ok(existsSync(join(root, '.nojekyll')));
});

test('no API key, tracker or CDN in the code', () => {
  const files = ['index.html', 'sw.js', ...readdirSync(join(root, 'js')).map((f) => `js/${f}`)];
  for (const f of files) {
    const t = read(f);
    assert.ok(!/AIza[0-9A-Za-z_-]{20,}/.test(t), `${f}: no API key`);
    assert.ok(!/googletagmanager|google-analytics|plausible|cdn\.jsdelivr|unpkg\.com|cdnjs/i.test(t), `${f}: no trackers or CDNs`);
  }
});
