// Pure logic: no DOM, no network. Safe to import from Node for tests.

export const SEVERITIES = ['high', 'medium', 'low'];

export const SEVERITY_LABELS = { high: 'High', medium: 'Medium', low: 'Low' };

export const DOC_TYPES = {
  lease: 'Lease or rental agreement',
  quote: 'Home service quote',
  job: 'Job or contractor agreement',
  loan: 'Loan or financing',
  subscription: 'Subscription or membership',
  other: 'Other document',
};

export const ROLES = {
  tenant: 'Tenant / renter',
  landlord: 'Landlord / owner',
  customer: 'Customer / homeowner',
  contractor: 'Contractor / worker',
  business: 'Small business owner',
  borrower: 'Borrower',
  member: 'Member / subscriber',
  other: 'Other',
};

export const TERM_CATEGORIES = [
  'money', 'dates', 'length', 'cancellation', 'renewal',
  'deposits', 'fees', 'penalties', 'other',
];

// Overall "how one-sided is this" grade, from the reader's side. A = balanced, F = very one-sided against them.
export const GRADES = ['A', 'B', 'C', 'D', 'F'];
export const GRADE_LABELS = {
  A: 'Balanced',
  B: 'Mostly fair',
  C: 'Leans against you',
  D: 'One-sided against you',
  F: 'Very one-sided against you',
};

/** "b+", " B ", 4 or "4" -> "B". Anything else -> '' (no grade shown). 1-5 maps 5=A, 4=B, 3=C, 2=D, 1=F. */
export function normalizeGrade(g) {
  if (typeof g === 'number' || (typeof g === 'string' && /^\s*[1-5]\s*$/.test(g))) {
    const n = Number(g);
    return Number.isInteger(n) && n >= 1 && n <= 5 ? ['F', 'D', 'C', 'B', 'A'][n - 1] : '';
  }
  if (typeof g !== 'string') return '';
  const m = g.trim().toUpperCase().match(/^([A-F])[+-]?$/);
  if (!m) return '';
  return m[1] === 'E' ? '' : m[1];
}

/** { grade, reason } from the model's fairness object. grade is '' when missing or invalid. */
export function normalizeFairness(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const grade = normalizeGrade(o.grade);
  return { grade, reason: grade ? str(o.reason, 300) : '' };
}

export const PDF_MAX_BYTES = 14 * 1024 * 1024; // keeps the request under Gemini's ~20 MB inline limit
export const MAX_PHOTOS = 6;
export const MAX_TEXT_CHARS = 300000;
export const DEFAULT_MODEL = 'gemini-3.1-flash-lite';

const MAX_STR = 2000;
const MAX_ITEMS = 40;

function str(v, max = MAX_STR) {
  if (typeof v !== 'string') {
    if (typeof v === 'number' || typeof v === 'boolean') v = String(v);
    else return '';
  }
  const t = v.replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
}

function arr(v) {
  return Array.isArray(v) ? v.slice(0, MAX_ITEMS) : [];
}

function strList(v) {
  return arr(v).map((x) => str(x)).filter(Boolean);
}

/** Parse the model's text into an object. Tolerates ```json fences. */
export function parseModelText(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('The AI sent back an empty answer. Please try again.');
  }
  let t = text.trim();
  const fence = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fence) t = fence[1];
  try {
    return JSON.parse(t);
  } catch {
    const start = t.indexOf('{');
    const end = t.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try { return JSON.parse(t.slice(start, end + 1)); } catch { /* fall through */ }
    }
    throw new Error('The AI answer was cut off or not readable. Please try again, or try a shorter document.');
  }
}

export function normalizeSeverity(s) {
  const v = typeof s === 'string' ? s.toLowerCase().trim() : '';
  return SEVERITIES.includes(v) ? v : 'medium';
}

/** Make sure the result has every field with the right type. */
export function normalizeResult(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const keyTerms = arr(r.key_terms)
    .map((k) => {
      const o = k && typeof k === 'object' ? k : {};
      const cat = str(o.category).toLowerCase();
      return {
        category: TERM_CATEGORIES.includes(cat) ? cat : 'other',
        term: str(o.term, 200),
        detail: str(o.detail),
        quote: str(o.quote),
      };
    })
    .filter((k) => k.term || k.detail);
  const flags = arr(r.red_flags)
    .map((f) => {
      const o = f && typeof f === 'object' ? f : {};
      return {
        severity: normalizeSeverity(o.severity),
        title: str(o.title, 200),
        quote: str(o.quote),
        why: str(o.why),
        // A fairer wording the reader could ask for. A suggestion only, not legal advice.
        ask_instead: str(o.ask_instead, 600),
      };
    })
    .filter((f) => f.title || f.why);
  return {
    fairness: normalizeFairness(r.fairness),
    summary: str(r.summary, 4000) || 'No summary was given.',
    key_terms: keyTerms,
    red_flags: sortFlags(flags),
    questions: strList(r.questions),
    missing_or_unclear: strList(r.missing_or_unclear),
    looks_normal: strList(r.looks_normal),
  };
}

