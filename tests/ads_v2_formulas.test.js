/**
 * Automated Unit & QA Acceptance Tests for DPGNotes Native Ads Schema V2 Measurement Engine
 * Verifies all formulas, invariants, IST timezone week bucketing, and QA test cases.
 */
'use strict';

const assert = require('assert');
const {
  getIstDateParts,
  validateAdEventV2Payload,
  computeSmoothedCtr,
  computeCampaignScore,
  computePacingDeviationPct,
  computeDiscrepancyPct,
  computePaidFinancialMetrics,
  computeAdMetricsV2,
  isBotUserAgent
} = require('../backend/ads_v2_metrics');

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

function makeEv(overrides = {}) {
  return {
    schema_version: 2,
    event_id: `ev_${Math.random().toString(36).slice(2)}`,
    event_type: 'ad_rendered',
    impression_id: 'imp_1',
    campaign_id: 'camp_1',
    creative_id: 'cre_1',
    placement_id: 'feed',
    destination_type: 'dpgnotes',
    campaign_kind: 'house',
    session_id: 'sess_1',
    date_ist: '2026-12-23',
    week_ist: '2026-W52',
    month_ist: '2026-12',
    event_ts_ms: 1798000000000,
    is_internal: false,
    is_test: false,
    is_bot: false,
    ...overrides
  };
}

// QA 1: Card below fold: rendered yes, viewable no
test('QA-1 Card below fold: rendered=1, viewable=0, viewability=0%', () => {
  const res = computeAdMetricsV2([
    makeEv({ event_type: 'ad_rendered', impression_id: 'imp_fold_1' })
  ]);
  assert.strictEqual(res.summary.rendered_impressions, 1);
  assert.strictEqual(res.summary.viewable_impressions, 0);
  assert.strictEqual(res.summary.viewability_rate_pct, 0);
});

// QA 2 & 3: Viewable counted once per impression_id even if duplicate viewable retry arrives
test('QA-2/3 Viewable once per impression_id & deduplicated by event_id', () => {
  const res = computeAdMetricsV2([
    makeEv({ event_id: 'r1', event_type: 'ad_rendered', impression_id: 'imp_v1' }),
    makeEv({ event_id: 'v1', event_type: 'ad_viewable', impression_id: 'imp_v1' }),
    makeEv({ event_id: 'v2', event_type: 'ad_viewable', impression_id: 'imp_v1' })
  ]);
  assert.strictEqual(res.summary.rendered_impressions, 1);
  assert.strictEqual(res.summary.viewable_impressions, 1);
  assert.strictEqual(res.summary.viewability_rate_pct, 100);
});

// QA 4: Double click: raw clicks 2, unique clicked impressions 1, repeat click rate 50%
test('QA-4 Double click: rawClicks=2, uniqueClicked=1, repeatClickRate=50%', () => {
  const res = computeAdMetricsV2([
    makeEv({ event_id: 'r1', event_type: 'ad_rendered', impression_id: 'imp_dc1', event_ts_ms: 1000 }),
    makeEv({ event_id: 'v1', event_type: 'ad_viewable', impression_id: 'imp_dc1', event_ts_ms: 2000 }),
    makeEv({ event_id: 'c1', event_type: 'ad_click', impression_id: 'imp_dc1', event_ts_ms: 3000 }),
    makeEv({ event_id: 'c2', event_type: 'ad_click', impression_id: 'imp_dc1', event_ts_ms: 3500 })
  ]);
  assert.strictEqual(res.summary.raw_clicks, 2);
  assert.strictEqual(res.summary.unique_clicked_rendered_impressions, 1);
  assert.strictEqual(res.summary.unique_clicked_viewable_impressions, 1);
  assert.strictEqual(res.summary.viewable_ctr_pct, 100);
  assert.strictEqual(res.data_quality.repeat_click_rate_pct, 50);
});

