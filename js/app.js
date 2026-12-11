// UI wiring. All model output is put on the page with textContent (never innerHTML).
import {
  DEFAULT_MODEL, MAX_PHOTOS, MAX_TEXT_CHARS, SEVERITY_LABELS,
  checkPdf, cleanModelId, countFlags, buildCopyText, buildFlagsShareText, formatBytes,
} from './logic.js';
import { buildRequestBody, analyzeDocument } from './gemini.js';
import { fileToBase64, shrinkPhoto } from './files.js';
import { drawFlagsCard, canvasToBlob } from './card.js';

const KEY_STORE = 'wais.apiKey';
const MODEL_STORE = 'wais.model';
const TIMEOUT_MS = 120000;

const $ = (id) => document.getElementById(id);
const el = {
  settings: $('settings'), keyStatus: $('keyStatus'), apiKey: $('apiKey'), model: $('model'),
  saveSettings: $('saveSettings'), forgetKey: $('forgetKey'), resetModel: $('resetModel'), settingsMsg: $('settingsMsg'),
  form: $('checkForm'), docText: $('docText'), charCount: $('charCount'),
  pdfFile: $('pdfFile'), pdfInfo: $('pdfInfo'), photoFiles: $('photoFiles'), thumbs: $('thumbs'),
  docType: $('docType'), role: $('role'), checkBtn: $('checkBtn'), clearBtn: $('clearBtn'),
  status: $('status'), error: $('error'), results: $('results'),
  summary: $('summary'), flagCounts: $('flagCounts'), flags: $('flags'), terms: $('terms'),
  questions: $('questions'), missingWrap: $('missingWrap'), missing: $('missing'), normal: $('normal'),
  makeCard: $('makeCard'), copyText: $('copyText'), cardArea: $('cardArea'), cardImg: $('cardImg'),
  downloadCard: $('downloadCard'), shareCard: $('shareCard'), shareMsg: $('shareMsg'),
};

const state = {
  photos: [], // { file, url }
  result: null,
  meta: null,
  cardBlob: null,
  cardUrl: '',
  controller: null,
};

// ---------- storage (key + model only) ----------
function store(k, v) {
  try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private mode */ }
}
function load(k) {
  try { return localStorage.getItem(k) || ''; } catch { return ''; }
}

function refreshKeyStatus() {
  const has = !!load(KEY_STORE);
  el.keyStatus.textContent = has ? 'Settings (key saved)' : 'Settings: add your free API key';
  el.settings.classList.toggle('needs-key', !has);
}

function initSettings() {
  el.apiKey.value = load(KEY_STORE);
  el.model.value = load(MODEL_STORE) || DEFAULT_MODEL;
  if (!load(KEY_STORE)) el.settings.open = true;
  refreshKeyStatus();

  el.saveSettings.addEventListener('click', () => {
    const key = el.apiKey.value.trim();
    const modelRaw = el.model.value.trim();
    const model = modelRaw ? cleanModelId(modelRaw) : DEFAULT_MODEL;
    if (!model) {
      el.settingsMsg.textContent = 'That model name has odd characters. Use something like "gemini-3.1-flash-lite".';
      return;
    }
    store(KEY_STORE, key);
    store(MODEL_STORE, model === DEFAULT_MODEL ? '' : model);
    el.model.value = model;
    el.settingsMsg.textContent = key ? 'Saved.' : 'Saved. No key yet, so checks will not work until you add one.';
    refreshKeyStatus();
  });
  el.forgetKey.addEventListener('click', () => {
    store(KEY_STORE, '');
    el.apiKey.value = '';
    el.settingsMsg.textContent = 'Your key was removed from this browser.';
    refreshKeyStatus();
  });
  el.resetModel.addEventListener('click', () => {
    store(MODEL_STORE, '');
    el.model.value = DEFAULT_MODEL;
    el.settingsMsg.textContent = `Model reset to ${DEFAULT_MODEL}.`;
  });
}

// ---------- input mode ----------
function currentMode() {
  return el.form.querySelector('input[name="mode"]:checked').value;
}
function showMode() {
  const mode = currentMode();
  for (const p of el.form.querySelectorAll('.panel')) p.hidden = p.dataset.mode !== mode;
}

function updateCharCount() {
  const n = el.docText.value.length;
  el.charCount.textContent = n ? `${n.toLocaleString()} characters${n > MAX_TEXT_CHARS ? ' (too long, please trim it)' : ''}` : '';
}

function showPdfInfo() {
  const f = el.pdfFile.files[0];
  if (!f) { el.pdfInfo.textContent = ''; return; }
  const problem = checkPdf(f);
  el.pdfInfo.textContent = problem || `${f.name} (${formatBytes(f.size)})`;
  el.pdfInfo.classList.toggle('bad', !!problem);
}

