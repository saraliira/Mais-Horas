// ESTADO DA APLICAÇÃO (preserva integralmente a chave e estrutura do localStorage)
function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem('horasup_state'));
    if (saved && typeof saved === 'object') {
      return {
        config: saved.config || null,
        atividades: Array.isArray(saved.atividades) ? saved.atividades : []
      };
    }
  } catch (err) {
    console.error('Erro ao carregar estado do localStorage:', err);
  }
  return { config: null, atividades: [] };
}

let state = loadState();

// ANUNCIADOR DINÂMICO PARA LEITORES DE TELA (aria-live)
function announce(message) {
  const announcer = document.getElementById('aria-announcer');
  if (!announcer) return;
  announcer.textContent = '';
  setTimeout(() => {
    announcer.textContent = message;
  }, 20);
}

// ==========================================================================
// SIDEBAR MOBILE (DRAWER) E ATUALIZAÇÃO DE RESUMO DA SIDEBAR
// ==========================================================================

const sidebarEl = document.getElementById('sidebar');
const backdropEl = document.getElementById('sidebar-backdrop');
const btnMenuToggle = document.getElementById('btn-menu-toggle');
const btnMenuClose = document.getElementById('btn-menu-close');

function openSidebar() {
  if (!sidebarEl) return;
  sidebarEl.classList.add('is-open');
  if (backdropEl) backdropEl.hidden = false;
  if (btnMenuToggle) btnMenuToggle.setAttribute('aria-expanded', 'true');
  if (btnMenuClose) btnMenuClose.focus();
}

function closeSidebar(restoreFocus = false) {
  if (!sidebarEl) return;
  sidebarEl.classList.remove('is-open');
  if (backdropEl) backdropEl.hidden = true;
  if (btnMenuToggle) {
    btnMenuToggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus) btnMenuToggle.focus();
  }
}

if (btnMenuToggle) {
  btnMenuToggle.addEventListener('click', () => {
    if (sidebarEl.classList.contains('is-open')) {
      closeSidebar(true);
    } else {
      openSidebar();
    }
  });
}

if (btnMenuClose) {
  btnMenuClose.addEventListener('click', () => closeSidebar(true));
}

if (backdropEl) {
  backdropEl.addEventListener('click', () => closeSidebar(true));
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sidebarEl && sidebarEl.classList.contains('is-open')) {
    closeSidebar(true);
  }
});

// Link de atalho "Pular para o conteúdo principal" sem quebrar o roteamento SPA
const skipLink = document.getElementById('skip-to-main');
if (skipLink) {
  skipLink.addEventListener('click', (e) => {
    e.preventDefault();
    const main = document.getElementById('main-content');
    if (main) main.focus();
  });
}

function updateSidebarSummary() {
  const countBadge = document.getElementById('nav-atividades-count');
  const courseNameEl = document.getElementById('sidebar-course-name');
  const courseMetaEl = document.getElementById('sidebar-course-meta');

  if (countBadge) {
    countBadge.textContent = String(state.atividades.length);
  }

  if (state.config) {
    const metaTotal = (state.config.metaExtensao + state.config.metaExtracurricular) * state.config.periodos;
    if (courseNameEl) {
      courseNameEl.textContent = state.config.curso;
      courseNameEl.title = state.config.curso;
    }
    if (courseMetaEl) {
      const labelPeriodos = state.config.periodos === 1 ? '1 período' : `${state.config.periodos} períodos`;
      courseMetaEl.textContent = `${labelPeriodos} • Meta ${metaTotal}h`;
    }
  } else {
    if (courseNameEl) {
      courseNameEl.textContent = 'Não configurado';
      courseNameEl.removeAttribute('title');
    }
    if (courseMetaEl) {
      courseMetaEl.textContent = 'Configure sua grade para começar';
    }
  }
}

// ==========================================================================
// ROTEAMENTO DA APLICAÇÃO (SPA)
// ==========================================================================

const VALID_ROUTES = ['#dashboard', '#atividades', '#cadastro'];

