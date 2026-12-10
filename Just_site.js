const BOT_BASE_URL = "https://just-vda-bot.onrender.com";
const CACHE_STORAGE_KEY = "just_vda_estado_cache_v5";
const PEDIDO_PENDENTE_STORAGE_KEY = "just_vda_pedido_pix_ativo_v1";

const CATEGORIAS_MAP = {
  2: { singular: "Dupla", plural: "Duplas", artigo: "A DUPLA", prep: "da dupla", sua: "SUA DUPLA", min: "dupla", mod: "2v2" },
  3: { singular: "Trio", plural: "Trios", artigo: "O TRIO", prep: "do trio", sua: "SEU TRIO", min: "trio", mod: "3v3" },
  4: { singular: "Quarteto", plural: "Quartetos", artigo: "O QUARTETO", prep: "do quarteto", sua: "SEU QUARTETO", min: "quarteto", mod: "4v4" },
  5: { singular: "Quinteto", plural: "Quintetos", artigo: "O QUINTETO", prep: "do quinteto", sua: "SEU QUINTETO", min: "quinteto", mod: "5v5" },
};

const CORES_JOGADORES = ["border-top-green", "border-top-red", "border-top-gold", "border-top-green", "border-top-red"];
const BADGES_JOGADORES = ["bg-green", "bg-red", "bg-gold", "bg-green", "bg-red"];
const MUSICAS_PADRAO_GITHUB = ["musica1.mp3", "musica2.mp3", "musica3.mp3"];

let inscricaoAtual = null;
let pagamentoConfirmadoAtual = false;
let intervaloPollingPagamento = null;
let intervaloTimerPix = null;
let segundosRestantesPix = 15 * 60;
let logoBase64 = null;
let ultimoTamanhoRenderizado = 0;
let ultimoValorRenderizado = -1;
let campeonatoSelecionadoId = "";
let eventoAoVivoSelecionadoId = "";

let listaClipesAtuais = [];
let indiceClipeAtual = 0;
let assinaturaClipesAnterior = "";
let listaMusicasAtuais = [];
let indiceMusicaAtual = 0;
let somClipeAtivo = false;

let categoriaRankingHome = "2";
let categoriaRankingPage = "2";

let assinaturaAoVivoAnterior = "";

let estadoSite = {
  membros_total: 4,
  online_agora: 1,
  convite_url: "https://discord.gg/aR6Rff5yGM",
  clipes_videos: [],
  clipes_musicas: [],
  tem_campeonato_hoje: false,
  eventos_ao_vivo: [],
  inscricao_criada: false,
  campeonato_ativo_id: "",
  campeonatos: [],
  inscricoes_abertas: false,
  lotado_definitivo: false,
  lotado_temporario: false,
  dia_campeonato: "",
  tamanho_equipe: 2,
  valor_por_pessoa: 0.0,
  valor_premiacao: 0.0,
  valor_total_equipe: 0.0,
  duplas_camp: 0,
  vagas_totais: 0,
  eventos_rolando: [],
  duplas_inscritas: [],
  ranking_categorias: { "2": [], "3": [], "4": [], "5": [] }
};

function salvarCacheLocalEstado(estado) {
  try {
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(estado));
  } catch (e) {}
}

function carregarCacheLocalEstado() {
  try {
    const salvo = localStorage.getItem(CACHE_STORAGE_KEY);
    if (salvo) {
      const obj = JSON.parse(salvo);
      if (obj && typeof obj === "object") {
        estadoSite = { ...estadoSite, ...obj };
      }
    }
  } catch (e) {}
}

