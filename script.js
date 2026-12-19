// ==========================================
// KONFIGURASI BACKEND
// Tempel URL Web App Apps Script (.../exec) di DEFAULT_GAS_URL
// agar bisa langsung di-upload ke GitHub. Aman selama Code.gs
// memakai salted SHA-256 + rate limit + session token (bukan password di JS).
// ==========================================
const DEFAULT_GAS_URL = "https://script.google.com/macros/s/AKfycbwVzxWCcI_8AQpne71WhEr4ioY5RT6o3AdPvd-Sx2ChFBd47hne_yc2KiOhhLA2nVCq/exec";
const GAS_URL_STORAGE_KEY = "os_gas_url";
const ADMIN_AUTH_SESSION_KEY = "os_admin_auth";
const ADMIN_TOKEN_SESSION_KEY = "os_admin_token";

function readStoredGasUrl() {
  try {
    return (localStorage.getItem(GAS_URL_STORAGE_KEY) || "").trim();
  } catch (_) {
    return "";
  }
}

let currentGasUrl = (readStoredGasUrl() || window.OS_GAS_URL || DEFAULT_GAS_URL || "").trim();
if (currentGasUrl) {
  window.OS_GAS_URL = currentGasUrl;
}

let appData = {
  wilayah: [],
  aktivitas: [],
  penyapaan: [],
  presensi: []
};

let adminSessionToken = sessionStorage.getItem(ADMIN_TOKEN_SESSION_KEY) || "";
let isAdmin = sessionStorage.getItem(ADMIN_AUTH_SESSION_KEY) === "true" && Boolean(adminSessionToken);
let activeActivityIdForPresensi = null;
let deferredPwaPrompt = null;
let toastTimer = null;

const fallbackWilayah = [
  { Desa: "Banjarharjo", Kelompok: "Mojotelu Timur" }, { Desa: "Banjarharjo", Kelompok: "Mojotelu Barat" }, { Desa: "Banjarharjo", Kelompok: "Babatok Selatan" }, { Desa: "Banjarharjo", Kelompok: "Babatok Utara" }, { Desa: "Banjarharjo", Kelompok: "Manggal Barat" }, { Desa: "Banjarharjo", Kelompok: "Manggal Utara" }, { Desa: "Banjarharjo", Kelompok: "Manggal Timur" }, { Desa: "Banjarharjo", Kelompok: "Mirukun" }, { Desa: "Banjarharjo", Kelompok: "Karangmanis" }, { Desa: "Banjarharjo", Kelompok: "Sumberan" }, { Desa: "Banjarharjo", Kelompok: "Jatiarum" },
  { Desa: "Kaling", Kelompok: "Sarirejo" }, { Desa: "Kaling", Kelompok: "Alastuwo" }, { Desa: "Kaling", Kelompok: "Ngemplak" }, { Desa: "Kaling", Kelompok: "Kaling" }, { Desa: "Kaling", Kelompok: "Kauman" }, { Desa: "Kaling", Kelompok: "Celengan" }, { Desa: "Kaling", Kelompok: "Gulunan" }, { Desa: "Kaling", Kelompok: "Pandeyan" }, { Desa: "Kaling", Kelompok: "Suruh 1" }, { Desa: "Kaling", Kelompok: "Suruh 2" }, { Desa: "Kaling", Kelompok: "Kalijirak" },
  { Desa: "Karangmojo", Kelompok: "Karangmojo Timur" }, { Desa: "Karangmojo", Kelompok: "Karangmojo Barat" }, { Desa: "Karangmojo", Kelompok: "Karangmojo Utara" }, { Desa: "Karangmojo", Kelompok: "Jongkang" }, { Desa: "Karangmojo", Kelompok: "Ngamban Timur" }, { Desa: "Karangmojo", Kelompok: "Ngamban Barat" }, { Desa: "Karangmojo", Kelompok: "Sawahan" }, { Desa: "Karangmojo", Kelompok: "Tegalarum" }, { Desa: "Karangmojo", Kelompok: "Kodokan" }, { Desa: "Karangmojo", Kelompok: "Kranggan" }, { Desa: "Karangmojo", Kelompok: "Jetis" }, { Desa: "Karangmojo", Kelompok: "Dawan" },
  { Desa: "Jaten", Kelompok: "Celep" }, { Desa: "Jaten", Kelompok: "Bulu Utara" }, { Desa: "Jaten", Kelompok: "Bulu Selatan 1" }, { Desa: "Jaten", Kelompok: "Bulu Selatan 2" }, { Desa: "Jaten", Kelompok: "Jatimalang" }, { Desa: "Jaten", Kelompok: "Sapen" }, { Desa: "Jaten", Kelompok: "Ngiri Barat" }, { Desa: "Jaten", Kelompok: "Ngiri Timur" }, { Desa: "Jaten", Kelompok: "Ngiri Utara" }, { Desa: "Jaten", Kelompok: "Karangsono" }, { Desa: "Jaten", Kelompok: "Jumok 1" }, { Desa: "Jaten", Kelompok: "Jumok 2" }
];

// ==========================================
// UTILITAS (TANGGAL LOKAL WIB, VALIDASI URL, ESCAPE)
// ==========================================
function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeDateKey(value) {
  if (!value) return "";
  return String(value).split("T")[0].trim();
}

