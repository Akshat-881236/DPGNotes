# DPGNotes AI Core Knowledge base

This document maps out DPGNotes' database architectures, advanced ranking formulas, and analytics algorithms.

## 1. Database Mappings
- **Users Collection (`users`):** Contains `uid`, `email`, `name`, `profilePic`, `bannerPic`, `bio`, `theme`, `linkedin`, `github`.
- **Documents Collection (`documents`):** Contains `userId`, `uploaderUid`, `title`, `description`, `category`, `discipline`, `likes` (array of UIDs), `shareCount`, `ctrCount`, `pdfUrl`.

## 2. Advanced Real-Time Analytics Algorithm
- To calculate engagement rates and CTR:
  $$\text{Engagement Rate (\%)} = \frac{\text{Likes} + \text{Shares}}{\text{Link Clicks}} \times 100$$
- This allows AI to report exact metrics dynamically.

## 3. High-Engagement Search Ranking Algorithm
- Documents are sorted by a composite engagement score:
  $$\text{Engagement Score} = (\text{Likes} \times 3.0) + (\text{Shares} \times 2.0) + (\text{Link Clicks} \times 1.0)$$
- The search engine uses this score to rank documents for user queries.

## 4. Quota-Safe IndexedDB Batching & 08:00 PM IST Sync
- **Direct vs. Automatic Operations:** Manual actions (PDF Upload, Quiz Publish, Assignment/Practical Solution Publish/Edit, Deletes, Likes/Shares) always execute directly against Firestore and invalidate local `read_cache`.
- **Automatic Page-Load Analytics (`dpg-analytics-sync.js`):** Resource Analytics, Video Views, Solution Screentime/Views, Visitor Metrics, Navigation History, Search CTR, Website Telemetry, and Native Ad Impressions (`ad_rendered`, `ad_viewable`) buffer locally in browser IndexedDB (`dpgnotes_analytics_batch_db`).
- **08:00 PM IST Batch Schedule & Catch-Up:** Buffered events created before `20:00:00 IST` coalesce client-side and flush together to Firestore via `POST /api/analytics/batch-sync` (`db.batch()`) at or after 08:00 PM IST — or immediately on the next page load after `00:00:00 IST` if the user did not visit at 8 PM — and are deleted from IndexedDB once Firestore confirms commit.
- **Backend Lease Gating (`system_cron_leases`):** Heavy backend startup scans and purge daemons are lease-gated (12h/24h cooldowns) and bounded (`.limit()`) so Render cold starts never exceed Firestore's free usage limits.

## 5. Legal Center, Milestone Split & Canvas Usage Policies
- **Legal Center Hub (`/legal/index.html`):** Hosts short summaries with dedicated policy pages:
  - **Milestone Policy (`/legal/milestone-policy.html`):** 5-minute dwell milestones (`-25, -30, -35, -40+` DPGCoins) on PDF, Assignment Solution, and Practical Solution viewers apply a **50/50 Beneficiary Split** (`Math.ceil(amount / 2)` for odd values, e.g., `25 -> 13` Contributor + `13` Admin Treasury `its.akshatnetworkhub23@gmail.com`). Resource Owners and signed-in Contributor accounts are exempt from time-scale milestone charges.
  - **Canvas Usage Policy (`/legal/canvas-policy.html`):** Canvas Draw Studio (`/canvas-draw.html`) requires Contributor sign-in, charges `-20` DPGCoins (4h visit interval), `-60, -120...` DPGCoins every 15 minutes, and `-50` DPGCoins on Copy/Export only after explicit modal confirmation.
  - **DPGCoins & Quiz Policies (`/legal/dpgcoins-policy.html`, `/legal/quiz-policy.html`):** Quiz completion awards DPGCoins (base `30` for 10 questions, auto-incrementing per 5-question pair) only when the attempt has zero UMC flags (`uvcViolations.length === 0 && !isUMCAutoSubmit`).
