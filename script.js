// ==========================================
// KONFIGURASI BACKEND (set window.OS_GAS_URL di luar Git / env)
// ==========================================
const currentGasUrl = (window.OS_GAS_URL || "").trim();

let appData = {
  wilayah: [],
  aktivitas: [],
  penyapaan: [],
  presensi: []
};

let isAdmin = sessionStorage.getItem("os_admin_auth") === "true";
let adminSessionSecret = sessionStorage.getItem("os_admin_secret") || "";
let activeActivityIdForPresensi = null;
let deferredPwaPrompt = null;

const fallbackWilayah = [
  { Desa: "Banjarharjo", Kelompok: "Mojotelu Timur" }, { Desa: "Banjarharjo", Kelompok: "Mojotelu Barat" }, { Desa: "Banjarharjo", Kelompok: "Babatok Selatan" }, { Desa: "Banjarharjo", Kelompok: "Babatok Utara" }, { Desa: "Banjarharjo", Kelompok: "Manggal Barat" }, { Desa: "Banjarharjo", Kelompok: "Manggal Utara" }, { Desa: "Banjarharjo", Kelompok: "Manggal Timur" }, { Desa: "Banjarharjo", Kelompok: "Mirukun" }, { Desa: "Banjarharjo", Kelompok: "Karangmanis" }, { Desa: "Banjarharjo", Kelompok: "Sumberan" }, { Desa: "Banjarharjo", Kelompok: "Jatiarum" },
  { Desa: "Kaling", Kelompok: "Sarirejo" }, { Desa: "Kaling", Kelompok: "Alastuwo" }, { Desa: "Kaling", Kelompok: "Ngemplak" }, { Desa: "Kaling", Kelompok: "Kaling" }, { Desa: "Kaling", Kelompok: "Kauman" }, { Desa: "Kaling", Kelompok: "Celengan" }, { Desa: "Kaling", Kelompok: "Gulunan" }, { Desa: "Kaling", Kelompok: "Pandeyan" }, { Desa: "Kaling", Kelompok: "Suruh 1" }, { Desa: "Kaling", Kelompok: "Suruh 2" }, { Desa: "Kaling", Kelompok: "Kalijirak" },
  { Desa: "Karangmojo", Kelompok: "Karangmojo Timur" }, { Desa: "Karangmojo", Kelompok: "Karangmojo Barat" }, { Desa: "Karangmojo", Kelompok: "Karangmojo Utara" }, { Desa: "Karangmojo", Kelompok: "Jongkang" }, { Desa: "Karangmojo", Kelompok: "Ngamban Timur" }, { Desa: "Karangmojo", Kelompok: "Ngamban Barat" }, { Desa: "Karangmojo", Kelompok: "Sawahan" }, { Desa: "Karangmojo", Kelompok: "Tegalarum" }, { Desa: "Karangmojo", Kelompok: "Kodokan" }, { Desa: "Karangmojo", Kelompok: "Kranggan" }, { Desa: "Karangmojo", Kelompok: "Jetis" }, { Desa: "Karangmojo", Kelompok: "Dawan" },
  { Desa: "Jaten", Kelompok: "Celep" }, { Desa: "Jaten", Kelompok: "Bulu Utara" }, { Desa: "Jaten", Kelompok: "Bulu Selatan 1" }, { Desa: "Jaten", Kelompok: "Bulu Selatan 2" }, { Desa: "Jaten", Kelompok: "Jatimalang" }, { Desa: "Jaten", Kelompok: "Sapen" }, { Desa: "Jaten", Kelompok: "Ngiri Barat" }, { Desa: "Jaten", Kelompok: "Ngiri Timur" }, { Desa: "Jaten", Kelompok: "Ngiri Utara" }, { Desa: "Jaten", Kelompok: "Karangsono" }, { Desa: "Jaten", Kelompok: "Jumok 1" }, { Desa: "Jaten", Kelompok: "Jumok 2" }
];

