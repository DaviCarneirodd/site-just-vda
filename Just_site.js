const BOT_BASE_URL = "https://just-vda-bot.onrender.com";

const CATEGORIAS_MAP = {
  2: { singular: "Dupla", plural: "Duplas", artigo: "A DUPLA", prep: "da dupla", sua: "SUA DUPLA", min: "dupla", mod: "2v2" },
  3: { singular: "Trio", plural: "Trios", artigo: "O TRIO", prep: "do trio", sua: "SEU TRIO", min: "trio", mod: "3v3" },
  4: { singular: "Quarteto", plural: "Quartetos", artigo: "O QUARTETO", prep: "do quarteto", sua: "SEU QUARTETO", min: "quarteto", mod: "4v4" },
  5: { singular: "Quinteto", plural: "Quintetos", artigo: "O QUINTETO", prep: "do quinteto", sua: "SEU QUINTETO", min: "quinteto", mod: "5v5" },
};

const CORES_JOGADORES = ["border-top-green", "border-top-yellow", "border-top-blue", "border-top-red", "border-top-green"];
const BADGES_JOGADORES = ["bg-green", "bg-yellow", "bg-blue", "bg-red", "bg-green"];

let inscricaoAtual = null;
let pagamentoConfirmadoAtual = false;
let intervaloPollingPagamento = null;
let logoBase64 = null;
let ultimoTamanhoRenderizado = 0;
let ultimoValorRenderizado = -1;

let estadoSite = {
  membros_total: 0,
  online_agora: 0,
  convite_url: "https://discord.gg/aR6Rff5yGM",
  inscricao_criada: false,
  inscricoes_abertas: false,
  motivo_fechamento: "sem_inscricao",
  tamanho_equipe: 2,
  valor_por_pessoa: 0.0,
  valor_total_equipe: 0.0,
  chave_pix: "",
  pix_copia_e_cola: "",
  duplas_camp: 0,
  vagas_totais: 0,
  eventos_rolando: [],
  duplas_inscritas: [],
  hall_da_fama: []
};

function formatarReaisJS(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function modalPixEstaAberto() {
  const modal = document.getElementById("modalPix");
  return modal && !modal.classList.contains("hidden") && Boolean(inscricaoAtual) && !pagamentoConfirmadoAtual;
}

// ============================================================================
// MENU DE 3 PONTINHOS (MOBILE) E NAVEGAÇÃO ENTRE ABAS
// ============================================================================
const mobileDotsBtn = document.getElementById("mobileDotsBtn");
const mobileDropdown = document.getElementById("mobileDropdown");

function fecharMenuMobile() {
  if (!mobileDropdown || !mobileDotsBtn) return;
  mobileDropdown.classList.remove("open");
  mobileDotsBtn.setAttribute("aria-expanded", "false");
}

if (mobileDotsBtn && mobileDropdown) {
  mobileDotsBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const aberto = mobileDropdown.classList.toggle("open");
    mobileDotsBtn.setAttribute("aria-expanded", aberto ? "true" : "false");
  });

  document.addEventListener("click", (e) => {
    if (!mobileDropdown.contains(e.target) && !mobileDotsBtn.contains(e.target)) {
      fecharMenuMobile();
    }
  });
}