// QA 5: Click before viewability: rendered CTR includes it, viewable CTR excludes it
test('QA-5 Fast click before viewability: included in rendered CTR, excluded from viewable CTR', () => {
  const res = computeAdMetricsV2([
    makeEv({ event_id: 'r1', event_type: 'ad_rendered', impression_id: 'imp_fc1', event_ts_ms: 1000 }),
    makeEv({ event_id: 'c1', event_type: 'ad_click', impression_id: 'imp_fc1', event_ts_ms: 1500 }),
    makeEv({ event_id: 'v1', event_type: 'ad_viewable', impression_id: 'imp_fc1', event_ts_ms: 2500 })
  ]);
  assert.strictEqual(res.summary.unique_clicked_rendered_impressions, 1);
  assert.strictEqual(res.summary.rendered_ctr_pct, 100);
  assert.strictEqual(res.summary.unique_clicked_viewable_impressions, 0);
  assert.strictEqual(res.summary.viewable_ctr_pct, 0);
  assert.strictEqual(res.data_quality.fast_clicks, 1);
  assert.strictEqual(res.data_quality.fast_click_rate_pct, 100);
});

// QA 8: Admin / internal / bot events excluded from primary metrics & tracked in quality
test('QA-8 Admin/internal and bot events excluded from primary CTR & logged in quality', () => {
  const res = computeAdMetricsV2([
    makeEv({ event_id: 'r_pub', event_type: 'ad_rendered', impression_id: 'imp_pub', event_ts_ms: 1000 }),
    makeEv({ event_id: 'v_pub', event_type: 'ad_viewable', impression_id: 'imp_pub', event_ts_ms: 2000 }),
    makeEv({ event_id: 'r_int', event_type: 'ad_rendered', impression_id: 'imp_int', is_internal: true, event_ts_ms: 1000 }),
    makeEv({ event_id: 'c_int', event_type: 'ad_click', impression_id: 'imp_int', is_internal: true, event_ts_ms: 3000 }),
    makeEv({ event_id: 'c_bot', event_type: 'ad_click', impression_id: 'imp_pub', is_bot: true, event_ts_ms: 3000 })
  ]);
  assert.strictEqual(res.summary.rendered_impressions, 1);
  assert.strictEqual(res.summary.viewable_impressions, 1);
  assert.strictEqual(res.summary.raw_clicks, 0);
  assert.strictEqual(res.data_quality.internal_or_test_events, 2);
  assert.strictEqual(res.data_quality.internal_traffic_share_pct, 40);
  assert.strictEqual(res.data_quality.bot_events_excluded, 1);
  assert.strictEqual(isBotUserAgent('Mediapartners-Google'), true);
});

// QA 9: Network retry with same event_id counted once & duplicate rate reported
test('QA-9 Duplicate event_id retries counted once & duplicate rate calculated', () => {
  const res = computeAdMetricsV2([
    makeEv({ event_id: 'ev_dup', event_type: 'ad_rendered', impression_id: 'imp_d1' }),
    makeEv({ event_id: 'ev_dup', event_type: 'ad_rendered', impression_id: 'imp_d1' }),
    makeEv({ event_id: 'ev_v1', event_type: 'ad_viewable', impression_id: 'imp_d1' })
  ]);
  assert.strictEqual(res.summary.rendered_impressions, 1);
  assert.strictEqual(res.data_quality.duplicate_event_records, 1);
  assert.strictEqual(res.data_quality.duplicate_event_rate_pct, 33.33);
});

// QA 10: Orphan click excluded from CTR & counted in orphan click rate
test('QA-10 Orphan click without rendered impression excluded from CTR', () => {
  const res = computeAdMetricsV2([
    makeEv({ event_id: 'r1', event_type: 'ad_rendered', impression_id: 'imp_real' }),
    makeEv({ event_id: 'v1', event_type: 'ad_viewable', impression_id: 'imp_real' }),
    makeEv({ event_id: 'c_orph', event_type: 'ad_click', impression_id: 'imp_ghost' })
  ]);
  assert.strictEqual(res.summary.raw_clicks, 1);
  assert.strictEqual(res.summary.unique_clicked_rendered_impressions, 0);
  assert.strictEqual(res.summary.viewable_ctr_pct, 0);
  assert.strictEqual(res.data_quality.orphan_clicks, 1);
  assert.strictEqual(res.data_quality.orphan_click_rate_pct, 100);
});