function handleRouting() {
  let hash = window.location.hash || '#dashboard';

  if (hash === '#main-content') {
    const main = document.getElementById('main-content');
    if (main) main.focus();
    return;
  }

  if (!VALID_ROUTES.includes(hash)) {
    hash = state.config ? '#dashboard' : '#cadastro';
  }

  if (!state.config && hash !== '#cadastro') {
    window.location.hash = '#cadastro';
    announce('Redirecionado para a tela de configuração do curso.');
    return;
  }

  closeSidebar(false);
  updateSidebarSummary();

  document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
  document.querySelectorAll('.sidebar-nav a').forEach(a => a.removeAttribute('aria-current'));

  const targetView = document.querySelector(`.view-section${hash.replace('#', '#view-')}`);
  const targetNav = document.querySelector(`.sidebar-nav a[href="${hash}"]`);

  if (targetView) {
    targetView.classList.add('active');
    if (targetNav) targetNav.setAttribute('aria-current', 'page');
    document.getElementById('main-content').focus();
  }

  if (hash === '#cadastro') prepareCadastroForm();
  if (hash === '#dashboard') renderDashboard();
  if (hash === '#atividades') prepareAtividadesForm();
}

window.addEventListener('hashchange', handleRouting);
window.addEventListener('load', handleRouting);

// ==========================================================================
// CONFIGURAÇÃO DO CURSO
// ==========================================================================

function prepareCadastroForm() {
  const btnSalvar = document.getElementById('btn-salvar-config');
  if (state.config) {
    document.getElementById('curso-nome').value = state.config.curso;
    document.getElementById('qtd-periodos').value = state.config.periodos;
    document.getElementById('meta-extensao').value = state.config.metaExtensao;
    document.getElementById('meta-extracurricular').value = state.config.metaExtracurricular;
    if (btnSalvar) {
      btnSalvar.querySelector('span').textContent = 'Salvar Alterações';
    }
  } else if (btnSalvar) {
    btnSalvar.querySelector('span').textContent = 'Salvar e Iniciar Controle';
  }
  updateConfigPreview();
}

function updateConfigPreview() {
  const previewBar = document.getElementById('config-preview-bar');
  if (!previewBar) return;

  const periodos = parseInt(document.getElementById('qtd-periodos').value, 10);
  const metaExt = parseInt(document.getElementById('meta-extensao').value, 10);
  const metaExtra = parseInt(document.getElementById('meta-extracurricular').value, 10);

  if (!Number.isNaN(periodos) && periodos > 0 && !Number.isNaN(metaExt) && metaExt >= 0 && !Number.isNaN(metaExtra) && metaExtra >= 0) {
    const totalExt = periodos * metaExt;
    const totalExtra = periodos * metaExtra;
    const totalGeral = totalExt + totalExtra;

    document.getElementById('preview-meta-ext').textContent = `${totalExt}h`;
    document.getElementById('preview-meta-extra').textContent = `${totalExtra}h`;
    document.getElementById('preview-meta-total').textContent = `${totalGeral}h`;
    previewBar.hidden = false;
  } else {
    previewBar.hidden = true;
  }
}

['qtd-periodos', 'meta-extensao', 'meta-extracurricular'].forEach(id => {
  const input = document.getElementById(id);
  if (input) input.addEventListener('input', updateConfigPreview);
});

document.getElementById('form-cadastro').addEventListener('submit', (e) => {
  e.preventDefault();

  const config = {
    curso: document.getElementById('curso-nome').value.trim(),
    periodos: parseInt(document.getElementById('qtd-periodos').value, 10),
    metaExtensao: parseInt(document.getElementById('meta-extensao').value, 10),
    metaExtracurricular: parseInt(document.getElementById('meta-extracurricular').value, 10)
  };

  state.config = config;
  saveState();
  updateSidebarSummary();

  announce('Configurações do curso salvas com sucesso!');
  window.location.hash = '#dashboard';
});

// ==========================================================================
// CÁLCULOS E RENDERIZAÇÃO DO DASHBOARD
// ==========================================================================

