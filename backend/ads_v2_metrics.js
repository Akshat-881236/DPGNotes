/**
 * DPGNotes Native Ads Schema V2 Measurement & Serving Metrics Engine
 * Shared by Node.js backend endpoints and automated QA acceptance tests.
 * Fixed reporting timezone: Asia/Kolkata (IST, UTC+05:30).
 */
'use strict';

const ALLOWED_EVENT_TYPES = new Set([
  'ad_rendered',
  'ad_viewable',
  'ad_click',
  'ad_conversion'
]);

const ALLOWED_DESTINATIONS = new Set([
  'dpgnotes',
  'youtube',
  'linkedin',
  'medium',
  'github'
]);

const ALLOWED_PLACEMENTS = new Set([
  'header',
  'footer',
  'sidebar',
  'feed',
  'main',
  'in_article',
  'cover_video',
  'cover_image',
  'modal',
  'search',
  'other'
]);

const ALLOWED_DEVICE_TYPES = new Set([
  'mobile',
  'tablet',
  'desktop',
  'unknown'
]);

const ALLOWED_CAMPAIGN_KINDS = new Set([
  'house',
  'contributor_billed',
  'sponsored'
]);

const FORBIDDEN_PII_KEYS = new Set([
  'email',
  'visitoremail',
  'useremail',
  'contributoremail',
  'name',
  'username',
  'visitorname',
  'phone',
  'mobile',
  'contact',
  'ip',
  'ipaddress',
  'exact_location',
  'geolocation',
  'lat',
  'lng',
  'latitude',
  'longitude',
  'fingerprint',
  'devicefingerprint'
]);

const BOT_UA_REGEX = /bot|crawler|spider|slurp|bingbot|googlebot|mediapartners-google|duckduckbot|baiduspider|yandexbot|facebookexternalhit|twitterbot|linkedinbot|lighthouse|headlesschrome|puppeteer|playwright|curl|wget|python-requests|axios|postmanruntime/i;

/**
 * Computes Asia/Kolkata (IST) calendar & ISO-8601 week strings from any Date/timestamp.
 */
function getIstDateParts(input) {
  let d;
  if (input instanceof Date) {
    d = input;
  } else if (typeof input === 'number') {
    d = new Date(input);
  } else if (typeof input === 'string' && input.trim()) {
    d = new Date(input);
  } else {
    d = new Date();
  }
  if (isNaN(d.getTime())) d = new Date();

  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });

  const parts = {};
  for (const p of fmt.formatToParts(d)) {
    if (p.type !== 'literal') parts[p.type] = p.value;
  }

  const y = Number(parts.year);
  const m = Number(parts.month);
  const day = Number(parts.day);
  const hour = parts.hour === '24' ? '00' : parts.hour;

  const dateStr = `${parts.year}-${parts.month}-${parts.day}`;
  const monthStr = `${parts.year}-${parts.month}`;
  const hourKey = `${dateStr} ${hour}:00`;

  // Compute ISO-8601 week from IST calendar date in UTC arithmetic
  const istUtcDate = new Date(Date.UTC(y, m - 1, day));
  const dayNum = istUtcDate.getUTCDay() || 7; // 1 (Mon) .. 7 (Sun)
  istUtcDate.setUTCDate(istUtcDate.getUTCDate() + 4 - dayNum);
  const isoYear = istUtcDate.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil((((istUtcDate - yearStart) / 86400000) + 1) / 7);
  const weekStr = `${isoYear}-W${String(weekNo).padStart(2, '0')}`;

  return {
    dateStr,
    monthStr,
    hourKey,
    weekStr,
    isoTimestampMs: d.getTime()
  };
}

function normalizeDestinationType(raw) {
  const val = String(raw || '').toLowerCase().trim();
  if (val === 'dpgnotes_resource' || val === 'resource' || val === 'internal') return 'dpgnotes';
  if (val.includes('youtube')) return 'youtube';
  if (val.includes('linkedin')) return 'linkedin';
  if (val.includes('medium')) return 'medium';
  if (val.includes('github')) return 'github';
  return ALLOWED_DESTINATIONS.has(val) ? val : null;
}

