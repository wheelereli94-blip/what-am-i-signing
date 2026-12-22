// UI wiring. All model output is put on the page with textContent (never innerHTML).
import {
  DEFAULT_MODEL, MAX_PHOTOS, MAX_TEXT_CHARS, SEVERITY_LABELS,
  checkPdf, cleanModelId, countFlags, buildCopyText, buildFlagsShareText, formatBytes,
  appHomeUrl, pickShareMethod, readSharedText, isImageFile, photoOpenError,
  GRADE_LABELS, REWRITE_LABEL, FAVORS_LABELS, normalizeCompareResult, buildCompareCopyText, countFavors, normalizeResult,
} from './logic.js';
import { SAMPLE_DOC_TEXT, SAMPLE_RAW } from './sample.js';
import { buildRequestBody, buildCompareBody, analyzeDocument } from './gemini.js';
import { compareTexts, diffForPrompt, MAX_COMPARE_CHARS } from './diff.js';
import { MAINE_LEASE_CHECKLIST, MAINE_NOTE, showMaineChecklist, maineChecklistText } from './maine.js';
import { applyBy5Cta } from './cta.js';
import { fileToBase64, shrinkPhoto } from './files.js';
import { drawFlagsCard, canvasToBlob } from './card.js';
import * as past from './history.js';
import { reportMailto } from './report-link.js';
import { by5SignupLink } from './by5-link.js';
import { CONFIG } from './config.js';
import { track, trackResult, trackShare, countBucket } from './track.js';
import { errorCategory } from './errors.js';
import { referralUrl } from './referral.js';
import { setupEmbed, postEmbedResult } from './embed.js';
import { keyOrFreeTries, freeTriesOn } from './freetries.js';
import { openKeyHelp } from './keyhelp.js';
import { setupExtras, sendToWebhook, trackKeySaved } from './extras.js';

const KEY_STORE = 'wais.apiKey';
const MODEL_STORE = 'wais.model';
const TIMEOUT_MS = 120000;
const CARD_NAME = 'watch-out-for-this.png';
// Share links point at the public app with referral tags (no details about the sharer).
const APP_URL = appHomeUrl(location.href) ? referralUrl(appHomeUrl(location.href), CONFIG.app) : '';

// localStorage can throw (private mode, blocked storage). Fall back to memory for this visit.
const storage = (() => {
  try {
    const t = '__wais_test__';
    localStorage.setItem(t, '1');
    localStorage.removeItem(t);
    return localStorage;
  } catch {
    const m = new Map();
    return {
      getItem: (k) => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => { m.set(k, String(v)); },
      removeItem: (k) => { m.delete(k); },
    };
  }
})();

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
  downloadCard: $('downloadCard'), shareBtn: $('shareBtn'), shareMsg: $('shareMsg'),
  history: $('history'), historyTitle: $('historyTitle'), historyOn: $('historyOn'), historyEmpty: $('historyEmpty'),
  historyList: $('historyList'), clearHistory: $('clearHistory'), historyMsg: $('historyMsg'),
  installRow: $('installRow'), installBtn: $('installBtn'), iosHint: $('iosHint'),
  reportResult: $('reportResult'), by5Result: $('by5Result'),
  gradeBox: $('gradeBox'), gradeLetter: $('gradeLetter'), gradeLabel: $('gradeLabel'), gradeReason: $('gradeReason'),
  maineRow: $('maineRow'), maineToggle: $('maineToggle'), maineBox: $('maineBox'), maineList: $('maineList'),
  maineNote: $('maineNote'), maineCopy: $('maineCopy'),
  compareA: $('compareA'), compareB: $('compareB'), compareAFile: $('compareAFile'), compareBFile: $('compareBFile'),
  compareCount: $('compareCount'), compareResults: $('compareResults'), compareCounts: $('compareCounts'),
  compareSummary: $('compareSummary'), compareChanges: $('compareChanges'), compareQuestions: $('compareQuestions'),
  compareDiff: $('compareDiff'), compareCopy: $('compareCopy'), compareMsg: $('compareMsg'), reportCompare: $('reportCompare'),
};

// Play AI content policy: "Report this result" opens an email draft. It never includes the
// document, its text or the AI's quotes from it, only what the person chooses to type.
const REPORT_HREF = reportMailto('What Am I Signing?');
el.reportResult.href = REPORT_HREF;
// One short BY5 line under the results, for contractors. Its link says only which tool and spot.
el.by5Result.href = by5SignupLink('what-am-i-signing', 'result');
applyBy5Cta($('by5-cta-text'), CONFIG);
el.reportCompare.href = REPORT_HREF;

