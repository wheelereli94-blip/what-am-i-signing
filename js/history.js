// On-device history of past checks. Pure functions; the storage object is passed in
// (localStorage in the browser, a fake in tests).
//
// Privacy: an entry keeps only what the app itself wrote (summary, red flag titles and
// explanations, questions). It never keeps the uploaded file, the pasted text, the file
// name, or the exact quotes from the document. It stays in this browser only.
import { normalizeResult, countFlags, DOC_TYPES, ROLES, SEVERITIES } from './logic.js';

export const HISTORY_STORE = 'wais.history';
export const HISTORY_OFF_STORE = 'wais.historyOff';
export const HISTORY_MAX = 25;

const MAX_SUMMARY = 1500;
const MAX_TEXT = 400;
const MAX_FLAGS = 15;
const MAX_QUESTIONS = 10;

function cut(s, max) {
  const t = typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '';
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
}

function newId(now) {
  return `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Build a history entry from a result. Drops quotes and anything not written by the app. */
export function makeHistoryEntry(result, meta = {}, now = Date.now(), id = newId(now)) {
  const r = normalizeResult(result);
  return {
    id: String(id),
    at: new Date(now).toISOString(),
    docType: DOC_TYPES[meta.docType] ? meta.docType : 'other',
    role: ROLES[meta.role] ? meta.role : 'other',
    summary: cut(r.summary, MAX_SUMMARY),
    flags: r.red_flags.slice(0, MAX_FLAGS).map((f) => ({
      severity: f.severity,
      title: cut(f.title, MAX_TEXT),
      why: cut(f.why, MAX_TEXT),
    })),
    questions: r.questions.slice(0, MAX_QUESTIONS).map((q) => cut(q, MAX_TEXT)),
  };
}

function cleanEntry(e) {
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !e.id) return null;
  const at = typeof e.at === 'string' && !Number.isNaN(Date.parse(e.at)) ? e.at : '';
  if (!at) return null;
  return {
    id: e.id.slice(0, 40),
    at,
    docType: DOC_TYPES[e.docType] ? e.docType : 'other',
    role: ROLES[e.role] ? e.role : 'other',
    summary: cut(e.summary, MAX_SUMMARY),
    flags: (Array.isArray(e.flags) ? e.flags : []).slice(0, MAX_FLAGS)
      .filter((f) => f && typeof f === 'object')
      .map((f) => ({
        severity: SEVERITIES.includes(f.severity) ? f.severity : 'medium',
        title: cut(f.title, MAX_TEXT),
        why: cut(f.why, MAX_TEXT),
      }))
      .filter((f) => f.title || f.why),
    questions: (Array.isArray(e.questions) ? e.questions : []).slice(0, MAX_QUESTIONS)
      .map((q) => cut(q, MAX_TEXT)).filter(Boolean),
  };
}

/** Read the saved list. Bad or missing data gives []. Newest first. */
export function parseHistory(json) {
  if (typeof json !== 'string' || !json) return [];
  let raw;
  try { raw = JSON.parse(json); } catch { return []; }
  if (!Array.isArray(raw)) return [];
  return raw.map(cleanEntry).filter(Boolean).slice(0, HISTORY_MAX);
}

/** New list with the entry first, capped at max. */
export function addToHistory(list, entry, max = HISTORY_MAX) {
  return [entry, ...list.filter((e) => e.id !== entry.id)].slice(0, max);
}

export function removeFromHistory(list, id) {
  return list.filter((e) => e.id !== id);
}

/** Short label for a past check, like "Lease or rental agreement · 3 red flags". */
export function historyLabel(entry) {
  const c = countFlags(entry.flags);
  const n = entry.flags.length;
  const flags = n ? `${n} red flag${n === 1 ? '' : 's'}${c.high ? ` (${c.high} high)` : ''}` : 'no red flags';
  return `${DOC_TYPES[entry.docType] || DOC_TYPES.other} · ${flags}`;
}

// ---------- storage wrappers (storage may throw in private mode) ----------

export function isHistoryOn(storage) {
  try { return storage.getItem(HISTORY_OFF_STORE) !== '1'; } catch { return false; }
}

export function setHistoryOn(storage, on) {
  try {
    if (on) storage.removeItem(HISTORY_OFF_STORE);
    else storage.setItem(HISTORY_OFF_STORE, '1');
  } catch { /* storage blocked */ }
}

export function loadHistory(storage) {
  try { return parseHistory(storage.getItem(HISTORY_STORE)); } catch { return []; }
}

/** Write the list. If storage is full, drop the oldest entries and try again. Returns the list kept. */
export function saveHistory(storage, list) {
  let keep = list.slice();
  while (true) {
    try {
      if (keep.length) storage.setItem(HISTORY_STORE, JSON.stringify(keep));
      else storage.removeItem(HISTORY_STORE);
      return keep;
    } catch {
      if (!keep.length) return [];
      keep = keep.slice(0, -1);
    }
  }
}

/** Save a check if history is on. Returns the new list (or the old one when off). */
export function recordCheck(storage, result, meta, now = Date.now()) {
  const list = loadHistory(storage);
  if (!isHistoryOn(storage)) return list;
  return saveHistory(storage, addToHistory(list, makeHistoryEntry(result, meta, now)));
}

export function clearHistory(storage) {
  try { storage.removeItem(HISTORY_STORE); } catch { /* storage blocked */ }
}