// QA 13: Weekly CTR uses summed numerator / summed denominator (not averaged daily CTR)
test('QA-13 Weekly CTR uses summed numerator/denominator (not mean of daily CTRs)', () => {
  const events = [];
  // Day 1: 1 viewable, 1 click -> daily CTR = 100%
  events.push(makeEv({ event_id: 'd1r', event_type: 'ad_rendered', impression_id: 'd1_i1', date_ist: '2026-12-21', week_ist: '2026-W52', event_ts_ms: 1000 }));
  events.push(makeEv({ event_id: 'd1v', event_type: 'ad_viewable', impression_id: 'd1_i1', date_ist: '2026-12-21', week_ist: '2026-W52', event_ts_ms: 2000 }));
  events.push(makeEv({ event_id: 'd1c', event_type: 'ad_click', impression_id: 'd1_i1', date_ist: '2026-12-21', week_ist: '2026-W52', event_ts_ms: 3000 }));
  // Day 2: 99 viewable, 0 clicks -> daily CTR = 0%
  for (let i = 0; i < 99; i++) {
    events.push(makeEv({ event_id: `d2r_${i}`, event_type: 'ad_rendered', impression_id: `d2_i_${i}`, date_ist: '2026-12-22', week_ist: '2026-W52', event_ts_ms: 1000 }));
    events.push(makeEv({ event_id: `d2v_${i}`, event_type: 'ad_viewable', impression_id: `d2_i_${i}`, date_ist: '2026-12-22', week_ist: '2026-W52', event_ts_ms: 2000 }));
  }
  const res = computeAdMetricsV2(events);
  // Naive average of daily CTRs would be (100% + 0%) / 2 = 50%.
  // True weekly CTR = 1 / 100 * 100 = 1.00%
  assert.strictEqual(res.weekly.length, 1);
  assert.strictEqual(res.weekly[0].viewable_ctr_pct, 1);
  assert.strictEqual(res.summary.low_sample, false); // 100 viewable >= 100
});

// QA 14: Channel CTR uses only that channel's numerator and denominator + share math
test('QA-14 Channel CTR uses channel-specific numerator/denominator and accurate share', () => {
  const res = computeAdMetricsV2([
    makeEv({ event_id: 'm1r', event_type: 'ad_rendered', impression_id: 'imp_m1', destination_type: 'medium', event_ts_ms: 1000 }),
    makeEv({ event_id: 'm1v', event_type: 'ad_viewable', impression_id: 'imp_m1', destination_type: 'medium', event_ts_ms: 2000 }),
    makeEv({ event_id: 'm1c', event_type: 'ad_click', impression_id: 'imp_m1', destination_type: 'medium', event_ts_ms: 3000 }),
    makeEv({ event_id: 'g1r', event_type: 'ad_rendered', impression_id: 'imp_g1', destination_type: 'github', event_ts_ms: 1000 }),
    makeEv({ event_id: 'g1v', event_type: 'ad_viewable', impression_id: 'imp_g1', destination_type: 'github', event_ts_ms: 2000 }),
    makeEv({ event_id: 'g2r', event_type: 'ad_rendered', impression_id: 'imp_g2', destination_type: 'github', event_ts_ms: 1000 }),
    makeEv({ event_id: 'g2v', event_type: 'ad_viewable', impression_id: 'imp_g2', destination_type: 'github', event_ts_ms: 2000 })
  ]);
  assert.strictEqual(res.channels.medium.viewable_impressions, 1);
  assert.strictEqual(res.channels.medium.viewable_ctr_pct, 100);
  assert.strictEqual(res.channels.medium.channel_click_share_pct, 100);
  assert.strictEqual(res.channels.medium.channel_impression_share_pct, 33.33);
  assert.strictEqual(res.channels.github.viewable_ctr_pct, 0);
  assert.strictEqual(res.channels.github.channel_impression_share_pct, 66.67);
});

