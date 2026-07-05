const state = {
  links: [],
  query: '',
  sort: 'newest',
  filter: 'all',
  isLoading: true,
  stats: null,
  pendingDeleteId: null,
  lastFocusedElement: null,
  qrUrl: ''
};

const elements = {};

document.addEventListener('DOMContentLoaded', () => {
  cacheElements();
  applySavedTheme();
  bindEvents();
  showUnknownLinkNotice();
  fetchLinks();
  refreshIcons();
});

function cacheElements() {
  Object.assign(elements, {
    body: document.body,
    shortenForm: document.getElementById('shortenForm'),
    longUrl: document.getElementById('longUrl'),
    customCode: document.getElementById('customCode'),
    title: document.getElementById('title'),
    submitBtn: document.getElementById('submitBtn'),
    formMessage: document.getElementById('formMessage'),
    refreshBtn: document.getElementById('refreshBtn'),
    searchLinks: document.getElementById('searchLinks'),
    sortLinks: document.getElementById('sortLinks'),
    filterLinks: document.getElementById('filterLinks'),
    linksList: document.getElementById('linksList'),
    toastRoot: document.getElementById('toastRoot'),
    themeToggle: document.getElementById('themeToggle'),
    deleteModal: document.getElementById('deleteModal'),
    deleteCopy: document.getElementById('deleteCopy'),
    cancelDeleteBtn: document.getElementById('cancelDeleteBtn'),
    confirmDeleteBtn: document.getElementById('confirmDeleteBtn'),
    qrModal: document.getElementById('qrModal'),
    qrImage: document.getElementById('qrImage'),
    qrCopy: document.getElementById('qrCopy'),
    closeQrBtn: document.getElementById('closeQrBtn'),
    copyQrLinkBtn: document.getElementById('copyQrLinkBtn'),
    statTotalUrls: document.getElementById('statTotalUrls'),
    statTotalClicks: document.getElementById('statTotalClicks'),
    statTodaysClicks: document.getElementById('statTodaysClicks'),
    statAverageClicks: document.getElementById('statAverageClicks'),
    topLinkPreview: document.getElementById('topLinkPreview'),
    topLinkClicks: document.getElementById('topLinkClicks'),
    healthRing: document.getElementById('healthRing'),
    healthScore: document.getElementById('healthScore'),
    healthCopy: document.getElementById('healthCopy'),
    miniList: document.getElementById('miniList')
  });
}

function bindEvents() {
  elements.shortenForm.addEventListener('submit', handleShortenSubmit);
  elements.refreshBtn.addEventListener('click', () => fetchLinks({ showSkeleton: false, announce: true }));
  elements.searchLinks.addEventListener('input', event => {
    state.query = event.target.value.trim().toLowerCase();
    renderLinks();
  });
  elements.sortLinks.addEventListener('change', event => {
    state.sort = event.target.value;
    renderLinks();
  });
  elements.filterLinks.addEventListener('change', event => {
    state.filter = event.target.value;
    renderLinks();
  });
  elements.linksList.addEventListener('click', handleLinkAction);
  elements.themeToggle.addEventListener('click', toggleTheme);
  elements.cancelDeleteBtn.addEventListener('click', closeDeleteModal);
  elements.confirmDeleteBtn.addEventListener('click', confirmDelete);
  elements.deleteModal.addEventListener('click', closeModalOnBackdrop);
  elements.qrModal.addEventListener('click', closeModalOnBackdrop);
  elements.closeQrBtn.addEventListener('click', closeQrModal);
  elements.copyQrLinkBtn.addEventListener('click', () => copyText(state.qrUrl, null, 'QR link copied'));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closeDeleteModal();
      closeQrModal();
    }
  });
}

async function fetchLinks(options = {}) {
  const { showSkeleton = true, announce = false } = options;
  state.isLoading = true;
  if (showSkeleton) renderSkeleton();

  try {
    const [linksResponse, statsResponse] = await Promise.all([
      fetch('/api/urls'),
      fetch('/api/stats')
    ]);

    const links = await parseResponse(linksResponse);
    const stats = await parseResponse(statsResponse);

    state.links = Array.isArray(links) ? links : [];
    state.isLoading = false;
    updateDashboard(stats);
    renderLinks();

    if (announce) {
      showToast('Directory refreshed', 'Your latest short links are loaded.', 'success');
    }
  } catch (error) {
    state.isLoading = false;
    renderError(error.message);
    showToast('Could not load links', error.message, 'error');
  }
}

async function parseResponse(response) {
  let payload = null;
  try {
    payload = await response.json();
  } catch (error) {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(payload?.error || 'The server returned an unexpected response.');
  }

  return payload;
}