function renderDashboard() {
  if (!state.config) return;

  const { curso, periodos, metaExtensao, metaExtracurricular } = state.config;

  const metaExtensaoTotal = metaExtensao * periodos;
  const metaExtraTotal = metaExtracurricular * periodos;
  const metaTotalCurso = metaExtensaoTotal + metaExtraTotal;

  const horasExtensao = state.atividades
    .filter(a => a.tipo === 'extensao')
    .reduce((acc, a) => acc + a.horas, 0);

  const horasExtra = state.atividades
    .filter(a => a.tipo === 'extracurricular')
    .reduce((acc, a) => acc + a.horas, 0);

  const horasConcluidas = horasExtensao + horasExtra;
  const horasRestantes = Math.max(0, metaTotalCurso - horasConcluidas);

  const pctExtensao = metaExtensaoTotal > 0 ? Math.min(100, Math.round((horasExtensao / metaExtensaoTotal) * 100)) : 0;
  const pctExtra = metaExtraTotal > 0 ? Math.min(100, Math.round((horasExtra / metaExtraTotal) * 100)) : 0;
  const pctGeral = metaTotalCurso > 0 ? Math.min(100, Math.round((horasConcluidas / metaTotalCurso) * 100)) : 0;

  // Cabeçalho do curso
  const labelPeriodos = periodos === 1 ? '1 período' : `${periodos} períodos`;
  document.getElementById('info-curso').textContent = `${curso} • ${labelPeriodos} • Meta total de ${metaTotalCurso}h`;

  // KPI 1: Progresso Geral
  document.getElementById('kpi-geral-pct').textContent = `${pctGeral}%`;
  document.getElementById('kpi-geral-sub').textContent = `${horasConcluidas}h de ${metaTotalCurso}h registradas`;
  document.getElementById('kpi-geral-bar').style.width = `${pctGeral}%`;

  // KPI 2: Extensão
  document.getElementById('total-extensao-hrs').textContent = `${horasExtensao}h / ${metaExtensaoTotal}h`;
  document.getElementById('total-extensao-pct').textContent = `${pctExtensao}% Concluído`;
  document.getElementById('bar-extensao-total').style.width = `${pctExtensao}%`;

  // KPI 3: Extracurricular
  document.getElementById('total-extra-hrs').textContent = `${horasExtra}h / ${metaExtraTotal}h`;
  document.getElementById('total-extra-pct').textContent = `${pctExtra}% Concluído`;
  document.getElementById('bar-extra-total').style.width = `${pctExtra}%`;

  // KPI 4: Restantes
  document.getElementById('total-restantes-hrs').textContent = `${horasRestantes}h`;
  const subRestantes = document.getElementById('total-restantes-sub');
  if (metaTotalCurso > 0 && horasRestantes === 0) {
    subRestantes.textContent = 'Meta total atingida';
    subRestantes.className = 'kpi-sub kpi-sub-ext';
  } else {
    subRestantes.textContent = 'Para concluir a meta';
    subRestantes.className = 'kpi-sub';
  }
  const totalAtvs = state.atividades.length;
  document.getElementById('total-atividades-kpi').textContent =
    totalAtvs === 1 ? '1 atividade registrada' : `${totalAtvs} atividades registradas`;

  // Card de Progresso Geral
  const progressBar = document.getElementById('bar-progresso-total');
  progressBar.style.width = `${pctGeral}%`;
  progressBar.setAttribute('aria-valuenow', String(pctGeral));

  document.getElementById('percentual-texto').textContent =
    `${pctGeral}% concluído — ${horasConcluidas}h registradas de ${metaTotalCurso}h (faltam ${horasRestantes}h)`;

  document.getElementById('legend-ext-hrs').textContent = `${horasExtensao}h / ${metaExtensaoTotal}h`;
  document.getElementById('legend-extra-hrs').textContent = `${horasExtra}h / ${metaExtraTotal}h`;

  const badgeStatusGeral = document.getElementById('badge-status-geral');
  if (metaTotalCurso > 0 && pctGeral >= 100) {
    badgeStatusGeral.textContent = 'Concluído';
    badgeStatusGeral.className = 'status-pill status-complete';
  } else if (horasConcluidas > 0) {
    badgeStatusGeral.textContent = 'Em andamento';
    badgeStatusGeral.className = 'status-pill status-progress';
  } else {
    badgeStatusGeral.textContent = 'Não iniciado';
    badgeStatusGeral.className = 'status-pill status-neutral';
  }

  // Resumo por Bloco / Período
  document.getElementById('badge-qtd-blocos').textContent =
    periodos === 1 ? '1 bloco' : `${periodos} blocos`;

  const resumoContainer = document.getElementById('resumo-blocos');
  resumoContainer.innerHTML = '';

  for (let i = 1; i <= periodos; i++) {
    const atvsBloco = state.atividades.filter(a => a.bloco === i);
    const hrsExtBloco = atvsBloco.filter(a => a.tipo === 'extensao').reduce((acc, a) => acc + a.horas, 0);
    const hrsExtraBloco = atvsBloco.filter(a => a.tipo === 'extracurricular').reduce((acc, a) => acc + a.horas, 0);

    const pctExtBloco = metaExtensao > 0 ? Math.min(100, Math.round((hrsExtBloco / metaExtensao) * 100)) : 0;
    const pctExtraBloco = metaExtracurricular > 0 ? Math.min(100, Math.round((hrsExtraBloco / metaExtracurricular) * 100)) : 0;

    const extOk = metaExtensao === 0 || hrsExtBloco >= metaExtensao;
    const extraOk = metaExtracurricular === 0 || hrsExtraBloco >= metaExtracurricular;
    const hasMeta = (metaExtensao + metaExtracurricular) > 0;

    let statusText = 'Pendente';
    let statusClass = 'status-pill status-neutral';
    if (hasMeta && extOk && extraOk) {
      statusText = 'Concluído';
      statusClass = 'status-pill status-complete';
    } else if (hrsExtBloco > 0 || hrsExtraBloco > 0) {
      statusText = 'Em andamento';
      statusClass = 'status-pill status-progress';
    }

    const totalHorasBloco = hrsExtBloco + hrsExtraBloco;
    const metaBloco = metaExtensao + metaExtracurricular;

    const blockEl = document.createElement('article');
    blockEl.className = 'block-card';
    blockEl.innerHTML = `
      <div class="block-card-header">
        <h3 class="block-card-title">${i}º Período / Bloco</h3>
        <span class="${statusClass}">${statusText}</span>
      </div>

      <div class="block-metrics">
        <div class="block-metric-row">
          <div class="block-metric-top">
            <span class="block-metric-name">
              <span class="category-dot dot-ext" aria-hidden="true"></span>
              Extensão
            </span>
            <span class="block-metric-values">
              ${hrsExtBloco}h / ${metaExtensao}h
              <span class="block-metric-pct">(${pctExtBloco}%)</span>
            </span>
          </div>
          <div class="progress-track progress-track-md">
            <div class="progress-fill progress-fill-ext" style="width: ${pctExtBloco}%;" role="progressbar" aria-valuenow="${pctExtBloco}" aria-valuemin="0" aria-valuemax="100" aria-label="Extensão do ${i}º bloco"></div>
          </div>
        </div>

        <div class="block-metric-row">
          <div class="block-metric-top">
            <span class="block-metric-name">
              <span class="category-dot dot-extra" aria-hidden="true"></span>
              Extracurricular
            </span>
            <span class="block-metric-values">
              ${hrsExtraBloco}h / ${metaExtracurricular}h
              <span class="block-metric-pct">(${pctExtraBloco}%)</span>
            </span>
          </div>
          <div class="progress-track progress-track-md">
            <div class="progress-fill progress-fill-extra" style="width: ${pctExtraBloco}%;" role="progressbar" aria-valuenow="${pctExtraBloco}" aria-valuemin="0" aria-valuemax="100" aria-label="Extracurricular do ${i}º bloco"></div>
          </div>
        </div>
      </div>

      <div class="block-card-footer">
        <span>${atvsBloco.length === 1 ? '1 atividade' : `${atvsBloco.length} atividades`}</span>
        <span>${totalHorasBloco}h / ${metaBloco}h no bloco</span>
      </div>
    `;
    resumoContainer.appendChild(blockEl);
  }
}

