/* ==========================================================================
   BANCO DE DADOS LOCAL (IndexedDB)
   ========================================================================== */
const DB_NAME = 'MediaTrackerDB';
const DB_VERSION = 1;
const STORE_NAME = 'media_items';

let db = null;

// Inicializa a conexão com o IndexedDB
function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = (e) => {
      console.error('Erro ao abrir IndexedDB:', e);
      reject(e);
    };

    request.onsuccess = (e) => {
      db = e.target.result;
      resolve(db);
    };

    request.onupgradeneeded = (e) => {
      const dbInstance = e.target.result;
      if (!dbInstance.objectStoreNames.contains(STORE_NAME)) {
        const store = dbInstance.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('type', 'type', { unique: false });
        store.createIndex('status', 'status', { unique: false });
      }
    };
  });
}

// Operações do Banco de Dados
function getAllItems() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => resolve(request.result || []);
    request.onerror = (e) => reject(e);
  });
}

function saveItem(item) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.put(item);

    request.onsuccess = () => resolve(request.result);
    request.onerror = (e) => reject(e);
  });
}

function deleteItemFromDB(id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.delete(id);

    request.onsuccess = () => resolve();
    request.onerror = (e) => reject(e);
  });
}

/* ==========================================================================
   ESTADO DA APLICAÇÃO
   ========================================================================== */
const state = {
  activeType: 'games',  // 'games', 'movies', 'series'
  activeFilter: 'all',  // 'all', 'playing', 'completed', 'paused', 'backlog'
  searchQuery: '',
  items: []
};

/* ==========================================================================
   ELEMENTOS DO DOM
   ========================================================================== */
const mediaGrid = document.getElementById('media-grid');
const emptyState = document.getElementById('empty-state');
const searchInput = document.getElementById('search-input');
const mediaModal = document.getElementById('media-modal');
const mediaForm = document.getElementById('media-form');
const modalTitle = document.getElementById('modal-title');
const btnDeleteItem = document.getElementById('btn-delete-item');
const fabAdd = document.getElementById('fab-add');
const btnCloseModal = document.getElementById('btn-close-modal');
const btnCancelModal = document.getElementById('btn-cancel-modal');

/* ==========================================================================
   RENDERIZAÇÃO E FILTROS
   ========================================================================== */

// Mapeamento visual para os rótulos e estilos de status
const STATUS_MAP = {
  playing: { label: '▶️ Jogando/Assistindo', class: 'status-playing' },
  completed: { label: '✅ Concluído', class: 'status-completed' },
  paused: { label: '⏸️ Pausado', class: 'status-paused' },
  backlog: { label: '📦 Backlog', class: 'status-backlog' },
  abandoned: { label: '❌ Abandonado', class: 'status-abandoned' }
};

function renderGrid() {
  mediaGrid.innerHTML = '';

  // Filtragem por Tipo (Aba Ativa)
  let filtered = state.items.filter(item => item.type === state.activeType);

  // Filtragem por Status (Chip Ativo)
  if (state.activeFilter !== 'all') {
    filtered = filtered.filter(item => item.status === state.activeFilter);
  }

  // Filtragem por Busca de Texto
  if (state.searchQuery.trim() !== '') {
    const q = state.searchQuery.toLowerCase();
    filtered = filtered.filter(item => 
      item.title.toLowerCase().includes(q) ||
      (item.platform && item.platform.toLowerCase().includes(q))
    );
  }

  // Exibição de Estado Vazio
  if (filtered.length === 0) {
    emptyState.classList.remove('hidden');
    return;
  }
  emptyState.classList.add('hidden');

  // Renderização dos Cards
  filtered.forEach(item => {
    const card = document.createElement('div');
    card.className = 'media-card';
    card.addEventListener('click', () => openModalForEdit(item));

    const statusInfo = STATUS_MAP[item.status] || STATUS_MAP.backlog;
    const coverUrl = item.cover || 'https://via.placeholder.com/300x400/313244/cdd6f4?text=Sem+Capa';

    card.innerHTML = `
      <img src="${coverUrl}" alt="${item.title}" class="card-cover" loading="lazy" onerror="this.src='https://via.placeholder.com/300x400/313244/cdd6f4?text=Sem+Capa'">
      <span class="card-badge-status ${statusInfo.class}">${statusInfo.label}</span>
      <div class="card-body">
        <h3 class="card-title">${item.title}</h3>
        <div class="card-details">
          ${item.platform ? `<span>🎮 ${item.platform}</span>` : ''}
          ${item.rating ? `<span>⭐ ${item.rating}/10</span>` : ''}
        </div>
      </div>
    `;

    mediaGrid.appendChild(card);
  });
}