function parseDateLocal(dateStr) {
  const normalized = normalizeDateKey(dateStr);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  return new Date(dateStr);
}

function formatDateIndo(dateStr) {
  if (!dateStr) return "-";
  const d = parseDateLocal(dateStr);
  if (isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString("id-ID", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}

function validateGasUrl(rawUrl) {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) {
    return { valid: true, url: "", isEmpty: true };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (_) {
    return { valid: false, message: "Format URL tidak valid. Gunakan URL http:// atau https:// lengkap." };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, message: "URL harus diawali https:// atau http://." };
  }
  const isGasHost =
    parsed.hostname === "script.google.com" ||
    parsed.hostname === "script.googleusercontent.com";
  if (isGasHost && !parsed.pathname.endsWith("/exec")) {
    return {
      valid: false,
      message: "URL Google Apps Script Web App harus berakhiran /exec (bukan /dev atau /edit)."
    };
  }
  return { valid: true, url: parsed.toString(), isEmpty: false };
}

function syncGasUrlRuntime(url) {
  const clean = String(url || "").trim();
  try {
    if (clean) {
      localStorage.setItem(GAS_URL_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(GAS_URL_STORAGE_KEY);
    }
  } catch (_) {
    // Abaikan jika storage diblokir browser
  }
  const effectiveUrl = (clean || DEFAULT_GAS_URL || "").trim();
  currentGasUrl = effectiveUrl;
  window.OS_GAS_URL = effectiveUrl;
  return effectiveUrl;
}

function showToast(message, type = "info") {
  const el = document.getElementById("toastBanner");
  if (!el) return;
  el.textContent = message;
  el.className = "toast" + (type === "success" ? " toast--success" : type === "error" ? " toast--error" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add("hidden");
  }, 3200);
}

function setAdminModalNotice(message, type = "info") {
  const el = document.getElementById("adminModalNotice");
  if (!el) return;
  if (!message) {
    el.className = "modal__notice hidden";
    el.textContent = "";
    return;
  }
  el.textContent = message;
  el.className = `modal__notice modal__notice--${type}`;
}

function setAdminButtonsBusy(busy) {
  ["btnVerifyAdmin", "btnSaveGasUrl", "btnResetGasUrl"].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = busy;
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initAdminAccessTriggers();
  updateAuthUI();
  loadAppData();

  const todayStr = getLocalDateString();
  const dateInput = document.getElementById("penyapaanTanggal");
  if (dateInput && !dateInput.value) {
    dateInput.value = todayStr;
    dateInput.addEventListener("change", renderPenyapaan);
  }
  const nameInput = document.getElementById("penyapaanKegiatanNama");
  if (nameInput) nameInput.addEventListener("input", renderPenyapaan);

  const adminForm = document.getElementById("adminLoginForm");
  if (adminForm) {
    adminForm.addEventListener("submit", e => {
      e.preventDefault();
      verifyAdminLogin();
    });
  }

  document.getElementById("adminLoginModal")?.addEventListener("click", e => {
    if (e.target.id === "adminLoginModal") closeAdminModal();
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      closeAdminModal();
      closeActivityModal();
      closePresensiModal();
    }
  });
});

// PWA Install & Service Worker
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  deferredPwaPrompt = e;
  document.getElementById("btnInstallPwa")?.classList.remove("hidden");
});