// ---------- compare two versions ----------

export const CHANGE_KINDS = ['added', 'removed', 'changed'];
export const FAVORS = ['you', 'other_side', 'neutral', 'unclear'];
export const FAVORS_LABELS = { you: 'Better for you', other_side: 'Better for the other side', neutral: 'Neutral', unclear: 'Unclear' };

/** Make sure a compare answer has every field with the right type. */
export function normalizeCompareResult(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const changes = arr(r.changes)
    .map((c) => {
      const o = c && typeof c === 'object' ? c : {};
      const kind = str(o.kind).toLowerCase();
      const favors = str(o.favors).toLowerCase().replace(/[\s-]+/g, '_');
      return {
        kind: CHANGE_KINDS.includes(kind) ? kind : 'changed',
        title: str(o.title, 200),
        detail: str(o.detail),
        favors: FAVORS.includes(favors) ? favors : 'unclear',
        severity: normalizeSeverity(o.severity),
      };
    })
    .filter((c) => c.title || c.detail);
  return {
    summary: str(r.summary, 4000) || 'No summary was given.',
    changes: sortFlags(changes),
    questions: strList(r.questions),
  };
}

/** Count changes by who they favor. */
export function countFavors(changes) {
  const c = { you: 0, other_side: 0, neutral: 0, unclear: 0 };
  for (const x of arr(changes)) c[FAVORS.includes(x && x.favors) ? x.favors : 'unclear']++;
  return c;
}

/** Plain-text version of a comparison, for the Copy button. */
export function buildCompareCopyText(result, meta = {}) {
  const r = normalizeCompareResult(result);
  const out = ['WHAT AM I SIGNING? - what changed between two versions'];
  const roleLabel = ROLES[meta.role] || '';
  if (roleLabel) out.push(`I am the: ${roleLabel}`);
  out.push(NOT_LEGAL_ADVICE, '', 'SUMMARY', r.summary, '', 'CHANGES THAT MATTER');
  if (!r.changes.length) out.push('No important changes found.');
  r.changes.forEach((c, i) => {
    out.push(`${i + 1}. [${SEVERITY_LABELS[c.severity]}] [${FAVORS_LABELS[c.favors]}] ${c.title} (${c.kind})`);
    if (c.detail) out.push(`   ${c.detail}`);
  });
  if (r.questions.length) {
    out.push('', 'QUESTIONS TO ASK');
    r.questions.forEach((q, i) => out.push(`${i + 1}. ${q}`));
  }
  out.push('', CREDIT_LINE);
  return out.join('\n');
}

/** High first, then medium, then low. Keeps the model's order within a level. */
export function sortFlags(flags) {
  const rank = (s) => {
    const i = SEVERITIES.indexOf(normalizeSeverity(s));
    return i === -1 ? 1 : i;
  };
  return arr(flags)
    .map((f, i) => ({ f, i }))
    .sort((a, b) => rank(a.f.severity) - rank(b.f.severity) || a.i - b.i)
    .map((x) => x.f);
}

export function countFlags(flags) {
  const c = { high: 0, medium: 0, low: 0 };
  for (const f of arr(flags)) c[normalizeSeverity(f.severity)]++;
  return c;
}

export const NOT_LEGAL_ADVICE = 'This is not legal advice. For anything important, talk to a lawyer.';
export const REWRITE_LABEL = 'Ask for this instead (a suggestion, not legal advice)';
export const CREDIT_LINE = 'Checked free with What Am I Signing?';

