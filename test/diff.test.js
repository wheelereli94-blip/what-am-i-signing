// The in-browser compare: split, line up, word diff, and what is sent to the AI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { splitUnits, splitWords, diffSeq, wordDiff, compareTexts, diffForPrompt } from '../js/diff.js';

test('splitUnits splits lines and sentences and tidies spaces', () => {
  assert.deepEqual(splitUnits('Rent is $900.  Due on the 1st.\r\n\n  Late fee: $50; see below.'), [
    'Rent is $900.', 'Due on the 1st.', 'Late fee: $50; see below.',
  ]);
  assert.deepEqual(splitUnits(''), []);
  assert.deepEqual(splitUnits(null), []);
  // A decimal or "e.g. the" does not split mid-sentence.
  assert.deepEqual(splitUnits('Pay 3.5% e.g. monthly.'), ['Pay 3.5% e.g. monthly.']);
});

test('splitWords keeps spaces so text can be rebuilt', () => {
  assert.deepEqual(splitWords('a  b c'), ['a', '  ', 'b', ' ', 'c']);
  assert.equal(splitWords('x y').join(''), 'x y');
  assert.deepEqual(splitWords(5), []);
});

test('diffSeq finds the longest common subsequence', () => {
  const ops = diffSeq(['a', 'b', 'c', 'd'], ['a', 'x', 'c', 'd', 'e']);
  assert.deepEqual(ops, [
    { type: 'same', value: 'a' }, { type: 'del', value: 'b' }, { type: 'add', value: 'x' },
    { type: 'same', value: 'c' }, { type: 'same', value: 'd' }, { type: 'add', value: 'e' },
  ]);
  assert.deepEqual(diffSeq([], ['a']), [{ type: 'add', value: 'a' }]);
  assert.deepEqual(diffSeq(['a'], []), [{ type: 'del', value: 'a' }]);
  assert.deepEqual(diffSeq(['a'], ['a']), [{ type: 'same', value: 'a' }]);
});

test('diffSeq refuses inputs that are too big', () => {
  const a = Array.from({ length: 300 }, (_, i) => `a${i}`);
  const b = Array.from({ length: 300 }, (_, i) => `b${i}`);
  assert.throws(() => diffSeq(a, b, 1000), /too long or too different/);
  // A shared start and end is trimmed first, so a small change in a long text still works.
  const long = Array.from({ length: 5000 }, (_, i) => `s${i}`);
  const edited = long.slice(); edited[2500] = 'changed';
  const ops = diffSeq(long, edited, 1000);
  assert.equal(ops.filter((o) => o.type !== 'same').length, 2);
});

test('wordDiff marks only the words that changed', () => {
  assert.deepEqual(wordDiff('Rent is $900 per month', 'Rent is $950 per month'), [
    { type: 'same', text: 'Rent is ' }, { type: 'del', text: '$900' }, { type: 'add', text: '$950' }, { type: 'same', text: ' per month' },
  ]);
  const rebuiltAfter = wordDiff('a b c', 'a c d').filter((w) => w.type !== 'del').map((w) => w.text).join('');
  assert.equal(rebuiltAfter, 'a c d');
});

test('compareTexts reports added, removed and changed pieces', () => {
  const a = 'Rent is $900 per month.\nThe tenant pays water.\nPets are allowed.';
  const b = 'Rent is $950 per month.\nPets are allowed.\nThe landlord may enter at any time.';
  const out = compareTexts(a, b);
  assert.deepEqual(out.counts, { added: 1, removed: 1, changed: 1 });
  assert.equal(out.sameCount, 1);
  const changed = out.changes.find((c) => c.kind === 'changed');
  assert.equal(changed.before, 'Rent is $900 per month.');
  assert.equal(changed.after, 'Rent is $950 per month.');
  assert.ok(changed.words.some((w) => w.type === 'add' && w.text === '$950'));
  assert.equal(out.changes.find((c) => c.kind === 'removed').before, 'The tenant pays water.');
  assert.equal(out.changes.find((c) => c.kind === 'added').after, 'The landlord may enter at any time.');
});

test('compareTexts ignores spacing-only differences', () => {
  const out = compareTexts('Rent  is $900.\n\nDue monthly.', '  Rent is $900.\nDue monthly.  ');
  assert.equal(out.changes.length, 0);
});

test('diffForPrompt sends only the changed pieces, numbered and capped', () => {
  const doc = 'Same line one.\nRent is $900.\nSame line three.\nSecret unchanged clause stays out.';
  const changed = 'Same line one.\nRent is $950.\nSame line three.\nSecret unchanged clause stays out.';
  const { changes } = compareTexts(doc, changed);
  const p = diffForPrompt(changes);
  assert.equal(p.text, 'CHANGE 1 (changed)\nBEFORE: Rent is $900.\nAFTER: Rent is $950.');
  assert.doesNotMatch(p.text, /Same line|Secret unchanged/);
  assert.equal(p.included, 1);
  assert.equal(p.truncated, false);
  const many = Array.from({ length: 50 }, (_, i) => ({ kind: 'added', before: '', after: `New clause number ${i} with some words.` }));
  const capped = diffForPrompt(many, 300);
  assert.ok(capped.text.length <= 300);
  assert.ok(capped.truncated);
  assert.ok(capped.included > 0 && capped.included < 50);
  assert.doesNotMatch(diffForPrompt([{ kind: 'removed', before: 'Gone.', after: '' }]).text, /AFTER/);
  assert.deepEqual(diffForPrompt(null), { text: '', included: 0, truncated: false });
});
