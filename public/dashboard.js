import { getAuth, onAuthStateChanged, signOut, updatePassword, signInWithCustomToken } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-auth.js";
import { getFirestore, collection, collectionGroup, addDoc, getDocs, getCountFromServer, query, orderBy, where, limit, serverTimestamp, doc, updateDoc, getDoc, setDoc, runTransaction, onSnapshot, deleteDoc, increment } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-firestore.js";
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-app.js";
if (window._dpgDashboardScriptLoaded) {
  console.warn("dashboard.js already loaded, preventing duplicate bindings.");
}
window._dpgDashboardScriptLoaded = true;
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
window.escapeHtml = escapeHtml;
window.toggleResourcePasswordUI = function() {
  const vis = document.getElementById("resourceVisibility")?.value;
  const grp = document.getElementById("resourcePasswordGroup");
  const pw = document.getElementById("resourcePassword");
  if (grp) {
    grp.style.display = vis === "private" ? "block" : "none";
  }
  if (pw && vis !== "private") {
    pw.value = "";
  }
};
window.toggleResourcePasswordVisibility = function(iconEl) {
  const pw = document.getElementById("resourcePassword");
  if (!pw) return;
  if (pw.type === "password") {
    pw.type = "text";
    if (iconEl) {
      iconEl.classList.remove("ri-eye-line");
      iconEl.classList.add("ri-eye-off-line");
    }
  } else {
    pw.type = "password";
    if (iconEl) {
      iconEl.classList.remove("ri-eye-off-line");
      iconEl.classList.add("ri-eye-line");
    }
  }
};
window.toggleModalResourcePasswordUI = function() {
  const vis = document.getElementById("modalVisibility")?.value;
  const grp = document.getElementById("modalPasswordGroup");
  const badge = document.getElementById("modalVisBadge");
  const isPriv = vis === "private";
  if (grp) grp.style.display = isPriv ? "block" : "none";
  if (badge) {
    badge.textContent = isPriv ? "Private" : "Public";
    badge.style.background = isPriv ? "rgba(239,68,68,0.15)" : "rgba(16,185,129,0.15)";
    badge.style.color = isPriv ? "#f87171" : "#34d399";
    badge.style.borderColor = isPriv ? "rgba(239,68,68,0.3)" : "rgba(16,185,129,0.3)";
  }
};
window.toggleModalPasswordVisibility = function(iconEl) {
  const pw = document.getElementById("modalResourcePassword");
  if (!pw) return;
  if (pw.type === "password") {
    pw.type = "text";
    if (iconEl) {
      iconEl.classList.remove("ri-eye-line");
      iconEl.classList.add("ri-eye-off-line");
    }
  } else {
    pw.type = "password";
    if (iconEl) {
      iconEl.classList.remove("ri-eye-off-line");
      iconEl.classList.add("ri-eye-line");
    }
  }
};
window.toggleVaultNewPasswordEye = function(iconEl) {
  const inp = document.getElementById("vaultNewPasswordInput");
  if (!inp) return;
  if (inp.type === "password") {
    inp.type = "text";
    if (iconEl) {
      iconEl.classList.remove("ri-eye-line");
      iconEl.classList.add("ri-eye-off-line");
    }
  } else {
    inp.type = "password";
    if (iconEl) {
      iconEl.classList.remove("ri-eye-off-line");
      iconEl.classList.add("ri-eye-line");
    }
  }
};
const firebaseConfig = {
  apiKey: "AIzaSyClhxuoGf7ELHD0srUBUPyQM6_CvYNafIE",
  authDomain: "dpgnotes.firebaseapp.com",
  projectId: "dpgnotes",
  storageBucket: "dpgnotes.firebasestorage.app",
  messagingSenderId: "910494426039",
  appId: "1:910494426039:web:adeae5315caaf846c43e32"
};
const app = getApps().find(a => a.name === "dpgnotes") || initializeApp(firebaseConfig, "dpgnotes");
const auth = getAuth(app);
const db = getFirestore(app);
let customAuthTokenPromise = null;
const urlParams = new URLSearchParams(window.location.search);
const authToken = urlParams.get("authToken");
if (authToken) {
  const statusTxt = document.getElementById("authStatusText");
  const subTxt = document.getElementById("authSubText");
  if (statusTxt) statusTxt.innerText = "Authenticating Contributor...";
  if (subTxt) subTxt.innerText = "Verifying email token and activating contributor session...";
  customAuthTokenPromise = (async function() {
    try {
      await signInWithCustomToken(auth, authToken);
      const url = new URL(window.location.href);
      url.searchParams.delete("authToken");
      window.history.replaceState({}, document.title, url.toString());
    } catch (tokErr) {
      console.warn("Failed to sign in with verification custom token:", tokErr);
    }
  })();
}
let currentUser = null;
const sidebar = document.getElementById("sidebar");
const overlay = document.getElementById("sidebarOverlay");
const openBtn = document.getElementById("openSidebarBtn");
const closeBtn = document.getElementById("closeSidebarBtn");
function openSidebar() {
  sidebar.classList.add("active");
}
function closeSidebar() {
  sidebar.classList.remove("active");
}
if(openBtn) openBtn.addEventListener("click", openSidebar);
if(closeBtn) closeBtn.addEventListener("click", closeSidebar);
if(overlay) overlay.addEventListener("click", closeSidebar);
let touchstartX = 0;
let touchendX = 0;
function handleGesture() {
  if (touchendX < touchstartX - 50) closeSidebar(); // Swipe Left
  if (touchendX > touchstartX + 50) openSidebar();  // Swipe Right
}
document.addEventListener('touchstart', e => { touchstartX = e.changedTouches[0].screenX; });
document.addEventListener('touchend', e => {
  touchendX = e.changedTouches[0].screenX;
  handleGesture();
});
const tabBtns = document.querySelectorAll(".tab-btn[data-target]");
const tabs = document.querySelectorAll(".dashboard-tab");
tabBtns.forEach(btn => {
  btn.addEventListener("click", (e) => {
    if (window.dpgProfileIncomplete && btn.dataset.target !== "settingsTab" && !btn.classList.contains("logout-btn")) {
      e.preventDefault();
      e.stopPropagation();
      alert("Please select your User Type and enter your Student / Employee ID in the Settings tab to activate your Contributor Dashboard features.");
      const settingsBtn = document.querySelector('.tab-btn[data-target="settingsTab"]');
      if (settingsBtn) {
        tabBtns.forEach(b => b.classList.remove("active"));
        settingsBtn.classList.add("active");
        tabs.forEach(t => t.classList.remove("active"));
        const st = document.getElementById("settingsTab");
        if (st) st.classList.add("active");
      }
      return;
    }
    tabBtns.forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    tabs.forEach(t => t.classList.remove("active"));
    const targetTab = document.getElementById(btn.dataset.target);
    if (targetTab) targetTab.classList.add("active");
    if (window.innerWidth <= 768) closeSidebar();
    if (btn.dataset.target === "notificationTab") {
      loadNotifications();
    } else if (btn.dataset.target === "manageResourcesTab") {
      loadContributorManageResources();
    } else if (btn.dataset.target === "passwordVaultTab") {
      loadPasswordVaultData();
    } else if (btn.dataset.target === "manageDevicesTab") {
      loadManageDevicesData();
    } else if (btn.dataset.target === "manageCoinsTab") {
      loadManageCoinsData();
    } else if (btn.dataset.target === "auditHistoryTab") {
      if (typeof window.loadAuditHistoryData === "function") window.loadAuditHistoryData();
    } else if (btn.dataset.target === "readingProgressTab") {
      if (typeof window.loadReadingProgressData === "function") window.loadReadingProgressData();
    } else if (btn.dataset.target === "ytVideosTab") {
      loadYtVideosData();
    } else if (btn.dataset.target === "uploadAdsTab") {
      if (typeof loadContributorPayableAds === "function") loadContributorPayableAds();
    }
  });
});
async function loadNotifications() {
  const notifList = document.getElementById("notificationList");
  notifList.innerHTML = "<p>Loading notifications...</p>";
  if (!currentUser) return;
  try {
    const q = query(collection(db, "notifications"), where("email", "==", currentUser.email));
    const snap = await getDocs(q);
    const docs = [];
    snap.forEach(d => {
      const data = d.data();
      if (!data.isRead) docs.push({ id: d.id, ...data });
    });
    docs.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
    if (docs.length === 0) {
      notifList.innerHTML = "<p style='color: var(--text-muted);'>No new notifications.</p>";
      return;
    }
    notifList.innerHTML = "";
    docs.forEach(data => {
      let icon = "🔔";
      if (data.type === "like") icon = "❤️";
      if (data.type === "alert") icon = "⚠️";
      if (data.type === "warning") icon = "🚨";
      if (data.type === "success") icon = "✅";
      if (data.type === "milestone") icon = "🎉";
      if (data.type === "system") icon = "🤖";
      let timeString = "Just now";
      if (data.createdAt) {
        const millis = data.createdAt.toMillis ? data.createdAt.toMillis() : (data.createdAt.seconds * 1000);
        timeString = new Date(millis).toLocaleString();
      }
      const card = document.createElement("div");
      card.id = `notif-${data.id}`;
      card.style.cssText = "background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:var(--radius-md);padding:1rem;margin-bottom:1rem;display:flex;gap:1rem;align-items:flex-start;transition:opacity 0.3s;";
      card.innerHTML = `
        <div style="font-size:1.5rem;">${icon}</div>
        <div style="flex:1;">
          <h4 style="margin:0 0 0.25rem 0;color:var(--text-light);">${data.title}</h4>
          <p style="margin:0;color:var(--text-muted);font-size:0.9rem;">${data.message}</p>
          <small style="color:var(--primary-light);opacity:0.8;margin-top:0.5rem;display:block;">${timeString}</small>
        </div>
        <button data-notifid="${data.id}" class="mark-read-btn" style="flex-shrink:0;background:rgba(99,102,241,0.15);border:1px solid rgba(99,102,241,0.3);color:#818cf8;padding:4px 10px;border-radius:6px;font-size:0.78rem;cursor:pointer;white-space:nowrap;" title="Mark as read">✓ Read</button>
      `;
      notifList.appendChild(card);
    });
    notifList.querySelectorAll(".mark-read-btn").forEach(btn => {
      btn.addEventListener("click", async () => {
        const notifId = btn.dataset.notifid;
        btn.disabled = true;
        btn.textContent = "...";
        try {
          await updateDoc(doc(db, "notifications", notifId), { isRead: true });
          const card = document.getElementById(`notif-${notifId}`);
          if (card) {
            card.style.opacity = "0";
            setTimeout(() => card.remove(), 300);
          }
          setTimeout(() => {
            if (notifList.querySelectorAll("[id^='notif-']").length === 0) {
              notifList.innerHTML = "<p style='color:var(--text-muted);'>No new notifications.</p>";
            }
          }, 350);
        } catch(err) {
          console.error("Mark read failed:", err);
          btn.disabled = false;
          btn.textContent = "✓ Read";
        }
      });
    });
  } catch (err) {
    console.error("Failed to load notifications:", err);
    notifList.innerHTML = "<p style='color:#ef4444;'>Failed to load notifications.</p>";
  }
}
function applyTheme(themeName) {
  document.body.classList.remove("theme-ocean", "theme-sunset", "theme-forest");
  if (themeName && themeName !== "default") {
    document.body.classList.add(`theme-${themeName}`);
  }
  localStorage.setItem("dpgTheme", themeName || "default");
}
const savedTheme = localStorage.getItem("dpgTheme");
if (savedTheme) applyTheme(savedTheme);
async function migrateGuestQuizAttempts(user) {
  if (!user || user.isAnonymous) return;
  try {
    const raw = localStorage.getItem('dpg_guest_quiz_attempts');
    if (!raw) return;
    const guestList = JSON.parse(raw);
    if (!Array.isArray(guestList) || guestList.length === 0) return;
    for (const item of guestList) {
      if (!item.quizId || !item.ownerUid) continue;
      if (item.attemptId) {
        try {
          await deleteDoc(doc(db, "contributors", item.ownerUid, "quizzes", item.quizId, "attempts", item.attemptId));
        } catch(delErr) {
          console.warn("Could not delete old guest attempt:", delErr);
        }
      }
      const newAttemptId = 'att_' + user.uid.slice(0, 8) + '_' + Date.now().toString(36);
      try {
        const attemptRef = doc(db, "contributors", item.ownerUid, "quizzes", item.quizId, "attempts", newAttemptId);
        await setDoc(attemptRef, {
          attemptId: newAttemptId,
          quizId: item.quizId,
          ownerUid: item.ownerUid,
          candidateUid: user.uid,
          candidateType: 'registered',
          candidateName: user.displayName || item.candidateName || 'Contributor',
          studentId: item.studentId || 'N/A',
          course: item.course || 'N/A',
          collegeName: item.collegeName || 'N/A',
          universityName: item.universityName || 'N/A',
          startedAt: new Date(item.submittedAt || Date.now()),
          submittedAt: serverTimestamp(),
          durationSeconds: item.durationSeconds || 0,
          score: item.score || 0,
          maximumScore: item.maximumScore || 0,
          percentage: item.percentage || 0,
          totalQuestions: item.totalQuestions || 0,
          correctCount: item.correctCount || 0,
          incorrectCount: item.incorrectCount || 0,
          unattemptedCount: item.unattemptedCount || 0,
          answers: item.answers || {},
          resultStatus: 'available',
          submissionReason: 'GUEST_MIGRATED',
          umcFlag: !!item.umcFlag
        });
      } catch(pushErr) {
        console.warn("Failed to re-push author attempt:", pushErr);
      }
      try {
        const myAttemptRef = doc(db, "contributors", user.uid, "myQuizAttempts", newAttemptId);
        await setDoc(myAttemptRef, {
          attemptId: newAttemptId,
          quizId: item.quizId,
          quizTitle: item.quizTitle || 'Assessment',
          subjectCode: item.subjectCode || 'ACADEMIC',
          ownerUid: item.ownerUid,
          ownerName: 'Verified Contributor',
          candidateUid: user.uid,
          candidateName: user.displayName || item.candidateName || 'Contributor',
          studentId: item.studentId || 'N/A',
          course: item.course || 'N/A',
          collegeName: item.collegeName || 'N/A',
          universityName: item.universityName || 'N/A',
          submittedAt: serverTimestamp(),
          durationSeconds: item.durationSeconds || 0,
          score: item.score || 0,
          maximumScore: item.maximumScore || 0,
          percentage: item.percentage || 0,
          totalQuestions: item.totalQuestions || 0,
          correctCount: item.correctCount || 0,
          incorrectCount: item.incorrectCount || 0,
          unattemptedCount: item.unattemptedCount || 0,
          answers: item.answers || {},
          umcFlag: !!item.umcFlag
        });
      } catch(myErr) {
        console.warn("Failed to push myQuizAttempts:", myErr);
      }
    }
    localStorage.removeItem('dpg_guest_quiz_attempts');
    console.log("Successfully migrated guest quiz attempts to contributor account:", user.uid);
  } catch(e) {
    console.error("Migration error:", e);
  }
}
onAuthStateChanged(auth, async (user) => {
  if (customAuthTokenPromise) {
    try {
      await customAuthTokenPromise;
    } catch(e) {}
    customAuthTokenPromise = null;
    user = auth.currentUser;
  }
  if (user) {
    currentUser = user;
    localStorage.setItem("dpgActiveUserUid", user.uid);
    migrateGuestQuizAttempts(user);
    localStorage.setItem("dpgActiveUserEmail", user.email || "");
    localStorage.setItem("dpgActiveUserName", user.displayName || "");
    localStorage.setItem("dpgActiveUserPhoto", user.photoURL || "");
    localStorage.setItem("dpgActiveUser", JSON.stringify({
      uid: user.uid,
      email: user.email || "",
      name: user.displayName || "",
      displayName: user.displayName || "",
      photoURL: user.photoURL || ""
    }));
    if (typeof loadContributorPayableAds === "function") {
      loadContributorPayableAds();
    }
    const overlay = document.getElementById("authCheckOverlay");
    if (overlay) overlay.style.display = "none";
    if (sidebar) sidebar.style.display = "";
    const mainEl = document.getElementById("dashboardMain");
    if (mainEl) mainEl.style.display = "";
    const refCode = sessionStorage.getItem('dpgReferrerCode') || localStorage.getItem('dpgReferrerCode');
    if (refCode) {
      try {
        await fetch(window.API_BASE_URL + '/api/invite/accept', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ referrerCode: refCode, newUserId: user.uid, newUserEmail: user.email })
        });
        sessionStorage.removeItem('dpgReferrerCode');
        localStorage.removeItem('dpgReferrerCode');
      } catch(e) { console.error("Referrer accept log failed", e); }
    }
    try {
      const userDocRef = doc(db, "users", user.uid);
      const userSnap = await getDoc(userDocRef);
      if (!userSnap.exists()) {
        fetch(window.API_BASE_URL + "/api/email/welcome", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: user.email, name: user.displayName })
        }).catch(console.error);
        setTimeout(() => {
          if (window.customConfirm) {
            window.customConfirm(
              `By creating a DPGNotes Contributor Account, you agree to our <a href="legal/index.html#privacy" target="_blank" style="color:var(--primary-light);text-decoration:underline;">Privacy Policy</a>, <a href="legal/index.html#terms" target="_blank" style="color:var(--primary-light);text-decoration:underline;">Terms & Conditions</a>, and <a href="legal/index.html#drasa" target="_blank" style="color:var(--primary-light);text-decoration:underline;">DRASA Regulations</a>.`,
              false
            );
          }
        }, 1000);
      }
      await setDoc(userDocRef, {
        uid: user.uid,
        email: user.email,
        name: user.displayName,
        photoURL: user.photoURL,
        lastLogin: serverTimestamp()
      }, { merge: true });
    } catch(e) { console.error("Login hook failed", e); }
    loadProfile();
    loadExplore();
    loadLeaderboard();
    const urlParams = new URLSearchParams(window.location.search);
    const rawShareParam = urlParams.get('share') || urlParams.get('share_token') || urlParams.get('shareToken') || urlParams.get('code') || urlParams.get('token');
    const shareToken = rawShareParam ? rawShareParam.trim() : null;
    if (shareToken) {
      if (shareToken.startsWith('VSH_') || shareToken.startsWith('VSH_AD_')) {
        window.location.href = `https://dpgnotes.web.app/dpgnotes-video.html?token=${encodeURIComponent(shareToken)}`;
        return;
      }
      (async () => {
        try {
          let docData = null;
          try {
            if (db && doc && getDoc) {
              const snap = await getDoc(doc(db, "share_links", shareToken));
              if (snap.exists()) {
                docData = snap.data();
                try {
                  updateDoc(doc(db, "share_links", shareToken), { clicks: increment(1), lastClickedAt: new Date().toISOString() }).catch(() => {});
                } catch(_) {}
              }
            }
          } catch(fsErr) {
            console.warn("Firestore share link lookup warning:", fsErr);
          }
          if (!docData) {
            try {
              const fsUrl = `https://firestore.googleapis.com/v1/projects/dpgnotes/databases/(default)/documents/share_links/${encodeURIComponent(shareToken)}`;
              const fsRes = await fetch(fsUrl, { signal: AbortSignal.timeout(4000) });
              if (fsRes.ok) {
                const fsJson = await fsRes.json();
                const fields = fsJson.fields || {};
                docData = {};
                for (const [k, v] of Object.entries(fields)) {
                  docData[k] = v.stringValue !== undefined ? v.stringValue : 
                               (v.integerValue !== undefined ? Number(v.integerValue) : 
                               (v.booleanValue !== undefined ? v.booleanValue : 
                               (v.arrayValue?.values ? v.arrayValue.values.map(x => x.stringValue) : null)));
                }
              }
            } catch(e) {}
          }
          if (!docData) {
            try {
              const res = await fetch(`${window.API_BASE_URL}/api/share/click?token=${encodeURIComponent(shareToken)}&openedBy=${encodeURIComponent(currentUser?.uid || 'Guest')}`);
              const data = await res.json();
              if (res.ok && data.documentData) {
                docData = data.documentData;
              }
            } catch(e) {}
          }
          if (docData) {
            const d = docData;
            if (d.docId && d.docId.startsWith('legal_')) {
              window.location.href = `https://dpgnotes.web.app/legal/index.html#${encodeURIComponent(d.docId.replace('legal_', ''))}`;
              return;
            }
            if (d.type === 'video' || d.type === 'ad_video' || (d.token && (d.token.startsWith('VSH_') || d.token.startsWith('VSH_AD_'))) || d.videoId) {
              const vParam = d.videoId ? (d.type === 'ad_video' ? `&adId=${encodeURIComponent(d.videoId)}` : `&id=${encodeURIComponent(d.videoId)}`) : '';
              window.location.href = `https://dpgnotes.web.app/dpgnotes-video.html?token=${encodeURIComponent(d.token || shareToken)}${vParam}`;
              return;
            }
            if (d.type === 'quiz' || d.subType === 'quiz' || d.isQuiz || (d.docId && d.docId.startsWith('quiz_')) || (d.token && d.token.startsWith('qz_')) || d.category === 'Examination Quiz') {
              window.location.href = `https://dpgnotes.web.app/Quizes/index.html?quizId=${encodeURIComponent(d.docId || d.quizId || d.targetId || '')}&share_token=${encodeURIComponent(d.token || shareToken)}`;
              return;
            }
            if (d.type === 'practical_solution' || d.subType === 'practical' || (d.docId && d.docId.startsWith('prac_'))) {
              window.location.href = `https://dpgnotes.web.app/PracticalSolution/index.html?id=${encodeURIComponent(d.docId || d.solutionId || '')}&share_token=${encodeURIComponent(d.token || shareToken)}`;
              return;
            }
            if (d.type === 'assignment_solution' || d.type === 'solution' || (d.docId && (d.docId.startsWith('assign_') || d.docId.startsWith('sol_')))) {
              window.location.href = `https://dpgnotes.web.app/AssignmentSolution/index.html?id=${encodeURIComponent(d.docId || d.solutionId || '')}&share_token=${encodeURIComponent(d.token || shareToken)}`;
              return;
            }
            const viewerUrl = `https://dpgnotes.web.app/dpgnotes-pdf-viewer.html?resourceID=${encodeURIComponent(d.docId || '')}&pdf=${encodeURIComponent(d.pdfUrl || '')}&title=${encodeURIComponent(d.title || '')}&category=${encodeURIComponent(d.category || '')}&discipline=${encodeURIComponent(d.discipline || '')}&uploader=${encodeURIComponent(d.uploader || '')}&docid=${encodeURIComponent(d.docId || '')}&description=${encodeURIComponent(d.description || '')}&tags=${encodeURIComponent(Array.isArray(d.tags) ? d.tags.join(', ') : (d.tags || ''))}&share=${encodeURIComponent(shareToken)}`;
            window.location.href = viewerUrl;
          } else {
            alert("Share link expired or invalid.");
            window.location.href = "dashboard.html";
          }
        } catch (e) {
          console.error("Failed to process share link in dashboard", e);
        }
      })();
    }
    (async () => {
      const blockQ = query(collection(db, "permanent_blocks"), where("block_email", "==", currentUser.email));
      const blockSnap = await getDocs(blockQ);
      if (!blockSnap.empty) {
        const blockData = blockSnap.docs[0].data();
        alert(`Your account has been permanently blocked by the Administrator.\nReason: ${blockData.Reason || "N/A"}`);
        signOut(auth);
        window.location.href = "index.html";
      }
    })();
    onSnapshot(doc(db, "users", currentUser.uid), (snap) => {
      if (snap.exists() && snap.data().isBlocked) {
        alert("Your account has been suspended by an Administrator.");
        signOut(auth);
        window.location.href = "index.html";
      }
    });
  } else {
    currentUser = null;
    localStorage.removeItem("dpgActiveUserUid");
    localStorage.removeItem("dpgActiveUser");
    localStorage.removeItem("dpgActiveUserEmail");
    localStorage.removeItem("dpgActiveUserName");
    localStorage.removeItem("dpgActiveUserPhoto");

    const statusTxt = document.getElementById("authStatusText");
    const subTxt = document.getElementById("authSubText");
    if (statusTxt) {
      statusTxt.innerText = "Access Denied";
      statusTxt.style.color = "#ef4444";
    }
    if (subTxt) {
      subTxt.innerText = "No active contributor session found. Redirecting to Sign In...";
    }
    setTimeout(() => {
      let cleanDestination = "/dashboard.html";
      try {
        const cur = new URL(window.location.href);
        cur.searchParams.delete("action");
        cur.searchParams.delete("auth");
        cur.searchParams.delete("go-to");
        cur.searchParams.delete("goto");
        cur.searchParams.delete("redirect");
        cur.searchParams.delete("redirect-to");
        cleanDestination = cur.pathname + (cur.search ? cur.search : "") + (cur.hash || "");
      } catch (_) {}

      if (typeof window.redirectToLogin === "function") {
        window.redirectToLogin(cleanDestination);
      } else {
        window.location.replace("/index.html?action=signIn&go-to=" + encodeURIComponent(cleanDestination));
      }
    }, 1200);
  }
});
const logoutBtn = document.getElementById("logoutBtn");
if(logoutBtn) {
  logoutBtn.addEventListener("click", async () => {
    if (window.DPGCoinsPolicy && typeof window.DPGCoinsPolicy.executeLogoutDeduction === "function") {
      try { window.DPGCoinsPolicy.executeLogoutDeduction(); } catch (_) {}
    }
    localStorage.removeItem("dpgActiveUserUid");
    localStorage.removeItem("dpgActiveUserEmail");
    localStorage.removeItem("dpgActiveUserName");
    localStorage.removeItem("dpgActiveUserPhoto");
    await signOut(auth);
  });
}
function formatBioContent(bioText) {
  if (!bioText) return "No bio provided yet.";
  let html = bioText;
  html = html.replace(/^### (.*$)/gim, '<h3 style="color:var(--primary-light,#818cf8); margin:0.6rem 0 0.3rem 0; font-size:1.1rem;">$1</h3>');
  html = html.replace(/^## (.*$)/gim, '<h2 style="color:var(--primary-light,#818cf8); margin:0.8rem 0 0.4rem 0; font-size:1.25rem;">$1</h2>');
  html = html.replace(/^# (.*$)/gim, '<h1 style="color:var(--primary-light,#818cf8); margin:1rem 0 0.5rem 0; font-size:1.4rem;">$1</h1>');
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/__(.*?)__/g, '<strong>$1</strong>');
  html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
  html = html.replace(/_(.*?)_/g, '<em>$1</em>');
  html = html.replace(/`(.*?)`/g, '<code style="background:rgba(255,255,255,0.1); padding:2px 6px; border-radius:4px; font-family:monospace; font-size:0.85em;">$1</code>');
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" style="color:var(--primary-light); text-decoration:underline;">$1</a>');
  html = html.replace(/(^|[^"'])(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" style="color:var(--primary-light); text-decoration:underline;">$2</a>');
  html = html.replace(/^\s*-\s+(.*$)/gim, '<li style="margin-left:1.2rem;">$1</li>');
  if (!html.includes('<br') && !html.includes('<p') && !html.includes('<h')) {
    html = html.replace(/\n/g, '<br>');
  }
  return html;
}
async function loadProfile() {
  document.getElementById("profileName").innerText = currentUser.displayName || "Contributor";
  document.getElementById("profileEmail").innerText = currentUser.email || "";
  const avatarEl = document.getElementById("profileAvatar");
  avatarEl.onclick = () => {
    window.location.href = `/profile.html?uid=${currentUser.uid}`;
  };
  if (currentUser.photoURL) {
    avatarEl.innerHTML = `<img src="${currentUser.photoURL}" alt="Profile">`;
  }
  const settingNameEl = document.getElementById("settingName");
  const settingEmailEl = document.getElementById("settingEmail");
  if (settingNameEl && !settingNameEl.value) settingNameEl.value = currentUser.displayName || "";
  if (settingEmailEl) settingEmailEl.value = currentUser.email || "";
  try {
    const userDoc = await getDoc(doc(db, "users", currentUser.uid));
    let userData = {};
    if (userDoc.exists()) {
      userData = userDoc.data();
      if (userData.name && settingNameEl) settingNameEl.value = userData.name;
      if (userData.email && settingEmailEl) settingEmailEl.value = userData.email;
      const settingUserType = document.getElementById("settingUserType");
      if (settingUserType && userData.userType) {
        settingUserType.value = userData.userType;
      }
      const settingStudentId = document.getElementById("settingStudentId");
      if (settingStudentId && (userData.studentIdOrEmployeeId || userData.studentId)) {
        settingStudentId.value = userData.studentIdOrEmployeeId || userData.studentId;
      }
      const settingContact = document.getElementById("settingContact");
      if (settingContact && userData.contactNumber) {
        settingContact.value = userData.contactNumber;
      }
      const lblId = document.getElementById("lblSettingId");
      if (lblId) {
        lblId.innerText = (userData.userType === "Teacher") ? "Employee ID / Teacher ID*" : "Student ID / Roll No*";
      }
      if (userData.profilePic) {
        document.getElementById("profileAvatar").innerHTML = `<img src="${userData.profilePic}" alt="Profile" style="width:100%; height:100%; border-radius:50%; object-fit:cover;">`;
      }
      if (userData.bio) {
        document.getElementById("profileBio").innerHTML = formatBioContent(userData.bio);
        document.getElementById("settingBio").value = userData.bio;
      }
      if (userData.theme) {
        document.getElementById("settingTheme").value = userData.theme;
        applyTheme(userData.theme);
      }
      const socialLinksContainer = document.getElementById("profileSocialLinks");
      socialLinksContainer.innerHTML = "";
      if (userData.linkedin) {
        document.getElementById("settingLinkedin").value = userData.linkedin;
        socialLinksContainer.innerHTML += `<a href="${userData.linkedin}" target="_blank" style="color:#0a66c2; font-size:1.35rem; text-decoration:none; display:inline-flex; align-items:center;" title="LinkedIn"><i class="bi bi-linkedin"></i></a>`;
      }
      if (userData.github) {
        document.getElementById("settingGithub").value = userData.github;
        socialLinksContainer.innerHTML += `<a href="${userData.github}" target="_blank" style="color:#fff; font-size:1.35rem; text-decoration:none; display:inline-flex; align-items:center;" title="GitHub"><i class="bi bi-github"></i></a>`;
      }
      const twoFactorEl = document.getElementById("settingTwoFactorEnabled");
      if (twoFactorEl) {
        twoFactorEl.checked = userData.twoFactorEnabled !== false;
      }
      const anh2faEl = document.getElementById("settingAnh2faEnabled");
      if (anh2faEl) {
        anh2faEl.checked = userData.anh2faEnabled !== false;
      }
      const anhStatusEl = document.getElementById("settingAnhLinkStatus");
      if (anhStatusEl && userData.linkedAnhEmail) {
        anhStatusEl.innerHTML = `<span class="dpg-anh-linked-ok">Linked to ANH Account:</span> ${userData.linkedAnhEmail}`;
      }
    }
    try {
      const pendingAutofillRaw = localStorage.getItem("dpg_pending_settings_autofill");
      if (pendingAutofillRaw) {
        const autoData = JSON.parse(pendingAutofillRaw);
        if (settingNameEl && (!settingNameEl.value || settingNameEl.value.trim() === "") && autoData.name) {
          settingNameEl.value = autoData.name;
        }
        const settingStudentId = document.getElementById("settingStudentId");
        if (settingStudentId && (!settingStudentId.value || settingStudentId.value.trim() === "") && autoData.studentId) {
          settingStudentId.value = autoData.studentId;
        }
        const settingBio = document.getElementById("settingBio");
        if (settingBio && (!settingBio.value || settingBio.value.trim() === "") && (autoData.course || autoData.college)) {
          settingBio.value = `Student of ${autoData.course || 'Academic Course'} at ${autoData.college || 'DPG'} (${autoData.university || ''}).`;
        }
      }
    } catch(e) {}
    const isProfileIncomplete = !userData.userType || !(userData.studentIdOrEmployeeId || userData.studentId);
    window.dpgProfileIncomplete = isProfileIncomplete;
    const alertEl = document.getElementById("profileIncompleteAlert");
    if (alertEl) alertEl.style.display = isProfileIncomplete ? "block" : "none";
    const urlParams = new URLSearchParams(window.location.search);
    const isVerifiedLanding = urlParams.get("verified") === "1" || window.location.hash === "#settings";
    let verifiedBanner = document.getElementById("profileVerifiedBanner");
    if (isVerifiedLanding && !verifiedBanner) {
      const st = document.getElementById("settingsTab");
      if (st) {
        verifiedBanner = document.createElement("div");
        verifiedBanner.id = "profileVerifiedBanner";
        verifiedBanner.style.cssText = "background:rgba(16, 185, 129, 0.15); border:1px solid #10b981; border-radius:10px; padding:15px; margin-bottom:1.5rem; color:#a7f3d0;";
        verifiedBanner.innerHTML = `
          <div style="font-weight:700; font-size:1rem; margin-bottom:4px; display:flex; align-items:center; gap:8px;">
            <i class="ri-checkbox-circle-fill" style="font-size:1.3rem; color:#10b981;"></i> Contributor Email Successfully Verified!
          </div>
          <p style="margin:0; font-size:0.88rem; color:#f1f5f9;">
            ${isProfileIncomplete 
              ? 'Welcome to DPGNotes! Please select your <strong>User Type (Student or Teacher)</strong> and provide your <strong>Student / Employee ID</strong> below to activate your account and unlock all dashboard features.' 
              : 'Welcome to the DPGNotes Contributor Network! Your email is verified and your account is active. Complete your academic bio and settings below, or start publishing and sharing study materials!'}
          </p>`;
        const formEl = document.getElementById("settingsForm");
        if (formEl) st.insertBefore(verifiedBanner, formEl);
      }
    }
    if (isProfileIncomplete || urlParams.get("tab") === "settingsTab" || isVerifiedLanding) {
      const settingsTabBtn = document.querySelector('.tab-btn[data-target="settingsTab"]');
      if (settingsTabBtn) {
        document.querySelectorAll(".tab-btn[data-target]").forEach(b => b.classList.remove("active"));
        settingsTabBtn.classList.add("active");
        document.querySelectorAll(".dashboard-tab").forEach(t => t.classList.remove("active"));
        const st = document.getElementById("settingsTab");
        if (st) st.classList.add("active");
      }
    }
  } catch(e) { console.error("Error loading user profile", e); }
  const q = query(collection(db, "documents"), where("userId", "==", currentUser.uid));
  const snap = await getDocs(q);
  let count = 0;
  let totalLikes = 0;
  let totalShares = 0;
  let totalCtr = 0;
  const delSelect = document.getElementById("contributorDelDocSelect");
  if (delSelect) {
    delSelect.innerHTML = '<option value="">-- Choose Document --</option>';
  }
  window.myDocsCache = [];
  snap.forEach(doc => {
    const data = doc.data();
    count++;
    if (data.likes && Array.isArray(data.likes)) totalLikes += data.likes.length;
    else if (typeof data.likes === 'number') totalLikes += data.likes;
    if (data.shareCount) totalShares += data.shareCount;
    if (data.ctrCount) totalCtr += data.ctrCount;
    window.myDocsCache.push({ id: doc.id, ...data });
    if (delSelect) {
      const opt = document.createElement("option");
      opt.value = doc.id;
      opt.innerText = data.title;
      delSelect.appendChild(opt);
    }
  });
  document.getElementById("statContributions").innerText = count;
  document.getElementById("statLikes").innerText = totalLikes;
  const statShares = document.getElementById("statShares");
  if (statShares) statShares.innerText = totalShares;
  const statCtr = document.getElementById("statCtr");
  if (statCtr) statCtr.innerText = totalCtr;
}
let isLeaderboardLoading = false;
async function loadLeaderboard() {
  const leaderboardList = document.getElementById("leaderboardList");
  if (!leaderboardList || isLeaderboardLoading) return;
  const cached = sessionStorage.getItem("dpg_leaderboard_cache");
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      if (parsed && parsed.html && (Date.now() - (parsed.timestamp || 0) < 30 * 60 * 1000)) {
        leaderboardList.innerHTML = parsed.html;
        return;
      }
    } catch(e) {}
  }
  isLeaderboardLoading = true;
  try {
    const q = query(collection(db, "documents"), limit(80));
    const snap = await getDocs(q);
    const userStats = {};
    snap.forEach(d => {
      const data = d.data();
      const uid = data.userId || data.uploaderUid || data.userEmail || data.userName;
      if (!uid) return;
      const key = String(uid).trim().toLowerCase();
      if (!userStats[key]) {
        userStats[key] = { uid: data.userId || uid, name: data.userName || "Unknown", likes: 0, uploads: 0 };
      }
      userStats[key].uploads++;
      if (data.likes && Array.isArray(data.likes)) userStats[key].likes += data.likes.length;
    });
    const sortedUsers = Object.values(userStats)
      .sort((a, b) => b.likes - a.likes || b.uploads - a.uploads)
      .slice(0, 3);
    if (sortedUsers.length === 0) {
      leaderboardList.innerHTML = `<li style="color:var(--text-muted);">No contributors yet.</li>`;
      return;
    }
    const userDocs = await Promise.all(
      sortedUsers.map(u => getDoc(doc(db, "users", u.uid)).catch(() => null))
    );
    const badges = ["🥇", "🥈", "🥉"];
    let htmlContent = "";
    for (let i = 0; i < sortedUsers.length; i++) {
      const user = sortedUsers[i];
      const uDoc = userDocs[i];
      let photoHtml = `<div style="width:40px; height:40px; border-radius:50%; background:var(--primary); display:flex; align-items:center; justify-content:center;">👤</div>`;
      if (uDoc && uDoc.exists && uDoc.exists() && (uDoc.data().photoURL || uDoc.data().profilePic)) {
        const pic = uDoc.data().profilePic || uDoc.data().photoURL;
        photoHtml = `<img src="${pic}" style="width:40px; height:40px; border-radius:50%; object-fit:cover;" />`;
      }
      htmlContent += `
        <li style="display:flex; align-items:center; gap:1rem; padding:0.8rem 0; border-bottom:1px solid rgba(255,255,255,0.05);">
          <div style="font-size:1.5rem;">${badges[i]}</div>
          ${photoHtml}
          <div style="flex-grow:1;">
            <h4 style="margin:0; color:var(--text-light);">${user.name}</h4>
            <span style="font-size:0.85rem; color:var(--text-muted);">${user.likes} Likes • ${user.uploads} Uploads</span>
          </div>
        </li>
      `;
    }
    leaderboardList.innerHTML = htmlContent;
    try {
      sessionStorage.setItem("dpg_leaderboard_cache", JSON.stringify({ html: htmlContent, timestamp: Date.now() }));
    } catch(e) {}
  } catch (err) {
    console.error("Leaderboard Error:", err);
    leaderboardList.innerHTML = `<li style="color:#ef4444;">Failed to load leaderboard</li>`;
  } finally {
    isLeaderboardLoading = false;
  }
}
const DASHBOARD_EXPLORE_CATEGORIES = [
  { key: "SP", fullName: "Sample Papers & Model Sets", shortCode: "SP", icon: "ri-draft-line", accent: "#0ea5e9" },
  { key: "SE", fullName: "Sessional Exam Papers", shortCode: "SE", icon: "ri-file-list-3-line", accent: "#6366f1" },
  { key: "UE", fullName: "University Exam Papers", shortCode: "UE", icon: "ri-government-line", accent: "#8b5cf6" },
  { key: "T&N", fullName: "Tutorial & Notes", shortCode: "T&N", icon: "ri-book-read-line", accent: "#10b981" },
  { key: "EV", fullName: "Event Material", shortCode: "EV", icon: "ri-calendar-event-line", accent: "#ec4899" },
  { key: "IQ", fullName: "Interview Questions", shortCode: "IQ", icon: "ri-question-answer-line", accent: "#f59e0b" },
  { key: "A&LR", fullName: "Aptitude & LR", shortCode: "A&LR", icon: "ri-brain-line", accent: "#f97316" },
  { key: "PQ", fullName: "Placement Question", shortCode: "PQ", icon: "ri-briefcase-line", accent: "#14b8a6" }
];
function matchDashboardDocCategory(cat) {
  if (!cat) return "T&N";
  const c = String(cat).toLowerCase().trim();
  if (c.includes("sample") || c.includes("model") || c === "sp") return "SP";
  if (c.includes("sessional") || c === "se") return "SE";
  if (c.includes("university") || c.includes("semester") || c === "ue") return "UE";
  if (c.includes("tutorial") || c.includes("notes") || c.includes("unit") || c === "t&n") return "T&N";
  if (c.includes("event") || c === "ev") return "EV";
  if (c.includes("interview") || c === "iq") return "IQ";
  if (c.includes("aptitude") || c.includes("reasoning") || c === "a&lr") return "A&LR";
  if (c.includes("placement") || c === "pq") return "PQ";
  return "T&N";
}
async function loadExplore() {
  const hubContainer = document.getElementById("exploreHubContainer") || document.getElementById("exploreGrid");
  if (!hubContainer) return;
  const cachedExplore = sessionStorage.getItem("dpg_dashboard_explore_cache");
  if (cachedExplore) {
    try {
      const parsed = JSON.parse(cachedExplore);
      if (parsed && parsed.html && (Date.now() - (parsed.timestamp || 0) < 15 * 60 * 1000)) {
        hubContainer.innerHTML = parsed.html;
        return;
      }
    } catch(e) {}
  }
  hubContainer.innerHTML = "<p style='color:var(--text-muted); text-align:center; padding:2rem;'><i class='ri-loader-4-line spin-icon'></i> Loading curated academic collections...</p>";
  let usersCache = window.__dpgUserCache || {};
  try {
    const uSnap = await getDocs(query(collection(db, "users"), limit(40)));
    uSnap.forEach(uDoc => { 
      const uData = uDoc.data();
      usersCache[uDoc.id] = { uid: uDoc.id, ...uData };
      window.__dpgUserCache[uDoc.id] = { uid: uDoc.id, ...uData };
    });
  } catch(e) {}
  let docsSnap = { forEach: () => {} };
  let solutionsSnap = { forEach: () => {} };
  let quizzesSnap = { forEach: () => {} };
  try {
    const results = await Promise.all([
      getDocs(query(collection(db, "documents"), limit(60))),
      getDocs(query(collectionGroup(db, "solutions"), limit(60))).catch(err => {
        console.warn("Dashboard solutions fetch notice:", err);
        return { forEach: () => {} };
      }),
      getDocs(query(collection(db, "quizDirectory"), limit(40))).catch(err => {
        console.warn("Dashboard quizzes fetch notice:", err);
        return { forEach: () => {} };
      })
    ]);
    docsSnap = results[0];
    solutionsSnap = results[1];
    quizzesSnap = results[2];
  } catch (err) {
    console.error("Dashboard explore fetch error:", err);
  }
  let docsArray = [];
  docsSnap.forEach(doc => {
    const d = doc.data();
    const isOwner = !!(currentUser && (
      (d.userId && d.userId === currentUser.uid) ||
      (d.uploaderId && d.uploaderId === currentUser.uid) ||
      (d.uploaderUid && d.uploaderUid === currentUser.uid) ||
      (d.uploaderEmail && currentUser.email && d.uploaderEmail.toLowerCase() === currentUser.email.toLowerCase())
    ));
    const isApproved = d.status === "approved" || d.isApproved === true;
    const isPrivate = d.visibility === "private" || d.isPasswordProtected === true || d.isPublic === false;
    if (isOwner) {
      docsArray.push({ id: doc.id, _docRefPath: doc.ref.path, _coll: 'documents', ...d });
    } else if (!isPrivate && isApproved) {
      docsArray.push({ id: doc.id, _docRefPath: doc.ref.path, _coll: 'documents', ...d });
    }
  });
  const solutions = [];
  solutionsSnap.forEach(doc => {
    const d = doc.data();
    if (d.status === 'unverified' || d.isVerified === false) return;
    solutions.push({ id: doc.id, _docRefPath: doc.ref.path, _coll: (d.type === 'practical' || doc.ref.path.includes('practical')) ? 'practical_solutions' : 'assignment_solutions', ...d });
  });
  const quizzes = [];
  quizzesSnap.forEach(doc => {
    const d = doc.data();
    if (d.isPublic === false || d.status === 'archived') return;
    quizzes.push({ id: doc.id, _docRefPath: doc.ref.path, _coll: 'quizDirectory', isQuiz: true, ...d });
  });
  const sortVal = document.getElementById("exploreSort") ? document.getElementById("exploreSort").value : "newest";
  const sortFn = (a, b) => {
    if (sortVal === "oldest") {
      return (a.createdAt?.toMillis ? a.createdAt.toMillis() : new Date(a.createdAt || 0).getTime()) - 
             (b.createdAt?.toMillis ? b.createdAt.toMillis() : new Date(b.createdAt || 0).getTime());
    } else if (sortVal === "likes") {
      const likesA = Array.isArray(a.likes) ? a.likes.length : (Number(a.likes) || 0);
      const likesB = Array.isArray(b.likes) ? b.likes.length : (Number(b.likes) || 0);
      return likesB - likesA;
    } else if (sortVal === "shares") {
      return (b.shareCount || b.views || 0) - (a.shareCount || a.views || 0);
    } else {
      return (b.createdAt?.toMillis ? b.createdAt.toMillis() : new Date(b.createdAt || 0).getTime()) - 
             (a.createdAt?.toMillis ? a.createdAt.toMillis() : new Date(a.createdAt || 0).getTime());
    }
  };
  docsArray.sort(sortFn);
  solutions.sort(sortFn);
  quizzes.sort(sortFn);
  const searchInput = document.getElementById("exploreSearch");
  const queryStr = searchInput ? searchInput.value.toLowerCase().trim() : "";
  let isFiltered = Boolean(queryStr);
  if (isFiltered) {
    docsArray = docsArray.filter(d =>
      (d.title || "").toLowerCase().includes(queryStr) ||
      (d.description || "").toLowerCase().includes(queryStr) ||
      (d.category || "").toLowerCase().includes(queryStr) ||
      (d.discipline || "").toLowerCase().includes(queryStr) ||
      (d.tags || []).join(" ").toLowerCase().includes(queryStr)
    );
    solutions.splice(0, solutions.length, ...solutions.filter(s =>
      (s.subjectName || s.title || "").toLowerCase().includes(queryStr) ||
      (s.subjectCode || "").toLowerCase().includes(queryStr) ||
      (s.course || "").toLowerCase().includes(queryStr) ||
      (s.contributorName || "").toLowerCase().includes(queryStr)
    ));
    quizzes.splice(0, quizzes.length, ...quizzes.filter(q =>
      (q.title || "").toLowerCase().includes(queryStr) ||
      (q.subjectName || "").toLowerCase().includes(queryStr) ||
      (q.subjectCode || "").toLowerCase().includes(queryStr) ||
      (q.description || "").toLowerCase().includes(queryStr) ||
      (q.ownerName || "").toLowerCase().includes(queryStr) ||
      (Array.isArray(q.tags) ? q.tags.join(" ") : "").toLowerCase().includes(queryStr)
    ));
  }
  const isTablet = window.innerWidth >= 641 && window.innerWidth <= 1024;
  const feedLimit = isTablet ? 4 : 3;
  const grouped = {};
  DASHBOARD_EXPLORE_CATEGORIES.forEach(c => { grouped[c.key] = []; });
  docsArray.forEach(d => {
    const catKey = matchDashboardDocCategory(d.category);
    if (grouped[catKey]) {
      grouped[catKey].push(d);
    }
  });
  function renderCardHtml(data, isSol = false, isQuiz = false) {
    const isQuizCard = isQuiz || Boolean(data.isQuiz);
    const docId = data.id;
    const likedByArr = Array.isArray(data.likedBy) ? data.likedBy : (Array.isArray(data.likes) ? data.likes : []);
    const likesCount = typeof data.likes === 'number' ? data.likes : (likedByArr.length || (Number(data.likes) || 0));
    const activeUid = (currentUser && currentUser.uid) || (auth && auth.currentUser && auth.currentUser.uid) || localStorage.getItem("dpgActiveUserUid");
    const hasLiked = activeUid ? likedByArr.includes(activeUid) : false;
    const isApproved = data.status === "approved" || data.isApproved === true || isSol || isQuizCard;
    const isPrivate = data.visibility === "private" || data.isPasswordProtected === true;
    const authorUid = data.userId || data.uploaderId || data.uploaderUid || data.contributorUid || data.ownerUid || "";
    const authorUser = (authorUid && usersCache[authorUid]) || null;
    const authorName = data.userName || data.uploader || data.contributorName || data.ownerName || (authorUser && authorUser.name) || "Verified Contributor";
    const authorPhoto = (authorUser && (authorUser.profilePic || authorUser.photoURL || authorUser.avatarUrl)) || data.contributorPhoto || data.userPhoto || "https://dpgnotes.web.app/ANH.png";
    const title = data.title || data.subjectName || "Academic Resource";
    const discipline = data.discipline || data.course || data.subjectName || "Computer Science";
    const categoryName = isQuizCard ? "Examination Quiz" : (isSol ? (data.type === 'practical' ? "Practical Solution" : "Assignment Solution") : (data.category || "Academic Notes"));
    const catColor = isQuizCard ? "#f59e0b" : (isSol ? (data.type === 'practical' ? "#10b981" : "#06b6d4") : "#6366f1");
    const catIcon = isQuizCard ? "ri-questionnaire-line" : (isSol ? (data.type === 'practical' ? "ri-flask-line" : "ri-file-code-line") : "ri-file-text-line");
    const targetUrl = isQuizCard
      ? `https://dpgnotes.web.app/Quizes/index.html?quizId=${encodeURIComponent(docId)}`
      : (isSol
        ? (data.type === 'practical' ? `https://dpgnotes.web.app/PracticalSolution/index.html?id=${encodeURIComponent(docId)}` : `https://dpgnotes.web.app/AssignmentSolution/index.html?id=${encodeURIComponent(docId)}`)
        : `https://dpgnotes.web.app/dpgnotes-pdf-viewer.html?resourceID=${docId}&pdf=${encodeURIComponent(data.pdfUrl || '')}&title=${encodeURIComponent(title)}&category=${encodeURIComponent(data.category || '')}&discipline=${encodeURIComponent(discipline)}&uploader=${encodeURIComponent(authorName)}&docid=${encodeURIComponent(data.documentId || '')}`);
    const profileUrl = authorUid ? `profile.html?uid=${encodeURIComponent(authorUid)}` : `profile.html`;
    return `
      <article class="academic-res-card" style="background:rgba(15,23,42,0.7); border:1px solid rgba(255,255,255,0.08); border-radius:16px; padding:1.25rem; display:flex; flex-direction:column; justify-content:space-between; transition:transform 0.25s, border-color 0.25s;">
        <div>
          <div class="res-card-top" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.75rem; gap:6px;">
            <span class="res-badge-cat" style="color:${catColor}; border:1px solid ${catColor}40; background:${catColor}15; padding:3px 8px; border-radius:6px; font-size:0.72rem; font-weight:700; display:inline-flex; align-items:center; gap:4px;">
              <i class="${catIcon}"></i> ${escapeHtml(categoryName)}
            </span>
            <span class="res-badge-disc" style="color:#94a3b8; font-size:0.78rem; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:140px;">${escapeHtml(discipline)}</span>
          </div>

          ${(!isApproved || isPrivate) ? `
          <div style="display:flex; gap:6px; margin: 4px 0 8px 0; flex-wrap:wrap;">
            ${!isApproved ? `<span style="background:rgba(245,158,11,0.22); color:#fbbf24; border:1px solid rgba(245,158,11,0.4); padding:2px 8px; border-radius:10px; font-size:0.68rem; font-weight:700;"><i class="ri-time-line"></i> Pending Admin Approval</span>` : ''}
            ${isPrivate ? `<span style="background:rgba(239,68,68,0.22); color:#f87171; border:1px solid rgba(239,68,68,0.4); padding:2px 8px; border-radius:10px; font-size:0.68rem; font-weight:700;"><i class="ri-lock-2-line"></i> Private (Encrypted)</span>` : ''}
          </div>` : ''}

          <h3 style="font-size:1.05rem; font-weight:700; color:#ffffff; line-height:1.4; margin:0 0 0.8rem; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; min-height:2.8rem;">
            ${escapeHtml(title)}
          </h3>

          <!-- Contributor Avatar Photo (Clickable + Hover Card) & Name Link -->
          <div class="card-author" style="display:flex; align-items:center; gap:8px; margin-bottom:0.8rem;">
            <a href="${profileUrl}" style="display:inline-flex; align-items:center; text-decoration:none;">
              <img src="${authorPhoto}" 
                   class="contributor-photo-trigger author-avatar-mini" 
                   data-contrib-uid="${escapeHtml(authorUid)}" 
                   data-contrib-name="${escapeHtml(authorName)}" 
                   alt="${escapeHtml(authorName)}" 
                   style="width:26px; height:26px; border-radius:50%; object-fit:cover; border:1.5px solid #6366f1; vertical-align:middle; cursor:pointer;" 
                   onerror="this.onerror=null; this.src='https://dpgnotes.web.app/ANH.png';">
            </a>
            <a href="${profileUrl}" class="contributor-name-link" style="color:#cbd5e1; font-size:0.82rem; font-weight:600; text-decoration:none; cursor:pointer;">
              By ${escapeHtml(authorName)}
            </a>
          </div>

          ${data.description ? `
            <p class="card-desc" style="font-size:0.82rem; color:#94a3b8; line-height:1.5; margin:0 0 0.8rem 0; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">
              ${escapeHtml(data.description)}
            </p>` : ''}
        </div>

        <div>
          <a href="${targetUrl}" target="_blank" class="open-btn" style="width:100%; display:block; text-align:center; padding:8px 12px; border-radius:10px; font-weight:700; font-size:0.85rem; text-decoration:none; margin-bottom:8px; background:linear-gradient(135deg, ${catColor}, #6366f1); color:white; border:none; box-sizing:border-box;">
            ${isQuizCard ? `<i class="ri-play-fill"></i> Take Assessment (${data.totalQuestions || 15} Qs &bull; ${data.timeMinutes || 20}m)` : (isSol ? '<i class="ri-book-read-line"></i> Read & View Solution' : '<i class="ri-book-read-line"></i> Open PDF')}
          </a>

          <div class="card-actions" style="display:flex; justify-content:space-between; gap:8px;">
            <button type="button" class="action-btn like-action ${hasLiked ? 'liked' : ''}" 
              data-id="${docId}" 
              data-is-sol="${isSol ? 'true' : 'false'}" 
              data-coll="${isSol ? (data._coll || 'solutions') : 'documents'}" 
              data-path="${data._docRefPath || ''}" 
              data-owner="${authorUid}" 
              data-title="${escapeHtml(title)}" 
              style="flex:1; padding:6px; border-radius:8px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.12); color:#cbd5e1; font-size:0.75rem; cursor:pointer;">
              ${hasLiked ? '❤️ Liked' : '🤍 Like'} (${likesCount})
            </button>
            <button type="button" class="action-btn share-action share-btn" onclick="handleDashboardShare(event, '${docId}', '${title.replace(/'/g, "\\'")}', '${data.category || ''}', '${discipline.replace(/'/g, "\\'")}', '${authorName.replace(/'/g, "\\'")}', '${data.pdfUrl || ''}', '', '', '${isQuizCard ? 'quiz' : (isSol ? (data.type === 'practical' ? 'practical_solution' : 'assignment_solution') : 'document')}')" style="flex:1; padding:6px; border-radius:8px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.12); color:#cbd5e1; font-size:0.75rem; cursor:pointer;">
              🔗 Share
            </button>
          </div>
        </div>
      </article>
    `;
  }
  let renderedStreams = 0;
  hubContainer.innerHTML = "";
  if (quizzes.length > 0 && !isFiltered) {
    renderedStreams++;
    const displayQuizzes = quizzes.slice(0, feedLimit);
    const qzSection = document.createElement("div");
    qzSection.className = "explore-vertical-grid";
    qzSection.innerHTML = `
      <div class="explore-grid-header">
        <div class="explore-grid-header-left">
          <i class="ri-questionnaire-line" style="color:#f59e0b; font-size:1.3rem;"></i>
          <h3>Interactive Examination Quizzes</h3>
          <span class="explore-badge-count" style="background:rgba(245,158,11,0.15); color:#f59e0b; border:1px solid rgba(245,158,11,0.3);">${quizzes.length} Quizzes</span>
        </div>
        <a href="dpgnotes-serp.html?tab=quizzes" target="_blank" style="color:#f59e0b; font-size:0.82rem; font-weight:700; text-decoration:none; display:inline-flex; align-items:center; gap:4px;">
          Explore All Quizzes <i class="ri-arrow-right-line"></i>
        </a>
      </div>
      <div class="explore-stream-cards">
        ${displayQuizzes.map(q => renderCardHtml(q, false, true)).join('')}
      </div>
    `;
    hubContainer.appendChild(qzSection);
  }
  if (solutions.length >= 4) {
    renderedStreams++;
    const displaySols = solutions.slice(0, feedLimit);
    const solSection = document.createElement("div");
    solSection.className = "explore-vertical-grid";
    solSection.innerHTML = `
      <div class="explore-grid-header">
        <div class="explore-grid-header-left">
          <i class="ri-file-code-line" style="color:#06b6d4; font-size:1.3rem;"></i>
          <h3>Assignment &amp; Practical Solutions</h3>
          <span class="explore-badge-count">${solutions.length} Items</span>
        </div>
        <a href="dpgnotes-serp.html?tab=solutions" target="_blank" style="color:#38bdf8; font-size:0.82rem; font-weight:700; text-decoration:none; display:inline-flex; align-items:center; gap:4px;">
          Explore All Solutions <i class="ri-arrow-right-line"></i>
        </a>
      </div>
      <div class="explore-stream-cards">
        ${displaySols.map(s => renderCardHtml(s, true)).join('')}
      </div>
    `;
    hubContainer.appendChild(solSection);
  }
  DASHBOARD_EXPLORE_CATEGORIES.forEach(cat => {
    const docs = grouped[cat.key] || [];
    if (docs.length >= 4) {
      renderedStreams++;
      const displayDocs = docs.slice(0, feedLimit);
      const catSection = document.createElement("div");
      catSection.className = "explore-vertical-grid";
      catSection.innerHTML = `
        <div class="explore-grid-header">
          <div class="explore-grid-header-left">
            <i class="${cat.icon}" style="color:${cat.accent}; font-size:1.3rem;"></i>
            <h3>${cat.fullName}</h3>
            <span class="explore-badge-count">${docs.length} Items</span>
          </div>
          <a href="dpgnotes-serp.html?category=${encodeURIComponent(cat.key)}" target="_blank" style="color:#a5b4fc; font-size:0.82rem; font-weight:700; text-decoration:none; display:inline-flex; align-items:center; gap:4px;">
            View More ${cat.shortCode} <i class="ri-arrow-right-line"></i>
          </a>
        </div>
        <div class="explore-stream-cards">
          ${displayDocs.map(d => renderCardHtml(d, false)).join('')}
        </div>
      `;
      hubContainer.appendChild(catSection);
    }
  });
  if (renderedStreams === 0 || isFiltered) {
    const combined = [
      ...quizzes.map(q => ({ item: q, isSol: false, isQuiz: true })),
      ...solutions.map(s => ({ item: s, isSol: true, isQuiz: false })),
      ...docsArray.map(d => ({ item: d, isSol: false, isQuiz: false }))
    ];
    if (combined.length > 0) {
      hubContainer.innerHTML = `
        <div style="margin-bottom:1.2rem; font-size:0.9rem; color:#94a3b8;">
          Showing <strong>${combined.length}</strong> matching search results (Notes, Solutions & Quizzes):
        </div>
        <div class="explore-stream-cards">
          ${combined.slice(0, feedLimit * 3).map(c => renderCardHtml(c.item, c.isSol, c.isQuiz)).join('')}
        </div>
      `;
    } else {
      hubContainer.innerHTML = "<p style='text-align:center; color:var(--text-muted); padding:3rem;'>No resources or quizzes found matching the criteria.</p>";
    }
  }
  attachEngagementListeners();
  try {
    sessionStorage.setItem("dpg_dashboard_explore_cache", JSON.stringify({ html: hubContainer.innerHTML, timestamp: Date.now() }));
  } catch(e) {}
}
window.scrollAdsTable = function(delta) {
  const scroller = document.getElementById("contribAdsTableScroller");
  if (scroller) {
    scroller.scrollBy({ left: delta, behavior: 'smooth' });
  }
};
function initDashboardTableDragScroll() {
  const scrollers = [
    document.getElementById("contribAdsTableScroller"),
    document.getElementById("ytVideosTableScroller")
  ].filter(Boolean);
  scrollers.forEach(scroller => {
    let isDown = false;
    let startX;
    let scrollLeft;
    let touchStartX = 0;
    let touchScrollLeft = 0;
    scroller.addEventListener('mousedown', (e) => {
      isDown = true;
      scroller.style.cursor = 'grabbing';
      startX = e.pageX - scroller.offsetLeft;
      scrollLeft = scroller.scrollLeft;
    });
    scroller.addEventListener('mouseleave', () => {
      isDown = false;
      scroller.style.cursor = 'grab';
    });
    scroller.addEventListener('mouseup', () => {
      isDown = false;
      scroller.style.cursor = 'grab';
    });
    scroller.addEventListener('mousemove', (e) => {
      if (!isDown) return;
      e.preventDefault();
      const x = e.pageX - scroller.offsetLeft;
      const walk = (x - startX) * 1.5;
      scroller.scrollLeft = scrollLeft - walk;
    });
    scroller.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length > 0) {
        touchStartX = e.touches[0].pageX - scroller.offsetLeft;
        touchScrollLeft = scroller.scrollLeft;
      }
    }, { passive: true });
    scroller.addEventListener('touchmove', (e) => {
      if (!touchStartX || !e.touches || e.touches.length === 0) return;
      const currentX = e.touches[0].pageX - scroller.offsetLeft;
      const diff = (currentX - touchStartX) * 1.2;
      scroller.scrollLeft = touchScrollLeft - diff;
    }, { passive: true });
    scroller.addEventListener('touchend', () => {
      touchStartX = 0;
    }, { passive: true });
    scroller.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        scroller.scrollBy({ left: -160, behavior: 'smooth' });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        scroller.scrollBy({ left: 160, behavior: 'smooth' });
      }
    });
  });
}
setTimeout(initDashboardTableDragScroll, 1000);
let isResourceUploading = false;
const uploadForm = document.getElementById("uploadForm");
if(uploadForm) {
  uploadForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if(!currentUser) return alert("Please login first");
    if(isResourceUploading) return;
    isResourceUploading = true;
    const submitBtn = uploadForm.querySelector("button[type='submit']");
    submitBtn.innerText = "Uploading...";
    submitBtn.disabled = true;
    try {
      let finalPdfUrl = document.getElementById("pdfUrl").value.trim();
      const pdfFile = document.getElementById("pdfFile").files[0];
      if (pdfFile) {
        if (pdfFile.size > 262144000) {
          throw new Error("File size exceeds 250MB limit. Please provide a direct link instead.");
        }
        if (pdfFile.size > 10 * 1024 * 1024) {
          document.getElementById("compressionModal").style.display = "flex";
          submitBtn.innerText = "Upload Document";
          submitBtn.disabled = false;
          return new Promise((resolve, reject) => {
            document.getElementById("cancelCompressBtn").onclick = () => {
              document.getElementById("compressionModal").style.display = "none";
              reject(new Error("Compression cancelled by user."));
            };
            document.getElementById("startCompressBtn").onclick = async () => {
              const actionsDiv = document.getElementById("compressActions");
              const progressDiv = document.getElementById("compressProgressContainer");
              const progressStatus = document.getElementById("compressProgressStatus");
              const progressPercent = document.getElementById("compressProgressPercent");
              const progressBar = document.getElementById("compressProgressBar");
              actionsDiv.style.display = "none";
              progressDiv.style.display = "block";
              const updateProgress = (pct, status) => {
                progressBar.style.width = pct + "%";
                progressPercent.innerText = pct + "%";
                progressStatus.innerText = status;
              };
              updateProgress(0, "Preparing file...");
              try {
                const quality = document.querySelector('input[name="compressQuality"]:checked').value;
                const formData = new FormData();
                formData.append("pdfFile", pdfFile);
                formData.append("quality", quality);
                const xhr = new XMLHttpRequest();
                xhr.open("POST", window.API_BASE_URL + "/api/compress");
                xhr.upload.addEventListener("progress", (e) => {
                  if (e.lengthComputable) {
                    const pct = Math.round((e.loaded / e.total) * 50);
                    updateProgress(pct, `Uploading to server (${(e.loaded / (1024*1024)).toFixed(1)}MB / ${(e.total / (1024*1024)).toFixed(1)}MB)...`);
                  }
                });
                let processInterval;
                xhr.upload.addEventListener("load", () => {
                  let currentPct = 50;
                  updateProgress(currentPct, "Upload complete. Connecting to ILovePDF API...");
                  processInterval = setInterval(() => {
                    if (currentPct < 95) {
                      currentPct += 1;
                      let statusMsg = "Compressing document...";
                      if (currentPct > 65) statusMsg = "Optimizing PDF structure...";
                      if (currentPct > 80) statusMsg = "Generating compressed download...";
                      updateProgress(currentPct, statusMsg);
                    }
                  }, 250);
                });
                xhr.responseType = "blob";
                xhr.onload = () => {
                  clearInterval(processInterval);
                  if (xhr.status >= 200 && xhr.status < 300) {
                    updateProgress(100, "Compression complete! Downloading...");
                    const blob = xhr.response;
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.style.display = "none";
                    a.href = url;
                    a.download = pdfFile.name.replace(".pdf", "_compressed.pdf");
                    a.setAttribute('data-bypass-redirect', 'true');
                    document.body.appendChild(a);
                    a.click();
                    setTimeout(() => window.URL.revokeObjectURL(url), 40000);
                    document.body.removeChild(a);
                    setTimeout(() => {
                      alert("Compression successful! The compressed PDF has been downloaded. Please upload the new compressed file.");
                      document.getElementById("compressionModal").style.display = "none";
                      actionsDiv.style.display = "flex";
                      progressDiv.style.display = "none";
                      reject(new Error("Please upload the newly downloaded compressed file."));
                    }, 500);
                  } else {
                    const reader = new FileReader();
                    reader.onload = () => {
                      alert("Compression failed: " + reader.result);
                      actionsDiv.style.display = "flex";
                      progressDiv.style.display = "none";
                      reject(new Error(reader.result));
                    };
                    reader.readAsText(xhr.response);
                  }
                };
                xhr.onerror = () => {
                  clearInterval(processInterval);
                  alert("Network error occurred during compression.");
                  actionsDiv.style.display = "flex";
                  progressDiv.style.display = "none";
                  reject(new Error("Network error"));
                };
                xhr.send(formData);
              } catch (e) {
                alert(e.message);
                actionsDiv.style.display = "flex";
                progressDiv.style.display = "none";
                reject(e);
              }
            };
          });
        }
        const formData = new FormData();
        formData.append("pdfFile", pdfFile);
        const res = await fetch(window.API_BASE_URL + "/api/upload", {
          method: "POST",
          body: formData
        });
        if(!res.ok) throw new Error("Upload failed");
        const data = await res.json();
        finalPdfUrl = data.pdfUrl;
      }
      if (!finalPdfUrl) throw new Error("Please provide a PDF link or file.");
      const title = document.getElementById("title").value;
      const visibilityVal = document.getElementById("resourceVisibility")?.value || "public";
      const isPrivate = visibilityVal === "private";
      let passwordHash = "";
      if (isPrivate) {
        const rawPw = document.getElementById("resourcePassword")?.value.trim() || "";
        if (!rawPw || rawPw.length < 4) {
          throw new Error("Private resources require an access password of at least 4 characters.");
        }
        const msgBuffer = new TextEncoder().encode(rawPw);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
        passwordHash = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
      }
      let detectedPageCount = 1;
      if (pdfFile) {
        try {
          if (window.PDFLib && window.PDFLib.PDFDocument) {
            const arrayBuf = await pdfFile.arrayBuffer();
            const loadedPdf = await window.PDFLib.PDFDocument.load(arrayBuf, { ignoreEncryption: true });
            detectedPageCount = Math.max(1, loadedPdf.getPageCount());
          } else {
            const text = await pdfFile.slice(0, 80000).text();
            const matches = text.match(/\/Type\s*\/Page[^s]/g);
            if (matches && matches.length > 0) detectedPageCount = matches.length;
          }
        } catch (pageErr) {
          console.warn("PDF page count detection notice:", pageErr);
        }
      }

      const uploadRewardCoins = window.DPGCoinsPasses?.calculatePdfUploadCoins
        ? window.DPGCoinsPasses.calculatePdfUploadCoins(detectedPageCount)
        : 3000;

      const docData = {
        category: document.getElementById("category").value,
        discipline: document.getElementById("discipline").value,
        title: title,
        description: document.getElementById("description").value,
        tags: document.getElementById("tags").value.split(",").map(t => t.trim()).filter(t => t !== ""),
        documentId: document.getElementById("documentId").value,
        trackId: Math.floor(10000000 + Math.random() * 90000000).toString(),
        pdfUrl: finalPdfUrl,
        userId: currentUser.uid,
        userName: currentUser.displayName || (currentUser.email ? currentUser.email.split('@')[0] : 'Contributor'),
        uploaderEmail: currentUser.email || "",
        uploaderId: currentUser.uid,
        pageCount: detectedPageCount,
        submissionCoins: uploadRewardCoins,
        visibility: isPrivate ? "private" : "public",
        isPublic: !isPrivate,
        isPasswordProtected: isPrivate,
        password: isPrivate ? rawPw : "",
        passwordHash: isPrivate ? passwordHash : "",
        status: "pending", // Strict: requires Admin Approval before appearing in Home & Search
        isApproved: false,
        createdAt: serverTimestamp(),
        likes: []
      };
      await addDoc(collection(db, "documents"), docData);
      if (window.DPGAnalyticsSync && typeof window.DPGAnalyticsSync.invalidateCache === "function") {
        window.DPGAnalyticsSync.invalidateCache("home_academic_catalog_v1");
        window.DPGAnalyticsSync.invalidateCache("serp_full_catalog_v1");
        window.DPGAnalyticsSync.invalidateCache("search_engine_suggestions_v1");
      }

      // Reward DPGCoins based on PDF page count
      try {
        if (window.DPGCoinsPasses && typeof window.DPGCoinsPasses.awardReward === "function") {
          await window.DPGCoinsPasses.awardReward({
            uid: currentUser.uid,
            action: "pdf_resource_submission",
            amount: uploadRewardCoins,
            reason: `Contributed PDF Resource: "${title}" (+${uploadRewardCoins.toLocaleString()} DPGCoins for ${detectedPageCount} pages)`,
            meta: { source: "pdf_resource_submission", title, pageCount: detectedPageCount }
          });
        } else {
          await updateDoc(doc(db, "users", currentUser.uid), {
            dpgCoins: increment(uploadRewardCoins),
            coinsLastUpdated: serverTimestamp()
          });
          await addDoc(collection(db, "users", currentUser.uid, "coins_transactions"), {
            type: "credit",
            amount: uploadRewardCoins,
            reason: `Contributed PDF Resource: "${title}" (+${uploadRewardCoins.toLocaleString()} DPGCoins for ${detectedPageCount} pages)`,
            source: "pdf_resource_submission",
            timestamp: serverTimestamp()
          });
          if (window.DPGCoinsPasses) {
            const curBal = window.DPGCoinsPasses.getCoinsBalance();
            window.DPGCoinsPasses.setCoinsBalance(curBal + uploadRewardCoins);
            window.DPGCoinsPasses.syncFromCloud(currentUser.uid).catch(() => {});
          }
        }
      } catch (coinErr) {
        console.warn("Error crediting resource submission coins:", coinErr);
      }
      try {
        await addDoc(collection(db, "activity_logs"), {
          userId: currentUser.uid,
          name: currentUser.displayName || currentUser.email,
          action: "UPLOAD",
          details: `Uploaded resource: ${docData.title} (${isPrivate ? 'Private' : 'Public'}, Pending Approval)`,
          timestamp: serverTimestamp()
        });
      } catch(e) {}
      try {
        const qDocs = query(collection(db, "documents"), where("userId", "==", currentUser.uid));
        const snapDocs = await getDocs(qDocs);
        const followerSet = new Set();
        let userDocCount = 0;
        snapDocs.forEach(d => {
          const data = d.data();
          userDocCount++;
          if (data.likes && Array.isArray(data.likes)) {
            data.likes.forEach(uid => followerSet.add(uid));
          }
        });
        followerSet.delete(currentUser.uid);
        fetch(window.API_BASE_URL + "/api/upload/notify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: currentUser.email, title: title })
        }).catch(console.error);
        if (userDocCount === 1) {
          fetch(window.API_BASE_URL + "/api/email/first-contribution", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: currentUser.email, title: title })
          }).catch(console.error);
        }
        if (followerSet.size > 0) {
          const followerEmails = [];
          for (let uid of followerSet) {
             const uDoc = await getDoc(doc(db, "users", uid));
             if (uDoc.exists() && uDoc.data().email) {
               followerEmails.push(uDoc.data().email);
             }
          }
          if (followerEmails.length > 0) {
            fetch(window.API_BASE_URL + "/api/email/new-resource", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                followerEmails, 
                authorName: currentUser.displayName, 
                resourceTitle: title
              })
            }).catch(console.error);
          }
        }
      } catch(e) {
        console.error("Follower notification notice:", e);
      }
      const uploadSuccessHtml = `Resource <strong>"${title}"</strong> submitted successfully! 🎓<br><br>
      • Coins Reward: <strong style="color:#10b981;">🪙 +${uploadRewardCoins.toLocaleString()} DPGCoins Credited!</strong> (${detectedPageCount} page${detectedPageCount > 1 ? 's' : ''} document; +5,000 upon Admin approval)<br>
      • Status: <span style="color:#f59e0b;font-weight:700;">⏳ Pending Administrator Review</span><br>
      • Access Control: <strong>${isPrivate ? '🔒 Private (Password Protected)' : '🌐 Public'}</strong><br><br>
      To maintain academic quality, your document requires Administrator approval before it appears publicly in Explore, Home page, and Search Results.<br><br>
      You can review and manage your resource in the <strong>"Manage Resources"</strong> tab.`;
      if (window.customAlert) {
        await window.customAlert(uploadSuccessHtml, { title: "Resource Submitted for Approval 📄" });
      } else {
        alert(`Resource "${title}" submitted successfully!\n\nStatus: Pending Administrator Review\nAccess: ${isPrivate ? 'Private (Password Protected)' : 'Public'}\n\nYour resource will appear publicly once approved by an Administrator.`);
      }
      uploadForm.reset();
      const pwGroup = document.getElementById("resourcePasswordGroup");
      if (pwGroup) pwGroup.style.display = "none";
      loadProfile();
      loadExplore();
      loadContributorManageResources();
      const manageBtn = document.querySelector('.tab-btn[data-target="manageResourcesTab"]');
      if (manageBtn) {
        manageBtn.click();
      }
    } catch(err) {
      console.error(err);
      alert("Upload Failed: " + err.message);
    } finally {
      submitBtn.innerText = "Upload Document";
      submitBtn.disabled = false;
      isResourceUploading = false;
    }
  });
}
const contributorDeleteForm = document.getElementById("contributorDeleteForm");
if (contributorDeleteForm) {
  contributorDeleteForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const docId = document.getElementById("contributorDelDocSelect").value;
    const reasonInput = document.getElementById("contributorDelReason").value.trim();
    if (!docId) return;
    const docItem = window.myDocsCache.find(d => d.id === docId);
    if (!docItem) return;
    if (window.customConfirm) {
      const confirmDelete = await window.customConfirm(
        `Are you sure you want to delete "${docItem.title}"? This will permanently delete the resource under our <a href="legal/index.html#retention" target="_blank" style="color:var(--primary-light);text-decoration:underline;">Data Retention Policy</a>.`,
        { title: "Delete Document?", isDanger: true }
      );
      if (!confirmDelete) return;
    }
    let reason = reasonInput;
    if (reason.length > 0 && (reason.length < 50 || reason.length > 150)) {
      alert("Custom reason must be between 50 and 150 characters.");
      return;
    }
    if (!reason) {
      reason = "The author has decided to remove this document from the platform. We apologize for any inconvenience caused.";
    }
    try {
      await fetch(window.API_BASE_URL + "/api/email/contributor-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          docId: docId, 
          docTitle: docItem.title, 
          contributorName: currentUser.displayName || currentUser.email,
          reason: reason,
          likerUids: docItem.likes || []
        })
      });
      await deleteDoc(doc(db, "documents", docId));
      alert("Document successfully deleted. Admins and likers have been notified.");
      contributorDeleteForm.reset();
      loadProfile(); // Refresh list
      loadExplore();
    } catch (err) {
      console.error(err);
      alert("Failed to delete document: " + err.message);
    }
  });
}
const settingsForm = document.getElementById("settingsForm");
const settingUserTypeEl = document.getElementById("settingUserType");
if (settingUserTypeEl) {
  settingUserTypeEl.addEventListener("change", () => {
    const lbl = document.getElementById("lblSettingId");
    if (lbl) {
      lbl.innerText = (settingUserTypeEl.value === "Teacher") ? "Employee ID / Teacher ID*" : "Student ID / Roll No*";
    }
  });
}
if(settingsForm) {
  settingsForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if(!currentUser) return;
    const submitBtn = settingsForm.querySelector("button[type='submit']");
    submitBtn.innerText = "Saving...";
    submitBtn.disabled = true;
    try {
      const name = document.getElementById("settingName")?.value.trim() || currentUser.displayName || "";
      const userType = document.getElementById("settingUserType")?.value || "";
      const studentIdOrEmployeeId = document.getElementById("settingStudentId")?.value.trim() || "";
      const contactNumber = document.getElementById("settingContact")?.value.trim() || "";
      if (!userType) {
        alert("Please select your User Type (Student or Teacher).");
        submitBtn.innerText = "Save Changes";
        submitBtn.disabled = false;
        return;
      }
      if (!studentIdOrEmployeeId) {
        alert("Please enter your Student ID or Employee ID.");
        submitBtn.innerText = "Save Changes";
        submitBtn.disabled = false;
        return;
      }
      const bio = document.getElementById("settingBio").value;
      const linkedin = document.getElementById("settingLinkedin").value.trim();
      const github = document.getElementById("settingGithub").value.trim();
      const theme = document.getElementById("settingTheme").value;
      const photoFile = document.getElementById("settingPhoto").files[0];
      const bannerInput = document.getElementById("settingBanner");
      const bannerFile = bannerInput ? bannerInput.files[0] : null;
      applyTheme(theme);
      let profileUrl = null;
      if (photoFile) {
        const formData = new FormData();
        formData.append("pdfFile", photoFile); // API expects pdfFile key
        const res = await fetch(window.API_BASE_URL + "/api/upload?type=profile", {
          method: "POST",
          body: formData
        });
        if(res.ok) {
          const data = await res.json();
          profileUrl = data.pdfUrl;
        } else {
          alert("Profile photo upload failed.");
        }
      }
      let bannerUrl = null;
      if (bannerFile) {
        const formData = new FormData();
        formData.append("pdfFile", bannerFile);
        const res = await fetch(window.API_BASE_URL + "/api/upload?type=profile", {
          method: "POST",
          body: formData
        });
        if (res.ok) {
          const data = await res.json();
          bannerUrl = data.pdfUrl;
        } else {
          alert("Header banner photo upload failed.");
        }
      }
      const updateData = { 
        bio, 
        linkedin, 
        github, 
        theme, 
        name, 
        userType, 
        studentIdOrEmployeeId, 
        contactNumber 
      };
      if (profileUrl) {
        updateData.profilePic = profileUrl;
      }
      if (bannerUrl) {
        updateData.bannerPic = bannerUrl;
      }
      const twoFactorCheckbox = document.getElementById("settingTwoFactorEnabled");
      const twoFactorEnabled = twoFactorCheckbox ? twoFactorCheckbox.checked : true;
      updateData.twoFactorEnabled = twoFactorEnabled;
      const anh2faCheckbox = document.getElementById("settingAnh2faEnabled");
      updateData.anh2faEnabled = anh2faCheckbox ? anh2faCheckbox.checked : true;
      const newPassword = document.getElementById("settingNewPassword")?.value || "";
      const confirmPassword = document.getElementById("settingConfirmPassword")?.value || "";
      if (newPassword) {
        if (newPassword.length < 6) {
          alert("New password must be at least 6 characters.");
          submitBtn.innerText = "Save Changes";
          submitBtn.disabled = false;
          return;
        }
        if (newPassword !== confirmPassword) {
          alert("New password and confirm password do not match.");
          submitBtn.innerText = "Save Changes";
          submitBtn.disabled = false;
          return;
        }
        const msgUint8 = new TextEncoder().encode(newPassword);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        updateData.passwordHash = hashHex;
        try {
          await updatePassword(currentUser, newPassword);
          console.log("Firebase Auth password successfully updated/set.");
        } catch(pwErr) {
          console.warn("Direct updatePassword error (may require re-authentication):", pwErr);
        }
        const np = document.getElementById("settingNewPassword");
        const cp = document.getElementById("settingConfirmPassword");
        if (np) np.value = "";
        if (cp) cp.value = "";
      }
      const isFirstUpdate = !localStorage.getItem("firstSettingUpdateDone");
      await setDoc(doc(db, "users", currentUser.uid), updateData, { merge: true });
      window.dpgProfileIncomplete = false;
      const verifiedBanner = document.getElementById("profileVerifiedBanner");
      if (verifiedBanner) verifiedBanner.remove();
      if (isFirstUpdate) {
        localStorage.setItem("firstSettingUpdateDone", "true");
        if (window.customConfirm) {
          window.customConfirm(
            `🎉 Contributor Profile Completed! All dashboard tabs and publishing features are now unlocked.<br><a href="legal/index.html#privacy" target="_blank" style="color:var(--primary-light);text-decoration:underline;">Learn More</a>`,
            false
          );
        } else {
          alert("🎉 Contributor Profile Completed! All dashboard tabs and publishing features are now unlocked.");
        }
      } else {
        alert("Settings saved! All dashboard features are active.");
      }
      loadProfile();
    } catch(err) {
      console.error(err);
      alert("Failed to save settings.");
    } finally {
      submitBtn.innerText = "Save Changes";
      submitBtn.disabled = false;
    }
  });
}
const deleteAccountBtn = document.getElementById("deleteAccountBtn");
if (deleteAccountBtn) {
  deleteAccountBtn.addEventListener("click", async () => {
    if (!currentUser) return;
    const confirm1 = await window.customConfirm("Are you absolutely sure you want to delete your account? This will permanently delete your profile and ALL your uploaded documents from DPGNotes. This action CANNOT be undone.", { title: "Delete Account?", isDanger: true });
    if (!confirm1) return;
    const confirm2 = await window.customConfirm("Click confirm to permanently delete your account and all files. This is your final warning.", { title: "Final Warning", isDanger: true, confirmText: "Delete Permanently" });
    if (!confirm2) {
      alert("Account deletion cancelled.");
      return;
    }
    deleteAccountBtn.innerText = "Deleting Account...";
    deleteAccountBtn.disabled = true;
    try {
      const idToken = await currentUser.getIdToken(true);
      const res = await fetch(window.API_BASE_URL + "/api/contributor/delete-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken })
      });
      const data = await res.json();
      if (res.ok) {
        alert("Your account and all associated documents have been successfully deleted. Thank you for your contributions.");
        await signOut(auth);
        window.location.href = "index.html";
      } else {
        throw new Error(data.error || "Server deletion failed");
      }
    } catch (err) {
      console.error("Self deletion failed:", err);
      alert("Failed to delete account. You may need to log out and log back in to refresh your credentials before trying again.");
      deleteAccountBtn.innerText = "Delete My Account";
      deleteAccountBtn.disabled = false;
    }
  });
}
function attachEngagementListeners() {
  document.querySelectorAll(".like-action").forEach(btn => {
    if (btn.dataset.likeBound === "true") return;
    btn.dataset.likeBound = "true";
    btn.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const activeUser = currentUser || (auth && auth.currentUser) || (localStorage.getItem("dpgActiveUserUid") ? {
        uid: localStorage.getItem("dpgActiveUserUid"),
        displayName: localStorage.getItem("dpgActiveUserName") || "Verified Contributor",
        email: localStorage.getItem("dpgActiveUserEmail") || ""
      } : null);
      if (!activeUser || !activeUser.uid) {
        if (typeof window.customAlert === 'function') {
          await window.customAlert("Please sign in with your account to like and appreciate this resource.", { title: "Sign In Required" });
        } else {
          alert("Please sign in with your account to like and appreciate this resource.");
        }
        return;
      }
      const docId = btn.dataset.id;
      const isSol = btn.dataset.isSol === "true";
      const docPath = btn.dataset.path;
      const ownerUid = btn.dataset.owner;
      const title = btn.dataset.title || "Academic Resource";
      const originalHtml = btn.innerHTML;
      btn.innerText = "⏳...";
      let userHasLiked = false;
      let newLikesCount = 0;
      let newlyUseful = false;
      let shareCount = 0;
      try {
        let docRef;
        if (docPath && docPath.includes("/")) {
          const parts = docPath.split("/").filter(Boolean);
          docRef = doc(db, ...parts);
        } else if (isSol) {
          const coll = btn.dataset.coll || "assignment_solutions";
          docRef = doc(db, coll, ownerUid, "solutions", docId);
        } else {
          docRef = doc(db, "documents", docId);
        }
        await runTransaction(db, async (t) => {
          const docSnap = await t.get(docRef);
          if (!docSnap.exists()) throw "Resource document not found!";
          const dData = docSnap.data();
          let likedByArr = Array.isArray(dData.likedBy) ? [...dData.likedBy] : (Array.isArray(dData.likes) ? [...dData.likes] : []);
          let currentLikesCount = typeof dData.likes === "number" ? dData.likes : likedByArr.length;
          shareCount = dData.shareCount || dData.shares || 0;
          const usefulResourceEmailed = dData.usefulResourceEmailed || false;
          if (likedByArr.includes(activeUser.uid)) {
            likedByArr = likedByArr.filter(id => id !== activeUser.uid);
            currentLikesCount = Math.max(0, currentLikesCount - 1);
            userHasLiked = false;
          } else {
            likedByArr.push(activeUser.uid);
            currentLikesCount = currentLikesCount + 1;
            userHasLiked = true;
          }
          const updates = {};
          if (isSol || typeof dData.likes === "number") {
            updates.likes = currentLikesCount;
            updates.likedBy = likedByArr;
          } else {
            updates.likes = likedByArr;
            updates.likedBy = likedByArr;
          }
          if (userHasLiked && (currentLikesCount >= 15 || shareCount >= 5) && !usefulResourceEmailed) {
            updates.usefulResourceEmailed = true;
            newlyUseful = true;
          }
          t.update(docRef, updates);
          newLikesCount = currentLikesCount;
        });
        btn.innerHTML = `${userHasLiked ? '❤️ Liked' : '🤍 Like'} (${newLikesCount})`;
        btn.classList.toggle('liked', userHasLiked);
        if (userHasLiked && ownerUid) {
          try {
            const ownerDoc = await getDoc(doc(db, "users", ownerUid));
            if (ownerDoc.exists() && ownerDoc.data().email) {
              const ownerEmail = ownerDoc.data().email;
              const ownerName = ownerDoc.data().name;
              fetch((window.API_BASE_URL || 'https://dpgnotes.onrender.com') + "/api/email/like-notification", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: ownerEmail, resourceTitle: title, likerName: activeUser.displayName || "Someone" })
              }).catch(e => console.error("Email API failed:", e));
              addDoc(collection(db, "notifications"), {
                email: ownerEmail,
                type: "like",
                title: "New Like! ❤️",
                message: `${activeUser.displayName || "Someone"} liked your resource "${title}"`,
                createdAt: serverTimestamp()
              }).catch(e => console.error(e));
            }
          } catch (notifErr) {
            console.warn("Notification error:", notifErr);
          }
        }
        if (typeof loadProfile === 'function') loadProfile();
      } catch (err) {
        console.error("Like error:", err);
        btn.innerHTML = originalHtml;
        if (window.customAlert) {
          await window.customAlert("Failed to update like status: " + (err.message || err), { title: "Error" });
        } else {
          alert("Failed to update like status: " + (err.message || err));
        }
      }
    });
  });
}
  window.handleDashboardShare = async function(event, docId, title, category, discipline, uploader, pdfUrl, description, tags, resourceType = 'document') {
    const btn = event.currentTarget;
    const originalText = btn.innerText;
    btn.innerText = "⏳ Generating...";
    try {
      const isQuiz = resourceType === 'quiz';
    const isSol = resourceType === 'practical_solution' || resourceType === 'assignment_solution' || resourceType === 'solution';
    const prefix = isQuiz ? 'qz_' : (isSol ? 'sol_' : 'sh_');
    const token = prefix + Math.random().toString(36).substring(2, 9);
    const uploaderUid = (currentUser && currentUser.uid) || localStorage.getItem('dpgActiveUserUid') || '';
    const shareData = {
      token: token,
      type: isQuiz ? 'quiz' : (isSol ? 'solution' : 'document'),
      subType: isQuiz ? 'quiz' : (resourceType === 'practical_solution' ? 'practical' : (resourceType === 'assignment_solution' ? 'assignment' : 'notes')),
      docId: docId,
      solutionId: isSol ? docId : '',
      quizId: isQuiz ? docId : '',
      targetId: docId,
      title: title || 'Academic Resource',
      category: category || (isQuiz ? 'Examination Quiz' : (isSol ? 'Academic Solution' : 'Academic Notes')),
      discipline: discipline || 'Computer Science',
      uploader: uploader || 'Verified Contributor',
      uploaderUid: uploaderUid,
      pdfUrl: pdfUrl || '',
      clicks: 0,
      createdAt: new Date().toISOString()
    };
    try {
      if (db && doc && setDoc) {
        await setDoc(doc(db, "share_links", token), shareData, { merge: true });
      }
    } catch (fsErr) {
      console.warn("Direct Firestore share_links write warning:", fsErr);
    }
    let shareUrl = `${window.location.origin}/dashboard.html?share=${token}`;
    try {
      const res = await fetch(window.API_BASE_URL + "/api/share/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          ...shareData,
          originalUrl: window.location.origin + "/dashboard.html?share=",
          token: token
        })
      });
      const data = await res.json();
      if (res.ok && data.shareUrl) {
        shareUrl = data.shareUrl;
      }
    } catch(_) {}
      let shared = false;
      if (navigator.share) {
        try {
          await navigator.share({
            title: `Check out ${title} on DPGNotes`,
            url: shareUrl
          });
          shared = true;
        } catch(err) { 
          console.error("Share failed", err); 
          if (err.name === 'AbortError') {
            shared = true;
          }
        }
      } 
      if (!shared) {
        await navigator.clipboard.writeText(shareUrl);
        alert("Smart Link copied to clipboard!");
        shared = true;
      }
      btn.innerText = "✅ Shared";
      if (shared && currentUser) {
        try {
          await runTransaction(db, async (t) => {
            const userRef = doc(db, "users", currentUser.uid);
            const userSnap = await t.get(userRef);
            let currentShares = 0;
            if (userSnap.exists()) {
              currentShares = userSnap.data().shares || 0;
            }
            currentShares++;
            t.set(userRef, { shares: currentShares }, { merge: true });
            if (currentShares === 10) {
              fetch(window.API_BASE_URL + "/api/email/ten-shares-generation", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: currentUser.email, name: currentUser.displayName })
              }).catch(e => console.error(e));
              addDoc(collection(db, "notifications"), {
                email: currentUser.email,
                type: "milestone",
                title: "📣 Word Spreader!",
                message: "You've generated 10 share links! Thank you for sharing.",
                createdAt: serverTimestamp()
              }).catch(e => console.error(e));
            }
            if (currentShares === 15) {
              fetch(window.API_BASE_URL + "/api/email/fifteen-shares", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: currentUser.email, name: currentUser.displayName })
              }).catch(e => console.error(e));
              addDoc(collection(db, "notifications"), {
                email: currentUser.email,
                type: "milestone",
                title: "🎉 Super Sharer!",
                message: "You've shared 15 resources! Thanks for spreading the word.",
                createdAt: serverTimestamp()
              }).catch(e => console.error(e));
            }
          });
        } catch (err) {
          console.error("Share tracking failed", err);
        }
      }
      if (shared) {
        (async () => {
          try {
            const docSnap = await getDoc(doc(db, "documents", docId));
            if (docSnap.exists()) {
              const dData = docSnap.data();
              const lCount = dData.likes ? dData.likes.length : 0;
              const sCount = dData.shareCount || 0;
              const usefulEmailed = dData.usefulResourceEmailed || false;
              if ((lCount >= 15 || sCount >= 5) && !usefulEmailed) {
                await updateDoc(doc(db, "documents", docId), { usefulResourceEmailed: true });
                const ownerDoc = await getDoc(doc(db, "users", dData.userId));
                if (ownerDoc.exists() && ownerDoc.data().email) {
                  fetch(window.API_BASE_URL + "/api/email/useful-resource-honour", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ 
                      email: ownerDoc.data().email, 
                      name: ownerDoc.data().name, 
                      resourceTitle: dData.title, 
                      likesCount: lCount, 
                      sharesCount: sCount 
                    })
                  }).catch(e => console.error(e));
                  addDoc(collection(db, "notifications"), {
                    email: ownerDoc.data().email,
                    type: "milestone",
                    title: "🌟 Highly Useful Resource!",
                    message: `Your resource "${dData.title}" has been declared highly useful by the community!`,
                    createdAt: serverTimestamp()
                  }).catch(e => console.error(e));
                }
              }
            }
          } catch(e) { console.error("Useful resource check on share failed", e); }
        })();
      }
    } catch (e) {
      alert("Failed to share resource: " + e.message);
      btn.innerText = originalText;
    }
    setTimeout(() => btn.innerText = originalText, 3000);
  };