function navegarPara(secaoId) {
  if (!secaoId) return;
  document.querySelectorAll(".page-section").forEach((sec) => sec.classList.remove("active"));
  document.querySelectorAll(".nav-item, .mobile-nav-item").forEach((item) => item.classList.remove("active"));

  const alvo = document.getElementById(`sec-${secaoId}`);
  const navAlvo = document.querySelector(`.nav-item[data-nav="${secaoId}"]`);
  const mobileAlvo = document.querySelector(`.mobile-nav-item[data-nav="${secaoId}"]`);

  if (alvo) alvo.classList.add("active");
  if (navAlvo) navAlvo.classList.add("active");
  if (mobileAlvo) mobileAlvo.classList.add("active");

  fecharMenuMobile();

  if (secaoId === "duplas") renderizarDuplas();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll(".nav-item, .mobile-nav-item, .brand").forEach((link) => {
  link.addEventListener("click", (e) => {
    e.preventDefault();
    navegarPara(link.dataset.nav);
  });
});

// ============================================================================
// NAVEGAÇÃO LINKADA DO MENU LATERAL DO REGULAMENTO (1 A 8)
// ============================================================================
const regLinks = document.querySelectorAll(".reg-link");
const regBlocks = document.querySelectorAll(".reg-block");

regLinks.forEach((link) => {
  link.addEventListener("click", (e) => {
    e.preventDefault();
    const targetId = link.getAttribute("href").replace("#", "");
    const targetEl = document.getElementById(targetId);

    regLinks.forEach((l) => l.classList.remove("active"));
    link.classList.add("active");

    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
});

window.addEventListener("scroll", () => {
  const secReg = document.getElementById("sec-regulamento");
  if (!secReg || !secReg.classList.contains("active")) return;

  let currentId = "reg-1";
  regBlocks.forEach((block) => {
    const rect = block.getBoundingClientRect();
    if (rect.top <= 160) {
      currentId = block.id;
    }
  });

  regLinks.forEach((l) => {
    l.classList.toggle("active", l.getAttribute("href") === `#${currentId}`);
  });
});

// ============================================================================
// RENDERIZAÇÃO DINÂMICA DO SITE E DA ABA INSCREVER-SE
// ============================================================================
function atualizarFormularioInscricaoDinamico() {
  const semInscricaoBox = document.getElementById("estadoSemInscricaoBox");
  const conteudoAtivoBox = document.getElementById("conteudoInscricaoAtiva");
  const heroPillsContainer = document.getElementById("heroPillsContainer");

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  if (!estadoSite.inscricao_criada) {
    if (semInscricaoBox) semInscricaoBox.classList.remove("hidden");
    if (conteudoAtivoBox) conteudoAtivoBox.classList.add("hidden");
    if (heroPillsContainer) heroPillsContainer.classList.add("hidden");

    setTxt("heroVagasPill", "");
    setTxt("heroValorPill", "");
    setTxt("navEquipesLabel", "Equipes");
    setTxt("mobileEquipesLabel", "👥 Equipes");
    setTxt("heroCtaInscrever", "⚡ Ver Inscrições");
    setTxt("metricDuplas", "0");
    setTxt("metricEquipesLabel", "vagas ocupadas");
    setTxt("metricValor", "--");
    setTxt("campFormatoTitulo", "🏐 Modalidade Competitiva");
    setTxt("campValorTitulo", "💸 Pagamento via Pix");
    setTxt("regModalidadeTexto", "competitiva");
    setTxt("regLimiteDuplas", "em definição");
    setTxt("regValorDupla", "conforme categoria");

    const gridJogadores = document.getElementById("jogadoresDinamicosGrid");
    const resumoLista = document.getElementById("resumoJogadoresLista");
    if (gridJogadores) gridJogadores.innerHTML = "";
    if (resumoLista) resumoLista.innerHTML = "";
    ultimoTamanhoRenderizado = 0;
    ultimoValorRenderizado = -1;
    return;
  }

  if (semInscricaoBox) semInscricaoBox.classList.add("hidden");
  if (conteudoAtivoBox) conteudoAtivoBox.classList.remove("hidden");
  if (heroPillsContainer) heroPillsContainer.classList.remove("hidden");

  const tam = [2, 3, 4, 5].includes(Number(estadoSite.tamanho_equipe)) ? Number(estadoSite.tamanho_equipe) : 2;
  const valPessoa = Number(estadoSite.valor_por_pessoa ?? 0.0);
  const valTotal = Math.round(valPessoa * tam * 100) / 100;
  const cat = CATEGORIAS_MAP[tam];

  const valPessoaFmt = formatarReaisJS(valPessoa);
  const valTotalFmt = formatarReaisJS(valTotal);

  const ocupadas = Number(estadoSite.duplas_camp ?? 0);
  const totais = Number(estadoSite.vagas_totais ?? 0);
  const lotado = totais > 0 && ocupadas >= totais;
  const abertas = Boolean(estadoSite.inscricoes_abertas) && !lotado;

  setTxt("heroVagasPill", `${totais} ${cat.plural.toUpperCase()}`);
  setTxt("heroValorPill", `PIX ${valPessoaFmt.toUpperCase()}`);

  setTxt("navEquipesLabel", cat.plural);
  setTxt("mobileEquipesLabel", `👥 ${cat.plural}`);
  setTxt("heroCtaInscrever", abertas ? `⚡ Inscrever ${cat.sua.toLowerCase()}` : "🔒 Vagas Fechadas");
  setTxt("metricDuplas", `${ocupadas}/${totais}`);
  setTxt("metricEquipesLabel", `${cat.plural.toLowerCase()} inscritas`);
  setTxt("metricValor", valPessoaFmt);

  setTxt("campFormatoTitulo", `🏐 ${totais} ${cat.plural} (${cat.mod})`);
  setTxt("campValorTitulo", `💸 Inscrição ${valPessoaFmt} / jogador`);
  setTxt("tituloAbaEquipes", `${cat.plural.toUpperCase()} INSCRITAS`);
  setTxt("subtituloAbaEquipes", `Lista oficial das equipes confirmadas (${ocupadas}/${totais} vagas ocupadas).`);
  setTxt("regModalidadeTexto", cat.mod);
  setTxt("regLimiteDuplas", `${totais} ${cat.plural.toLowerCase()}`);
  setTxt("regValorDupla", `${valTotalFmt} por ${cat.min}`);

  const contadorResumoEl = document.getElementById("contadorVagasResumo");
  if (contadorResumoEl) {
    contadorResumoEl.textContent = `${ocupadas}/${totais}`;
    contadorResumoEl.style.color = lotado ? "#ef4444" : "#0fe814";
  }

  const tituloPrincipal = document.getElementById("inscreverTituloPrincipal");
  if (tituloPrincipal) {
    tituloPrincipal.innerHTML = `INSCREVA <span class="c-yellow">${cat.sua}</span>`;
  }

  setTxt("subTotalDuplaText", valTotalFmt);
  setTxt("subValorPessoaText", valPessoaFmt);
  setTxt("cardEquipeHeading", cat.artigo);
  setTxt("labelNomeEquipe", `Nome ${cat.prep}`);

  const labelLogo = document.getElementById("labelLogoEquipe");
  if (labelLogo) {
    labelLogo.innerHTML = `Logo ${cat.prep} <span class="muted">(dimensão recomendada: 500x500 px)</span>`;
  }

  setTxt("sumTotalLabel", `Total ${cat.prep}`);
  setTxt("sumTotalValor", valTotalFmt);
  setTxt("stepBtnLabel", `Pagar ${valTotalFmt} no Pix`);

  const avisoFechado = document.getElementById("avisoInscricoesEncerradas");
  const btnPagar = document.getElementById("btnAbrirModalPix");
  if (avisoFechado) {
    if (!abertas) {
      avisoFechado.classList.remove("hidden");
      setTxt("tituloAvisoEncerrado", "🔒 Vagas já foram fechadas!");
      setTxt("textoAvisoEncerrado", "Vagas já foram fechadas, espere até o próximo campeonato.");
    } else {
      avisoFechado.classList.add("hidden");
    }
  }

  if (btnPagar) {
    btnPagar.disabled = !abertas;
    btnPagar.textContent = abertas ? `Pagar ${valTotalFmt} no Pix →` : "🔒 Vagas Fechadas — Aguarde o Próximo Campeonato";
  }

  if (ultimoTamanhoRenderizado !== tam) {
    const gridJogadores = document.getElementById("jogadoresDinamicosGrid");
    if (gridJogadores) {
      let htmlCards = "";
      for (let i = 1; i <= tam; i++) {
        const corCard = CORES_JOGADORES[(i - 1) % CORES_JOGADORES.length];
        const corBadge = BADGES_JOGADORES[(i - 1) % BADGES_JOGADORES.length];
        htmlCards += `
          <div class="form-card ${corCard}">
            <div class="form-card-head">
              <span class="badge-icon ${corBadge}">${i}</span>
              <h2>JOGADOR ${i}</h2>
            </div>
            <div class="field-group">
              <label for="nick_${i}">Nick no jogo</label>
              <input type="text" id="nick_${i}" placeholder="Nick do Jogador ${i}" required />
            </div>
            <div class="field-group">
              <label for="discord_${i}">Usuário do Discord</label>
              <div class="at-input">
                <span>@</span>
                <input type="text" id="discord_${i}" placeholder="nome_de_usuario" required />
              </div>
            </div>
          </div>
        `;
      }
      gridJogadores.innerHTML = htmlCards;
    }
    ultimoTamanhoRenderizado = tam;
  }

  if (ultimoValorRenderizado !== valPessoa || document.getElementById("resumoJogadoresLista")?.children.length !== tam) {
    const resumoLista = document.getElementById("resumoJogadoresLista");
    if (resumoLista) {
      let htmlResumo = "";
      for (let i = 1; i <= tam; i++) {
        htmlResumo += `<div class="sum-row"><span>Jogador ${i}</span><strong>${valPessoaFmt}</strong></div>`;
      }
      resumoLista.innerHTML = htmlResumo;
    }
    ultimoValorRenderizado = valPessoa;
  }
}

// ============================================================================
// SINCRONIZAÇÃO EM TEMPO REAL COM O BOT DO DISCORD (SEM CACHE)
// ============================================================================
async function sincronizarComBot() {
  try {
    const resp = await fetch(`${BOT_BASE_URL}/api/status?t=${Date.now()}`, {
      cache: "no-store"
    });
    if (!resp.ok) return;
    const raw = await resp.json();

    const membrosTotal = raw.membros_total ?? raw.membros_totais ?? 0;
    const onlineAgora = raw.online_agora ?? raw.membros_online ?? 0;
    const conviteUrl = raw.convite_url || raw.convite_discord || estadoSite.convite_url;
    const inscricaoCriada = Boolean(raw.inscricao_criada);
    const duplasCamp = Number(raw.duplas_camp ?? raw.vagas_ocupadas ?? 0);
    const vagasTotais = Number(raw.vagas_totais ?? 0);
    const tamanhoEquipe = [2, 3, 4, 5].includes(Number(raw.tamanho_equipe)) ? Number(raw.tamanho_equipe) : 2;
    const valorPorPessoa = raw.valor_por_pessoa !== undefined ? Number(raw.valor_por_pessoa) : 0.0;
    const valorTotalEquipe = raw.valor_total_equipe !== undefined ? Number(raw.valor_total_equipe) : Math.round(valorPorPessoa * tamanhoEquipe * 100) / 100;
    const chavePix = raw.chave_pix || "";
    const pixCopiaECola = raw.pix_copia_e_cola || chavePix;
    const eventosLista = raw.eventos_rolando || raw.eventos || [];

    estadoSite = {
      ...estadoSite,
      membros_total: membrosTotal,
      online_agora: onlineAgora,
      convite_url: conviteUrl,
      inscricao_criada: inscricaoCriada,
      inscricoes_abertas: Boolean(raw.inscricoes_abertas),
      motivo_fechamento: raw.motivo_fechamento || "sem_inscricao",
      tamanho_equipe: tamanhoEquipe,
      valor_por_pessoa: valorPorPessoa,
      valor_total_equipe: valorTotalEquipe,
      chave_pix: chavePix,
      pix_copia_e_cola: pixCopiaECola,
      duplas_camp: duplasCamp,
      vagas_totais: vagasTotais,
      eventos_rolando: eventosLista,
      duplas_inscritas: raw.duplas_inscritas || [],
      hall_da_fama: raw.hall_da_fama || []
    };

    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setTxt("heroOnlineCount", onlineAgora);
    setTxt("heroMembrosCount", membrosTotal);
    setTxt("metricMembros", membrosTotal);
    setTxt("metricOnline", onlineAgora);
    setTxt("bannerOnlineText", `${onlineAgora} pessoas online agora.`);

    if (conviteUrl) {
      document.querySelectorAll(".discord-invite-link").forEach((a) => {
        a.href = conviteUrl;
      });
    }

    atualizarFormularioInscricaoDinamico();
    renderizarEventosRolando();
    renderizarHallDaFama();
  } catch (err) {
    atualizarFormularioInscricaoDinamico();
  }
}

function renderizarEventosRolando() {
  const container = document.getElementById("rolandoCardsContainer");
  const agendaContainer = document.getElementById("agendaEventosLista");
  const lista = estadoSite.eventos_rolando || [];

  if (container) {
    if (lista.length === 0) {
      container.innerHTML = `
        <div class="info-panel panel-blue empty-full-panel">
          <h3>🏐 Nenhum evento ativo no momento</h3>
          <p>Fique ligado no nosso Discord! Assim que abrirmos inscrições ou votações, elas aparecerão aqui automaticamente.</p>
        </div>`;
    } else {
      container.innerHTML = lista
        .map(
          (ev, idx) => `
          <div class="event-card ${idx % 2 === 0 ? "tilt-left card-accent-yellow" : "tilt-right card-accent-red"}">
            <span class="event-badge ${idx % 2 === 0 ? "badge-blue" : "badge-red"}">${ev.etiqueta || "TORNEIO OFICIAL"}</span>
            <h3 class="event-title">${ev.titulo}</h3>
            <p class="event-text">${ev.descricao || `${ev.local || ""} • Premiação: ${ev.premio || "A definir"}`}</p>
            ${ev.destaque || ev.data ? `<div class="event-counter"><strong>${ev.destaque || ev.data}</strong></div>` : ""}
            <button type="button" class="btn-card-action bg-yellow-btn" style="width:100%; border:none; cursor:pointer;" onclick="navegarPara('inscrever')">
              Inscrever-se agora →
            </button>
          </div>
        `
        )
        .join("");
    }
  }

  if (agendaContainer && lista.length > 0) {
    agendaContainer.innerHTML = lista
      .map(
        (ev) => `
        <div class="info-panel panel-green">
          <h3>🏆 ${ev.titulo}</h3>
          <p>📅 <strong>Data:</strong> ${ev.data || ev.destaque || "Em breve"}</p>
          <p>📍 <strong>Local/Formato:</strong> ${ev.local || "Discord Just VDA"}</p>
          <p>💰 <strong>Premiação:</strong> ${ev.premio || "A definir"}</p>
        </div>
      `
      )
      .join("");
  }
}

function renderizarHallDaFama() {
  const container = document.getElementById("hallDaFamaContainer");
  if (!container) return;

  if (!estadoSite.hall_da_fama || estadoSite.hall_da_fama.length === 0) {
    container.innerHTML = `
      <div class="info-panel panel-yellow empty-hall-panel">
        <h3>🏆 Hall da Fama Vazio</h3>
        <p>Ainda não há campeões registrados. Os vencedores da próxima Copa Just VDA aparecerão eternizados aqui!</p>
      </div>`;
    return;
  }

  container.innerHTML = estadoSite.hall_da_fama
    .map(
      (item, i) => `
      <div class="hall-row ${i === 0 ? "rank-1" : ""}">
        <div class="hall-left">
          <span class="rank-pos ${i === 0 ? "c-yellow" : ""}">${i + 1}</span>
          <div>
            <strong>${item.dupla}</strong>
            <small>${item.jogadores}</small>
          </div>
        </div>
        <span class="hall-score ${i === 0 ? "c-yellow" : ""}">${item.titulos}</span>
      </div>
    `
    )
    .join("");
}

function renderizarDuplas() {
  const grid = document.getElementById("listaDuplasGrid");
  if (!grid) return;

  if (!estadoSite.inscricao_criada) {
    grid.innerHTML = `<div class="info-panel panel-yellow"><p>No momento, sem inscrições disponíveis.</p></div>`;
    return;
  }

  const lista = estadoSite.duplas_inscritas || [];
  if (lista.length === 0) {
    grid.innerHTML = `<div class="info-panel panel-yellow"><p>Nenhuma equipe confirmada ainda (0/${estadoSite.vagas_totais} vagas). Seja a primeira a garantir vaga!</p></div>`;
    return;
  }

  grid.innerHTML = lista
    .map((d) => {
      const jogadoresHtml = (d.jogadores && d.jogadores.length > 0)
        ? d.jogadores.map((j) => `<p>👤 <strong>${j.nick}</strong> (@${j.discord})</p>`).join("")
        : `<p>👤 <strong>${d.jogador1_nick || "-"}</strong> (@${d.jogador1_discord || "-"})</p>
           <p>👤 <strong>${d.jogador2_nick || "-"}</strong> (@${d.jogador2_discord || "-"})</p>`;

      return `
        <div class="info-panel panel-blue">
          <h3>Equipe ${String(d.numero_equipe).padStart(2, "0")} • ${d.nome_dupla}</h3>
          ${jogadoresHtml}
        </div>
      `;
    })
    .join("");
}

// Upload de logo
const logoInput = document.getElementById("logoInput");
if (logoInput) {
  logoInput.addEventListener("change", function () {
    const file = this.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      logoBase64 = e.target.result;
      document.getElementById("logoPreview").innerHTML = `<img src="${logoBase64}" alt="Logo" />`;
    };
    reader.readAsDataURL(file);
  });
}

// ============================================================================
// POLLING AUTOMÁTICO DO PIX -> FECHA MODAL PIX E ABRE POP-UP DE SUCESSO
// ============================================================================
function pararPollingPagamento() {
  if (intervaloPollingPagamento) {
    clearInterval(intervaloPollingPagamento);
    intervaloPollingPagamento = null;
  }
}

function fecharModalSucessoPix() {
  const modalOk = document.getElementById("modalSucessoPix");
  if (modalOk) modalOk.classList.add("hidden");
}

function concluirEFecharModalPorPagamento(dadosConfirmados) {
  pagamentoConfirmadoAtual = true;
  pararPollingPagamento();

  // Fecha o pop-up do QR Code Pix
  document.getElementById("modalPix").classList.add("hidden");

  // Limpa o formulário
  document.getElementById("formInscricao").reset();
  logoBase64 = null;
  document.getElementById("logoPreview").innerHTML = "🖼️";

  const nomeEq = inscricaoAtual?.nome_dupla || "sua equipe";
  const numEq = String(dadosConfirmados.numero_equipe || 1).padStart(2, "0");

  // Abre o novo pop-up de pagamento realizado na tela
  const modalSucesso = document.getElementById("modalSucessoPix");
  if (modalSucesso) {
    document.getElementById("sucessoPopTitulo").textContent = "Pagamento realizado! 🎉";
    document.getElementById("sucessoPopMensagem").innerHTML =
      `Pronto! No servidor do Discord o(a) senhor(a) já está disponível com o cargo <strong>@Inscritos</strong> e a call privada <strong>${nomeEq} • Equipe ${numEq}</strong> liberada. Aproveite o campeonato! 🏆`;
    modalSucesso.classList.remove("hidden");
  }

  inscricaoAtual = null;
  sincronizarComBot();
}

function iniciarPollingPagamentoPix(pedidoId) {
  pararPollingPagamento();
  intervaloPollingPagamento = setInterval(async () => {
    if (!modalPixEstaAberto()) {
      pararPollingPagamento();
      return;
    }
    try {
      const resp = await fetch(`${BOT_BASE_URL}/api/verificar-pagamento/${encodeURIComponent(pedidoId)}?t=${Date.now()}`, {
        cache: "no-store"
      });
      if (!resp.ok) return;
      const data = await resp.json();
      if (data.pago) {
        concluirEFecharModalPorPagamento(data);
      }
    } catch (e) {
      // Continua checando a cada 3 segundos
    }
  }, 3000);
}

// ============================================================================
// RESERVA DE VAGA AO CLICAR EM PAGAR NO PIX + CONFIRMAÇÃO AO SAIR/ATUALIZAR
// ============================================================================
const formInscricao = document.getElementById("formInscricao");
if (formInscricao) {
  formInscricao.addEventListener("submit", async function (e) {
    e.preventDefault();

    if (!estadoSite.inscricao_criada || !estadoSite.inscricoes_abertas) {
      alert("⚠️ Vagas já foram fechadas, espere até o próximo campeonato.");
      return;
    }

    const aceiteBox = document.getElementById("aceiteRegulamento");
    if (!aceiteBox || !aceiteBox.checked) {
      alert("⚠️ Você precisa marcar a caixinha aceitando o regulamento antes de prosseguir para o pagamento Pix.");
      return;
    }

    const tam = [2, 3, 4, 5].includes(Number(estadoSite.tamanho_equipe)) ? Number(estadoSite.tamanho_equipe) : 2;
    const cat = CATEGORIAS_MAP[tam];
    const jogadores = [];

    for (let i = 1; i <= tam; i++) {
      const nickEl = document.getElementById(`nick_${i}`);
      const discEl = document.getElementById(`discord_${i}`);
      const nickVal = (nickEl?.value || "").trim();
      const discVal = (discEl?.value || "").trim().replace(/^@/, "").toLowerCase();

      if (!nickVal || !discVal) {
        alert(`⚠️ Preencha o Nick e o Usuário do Discord do Jogador ${i}.`);
        return;
      }
      jogadores.push({ numero: i, nick: nickVal, discord: discVal });
    }

    const nomeEquipe = document.getElementById("nomeDupla").value.trim();
    const pagadorNome = document.getElementById("pagadorNome").value.trim();
    const pagadorCelular = document.getElementById("pagadorCelular").value.trim();
    const pagadorEmail = document.getElementById("pagadorEmail").value.trim();

    const btnPagar = document.getElementById("btnAbrirModalPix");
    const textoOriginalBtn = btnPagar.textContent;
    btnPagar.disabled = true;
    btnPagar.textContent = "⏳ Gerando QR Code Pix...";

    let pedidoId = `VDA${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    let codigoPixFinal = estadoSite.pix_copia_e_cola || estadoSite.chave_pix;
    let qrImgSrc = `https://api.qrserver.com/v1/create-qr-code/?size=210x210&data=${encodeURIComponent(codigoPixFinal)}`;
    const valorTotalFmt = formatarReaisJS(estadoSite.valor_total_equipe);

    const payloadBase = {
      nome_dupla: nomeEquipe,
      jogadores: jogadores,
      jogador1_nick: jogadores[0]?.nick || "",
      jogador1_discord: jogadores[0]?.discord || "",
      jogador2_nick: jogadores[1]?.nick || "",
      jogador2_discord: jogadores[1]?.discord || "",
      pagador_nome: pagadorNome,
      pagador_celular: pagadorCelular,
      pagador_email: pagadorEmail
    };

    try {
      const respPix = await fetch(`${BOT_BASE_URL}/api/gerar-pix`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBase)
      });
      if (respPix.ok) {
        const dadosPix = await respPix.json();
        if (dadosPix.pedido_id) pedidoId = dadosPix.pedido_id;
        if (dadosPix.pix_copia_e_cola) codigoPixFinal = dadosPix.pix_copia_e_cola;
        if (dadosPix.qr_code_base64) {
          qrImgSrc = `data:image/png;base64,${dadosPix.qr_code_base64}`;
        } else {
          qrImgSrc = `https://api.qrserver.com/v1/create-qr-code/?size=210x210&data=${encodeURIComponent(codigoPixFinal)}`;
        }
        if (dadosPix.vagas_ocupadas !== undefined) {
          estadoSite.duplas_camp = Number(dadosPix.vagas_ocupadas);
          atualizarFormularioInscricaoDinamico();
        }
      } else {
        const errData = await respPix.json().catch(() => ({}));
        alert(`⚠️ ${errData.erro || "Vagas já foram fechadas, espere até o próximo campeonato."}`);
        btnPagar.disabled = false;
        btnPagar.textContent = textoOriginalBtn;
        await sincronizarComBot();
        return;
      }
    } catch (err) {
      // Fallback
    }

    pagamentoConfirmadoAtual = false;
    inscricaoAtual = {
      ...payloadBase,
      pedido_id: pedidoId,
      logo: logoBase64
    };

    document.getElementById("modalPixBadge").textContent = `❖ PAGAMENTO PIX • ${valorTotalFmt}`;
    document.getElementById("modalDuplaTitulo").textContent = `${cat.singular}: ${nomeEquipe}`;
    document.getElementById("modalChavePixDestino").textContent = estadoSite.chave_pix;
    document.getElementById("pixCopiaCola").value = codigoPixFinal;
    document.getElementById("qrCodeImg").src = qrImgSrc;
    document.getElementById("modalPix").classList.remove("hidden");

    iniciarPollingPagamentoPix(pedidoId);

    btnPagar.disabled = false;
    btnPagar.textContent = textoOriginalBtn;
  });
}

