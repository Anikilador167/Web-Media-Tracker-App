/* ==========================================================================
   CONFIGURAÇÃO DA API RAWG
   ========================================================================== */
const RAWG_API_KEY = "e89e2b7d45e54ac4a8b3d3b73d33a5be";

/* ==========================================================================
   BANCO DE DADOS LOCAL (IndexedDB)
   ========================================================================== */
const DB_NAME = 'MediaTrackerDB';
const DB_VERSION = 1;
const STORE_NAME = 'media_items';
let db = null;

function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = (e) => reject(e);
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
  activeType: 'games',
  activeFilter: 'all',
  searchQuery: '',
  items: [],
  currentItemForDetails: null
};

/* ==========================================================================
   ELEMENTOS DO DOM
   ========================================================================== */
const mediaGrid = document.getElementById('media-grid');
const emptyState = document.getElementById('empty-state');
const searchInput = document.getElementById('search-input');

// Modal de Formulário
const mediaModal = document.getElementById('media-modal');
const mediaForm = document.getElementById('media-form');
const modalTitle = document.getElementById('modal-title');
const btnDeleteItem = document.getElementById('btn-delete-item');
const fabAdd = document.getElementById('fab-add');
const btnCloseModal = document.getElementById('btn-close-modal');
const btnCancelModal = document.getElementById('btn-cancel-modal');

// Busca API RAWG
const apiSearchInput = document.getElementById('api-search-input');
const btnApiSearch = document.getElementById('btn-api-search');
const apiResults = document.getElementById('api-results');

// Modal de Detalhes (Backloggd Style)
const detailsModal = document.getElementById('details-modal');
const btnCloseDetails = document.getElementById('btn-close-details');
const btnEditFromDetails = document.getElementById('btn-edit-from-details');

/* ==========================================================================
   INTEGRAÇÃO COM A API DO RAWG (BUSCA DE JOGOS)
   ========================================================================== */
async function searchGamesInAPI(query) {
  if (!query.trim()) return;
  
  btnApiSearch.textContent = 'Buscando...';
  apiResults.innerHTML = '<div class="api-loading">Procurando na nuvem...</div>';
  apiResults.classList.remove('hidden');

  try {
    const response = await fetch(`https://api.rawg.io/api/games?key=${RAWG_API_KEY}&search=${encodeURIComponent(query)}&page_size=5`);
    const data = await response.json();

    apiResults.innerHTML = '';

    if (!data.results || data.results.length === 0) {
      apiResults.innerHTML = '<div class="api-item">Nenhum jogo encontrado.</div>';
      btnApiSearch.textContent = 'Buscar';
      return;
    }

    data.results.forEach(game => {
      const item = document.createElement('div');
      item.className = 'api-item';
      
      const platforms = game.platforms ? game.platforms.map(p => p.platform.name).slice(0, 3).join(', ') : '';
      const releaseYear = game.released ? game.released.split('-')[0] : '';

      item.innerHTML = `
        <img src="${game.background_image || 'https://via.placeholder.com/50x70'}" class="api-thumb">
        <div class="api-info">
          <strong>${game.name} ${releaseYear ? `(${releaseYear})` : ''}</strong>
          <small>${platforms}</small>
        </div>
      `;

      item.addEventListener('click', async () => {
        await fetchGameDetailsFromAPI(game.id, game);
        apiResults.classList.add('hidden');
      });

      apiResults.appendChild(item);
    });

  } catch (err) {
    console.error('Erro na API RAWG:', err);
    apiResults.innerHTML = '<div class="api-item">Erro ao buscar jogo. Tente novamente.</div>';
  } finally {
    btnApiSearch.textContent = 'Buscar';
  }
}

