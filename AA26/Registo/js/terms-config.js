import { escapeHtml } from "./firebase-config.js";

/**
 * Como anexar os Termos e Condições finais:
 * Opção A (sem mexer em código): abrir admin.html -> secção "Termos e Condições" ->
 *   colar o URL do PDF e/ou o texto oficial e guardar (atualiza em tempo real).
 * Opção B (ficheiro local): colocar o ficheiro em `assets/termos.pdf` e definir
 *   abaixo `pdfUrl: "assets/termos.pdf"` e `status: "official"`.
 */
export const DEFAULT_TERMS = {
  status: "pending",
  version: "provisorio-v1",
  pdfUrl: "",
  title: "Termos e Condições — Armindo Awards 2026",
  notice:
    "Documento oficial ainda por anexar. Apresentam-se abaixo as cláusulas provisórias informativas até à publicação da versão definitiva.",
  sections: [
    {
      heading: "1. Participação no Evento",
      body: "A inscrição nos Armindo Awards 2026 (3.ª Edição) é pessoal e destina-se à participação na gala de 13 de fevereiro de 2027, das 21h00 às 23h30 (hora de Lisboa)."
    },
    {
      heading: "2. Prazo de Inscrição",
      body: "As inscrições encontram-se abertas até às 23h59 de 31 de janeiro de 2027 (hora de Lisboa). Após essa data, novas inscrições dependem de autorização direta da organização."
    },
    {
      heading: "3. Política de Cancelamento",
      body: "Qualquer convidado pode cancelar a sua inscrição sem penalização até às 23h59 de 8 de fevereiro de 2027 (hora de Lisboa), através do separador «Cancelar Inscrição» pesquisando pelo nome registado."
    },
    {
      heading: "4. Imagem, Som e Privacidade",
      body: "Os dados recolhidos (nome completo e estado da inscrição) destinam-se exclusivamente à gestão da lista de convidados pelo Grupo Armindo. O evento poderá ser gravado e partilhado pela organização."
    }
  ]
};

export function resolveEffectiveTerms(remoteSettings) {
  const cleanUrl = String(remoteSettings?.termsUrl || "").trim();
  const cleanText = String(remoteSettings?.termsText || "").trim();
  const cleanVersion = String(remoteSettings?.termsVersion || "").trim();

  if (cleanUrl || cleanText) {
    return {
      isPending: false,
      version: cleanVersion || "oficial-v1",
      pdfUrl: isSafeUrl(cleanUrl) ? cleanUrl : "",
      text: cleanText
    };
  }

  if (DEFAULT_TERMS.pdfUrl && isSafeUrl(DEFAULT_TERMS.pdfUrl)) {
    return {
      isPending: DEFAULT_TERMS.status === "pending",
      version: DEFAULT_TERMS.version,
      pdfUrl: DEFAULT_TERMS.pdfUrl,
      text: ""
    };
  }

  return {
    isPending: DEFAULT_TERMS.status === "pending",
    version: DEFAULT_TERMS.version,
    pdfUrl: "",
    text: ""
  };
}

export function isSafeUrl(url) {
  if (!url) return false;
  if (/^https?:\/\//i.test(url)) return true;
  if (/^assets\/[a-zA-Z0-9._\-\/]+$/i.test(url)) return true;
  return false;
}

export function renderTermsInto(containerEl, remoteSettings) {
  if (!containerEl) return;
  const effective = resolveEffectiveTerms(remoteSettings);
  const parts = [];

  if (effective.isPending) {
    parts.push(`
      <div class="terms-pending-banner">
        <strong>Documento ainda por anexar</strong>
        <p>${escapeHtml(DEFAULT_TERMS.notice)}</p>
      </div>
    `);
  }

  if (effective.pdfUrl) {
    const safeHref = escapeHtml(effective.pdfUrl);
    parts.push(`
      <div class="terms-pdf-card">
        <div>
          <span class="terms-pdf-eyebrow">Documento Oficial</span>
          <h4 class="terms-pdf-title">Termos e Condições</h4>
          <p class="terms-pdf-meta">Versão ${escapeHtml(effective.version)}</p>
        </div>
        <a class="btn btn-gold btn-sm" href="${safeHref}" target="_blank" rel="noopener noreferrer">
          Abrir Anexo
        </a>
      </div>
    `);
  }

  if (effective.text) {
    const paragraphs = effective.text
      .split(/\n{2,}/)
      .map((block) => block.trim())
      .filter(Boolean)
      .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
      .join("");
    parts.push(`<div class="terms-custom-text">${paragraphs}</div>`);
  } else {
    const clausesHtml = DEFAULT_TERMS.sections
      .map(
        (sec) => `
        <div class="terms-section">
          <h4>${escapeHtml(sec.heading)}</h4>
          <p>${escapeHtml(sec.body)}</p>
        </div>
      `
      )
      .join("");
    parts.push(clausesHtml);
  }

  parts.push(
    `<p class="terms-version-note">Versão em vigor · ${escapeHtml(effective.version)}</p>`
  );

  containerEl.innerHTML = parts.join("");
  return effective;
}