const state = {
  photos: [], // { file, url }
  result: null,
  meta: null,
  cardBlob: null,
  cardUrl: '',
  cardJob: 0,
  controller: null,
  compare: null, // { result, diff, meta }
};

// ---------- storage (key + model; history lives in history.js) ----------
function store(k, v) {
  try { if (v) storage.setItem(k, v); else storage.removeItem(k); } catch { /* private mode */ }
}
function load(k) {
  try { return storage.getItem(k) || ''; } catch { return ''; }
}

function refreshKeyStatus() {
  const has = !!load(KEY_STORE);
  el.keyStatus.textContent = has ? 'Settings (key saved)' : freeTriesOn() ? 'Settings' : 'Settings: add your free API key';
  el.settings.classList.toggle('needs-key', !has && !freeTriesOn());
  $('keyHint').hidden = Boolean(keyOrFreeTries(load(KEY_STORE)));
}

function initSettings() {
  el.apiKey.value = load(KEY_STORE);
  el.model.value = load(MODEL_STORE) || DEFAULT_MODEL;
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
    if (key) trackKeySaved();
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
    img.alt = `Page ${i + 1}`;
    img.addEventListener('error', () => dropBadPhoto(p), { once: true });
    img.src = p.url;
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

// A photo this browser can't decode (often HEIC outside Safari): take it out and say why.
function dropBadPhoto(p) {
  const i = state.photos.indexOf(p);
  if (i === -1) return;
  URL.revokeObjectURL(p.url);
  state.photos.splice(i, 1);
  renderThumbs();
  showError(photoOpenError(p.file));
}

function addPhotoFiles(list) {
  const files = list.filter(isImageFile);
  let skipped = 0;
  for (const f of files) {
    if (state.photos.length >= MAX_PHOTOS) { skipped++; continue; }
    state.photos.push({ file: f, url: URL.createObjectURL(f) });
  }
  hideError();
  renderThumbs();
  if (skipped) showError(`Only ${MAX_PHOTOS} photos can be checked at once. ${skipped} were left out. For longer documents, try a PDF.`);
  else if (list.length && !files.length) showError('That file is not a photo. Please use a JPG, a screenshot of the page, or a PDF.');
}

function addPhotos() {
  const files = [...el.photoFiles.files];
  el.photoFiles.value = '';
  addPhotoFiles(files);
}

function setMode(mode) {
  const r = el.form.querySelector(`input[name="mode"][value="${mode}"]`);
  if (r) r.checked = true;
  showMode();
}

// The file picker takes PDFs and photos. A photo goes to the Photos list.
function onFilePicked() {
  const f = el.pdfFile.files[0];
  const isPdf = !!f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''));
  if (f && !isPdf && isImageFile(f)) {
    el.pdfFile.value = '';
    el.pdfInfo.textContent = '';
    setMode('photos');
    addPhotoFiles([f]);
    el.status.textContent = 'Photo added. You can add more pages here.';
    return;
  }
  showPdfInfo();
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

function renderGrade(fairness) {
  const g = fairness && fairness.grade;
  el.gradeBox.hidden = !g;
  el.gradeBox.className = g ? `grade-box grade-${g}` : 'grade-box';
  el.gradeLetter.textContent = g || '';
  el.gradeLabel.textContent = g ? `${g}, ${GRADE_LABELS[g]}` : '';
  el.gradeReason.textContent = (g && fairness.reason) || '';
}

function rewriteBox(text) {
  const box = document.createElement('div');
  box.className = 'rewrite';
  const label = document.createElement('p');
  label.className = 'rewrite-label';
  label.textContent = REWRITE_LABEL;
  const p = document.createElement('p');
  p.textContent = text;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Copy wording';
  btn.addEventListener('click', () => {
    copyString(text, 'Copied the suggested wording.', 'rewrite');
    track('feature_used', { feature: 'rewrite_copied' });
  });
  box.append(label, p, btn);
  return box;
}