/** Plain-text version of the full result, for the Copy button. */
export function buildCopyText(result, meta = {}) {
  const r = normalizeResult(result);
  const out = [];
  out.push('WHAT AM I SIGNING? - document check');
  const docLabel = DOC_TYPES[meta.docType] || '';
  const roleLabel = ROLES[meta.role] || '';
  if (docLabel || roleLabel) {
    out.push([docLabel && `Type: ${docLabel}`, roleLabel && `I am the: ${roleLabel}`].filter(Boolean).join(' | '));
  }
  out.push(NOT_LEGAL_ADVICE, '');
  if (r.fairness.grade) {
    out.push(`FAIRNESS GRADE: ${r.fairness.grade} (${GRADE_LABELS[r.fairness.grade]})${r.fairness.reason ? ` - ${r.fairness.reason}` : ''}`, '');
  }
  out.push('SUMMARY', r.summary, '');

  out.push('WATCH OUT FOR THIS');
  if (!r.red_flags.length) out.push('No red flags found.');
  r.red_flags.forEach((f, i) => {
    out.push(`${i + 1}. [${SEVERITY_LABELS[f.severity]}] ${f.title}`);
    if (f.quote) out.push(`   Says: "${f.quote}"`);
    if (f.why) out.push(`   Why it matters: ${f.why}`);
    if (f.ask_instead) out.push(`   ${REWRITE_LABEL}: ${f.ask_instead}`);
  });
  out.push('');

  if (r.key_terms.length) {
    out.push('KEY TERMS');
    for (const k of r.key_terms) {
      out.push(`- ${k.term || k.category}: ${k.detail}${k.quote ? ` ("${k.quote}")` : ''}`);
    }
    out.push('');
  }
  const section = (title, list, numbered) => {
    if (!list.length) return;
    out.push(title);
    list.forEach((q, i) => out.push(numbered ? `${i + 1}. ${q}` : `- ${q}`));
    out.push('');
  };
  section('QUESTIONS TO ASK BEFORE YOU SIGN', r.questions, true);
  section('MISSING OR UNCLEAR', r.missing_or_unclear, false);
  section('THINGS THAT LOOK NORMAL', r.looks_normal, false);
  out.push(CREDIT_LINE);
  return out.join('\n');
}

/**
 * Short text version of just the red flags, used when sharing.
 * Titles only: never the document's own words (quotes) or its text.
 */
export function buildFlagsShareText(flags, appUrl = '') {
  const list = sortFlags(flags);
  const credit = appUrl ? `${CREDIT_LINE} ${appUrl}` : CREDIT_LINE;
  if (!list.length) return `No red flags found. ${credit}`;
  const lines = ['Watch out for this:'];
  list.forEach((f) => lines.push(`- [${SEVERITY_LABELS[normalizeSeverity(f.severity)]}] ${str(f.title, 200) || str(f.why, 200)}`));
  lines.push('', credit, NOT_LEGAL_ADVICE);
  return lines.join('\n');
}

/**
 * The app's own home address (no query or hash), for share text and the card.
 * Returns '' for anything that is not http(s), so local files never leak a path.
 */
export function appHomeUrl(href) {
  try {
    const u = new URL('./', href);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    u.search = '';
    u.hash = '';
    return u.href;
  } catch { return ''; }
}

/** "example.com/app" from "https://example.com/app/". */
export function shortSiteLabel(url) {
  return typeof url === 'string' ? url.replace(/^https?:\/\//, '').replace(/[?#].*$/, '').replace(/\/$/, '') : '';
}

/**
 * Which way to share, best first. Pass what the browser supports.
 * 'files' = share the image, 'text' = share text, 'copy' = copy text, 'download' = save the image.
 */
export function pickShareMethod({ hasCard = false, canShareFiles = false, canShareText = false, canCopy = false } = {}) {
  if (hasCard && canShareFiles) return 'files';
  if (canShareText) return 'text';
  if (canCopy) return 'copy';
  return hasCard ? 'download' : 'none';
}

/**
 * Text sent to the app from another app's Share menu (manifest share_target, GET).
 * params is a URLSearchParams. Returns '' when nothing was shared.
 */
export function readSharedText(params, max = MAX_TEXT_CHARS) {
  if (!params || typeof params.get !== 'function') return '';
  const parts = ['title', 'text', 'url']
    .map((k) => (params.get(k) || '').trim())
    .filter(Boolean);
  const unique = parts.filter((p, i) => parts.indexOf(p) === i);
  const t = unique.join('\n\n');
  return t.length > max ? t.slice(0, max) : t;
}

export function isImageFile(file) {
  if (!file) return false;
  return (typeof file.type === 'string' && file.type.startsWith('image/'))
    || /\.(jpe?g|png|webp|heic|heif|gif|bmp|avif)$/i.test(file.name || '');
}

export function isHeicFile(file) {
  if (!file) return false;
  return /^image\/hei[cf](-sequence)?$/i.test(file.type || '') || /\.hei[cf]$/i.test(file.name || '');
}

/** Plain message for a photo this browser could not open. */
export function photoOpenError(file) {
  const name = file && file.name ? `"${str(file.name, 80)}"` : 'That photo';
  if (isHeicFile(file)) {
    return `${name} is an iPhone HEIC photo, and this browser can't open it. Please use a JPG, a screenshot of the page, or a PDF instead.`;
  }
  return `${name} could not be opened. Please use a JPG or PNG photo, a screenshot of the page, or a PDF instead.`;
}

/**
 * Break text into lines that fit maxWidth. measure(text) returns a width.
 * Long single words are split by character.
 */
export function wrapText(text, maxWidth, measure, maxLines = Infinity) {
  const words = str(text, 5000).split(' ').filter(Boolean);
  const lines = [];
  let line = '';
  const push = (l) => { lines.push(l); };
  for (let word of words) {
    while (measure(word) > maxWidth && word.length > 1) {
      // split a very long word
      let cut = word.length - 1;
      while (cut > 1 && measure(word.slice(0, cut)) > maxWidth) cut--;
      if (line) { push(line); line = ''; }
      push(word.slice(0, cut));
      word = word.slice(cut);
    }
    const test = line ? `${line} ${word}` : word;
    if (measure(test) <= maxWidth) line = test;
    else { push(line); line = word; }
  }
  if (line) push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last && measure(last + '…') > maxWidth) last = last.slice(0, -1);
    kept[maxLines - 1] = last.replace(/\s+$/, '') + '…';
    return kept;
  }
  return lines;
}

