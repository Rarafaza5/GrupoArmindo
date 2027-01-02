import {
  db,
  DB_PATHS,
  REG_DEADLINE_MS,
  CANCEL_DEADLINE_MS,
  EVENT_START_MS,
  getServerNow,
  isRegistrationOpen,
  isCancellationOpen,
  onConnectionChange,
  normalizeName,
  formatDateTimePT,
  getCountdownParts,
  escapeHtml,
  getFirebaseErrorMessage,
  ref,
  onValue,
  get,
  set,
  update,
  push,
  serverTimestamp
} from "./firebase-config.js";
import { DEFAULT_TERMS, renderTermsInto, resolveEffectiveTerms } from "./terms-config.js";
import { initGoldParticles } from "./particles.js";

const STORAGE_KEY = "aa26_my_registrations";

const els = {
  offlineBar: document.getElementById("offline-bar"),

  cdLabel: document.getElementById("countdown-label"),
  cdDays: document.getElementById("cd-days"),
  cdHours: document.getElementById("cd-hours"),
  cdMins: document.getElementById("cd-mins"),
  cdSecs: document.getElementById("cd-secs"),

  tlReg: document.getElementById("tl-reg"),
  tlRegState: document.getElementById("tl-reg-state"),
  tlCancel: document.getElementById("tl-cancel"),
  tlCancelState: document.getElementById("tl-cancel-state"),
  tlEvent: document.getElementById("tl-event"),
  tlEventState: document.getElementById("tl-event-state"),

  tabBtnRegister: document.getElementById("tab-btn-register"),
  tabBtnManage: document.getElementById("tab-btn-manage"),
  tabRegister: document.getElementById("tab-register"),
  tabManage: document.getElementById("tab-manage"),

  regClosedBanner: document.getElementById("reg-closed-banner"),
  regFormWrap: document.getElementById("reg-form-wrap"),
  registerForm: document.getElementById("register-form"),
  guestName: document.getElementById("guest-name"),
  nameError: document.getElementById("name-error"),
  acceptTerms: document.getElementById("accept-terms"),
  termsError: document.getElementById("terms-error"),
  termsPendingTag: document.getElementById("terms-pending-tag"),
  submitRegBtn: document.getElementById("submit-reg-btn"),

  regSuccessWrap: document.getElementById("reg-success-wrap"),
  confirmGuestName: document.getElementById("confirm-guest-name"),
  gotoManageBtn: document.getElementById("goto-manage-btn"),
  registerAnotherBtn: document.getElementById("register-another-btn"),

  cancelClosedBanner: document.getElementById("cancel-closed-banner"),
  savedInvitesSection: document.getElementById("saved-invites-section"),
  savedInvitesList: document.getElementById("saved-invites-list"),
  lookupForm: document.getElementById("lookup-form"),
  lookupName: document.getElementById("lookup-name"),
  lookupError: document.getElementById("lookup-error"),
  lookupBtn: document.getElementById("lookup-btn"),
  lookupResult: document.getElementById("lookup-result"),

  openTermsBtn: document.getElementById("open-terms-btn"),
  footerTermsBtn: document.getElementById("footer-terms-btn"),
  termsModal: document.getElementById("terms-modal"),
  termsModalBody: document.getElementById("terms-modal-body"),
  acceptTermsModalBtn: document.getElementById("accept-terms-modal-btn"),

  cancelModal: document.getElementById("cancel-modal"),
  cancelTargetName: document.getElementById("cancel-target-name"),
  confirmCancelBtn: document.getElementById("confirm-cancel-btn"),

  toastContainer: document.getElementById("toast-container")
};

let remoteSettings = null;
let currentTermsVersion = DEFAULT_TERMS.version;
let pendingCancelGuest = null;
let lastLookupMatches = [];
let savedGuestStates = new Map();
let isSubmitting = false;
let hasConnectedOnce = false;

/* ─── Helpers UI ─── */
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
  }, 3800);
}

function setFieldError(errorEl, inputEl, message) {
  if (!errorEl) return;
  if (message) {
    errorEl.textContent = message;
    errorEl.classList.remove("hidden");
    if (inputEl) inputEl.setAttribute("aria-invalid", "true");
  } else {
    errorEl.textContent = "";
    errorEl.classList.add("hidden");
    if (inputEl) inputEl.removeAttribute("aria-invalid");
  }
}

