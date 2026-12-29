/**
 * DPGNotes IndexedDB Analytics Batching & 08:00 PM IST Daily Sync Engine (dpg-analytics-sync.js)
 *
 * Protocol:
 * 1. Direct/Manual mutations (PDF Upload, Quiz Publish, Solution Publish/Edit, Deletes, Manual Votes/Shares)
 *    write directly to Firestore immediately and call invalidateCache(...) where applicable.
 * 2. Automatic page-load analytics & telemetry (Resource Analytics, Video Views, Solution Screentime/Views,
 *    Visitor Metrics, Navigation History, Search CTR, Native Ad Render/Viewable Telemetry, Website Telemetry)
 *    are buffered locally in IndexedDB (pending_analytics) rather than calling Firestore per page load.
 * 3. Scheduled Flush at 08:00 PM IST (20:00 Asia/Kolkata) daily:
 *    - Any record created BEFORE 20:00:00 IST gets cutoffTsMs = that day's 20:00:00 IST.
 *    - Any record created AT/AFTER 20:00:00 IST gets cutoffTsMs = next day's 20:00:00 IST.
 *    - Whenever any page loads at/after 20:00:00 IST OR after 00:00:00 IST the next day (catch-up if user
 *      did not visit at 8 PM), all records whose cutoffTsMs <= now are coalesced & batch-written to Firestore
 *      via POST /api/analytics/batch-sync, and REMOVED from IndexedDB upon confirmed write.
 * 4. Page-load public catalog/analytics reads use IndexedDB read_cache (TTL-governed) to avoid repeated
 *    full-collection Firestore scans on every page load.
 */