function salvarPedidoPendenteSessao(dadosPedido) {
  try {
    if (!dadosPedido) {
      sessionStorage.removeItem(PEDIDO_PENDENTE_STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(PEDIDO_PENDENTE_STORAGE_KEY, JSON.stringify(dadosPedido));
  } catch (e) {}
}

function carregarPedidoPendenteSessao() {
  try {
    const raw = sessionStorage.getItem(PEDIDO_PENDENTE_STORAGE_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj || !obj.pedido_id) return null;
    if (obj.expira_em_ms && Date.now() >= Number(obj.expira_em_ms)) {
      sessionStorage.removeItem(PEDIDO_PENDENTE_STORAGE_KEY);
      return null;
    }
    return obj;
  } catch (e) {
    return null;
  }
}

function formatarReaisJS(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function escaparHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function modalPixEstaAberto() {
  const modal = document.getElementById("modalPix");
  return modal && !modal.classList.contains("hidden") && Boolean(inscricaoAtual) && !pagamentoConfirmadoAtual;
}

// ============================================================================
// CLASSIFICAÇÃO DE STATUS DOS CAMPEONATOS (VERDE / VERMELHO / CINZA BLOQUEADO)
// ============================================================================
function classificarStatusCampeonato(c) {
  const lotadoDef = Boolean(c.lotado_definitivo);
  const lotadoTemp = Boolean(c.lotado_temporario);
  const emAndamento = c.motivo_fechamento === "em_andamento";
  const abertas = Boolean(c.inscricoes_abertas) && !lotadoDef && !lotadoTemp && !emAndamento;

  if (abertas) {
    return {
      tipo: "aberto",
      acessivel: true,
      cardClass: "card-status-open",
      badgeClass: "badge-green",
      badgeText: "🟢 INSCRIÇÕES ABERTAS",
      btnClass: "bg-green-btn",
      btnText: "⚡ Inscrever-se agora →",
      panelClass: "panel-green",
      agendaStatus: "🟢 Inscrições Abertas"
    };
  }

  if (lotadoDef || lotadoTemp || emAndamento) {
    const msgLotado = emAndamento
      ? "🔴 CAMPEONATO EM ANDAMENTO"
      : (lotadoTemp ? "🔴 ÚLTIMA VAGA EM PAGAMENTO" : "🔴 VAGAS ESGOTADAS");
    return {
      tipo: "lotado",
      acessivel: true,
      cardClass: "card-status-closed",
      badgeClass: "badge-red",
      badgeText: msgLotado,
      btnClass: "bg-closed-btn",
      btnText: emAndamento ? "⚔️ Em andamento • Acompanhe no Ao Vivo" : "🔒 Vagas preenchidas • Aguarde o próximo",
      panelClass: "panel-red",
      agendaStatus: emAndamento ? "🔴 Em Andamento" : "🔴 Vagas Esgotadas"
    };
  }

  const prevTxt = c.liberacao_prevista
    ? `⚪ ABRE DIA ${c.liberacao_prevista}`
    : "⚪ EM BREVE • APÓS 1 DIA DE PAUSA";
  const agendaTxt = c.liberacao_prevista
    ? `⚪ Abre dia ${c.liberacao_prevista} (após 1 dia de pausa)`
    : "⚪ Em breve (após 1 dia de pausa do anterior)";

  return {
    tipo: "futuro",
    acessivel: false,
    cardClass: "card-status-gray card-locked-future",
    badgeClass: "badge-gray",
    badgeText: prevTxt,
    btnClass: "bg-gray-btn",
    btnText: "🔒 Inscrição ainda não liberada",
    panelClass: "panel-gray",
    agendaStatus: agendaTxt
  };
}

// ============================================================================
// PLAYER EM LOOP DOS VÍDEOS DE #CLIPES-DO-INICIO + PLAYLIST DE MÚSICAS
// ============================================================================
function tocarMusicaPorIndice(idx) {
  const audioEl = document.getElementById("clipesMusicaPlayer");
  if (!audioEl) return;

  const playlist = (listaMusicasAtuais && listaMusicasAtuais.length > 0)
    ? listaMusicasAtuais.map((m) => m.url)
    : MUSICAS_PADRAO_GITHUB;

  if (!playlist || playlist.length === 0) return;

  indiceMusicaAtual = idx % playlist.length;
  audioEl.src = playlist[indiceMusicaAtual];
  audioEl.volume = 0.45;

  if (somClipeAtivo) {
    audioEl.play().catch(() => {});
  }
}

const audioClipesEl = document.getElementById("clipesMusicaPlayer");
if (audioClipesEl) {
  audioClipesEl.addEventListener("ended", () => {
    tocarMusicaPorIndice(indiceMusicaAtual + 1);
  });
  audioClipesEl.addEventListener("error", () => {
    if (listaMusicasAtuais.length > 1) {
      tocarMusicaPorIndice(indiceMusicaAtual + 1);
    }
  });
}

function tocarClipePorIndice(idx) {
  const videoEl = document.getElementById("clipesLoopPlayer");
  const overlayEl = document.getElementById("clipesPlayerOverlay");
  const autorEl = document.getElementById("clipesAutorTexto");

  if (!videoEl || !overlayEl) return;

  if (!listaClipesAtuais || listaClipesAtuais.length === 0) {
    videoEl.pause();
    videoEl.removeAttribute("src");
    videoEl.classList.add("hidden");
    overlayEl.classList.add("hidden");
    if (audioClipesEl) audioClipesEl.pause();
    return;
  }

  indiceClipeAtual = idx % listaClipesAtuais.length;
  const clipe = listaClipesAtuais[indiceClipeAtual];

  videoEl.classList.remove("hidden");
  overlayEl.classList.remove("hidden");
  if (autorEl) {
    autorEl.textContent = `🎬 Clipe por ${clipe.autor || "Jogador"} (${indiceClipeAtual + 1}/${listaClipesAtuais.length})`;
  }

  videoEl.muted = true;
  videoEl.src = clipe.url;
  videoEl.loop = (listaClipesAtuais.length === 1);
  videoEl.play().catch(() => {});
}

function sincronizarPlayerClipes(novosClipes, novasMusicas) {
  const lista = Array.isArray(novosClipes) ? novosClipes : [];
  listaMusicasAtuais = Array.isArray(novasMusicas) ? novasMusicas : [];

  const assinaturaNova = lista.map((c) => c.id || c.url).join("|");
  if (assinaturaNova === assinaturaClipesAnterior) return;

  assinaturaClipesAnterior = assinaturaNova;
  listaClipesAtuais = lista;
  tocarClipePorIndice(0);
}

function alternarSomClipe() {
  const audioEl = document.getElementById("clipesMusicaPlayer");
  const btnSom = document.getElementById("btnToggleSomClipe");
  if (!audioEl || !btnSom) return;

  somClipeAtivo = !somClipeAtivo;
  if (somClipeAtivo) {
    btnSom.textContent = "🔊 Som ligado";
    if (!audioEl.src) {
      tocarMusicaPorIndice(indiceMusicaAtual);
    } else {
      audioEl.play().catch(() => {});
    }
  } else {
    btnSom.textContent = "🔇 Ativar som";
    audioEl.pause();
  }
}

window.alternarSomClipe = alternarSomClipe;

const clipesVideoEl = document.getElementById("clipesLoopPlayer");
if (clipesVideoEl) {
  clipesVideoEl.addEventListener("ended", () => {
    if (listaClipesAtuais.length > 0) {
      tocarClipePorIndice(indiceClipeAtual + 1);
    }
  });
}

// ============================================================================
// MENU MOBILE E NAVEGAÇÃO ENTRE ABAS
// ============================================================================
function fecharMenuMobile() {
  const mobileDropdown = document.getElementById("mobileDropdown");
  const mobileDotsBtn = document.getElementById("mobileDotsBtn");
  if (!mobileDropdown || !mobileDotsBtn) return;
  mobileDropdown.classList.remove("open");
  mobileDotsBtn.setAttribute("aria-expanded", "false");
}

function navegarPara(secaoId, atualizarHash = true) {
  const limpa = String(secaoId || "inicio").replace(/^#/, "").trim() || "inicio";
  const alvo = document.getElementById(`sec-${limpa}`);
  if (!alvo) return;

  document.querySelectorAll(".page-section").forEach((sec) => sec.classList.remove("active"));
  document.querySelectorAll(".nav-item, .mobile-nav-item").forEach((item) => item.classList.remove("active"));

  alvo.classList.add("active");

  const navAlvo = document.querySelector(`.nav-item[data-nav="${limpa}"]`);
  const mobileAlvo = document.querySelector(`.mobile-nav-item[data-nav="${limpa}"]`);
  if (navAlvo) navAlvo.classList.add("active");
  if (mobileAlvo) mobileAlvo.classList.add("active");

  if (atualizarHash && window.location.hash !== `#${limpa}`) {
    history.replaceState(null, "", `#${limpa}`);
  }

  fecharMenuMobile();

  if (limpa === "duplas") renderizarDuplas();
  if (limpa === "ranking") renderizarPaginaRanking();
  if (limpa === "aovivo") renderizarAoVivo(true);
  if (limpa === "campeonato") atualizarAbaCampeonato();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

window.navegarPara = navegarPara;

function abrirCampeonatoNaInscricao(campId) {
  const lista = estadoSite.campeonatos || [];
  const alvo = lista.find((c) => c.id === campId);
  if (!alvo) return;

  const st = classificarStatusCampeonato(alvo);
  if (!st.acessivel) {
    return;
  }

  campeonatoSelecionadoId = campId;
  atualizarFormularioInscricaoDinamico();
  navegarPara("inscrever", true);
}

window.abrirCampeonatoNaInscricao = abrirCampeonatoNaInscricao;

function inicializarNavegacao() {
  const mobileDotsBtn = document.getElementById("mobileDotsBtn");
  const mobileDropdown = document.getElementById("mobileDropdown");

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

  document.querySelectorAll("[data-nav]").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      navegarPara(link.dataset.nav, true);
    });
  });

  window.addEventListener("hashchange", () => {
    const hashAtual = window.location.hash.replace("#", "").trim();
    if (hashAtual && document.getElementById(`sec-${hashAtual}`)) {
      navegarPara(hashAtual, false);
    }
  });

  const hashInicial = window.location.hash.replace("#", "").trim();
  if (hashInicial && document.getElementById(`sec-${hashInicial}`)) {
    navegarPara(hashInicial, false);
  }
}

// ============================================================================
// NAVEGAÇÃO LINKADA DO MENU LATERAL DO REGULAMENTO (1 A 9)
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
// RENDERIZAÇÃO DINÂMICA DO SITE, ABA CAMPEONATO E ABA INSCREVER-SE
// ============================================================================
function obterCampeonatoAtualEmCurso() {
  const lista = estadoSite.campeonatos || [];
  if (lista.length === 0) return null;
  const atual = lista.find((c) => {
    const st = classificarStatusCampeonato(c);
    return st.acessivel;
  });
  return atual || null;
}

function obterCampeonatoSelecionadoOuAtivo() {
  const lista = estadoSite.campeonatos || [];
  if (lista.length === 0) return null;

  if (campeonatoSelecionadoId) {
    const achado = lista.find((c) => c.id === campeonatoSelecionadoId);
    if (achado && classificarStatusCampeonato(achado).acessivel) {
      return achado;
    }
  }
  return obterCampeonatoAtualEmCurso();
}

function atualizarAbaCampeonato() {
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setTxt("campBannerOnlineText", `${estadoSite.online_agora} pessoas online agora.`);

  const camps = estadoSite.campeonatos || [];
  const atual = obterCampeonatoAtualEmCurso();
  const proximo = atual || camps[0] || null;

  if (!proximo) {
    setTxt("campSubKicker", "CAMPEONATO OFICIAL DE JUST VOLLEYBALL");
    setTxt("campWidgetDiaLabel", "EM BREVE");
    setTxt("campWidgetVagasOcup", "0");
    setTxt("campWidgetVagasTot", " / 32 equipes");
    setTxt("campWidgetPremiacao", "--");
    setTxt("campWidgetPremiacaoSub", "premiação do campeonato");
    setTxt("campWidgetValor", "--");
    setTxt("campWidgetValorSub", "por jogador inscrito");
    setTxt("campStep3Titulo", "PAGUE NO PIX");
    setTxt("campAgendaTitulo", "Nenhum campeonato agendado no momento");
    const bar = document.getElementById("campWidgetProgressBar");
    if (bar) bar.style.width = "0%";
    const badge = document.getElementById("campWidgetStatusBadge");
    if (badge) badge.innerHTML = `<span class="status-dot-red"></span> Sem inscrições abertas`;
    const btnInsc = document.getElementById("campBtnInscrever");
    if (btnInsc) {
      btnInsc.disabled = true;
      btnInsc.textContent = "Inscrições em breve";
    }
    return;
  }

  const tam = [2, 3, 4, 5].includes(Number(proximo.tamanho_equipe)) ? Number(proximo.tamanho_equipe) : 2;
  const cat = CATEGORIAS_MAP[tam];
  const st = classificarStatusCampeonato(proximo);
  const ocup = Number(proximo.vagas_ocupadas ?? 0);
  const tot = Math.max(1, Number(proximo.vagas_totais ?? 32));
  const pct = Math.min(100, Math.round((ocup / tot) * 100));
  const valPessoaFmt = formatarReaisJS(proximo.valor_por_pessoa);
  const valTotalFmt = formatarReaisJS(proximo.valor_total_equipe);
  const valPremFmt = Number(proximo.valor_premiacao || 0) > 0 ? formatarReaisJS(proximo.valor_premiacao) : "A definir";

  setTxt("campSubKicker", `CAMPEONATO DE JUST VOLLEYBALL • ${cat.plural.toUpperCase()} (${cat.mod})`);
  setTxt("campWidgetDiaLabel", proximo.dia_campeonato ? `DIA ${proximo.dia_campeonato}` : "CAMPEONATO OFICIAL");
  setTxt("campWidgetVagasOcup", String(ocup));
  setTxt("campWidgetVagasTot", ` / ${tot} ${cat.plural.toLowerCase()}`);

  setTxt("campWidgetPremiacao", valPremFmt);
  setTxt("campWidgetPremiacaoSub", `premiação para ${cat.min} campeã`);
  setTxt("campWidgetValor", valPessoaFmt);
  setTxt("campWidgetValorSub", `por jogador (${valTotalFmt} ${cat.min})`);
  setTxt("campStep3Titulo", `PAGUE ${valTotalFmt.toUpperCase()} NO PIX`);

  const bar = document.getElementById("campWidgetProgressBar");
  if (bar) bar.style.width = `${pct}%`;

  const badge = document.getElementById("campWidgetStatusBadge");
  if (badge) {
    badge.innerHTML = st.tipo === "aberto"
      ? `<span class="status-dot-green"></span> Inscrições abertas`
      : (st.tipo === "lotado"
          ? `<span class="status-dot-red"></span> Inscrições fechadas`
          : `<span class="status-dot-red"></span> Ainda não liberada`);
  }

  const btnInsc = document.getElementById("campBtnInscrever");
  if (btnInsc) {
    btnInsc.disabled = !st.acessivel;
    btnInsc.textContent = st.tipo === "aberto"
      ? `Inscrever ${cat.min} →`
      : (st.tipo === "lotado" ? "Ver vagas preenchidas →" : "Inscrição em breve");
  }

  const diaStr = proximo.dia_campeonato ? `DIA ${proximo.dia_campeonato}` : "PRÓXIMA EDIÇÃO";
  const statusAgendaNota = st.tipo === "aberto"
    ? "Inscrições abertas agora!"
    : (st.tipo === "lotado" ? "Vagas preenchidas!" : "Inscrições ainda fechadas (abrem após o dia de descanso).");

  setTxt("campAgendaTitulo", `${diaStr} • ${cat.plural.toUpperCase()} (${cat.mod}) — ${statusAgendaNota}`);
  const agendaP = document.getElementById("campAgendaTexto");
  if (agendaP) {
    agendaP.innerHTML = `Fique ligado no canal de <strong>#inscritos</strong> no Discord — toda a divulgação oficial dos horários, chamadas e confrontos sai por lá!`;
  }
}

function atualizarInterfaceCompleta() {
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setTxt("heroOnlineCount", estadoSite.online_agora);
  setTxt("heroMembrosCount", estadoSite.membros_total);
  setTxt("metricOnline", estadoSite.online_agora);
  setTxt("metricMembros", estadoSite.membros_total);
  setTxt("bannerOnlineText", `${estadoSite.online_agora} pessoas online agora.`);

  setTxt("navEquipesLabel", "Equipes");
  setTxt("mobileEquipesLabel", "👥 Equipes");

  document.querySelectorAll(".live-dot-indicator").forEach((dot) => {
    dot.classList.toggle("is-live-today", Boolean(estadoSite.tem_campeonato_hoje));
  });

  if (estadoSite.convite_url) {
    document.querySelectorAll(".discord-invite-link").forEach((a) => {
      a.href = estadoSite.convite_url;
    });
  }

  sincronizarPlayerClipes(estadoSite.clipes_videos, estadoSite.clipes_musicas);
  atualizarFormularioInscricaoDinamico();
  atualizarAbaCampeonato();
  renderizarEventosRolando();
  renderizarRankingHome();

  const secDuplas = document.getElementById("sec-duplas");
  if (secDuplas && secDuplas.classList.contains("active")) {
    renderizarDuplas();
  }
  const secRanking = document.getElementById("sec-ranking");
  if (secRanking && secRanking.classList.contains("active")) {
    renderizarPaginaRanking();
  }
  const secAoVivo = document.getElementById("sec-aovivo");
  if (secAoVivo && secAoVivo.classList.contains("active")) {
    renderizarAoVivo(false);
  }
}

function atualizarFormularioInscricaoDinamico() {
  const semInscricaoBox = document.getElementById("estadoSemInscricaoBox");
  const conteudoAtivoBox = document.getElementById("conteudoInscricaoAtiva");
  const heroPillsContainer = document.getElementById("heroPillsContainer");

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  const camp = obterCampeonatoSelecionadoOuAtivo();

  if (!camp) {
    if (semInscricaoBox) semInscricaoBox.classList.remove("hidden");
    if (conteudoAtivoBox) conteudoAtivoBox.classList.add("hidden");
    if (heroPillsContainer) heroPillsContainer.classList.add("hidden");

    setTxt("heroVagasPill", "");
    setTxt("heroValorPill", "");
    setTxt("heroCtaInscrever", "⚡ Ver Inscrições");
    setTxt("heroDataCampMini", "Confira na agenda oficial");
    setTxt("heroStatusInscMini", "Sem inscrições abertas no momento");
    setTxt("metricDuplas", "--");
    setTxt("metricValor", "--");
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

  campeonatoSelecionadoId = camp.id;

  if (semInscricaoBox) semInscricaoBox.classList.add("hidden");
  if (conteudoAtivoBox) conteudoAtivoBox.classList.remove("hidden");
  if (heroPillsContainer) heroPillsContainer.classList.remove("hidden");

  const tam = [2, 3, 4, 5].includes(Number(camp.tamanho_equipe)) ? Number(camp.tamanho_equipe) : 2;
  const valPessoa = Number(camp.valor_por_pessoa ?? 0.0);
  const valTotal = Math.round(valPessoa * tam * 100) / 100;
  const cat = CATEGORIAS_MAP[tam];

  const valPessoaFmt = formatarReaisJS(valPessoa);
  const valTotalFmt = formatarReaisJS(valTotal);

  const ocupadas = Number(camp.vagas_ocupadas ?? 0);
  const totais = Number(camp.vagas_totais ?? 0);
  const lotadoDef = Boolean(camp.lotado_definitivo);
  const lotadoTemp = Boolean(camp.lotado_temporario);
  const abertas = Boolean(camp.inscricoes_abertas) && !lotadoDef && !lotadoTemp && camp.motivo_fechamento !== "em_andamento";

  setTxt("heroVagasPill", `${totais} ${cat.plural.toUpperCase()}`);
  setTxt("heroValorPill", `PIX ${valPessoaFmt.toUpperCase()}`);

  setTxt(
    "heroCtaInscrever",
    abertas ? `⚡ Inscrever ${cat.sua.toLowerCase()} →` : (lotadoTemp ? "⏳ Última Vaga em Pagamento" : "🔴 Vagas Esgotadas")
  );
  setTxt("heroDataCampMini", camp.dia_campeonato || "Confira na agenda");
  setTxt(
    "heroStatusInscMini",
    abertas ? `Abertas (${ocupadas}/${totais})` : (lotadoTemp ? "Última vaga em pagamento..." : "Vagas esgotadas")
  );

  setTxt("metricDuplas", `${ocupadas}/${totais}`);
  setTxt("metricValor", valPessoaFmt);

  setTxt("regModalidadeTexto", cat.mod);
  setTxt("regLimiteDuplas", `${totais} ${cat.plural.toLowerCase()}`);
  setTxt("regValorDupla", `${valTotalFmt} por ${cat.min}`);

  const contadorResumoEl = document.getElementById("contadorVagasResumo");
  if (contadorResumoEl) {
    contadorResumoEl.textContent = `${ocupadas}/${totais}`;
    contadorResumoEl.style.color = abertas ? "#16c638" : "#e11d1d";
  }

  const tituloPrincipal = document.getElementById("inscreverTituloPrincipal");
  if (tituloPrincipal) {
    tituloPrincipal.innerHTML = `INSCREVA <span class="c-green">${cat.sua}</span>`;
  }

  setTxt("subTotalDuplaText", valTotalFmt);
  setTxt("subValorPessoaText", valPessoaFmt);
  setTxt("cardEquipeHeading", cat.artigo);
  setTxt("labelNomeEquipe", `Nome ${cat.prep}`);
  setTxt("labelLogoEquipe", `Logo ${cat.prep}`);

  setTxt("sumTotalLabel", `Total ${cat.prep}`);
  setTxt("sumTotalValor", valTotalFmt);
  setTxt("stepBtnLabel", `Pagar ${valTotalFmt} no Pix`);

  const avisoFechado = document.getElementById("avisoInscricoesEncerradas");
  const btnPagar = document.getElementById("btnAbrirModalPix");
  if (avisoFechado) {
    if (!abertas) {
      avisoFechado.classList.remove("hidden");
      if (lotadoTemp) {
        setTxt("tituloAvisoEncerrado", "⏳ Última vaga reservada em pagamento!");
        setTxt("textoAvisoEncerrado", "Uma equipe está finalizando o Pix agora. Se ela cancelar ou fechar a aba, a vaga volta automaticamente para você!");
      } else {
        setTxt("tituloAvisoEncerrado", "🔴 Vagas já foram fechadas!");
        setTxt("textoAvisoEncerrado", "Vagas já foram fechadas, espere até o próximo campeonato.");
      }
    } else {
      avisoFechado.classList.add("hidden");
    }
  }

  if (btnPagar) {
    btnPagar.disabled = !abertas;
    if (abertas) {
      btnPagar.textContent = `Pagar ${valTotalFmt} no Pix →`;
    } else if (lotadoTemp) {
      btnPagar.textContent = "⏳ Aguardando Pagamento da Última Vaga...";
    } else {
      btnPagar.textContent = "🔴 Vagas Fechadas — Aguarde o Próximo Campeonato";
    }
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
// SINCRONIZAÇÃO EM TEMPO REAL
// ============================================================================
async function sincronizarComBot() {
  try {
    const resp = await fetch(`${BOT_BASE_URL}/api/status?t=${Date.now()}`, {
      cache: "no-store"
    });
    if (!resp.ok) throw new Error("Bot iniciando");
    const raw = await resp.json();

    if (raw.erro && (!raw.campeonatos || raw.campeonatos.length === 0)) {
      throw new Error(raw.erro);
    }

    const membrosTotal = raw.membros_total ?? raw.membros_totais ?? 0;
    const onlineAgora = raw.online_agora ?? raw.membros_online ?? 0;
    const conviteUrl = raw.convite_url || raw.convite_discord || estadoSite.convite_url;
    const campeonatosLista = Array.isArray(raw.campeonatos) ? raw.campeonatos : [];
    const clipesLista = Array.isArray(raw.clipes_videos) ? raw.clipes_videos : [];
    const musicasLista = Array.isArray(raw.clipes_musicas) ? raw.clipes_musicas : [];
    const eventosAoVivo = Array.isArray(raw.eventos_ao_vivo) ? raw.eventos_ao_vivo : [];
    const temHoje = Boolean(raw.tem_campeonato_hoje);

    estadoSite = {
      ...estadoSite,
      membros_total: membrosTotal > 0 ? membrosTotal : estadoSite.membros_total,
      online_agora: onlineAgora,
      convite_url: conviteUrl,
      clipes_videos: clipesLista,
      clipes_musicas: musicasLista,
      tem_campeonato_hoje: temHoje,
      eventos_ao_vivo: eventosAoVivo,
      inscricao_criada: campeonatosLista.length > 0,
      campeonato_ativo_id: raw.campeonato_ativo_id || (campeonatosLista[0]?.id || ""),
      campeonatos: campeonatosLista,
      inscricoes_abertas: Boolean(raw.inscricoes_abertas),
      lotado_definitivo: Boolean(raw.lotado_definitivo),
      lotado_temporario: Boolean(raw.lotado_temporario),
      dia_campeonato: raw.dia_campeonato || "",
      tamanho_equipe: raw.tamanho_equipe || 2,
      valor_por_pessoa: raw.valor_por_pessoa || 0.0,
      valor_premiacao: raw.valor_premiacao || 0.0,
      valor_total_equipe: raw.valor_total_equipe || 0.0,
      duplas_camp: raw.duplas_camp || 0,
      vagas_totais: raw.vagas_totais || 0,
      eventos_rolando: raw.eventos_rolando || raw.eventos || [],
      duplas_inscritas: raw.duplas_inscritas || [],
      ranking_categorias: raw.ranking_categorias || { "2": [], "3": [], "4": [], "5": [] }
    };

    salvarCacheLocalEstado(estadoSite);
    atualizarInterfaceCompleta();
  } catch (err) {
    atualizarInterfaceCompleta();
    setTimeout(sincronizarComBot, 2500);
  }
}

// ============================================================================
// ABA AO VIVO (ÁRVORE BILATERAL RESPONSIVA + BANNER CAMPEÃO + HORÁRIO FIXO)
// ============================================================================
function selecionarEventoAoVivo(evId) {
  eventoAoVivoSelecionadoId = evId;
  renderizarAoVivo(true);
}

window.selecionarEventoAoVivo = selecionarEventoAoVivo;

function renderizarCardPartidaArvore(p, isFinal = false) {
  const eq1 = p.eq1 || { nome_dupla: "A definir", numero_equipe: 0 };
  const eq2 = p.eq2 || { nome_dupla: "BYE (Avança)", numero_equipe: 0 };
  const fin = p.status === "finalizada";
  const v1 = fin && Number(p.vencedor) === Number(eq1.numero_equipe);
  const v2 = fin && eq2.numero_equipe && Number(p.vencedor) === Number(eq2.numero_equipe);
  const badgeStatus = p.wo ? "W.O." : (fin ? "FIM" : "AO VIVO");

  return `
    <div class="tree-match-card ${isFinal ? "is-grand-final" : ""} ${fin ? "is-finished" : "is-live"}">
      <div class="tmc-head">
        <span>${isFinal ? "🏆 GRANDE FINAL" : `CHAVE ${escaparHtml(p.chave)} • MD3`}</span>
        <span class="tmc-status-tag ${fin ? "fin" : "live"}">${badgeStatus}</span>
      </div>
      <div class="tmc-team ${v1 ? "winner" : (fin ? "loser" : "")}">
        <div class="tmc-team-info">
          <div class="rk-mini-logo">${renderizarLogoHtml(eq1.logo, eq1.nome_dupla)}</div>
          <span class="tmc-name" title="${escaparHtml(eq1.nome_dupla)}">${escaparHtml(eq1.nome_dupla)}</span>
        </div>
        <span class="tmc-score">${p.placar1 ?? 0}</span>
      </div>
      <div class="tmc-team ${v2 ? "winner" : (fin ? "loser" : "")}">
        <div class="tmc-team-info">
          <div class="rk-mini-logo">${renderizarLogoHtml(eq2.logo, eq2.nome_dupla)}</div>
          <span class="tmc-name" title="${escaparHtml(eq2.nome_dupla)}">${escaparHtml(eq2.nome_dupla)}</span>
        </div>
        <span class="tmc-score">${p.placar2 ?? 0}</span>
      </div>
    </div>
  `;
}

function renderizarAoVivo(forcar = false) {
  const seletorBox = document.getElementById("aoVivoEventosSeletorBox");
  const stripEl = document.getElementById("aoVivoEventsStrip");
  const container = document.getElementById("aoVivoConteudoPrincipal");
  const tituloEl = document.getElementById("aoVivoTituloPrincipal");

  if (!container) return;

  const eventos = estadoSite.eventos_ao_vivo || [];
  if (eventos.length === 0) {
    if (seletorBox) seletorBox.classList.add("hidden");
    container.innerHTML = `
      <div class="info-panel panel-red live-box-center">
        <span class="live-badge-big">● AGUARDANDO INÍCIO DA RODADA</span>
        <h3>Nenhuma partida em andamento neste momento</h3>
        <p>Quando o campeonato começar, o chaveamento Mata-Mata MD3 e os placares aparecerão aqui em tempo real.</p>
      </div>`;
    return;
  }

  if (seletorBox) seletorBox.classList.remove("hidden");

  let selecionado = eventos.find((e) => e.id === eventoAoVivoSelecionadoId) || eventos[0];
  eventoAoVivoSelecionadoId = selecionado.id;

  const assinaturaAtual = JSON.stringify({
    id: selecionado.id,
    status: selecionado.status_evento,
    campeao: selecionado.campeao_oficial,
    partidas: selecionado.partidas,
    ultima_atualizacao: selecionado.ultima_atualizacao
  });

  if (!forcar && assinaturaAtual === assinaturaAoVivoAnterior && container.innerHTML.trim() !== "") {
    return;
  }

  assinaturaAoVivoAnterior = assinaturaAtual;

  if (stripEl) {
    stripEl.innerHTML = eventos
      .map((ev) => {
        const ativo = ev.id === selecionado.id;
        const statusLabel = ev.status_evento === "encerrado"
          ? "ENCERRADO"
          : (ev.status_evento === "em_andamento" ? "🟢 EM ANDAMENTO" : "📅 EM BREVE");
        return `
          <div class="av-event-pill-card ${ativo ? "active" : ""}" onclick="selecionarEventoAoVivo('${ev.id}')">
            <small>${escaparHtml(ev.categoria_plural.toUpperCase())} • ${escaparHtml(ev.modalidade)}</small>
            <strong>${escaparHtml(ev.titulo)}</strong>
            <small>Dia ${escaparHtml(ev.dia_campeonato)} • ${statusLabel}</small>
          </div>
        `;
      })
      .join("");
  }

  if (tituloEl) {
    tituloEl.innerHTML = `${escaparHtml(selecionado.titulo.toUpperCase())} <span class="c-green">(${escaparHtml(selecionado.modalidade)})</span>`;
  }

  let html = "";

  if (selecionado.campeao_oficial) {
    const campObj = selecionado.campeao_oficial;
    const jogsCamp = (campObj.jogadores || []).map((j) => escaparHtml(j.nick)).join(" & ") || "-";
    html += `
      <div class="champion-gold-slate-banner">
        <div class="cgs-trophy">🏆</div>
        <div class="cgs-kicker">CAMPEÕES • ${escaparHtml(selecionado.titulo.toUpperCase())}</div>
        <div class="cgs-logo-frame">${renderizarLogoHtml(campObj.logo, campObj.nome_dupla)}</div>
        <h2 class="cgs-team-name">${escaparHtml(campObj.nome_dupla)}</h2>
        <p class="cgs-players-line">${jogsCamp} • Dia ${escaparHtml(selecionado.dia_campeonato)}</p>
      </div>
    `;
  }

  const partidas = selecionado.partidas || [];
  if (partidas.length === 0) {
    const diaTxt = selecionado.dia_campeonato ? `No dia <strong>${escaparHtml(selecionado.dia_campeonato)}</strong>` : "No dia do campeonato";
    html += `
      <div class="info-panel panel-green live-box-center">
        <span class="live-badge-big" style="background: rgba(22, 198, 56, 0.18); color: var(--green);">● AGUARDANDO SORTEIO DAS CHAVES</span>
        <h3>Chaveamento Mata-Mata ainda não iniciado</h3>
        <p>${diaTxt}, fique ligado no canal de <strong>#inscritos</strong> do nosso Discord — toda a divulgação dos confrontos e horários sairá por lá!</p>
      </div>
    `;
    container.innerHTML = html;
    return;
  }

  const porRodada = {};
  partidas.forEach((p) => {
    const r = Number(p.rodada || 1);
    if (!porRodada[r]) porRodada[r] = [];
    porRodada[r].push(p);
  });

  const rodadasOrdenadas = Object.keys(porRodada).map(Number).sort((a, b) => a - b);
  const colsA = [];
  const colsB = [];
  let partidaFinalUnica = null;

  rodadasOrdenadas.forEach((rNum) => {
    const lista = porRodada[rNum];
    const ehFinal = (lista.length === 1 && (lista[0].chave === "FINAL" || lista[0].fase_nome === "Grande Final" || (rNum === rodadasOrdenadas[rodadasOrdenadas.length - 1] && partidas.length >= 3)));

    if (ehFinal) {
      partidaFinalUnica = lista[0];
      return;
    }

    const faseNome = lista[0]?.fase_nome || `Rodada ${rNum}`;
    if (lista.length >= 2) {
      const meio = Math.ceil(lista.length / 2);
      const ladoA = lista.slice(0, meio);
      const ladoB = lista.slice(meio);

      colsA.push(`
        <div class="tree-round-col side-left">
          <div class="tree-round-label">CHAVE A • ${escaparHtml(faseNome)}</div>
          <div class="tree-matches-stack">
            ${ladoA.map((p) => renderizarCardPartidaArvore(p, false)).join("")}
          </div>
        </div>
      `);

      colsB.unshift(`
        <div class="tree-round-col side-right">
          <div class="tree-round-label">CHAVE B • ${escaparHtml(faseNome)}</div>
          <div class="tree-matches-stack">
            ${ladoB.map((p) => renderizarCardPartidaArvore(p, false)).join("")}
          </div>
        </div>
      `);
    } else {
      partidaFinalUnica = lista[0];
    }
  });

  const colFinalHtml = partidaFinalUnica
    ? `
      <div class="tree-round-col center-final">
        <div class="tree-round-label c-gold">🏆 GRANDE FINAL</div>
        <div class="tree-matches-stack">
          ${renderizarCardPartidaArvore(partidaFinalUnica, true)}
        </div>
      </div>
    `
    : "";

  const horarioFixo = selecionado.ultima_atualizacao || "—";

  html += `
    <div class="bilateral-bracket-scroll">
      <div class="bilateral-bracket-tree">
        ${colsA.join("")}
        ${colFinalHtml}
        ${colsB.join("")}
      </div>
    </div>
    <div class="ao-vivo-last-update">
      <span class="status-dot-green"></span> Atualizado em <strong>${escaparHtml(horarioFixo)}</strong>
    </div>
  `;
  container.innerHTML = html;
}

// ============================================================================
// RENDERIZAÇÃO DE "O QUE TÁ ROLANDO" E "AGENDA" (ESTILIZADA E ANIMADA)
// ============================================================================
function renderizarEventosRolando() {
  const container = document.getElementById("rolandoCardsContainer");
  const agendaContainer = document.getElementById("agendaEventosLista");
  const camps = estadoSite.campeonatos || [];
  const listaExtras = estadoSite.eventos_rolando || [];

  let cardsHtml = "";

  if (camps.length > 0) {
    cardsHtml += camps
      .map((c) => {
        const tam = [2, 3, 4, 5].includes(Number(c.tamanho_equipe)) ? Number(c.tamanho_equipe) : 2;
        const cat = CATEGORIAS_MAP[tam];
        const valPessoaFmt = formatarReaisJS(c.valor_por_pessoa);
        const valTotalFmt = formatarReaisJS(c.valor_total_equipe);
        const valPremFmt = Number(c.valor_premiacao || 0) > 0 ? formatarReaisJS(c.valor_premiacao) : "";
        const ocupadas = Number(c.vagas_ocupadas ?? 0);
        const totais = Number(c.vagas_totais ?? 0);

        const st = classificarStatusCampeonato(c);
        const clickAttr = st.acessivel ? `onclick="abrirCampeonatoNaInscricao('${c.id}')"` : "";
        const vagasColorClass = st.tipo === "aberto" ? "c-green" : (st.tipo === "lotado" ? "c-red" : "");

        return `
          <div class="event-card ${st.cardClass}" ${clickAttr}>
            <span class="event-badge ${st.badgeClass}">${st.badgeText}</span>
            <h3 class="event-title">COPA JUST VDA • ${cat.plural.toUpperCase()} (${cat.mod})</h3>
            <p class="event-text">
              Campeonato oficial de Just Volleyball no formato Mata-Mata MD3 com calls privadas liberadas automaticamente no Discord.
            </p>
            <div class="event-meta-list">
              <div class="event-meta-row">
                <span>🏆 Dia do campeonato</span>
                <strong>${escaparHtml(c.dia_campeonato) || "A definir"}</strong>
              </div>
              ${valPremFmt ? `<div class="event-meta-row"><span>💰 Premiação campeã</span><strong class="c-gold">${valPremFmt}</strong></div>` : ""}
              <div class="event-meta-row">
                <span>💵 Taxa de inscrição</span>
                <strong>${valPessoaFmt}/jogador (${valTotalFmt})</strong>
              </div>
              <div class="event-meta-row">
                <span>👥 Vagas</span>
                <strong class="${vagasColorClass}">${ocupadas}/${totais}</strong>
              </div>
            </div>
            <span class="${st.btnClass}">${st.btnText}</span>
          </div>
        `;
      })
      .join("");
  }

  if (listaExtras.length > 0) {
    cardsHtml += listaExtras
      .map(
        (ev, idx) => `
        <div class="event-card ${idx % 2 === 0 ? "card-accent-yellow" : "card-accent-red"}" onclick="navegarPara('inscrever')">
          <span class="event-badge ${idx % 2 === 0 ? "badge-blue" : "badge-red"}">${escaparHtml(ev.etiqueta || "EVENTO OFICIAL")}</span>
          <h3 class="event-title">${escaparHtml(ev.titulo)}</h3>
          <p class="event-text">${escaparHtml(ev.descricao || `${ev.local || ""} • Premiação: ${ev.premio || "A definir"}`)}</p>
          ${ev.destaque || ev.data ? `<div class="event-counter"><strong>${escaparHtml(ev.destaque || ev.data)}</strong></div>` : ""}
          <span class="bg-yellow-btn">Ver detalhes →</span>
        </div>
      `
      )
      .join("");
  }

  if (container) {
    if (!cardsHtml) {
      container.innerHTML = `
        <div class="info-panel panel-green empty-full-panel">
          <h3>🏆 Nenhum evento ativo no momento</h3>
          <p>Fique ligado no nosso Discord! Assim que abrirmos inscrições ou votações, elas aparecerão aqui automaticamente.</p>
        </div>`;
    } else {
      container.innerHTML = cardsHtml;
    }
  }

  if (agendaContainer) {
    let agendaHtml = "";
    if (camps.length > 0) {
      agendaHtml += camps
        .map((c, idx) => {
          const tam = [2, 3, 4, 5].includes(Number(c.tamanho_equipe)) ? Number(c.tamanho_equipe) : 2;
          const cat = CATEGORIAS_MAP[tam];
          const st = classificarStatusCampeonato(c);
          const ocup = Number(c.vagas_ocupadas ?? 0);
          const tot = Math.max(1, Number(c.vagas_totais ?? 32));
          const pct = Math.min(100, Math.round((ocup / tot) * 100));
          const valPremFmt = Number(c.valor_premiacao || 0) > 0 ? formatarReaisJS(c.valor_premiacao) : "A definir";
          const valPessoaFmt = formatarReaisJS(c.valor_por_pessoa);
          const valTotalFmt = formatarReaisJS(c.valor_total_equipe);
          const clickAttr = st.acessivel ? `onclick="abrirCampeonatoNaInscricao('${c.id}')"` : "";

          return `
            <div class="agenda-arena-card ${st.cardClass}" style="animation-delay: ${idx * 0.08}s;" ${clickAttr}>
              <div class="aac-top-row">
                <span class="event-badge ${st.badgeClass}" style="margin-bottom: 0;">${st.badgeText}</span>
                <span class="aac-date-pill">📅 DIA ${escaparHtml(c.dia_campeonato) || "EM BREVE"}</span>
              </div>

              <h3 class="aac-title">COPA JUST VDA • ${cat.plural.toUpperCase()} <span class="c-green">(${cat.mod})</span></h3>
              <p class="aac-desc">Mata-Mata MD3 com salas privadas, painel de resultados e premiação oficial.</p>

              <div class="aac-progress-box">
                <div class="aac-progress-head">
                  <span>Vagas preenchidas</span>
                  <strong>${ocup} / ${tot} ${cat.plural.toLowerCase()} (${pct}%)</strong>
                </div>
                <div class="teams-progress-track">
                  <div class="teams-progress-fill" style="width: ${pct}%;"></div>
                </div>
              </div>

              <div class="aac-metrics-grid">
                <div class="aac-metric">
                  <small>🏆 Premiação</small>
                  <strong class="c-gold">${valPremFmt}</strong>
                </div>
                <div class="aac-metric">
                  <small>💵 Inscrição</small>
                  <strong>${valPessoaFmt}/jog (${valTotalFmt})</strong>
                </div>
              </div>

              <span class="${st.btnClass}">${st.btnText}</span>
            </div>
          `;
        })
        .join("");
    }
    if (listaExtras.length > 0) {
      agendaHtml += listaExtras
        .map(
          (ev, idx) => `
          <div class="agenda-arena-card card-accent-yellow" style="animation-delay: ${(camps.length + idx) * 0.08}s;">
            <div class="aac-top-row">
              <span class="event-badge badge-blue" style="margin-bottom: 0;">EVENTO EXTRA</span>
              <span class="aac-date-pill">📅 ${escaparHtml(ev.data || ev.destaque || "EM BREVE")}</span>
            </div>
            <h3 class="aac-title">${escaparHtml(ev.titulo)}</h3>
            <p class="aac-desc">📍 ${escaparHtml(ev.local || "Discord Just VDA")}</p>
            <div class="aac-metrics-grid">
              <div class="aac-metric">
                <small>💰 Premiação</small>
                <strong class="c-gold">${escaparHtml(ev.premio || "A definir")}</strong>
              </div>
              <div class="aac-metric">
                <small>🎮 Formato</small>
                <strong>Especial</strong>
              </div>
            </div>
          </div>
        `
        )
        .join("");
    }
    if (agendaHtml) {
      agendaContainer.innerHTML = agendaHtml;
    }
  }
}

// ============================================================================
// RANKING DA COMPETIÇÃO (HOME TOP 5 + ABA RANKING PÓDIO TOP 3 E TOP 10)
// ============================================================================
function obterIniciaisEquipe(nome) {
  const palavras = String(nome || "EQ").trim().split(/\s+/);
  if (palavras.length >= 2) {
    return (palavras[0][0] + palavras[1][0]).toUpperCase();
  }
  return String(nome || "EQ").slice(0, 2).toUpperCase();
}

function renderizarLogoHtml(logoUrl, nomeEquipe) {
  const url = String(logoUrl || "").trim();
  const valida = url.startsWith("data:image") || url.startsWith("http://") || url.startsWith("https://");
  if (valida) {
    const iniciais = escaparHtml(obterIniciaisEquipe(nomeEquipe));
    return `<img src="${escaparHtml(url)}" alt="${escaparHtml(nomeEquipe)}" onerror="this.outerHTML='<span>${iniciais}</span>'" />`;
  }
  return `<span>${escaparHtml(obterIniciaisEquipe(nomeEquipe))}</span>`;
}

function selecionarCategoriaRankingHome(catKey) {
  categoriaRankingHome = String(catKey);
  document.querySelectorAll("#homeRankingTabs .rm-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.cat === categoriaRankingHome);
  });
  renderizarRankingHome();
}

window.selecionarCategoriaRankingHome = selecionarCategoriaRankingHome;

function renderizarRankingHome() {
  const container = document.getElementById("hallDaFamaContainer");
  if (!container) return;

  const rMap = estadoSite.ranking_categorias || {};
  const lista = Array.isArray(rMap[categoriaRankingHome]) ? rMap[categoriaRankingHome] : [];
  const catInfo = CATEGORIAS_MAP[Number(categoriaRankingHome)] || CATEGORIAS_MAP[2];

  if (lista.length === 0) {
    container.innerHTML = `
      <div class="info-panel panel-gold empty-hall-panel">
        <h3>🏆 Sem registros em ${catInfo.plural}</h3>
        <p>No momento ainda não teve competição registrada na modalidade <strong>${catInfo.singular} (${catInfo.mod})</strong>.</p>
      </div>`;
    return;
  }

  container.innerHTML = lista
    .slice(0, 5)
    .map((item, i) => {
      const jogadoresStr = (item.nicks || []).join(" & ") || "-";
      return `
        <div class="hall-row ${i === 0 ? "rank-1" : ""}">
          <div class="hall-row-left-group">
            <span class="rank-pos ${i === 0 ? "c-gold" : ""}">${i + 1}º</span>
            <div class="rk-mini-logo">${renderizarLogoHtml(item.logo, item.nome_equipe)}</div>
            <div>
              <strong>${escaparHtml(item.nome_equipe)}</strong>
              <small>${escaparHtml(jogadoresStr)}</small>
            </div>
          </div>
          <span class="hall-score ${i === 0 ? "c-gold" : ""}">
            ${item.titulos || 0} título(s) • ${item.vitorias || 0}V / ${item.derrotas || 0}D • ${item.eventos || 1} evento(s)
          </span>
        </div>
      `;
    })
    .join("");
}

function selecionarCategoriaRankingPage(catKey) {
  categoriaRankingPage = String(catKey);
  document.querySelectorAll("#pageRankingTabs .rm-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.cat === categoriaRankingPage);
  });
  renderizarPaginaRanking();
}

window.selecionarCategoriaRankingPage = selecionarCategoriaRankingPage;

function renderizarPaginaRanking() {
  const container = document.getElementById("rankingPageContainer");
  if (!container) return;

  const rMap = estadoSite.ranking_categorias || {};
  const lista = Array.isArray(rMap[categoriaRankingPage]) ? rMap[categoriaRankingPage].slice(0, 10) : [];
  const catInfo = CATEGORIAS_MAP[Number(categoriaRankingPage)] || CATEGORIAS_MAP[2];

  if (lista.length === 0) {
    container.innerHTML = `
      <div class="info-panel panel-gold">
        <p>👑 Ainda não houve campeonato registrado na modalidade <strong>${catInfo.singular} (${catInfo.mod})</strong>. Assim que a primeira edição encerrar, o Top 10 aparecerá aqui!</p>
      </div>`;
    return;
  }

  const top1 = lista[0];
  const top2 = lista[1];
  const top3 = lista[2];

  const montarCardPodio = (eq, pos) => {
    if (!eq) {
      return `
        <div class="podium-card podium-${pos}" style="opacity: 0.45;">
          <div class="podium-rank-num">${pos}º</div>
          <div class="podium-logo"><span>--</span></div>
          <div class="podium-team-title">Em aberto</div>
          <div class="podium-players-sub">Aguardando próxima edição</div>
        </div>
      `;
    }
    const jogs = (eq.nicks || []).join(" & ") || "-";
    return `
      <div class="podium-card podium-${pos}">
        <div class="podium-rank-num">${pos}º</div>
        <div class="podium-logo">${renderizarLogoHtml(eq.logo, eq.nome_equipe)}</div>
        <div class="podium-team-title">${escaparHtml(eq.nome_equipe)}</div>
        <div class="podium-players-sub">${escaparHtml(jogs)}</div>
        <div class="podium-stats-line">
          <span>${eq.titulos || 0} títulos</span>
          <span>${eq.vitorias || 0} vitórias</span>
          <span>${eq.eventos || 1} ev.</span>
        </div>
      </div>
    `;
  };

  const linhasTabela = lista
    .map((eq, idx) => {
      const pos = idx + 1;
      const jogs = (eq.nicks || []).join(" & ") || "-";
      const corPos = pos === 1 ? "c-gold" : (pos <= 3 ? "c-green" : "");
      return `
        <tr>
          <td><strong class="${corPos}">${pos}</strong></td>
          <td>
            <div class="rk-team-cell">
              <div class="rk-mini-logo">${renderizarLogoHtml(eq.logo, eq.nome_equipe)}</div>
              <div>
                <strong>${escaparHtml(eq.nome_equipe)}</strong>
                <small>${escaparHtml(jogs)}</small>
              </div>
            </div>
          </td>
          <td><strong class="c-gold">${eq.titulos || 0}</strong></td>
          <td>${eq.jogos || 0}</td>
          <td><strong class="c-green">${eq.vitorias || 0}</strong></td>
          <td>${eq.derrotas || 0}</td>
          <td><strong>${eq.eventos || 1}</strong></td>
        </tr>
      `;
    })
    .join("");

  container.innerHTML = `
    <div class="podium-three-grid">
      ${montarCardPodio(top2, 2)}
      ${montarCardPodio(top1, 1)}
      ${montarCardPodio(top3, 3)}
    </div>

    <div class="ranking-table-wrapper">
      <table class="ranking-table">
        <thead>
          <tr>
            <th>#</th>
            <th>${catInfo.singular}</th>
            <th>Títulos</th>
            <th>J</th>
            <th>V</th>
            <th>D</th>
            <th>EV.</th>
          </tr>
        </thead>
        <tbody>
          ${linhasTabela}
        </tbody>
      </table>
    </div>
  `;
}

// ============================================================================
// ABA EQUIPES (ORDENADAS DE 1 A 32 + SEM SELO DE CHAVE A/B)
// ============================================================================
function renderizarDuplas() {
  const grid = document.getElementById("listaDuplasGrid");
  const atualEl = document.getElementById("duplasVagasAtual");
  const totalEl = document.getElementById("duplasVagasTotal");
  const badgeEl = document.getElementById("duplasStatusBadge");
  const fillEl = document.getElementById("duplasProgressBarFill");
  const dirEl = document.getElementById("duplasConfirmadasDireita");
  const buscaInput = document.getElementById("inputBuscaEquipe");
  const tituloEquipesEl = document.getElementById("tituloAbaEquipes");

  if (!grid) return;

  if (tituloEquipesEl) {
    tituloEquipesEl.innerHTML = `EQUIPES <span class="c-green">CONFIRMADAS</span>`;
  }

  const camp = obterCampeonatoAtualEmCurso();
  if (!camp) {
    if (atualEl) atualEl.textContent = "0";
    if (totalEl) totalEl.textContent = " / 0 equipes";
    if (badgeEl) badgeEl.innerHTML = `<span class="status-dot-red"></span> Nenhuma competição em andamento`;
    if (fillEl) fillEl.style.width = "0%";
    if (dirEl) dirEl.innerHTML = `<strong>0</strong> equipes confirmadas`;
    grid.innerHTML = `<div class="info-panel panel-gold" style="grid-column: 1 / -1;"><p>No momento não há equipes confirmadas no campeonato atual.</p></div>`;
    return;
  }

  const tam = [2, 3, 4, 5].includes(Number(camp.tamanho_equipe)) ? Number(camp.tamanho_equipe) : 2;
  const cat = CATEGORIAS_MAP[tam];

  const listaBruta = [...(camp.duplas_inscritas || [])].sort(
    (a, b) => Number(a.numero_equipe || 0) - Number(b.numero_equipe || 0)
  );

  const confirmadas = listaBruta.length;
  const totais = Math.max(1, Number(camp.vagas_totais || 1));
  const pct = Math.min(100, Math.round((confirmadas / totais) * 100));
  const abertas = Boolean(camp.inscricoes_abertas) && confirmadas < totais;

  if (atualEl) atualEl.textContent = String(confirmadas);
  if (totalEl) totalEl.textContent = ` / ${totais} ${cat.plural.toLowerCase()}`;
  if (fillEl) fillEl.style.width = `${pct}%`;

  if (badgeEl) {
    badgeEl.innerHTML = abertas
      ? `<span class="status-dot-green"></span> Inscrições abertas`
      : `<span class="status-dot-red"></span> Inscrições fechadas`;
  }

  if (dirEl) {
    dirEl.innerHTML = `<strong>${confirmadas}</strong> ${confirmadas === 1 ? cat.singular.toLowerCase() + " confirmada" : cat.plural.toLowerCase() + " confirmadas"}`;
  }

  const termoBusca = (buscaInput?.value || "").trim().toLowerCase();
  const filtradas = listaBruta.filter((d) => {
    if (!termoBusca) return true;
    const nomeEq = String(d.nome_dupla || "").toLowerCase();
    const nicks = (d.jogadores || []).map((j) => String(j.nick || "").toLowerCase()).join(" ");
    return nomeEq.includes(termoBusca) || nicks.includes(termoBusca);
  });

  if (filtradas.length === 0) {
    grid.innerHTML = `
      <div class="info-panel panel-green" style="grid-column: 1 / -1; text-align: center;">
        <p>${confirmadas === 0 ? `Nenhuma ${cat.singular.toLowerCase()} confirmada ainda (${confirmadas}/${totais} vagas). Seja a primeira a garantir vaga!` : "Nenhuma equipe encontrada com esse filtro."}</p>
      </div>`;
    return;
  }

  grid.innerHTML = filtradas
    .map((d, idx) => {
      const listaJogs = (d.jogadores && d.jogadores.length > 0)
        ? d.jogadores.map((j) => escaparHtml(j.nick)).filter(Boolean)
        : [escaparHtml(d.jogador1_nick), escaparHtml(d.jogador2_nick)].filter(Boolean);

      const nicksChipsHtml = listaJogs
        .map((nick) => `<span class="arc-player-chip">🎮 ${nick}</span>`)
        .join(`<span class="arc-amp">&amp;</span>`) || `<span class="arc-player-chip">Jogadores confirmados</span>`;

      const numOrdem = Number(d.numero_equipe || (idx + 1));

      return `
        <div class="arena-roster-card">
          <div class="arc-top-bar"></div>
          <div class="arc-body">
            <div class="arc-header-row">
              <div class="arc-emblem">
                ${renderizarLogoHtml(d.logo, d.nome_dupla)}
              </div>
              <div class="arc-details">
                <div class="arc-badges-row">
                  <span class="arc-num-pill">EQUIPE #${String(numOrdem).padStart(2, "0")}</span>
                </div>
                <div class="arc-team-name" title="${escaparHtml(d.nome_dupla)}">${escaparHtml(d.nome_dupla)}</div>
              </div>
            </div>
            <div class="arc-players-pills">
              ${nicksChipsHtml}
            </div>
          </div>
        </div>
      `;
    })
    .join("");
}

window.renderizarDuplas = renderizarDuplas;

// Upload e compressão automática da logo para 500x500 px
const logoInput = document.getElementById("logoInput");
if (logoInput) {
  logoInput.addEventListener("change", function () {
    const file = this.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxSide = 500;
        let w = img.width;
        let h = img.height;
        if (w > maxSide || h > maxSide) {
          if (w > h) {
            h = Math.round((h * maxSide) / w);
            w = maxSide;
          } else {
            w = Math.round((w * maxSide) / h);
            h = maxSide;
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);

        logoBase64 = canvas.toDataURL("image/jpeg", 0.85);
        document.getElementById("logoPreview").innerHTML = `<img src="${logoBase64}" alt="Logo" />`;
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// ============================================================================
// TIMER REGRESSIVO DE 15 MINUTOS + POLLING DO PIX (PERSISTENTE NO CELULAR)
// ============================================================================
function pararTimerRegressivoPix() {
  if (intervaloTimerPix) {
    clearInterval(intervaloTimerPix);
    intervaloTimerPix = null;
  }
}

function atualizarTextoCountdownPix() {
  const el = document.getElementById("pixCountdownDisplay");
  if (!el) return;
  const min = Math.floor(Math.max(0, segundosRestantesPix) / 60);
  const seg = Math.max(0, segundosRestantesPix) % 60;
  el.textContent = `${String(min).padStart(2, "0")}:${String(seg).padStart(2, "0")}`;
}

function iniciarTimerRegressivoPix(segundosTotais = 15 * 60) {
  pararTimerRegressivoPix();
  segundosRestantesPix = segundosTotais;
  atualizarTextoCountdownPix();

  intervaloTimerPix = setInterval(async () => {
    if (!modalPixEstaAberto()) {
      pararTimerRegressivoPix();
      return;
    }

    if (inscricaoAtual && inscricaoAtual.expira_em_ms) {
      segundosRestantesPix = Math.max(0, Math.floor((Number(inscricaoAtual.expira_em_ms) - Date.now()) / 1000));
    } else {
      segundosRestantesPix -= 1;
    }
    atualizarTextoCountdownPix();

    if (segundosRestantesPix <= 0) {
      pararTimerRegressivoPix();
      pararPollingPagamento();
      document.getElementById("modalPix").classList.add("hidden");
      await liberarReservaAtualSeNaoConcluida();
      alert("⏳ Tempo esgotado (15 minutos)! Sua reserva expirou e a vaga foi liberada. Refaça a inscrição se quiser tentar novamente.");
    }
  }, 1000);
}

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
  pararTimerRegressivoPix();
  salvarPedidoPendenteSessao(null);

  const modalPixEl = document.getElementById("modalPix");
  if (modalPixEl) modalPixEl.classList.add("hidden");

  const formEl = document.getElementById("formInscricao");
  if (formEl) formEl.reset();

  logoBase64 = null;
  const logoPrevEl = document.getElementById("logoPreview");
  if (logoPrevEl) logoPrevEl.innerHTML = "🖼️";

  const nomeEq = inscricaoAtual?.nome_dupla || "sua equipe";
  const numEq = String(dadosConfirmados.numero_equipe || 1).padStart(2, "0");

  const modalSucesso = document.getElementById("modalSucessoPix");
  if (modalSucesso) {
    document.getElementById("sucessoPopTitulo").textContent = "Pagamento realizado! 🎉";
    document.getElementById("sucessoPopMensagem").innerHTML =
      `Pronto! No servidor do Discord o(a) senhor(a) já está disponível com o cargo <strong>@Inscritos</strong> e a call privada <strong>${escaparHtml(nomeEq)} • Equipe ${numEq}</strong> liberada. Aproveite o campeonato! 🏆`;
    modalSucesso.classList.remove("hidden");
  }

  inscricaoAtual = null;
  sincronizarComBot();
}

async function checarStatusPedidoAtualUmaVez() {
  const pedidoObj = inscricaoAtual || carregarPedidoPendenteSessao();
  if (!pedidoObj || !pedidoObj.pedido_id || pagamentoConfirmadoAtual) return;

  try {
    const resp = await fetch(`${BOT_BASE_URL}/api/verificar-pagamento/${encodeURIComponent(pedidoObj.pedido_id)}?t=${Date.now()}`, {
      cache: "no-store"
    });
    if (!resp.ok) return;
    const data = await resp.json();
    if (data.pago) {
      if (!inscricaoAtual) inscricaoAtual = pedidoObj;
      concluirEFecharModalPorPagamento(data);
    }
  } catch (e) {}
}

function iniciarPollingPagamentoPix(pedidoId) {
  pararPollingPagamento();
  intervaloPollingPagamento = setInterval(async () => {
    if (!inscricaoAtual || pagamentoConfirmadoAtual) {
      pararPollingPagamento();
      return;
    }
    await checarStatusPedidoAtualUmaVez();
  }, 3000);
}

function restaurarModalPixSePendenteNaSessao() {
  const salvo = carregarPedidoPendenteSessao();
  if (!salvo || pagamentoConfirmadoAtual) return;

  inscricaoAtual = salvo;
  const modalPixEl = document.getElementById("modalPix");
  if (modalPixEl) {
    const badgeEl = document.getElementById("modalPixBadge");
    const tituloEl = document.getElementById("modalDuplaTitulo");
    const inputCopia = document.getElementById("pixCopiaCola");
    const imgQr = document.getElementById("qrCodeImg");

    if (badgeEl && salvo.valor_total_formatado) {
      badgeEl.textContent = `❖ PAGAMENTO PIX • ${salvo.valor_total_formatado}`;
    }
    if (tituloEl && salvo.titulo_modal) {
      tituloEl.textContent = salvo.titulo_modal;
    }
    if (inputCopia && salvo.pix_copia_e_cola) {
      inputCopia.value = salvo.pix_copia_e_cola;
    }
    if (imgQr && salvo.qr_img_src) {
      imgQr.src = salvo.qr_img_src;
    }
    modalPixEl.classList.remove("hidden");
  }

  const segRest = salvo.expira_em_ms
    ? Math.max(1, Math.floor((Number(salvo.expira_em_ms) - Date.now()) / 1000))
    : 15 * 60;

  iniciarTimerRegressivoPix(segRest);
  iniciarPollingPagamentoPix(salvo.pedido_id);
  checarStatusPedidoAtualUmaVez();
}

// ============================================================================
// RESERVA DE VAGA AO CLICAR EM PAGAR NO PIX + CANCELAMENTO MANUAL
// ============================================================================
const formInscricao = document.getElementById("formInscricao");
if (formInscricao) {
  formInscricao.addEventListener("submit", async function (e) {
    e.preventDefault();

    const camp = obterCampeonatoSelecionadoOuAtivo();
    if (!camp || !camp.inscricoes_abertas) {
      alert("⚠️ As inscrições não estão abertas no momento.");
      return;
    }

    const aceiteBox = document.getElementById("aceiteRegulamento");
    if (!aceiteBox || !aceiteBox.checked) {
      alert("⚠️ Você precisa marcar a caixinha aceitando o regulamento antes de prosseguir para o pagamento Pix.");
      return;
    }

    const tam = [2, 3, 4, 5].includes(Number(camp.tamanho_equipe)) ? Number(camp.tamanho_equipe) : 2;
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
    btnPagar.textContent = "⏳ Reservando vaga e gerando Pix...";

    const valorTotalFmt = formatarReaisJS(camp.valor_total_equipe);

    const payloadBase = {
      campeonato_id: camp.id,
      nome_dupla: nomeEquipe,
      logo: logoBase64,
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

      const dadosPix = await respPix.json().catch(() => ({}));
      if (!respPix.ok || !dadosPix.sucesso) {
        alert(`⚠️ ${dadosPix.erro || "Não foi possível reservar sua vaga no momento."}`);
        btnPagar.disabled = false;
        btnPagar.textContent = textoOriginalBtn;
        await sincronizarComBot();
        return;
      }

      const pedidoId = dadosPix.pedido_id;
      const codigoPixFinal = dadosPix.pix_copia_e_cola;
      const qrImgSrc = dadosPix.qr_code_base64
        ? `data:image/png;base64,${dadosPix.qr_code_base64}`
        : `https://api.qrserver.com/v1/create-qr-code/?size=210x210&data=${encodeURIComponent(codigoPixFinal)}`;

      const segundosExp = Number(dadosPix.expira_em_segundos || 15 * 60);
      const expiraEmMs = Date.now() + segundosExp * 1000;
      const tituloModalStr = `${cat.singular}: ${nomeEquipe}`;

      if (dadosPix.vagas_ocupadas !== undefined) {
        camp.vagas_ocupadas = Number(dadosPix.vagas_ocupadas);
        atualizarFormularioInscricaoDinamico();
      }

      pagamentoConfirmadoAtual = false;
      inscricaoAtual = {
        ...payloadBase,
        pedido_id: pedidoId,
        expira_em_ms: expiraEmMs,
        valor_total_formatado: valorTotalFmt,
        titulo_modal: tituloModalStr,
        pix_copia_e_cola: codigoPixFinal,
        qr_img_src: qrImgSrc
      };
      salvarPedidoPendenteSessao(inscricaoAtual);

      document.getElementById("modalPixBadge").textContent = `❖ PAGAMENTO PIX • ${valorTotalFmt}`;
      document.getElementById("modalDuplaTitulo").textContent = tituloModalStr;
      document.getElementById("pixCopiaCola").value = codigoPixFinal;
      document.getElementById("qrCodeImg").src = qrImgSrc;
      document.getElementById("modalPix").classList.remove("hidden");

      iniciarTimerRegressivoPix(segundosExp);
      iniciarPollingPagamentoPix(pedidoId);
    } catch (err) {
      alert("⚠️ Erro de conexão com o servidor. Tente novamente em alguns segundos.");
    }

    btnPagar.disabled = false;
    btnPagar.textContent = textoOriginalBtn;
  });
}

function dispararLiberacaoDeVagaNoFechamento(pid) {
  if (!pid) return;
  const payloadTexto = JSON.stringify({ pedido_id: pid });
  const url = `${BOT_BASE_URL}/api/liberar-reserva?pedido_id=${encodeURIComponent(pid)}&t=${Date.now()}`;

  try {
    const imgPing = new Image();
    imgPing.src = url;
  } catch (e) {}

  if (navigator.sendBeacon) {
    try {
      const blob = new Blob([payloadTexto], { type: "text/plain;charset=UTF-8" });
      navigator.sendBeacon(url, blob);
    } catch (e) {}
  }

  try {
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: payloadTexto,
      keepalive: true
    }).catch(() => {});
  } catch (e) {}
}

async function liberarReservaAtualSeNaoConcluida() {
  pararPollingPagamento();
  pararTimerRegressivoPix();
  salvarPedidoPendenteSessao(null);
  if (!inscricaoAtual || pagamentoConfirmadoAtual) return;
  const pid = inscricaoAtual.pedido_id;
  inscricaoAtual = null;

  dispararLiberacaoDeVagaNoFechamento(pid);
  setTimeout(sincronizarComBot, 400);
}

async function tentarCancelarModalPix() {
  if (modalPixEstaAberto()) {
    const querSair = confirm(
      "⚠️ Se você fechar essa janela antes do pagamento, sua inscrição NÃO será confirmada e sua vaga reservada será descontada.\n\nTem certeza que deseja cancelar?"
    );
    if (!querSair) return;
  }
  document.getElementById("modalPix").classList.add("hidden");
  await liberarReservaAtualSeNaoConcluida();
}

window.addEventListener("beforeunload", (e) => {
  if (modalPixEstaAberto()) {
    const msg = "Se você atualizar ou fechar esta página agora, sua inscrição será cancelada e sua vaga será descontada. Tem certeza disso?";
    e.preventDefault();
    e.returnValue = msg;
    return msg;
  }
});

function copiarCodigoPix() {
  const input = document.getElementById("pixCopiaCola");
  input.select();
  input.setSelectionRange(0, 99999);
  navigator.clipboard.writeText(input.value);
  alert("✅ Código Pix Copia-e-Cola copiado! Abra o app do seu banco para pagar e depois volte para esta aba.");
}

// ============================================================================
// INICIALIZAÇÃO IMEDIATA
// ============================================================================
carregarCacheLocalEstado();

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    inicializarNavegacao();
    atualizarInterfaceCompleta();
    restaurarModalPixSePendenteNaSessao();
  });
} else {
  inicializarNavegacao();
  atualizarInterfaceCompleta();
  restaurarModalPixSePendenteNaSessao();
}

sincronizarComBot();
setInterval(sincronizarComBot, 3000);

document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState === "visible") {
    await checarStatusPedidoAtualUmaVez();
    sincronizarComBot();
  }
});

window.addEventListener("focus", async () => {
  await checarStatusPedidoAtualUmaVez();
});
