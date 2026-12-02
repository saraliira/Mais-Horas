// ==========================================================================
// ESTADO DA APLICAÇÃO E COMPATIBILIDADE COM LOCALSTORAGE
// ==========================================================================

function normalizeConfig(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const periodos = Math.max(1, parseInt(raw.periodos, 10) || 1);

  // Compatibilidade com versões anteriores que salvavam metas por bloco (metaExtensao / metaExtracurricular)
  const metaExtensaoTotal = typeof raw.metaExtensaoTotal === 'number'
    ? raw.metaExtensaoTotal
    : (Number(raw.metaExtensao) || 0) * periodos;

  const metaExtracurricularTotal = typeof raw.metaExtracurricularTotal === 'number'
    ? raw.metaExtracurricularTotal
    : (Number(raw.metaExtracurricular) || 0) * periodos;

  return {
    curso: raw.curso || '',
    instituicao: raw.instituicao || '',
    cargaHorariaTotal: raw.cargaHorariaTotal ? Number(raw.cargaHorariaTotal) : null,
    periodos,
    metaExtensaoTotal,
    metaExtracurricularTotal,
    // Campos derivados mantidos para compatibilidade retroativa
    metaExtensao: Number((metaExtensaoTotal / periodos).toFixed(2)),
    metaExtracurricular: Number((metaExtracurricularTotal / periodos).toFixed(2))
  };
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem('horasup_state'));
    if (saved && typeof saved === 'object') {
      return {
        config: normalizeConfig(saved.config),
        atividades: Array.isArray(saved.atividades) ? saved.atividades : []
      };
    }
  } catch (err) {
    console.error('Erro ao carregar dados do localStorage:', err);
  }
  return { config: null, atividades: [] };
}

let state = loadState();

// ==========================================================================
// UTILITÁRIOS DE FORMATAÇÃO E ACESSIBILIDADE
// ==========================================================================

function announce(message) {
  const announcer = document.getElementById('aria-announcer');
  if (!announcer) return;
  announcer.textContent = '';
  setTimeout(() => {
    announcer.textContent = message;
  }, 20);
}