(function (global) {
  'use strict';
  if (global.DPGAnalyticsSync) return;

  const DB_NAME = 'dpgnotes_analytics_batch_db';
  const DB_VERSION = 1;
  const STORE_QUEUE = 'pending_analytics';
  const STORE_CACHE = 'read_cache';
  const LS_QUEUE_FALLBACK = 'dpg_pending_analytics_fallback_v1';
  const LS_LAST_FLUSH_KEY = 'dpg_analytics_last_flush_ist_v1';

  let dbPromise = null;
  let activeFlushPromise = null;
  let scheduledTimerId = null;

  function getApiBaseUrl() {
    if (typeof global.API_BASE_URL === 'string' && global.API_BASE_URL && global.API_BASE_URL !== 'undefined') {
      return global.API_BASE_URL.replace(/\/+$/, '');
    }
    if (typeof global.RENDER_BACKEND_URL === 'string' && global.RENDER_BACKEND_URL) {
      return global.RENDER_BACKEND_URL.replace(/\/+$/, '');
    }
    if (typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      return 'http://localhost:5000';
    }
    return 'https://dpgnotes.onrender.com';
  }

  function getIstParts(tsMs) {
    const d = new Date(typeof tsMs === 'number' ? tsMs : Date.now());
    try {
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
      fmt.formatToParts(d).forEach((p) => {
        if (p.type !== 'literal') parts[p.type] = p.value;
      });
      const hourNum = Number(parts.hour === '24' ? '0' : parts.hour);
      const dateStr = `${parts.year}-${parts.month}-${parts.day}`;
      return {
        dateStr,
        hour: hourNum,
        minute: Number(parts.minute || 0),
        second: Number(parts.second || 0)
      };
    } catch (_) {
      // Fallback UTC+05:30 fixed offset calculation
      const istMs = d.getTime() + (330 * 60 * 1000);
      const istDate = new Date(istMs);
      const y = istDate.getUTCFullYear();
      const m = String(istDate.getUTCMonth() + 1).padStart(2, '0');
      const day = String(istDate.getUTCDate()).padStart(2, '0');
      return {
        dateStr: `${y}-${m}-${day}`,
        hour: istDate.getUTCHours(),
        minute: istDate.getUTCMinutes(),
        second: istDate.getUTCSeconds()
      };
    }
  }

  /**
   * Computes the target 08:00 PM IST (20:00:00+05:30) cutoff timestamp in epoch ms.
   * Items logged before 20:00:00 IST wait until 20:00:00 IST of that same IST day.
   * Items logged at/after 20:00:00 IST wait until 20:00:00 IST of the next IST day.
   */
  function getScheduledCutoffMs(createdAtMs) {
    const ts = typeof createdAtMs === 'number' && isFinite(createdAtMs) ? createdAtMs : Date.now();
    const ist = getIstParts(ts);
    const sameDayEightPmMs = Date.parse(`${ist.dateStr}T20:00:00+05:30`);
    if (ts < sameDayEightPmMs) {
      return sameDayEightPmMs;
    }
    return sameDayEightPmMs + (24 * 60 * 60 * 1000);
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') return resolve(null);
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(STORE_QUEUE)) {
            const qStore = db.createObjectStore(STORE_QUEUE, { keyPath: 'id', autoIncrement: true });
            qStore.createIndex('cutoffTsMs', 'cutoffTsMs', { unique: false });
            qStore.createIndex('type', 'type', { unique: false });
            qStore.createIndex('istDate', 'istDate', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_CACHE)) {
            db.createObjectStore(STORE_CACHE, { keyPath: 'cacheKey' });
          }
        };
        req.onsuccess = (ev) => resolve(ev.target.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  function readLsFallback() {
    try {
      const raw = localStorage.getItem(LS_QUEUE_FALLBACK);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function writeLsFallback(arr) {
    try {
      localStorage.setItem(LS_QUEUE_FALLBACK, JSON.stringify((arr || []).slice(-400)));
    } catch (_) {}
  }

  async function enqueue(type, payload, opts = {}) {
    if (!type || !payload || typeof payload !== 'object') return false;
    const nowMs = typeof opts.createdAtMs === 'number' ? opts.createdAtMs : Date.now();
    const ist = getIstParts(nowMs);
    const record = {
      type: String(type),
      payload,
      createdAtMs: nowMs,
      istDate: ist.dateStr,
      cutoffTsMs: getScheduledCutoffMs(nowMs)
    };

    const db = await openDb();
    if (db) {
      try {
        await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_QUEUE, 'readwrite');
          tx.objectStore(STORE_QUEUE).add(record);
          tx.oncomplete = () => resolve(true);
          tx.onerror = (e) => reject(e);
        });
        scheduleNextEightPmCheck();
        return true;
      } catch (_) {}
    }

    const list = readLsFallback();
    record.id = `ls_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;
    list.push(record);
    writeLsFallback(list);
    scheduleNextEightPmCheck();
    return true;
  }

  async function getAllPending() {
    const db = await openDb();
    const items = [];
    if (db) {
      try {
        const idbItems = await new Promise((resolve) => {
          const tx = db.transaction(STORE_QUEUE, 'readonly');
          const req = tx.objectStore(STORE_QUEUE).getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => resolve([]);
        });
        idbItems.forEach((it) => items.push({ ...it, _storage: 'idb' }));
      } catch (_) {}
    }
    readLsFallback().forEach((it) => items.push({ ...it, _storage: 'ls' }));
    return items;
  }

  async function deleteFlushedRecords(flushedRecords) {
    if (!Array.isArray(flushedRecords) || flushedRecords.length === 0) return;
    const idbIds = flushedRecords.filter((r) => r._storage === 'idb' && r.id != null).map((r) => r.id);
    const lsIds = new Set(flushedRecords.filter((r) => r._storage === 'ls' && r.id != null).map((r) => r.id));

    if (idbIds.length > 0) {
      const db = await openDb();
      if (db) {
        await new Promise((resolve) => {
          const tx = db.transaction(STORE_QUEUE, 'readwrite');
          const store = tx.objectStore(STORE_QUEUE);
          idbIds.forEach((id) => {
            try { store.delete(id); } catch (_) {}
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      }
    }

    if (lsIds.size > 0) {
      const remaining = readLsFallback().filter((it) => !lsIds.has(it.id));
      writeLsFallback(remaining);
    }
  }

  /**
   * Coalesces redundant analytics entries (multiple screentime heartbeats, repeat video views,
   * duplicate visitor pings) into compact Firestore-friendly payloads before transmission.
   */
  function coalesceRecords(records) {
    const out = [];
    const videoIncrements = new Map();
    const solutionDeltas = new Map();
    const resourceTrackingLatest = new Map();
    const resourceAnalyticsAgg = new Map();
    const adTrackLatest = new Map();
    const visitorMetricDedup = new Map();
    const navHistoryDedup = new Map();
    const seoDailyLatest = new Map();
    const quizIncrements = new Map();
    const websiteTelemetryAgg = new Map();
    const deviceLogLatest = new Map();
    const adV2EventsDedup = new Map();
    const utmProductAgg = new Map();
    const docTelemetryAgg = new Map();
    const adAggregateMap = new Map();
    const policyCoinAgg = new Map();
    const ticketAnalyticsAgg = new Map();

    for (const rec of records) {
      const t = rec.type;
      const p = rec.payload || {};
      const day = rec.istDate || getIstParts(rec.createdAtMs).dateStr;

      if (t === 'video_view') {
        const key = `${p.collection || 'videos'}::${p.videoId || p.id}`;
        if (!p.videoId && !p.id) continue;
        const cur = videoIncrements.get(key) || {
          type: 'video_view',
          collection: p.collection || 'videos',
          videoId: p.videoId || p.id,
          isSponsored: Boolean(p.isSponsored),
          viewsDelta: 0
        };
        cur.viewsDelta += Number(p.delta || 1);
        videoIncrements.set(key, cur);
      } else if (t === 'solution_view' || t === 'solution_screentime') {
        const key = `${p.solType || 'assignment'}::${p.contributorUid || ''}::${p.solutionId || ''}`;
        if (!p.solutionId) continue;
        const cur = solutionDeltas.get(key) || {
          type: 'solution_delta',
          solType: p.solType || 'assignment',
          contributorUid: p.contributorUid || '',
          solutionId: p.solutionId,
          viewsDelta: 0,
          screentimeDeltaSec: 0,
          lastViewedAt: p.lastViewedAt || new Date(rec.createdAtMs).toISOString()
        };
        if (t === 'solution_view') cur.viewsDelta += Number(p.delta || 1);
        if (t === 'solution_screentime') cur.screentimeDeltaSec += Number(p.seconds || 0);
        if (p.lastViewedAt) cur.lastViewedAt = p.lastViewedAt;
        solutionDeltas.set(key, cur);
      } else if (t === 'resource_tracking') {
        const key = `${p.trackId || ''}::${p.visitorUid || 'guest'}::${day}`;
        const prev = resourceTrackingLatest.get(key);
        const curSec = Number(p.screentimeSeconds || 0);
        if (!prev || curSec >= Number(prev.screentimeSeconds || 0)) {
          resourceTrackingLatest.set(key, { type: 'resource_tracking', ...p, istDate: day, createdAtMs: rec.createdAtMs });
        }
      } else if (t === 'resource_analytics') {
        const key = `${p.resourceId || ''}::${p.trackId || ''}::${p.visitorUid || p.userId || 'guest'}::${day}`;
        const cur = resourceAnalyticsAgg.get(key) || {
          type: 'resource_analytics',
          ...p,
          viewsDelta: 0,
          istDate: day,
          createdAtMs: rec.createdAtMs
        };
        cur.viewsDelta += Number(p.viewsDelta || 1);
        cur.screentimeSeconds = Math.max(Number(cur.screentimeSeconds || 0), Number(p.screentimeSeconds || p.screentime || 0));
        resourceAnalyticsAgg.set(key, cur);
      } else if (t === 'ad_track_telemetry') {
        const key = `${p.trackId || ''}::${p.visitorUid || 'guest'}`;
        const prev = adTrackLatest.get(key);
        if (!prev || Number(p.screentimeSeconds || 0) >= Number(prev.screentimeSeconds || 0)) {
          adTrackLatest.set(key, { type: 'ad_track_telemetry', ...p, createdAtMs: rec.createdAtMs });
        }
      } else if (t === 'visitor_metric') {
        const key = `${day}::${p.pathname || '/'}::${p.userId || 'Guest'}`;
        const cur = visitorMetricDedup.get(key) || { type: 'visitor_metric', ...p, hitCount: 0, istDate: day, createdAtMs: rec.createdAtMs };
        cur.hitCount += 1;
        visitorMetricDedup.set(key, cur);
      } else if (t === 'navigation_history') {
        const key = `${day}::${p.userKey || 'anon'}::${p.pathname || '/'}`;
        const cur = navHistoryDedup.get(key) || { type: 'navigation_history', ...p, visitCount: 0, istDate: day, createdAtMs: rec.createdAtMs };
        cur.visitCount += 1;
        cur.createdAtMs = rec.createdAtMs;
        navHistoryDedup.set(key, cur);
      } else if (t === 'seo_daily_summary') {
        seoDailyLatest.set(String(p.date || day), { type: 'seo_daily_summary', ...p, istDate: day });
      } else if (t === 'quiz_analytics') {
        const key = String(p.quizId || '');
        if (!key) continue;
        const cur = quizIncrements.get(key) || { type: 'quiz_analytics', quizId: key, startsDelta: 0, viewsDelta: 0 };
        cur.startsDelta += Number(p.startsDelta || 0);
        cur.viewsDelta += Number(p.viewsDelta || 0);
        quizIncrements.set(key, cur);
      } else if (t === 'website_telemetry') {
        const key = `${p.websiteId || ''}::${p.visitorId || ''}::${p.pageUrl || ''}::${day}`;
        const cur = websiteTelemetryAgg.get(key) || { type: 'website_telemetry', ...p, screentimeSeconds: 0, pingCount: 0, istDate: day };
        cur.screentimeSeconds += Number(p.screentimeSeconds || 0);
        cur.pingCount += 1;
        websiteTelemetryAgg.set(key, cur);
      } else if (t === 'device_log') {
        const key = `${day}::${p.userId || 'anon_guest'}`;
        deviceLogLatest.set(key, { type: 'device_log', ...p, istDate: day, createdAtMs: rec.createdAtMs });
      } else if (t === 'ad_v2_event') {
        const eid = String(p.event_id || `${p.impression_id}_${p.event_type}_${rec.createdAtMs}`);
        if (!adV2EventsDedup.has(eid)) {
          adV2EventsDedup.set(eid, { type: 'ad_v2_event', ...p });
        }
      } else if (t === 'utm_product_metric') {
        const srcKey = String(p.sourceSlug || p.utm_source || p.utm_medium || 'direct').toLowerCase().trim();
        const cmpKey = String(p.campaignSlug || p.utm_campaign || 'none').toLowerCase().trim();
        const key = `${day}::${srcKey}::${cmpKey}`;
        const cur = utmProductAgg.get(key) || {
          type: 'utm_product_metric',
          ...p,
          impressionsDelta: 0,
          uniqueVisitorDelta: 0,
          uniqueSessionDelta: 0,
          returningDelta: 0,
          firstTouchDelta: 0,
          lastTouchDelta: 0,
          istDate: day,
          createdAtMs: rec.createdAtMs
        };
        const imp = Math.max(1, Number(p.impressionsDelta || p.hitCount || 1));
        cur.impressionsDelta += imp;
        cur.uniqueVisitorDelta += Number(p.uniqueVisitorDelta || (p.isNewVisitor ? 1 : 0));
        cur.uniqueSessionDelta += Number(p.uniqueSessionDelta || (p.isNewSession ? 1 : 0));
        cur.returningDelta += Number(p.returningDelta || (!p.isNewVisitor ? imp : 0));
        cur.firstTouchDelta += Number(p.firstTouchDelta || (p.isFirstTouch ? 1 : 0));
        cur.lastTouchDelta += Number(p.lastTouchDelta || (p.isLastTouch !== false ? 1 : 0));
        cur.createdAtMs = Math.max(cur.createdAtMs || 0, rec.createdAtMs || 0);
        utmProductAgg.set(key, cur);
      } else if (t === 'doc_telemetry' && p.docId) {
        const key = String(p.docId);
        const cur = docTelemetryAgg.get(key) || {
          type: 'doc_telemetry',
          docId: key,
          totalScreentimeSec: 0,
          views: 0,
          likes: 0,
          shares: 0,
          downloads: 0
        };
        cur.totalScreentimeSec += Number(p.totalScreentimeSec || 0);
        cur.views += Number(p.views || 0);
        cur.likes += Number(p.likes || 0);
        cur.shares += Number(p.shares || 0);
        cur.downloads += Number(p.downloads || 0);
        docTelemetryAgg.set(key, cur);
      } else if (t === 'ad_aggregate_event' && p.adId) {
        const key = String(p.adId);
        const cur = adAggregateMap.get(key) || {
          type: 'ad_aggregate_event',
          adId: key,
          impressionsDelta: 0,
          hoversDelta: 0,
          clicksDelta: 0,
          visitsDelta: 0,
          screentimeDeltaSec: 0
        };
        cur.impressionsDelta += Number(p.impressionsDelta || 0);
        cur.hoversDelta += Number(p.hoversDelta || 0);
        cur.clicksDelta += Number(p.clicksDelta || 0);
        cur.visitsDelta += Number(p.visitsDelta || 0);
        cur.screentimeDeltaSec += Number(p.screentimeDeltaSec || 0);
        adAggregateMap.set(key, cur);
      } else if (t === 'policy_coin_deduction') {
        const key = `${p.uid || p.guestId || 'anon'}::${p.contributorUid || ''}::${p.isMilestoneSplit ? 'ms' : 'std'}`;
        const cur = policyCoinAgg.get(key) || {
          type: 'policy_coin_deduction',
          uid: p.uid || null,
          guestId: p.guestId || null,
          contributorUid: p.contributorUid || '',
          isMilestoneSplit: Boolean(p.isMilestoneSplit),
          amount: 0,
          reason: p.reason || 'Platform Policy Deduction',
          page: p.page || ''
        };
        cur.amount += Number(p.amount || 0);
        policyCoinAgg.set(key, cur);
      } else if (t === 'ticket_analytics' && p.ticketId) {
        const key = String(p.ticketId);
        const cur = ticketAnalyticsAgg.get(key) || { type: 'ticket_analytics', ticketId: key, viewsDelta: 0 };
        cur.viewsDelta += Number(p.viewsDelta || 1);
        ticketAnalyticsAgg.set(key, cur);
      } else {
        out.push({ type: t, ...p, istDate: day, createdAtMs: rec.createdAtMs });
      }
    }

    [
      videoIncrements,
      solutionDeltas,
      resourceTrackingLatest,
      resourceAnalyticsAgg,
      adTrackLatest,
      visitorMetricDedup,
      navHistoryDedup,
      seoDailyLatest,
      quizIncrements,
      websiteTelemetryAgg,
      deviceLogLatest,
      adV2EventsDedup,
      utmProductAgg,
      docTelemetryAgg,
      adAggregateMap,
      policyCoinAgg,
      ticketAnalyticsAgg
    ].forEach((m) => {
      m.forEach((val) => out.push(val));
    });

    return out;
  }

  async function flushDueAnalytics(forceNow = false) {
    if (activeFlushPromise) return activeFlushPromise;
    activeFlushPromise = (async () => {
      const nowMs = Date.now();
      const allPending = await getAllPending();
      const dueRecords = forceNow
        ? allPending
        : allPending.filter((r) => Number(r.cutoffTsMs || 0) <= nowMs);

      if (dueRecords.length === 0) {
        return { flushed: 0, remaining: allPending.length };
      }

      const coalesced = coalesceRecords(dueRecords);
      const endpoint = `${getApiBaseUrl()}/api/analytics/batch-sync`;

      try {
        // Chunk coalesced items into <= 200 items per HTTP batch call
        const CHUNK_SIZE = 200;
        for (let i = 0; i < coalesced.length; i += CHUNK_SIZE) {
          const chunk = coalesced.slice(i, i + CHUNK_SIZE);
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            keepalive: chunk.length <= 25,
            body: JSON.stringify({
              syncedAtMs: nowMs,
              syncedAtIst: getIstParts(nowMs).dateStr,
              timezone: 'Asia/Kolkata',
              items: chunk
            })
          });
          if (!res.ok) {
            throw new Error(`Batch sync HTTP ${res.status}`);
          }
          const json = await res.json().catch(() => ({}));
          if (!json || json.success !== true) {
            throw new Error(json?.error || 'Batch sync rejected');
          }
        }

        // Remove ONLY after Firestore batch commit confirms success
        await deleteFlushedRecords(dueRecords);
        try { localStorage.setItem(LS_LAST_FLUSH_KEY, String(nowMs)); } catch (_) {}
        return { flushed: dueRecords.length, coalescedCount: coalesced.length, remaining: allPending.length - dueRecords.length };
      } catch (err) {
        // Fail silently and preserve records in IndexedDB for next load / 8 PM / post-00:00 catch-up
        return { flushed: 0, remaining: allPending.length, error: err.message };
      } finally {
        activeFlushPromise = null;
      }
    })();
    return activeFlushPromise;
  }

  function scheduleNextEightPmCheck() {
    if (scheduledTimerId) {
      clearTimeout(scheduledTimerId);
      scheduledTimerId = null;
    }
    const nowMs = Date.now();
    const ist = getIstParts(nowMs);
    let nextEightPm = Date.parse(`${ist.dateStr}T20:00:00+05:30`);
    if (nowMs >= nextEightPm) {
      nextEightPm += 24 * 60 * 60 * 1000;
    }
    const delay = Math.min(Math.max(1500, nextEightPm - nowMs + 800), 2147483647);
    scheduledTimerId = setTimeout(() => {
      flushDueAnalytics(false).finally(scheduleNextEightPmCheck);
    }, delay);
  }

  // ==============================
  // INDEXEDDB READ CACHE LAYER
  // ==============================
  async function getCached(cacheKey) {
    if (!cacheKey) return null;
    const db = await openDb();
    if (db) {
      try {
        const entry = await new Promise((resolve) => {
          const tx = db.transaction(STORE_CACHE, 'readonly');
          const req = tx.objectStore(STORE_CACHE).get(String(cacheKey));
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        });
        if (entry && Number(entry.expiresAtMs || 0) > Date.now()) {
          return entry.data;
        }
      } catch (_) {}
    }
    return null;
  }

  async function setCached(cacheKey, data, ttlMs = 6 * 60 * 60 * 1000) {
    if (!cacheKey) return false;
    const db = await openDb();
    if (!db) return false;
    const now = Date.now();
    try {
      await new Promise((resolve) => {
        const tx = db.transaction(STORE_CACHE, 'readwrite');
        tx.objectStore(STORE_CACHE).put({
          cacheKey: String(cacheKey),
          data,
          fetchedAtMs: now,
          expiresAtMs: now + Math.max(60000, Number(ttlMs || 0)),
          istDate: getIstParts(now).dateStr
        });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  async function invalidateCache(keyOrPrefix) {
    const db = await openDb();
    if (!db) return;
    try {
      if (!keyOrPrefix) {
        await new Promise((resolve) => {
          const tx = db.transaction(STORE_CACHE, 'readwrite');
          tx.objectStore(STORE_CACHE).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
        return;
      }
      const prefix = String(keyOrPrefix);
      const keys = await new Promise((resolve) => {
        const tx = db.transaction(STORE_CACHE, 'readonly');
        const req = tx.objectStore(STORE_CACHE).getAllKeys();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      });
      const toDelete = keys.filter((k) => String(k) === prefix || String(k).startsWith(prefix));
      if (toDelete.length > 0) {
        await new Promise((resolve) => {
          const tx = db.transaction(STORE_CACHE, 'readwrite');
          const store = tx.objectStore(STORE_CACHE);
          toDelete.forEach((k) => store.delete(k));
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      }
    } catch (_) {}
  }

  const inflightFetches = new Map();
  async function fetchWithCache(cacheKey, ttlMs, fetcherFn) {
    const cached = await getCached(cacheKey);
    if (cached !== null && cached !== undefined) return cached;
    if (inflightFetches.has(cacheKey)) return inflightFetches.get(cacheKey);
    const p = Promise.resolve()
      .then(() => fetcherFn())
      .then(async (fresh) => {
        if (fresh !== null && fresh !== undefined) {
          await setCached(cacheKey, fresh, ttlMs);
        }
        return fresh;
      })
      .finally(() => {
        inflightFetches.delete(cacheKey);
      });
    inflightFetches.set(cacheKey, p);
    return p;
  }

  async function getStats() {
    const all = await getAllPending();
    const now = Date.now();
    return {
      totalPending: all.length,
      dueNow: all.filter((r) => Number(r.cutoffTsMs || 0) <= now).length,
      nextCutoffIsoIst: all.length ? new Date(Math.min(...all.map((r) => Number(r.cutoffTsMs || now)))).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : null
    };
  }

  async function syncTelemetry(opts = {}) {
    // Immediate bulk telemetry flush (15-min interval, visibilitychange hidden, or manual call)
    return flushDueAnalytics(true);
  }

  function enqueueTelemetry(docId, fields = {}) {
    if (!docId) return Promise.resolve(false);
    return enqueue('doc_telemetry', {
      docId: String(docId),
      totalScreentimeSec: Number(fields.totalScreentimeSec || 0),
      views: Number(fields.views || 0),
      likes: Number(fields.likes || 0),
      shares: Number(fields.shares || 0),
      downloads: Number(fields.downloads || 0)
    });
  }

  // Initialize on boot + 15-minute active-tab interval + visibilitychange hidden flush
  if (typeof window !== 'undefined') {
    const bootSync = () => {
      flushDueAnalytics(false).catch(() => {});
      scheduleNextEightPmCheck();
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => setTimeout(bootSync, 900));
    } else {
      setTimeout(bootSync, 500);
    }
    setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncTelemetry().catch(() => {});
      }
    }, 15 * 60 * 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        syncTelemetry({ useBeacon: true }).catch(() => {});
      } else if (document.visibilityState === 'visible') {
        flushDueAnalytics(false).catch(() => {});
        scheduleNextEightPmCheck();
      }
    });
  }

  global.DPGAnalyticsSync = {
    DB_NAME,
    getIstParts,
    getScheduledCutoffMs,
    coalesceRecords,
    enqueue,
    enqueueTelemetry,
    syncTelemetry,
    getAllPending,
    flushDueAnalytics,
    getCached,
    setCached,
    invalidateCache,
    fetchWithCache,
    getStats
  };
})(typeof window !== 'undefined' ? window : globalThis);