// ==========================================================================
// FORMULÁRIO, UPLOAD E TABELA DE ATIVIDADES
// ==========================================================================

function prepareAtividadesForm() {
  const selectBloco = document.getElementById('bloco-atividade');
  const currentValue = selectBloco.value;
  selectBloco.innerHTML = '';

  if (state.config) {
    for (let i = 1; i <= state.config.periodos; i++) {
      const opt = document.createElement('option');
      opt.value = i;
      opt.textContent = `${i}º Período/Bloco`;
      selectBloco.appendChild(opt);
    }
    if (currentValue && parseInt(currentValue, 10) <= state.config.periodos) {
      selectBloco.value = currentValue;
    }
  }

  renderTabelaAtividades();
}

// Feedback visual na dropzone ao selecionar ou arrastar arquivo
const fileInputEl = document.getElementById('comprovante-file');
const dropzoneEl = document.getElementById('file-dropzone');

function renderFileStatus(label, fileName) {
  const infoEl = document.getElementById('arquivo-atual-info');
  infoEl.innerHTML = '';
  if (!fileName) return;

  const pill = document.createElement('span');
  pill.className = 'file-status-pill';
  pill.innerHTML = `
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
      <polyline points="14 2 14 8 20 8"></polyline>
    </svg>
  `;
  const textSpan = document.createElement('span');
  textSpan.textContent = `${label}: ${fileName}`;
  pill.appendChild(textSpan);
  infoEl.appendChild(pill);
}

