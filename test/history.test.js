import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  makeHistoryEntry, parseHistory, addToHistory, removeFromHistory, historyLabel,
  isHistoryOn, setHistoryOn, loadHistory, saveHistory, recordCheck, clearHistory,
  HISTORY_STORE, HISTORY_MAX,
} from '../js/history.js';

function fakeStorage({ limit = Infinity } = {}) {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => {
      if (String(v).length > limit) { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }
      m.set(k, String(v));
    },
    removeItem: (k) => { m.delete(k); },
    dump: () => m,
  };
}

const SECRET = 'Tenant shall pay 18% interest on all late balances';
const result = {
  summary: 'A one-year lease.',
  key_terms: [{ category: 'money', term: 'Rent', detail: '$1,500 a month', quote: SECRET }],
  red_flags: [
    { severity: 'low', title: 'Late fee', quote: SECRET, why: 'Small fee.' },
    { severity: 'high', title: 'Auto renewal', quote: SECRET, why: 'You could be locked in.' },
  ],
  questions: ['Can the renewal be removed?'],
  missing_or_unclear: [], looks_normal: [],
};

test('makeHistoryEntry keeps only app-written text, never quotes', () => {
  const e = makeHistoryEntry(result, { docType: 'lease', role: 'tenant' }, Date.UTC(2026, 0, 2), 'abc');
  assert.equal(e.id, 'abc');
  assert.equal(e.at, '2026-01-02T00:00:00.000Z');
  assert.equal(e.docType, 'lease');
  assert.equal(e.summary, 'A one-year lease.');
  assert.deepEqual(e.flags.map((f) => f.title), ['Auto renewal', 'Late fee']); // sorted high first
  assert.deepEqual(e.questions, ['Can the renewal be removed?']);
  const json = JSON.stringify(e);
  assert.ok(!json.includes(SECRET), 'quotes must not be stored');
  assert.ok(!('key_terms' in e));
  assert.ok(!json.includes('quote'));
});

test('makeHistoryEntry cleans unknown types and caps lengths', () => {
  const e = makeHistoryEntry({ summary: 'x'.repeat(5000) }, { docType: 'nope', role: '<b>' }, 0, 'id');
  assert.equal(e.docType, 'other');
  assert.equal(e.role, 'other');
  assert.ok(e.summary.length <= 1500);
});

test('parseHistory tolerates junk', () => {
  assert.deepEqual(parseHistory(null), []);
  assert.deepEqual(parseHistory('not json'), []);
  assert.deepEqual(parseHistory('{"a":1}'), []);
  const good = makeHistoryEntry(result, {}, 0, 'ok');
  const list = parseHistory(JSON.stringify([good, null, { id: 'x' }, { id: 'y', at: 'bad date' }, 5]));
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'ok');
});

test('parseHistory drops extra fields such as quotes', () => {
  const raw = [{ id: 'a', at: '2026-01-01T00:00:00.000Z', summary: 's', quote: SECRET, flags: [{ severity: 'zzz', title: 't', quote: SECRET }] }];
  const [e] = parseHistory(JSON.stringify(raw));
  assert.ok(!JSON.stringify(e).includes(SECRET));
  assert.equal(e.flags[0].severity, 'medium');
});

test('addToHistory puts newest first, replaces same id, caps length', () => {
  let list = [];
  for (let i = 0; i < HISTORY_MAX + 5; i++) list = addToHistory(list, { id: String(i) });
  assert.equal(list.length, HISTORY_MAX);
  assert.equal(list[0].id, String(HISTORY_MAX + 4));
  list = addToHistory(list, { id: list[3].id });
  assert.equal(list.length, HISTORY_MAX);
  assert.equal(new Set(list.map((e) => e.id)).size, HISTORY_MAX);
  assert.equal(removeFromHistory([{ id: 'a' }, { id: 'b' }], 'a').length, 1);
});

test('historyLabel reads plainly', () => {
  const e = makeHistoryEntry(result, { docType: 'lease' }, 0, 'a');
  assert.equal(historyLabel(e), 'Lease or rental agreement · 2 red flags (1 high)');
  assert.match(historyLabel(makeHistoryEntry({}, { docType: 'quote' }, 0, 'b')), /no red flags$/);
});

test('recordCheck saves when on, not when off; clear removes all', () => {
  const s = fakeStorage();
  assert.equal(isHistoryOn(s), true);
  recordCheck(s, result, { docType: 'lease' }, 1000);
  assert.equal(loadHistory(s).length, 1);
  setHistoryOn(s, false);
  assert.equal(isHistoryOn(s), false);
  recordCheck(s, result, { docType: 'lease' }, 2000);
  assert.equal(loadHistory(s).length, 1, 'off switch stops saving');
  setHistoryOn(s, true);
  recordCheck(s, result, {}, 3000);
  assert.equal(loadHistory(s).length, 2);
  assert.ok(!s.getItem(HISTORY_STORE).includes(SECRET));
  clearHistory(s);
  assert.equal(s.getItem(HISTORY_STORE), null);
  assert.deepEqual(loadHistory(s), []);
});

test('saveHistory drops oldest when storage is full', () => {
  const one = JSON.stringify([makeHistoryEntry(result, {}, 0, 'a')]).length;
  const s = fakeStorage({ limit: one * 2.5 });
  const list = [0, 1, 2, 3].map((i) => makeHistoryEntry(result, {}, i, `id${i}`));
  const kept = saveHistory(s, list);
  assert.ok(kept.length >= 1 && kept.length < 4);
  assert.equal(kept[0].id, 'id0');
  assert.equal(loadHistory(s).length, kept.length);
});

test('storage that throws does not break anything', () => {
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
  assert.equal(isHistoryOn(bad), false);
  assert.deepEqual(loadHistory(bad), []);
  assert.deepEqual(recordCheck(bad, result, {}), []);
  assert.doesNotThrow(() => clearHistory(bad));
  assert.doesNotThrow(() => setHistoryOn(bad, true));
});