const exploreSearchInput = document.getElementById('exploreSearch');
if (exploreSearchInput) {
  exploreSearchInput.addEventListener('input', () => {
    loadExplore();
  });
}
const exploreSortSelect = document.getElementById('exploreSort');
if (exploreSortSelect) {
  exploreSortSelect.addEventListener('change', () => {
    loadExplore();
  });
}
let contributorDocsCache = {};
async function loadContributorManageResources() {
  const tbody = document.getElementById("manageResourcesTableBody");
  if (!tbody || !currentUser) return;
  tbody.innerHTML = `<tr><td colspan="4" style="padding:1rem; text-align:center; color:var(--text-muted);"><i class="ri-loader-4-line spin-icon"></i> Loading resources...</td></tr>`;
  try {
    const docsMap = new Map();
    const tryFetch = async (field, val) => {
      if (!val) return;
      try {
        const q = query(collection(db, "documents"), where(field, "==", val));
        const s = await getDocs(q);
        s.forEach(d => docsMap.set(d.id, { id: d.id, ...d.data() }));
      } catch(e) {}
    };
    if (currentUser.email) {
      await tryFetch("uploaderEmail", currentUser.email);
      if (currentUser.email.toLowerCase() !== currentUser.email) {
        await tryFetch("uploaderEmail", currentUser.email.toLowerCase());
      }
    }
    if (currentUser.uid) {
      await tryFetch("uploaderId", currentUser.uid);
      await tryFetch("userId", currentUser.uid);
      await tryFetch("uploaderUid", currentUser.uid);
    }
    const docs = Array.from(docsMap.values());
    if (docs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" style="padding:1.5rem; text-align:center; color:var(--text-muted);">No uploaded resources found. Upload notes using the Upload tab!</td></tr>`;
      return;
    }
    tbody.innerHTML = "";
    contributorDocsCache = {};
    docs.forEach((docData, idx) => {
      contributorDocsCache[docData.id] = docData;
      const isApproved = docData.status === "approved" || docData.isApproved === true;
      const isPrivate = docData.visibility === "private" || docData.isPasswordProtected === true || docData.isPublic === false;
      const statusBadge = isApproved
        ? `<span style="background:rgba(34,197,94,0.18); color:#4ade80; border:1px solid rgba(34,197,94,0.35); padding:2px 8px; border-radius:12px; font-size:0.7rem; font-weight:700; display:inline-flex; align-items:center; gap:3px;"><i class="ri-checkbox-circle-line"></i> Approved</span>`
        : `<span style="background:rgba(245,158,11,0.18); color:#fbbf24; border:1px solid rgba(245,158,11,0.35); padding:2px 8px; border-radius:12px; font-size:0.7rem; font-weight:700; display:inline-flex; align-items:center; gap:3px;"><i class="ri-time-line"></i> Pending Approval</span>`;
      const visibilityBadge = isPrivate
        ? `<span style="background:rgba(239,68,68,0.18); color:#f87171; border:1px solid rgba(239,68,68,0.35); padding:2px 8px; border-radius:12px; font-size:0.7rem; font-weight:700; display:inline-flex; align-items:center; gap:3px;"><i class="ri-lock-2-line"></i> Private (Password)</span>`
        : `<span style="background:rgba(59,130,246,0.18); color:#60a5fa; border:1px solid rgba(59,130,246,0.35); padding:2px 8px; border-radius:12px; font-size:0.7rem; font-weight:700; display:inline-flex; align-items:center; gap:3px;"><i class="ri-global-line"></i> Public</span>`;
      const tr = document.createElement("tr");
      tr.className = "manage-res-row";
      tr.style.cssText = "border-bottom:1px solid var(--border); transition:background 0.2s;";
      tr.innerHTML = `
        <td style="padding:0.75rem 1rem; font-weight:600; color:var(--primary-light);" data-label="SR No.">${idx + 1}</td>
        <td class="title-col" style="padding:0.75rem 1rem;" data-label="Title">
          <div style="font-weight:600; color:white; margin-bottom:4px;">${escapeHtml(docData.title || 'Untitled')}</div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-bottom:4px;">
            ${statusBadge}
            ${visibilityBadge}
          </div>
          <div style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(docData.category || 'General')} • ID: ${docData.id}</div>
        </td>
        <td style="padding:0.75rem 1rem; color:var(--text-muted);" data-label="Discipline">${escapeHtml(docData.discipline || 'General')}</td>
        <td style="padding:0.75rem 1rem; text-align:center;" data-label="Action Panel">
          <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap;">
            <button onclick="openEditResourceModal('${docData.id}')" style="background:rgba(99,102,241,0.2); border:1px solid rgba(99,102,241,0.4); color:#a5b4fc; padding:5px 12px; border-radius:6px; font-size:0.78rem; cursor:pointer; font-weight:600; display:inline-flex; align-items:center; gap:4px;"><i class="ri-edit-line"></i> Edit</button>
            <a href="dpgnotes-pdf-viewer.html?resourceID=${docData.id}" target="_blank" style="background:rgba(16,185,129,0.2); border:1px solid rgba(16,185,129,0.4); color:#34d399; padding:5px 12px; border-radius:6px; font-size:0.78rem; text-decoration:none; font-weight:600; display:inline-flex; align-items:center; gap:4px;"><i class="ri-eye-line"></i> View</a>
            <a href="train_model.html?id=${docData.id}" style="background:rgba(139,92,246,0.2); border:1px solid rgba(139,92,246,0.4); color:#c4b5fd; padding:5px 12px; border-radius:6px; font-size:0.78rem; text-decoration:none; font-weight:600; display:inline-flex; align-items:center; gap:4px;"><i class="ri-cpu-line"></i> Train Model</a>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error("Failed loading contributor resources:", err);
    tbody.innerHTML = `<tr><td colspan="4" style="padding:1rem; text-align:center; color:#ef4444;">Failed to load resources: ${err.message}</td></tr>`;
  }
}
window.loadContributorManageResources = loadContributorManageResources;
window.openEditResourceModal = function(docId) {
  const data = contributorDocsCache[docId];
  if (!data) return;
  document.getElementById("modalResDocId").value = docId;
  document.getElementById("modalCategory").value = data.category || "T&N";
  document.getElementById("modalDiscipline").value = data.discipline || "";
  document.getElementById("modalTitle").value = data.title || "";
  document.getElementById("modalDescription").value = data.description || "";
  document.getElementById("modalTags").value = Array.isArray(data.tags) ? data.tags.join(', ') : (data.tags || "");
  document.getElementById("modalPdfUrl").value = data.pdfUrl || "";
  const isPrivate = data.visibility === "private" || data.isPasswordProtected === true || data.isPublic === false;
  const visSel = document.getElementById("modalVisibility");
  const visBadge = document.getElementById("modalVisBadge");
  const pwdGrp = document.getElementById("modalPasswordGroup");
  const pwdInput = document.getElementById("modalResourcePassword");
  if (visSel) visSel.value = isPrivate ? "private" : "public";
  if (visBadge) {
    visBadge.textContent = isPrivate ? "Private" : "Public";
    visBadge.style.background = isPrivate ? "rgba(239,68,68,0.15)" : "rgba(16,185,129,0.15)";
    visBadge.style.color = isPrivate ? "#f87171" : "#34d399";
    visBadge.style.borderColor = isPrivate ? "rgba(239,68,68,0.3)" : "rgba(16,185,129,0.3)";
  }
  if (pwdGrp) pwdGrp.style.display = isPrivate ? "block" : "none";
  if (pwdInput) pwdInput.value = data.password || "";
  const modal = document.getElementById("editResourceModal");
  if (modal) modal.style.display = "flex";
  const fileInput = document.getElementById("modalPdfFileInput");
  if (fileInput) fileInput.value = "";
  const fileText = document.getElementById("modalFileNameText");
  if (fileText) fileText.textContent = "No new file selected";
  const progressDiv = document.getElementById("modalUploadProgressContainer");
  if (progressDiv) progressDiv.style.display = "none";
};
window.closeEditResourceModal = function() {
  const modal = document.getElementById("editResourceModal");
  if (modal) modal.style.display = "none";
};
window.handleModalPdfFileSelect = async function(e) {
  const file = e.target.files[0];
  const textSpan = document.getElementById("modalFileNameText");
  const progressContainer = document.getElementById("modalUploadProgressContainer");
  const statusText = document.getElementById("modalUploadStatusText");
  const percentText = document.getElementById("modalUploadPercentText");
  const progressBar = document.getElementById("modalUploadProgressBar");
  const pdfUrlInput = document.getElementById("modalPdfUrl");
  const saveBtn = document.getElementById("saveResourceModalBtn");
  if (!file) {
    if (textSpan) textSpan.textContent = "No new file selected";
    return;
  }
  if (textSpan) textSpan.textContent = file.name + ` (${(file.size / (1024*1024)).toFixed(1)}MB)`;
  if (file.size > 262144000) {
    alert("File size exceeds 250MB limit. Please enter a direct URL link.");
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    alert("File exceeds 10MB Cloudinary raw limit. Triggering ILovePDF compression...");
    const compModal = document.getElementById("compressionModal");
    if (compModal) compModal.style.display = "flex";
    return;
  }
  if (progressContainer) progressContainer.style.display = "block";
  if (saveBtn) saveBtn.disabled = true;
  try {
    const formData = new FormData();
    formData.append("pdfFile", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", window.API_BASE_URL + "/api/upload");
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) {
        const pct = Math.round((event.loaded / event.total) * 100);
        if (progressBar) progressBar.style.width = pct + "%";
        if (percentText) percentText.textContent = pct + "%";
        if (statusText) statusText.textContent = `Uploading fresh PDF to Cloudinary... (${(event.loaded / (1024*1024)).toFixed(1)}MB / ${(event.total / (1024*1024)).toFixed(1)}MB)`;
      }
    });
    xhr.onload = function() {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const resp = JSON.parse(xhr.responseText);
          if (resp.pdfUrl) {
            pdfUrlInput.value = resp.pdfUrl;
            if (statusText) statusText.textContent = "✅ Fresh PDF uploaded successfully to Cloudinary!";
            if (progressBar) progressBar.style.width = "100%";
            if (percentText) percentText.textContent = "100%";
          } else {
            throw new Error(resp.error || "No Cloudinary URL returned");
          }
        } catch(err) {
          alert("Cloudinary upload parse error: " + err.message);
        }
      } else {
        alert("Upload failed with status " + xhr.status);
      }
      if (saveBtn) saveBtn.disabled = false;
    };
    xhr.onerror = function() {
      alert("Network error during Cloudinary PDF upload.");
      if (saveBtn) saveBtn.disabled = false;
    };
    xhr.send(formData);
  } catch(err) {
    alert("Upload error: " + err.message);
    if (saveBtn) saveBtn.disabled = false;
  }
};
window.handleEditResourceSubmit = async function(e) {
  e.preventDefault();
  const docId = document.getElementById("modalResDocId").value;
  if (!docId) return;
  const category = document.getElementById("modalCategory").value;
  const discipline = document.getElementById("modalDiscipline").value.trim();
  const title = document.getElementById("modalTitle").value.trim();
  const description = document.getElementById("modalDescription").value.trim();
  const tagsStr = document.getElementById("modalTags").value.trim();
  const pdfUrl = document.getElementById("modalPdfUrl").value.trim();
  const visibilityVal = document.getElementById("modalVisibility")?.value || "public";
  const isPrivate = visibilityVal === "private";
  const tags = tagsStr.split(',').map(t => t.trim()).filter(Boolean);
  const saveBtn = document.getElementById("saveResourceModalBtn");
  saveBtn.disabled = true;
  saveBtn.innerText = "Saving...";
  let rawPw = "";
  let passwordHash = "";
  if (isPrivate) {
    rawPw = document.getElementById("modalResourcePassword")?.value.trim() || "";
    if (!rawPw || rawPw.length < 4) {
      saveBtn.disabled = false;
      saveBtn.innerText = "Save Changes";
      if (window.customAlert) {
        await window.customAlert("Private resources require an access password of at least 4 characters.", { title: "Password Required", isDanger: true });
      } else {
        alert("Private resources require an access password of at least 4 characters.");
      }
      return;
    }
    const msgBuffer = new TextEncoder().encode(rawPw);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    passwordHash = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  try {
    const docRef = doc(db, "documents", docId);
    const updatePayload = {
      category,
      discipline,
      title,
      description,
      tags,
      pdfUrl,
      visibility: isPrivate ? "private" : "public",
      isPublic: !isPrivate,
      isPasswordProtected: isPrivate,
      password: isPrivate ? rawPw : "",
      passwordHash: isPrivate ? passwordHash : "",
      updatedAt: serverTimestamp()
    };
    await updateDoc(docRef, updatePayload);
    if (contributorDocsCache[docId]) {
      Object.assign(contributorDocsCache[docId], updatePayload);
    }
    try {
      await addDoc(collection(db, "activity_logs"), {
        userId: currentUser.uid,
        name: currentUser.displayName || currentUser.email,
        action: isPrivate ? "RESOURCE_MADE_PRIVATE" : "RESOURCE_MADE_PUBLIC",
        details: `Updated resource: ${title} (${isPrivate ? 'Protected with Password' : 'Public / Unlocked'})`,
        timestamp: serverTimestamp()
      });
    } catch(e) {}
    if (window.customAlert) {
      await window.customAlert(`Resource updated successfully! (${isPrivate ? 'Private / Password Protected' : 'Set to Public'})`, { title: "Success" });
    } else {
      alert(`Resource updated successfully! (${isPrivate ? 'Private / Password Protected' : 'Set to Public'})`);
    }
    closeEditResourceModal();
    loadContributorManageResources();
    loadPasswordVaultData(true);
  } catch(err) {
    console.error("Error updating resource:", err);
    if (window.customAlert) {
      await window.customAlert("Failed to update resource: " + err.message, { title: "Error", isDanger: true });
    } else {
      alert("Failed to update resource: " + err.message);
    }
  } finally {
    saveBtn.disabled = false;
    saveBtn.innerText = "Save Changes";
  }
};
let vaultItemsCache = [];
async function encryptSolutionData(dataObj, password) {
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  let binarySalt = '';
  for (let i = 0; i < salt.byteLength; i++) binarySalt += String.fromCharCode(salt[i]);
  const saltBase64 = btoa(binarySalt);
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), { name: 'PBKDF2' }, false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = enc.encode(JSON.stringify(dataObj));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  const combined = new Uint8Array(iv.length + ciphertext.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(ciphertext), iv.length);
  let binary = '';
  for (let i = 0; i < combined.byteLength; i++) binary += String.fromCharCode(combined[i]);
  const encryptedData = btoa(binary);
  const passHashBuffer = await crypto.subtle.digest('SHA-256', enc.encode(password + saltBase64));
  const passHash = Array.from(new Uint8Array(passHashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
  return { encryptedData, salt: saltBase64, passHash };
}
async function decryptSolutionData(encryptedBase64, saltBase64, password) {
  const rawCipher = atob(encryptedBase64);
  const cipherBytes = new Uint8Array(rawCipher.length);
  for (let i = 0; i < rawCipher.length; i++) cipherBytes[i] = rawCipher.charCodeAt(i);
  const iv = cipherBytes.slice(0, 12);
  const dataBytes = cipherBytes.slice(12);
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), { name: 'PBKDF2' }, false, ['deriveKey']);
  const salt = new Uint8Array(atob(saltBase64).split('').map(c => c.charCodeAt(0)));
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, dataBytes);
  return JSON.parse(new TextDecoder().decode(decrypted));
}
async function loadPasswordVaultData(forceReload = false) {
  const tbody = document.getElementById("vaultTableBody");
  if (!tbody) return;
  if (!currentUser) {
    tbody.innerHTML = `<tr><td colspan="5" style="padding:2rem; text-align:center; color:var(--text-muted);">Please authenticate to access your Password Vault.</td></tr>`;
    return;
  }
  tbody.innerHTML = `<tr><td colspan="5" style="padding:2rem; text-align:center; color:var(--text-muted);"><i class="ri-loader-4-line spin-icon"></i> Loading Password Vault...</td></tr>`;
  try {
    const items = [];
    const uid = currentUser.uid;
    const email = currentUser.email;
    try {
      const userDocsMap = new Map();
      const tryFetchDocs = async (field, val) => {
        if (!val) return;
        try {
          const q = query(collection(db, "documents"), where(field, "==", val));
          const s = await getDocs(q);
          s.forEach(d => userDocsMap.set(d.id, d.data()));
        } catch(e) {}
      };
      if (email) {
        await tryFetchDocs("uploaderEmail", email);
        if (email.toLowerCase() !== email) {
          await tryFetchDocs("uploaderEmail", email.toLowerCase());
        }
      }
      if (uid) {
        await tryFetchDocs("uploaderId", uid);
        await tryFetchDocs("userId", uid);
        await tryFetchDocs("uploaderUid", uid);
      }
      userDocsMap.forEach((data, docId) => {
        const isPrivate = data.visibility === "private" || data.isPasswordProtected === true || data.isPublic === false;
        if (isPrivate) {
          items.push({
            id: docId,
            type: "document",
            category: data.category || "Document",
            title: data.title || "Untitled Resource",
            discipline: data.discipline || "General",
            password: data.password || data.accessPassword || "",
            passwordHash: data.passwordHash || "",
            createdAt: data.createdAt,
            raw: data
          });
        }
      });
    } catch (docErr) {
      console.warn("Vault documents fetch error:", docErr);
    }
    try {
      const qAssign = collection(db, "assignment_solutions", uid, "solutions");
      const snapAssign = await getDocs(qAssign);
      snapAssign.forEach(d => {
        const data = d.data();
        if (data.isEncrypted) {
          const localPass = localStorage.getItem('dpg_sol_pass_' + d.id) || '';
          const plainPass = data.password || data.accessPassword || data.pass || localPass || '';
          items.push({
            id: d.id,
            type: "assignment",
            category: "Assignment Solution",
            title: (data.subjectName || "Assignment Solution") + (data.subjectCode ? ` (${data.subjectCode})` : ''),
            discipline: data.course || data.courseSec || "Academic",
            password: plainPass,
            passwordHash: data.passHash || "",
            salt: data.salt || "",
            encryptedData: data.encryptedData || "",
            createdAt: data.createdAt,
            raw: data
          });
        }
      });
    } catch (assignErr) {
      console.warn("Vault assignment solutions fetch warning:", assignErr);
    }
    try {
      const qPract = collection(db, "practical_solutions", uid, "solutions");
      const snapPract = await getDocs(qPract);
      snapPract.forEach(d => {
        const data = d.data();
        if (data.isEncrypted) {
          const localPass = localStorage.getItem('dpg_sol_pass_' + d.id) || '';
          const plainPass = data.password || data.accessPassword || data.pass || localPass || '';
          items.push({
            id: d.id,
            type: "practical",
            category: "Practical Solution",
            title: (data.subjectName || "Practical Solution") + (data.subjectCode ? ` (${data.subjectCode})` : ''),
            discipline: data.course || data.courseSec || "Academic",
            password: plainPass,
            passwordHash: data.passHash || "",
            salt: data.salt || "",
            encryptedData: data.encryptedData || "",
            createdAt: data.createdAt,
            raw: data
          });
        }
      });
    } catch (practErr) {
      console.warn("Vault practical solutions fetch warning:", practErr);
    }
    vaultItemsCache = items;
    updateVaultMetrics(items);
    renderPasswordVaultTable(items);
  } catch (err) {
    console.error("loadPasswordVaultData error:", err);
    tbody.innerHTML = `<tr><td colspan="5" style="padding:2rem; text-align:center; color:#ef4444;">Failed to load Password Vault: ${err.message}</td></tr>`;
  }
}
window.loadPasswordVaultData = loadPasswordVaultData;
function updateVaultMetrics(items) {
  const total = items.length;
  const docs = items.filter(i => i.type === "document").length;
  const assign = items.filter(i => i.type === "assignment").length;
  const pract = items.filter(i => i.type === "practical").length;
  const totalEl = document.getElementById("vaultTotalCount");
  const docsEl = document.getElementById("vaultDocsCount");
  const assignEl = document.getElementById("vaultAssignCount");
  const practEl = document.getElementById("vaultPractCount");
  const badgeEl = document.getElementById("vaultSidebarBadge");
  if (totalEl) totalEl.textContent = total;
  if (docsEl) docsEl.textContent = docs;
  if (assignEl) assignEl.textContent = assign;
  if (practEl) practEl.textContent = pract;
  if (badgeEl) {
    badgeEl.textContent = total;
    badgeEl.style.display = total > 0 ? "inline-block" : "none";
  }
}
function renderPasswordVaultTable(items) {
  const tbody = document.getElementById("vaultTableBody");
  if (!tbody) return;
  if (!items || items.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="manage-res-empty-cell" style="padding:3rem 1.5rem; text-align:center; color:var(--text-muted); white-space:normal !important; word-break:break-word !important; overflow-wrap:break-word !important;">
          <div style="width:60px; height:60px; border-radius:50%; background:rgba(99,102,241,0.1); border:1px solid rgba(99,102,241,0.25); display:flex; align-items:center; justify-content:center; margin:0 auto 1rem; color:var(--primary-light); font-size:1.8rem;">
            <i class="ri-shield-keyhole-line"></i>
          </div>
          <h3 style="color:white; font-size:1.15rem; margin:0 0 0.4rem 0; white-space:normal !important;">No Password-Protected Assets</h3>
          <p style="margin:0 auto; font-size:0.88rem; max-width:440px; line-height:1.5; white-space:normal !important; word-wrap:break-word !important; word-break:break-word !important;">All your academic resources and solutions are currently public or you haven't uploaded private assets yet. When you set a resource to Private or encrypt a solution, it will appear here.</p>
        </td>
      </tr>
    `;
    return;
  }
  tbody.innerHTML = "";
  items.forEach((item, idx) => {
    let typeBadge = "";
    if (item.type === "document") {
      typeBadge = `<span style="background:rgba(56,189,248,0.15); color:#38bdf8; border:1px solid rgba(56,189,248,0.35); padding:2px 8px; border-radius:10px; font-size:0.72rem; font-weight:700; display:inline-flex; align-items:center; gap:4px;"><i class="ri-file-text-line"></i> Private Document</span>`;
    } else if (item.type === "assignment") {
      typeBadge = `<span style="background:rgba(167,139,250,0.15); color:#c4b5fd; border:1px solid rgba(167,139,250,0.35); padding:2px 8px; border-radius:10px; font-size:0.72rem; font-weight:700; display:inline-flex; align-items:center; gap:4px;"><i class="ri-book-read-line"></i> Assignment Solution</span>`;
    } else {
      typeBadge = `<span style="background:rgba(52,211,153,0.15); color:#34d399; border:1px solid rgba(52,211,153,0.35); padding:2px 8px; border-radius:10px; font-size:0.72rem; font-weight:700; display:inline-flex; align-items:center; gap:4px;"><i class="ri-flask-line"></i> Practical Solution</span>`;
    }
    const plainPw = item.password || item.accessPassword || "";
    const hasPw = !!plainPw;
    const tr = document.createElement("tr");
    tr.className = "manage-res-row vault-row";
    tr.style.cssText = "border-bottom:1px solid var(--border); transition:background 0.2s;";
    tr.innerHTML = `
      <td style="padding:0.85rem 1rem; font-weight:600; color:var(--primary-light); vertical-align:middle;" data-label="#">${idx + 1}</td>
      <td class="title-col" style="padding:0.85rem 1rem; vertical-align:middle;" data-label="Asset Information">
        <div style="font-weight:700; color:white; margin-bottom:4px; font-size:0.95rem;">${escapeHtml(item.title)}</div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-bottom:4px;">
          ${typeBadge}
          <span style="font-size:0.72rem; color:var(--text-muted);">${escapeHtml(item.discipline)}</span>
        </div>
        <div style="font-size:0.74rem; color:#64748b; font-family:'Fira Code',monospace;">ID: ${escapeHtml(item.id)}</div>
      </td>
      <td style="padding:0.85rem 1rem; color:var(--text-muted); font-size:0.85rem; vertical-align:middle;" data-label="Category">
        ${escapeHtml(item.category)}
      </td>
      <td style="padding:0.85rem 1rem; vertical-align:middle;" data-label="Access Password">
        <div style="display:inline-flex; align-items:center; gap:8px; background:rgba(0,0,0,0.6); border:1px solid rgba(255,255,255,0.12); padding:6px 12px; border-radius:10px;">
          <i class="ri-key-2-fill" style="color:#38bdf8; font-size:1rem;"></i>
          <span id="vaultPwSpan_${escapeHtml(item.id)}" data-raw-pw="${escapeHtml(plainPw)}" data-masked="true" style="font-family:'Fira Code', monospace; font-weight:700; color:#38bdf8; font-size:0.9rem; letter-spacing:1px;">
            ${hasPw ? '••••••••' : '<span style="color:#64748b; font-weight:normal;">Not Stored</span>'}
          </span>
          ${hasPw ? `
            <button type="button" onclick="window.toggleVaultPasswordMask('${escapeHtml(item.id)}')" style="background:none; border:none; color:#94a3b8; cursor:pointer; font-size:1rem; padding:2px; display:inline-flex; align-items:center;" title="Show/Hide Password">
              <i class="ri-eye-line" id="vaultEye_${escapeHtml(item.id)}"></i>
            </button>
            <button type="button" onclick="copyVaultPassword('${escapeHtml(plainPw)}')" style="background:none; border:none; color:#94a3b8; cursor:pointer; font-size:1rem; padding:2px; display:inline-flex; align-items:center;" title="Copy Password">
              <i class="ri-file-copy-line"></i>
            </button>
          ` : ''}
        </div>
      </td>
      <td style="padding:0.85rem 1rem; text-align:center; vertical-align:middle;" data-label="Action Panel">
        <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap;">
          <button onclick="openVaultChangePasswordModal('${item.id}', '${item.type}', '${escapeHtml(item.title).replace(/'/g, "\\'")}')" style="background:rgba(99,102,241,0.2); border:1px solid rgba(99,102,241,0.4); color:#a5b4fc; padding:6px 12px; border-radius:8px; font-size:0.78rem; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:5px;" title="Change Password on Firestore">
            <i class="ri-edit-line"></i> Change Password
          </button>
          <button onclick="removeVaultPasswordMakePublic('${item.id}', '${item.type}', '${escapeHtml(item.title).replace(/'/g, "\\'")}')" style="background:rgba(16,185,129,0.18); border:1px solid rgba(16,185,129,0.4); color:#34d399; padding:6px 12px; border-radius:8px; font-size:0.78rem; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:5px;" title="Remove Password, Make Public, Index in SERP, and remove from Vault">
            <i class="ri-lock-unlock-line"></i> Make Public
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}
window.toggleVaultPasswordMask = function(id) {
  const span = document.getElementById(`vaultPwSpan_${id}`);
  const eye = document.getElementById(`vaultEye_${id}`);
  if (!span) return;
  const raw = span.getAttribute("data-raw-pw");
  const isMasked = span.getAttribute("data-masked") === "true";
  if (isMasked) {
    span.textContent = raw;
    span.setAttribute("data-masked", "false");
    if (eye) eye.className = "ri-eye-off-line";
  } else {
    span.textContent = "••••••••";
    span.setAttribute("data-masked", "true");
    if (eye) eye.className = "ri-eye-line";
  }
};
window.filterPasswordVault = function() {
  const searchVal = (document.getElementById("vaultSearchInput")?.value || "").toLowerCase().trim();
  const typeVal = document.getElementById("vaultTypeFilter")?.value || "all";
  let filtered = vaultItemsCache;
  if (typeVal !== "all") {
    filtered = filtered.filter(i => i.type === typeVal);
  }
  if (searchVal) {
    filtered = filtered.filter(i => {
      const t = (i.title || "").toLowerCase();
      const d = (i.discipline || "").toLowerCase();
      const id = (i.id || "").toLowerCase();
      const c = (i.category || "").toLowerCase();
      return t.includes(searchVal) || d.includes(searchVal) || id.includes(searchVal) || c.includes(searchVal);
    });
  }
  renderPasswordVaultTable(filtered);
};
window.copyVaultPassword = async function(pw) {
  if (!pw || pw.startsWith("(") || pw === "Not Set") {
    if (window.customAlert) {
      await window.customAlert("No plain text password stored for this record. Use 'Change Password' to set a new password.", { title: "Notice" });
    } else {
      alert("No plain text password stored for this record. Use 'Change Password' to set a new password.");
    }
    return;
  }
  try {
    await navigator.clipboard.writeText(pw);
    if (window.customAlert) {
      await window.customAlert(`Password "${pw}" copied to clipboard!`, { title: "Copied" });
    } else {
      alert(`Password "${pw}" copied to clipboard!`);
    }
  } catch(e) {
    alert("Copied: " + pw);
  }
};
window.openVaultChangePasswordModal = function(id, type, title) {
  const modal = document.getElementById("vaultChangePasswordModal");
  if (!modal) return;
  document.getElementById("vaultModalItemId").value = id;
  document.getElementById("vaultModalItemType").value = type;
  document.getElementById("vaultModalTargetTitle").textContent = title || "Asset";
  document.getElementById("vaultNewPasswordInput").value = "";
  modal.style.display = "flex";
};
window.closeVaultChangePasswordModal = function() {
  const modal = document.getElementById("vaultChangePasswordModal");
  if (modal) modal.style.display = "none";
};
window.handleVaultChangePasswordSubmit = async function(e) {
  e.preventDefault();
  const id = document.getElementById("vaultModalItemId").value;
  const type = document.getElementById("vaultModalItemType").value;
  const newPw = document.getElementById("vaultNewPasswordInput").value.trim();
  const title = document.getElementById("vaultModalTargetTitle").textContent;
  if (!newPw || newPw.length < 4) {
    alert("Password must be at least 4 characters.");
    return;
  }
  const saveBtn = document.getElementById("vaultSavePasswordBtn");
  saveBtn.disabled = true;
  saveBtn.innerText = "Updating...";
  try {
    if (type === "document") {
      const msgBuffer = new TextEncoder().encode(newPw);
      const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
      const passwordHash = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
      await updateDoc(doc(db, "documents", id), {
        password: newPw,
        passwordHash: passwordHash,
        updatedAt: serverTimestamp()
      });
      if (contributorDocsCache[id]) {
        contributorDocsCache[id].password = newPw;
        contributorDocsCache[id].passwordHash = passwordHash;
      }
    } else {
      const colName = type === "practical" ? "practical_solutions" : "assignment_solutions";
      const item = vaultItemsCache.find(it => it.id === id);
      const updateData = {
        password: newPw,
        updatedAt: new Date().toISOString()
      };
      if (item && item.raw?.encryptedData && item.password) {
        try {
          const dec = await decryptSolutionData(item.raw.encryptedData, item.raw.salt, item.password);
          const encResult = await encryptSolutionData(dec, newPw);
          updateData.encryptedData = encResult.encryptedData;
          updateData.salt = encResult.salt;
          updateData.passHash = encResult.passHash;
        } catch(decErr) {
          console.warn("Re-encryption warning:", decErr);
        }
      }
      await updateDoc(doc(db, colName, currentUser.uid, "solutions", id), updateData);
      localStorage.setItem('dpg_sol_pass_' + id, newPw);
    }
    try {
      await addDoc(collection(db, "activity_logs"), {
        userId: currentUser.uid,
        name: currentUser.displayName || currentUser.email,
        action: "PASSWORD_CHANGED",
        details: `Changed access password for ${type}: "${title}" directly on Firestore.`,
        timestamp: serverTimestamp()
      });
    } catch(e) {}
    closeVaultChangePasswordModal();
    if (window.customAlert) {
      await window.customAlert(`Access password for "${title}" successfully updated on Firestore!`, { title: "Password Updated" });
    } else {
      alert(`Access password for "${title}" successfully updated on Firestore!`);
    }
    await loadPasswordVaultData(true);
    loadContributorManageResources();
  } catch(err) {
    console.error("handleVaultChangePasswordSubmit error:", err);
    if (window.customAlert) {
      await window.customAlert("Failed to update password: " + err.message, { title: "Error", isDanger: true });
    } else {
      alert("Failed to update password: " + err.message);
    }
  } finally {
    saveBtn.disabled = false;
    saveBtn.innerText = "Update Password";
  }
};
window.removeVaultPasswordMakePublic = async function(id, type, title) {
  let confirmed = false;
  const promptText = `Make "${title}" 100% Public?\n\nPassword protection will be removed, the asset will immediately appear in SERP search results, and this record will be deleted from your Password Vault.`;
  if (window.customConfirm) {
    confirmed = await window.customConfirm(promptText, { title: "Make Public & Remove Password", confirmText: "Make Public", isDanger: false });
  } else {
    confirmed = confirm(promptText);
  }
  if (!confirmed) return;
  try {
    if (type === "document") {
      await updateDoc(doc(db, "documents", id), {
        visibility: "public",
        isPublic: true,
        isPasswordProtected: false,
        password: "",
        passwordHash: "",
        updatedAt: serverTimestamp()
      });
      if (contributorDocsCache[id]) {
        contributorDocsCache[id].visibility = "public";
        contributorDocsCache[id].isPublic = true;
        contributorDocsCache[id].isPasswordProtected = false;
        contributorDocsCache[id].password = "";
        contributorDocsCache[id].passwordHash = "";
      }
    } else {
      const colName = type === "practical" ? "practical_solutions" : "assignment_solutions";
      const item = vaultItemsCache.find(it => it.id === id);
      const updateData = {
        isEncrypted: false,
        password: "",
        passHash: "",
        salt: "",
        encryptedData: "",
        updatedAt: new Date().toISOString()
      };
      if (item && item.raw?.encryptedData && item.password) {
        try {
          const dec = await decryptSolutionData(item.raw.encryptedData, item.raw.salt, item.password);
          if (type === "practical" && (dec.practicals || dec)) {
            updateData.practicals = dec.practicals || dec;
          } else if (dec.questions || dec) {
            updateData.questions = dec.questions || dec;
          }
        } catch(decErr) {
          console.warn("Could not decrypt before unprotecting:", decErr);
        }
      }
      await updateDoc(doc(db, colName, currentUser.uid, "solutions", id), updateData);
      localStorage.removeItem('dpg_sol_pass_' + id);
    }
    vaultItemsCache = vaultItemsCache.filter(it => it.id !== id);
    updateVaultMetrics(vaultItemsCache);
    renderPasswordVaultTable(vaultItemsCache);
    try {
      await addDoc(collection(db, "activity_logs"), {
        userId: currentUser.uid,
        name: currentUser.displayName || currentUser.email,
        action: "PASSWORD_REMOVED_MADE_PUBLIC",
        details: `Removed password protection from ${type}: "${title}". Asset is now 100% public and live in SERP.`,
        timestamp: serverTimestamp()
      });
    } catch(e) {}
    if (window.customAlert) {
      await window.customAlert(`"${title}" is now Public! It appears in SERP search results and has been removed from your Password Vault.`, { title: "Made Public" });
    } else {
      alert(`"${title}" is now Public! It appears in SERP search results and has been removed from your Password Vault.`);
    }
    loadContributorManageResources();
  } catch(err) {
    console.error("removeVaultPasswordMakePublic error:", err);
    if (window.customAlert) {
      await window.customAlert("Failed to remove password: " + err.message, { title: "Error", isDanger: true });
    } else {
      alert("Failed to remove password: " + err.message);
    }
  }
};

// ============================================================================
// MANAGE DEVICES SUB-SYSTEM
// ============================================================================
async function loadManageDevicesData() {
  const tbody = document.getElementById("devicesTableBody");
  if (!tbody) return;
  const uid = currentUser?.uid || localStorage.getItem("dpgActiveUserUid");
  if (!uid) {
    tbody.innerHTML = `<tr><td colspan="6" style="padding:2rem; text-align:center; color:var(--text-muted);">Please sign in to view active devices.</td></tr>`;
    return;
  }

  tbody.innerHTML = `
    <tr>
      <td colspan="6" style="padding:2rem; text-align:center; color:var(--text-muted);">
        <i class="ri-loader-4-line" style="font-size:1.5rem; display:inline-block; animation:spin 1s linear infinite;"></i>
        <div style="margin-top:6px;">Retrieving registered workstation sessions...</div>
      </td>
    </tr>
  `;

  try {
    const apiBase = (typeof getApiBase === "function") ? getApiBase() : (window.location.hostname.includes("localhost") ? "http://localhost:5000" : "https://dpgnotes.onrender.com");
    const res = await fetch(`${apiBase}/api/devices/list?uid=${encodeURIComponent(uid)}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Failed fetching devices list.");
    }

    const currentDeviceId = localStorage.getItem("dpg_device_id");
    const devices = data.devices || [];

    if (devices.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" style="padding:2rem; text-align:center; color:var(--text-muted);">
            No connected devices recorded yet. Your current device will be registered automatically.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = devices.map(dev => {
      const isCurrent = dev.deviceId === currentDeviceId;
      const isRevoked = dev.status === "revoked";

      let iconClass = "ri-computer-line";
      if ((dev.type || "").toLowerCase() === "mobile") iconClass = "ri-smartphone-line";
      else if ((dev.type || "").toLowerCase() === "tablet") iconClass = "ri-tablet-line";

      let actionHtml = "";
      if (isCurrent) {
        actionHtml = `<span style="display:inline-flex; align-items:center; gap:5px; padding:3px 10px; border-radius:999px; background:rgba(16,185,129,0.15); border:1px solid rgba(16,185,129,0.3); color:#34d399; font-weight:700; font-size:0.75rem;"><i class="ri-checkbox-circle-fill"></i> Current Device</span>`;
      } else if (isRevoked) {
        actionHtml = `<span style="padding:3px 8px; border-radius:999px; background:rgba(255,255,255,0.06); color:#94a3b8; font-size:0.75rem;">Logged Out</span>`;
      } else {
        actionHtml = `
          <button type="button" onclick="revokeDeviceSession('${escapeHtml(dev.deviceId)}')" style="padding:5px 12px; border-radius:8px; background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.35); color:#f87171; font-size:0.78rem; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:5px; transition:background 0.2s ease;">
            <i class="ri-logout-box-r-line"></i> Log Out
          </button>
        `;
      }

      return `
        <tr style="border-bottom:1px solid var(--border); transition:background 0.15s ease;">
          <td style="padding:14px 18px; color:white; font-weight:600; display:flex; align-items:center; gap:8px;">
            <i class="${iconClass}" style="color:var(--primary-light,#818cf8); font-size:1.15rem;"></i>
            <span>${escapeHtml(dev.deviceName || "Workstation")}</span>
          </td>
          <td style="padding:14px 18px;">
            <span style="padding:3px 8px; border-radius:6px; background:rgba(255,255,255,0.06); color:#cbd5e1; font-size:0.75rem; font-weight:600;">
              ${escapeHtml(dev.type || "Desktop")}
            </span>
          </td>
          <td style="padding:14px 18px; color:#cbd5e1;">${escapeHtml(dev.geoLocation || "India")}</td>
          <td style="padding:14px 18px; color:#94a3b8; font-family:monospace; font-size:0.82rem;">${escapeHtml(dev.ipAddress || "127.0.0.1")}</td>
          <td style="padding:14px 18px; color:#94a3b8; font-size:0.8rem;">${escapeHtml(dev.createdAtFormatted || "Recently")}</td>
          <td style="padding:14px 18px; text-align:right;">${actionHtml}</td>
        </tr>
      `;
    }).join("");
  } catch (err) {
    console.error("loadManageDevicesData error:", err);
    tbody.innerHTML = `<tr><td colspan="6" style="padding:2rem; text-align:center; color:#ef4444;">Failed to load devices: ${err.message}</td></tr>`;
  }
}
window.loadManageDevicesData = loadManageDevicesData;

window.revokeDeviceSession = async function(targetDeviceId) {
  const uid = currentUser?.uid || localStorage.getItem("dpgActiveUserUid");
  const currentDeviceId = localStorage.getItem("dpg_device_id");

  if (!uid || !targetDeviceId) return;
  if (targetDeviceId === currentDeviceId) {
    alert("You cannot revoke your current active device session from this action.");
    return;
  }

  const confirmed = confirm("Are you sure you want to log out of this previous device? Its access will be terminated immediately.");
  if (!confirmed) return;

  try {
    const apiBase = (typeof getApiBase === "function") ? getApiBase() : (window.location.hostname.includes("localhost") ? "http://localhost:5000" : "https://dpgnotes.onrender.com");
    const res = await fetch(`${apiBase}/api/devices/revoke`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        uid,
        targetDeviceId,
        currentDeviceId
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Failed revoking device session.");
    }

    if (window.showPolicyToast) {
      window.showPolicyToast("Device session terminated successfully.", "#10b981");
    } else {
      alert("Device session terminated successfully.");
    }
    loadManageDevicesData();
  } catch (err) {
    console.error("revokeDeviceSession error:", err);
    alert("Failed to log out device: " + err.message);
  }
};

// ============================================================================
// MANAGE DPGCOINS & P2P TRANSFER SUB-SYSTEM
// ============================================================================
let currentContributorVaultCoins = 0;

async function loadManageCoinsData() {
  const balDisplay = document.getElementById("manageVaultBalanceDisplay");
  const badgeEl = document.getElementById("transferEligibilityBadge");
  const tbody = document.getElementById("coinsHistoryTableBody");
  const btnP2P = document.getElementById("btnSubmitP2P");

  const uid = currentUser?.uid || localStorage.getItem("dpgActiveUserUid");
  if (!uid) return;

  // 1. Fetch live balance from user document
  try {
    const userDocSnap = await getDoc(doc(db, "users", uid));
    if (userDocSnap.exists()) {
      const uData = userDocSnap.data() || {};
      currentContributorVaultCoins = typeof uData.dpgCoins === 'number' ? uData.dpgCoins : 0;
    } else {
      currentContributorVaultCoins = parseInt(localStorage.getItem("dpg_user_coins_balance") || "0", 10);
    }
  } catch (_) {
    currentContributorVaultCoins = parseInt(localStorage.getItem("dpg_user_coins_balance") || "0", 10);
  }

  if (balDisplay) {
    balDisplay.innerHTML = `${currentContributorVaultCoins.toLocaleString()} <span style="font-size:1.1rem; color:var(--text-muted); font-weight:600;">Coins</span>`;
    if (currentContributorVaultCoins < 0) balDisplay.style.color = "#f87171";
    else balDisplay.style.color = "#fbbf24";
  }

  // Check P2P Eligibility: min balance 3,000 DPGCoins
  if (badgeEl) {
    if (currentContributorVaultCoins >= 3000) {
      const maxTransfer = Math.floor(currentContributorVaultCoins * 0.5);
      badgeEl.innerHTML = `<i class="ri-checkbox-circle-fill" style="color:#10b981;"></i> Eligible for P2P Exchange (Max: ${maxTransfer.toLocaleString()} Coins)`;
      badgeEl.style.background = "rgba(16,185,129,0.12)";
      badgeEl.style.color = "#34d399";
      if (btnP2P) btnP2P.disabled = false;
    } else {
      badgeEl.innerHTML = `<i class="ri-lock-line" style="color:#f87171;"></i> Transfer Locked (Requires ≥ 3,000 DPGCoins)`;
      badgeEl.style.background = "rgba(239,68,68,0.12)";
      badgeEl.style.color = "#fca5a5";
    }
  }

  // 2. Fetch Transaction History
  if (tbody) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="padding:2rem; text-align:center; color:var(--text-muted);">
          <i class="ri-loader-4-line" style="font-size:1.5rem; display:inline-block; animation:spin 1s linear infinite;"></i>
          <div style="margin-top:6px;">Loading ledger transaction records...</div>
        </td>
      </tr>
    `;

    try {
      let txs = [];
      try {
        const apiBase = (typeof getApiBase === "function") ? getApiBase() : (window.location.hostname.includes("localhost") ? "http://localhost:5000" : "https://dpgnotes.onrender.com");
        const res = await fetch(`${apiBase}/api/coins/history?uid=${encodeURIComponent(uid)}`);
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success && Array.isArray(data.transactions)) {
          txs = data.transactions;
        }
      } catch (apiErr) {
        console.warn("Coins history API fallback to Firestore:", apiErr);
      }

      if (txs.length === 0) {
        const FIFTEEN_DAYS_MS = 15 * 24 * 60 * 60 * 1000;
        const cutoffMs = Date.now() - FIFTEEN_DAYS_MS;
        const txQuery = query(
          collection(db, "users", uid, "coins_transactions"),
          orderBy("timestamp", "desc"),
          limit(100)
        );
        const snap = await getDocs(txQuery);
        snap.forEach(d => {
          const row = d.data() || {};
          let tsMs = 0;
          let fmtDate = "Recently";
          if (row.timestamp && typeof row.timestamp.toDate === "function") {
            const dt = row.timestamp.toDate();
            tsMs = dt.getTime();
            fmtDate = dt.toLocaleString();
          } else if (typeof row.timestamp === "string" || typeof row.timestamp === "number") {
            const dt = new Date(row.timestamp);
            if (!isNaN(dt.getTime())) {
              tsMs = dt.getTime();
              fmtDate = dt.toLocaleString();
            }
          }
          if (tsMs && tsMs < cutoffMs) return;
          const isCredit = (row.type || "").toLowerCase() === "credit";
          txs.push({
            id: d.id,
            particulars: row.particulars || row.reason || row.source || "DPGNotes Transaction",
            type: isCredit ? "Credit" : "Debit",
            amount: Number(row.amount || 0),
            previousBalance: typeof row.previousBalance === "number" ? row.previousBalance : null,
            currentBalance: typeof row.currentBalance === "number" ? row.currentBalance : null,
            formattedDate: fmtDate
          });
        });
      }

      if (txs.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="6" style="padding:2rem; text-align:center; color:var(--text-muted);">
              No transactions recorded in your vault yet.
            </td>
          </tr>
        `;
        return;
      }

      tbody.innerHTML = txs.map(tx => {
        const isCredit = (tx.type || "").toUpperCase() === "CREDIT";
        const typeBadge = isCredit
          ? `<span style="padding:3px 9px; border-radius:999px; background:rgba(16,185,129,0.15); border:1px solid rgba(16,185,129,0.3); color:#34d399; font-weight:700; font-size:0.75rem;">Credit</span>`
          : `<span style="padding:3px 9px; border-radius:999px; background:rgba(239,68,68,0.15); border:1px solid rgba(239,68,68,0.3); color:#f87171; font-weight:700; font-size:0.75rem;">Debit</span>`;

        const amountFormatted = isCredit
          ? `<span style="color:#34d399; font-weight:700;">+${tx.amount.toLocaleString()} Coins</span>`
          : `<span style="color:#f87171; font-weight:700;">-${tx.amount.toLocaleString()} Coins</span>`;

        const prevBalText = tx.previousBalance !== null ? `${tx.previousBalance.toLocaleString()} Coins` : "-";
        const curBalText = tx.currentBalance !== null ? `${tx.currentBalance.toLocaleString()} Coins` : "-";

        return `
          <tr style="border-bottom:1px solid var(--border); transition:background 0.15s ease;">
            <td style="padding:14px 18px; color:white; font-weight:500;">
              ${escapeHtml(tx.particulars || "DPGNotes Transaction")}
            </td>
            <td style="padding:14px 18px;">${typeBadge}</td>
            <td style="padding:14px 18px;">${amountFormatted}</td>
            <td style="padding:14px 18px; color:#cbd5e1; font-family:monospace;">${prevBalText}</td>
            <td style="padding:14px 18px; color:#cbd5e1; font-family:monospace; font-weight:600;">${curBalText}</td>
            <td style="padding:14px 18px; color:#94a3b8; font-size:0.8rem; text-align:right;">${escapeHtml(tx.formattedDate || "Recently")}</td>
          </tr>
        `;
      }).join("");
    } catch (err) {
      console.error("loadManageCoinsData history error:", err);
      tbody.innerHTML = `<tr><td colspan="6" style="padding:2rem; text-align:center; color:#ef4444;">Failed to load transaction history: ${err.message}</td></tr>`;
    }
  }
}
window.loadManageCoinsData = loadManageCoinsData;

