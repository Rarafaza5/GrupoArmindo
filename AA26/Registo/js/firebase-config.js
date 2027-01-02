import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
  getDatabase,
  ref,
  onValue,
  get,
  set,
  update,
  remove,
  push,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

export const firebaseConfig = {
  apiKey: "AIzaSyDtdvcsGJaHUW7X7hIGWXjp4paat82STKA",
  authDomain: "armindo-news.firebaseapp.com",
  databaseURL: "https://armindo-news-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "armindo-news",
  storageBucket: "armindo-news.firebasestorage.app",
  messagingSenderId: "907903605545",
  appId: "1:907903605545:web:8d71781fb9a364efee7538"
};

export const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);

export const DB_PATHS = {
  guests: "awards/inscricoes/guests",
  settings: "awards/inscricoes/settings"
};

// Prazos em Europe/Lisbon (UTC+0 em janeiro e fevereiro de 2027)
export const REG_DEADLINE_MS = Date.parse("2027-01-31T23:59:59Z");
export const CANCEL_DEADLINE_MS = Date.parse("2027-02-08T23:59:59Z");
export const EVENT_START_MS = Date.parse("2027-02-13T21:00:00Z");
export const EVENT_END_MS = Date.parse("2027-02-13T23:30:00Z");

export const TIMEZONE = "Europe/Lisbon";

let serverTimeOffsetMs = 0;

onValue(
  ref(db, ".info/serverTimeOffset"),
  (snap) => {
    const val = snap.val();
    if (typeof val === "number" && Number.isFinite(val)) {
      serverTimeOffsetMs = val;
    }
  },
  () => {}
);

export function getServerNow() {
  return Date.now() + serverTimeOffsetMs;
}

export function isRegistrationOpen(now = getServerNow()) {
  return now <= REG_DEADLINE_MS;
}

export function isCancellationOpen(now = getServerNow()) {
  return now <= CANCEL_DEADLINE_MS;
}

export function onConnectionChange(callback) {
  return onValue(ref(db, ".info/connected"), (snap) => {
    callback(snap.val() === true);
  });
}

export function normalizeName(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function formatDateTimePT(ms) {
  if (!ms || !Number.isFinite(Number(ms))) return "—";
  try {
    return new Intl.DateTimeFormat("pt-PT", {
      timeZone: TIMEZONE,
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date(Number(ms)));
  } catch {
    return new Date(Number(ms)).toLocaleString("pt-PT");
  }
}

export function getCountdownParts(targetMs, now = getServerNow()) {
  const diff = Math.max(0, targetMs - now);
  const totalSeconds = Math.floor(diff / 1000);
  return {
    diff,
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60
  };
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function getFirebaseErrorMessage(err) {
  const code = err?.code || "";
  const msg = String(err?.message || "");
  if (code === "PERMISSION_DENIED" || msg.toLowerCase().includes("permission_denied")) {
    return "Sem permissão na base de dados Firebase. Contacta a organização.";
  }
  if (msg.toLowerCase().includes("network") || code === "NETWORK_ERROR") {
    return "Sem ligação à internet. Verifica a rede e tenta novamente.";
  }
  return "Ocorreu um erro ao comunicar com o servidor. Tenta novamente.";
}

export { ref, onValue, get, set, update, remove, push, serverTimestamp };
