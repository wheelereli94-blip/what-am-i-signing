// The optional Maine lease checklist: every item cites a Maine statute on legislature.maine.gov.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAINE_LEASE_CHECKLIST, MAINE_NOTE, showMaineChecklist, maineChecklistText } from '../js/maine.js';

test('every item has a check, a 14 M.R.S. cite and an official link that matches it', () => {
  assert.ok(MAINE_LEASE_CHECKLIST.length >= 8);
  const ids = new Set();
  for (const item of MAINE_LEASE_CHECKLIST) {
    assert.ok(item.check.length > 20, item.id);
    assert.match(item.cite, /^14 M\.R\.S\. §60\d\d(-[A-Z])?/);
    assert.match(item.url, /^https:\/\/legislature\.maine\.gov\/statutes\/14\/title14sec60\d\d(-[A-Z])?\.html$/);
    const sec = item.cite.match(/§(60\d\d(?:-[A-Z])?)/)[1];
    assert.ok(item.url.endsWith(`title14sec${sec}.html`), `${item.id} link matches its cite`);
    assert.ok(!ids.has(item.id));
    ids.add(item.id);
  }
});

test('the key numbers checked on the statute pages are in the list', () => {
  const all = MAINE_LEASE_CHECKLIST.map((i) => i.check).join(' ');
  assert.match(all, /2 months' rent/);
  assert.match(all, /30 days/);
  assert.match(all, /21 days/);
  assert.match(all, /4% of one month's rent/);
  assert.match(all, /15 days late/);
  assert.match(all, /24 hours/);
});

test('it carries a "laws change, check the source" note and is not legal advice', () => {
  assert.match(MAINE_NOTE, /Laws change/);
  assert.match(MAINE_NOTE, /not legal advice/);
  const text = maineChecklistText();
  assert.match(text, /MAINE LEASE CHECKLIST/);
  assert.match(text, /legislature\.maine\.gov/);
  assert.ok(text.includes(MAINE_NOTE));
});

test('shown only for a lease with the toggle on', () => {
  assert.equal(showMaineChecklist({ docType: 'lease', maine: true }), true);
  assert.equal(showMaineChecklist({ docType: 'lease', maine: false }), false);
  assert.equal(showMaineChecklist({ docType: 'quote', maine: true }), false);
  assert.equal(showMaineChecklist(), false);
});
