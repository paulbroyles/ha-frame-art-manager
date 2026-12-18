#!/usr/bin/env node

/**
 * Eligibility Tests
 *
 * checkEligibility(): is a picture already chosen still eligible for a tagset and moods?
 * Only rules that rule a picture out count; weights and boosts don't.
 */

'use strict';

const assert = require('assert');
const { checkEligibility } = require('../utils/eligibility');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`\x1b[32m✓\x1b[0m ${name}`);
    passed++;
  } catch (err) {
    console.log(`\x1b[31m✗\x1b[0m ${name}: ${err.message}`);
    failed++;
  }
}

const rules = (o = {}) => ({ includeTags: [], excludeTags: [], activeMoodDefs: [], moodExpandedTags: new Set(), ...o });
const lib = (tags, o = {}) => ({ type: 'library', filename: 'a.jpg', tags, ...o });
const web = (o = {}) => ({ type: 'web', virtualTagId: 'wikidata', metadata: { title: 'Haystacks', creator_name: 'Monet' }, ...o });
const ok = (picture, r, bl) => checkEligibility(picture, r, bl).eligible;

test('library: included tag fits', () => assert.ok(ok(lib(['landscape']), rules({ includeTags: ['landscape'] }))));
test('library: no include tags means all pictures', () => assert.ok(ok(lib(['x']), rules())));
test('library: an excluded tag rules it out', () => {
  assert.ok(!ok(lib(['landscape', 'nude']), rules({ includeTags: ['landscape'], excludeTags: ['nude'] })));
});
test('library: tag no longer included', () => assert.ok(!ok(lib(['portrait']), rules({ includeTags: ['landscape'] }))));
test('library: a mood that excludes rules it out', () => {
  const mood = { suppress_mode: 'exclude', suppress_tags: ['dark'] };
  assert.ok(!ok(lib(['dark']), rules({ activeMoodDefs: [mood] })));
});
test('library: a mood that only penalizes keeps it', () => {
  const mood = { suppress_mode: 'penalize', suppress_tags: ['dark'] };
  assert.ok(ok(lib(['dark']), rules({ activeMoodDefs: [mood] })));
});
test('library: boosted into the pool by a mood', () => {
  assert.ok(ok(lib(['snow']), rules({ includeTags: ['landscape'], moodExpandedTags: new Set(['snow']) })));
});
test('library: blacklisted', () => assert.ok(!ok(lib(['x']), rules(), { local: ['a.jpg'] })));
test('library: only web tags included', () => assert.ok(!ok(lib(['x']), rules({ includeTags: ['ws:wikidata'] }))));
test('library: chosen for an artist virtual tag, still included', () => {
  assert.ok(ok(lib(['x'], { selectedTag: 'ws:monet' }), rules({ includeTags: ['ws:monet'] })));
  assert.ok(!ok(lib(['x'], { selectedTag: 'ws:monet' }), rules({ includeTags: ['ws:wikidata'] })));
});

test('web: its virtual tag still included', () => assert.ok(ok(web(), rules({ includeTags: ['ws:wikidata'] }))));
test('web: its virtual tag removed', () => assert.ok(!ok(web(), rules({ includeTags: ['ws:met'] }))));
test('web: its virtual tag excluded', () => {
  assert.ok(!ok(web(), rules({ includeTags: ['web_sources'], excludeTags: ['ws:wikidata'] })));
});
test('web: all web sources included', () => assert.ok(ok(web(), rules({ includeTags: ['web_sources'] }))));
test('web: a mood reject term matches its title or artist', () => {
  const mood = { reject_terms: ['MONET'] };
  assert.ok(!ok(web(), rules({ includeTags: ['ws:wikidata'], activeMoodDefs: [mood] })));
});
test('web: blacklisted by its artwork URL', () => {
  assert.ok(!ok(web({ artworkUrl: 'u1' }), rules({ includeTags: ['ws:wikidata'] }), { web: ['u1'] }));
});
test('web: fetched for a mood search fits while a mood searches', () => {
  const p = web({ virtualTagId: null });
  assert.ok(ok(p, rules({ activeMoodDefs: [{ search_terms: ['snow'] }] })));
  assert.ok(!ok(p, rules({ includeTags: ['landscape'] })));
});
test('a reason is given', () => {
  assert.strictEqual(checkEligibility(lib(['nude']), rules({ excludeTags: ['nude'] })).reason, 'excluded tag nude');
});

console.log(`\nPassed: ${passed}`);
console.log(`Failed: ${failed}`);
process.exit(failed ? 1 : 0);