function renderMaine(meta) {
  const on = showMaineChecklist(meta || {});
  el.maineBox.hidden = !on;
  if (!on) return;
  el.maineList.replaceChildren();
  MAINE_LEASE_CHECKLIST.forEach((item) => {
    const row = document.createElement('li');
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    const span = document.createElement('span');
    span.textContent = item.check;
    const cite = document.createElement('a');
    cite.className = 'cite';
    cite.href = item.url;
    cite.target = '_blank';
    cite.rel = 'noopener noreferrer';
    cite.textContent = item.cite;
    span.append(cite);
    label.append(box, span);
    row.append(label);
    el.maineList.append(row);
  });
  el.maineNote.textContent = MAINE_NOTE;
}

function updateMaineRow() {
  el.maineRow.hidden = el.docType.value !== 'lease' || currentMode() === 'compare';
}

function renderResults(r) {
  el.compareResults.hidden = true;
  renderGrade(r.fairness);
  el.summary.textContent = r.summary;
  renderMaine(state.meta);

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
      if (f.ask_instead) item.append(rewriteBox(f.ask_instead));
      el.flags.append(item);
    }
  }
  el.makeCard.hidden = !r.red_flags.length;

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
  state.cardJob++;
  if (state.cardUrl) URL.revokeObjectURL(state.cardUrl);
  state.cardUrl = '';
  state.cardBlob = null;
  el.cardImg.removeAttribute('src');
  el.cardArea.hidden = true;
  el.makeCard.textContent = 'See the image';
  el.shareMsg.textContent = '';
}

// Draw the card as soon as results show, so the Share tap can call navigator.share
// straight away (iPhone Safari refuses to share after a slow await in the tap).
async function prepareCard() {
  resetCard();
  if (!state.result || !state.result.red_flags.length) return;
  const job = state.cardJob;
  try {
    const canvas = drawFlagsCard(state.result.red_flags, state.meta.docType, APP_URL);
    const blob = await canvasToBlob(canvas);
    if (job !== state.cardJob) return; // a newer check or Clear happened meanwhile
    state.cardBlob = blob;
    state.cardUrl = URL.createObjectURL(blob);
    el.cardImg.src = state.cardUrl;
  } catch {
    // Share still works as text; "See the image" will try again.
  }
}

async function toggleCard() {
  if (!el.cardArea.hidden) {
    el.cardArea.hidden = true;
    el.makeCard.textContent = 'See the image';
    return;
  }
  if (!state.cardBlob) await prepareCard();
  if (!state.cardBlob) {
    el.shareMsg.textContent = 'Could not make the image here. Try "Copy as text" instead.';
    return;
  }
  el.cardArea.hidden = false;
  el.makeCard.textContent = 'Hide the image';
}

function downloadCard() {
  if (!state.cardUrl) return false;
  const a = document.createElement('a');
  a.href = state.cardUrl;
  a.download = CARD_NAME;
  document.body.append(a);
  a.click();
  a.remove();
  return true;
}

function canShareData(data) {
  try { return !!(navigator.canShare && navigator.canShare(data)); } catch { return false; }
}

// Runs directly in the click handler: no await before navigator.share.
function onShare() {
  if (!state.result) return;
  const flags = state.result.red_flags;
  const file = state.cardBlob ? new File([state.cardBlob], CARD_NAME, { type: 'image/png' }) : null;
  const method = pickShareMethod({
    hasCard: !!file,
    canShareFiles: !!file && canShareData({ files: [file] }),
    canShareText: typeof navigator.share === 'function',
    canCopy: true, // copyString has its own fallback
  });
  el.shareMsg.textContent = '';
  if (method === 'files') {
    shareNow({ files: [file], title: 'Watch out for this', text: buildFlagsShareText(flags, APP_URL) }, flags);
  } else if (method === 'text') {
    const data = { title: 'What Am I Signing?', text: buildFlagsShareText(flags) };
    if (APP_URL) data.url = APP_URL;
    shareNow(data, flags);
  } else if (method === 'copy') {
    copyString(buildFlagsShareText(flags, APP_URL), 'Copied the red flags. You can paste them anywhere.', 'flags');
  } else if (method === 'download' && downloadCard()) {
    el.shareMsg.textContent = 'The image was saved. You can send it from your photos or downloads.';
    trackShare('downloaded', { what: 'flags' });
  }
}