function normalizePlacementId(raw) {
  const val = String(raw || 'feed').toLowerCase().trim();
  if (val === 'top') return 'header';
  if (val === 'bottom') return 'footer';
  if (val === 'image') return 'sidebar';
  return ALLOWED_PLACEMENTS.has(val) ? val : 'other';
}

function isBotUserAgent(ua) {
  if (!ua || typeof ua !== 'string') return false;
  return BOT_UA_REGEX.test(ua);
}

function sanitizeId(raw, maxLen = 120) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/[^a-zA-Z0-9_.:-]/g, '_').slice(0, maxLen);
}

/**
 * Strips any PII keys recursively from metadata bags before storage.
 */
function stripPiiFields(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (FORBIDDEN_PII_KEYS.has(String(k).toLowerCase())) continue;
    if (v === null || v === undefined) continue;
    if (typeof v === 'string' && /[^\s@]+@[^\s@]+\.[^\s@]+/.test(v)) continue;
    if (typeof v === 'object' && !Array.isArray(v)) {
      clean[k] = stripPiiFields(v);
    } else if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      clean[k] = typeof v === 'string' ? v.slice(0, 240) : v;
    }
  }
  return clean;
}

/**
 * Validates and normalizes an incoming Schema V2 ad telemetry event.
 */
function validateAdEventV2Payload(rawBody, allowlists = {}) {
  if (!rawBody || typeof rawBody !== 'object') {
    return { valid: false, error: 'Invalid JSON payload' };
  }

  const eventType = String(rawBody.event_type || '').trim();
  if (!ALLOWED_EVENT_TYPES.has(eventType)) {
    return { valid: false, error: `Invalid event_type: ${eventType}` };
  }

  const eventId = sanitizeId(rawBody.event_id || '');
  const impressionId = sanitizeId(rawBody.impression_id || '');
  const campaignId = sanitizeId(rawBody.campaign_id || rawBody.ad_id || '');
  const creativeId = sanitizeId(rawBody.creative_id || campaignId);
  const placementId = normalizePlacementId(rawBody.placement_id);
  const destinationType = normalizeDestinationType(rawBody.destination_type);

  if (!eventId) return { valid: false, error: 'event_id is required' };
  if (!impressionId && eventType !== 'ad_click' && eventType !== 'ad_conversion') {
    return { valid: false, error: 'impression_id is required' };
  }
  if (!campaignId) return { valid: false, error: 'campaign_id is required' };
  if (!destinationType) {
    return { valid: false, error: `Invalid destination_type: ${rawBody.destination_type}` };
  }

  if (allowlists.campaigns instanceof Set && allowlists.campaigns.size > 0 && !allowlists.campaigns.has(campaignId)) {
    return { valid: false, error: `Unknown campaign_id: ${campaignId}` };
  }
  if (allowlists.creatives instanceof Set && allowlists.creatives.size > 0 && !allowlists.creatives.has(creativeId)) {
    return { valid: false, error: `Unknown creative_id: ${creativeId}` };
  }

  const rawDevice = String(rawBody.device_type || 'unknown').toLowerCase().trim();
  const deviceType = ALLOWED_DEVICE_TYPES.has(rawDevice) ? rawDevice : 'unknown';

  const rawKind = String(rawBody.campaign_kind || 'house').toLowerCase().trim();
  const campaignKind = ALLOWED_CAMPAIGN_KINDS.has(rawKind) ? rawKind : 'house';

  const ist = getIstDateParts(rawBody.client_ts || Date.now());

  return {
    valid: true,
    event: {
      schema_version: 2,
      event_id: eventId,
      event_type: eventType,
      impression_id: impressionId || 'orphan_missing_impression',
      campaign_id: campaignId,
      creative_id: creativeId || campaignId,
      placement_id: placementId,
      destination_type: destinationType,
      campaign_kind: campaignKind,
      page_type: sanitizeId(String(rawBody.page_type || 'general'), 60).toLowerCase(),
      subject: sanitizeId(String(rawBody.subject || 'general'), 80).toLowerCase(),
      device_type: deviceType,
      session_id: sanitizeId(String(rawBody.session_id || ''), 80) || null,
      actor_hash: sanitizeId(String(rawBody.actor_hash || ''), 80) || null,
      conversion_type: eventType === 'ad_conversion'
        ? sanitizeId(String(rawBody.conversion_type || 'resource_open'), 60).toLowerCase()
        : null,
      is_internal: Boolean(rawBody.is_internal || rawBody.is_test),
      is_test: Boolean(rawBody.is_test),
      is_bot: Boolean(rawBody.is_bot),
      date_ist: ist.dateStr,
      week_ist: ist.weekStr,
      month_ist: ist.monthStr,
      hour_ist: ist.hourKey,
      event_ts_ms: ist.isoTimestampMs,
      meta: stripPiiFields(rawBody.meta || {})
    }
  };
}

