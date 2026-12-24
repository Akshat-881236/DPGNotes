# DPGNotes Native Ads Schema Version 2 — Metric Dictionary & Engineering Reference

**Timezone Standard:** `Asia/Kolkata` (IST, ISO-8601 week `YYYY-Www` and calendar `YYYY-MM`).  
**Schema Break Policy:** Schema V1 records are retained read-only with incomplete impression denominators and explicitly labeled *"Schema V1, click data available, impression denominator incomplete"*. Schema V2 reporting starts cleanly from `V2_DEPLOYMENT_DATE_IST` (`process.env.ADS_V2_DEPLOYMENT_DATE_IST`, default IST date of deployment).

---

## 1. Event Taxonomy (`schema_version = 2`)

Every card instance receives **one** `impression_id` upon DOM insertion (`ad_rendered`). Subsequent viewability, click, and conversion events for that card instance MUST share the same `impression_id`. Every network attempt generates a unique `event_id` for idempotent retry deduplication.

| Event Type | Trigger Condition | Billing Impact (Contributor-Billed Only) |
| :--- | :--- | :--- |
| `ad_rendered` | Fires once when a card slot is inserted into DOM | None |
| `ad_viewable` | Fires once when `>= 50%` of card area is visible in a focused tab (`document.visibilityState === 'visible'`) for `>= 1000ms` continuously | None |
| `ad_click` | Fires on valid click (`sendBeacon` / `fetch keepalive` before navigation) | Triggers Safe Gateway attribution (Single-Engagement Rule per month) |
| `ad_conversion` | Fires on verified downstream action: `resource_open`, `pdf_open`, `download`, `quiz_start`, `cover_generate`, `signup`, `save` | None |

Allowed `destination_type`: `dpgnotes`, `youtube`, `linkedin`, `medium`, `github`.  
Allowed `campaign_kind`: `house` (non-billed `Recommended`, ₹0), `contributor_billed` (`Sponsored`, ₹24/₹12 hover & ₹40/₹20 visit minus portfolio discount), `sponsored` (editorial disclosure + audit trail).

---

## 2. Primary Measurement Formulas

- **Rendered Impressions** = `COUNT DISTINCT impression_id WHERE event_type = 'ad_rendered'` (excluding bots, internal/test traffic, and duplicate `event_id` retries).
- **Viewable Impressions** = `COUNT DISTINCT impression_id WHERE event_type = 'ad_viewable'`.
- **Viewability Rate %** = `(Viewable Impressions / Rendered Impressions) * 100`.
- **Raw Valid Clicks** = `COUNT ad_click` (excluding duplicates, bots, and internal/test traffic).
- **Unique Clicked Rendered Impressions** = `COUNT DISTINCT impression_id` where a valid `ad_click` matches an `ad_rendered` impression.
- **Unique Clicked Viewable Impressions** = `COUNT DISTINCT impression_id` where a valid `ad_click` matches an `ad_viewable` impression.
- **Rendered CTR %** = `(Unique Clicked Rendered Impressions / Rendered Impressions) * 100`.
- **Viewable CTR % (Primary)** = `(Unique Clicked Viewable Impressions / Viewable Impressions) * 100`.
- **Weekly Viewable CTR %** = `(SUM Unique Clicked Viewable Impressions in IST ISO week / SUM Viewable Impressions in IST ISO week) * 100`. Never computed by averaging daily `%`.
- **4-Week Rolling CTR %** = `(SUM last 4 IST weeks Unique Clicked Viewable Impressions / SUM last 4 IST weeks Viewable Impressions) * 100`.
- **Smoothed CTR** = `(Unique Clicked Viewable Impressions + 100 * 0.02) / (Viewable Impressions + 100)` (Bayesian prior; used for rotation at low sample).
- **Channel Viewable CTR %** = `(Channel Unique Clicked Viewable Impressions / Channel Viewable Impressions) * 100`.
- **Channel Click Share %** = `(Channel Unique Clicked Impressions / All Channels Unique Clicked Impressions) * 100`.
- **Channel Impression Share %** = `(Channel Viewable Impressions / All Channels Viewable Impressions) * 100`.
- **Share of Voice (SoV) %** = `(Campaign Viewable Impressions / Total Viewable Impressions in Same Placement & Period) * 100`.
- **Pacing Deviation %** = `((Actual SoV % - Target SoV %) / Target SoV %) * 100`.
- **Frequency** = `Viewable Impressions / Unique Reached Sessions`.
- **Conversion Rate %** = `(Attributed Conversions / Unique Clicked Impressions) * 100`.

