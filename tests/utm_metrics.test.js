'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const utmMetrics = require('../backend/utils/utm_metrics');

let passed = 0;
function test(name, fn) {
  fn();
  console.log(`PASS: ${name}`);
  passed++;
}

test('normalizeUtmKey collapses whitespace, underscores, and casing canonically', () => {
  assert.strictEqual(utmMetrics.normalizeUtmKey('A'), 'a');
  assert.strictEqual(utmMetrics.normalizeUtmKey('  a  '), 'a');
  assert.strictEqual(utmMetrics.normalizeUtmKey('ChatGPT_Referral 2026'), 'chatgpt-referral-2026');
  assert.strictEqual(utmMetrics.normalizeUtmKey(''), '');
});

test('A -> B -> A sequence resolves to single deterministic referenceId for A without duplicates', () => {
  const arrivals = [
    { 'utm-source': 'A', 'utm-medium': 'social' },
    { utm_source: 'B', utm_medium: 'referral' },
    { 'utm-source': ' A ', utm_campaign: 'midterm' },
    { utm_source: 'a', utm_campaign: 'Midterm' }
  ];

  const sourceStore = new Map();
  arrivals.forEach((raw, idx) => {
    const ext = utmMetrics.extractUtmParamsFromObject(raw);
    const ref = utmMetrics.buildSourceReferenceId(ext.utm_source, ext.utm_medium, ext.referrer);
    const cur = sourceStore.get(ref.docId) || {
      id: ref.docId,
      referenceId: ref.referenceId,
      sourceSlug: ref.sourceSlug,
      displayLabel: ref.displayLabel,
      impressions: 0,
      uniqueVisitors: idx < 2 ? 1 : 0,
      uniqueSessions: idx < 2 ? 1 : 0,
      returningImpressions: 0,
      firstTouchCount: idx === 0 ? 1 : 0,
      lastTouchCount: 0
    };
    cur.impressions += 1;
    if (idx >= 2) cur.returningImpressions += 1;
    cur.lastTouchCount += 1;
    sourceStore.set(ref.docId, cur);
  });

  assert.strictEqual(sourceStore.size, 2, 'Only 2 unique sources (A and B) should exist after A -> B -> A -> a');
  assert.strictEqual(sourceStore.get('a').referenceId, 'src_a');
  assert.strictEqual(sourceStore.get('a').impressions, 3);
  assert.strictEqual(sourceStore.get('b').referenceId, 'src_b');
  assert.strictEqual(sourceStore.get('b').impressions, 1);

  const summary = utmMetrics.computeProductSummaryMetrics(Array.from(sourceStore.values()), []);
  assert.strictEqual(summary.summary.uniqueSourcesCount, 2);
  assert.strictEqual(summary.summary.totalUtmImpressions, 4);
  assert.strictEqual(summary.summary.totalUniqueVisitors, 2);
  assert.strictEqual(summary.summary.totalReturningImpressions, 2);
  assert.strictEqual(summary.summary.repeatAcquisitionPct, 50);
});

test('extractUtmParamsFromObject supports all standard and hyphenated UTM parameters', () => {
  const ext = utmMetrics.extractUtmParamsFromObject({
    'utm-source': 'LinkedIn',
    'utm-medium': 'social_card',
    'utm-campaign': 'Spring_Notes',
    'utm-term': 'bca_dsa',
    'utm-content': 'hero_banner',
    'utm-id': 'cmp_9981',
    gclid: 'G123',
    ref: 'https://linkedin.com'
  });
  assert.strictEqual(ext.utm_source, 'LinkedIn');
  assert.strictEqual(ext.utm_medium, 'social_card');
  assert.strictEqual(ext.utm_campaign, 'Spring_Notes');
  assert.strictEqual(ext.utm_term, 'bca_dsa');
  assert.strictEqual(ext.utm_content, 'hero_banner');
  assert.strictEqual(ext.utm_id, 'cmp_9981');
  assert.strictEqual(ext.gclid, 'G123');
  assert.strictEqual(ext.referrer, 'https://linkedin.com');
  assert.strictEqual(utmMetrics.buildCampaignDocId('linkedin', ext.utm_campaign), 'linkedin__spring-notes');
});

test('Search pages accept q, query, and search URL params', () => {
  const pubDir = path.join(__dirname, '..', 'public');
  const pages = [
    'Quizes/index.html',
    'AssignmentSolution/index.html',
    'PracticalSolution/index.html',
    'dpgnotes-pdf-viewer.html',
    'dpgnotes-serp.html',
    'dpgnotes-search-engine.html'
  ];
  for (const rel of pages) {
    const content = fs.readFileSync(path.join(pubDir, rel), 'utf8');
    assert.ok(content.includes("'q'") || content.includes('"q"'), `${rel} must read q param`);
    assert.ok(content.includes("'query'") || content.includes('"query"'), `${rel} must read query param`);
    assert.ok(content.includes("'search'") || content.includes('"search"'), `${rel} must read search param`);
  }
});

console.log(`\nAll ${passed} UTM & search parameter tests passed.`);
