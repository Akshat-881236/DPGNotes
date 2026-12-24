(function() {
  try {
    const scriptEl = document.currentScript || document.querySelector('script[src*="track-init.js"]');
    if (!scriptEl) return;
    const scriptSrc = scriptEl.src || '';
    const urlParams = new URLSearchParams(scriptSrc.split('?')[1] || '');
    const refererTo = urlParams.get('referer-to') || urlParams.get('referer_to') || '';
    const usedBy = urlParams.get('used-by') || urlParams.get('used_by') || '';
    if (!refererTo) {
      console.warn("[DPGNotes Analytics] Access Denied: Missing compulsory 'referer-to' parameter.");
      return;
    }
    const hostOrigin = location.origin || (location.protocol + '//' + location.hostname);
    const pageTitle = document.title || 'External Website';
    const userAgent = navigator.userAgent || '';
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const gmtOffset = 'GMT' + (new Date().getTimezoneOffset() > 0 ? '-' : '+') + Math.abs(Math.floor(new Date().getTimezoneOffset() / 60));
    let visitorSessionId = localStorage.getItem('dpg_web_visitor_id');
    if (!visitorSessionId) {
      visitorSessionId = 'web_vis_' + Math.random().toString(36).substring(2, 10);
      localStorage.setItem('dpg_web_visitor_id', visitorSessionId);
    }
    const backendBase = (typeof window !== 'undefined' && window.DPGNOTES_BACKEND_URL) 
      ? window.DPGNOTES_BACKEND_URL 
      : 'https://dpgnotes.onrender.com';
    let phishingDetected = false;
    let phishingReason = "";
    const pwdFields = document.querySelectorAll('input[type="password"]');
    if (pwdFields.length > 0) {
      const forms = document.querySelectorAll('form');
      forms.forEach(f => {
        const act = f.action || '';
        if (act && !act.includes(location.hostname) && act.startsWith('http')) {
          phishingDetected = true;
          phishingReason = "External password form submission detected: " + act;
        }
      });
    }
    const reportPhishingThreat = (reason) => {
      fetch(`${backendBase}/api/website/report-phishing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          websiteId: refererTo,
          contributorUid: usedBy,
          domain: location.hostname,
          pageUrl: location.href,
          reason: reason,
          timestamp: new Date().toISOString()
        })
      }).catch(() => {});
    };
    if (phishingDetected) {
      reportPhishingThreat(phishingReason);
    }
    const LS_WEB_QUEUE_KEY = 'dpg_website_telemetry_queue_v1';
    const getIstEightPmCutoffMs = (tsMs) => {
      try {
        const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
        const dayStr = fmt.format(new Date(tsMs));
        const eightPm = Date.parse(`${dayStr}T20:00:00+05:30`);
        return tsMs < eightPm ? eightPm : eightPm + 86400000;
      } catch (_) {
        return tsMs + 43200000;
      }
    };
    const flushDueWebsiteTelemetry = async () => {
      try {
        const raw = localStorage.getItem(LS_WEB_QUEUE_KEY);
        const list = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(list) || list.length === 0) return;
        const now = Date.now();
        const due = list.filter(x => Number(x.cutoffTsMs || 0) <= now);
        if (due.length === 0) return;
        const agg = new Map();
        due.forEach(item => {
          const p = item.payload || {};
          const key = `${p.websiteId}::${p.visitorId}::${p.pageUrl}::${item.istDay || ''}`;
          const cur = agg.get(key) || { type: 'website_telemetry', ...p, screentimeSeconds: 0, pingCount: 0 };
          cur.screentimeSeconds += Number(p.screentimeSeconds || 0);
          cur.pingCount += 1;
          agg.set(key, cur);
        });
        const items = Array.from(agg.values());
        const res = await fetch(`${backendBase}/api/analytics/batch-sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          keepalive: items.length <= 20,
          body: JSON.stringify({ syncedAtMs: now, timezone: 'Asia/Kolkata', items })
        });
        if (res.ok) {
          const out = await res.json().catch(() => ({}));
          if (out && out.success) {
            const dueSet = new Set(due.map(d => d.id));
            localStorage.setItem(LS_WEB_QUEUE_KEY, JSON.stringify(list.filter(x => !dueSet.has(x.id))));
          }
        }
      } catch (_) {}
    };
    flushDueWebsiteTelemetry();
    const sendTelemetryPing = (actionType, screentimeSecs = 15, extra = {}) => {
      const nowMs = Date.now();
      const payload = {
        websiteId: refererTo,
        contributorUid: usedBy,
        visitorId: visitorSessionId,
        pageUrl: location.href,
        pageTitle: pageTitle,
        hostOrigin: hostOrigin,
        action: actionType,
        screentimeSeconds: screentimeSecs,
        timezone: timezone,
        gmtOffset: gmtOffset,
        userAgent: userAgent,
        phishingAlert: phishingDetected,
        ...extra
      };
      if (window.DPGAnalyticsSync && typeof window.DPGAnalyticsSync.enqueue === 'function') {
        window.DPGAnalyticsSync.enqueue('website_telemetry', payload);
        return;
      }
      try {
        const list = JSON.parse(localStorage.getItem(LS_WEB_QUEUE_KEY) || '[]');
        list.push({
          id: `wt_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
          istDay: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(nowMs)),
          cutoffTsMs: getIstEightPmCutoffMs(nowMs),
          payload
        });
        localStorage.setItem(LS_WEB_QUEUE_KEY, JSON.stringify(list.slice(-300)));
      } catch (_) {}
    };
    sendTelemetryPing('view', 15);
    setInterval(() => {
      if (!document.hidden) {
        sendTelemetryPing('screentime', 15);
        flushDueWebsiteTelemetry();
      }
    }, 60000);
    document.addEventListener('click', (e) => {
      const link = e.target.closest('a');
      if (link && link.href && !link.href.includes(location.hostname) && link.href.startsWith('http')) {
        sendTelemetryPing('outbound_click', 0, { outboundUrl: link.href });
      }
    });
  } catch(err) {
    console.warn("[DPGNotes Analytics Script Error]:", err);
  }
})();