function formatHours(value) {
  const num = Number(value) || 0;
  const rounded = Math.round(num * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}h` : `${String(rounded).replace('.', ',')}h`;
}

function formatDateBR(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

function isPdfCertificate(fileName, fileData) {
  const lower = (fileName || '').toLowerCase();
  return lower.endsWith('.pdf') || (typeof fileData === 'string' && fileData.startsWith('data:application/pdf'));
}

function updateNavCounts() {
  const badge = document.getElementById('nav-atividades-count');
  if (badge) {
    badge.textContent = String(state.atividades.length);
  }
}

// Atalho de teclado "Pular para o conteúdo principal" sem alterar rota ativa
const skipLink = document.getElementById('skip-to-main');
if (skipLink) {
  skipLink.addEventListener('click', (e) => {
    e.preventDefault();
    const main = document.getElementById('main-content');
    if (main) main.focus();
  });
}

// ==========================================================================
// ROTEAMENTO DA APLICAÇÃO (3 ÁREAS PRINCIPAIS + ALIASES ANTIGOS)
// ==========================================================================

const ROUTE_ALIASES = {
  '#dashboard': '#inicio',
  '#cadastro': '#meu-curso'
};

const VALID_ROUTES = ['#inicio', '#atividades', '#meu-curso'];

function handleRouting() {
  let rawHash = window.location.hash || '#inicio';

  if (rawHash === '#main-content') {
    const main = document.getElementById('main-content');
    if (main) main.focus();
    return;
  }

  let route = ROUTE_ALIASES[rawHash] || rawHash;

  if (!VALID_ROUTES.includes(route)) {
    route = state.config ? '#inicio' : '#meu-curso';
  }

  if (!state.config && route !== '#meu-curso') {
    window.location.hash = '#meu-curso';
    announce('Configure seu curso para começar a acompanhar suas horas.');
    return;
  }

  updateNavCounts();

  document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
  document.querySelectorAll('[data-route]').forEach(link => link.removeAttribute('aria-current'));

  const targetView = document.getElementById(`view-${route.slice(1)}`);
  if (targetView) {
    targetView.classList.add('active');
    document.querySelectorAll(`[data-route="${route}"]`).forEach(link => {
      link.setAttribute('aria-current', 'page');
    });
    const main = document.getElementById('main-content');
    if (main) main.focus();
  }

  if (route === '#inicio') renderInicio();
  if (route === '#atividades') prepareAtividadesForm();
  if (route === '#meu-curso') prepareMeuCursoForm();
}

window.addEventListener('hashchange', handleRouting);
window.addEventListener('load', handleRouting);

// ==========================================================================
// ÁREA A: INÍCIO (PAINEL PRINCIPAL SIMPLIFICADO)
// ==========================================================================

function renderInicio() {
  if (!state.config) return;

  const { curso, instituicao, cargaHorariaTotal, metaExtensaoTotal, metaExtracurricularTotal } = state.config;
  const metaTotalCurso = metaExtensaoTotal + metaExtracurricularTotal;

  const horasExtensao = state.atividades
    .filter(a => a.tipo === 'extensao')
    .reduce((acc, a) => acc + (Number(a.horas) || 0), 0);

  const horasExtra = state.atividades
    .filter(a => a.tipo === 'extracurricular')
    .reduce((acc, a) => acc + (Number(a.horas) || 0), 0);

  const horasConcluidas = horasExtensao + horasExtra;
  const horasRestantes = Math.max(0, metaTotalCurso - horasConcluidas);

  const pctExtensao = metaExtensaoTotal > 0 ? Math.min(100, Math.round((horasExtensao / metaExtensaoTotal) * 100)) : 0;
  const pctExtra = metaExtracurricularTotal > 0 ? Math.min(100, Math.round((horasExtra / metaExtracurricularTotal) * 100)) : 0;
  const pctGeral = metaTotalCurso > 0 ? Math.min(100, Math.round((horasConcluidas / metaTotalCurso) * 100)) : 0;

  // Saudação e identificação do curso
  document.getElementById('saudacao-estudante').textContent = `${getGreeting()}!`;
  document.getElementById('titulo-inicio').textContent = curso || 'Meu curso';

  const metaParts = [];
  if (instituicao) metaParts.push(instituicao);
  if (cargaHorariaTotal) metaParts.push(`Carga horária do curso: ${formatHours(cargaHorariaTotal)}`);
  const infoCursoEl = document.getElementById('info-curso-home');
  infoCursoEl.textContent = metaParts.join(' • ');
  infoCursoEl.hidden = metaParts.length === 0;

  // Progresso geral em destaque
  document.getElementById('hero-horas-principais').textContent =
    `${formatHours(horasConcluidas)} de ${formatHours(metaTotalCurso)} concluídas`;
  document.getElementById('hero-percentual').textContent = `${pctGeral}% concluído`;

  const barTotal = document.getElementById('bar-progresso-total');
  barTotal.style.width = `${pctGeral}%`;
  barTotal.setAttribute('aria-valuenow', String(pctGeral));

  // Frase direta de horas restantes
  const restantesEl = document.getElementById('texto-horas-restantes');
  restantesEl.classList.remove('is-complete');
  if (metaTotalCurso === 0) {
    restantesEl.textContent = 'Defina suas metas de horas na aba Meu curso.';
  } else if (horasRestantes === 0) {
    restantesEl.textContent = 'Parabéns! Você concluiu todas as suas metas de horas.';
    restantesEl.classList.add('is-complete');
  } else {
    const unidade = horasRestantes === 1 ? 'hora' : 'horas';
    const numFormatado = formatHours(horasRestantes).replace('h', '');
    restantesEl.innerHTML = `Ainda faltam <strong>${numFormatado} ${unidade}</strong> para concluir suas metas.`;
  }

  // Dois indicadores principais: Extensão e Extracurricular
  document.getElementById('total-extensao-hrs').textContent = `${formatHours(horasExtensao)} de ${formatHours(metaExtensaoTotal)}`;
  document.getElementById('total-extensao-pct').textContent = `${pctExtensao}%`;
  const barExt = document.getElementById('bar-extensao-total');
  barExt.style.width = `${pctExtensao}%`;
  barExt.setAttribute('aria-valuenow', String(pctExtensao));

  document.getElementById('total-extra-hrs').textContent = `${formatHours(horasExtra)} de ${formatHours(metaExtracurricularTotal)}`;
  document.getElementById('total-extra-pct').textContent = `${pctExtra}%`;
  const barExtra = document.getElementById('bar-extra-total');
  barExtra.style.width = `${pctExtra}%`;
  barExtra.setAttribute('aria-valuenow', String(pctExtra));
}

// ==========================================================================
// ÁREA B: ATIVIDADES (CADASTRO, EDIÇÃO, LISTA E VISUALIZAÇÃO)
// ==========================================================================

function prepareAtividadesForm() {
  const selectBloco = document.getElementById('bloco-atividade');
  const currentVal = selectBloco.value;
  selectBloco.innerHTML = '';

  if (state.config) {
    for (let i = 1; i <= state.config.periodos; i++) {
      const opt = document.createElement('option');
      opt.value = i;
      opt.textContent = `${i}º período`;
      selectBloco.appendChild(opt);
    }
    if (currentVal && parseInt(currentVal, 10) <= state.config.periodos) {
      selectBloco.value = currentVal;
    }
  }

  renderListaAtividades();
}

// Feedback da dropzone de certificado
const fileInputEl = document.getElementById('comprovante-file');
const dropzoneEl = document.getElementById('file-dropzone');

function renderFileStatus(prefix, fileName) {
  const infoEl = document.getElementById('arquivo-atual-info');
  infoEl.innerHTML = '';
  if (!fileName) return;

  const chip = document.createElement('span');
  chip.className = 'file-chip-status';
  chip.innerHTML = `
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
      <polyline points="14 2 14 8 20 8"></polyline>
    </svg>
  `;
  const span = document.createElement('span');
  span.textContent = `${prefix}: ${fileName}`;
  chip.appendChild(span);
  infoEl.appendChild(chip);
}

if (fileInputEl) {
  fileInputEl.addEventListener('change', () => {
    const file = fileInputEl.files[0];
    if (file) {
      renderFileStatus('Arquivo selecionado', file.name);
      return;
    }
    const editId = document.getElementById('atividade-id-edit').value;
    if (editId) {
      const atv = state.atividades.find(a => a.id === parseInt(editId, 10));
      if (atv && atv.fileName) {
        renderFileStatus('Certificado atual', atv.fileName);
        return;
      }
    }
    document.getElementById('arquivo-atual-info').innerHTML = '';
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

function generateActivityId() {
  let id = Date.now();
  while (state.atividades.some(a => a.id === id)) {
    id += 1;
  }
  return id;
}

// Cadastrar ou editar atividade
document.getElementById('form-atividade').addEventListener('submit', (e) => {
  e.preventDefault();

  const editId = document.getElementById('atividade-id-edit').value;
  const file = fileInputEl.files[0];

  const nome = document.getElementById('nome-atividade').value.trim();
  const tipo = document.getElementById('tipo-atividade').value;
  const bloco = parseInt(document.getElementById('bloco-atividade').value, 10);
  const horas = parseFloat(document.getElementById('horas-atividade').value);
  const data = document.getElementById('data-atividade').value || null;

  if (!nome || Number.isNaN(horas) || horas <= 0) return;

  if (editId) {
    const index = state.atividades.findIndex(a => a.id === parseInt(editId, 10));
    if (index !== -1) {
      state.atividades[index].nome = nome;
      state.atividades[index].tipo = tipo;
      state.atividades[index].bloco = bloco;
      state.atividades[index].horas = horas;
      state.atividades[index].data = data;

      if (file) {
        const reader = new FileReader();
        reader.onload = (evt) => {
          state.atividades[index].fileName = file.name;
          state.atividades[index].fileData = evt.target.result;
          finalizarAtualizacaoAtividade(`Atividade "${nome}" atualizada.`);
        };
        reader.readAsDataURL(file);
      } else {
        finalizarAtualizacaoAtividade(`Atividade "${nome}" atualizada.`);
      }
    }
  } else {
    const novaAtividade = {
      id: generateActivityId(),
      tipo,
      bloco,
      nome,
      horas,
      data,
      fileName: file ? file.name : null,
      fileData: null
    };

    if (file) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        novaAtividade.fileData = evt.target.result;
        state.atividades.push(novaAtividade);
        finalizarAtualizacaoAtividade(`Atividade "${nome}" adicionada.`);
      };
      reader.readAsDataURL(file);
    } else {
      state.atividades.push(novaAtividade);
      finalizarAtualizacaoAtividade(`Atividade "${nome}" adicionada.`);
    }
  }
});

function finalizarAtualizacaoAtividade(mensagem) {
  saveState();
  updateNavCounts();
  announce(mensagem);
  resetFormAtividade();
  renderListaAtividades();
}

document.getElementById('btn-cancelar-edicao').addEventListener('click', () => {
  resetFormAtividade();
  announce('Edição cancelada.');
});

function resetFormAtividade() {
  document.getElementById('form-atividade').reset();
  document.getElementById('atividade-id-edit').value = '';
  document.getElementById('titulo-form-atividade').textContent = 'Nova atividade';
  document.getElementById('btn-salvar-atividade').textContent = 'Adicionar atividade';
  document.getElementById('btn-cancelar-edicao').hidden = true;
  document.getElementById('arquivo-atual-info').innerHTML = '';

  const formCard = document.getElementById('card-form-atividade');
  const editBadge = document.getElementById('badge-modo-edicao');
  if (formCard) formCard.classList.remove('is-editing');
  if (editBadge) editBadge.hidden = true;
}

function editarAtividade(id) {
  const atv = state.atividades.find(a => a.id === id);
  if (!atv) return;

  document.getElementById('atividade-id-edit').value = atv.id;
  document.getElementById('nome-atividade').value = atv.nome;
  document.getElementById('tipo-atividade').value = atv.tipo;
  document.getElementById('bloco-atividade').value = atv.bloco;
  document.getElementById('horas-atividade').value = atv.horas;
  document.getElementById('data-atividade').value = atv.data || '';

  document.getElementById('titulo-form-atividade').textContent = 'Editar atividade';
  document.getElementById('btn-salvar-atividade').textContent = 'Salvar alterações';
  document.getElementById('btn-cancelar-edicao').hidden = false;

  const formCard = document.getElementById('card-form-atividade');
  const editBadge = document.getElementById('badge-modo-edicao');
  if (formCard) formCard.classList.add('is-editing');
  if (editBadge) editBadge.hidden = false;

  const infoEl = document.getElementById('arquivo-atual-info');
  if (atv.fileName) {
    renderFileStatus('Certificado atual', atv.fileName);
  } else {
    infoEl.textContent = 'Sem certificado anexado.';
  }

  document.getElementById('card-form-atividade').scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.getElementById('nome-atividade').focus();
  announce(`Editando atividade ${atv.nome}.`);
}

function excluirAtividade(id) {
  const atv = state.atividades.find(a => a.id === id);
  if (!atv) return;

  if (confirm(`Deseja excluir a atividade "${atv.nome}"?`)) {
    state.atividades = state.atividades.filter(a => a.id !== id);
    saveState();
    updateNavCounts();
    announce(`Atividade "${atv.nome}" excluída.`);
    renderListaAtividades();

    if (document.getElementById('atividade-id-edit').value == id) {
      resetFormAtividade();
    }
  }
}

// Modal de visualização de atividade e certificado
const detailModal = document.getElementById('modal-atividade');
const btnFecharModal = document.getElementById('btn-fechar-modal');

function visualizarAtividade(id) {
  const atv = state.atividades.find(a => a.id === id);
  if (!atv || !detailModal) return;

  const isExt = atv.tipo === 'extensao';
  const catEl = document.getElementById('modal-atv-categoria');
  catEl.textContent = isExt ? 'Extensão' : 'Extracurricular';
  catEl.className = `pill ${isExt ? 'pill-green' : 'pill-blue'}`;

  document.getElementById('modal-atv-titulo').textContent = atv.nome;
  document.getElementById('modal-atv-horas').textContent = formatHours(atv.horas);
  document.getElementById('modal-atv-bloco').textContent = `${atv.bloco}º período`;
  document.getElementById('modal-atv-data').textContent = atv.data ? formatDateBR(atv.data) : 'Não informada';

  const certSection = document.getElementById('modal-cert-section');
  const noCertEl = document.getElementById('modal-sem-cert');
  const previewEl = document.getElementById('modal-cert-preview');
  previewEl.innerHTML = '';

  if (atv.fileData) {
    certSection.hidden = false;
    noCertEl.hidden = true;

    const fileName = atv.fileName || 'certificado';
    document.getElementById('modal-cert-nome').textContent = fileName;
    const dlLink = document.getElementById('modal-cert-download');
    dlLink.href = atv.fileData;
    dlLink.download = fileName;

    if (isPdfCertificate(fileName, atv.fileData)) {
      const iframe = document.createElement('iframe');
      iframe.src = atv.fileData;
      iframe.title = `Certificado PDF de ${atv.nome}`;
      previewEl.appendChild(iframe);
    } else {
      const img = document.createElement('img');
      img.src = atv.fileData;
      img.alt = `Certificado da atividade ${atv.nome}`;
      previewEl.appendChild(img);
    }
  } else {
    certSection.hidden = true;
    noCertEl.hidden = false;
  }

  detailModal.showModal();
}

if (btnFecharModal && detailModal) {
  btnFecharModal.addEventListener('click', () => detailModal.close());
  detailModal.addEventListener('click', (e) => {
    if (e.target === detailModal) detailModal.close();
  });
}

// Renderização da lista limpa de atividades
function renderListaAtividades() {
  const listEl = document.getElementById('lista-atividades');
  const countBadge = document.getElementById('atividades-total-badge');
  listEl.innerHTML = '';

  const total = state.atividades.length;
  if (countBadge) {
    countBadge.textContent = String(total);
  }

  if (total === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = `
      <p class="empty-state-title">Nenhuma atividade registrada</p>
      <p class="empty-state-desc">Adicione sua primeira atividade acima para acompanhar seu progresso.</p>
    `;
    listEl.appendChild(empty);
    return;
  }

  // Exibe da mais recente para a mais antiga sem alterar o array original salvo
  const ordered = [...state.atividades].reverse();

  ordered.forEach(atv => {
    const isExt = atv.tipo === 'extensao';

    const item = document.createElement('article');
    item.className = 'activity-item';
    item.setAttribute('role', 'listitem');

    // Coluna principal: título + metadados
    const mainDiv = document.createElement('div');
    mainDiv.className = 'activity-main';

    const titleRow = document.createElement('div');
    titleRow.className = 'activity-title-row';

    const nameEl = document.createElement('h3');
    nameEl.className = 'activity-name';
    nameEl.textContent = atv.nome;

    const catPill = document.createElement('span');
    catPill.className = `pill ${isExt ? 'pill-green' : 'pill-blue'}`;
    catPill.textContent = isExt ? 'Extensão' : 'Extracurricular';

    titleRow.appendChild(nameEl);
    titleRow.appendChild(catPill);

    const metaDiv = document.createElement('div');
    metaDiv.className = 'activity-meta';

    const blocoSpan = document.createElement('span');
    blocoSpan.textContent = `${atv.bloco}º período`;
    metaDiv.appendChild(blocoSpan);

    if (atv.data) {
      const sep = document.createElement('span');
      sep.className = 'meta-sep';
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = '•';
      const dateSpan = document.createElement('span');
      dateSpan.textContent = formatDateBR(atv.data);
      metaDiv.appendChild(sep);
      metaDiv.appendChild(dateSpan);
    }

    if (atv.fileData) {
      const sep = document.createElement('span');
      sep.className = 'meta-sep';
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = '•';

      const certSpan = document.createElement('span');
      certSpan.className = 'cert-indicator';
      certSpan.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path>
        </svg>
      `;
      certSpan.appendChild(document.createTextNode('Certificado'));
      metaDiv.appendChild(sep);
      metaDiv.appendChild(certSpan);
    }

    mainDiv.appendChild(titleRow);
    mainDiv.appendChild(metaDiv);

    // Coluna lateral: horas + ações (visualizar, editar, excluir)
    const sideDiv = document.createElement('div');
    sideDiv.className = 'activity-side';

    const hoursSpan = document.createElement('span');
    hoursSpan.className = 'activity-hours';
    hoursSpan.textContent = formatHours(atv.horas);

    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'activity-actions';

    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'action-btn action-btn-view';
    viewBtn.title = 'Visualizar detalhes';
    viewBtn.setAttribute('aria-label', `Visualizar atividade ${atv.nome}`);
    viewBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
        <circle cx="12" cy="12" r="3"></circle>
      </svg>
    `;
    viewBtn.addEventListener('click', () => visualizarAtividade(atv.id));

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'action-btn action-btn-edit';
    editBtn.title = 'Editar atividade';
    editBtn.setAttribute('aria-label', `Editar atividade ${atv.nome}`);
    editBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
      </svg>
    `;
    editBtn.addEventListener('click', () => editarAtividade(atv.id));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'action-btn action-btn-delete';
    deleteBtn.title = 'Excluir atividade';
    deleteBtn.setAttribute('aria-label', `Excluir atividade ${atv.nome}`);
    deleteBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="3 6 5 6 21 6"></polyline>
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
        <path d="M10 11v6"></path>
        <path d="M14 11v6"></path>
        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
      </svg>
    `;
    deleteBtn.addEventListener('click', () => excluirAtividade(atv.id));

    actionsDiv.appendChild(viewBtn);
    actionsDiv.appendChild(editBtn);
    actionsDiv.appendChild(deleteBtn);

    sideDiv.appendChild(hoursSpan);
    sideDiv.appendChild(actionsDiv);

    item.appendChild(mainDiv);
    item.appendChild(sideDiv);
    listEl.appendChild(item);
  });
}

// ==========================================================================
// ÁREA C: MEU CURSO (CONFIGURAÇÕES E DISTRIBUIÇÃO POR PERÍODO)
// ==========================================================================

function prepareMeuCursoForm() {
  const subtituloEl = document.getElementById('subtitulo-meu-curso');
  const btnSalvar = document.getElementById('btn-salvar-config');

  if (state.config) {
    document.getElementById('curso-nome').value = state.config.curso;
    document.getElementById('curso-instituicao').value = state.config.instituicao || '';
    document.getElementById('carga-horaria-curso').value = state.config.cargaHorariaTotal || '';
    document.getElementById('qtd-periodos').value = state.config.periodos;
    document.getElementById('meta-extensao-total').value = state.config.metaExtensaoTotal;
    document.getElementById('meta-extracurricular-total').value = state.config.metaExtracurricularTotal;
    subtituloEl.textContent = 'Atualize as informações e metas de horas do seu curso quando precisar.';
    btnSalvar.textContent = 'Salvar alterações';
  } else {
    subtituloEl.textContent = 'Preencha os dados do seu curso para começar a acompanhar suas horas.';
    btnSalvar.textContent = 'Salvar e começar';
  }

  renderDistribuicaoPeriodos();
}

function renderDistribuicaoPeriodos() {
  const detailsEl = document.getElementById('detalhes-distribuicao');
  const periodos = parseInt(document.getElementById('qtd-periodos').value, 10);
  const metaExtTotal = parseFloat(document.getElementById('meta-extensao-total').value);
  const metaExtraTotal = parseFloat(document.getElementById('meta-extracurricular-total').value);

  if (!detailsEl || Number.isNaN(periodos) || periodos < 1 || Number.isNaN(metaExtTotal) || Number.isNaN(metaExtraTotal)) {
    if (detailsEl) detailsEl.hidden = true;
    return;
  }

  detailsEl.hidden = false;

  const extPorPeriodo = metaExtTotal / periodos;
  const extraPorPeriodo = metaExtraTotal / periodos;

  document.getElementById('media-ext-periodo').textContent = formatHours(extPorPeriodo);
  document.getElementById('media-extra-periodo').textContent = formatHours(extraPorPeriodo);
  document.getElementById('distribuicao-resumo-curto').textContent =
    `${periodos} ${periodos === 1 ? 'período' : 'períodos'} • ${formatHours(extPorPeriodo)} extensão e ${formatHours(extraPorPeriodo)} extracurricular por período`;

  const container = document.getElementById('resumo-blocos');
  container.innerHTML = '';

  for (let i = 1; i <= periodos; i++) {
    const atvsBloco = state.atividades.filter(a => a.bloco === i);
    const hrsExt = atvsBloco.filter(a => a.tipo === 'extensao').reduce((acc, a) => acc + (Number(a.horas) || 0), 0);
    const hrsExtra = atvsBloco.filter(a => a.tipo === 'extracurricular').reduce((acc, a) => acc + (Number(a.horas) || 0), 0);

    const pctExt = extPorPeriodo > 0 ? Math.min(100, Math.round((hrsExt / extPorPeriodo) * 100)) : 0;
    const pctExtra = extraPorPeriodo > 0 ? Math.min(100, Math.round((hrsExtra / extraPorPeriodo) * 100)) : 0;

    const row = document.createElement('div');
    row.className = 'period-row';
    row.innerHTML = `
      <div class="period-row-header">
        <span class="period-row-title">${i}º período</span>
        <span class="pill pill-neutral">${atvsBloco.length === 1 ? '1 atividade' : `${atvsBloco.length} atividades`}</span>
      </div>
      <div class="period-row-metrics">
        <div class="period-metric">
          <div class="period-metric-label">
            <span>Extensão</span>
            <strong>${formatHours(hrsExt)} / ${formatHours(extPorPeriodo)}</strong>
          </div>
          <div class="progress-track">
            <div class="progress-fill progress-fill-ext" style="width: ${pctExt}%;" role="progressbar" aria-valuenow="${pctExt}" aria-valuemin="0" aria-valuemax="100" aria-label="Extensão no ${i}º período"></div>
          </div>
        </div>
        <div class="period-metric">
          <div class="period-metric-label">
            <span>Extracurricular</span>
            <strong>${formatHours(hrsExtra)} / ${formatHours(extraPorPeriodo)}</strong>
          </div>
          <div class="progress-track">
            <div class="progress-fill progress-fill-extra" style="width: ${pctExtra}%;" role="progressbar" aria-valuenow="${pctExtra}" aria-valuemin="0" aria-valuemax="100" aria-label="Extracurricular no ${i}º período"></div>
          </div>
        </div>
      </div>
    `;
    container.appendChild(row);
  }
}

['qtd-periodos', 'meta-extensao-total', 'meta-extracurricular-total'].forEach(id => {
  const input = document.getElementById(id);
  if (input) input.addEventListener('input', renderDistribuicaoPeriodos);
});

document.getElementById('form-cadastro').addEventListener('submit', (e) => {
  e.preventDefault();

  const curso = document.getElementById('curso-nome').value.trim();
  const instituicao = document.getElementById('curso-instituicao').value.trim();
  const cargaRaw = document.getElementById('carga-horaria-curso').value;
  const periodos = parseInt(document.getElementById('qtd-periodos').value, 10);
  const metaExtensaoTotal = parseFloat(document.getElementById('meta-extensao-total').value) || 0;
  const metaExtracurricularTotal = parseFloat(document.getElementById('meta-extracurricular-total').value) || 0;

  state.config = normalizeConfig({
    curso,
    instituicao,
    cargaHorariaTotal: cargaRaw ? parseFloat(cargaRaw) : null,
    periodos,
    metaExtensaoTotal,
    metaExtracurricularTotal
  });

  saveState();
  announce('Configurações do curso salvas com sucesso.');
  window.location.hash = '#inicio';
});

// ==========================================================================
// PERSISTÊNCIA LOCAL
// ==========================================================================

function saveState() {
  try {
    localStorage.setItem('horasup_state', JSON.stringify(state));
  } catch (err) {
    console.error('Erro ao salvar estado no localStorage:', err);
    alert('Não foi possível salvar os dados. Verifique se o certificado anexado excede o limite do navegador.');
  }
}
