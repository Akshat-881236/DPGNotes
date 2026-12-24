/**
 * Automated Unit Tests for DPGNotes IndexedDB Batching & 08:00 PM IST Daily Sync Logic
 * Tests:
 * 1. Cutoff scheduling before 08:00 PM IST (flushes at 20:00:00 IST same day)
 * 2. Cutoff scheduling at/after 08:00 PM IST (flushes at 20:00:00 IST next day)
 * 3. Catch-up case: User logs event before 8 PM, skips 8 PM, visits after 00:00:00 IST next day -> due immediately!
 * 4. Coalescing logic collapsing redundant heartbeats, views, and screentime into single Firestore increments
 */
'use strict';

const assert = require('assert');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'dpg-analytics-sync.js'), 'utf8');
const sandbox = {
  globalThis: {},
  Intl,
  Date,
  Math,
  JSON,
  Map,
  Set,
  Array,
  Object,
  Number,
  String,
  Boolean,
  Promise,
  setTimeout: () => 1,
  clearTimeout: () => {},
  navigator: {},
  location: { hostname: 'dpgnotes.web.app' }
};
sandbox.globalThis = sandbox;
vm.runInNewContext(src, sandbox, { filename: 'dpg-analytics-sync.js' });
const Sync = sandbox.DPGAnalyticsSync;

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

test('SYNC-1 Pre-8PM IST event gets same-day 20:00:00 IST cutoff', () => {
  const twoPmIst = Date.parse('2026-12-24T14:00:00+05:30');
  const expectedEightPm = Date.parse('2026-12-24T20:00:00+05:30');
  assert.strictEqual(Sync.getScheduledCutoffMs(twoPmIst), expectedEightPm);
});

test('SYNC-2 At/Post-8PM IST event gets next-day 20:00:00 IST cutoff', () => {
  const ninePmIst = Date.parse('2026-12-24T21:15:00+05:30');
  const expectedNextEightPm = Date.parse('2026-12-25T20:00:00+05:30');
  assert.strictEqual(Sync.getScheduledCutoffMs(ninePmIst), expectedNextEightPm);
});

test('SYNC-3 Missed 8 PM IST -> Post-00:00:00 IST next-day visit flushes all pre-8PM records', () => {
  const createdBefore8Pm = Date.parse('2026-12-24T15:30:00+05:30');
  const cutoff = Sync.getScheduledCutoffMs(createdBefore8Pm);
  const at1959 = Date.parse('2026-12-24T19:59:59+05:30');
  const at2000 = Date.parse('2026-12-24T20:00:00+05:30');
  const afterMidnightNextDay = Date.parse('2026-12-25T00:05:00+05:30');

  assert.strictEqual(cutoff <= at1959, false, 'Must NOT flush before 8 PM IST');
  assert.strictEqual(cutoff <= at2000, true, 'Must flush at 8 PM IST');
  assert.strictEqual(cutoff <= afterMidnightNextDay, true, 'Must catch-up flush after 00:00:00 IST');
});

test('SYNC-4 Coalesces redundant heartbeats, video views, and solution screentime', () => {
  const now = Date.parse('2026-12-24T14:00:00+05:30');
  const records = [
    { type: 'video_view', istDate: '2026-12-24', createdAtMs: now, payload: { collection: 'videos', videoId: 'yt-001', isSponsored: false, delta: 1 } },
    { type: 'video_view', istDate: '2026-12-24', createdAtMs: now + 5000, payload: { collection: 'videos', videoId: 'yt-001', isSponsored: false, delta: 1 } },
    { type: 'solution_view', istDate: '2026-12-24', createdAtMs: now, payload: { solType: 'assignment', contributorUid: 'u1', solutionId: 'assign_1', delta: 1 } },
    { type: 'solution_screentime', istDate: '2026-12-24', createdAtMs: now + 60000, payload: { solType: 'assignment', contributorUid: 'u1', solutionId: 'assign_1', seconds: 60 } },
    { type: 'solution_screentime', istDate: '2026-12-24', createdAtMs: now + 120000, payload: { solType: 'assignment', contributorUid: 'u1', solutionId: 'assign_1', seconds: 60 } },
    { type: 'resource_tracking', istDate: '2026-12-24', createdAtMs: now, payload: { resourceId: 'doc1', trackId: '11111111', visitorUid: 'v1', screentimeSeconds: 15 } },
    { type: 'resource_tracking', istDate: '2026-12-24', createdAtMs: now + 60000, payload: { resourceId: 'doc1', trackId: '11111111', visitorUid: 'v1', screentimeSeconds: 75 } }
  ];
  const coalesced = Sync.coalesceRecords(records);
  assert.strictEqual(coalesced.length, 3, '7 raw events should coalesce into 3 compact Firestore writes');
  const vid = coalesced.find(x => x.type === 'video_view');
  const sol = coalesced.find(x => x.type === 'solution_delta');
  const resTrack = coalesced.find(x => x.type === 'resource_tracking');
  assert.strictEqual(vid.viewsDelta, 2);
  assert.strictEqual(sol.viewsDelta, 1);
  assert.strictEqual(sol.screentimeDeltaSec, 120);
  assert.strictEqual(resTrack.screentimeSeconds, 75);
});

console.log(`\nTotal Sync Engine Tests Passed: ${passed}`);
