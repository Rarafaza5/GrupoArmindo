import {
  db,
  DB_PATHS,
  REG_DEADLINE_MS,
  CANCEL_DEADLINE_MS,
  EVENT_START_MS,
  getServerNow,
  onConnectionChange,
  normalizeName,
  formatDateTimePT,
  escapeHtml,
  getFirebaseErrorMessage,
  ref,
  onValue,
  set,
  update,
  remove,
  push,
  serverTimestamp
} from "./firebase-config.js";
import { DEFAULT_TERMS, isSafeUrl } from "./terms-config.js";
import { initGoldParticles } from "./particles.js";

const ADMIN_PIN = "2026";
const SESSION_KEY = "aa26_admin_unlocked";

const els = {
  pinScreen: document.getElementById("pin-screen"),
  pinForm: document.getElementById("pin-form"),
  pinInput: document.getElementById("pin-input"),
  adminApp: document.getElementById("admin-app"),

  connDot: document.getElementById("admin-conn-dot"),
  connLabel: document.getElementById("admin-conn-label"),
  phaseLabel: document.getElementById("admin-phase-label"),

  exportCsvBtn: document.getElementById("export-csv-btn"),
  logoutBtn: document.getElementById("logout-btn"),

  kpiConfirmed: document.getElementById("kpi-confirmed"),
  kpiCancelled: document.getElementById("kpi-cancelled"),
  kpiTotal: document.getElementById("kpi-total"),

  searchInput: document.getElementById("admin-search"),
  filterPills: document.querySelectorAll(".filter-pill"),
  tableBody: document.getElementById("guest-table-body"),

  manualAddForm: document.getElementById("manual-add-form"),
  manualName: document.getElementById("manual-name"),
  manualTerms: document.getElementById("manual-terms"),
  manualAddBtn: document.getElementById("manual-add-btn"),

  termsSettingsForm: document.getElementById("terms-settings-form"),
  termsUrl: document.getElementById("terms-url"),
  termsVersion: document.getElementById("terms-version"),
  termsText: document.getElementById("terms-text"),
  saveTermsBtn: document.getElementById("save-terms-btn"),
  resetTermsBtn: document.getElementById("reset-terms-btn"),

  toastContainer: document.getElementById("toast-container")
};

let allGuests = [];
let activeFilter = "all";
let searchQuery = "";
let unsubscribeGuests = null;
let unsubscribeSettings = null;

function showToast(message, type = "info") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  els.toastContainer.appendChild(el);
  window.setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateY(6px)";
    el.style.transition = "opacity 0.2s ease, transform 0.2s ease";
    window.setTimeout(() => el.remove(), 220);
  }, 3600);
}

function updatePhaseLabel() {
  const now = getServerNow();
  if (now <= REG_DEADLINE_MS) {
    els.phaseLabel.textContent = "Inscrições até 31/01/2027 · Cancelamentos até 08/02/2027";
  } else if (now <= CANCEL_DEADLINE_MS) {
    els.phaseLabel.textContent = "Inscrições encerradas · Cancelamentos até 08/02/2027";
  } else if (now < EVENT_START_MS) {
    els.phaseLabel.textContent = "Lista finalizada · Gala em 13/02/2027 às 21h00";
  } else {
    els.phaseLabel.textContent = "Armindo Awards 2026 — Evento em curso / concluído";
  }
}

/* ─── PIN ─── */
function unlockAdmin() {
  els.pinScreen.classList.add("hidden");
  els.adminApp.classList.remove("hidden");
  window.sessionStorage.setItem(SESSION_KEY, "1");
  startListeners();
}

function lockAdmin() {
  window.sessionStorage.removeItem(SESSION_KEY);
  if (unsubscribeGuests) {
    unsubscribeGuests();
    unsubscribeGuests = null;
  }
  if (unsubscribeSettings) {
    unsubscribeSettings();
    unsubscribeSettings = null;
  }
  els.adminApp.classList.add("hidden");
  els.pinScreen.classList.remove("hidden");
  els.pinInput.value = "";
}

els.pinForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (els.pinInput.value.trim() === ADMIN_PIN) {
    unlockAdmin();
    showToast("Acesso autorizado.", "success");
  } else {
    showToast("PIN incorreto.", "error");
    els.pinInput.select();
  }
});

els.logoutBtn.addEventListener("click", lockAdmin);

/* ─── Listeners em direto ─── */
onConnectionChange((connected) => {
  els.connDot.className = `conn-dot ${connected ? "online" : "offline"}`;
  els.connLabel.textContent = connected ? "Em direto" : "Sem ligação";
});

