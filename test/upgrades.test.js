import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFlagsShareText, appHomeUrl, shortSiteLabel, pickShareMethod, readSharedText,
  isImageFile, isHeicFile, photoOpenError, CREDIT_LINE, MAX_TEXT_CHARS,
} from '../js/logic.js';

test('share text has titles and the app link, never the quotes', () => {
  const flags = [{ severity: 'high', title: 'Auto renewal', quote: 'SECRET CONTRACT WORDS', why: 'Locked in.' }];
  const t = buildFlagsShareText(flags, 'https://example.com/app/');
  assert.match(t, /Auto renewal/);
  assert.ok(t.includes(`${CREDIT_LINE} https://example.com/app/`));
  assert.ok(!t.includes('SECRET CONTRACT WORDS'));
  assert.ok(!buildFlagsShareText(flags).includes('http'));
  assert.match(buildFlagsShareText([], 'https://x.test/'), /No red flags found\. .* https:\/\/x\.test\//);
});

test('appHomeUrl strips query and hash, rejects odd schemes', () => {
  assert.equal(appHomeUrl('https://u.github.io/what-am-i-signing/?text=private#x'), 'https://u.github.io/what-am-i-signing/');
  assert.equal(appHomeUrl('https://u.github.io/what-am-i-signing/index.html'), 'https://u.github.io/what-am-i-signing/');
  assert.equal(appHomeUrl('http://localhost:8000/'), 'http://localhost:8000/');
  assert.equal(appHomeUrl('file:///home/me/app/index.html'), '');
  assert.equal(appHomeUrl('not a url'), '');
  assert.equal(shortSiteLabel('https://u.github.io/what-am-i-signing/'), 'u.github.io/what-am-i-signing');
  assert.equal(shortSiteLabel(''), '');
});

test('pickShareMethod falls back in order', () => {
  assert.equal(pickShareMethod({ hasCard: true, canShareFiles: true, canShareText: true }), 'files');
  assert.equal(pickShareMethod({ hasCard: false, canShareFiles: true, canShareText: true }), 'text');
  assert.equal(pickShareMethod({ hasCard: true, canShareFiles: false, canShareText: true }), 'text');
  assert.equal(pickShareMethod({ hasCard: true, canCopy: true }), 'copy');
  assert.equal(pickShareMethod({ hasCard: true }), 'download');
  assert.equal(pickShareMethod({}), 'none');
});

test('readSharedText joins title, text and url without repeats', () => {
  const p = new URLSearchParams({ title: 'Lease', text: 'The tenant agrees...', url: 'https://example.com/lease' });
  assert.equal(readSharedText(p), 'Lease\n\nThe tenant agrees...\n\nhttps://example.com/lease');
  assert.equal(readSharedText(new URLSearchParams({ title: 'Same', text: 'Same' })), 'Same');
  assert.equal(readSharedText(new URLSearchParams('')), '');
  assert.equal(readSharedText(null), '');
  assert.equal(readSharedText(new URLSearchParams({ text: 'x'.repeat(MAX_TEXT_CHARS + 10) })).length, MAX_TEXT_CHARS);
});

test('photo helpers spot images and explain HEIC', () => {
  assert.equal(isImageFile({ type: 'image/jpeg', name: 'a.jpg' }), true);
  assert.equal(isImageFile({ type: '', name: 'IMG_0001.HEIC' }), true);
  assert.equal(isImageFile({ type: 'application/pdf', name: 'a.pdf' }), false);
  assert.equal(isImageFile(null), false);
  assert.equal(isHeicFile({ type: 'image/heic', name: 'x' }), true);
  assert.equal(isHeicFile({ type: '', name: 'x.heif' }), true);
  assert.equal(isHeicFile({ type: 'image/png', name: 'x.png' }), false);
  assert.match(photoOpenError({ type: 'image/heic', name: 'IMG_1.HEIC' }), /HEIC.*JPG, a screenshot of the page, or a PDF/);
  assert.match(photoOpenError({ type: 'image/png', name: 'p.png' }), /could not be opened.*PDF/);
  assert.match(photoOpenError(null), /^That photo/);
});