async function liberarReservaAtualSeNaoConcluida() {
  pararPollingPagamento();
  if (!inscricaoAtual || pagamentoConfirmadoAtual) return;
  const pid = inscricaoAtual.pedido_id;
  inscricaoAtual = null;

  try {
    await fetch(`${BOT_BASE_URL}/api/liberar-reserva`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pedido_id: pid }),
      keepalive: true
    });
    await sincronizarComBot();
  } catch (e) {
    // Expira automaticamente no backend
  }
}

async function tentarCancelarModalPix() {
  if (modalPixEstaAberto()) {
    const querSair = confirm(
      "⚠️ Se você fechar essa janela antes do pagamento, sua inscrição NÃO será confirmada e sua vaga será cancelada.\n\nTem certeza que deseja fechar?"
    );
    if (!querSair) return;
  }
  document.getElementById("modalPix").classList.add("hidden");
  await liberarReservaAtualSeNaoConcluida();
}

window.addEventListener("beforeunload", (e) => {
  if (modalPixEstaAberto()) {
    const msg = "Se você atualizar ou fechar esta página agora, sua inscrição não será confirmada e sua vaga será cancelada. Tem certeza disso?";
    e.preventDefault();
    e.returnValue = msg;
    return msg;
  }
});

window.addEventListener("pagehide", () => {
  if (inscricaoAtual && !pagamentoConfirmadoAtual) {
    pararPollingPagamento();
    const pid = inscricaoAtual.pedido_id;
    inscricaoAtual = null;
    if (navigator.sendBeacon) {
      const blob = new Blob([JSON.stringify({ pedido_id: pid })], { type: "application/json" });
      navigator.sendBeacon(`${BOT_BASE_URL}/api/liberar-reserva`, blob);
    } else {
      fetch(`${BOT_BASE_URL}/api/liberar-reserva`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pedido_id: pid }),
        keepalive: true
      }).catch(() => {});
    }
  }
});

function copiarCodigoPix() {
  const input = document.getElementById("pixCopiaCola");
  input.select();
  navigator.clipboard.writeText(input.value);
  alert("✅ Código Pix Copia-e-Cola copiado!");
}

// Sincronização em tempo real a cada 3 segundos + ao retornar para a aba
atualizarFormularioInscricaoDinamico();
sincronizarComBot();
setInterval(sincronizarComBot, 3000);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    sincronizarComBot();
  }
});