async function fetchGameDetailsFromAPI(gameId, baseGameData) {
  try {
    const response = await fetch(`https://api.rawg.io/api/games/${gameId}?key=${RAWG_API_KEY}`);
    const details = await response.json();

    document.getElementById('form-title').value = details.name || baseGameData.name;
    document.getElementById('form-cover').value = details.background_image || baseGameData.background_image || '';
    
    if (details.platforms && details.platforms.length > 0) {
      document.getElementById('form-platform').value = details.platforms.map(p => p.platform.name).join(', ');
    }

    document.getElementById('form-released').value = details.released || '';
    document.getElementById('form-description').value = details.description_raw || details.description || '';
    
    if (details.developers && details.developers.length > 0) {
      document.getElementById('form-developer').value = details.developers.map(d => d.name).join(', ');
    }

  } catch (e) {
    console.error('Erro ao buscar detalhes estendidos:', e);
    document.getElementById('form-title').value = baseGameData.name;
    document.getElementById('form-cover').value = baseGameData.background_image || '';
  }
}

/* ==========================================================================
   RENDERIZAÇÃO DA GRID E PÁGINA ESTILO BACKLOGGD
   ========================================================================== */
const STATUS_MAP = {
  playing: { label: '▶️ Jogando', class: 'status-playing' },
  completed: { label: '✅ Concluído', class: 'status-completed' },
  paused: { label: '⏸️ Pausado', class: 'status-paused' },
  backlog: { label: '📦 Backlog', class: 'status-backlog' },
  abandoned: { label: '❌ Abandonado', class: 'status-abandoned' }
};

function renderGrid() {
  mediaGrid.innerHTML = '';

  let filtered = state.items.filter(item => item.type === state.activeType);

  if (state.activeFilter !== 'all') {
    filtered = filtered.filter(item => item.status === state.activeFilter);
  }

  if (state.searchQuery.trim() !== '') {
    const q = state.searchQuery.toLowerCase();
    filtered = filtered.filter(item => 
      item.title.toLowerCase().includes(q) ||
      (item.platform && item.platform.toLowerCase().includes(q))
    );
  }

  if (filtered.length === 0) {
    emptyState.classList.remove('hidden');
    return;
  }
  emptyState.classList.add('hidden');

  filtered.forEach(item => {
    const card = document.createElement('div');
    card.className = 'media-card';
    
    card.addEventListener('click', () => openGameDetailsPage(item));

    const statusInfo = STATUS_MAP[item.status] || STATUS_MAP.backlog;
    const coverUrl = item.cover || 'https://via.placeholder.com/300x400/313244/cdd6f4?text=Sem+Capa';

    card.innerHTML = `
      <img src="${coverUrl}" alt="${item.title}" class="card-cover" loading="lazy" onerror="this.src='https://via.placeholder.com/300x400/313244/cdd6f4?text=Sem+Capa'">
      <span class="card-badge-status ${statusInfo.class}">${statusInfo.label}</span>
      <div class="card-body">
        <h3 class="card-title">${item.title}</h3>
        <div class="card-details">
          ${item.platform ? `<span>🎮 ${item.platform.split(',')[0]}</span>` : ''}
          ${item.rating ? `<span>⭐ ${item.rating}/10</span>` : ''}
        </div>
      </div>
    `;

    mediaGrid.appendChild(card);
  });
}

function openGameDetailsPage(item) {
  state.currentItemForDetails = item;
  
  document.getElementById('details-title').textContent = item.title;
  document.getElementById('details-cover').src = item.cover || 'https://via.placeholder.com/300x400/313244/cdd6f4?text=Sem+Capa';
  
  const statusInfo = STATUS_MAP[item.status] || STATUS_MAP.backlog;
  const statusBadge = document.getElementById('details-status-badge');
  statusBadge.textContent = statusInfo.label;
  statusBadge.className = `badge ${statusInfo.class}`;

  document.getElementById('details-platform-badge').textContent = item.platform || 'Plataforma N/A';
  document.getElementById('details-release').textContent = `Lançamento: ${item.released || 'Desconhecido'}`;
  document.getElementById('details-developer').textContent = `Desenvolvedora: ${item.developer || 'N/A'}`;
  document.getElementById('details-description').textContent = item.description || 'Sem sinopse cadastrada.';

  document.getElementById('details-rating').textContent = item.rating ? `⭐ ${item.rating}/10` : '⭐ -/10';
  document.getElementById('details-started').textContent = item.started || 'Não registrada';
  document.getElementById('details-finished').textContent = item.finished || 'Não registrada';
  document.getElementById('details-emulation').textContent = item.emulation || item.platform || 'N/A';
  document.getElementById('details-notes').textContent = item.notes || 'Nenhuma anotação cadastrada.';

  detailsModal.classList.remove('hidden');
}