if (fileInputEl) {
  fileInputEl.addEventListener('change', () => {
    const file = fileInputEl.files[0];
    if (file) {
      renderFileStatus('Arquivo selecionado', file.name);
    } else {
      const editId = document.getElementById('atividade-id-edit').value;
      if (editId) {
        const atv = state.atividades.find(a => a.id === parseInt(editId, 10));
        if (atv && atv.fileName) {
          renderFileStatus('Comprovante atual mantido', atv.fileName);
          return;
        }
      }
      document.getElementById('arquivo-atual-info').innerHTML = '';
    }
  });
}

if (dropzoneEl) {
  ['dragenter', 'dragover'].forEach(evtName => {
    dropzoneEl.addEventListener(evtName, (e) => {
      e.preventDefault();
      dropzoneEl.classList.add('is-dragover');
    });
  });

  ['dragleave', 'drop'].forEach(evtName => {
    dropzoneEl.addEventListener(evtName, () => {
      dropzoneEl.classList.remove('is-dragover');
    });
  });
}

// CADASTRAR OU EDITAR ATIVIDADE
document.getElementById('form-atividade').addEventListener('submit', (e) => {
  e.preventDefault();

  const editId = document.getElementById('atividade-id-edit').value;
  const file = fileInputEl.files[0];

  const tipo = document.getElementById('tipo-atividade').value;
  const bloco = parseInt(document.getElementById('bloco-atividade').value, 10);
  const nome = document.getElementById('nome-atividade').value.trim();
  const horas = parseInt(document.getElementById('horas-atividade').value, 10);

  if (editId) {
    const index = state.atividades.findIndex(a => a.id === parseInt(editId, 10));
    if (index !== -1) {
      state.atividades[index].tipo = tipo;
      state.atividades[index].bloco = bloco;
      state.atividades[index].nome = nome;
      state.atividades[index].horas = horas;

      if (file) {
        const reader = new FileReader();
        reader.onload = function(evt) {
          state.atividades[index].fileName = file.name;
          state.atividades[index].fileData = evt.target.result;
          finalizarAtualizacaoAtividade(`Atividade "${nome}" editada com sucesso.`);
        };
        reader.readAsDataURL(file);
      } else {
        finalizarAtualizacaoAtividade(`Atividade "${nome}" editada com sucesso.`);
      }
    }
  } else {
    const novaAtividade = {
      id: Date.now(),
      tipo,
      bloco,
      nome,
      horas,
      fileName: file ? file.name : null,
      fileData: null
    };

    if (file) {
      const reader = new FileReader();
      reader.onload = function(evt) {
        novaAtividade.fileData = evt.target.result;
        state.atividades.push(novaAtividade);
        finalizarAtualizacaoAtividade(`Atividade "${nome}" cadastrada com sucesso.`);
      };
      reader.readAsDataURL(file);
    } else {
      state.atividades.push(novaAtividade);
      finalizarAtualizacaoAtividade(`Atividade "${nome}" cadastrada com sucesso.`);
    }
  }
});