function renderThumbs() {
  el.thumbs.replaceChildren();
  state.photos.forEach((p, i) => {
    const li = document.createElement('li');
    const img = document.createElement('img');
    img.src = p.url;
    img.alt = `Page ${i + 1}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Remove';
    btn.setAttribute('aria-label', `Remove page ${i + 1}`);
    btn.addEventListener('click', () => {
      URL.revokeObjectURL(p.url);
      state.photos.splice(i, 1);
      renderThumbs();
    });
    const cap = document.createElement('span');
    cap.textContent = `Page ${i + 1}`;
    li.append(img, cap, btn);
    el.thumbs.append(li);
  });
}

function addPhotos() {
  const files = [...el.photoFiles.files].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(f.name));
  el.photoFiles.value = '';
  let skipped = 0;
  for (const f of files) {
    if (state.photos.length >= MAX_PHOTOS) { skipped++; continue; }
    state.photos.push({ file: f, url: URL.createObjectURL(f) });
  }
  renderThumbs();
  if (skipped) showError(`Only ${MAX_PHOTOS} photos can be checked at once. ${skipped} were left out. For longer documents, try a PDF.`);
  else hideError();
}

// ---------- messages ----------
function showError(msg) {
  el.error.textContent = msg;
  el.error.hidden = false;
}
function hideError() {
  el.error.hidden = true;
  el.error.textContent = '';
}
function setBusy(busy, msg = '') {
  el.checkBtn.disabled = busy;
  el.checkBtn.textContent = busy ? 'Checking...' : 'Check this document';
  el.status.textContent = msg;
  el.form.setAttribute('aria-busy', busy ? 'true' : 'false');
}

// ---------- results ----------
function li(text) {
  const n = document.createElement('li');
  n.textContent = text;
  return n;
}

function renderResults(r) {
  el.summary.textContent = r.summary;

  const c = countFlags(r.red_flags);
  el.flagCounts.textContent = r.red_flags.length
    ? `${c.high} high, ${c.medium} medium, ${c.low} low`
    : '';
  el.flags.replaceChildren();
  if (!r.red_flags.length) {
    el.flags.append(li('No red flags found. Still read it carefully before you sign.'));
    el.flags.classList.add('empty');
  } else {
    el.flags.classList.remove('empty');
    for (const f of r.red_flags) {
      const item = document.createElement('li');
      item.className = `flag sev-${f.severity}`;
      const head = document.createElement('div');
      head.className = 'flag-head';
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = SEVERITY_LABELS[f.severity];
      const title = document.createElement('strong');
      title.textContent = f.title || 'Red flag';
      head.append(badge, title);
      item.append(head);
      if (f.quote) {
        const q = document.createElement('blockquote');
        q.textContent = `"${f.quote}"`;
        item.append(q);
      }
      if (f.why) {
        const p = document.createElement('p');
        p.textContent = f.why;
        item.append(p);
      }
      el.flags.append(item);
    }
  }
  el.makeCard.disabled = !r.red_flags.length;

  el.terms.replaceChildren();
  if (!r.key_terms.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 3;
    td.textContent = 'No key terms were found.';
    tr.append(td);
    el.terms.append(tr);
  }
  for (const k of r.key_terms) {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = k.term || k.category;
    const cat = document.createElement('span');
    cat.className = 'cat';
    cat.textContent = k.category;
    th.append(document.createElement('br'), cat);
    const td1 = document.createElement('td');
    td1.textContent = k.detail;
    const td2 = document.createElement('td');
    td2.className = 'quote';
    td2.textContent = k.quote ? `"${k.quote}"` : '-';
    tr.append(th, td1, td2);
    el.terms.append(tr);
  }

  const fill = (list, items, emptyText) => {
    list.replaceChildren();
    if (!items.length) list.append(li(emptyText));
    else for (const t of items) list.append(li(t));
  };
  fill(el.questions, r.questions, 'No questions were suggested.');
  fill(el.normal, r.looks_normal, 'Nothing was listed here.');
  el.missingWrap.hidden = !r.missing_or_unclear.length;
  fill(el.missing, r.missing_or_unclear, '');

  el.results.hidden = false;
  el.results.focus();
  el.results.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetCard() {
  if (state.cardUrl) URL.revokeObjectURL(state.cardUrl);
  state.cardUrl = '';
  state.cardBlob = null;
  el.cardImg.removeAttribute('src');
  el.cardArea.hidden = true;
  el.shareCard.hidden = true;
  el.shareMsg.textContent = '';
}

async function makeCard() {
  if (!state.result) return;
  resetCard();
  try {
    const canvas = drawFlagsCard(state.result.red_flags, state.meta.docType);
    state.cardBlob = await canvasToBlob(canvas);
    state.cardUrl = URL.createObjectURL(state.cardBlob);
    el.cardImg.src = state.cardUrl;
    el.cardArea.hidden = false;
    const file = new File([state.cardBlob], 'watch-out-for-this.png', { type: 'image/png' });
    el.shareCard.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
  } catch (e) {
    el.shareMsg.textContent = e.message || 'Could not make the image.';
  }
}

function downloadCard() {
  if (!state.cardUrl) return;
  const a = document.createElement('a');
  a.href = state.cardUrl;
  a.download = 'watch-out-for-this.png';
  document.body.append(a);
  a.click();
  a.remove();
}

async function shareCard() {
  if (!state.cardBlob) return;
  const file = new File([state.cardBlob], 'watch-out-for-this.png', { type: 'image/png' });
  try {
    await navigator.share({
      files: [file],
      title: 'Watch out for this',
      text: buildFlagsShareText(state.result.red_flags),
    });
    el.shareMsg.textContent = '';
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    el.shareMsg.textContent = 'Sharing did not work here. Use "Download image" instead.';
  }
}

async function copyText() {
  if (!state.result) return;
  const text = buildCopyText(state.result, state.meta);
  try {
    await navigator.clipboard.writeText(text);
    el.shareMsg.textContent = 'Copied. You can paste it anywhere.';
  } catch {
    // Fallback for browsers without clipboard access
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    el.shareMsg.textContent = ok ? 'Copied. You can paste it anywhere.' : 'Could not copy. Your browser blocked it.';
  }
}

// ---------- check ----------
async function gatherInput() {
  const mode = currentMode();
  const base = { docType: el.docType.value, role: el.role.value };
  if (mode === 'text') {
    const text = el.docText.value.trim();
    if (!text) throw new Error('Paste the document text first.');
    if (text.length < 40) throw new Error('That is very short. Paste the whole document so it can be checked.');
    if (text.length > MAX_TEXT_CHARS) throw new Error('That text is too long. Paste the most important parts, or upload a PDF.');
    return { ...base, text };
  }
  if (mode === 'pdf') {
    const f = el.pdfFile.files[0];
    const problem = checkPdf(f);
    if (problem) throw new Error(problem);
    setBusy(true, 'Reading your PDF...');
    return { ...base, pdfBase64: await fileToBase64(f) };
  }
  if (!state.photos.length) throw new Error('Add at least one photo of the document.');
  const images = [];
  for (let i = 0; i < state.photos.length; i++) {
    setBusy(true, `Getting photo ${i + 1} of ${state.photos.length} ready...`);
    images.push(await shrinkPhoto(state.photos[i].file));
  }
  return { ...base, images };
}

async function onSubmit(ev) {
  ev.preventDefault();
  hideError();
  const apiKey = el.apiKey.value.trim() || load(KEY_STORE);
  if (!apiKey) {
    el.settings.open = true;
    el.apiKey.focus();
    showError('Add your free API key in Settings first, then press Save.');
    return;
  }
  setBusy(true, 'Getting ready...');
  state.controller = new AbortController();
  const timer = setTimeout(() => state.controller && state.controller.abort(), TIMEOUT_MS);
  try {
    const input = await gatherInput();
    setBusy(true, 'Reading your document... this can take up to a minute.');
    const body = buildRequestBody(input);
    const result = await analyzeDocument({
      apiKey,
      model: cleanModelId(el.model.value) || DEFAULT_MODEL,
      body,
      signal: state.controller.signal,
    });
    state.result = result;
    state.meta = { docType: input.docType, role: input.role };
    resetCard();
    renderResults(result);
    setBusy(false, 'Done. Results are below.');
  } catch (e) {
    setBusy(false, '');
    showError(e && e.message ? e.message : 'Something went wrong. Please try again.');
    if (e && e.kind === 'key') el.settings.open = true;
  } finally {
    clearTimeout(timer);
    state.controller = null;
  }
}

function clearAll() {
  if (state.controller) state.controller.abort();
  el.docText.value = '';
  el.pdfFile.value = '';
  el.photoFiles.value = '';
  for (const p of state.photos) URL.revokeObjectURL(p.url);
  state.photos = [];
  renderThumbs();
  state.result = null;
  state.meta = null;
  resetCard();
  el.results.hidden = true;
  for (const n of [el.summary, el.flagCounts]) n.textContent = '';
  for (const n of [el.flags, el.terms, el.questions, el.missing, el.normal]) n.replaceChildren();
  el.docType.selectedIndex = 0;
  el.role.selectedIndex = 0;
  el.form.querySelector('input[name="mode"][value="text"]').checked = true;
  showMode();
  updateCharCount();
  showPdfInfo();
  hideError();
  setBusy(false, 'Cleared.');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- start ----------
initSettings();
showMode();
for (const r of el.form.querySelectorAll('input[name="mode"]')) r.addEventListener('change', () => { hideError(); showMode(); });
el.docText.addEventListener('input', updateCharCount);
el.pdfFile.addEventListener('change', showPdfInfo);
el.photoFiles.addEventListener('change', addPhotos);
el.form.addEventListener('submit', onSubmit);
el.clearBtn.addEventListener('click', clearAll);
el.makeCard.addEventListener('click', makeCard);
el.downloadCard.addEventListener('click', downloadCard);
el.shareCard.addEventListener('click', shareCard);
el.copyText.addEventListener('click', copyText);
