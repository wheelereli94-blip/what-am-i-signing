// Compare two versions of a document in the browser. Pure: no DOM, no network.
// The text is split into short pieces (lines, then sentences), the pieces are lined up with a
// longest-common-subsequence diff, and pieces that changed get a word-by-word diff.
// Only the changed pieces (never the whole document) are later sent to the AI for a summary.

export const MAX_COMPARE_CHARS = 200000; // per version
export const MAX_DIFF_CELLS = 4_000_000; // pieces(A) x pieces(B) after trimming the shared start and end
export const MAX_PROMPT_CHARS = 60000; // what is sent to the AI

/** Split text into pieces: one per line, long lines split after sentence ends. Whitespace tidied. */
export function splitUnits(text) {
  if (typeof text !== 'string') return [];
  const out = [];
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    for (const piece of line.split(/(?<=[.;!?])\s+(?=[A-Z0-9("'“])/)) {
      const t = piece.trim();
      if (t) out.push(t);
    }
  }
  return out;
}

/** Words and the spaces between them, so a word diff can be put back together exactly. */
export function splitWords(text) {
  return typeof text === 'string' ? text.match(/\s+|[^\s]+/g) || [] : [];
}

/**
 * Longest-common-subsequence diff of two arrays.
 * Returns [{ type: 'same' | 'del' | 'add', value }] in order. Throws when the inputs are too big.
 */
export function diffSeq(a, b, maxCells = MAX_DIFF_CELLS) {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  const n = midA.length;
  const m = midB.length;
  if (n * m > maxCells) {
    const e = new Error('These two versions are too long or too different to compare here. Paste only the sections that changed.');
    e.kind = 'size';
    throw e;
  }
  // lcs[i][j] = length of LCS of midA[i:] and midB[j:], stored in one flat array.
  const w = m + 1;
  const lcs = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i * w + j] = midA[i] === midB[j]
        ? lcs[(i + 1) * w + j + 1] + 1
        : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
    }
  }
  const ops = a.slice(0, start).map((value) => ({ type: 'same', value }));
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (midA[i] === midB[j]) { ops.push({ type: 'same', value: midA[i] }); i++; j++; }
    else if (lcs[(i + 1) * w + j] >= lcs[i * w + j + 1]) { ops.push({ type: 'del', value: midA[i] }); i++; }
    else { ops.push({ type: 'add', value: midB[j] }); j++; }
  }
  while (i < n) ops.push({ type: 'del', value: midA[i++] });
  while (j < m) ops.push({ type: 'add', value: midB[j++] });
  for (const value of a.slice(endA)) ops.push({ type: 'same', value });
  return ops;
}

/** Word-by-word diff of two pieces of text: [{ type, text }], neighbours of the same type joined. */
export function wordDiff(before, after) {
  let ops;
  try {
    ops = diffSeq(splitWords(before), splitWords(after));
  } catch {
    // Too long to line up word by word: show it as one removal and one addition.
    return [{ type: 'del', text: String(before) }, { type: 'add', text: String(after) }].filter((x) => x.text);
  }
  const out = [];
  for (const op of ops) {
    const last = out[out.length - 1];
    if (last && last.type === op.type) last.text += op.value;
    else out.push({ type: op.type, text: op.value });
  }
  return out;
}

/**
 * Compare two versions. Returns { changes, counts, sameCount }.
 * Each change is { kind: 'added' | 'removed' | 'changed', before, after, words? }.
 * A run of removed pieces next to a run of added pieces is paired up as "changed".
 */
export function compareTexts(textA, textB) {
  const a = splitUnits(textA);
  const b = splitUnits(textB);
  const ops = diffSeq(a, b);
  const changes = [];
  let sameCount = 0;
  let k = 0;
  while (k < ops.length) {
    if (ops[k].type === 'same') { sameCount++; k++; continue; }
    const dels = [];
    const adds = [];
    while (k < ops.length && ops[k].type !== 'same') {
      (ops[k].type === 'del' ? dels : adds).push(ops[k].value);
      k++;
    }
    const pairs = Math.min(dels.length, adds.length);
    for (let p = 0; p < pairs; p++) {
      changes.push({ kind: 'changed', before: dels[p], after: adds[p], words: wordDiff(dels[p], adds[p]) });
    }
    for (const t of dels.slice(pairs)) changes.push({ kind: 'removed', before: t, after: '' });
    for (const t of adds.slice(pairs)) changes.push({ kind: 'added', before: '', after: t });
  }
  const counts = { added: 0, removed: 0, changed: 0 };
  for (const c of changes) counts[c.kind]++;
  return { changes, counts, sameCount };
}

/**
 * The text sent to the AI: only the changed pieces, numbered, capped at maxChars.
 * Returns { text, included, truncated }.
 */
export function diffForPrompt(changes, maxChars = MAX_PROMPT_CHARS) {
  const blocks = [];
  let used = 0;
  let included = 0;
  for (const c of Array.isArray(changes) ? changes : []) {
    const lines = [`CHANGE ${included + 1} (${c.kind})`];
    if (c.kind !== 'added') lines.push(`BEFORE: ${c.before}`);
    if (c.kind !== 'removed') lines.push(`AFTER: ${c.after}`);
    const block = lines.join('\n');
    if (used + block.length + 2 > maxChars) break;
    blocks.push(block);
    used += block.length + 2;
    included++;
  }
  const total = Array.isArray(changes) ? changes.length : 0;
  return { text: blocks.join('\n\n'), included, truncated: included < total };
}
