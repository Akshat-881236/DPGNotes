/**
 * DPGNotes Dynamic UTM Attribution & Software Product Metrics Helper
 * Shared between backend server endpoints and automated verification tests.
 */
'use strict';

function normalizeUtmKey(raw) {
  if (raw === undefined || raw === null) return '';
  const cleaned = String(raw)
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9._-]/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned.slice(0, 80);
}

function buildSourceReferenceId(sourceRaw, mediumRaw = '', referrerRaw = '') {
  const srcSlug = normalizeUtmKey(sourceRaw);
  if (srcSlug) return { referenceId: `src_${srcSlug}`, docId: srcSlug, sourceSlug: srcSlug, displayLabel: String(sourceRaw).trim() };
  const medSlug = normalizeUtmKey(mediumRaw);
  if (medSlug) return { referenceId: `src_med_${medSlug}`, docId: `med-${medSlug}`, sourceSlug: `med-${medSlug}`, displayLabel: String(mediumRaw).trim() };
  let refHost = '';
  if (referrerRaw) {
    try {
      refHost = new URL(String(referrerRaw)).hostname.replace(/^www\./, '');
    } catch (_) {
      refHost = String(referrerRaw).trim();
    }
  }
  const refSlug = normalizeUtmKey(refHost);
  if (refSlug) return { referenceId: `src_ref_${refSlug}`, docId: `ref-${refSlug}`, sourceSlug: `ref-${refSlug}`, displayLabel: refHost || refSlug };
  return { referenceId: 'src_direct', docId: 'direct', sourceSlug: 'direct', displayLabel: 'Direct' };
}

function buildCampaignDocId(sourceSlug, campaignRaw) {
  const s = normalizeUtmKey(sourceSlug) || 'direct';
  const c = normalizeUtmKey(campaignRaw) || 'none';
  return `${s}__${c}`.slice(0, 160);
}

function extractUtmParamsFromObject(input = {}) {
  const p = input && typeof input === 'object' ? input : {};
  const pick = (...keys) => {
    for (const k of keys) {
      if (p[k] !== undefined && p[k] !== null && String(p[k]).trim() !== '') {
        return String(p[k]).trim().slice(0, 200);
      }
    }
    return '';
  };
  return {
    utm_source: pick('utm_source', 'utm-source', 'source', 'src', 'ref_source'),
    utm_medium: pick('utm_medium', 'utm-medium', 'medium'),
    utm_campaign: pick('utm_campaign', 'utm-campaign', 'campaign'),
    utm_term: pick('utm_term', 'utm-term', 'term'),
    utm_content: pick('utm_content', 'utm-content', 'content'),
    utm_id: pick('utm_id', 'utm-id', 'campaign_id'),
    utm_source_platform: pick('utm_source_platform', 'utm-source-platform'),
    utm_creative_format: pick('utm_creative_format', 'utm-creative-format'),
    utm_marketing_tactic: pick('utm_marketing_tactic', 'utm-marketing-tactic'),
    gclid: pick('gclid'),
    fbclid: pick('fbclid'),
    referrer: pick('utm_referrer', 'utm-referrer', 'referrer', 'ref')
  };
}

function computeProductSummaryMetrics(sourceDocs = [], campaignDocs = []) {
  let totalUtmImpressions = 0;
  let totalUniqueVisitors = 0;
  let totalUniqueSessions = 0;
  let totalReturningImpressions = 0;
  let totalFirstTouch = 0;
  let totalLastTouch = 0;

  const sources = (Array.isArray(sourceDocs) ? sourceDocs : []).map((d) => {
    const imp = Math.max(0, Number(d.impressions || 0));
    const uniqV = Math.max(0, Number(d.uniqueVisitors || 0));
    const uniqS = Math.max(0, Number(d.uniqueSessions || 0));
    const ret = Math.max(0, Number(d.returningImpressions !== undefined ? d.returningImpressions : Math.max(0, imp - uniqV)));
    const ft = Math.max(0, Number(d.firstTouchCount || 0));
    const lt = Math.max(0, Number(d.lastTouchCount || 0));

    totalUtmImpressions += imp;
    totalUniqueVisitors += uniqV;
    totalUniqueSessions += uniqS;
    totalReturningImpressions += ret;
    totalFirstTouch += ft;
    totalLastTouch += lt;

    const repeatRatePct = imp > 0 ? Number(((ret / imp) * 100).toFixed(1)) : 0;
    const stickiness = uniqV > 0 ? Number((imp / uniqV).toFixed(2)) : 0;

    return {
      ...d,
      impressions: imp,
      uniqueVisitors: uniqV,
      uniqueSessions: uniqS,
      returningImpressions: ret,
      firstTouchCount: ft,
      lastTouchCount: lt,
      repeatRatePct,
      stickiness
    };
  }).sort((a, b) => b.impressions - a.impressions);

  const campaigns = (Array.isArray(campaignDocs) ? campaignDocs : []).map((c) => {
    const imp = Math.max(0, Number(c.impressions || 0));
    const uniqV = Math.max(0, Number(c.uniqueVisitors || 0));
    const ret = Math.max(0, Number(c.returningImpressions !== undefined ? c.returningImpressions : Math.max(0, imp - uniqV)));
    return {
      ...c,
      impressions: imp,
      uniqueVisitors: uniqV,
      uniqueSessions: Math.max(0, Number(c.uniqueSessions || 0)),
      returningImpressions: ret,
      repeatRatePct: imp > 0 ? Number(((ret / imp) * 100).toFixed(1)) : 0
    };
  }).sort((a, b) => b.impressions - a.impressions);

  const activeCampaignsCount = campaigns.filter((c) => c.utm_campaign && c.utm_campaign !== '(none)').length;
  const repeatAcquisitionPct = totalUtmImpressions > 0
    ? Number(((totalReturningImpressions / totalUtmImpressions) * 100).toFixed(1))
    : 0;

  return {
    summary: {
      uniqueSourcesCount: sources.length,
      totalUtmImpressions,
      totalUniqueVisitors,
      totalUniqueSessions,
      totalReturningImpressions,
      repeatAcquisitionPct,
      activeCampaignsCount,
      totalFirstTouch,
      totalLastTouch
    },
    sources,
    campaigns
  };
}

module.exports = {
  normalizeUtmKey,
  buildSourceReferenceId,
  buildCampaignDocId,
  extractUtmParamsFromObject,
  computeProductSummaryMetrics
};