/** Only allow plain model ids so nothing odd ends up in the URL. */
export function cleanModelId(id) {
  const t = typeof id === 'string' ? id.trim().replace(/^models\//, '') : '';
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(t) ? t : '';
}

export function formatBytes(n) {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} bytes`;
}

/** Returns an error message, or '' if the PDF is fine. */
export function checkPdf(file, limit = PDF_MAX_BYTES) {
  if (!file) return 'Please choose a PDF file.';
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
  if (!isPdf) return 'That file is not a PDF. Please choose a .pdf file, or use photos instead.';
  if (file.size > limit) {
    return `That PDF is ${formatBytes(file.size)}. The limit is ${formatBytes(limit)}. Try a smaller copy, just the pages that matter, or photos of the pages.`;
  }
  if (file.size === 0) return 'That PDF looks empty.';
  return '';
}

/** Turn a failed HTTP response into a plain message. */
export function describeApiError(status, bodyText = '') {
  let msg = '';
  let reason = '';
  try {
    const j = JSON.parse(bodyText);
    msg = String(j?.error?.message || '');
    reason = JSON.stringify(j?.error?.details || '');
  } catch { msg = String(bodyText || ''); }
  const all = `${msg} ${reason}`;
  if (/API_KEY_INVALID|API key not valid|API key expired/i.test(all) || status === 401) {
    return { kind: 'key', message: 'Your API key did not work. Check it in Settings, or make a new free key at aistudio.google.com/apikey.' };
  }
  if (status === 403) {
    return { kind: 'key', message: 'Your API key is not allowed to use this. Check the key in Settings, or make a new one.' };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(all)) {
    return { kind: 'rate', message: 'Your free Gemini key hit Google\'s limit for now. Wait a minute and try again. Big documents use more of the free limit.' };
  }
  if (status === 404) {
    return { kind: 'model', message: 'That AI model was not found. Check the model name in Settings, or reset it to the default.' };
  }
  if (status === 413) {
    return { kind: 'size', message: 'That document is too big to send. Try fewer pages or a smaller file.' };
  }
  if (status === 400) {
    return { kind: 'bad', message: `The AI could not read that request.${msg ? ' Details: ' + str(msg, 200) : ''}` };
  }
  if (status >= 500) {
    return { kind: 'server', message: 'The AI service is busy or down right now. Try again in a little while.' };
  }
  return { kind: 'other', message: `Something went wrong (error ${status}). Please try again.` };
}

const BLOCK_REASONS = ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION', 'IMAGE_SAFETY', 'OTHER'];

/** Pull the answer text out of a generateContent response, or throw a plain error. */
export function extractResponseText(json) {
  const block = json?.promptFeedback?.blockReason;
  if (block) {
    const e = new Error('The AI would not check this document (it was blocked). Try a different document or remove personal details.');
    e.kind = 'blocked';
    throw e;
  }
  const cand = json?.candidates?.[0];
  if (!cand) {
    const e = new Error('The AI sent back no answer. Please try again.');
    e.kind = 'empty';
    throw e;
  }
  const finish = cand.finishReason;
  if (BLOCK_REASONS.includes(finish)) {
    const e = new Error('The AI stopped and would not finish this check (it was blocked). Try a different document.');
    e.kind = 'blocked';
    throw e;
  }
  const text = (cand.content?.parts || [])
    .filter((p) => typeof p?.text === 'string' && !p.thought)
    .map((p) => p.text)
    .join('');
  if (!text.trim()) {
    const e = new Error(finish === 'MAX_TOKENS'
      ? 'The document was too long for one answer. Try just the most important pages.'
      : 'The AI sent back an empty answer. Please try again.');
    e.kind = 'empty';
    throw e;
  }
  // On MAX_TOKENS with some text we still try; parseModelText explains if it was cut off.
  return text;
}