async function installPwaApp() {
  if (!deferredPwaPrompt) return;
  deferredPwaPrompt.prompt();
  await deferredPwaPrompt.userChoice;
  deferredPwaPrompt = null;
  document.getElementById("btnInstallPwa")?.classList.add("hidden");
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

// ==========================================
// KONEKSI BACKEND
// ==========================================
async function loadAppData(overrideUrl) {
  const targetUrl = (overrideUrl !== undefined ? overrideUrl : (currentGasUrl || window.OS_GAS_URL || "")).trim();
  const loadingEl = document.getElementById("loadingIndicator");
  const loadingText = document.getElementById("loadingText");
  const loadingIcon = document.getElementById("loadingIcon");

  loadingEl.classList.remove("hidden");
  loadingIcon?.classList.add("fa-spin");
  loadingText.textContent = "Memuat data dari Google Apps Script...";

  if (!targetUrl) {
    loadingIcon?.classList.remove("fa-spin");
    loadingText.textContent = "Mode wilayah lokal aktif (URL GAS belum diatur). Ketuk logo 5x atau Ctrl+M untuk menghubungkan.";
    appData = {
      wilayah: fallbackWilayah,
      aktivitas: [],
      penyapaan: [],
      presensi: []
    };
    renderAllTabs();
    setTimeout(() => loadingEl.classList.add("hidden"), 2200);
    return;
  }

  try {
    const sep = targetUrl.includes("?") ? "&" : "?";
    const response = await fetch(`${targetUrl}${sep}action=getAllData`, {
      method: "GET",
      cache: "no-store"
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const json = await response.json();
    appData.wilayah = json.wilayah?.length ? json.wilayah : fallbackWilayah;
    appData.aktivitas = Array.isArray(json.aktivitas) ? json.aktivitas : [];
    appData.penyapaan = Array.isArray(json.penyapaan) ? json.penyapaan : [];
    appData.presensi = Array.isArray(json.presensi) ? json.presensi : [];
    loadingEl.classList.add("hidden");
    renderAllTabs();
  } catch (err) {
    console.error("Gagal memuat data:", err);
    loadingIcon?.classList.remove("fa-spin");
    loadingText.textContent = "Gagal terhubung ke GAS. Menggunakan data wilayah lokal.";
    appData.wilayah = fallbackWilayah;
    renderAllTabs();
    setTimeout(() => loadingEl.classList.add("hidden"), 2500);
  }
}

async function callGasBackend(payload, overrideUrl) {
  const targetUrl = (overrideUrl !== undefined ? overrideUrl : (currentGasUrl || window.OS_GAS_URL || DEFAULT_GAS_URL || "")).trim();
  if (!targetUrl) {
    throw new Error("URL backend belum dikonfigurasi.");
  }
  const body = Object.assign({}, payload);
  if (payload.action !== "verifyAdmin" && adminSessionToken) {
    body.token = adminSessionToken;
  }
  const response = await fetch(targetUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    throw new Error(`Respons server gagal (HTTP ${response.status}).`);
  }
  const rawText = await response.text();
  let json;
  try {
    json = JSON.parse(rawText);
  } catch (_) {
    throw new Error("Respons backend bukan JSON valid. Pastikan URL berakhiran /exec dan akses Web App diatur publik.");
  }
  if (json && json.code === "UNAUTHORIZED") {
    handleSessionExpired(json.message);
  }
  return json;
}

function handleSessionExpired(message) {
  isAdmin = false;
  adminSessionToken = "";
  sessionStorage.removeItem(ADMIN_AUTH_SESSION_KEY);
  sessionStorage.removeItem(ADMIN_TOKEN_SESSION_KEY);
  updateAuthUI();
  switchTab("beranda");
  showToast(message || "Sesi admin kedaluwarsa. Silakan login ulang.", "error");
  openAdminModal();
}

// ==========================================
// NAVIGASI & ADMIN AUTH (5x klik / Ctrl+M / Ctrl+Alt+M)
// ==========================================
function switchTab(tabId) {
  document.querySelectorAll(".tab-content").forEach(el => el.classList.add("hidden"));
  document.getElementById(`tab-${tabId}`)?.classList.remove("hidden");

  document.querySelectorAll(".tab-btn").forEach(btn => btn.classList.remove("is-active"));
  document.querySelector(`[data-tab="${tabId}"]`)?.classList.add("is-active");
}

function initAdminAccessTriggers() {
  let clickCount = 0;
  let clickTimer = null;
  document.getElementById("logoContainer")?.addEventListener("click", () => {
    clickCount++;
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => { clickCount = 0; }, 1500);
    if (clickCount >= 5) {
      clickCount = 0;
      openAdminModal();
    }
  });

  document.addEventListener("keydown", e => {
    if (e.repeat) return;
    // Dukung Ctrl+M dan Ctrl+Alt+M
    if (e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === "m") {
      e.preventDefault();
      openAdminModal();
    }
  });
}

function openAdminModal() {
  const modal = document.getElementById("adminLoginModal");
  if (!modal) return;
  modal.classList.remove("hidden");

  const urlInput = document.getElementById("adminGasUrlInput");
  const passInput = document.getElementById("adminPasswordInput");
  if (urlInput) urlInput.value = currentGasUrl || "";
  if (passInput) passInput.value = "";

  if (isAdmin) {
    setAdminModalNotice("Anda sudah masuk sebagai Admin. Anda tetap dapat memperbarui atau mereset URL GAS.", "success");
  } else if (currentGasUrl) {
    setAdminModalNotice("URL tersimpan terdeteksi. Masukkan sandi admin untuk masuk, atau ubah/reset URL di atas.", "info");
  } else {
    setAdminModalNotice("", "info");
  }

  if (urlInput && !urlInput.value) {
    urlInput.focus();
  } else if (passInput) {
    passInput.focus();
  }
}

function closeAdminModal() {
  document.getElementById("adminLoginModal")?.classList.add("hidden");
  setAdminModalNotice("", "info");
}

async function saveGasUrlOnly() {
  const urlInput = document.getElementById("adminGasUrlInput");
  const validation = validateGasUrl(urlInput?.value || "");
  if (!validation.valid) {
    setAdminModalNotice(validation.message, "error");
    urlInput?.focus();
    return;
  }

  const effectiveUrl = syncGasUrlRuntime(validation.url);
  if (urlInput) urlInput.value = effectiveUrl;

  setAdminButtonsBusy(true);
  try {
    await loadAppData(effectiveUrl);
    const msg = !effectiveUrl
      ? "URL dikosongkan. Kembali ke mode wilayah lokal."
      : validation.isEmpty
        ? "Override dihapus. Kembali ke URL bawaan GitHub (DEFAULT_GAS_URL)."
        : "URL Apps Script disimpan & data dimuat ulang.";
    setAdminModalNotice(msg, "success");
    showToast(msg, "success");
  } finally {
    setAdminButtonsBusy(false);
  }
}

async function resetGasUrl() {
  const urlInput = document.getElementById("adminGasUrlInput");
  const effectiveUrl = syncGasUrlRuntime("");
  if (urlInput) urlInput.value = effectiveUrl;
  setAdminButtonsBusy(true);
  try {
    await loadAppData(effectiveUrl);
    const msg = effectiveUrl
      ? "Override dihapus. Kembali ke URL bawaan GitHub (DEFAULT_GAS_URL)."
      : "URL tersimpan dihapus. Aplikasi kembali ke mode wilayah lokal.";
    setAdminModalNotice(msg, "info");
    showToast(msg, "info");
  } finally {
    setAdminButtonsBusy(false);
  }
}

async function verifyAdminLogin() {
  const urlInput = document.getElementById("adminGasUrlInput");
  const passInput = document.getElementById("adminPasswordInput");
  const rawUrl = (urlInput?.value || "").trim();
  const pass = (passInput?.value || "").trim();

  // Validasi format URL sebelum verifikasi (pakai URL baru jika diisi, atau fallback ke tersimpan)
  const validation = validateGasUrl(rawUrl || currentGasUrl);
  if (!validation.valid) {
    setAdminModalNotice(validation.message, "error");
    urlInput?.focus();
    return;
  }

  const targetUrl = validation.url;
  if (!targetUrl) {
    setAdminModalNotice("Isi URL Google Apps Script Web App (.../exec) terlebih dahulu.", "error");
    urlInput?.focus();
    return;
  }

  if (!pass) {
    setAdminModalNotice("Masukkan sandi / kode admin.", "error");
    passInput?.focus();
    return;
  }

  setAdminButtonsBusy(true);
  setAdminModalNotice("Memverifikasi sandi admin ke backend...", "info");

  try {
    // Verifikasi memakai URL baru SEBELUM menyimpan ke localStorage / sessionStorage
    const res = await callGasBackend({ action: "verifyAdmin", password: pass }, targetUrl);
    const isOk = Boolean(res && (res.valid === true || res.isValid === true) && res.token);
    if (isOk) {
      syncGasUrlRuntime(targetUrl);
      isAdmin = true;
      adminSessionToken = String(res.token);
      sessionStorage.setItem(ADMIN_AUTH_SESSION_KEY, "true");
      sessionStorage.setItem(ADMIN_TOKEN_SESSION_KEY, adminSessionToken);

      closeAdminModal();
      updateAuthUI();
      await loadAppData(targetUrl);
      showToast("Berhasil masuk sebagai Admin (sesi token aktif).", "success");
    } else {
      setAdminModalNotice((res && res.message) || "Sandi admin salah atau belum dikonfigurasi di server.", "error");
    }
  } catch (e) {
    setAdminModalNotice("Gagal memverifikasi admin: " + (e.message || "koneksi gagal."), "error");
  } finally {
    setAdminButtonsBusy(false);
  }
}

function logoutAdmin() {
  const tokenToRevoke = adminSessionToken;
  const targetUrl = currentGasUrl;
  isAdmin = false;
  adminSessionToken = "";
  sessionStorage.removeItem(ADMIN_AUTH_SESSION_KEY);
  sessionStorage.removeItem(ADMIN_TOKEN_SESSION_KEY);
  updateAuthUI();
  switchTab("beranda");
  showToast("Keluar dari Mode Admin.", "info");
  if (tokenToRevoke && targetUrl) {
    fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "logoutAdmin", token: tokenToRevoke })
    }).catch(() => {});
  }
}

