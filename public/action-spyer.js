/**
 * DPGNotes Action Spyer (Domain-Wide Current State Memory)
 * Automatically perceives environment, visit patterns, device/timezone context,
 * and user events, persisting Current State Memory into Cookies + IndexedDB.
 */
(function () {
  if (typeof window === 'undefined' || window.__dpgActionSpyerInit) return;
  window.__dpgActionSpyerInit = true;

  const COOKIE_NAME = 'dpg_action_spyer_mem';
  const DB_NAME = 'DPGActionSpyerDB';
  const STORE_NAME = 'memory_store';
  const SESSION_START = Date.now();

  function detectDeviceType() {
    const w = window.innerWidth || 1024;
    if (w < 640) return 'mobile';
    if (w < 1024) return 'tablet';
    return 'desktop';
  }

  function readCookieMemory() {
    try {
      const m = document.cookie.match(new RegExp('(?:^|; )' + COOKIE_NAME + '=([^;]*)'));
      if (!m) return null;
      return JSON.parse(decodeURIComponent(m[1]));
    } catch (_) {
      return null;
    }
  }

  function writeCookieMemory(mem) {
    try {
      const compact = {
        currentPage: mem.currentPage,
        visitedPages: (mem.visitedPages || []).slice(-8),
        recentEvents: (mem.recentEvents || []).slice(-10),
        deviceType: mem.deviceType,
        timezone: mem.timezone,
        language: mem.language,
        viewport: mem.viewport,
        sessionDurationSec: mem.sessionDurationSec
      };
      const val = encodeURIComponent(JSON.stringify(compact));
      const maxAge = 7 * 24 * 60 * 60;
      document.cookie = `${COOKIE_NAME}=${val}; path=/; max-age=${maxAge}; SameSite=Lax`;
    } catch (_) {}
  }

  function openSpyerDb() {
    return new Promise((resolve) => {
      if (!window.indexedDB) return resolve(null);
      try {
        const req = window.indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = (e) => {
          const idb = e.target.result;
          if (!idb.objectStoreNames.contains(STORE_NAME)) {
            idb.createObjectStore(STORE_NAME, { keyPath: 'key' });
          }
        };
        req.onsuccess = (e) => resolve(e.target.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function saveToIndexedDB(mem) {
    const idb = await openSpyerDb();
    if (!idb) return;
    try {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ key: 'current_state', value: mem, updatedAt: Date.now() });
    } catch (_) {}
  }

  async function loadFromIndexedDB() {
    const idb = await openSpyerDb();
    if (!idb) return null;
    return new Promise((resolve) => {
      try {
        const tx = idb.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get('current_state');
        req.onsuccess = () => resolve(req.result ? req.result.value : null);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  const baseMem = readCookieMemory() || {
    visitedPages: [],
    recentEvents: []
  };

  const stateMemory = {
    currentPage: window.location.pathname + window.location.search,
    visitedPages: Array.isArray(baseMem.visitedPages) ? baseMem.visitedPages : [],
    recentEvents: Array.isArray(baseMem.recentEvents) ? baseMem.recentEvents : [],
    deviceType: detectDeviceType(),
    timezone: (Intl.DateTimeFormat().resolvedOptions().timeZone) || 'Asia/Kolkata',
    language: navigator.language || 'en',
    referrer: document.referrer || '',
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    sessionDurationSec: 0
  };

  function recordPageVisit() {
    const path = window.location.pathname || '/';
    if (!stateMemory.visitedPages.length || stateMemory.visitedPages[stateMemory.visitedPages.length - 1] !== path) {
      stateMemory.visitedPages.push(path);
      if (stateMemory.visitedPages.length > 20) stateMemory.visitedPages.shift();
    }
    stateMemory.currentPage = window.location.pathname + window.location.search;
    stateMemory.deviceType = detectDeviceType();
    stateMemory.viewport = `${window.innerWidth}x${window.innerHeight}`;
    stateMemory.sessionDurationSec = Math.round((Date.now() - SESSION_START) / 1000);
    writeCookieMemory(stateMemory);
    saveToIndexedDB(stateMemory);
  }

  function recordEvent(kind, detail) {
    stateMemory.recentEvents.push({
      kind: String(kind || 'action'),
      detail: String(detail || '').slice(0, 80),
      page: window.location.pathname || '/',
      ts: Date.now()
    });
    if (stateMemory.recentEvents.length > 25) stateMemory.recentEvents.shift();
    stateMemory.sessionDurationSec = Math.round((Date.now() - SESSION_START) / 1000);
    writeCookieMemory(stateMemory);
    saveToIndexedDB(stateMemory);
  }

  loadFromIndexedDB().then((idbMem) => {
    if (idbMem && Array.isArray(idbMem.visitedPages)) {
      const mergedPages = [...new Set([...idbMem.visitedPages, ...stateMemory.visitedPages])].slice(-20);
      stateMemory.visitedPages = mergedPages;
      if (Array.isArray(idbMem.recentEvents) && idbMem.recentEvents.length > stateMemory.recentEvents.length) {
        stateMemory.recentEvents = [...idbMem.recentEvents, ...stateMemory.recentEvents].slice(-25);
      }
    }
    recordPageVisit();
  });

  document.addEventListener('click', (e) => {
    const target = e.target && e.target.closest ? e.target.closest('a, button, [role="button"]') : null;
    if (!target) return;
    const label = (target.innerText || target.getAttribute('aria-label') || target.id || target.tagName || '').trim();
    if (label) recordEvent('click', label);
  }, { passive: true });

  window.addEventListener('beforeunload', () => {
    stateMemory.sessionDurationSec = Math.round((Date.now() - SESSION_START) / 1000);
    writeCookieMemory(stateMemory);
  });

  window.DPGActionSpyer = {
    getStateMemory: () => ({
      ...stateMemory,
      sessionDurationSec: Math.round((Date.now() - SESSION_START) / 1000)
    }),
    recordEvent
  };
})();