function shareNow(data, flags) {
  let p;
  try { p = navigator.share(data); } catch (e) { p = Promise.reject(e); }
  p.then(() => trackShare('shared', { what: 'flags' }), (e) => {
    if (e && e.name === 'AbortError') return; // they closed the share sheet
    if (downloadCard()) {
      el.shareMsg.textContent = 'Sharing did not work here, so the image was saved instead.';
      trackShare('downloaded', { what: 'flags' });
    } else {
      copyString(buildFlagsShareText(flags, APP_URL), 'Sharing did not work here, so the red flags were copied instead.', 'flags');
    }
  });
}

function copyString(text, okMsg, what = 'text') {
  return copyStringTo(el.shareMsg, text, okMsg, what);
}

async function copyStringTo(msgEl, text, okMsg, what = 'text') {
  try {
    await navigator.clipboard.writeText(text);
    msgEl.textContent = okMsg;
    trackShare('copied', { what });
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
    msgEl.textContent = ok ? okMsg : 'Could not copy. Your browser blocked it.';
    if (ok) trackShare('copied', { what });
  }
}

function copyText() {
  if (!state.result) return;
  copyString(buildCopyText(state.result, state.meta), 'Copied. You can paste it anywhere.', 'full');
}

// ---------- past checks (on this device only) ----------
function formatWhen(iso) {
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  } catch { return iso.slice(0, 16).replace('T', ' '); }
}

function renderHistory() {
  const list = past.loadHistory(storage);
  const on = past.isHistoryOn(storage);
  el.historyOn.checked = on;
  el.historyTitle.textContent = list.length ? `Past checks (${list.length})` : 'Past checks';
  el.historyEmpty.textContent = on ? 'No past checks yet.' : 'Saving past checks is off.';
  el.historyEmpty.hidden = list.length > 0;
  el.clearHistory.hidden = !list.length;
  el.historyList.replaceChildren();
  for (const entry of list) {
    const item = document.createElement('li');
    const det = document.createElement('details');
    const sum = document.createElement('summary');
    const when = document.createElement('span');
    when.className = 'when';
    when.textContent = formatWhen(entry.at);
    sum.append(document.createTextNode(past.historyLabel(entry)), document.createElement('br'), when);
    det.append(sum);

    const body = document.createElement('div');
    body.className = 'history-body';
    const p = document.createElement('p');
    p.textContent = entry.summary;
    body.append(p);
    if (entry.flags.length) {
      const ul = document.createElement('ul');
      ul.className = 'history-flags';
      for (const f of entry.flags) {
        const fli = document.createElement('li');
        const badge = document.createElement('span');
        badge.className = `badge sev-${f.severity}`;
        badge.textContent = SEVERITY_LABELS[f.severity];
        const t = document.createElement('strong');
        t.textContent = ` ${f.title || ''}`;
        fli.append(badge, t);
        if (f.why) fli.append(document.createTextNode(` ${f.why}`));
        ul.append(fli);
      }
      body.append(ul);
    }
    if (entry.questions.length) {
      const h = document.createElement('p');
      h.className = 'small';
      h.textContent = 'Questions to ask:';
      const ol = document.createElement('ol');
      for (const q of entry.questions) ol.append(li(q));
      body.append(h, ol);
    }
    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = 'Delete this one';
    del.addEventListener('click', () => {
      past.saveHistory(storage, past.removeFromHistory(past.loadHistory(storage), entry.id));
      el.historyMsg.textContent = 'Deleted.';
      renderHistory();
    });
    const report = document.createElement('a');
    report.className = 'report-link';
    report.href = REPORT_HREF;
    report.textContent = 'Report this result';
    const reportRow = document.createElement('p');
    reportRow.className = 'report-row';
    reportRow.append(report);
    body.append(del, reportRow);
    det.append(body);
    item.append(det);
    el.historyList.append(item);
  }
}

function initHistory() {
  renderHistory();
  el.historyOn.addEventListener('change', () => {
    past.setHistoryOn(storage, el.historyOn.checked);
    el.historyMsg.textContent = el.historyOn.checked
      ? 'On. A short summary of each new check will be kept on this device.'
      : 'Off. New checks will not be kept. Past ones stay until you delete them.';
    renderHistory();
  });
  el.clearHistory.addEventListener('click', () => {
    if (!window.confirm('Delete all past checks from this device?')) return;
    past.clearHistory(storage);
    el.historyMsg.textContent = 'All past checks were deleted from this device.';
    renderHistory();
  });
}