window.setP2PMaxAmount = function() {
  const amtInput = document.getElementById("p2pAmountInput");
  if (!amtInput) return;
  const maxAllowed = Math.floor(currentContributorVaultCoins * 0.5);
  amtInput.value = Math.max(500, maxAllowed);
};

window.handleP2PTransferSubmit = async function(event) {
  if (event && event.preventDefault) event.preventDefault();

  const uid = currentUser?.uid || localStorage.getItem("dpgActiveUserUid");
  if (!uid) return;

  if (currentContributorVaultCoins < 3000) {
    alert(`Insufficient balance for P2P transfer. A minimum vault balance of 3,000 DPGCoins is required (Current: ${currentContributorVaultCoins.toLocaleString()} Coins).`);
    return;
  }

  const recipient = (document.getElementById("p2pRecipientInput")?.value || "").trim();
  const amount = parseInt(document.getElementById("p2pAmountInput")?.value || "0", 10);
  const note = (document.getElementById("p2pNoteInput")?.value || "").trim();

  if (!recipient) {
    alert("Please enter recipient contributor's email or UID.");
    return;
  }

  if (isNaN(amount) || amount < 500) {
    alert("Minimum transfer amount is 500 DPGCoins.");
    return;
  }

  const maxAllowed = Math.floor(currentContributorVaultCoins * 0.5);
  if (amount > maxAllowed) {
    alert(`Transfer amount cannot exceed 50% of your vault balance (Max: ${maxAllowed.toLocaleString()} DPGCoins).`);
    return;
  }

  const confirmed = confirm(`Are you sure you want to transfer ${amount.toLocaleString()} DPGCoins to "${recipient}"? This transfer is atomic and non-refundable.`);
  if (!confirmed) return;

  const btn = document.getElementById("btnSubmitP2P");
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="ri-loader-4-line" style="animation:spin 1s linear infinite;"></i> Transferring...`;
  }

  try {
    const apiBase = (typeof getApiBase === "function") ? getApiBase() : (window.location.hostname.includes("localhost") ? "http://localhost:5000" : "https://dpgnotes.onrender.com");
    const res = await fetch(`${apiBase}/api/coins/transfer-p2p`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        senderUid: uid,
        recipientEmailOrUid: recipient,
        amount,
        note
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || "P2P transfer failed.");
    }

    alert(`🎉 Success! ${amount.toLocaleString()} DPGCoins transferred to ${data.recipientName || recipient}.`);
    
    // Clear form inputs
    const form = document.getElementById("p2pTransferForm");
    if (form) form.reset();

    // Reload coins data
    await loadManageCoinsData();
  } catch (err) {
    console.error("handleP2PTransferSubmit error:", err);
    alert("P2P Transfer Failed: " + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i class="ri-send-plane-fill"></i> Send DPGCoins`;
    }
  }
};
onAuthStateChanged(auth, user => {
  if (user) {
    currentUser = user;
    localStorage.setItem("dpgActiveUserUid", user.uid);
    localStorage.setItem("dpgActiveUserEmail", user.email || "");
    localStorage.setItem("dpgActiveUserName", user.displayName || "");
    localStorage.setItem("dpgActiveUserPhoto", user.photoURL || "");
    localStorage.setItem("dpgActiveUser", JSON.stringify({
      uid: user.uid,
      email: user.email || "",
      name: user.displayName || "",
      photoURL: user.photoURL || ""
    }));
    loadContributorManageResources();
    loadPasswordVaultData();
    populateAdResourceSuggestions();
    if (typeof loadContributorPayableAds === "function") {
      loadContributorPayableAds();
    }
  }
});
window.updateAdFormFields = function() {
  const platformSel = document.getElementById("adPlatformSelect");
  if (!platformSel) return;
  const val = platformSel.value;
  const resourceBox = document.getElementById("adResourceSelectorBox");
  const videoBox = document.getElementById("adVideoUrlBox");
  const thumbLabel = document.getElementById("adThumbnailLabel");
  const titleInput = document.getElementById("adTitle");
  const targetLinkInput = document.getElementById("adTargetLink");
  const videoUrlInput = document.getElementById("adVideoUrl");
  if (val === "dpgnotes_resource") {
    if (resourceBox) resourceBox.style.display = "block";
    if (videoBox) videoBox.style.display = "block";
    if (thumbLabel) thumbLabel.textContent = "Ad Banner Thumbnail Image (Cloudinary Upload - Optional for Header/Footer Ads)";
    if (titleInput) titleInput.placeholder = "Type or select uploaded resource...";
    if (targetLinkInput) targetLinkInput.placeholder = "https://dpgnotes.web.app/dpgnotes-pdf-viewer.html?...";
  } else if (val.startsWith("linkedin_")) {
    if (resourceBox) resourceBox.style.display = "block";
    if (videoBox) videoBox.style.display = "none";
    if (thumbLabel) thumbLabel.textContent = "LinkedIn Post / Blog Cover Image (Optional)";
    if (titleInput) titleInput.placeholder = val.includes("post") ? "Enter LinkedIn Post Title..." : "Enter LinkedIn Blog/Article Title...";
    if (targetLinkInput) targetLinkInput.placeholder = val.includes("post") ? "https://www.linkedin.com/posts/..." : "https://www.linkedin.com/pulse/...";
  } else if (val === "medium_story") {
    if (resourceBox) resourceBox.style.display = "block";
    if (videoBox) videoBox.style.display = "none";
    if (thumbLabel) thumbLabel.textContent = "Medium Story Banner Image (Cloudinary Upload - Optional; if provided, enables Main/Sidebar placement)";
    if (titleInput) titleInput.placeholder = "Enter Medium Story Title...";
    if (targetLinkInput) targetLinkInput.placeholder = "https://medium.com/@username/story-title-...";
  } else if (val === "github_repo") {
    if (resourceBox) resourceBox.style.display = "block";
    if (videoBox) videoBox.style.display = "none";
    if (thumbLabel) thumbLabel.textContent = "GitHub Repository Header Banner (Optional)";
    if (titleInput) titleInput.placeholder = "Enter GitHub Repository Name / Title...";
    if (targetLinkInput) targetLinkInput.placeholder = "https://github.com/username/repository-name";
  } else if (val === "youtube_video") {
    if (resourceBox) resourceBox.style.display = "block";
    if (videoBox) videoBox.style.display = "block";
    if (thumbLabel) thumbLabel.textContent = "YouTube Video / Channel Banner Thumbnail Image (Optional)";
    if (titleInput) titleInput.placeholder = "Enter YouTube Video or Channel Title...";
    if (targetLinkInput) targetLinkInput.placeholder = "https://www.youtube.com/watch?v=... or https://youtube.com/@channel";
    if (videoUrlInput) videoUrlInput.placeholder = "https://www.youtube.com/watch?v=... (Required for hover autoplay preview)";
  }
};
window.generateAiAdTags = async function() {
  const title = document.getElementById("adTitle")?.value.trim() || "";
  const desc = document.getElementById("adDesc")?.value.trim() || "";
  const url = document.getElementById("adTargetLink")?.value.trim() || "";
  const platformVal = document.getElementById("adPlatformSelect")?.value || "dpgnotes_resource";
  const tagsInput = document.getElementById("adTags");
  const btn = document.getElementById("aiSuggestTagsBtn");
  if (!title && !desc && !url) {
    alert("Please enter a Title, Description, or Destination Link first so AI can analyze and suggest relevant tags!");
    return;
  }
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="ri-loader-4-line spin-icon"></i> AI Analyzing...`;
  }
  try {
    const rawText = `${title} ${desc} ${url} ${platformVal}`.toLowerCase();
    const commonTagsMap = [
      { key: "react", tag: "React.js" },
      { key: "javascript", tag: "JavaScript" },
      { key: "python", tag: "Python" },
      { key: "node", tag: "Node.js" },
      { key: "express", tag: "Express.js" },
      { key: "firebase", tag: "Firebase" },
      { key: "github", tag: "OpenSource" },
      { key: "repo", tag: "GitHub Project" },
      { key: "linkedin", tag: "Professional Post" },
      { key: "medium", tag: "Blog Article" },
      { key: "youtube", tag: "YouTube Video" },
      { key: "video", tag: "Tutorial Video" },
      { key: "vlog", tag: "Tech Vlog" },
      { key: "exam", tag: "Exam Notes" },
      { key: "computer", tag: "Computer Science" },
      { key: "data", tag: "Data Science" },
      { key: "ai", tag: "Artificial Intelligence" },
      { key: "ml", tag: "Machine Learning" },
      { key: "web", tag: "Web Development" },
      { key: "pdf", tag: "Study Notes" },
      { key: "interview", tag: "Interview Prep" }
    ];
    const suggested = new Set();
    if (platformVal.includes("linkedin")) suggested.add("LinkedIn");
    if (platformVal.includes("medium")) suggested.add("Medium");
    if (platformVal.includes("github")) suggested.add("GitHub");
    if (platformVal.includes("youtube")) { suggested.add("YouTube"); suggested.add("Video Tutorial"); }
    commonTagsMap.forEach(item => {
      if (rawText.includes(item.key)) suggested.add(item.tag);
    });
    if (suggested.size < 3) {
      if (title.length > 3) suggested.add(title.split(" ")[0]);
      suggested.add("Education");
      suggested.add("Notes");
    }
    const resultStr = Array.from(suggested).slice(0, 6).join(", ");
    if (tagsInput) tagsInput.value = resultStr;
  } catch(err) {
    console.error("AI tag generation error:", err);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i class="ri-sparkles-line" style="color:#f59e0b;"></i> AI Auto-Suggest Tags`;
    }
  }
};
window.handleAdThumbnailSelect = async function(event) {
  const file = event.target.files[0];
  if (!file) return;
  const fileNameSpan = document.getElementById("adThumbnailFileName");
  if (fileNameSpan) fileNameSpan.textContent = file.name;
  const progressContainer = document.getElementById("adUploadProgressContainer");
  const progressBar = document.getElementById("adUploadProgressBar");
  const percentText = document.getElementById("adUploadPercent");
  const statusText = document.getElementById("adUploadStatus");
  const urlInput = document.getElementById("adThumbnailUrl");
  if (progressContainer) progressContainer.style.display = "block";
  if (statusText) statusText.textContent = "Uploading image to Cloudinary...";
  if (progressBar) progressBar.style.width = "10%";
  if (percentText) percentText.textContent = "10%";
  const formData = new FormData();
  formData.append("pdfFile", file);
  formData.append("file", file);
  try {
    const res = await fetch(window.API_BASE_URL + "/api/upload", {
      method: "POST",
      body: formData
    });
    if (!res.ok) throw new Error("Server response " + res.status);
    const data = await res.json();
    const finalUrl = data.pdfUrl || data.secure_url || data.url;
    if (finalUrl) {
      if (urlInput) urlInput.value = finalUrl;
      if (progressBar) progressBar.style.width = "100%";
      if (percentText) percentText.textContent = "100%";
      if (statusText) statusText.textContent = "Thumbnail uploaded successfully!";
    } else {
      throw new Error(data.error || "Cloudinary upload failed");
    }
  } catch(err) {
    console.error("Ad thumbnail upload error:", err);
    if (statusText) statusText.textContent = "Upload failed: " + err.message;
    if (window.customAlert) {
      await window.customAlert("Thumbnail upload failed: " + err.message, { title: "Upload Error", isDanger: true });
    }
  }
};
async function populateAdResourceSuggestions() {
  const datalist = document.getElementById("contributorResourceTitles");
  if (!datalist || !currentUser) return;
  try {
    const q = query(collection(db, "documents"), where("userId", "==", currentUser.uid));
    const snap = await getDocs(q);
    datalist.innerHTML = "";
    snap.forEach(dSnap => {
      const d = dSnap.data();
      const opt = document.createElement("option");
      opt.value = d.title || "Untitled";
      opt.dataset.id = dSnap.id;
      opt.dataset.desc = d.description || "";
      opt.dataset.tags = Array.isArray(d.tags) ? d.tags.join(", ") : (d.tags || "");
      opt.dataset.pdfurl = d.pdfUrl || "";
      datalist.appendChild(opt);
    });
  } catch(e) {
    console.warn("Failed fetching ad resource suggestions:", e);
  }
}
function generateAdTrackIdLocal(seedStr) {
  if (!seedStr) return "74920184";
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash << 5) - hash + seedStr.charCodeAt(i);
    hash |= 0;
  }
  const positiveHash = Math.abs(hash);
  return (positiveHash % 90000000 + 10000000).toString();
}
async function loadContributorPayableAds(targetMonth) {
  const card = document.getElementById("contributorMonetizationCard");
  if (!card) return;
  const activeUserRaw = localStorage.getItem("dpgActiveUser");
  const activeUser = activeUserRaw ? JSON.parse(activeUserRaw) : {};
  const user = (typeof currentUser !== "undefined" && currentUser) || (typeof auth !== "undefined" && auth.currentUser) || window.currentUser;
  const uid = (user && user.uid)
    || activeUser.uid
    || localStorage.getItem("dpgActiveUserUid")
    || localStorage.getItem("dpgUserId")
    || localStorage.getItem("dpg_contributor_uid")
    || "";
  const email = ((user && user.email)
    || activeUser.email
    || localStorage.getItem("dpgActiveUserEmail")
    || localStorage.getItem("dpgUserEmail")
    || localStorage.getItem("dpg_contributor_email")
    || "").toLowerCase();
  const displayName = (user && user.displayName)
    || activeUser.displayName
    || activeUser.name
    || localStorage.getItem("dpgActiveUserName")
    || (email ? email.split("@")[0] : "Contributor");

  if (!uid) {
    console.warn("loadContributorPayableAds: Authenticated contributor UID not yet available.");
    return;
  }
  try {
    const baseUrl = (typeof window.API_BASE_URL === "string" && window.API_BASE_URL && window.API_BASE_URL !== "undefined")
      ? window.API_BASE_URL.replace(/\/+$/, "")
      : (window.RENDER_BACKEND_URL || "https://dpgnotes.onrender.com").replace(/\/+$/, "");
    const monthQuery = targetMonth ? `&month=${encodeURIComponent(targetMonth)}` : "";
    const res = await fetch(`${baseUrl}/api/contributor/payable-ads?contributorId=${encodeURIComponent(uid)}&email=${encodeURIComponent(email)}${monthQuery}`);
    const data = await res.json();
    if (!data || !data.success) return;
    const active = data.activeMonetization || {};
    window.currentSelectedMonetizationData = { ...active, currentMonth: data.currentMonth, selectedMonth: data.selectedMonth, isFinalized: data.isFinalized, contributorName: displayName, contributorEmail: email, contributorUid: uid };
    const tier = active.tierInfo || {};

    // 1. Populate and sync Month Switcher dropdown
    const monthSelect = document.getElementById("contribMonthSelect");
    if (monthSelect && Array.isArray(data.availableMonths) && data.availableMonths.length > 0) {
      const currentSelectedVal = data.selectedMonth || targetMonth || data.currentMonth;
      monthSelect.innerHTML = "";
      data.availableMonths.forEach(m => {
        const opt = document.createElement("option");
        opt.value = m;
        opt.style.backgroundColor = "#0f172a";
        opt.style.color = "#f8fafc";
        const isCur = m === data.currentMonth;
        opt.textContent = isCur ? `${m} (Current Active)` : `${m} (Finalized Statement)`;
        if (m === currentSelectedVal) opt.selected = true;
        monthSelect.appendChild(opt);
      });
      monthSelect.value = currentSelectedVal;
    }

    // 2. Billing cycle title and Finalized Report Banner
    const isPastOrFinalized = data.isFinalized || (data.selectedMonth && data.selectedMonth !== data.currentMonth) || active.billingCycleFinalized || active.isLocked;
    const monthCycleText = document.getElementById("contribBillingCycleText");
    if (monthCycleText) {
      if (isPastOrFinalized) {
        monthCycleText.textContent = `Finalized Cycle: ${data.selectedMonth || active.month} (Asia/Kolkata IST • Concluded on 5th)`;
      } else {
        monthCycleText.textContent = `Active Billing Cycle: ${active.month || data.currentMonth || "Current Month"} (Asia/Kolkata IST)`;
      }
    }

    const finalBanner = document.getElementById("contribFinalizedReportBanner");
    if (finalBanner) {
      finalBanner.style.display = isPastOrFinalized ? "flex" : "none";
    }

    // 3. 60-Day Data Retention Policy Notice & Active Reconciliation Notice
    const retNotice = document.getElementById("contribRetentionNotice");
    const retText = document.getElementById("contribRetentionNoticeText");
    const amountPaid = typeof active.amountPaid === "number" ? active.amountPaid : (typeof active.inrEquivalent === "number" ? active.inrEquivalent : ((active.coinsPaid || 0) / 800));
    const outstanding = active.outstandingBalance != null ? active.outstandingBalance : Math.max(0, (active.totalNetPayable || 0) - amountPaid);
    const isCurrentCycle = Boolean(!isPastOrFinalized && (data.selectedMonth === data.currentMonth || active.month === data.currentMonth));
    const isSettled = !isCurrentCycle && (active.isClearedOrWaived || active.status === "Paid" || active.status === "Waived" || ((active.totalNetPayable || 0) > 0 && outstanding <= 0));

    if (retNotice && retText) {
      if (isCurrentCycle) {
        if (amountPaid > 0) {
          retNotice.style.display = "flex";
          retText.innerHTML = `<strong>⚡ Active Cycle Pre-Payment Reconciled:</strong> ₹${amountPaid.toLocaleString()} was pre-settled via DPGCoins (${Math.round(amountPaid * 800).toLocaleString()} coins). Current ad usage has accrued to ₹${(active.totalNetPayable || 0).toLocaleString()}, leaving an unbilled difference of ₹${outstanding.toLocaleString()}. Privacy retention auto-purge is paused until the cycle concludes on the 5th and is settled in full.`;
        } else {
          retNotice.style.display = "none";
        }
      } else if (isSettled && outstanding <= 0) {
        retNotice.style.display = "flex";
        let autoPurgeStr = "";
        let daysLeftStr = "";
        if (active.deleteAfterDate) {
          const pDate = new Date(active.deleteAfterDate);
          autoPurgeStr = pDate.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
          const diffDays = Math.max(0, Math.ceil((pDate.getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
          daysLeftStr = `(~${diffDays} days remaining)`;
        } else {
          const fallbackPurge = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
          autoPurgeStr = fallbackPurge.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
          daysLeftStr = `(~60 days remaining)`;
        }
        retText.innerHTML = `<strong>60-Day Data Retention Policy:</strong> Marked as <strong>${active.status || 'Paid'}</strong>. Per privacy compliance, all billing data & telemetry for cycle <strong>${data.selectedMonth || active.month}</strong> will be permanently auto-purged from Firestore on <strong>${autoPurgeStr}</strong> ${daysLeftStr}.`;
      } else {
        retNotice.style.display = "none";
      }
    }

    const tierBadge = document.getElementById("contribTierBadge");
    if (tierBadge) {
      tierBadge.textContent = `${tier.discountPct || 0}% Discount (${tier.tierName || "Standard"})`;
      if (tier.discountPct === 100) {
        tierBadge.style.background = "rgba(168,85,247,0.25)";
        tierBadge.style.borderColor = "rgba(168,85,247,0.5)";
        tierBadge.style.color = "#d8b4fe";
      } else if (tier.discountPct >= 60) {
        tierBadge.style.background = "rgba(245,158,11,0.25)";
        tierBadge.style.borderColor = "rgba(245,158,11,0.5)";
        tierBadge.style.color = "#fcd34d";
      }
    }
    if (document.getElementById("contribHoversCount")) {
      document.getElementById("contribHoversCount").textContent = (active.totalHovers || 0).toLocaleString();
    }
    if (document.getElementById("contribVisitsCount")) {
      document.getElementById("contribVisitsCount").textContent = (active.totalVisits || 0).toLocaleString();
    }
    if (document.getElementById("contribGrossAmount")) {
      document.getElementById("contribGrossAmount").textContent = `₹${(active.totalGrossCharges || 0).toLocaleString()}`;
    }
    if (document.getElementById("contribDiscountSaved")) {
      const discSaved = active.totalDiscountSaved != null ? active.totalDiscountSaved : (active.totalHoverDiscount != null ? active.totalHoverDiscount : Math.max(0, (active.totalGrossCharges || 0) - (active.totalNetPayable || 0)));
      document.getElementById("contribDiscountSaved").textContent = `-₹${discSaved.toLocaleString()}`;
    }
    if (document.getElementById("contribSubsidySaved")) {
      const subsidySaved = active.totalSubsidySaved != null ? active.totalSubsidySaved : 0;
      document.getElementById("contribSubsidySaved").textContent = `-₹${subsidySaved.toLocaleString()}`;
    }
    if (document.getElementById("contribDiscountPctSub")) {
      document.getElementById("contribDiscountPctSub").textContent = `${tier.discountPct || 0}% Off All Charges`;
    }
    if (document.getElementById("contribNetPayable")) {
      if (amountPaid > 0 && outstanding > 0) {
        document.getElementById("contribNetPayable").innerHTML = `₹${(active.totalNetPayable || 0).toLocaleString()} <div style="font-size:0.68rem; color:#fbbf24; font-weight:600; margin-top:3px;">₹${amountPaid.toLocaleString()} Pre-Paid · <span style="color:#f87171;">₹${outstanding.toLocaleString()} Due</span></div>`;
      } else {
        document.getElementById("contribNetPayable").textContent = `₹${(active.totalNetPayable || 0).toLocaleString()}`;
      }
    }
    const itemizedBody = document.getElementById("contribAdsItemizedTableBody");
    if (itemizedBody) {
      itemizedBody.innerHTML = "";
      const breakdown = active.adBreakdown || active.adsBreakdown || [];
      if (breakdown.length === 0) {
        itemizedBody.innerHTML = `<tr><td colspan="7" style="padding: 12px; text-align: center; color: #94a3b8;">No active ad engagements recorded for this billing cycle yet.</td></tr>`;
      } else {
        breakdown.forEach(item => {
          const tr = document.createElement("tr");
          tr.style.borderBottom = "1px solid rgba(255, 255, 255, 0.05)";
          const itemGross = item.grossCharges != null ? item.grossCharges : (item.grossAdTotal != null ? item.grossAdTotal : ((item.grossHoverCharges || 0) + (item.grossVisitCharges || 0)));
          const itemNet = item.netPayable != null ? item.netPayable : (item.netAdPayable != null ? item.netAdPayable : 0);
          const itemDiscount = item.discountSaved != null ? item.discountSaved : (item.discountAdTotal != null ? item.discountAdTotal : (item.hoverDiscountAmount != null ? item.hoverDiscountAmount : 0));
          const itemSubsidy = item.subsidySaved != null ? item.subsidySaved : (item.subsidyAmount != null ? item.subsidyAmount : 0);
          const itemTitle = item.adTitle || item.title || item.adId || "Campaign";
          const isHouseAd = Boolean(item.isHouseCampaign || item.campaign_kind === "house");
          const kindBadge = isHouseAd ? `<span style="margin-left:5px; font-size:0.64rem; background:rgba(16,185,129,0.2); color:#34d399; padding:1px 5px; border-radius:999px;">House ₹0</span>` : "";
          const totHov = item.totalHovers != null ? item.totalHovers : (item.uniqueHovers != null ? item.uniqueHovers : 0);
          const totVis = item.totalVisits != null ? item.totalVisits : (item.uniqueVisits != null ? item.uniqueVisits : 0);
          const cHov = item.contributorHovers != null ? item.contributorHovers : (item.contribHovers != null ? item.contribHovers : 0);
          const gHov = item.guestHovers != null ? item.guestHovers : 0;
          const cVis = item.contributorVisits != null ? item.contributorVisits : (item.contribVisits != null ? item.contribVisits : 0);
          const gVis = item.guestVisits != null ? item.guestVisits : 0;
          tr.innerHTML = `
            <td style="padding: 6px 8px; font-weight: 600; color: #f8fafc; max-width: 170px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${itemTitle}">
              ${itemTitle}${kindBadge}
            </td>
            <td style="padding: 6px 8px; color: #f59e0b;">
              <strong>${totHov}</strong> <span style="font-size: 0.68rem; color: #94a3b8;">(${cHov}C / ${gHov}G)</span>
            </td>
            <td style="padding: 6px 8px; color: #38bdf8;">
              <strong>${totVis}</strong> <span style="font-size: 0.68rem; color: #94a3b8;">(${cVis}C / ${gVis}G)</span>
            </td>
            <td style="padding: 6px 8px; color: #e2e8f0;">₹${itemGross.toLocaleString()}</td>
            <td style="padding: 6px 8px; color: #10b981;">-₹${itemDiscount.toLocaleString()}</td>
            <td style="padding: 6px 8px; color: #38bdf8;">-₹${itemSubsidy.toLocaleString()}</td>
            <td style="padding: 6px 8px; font-weight: 700; color: #a5b4fc;">₹${itemNet.toLocaleString()}</td>
          `;
          itemizedBody.appendChild(tr);
        });
      }
    }
    const statusSub = document.getElementById("contribPaymentStatusSub");
    if (statusSub) {
      const st = active.status || "Pending";
      if (isCurrentCycle) {
        if (amountPaid > 0 && outstanding > 0) {
          statusSub.textContent = `⚡ Partially Settled (₹${amountPaid} Paid · ₹${outstanding} Accrued)`;
          statusSub.style.color = "#fbbf24";
        } else if (amountPaid > 0 && outstanding === 0) {
          statusSub.textContent = `⚡ Pre-Paid (₹${amountPaid}) · Cycle Active`;
          statusSub.style.color = "#38bdf8";
        } else {
          statusSub.textContent = "⏳ Active Cycle (Accruing Telemetry)";
          statusSub.style.color = "#38bdf8";
        }
      } else {
        if (st === "Paid" || (outstanding <= 0 && (active.totalNetPayable || 0) > 0)) {
          statusSub.textContent = "✅ Paid / Settled";
          statusSub.style.color = "#34d399";
        } else if (st === "Waived") {
          statusSub.textContent = "🎁 Waived Off";
          statusSub.style.color = "#cbd5e1";
        } else if (amountPaid > 0 && outstanding > 0) {
          statusSub.textContent = `⚠️ Partially Paid (₹${amountPaid} Paid · ₹${outstanding} Due)`;
          statusSub.style.color = "#f59e0b";
        } else {
          statusSub.textContent = "⏳ Pending";
          statusSub.style.color = "#f87171";
        }
      }
    }
    const portfolioStats = document.getElementById("contribPortfolioStats");
    if (portfolioStats) {
      portfolioStats.textContent = `${tier.publicResourcesCount || 0} Public Docs · ${tier.assignmentSolutionsCount || 0} Assignment Sols · ${tier.practicalSolutionsCount || 0} Practical Sols`;
    }
  } catch (err) {
    console.warn("Could not load contributor payable ads status:", err);
  }
}
window.loadContributorPayableAds = loadContributorPayableAds;
window.switchContributorBillingMonth = function(month) {
  loadContributorPayableAds(month);
};

window.openFinalizedBillStatementModal = function() {
  const modal = document.getElementById("finalizedBillStatementModal");
  if (!modal) return;
  const data = window.currentSelectedMonetizationData || {};
  const tier = data.tierInfo || {};
  const monthStr = data.month || data.selectedMonth || "Past Cycle";
  const statusStr = data.status || "Pending";

  const cycleSub = document.getElementById("modalStatementCycleSub");
  if (cycleSub) cycleSub.textContent = `Billing Cycle: ${monthStr} • Statement Dispatched on 5th via Email`;

  const badge = document.getElementById("modalStatementStatusBadge");
  if (badge) {
    badge.textContent = statusStr === "Paid" ? "✅ Paid / Settled" : (statusStr === "Waived" ? "🎁 Waived" : "⏳ Pending");
    if (statusStr === "Paid") {
      badge.style.background = "rgba(16,185,129,0.2)";
      badge.style.borderColor = "rgba(16,185,129,0.4)";
      badge.style.color = "#34d399";
    } else if (statusStr === "Waived") {
      badge.style.background = "rgba(139,92,246,0.2)";
      badge.style.borderColor = "rgba(139,92,246,0.4)";
      badge.style.color = "#c4b5fd";
    } else {
      badge.style.background = "rgba(245,158,11,0.2)";
      badge.style.borderColor = "rgba(245,158,11,0.4)";
      badge.style.color = "#fbbf24";
    }
  }

  if (document.getElementById("modalStatementRecipient")) {
    document.getElementById("modalStatementRecipient").textContent = data.contributorName || "Contributor";
  }
  if (document.getElementById("modalStatementEmail")) {
    document.getElementById("modalStatementEmail").textContent = data.contributorEmail || "-";
  }
  if (document.getElementById("modalStatementUid")) {
    document.getElementById("modalStatementUid").textContent = data.contributorUid || "-";
  }
  if (document.getElementById("modalStatementTier")) {
    document.getElementById("modalStatementTier").textContent = `${tier.tierName || "Standard"} (${tier.discountPct || 0}% Discount)`;
  }
  if (document.getElementById("modalStatementGross")) {
    document.getElementById("modalStatementGross").textContent = `₹${(data.totalGrossCharges || 0).toLocaleString()}`;
  }
  if (document.getElementById("modalStatementDiscount")) {
    const disc = data.totalDiscountSaved != null ? data.totalDiscountSaved : (data.totalHoverDiscount || 0);
    document.getElementById("modalStatementDiscount").textContent = `-₹${disc.toLocaleString()}`;
  }
  if (document.getElementById("modalStatementSubsidy")) {
    const sub = data.totalSubsidySaved != null ? data.totalSubsidySaved : 0;
    document.getElementById("modalStatementSubsidy").textContent = `-₹${sub.toLocaleString()}`;
  }
  if (document.getElementById("modalStatementNet")) {
    const amountPaid = typeof data.amountPaid === "number" ? data.amountPaid : (typeof data.inrEquivalent === "number" ? data.inrEquivalent : ((data.coinsPaid || 0) / 800));
    const outstanding = data.outstandingBalance != null ? data.outstandingBalance : Math.max(0, (data.totalNetPayable || 0) - amountPaid);
    if (amountPaid > 0 && outstanding > 0) {
      document.getElementById("modalStatementNet").innerHTML = `₹${(data.totalNetPayable || 0).toLocaleString()} <span style="font-size:0.8rem; font-weight:600; color:#fbbf24;">(₹${amountPaid.toLocaleString()} Paid · ₹${outstanding.toLocaleString()} Due)</span>`;
    } else {
      document.getElementById("modalStatementNet").textContent = `₹${(data.totalNetPayable || 0).toLocaleString()}`;
    }
  }

  // Populate Itemized Ad Breakdown
  const tableBody = document.getElementById("modalStatementTableBody");
  if (tableBody) {
    tableBody.innerHTML = "";
    const list = data.adBreakdown || data.adsBreakdown || [];
    if (list.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="7" style="padding:12px; text-align:center; color:#94a3b8;">No campaign charges in this billing cycle.</td></tr>`;
    } else {
      list.forEach(ad => {
        const itemGross = ad.grossCharges != null ? ad.grossCharges : ((ad.grossHoverCharges || 0) + (ad.grossVisitCharges || 0));
        const itemDiscount = ad.discountSaved != null ? ad.discountSaved : (ad.hoverDiscountAmount || 0);
        const itemSubsidy = ad.subsidySaved != null ? ad.subsidySaved : (ad.subsidyAmount || 0);
        const itemNet = ad.netPayable != null ? ad.netPayable : 0;
        const totHov = ad.totalHovers != null ? ad.totalHovers : 0;
        const totVis = ad.totalVisits != null ? ad.totalVisits : 0;
        const cHov = ad.contributorHovers != null ? ad.contributorHovers : 0;
        const gHov = ad.guestHovers != null ? ad.guestHovers : 0;
        const cVis = ad.contributorVisits != null ? ad.contributorVisits : 0;
        const gVis = ad.guestVisits != null ? ad.guestVisits : 0;
        const row = document.createElement("tr");
        row.style.borderBottom = "1px solid rgba(255,255,255,0.06)";
        row.innerHTML = `
          <td style="padding:6px 10px; font-weight:600; color:#ffffff;">${ad.adTitle || ad.title || ad.adId || "Campaign"}</td>
          <td style="padding:6px 10px; color:#f59e0b;">${totHov} <span style="font-size:0.68rem; color:#94a3b8;">(${cHov}C/${gHov}G)</span></td>
          <td style="padding:6px 10px; color:#38bdf8;">${totVis} <span style="font-size:0.68rem; color:#94a3b8;">(${cVis}C/${gVis}G)</span></td>
          <td style="padding:6px 10px; color:#e2e8f0;">₹${itemGross.toLocaleString()}</td>
          <td style="padding:6px 10px; color:#10b981;">-₹${itemDiscount.toLocaleString()}</td>
          <td style="padding:6px 10px; color:#38bdf8;">-₹${itemSubsidy.toLocaleString()}</td>
          <td style="padding:6px 10px; font-weight:700; color:#a5b4fc;">₹${itemNet.toLocaleString()}</td>
        `;
        tableBody.appendChild(row);
      });
    }
  }

  // Admin Note
  const noteBox = document.getElementById("modalStatementNoteBox");
  const noteText = document.getElementById("modalStatementNoteText");
  if (noteBox && noteText) {
    if (data.note) {
      noteBox.style.display = "block";
      noteText.textContent = data.note;
    } else {
      noteBox.style.display = "none";
    }
  }

  // 60-Day Retention Notice
  const retBox = document.getElementById("modalStatementRetentionBox");
  const retText = document.getElementById("modalStatementRetentionText");
  if (retBox && retText) {
    if (statusStr === "Paid" || statusStr === "Waived" || data.isClearedOrWaived) {
      retBox.style.display = "flex";
      let autoPurgeStr = "";
      if (data.deleteAfterDate) {
        autoPurgeStr = new Date(data.deleteAfterDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
      } else {
        autoPurgeStr = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
      }
      retText.innerHTML = `<strong>60-Day Data Retention Policy:</strong> Marked as <strong>${statusStr}</strong>. In compliance with data protection policies, all records for this cycle will be automatically purged from Firestore on <strong>${autoPurgeStr}</strong> (60 days from settlement).`;
    } else {
      retBox.style.display = "none";
    }
  }

  modal.style.display = "flex";
};

window.closeFinalizedBillStatementModal = function() {
  const modal = document.getElementById("finalizedBillStatementModal");
  if (modal) modal.style.display = "none";
};

window.printFinalizedStatement = function() {
  window.print();
};
function showNativeAdsMonetizationModal() {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'dpg-modal-overlay';
    const tierBadge = document.getElementById('contribTierBadge')?.textContent || '';
    const portfolioStats = document.getElementById('contribPortfolioStats')?.textContent || '';
    overlay.innerHTML = `
      <div class="dpg-modal-box dpg-monetization-modal-box">
        <div style="text-align: center; margin-bottom: 1.2rem;">
          <div style="width: 58px; height: 58px; border-radius: 50%; background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.4); display: inline-flex; align-items: center; justify-content: center; margin-bottom: 0.6rem;">
            <i class="ri-money-dollar-circle-fill" style="font-size: 2.2rem; color: #f59e0b;"></i>
          </div>
          <h3 class="dpg-modal-title" style="margin: 0; font-size: 1.35rem;">Native Ads Monetization Policy</h3>
          <p class="dpg-modal-subtitle" style="font-size: 0.84rem; color: #94a3b8; margin: 4px 0 0 0;">Please review and confirm updated commercial terms before campaign deployment</p>
        </div>

        <div class="dpg-policy-card" style="background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 12px; padding: 12px 14px; margin-bottom: 1rem;">
          <div class="dpg-policy-heading" style="font-size: 0.88rem; font-weight: 700; color: #f8fafc; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
            <i class="ri-scales-3-line" style="color: #6366f1;"></i> Interaction Rates & Rules
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 0.82rem;">
            <div class="dpg-policy-inner" style="background: rgba(0, 0, 0, 0.3); padding: 8px 10px; border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.05);">
              <div class="dpg-policy-label" style="color: #cbd5e1; font-weight: 600;">Genuine Hover (≥ 5s)</div>
              <div style="color: #f59e0b; font-weight: 700; font-size: 1rem; margin: 2px 0;">₹24 <span style="font-size: 0.72rem; color: #94a3b8; font-weight: 400;">(Contrib) / ₹12 (Guest)</span></div>
              <div class="dpg-policy-subtext" style="color: #94a3b8; font-size: 0.74rem;">Continuous 5s dwell required</div>
            </div>
            <div class="dpg-policy-inner" style="background: rgba(0, 0, 0, 0.3); padding: 8px 10px; border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.05);">
              <div class="dpg-policy-label" style="color: #cbd5e1; font-weight: 600;">Genuine Visit</div>
              <div style="color: #f59e0b; font-weight: 700; font-size: 1rem; margin: 2px 0;">₹40 <span style="font-size: 0.72rem; color: #94a3b8; font-weight: 400;">(Contrib) / ₹20 (Guest)</span></div>
              <div class="dpg-policy-subtext" style="color: #94a3b8; font-size: 0.74rem;">Via DPGNotes origin gateway</div>
            </div>
          </div>
        </div>

        <div class="dpg-policy-card dpg-subsidy-card" style="background: rgba(99, 102, 241, 0.06); border: 1px solid rgba(99, 102, 241, 0.25); border-radius: 12px; padding: 10px 14px; margin-bottom: 1rem; font-size: 0.82rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-weight: 700; color: #a5b4fc; display: flex; align-items: center; gap: 5px;">
              <i class="ri-medal-line"></i> Your Portfolio Subsidy:
            </span>
            <span style="font-weight: 700; color: #10b981;">${tierBadge || 'Standard Academic Tier'}</span>
          </div>
          <div class="dpg-policy-desc" style="color: #cbd5e1; font-size: 0.78rem;">
            ${portfolioStats ? `Verified: ${portfolioStats}` : 'Public document uploads and solution guides unlock up to 100% fee waiver.'}
          </div>
        </div>

        <div class="dpg-policy-rules" style="font-size: 0.8rem; color: #94a3b8; line-height: 1.5; margin-bottom: 1.2rem;">
          <ul style="padding-left: 1.2rem; margin: 0;">
            <li style="margin-bottom: 4px;"><strong>Single Engagement Per Month:</strong> Strictly 1 engagement (hover OR click, whichever occurs earlier) per ad per month is billed and recorded. Subsequent entries are rejected.</li>
            <li style="margin-bottom: 4px;"><strong>Strict Portfolio Discount:</strong> Subsidy (20% to 100%) applies to both hover and visit engagements.</li>
            <li style="margin-bottom: 4px;"><strong>Anti-Anomaly Protection:</strong> Rapid clicks/hovers (&lt; 12 hrs gap) purge ad charges and impose a 15-day account flag.</li>
            <li style="margin-bottom: 4px;"><strong>15-Day Payment Window:</strong> Unpaid bills past the 15th of the new month temporarily pause live ads. Study materials &amp; notes always remain 100% safe.</li>
            <li><strong>3-Step Offline Payment:</strong> Request UPI QR/Phone or a concession directly from your dashboard, make payment offline, and email screenshot proof to the admin inboxes.</li>
          </ul>
        </div>

        <div style="text-align: center; margin-bottom: 1.2rem; font-size: 0.82rem;">
          <a href="legal/native-ads-monetization-policy.html" target="_blank" style="color: #a5b4fc; text-decoration: underline; display: inline-flex; align-items: center; gap: 4px; font-weight: 600;">
            <i class="ri-external-link-line"></i> Read Full Native Ads Monetization Policy
          </a>
        </div>

        <div class="dpg-confirm-actions" style="margin-top: 0.5rem; display: flex; gap: 10px;">
          <button type="button" class="dpg-modal-btn cancel" id="dpgPolicyCancelBtn" style="flex: 1;">Cancel &amp; Edit Ad</button>
          <button type="button" class="dpg-modal-btn" id="dpgPolicyAcceptBtn" style="flex: 1.4; background: linear-gradient(135deg, #f59e0b, #d97706); box-shadow: 0 4px 14px rgba(245, 158, 11, 0.35);">
            <i class="ri-check-line"></i> Accept &amp; Submit Ad
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('active'));
    const cancelBtn = overlay.querySelector('#dpgPolicyCancelBtn');
    const acceptBtn = overlay.querySelector('#dpgPolicyAcceptBtn');
    const finish = (result) => {
      overlay.classList.remove('active');
      setTimeout(() => {
        overlay.remove();
        resolve(result);
      }, 300);
    };
    cancelBtn.addEventListener('click', () => finish(false));
    acceptBtn.addEventListener('click', () => finish(true));
  });
}
window.openRequestPaymentModal = function() {
  const modal = document.getElementById("requestPaymentModal");
  if (!modal) return;
  modal.style.display = "flex";
  const fb = document.getElementById("reqPayFeedback");
  if (fb) { fb.style.display = "none"; fb.textContent = ""; }
  const phoneInput = document.getElementById("reqPayPhone");
  if (phoneInput && !phoneInput.value) {
    const savedPhone = localStorage.getItem("dpg_user_phone") || "";
    if (savedPhone) phoneInput.value = savedPhone;
  }

  // Populate DPG Coins Settlement Card
  const coinFb = document.getElementById("coinPayFeedback");
  if (coinFb) { coinFb.style.display = "none"; coinFb.textContent = ""; }

  const storedCoins = parseInt(localStorage.getItem("dpg_user_coins_balance") || "0", 10);
  const walletBadge = document.getElementById("contribCoinsWalletBadge");
  if (walletBadge) {
    walletBadge.textContent = `${storedCoins.toLocaleString()} DPGCoins`;
    walletBadge.style.color = storedCoins < 0 ? "#f87171" : "";
  }

  const monData = window.currentSelectedMonetizationData || {};
  const active = monData.activeMonetization || monData;
  const currentMonthStr = monData.currentMonth || new Date().toISOString().substring(0, 7);
  const selectedMonth = monData.selectedMonth || active.month || currentMonthStr;
  const isCurrentActive = Boolean(!monData.isFinalized && selectedMonth === currentMonthStr && !active.billingCycleFinalized && !active.isLocked);
  const totalNet = active.totalNetPayable || 0;
  const amountPaid = typeof active.amountPaid === "number" ? active.amountPaid : (typeof active.inrEquivalent === "number" ? active.inrEquivalent : ((active.coinsPaid || 0) / 800));
  const outstanding = active.outstandingBalance != null ? active.outstandingBalance : Math.max(0, totalNet - amountPaid);
  const isSettled = !isCurrentActive && (active.isClearedOrWaived || active.status === "Paid" || active.status === "Waived" || (totalNet > 0 && outstanding <= 0));
  const requiredCoins = Math.round(outstanding * 800);

  const inrSpan = document.getElementById("coinPayInrAmt");
  const coinsSpan = document.getElementById("coinPayCoinsAmt");
  const payBtn = document.getElementById("payWithCoinsBtn");

  if (isCurrentActive) {
    if (inrSpan) inrSpan.textContent = `₹${totalNet.toLocaleString()} (Active)`;
    if (coinsSpan) coinsSpan.textContent = `${Math.round(outstanding * 800).toLocaleString()} DPGCoins (On 5th)`;
    if (payBtn) {
      payBtn.disabled = true;
      payBtn.style.opacity = "0.5";
      payBtn.style.cursor = "not-allowed";
      payBtn.innerHTML = `<i class="ri-lock-2-line"></i> Locked During Active Cycle`;
    }
    if (coinFb) {
      coinFb.style.display = "block";
      coinFb.style.background = "rgba(14,165,233,0.14)";
      coinFb.style.border = "1px solid rgba(14,165,233,0.35)";
      coinFb.style.color = "#7dd3fc";
      if (amountPaid > 0) {
        coinFb.innerHTML = `<i class="ri-shield-check-line" style="color:#38bdf8;"></i> <strong>Active Cycle In Progress (Reconciliation Active):</strong> You previously pre-paid ₹${amountPaid.toLocaleString()} (${Math.round(amountPaid * 800).toLocaleString()} coins). Current cycle charges have accrued to ₹${totalNet.toLocaleString()}, leaving an unbilled difference of ₹${outstanding.toLocaleString()}. Payment with DPGCoins unlocks upon cycle finalization on the 5th, where your ₹${amountPaid.toLocaleString()} credit will automatically apply and you will only settle the remaining ₹${outstanding.toLocaleString()} difference.`;
      } else {
        coinFb.innerHTML = `<i class="ri-time-line" style="color:#38bdf8;"></i> <strong>Active Cycle In Progress:</strong> Payment with DPGCoins is disabled until the current monthly cycle concludes and finalizes on the 5th. Real-time rates reflect strict single-engagement & subsidy telemetry until month closing. Previous finalized cycle bills remain immediately payable with DPGCoins.`;
      }
    }
  } else {
    // Previous or Finalized Cycle
    if (inrSpan) inrSpan.textContent = `₹${outstanding.toLocaleString()}`;
    if (coinsSpan) coinsSpan.textContent = `${requiredCoins.toLocaleString()} DPGCoins`;
    if (payBtn) {
      if (isSettled || outstanding <= 0) {
        payBtn.disabled = true;
        payBtn.style.opacity = "0.5";
        payBtn.style.cursor = "not-allowed";
        payBtn.innerHTML = `<i class="ri-checkbox-circle-line"></i> Already Settled`;
      } else if (storedCoins < requiredCoins) {
        payBtn.disabled = true;
        payBtn.style.opacity = "0.6";
        payBtn.style.cursor = "not-allowed";
        payBtn.innerHTML = `<i class="ri-error-warning-line"></i> Insufficient Coins (${(requiredCoins - storedCoins).toLocaleString()} needed)`;
      } else {
        payBtn.disabled = false;
        payBtn.style.opacity = "1";
        payBtn.style.cursor = "pointer";
        payBtn.innerHTML = `<i class="ri-flashlight-line"></i> Pay & Settle Instantly`;
        if (amountPaid > 0 && coinFb) {
          coinFb.style.display = "block";
          coinFb.style.background = "rgba(16,185,129,0.15)";
          coinFb.style.border = "1px solid rgba(16,185,129,0.35)";
          coinFb.style.color = "#34d399";
          coinFb.innerHTML = `✓ Prior payment of ₹${amountPaid.toLocaleString()} credited! Only outstanding balance of ₹${outstanding.toLocaleString()} (${requiredCoins.toLocaleString()} coins) is billed for settlement.`;
        }
      }
    }
  }
};

window.payAdsBillWithCoins = async function() {
  const payBtn = document.getElementById("payWithCoinsBtn");
  const coinFb = document.getElementById("coinPayFeedback");
  const monData = window.currentSelectedMonetizationData || {};
  const active = monData.activeMonetization || monData;
  const currentMonthStr = monData.currentMonth || new Date().toISOString().substring(0, 7);
  const selectedMonth = monData.selectedMonth || active.month || currentMonthStr;
  const isCurrentActive = Boolean(!monData.isFinalized && selectedMonth === currentMonthStr && !active.billingCycleFinalized && !active.isLocked);

  if (isCurrentActive) {
    if (coinFb) {
      coinFb.style.display = "block";
      coinFb.style.background = "rgba(239,68,68,0.15)";
      coinFb.style.color = "#f87171";
      coinFb.textContent = "Payment with DPGCoins is disabled while the current monthly cycle is active. Payment unlocks once the cycle closes and finalizes on the 5th.";
    }
    return;
  }

  const totalNet = active.totalNetPayable || 0;
  const amountPaid = typeof active.amountPaid === "number" ? active.amountPaid : (typeof active.inrEquivalent === "number" ? active.inrEquivalent : ((active.coinsPaid || 0) / 800));
  const outstanding = active.outstandingBalance != null ? active.outstandingBalance : Math.max(0, totalNet - amountPaid);
  const month = active.month || selectedMonth;
  const storedCoins = parseInt(localStorage.getItem("dpg_user_coins_balance") || "0", 10);
  const requiredCoins = Math.round(outstanding * 800);

  if (outstanding <= 0) {
    if (coinFb) {
      coinFb.style.display = "block";
      coinFb.style.background = "rgba(16,185,129,0.15)";
      coinFb.style.color = "#34d399";
      coinFb.textContent = "Outstanding balance is ₹0. No payment required.";
    }
    return;
  }
  if (storedCoins < requiredCoins) {
    if (coinFb) {
      coinFb.style.display = "block";
      coinFb.style.background = "rgba(239,68,68,0.15)";
      coinFb.style.color = "#f87171";
      coinFb.textContent = `Insufficient DPG Coins. You need ${requiredCoins.toLocaleString()} coins, but have ${storedCoins.toLocaleString()} coins. Earn coins by answering quizzes in Study Hub!`;
    }
    return;
  }

  const activeUserRaw = localStorage.getItem("dpgActiveUser");
  const activeUserObj = activeUserRaw ? JSON.parse(activeUserRaw) : {};
  const user = (typeof currentUser !== 'undefined' && currentUser) || (typeof auth !== 'undefined' && auth.currentUser) || window.currentUser;
  const uid = (user && user.uid) || localStorage.getItem("dpgActiveUserUid") || activeUserObj.uid || localStorage.getItem("dpg_contributor_uid") || "";
  const email = (user && user.email) || localStorage.getItem("dpgActiveUserEmail") || activeUserObj.email || localStorage.getItem("dpg_contributor_email") || "";
  const name = (user && user.displayName) || localStorage.getItem("dpgActiveUserName") || activeUserObj.name || (email ? email.split("@")[0] : "Contributor");

  if (!uid) {
    if (coinFb) {
      coinFb.style.display = "block";
      coinFb.style.background = "rgba(239,68,68,0.15)";
      coinFb.style.color = "#f87171";
      coinFb.textContent = "Please sign in to your Contributor account to pay with DPG Coins.";
    }
    return;
  }

  if (payBtn) {
    payBtn.disabled = true;
    payBtn.innerHTML = `<i class="ri-loader-4-line ri-spin"></i> Processing Settlement...`;
  }

  try {
    const baseUrl = (typeof window.API_BASE_URL === "string" && window.API_BASE_URL && window.API_BASE_URL !== "undefined")
      ? window.API_BASE_URL.replace(/\/+$/, "")
      : (window.RENDER_BACKEND_URL || "https://dpgnotes.onrender.com").replace(/\/+$/, "");
    const res = await fetch(`${baseUrl}/api/ads/pay-with-coins`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contributorId: uid,
        contributorEmail: email,
        contributorName: name,
        month,
        userCoinsBalance: storedCoins
      })
    });
    const data = await res.json();
    if (data && data.success) {
      const newBal = (data.newCoinsBalance != null) ? data.newCoinsBalance : (storedCoins - requiredCoins);
      localStorage.setItem("dpg_user_coins_balance", String(newBal));
      const walletBadge = document.getElementById("contribCoinsWalletBadge");
      if (walletBadge) {
        walletBadge.textContent = `${newBal.toLocaleString()} DPGCoins`;
        walletBadge.style.color = newBal < 0 ? "#f87171" : "";
      }

      if (coinFb) {
        coinFb.style.display = "block";
        coinFb.style.background = "rgba(16,185,129,0.18)";
        coinFb.style.border = "1px solid rgba(16,185,129,0.4)";
        coinFb.style.color = "#34d399";
        coinFb.innerHTML = `✓ <strong>Bill Settled!</strong> Cycle ${month} (₹${outstanding.toLocaleString()}${amountPaid > 0 ? ` of ₹${totalNet.toLocaleString()}` : ''}) paid with ${requiredCoins.toLocaleString()} DPGCoins. Transferred to <code>its.akshatnetworkhub23@gmail.com</code>.`;
      }
      if (payBtn) {
        payBtn.innerHTML = `✓ Settled with Coins`;
        payBtn.style.background = "#10b981";
      }

      if (typeof window.loadContributorPayableAds === "function") {
        setTimeout(() => {
          window.loadContributorPayableAds(month);
        }, 1200);
      }
      setTimeout(() => {
        window.closeRequestPaymentModal();
      }, 4000);
    } else {
      if (coinFb) {
        coinFb.style.display = "block";
        coinFb.style.background = "rgba(239,68,68,0.15)";
        coinFb.style.border = "1px solid rgba(239,68,68,0.4)";
        coinFb.style.color = "#f87171";
        coinFb.textContent = data.error || "Payment failed. Please try again or use UPI.";
      }
      if (payBtn) {
        payBtn.disabled = false;
        payBtn.innerHTML = `<i class="ri-flashlight-line"></i> Pay & Settle Instantly`;
      }
    }
  } catch (err) {
    console.error("Coin payment error:", err);
    if (coinFb) {
      coinFb.style.display = "block";
      coinFb.style.background = "rgba(239,68,68,0.15)";
      coinFb.style.color = "#f87171";
      coinFb.textContent = "Network error. Please try again or use UPI.";
    }
    if (payBtn) {
      payBtn.disabled = false;
      payBtn.innerHTML = `<i class="ri-flashlight-line"></i> Pay & Settle Instantly`;
    }
  }
};
window.closeRequestPaymentModal = function() {
  const modal = document.getElementById("requestPaymentModal");
  if (modal) modal.style.display = "none";
};
window.submitPaymentDetailsRequest = async function(e) {
  if (e) e.preventDefault();
  const reqType = document.getElementById("reqPayType")?.value || "payment_details";
  const contactPhone = document.getElementById("reqPayPhone")?.value?.trim() || "";
  const message = document.getElementById("reqPayMessage")?.value?.trim() || "";
  const submitBtn = document.getElementById("reqPaySubmitBtn");
  const fb = document.getElementById("reqPayFeedback");
  if (!contactPhone) {
    if (fb) {
      fb.style.display = "block";
      fb.style.background = "rgba(239,68,68,0.15)";
      fb.style.border = "1px solid rgba(239,68,68,0.4)";
      fb.style.color = "#f87171";
      fb.textContent = "Please enter your contact / WhatsApp number.";
    }
    return;
  }
  const activeUserRaw = localStorage.getItem("dpgActiveUser");
  const activeUserObj = activeUserRaw ? JSON.parse(activeUserRaw) : {};
  const user = (typeof currentUser !== 'undefined' && currentUser) || (typeof auth !== 'undefined' && auth.currentUser) || window.currentUser;
  const uid = (user && user.uid) || localStorage.getItem("dpgActiveUserUid") || activeUserObj.uid || localStorage.getItem("dpg_contributor_uid") || "";
  const email = (user && user.email) || localStorage.getItem("dpgActiveUserEmail") || activeUserObj.email || localStorage.getItem("dpg_contributor_email") || "";
  const name = (user && user.displayName) || localStorage.getItem("dpgActiveUserName") || activeUserObj.name || (email ? email.split("@")[0] : "Contributor");
  const monthRaw = document.getElementById("contribBillingCycleText")?.textContent || "";
  const month = monthRaw.replace("Active Billing Cycle:", "").trim() || new Date().toISOString().substring(0, 7);
  if (!uid || !email) {
    if (fb) {
      fb.style.display = "block";
      fb.style.background = "rgba(239,68,68,0.15)";
      fb.style.border = "1px solid rgba(239,68,68,0.4)";
      fb.style.color = "#f87171";
      fb.textContent = "Please ensure you are signed in to your Contributor account before submitting a request.";
    }
    return;
  }
  try {
    localStorage.setItem("dpg_user_phone", contactPhone);
  } catch(e) {}
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<i class="ri-loader-4-line ri-spin"></i> Sending Request...`;
  }
  try {
    const baseUrl = (typeof window.API_BASE_URL === "string" && window.API_BASE_URL && window.API_BASE_URL !== "undefined")
      ? window.API_BASE_URL.replace(/\/+$/, "")
      : (window.RENDER_BACKEND_URL || "https://dpgnotes.onrender.com").replace(/\/+$/, "");
    const res = await fetch(`${baseUrl}/api/ads/request-payment-details`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contributorId: uid,
        contributorName: name,
        contributorEmail: email,
        contactPhone,
        month,
        requestType: reqType,
        message
      })
    });
    const data = await res.json();
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<i class="ri-mail-send-line"></i> Send Request via System Email`;
    }
    if (data && data.success) {
      if (fb) {
        fb.style.display = "block";
        fb.style.background = "rgba(16,185,129,0.15)";
        fb.style.border = "1px solid rgba(16,185,129,0.4)";
        fb.style.color = "#34d399";
        fb.innerHTML = `✓ <strong>Request Sent!</strong> Instructions emailed to <strong>${email}</strong>. Official UPI phone: <strong>9953854901</strong> & UPI ID: <code>9953854901@ybl</code>.`;
      }
      setTimeout(() => {
        window.closeRequestPaymentModal();
      }, 5000);
    } else {
      if (fb) {
        fb.style.display = "block";
        fb.style.background = "rgba(239,68,68,0.15)";
        fb.style.border = "1px solid rgba(239,68,68,0.4)";
        fb.style.color = "#f87171";
        fb.textContent = data.error || "Failed to submit request. Please email akshatpsd2005@gmail.com directly.";
      }
    }
  } catch(err) {
    console.error("Payment request submission error:", err);
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<i class="ri-mail-send-line"></i> Send Request via System Email`;
    }
    if (fb) {
      fb.style.display = "block";
      fb.style.background = "rgba(239,68,68,0.15)";
      fb.style.border = "1px solid rgba(239,68,68,0.4)";
      fb.style.color = "#f87171";
      fb.textContent = "Network error while submitting request. Please email akshatpsd2005@gmail.com directly.";
    }
  }
};
let isAdSubmitting = false;
const adForm = document.getElementById("uploadAdForm");
if (adForm) {
  const titleInput = document.getElementById("adTitle");
  if (titleInput) {
    titleInput.addEventListener("input", function() {
      const datalist = document.getElementById("contributorResourceTitles");
      if (!datalist) return;
      const matchingOpt = Array.from(datalist.options).find(o => o.value === this.value);
      if (matchingOpt) {
        if (matchingOpt.dataset.desc) document.getElementById("adDesc").value = matchingOpt.dataset.desc;
        if (matchingOpt.dataset.tags) document.getElementById("adTags").value = matchingOpt.dataset.tags;
        if (matchingOpt.dataset.id) {
          const vUrl = `https://dpgnotes.web.app/dpgnotes-pdf-viewer.html?resourceID=${matchingOpt.dataset.id}&pdf=${encodeURIComponent(matchingOpt.dataset.pdfurl || '')}&title=${encodeURIComponent(matchingOpt.value)}`;
          document.getElementById("adTargetLink").value = vUrl;
        }
      }
    });
  }
  adForm.addEventListener("submit", async function(e) {
    e.preventDefault();
    if (isAdSubmitting) return;
    if (!adForm.checkValidity()) {
      adForm.reportValidity();
      return;
    }
    const policyAccepted = await showNativeAdsMonetizationModal();
    if (!policyAccepted) {
      return;
    }
    isAdSubmitting = true;
    const btn = document.getElementById("submitAdBtn");
    btn.disabled = true;
    btn.innerHTML = `<i class="ri-loader-4-line spin-icon"></i> Submitting Ad...`;
    try {
      const platformSelectVal = document.getElementById("adPlatformSelect")?.value || "dpgnotes_resource";
      let platform = "dpgnotes";
      let adCategory = "resource";
      if (platformSelectVal === "linkedin_post") { platform = "linkedin"; adCategory = "post"; }
      else if (platformSelectVal === "linkedin_blog") { platform = "linkedin"; adCategory = "blog"; }
      else if (platformSelectVal === "medium_story") { platform = "medium"; adCategory = "story"; }
      else if (platformSelectVal === "github_repo") { platform = "github"; adCategory = "repo"; }
      else if (platformSelectVal === "youtube_video") { platform = "youtube"; adCategory = "video"; }
      const title = document.getElementById("adTitle").value.trim();
      const description = document.getElementById("adDesc").value.trim();
      const tagsStr = document.getElementById("adTags").value.trim();
      const thumbnailUrl = document.getElementById("adThumbnailUrl").value.trim();
      const targetLink = document.getElementById("adTargetLink").value.trim();
      const videoUrl = document.getElementById("adVideoUrl")?.value.trim() || "";
      let targetPlacement = ["header", "footer"];
      if (platform === "medium" && thumbnailUrl) {
        targetPlacement = ["sidebar", "feed", "main", "header", "footer"];
      } else if (thumbnailUrl && videoUrl) {
        targetPlacement = ["feed", "main", "sidebar", "header", "footer"];
      } else if (thumbnailUrl) {
        targetPlacement = ["sidebar", "header", "footer", "feed"];
      }
      const tags = tagsStr.split(',').map(t => t.trim()).filter(Boolean);
      const apiBase = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
      const res = await fetch(apiBase + '/api/ads/submit-with-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          targetLink,
          platform,
          category: adCategory,
          tags,
          thumbnailUrl,
          videoUrl,
          userEmail: currentUser ? currentUser.email : "contributor@dpgnotes.app",
          userName: currentUser ? (currentUser.displayName || "Contributor") : "Contributor",
          userId: currentUser ? currentUser.uid : "anonymous"
        })
      });
      const resJson = await res.json();
      if (!res.ok) throw new Error(resJson.error || "Submission failed");
      if (window.customAlert) {
        await window.customAlert(`Ad campaign (${platform.toUpperCase()} ${adCategory.toUpperCase()}) submitted successfully! It is now pending Administrator review and approval. Once approved, your ad campaign will be published live.`, { title: "Ad Submitted for Approval 🚀" });
      } else {
        alert(`Ad campaign (${platform.toUpperCase()} ${adCategory.toUpperCase()}) submitted successfully!\n\nStatus: Pending Administrator Approval\n\nYour ad will go live once approved by an Administrator.`);
      }
      adForm.reset();
      updateAdFormFields();
      const fileNameSpan = document.getElementById("adThumbnailFileName");
      if (fileNameSpan) fileNameSpan.textContent = "No image selected";
      const progressContainer = document.getElementById("adUploadProgressContainer");
      if (progressContainer) progressContainer.style.display = "none";
    } catch(err) {
      console.error("Submit Ad error:", err);
      if (window.customAlert) {
        await window.customAlert("Failed submitting ad: " + err.message, { title: "Submission Error", isDanger: true });
      } else {
        alert("Failed submitting ad: " + err.message);
      }
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<i class="ri-rocket-line"></i> Submit Ad Campaign for Admin Approval`;
      isAdSubmitting = false;
    }
  });
}
window.currentVerificationWebsiteId = null;
window.handleWebsiteSubmit = async function(e) {
  if (e) e.preventDefault();
  const urlInput = document.getElementById("contributorWebsiteUrl");
  const btn = document.getElementById("submitWebsiteBtn");
  if (!urlInput || !urlInput.value) return;
  const targetUrl = urlInput.value.trim();
  const apiBase = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
  try {
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<i class="ri-loader-4-line ri-spin"></i> Crawling Source Code...`;
    }
    const user = currentUser || auth.currentUser;
    const reqBody = JSON.stringify({
      url: targetUrl,
      contributorUid: user ? user.uid : 'guest',
      contributorEmail: user ? user.email : 'guest@dpgnotes.app',
      contributorName: user ? (user.displayName || 'Contributor') : 'Contributor',
      contributorAvatar: user ? (user.photoURL || '') : ''
    });
    let res = await fetch(`${apiBase}/api/website/submit-site`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: reqBody
    });
    if (!res.ok && res.status === 404) {
      res = await fetch(`${apiBase}/submit-site`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: reqBody
      });
    }
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || "Failed submitting website");
    window.currentVerificationWebsiteId = data.websiteId;
    window.openWebsiteVerificationModal(data.websiteId);
    urlInput.value = "";
    window.loadContributorWebsites();
  } catch(err) {
    console.error("handleWebsiteSubmit error:", err);
    if (window.customAlert) {
      await window.customAlert(err.message, { title: "Crawler Error", isDanger: true });
    } else {
      alert("Error: " + err.message);
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i class="ri-search-eye-line"></i> Crawl & Submit Site`;
    }
  }
};
window.openWebsiteVerificationModal = function(websiteId) {
  window.currentVerificationWebsiteId = websiteId;
  const user = currentUser || auth.currentUser;
  const cUid = user ? user.uid : 'guest';
  const metaEl = document.getElementById("verificationMetaTagCode");
  const scriptEl = document.getElementById("verificationScriptCode");
  if (metaEl) {
    metaEl.textContent = `<meta name="dpg-notes-verification-tag" content="${websiteId}">`;
  }
  if (scriptEl) {
    scriptEl.textContent = `<script src="https://dpgnotes.web.app/track-init.js?referer-to=${websiteId}&used-by=${cUid}" defer></script>`;
  }
  const modal = document.getElementById("websiteVerificationModal");
  if (modal) modal.style.display = "flex";
};
window.copyVerificationCode = function(elementId) {
  const el = document.getElementById(elementId);
  if (!el) return;
  navigator.clipboard.writeText(el.textContent).then(() => {
    if (window.customAlert) {
      window.customAlert("Verification code snippet copied to clipboard!", { title: "Copied to Clipboard 📋" });
    } else {
      alert("Copied to clipboard!");
    }
  }).catch(() => {});
};
window.copyBothVerificationCodes = function() {
  const metaEl = document.getElementById("verificationMetaTagCode");
  const scriptEl = document.getElementById("verificationScriptCode");
  if (!metaEl || !scriptEl) return;
  const combined = `${metaEl.textContent}\n${scriptEl.textContent}`;
  navigator.clipboard.writeText(combined).then(() => {
    if (window.customAlert) {
      window.customAlert("Both Meta & Script tags copied to clipboard! Paste inside your HTML <head> section.", { title: "Both Tags Copied 📋" });
    } else {
      alert("Both tags copied to clipboard!");
    }
  }).catch(() => {});
};
window.runMetaTagVerification = async function() {
  const websiteId = window.currentVerificationWebsiteId;
  if (!websiteId) return;
  const btn = document.getElementById("verifyMetaTagBtn");
  const apiBase = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
  try {
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<i class="ri-loader-4-line ri-spin"></i> Checking Head Tags Live...`;
    }
    const res = await fetch(`${apiBase}/api/website/verify-meta`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ websiteId })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || "Meta tag verification failed.");
    if (window.customAlert) {
      await window.customAlert(data.message || "Meta tag verified successfully!", { title: "Verification Successful! ✅" });
    } else {
      alert(data.message || "Meta tag verified successfully!");
    }
    document.getElementById("websiteVerificationModal").style.display = "none";
    window.loadContributorWebsites();
  } catch(err) {
    console.error("runMetaTagVerification error:", err);
    if (window.customAlert) {
      await window.customAlert(err.message, { title: "Verification Failed ❌", isDanger: true });
    } else {
      alert("Verification Failed: " + err.message);
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i class="ri-refresh-line"></i> Verify Meta Tag Live`;
    }
  }
};
window.loadContributorWebsites = async function() {
  const tbody = document.getElementById("contributorWebsitesTableBody");
  if (!tbody) return;
  const user = currentUser || auth.currentUser;
  if (!user) return;
  const apiBase = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
  try {
    const res = await fetch(`${apiBase}/api/website/contributor-sites?uid=${user.uid}`);
    if (!res.ok) throw new Error("Failed fetching websites");
    const data = await res.json();
    const sites = data.websites || [];
    if (sites.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="padding:1.5rem; text-align:center; color:var(--text-muted);">No websites registered yet. Submit your website URL above!</td></tr>`;
      return;
    }
    tbody.innerHTML = "";
    sites.forEach(s => {
      const tr = document.createElement("tr");
      tr.className = "manage-res-row";
      const isVerified = s.status === 'Verified' || s.status === 'Approved' || s.status === 'Verified & Active';
      const statusBadge = isVerified ?
        `<span style="background:rgba(16,185,129,0.2); color:#34d399; padding:2px 8px; border-radius:6px; font-weight:700; font-size:0.75rem;">Verified & Active</span>` :
        `<span style="background:rgba(245,158,11,0.2); color:#f59e0b; padding:2px 8px; border-radius:6px; font-weight:700; font-size:0.75rem;">Pending Meta Verification</span>`;
      const favicon = s.iconUrl ? `<img src="${s.iconUrl}" style="width:16px; height:16px; vertical-align:middle; margin-right:6px; border-radius:3px;">` : `<i class="ri-global-line" style="color:#38bdf8; margin-right:6px;"></i>`;
      tr.innerHTML = `
        <td style="padding:0.75rem 0.9rem; font-weight:700; color:white;">
          ${favicon} ${s.title || 'Untitled Website'}
        </td>
        <td style="padding:0.75rem 0.9rem;">
          <a href="${s.url}" target="_blank" style="color:#60a5fa; text-decoration:none; font-size:0.85rem;">${s.url} <i class="ri-external-link-line"></i></a>
        </td>
        <td style="padding:0.75rem 0.9rem;">${statusBadge}</td>
        <td style="padding:0.75rem 0.9rem; color:#94a3b8; font-size:0.8rem;">${s.createdAt ? new Date(s.createdAt).toLocaleDateString() : 'Recent'}</td>
        <td style="padding:0.75rem 0.9rem; text-align:center;">
          <button onclick="window.openWebsiteVerificationModal('${s.id}')" style="background:rgba(99,102,241,0.2); border:1px solid rgba(99,102,241,0.4); color:#a5b4fc; padding:4px 10px; border-radius:6px; font-size:0.78rem; font-weight:600; cursor:pointer; margin-right:6px;">
            ⚡ Verification Steps
          </button>
          <button onclick="window.deleteContributorWebsite('${s.id}')" style="background:rgba(239,68,68,0.15); border:1px solid rgba(239,68,68,0.3); color:#ef4444; padding:4px 8px; border-radius:6px; font-size:0.78rem; font-weight:600; cursor:pointer;">
            <i class="ri-delete-bin-line"></i> Delete
          </button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch(e) {
    console.warn("loadContributorWebsites error:", e);
  }
};
window.deleteContributorWebsite = async function(siteId) {
  if (!confirm("Are you sure you want to delete this registered website?")) return;
  const apiBase = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
  try {
    const res = await fetch(`${apiBase}/api/website/delete-site`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ websiteId: siteId })
    });
    if (!res.ok) throw new Error("Delete failed");
    window.loadContributorWebsites();
  } catch(err) {
    alert("Delete error: " + err.message);
  }
};
document.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => window.loadContributorWebsites(), 1200);
});
async function getNextYtVideoId() {
  try {
    let maxNum = 0;
    const snap = await getDocs(collection(db, "videos"));
    snap.forEach(d => {
      const vidId = d.id || d.data().id || "";
      const m = vidId.match(/^yt-(\d+)$/i);
      if (m) {
        const num = parseInt(m[1], 10);
        if (num > maxNum) maxNum = num;
      }
    });
    return `yt-${String(maxNum + 1).padStart(3, '0')}`;
  } catch (err) {
    console.warn("Error calculating next video ID:", err);
    return `yt-001`;
  }
}
async function loadYtVideosData() {
  const tbody = document.getElementById("myVideosTableBody");
  const idInput = document.getElementById("ytVideoIdInput");
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="6" style="padding:2rem; text-align:center; color:var(--text-muted);">Loading your submitted videos...</td></tr>`;
  try {
    const snap = await getDocs(query(collection(db, "videos"), limit(150)));
    if (idInput) {
      let maxNum = 0;
      snap.forEach(d => {
        const vidId = d.id || d.data().id || "";
        const m = vidId.match(/^yt-(\d+)$/i);
        if (m) {
          const num = parseInt(m[1], 10);
          if (num > maxNum) maxNum = num;
        }
      });
      idInput.value = `yt-${String(maxNum + 1).padStart(3, '0')}`;
    }
    if (!currentUser) {
      tbody.innerHTML = `<tr><td colspan="6" style="padding:2rem; text-align:center; color:var(--text-muted);">Please sign in to view your video submissions.</td></tr>`;
      return;
    }
    const myVideos = [];
    snap.forEach(d => {
      const data = d.data();
      if (data.uploaderUid === currentUser.uid || (!data.uploaderUid && currentUser.uid === 'CCoQSLFfzWf4NGF6zox3tO399Xg1')) {
        myVideos.push({ id: d.id, ...data });
      }
    });
    if (myVideos.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="padding:2.5rem; text-align:center; color:var(--text-muted);">You have not submitted any academic video references yet. Use the form above to submit your first video.</td></tr>`;
      return;
    }
    tbody.innerHTML = "";
    myVideos.forEach(v => {
      const status = (v.status || 'pending').toLowerCase();
      let statusBadge = `<span style="background:rgba(234,179,8,0.15); color:#facc15; border:1px solid rgba(234,179,8,0.3); padding:3px 8px; border-radius:6px; font-weight:700; font-size:0.75rem;"><i class="ri-time-line"></i> Pending Approval</span>`;
      if (status === 'approved') {
        statusBadge = `<span style="background:rgba(16,185,129,0.15); color:#34d399; border:1px solid rgba(16,185,129,0.3); padding:3px 8px; border-radius:6px; font-weight:700; font-size:0.75rem;"><i class="ri-checkbox-circle-line"></i> Approved</span>`;
      } else if (status === 'blocked' || status === 'rejected') {
        statusBadge = `<span style="background:rgba(239,68,68,0.15); color:#f87171; border:1px solid rgba(239,68,68,0.3); padding:3px 8px; border-radius:6px; font-weight:700; font-size:0.75rem;"><i class="ri-close-circle-line"></i> ${status.toUpperCase()}</span>`;
      }
      const totalViews = Number(v.views) || 0;
      const totalLikes = Array.isArray(v.likes) ? v.likes.length : (Number(v.likes) || 0);
      const totalShares = Number(v.shares) || 0;
      const tr = document.createElement("tr");
      tr.style.borderBottom = "1px solid var(--border)";
      tr.innerHTML = `
        <td style="padding:12px; font-family:'Fira Code', monospace; font-weight:700; color:#a5b4fc; white-space:nowrap;">${v.id}</td>
        <td style="padding:12px; font-weight:600; color:#fff; min-width:160px; word-break:break-word;">${escapeHtml(v.title || 'Untitled')}</td>
        <td style="padding:12px; color:var(--text-muted); min-width:120px; word-break:break-word;">${escapeHtml(v.source || 'Akshat Network Hub')}</td>
        <td style="padding:12px; white-space:nowrap;">${statusBadge}</td>
        <td style="padding:12px; font-size:0.8rem; color:var(--text-muted); white-space:nowrap;">
          <span title="Views"><i class="ri-eye-line"></i> ${totalViews}</span> &bull; 
          <span title="Likes"><i class="ri-heart-3-line"></i> ${totalLikes}</span> &bull; 
          <span title="Shares"><i class="ri-share-forward-line"></i> ${totalShares}</span>
        </td>
        <td style="padding:12px; text-align:right; white-space:nowrap;">
          <div style="display:inline-flex; gap:6px;">
            <a href="dpgnotes-video.html?id=${encodeURIComponent(v.id)}" target="_blank" style="padding:4px 10px; border-radius:6px; background:rgba(99,102,241,0.2); border:1px solid rgba(99,102,241,0.4); color:#a5b4fc; text-decoration:none; font-size:0.78rem; font-weight:600; display:inline-flex; align-items:center; gap:4px;">
              <i class="ri-play-circle-line"></i> Preview
            </a>
            <button type="button" onclick="window.shareContributorVideo('${v.id}', '${escapeHtml(v.title || 'Video')}')" style="padding:4px 10px; border-radius:6px; background:rgba(255,255,255,0.06); border:1px solid var(--border); color:#fff; font-size:0.78rem; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:4px;">
              <i class="ri-share-forward-line"></i> Share
            </button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
    const countEl = document.getElementById("ytVideosCount");
    if (countEl) countEl.textContent = `${myVideos.length} video${myVideos.length === 1 ? '' : 's'}`;
  } catch (err) {
    console.error("loadYtVideosData error:", err);
    tbody.innerHTML = `<tr><td colspan="6" style="padding:2rem; text-align:center; color:#ef4444;">Failed to load videos: ${err.message}</td></tr>`;
  }
}
window.loadYtVideosData = loadYtVideosData;
window.shareContributorVideo = async function(id, title) {
  const token = "VSH_" + Math.random().toString(36).substring(2, 9).toUpperCase();
  const uploader = currentUser?.displayName || currentUser?.email || "Contributor";
  const videoTitle = title || "Academic Video";
  const shareData = {
    token: token,
    type: "video",
    videoId: id,
    targetId: id,
    title: videoTitle,
    uploader: uploader,
    clicks: 0,
    createdAt: new Date().toISOString()
  };
  try {
    await setDoc(doc(db, "share_links", token), shareData, { merge: true });
    updateDoc(doc(db, "videos", id), { shares: increment(1) }).catch(() => {});
    updateDoc(doc(db, "Video", id), { shares: increment(1) }).catch(() => {});
  } catch(e) {
    console.warn("Share token creation warning:", e);
  }
  try {
    fetch('/api/share/generate-video', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(shareData)
    }).catch(() => {});
  } catch(_) {}
  const shareUrl = `https://dpgnotes.web.app/dpgnotes-video.html?token=${token}`;
  const shareTitle = `${videoTitle} — DPGNotes`;
  const shareText = `Watch "${videoTitle}" on DPGNotes - Verified Academic Resource:\n`;
  if (navigator.share) {
    try {
      await navigator.share({
        title: shareTitle,
        text: shareText,
        url: shareUrl
      });
      return;
    } catch(err) {
      if (err.name === 'AbortError') return;
      console.warn("navigator.share failed, fallback to clipboard:", err);
    }
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(shareUrl);
      if (window.customAlert) {
        window.customAlert(`Share link copied to clipboard!\n${shareUrl}`, { title: "Link Copied" });
      } else {
        alert(`Share link copied to clipboard!\n${shareUrl}`);
      }
      return;
    } catch(cErr) {}
  }
  prompt("Copy video share link:", shareUrl);
};
window.handleYtVideoSubmit = async function(e) {
  e.preventDefault();
  if (!currentUser) {
    alert("Please sign in as a verified contributor to submit video references.");
    return;
  }
  const submitBtn = document.getElementById("ytVideoSubmitBtn");
  const sourceInput = document.getElementById("ytVideoSourceInput");
  const urlInput = document.getElementById("ytVideoUrlInput");
  const titleInput = document.getElementById("ytVideoTitleInput");
  const source = sourceInput?.value.trim();
  const url = urlInput?.value.trim();
  const title = titleInput?.value.trim();
  if (!source || !url || !title) {
    alert("Please fill in all required fields.");
    return;
  }
  if (!url.includes("youtube.com") && !url.includes("youtu.be")) {
    alert("Please enter a valid YouTube video URL (youtube.com or youtu.be).");
    return;
  }
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<i class="ri-loader-4-line ri-spin"></i> Submitting Reference...`;
  }
  try {
    const nextId = await getNextYtVideoId();
    const videoDoc = {
      id: nextId,
      url: url,
      title: title,
      source: source,
      status: "pending",
      uploaderUid: currentUser.uid,
      uploaderName: currentUser.displayName || (currentUser.email ? currentUser.email.split('@')[0] : 'Contributor'),
      views: 0,
      likes: [],
      shares: 0,
      boosted: false,
      createdAt: serverTimestamp()
    };
    await setDoc(doc(db, "videos", nextId), videoDoc);
    await setDoc(doc(db, "Video", nextId), videoDoc);
    if (window.DPGAnalyticsSync && typeof window.DPGAnalyticsSync.invalidateCache === "function") {
      window.DPGAnalyticsSync.invalidateCache("videos_player_catalog_v1");
      window.DPGAnalyticsSync.invalidateCache("serp_videos_catalog_v1");
    }
    try {
      await addDoc(collection(db, "activity_logs"), {
        userId: currentUser.uid,
        userEmail: currentUser.email,
        action: `Submitted YouTube Video Reference (${nextId}: ${title}) with pending status`,
        timestamp: serverTimestamp()
      });
    } catch(le) {}
    alert(`✅ Video Reference "${title}" successfully submitted with ID: ${nextId}!\nStatus is set to 'pending' and awaiting administrator review.`);
    if (sourceInput) sourceInput.value = "";
    if (urlInput) urlInput.value = "";
    if (titleInput) titleInput.value = "";
    await loadYtVideosData();
  } catch (err) {
    console.error("Video submission failed:", err);
    alert("Failed to submit video reference: " + err.message);
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<i class="ri-upload-cloud-2-line"></i> Submit for Approval`;
    }
  }
};