async function handleShortenSubmit(event) {
  event.preventDefault();
  clearFormMessage();

  const validation = validateDestination(elements.longUrl.value);
  if (!validation.valid) {
    setFormMessage(validation.message, 'error');
    elements.longUrl.focus();
    return;
  }

  const customCode = elements.customCode.value.trim();
  if (customCode && !/^[a-zA-Z0-9_-]{3,48}$/.test(customCode)) {
    setFormMessage('Custom alias must be 3-48 characters and use only letters, numbers, hyphens, or underscores.', 'error');
    elements.customCode.focus();
    return;
  }

  setSubmitLoading(true);

  try {
    const response = await fetch('/api/shorten', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        longUrl: validation.url,
        customCode,
        title: elements.title.value.trim()
      })
    });

    const newLink = await parseResponse(response);
    state.links = [newLink, ...state.links.filter(link => link.id !== newLink.id)];
    resetForm();
    setFormMessage('Short link created successfully.', 'success');
    updateDashboardFromLinks();
    renderLinks();
    showToast('Short link created', newLink.shortUrl, 'success');
  } catch (error) {
    setFormMessage(error.message, 'error');
    showToast('Could not create link', error.message, 'error');
  } finally {
    setSubmitLoading(false);
  }
}

function validateDestination(value) {
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, message: 'Destination URL is required.' };
  }

  const url = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname.includes('.')) {
      return { valid: false, message: 'Enter a valid http or https URL.' };
    }
    return { valid: true, url: parsed.toString() };
  } catch (error) {
    return { valid: false, message: 'Enter a valid destination URL.' };
  }
}

function resetForm() {
  elements.shortenForm.reset();
}

function setSubmitLoading(isLoading) {
  elements.submitBtn.disabled = isLoading;
  elements.submitBtn.classList.toggle('loading', isLoading);
  elements.submitBtn.setAttribute('aria-busy', String(isLoading));
}

function setFormMessage(message, type) {
  elements.formMessage.textContent = message;
  elements.formMessage.className = `form-message ${type}`;
}

function clearFormMessage() {
  elements.formMessage.textContent = '';
  elements.formMessage.className = 'form-message';
}

function updateDashboard(stats) {
  const safeStats = stats || getStatsFromLinks();
  state.stats = safeStats;
  elements.statTotalUrls.textContent = formatNumber(safeStats.totalUrls || 0);
  elements.statTotalClicks.textContent = formatNumber(safeStats.totalClicks || 0);
  elements.statTodaysClicks.textContent = formatNumber(safeStats.todaysClicks || 0);
  elements.statAverageClicks.textContent = formatNumber(safeStats.averageClicks || 0);

  if (safeStats.topLink) {
    elements.topLinkPreview.textContent = safeStats.topLink.title || safeStats.topLink.shortCode;
    elements.topLinkClicks.textContent = `${formatNumber(safeStats.topLink.clicks || 0)} clicks`;
  } else {
    elements.topLinkPreview.textContent = 'No links yet';
    elements.topLinkClicks.textContent = '0 clicks';
  }

  updateHealth();
  updateMiniList();
}

function updateDashboardFromLinks() {
  updateDashboard(getStatsFromLinks());
}

function getStatsFromLinks() {
  const totalClicks = state.links.reduce((sum, link) => sum + Number(link.clicks || 0), 0);
  const topLink = state.links.reduce((best, link) => (!best || Number(link.clicks || 0) > Number(best.clicks || 0) ? link : best), null);

  return {
    totalUrls: state.links.length,
    totalClicks,
    todaysClicks: state.stats?.todaysClicks || 0,
    averageClicks: state.links.length ? Number((totalClicks / state.links.length).toFixed(1)) : 0,
    topLink
  };
}

function updateHealth() {
  const total = state.links.length;
  const active = state.links.filter(link => !link.expired).length;
  const score = total ? Math.round((active / total) * 100) : 0;

  elements.healthRing.style.setProperty('--score', `${score}%`);
  elements.healthScore.textContent = `${score}%`;
  elements.healthCopy.textContent = total
    ? `${active} of ${total} links are active and ready to receive traffic.`
    : 'Create your first short link to start tracking performance.';
}

function updateMiniList() {
  const recent = [...state.links]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 3);

  if (!recent.length) {
    elements.miniList.innerHTML = '<div class="mini-empty">Recent links will appear here.</div>';
    return;
  }

  elements.miniList.innerHTML = recent.map(link => `
    <div class="mini-link">
      <div>
        <strong>${escapeHtml(link.title || link.shortCode)}</strong>
        <span>${escapeHtml(link.shortCode)}</span>
      </div>
      <span>${formatNumber(link.clicks || 0)} clicks</span>
    </div>
  `).join('');
}