function finalizarAtualizacaoAtividade(mensagem) {
  saveState();
  updateSidebarSummary();
  announce(mensagem);
  resetFormAtividade();
  renderTabelaAtividades();
}

// CANCELAR EDIÇÃO
document.getElementById('btn-cancelar-edicao').addEventListener('click', () => {
  resetFormAtividade();
  announce('Edição cancelada.');
});

function resetFormAtividade() {
  document.getElementById('form-atividade').reset();
  document.getElementById('atividade-id-edit').value = '';
  document.getElementById('titulo-form-atividade').textContent = 'Registrar Atividade ou Projeto';
  document.getElementById('btn-salvar-atividade').textContent = 'Cadastrar Atividade';
  document.getElementById('btn-cancelar-edicao').style.display = 'none';
  document.getElementById('arquivo-atual-info').innerHTML = '';

  const formCard = document.getElementById('card-form-atividade');
  const editBadge = document.getElementById('badge-modo-edicao');
  if (formCard) formCard.classList.remove('is-editing');
  if (editBadge) editBadge.hidden = true;
}

// INICIAR EDIÇÃO
function editarAtividade(id) {
  const atv = state.atividades.find(a => a.id === id);
  if (!atv) return;

  document.getElementById('atividade-id-edit').value = atv.id;
  document.getElementById('tipo-atividade').value = atv.tipo;
  document.getElementById('bloco-atividade').value = atv.bloco;
  document.getElementById('nome-atividade').value = atv.nome;
  document.getElementById('horas-atividade').value = atv.horas;

  document.getElementById('titulo-form-atividade').textContent = 'Editar Atividade';
  document.getElementById('btn-salvar-atividade').textContent = 'Atualizar Atividade';
  document.getElementById('btn-cancelar-edicao').style.display = 'inline-flex';

  const formCard = document.getElementById('card-form-atividade');
  const editBadge = document.getElementById('badge-modo-edicao');
  if (formCard) formCard.classList.add('is-editing');
  if (editBadge) editBadge.hidden = false;

  const infoEl = document.getElementById('arquivo-atual-info');
  if (atv.fileName) {
    renderFileStatus('Comprovante atual', atv.fileName);
  } else {
    infoEl.textContent = 'Sem comprovante anexo.';
  }

  document.getElementById('card-form-atividade').scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.getElementById('nome-atividade').focus();
  announce(`Editando atividade ${atv.nome}. Os dados foram carregados no formulário.`);
}

// EXCLUIR ATIVIDADE
function excluirAtividade(id) {
  const atv = state.atividades.find(a => a.id === id);
  if (!atv) return;

  if (confirm(`Tem certeza que deseja excluir a atividade "${atv.nome}"?`)) {
    state.atividades = state.atividades.filter(a => a.id !== id);
    saveState();
    updateSidebarSummary();
    announce(`Atividade "${atv.nome}" foi excluída.`);
    renderTabelaAtividades();

    if (document.getElementById('atividade-id-edit').value == id) {
      resetFormAtividade();
    }
  }
}

// ==========================================================================
// VISUALIZAÇÃO DE CERTIFICADOS (MODAL)
// ==========================================================================

const certModal = document.getElementById('modal-certificado');
const btnFecharModal = document.getElementById('btn-fechar-modal');