function updateAuthUI() {
  const roleBadge = document.getElementById("roleBadge");
  const btnLogout = document.getElementById("btnLogout");
  const tabEvaluasi = document.getElementById("tabEvaluasiBtn");
  const adminActionContainer = document.getElementById("adminActionContainer");
  const penyapaanSubmitContainer = document.getElementById("penyapaanSubmitContainer");

  if (isAdmin) {
    roleBadge.innerHTML = '<i class="fa-solid fa-shield-halved"></i> Mode Admin';
    roleBadge.className = "badge badge--admin";
    btnLogout.classList.remove("hidden");
    tabEvaluasi.classList.remove("hidden");
    adminActionContainer?.classList.remove("hidden");
    penyapaanSubmitContainer?.classList.remove("hidden");
  } else {
    roleBadge.innerHTML = '<i class="fa-solid fa-eye"></i> Mode Publik';
    roleBadge.className = "badge badge--viewer";
    btnLogout.classList.add("hidden");
    tabEvaluasi.classList.add("hidden");
    adminActionContainer?.classList.add("hidden");
    penyapaanSubmitContainer?.classList.add("hidden");
  }
  renderAllTabs();
}

function renderAllTabs() {
  renderBeranda();
  renderPenyapaan();
  renderRekap();
  if (isAdmin) {
    populateEvaluasiFilters();
    renderEvaluasi();
  }
}

