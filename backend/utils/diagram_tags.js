/**
 * DPGNotes Diagram Tag Parser & Orphaned Tag-ID Provisioning Crawler
 * Shared between Express backend endpoints and unit tests.
 */
'use strict';

const CUSTOM_DIAGRAM_TAG_NAMES = [
  'dpg-diagram', 'block-diagram', 'BlockDiagram',
  'Rectangle', 'dpg-rectangle',
  'Oval', 'dpg-oval',
  'Hexagon', 'dpg-hexagon',
  'Diamond', 'dpg-diamond',
  'Circle', 'dpg-circle',
  'Parallelogram', 'dpg-parallelogram',
  'Cylinder', 'dpg-cylinder',
  'Arrow', 'dpg-arrow',
  'ArrToDown', 'dpg-arr-to-down', 'arr-to-down',
  'ArrToUp', 'dpg-arr-to-up', 'arr-to-up'
];

const DIAGRAM_OPEN_TAG_RE = new RegExp(
  `<(${CUSTOM_DIAGRAM_TAG_NAMES.join('|')})(\\b[^>]*?)(\\/?)>`,
  'gi'
);

function normalizeTagType(rawName) {
  const clean = String(rawName || '').toLowerCase().replace(/^dpg-/, '');
  if (clean === 'diagram' || clean === 'block-diagram' || clean === 'blockdiagram') return 'BlockPreset';
  if (clean === 'arrtodown' || clean === 'arr-to-down') return 'ArrToDown';
  if (clean === 'arrtoup' || clean === 'arr-to-up') return 'ArrToUp';
  if (clean === 'arrow') return 'Arrow';
  if (clean === 'oval') return 'Oval';
  if (clean === 'hexagon') return 'Hexagon';
  if (clean === 'diamond') return 'Diamond';
  if (clean === 'circle') return 'Circle';
  if (clean === 'parallelogram') return 'Parallelogram';
  if (clean === 'cylinder') return 'Cylinder';
  return 'Rectangle';
}

function getAttrValue(attrString, attrName) {
  if (!attrString) return '';
  const re = new RegExp(`(?:^|\\s)${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\\x60]+))`, 'i');
  const m = attrString.match(re);
  if (!m) return '';
  return String(m[1] !== undefined ? m[1] : (m[2] !== undefined ? m[2] : (m[3] || ''))).trim();
}

function upsertAttr(attrString, attrName, value) {
  const re = new RegExp(`(^|\\s)(${attrName})\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s"'=<>\\x60]+)`, 'i');
  const safeVal = String(value).replace(/"/g, '&quot;');
  if (re.test(attrString)) {
    return attrString.replace(re, `$1${attrName}="${safeVal}"`);
  }
  const trimmedEnd = attrString.replace(/\s+$/, '');
  return `${trimmedEnd} ${attrName}="${safeVal}"`;
}

function extractDiagramTokenIds(markup) {
  if (!markup || typeof markup !== 'string') return [];
  const ids = new Set();
  const re = new RegExp(DIAGRAM_OPEN_TAG_RE.source, 'gi');
  let m;
  while ((m = re.exec(markup)) !== null) {
    const tok = getAttrValue(m[2] || '', 'action-token-id');
    if (tok) ids.add(tok);
  }
  return Array.from(ids);
}

function generateCrawlerTokenId(uid = 'system') {
  const uidPrefix = String(uid || 'sys').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'sys';
  const rand = Math.random().toString(36).slice(2, 7);
  return `dpgdt_${uidPrefix}_${Date.now().toString(36)}${rand}`;
}

/**
 * Crawls raw HTML/Markdown text for custom DPGNotes diagram tags without a verified Firestore
 * action-token-id, stamps generated attributes (`action-token-id`, fallback `id`/`element-id`),
 * and records every newly minted token descriptor in `outRecords`.
 */
function crawlAndStampMarkup(markup, validTokenSet, options = {}, outRecords = []) {
  if (!markup || typeof markup !== 'string') return { updatedMarkup: markup || '', changed: false };
  const uid = String(options.contributorUid || 'system').slice(0, 128);
  const sourceDocType = String(options.sourceDocType || 'unknown');
  const sourceDocId = String(options.sourceDocId || '');
  const sourcePage = String(options.sourcePage || '/crawler');

  let changed = false;
  let tagSeq = 0;

  const updatedMarkup = markup.replace(DIAGRAM_OPEN_TAG_RE, function (fullMatch, tagName, rawAttrs, selfCloseSlash) {
    let attrs = rawAttrs || '';
    const existingTok = getAttrValue(attrs, 'action-token-id');
    const isAlreadyValid = Boolean(existingTok && validTokenSet && validTokenSet.has(existingTok));

    if (isAlreadyValid) {
      return fullMatch;
    }

    changed = true;
    tagSeq += 1;
    const tagType = normalizeTagType(tagName);
    let elId = getAttrValue(attrs, 'element-id');
    let domId = getAttrValue(attrs, 'id');
    if (!domId) {
      domId = `dpg_tag_${Date.now().toString(36)}_${tagSeq}`;
      attrs = upsertAttr(attrs, 'id', domId);
    }
    if (!elId && tagType !== 'BlockPreset') {
      elId = `blk_${tagType.toLowerCase()}_${tagSeq}`;
      attrs = upsertAttr(attrs, 'element-id', elId);
    }

    const newTokenId = generateCrawlerTokenId(uid);
    attrs = upsertAttr(attrs, 'action-token-id', newTokenId);
    if (validTokenSet) validTokenSet.add(newTokenId);

    const arrowPorts = {};
    const portPairs = [
      ['topIn', 'top-arrow-in-id'],
      ['topOut', 'top-arrow-out-id'],
      ['inlineIn', 'inline-arrow-in-id'],
      ['inlineOut', 'inline-arrow-out-id'],
      ['bottomIn', 'bottom-arrow-in-id'],
      ['bottomOut', 'bottom-arrow-out-id']
    ];
    portPairs.forEach(([key, attrName]) => {
      const pv = getAttrValue(attrs, attrName);
      if (pv) arrowPorts[key] = pv;
    });

    outRecords.push({
      tokenId: newTokenId,
      contributorUid: uid,
      tagType,
      elementId: elId || domId,
      destinationBlockId: getAttrValue(attrs, 'destination-block-id'),
      noaCount: Math.max(0, Number(getAttrValue(attrs, 'noa-count') || 0)),
      arrowPorts,
      sourcePage,
      sourceDocType,
      sourceDocId,
      provisionedByCrawler: true,
      status: 'verified',
      createdAtIso: new Date().toISOString()
    });

    return `<${tagName}${attrs}${selfCloseSlash ? ' /' : ''}>`;
  });

  return { updatedMarkup, changed };
}

module.exports = {
  CUSTOM_DIAGRAM_TAG_NAMES,
  normalizeTagType,
  extractDiagramTokenIds,
  generateCrawlerTokenId,
  crawlAndStampMarkup
};
