/**
 * DPGNotes Native Sponsored & House Ads Engine (Schema Version 2)
 * Implements impression_id lifecycle, IAB-aligned 50%/1s viewability, keepalive/beacon clicks,
 * ASCI/DPDPA-compliant contextual serving & disclosures, frequency caps, and clean teardown.
 */
(function() {
  if (typeof window.DPG_ADS_V2_ENABLED === "undefined") {
    window.DPG_ADS_V2_ENABLED = true;
  }
  window.DPG_APPROVED_ADS = window.DPG_APPROVED_ADS || [];
  window.DPG_USED_AD_IDS = window.DPG_USED_AD_IDS || new Set();
  window.DPG_LAST_RENDERED_DEST_TYPE = window.DPG_LAST_RENDERED_DEST_TYPE || null;
  let isFetching = false;

  const V2_DAILY_CAP_DEFAULT = 3;
  const V2_EXTERNAL_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
  const V2_ATTRIBUTION_TTL_MS = 24 * 60 * 60 * 1000;
  const ADMIN_EMAILS = ["its.akshatnetworkhub23@gmail.com", "akshatpsd2005@gmail.com"];

  function getApiBaseUrl() {
    if (typeof window.API_BASE_URL === "string" && window.API_BASE_URL && window.API_BASE_URL !== "undefined") {
      return window.API_BASE_URL.replace(/\/+$/, "");
    }
    if (typeof window.RENDER_BACKEND_URL === "string" && window.RENDER_BACKEND_URL) {
      return window.RENDER_BACKEND_URL.replace(/\/+$/, "");
    }
    if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
      return "http://localhost:5000";
    }
    return "https://dpgnotes.onrender.com";
  }

  function generateUuid(prefix = "id") {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === "function") {
        return `${prefix}_${window.crypto.randomUUID()}`;
      }
    } catch (_) {}
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 11)}`;
  }

  function getIstDayKey() {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).format(new Date());
    } catch (_) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function getV2SessionId() {
    try {
      let sid = sessionStorage.getItem("dpg_ads_v2_session_id");
      if (!sid) {
        sid = generateUuid("sess");
        sessionStorage.setItem("dpg_ads_v2_session_id", sid);
      }
      return sid;
    } catch (_) {
      return generateUuid("sess");
    }
  }

  function getDeviceType() {
    const w = typeof window !== "undefined" ? (window.innerWidth || 1024) : 1024;
    if (w < 640) return "mobile";
    if (w < 1024) return "tablet";
    return "desktop";
  }

  function getPageType() {
    const p = (window.location.pathname || "/").toLowerCase();
    if (p === "/" || p.endsWith("/index.html")) return p.includes("assignmentsolution") ? "assignment_solution" : p.includes("practicalsolution") ? "practical_solution" : p.includes("quizes") ? "quiz" : p.includes("coverpagegenerator") ? "cover_generator" : "home";
    if (p.includes("pdf-viewer")) return "pdf_viewer";
    if (p.includes("serp") || p.includes("search-engine")) return "search";
    if (p.includes("dashboard")) return "dashboard";
    if (p.includes("legal")) return "legal";
    if (p.includes("video")) return "video";
    if (p.includes("merger") || p.includes("meta") || p.includes("converter")) return "utility";
    return "general";
  }

  function getPageSubject() {
    try {
      const up = new URLSearchParams(window.location.search);
      return (up.get("discipline") || up.get("category") || up.get("subject") || up.get("tags") || up.get("query") || "general")
        .toString().toLowerCase().replace(/[^a-z0-9_-]+/g, "_").slice(0, 60) || "general";
    } catch (_) {
      return "general";
    }
  }

  function isInternalOrTestTraffic() {
    try {
      const host = (window.location.hostname || "").toLowerCase();
      if (host === "localhost" || host === "127.0.0.1") return true;
      const up = new URLSearchParams(window.location.search);
      if (up.get("test_mode") === "1" || up.get("dpg_test") === "1") return true;
      const activeUser = JSON.parse(localStorage.getItem("dpgActiveUser") || "{}");
      const email = String(activeUser.email || localStorage.getItem("dpgActiveUserEmail") || "").toLowerCase().trim();
      if (ADMIN_EMAILS.includes(email) || activeUser.isAdmin || activeUser.role === "admin") return true;
      if (localStorage.getItem("adminToken")) return true;
    } catch (_) {}
    return false;
  }

  function normalizeDestination(raw) {
    const val = String(raw || "dpgnotes").toLowerCase().trim();
    if (val === "dpgnotes_resource" || val === "resource" || val === "internal") return "dpgnotes";
    if (val.includes("youtube")) return "youtube";
    if (val.includes("linkedin")) return "linkedin";
    if (val.includes("medium")) return "medium";
    if (val.includes("github")) return "github";
    if (["dpgnotes", "youtube", "linkedin", "medium", "github"].includes(val)) return val;
    return "dpgnotes";
  }

  function resolveCampaignKind(ad) {
    if (!ad) return "house";
    const explicit = String(ad.campaign_kind || "").toLowerCase().trim();
    if (["house", "contributor_billed", "sponsored"].includes(explicit)) return explicit;
    if (ad.isHouseCampaign === true) return "house";
    const ownerEmail = String(ad.userEmail || "").toLowerCase().trim();
    const ownerUid = String(ad.userId || ad.uid || ad.userUid || ad.createdBy || "").toLowerCase().trim();
    if (ADMIN_EMAILS.includes(ownerEmail) || ["house", "dpgnotes_house", "admin"].includes(ownerUid)) return "house";
    return "contributor_billed";
  }

  function getDailyViewableCaps() {
    try {
      const dayKey = getIstDayKey();
      const raw = JSON.parse(localStorage.getItem("dpg_ads_v2_daily_caps") || "{}");
      if (raw.day !== dayKey) return { day: dayKey, counts: {} };
      return raw;
    } catch (_) {
      return { day: getIstDayKey(), counts: {} };
    }
  }

  function incrementDailyViewableCap(campaignId) {
    if (!campaignId) return;
    try {
      const caps = getDailyViewableCaps();
      caps.counts[campaignId] = (Number(caps.counts[campaignId]) || 0) + 1;
      localStorage.setItem("dpg_ads_v2_daily_caps", JSON.stringify(caps));
    } catch (_) {}
  }

  function getCampaignDailyViewableCount(campaignId) {
    const caps = getDailyViewableCaps();
    return Number(caps.counts[campaignId] || 0);
  }

  function isCampaignInCooldown(ad) {
    const dest = normalizeDestination(ad.platform);
    if (dest === "dpgnotes") return false;
    try {
      const raw = JSON.parse(localStorage.getItem("dpg_ads_v2_cooldowns") || "{}");
      const until = Number(raw[ad.id] || 0);
      return until > Date.now();
    } catch (_) {
      return false;
    }
  }

  function recordExternalClickCooldown(ad) {
    const dest = normalizeDestination(ad.platform);
    if (dest === "dpgnotes" || !ad || !ad.id) return;
    try {
      const raw = JSON.parse(localStorage.getItem("dpg_ads_v2_cooldowns") || "{}");
      raw[ad.id] = Date.now() + V2_EXTERNAL_COOLDOWN_MS;
      localStorage.setItem("dpg_ads_v2_cooldowns", JSON.stringify(raw));
    } catch (_) {}
  }

  function sendV2Event(payload, useBeacon = false) {
    if (!window.DPG_ADS_V2_ENABLED) return Promise.resolve(false);
    // Queue automatic card lifecycle impressions (ad_rendered, ad_viewable) in IndexedDB for 08:00 PM IST batch sync;
    // keep explicit user click/conversion actions immediate so attribution never drops on navigation.
    if (payload && (payload.event_type === "ad_rendered" || payload.event_type === "ad_viewable") && window.DPGAnalyticsSync && typeof window.DPGAnalyticsSync.enqueue === "function") {
      return window.DPGAnalyticsSync.enqueue("ad_v2_event", payload);
    }
    try {
      const endpoint = `${getApiBaseUrl()}/api/ads/v2/event`;
      const bodyStr = JSON.stringify(payload);
      if (useBeacon && navigator && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([bodyStr], { type: "application/json" });
        const queued = navigator.sendBeacon(endpoint, blob);
        if (queued) return Promise.resolve(true);
      }
      return fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: bodyStr,
        keepalive: Boolean(useBeacon)
      }).then(r => r.ok).catch(() => false);
    } catch (_) {
      return Promise.resolve(false);
    }
  }

  function injectA11yStyles() {
    if (document.getElementById("dpgNativeAdsA11yStyles")) return;
    const style = document.createElement("style");
    style.id = "dpgNativeAdsA11yStyles";
    style.textContent = `
      .dpg-native-ad-card a:focus-visible,
      .dpg-native-ad-card button:focus-visible {
        outline: 2px solid #38bdf8 !important;
        outline-offset: 2px !important;
      }
      .dpg-ad-disclosure-tag {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 0.62rem;
        font-weight: 800;
        letter-spacing: 0.03em;
        text-transform: uppercase;
        padding: 2px 7px;
        border-radius: 5px;
        border: 1px solid rgba(255,255,255,0.28);
        flex-shrink: 0;
      }
    `;
    document.head && document.head.appendChild(style);
  }

  async function getOrInitFirestore() {
    if (window.dpgDb && window.collection && window.getDocs) {
      return { db: window.dpgDb, collection: window.collection, getDocs: window.getDocs };
    }
    try {
      const { initializeApp, getApps } = await import("https://www.gstatic.com/firebasejs/12.13.0/firebase-app.js");
      const { getFirestore, collection, getDocs } = await import("https://www.gstatic.com/firebasejs/12.13.0/firebase-firestore.js");
      const cfg = {
        apiKey: "AIzaSyClhxuoGf7ELHD0srUBUPyQM6_CvYNafIE",
        authDomain: "dpgnotes.firebaseapp.com",
        projectId: "dpgnotes",
        storageBucket: "dpgnotes.firebasestorage.app",
        messagingSenderId: "910494426039",
        appId: "1:910494426039:web:adeae5315caaf846c43e32"
      };
      const app = getApps().find(a => a.name === "dpgnotes") || initializeApp(cfg, "dpgnotes");
      const db = getFirestore(app);
      window.dpgDb = window.dpgDb || db;
      window.collection = window.collection || collection;
      window.getDocs = window.getDocs || getDocs;
      return { db, collection, getDocs };
    } catch (err) {
      console.warn("Native ads Firebase init error:", err);
      return null;
    }
  }

  async function fetchApprovedAds() {
    if (window.DPG_APPROVED_ADS && window.DPG_APPROVED_ADS.length > 0) return window.DPG_APPROVED_ADS;
    if (isFetching) return [];
    isFetching = true;
    try {
      const loader = async () => {
        const fb = await getOrInitFirestore();
        if (!fb) return null;
        const snap = await fb.getDocs(fb.collection(fb.db, "user_ads"));
        const ads = [];
        snap.forEach(docSnap => {
          const data = docSnap.data();
          if (data.status === "Approved") {
            ads.push({ id: docSnap.id, ...data });
          }
        });
        return ads;
      };
      const ads = (window.DPGAnalyticsSync && typeof window.DPGAnalyticsSync.fetchWithCache === "function")
        ? await window.DPGAnalyticsSync.fetchWithCache("user_ads_approved_v2", 4 * 60 * 60 * 1000, loader)
        : await loader();
      if (Array.isArray(ads) && ads.length > 0) {
        window.DPG_APPROVED_ADS = ads;
        return ads;
      }
    } catch (e) {
      console.warn("Native ads Firestore fetch error:", e);
    } finally {
      isFetching = false;
    }
    return window.DPG_APPROVED_ADS || [];
  }

  function extractYouTubeId(url) {
    if (!url) return "";
    const match = url.match(/(?:watch\?v=|embed\/|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return match ? match[1] : "";
  }

  function createAdHeaderControls(onCloseCallback) {
    const box = document.createElement("div");
    box.className = "dpg-ad-header-controls";
    box.style.cssText = `
      position: absolute;
      top: 6px;
      right: 6px;
      display: flex;
      align-items: center;
      gap: 4px;
      z-index: 20;
    `;
    const infoBtn = document.createElement("button");
    infoBtn.type = "button";
    infoBtn.setAttribute("aria-label", "Advertising and disclosure information");
    infoBtn.title = "Native Recommendations Policy";
    infoBtn.innerHTML = `<i class="ri-information-line"></i>`;
    infoBtn.style.cssText = `
      width: 22px; height: 22px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.28);
      background: rgba(15,23,42,0.88); color: #e2e8f0; display: flex; align-items: center;
      justify-content: center; font-size: 0.78rem; cursor: pointer; padding: 0;
    `;
    infoBtn.onclick = (e) => {
      e.stopPropagation();
      window.open("/legal/native-ads-monetization-policy.html", "_blank", "noopener,noreferrer");
    };

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Hide this recommendation card");
    closeBtn.title = "Hide";
    closeBtn.innerHTML = `<i class="ri-close-line"></i>`;
    closeBtn.style.cssText = `
      width: 22px; height: 22px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.28);
      background: rgba(15,23,42,0.88); color: #e2e8f0; display: flex; align-items: center;
      justify-content: center; font-size: 0.84rem; cursor: pointer; padding: 0;
    `;
    closeBtn.onclick = (e) => {
      e.stopPropagation();
      if (typeof onCloseCallback === "function") onCloseCallback();
    };

    box.appendChild(infoBtn);
    box.appendChild(closeBtn);
    return box;
  }

  /**
   * Neutral destination + non-color disclosure label (no implied third-party endorsement).
   */
  function getPlatformAndDisclosureBadges(ad) {
    const kind = resolveCampaignKind(ad);
    const dest = normalizeDestination(ad.platform);
    const disclosureLabel = kind === "house"
      ? `<span class="dpg-ad-disclosure-tag" style="background:rgba(16,185,129,0.18); color:#d1fae5; border-color:rgba(16,185,129,0.45);"><i class="ri-sparkling-2-line" aria-hidden="true"></i> Recommended</span>`
      : `<span class="dpg-ad-disclosure-tag" style="background:rgba(245,158,11,0.22); color:#fef3c7; border-color:rgba(245,158,11,0.5);"><i class="ri-advertisement-line" aria-hidden="true"></i> Sponsored</span>`;

    const destLabels = {
      youtube: { text: "YouTube", icon: "ri-video-line", bg: "rgba(239,68,68,0.2)", fg: "#fecaca" },
      linkedin: { text: "LinkedIn", icon: "ri-links-line", bg: "rgba(59,130,246,0.22)", fg: "#dbeafe" },
      medium: { text: "Medium", icon: "ri-article-line", bg: "rgba(168,85,247,0.2)", fg: "#f3e8ff" },
      github: { text: "GitHub", icon: "ri-code-box-line", bg: "rgba(148,163,184,0.22)", fg: "#f1f5f9" },
      dpgnotes: { text: "DPGNotes", icon: "ri-book-open-line", bg: "rgba(99,102,241,0.22)", fg: "#e0e7ff" }
    };
    const meta = destLabels[dest] || destLabels.dpgnotes;
    const destBadge = `<span style="background:${meta.bg}; color:${meta.fg}; border:1px solid rgba(255,255,255,0.18); font-size:0.6rem; font-weight:700; padding:2px 6px; border-radius:5px; display:inline-flex; align-items:center; gap:3px; flex-shrink:0;"><i class="${meta.icon}" aria-hidden="true"></i> ${meta.text}</span>`;

    return `${disclosureLabel} ${destBadge}`;
  }

  function generateAdTrackId(adId) {
    if (!adId) return Math.floor(10000000 + Math.random() * 90000000).toString();
    let hash = 0;
    for (let i = 0; i < adId.length; i++) {
      hash = (hash << 5) - hash + adId.charCodeAt(i);
      hash |= 0;
    }
    return (Math.abs(hash) % 90000000 + 10000000).toString();
  }

  function appendUtmParams(rawUrl, ad, placementId) {
    let dest = (rawUrl && typeof rawUrl === "string" && rawUrl.trim() !== "" && rawUrl.trim() !== "#")
      ? rawUrl.trim()
      : "https://dpgnotes.web.app/index.html";
    try {
      const u = new URL(dest, window.location.origin);
      if (u.origin !== window.location.origin) {
        u.searchParams.set("utm_source", "dpgnotes");
        u.searchParams.set("utm_medium", "native_card");
        u.searchParams.set("utm_campaign", String(ad?.id || "house").slice(0, 64));
        u.searchParams.set("utm_content", `${placementId || "feed"}_${String(ad?.creativeId || ad?.id || "default").slice(0, 48)}`);
      }
      return u.toString();
    } catch (_) {
      return dest;
    }
  }

  function buildTrackedAdTargetLink(targetUrl, adId, customTrackId, ad, impressionId, placementId) {
    const trackId = customTrackId || generateAdTrackId(adId);
    const dest = appendUtmParams(targetUrl, ad, placementId);
    try {
      const map = JSON.parse(localStorage.getItem("dpg_ad_track_map") || "{}");
      map[trackId] = { adId: adId || "global", impressionId: impressionId || "", destination: dest, timestamp: Date.now() };
      localStorage.setItem("dpg_ad_track_map", JSON.stringify(map));
    } catch (_) {}

    const handlerBase = "https://dpgnotes.web.app/ads-redirect-handler.html";
    const uploaderUid = (ad && (ad.userId || ad.uid || ad.userUid || ad.createdBy)) || "";
    const hostPage = window.location.pathname || "platform";
    const hostOwner = window.DPG_PAGE_RESOURCE_OWNER_UID || window.currentResourceOwnerUid || (document.body && document.body.dataset && document.body.dataset.resourceOwnerUid) || "platform_neutral";

    try {
      const u = new URL(handlerBase);
      u.searchParams.set("track_id", trackId);
      u.searchParams.set("ad_id", adId || "");
      if (impressionId) u.searchParams.set("impression_id", impressionId);
      u.searchParams.set("go-to", dest);
      u.searchParams.set("src", "dpgnotes_platform");
      if (uploaderUid) u.searchParams.set("uploader_uid", uploaderUid);
      u.searchParams.set("host_page", hostPage);
      u.searchParams.set("host_owner", hostOwner);
      return u.toString();
    } catch (_) {
      return `${handlerBase}?track_id=${encodeURIComponent(trackId)}&ad_id=${encodeURIComponent(adId || "")}&impression_id=${encodeURIComponent(impressionId || "")}&go-to=${encodeURIComponent(dest)}&src=dpgnotes_platform&host_page=${encodeURIComponent(hostPage)}&host_owner=${encodeURIComponent(hostOwner)}`;
    }
  }

  function attachGenuineHoverTracker(card, ad, trackId, impressionId) {
    const destBtns = card.querySelectorAll(".dpg-ad-destination-btn");
    destBtns.forEach(btn => {
      let hoverTimer = null;
      let hoverStart = 0;
      let recorded = false;
      btn.addEventListener("mouseenter", (e) => {
        if (!e.isTrusted) return;
        hoverStart = Date.now();
        hoverTimer = setTimeout(() => {
          if (!recorded && hoverStart > 0 && (Date.now() - hoverStart >= 5000)) {
            recorded = true;
            sendGenuineHoverTelemetry(ad, trackId, impressionId);
          }
        }, 5000);
      });
      btn.addEventListener("mouseleave", () => {
        hoverStart = 0;
        if (hoverTimer) { clearTimeout(hoverTimer); hoverTimer = null; }
      });
    });
  }

  async function sendGenuineHoverTelemetry(ad, trackId, impressionId) {
    if (resolveCampaignKind(ad) === "house") return; // House cards never generate hover charges
    try {
      const activeUser = JSON.parse(localStorage.getItem("dpgActiveUser") || "{}");
      const email = (activeUser.email || localStorage.getItem("dpgActiveUserEmail") || "").toLowerCase().trim();
      if (ADMIN_EMAILS.includes(email) || activeUser.isAdmin || activeUser.role === "admin") return;
      const flaggedUntil = parseInt(localStorage.getItem("dpg_ads_flagged_until") || "0", 10);
      if (flaggedUntil > Date.now()) return;

      const adKey = ad.id || trackId || "global";
      const hoverHistory = JSON.parse(localStorage.getItem("dpg_ad_hover_history") || "{}");
      const lastHoverTime = hoverHistory[adKey] || 0;
      const now = Date.now();
      const TWELVE_HOURS = 12 * 60 * 60 * 1000;
      const guestId = localStorage.getItem("dpg_guest_id") || ("guest_" + Math.random().toString(36).substr(2, 9));
      if (!localStorage.getItem("dpg_guest_id")) localStorage.setItem("dpg_guest_id", guestId);
      let clientDeviceId = localStorage.getItem("dpg_client_device_id");
      if (!clientDeviceId) {
        clientDeviceId = "dev_" + Math.random().toString(36).substr(2, 9);
        localStorage.setItem("dpg_client_device_id", clientDeviceId);
      }

      if (lastHoverTime > 0 && (now - lastHoverTime) < TWELVE_HOURS) {
        const newFlaggedUntil = now + (15 * 24 * 60 * 60 * 1000);
        localStorage.setItem("dpg_ads_flagged_until", String(newFlaggedUntil));
        fetch(getApiBaseUrl() + "/api/ads/report-violation", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            adId: ad.id || "",
            trackId: trackId || "",
            visitorUid: activeUser.uid || null,
            visitorEmail: email || null,
            guestId,
            clientDeviceId,
            violationType: "Rapid Hover Anomaly (<12h Gap)",
            flaggedUntil: new Date(newFlaggedUntil).toISOString(),
            timestamp: new Date().toISOString()
          })
        }).catch(() => {});
        fetch(getApiBaseUrl() + "/api/ads/cancel-engagement-anomaly", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            adId: ad.id || "",
            trackId: trackId || "",
            visitorUid: activeUser.uid || null,
            guestId,
            clientDeviceId
          })
        }).catch(() => {});
        return;
      }

      const uploaderUid = ad.userId || ad.uid || ad.userUid || ad.createdBy || "";
      if (activeUser.uid && uploaderUid && activeUser.uid === uploaderUid) return;

      hoverHistory[adKey] = now;
      localStorage.setItem("dpg_ad_hover_history", JSON.stringify(hoverHistory));

      const currentMonth = getIstDayKey().substring(0, 7);
      const sessionKey = `dpg_hover_logged_${ad.id || trackId}_${currentMonth}`;
      if (sessionStorage.getItem(sessionKey)) return;
      sessionStorage.setItem(sessionKey, "1");

      const hostPage = window.location.pathname || "platform";
      const hostResourceOwnerUid = window.DPG_PAGE_RESOURCE_OWNER_UID || window.currentResourceOwnerUid || (document.body && document.body.dataset && document.body.dataset.resourceOwnerUid) || "platform_neutral";
      const payload = {
        adId: ad.id || "",
        trackId: trackId || "",
        impression_id: impressionId || "",
        uploaderUid,
        visitorUid: activeUser.uid || null,
        guestId,
        visitorEmail: email || null,
        visitorType: activeUser.uid ? "Contributor" : "Guest",
        clientDeviceId,
        timestamp: new Date().toISOString(),
        month: currentMonth,
        hostPage,
        hostResourceOwnerUid
      };
      fetch(getApiBaseUrl() + "/api/ad-hover-telemetry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).catch(() => {});
    } catch (_) {}
  }

  /**
   * Attaches Schema V2 Rendered, Viewable (50% visible + focused tab for 1 continuous second),
   * and Click tracking to a rendered card instance using its single fixed impression_id.
   */
  function attachV2MeasurementLifecycle(card, ad, impressionId, placementId) {
    const campaignId = String(ad.id || "");
    const creativeId = String(ad.creativeId || ad.id || "");
    const destinationType = normalizeDestination(ad.platform);
    const campaignKind = resolveCampaignKind(ad);
    const sessionId = getV2SessionId();
    const deviceType = getDeviceType();
    const pageType = getPageType();
    const subject = getPageSubject();
    const isInternal = isInternalOrTestTraffic();

    const baseFields = {
      schema_version: 2,
      impression_id: impressionId,
      campaign_id: campaignId,
      creative_id: creativeId,
      placement_id: placementId,
      destination_type: destinationType,
      campaign_kind: campaignKind,
      page_type: pageType,
      subject,
      device_type: deviceType,
      session_id: sessionId,
      is_internal: isInternal
    };

    // 1. ad_rendered (fires strictly once per rendered card instance)
    if (!card.dataset.v2RenderedSent) {
      card.dataset.v2RenderedSent = "1";
      const renderedEventId = `ev_rend_${impressionId}`;
      sendV2Event({
        ...baseFields,
        event_id: renderedEventId,
        event_type: "ad_rendered",
        client_ts: Date.now()
      });
    }

    // 2. ad_viewable (>=50% visible in active/visible tab for 1000ms continuous dwell, once)
    let viewableTimer = null;
    let viewableSent = false;
    let isCurrentlyVisible50 = false;
    let observer = null;
    let destroyed = false;

    function clearViewableTimer() {
      if (viewableTimer) {
        clearTimeout(viewableTimer);
        viewableTimer = null;
      }
    }

    function evaluateViewability() {
      if (destroyed || viewableSent || !card.isConnected || card.style.display === "none") {
        clearViewableTimer();
        return;
      }
      const tabActive = document.visibilityState === "visible";
      if (isCurrentlyVisible50 && tabActive) {
        if (!viewableTimer) {
          viewableTimer = setTimeout(() => {
            if (destroyed || viewableSent || !card.isConnected || document.visibilityState !== "visible") return;
            viewableSent = true;
            incrementDailyViewableCap(campaignId);
            sendV2Event({
              ...baseFields,
              event_id: `ev_view_${impressionId}`,
              event_type: "ad_viewable",
              client_ts: Date.now()
            });
            if (observer) {
              try { observer.disconnect(); } catch (_) {}
              observer = null;
            }
          }, 1000);
        }
      } else {
        clearViewableTimer();
      }
    }

    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.target === card) {
            isCurrentlyVisible50 = Boolean(entry.isIntersecting && entry.intersectionRatio >= 0.5);
            evaluateViewability();
          }
        }
      }, { threshold: [0, 0.5, 1.0] });
      observer.observe(card);
    }

    const onVisibilityOrFocus = () => evaluateViewability();
    document.addEventListener("visibilitychange", onVisibilityOrFocus);
    window.addEventListener("focus", onVisibilityOrFocus);
    window.addEventListener("blur", onVisibilityOrFocus);

    // 3. ad_click (fires per raw click via sendBeacon/keepalive before navigation; same impression_id)
    const ctaBtns = card.querySelectorAll(".dpg-ad-destination-btn");
    const handleCtaActivation = (e) => {
      if (e && e.type === "auxclick" && e.button !== 1) return;
      try {
        sessionStorage.setItem("dpg_ad_v2_attribution", JSON.stringify({
          impression_id: impressionId,
          campaign_id: campaignId,
          creative_id: creativeId,
          placement_id: placementId,
          destination_type: destinationType,
          campaign_kind: campaignKind,
          clickedAt: Date.now()
        }));
      } catch (_) {}
      recordExternalClickCooldown(ad);
      sendV2Event({
        ...baseFields,
        event_id: generateUuid(`ev_clk_${impressionId}`),
        event_type: "ad_click",
        client_ts: Date.now()
      }, true);
    };
    ctaBtns.forEach(btn => {
      btn.addEventListener("click", handleCtaActivation);
      btn.addEventListener("auxclick", handleCtaActivation);
    });

    function teardownV2() {
      destroyed = true;
      clearViewableTimer();
      if (observer) {
        try { observer.disconnect(); } catch (_) {}
        observer = null;
      }
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
      window.removeEventListener("focus", onVisibilityOrFocus);
      window.removeEventListener("blur", onVisibilityOrFocus);
    }

    return teardownV2;
  }

  function createAdCardElement(ad, containerId, variant = "feed") {
    injectA11yStyles();
    const card = document.createElement("div");
    card.className = `dpg-native-ad-card dpg-ad-variant-${variant}`;
    card.setAttribute("role", "region");
    card.setAttribute("aria-label", resolveCampaignKind(ad) === "house" ? "Recommended resource from DPGNotes" : "Sponsored promotion");

    const vidId = (variant === "image" || variant === "cover_image") ? "" : extractYouTubeId(ad.videoUrl);
    const profileUid = ad.userId || ad.uid || ad.userUid || ad.createdBy || "";
    const profileUrl = profileUid ? `https://dpgnotes.web.app/profile.html?uid=${encodeURIComponent(profileUid)}` : "https://dpgnotes.web.app/profile.html";
    const trackId = ad.trackId || generateAdTrackId(ad.id);
    const impressionId = generateUuid("imp");
    const placementId = variant || "feed";
    const finalTargetLink = buildTrackedAdTargetLink(ad.targetLink, ad.id, trackId, ad, impressionId, placementId);

    card.dataset.trackId = trackId;
    card.dataset.impressionId = impressionId;
    card.dataset.campaignId = String(ad.id || "");
    card.dataset.destinationType = normalizeDestination(ad.platform);

    let rotationTimeout = null;
    let videoPlaybackTimeout = null;
    let videoWaitTimeout1 = null;
    let videoWaitTimeout2 = null;
    let autoPlayTimer = null;
    let skipInterval = null;
    let videoLifecycleActive = false;
    let v2Teardown = null;

    function cleanupTimers() {
      if (rotationTimeout) { clearTimeout(rotationTimeout); rotationTimeout = null; }
      if (videoPlaybackTimeout) { clearTimeout(videoPlaybackTimeout); videoPlaybackTimeout = null; }
      if (videoWaitTimeout1) { clearTimeout(videoWaitTimeout1); videoWaitTimeout1 = null; }
      if (videoWaitTimeout2) { clearTimeout(videoWaitTimeout2); videoWaitTimeout2 = null; }
      if (autoPlayTimer) { clearTimeout(autoPlayTimer); autoPlayTimer = null; }
      if (skipInterval) { clearInterval(skipInterval); skipInterval = null; }
      if (typeof v2Teardown === "function") {
        v2Teardown();
        v2Teardown = null;
      }
      videoLifecycleActive = false;
      try {
        const ifr = card.querySelector("iframe");
        if (ifr) {
          ifr.src = "about:blank";
          ifr.remove();
        }
      } catch (_) {}
    }
    card._cleanupTimers = cleanupTimers;

    const isCoverGen = (typeof window !== "undefined" && window.location && window.location.pathname && window.location.pathname.includes("CoverPageGenerator")) ||
      variant === "cover_video" ||
      variant === "cover_image" ||
      (card.closest && !!card.closest("#nativeAdsContainer"));

    function dismissAdCard() {
      cleanupTimers();
      const parentBox = card.parentElement;
      const placementKey = variant || "global";
      if (!isCoverGen) {
        try {
          sessionStorage.setItem("dpg_ad_muted_" + placementKey, (Date.now() + 150000).toString());
        } catch (_) {}
      }
      card.style.transition = "opacity 0.35s ease, transform 0.35s ease";
      card.style.opacity = "0";
      card.style.transform = "scale(0.95)";
      setTimeout(() => {
        card.style.display = "none";
        if (parentBox) {
          parentBox.style.display = "none";
          parentBox.style.height = "0px";
          parentBox.style.minHeight = "0px";
          parentBox.style.margin = "0px";
          parentBox.style.padding = "0px";
          parentBox.classList.add("ad-slot-collapsed");
        }
      }, 350);
      const dismissDelay = isCoverGen ? 300 : 150000;
      rotationTimeout = setTimeout(async () => {
        if (!card.isConnected && !parentBox) return;
        if (parentBox) {
          parentBox.style.display = "";
          parentBox.style.height = "";
          parentBox.style.minHeight = "";
          parentBox.style.margin = "";
          parentBox.style.padding = "";
          parentBox.classList.remove("ad-slot-collapsed");
        }
        swapToNextAd();
      }, dismissDelay);
    }

    async function swapToNextAd() {
      cleanupTimers();
      if (!card.isConnected || card.style.display === "none") return;
      const parentBox = card.parentElement;
      if (!parentBox) return;
      if (isCoverGen && typeof window.onCoverAdWatched === "function") {
        const overlay = document.getElementById("quotaLockOverlay");
        if (overlay && window.getComputedStyle(overlay).display !== "none") {
          try { window.onCoverAdWatched(); } catch (_) {}
        }
      }
      card.style.transition = "opacity 0.35s ease, transform 0.35s ease";
      card.style.opacity = "0";
      card.style.transform = "scale(0.95)";
      setTimeout(async () => {
        card.style.display = "none";
        if (parentBox) {
          const visibleChildren = Array.from(parentBox.children).filter(c => c.style.display !== "none");
          if (visibleChildren.length === 0) parentBox.style.display = "none";
        }
        if (isCoverGen) return;
        rotationTimeout = setTimeout(async () => {
          if (!card.isConnected || card.style.display === "none") return;
          if (parentBox) parentBox.style.display = "";
          const approvedAds = await fetchApprovedAds();
          if (!approvedAds || approvedAds.length === 0) {
            card.remove();
            return;
          }
          const nextAd = selectAdForVariant(approvedAds, variant, new Set([ad.id])) || approvedAds[Math.floor(Math.random() * approvedAds.length)];
          if (!nextAd) {
            card.remove();
            return;
          }
          const newCard = createAdCardElement(nextAd, "elem_" + Date.now(), variant);
          newCard.style.opacity = "0";
          newCard.style.transform = "scale(0.95)";
          if (card.parentElement) {
            card.replaceWith(newCard);
          } else if (parentBox) {
            parentBox.appendChild(newCard);
          }
          requestAnimationFrame(() => {
            newCard.style.transition = "opacity 0.35s ease, transform 0.35s ease";
            newCard.style.opacity = "1";
            newCard.style.transform = "scale(1)";
          });
        }, 150000);
      }, 350);
    }

    function getProfileLinkHtml(imgSize = "26px", fontSize = "0.78rem") {
      const altText = `${ad.userName || "Contributor"} profile photo`;
      return `
        <a href="${profileUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-flex; align-items:center; gap:6px; text-decoration:none; color:inherit; cursor:pointer;" title="View ${ad.userName || "Advertiser"}'s Profile">
          <img src="${ad.userAvatar || "https://dpgnotes.web.app/ANH.png"}" alt="${altText}" style="width:${imgSize}; height:${imgSize}; border-radius:50%; object-fit:cover; border:1px solid rgba(255,255,255,0.25); flex-shrink:0;">
          <span class="dpg-ad-user-name" style="font-size:${fontSize}; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ad.userName || "Contributor"}</span>
        </a>
      `;
    }

    const badgesHtml = getPlatformAndDisclosureBadges(ad);
    const thumbAlt = ad.title ? `${ad.title} preview image` : "Recommended academic destination visual";
    const isExternalDest = normalizeDestination(ad.platform) !== "dpgnotes";
    const ctaLabel = isExternalDest ? "Visit Destination" : "Open Resource";

    if (variant === "header" || variant === "top") {
      card.style.cssText = `
        position: relative; width: 100%;
        background: linear-gradient(135deg, rgba(15, 23, 42, 0.96), rgba(30, 41, 59, 0.96));
        border: 1px solid rgba(245, 158, 11, 0.4); border-radius: 12px;
        padding: 0.55rem 3.8rem 0.55rem 0.7rem; box-shadow: 0 8px 25px rgba(0, 0, 0, 0.45);
        margin: 0.5rem 0; box-sizing: border-box; color: #f8fafc; font-family: inherit;
        display: flex; align-items: center; gap: 8px; flex-wrap: nowrap;
      `;
      card.innerHTML = `
        <a href="${profileUrl}" target="_blank" rel="noopener noreferrer" title="View ${ad.userName || "Contributor"}'s Profile" style="flex-shrink:0; text-decoration:none;">
          <img src="${ad.userAvatar || ad.thumbnailUrl || "https://dpgnotes.web.app/ANH.png"}" alt="${ad.userName || "DPGNotes"} avatar" style="width:36px; height:36px; border-radius:50%; object-fit:cover; border:1.5px solid rgba(245,158,11,0.6); flex-shrink:0;">
        </a>
        <div style="flex:1; min-width:0; overflow:hidden;">
          <div style="display:flex; align-items:center; gap:5px; margin-bottom:2px; flex-wrap:wrap;">
            ${badgesHtml}
            <a href="${profileUrl}" target="_blank" rel="noopener noreferrer" style="font-size:0.72rem; font-weight:700; color:#c7d2fe; text-decoration:none; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ad.userName || "DPGNotes"}</a>
          </div>
          <h4 style="font-size:0.8rem; font-weight:700; color:#ffffff; margin:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ad.title || "Academic Resource"}</h4>
        </div>
        <a href="${finalTargetLink}" target="_self" class="dpg-ad-destination-btn" style="background:#4f46e5; color:#ffffff; padding:6px 11px; border-radius:6px; text-decoration:none; font-size:0.72rem; font-weight:700; flex-shrink:0; white-space:nowrap;">${ctaLabel} <i class="ri-arrow-right-s-line" aria-hidden="true"></i></a>
      `;
    } else if (variant === "footer" || variant === "bottom") {
      card.style.cssText = `
        position: relative; width: 100%;
        background: linear-gradient(90deg, rgba(15, 23, 42, 0.98), rgba(30, 41, 59, 0.98));
        border-top: 2px solid #f59e0b; border-bottom: 1px solid rgba(255,255,255,0.14);
        padding: 0.55rem 3.8rem 0.55rem 0.7rem; box-shadow: 0 -5px 25px rgba(0, 0, 0, 0.55);
        margin: 0.5rem 0; box-sizing: border-box; color: #f8fafc; font-family: inherit;
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: nowrap;
      `;
      card.innerHTML = `
        <a href="${profileUrl}" target="_blank" rel="noopener noreferrer" title="View ${ad.userName || "Contributor"}'s Profile" style="flex-shrink:0; text-decoration:none;">
          <img src="${ad.userAvatar || ad.thumbnailUrl || "https://dpgnotes.web.app/ANH.png"}" alt="${ad.userName || "DPGNotes"} avatar" style="width:34px; height:34px; border-radius:50%; object-fit:cover; border:1.5px solid rgba(245,158,11,0.6); flex-shrink:0;">
        </a>
        <div style="flex:1; min-width:0; overflow:hidden;">
          <div style="display:flex; align-items:center; gap:5px; margin-bottom:2px; flex-wrap:wrap;">
            ${badgesHtml}
            <a href="${profileUrl}" target="_blank" rel="noopener noreferrer" style="font-size:0.72rem; font-weight:700; color:#c7d2fe; text-decoration:none; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ad.userName || "DPGNotes"}</a>
          </div>
          <h4 style="font-size:0.8rem; font-weight:700; color:#ffffff; margin:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ad.title || "Academic Resource"}</h4>
        </div>
        <a href="${finalTargetLink}" target="_self" class="dpg-ad-destination-btn" style="background:#4f46e5; color:#ffffff; padding:6px 11px; border-radius:6px; text-decoration:none; font-size:0.72rem; font-weight:700; flex-shrink:0; white-space:nowrap;">${ctaLabel} <i class="ri-external-link-line" aria-hidden="true"></i></a>
      `;
    } else if (variant === "sidebar" || variant === "image") {
      const isLight = typeof document !== "undefined" && document.documentElement && document.documentElement.getAttribute("data-theme") === "light";
      card.style.cssText = `
        position: relative; width: 100%;
        background: ${isLight ? "#ffffff" : "rgba(15, 23, 42, 0.96)"};
        border: 1px solid ${isLight ? "#cbd5e1" : "rgba(245, 158, 11, 0.35)"};
        border-radius: 12px; padding: 0.75rem;
        box-shadow: ${isLight ? "0 4px 16px rgba(0, 0, 0, 0.06)" : "0 6px 20px rgba(0, 0, 0, 0.5)"};
        margin: 0.75rem 0; box-sizing: border-box;
        color: ${isLight ? "#0f172a" : "#f8fafc"}; font-family: inherit; overflow: hidden;
      `;
      card.innerHTML = `
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:4px; margin-bottom:6px; padding-right:48px;">
          ${getProfileLinkHtml("22px", "0.72rem")}
          <div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap;">${badgesHtml}</div>
        </div>
        <div class="ad-media-box" id="adMediaBox_${containerId}" style="position:relative; width:100%; height:110px; border-radius:8px; overflow:hidden; margin-bottom:6px; background:#000; cursor:pointer;">
          <img id="adThumbImg_${containerId}" src="${ad.thumbnailUrl || "https://dpgnotes.web.app/ANH.png"}" alt="${thumbAlt}" style="width:100%; height:100%; object-fit:cover;">
          ${vidId ? `<div id="adPlayBtn_${containerId}" style="position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); width:36px; height:36px; background:rgba(0,0,0,0.75); border-radius:50%; display:flex; align-items:center; justify-content:center; color:white; font-size:1.1rem; z-index:2; cursor:pointer;"><i class="ri-play-fill"></i></div>` : ""}
          <div id="adWaitOverlay_${containerId}" style="display:none; position:absolute; inset:0; background:rgba(0,0,0,0.85); color:#f59e0b; font-size:0.75rem; font-weight:700; align-items:center; justify-content:center; gap:6px; z-index:3;"><i class="ri-loader-4-line spin-icon"></i> <span id="adWaitText_${containerId}">Please wait...</span></div>
          <div id="adPlayerDiv_${containerId}" style="display:none; position:absolute; top:0; left:0; width:100%; height:100%; z-index:1;"></div>
        </div>
        <h4 class="dpg-ad-title" style="font-size:0.84rem; font-weight:700; margin-bottom:6px; line-height:1.25; overflow:hidden; text-overflow:ellipsis; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical;">${ad.title || "Academic Resource"}</h4>
        <a href="${finalTargetLink}" target="_self" class="dpg-ad-destination-btn" style="display:block; text-align:center; background:#4f46e5; color:#ffffff; padding:6px; border-radius:6px; text-decoration:none; font-size:0.74rem; font-weight:700;">${ctaLabel} <i class="ri-external-link-line" aria-hidden="true"></i></a>
      `;
    } else if (variant === "cover_video" || variant === "cover_image") {
      const isVid = (variant === "cover_video" || !!vidId);
      const skipSec = isVid ? 30 : 15;
      card.style.cssText = `
        position: relative; width: 100%; max-width: 600px;
        background: rgba(15, 23, 42, 0.98); border: 1px solid rgba(245, 158, 11, 0.4);
        border-radius: 14px; padding: 1.1rem; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6);
        margin: 1rem auto; box-sizing: border-box; color: #f8fafc; font-family: inherit; overflow: hidden;
      `;
      card.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
          ${getProfileLinkHtml("26px", "0.78rem")}
          <div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap;">${badgesHtml}</div>
        </div>
        <div class="ad-media-box" id="adMediaBox_${containerId}" style="position:relative; width:100%; height:180px; border-radius:10px; overflow:hidden; margin-bottom:8px; background:#000; cursor:pointer;">
          <img id="adThumbImg_${containerId}" src="${ad.thumbnailUrl || "https://dpgnotes.web.app/ANH.png"}" alt="${thumbAlt}" style="width:100%; height:100%; object-fit:cover;">
          ${vidId ? `<div id="adPlayBtn_${containerId}" style="position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); width:44px; height:44px; background:rgba(0,0,0,0.75); border-radius:50%; display:flex; align-items:center; justify-content:center; color:white; font-size:1.4rem; z-index:2; cursor:pointer;"><i class="ri-play-fill"></i></div>` : ""}
          <div id="adWaitOverlay_${containerId}" style="display:none; position:absolute; inset:0; background:rgba(0,0,0,0.85); color:#f59e0b; font-size:0.78rem; font-weight:700; align-items:center; justify-content:center; gap:6px; z-index:3;"><i class="ri-loader-4-line spin-icon"></i> <span id="adWaitText_${containerId}">Please wait...</span></div>
          <div id="adPlayerDiv_${containerId}" style="display:none; position:absolute; top:0; left:0; width:100%; height:100%; z-index:1;"></div>
        </div>
        <h4 style="font-size:0.92rem; font-weight:700; color:#ffffff; margin-bottom:4px; line-height:1.3;">${ad.title || "Academic Resource"}</h4>
        <p style="font-size:0.8rem; color:#cbd5e1; margin-bottom:10px; line-height:1.4; overflow:hidden; text-overflow:ellipsis; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical;">${ad.description || ""}</p>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-top:8px;">
          <a href="${finalTargetLink}" target="_self" class="dpg-ad-destination-btn" style="flex:1; text-align:center; background:#4f46e5; color:#ffffff; padding:8px 12px; border-radius:8px; text-decoration:none; font-size:0.8rem; font-weight:700;">${ctaLabel} <i class="ri-external-link-line" aria-hidden="true"></i></a>
          <button type="button" id="adSkipBtn_${containerId}" disabled style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.2); color:#cbd5e1; padding:8px 14px; border-radius:8px; font-size:0.8rem; font-weight:700; cursor:not-allowed; display:inline-flex; align-items:center; gap:6px; white-space:nowrap;">
            <span id="adSkipText_${containerId}">Skip in ${skipSec}s</span>
          </button>
        </div>
      `;
      let remainingSkipSec = skipSec;
      if (skipInterval) clearInterval(skipInterval);
      skipInterval = setInterval(() => {
        if (!card.isConnected || card.style.display === "none") {
          cleanupTimers();
          return;
        }
        remainingSkipSec--;
        const skipTextEl = card.querySelector(`#adSkipText_${containerId}`);
        const skipBtnEl = card.querySelector(`#adSkipBtn_${containerId}`);
        if (skipTextEl && remainingSkipSec > 0) skipTextEl.textContent = `Skip in ${remainingSkipSec}s`;
        if (remainingSkipSec <= 0) {
          clearInterval(skipInterval);
          skipInterval = null;
          if (skipBtnEl && skipTextEl) {
            skipBtnEl.disabled = false;
            skipBtnEl.style.cssText = "background:#059669; border:none; color:#ffffff; padding:8px 14px; border-radius:8px; font-size:0.8rem; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:6px; white-space:nowrap;";
            skipTextEl.innerHTML = 'Skip <i class="ri-skip-forward-line" aria-hidden="true"></i>';
            skipBtnEl.onclick = (e) => {
              e.stopPropagation();
              cleanupTimers();
              const overlay = document.getElementById("quotaLockOverlay") || document.getElementById("dpgUtilityLockOverlay");
              if (overlay && window.getComputedStyle(overlay).display !== "none" && typeof window.onCoverAdWatched === "function") {
                window.onCoverAdWatched();
              }
            };
          }
        }
      }, 1000);
    } else {
      card.style.cssText = `
        position: relative; width: 100%; background: rgba(15, 23, 42, 0.96);
        border: 1px solid rgba(245, 158, 11, 0.35); border-radius: 14px; padding: 1rem;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.55); margin: 1.15rem 0; box-sizing: border-box;
        color: #f8fafc; font-family: inherit; overflow: hidden;
      `;
      card.innerHTML = `
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:6px; margin-bottom:8px; padding-right:52px;">
          ${getProfileLinkHtml("26px", "0.78rem")}
          <div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap;">${badgesHtml}</div>
        </div>
        <div class="ad-media-box" id="adMediaBox_${containerId}" style="position:relative; width:100%; height:150px; border-radius:10px; overflow:hidden; margin-bottom:8px; background:#000; cursor:pointer;">
          <img id="adThumbImg_${containerId}" src="${ad.thumbnailUrl || "https://dpgnotes.web.app/ANH.png"}" alt="${thumbAlt}" style="width:100%; height:100%; object-fit:cover;">
          ${vidId ? `<div id="adPlayBtn_${containerId}" style="position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); width:42px; height:42px; background:rgba(0,0,0,0.75); border-radius:50%; display:flex; align-items:center; justify-content:center; color:white; font-size:1.3rem; z-index:2; cursor:pointer;"><i class="ri-play-fill"></i></div>` : ""}
          <div id="adWaitOverlay_${containerId}" style="display:none; position:absolute; inset:0; background:rgba(0,0,0,0.85); color:#f59e0b; font-size:0.78rem; font-weight:700; align-items:center; justify-content:center; gap:6px; z-index:3;"><i class="ri-loader-4-line spin-icon"></i> <span id="adWaitText_${containerId}">Please wait...</span></div>
          <div id="adPlayerDiv_${containerId}" style="display:none; position:absolute; top:0; left:0; width:100%; height:100%; z-index:1;"></div>
        </div>
        <h4 style="font-size:0.92rem; font-weight:700; color:#ffffff; margin-bottom:4px; line-height:1.3;">${ad.title || "Academic Resource"}</h4>
        <p style="font-size:0.8rem; color:#cbd5e1; margin-bottom:10px; line-height:1.4; overflow:hidden; text-overflow:ellipsis; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical;">${ad.description || ""}</p>
        <a href="${finalTargetLink}" target="_self" class="dpg-ad-destination-btn" style="display:block; text-align:center; background:#4f46e5; color:#ffffff; padding:8px; border-radius:8px; text-decoration:none; font-size:0.8rem; font-weight:700;">${ctaLabel} <i class="ri-external-link-line" aria-hidden="true"></i></a>
      `;
    }

    if (variant !== "cover_video" && variant !== "cover_image") {
      card.appendChild(createAdHeaderControls(dismissAdCard));
    }

    // Attach Schema V2 measurement (rendered, 50%/1s viewable, click) + Hover tracker
    v2Teardown = attachV2MeasurementLifecycle(card, ad, impressionId, placementId);
    attachGenuineHoverTracker(card, ad, trackId, impressionId);
    window.DPG_LAST_RENDERED_DEST_TYPE = normalizeDestination(ad.platform);

    const isVideoMediaVariant = variant !== "image" && (variant === "feed" || variant === "sidebar" || variant === "main" || variant === "cover_video") && !!vidId;
    if (isVideoMediaVariant) {
      const mediaBox = card.querySelector(`#adMediaBox_${containerId}`);
      const playerDiv = card.querySelector(`#adPlayerDiv_${containerId}`);
      const playBtn = card.querySelector(`#adPlayBtn_${containerId}`);
      const waitOverlay = card.querySelector(`#adWaitOverlay_${containerId}`);
      const waitText = card.querySelector(`#adWaitText_${containerId}`);
      if (!isCoverGen) {
        rotationTimeout = setTimeout(() => {
          if (!videoLifecycleActive) swapToNextAd();
        }, 45000);
      }
      function startVideo(muted = true) {
        if (!playerDiv || videoLifecycleActive) return;
        videoLifecycleActive = true;
        if (rotationTimeout) { clearTimeout(rotationTimeout); rotationTimeout = null; }
        if (autoPlayTimer) { clearTimeout(autoPlayTimer); autoPlayTimer = null; }
        playerDiv.innerHTML = `<iframe id="ytFrame_${containerId}" title="${thumbAlt}" src="https://www.youtube.com/embed/${vidId}?autoplay=1&mute=${muted ? 1 : 0}&enablejsapi=1" frameborder="0" allow="autoplay; encrypted-media" style="width:100%; height:100%;"></iframe>`;
        playerDiv.style.display = "block";
        if (playBtn) playBtn.style.display = "none";
        videoPlaybackTimeout = setTimeout(() => {
          if (!card.isConnected || card.style.display === "none") { cleanupTimers(); return; }
          if (waitOverlay) {
            waitOverlay.style.display = "flex";
            if (waitText) waitText.innerText = "Video Completed. Please wait...";
          }
          videoWaitTimeout1 = setTimeout(() => {
            if (!card.isConnected || card.style.display === "none") { cleanupTimers(); return; }
            if (playerDiv) {
              playerDiv.style.display = "none";
              playerDiv.innerHTML = "";
            }
            if (waitText) waitText.innerText = "Loading next recommendation...";
            videoWaitTimeout2 = setTimeout(() => swapToNextAd(), 3000);
          }, 2000);
        }, 20000);
      }
      autoPlayTimer = setTimeout(() => {
        if (!videoLifecycleActive && card.isConnected && card.style.display !== "none") startVideo(true);
      }, 5000);
      if (mediaBox) {
        mediaBox.onmouseenter = function() {
          if (!videoLifecycleActive) {
            if (autoPlayTimer) { clearTimeout(autoPlayTimer); autoPlayTimer = null; }
            startVideo(true);
          }
        };
        mediaBox.onclick = function(e) {
          e.stopPropagation();
          if (!videoLifecycleActive) {
            if (autoPlayTimer) { clearTimeout(autoPlayTimer); autoPlayTimer = null; }
            startVideo(false);
          }
        };
      }
    } else if (!isCoverGen) {
      rotationTimeout = setTimeout(() => swapToNextAd(), 45000);
    }

    return card;
  }

  /**
   * Weighted contextual serving with schedule checks, daily cap (<=3 viewable/day),
   * 7-day external click cooldown, adjacent destination diversity, and Medium/GitHub exploration share.
   */
  function selectAdForVariant(ads, variant = "feed", usedAdIds = new Set()) {
    if (!ads || ads.length === 0) return null;
    const nowIst = getIstDayKey();
    let eligible = ads.filter(a => {
      if (!a || !a.id) return false;
      if (a.status !== "Approved") return false;
      if (usedAdIds.has(a.id) || window.DPG_USED_AD_IDS.has(a.id)) return false;
      if (a.startDate && nowIst < String(a.startDate).slice(0, 10)) return false;
      if (a.endDate && nowIst > String(a.endDate).slice(0, 10)) return false;
      if (!a.targetLink || String(a.targetLink).trim() === "#") return false;
      if (getCampaignDailyViewableCount(a.id) >= V2_DAILY_CAP_DEFAULT) return false;
      if (isCampaignInCooldown(a)) return false;
      return true;
    });

    // If no external campaign qualifies, fall back cleanly to any eligible internal DPGNotes resource
    if (eligible.length === 0) {
      eligible = ads.filter(a =>
        a && a.id && a.status === "Approved" &&
        !usedAdIds.has(a.id) && !window.DPG_USED_AD_IDS.has(a.id) &&
        normalizeDestination(a.platform) === "dpgnotes"
      );
    }
    if (eligible.length === 0) return null;

    // Enforce no two adjacent cards for the same destination_type when alternatives exist
    if (window.DPG_LAST_RENDERED_DEST_TYPE) {
      const nonSameDest = eligible.filter(a => normalizeDestination(a.platform) !== window.DPG_LAST_RENDERED_DEST_TYPE);
      if (nonSameDest.length > 0) eligible = nonSameDest;
    }

    // Placement filtering
    let pool = eligible;
    if (variant === "header" || variant === "footer" || variant === "top" || variant === "bottom") {
      const compact = eligible.filter(a => !a.thumbnailUrl || (a.targetPlacement && a.targetPlacement.includes("header")));
      if (compact.length > 0) pool = compact;
    } else if (variant === "sidebar" || variant === "image") {
      const imgPool = eligible.filter(a => a.thumbnailUrl && (!a.videoUrl || !extractYouTubeId(a.videoUrl)));
      if (imgPool.length > 0) pool = imgPool;
    } else if (variant === "cover_video") {
      const vPool = eligible.filter(a => a.videoUrl && extractYouTubeId(a.videoUrl));
      if (vPool.length > 0) pool = vPool;
    } else if (variant === "cover_image") {
      const iPool = eligible.filter(a => !a.videoUrl || !extractYouTubeId(a.videoUrl));
      if (iPool.length > 0) pool = iPool;
    }

    // Exploration slice (20%) for under-tested Medium & GitHub campaigns so they get a fair test
    const explorationPool = pool.filter(a => {
      const dest = normalizeDestination(a.platform);
      return (dest === "medium" || dest === "github") && getCampaignDailyViewableCount(a.id) === 0;
    });
    if (explorationPool.length > 0 && Math.random() < 0.20) {
      const picked = explorationPool[Math.floor(Math.random() * explorationPool.length)];
      usedAdIds.add(picked.id);
      window.DPG_USED_AD_IDS.add(picked.id);
      return picked;
    }

    // Contextual relevance + Campaign Score weighted selection
    const urlParams = new URLSearchParams(window.location.search);
    const pageContextStr = [
      urlParams.get("tags"),
      urlParams.get("category"),
      urlParams.get("discipline"),
      urlParams.get("title"),
      urlParams.get("description")
    ].filter(Boolean).join(" ").toLowerCase();
    const pageTags = pageContextStr.split(/[\s,]+/).map(t => t.trim()).filter(t => t.length > 2);
    const activeKeywords = [...new Set(pageTags)]; // Contextual-only (no behavioural cross-user profiling)

    const nowMs = Date.now();
    const scored = pool.map(ad => {
      const adTitle = (ad.title || "").toLowerCase();
      const adDesc = (ad.description || "").toLowerCase();
      const adTags = Array.isArray(ad.tags) ? ad.tags.map(t => String(t).toLowerCase()) : [];
      let hits = 0;
      activeKeywords.forEach(kw => {
        if (adTags.some(t => t.includes(kw) || kw.includes(t))) hits += 3;
        if (adTitle.includes(kw)) hits += 2;
        if (adDesc.includes(kw)) hits += 1;
      });
      const contextRelevance = activeKeywords.length > 0 ? Math.min(1, hits / 6) : 0.3;
      const priority = typeof ad.priority === "number" ? Math.max(0, Math.min(1, ad.priority)) : 0.5;
      const createdMs = ad.createdAt && ad.createdAt.seconds ? ad.createdAt.seconds * 1000 : (ad.createdAt ? new Date(ad.createdAt).getTime() : nowMs);
      const ageDays = Math.max(0, (nowMs - (isNaN(createdMs) ? nowMs : createdMs)) / 86400000);
      const freshness = Math.max(0.1, 1 - Math.min(0.9, ageDays / 90));
      const smoothedPerf = 0.02 + (Number(ad.manualBoost || 0) * 0.08);
      const freqPenalty = getCampaignDailyViewableCount(ad.id) * 0.15;

      const score = (0.50 * contextRelevance) + (0.25 * priority) + (0.15 * freshness) + (0.10 * smoothedPerf) - freqPenalty;
      return { ad, weight: Math.max(0.05, score) };
    });

    const totalWeight = scored.reduce((acc, s) => acc + s.weight, 0);
    let r = Math.random() * totalWeight;
    let selected = scored[0].ad;
    for (const s of scored) {
      r -= s.weight;
      if (r <= 0) {
        selected = s.ad;
        break;
      }
    }

    if (selected && selected.id) {
      usedAdIds.add(selected.id);
      window.DPG_USED_AD_IDS.add(selected.id);
    }
    return selected;
  }

  function collapseUnfilledAdSenseSlots() {
    document.querySelectorAll(".ad-banner-section, .legal-adsense-container, ins.adsbygoogle").forEach(unit => {
      const ins = unit.tagName.toLowerCase() === "ins" ? unit : unit.querySelector("ins.adsbygoogle");
      if (ins) {
        const status = ins.getAttribute("data-ad-status");
        const isCollapsed = ins.style.display === "none";
        if (status === "unfilled" || isCollapsed) {
          if (unit.tagName.toLowerCase() === "ins") {
            if (unit.style.display !== "none") unit.style.display = "none";
            if (unit.parentElement && (unit.parentElement.classList.contains("ad-banner-section") || unit.parentElement.classList.contains("legal-adsense-container"))) {
              if (!unit.parentElement.querySelector(".native-ads") && unit.parentElement.style.display !== "none") {
                unit.parentElement.style.display = "none";
              }
            }
          } else if (!unit.querySelector(".native-ads") && unit.style.display !== "none") {
            unit.style.display = "none";
          }
        }
      }
    });
  }

  let collapseCheckCount = 0;
  function startAdSenseCollapseMonitoring() {
    const collapseInterval = setInterval(() => {
      collapseUnfilledAdSenseSlots();
      collapseCheckCount++;
      if (collapseCheckCount >= 10) clearInterval(collapseInterval);
    }, 1500);
  }

  function hasNativeAdsFreePass() {
    try {
      if (window.DPGCoinsPasses && typeof window.DPGCoinsPasses.hasAdsFreePass === "function") {
        return window.DPGCoinsPasses.hasAdsFreePass();
      }
      const raw = localStorage.getItem("dpg_active_passes");
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.ads_free && Number(parsed.ads_free.expiresAt) > Date.now()) {
        return parsed.ads_free;
      }
    } catch (_) {}
    return null;
  }

  async function renderAllNativeAds() {
    collapseUnfilledAdSenseSlots();
    if (hasNativeAdsFreePass()) {
      document.querySelectorAll(".native-ads, #native-ads").forEach(el => {
        el.style.display = "none";
      });
      return;
    }
    const containers = document.querySelectorAll(".native-ads, #native-ads");
    if (containers.length === 0) return;
    const ads = await fetchApprovedAds();
    if (!ads || ads.length === 0) return;

    containers.forEach((box, boxIdx) => {
      const isCoverModalAd = box.closest("#quotaLockOverlay") ||
        box.closest("#dpgUtilityLockOverlay") ||
        box.closest(".quota-lock-overlay") ||
        box.classList.contains("cover-modal-native-ad") ||
        box.dataset.adVariant === "cover_video" ||
        box.dataset.adVariant === "cover_image";

      if (isCoverModalAd) {
        const overlay = document.getElementById("quotaLockOverlay") || document.getElementById("dpgUtilityLockOverlay") || box.closest(".quota-lock-overlay");
        const playbackSec = document.getElementById("adPlaybackSection") || document.getElementById("dpgUtilAdPlaybackSec") || (overlay ? overlay.querySelector("#adPlaybackSection, #dpgUtilAdPlaybackSec") : null);
        const isOverlayVisible = overlay && (overlay.style.display === "flex" || overlay.style.display === "block" || (window.getComputedStyle(overlay).display !== "none"));
        const isPlaybackVisible = playbackSec && (playbackSec.style.display === "block" || playbackSec.style.display === "flex" || (window.getComputedStyle(playbackSec).display !== "none"));
        if (!isOverlayVisible || !isPlaybackVisible) return;
      }

      if (box.dataset.adInjected) return;
      const variant = box.dataset.adVariant || (box.id.includes("header") ? "header" : box.id.includes("footer") ? "footer" : box.id.includes("sidebar") || box.classList.contains("sidebar") ? "sidebar" : "feed");
      const prevSib = box.previousElementSibling;
      if (prevSib && (prevSib.classList.contains("native-ads") || prevSib.classList.contains("dpg-native-ad-card") || prevSib.classList.contains("ad-banner-section"))) {
        box.style.marginTop = "1.5rem";
      }
      box.dataset.adInjected = "true";
      const isPdfViewerSidebar = window.location.pathname.includes("pdf-viewer") && (variant === "sidebar" || box.id.includes("sidebar"));
      const count = isPdfViewerSidebar ? 1 : parseInt(box.dataset.adCount || "1", 10);
      const usedAdIds = new Set();
      for (let i = 0; i < count; i++) {
        const selectedAd = selectAdForVariant(ads, variant, usedAdIds);
        if (selectedAd) {
          const cardEl = createAdCardElement(selectedAd, "elem_" + boxIdx + "_" + i + "_" + Date.now(), variant);
          box.appendChild(cardEl);
        }
      }
    });
  }

  /**
   * Records a real Schema V2 conversion event (resource_open, pdf_open, download, quiz_start, cover_generate, signup, save).
   * Never invoked on mere click.
   */
  window.DPGTrackAdConversion = function(conversionType = "resource_open", meta = {}) {
    try {
      const raw = sessionStorage.getItem("dpg_ad_v2_attribution");
      if (!raw) return false;
      const attr = JSON.parse(raw);
      if (!attr || !attr.impression_id || (Date.now() - Number(attr.clickedAt || 0)) > V2_ATTRIBUTION_TTL_MS) {
        return false;
      }
      const dedupKey = `dpg_conv_sent_${attr.impression_id}_${conversionType}`;
      if (sessionStorage.getItem(dedupKey)) return false;
      sessionStorage.setItem(dedupKey, "1");

      sendV2Event({
        schema_version: 2,
        event_id: `ev_conv_${attr.impression_id}_${String(conversionType).replace(/[^a-z0-9_]/gi, "_")}`,
        event_type: "ad_conversion",
        conversion_type: conversionType,
        impression_id: attr.impression_id,
        campaign_id: attr.campaign_id,
        creative_id: attr.creative_id,
        placement_id: attr.placement_id,
        destination_type: attr.destination_type,
        campaign_kind: attr.campaign_kind || "house",
        page_type: getPageType(),
        subject: getPageSubject(),
        device_type: getDeviceType(),
        session_id: getV2SessionId(),
        is_internal: isInternalOrTestTraffic(),
        client_ts: Date.now(),
        meta: meta || {}
      }, true);
      return true;
    } catch (_) {
      return false;
    }
  };

  window.cleanupAllNativeAds = function(containerSelector = ".native-ads, #native-ads, #nativeAdsContainer") {
    try {
      document.querySelectorAll(containerSelector).forEach(cont => {
        cont.querySelectorAll(".dpg-native-ad-card").forEach(card => {
          if (typeof card._cleanupTimers === "function") {
            card._cleanupTimers();
          }
        });
        delete cont.dataset.adInjected;
        cont.innerHTML = "";
      });
    } catch (_) {}
  };

  window.addEventListener("pagehide", () => window.cleanupAllNativeAds());
  window.addEventListener("popstate", () => window.cleanupAllNativeAds());

  window.renderNativeDPGAds = renderAllNativeAds;
  window.createDPGAdCard = createAdCardElement;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      setTimeout(renderAllNativeAds, 400);
      setTimeout(renderAllNativeAds, 2000);
      startAdSenseCollapseMonitoring();
    });
  } else {
    setTimeout(renderAllNativeAds, 400);
    setTimeout(renderAllNativeAds, 2000);
    startAdSenseCollapseMonitoring();
  }
})();