// ---------- compare two versions ----------
function updateCompareCount() {
  const a = el.compareA.value.length;
  const b = el.compareB.value.length;
  const tooLong = a > MAX_COMPARE_CHARS || b > MAX_COMPARE_CHARS;
  el.compareCount.textContent = a || b
    ? `Version A: ${a.toLocaleString()} characters, version B: ${b.toLocaleString()}.${tooLong ? ' One is too long, please trim it.' : ''}`
    : '';
}

async function loadTextFile(input, target) {
  const f = input.files[0];
  input.value = '';
  if (!f) return;
  hideError();
  if (/\.pdf$/i.test(f.name || '') || f.type === 'application/pdf') {
    showError('A PDF can\'t be read here. Open it, select all the text, copy it and paste it in the box.');
    return;
  }
  if (f.size > MAX_COMPARE_CHARS * 4) { showError('That file is too big. Paste only the sections that matter.'); return; }
  try {
    target.value = (await f.text()).slice(0, MAX_COMPARE_CHARS);
    updateCompareCount();
  } catch {
    showError('Could not read that file. Copy the text and paste it in the box instead.');
  }
}

function diffItem(change) {
  const item = document.createElement('li');
  const kind = document.createElement('span');
  kind.className = 'diff-kind';
  kind.textContent = change.kind;
  item.append(kind);
  const words = change.words || (change.kind === 'added'
    ? [{ type: 'add', text: change.after }]
    : [{ type: 'del', text: change.before }]);
  for (const w of words) {
    const node = document.createElement(w.type === 'add' ? 'ins' : w.type === 'del' ? 'del' : 'span');
    node.textContent = w.text;
    item.append(node);
  }
  return item;
}