// ==========================================
// AI URL ANALYZER: AUDIT HISTORY & PLANS HUB
// ==========================================
async function getUaContributorToken() {
  try {
    const u = currentUser || (auth && auth.currentUser) || null;
    if (u && typeof u.getIdToken === "function") {
      return await u.getIdToken();
    }
  } catch (_) {}
  return "";
}

function getUaCurrentUid() {
  return (currentUser && currentUser.uid) || (auth && auth.currentUser && auth.currentUser.uid) || localStorage.getItem("dpgActiveUserUid") || "";
}

function getUaApiBase() {
  if (typeof getApiBase === "function") return getApiBase();
  return window.location.hostname.includes("localhost") || window.location.hostname === "127.0.0.1"
    ? "http://localhost:5000"
    : "https://dpgnotes.onrender.com";
}

function normalizeCloudAuditRecord(docId, d) {
  let parsed = null;
  if (d && typeof d.rawJson === "string" && d.rawJson.trim()) {
    try { parsed = JSON.parse(d.rawJson); } catch (_) { parsed = null; }
  }
  const snapData = (parsed && parsed.data) || d.reportSnapshot || null;
  const sessionSlug = d.session_slug || (parsed && parsed.session_slug) || (parsed && parsed.id) || "";
  const url = d.url || (parsed && parsed.url) || (snapData && snapData.summary && snapData.summary.final_url) || "";
  const title = d.title || (snapData && snapData.metadata && snapData.metadata.title) || url || "Website Audit";
  const score = Number(d.score ?? d.overall_score ?? (parsed && parsed.overall_score) ?? 0);
  const auditMode = d.audit_mode || (snapData && snapData.crawl_mode) || "standard";
  const timestamp = Number(d.timestamp || (parsed && parsed.timestamp) || Date.now());
  return {
    id: docId || d.id || sessionSlug,
    auditId: docId || d.auditId || sessionSlug,
    session_slug: sessionSlug,
    url,
    title,
    score,
    audit_mode: auditMode,
    timestamp,
    rawJson: d.rawJson || null
  };
}