function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDateIndo(dateStr) {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString("id-ID", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}

document.addEventListener("DOMContentLoaded", () => {
  initAdminAccessTriggers();
  updateAuthUI();
  loadAppData();

  const todayStr = new Date().toISOString().split("T")[0];
  const dateInput = document.getElementById("penyapaanTanggal");
  if (dateInput && !dateInput.value) {
    dateInput.value = todayStr;
    dateInput.addEventListener("change", renderPenyapaan);
  }
  const nameInput = document.getElementById("penyapaanKegiatanNama");
  if (nameInput) nameInput.addEventListener("input", renderPenyapaan);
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
async function loadAppData() {
  const loadingEl = document.getElementById("loadingIndicator");
  const loadingText = document.getElementById("loadingText");
  loadingEl.classList.remove("hidden");
  loadingText.textContent = "Memuat data dari Google Apps Script...";

  if (!currentGasUrl) {
    loadingText.textContent = "URL GAS belum diatur (window.OS_GAS_URL). Menggunakan data wilayah lokal.";
    appData.wilayah = fallbackWilayah;
    setTimeout(() => loadingEl.classList.add("hidden"), 900);
    renderAllTabs();
    return;
  }

  try {
    const response = await fetch(currentGasUrl + "?action=getAllData");
    const json = await response.json();
    appData.wilayah = json.wilayah?.length ? json.wilayah : fallbackWilayah;
    appData.aktivitas = json.aktivitas || [];
    appData.penyapaan = json.penyapaan || [];
    appData.presensi = json.presensi || [];
    loadingEl.classList.add("hidden");
    renderAllTabs();
  } catch (err) {
    console.error("Gagal memuat data:", err);
    loadingText.textContent = "Gagal terhubung ke GAS. Menggunakan data wilayah lokal.";
    appData.wilayah = fallbackWilayah;
    setTimeout(() => loadingEl.classList.add("hidden"), 1500);
    renderAllTabs();
  }
}

async function callGasBackend(payload) {
  if (!currentGasUrl) {
    throw new Error("URL backend belum dikonfigurasi.");
  }
  const body = Object.assign({}, payload);
  if (payload.action !== "verifyAdmin" && adminSessionSecret) {
    body.adminPassword = adminSessionSecret;
  }
  const response = await fetch(currentGasUrl, {
    method: "POST",
    body: JSON.stringify(body)
  });
  return response.json();
}

// ==========================================
// NAVIGASI & ADMIN AUTH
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
    if (e.ctrlKey && e.altKey && e.key.toLowerCase() === "m") {
      e.preventDefault();
      openAdminModal();
    }
  });
}

function openAdminModal() {
  if (isAdmin) return alert("Anda sudah masuk sebagai Admin.");
  document.getElementById("adminLoginModal").classList.remove("hidden");
  const input = document.getElementById("adminPasswordInput");
  input.value = "";
  input.focus();
}

function closeAdminModal() {
  document.getElementById("adminLoginModal").classList.add("hidden");
}

async function verifyAdminLogin() {
  const pass = document.getElementById("adminPasswordInput").value;
  if (!pass) return;
  try {
    const res = await callGasBackend({ action: "verifyAdmin", password: pass });
    if (res && res.valid === true) {
      isAdmin = true;
      adminSessionSecret = pass;
      sessionStorage.setItem("os_admin_auth", "true");
      sessionStorage.setItem("os_admin_secret", pass);
      closeAdminModal();
      updateAuthUI();
      alert("Berhasil masuk sebagai Admin!");
    } else {
      alert("Sandi admin salah atau belum dikonfigurasi di server.");
    }
  } catch (e) {
    alert("Gagal memverifikasi admin: " + (e.message || "koneksi gagal."));
  }
}

function logoutAdmin() {
  isAdmin = false;
  adminSessionSecret = "";
  sessionStorage.removeItem("os_admin_auth");
  sessionStorage.removeItem("os_admin_secret");
  updateAuthUI();
  switchTab("beranda");
  alert("Keluar dari Mode Admin.");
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
    <article class="activity-card" onclick="openPresensiModal('${escapeHtml(act.Id)}', '${escapeHtml(act.NamaKegiatan)}')">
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
  document.getElementById("actDate").value = new Date().toISOString().split("T")[0];
  document.getElementById("actMateri").value = "";
  document.getElementById("actPenyampai").value = "";
}

function closeActivityModal() {
  document.getElementById("activityModal").classList.add("hidden");
}

async function saveNewActivity() {
  const namaKegiatan = document.getElementById("actName").value.trim();
  const tanggal = document.getElementById("actDate").value;
  const materi = document.getElementById("actMateri").value.trim();
  const penyampai = document.getElementById("actPenyampai").value.trim();

  if (!namaKegiatan || !tanggal) return alert("Nama kegiatan dan tanggal wajib diisi!");
  try {
    const res = await callGasBackend({ action: "saveActivity", namaKegiatan, tanggal, materi, penyampai });
    if (res.status !== "success") return alert(res.message || "Gagal menyimpan kegiatan.");
    appData.aktivitas.push({ Id: res.id || ("ACT_" + Date.now()), NamaKegiatan: namaKegiatan, Tanggal: tanggal, Materi: materi, Penyampai: penyampai });
    closeActivityModal();
    renderBeranda();
    if (isAdmin) populateEvaluasiFilters();
    alert("Kegiatan berhasil dibuat!");
  } catch (e) {
    alert("Gagal menyimpan kegiatan: " + e.message);
  }
}