> **CTR Safeguards:** CTR is NEVER capped at 100%. If matched CTR > 100%, `ctr_data_quality_error = true` is flagged in the API and UI. When `Viewable Impressions < 100`, `low_sample = true` is flagged.

---

## 3. Data Quality Diagnostics (Excluded from Primary CTR)

- **Orphan Click Rate %** = `(Clicks without matching rendered impression / (Raw Valid Clicks + Orphan Clicks)) * 100`.
- **Duplicate Event Rate %** = `(Duplicate event_id records / Total event records) * 100`.
- **Repeat Click Rate %** = `((Raw Valid Clicks - Unique Clicked Impressions) / Raw Valid Clicks) * 100`.
- **Internal / Test Traffic Share %** = `(Internal or Admin test events / Total event records) * 100`.
- **Fast Click Rate %** = `(Valid clicks occurring before 1s viewability threshold / Unique Clicked Impressions) * 100`.
- **Discrepancy %** = `(|System A - System B| / Reference System) * 100`.

---

## 4. Serving Business Logic & Privacy Boundaries

- **Strictly Contextual Serving:** Cards match page type, category, subject, and tags. No behavioral profiling, no PII (`name`, `email`, `phone`, raw IP, exact geolocation, or device fingerprint) is written into `ad_events_v2`. `session_hash` is an ephemeral/one-way salted hash when session frequency capping is needed.
- **Frequency & Cooldown:** Maximum `1` card per campaign per page, maximum `3` viewable impressions per campaign per session per IST day, `7-day` cooldown after clicking an external follow/subscribe campaign, no two adjacent cards of the same `destination_type`, and `20%` exploration share for new low-volume campaigns (including Medium and GitHub).
- **UTM Hygiene:** `utm_source=dpgnotes&utm_medium=native_card&utm_campaign=<campaign_id>&utm_content=<placement_id>_<creative_id>` (zero PII). External links use `rel="noopener noreferrer"`.

---

## 5. Known Limitations & Rollback Steps

- **Limitation:** Client ad-blockers may block `/api/ads/v2/event` or `/api/analytics/batch-sync` beacons; card rendering and destination navigation remain unaffected and fail silently.
- **Rollback:**
  1. Set `DPG_ADS_V2_ENABLED = false` in `public/native-dpgnotes-ads.js` to pause V2 client beacons while leaving cards functional.
  2. Existing Schema V1 endpoint (`/api/admin/ads-analytics`) and legacy Firestore collections (`ad_trackings`) remain untouched and reversible without deleting any collection.
  3. Redeploy hosting (`firebase deploy --only hosting`).

---

## 6. IndexedDB-First Batching, 08:00 PM IST Sync & Firestore Quota Protection

- **Automatic Lifecycle Queuing:** Automatic card impression events (`ad_rendered`, `ad_viewable`) alongside Resource Analytics, Video Views, Solution Views/Screentime, Search CTR, Visitor Metrics, Navigation History, and Website Telemetry are buffered locally in browser IndexedDB (`dpgnotes_analytics_batch_db`).
- **08:00 PM IST Daily Flush & Post-Midnight Catch-Up:** Records created before `20:00:00 Asia/Kolkata` are scheduled for unified batch commit at `08:00 PM IST`. If the user does not visit at 08:00 PM IST, any subsequent page load after `00:00:00 IST` automatically flushes all pre-8 PM records via `POST /api/analytics/batch-sync` (`db.batch()`), and deletes flushed rows from IndexedDB only after Firestore confirms commit.
- **Direct Operations Unchanged:** Explicit manual writes (PDF Resource Upload, Quiz Publish, Assignment/Practical Solution Publish/Edit, Explicit Clicks/Conversions, Manual Votes/Shares) continue writing directly to Firestore and invalidate affected IndexedDB catalog caches (`read_cache`).
- **Backend Lease Gating:** Heavy backend startup/cron scans (`system_cron_leases`) and Admin API caches (`120s` TTL) prevent Render container restarts from triggering repeated full-collection Firestore read storms.