function pct(numerator, denominator) {
  if (!denominator || denominator <= 0) return 0;
  return parseFloat(((numerator / denominator) * 100).toFixed(2));
}

function round4(val) {
  return parseFloat((Number(val) || 0).toFixed(4));
}

/**
 * Computes Smoothed CTR using Bayesian prior.
 */
function computeSmoothedCtr(uniqueClickedViewable, viewableImpressions, priorStrength = 100, priorCtr = 0.02) {
  const denom = (Number(viewableImpressions) || 0) + priorStrength;
  if (denom <= 0) return 0;
  return round4(((Number(uniqueClickedViewable) || 0) + priorStrength * priorCtr) / denom);
}

/**
 * Computes weighted Campaign Score for serving & fair rotation.
 */
function computeCampaignScore({
  contextRelevance = 0,
  priority = 0.5,
  freshness = 0.5,
  smoothedPerformance = 0.02,
  frequencyPenalty = 0
} = {}) {
  const score =
    (0.50 * Number(contextRelevance || 0)) +
    (0.25 * Number(priority || 0)) +
    (0.15 * Number(freshness || 0)) +
    (0.10 * Number(smoothedPerformance || 0)) -
    Number(frequencyPenalty || 0);
  return round4(score);
}

function computePacingDeviationPct(actualDeliveryPct, expectedDeliveryPct) {
  if (!expectedDeliveryPct || expectedDeliveryPct <= 0) return null;
  return parseFloat((((actualDeliveryPct - expectedDeliveryPct) / expectedDeliveryPct) * 100).toFixed(2));
}

function computeDiscrepancyPct(systemACount, systemBCount) {
  if (!systemBCount || systemBCount <= 0) return systemACount === 0 ? 0 : 100;
  return parseFloat(((Math.abs(systemACount - systemBCount) / systemBCount) * 100).toFixed(2));
}

/**
 * Computes financial KPIs ONLY when real positive cost exists; returns null for house ads.
 */
function computePaidFinancialMetrics({ cost = 0, revenue = 0, uniqueClicks = 0, viewableImpressions = 0, conversions = 0, isHouse = true } = {}) {
  const realCost = Number(cost) || 0;
  if (isHouse || realCost <= 0) {
    return { cpc: null, cpm: null, cpa: null, roas: null, applicable: false };
  }
  return {
    applicable: true,
    cpc: uniqueClicks > 0 ? parseFloat((realCost / uniqueClicks).toFixed(2)) : null,
    cpm: viewableImpressions > 0 ? parseFloat(((realCost / viewableImpressions) * 1000).toFixed(2)) : null,
    cpa: conversions > 0 ? parseFloat((realCost / conversions).toFixed(2)) : null,
    roas: revenue > 0 ? parseFloat((revenue / realCost).toFixed(2)) : 0
  };
}