function clearRegErrors() {
  setFieldError(els.nameError, els.guestName, "");
  setFieldError(els.termsError, els.acceptTerms, "");
}

els.guestName.addEventListener("input", () => setFieldError(els.nameError, els.guestName, ""));
els.acceptTerms.addEventListener("change", () => setFieldError(els.termsError, els.acceptTerms, ""));
els.lookupName.addEventListener("input", () => setFieldError(els.lookupError, els.lookupName, ""));

/* ─── Modais ─── */
function openModal(modalEl) {
  if (!modalEl) return;
  modalEl.hidden = false;
  window.requestAnimationFrame(() => modalEl.classList.add("open"));
}

function closeModal(modalEl) {
  if (!modalEl) return;
  modalEl.classList.remove("open");
  window.setTimeout(() => {
    if (!modalEl.classList.contains("open")) modalEl.hidden = true;
  }, 240);
}

document.querySelectorAll("[data-close-modal]").forEach((btn) => {
  btn.addEventListener("click", () => {
    closeModal(document.getElementById(btn.getAttribute("data-close-modal")));
  });
});

[els.termsModal, els.cancelModal].forEach((backdrop) => {
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal(backdrop);
  });
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeModal(els.termsModal);
    closeModal(els.cancelModal);
  }
});

/* ─── Tabs ─── */
function switchTab(tabName) {
  const isRegister = tabName === "register";
  els.tabBtnRegister.classList.toggle("active", isRegister);
  els.tabBtnRegister.setAttribute("aria-selected", String(isRegister));
  els.tabRegister.classList.toggle("active", isRegister);

  els.tabBtnManage.classList.toggle("active", !isRegister);
  els.tabBtnManage.setAttribute("aria-selected", String(!isRegister));
  els.tabManage.classList.toggle("active", !isRegister);

  if (!isRegister) refreshSavedInvites();
}

els.tabBtnRegister.addEventListener("click", () => switchTab("register"));
els.tabBtnManage.addEventListener("click", () => switchTab("manage"));
els.gotoManageBtn.addEventListener("click", () => switchTab("manage"));

/* ─── LocalStorage (sem códigos) ─── */
function loadSavedRegistrations() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRegistrationLocal(entry) {
  const list = loadSavedRegistrations().filter((x) => x.id !== entry.id);
  list.unshift({ id: entry.id, name: entry.name });
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 15)));
  } catch {
    // ignore storage quota errors
  }
}

/* ─── Ligação & Termos ─── */
onConnectionChange((connected) => {
  if (connected) {
    hasConnectedOnce = true;
    els.offlineBar.classList.add("hidden");
  } else if (hasConnectedOnce) {
    els.offlineBar.classList.remove("hidden");
  }
});

onValue(
  ref(db, DB_PATHS.settings),
  (snap) => {
    remoteSettings = snap.val() || null;
    const effective = resolveEffectiveTerms(remoteSettings);
    currentTermsVersion = effective.version;
    els.termsPendingTag.classList.toggle("hidden", !effective.isPending);
    renderTermsInto(els.termsModalBody, remoteSettings);
  },
  () => {
    const effective = renderTermsInto(els.termsModalBody, null);
    if (effective) {
      currentTermsVersion = effective.version;
      els.termsPendingTag.classList.toggle("hidden", !effective.isPending);
    }
  }
);

function openTermsModal() {
  renderTermsInto(els.termsModalBody, remoteSettings);
  openModal(els.termsModal);
}

els.openTermsBtn.addEventListener("click", openTermsModal);
els.footerTermsBtn.addEventListener("click", openTermsModal);
els.acceptTermsModalBtn.addEventListener("click", () => {
  els.acceptTerms.checked = true;
  setFieldError(els.termsError, els.acceptTerms, "");
  closeModal(els.termsModal);
});

/* ─── Countdown & Prazos ─── */
function pad2(n) {
  return String(n).padStart(2, "0");
}

let prevRegOpen = null;
let prevCancelOpen = null;