// ==========================================
// MODUL 1: BERANDA & PRESENSI
// ==========================================
function renderBeranda() {
  const container = document.getElementById("activityListContainer");
  if (!container) return;

  if (!appData.aktivitas.length) {
    container.innerHTML = `
      <div class="empty-state">
        <i class="fa-solid fa-calendar-xmark fa-2x"></i>
        <p>Belum ada jadwal kegiatan yang dibuat.</p>
      </div>`;
    return;
  }

  container.innerHTML = appData.aktivitas.map(act => `
    <article class="activity-card" onclick="openPresensiModal('${escapeHtml(act.Id)}')">
      <div>
        <div class="activity-card__top">
          <span class="date-pill">${escapeHtml(formatDateIndo(act.Tanggal))}</span>
          <i class="fa-solid fa-chevron-right"></i>
        </div>
        <h3 class="activity-card__title">${escapeHtml(act.NamaKegiatan)}</h3>
        <p class="activity-card__meta"><i class="fa-solid fa-book"></i> Materi: ${escapeHtml(act.Materi || "-")}</p>
      </div>
      <div class="activity-card__footer">
        <span><i class="fa-solid fa-user-tie"></i> ${escapeHtml(act.Penyampai || "-")}</span>
        <span class="text-emerald">Isi Presensi &rarr;</span>
      </div>
    </article>
  `).join("");
}

function openActivityModal() {
  document.getElementById("activityModal").classList.remove("hidden");
  document.getElementById("actName").value = "";
  document.getElementById("actDate").value = getLocalDateString();
  document.getElementById("actMateri").value = "";
  document.getElementById("actPenyampai").value = "";
}

function closeActivityModal() {
  document.getElementById("activityModal")?.classList.add("hidden");
}

async function saveNewActivity() {
  const namaKegiatan = document.getElementById("actName").value.trim();
  const tanggal = document.getElementById("actDate").value;
  const materi = document.getElementById("actMateri").value.trim();
  const penyampai = document.getElementById("actPenyampai").value.trim();

  if (!namaKegiatan || !tanggal) return showToast("Nama kegiatan dan tanggal wajib diisi!", "error");
  try {
    const res = await callGasBackend({ action: "saveActivity", namaKegiatan, tanggal, materi, penyampai });
    if (res.status !== "success") return showToast(res.message || "Gagal menyimpan kegiatan.", "error");
    appData.aktivitas.push({
      Id: res.id || ("ACT_" + Date.now()),
      NamaKegiatan: namaKegiatan,
      Tanggal: tanggal,
      Materi: materi,
      Penyampai: penyampai
    });
    closeActivityModal();
    renderBeranda();
    if (isAdmin) populateEvaluasiFilters();
    showToast("Kegiatan berhasil dibuat!", "success");
  } catch (e) {
    showToast("Gagal menyimpan kegiatan: " + e.message, "error");
  }
}