function isPdfCertificate(fileName, fileData) {
  const lowerName = (fileName || '').toLowerCase();
  return lowerName.endsWith('.pdf') || (typeof fileData === 'string' && fileData.startsWith('data:application/pdf'));
}

function abrirPreviewCertificado(atv) {
  if (!certModal || !atv || !atv.fileData) return;

  const isPdf = isPdfCertificate(atv.fileName, atv.fileData);
  const badgeEl = document.getElementById('modal-cert-tipo');
  const tituloEl = document.getElementById('modal-cert-titulo');
  const arquivoEl = document.getElementById('modal-cert-arquivo');
  const downloadEl = document.getElementById('modal-cert-download');
  const bodyEl = document.getElementById('modal-cert-body');

  badgeEl.textContent = isPdf ? 'PDF' : 'IMG';
  badgeEl.className = `cert-modal-badge ${isPdf ? 'cert-format-pdf' : 'cert-format-img'}`;
  tituloEl.textContent = atv.nome;
  arquivoEl.textContent = atv.fileName || 'Comprovante';
  downloadEl.href = atv.fileData;
  downloadEl.download = atv.fileName || 'comprovante';

  bodyEl.innerHTML = '';
  if (isPdf) {
    const iframe = document.createElement('iframe');
    iframe.src = atv.fileData;
    iframe.title = `Visualização do PDF ${atv.fileName || atv.nome}`;
    bodyEl.appendChild(iframe);
  } else {
    const img = document.createElement('img');
    img.src = atv.fileData;
    img.alt = `Certificado da atividade ${atv.nome}`;
    bodyEl.appendChild(img);
  }

  certModal.showModal();
}

if (btnFecharModal && certModal) {
  btnFecharModal.addEventListener('click', () => certModal.close());
  certModal.addEventListener('click', (e) => {
    if (e.target === certModal) certModal.close();
  });
}

// ==========================================================================
// RENDERIZAÇÃO DA TABELA DE ATIVIDADES
// ==========================================================================