function startListeners() {
  updatePhaseLabel();

  if (!unsubscribeGuests) {
    unsubscribeGuests = onValue(
      ref(db, DB_PATHS.guests),
      (snap) => {
        const val = snap.val() || {};
        allGuests = Object.values(val)
          .filter(Boolean)
          .sort((a, b) => (Number(b.registeredAt) || 0) - (Number(a.registeredAt) || 0));
        updateKpis();
        renderTable();
      },
      (err) => {
        console.error("Erro ao ler convidados:", err);
        showToast(getFirebaseErrorMessage(err), "error");
      }
    );
  }

  if (!unsubscribeSettings) {
    unsubscribeSettings = onValue(
      ref(db, DB_PATHS.settings),
      (snap) => {
        const s = snap.val() || {};
        if (document.activeElement !== els.termsUrl) els.termsUrl.value = s.termsUrl || "";
        if (document.activeElement !== els.termsVersion) els.termsVersion.value = s.termsVersion || "";
        if (document.activeElement !== els.termsText) els.termsText.value = s.termsText || "";
      },
      () => {}
    );
  }
}

/* ─── KPIs & Lista Responsiva ─── */
function updateKpis() {
  const confirmed = allGuests.filter((g) => g.status === "confirmed").length;
  const cancelled = allGuests.filter((g) => g.status === "cancelled").length;

  els.kpiConfirmed.textContent = String(confirmed);
  els.kpiCancelled.textContent = String(cancelled);
  els.kpiTotal.textContent = String(allGuests.length);
}

function getFilteredGuests() {
  const qNorm = normalizeName(searchQuery);
  return allGuests.filter((g) => {
    if (activeFilter === "confirmed" && g.status !== "confirmed") return false;
    if (activeFilter === "cancelled" && g.status !== "cancelled") return false;
    if (qNorm && !normalizeName(g.nameNormalized || g.name).includes(qNorm)) return false;
    return true;
  });
}