function getVisibleLinks() {
  const query = state.query;
  const filtered = state.links.filter(link => {
    if (state.filter === 'active' && link.expired) return false;
    if (state.filter === 'expired' && !link.expired) return false;
    if (!query) return true;

    const haystack = [link.title, link.longUrl, link.shortUrl, link.shortCode]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });

  return filtered.sort((a, b) => {
    if (state.sort === 'oldest') return new Date(a.createdAt) - new Date(b.createdAt);
    if (state.sort === 'clicks') return Number(b.clicks || 0) - Number(a.clicks || 0);
    if (state.sort === 'alphabetical') return String(a.longUrl || a.title).localeCompare(String(b.longUrl || b.title));
    return new Date(b.createdAt) - new Date(a.createdAt);
  });
}

function renderLinks() {
  const links = getVisibleLinks();

  if (!state.links.length) {
    elements.linksList.innerHTML = `
      <div class="empty-state">
        <i data-lucide="sparkles"></i>
        <h3>You haven't created any short links yet.</h3>
        <p>Paste a destination URL above and your polished link card will appear here instantly.</p>
      </div>
    `;
    refreshIcons();
    return;
  }

  if (!links.length) {
    elements.linksList.innerHTML = `
      <div class="empty-state">
        <i data-lucide="search-x"></i>
        <h3>No matching links found.</h3>
        <p>Try a different search, sorting option, or filter to find the URL you need.</p>
      </div>
    `;
    refreshIcons();
    return;
  }

  elements.linksList.innerHTML = links.map(renderLinkCard).join('');
  refreshIcons();
}

function renderLinkCard(link) {
  const createdAt = formatDate(link.createdAt);
  const title = escapeHtml(link.title || link.shortCode || 'Untitled link');
  const shortUrl = escapeHtml(link.shortUrl || '');
  const longUrl = escapeHtml(link.longUrl || '');
  const shortCode = escapeHtml(link.shortCode || '');
  const id = escapeHtml(link.id);
  const statusLabel = link.expired ? 'Expired' : 'Active';
  const statusClass = link.expired ? 'expired' : '';

  return `
    <article class="link-card" data-id="${id}">
      <div class="link-main">
        <div class="link-title-row">
          <h3 title="${title}">${title}</h3>
          <span class="status-chip ${statusClass}">${statusLabel}</span>
        </div>
        <a class="short-url" href="${shortUrl}" target="_blank" rel="noopener noreferrer">${shortUrl}</a>
        <p class="long-url" title="${longUrl}">${longUrl}</p>
        <div class="link-meta">
          <span class="meta-pill"><i data-lucide="fingerprint"></i>${shortCode}</span>
          <span class="meta-pill"><i data-lucide="mouse-pointer-click"></i>${formatNumber(link.clicks || 0)} clicks</span>
          <span class="meta-pill"><i data-lucide="calendar"></i>${createdAt}</span>
        </div>
      </div>
      <div class="link-actions" aria-label="Actions for ${title}">
        <button class="icon-button copy" type="button" data-action="copy" data-id="${id}" aria-label="Copy short URL"><i data-lucide="copy"></i></button>
        <a class="icon-button" href="${shortUrl}" target="_blank" rel="noopener noreferrer" aria-label="Open short URL"><i data-lucide="external-link"></i></a>
        <button class="icon-button qr" type="button" data-action="qr" data-id="${id}" aria-label="Show QR code"><i data-lucide="qr-code"></i></button>
        <button class="icon-button delete" type="button" data-action="delete" data-id="${id}" aria-label="Delete short URL"><i data-lucide="trash-2"></i></button>
      </div>
    </article>
  `;
}

function renderSkeleton() {
  elements.linksList.innerHTML = `
    <div class="skeleton-list" aria-label="Loading links">
      <div class="skeleton-card"></div>
      <div class="skeleton-card"></div>
      <div class="skeleton-card"></div>
    </div>
  `;
}

function renderError(message) {
  elements.linksList.innerHTML = `
    <div class="error-state">
      <i data-lucide="alert-triangle"></i>
      <h3>Could not load your links.</h3>
      <p>${escapeHtml(message)}</p>
    </div>
  `;
  refreshIcons();
}

function handleLinkAction(event) {
  const actionButton = event.target.closest('[data-action]');
  if (!actionButton) return;

  const link = state.links.find(item => item.id === actionButton.dataset.id);
  if (!link) return;

  if (actionButton.dataset.action === 'copy') {
    copyText(link.shortUrl, actionButton, 'Short link copied');
  }

  if (actionButton.dataset.action === 'qr') {
    openQrModal(link);
  }

  if (actionButton.dataset.action === 'delete') {
    openDeleteModal(link, actionButton);
  }
}