/**
 * Core Schema V2 Metrics Engine.
 * Enforces:
 * - event_id deduplication
 * - bot/internal/test exclusion from primary metrics (tracked in data quality)
 * - matched impression_id numerator/denominator for Rendered CTR and Viewable CTR
 * - separate channel numerators and denominators
 * - weekly CTR from summed weekly numerators/denominators (never averaged daily CTRs)
 * - never caps CTR at 100%; flags >100% as data quality error and <100 viewable as low sample
 */
function computeAdMetricsV2(rawEvents = [], options = {}) {
  const duplicateRecordsCountFromDb = Number(options.duplicateRecordsCount || 0);
  const priorStrength = typeof options.priorStrength === 'number' ? options.priorStrength : 100;
  const priorCtr = typeof options.priorCtr === 'number' ? options.priorCtr : 0.02;

  const seenEventIds = new Set();
  let inlineDuplicateCount = 0;
  let internalOrTestEventsCount = 0;
  let botEventsCount = 0;
  let totalEventRecords = 0;

  const dedupedValidEvents = [];

  for (const ev of rawEvents) {
    if (!ev || Number(ev.schema_version) !== 2) continue;
    totalEventRecords++;

    const evId = String(ev.event_id || '').trim();
    if (!evId) continue;
    if (seenEventIds.has(evId)) {
      inlineDuplicateCount++;
      continue;
    }
    seenEventIds.add(evId);

    const dupAttr = Number(ev.duplicate_count || 0);
    if (dupAttr > 0) {
      inlineDuplicateCount += dupAttr;
    }

    if (ev.is_internal || ev.is_test) {
      internalOrTestEventsCount++;
      continue;
    }
    if (ev.is_bot) {
      botEventsCount++;
      continue;
    }

    dedupedValidEvents.push(ev);
  }

  const totalDuplicateRecords = inlineDuplicateCount + duplicateRecordsCountFromDb;
  const totalEventRecordsWithDuplicates = totalEventRecords + duplicateRecordsCountFromDb;

  // Build impression lifecycle maps
  const renderedMap = new Map(); // impression_id -> rendered event
  const viewableMap = new Map(); // impression_id -> viewable event
  const clickEvents = [];
  const conversionEvents = [];

  for (const ev of dedupedValidEvents) {
    const impId = ev.impression_id;
    if (ev.event_type === 'ad_rendered') {
      if (impId && impId !== 'orphan_missing_impression' && !renderedMap.has(impId)) {
        renderedMap.set(impId, ev);
      }
    } else if (ev.event_type === 'ad_viewable') {
      if (impId && impId !== 'orphan_missing_impression' && !viewableMap.has(impId)) {
        viewableMap.set(impId, ev);
      }
    } else if (ev.event_type === 'ad_click') {
      clickEvents.push(ev);
    } else if (ev.event_type === 'ad_conversion') {
      conversionEvents.push(ev);
    }
  }

  const rawClicks = clickEvents.length;
  const uniqueClickedAllSet = new Set();
  const uniqueClickedRenderedSet = new Set();
  const uniqueClickedViewableSet = new Set();
  const fastClickImpSet = new Set();
  let orphanClicks = 0;

  for (const clk of clickEvents) {
    const impId = clk.impression_id;
    const rend = impId ? renderedMap.get(impId) : null;
    const view = impId ? viewableMap.get(impId) : null;

    const hasRendered = Boolean(rend || clk.has_valid_rendered_parent === true);
    const hasViewable = Boolean(view || clk.has_valid_viewable_parent === true);

    if (!hasRendered) {
      orphanClicks++;
      continue;
    }

    uniqueClickedAllSet.add(impId);
    uniqueClickedRenderedSet.add(impId);

    const viewTs = view ? Number(view.event_ts_ms || 0) : Number(clk.viewable_ts_ms || 0);
    const clickTs = Number(clk.event_ts_ms || 0);
    const isBeforeViewability = !hasViewable || Boolean(clk.fast_click) || (viewTs > 0 && clickTs > 0 && clickTs < viewTs);

    if (isBeforeViewability) {
      fastClickImpSet.add(impId);
    } else {
      uniqueClickedViewableSet.add(impId);
    }
  }

  // Conversions attributed to valid clicked impressions
  const validConversionIds = new Set();
  for (const conv of conversionEvents) {
    const impId = conv.impression_id;
    if (impId && uniqueClickedRenderedSet.has(impId)) {
      validConversionIds.add(conv.event_id);
    }
  }

  const renderedImpressions = renderedMap.size;
  const viewableImpressions = viewableMap.size;
  const uniqueClickedRendered = uniqueClickedRenderedSet.size;
  const uniqueClickedViewable = uniqueClickedViewableSet.size;
  const uniqueClickedImpressions = uniqueClickedAllSet.size;
  const attributedConversions = validConversionIds.size;

  const reachedSessions = new Set();
  for (const ev of viewableMap.values()) {
    const sKey = ev.session_id || ev.actor_hash;
    if (sKey) reachedSessions.add(sKey);
  }

  const renderedCtrPct = pct(uniqueClickedRendered, renderedImpressions);
  const viewableCtrPct = pct(uniqueClickedViewable, viewableImpressions);

  // Check data integrity alerts (NEVER cap CTR at 100%)
  const dataQualityErrors = [];
  if (uniqueClickedRendered > renderedImpressions || renderedCtrPct > 100) {
    dataQualityErrors.push(`Rendered CTR anomaly (${renderedCtrPct}%): matched clicks (${uniqueClickedRendered}) exceed rendered impressions (${renderedImpressions}).`);
  }
  if (uniqueClickedViewable > viewableImpressions || viewableCtrPct > 100) {
    dataQualityErrors.push(`Viewable CTR anomaly (${viewableCtrPct}%): matched viewable clicks (${uniqueClickedViewable}) exceed viewable impressions (${viewableImpressions}).`);
  }

  // Channel Breakdown (independent numerator & denominator per channel)
  const channels = {};
  for (const dest of ALLOWED_DESTINATIONS) {
    const chRendered = new Set();
    const chViewable = new Set();
    const chUniqueClickRendered = new Set();
    const chUniqueClickViewable = new Set();
    let chRawClicks = 0;
    let chConversions = 0;

    for (const [impId, ev] of renderedMap.entries()) {
      if (ev.destination_type === dest) chRendered.add(impId);
    }
    for (const [impId, ev] of viewableMap.entries()) {
      if (ev.destination_type === dest) chViewable.add(impId);
    }
    for (const clk of clickEvents) {
      const impId = clk.impression_id;
      const rend = renderedMap.get(impId);
      const effDest = rend ? rend.destination_type : clk.destination_type;
      if (effDest !== dest) continue;
      chRawClicks++;
      if (uniqueClickedRenderedSet.has(impId)) chUniqueClickRendered.add(impId);
      if (uniqueClickedViewableSet.has(impId)) chUniqueClickViewable.add(impId);
    }
    for (const conv of conversionEvents) {
      const rend = renderedMap.get(conv.impression_id);
      if (rend && rend.destination_type === dest && validConversionIds.has(conv.event_id)) {
        chConversions++;
      }
    }

    const chVImp = chViewable.size;
    const chUCV = chUniqueClickViewable.size;
    const chUCR = chUniqueClickRendered.size;
    channels[dest] = {
      destination_type: dest,
      rendered_impressions: chRendered.size,
      viewable_impressions: chVImp,
      viewability_rate_pct: pct(chVImp, chRendered.size),
      raw_clicks: chRawClicks,
      unique_clicked_rendered: chUCR,
      unique_clicked_viewable: chUCV,
      rendered_ctr_pct: pct(chUCR, chRendered.size),
      viewable_ctr_pct: pct(chUCV, chVImp),
      channel_click_share_pct: pct(chUCR, uniqueClickedImpressions),
      channel_impression_share_pct: pct(chVImp, viewableImpressions),
      attributed_conversions: chConversions,
      conversion_rate_pct: pct(chConversions, chUCR),
      low_sample: chVImp < 100
    };
  }

  // Time Series Aggregation (Weekly & Daily in Asia/Kolkata)
  const buildSeries = (bucketField) => {
    const bucketMap = new Map();
    const ensureBucket = (key) => {
      if (!bucketMap.has(key)) {
        bucketMap.set(key, {
          bucket: key,
          renderedSet: new Set(),
          viewableSet: new Set(),
          uniqueClickRenderedSet: new Set(),
          uniqueClickViewableSet: new Set(),
          rawClicks: 0,
          conversions: 0,
          channelClicks: { dpgnotes: 0, youtube: 0, linkedin: 0, medium: 0, github: 0 },
          channelViewable: { dpgnotes: 0, youtube: 0, linkedin: 0, medium: 0, github: 0 }
        });
      }
      return bucketMap.get(key);
    };

    for (const [impId, ev] of renderedMap.entries()) {
      ensureBucket(ev[bucketField] || 'unknown').renderedSet.add(impId);
    }
    for (const [impId, ev] of viewableMap.entries()) {
      const b = ensureBucket(ev[bucketField] || 'unknown');
      b.viewableSet.add(impId);
      if (b.channelViewable[ev.destination_type] !== undefined) {
        b.channelViewable[ev.destination_type]++;
      }
    }
    for (const clk of clickEvents) {
      const impId = clk.impression_id;
      const rend = renderedMap.get(impId);
      const bucketKey = (rend ? rend[bucketField] : clk[bucketField]) || clk[bucketField] || 'unknown';
      const b = ensureBucket(bucketKey);
      b.rawClicks++;
      if (uniqueClickedRenderedSet.has(impId)) {
        b.uniqueClickRenderedSet.add(impId);
        const dest = rend ? rend.destination_type : clk.destination_type;
        if (b.channelClicks[dest] !== undefined) b.channelClicks[dest]++;
      }
      if (uniqueClickedViewableSet.has(impId)) {
        b.uniqueClickViewableSet.add(impId);
      }
    }
    for (const conv of conversionEvents) {
      if (!validConversionIds.has(conv.event_id)) continue;
      const rend = renderedMap.get(conv.impression_id);
      const bucketKey = (rend ? rend[bucketField] : conv[bucketField]) || conv[bucketField] || 'unknown';
      ensureBucket(bucketKey).conversions++;
    }

    const sortedKeys = Array.from(bucketMap.keys()).sort();
    return sortedKeys.map((k, idx, arr) => {
      const b = bucketMap.get(k);
      const rImp = b.renderedSet.size;
      const vImp = b.viewableSet.size;
      const ucRend = b.uniqueClickRenderedSet.size;
      const ucView = b.uniqueClickViewableSet.size;

      // 4-week rolling CTR computed over summed last 4 buckets when weekly
      const start4 = Math.max(0, idx - 3);
      let rollNum = 0;
      let rollDen = 0;
      for (let j = start4; j <= idx; j++) {
        const rb = bucketMap.get(arr[j]);
        rollNum += rb.uniqueClickViewableSet.size;
        rollDen += rb.viewableSet.size;
      }

      return {
        bucket: k,
        rendered_impressions: rImp,
        viewable_impressions: vImp,
        viewability_rate_pct: pct(vImp, rImp),
        raw_clicks: b.rawClicks,
        unique_clicked_rendered: ucRend,
        unique_clicked_viewable: ucView,
        rendered_ctr_pct: pct(ucRend, rImp),
        viewable_ctr_pct: pct(ucView, vImp),
        rolling_4w_ctr_pct: pct(rollNum, rollDen),
        rolling_4w_numerator: rollNum,
        rolling_4w_denominator: rollDen,
        conversions: b.conversions,
        conversion_rate_pct: pct(b.conversions, ucRend),
        low_sample: vImp < 100,
        ctr_error: ucView > vImp || ucRend > rImp,
        channel_clicks: b.channelClicks,
        channel_viewable: b.channelViewable
      };
    });
  };

  const weekly = buildSeries('week_ist');
  const daily = buildSeries('date_ist');

  // Four Week Rolling CTR at latest snapshot
  const last4Weeks = weekly.slice(-4);
  const roll4Num = last4Weeks.reduce((acc, w) => acc + w.unique_clicked_viewable, 0);
  const roll4Den = last4Weeks.reduce((acc, w) => acc + w.viewable_impressions, 0);

  // Campaign Share of Voice (SoV within same placement across the reporting period)
  const placementTotals = new Map();
  const campaignBuckets = new Map();
  for (const [impId, ev] of viewableMap.entries()) {
    const pId = ev.placement_id || 'other';
    placementTotals.set(pId, (placementTotals.get(pId) || 0) + 1);
    const cKey = `${ev.campaign_id}__${pId}`;
    if (!campaignBuckets.has(cKey)) {
      campaignBuckets.set(cKey, {
        campaign_id: ev.campaign_id,
        placement_id: pId,
        destination_type: ev.destination_type,
        campaign_kind: ev.campaign_kind || 'house',
        rendered: 0,
        viewable: 0,
        uniqueClickedRendered: 0,
        uniqueClickedViewable: 0,
        rawClicks: 0,
        conversions: 0
      });
    }
    campaignBuckets.get(cKey).viewable++;
  }
  for (const [impId, ev] of renderedMap.entries()) {
    const pId = ev.placement_id || 'other';
    const cKey = `${ev.campaign_id}__${pId}`;
    if (!campaignBuckets.has(cKey)) {
      campaignBuckets.set(cKey, {
        campaign_id: ev.campaign_id,
        placement_id: pId,
        destination_type: ev.destination_type,
        campaign_kind: ev.campaign_kind || 'house',
        rendered: 0,
        viewable: 0,
        uniqueClickedRendered: 0,
        uniqueClickedViewable: 0,
        rawClicks: 0,
        conversions: 0
      });
    }
    campaignBuckets.get(cKey).rendered++;
  }
  for (const clk of clickEvents) {
    const impId = clk.impression_id;
    const rend = renderedMap.get(impId);
    if (!rend) continue;
    const cKey = `${rend.campaign_id}__${rend.placement_id || 'other'}`;
    const cb = campaignBuckets.get(cKey);
    if (!cb) continue;
    cb.rawClicks++;
  }
  for (const impId of uniqueClickedRenderedSet) {
    const rend = renderedMap.get(impId);
    if (!rend) continue;
    const cb = campaignBuckets.get(`${rend.campaign_id}__${rend.placement_id || 'other'}`);
    if (cb) cb.uniqueClickedRendered++;
  }
  for (const impId of uniqueClickedViewableSet) {
    const rend = renderedMap.get(impId);
    if (!rend) continue;
    const cb = campaignBuckets.get(`${rend.campaign_id}__${rend.placement_id || 'other'}`);
    if (cb) cb.uniqueClickedViewable++;
  }
  for (const cid of validConversionIds) {
    const conv = conversionEvents.find(c => c.event_id === cid);
    if (!conv) continue;
    const rend = renderedMap.get(conv.impression_id);
    if (!rend) continue;
    const cb = campaignBuckets.get(`${rend.campaign_id}__${rend.placement_id || 'other'}`);
    if (cb) cb.conversions++;
  }

  const campaignBreakdown = Array.from(campaignBuckets.values()).map(cb => {
    const placementViewable = placementTotals.get(cb.placement_id) || 0;
    return {
      ...cb,
      viewability_rate_pct: pct(cb.viewable, cb.rendered),
      rendered_ctr_pct: pct(cb.uniqueClickedRendered, cb.rendered),
      viewable_ctr_pct: pct(cb.uniqueClickedViewable, cb.viewable),
      share_of_voice_pct: pct(cb.viewable, placementViewable),
      smoothed_ctr: computeSmoothedCtr(cb.uniqueClickedViewable, cb.viewable, priorStrength, priorCtr),
      conversion_rate_pct: pct(cb.conversions, cb.uniqueClickedRendered),
      low_sample: cb.viewable < 100
    };
  });

  return {
    schema_version: 2,
    timezone: 'Asia/Kolkata',
    summary: {
      rendered_impressions: renderedImpressions,
      viewable_impressions: viewableImpressions,
      viewability_rate_pct: pct(viewableImpressions, renderedImpressions),
      raw_clicks: rawClicks,
      unique_clicked_impressions: uniqueClickedImpressions,
      unique_clicked_rendered_impressions: uniqueClickedRendered,
      unique_clicked_viewable_impressions: uniqueClickedViewable,
      rendered_ctr_pct: renderedCtrPct,
      viewable_ctr_pct: viewableCtrPct,
      rolling_4w_ctr_pct: pct(roll4Num, roll4Den),
      rolling_4w_numerator: roll4Num,
      rolling_4w_denominator: roll4Den,
      smoothed_ctr: computeSmoothedCtr(uniqueClickedViewable, viewableImpressions, priorStrength, priorCtr),
      frequency: reachedSessions.size > 0 ? parseFloat((viewableImpressions / reachedSessions.size).toFixed(2)) : 0,
      unique_reached_sessions: reachedSessions.size,
      attributed_conversions: attributedConversions,
      conversion_rate_pct: pct(attributedConversions, uniqueClickedRendered),
      low_sample: viewableImpressions < 100,
      ctr_data_quality_error: dataQualityErrors.length > 0,
      data_quality_errors: dataQualityErrors
    },
    data_quality: {
      orphan_clicks: orphanClicks,
      orphan_click_rate_pct: pct(orphanClicks, rawClicks),
      duplicate_event_records: totalDuplicateRecords,
      total_event_records: totalEventRecordsWithDuplicates,
      duplicate_event_rate_pct: pct(totalDuplicateRecords, totalEventRecordsWithDuplicates),
      repeat_clicks: Math.max(0, rawClicks - uniqueClickedImpressions),
      repeat_click_rate_pct: pct(Math.max(0, rawClicks - uniqueClickedImpressions), rawClicks),
      internal_or_test_events: internalOrTestEventsCount,
      internal_traffic_share_pct: pct(internalOrTestEventsCount, totalEventRecords),
      bot_events_excluded: botEventsCount,
      fast_clicks: fastClickImpSet.size,
      fast_click_rate_pct: pct(fastClickImpSet.size, uniqueClickedImpressions)
    },
    channels,
    weekly,
    daily,
    campaign_breakdown: campaignBreakdown
  };
}

module.exports = {
  ALLOWED_EVENT_TYPES,
  ALLOWED_DESTINATIONS,
  ALLOWED_PLACEMENTS,
  ALLOWED_DEVICE_TYPES,
  ALLOWED_CAMPAIGN_KINDS,
  FORBIDDEN_PII_KEYS,
  getIstDateParts,
  normalizeDestinationType,
  normalizePlacementId,
  isBotUserAgent,
  sanitizeId,
  stripPiiFields,
  validateAdEventV2Payload,
  computeSmoothedCtr,
  computeCampaignScore,
  computePacingDeviationPct,
  computeDiscrepancyPct,
  computePaidFinancialMetrics,
  computeAdMetricsV2
};