function updateClockUI() {
  const now = getServerNow();
  const regOpen = isRegistrationOpen(now);
  const cancelOpen = isCancellationOpen(now);

  let targetMs = REG_DEADLINE_MS;
  let label = "Fim das inscrições · 31 jan 2027";
  if (!regOpen && cancelOpen) {
    targetMs = CANCEL_DEADLINE_MS;
    label = "Fim dos cancelamentos · 8 fev 2027";
  } else if (!cancelOpen && now < EVENT_START_MS) {
    targetMs = EVENT_START_MS;
    label = "A gala começa em";
  } else if (now >= EVENT_START_MS) {
    targetMs = EVENT_START_MS;
    label = "Armindo Awards 2026";
  }

  const cd = getCountdownParts(targetMs, now);
  els.cdLabel.textContent = label;
  els.cdDays.textContent = pad2(cd.days);
  els.cdHours.textContent = pad2(cd.hours);
  els.cdMins.textContent = pad2(cd.minutes);
  els.cdSecs.textContent = pad2(cd.seconds);

  els.tlReg.className = `dl-item ${regOpen ? "active" : "past"}`;
  els.tlRegState.textContent = regOpen ? "Abertas" : "Encerradas";

  els.tlCancel.className = `dl-item ${!regOpen && cancelOpen ? "active" : cancelOpen ? "" : "past"}`;
  els.tlCancelState.textContent = cancelOpen ? "Disponível" : "Encerrado";

  els.tlEvent.className = `dl-item ${!cancelOpen ? "active" : ""}`;
  els.tlEventState.textContent = now >= EVENT_START_MS ? "A decorrer" : "Em breve";

  if (prevRegOpen !== regOpen) {
    prevRegOpen = regOpen;
    els.regClosedBanner.classList.toggle("hidden", regOpen);
    els.guestName.disabled = !regOpen;
    els.acceptTerms.disabled = !regOpen;
    els.submitRegBtn.disabled = !regOpen;
    if (!regOpen && els.regSuccessWrap.classList.contains("hidden")) {
      els.regFormWrap.classList.add("hidden");
    } else if (regOpen && els.regSuccessWrap.classList.contains("hidden")) {
      els.regFormWrap.classList.remove("hidden");
    }
  }

  if (prevCancelOpen !== cancelOpen) {
    prevCancelOpen = cancelOpen;
    els.cancelClosedBanner.classList.toggle("hidden", cancelOpen);
    renderSavedInvitesList();
    if (lastLookupMatches.length > 0) renderLookupResults(lastLookupMatches);
  }
}

/* ─── Submeter Inscrição ─── */
els.registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (isSubmitting) return;
  clearRegErrors();

  if (!isRegistrationOpen(getServerNow())) {
    updateClockUI();
    showToast("O prazo de inscrições terminou a 31/01/2027.", "error");
    return;
  }

  const rawName = els.guestName.value.trim().replace(/\s+/g, " ");
  let hasError = false;
  if (rawName.length < 2) {
    setFieldError(els.nameError, els.guestName, "Indica o teu nome completo (mínimo 2 caracteres).");
    els.guestName.focus();
    hasError = true;
  } else if (rawName.length > 100) {
    setFieldError(els.nameError, els.guestName, "O nome não pode ultrapassar os 100 caracteres.");
    els.guestName.focus();
    hasError = true;
  }

  if (!els.acceptTerms.checked) {
    setFieldError(els.termsError, els.acceptTerms, "É necessário concordar com o Regulamento e Políticas de Privacidade.");
    if (!hasError) els.acceptTerms.focus();
    hasError = true;
  }

  if (hasError) return;

  isSubmitting = true;
  els.submitRegBtn.disabled = true;
  els.submitRegBtn.classList.add("is-loading");
  els.submitRegBtn.textContent = "A confirmar";

  try {
    const nameNorm = normalizeName(rawName);
    const guestsRef = ref(db, DB_PATHS.guests);
    const snap = await get(guestsRef);
    const existing = snap.val() || {};

    for (const item of Object.values(existing)) {
      if (item && item.status === "confirmed" && normalizeName(item.nameNormalized || item.name) === nameNorm) {
        setFieldError(
          els.nameError,
          els.guestName,
          "Já existe uma inscrição confirmada com este nome. Podes geri-la no separador «Cancelar Inscrição»."
        );
        return;
      }
    }

    const newRef = push(guestsRef);
    const record = {
      id: newRef.key,
      name: rawName,
      nameNormalized: nameNorm,
      status: "confirmed",
      termsAccepted: true,
      termsVersion: currentTermsVersion,
      registeredAt: serverTimestamp(),
      cancelledAt: null
    };

    await set(newRef, record);

    saveRegistrationLocal({ id: record.id, name: record.name });
    els.confirmGuestName.textContent = record.name;
    els.regFormWrap.classList.add("hidden");
    els.regSuccessWrap.classList.remove("hidden");
    els.registerForm.reset();

    showToast("Inscrição confirmada.", "success");
  } catch (err) {
    console.error("Erro ao registar:", err);
    showToast(getFirebaseErrorMessage(err), "error");
  } finally {
    isSubmitting = false;
    els.submitRegBtn.classList.remove("is-loading");
    els.submitRegBtn.textContent = "Confirmar Inscrição";
    els.submitRegBtn.disabled = !isRegistrationOpen(getServerNow());
  }
});