window.loadAuditHistoryData = async function() {
  const tbody = document.getElementById("uaCloudAuditTableBody");
  const countEl = document.getElementById("uaCloudAuditCount");
  const reqBody = document.getElementById("uaContribPlanRequestsBody");
  if (!tbody) return;

  const u = currentUser || (auth && auth.currentUser) || null;
  const uid = getUaCurrentUid();
  const token = await getUaContributorToken();
  if (!uid && !token) {
    tbody.innerHTML = `<tr><td colspan="5" style="padding:1.5rem; text-align:center; color:#f87171;">Please wait for contributor session initialization or sign in again.</td></tr>`;
    return;
  }

  tbody.innerHTML = `<tr><td colspan="5" style="padding:1.5rem; text-align:center; color:var(--text-muted);"><i class="ri-loader-4-line ri-spin"></i> Loading synced audits &amp; plans...</td></tr>`;
  const apiBase = getUaApiBase();

  try {
    let accData = {};
    let audits = [];

    // 1. Try Primary Backend API if token available
    if (token) {
      const [accRes, audRes] = await Promise.all([
        fetch(`${apiBase}/api/url-analyzer/account`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
        fetch(`${apiBase}/api/url-analyzer/audits`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null)
      ]);
      if (accRes && accRes.ok) accData = await accRes.json().catch(() => ({}));
      if (audRes && audRes.ok) {
        const audJson = await audRes.json().catch(() => ({}));
        if (Array.isArray(audJson.audits)) {
          audits = audJson.audits.map((row) => normalizeCloudAuditRecord(row.id || row.auditId, row));
        }
      }
    }

    // 2. Fallback / Merge directly from Firestore SDK when Render API is offline or behind
    if (uid && db) {
      try {
        if (audits.length === 0) {
          const fsAudSnap = await getDocs(query(collection(db, "url_analyzer_audits"), where("uid", "==", uid)));
          const directList = [];
          fsAudSnap.forEach((docSnap) => {
            directList.push(normalizeCloudAuditRecord(docSnap.id, docSnap.data() || {}));
          });
          directList.sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0));
          audits = directList;
        }
        if (!accData.success) {
          const [uSnap, uaSnap, reqSnap] = await Promise.all([
            getDoc(doc(db, "users", uid)).catch(() => null),
            getDoc(doc(db, "url_analyzer_users", uid)).catch(() => null),
            getDocs(query(collection(db, "url_analyzer_plan_requests"), where("uid", "==", uid))).catch(() => null)
          ]);
          const uDoc = uSnap && uSnap.exists() ? uSnap.data() : {};
          const uaDoc = uaSnap && uaSnap.exists() ? uaSnap.data() : {};
          const ap = uaDoc.activePlan || {};
          const isPaidActive = ap.planId && ap.planId !== "free" && Number(ap.expiresAt || 0) > Date.now();
          const istIso = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString();
          const dayKey = istIso.slice(0, 10);
          const monthKey = istIso.slice(0, 7);
          const dUsed = (uaDoc.usageDaily && uaDoc.usageDaily[dayKey]) || {};
          const mUsed = (uaDoc.usageMonthly && uaDoc.usageMonthly[monthKey]) || {};
          const planLimits = {
            go: { name: "Go Plan", quickPerDay: 5, livePerDay: 1, deepPerDay: 3 },
            pro: { name: "Pro Plan", quickPerDay: 15, livePerDay: 5, deepPerDay: 8 },
            plus: { name: "Plus Plan", quickPerDay: 25, livePerDay: 10, deepPerDay: 14 }
          };
          const pDef = isPaidActive ? planLimits[ap.planId] : null;
          const planObj = pDef ? {
            id: ap.planId,
            name: pDef.name,
            active: true,
            expiresAt: ap.expiresAt,
            daysRemaining: Math.max(1, Math.ceil((ap.expiresAt - Date.now()) / 86400000))
          } : { id: "free", name: "Freemium", active: false };
          const planReqs = [];
          if (reqSnap) {
            reqSnap.forEach((d) => planReqs.push({ id: d.id, ...(d.data() || {}) }));
            planReqs.sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
          }
          accData = {
            success: true,
            user: { dpgCoins: Number(uDoc.dpgCoins ?? localStorage.getItem("dpg_user_coins_balance") ?? 0) },
            planRequests: planReqs,
            quota: {
              plan: planObj,
              limits: pDef || { quickPerMonth: 3, deepPerMonth: 1, livePerMonth: 5, livePerDay: 1 },
              remaining: pDef ? {
                quick: Math.max(0, pDef.quickPerDay - Number(dUsed.quick || 0)),
                deep: Math.max(0, pDef.deepPerDay - Number(dUsed.deep || 0)),
                live: Math.max(0, pDef.livePerDay - Number(dUsed.live || 0))
              } : {
                quick: Math.max(0, 3 - Number(mUsed.quick || 0)),
                deep: Math.max(0, 1 - Number(mUsed.deep || 0)),
                liveMonth: Math.max(0, 5 - Number(mUsed.live || 0)),
                live: Math.min(Math.max(0, 1 - Number(dUsed.live || 0)), Math.max(0, 5 - Number(mUsed.live || 0)))
              }
            }
          };
        }
      } catch (fsErr) {
        console.warn("Direct Firestore Audit History read warning:", fsErr);
      }
    }

    if (accData && accData.success && accData.quota) {
      const q = accData.quota;
      const plan = q.plan || {};
      const rem = q.remaining || {};
      const planBadge = document.getElementById("uaContribPlanBadge");
      const planMeta = document.getElementById("uaContribPlanMeta");
      const qEl = document.getElementById("uaContribQuickQuota");
      const dEl = document.getElementById("uaContribDeepQuota");
      const lEl = document.getElementById("uaContribLiveQuota");
      const cEl = document.getElementById("uaContribCoinsMirror");

      if (planBadge) planBadge.textContent = plan.name || "Freemium";
      if (planMeta) {
        planMeta.textContent = plan.active && plan.expiresAt
          ? `Active until ${new Date(plan.expiresAt).toLocaleDateString()} (${plan.daysRemaining}d left)`
          : "Monthly Freemium tier active";
      }
      if (qEl) qEl.textContent = plan.active ? `${rem.quick ?? 0} / ${q.limits?.quickPerDay ?? 0} today` : `${rem.quick ?? 0} / 3 this mo`;
      if (dEl) dEl.textContent = plan.active ? `${rem.deep ?? 0} / ${q.limits?.deepPerDay ?? 0} today` : `${rem.deep ?? 0} / 1 this mo`;
      if (lEl) lEl.textContent = plan.active ? `${rem.live ?? 0} / ${q.limits?.livePerDay ?? 0} today` : `${rem.live ?? 0} left (${rem.liveMonth ?? 0}/5 mo, 1/day)`;
      if (cEl) cEl.textContent = `DPGCoins: ${Number(accData.user?.dpgCoins || 0).toLocaleString()}`;

      if (reqBody) {
        const reqs = Array.isArray(accData.planRequests) ? accData.planRequests : [];
        if (reqs.length === 0) {
          reqBody.innerHTML = `<span style="color:var(--text-muted);">No audit plan requests submitted yet.</span>`;
        } else {
          reqBody.innerHTML = reqs.slice(0, 6).map((r) => {
            const st = String(r.status || "pending");
            const color = (st === "approved" || st === "auto_approved") ? "#34d399" : (st === "rejected" ? "#f87171" : "#fbbf24");
            const dt = r.createdAtMs ? new Date(r.createdAtMs).toLocaleString() : "";
            return `<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.06);">
              <div><strong>${escapeHtml(r.planName || r.planId)}</strong> &bull; ${r.paymentMethod === 'dpg_coins' ? `${Number(r.amountCoins || 0).toLocaleString()} Coins` : `&#8377;${r.amountInr || 0} (Ref: <code>${escapeHtml(r.utrOrRef || '-')}</code>)`}</div>
              <div style="display:flex; align-items:center; gap:10px;"><span style="color:${color}; font-weight:700; text-transform:uppercase; font-size:0.76rem;">${escapeHtml(st)}</span><span style="font-size:0.75rem; color:#94a3b8;">${escapeHtml(dt)}</span></div>
            </div>`;
          }).join("");
        }
      }
    }

    // Deduplicate by session_slug or id
    const seen = new Set();
    const dedupedAudits = [];
    for (const a of audits) {
      const k = a.session_slug || a.id;
      if (k && seen.has(k)) continue;
      if (k) seen.add(k);
      dedupedAudits.push(a);
    }

    if (countEl) countEl.textContent = String(dedupedAudits.length);
    if (dedupedAudits.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="padding:1.8rem; text-align:center; color:var(--text-muted);">No cloud-synced audits found yet. Sign in on AI URL Analyzer or run a scan to sync automatically!</td></tr>`;
      return;
    }

    tbody.innerHTML = dedupedAudits.map((a) => {
      const reportUrl = a.session_slug
        ? `https://ai-advance-url-analyzer.vercel.app/reports/${encodeURIComponent(a.session_slug)}`
        : `https://ai-advance-url-analyzer.vercel.app/`;
      const modeLabel = a.audit_mode === "deep" ? "Full Site Review" : "Quick Check";
      const dt = a.timestamp ? new Date(a.timestamp).toLocaleString() : "";
      const auditIdSafe = escapeHtml(a.id || a.auditId || "");
      return `
        <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
          <td style="padding:11px 12px;">
            <div style="font-weight:700; color:white;">${escapeHtml(a.title || a.url)}</div>
            <div style="font-size:0.76rem; color:#94a3b8; word-break:break-all;">${escapeHtml(a.url)}</div>
          </td>
          <td style="padding:11px 12px; color:#cbd5e1;">${escapeHtml(modeLabel)}</td>
          <td style="padding:11px 12px;"><span style="background:rgba(99,102,241,0.2); color:#a5b4fc; padding:3px 9px; border-radius:8px; font-weight:700;">${Number(a.score || 0)}/100</span></td>
          <td style="padding:11px 12px; color:#94a3b8; font-size:0.78rem;">${escapeHtml(dt)}</td>
          <td style="padding:11px 12px; text-align:right; white-space:nowrap;">
            <a href="${reportUrl}" target="_blank" rel="noopener noreferrer" style="padding:5px 10px; border-radius:6px; background:rgba(56,189,248,0.16); color:#7dd3fc; text-decoration:none; font-size:0.76rem; font-weight:700; margin-right:6px;">
              Visit <i class="ri-external-link-line"></i>
            </a>
            <button type="button" onclick="window.deleteCloudAuditItem('${auditIdSafe}')" style="padding:5px 10px; border-radius:6px; border:none; background:rgba(239,68,68,0.18); color:#fca5a5; font-size:0.76rem; font-weight:700; cursor:pointer;">
              Delete
            </button>
          </td>
        </tr>
      `;
    }).join("");
  } catch (err) {
    console.error("loadAuditHistoryData error:", err);
    tbody.innerHTML = `<tr><td colspan="5" style="padding:1.5rem; text-align:center; color:#f87171;">Failed to load audit data: ${escapeHtml(err.message)}</td></tr>`;
  }
};

window.purchaseAuditPlanWithCoins = async function(planId) {
  const token = await getUaContributorToken();
  if (!token) return alert("Please sign in first.");
  if (!confirm(`Confirm activating ${planId.toUpperCase()} Plan using DPGCoins? Coins will be transferred to Platform Admin Vault immediately.`)) return;
  try {
    const res = await fetch(`${getUaApiBase()}/api/url-analyzer/plans/purchase-coins`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ planId })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || "Coin purchase failed.");
    if (typeof data.newCoinsBalance === "number") {
      try { localStorage.setItem("dpg_user_coins_balance", String(data.newCoinsBalance)); } catch (_) {}
      const cMirror = document.getElementById("uaContribCoinsMirror");
      if (cMirror) cMirror.textContent = `DPGCoins: ${Number(data.newCoinsBalance).toLocaleString()}`;
      const cHeader = document.getElementById("contribCoinsCount");
      if (cHeader) cHeader.textContent = Number(data.newCoinsBalance).toLocaleString();
    }
    alert(`🎉 ${data.message}`);
    await window.loadAuditHistoryData();
    if (typeof loadManageCoinsData === "function") loadManageCoinsData();
  } catch (err) {
    alert("Plan activation error: " + err.message);
  }
};

window.openManualAuditPlanBox = function(planId) {
  const box = document.getElementById("uaManualPlanBox");
  const hidden = document.getElementById("uaManualPlanId");
  const heading = document.getElementById("uaManualPlanHeading");
  const prices = { go: "Go Plan (Rs 99)", pro: "Pro Plan (Rs 199)", plus: "Plus Plan (Rs 399)" };
  if (hidden) hidden.value = planId;
  if (heading) heading.textContent = `Manual Payment Proof — ${prices[planId] || planId}`;
  if (box) box.style.display = "block";
};

window.submitManualAuditPlan = async function(e) {
  if (e && e.preventDefault) e.preventDefault();
  const token = await getUaContributorToken();
  if (!token) return alert("Please sign in first.");
  const planId = document.getElementById("uaManualPlanId")?.value || "go";
  const utrOrRef = (document.getElementById("uaManualUtrInput")?.value || "").trim();
  const payerContact = (document.getElementById("uaManualContactInput")?.value || "").trim();
  const notes = (document.getElementById("uaManualNotesInput")?.value || "").trim();
  const btn = document.getElementById("uaManualSubmitBtn");
  if (btn) btn.disabled = true;
  try {
    const res = await fetch(`${getUaApiBase()}/api/url-analyzer/plans/request-manual`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ planId, utrOrRef, payerContact, notes, paymentChannel: "UPI (9953854901@ybl)" })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || "Submission failed.");
    alert(`✅ ${data.message}`);
    document.getElementById("uaManualPlanBox").style.display = "none";
    document.getElementById("uaManualUtrInput").value = "";
    await window.loadAuditHistoryData();
  } catch (err) {
    alert("Error submitting request: " + err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.deleteCloudAuditItem = async function(auditId) {
  const token = await getUaContributorToken();
  const uid = getUaCurrentUid();
  if ((!token && !uid) || !auditId) return;
  if (!confirm("Delete this saved audit report from DPGNotes cloud history?")) return;
  try {
    let deleted = false;
    if (token) {
      const res = await fetch(`${getUaApiBase()}/api/url-analyzer/audits/${encodeURIComponent(auditId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      }).catch(() => null);
      if (res && res.ok) deleted = true;
    }
    if (!deleted && db && uid) {
      await deleteDoc(doc(db, "url_analyzer_audits", auditId));
      deleted = true;
    }
    if (!deleted) throw new Error("Delete failed.");
    await window.loadAuditHistoryData();
  } catch (err) {
    alert("Could not delete audit: " + err.message);
  }
};

window.clearCloudAuditHistory = async function() {
  const token = await getUaContributorToken();
  const uid = getUaCurrentUid();
  if (!token && !uid) return;
  if (!confirm("Clear ALL saved AI URL Analyzer audits from your DPGNotes cloud history?")) return;
  try {
    let cleared = false;
    if (token) {
      const res = await fetch(`${getUaApiBase()}/api/url-analyzer/audits/clear`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` }
      }).catch(() => null);
      if (res && res.ok) cleared = true;
    }
    if (!cleared && db && uid) {
      const snap = await getDocs(query(collection(db, "url_analyzer_audits"), where("uid", "==", uid)));
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
      cleared = true;
    }
    if (!cleared) throw new Error("Clear failed.");
    await window.loadAuditHistoryData();
  } catch (err) {
    alert("Could not clear audits: " + err.message);
  }
};