function openPresensiModal(activityId, activityName) {
  activeActivityIdForPresensi = activityId;
  document.getElementById("presensiModalTitle").textContent = `Presensi: ${activityName}`;
  const desaSet = [...new Set(appData.wilayah.map(w => w.Desa))];
  document.getElementById("presensiDesaSelect").innerHTML = desaSet.map(d => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join("");
  onPresensiDesaChange();
  document.getElementById("presensiModal").classList.remove("hidden");
}

function closePresensiModal() {
  document.getElementById("presensiModal").classList.add("hidden");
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
    hadirPutra: parseInt(document.getElementById("inputHadirPutra").value, 10) || 0,
    izinPutra: parseInt(document.getElementById("inputIzinPutra").value, 10) || 0,
    alfaPutra: parseInt(document.getElementById("inputAlfaPutra").value, 10) || 0,
    hadirPutri: parseInt(document.getElementById("inputHadirPutri").value, 10) || 0,
    izinPutri: parseInt(document.getElementById("inputIzinPutri").value, 10) || 0,
    alfaPutri: parseInt(document.getElementById("inputAlfaPutri").value, 10) || 0,
    keterangan: document.getElementById("inputKeterangan").value.trim()
  };

  try {
    const res = await callGasBackend(payload);
    if (res.status !== "success") return alert(res.message || "Gagal menyimpan presensi.");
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
    alert("Data presensi berhasil disimpan / diperbarui!");
  } catch (e) {
    alert("Gagal menyimpan presensi: " + e.message);
  }
}

// ==========================================
// MODUL 2: PENYAPAAN
// ==========================================
function renderPenyapaan() {
  const container = document.getElementById("penyapaanGridContainer");
  if (!container) return;

  const currentNamaKegiatan = document.getElementById("penyapaanKegiatanNama")?.value.trim() || "";
  const currentTanggal = document.getElementById("penyapaanTanggal")?.value || new Date().toISOString().split("T")[0];

  const currentDaySapaMap = {};
  const freqMap = {};
  appData.penyapaan.forEach(p => {
    const d = p.Desa || p.desa;
    const k = p.Kelompok || p.kelompok;
    const s = p.Status || p.status;
    if (s === "Sapa") freqMap[`${d}_${k}`] = (freqMap[`${d}_${k}`] || 0) + 1;
    if ((p.NamaKegiatan || p.namaKegiatan || "").trim() === currentNamaKegiatan && (p.Tanggal || p.tanggal || "").trim() === currentTanggal) {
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
  if (!isAdmin) return alert("Akses ditolak! Hanya Admin yang dapat mengirim penyapaan.");
  const namaKegiatan = document.getElementById("penyapaanKegiatanNama").value.trim();
  const tanggal = document.getElementById("penyapaanTanggal").value;
  if (!namaKegiatan || !tanggal) return alert("Mohon isi Nama Kegiatan dan Tanggal terlebih dahulu!");

  const items = [...document.querySelectorAll(".sapa-radio:checked")].map(r => ({
    desa: r.getAttribute("data-desa"),
    kelompok: r.getAttribute("data-kelompok"),
    status: r.value,
    tanggal,
    namaKegiatan
  }));

  try {
    const res = await callGasBackend({ action: "savePenyapaan", namaKegiatan, tanggal, items });
    if (res.status !== "success") return alert(res.message || "Gagal menyimpan penyapaan.");
    items.forEach(item => {
      const idx = appData.penyapaan.findIndex(p =>
        (p.NamaKegiatan || p.namaKegiatan || "").trim() === namaKegiatan &&
        (p.Tanggal || p.tanggal || "").trim() === tanggal &&
        (p.Desa || p.desa) === item.desa &&
        (p.Kelompok || p.kelompok) === item.kelompok
      );
      if (item.status === "Sapa") {
        if (idx > -1) appData.penyapaan[idx].Status = "Sapa";
        else appData.penyapaan.push(item);
      } else if (idx > -1) {
        appData.penyapaan.splice(idx, 1);
      }
    });
    renderPenyapaan();
    renderRekap();
    if (isAdmin) { populateEvaluasiFilters(); renderEvaluasi(); }
    alert("Data penyapaan berhasil disimpan!");
  } catch (e) {
    alert("Gagal menyimpan penyapaan: " + e.message);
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
    const rawDate = p.Tanggal || p.tanggal || "-";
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
    actFilter.value = val;
  }
  if (desaFilter) {
    const val = desaFilter.value;
    const desaSet = [...new Set(appData.wilayah.map(w => w.Desa))];
    desaFilter.innerHTML = `<option value="ALL">Semua Desa</option>` + desaSet.map(d => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join("");
    desaFilter.value = val;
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