function renderTabelaAtividades() {
  const tbody = document.getElementById('tabela-corpo');
  const totalBadge = document.getElementById('atividades-total-badge');
  tbody.innerHTML = '';

  if (totalBadge) {
    const total = state.atividades.length;
    totalBadge.textContent = total === 1 ? '1 atividade' : `${total} atividades`;
  }

  if (state.atividades.length === 0) {
    const emptyRow = document.createElement('tr');
    emptyRow.innerHTML = `
      <td colspan="6" class="empty-state-cell">
        <div class="empty-state">
          <span class="empty-state-icon" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <line x1="12" y1="18" x2="12" y2="12"></line>
              <line x1="9" y1="15" x2="15" y2="15"></line>
            </svg>
          </span>
          <p class="empty-state-title">Nenhuma atividade registrada até o momento</p>
          <p class="empty-state-desc">Preencha o formulário acima para cadastrar sua primeira atividade e anexar o comprovante.</p>
        </div>
      </td>
    `;
    tbody.appendChild(emptyRow);
    return;
  }

  state.atividades.forEach(atv => {
    const tr = document.createElement('tr');

    // Bloco
    const tdBloco = document.createElement('td');
    tdBloco.className = 'cell-bloco';
    const blocoSpan = document.createElement('span');
    blocoSpan.className = 'bloco-tag';
    blocoSpan.textContent = `${atv.bloco}º Bloco`;
    tdBloco.appendChild(blocoSpan);

    // Tipo
    const tdTipo = document.createElement('td');
    const tipoBadge = document.createElement('span');
    const isExt = atv.tipo === 'extensao';
    tipoBadge.className = `type-badge ${isExt ? 'type-badge-ext' : 'type-badge-extra'}`;
    const dot = document.createElement('span');
    dot.className = `category-dot ${isExt ? 'dot-ext' : 'dot-extra'}`;
    dot.setAttribute('aria-hidden', 'true');
    tipoBadge.appendChild(dot);
    tipoBadge.appendChild(document.createTextNode(isExt ? 'Extensão' : 'Extracurricular'));
    tdTipo.appendChild(tipoBadge);

    // Nome
    const tdNome = document.createElement('td');
    tdNome.className = 'cell-nome';
    tdNome.textContent = atv.nome;

    // Horas
    const tdHoras = document.createElement('td');
    tdHoras.className = 'cell-horas';
    tdHoras.textContent = `${atv.horas}h`;

    // Comprovante
    const tdCert = document.createElement('td');
    if (atv.fileData) {
      const certGroup = document.createElement('div');
      certGroup.className = 'cert-group';

      const isPdf = isPdfCertificate(atv.fileName, atv.fileData);
      const fileLabel = atv.fileName || 'certificado';

      const link = document.createElement('a');
      link.className = 'cert-chip';
      link.href = atv.fileData;
      link.download = fileLabel;
      link.title = `Baixar ${fileLabel}`;
      link.setAttribute('aria-label', `Baixar certificado da atividade ${atv.nome}`);

      const formatBadge = document.createElement('span');
      formatBadge.className = `cert-format-badge ${isPdf ? 'cert-format-pdf' : 'cert-format-img'}`;
      formatBadge.textContent = isPdf ? 'PDF' : 'IMG';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'cert-name';
      nameSpan.textContent = fileLabel;

      const dlIcon = document.createElement('span');
      dlIcon.className = 'cert-dl-icon';
      dlIcon.setAttribute('aria-hidden', 'true');
      dlIcon.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="7 10 12 15 17 10"></polyline>
          <line x1="12" y1="15" x2="12" y2="3"></line>
        </svg>
      `;

      link.appendChild(formatBadge);
      link.appendChild(nameSpan);
      link.appendChild(dlIcon);
      certGroup.appendChild(link);

      const previewBtn = document.createElement('button');
      previewBtn.type = 'button';
      previewBtn.className = 'btn-cert-preview';
      previewBtn.title = `Visualizar ${fileLabel}`;
      previewBtn.setAttribute('aria-label', `Visualizar certificado da atividade ${atv.nome}`);
      previewBtn.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
          <circle cx="12" cy="12" r="3"></circle>
        </svg>
      `;
      previewBtn.addEventListener('click', () => abrirPreviewCertificado(atv));
      certGroup.appendChild(previewBtn);

      tdCert.appendChild(certGroup);
    } else {
      const emptyPill = document.createElement('span');
      emptyPill.className = 'cert-empty-pill';
      emptyPill.textContent = 'Sem comprovante';
      tdCert.appendChild(emptyPill);
    }

    // Ações
    const tdAcoes = document.createElement('td');
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'actions-cell';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn-action btn-action-edit';
    editBtn.title = 'Editar atividade';
    editBtn.setAttribute('aria-label', `Editar atividade ${atv.nome}`);
    editBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
      </svg>
    `;
    editBtn.addEventListener('click', () => editarAtividade(atv.id));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn-action btn-action-delete';
    deleteBtn.title = 'Excluir atividade';
    deleteBtn.setAttribute('aria-label', `Excluir atividade ${atv.nome}`);
    deleteBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="3 6 5 6 21 6"></polyline>
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
        <path d="M10 11v6"></path>
        <path d="M14 11v6"></path>
        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
      </svg>
    `;
    deleteBtn.addEventListener('click', () => excluirAtividade(atv.id));

    actionsDiv.appendChild(editBtn);
    actionsDiv.appendChild(deleteBtn);
    tdAcoes.appendChild(actionsDiv);

    tr.appendChild(tdBloco);
    tr.appendChild(tdTipo);
    tr.appendChild(tdNome);
    tr.appendChild(tdHoras);
    tr.appendChild(tdCert);
    tr.appendChild(tdAcoes);
    tbody.appendChild(tr);
  });
}

function saveState() {
  try {
    localStorage.setItem('horasup_state', JSON.stringify(state));
  } catch (err) {
    console.error('Erro ao salvar no localStorage:', err);
    alert('Não foi possível salvar os dados. Verifique se o arquivo anexado é muito grande para o armazenamento local do navegador.');
  }
}