// QA 15 & 18: Low sample warning below 100 viewable impressions; >100% CTR never capped & flagged
test('QA-15/18 Low sample flagged <100 viewable and >100% CTR anomaly never capped', () => {
  const resLow = computeAdMetricsV2([
    makeEv({ event_id: 'r1', event_type: 'ad_rendered', impression_id: 'imp_1', event_ts_ms: 1000 }),
    makeEv({ event_id: 'v1', event_type: 'ad_viewable', impression_id: 'imp_1', event_ts_ms: 2000 })
  ]);
  assert.strictEqual(resLow.summary.low_sample, true);

  // Forced anomaly where click carries has_valid_rendered_parent/viewable_parent without rendered rows
  const resErr = computeAdMetricsV2([
    makeEv({
      event_id: 'c_anom',
      event_type: 'ad_click',
      impression_id: 'imp_missing_rend',
      has_valid_rendered_parent: true,
      has_valid_viewable_parent: true,
      viewable_ts_ms: 1000,
      event_ts_ms: 2000
    }),
    makeEv({ event_id: 'r_other', event_type: 'ad_rendered', impression_id: 'imp_other', event_ts_ms: 1000 })
  ]);
  // 1 matched rendered click / 1 rendered = 100%, 1 matched viewable click / 0 viewable = 0% (denom 0).
  // Now test 2 matched rendered clicks on 1 rendered via server parent flag:
  const resOver100 = computeAdMetricsV2([
    makeEv({ event_id: 'r_only', event_type: 'ad_rendered', impression_id: 'imp_a', event_ts_ms: 1000 }),
    makeEv({ event_id: 'c_a', event_type: 'ad_click', impression_id: 'imp_a', event_ts_ms: 2000 }),
    makeEv({ event_id: 'c_b', event_type: 'ad_click', impression_id: 'imp_b', has_valid_rendered_parent: true, event_ts_ms: 2000 })
  ]);
  assert.strictEqual(resOver100.summary.rendered_ctr_pct, 200); // Never capped at 100%!
  assert.strictEqual(resOver100.summary.ctr_data_quality_error, true);
});

// Conversions, Smoothed CTR, Campaign Score, Pacing, Discrepancy, IST Timezone, PII Stripping, House Financials
test('Conversions, Smoothed CTR, Campaign Score, IST Timezone, PII Stripping & House Money Guard', () => {
  const istMidnightTest = getIstDateParts('2026-12-23T19:00:00Z'); // 2026-12-24 00:30 IST
  assert.strictEqual(istMidnightTest.dateStr, '2026-12-24');

  const valRes = validateAdEventV2Payload({
    event_type: 'ad_click',
    event_id: 'ev_1',
    impression_id: 'imp_1',
    campaign_id: 'c1',
    destination_type: 'medium',
    placement_id: 'feed',
    email: 'student@example.com',
    meta: { ip: '1.2.3.4', fingerprint: 'abc', safeTag: 'DBMS' }
  });
  assert.strictEqual(valRes.valid, true);
  assert.strictEqual(valRes.event.email, undefined);
  assert.strictEqual(valRes.event.meta.ip, undefined);
  assert.strictEqual(valRes.event.meta.fingerprint, undefined);
  assert.strictEqual(valRes.event.meta.safeTag, 'DBMS');

  const convRes = computeAdMetricsV2([
    makeEv({ event_id: 'r1', event_type: 'ad_rendered', impression_id: 'imp_conv', event_ts_ms: 1000 }),
    makeEv({ event_id: 'c1', event_type: 'ad_click', impression_id: 'imp_conv', event_ts_ms: 2000 }),
    makeEv({ event_id: 'cv1', event_type: 'ad_conversion', impression_id: 'imp_conv', conversion_type: 'pdf_open', event_ts_ms: 5000 }),
    // Unclicked conversion should NOT count as attributed
    makeEv({ event_id: 'cv_unclicked', event_type: 'ad_conversion', impression_id: 'imp_never_clicked', conversion_type: 'pdf_open', event_ts_ms: 6000 })
  ]);
  assert.strictEqual(convRes.summary.attributed_conversions, 1);
  assert.strictEqual(convRes.summary.conversion_rate_pct, 100);

  assert.strictEqual(computeSmoothedCtr(0, 0, 100, 0.02), 0.02);
  assert.strictEqual(computeCampaignScore({ contextRelevance: 1, priority: 1, freshness: 1, smoothedPerformance: 0.1, frequencyPenalty: 0 }), 0.91);
  assert.strictEqual(computePacingDeviationPct(25, 20), 25);
  assert.strictEqual(computeDiscrepancyPct(105, 100), 5);

  const houseMoney = computePaidFinancialMetrics({ cost: 500, uniqueClicks: 10, isHouse: true });
  assert.strictEqual(houseMoney.applicable, false);
  assert.strictEqual(houseMoney.cpc, null);
});

console.log(`\nTotal QA & Formula Tests Passed: ${passed}`);
