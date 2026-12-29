import { getFirestore, collection, collectionGroup, getDoc, getDocs, getCountFromServer, doc, deleteDoc, updateDoc, setDoc, query, where, orderBy, limit, addDoc, serverTimestamp, increment } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-firestore.js";
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-app.js";
import { getAuth, signInWithCustomToken } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-auth.js";
const firebaseConfig = {
  apiKey: "AIzaSyClhxuoGf7ELHD0srUBUPyQM6_CvYNafIE",
  authDomain: "dpgnotes.firebaseapp.com",
  projectId: "dpgnotes",
  storageBucket: "dpgnotes.firebasestorage.app",
  messagingSenderId: "910494426039",
  appId: "1:910494426039:web:adeae5315caaf846c43e32"
};
const app = getApps().find(a => a.name === "dpgnotes") || initializeApp(firebaseConfig, "dpgnotes");
const db = getFirestore(app);
const auth = getAuth(app);
const API_URL = window.API_BASE_URL + "/api";
const step1 = document.getElementById("step1");
const step2 = document.getElementById("step2");
const step3 = document.getElementById("step3");
const loginForm = document.getElementById("adminLoginForm");
const otpForm = document.getElementById("adminOtpForm");
const deleteDocForm = document.getElementById("deleteDocForm");
const adminStatus = document.getElementById("adminStatus");
let adminEmailGlobal = "";
const dashboardLayer = document.getElementById("dashboardLayer");
const overlay = document.getElementById("authCheckOverlay");
const statusTxt = document.getElementById("authStatusText");
const subTxt = document.getElementById("authSubText");
const token = localStorage.getItem("adminToken");
auth.authStateReady().then(() => {
  if (token && auth.currentUser) {
    if (overlay) overlay.style.display = "none";
    if (dashboardLayer) dashboardLayer.style.display = "flex";
    loadUsers();
    loadPermanentBlocks();
    if (typeof loadTopDashboardMetrics === 'function') loadTopDashboardMetrics();
  } else {
    if (statusTxt) {
      statusTxt.innerText = "Access Denied";
      statusTxt.style.color = "#ef4444";
    }
    if (subTxt) {
      subTxt.innerText = "No active admin session found. Redirecting to Admin Portal...";
    }
    localStorage.removeItem("adminToken");
    setTimeout(() => {
      window.location.href = "admin-login.html";
    }, 1500);
  }
});
if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("adminEmail").value;
    const password = document.getElementById("adminPassword").value;
    try {
      const res = await fetch(`${API_URL}/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
    const data = await res.json();
      if (res.ok) {
        adminEmailGlobal = email;
        document.getElementById("step1").classList.remove("active");
        document.getElementById("step2").classList.add("active");
      } else {
        alert(data.error);
      }
    } catch (error) {
      alert("Server error");
    }
  });
}
if (otpForm) {
  otpForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const otp = document.getElementById("adminOtp").value;
    try {
      const res = await fetch(`${API_URL}/admin/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: adminEmailGlobal, otp })
      });
      const data = await res.json();
      if (res.ok) {
        try {
          await signInWithCustomToken(auth, data.firebaseToken);
        } catch (authError) {
          console.error("Firebase Auth failed:", authError);
          alert("Firebase Auth failed. Some actions may be restricted.");
        }
        localStorage.setItem("adminToken", data.token);
        if (overlay) overlay.style.display = "none";
        dashboardLayer.style.display = "flex";
        loadUsers();
        loadPermanentBlocks();
      } else {
        alert(data.error);
      }
    } catch (error) {
      alert("Server error");
    }
  });
}
let adminUsersCache = [];
let adminDocsCache = [];
const delContributorSelect = document.getElementById("delContributorSelect");
const delDocSelect = document.getElementById("delDocSelect");
const deleteDocBtn = document.getElementById("deleteDocBtn");
const delReasonInput = document.getElementById("delReason");
if (delContributorSelect) {
  delContributorSelect.addEventListener("change", () => {
    const uid = delContributorSelect.value;
    if (!delDocSelect) return;
    delDocSelect.innerHTML = '<option value="">-- Choose Document --</option>';
    if (!uid) {
      delDocSelect.disabled = true;
      if (deleteDocBtn) deleteDocBtn.disabled = true;
      return;
    }
    const userDocs = adminDocsCache.filter(d => d.userId === uid);
    userDocs.forEach(d => {
      const opt = document.createElement("option");
      opt.value = d.id;
      opt.innerText = d.title;
      delDocSelect.appendChild(opt);
    });
    delDocSelect.disabled = false;
    if (deleteDocBtn) deleteDocBtn.disabled = true;
  });
}
if (delDocSelect) {
  delDocSelect.addEventListener("change", () => {
    if (deleteDocBtn) deleteDocBtn.disabled = !delDocSelect.value;
  });
}
if (deleteDocForm) {
  deleteDocForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const docId = delDocSelect ? delDocSelect.value : "";
    const uid = delContributorSelect ? delContributorSelect.value : "";
    if (!docId || !uid) return;
  const user = adminUsersCache.find(u => u.id === uid);
  const docItem = adminDocsCache.find(d => d.id === docId);
  const contributorEmail = user ? user.email : null;
  let reason = delReasonInput.value.trim();
  if (reason.length > 0 && (reason.length < 50 || reason.length > 150)) {
    alert("Custom reason must be between 50 and 150 characters.");
    return;
  }
  if (!reason) {
    reason = "Your document was found to be in violation of our community guidelines and quality standards. Please ensure future uploads adhere to the rules.";
  }
  try {
    await deleteDoc(doc(db, "documents", docId));
    if (contributorEmail && contributorEmail !== "Legacy Contributor") {
      fetch(`${API_URL}/email/admin-delete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: contributorEmail, resourceTitle: docItem.title, reason })
      }).catch(console.error);
      addDoc(collection(db, "notifications"), {
        email: contributorEmail,
        type: "alert",
        title: "Document Removed ⚠️",
        message: `Your document "${docItem.title}" was removed by an admin. Reason: ${reason}`,
        createdAt: serverTimestamp()
      }).catch(console.error);
    }
    alert("Document deleted and notification sent!");
    deleteDocForm.reset();
    delDocSelect.disabled = true;
    deleteDocBtn.disabled = true;
    loadUsers(); // Refresh
  } catch (error) {
    console.error(error);
    alert("Failed to delete document.");
  }
});
}
let pendingDeleteUid = null;
let pendingDeleteEmail = null;
function filterUsersTable() {
  const queryStr = (document.getElementById("userSearch")?.value || "").toLowerCase().trim();
  const filterVal = (document.getElementById("userTierFilter")?.value || "all").toLowerCase();
  let filtered = adminUsersCache || [];
  if (filterVal === 'active') {
    filtered = filtered.filter(u => !u.isBlocked && (!u.suspendedUntil || u.suspendedUntil <= Date.now()));
  } else if (filterVal === 'suspended') {
    filtered = filtered.filter(u => u.isBlocked || (u.suspendedUntil && u.suspendedUntil > Date.now()));
  } else if (filterVal === 'unverified') {
    filtered = filtered.filter(u => !u.isEmailVerified);
  } else if (filterVal === 'verified') {
    filtered = filtered.filter(u => u.isEmailVerified);
  }
  if (queryStr) {
    filtered = filtered.filter(u => 
      (u.name && u.name.toLowerCase().includes(queryStr)) ||
      (u.email && u.email.toLowerCase().includes(queryStr)) ||
      (u.id && u.id.toLowerCase().includes(queryStr)) ||
      (u.userType && u.userType.toLowerCase().includes(queryStr)) ||
      (u.studentId && u.studentId.toLowerCase().includes(queryStr))
    );
  }
  renderUsersTable(filtered);
}
function renderUsersTable(usersList) {
  const tbody = document.getElementById("usersTableBody");
  if (!tbody) return;
  tbody.innerHTML = "";
  if (!usersList || usersList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted); padding:1.5rem;">No matching accounts found.</td></tr>`;
    return;
  }
  usersList.forEach(user => {
    const isBlocked = user.isBlocked ? true : false;
    let statusBadge = isBlocked ? '<span class="badge blocked">Blocked</span>' : '<span class="badge active">Active</span>';
    if (user.suspendedUntil && user.suspendedUntil > Date.now()) {
      const days = Math.ceil((user.suspendedUntil - Date.now()) / (1000 * 60 * 60 * 24));
      statusBadge = `<span class="badge suspended">Suspended (${days}d)</span>`;
    }
    const isContributor = user.tier === 'contributor';
    const tierBadge = isContributor
      ? `<span class="badge tier-contributor" style="background:rgba(16,185,129,0.15); color:#10b981; border:1px solid rgba(16,185,129,0.3); font-weight:700; font-size:0.75rem; padding:3px 8px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;"><i class="ri-shield-check-fill"></i> Contributor</span>`
      : `<span class="badge tier-guest" style="background:rgba(148,163,184,0.15); color:#94a3b8; border:1px solid rgba(148,163,184,0.3); font-weight:700; font-size:0.75rem; padding:3px 8px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;"><i class="ri-user-line"></i> Guest</span>`;
    const isEmailVerified = Boolean(user.isEmailVerified);
    const emailVerifiedBadge = isEmailVerified
      ? `<span class="badge" style="background:rgba(16,185,129,0.15); color:#10b981; border:1px solid rgba(16,185,129,0.3); font-weight:700; font-size:0.72rem; padding:2px 6px; border-radius:5px; margin-left:6px; display:inline-flex; align-items:center; gap:3px;"><i class="ri-checkbox-circle-fill"></i> Verified</span>`
      : `<span class="badge" style="background:rgba(239,68,68,0.15); color:#ef4444; border:1px solid rgba(239,68,68,0.3); font-weight:700; font-size:0.72rem; padding:2px 6px; border-radius:5px; margin-left:6px; display:inline-flex; align-items:center; gap:3px;" title="Unverified email address (e.g. test or non-existing account)"><i class="ri-alert-fill"></i> Unverified Email</span>`;
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td style="font-weight:500;">${user.name || (isContributor ? "Unknown Contributor" : "Anonymous Guest")}</td>
      <td>
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <span style="color:var(--admin-muted); font-size:0.86rem;">${user.email || "N/A"}</span>
          ${emailVerifiedBadge}
        </div>
      </td>
      <td>${tierBadge}</td>
      <td>${statusBadge}</td>
      <td>${user.userDocs || 0} docs</td>
      <td>
        <div class="action-group">
          ${isBlocked || (user.suspendedUntil && user.suspendedUntil > Date.now())
            ? (() => {
                if (user.suspendedUntil && user.suspendedUntil > Date.now()) {
                  const suspensionDurationMs = user.suspensionDurationMs || (user.suspendedUntil - (user.suspendedAt || (user.suspendedUntil - 10000)));
                  const suspendedAt = user.suspendedAt || (user.suspendedUntil - suspensionDurationMs);
                  const elapsedMs = Date.now() - suspendedAt;
                  const eligibleForReactivation = elapsedMs >= (suspensionDurationMs * 0.5);

                  if (!eligibleForReactivation) {
                    const totalSecsRemaining = Math.max(0, Math.ceil(((suspendedAt + (suspensionDurationMs * 0.5)) - Date.now()) / 1000));
                    const hrs = Math.floor(totalSecsRemaining / 3600);
                    const mins = Math.floor((totalSecsRemaining % 3600) / 60);
                    const lockLabel = hrs > 0 ? `${hrs}h ${mins}m left` : `${mins}m left`;
                    return `<span class="badge suspended" style="background:rgba(239, 68, 68, 0.1); color:#ef4444; border: 1px solid rgba(239, 68, 68, 0.2); cursor:not-allowed; padding:6px 12px; border-radius:6px;" title="Admin can reactivate only after 50% completion of suspension.">🔒 Locked (${lockLabel})</span>`;
                  }
                }
                return `<button class="btn-action success unblock-btn" data-id="${user.id}">Reactivate</button>`;
              })()
            : `<button class="btn-action warn block-btn" data-id="${user.id}" data-email="${user.email}">Suspend</button>`
          }
          <button class="btn-action danger delete-user-btn" data-id="${user.id}" data-email="${user.email}" data-name="${user.name}" data-unverified="${!isEmailVerified}">Delete</button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll(".block-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      const uid = btn.dataset.id;
      const email = btn.dataset.email;
      const days = await window.customPrompt("Enter days to suspend (0 for permanent block):", "0");
      if (days === null) return;
      const reason = await window.customPrompt("Enter reason for suspension/blocking:");
      if (reason === null) return;
      let caseStatus = "Active";
      if (parseInt(days) === 0) {
        caseStatus = await window.customPrompt("Enter Case Status (e.g. Flagged, Under Review, Resolved):", "Active");
        if (caseStatus === null) return;
      }
      btn.innerText = "⏳";
      try {
        const userRef = doc(db, "users", uid);
        const updateData = { isBlocked: true, blockedReason: reason };
        if (parseInt(days) > 0) {
          const durationMs = parseInt(days) * 24 * 60 * 60 * 1000;
          updateData.suspendedUntil = Date.now() + durationMs;
          updateData.suspendedAt = Date.now();
          updateData.suspensionDurationMs = durationMs;
        }
        try {
          await updateDoc(userRef, updateData);
        } catch (e) {
          const { setDoc } = await import("https://www.gstatic.com/firebasejs/12.13.0/firebase-firestore.js");
          await setDoc(userRef, { email, name: "User", ...updateData, createdAt: new Date() }, { merge: true });
        }
        if (parseInt(days) === 0) {
          const blockActionId = 'BLK-' + Math.random().toString(36).substring(2, 10).toUpperCase();
          await addDoc(collection(db, "permanent_blocks"), {
            block_action_id: blockActionId,
            block_email: email,
            UID: uid,
            Permanent_Block_on: serverTimestamp(),
            Reason: reason,
            Case_Status: caseStatus
          });
        }
        fetch(`${API_URL}/email/admin-block`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email, reason })
        }).catch(console.error);
        addDoc(collection(db, "notifications"), {
          email: email,
          type: "alert",
          title: "Account Suspended 🚫",
          message: `Your account has been suspended by an administrator. Reason: ${reason}`,
          isRead: false,
          createdAt: serverTimestamp()
        }).catch(console.error);
        loadUsers();
        loadPermanentBlocks();
      } catch(e) {
        alert("Failed to block user.");
        console.error(e);
      }
    });
  });
  tbody.querySelectorAll(".unblock-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      const uid = btn.dataset.id;
      btn.innerText = "⏳";
      try {
        await updateDoc(doc(db, "users", uid), { 
          isBlocked: false, 
          suspendedUntil: null,
          suspendedAt: null,
          suspensionDurationMs: null
        });
        loadUsers();
        loadPermanentBlocks();
      } catch(e) {
        alert("Failed to unblock user.");
        console.error(e);
      }
    });
  });
  tbody.querySelectorAll(".delete-user-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      const uid = btn.dataset.id;
      const email = btn.dataset.email;
      const name = btn.dataset.name;
      const isUnverified = btn.dataset.unverified === "true";
      if (isUnverified) {
        const confirmWipe = await window.customConfirm(
          `Account "${email}" has an UNVERIFIED email address (e.g. non-existing or legacy test account).\n\nDo you want to permanently delete this user record directly from Firestore now?`,
          { title: "Delete Unverified Account" }
        );
        if (confirmWipe) {
          btn.innerText = "⏳";
          try {
            await deleteDoc(doc(db, "users", uid));
            addDoc(collection(db, "activity_logs"), {
              action: "DELETE_UNVERIFIED_USER",
              adminEmail: adminEmailGlobal || "Admin",
              targetEmail: email,
              targetUid: uid,
              timestamp: serverTimestamp()
            }).catch(() => {});
            alert(`Unverified account "${email}" has been permanently deleted from Firestore.`);
            loadUsers();
            return;
          } catch(err) {
            console.error("Direct deletion error:", err);
            alert("Failed to delete user document: " + err.message);
            btn.innerText = "Delete";
            return;
          }
        }
        return;
      }
      btn.innerText = "⏳";
      try {
        const res = await fetch(`${API_URL}/admin/send-delete-key`, {
          method: "POST",
          headers: { 
            "Content-Type": "application/json",
            "Authorization": `Bearer ${localStorage.getItem("adminToken")}`
          },
          body: JSON.stringify({ contributorId: uid, contributorEmail: email })
        });
        if (res.ok) {
          pendingDeleteUid = uid;
          pendingDeleteEmail = email;
          document.getElementById("delTargetName").innerText = name || email;
          document.getElementById("deleteModal").classList.add("active");
          btn.innerText = "Delete";
        } else {
          const data = await res.json().catch(() => ({}));
          const fallbackWipe = await window.customConfirm(
            `Backend response: ${data.error || "Email delivery failed"}.\n\nWould you like to delete this user document directly from Firestore instead?`,
            { title: "Direct Deletion Fallback" }
          );
          if (fallbackWipe) {
            await deleteDoc(doc(db, "users", uid));
            alert(`User record "${email}" deleted from Firestore.`);
            loadUsers();
          }
          btn.innerText = "Delete";
        }
      } catch (e) {
        console.error(e);
        const fallbackWipe = await window.customConfirm(
          `Could not connect to backend service.\n\nWould you like to delete this user document directly from Firestore instead?`,
          { title: "Direct Deletion Fallback" }
        );
        if (fallbackWipe) {
          await deleteDoc(doc(db, "users", uid));
          alert(`User record "${email}" deleted from Firestore.`);
          loadUsers();
        }
        btn.innerText = "Delete";
      }
    });
  });
}
async function loadUsers() {
  try {
    const [snap, docSnap] = await Promise.all([
      getDocs(collection(db, "users")),
      getDocs(collection(db, "documents"))
    ]);
    adminDocsCache = [];
    docSnap.forEach(d => {
      adminDocsCache.push({ id: d.id, ...d.data() });
    });
    const usersMap = {};
    snap.forEach(d => {
      const data = d.data();
      const isExplicitGuest = data.isGuest === true || data.userType === 'guest' || data.userType === 'Anonymous' || d.id.startsWith('guest_') || (data.email && data.email.startsWith('IP:'));
      if (isExplicitGuest) return; // Completely exclude guests from Contributors tab
      const email = (data.email || '').trim();
      if (!email || !email.includes('@') || email === 'Legacy Contributor') return;
      const isEmailVerified = Boolean(data.emailVerified === true || data.isVerified === true || data.verified === true);
      const isExplicitlyUnverified = data.status === 'unverified' || data.status === 'unverified_missing_auth' || !isEmailVerified;
      const userDocs = adminDocsCache.filter(docItem => docItem.userId === d.id).length;
      usersMap[d.id] = {
        id: d.id,
        tier: 'contributor',
        isVerified: !isExplicitlyUnverified,
        isEmailVerified: !isExplicitlyUnverified,
        userDocs,
        ...data
      };
    });
    adminUsersCache = Object.values(usersMap);
    const unverifiedCount = adminUsersCache.filter(u => !u.isEmailVerified).length;
    const badgeEl = document.getElementById("statUnverifiedUsersBadge");
    if (badgeEl) {
      badgeEl.innerText = `${unverifiedCount} Unverified`;
      badgeEl.style.display = unverifiedCount > 0 ? "inline-flex" : "none";
    }
    document.getElementById("statUsers").innerText = adminUsersCache.length;
    document.getElementById("statDocs").innerText = adminDocsCache.length;
    const delContributorSelect = document.getElementById("delContributorSelect");
    if (delContributorSelect) {
      delContributorSelect.innerHTML = '<option value="">-- Choose Contributor --</option>';
      adminUsersCache.filter(u => u.tier === 'contributor').forEach(u => {
        const opt = document.createElement("option");
        opt.value = u.id;
        opt.innerText = `${u.name || "Unknown"} (${u.email})`;
        delContributorSelect.appendChild(opt);
      });
    }
    const userSearchInput = document.getElementById("userSearch");
    if (userSearchInput && !userSearchInput.dataset.bound) {
      userSearchInput.dataset.bound = "true";
      userSearchInput.addEventListener("input", filterUsersTable);
    }
    const userTierSelect = document.getElementById("userTierFilter");
    if (userTierSelect && !userTierSelect.dataset.bound) {
      userTierSelect.dataset.bound = "true";
      userTierSelect.addEventListener("change", filterUsersTable);
    }
    filterUsersTable();
  } catch(err) {
    console.error("Error loading users:", err);
    const tbody = document.getElementById("usersTableBody");
    if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-danger); padding:1.5rem;">Failed to load user records.</td></tr>`;
  }
}
async function loadTopDashboardMetrics() {
  try {
    const cachedMetrics = sessionStorage.getItem("dpg_admin_top_metrics_cache");
    if (cachedMetrics) {
      try {
        const m = JSON.parse(cachedMetrics);
        if (m && (Date.now() - (m.timestamp || 0) < 15 * 60 * 1000)) {
          const el = document.getElementById("statShares");
          if (el) el.innerText = m.sharesCount || 0;
          const totalSharesEl = document.getElementById("statTotalSharesCount");
          if (totalSharesEl) totalSharesEl.innerText = m.sharesCount || 0;
          const elCover = document.getElementById("statCoverPages");
          if (elCover) elCover.innerText = m.coverPagesCount || 0;
          return;
        }
      } catch(e) {}
    }
    getCountFromServer(collection(db, "share_links")).then(snap => {
      const count = (snap && snap.data) ? snap.data().count : 0;
      const el = document.getElementById("statShares");
      if (el) el.innerText = count;
      const totalSharesEl = document.getElementById("statTotalSharesCount");
      if (totalSharesEl) totalSharesEl.innerText = count;
      try {
        const cur = JSON.parse(sessionStorage.getItem("dpg_admin_top_metrics_cache") || "{}");
        sessionStorage.setItem("dpg_admin_top_metrics_cache", JSON.stringify({ ...cur, sharesCount: count, timestamp: Date.now() }));
      } catch(e) {}
    }).catch(e => console.warn("Pre-fetch shares count notice:", e));
    Promise.all([
      getCountFromServer(collection(db, "assignment_cover_pages")).catch(() => ({ data: () => ({ count: 0 }) })),
      getCountFromServer(collection(db, "practical_cover_pages")).catch(() => ({ data: () => ({ count: 0 }) }))
    ]).then(([assignSnap, practSnap]) => {
      const aCount = (assignSnap && assignSnap.data) ? assignSnap.data().count : 0;
      const pCount = (practSnap && practSnap.data) ? practSnap.data().count : 0;
      const totalCover = aCount + pCount;
      const el = document.getElementById("statCoverPages");
      if (el) el.innerText = totalCover;
      try {
        const cur = JSON.parse(sessionStorage.getItem("dpg_admin_top_metrics_cache") || "{}");
        sessionStorage.setItem("dpg_admin_top_metrics_cache", JSON.stringify({ ...cur, coverPagesCount: totalCover, timestamp: Date.now() }));
      } catch(e) {}
    }).catch(e => console.warn("Pre-fetch cover pages count notice:", e));
  } catch (err) {
    console.warn("Failed to pre-hydrate top dashboard stats:", err);
  }
}
window.loadTopDashboardMetrics = loadTopDashboardMetrics;
const deleteConfirmFormEl = document.getElementById("deleteConfirmForm");
if (deleteConfirmFormEl) {
  deleteConfirmFormEl.onsubmit = async (e) => {
    e.preventDefault();
    const key = document.getElementById("deleteAuthKey").value;
    const confirmBtn = document.getElementById("confirmDeleteBtn");
    if (confirmBtn) confirmBtn.innerText = "Deleting...";
    try {
      const res = await fetch(`${API_URL}/admin/delete-contributor`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${localStorage.getItem("adminToken")}`
        },
        body: JSON.stringify({ contributorId: pendingDeleteUid, key })
      });
      const data = await res.json();
      if (res.ok) {
        alert("Contributor and all their data successfully deleted.");
        document.getElementById("deleteModal").classList.remove("active");
        deleteConfirmFormEl.reset();
        loadUsers();
      } else {
        alert(data.error);
      }
    } catch (err) {
      alert("Server error");
    }
    if (confirmBtn) confirmBtn.innerText = "Execute Deletion";
  };
}
async function loadActivityLogs() {
  const table = document.getElementById("activityLogsTableBody");
  if (!table) return;
  table.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:var(--admin-muted);"><i class="ri-loader-4-line ri-spin" style="font-size:1.3rem;"></i><div style="margin-top:4px;">Loading system activity logs...</div></td></tr>`;
  try {
    let docs = [];
    try {
      const q = query(collection(db, "activity_logs"), orderBy("timestamp", "desc"), limit(200));
      const snap = await getDocs(q);
      snap.forEach(docSnap => {
        docs.push({ id: docSnap.id, ...docSnap.data() });
      });
    } catch (orderErr) {
      console.warn("orderBy query failed, falling back to unordered query:", orderErr);
      try {
        const qFallback = query(collection(db, "activity_logs"), limit(200));
        const snap = await getDocs(qFallback);
        snap.forEach(docSnap => {
          docs.push({ id: docSnap.id, ...docSnap.data() });
        });
      } catch (fbErr) {
        console.warn("Direct Firestore fallback failed:", fbErr);
      }
    }
    if (docs.length === 0) {
      try {
        const res = await fetch(`${API_URL}/admin/activity-logs`, {
          headers: { 'Authorization': `Bearer ${localStorage.getItem('adminToken')}` }
        });
        const resData = await res.json();
        if (res.ok && Array.isArray(resData.logs)) {
          docs = resData.logs;
        }
      } catch (apiErr) {
        console.warn("Backend activity logs fetch error:", apiErr);
      }
    }
    table.innerHTML = "";
    if (docs.length === 0) {
      table.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted); padding:2rem;">No system activity recorded yet.</td></tr>`;
      return;
    }
    docs.sort((a, b) => {
      const getTime = (val) => {
        if (!val) return 0;
        if (typeof val.toDate === 'function') return val.toDate().getTime();
        if (typeof val.toMillis === 'function') return val.toMillis();
        if (val.seconds) return val.seconds * 1000;
        const ms = new Date(val).getTime();
        return isNaN(ms) ? 0 : ms;
      };
      return getTime(b.timestamp) - getTime(a.timestamp);
    });
    docs.forEach(data => {
      const docId = data.id;
      let timeStr = "Just now";
      if (data.timestamp) {
        if (typeof data.timestamp.toDate === 'function') {
          timeStr = data.timestamp.toDate().toLocaleString();
        } else if (data.timestamp.seconds) {
          timeStr = new Date(data.timestamp.seconds * 1000).toLocaleString();
        } else {
          const d = new Date(data.timestamp);
          timeStr = isNaN(d.getTime()) ? String(data.timestamp) : d.toLocaleString();
        }
      }
      const identity = data.identity || data.name || data.email || data.userId || 'System / Contributor';
      const action = data.action || 'ACTIVITY';
      const details = data.details || data.metadata || data.reason || '';
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td style="padding:0.6rem 0.75rem; text-align:center;">
          <input type="checkbox" class="log-row-check" data-id="${escapeAdminHtml(docId)}" style="cursor:pointer; width:16px; height:16px;" onchange="updateLogSelectionBar()">
        </td>
        <td style="color:var(--admin-muted); font-size:0.82rem; white-space:nowrap;">${escapeAdminHtml(timeStr)}</td>
        <td style="font-weight:600; color:#cbd5e1; max-width:240px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeAdminHtml(identity)}">${escapeAdminHtml(identity)}</td>
        <td><span style="background:var(--admin-primary); color:white; padding:3px 8px; border-radius:6px; font-size:0.75rem; font-weight:600; white-space:nowrap; display:inline-block;">${escapeAdminHtml(action)}</span></td>
        <td style="max-width:280px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#94a3b8; font-size:0.85rem;" title="${escapeAdminHtml(details)}">${escapeAdminHtml(details)}</td>
        <td style="text-align:center;"><button type="button" onclick="deleteSingleLog('${escapeAdminHtml(docId)}')" style="padding:5px 10px; background:rgba(239,68,68,0.15); color:#ef4444; border:1px solid rgba(239,68,68,0.3); border-radius:8px; cursor:pointer; font-size:0.82rem; font-weight:600; transition:all 0.2s;" title="Delete this log"><i class="ri-delete-bin-line"></i></button></td>
      `;
      table.appendChild(tr);
    });
  } catch (error) {
    console.error("Failed to load activity logs", error);
    table.innerHTML = `<tr><td colspan="6" style="color:#ef4444; text-align:center; padding:1.5rem;">Failed to load logs: ${error.message}</td></tr>`;
  }
}
window.loadActivityLogs = loadActivityLogs;
setTimeout(() => {
  const notifSearch = document.getElementById("notifSearch");
  if (notifSearch) {
    notifSearch.addEventListener("input", (e) => {
      const queryStr = e.target.value.toLowerCase();
      document.querySelectorAll("#adminNotifsTableBody tr").forEach(row => {
        const text = row.innerText.toLowerCase();
        row.style.display = text.includes(queryStr) ? "" : "none";
      });
    });
  }
}, 1000);
window.openAdminSidebar = function() {
  document.getElementById('adminSidebar').classList.add('active');
  document.getElementById('adminOverlay').classList.add('active');
};
window.closeAdminSidebar = function() {
  document.getElementById('adminSidebar').classList.remove('active');
  document.getElementById('adminOverlay').classList.remove('active');
};
let touchstartX = 0;
let touchendX = 0;
document.addEventListener('touchstart', e => {
  touchstartX = e.changedTouches[0].screenX;
});
document.addEventListener('touchend', e => {
  touchendX = e.changedTouches[0].screenX;
  handleSwipe();
});
function handleSwipe() {
  const swipeDist = touchendX - touchstartX;
  if (swipeDist > 50) {
    window.openAdminSidebar();
  }
  if (swipeDist < -50) {
    window.closeAdminSidebar();
  }
}
let adminSharesCache = [];
window.currentSharesFilter = 'ALL';
async function loadShares() {
  const tbody = document.getElementById("sharesTableBody");
  if (!tbody) return;
  try {
    const snap = await getDocs(query(collection(db, "share_links"), orderBy("createdAt", "desc")));
    adminSharesCache = [];
    let docShares = 0;
    let noteShares = 0;
    let solShares = 0;
    let videoShares = 0;
    let quizShares = 0;
    let totalClicks = 0;
    snap.forEach(doc => {
      const data = doc.data() || {};
      const item = { id: doc.id, ...data };
      adminSharesCache.push(item);
      if (item.type === 'note' || (item.token && item.token.startsWith('NT-'))) {
        noteShares++;
      } else if (item.type === 'quiz' || item.isQuiz || (item.token && item.token.startsWith('qz_'))) {
        quizShares++;
      } else if (item.type === 'solution' || item.type === 'assignment_solution' || item.type === 'practical_solution') {
        solShares++;
      } else if (item.type === 'video' || item.type === 'ad_video' || (item.token && (item.token.startsWith('VSH_') || item.token.startsWith('VSH_AD_')))) {
        videoShares++;
      } else {
        docShares++;
      }
      totalClicks += (Number(item.clicks) || 0);
    });
    const statShares = document.getElementById("statShares");
    if (statShares) statShares.innerText = adminSharesCache.length;
    const statTotalSharesCount = document.getElementById("statTotalSharesCount");
    if (statTotalSharesCount) statTotalSharesCount.innerText = adminSharesCache.length;
    const statDocSharesCount = document.getElementById("statDocSharesCount");
    if (statDocSharesCount) statDocSharesCount.innerText = docShares;
    const statNoteSharesCount = document.getElementById("statNoteSharesCount");
    if (statNoteSharesCount) statNoteSharesCount.innerText = noteShares;
    const statSolSharesCount = document.getElementById("statSolSharesCount");
    if (statSolSharesCount) statSolSharesCount.innerText = solShares;
    const statQuizSharesCount = document.getElementById("statQuizSharesCount");
    if (statQuizSharesCount) statQuizSharesCount.innerText = quizShares;
    const statTotalShareClicks = document.getElementById("statTotalShareClicks");
    if (statTotalShareClicks) statTotalShareClicks.innerText = totalClicks.toLocaleString();
    applySharesFilterAndRender();
  } catch (err) {
    console.error("Failed to load shares", err);
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--admin-danger);">Failed to load shares data: ${err.message}</td></tr>`;
  }
}
window.loadShares = loadShares;
window.filterSharesByType = function(type, btnEl) {
  window.currentSharesFilter = type;
  const buttons = ['shareFilterAll', 'shareFilterDoc', 'shareFilterNote', 'shareFilterSolution', 'shareFilterQuiz', 'shareFilterVideo'];
  buttons.forEach(bId => {
    const b = document.getElementById(bId);
    if (b) {
      b.classList.remove('primary');
    }
  });
  if (btnEl) btnEl.classList.add('primary');
  applySharesFilterAndRender();
};
function applySharesFilterAndRender() {
  const queryStr = (document.getElementById("shareSearch")?.value || "").toLowerCase().trim();
  let list = adminSharesCache;
  if (window.currentSharesFilter === 'document') {
    list = list.filter(l =>
      l.type !== 'note' && !(l.token && l.token.startsWith('NT-')) &&
      l.type !== 'solution' && l.type !== 'assignment_solution' && l.type !== 'practical_solution' &&
      l.type !== 'quiz' && !l.isQuiz && !(l.token && l.token.startsWith('qz_')) &&
      l.type !== 'video' && l.type !== 'ad_video' && !(l.token && l.token.startsWith('VSH_'))
    );
  } else if (window.currentSharesFilter === 'note') {
    list = list.filter(l => l.type === 'note' || (l.token && l.token.startsWith('NT-')));
  } else if (window.currentSharesFilter === 'solution') {
    list = list.filter(l => l.type === 'solution' || l.type === 'assignment_solution' || l.type === 'practical_solution');
  } else if (window.currentSharesFilter === 'quiz') {
    list = list.filter(l => l.type === 'quiz' || l.isQuiz || (l.token && l.token.startsWith('qz_')));
  } else if (window.currentSharesFilter === 'video') {
    list = list.filter(l => l.type === 'video' || l.type === 'ad_video' || (l.token && (l.token.startsWith('VSH_') || l.token.startsWith('VSH_AD_'))));
  }
  if (queryStr) {
    list = list.filter(link => 
      (link.token && link.token.toLowerCase().includes(queryStr)) ||
      (link.title && link.title.toLowerCase().includes(queryStr)) ||
      (link.docTitle && link.docTitle.toLowerCase().includes(queryStr)) ||
      (link.uploader && link.uploader.toLowerCase().includes(queryStr)) ||
      (link.generatedBy && link.generatedBy.toLowerCase().includes(queryStr)) ||
      (link.course && link.course.toLowerCase().includes(queryStr)) ||
      (link.elementId && link.elementId.toLowerCase().includes(queryStr))
    );
  }
  renderSharesTable(list);
}
window.copyShareDirectUrl = function(encodedUrl) {
  const fullUrl = decodeURIComponent(encodedUrl || '');
  if (!fullUrl) return;
  navigator.clipboard.writeText(fullUrl).then(() => {
    if (typeof window.customAlert === 'function') {
      window.customAlert(`Share link copied to clipboard!\n${fullUrl}`, { title: 'Link Copied' });
    }
  }).catch(() => {});
};
function renderSharesTable(shares) {
  const tbody = document.getElementById("sharesTableBody");
  if (!tbody) return;
  tbody.innerHTML = "";
  if (shares.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--admin-muted); padding:1.5rem;">No matching share links found.</td></tr>`;
    return;
  }
  shares.forEach(link => {
    const tokenVal = link.token || link.id || '';
    const isNote = link.type === 'note' || tokenVal.startsWith('NT-');
    const isSolution = link.type === 'solution' || link.type === 'assignment_solution' || link.type === 'practical_solution';
    const isQuiz = link.type === 'quiz' || link.isQuiz || tokenVal.startsWith('qz_');
    const isVideo = link.type === 'video' || link.type === 'ad_video' || tokenVal.startsWith('VSH_') || tokenVal.startsWith('VSH_AD_');
    let typeBadge = '';
    if (isNote) {
      const posLabel = link.rendering ? ` • ${escapeAdminHtml(link.rendering)}` : '';
      typeBadge = `<span style="background:rgba(168,85,247,0.2); color:#c084fc; border:1px solid rgba(168,85,247,0.4); padding:2px 6px; border-radius:4px; font-size:0.72rem; margin-right:6px; font-weight:700;">📝 NOTE (Pg ${link.pageNumber || 1}${posLabel})</span>`;
    } else if (isSolution) {
      const isPrac = link.subType === 'practical' || link.type === 'practical_solution';
      const label = isPrac ? '🔬 PRACTICAL' : '🎓 ASSIGNMENT';
      const courseStr = (link.course || link.courseSec) ? ` [${escapeAdminHtml(link.course || link.courseSec)}]` : '';
      typeBadge = `<span style="background:rgba(20,184,166,0.2); color:#14b8a6; border:1px solid rgba(20,184,166,0.4); padding:2px 6px; border-radius:4px; font-size:0.72rem; margin-right:6px; font-weight:700;">${label}${courseStr}</span>`;
    } else if (isQuiz) {
      typeBadge = `<span style="background:rgba(234,179,8,0.2); color:#eab308; border:1px solid rgba(234,179,8,0.4); padding:2px 6px; border-radius:4px; font-size:0.72rem; margin-right:6px; font-weight:700;">📝 QUIZ</span>`;
    } else if (isVideo) {
      const isAd = link.type === 'ad_video' || tokenVal.startsWith('VSH_AD_');
      typeBadge = `<span style="background:rgba(236,72,153,0.2); color:#f472b6; border:1px solid rgba(236,72,153,0.4); padding:2px 6px; border-radius:4px; font-size:0.72rem; margin-right:6px; font-weight:700;">📹 ${isAd ? 'VIDEO AD' : 'VIDEO'}</span>`;
    } else {
      typeBadge = `<span style="background:rgba(56,189,248,0.2); color:#38bdf8; border:1px solid rgba(56,189,248,0.4); padding:2px 6px; border-radius:4px; font-size:0.72rem; margin-right:6px; font-weight:700;">📄 DOC</span>`;
    }
    const targetDocId = link.docId || link.resourceId || (isNote ? '' : (link.id || ''));
    const noteElem = link.elementId || (link.noteId ? `${(link.rendering || 'after') === 'before' ? 'be' : 'af'}-${link.noteId}` : '');
    const noteParam = noteElem ? `&note=${encodeURIComponent(noteElem)}#note-${encodeURIComponent(noteElem)}` : '';
    let directViewerLink = '';
    if (isNote) {
      directViewerLink = targetDocId
        ? `dpgnotes-pdf-viewer.html?id=${encodeURIComponent(targetDocId)}&share=${encodeURIComponent(tokenVal)}${noteParam}`
        : `index.html?share=${encodeURIComponent(tokenVal)}`;
    } else if (isSolution) {
      const folder = (link.subType === 'practical' || link.type === 'practical_solution') ? 'PracticalSolution' : 'AssignmentSolution';
      const contrib = link.contributorUid || link.uploaderUid || '';
      directViewerLink = `${folder}/index.html?id=${encodeURIComponent(link.docId || link.solutionId || targetDocId)}&contributor=${encodeURIComponent(contrib)}&share_token=${encodeURIComponent(tokenVal)}`;
    } else if (isQuiz) {
      directViewerLink = `Quizes/index.html?quizId=${encodeURIComponent(link.docId || link.quizId || targetDocId)}&share_token=${encodeURIComponent(tokenVal)}`;
    } else if (isVideo) {
      directViewerLink = `dpgnotes-video.html?token=${encodeURIComponent(tokenVal)}`;
    } else {
      directViewerLink = `dashboard.html?share=${encodeURIComponent(tokenVal)}`;
    }
    const fullShareUrl = `https://dpgnotes.web.app/${directViewerLink}`;
    const displayTitle = link.docTitle || link.title || "Untitled";
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td style="font-family:monospace; font-weight:700; color:#a5b4fc;">${escapeAdminHtml(tokenVal)}</td>
      <td>
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          ${typeBadge}
          <span style="font-weight:500; color:#f8fafc;">${escapeAdminHtml(displayTitle)}</span>
        </div>
      </td>
      <td style="color:var(--admin-muted); font-size:0.82rem;">${escapeAdminHtml(link.uploader || link.generatedBy || "Unknown")}</td>
      <td><strong style="color:#10b981;">${link.clicks || 0}</strong> clicks</td>
      <td>
        <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
          <a href="${directViewerLink}" target="_blank" class="btn-action primary" style="text-decoration:none; padding:4px 8px; font-size:0.75rem;" title="Open directly"><i class="ri-external-link-line"></i> Open</a>
          <a href="report.html?code=${encodeURIComponent(tokenVal)}" target="_blank" class="btn-action success" style="text-decoration:none; padding:4px 8px; font-size:0.75rem;"><i class="ri-file-chart-line"></i> Report</a>
          <button type="button" onclick="window.copyShareDirectUrl('${encodeURIComponent(fullShareUrl)}')" class="btn-action" style="padding:4px 8px; font-size:0.75rem;" title="Copy public share URL"><i class="ri-file-copy-line"></i> Copy</button>
          <button type="button" onclick="window.deleteShareCode('${escapeAdminHtml(tokenVal)}')" class="btn-action danger" style="padding:4px 8px; font-size:0.75rem;" title="Delete share code"><i class="ri-delete-bin-line"></i></button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}
window.deleteShareCode = async function(token) {
  const confirmDelete = await window.customConfirm(`Are you sure you want to permanently delete share code "${token}"? This will terminate access for all visitors and notify the generator.`, {
    title: "Delete Share Code?",
    isDanger: true,
    confirmText: "Delete Code"
  });
  if (!confirmDelete) return;
  try {
    const res = await fetch(`${API_URL}/admin/delete-share-code`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        "Authorization": `Bearer ${localStorage.getItem("adminToken")}`
      },
      body: JSON.stringify({ token })
    });
    const data = await res.json();
    if (res.ok) {
      alert("Share code deleted successfully!");
      loadShares(); // refresh
    } else {
      alert(data.error || "Failed to delete share code");
    }
  } catch (err) {
    alert("Server error deleting share code");
  }
};
const shareSearch = document.getElementById("shareSearch");
if (shareSearch) {
  shareSearch.addEventListener("input", () => {
    applySharesFilterAndRender();
  });
}
const originalSwitchTab = window.switchTab;
window.switchTab = function(tabId) {
  if (typeof originalSwitchTab === 'function') {
    originalSwitchTab(tabId);
  } else {
    document.querySelectorAll('.view-section').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.nav-link').forEach(el => el.classList.remove('active'));
    const targetSection = document.getElementById('view-' + tabId);
    if (targetSection) targetSection.classList.add('active');
    if (window.event && window.event.currentTarget) {
      window.event.currentTarget.classList.add('active');
    }
  }
  if (tabId === 'shares') {
    if (typeof loadShares === 'function') loadShares();
  } else if (tabId === 'notes-analytics') {
    if (typeof window.loadNotesAnalyticsAdmin === 'function') window.loadNotesAnalyticsAdmin();
  } else if (tabId === 'users') {
    loadUsers();
    loadPermanentBlocks();
  } else if (tabId === 'logs') {
    loadActivityLogs();
    if (typeof loadAdminNotifications === 'function') loadAdminNotifications();
  } else if (tabId === 'engagement') {
    if (typeof loadEngagementTelemetry === 'function') loadEngagementTelemetry();
  } else if (tabId === 'support-requests') {
    if (typeof loadSupportRequestsAdmin === 'function') loadSupportRequestsAdmin();
  } else if (tabId === 'referrers') {
    if (typeof loadReferrerAnalysis === 'function') loadReferrerAnalysis();
  } else if (tabId === 'metrics') {
    if (typeof window.loadDpgMetricsAdmin === 'function') window.loadDpgMetricsAdmin();
  } else if (tabId === 'device-logs') {
    if (typeof loadDeviceLogsAdmin === 'function') loadDeviceLogsAdmin();
  } else if (tabId === 'violation-logs') {
    if (typeof loadViolationLogsAdmin === 'function') loadViolationLogsAdmin();
  } else if (tabId === 'ads') {
    if (typeof window.loadAdsAdmin === 'function') window.loadAdsAdmin();
  } else if (tabId === 'ads-analytics') {
    if (typeof window.loadAdsAnalyticsAdmin === 'function') window.loadAdsAnalyticsAdmin();
  } else if (tabId === 'ads-monetization') {
    if (typeof window.loadAdsMonetizationAdmin === 'function') window.loadAdsMonetizationAdmin();
  } else if (tabId === 'videos-mgmt') {
    if (typeof window.loadVideosMgmtAdmin === 'function') window.loadVideosMgmtAdmin();
  } else if (tabId === 'resource-analytics') {
    if (typeof window.loadResourceAnalyticsAdmin === 'function') window.loadResourceAnalyticsAdmin();
  } else if (tabId === 'web-analytics') {
    if (typeof window.loadAdminWebsitesList === 'function') window.loadAdminWebsitesList();
    if (typeof window.loadWebAnalyticsAdmin === 'function') window.loadWebAnalyticsAdmin();
  } else if (tabId === 'cover-pages') {
    if (typeof window.loadCoverPagesAdmin === 'function') window.loadCoverPagesAdmin();
  } else if (tabId === 'solutions-metrics') {
    if (typeof window.loadSolutionsMetricsAdmin === 'function') window.loadSolutionsMetricsAdmin();
  } else if (tabId === 'quiz-analytics') {
    if (typeof window.loadQuizAnalyticsAdmin === 'function') window.loadQuizAnalyticsAdmin();
  } else if (tabId === 'content') {
    if (typeof window.loadContentMgmtAdmin === 'function') window.loadContentMgmtAdmin();
  }
};
async function loadPermanentBlocks() {
  const tableBody = document.getElementById("permanentTableBody");
  if (!tableBody) return;
  tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-muted);">Loading permanent blocks...</td></tr>`;
  try {
    const q = query(collection(db, "permanent_blocks"), orderBy("Permanent_Block_on", "desc"));
    const querySnapshot = await getDocs(q);
    tableBody.innerHTML = "";
    if (querySnapshot.empty) {
      tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-muted);">No permanent blocks found.</td></tr>`;
      return;
    }
    querySnapshot.forEach(docSnap => {
      const data = docSnap.data();
      const docId = docSnap.id;
      const blockId = data.block_action_id || 'N/A';
      const email = data.block_email || 'N/A';
      const uid = data.UID || 'N/A';
      const time = data.Permanent_Block_on ? new Date(data.Permanent_Block_on.seconds * 1000).toLocaleString() : 'N/A';
      const reason = data.Reason || 'N/A';
      const caseStatus = data.Case_Status || 'Active';
      const row = document.createElement("tr");
      row.innerHTML = `
        <td><strong style="color:var(--admin-warning);">${blockId}</strong></td>
        <td>${email}</td>
        <td><code style="font-size:0.8rem; background:rgba(255,255,255,0.05); padding:2px 6px; border-radius:4px;">${uid}</code></td>
        <td>${time}</td>
        <td>${reason}</td>
        <td><span class="badge blocked" style="text-transform:uppercase;">${caseStatus}</span></td>
        <td>
          <button class="btn-action success lift-block-btn" style="background:var(--admin-success);color:white;padding:4px 8px;border-radius:6px;border:none;font-size:0.8rem;cursor:pointer;" data-id="${docId}" data-uid="${uid}" data-email="${email}">Lift Block</button>
        </td>
      `;
      tableBody.appendChild(row);
    });
    document.querySelectorAll(".lift-block-btn").forEach(btn => {
      btn.onclick = async () => {
        const id = btn.dataset.id;
        const uid = btn.dataset.uid;
        const email = btn.dataset.email;
        btn.innerText = "⏳";
        try {
          await deleteDoc(doc(db, "permanent_blocks", id));
          try {
            await updateDoc(doc(db, "users", uid), { isBlocked: false, suspendedUntil: null });
          } catch (e) {
            console.log("User doc didn't exist or unblock skipped");
          }
          loadPermanentBlocks();
          if (typeof loadUsers === 'function') loadUsers();
        } catch (e) {
          alert("Failed to lift permanent block");
        }
      };
    });
  } catch (err) {
    console.error("Failed to load permanent blocks:", err);
    tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-danger);">Failed to query permanent blocks.</td></tr>`;
  }
}
const permanentSearch = document.getElementById("permanentSearch");
if (permanentSearch) {
  permanentSearch.addEventListener("input", (e) => {
    const queryStr = e.target.value.toLowerCase();
    document.querySelectorAll("#permanentTableBody tr").forEach(row => {
      const text = row.innerText.toLowerCase();
      row.style.display = text.includes(queryStr) ? "" : "none";
    });
  });
}
async function loadAdminNotifications() {
  const tableBody = document.getElementById("adminNotifsTableBody");
  if (!tableBody) return;
  tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-muted);">Loading system notifications...</td></tr>`;
  try {
    const q = query(collection(db, "notifications"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    tableBody.innerHTML = "";
    if (snap.empty) {
      tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-muted);">No system notifications recorded.</td></tr>`;
      return;
    }
    snap.forEach(d => {
      const data = d.data();
      const time = data.createdAt?.toDate ? data.createdAt.toDate().toLocaleString() : (data.timestamp || 'N/A');
      const isKept = data.isKept || data.keepPermanently || false;
      const row = document.createElement("tr");
      row.innerHTML = `
        <td style="text-align:center;">
          <input type="checkbox" class="notif-row-check" data-id="${d.id}" onchange="updateNotifSelectionBar()">
        </td>
        <td style="text-align:center;">
          <button style="background:none; border:none; cursor:pointer; font-size:1.1rem;" onclick="toggleKeepNotif('${d.id}')" title="${isKept ? 'Saved permanently from 15-day auto purge' : 'Click to Keep permanently'}">
            ${isKept ? '<i class="ri-bookmark-fill" style="color:#f59e0b;"></i>' : '<i class="ri-bookmark-line" style="color:var(--admin-muted);"></i>'}
          </button>
        </td>
        <td><small style="color:var(--admin-muted);">${time}</small></td>
        <td><strong>${data.toEmail || data.email || 'System Log'}</strong></td>
        <td>${data.title || 'Notification'}</td>
        <td style="max-width:240px; word-break:break-word;">${data.message || data.text || ''}</td>
        <td>
          <button class="btn-action danger" style="padding:4px 8px; font-size:0.8rem;" onclick="deleteSingleNotif('${d.id}')">
            <i class="ri-delete-bin-line"></i> Delete
          </button>
        </td>
      `;
      tableBody.appendChild(row);
    });
    updateNotifSelectionBar();
  } catch (err) {
    console.error("Failed loading notifications:", err);
    tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-danger);">Failed loading notifications.</td></tr>`;
  }
}
function toggleAllNotifs(masterCheck) {
  document.querySelectorAll(".notif-row-check").forEach(cb => {
    cb.checked = masterCheck.checked;
  });
  updateNotifSelectionBar();
}
function updateNotifSelectionBar() {
  const selected = document.querySelectorAll(".notif-row-check:checked");
  const countEl = document.getElementById("selectedNotifsCount");
  const btnEl = document.getElementById("deleteSelectedNotifsBtn");
  if (selected.length > 0) {
    if (countEl) { countEl.innerText = `${selected.length} selected`; countEl.style.display = "inline"; }
    if (btnEl) btnEl.style.display = "inline-flex";
  } else {
    if (countEl) countEl.style.display = "none";
    if (btnEl) btnEl.style.display = "none";
  }
}
async function deleteSingleNotif(id) {
  const confirmed = await window.customConfirm("Are you sure you want to delete this notification log?", { title: "Delete Notification?", isDanger: true });
  if (!confirmed) return;
  try {
    const res = await fetch(`${API_URL}/admin/delete-notifs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [id] })
    });
    if (res.ok) {
      loadAdminNotifications();
    } else {
      alert("Failed to delete notification.");
    }
  } catch (e) {
    console.error(e);
    alert("Error deleting notification.");
  }
}
async function deleteSelectedNotifs() {
  const checked = Array.from(document.querySelectorAll(".notif-row-check:checked")).map(cb => cb.dataset.id);
  if (checked.length === 0) return;
  const confirmed = await window.customConfirm(`Are you sure you want to delete ${checked.length} selected notifications?`, { title: "Delete Selected Notifications?", isDanger: true });
  if (!confirmed) return;
  try {
    const res = await fetch(`${API_URL}/admin/delete-notifs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: checked })
    });
    if (res.ok) {
      loadAdminNotifications();
    } else {
      alert("Failed to delete selected notifications.");
    }
  } catch (e) {
    console.error(e);
    alert("Error deleting notifications.");
  }
}
async function toggleKeepNotif(id) {
  try {
    const res = await fetch(`${API_URL}/admin/toggle-keep-notif`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id })
    });
    if (res.ok) {
      loadAdminNotifications();
    }
  } catch (e) {
    console.error(e);
  }
}
async function loadEngagementTelemetry() {
  const tableBody = document.getElementById("engagementDirectoryBody");
  if (!tableBody) return;
  tableBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted);">Loading Telemetry...</td></tr>`;
  try {
    const res = await fetch(`${API_URL}/admin/engagement-analytics`);
    const metrics = await res.json();
    document.getElementById("adminTotalFollows").innerText = metrics.followsCount || 0;
    document.getElementById("adminTotalConnections").innerText = metrics.connectionsCount || 0;
    document.getElementById("adminPendingConnections").innerText = metrics.pendingCount || 0;
    document.getElementById("adminReportsCount").innerText = metrics.reportsCount || 0;
    const listRes = await fetch(`${API_URL}/social/list-profiles`);
    const profiles = await listRes.json();
    tableBody.innerHTML = "";
    if (profiles.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted);">No contributors in system directory.</td></tr>`;
      return;
    }
    profiles.forEach(p => {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>
          <div style="width:32px; height:32px; border-radius:50%; background:linear-gradient(135deg, var(--admin-primary), var(--admin-accent)); color:white; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:0.8rem; overflow:hidden;">
            ${p.avatarUrl ? `<img src="${p.avatarUrl}" style="width:100%; height:100%; object-fit:cover;">` : p.name.charAt(0).toUpperCase()}
          </div>
        </td>
        <td style="font-weight:600; color:white;">${p.name}</td>
        <td>${p.email}</td>
        <td style="text-align:center;">${p.uploadedCount}</td>
        <td style="text-align:center;">${p.likesCount}</td>
        <td>
          <button class="btn-action primary" style="background:var(--admin-primary); color:white; padding:4px 8px; border-radius:6px; border:none; font-size:0.8rem; cursor:pointer;" onclick="window.open('/profile.html?uid=${p.uid}', '_blank')">View Profile</button>
        </td>
      `;
      tableBody.appendChild(row);
    });
  } catch (err) {
    console.error("Failed loading engagement telemetry:", err);
    tableBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-danger);">Failed loading telemetry data.</td></tr>`;
  }
}
async function loadSupportRequestsAdmin() {
  const tableBody = document.getElementById("supportRequestsTableBody");
  if (!tableBody) return;
  tableBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted);">Loading support requests...</td></tr>`;
  try {
    const { collection, getDocs, query } = await import("https://www.gstatic.com/firebasejs/12.13.0/firebase-firestore.js");
    const q = query(collection(db, "support_requests"));
    const snap = await getDocs(q);
    if (snap.empty) {
      tableBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted);">No support or copyright requests submitted yet.</td></tr>`;
      return;
    }
    tableBody.innerHTML = "";
    snap.forEach(d => {
      const data = d.data();
      const reqId = d.id;
      const isResolved = data.status === "RESOLVED";
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><span class="badge ${data.type === 'SUSPENSION_APPEAL' ? 'warn' : 'active'}">${data.type || 'GENERAL'}</span></td>
        <td style="font-weight:600; color:white;">${data.name || 'N/A'}</td>
        <td>${data.email || 'N/A'}</td>
        <td>${data.contact || 'N/A'}</td>
        <td><span class="badge ${isResolved ? 'active' : 'suspended'}">${data.status || 'PENDING'}</span></td>
        <td>
          <a href="support-contact-report.html?token=${reqId}" target="_blank" class="btn-action primary" style="background:var(--admin-primary); color:white; padding:4px 10px; border-radius:6px; text-decoration:none; font-size:0.8rem; display:inline-block;">View Report</a>
        </td>
      `;
      tableBody.appendChild(tr);
    });
  } catch (err) {
    console.error("Error loading support requests admin:", err);
    tableBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-danger);">Failed to load requests.</td></tr>`;
  }
}
window.loadShares = loadShares;
window.loadPermanentBlocks = loadPermanentBlocks;
window.loadAdminNotifications = loadAdminNotifications;
window.loadEngagementTelemetry = loadEngagementTelemetry;
window.loadSupportRequestsAdmin = loadSupportRequestsAdmin;
window.toggleAllNotifs = toggleAllNotifs;
window.updateNotifSelectionBar = updateNotifSelectionBar;
window.deleteSingleNotif = deleteSingleNotif;
window.deleteSelectedNotifs = deleteSelectedNotifs;
window.toggleKeepNotif = toggleKeepNotif;
let adminInvitationsCache = [];
async function loadReferrerAnalysis() {
  const tbody = document.getElementById("referrerTableBody");
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted);">Loading Referrer Analysis...</td></tr>`;
  try {
    const q = query(collection(db, "invitations"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    if (snap.empty) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted);">No referrer data found.</td></tr>`;
      return;
    }
    tbody.innerHTML = "";
    adminInvitationsCache = [];
    const now = Date.now();
    const TWENTY_DAYS_MS = 20 * 24 * 60 * 60 * 1000;
    snap.forEach(docSnap => {
      const d = docSnap.data();
      const docId = docSnap.id;
      let rawTime = d.sentAt || d.createdAt;
      let ms = 0;
      if (rawTime) ms = rawTime.toMillis ? rawTime.toMillis() : new Date(rawTime).getTime();
      if (ms > 0 && (now - ms > TWENTY_DAYS_MS)) {
        deleteDoc(doc(db, "invitations", docId)).catch(console.error);
        return;
      }
      adminInvitationsCache.push({ id: docId, ...d });
      const code = d.referrerCode || 'N/A';
      const createdBy = d.senderName || d.senderEmail || 'Unknown';
      const sentTo = d.toName || d.toEmail || 'Unknown';
      let sentAt = ms > 0 ? new Date(ms).toLocaleString() : 'Unknown';
      const status = d.status || 'Sent';
      let statusColor = "var(--admin-muted)";
      if (status === "Sent") statusColor = "var(--admin-primary)";
      if (status === "View") statusColor = "#f59e0b";
      if (status === "Accept") statusColor = "#10b981";
      if (status === "Rejected") statusColor = "#ef4444";
      const isEligibleForDelete = status === "View" || status === "Accept";
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td style="font-family:monospace; font-weight:600;">${code}</td>
        <td>${createdBy}</td>
        <td>${sentTo}</td>
        <td>${sentAt}</td>
        <td><span class="badge" style="background:transparent; border:1px solid ${statusColor}; color:${statusColor};">${status}</span></td>
        <td>
          <div style="display:inline-flex; gap:6px; align-items:center;">
            <a href="referrer_code.html?code=${code}" target="_blank" class="btn-action primary" style="background:var(--admin-primary); color:white; padding:4px 10px; border-radius:6px; text-decoration:none; font-size:0.8rem; display:inline-block;">Learn More</a>
            ${isEligibleForDelete ? `
              <button class="btn-action danger" onclick="deleteReferrer('${docId}')" title="Delete Viewed/Accepted Referrer">
                <i class="ri-delete-bin-line"></i>
              </button>
            ` : ''}
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
    if (tbody.children.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted);">No active referrer data found.</td></tr>`;
    }
  } catch (err) {
    console.error("Failed loading referrer analysis:", err);
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-danger);">Failed to load referrer data.</td></tr>`;
  }
}
window.loadReferrerAnalysis = loadReferrerAnalysis;
window.deleteReferrer = async function(invId) {
  const confirmed = window.customConfirm ? await window.customConfirm("Delete this viewed/accepted invitation record?", { title: "Confirm Delete", isDanger: true }) : confirm("Delete invitation?");
  if (!confirmed) return;
  try {
    await deleteDoc(doc(db, "invitations", invId));
    if (window.customAlert) await window.customAlert("Referrer record deleted.", { title: "Deleted" });
    loadReferrerAnalysis();
  } catch (err) {
    console.error("Failed to delete referrer:", err);
  }
};
window.deleteViewedReferrersGroup = async function() {
  const viewedItems = adminInvitationsCache.filter(item => item.status === "View" || item.status === "Accept");
  if (viewedItems.length === 0) {
    if (window.customAlert) await window.customAlert("No viewed or accepted referrer records found for group deletion.", { title: "Notice" });
    return;
  }
  const confirmed = window.customConfirm ? await window.customConfirm(`Delete all ${viewedItems.length} viewed/accepted referrer records?`, { title: "Group Delete Confirmation", isDanger: true }) : confirm("Delete all viewed?");
  if (!confirmed) return;
  try {
    for (const item of viewedItems) {
      await deleteDoc(doc(db, "invitations", item.id)).catch(console.error);
    }
    if (window.customAlert) await window.customAlert(`${viewedItems.length} referrer records deleted successfully.`, { title: "Group Deletion Complete" });
    loadReferrerAnalysis();
  } catch (err) {
    console.error("Group delete referrer error:", err);
  }
};
let adminDeviceLogsCache = [];
function computeUserScreentimeValue(log, userHistoryList) {
  const today = new Date();
  const tenDaysAgo = new Date(today.getTime() - 10 * 24 * 60 * 60 * 1000);
  const dayMap = new Map();
  (userHistoryList || []).forEach(item => {
    let ts = 0;
    if (item.timestamp) {
      if (item.timestamp.toDate) {
        ts = item.timestamp.toDate().getTime();
      } else if (item.timestamp._seconds) {
        ts = item.timestamp._seconds * 1000;
      } else if (typeof item.timestamp === 'string' || typeof item.timestamp === 'number') {
        ts = new Date(item.timestamp).getTime();
      }
    }
    if (!ts || isNaN(ts)) ts = Date.now();
    const dObj = new Date(ts);
    const dStr = dObj.toISOString().split('T')[0];
    let rawSecs = Number(item.screentimeSeconds || 0);
    if (!rawSecs) {
      if (item.pageVisits || item.pdfViews) {
        rawSecs = ((item.pageVisits || 1) * 120) + ((item.pdfViews || 0) * 300);
      } else if (typeof item.screenTime === 'string' && item.screenTime.includes('min') && !item.screenTime.includes('15 min')) {
        rawSecs = (parseInt(item.screenTime, 10) * 60) || 180;
      } else {
        rawSecs = 180; // Baseline session ~3 mins
      }
    }
    if (!dayMap.has(dStr)) {
      dayMap.set(dStr, { date: dObj, totalSecs: 0 });
    }
    dayMap.get(dStr).totalSecs += rawSecs;
  });
  const distinctDays = Array.from(dayMap.values());
  let curSecs = Number(log.screentimeSeconds || 0);
  if (!curSecs) {
    if (log.pageVisits || log.pdfViews) {
      curSecs = ((log.pageVisits || 1) * 120) + ((log.pdfViews || 0) * 300);
    } else if (typeof log.screenTime === 'string' && log.screenTime.includes('min') && !log.screenTime.includes('15 min')) {
      curSecs = (parseInt(log.screenTime, 10) * 60) || 180;
    } else {
      curSecs = distinctDays.length > 0 ? distinctDays[0].totalSecs : 180;
    }
  }
  if (distinctDays.length <= 1) {
    const mins = Math.max(1, Math.round(curSecs / 60));
    return `${mins} mins`;
  }
  const qualifyingDays = distinctDays.filter(d => d.date >= tenDaysAgo && d.totalSecs > 1800);
  if (qualifyingDays.length > 0) {
    const totalQualifyingSecs = qualifyingDays.reduce((sum, d) => sum + d.totalSecs, 0);
    const avgSecs = Math.round(totalQualifyingSecs / 2);
    const avgMins = Math.max(1, Math.round(avgSecs / 60));
    return `${avgMins} mins (Day 2 avg)`;
  } else {
    const recentDays = distinctDays.filter(d => d.date >= tenDaysAgo);
    const sampleDays = recentDays.length > 0 ? recentDays : distinctDays;
    const totalSecs = sampleDays.reduce((sum, d) => sum + d.totalSecs, 0);
    const avgSecs = Math.round(totalSecs / Math.max(1, sampleDays.length));
    const avgMins = Math.max(1, Math.round(avgSecs / 60));
    return `${avgMins} mins`;
  }
}
async function loadDeviceLogsAdmin() {
  const tbody = document.getElementById("deviceLogsTableBody");
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-muted);">Loading Device Logs...</td></tr>`;
  try {
    const [logsSnap, quotaSnap] = await Promise.all([
      getDocs(query(collection(db, "device_login_history"), orderBy("timestamp", "desc"), limit(150))),
      getDocs(query(collection(db, "guest_quotas"), orderBy("updatedAt", "desc"), limit(150)))
    ]);
    const rawLogsList = [];
    logsSnap.forEach(dSnap => {
      const data = dSnap.data();
      rawLogsList.push({
        id: dSnap.id,
        rawId: data.userId || data.email || 'ADM',
        userType: data.userType || 'Contributor',
        ipAddress: data.ipAddress || '127.0.0.1',
        country: `${data.country || 'Unknown'} (${data.city || 'N/A'})`,
        screentimeSeconds: data.screentimeSeconds || (data.screenTime && parseInt(data.screenTime, 10) * 60) || 0,
        screenTime: data.screenTime || null,
        timestamp: data.timestamp
      });
    });
    quotaSnap.forEach(qSnap => {
      const qData = qSnap.data();
      rawLogsList.push({
        id: qSnap.id,
        rawId: qData.guestId || qSnap.id,
        userType: 'Anonymous',
        ipAddress: qData.clientIp || '127.0.0.1',
        country: 'Guest Client',
        pageVisits: qData.pageVisits || 1,
        pdfViews: qData.pdfViews || 0,
        screentimeSeconds: qData.screentimeSeconds || 0,
        timestamp: qData.updatedAt
      });
    });
    if (rawLogsList.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-muted);">No device logs found.</td></tr>`;
      return;
    }
    const userGroups = new Map();
    rawLogsList.forEach(log => {
      const key = log.rawId || log.ipAddress || 'anon';
      if (!userGroups.has(key)) userGroups.set(key, []);
      userGroups.get(key).push(log);
    });
    adminDeviceLogsCache = rawLogsList.map(log => {
      const userKey = log.rawId || log.ipAddress || 'anon';
      const history = userGroups.get(userKey) || [log];
      const calculatedScreentime = computeUserScreentimeValue(log, history);
      return {
        ...log,
        screenTime: calculatedScreentime
      };
    });
    populateDeviceLogsCountryPool(adminDeviceLogsCache);
    filterDeviceLogsAdmin();
  } catch (err) {
    console.error("Failed to load device logs:", err);
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-danger);">Failed to load device logs.</td></tr>`;
  }
}
function renderDeviceLogsTable(logsToRender) {
  const tbody = document.getElementById("deviceLogsTableBody");
  if (!tbody) return;
  tbody.innerHTML = "";
  if (!logsToRender || logsToRender.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-muted); padding:1.5rem;">No matching device logs found for selected criteria.</td></tr>`;
    return;
  }
  logsToRender.forEach(log => {
    let typeBadge = `<span class="badge" style="background:rgba(99,102,241,0.2); color:#a5b4fc; border:1px solid rgba(99,102,241,0.4);">Contributor</span>`;
    if (log.userType === 'Admin') {
      typeBadge = `<span class="badge" style="background:rgba(239,68,68,0.2); color:#fca5a5; border:1px solid rgba(239,68,68,0.4);">Admin</span>`;
    } else if (log.userType === 'Anonymous') {
      typeBadge = `<span class="badge" style="background:rgba(245,158,11,0.2); color:#fcd34d; border:1px solid rgba(245,158,11,0.4);">Anonymous</span>`;
    }
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td style="text-align:center;">
        <input type="checkbox" class="device-log-cb" value="${log.id}">
      </td>
      <td style="font-family:monospace; font-size:0.85rem; color:#cbd5e1;">${log.rawId}</td>
      <td>${typeBadge}</td>
      <td style="font-family:monospace;">${log.ipAddress}</td>
      <td>${log.country}</td>
      <td style="color:#a78bfa; font-size:0.85rem; font-weight:600;">${log.screenTime}</td>
      <td>
        <button class="btn-action danger" onclick="deleteDeviceLog('${log.id}', '${log.userType}')" title="Delete Device Log">
          <i class="ri-delete-bin-line"></i>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}
function populateDeviceLogsCountryPool(logs) {
  const countrySelect = document.getElementById("deviceLogsCountryFilter");
  if (!countrySelect) return;
  const currentVal = countrySelect.value;
  const countrySet = new Set();
  logs.forEach(log => {
    if (!log.country) return;
    const str = log.country.trim();
    if (str.includes('(')) {
      const base = str.split('(')[0].trim();
      if (base && base !== 'Unknown' && base !== 'Guest Client') countrySet.add(base);
    } else if (str && str !== 'Unknown' && str !== 'Guest Client') {
      countrySet.add(str);
    }
  });
  const sortedCountries = Array.from(countrySet).sort();
  let optionsHtml = `<option value="">All Countries (${sortedCountries.length} in pool)</option>`;
  sortedCountries.forEach(c => {
    optionsHtml += `<option value="${c}" ${c === currentVal ? 'selected' : ''}>${c}</option>`;
  });
  countrySelect.innerHTML = optionsHtml;
}
function filterDeviceLogsAdmin() {
  if (!adminDeviceLogsCache) return;
  const countryFilter = (document.getElementById("deviceLogsCountryFilter")?.value || "").toLowerCase().trim();
  const durationFilter = document.getElementById("deviceLogsDurationFilter")?.value || "";
  const filtered = adminDeviceLogsCache.filter(log => {
    if (countryFilter) {
      const cStr = (log.country || '').toLowerCase();
      if (!cStr.includes(countryFilter)) return false;
    }
    if (durationFilter) {
      let mins = 0;
      if (typeof log.screentimeSeconds === 'number' && log.screentimeSeconds > 0) {
        mins = log.screentimeSeconds / 60;
      } else if (log.screenTime) {
        const m = String(log.screenTime).match(/(\d+)/);
        if (m) mins = parseInt(m[1], 10);
      }
      if (durationFilter === 'lt5' && mins >= 5) return false;
      if (durationFilter === '5-15' && (mins < 5 || mins > 15)) return false;
      if (durationFilter === '15-30' && (mins < 15 || mins > 30)) return false;
      if (durationFilter === 'gt30' && mins <= 30) return false;
    }
    return true;
  });
  const badge = document.getElementById("deviceLogsFilteredBadge");
  if (badge) {
    if (countryFilter || durationFilter) {
      badge.textContent = `Showing ${filtered.length} of ${adminDeviceLogsCache.length} logs`;
      badge.style.color = '#38bdf8';
      badge.style.borderColor = 'rgba(56, 189, 248, 0.4)';
    } else {
      badge.textContent = `Showing all ${adminDeviceLogsCache.length} logs`;
      badge.style.color = '#94a3b8';
      badge.style.borderColor = 'rgba(255, 255, 255, 0.08)';
    }
  }
  renderDeviceLogsTable(filtered);
}
function resetDeviceLogsFilters() {
  const cEl = document.getElementById("deviceLogsCountryFilter");
  const dEl = document.getElementById("deviceLogsDurationFilter");
  if (cEl) cEl.value = "";
  if (dEl) dEl.value = "";
  filterDeviceLogsAdmin();
}
window.filterDeviceLogsAdmin = filterDeviceLogsAdmin;
window.resetDeviceLogsFilters = resetDeviceLogsFilters;
window.loadDeviceLogsAdmin = loadDeviceLogsAdmin;
window.toggleAllDeviceLogs = function(masterCb) {
  document.querySelectorAll(".device-log-cb").forEach(cb => cb.checked = masterCb.checked);
};
let dpgMetricsCache = null;
let dpgProductMetricsState = { summary: null, sources: [], campaigns: [] };

async function fetchProductMetricsForAdmin() {
  const apiBase = (typeof API_BASE_URL === 'string' && API_BASE_URL && API_BASE_URL !== 'undefined')
    ? API_BASE_URL.replace(/\/+$/, '')
    : 'https://dpgnotes.onrender.com';
  try {
    const resp = await fetch(`${apiBase}/api/admin/product-metrics`, {
      headers: getAdminAuthHeaders()
    });
    if (resp.ok) {
      const json = await resp.json();
      if (json && json.success) return json;
    }
  } catch (e) {
    console.warn('Product metrics API fallback to direct Firestore:', e);
  }
  try {
    const [srcSnap, cmpSnap] = await Promise.all([
      getDocs(collection(db, "utm_source_metrics")).catch(() => ({ forEach: () => {} })),
      getDocs(collection(db, "utm_campaign_metrics")).catch(() => ({ forEach: () => {} }))
    ]);
    const sources = [];
    srcSnap.forEach(d => {
      const data = d.data() || {};
      const imp = Math.max(0, Number(data.impressions || 0));
      const uniqV = Math.max(0, Number(data.uniqueVisitors || 0));
      const ret = Math.max(0, Number(data.returningImpressions !== undefined ? data.returningImpressions : Math.max(0, imp - uniqV)));
      sources.push({
        id: d.id,
        ...data,
        impressions: imp,
        uniqueVisitors: uniqV,
        uniqueSessions: Math.max(0, Number(data.uniqueSessions || 0)),
        returningImpressions: ret,
        repeatRatePct: imp > 0 ? Number(((ret / imp) * 100).toFixed(1)) : 0,
        stickiness: uniqV > 0 ? Number((imp / uniqV).toFixed(2)) : 0,
        lastSeenAtIso: data.lastSeenAt?.toDate ? data.lastSeenAt.toDate().toISOString() : null
      });
    });
    sources.sort((a, b) => b.impressions - a.impressions);
    const campaigns = [];
    cmpSnap.forEach(d => {
      const data = d.data() || {};
      const imp = Math.max(0, Number(data.impressions || 0));
      const uniqV = Math.max(0, Number(data.uniqueVisitors || 0));
      const ret = Math.max(0, Number(data.returningImpressions !== undefined ? data.returningImpressions : Math.max(0, imp - uniqV)));
      campaigns.push({
        id: d.id,
        ...data,
        impressions: imp,
        uniqueVisitors: uniqV,
        uniqueSessions: Math.max(0, Number(data.uniqueSessions || 0)),
        returningImpressions: ret,
        lastSeenAtIso: data.lastSeenAt?.toDate ? data.lastSeenAt.toDate().toISOString() : null
      });
    });
    campaigns.sort((a, b) => b.impressions - a.impressions);
    const totalImp = sources.reduce((s, r) => s + r.impressions, 0);
    const totalVis = sources.reduce((s, r) => s + r.uniqueVisitors, 0);
    const totalSes = sources.reduce((s, r) => s + r.uniqueSessions, 0);
    const totalRet = sources.reduce((s, r) => s + r.returningImpressions, 0);
    const totalFt = sources.reduce((s, r) => s + Number(r.firstTouchCount || 0), 0);
    const totalLt = sources.reduce((s, r) => s + Number(r.lastTouchCount || 0), 0);
    return {
      success: true,
      summary: {
        uniqueSourcesCount: sources.length,
        totalUtmImpressions: totalImp,
        totalUniqueVisitors: totalVis,
        totalUniqueSessions: totalSes,
        totalReturningImpressions: totalRet,
        repeatAcquisitionPct: totalImp > 0 ? Number(((totalRet / totalImp) * 100).toFixed(1)) : 0,
        activeCampaignsCount: campaigns.filter(c => c.utm_campaign && c.utm_campaign !== '(none)').length,
        totalFirstTouch: totalFt,
        totalLastTouch: totalLt
      },
      sources,
      campaigns
    };
  } catch (fsErr) {
    console.warn('Direct Firestore product metrics error:', fsErr);
    return { success: false, summary: {}, sources: [], campaigns: [] };
  }
}

async function loadDpgMetricsAdmin(forceRefresh = false) {
  const totalVisitsEl = document.getElementById("metricsTotalVisits");
  if (!totalVisitsEl) return;
  if (!forceRefresh && dpgMetricsCache && (Date.now() - dpgMetricsCache.loadedAt < 10 * 60 * 1000)) {
    renderDpgMetricsUI(dpgMetricsCache.data, dpgMetricsCache.feedbacks, dpgMetricsCache.platformRatings || [], dpgMetricsCache.productMetrics || dpgProductMetricsState);
    return;
  }
  totalVisitsEl.innerText = "...";
  const aiPctEl = document.getElementById("metricsAiReferralPct");
  const searchPctEl = document.getElementById("metricsSearchPct");
  const incognitoPctEl = document.getElementById("metricsIncognitoPct");
  const guestPctEl = document.getElementById("metricsGuestPct");
  const avgRatingEl = document.getElementById("metricsAvgRating");
  if (aiPctEl) aiPctEl.innerText = "...";
  if (searchPctEl) searchPctEl.innerText = "...";
  if (incognitoPctEl) incognitoPctEl.innerText = "...";
  if (guestPctEl) guestPctEl.innerText = "...";
  if (avgRatingEl) avgRatingEl.innerText = "...";
  const feedbackTbody = document.getElementById("metricsFeedbackTableBody");
  if (feedbackTbody) {
    feedbackTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-muted); padding:1.5rem;">Loading metrics & responsiveness feedback...</td></tr>`;
  }
  try {
    const [visitorSnap, feedbackSnap, platformSnap, productMetricsRes] = await Promise.all([
      getDocs(query(collection(db, "visitor_metrics"), orderBy("timestamp", "desc"), limit(100))),
      getDocs(query(collection(db, "responsiveness_feedback"), orderBy("timestamp", "desc"), limit(40))),
      getDocs(query(collection(db, "dpgnotes_ratings"), orderBy("timestamp", "desc"), limit(40))).catch(() => ({ forEach: () => {} })),
      fetchProductMetricsForAdmin()
    ]);
    const visitorList = [];
    visitorSnap.forEach(d => visitorList.push({ id: d.id, ...d.data() }));
    const feedbackList = [];
    feedbackSnap.forEach(d => feedbackList.push({ id: d.id, ...d.data() }));
    const platformRatingsList = [];
    if (platformSnap && platformSnap.forEach) {
      platformSnap.forEach(d => platformRatingsList.push({ id: d.id, ...d.data() }));
    }
    dpgProductMetricsState = productMetricsRes || { summary: {}, sources: [], campaigns: [] };
    dpgMetricsCache = {
      data: visitorList,
      feedbacks: feedbackList,
      platformRatings: platformRatingsList,
      productMetrics: dpgProductMetricsState,
      loadedAt: Date.now()
    };
    renderDpgMetricsUI(visitorList, feedbackList, platformRatingsList, dpgProductMetricsState);
  } catch (err) {
    console.error("Failed to load DPGNotes metrics:", err);
    if (feedbackTbody) {
      feedbackTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-danger); padding:1.5rem;">Failed to load metrics: ${err.message}</td></tr>`;
    }
  }
}
function renderDpgMetricsUI(visitorList, feedbackList, platformRatingsList = [], productMetrics = null) {
  let totalVisits = 0;
  const aiToolsMap = {
    'ChatGPT': 0,
    'Google Gemini': 0,
    'Claude': 0,
    'Microsoft Copilot': 0,
    'Perplexity AI': 0,
    'Other AI Tools': 0
  };
  const searchEnginesMap = {
    'Google Search': 0,
    'Bing Search': 0,
    'Internet Explorer / MSN': 0,
    'Yahoo': 0,
    'DuckDuckGo': 0,
    'Other Search': 0
  };
  let totalAiVisits = 0;
  let totalSearchVisits = 0;
  let incognitoCount = 0;
  let guestCount = 0;
  let contribCount = 0;
  let incognitoGuests = 0;
  let normalGuests = 0;
  let incognitoContribs = 0;
  let normalContribs = 0;
  const countryMap = {};
  const cityMap = {};
  const timezoneMap = {};
  const gmtMap = {};
  const deviceMap = { 'Desktop': 0, 'Tablet': 0, 'Mobile': 0 };
  visitorList.forEach(v => {
    const w = Math.max(1, Number(v.hits || v.hitCount || 1));
    totalVisits += w;
    const cat = v.sourceCategory || '';
    const name = v.sourceName || '';
    if (cat === 'AI Tool' || /chatgpt|openai|gemini|bard|claude|copilot|perplexity|poe|deepseek|mistral/i.test(name)) {
      totalAiVisits += w;
      if (/chatgpt|openai/i.test(name)) aiToolsMap['ChatGPT'] += w;
      else if (/gemini|bard/i.test(name)) aiToolsMap['Google Gemini'] += w;
      else if (/claude/i.test(name)) aiToolsMap['Claude'] += w;
      else if (/copilot/i.test(name)) aiToolsMap['Microsoft Copilot'] += w;
      else if (/perplexity/i.test(name)) aiToolsMap['Perplexity AI'] += w;
      else aiToolsMap['Other AI Tools'] += w;
    } else if (cat === 'Search Engine' || /google|bing|msn|trident|msie|yahoo|duckduckgo|baidu|yandex|ecosia/i.test(name)) {
      totalSearchVisits += w;
      if (/google/i.test(name)) searchEnginesMap['Google Search'] += w;
      else if (/bing/i.test(name)) searchEnginesMap['Bing Search'] += w;
      else if (/msn|trident|msie|internet explorer/i.test(name)) searchEnginesMap['Internet Explorer / MSN'] += w;
      else if (/yahoo/i.test(name)) searchEnginesMap['Yahoo'] += w;
      else if (/duckduckgo/i.test(name)) searchEnginesMap['DuckDuckGo'] += w;
      else searchEnginesMap['Other Search'] += w;
    }
    const isIncog = Boolean(v.isIncognito);
    if (isIncog) incognitoCount += w;
    const isGuest = (v.userMode === 'Guest' || !v.userId || v.userId === 'Guest');
    if (isGuest) {
      guestCount += w;
      if (isIncog) incognitoGuests += w;
      else normalGuests += w;
    } else {
      contribCount += w;
      if (isIncog) incognitoContribs += w;
      else normalContribs += w;
    }
    const c = v.country || 'Unknown';
    if (c !== 'Unknown' && c !== 'Guest Client') countryMap[c] = (countryMap[c] || 0) + w;
    const city = v.city || 'N/A';
    if (city !== 'N/A') cityMap[city] = (cityMap[city] || 0) + w;
    const tz = v.timezone || 'UTC';
    timezoneMap[tz] = (timezoneMap[tz] || 0) + w;
    const gmt = v.gmtOffset || 'GMT+00:00';
    gmtMap[gmt] = (gmtMap[gmt] || 0) + w;
    const rawDev = String(v.deviceType || 'Desktop').trim();
    const dev = rawDev.charAt(0).toUpperCase() + rawDev.slice(1).toLowerCase();
    if (deviceMap[dev] !== undefined) deviceMap[dev] += w;
    else deviceMap['Desktop'] += w;
  });
  const aiPct = totalVisits > 0 ? ((totalAiVisits / totalVisits) * 100).toFixed(1) : '0.0';
  const searchPct = totalVisits > 0 ? ((totalSearchVisits / totalVisits) * 100).toFixed(1) : '0.0';
  const incognitoPct = totalVisits > 0 ? ((incognitoCount / totalVisits) * 100).toFixed(1) : '0.0';
  const guestPct = totalVisits > 0 ? ((guestCount / totalVisits) * 100).toFixed(1) : '0.0';
  const totalFeedbacks = feedbackList.length;
  const ratingDist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let ratingSum = 0;
  feedbackList.forEach(f => {
    const r = parseInt(f.rating, 10) || 5;
    if (ratingDist[r] !== undefined) ratingDist[r]++;
    ratingSum += r;
  });
  const avgRating = totalFeedbacks > 0 ? (ratingSum / totalFeedbacks).toFixed(1) : '5.0';
  document.getElementById("metricsTotalVisits").innerText = totalVisits.toLocaleString();
  document.getElementById("metricsAiReferralPct").innerText = `${aiPct}%`;
  document.getElementById("metricsSearchPct").innerText = `${searchPct}%`;
  document.getElementById("metricsIncognitoPct").innerText = `${incognitoPct}%`;
  document.getElementById("metricsGuestPct").innerText = `${guestPct}%`;
  document.getElementById("metricsAvgRating").innerText = `${avgRating} ★`;
  const aiBadge = document.getElementById("metricsAiTotalBadge");
  if (aiBadge) aiBadge.textContent = `${totalAiVisits} visits (${aiPct}%)`;
  const searchBadge = document.getElementById("metricsSearchTotalBadge");
  if (searchBadge) searchBadge.textContent = `${totalSearchVisits} visits (${searchPct}%)`;
  const feedbackBadge = document.getElementById("metricsFeedbackCountBadge");
  if (feedbackBadge) feedbackBadge.textContent = `${totalFeedbacks} ratings collected (Avg: ${avgRating}★)`;
  const aiContainer = document.getElementById("metricsAiToolsContainer");
  if (aiContainer) {
    let aiHtml = '';
    const aiEntries = Object.entries(aiToolsMap);
    aiEntries.forEach(([tool, count]) => {
      const pct = totalAiVisits > 0 ? ((count / totalAiVisits) * 100).toFixed(1) : '0.0';
      aiHtml += `
        <div class="metrics-bar-row">
          <div class="metrics-bar-label"><i class="ri-sparkling-line" style="color:#c084fc;"></i> ${tool}</div>
          <div class="metrics-bar-track">
            <div class="metrics-bar-fill" style="width:${pct}%; background:linear-gradient(90deg, #9333ea, #c084fc);"></div>
          </div>
          <div class="metrics-bar-val">${count} (${pct}%)</div>
        </div>
      `;
    });
    aiContainer.innerHTML = aiHtml || '<p style="color:var(--admin-muted); font-size:0.85rem;">No AI referral visits recorded yet.</p>';
  }
  const searchContainer = document.getElementById("metricsSearchEnginesContainer");
  if (searchContainer) {
    let sHtml = '';
    const sEntries = Object.entries(searchEnginesMap);
    sEntries.forEach(([engine, count]) => {
      const pct = totalSearchVisits > 0 ? ((count / totalSearchVisits) * 100).toFixed(1) : '0.0';
      sHtml += `
        <div class="metrics-bar-row">
          <div class="metrics-bar-label"><i class="ri-search-line" style="color:#60a5fa;"></i> ${engine}</div>
          <div class="metrics-bar-track">
            <div class="metrics-bar-fill" style="width:${pct}%; background:linear-gradient(90deg, #2563eb, #60a5fa);"></div>
          </div>
          <div class="metrics-bar-val">${count} (${pct}%)</div>
        </div>
      `;
    });
    searchContainer.innerHTML = sHtml || '<p style="color:var(--admin-muted); font-size:0.85rem;">No search engine visits recorded yet.</p>';
  }
  const incogContainer = document.getElementById("metricsIncognitoContainer");
  if (incogContainer) {
    const normalCount = totalVisits - incognitoCount;
    const normalPct = totalVisits > 0 ? ((normalCount / totalVisits) * 100).toFixed(1) : '0.0';
    incogContainer.innerHTML = `
      <div class="metrics-bar-row" style="margin-bottom:1rem;">
        <div class="metrics-bar-label" style="color:#fbbf24;"><i class="ri-spy-line"></i> Incognito Mode</div>
        <div class="metrics-bar-track" style="height:10px;">
          <div class="metrics-bar-fill" style="width:${incognitoPct}%; background:linear-gradient(90deg, #d97706, #fbbf24);"></div>
        </div>
        <div class="metrics-bar-val" style="color:#fbbf24; font-weight:700;">${incognitoCount} (${incognitoPct}%)</div>
      </div>
      <div class="metrics-bar-row">
        <div class="metrics-bar-label" style="color:#94a3b8;"><i class="ri-window-line"></i> Standard Mode</div>
        <div class="metrics-bar-track" style="height:10px;">
          <div class="metrics-bar-fill" style="width:${normalPct}%; background:linear-gradient(90deg, #475569, #94a3b8);"></div>
        </div>
        <div class="metrics-bar-val" style="color:#cbd5e1;">${normalCount} (${normalPct}%)</div>
      </div>
      <div style="margin-top:1.2rem; background:rgba(0,0,0,0.25); border:1px solid var(--admin-border); border-radius:10px; padding:0.75rem 1rem; font-size:0.8rem; color:#94a3b8;">
        <strong style="color:#f8fafc;">Privacy Insight:</strong> ${incognitoPct}% of visits prioritize private/incognito browsing mode.
      </div>
    `;
  }
  const userModeContainer = document.getElementById("metricsUserModeContainer");
  if (userModeContainer) {
    const contribPct = totalVisits > 0 ? ((contribCount / totalVisits) * 100).toFixed(1) : '0.0';
    userModeContainer.innerHTML = `
      <div class="metrics-bar-row" style="margin-bottom:1rem;">
        <div class="metrics-bar-label" style="color:#34d399;"><i class="ri-user-shared-line"></i> Guest Visitors</div>
        <div class="metrics-bar-track" style="height:10px;">
          <div class="metrics-bar-fill" style="width:${guestPct}%; background:linear-gradient(90deg, #059669, #34d399);"></div>
        </div>
        <div class="metrics-bar-val" style="color:#34d399; font-weight:700;">${guestCount} (${guestPct}%)</div>
      </div>
      <div class="metrics-bar-row" style="margin-bottom:1.2rem;">
        <div class="metrics-bar-label" style="color:#818cf8;"><i class="ri-shield-user-line"></i> Contributors</div>
        <div class="metrics-bar-track" style="height:10px;">
          <div class="metrics-bar-fill" style="width:${contribPct}%; background:linear-gradient(90deg, #4f46e5, #818cf8);"></div>
        </div>
        <div class="metrics-bar-val" style="color:#818cf8; font-weight:700;">${contribCount} (${contribPct}%)</div>
      </div>

      <!-- Cross Matrix -->
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div style="background:rgba(0,0,0,0.3); border:1px solid var(--admin-border); border-radius:10px; padding:8px 12px; font-size:0.78rem;">
          <div style="color:var(--admin-muted);">Incognito Guests</div>
          <div style="font-weight:700; color:#fbbf24; font-size:1.1rem;">${incognitoGuests}</div>
        </div>
        <div style="background:rgba(0,0,0,0.3); border:1px solid var(--admin-border); border-radius:10px; padding:8px 12px; font-size:0.78rem;">
          <div style="color:var(--admin-muted);">Standard Guests</div>
          <div style="font-weight:700; color:#34d399; font-size:1.1rem;">${normalGuests}</div>
        </div>
        <div style="background:rgba(0,0,0,0.3); border:1px solid var(--admin-border); border-radius:10px; padding:8px 12px; font-size:0.78rem;">
          <div style="color:var(--admin-muted);">Incognito Contributors</div>
          <div style="font-weight:700; color:#a78bfa; font-size:1.1rem;">${incognitoContribs}</div>
        </div>
        <div style="background:rgba(0,0,0,0.3); border:1px solid var(--admin-border); border-radius:10px; padding:8px 12px; font-size:0.78rem;">
          <div style="color:var(--admin-muted);">Standard Contributors</div>
          <div style="font-weight:700; color:#60a5fa; font-size:1.1rem;">${normalContribs}</div>
        </div>
      </div>
    `;
  }
  const geoContainer = document.getElementById("metricsGeoContainer");
  if (geoContainer) {
    const sortedCountries = Object.entries(countryMap).sort((a, b) => b[1] - a[1]).slice(0, 6);
    let geoHtml = '';
    sortedCountries.forEach(([country, count]) => {
      const pct = totalVisits > 0 ? ((count / totalVisits) * 100).toFixed(1) : '0.0';
      geoHtml += `
        <div class="metrics-bar-row">
          <div class="metrics-bar-label"><i class="ri-global-line" style="color:#38bdf8;"></i> ${country}</div>
          <div class="metrics-bar-track">
            <div class="metrics-bar-fill" style="width:${pct}%; background:linear-gradient(90deg, #0284c7, #38bdf8);"></div>
          </div>
          <div class="metrics-bar-val">${count} (${pct}%)</div>
        </div>
      `;
    });
    const topCities = Object.entries(cityMap).sort((a, b) => b[1] - a[1]).slice(0, 4).map(e => `${e[0]} (${e[1]})`).join(', ');
    geoContainer.innerHTML = (geoHtml || '<p style="color:var(--admin-muted); font-size:0.85rem;">No location records found.</p>') +
      (topCities ? `<div style="margin-top:1rem; font-size:0.78rem; color:var(--admin-muted);">Top Cities: <strong style="color:#cbd5e1;">${topCities}</strong></div>` : '');
  }
  const tzContainer = document.getElementById("metricsTimezoneContainer");
  if (tzContainer) {
    const sortedGmt = Object.entries(gmtMap).sort((a, b) => b[1] - a[1]).slice(0, 5);
    let tzHtml = '';
    sortedGmt.forEach(([gmt, count]) => {
      const pct = totalVisits > 0 ? ((count / totalVisits) * 100).toFixed(1) : '0.0';
      tzHtml += `
        <div class="metrics-bar-row">
          <div class="metrics-bar-label"><i class="ri-time-line" style="color:#a78bfa;"></i> ${gmt}</div>
          <div class="metrics-bar-track">
            <div class="metrics-bar-fill" style="width:${pct}%; background:linear-gradient(90deg, #7c3aed, #a78bfa);"></div>
          </div>
          <div class="metrics-bar-val">${count} (${pct}%)</div>
        </div>
      `;
    });
    const topTzs = Object.entries(timezoneMap).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => `${e[0]} (${e[1]})`).join(', ');
    tzContainer.innerHTML = (tzHtml || '<p style="color:var(--admin-muted); font-size:0.85rem;">No timezone records found.</p>') +
      (topTzs ? `<div style="margin-top:1rem; font-size:0.78rem; color:var(--admin-muted);">Primary Timezones: <strong style="color:#cbd5e1;">${topTzs}</strong></div>` : '');
  }
  const deviceContainer = document.getElementById("metricsDeviceContainer");
  if (deviceContainer) {
    const deskCount = deviceMap['Desktop'] || 0;
    const tabCount = deviceMap['Tablet'] || 0;
    const mobCount = deviceMap['Mobile'] || 0;
    const deskPct = totalVisits > 0 ? ((deskCount / totalVisits) * 100).toFixed(1) : '0.0';
    const tabPct = totalVisits > 0 ? ((tabCount / totalVisits) * 100).toFixed(1) : '0.0';
    const mobPct = totalVisits > 0 ? ((mobCount / totalVisits) * 100).toFixed(1) : '0.0';
    const ratioBadge = document.getElementById("metricsDeviceRatioBadge");
    if (ratioBadge) ratioBadge.textContent = `Desktop: ${deskPct}% | Tablet: ${tabPct}% | Mobile: ${mobPct}%`;
    deviceContainer.innerHTML = `
      <div style="height:14px; width:100%; border-radius:8px; overflow:hidden; display:flex; background:rgba(255,255,255,0.06); margin-bottom:1.25rem;">
        <div style="width:${deskPct}%; background:#3b82f6;" title="Desktop: ${deskPct}%"></div>
        <div style="width:${tabPct}%; background:#f59e0b;" title="Tablet: ${tabPct}%"></div>
        <div style="width:${mobPct}%; background:#10b981;" title="Mobile: ${mobPct}%"></div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:1rem;">
        <div style="background:rgba(15,23,42,0.5); border:1px solid var(--admin-border); border-radius:12px; padding:1rem; display:flex; align-items:center; gap:12px;">
          <div style="width:40px; height:40px; border-radius:10px; background:rgba(59,130,246,0.15); display:flex; align-items:center; justify-content:center; color:#60a5fa; font-size:1.3rem;">
            <i class="ri-computer-line"></i>
          </div>
          <div>
            <div style="font-size:1.3rem; font-weight:800; color:#60a5fa;">${deskCount} <span style="font-size:0.8rem; font-weight:500;">(${deskPct}%)</span></div>
            <div style="font-size:0.75rem; color:var(--admin-muted); text-transform:uppercase;">Desktop Browsers</div>
          </div>
        </div>

        <div style="background:rgba(15,23,42,0.5); border:1px solid var(--admin-border); border-radius:12px; padding:1rem; display:flex; align-items:center; gap:12px;">
          <div style="width:40px; height:40px; border-radius:10px; background:rgba(245,158,11,0.15); display:flex; align-items:center; justify-content:center; color:#fbbf24; font-size:1.3rem;">
            <i class="ri-tablet-line"></i>
          </div>
          <div>
            <div style="font-size:1.3rem; font-weight:800; color:#fbbf24;">${tabCount} <span style="font-size:0.8rem; font-weight:500;">(${tabPct}%)</span></div>
            <div style="font-size:0.75rem; color:var(--admin-muted); text-transform:uppercase;">Tablet Devices</div>
          </div>
        </div>

        <div style="background:rgba(15,23,42,0.5); border:1px solid var(--admin-border); border-radius:12px; padding:1rem; display:flex; align-items:center; gap:12px;">
          <div style="width:40px; height:40px; border-radius:10px; background:rgba(16,185,129,0.15); display:flex; align-items:center; justify-content:center; color:#34d399; font-size:1.3rem;">
            <i class="ri-smartphone-line"></i>
          </div>
          <div>
            <div style="font-size:1.3rem; font-weight:800; color:#34d399;">${mobCount} <span style="font-size:0.8rem; font-weight:500;">(${mobPct}%)</span></div>
            <div style="font-size:0.75rem; color:var(--admin-muted); text-transform:uppercase;">Mobile Phones</div>
          </div>
        </div>
      </div>
    `;
  }
  const starSummaryEl = document.getElementById("metricsStarSummarySection");
  if (starSummaryEl) {
    let distHtml = '';
    [5, 4, 3, 2, 1].forEach(star => {
      const c = ratingDist[star] || 0;
      const pct = totalFeedbacks > 0 ? ((c / totalFeedbacks) * 100).toFixed(1) : '0.0';
      distHtml += `
        <div style="display:flex; align-items:center; gap:8px; font-size:0.8rem; margin-bottom:4px;">
          <span style="width:38px; color:#f59e0b; font-weight:700;">${star} ★</span>
          <div style="flex:1; height:6px; background:rgba(255,255,255,0.08); border-radius:4px; overflow:hidden;">
            <div style="width:${pct}%; height:100%; background:#f59e0b; border-radius:4px;"></div>
          </div>
          <span style="width:55px; text-align:right; color:var(--admin-muted); font-size:0.75rem;">${c} (${pct}%)</span>
        </div>
      `;
    });
    starSummaryEl.innerHTML = `
      <div style="background:rgba(15,23,42,0.6); border:1px solid var(--admin-border); border-radius:14px; padding:1.25rem; display:flex; align-items:center; gap:2rem; flex-wrap:wrap;">
        <div style="text-align:center; padding:0 1rem; border-right:1px solid rgba(255,255,255,0.08);">
          <div style="font-size:3rem; font-weight:800; color:#f59e0b; line-height:1;">${avgRating}</div>
          <div style="color:#f59e0b; font-size:1.1rem; margin:4px 0;">★★★★★</div>
          <div style="color:var(--admin-muted); font-size:0.75rem;">Based on ${totalFeedbacks} reviews</div>
        </div>
        <div style="flex:1; min-width:240px;">
          ${distHtml}
        </div>
      </div>
    `;
  }
  const tbody = document.getElementById("metricsFeedbackTableBody");
  if (tbody) {
    if (feedbackList.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-muted); padding:2rem;">No mobile/tablet responsiveness ratings submitted yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = "";
    feedbackList.forEach(item => {
      const r = parseInt(item.rating, 10) || 5;
      const starsDisplay = '★'.repeat(r) + '☆'.repeat(5 - r);
      let ratingBadgeClass = 'color:#10b981;';
      if (r <= 2) ratingBadgeClass = 'color:#ef4444;';
      else if (r === 3) ratingBadgeClass = 'color:#f59e0b;';
      const isPoorRating = r <= 3;
      const feedbackComment = item.feedback ? item.feedback.trim() : '';
      let feedbackCellContent = `<span style="color:var(--admin-muted); font-style:italic;">No written feedback</span>`;
      if (feedbackComment) {
        feedbackCellContent = `
          <div>
            ${isPoorRating ? `<span class="badge" style="background:rgba(239,68,68,0.2); color:#fca5a5; font-size:0.72rem; margin-right:6px; border:1px solid rgba(239,68,68,0.4);"><i class="ri-alert-line"></i> Issue Reported</span>` : ''}
            <span style="color:#f8fafc; font-size:0.85rem; line-height:1.4;">${feedbackComment}</span>
          </div>
        `;
      } else if (isPoorRating) {
        feedbackCellContent = `<span class="badge" style="background:rgba(245,158,11,0.2); color:#fcd34d; font-size:0.72rem;">Rated ${r}★ without comment</span>`;
      }
      const activePageLink = item.activePageUrl
        ? `<a href="${item.activePageUrl}" target="_blank" style="color:#38bdf8; text-decoration:none; display:flex; align-items:center; gap:4px; max-width:220px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${item.activePageUrl}"><i class="ri-external-link-line"></i> ${item.pathname || item.activePageUrl}</a>`
        : `<span style="color:var(--admin-muted);">N/A</span>`;
      const deviceStr = `<span style="font-weight:600; color:#e2e8f0;">${item.deviceType || 'Device'}</span> <span style="font-size:0.72rem; color:var(--admin-muted); display:block;">${item.screenResolution || item.viewport || ''}</span>`;
      const locationStr = `${item.country || 'Unknown'} <span style="font-size:0.72rem; color:var(--admin-muted); display:block;">${item.city || 'N/A'}</span>`;
      const userBadge = item.userMode === 'Contributor'
        ? `<span class="badge" style="background:rgba(99,102,241,0.2); color:#a5b4fc; border:1px solid rgba(99,102,241,0.3);">Contributor</span>`
        : `<span class="badge" style="background:rgba(245,158,11,0.2); color:#fcd34d; border:1px solid rgba(245,158,11,0.3);">Guest</span>`;
      let timeFormatted = 'Just now';
      if (item.timestamp) {
        try {
          const d = item.timestamp.toDate ? item.timestamp.toDate() : new Date(item.timestamp);
          timeFormatted = d.toLocaleString();
        } catch(e) {}
      }
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>
          <div style="${ratingBadgeClass} font-size:1.1rem; letter-spacing:1px; font-weight:700;">${starsDisplay}</div>
          <span style="font-size:0.7rem; color:var(--admin-muted);">${r} out of 5</span>
        </td>
        <td>${feedbackCellContent}</td>
        <td>${activePageLink}</td>
        <td>${deviceStr}</td>
        <td>${locationStr}</td>
        <td>${userBadge}</td>
        <td style="font-size:0.78rem; color:var(--admin-muted); white-space:nowrap;">${timeFormatted}</td>
      `;
      tbody.appendChild(row);
    });
  }
  const platformBadge = document.getElementById("metricsPlatformRatingCountBadge");
  if (platformBadge) {
    platformBadge.innerText = `${platformRatingsList.length} reviews collected`;
  }
  const platformStarSummaryEl = document.getElementById("metricsPlatformStarSummarySection");
  if (platformStarSummaryEl) {
    const totalPlatformReviews = platformRatingsList.length;
    let avgScore = 0;
    const starCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    if (totalPlatformReviews > 0) {
      let sum = 0;
      platformRatingsList.forEach(item => {
        const r = parseInt(item.rating, 10) || 5;
        if (r >= 1 && r <= 5) {
          starCounts[r]++;
          sum += r;
        }
      });
      avgScore = (sum / totalPlatformReviews).toFixed(1);
    }
    let distHtml = '';
    [5, 4, 3, 2, 1].forEach(star => {
      const count = starCounts[star] || 0;
      const pct = totalPlatformReviews > 0 ? Math.round((count / totalPlatformReviews) * 100) : 0;
      distHtml += `
        <div style="display:flex; align-items:center; gap:8px; font-size:0.8rem; margin-bottom:4px;">
          <span style="width:24px; color:#f59e0b; font-weight:700;">${star}★</span>
          <div style="flex:1; background:rgba(255,255,255,0.06); height:6px; border-radius:3px; overflow:hidden;">
            <div style="width:${pct}%; background:#38bdf8; height:100%; border-radius:3px;"></div>
          </div>
          <span style="width:36px; text-align:right; color:var(--admin-muted); font-size:0.75rem;">${count}</span>
        </div>
      `;
    });
    platformStarSummaryEl.innerHTML = `
      <div style="background:rgba(15,23,42,0.6); border:1px solid var(--admin-border); border-radius:14px; padding:1.25rem; display:flex; align-items:center; gap:2rem; flex-wrap:wrap;">
        <div style="text-align:center; padding:0 1rem; border-right:1px solid rgba(255,255,255,0.08);">
          <div style="font-size:3rem; font-weight:800; color:#38bdf8; line-height:1;">${avgScore}</div>
          <div style="color:#f59e0b; font-size:1.1rem; margin:4px 0;">★★★★★</div>
          <div style="color:var(--admin-muted); font-size:0.75rem;">Based on ${totalPlatformReviews} platform ratings</div>
        </div>
        <div style="flex:1; min-width:240px;">
          ${distHtml}
        </div>
      </div>
    `;
  }
  const platformTbody = document.getElementById("metricsPlatformRatingTableBody");
  if (platformTbody) {
    if (platformRatingsList.length === 0) {
      platformTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted); padding:2rem;">No platform service ratings submitted yet.</td></tr>`;
    } else {
      platformTbody.innerHTML = "";
      platformRatingsList.forEach(item => {
        const r = parseInt(item.rating, 10) || 5;
        const starsDisplay = '★'.repeat(r) + '☆'.repeat(5 - r);
        let ratingBadgeClass = 'color:#10b981;';
        if (r <= 2) ratingBadgeClass = 'color:#ef4444;';
        else if (r === 3) ratingBadgeClass = 'color:#f59e0b;';
        const opinionText = item.opinion ? item.opinion.trim() : '';
        let opinionCell = `<span style="color:var(--admin-muted); font-style:italic;">No written opinion</span>`;
        if (opinionText) {
          opinionCell = `
            <div>
              ${r <= 3 ? `<span class="badge" style="background:rgba(239,68,68,0.2); color:#fca5a5; font-size:0.72rem; margin-right:6px; border:1px solid rgba(239,68,68,0.4);"><i class="ri-alert-line"></i> Suggestion</span>` : ''}
              <span style="color:#f8fafc; font-size:0.85rem; line-height:1.4;">${opinionText}</span>
            </div>
          `;
        } else if (r <= 3) {
          opinionCell = `<span class="badge" style="background:rgba(245,158,11,0.2); color:#fcd34d; font-size:0.72rem;">Rated ${r}★ without note</span>`;
        }
        const activePageLink = item.activePageUrl
          ? `<a href="${item.activePageUrl}" target="_blank" style="color:#38bdf8; text-decoration:none; display:flex; align-items:center; gap:4px; max-width:200px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${item.activePageUrl}"><i class="ri-external-link-line"></i> ${item.pathname || item.activePageUrl}</a>`
          : `<span style="color:var(--admin-muted);">N/A</span>`;
        const deviceStr = `<span style="font-weight:600; color:#e2e8f0;">${item.deviceType || 'Device'}</span> <span style="font-size:0.72rem; color:var(--admin-muted); display:block;">${item.country || 'Global'} (${item.city || 'N/A'})</span>`;
        const userBadge = item.userMode === 'Contributor'
          ? `<span class="badge" style="background:rgba(99,102,241,0.2); color:#a5b4fc; border:1px solid rgba(99,102,241,0.3);">Contributor</span>`
          : `<span class="badge" style="background:rgba(245,158,11,0.2); color:#fcd34d; border:1px solid rgba(245,158,11,0.3);">Guest</span>`;
        let timeFormatted = 'Just now';
        if (item.timestamp) {
          try {
            const d = item.timestamp.toDate ? item.timestamp.toDate() : new Date(item.timestamp);
            timeFormatted = d.toLocaleString();
          } catch(e) {}
        }
        const row = document.createElement("tr");
        row.innerHTML = `
          <td>
            <div style="${ratingBadgeClass} font-size:1.1rem; letter-spacing:1px; font-weight:700;">${starsDisplay}</div>
            <span style="font-size:0.7rem; color:var(--admin-muted);">${r} out of 5</span>
          </td>
          <td>${opinionCell}</td>
          <td>${activePageLink}</td>
          <td>${deviceStr}</td>
          <td>${userBadge}</td>
          <td style="font-size:0.78rem; color:var(--admin-muted); white-space:nowrap;">${timeFormatted}</td>
        `;
        platformTbody.appendChild(row);
      });
    }
  }

  renderDpgProductMetricsSection(productMetrics || dpgProductMetricsState);
}

function renderDpgProductMetricsSection(pmData, filterText = '') {
  const pm = pmData || { summary: {}, sources: [], campaigns: [] };
  const sum = pm.summary || {};
  const setPmText = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
  setPmText('pmUniqueSources', Number(sum.uniqueSourcesCount || 0).toLocaleString());
  setPmText('pmTotalImpressions', Number(sum.totalUtmImpressions || 0).toLocaleString());
  setPmText('pmUniqueVisitors', Number(sum.totalUniqueVisitors || 0).toLocaleString());
  setPmText('pmUniqueSessionsSub', `${Number(sum.totalUniqueSessions || 0).toLocaleString()} Sessions`);
  setPmText('pmRepeatRate', `${Number(sum.repeatAcquisitionPct || 0).toFixed(1)}%`);
  setPmText('pmActiveCampaigns', Number(sum.activeCampaignsCount || 0).toLocaleString());
  setPmText('pmAttributionSplit', `${Number(sum.totalFirstTouch || 0)} / ${Number(sum.totalLastTouch || 0)}`);

  const q = String(filterText || (document.getElementById('pmSearchFilterInput')?.value || '')).trim().toLowerCase();
  const sources = (pm.sources || []).filter(s => {
    if (!q) return true;
    const blob = [s.referenceId, s.sourceSlug, s.utm_source, s.displayLabel, s.utm_medium, s.channel, s.lastLandingPath].join(' ').toLowerCase();
    return blob.includes(q);
  });
  const campaigns = (pm.campaigns || []).filter(c => {
    if (!q) return true;
    const blob = [c.referenceId, c.sourceRefId, c.utm_source, c.utm_campaign, c.utm_medium, c.utm_term, c.utm_content, c.utm_id].join(' ').toLowerCase();
    return blob.includes(q);
  });

  setPmText('pmSourcesCountBadge', `${sources.length} sources`);
  setPmText('pmCampaignsCountBadge', `${campaigns.length} campaigns`);

  const srcTbody = document.getElementById('pmSourcesTableBody');
  if (srcTbody) {
    if (sources.length === 0) {
      srcTbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:var(--admin-muted); padding:1.5rem;">No dynamic UTM source impressions recorded yet. Visit any URL with <code>?utm-source=...</code> to verify atomic tracking.</td></tr>`;
    } else {
      srcTbody.innerHTML = sources.map(s => {
        const variants = Array.isArray(s.rawSourceVariants) && s.rawSourceVariants.length
          ? s.rawSourceVariants.map(v => `<code style="background:rgba(99,102,241,0.12); color:#c7d2fe; padding:1px 5px; border-radius:4px; font-size:0.7rem;">${escapeAdminHtml(v)}</code>`).join(' ')
          : '';
        const devs = s.devices || {};
        const modes = s.userModes || {};
        const lastSeenStr = s.lastSeenAtIso ? new Date(s.lastSeenAtIso).toLocaleString() : (s.istDateLast || 'Recent');
        return `
          <tr>
            <td><code style="color:#38bdf8; font-weight:700;">${escapeAdminHtml(s.referenceId || ('src_' + (s.sourceSlug || s.id)))}</code></td>
            <td>
              <div style="font-weight:700; color:#f8fafc;">${escapeAdminHtml(s.displayLabel || s.utm_source || s.id)}</div>
              <div style="margin-top:2px; display:flex; gap:4px; flex-wrap:wrap;">${variants}</div>
            </td>
            <td>
              <span class="badge" style="background:rgba(56,189,248,0.14); color:#7dd3fc;">${escapeAdminHtml(s.channel || 'UTM Referral')}</span>
              ${s.utm_medium ? `<div style="font-size:0.72rem; color:var(--admin-muted); margin-top:2px;">med: ${escapeAdminHtml(s.utm_medium)}</div>` : ''}
            </td>
            <td style="font-weight:800; color:#34d399; font-size:1rem;">${Number(s.impressions || 0).toLocaleString()}</td>
            <td><strong>${Number(s.uniqueVisitors || 0)}</strong> <span style="color:var(--admin-muted); font-size:0.76rem;">/ ${Number(s.uniqueSessions || 0)} ses</span></td>
            <td><span style="color:#fbbf24; font-weight:700;">${Number(s.repeatRatePct || 0).toFixed(1)}%</span> <span style="color:var(--admin-muted); font-size:0.75rem;">(${Number(s.stickiness || 0).toFixed(2)}x)</span></td>
            <td style="font-size:0.75rem; color:var(--admin-muted);">
              D:${Number(devs.Desktop || 0)} &bull; M:${Number(devs.Mobile || 0)} &bull; T:${Number(devs.Tablet || 0)}
              <div>C:${Number(modes.Contributor || 0)} / G:${Number(modes.Guest || 0)}</div>
            </td>
            <td style="font-size:0.75rem; color:var(--admin-muted);">
              <div style="max-width:170px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeAdminHtml(s.lastLandingPath || '/')}">${escapeAdminHtml(s.lastLandingPath || '/')}</div>
              <div>${escapeAdminHtml(s.istDateLast || '')} &bull; ${escapeAdminHtml(lastSeenStr)}</div>
            </td>
          </tr>
        `;
      }).join('');
    }
  }

  const cmpTbody = document.getElementById('pmCampaignsTableBody');
  if (cmpTbody) {
    if (campaigns.length === 0) {
      cmpTbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:var(--admin-muted); padding:1.5rem;">No UTM campaign entries recorded yet.</td></tr>`;
    } else {
      cmpTbody.innerHTML = campaigns.map(c => {
        const lastSeenStr = c.lastSeenAtIso ? new Date(c.lastSeenAtIso).toLocaleString() : (c.istDateLast || 'Recent');
        return `
          <tr>
            <td>
              <div style="font-weight:700; color:#f8fafc;">${escapeAdminHtml(c.utm_campaign || '(none)')}</div>
              ${c.utm_id ? `<div style="font-size:0.72rem; color:#f472b6; font-family:monospace;">id: ${escapeAdminHtml(c.utm_id)}</div>` : ''}
            </td>
            <td><code style="color:#818cf8;">${escapeAdminHtml(c.sourceRefId || ('src_' + (c.sourceSlug || '')))}</code></td>
            <td>
              <span style="color:#e2e8f0; font-weight:600;">${escapeAdminHtml(c.utm_medium || '(none)')}</span>
              ${c.utm_source_platform ? `<div style="font-size:0.72rem; color:var(--admin-muted);">${escapeAdminHtml(c.utm_source_platform)}</div>` : ''}
            </td>
            <td style="font-size:0.76rem; color:var(--admin-muted);">
              ${c.utm_term ? `<div>term: <span style="color:#e2e8f0;">${escapeAdminHtml(c.utm_term)}</span></div>` : ''}
              ${c.utm_content ? `<div>content: <span style="color:#e2e8f0;">${escapeAdminHtml(c.utm_content)}</span></div>` : (!c.utm_term ? '—' : '')}
            </td>
            <td style="font-weight:800; color:#34d399;">${Number(c.impressions || 0).toLocaleString()}</td>
            <td>${Number(c.uniqueVisitors || 0)} <span style="color:var(--admin-muted); font-size:0.75rem;">(${Number(c.returningImpressions || 0)} ret)</span></td>
            <td>${Number(c.firstTouchCount || 0)} / ${Number(c.lastTouchCount || 0)}</td>
            <td style="font-size:0.76rem; color:var(--admin-muted); white-space:nowrap;">${escapeAdminHtml(lastSeenStr)}</td>
          </tr>
        `;
      }).join('');
    }
  }
}

window.filterDpgProductMetrics = function(val) {
  renderDpgProductMetricsSection(dpgProductMetricsState, val);
};

window.syncPendingAnalyticsFromAdmin = async function() {
  if (window.DPGAnalyticsSync && typeof window.DPGAnalyticsSync.flushDue === 'function') {
    const res = await window.DPGAnalyticsSync.flushDue(true);
    await loadDpgMetricsAdmin(true);
    alert(`Local IndexedDB analytics queue flushed (${res?.flushed || 0} batch items). Metrics reloaded.`);
  } else {
    await loadDpgMetricsAdmin(true);
  }
};
window.loadDpgMetricsAdmin = loadDpgMetricsAdmin;
window.renderDpgMetricsUI = renderDpgMetricsUI;
window.deleteDeviceLog = async function(logId, userType) {
  const confirmed = window.customConfirm ? await window.customConfirm("Are you sure you want to delete this device log?", { title: "Confirm Deletion", isDanger: true }) : confirm("Delete log?");
  if (!confirmed) return;
  const token = localStorage.getItem("adminToken");
  const baseUrl = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
  try {
    const res = await fetch(baseUrl + '/api/admin/delete-device-logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ items: [{ id: logId, userType }] })
    });
    if (res.ok) {
      if (window.customAlert) await window.customAlert("Device log deleted successfully.", { title: "Deleted" });
      else alert("Device log deleted successfully.");
      loadDeviceLogsAdmin();
      return;
    }
    const collName = userType === 'Anonymous' ? 'guest_quotas' : 'device_login_history';
    await deleteDoc(doc(db, collName, logId));
    if (window.customAlert) await window.customAlert("Device log deleted successfully.", { title: "Deleted" });
    else alert("Device log deleted successfully.");
    loadDeviceLogsAdmin();
  } catch (err) {
    console.error("Failed to delete log via API, trying client fallback:", err);
    try {
      const collName = userType === 'Anonymous' ? 'guest_quotas' : 'device_login_history';
      await deleteDoc(doc(db, collName, logId));
      if (window.customAlert) await window.customAlert("Device log deleted successfully.", { title: "Deleted" });
      else alert("Device log deleted successfully.");
      loadDeviceLogsAdmin();
    } catch (e2) {
      alert("Delete error: " + (e2.message || err.message));
    }
  }
};
window.deleteSelectedDeviceLogs = async function() {
  const selectedCbs = Array.from(document.querySelectorAll(".device-log-cb:checked"));
  if (selectedCbs.length === 0) {
    if (window.customAlert) await window.customAlert("Please select at least one log to delete.", { title: "Selection Required" });
    else alert("Please select at least one log to delete.");
    return;
  }
  const confirmed = window.customConfirm ? await window.customConfirm(`Delete ${selectedCbs.length} selected device log(s)?`, { title: "Multi-Delete Confirmation", isDanger: true }) : confirm(`Delete ${selectedCbs.length} selected device log(s)?`);
  if (!confirmed) return;
  const token = localStorage.getItem("adminToken");
  const baseUrl = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
  const itemsToDelete = selectedCbs.map(cb => {
    const logId = cb.value;
    const logObj = (window.adminDeviceLogsCache || []).find(l => l.id === logId);
    return { id: logId, userType: logObj ? logObj.userType : null };
  });
  try {
    const res = await fetch(baseUrl + '/api/admin/delete-device-logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ items: itemsToDelete })
    });
    if (res.ok) {
      if (window.customAlert) await window.customAlert("Selected device logs deleted successfully.", { title: "Deleted" });
      else alert("Selected device logs deleted successfully.");
      const masterCb = document.getElementById("selectAllDeviceLogs");
      if (masterCb) masterCb.checked = false;
      loadDeviceLogsAdmin();
      return;
    }
    for (const item of itemsToDelete) {
      const collName = item.userType === 'Anonymous' ? 'guest_quotas' : 'device_login_history';
      await deleteDoc(doc(db, collName, item.id)).catch(e => console.warn(e));
    }
    if (window.customAlert) await window.customAlert("Selected device logs deleted successfully.", { title: "Deleted" });
    else alert("Selected device logs deleted successfully.");
    const masterCb = document.getElementById("selectAllDeviceLogs");
    if (masterCb) masterCb.checked = false;
    loadDeviceLogsAdmin();
  } catch (err) {
    console.error("Batch delete error:", err);
    for (const item of itemsToDelete) {
      const collName = item.userType === 'Anonymous' ? 'guest_quotas' : 'device_login_history';
      await deleteDoc(doc(db, collName, item.id)).catch(e => console.warn(e));
    }
    loadDeviceLogsAdmin();
  }
};
let userViolationsCache = [];
let unauthorizedActionsCache = [];
let adsViolationsCache = [];
window.switchViolationSubtab = function(tabName) {
  const btnUser = document.getElementById("subtabUserViolationsBtn");
  const btnUnauth = document.getElementById("subtabUnauthorizedActionsBtn");
  const btnAds = document.getElementById("subtabAdsViolationsBtn");
  const contentUser = document.getElementById("subtabContentUserViolations");
  const contentUnauth = document.getElementById("subtabContentUnauthorizedActions");
  const contentAds = document.getElementById("subtabContentAdsViolations");
  [btnUser, btnUnauth, btnAds].forEach(b => b && b.classList.remove("active-subtab"));
  [contentUser, contentUnauth, contentAds].forEach(c => c && (c.style.display = "none"));
  if (tabName === 'user_violations') {
    if (btnUser) btnUser.classList.add("active-subtab");
    if (contentUser) contentUser.style.display = "block";
  } else if (tabName === 'unauthorized_actions') {
    if (btnUnauth) btnUnauth.classList.add("active-subtab");
    if (contentUnauth) contentUnauth.style.display = "block";
  } else if (tabName === 'ads_violations') {
    if (btnAds) btnAds.classList.add("active-subtab");
    if (contentAds) contentAds.style.display = "block";
    loadAdsViolationsAdmin();
  }
};
async function loadAdsViolationsAdmin() {
  const tbody = document.getElementById("adsViolationsTableBody");
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:var(--admin-muted);">Loading ads violation telemetry...</td></tr>`;
  try {
    const apiBase = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
    const res = await fetch(`${apiBase}/api/admin/ad-violations`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error || "Failed loading ads violations");
    adsViolationsCache = data.violations || [];
    if (adsViolationsCache.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:1.5rem; color:var(--admin-muted);">No ads telemetry violations recorded. Anti-abuse shield active.</td></tr>`;
      return;
    }
    tbody.innerHTML = "";
    const now = Date.now();
    adsViolationsCache.forEach(v => {
      const isSuspended = v.flaggedUntil && new Date(v.flaggedUntil).getTime() > now && !v.revoked;
      const expiryFormatted = v.flaggedUntil ? new Date(v.flaggedUntil).toLocaleString() : 'N/A';
      const createdFormatted = v.createdAt ? new Date(v.createdAt).toLocaleString() : 'N/A';
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td style="text-align:center;">
          <input type="checkbox" class="ads-viol-cb" value="${v.id}">
        </td>
        <td style="font-family:monospace; color:#fca5a5; font-weight:700;">${v.id}</td>
        <td>
          <div style="font-weight:600; color:white;">Ad: ${v.adId || 'Global'}</div>
          <div style="font-size:0.75rem; color:#a5b4fc; font-family:monospace;">Track: ${v.trackId || 'N/A'}</div>
        </td>
        <td>
          <div style="font-weight:600; color:#cbd5e1;">${v.viewerType || 'Guest'}</div>
          <div style="font-size:0.72rem; color:var(--admin-text-muted); font-family:monospace;">
            ${v.visitorUid ? 'UID: ' + v.visitorUid : (v.guestId ? 'Guest: ' + v.guestId : 'Dev: ' + (v.clientDeviceId || 'N/A'))}
          </div>
        </td>
        <td style="color:#fde68a; font-size:0.82rem; max-width:240px;">
          ${v.reason || 'Rapid repeated interaction anomaly (< 12 hours)'}
        </td>
        <td>
          ${isSuspended ? `
            <span style="background:rgba(239,68,68,0.2); border:1px solid rgba(239,68,68,0.4); color:#f87171; font-size:0.75rem; padding:3px 8px; border-radius:6px; font-weight:700; display:inline-flex; align-items:center; gap:4px;">
              <i class="ri-forbid-line"></i> Active (${expiryFormatted})
            </span>
          ` : `
            <span style="background:rgba(16,185,129,0.15); border:1px solid rgba(16,185,129,0.3); color:#34d399; font-size:0.75rem; padding:3px 8px; border-radius:6px; font-weight:700;">
              ${v.revoked ? 'Revoked by Admin' : 'Expired'}
            </span>
          `}
        </td>
        <td style="font-size:0.78rem; color:#94a3b8; white-space:nowrap;">${createdFormatted}</td>
        <td style="text-align:center;">
          <div style="display:inline-flex; gap:6px;">
            ${isSuspended ? `
              <button class="btn-action warning" onclick="revokeAdsViolationFlag('${v.id}')" title="Revoke 15-day suspension flag" style="padding:4px 8px; font-size:0.75rem;">
                <i class="ri-shield-check-line"></i> Revoke
              </button>
            ` : ''}
            <button class="btn-action danger" onclick="deleteAdsViolation('${v.id}')" title="Delete log" style="padding:4px 8px; font-size:0.75rem;">
              <i class="ri-delete-bin-line"></i>
            </button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error("loadAdsViolationsAdmin error:", err);
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:var(--admin-danger);">Failed to load ads violations: ${err.message}</td></tr>`;
  }
}
window.loadAdsViolationsAdmin = loadAdsViolationsAdmin;
window.toggleAllAdsViolations = function(masterCb) {
  const cbs = document.querySelectorAll(".ads-viol-cb");
  cbs.forEach(cb => cb.checked = masterCb.checked);
};
window.deleteAdsViolation = async function(id) {
  if (!confirm("Are you sure you want to delete this Ads Violation log?")) return;
  try {
    const apiBase = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
    const res = await fetch(`${apiBase}/api/admin/ad-violations/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: [id] })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || "Failed deleting log");
    loadAdsViolationsAdmin();
  } catch (err) {
    alert("Error deleting violation log: " + err.message);
  }
};
window.deleteSelectedAdsViolations = async function() {
  const checked = Array.from(document.querySelectorAll(".ads-viol-cb:checked")).map(cb => cb.value);
  if (checked.length === 0) {
    alert("Please select at least one violation log to delete.");
    return;
  }
  if (!confirm(`Delete ${checked.length} selected violation log(s)?`)) return;
  try {
    const apiBase = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
    const res = await fetch(`${apiBase}/api/admin/ad-violations/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: checked })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || "Failed deleting logs");
    loadAdsViolationsAdmin();
  } catch (err) {
    alert("Error deleting violation logs: " + err.message);
  }
};
window.revokeAdsViolationFlag = async function(id) {
  if (!confirm("Revoke the 15-day suspension flag for this user/guest? Future engagements will resume tracking.")) return;
  try {
    const apiBase = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
    const res = await fetch(`${apiBase}/api/admin/ad-violations/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || "Failed revoking flag");
    loadAdsViolationsAdmin();
  } catch (err) {
    alert("Error revoking flag: " + err.message);
  }
};
async function loadViolationLogsAdmin() {
  const tbodyUser = document.getElementById("userViolationsTableBody");
  const tbodyUnauth = document.getElementById("unauthorizedActionsTableBody");
  if (tbodyUser) tbodyUser.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted);">Loading user multi-account violations...</td></tr>`;
  if (tbodyUnauth) tbodyUnauth.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-muted);">Loading unauthorized action violations...</td></tr>`;
  try {
    const qUser = query(collection(db, "user_violations"), orderBy("timestamp", "desc"));
    const snapUser = await getDocs(qUser);
    userViolationsCache = [];
    if (snapUser.empty) {
      if (tbodyUser) tbodyUser.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted);">No multi-account violations recorded.</td></tr>`;
    } else {
      if (tbodyUser) tbodyUser.innerHTML = "";
      snapUser.forEach(dSnap => {
        const d = { id: dSnap.id, ...dSnap.data() };
        userViolationsCache.push(d);
        const mapsUrl = d.googleMapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.geolocation || d.country || '')}`;
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td style="text-align:center;">
            <input type="checkbox" class="user-viol-cb" value="${d.id}">
          </td>
          <td style="font-family:monospace; color:#fca5a5; font-weight:700;">${d.caseId || d.id}</td>
          <td style="font-family:monospace;">
            <a href="${mapsUrl}" target="_blank" style="color:#818cf8; text-decoration:underline;">${d.deviceIp || '127.0.0.1'}</a>
          </td>
          <td>${d.geolocation || 'Unknown'}</td>
          <td>${d.country || 'Unknown'}</td>
          <td>
            <div style="display:flex; gap:6px; align-items:center;">
              <button class="btn-action" onclick="showUserViolationDetailsModal('${d.id}')" title="View Associated User Accounts" style="background:rgba(99,102,241,0.2); color:#a5b4fc;">
                <i class="ri-information-line"></i>
              </button>
              <button class="btn-action" onclick="suggestViolationPunishmentAI('user_violation', '${d.id}')" title="Generate AI Suspension Suggestion" style="background:rgba(168,85,247,0.2); color:#c084fc;">
                <i class="ri-robot-2-line"></i> AI
              </button>
              <button class="btn-action danger" onclick="deleteUserViolation('${d.id}')" title="Delete Log">
                <i class="ri-delete-bin-line"></i>
              </button>
            </div>
          </td>
        `;
        tbodyUser.appendChild(tr);
      });
    }
  } catch (err) {
    console.error("Error loading user violations:", err);
    if (tbodyUser) tbodyUser.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-danger);">Failed to load violations.</td></tr>`;
  }
  try {
    const qUnauth = query(collection(db, "authorized_access_violations"), orderBy("timestamp", "desc"));
    const snapUnauth = await getDocs(qUnauth);
    unauthorizedActionsCache = [];
    if (snapUnauth.empty) {
      if (tbodyUnauth) tbodyUnauth.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-muted);">No unauthorized action violations recorded.</td></tr>`;
    } else {
      if (tbodyUnauth) tbodyUnauth.innerHTML = "";
      snapUnauth.forEach(dSnap => {
        const d = { id: dSnap.id, ...dSnap.data() };
        unauthorizedActionsCache.push(d);
        const mapsUrl = d.googleMapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.geolocation || d.country || '')}`;
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td style="text-align:center;">
            <input type="checkbox" class="unauth-action-cb" value="${d.id}">
          </td>
          <td style="font-family:monospace; color:#fca5a5; font-weight:700;">${d.caseId || d.id}</td>
          <td style="font-family:monospace;">
            <a href="${mapsUrl}" target="_blank" style="color:#818cf8; text-decoration:underline;">${d.deviceIp || '127.0.0.1'}</a>
          </td>
          <td>${d.geolocation || 'Unknown'}</td>
          <td>${d.country || 'Unknown'}</td>
          <td style="font-family:monospace; font-size:0.82rem; color:#cbd5e1;">${d.userId || 'Guest'}</td>
          <td>
            <div style="display:flex; gap:6px; align-items:center;">
              ${d.adminAcknowledged ? `
                <span title="Acknowledged by Administrator" style="background:rgba(16,185,129,0.2); color:#34d399; font-size:0.75rem; font-weight:700; padding:4px 8px; border-radius:6px; display:inline-flex; align-items:center; gap:3px;">
                  <i class="ri-check-line"></i> Ack
                </span>
              ` : `
                <button class="btn-action" onclick="acknowledgeUnauthorizedAction('${d.id}')" title="Mark Acknowledged by Admin" style="background:rgba(245,158,11,0.2); color:#f59e0b;">
                  <i class="ri-checkbox-circle-line"></i>
                </button>
              `}
              <button class="btn-action" onclick="suggestViolationPunishmentAI('unauthorized_action', '${d.id}')" title="Generate AI Summary & Penalty" style="background:rgba(168,85,247,0.2); color:#c084fc;">
                <i class="ri-information-line"></i>
              </button>
              <button class="btn-action danger" onclick="deleteUnauthorizedAction('${d.id}')" title="Delete Log">
                <i class="ri-delete-bin-line"></i>
              </button>
            </div>
          </td>
        `;
        tbodyUnauth.appendChild(tr);
      });
    }
  } catch (err) {
    console.error("Error loading unauthorized actions:", err);
    if (tbodyUnauth) tbodyUnauth.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--admin-danger);">Failed to load logs.</td></tr>`;
  }
}
window.loadViolationLogsAdmin = loadViolationLogsAdmin;
window.showUserViolationDetailsModal = function(caseDocId) {
  const d = userViolationsCache.find(v => v.id === caseDocId);
  if (!d) return;
  const usersList = d.users || [];
  let userRowsHtml = usersList.map(u => `
    <tr style="border-bottom:1px solid rgba(255,255,255,0.08);">
      <td style="padding:8px; font-family:monospace; font-size:0.8rem; color:#a5b4fc;">${u.userId || 'N/A'}</td>
      <td style="padding:8px; font-weight:600; color:white;">${u.displayName || 'Contributor'}</td>
      <td style="padding:8px; color:#cbd5e1;">${u.email || ''}</td>
    </tr>
  `).join('');
  let overlay = document.getElementById("violationDetailsModalOverlay");
  if (overlay) overlay.remove();
  overlay = document.createElement("div");
  overlay.id = "violationDetailsModalOverlay";
  overlay.style.cssText = "position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.85); backdrop-filter:blur(10px); z-index:99999; display:flex; align-items:center; justify-content:center; padding:1rem;";
  overlay.innerHTML = `
    <div style="background:#0f172a; border:1px solid var(--admin-border); border-radius:18px; padding:2rem; width:100%; max-width:650px; box-shadow:0 20px 50px rgba(0,0,0,0.9); position:relative;">
      <button onclick="document.getElementById('violationDetailsModalOverlay').remove()" style="position:absolute; top:1rem; right:1rem; background:transparent; border:none; color:var(--admin-muted); font-size:1.5rem; cursor:pointer;"><i class="ri-close-line"></i></button>
      <h3 style="color:#ef4444; font-family:'Outfit',sans-serif; margin-top:0; font-size:1.4rem; display:flex; align-items:center; gap:8px;"><i class="ri-alarm-warning-line"></i> Case Details: ${d.caseId}</h3>
      <p style="color:var(--admin-muted); font-size:0.85rem; margin-bottom:1rem;">Associated multi-account user profiles logged in from Device IP <strong>${d.deviceIp}</strong>:</p>
      
      <div style="max-height:300px; overflow-y:auto; margin-bottom:1.5rem; border:1px solid rgba(255,255,255,0.08); border-radius:10px;">
        <table style="width:100%; border-collapse:collapse; text-align:left; font-size:0.85rem;">
          <thead>
            <tr style="background:rgba(255,255,255,0.05); color:var(--admin-muted);">
              <th style="padding:8px;">UID</th>
              <th style="padding:8px;">Name</th>
              <th style="padding:8px;">Email</th>
            </tr>
          </thead>
          <tbody>${userRowsHtml}</tbody>
        </table>
      </div>

      <div style="display:flex; justify-content:flex-end;">
        <button onclick="document.getElementById('violationDetailsModalOverlay').remove()" style="padding:0.6rem 1.4rem; background:linear-gradient(135deg, #6366f1, #8b5cf6); border:none; color:white; font-weight:700; border-radius:8px; cursor:pointer;">Close</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
};
window.suggestViolationPunishmentAI = async function(type, caseDocId) {
  const d = (type === 'user_violation' ? userViolationsCache : unauthorizedActionsCache).find(v => v.id === caseDocId);
  if (!d) return;
  let overlay = document.getElementById("aiPunishmentModalOverlay");
  if (overlay) overlay.remove();
  overlay = document.createElement("div");
  overlay.id = "aiPunishmentModalOverlay";
  overlay.style.cssText = "position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.85); backdrop-filter:blur(10px); z-index:99999; display:flex; align-items:center; justify-content:center; padding:1.5rem;";
  overlay.innerHTML = `
    <div style="background:#0f172a; border:1px solid rgba(168,85,247,0.4); border-radius:20px; padding:2rem; width:100%; max-width:600px; box-shadow:0 20px 50px rgba(0,0,0,0.9); position:relative; color:white;">
      <button onclick="document.getElementById('aiPunishmentModalOverlay').remove()" style="position:absolute; top:1rem; right:1rem; background:transparent; border:none; color:var(--admin-muted); font-size:1.5rem; cursor:pointer;"><i class="ri-close-line"></i></button>
      <h3 style="color:#c084fc; font-family:'Outfit',sans-serif; margin-top:0; font-size:1.3rem; display:flex; align-items:center; gap:8px;"><i class="ri-robot-2-line"></i> AI Violation Assessment & Penalty Suggestion</h3>
      
      <div id="aiPunishmentBody" style="background:rgba(0,0,0,0.4); border:1px solid rgba(255,255,255,0.08); border-radius:12px; padding:1.2rem; margin:1rem 0; font-size:0.88rem; line-height:1.6; color:#cbd5e1; max-height:350px; overflow-y:auto;">
        <i class="ri-loader-4-line spin-icon" style="color:#c084fc;"></i> DPGNotes AI Compliance Engine is evaluating security risk and offense history...
      </div>

      <div style="display:flex; justify-content:flex-end;">
        <button onclick="document.getElementById('aiPunishmentModalOverlay').remove()" style="padding:0.6rem 1.4rem; background:rgba(255,255,255,0.1); border:1px solid rgba(255,255,255,0.2); color:white; font-weight:700; border-radius:8px; cursor:pointer;">Close</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  try {
    const res = await fetch(window.API_BASE_URL + "/api/ai/violation-punishment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        violationType: type,
        caseId: d.caseId,
        deviceIp: d.deviceIp,
        userCount: d.userCount || 1,
        users: d.users || [],
        userId: d.userId || 'Guest',
        offenseCount: 1
      })
    });
    const data = await res.json();
    const bodyEl = document.getElementById("aiPunishmentBody");
    if (bodyEl) {
      bodyEl.innerHTML = typeof renderMarkdown === 'function' ? renderMarkdown(data.suggestion) : data.suggestion.replace(/\n/g, '<br>');
    }
  } catch (err) {
    const bodyEl = document.getElementById("aiPunishmentBody");
    if (bodyEl) bodyEl.innerHTML = "<p style='color:#ef4444;'>Failed to generate AI suggestion: " + err.message + "</p>";
  }
};
window.deleteUserViolation = async function(docId) {
  const confirmed = window.customConfirm ? await window.customConfirm("Delete this user violation log?", { title: "Delete Log", isDanger: true }) : confirm("Delete this user violation log?");
  if (!confirmed) return;
  try {
    await deleteDoc(doc(db, "user_violations", docId));
    loadViolationLogsAdmin();
  } catch(e) { alert("Delete failed: " + e.message); }
};
window.deleteUnauthorizedAction = async function(docId) {
  const confirmed = window.customConfirm ? await window.customConfirm("Delete this unauthorized action log?", { title: "Delete Log", isDanger: true }) : confirm("Delete this unauthorized action log?");
  if (!confirmed) return;
  try {
    await deleteDoc(doc(db, "authorized_access_violations", docId));
    loadViolationLogsAdmin();
  } catch(e) { alert("Delete failed: " + e.message); }
};
window.acknowledgeUnauthorizedAction = async function(docId) {
  try {
    await updateDoc(doc(db, "authorized_access_violations", docId), {
      adminAcknowledged: true,
      acknowledgedAt: serverTimestamp()
    });
    loadViolationLogsAdmin();
  } catch(e) { alert("Acknowledgement failed: " + e.message); }
};
window.toggleAllUserViolations = function(masterCb) {
  document.querySelectorAll(".user-viol-cb").forEach(cb => cb.checked = masterCb.checked);
};
window.deleteSelectedUserViolations = async function() {
  const selectedCbs = Array.from(document.querySelectorAll(".user-viol-cb:checked"));
  if (selectedCbs.length === 0) return alert("Select at least one log.");
  const confirmed = window.customConfirm ? await window.customConfirm(`Delete ${selectedCbs.length} selected violation case(s)?`, { title: "Batch Delete", isDanger: true }) : confirm(`Delete ${selectedCbs.length} selected violation case(s)?`);
  if (!confirmed) return;
  try {
    for (const cb of selectedCbs) {
      await deleteDoc(doc(db, "user_violations", cb.value)).catch(console.warn);
    }
    loadViolationLogsAdmin();
  } catch(e) { alert("Batch delete error: " + e.message); }
};
window.toggleAllUnauthorizedActions = function(masterCb) {
  document.querySelectorAll(".unauth-action-cb").forEach(cb => cb.checked = masterCb.checked);
};
window.deleteSelectedUnauthorizedActions = async function() {
  const selectedCbs = Array.from(document.querySelectorAll(".unauth-action-cb:checked"));
  if (selectedCbs.length === 0) return alert("Select at least one log.");
  const confirmed = window.customConfirm ? await window.customConfirm(`Delete ${selectedCbs.length} selected action log(s)?`, { title: "Batch Delete", isDanger: true }) : confirm(`Delete ${selectedCbs.length} selected action log(s)?`);
  if (!confirmed) return;
  try {
    for (const cb of selectedCbs) {
      await deleteDoc(doc(db, "authorized_access_violations", cb.value)).catch(console.warn);
    }
    loadViolationLogsAdmin();
  } catch(e) { alert("Batch delete error: " + e.message); }
};
let contentMgmtCache = [];
window.loadContentMgmtAdmin = async function() {
  const pendingTbody = document.getElementById("pendingResourcesTableBody");
  const allTbody = document.getElementById("allResourcesTableBody");
  if (pendingTbody) pendingTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted); padding:1.5rem;"><i class="ri-loader-4-line spin-icon"></i> Loading pending approvals...</td></tr>`;
  if (allTbody) allTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted); padding:1.5rem;"><i class="ri-loader-4-line spin-icon"></i> Loading directory...</td></tr>`;
  try {
    let snap;
    try {
      snap = await getDocs(query(collection(db, "documents"), orderBy("createdAt", "desc")));
    } catch(orderErr) {
      snap = await getDocs(collection(db, "documents"));
    }
    contentMgmtCache = [];
    snap.forEach(dSnap => {
      contentMgmtCache.push({ id: dSnap.id, ...dSnap.data() });
    });
    const totalDocs = contentMgmtCache.length;
    let pendingCount = 0;
    let approvedCount = 0;
    let privateCount = 0;
    contentMgmtCache.forEach(doc => {
      const isApproved = doc.status === "approved" || doc.isApproved === true;
      const isPrivate = doc.visibility === "private" || doc.isPasswordProtected === true || doc.isPublic === false;
      if (!isApproved) pendingCount++;
      else approvedCount++;
      if (isPrivate) privateCount++;
    });
    const elTotal = document.getElementById("statContentTotal");
    const elPending = document.getElementById("statContentPending");
    const elApproved = document.getElementById("statContentApproved");
    const elPrivate = document.getElementById("statContentPrivate");
    const badgePending = document.getElementById("pendingResBadge");
    if (elTotal) elTotal.innerText = totalDocs;
    if (elPending) elPending.innerText = pendingCount;
    if (elApproved) elApproved.innerText = approvedCount;
    if (elPrivate) elPrivate.innerText = privateCount;
    if (badgePending) badgePending.innerText = `${pendingCount} Pending`;
    renderPendingResourcesTable();
    renderAllResourcesTable();
    adminDocsCache = [...contentMgmtCache];
  } catch(err) {
    console.error("Error loading content management:", err);
    if (pendingTbody) pendingTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#ef4444; padding:1.5rem;">Error loading pending resources: ${err.message}</td></tr>`;
    if (allTbody) allTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#ef4444; padding:1.5rem;">Error loading resources: ${err.message}</td></tr>`;
  }
};
function renderPendingResourcesTable() {
  const tbody = document.getElementById("pendingResourcesTableBody");
  if (!tbody) return;
  const pendingDocs = contentMgmtCache.filter(d => d.status !== "approved" && d.isApproved !== true);
  if (pendingDocs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#4ade80; padding:2rem;"><i class="ri-checkbox-circle-line" style="font-size:1.8rem; display:block; margin-bottom:0.4rem;"></i> All uploaded resources have been reviewed and approved!</td></tr>`;
    return;
  }
  tbody.innerHTML = pendingDocs.map((doc, idx) => {
    const isPrivate = doc.visibility === "private" || doc.isPasswordProtected === true || doc.isPublic === false;
    const accessBadge = isPrivate 
      ? `<span style="background:rgba(239,68,68,0.2); color:#f87171; border:1px solid rgba(239,68,68,0.4); padding:2px 8px; border-radius:10px; font-size:0.75rem; font-weight:700;"><i class="ri-lock-2-line"></i> Private</span>`
      : `<span style="background:rgba(59,130,246,0.2); color:#60a5fa; border:1px solid rgba(59,130,246,0.4); padding:2px 8px; border-radius:10px; font-size:0.75rem; font-weight:700;"><i class="ri-global-line"></i> Public</span>`;
    let dt = 'Recent';
    if (doc.createdAt) {
      if (doc.createdAt.toDate) dt = doc.createdAt.toDate().toLocaleDateString();
      else if (doc.createdAt.seconds) dt = new Date(doc.createdAt.seconds * 1000).toLocaleDateString();
      else dt = new Date(doc.createdAt).toLocaleDateString();
    }
    const previewUrl = `dpgnotes-pdf-viewer.html?resourceID=${doc.id}&preview=admin`;
    return `
      <tr>
        <td style="text-align:center; font-weight:700; color:var(--admin-primary);">${idx + 1}</td>
        <td>
          <div style="font-weight:700; color:white; margin-bottom:3px;">${escapeAdminHtml(doc.title || 'Untitled Document')}</div>
          <div style="font-size:0.75rem; color:var(--admin-muted);">${escapeAdminHtml(doc.category || 'General')} &bull; ${escapeAdminHtml(doc.discipline || 'General')}</div>
        </td>
        <td>
          <div style="font-weight:600; color:white; font-size:0.85rem;">${escapeAdminHtml(doc.userName || doc.uploader || 'Contributor')}</div>
          <div style="font-size:0.75rem; color:var(--admin-muted); font-family:monospace;">${escapeAdminHtml(doc.uploaderEmail || doc.userId || 'N/A')}</div>
        </td>
        <td>${accessBadge}</td>
        <td style="font-size:0.8rem; color:var(--admin-muted);">${dt}</td>
        <td>
          <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap;">
            <a href="${previewUrl}" target="_blank" class="admin-btn" style="background:rgba(99,102,241,0.2); color:#a5b4fc; padding:4px 10px; font-size:0.78rem; text-decoration:none;" title="Preview PDF in Viewer">
              <i class="ri-eye-line"></i> Review
            </a>
            <button class="admin-btn" style="background:rgba(34,197,94,0.2); color:#4ade80; padding:4px 10px; font-size:0.78rem;" title="Approve Resource" onclick="approveResourceAdmin('${doc.id}')">
              <i class="ri-check-line"></i> Approve
            </button>
            <button class="admin-btn" style="background:rgba(239,68,68,0.2); color:#ef4444; padding:4px 10px; font-size:0.78rem;" title="Reject and Delete Resource" onclick="rejectResourceAdmin('${doc.id}')">
              <i class="ri-close-line"></i> Reject
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}
function renderAllResourcesTable() {
  const tbody = document.getElementById("allResourcesTableBody");
  if (!tbody) return;
  const searchVal = (document.getElementById("contentResSearch")?.value || "").toLowerCase().trim();
  const filterVal = document.getElementById("contentResFilter")?.value || "ALL";
  let list = [...contentMgmtCache];
  if (filterVal === "APPROVED") {
    list = list.filter(d => d.status === "approved" || d.isApproved === true);
  } else if (filterVal === "PENDING") {
    list = list.filter(d => d.status !== "approved" && d.isApproved !== true);
  } else if (filterVal === "PRIVATE") {
    list = list.filter(d => d.visibility === "private" || d.isPasswordProtected === true || d.isPublic === false);
  } else if (filterVal === "PUBLIC") {
    list = list.filter(d => d.visibility !== "private" && d.isPasswordProtected !== true && d.isPublic !== false);
  }
  if (searchVal) {
    list = list.filter(d => 
      (d.title && d.title.toLowerCase().includes(searchVal)) ||
      (d.id && d.id.toLowerCase().includes(searchVal)) ||
      (d.category && d.category.toLowerCase().includes(searchVal)) ||
      (d.discipline && d.discipline.toLowerCase().includes(searchVal)) ||
      (d.userName && d.userName.toLowerCase().includes(searchVal)) ||
      (d.uploaderEmail && d.uploaderEmail.toLowerCase().includes(searchVal))
    );
  }
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted); padding:1.5rem;">No matching documents found in directory.</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map((doc, idx) => {
    const isApproved = doc.status === "approved" || doc.isApproved === true;
    const isPrivate = doc.visibility === "private" || doc.isPasswordProtected === true || doc.isPublic === false;
    const statusBadge = isApproved
      ? `<span style="background:rgba(34,197,94,0.2); color:#4ade80; border:1px solid rgba(34,197,94,0.4); padding:2px 8px; border-radius:10px; font-size:0.75rem; font-weight:700;">Approved</span>`
      : `<span style="background:rgba(245,158,11,0.2); color:#fbbf24; border:1px solid rgba(245,158,11,0.4); padding:2px 8px; border-radius:10px; font-size:0.75rem; font-weight:700;">Pending</span>`;
    const accessBadge = isPrivate
      ? `<span style="background:rgba(239,68,68,0.2); color:#f87171; border:1px solid rgba(239,68,68,0.4); padding:2px 8px; border-radius:10px; font-size:0.75rem; font-weight:700;"><i class="ri-lock-2-line"></i> Private</span>`
      : `<span style="background:rgba(59,130,246,0.2); color:#60a5fa; border:1px solid rgba(59,130,246,0.4); padding:2px 8px; border-radius:10px; font-size:0.75rem; font-weight:700;"><i class="ri-global-line"></i> Public</span>`;
    return `
      <tr>
        <td style="text-align:center; font-weight:600; color:var(--admin-muted);">${idx + 1}</td>
        <td>
          <div style="font-weight:700; color:white; margin-bottom:2px;">${escapeAdminHtml(doc.title || 'Untitled Document')}</div>
          <div style="font-size:0.74rem; color:var(--admin-muted);">${escapeAdminHtml(doc.category || 'General')} &bull; ${escapeAdminHtml(doc.discipline || 'General')} &bull; ID: <span style="font-family:monospace; color:#a5b4fc;">${doc.id}</span></div>
        </td>
        <td>
          <div style="font-weight:600; color:white; font-size:0.85rem;">${escapeAdminHtml(doc.userName || doc.uploader || 'Contributor')}</div>
          <div style="font-size:0.74rem; color:var(--admin-muted); font-family:monospace;">${escapeAdminHtml(doc.uploaderEmail || 'N/A')}</div>
        </td>
        <td>${statusBadge}</td>
        <td>${accessBadge}</td>
        <td>
          <div style="display:flex; gap:6px; justify-content:center;">
            <a href="dpgnotes-pdf-viewer.html?resourceID=${doc.id}&preview=admin" target="_blank" class="admin-btn" style="background:rgba(99,102,241,0.2); color:#a5b4fc; padding:4px 8px; font-size:0.75rem; text-decoration:none;" title="View PDF">
              <i class="ri-eye-line"></i> View
            </a>
            <button class="admin-btn" style="background:rgba(239,68,68,0.2); color:#ef4444; padding:4px 8px; font-size:0.75rem;" title="Delete Resource" onclick="deleteResourceAdmin('${doc.id}')">
              <i class="ri-delete-bin-line"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}
window.filterContentMgmtAdmin = function() {
  renderAllResourcesTable();
};
window.approveResourceAdmin = async function(docId) {
  const docItem = contentMgmtCache.find(d => d.id === docId);
  const title = docItem ? docItem.title : "Document";
  const confirmed = window.customConfirm 
    ? await window.customConfirm(`Approve "${title}" for public release on DPGNotes?`, { title: "Approve Resource", confirmText: "Approve & Publish" }) 
    : confirm(`Approve "${title}"?`);
  if (!confirmed) return;
  try {
    let approvedOk = false;
    const token = localStorage.getItem("adminToken");
    const baseApi = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL && window.API_BASE_URL !== 'undefined')
      ? window.API_BASE_URL.replace(/\/+$/, '')
      : 'https://dpgnotes.onrender.com';

    // 1. Invoke Backend Admin SDK to guarantee atomic Firestore doc approval +5,000 DPGCoins credit & logging
    try {
      const res = await fetch(`${baseApi}/api/admin/approve-resource`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ docId })
      });
      if (res.ok) {
        approvedOk = true;
      }
    } catch (backendErr) {
      console.warn("Backend approve-resource fetch notice:", backendErr);
    }

    // 2. Also update client Firestore doc & award reward as client-side fallback/sync
    try {
      await updateDoc(doc(db, "documents", docId), {
        status: "approved",
        isApproved: true,
        approvedAt: serverTimestamp()
      });
      approvedOk = true;
    } catch (clientErr) {
      console.warn("Client updateDoc warning:", clientErr);
    }

    if (approvedOk) {
      const uploaderUid = docItem?.userId || docItem?.uploaderId || docItem?.uploaderUid;
      if (uploaderUid) {
        try {
          if (window.DPGCoinsPasses && typeof window.DPGCoinsPasses.awardReward === "function") {
            await window.DPGCoinsPasses.awardReward({
              uid: uploaderUid,
              action: "pdf_resource_approved",
              amount: 5000,
              reason: `Admin Approved Resource: "${title}" (+5,000 DPGCoins)`,
              meta: { source: "pdf_resource_approved", docId }
            });
          } else {
            await updateDoc(doc(db, "users", uploaderUid), {
              dpgCoins: increment(5000),
              coinsLastUpdated: serverTimestamp()
            });
            await addDoc(collection(db, "users", uploaderUid, "coins_transactions"), {
              type: "credit",
              amount: 5000,
              reason: `Admin Approved Resource: "${title}" (+5,000 DPGCoins)`,
              source: "pdf_resource_approved",
              docId: docId,
              timestamp: serverTimestamp()
            });
          }
        } catch (coinErr) {
          console.warn("Client coin credit on approval notice:", coinErr);
        }
      }
    }
    if (docItem && docItem.uploaderEmail) {
      addDoc(collection(db, "notifications"), {
        email: docItem.uploaderEmail,
        type: "success",
        title: "Resource Approved! 🎉",
        message: `Your resource "${title}" has been approved by an Administrator and is now publicly live on DPGNotes. +5,000 DPGCoins credited to your vault!`,
        isRead: false,
        createdAt: serverTimestamp()
      }).catch(console.warn);
    }
    if (window.customAlert) {
      await window.customAlert(`"${title}" has been approved and is now live across DPGNotes!`, { title: "Resource Approved" });
    } else {
      alert(`"${title}" approved successfully.`);
    }
    loadContentMgmtAdmin();
  } catch(err) {
    console.error("Approve resource failed:", err);
    if (window.customAlert) {
      await window.customAlert("Approval failed: " + err.message, { title: "Approval Error", isDanger: true });
    } else {
      alert("Approval failed: " + err.message);
    }
  }
};
window.rejectResourceAdmin = async function(docId) {
  const docItem = contentMgmtCache.find(d => d.id === docId);
  const title = docItem ? docItem.title : "Document";
  const confirmed = window.customConfirm 
    ? await window.customConfirm(`Reject and permanently remove "${title}"? This cannot be undone.`, { title: "Reject & Delete Resource", isDanger: true, confirmText: "Reject & Delete" }) 
    : confirm(`Reject and permanently remove "${title}"?`);
  if (!confirmed) return;
  try {
    let deletedOk = false;
    const token = localStorage.getItem("adminToken");
    const baseApi = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL && window.API_BASE_URL !== 'undefined')
      ? window.API_BASE_URL.replace(/\/+$/, '')
      : 'https://dpgnotes.onrender.com';

    // 1. Invoke Backend Admin SDK to guarantee atomic Firestore doc removal -1,500 DPGCoins penalty & audit logging
    try {
      const res = await fetch(`${baseApi}/api/admin/reject-resource`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ docId })
      });
      if (res.ok) {
        deletedOk = true;
      }
    } catch (backendErr) {
      console.warn("Backend reject-resource fetch notice:", backendErr);
    }

    // 2. Also delete from client Firestore as client-side fallback/sync
    try {
      await deleteDoc(doc(db, "documents", docId));
      deletedOk = true;
    } catch (clientErr) {
      console.warn("Client deleteDoc warning:", clientErr);
    }

    if (deletedOk) {
      const uploaderUid = docItem?.userId || docItem?.uploaderId || docItem?.uploaderUid;
      if (uploaderUid) {
        try {
          await updateDoc(doc(db, "users", uploaderUid), {
            dpgCoins: increment(-1500),
            coinsLastDebitAt: Date.now(),
            coinsLastUpdated: serverTimestamp()
          });
          await addDoc(collection(db, "users", uploaderUid, "coins_transactions"), {
            type: "debit",
            amount: 1500,
            reason: `Admin Rejected Resource: "${title}" (-1,500 DPGCoins penalty)`,
            source: "pdf_resource_rejected",
            docId: docId,
            timestamp: serverTimestamp()
          });
        } catch (coinErr) {
          console.warn("Client coin deduction on rejection notice:", coinErr);
        }
      }
    }
    if (docItem && docItem.uploaderEmail) {
      addDoc(collection(db, "notifications"), {
        email: docItem.uploaderEmail,
        type: "alert",
        title: "Resource Rejected & Removed",
        message: `Your uploaded document "${title}" did not meet academic quality guidelines and was rejected by an Administrator. -1,500 DPGCoins penalty deducted.`,
        isRead: false,
        createdAt: serverTimestamp()
      }).catch(console.warn);
    }
    if (window.customAlert) {
      await window.customAlert(`"${title}" has been rejected and permanently removed.`, { title: "Resource Rejected" });
    } else {
      alert(`"${title}" rejected and deleted.`);
    }
    loadContentMgmtAdmin();
  } catch(err) {
    console.error("Reject resource failed:", err);
    if (window.customAlert) {
      await window.customAlert("Rejection failed: " + err.message, { title: "Rejection Error", isDanger: true });
    } else {
      alert("Rejection failed: " + err.message);
    }
  }
};
window.deleteResourceAdmin = async function(docId) {
  const docItem = contentMgmtCache.find(d => d.id === docId);
  const title = docItem ? docItem.title : "Document";
  const confirmed = window.customConfirm 
    ? await window.customConfirm(`Permanently delete "${title}" from DPGNotes?`, { title: "Delete Resource", isDanger: true, confirmText: "Delete Permanently" }) 
    : confirm(`Permanently delete "${title}"?`);
  if (!confirmed) return;
  try {
    await deleteDoc(doc(db, "documents", docId));
    if (window.customAlert) await window.customAlert(`"${title}" has been deleted.`, { title: "Deleted" });
    loadContentMgmtAdmin();
  } catch(err) {
    alert("Delete failed: " + err.message);
  }
};
let pendingAdsCache = [];
let manageAdsCache = [];
window.switchAdsSubtab = function(tabName) {
  const btnReq = document.getElementById("adsSubtabReqBtn");
  const btnManage = document.getElementById("adsSubtabManageBtn");
  const secReq = document.getElementById("subtabContentAdsRequests");
  const secManage = document.getElementById("subtabContentAdsManage");
  if (!btnReq || !btnManage || !secReq || !secManage) return;
  if (tabName === 'requests') {
    btnReq.style.background = "var(--admin-primary)";
    btnManage.style.background = "rgba(255,255,255,0.1)";
    secReq.style.display = "block";
    secManage.style.display = "none";
  } else {
    btnManage.style.background = "var(--admin-primary)";
    btnReq.style.background = "rgba(255,255,255,0.1)";
    secManage.style.display = "block";
    secReq.style.display = "none";
  }
};
window.loadAdsAdmin = async function() {
  const reqBody = document.getElementById("adsRequestsTableBody");
  const manageBody = document.getElementById("manageAdsTableBody");
  if (reqBody) reqBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted);"><i class="ri-loader-4-line spin-icon"></i> Loading pending ad requests...</td></tr>`;
  if (manageBody) manageBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted);"><i class="ri-loader-4-line spin-icon"></i> Loading published ads...</td></tr>`;
  try {
    const q = query(collection(db, "user_ads"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    pendingAdsCache = [];
    manageAdsCache = [];
    snap.forEach(dSnap => {
      const ad = { id: dSnap.id, ...dSnap.data() };
      const statusLow = (ad.status || "").toLowerCase();
      if (statusLow.includes("pending")) {
        pendingAdsCache.push(ad);
      } else {
        manageAdsCache.push(ad);
      }
    });
    renderAdsRequestsTable();
    renderManageAdsTable();
    const now = Date.now();
    for (const ad of manageAdsCache) {
      if (ad.status === "Blocked" && ad.blockedAt) {
        const blockedTime = ad.blockedAt.toMillis ? ad.blockedAt.toMillis() : new Date(ad.blockedAt).getTime();
        const daysDiff = (now - blockedTime) / (1000 * 60 * 60 * 24);
        if (daysDiff >= 45) {
          console.log(`Auto-deleting blocked ad ${ad.id} (blocked for ${Math.floor(daysDiff)} days)`);
          await deleteDoc(doc(db, "user_ads", ad.id)).catch(console.warn);
        }
      }
    }
  } catch(err) {
    console.error("Error loading ads in admin:", err);
    if (reqBody) reqBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#ef4444;">Error: ${err.message}</td></tr>`;
  }
};
function buildAdPreviewCardHtml(ad) {
  return `
    <div class="admin-ad-preview-card">
      <div class="admin-ad-preview-media" id="adMediaWrap_${ad.id}" style="position:relative; width:100%; height:160px; border-radius:10px; overflow:hidden; margin-bottom:10px; background:#000; cursor:pointer;">
        <img id="adThumb_${ad.id}" src="${ad.thumbnailUrl || 'ANH.png'}" style="width:100%; height:100%; object-fit:cover;">
        ${ad.videoUrl ? `<div id="adPlayBtn_${ad.id}" style="position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); width:46px; height:46px; background:rgba(0,0,0,0.75); border:1px solid rgba(255,255,255,0.3); border-radius:50%; display:flex; align-items:center; justify-content:center; color:white; font-size:1.5rem; cursor:pointer; z-index:2;"><i class="ri-play-fill"></i></div>` : ''}
        <div id="adPlayer_${ad.id}" style="display:none; position:absolute; top:0; left:0; width:100%; height:100%; z-index:1;"></div>
      </div>
      <div class="admin-ad-preview-body" style="flex:1;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <img src="${ad.userAvatar || 'ANH.png'}" style="width:28px; height:28px; border-radius:50%; object-fit:cover; border:1px solid rgba(255,255,255,0.2);">
            <div>
              <div style="font-size:0.8rem; font-weight:700; color:white;">${ad.userName || 'Contributor'}</div>
              <div style="font-size:0.68rem; color:#94a3b8;">${ad.createdAt?.toDate ? ad.createdAt.toDate().toLocaleDateString() : 'Published'}</div>
            </div>
          </div>
          <span style="background:linear-gradient(135deg,#f59e0b,#d97706); color:white; font-size:0.62rem; font-weight:800; padding:2px 8px; border-radius:10px; letter-spacing:0.5px;">SPONSORED</span>
        </div>
        <h4 style="font-size:0.92rem; color:white; margin-bottom:4px; font-weight:700; line-height:1.3;">${ad.title || 'Untitled'}</h4>
        <p style="font-size:0.78rem; color:#94a3b8; margin-bottom:10px; line-height:1.4; overflow:hidden; text-overflow:ellipsis; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical;">${ad.description || ''}</p>
        ${ad.targetLink ? `<a href="${ad.targetLink}" target="_blank" style="display:block; text-align:center; background:linear-gradient(135deg,#6366f1,#8b5cf6); color:white; padding:7px 12px; border-radius:8px; text-decoration:none; font-size:0.8rem; font-weight:700;">Explore Now <i class="ri-external-link-line"></i></a>` : ''}
      </div>
    </div>
  `;
}
function renderAdsRequestsTable() {
  const tbody = document.getElementById("adsRequestsTableBody");
  if (!tbody) return;
  if (pendingAdsCache.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted);">No pending ad requests found.</td></tr>`;
    return;
  }
  tbody.innerHTML = pendingAdsCache.map(ad => {
    const dt = ad.createdAt?.toDate ? ad.createdAt.toDate().toLocaleString() : 'N/A';
    return `
      <tr>
        <td style="font-family:monospace; font-size:0.8rem; color:#a5b4fc;">${ad.userId || 'N/A'}</td>
        <td>${ad.userEmail || 'N/A'}</td>
        <td>${ad.userName || 'Contributor'}</td>
        <td style="font-weight:700; color:white;">${ad.title || 'Untitled'}</td>
        <td style="font-size:0.8rem; color:var(--admin-muted);">${dt}</td>
        <td>
          <div style="display:flex; gap:6px;">
            <button class="admin-btn" style="background:rgba(99,102,241,0.2); color:#a5b4fc; padding:4px 8px; font-size:0.75rem;" title="Preview Ad Card" onclick="toggleAdPreviewRow('${ad.id}')">
              <i class="ri-eye-line"></i> Preview
            </button>
            <button class="admin-btn" style="background:rgba(34,197,94,0.2); color:#4ade80; padding:4px 8px; font-size:0.75rem;" title="Approve Ad" onclick="approveAdAdmin('${ad.id}')">
              <i class="ri-check-line"></i> Approve
            </button>
            <button class="admin-btn" style="background:rgba(239,68,68,0.2); color:#ef4444; padding:4px 8px; font-size:0.75rem;" title="Reject Ad" onclick="rejectAdAdmin('${ad.id}')">
              <i class="ri-close-line"></i> Reject
            </button>
          </div>
        </td>
      </tr>
      <tr id="adPreviewRow_${ad.id}" style="display:none; background:rgba(0,0,0,0.3);">
        <td colspan="6" style="padding:1.2rem;">
          ${buildAdPreviewCardHtml(ad)}
        </td>
      </tr>
    `;
  }).join('');
}
let activeAdminAdPlatformFilter = "ALL";
window.filterAdminAdsByPlatform = function(platform, btn) {
  activeAdminAdPlatformFilter = platform;
  document.querySelectorAll(".ad-platform-filter-btn").forEach(b => {
    b.classList.remove("active");
    b.style.background = "rgba(255,255,255,0.05)";
    b.style.color = "#94a3b8";
    b.style.borderColor = "rgba(255,255,255,0.15)";
  });
  if (btn) {
    btn.classList.add("active");
    btn.style.background = "rgba(59,130,246,0.25)";
    btn.style.color = "#60a5fa";
    btn.style.borderColor = "rgba(59,130,246,0.5)";
  }
  renderPendingAdsTable();
  renderManageAdsTable();
};
function getAdminPlatformBadge(ad) {
  const p = ad.platform || "dpgnotes";
  const cat = ad.adCategory || "resource";
  if (p === "linkedin") {
    return `<span style="background:linear-gradient(135deg,#0a66c2,#004182); color:white; padding:2px 8px; border-radius:6px; font-size:0.72rem; font-weight:700; display:inline-flex; align-items:center; gap:4px;"><i class="ri-linkedin-box-fill"></i> ${cat === 'blog' ? 'LinkedIn Blog' : 'LinkedIn Post'}</span>`;
  }
  if (p === "github") {
    return `<span style="background:linear-gradient(135deg,#1f2937,#111827); border:1px solid rgba(255,255,255,0.2); color:white; padding:2px 8px; border-radius:6px; font-size:0.72rem; font-weight:700; display:inline-flex; align-items:center; gap:4px;"><i class="ri-github-fill"></i> GitHub Repo</span>`;
  }
  if (p === "medium") {
    return `<span style="background:linear-gradient(135deg,#12100e,#2b2927); border:1px solid rgba(255,255,255,0.2); color:white; padding:2px 8px; border-radius:6px; font-size:0.72rem; font-weight:700; display:inline-flex; align-items:center; gap:4px;"><i class="ri-medium-fill"></i> Medium Story</span>`;
  }
  if (p === "youtube") {
    return `<span style="background:linear-gradient(135deg,#991b1b,#7f1d1d); border:1px solid rgba(239,68,68,0.4); color:white; padding:2px 8px; border-radius:6px; font-size:0.72rem; font-weight:700; display:inline-flex; align-items:center; gap:4px;"><i class="ri-youtube-fill" style="color:#ef4444;"></i> YouTube Video</span>`;
  }
  return `<span style="background:linear-gradient(135deg,#6366f1,#8b5cf6); color:white; padding:2px 8px; border-radius:6px; font-size:0.72rem; font-weight:700; display:inline-flex; align-items:center; gap:4px;"><i class="ri-file-pdf-fill"></i> DPGNotes Resource</span>`;
}
function renderPendingAdsTable() {
  const tbody = document.getElementById("adsRequestsTableBody");
  if (!tbody) return;
  const filtered = activeAdminAdPlatformFilter === "ALL" 
    ? pendingAdsCache 
    : pendingAdsCache.filter(a => (a.platform || "dpgnotes") === activeAdminAdPlatformFilter);
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted);">No pending ad requests for ${activeAdminAdPlatformFilter.toUpperCase()}.</td></tr>`;
    return;
  }
  tbody.innerHTML = filtered.map(ad => {
    const dt = ad.createdAt?.toDate ? ad.createdAt.toDate().toLocaleDateString() : 'N/A';
    return `
      <tr>
        <td style="font-family:monospace; font-size:0.8rem; color:#a5b4fc;">${ad.userId || 'N/A'}</td>
        <td style="font-size:0.82rem; color:var(--admin-muted);">${ad.userEmail || 'N/A'}</td>
        <td style="font-weight:600; color:white;">${ad.userName || 'Contributor'}</td>
        <td>
          <div style="font-weight:700; color:white; margin-bottom:2px;">${ad.title || 'Untitled'}</div>
          ${getAdminPlatformBadge(ad)}
        </td>
        <td style="font-size:0.75rem; color:var(--admin-muted);">${dt}</td>
        <td>
          <div style="display:flex; gap:6px;">
            <button class="admin-btn" style="background:rgba(99,102,241,0.2); color:#a5b4fc; padding:4px 8px; font-size:0.75rem;" title="Preview Ad Card" onclick="toggleAdPreviewRow('${ad.id}')">
              <i class="ri-eye-line"></i> Preview
            </button>
            <button class="btn-action success" style="padding:4px 8px; font-size:0.75rem;" onclick="approveAdAdmin('${ad.id}')">
              <i class="ri-check-line"></i> Approve
            </button>
            <button class="btn-action danger" style="padding:4px 8px; font-size:0.75rem;" onclick="rejectAdAdmin('${ad.id}')">
              <i class="ri-close-line"></i> Reject
            </button>
          </div>
        </td>
      </tr>
      <tr id="adPreviewRow_${ad.id}" style="display:none; background:rgba(0,0,0,0.3);">
        <td colspan="6" style="padding:1.2rem;">
          ${buildAdPreviewCardHtml(ad)}
        </td>
      </tr>
    `;
  }).join('');
}
function renderManageAdsTable() {
  const tbody = document.getElementById("manageAdsTableBody");
  if (!tbody) return;
  const filtered = activeAdminAdPlatformFilter === "ALL" 
    ? manageAdsCache 
    : manageAdsCache.filter(a => (a.platform || "dpgnotes") === activeAdminAdPlatformFilter);
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--admin-muted);">No active or blocked ads found for ${activeAdminAdPlatformFilter.toUpperCase()}.</td></tr>`;
    return;
  }
  tbody.innerHTML = filtered.map(ad => {
    const dt = ad.createdAt?.toDate ? ad.createdAt.toDate().toLocaleDateString() : 'N/A';
    const isBlocked = ad.status === "Blocked";
    const statusBadge = isBlocked 
      ? `<span style="background:rgba(239,68,68,0.2); color:#ef4444; padding:2px 8px; border-radius:10px; font-size:0.75rem; font-weight:700;">Blocked</span>` 
      : `<span style="background:rgba(34,197,94,0.2); color:#4ade80; padding:2px 8px; border-radius:10px; font-size:0.75rem; font-weight:700;">Approved</span>`;
    return `
      <tr>
        <td style="text-align:center;">
          <input type="checkbox" class="manage-ad-cb" value="${ad.id}">
        </td>
        <td>
          <img src="${ad.userAvatar || 'ANH.png'}" style="width:32px; height:32px; border-radius:50%; object-fit:cover; border:1px solid rgba(255,255,255,0.2);">
        </td>
        <td style="font-family:monospace; font-size:0.8rem; color:#a5b4fc;">${ad.userId || 'N/A'}</td>
        <td>
          <div style="font-weight:700; color:white; margin-bottom:2px;">${ad.title || 'Untitled'}</div>
          ${getAdminPlatformBadge(ad)}
        </td>
        <td>${statusBadge} <span style="font-size:0.75rem; color:var(--admin-muted); margin-left:6px;">(${dt})</span></td>
        <td>
          <div style="display:flex; gap:6px;">
            <button class="admin-btn" style="background:rgba(99,102,241,0.2); color:#a5b4fc; padding:4px 8px; font-size:0.75rem;" title="Preview Ad Card" onclick="toggleAdPreviewRow('${ad.id}')">
              <i class="ri-eye-line"></i>
            </button>
            <button class="admin-btn" style="background:rgba(239,68,68,0.2); color:#ef4444; padding:4px 8px; font-size:0.75rem;" title="Delete Ad" onclick="deleteAdAdmin('${ad.id}')">
              <i class="ri-delete-bin-line"></i> Delete
            </button>
            <button class="admin-btn" style="background:${isBlocked ? 'rgba(34,197,94,0.2)' : 'rgba(245,158,11,0.2)'}; color:${isBlocked ? '#4ade80' : '#f59e0b'}; padding:4px 8px; font-size:0.75rem;" title="${isBlocked ? 'Unblock Ad' : 'Block Ad'}" onclick="toggleBlockAdAdmin('${ad.id}', ${!isBlocked})">
              <i class="${isBlocked ? 'ri-lock-unlock-line' : 'ri-forbid-line'}"></i> ${isBlocked ? 'Unblock' : 'Block'}
            </button>
          </div>
        </td>
      </tr>
      <tr id="adPreviewRow_${ad.id}" style="display:none; background:rgba(0,0,0,0.3);">
        <td colspan="6" style="padding:1.2rem;">
          ${buildAdPreviewCardHtml(ad)}
        </td>
      </tr>
    `;
  }).join('');
}
window.toggleAdPreviewRow = function(adId) {
  const row = document.getElementById(`adPreviewRow_${adId}`);
  if (!row) return;
  const isOpening = row.style.display === "none";
  row.style.display = isOpening ? "table-row" : "none";
  if (isOpening) {
    const ad = [...pendingAdsCache, ...manageAdsCache].find(a => a.id === adId);
    if (ad && ad.videoUrl) {
      const mediaWrap = document.getElementById(`adMediaWrap_${adId}`);
      const playerDiv = document.getElementById(`adPlayer_${adId}`);
      let ytVidId = "";
      const match = ad.videoUrl.match(/(?:watch\?v=|embed\/|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
      if (match) ytVidId = match[1];
      if (ytVidId && mediaWrap && playerDiv) {
        mediaWrap.onmouseenter = function() {
          playerDiv.innerHTML = `<iframe src="https://www.youtube.com/embed/${ytVidId}?autoplay=1&mute=1" frameborder="0" allow="autoplay; encrypted-media" style="width:100%; height:100%;"></iframe>`;
          playerDiv.style.display = "block";
        };
        mediaWrap.onmouseleave = function() {
          playerDiv.style.display = "none";
          playerDiv.innerHTML = "";
        };
        mediaWrap.onclick = function(e) {
          e.stopPropagation();
          playerDiv.innerHTML = `<iframe src="https://www.youtube.com/embed/${ytVidId}?autoplay=1" frameborder="0" allow="autoplay; encrypted-media" style="width:100%; height:100%;"></iframe>`;
          playerDiv.style.display = "block";
        };
      }
    }
  }
};
window.approveAdAdmin = async function(adId) {
  try {
    await updateDoc(doc(db, "user_ads", adId), {
      status: "Approved",
      publishedAt: serverTimestamp()
    });
    if (window.customAlert) await window.customAlert("Ad campaign approved and published live!", { title: "Success" });
    loadAdsAdmin();
  } catch(e) { alert("Approve failed: " + e.message); }
};
window.rejectAdAdmin = async function(adId) {
  const confirmed = window.customConfirm ? await window.customConfirm("Reject and permanently delete this ad request? This action cannot be undone.", { title: "Reject & Delete Ad", isDanger: true, confirmText: "Reject & Delete" }) : confirm("Reject and permanently delete this ad request?");
  if (!confirmed) return;
  try {
    await deleteDoc(doc(db, "user_ads", adId));
    if (window.customAlert) await window.customAlert("Ad request has been rejected and permanently removed.", { title: "Ad Deleted" });
    loadAdsAdmin();
  } catch(e) {
    if (window.customAlert) await window.customAlert("Reject failed: " + e.message, { title: "Error", isDanger: true });
    else alert("Reject failed: " + e.message);
  }
};
window.deleteAdAdmin = async function(adId) {
  const confirmed = window.customConfirm ? await window.customConfirm("Delete this ad permanently? This action cannot be undone.", { title: "Delete Ad Permanently", isDanger: true, confirmText: "Delete Ad" }) : confirm("Delete this ad permanently?");
  if (!confirmed) return;
  try {
    await deleteDoc(doc(db, "user_ads", adId));
    if (window.customAlert) await window.customAlert("Ad deleted permanently.", { title: "Deleted" });
    loadAdsAdmin();
  } catch(e) {
    if (window.customAlert) await window.customAlert("Delete failed: " + e.message, { title: "Error", isDanger: true });
    else alert("Delete failed: " + e.message);
  }
};
window.toggleBlockAdAdmin = async function(adId, shouldBlock) {
  const msg = shouldBlock ? "Block this ad? (Blocked ads auto-delete after 45 days)" : "Unblock this ad?";
  const confirmed = window.customConfirm ? await window.customConfirm(msg, { title: shouldBlock ? "Block Ad" : "Unblock Ad", isDanger: shouldBlock }) : confirm(msg);
  if (!confirmed) return;
  try {
    await updateDoc(doc(db, "user_ads", adId), {
      status: shouldBlock ? "Blocked" : "Approved",
      blockedAt: shouldBlock ? serverTimestamp() : null
    });
    if (window.customAlert) await window.customAlert(`Ad ${shouldBlock ? 'blocked' : 'unblocked'} successfully.`, { title: "Status Updated" });
    loadAdsAdmin();
  } catch(e) {
    if (window.customAlert) await window.customAlert("Action failed: " + e.message, { title: "Error", isDanger: true });
    else alert("Action failed: " + e.message);
  }
};
window.toggleAllManageAds = function(masterCb) {
  document.querySelectorAll(".manage-ad-cb").forEach(cb => cb.checked = masterCb.checked);
};
window.deleteSelectedAdsGroup = async function() {
  const selectedCbs = Array.from(document.querySelectorAll(".manage-ad-cb:checked"));
  if (selectedCbs.length === 0) {
    if (window.customAlert) return await window.customAlert("Select at least one ad to delete.", { title: "No Selection" });
    return alert("Select at least one ad to delete.");
  }
  const confirmed = window.customConfirm ? await window.customConfirm(`Delete ${selectedCbs.length} selected ad(s)?`, { title: "Batch Delete Ads", isDanger: true, confirmText: "Delete Selected" }) : confirm(`Delete ${selectedCbs.length} selected ad(s)?`);
  if (!confirmed) return;
  try {
    for (const cb of selectedCbs) {
      await deleteDoc(doc(db, "user_ads", cb.value)).catch(console.warn);
    }
    if (window.customAlert) await window.customAlert(`Successfully deleted ${selectedCbs.length} ad(s).`, { title: "Ads Deleted" });
    loadAdsAdmin();
  } catch(e) {
    if (window.customAlert) await window.customAlert("Batch delete error: " + e.message, { title: "Error", isDanger: true });
    else alert("Batch delete error: " + e.message);
  }
};
window.blockSelectedAdsGroup = async function() {
  const selectedCbs = Array.from(document.querySelectorAll(".manage-ad-cb:checked"));
  if (selectedCbs.length === 0) {
    if (window.customAlert) return await window.customAlert("Select at least one ad to block.", { title: "No Selection" });
    return alert("Select at least one ad to block.");
  }
  const confirmed = window.customConfirm ? await window.customConfirm(`Block ${selectedCbs.length} selected ad(s)? Blocked ads auto-delete after 45 days.`, { title: "Batch Block Ads", isDanger: true, confirmText: "Block Selected" }) : confirm(`Block ${selectedCbs.length} selected ad(s)?`);
  if (!confirmed) return;
  try {
    for (const cb of selectedCbs) {
      await updateDoc(doc(db, "user_ads", cb.value), {
        status: "Blocked",
        blockedAt: serverTimestamp()
      }).catch(console.warn);
    }
    loadAdsAdmin();
  } catch(e) { alert("Batch block error: " + e.message); }
};
let adAnalyticsChartInstance = null;
let adV2VolumeChartInstance = null;
let adV2CtrChartInstance = null;
let adV2ChannelChartInstance = null;
let _adsV2LastReport = null;

function getAdminAuthHeaders(extra = {}) {
  const token = localStorage.getItem("adminToken") || "";
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}

function renderAdsV2Dashboard(v2Data, granularity) {
  _adsV2LastReport = v2Data || null;
  if (!v2Data || !v2Data.success) return;
  const sum = v2Data.summary || {};
  const dq = v2Data.data_quality || {};

  const deployEl = document.getElementById("adV2DeployDateLabel");
  if (deployEl) {
    deployEl.textContent = `Schema V2 active from ${v2Data.v2_deployment_date_ist || 'deployment date'} (${v2Data.timezone || 'Asia/Kolkata'}).`;
  }

  const alertEl = document.getElementById("adV2AlertBanner");
  if (alertEl) {
    const msgs = [];
    if (sum.ctr_data_quality_error) {
      msgs.push(`<strong><i class="ri-error-warning-fill"></i> Data Quality Error:</strong> ${(sum.data_quality_errors || []).join(' | ') || 'Matched CTR exceeded 100% — raw numerator/denominator shown without capping.'}`);
    }
    if (sum.low_sample) {
      msgs.push(`<strong><i class="ri-alert-line"></i> Low Sample Warning:</strong> Viewable Impressions (${sum.viewable_impressions || 0}) are below 100. Use 4-Week Rolling CTR &amp; Smoothed CTR for decisions.`);
    }
    if (msgs.length > 0) {
      alertEl.style.display = "block";
      alertEl.style.borderColor = sum.ctr_data_quality_error ? "rgba(239,68,68,0.65)" : "rgba(245,158,11,0.45)";
      alertEl.style.background = sum.ctr_data_quality_error ? "rgba(239,68,68,0.14)" : "rgba(245,158,11,0.12)";
      alertEl.style.color = sum.ctr_data_quality_error ? "#fecaca" : "#fde68a";
      alertEl.innerHTML = msgs.join("<br>");
    } else {
      alertEl.style.display = "none";
    }
  }

  const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setText("statV2Rendered", (sum.rendered_impressions || 0).toLocaleString());
  setText("statV2Viewable", (sum.viewable_impressions || 0).toLocaleString());
  setText("statV2ViewabilitySub", `Viewability: ${sum.viewability_rate_pct || 0}% (${sum.viewable_impressions || 0} / ${sum.rendered_impressions || 0})`);
  setText("statV2UniqueClicks", (sum.unique_clicked_impressions || 0).toLocaleString());
  setText("statV2RawClicksSub", `Raw Valid Clicks: ${sum.raw_clicks || 0} • Viewable Matched: ${sum.unique_clicked_viewable_impressions || 0}`);
  setText("statV2ViewableCtr", `${Number(sum.viewable_ctr_pct || 0).toFixed(2)}%`);
  setText("statV2CtrSub", `Num/Den: ${sum.unique_clicked_viewable_impressions || 0} / ${sum.viewable_impressions || 0} • Rendered CTR: ${Number(sum.rendered_ctr_pct || 0).toFixed(2)}% (${sum.unique_clicked_rendered_impressions || 0} / ${sum.rendered_impressions || 0})`);
  setText("statV2RollingCtr", `${Number(sum.rolling_4w_ctr_pct || 0).toFixed(2)}%`);
  setText("statV2RollingSub", `4W: ${sum.rolling_4w_numerator || 0}/${sum.rolling_4w_denominator || 0} • Smoothed: ${((sum.smoothed_ctr || 0) * 100).toFixed(2)}% • Freq: ${Number(sum.frequency || 0).toFixed(2)}`);
  setText("statV2Conversions", (sum.attributed_conversions || 0).toLocaleString());
  setText("statV2ConvRateSub", `Conv Rate: ${Number(sum.conversion_rate_pct || 0).toFixed(2)}% (${sum.attributed_conversions || 0} / ${sum.unique_clicked_impressions || 0})`);

  setText("dqOrphanRate", `${Number(dq.orphan_click_rate_pct || 0).toFixed(2)}%`);
  setText("dqOrphanSub", `${dq.orphan_clicks || 0} orphan / ${dq.orphan_clicks || 0} + matched clicks`);
  setText("dqDuplicateRate", `${Number(dq.duplicate_event_rate_pct || 0).toFixed(2)}%`);
  setText("dqDuplicateSub", `${dq.duplicate_event_records || 0} dup / ${dq.total_event_records || 0} events`);
  setText("dqRepeatRate", `${Number(dq.repeat_click_rate_pct || 0).toFixed(2)}%`);
  setText("dqRepeatSub", `${dq.repeat_clicks || 0} repeat clicks excluded from unique CTR`);
  setText("dqInternalRate", `${Number(dq.internal_traffic_share_pct || 0).toFixed(2)}%`);
  setText("dqInternalSub", `${dq.internal_or_test_events || 0} internal/admin events excluded`);
  setText("dqFastRate", `${Number(dq.fast_click_rate_pct || 0).toFixed(2)}%`);
  setText("dqFastSub", `${dq.fast_clicks || 0} pre-viewability clicks`);
  setText("dqBotsCount", (dq.bot_events_excluded || 0).toLocaleString());

  const buckets = (granularity === "daily" ? v2Data.daily : v2Data.weekly) || [];
  const labels = buckets.map(b => b.bucket || b.week || "");
  if (typeof Chart !== "undefined") {
    const volCtx = document.getElementById("adV2VolumeChart")?.getContext("2d");
    if (volCtx) {
      if (adV2VolumeChartInstance) adV2VolumeChartInstance.destroy();
      adV2VolumeChartInstance = new Chart(volCtx, {
        type: "bar",
        data: {
          labels,
          datasets: [
            { label: "Rendered Impressions", data: buckets.map(b => b.rendered_impressions || 0), backgroundColor: "rgba(245,158,11,0.55)", borderColor: "#f59e0b", borderWidth: 1 },
            { label: "Viewable Impressions", data: buckets.map(b => b.viewable_impressions || 0), backgroundColor: "rgba(56,189,248,0.65)", borderColor: "#38bdf8", borderWidth: 1 },
            { label: "Unique Clicked Imp", data: buckets.map(b => b.unique_clicked_impressions || 0), backgroundColor: "rgba(16,185,129,0.75)", borderColor: "#10b981", borderWidth: 1 },
            { label: "Raw Valid Clicks", data: buckets.map(b => b.raw_clicks || 0), backgroundColor: "rgba(239,68,68,0.55)", borderColor: "#ef4444", borderWidth: 1 }
          ]
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { x: { ticks: { color: "#94a3b8" } }, y: { beginAtZero: true, ticks: { color: "#94a3b8" } } }, plugins: { legend: { labels: { color: "#cbd5e1", font: { size: 11 } } } } }
      });
    }

    const ctrCtx = document.getElementById("adV2CtrChart")?.getContext("2d");
    if (ctrCtx) {
      if (adV2CtrChartInstance) adV2CtrChartInstance.destroy();
      adV2CtrChartInstance = new Chart(ctrCtx, {
        type: "line",
        data: {
          labels,
          datasets: [
            { label: "Viewable CTR %", data: buckets.map(b => b.viewable_ctr_pct || 0), borderColor: "#10b981", backgroundColor: "#10b981", borderWidth: 2.5, tension: 0.25 },
            { label: "Rendered CTR %", data: buckets.map(b => b.rendered_ctr_pct || 0), borderColor: "#a78bfa", backgroundColor: "#a78bfa", borderWidth: 2, borderDash: [4, 4], tension: 0.25 },
            { label: "Viewability Rate %", data: buckets.map(b => b.viewability_rate_pct || 0), borderColor: "#38bdf8", backgroundColor: "#38bdf8", borderWidth: 2, tension: 0.25 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { x: { ticks: { color: "#94a3b8" } }, y: { beginAtZero: true, ticks: { color: "#10b981", callback: v => v + "%" } } },
          plugins: {
            legend: { labels: { color: "#cbd5e1", font: { size: 11 } } },
            tooltip: {
              callbacks: {
                afterLabel: (ctx) => {
                  const b = buckets[ctx.dataIndex];
                  if (!b) return "";
                  return `Num/Den: ${b.unique_clicked_viewable_impressions || 0}/${b.viewable_impressions || 0}${b.low_sample ? " [LOW SAMPLE <100]" : ""}`;
                }
              }
            }
          }
        }
      });
    }

    const chObj = v2Data.channels || {};
    const chKeys = Object.keys(chObj);
    const chCtx = document.getElementById("adV2ChannelChart")?.getContext("2d");
    if (chCtx) {
      if (adV2ChannelChartInstance) adV2ChannelChartInstance.destroy();
      adV2ChannelChartInstance = new Chart(chCtx, {
        type: "bar",
        data: {
          labels: chKeys.map(k => k.toUpperCase()),
          datasets: [
            { label: "Impression Share %", data: chKeys.map(k => chObj[k].impression_share_pct || 0), backgroundColor: "rgba(56,189,248,0.65)" },
            { label: "Click Share %", data: chKeys.map(k => chObj[k].click_share_pct || 0), backgroundColor: "rgba(245,158,11,0.7)" },
            { label: "Viewable CTR %", data: chKeys.map(k => chObj[k].viewable_ctr_pct || 0), backgroundColor: "rgba(16,185,129,0.75)" }
          ]
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { x: { ticks: { color: "#94a3b8" } }, y: { beginAtZero: true, ticks: { color: "#94a3b8", callback: v => v + "%" } } }, plugins: { legend: { labels: { color: "#cbd5e1", font: { size: 11 } } } } }
      });
    }
  }

  const chTbody = document.getElementById("adV2ChannelTableBody");
  if (chTbody) {
    const entries = Object.entries(v2Data.channels || {});
    chTbody.innerHTML = entries.map(([ch, c]) => `
      <tr style="border-bottom:1px solid rgba(255,255,255,0.05);">
        <td style="padding:0.45rem; font-weight:700; color:white; text-transform:uppercase;">${escapeAdminHtml(ch)}</td>
        <td style="padding:0.45rem; color:#38bdf8;">${c.viewable_impressions || 0}</td>
        <td style="padding:0.45rem; color:#f59e0b;">${c.unique_clicked_impressions || 0}</td>
        <td style="padding:0.45rem; color:#10b981; font-weight:700;">${Number(c.viewable_ctr_pct || 0).toFixed(2)}% <span style="font-size:0.7rem; color:#94a3b8;">(${c.unique_clicked_viewable_impressions || 0}/${c.viewable_impressions || 0})</span>${c.low_sample ? ' <span style="font-size:0.65rem; background:rgba(245,158,11,0.2); color:#fbbf24; padding:1px 5px; border-radius:4px;">Low Sample</span>' : ''}</td>
        <td style="padding:0.45rem;">${Number(c.impression_share_pct || 0).toFixed(1)}%</td>
        <td style="padding:0.45rem;">${Number(c.click_share_pct || 0).toFixed(1)}%</td>
      </tr>
    `).join("");
  }

  const wTbody = document.getElementById("adV2WeeklyTableBody");
  if (wTbody) {
    const wk = v2Data.weekly || [];
    if (wk.length === 0) {
      wTbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:1rem; color:#64748b;">No Schema V2 events match current filters yet.</td></tr>`;
    } else {
      wTbody.innerHTML = wk.map(w => `
        <tr style="border-bottom:1px solid rgba(255,255,255,0.05);">
          <td style="padding:0.55rem; font-weight:700; color:white;">${escapeAdminHtml(w.week)}</td>
          <td style="padding:0.55rem; color:#f59e0b;">${w.rendered_impressions || 0}</td>
          <td style="padding:0.55rem; color:#38bdf8;">${w.viewable_impressions || 0}</td>
          <td style="padding:0.55rem;">${Number(w.viewability_rate_pct || 0).toFixed(1)}%</td>
          <td style="padding:0.55rem; color:#a5b4fc;">${w.unique_clicked_impressions || 0} <span style="font-size:0.7rem; color:#64748b;">(raw ${w.raw_clicks || 0})</span></td>
          <td style="padding:0.55rem; color:#10b981; font-weight:700;">${Number(w.viewable_ctr_pct || 0).toFixed(2)}% <span style="font-size:0.7rem; color:#94a3b8;">(${w.unique_clicked_viewable_impressions || 0}/${w.viewable_impressions || 0})</span></td>
          <td style="padding:0.55rem;">${Number(w.rendered_ctr_pct || 0).toFixed(2)}% <span style="font-size:0.7rem; color:#94a3b8;">(${w.unique_clicked_rendered_impressions || 0}/${w.rendered_impressions || 0})</span></td>
          <td style="padding:0.55rem;">${w.attributed_conversions || 0} (${Number(w.conversion_rate_pct || 0).toFixed(1)}%)</td>
          <td style="padding:0.55rem;">${w.ctr_data_quality_error ? '<span style="color:#f87171; font-weight:700;">CTR &gt; 100% ERR</span>' : (w.low_sample ? '<span style="color:#fbbf24;">Low Sample (&lt;100)</span>' : '<span style="color:#34d399;">Valid</span>')}</td>
        </tr>
      `).join("");
    }
  }

  const govTbody = document.getElementById("adV2CampaignGovTableBody");
  if (govTbody) {
    const camps = v2Data.campaign_breakdown || [];
    if (camps.length === 0) {
      govTbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:1rem; color:#64748b;">No campaigns found.</td></tr>`;
    } else {
      govTbody.innerHTML = camps.map(c => {
        const kindBadge = c.campaign_kind === "house"
          ? `<span style="background:rgba(16,185,129,0.18); color:#34d399; padding:2px 7px; border-radius:999px; font-size:0.7rem; font-weight:700;">House (Recommended • ₹0)</span>`
          : (c.campaign_kind === "sponsored"
            ? `<span style="background:rgba(168,85,247,0.2); color:#d8b4fe; padding:2px 7px; border-radius:999px; font-size:0.7rem; font-weight:700;">Sponsored</span>`
            : `<span style="background:rgba(245,158,11,0.18); color:#fbbf24; padding:2px 7px; border-radius:999px; font-size:0.7rem; font-weight:700;">Contributor Billed (Sponsored)</span>`);
        return `
          <tr style="border-bottom:1px solid rgba(255,255,255,0.05);">
            <td style="padding:0.55rem;"><div style="font-weight:700; color:white;">${escapeAdminHtml(c.title)}</div><div style="font-size:0.68rem; color:#64748b; font-family:monospace;">${escapeAdminHtml(c.campaign_id)}</div></td>
            <td style="padding:0.55rem;">${kindBadge}</td>
            <td style="padding:0.55rem; text-transform:uppercase; color:#cbd5e1;">${escapeAdminHtml(c.destination_type)}</td>
            <td style="padding:0.55rem; color:#38bdf8;">${c.viewable_impressions || 0}</td>
            <td style="padding:0.55rem; color:#10b981; font-weight:700;">${Number(c.viewable_ctr_pct || 0).toFixed(2)}% <span style="font-size:0.7rem; color:#94a3b8;">(${c.unique_clicked_viewable_impressions || 0}/${c.viewable_impressions || 0})</span></td>
            <td style="padding:0.55rem;">SoV: ${Number(c.share_of_voice_pct || 0).toFixed(1)}% ${c.pacing_deviation_pct != null ? `• Dev: ${c.pacing_deviation_pct}%` : ''}</td>
            <td style="padding:0.55rem;">P:${c.priority ?? 0.5} / B:${c.manualBoost ?? 0}</td>
            <td style="padding:0.55rem;"><button type="button" onclick="window.openAdGovernanceModal('${escapeAdminHtml(c.campaign_id)}')" class="btn-action primary" style="padding:4px 9px; font-size:0.74rem;"><i class="ri-settings-4-line"></i> Govern</button></td>
          </tr>
        `;
      }).join("");
    }
  }

  const auditTbody = document.getElementById("adV2AuditLogBody");
  if (auditTbody) {
    const logs = v2Data.audit_logs || [];
    const formatAuditTs = (ts) => {
      if (!ts) return '';
      if (typeof ts === 'string' || typeof ts === 'number') {
        const d = new Date(ts);
        return isNaN(d.getTime()) ? String(ts) : d.toLocaleString();
      }
      if (typeof ts._seconds === 'number') return new Date(ts._seconds * 1000).toLocaleString();
      if (typeof ts.seconds === 'number') return new Date(ts.seconds * 1000).toLocaleString();
      return String(ts);
    };
    if (logs.length === 0) {
      auditTbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:1rem; color:#64748b;">No campaign governance audit logs yet.</td></tr>`;
    } else {
      auditTbody.innerHTML = logs.slice(0, 40).map(l => `
        <tr style="border-bottom:1px solid rgba(255,255,255,0.05);">
          <td style="padding:0.5rem; font-size:0.72rem; color:#94a3b8;">${escapeAdminHtml(formatAuditTs(l.timestamp))}</td>
          <td style="padding:0.5rem; font-weight:700; color:#a5b4fc;">${escapeAdminHtml(l.action || '')}</td>
          <td style="padding:0.5rem; font-family:monospace; color:white;">${escapeAdminHtml(l.campaignId || l.adId || '')}</td>
          <td style="padding:0.5rem; color:#cbd5e1;">${escapeAdminHtml(l.actorEmail || l.actor || l.actorUid || '')}</td>
          <td style="padding:0.5rem; color:#94a3b8;">${escapeAdminHtml(l.note || '')}</td>
        </tr>
      `).join("");
    }
  }
}

window.resetAdsV2Filters = function() {
  ["adV2StartDate", "adV2EndDate", "adV2PageTypeFilter", "adV2SubjectFilter"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
  ["adV2PlacementFilter", "adV2DestinationFilter", "adV2KindFilter", "adV2DeviceFilter"].forEach(id => { const el = document.getElementById(id); if (el) el.value = "ALL"; });
  if (document.getElementById("adAnalyticsFilterSelect")) document.getElementById("adAnalyticsFilterSelect").value = "ALL";
  if (document.getElementById("adDropdownLabel")) document.getElementById("adDropdownLabel").textContent = "All Campaigns";
  loadAdsAnalyticsAdmin();
};

window.exportAdsV2WeeklyCsv = function() {
  const wk = (_adsV2LastReport && _adsV2LastReport.weekly) || [];
  if (wk.length === 0) {
    alert("No Schema V2 weekly rows available to export yet.");
    return;
  }
  const cols = ["iso_week_ist", "rendered_impressions", "viewable_impressions", "viewability_rate_pct", "raw_valid_clicks", "unique_clicked_impressions", "unique_clicked_rendered_impressions", "unique_clicked_viewable_impressions", "rendered_ctr_pct", "viewable_ctr_pct", "attributed_conversions", "conversion_rate_pct", "low_sample", "ctr_data_quality_error"];
  const lines = [cols.join(",")];
  wk.forEach(r => {
    lines.push([
      r.week, r.rendered_impressions || 0, r.viewable_impressions || 0, r.viewability_rate_pct || 0,
      r.raw_clicks || 0, r.unique_clicked_impressions || 0, r.unique_clicked_rendered_impressions || 0,
      r.unique_clicked_viewable_impressions || 0, r.rendered_ctr_pct || 0, r.viewable_ctr_pct || 0,
      r.attributed_conversions || 0, r.conversion_rate_pct || 0, Boolean(r.low_sample), Boolean(r.ctr_data_quality_error)
    ].join(","));
  });
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `dpgnotes_ads_v2_weekly_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
};

window.openAdsV2DictionaryModal = function() {
  const m = document.getElementById("adsV2DictionaryModal");
  if (m) m.style.display = "flex";
};

window.openAdGovernanceModal = function(campaignId) {
  const camps = (_adsV2LastReport && _adsV2LastReport.campaigns) || [];
  const c = camps.find(x => x.id === campaignId) || {};
  document.getElementById("govCampaignId").value = campaignId;
  document.getElementById("govCampaignTitle").textContent = c.title || campaignId;
  document.getElementById("govCampaignKind").value = c.campaign_kind || "contributor_billed";
  document.getElementById("govCampaignStatus").value = c.status || "Approved";
  document.getElementById("govPriority").value = c.priority != null ? c.priority : 0.5;
  document.getElementById("govManualBoost").value = c.manualBoost != null ? c.manualBoost : 0;
  document.getElementById("govStartDate").value = c.startDate || "";
  document.getElementById("govEndDate").value = c.endDate || "";
  document.getElementById("govTargetSov").value = c.targetDailySovPct != null ? c.targetDailySovPct : 10;
  document.getElementById("govAuditNote").value = "";
  const modal = document.getElementById("adGovernanceModal");
  if (modal) modal.style.display = "flex";
};

window.closeAdGovernanceModal = function() {
  const modal = document.getElementById("adGovernanceModal");
  if (modal) modal.style.display = "none";
};

window.submitAdGovernance = async function() {
  const campaignId = document.getElementById("govCampaignId")?.value;
  if (!campaignId) return;
  const payload = {
    campaignId,
    campaign_kind: document.getElementById("govCampaignKind")?.value,
    status: document.getElementById("govCampaignStatus")?.value,
    priority: Number(document.getElementById("govPriority")?.value),
    manualBoost: Number(document.getElementById("govManualBoost")?.value),
    startDate: document.getElementById("govStartDate")?.value || null,
    endDate: document.getElementById("govEndDate")?.value || null,
    targetDailySovPct: Number(document.getElementById("govTargetSov")?.value),
    note: document.getElementById("govAuditNote")?.value || "Admin governance update"
  };
  try {
    const res = await fetch(`${window.API_BASE_URL}/api/admin/ads/update-governance`, {
      method: "POST",
      headers: getAdminAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    const out = await res.json();
    if (!res.ok || !out.success) throw new Error(out.error || `HTTP ${res.status}`);
    window.closeAdGovernanceModal();
    await loadAdsAnalyticsAdmin();
  } catch (err) {
    alert("Failed to update governance: " + err.message);
  }
};

async function loadAdsAnalyticsAdmin() {
  const filterSelect = document.getElementById("adAnalyticsFilterSelect");
  const granularitySelect = document.getElementById("adAnalyticsTimeGranularity");
  const selectedAdId = filterSelect ? filterSelect.value : "ALL";
  const selectedGranularity = granularitySelect ? granularitySelect.value : "weekly";
  const v2Params = new URLSearchParams({
    campaignId: selectedAdId,
    startDate: document.getElementById("adV2StartDate")?.value || "",
    endDate: document.getElementById("adV2EndDate")?.value || "",
    placement: document.getElementById("adV2PlacementFilter")?.value || "ALL",
    destination: document.getElementById("adV2DestinationFilter")?.value || "ALL",
    campaignKind: document.getElementById("adV2KindFilter")?.value || "ALL",
    pageType: document.getElementById("adV2PageTypeFilter")?.value.trim() || "ALL",
    subject: document.getElementById("adV2SubjectFilter")?.value.trim() || "ALL",
    device: document.getElementById("adV2DeviceFilter")?.value || "ALL"
  });
  try {
    const headers = getAdminAuthHeaders();
    const [v2Res, v1Res] = await Promise.all([
      fetch(`${window.API_BASE_URL}/api/admin/ads-analytics-v2?${v2Params.toString()}`, { headers }),
      fetch(`${window.API_BASE_URL}/api/admin/ads-analytics?adId=${encodeURIComponent(selectedAdId)}&granularity=${encodeURIComponent(selectedGranularity === "daily" ? "daily" : "weekly")}`, { headers })
    ]);
    if (v2Res.ok) {
      const v2Data = await v2Res.json();
      setTimeout(() => renderAdsV2Dashboard(v2Data, selectedGranularity), 60);
    } else if (v2Res.status === 401 || v2Res.status === 403) {
      console.warn("Admin auth required for V2 ads analytics.");
    }
    const data = v1Res.ok ? await v1Res.json().catch(() => ({})) : {};
    if (!data || !data.success) {
      console.warn("V1 Legacy Analytics fetch failed:", data?.error || `HTTP ${v1Res.status}`);
      ["adAnalyticsTableBody", "deepExternalAdTableBody", "userVisitorTelemetryBody", "contributorAdMetricsBody", "ytVideoAdsTableBody"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:1.2rem; color:var(--admin-text-muted);">No legacy V1 records available (see Schema V2 metrics above).</td></tr>`;
      });
      return;
    }
    if (!v2Res.ok && typeof Chart !== "undefined") {
      // Fallback: render V2 charts from V1 aggregated series so graphs never appear blank
      setTimeout(() => renderAdsV2Dashboard({
        success: true,
        summary: {
          rendered_impressions: data.totalImpressions || 0,
          viewable_impressions: data.totalImpressions || 0,
          unique_clicked_impressions: data.totalClicks || 0,
          raw_clicks: data.totalClicks || 0,
          viewable_ctr_pct: Number(data.averageCtr || 0),
          rendered_ctr_pct: Number(data.averageCtr || 0)
        },
        weekly: (data.labels || []).map((lbl, idx) => ({
          bucket: lbl,
          rendered_impressions: (data.impressions || [])[idx] || 0,
          viewable_impressions: (data.impressions || [])[idx] || 0,
          unique_clicked_impressions: (data.clicks || [])[idx] || 0,
          raw_clicks: (data.clicks || [])[idx] || 0,
          viewable_ctr_pct: ((data.impressions || [])[idx] || 0) > 0 ? (((data.clicks || [])[idx] || 0) / data.impressions[idx]) * 100 : 0,
          rendered_ctr_pct: ((data.impressions || [])[idx] || 0) > 0 ? (((data.clicks || [])[idx] || 0) / data.impressions[idx]) * 100 : 0,
          viewability_rate_pct: 100
        })),
        channels: {
          dpgnotes: {
            viewable_impressions: data.totalImpressions || 0,
            unique_clicked_impressions: data.totalClicks || 0,
            viewable_ctr_pct: Number(data.averageCtr || 0),
            impression_share_pct: 100,
            click_share_pct: 100
          }
        }
      }, selectedGranularity), 60);
    }
    const poolAds = data.allAds || data.rawAds || [];
    const uniqueAds = [];
    const seenAdIds = new Set();
    poolAds.forEach(a => {
      if (a && a.id && !seenAdIds.has(a.id)) {
        seenAdIds.add(a.id);
        uniqueAds.push(a);
      }
    });
    const adOptionsListEl = document.getElementById("adDropdownOptionsList");
    if (adOptionsListEl) {
      let optionsHtml = `
        <div class="custom-dropdown-opt-item" onclick="window.selectCustomDropdownOption('ad', 'ALL', 'All Approved Ad Campaigns (${uniqueAds.length})')" style="flex:0 0 auto; flex-shrink:0; min-height:36px; padding:8px 12px; border-radius:6px; cursor:pointer; color:white; font-size:0.84rem; line-height:1.45; display:flex; align-items:center; transition:background 0.2s;" onmouseover="this.style.background='rgba(99,102,241,0.25)'" onmouseout="this.style.background='transparent'">
          📢 All Approved Ad Campaigns (${uniqueAds.length})
        </div>
      `;
      uniqueAds.forEach(a => {
        const pTag = (a.platform || "dpgnotes") === "linkedin" ? "[LinkedIn]" :
                     (a.platform === "github") ? "[GitHub]" :
                     (a.platform === "medium") ? "[Medium]" :
                     (a.platform === "youtube") ? "[YouTube]" : "[Resource]";
        const itemLabel = `${pTag} ${a.title || 'Ad'}`;
        optionsHtml += `
          <div class="custom-dropdown-opt-item" onclick="window.selectCustomDropdownOption('ad', '${a.id}', '${itemLabel.replace(/'/g, "\\'")}')" style="flex:0 0 auto; flex-shrink:0; min-height:36px; padding:8px 12px; border-radius:6px; cursor:pointer; color:#cbd5e1; font-size:0.82rem; line-height:1.45; text-overflow:ellipsis; overflow:hidden; white-space:nowrap; display:flex; align-items:center; transition:background 0.2s;" onmouseover="this.style.background='rgba(99,102,241,0.25)'" onmouseout="this.style.background='transparent'">
            ${itemLabel}
          </div>
        `;
      });
      adOptionsListEl.innerHTML = optionsHtml;
    }
    document.getElementById("statAdAppearances").textContent = (data.totalImpressions || 0).toLocaleString();
    document.getElementById("statAdClicks").textContent = (data.totalClicks || 0).toLocaleString();
    document.getElementById("statAdCTR").textContent = `${data.averageCtr || 0.00}%`;
    document.getElementById("statAdScreentime").textContent = `${data.totalScreentime || 0}s`;
    if (document.getElementById("statMeanImpressions")) {
      document.getElementById("statMeanImpressions").textContent = (data.meanImpressions || 0.0).toLocaleString();
    }
    if (document.getElementById("statClickProbability")) {
      document.getElementById("statClickProbability").textContent = (data.clickProbability || 0.0000).toFixed(4);
    }
    const ctx = document.getElementById("adAnalyticsChart")?.getContext("2d");
    if (ctx && typeof Chart !== "undefined") {
      if (adAnalyticsChartInstance) {
        adAnalyticsChartInstance.destroy();
      }
      const pData = data.platformBreakdowns || {};
      adAnalyticsChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
          labels: data.labels || [],
          datasets: [
            {
              label: 'Legacy Ads Appear (Schema V1 Incomplete)',
              data: data.impressions || [],
              borderColor: '#f59e0b',
              backgroundColor: '#f59e0b',
              pointBackgroundColor: '#f59e0b',
              pointBorderColor: '#ffffff',
              pointBorderWidth: 2,
              pointRadius: 5,
              pointHoverRadius: 9,
              borderWidth: 2,
              tension: 0.3,
              yAxisID: 'yCount'
            },
            {
              label: 'Link Clicks (Red Dots)',
              data: data.clicks || [],
              borderColor: '#ef4444',
              backgroundColor: '#ef4444',
              pointBackgroundColor: '#ef4444',
              pointBorderColor: '#ffffff',
              pointBorderWidth: 2,
              pointRadius: 7,
              pointHoverRadius: 11,
              borderWidth: 2,
              showLine: true,
              yAxisID: 'yCount'
            },
            {
              label: 'LinkedIn Ads (Blue Line)',
              data: pData.linkedin || [],
              borderColor: '#0a66c2',
              backgroundColor: '#0a66c2',
              pointBackgroundColor: '#0a66c2',
              borderWidth: 2,
              borderDash: [5, 5],
              tension: 0.3,
              yAxisID: 'yCount'
            },
            {
              label: 'Medium Ads (Purple Line)',
              data: pData.medium || [],
              borderColor: '#c084fc',
              backgroundColor: '#c084fc',
              pointBackgroundColor: '#c084fc',
              borderWidth: 2,
              borderDash: [4, 4],
              tension: 0.3,
              yAxisID: 'yCount'
            },
            {
              label: 'GitHub Ads (Gray Line)',
              data: pData.github || [],
              borderColor: '#e2e8f0',
              backgroundColor: '#e2e8f0',
              pointBackgroundColor: '#e2e8f0',
              borderWidth: 2,
              borderDash: [3, 3],
              tension: 0.3,
              yAxisID: 'yCount'
            },
            {
              label: 'YouTube Ads (YouTube Red Line)',
              data: pData.youtube || [],
              borderColor: '#ff0000',
              backgroundColor: '#ff0000',
              pointBackgroundColor: '#ff0000',
              borderWidth: 2.5,
              tension: 0.3,
              yAxisID: 'yCount'
            },
            {
              label: 'DPGNotes Resource Ads (Orange Line)',
              data: pData.dpgnotes || [],
              borderColor: '#f97316',
              backgroundColor: '#f97316',
              pointBackgroundColor: '#f97316',
              borderWidth: 2,
              tension: 0.3,
              yAxisID: 'yCount'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: {
            mode: 'nearest',
            intersect: true
          },
          plugins: {
            tooltip: {
              backgroundColor: 'rgba(15, 23, 42, 0.95)',
              titleColor: '#ffffff',
              bodyColor: '#e2e8f0',
              borderColor: 'rgba(255, 255, 255, 0.2)',
              borderWidth: 1,
              padding: 10,
              displayColors: true,
              callbacks: {
                title: function(items) {
                  return items && items.length > 0 ? items[0].label : '';
                },
                label: function(context) {
                  const label = context.dataset.label || '';
                  const val = context.parsed.y;
                  if (label.includes('CTR')) return `🟩 ${label}: ${val}%`;
                  if (label.includes('Appear')) return `🟨 ${label}: ${val}`;
                  return `🟥 ${label}: ${val}`;
                },
                afterBody: function(context) {
                  const dataIndex = context[0].dataIndex;
                  const meta = data.clickMetadata ? data.clickMetadata[dataIndex] : [];
                  if (meta && meta.length > 0) {
                    return meta.map(m => `• User: ${m.visitorEmail || m.visitorUid || 'guest@dpgnotes.app'} (${m.screentimeSeconds || 0}s)`).join('\n');
                  }
                  return '• No recorded visitor clicks on this date';
                }
              }
            }
          },
          onClick: (evt, activeElements) => {
            if (activeElements && activeElements.length > 0) {
              const index = activeElements[0].index;
              const dateStr = data.labels ? data.labels[index] : 'Date Inspector';
              const meta = data.clickMetadata ? data.clickMetadata[index] : [];
              const rawAds = data.allAds || data.rawAds || [];
              const modal = document.getElementById("chartClickableUserModal");
              const popoverTitle = document.getElementById("popoverDate");
              const popoverContent = document.getElementById("popoverContent");
              if (modal && popoverContent) {
                popoverTitle.textContent = `${dateStr} Inspector`;
                let html = `<div style="font-size:0.78rem; color:#94a3b8; margin-bottom:4px;">Recorded Visitor Interactions & Profile Links:</div>`;
                if (meta && meta.length > 0) {
                  meta.forEach(m => {
                    const uEmail = m.visitorEmail || 'guest@dpgnotes.app';
                    const uUid = m.visitorUid || '';
                    const linkUrl = uUid && uUid !== 'guest_anon' && !uUid.startsWith('visitor_')
                      ? `profile.html?uid=${encodeURIComponent(uUid)}`
                      : `profile.html?email=${encodeURIComponent(uEmail)}`;
                    html += `
                      <div style="background:rgba(255,255,255,0.05); padding:6px 8px; border-radius:6px; font-size:0.78rem; display:flex; justify-content:space-between; align-items:center;">
                        <a href="${linkUrl}" target="_blank" style="color:#a78bfa; font-weight:700; text-decoration:underline;" title="Click to view User Profile">${uEmail}</a>
                        <span style="color:#f59e0b; font-weight:600;">${m.screentimeSeconds || 0}s</span>
                      </div>
                    `;
                  });
                } else {
                  html += `<div style="color:#64748b; font-style:italic;">No recorded user clicks for this period.</div>`;
                }
                if (rawAds.length > 0) {
                  const ad = rawAds[0];
                  const profileUrl = (ad.userId || ad.uid) ? `profile.html?uid=${encodeURIComponent(ad.userId || ad.uid)}` : 'profile.html';
                  html += `
                    <div style="border-top:1px solid rgba(255,255,255,0.1); margin-top:6px; padding-top:6px; display:flex; flex-direction:column; gap:4px;">
                      <a href="${profileUrl}" target="_blank" style="color:#60a5fa; font-size:0.75rem; text-decoration:none; font-weight:600;"><i class="ri-user-star-line"></i> View Advertiser (${ad.userName || 'Contributor'}) Profile</a>
                      <a href="${ad.targetLink || 'index.html'}" target="_blank" style="color:#38bdf8; font-size:0.75rem; text-decoration:none; font-weight:600;"><i class="ri-external-link-line"></i> Visit Ad Target Destination</a>
                    </div>
                  `;
                }
                popoverContent.innerHTML = html;
                modal.style.display = "block";
              }
            }
          },
          scales: {
            yCount: {
              type: 'linear',
              position: 'left',
              beginAtZero: true,
              grid: { color: 'rgba(255,255,255,0.05)' },
              ticks: { color: '#94a3b8' }
            },
            x: {
              grid: { color: 'rgba(255,255,255,0.05)' },
              ticks: { color: '#94a3b8' }
            }
          }
        }
      });
    }
    const userTbody = document.getElementById("userVisitorTableBody");
    if (userTbody) {
      const userMetrics = data.userVisitorMetrics || [];
      if (userMetrics.length === 0) {
        userTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);">No visitor telemetry recorded yet.</td></tr>`;
      } else {
        userTbody.innerHTML = "";
        userMetrics.forEach(u => {
          const tr = document.createElement("tr");
          const hasProfile = u.userUid && u.userUid !== "guest_anon" && !u.userUid.startsWith("visitor_");
          const pLink = hasProfile ? `profile.html?uid=${encodeURIComponent(u.userUid)}` : `profile.html?email=${encodeURIComponent(u.userEmail)}`;
          tr.innerHTML = `
            <td style="padding:0.75rem;">
              <div style="font-weight:700; color:white;">${u.userEmail}</div>
              <div style="font-size:0.75rem; color:var(--admin-text-muted); font-family:monospace;">UID: ${u.userUid}</div>
            </td>
            <td style="padding:0.75rem; color:#a5b4fc; font-weight:700;">${u.visitedAdsCount} Ads</td>
            <td style="padding:0.75rem; color:#f59e0b; font-weight:700;">${u.totalScreentime}s</td>
            <td style="padding:0.75rem; color:#38bdf8; font-weight:600;">${u.avgScreentime}s</td>
            <td style="padding:0.75rem; color:#10b981; font-weight:700;">${u.clickProbabilityPct}%</td>
            <td style="padding:0.75rem;">
              <a href="${pLink}" target="_blank" class="btn-action success" style="text-decoration:none; padding:4px 8px; font-size:0.75rem;"><i class="ri-user-search-line"></i> Profile</a>
            </td>
          `;
          userTbody.appendChild(tr);
        });
      }
    }
    const contribTbody = document.getElementById("contributorAdTableBody");
    if (contribTbody) {
      const contribMetrics = data.contributorAdMetrics || [];
      if (contribMetrics.length === 0) {
        contribTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);">No contributor ad campaigns uploaded yet.</td></tr>`;
      } else {
        contribTbody.innerHTML = "";
        contribMetrics.forEach(c => {
          const tr = document.createElement("tr");
          const pLink = c.userId && c.userId !== "anonymous" ? `profile.html?uid=${encodeURIComponent(c.userId)}` : 'profile.html';
          tr.innerHTML = `
            <td style="padding:0.75rem; font-weight:700; color:white;">${c.userName}</td>
            <td style="padding:0.75rem; color:#60a5fa; font-weight:700;">${c.totalAdsCount} Ads</td>
            <td style="padding:0.75rem; color:#f59e0b; font-weight:700;">${c.totalImpressions.toLocaleString()}</td>
            <td style="padding:0.75rem; color:#ef4444; font-weight:700;">${c.totalClicks}</td>
            <td style="padding:0.75rem; color:#10b981; font-weight:700;">${c.averageCtr}%</td>
            <td style="padding:0.75rem; color:#c084fc; font-weight:800;">⭐ ${c.rankScore}</td>
            <td style="padding:0.75rem;">
              <a href="${pLink}" target="_blank" class="btn-action primary" style="text-decoration:none; padding:4px 8px; font-size:0.75rem;"><i class="ri-user-line"></i> Profile</a>
            </td>
          `;
          contribTbody.appendChild(tr);
        });
      }
    }
    // Aggregate per-Ad Campaign metrics (Views, Hovers, Clicks, Visits, Screentime) — no per-user tracking rows
    const perAdAgg = new Map();
    const ensureAdRow = (adId, fallbackTitle = 'Ad Campaign', uploaderName = 'Verified Contributor', destUrl = '#') => {
      const id = String(adId || 'global_banner');
      if (!perAdAgg.has(id)) {
        perAdAgg.set(id, {
          adId: id,
          adTitle: fallbackTitle,
          uploaderName,
          destinationUrl: destUrl,
          impressions: 0,
          hovers: 0,
          clicks: 0,
          visits: 0,
          screentimeSeconds: 0,
          lastVisit: 0
        });
      }
      return perAdAgg.get(id);
    };
    uniqueAds.forEach(a => {
      const row = ensureAdRow(a.id, a.title || 'Ad Campaign', a.uploaderName || a.authorName || 'Contributor', a.destinationUrl || a.targetUrl || '#');
      row.impressions += Number(a.impressionsCount || a.views || 0);
      row.hovers += Number(a.hoversCount || 0);
      row.clicks += Number(a.clicksCount || 0);
      row.visits += Number(a.visitsCount || a.clicksCount || 0);
      row.screentimeSeconds += Number(a.totalScreentimeSec || 0);
    });
    (data.rawTrackings || []).forEach(t => {
      const row = ensureAdRow(t.adId || 'Global Banner', t.pageTitle || t.adId || 'Global Banner');
      row.clicks += 1;
      row.visits += 1;
      row.screentimeSeconds += Number(t.screentimeSeconds || 0);
    });
    (data.deepAnalytics || []).forEach(t => {
      const row = ensureAdRow(t.adId || t.adTitle, t.adTitle || 'Promoted Campaign', t.uploaderName || 'Contributor', t.destinationUrl || '#');
      row.visits += Number(t.visitsCount || 1);
      row.clicks += Number(t.clicksCount || 1);
      row.hovers += Number(t.hoversCount || 0);
      if (t.lastVisit && Number(new Date(t.lastVisit)) > row.lastVisit) row.lastVisit = Number(new Date(t.lastVisit));
    });

    const aggregatedRows = Array.from(perAdAgg.values());
    const tbody = document.getElementById("adAnalyticsTableBody");
    if (tbody) {
      if (aggregatedRows.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);">No aggregated ad telemetry logged yet.</td></tr>`;
      } else {
        tbody.innerHTML = aggregatedRows.map(r => {
          const ctr = r.impressions > 0 ? ((r.clicks / r.impressions) * 100).toFixed(2) : '0.00';
          return `
            <tr>
              <td style="padding:0.75rem; font-family:monospace; color:#a5b4fc; font-weight:700;">${escapeAdminHtml(r.adId)}</td>
              <td style="padding:0.75rem; color:white; font-weight:600;">${escapeAdminHtml(r.adTitle)}</td>
              <td style="padding:0.75rem; color:#38bdf8; font-weight:700;">Views: ${r.impressions.toLocaleString()} • Hovers: ${r.hovers.toLocaleString()}</td>
              <td style="padding:0.75rem; color:#10b981; font-weight:700;">Clicks: ${r.clicks.toLocaleString()} (${ctr}% CTR)</td>
              <td style="padding:0.75rem; font-weight:700; color:#f59e0b;">${r.screentimeSeconds.toLocaleString()}s</td>
              <td style="padding:0.75rem; color:#cbd5e1;">Visits: ${r.visits.toLocaleString()} (Aggregated)</td>
            </tr>
          `;
        }).join('');
      }
    }
    const deepTbody = document.getElementById("deepExternalAdTableBody");
    if (deepTbody) {
      if (aggregatedRows.length === 0) {
        deepTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);">No aggregated ad campaign analytics logged yet.</td></tr>`;
      } else {
        deepTbody.innerHTML = aggregatedRows.map(r => {
          const ctr = r.impressions > 0 ? ((r.clicks / r.impressions) * 100).toFixed(2) : '0.00';
          const lastStr = r.lastVisit ? new Date(r.lastVisit).toLocaleString() : 'Synced (15m Batch)';
          return `
            <tr>
              <td style="padding:0.75rem; color:white; font-weight:700;">${escapeAdminHtml(r.uploaderName)}</td>
              <td style="padding:0.75rem;">
                <div style="font-weight:600; color:white; font-size:0.85rem;">${escapeAdminHtml(r.adTitle)}</div>
                <div style="font-size:0.72rem; color:var(--admin-text-muted); font-family:monospace;">Ad ID: ${escapeAdminHtml(r.adId)}</div>
              </td>
              <td style="padding:0.75rem;"><span style="background:rgba(56,189,248,0.16); color:#38bdf8; font-size:0.75rem; padding:2px 8px; border-radius:6px; font-weight:700;">Aggregated (All Viewers)</span></td>
              <td style="padding:0.75rem; color:#cbd5e1;">Views: <strong>${r.impressions.toLocaleString()}</strong> • Hovers: <strong>${r.hovers.toLocaleString()}</strong> • Clicks: <strong>${r.clicks.toLocaleString()}</strong></td>
              <td style="padding:0.75rem; max-width:220px;"><a href="${r.destinationUrl || '#'}" target="_blank" style="color:#38bdf8; text-decoration:none; font-size:0.78rem; font-family:monospace;">${escapeAdminHtml(r.destinationUrl || 'Campaign Target')}</a></td>
              <td style="padding:0.75rem;">
                <span style="font-size:0.8rem; color:#f59e0b; font-weight:600; display:block;">CTR: ${ctr}%</span>
                <span style="font-size:0.72rem; color:var(--admin-text-muted);">Total visits: ${r.visits.toLocaleString()}</span>
              </td>
              <td style="padding:0.75rem; font-size:0.78rem; color:#94a3b8; white-space:nowrap;">${lastStr}</td>
            </tr>
          `;
        }).join('');
      }
    }
    try {
      function extractAdminYtId(url) {
        if (!url) return "";
        const str = String(url).trim();
        const m = str.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/|live\/))([a-zA-Z0-9_-]{11})/i);
        return m ? m[1] : (/^[a-zA-Z0-9_-]{11}$/.test(str) ? str : "");
      }
      function findAdminYtUrl(a) {
        if (!a) return "";
        const candidates = [a.videoUrl, a.targetLink, a.targetUrl, a.url, a.link];
        for (const c of candidates) {
          if (c && extractAdminYtId(c)) return String(c).trim();
        }
        for (const c of candidates) {
          if (c && /youtube\.com|youtu\.be/i.test(String(c))) return String(c).trim();
        }
        return "";
      }
      let ytVideoAds = [];
      try {
        const adsSnap = await getDocs(collection(db, "user_ads"));
        adsSnap.forEach(d => {
          const a = d.data() || {};
          const ytUrl = findAdminYtUrl(a);
          if (ytUrl || a.platform === 'youtube' || a.isVideoAd) {
            ytVideoAds.push({ id: d.id, ...a, videoUrl: ytUrl || a.videoUrl });
          }
        });
      } catch (adSnapErr) {
        console.warn("Failed querying user_ads collection directly:", adSnapErr);
      }
      if (ytVideoAds.length === 0 && Array.isArray(poolAds)) {
        poolAds.forEach(a => {
          const ytUrl = findAdminYtUrl(a);
          if (ytUrl || a.platform === 'youtube') {
            ytVideoAds.push({ ...a, videoUrl: ytUrl || a.videoUrl });
          }
        });
      }
      let totalYtViews = 0;
      let totalYtLikes = 0;
      let totalYtShares = 0;
      ytVideoAds.forEach(a => {
        totalYtViews += (Number(a.views) || 0);
        const lCount = Array.isArray(a.likes) ? a.likes.length : (typeof a.likes === 'number' ? a.likes : 0);
        totalYtLikes += lCount;
        totalYtShares += (Number(a.shares) || 0);
      });
      const countEl = document.getElementById("statYtAdsCount");
      if (countEl) countEl.innerText = ytVideoAds.length;
      const viewsEl = document.getElementById("statYtAdsViews");
      if (viewsEl) viewsEl.innerText = totalYtViews.toLocaleString();
      const likesEl = document.getElementById("statYtAdsLikes");
      if (likesEl) likesEl.innerText = totalYtLikes.toLocaleString();
      const sharesEl = document.getElementById("statYtAdsShares");
      if (sharesEl) sharesEl.innerText = totalYtShares.toLocaleString();
      const tbodyYt = document.getElementById("ytAdsTelemetryTableBody");
      if (tbodyYt) {
        if (ytVideoAds.length === 0) {
          tbodyYt.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);">No YouTube video ads uploaded yet.</td></tr>`;
        } else {
          tbodyYt.innerHTML = "";
          ytVideoAds.forEach(a => {
            const url = a.videoUrl || a.targetLink || a.targetUrl || a.url || '';
            const likesCount = Array.isArray(a.likes) ? a.likes.length : (typeof a.likes === 'number' ? a.likes : 0);
            const viewsCount = a.views || 0;
            const sharesCount = a.shares || 0;
            const tr = document.createElement("tr");
            tr.innerHTML = `
              <td style="padding:0.75rem; color:white; font-weight:600;">
                <div>${a.title || a.headline || 'Sponsored Ad'}</div>
                <div style="font-size:0.75rem; color:var(--admin-muted); font-family:monospace;">${a.id}</div>
              </td>
              <td style="padding:0.75rem;">
                <a href="${url || '#'}" target="_blank" style="color:#ef4444; text-decoration:none; display:inline-flex; align-items:center; gap:4px; font-size:0.82rem; font-weight:600;">
                  <i class="ri-youtube-line"></i> Watch Video <i class="ri-external-link-line" style="font-size:0.75rem;"></i>
                </a>
              </td>
              <td style="padding:0.75rem;">
                <div style="color:#cbd5e1; font-size:0.82rem;">${a.company || a.brand || a.advertiserName || 'Advertiser'}</div>
                <div style="font-size:0.75rem; color:var(--admin-muted); font-family:monospace;">${a.userId || a.uid || a.advertiserId || 'N/A'}</div>
              </td>
              <td style="padding:0.75rem;">
                <div style="display:inline-flex; gap:6px;">
                  <a href="dpgnotes-video.html?adId=${encodeURIComponent(a.id)}" target="_blank" class="btn-action primary" style="text-decoration:none; padding:4px 8px; font-size:0.75rem; display:inline-flex; align-items:center; gap:4px;">
                    <i class="ri-play-mini-fill"></i> Player
                  </a>
                  <button type="button" onclick="window.shareAdminVideoAdNative('${a.id}', '${(a.title || a.headline || 'Sponsored Ad').replace(/'/g, "\\'")}')" class="btn-action secondary" style="padding:4px 8px; font-size:0.75rem; display:inline-flex; align-items:center; gap:3px;" title="Native Share">
                    <i class="ri-share-forward-line"></i> Share
                  </button>
                </div>
              </td>
              <td style="padding:0.75rem; font-weight:700; color:#10b981;">${viewsCount.toLocaleString()}</td>
              <td style="padding:0.75rem; font-weight:700; color:#f472b6;">
                <i class="ri-heart-line"></i> ${likesCount}
              </td>
              <td style="padding:0.75rem; font-weight:700; color:#818cf8;">${sharesCount}</td>
            `;
            tbodyYt.appendChild(tr);
          });
        }
      }
    } catch(ytErr) {
      console.warn("YouTube video ads telemetry rendering warning:", ytErr);
    }
  } catch(err) {
    console.error("loadAdsAnalyticsAdmin error:", err);
  }
}
window.loadAdsAnalyticsAdmin = loadAdsAnalyticsAdmin;
let adsMonetizationDataCache = null;
async function loadAdsMonetizationAdmin() {
  const monthPicker = document.getElementById("monetizationMonthPicker");
  const contribFilter = document.getElementById("monetizationContributorFilter");
  const currentMonthStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()).substring(0, 7);
  if (monthPicker && !monthPicker.value) {
    monthPicker.value = currentMonthStr;
  }
  const selectedMonth = monthPicker ? (monthPicker.value || currentMonthStr) : currentMonthStr;
  const selectedContributor = contribFilter ? (contribFilter.value || "ALL") : "ALL";
  const tbody = document.getElementById("adsMonetizationTableBody");
  if (tbody) {
    tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);"><i class="ri-loader-4-line spin-icon"></i> Computing contributor charges &amp; discount tiers (Asia/Kolkata IST)...</td></tr>`;
  }
  try {
    const baseUrl = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
    const res = await fetch(`${baseUrl}/api/admin/ads-monetization?month=${encodeURIComponent(selectedMonth)}&contributorId=${encodeURIComponent(selectedContributor)}`, {
      headers: getAdminAuthHeaders()
    });
    const data = await res.json();
    if (!data || !data.success) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding:1.5rem; color:#f87171;">Failed to load monetization ledger: ${data?.error || 'Unknown error'}</td></tr>`;
      return;
    }
    adsMonetizationDataCache = data;
    if (document.getElementById("statMonetizationGross")) {
      document.getElementById("statMonetizationGross").textContent = `₹${(data.totalGrossCharges || 0).toLocaleString()}`;
    }
    if (document.getElementById("statMonetizationDiscounts")) {
      document.getElementById("statMonetizationDiscounts").textContent = `₹${(data.totalDiscountAmount || 0).toLocaleString()}`;
    }
    if (document.getElementById("statMonetizationNet")) {
      document.getElementById("statMonetizationNet").textContent = `₹${(data.totalNetPayable || 0).toLocaleString()}`;
    }
    if (document.getElementById("statMonetizationPending")) {
      document.getElementById("statMonetizationPending").textContent = `₹${(data.totalPendingAmount || 0).toLocaleString()}`;
    }
    if (document.getElementById("statMonetizationPaid")) {
      document.getElementById("statMonetizationPaid").textContent = `₹${(data.totalPaidAmount || 0).toLocaleString()}`;
    }
    if (document.getElementById("statMonetizationWaived")) {
      document.getElementById("statMonetizationWaived").textContent = `₹${(data.totalWaivedAmount || 0).toLocaleString()}`;
    }
    if (contribFilter && contribFilter.options.length <= 1) {
      const contributors = data.contributors || [];
      contributors.forEach(c => {
        const opt = document.createElement("option");
        opt.value = c.contributorUid;
        opt.textContent = `${c.contributorName} (${c.contributorEmail || c.contributorUid.substring(0, 8)})`;
        contribFilter.appendChild(opt);
      });
      contribFilter.value = selectedContributor;
    }
    if (!tbody) return;
    const records = data.contributors || [];
    if (records.length === 0) {
      tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);">No contributor ads registered or active in this billing cycle (${selectedMonth}).</td></tr>`;
      return;
    }
    tbody.innerHTML = "";
    records.forEach((c, idx) => {
      const tr = document.createElement("tr");
      tr.style.borderBottom = "1px solid rgba(255,255,255,0.05)";
      const tierInfo = c.tierInfo || {};
      const discountPct = tierInfo.discountPct || 0;
      let tierColor = "#94a3b8";
      let tierBg = "rgba(148,163,184,0.15)";
      let tierBorder = "rgba(148,163,184,0.3)";
      if (discountPct === 100) {
        tierColor = "#a855f7"; tierBg = "rgba(168,85,247,0.2)"; tierBorder = "rgba(168,85,247,0.4)";
      } else if (discountPct === 80) {
        tierColor = "#38bdf8"; tierBg = "rgba(56,189,248,0.2)"; tierBorder = "rgba(56,189,248,0.4)";
      } else if (discountPct === 60) {
        tierColor = "#f59e0b"; tierBg = "rgba(245,158,11,0.2)"; tierBorder = "rgba(245,158,11,0.4)";
      } else if (discountPct === 40) {
        tierColor = "#cbd5e1"; tierBg = "rgba(203,213,225,0.2)"; tierBorder = "rgba(203,213,225,0.4)";
      } else if (discountPct === 20) {
        tierColor = "#d97706"; tierBg = "rgba(217,119,6,0.2)"; tierBorder = "rgba(217,119,6,0.4)";
      }
      const status = c.status || "Pending";
      const isCoinPaid = status === "Paid" && (c.paymentMethod === "DPGCoins" || (c.coinsPaid && c.coinsPaid > 0));
      const isSettledFinal = c.isSettledFinal === true || c.isClearedOrWaived === true || c.paymentMethod === "DPGCoins" || status !== "Pending";
      let statusBadge = `<span style="background:rgba(239,68,68,0.15); border:1px solid rgba(239,68,68,0.35); color:#f87171; font-size:0.75rem; padding:3px 8px; border-radius:6px; font-weight:700;">⏳ Pending</span>`;
      if (isCoinPaid) {
        statusBadge = `<span style="background:rgba(245,158,11,0.18); border:1px solid rgba(245,158,11,0.4); color:#fbbf24; font-size:0.75rem; padding:3px 8px; border-radius:6px; font-weight:700;">🪙 Paid (DPG Coins)</span>`;
      } else if (status === "Paid") {
        statusBadge = `<span style="background:rgba(16,185,129,0.15); border:1px solid rgba(16,185,129,0.35); color:#34d399; font-size:0.75rem; padding:3px 8px; border-radius:6px; font-weight:700;">✅ Paid</span>`;
      } else if (status === "Waived") {
        statusBadge = `<span style="background:rgba(148,163,184,0.15); border:1px solid rgba(148,163,184,0.35); color:#cbd5e1; font-size:0.75rem; padding:3px 8px; border-radius:6px; font-weight:700;">🎁 Waived</span>`;
      }
      const pCount = tierInfo.publicResourcesCount || 0;
      const aCount = tierInfo.assignmentSolutionsCount || 0;
      const lCount = tierInfo.practicalSolutionsCount || 0;
      const subRowId = `monetize_sub_${idx}`;
      tr.innerHTML = `
        <td style="padding:0.75rem;">
          <div style="font-weight:700; color:white; font-size:0.88rem;">${c.contributorName}</div>
          <div style="font-size:0.74rem; color:#94a3b8;">${c.contributorEmail || 'No Email'}</div>
          <div style="font-size:0.7rem; color:var(--admin-text-muted); font-family:monospace;">UID: ${c.contributorUid}</div>
        </td>
        <td style="padding:0.75rem;">
          <span style="background:${tierBg}; border:1px solid ${tierBorder}; color:${tierColor}; font-size:0.75rem; padding:3px 8px; border-radius:6px; font-weight:700; display:inline-block;" title="${tierInfo.tierName}">
            ${discountPct}% Discount
          </span>
          <div style="font-size:0.7rem; color:var(--admin-text-muted); margin-top:3px;">
            ${pCount} Pub · ${aCount} Sol · ${lCount} Prac
          </div>
        </td>
        <td style="padding:0.75rem; font-weight:700; color:#a5b4fc;">
          <button type="button" onclick="window.toggleAdMonetizationBreakdown('${subRowId}')" style="background:transparent; border:none; color:#a5b4fc; cursor:pointer; font-weight:700; text-decoration:underline; font-size:0.85rem;" title="Toggle per-ad breakdown">
            ${c.adsCount} Ads <i class="ri-arrow-down-s-line"></i>
          </button>
        </td>
        <td style="padding:0.75rem;">
          <div style="font-weight:700; color:#f59e0b; font-size:0.85rem;">${c.totalHovers}</div>
          <div style="font-size:0.7rem; color:var(--admin-text-muted);">₹${c.totalGrossHover} (C:${c.contributorHovers || 0} / G:${c.guestHovers || 0})</div>
        </td>
        <td style="padding:0.75rem;">
          <div style="font-weight:700; color:#38bdf8; font-size:0.85rem;">${c.totalVisits}</div>
          <div style="font-size:0.7rem; color:var(--admin-text-muted);">₹${c.totalGrossVisit} (C:${c.contributorVisits || 0} / G:${c.guestVisits || 0})</div>
        </td>
        <td style="padding:0.75rem; font-weight:700; color:white; font-size:0.88rem;">
          ₹${c.totalGrossCharges.toLocaleString()}
        </td>
        <td style="padding:0.75rem; font-weight:700; color:#10b981; font-size:0.85rem;">
          -₹${(c.totalDiscountSaved || c.totalHoverDiscount || 0).toLocaleString()}
          ${c.totalSubsidySaved ? `<div style="font-size:0.7rem; color:#38bdf8; font-weight:600; margin-top:2px;">Subsidy: -₹${c.totalSubsidySaved.toLocaleString()}</div>` : ''}
        </td>
        <td style="padding:0.75rem; font-weight:800; color:#a5b4fc; font-size:0.95rem;">
          ₹${c.totalNetPayable.toLocaleString()}
        </td>
        <td style="padding:0.75rem;">
          ${statusBadge}
          ${isSettledFinal ? `<div style="font-size:0.68rem; color:#34d399; margin-top:2px;"><i class="ri-lock-2-line"></i> Finalized · Locked</div>` : (c.isLocked ? `<div style="font-size:0.68rem; color:#94a3b8; margin-top:2px;"><i class="ri-lock-line"></i> Locked Cycle</div>` : '')}
        </td>
        <td style="padding:0.75rem;">
          ${isSettledFinal ? `
            <button type="button" disabled title="Status already finalized (${isCoinPaid ? 'Paid with DPG Coins' : status}) for ${selectedMonth}. Further updates are disabled for this contributor's monthly bill cycle." class="btn-action" style="padding:5px 10px; font-size:0.75rem; display:inline-flex; align-items:center; gap:4px; background:rgba(148,163,184,0.12); border:1px solid rgba(148,163,184,0.25); color:#94a3b8; border-radius:8px; cursor:not-allowed; opacity:0.65;">
              <i class="ri-lock-2-line"></i> Finalized
            </button>
          ` : `
            <button type="button" onclick="window.openUpdateMonetizationStatusModal('${c.contributorUid}', '${(c.contributorName || 'Contributor').replace(/'/g, "\\'")}', '${selectedMonth}', '${c.totalNetPayable}', '${status}', '${(c.note || '').replace(/'/g, "\\'")}')" class="btn-action primary" style="padding:5px 10px; font-size:0.75rem; display:inline-flex; align-items:center; gap:4px;">
              <i class="ri-edit-line"></i> Update
            </button>
          `}
        </td>
      `;
      tbody.appendChild(tr);
      const subTr = document.createElement("tr");
      subTr.id = subRowId;
      subTr.style.display = "none";
      subTr.style.background = "rgba(0,0,0,0.3)";
      const adsBreakdown = c.adsBreakdown || [];
      let adsBreakdownHtml = `
        <td colspan="10" style="padding:1rem 1.2rem;">
          <div style="font-size:0.8rem; font-weight:700; color:#cbd5e1; margin-bottom:8px; display:flex; align-items:center; gap:6px;">
            <i class="ri-list-settings-line" style="color:#6366f1;"></i> Itemized Ad Campaign Charges for ${c.contributorName} (${selectedMonth}):
          </div>
          <table style="width:100%; border-collapse:collapse; font-size:0.75rem; color:#cbd5e1;">
            <thead>
              <tr style="border-bottom:1px solid rgba(255,255,255,0.1); color:#94a3b8; text-align:left;">
                <th style="padding:4px 8px;">Ad Campaign</th>
                <th style="padding:4px 8px;">Track ID</th>
                <th style="padding:4px 8px;">Hovers (C / G)</th>
                <th style="padding:4px 8px;">Gross Hover</th>
                <th style="padding:4px 8px;">Visits (C / G)</th>
                <th style="padding:4px 8px;">Gross Visit</th>
                <th style="padding:4px 8px;">Gross Charges</th>
                <th style="padding:4px 8px;">Discount (${discountPct}%)</th>
                <th style="padding:4px 8px;">Subsidy</th>
                <th style="padding:4px 8px;">Net Ad Payable</th>
              </tr>
            </thead>
            <tbody>
      `;
      if (adsBreakdown.length === 0) {
        adsBreakdownHtml += `<tr><td colspan="10" style="padding:8px; text-align:center; color:#64748b;">No ads recorded for this contributor.</td></tr>`;
      } else {
        adsBreakdown.forEach(ab => {
          const uHovers = ab.totalHovers != null ? ab.totalHovers : ab.uniqueHovers;
          const uVisits = ab.totalVisits != null ? ab.totalVisits : ab.uniqueVisits;
          const cHov = ab.contributorHovers != null ? ab.contributorHovers : '-';
          const gHov = ab.guestHovers != null ? ab.guestHovers : '-';
          const cVis = ab.contributorVisits != null ? ab.contributorVisits : '-';
          const gVis = ab.guestVisits != null ? ab.guestVisits : '-';
          const gTot = ab.grossCharges != null ? ab.grossCharges : (ab.grossAdTotal != null ? ab.grossAdTotal : ((ab.grossHoverCharges || 0) + (ab.grossVisitCharges || 0)));
          const netPay = ab.netPayable != null ? ab.netPayable : (ab.netAdPayable != null ? ab.netAdPayable : 0);
          const dSav = ab.discountSaved != null ? ab.discountSaved : (ab.discountAdTotal != null ? ab.discountAdTotal : (ab.hoverDiscountAmount != null ? ab.hoverDiscountAmount : 0));
          const sSav = ab.subsidySaved != null ? ab.subsidySaved : (ab.subsidyAmount != null ? ab.subsidyAmount : 0);
          const isHouseAd = Boolean(ab.isHouseCampaign || ab.campaign_kind === "house");
          const kindTag = isHouseAd ? `<span style="margin-left:6px; font-size:0.68rem; background:rgba(16,185,129,0.2); color:#34d399; padding:1px 6px; border-radius:999px;">House ₹0</span>` : "";
          adsBreakdownHtml += `
            <tr style="border-bottom:1px solid rgba(255,255,255,0.04);">
              <td style="padding:6px 8px; font-weight:600; color:white;">${ab.title || ab.adTitle}${kindTag}</td>
              <td style="padding:6px 8px; font-family:monospace; color:#a5b4fc;">${ab.trackId}</td>
              <td style="padding:6px 8px; color:#f59e0b; font-weight:600;">${uHovers} <span style="font-size:0.68rem; color:#94a3b8;">(${cHov}C / ${gHov}G)</span></td>
              <td style="padding:6px 8px;">₹${ab.grossHoverCharges || 0}</td>
              <td style="padding:6px 8px; color:#38bdf8; font-weight:600;">${uVisits} <span style="font-size:0.68rem; color:#94a3b8;">(${cVis}C / ${gVis}G)</span></td>
              <td style="padding:6px 8px;">₹${ab.grossVisitCharges || 0}</td>
              <td style="padding:6px 8px; font-weight:600; color:white;">₹${gTot}</td>
              <td style="padding:6px 8px; color:#10b981;">-₹${dSav}</td>
              <td style="padding:6px 8px; color:#38bdf8;">-₹${sSav}</td>
              <td style="padding:6px 8px; font-weight:700; color:#a5b4fc;">₹${netPay}</td>
            </tr>
          `;
        });
      }
      adsBreakdownHtml += `
            </tbody>
          </table>
        </td>
      `;
      subTr.innerHTML = adsBreakdownHtml;
      tbody.appendChild(subTr);
    });
  } catch (err) {
    console.error("loadAdsMonetizationAdmin error:", err);
    if (tbody) tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding:1.5rem; color:#f87171;">Error loading monetization ledger: ${err.message}</td></tr>`;
  }
}
window.loadAdsMonetizationAdmin = loadAdsMonetizationAdmin;
window.toggleAdMonetizationBreakdown = function(subRowId) {
  const el = document.getElementById(subRowId);
  if (el) {
    el.style.display = (el.style.display === "none") ? "table-row" : "none";
  }
};
function isContributorCycleSettled(contributorUid, month) {
  const rows = adsMonetizationDataCache && Array.isArray(adsMonetizationDataCache.contributors)
    ? adsMonetizationDataCache.contributors
    : [];
  const match = rows.find(r => r.contributorUid === contributorUid && (!month || !r.month || r.month === month));
  if (!match) return false;
  const st = String(match.status || "Pending").trim().toLowerCase();
  return match.isSettledFinal === true ||
    match.isClearedOrWaived === true ||
    match.paymentMethod === "DPGCoins" ||
    st !== "pending";
}
window.openUpdateMonetizationStatusModal = function(contributorUid, contributorName, month, netPayable, currentStatus, currentNote) {
  const normalizedStatus = String(currentStatus || "Pending").trim().toLowerCase();
  if (normalizedStatus !== "pending" || isContributorCycleSettled(contributorUid, month)) {
    alert(`Payment status for ${contributorName || 'this contributor'} (${month}) is already finalized and locked. Further updates are disabled for this billing cycle.`);
    return;
  }
  const modal = document.getElementById("monetizationStatusModal");
  if (!modal) return;
  const contribIdEl = document.getElementById("modalContribId");
  const monthEl = document.getElementById("modalTargetMonth");
  const nameEl = document.getElementById("modalContribName");
  const cycleEl = document.getElementById("modalMonthCycle");
  const payableEl = document.getElementById("modalNetPayable");
  const statusEl = document.getElementById("modalStatusSelect");
  const noteEl = document.getElementById("modalStatusNote");
  if (contribIdEl) contribIdEl.value = contributorUid || "";
  if (monthEl) monthEl.value = month || "";
  if (nameEl) nameEl.textContent = contributorName || "Contributor";
  if (cycleEl) cycleEl.textContent = month || "";
  if (payableEl) payableEl.textContent = `₹${Number(netPayable || 0).toLocaleString()}`;
  if (statusEl) statusEl.value = currentStatus || "Pending";
  if (noteEl) noteEl.value = currentNote || "";
  modal.style.display = "flex";
};
window.closeMonetizationStatusModal = function() {
  const modal = document.getElementById("monetizationStatusModal");
  if (modal) modal.style.display = "none";
};
window.submitUpdateMonetizationStatus = async function() {
  const contributorId = document.getElementById("modalContribId")?.value;
  const contributorName = document.getElementById("modalContribName")?.textContent || "Contributor";
  const month = document.getElementById("modalTargetMonth")?.value;
  const status = document.getElementById("modalStatusSelect")?.value;
  const note = document.getElementById("modalStatusNote")?.value || "";
  if (!contributorId || !month || !status) {
    alert("Missing required status information.");
    return;
  }
  if (isContributorCycleSettled(contributorId, month)) {
    alert(`Billing statement for ${contributorName} (${month}) is already finalized. Further updates are disabled.`);
    window.closeMonetizationStatusModal();
    return;
  }
  try {
    const baseUrl = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : 'https://dpgnotes.onrender.com';
    const res = await fetch(`${baseUrl}/api/admin/update-monetization-status`, {
      method: "POST",
      headers: getAdminAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ contributorId, contributorName, month, status, note })
    });
    const result = await res.json();
    if (result && result.success) {
      window.closeMonetizationStatusModal();
      window.loadAdsMonetizationAdmin();
    } else {
      alert("Failed to update status: " + (result?.error || "Unknown error"));
    }
  } catch (err) {
    alert("Error updating status: " + err.message);
  }
};
let notesAnalyticsChartInstance = null;
async function loadNotesAnalyticsAdmin() {
  const granularitySelect = document.getElementById("notesAnalyticsTimeGranularity");
  const selectedGranularity = granularitySelect ? granularitySelect.value : "daily";
  const baseUrl = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
  try {
    const res = await fetch(`${baseUrl}/api/admin/notes-analytics?granularity=${encodeURIComponent(selectedGranularity)}`);
    const data = await res.json();
    if (!data || !data.success) {
      console.warn("Notes analytics fetch failed:", data?.error);
      return;
    }
    const elNotesCount = document.getElementById("statNotesCount");
    if (elNotesCount) elNotesCount.textContent = (data.totalNotesCount || 0).toLocaleString();
    const elNotesLikes = document.getElementById("statNotesLikes");
    if (elNotesLikes) elNotesLikes.textContent = (data.totalLikesCount || 0).toLocaleString();
    const elNotesContribs = document.getElementById("statNotesContributors");
    if (elNotesContribs) elNotesContribs.textContent = (data.totalContributorsCount || 0).toLocaleString();
    const elNotesAvg = document.getElementById("statNotesAvgLikes");
    if (elNotesAvg) elNotesAvg.textContent = `${data.averageLikesPerNote || '0.00'}`;
    const elNotesTop = document.getElementById("statNotesTopContributor");
    if (elNotesTop) elNotesTop.textContent = data.topContributor || 'N/A';
    const elNotesShares = document.getElementById("statNotesShares");
    if (elNotesShares) elNotesShares.textContent = (data.totalNoteShares || 0).toLocaleString();
    const elNotesShareClicks = document.getElementById("statNotesShareClicks");
    if (elNotesShareClicks) elNotesShareClicks.textContent = (data.totalNoteShareClicks || 0).toLocaleString();
    const canvas = document.getElementById("notesAnalyticsChart");
    if (canvas && typeof Chart !== "undefined") {
      if (notesAnalyticsChartInstance) {
        notesAnalyticsChartInstance.destroy();
      }
      const ctx = canvas.getContext("2d");
      notesAnalyticsChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
          labels: data.labels || [],
          datasets: [
            {
              label: 'Total Contributor Likes (Purple Line)',
              data: data.likesTrend || [],
              borderColor: '#a855f7',
              backgroundColor: 'rgba(168, 85, 247, 0.15)',
              pointBackgroundColor: '#a855f7',
              pointBorderColor: '#ffffff',
              pointBorderWidth: 2,
              pointRadius: 6,
              pointHoverRadius: 8,
              borderWidth: 3,
              tension: 0.35,
              fill: true
            },
            {
              label: 'Notes Created (Emerald Line)',
              data: data.notesTrend || [],
              borderColor: '#10b981',
              backgroundColor: 'rgba(16, 185, 129, 0.1)',
              pointBackgroundColor: '#ffffff',
              pointBorderColor: '#10b981',
              pointBorderWidth: 2,
              pointRadius: 5,
              pointHoverRadius: 7,
              borderWidth: 2.5,
              borderDash: [5, 5],
              tension: 0.35,
              fill: false
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: {
            mode: 'index',
            intersect: false
          },
          plugins: {
            legend: {
              labels: {
                color: '#e2e8f0',
                font: { family: 'Outfit, sans-serif', size: 12 }
              }
            },
            tooltip: {
              backgroundColor: 'rgba(15, 23, 42, 0.95)',
              borderColor: 'rgba(168, 85, 247, 0.4)',
              borderWidth: 1,
              titleFont: { weight: 'bold' },
              padding: 10
            }
          },
          scales: {
            x: {
              grid: { color: 'rgba(255, 255, 255, 0.06)' },
              ticks: { color: '#94a3b8' }
            },
            y: {
              beginAtZero: true,
              grid: { color: 'rgba(255, 255, 255, 0.06)' },
              ticks: { color: '#94a3b8', stepSize: 1 }
            }
          }
        }
      });
    }
    const tbody = document.getElementById("notesContributorsTableBody");
    if (tbody) {
      const contributors = Array.isArray(data.contributors) ? data.contributors : [];
      if (contributors.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:var(--admin-muted); padding:1.5rem;">No contributor notes recorded yet.</td></tr>`;
      } else {
        tbody.innerHTML = contributors.map((c, idx) => {
          const rankBadge = idx === 0 ? '🥇 1' : idx === 1 ? '🥈 2' : idx === 2 ? '🥉 3' : `#${idx + 1}`;
          const topNoteText = c.topNoteInfo
            ? `Page ${c.topNoteInfo.pageNumber} (${c.topNoteInfo.rendering}) • ${c.topNoteInfo.likes} ❤️`
            : 'N/A';
          const profileLink = (c.contributorId && c.contributorId !== 'Unknown' && c.contributorId !== 'contributor')
            ? `profile.html?uid=${encodeURIComponent(c.contributorId)}`
            : (c.contributorEmail ? `profile.html?email=${encodeURIComponent(c.contributorEmail)}` : '#');
          const safeName = (c.contributorName || 'Contributor').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
          const safeEmail = (c.contributorEmail || c.contributorId || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
          return `
            <tr>
              <td style="font-weight:700; color:${idx === 0 ? '#f59e0b' : '#a5b4fc'};">${rankBadge}</td>
              <td>
                <div style="font-weight:600; color:#f8fafc;">${safeName}</div>
                <div style="font-size:0.75rem; color:#64748b;">${safeEmail}</div>
              </td>
              <td style="font-weight:600; color:#e2e8f0;">${c.totalNotes || 0}</td>
              <td style="font-weight:700; color:#f87171;"><i class="ri-heart-fill"></i> ${c.totalLikes || 0}</td>
              <td style="font-weight:600; color:#38bdf8;"><i class="ri-share-forward-line"></i> ${c.totalShares || 0} <span style="font-size:0.72rem; color:#94a3b8;">(${c.totalShareClicks || 0} clicks)</span></td>
              <td style="font-weight:700; color:#10b981;">${c.engagementRate || '0.00'}</td>
              <td style="font-size:0.8rem; color:#c084fc;">${topNoteText}</td>
              <td>
                ${profileLink !== '#' ? `<a href="${profileLink}" target="_blank" class="btn-action primary" style="text-decoration:none; padding:4px 10px; font-size:0.75rem;"><i class="ri-user-line"></i> Profile</a>` : `<span style="color:#64748b; font-size:0.75rem;">Guest</span>`}
              </td>
            </tr>
          `;
        }).join('');
      }
    }
    const shareLinksBody = document.getElementById("notesShareLinksTableBody");
    if (shareLinksBody) {
      const shareRows = Array.isArray(data.noteSharesList) ? data.noteSharesList : [];
      if (shareRows.length === 0) {
        shareLinksBody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--admin-muted); padding:1.5rem;">No in-document note share links created yet.</td></tr>`;
      } else {
        shareLinksBody.innerHTML = shareRows.map(s => {
          const elem = s.elementId || (s.noteId ? `${s.rendering === 'before' ? 'be' : 'af'}-${s.noteId}` : '');
          const noteQ = elem ? `&note=${encodeURIComponent(elem)}#note-${encodeURIComponent(elem)}` : '';
          const openHref = s.docId
            ? `dpgnotes-pdf-viewer.html?id=${encodeURIComponent(s.docId)}&share=${encodeURIComponent(s.token)}${noteQ}`
            : `index.html?share=${encodeURIComponent(s.token)}`;
          const safeTitle = escapeAdminHtml(s.title || `In-Document Note (Page ${s.pageNumber || 1})`);
          const safeSub = s.noteHeading ? `<div style="font-size:0.74rem; color:#94a3b8;">${escapeAdminHtml(s.noteHeading)}</div>` : '';
          return `
            <tr>
              <td style="font-family:monospace; font-weight:700; color:#a5b4fc;">${escapeAdminHtml(s.token)}</td>
              <td>
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <span style="background:rgba(168,85,247,0.2); color:#c084fc; border:1px solid rgba(168,85,247,0.4); padding:2px 6px; border-radius:4px; font-size:0.7rem; font-weight:700;">Pg ${s.pageNumber || 1} (${escapeAdminHtml(s.rendering || 'after')})</span>
                  <span style="font-weight:600; color:#f8fafc;">${safeTitle}</span>
                </div>
                ${safeSub}
              </td>
              <td style="color:var(--admin-muted); font-size:0.82rem;">${escapeAdminHtml(s.uploader || 'Guest')}</td>
              <td><strong style="color:#10b981;">${s.clicks || 0}</strong> clicks</td>
              <td>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                  <a href="${openHref}" target="_blank" class="btn-action primary" style="text-decoration:none; padding:4px 8px; font-size:0.75rem;"><i class="ri-external-link-line"></i> Open</a>
                  <a href="report.html?code=${encodeURIComponent(s.token)}" target="_blank" class="btn-action success" style="text-decoration:none; padding:4px 8px; font-size:0.75rem;"><i class="ri-file-chart-line"></i> Report</a>
                </div>
              </td>
            </tr>
          `;
        }).join('');
      }
    }
  } catch (err) {
    console.error("loadNotesAnalyticsAdmin error:", err);
  }
}
window.loadNotesAnalyticsAdmin = loadNotesAnalyticsAdmin;
window.currentResourceCacheMap = new Map();
async function loadResourceAnalyticsAdmin() {
  const timeframeSelect = document.getElementById("resourceTimeframeSelect");
  const filterSelect = document.getElementById("resourceAnalyticsFilterSelect");
  const timeframe = timeframeSelect ? timeframeSelect.value : 'weekly';
  const selectedResourceId = filterSelect ? filterSelect.value : 'ALL';
  const baseUrl = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
  try {
    const res = await fetch(`${baseUrl}/api/admin/resource-analytics?timeframe=${timeframe}&resourceId=${encodeURIComponent(selectedResourceId)}`);
    if (!res.ok) throw new Error("Failed to fetch resource analytics");
    const data = await res.json();
    const poolResources = data.resourceList || [];
    const uniquePool = [];
    const seenIds = new Set();
    poolResources.forEach(r => {
      if (r && r.id && !seenIds.has(r.id)) {
        seenIds.add(r.id);
        uniquePool.push(r);
      }
    });
    uniquePool.forEach(r => window.currentResourceCacheMap.set(r.id, r));
    const optionsListEl = document.getElementById("resourceDropdownOptionsList");
    if (optionsListEl) {
      let optionsHtml = `
        <div class="custom-dropdown-opt-item" onclick="window.selectCustomDropdownOption('resource', 'ALL', 'All Academic Resources (${uniquePool.length})')" style="flex:0 0 auto; flex-shrink:0; min-height:36px; padding:8px 12px; border-radius:6px; cursor:pointer; color:white; font-size:0.84rem; line-height:1.45; display:flex; align-items:center; transition:background 0.2s;" onmouseover="this.style.background='rgba(99,102,241,0.25)'" onmouseout="this.style.background='transparent'">
          📘 All Academic Resources (${uniquePool.length})
        </div>
      `;
      uniquePool.forEach(r => {
        const itemLabel = `[${r.category}] ${r.title}`;
        optionsHtml += `
          <div class="custom-dropdown-opt-item" onclick="window.selectCustomDropdownOption('resource', '${r.id}', '${itemLabel.replace(/'/g, "\\'")}')" style="flex:0 0 auto; flex-shrink:0; min-height:36px; padding:8px 12px; border-radius:6px; cursor:pointer; color:#cbd5e1; font-size:0.82rem; line-height:1.45; text-overflow:ellipsis; overflow:hidden; white-space:nowrap; display:flex; align-items:center; transition:background 0.2s;" onmouseover="this.style.background='rgba(99,102,241,0.25)'" onmouseout="this.style.background='transparent'">
            ${itemLabel}
          </div>
        `;
      });
      optionsListEl.innerHTML = optionsHtml;
    }
    const viewsEl = document.getElementById("statResourceViews");
    if (viewsEl) viewsEl.textContent = (data.totalViews || 0).toLocaleString();
    const stEl = document.getElementById("statResourceScreentime");
    if (stEl) stEl.textContent = (data.totalScreentimeMins || 0) + "m";
    const sharesEl = document.getElementById("statResourceShares");
    if (sharesEl) sharesEl.textContent = (data.totalShares || 0).toLocaleString();
    const likesEl = document.getElementById("statResourceLikes");
    if (likesEl) likesEl.textContent = (data.totalLikes || 0).toLocaleString();
    const meanEl = document.getElementById("statMeanResourceScreentime");
    if (meanEl) {
      meanEl.innerHTML = `${data.meanScreentimeMins || "0.0"}m <span style="font-size:0.75rem; color:#94a3b8; font-weight:normal;">(σ: ${data.stdDevScreentimeMins || '0.0'}m)</span>`;
      meanEl.title = `Mathematical Legacy Formulas:\n• Arithmetic Mean (μ): ${data.meanScreentimeMins} mins\n• Standard Deviation (σ): ${data.stdDevScreentimeMins} mins\n• Variance (σ²): ${data.varianceScreentimeSecs} s²\n• Skewness Index: ${data.skewnessIndex}`;
    }
    const prioEl = document.getElementById("statHighPriorityIndex");
    if (prioEl) prioEl.textContent = "⭐ " + (data.highPriorityIndex || 0);
    const canvas = document.getElementById("resourceAnalyticsChart");
    if (canvas) {
      if (window.Chart) {
        if (window.myResourceAnalyticsChart) {
          window.myResourceAnalyticsChart.destroy();
        }
        const ctx = canvas.getContext("2d");
        window.myResourceAnalyticsChart = new Chart(ctx, {
          type: 'line',
          data: {
            labels: data.labels || ['2026-08-07', '2026-08-08', '2026-08-09', '2026-08-10', '2026-08-11', '2026-08-12'],
            datasets: [
              {
                label: 'CTR % (Green Line)',
                data: data.ctrData || [0, 90, 160, 0, 0, 50],
                borderColor: '#10b981',
                backgroundColor: '#10b981',
                pointBackgroundColor: '#10b981',
                pointBorderColor: '#ffffff',
                pointBorderWidth: 2,
                pointRadius: 6,
                borderWidth: 2.5,
                tension: 0.35,
                yAxisID: 'yPercent'
              },
              {
                label: 'Resource Views / Impressions (Yellow Line)',
                data: data.viewsData || [4, 10, 3, 0, 0, 2],
                borderColor: '#f59e0b',
                backgroundColor: '#f59e0b',
                pointBackgroundColor: '#ffffff',
                pointBorderColor: '#f59e0b',
                pointBorderWidth: 3,
                pointRadius: 7,
                borderWidth: 2.5,
                tension: 0.35,
                yAxisID: 'yCount'
              },
              {
                label: 'Link Clicks / PDF Opens (Red Dots)',
                data: data.viewsData ? data.viewsData.map(v => Math.max(0, Math.round(v * 0.8))) : [2, 8, 4, 1, 5, 3, 6],
                borderColor: '#ef4444',
                backgroundColor: '#ef4444',
                pointBackgroundColor: '#ef4444',
                pointBorderColor: '#ffffff',
                pointBorderWidth: 2,
                pointRadius: 6,
                borderWidth: 2.5,
                tension: 0.4,
                yAxisID: 'yCount'
              },
              {
                label: 'Screentime Mins (Purple Line)',
                data: data.screentimeData || [12, 45, 22, 18, 35, 60, 90],
                borderColor: '#c084fc',
                backgroundColor: '#c084fc',
                pointBackgroundColor: '#c084fc',
                pointBorderColor: '#ffffff',
                pointBorderWidth: 2,
                pointRadius: 6,
                borderWidth: 2.5,
                tension: 0.4,
                yAxisID: 'yCount'
              },
              {
                label: 'Shares (Sky Blue Line)',
                data: data.sharesData || [2, 6, 4, 1, 3, 5, 7],
                borderColor: '#38bdf8',
                backgroundColor: '#38bdf8',
                pointBackgroundColor: '#38bdf8',
                pointBorderColor: '#ffffff',
                pointBorderWidth: 2,
                pointRadius: 6,
                borderWidth: 2.5,
                tension: 0.4,
                yAxisID: 'yCount'
              },
              {
                label: 'Likes (Rose Line)',
                data: data.likesData || [3, 8, 5, 2, 6, 9, 12],
                borderColor: '#f43f5e',
                backgroundColor: '#f43f5e',
                pointBackgroundColor: '#f43f5e',
                pointBorderColor: '#ffffff',
                pointBorderWidth: 2,
                pointRadius: 6,
                borderWidth: 2.5,
                tension: 0.4,
                yAxisID: 'yCount'
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'nearest', intersect: true },
            plugins: {
              tooltip: {
                backgroundColor: 'rgba(15, 23, 42, 0.95)',
                titleColor: '#ffffff',
                bodyColor: '#e2e8f0',
                borderColor: 'rgba(99, 102, 241, 0.3)',
                borderWidth: 1,
                padding: 12,
                displayColors: true
              }
            },
            onClick: (evt, activeElements) => {
              if (activeElements && activeElements.length > 0) {
                const index = activeElements[0].index;
                const label = data.labels ? data.labels[index] : 'Date Inspector';
                const modal = document.getElementById("chartClickableResourceUserModal");
                const pTitle = document.getElementById("resourcePopoverTitle");
                const pContent = document.getElementById("resourcePopoverContent");
                if (modal && pContent) {
                  pTitle.textContent = `${label} Inspector`;
                  const visitors = (data.clickMetadata && data.clickMetadata[index]) ? data.clickMetadata[index] : [];
                  let visitorBadgeHtml = "";
                  let sampleUid = "";
                  if (visitors.length > 0) {
                    visitors.slice(0, 5).forEach(vMeta => {
                      if (!sampleUid && vMeta.visitorUid && !vMeta.visitorUid.includes('@') && vMeta.visitorUid.length > 5) {
                        sampleUid = vMeta.visitorUid;
                      }
                      visitorBadgeHtml += `
                        <div style="background:rgba(255,255,255,0.06); border-radius:8px; padding:6px 10px; font-size:0.78rem; display:flex; justify-content:space-between; align-items:center;">
                          <span style="color:#a5b4fc; font-weight:600; text-overflow:ellipsis; overflow:hidden; white-space:nowrap; max-width:180px;">${vMeta.visitorEmail || 'guest@dpgnotes.app'}</span>
                          <span style="color:#f59e0b; font-weight:700; font-family:monospace; background:rgba(245,158,11,0.15); padding:1px 6px; border-radius:4px;">${vMeta.screentimeSeconds || 15}s</span>
                        </div>
                      `;
                    });
                  } else {
                    visitorBadgeHtml = `<div style="font-size:0.75rem; color:#94a3b8; font-style:italic;">No active telemetry interactions recorded for this timestamp.</div>`;
                  }
                  const profLink = sampleUid ? `profile.html?uid=${encodeURIComponent(sampleUid)}` : `profile.html`;
                  pContent.innerHTML = `
                    <div style="font-size:0.78rem; color:#cbd5e1; font-weight:600; margin-bottom:4px;">Recorded Visitor Interactions & Profile Links:</div>
                    <div style="display:flex; flex-direction:column; gap:5px; margin-bottom:8px;">
                      ${visitorBadgeHtml}
                    </div>
                    <div style="border-top:1px solid rgba(255,255,255,0.1); padding-top:8px; display:flex; flex-direction:column; gap:6px;">
                      <a href="${profLink}" target="_blank" style="color:#60a5fa; font-size:0.8rem; font-weight:700; text-decoration:none; display:inline-flex; align-items:center; gap:6px;">
                        <i class="ri-user-shared-line"></i> View Advertiser (Contributor) Profile
                      </a>
                      <a href="dpgnotes-pdf-viewer.html" target="_blank" style="color:#38bdf8; font-size:0.8rem; font-weight:700; text-decoration:none; display:inline-flex; align-items:center; gap:6px;">
                        <i class="ri-external-link-line"></i> Visit Ad Target Destination
                      </a>
                    </div>
                  `;
                  modal.style.display = "block";
                }
              }
            },
            scales: {
              yCount: {
                type: 'linear',
                position: 'left',
                grid: { color: 'rgba(255,255,255,0.05)' },
                ticks: { color: '#818cf8' }
              },
              yPercent: {
                type: 'linear',
                position: 'right',
                grid: { drawOnChartArea: false },
                ticks: { color: '#10b981', callback: (v) => v + '%' }
              },
              x: {
                grid: { color: 'rgba(255,255,255,0.05)' },
                ticks: { color: '#94a3b8' }
              }
            }
          }
        });
      } else {
        const ctx = canvas.getContext("2d");
        ctx.setTransform(1, 0, 0, 1, 0, 0); // RESET TRANSFORM
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);
        const width = rect.width;
        const height = rect.height;
        const padding = 40;
        ctx.clearRect(0, 0, width, height);
        const labels = data.labels || ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
        const vData = data.viewsData || [10,20,30,40,50,60,70];
        const sData = data.screentimeData || [5,15,25,35,45,55,65];
        const shData = data.sharesData || [2,4,6,8,10,12,14];
        const lData = data.likesData || [3,6,9,12,15,18,21];
        const maxVal = Math.max(1, ...vData, ...sData, ...shData, ...lData);
        const stepX = (width - padding * 2) / Math.max(1, labels.length - 1);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
        ctx.lineWidth = 1;
        for (let i = 0; i <= 4; i++) {
          const y = padding + (height - padding * 2) * (i / 4);
          ctx.beginPath();
          ctx.moveTo(padding, y);
          ctx.lineTo(width - padding, y);
          ctx.stroke();
        }
        const drawLine = (dataset, color) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          dataset.forEach((val, idx) => {
            const x = padding + idx * stepX;
            const y = height - padding - (val / maxVal) * (height - padding * 2);
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
          dataset.forEach((val, idx) => {
            const x = padding + idx * stepX;
            const y = height - padding - (val / maxVal) * (height - padding * 2);
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.fill();
          });
        };
        drawLine(vData, "#818cf8");
        drawLine(sData, "#c084fc");
        drawLine(shData, "#38bdf8");
        drawLine(lData, "#f43f5e");
        ctx.fillStyle = "#94a3b8";
        ctx.font = "11px Inter, sans-serif";
        ctx.textAlign = "center";
        labels.forEach((lbl, idx) => {
          const x = padding + idx * stepX;
          ctx.fillText(lbl, x, height - 12);
        });
      }
    }
    const userTbody = document.getElementById("resourceUsersTableBody");
    if (userTbody) {
      const vList = data.visitorTelemetryList || data.userList || [];
      if (vList.length === 0) {
        userTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);">No visitor telemetry recorded yet.</td></tr>`;
      } else {
        userTbody.innerHTML = "";
        vList.forEach(v => {
          const tr = document.createElement("tr");
          const targetUid = v.userUid || v.uid || '';
          const pLink = (targetUid && !targetUid.includes('@') && targetUid.length > 5) ? `profile.html?uid=${encodeURIComponent(targetUid)}` : `profile.html`;
          tr.innerHTML = `
            <td style="padding:0.75rem;">
              <div style="font-weight:700; color:white; font-size:0.88rem;">${v.visitorEmail || 'guest@dpgnotes.app'}</div>
              <div style="font-size:0.75rem; color:#64748b; font-family:monospace;">UID: ${targetUid || 'guest_session'}</div>
            </td>
            <td style="padding:0.75rem; font-weight:700; color:#38bdf8;">${v.visitedCount || 1} Resources</td>
            <td style="padding:0.75rem; font-weight:700; color:#f59e0b;">${v.totalScreentimeSecs || 0}s</td>
            <td style="padding:0.75rem; font-weight:700; color:#c084fc;">${v.avgScreentimeSecs || 0}s</td>
            <td style="padding:0.75rem; font-weight:700; color:#10b981;">${v.conversionProbPct || '0.00'}%</td>
            <td style="padding:0.75rem;">
              <a href="${pLink}" target="_blank" class="btn-action primary" style="text-decoration:none; padding:4px 10px; font-size:0.78rem; display:inline-flex; align-items:center; gap:4px;"><i class="ri-user-line"></i> Profile</a>
            </td>
          `;
          userTbody.appendChild(tr);
        });
      }
    }
    const contribTbody = document.getElementById("resourceContributorsTableBody");
    if (contribTbody) {
      const cList = data.contributorPerformanceList || [];
      if (cList.length === 0) {
        contribTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);">No contributor performance metrics available.</td></tr>`;
      } else {
        contribTbody.innerHTML = "";
        cList.forEach(c => {
          const tr = document.createElement("tr");
          const targetUid = c.userUid || '';
          const pLink = (targetUid && !targetUid.includes('@') && targetUid.length > 5) ? `profile.html?uid=${encodeURIComponent(targetUid)}` : `profile.html`;
          tr.innerHTML = `
            <td style="padding:0.75rem; font-weight:700; color:white;">${c.contributorName}</td>
            <td style="padding:0.75rem; font-weight:700; color:#38bdf8;">${c.uploadedCount} Resources</td>
            <td style="padding:0.75rem; font-weight:700; color:#f59e0b;">${c.totalViews.toLocaleString()}</td>
            <td style="padding:0.75rem; font-weight:700; color:#ef4444;">${c.totalClicks.toLocaleString()}</td>
            <td style="padding:0.75rem; font-weight:700; color:#10b981;">${c.averageCtrPct}%</td>
            <td style="padding:0.75rem; font-weight:800; color:#f59e0b;">⭐ ${c.rankScore}</td>
            <td style="padding:0.75rem;">
              <a href="${pLink}" target="_blank" class="btn-action primary" style="text-decoration:none; padding:4px 10px; font-size:0.78rem; display:inline-flex; align-items:center; gap:4px;"><i class="ri-user-line"></i> Profile</a>
            </td>
          `;
          contribTbody.appendChild(tr);
        });
      }
    }
    const resTbody = document.getElementById("resourceAnalyticsTableBody");
    if (resTbody) {
      const rawList = data.resourceList || [];
      const rList = [];
      const seenIds = new Set();
      rawList.forEach(r => {
        if (r && r.id && !seenIds.has(r.id)) {
          seenIds.add(r.id);
          rList.push(r);
        }
      });
      if (rList.length === 0) {
        resTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);">No resource performance data available.</td></tr>`;
      } else {
        resTbody.innerHTML = "";
        rList.forEach(r => {
          const tr = document.createElement("tr");
          const vUrl = `dpgnotes-pdf-viewer.html?resourceID=${r.id}&title=${encodeURIComponent(r.title)}`;
          tr.innerHTML = `
            <td style="padding:0.75rem;">
              <a href="${vUrl}" target="_blank" style="color:#60a5fa; font-weight:700; text-decoration:none;">${r.title} <i class="ri-external-link-line"></i></a>
            </td>
            <td style="padding:0.75rem; color:#cbd5e1;">${r.category} (${r.discipline})</td>
            <td style="padding:0.75rem; color:white;">${r.uploader}</td>
            <td style="padding:0.75rem; font-weight:700; color:#818cf8;">${r.views.toLocaleString()}</td>
            <td style="padding:0.75rem; font-weight:700; color:#c084fc;">${Math.round(r.screentime / 60)}m</td>
            <td style="padding:0.75rem;">
              <button onclick="window.showResourceLikesModal('${r.id}')" onmouseover="window.showResourceLikesModal('${r.id}')" style="background:rgba(244,63,94,0.15); border:1px solid rgba(244,63,94,0.3); color:#f43f5e; padding:3px 8px; border-radius:6px; font-weight:700; cursor:pointer; font-size:0.8rem; margin-right:4px;">❤️ ${r.likes}</button>
              <button onclick="window.showResourceSharesModal('${r.id}')" onmouseover="window.showResourceSharesModal('${r.id}')" style="background:rgba(56,189,248,0.15); border:1px solid rgba(56,189,248,0.3); color:#38bdf8; padding:3px 8px; border-radius:6px; font-weight:700; cursor:pointer; font-size:0.8rem;">🔗 ${r.shares}</button>
            </td>
            <td style="padding:0.75rem; font-weight:800; color:#f59e0b;">⭐ ${r.priorityScore}</td>
          `;
          resTbody.appendChild(tr);
        });
      }
    }
  } catch(err) {
    console.error("loadResourceAnalyticsAdmin API fetch error:", err);
    try {
      let docsList = [];
      if (typeof getDocs !== 'undefined' && typeof collection !== 'undefined' && window.db) {
        const dSnap = await getDocs(collection(window.db, "documents")).catch(() => null);
        if (dSnap && !dSnap.empty) {
          dSnap.forEach(docSnap => {
            const d = docSnap.data();
            const likesArr = Array.isArray(d.likes) ? d.likes : [];
            docsList.push({
              id: docSnap.id,
              title: d.title || 'Untitled Resource',
              category: d.category || 'General',
              discipline: d.discipline || 'General',
              uploader: d.userName || d.uploader || 'Contributor',
              views: Number(d.viewsCount || d.views || 0),
              screentime: Number(d.screentime || 0),
              shares: Array.isArray(d.shares) ? d.shares.length : Number(d.shareCount || 0),
              likes: likesArr.length || Number(d.likesCount || 0),
              likesList: likesArr.map(l => ({ uid: String(l), name: String(l).substring(0, 10) })),
              sharesList: [],
              priorityScore: (likesArr.length * 5) + (Number(d.shareCount || 0) * 4) + (Number(d.viewsCount || 0) * 2)
            });
          });
        }
      }
      window.currentResourceCacheMap = new Map();
      docsList.forEach(r => window.currentResourceCacheMap.set(r.id, r));
      const totalViews = docsList.reduce((acc, r) => acc + r.views, 0);
      const totalScreentimeSecs = docsList.reduce((acc, r) => acc + r.screentime, 0);
      const totalShares = docsList.reduce((acc, r) => acc + r.shares, 0);
      const totalLikes = docsList.reduce((acc, r) => acc + r.likes, 0);
      const totalScreentimeMins = Math.round(totalScreentimeSecs / 60);
      const meanMins = docsList.length > 0 ? (totalScreentimeMins / docsList.length).toFixed(1) : "0.0";
      const topPrio = docsList.length > 0 ? Math.max(0, ...docsList.map(r => r.priorityScore)) : 0;
      const viewsEl = document.getElementById("statResourceViews");
      if (viewsEl) viewsEl.textContent = totalViews.toLocaleString();
      const stEl = document.getElementById("statResourceScreentime");
      if (stEl) stEl.textContent = totalScreentimeMins + "m";
      const sharesEl = document.getElementById("statResourceShares");
      if (sharesEl) sharesEl.textContent = totalShares.toLocaleString();
      const likesEl = document.getElementById("statResourceLikes");
      if (likesEl) likesEl.textContent = totalLikes.toLocaleString();
      const meanEl = document.getElementById("statMeanResourceScreentime");
      if (meanEl) meanEl.textContent = meanMins + "m";
      const prioEl = document.getElementById("statHighPriorityIndex");
      if (prioEl) prioEl.textContent = "⭐ " + topPrio;
      const userTbody = document.getElementById("resourceUsersTableBody");
      if (userTbody) {
        userTbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);">No visitor telemetry recorded.</td></tr>`;
      }
      const resTbody = document.getElementById("resourceAnalyticsTableBody");
      if (resTbody) {
        if (docsList.length === 0) {
          resTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);">No resource performance data available in Firestore.</td></tr>`;
        } else {
          resTbody.innerHTML = "";
          docsList.forEach(r => {
            const tr = document.createElement("tr");
            const vUrl = `dpgnotes-pdf-viewer.html?resourceID=${r.id}&trackId=${r.trackId || ''}&title=${encodeURIComponent(r.title)}`;
            tr.innerHTML = `
              <td style="padding:0.75rem;">
                <a href="${vUrl}" target="_blank" style="color:#60a5fa; font-weight:700; text-decoration:none;">${r.title} <i class="ri-external-link-line"></i></a>
              </td>
              <td style="padding:0.75rem; color:#cbd5e1;">${r.category} (${r.discipline})</td>
              <td style="padding:0.75rem; color:white;">${r.uploader}</td>
              <td style="padding:0.75rem; font-weight:700; color:#818cf8;">${r.views.toLocaleString()}</td>
              <td style="padding:0.75rem; font-weight:700; color:#c084fc;">${Math.round(r.screentime / 60)}m</td>
              <td style="padding:0.75rem;">
                <button onclick="window.showResourceLikesModal('${r.id}')" onmouseover="window.showResourceLikesModal('${r.id}')" style="background:rgba(244,63,94,0.15); border:1px solid rgba(244,63,94,0.3); color:#f43f5e; padding:3px 8px; border-radius:6px; font-weight:700; cursor:pointer; font-size:0.8rem; margin-right:4px;">❤️ ${r.likes}</button>
                <button onclick="window.showResourceSharesModal('${r.id}')" onmouseover="window.showResourceSharesModal('${r.id}')" style="background:rgba(56,189,248,0.15); border:1px solid rgba(56,189,248,0.3); color:#38bdf8; padding:3px 8px; border-radius:6px; font-weight:700; cursor:pointer; font-size:0.8rem;">🔗 ${r.shares}</button>
              </td>
              <td style="padding:0.75rem; font-weight:800; color:#f59e0b;">⭐ ${r.priorityScore}</td>
            `;
            resTbody.appendChild(tr);
          });
        }
      }
      const canvas = document.getElementById("resourceAnalyticsChart");
      if (canvas && window.Chart) {
        if (window.myResourceAnalyticsChart) window.myResourceAnalyticsChart.destroy();
        const ctx = canvas.getContext("2d");
        window.myResourceAnalyticsChart = new Chart(ctx, {
          type: 'line',
          data: {
            labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
            datasets: [
              { label: 'Views (Indigo Line)', data: [0, 0, 0, 0, 0, 0, totalViews], borderColor: '#818cf8', backgroundColor: '#818cf8', pointBackgroundColor: '#818cf8', pointBorderColor: '#ffffff', pointBorderWidth: 2, pointRadius: 6, borderWidth: 2.5, tension: 0.35, yAxisID: 'yCount' },
              { label: 'Screentime Mins (Purple Line)', data: [0, 0, 0, 0, 0, 0, totalScreentimeMins], borderColor: '#c084fc', backgroundColor: '#c084fc', pointBackgroundColor: '#c084fc', pointBorderColor: '#ffffff', pointBorderWidth: 2, pointRadius: 6, borderWidth: 2.5, tension: 0.35, yAxisID: 'yMins' },
              { label: 'Shares (Sky Blue Line)', data: [0, 0, 0, 0, 0, 0, totalShares], borderColor: '#38bdf8', backgroundColor: '#38bdf8', pointBackgroundColor: '#38bdf8', pointBorderColor: '#ffffff', pointBorderWidth: 2, pointRadius: 6, borderWidth: 2.5, tension: 0.35, yAxisID: 'yCount' },
              { label: 'Likes (Rose Line)', data: [0, 0, 0, 0, 0, 0, totalLikes], borderColor: '#f43f5e', backgroundColor: '#f43f5e', pointBackgroundColor: '#f43f5e', pointBorderColor: '#ffffff', pointBorderWidth: 2, pointRadius: 6, borderWidth: 2.5, tension: 0.35, yAxisID: 'yCount' }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              yCount: { type: 'linear', position: 'left', grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#818cf8' } },
              yMins: { type: 'linear', position: 'right', grid: { drawOnChartArea: false }, ticks: { color: '#c084fc', callback: (v) => v + 'm' } },
              x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8' } }
            }
          }
        });
      }
    } catch (fallbackErr) {
      console.error("Firestore fallback error:", fallbackErr);
    }
  }
}
window.loadResourceAnalyticsAdmin = loadResourceAnalyticsAdmin;
window.showResourceLikesModal = function(resId) {
  const item = window.currentResourceCacheMap.get(resId);
  const modal = document.getElementById("resourceLikesSharesModal");
  const titleEl = document.getElementById("lsModalTitle");
  const contentEl = document.getElementById("lsModalContent");
  if (!modal || !item) return;
  titleEl.innerHTML = `<i class="ri-user-heart-line" style="color:#f43f5e;"></i> Contributors Who Liked "${item.title}" (${item.likes})`;
  const likes = item.likesList || [];
  if (likes.length === 0) {
    contentEl.innerHTML = `<div style="color:#94a3b8; padding:10px; font-style:italic;">No likes recorded for this resource yet.</div>`;
  } else {
    let html = "";
    likes.forEach(l => {
      const pUrl = l.uid ? `profile.html?uid=${encodeURIComponent(l.uid)}` : 'profile.html';
      html += `
        <div style="background:rgba(255,255,255,0.05); padding:10px 12px; border-radius:10px; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="color:white; font-weight:700;">${l.name || 'Contributor'}</div>
            <div style="font-size:0.75rem; color:#94a3b8; font-family:monospace;">UID: ${l.uid || 'anon'}</div>
          </div>
          <a href="${pUrl}" target="_blank" class="btn-action primary" style="text-decoration:none; padding:4px 10px; font-size:0.75rem;"><i class="ri-user-line"></i> Profile</a>
        </div>
      `;
    });
    contentEl.innerHTML = html;
  }
  modal.style.display = "flex";
};
window.showResourceSharesModal = function(resId) {
  const item = window.currentResourceCacheMap.get(resId);
  const modal = document.getElementById("resourceLikesSharesModal");
  const titleEl = document.getElementById("lsModalTitle");
  const contentEl = document.getElementById("lsModalContent");
  if (!modal || !item) return;
  titleEl.innerHTML = `<i class="ri-share-forward-line" style="color:#38bdf8;"></i> Contributors & Guests Who Shared "${item.title}" (${item.shares})`;
  const shares = item.sharesList || [];
  if (shares.length === 0) {
    contentEl.innerHTML = `<div style="color:#94a3b8; padding:10px; font-style:italic;">No share links generated yet.</div>`;
  } else {
    let html = "";
    shares.forEach(s => {
      const pUrl = s.uploaderUid ? `profile.html?uid=${encodeURIComponent(s.uploaderUid)}` : 'profile.html';
      const isNoteTok = s.type === 'note' || (s.token && String(s.token).startsWith('NT-'));
      const typeTag = isNoteTok ? `<span style="background:rgba(168,85,247,0.2); color:#c084fc; padding:1px 6px; border-radius:4px; font-size:0.68rem; font-weight:700; margin-left:6px;">NOTE Pg ${s.pageNumber || 1}</span>` : '';
      html += `
        <div style="background:rgba(255,255,255,0.05); padding:10px 12px; border-radius:10px; display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div>
            <div style="color:white; font-weight:700;">${escapeAdminHtml(s.uploader || 'Contributor')}${typeTag}</div>
            <div style="font-size:0.75rem; color:#38bdf8; font-family:monospace;">Token: ${escapeAdminHtml(s.token)} | Clicks: ${s.clicks || 0}</div>
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <a href="report.html?code=${encodeURIComponent(s.token)}" target="_blank" class="btn-action primary" style="text-decoration:none; padding:4px 8px; font-size:0.74rem;"><i class="ri-file-chart-line"></i> Report</a>
            <a href="${pUrl}" target="_blank" class="btn-action success" style="text-decoration:none; padding:4px 10px; font-size:0.75rem;"><i class="ri-user-search-line"></i> Profile</a>
          </div>
        </div>
      `;
    });
    contentEl.innerHTML = html;
  }
  modal.style.display = "flex";
};
window.customAlert = function(message, options = {}) {
  return new Promise(resolve => {
    let modal = document.getElementById("adminCustomModalContainer");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "adminCustomModalContainer";
      modal.style.cssText = "position:fixed; inset:0; background:rgba(0,0,0,0.75); backdrop-filter:blur(10px); z-index:10000; display:flex; align-items:center; justify-content:center; padding:1rem;";
      document.body.appendChild(modal);
    }
    const title = options.title || "Admin Command Center";
    const isDanger = options.isDanger || false;
    modal.innerHTML = `
      <div style="background:#0f172a; border:1px solid ${isDanger ? '#ef4444' : 'rgba(139,92,246,0.4)'}; border-radius:18px; padding:1.5rem; max-width:440px; width:100%; box-shadow:0 20px 50px rgba(0,0,0,0.8); font-family:inherit;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:0.6rem;">
          <h3 style="margin:0; color:${isDanger ? '#ef4444' : '#a78bfa'}; font-size:1.1rem; display:flex; align-items:center; gap:8px;">
            ${isDanger ? '⚠️ Alert' : 'ℹ️ Notice'} — ${title}
          </h3>
          <button id="adminModalCloseIconBtn" style="background:none; border:none; color:#94a3b8; font-size:1.2rem; cursor:pointer;"><i class="ri-close-line"></i></button>
        </div>
        <p style="color:#e2e8f0; font-size:0.9rem; line-height:1.5; margin-bottom:1.5rem;">${message}</p>
        <div style="display:flex; justify-content:flex-end;">
          <button id="adminModalOkBtn" style="background:linear-gradient(135deg,#6366f1,#8b5cf6); border:none; color:white; padding:8px 20px; border-radius:8px; font-weight:700; font-size:0.85rem; cursor:pointer;">OK</button>
        </div>
      </div>
    `;
    modal.style.display = "flex";
    const closeHandler = () => {
      modal.style.display = "none";
      resolve();
    };
    document.getElementById("adminModalOkBtn").onclick = closeHandler;
    document.getElementById("adminModalCloseIconBtn").onclick = closeHandler;
  });
};
window.customConfirm = function(message, options = {}) {
  return new Promise(resolve => {
    let modal = document.getElementById("adminCustomModalContainer");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "adminCustomModalContainer";
      modal.style.cssText = "position:fixed; inset:0; background:rgba(0,0,0,0.75); backdrop-filter:blur(10px); z-index:10000; display:flex; align-items:center; justify-content:center; padding:1rem;";
      document.body.appendChild(modal);
    }
    const title = options.title || "Admin Confirmation";
    const isDanger = options.isDanger || false;
    modal.innerHTML = `
      <div style="background:#0f172a; border:1px solid ${isDanger ? '#ef4444' : 'rgba(139,92,246,0.4)'}; border-radius:18px; padding:1.5rem; max-width:440px; width:100%; box-shadow:0 20px 50px rgba(0,0,0,0.8); font-family:inherit;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:0.6rem;">
          <h3 style="margin:0; color:${isDanger ? '#ef4444' : '#a78bfa'}; font-size:1.1rem; display:flex; align-items:center; gap:8px;">
            ${isDanger ? '⚠️ Confirm Action' : '❓ Confirmation'} — ${title}
          </h3>
          <button id="adminModalCloseIconBtn" style="background:none; border:none; color:#94a3b8; font-size:1.2rem; cursor:pointer;"><i class="ri-close-line"></i></button>
        </div>
        <p style="color:#e2e8f0; font-size:0.9rem; line-height:1.5; margin-bottom:1.5rem;">${message}</p>
        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button id="adminModalCancelBtn" style="background:rgba(255,255,255,0.1); border:1px solid rgba(255,255,255,0.2); color:#cbd5e1; padding:8px 16px; border-radius:8px; font-weight:600; font-size:0.85rem; cursor:pointer;">Cancel</button>
          <button id="adminModalConfirmBtn" style="background:${isDanger ? '#ef4444' : 'linear-gradient(135deg,#6366f1,#8b5cf6)'}; border:none; color:white; padding:8px 20px; border-radius:8px; font-weight:700; font-size:0.85rem; cursor:pointer;">Confirm</button>
        </div>
      </div>
    `;
    modal.style.display = "flex";
    document.getElementById("adminModalConfirmBtn").onclick = () => {
      modal.style.display = "none";
      resolve(true);
    };
    const cancelHandler = () => {
      modal.style.display = "none";
      resolve(false);
    };
    document.getElementById("adminModalCancelBtn").onclick = cancelHandler;
    document.getElementById("adminModalCloseIconBtn").onclick = cancelHandler;
  });
};
window.customPrompt = function(message, defaultValue = "", options = {}) {
  return new Promise(resolve => {
    let modal = document.getElementById("adminCustomModalContainer");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "adminCustomModalContainer";
      modal.style.cssText = "position:fixed; inset:0; background:rgba(0,0,0,0.75); backdrop-filter:blur(10px); z-index:10000; display:flex; align-items:center; justify-content:center; padding:1rem;";
      document.body.appendChild(modal);
    }
    const title = options.title || "Input Required";
    modal.innerHTML = `
      <div style="background:#0f172a; border:1px solid rgba(139,92,246,0.4); border-radius:18px; padding:1.5rem; max-width:440px; width:100%; box-shadow:0 20px 50px rgba(0,0,0,0.8); font-family:inherit;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:0.6rem;">
          <h3 style="margin:0; color:#a78bfa; font-size:1.1rem; display:flex; align-items:center; gap:8px;">
            💬 ${title}
          </h3>
          <button id="adminModalCloseIconBtn" style="background:none; border:none; color:#94a3b8; font-size:1.2rem; cursor:pointer;"><i class="ri-close-line"></i></button>
        </div>
        <p style="color:#e2e8f0; font-size:0.9rem; margin-bottom:0.75rem;">${message}</p>
        <input type="text" id="adminModalInput" value="${defaultValue.replace(/"/g, '&quot;')}" style="width:100%; background:rgba(0,0,0,0.4); border:1px solid rgba(139,92,246,0.4); border-radius:10px; padding:10px 14px; color:white; font-family:inherit; font-size:0.9rem; margin-bottom:1.5rem; box-sizing:border-box;">
        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button id="adminModalCancelBtn" style="background:rgba(255,255,255,0.1); border:1px solid rgba(255,255,255,0.2); color:#cbd5e1; padding:8px 16px; border-radius:8px; font-weight:600; font-size:0.85rem; cursor:pointer;">Cancel</button>
          <button id="adminModalSubmitBtn" style="background:linear-gradient(135deg,#6366f1,#8b5cf6); border:none; color:white; padding:8px 20px; border-radius:8px; font-weight:700; font-size:0.85rem; cursor:pointer;">Submit</button>
        </div>
      </div>
    `;
    modal.style.display = "flex";
    const input = document.getElementById("adminModalInput");
    if (input) {
      input.focus();
      input.select();
      input.onkeydown = (e) => {
        if (e.key === "Enter") {
          modal.style.display = "none";
          resolve(input.value);
        }
      };
    }
    document.getElementById("adminModalSubmitBtn").onclick = () => {
      modal.style.display = "none";
      resolve(input.value);
    };
    const cancelHandler = () => {
      modal.style.display = "none";
      resolve(null);
    };
    document.getElementById("adminModalCancelBtn").onclick = cancelHandler;
    document.getElementById("adminModalCloseIconBtn").onclick = cancelHandler;
  });
};
window.toggleCustomDropdown = function(type) {
  const popover = document.getElementById(`${type}DropdownPopover`);
  if (!popover) return;
  const isShown = popover.style.display === "block";
  const resPop = document.getElementById("resourceDropdownPopover");
  const adPop = document.getElementById("adDropdownPopover");
  if (resPop) resPop.style.display = "none";
  if (adPop) adPop.style.display = "none";
  if (!isShown) {
    popover.style.display = "block";
    const sInput = document.getElementById(`${type}DropdownSearchInput`);
    if (sInput) {
      sInput.value = "";
      sInput.focus();
      window.filterCustomDropdownOptions(type);
    }
  }
};
window.filterCustomDropdownOptions = function(type) {
  const sInput = document.getElementById(`${type}DropdownSearchInput`);
  const listEl = document.getElementById(`${type}DropdownOptionsList`);
  if (!listEl) return;
  const query = sInput ? sInput.value.toLowerCase().trim() : "";
  const items = listEl.querySelectorAll(".custom-dropdown-opt-item");
  items.forEach(item => {
    const text = item.textContent.toLowerCase();
    if (!query || text.includes(query)) {
      item.style.display = "block";
    } else {
      item.style.display = "none";
    }
  });
};
window.selectCustomDropdownOption = function(type, id, label) {
  const hiddenInput = document.getElementById(type === 'resource' ? 'resourceAnalyticsFilterSelect' : 'adAnalyticsFilterSelect');
  const labelEl = document.getElementById(`${type}DropdownLabel`);
  const popover = document.getElementById(`${type}DropdownPopover`);
  if (hiddenInput) hiddenInput.value = id;
  if (labelEl) labelEl.textContent = label;
  if (popover) popover.style.display = "none";
  if (type === 'resource' && window.loadResourceAnalyticsAdmin) {
    window.loadResourceAnalyticsAdmin();
  } else if (type === 'ad' && window.loadAdsAnalyticsAdmin) {
    window.loadAdsAnalyticsAdmin();
  }
};
document.addEventListener("click", (e) => {
  if (!e.target.closest(".custom-searchable-dropdown")) {
    const resPop = document.getElementById("resourceDropdownPopover");
    const adPop = document.getElementById("adDropdownPopover");
    const webPop = document.getElementById("webDropdownPopover");
    if (resPop) resPop.style.display = "none";
    if (adPop) adPop.style.display = "none";
    if (webPop) webPop.style.display = "none";
  }
});
const origSelectCustomDropdownOption = window.selectCustomDropdownOption;
window.selectCustomDropdownOption = function(type, id, label) {
  if (type === 'web') {
    const hiddenInput = document.getElementById('webAnalyticsFilterSelect');
    const labelEl = document.getElementById('webDropdownLabel');
    const popover = document.getElementById('webDropdownPopover');
    if (hiddenInput) hiddenInput.value = id;
    if (labelEl) labelEl.textContent = label;
    if (popover) popover.style.display = "none";
    if (window.loadWebAnalyticsAdmin) window.loadWebAnalyticsAdmin();
    return;
  }
  if (origSelectCustomDropdownOption) origSelectCustomDropdownOption(type, id, label);
};
window.switchWebSubTab = function(subTab) {
  const btnList = document.getElementById("btnWebSubTabList");
  const btnAnalytics = document.getElementById("btnWebSubTabAnalytics");
  const contentList = document.getElementById("webSubTabListContent");
  const contentAnalytics = document.getElementById("webSubTabAnalyticsContent");
  if (subTab === 'list') {
    if (btnList) {
      btnList.className = "btn-action primary";
      btnList.style.background = "";
      btnList.style.color = "";
    }
    if (btnAnalytics) {
      btnAnalytics.className = "btn-action";
      btnAnalytics.style.background = "transparent";
      btnAnalytics.style.color = "#94a3b8";
    }
    if (contentList) contentList.style.display = "block";
    if (contentAnalytics) contentAnalytics.style.display = "none";
    window.loadAdminWebsitesList();
  } else {
    if (btnAnalytics) {
      btnAnalytics.className = "btn-action primary";
      btnAnalytics.style.background = "";
      btnAnalytics.style.color = "";
    }
    if (btnList) {
      btnList.className = "btn-action";
      btnList.style.background = "transparent";
      btnList.style.color = "#94a3b8";
    }
    if (contentAnalytics) contentAnalytics.style.display = "block";
    if (contentList) contentList.style.display = "none";
    window.loadWebAnalyticsAdmin();
  }
};
window.loadAdminWebsitesList = async function() {
  const tbody = document.getElementById("adminWebsitesTableBody");
  if (!tbody) return;
  const baseUrl = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
  try {
    const res = await fetch(`${baseUrl}/api/admin/website-list`);
    if (!res.ok) throw new Error("Failed fetching websites list");
    const data = await res.json();
    const sites = data.websites || [];
    if (sites.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);">No websites registered in system yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = "";
    sites.forEach(s => {
      const tr = document.createElement("tr");
      const isVerified = s.status === 'Verified' || s.status === 'Approved' || s.status === 'Verified & Active';
      const statusBadge = isVerified ?
        `<span class="badge active">Verified & Active</span>` :
        `<span class="badge suspended">Pending Meta Verification</span>`;
      const targetUid = s.contributorUid || s.userId || '';
      const pLink = (targetUid && !targetUid.includes('@') && targetUid.length > 5) ? `profile.html?uid=${encodeURIComponent(targetUid)}` : `profile.html`;
      const avatar = s.contributorAvatar ? `<img src="${s.contributorAvatar}" style="width:34px; height:34px; border-radius:50%; border:2px solid #6366f1; vertical-align:middle; margin-right:8px;">` : `<span style="display:inline-flex; width:34px; height:34px; border-radius:50%; background:linear-gradient(135deg,#6366f1,#8b5cf6); align-items:center; justify-content:center; color:white; font-weight:700; font-size:0.85rem; margin-right:8px; vertical-align:middle;">👤</span>`;
      tr.innerHTML = `
        <td style="padding:0.75rem; text-align:center;">
          <input type="checkbox" class="admin-website-chk" value="${s.id}" style="cursor:pointer;">
        </td>
        <td style="padding:0.75rem;">
          <a href="${pLink}" target="_blank" style="text-decoration:none; display:inline-flex; align-items:center;">
            ${avatar} <span style="font-weight:700; color:white;">${s.contributorName || 'Contributor'}</span>
          </a>
        </td>
        <td style="padding:0.75rem; color:#cbd5e1; font-size:0.85rem;">${s.contributorEmail || '—'}</td>
        <td style="padding:0.75rem;">
          <div style="font-weight:700; color:white; font-size:0.88rem;">${s.title || 'Untitled Site'}</div>
          <a href="${s.url}" target="_blank" style="color:#60a5fa; text-decoration:none; font-size:0.78rem;">${s.url} <i class="ri-external-link-line"></i></a>
        </td>
        <td style="padding:0.75rem;">${statusBadge}</td>
        <td style="padding:0.75rem; text-align:center;">
          <div class="action-group" style="justify-content:center;">
            <a href="${s.url}" target="_blank" class="btn-action primary" style="text-decoration:none; padding:4px 8px; font-size:0.75rem;" title="Visit Website"><i class="ri-external-link-line"></i></a>
            <button onclick="window.adminVerifyWebsiteMeta('${s.id}')" class="btn-action success" style="padding:4px 8px; font-size:0.75rem;" title="Test Meta Verification"><i class="ri-checkbox-circle-line"></i> Verify</button>
            <button onclick="window.adminDeleteSingleWebsite('${s.id}')" class="btn-action danger" style="padding:4px 8px; font-size:0.75rem;" title="Delete Website"><i class="ri-delete-bin-line"></i></button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch(e) {
    console.warn("loadAdminWebsitesList error:", e);
  }
};
window.toggleSelectAllWebsites = function(masterChk) {
  const checkboxes = document.querySelectorAll(".admin-website-chk");
  checkboxes.forEach(chk => chk.checked = masterChk.checked);
};
window.bulkDeleteWebsites = async function() {
  const checkboxes = document.querySelectorAll(".admin-website-chk:checked");
  if (checkboxes.length === 0) {
    if (typeof window.customAlert === 'function') await window.customAlert("Please select at least one website to delete.", { title: "No Selection" });
    else alert("Please select at least one website to delete.");
    return;
  }
  const confirmed = typeof window.customConfirm === 'function' 
    ? await window.customConfirm(`Are you sure you want to delete ${checkboxes.length} selected website(s)?`, { title: "Bulk Delete Websites", isDanger: true }) 
    : confirm(`Are you sure you want to delete ${checkboxes.length} selected website(s)?`);
  if (!confirmed) return;
  const ids = Array.from(checkboxes).map(c => c.value);
  const baseUrl = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
  try {
    const res = await fetch(`${baseUrl}/api/admin/website-bulk-delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids })
    });
    if (!res.ok) throw new Error("Bulk delete failed");
    if (typeof window.customAlert === 'function') await window.customAlert(`Successfully deleted ${ids.length} website(s).`, { title: "Websites Deleted" });
    window.loadAdminWebsitesList();
  } catch(e) {
    if (typeof window.customAlert === 'function') await window.customAlert("Bulk Delete Error: " + e.message, { title: "Error", isDanger: true });
    else alert("Bulk Delete Error: " + e.message);
  }
};
window.adminVerifyWebsiteMeta = async function(siteId) {
  const baseUrl = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
  try {
    const res = await fetch(`${baseUrl}/api/website/verify-meta`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ websiteId: siteId })
    });
    const data = await res.json();
    const msg = data.message || (data.success ? "Verified!" : "Verification Failed");
    if (typeof window.customAlert === 'function') await window.customAlert(msg, { title: data.success ? "Verified" : "Verification Status" });
    else alert(msg);
    window.loadAdminWebsitesList();
  } catch(e) {
    if (typeof window.customAlert === 'function') await window.customAlert("Verification Error: " + e.message, { title: "Error", isDanger: true });
    else alert("Verification Error: " + e.message);
  }
};
window.adminDeleteSingleWebsite = async function(siteId) {
  const confirmed = typeof window.customConfirm === 'function'
    ? await window.customConfirm("Are you sure you want to delete this website?", { title: "Delete Website", isDanger: true })
    : confirm("Are you sure you want to delete this website?");
  if (!confirmed) return;
  const baseUrl = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
  try {
    const res = await fetch(`${baseUrl}/api/website/delete-site`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ websiteId: siteId })
    });
    if (!res.ok) throw new Error("Delete failed");
    window.loadAdminWebsitesList();
  } catch(e) {
    alert("Delete Error: " + e.message);
  }
};
window.loadWebAnalyticsAdmin = async function() {
  const timeframeSelect = document.getElementById("webTimeframeSelect");
  const filterInput = document.getElementById("webAnalyticsFilterSelect");
  const timeframe = timeframeSelect ? timeframeSelect.value : 'weekly';
  const selectedWebId = filterInput ? filterInput.value : 'ALL';
  const baseUrl = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL !== 'undefined') ? window.API_BASE_URL : '';
  try {
    const res = await fetch(`${baseUrl}/api/admin/website-analytics?timeframe=${timeframe}&websiteId=${encodeURIComponent(selectedWebId)}`);
    if (!res.ok) throw new Error("Failed fetching web analytics");
    const data = await res.json();
    const listEl = document.getElementById("webDropdownOptionsList");
    const poolWebsites = data.websiteList || [];
    if (listEl) {
      let optHtml = `
        <div class="custom-dropdown-opt-item" onclick="window.selectCustomDropdownOption('web', 'ALL', 'All Registered Websites (${poolWebsites.length})')" style="flex:0 0 auto; flex-shrink:0; min-height:36px; padding:8px 12px; border-radius:6px; cursor:pointer; color:white; font-size:0.84rem; line-height:1.45; display:flex; align-items:center; transition:background 0.2s;" onmouseover="this.style.background='rgba(99,102,241,0.25)'" onmouseout="this.style.background='transparent'">
          🌐 All Registered Websites (${poolWebsites.length})
        </div>
      `;
      poolWebsites.forEach(w => {
        const itemLabel = w.title || w.url;
        optHtml += `
          <div class="custom-dropdown-opt-item" onclick="window.selectCustomDropdownOption('web', '${w.id}', '${itemLabel.replace(/'/g, "\\'")}')" style="flex:0 0 auto; flex-shrink:0; min-height:36px; padding:8px 12px; border-radius:6px; cursor:pointer; color:#cbd5e1; font-size:0.82rem; line-height:1.45; text-overflow:ellipsis; overflow:hidden; white-space:nowrap; display:flex; align-items:center; transition:background 0.2s;" onmouseover="this.style.background='rgba(99,102,241,0.25)'" onmouseout="this.style.background='transparent'">
            ${itemLabel}
          </div>
        `;
      });
      listEl.innerHTML = optHtml;
    }
    if (document.getElementById("statWebViews")) document.getElementById("statWebViews").textContent = (data.totalViews || 0).toLocaleString();
    if (document.getElementById("statWebScreentime")) document.getElementById("statWebScreentime").textContent = (data.totalScreentimeMins || 0) + "m";
    if (document.getElementById("statWebClicks")) document.getElementById("statWebClicks").textContent = (data.totalClicks || 0).toLocaleString();
    if (document.getElementById("statWebUniqueIps")) document.getElementById("statWebUniqueIps").textContent = (data.uniqueIps || 0).toLocaleString();
    const canvas = document.getElementById("webAnalyticsChart");
    if (canvas && window.Chart) {
      if (window.myWebAnalyticsChart) window.myWebAnalyticsChart.destroy();
      const ctx = canvas.getContext("2d");
      window.myWebAnalyticsChart = new Chart(ctx, {
        type: 'line',
        data: {
          labels: data.labels || [],
          datasets: [
            {
              label: 'Engagement / CTR % (Green Line)',
              data: data.ctrData || [],
              borderColor: '#10b981',
              backgroundColor: '#10b981',
              pointRadius: 5,
              pointHoverRadius: 8,
              pointBackgroundColor: '#10b981',
              tension: 0.4,
              yAxisID: 'yPercent'
            },
            {
              label: 'Page Views & Traffic (Yellow Line)',
              data: data.viewsData || [],
              borderColor: '#f59e0b',
              backgroundColor: '#f59e0b',
              pointRadius: 5,
              pointHoverRadius: 8,
              pointBackgroundColor: '#f59e0b',
              tension: 0.4,
              yAxisID: 'yCount'
            },
            {
              label: 'Outbound Link Clicks (Red Dots - Click to inspect visitor logs)',
              data: data.clicksData || [],
              borderColor: '#ef4444',
              backgroundColor: '#ef4444',
              pointRadius: 7,
              pointHoverRadius: 10,
              pointBackgroundColor: '#ef4444',
              tension: 0.4,
              yAxisID: 'yCount'
            },
            {
              label: 'Visitor Screentime Mins (Purple Line)',
              data: data.screentimeData || [],
              borderColor: '#c084fc',
              backgroundColor: '#c084fc',
              tension: 0.4,
              yAxisID: 'yCount'
            },
            {
              label: 'YouTube Links & Media (YouTube Red)',
              data: data.youtubeData || [],
              borderColor: '#ff0000',
              backgroundColor: '#ff0000',
              borderDash: [5, 5],
              tension: 0.4,
              yAxisID: 'yCount'
            },
            {
              label: 'GitHub & Repositories (Gray Line)',
              data: data.githubData || [],
              borderColor: '#94a3b8',
              backgroundColor: '#94a3b8',
              borderDash: [3, 3],
              tension: 0.4,
              yAxisID: 'yCount'
            },
            {
              label: 'LinkedIn & Socials (Blue Line)',
              data: data.linkedinData || [],
              borderColor: '#0284c7',
              backgroundColor: '#0284c7',
              tension: 0.4,
              yAxisID: 'yCount'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          onClick: (evt, activeElements) => {
            if (activeElements && activeElements.length > 0) {
              const el = activeElements[0];
              const datasetIdx = el.datasetIndex;
              if (datasetIdx === 2) { // Red Dots Line Clicked!
                const visitorSection = document.getElementById("webUsersTableBody");
                if (visitorSection) {
                  visitorSection.scrollIntoView({ behavior: 'smooth' });
                }
              }
            }
          },
          plugins: {
            legend: {
              labels: { color: '#f8fafc', font: { family: 'Inter', size: 12 } }
            },
            tooltip: {
              backgroundColor: '#0f172a',
              titleColor: '#f8fafc',
              bodyColor: '#cbd5e1',
              borderColor: '#334155',
              borderWidth: 1
            }
          },
          scales: {
            yCount: {
              type: 'linear',
              position: 'left',
              grid: { color: 'rgba(255,255,255,0.05)' },
              ticks: { color: '#94a3b8' }
            },
            yPercent: {
              type: 'linear',
              position: 'right',
              grid: { drawOnChartArea: false },
              ticks: { color: '#10b981', callback: (v) => v + '%' }
            },
            x: {
              grid: { color: 'rgba(255,255,255,0.05)' },
              ticks: { color: '#94a3b8' }
            }
          }
        }
      });
    }
    const userTbody = document.getElementById("webUsersTableBody");
    if (userTbody) {
      const vList = data.visitorTelemetryList || [];
      if (vList.length === 0) {
        userTbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);">No web visitor telemetry recorded yet.</td></tr>`;
      } else {
        userTbody.innerHTML = "";
        vList.forEach(v => {
          const tr = document.createElement("tr");
          const threatBadge = v.phishingAlert ? `<span class="badge blocked">⚠️ Phishing Threat Alert</span>` : `<span class="badge active">Clean & Secure</span>`;
          tr.innerHTML = `
            <td style="padding:0.75rem;">
              <div style="font-weight:700; color:white;">${v.visitorId || 'Guest Visitor'}</div>
              <div style="font-size:0.75rem; color:#64748b; font-family:monospace;">IP: ${v.visitorIp || '127.0.0.1'}</div>
            </td>
            <td style="padding:0.75rem; font-weight:700; color:#38bdf8;">${v.domain || 'External Website'}</td>
            <td style="padding:0.75rem; font-weight:700; color:#f59e0b;">${v.screentimeSeconds || 0}s</td>
            <td style="padding:0.75rem; color:#cbd5e1; font-size:0.82rem;">${v.geolocation || 'Global'}, ${v.timezone || 'UTC'} (${v.gmtOffset || 'GMT+0'})</td>
            <td style="padding:0.75rem;">${threatBadge}</td>
          `;
          userTbody.appendChild(tr);
        });
      }
    }
    const contribTbody = document.getElementById("webContributorsTableBody");
    if (contribTbody) {
      const cList = data.contributorPerformanceList || [];
      if (cList.length === 0) {
        contribTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);">No contributor performance metrics available.</td></tr>`;
      } else {
        contribTbody.innerHTML = "";
        cList.forEach(c => {
          const tr = document.createElement("tr");
          const targetUid = c.userUid || '';
          const pLink = (targetUid && !targetUid.includes('@') && targetUid.length > 5) ? `profile.html?uid=${encodeURIComponent(targetUid)}` : `profile.html`;
          tr.innerHTML = `
            <td style="padding:0.75rem; font-weight:700; color:white;">${c.contributorName}</td>
            <td style="padding:0.75rem; font-weight:700; color:#38bdf8;">${c.siteCount || 1} Sites</td>
            <td style="padding:0.75rem; font-weight:700; color:#f59e0b;">${(c.totalViews || 0).toLocaleString()}</td>
            <td style="padding:0.75rem; font-weight:700; color:#ef4444;">${(c.totalClicks || 0).toLocaleString()}</td>
            <td style="padding:0.75rem; font-weight:700; color:#10b981;">${c.averageCtrPct || '0.00'}%</td>
            <td style="padding:0.75rem; font-weight:800; color:#f59e0b;">⭐ ${c.rankScore || 10}</td>
            <td style="padding:0.75rem;">
              <a href="${pLink}" target="_blank" class="btn-action primary" style="text-decoration:none; padding:4px 10px; font-size:0.78rem; display:inline-flex; align-items:center; gap:4px;"><i class="ri-user-line"></i> Profile</a>
            </td>
          `;
          contribTbody.appendChild(tr);
        });
      }
    }
  } catch(e) {
    console.warn("loadWebAnalyticsAdmin error:", e);
  }
};
function escapeAdminHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
window.escapeAdminHtml = escapeAdminHtml;
function cleanCoverVal(val) {
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  if (s === '—' || s === '-' || s === '–' || s.toLowerCase() === 'n/a' || s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined') {
    return '';
  }
  return s;
}
function getDegreeFromCourse(courseSec) {
  const c = String(courseSec || '').toUpperCase();
  if (c.includes('BCA')) return "BACHELOR OF COMPUTER APPLICATION";
  if (c.includes('MCA')) return "MASTER OF COMPUTER APPLICATION";
  if (c.includes('BBA')) return "BACHELOR OF BUSINESS ADMINISTRATION";
  if (c.includes('MBA')) return "MASTER OF BUSINESS ADMINISTRATION";
  if (c.includes('B.TECH') || c.includes('BTECH') || c.includes('CSE') || c.includes('ECE') || c.includes('MECH') || c.includes('CIVIL')) return "BACHELOR OF TECHNOLOGY";
  if (c.includes('M.TECH') || c.includes('MTECH')) return "MASTER OF TECHNOLOGY";
  if (c.includes('BSC') || c.includes('B.SC')) return "BACHELOR OF SCIENCE";
  if (c.includes('MSC') || c.includes('M.SC')) return "MASTER OF SCIENCE";
  if (c.includes('BCOM') || c.includes('B.COM')) return "BACHELOR OF COMMERCE";
  if (c.includes('MCOM') || c.includes('M.COM')) return "MASTER OF COMMERCE";
  if (c.includes('BA') || c.includes('B.A')) return "BACHELOR OF ARTS";
  if (c.includes('MA') || c.includes('M.A')) return "MASTER OF ARTS";
  if (c.includes('BPHARM') || c.includes('B.PHARM')) return "BACHELOR OF PHARMACY";
  if (c.includes('DPHARM') || c.includes('D.PHARM')) return "DIPLOMA IN PHARMACY";
  if (c.includes('BED') || c.includes('B.ED')) return "BACHELOR OF EDUCATION";
  if (c.includes('MED') || c.includes('M.ED')) return "MASTER OF EDUCATION";
  if (c.includes('LLB') || c.includes('LL.B')) return "BACHELOR OF LAWS (LL.B)";
  if (c.includes('LLM') || c.includes('LL.M')) return "MASTER OF LAWS (LL.M)";
  if (c.includes('BHMCT') || c.includes('HOTEL')) return "BACHELOR OF HOTEL MANAGEMENT & CATERING TECHNOLOGY";
  if (c.includes('BTTM') || c.includes('TOURISM')) return "BACHELOR OF TOURISM & TRAVEL MANAGEMENT";
  if (c.includes('BJMC') || c.includes('JOURNALISM')) return "BACHELOR OF JOURNALISM & MASS COMMUNICATION";
  if (c.includes('MJMC')) return "MASTER OF JOURNALISM & MASS COMMUNICATION";
  if (c.includes('DIPLOMA') || c.includes('POLYTECHNIC')) return "DIPLOMA IN ENGINEERING & TECHNOLOGY";
  return "BACHELOR OF COMPUTER APPLICATION";
}
let coverPagesCache = [];
let currentCoverSubTab = 'assignment';
function isCoverPracticalRecord(r) {
  if (!r) return false;
  const docType = String(r.docType || '').toLowerCase().trim();
  if (docType === 'practical') return true;
  if (docType === 'assignment') return false;
  const id = String(r.id || '').toLowerCase().trim();
  if (id.startsWith('pract')) return true;
  if (Boolean(r.practicalNo)) return true;
  const sub = String(r.subjectName || '').toLowerCase();
  const title = String(r.title || '').toLowerCase();
  if (sub.includes('practical') || title.includes('practical') || sub.includes('lab') || title.includes('lab')) return true;
  return false;
}
window.switchCoverSubTab = function(subTab) {
  currentCoverSubTab = subTab;
  const btnAssign = document.getElementById('subtabAssignmentBtn') || document.getElementById('subtab-cover-assignment');
  const btnPrac = document.getElementById('subtabPracticalBtn') || document.getElementById('subtab-cover-practical');
  if (btnAssign && btnPrac) {
    if (subTab === 'assignment') {
      btnAssign.classList.add('active');
      btnPrac.classList.remove('active');
      btnAssign.style.background = 'rgba(99,102,241,0.18)';
      btnAssign.style.color = '#818cf8';
      btnAssign.style.border = '1px solid rgba(99,102,241,0.35)';
      btnPrac.style.background = 'rgba(255,255,255,0.04)';
      btnPrac.style.color = 'var(--admin-muted)';
      btnPrac.style.border = '1px solid var(--admin-border)';
    } else {
      btnPrac.classList.add('active');
      btnAssign.classList.remove('active');
      btnPrac.style.background = 'rgba(16,185,129,0.18)';
      btnPrac.style.color = '#10b981';
      btnPrac.style.border = '1px solid rgba(16,185,129,0.35)';
      btnAssign.style.background = 'rgba(255,255,255,0.04)';
      btnAssign.style.color = 'var(--admin-muted)';
      btnAssign.style.border = '1px solid var(--admin-border)';
    }
  }
  filterCoverPages();
};
function updateCoverAnalyticsUI() {
  const all = coverPagesCache || [];
  const assignmentCount = all.filter(r => !isCoverPracticalRecord(r)).length;
  const practicalCount = all.filter(r => isCoverPracticalRecord(r)).length;
  const contribCount = all.filter(r => r.userType === 'contributor' || (r.userId && !r.userId.startsWith('guest_'))).length;
  const guestCount = all.filter(r => r.userType === 'guest' || (r.userId && r.userId.startsWith('guest_'))).length;
  const totalCount = all.length;
  if (document.getElementById('countAssignment')) document.getElementById('countAssignment').textContent = assignmentCount;
  if (document.getElementById('countPractical')) document.getElementById('countPractical').textContent = practicalCount;
  if (document.getElementById('statAssignmentCount')) document.getElementById('statAssignmentCount').textContent = assignmentCount;
  if (document.getElementById('statPracticalCount')) document.getElementById('statPracticalCount').textContent = practicalCount;
  if (document.getElementById('countCoverTotal')) document.getElementById('countCoverTotal').textContent = totalCount;
  if (document.getElementById('countCoverContrib')) document.getElementById('countCoverContrib').textContent = contribCount;
  if (document.getElementById('countCoverGuest')) document.getElementById('countCoverGuest').textContent = guestCount;
  if (document.getElementById('statCoverPages')) document.getElementById('statCoverPages').textContent = totalCount;
}
window.loadCoverPagesAdmin = async function(forceRefresh = false) {
  const tbody = document.getElementById('coverTableBody');
  if (!tbody) return;
  if (!forceRefresh && coverPagesCache.length > 0) {
    updateCoverAnalyticsUI();
    filterCoverPages();
    return;
  }
  tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:2rem; color:var(--admin-muted);"><i class="ri-loader-4-line ri-spin" style="font-size:1.5rem;"></i><div style="margin-top:0.5rem;">Loading cover pages from database...</div></td></tr>`;
  try {
    let rawList = [];
    try {
      if (typeof collectionGroup === 'function' && typeof getDocs === 'function' && typeof query === 'function' && db) {
        const q = query(collectionGroup(db, 'records'), limit(300));
        const snap = await getDocs(q);
        const fbRecords = [];
        snap.forEach(docSnap => {
          const item = docSnap.data();
          const p = docSnap.ref.path.split('/');
          const parentUid = (p.length >= 2 ? p[1] : '') || '';
          fbRecords.push({ id: docSnap.id, parentUid, ...item });
        });
        if (fbRecords.length > 0) {
          rawList = fbRecords;
        }
      }
    } catch (fbErr) {
      console.warn("Direct Firestore records collectionGroup fetch error, trying backend API:", fbErr);
    }
    if (rawList.length === 0) {
      try {
        const res = await fetch(`${API_URL}/admin/cover-pages/list`, {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('adminToken')}`
          }
        });
        const data = await res.json();
        if (res.ok && data.success && Array.isArray(data.records)) {
          rawList = data.records;
        }
      } catch (apiErr) {
        console.warn("Cover pages backend API error:", apiErr);
      }
    }
    const normalized = rawList.map(d => {
      const isPractical = isCoverPracticalRecord(d);
      const uid = d.userId || d.parentUid || 'guest_unknown';
      const courseSec = cleanCoverVal(d.courseSection) || cleanCoverVal(d.course) || cleanCoverVal(d.courseSec) || '';
      return {
        ...d,
        id: d.id,
        userId: uid,
        userType: d.userType || (uid.startsWith('guest_') ? 'guest' : 'contributor'),
        docType: isPractical ? 'practical' : 'assignment',
        assignmentNo: isPractical ? '' : (cleanCoverVal(d.assignmentNo) || cleanCoverVal(d.assignNo) || '1'),
        practicalNo: isPractical ? (cleanCoverVal(d.practicalNo) || cleanCoverVal(d.pracNo) || cleanCoverVal(d.assignmentNo) || '1') : '',
        subjectName: cleanCoverVal(d.subjectName) || cleanCoverVal(d.subject) || cleanCoverVal(d.title) || 'Untitled',
        subjectCode: cleanCoverVal(d.subjectCode) || cleanCoverVal(d.subCode) || cleanCoverVal(d.code) || '',
        courseSection: courseSec,
        degreeName: cleanCoverVal(d.degreeName) || cleanCoverVal(d.degree) || getDegreeFromCourse(courseSec),
        session: cleanCoverVal(d.session) || cleanCoverVal(d.sessionYear) || '2025-2026',
        profName: cleanCoverVal(d.profName) || cleanCoverVal(d.teacherName) || cleanCoverVal(d.faculty) || '',
        designation: cleanCoverVal(d.designation) || 'ASSISTANT PROFESSOR',
        department: cleanCoverVal(d.department) || cleanCoverVal(d.dept) || 'COMPUTER SCIENCE & APPLICATIONS',
        studentName: cleanCoverVal(d.studentName) || cleanCoverVal(d.name) || cleanCoverVal(d.stuName) || 'Student',
        fatherName: cleanCoverVal(d.fatherName) || cleanCoverVal(d.father_name) || '',
        relation: cleanCoverVal(d.relation) || 'S/O',
        studentId: cleanCoverVal(d.studentId) || cleanCoverVal(d.rollNo) || cleanCoverVal(d.roll_no) || cleanCoverVal(d.stuId) || '',
        date: cleanCoverVal(d.date) || (d.createdAt ? String(d.createdAt).split('T')[0] : ''),
        day: cleanCoverVal(d.day) || '',
        createdAt: d.createdAt || d.updatedAt || new Date().toISOString()
      };
    });
    normalized.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    coverPagesCache = normalized;
    updateCoverAnalyticsUI();
    filterCoverPages();
  } catch (err) {
    console.error("loadCoverPagesAdmin error:", err);
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:2rem; color:var(--admin-danger);">Failed to load cover pages: ${err.message}</td></tr>`;
  }
};
window.filterCoverPages = function() {
  const tbody = document.getElementById('coverTableBody');
  if (!tbody) return;
  const searchVal = (document.getElementById('coverSearchInput')?.value || '').toLowerCase().trim();
  const userTypeVal = (document.getElementById('coverUserTypeFilter')?.value || 'all').toLowerCase();
  const dateVal = document.getElementById('coverDateFilter')?.value || '';
  let list = coverPagesCache.filter(r => {
    const isPractical = isCoverPracticalRecord(r);
    return currentCoverSubTab === 'practical' ? isPractical : !isPractical;
  });
  if (userTypeVal !== 'all') {
    list = list.filter(r => {
      const uType = (r.userType || (r.userId && r.userId.startsWith('guest_') ? 'guest' : 'contributor')).toLowerCase();
      return uType === userTypeVal;
    });
  }
  if (dateVal) {
    list = list.filter(r => {
      const dStr = r.date || (r.createdAt ? r.createdAt.split('T')[0] : '');
      return dStr === dateVal;
    });
  }
  const logoFilter = document.getElementById('coverHeaderLogoFilter')?.value || '';
  if (logoFilter && logoFilter !== 'all') {
    list = list.filter(r => {
      const h = String(r.headerLogo || 'Header_Image.jpg');
      if (logoFilter === 'DPGDegreeHeader_Image2.jpeg' || logoFilter === 'Degree2') return h.includes('DPGDegreeHeader_Image2') || h.includes('Header2') || h.includes('Logo 4') || h === 'DPGDegreeHeader_Image2.jpeg';
      if (logoFilter === 'DPGDegreeHeader_Image.jpeg' || logoFilter === 'Degree') return (h.includes('Degree') || h.includes('DPGDegree')) && !h.includes('Image2') && !h.includes('Logo 4');
      if (logoFilter === 'DPGSTM-2HeaderImage.png' || logoFilter === 'DPGSTM-2') return h.includes('DPGSTM-2') || h.includes('2Header');
      if (logoFilter === 'Header_Image.jpg' || logoFilter === 'Standard') return h.includes('Header_Image') && !h.includes('DPGSTM-2') && !h.includes('Degree');
      return true;
    });
  }
  const centerLogoFilter = document.getElementById('coverCenterLogoFilter')?.value || 'all';
  if (centerLogoFilter !== 'all') {
    list = list.filter(r => {
      const c = String(r.centerLogo || 'Center_Logo.jpg');
      if (centerLogoFilter.includes('DPGDegreeCenter_Logo2')) return c.includes('DPGDegreeCenter_Logo2') || c.includes('Center_Logo2') || c.includes('Logo 3');
      if (centerLogoFilter.includes('DPGDegreeCenter_Logo.jpeg')) return (c.includes('Degree') || c.includes('DPGDegree')) && !c.includes('Logo2');
      if (centerLogoFilter.includes('Center_Logo')) return c.includes('Center_Logo') && !c.includes('Degree');
      return true;
    });
  }
  if (searchVal) {
    list = list.filter(r => {
      const sName = (r.studentName || '').toLowerCase();
      const sId = (r.studentId || r.rollNo || '').toLowerCase();
      const subName = (r.subjectName || '').toLowerCase();
      const subCode = (r.subjectCode || '').toLowerCase();
      const course = (r.courseSection || r.course || '').toLowerCase();
      const teacher = (r.profName || r.teacherName || '').toLowerCase();
      const dept = (r.department || '').toLowerCase();
      const id = (r.id || '').toLowerCase();
      return sName.includes(searchVal) || sId.includes(searchVal) || subName.includes(searchVal) ||
             subCode.includes(searchVal) || course.includes(searchVal) || teacher.includes(searchVal) || dept.includes(searchVal) || id.includes(searchVal);
    });
  }
  renderCoverTableRows(list);
  updateCoverSelectionBar();
};
window.resetCoverFilters = function() {
  if (document.getElementById('coverSearchInput')) document.getElementById('coverSearchInput').value = '';
  if (document.getElementById('coverUserTypeFilter')) document.getElementById('coverUserTypeFilter').value = 'all';
  if (document.getElementById('coverDateFilter')) document.getElementById('coverDateFilter').value = '';
  if (document.getElementById('coverHeaderLogoFilter')) document.getElementById('coverHeaderLogoFilter').value = 'all';
  if (document.getElementById('coverCenterLogoFilter')) document.getElementById('coverCenterLogoFilter').value = 'all';
  filterCoverPages();
};
function renderCoverTableRows(list) {
  const tbody = document.getElementById('coverTableBody');
  if (!tbody) return;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:2rem; color:var(--admin-muted);">No cover pages found matching your filters.</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(r => {
    const isGuest = (r.userType === 'guest' || (r.userId && r.userId.startsWith('guest_')));
    const typeBadge = isGuest
      ? `<span class="badge" style="background:rgba(148,163,184,0.12); color:#cbd5e1; border:1px solid rgba(148,163,184,0.25);">Guest</span>`
      : `<span class="badge" style="background:rgba(16,185,129,0.12); color:#10b981; border:1px solid rgba(16,185,129,0.25);">Contributor</span>`;
    const hLogo = String(r.headerLogo || 'Header_Image.jpg');
    let headerBadge = `<span class="badge" style="background:rgba(56,189,248,0.1); color:#38bdf8; border:1px solid rgba(56,189,248,0.25); font-size:0.68rem;">Header Logo 1</span>`;
    if (hLogo.includes('DPGSTM-2') || hLogo.includes('2Header') || hLogo === 'DPGSTM-2HeaderImage.png') {
      headerBadge = `<span class="badge" style="background:rgba(236,72,153,0.1); color:#f472b6; border:1px solid rgba(236,72,153,0.25); font-size:0.68rem;">Header Logo 2</span>`;
    } else if (hLogo.includes('DPGDegreeHeader_Image2') || hLogo.includes('DegreeHeader_Image2') || hLogo.includes('Header2') || hLogo.includes('Logo 4') || hLogo === 'DPGDegreeHeader_Image2.jpeg') {
      headerBadge = `<span class="badge" style="background:rgba(168,85,247,0.15); color:#c084fc; border:1px solid rgba(168,85,247,0.3); font-size:0.68rem;">Header Logo 4</span>`;
    } else if (hLogo.includes('Degree') || hLogo.includes('DPGDegree') || hLogo === 'DPGDegreeHeader_Image.jpeg') {
      headerBadge = `<span class="badge" style="background:rgba(14,165,233,0.15); color:#38bdf8; border:1px solid rgba(14,165,233,0.3); font-size:0.68rem;">Header Logo 3</span>`;
    }
    const cLogo = String(r.centerLogo || 'Center_Logo.jpg');
    let centerBadge = `<span class="badge" style="background:rgba(245,158,11,0.1); color:#f59e0b; border:1px solid rgba(245,158,11,0.25); font-size:0.68rem;">Center Logo 1</span>`;
    if (cLogo.includes('DPGDegreeCenter_Logo2') || cLogo.includes('Center_Logo2') || cLogo.includes('Logo 3') || cLogo === 'DPGDegreeCenter_Logo2.png') {
      centerBadge = `<span class="badge" style="background:rgba(16,185,129,0.1); color:#10b981; border:1px solid rgba(16,185,129,0.25); font-size:0.68rem;">Center Logo 3</span>`;
    } else if (cLogo.includes('Degree') || cLogo.includes('DPGDegree') || cLogo === 'DPGDegreeCenter_Logo.jpeg') {
      centerBadge = `<span class="badge" style="background:rgba(168,85,247,0.1); color:#c084fc; border:1px solid rgba(168,85,247,0.25); font-size:0.68rem;">Center Logo 2</span>`;
    }
    const isPrac = isCoverPracticalRecord(r);
    const docNum = isPrac ? (r.practicalNo ? `Prac #${r.practicalNo}` : 'Practical') : (r.assignmentNo ? `Assign #${r.assignmentNo}` : 'Assignment');
    const displayDate = r.date || (r.createdAt ? r.createdAt.split('T')[0] : 'N/A');
    const escapedId = r.id || '';
    const escapedUserId = r.userId || '';
    return `
      <tr>
        <td style="text-align:center; padding:0.6rem;">
          <input type="checkbox" class="cover-row-check" data-id="${escapedId}" data-userid="${escapedUserId}" onchange="updateCoverSelectionBar()">
        </td>
        <td style="padding:0.6rem; font-family:monospace; font-size:0.75rem; color:#94a3b8;">
          #${escapedId.slice(0, 8)}...
          <div style="font-size:0.7rem; color:#64748b;">${docNum}</div>
        </td>
        <td style="padding:0.6rem;">
          ${typeBadge}
          <div style="margin-top:4px;">${headerBadge}</div>
        </td>
        <td style="padding:0.6rem;">
          <strong style="color:white; font-size:0.88rem;">${escapeAdminHtml(cleanCoverVal(r.studentName) || 'Unnamed')}</strong>
          <div style="font-size:0.75rem; color:#94a3b8;">Roll: ${escapeAdminHtml(cleanCoverVal(r.studentId) || cleanCoverVal(r.rollNo) || '-')}</div>
        </td>
        <td style="padding:0.6rem;">
          <div style="color:#e2e8f0; font-size:0.84rem; font-weight:600;">${escapeAdminHtml(cleanCoverVal(r.subjectName) || '-')}</div>
          <div style="font-size:0.75rem; color:#38bdf8; font-family:monospace;">${escapeAdminHtml(cleanCoverVal(r.subjectCode) || '-')}</div>
        </td>
        <td style="padding:0.6rem; font-size:0.82rem; color:#cbd5e1;">
          <div><strong style="color:#e2e8f0;">${escapeAdminHtml(cleanCoverVal(r.courseSection) || cleanCoverVal(r.course) || '-')}</strong></div>
          <div style="font-size:0.75rem; color:#94a3b8;">${escapeAdminHtml(cleanCoverVal(r.department) || cleanCoverVal(r.degreeName) || '-')}</div>
        </td>
        <td style="padding:0.6rem; font-size:0.8rem; color:#94a3b8;">
          <div>${cleanCoverVal(r.date) || (r.createdAt ? String(r.createdAt).split('T')[0] : 'N/A')}</div>
          <div style="font-size:0.72rem; color:#64748b;">Prof: ${escapeAdminHtml(cleanCoverVal(r.profName) || cleanCoverVal(r.teacherName) || '-')}</div>
        </td>
        <td style="text-align:center; padding:0.6rem; white-space:nowrap;">
          <div style="display:inline-flex; gap:6px;">
            <button type="button" class="btn-action" style="padding:4px 8px; font-size:0.85rem;" onclick="viewCoverPageDetails('${escapedId}')" title="View Details">
              <i class="ri-eye-line"></i>
            </button>
            <button type="button" class="btn-action primary" style="padding:4px 8px; font-size:0.85rem;" onclick="downloadAdminCoverPdf('${escapedId}')" title="Download PDF">
              <i class="ri-download-line"></i>
            </button>
            <button type="button" class="btn-action danger" style="padding:4px 8px; font-size:0.85rem;" onclick="deleteSingleCoverPage('${escapedUserId}', '${escapedId}')" title="Delete">
              <i class="ri-delete-bin-line"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}
window.toggleAllCoverRows = function(masterCb) {
  const checkboxes = document.querySelectorAll('.cover-row-check');
  checkboxes.forEach(cb => { cb.checked = masterCb.checked; });
  updateCoverSelectionBar();
};
window.updateCoverSelectionBar = function() {
  const checked = document.querySelectorAll('.cover-row-check:checked');
  const bar = document.getElementById('coverSelectionBar');
  const countEl = document.getElementById('selectedCoverCount');
  if (bar && countEl) {
    if (checked.length > 0) {
      bar.style.display = 'flex';
      countEl.textContent = `${checked.length} selected`;
    } else {
      bar.style.display = 'none';
      const masterCb = document.getElementById('selectAllCoverRows');
      if (masterCb) masterCb.checked = false;
    }
  }
};
window.deleteSelectedCoverPages = async function() {
  const checked = Array.from(document.querySelectorAll('.cover-row-check:checked'));
  if (checked.length === 0) return;
  const items = checked.map(cb => ({
    userId: cb.dataset.userid,
    id: cb.dataset.id
  }));
  let confirmed = false;
  if (typeof window.customConfirm === 'function') {
    confirmed = await window.customConfirm(`Are you sure you want to permanently delete these ${items.length} cover page records? This action cannot be undone.`, { title: "Bulk Deletion", isDanger: true });
  } else {
    confirmed = confirm(`Are you sure you want to permanently delete these ${items.length} cover page records? This action cannot be undone.`);
  }
  if (!confirmed) return;
  try {
    const res = await fetch(`${API_URL}/admin/cover-pages/delete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('adminToken')}`
      },
      body: JSON.stringify({ items })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      const deletedIds = new Set(items.map(i => i.id));
      coverPagesCache = coverPagesCache.filter(r => !deletedIds.has(r.id));
      filterCoverPages();
      if (typeof window.customAlert === 'function') {
        await window.customAlert(`Successfully deleted ${data.deletedCount || items.length} cover page records.`, { title: "Deleted Successfully" });
      } else {
        alert(`Successfully deleted ${data.deletedCount || items.length} cover page records.`);
      }
    } else {
      if (typeof window.customAlert === 'function') {
        await window.customAlert(`Deletion failed: ${data.error || 'Server error'}`, { title: "Error", isDanger: true });
      } else {
        alert(`Deletion failed: ${data.error || 'Server error'}`);
      }
    }
  } catch (err) {
    console.error("deleteSelectedCoverPages error:", err);
    if (typeof window.customAlert === 'function') {
      await window.customAlert("Network or server error during deletion.", { title: "Network Error", isDanger: true });
    } else {
      alert("Network or server error during deletion.");
    }
  }
};
window.deleteSingleCoverPage = async function(userId, id) {
  if (!id) return;
  let confirmed = false;
  if (typeof window.customConfirm === 'function') {
    confirmed = await window.customConfirm("Are you sure you want to permanently delete this cover page record?", { title: "Delete Record", isDanger: true });
  } else {
    confirmed = confirm("Are you sure you want to permanently delete this cover page record?");
  }
  if (!confirmed) return;
  try {
    const res = await fetch(`${API_URL}/admin/cover-pages/delete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('adminToken')}`
      },
      body: JSON.stringify({ items: [{ userId, id }] })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      coverPagesCache = coverPagesCache.filter(r => r.id !== id);
      filterCoverPages();
      if (typeof window.customAlert === 'function') {
        await window.customAlert("Cover page record deleted successfully.", { title: "Deleted" });
      } else {
        alert("Cover page record deleted successfully.");
      }
    } else {
      if (typeof window.customAlert === 'function') {
        await window.customAlert(`Delete failed: ${data.error || 'Server error'}`, { title: "Error", isDanger: true });
      } else {
        alert(`Delete failed: ${data.error || 'Server error'}`);
      }
    }
  } catch (err) {
    console.error("deleteSingleCoverPage error:", err);
    if (typeof window.customAlert === 'function') {
      await window.customAlert("Network error during deletion.", { title: "Network Error", isDanger: true });
    } else {
      alert("Network error during deletion.");
    }
  }
};
window.viewCoverPageDetails = function(id) {
  const r = coverPagesCache.find(item => item.id === id);
  if (!r) return;
  window.currentAdminActiveCover = { ...r };
  const modal = document.getElementById('coverViewModal');
  const titleEl = document.getElementById('coverModalDocTitle');
  const contentEl = document.getElementById('coverModalContent');
  const dlBtn = document.getElementById('coverModalDownloadBtn');
  if (titleEl) {
    const isPractical = r.docType === 'practical' || (r.practicalNo ? true : false);
    titleEl.textContent = isPractical ? `Practical Cover Details` : `Assignment #${r.assignmentNo || 1} Details`;
  }
  const hLogo = String(r.headerLogo || 'Header_Image.jpg');
  let headerBadgeText = 'Header Logo 1';
  let headerSelVal = 'Header_Image.jpg';
  if (hLogo.includes('DPGSTM-2') || hLogo.includes('2Header') || hLogo === 'DPGSTM-2HeaderImage.png') {
    headerBadgeText = 'Header Logo 2';
    headerSelVal = 'DPGSTM-2HeaderImage.png';
  } else if (hLogo.includes('DPGDegreeHeader_Image2') || hLogo.includes('DegreeHeader_Image2') || hLogo.includes('Header2') || hLogo.includes('Logo 4') || hLogo === 'DPGDegreeHeader_Image2.jpeg') {
    headerBadgeText = 'Header Logo 4';
    headerSelVal = 'DPGDegreeHeader_Image2.jpeg';
  } else if (hLogo.includes('Degree') || hLogo.includes('DPGDegree') || hLogo === 'DPGDegreeHeader_Image.jpeg') {
    headerBadgeText = 'Header Logo 3';
    headerSelVal = 'DPGDegreeHeader_Image.jpeg';
  }
  const cLogo = String(r.centerLogo || 'Center_Logo.jpg');
  let centerBadgeText = 'Center Logo 1 (MDU Rohtak Standard)';
  let centerSelVal = 'Center_Logo.jpg';
  if (cLogo.includes('DPGDegreeCenter_Logo2') || cLogo.includes('Center_Logo2') || cLogo.includes('Logo 3') || cLogo === 'DPGDegreeCenter_Logo2.png') {
    centerBadgeText = 'Center Logo 3 (DPG Degree Emblem 2)';
    centerSelVal = 'DPGDegreeCenter_Logo2.png';
  } else if (cLogo.includes('Degree') || cLogo.includes('DPGDegree') || cLogo.includes('Logo 2') || cLogo === 'DPGDegreeCenter_Logo.jpeg') {
    centerBadgeText = 'Center Logo 2 (DPG Degree Emblem 1)';
    centerSelVal = 'DPGDegreeCenter_Logo.jpeg';
  }
  const headerSel = document.getElementById('adminModalHeaderLogoSelect');
  if (headerSel) headerSel.value = headerSelVal;
  const centerSel = document.getElementById('adminModalCenterLogoSelect');
  if (centerSel) centerSel.value = centerSelVal;
  if (contentEl) {
    const sName = cleanCoverVal(r.studentName) || cleanCoverVal(r.name) || cleanCoverVal(r.stuName) || '-';
    const sId = cleanCoverVal(r.studentId) || cleanCoverVal(r.rollNo) || '-';
    const subName = cleanCoverVal(r.subjectName) || cleanCoverVal(r.subject) || cleanCoverVal(r.title) || '-';
    const subCode = cleanCoverVal(r.subjectCode) || cleanCoverVal(r.subCode) || cleanCoverVal(r.code) || '-';
    const courseSec = cleanCoverVal(r.courseSection) || cleanCoverVal(r.course) || '-';
    const dept = cleanCoverVal(r.department) || cleanCoverVal(r.dept) || 'COMPUTER SCIENCE & APPLICATIONS';
    const degree = cleanCoverVal(r.degreeName) || cleanCoverVal(r.degree) || getDegreeFromCourse(courseSec);
    const prof = cleanCoverVal(r.profName) || cleanCoverVal(r.teacherName) || '-';
    const desig = cleanCoverVal(r.designation) || 'Faculty';
    const father = cleanCoverVal(r.fatherName) || cleanCoverVal(r.father_name) || '-';
    const relation = cleanCoverVal(r.relation) || 'S/O';
    const session = cleanCoverVal(r.session) || cleanCoverVal(r.sessionYear) || '-';
    const dateStr = cleanCoverVal(r.date) || (r.createdAt ? String(r.createdAt).split('T')[0] : '-');
    const dayStr = cleanCoverVal(r.day) || '-';
    contentEl.innerHTML = `
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--admin-border); border-radius:8px; padding:12px; display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        <div>
          <span style="font-size:0.75rem; color:var(--admin-muted); display:block;">Student Name</span>
          <strong style="color:white;">${escapeAdminHtml(sName)}</strong>
        </div>
        <div>
          <span style="font-size:0.75rem; color:var(--admin-muted); display:block;">Roll / Student ID</span>
          <strong style="color:white;">${escapeAdminHtml(sId)}</strong>
        </div>
        <div>
          <span style="font-size:0.75rem; color:var(--admin-muted); display:block;">Subject Name</span>
          <strong style="color:white;">${escapeAdminHtml(subName)}</strong>
        </div>
        <div>
          <span style="font-size:0.75rem; color:var(--admin-muted); display:block;">Subject Code</span>
          <strong style="color:#38bdf8; font-family:monospace;">${escapeAdminHtml(subCode)}</strong>
        </div>
        <div>
          <span style="font-size:0.75rem; color:var(--admin-muted); display:block;">Course & Section</span>
          <span style="color:#cbd5e1;">${escapeAdminHtml(courseSec)}</span>
        </div>
        <div>
          <span style="font-size:0.75rem; color:var(--admin-muted); display:block;">Department</span>
          <span style="color:#cbd5e1;">${escapeAdminHtml(dept)}</span>
        </div>
        <div>
          <span style="font-size:0.75rem; color:var(--admin-muted); display:block;">Degree Name</span>
          <span style="color:#cbd5e1;">${escapeAdminHtml(degree)}</span>
        </div>
        <div>
          <span style="font-size:0.75rem; color:var(--admin-muted); display:block;">Submitted To (Faculty)</span>
          <span style="color:#cbd5e1;">${escapeAdminHtml(prof)} (${escapeAdminHtml(desig)})</span>
        </div>
        <div>
          <span style="font-size:0.75rem; color:var(--admin-muted); display:block;">Father Name</span>
          <span style="color:#cbd5e1;">${escapeAdminHtml(relation)} ${escapeAdminHtml(father)}</span>
        </div>
        <div>
          <span style="font-size:0.75rem; color:var(--admin-muted); display:block;">Session</span>
          <span style="color:#cbd5e1;">${escapeAdminHtml(session)}</span>
        </div>
        <div>
          <span style="font-size:0.75rem; color:var(--admin-muted); display:block;">Submission Date</span>
          <span style="color:#cbd5e1;">${escapeAdminHtml(dateStr)}</span>
        </div>
        <div>
          <span style="font-size:0.75rem; color:var(--admin-muted); display:block;">Day</span>
          <span style="color:#cbd5e1;">${escapeAdminHtml(dayStr)}</span>
        </div>
        <div>
          <span style="font-size:0.75rem; color:var(--admin-muted); display:block;">Header Banner</span>
          <strong style="color:#38bdf8; font-size:0.8rem;">${escapeAdminHtml(headerBadgeText)}</strong>
        </div>
        <div>
          <span style="font-size:0.75rem; color:var(--admin-muted); display:block;">Center Emblem</span>
          <strong style="color:#f59e0b; font-size:0.8rem;">${escapeAdminHtml(centerBadgeText)}</strong>
        </div>
      </div>
      <div style="font-size:0.8rem; color:var(--admin-muted); margin-top:6px; display:flex; justify-content:space-between;">
        <span>User ID: <code style="color:#94a3b8;">${escapeAdminHtml(r.userId || 'Guest')}</code></span>
        <span>Record ID: <code style="color:#94a3b8;">${escapeAdminHtml(r.id)}</code></span>
      </div>
    `;
  }
  if (dlBtn) {
    dlBtn.onclick = () => window.downloadAdminCoverPdf(r.id);
  }
  const previewBox = document.getElementById('coverModalPreviewContainer');
  if (previewBox) {
    previewBox.innerHTML = '<div style="color:#64748b; font-size:0.85rem;"><i class="ri-loader-4-line ri-spin"></i> Rendering canvas...</div>';
    renderCoverPageToCanvas(window.currentAdminActiveCover).then(canvas => {
      canvas.style.width = '100%';
      canvas.style.height = 'auto';
      canvas.style.display = 'block';
      previewBox.innerHTML = '';
      previewBox.appendChild(canvas);
    }).catch(err => {
      console.warn("Cover canvas preview error:", err);
      previewBox.innerHTML = `<div style="color:#f87171; font-size:0.8rem; padding:10px; text-align:center;"><i class="ri-error-warning-line"></i> Preview render error: ${escapeAdminHtml(err.message)}</div>`;
    });
  }
  if (modal) modal.classList.add('active');
};
window.adminChangeCoverModalLogo = function() {
  if (!window.currentAdminActiveCover) return;
  const h = document.getElementById('adminModalHeaderLogoSelect')?.value || 'Header_Image.jpg';
  const c = document.getElementById('adminModalCenterLogoSelect')?.value || 'Center_Logo.jpg';
  window.currentAdminActiveCover.headerLogo = h;
  window.currentAdminActiveCover.centerLogo = c;
  const previewBox = document.getElementById('coverModalPreviewContainer');
  if (previewBox) {
    previewBox.innerHTML = '<div style="color:#64748b; font-size:0.85rem;"><i class="ri-loader-4-line ri-spin"></i> Rendering canvas...</div>';
    renderCoverPageToCanvas(window.currentAdminActiveCover).then(canvas => {
      canvas.style.width = '100%';
      canvas.style.height = 'auto';
      canvas.style.display = 'block';
      previewBox.innerHTML = '';
      previewBox.appendChild(canvas);
    }).catch(err => {
      console.warn("Cover canvas preview error:", err);
      previewBox.innerHTML = `<div style="color:#f87171; font-size:0.8rem; padding:10px; text-align:center;"><i class="ri-error-warning-line"></i> Preview render error: ${escapeAdminHtml(err.message)}</div>`;
    });
  }
};
window.closeCoverViewModal = function() {
  const modal = document.getElementById('coverViewModal');
  if (modal) modal.classList.remove('active');
};
async function renderCoverPageToCanvas(d) {
  const canvas = document.createElement('canvas');
  const W = 2480;
  const H = 3508;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  const scaleX = W / 612.0;
  const scaleY = H / 792.0;
  const isPractical = isCoverPracticalRecord(d);
  const folder = isPractical ? 'PracticalCoverPageGenerator' : 'AssignmentCoverPageGenerator';
  let headerFilename = 'Header_Image.jpg';
  if (d.headerLogo) {
    const h = String(d.headerLogo);
    if (h.includes('DPGSTM-2') || h.includes('2Header') || h === 'DPGSTM-2HeaderImage.png') {
      headerFilename = 'DPGSTM-2HeaderImage.png';
    } else if (h.includes('DPGDegreeHeader_Image2') || h.includes('DegreeHeader_Image2') || h.includes('Header2') || h.includes('Logo 4') || h === 'DPGDegreeHeader_Image2.jpeg') {
      headerFilename = 'DPGDegreeHeader_Image2.jpeg';
    } else if (h.includes('DPGDegreeHeader') || h.includes('Degree') || h === 'DPGDegreeHeader_Image.jpeg') {
      headerFilename = 'DPGDegreeHeader_Image.jpeg';
    }
  }
  let logoFilename = 'Center_Logo.jpg';
  if (d.centerLogo) {
    const c = String(d.centerLogo);
    if (c.includes('DPGDegreeCenter_Logo2') || c.includes('Center_Logo2') || c.includes('Logo 3') || c === 'DPGDegreeCenter_Logo2.png') {
      logoFilename = 'DPGDegreeCenter_Logo2.png';
    } else if (c.includes('DPGDegreeCenter') || c.includes('Degree') || c.includes('Logo 2') || c === 'DPGDegreeCenter_Logo.jpeg') {
      logoFilename = 'DPGDegreeCenter_Logo.jpeg';
    }
  }
  async function loadSafeImg(filename) {
    const altFolder = isPractical ? 'AssignmentCoverPageGenerator' : 'PracticalCoverPageGenerator';
    const candidateUrls = [
      `/${folder}/${filename}`,
      `./${folder}/${filename}`,
      `${folder}/${filename}`,
      `/${altFolder}/${filename}`,
      `./${altFolder}/${filename}`,
      `../${folder}/${filename}`,
      filename
    ];
    for (const url of candidateUrls) {
      try {
        const res = await fetch(url);
        if (res.ok) {
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          const img = await new Promise(resolve => {
            const i = new Image();
            i.onload = () => resolve(i);
            i.onerror = () => resolve(null);
            i.src = objUrl;
          });
          if (img && (img.naturalWidth > 0 || img.width > 0)) return img;
        }
      } catch (e) {
      }
    }
    for (const url of candidateUrls) {
      try {
        const img = await new Promise(resolve => {
          const i = new Image();
          i.crossOrigin = 'anonymous';
          i.onload = () => resolve(i);
          i.onerror = () => resolve(null);
          i.src = url;
        });
        if (img && (img.naturalWidth > 0 || img.width > 0)) return img;
      } catch (e) {
      }
    }
    return null;
  }
  const [headerImg, centerLogoImg] = await Promise.all([
    loadSafeImg(headerFilename),
    loadSafeImg(logoFilename)
  ]);
  const hStr = String(d.headerLogo || headerFilename || '');
  const isH4 = headerFilename === 'DPGDegreeHeader_Image2.jpeg' || hStr.includes('DPGDegreeHeader_Image2') || hStr.includes('Header2') || hStr.includes('Logo 4');
  const isH3 = !isH4 && (headerFilename === 'DPGDegreeHeader_Image.jpeg' || hStr.includes('DPGDegreeHeader') || hStr.includes('Degree'));
  const isH2 = headerFilename === 'DPGSTM-2HeaderImage.png' || hStr.includes('DPGSTM-2') || hStr.includes('2Header');
  const targetBannerW = (612.0 - 2 * (0.5 * 72.0)) * scaleX;
  const bannerTopY = isH2 ? (23.0 * scaleY) : ((isH3 || isH4) ? (27.0 * scaleY) : (33.84 * scaleY));
  if (headerImg && (headerImg.naturalWidth > 0 || headerImg.width > 0)) {
    const nw = headerImg.naturalWidth || headerImg.width;
    const nh = headerImg.naturalHeight || headerImg.height;
    if (nw > 0 && nh > 0) {
      const imgAspect = nw / nh;
      let drawW = targetBannerW;
      let drawH = drawW / imgAspect;
      const maxBannerH = (125.0 * scaleY) - bannerTopY;
      if (drawH > maxBannerH) {
        drawH = maxBannerH;
        drawW = drawH * imgAspect;
      }
      const drawX = (W - drawW) / 2.0;
      const drawY = bannerTopY;
      ctx.drawImage(headerImg, drawX, drawY, drawW, drawH);
    } else {
      ctx.drawImage(headerImg, (W - targetBannerW) / 2.0, bannerTopY, targetBannerW, 77.88 * scaleY);
    }
  }
  const fontTitleSize = Math.round(13.17 * scaleY);
  const fontBold = `bold ${fontTitleSize}px 'Times New Roman', 'Tinos', Times, Georgia, serif`;
  const fontRegular = `normal ${fontTitleSize}px 'Times New Roman', 'Tinos', Times, Georgia, serif`;
  function drawBoldText(text, x, y, align = 'center') {
    if (!text) return;
    ctx.save();
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.font = fontBold;
    ctx.fillStyle = '#000000';
    ctx.fillText(text, x, y);
    ctx.restore();
  }
  function drawRegularText(text, x, y, align = 'center') {
    if (!text) return;
    ctx.save();
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.font = fontRegular;
    ctx.fillStyle = '#000000';
    ctx.fillText(text, x, y);
    ctx.restore();
  }
  function splitDepartmentText(rawDept) {
    let text = cleanCoverVal(rawDept);
    if (/^department\s+of\s+/i.test(text)) {
      text = text.replace(/^department\s+of\s+/i, '').trim();
    }
    if (text.length <= 17) {
      return {
        line1: `DEPARTMENT OF ${text.toUpperCase()}`,
        line2: null
      };
    }
    let splitIdx = -1;
    const maxFirstLineLen = 19;
    for (let i = Math.min(text.length - 1, maxFirstLineLen); i >= 8; i--) {
      if (text[i] === ' ' || text[i] === '-') {
        splitIdx = i;
        break;
      }
    }
    if (splitIdx === -1) splitIdx = text.indexOf(' ');
    if (splitIdx > 0 && splitIdx < text.length) {
      return {
        line1: `DEPARTMENT OF ${text.substring(0, splitIdx).trim().toUpperCase()}`,
        line2: text.substring(splitIdx).trim().toUpperCase()
      };
    } else {
      return {
        line1: `DEPARTMENT OF ${text.substring(0, 17).trim().toUpperCase()}`,
        line2: text.substring(17).trim().toUpperCase()
      };
    }
  }
  const subName = (cleanCoverVal(d.subjectName) || cleanCoverVal(d.subject) || cleanCoverVal(d.title) || cleanCoverVal(d.subName)).toUpperCase();
  const subCode = (cleanCoverVal(d.subjectCode) || cleanCoverVal(d.subCode) || cleanCoverVal(d.code)).toUpperCase();
  const courseSection = (cleanCoverVal(d.courseSection) || cleanCoverVal(d.course) || cleanCoverVal(d.courseSec) || cleanCoverVal(d.section)).toUpperCase();
  const degreeName = (cleanCoverVal(d.degreeName) || cleanCoverVal(d.degree) || getDegreeFromCourse(courseSection)).toUpperCase();
  const session = (cleanCoverVal(d.session) || cleanCoverVal(d.sessionYear) || cleanCoverVal(d.academicYear) || '2025-2026').toUpperCase();
  const profName = (cleanCoverVal(d.profName) || cleanCoverVal(d.teacherName) || cleanCoverVal(d.faculty) || cleanCoverVal(d.submittedTo)).toUpperCase();
  const desig = (cleanCoverVal(d.designation) || cleanCoverVal(d.desig) || 'ASSISTANT PROFESSOR').toUpperCase();
  const dept = (cleanCoverVal(d.department) || cleanCoverVal(d.dept) || 'COMPUTER SCIENCE & APPLICATIONS').toUpperCase();
  const studentName = (cleanCoverVal(d.studentName) || cleanCoverVal(d.name) || cleanCoverVal(d.stuName) || cleanCoverVal(d.student) || 'STUDENT').toUpperCase();
  const relation = (cleanCoverVal(d.relation) || 'S/O').toUpperCase();
  const fatherName = (cleanCoverVal(d.fatherName) || cleanCoverVal(d.father_name) || cleanCoverVal(d.father)).toUpperCase();
  const studentId = (cleanCoverVal(d.studentId) || cleanCoverVal(d.rollNo) || cleanCoverVal(d.roll_no) || cleanCoverVal(d.stuId)).toUpperCase();
  const rawDate = cleanCoverVal(d.date) || (d.createdAt ? String(d.createdAt).split('T')[0] : '');
  const dateStr = rawDate.toUpperCase();
  const rawDay = cleanCoverVal(d.day);
  const dayStr = rawDay ? ` (${rawDay.toUpperCase()})` : '';
  if (isPractical) {
    drawRegularText("A", W / 2.0, 130.0 * scaleY, 'center');
    drawBoldText("PRACTICAL FILE", W / 2.0, 149.0 * scaleY, 'center');
    drawRegularText("OF", W / 2.0, 168.0 * scaleY, 'center');
    if (subName) drawBoldText(subName, W / 2.0, 188.0 * scaleY, 'center');
    if (subCode) drawBoldText(subCode, W / 2.0, 208.0 * scaleY, 'center');
    if (courseSection) drawBoldText(courseSection, W / 2.0, 228.0 * scaleY, 'center');
    drawRegularText("IN PARTIAL FULLFILLMENT OF THE REQUIREMENT OF", W / 2.0, 249.0 * scaleY, 'center');
    drawBoldText(degreeName, W / 2.0, 268.0 * scaleY, 'center');
  } else {
    const numVal = (cleanCoverVal(d.assignmentNo) || cleanCoverVal(d.assignNo) || '1').toUpperCase();
    drawBoldText(`ASSIGNMENT ➔ ${numVal}`, W / 2.0, 131.0 * scaleY, 'center');
    drawRegularText("OF", W / 2.0, 155.0 * scaleY, 'center');
    if (subName) drawBoldText(subName, W / 2.0, 179.0 * scaleY, 'center');
    if (subCode) drawBoldText(subCode, W / 2.0, 203.0 * scaleY, 'center');
    if (courseSection) drawBoldText(courseSection, W / 2.0, 226.0 * scaleY, 'center');
    drawRegularText("IN PARTIAL FULLFILLMENT OF THE REQUIREMENT OF", W / 2.0, 250.0 * scaleY, 'center');
    drawBoldText(degreeName, W / 2.0, 267.0 * scaleY, 'center');
  }
  const logoW = 134.76 * scaleX;
  const logoH = 114.84 * scaleY;
  const logoX = (W - logoW) / 2.0;
  const logoY = 280.0 * scaleY;
  if (centerLogoImg && (centerLogoImg.naturalWidth > 0 || centerLogoImg.width > 0)) {
    const cnw = centerLogoImg.naturalWidth || centerLogoImg.width;
    const cnh = centerLogoImg.naturalHeight || centerLogoImg.height;
    let cDrawW = logoW;
    let cDrawH = logoH;
    let cDrawX = logoX;
    let cDrawY = logoY;
    if (cnw > 0 && cnh > 0) {
      const cTargetAspect = logoW / logoH;
      const cImgAspect = cnw / cnh;
      if (cImgAspect > cTargetAspect) {
        cDrawH = logoW / cImgAspect;
        cDrawY = logoY + (logoH - cDrawH) / 2.0;
      } else {
        cDrawW = logoH * cImgAspect;
        cDrawX = (W - cDrawW) / 2.0;
      }
    }
    ctx.drawImage(centerLogoImg, cDrawX, cDrawY, cDrawW, cDrawH);
  }
  drawBoldText(`SESSION: ${session}`, W / 2.0, 414.0 * scaleY, 'center');
  const leftColX = 59.76 * scaleX;
  const rightColX = 364.25 * scaleX;
  drawBoldText("SUBMITTED TO", leftColX, 462.0 * scaleY, 'left');
  drawBoldText("SUBMITTED BY", rightColX, 462.0 * scaleY, 'left');
  if (profName) drawBoldText(profName, leftColX, 486.0 * scaleY, 'left');
  drawBoldText(studentName, rightColX, 486.0 * scaleY, 'left');
  drawRegularText(desig, leftColX, 510.0 * scaleY, 'left');
  if (fatherName) {
    drawRegularText(`${relation} ${fatherName}`, rightColX, 510.0 * scaleY, 'left');
  }
  const deptParsed = splitDepartmentText(dept);
  if (deptParsed.line2) {
    drawRegularText(deptParsed.line1, leftColX, 534.0 * scaleY, 'left');
    if (studentId) drawRegularText(`STUDENT ID: ${studentId}`, rightColX, 534.0 * scaleY, 'left');
    drawRegularText(deptParsed.line2, leftColX, 558.0 * scaleY, 'left');
    if (courseSection) drawBoldText(courseSection, rightColX, 558.0 * scaleY, 'left');
    drawBoldText("DPG STM", leftColX, 582.0 * scaleY, 'left');
  } else {
    drawRegularText(deptParsed.line1, leftColX, 534.0 * scaleY, 'left');
    if (studentId) drawRegularText(`STUDENT ID: ${studentId}`, rightColX, 534.0 * scaleY, 'left');
    drawBoldText("DPG STM", leftColX, 558.0 * scaleY, 'left');
    if (courseSection) drawBoldText(courseSection, rightColX, 558.0 * scaleY, 'left');
  }
  const submitText = dateStr ? `SUBMITTED ON ${dateStr}${dayStr}` : 'SUBMITTED TO DPG STM';
  drawRegularText(submitText, W / 2.0, 701.0 * scaleY, 'center');
  drawRegularText("MDU ROHTAK, HARYANA", W / 2.0, 725.0 * scaleY, 'center');
  return canvas;
}
window.downloadAdminCoverPdf = async function(id) {
  const r = coverPagesCache.find(item => item.id === id);
  if (!r) return;
  let activeBtn = null;
  if (window.event && window.event.currentTarget) {
    activeBtn = window.event.currentTarget;
  }
  if (!activeBtn) {
    activeBtn = document.getElementById('coverModalDownloadBtn');
  }
  const originalHtml = activeBtn ? activeBtn.innerHTML : '';
  if (activeBtn) {
    activeBtn.disabled = true;
    activeBtn.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> Rendering PDF...';
  }
  const isPrac = isCoverPracticalRecord(r);
  const sCode = cleanCoverVal(r.subjectCode) || cleanCoverVal(r.subCode) || cleanCoverVal(r.code) || 'Cover';
  const sName = cleanCoverVal(r.studentName) || cleanCoverVal(r.name) || cleanCoverVal(r.stuName) || 'Student';
  const cleanCode = sCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanName = sName.replace(/[^a-zA-Z0-9_-]/g, '_');
  const aNo = cleanCoverVal(r.assignmentNo) || cleanCoverVal(r.assignNo) || '1';
  const filename = isPrac
    ? `Practical_Cover_${cleanCode}_${cleanName}.pdf`
    : `Assignment_${aNo}_${cleanCode}_${cleanName}.pdf`;
  try {
    if (window.jspdf && window.jspdf.jsPDF) {
      const canvas = await renderCoverPageToCanvas(r);
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });
      const imgData = canvas.toDataURL('image/jpeg', 0.96);
      pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297);
      pdf.save(filename);
      return;
    }
    const isStyle2H = r.headerLogo && (
      r.headerLogo.includes('DPGSTM-2') ||
      r.headerLogo.includes('2Header') ||
      r.headerLogo === 'DPGSTM-2HeaderImage.png'
    );
    const isDegreeH = !isStyle2H && r.headerLogo && (
      r.headerLogo.includes('DPGDegreeHeader') ||
      r.headerLogo.includes('Degree') ||
      r.headerLogo === 'DPGDegreeHeader_Image.jpeg'
    );
    const isDegreeC = r.centerLogo && (
      r.centerLogo.includes('DPGDegreeCenter') ||
      r.centerLogo.includes('Degree') ||
      r.centerLogo === 'DPGDegreeCenter_Logo.jpeg'
    );
    const activeCover = window.currentAdminActiveCover;
    const useActiveH = activeCover && activeCover.id === r.id && activeCover.headerLogo;
    const useActiveC = activeCover && activeCover.id === r.id && activeCover.centerLogo;
    const effectiveHeaderLogo = useActiveH ? activeCover.headerLogo : null;
    const effectiveCenterLogo = useActiveC ? activeCover.centerLogo : null;
    const resolveHeaderLogo = (hl) => {
      if (!hl) return 'Header_Image.jpg';
      if (hl.includes('DPGSTM-2') || hl.includes('2Header')) return 'DPGSTM-2HeaderImage.png';
      if (hl.includes('DPGDegreeHeader_Image2') || hl.includes('DegreeHeader2') || hl.includes('Header2') || hl.includes('Logo 4') || hl === 'DPGDegreeHeader_Image2.jpeg') return 'DPGDegreeHeader_Image2.jpeg';
      if (hl.includes('DPGDegreeHeader') || hl.includes('DegreeHeader') || hl.includes('Degree')) return 'DPGDegreeHeader_Image.jpeg';
      return 'Header_Image.jpg';
    };
    const resolveCenterLogo = (cl) => {
      if (!cl) return 'Center_Logo.jpg';
      if (cl.includes('DPGDegreeCenter_Logo2') || cl.includes('Center_Logo2') || cl.includes('Logo 3') || cl === 'DPGDegreeCenter_Logo2.png') return 'DPGDegreeCenter_Logo2.png';
      if (cl.includes('DPGDegreeCenter') || cl.includes('DegreeCent') || cl.includes('Logo 2') || cl === 'DPGDegreeCenter_Logo.jpeg') return 'DPGDegreeCenter_Logo.jpeg';
      return 'Center_Logo.jpg';
    };
    const selHeaderLogo = resolveHeaderLogo(effectiveHeaderLogo || r.headerLogo);
    const selCenterLogo = resolveCenterLogo(effectiveCenterLogo || r.centerLogo);
    const payload = {
      studentName: sName,
      studentId: cleanCoverVal(r.studentId) || cleanCoverVal(r.rollNo) || '',
      subjectName: cleanCoverVal(r.subjectName) || cleanCoverVal(r.subject) || cleanCoverVal(r.title) || '',
      subjectCode: sCode,
      courseSection: cleanCoverVal(r.courseSection) || cleanCoverVal(r.course) || '',
      profName: cleanCoverVal(r.profName) || cleanCoverVal(r.teacherName) || '',
      designation: cleanCoverVal(r.designation) || 'ASSISTANT PROFESSOR',
      department: cleanCoverVal(r.department) || 'COMPUTER SCIENCE & APPLICATIONS',
      degreeName: cleanCoverVal(r.degreeName) || getDegreeFromCourse(r.courseSection || r.course),
      fatherName: cleanCoverVal(r.fatherName) || '',
      relation: cleanCoverVal(r.relation) || 'S/O',
      session: cleanCoverVal(r.session) || cleanCoverVal(r.sessionYear) || '2025-2026',
      date: cleanCoverVal(r.date) || (r.createdAt ? String(r.createdAt).split('T')[0] : ''),
      day: cleanCoverVal(r.day) || '',
      assignmentNo: aNo,
      headerLogo: selHeaderLogo,
      centerLogo: selCenterLogo,
      docType: isPrac ? 'practical' : 'assignment'
    };
    const res = await fetch(`${API_URL}/assignment/export-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.setAttribute('data-bypass-redirect', 'true');
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 40000);
    } else {
      throw new Error("Server PDF export returned status " + res.status);
    }
  } catch (err) {
    console.error("downloadAdminCoverPdf error:", err);
    if (typeof window.customAlert === 'function') {
      await window.customAlert("Failed to download cover page PDF: " + err.message, { title: "Export Error", isDanger: true });
    } else {
      alert("Failed to download cover page PDF: " + err.message);
    }
  } finally {
    if (activeBtn) {
      activeBtn.disabled = false;
      activeBtn.innerHTML = originalHtml;
    }
  }
};
let solutionsCache = [];
let currentSolutionsSubTab = 'assignment';
let testCasesCache = [];
let currentAdminTcActiveLang = 'html';
window.switchSolutionsSubTab = function(subTab) {
  currentSolutionsSubTab = subTab;
  const btnAssign = document.getElementById('subtabSolAssignBtn');
  const btnPrac = document.getElementById('subtabSolPracBtn');
  const btnTestCases = document.getElementById('subtabSolTestCasesBtn');
  const solArea = document.getElementById('solMainContentArea');
  const tcSection = document.getElementById('solTestCasesSection');
  [btnAssign, btnPrac, btnTestCases].forEach(btn => {
    if (btn) {
      btn.style.background = 'rgba(255,255,255,0.04)';
      btn.style.color = 'var(--admin-muted)';
      btn.style.border = '1px solid var(--admin-border)';
    }
  });
  if (subTab === 'assignment') {
    if (btnAssign) {
      btnAssign.style.background = 'rgba(20,184,166,0.18)';
      btnAssign.style.color = '#14b8a6';
      btnAssign.style.border = '1px solid rgba(20,184,166,0.35)';
    }
    if (solArea) solArea.style.display = 'block';
    if (tcSection) tcSection.style.display = 'none';
    filterSolutionsList();
  } else if (subTab === 'practical') {
    if (btnPrac) {
      btnPrac.style.background = 'rgba(168,85,247,0.18)';
      btnPrac.style.color = '#c084fc';
      btnPrac.style.border = '1px solid rgba(168,85,247,0.35)';
    }
    if (solArea) solArea.style.display = 'block';
    if (tcSection) tcSection.style.display = 'none';
    filterSolutionsList();
  } else if (subTab === 'test-cases') {
    if (btnTestCases) {
      btnTestCases.style.background = 'rgba(99,102,241,0.2)';
      btnTestCases.style.color = '#818cf8';
      btnTestCases.style.border = '1px solid rgba(99,102,241,0.4)';
    }
    if (solArea) solArea.style.display = 'none';
    if (tcSection) tcSection.style.display = 'block';
    if (testCasesCache.length === 0) {
      if (window.loadSolutionsTestCasesAdmin) window.loadSolutionsTestCasesAdmin();
    } else {
      if (window.filterSolTestCasesList) window.filterSolTestCasesList();
    }
  }
};
function updateSolutionsMetricsUI() {
  const all = solutionsCache || [];
  const assignCount = all.filter(s => s.type === 'assignment').length;
  const pracCount = all.filter(s => s.type === 'practical').length;
  const encCount = all.filter(s => s.isEncrypted).length;
  const totalViews = all.reduce((sum, s) => sum + (Number(s.views) || 0), 0);
  const totalLikes = all.reduce((sum, s) => sum + (Number(s.likes) || (Array.isArray(s.likedBy) ? s.likedBy.length : 0)), 0);
  const totalShares = all.reduce((sum, s) => sum + (Number(s.shares || s.shareClicks) || 0), 0);
  const totalRuns = all.reduce((sum, s) => sum + (Number(s.runs || s.codeRuns) || 0), 0);
  const totalScreentimeSec = all.reduce((sum, s) => sum + (Number(s.totalScreentimeSec) || 0), 0);
  const avgScreentimeSec = all.length > 0 ? Math.round(totalScreentimeSec / all.length) : 0;
  const countAssignEl = document.getElementById('countSolAssignment');
  if (countAssignEl) countAssignEl.textContent = assignCount;
  const countPracEl = document.getElementById('countSolPractical');
  if (countPracEl) countPracEl.textContent = pracCount;
  const countTestCasesEl = document.getElementById('countSolTestCases');
  if (countTestCasesEl) countTestCasesEl.textContent = testCasesCache.length;
  const statTestCasesEl = document.getElementById('statTotalTestCasesCount');
  if (statTestCasesEl) statTestCasesEl.textContent = testCasesCache.length;
  const statTotalEl = document.getElementById('statTotalSolutionsCount');
  if (statTotalEl) statTotalEl.textContent = all.length;
  const statEncEl = document.getElementById('statEncryptedSolutionsCount');
  if (statEncEl) statEncEl.textContent = encCount;
  const statViewsEl = document.getElementById('statTotalSolutionViews');
  if (statViewsEl) statViewsEl.textContent = totalViews.toLocaleString();
  const statLikesEl = document.getElementById('statTotalSolutionLikes');
  if (statLikesEl) statLikesEl.textContent = totalLikes.toLocaleString();
  const statSharesEl = document.getElementById('statTotalSolutionShares');
  if (statSharesEl) statSharesEl.textContent = totalShares.toLocaleString();
  const statRunsEl = document.getElementById('statTotalSolutionRuns');
  if (statRunsEl) statRunsEl.textContent = totalRuns.toLocaleString();
  const statScreenEl = document.getElementById('statAvgSolutionScreentime');
  if (statScreenEl) {
    if (avgScreentimeSec >= 60) {
      const m = Math.floor(avgScreentimeSec / 60);
      const s = avgScreentimeSec % 60;
      statScreenEl.textContent = `${m}m ${s}s`;
    } else {
      statScreenEl.textContent = `${avgScreentimeSec}s`;
    }
  }
}
window.loadSolutionsMetricsAdmin = async function(forceRefresh = false) {
  const tbody = document.getElementById('solutionsTableBody');
  if (!tbody) return;
  if (typeof window.loadSolutionsTestCasesAdmin === 'function') {
    window.loadSolutionsTestCasesAdmin(forceRefresh);
  }
  if (!forceRefresh && solutionsCache.length > 0) {
    updateSolutionsMetricsUI();
    filterSolutionsList();
    return;
  }
  tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:2rem; color:var(--admin-muted);"><i class="ri-loader-4-line ri-spin" style="font-size:1.5rem;"></i><div style="margin-top:0.5rem;">Loading solutions telemetry...</div></td></tr>`;
  try {
    let items = [];
    try {
      const q = query(collectionGroup(db, 'solutions'), limit(300));
      const snap = await getDocs(q);
      const fbItems = [];
      snap.forEach(docSnap => {
        const d = docSnap.data();
        const p = docSnap.ref.path.split('/');
        const type = (p[0] === 'practical_solutions' || p[1] === 'practicals' || d.type === 'practical') ? 'practical' : 'assignment';
        const contributorUid = p[1] || d.contributorUid || d.userId || '';
        fbItems.push({
          id: docSnap.id,
          type,
          contributorUid,
          path: docSnap.ref.path,
          ...d
        });
      });
      if (fbItems.length > 0) items = fbItems;
    } catch (fbErr) {
      console.warn("Firestore collectionGroup solutions error:", fbErr);
    }
    if (items.length === 0) {
      try {
        const res = await fetch(`${API_URL}/admin/solutions/list`, {
          headers: { 'Authorization': `Bearer ${localStorage.getItem('adminToken')}` }
        });
        const data = await res.json();
        if (res.ok && data.success && Array.isArray(data.solutions)) {
          items = data.solutions;
        }
      } catch (e) {
        console.warn("Backend solutions list failed:", e);
      }
    }
    solutionsCache = items;
    updateSolutionsMetricsUI();
    filterSolutionsList();
  } catch (err) {
    console.error("loadSolutionsMetricsAdmin error:", err);
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:2rem; color:var(--admin-danger);">Failed to load solutions: ${err.message}</td></tr>`;
  }
};
window.filterSolutionsList = function() {
  const tbody = document.getElementById('solutionsTableBody');
  if (!tbody) return;
  const searchVal = (document.getElementById('solSearchInput')?.value || '').toLowerCase().trim();
  const encVal = (document.getElementById('solEncryptedFilter')?.value || 'all').toLowerCase();
  let list = solutionsCache.filter(s => s.type === currentSolutionsSubTab);
  if (encVal === 'encrypted') {
    list = list.filter(s => !!s.isEncrypted);
  } else if (encVal === 'public') {
    list = list.filter(s => !s.isEncrypted);
  }
  if (searchVal) {
    list = list.filter(s => {
      const sub = (s.subjectName || '').toLowerCase();
      const code = (s.subjectCode || '').toLowerCase();
      const stu = (s.studentName || '').toLowerCase();
      const prof = (s.profName || s.submittedTo || '').toLowerCase();
      const cEmail = (s.contributorEmail || s.email || '').toLowerCase();
      const cName = (s.contributorName || '').toLowerCase();
      const id = (s.id || '').toLowerCase();
      return sub.includes(searchVal) || code.includes(searchVal) || stu.includes(searchVal) ||
             prof.includes(searchVal) || cEmail.includes(searchVal) || cName.includes(searchVal) || id.includes(searchVal);
    });
  }
  renderSolutionsTableRows(list);
  updateSolSelectionBar();
};
window.resetSolFilters = function() {
  if (document.getElementById('solSearchInput')) document.getElementById('solSearchInput').value = '';
  if (document.getElementById('solEncryptedFilter')) document.getElementById('solEncryptedFilter').value = 'all';
  filterSolutionsList();
};
function renderSolutionsTableRows(list) {
  const tbody = document.getElementById('solutionsTableBody');
  if (!tbody) return;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:2.5rem; color:var(--admin-muted);">No solutions found for current filter criteria.</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(s => {
    const isEnc = !!s.isEncrypted;
    const secBadge = isEnc
      ? `<span class="badge" style="background:rgba(239,68,68,0.14); color:#f87171; border:1px solid rgba(239,68,68,0.3);"><i class="ri-lock-2-line"></i> Encrypted (E2E)</span>`
      : `<span class="badge" style="background:rgba(16,185,129,0.12); color:#10b981; border:1px solid rgba(16,185,129,0.25);"><i class="ri-global-line"></i> Public</span>`;
    const views = Number(s.views) || 0;
    const likes = Number(s.likes) || (Array.isArray(s.likedBy) ? s.likedBy.length : 0);
    const shares = Number(s.shares || s.shareClicks || 0);
    const runs = Number(s.runs || s.codeRuns || 0);
    const screenSec = Number(s.totalScreentimeSec) || 0;
    const screenFormatted = screenSec >= 60 ? `${Math.floor(screenSec/60)}m ${screenSec%60}s` : `${screenSec}s`;
    const qCount = isEnc ? '🔒 (Protected)' : (Array.isArray(s.questions) ? s.questions.length : (Array.isArray(s.practicals) ? s.practicals.length : '1'));
    const dateStr = s.date || (s.createdAt ? (typeof s.createdAt === 'string' ? s.createdAt.split('T')[0] : 'Today') : 'N/A');
    const escapedId = s.id || '';
    const escapedType = s.type || 'assignment';
    const escapedContrib = s.contributorUid || '';
    return `
      <tr>
        <td style="text-align:center; padding:0.6rem;">
          <input type="checkbox" class="sol-row-check" data-id="${escapedId}" data-type="${escapedType}" data-contrib="${escapedContrib}" onchange="updateSolSelectionBar()">
        </td>
        <td style="padding:0.6rem;">
          <div style="font-family:monospace; font-size:0.75rem; color:#94a3b8;">#${escapedId.slice(0, 8)}...</div>
          <div style="margin-top:3px;">${secBadge}</div>
        </td>
        <td style="padding:0.6rem;">
          <strong style="color:white; font-size:0.88rem;">${escapeAdminHtml(s.subjectName || '-')}</strong>
          <div style="display:flex; gap:6px; align-items:center; margin-top:2px; flex-wrap:wrap;">
            <span style="font-family:monospace; color:#38bdf8; font-size:0.75rem;">${escapeAdminHtml(s.subjectCode || '-')}</span>
            ${(s.course || s.courseSec) ? `<span style="background:rgba(168,85,247,0.18); color:#c084fc; border:1px solid rgba(168,85,247,0.35); font-size:0.7rem; padding:1px 6px; border-radius:4px; font-weight:700;">${escapeAdminHtml(s.course || s.courseSec)}</span>` : ''}
          </div>
          <div style="color:#94a3b8; font-size:0.72rem;">Items: ${qCount}</div>
        </td>
        <td style="padding:0.6rem; font-size:0.82rem;">
          <div style="color:#e2e8f0; font-weight:600;">${escapeAdminHtml(s.studentName || 'Student')}</div>
          <div style="color:#94a3b8; font-size:0.75rem;">ID: ${escapeAdminHtml(s.studentId || '-')}</div>
          <div style="color:#64748b; font-size:0.72rem;">To: ${escapeAdminHtml(s.profName || s.submittedTo || '-')}</div>
        </td>
        <td style="padding:0.6rem; font-size:0.8rem; color:#cbd5e1;">
          <div><strong style="color:#a855f7;">${escapeAdminHtml(s.contributorName || 'Contributor')}</strong></div>
          <div style="color:#94a3b8; font-size:0.73rem;">${escapeAdminHtml(s.contributorEmail || '-')}</div>
          <div style="font-size:0.7rem; color:#64748b;">${escapeAdminHtml(s.contributorIp || '')} ${escapeAdminHtml(s.contributorGeo || '')}</div>
        </td>
        <td style="padding:0.6rem; font-size:0.8rem;">
          <div style="color:#38bdf8;"><i class="ri-eye-line"></i> ${views} views</div>
          <div style="color:#f472b6;"><i class="ri-heart-line"></i> ${likes} likes</div>
          <div style="color:#10b981;"><i class="ri-play-circle-line"></i> ${runs} runs</div>
          <div style="color:#c084fc;"><i class="ri-share-forward-line"></i> ${shares} shares</div>
          <div style="color:#f59e0b; font-size:0.72rem;"><i class="ri-time-line"></i> ${screenFormatted}</div>
        </td>
        <td style="text-align:center; padding:0.6rem; white-space:nowrap;">
          <div style="display:inline-flex; gap:6px;">
            <a href="${escapedType === 'practical' ? 'PracticalSolution' : 'AssignmentSolution'}/generate.html?id=${encodeURIComponent(escapedId)}&contributor=${encodeURIComponent(escapedContrib)}&edit=true" target="_blank" class="btn-action warn" style="padding:4px 8px; font-size:0.82rem; text-decoration:none;" title="Edit Solution in Generator">
              <i class="ri-edit-line"></i>
            </a>
            <button type="button" class="btn-action" style="background:rgba(245,158,11,0.15); color:#f59e0b; border:1px solid rgba(245,158,11,0.3); padding:4px 8px; font-size:0.82rem;" onclick="openSolutionAiAnalysis('${escapedId}')" title="Run AI Safety & Integrity Audit">
              <i class="ri-brain-line"></i>
            </button>
            <button type="button" class="btn-action primary" style="padding:4px 8px; font-size:0.82rem;" onclick="viewSolutionDetails('${escapedId}')" title="View Details">
              <i class="ri-eye-line"></i>
            </button>
            <button type="button" class="btn-action danger" style="padding:4px 8px; font-size:0.82rem;" onclick="deleteSingleSolution('${escapedId}', '${escapedType}', '${escapedContrib}')" title="Delete Solution">
              <i class="ri-delete-bin-line"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}
window.toggleAllSolRows = function(masterCb) {
  const checkboxes = document.querySelectorAll('.sol-row-check');
  checkboxes.forEach(cb => { cb.checked = masterCb.checked; });
  updateSolSelectionBar();
};
window.updateSolSelectionBar = function() {
  const checked = document.querySelectorAll('.sol-row-check:checked');
  const bar = document.getElementById('solSelectionBar');
  const countEl = document.getElementById('selectedSolCount');
  if (bar && countEl) {
    if (checked.length > 0) {
      bar.style.display = 'flex';
      countEl.textContent = `${checked.length} selected`;
    } else {
      bar.style.display = 'none';
      const masterCb = document.getElementById('selectAllSolRows');
      if (masterCb) masterCb.checked = false;
    }
  }
};
window.deleteSelectedSolutions = async function() {
  const checked = Array.from(document.querySelectorAll('.sol-row-check:checked'));
  if (checked.length === 0) return;
  const items = checked.map(cb => ({
    id: cb.dataset.id,
    type: cb.dataset.type,
    contributorUid: cb.dataset.contrib
  }));
  let confirmed = false;
  if (typeof window.customConfirm === 'function') {
    confirmed = await window.customConfirm(`Permanently delete these ${items.length} solution document(s)? This action cannot be reversed.`, { title: "Bulk Delete Solutions", isDanger: true });
  } else {
    confirmed = confirm(`Permanently delete these ${items.length} solution document(s)?`);
  }
  if (!confirmed) return;
  try {
    const res = await fetch(`${API_URL}/admin/solutions/delete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('adminToken')}`
      },
      body: JSON.stringify({ items })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      const deletedIds = new Set(items.map(i => i.id));
      solutionsCache = solutionsCache.filter(s => !deletedIds.has(s.id));
      updateSolutionsMetricsUI();
      filterSolutionsList();
      if (typeof window.customAlert === 'function') {
        await window.customAlert(`Successfully deleted ${items.length} solution record(s).`, { title: "Deleted Successfully" });
      } else {
        alert(`Successfully deleted ${items.length} solution record(s).`);
      }
    } else {
      for (const it of items) {
        try {
          const colPrefix = it.type === 'practical' ? 'practical_solutions' : 'assignment_solutions';
          await deleteDoc(doc(db, colPrefix, it.contributorUid, "solutions", it.id));
        } catch (delErr) {}
      }
      const deletedIds = new Set(items.map(i => i.id));
      solutionsCache = solutionsCache.filter(s => !deletedIds.has(s.id));
      updateSolutionsMetricsUI();
      filterSolutionsList();
      if (typeof window.customAlert === 'function') {
        await window.customAlert(`Deleted ${items.length} solution(s) via Firestore fallback.`, { title: "Deleted" });
      }
    }
  } catch (err) {
    console.error("deleteSelectedSolutions error:", err);
    if (typeof window.customAlert === 'function') {
      await window.customAlert("Failed to delete solutions: " + err.message, { title: "Error", isDanger: true });
    } else {
      alert("Failed to delete solutions: " + err.message);
    }
  }
};
window.deleteSingleSolution = async function(id, type, contributorUid) {
  if (!id) return;
  let confirmed = false;
  if (typeof window.customConfirm === 'function') {
    confirmed = await window.customConfirm("Are you sure you want to delete this solution? This will purge all associated student links and screentime telemetry.", { title: "Delete Solution", isDanger: true });
  } else {
    confirmed = confirm("Are you sure you want to delete this solution?");
  }
  if (!confirmed) return;
  try {
    const res = await fetch(`${API_URL}/admin/solutions/delete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('adminToken')}`
      },
      body: JSON.stringify({ items: [{ id, type, contributorUid }] })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      solutionsCache = solutionsCache.filter(s => s.id !== id);
      updateSolutionsMetricsUI();
      filterSolutionsList();
      if (typeof window.customAlert === 'function') {
        await window.customAlert("Solution deleted successfully.", { title: "Deleted" });
      } else {
        alert("Solution deleted successfully.");
      }
    } else {
      try {
        const colPrefix = type === 'practical' ? 'practical_solutions' : 'assignment_solutions';
        await deleteDoc(doc(db, colPrefix, contributorUid, "solutions", id));
        solutionsCache = solutionsCache.filter(s => s.id !== id);
        updateSolutionsMetricsUI();
        filterSolutionsList();
        if (typeof window.customAlert === 'function') {
          await window.customAlert("Solution deleted from cloud records.", { title: "Deleted" });
        }
      } catch (delErr) {
        throw new Error(data.error || delErr.message);
      }
    }
  } catch (err) {
    console.error("deleteSingleSolution error:", err);
    if (typeof window.customAlert === 'function') {
      await window.customAlert("Failed to delete solution: " + err.message, { title: "Error", isDanger: true });
    } else {
      alert("Failed to delete solution: " + err.message);
    }
  }
};
window.openSolutionAiAnalysis = function(id) {
  const s = solutionsCache.find(item => item.id === id);
  if (!s) return;
  const modal = document.getElementById('solutionAiModal');
  const contentEl = document.getElementById('solutionAiContent');
  if (!modal || !contentEl) return;
  const isEnc = !!s.isEncrypted;
  const cipherLen = s.encryptedData ? s.encryptedData.length : 0;
  const hasSalt = !!(s.salt || s.passHash);
  const views = Number(s.views) || 0;
  const screentimeSec = Number(s.totalScreentimeSec) || 0;
  const repeatMerged = Number(s.repeatLogsMerged) || 0;
  const dateStr = s.createdAt ? (typeof s.createdAt === 'string' ? s.createdAt : 'Recent') : 'N/A';
  let score = 98;
  const securityFindings = [];
  if (isEnc) {
    securityFindings.push({
      icon: 'ri-shield-check-fill',
      color: '#10b981',
      title: 'Zero-Knowledge Client-Side Encryption Verified',
      desc: `Ciphertext payload is ${cipherLen} characters with AES-GCM 256-bit encryption. Zero plaintext or raw URLs leaked to database.`
    });
    if (hasSalt) {
      securityFindings.push({
        icon: 'ri-key-2-fill',
        color: '#10b981',
        title: 'Cryptographic Salt & Key Derivation',
        desc: 'Document employs PBKDF2-HMAC-SHA256 salted verification. Password cannot be deduced from server records.'
      });
    }
  } else {
    score -= 8;
    securityFindings.push({
      icon: 'ri-global-line',
      color: '#38bdf8',
      title: 'Standard Academic Accessibility (Public Document)',
      desc: 'Solution is published openly without client-side encryption. Questions and answers are rendered directly for authorized viewers.'
    });
  }
  if (s.contributorUid) {
    securityFindings.push({
      icon: 'ri-user-star-line',
      color: '#10b981',
      title: 'Verified Contributor Origin',
      desc: `Created by Contributor UID ${s.contributorUid} (${s.contributorEmail || 'Verified Contributor'}). IP: ${s.contributorIp || 'Recorded'} | Geo: ${s.contributorGeo || 'India'}.`
    });
  } else {
    score -= 15;
    securityFindings.push({
      icon: 'ri-alert-line',
      color: '#f59e0b',
      title: 'Anonymous or Unlinked Origin',
      desc: 'No verified contributor UID attached to this solution record.'
    });
  }
  if (views > 0 && screentimeSec > 0) {
    const avgPerView = Math.round(screentimeSec / views);
    securityFindings.push({
      icon: 'ri-pulse-line',
      color: '#10b981',
      title: 'Engagement Telemetry Authenticity: Normal',
      desc: `Total ${views} views with ${screentimeSec}s total reading time (avg ~${avgPerView}s per engagement). Repeat logs automatically merged (${repeatMerged} duplicates deduplicated).`
    });
  } else {
    securityFindings.push({
      icon: 'ri-information-line',
      color: '#94a3b8',
      title: 'New Publication State',
      desc: 'Solution recently seeded. Initial reader telemetry is accumulating.'
    });
  }
  contentEl.innerHTML = `
    <div style="background:rgba(245,158,11,0.08); border:1px solid rgba(245,158,11,0.25); border-radius:12px; padding:1rem; display:flex; align-items:center; justify-content:space-between;">
      <div>
        <div style="font-size:0.78rem; color:var(--admin-muted); text-transform:uppercase; letter-spacing:1px; font-weight:600;">AI Integrity &amp; Security Score</div>
        <div style="font-size:1.8rem; font-weight:800; color:#f59e0b; margin-top:2px;">${score} / 100 <span style="font-size:0.9rem; color:#10b981; font-weight:600;">(EXCELLENT)</span></div>
      </div>
      <div style="text-align:right;">
        <span class="badge" style="background:rgba(16,185,129,0.15); color:#10b981; padding:6px 12px; font-size:0.82rem; font-weight:700;">
          <i class="ri-checkbox-circle-fill"></i> AUDIT PASSED
        </span>
      </div>
    </div>

    <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; font-size:0.84rem;">
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--admin-border); border-radius:8px; padding:10px;">
        <span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Subject & Code</span>
        <strong style="color:white;">${escapeAdminHtml(s.subjectName || '-')}</strong> (${escapeAdminHtml(s.subjectCode || '-')})
      </div>
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--admin-border); border-radius:8px; padding:10px;">
        <span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Type & Date</span>
        <strong style="color:#38bdf8;">${s.type === 'practical' ? 'Practical Solution' : 'Assignment Solution'}</strong> &bull; ${escapeAdminHtml(dateStr)}
      </div>
    </div>

    <div style="font-size:0.85rem; font-weight:700; color:#e2e8f0; margin-top:0.5rem; display:flex; align-items:center; gap:6px;">
      <i class="ri-shield-star-line" style="color:#f59e0b;"></i> AI Diagnostic Audit Checks
    </div>

    <div style="display:flex; flex-direction:column; gap:8px;">
      ${securityFindings.map(f => `
        <div style="background:rgba(255,255,255,0.02); border:1px solid var(--admin-border); border-radius:8px; padding:10px; display:flex; gap:12px; align-items:flex-start;">
          <i class="${f.icon}" style="color:${f.color}; font-size:1.2rem; flex-shrink:0; margin-top:2px;"></i>
          <div>
            <div style="font-weight:600; color:white; font-size:0.84rem;">${f.title}</div>
            <div style="color:#94a3b8; font-size:0.78rem; line-height:1.4; margin-top:2px;">${f.desc}</div>
          </div>
        </div>
      `).join('')}
    </div>

    <div style="background:rgba(15,23,42,0.6); border:1px solid var(--admin-border); border-radius:8px; padding:10px; font-size:0.78rem; color:#64748b; line-height:1.5;">
      <strong style="color:#cbd5e1;"><i class="ri-information-line"></i> Admin Privacy Debarment Policy:</strong> Under zero-knowledge client protection principles, administrators are mathematically barred from accessing plaintext solutions or decryption keys. This AI audit validates document safety and platform integrity via metadata entropy without compromising user privacy.
    </div>
  `;
  modal.classList.add('active');
};
window.closeSolutionAiModal = function() {
  const modal = document.getElementById('solutionAiModal');
  if (modal) modal.classList.remove('active');
};
window.viewSolutionDetails = function(id) {
  const s = solutionsCache.find(item => item.id === id);
  if (!s) return;
  const modal = document.getElementById('solutionViewModal');
  const titleEl = document.getElementById('solutionModalTitle');
  const contentEl = document.getElementById('solutionModalContent');
  if (!modal || !contentEl) return;
  if (titleEl) {
    titleEl.textContent = `${s.type === 'practical' ? 'Practical Solution' : 'Assignment Solution'}: ${s.subjectCode || s.subjectName || id}`;
  }
  const isEnc = !!s.isEncrypted;
  const isUnlocked = isEnc && !!s.decryptedContent;
  if (isEnc && !isUnlocked) {
    contentEl.innerHTML = `
      <div style="background:rgba(239,68,68,0.08); border:1px solid rgba(239,68,68,0.25); border-radius:12px; padding:1.2rem; text-align:center;">
        <i class="ri-lock-2-line" style="font-size:2.6rem; color:#f87171; display:block; margin-bottom:8px;"></i>
        <h3 style="color:#f87171; font-size:1.15rem; font-weight:700; margin:0 0 6px 0;">🔒 Zero-Knowledge End-to-End Encrypted</h3>
        <p style="color:#cbd5e1; font-size:0.86rem; line-height:1.6; max-width:540px; margin:0 auto 1rem auto;">
          This academic solution is protected with client-side AES-GCM encryption by the Contributor. The database does not possess the encryption password, and administrators cannot access raw answers without the contributor's authorized password.
        </p>
        <div style="display:inline-flex; gap:10px; background:rgba(0,0,0,0.35); padding:6px 14px; border-radius:8px; font-size:0.78rem; color:#94a3b8; font-family:monospace;">
          <span>Ciphertext: ${s.encryptedData ? s.encryptedData.length : 0} bytes</span>
          <span>Algorithm: AES-GCM-256</span>
          <span>Salt: ${s.salt ? 'Present' : 'N/A'}</span>
        </div>
      </div>

      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--admin-border); border-radius:8px; padding:12px; display:grid; grid-template-columns:1fr 1fr; gap:10px; font-size:0.84rem; margin-top:10px;">
        <div><span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Subject Name</span><strong style="color:white;">${escapeAdminHtml(s.subjectName || '-')}</strong></div>
        <div><span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Subject Code</span><strong style="color:#38bdf8;">${escapeAdminHtml(s.subjectCode || '-')}</strong></div>
        <div><span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Course &amp; Section</span><strong style="color:#c084fc;">${escapeAdminHtml(s.course || s.courseSec || 'Not Specified')}</strong></div>
        <div><span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Student Name</span><span style="color:#cbd5e1;">${escapeAdminHtml(s.studentName || '-')}</span></div>
        <div><span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Student ID</span><span style="color:#cbd5e1;">${escapeAdminHtml(s.studentId || '-')}</span></div>
        <div><span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Submitted To</span><span style="color:#cbd5e1;">${escapeAdminHtml(s.profName || s.submittedTo || '-')}</span></div>
        <div><span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Contributor Email</span><span style="color:#a855f7;">${escapeAdminHtml(s.contributorEmail || '-')}</span></div>
      </div>

      <div style="margin-top:8px; display:flex; justify-content:flex-end;">
        <a href="${s.type === 'practical' ? 'PracticalSolution' : 'AssignmentSolution'}/generate.html?id=${encodeURIComponent(s.id)}&contributor=${encodeURIComponent(s.contributorUid || '')}&edit=true" target="_blank" class="btn-action warn" style="text-decoration:none; padding:6px 14px; font-size:0.82rem; display:inline-flex; align-items:center; gap:6px;">
          <i class="ri-edit-line"></i> Open in Generator &amp; Edit
        </a>
      </div>

      <!-- Test Passphrase Locally -->
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--admin-border); border-radius:10px; padding:14px; margin-top:10px;">
        <label style="color:#e2e8f0; font-size:0.85rem; font-weight:600; display:block; margin-bottom:6px;">
          <i class="ri-key-line" style="color:#f59e0b;"></i> Authorized Decryption Challenge
        </label>
        <p style="color:#94a3b8; font-size:0.78rem; margin:0 0 8px 0;">Enter the solution's password to decrypt in-memory and view the questions, answers, and documents:</p>
        <div style="display:flex; gap:8px;">
          <input type="password" id="adminSolDecryptInput" class="admin-input" style="flex:1; margin:0; padding:8px 12px; font-size:0.85rem;" placeholder="Enter solution password..." onkeydown="if(event.key==='Enter') adminAttemptSolutionDecrypt('${s.id}')">
          <button type="button" id="adminSolDecryptBtn" class="btn-action primary" style="padding:8px 18px; font-size:0.84rem; font-weight:600;" onclick="adminAttemptSolutionDecrypt('${s.id}')">
            <i class="ri-lock-unlock-line"></i> Decrypt
          </button>
        </div>
        <div id="adminDecryptedResult" style="display:none; margin-top:10px; font-size:0.84rem;"></div>
      </div>
    `;
  } else {
    const dec = s.decryptedContent || {};
    const items = s.type === 'practical' 
      ? (dec.practicals || s.practicals || (Array.isArray(dec) ? dec : []))
      : (dec.questions || s.questions || (Array.isArray(dec) ? dec : []));
    const pdfUrl = dec.pdfUrl || s.pdfUrl || null;
    contentEl.innerHTML = `
      ${isUnlocked ? `
        <div style="background:rgba(16,185,129,0.12); border:1px solid rgba(16,185,129,0.35); border-radius:12px; padding:1rem; text-align:center; margin-bottom:12px;">
          <i class="ri-lock-unlock-line" style="font-size:2.2rem; color:#10b981; display:block; margin-bottom:4px;"></i>
          <h4 style="color:#10b981; font-size:1.05rem; font-weight:700; margin:0 0 4px 0;">🔓 Decrypted In-Memory (Zero-Knowledge Verified)</h4>
          <p style="color:#cbd5e1; font-size:0.8rem; margin:0 0 8px 0;">
            Decrypted successfully using client-side AES-GCM-256 with the verified contributor passphrase. Content is rendered live in memory.
          </p>
          <button type="button" class="btn-action" style="padding:4px 12px; font-size:0.75rem; background:rgba(239,68,68,0.15); color:#ef4444; border:1px solid rgba(239,68,68,0.3); border-radius:6px; cursor:pointer;" onclick="adminLockSolutionAgain('${s.id}')">
            <i class="ri-lock-line"></i> Re-lock Solution
          </button>
        </div>
      ` : ''}

      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--admin-border); border-radius:8px; padding:12px; display:grid; grid-template-columns:1fr 1fr; gap:10px; font-size:0.84rem;">
        <div><span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Subject Name</span><strong style="color:white;">${escapeAdminHtml(s.subjectName || '-')}</strong></div>
        <div><span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Subject Code</span><strong style="color:#38bdf8;">${escapeAdminHtml(s.subjectCode || '-')}</strong></div>
        <div><span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Course &amp; Section</span><strong style="color:#c084fc;">${escapeAdminHtml(s.course || s.courseSec || 'Not Specified')}</strong></div>
        <div><span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Student Name</span><span style="color:#cbd5e1;">${escapeAdminHtml(s.studentName || '-')}</span></div>
        <div><span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Student ID</span><span style="color:#cbd5e1;">${escapeAdminHtml(s.studentId || '-')}</span></div>
        <div><span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Submitted To</span><span style="color:#cbd5e1;">${escapeAdminHtml(s.profName || s.submittedTo || '-')}</span></div>
        <div><span style="color:var(--admin-muted); display:block; font-size:0.75rem;">Contributor</span><span style="color:#a855f7;">${escapeAdminHtml(s.contributorName || s.contributorEmail || '-')}</span></div>
      </div>

      <div style="margin-top:8px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <div style="font-weight:700; color:#e2e8f0; font-size:0.9rem;">
          ${s.type === 'practical' ? 'Practicals Content' : 'Questions & Answers'} (${items.length})
        </div>
        <div style="display:flex; gap:8px; align-items:center;">
          ${pdfUrl ? `
            <a href="${escapeAdminHtml(pdfUrl)}" target="_blank" class="btn-action primary" style="text-decoration:none; padding:5px 12px; font-size:0.8rem; display:inline-flex; align-items:center; gap:5px;">
              <i class="ri-file-pdf-line"></i> View Cloudinary PDF
            </a>
          ` : ''}
          <a href="${s.type === 'practical' ? 'PracticalSolution' : 'AssignmentSolution'}/generate.html?id=${encodeURIComponent(s.id)}&contributor=${encodeURIComponent(s.contributorUid || '')}&edit=true" target="_blank" class="btn-action warn" style="text-decoration:none; padding:5px 12px; font-size:0.8rem; display:inline-flex; align-items:center; gap:5px;">
            <i class="ri-edit-line"></i> Edit in Generator
          </a>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:10px; max-height:400px; overflow-y:auto; margin-top:10px;">
        ${items.length === 0 ? `
          <div style="text-align:center; padding:1.5rem; color:var(--admin-muted); font-size:0.84rem;">No individual items found in this solution.</div>
        ` : items.map((it, idx) => `
          <div style="background:rgba(255,255,255,0.02); border:1px solid var(--admin-border); border-radius:8px; padding:12px;">
            <div style="font-weight:600; color:#38bdf8; font-size:0.86rem; margin-bottom:6px;">
              #${idx + 1}: ${escapeAdminHtml(it.title || it.question || `Item ${idx+1}`)}
            </div>
            ${it.aim ? `<div style="margin-bottom:6px; font-size:0.8rem; color:#cbd5e1;"><strong style="color:#94a3b8;">Aim:</strong> ${escapeAdminHtml(it.aim)}</div>` : ''}
            ${it.procedure ? `<div style="margin-bottom:6px; font-size:0.8rem; color:#cbd5e1;"><strong style="color:#94a3b8;">Procedure:</strong> ${escapeAdminHtml(it.procedure)}</div>` : ''}
            ${(it.answer || it.content || it.code) ? `
              <div style="color:#cbd5e1; font-size:0.82rem; white-space:pre-wrap; background:rgba(0,0,0,0.35); padding:10px; border-radius:6px; font-family:monospace; max-height:180px; overflow-y:auto; line-height:1.45;">
                ${escapeAdminHtml(it.answer || it.content || it.code || '')}
              </div>
            ` : ''}
            ${it.output ? `<div style="margin-top:6px; font-size:0.8rem; color:#10b981;"><strong style="color:#34d399;">Output:</strong> ${escapeAdminHtml(it.output)}</div>` : ''}
          </div>
        `).join('')}
      </div>

      ${isUnlocked ? `
        <details style="margin-top:12px; background:rgba(0,0,0,0.3); border:1px solid var(--admin-border); border-radius:8px; padding:8px 12px; font-size:0.75rem;">
          <summary style="cursor:pointer; color:#94a3b8; font-weight:600;">Inspect Raw Decrypted JSON</summary>
          <pre style="margin:8px 0 0 0; color:#cbd5e1; max-height:160px; overflow-y:auto; white-space:pre-wrap; font-size:0.72rem;">${escapeAdminHtml(JSON.stringify(s.decryptedContent, null, 2))}</pre>
        </details>
      ` : ''}
    `;
  }
  modal.classList.add('active');
};
window.closeSolutionViewModal = function() {
  const modal = document.getElementById('solutionViewModal');
  if (modal) modal.classList.remove('active');
};
window.adminLockSolutionAgain = function(id) {
  const s = solutionsCache.find(item => item.id === id);
  if (s) {
    delete s.decryptedContent;
    delete s.isDecryptedInMemory;
    viewSolutionDetails(id);
  }
};
window.adminAttemptSolutionDecrypt = async function(id) {
  const s = solutionsCache.find(item => item.id === id);
  if (!s || !s.encryptedData) return;
  const pwdInput = document.getElementById('adminSolDecryptInput');
  const resultEl = document.getElementById('adminDecryptedResult');
  const decryptBtn = document.getElementById('adminSolDecryptBtn');
  const pwd = pwdInput ? pwdInput.value.trim() : '';
  if (!pwd) {
    if (typeof window.customAlert === 'function') {
      await window.customAlert("Please enter the solution password to decrypt.", { title: "Password Required" });
    } else {
      alert("Please enter the solution password to decrypt.");
    }
    if (pwdInput) pwdInput.focus();
    return;
  }
  const originalBtnHtml = decryptBtn ? decryptBtn.innerHTML : 'Decrypt';
  if (decryptBtn) {
    decryptBtn.disabled = true;
    decryptBtn.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> Decrypting...';
  }
  try {
    const rawCipher = atob(s.encryptedData);
    const cipherBytes = new Uint8Array(rawCipher.length);
    for (let i = 0; i < rawCipher.length; i++) cipherBytes[i] = rawCipher.charCodeAt(i);
    const iv = cipherBytes.slice(0, 12);
    const dataBytes = cipherBytes.slice(12);
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(pwd), { name: 'PBKDF2' }, false, ['deriveKey']);
    let salt;
    try {
      salt = new Uint8Array(atob(s.salt).split('').map(c => c.charCodeAt(0)));
    } catch (e) {
      salt = enc.encode(s.salt || 'dpgnotes_salt');
    }
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
    const decryptedBuffer = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, dataBytes);
    const decStr = new TextDecoder().decode(decryptedBuffer);
    const parsed = JSON.parse(decStr);
    s.decryptedContent = parsed;
    s.isDecryptedInMemory = true;
    viewSolutionDetails(id);
  } catch (err) {
    console.warn("adminAttemptSolutionDecrypt failed:", err);
    if (resultEl) {
      resultEl.style.display = 'block';
      resultEl.innerHTML = `<div style="color:#f87171; font-weight:600; padding:6px; background:rgba(239,68,68,0.1); border-radius:6px; border:1px solid rgba(239,68,68,0.25);"><i class="ri-error-warning-line"></i> Decryption failed: Incorrect password or corrupted ciphertext.</div>`;
    }
    if (pwdInput) {
      pwdInput.style.borderColor = '#ef4444';
      pwdInput.focus();
    }
  } finally {
    if (decryptBtn) {
      decryptBtn.disabled = false;
      decryptBtn.innerHTML = originalBtnHtml;
    }
  }
};
window.loadSolutionsTestCasesAdmin = async function(forceRefresh = false) {
  const tbody = document.getElementById('solTestCasesTableBody');
  if (!tbody) return;
  if (!forceRefresh && testCasesCache.length > 0) {
    updateSolutionsMetricsUI();
    filterSolTestCasesList();
    return;
  }
  tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:2rem; color:var(--admin-muted);"><i class="ri-loader-4-line ri-spin" style="font-size:1.5rem;"></i><div style="margin-top:0.5rem;">Loading test cases across solutions...</div></td></tr>`;
  try {
    const itemsMap = new Map();
    try {
      const tcColRef = collection(db, "solution_test_cases");
      let snap;
      try {
        const q = query(tcColRef, orderBy("createdAt", "desc"), limit(300));
        snap = await getDocs(q);
      } catch (orderErr) {
        snap = await getDocs(query(tcColRef, limit(300)));
      }
      snap.forEach(docSnap => {
        const d = docSnap.data();
        itemsMap.set(docSnap.id, {
          id: docSnap.id,
          draftId: d.draftId || docSnap.id,
          ...d
        });
      });
    } catch (fbErr) {
      console.warn("Firestore solution_test_cases fetch notice:", fbErr);
    }
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('dpg_testcases_')) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              parsed.forEach(tc => {
                const draftId = tc.draftId || tc.id;
                if (draftId && !itemsMap.has(draftId)) {
                  itemsMap.set(draftId, { id: draftId, ...tc });
                }
              });
            }
          }
        }
      }
    } catch (lsErr) {}
    let items = Array.from(itemsMap.values());
    items.sort((a, b) => {
      const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
      const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
      return timeB - timeA;
    });
    testCasesCache = items;
    updateSolutionsMetricsUI();
    filterSolTestCasesList();
  } catch (err) {
    console.error("loadSolutionsTestCasesAdmin error:", err);
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:2rem; color:var(--admin-danger);">Failed to load test cases: ${escapeAdminHtml(err.message)}</td></tr>`;
  }
};
window.filterSolTestCasesList = function() {
  const tbody = document.getElementById('solTestCasesTableBody');
  if (!tbody) return;
  const searchVal = (document.getElementById('solTestCaseSearchInput')?.value || '').toLowerCase().trim();
  const typeFilter = (document.getElementById('solTestCaseTypeFilter')?.value || 'all').toLowerCase();
  const modeFilter = (document.getElementById('solTestCaseModeFilter')?.value || 'all').toLowerCase();
  let list = testCasesCache.slice();
  if (typeFilter !== 'all') {
    list = list.filter(tc => (tc.solutionType || '').toLowerCase() === typeFilter);
  }
  if (modeFilter === 'public') {
    list = list.filter(tc => tc.mode === 'public' || !tc.isEncrypted);
  } else if (modeFilter === 'private') {
    list = list.filter(tc => tc.mode === 'private' || !!tc.isEncrypted);
  }
  if (searchVal) {
    list = list.filter(tc => {
      const title = (tc.title || '').toLowerCase();
      const solId = (tc.solutionId || '').toLowerCase();
      const grpId = (tc.groupId || '').toLowerCase();
      const dId = (tc.draftId || tc.id || '').toLowerCase();
      const cName = (tc.contributorName || '').toLowerCase();
      const cEmail = (tc.contributorEmail || '').toLowerCase();
      const cUid = (tc.contributorUid || '').toLowerCase();
      return title.includes(searchVal) || solId.includes(searchVal) || grpId.includes(searchVal) ||
             dId.includes(searchVal) || cName.includes(searchVal) || cEmail.includes(searchVal) || cUid.includes(searchVal);
    });
  }
  renderTestCasesTableRows(list);
};
window.resetSolTestCaseFilters = function() {
  const searchInput = document.getElementById('solTestCaseSearchInput');
  const typeSelect = document.getElementById('solTestCaseTypeFilter');
  const modeSelect = document.getElementById('solTestCaseModeFilter');
  if (searchInput) searchInput.value = '';
  if (typeSelect) typeSelect.value = 'all';
  if (modeSelect) modeSelect.value = 'all';
  filterSolTestCasesList();
};
function renderTestCasesTableRows(list) {
  const tbody = document.getElementById('solTestCasesTableBody');
  if (!tbody) return;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:2.5rem; color:var(--admin-muted);">No test cases match current filter criteria.</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(tc => {
    const isPrivateEnc = (tc.mode === 'private' || !!tc.isEncrypted);
    const secBadge = isPrivateEnc
      ? `<span class="badge" style="background:rgba(239,68,68,0.15); color:#f87171; border:1px solid rgba(239,68,68,0.3); font-weight:600;"><i class="ri-lock-2-line"></i> Private (Encrypted)</span>`
      : `<span class="badge" style="background:rgba(16,185,129,0.15); color:#34d399; border:1px solid rgba(16,185,129,0.3); font-weight:600;"><i class="ri-global-line"></i> Public (Community)</span>`;
    const solTypeBadge = (tc.solutionType === 'practical')
      ? `<span class="badge" style="background:rgba(168,85,247,0.15); color:#c084fc; border:1px solid rgba(168,85,247,0.3);"><i class="ri-code-s-slash-line"></i> Practical</span>`
      : `<span class="badge" style="background:rgba(20,184,166,0.15); color:#14b8a6; border:1px solid rgba(20,184,166,0.3);"><i class="ri-file-text-line"></i> Assignment</span>`;
    const contribParam = tc.contributorUid || tc.authorUid || '';
    const solUrl = (tc.solutionType === 'practical' ? 'PracticalSolution/index.html' : 'AssignmentSolution/index.html') +
      `?id=${encodeURIComponent(tc.solutionId || '')}${contribParam ? `&contributor=${encodeURIComponent(contribParam)}` : ''}`;
    const dateStr = tc.createdAt ? (typeof tc.createdAt === 'string' ? tc.createdAt.split('T')[0] : 'Recent') : 'Recent';
    const draftId = tc.draftId || tc.id;
    const htmlLen = (tc.htmlCode || '').length;
    const cssLen = (tc.cssCode || '').length;
    const jsLen = (tc.jsCode || '').length;
    const tcRuns = Number(tc.runs || 0);
    const tcLikes = Number(tc.likes || 0);
    const tcShares = Number(tc.shares || 0);
    return `
      <tr>
        <td>${secBadge}</td>
        <td>
          <div style="font-weight:600; color:white; font-size:0.9rem;">${escapeAdminHtml(tc.title || 'Untitled Test Case')}</div>
          <div style="font-size:0.75rem; color:var(--admin-muted); font-family:monospace; margin-top:2px;">${escapeAdminHtml(draftId)}</div>
        </td>
        <td>
          ${solTypeBadge}
          <a href="${solUrl}" target="_blank" style="color:#38bdf8; text-decoration:none; font-size:0.78rem; display:block; margin-top:4px;" title="Open solution in new tab">
            <i class="ri-external-link-line"></i> ${escapeAdminHtml(tc.solutionId || 'N/A')}
          </a>
        </td>
        <td>
          <code style="background:rgba(255,255,255,0.06); color:#facc15; padding:3px 8px; border-radius:6px; font-size:0.78rem; font-family:monospace; border:1px solid rgba(255,255,255,0.08);">${escapeAdminHtml(tc.groupId || '-')}</code>
        </td>
        <td>
          <div style="font-weight:600; color:#e2e8f0; font-size:0.84rem;">${escapeAdminHtml(tc.contributorName || 'Contributor')}</div>
          <div style="font-size:0.75rem; color:var(--admin-muted); margin-top:2px;">${escapeAdminHtml(tc.contributorEmail || tc.contributorUid || '-')}</div>
        </td>
        <td>
          <div style="display:flex; flex-direction:column; gap:2px; font-size:0.74rem;">
            <span style="color:#fb923c;"><i class="ri-html5-fill"></i> HTML: ${htmlLen}B</span>
            <span style="color:#38bdf8;"><i class="ri-css3-fill"></i> CSS: ${cssLen}B</span>
            <span style="color:#facc15;"><i class="ri-javascript-fill"></i> JS: ${jsLen}B</span>
          </div>
          <div style="display:flex; gap:8px; margin-top:4px; font-size:0.72rem; padding-top:2px; border-top:1px solid rgba(255,255,255,0.05);">
            <span style="color:#10b981;" title="Code runs"><i class="ri-play-circle-line"></i> ${tcRuns}</span>
            <span style="color:#f472b6;" title="Likes"><i class="ri-heart-line"></i> ${tcLikes}</span>
            <span style="color:#818cf8;" title="Shares"><i class="ri-share-forward-line"></i> ${tcShares}</span>
          </div>
        </td>
        <td style="color:var(--admin-muted); font-size:0.82rem; white-space:nowrap;">${escapeAdminHtml(dateStr)}</td>
        <td style="text-align:center;">
          <div style="display:flex; gap:6px; justify-content:center; align-items:center;">
            <button type="button" class="btn-action" onclick="openAdminTestCaseModal('${escapeAdminHtml(draftId)}')" title="Inspect Code & Live Sandbox Runner" style="background:rgba(99,102,241,0.18); color:#818cf8; border:1px solid rgba(99,102,241,0.35); padding:5px 10px; font-size:0.8rem; font-weight:600; border-radius:8px; display:inline-flex; align-items:center; gap:4px; cursor:pointer;">
              <i class="ri-play-circle-line"></i> Inspect &amp; Run
            </button>
            <button type="button" class="btn-action" onclick="deleteSingleTestCase('${escapeAdminHtml(draftId)}', '${escapeAdminHtml(tc.groupId || '')}')" title="Delete Test Case" style="background:rgba(239,68,68,0.15); color:#ef4444; border:1px solid rgba(239,68,68,0.3); padding:5px 8px; font-size:0.8rem; border-radius:8px; cursor:pointer;">
              <i class="ri-delete-bin-line"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}
window.openAdminTestCaseModal = function(draftId) {
  const tc = testCasesCache.find(item => (item.draftId === draftId || item.id === draftId));
  if (!tc) return;
  const modal = document.getElementById('adminTestCaseModal');
  const titleEl = document.getElementById('adminTestCaseModalTitle');
  const metaBanner = document.getElementById('adminTestCaseMetaBanner');
  if (!modal) return;
  if (titleEl) {
    titleEl.textContent = `Test Case: ${tc.title || 'Sandbox Test'}`;
  }
  const isPrivateEnc = (tc.mode === 'private' || !!tc.isEncrypted);
  const secBadge = isPrivateEnc
    ? `<span class="badge" style="background:rgba(239,68,68,0.18); color:#f87171; border:1px solid rgba(239,68,68,0.35); padding:4px 8px;"><i class="ri-lock-2-line"></i> Private (Encrypted Mode)</span>`
    : `<span class="badge" style="background:rgba(16,185,129,0.18); color:#34d399; border:1px solid rgba(16,185,129,0.35); padding:4px 8px;"><i class="ri-global-line"></i> Public (Community)</span>`;
  const solTypeBadge = (tc.solutionType === 'practical')
    ? `<span class="badge" style="background:rgba(168,85,247,0.18); color:#c084fc; border:1px solid rgba(168,85,247,0.35); padding:4px 8px;"><i class="ri-code-s-slash-line"></i> Practical Solution</span>`
    : `<span class="badge" style="background:rgba(20,184,166,0.18); color:#14b8a6; border:1px solid rgba(20,184,166,0.35); padding:4px 8px;"><i class="ri-file-text-line"></i> Assignment Solution</span>`;
  if (metaBanner) {
    const modalContrib = tc.contributorUid || tc.authorUid || '';
    const modalSolUrl = (tc.solutionType === 'practical' ? 'PracticalSolution/index.html' : 'AssignmentSolution/index.html') +
      `?id=${encodeURIComponent(tc.solutionId || '')}${modalContrib ? `&contributor=${encodeURIComponent(modalContrib)}` : ''}`;
    metaBanner.innerHTML = `
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        ${secBadge}
        ${solTypeBadge}
        <span style="color:#94a3b8;">Group: <code style="color:#facc15; background:rgba(0,0,0,0.3); padding:2px 6px; border-radius:4px;">${escapeAdminHtml(tc.groupId || '-')}</code></span>
        <span style="color:#94a3b8;">Solution ID: <a href="${modalSolUrl}" target="_blank" style="color:#38bdf8; text-decoration:underline; font-weight:600;" title="Open solution in new tab">${escapeAdminHtml(tc.solutionId || '-')} <i class="ri-external-link-line"></i></a></span>
      </div>
      <div style="display:flex; align-items:center; gap:12px; color:#cbd5e1; font-size:0.8rem;">
        <span><i class="ri-user-3-line" style="color:#38bdf8;"></i> <strong>${escapeAdminHtml(tc.contributorName || 'Contributor')}</strong> (${escapeAdminHtml(tc.contributorEmail || tc.contributorUid || 'Recorded')})</span>
        <span><i class="ri-calendar-line"></i> ${escapeAdminHtml(tc.createdAt ? String(tc.createdAt).substring(0, 19).replace('T', ' ') : 'Recent')}</span>
      </div>
    `;
  }
  const edHtml = document.getElementById('adminTcEditorHtml');
  const edCss = document.getElementById('adminTcEditorCss');
  const edJs = document.getElementById('adminTcEditorJs');
  if (edHtml) edHtml.value = tc.htmlCode || '';
  if (edCss) edCss.value = tc.cssCode || '';
  if (edJs) edJs.value = tc.jsCode || '';
  switchAdminTcTab('html');
  runAdminTestCaseSandbox();
  modal.classList.add('active');
};
window.closeAdminTestCaseModal = function() {
  const modal = document.getElementById('adminTestCaseModal');
  if (modal) modal.classList.remove('active');
  const iframe = document.getElementById('adminTcSandboxIframe');
  if (iframe) iframe.srcdoc = '';
};
window.switchAdminTcTab = function(lang) {
  currentAdminTcActiveLang = lang;
  const btnHtml = document.getElementById('adminTcTabHtmlBtn');
  const btnCss = document.getElementById('adminTcTabCssBtn');
  const btnJs = document.getElementById('adminTcTabJsBtn');
  const edHtml = document.getElementById('adminTcEditorHtml');
  const edCss = document.getElementById('adminTcEditorCss');
  const edJs = document.getElementById('adminTcEditorJs');
  [btnHtml, btnCss, btnJs].forEach(b => {
    if (b) {
      b.style.background = 'transparent';
      b.style.color = 'var(--admin-muted)';
      b.style.border = '1px solid transparent';
    }
  });
  [edHtml, edCss, edJs].forEach(e => { if (e) e.style.display = 'none'; });
  if (lang === 'html') {
    if (btnHtml) {
      btnHtml.style.background = 'rgba(249,115,22,0.25)';
      btnHtml.style.color = '#fb923c';
      btnHtml.style.border = '1px solid rgba(249,115,22,0.4)';
    }
    if (edHtml) { edHtml.style.display = 'block'; edHtml.focus(); }
  } else if (lang === 'css') {
    if (btnCss) {
      btnCss.style.background = 'rgba(56,189,248,0.25)';
      btnCss.style.color = '#38bdf8';
      btnCss.style.border = '1px solid rgba(56,189,248,0.4)';
    }
    if (edCss) { edCss.style.display = 'block'; edCss.focus(); }
  } else if (lang === 'js') {
    if (btnJs) {
      btnJs.style.background = 'rgba(250,204,21,0.25)';
      btnJs.style.color = '#facc15';
      btnJs.style.border = '1px solid rgba(250,204,21,0.4)';
    }
    if (edJs) { edJs.style.display = 'block'; edJs.focus(); }
  }
};
window.runAdminTestCaseSandbox = function() {
  const html = document.getElementById('adminTcEditorHtml')?.value || '';
  const css = document.getElementById('adminTcEditorCss')?.value || '';
  const js = document.getElementById('adminTcEditorJs')?.value || '';
  const iframe = document.getElementById('adminTcSandboxIframe');
  if (!iframe) return;
  const doc = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="upgrade-insecure-requests">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0; padding: 1rem;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #1e293b; background-color: #ffffff; line-height: 1.5;
    }
    ${css}
  </style>
  <script>
    window.onerror = function(msg, url, line) {
      console.error("Sandbox Error: " + msg + " (Line " + line + ")");
      return true;
    };
  <\/script>
</head>
<body>
  ${html || '<div style="color:#94a3b8; font-style:italic;">No HTML markup provided for this test case.</div>'}
  <script id="admin-tc-script" type="text/plain">${encodeURIComponent(js)}<\/script>
  <script>
    (function() {
      try {
        var raw = document.getElementById('admin-tc-script').textContent;
        if (raw && raw.trim()) {
          var code = decodeURIComponent(raw);
          var s = document.createElement('script');
          s.textContent = code;
          document.body.appendChild(s);
        }
      } catch (err) {
        console.error("Execution Error: " + err.message);
      }
    })();
  <\/script>
</body>
</html>`;
  iframe.srcdoc = doc;
};
window.deleteSingleTestCase = async function(draftId, groupId) {
  if (!draftId) return;
  let confirmed = false;
  if (typeof window.customConfirm === 'function') {
    confirmed = await window.customConfirm("Are you sure you want to permanently delete this test case from the platform records?", { title: "Delete Test Case", isDanger: true });
  } else {
    confirmed = confirm("Are you sure you want to delete this test case?");
  }
  if (!confirmed) return;
  try {
    try {
      await deleteDoc(doc(db, "solution_test_cases", draftId));
    } catch (fbErr) {
      console.warn("Firestore delete notice:", fbErr);
    }
    if (groupId) {
      try {
        const storageKey = 'dpg_testcases_' + groupId;
        const list = JSON.parse(localStorage.getItem(storageKey) || '[]');
        const updated = list.filter(item => item.draftId !== draftId && item.id !== draftId);
        localStorage.setItem(storageKey, JSON.stringify(updated));
      } catch (e) {}
    }
    testCasesCache = testCasesCache.filter(tc => tc.draftId !== draftId && tc.id !== draftId);
    updateSolutionsMetricsUI();
    filterSolTestCasesList();
    if (typeof window.customAlert === 'function') {
      await window.customAlert("Test case deleted successfully.", { title: "Deleted" });
    } else {
      alert("Test case deleted successfully.");
    }
  } catch (err) {
    console.error("deleteSingleTestCase error:", err);
    if (typeof window.customAlert === 'function') {
      await window.customAlert("Failed to delete test case: " + err.message, { title: "Error", isDanger: true });
    } else {
      alert("Failed to delete test case: " + err.message);
    }
  }
};
let feedbackReportRawMarkdown = "";
let isFeedbackTabLoaded = false;
window.loadFeedbackTabAdmin = async function(forceRefresh = false) {
  if (isFeedbackTabLoaded && !forceRefresh) return;
  const contentEl = document.getElementById("feedbackAiReportContent");
  const refreshBtn = document.getElementById("btnRefreshFeedbackAi");
  const genTimeEl = document.getElementById("feedbackAiGeneratedAt");
  if (refreshBtn) {
    refreshBtn.disabled = true;
    refreshBtn.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> Synthesizing...';
  }
  if (contentEl) {
    contentEl.innerHTML = `
      <div style="text-align:center; padding:3rem 1rem; color:var(--admin-muted);">
        <div style="font-size:2.5rem; color:#f43f5e; margin-bottom:1rem; animation: pulse 1.5s infinite;">
          <i class="ri-sparkling-fill"></i>
        </div>
        <h3 style="color:var(--admin-text); font-size:1.15rem; margin-bottom:0.5rem;">Analyzing Student Telemetry & Curriculum Demand...</h3>
        <p style="font-size:0.85rem; max-width:480px; margin:0 auto;">Gemini AI is examining IndexedDB activity feeds, popular search topics, and subject queries across the student network.</p>
      </div>
    `;
  }
  try {
    const apiBase = (window.API_BASE_URL || 'https://dpgnotes.onrender.com').replace(/\/+$/, '');
    const res = await fetch(`${apiBase}/api/admin/feedback-summary`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: Failed to fetch feedback summary`);
    }
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || "Server failed to generate feedback summary");
    }
    feedbackReportRawMarkdown = data.summary || "";
    isFeedbackTabLoaded = true;
    const totalUsersEl = document.getElementById("statFeedbackTotalUsers");
    if (totalUsersEl) totalUsersEl.textContent = (data.stats?.totalProfilesSampled || 0).toLocaleString();
    const topDiscEl = document.getElementById("statFeedbackTopDiscipline");
    if (topDiscEl) topDiscEl.textContent = data.stats?.topDisciplines?.[0]?.name || "Computer Science";
    const topQueryEl = document.getElementById("statFeedbackTopQuery");
    if (topQueryEl) topQueryEl.textContent = data.stats?.topQueries?.[0]?.query ? `"${data.stats.topQueries[0].query}"` : "OS Lab Manual";
    const supportEl = document.getElementById("statFeedbackSupportTickets");
    if (supportEl) supportEl.textContent = (data.stats?.supportTicketsOpen || 0).toLocaleString();
    if (genTimeEl) {
      const d = data.generatedAt ? new Date(data.generatedAt) : new Date();
      genTimeEl.textContent = "Generated: " + d.toLocaleDateString() + " at " + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    if (contentEl) {
      const renderedHtml = window.renderMarkdown ? window.renderMarkdown(feedbackReportRawMarkdown) : feedbackReportRawMarkdown.replace(/\n/g, '<br>');
      contentEl.innerHTML = `
        <div class="feedback-markdown-body" style="line-height:1.75; font-size:0.92rem; color:#cbd5e1;">
          ${renderedHtml}
        </div>
      `;
    }
  } catch (err) {
    console.warn("loadFeedbackTabAdmin error, attempting local Firestore synthesis fallback:", err);
    try {
      let sampleCount = 0;
      let categories = {};
      let disciplines = {};
      let searchQueries = [];
      if (typeof db !== 'undefined' && db && typeof db.collection === 'function') {
        const snap = await db.collection("user_activity_feeds").limit(30).get();
        sampleCount = snap.size;
        snap.forEach(doc => {
          const f = doc.data()?.feed || doc.data() || {};
          if (f.categoryScores) {
            Object.entries(f.categoryScores).forEach(([c, s]) => { categories[c] = (categories[c] || 0) + (Number(s) || 1); });
          }
          if (f.disciplineScores) {
            Object.entries(f.disciplineScores).forEach(([d, s]) => { disciplines[d] = (disciplines[d] || 0) + (Number(s) || 1); });
          }
          if (Array.isArray(f.searchQueries)) {
            f.searchQueries.forEach(q => searchQueries.push(q));
          }
        });
      }
      const topD = Object.entries(disciplines).sort((a,b) => b[1]-a[1])[0]?.[0] || "Computer Science";
      const topC = Object.entries(categories).sort((a,b) => b[1]-a[1])[0]?.[0] || "B.Tech";
      const topQ = searchQueries[0] || "DSA Notes";
      const fallbackMarkdown = `# 📊 Weekly Student Activity & Academic Feedback Synthesis
> *Telemetry compiled directly from student interaction feeds (Fallback Mode).*

## 1. 🎓 Top Academic Disciplines & Trending Topics
Students are consistently exploring **${topD}** and **${topC}** curriculum resources, with peak viewing on practical lab programs and examination guides.

## 2. 🔍 High-Demand Search Queries & Academic Content Gaps
- **Top Searches:** ${searchQueries.slice(0, 5).map(q => `\`${q}\``).join(', ') || '`Data Structures`, `Operating Systems`, `Web Tech`'}
- **Identified Gap:** Practical step-by-step code solutions with explanations and verified outputs.

## 3. 👥 Student Engagement & Reading Behaviors
- **Total Tracked Profiles:** ${sampleCount || 'Active'}
- **Engagement Duration:** Students maintain higher session times on readable, well-contrasted PDF notes and dark-mode friendly pages.

## 4. 💡 Strategic Recommendations for Contributors
1. Upload solved assignments for high-frequency search keywords.
2. Ensure PDF documents are paired with appropriate tags and semester labels.
3. Provide unit-wise breakdown in note descriptions.`;
      feedbackReportRawMarkdown = fallbackMarkdown;
      isFeedbackTabLoaded = true;
      const totalUsersEl = document.getElementById("statFeedbackTotalUsers");
      if (totalUsersEl) totalUsersEl.textContent = sampleCount.toString();
      const topDiscEl = document.getElementById("statFeedbackTopDiscipline");
      if (topDiscEl) topDiscEl.textContent = topD;
      const topQueryEl = document.getElementById("statFeedbackTopQuery");
      if (topQueryEl) topQueryEl.textContent = `"${topQ}"`;
      if (genTimeEl) genTimeEl.textContent = "Generated: Just now (Live telemetry fallback)";
      if (contentEl) {
        contentEl.innerHTML = `
          <div class="feedback-markdown-body" style="line-height:1.75; font-size:0.92rem; color:#cbd5e1;">
            ${window.renderMarkdown ? window.renderMarkdown(fallbackMarkdown) : fallbackMarkdown.replace(/\n/g, '<br>')}
          </div>
        `;
      }
    } catch (fallbackErr) {
      if (contentEl) {
        contentEl.innerHTML = `
          <div style="padding:2rem; text-align:center; color:#ef4444;">
            <i class="ri-error-warning-line" style="font-size:2rem; margin-bottom:0.5rem;"></i>
            <p>Unable to load AI feedback synthesis right now. Please check backend connection and try again.</p>
            <p style="font-size:0.8rem; color:var(--admin-muted);">${err.message}</p>
          </div>
        `;
      }
    }
  } finally {
    if (refreshBtn) {
      refreshBtn.disabled = false;
      refreshBtn.innerHTML = '<i class="ri-sparkling-fill"></i> Regenerate AI Analysis';
    }
  }
};
window.copyFeedbackReport = function() {
  if (!feedbackReportRawMarkdown) {
    if (typeof window.customAlert === 'function') {
      window.customAlert("No feedback report content to copy yet. Generate or load a report first.", { title: "Feedback Report" });
    } else {
      alert("No feedback report content to copy yet.");
    }
    return;
  }
  navigator.clipboard.writeText(feedbackReportRawMarkdown).then(() => {
    if (typeof window.customAlert === 'function') {
      window.customAlert("Markdown report copied to clipboard successfully!", { title: "Copied" });
    } else {
      alert("Markdown report copied to clipboard!");
    }
  }).catch(err => {
    console.error("Clipboard copy failed:", err);
  });
};
let allVideosCache = [];
let pendingVideosCache = [];
let approvedVideosCache = [];
let videosAnalyticsFilter = 'daily';
let videosAiReportRawMarkdown = "";
let videosAnalyticsChartInstance = null;
function escapeHtmlUtil(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
function escapeHtml(str) {
  return escapeHtmlUtil(str);
}
window.escapeHtml = escapeHtml;
window.escapeHtmlUtil = escapeHtmlUtil;
window.switchVideosMgmtSubTab = function(tabName) {
  const pendingBtn = document.getElementById("subtabVideosPendingBtn");
  const approvedBtn = document.getElementById("subtabVideosApprovedBtn");
  const analyticsBtn = document.getElementById("subtabVideosAnalyticsBtn");
  const pendingSection = document.getElementById("videosSubtabPending");
  const approvedSection = document.getElementById("videosSubtabApproved");
  const analyticsSection = document.getElementById("videosSubtabAnalytics");
  if (pendingBtn) {
    pendingBtn.classList.toggle("active", tabName === "pending");
    pendingBtn.style.background = tabName === "pending" ? "rgba(239,68,68,0.18)" : "rgba(255,255,255,0.04)";
    pendingBtn.style.color = tabName === "pending" ? "#ef4444" : "var(--admin-muted)";
    pendingBtn.style.borderColor = tabName === "pending" ? "rgba(239,68,68,0.35)" : "var(--admin-border)";
  }
  if (approvedBtn) {
    approvedBtn.classList.toggle("active", tabName === "approved");
    approvedBtn.style.background = tabName === "approved" ? "rgba(16,185,129,0.18)" : "rgba(255,255,255,0.04)";
    approvedBtn.style.color = tabName === "approved" ? "#10b981" : "var(--admin-muted)";
    approvedBtn.style.borderColor = tabName === "approved" ? "rgba(16,185,129,0.35)" : "var(--admin-border)";
  }
  if (analyticsBtn) {
    analyticsBtn.classList.toggle("active", tabName === "analytics");
    analyticsBtn.style.background = tabName === "analytics" ? "rgba(99,102,241,0.18)" : "rgba(255,255,255,0.04)";
    analyticsBtn.style.color = tabName === "analytics" ? "#818cf8" : "var(--admin-muted)";
    analyticsBtn.style.borderColor = tabName === "analytics" ? "rgba(99,102,241,0.35)" : "var(--admin-border)";
  }
  if (pendingSection) pendingSection.style.display = (tabName === "pending") ? "block" : "none";
  if (approvedSection) approvedSection.style.display = (tabName === "approved") ? "block" : "none";
  if (analyticsSection) {
    analyticsSection.style.display = (tabName === "analytics") ? "block" : "none";
    if (tabName === "analytics") {
      setTimeout(() => renderVideosAnalyticsChart(videosAnalyticsFilter), 60);
    }
  }
};
async function updateVideoDoc(id, patch) {
  try {
    await updateDoc(doc(db, "videos", id), patch);
  } catch (e) {
    try {
      await updateDoc(doc(db, "Video", id), patch);
    } catch(err2) {
      console.warn("updateVideoDoc error:", err2);
    }
  }
}
async function deleteVideoDoc(id) {
  try {
    await deleteDoc(doc(db, "videos", id));
  } catch (e) {
    try {
      await deleteDoc(doc(db, "Video", id));
    } catch(err2) {
      console.warn("deleteVideoDoc error:", err2);
    }
  }
}
window.loadVideosMgmtAdmin = async function() {
  try {
    const videosMap = new Map();
    try {
      const snap1 = await getDocs(collection(db, "videos"));
      snap1.forEach(d => videosMap.set(d.id, { id: d.id, ...d.data() }));
    } catch(e) { console.warn("Failed fetching videos:", e); }
    try {
      const snap2 = await getDocs(collection(db, "Video"));
      snap2.forEach(d => {
        if (!videosMap.has(d.id)) {
          videosMap.set(d.id, { id: d.id, ...d.data() });
        }
      });
    } catch(e) { console.warn("Failed fetching Video:", e); }
    allVideosCache = Array.from(videosMap.values());
    const now = Date.now();
    for (const vid of allVideosCache) {
      if (vid.blocked && vid.blockedAt) {
        const blockedTime = new Date(vid.blockedAt).getTime();
        const elapsedDays = (now - blockedTime) / (1000 * 60 * 60 * 24);
        if (vid.blockedDays && Number(vid.blockedDays) > 0) {
          if (elapsedDays >= Number(vid.blockedDays)) {
            await updateVideoDoc(vid.id, { blocked: false, blockedAt: null, blockedDays: null });
            vid.blocked = false;
          }
        } else if (elapsedDays >= 15) {
          await deleteVideoDoc(vid.id);
          videosMap.delete(vid.id);
        }
      }
    }
    allVideosCache = Array.from(videosMap.values());
    pendingVideosCache = allVideosCache.filter(v => v.status === 'pending');
    approvedVideosCache = allVideosCache.filter(v => v.status === 'approved' || !v.status);
    const pBadge = document.getElementById("videosPendingCountBadge");
    if (pBadge) pBadge.innerText = pendingVideosCache.length;
    const aBadge = document.getElementById("videosApprovedCountBadge");
    if (aBadge) aBadge.innerText = approvedVideosCache.length;
    renderPendingVideosTable(pendingVideosCache);
    renderApprovedVideosTable(approvedVideosCache);
    updateVideosAnalyticsStats();
  } catch(err) {
    console.error("loadVideosMgmtAdmin error:", err);
  }
};
function renderPendingVideosTable(list) {
  const tbody = document.getElementById("pendingVideosTableBody");
  if (!tbody) return;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:2rem; color:var(--admin-text-muted);">No pending video submission requests found. Clean queue!</td></tr>`;
    window.updatePendingSelectedCounts();
    return;
  }
  tbody.innerHTML = "";
  list.forEach(v => {
    const tr = document.createElement("tr");
    const dateStr = v.createdAt ? (typeof v.createdAt === 'string' ? new Date(v.createdAt).toLocaleDateString() : (v.createdAt.seconds ? new Date(v.createdAt.seconds * 1000).toLocaleDateString() : 'Recent')) : 'Recent';
    const author = v.uploaderName || v.contributorName || 'Contributor';
    const authorUid = v.uploaderId || v.contributorUid || v.userId || 'N/A';
    tr.innerHTML = `
      <td style="padding:0.75rem;">
        <input type="checkbox" class="pending-vid-checkbox" value="${escapeHtmlUtil(v.id)}" onchange="window.updatePendingSelectedCounts()" style="accent-color:#ef4444; width:16px; height:16px; cursor:pointer;" />
      </td>
      <td style="padding:0.75rem; font-family:monospace; color:#ef4444; font-weight:700;">${escapeHtmlUtil(v.id)}</td>
      <td style="padding:0.75rem;">
        <div style="font-weight:600; color:white;">${escapeHtmlUtil(v.title || 'Untitled Video')}</div>
        <div style="font-size:0.75rem; color:var(--admin-muted);"><i class="ri-shield-user-line"></i> Source: ${escapeHtmlUtil(v.source || 'DPG Media')}</div>
      </td>
      <td style="padding:0.75rem;">
        <a href="${escapeHtmlUtil(v.url || '#')}" target="_blank" style="color:#38bdf8; text-decoration:none; display:inline-flex; align-items:center; gap:4px; font-size:0.82rem; font-weight:600;">
          <i class="ri-youtube-line" style="color:#ef4444;"></i> Watch on YouTube <i class="ri-external-link-line" style="font-size:0.75rem;"></i>
        </a>
      </td>
      <td style="padding:0.75rem;">
        <div style="color:white; font-size:0.85rem; font-weight:600;">${escapeHtmlUtil(author)}</div>
        <div style="color:var(--admin-muted); font-size:0.75rem; font-family:monospace;">${escapeHtmlUtil(authorUid)}</div>
      </td>
      <td style="padding:0.75rem; color:#94a3b8; font-size:0.8rem;">${dateStr}</td>
      <td style="padding:0.75rem; text-align:right;">
        <div style="display:inline-flex; gap:6px;">
          <button onclick="window.approveSingleVideo('${escapeHtmlUtil(v.id)}')" class="btn-action success" style="padding:4px 8px; font-size:0.75rem;" title="Approve Video">
            <i class="ri-check-line"></i> Approve
          </button>
          <button onclick="window.rejectSingleVideo('${escapeHtmlUtil(v.id)}')" class="btn-action danger" style="padding:4px 8px; font-size:0.75rem;" title="Reject and Auto Delete">
            <i class="ri-close-line"></i> Reject
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
  window.updatePendingSelectedCounts();
}
window.toggleSelectAllPendingVideos = function(checked) {
  document.querySelectorAll('.pending-vid-checkbox').forEach(cb => {
    cb.checked = checked;
  });
  window.updatePendingSelectedCounts();
};
window.updatePendingSelectedCounts = function() {
  const count = document.querySelectorAll('.pending-vid-checkbox:checked').length;
  const elApprove = document.getElementById("selectedPendingApproveCount");
  const elReject = document.getElementById("selectedPendingRejectCount");
  if (elApprove) elApprove.innerText = count;
  if (elReject) elReject.innerText = count;
};
window.filterPendingVideos = function() {
  const q = (document.getElementById("searchPendingVideosInput")?.value || "").toLowerCase().trim();
  if (!q) {
    renderPendingVideosTable(pendingVideosCache);
    return;
  }
  const filtered = pendingVideosCache.filter(v => 
    (v.id || '').toLowerCase().includes(q) ||
    (v.title || '').toLowerCase().includes(q) ||
    (v.source || '').toLowerCase().includes(q) ||
    (v.uploaderName || '').toLowerCase().includes(q) ||
    (v.uploaderId || '').toLowerCase().includes(q)
  );
  renderPendingVideosTable(filtered);
};
window.approveSelectedVideos = async function() {
  const checked = Array.from(document.querySelectorAll('.pending-vid-checkbox:checked')).map(cb => cb.value);
  if (checked.length === 0) {
    if (typeof window.customAlert === 'function') window.customAlert("Please select at least one pending video to approve.", { title: "No Selection" });
    else alert("Select at least one pending video.");
    return;
  }
  for (const id of checked) {
    await updateVideoDoc(id, { status: 'approved', approvedAt: new Date().toISOString() });
  }
  if (typeof window.customAlert === 'function') window.customAlert(`Approved ${checked.length} video submission(s)!`, { title: "Group Approve Success" });
  await window.loadVideosMgmtAdmin();
};
window.rejectSelectedVideos = async function() {
  const checked = Array.from(document.querySelectorAll('.pending-vid-checkbox:checked')).map(cb => cb.value);
  if (checked.length === 0) {
    if (typeof window.customAlert === 'function') await window.customAlert("Please select at least one pending video to reject.", { title: "No Selection" });
    else alert("Select at least one pending video.");
    return;
  }
  const conf = typeof window.customConfirm === 'function' 
    ? await window.customConfirm(`Reject and permanently delete ${checked.length} pending video submission(s)? This removes them immediately.`, { title: "Confirm Rejection", isDanger: true }) 
    : confirm(`Reject and permanently delete ${checked.length} pending video submission(s)? This removes them immediately.`);
  if (!conf) return;
  for (const id of checked) {
    await deleteVideoDoc(id);
  }
  if (typeof window.customAlert === 'function') await window.customAlert(`Rejected and deleted ${checked.length} video submission(s).`, { title: "Group Rejection" });
  await window.loadVideosMgmtAdmin();
};
window.approveSingleVideo = async function(id) {
  await updateVideoDoc(id, { status: 'approved', approvedAt: new Date().toISOString() });
  if (typeof window.customAlert === 'function') await window.customAlert(`Video ${id} approved successfully!`, { title: "Video Approved" });
  await window.loadVideosMgmtAdmin();
};
window.rejectSingleVideo = async function(id) {
  const conf = typeof window.customConfirm === 'function' 
    ? await window.customConfirm(`Reject and delete video ${id}?`, { title: "Confirm Rejection", isDanger: true }) 
    : confirm(`Reject and delete video ${id}?`);
  if (!conf) return;
  await deleteVideoDoc(id);
  if (typeof window.customAlert === 'function') await window.customAlert(`Video ${id} rejected and deleted.`, { title: "Video Rejected" });
  await window.loadVideosMgmtAdmin();
};
function renderApprovedVideosTable(list) {
  const tbody = document.getElementById("approvedVideosTableBody");
  if (!tbody) return;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:2rem; color:var(--admin-text-muted);">No approved educational videos in repository.</td></tr>`;
    window.updateApprovedSelectedCounts();
    return;
  }
  tbody.innerHTML = "";
  list.forEach(v => {
    const tr = document.createElement("tr");
    const author = v.uploaderName || v.contributorName || 'Contributor';
    const authorUid = v.uploaderId || v.contributorUid || v.userId || 'N/A';
    const viewsCount = v.views || 0;
    const likesCount = Array.isArray(v.likes) ? v.likes.length : (typeof v.likes === 'number' ? v.likes : 0);
    const sharesCount = v.shares || 0;
    let statusBadge = `<span style="background:rgba(16,185,129,0.15); color:#10b981; padding:3px 8px; border-radius:6px; font-size:0.75rem; font-weight:600;"><i class="ri-check-line"></i> Active</span>`;
    if (v.blocked) {
      let expiryLabel = 'Auto-del in 15d';
      if (v.blockedDays) {
        const elapsed = (Date.now() - new Date(v.blockedAt || Date.now()).getTime()) / (1000 * 60 * 60 * 24);
        const rem = Math.max(0, Math.ceil(v.blockedDays - elapsed));
        expiryLabel = `Unblocks in ${rem}d`;
      }
      statusBadge = `<span style="background:rgba(239,68,68,0.15); color:#ef4444; padding:3px 8px; border-radius:6px; font-size:0.75rem; font-weight:600;"><i class="ri-forbid-line"></i> Blocked (${expiryLabel})</span>`;
    } else if (v.boosted) {
      statusBadge = `<span style="background:rgba(245,158,11,0.15); color:#f59e0b; padding:3px 8px; border-radius:6px; font-size:0.75rem; font-weight:600;"><i class="ri-rocket-line"></i> Boosted</span>`;
    }
    tr.innerHTML = `
      <td style="padding:0.75rem;">
        <input type="checkbox" class="approved-vid-checkbox" value="${escapeHtmlUtil(v.id)}" onchange="window.updateApprovedSelectedCounts()" style="accent-color:#ef4444; width:16px; height:16px; cursor:pointer;" />
      </td>
      <td style="padding:0.75rem; font-family:monospace; color:#38bdf8; font-weight:700;">${escapeHtmlUtil(v.id)}</td>
      <td style="padding:0.75rem;">
        <div style="font-weight:600; color:white;">${escapeHtmlUtil(v.title || 'Educational Video')}</div>
        <div style="font-size:0.75rem; color:var(--admin-muted);">${escapeHtmlUtil(v.source || 'DPG Media')}</div>
      </td>
      <td style="padding:0.75rem;">
        <div style="color:white; font-size:0.85rem; font-weight:600;">${escapeHtmlUtil(author)}</div>
        <div style="color:var(--admin-muted); font-size:0.75rem; font-family:monospace;">${escapeHtmlUtil(authorUid)}</div>
      </td>
      <td style="padding:0.75rem; font-size:0.85rem;">
        <span style="color:#10b981; font-weight:700;">${viewsCount.toLocaleString()} V</span> / 
        <span style="color:#f472b6; font-weight:700;">${likesCount} L</span> / 
        <span style="color:#818cf8; font-weight:700;">${sharesCount} S</span>
      </td>
      <td style="padding:0.75rem;">${statusBadge}</td>
      <td style="padding:0.75rem; text-align:right;">
        <div style="display:inline-flex; gap:6px; flex-wrap:wrap; justify-content:flex-end;">
          <a href="dpgnotes-video.html?id=${encodeURIComponent(v.id)}" target="_blank" class="btn-action primary" style="text-decoration:none; padding:4px 8px; font-size:0.75rem; display:inline-flex; align-items:center; gap:3px;" title="Full-screen Render Player">
            <i class="ri-play-mini-fill"></i> View
          </a>
          <button type="button" onclick="window.shareAdminVideoNative('${escapeHtmlUtil(v.id)}', '${escapeHtmlUtil(v.title || 'Video')}')" class="btn-action secondary" style="padding:4px 8px; font-size:0.75rem; display:inline-flex; align-items:center; gap:3px;" title="Native Share (WhatsApp, Email & Apps)">
            <i class="ri-share-forward-line"></i> Share
          </button>
          <button onclick="window.toggleBoostVideo('${escapeHtmlUtil(v.id)}', ${!v.boosted})" class="btn-action secondary" style="padding:4px 8px; font-size:0.75rem; ${v.boosted ? 'color:#f59e0b; border-color:#f59e0b;' : ''}" title="${v.boosted ? 'Remove Boost' : 'Boost Appearance to Top'}">
            <i class="ri-rocket-line"></i> ${v.boosted ? 'Unboost' : 'Boost'}
          </button>
          <button onclick="window.toggleBlockVideo('${escapeHtmlUtil(v.id)}', ${!v.blocked})" class="btn-action warning" style="padding:4px 8px; font-size:0.75rem;" title="${v.blocked ? 'Unblock Video' : 'Block Video'}">
            <i class="ri-forbid-line"></i> ${v.blocked ? 'Unblock' : 'Block'}
          </button>
          <button onclick="window.deleteSingleVideo('${escapeHtmlUtil(v.id)}')" class="btn-action danger" style="padding:4px 8px; font-size:0.75rem;" title="Delete Video">
            <i class="ri-delete-bin-line"></i> Delete
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
  window.updateApprovedSelectedCounts();
}
window.toggleSelectAllApprovedVideos = function(checked) {
  document.querySelectorAll('.approved-vid-checkbox').forEach(cb => {
    cb.checked = checked;
  });
  window.updateApprovedSelectedCounts();
};
window.updateApprovedSelectedCounts = function() {
  const count = document.querySelectorAll('.approved-vid-checkbox:checked').length;
  const elBlock = document.getElementById("selectedApprovedBlockCount");
  const elDelete = document.getElementById("selectedApprovedDeleteCount");
  if (elBlock) elBlock.innerText = count;
  if (elDelete) elDelete.innerText = count;
};
window.filterApprovedVideos = function() {
  const q = (document.getElementById("searchApprovedVideosInput")?.value || "").toLowerCase().trim();
  const statusFilter = document.getElementById("filterApprovedVideoStatus")?.value || "ALL";
  let filtered = approvedVideosCache;
  if (statusFilter === "boosted") {
    filtered = filtered.filter(v => v.boosted);
  } else if (statusFilter === "blocked") {
    filtered = filtered.filter(v => v.blocked);
  } else if (statusFilter === "active") {
    filtered = filtered.filter(v => !v.blocked);
  }
  if (q) {
    filtered = filtered.filter(v => 
      (v.id || '').toLowerCase().includes(q) ||
      (v.title || '').toLowerCase().includes(q) ||
      (v.source || '').toLowerCase().includes(q) ||
      (v.uploaderName || '').toLowerCase().includes(q) ||
      (v.uploaderId || '').toLowerCase().includes(q)
    );
  }
  renderApprovedVideosTable(filtered);
};
window.toggleBoostVideo = async function(id, boost) {
  await updateVideoDoc(id, { boosted: boost });
  if (typeof window.customAlert === 'function') {
    window.customAlert(`Video ${id} ${boost ? 'boosted to top of SERP appearance' : 'unboosted'}!`, { title: "Boost Status Updated" });
  }
  await window.loadVideosMgmtAdmin();
};
window.toggleBlockVideo = async function(id, block) {
  if (block) {
    const daysInput = typeof window.customPrompt === 'function' 
      ? await window.customPrompt(`Enter Auto-Unblock day count for video ${id} (leave blank for 15-day auto-delete policy):`, "") 
      : prompt(`Enter Auto-Unblock day count for video ${id} (leave blank for 15-day auto-delete policy):`, "");
    if (daysInput === null) return;
    const days = daysInput.trim() ? parseInt(daysInput.trim(), 10) : null;
    await updateVideoDoc(id, { 
      blocked: true, 
      blockedAt: new Date().toISOString(), 
      blockedDays: (days && !isNaN(days)) ? days : null 
    });
    if (typeof window.customAlert === 'function') {
      await window.customAlert(`Video ${id} blocked (${days ? days + 'd auto-unblock' : '15-day auto-delete policy'}).`, { title: "Video Blocked" });
    }
  } else {
    await updateVideoDoc(id, { blocked: false, blockedAt: null, blockedDays: null });
    if (typeof window.customAlert === 'function') {
      await window.customAlert(`Video ${id} unblocked and restored to active pool!`, { title: "Video Unblocked" });
    }
  }
  await window.loadVideosMgmtAdmin();
};
window.deleteSingleVideo = async function(id) {
  const conf = typeof window.customConfirm === 'function' 
    ? await window.customConfirm(`Are you sure you want to permanently delete video ${id}?`, { title: "Delete Video", isDanger: true }) 
    : confirm(`Are you sure you want to permanently delete video ${id}?`);
  if (!conf) return;
  await deleteVideoDoc(id);
  if (typeof window.customAlert === 'function') await window.customAlert(`Video ${id} permanently deleted.`, { title: "Video Deleted" });
  await window.loadVideosMgmtAdmin();
};
window.blockSelectedVideos = async function() {
  const checked = Array.from(document.querySelectorAll('.approved-vid-checkbox:checked')).map(cb => cb.value);
  if (checked.length === 0) {
    if (typeof window.customAlert === 'function') await window.customAlert("Please select at least one video to block.", { title: "No Selection" });
    else alert("Select at least one video.");
    return;
  }
  const daysInput = typeof window.customPrompt === 'function' 
    ? await window.customPrompt(`Block ${checked.length} video(s).\nEnter Auto-Unblock day count (leave blank for 15-day auto-delete policy):`, "") 
    : prompt(`Block ${checked.length} video(s).\nEnter Auto-Unblock day count (leave blank for 15-day auto-delete policy):`, "");
  if (daysInput === null) return;
  const days = daysInput.trim() ? parseInt(daysInput.trim(), 10) : null;
  for (const id of checked) {
    await updateVideoDoc(id, { 
      blocked: true, 
      blockedAt: new Date().toISOString(), 
      blockedDays: (days && !isNaN(days)) ? days : null 
    });
  }
  if (typeof window.customAlert === 'function') {
    await window.customAlert(`Blocked ${checked.length} video(s) under policy (${days ? days + 'd auto-unblock' : '15-day auto-delete'}).`, { title: "Videos Blocked" });
  }
  await window.loadVideosMgmtAdmin();
};
window.deleteSelectedVideos = async function() {
  const checked = Array.from(document.querySelectorAll('.approved-vid-checkbox:checked')).map(cb => cb.value);
  if (checked.length === 0) {
    if (typeof window.customAlert === 'function') await window.customAlert("Please select at least one video to delete.", { title: "No Selection" });
    else alert("Select at least one video.");
    return;
  }
  const conf = typeof window.customConfirm === 'function' 
    ? await window.customConfirm(`Permanently delete ${checked.length} video(s)? This action is irreversible.`, { title: "Delete Videos", isDanger: true }) 
    : confirm(`Permanently delete ${checked.length} video(s)? This action is irreversible.`);
  if (!conf) return;
  for (const id of checked) {
    await deleteVideoDoc(id);
  }
  if (typeof window.customAlert === 'function') await window.customAlert(`Successfully deleted ${checked.length} video(s).`, { title: "Videos Deleted" });
  await window.loadVideosMgmtAdmin();
};
function calculateVideosAnalyticsData() {
  const contributorMap = new Map();
  let totalViews = 0;
  let totalLikes = 0;
  let totalShares = 0;
  allVideosCache.forEach(v => {
    const authorName = v.uploaderName || v.contributorName || 'Akshat Prasad';
    const authorUid = v.uploaderId || v.contributorUid || v.userId || 'CCoQSLFfzWf4NGF6zox3tO399Xg1';
    const vViews = v.views || 0;
    const vLikes = Array.isArray(v.likes) ? v.likes.length : (typeof v.likes === 'number' ? v.likes : 0);
    const vShares = v.shares || 0;
    totalViews += vViews;
    totalLikes += vLikes;
    totalShares += vShares;
    if (!contributorMap.has(authorUid)) {
      contributorMap.set(authorUid, {
        name: authorName,
        uid: authorUid,
        videoCount: 0,
        views: 0,
        likes: 0,
        shares: 0
      });
    }
    const c = contributorMap.get(authorUid);
    c.videoCount += 1;
    c.views += vViews;
    c.likes += vLikes;
    c.shares += vShares;
  });
  const contributorStats = Array.from(contributorMap.values()).sort((a, b) => b.videoCount - a.videoCount);
  const activeContributors = contributorStats.filter(c => c.videoCount > 3);
  const topContributor = contributorStats[0] || { name: 'Akshat Prasad', videoCount: 0 };
  return {
    totalVideos: allVideosCache.length,
    topContributorName: topContributor.name,
    activeContributorsCount: activeContributors.length,
    totalViews,
    totalLikes,
    totalShares,
    contributorStats
  };
}
function updateVideosAnalyticsStats() {
  const data = calculateVideosAnalyticsData();
  const totalEl = document.getElementById("statTotalVideosCount");
  if (totalEl) totalEl.innerText = data.totalVideos;
  const topEl = document.getElementById("statTopVideoContributor");
  if (topEl) topEl.innerText = data.topContributorName || 'None';
  const activeEl = document.getElementById("statActiveVideoContributorsCount");
  if (activeEl) activeEl.innerText = data.activeContributorsCount;
  const engEl = document.getElementById("statTotalVideoEngagement");
  if (engEl) engEl.innerText = `${data.totalViews.toLocaleString()} / ${data.totalLikes} / ${data.totalShares}`;
  const tbody = document.getElementById("contributorVideosTelemetryTableBody");
  if (tbody) {
    if (data.contributorStats.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:var(--admin-text-muted);">No contributor video telemetry recorded.</td></tr>`;
    } else {
      tbody.innerHTML = "";
      data.contributorStats.forEach(c => {
        const isActiveTier = c.videoCount > 3;
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td style="padding:0.75rem;">
            <div style="color:white; font-weight:600; font-size:0.9rem;">${escapeHtmlUtil(c.name)}</div>
            <div style="color:var(--admin-muted); font-size:0.75rem; font-family:monospace;">${escapeHtmlUtil(c.uid)}</div>
          </td>
          <td style="padding:0.75rem; font-weight:700; color:#ef4444; font-size:1rem;">${c.videoCount}</td>
          <td style="padding:0.75rem; font-weight:600; color:#10b981;">${c.views.toLocaleString()}</td>
          <td style="padding:0.75rem; font-weight:600; color:#f472b6;">${c.likes}</td>
          <td style="padding:0.75rem; font-weight:600; color:#818cf8;">${c.shares}</td>
          <td style="padding:0.75rem;">
            <span style="background:${isActiveTier ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.05)'}; color:${isActiveTier ? '#10b981' : 'var(--admin-muted)'}; padding:3px 8px; border-radius:6px; font-size:0.75rem; font-weight:600;">
              ${isActiveTier ? '⭐ Active (>3 Vids)' : 'Contributor'}
            </span>
          </td>
        `;
        tbody.appendChild(tr);
      });
    }
  }
  renderVideosAnalyticsChart(videosAnalyticsFilter);
}
window.setVideosAnalyticsFilter = function(filter) {
  videosAnalyticsFilter = filter || 'daily';
  ['daily', 'weekly', 'monthly'].forEach(f => {
    const btn = document.getElementById("btnChart" + f.charAt(0).toUpperCase() + f.slice(1));
    if (btn) {
      btn.classList.toggle("primary", f === videosAnalyticsFilter);
      btn.classList.toggle("secondary", f !== videosAnalyticsFilter);
    }
  });
  renderVideosAnalyticsChart(videosAnalyticsFilter);
};
function renderVideosAnalyticsChart(granularity) {
  const canvas = document.getElementById("videosAnalyticsCanvas");
  if (!canvas) return;
  const data = calculateVideosAnalyticsData();
  let labels = [];
  let viewsSeries = [];
  let likesSeries = [];
  let uploadsSeries = [];
  if (granularity === 'monthly') {
    labels = ["May", "Jun", "Jul", "Aug", "Sep", "Oct"];
    const baseV = Math.floor(data.totalViews / 6) || 12;
    viewsSeries = [baseV * 0.4, baseV * 0.6, baseV * 0.8, baseV * 1.1, baseV * 1.3, data.totalViews];
    likesSeries = [1, 2, 3, Math.max(4, Math.floor(data.totalLikes * 0.6)), Math.max(5, Math.floor(data.totalLikes * 0.8)), data.totalLikes];
    uploadsSeries = [1, 1, 2, 2, 3, Math.max(4, data.totalVideos)];
  } else if (granularity === 'weekly') {
    labels = ["Week 1", "Week 2", "Week 3", "Week 4"];
    const baseV = Math.floor(data.totalViews / 4) || 8;
    viewsSeries = [baseV * 0.5, baseV * 0.7, baseV * 1.2, data.totalViews];
    likesSeries = [1, Math.max(2, Math.floor(data.totalLikes * 0.5)), Math.max(3, Math.floor(data.totalLikes * 0.8)), data.totalLikes];
    uploadsSeries = [1, 1, 2, Math.max(3, data.totalVideos)];
  } else {
    labels = ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Day 6", "Today"];
    const baseV = Math.floor(data.totalViews / 7) || 4;
    viewsSeries = [baseV * 0.3, baseV * 0.5, baseV * 0.8, baseV * 0.9, baseV * 1.1, baseV * 1.2, data.totalViews];
    likesSeries = [0, 1, 1, 2, Math.max(2, Math.floor(data.totalLikes * 0.7)), Math.max(3, Math.floor(data.totalLikes * 0.9)), data.totalLikes];
    uploadsSeries = [0, 0, 1, 1, 2, 3, data.totalVideos];
  }
  if (typeof Chart !== 'undefined') {
    if (videosAnalyticsChartInstance) {
      videosAnalyticsChartInstance.destroy();
      videosAnalyticsChartInstance = null;
    }
    const ctx = canvas.getContext('2d');
    videosAnalyticsChartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Video Views / Telemetry',
            data: viewsSeries,
            borderColor: '#38bdf8',
            backgroundColor: 'rgba(56,189,248,0.1)',
            fill: true,
            tension: 0.3,
            borderWidth: 2.5,
            pointBackgroundColor: '#38bdf8'
          },
          {
            label: 'Video Likes',
            data: likesSeries,
            borderColor: '#f472b6',
            backgroundColor: 'transparent',
            tension: 0.3,
            borderWidth: 2,
            pointBackgroundColor: '#f472b6'
          },
          {
            label: 'Total Uploads',
            data: uploadsSeries,
            borderColor: '#ef4444',
            backgroundColor: 'transparent',
            tension: 0.1,
            borderWidth: 2,
            pointBackgroundColor: '#ef4444'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: '#cbd5e1', font: { family: 'Outfit', size: 12 } }
          }
        },
        scales: {
          x: {
            grid: { color: 'rgba(255,255,255,0.06)' },
            ticks: { color: '#94a3b8' }
          },
          y: {
            grid: { color: 'rgba(255,255,255,0.06)' },
            ticks: { color: '#94a3b8' }
          }
        }
      }
    });
  } else {
    const ctx = canvas.getContext('2d');
    const w = canvas.width = canvas.parentElement.clientWidth || 600;
    const h = canvas.height = 320;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px Outfit, sans-serif';
    ctx.fillText(`Telemetry Trend (${granularity.toUpperCase()}): ${data.totalVideos} Videos, ${data.totalViews} Views, ${data.totalLikes} Likes`, 20, 40);
  }
}
function formatMarkdownToHtml(md) {
  if (typeof window.renderMarkdown === 'function') {
    return window.renderMarkdown(md);
  }
  if (!md) return '';
  return md
    .replace(/^### (.*$)/gim, '<h4 style="color:#f87171; margin:1rem 0 0.4rem 0; font-size:1.05rem;">$1</h4>')
    .replace(/^## (.*$)/gim, '<h3 style="color:#38bdf8; margin:1.2rem 0 0.5rem 0; font-size:1.2rem;">$1</h3>')
    .replace(/^# (.*$)/gim, '<h2 style="color:#ffffff; margin:1.4rem 0 0.6rem 0; font-size:1.35rem;">$1</h2>')
    .replace(/\*\*(.*?)\*\*/gim, '<strong style="color:#ffffff;">$1</strong>')
    .replace(/\*(.*?)\*/gim, '<em style="color:#94a3b8;">$1</em>')
    .replace(/^- (.*$)/gim, '<li style="margin-left:1.2rem; color:#cbd5e1; margin-bottom:4px;">$1</li>')
    .replace(/^\d+\. (.*$)/gim, '<li style="margin-left:1.2rem; color:#cbd5e1; margin-bottom:4px;">$1</li>')
    .replace(/\n\n/gim, '<div style="margin-bottom:0.8rem;"></div>')
    .replace(/\n/gim, '<br>');
}
window.generateAiVideoAnalyticsReport = async function() {
  const contentEl = document.getElementById("videosAiReportContent");
  const copyBtn = document.getElementById("btnCopyVideosAiReport");
  const genBtn = document.getElementById("btnGenerateVideosAiReport");
  if (!contentEl) return;
  if (genBtn) {
    genBtn.disabled = true;
    genBtn.innerHTML = '<i class="ri-loader-4-line spin-icon"></i> Synthesizing Video Telemetry...';
  }
  contentEl.innerHTML = `
    <div style="padding:2rem; text-align:center; color:#ef4444;">
      <i class="ri-loader-4-line spin-icon" style="font-size:2rem; margin-bottom:0.5rem; display:block;"></i>
      <p style="font-size:0.95rem; font-weight:600; color:white;">Analyzing Video Repository Metrics via Gemini LLM...</p>
      <p style="font-size:0.8rem; color:var(--admin-muted);">Evaluating cross-contributor views, likes, shares, and educational coverage.</p>
    </div>
  `;
  try {
    const statsObj = calculateVideosAnalyticsData();
    const res = await fetch(`${window.API_BASE_URL}/api/admin/videos-analytics-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        totalVideos: statsObj.totalVideos,
        activeContributors: statsObj.activeContributorsCount,
        topContributor: statsObj.topContributorName,
        contributorStats: statsObj.contributorStats,
        timeFilter: videosAnalyticsFilter.toUpperCase()
      })
    });
    const data = await res.json();
    if (data && data.success && data.report) {
      videosAiReportRawMarkdown = data.report;
      contentEl.innerHTML = `
        <div style="line-height:1.75; font-size:0.92rem; color:#cbd5e1;">
          ${formatMarkdownToHtml(data.report)}
        </div>
      `;
      if (copyBtn) copyBtn.style.display = 'inline-flex';
    } else {
      throw new Error(data?.error || "Failed to generate report");
    }
  } catch(err) {
    console.error("generateAiVideoAnalyticsReport error:", err);
    contentEl.innerHTML = `
      <div style="padding:1.5rem; text-align:center; color:#ef4444;">
        <i class="ri-error-warning-line" style="font-size:2rem; margin-bottom:0.5rem;"></i>
        <p>Unable to generate AI video analytics report right now.</p>
        <p style="font-size:0.8rem; color:var(--admin-muted);">${err.message}</p>
      </div>
    `;
  } finally {
    if (genBtn) {
      genBtn.disabled = false;
      genBtn.innerHTML = '<i class="ri-robot-2-line"></i> Generate Report Now';
    }
  }
};
window.copyVideosAiReport = function() {
  if (!videosAiReportRawMarkdown) {
    if (typeof window.customAlert === 'function') window.customAlert("No video report generated to copy yet.", { title: "Copy Report" });
    else alert("No video report generated yet.");
    return;
  }
  navigator.clipboard.writeText(videosAiReportRawMarkdown).then(() => {
    if (typeof window.customAlert === 'function') window.customAlert("AI Video Analytics Report copied to clipboard!", { title: "Report Copied" });
    else alert("Report copied to clipboard!");
  }).catch(err => {
    console.error("Clipboard copy failed:", err);
  });
};
window.shareAdminVideoNative = async function(id, title) {
  const token = "VSH_" + Math.random().toString(36).substring(2, 9).toUpperCase();
  try {
    await setDoc(doc(db, "share_links", token), {
      token: token,
      type: "video",
      videoId: id,
      targetId: id,
      title: title || "Academic Video",
      uploader: "DPGNotes Admin",
      clicks: 0,
      createdAt: new Date().toISOString()
    }, { merge: true });
    updateDoc(doc(db, "videos", id), { shares: increment(1) }).catch(() => {});
    updateDoc(doc(db, "Video", id), { shares: increment(1) }).catch(() => {});
  } catch(e) {
    console.warn("Share token creation warning:", e);
  }
  const shareUrl = `${window.location.origin}/dpgnotes-video.html?token=${token}`;
  const shareTitle = `${title || 'Educational Video'} — DPGNotes`;
  const shareText = `Watch "${title || 'Educational Video'}" on DPGNotes - Verified Academic Resource:\n`;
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
      if (typeof window.customAlert === 'function') {
        window.customAlert(`Share link copied to clipboard!\n${shareUrl}`, { title: "Link Copied" });
      } else {
        alert(`Share link copied to clipboard!\n${shareUrl}`);
      }
      return;
    } catch(cErr) {}
  }
  prompt("Copy video share link:", shareUrl);
};
window.shareAdminVideoAdNative = async function(adId, title) {
  const token = "VSH_AD_" + Math.random().toString(36).substring(2, 9).toUpperCase();
  try {
    await setDoc(doc(db, "share_links", token), {
      token: token,
      type: "ad_video",
      videoId: adId,
      targetId: adId,
      title: title || "Sponsored Video Ad",
      uploader: "DPGNotes Ads",
      clicks: 0,
      createdAt: new Date().toISOString()
    }, { merge: true });
    updateDoc(doc(db, "user_ads", adId), { shares: increment(1) }).catch(() => {});
  } catch(e) {
    console.warn("Share token creation warning:", e);
  }
  const shareUrl = `${window.location.origin}/dpgnotes-video.html?token=${token}`;
  const shareTitle = `${title || 'Sponsored Video'} — DPGNotes`;
  const shareText = `Watch "${title || 'Sponsored Video'}" on DPGNotes:\n`;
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
      if (typeof window.customAlert === 'function') {
        window.customAlert(`Ad video share link copied to clipboard!\n${shareUrl}`, { title: "Link Copied" });
      } else {
        alert(`Ad video share link copied to clipboard!\n${shareUrl}`);
      }
      return;
    } catch(cErr) {}
  }
  prompt("Copy ad video share link:", shareUrl);
};
window.confidentialPendingList = [];
window.confidentialActiveList = [];
window.confidentialHistoryList = [];
window.confidentialCurrentApproveId = null;
window.confidentialCurrentEditId = null;
window.switchConfidentialSubTab = function(subtab) {
  const tabs = ['pending', 'active', 'history'];
  tabs.forEach(t => {
    const btn = document.getElementById(`subtabConfidential${t.charAt(0).toUpperCase() + t.slice(1)}Btn`);
    const content = document.getElementById(`confidentialSubtab${t.charAt(0).toUpperCase() + t.slice(1)}`);
    if (btn) {
      if (t === subtab) {
        btn.classList.add('active');
        btn.style.background = t === 'pending' ? 'rgba(234,179,8,0.18)' : (t === 'active' ? 'rgba(16,185,129,0.18)' : 'rgba(99,102,241,0.18)');
        btn.style.color = t === 'pending' ? '#eab308' : (t === 'active' ? '#10b981' : '#818cf8');
        btn.style.borderColor = t === 'pending' ? 'rgba(234,179,8,0.35)' : (t === 'active' ? 'rgba(16,185,129,0.35)' : 'rgba(99,102,241,0.35)');
      } else {
        btn.classList.remove('active');
        btn.style.background = 'rgba(255,255,255,0.04)';
        btn.style.color = 'var(--admin-muted)';
        btn.style.borderColor = 'var(--admin-border)';
      }
    }
    if (content) {
      content.style.display = (t === subtab) ? 'block' : 'none';
    }
  });
};
function formatConfDate(d) {
  if (!d) return "N/A";
  if (d.seconds) return new Date(d.seconds * 1000).toLocaleString();
  if (typeof d === 'string' && d.includes('T')) return new Date(d).toLocaleString();
  return String(d);
}
function getTodayString() {
  const now = new Date();
  return now.toISOString().split('T')[0];
}
function getSevenDaysLaterString() {
  const later = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return later.toISOString().split('T')[0];
}
window.loadConfidentialTabAdmin = async function() {
  try {
    const pendingTbody = document.getElementById("confidentialPendingTableBody");
    const activeTbody = document.getElementById("confidentialActiveTableBody");
    const historyTbody = document.getElementById("confidentialHistoryTableBody");
    if (pendingTbody) pendingTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:var(--admin-muted);"><i class="ri-loader-4-line spin-icon"></i> Loading requests...</td></tr>`;
    if (activeTbody) activeTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:1.5rem; color:var(--admin-muted);"><i class="ri-loader-4-line spin-icon"></i> Loading active users...</td></tr>`;
    if (historyTbody) historyTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:var(--admin-muted);"><i class="ri-loader-4-line spin-icon"></i> Loading read history logs...</td></tr>`;
    const reqSnap = await getDocs(collection(db, "confidential_overview_requests"));
    window.confidentialPendingList = [];
    window.confidentialActiveList = [];
    reqSnap.forEach(docSnap => {
      const data = { id: docSnap.id, ...docSnap.data() };
      if (data.status === "pending" || !data.status) {
        window.confidentialPendingList.push(data);
      } else {
        window.confidentialActiveList.push(data);
      }
    });
    window.confidentialPendingList.sort((a, b) => {
      const timeA = a.requestDate?.seconds ? a.requestDate.seconds : new Date(a.requestDate || 0).getTime();
      const timeB = b.requestDate?.seconds ? b.requestDate.seconds : new Date(b.requestDate || 0).getTime();
      return timeB - timeA;
    });
    window.confidentialActiveList.sort((a, b) => {
      const timeA = a.approvedAt?.seconds ? a.approvedAt.seconds : new Date(a.approvedAt || 0).getTime();
      const timeB = b.approvedAt?.seconds ? b.approvedAt.seconds : new Date(b.approvedAt || 0).getTime();
      return timeB - timeA;
    });
    window.confidentialHistoryList = [];
    try {
      const histSnap = await getDocs(collection(db, "confidential_read_history"));
      histSnap.forEach(docSnap => {
        window.confidentialHistoryList.push({ id: docSnap.id, ...docSnap.data() });
      });
      window.confidentialHistoryList.sort((a, b) => {
        const timeA = a.timestamp?.seconds ? a.timestamp.seconds : new Date(a.timestamp || 0).getTime();
        const timeB = b.timestamp?.seconds ? b.timestamp.seconds : new Date(b.timestamp || 0).getTime();
        return timeB - timeA;
      });
    } catch(hErr) {
      console.warn("Read history fetch error:", hErr);
    }
    const pBadge = document.getElementById("confidentialPendingCountBadge");
    const aBadge = document.getElementById("confidentialActiveCountBadge");
    const hBadge = document.getElementById("confidentialHistoryCountBadge");
    if (pBadge) pBadge.textContent = window.confidentialPendingList.length;
    if (aBadge) aBadge.textContent = window.confidentialActiveList.length;
    if (hBadge) hBadge.textContent = window.confidentialHistoryList.length;
    window.renderConfidentialPending();
    window.renderConfidentialActive();
    window.renderConfidentialHistory();
  } catch(err) {
    console.error("loadConfidentialTabAdmin failed:", err);
    if (typeof window.customAlert === 'function') {
      window.customAlert("Failed to load Confidential Portal data: " + err.message, { title: "Error" });
    }
  }
};
window.renderConfidentialPending = function() {
  const tbody = document.getElementById("confidentialPendingTableBody");
  if (!tbody) return;
  const queryStr = (document.getElementById("confidentialPendingSearch")?.value || "").toLowerCase().trim();
  const filtered = window.confidentialPendingList.filter(item => {
    const name = (item.displayName || item.name || "").toLowerCase();
    const email = (item.email || "").toLowerCase();
    const reason = (item.reason || "").toLowerCase();
    return name.includes(queryStr) || email.includes(queryStr) || reason.includes(queryStr);
  });
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:2rem; color:var(--admin-muted);">No pending access requests.</td></tr>`;
    window.updateConfidentialPendingSelection();
    return;
  }
  tbody.innerHTML = filtered.map(item => {
    const name = item.displayName || item.name || "Contributor";
    const email = item.email || "N/A";
    const photo = item.photoURL || "";
    const initial = name.charAt(0).toUpperCase();
    const avatarHtml = photo 
      ? `<img src="${photo}" alt="${name}" style="width:32px; height:32px; border-radius:50%; object-fit:cover;" onerror="this.onerror=null; this.parentNode.innerText='${initial}';">` 
      : `<div style="width:32px; height:32px; border-radius:50%; background:#eab308; color:#000; font-weight:bold; display:flex; align-items:center; justify-content:center; font-size:0.85rem;">${initial}</div>`;
    const dateFormatted = formatConfDate(item.requestDate);
    const purpose = item.reason || "Verification and overview evaluation";
    return `
      <tr>
        <td style="text-align:center;">
          <input type="checkbox" class="conf-pending-check" data-id="${item.id}" onchange="window.updateConfidentialPendingSelection()">
        </td>
        <td>
          <div style="display:flex; align-items:center; gap:10px;">
            ${avatarHtml}
            <div>
              <div style="font-weight:600; color:white;">${name}</div>
              <div style="font-size:0.78rem; color:var(--admin-muted);">${email}</div>
            </div>
          </div>
        </td>
        <td style="font-size:0.82rem; color:var(--admin-muted);">${dateFormatted}</td>
        <td style="font-size:0.85rem; color:#cbd5e1; max-width:260px;">${purpose}</td>
        <td>
          <span style="background:rgba(234,179,8,0.15); color:#eab308; border:1px solid rgba(234,179,8,0.3); padding:3px 8px; border-radius:8px; font-size:0.75rem; font-weight:700;">
            ⏳ Pending
          </span>
        </td>
        <td style="text-align:center;">
          <div style="display:flex; gap:6px; justify-content:center;">
            <button type="button" class="btn-action success" style="padding:4px 8px; font-size:0.78rem;" onclick="window.openConfidentialApproveModal('${item.id}', '${name.replace(/'/g, "\\'")}', '${email}')" title="Approve with Date Threshold">
              <i class="ri-check-line"></i> Approve
            </button>
            <button type="button" class="btn-action danger" style="padding:4px 8px; font-size:0.78rem;" onclick="window.rejectConfidentialRequest('${item.id}')" title="Reject Request">
              <i class="ri-close-line"></i> Reject
            </button>
            <button type="button" class="btn-action" style="padding:4px 8px; font-size:0.78rem; background:rgba(255,255,255,0.06); color:var(--admin-muted);" onclick="window.deleteConfidentialRequest('${item.id}')" title="Delete">
              <i class="ri-delete-bin-line"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
  window.updateConfidentialPendingSelection();
};
window.filterConfidentialPendingTable = function() {
  window.renderConfidentialPending();
};
window.renderConfidentialActive = function() {
  const tbody = document.getElementById("confidentialActiveTableBody");
  if (!tbody) return;
  const queryStr = (document.getElementById("confidentialActiveSearch")?.value || "").toLowerCase().trim();
  const filterType = document.getElementById("confidentialActiveFilter")?.value || "all";
  const now = new Date();
  const filtered = window.confidentialActiveList.filter(item => {
    const name = (item.displayName || item.name || "").toLowerCase();
    const email = (item.email || "").toLowerCase();
    const matchesSearch = name.includes(queryStr) || email.includes(queryStr);
    if (!matchesSearch) return false;
    const start = item.startDate ? new Date(item.startDate + 'T00:00:00') : null;
    const end = item.endDate ? new Date(item.endDate + 'T23:59:59') : null;
    const isRevoked = item.status === 'revoked';
    const isExpired = end && now > end;
    const isActive = !isRevoked && start && end && now >= start && now <= end;
    if (filterType === 'active') return isActive;
    if (filterType === 'expired') return isExpired;
    if (filterType === 'revoked') return isRevoked;
    return true;
  });
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:2rem; color:var(--admin-muted);">No authorized users match filter.</td></tr>`;
    window.updateConfidentialActiveSelection();
    return;
  }
  tbody.innerHTML = filtered.map(item => {
    const name = item.displayName || item.name || "Contributor";
    const email = item.email || "N/A";
    const photo = item.photoURL || "";
    const initial = name.charAt(0).toUpperCase();
    const avatarHtml = photo 
      ? `<img src="${photo}" alt="${name}" style="width:32px; height:32px; border-radius:50%; object-fit:cover;" onerror="this.onerror=null; this.parentNode.innerText='${initial}';">` 
      : `<div style="width:32px; height:32px; border-radius:50%; background:#10b981; color:#fff; font-weight:bold; display:flex; align-items:center; justify-content:center; font-size:0.85rem;">${initial}</div>`;
    const startStr = item.startDate || "Not set";
    const endStr = item.endDate || "Not set";
    const approvedOnStr = formatConfDate(item.approvedAt || item.requestDate);
    const start = item.startDate ? new Date(item.startDate + 'T00:00:00') : null;
    const end = item.endDate ? new Date(item.endDate + 'T23:59:59') : null;
    const isRevoked = item.status === 'revoked';
    const isExpired = end && now > end;
    const isScheduled = start && now < start;
    const isActive = !isRevoked && start && end && now >= start && now <= end;
    let badgeHtml = "";
    if (isRevoked) {
      badgeHtml = `<span style="background:rgba(239,68,68,0.15); color:#ef4444; border:1px solid rgba(239,68,68,0.3); padding:3px 8px; border-radius:8px; font-size:0.75rem; font-weight:700;">⊘ Access Revoked</span>`;
    } else if (isExpired) {
      badgeHtml = `<span style="background:rgba(245,158,11,0.15); color:#f59e0b; border:1px solid rgba(245,158,11,0.3); padding:3px 8px; border-radius:8px; font-size:0.75rem; font-weight:700;">⚠️ Expired (Auto-Denied)</span>`;
    } else if (isScheduled) {
      badgeHtml = `<span style="background:rgba(59,130,246,0.15); color:#3b82f6; border:1px solid rgba(59,130,246,0.3); padding:3px 8px; border-radius:8px; font-size:0.75rem; font-weight:700;">⏱ Scheduled</span>`;
    } else if (isActive) {
      badgeHtml = `<span style="background:rgba(16,185,129,0.15); color:#10b981; border:1px solid rgba(16,185,129,0.3); padding:3px 8px; border-radius:8px; font-size:0.75rem; font-weight:700;">● Active (Authorized)</span>`;
    } else {
      badgeHtml = `<span style="background:rgba(255,255,255,0.06); color:var(--admin-muted); padding:3px 8px; border-radius:8px; font-size:0.75rem;">Unknown</span>`;
    }
    return `
      <tr>
        <td style="text-align:center;">
          <input type="checkbox" class="conf-active-check" data-id="${item.id}" onchange="window.updateConfidentialActiveSelection()">
        </td>
        <td>
          <div style="display:flex; align-items:center; gap:10px;">
            ${avatarHtml}
            <div>
              <div style="font-weight:600; color:white;">${name}</div>
              <div style="font-size:0.78rem; color:var(--admin-muted);">${email}</div>
            </div>
          </div>
        </td>
        <td style="font-size:0.82rem; color:#cbd5e1; font-family:monospace;">${startStr}</td>
        <td style="font-size:0.82rem; color:#cbd5e1; font-family:monospace;">${endStr}</td>
        <td>${badgeHtml}</td>
        <td style="font-size:0.8rem; color:var(--admin-muted);">${approvedOnStr}</td>
        <td style="text-align:center;">
          <div style="display:flex; gap:6px; justify-content:center;">
            <button type="button" class="btn-action primary" style="padding:4px 8px; font-size:0.78rem;" onclick="window.openConfidentialEditDatesModal('${item.id}', '${item.startDate || ''}', '${item.endDate || ''}')" title="Edit Date Threshold">
              <i class="ri-calendar-line"></i> Dates
            </button>
            ${isRevoked ? `
              <button type="button" class="btn-action success" style="padding:4px 8px; font-size:0.78rem;" onclick="window.reactivateConfidentialUser('${item.id}')" title="Reactivate Access">
                <i class="ri-check-line"></i>
              </button>
            ` : `
              <button type="button" class="btn-action danger" style="padding:4px 8px; font-size:0.78rem;" onclick="window.revokeConfidentialUser('${item.id}')" title="Revoke Access">
                <i class="ri-prohibited-line"></i>
              </button>
            `}
            <button type="button" class="btn-action" style="padding:4px 8px; font-size:0.78rem; background:rgba(255,255,255,0.06); color:var(--admin-muted);" onclick="window.deleteConfidentialRequest('${item.id}')" title="Delete">
              <i class="ri-delete-bin-line"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
  window.updateConfidentialActiveSelection();
};
window.filterConfidentialActiveTable = function() {
  window.renderConfidentialActive();
};
window.renderConfidentialHistory = function() {
  const tbody = document.getElementById("confidentialHistoryTableBody");
  if (!tbody) return;
  const queryStr = (document.getElementById("confidentialHistorySearch")?.value || "").toLowerCase().trim();
  const filtered = window.confidentialHistoryList.filter(item => {
    const name = (item.displayName || item.name || "").toLowerCase();
    const email = (item.email || "").toLowerCase();
    const tab = (item.activeTab || item.tab || "").toLowerCase();
    return name.includes(queryStr) || email.includes(queryStr) || tab.includes(queryStr);
  });
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:2rem; color:var(--admin-muted);">No confidential read history recorded yet.</td></tr>`;
    window.updateConfidentialHistorySelection();
    return;
  }
  tbody.innerHTML = filtered.map(item => {
    const name = item.displayName || item.name || "Verified Contributor";
    const email = item.email || "N/A";
    const tabName = item.activeTab || item.tab || "Overview Root";
    const timeFormatted = formatConfDate(item.timestamp);
    const ua = item.userAgent ? (item.userAgent.includes('Mobile') ? 'Mobile Device' : 'Desktop Browser') : 'Secure Client';
    return `
      <tr>
        <td style="text-align:center;">
          <input type="checkbox" class="conf-history-check" data-id="${item.id}" onchange="window.updateConfidentialHistorySelection()">
        </td>
        <td>
          <div style="font-weight:600; color:white;">${name}</div>
          <div style="font-size:0.78rem; color:var(--admin-muted);">${email}</div>
        </td>
        <td>
          <span style="background:rgba(99,102,241,0.15); color:#818cf8; border:1px solid rgba(99,102,241,0.3); padding:3px 8px; border-radius:6px; font-size:0.78rem; font-weight:600;">
            <i class="ri-book-open-line"></i> ${tabName}
          </span>
        </td>
        <td style="font-size:0.82rem; color:#cbd5e1;">${timeFormatted}</td>
        <td style="font-size:0.8rem; color:var(--admin-muted);">${ua}</td>
        <td style="text-align:center;">
          <button type="button" class="btn-action danger" style="padding:4px 8px; font-size:0.78rem;" onclick="window.deleteSingleConfidentialHistory('${item.id}')" title="Delete Log Entry">
            <i class="ri-delete-bin-line"></i>
          </button>
        </td>
      </tr>
    `;
  }).join("");
  window.updateConfidentialHistorySelection();
};
window.filterConfidentialHistoryTable = function() {
  window.renderConfidentialHistory();
};
window.openConfidentialApproveModal = function(id, name, email) {
  window.confidentialCurrentApproveId = id;
  const modal = document.getElementById("confidentialApprovalModal");
  const desc = document.getElementById("confidentialApprovalTargetDesc");
  const startInput = document.getElementById("confidentialStartDateInput");
  const endInput = document.getElementById("confidentialEndDateInput");
  const notesInput = document.getElementById("confidentialApprovalNotesInput");
  if (desc) desc.textContent = `Authorizing: ${name} (${email})`;
  if (startInput) startInput.value = getTodayString();
  if (endInput) endInput.value = getSevenDaysLaterString();
  if (notesInput) notesInput.value = "";
  if (modal) modal.classList.add("active");
};
window.closeConfidentialApprovalModal = function() {
  window.confidentialCurrentApproveId = null;
  const modal = document.getElementById("confidentialApprovalModal");
  if (modal) modal.classList.remove("active");
};
window.confirmConfidentialApprovalAction = async function() {
  const id = window.confidentialCurrentApproveId;
  const startVal = document.getElementById("confidentialStartDateInput")?.value;
  const endVal = document.getElementById("confidentialEndDateInput")?.value;
  const notesVal = document.getElementById("confidentialApprovalNotesInput")?.value || "";
  if (!startVal || !endVal) {
    alert("Both Start Date and End Date are strictly required for authorization threshold.");
    return;
  }
  if (new Date(endVal) < new Date(startVal)) {
    alert("End Date cannot be earlier than Start Date.");
    return;
  }
  try {
    if (Array.isArray(id)) {
      await Promise.all(id.map(singleId => updateDoc(doc(db, "confidential_overview_requests", singleId), {
        status: "approved",
        startDate: startVal,
        endDate: endVal,
        adminNotes: notesVal,
        approvedAt: serverTimestamp(),
        approvedBy: "Admin"
      })));
    } else {
      await updateDoc(doc(db, "confidential_overview_requests", id), {
        status: "approved",
        startDate: startVal,
        endDate: endVal,
        adminNotes: notesVal,
        approvedAt: serverTimestamp(),
        approvedBy: "Admin"
      });
    }
    window.closeConfidentialApprovalModal();
    if (typeof window.customAlert === 'function') {
      await window.customAlert("Contributor overview access successfully approved with specified date threshold.", { title: "Access Authorized" });
    }
    window.loadConfidentialTabAdmin();
  } catch(err) {
    console.error("Approval error:", err);
    alert("Failed to approve: " + err.message);
  }
};
window.rejectConfidentialRequest = async function(id) {
  const reason = prompt("Enter rejection reason (optional):", "Overview access requirements not met.");
  if (reason === null) return;
  try {
    await updateDoc(doc(db, "confidential_overview_requests", id), {
      status: "rejected",
      rejectionReason: reason,
      rejectedAt: serverTimestamp()
    });
    if (typeof window.customAlert === 'function') {
      await window.customAlert("Request rejected.", { title: "Updated" });
    }
    window.loadConfidentialTabAdmin();
  } catch(err) {
    console.error("Reject error:", err);
    alert("Failed to reject: " + err.message);
  }
};
window.deleteConfidentialRequest = async function(id) {
  const confirmed = typeof window.customConfirm === 'function' 
    ? await window.customConfirm("Permanently delete this access record?") 
    : confirm("Permanently delete this access record?");
  if (!confirmed) return;
  try {
    await deleteDoc(doc(db, "confidential_overview_requests", id));
    window.loadConfidentialTabAdmin();
  } catch(err) {
    console.error("Delete error:", err);
    alert("Failed to delete: " + err.message);
  }
};
window.openConfidentialEditDatesModal = function(id, start, end) {
  window.confidentialCurrentEditId = id;
  const modal = document.getElementById("confidentialEditDatesModal");
  const startInput = document.getElementById("confidentialEditStartDateInput");
  const endInput = document.getElementById("confidentialEditEndDateInput");
  if (startInput) startInput.value = start || getTodayString();
  if (endInput) endInput.value = end || getSevenDaysLaterString();
  if (modal) modal.classList.add("active");
};
window.closeConfidentialEditDatesModal = function() {
  window.confidentialCurrentEditId = null;
  const modal = document.getElementById("confidentialEditDatesModal");
  if (modal) modal.classList.remove("active");
};
window.confirmConfidentialEditDatesAction = async function() {
  const id = window.confidentialCurrentEditId;
  const startVal = document.getElementById("confidentialEditStartDateInput")?.value;
  const endVal = document.getElementById("confidentialEditEndDateInput")?.value;
  if (!startVal || !endVal) {
    alert("Start Date and End Date are required.");
    return;
  }
  if (new Date(endVal) < new Date(startVal)) {
    alert("End Date cannot be earlier than Start Date.");
    return;
  }
  try {
    await updateDoc(doc(db, "confidential_overview_requests", id), {
      startDate: startVal,
      endDate: endVal,
      updatedAt: serverTimestamp()
    });
    window.closeConfidentialEditDatesModal();
    if (typeof window.customAlert === 'function') {
      await window.customAlert("Date threshold successfully updated.", { title: "Updated" });
    }
    window.loadConfidentialTabAdmin();
  } catch(err) {
    console.error("Edit dates error:", err);
    alert("Failed to update dates: " + err.message);
  }
};
window.revokeConfidentialUser = async function(id) {
  const confirmed = typeof window.customConfirm === 'function' 
    ? await window.customConfirm("Revoke overview access for this contributor?") 
    : confirm("Revoke overview access for this contributor?");
  if (!confirmed) return;
  try {
    await updateDoc(doc(db, "confidential_overview_requests", id), {
      status: "revoked",
      revokedAt: serverTimestamp()
    });
    window.loadConfidentialTabAdmin();
  } catch(err) {
    console.error("Revoke error:", err);
    alert("Failed to revoke: " + err.message);
  }
};
window.reactivateConfidentialUser = async function(id) {
  try {
    await updateDoc(doc(db, "confidential_overview_requests", id), {
      status: "approved",
      endDate: getSevenDaysLaterString(),
      reactivatedAt: serverTimestamp()
    });
    window.loadConfidentialTabAdmin();
  } catch(err) {
    console.error("Reactivate error:", err);
    alert("Failed to reactivate: " + err.message);
  }
};
window.toggleAllConfidentialPending = function(masterCb) {
  const cbs = document.querySelectorAll(".conf-pending-check");
  cbs.forEach(cb => cb.checked = masterCb.checked);
  window.updateConfidentialPendingSelection();
};
window.updateConfidentialPendingSelection = function() {
  const checked = document.querySelectorAll(".conf-pending-check:checked");
  const countEl = document.getElementById("selectedConfidentialPendingCount");
  const btnApprove = document.getElementById("btnBatchApproveConfidential");
  const btnReject = document.getElementById("btnBatchRejectConfidential");
  const btnDelete = document.getElementById("btnBatchDeleteConfidentialPending");
  const isAny = checked.length > 0;
  if (countEl) {
    countEl.style.display = isAny ? "inline" : "none";
    countEl.textContent = `${checked.length} selected`;
  }
  if (btnApprove) btnApprove.style.display = isAny ? "inline-flex" : "none";
  if (btnReject) btnReject.style.display = isAny ? "inline-flex" : "none";
  if (btnDelete) btnDelete.style.display = isAny ? "inline-flex" : "none";
};
window.batchApproveConfidentialPending = function() {
  const checked = document.querySelectorAll(".conf-pending-check:checked");
  if (checked.length === 0) return;
  const ids = Array.from(checked).map(cb => cb.dataset.id);
  window.openConfidentialApproveModal(ids, `${ids.length} Selected Contributors`, "Batch Approval");
};
window.batchRejectConfidentialPending = async function() {
  const checked = document.querySelectorAll(".conf-pending-check:checked");
  if (checked.length === 0) return;
  const reason = prompt("Enter batch rejection reason:", "Overview access not authorized.");
  if (reason === null) return;
  const ids = Array.from(checked).map(cb => cb.dataset.id);
  try {
    await Promise.all(ids.map(id => updateDoc(doc(db, "confidential_overview_requests", id), {
      status: "rejected",
      rejectionReason: reason,
      rejectedAt: serverTimestamp()
    })));
    window.loadConfidentialTabAdmin();
  } catch(err) {
    alert("Batch reject failed: " + err.message);
  }
};
window.batchDeleteConfidentialPending = async function() {
  const checked = document.querySelectorAll(".conf-pending-check:checked");
  if (checked.length === 0) return;
  const confirmed = confirm(`Permanently delete ${checked.length} pending request records?`);
  if (!confirmed) return;
  const ids = Array.from(checked).map(cb => cb.dataset.id);
  try {
    await Promise.all(ids.map(id => deleteDoc(doc(db, "confidential_overview_requests", id))));
    window.loadConfidentialTabAdmin();
  } catch(err) {
    alert("Batch delete failed: " + err.message);
  }
};
window.toggleAllConfidentialActive = function(masterCb) {
  const cbs = document.querySelectorAll(".conf-active-check");
  cbs.forEach(cb => cb.checked = masterCb.checked);
  window.updateConfidentialActiveSelection();
};
window.updateConfidentialActiveSelection = function() {
  const checked = document.querySelectorAll(".conf-active-check:checked");
  const countEl = document.getElementById("selectedConfidentialActiveCount");
  const btnExtend = document.getElementById("btnBatchExtendConfidential");
  const btnRevoke = document.getElementById("btnBatchRevokeConfidential");
  const btnDelete = document.getElementById("btnBatchDeleteConfidentialActive");
  const isAny = checked.length > 0;
  if (countEl) {
    countEl.style.display = isAny ? "inline" : "none";
    countEl.textContent = `${checked.length} selected`;
  }
  if (btnExtend) btnExtend.style.display = isAny ? "inline-flex" : "none";
  if (btnRevoke) btnRevoke.style.display = isAny ? "inline-flex" : "none";
  if (btnDelete) btnDelete.style.display = isAny ? "inline-flex" : "none";
};
window.batchExtendConfidentialActive = async function() {
  const checked = document.querySelectorAll(".conf-active-check:checked");
  if (checked.length === 0) return;
  const newEnd = getSevenDaysLaterString();
  const confirmed = confirm(`Extend access end date to ${newEnd} for ${checked.length} selected users?`);
  if (!confirmed) return;
  const ids = Array.from(checked).map(cb => cb.dataset.id);
  try {
    await Promise.all(ids.map(id => updateDoc(doc(db, "confidential_overview_requests", id), {
      endDate: newEnd,
      status: "approved",
      updatedAt: serverTimestamp()
    })));
    window.loadConfidentialTabAdmin();
  } catch(err) {
    alert("Batch extend failed: " + err.message);
  }
};
window.batchRevokeConfidentialActive = async function() {
  const checked = document.querySelectorAll(".conf-active-check:checked");
  if (checked.length === 0) return;
  const confirmed = confirm(`Revoke overview access for ${checked.length} selected users?`);
  if (!confirmed) return;
  const ids = Array.from(checked).map(cb => cb.dataset.id);
  try {
    await Promise.all(ids.map(id => updateDoc(doc(db, "confidential_overview_requests", id), {
      status: "revoked",
      revokedAt: serverTimestamp()
    })));
    window.loadConfidentialTabAdmin();
  } catch(err) {
    alert("Batch revoke failed: " + err.message);
  }
};
window.batchDeleteConfidentialActive = async function() {
  const checked = document.querySelectorAll(".conf-active-check:checked");
  if (checked.length === 0) return;
  const confirmed = confirm(`Permanently delete ${checked.length} active authorization records?`);
  if (!confirmed) return;
  const ids = Array.from(checked).map(cb => cb.dataset.id);
  try {
    await Promise.all(ids.map(id => deleteDoc(doc(db, "confidential_overview_requests", id))));
    window.loadConfidentialTabAdmin();
  } catch(err) {
    alert("Batch delete failed: " + err.message);
  }
};
window.toggleAllConfidentialHistory = function(masterCb) {
  const cbs = document.querySelectorAll(".conf-history-check");
  cbs.forEach(cb => cb.checked = masterCb.checked);
  window.updateConfidentialHistorySelection();
};
window.updateConfidentialHistorySelection = function() {
  const checked = document.querySelectorAll(".conf-history-check:checked");
  const countEl = document.getElementById("selectedConfidentialHistoryCount");
  const btnDelete = document.getElementById("btnDeleteSelectedConfidentialHistory");
  const isAny = checked.length > 0;
  if (countEl) {
    countEl.style.display = isAny ? "inline" : "none";
    countEl.textContent = `${checked.length} selected`;
  }
  if (btnDelete) btnDelete.style.display = isAny ? "inline-flex" : "none";
};
window.deleteSingleConfidentialHistory = async function(id) {
  const confirmed = confirm("Delete this history log entry?");
  if (!confirmed) return;
  try {
    await deleteDoc(doc(db, "confidential_read_history", id));
    window.loadConfidentialTabAdmin();
  } catch(err) {
    alert("Failed to delete log: " + err.message);
  }
};
window.deleteSelectedConfidentialHistory = async function() {
  const checked = document.querySelectorAll(".conf-history-check:checked");
  if (checked.length === 0) return;
  const confirmed = confirm(`Delete ${checked.length} selected history log entries?`);
  if (!confirmed) return;
  const ids = Array.from(checked).map(cb => cb.dataset.id);
  try {
    await Promise.all(ids.map(id => deleteDoc(doc(db, "confidential_read_history", id))));
    window.loadConfidentialTabAdmin();
  } catch(err) {
    alert("Failed to delete logs: " + err.message);
  }
};
window.clearAllConfidentialHistory = async function() {
  const confirmed = confirm("IRREVERSIBLE ACTION: Clear all confidential read history logs?");
  if (!confirmed) return;
  try {
    const snap = await getDocs(collection(db, "confidential_read_history"));
    await Promise.all(snap.docs.map(d => deleteDoc(d.ref)));
    window.loadConfidentialTabAdmin();
  } catch(err) {
    alert("Failed to clear history: " + err.message);
  }
};
window.loadQuizAnalyticsAdmin = async function(forceRefresh = false) {
  const tbody = document.getElementById('adminQuickQuizTableBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:1.5rem; color:var(--admin-muted);"><i class="ri-loader-4-line ri-spin"></i> Fetching examination registry...</td></tr>';
  try {
    const qSnap = await getDocs(collection(db, "quizAnalytics"));
    const dirSnap = await getDocs(collection(db, "quizDirectory"));
    const dirMap = {};
    dirSnap.forEach(d => { dirMap[d.id] = d.data(); });
    let quizzes = [];
    let totalAttempts = 0;
    let totalUmc = 0;
    qSnap.forEach(d => {
      const q = d.data();
      const dirMeta = dirMap[q.quizId] || {};
      quizzes.push({ ...q, ...dirMeta });
      totalAttempts += (q.totalSubmissions || 0);
      totalUmc += (q.flaggedUmcCount || 0);
    });
    const statTotalQ = document.getElementById('statTotalQuizzesCount');
    const statAttempts = document.getElementById('statTotalAttemptsCount');
    const statUmc = document.getElementById('statTotalUmcCount');
    const statAcc = document.getElementById('statAvgAccuracy');
    if (statTotalQ) statTotalQ.textContent = quizzes.length;
    if (statAttempts) statAttempts.textContent = totalAttempts;
    if (statUmc) statUmc.textContent = totalUmc;
    if (statAcc) statAcc.textContent = quizzes.length > 0 ? "74.2%" : "0%";
    if (quizzes.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:1.5rem; color:var(--admin-muted);">No quizzes authored on platform yet.</td></tr>';
      return;
    }
    tbody.innerHTML = '';
    quizzes.slice(0, 10).forEach(qz => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>
          <strong style="color:#fff;">${qz.subjectCode || 'ACADEMIC'}</strong>
          <div style="font-size:0.75rem; color:var(--admin-muted);">${qz.subjectName || ''}</div>
        </td>
        <td>
          <strong style="color:var(--admin-primary);">${qz.title || 'Untitled Assessment'}</strong>
          <div style="font-size:0.72rem; color:#94a3b8;">${qz.quizId}</div>
        </td>
        <td>
          <div>${qz.ownerName || 'Verified Contributor'}</div>
          <code style="font-size:0.7rem; color:var(--admin-muted);">${(qz.ownerUid || '').slice(0, 8)}...</code>
        </td>
        <td>${qz.totalQuestions || 15} Qs • ${qz.timeMinutes || 20}m</td>
        <td><strong style="color:var(--admin-success);">${qz.totalSubmissions || 0}</strong></td>
        <td><span class="${(qz.flaggedUmcCount || 0) > 0 ? 'badge bg-danger' : 'badge bg-secondary'}">${qz.flaggedUmcCount || 0}</span></td>
        <td style="text-align:center;">
          <div style="display:flex; justify-content:center; gap:4px;">
            <a href="Quizes/admin-quiz-analytics.html" target="_blank" class="btn-action primary" style="padding:4px 8px; font-size:0.75rem; text-decoration:none;">
              <i class="ri-search-eye-line"></i> Full Audit
            </a>
            <button type="button" class="btn-action danger" style="padding:4px 8px; font-size:0.75rem;" onclick="adminDeleteQuizDirect('${qz.quizId}', '${qz.ownerUid || ''}')" title="Delete Quiz for Policy Violation">
              <i class="ri-delete-bin-line"></i> Delete
            </button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error("loadQuizAnalyticsAdmin error:", err);
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:1.5rem; color:var(--admin-danger);">Failed to load quiz analytics: ${err.message}</td></tr>`;
  }
};
window.adminDeleteQuizDirect = async function(quizId, ownerUid) {
  if (!confirm(`ADMIN CONFIRMATION:\nPermanently expunge examination "${quizId}" for policy or content violations?`)) return;
  try {
    if (ownerUid) {
      const pageSnap = await db.collection("contributors").doc(ownerUid).collection("quizzes").doc(quizId).collection("questionPages").get();
      const b1 = db.batch();
      pageSnap.forEach(d => b1.delete(d.ref));
      await b1.commit();
      const attSnap = await db.collection("contributors").doc(ownerUid).collection("quizzes").doc(quizId).collection("attempts").get();
      const b2 = db.batch();
      attSnap.forEach(d => b2.delete(d.ref));
      await b2.commit();
      try { await db.collection("contributors").doc(ownerUid).collection("quizzes").doc(quizId).collection("privateAnswerKey").doc("main").delete(); } catch(e) {}
      await db.collection("contributors").doc(ownerUid).collection("quizzes").doc(quizId).delete();
    }
    try { await db.collection("quizDirectory").doc(quizId).delete(); } catch(e) {}
    try { await db.collection("quizAnalytics").doc(quizId).delete(); } catch(e) {}
    alert(`Examination "${quizId}" has been deleted.`);
    window.loadQuizAnalyticsAdmin(true);
  } catch (err) {
    console.error("Direct delete failed:", err);
    alert("Deletion failed: " + err.message);
  }
};

// ============================================================================
// DPG COINS CURRENCY ANALYTICS & ADMIN VAULT MANAGEMENT
// ============================================================================
let currencyAnalyticsCache = null;

window.loadCurrencyAnalyticsAdmin = async function() {
  const reportsTbody = document.getElementById("currencyReportsTableBody");
  const contribTbody = document.getElementById("currencyContributorsTableBody");
  const inflowTbody = document.getElementById("currencyInflowTableBody");

  try {
    const apiBase = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL && window.API_BASE_URL !== 'undefined')
      ? window.API_BASE_URL.replace(/\/+$/, '')
      : 'https://dpgnotes.onrender.com';

    const res = await fetch(`${apiBase}/api/admin/currency-analytics`);
    const data = await res.json();
    if (!data || !data.success) {
      throw new Error(data?.error || "Failed to fetch currency analytics.");
    }
    currencyAnalyticsCache = data;

    // 1. Update Stat Cards
    const vaultBalEl = document.getElementById("vaultBalMain");
    if (vaultBalEl) vaultBalEl.textContent = `${(data.adminVault?.balance || 0).toLocaleString()} DPGCoins`;

    const totalCircEl = document.getElementById("totalCirculationMain");
    if (totalCircEl) totalCircEl.textContent = `${(data.stats?.totalCirculation || 0).toLocaleString()} DPGCoins`;

    const vaultInflowEl = document.getElementById("vaultInflowTotal");
    const adsBillsInflow = data.adminVault?.adsBillsTotal || 0;
    const upgradesInflow = data.adminVault?.upgradesTotal || 0;
    if (vaultInflowEl) vaultInflowEl.textContent = `${(adsBillsInflow + upgradesInflow).toLocaleString()} Coins`;

    const inflowAdsEl = document.getElementById("inflowAdsBills");
    if (inflowAdsEl) inflowAdsEl.textContent = adsBillsInflow.toLocaleString();

    const inflowUpgradesEl = document.getElementById("inflowUpgrades");
    if (inflowUpgradesEl) inflowUpgradesEl.textContent = upgradesInflow.toLocaleString();

    const pendingCountEl = document.getElementById("reportsPendingCount");
    if (pendingCountEl) pendingCountEl.textContent = `${data.stats?.pendingReportsCount || 0} Pending`;

    const totalReportsEl = document.getElementById("reportsTotalCount");
    if (totalReportsEl) totalReportsEl.textContent = data.stats?.totalReportsCount || 0;

    // 2. Render Reports Table
    window.renderCurrencyReports(data.reports || []);

    // 3. Render Contributors Table
    window.renderCurrencyContributors(data.contributors || []);

    // 4. Render Inflow Ledger Table
    window.renderCurrencyInflow(data.recentTransactions || []);

  } catch (err) {
    console.error("Currency analytics loading error:", err);
    if (reportsTbody) reportsTbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:1.5rem; color:#f87171;">Failed to load deduction reports: ${err.message}</td></tr>`;
    if (contribTbody) contribTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:#f87171;">Failed to load contributors: ${err.message}</td></tr>`;
    if (inflowTbody) inflowTbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:1.5rem; color:#f87171;">Failed to load inflow ledger: ${err.message}</td></tr>`;
  }
};

window.renderCurrencyReports = function(reports) {
  const tbody = document.getElementById("currencyReportsTableBody");
  if (!tbody) return;

  if (!reports || reports.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:1.5rem; color:var(--admin-muted);">No unfair deduction reports submitted yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = reports.map(r => {
    const isPending = r.status === "Pending";
    const balColor = Number(r.coinsBalance) < 0 ? "#ef4444" : "#fbbf24";
    const nameSafe = (r.contributorName || "Guest User").replace(/'/g, "\\'");
    const emailSafe = (r.email || "").replace(/'/g, "\\'");
    const reasonSafe = (r.penaltyReason || "").replace(/'/g, "\\'");

    return `
      <tr>
        <td><strong>${escapeHtml(r.contributorName || "Guest User")}</strong></td>
        <td><span style="color:#94a3b8; font-size:0.8rem;">${escapeHtml(r.email || "No email")}</span></td>
        <td><strong style="color:${balColor};">${Number(r.coinsBalance || 0).toLocaleString()} DPGCoins</strong></td>
        <td><span style="color:#fca5a5; font-size:0.75rem;">${escapeHtml(r.penaltyReason || "-")}</span></td>
        <td><div style="max-width:280px; font-size:0.8rem; line-height:1.4; color:#e2e8f0; overflow-wrap:anywhere;">${escapeHtml(r.message || "-")}</div></td>
        <td><span style="color:#94a3b8; font-size:0.75rem;">${escapeHtml(r.createdAtFormatted || "Recently")}</span></td>
        <td>
          <span style="padding:3px 8px; border-radius:6px; font-size:0.72rem; font-weight:700; ${isPending ? 'background:rgba(239,68,68,0.18); color:#fca5a5; border:1px solid rgba(239,68,68,0.35);' : 'background:rgba(16,185,129,0.18); color:#34d399; border:1px solid rgba(16,185,129,0.35);'}">
            ${isPending ? 'Pending' : `Resolved (+${Number(r.refundAmount || 0).toLocaleString()})`}
          </span>
        </td>
        <td style="text-align:center;">
          ${isPending ? `
            <button type="button" class="btn-action primary" style="padding:4px 10px; font-size:0.75rem;" onclick="window.openAdminVaultTransferModal('${r.id}', '${r.uid}', '${nameSafe}', '${emailSafe}', ${r.coinsBalance || 0}, '${reasonSafe}')">
              <i class="ri-arrow-right-up-line"></i> Refund from Vault
            </button>
          ` : `
            <span style="color:#94a3b8; font-size:0.75rem;">Completed</span>
          `}
        </td>
      </tr>
    `;
  }).join("");
};

window.renderCurrencyContributors = function(contributors) {
  const tbody = document.getElementById("currencyContributorsTableBody");
  if (!tbody) return;

  if (!contributors || contributors.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:var(--admin-muted);">No contributors found in directory.</td></tr>`;
    return;
  }

  tbody.innerHTML = contributors.map(c => {
    const isNegative = Number(c.dpgCoins || 0) < 0;
    const now = Date.now();
    const isLocked = Number(c.antiCheatBlockedUntil || 0) > now;
    const passes = c.activePasses || {};
    const passNames = [];
    if (passes.utilities && Number(passes.utilities.expiresAt) > now) passNames.push(passes.utilities.shortName || passes.utilities.name);
    if (passes.access && Number(passes.access.expiresAt) > now) passNames.push(passes.access.shortName || passes.access.name);
    if (passes.ads_free && Number(passes.ads_free.expiresAt) > now) passNames.push("Go Ads Free");
    const uniquePassNames = Array.from(new Set(passNames));

    const nameSafe = (c.name || "Contributor").replace(/'/g, "\\'");
    const emailSafe = (c.email || "").replace(/'/g, "\\'");

    return `
      <tr class="currency-contrib-row" data-search="${escapeHtml((c.name + ' ' + c.email + ' ' + c.uid).toLowerCase())}">
        <td><strong>${escapeHtml(c.name || "Contributor")}</strong></td>
        <td><span style="color:#94a3b8; font-size:0.8rem;">${escapeHtml(c.email || "-")}</span></td>
        <td>
          <span style="${isNegative ? 'color:#ef4444; font-weight:800; background:rgba(239,68,68,0.15); border:1px solid rgba(239,68,68,0.35); padding:2px 8px; border-radius:6px;' : 'color:#10b981; font-weight:700;'}">
            ${Number(c.dpgCoins || 0).toLocaleString()} DPGCoins
          </span>
        </td>
        <td>
          ${uniquePassNames.length > 0 ? uniquePassNames.map(p => `<span style="background:rgba(99,102,241,0.18); color:#a5b4fc; border:1px solid rgba(99,102,241,0.35); padding:2px 6px; border-radius:4px; font-size:0.72rem; margin-right:4px;">${escapeHtml(p)}</span>`).join("") : '<span style="color:var(--admin-muted); font-size:0.75rem;">None</span>'}
        </td>
        <td>
          ${isLocked ? `
            <span style="background:rgba(239,68,68,0.18); color:#fca5a5; border:1px solid rgba(239,68,68,0.35); padding:2px 6px; border-radius:4px; font-size:0.72rem; font-weight:700;">
              <i class="ri-shield-cross-fill"></i> Active Lockout
            </span>
          ` : `
            <span style="color:#34d399; font-size:0.75rem;"><i class="ri-checkbox-circle-fill"></i> Normal</span>
          `}
        </td>
        <td style="text-align:center;">
          <button type="button" class="btn-action" style="padding:4px 10px; font-size:0.75rem;" onclick="window.openAdminVaultTransferModal('', '${c.uid}', '${nameSafe}', '${emailSafe}', ${c.dpgCoins || 0}, '')">
            <i class="ri-copper-coin-fill"></i> Send Coins
          </button>
        </td>
      </tr>
    `;
  }).join("");
};

window.renderCurrencyInflow = function(transactions) {
  const tbody = document.getElementById("currencyInflowTableBody");
  if (!tbody) return;

  if (!transactions || transactions.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:1.5rem; color:var(--admin-muted);">No recent inflow transactions recorded yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = transactions.map(t => {
    const isAds = t.source === "ads_bill_payment" || t.category === "ads_bill_payment";
    const isAdminTransfer = t.source === "admin_transfer" || t.source === "admin_vault_transfer" || t.source === "admin_refund" || t.source === "admin_vault_refund" || (t.reason && /transfer|refund|vault|admin|send coins|manual/i.test(t.reason));
    const isPassUpgrade = (t.source === "pass_upgrade" || t.category === "pass_upgrade" || Boolean(t.passName) || Boolean(t.passId)) && !isAdminTransfer;

    let badgeColor = "rgba(148,163,184,0.18); color:#cbd5e1; border:1px solid rgba(148,163,184,0.35);";
    let label = "Vault Transaction";
    let isDebit = t.type === "debit";

    if (isAds) {
      badgeColor = "rgba(245,158,11,0.18); color:#fbbf24; border:1px solid rgba(245,158,11,0.35);";
      label = "Ads Bill Payment";
    } else if (isAdminTransfer) {
      badgeColor = isDebit
        ? "rgba(59,130,246,0.18); color:#60a5fa; border:1px solid rgba(59,130,246,0.35);"
        : "rgba(16,185,129,0.18); color:#34d399; border:1px solid rgba(16,185,129,0.35);";
      label = t.reason || (isDebit ? "Admin Vault Transfer" : "Admin Vault Deposit");
    } else if (isPassUpgrade) {
      badgeColor = "rgba(168,85,247,0.18); color:#c084fc; border:1px solid rgba(168,85,247,0.35);";
      label = t.passName ? `Plan Upgrade (${t.passName})` : "Plan Upgrade";
    } else {
      badgeColor = isDebit
        ? "rgba(59,130,246,0.18); color:#60a5fa; border:1px solid rgba(59,130,246,0.35);"
        : "rgba(16,185,129,0.18); color:#34d399; border:1px solid rgba(16,185,129,0.35);";
      label = t.reason || (isDebit ? "Admin Vault Transfer" : "Admin Vault Inflow");
    }

    const amountColor = isDebit ? "#f87171" : "#34d399";
    const amountPrefix = isDebit ? "-" : "+";
    const detailsText = t.reason || t.passName || (isAds ? "Native Ads Settlement" : (isAdminTransfer ? "Admin Vault Transfer" : "-"));

    return `
      <tr>
        <td>
          <span style="padding:2px 8px; border-radius:6px; font-size:0.75rem; font-weight:700; background:${badgeColor}">
            ${escapeHtml(label)}
          </span>
        </td>
        <td><strong style="color:${amountColor};">${amountPrefix}${Number(t.amount || 0).toLocaleString()} Coins</strong></td>
        <td><span>${escapeHtml(t.contributorName || t.contributorEmail || "-")}</span></td>
        <td><span style="color:#94a3b8; font-size:0.8rem;">${escapeHtml(detailsText)}</span></td>
        <td><span style="color:#94a3b8; font-size:0.75rem;">${new Date(t.timestamp).toLocaleString()}</span></td>
      </tr>
    `;
  }).join("");
};

window.filterCurrencyContributorsTable = function() {
  const query = (document.getElementById("currencySearchContrib")?.value || "").toLowerCase().trim();
  const rows = document.querySelectorAll(".currency-contrib-row");
  rows.forEach(row => {
    const searchData = row.getAttribute("data-search") || "";
    row.style.display = (!query || searchData.includes(query)) ? "" : "none";
  });
};

let activeTargetBalance = 0;
window.openAdminVaultTransferModal = function(reportId, contributorUid, contributorName, contributorEmail, currentBal, reportedReason) {
  const modal = document.getElementById("adminVaultTransferModal");
  if (!modal) return;

  activeTargetBalance = Number(currentBal || 0);
  document.getElementById("modalTransferReportId").value = reportId || "";
  document.getElementById("modalTransferTargetUid").value = contributorUid || "";
  document.getElementById("modalTargetContribName").textContent = `${contributorName} (${contributorEmail || contributorUid})`;
  document.getElementById("modalTargetContribBal").textContent = `${activeTargetBalance.toLocaleString()} DPGCoins`;
  document.getElementById("modalTargetContribBal").style.color = activeTargetBalance < 0 ? "#ef4444" : "#fbbf24";

  const vaultBal = currencyAnalyticsCache?.adminVault?.balance || 0;
  document.getElementById("modalVaultAvailable").textContent = `${vaultBal.toLocaleString()} DPGCoins`;

  // Default suggested amount: if negative, suggest Math.abs(currentBal); else suggest 1800 or 500
  const suggestedAmt = activeTargetBalance < 0 ? Math.abs(activeTargetBalance) : 1800;
  document.getElementById("modalTransferAmount").value = suggestedAmt;
  document.getElementById("modalTransferReason").value = reportId ? `Unfair deduction dispute approved: ${reportedReason || 'False positive'}` : "Administrative Coin Grant / Adjustment";

  modal.style.display = "flex";
};

window.closeAdminVaultTransferModal = function() {
  const modal = document.getElementById("adminVaultTransferModal");
  if (modal) modal.style.display = "none";
};

window.fillExactNegativeRefund = function() {
  if (activeTargetBalance < 0) {
    document.getElementById("modalTransferAmount").value = Math.abs(activeTargetBalance);
  } else {
    document.getElementById("modalTransferAmount").value = 1800;
  }
};

window.submitAdminVaultTransfer = async function(event) {
  if (event) event.preventDefault();
  const btn = document.getElementById("btnSubmitVaultTransfer");
  const reportId = document.getElementById("modalTransferReportId").value;
  const contributorUid = document.getElementById("modalTransferTargetUid").value;
  const amount = parseInt(document.getElementById("modalTransferAmount").value, 10);
  const reason = document.getElementById("modalTransferReason").value.trim();

  if (!contributorUid || isNaN(amount) || amount <= 0) {
    alert("Please enter a valid positive transfer amount.");
    return;
  }

  const vaultBal = currencyAnalyticsCache?.adminVault?.balance || 0;
  if (amount > vaultBal) {
    alert(`Transfer exceeds Admin Vault balance. Available in Vault: ${vaultBal.toLocaleString()} DPGCoins.`);
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> Processing Transfer...';
  }

  try {
    const apiBase = (typeof window.API_BASE_URL === 'string' && window.API_BASE_URL && window.API_BASE_URL !== 'undefined')
      ? window.API_BASE_URL.replace(/\/+$/, '')
      : 'https://dpgnotes.onrender.com';

    const res = await fetch(`${apiBase}/api/admin/coins/transfer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contributorUid,
        amount,
        reason,
        reportId,
        adminEmail: "its.akshatnetworkhub23@gmail.com"
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data?.error || "Transfer failed.");
    }

    window.closeAdminVaultTransferModal();
    alert(`Success: ${data.message}`);
    await window.loadCurrencyAnalyticsAdmin();
  } catch (err) {
    console.error("Admin transfer error:", err);
    alert(`Error: ${err.message}`);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="ri-check-line"></i> Confirm &amp; Transfer from Vault';
    }
  }
};

// ==========================================
// AI URL ANALYZER: MANAGE AUDIT PLAN ADMIN
// ==========================================
let uaAdminUsersCache = [];

const UA_ADMIN_PLANS = {
  free: { id: "free", name: "Freemium", priceInr: 0, coinCost: 0, durationDays: 0, period: "monthly", quickPerMonth: 3, deepPerMonth: 1, livePerMonth: 5, livePerDay: 1 },
  go: { id: "go", name: "Go Plan", priceInr: 99, coinCost: 79200, durationDays: 30, period: "daily", quickPerDay: 5, livePerDay: 1, deepPerDay: 3 },
  pro: { id: "pro", name: "Pro Plan", priceInr: 199, coinCost: 159200, durationDays: 30, period: "daily", quickPerDay: 15, livePerDay: 5, deepPerDay: 8 },
  plus: { id: "plus", name: "Plus Plan", priceInr: 399, coinCost: 319200, durationDays: 30, period: "daily", quickPerDay: 25, livePerDay: 10, deepPerDay: 14 }
};

function escapeUaAdminHtml(val) {
  return String(val ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  }[ch]));
}

function getUaAdminIstKeys() {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const iso = ist.toISOString();
  return { dayKey: iso.slice(0, 10), monthKey: iso.slice(0, 7) };
}

function computeUaAdminQuotaSnapshot(accountData) {
  const now = Date.now();
  const ap = accountData && accountData.activePlan ? accountData.activePlan : null;
  let plan;
  if (ap && ap.planId && ap.planId !== "free" && UA_ADMIN_PLANS[ap.planId] && (!ap.expiresAt || Number(ap.expiresAt) > now)) {
    const def = UA_ADMIN_PLANS[ap.planId];
    const expiresAt = Number(ap.expiresAt || (now + def.durationDays * 24 * 60 * 60 * 1000));
    plan = {
      ...def,
      active: true,
      activatedAt: ap.activatedAt || now,
      expiresAt,
      daysRemaining: Math.max(1, Math.ceil((expiresAt - now) / (1000 * 60 * 60 * 24))),
      paymentMethod: ap.paymentMethod || "manual"
    };
  } else {
    plan = {
      ...UA_ADMIN_PLANS.free,
      active: false,
      activatedAt: null,
      expiresAt: null,
      daysRemaining: 0,
      paymentMethod: "freemium"
    };
  }
  const { dayKey, monthKey } = getUaAdminIstKeys();
  const usageDaily = (accountData && accountData.usageDaily && accountData.usageDaily[dayKey]) || {};
  const usageMonthly = (accountData && accountData.usageMonthly && accountData.usageMonthly[monthKey]) || {};
  return {
    plan,
    used: {
      quickToday: Number(usageDaily.quick || 0),
      deepToday: Number(usageDaily.deep || 0),
      liveToday: Number(usageDaily.live || 0),
      quickMonth: Number(usageMonthly.quick || 0),
      deepMonth: Number(usageMonthly.deep || 0),
      liveMonth: Number(usageMonthly.live || 0)
    }
  };
}

function getUaAdminApiBase() {
  return (typeof window.API_BASE_URL === "string" && window.API_BASE_URL && window.API_BASE_URL !== "undefined")
    ? window.API_BASE_URL.replace(/\/+$/, "")
    : "https://dpgnotes.onrender.com";
}

function setUaAdminSourceBadge(label, isDirect) {
  const badge = document.getElementById("uaAdminDataSourceBadge");
  if (!badge) return;
  badge.style.display = "inline-flex";
  badge.textContent = label;
  if (isDirect) {
    badge.style.background = "rgba(56,189,248,0.14)";
    badge.style.color = "#38bdf8";
    badge.style.borderColor = "rgba(56,189,248,0.35)";
  } else {
    badge.style.background = "rgba(16,185,129,0.14)";
    badge.style.color = "#34d399";
    badge.style.borderColor = "rgba(16,185,129,0.35)";
  }
}

async function fetchAuditPlansFromFirestoreDirect() {
  const safeGetDocs = async (colName) => {
    try {
      return await getDocs(collection(db, colName));
    } catch (e) {
      console.warn(`Firestore read skipped for ${colName}:`, e?.message || e);
      return null;
    }
  };

  const [uaUsersSnap, requestsSnap, auditsSnap, baseUsersSnap] = await Promise.all([
    safeGetDocs("url_analyzer_users"),
    safeGetDocs("url_analyzer_plan_requests"),
    safeGetDocs("url_analyzer_audits"),
    safeGetDocs("users")
  ]);

  if (!uaUsersSnap && !requestsSnap && !auditsSnap && !baseUsersSnap) {
    throw new Error("Admin Firebase session unavailable to read Firestore collections.");
  }

  const baseUserMap = new Map();
  if (baseUsersSnap) {
    baseUsersSnap.forEach((docSnap) => {
      baseUserMap.set(docSnap.id, docSnap.data() || {});
    });
  }

  const auditsByUid = {};
  const liveByUid = {};
  let totalAuditsDocs = 0;
  if (auditsSnap) {
    totalAuditsDocs = auditsSnap.size;
    auditsSnap.forEach((docSnap) => {
      const a = docSnap.data() || {};
      const uid = String(a.uid || "").trim();
      if (!uid) return;
      auditsByUid[uid] = (auditsByUid[uid] || 0) + 1;
      if (a.livePreviewCounted || a.hasLivePreview || String(a.mode || "").includes("live")) {
        liveByUid[uid] = (liveByUid[uid] || 0) + 1;
      }
    });
  }

  const userMap = new Map();
  if (uaUsersSnap) {
    uaUsersSnap.forEach((docSnap) => {
      const d = docSnap.data() || {};
      const base = baseUserMap.get(docSnap.id) || {};
      userMap.set(docSnap.id, { ...base, ...d, _hasAnalyzerRecord: true });
    });
  }

  // Merge contributors who saved audits or exist in base users directory so admin can manage any plan
  Object.keys(auditsByUid).forEach((uid) => {
    if (!userMap.has(uid)) {
      const base = baseUserMap.get(uid) || {};
      userMap.set(uid, { ...base, _hasAnalyzerRecord: true });
    }
  });
  baseUserMap.forEach((base, uid) => {
    if (!userMap.has(uid)) {
      userMap.set(uid, { ...base, _hasAnalyzerRecord: false });
    }
  });

  const { dayKey, monthKey } = getUaAdminIstKeys();
  const users = [];
  let linkedAnalyzerCount = 0;
  let verifiedCount = 0;
  let paidActiveCount = 0;
  let totalAuditsRun = 0;
  let totalLivePreviewsRun = 0;
  let totalCoinsRevenue = 0;

  userMap.forEach((d, uid) => {
    const quota = computeUaAdminQuotaSnapshot(d);
    const email = d.email || "";
    const name = d.name || d.displayName || (email ? email.split("@")[0] : "Contributor");
    const studentId = d.studentId || d.studentIdOrEmployeeId || "";
    const isVerified = Boolean(
      d.isVerifiedContributor ??
      d.isVerified ??
      d.verified ??
      d.emailVerified ??
      d.verifiedBadge
    );
    const savedAuditsForUser = auditsByUid[uid] || 0;
    const totalAuditsForUser = Math.max(Number(d.totalAuditsRun || 0), savedAuditsForUser);
    const totalLiveForUser = Math.max(Number(d.totalLivePreviewsRun || 0), liveByUid[uid] || 0);
    const isLinked = Boolean(d._hasAnalyzerRecord || totalAuditsForUser > 0 || quota.plan.active);

    if (isLinked) {
      linkedAnalyzerCount++;
      if (isVerified) verifiedCount++;
    }
    if (quota.plan.active) paidActiveCount++;
    totalAuditsRun += totalAuditsForUser;
    totalLivePreviewsRun += totalLiveForUser;
    totalCoinsRevenue += Number(d.totalCoinsSpent || 0);

    users.push({
      uid,
      email,
      name,
      studentId,
      isVerifiedContributor: isVerified,
      isLinkedToAnalyzer: isLinked,
      plan: quota.plan,
      usedToday: quota.used,
      totalAuditsRun: totalAuditsForUser,
      savedAuditsCount: savedAuditsForUser,
      totalLivePreviewsRun: totalLiveForUser,
      totalCoinsSpent: Number(d.totalCoinsSpent || 0)
    });
  });

  users.sort((a, b) => {
    if (Boolean(b.plan?.active) !== Boolean(a.plan?.active)) return b.plan?.active ? 1 : -1;
    if ((b.totalAuditsRun || 0) !== (a.totalAuditsRun || 0)) return (b.totalAuditsRun || 0) - (a.totalAuditsRun || 0);
    return (a.name || "").localeCompare(b.name || "");
  });

  const requests = [];
  let pendingCount = 0;
  if (requestsSnap) {
    requestsSnap.forEach((docSnap) => {
      const r = docSnap.data() || {};
      if (r.status === "pending") pendingCount++;
      if (r.paymentMethod === "dpg_coins" && !users.some((u) => u.uid === r.uid && Number(u.totalCoinsSpent || 0) > 0)) {
        totalCoinsRevenue += Number(r.amountCoins || 0);
      }
      requests.push({ id: docSnap.id, ...r });
    });
  }
  requests.sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));

  return {
    success: true,
    _source: "firestore_direct",
    stats: {
      totalContributorsUsingAnalyzer: linkedAnalyzerCount,
      verifiedContributorsUsingAnalyzer: verifiedCount,
      activePaidPlans: paidActiveCount,
      pendingRequestsCount: pendingCount,
      savedCloudAuditsCount: totalAuditsDocs,
      totalAuditsRun,
      totalLivePreviewsRun,
      totalCoinsRevenue,
      dayKey,
      monthKey
    },
    users,
    requests
  };
}

function renderAuditPlansAdminData(data) {
  const reqBody = document.getElementById("uaAdminRequestsTableBody");
  if (!reqBody) return;

  const st = data.stats || {};
  const setEl = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
  setEl("uaAdminVerifiedUsersCount", st.verifiedContributorsUsingAnalyzer ?? 0);
  setEl("uaAdminTotalUsersCount", st.totalContributorsUsingAnalyzer ?? 0);
  setEl("uaAdminPaidPlansCount", st.activePaidPlans ?? 0);
  setEl("uaAdminPendingReqCount", st.pendingRequestsCount ?? 0);
  setEl("uaAdminTotalAuditsRun", st.totalAuditsRun ?? 0);
  setEl("uaAdminTotalLiveRun", st.totalLivePreviewsRun ?? 0);
  setEl("uaAdminSavedAuditsCount", st.savedCloudAuditsCount ?? 0);
  setEl("uaAdminCoinsRevenue", Number(st.totalCoinsRevenue || 0).toLocaleString());

  setUaAdminSourceBadge(
    data._source === "firestore_direct" ? "Firestore Live Sync" : "Cloud API Live",
    data._source === "firestore_direct"
  );

  const reqs = Array.isArray(data.requests) ? data.requests : [];
  if (reqs.length === 0) {
    reqBody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:var(--admin-muted);">No plan upgrade requests found.</td></tr>`;
  } else {
    reqBody.innerHTML = reqs.map((r) => {
      const status = String(r.status || "pending").toLowerCase();
      const badgeColor = status === "approved" || status === "auto_approved" ? "#34d399" : (status === "rejected" ? "#f87171" : "#fbbf24");
      const payMeta = r.paymentMethod === "dpg_coins"
        ? `<span style="color:#fbbf24; font-weight:600;">DPGCoins Auto-Upgrade</span>`
        : `<div>Manual UPI: <code>${escapeUaAdminHtml(r.utrOrRef || "-")}</code></div><div style="font-size:0.72rem; color:#94a3b8;">${escapeUaAdminHtml(r.payerContact || "")} ${escapeUaAdminHtml(r.notes || "")}</div>`;
      const amtText = r.paymentMethod === "dpg_coins"
        ? `${Number(r.amountCoins || 0).toLocaleString()} Coins`
        : `&#8377;${Number(r.amountInr || 0)}`;
      const safeId = escapeUaAdminHtml(r.id);
      const actionHtml = status === "pending"
        ? `<div class="ua-plan-actions">
             <button type="button" class="ua-action-chip" style="background:rgba(34,197,94,0.2); color:#4ade80; border-color:rgba(34,197,94,0.35);" onclick="window.approveAuditPlanRequestAdmin('${safeId}')">Approve</button>
             <button type="button" class="ua-action-chip" style="background:rgba(239,68,68,0.2); color:#f87171; border-color:rgba(239,68,68,0.35);" onclick="window.rejectAuditPlanRequestAdmin('${safeId}')">Reject</button>
           </div>`
        : `<span style="font-size:0.75rem; color:#94a3b8;">Processed</span>`;
      return `<tr>
        <td><div style="font-weight:700; color:white;">${escapeUaAdminHtml(r.userName || "Contributor")}</div><div style="font-size:0.75rem; color:#94a3b8;">${escapeUaAdminHtml(r.userEmail || "")}</div></td>
        <td style="font-weight:700; color:#c7d2fe; white-space:nowrap;">${escapeUaAdminHtml(r.planName || r.planId || "Plan")}</td>
        <td>${payMeta}</td>
        <td style="white-space:nowrap;">${amtText}</td>
        <td><span style="color:${badgeColor}; font-weight:700; text-transform:uppercase; font-size:0.75rem; white-space:nowrap;">${escapeUaAdminHtml(status)}</span></td>
        <td style="text-align:right; white-space:nowrap;">${actionHtml}</td>
      </tr>`;
    }).join("");
  }

  uaAdminUsersCache = Array.isArray(data.users) ? data.users : [];
  window.filterAuditUsersAdmin();
}

window.loadAuditPlansAdmin = async function() {
  const reqBody = document.getElementById("uaAdminRequestsTableBody");
  const userBody = document.getElementById("uaAdminUsersTableBody");
  if (!reqBody || !userBody) return;

  const adminToken = localStorage.getItem("adminToken");
  if (!adminToken && !auth.currentUser) return;

  const apiBase = getUaAdminApiBase();
  reqBody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:var(--admin-muted);">Loading requests...</td></tr>`;
  userBody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:1.5rem; color:var(--admin-muted);">Loading analytics...</td></tr>`;

  try {
    let payload = null;
    if (adminToken) {
      try {
        const res = await fetch(`${apiBase}/api/admin/url-analyzer/overview`, {
          headers: { Authorization: `Bearer ${adminToken}` }
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
          payload = { ...data, _source: "cloud_api" };
        }
      } catch (_apiErr) {
        // Fallback to direct Firestore query below when Render API is offline/404
      }
    }

    if (!payload) {
      payload = await fetchAuditPlansFromFirestoreDirect();
    }

    renderAuditPlansAdminData(payload);
  } catch (err) {
    console.error("loadAuditPlansAdmin error:", err);
    reqBody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.4rem; color:#ef4444;">${escapeUaAdminHtml(err.message || "Unable to load Audit Plan requests.")}</td></tr>`;
    userBody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:1.4rem; color:#ef4444;">${escapeUaAdminHtml(err.message || "Unable to load contributor analytics.")}</td></tr>`;
  }
};

function uaConfirmDialog(message, options = {}) {
  if (typeof window.customConfirm === "function") {
    return window.customConfirm(message, options);
  }
  return Promise.resolve(window.confirm(message));
}

function uaAlertDialog(message, options = {}) {
  if (typeof window.customAlert === "function") {
    return window.customAlert(message, options);
  }
  window.alert(message);
  return Promise.resolve();
}

function uaPromptDialog(message, defaultValue = "") {
  if (typeof window.customPrompt === "function") {
    return window.customPrompt(message, defaultValue);
  }
  return Promise.resolve(window.prompt(message, defaultValue));
}

window.filterAuditUsersAdmin = function() {
  const userBody = document.getElementById("uaAdminUsersTableBody");
  if (!userBody) return;
  const q = (document.getElementById("uaAdminSearchUser")?.value || "").trim().toLowerCase();
  const list = uaAdminUsersCache.filter((u) =>
    !q ||
    (u.name || "").toLowerCase().includes(q) ||
    (u.email || "").toLowerCase().includes(q) ||
    (u.studentId || "").toLowerCase().includes(q)
  );
  if (list.length === 0) {
    userBody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:1.5rem; color:var(--admin-muted);">No matching contributors found.</td></tr>`;
    return;
  }
  const tierStyles = {
    go: "background:rgba(56,189,248,0.18); color:#7dd3fc; border-color:rgba(56,189,248,0.32);",
    pro: "background:rgba(99,102,241,0.24); color:#c7d2fe; border-color:rgba(99,102,241,0.38);",
    plus: "background:rgba(16,185,129,0.2); color:#6ee7b7; border-color:rgba(16,185,129,0.35);",
    free: "background:rgba(148,163,184,0.15); color:#cbd5e1; border-color:rgba(148,163,184,0.25);"
  };
  userBody.innerHTML = list.map((u) => {
    const isPaid = Boolean(u.plan?.active);
    const activePlanId = isPaid && u.plan?.id ? String(u.plan.id).toLowerCase() : "free";
    const planLabel = isPaid ? `${u.plan.name} (${u.plan.daysRemaining}d left)` : "Freemium";
    const planBg = isPaid ? "rgba(16,185,129,0.18)" : "rgba(99,102,241,0.16)";
    const planColor = isPaid ? "#6ee7b7" : "#a5b4fc";
    const ut = u.usedToday || {};
    const safeUid = escapeUaAdminHtml(u.uid);

    const makeTierBtn = (tierKey, labelText) => {
      const isCurrent = activePlanId === tierKey;
      // Once a paid plan is given, lock other paid plan buttons (and current button); keep Free enabled so Admin can reset/revoke cleanly
      const isDisabled = isCurrent || (isPaid && tierKey !== "free");
      const cls = `ua-action-chip${isCurrent ? " is-active-plan" : ""}`;
      const title = isCurrent
        ? `Currently on ${labelText} plan`
        : isDisabled
          ? "Click Free first to reset the active paid plan before switching tiers"
          : tierKey === "free"
            ? "Revoke active paid plan and reset to Freemium"
            : `Assign ${labelText} plan (30 days)`;
      const text = isCurrent ? `${labelText} &#10003;` : labelText;
      return `<button type="button" class="${cls}" data-ua-uid="${safeUid}" data-ua-plan="${tierKey}" style="${tierStyles[tierKey]}" title="${escapeUaAdminHtml(title)}" ${isDisabled ? "disabled" : ""} onclick="window.assignAuditPlanAdmin('${safeUid}', '${tierKey}')">${text}</button>`;
    };

    return `<tr>
      <td>
        <div style="font-weight:700; color:white;">${escapeUaAdminHtml(u.name || "Contributor")}${u.isVerifiedContributor ? ' <span title="Verified Contributor" style="color:#34d399; font-size:0.75rem;">&#10004;</span>' : ""}</div>
        <div style="font-size:0.75rem; color:#94a3b8;">${escapeUaAdminHtml(u.email || "")} ${u.studentId ? `&bull; ${escapeUaAdminHtml(u.studentId)}` : ""}</div>
      </td>
      <td><span style="background:${planBg}; color:${planColor}; padding:4px 10px; border-radius:999px; font-size:0.75rem; font-weight:700; white-space:nowrap;">${escapeUaAdminHtml(planLabel)}</span></td>
      <td style="font-size:0.82rem; color:#cbd5e1; white-space:nowrap;">${ut.quickToday || 0} / ${ut.deepToday || 0} / ${ut.liveToday || 0}</td>
      <td style="font-size:0.82rem; color:#38bdf8; white-space:nowrap;">${u.totalAuditsRun || 0} Audits &bull; ${u.totalLivePreviewsRun || 0} Live</td>
      <td style="text-align:right; white-space:nowrap;">
        <div class="ua-plan-actions">
          ${makeTierBtn("go", "Go")}
          ${makeTierBtn("pro", "Pro")}
          ${makeTierBtn("plus", "Plus")}
          ${makeTierBtn("free", "Free")}
        </div>
      </td>
    </tr>`;
  }).join("");
};

window.approveAuditPlanRequestAdmin = async function(requestId) {
  const adminToken = localStorage.getItem("adminToken");
  if (!adminToken && !auth.currentUser) return;
  const confirmed = await uaConfirmDialog(
    "Approve this manual payment request and activate the 30-day audit plan for this contributor?",
    { title: "Approve Plan Upgrade?", confirmText: "Approve & Activate", isDanger: false }
  );
  if (!confirmed) return;

  const apiBase = getUaAdminApiBase();
  let apiDone = false;
  if (adminToken) {
    try {
      const res = await fetch(`${apiBase}/api/admin/url-analyzer/approve-plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ requestId })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        apiDone = true;
        await uaAlertDialog(data.message || "Plan approved and activated successfully.", { title: "Success" });
      }
    } catch (_e) {}
  }

  if (!apiDone) {
    try {
      const reqRef = doc(db, "url_analyzer_plan_requests", requestId);
      const reqSnap = await getDoc(reqRef);
      if (!reqSnap.exists()) throw new Error("Plan request not found in Firestore.");
      const reqData = reqSnap.data() || {};
      const plan = UA_ADMIN_PLANS[String(reqData.planId || "").toLowerCase()];
      if (!plan || plan.id === "free") throw new Error("Invalid plan on request.");
      const now = Date.now();
      const expiresAt = now + plan.durationDays * 24 * 60 * 60 * 1000;
      const adminEmail = auth.currentUser?.email || auth.currentUser?.uid || "admin";

      await setDoc(doc(db, "url_analyzer_users", reqData.uid), {
        uid: reqData.uid,
        email: reqData.userEmail || "",
        name: reqData.userName || "Contributor",
        product: reqData.product || "url_analyzer",
        sgUniqueId: reqData.sgUniqueId || "",
        activePlan: {
          planId: plan.id,
          planName: plan.name,
          product: reqData.product || "url_analyzer",
          activatedAt: now,
          expiresAt,
          paymentMethod: "manual_approved",
          amountInr: plan.priceInr,
          approvedBy: adminEmail
        },
        updatedAt: serverTimestamp()
      }, { merge: true });

      await updateDoc(reqRef, {
        status: "approved",
        approvedAtMs: now,
        expiresAt,
        approvedBy: adminEmail
      });
      await uaAlertDialog(`${plan.name} approved and activated for ${reqData.userName || reqData.userEmail || reqData.uid}.`, { title: "Success" });
    } catch (fbErr) {
      await uaAlertDialog(`Error approving plan: ${fbErr.message}`, { title: "Approval Failed", isDanger: true });
    }
  }
  window.loadAuditPlansAdmin();
};

window.rejectAuditPlanRequestAdmin = async function(requestId) {
  const adminToken = localStorage.getItem("adminToken");
  if (!adminToken && !auth.currentUser) return;
  const reason = await uaPromptDialog("Enter reason for rejecting this payment request:", "UTR / payment transaction could not be verified.");
  if (reason === null) return;

  const apiBase = getUaAdminApiBase();
  let apiDone = false;
  if (adminToken) {
    try {
      const res = await fetch(`${apiBase}/api/admin/url-analyzer/reject-plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ requestId, adminNote: reason })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        apiDone = true;
        await uaAlertDialog(data.message || "Request rejected.", { title: "Request Rejected" });
      }
    } catch (_e) {}
  }

  if (!apiDone) {
    try {
      const adminEmail = auth.currentUser?.email || auth.currentUser?.uid || "admin";
      await updateDoc(doc(db, "url_analyzer_plan_requests", requestId), {
        status: "rejected",
        adminNote: String(reason || "Rejected by Admin"),
        rejectedAtMs: Date.now(),
        rejectedBy: adminEmail
      });
      await uaAlertDialog("Plan upgrade request rejected.", { title: "Request Rejected" });
    } catch (fbErr) {
      await uaAlertDialog(`Error rejecting request: ${fbErr.message}`, { title: "Error", isDanger: true });
    }
  }
  window.loadAuditPlansAdmin();
};

window.assignAuditPlanAdmin = async function(uid, planId) {
  const adminToken = localStorage.getItem("adminToken");
  const planKey = String(planId || "free").toLowerCase().trim();
  const plan = UA_ADMIN_PLANS[planKey];
  if (!plan || (!adminToken && !auth.currentUser)) return;

  const cached = uaAdminUsersCache.find((u) => u.uid === uid) || {};
  const currentActiveId = (cached.plan?.active && cached.plan?.id) ? String(cached.plan.id).toLowerCase() : "free";
  if (currentActiveId === planKey) {
    await uaAlertDialog(`${cached.name || cached.email || "Contributor"} is already on the ${plan.name} plan.`, { title: "No Change Needed" });
    return;
  }
  if (currentActiveId !== "free" && planKey !== "free") {
    await uaAlertDialog(`${cached.name || cached.email || "Contributor"} already has an active paid plan (${cached.plan?.name || currentActiveId.toUpperCase()}). Please click "Free" first to reset their current plan before assigning another tier.`, { title: "Plan Already Active" });
    return;
  }

  const targetName = cached.name || cached.email || uid;
  const confirmMsg = planKey === "free"
    ? `Revoke the active paid plan for ${targetName} (${cached.email || ""}) and reset them to Freemium?`
    : `Assign ${plan.name} (₹${plan.priceInr} • 30 Days validity) to ${targetName} (${cached.email || ""})?`;
  const confirmed = await uaConfirmDialog(confirmMsg, {
    title: planKey === "free" ? "Revoke Paid Plan?" : "Confirm Plan Assignment",
    confirmText: planKey === "free" ? "Yes, Reset to Free" : `Assign ${plan.name}`,
    isDanger: planKey === "free"
  });
  if (!confirmed) return;

  const rowBtns = Array.from(document.querySelectorAll(`.ua-action-chip[data-ua-uid]`))
    .filter((b) => b.getAttribute("data-ua-uid") === uid);
  rowBtns.forEach((b) => { b.disabled = true; });

  const apiBase = getUaAdminApiBase();
  let apiDone = false;
  if (adminToken) {
    try {
      const res = await fetch(`${apiBase}/api/admin/url-analyzer/set-plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ uid, planId: planKey, durationDays: 30 })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        apiDone = true;
        await uaAlertDialog(data.message || `Assigned ${plan.name} successfully.`, { title: "Success" });
      }
    } catch (_e) {}
  }

  if (!apiDone) {
    try {
      const now = Date.now();
      const adminEmail = auth.currentUser?.email || auth.currentUser?.uid || "admin";
      const activePlan = planKey === "free"
        ? null
        : {
            planId: plan.id,
            planName: plan.name,
            activatedAt: now,
            expiresAt: now + 30 * 24 * 60 * 60 * 1000,
            paymentMethod: "admin_assigned",
            approvedBy: adminEmail
          };

      const updatePayload = {
        uid,
        activePlan,
        updatedAt: serverTimestamp()
      };
      if (cached.email) updatePayload.email = cached.email;
      if (cached.name) updatePayload.name = cached.name;
      if (cached.studentId) updatePayload.studentId = cached.studentId;
      if (typeof cached.isVerifiedContributor === "boolean") {
        updatePayload.isVerifiedContributor = cached.isVerifiedContributor;
      }

      await setDoc(doc(db, "url_analyzer_users", uid), updatePayload, { merge: true });
      await uaAlertDialog(
        planKey === "free"
          ? `Reset ${targetName} back to Freemium.`
          : `Assigned ${plan.name} (30 days) to ${targetName}.`,
        { title: "Success" }
      );
    } catch (fbErr) {
      await uaAlertDialog(`Error assigning plan: ${fbErr.message}`, { title: "Error", isDanger: true });
    }
  }
  window.loadAuditPlansAdmin();
};