function renderCompare(result, diff) {
  el.results.hidden = true;
  const fav = countFavors(result.changes);
  const c = diff.counts;
  el.compareCounts.textContent = `In your browser: ${c.changed} changed, ${c.added} added, ${c.removed} removed. `
    + `The AI flagged ${result.changes.length} that matter: ${fav.you} better for you, ${fav.other_side} better for the other side.`;
  el.compareSummary.textContent = result.summary;
  el.compareChanges.replaceChildren();
  if (!result.changes.length) el.compareChanges.append(li('No important changes found. Still read both versions before you sign.'));
  for (const ch of result.changes) {
    const item = document.createElement('li');
    item.className = `flag sev-${ch.severity}`;
    const head = document.createElement('div');
    head.className = 'flag-head';
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = SEVERITY_LABELS[ch.severity];
    const title = document.createElement('strong');
    title.textContent = ch.title || 'Change';
    const favEl = document.createElement('span');
    favEl.className = `favors favors-${ch.favors}`;
    favEl.textContent = `${FAVORS_LABELS[ch.favors]}, ${ch.kind}`;
    head.append(badge, title, favEl);
    item.append(head);
    if (ch.detail) {
      const p = document.createElement('p');
      p.textContent = ch.detail;
      item.append(p);
    }
    el.compareChanges.append(item);
  }
  el.compareQuestions.replaceChildren();
  if (!result.questions.length) el.compareQuestions.append(li('No questions were suggested.'));
  for (const q of result.questions) el.compareQuestions.append(li(q));
  el.compareDiff.replaceChildren(...diff.changes.map(diffItem));
  el.compareMsg.textContent = '';
  el.compareResults.hidden = false;
  el.compareResults.focus();
  el.compareResults.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function runCompare(apiKey) {
  const a = el.compareA.value.trim();
  const b = el.compareB.value.trim();
  if (!a || !b) throw new Error('Paste both versions first: the older one in A and the newer one in B.');
  if (a.length > MAX_COMPARE_CHARS || b.length > MAX_COMPARE_CHARS) throw new Error('One of the versions is too long. Paste only the sections that matter.');
  setBusy(true, 'Finding what changed...');
  const diff = compareTexts(a, b);
  if (!diff.changes.length) throw new Error('The two versions look the same (spacing aside), so there is nothing to compare.');
  const packed = diffForPrompt(diff.changes);
  const meta = { docType: el.docType.value, role: el.role.value };
  setBusy(true, `Found ${diff.changes.length} change${diff.changes.length === 1 ? '' : 's'}. Asking the AI what they mean...`);
  const result = await analyzeDocument({
    apiKey,
    model: cleanModelId(el.model.value) || DEFAULT_MODEL,
    body: buildCompareBody({ ...meta, diffText: packed.text, truncated: packed.truncated }),
    signal: state.controller.signal,
    normalize: normalizeCompareResult,
  });
  state.compare = { result, diff, meta };
  state.result = null;
  renderCompare(result, diff);
  setBusy(false, packed.truncated
    ? `Done. There were many changes, so the AI saw the first ${packed.included}. Every change is listed under "Show every change".`
    : 'Done. Results are below.');
  afterCompare(result, diff, meta);
}

// Stats get counts only. The webhook gets the AI's titles and who each change favors, never document text.
function afterCompare(result, diff, meta) {
  const fav = countFavors(result.changes);
  trackResult({ kind: 'compare', doc_type: meta.docType, input: 'compare', flags: countBucket(result.changes.length) });
  sendToWebhook({
    type: 'compare',
    doc_type: meta.docType,
    role: meta.role,
    counts: { ...diff.counts },
    changes: result.changes.map((c) => ({ kind: c.kind, severity: c.severity, favors: c.favors, title: String(c.title || '') })),
  });
  postEmbedResult({ kind: 'compare', doc_type: meta.docType, changes: Math.min(result.changes.length, 100), better_for_you: Math.min(fav.you, 100), better_for_them: Math.min(fav.other_side, 100) });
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

/** Save a key from the step-by-step helper, the same way Settings does. */
function saveKey(key) { el.apiKey.value = key; el.saveSettings.click(); }

async function onSubmit(ev) {
  ev.preventDefault();
  hideError();
  const apiKey = keyOrFreeTries(el.apiKey.value.trim() || load(KEY_STORE));
  if (!apiKey) {
    openKeyHelp({ saveKey, reason: 'To check your own document, add a free Gemini key. It takes about a minute, and what you pasted stays here.' });
    return;
  }
  setBusy(true, 'Getting ready...');
  state.controller = new AbortController();
  const timer = setTimeout(() => state.controller && state.controller.abort(), TIMEOUT_MS);
  try {
    if (currentMode() === 'compare') { await runCompare(apiKey); return; }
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
    state.meta = { docType: input.docType, role: input.role, maine: el.maineToggle.checked && input.docType === 'lease' };
    renderResults(result);
    prepareCard();
    past.recordCheck(storage, result, state.meta);
    renderHistory();
    setBusy(false, 'Done. Results are below.');
    afterCheck(result, state.meta);
  } catch (e) {
    setBusy(false, '');
    track('result_failed', { kind: currentMode() === 'compare' ? 'compare' : 'check', error: errorCategory(e) });
    showError(e && e.message ? e.message : 'Something went wrong. Please try again.');
    if (e && e.kind === 'key') el.settings.open = true;
  } finally {
    clearTimeout(timer);
    state.controller = null;
  }
}

// Stats, webhook and embed hand-off after a check. Stats get counts only. The webhook gets the
// summary and red flags the person sees (severity, title, why), never the document or its quotes.
function afterCheck(result, meta) {
  const counts = countFlags(result.red_flags);
  const flags = Array.isArray(result.red_flags) ? result.red_flags : [];
  trackResult({ kind: 'check', doc_type: meta.docType, input: currentMode(), flags: countBucket(flags.length), high: Math.min(counts.high || 0, 100), grade: (result.fairness && result.fairness.grade) || 'none' });
  if (meta.maine) track('feature_used', { feature: 'maine_lease_checklist' });
  sendToWebhook({
    type: 'check',
    doc_type: meta.docType,
    role: meta.role,
    fairness_grade: (result.fairness && result.fairness.grade) || null,
    summary: String(result.summary || ''),
    red_flags: flags.map((f) => ({ severity: f.severity, title: String(f.title || ''), why: String(f.why || '') })),
  });
  postEmbedResult({ kind: 'check', doc_type: meta.docType, grade: (result.fairness && result.fairness.grade) || 'none', high: Math.min(counts.high || 0, 100), medium: Math.min(counts.medium || 0, 100), low: Math.min(counts.low || 0, 100) });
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
  state.compare = null;
  resetCard();
  el.results.hidden = true;
  el.compareResults.hidden = true;
  el.compareA.value = '';
  el.compareB.value = '';
  updateCompareCount();
  el.maineToggle.checked = false;
  renderGrade(null);
  el.maineBox.hidden = true;
  for (const n of [el.summary, el.flagCounts, el.compareSummary, el.compareCounts]) n.textContent = '';
  for (const n of [el.flags, el.terms, el.questions, el.missing, el.normal, el.compareChanges, el.compareQuestions, el.compareDiff, el.maineList]) n.replaceChildren();
  el.docType.selectedIndex = 0;
  el.role.selectedIndex = 0;
  setMode('text');
  updateMaineRow();
  updateCharCount();
  showPdfInfo();
  hideError();
  setBusy(false, 'Cleared.');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- text shared from another app (manifest share_target, GET) ----------
function takeSharedText() {
  const params = new URLSearchParams(location.search);
  if (!['title', 'text', 'url'].some((k) => params.has(k))) return;
  const shared = readSharedText(params);
  // Take the shared text out of the address bar and history right away.
  try { history.replaceState(null, '', location.pathname + location.hash); } catch { /* ignore */ }
  if (!shared) return;
  setMode('text');
  el.docText.value = shared;
  updateCharCount();
  el.status.textContent = 'Shared text added. Pick the kind of document, then press "Check this document".';
}

// ---------- install to home screen ----------
function initInstall() {
  let prompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    prompt = e;
    el.installRow.hidden = false;
  });
  window.addEventListener('appinstalled', () => { el.installRow.hidden = true; prompt = null; });
  el.installBtn.addEventListener('click', () => {
    if (!prompt) return;
    prompt.prompt();
    Promise.resolve(prompt.userChoice).finally(() => { prompt = null; el.installRow.hidden = true; });
  });
  const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  el.iosHint.hidden = !(ios && !standalone);
}

// Offline app shell. The app works the same without it.
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const okOrigin = location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!okOrigin) return;
  const go = () => navigator.serviceWorker.register(new URL('../sw.js', import.meta.url).href).catch(() => { /* not available */ });
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
}

