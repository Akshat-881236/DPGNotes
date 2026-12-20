import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField
} from "https://www.gstatic.com/firebasejs/12.13.0/firebase-firestore.js";

const dpgConfig = {
  apiKey: "AIzaSyClhxuoGf7ELHD0srUBUPyQM6_CvYNafIE",
  authDomain: "dpgnotes.firebaseapp.com",
  projectId: "dpgnotes",
  storageBucket: "dpgnotes.firebasestorage.app",
  messagingSenderId: "910494426039",
  appId: "1:910494426039:web:adeae5315caaf846c43e32"
};
const app = getApps().find(a => a.name === "dpgnotes") || initializeApp(dpgConfig, "dpgnotes");
const auth = getAuth(app);
const db = getFirestore(app);

const DIGIINDIA_WEB_BASE = "https://digiindia-studentcollaboration.web.app";
const DIGIINDIA_API_BASES = [
  "https://digiindia-student-innovation-platform-2.onrender.com/api/v1",
  "https://digiindia-student-platform.onrender.com/api/v1"
];
const DIGI_TOKEN_STORAGE_KEY = "dpg_digiindia_token_v1";

async function digiApiFetch(path, options = {}) {
  let lastErr = null;
  for (const base of DIGIINDIA_API_BASES) {
    try {
      const res = await fetch(`${base}${path}`, options);
      const data = await res.json().catch(() => ({}));
      if (res.ok) return data;
      if (res.status === 404 || res.status >= 500) {
        lastErr = new Error(data.detail || `Status ${res.status}`);
        continue;
      }
      throw new Error(data.detail || `Request failed (${res.status})`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("DigiIndia API unreachable.");
}

function norm(val) {
  return String(val || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function showMsg(msg) {
  if (typeof window.showToast === "function") {
    window.showToast(msg);
  } else {
    alert(msg);
  }
}

function renderStatus(uData) {
  const badge = document.getElementById("dpgDigiIndiaStatusBadge");
  const meta = document.getElementById("dpgDigiIndiaMeta");
  const btnLink = document.getElementById("btnLinkDigiIndiaFromDpg");
  const btnUnlink = document.getElementById("btnUnlinkDigiIndiaFromDpg");
  if (!badge || !meta || !btnLink || !btnUnlink) return;

  if (uData && uData.linkedDigiIndiaUid) {
    badge.textContent = "Linked";
    badge.style.background = "rgba(16,185,129,0.2)";
    badge.style.color = "#10b981";
    meta.style.display = "block";
    meta.innerHTML = `SPN: <strong>${uData.linkedDigiIndiaSpn || "-"}</strong> | Email: ${uData.linkedDigiIndiaEmail || uData.email || ""}<br>UID: <code>${uData.linkedDigiIndiaUid}</code>`;
    btnLink.style.display = "none";
    btnUnlink.style.display = "inline-block";
  } else {
    badge.textContent = "Not Linked";
    badge.style.background = "rgba(148,163,184,0.2)";
    badge.style.color = "inherit";
    meta.style.display = "none";
    btnLink.style.display = "inline-block";
    btnUnlink.style.display = "none";
  }
}

function openDigiIndiaSsoPopup() {
  return new Promise((resolve, reject) => {
    const url = `${DIGIINDIA_WEB_BASE}/sso-bridge.html?sso_app=dpgnotes&sso_origin=${encodeURIComponent(window.location.origin)}`;
    const popup = window.open(url, "dpg_digiindia_sso", "width=480,height=640,resizable=yes,scrollbars=yes");
    if (!popup) {
      reject(new Error("Popup blocked. Please allow popups for DigiIndia SSO."));
      return;
    }
    let settled = false;
    const allowed = [
      "https://digiindia-studentcollaboration.web.app",
      "https://digiindia-studentcollaboration.firebaseapp.com",
      "http://localhost:5000",
      "http://127.0.0.1:5000",
      "http://localhost:8000",
      "http://127.0.0.1:8000"
    ];
    const cleanup = () => {
      window.removeEventListener("message", onMsg);
      clearInterval(timer);
    };
    const onMsg = (ev) => {
      if (!allowed.includes(ev.origin)) return;
      if (ev.data?.type !== "DIGIINDIA_SSO_TOKEN") return;
      settled = true;
      cleanup();
      try { popup.close(); } catch {}
      resolve(ev.data);
    };
    window.addEventListener("message", onMsg);
    const timer = setInterval(() => {
      if (popup.closed && !settled) {
        cleanup();
        reject(new Error("DigiIndia SSO window was closed."));
      }
    }, 500);
  });
}

async function handleLinkFromDpg() {
  const user = auth.currentUser;
  if (!user) {
    showMsg("Please sign in to DPGNotes first.");
    return;
  }

  try {
    const userRef = doc(db, "users", user.uid);
    const snap = await getDoc(userRef);
    const dpgData = snap.exists() ? snap.data() : {};

    const role = norm(dpgData.userType || "student");
    const status = norm(dpgData.status || "active");
    if (role === "faculty" || role === "teacher" || role === "staff" || role === "professor" || (role && role !== "student")) {
      throw new Error("Faculty/Teacher DPGNotes accounts cannot be linked with DigiIndia. Only Student accounts are allowed.");
    }
    if (status === "suspended" || status === "blocked" || status === "disabled") {
      throw new Error("Your DPGNotes account is currently suspended or disabled.");
    }
    if (dpgData.linkedDigiIndiaUid) {
      throw new Error("This DPGNotes account is already linked to a DigiIndia account.");
    }

    const digi = await openDigiIndiaSsoPopup();
    if (norm(digi.verificationStatus) !== "verified") {
      throw new Error("Your DigiIndia Student account must be Verified before linking.");
    }
    if (norm(digi.email) !== norm(dpgData.email || user.email)) {
      throw new Error(`Email mismatch: DigiIndia (${digi.email}) must match DPGNotes (${dpgData.email || user.email}).`);
    }

    const existingDpg = digi.linkedAccounts?.dpgnotes;
    if (existingDpg?.linked && existingDpg.dpgUid && existingDpg.dpgUid !== user.uid) {
      throw new Error("This DigiIndia account is already linked to another DPGNotes account.");
    }

    const p = digi.profile || {};
    const dpgCollege = dpgData.collegeName || dpgData.universityName || "";
    const dpgName = dpgData.name || user.displayName || "";
    if (norm(p.fullName) && norm(dpgName) && norm(p.fullName) !== norm(dpgName)) {
      throw new Error(`Full Name mismatch: DigiIndia ('${p.fullName || ""}') vs DPGNotes ('${dpgName}').`);
    }
    if (norm(p.college) && norm(dpgCollege) && norm(p.college) !== norm(dpgCollege)) {
      throw new Error(`College/University mismatch: DigiIndia ('${p.college || ""}') vs DPGNotes ('${dpgCollege}').`);
    }
    if (norm(p.course) && norm(dpgData.course) && norm(p.course) !== norm(dpgData.course)) {
      throw new Error(`Course mismatch: DigiIndia ('${p.course || ""}') vs DPGNotes ('${dpgData.course || ""}').`);
    }
    if (p.graduationYear && dpgData.graduationYear && norm(p.graduationYear) !== norm(dpgData.graduationYear)) {
      throw new Error(`Graduation Year mismatch: DigiIndia ('${p.graduationYear}') vs DPGNotes ('${dpgData.graduationYear}').`);
    }

    await digiApiFetch("/students/ecosystem-links/dpgnotes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${digi.token}`
      },
      body: JSON.stringify({
        dpgUid: user.uid,
        email: dpgData.email || user.email,
        name: dpgData.name || user.displayName || "",
        userType: "Student",
        isContributor: true,
        isVerified: true,
        collegeName: dpgCollege,
        course: dpgData.course || "",
        graduationYear: dpgData.graduationYear || "",
        studentId: dpgData.studentId || dpgData.studentIdOrEmployeeId || "",
        profilePic: dpgData.profilePic || user.photoURL || "",
        dpgCoins: Number(dpgData.dpgCoins || 0)
      })
    });

    localStorage.setItem(DIGI_TOKEN_STORAGE_KEY, digi.token);
    const nowIso = new Date().toISOString();
    await updateDoc(userRef, {
      linkedDigiIndiaUid: digi.uid,
      linkedDigiIndiaSpn: digi.spn || "",
      linkedDigiIndiaEmail: digi.email,
      digiIndiaLinkedAt: nowIso
    });
    await setDoc(doc(db, "digiindia_links", user.uid), {
      dpgUid: user.uid,
      digiIndiaUid: digi.uid,
      digiIndiaSpn: digi.spn || "",
      email: digi.email,
      linkedAt: nowIso
    }, { merge: true });

    renderStatus({
      ...dpgData,
      linkedDigiIndiaUid: digi.uid,
      linkedDigiIndiaSpn: digi.spn,
      linkedDigiIndiaEmail: digi.email
    });
    showMsg("DigiIndia Student account linked successfully!");
  } catch (err) {
    showMsg(err.message || "Failed to link DigiIndia account.");
  }
}

async function handleUnlinkFromDpg() {
  const user = auth.currentUser;
  if (!user) return;
  try {
    let digiToken = localStorage.getItem(DIGI_TOKEN_STORAGE_KEY) || "";
    if (!digiToken) {
      try {
        const digi = await openDigiIndiaSsoPopup();
        digiToken = digi?.token || "";
      } catch {}
    }
    if (digiToken) {
      await digiApiFetch("/students/ecosystem-links/dpgnotes", {
        method: "DELETE",
        headers: { "Authorization": `Bearer ${digiToken}` }
      }).catch(() => {});
    }
    await updateDoc(doc(db, "users", user.uid), {
      linkedDigiIndiaUid: deleteField(),
      linkedDigiIndiaSpn: deleteField(),
      linkedDigiIndiaEmail: deleteField(),
      digiIndiaLinkedAt: deleteField()
    });
    await deleteDoc(doc(db, "digiindia_links", user.uid)).catch(() => {});
    localStorage.removeItem(DIGI_TOKEN_STORAGE_KEY);
    renderStatus({});
    showMsg("DigiIndia account unlinked.");
  } catch (err) {
    showMsg(err.message || "Failed to unlink DigiIndia.");
  }
}

onAuthStateChanged(auth, async (user) => {
  if (!user) return;
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    renderStatus(snap.exists() ? snap.data() : {});
  } catch {}

  // Auto-open parameterized tab/action when redirected from DigiIndia Resource MGMT
  try {
    const params = new URLSearchParams(window.location.search);
    const targetTab = params.get("tab");
    if (targetTab) {
      const btn = document.querySelector(`.tab-btn[data-target="${targetTab}"]`);
      if (btn) btn.click();
    }
  } catch {}
});

document.getElementById("btnLinkDigiIndiaFromDpg")?.addEventListener("click", handleLinkFromDpg);
document.getElementById("btnUnlinkDigiIndiaFromDpg")?.addEventListener("click", handleUnlinkFromDpg);
