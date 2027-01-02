import { escapeHtml } from "./firebase-config.js";

/**
 * Regulamento e Políticas de Privacidade oficiais:
 * Ficheiro local: `assets/AA26-Regulamento-e-Politicas-de-Privacidade.pdf`.
 * Opção A (sem mexer em código): abrir admin.html -> secção "Termos e Condições" ->
 *   colar o URL do PDF e/ou o texto oficial e guardar (atualiza em tempo real).
 * Opção B (ficheiro local): atualizar `pdfUrl`, `version`, `status` e `sections` abaixo.
 */
export const DEFAULT_TERMS = {
  status: "official",
  version: "oficial-v1",
  pdfUrl: "assets/AA26-Regulamento-e-Politicas-de-Privacidade.pdf",
  title: "Regulamento e Políticas de Privacidade",
  notice:
    "Documento oficial ainda por anexar. Apresentam-se abaixo as cláusulas provisórias informativas até à publicação da versão definitiva.",
  sections: [
    {
      heading: "Políticas de Privacidade — Restrição de Votos por Rede",
      body: "Cada participante poderá submeter apenas um voto por roteador (router) na final do Armindo Awards, salvo em casos excepcionais, mediante solicitação e análise de acidentes ou erros no processo de votação.\n\nA identificação dos votos será feita através do endereço IP do dispositivo, sendo este o único dado utilizado para evitar múltiplas votações por parte de um mesmo participante."
    },
    {
      heading: "Políticas de Privacidade — Responsabilidade e Privacidade de Dados",
      body: "Nem o Grupo Armindo, nem nenhum dos seus membros se responsabiliza pela segurança dos dados após a submissão dos votos. No entanto, é assegurado que os endereços IP serão utilizados para fins de controle de votos múltiplos, sem a finalidade de uso indevido de dados, como rastreio de localização ou rastreio de rede."
    },
    {
      heading: "Políticas de Privacidade — Desqualificação de Votos Móveis",
      body: "Por questões de verificação da veracidade dos votos, todos os votos originados de conexões móveis serão desqualificados e excluídos da contagem final."
    },
    {
      heading: "Políticas de Privacidade — Anonimato e Consentimento",
      body: "Todos os votos serão tratados como anónimos, exceto nos casos em que o participante optar expressamente pela revelação de sua identidade no momento da votação.\n\nNo entanto, em caso de qualquer revelação não intencional ou exposição acidental de dados, o Grupo Armindo, nem nenhum dos seus membros não poderão ser responsabilizados. A aceitação destes termos implica que o participante reconhece que eventuais falhas técnicas podem ocorrer e isenta o responsável pelo sistema de qualquer responsabilidade por tais incidentes."
    },
    {
      heading: "Políticas de Privacidade — Autorização de Votação",
      body: "Todos os membros autorizados estão aptos a participar desta votação final do Armindo Awards, respeitando os limites e condições estabelecidos por estas políticas e seguindo o regulamento."
    },
    {
      heading: "Políticas de Privacidade — Remoção de Participantes e Reinício da Votação",
      body: "Caso um participante decida não seguir o regulamento do Armindo Awards, este participante será removido do evento, o que resultará no reinício da votação. Todos os votos, até o momento, serão eliminados, e todos os participantes deverão submeter novamente seus votos. O reinício da votação será considerado necessário para garantir a integridade e conformidade do processo.\n\nA aceitação destes termos implica que o participante reconhece que eventuais falhas técnicas podem ocorrer e isenta o responsável pelo sistema de qualquer responsabilidade por tais incidentes.\n\nAo clicar no botão \"Submeter Votos\" ao final da página, o usuário concorda com os termos aqui descritos, aceitando que o seu endereço IP será registrado para garantir a integridade do processo de votação."
    },
    {
      heading: "Regulamento Armindo Awards — 1) Limite de um voto por pessoa",
      body: "Cada participante poderá apenas votar uma vez na votação na Grande Final dos Armindo Awards."
    },
    {
      heading: "Regulamento Armindo Awards — 2) Respeito é essencial",
      body: "Como parte de um dos maiores eventos relacionados ao Grupo Armindo, é pedido o respeito para melhor funcionamento do evento, é também essencial não interromper o espetáculo. Em caso de um problema técnico é pedido que aí sim seja interrompido o espetáculo temporariamente para a resolução mais eficiente e rápida."
    },
    {
      heading: "Regulamento Armindo Awards — 3) Sem Spam",
      body: "Para melhor eficiência do tempo de espetáculo é pedido que não seja feito spam tanto na chamada, tanto no chat de texto.\na) O Spam pode ser autorizado temporariamente, sendo declarado de forma clara na transmissão ao vivo."
    },
    {
      heading: "Regulamento Armindo Awards — 4) Pontualidade",
      body: "É necessária a pontualidade por parte dos participantes, pois após 10 minutos após a hora marcada para o evento, o evento começará e não haverá interrupções por parte de novos participantes.\n(OBS: É Extremamente recomendado que todos entrem 3-5 min antes da hora marcada do evento)"
    },
    {
      heading: "Regulamento Armindo Awards — 5) Segurança dos sistemas e limitação de responsabilidade",
      body: "O participante reconhece que os sistemas informáticos utilizados no âmbito dos Armindo Awards apresentam limitações de segurança e que nenhum sistema permite garantir a proteção absoluta contra acessos não autorizados, falhas técnicas, perda ou exposição acidental de dados. Recomenda-se que o participante não submeta informação sensível, nem outros dados além dos estritamente necessários à participação, e que não reutilize palavras-passe de outros serviços.\n\nNa máxima medida permitida pela lei aplicável, a organização não se responsabiliza por danos resultantes de incidentes que não lhe sejam imputáveis, nomeadamente os causados por atos ilícitos de terceiros, falhas alheias ao seu controlo ou incumprimento destas recomendações pelo participante. O disposto nesta cláusula não exclui nem limita os direitos dos titulares dos dados ao abrigo do Regulamento Geral sobre a Proteção de Dados (RGPD), nem qualquer responsabilidade que, nos termos da lei, não possa ser excluída ou limitada, incluindo em caso de dolo ou culpa grave."
    },
    {
      heading: "Licença do Evento — Adaptação de Licença MIT para Eventos",
      body: "Copyright © 2027 Rafael Diogo e Jorge Figueira\n\n1. Direitos de Propriedade e Exclusividade\nTodo o conteúdo audiovisual desta transmissão, incluindo a curadoria, a gravação, a edição e a emissão do sinal (“evento”), é propriedade exclusiva de Rafael Diogo e Jorge Figueira (“Grupo Armindo”) e está protegido pelas leis de direitos de autor e propriedade intelectual aplicáveis.\n\n2. Uso Permitido\nÉ concedida ao utilizador final apenas uma licença limitada, não exclusiva e intransmissível para assistir ao evento para fins estritamente pessoais e não comerciais.\n\n3. Restrições de Distribuição\nÉ estritamente proibido:\n• Gravar, copiar, reproduzir, republicar, carregar, publicar, transmitir, retransmitir ou distribuir qualquer parte deste evento sem a autorização prévia e por escrito dos detentores dos direitos.\n• Realizar restreams (retransmissão simultânea) em qualquer plataforma (YouTube, Twitch, redes sociais, etc.) sem licença comercial específica.\n• Vender, alugar ou sublicenciar o acesso ao evento.\n\n4. Materiais de Terceiros\nEste evento pode conter materiais (como áudio, vídeo, imagens ou software) que são propriedade de terceiros e que são utilizados sob licença ou ao abrigo de exceções legais de uso justo (fair use). A visualização deste evento não concede ao utilizador qualquer direito ou licença sobre estes materiais de terceiros. A cópia ou extração destes materiais isoladamente pode constituir uma violação dos direitos dos respetivos proprietários.\n\n5. Isenção de Garantias e Responsabilidade\nO EVENTO É FORNECIDO “NO ESTADO EM QUE SE ENCONTRA”. O GRUPO ARMINDO NÃO GARANTE QUE A TRANSMISSÃO SEJA ININTERRUPTA OU ISENTA DE ERROS. EM NENHUMA CIRCUNSTÂNCIA A ORGANIZAÇÃO SERÁ RESPONSÁVEL POR QUAISQUER DANOS DIRETOS, INDIRETOS, ACIDENTAIS OU CONSEQUENTES DECORRENTES DO USO OU DA INCAPACIDADE DE ACEDER AO EVENTO."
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
          <h4 class="terms-pdf-title">${escapeHtml(DEFAULT_TERMS.title)}</h4>
          <p class="terms-pdf-meta">Versão ${escapeHtml(effective.version)}</p>
        </div>
        <a class="btn btn-gold btn-sm" href="${safeHref}" target="_blank" rel="noopener noreferrer">
          Abrir PDF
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
      .map((sec) => {
        const bodyParagraphs = sec.body
          .split(/\n{2,}/)
          .map((block) => block.trim())
          .filter(Boolean)
          .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
          .join("");
        return `
        <div class="terms-section">
          <h4>${escapeHtml(sec.heading)}</h4>
          ${bodyParagraphs}
        </div>
      `;
      })
      .join("");
    parts.push(clausesHtml);
  }

  parts.push(
    `<p class="terms-version-note">Versão em vigor · ${escapeHtml(effective.version)}</p>`
  );

  containerEl.innerHTML = parts.join("");
  return effective;
}