function renderTable() {
  const rows = getFilteredGuests();
  if (rows.length === 0) {
    els.tableBody.innerHTML = `<tr><td colspan="6" class="empty-state">Nenhum registo encontrado com os filtros atuais.</td></tr>`;
    return;
  }

  els.tableBody.innerHTML = rows
    .map((g) => {
      const isConfirmed = g.status === "confirmed";
      return `
        <tr>
          <td class="guest-name-cell">${escapeHtml(g.name)}</td>
          <td data-label="Estado">
            <span class="status-text ${isConfirmed ? "confirmed" : "cancelled"}">
              ${isConfirmed ? "Confirmado" : "Cancelado"}
            </span>
          </td>
          <td data-label="Termos">${g.termsAccepted ? escapeHtml(g.termsVersion || "Aceites") : "Não"}</td>
          <td data-label="Inscrito">${escapeHtml(formatDateTimePT(g.registeredAt))}</td>
          <td data-label="Cancelado">${g.cancelledAt ? escapeHtml(formatDateTimePT(g.cancelledAt)) : "—"}</td>
          <td class="actions-cell">
            <div class="row-actions">
              ${
                isConfirmed
                  ? `<button type="button" class="btn btn-danger btn-sm" data-action="cancel" data-id="${escapeHtml(g.id)}">Cancelar</button>`
                  : `<button type="button" class="btn btn-success btn-sm" data-action="restore" data-id="${escapeHtml(g.id)}">Reativar</button>`
              }
              <button type="button" class="btn btn-ghost btn-sm" data-action="delete" data-id="${escapeHtml(g.id)}">Eliminar</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

els.tableBody.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const action = btn.getAttribute("data-action");
  const id = btn.getAttribute("data-id");
  const guest = allGuests.find((g) => g.id === id);
  if (!guest) return;

  const guestRef = ref(db, `${DB_PATHS.guests}/${id}`);
  try {
    if (action === "cancel") {
      if (!window.confirm(`Cancelar a inscrição de "${guest.name}"?`)) return;
      await update(guestRef, { status: "cancelled", cancelledAt: serverTimestamp() });
      showToast(`Inscrição de ${guest.name} cancelada.`, "success");
    } else if (action === "restore") {
      await update(guestRef, { status: "confirmed", cancelledAt: null });
      showToast(`Inscrição de ${guest.name} reativada.`, "success");
    } else if (action === "delete") {
      if (!window.confirm(`Eliminar definitivamente o registo de "${guest.name}"?`)) return;
      await remove(guestRef);
      showToast(`Registo de ${guest.name} eliminado.`, "success");
    }
  } catch (err) {
    console.error("Erro na ação admin:", err);
    showToast(getFirebaseErrorMessage(err), "error");
  }
});

/* ─── Pesquisa & Filtros ─── */
els.searchInput.addEventListener("input", () => {
  searchQuery = els.searchInput.value;
  renderTable();
});

els.filterPills.forEach((pill) => {
  pill.addEventListener("click", () => {
    els.filterPills.forEach((p) => p.classList.remove("active"));
    pill.classList.add("active");
    activeFilter = pill.getAttribute("data-filter") || "all";
    renderTable();
  });
});

/* ─── Registo Manual ─── */
els.manualAddForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const rawName = els.manualName.value.trim().replace(/\s+/g, " ");
  if (rawName.length < 2) {
    showToast("Introduz um nome válido (mín. 2 caracteres).", "error");
    els.manualName.focus();
    return;
  }

  const nameNorm = normalizeName(rawName);
  if (allGuests.some((g) => g.status === "confirmed" && normalizeName(g.nameNormalized || g.name) === nameNorm)) {
    showToast("Já existe um convidado confirmado com esse nome.", "error");
    return;
  }

  els.manualAddBtn.disabled = true;
  els.manualAddBtn.classList.add("is-loading");
  try {
    const newRef = push(ref(db, DB_PATHS.guests));
    await set(newRef, {
      id: newRef.key,
      name: rawName,
      nameNormalized: nameNorm,
      status: "confirmed",
      termsAccepted: Boolean(els.manualTerms.checked),
      termsVersion: els.termsVersion.value.trim() || "manual-org",
      registeredAt: serverTimestamp(),
      cancelledAt: null
    });

    els.manualName.value = "";
    showToast(`${rawName} adicionado à lista.`, "success");
  } catch (err) {
    console.error("Erro ao adicionar:", err);
    showToast(getFirebaseErrorMessage(err), "error");
  } finally {
    els.manualAddBtn.disabled = false;
    els.manualAddBtn.classList.remove("is-loading");
  }
});

/* ─── Termos e Condições em direto ─── */
els.termsSettingsForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const url = els.termsUrl.value.trim();
  const text = els.termsText.value.trim();
  const version = els.termsVersion.value.trim() || DEFAULT_TERMS.version;

  if (url && !isSafeUrl(url)) {
    showToast("O link deve começar por https://, http:// ou assets/.", "error");
    els.termsUrl.focus();
    return;
  }

  els.saveTermsBtn.disabled = true;
  els.saveTermsBtn.classList.add("is-loading");
  try {
    await set(ref(db, DB_PATHS.settings), {
      termsUrl: url,
      termsText: text,
      termsVersion: version,
      updatedAt: serverTimestamp()
    });
    showToast("Termos e Condições atualizados em direto.", "success");
  } catch (err) {
    console.error("Erro ao guardar termos:", err);
    showToast(getFirebaseErrorMessage(err), "error");
  } finally {
    els.saveTermsBtn.disabled = false;
    els.saveTermsBtn.classList.remove("is-loading");
  }
});

els.resetTermsBtn.addEventListener("click", async () => {
  if (!window.confirm("Repor o Regulamento e Políticas de Privacidade para a versão oficial incluída no portal?")) return;
  try {
    await remove(ref(db, DB_PATHS.settings));
    els.termsUrl.value = "";
    els.termsVersion.value = "";
    els.termsText.value = "";
    showToast("Versão oficial padrão reposta.", "success");
  } catch (err) {
    showToast(getFirebaseErrorMessage(err), "error");
  }
});

/* ─── Exportar CSV (UTF-8 BOM, Excel PT) ─── */
function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

els.exportCsvBtn.addEventListener("click", () => {
  if (allGuests.length === 0) {
    showToast("Ainda não existem registos para exportar.", "info");
    return;
  }

  const header = ["Nome", "Estado", "Termos Aceites", "Versão Termos", "Inscrito em", "Cancelado em"];
  const lines = [header.map(csvCell).join(";")];

  for (const g of allGuests) {
    lines.push(
      [
        g.name,
        g.status === "confirmed" ? "Confirmado" : "Cancelado",
        g.termsAccepted ? "Sim" : "Não",
        g.termsVersion || "",
        formatDateTimePT(g.registeredAt),
        g.cancelledAt ? formatDateTimePT(g.cancelledAt) : ""
      ]
        .map(csvCell)
        .join(";")
    );
  }

  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const today = new Date().toISOString().slice(0, 10);
  const a = document.createElement("a");
  a.href = url;
  a.download = `armindo-awards-2026-guests-${today}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(`CSV exportado (${allGuests.length} registos).`, "success");
});

/* ─── Boot ─── */
initGoldParticles("awards-dust");
if (window.sessionStorage.getItem(SESSION_KEY) === "1") {
  unlockAdmin();
}