// ---------- start ----------
initSettings();
initHistory();
initInstall();
showMode();
takeSharedText();
// Sample check (no key needed): a saved real result for a made-up lease.
$('sampleBtn').addEventListener('click', () => {
  setMode('text');
  el.docText.value = SAMPLE_DOC_TEXT;
  el.docType.value = 'lease';
  el.role.value = 'tenant';
  updateCharCount();
  updateMaineRow();
  const result = normalizeResult(SAMPLE_RAW);
  state.result = result;
  state.meta = { docType: 'lease', role: 'tenant', maine: false };
  renderResults(result);
  prepareCard();
  setBusy(false, keyOrFreeTries(load(KEY_STORE)) ? 'This is a saved sample for a made-up lease. Paste your own document and tap Check.' : 'This is a saved sample for a made-up lease. Add your free key in Settings to check your own.');
  track('feature_used', { feature: 'sample' });
  el.results.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

setupExtras({
  hasKey: () => Boolean(load(KEY_STORE)),
  openSettings: () => { el.settings.open = true; el.apiKey.focus(); },
  saveKey,
});
setupEmbed({ app: CONFIG.app, onLoaded: () => track('embed_loaded') });
for (const r of el.form.querySelectorAll('input[name="mode"]')) r.addEventListener('change', () => { hideError(); showMode(); updateMaineRow(); });
el.docType.addEventListener('change', updateMaineRow);
updateMaineRow();
el.compareA.addEventListener('input', updateCompareCount);
el.compareB.addEventListener('input', updateCompareCount);
el.compareAFile.addEventListener('change', () => loadTextFile(el.compareAFile, el.compareA));
el.compareBFile.addEventListener('change', () => loadTextFile(el.compareBFile, el.compareB));
el.compareCopy.addEventListener('click', () => {
  if (!state.compare) return;
  copyStringTo(el.compareMsg, buildCompareCopyText(state.compare.result, state.compare.meta), 'Copied. You can paste it anywhere.', 'compare');
});
el.maineCopy.addEventListener('click', () => copyString(maineChecklistText(), 'Copied the Maine checklist.', 'maine'));
el.docText.addEventListener('input', updateCharCount);
el.pdfFile.addEventListener('change', onFilePicked);
el.photoFiles.addEventListener('change', addPhotos);
el.form.addEventListener('submit', onSubmit);
el.clearBtn.addEventListener('click', clearAll);
el.makeCard.addEventListener('click', toggleCard);
el.downloadCard.addEventListener('click', downloadCard);
el.shareBtn.addEventListener('click', onShare);
el.copyText.addEventListener('click', copyText);
registerServiceWorker();