els.registerAnotherBtn.addEventListener("click", () => {
  els.regSuccessWrap.classList.add("hidden");
  clearRegErrors();
  if (isRegistrationOpen(getServerNow())) {
    els.regFormWrap.classList.remove("hidden");
    els.guestName.focus();
  } else {
    els.regClosedBanner.classList.remove("hidden");
  }
});

/* ─── Render de Registos (Cancelar / Gerir) ─── */
function buildRowHtml(guest) {
  const isConfirmed = guest.status === "confirmed";
  const canCancel = isConfirmed && isCancellationOpen(getServerNow());
  const regDate = guest.registeredAt ? formatDateTimePT(guest.registeredAt) : "—";
  const cancelDate = guest.cancelledAt ? formatDateTimePT(guest.cancelledAt) : null;

  return `
    <article class="reg-row ${isConfirmed ? "" : "cancelled"}" data-guest-id="${escapeHtml(guest.id)}">
      <div class="reg-row-main">
        <div class="reg-row-name">${escapeHtml(guest.name)}</div>
        <div class="reg-row-meta">
          <span class="status-text ${isConfirmed ? "confirmed" : "cancelled"}">
            ${isConfirmed ? "Confirmado" : "Cancelado"}
          </span>
          <span>${escapeHtml(regDate)}</span>
          ${cancelDate && !isConfirmed ? `<span>Cancelado em ${escapeHtml(cancelDate)}</span>` : ""}
        </div>
      </div>
      <div>
        ${
          canCancel
            ? `<button type="button" class="btn btn-danger btn-sm" data-cancel-id="${escapeHtml(guest.id)}">Cancelar</button>`
            : isConfirmed
              ? `<span style="font-size:0.76rem;color:var(--ivory-muted);">Prazo encerrado</span>`
              : `<span style="font-size:0.76rem;color:var(--ivory-muted);">Cancelada</span>`
        }
      </div>
    </article>
  `;
}

function bindCancelButtons(container, guestMap) {
  container.querySelectorAll("[data-cancel-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-cancel-id");
      const guest = guestMap.get(id);
      if (!guest) return;
      if (!isCancellationOpen(getServerNow())) {
        showToast("O prazo de cancelamento já encerrou (08/02/2027).", "error");
        return;
      }
      pendingCancelGuest = guest;
      els.cancelTargetName.textContent = guest.name;
      openModal(els.cancelModal);
    });
  });
}

function renderSavedInvitesList() {
  const entries = Array.from(savedGuestStates.values());
  if (entries.length === 0) {
    els.savedInvitesSection.classList.add("hidden");
    els.savedInvitesList.innerHTML = "";
    return;
  }
  els.savedInvitesSection.classList.remove("hidden");
  els.savedInvitesList.innerHTML = entries.map(buildRowHtml).join("");
  bindCancelButtons(els.savedInvitesList, savedGuestStates);
}

async function refreshSavedInvites() {
  const local = loadSavedRegistrations();
  if (local.length === 0) {
    savedGuestStates.clear();
    renderSavedInvitesList();
    return;
  }
  try {
    const nextMap = new Map();
    await Promise.all(
      local.map(async (item) => {
        if (!item?.id) return;
        const snap = await get(ref(db, `${DB_PATHS.guests}/${item.id}`));
        const val = snap.val();
        if (val) nextMap.set(item.id, val);
      })
    );
    savedGuestStates = nextMap;
    renderSavedInvitesList();
  } catch (err) {
    console.error("Erro ao atualizar inscrições:", err);
  }
}