// ============================================================================
// READING PROGRESS (Site Pool: MDU BCA Lab Manual & Future ANH/DPGNotes Sites)
// ============================================================================
const READING_SITE_POOL_DEFAULTS = [
  {
    siteId: "mdu-bca-lab",
    siteName: "MDU BCA Lab Manual",
    siteUrl: "https://mdu-bca-web-application-development.vercel.app"
  }
];
let _cachedReadingSites = {};

function formatReadingDuration(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  return `${mins}m ${secs}s`;
}

window.renderSelectedReadingSite = function() {
  const sel = document.getElementById("readingProgressSiteSelect");
  const tbody = document.getElementById("rpProgramsTableBody");
  const openLink = document.getElementById("readingProgressOpenSiteLink");
  if (!sel || !tbody) return;

  const siteId = sel.value || "mdu-bca-lab";
  const siteData = _cachedReadingSites[siteId] || READING_SITE_POOL_DEFAULTS.find(s => s.siteId === siteId) || READING_SITE_POOL_DEFAULTS[0];
  if (openLink && siteData.siteUrl) openLink.href = siteData.siteUrl;

  document.getElementById("rpTotalTime").textContent = formatReadingDuration(siteData.totalSeconds || 0);
  document.getElementById("rpProgramsCount").textContent = String(siteData.programsCount || 0);
  document.getElementById("rpCompletedCount").textContent = String(siteData.completedCount || 0);
  document.getElementById("rpLastProg").textContent = siteData.lastProgTitle || siteData.lastProgId || "None yet";
  document.getElementById("rpLastTab").textContent = siteData.lastTab ? `Tab: ${siteData.lastTab}${siteData.lastFile ? " • " + siteData.lastFile : ""}` : "-";
  document.getElementById("rpLastUpdated").textContent = siteData.updatedAt ? `Last synced: ${new Date(siteData.updatedAt).toLocaleString()}` : "No reading activity synced yet";

  const programsMap = siteData.programs && typeof siteData.programs === "object" ? siteData.programs : {};
  const entries = Object.values(programsMap).sort((a, b) => Number(b.lastVisitedAt || 0) - Number(a.lastVisitedAt || 0));

  if (entries.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="padding:1.5rem; text-align:center; color:var(--text-muted);">No reading activity recorded for <strong>${siteData.siteName || siteId}</strong> yet. Visit the site while signed in with DPGNotes to sync your progress!</td></tr>`;
    return;
  }

  tbody.innerHTML = entries.map(p => {
    const sortLabel = p.title || p.progId || "Program";
    const baseUrl = (siteData.siteUrl || "https://mdu-bca-web-application-development.vercel.app").replace(/\/$/, "");
    const resumeUrl = `${baseUrl}/?prog=${encodeURIComponent(p.progId)}&tab=${encodeURIComponent(p.lastTab || "readme")}${p.lastFile ? "&file=" + encodeURIComponent(p.lastFile) : ""}`;
    const statusBadge = p.completed
      ? '<span style="padding:3px 9px; border-radius:999px; background:rgba(16,185,129,0.16); color:#34d399; font-weight:700; font-size:0.75rem;">Completed</span>'
      : '<span style="padding:3px 9px; border-radius:999px; background:rgba(56,189,248,0.16); color:#38bdf8; font-weight:700; font-size:0.75rem;">In Progress</span>';
    return `
      <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
        <td style="padding:12px 16px; font-weight:600; color:#f8fafc;">
          <div>${sortLabel}</div>
          <div style="font-size:0.75rem; color:#94a3b8;">${p.progId}</div>
        </td>
        <td style="padding:12px 16px; font-family:monospace; color:#38bdf8; font-weight:700;">${formatReadingDuration(p.secondsSpent || 0)}</td>
        <td style="padding:12px 16px; color:#cbd5e1;">${p.lastTab || "readme"}${p.lastFile ? " / " + p.lastFile : ""}</td>
        <td style="padding:12px 16px;">${statusBadge}</td>
        <td style="padding:12px 16px;">
          <a href="${resumeUrl}" target="_blank" rel="noopener noreferrer" style="padding:5px 10px; border-radius:7px; background:rgba(56,189,248,0.15); color:#7dd3fc; text-decoration:none; font-weight:600; font-size:0.78rem;">Continue &rarr;</a>
        </td>
      </tr>
    `;
  }).join("");
};

window.loadReadingProgressData = async function() {
  const sel = document.getElementById("readingProgressSiteSelect");
  const tbody = document.getElementById("rpProgramsTableBody");
  const poolCountEl = document.getElementById("rpSitePoolCount");
  if (!sel || !tbody) return;

  const uid = getUaCurrentUid();
  if (!uid) {
    tbody.innerHTML = '<tr><td colspan="5" style="padding:1.5rem; text-align:center; color:#f87171;">Please sign in to view your reading progress.</td></tr>';
    return;
  }

  tbody.innerHTML = '<tr><td colspan="5" style="padding:1.5rem; text-align:center; color:var(--text-muted);"><i class="ri-loader-4-line ri-spin"></i> Loading reading metrics...</td></tr>';

  _cachedReadingSites = {};
  READING_SITE_POOL_DEFAULTS.forEach(d => { _cachedReadingSites[d.siteId] = { ...d }; });

  try {
    if (db) {
      const snap = await getDocs(collection(db, "users", uid, "reading_progress"));
      snap.forEach(d => {
        const data = d.data() || {};
        const sid = data.siteId || d.id;
        _cachedReadingSites[sid] = { siteId: sid, ...data };
      });
    }
  } catch (err) {
    console.warn("Firestore reading_progress fetch error:", err);
  }

  const siteList = Object.values(_cachedReadingSites);
  const currentVal = sel.value || "mdu-bca-lab";
  sel.innerHTML = siteList.map(s => `<option value="${s.siteId}">${s.siteName || s.siteId}</option>`).join("");
  if (_cachedReadingSites[currentVal]) sel.value = currentVal;
  if (poolCountEl) poolCountEl.textContent = `${siteList.length} site${siteList.length === 1 ? "" : "s"} in pool`;

  window.renderSelectedReadingSite();
};
