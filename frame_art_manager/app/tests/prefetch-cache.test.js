#!/usr/bin/env node

/**
 * Prefetch Cache Tests
 *
 * takeAllPrefetches() empties the pre-fetch store and reports what each entry was
 * fetched for, so a config change can fetch them again.
 */

'use strict';

const assert = require('assert');
const fs = require('fs').promises;
const os = require('os');
const path = require('path');
const { writePrefetch, readPrefetch, takeAllPrefetches, listPrefetches } = require('../utils/prefetchCache');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`\x1b[32m✓\x1b[0m ${name}`);
    passed++;
  } catch (err) {
    console.log(`\x1b[31m✗\x1b[0m ${name}: ${err.message}`);
    failed++;
  }
}

async function main() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'prefetch-test-'));
  try {
    await test('takeAllPrefetches returns what each was fetched for, and empties the store', async () => {
      await writePrefetch(dir, 'dev1', {
        fingerprint: 'old', virtualTagId: 'wikidata', activeMoods: ['night', 'calm'],
        ext: 'jpg', buffer: Buffer.from('a'), artMetadata: {},
      });
      await writePrefetch(dir, 'dev2', {
        fingerprint: 'old', virtualTagId: null, activeMoods: [],
        ext: 'png', buffer: Buffer.from('b'), artMetadata: {},
      });
      const taken = await takeAllPrefetches(dir);
      assert.deepStrictEqual(taken, {
        dev1: { virtualTagId: 'wikidata', activeMoods: ['calm', 'night'] },
        dev2: { virtualTagId: null, activeMoods: [] },
      });
      assert.strictEqual(await readPrefetch(dir, 'dev1'), null);
      assert.deepStrictEqual(await listPrefetches(dir), {});
    });

    await test('takeAllPrefetches with nothing stored', async () => {
      assert.deepStrictEqual(await takeAllPrefetches(path.join(dir, 'missing')), {});
    });
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
  console.log(`\nPassed: ${passed}`);
  console.log(`Failed: ${failed}`);
  process.exit(failed ? 1 : 0);
}

main();