/* ==========================================================================
   CONTROLE DO MODAL (ADICIONAR / EDITAR)
   ========================================================================== */

function openModalForNew() {
  modalTitle.textContent = 'Novo Item';
  mediaForm.reset();
  document.getElementById('item-id').value = '';
  document.getElementById('form-type').value = state.activeType;
  btnDeleteItem.classList.add('hidden');
  mediaModal.classList.remove('hidden');
}

function openModalForEdit(item) {
  modalTitle.textContent = 'Editar Item';
  document.getElementById('item-id').value = item.id;
  document.getElementById('form-type').value = item.type;
  document.getElementById('form-title').value = item.title;
  document.getElementById('form-cover').value = item.cover || '';
  document.getElementById('form-status').value = item.status;
  document.getElementById('form-platform').value = item.platform || '';
  document.getElementById('form-emulation').value = item.emulation || '';
  document.getElementById('form-companion').value = item.companion || '';
  document.getElementById('form-started').value = item.started || '';
  document.getElementById('form-finished').value = item.finished || '';
  document.getElementById('form-rating').value = item.rating || '';
  document.getElementById('form-notes').value = item.notes || '';

  btnDeleteItem.classList.remove('hidden');
  mediaModal.classList.remove('hidden');
}

function closeModal() {
  mediaModal.classList.add('hidden');
  mediaForm.reset();
}

/* ==========================================================================
   EVENT LISTENERS E INICIALIZAÇÃO
   ========================================================================== */

function setupEventListeners() {
  // Troca de Abas (Jogos / Filmes / Séries)
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      state.activeType = e.target.dataset.type;
      renderGrid();
    });
  });

  // Filtro por Status (Chips)
  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', (e) => {
      document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
      e.target.classList.add('active');
      state.activeFilter = e.target.dataset.filter;
      renderGrid();
    });
  });

  // Busca em Tempo Real
  searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderGrid();
  });

  // Abertura e Fechamento do Modal
  fabAdd.addEventListener('click', openModalForNew);
  btnCloseModal.addEventListener('click', closeModal);
  btnCancelModal.addEventListener('click', closeModal);

  // Fechar Modal ao clicar no fundo escuro
  mediaModal.addEventListener('click', (e) => {
    if (e.target === mediaModal) closeModal();
  });

  // Salvar Item (Submit do Formulário)
  mediaForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const id = document.getElementById('item-id').value || 'media_' + Date.now();
    const itemData = {
      id,
      type: document.getElementById('form-type').value,
      title: document.getElementById('form-title').value.trim(),
      cover: document.getElementById('form-cover').value.trim(),
      status: document.getElementById('form-status').value,
      platform: document.getElementById('form-platform').value.trim(),
      emulation: document.getElementById('form-emulation').value.trim(),
      companion: document.getElementById('form-companion').value.trim(),
      started: document.getElementById('form-started').value,
      finished: document.getElementById('form-finished').value,
      rating: document.getElementById('form-rating').value,
      notes: document.getElementById('form-notes').value.trim(),
      updatedAt: new Date().toISOString()
    };

    await saveItem(itemData);
    
    // Atualiza lista local
    const index = state.items.findIndex(i => i.id === id);
    if (index > -1) {
      state.items[index] = itemData;
    } else {
      state.items.push(itemData);
    }

    closeModal();
    renderGrid();
  });

  // Excluir Item
  btnDeleteItem.addEventListener('click', async () => {
    const id = document.getElementById('item-id').value;
    if (!id) return;

    if (confirm('Tem certeza que deseja excluir este item?')) {
      await deleteItemFromDB(id);
      state.items = state.items.filter(i => i.id !== id);
      closeModal();
      renderGrid();
    }
  });
}

// Inicialização Geral do App
window.addEventListener('DOMContentLoaded', async () => {
  try {
    await initDB();
    state.items = await getAllItems();
    setupEventListeners();
    renderGrid();
  } catch (err) {
    console.error('Falha ao inicializar o Media Tracker:', err);
  }
});