async function copyText(text, button, title = 'Copied') {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      fallbackCopy(text);
    }

    if (button) {
      button.classList.add('copied');
      button.innerHTML = '<i data-lucide="check"></i>';
      refreshIcons();
      window.setTimeout(() => {
        if (!button.isConnected) return;
        button.classList.remove('copied');
        button.innerHTML = '<i data-lucide="copy"></i>';
        refreshIcons();
      }, 1800);
    }

    showToast(title, text, 'success');
  } catch (error) {
    showToast('Copy failed', 'Your browser blocked clipboard access.', 'error');
  }
}

function fallbackCopy(text) {
  const input = document.createElement('textarea');
  input.value = text;
  input.setAttribute('readonly', '');
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.appendChild(input);
  input.select();
  document.execCommand('copy');
  input.remove();
}

function openDeleteModal(link, trigger) {
  state.pendingDeleteId = link.id;
  state.lastFocusedElement = trigger || document.activeElement;
  elements.deleteCopy.textContent = `This will permanently delete "${link.title || link.shortCode}" and remove its click history from the database.`;
  openModal(elements.deleteModal, elements.confirmDeleteBtn);
}

function closeDeleteModal() {
  state.pendingDeleteId = null;
  closeModal(elements.deleteModal);
}

async function confirmDelete() {
  const id = state.pendingDeleteId;
  const link = state.links.find(item => item.id === id);
  if (!id || !link) {
    closeDeleteModal();
    return;
  }

  const previousLinks = [...state.links];
  elements.confirmDeleteBtn.disabled = true;
  state.links = state.links.filter(item => item.id !== id);
  closeDeleteModal();
  updateDashboardFromLinks();
  renderLinks();

  try {
    const response = await fetch(`/api/urls/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await parseResponse(response);
    showToast('Link deleted', `${link.shortCode} was removed from the database.`, 'success');
  } catch (error) {
    state.links = previousLinks;
    updateDashboardFromLinks();
    renderLinks();
    showToast('Delete failed', error.message, 'error');
  } finally {
    elements.confirmDeleteBtn.disabled = false;
  }
}

function openQrModal(link) {
  state.qrUrl = link.shortUrl;
  state.lastFocusedElement = document.activeElement;
  elements.qrCopy.textContent = link.shortUrl;
  elements.qrImage.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=12&data=${encodeURIComponent(link.shortUrl)}`;
  elements.qrImage.alt = `QR code for ${link.shortUrl}`;
  openModal(elements.qrModal, elements.closeQrBtn);
}

function closeQrModal() {
  state.qrUrl = '';
  elements.qrImage.removeAttribute('src');
  closeModal(elements.qrModal);
}

function openModal(modal, focusTarget) {
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  refreshIcons();
  window.setTimeout(() => focusTarget?.focus(), 0);
}

function closeModal(modal) {
  if (!modal.classList.contains('open')) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  if (state.lastFocusedElement?.focus) {
    state.lastFocusedElement.focus();
  }
}

function closeModalOnBackdrop(event) {
  if (event.target === elements.deleteModal) closeDeleteModal();
  if (event.target === elements.qrModal) closeQrModal();
}

function showToast(title, message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

  const icon = type === 'success' ? 'check-circle-2' : type === 'error' ? 'alert-circle' : 'info';
  toast.innerHTML = `
    <i data-lucide="${icon}"></i>
    <div>
      <strong>${escapeHtml(title)}</strong>
      <p>${escapeHtml(message)}</p>
    </div>
  `;

  elements.toastRoot.appendChild(toast);
  refreshIcons();

  window.setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(18px)';
    window.setTimeout(() => toast.remove(), 180);
  }, 3600);
}

function applySavedTheme() {
  const savedTheme = localStorage.getItem('aerolink-theme');
  const prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
  const theme = savedTheme || (prefersLight ? 'light' : 'dark');
  setTheme(theme);
}

function toggleTheme() {
  const nextTheme = elements.body.dataset.theme === 'light' ? 'dark' : 'light';
  localStorage.setItem('aerolink-theme', nextTheme);
  setTheme(nextTheme);
}

function setTheme(theme) {
  elements.body.dataset.theme = theme;
  const icon = theme === 'light' ? 'sun' : 'moon';
  elements.themeToggle.innerHTML = `<i data-lucide="${icon}"></i><span>${theme === 'light' ? 'Light' : 'Dark'}</span>`;
  refreshIcons();
}

function showUnknownLinkNotice() {
  const params = new URLSearchParams(window.location.search);
  const missingCode = params.get('error');
  if (!missingCode) return;

  showToast('Short link not found', `No destination exists for "${missingCode}".`, 'error');
  window.history.replaceState({}, document.title, window.location.pathname);
}

function formatDate(value) {
  if (!value) return 'Unknown date';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  }).format(new Date(value));
}

function formatNumber(value) {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(Number(value) || 0);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function refreshIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}