/* ─── Pesquisa pelo Nome (sem código) ─── */
function renderLookupResults(matches) {
  if (!matches || matches.length === 0) {
    els.lookupResult.innerHTML = `
      <div class="notice-banner">
        <strong>Inscrição não encontrada</strong>
        Verifica se escreveste o nome completo exatamente como na inscrição.
      </div>
    `;
    return;
  }
  const map = new Map(matches.map((m) => [m.id, m]));
  els.lookupResult.innerHTML = `<div class="saved-list">${matches.map(buildRowHtml).join("")}</div>`;
  bindCancelButtons(els.lookupResult, map);
}

els.lookupForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  setFieldError(els.lookupError, els.lookupName, "");
  const queryNorm = normalizeName(els.lookupName.value);
  if (queryNorm.length < 2) {
    setFieldError(els.lookupError, els.lookupName, "Escreve o teu nome completo (mínimo 2 caracteres).");
    els.lookupName.focus();
    return;
  }

  els.lookupBtn.disabled = true;
  els.lookupBtn.classList.add("is-loading");
  els.lookupBtn.textContent = "A procurar";

  try {
    const snap = await get(ref(db, DB_PATHS.guests));
    const all = snap.val() || {};
    const matches = Object.values(all)
      .filter((item) => {
        if (!item) return false;
        const n = normalizeName(item.nameNormalized || item.name);
        return n === queryNorm;
      })
      .sort((a, b) => (Number(b.registeredAt) || 0) - (Number(a.registeredAt) || 0));

    lastLookupMatches = matches;
    renderLookupResults(matches);

    if (matches.length > 0) {
      for (const m of matches) {
        saveRegistrationLocal({ id: m.id, name: m.name });
        savedGuestStates.set(m.id, m);
      }
      renderSavedInvitesList();
    }
  } catch (err) {
    console.error("Erro na pesquisa:", err);
    showToast(getFirebaseErrorMessage(err), "error");
  } finally {
    els.lookupBtn.disabled = false;
    els.lookupBtn.classList.remove("is-loading");
    els.lookupBtn.textContent = "Procurar";
  }
});

/* ─── Confirmar Cancelamento ─── */
els.confirmCancelBtn.addEventListener("click", async () => {
  if (!pendingCancelGuest) return;

  if (!isCancellationOpen(getServerNow())) {
    closeModal(els.cancelModal);
    showToast("O prazo de cancelamento já encerrou (08/02/2027).", "error");
    return;
  }

  const target = pendingCancelGuest;
  els.confirmCancelBtn.disabled = true;
  els.confirmCancelBtn.classList.add("is-loading");
  els.confirmCancelBtn.textContent = "A cancelar";

  try {
    const guestRef = ref(db, `${DB_PATHS.guests}/${target.id}`);
    await update(guestRef, {
      status: "cancelled",
      cancelledAt: serverTimestamp()
    });

    const refreshed = (await get(guestRef)).val();
    if (refreshed) {
      if (savedGuestStates.has(target.id)) {
        savedGuestStates.set(target.id, refreshed);
        renderSavedInvitesList();
      }
      if (lastLookupMatches.length > 0) {
        lastLookupMatches = lastLookupMatches.map((m) => (m.id === target.id ? refreshed : m));
        renderLookupResults(lastLookupMatches);
      }
    }

    closeModal(els.cancelModal);
    showToast(`Inscrição de ${target.name} cancelada.`, "success");
  } catch (err) {
    console.error("Erro ao cancelar:", err);
    showToast(getFirebaseErrorMessage(err), "error");
  } finally {
    pendingCancelGuest = null;
    els.confirmCancelBtn.disabled = false;
    els.confirmCancelBtn.classList.remove("is-loading");
    els.confirmCancelBtn.textContent = "Confirmar Cancelamento";
  }
});

/* ─── Boot ─── */
initGoldParticles("awards-dust");
const initialTerms = renderTermsInto(els.termsModalBody, null);
if (initialTerms) {
  currentTermsVersion = initialTerms.version;
  els.termsPendingTag.classList.toggle("hidden", !initialTerms.isPending);
}
updateClockUI();
window.setInterval(updateClockUI, 1000);
refreshSavedInvites();