/* ==========================================================================
   CONTROLE DOS MODAIS DE CADASTRO / EDIÇÃO
   ========================================================================== */
function openModalForNew() {
  modalTitle.textContent = 'Novo Item';
  mediaForm.reset();
  document.getElementById('item-id').value = '';
  document.getElementById('form-type').value = state.activeType;
  apiResults.classList.add('hidden');
  btnDeleteItem.classList.add('hidden');
  mediaModal.classList.remove('hidden');
}

function openModalForEdit(item) {
  detailsModal.classList.add('hidden');
  modalTitle.textContent = 'Editar Item / Log';
  
  document.getElementById('item-id').value = item.id;
  document.getElementById('form-type').value = item.type;
  document.getElementById('form-title').value = item.title;
  document.getElementById('form-cover').value = item.cover || '';
  document.getElementById('form-status').value = item.status;
  document.getElementById('form-platform').value = item.platform || '';
  document.getElementById('form-emulation').value = item.emulation || '';
  document.getElementById('form-started').value = item.started || '';
  document.getElementById('form-finished').value = item.finished || '';
  document.getElementById('form-rating').value = item.rating || '';
  document.getElementById('form-notes').value = item.notes || '';
  document.getElementById('form-description').value = item.description || '';
  document.getElementById('form-released').value = item.released || '';
  document.getElementById('form-developer').value = item.developer || '';

  btnDeleteItem.classList.remove('hidden');
  mediaModal.classList.remove('hidden');
}

function closeModal() {
  mediaModal.classList.add('hidden');
  apiResults.classList.add('hidden');
  mediaForm.reset();
}

/* ==========================================================================
   EVENT LISTENERS E INICIALIZAÇÃO
   ========================================================================== */
function setupEventListeners() {
  btnApiSearch.addEventListener('click', () => searchGamesInAPI(apiSearchInput.value));
  apiSearchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      searchGamesInAPI(apiSearchInput.value);
    }
  });

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      state.activeType = e.target.dataset.type;
      renderGrid();
    });
  });

  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', (e) => {
      document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
      e.target.classList.add('active');
      state.activeFilter = e.target.dataset.filter;
      renderGrid();
    });
  });

  searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderGrid();
  });

  fabAdd.addEventListener('click', openModalForNew);
  btnCloseModal.addEventListener('click', closeModal);
  btnCancelModal.addEventListener('click', closeModal);
  
  btnCloseDetails.addEventListener('click', () => detailsModal.classList.add('hidden'));
  btnEditFromDetails.addEventListener('click', () => {
    if (state.currentItemForDetails) {
      openModalForEdit(state.currentItemForDetails);
    }
  });

  mediaModal.addEventListener('click', (e) => {
    if (e.target === mediaModal) closeModal();
  });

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
      started: document.getElementById('form-started').value,
      finished: document.getElementById('form-finished').value,
      rating: document.getElementById('form-rating').value,
      notes: document.getElementById('form-notes').value.trim(),
      description: document.getElementById('form-description').value,
      released: document.getElementById('form-released').value,
      developer: document.getElementById('form-developer').value,
      updatedAt: new Date().toISOString()
    };

    await saveItem(itemData);
    
    const index = state.items.findIndex(i => i.id === id);
    if (index > -1) {
      state.items[index] = itemData;
    } else {
      state.items.push(itemData);
    }

    closeModal();
    renderGrid();
  });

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

// Registro do Service Worker para suporte PWA/Offline
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then(() => console.log('Service Worker registrado com sucesso!'))
      .catch((err) => console.error('Falha ao registrar Service Worker:', err));
  });
}