function openPresensiModal(activityId) {
  const activity = appData.aktivitas.find(a => String(a.Id) === String(activityId));
  activeActivityIdForPresensi = activityId;
  document.getElementById("presensiModalTitle").textContent = `Presensi: ${activity ? activity.NamaKegiatan : activityId}`;
  const desaSet = [...new Set(appData.wilayah.map(w => w.Desa))];
  document.getElementById("presensiDesaSelect").innerHTML = desaSet.map(d => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join("");
  onPresensiDesaChange();
  document.getElementById("presensiModal").classList.remove("hidden");
}

function closePresensiModal() {
  document.getElementById("presensiModal")?.classList.add("hidden");
  activeActivityIdForPresensi = null;
}

function onPresensiDesaChange() {
  const selectedDesa = document.getElementById("presensiDesaSelect").value;
  const kelList = appData.wilayah.filter(w => w.Desa === selectedDesa);
  document.getElementById("presensiKelompokSelect").innerHTML = kelList.map(k => `<option value="${escapeHtml(k.Kelompok)}">${escapeHtml(k.Kelompok)}</option>`).join("");
  onPresensiKelompokChange();
}

function onPresensiKelompokChange() {
  const desa = document.getElementById("presensiDesaSelect").value;
  const kelompok = document.getElementById("presensiKelompokSelect").value;
  const existing = appData.presensi.find(p => p.ActivityId === activeActivityIdForPresensi && p.Desa === desa && p.Kelompok === kelompok);
  const notice = document.getElementById("existingStatusNotice");

  notice.classList.toggle("hidden", !existing);
  document.getElementById("inputHadirPutra").value = existing ? (existing.HadirPutra ?? "") : "";
  document.getElementById("inputIzinPutra").value = existing ? (existing.IzinPutra ?? "") : "";
  document.getElementById("inputAlfaPutra").value = existing ? (existing.AlfaPutra ?? "") : "";
  document.getElementById("inputHadirPutri").value = existing ? (existing.HadirPutri ?? "") : "";
  document.getElementById("inputIzinPutri").value = existing ? (existing.IzinPutri ?? "") : "";
  document.getElementById("inputAlfaPutri").value = existing ? (existing.AlfaPutri ?? "") : "";
  document.getElementById("inputKeterangan").value = existing ? (existing.Keterangan ?? "") : "";
}

async function submitPresensiData() {
  if (!activeActivityIdForPresensi) return;
  const desa = document.getElementById("presensiDesaSelect").value;
  const kelompok = document.getElementById("presensiKelompokSelect").value;
  const payload = {
    action: "savePresensi",
    activityId: activeActivityIdForPresensi,
    desa,
    kelompok,
    hadirPutra: Math.max(0, parseInt(document.getElementById("inputHadirPutra").value, 10) || 0),
    izinPutra: Math.max(0, parseInt(document.getElementById("inputIzinPutra").value, 10) || 0),
    alfaPutra: Math.max(0, parseInt(document.getElementById("inputAlfaPutra").value, 10) || 0),
    hadirPutri: Math.max(0, parseInt(document.getElementById("inputHadirPutri").value, 10) || 0),
    izinPutri: Math.max(0, parseInt(document.getElementById("inputIzinPutri").value, 10) || 0),
    alfaPutri: Math.max(0, parseInt(document.getElementById("inputAlfaPutri").value, 10) || 0),
    keterangan: document.getElementById("inputKeterangan").value.trim()
  };

  try {
    const res = await callGasBackend(payload);
    if (res.status !== "success") return showToast(res.message || "Gagal menyimpan presensi.", "error");
    const record = {
      ActivityId: activeActivityIdForPresensi, Desa: desa, Kelompok: kelompok,
      HadirPutra: payload.hadirPutra, IzinPutra: payload.izinPutra, AlfaPutra: payload.alfaPutra,
      HadirPutri: payload.hadirPutri, IzinPutri: payload.izinPutri, AlfaPutri: payload.alfaPutri,
      Keterangan: payload.keterangan
    };
    const idx = appData.presensi.findIndex(p => p.ActivityId === activeActivityIdForPresensi && p.Desa === desa && p.Kelompok === kelompok);
    if (idx > -1) appData.presensi[idx] = record;
    else appData.presensi.push(record);
    closePresensiModal();
    renderRekap();
    if (isAdmin) renderEvaluasi();
    showToast("Data presensi berhasil disimpan / diperbarui!", "success");
  } catch (e) {
    showToast("Gagal menyimpan presensi: " + e.message, "error");
  }
}

// ==========================================
// MODUL 2: PENYAPAAN
// ==========================================
function renderPenyapaan() {
  const container = document.getElementById("penyapaanGridContainer");
  if (!container) return;

  const currentNamaKegiatan = document.getElementById("penyapaanKegiatanNama")?.value.trim() || "";
  const currentTanggal = document.getElementById("penyapaanTanggal")?.value || getLocalDateString();

  const currentDaySapaMap = {};
  const freqMap = {};
  appData.penyapaan.forEach(p => {
    const d = p.Desa || p.desa;
    const k = p.Kelompok || p.kelompok;
    const s = p.Status || p.status;
    if (s === "Sapa") freqMap[`${d}_${k}`] = (freqMap[`${d}_${k}`] || 0) + 1;
    if (
      (p.NamaKegiatan || p.namaKegiatan || "").trim() === currentNamaKegiatan &&
      normalizeDateKey(p.Tanggal || p.tanggal) === currentTanggal
    ) {
      currentDaySapaMap[`${d}_${k}`] = s;
    }
  });

  const desaList = [...new Set(appData.wilayah.map(w => w.Desa))];
  container.innerHTML = desaList.map(desa => {
    const sortedKel = [...appData.wilayah.filter(w => w.Desa === desa)].sort((a, b) => {
      const ca = freqMap[`${desa}_${a.Kelompok}`] || 0;
      const cb = freqMap[`${desa}_${b.Kelompok}`] || 0;
      return ca !== cb ? ca - cb : a.Kelompok.localeCompare(b.Kelompok);
    });
    const recSet = new Set(sortedKel.slice(0, 4).map(k => k.Kelompok));

    return `
      <div class="panel section-stack">
        <div class="panel--header">
          <h3 class="section-title">${escapeHtml(desa)}</h3>
          <span class="chip">4 Rekomendasi Teratas</span>
        </div>
        <div class="grid grid--penyapaan">
          ${sortedKel.map(k => {
            const key = `${desa}_${k.Kelompok}`;
            const count = freqMap[key] || 0;
            const isSapa = (currentDaySapaMap[key] || "Belum Sapa") === "Sapa";
            const isRec = recSet.has(k.Kelompok);
            return `
              <div class="sapa-card ${isRec ? "sapa-card--rec" : ""}">
                <div class="sapa-card__top">
                  <strong>${escapeHtml(k.Kelompok)}</strong>
                  <div class="sapa-count"><small>Disapa</small><strong>${count}x</strong></div>
                </div>
                <div class="sapa-card__actions">
                  <div class="radio-group">
                    <label><input type="radio" name="sapa_${escapeHtml(key)}" value="Sapa" class="sapa-radio" data-desa="${escapeHtml(desa)}" data-kelompok="${escapeHtml(k.Kelompok)}" ${isSapa ? "checked" : ""} ${!isAdmin ? "disabled" : ""}> Sapa</label>
                    <label><input type="radio" name="sapa_${escapeHtml(key)}" value="Belum Sapa" class="sapa-radio" data-desa="${escapeHtml(desa)}" data-kelompok="${escapeHtml(k.Kelompok)}" ${!isSapa ? "checked" : ""} ${!isAdmin ? "disabled" : ""}> Belum</label>
                  </div>
                  <span class="chip">${isSapa ? "Tersimpan" : "Belum"}</span>
                </div>
              </div>`;
          }).join("")}
        </div>
      </div>`;
  }).join("");
}

async function submitPenyapaanData() {
  if (!isAdmin) return showToast("Akses ditolak! Hanya Admin yang dapat mengirim penyapaan.", "error");
  const namaKegiatan = document.getElementById("penyapaanKegiatanNama").value.trim();
  const tanggal = document.getElementById("penyapaanTanggal").value;
  if (!namaKegiatan || !tanggal) return showToast("Mohon isi Nama Kegiatan dan Tanggal terlebih dahulu!", "error");

  const items = [...document.querySelectorAll(".sapa-radio:checked")].map(r => ({
    desa: r.getAttribute("data-desa"),
    kelompok: r.getAttribute("data-kelompok"),
    status: r.value,
    tanggal,
    namaKegiatan
  }));

  try {
    const res = await callGasBackend({ action: "savePenyapaan", namaKegiatan, tanggal, items });
    if (res.status !== "success") return showToast(res.message || "Gagal menyimpan penyapaan.", "error");
    items.forEach(item => {
      const idx = appData.penyapaan.findIndex(p =>
        (p.NamaKegiatan || p.namaKegiatan || "").trim() === namaKegiatan &&
        normalizeDateKey(p.Tanggal || p.tanggal) === tanggal &&
        (p.Desa || p.desa) === item.desa &&
        (p.Kelompok || p.kelompok) === item.kelompok
      );
      if (item.status === "Sapa") {
        if (idx > -1) appData.penyapaan[idx].Status = "Sapa";
        else appData.penyapaan.push({
          NamaKegiatan: namaKegiatan,
          Tanggal: tanggal,
          Desa: item.desa,
          Kelompok: item.kelompok,
          Status: "Sapa"
        });
      } else if (idx > -1) {
        appData.penyapaan.splice(idx, 1);
      }
    });
    renderPenyapaan();
    renderRekap();
    if (isAdmin) { populateEvaluasiFilters(); renderEvaluasi(); }
    showToast("Data penyapaan berhasil disimpan!", "success");
  } catch (e) {
    showToast("Gagal menyimpan penyapaan: " + e.message, "error");
  }
}

// ==========================================
// MODUL 3: REKAP HARIAN
// ==========================================
function renderRekap() {
  const container = document.getElementById("rekapContainer");
  if (!container) return;

  const sessionMap = {};
  appData.penyapaan.forEach(p => {
    const kegiatanName = p.NamaKegiatan || p.namaKegiatan || "Kegiatan Penyapaan Umum";
    const rawDate = normalizeDateKey(p.Tanggal || p.tanggal) || "-";
    const key = `${kegiatanName}___${rawDate}`;
    if (!sessionMap[key]) sessionMap[key] = { namaKegiatan: kegiatanName, tanggal: rawDate, disapaList: [] };
    if ((p.Status || p.status) === "Sapa") {
      sessionMap[key].disapaList.push({ desa: p.Desa || p.desa, kelompok: p.Kelompok || p.kelompok });
    }
  });

  const sessions = Object.values(sessionMap);
  if (!sessions.length) {
    container.innerHTML = `<div class="empty-state"><p>Belum ada rekapitulasi penyapaan harian.</p></div>`;
    return;
  }

  container.innerHTML = sessions.map(sess => {
    const perDesa = {};
    sess.disapaList.forEach(item => {
      if (item.desa) {
        perDesa[item.desa] = perDesa[item.desa] || [];
        perDesa[item.desa].push(item.kelompok);
      }
    });
    return `
      <div class="panel section-stack">
        <div class="panel--header">
          <div>
            <h3 class="section-title">${escapeHtml(sess.namaKegiatan)}</h3>
            <p class="section-subtitle">${escapeHtml(formatDateIndo(sess.tanggal))}</p>
          </div>
          <span class="chip">Total Disapa: ${sess.disapaList.length} Kelompok</span>
        </div>
        ${Object.entries(perDesa).map(([desa, kels]) => `
          <div>
            <h4 class="alert__title">${escapeHtml(desa)}</h4>
            <div class="chip-wrap">${kels.map(k => `<span class="chip">${escapeHtml(k)}</span>`).join("")}</div>
          </div>
        `).join("")}
      </div>`;
  }).join("");
}

// ==========================================
// MODUL 4: EVALUASI (ADMIN)
// ==========================================
function populateEvaluasiFilters() {
  const actFilter = document.getElementById("evaluasiActivityFilter");
  const desaFilter = document.getElementById("evaluasiDesaFilter");
  if (actFilter) {
    const val = actFilter.value;
    actFilter.innerHTML = `<option value="ALL">Semua Kegiatan</option>` + appData.aktivitas.map(a => `<option value="${escapeHtml(a.Id)}">${escapeHtml(a.NamaKegiatan)} (${escapeHtml(formatDateIndo(a.Tanggal))})</option>`).join("");
    actFilter.value = val || "ALL";
  }
  if (desaFilter) {
    const val = desaFilter.value;
    const desaSet = [...new Set(appData.wilayah.map(w => w.Desa))];
    desaFilter.innerHTML = `<option value="ALL">Semua Desa</option>` + desaSet.map(d => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join("");
    desaFilter.value = val || "ALL";
  }
}

function renderEvaluasi() {
  const tbody = document.getElementById("evaluasiTableBody");
  if (!tbody) return;

  const filterActivityId = document.getElementById("evaluasiActivityFilter")?.value || "ALL";
  const filterDesa = document.getElementById("evaluasiDesaFilter")?.value || "ALL";
  const missingWrapper = document.getElementById("missingPresensiWrapper");
  const missingTitle = document.getElementById("missingPresensiTitle");
  const missingList = document.getElementById("missingPresensiList");
  missingWrapper?.classList.remove("hidden");

  if (filterActivityId !== "ALL") {
    const filled = new Set(appData.presensi.filter(pr => (pr.ActivityId || pr.activityId) === filterActivityId).map(pr => `${pr.Desa || pr.desa}_${pr.Kelompok || pr.kelompok}`));
    const unfulfilled = appData.wilayah.filter(w => !filled.has(`${w.Desa}_${w.Kelompok}`));
    if (unfulfilled.length) {
      missingTitle.textContent = `Kelompok Belum Mengisi Presensi (${unfulfilled.length} Kelompok):`;
      missingList.innerHTML = unfulfilled.map(u => `<span class="chip chip--amber">${escapeHtml(u.Desa)} - ${escapeHtml(u.Kelompok)}</span>`).join("");
    } else {
      missingTitle.textContent = "Status Presensi Kegiatan: Lengkap (0 Belum Absen)";
      missingList.innerHTML = `<span class="chip">Semua kelompok telah mengisi presensi.</span>`;
    }
  } else {
    missingTitle.textContent = "Pilih Kegiatan Khusus untuk melihat kelompok yang belum mengisi presensi.";
    missingList.innerHTML = "";
  }

  const freqMap = {};
  appData.penyapaan.forEach(p => {
    if ((p.Status || p.status) === "Sapa") {
      const key = `${p.Desa || p.desa}_${p.Kelompok || p.kelompok}`;
      freqMap[key] = (freqMap[key] || 0) + 1;
    }
  });

  const filteredPresensi = filterActivityId === "ALL" ? appData.presensi : appData.presensi.filter(pr => (pr.ActivityId || pr.activityId) === filterActivityId);
  const presensiMap = {};
  filteredPresensi.forEach(pr => {
    const key = `${pr.Desa || pr.desa}_${pr.Kelompok || pr.kelompok}`;
    presensiMap[key] = presensiMap[key] || { hadirPa: 0, izinPa: 0, alfaPa: 0, hadirPi: 0, izinPi: 0, alfaPi: 0 };
    presensiMap[key].hadirPa += parseInt(pr.HadirPutra ?? pr.hadirPutra ?? 0, 10) || 0;
    presensiMap[key].izinPa += parseInt(pr.IzinPutra ?? pr.izinPutra ?? 0, 10) || 0;
    presensiMap[key].alfaPa += parseInt(pr.AlfaPutra ?? pr.alfaPutra ?? 0, 10) || 0;
    presensiMap[key].hadirPi += parseInt(pr.HadirPutri ?? pr.hadirPutri ?? 0, 10) || 0;
    presensiMap[key].izinPi += parseInt(pr.IzinPutri ?? pr.izinPutri ?? 0, 10) || 0;
    presensiMap[key].alfaPi += parseInt(pr.AlfaPutri ?? pr.alfaPutri ?? 0, 10) || 0;
  });

  const displayed = filterDesa === "ALL" ? appData.wilayah : appData.wilayah.filter(w => w.Desa === filterDesa);
  let sumH = 0, sumI = 0, sumA = 0;

  tbody.innerHTML = displayed.map((w, idx) => {
    const key = `${w.Desa}_${w.Kelompok}`;
    const p = presensiMap[key] || { hadirPa: 0, izinPa: 0, alfaPa: 0, hadirPi: 0, izinPi: 0, alfaPi: 0 };
    const rowTotal = p.hadirPa + p.izinPa + p.alfaPa + p.hadirPi + p.izinPi + p.alfaPi;
    sumH += p.hadirPa + p.hadirPi;
    sumI += p.izinPa + p.izinPi;
    sumA += p.alfaPa + p.alfaPi;
    return `
      <tr>
        <td class="text-center">${idx + 1}</td>
        <td>${escapeHtml(w.Desa)}</td>
        <td>${escapeHtml(w.Kelompok)}</td>
        <td class="text-center">${freqMap[key] || 0}x</td>
        <td class="text-center">${p.hadirPa} / ${p.hadirPi}</td>
        <td class="text-center">${p.izinPa} / ${p.izinPi}</td>
        <td class="text-center">${p.alfaPa} / ${p.alfaPi}</td>
        <td class="text-center"><strong>${rowTotal}</strong></td>
      </tr>`;
  }).join("");

  document.getElementById("summaryTotalHadir").textContent = sumH;
  document.getElementById("summaryTotalIzin").textContent = sumI;
  document.getElementById("summaryTotalAlfa").textContent = sumA;
  document.getElementById("summaryJumlahTotal").textContent = sumH + sumI + sumA;
}
