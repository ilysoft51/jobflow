/* ═══════════════════════════════════════════
   JobFlow — Logique applicative
   Kanban de candidatures 100 % côté client
   Persistance : localStorage
   ═══════════════════════════════════════════ */

'use strict';

/* ─────────── Configuration ─────────── */

const STORAGE_KEY = 'jobflow.offers.v1';
const THEME_KEY = 'jobflow.theme';

// Les 4 étapes du pipeline
const STATUSES = {
    nouvelle:  { label: 'Nouvelles',   icon: 'fa-sparkles',            color: '#3b82f6', next: 'postulee' },
    postulee:  { label: 'Postulées',   icon: 'fa-paper-plane',         color: '#f59e0b', next: 'entretien' },
    entretien: { label: 'Entretiens',  icon: 'fa-handshake',           color: '#8b5cf6', next: 'archivee' },
    archivee:  { label: 'Archivées',   icon: 'fa-box-archive',         color: '#64748b', next: null },
};

const STATUS_ORDER = ['nouvelle', 'postulee', 'entretien', 'archivee'];

/* ─────────── État ─────────── */

let offers = loadOffers();
let searchTerm = '';
let statusFilter = null; // null = toutes

/* ─────────── Persistance ─────────── */

function loadOffers() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        // Normalise et nettoie les entrées malformées
        return parsed
            .filter(o => o && typeof o === 'object' && o.title && o.company)
            .map(o => ({
                id: o.id || crypto.randomUUID(),
                title: String(o.title),
                company: String(o.company),
                location: o.location || '',
                salary: o.salary || '',
                url: o.url || '',
                notes: o.notes || '',
                status: STATUSES[o.status] ? o.status : 'nouvelle',
                createdAt: o.createdAt || Date.now(),
            }));
    } catch (e) {
        console.error('Erreur de lecture du stockage :', e);
        return [];
    }
}

function saveOffers() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(offers));
    } catch (e) {
        console.error('Erreur d’écriture du stockage :', e);
        toast('Impossible de sauvegarder (stockage plein ?)', 'error');
    }
}

/* ─────────── Utilitaires ─────────── */

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatDate(ts) {
    try {
        return new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
        return '';
    }
}

function normalizeUrl(url) {
    const u = String(url || '').trim();
    if (!u) return '';
    return /^https?:\/\//i.test(u) ? u : 'https://' + u;
}

function getDomain(url) {
    try { return new URL(normalizeUrl(url)).hostname.replace(/^www\./, ''); }
    catch { return ''; }
}

/* ─────────── Notifications ─────────── */

function toast(message, type = 'info') {
    const stack = document.getElementById('toastStack');
    const el = document.createElement('div');
    const icons = { success: 'fa-circle-check', error: 'fa-circle-exclamation', info: 'fa-circle-info' };
    el.className = `toast ${type}`;
    el.innerHTML = `<i class="fa-solid ${icons[type] || icons.info}"></i><span>${escapeHtml(message)}</span>`;
    stack.appendChild(el);
    setTimeout(() => {
        el.classList.add('leaving');
        setTimeout(() => el.remove(), 260);
    }, 3200);
}

/* ─────────── Rendu : statistiques ─────────── */

function renderStats() {
    const row = document.getElementById('statsRow');
    const counts = { nouvelle: 0, postulee: 0, entretien: 0, archivee: 0 };

    offers.forEach(o => { if (counts[o.status] !== undefined) counts[o.status]++; });

    const total = offers.length;
    const cards = [
        { key: 'nouvelle',  value: counts.nouvelle,  label: 'Nouvelles',  icon: 'fa-sparkles',     bg: 'linear-gradient(135deg,#3b82f6,#2563eb)' },
        { key: 'postulee',  value: counts.postulee,  label: 'Postulées',  icon: 'fa-paper-plane',  bg: 'linear-gradient(135deg,#f59e0b,#d97706)' },
        { key: 'entretien', value: counts.entretien, label: 'Entretiens', icon: 'fa-handshake',    bg: 'linear-gradient(135deg,#8b5cf6,#7c3aed)' },
        { key: 'total',     value: total,            label: 'Total',      icon: 'fa-layer-group',  bg: 'linear-gradient(135deg,#0ea5e9,#0284c7)' },
    ];

    row.innerHTML = cards.map(c => `
        <div class="stat-card ${statusFilter === c.key ? 'active' : ''}" data-stat="${c.key}" role="button" tabindex="0"
             title="Filtrer par « ${c.label} »">
            <div class="stat-icon" style="background:${c.bg}"><i class="fa-solid ${c.icon}"></i></div>
            <div>
                <div class="stat-value">${c.value}</div>
                <div class="stat-label">${c.label}</div>
            </div>
        </div>`).join('');

    row.querySelectorAll('.stat-card').forEach(el => {
        el.addEventListener('click', () => {
            const key = el.dataset.stat;
            statusFilter = (statusFilter === key || key === 'total') ? null : key;
            renderBoard();
        });
        el.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); }
        });
    });
}

/* ─────────── Rendu : plateau kanban ─────────── */

function getFilteredOffers() {
    const term = searchTerm.trim().toLowerCase();
    return offers.filter(o => {
        const statusOk = !statusFilter || o.status === statusFilter;
        if (!statusOk) return false;
        if (!term) return true;
        return [o.title, o.company, o.location, o.salary, o.notes]
            .some(v => String(v).toLowerCase().includes(term));
    });
}

function renderBoard() {
    renderStats();
    const board = document.getElementById('board');
    const filtered = getFilteredOffers();

    board.innerHTML = STATUS_ORDER.map(statusKey => {
        const cfg = STATUSES[statusKey];
        const items = filtered.filter(o => o.status === statusKey);
        const totalInCol = offers.filter(o => o.status === statusKey).length;

        const cardsHtml = items.length
            ? items.map(o => cardHtml(o, statusKey)).join('')
            : `<div class="column-empty"><i class="fa-solid fa-inbox"></i><span>Aucune offre</span></div>`;

        return `
        <section class="column" data-column="${statusKey}" aria-label="${cfg.label}">
            <div class="column-head">
                <span class="column-dot" style="background:${cfg.color}"></span>
                <span class="column-title">${cfg.label}</span>
                <span class="column-count">${totalInCol}</span>
            </div>
            <div class="column-body">${cardsHtml}</div>
        </section>`;
    }).join('');

    bindCardEvents();
    bindDropZones();
}

function cardHtml(o, statusKey) {
    const cfg = STATUSES[statusKey];
    const prev = STATUS_ORDER[STATUS_ORDER.indexOf(statusKey) - 1];
    const next = cfg.next;

    const salaryHtml = o.salary
        ? `<span class="salary-badge"><i class="fa-solid fa-money-bill-wave"></i> ${escapeHtml(o.salary)}</span>`
        : '';

    const notesHtml = o.notes
        ? `<div class="notes-preview">${escapeHtml(o.notes)}</div>`
        : '';

    const linkHtml = o.url
        ? `<a class="mini-btn" href="${escapeHtml(normalizeUrl(o.url))}" target="_blank" rel="noopener noreferrer"
             title="Ouvrir l'offre (${escapeHtml(getDomain(o.url))})"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>`
        : '';

    return `
    <article class="card" draggable="true" data-id="${o.id}">
        <h3 class="card-title">${escapeHtml(o.title)}</h3>
        <div class="card-company"><i class="fa-solid fa-building" style="width:13px;margin-right:6px;font-size:11px;opacity:.7"></i>${escapeHtml(o.company)}</div>
        <div class="card-meta">
            ${o.location ? `<span><i class="fa-solid fa-location-dot"></i>${escapeHtml(o.location)}</span>` : ''}
            <span><i class="fa-solid fa-calendar-day"></i>Ajoutée le ${formatDate(o.createdAt)}</span>
        </div>
        ${salaryHtml}
        ${notesHtml}
        <div class="card-footer">
            <span class="card-date"><i class="fa-solid fa-flag"></i>${cfg.label}</span>
            <div class="card-actions">
                <button class="mini-btn ${prev ? '' : 'disabled'}" data-act="prev" data-id="${o.id}"
                        title="Déplacer vers « ${prev ? STATUSES[prev].label : ''} »"><i class="fa-solid fa-chevron-left"></i></button>
                <button class="mini-btn ${next ? '' : 'disabled'}" data-act="next" data-id="${o.id}"
                        title="Déplacer vers « ${next ? STATUSES[next].label : ''} »"><i class="fa-solid fa-chevron-right"></i></button>
                ${linkHtml}
                <button class="mini-btn" data-act="edit" data-id="${o.id}" title="Modifier"><i class="fa-solid fa-pen"></i></button>
                <button class="mini-btn danger" data-act="delete" data-id="${o.id}" title="Supprimer"><i class="fa-solid fa-trash-can"></i></button>
            </div>
        </div>
    </article>`;
}

/* ─────────── Interactions cartes ─────────── */

function bindCardEvents() {
    // Déplacement via boutons
    document.querySelectorAll('.card [data-act]').forEach(btn => {
        btn.addEventListener('click', e => {
            e.stopPropagation();
            const { act, id } = btn.dataset;
            const offer = offers.find(o => o.id === id);
            if (!offer) return;
            if (act === 'edit') openModal(offer);
            else if (act === 'delete') deleteOffer(id);
            else if (act === 'prev' || act === 'next') {
                moveOffer(id, act === 'next' ? STATUSES[offer.status].next : STATUS_ORDER[STATUS_ORDER.indexOf(offer.status) - 1]);
            }
        });
    });

    // Drag & drop (HTML5 natif)
    document.querySelectorAll('.card[draggable="true"]').forEach(card => {
        card.addEventListener('dragstart', e => {
            e.dataTransfer.setData('text/plain', card.dataset.id);
            e.dataTransfer.effectAllowed = 'move';
            requestAnimationFrame(() => card.classList.add('dragging'));
        });
        card.addEventListener('dragend', () => card.classList.remove('dragging'));
    });
}

function bindDropZones() {
    document.querySelectorAll('.column-body').forEach(body => {
        const column = body.closest('.column');
        const statusKey = column.dataset.column;

        ['dragenter', 'dragover'].forEach(evt => {
            body.addEventListener(evt, e => {
                e.preventDefault();
                column.classList.add('drag-over');
            });
        });
        ['dragleave', 'drop'].forEach(evt => {
            body.addEventListener(evt, e => {
                if (evt === 'dragleave' && body.contains(e.relatedTarget)) return;
                column.classList.remove('drag-over');
            });
        });
        body.addEventListener('drop', e => {
            e.preventDefault();
            const id = e.dataTransfer.getData('text/plain');
            if (id && id !== '') moveOffer(id, statusKey, { notify: false });
        });
    });
}

/* ─────────── Actions métier ─────────── */

function moveOffer(id, newStatus, opts = {}) {
    const offer = offers.find(o => o.id === id);
    if (!offer || !newStatus || newStatus === offer.status) return;
    offer.status = newStatus;
    saveOffers();
    renderBoard();
    if (opts.notify !== false) toast(`Offre déplacée vers « ${STATUSES[newStatus].label} »`, 'success');
}

function deleteOffer(id) {
    const offer = offers.find(o => o.id === id);
    if (!offer) return;
    if (!confirm(`Supprimer l'offre « ${offer.title} » chez ${offer.company} ?`)) return;
    offers = offers.filter(o => o.id !== id);
    saveOffers();
    renderBoard();
    toast('Offre supprimée', 'info');
}

/* ─────────── Modale ajout / édition ─────────── */

const modalBackdrop = document.getElementById('modalBackdrop');
const offerForm = document.getElementById('offerForm');
let editingId = null;

function openModal(offer = null) {
    editingId = offer ? offer.id : null;
    document.getElementById('modalTitle').textContent = offer ? 'Modifier l’offre' : 'Nouvelle offre';
    document.getElementById('fieldId').value = offer ? offer.id : '';
    document.getElementById('fieldTitle').value = offer ? offer.title : '';
    document.getElementById('fieldCompany').value = offer ? offer.company : '';
    document.getElementById('fieldLocation').value = offer ? offer.location : '';
    document.getElementById('fieldSalary').value = offer ? offer.salary : '';
    document.getElementById('fieldUrl').value = offer ? offer.url : '';
    document.getElementById('fieldNotes').value = offer ? offer.notes : '';
    modalBackdrop.hidden = false;
    document.getElementById('fieldTitle').focus();
}

function closeModal() {
    modalBackdrop.hidden = true;
    offerForm.reset();
    editingId = null;
}

offerForm.addEventListener('submit', e => {
    e.preventDefault();

    const title = document.getElementById('fieldTitle').value.trim();
    const company = document.getElementById('fieldCompany').value.trim();
    if (!title || !company) {
        toast('Titre et entreprise sont obligatoires', 'error');
        return;
    }

    const data = {
        title,
        company,
        location: document.getElementById('fieldLocation').value.trim(),
        salary: document.getElementById('fieldSalary').value.trim(),
        url: normalizeUrl(document.getElementById('fieldUrl').value),
        notes: document.getElementById('fieldNotes').value.trim(),
    };

    if (editingId) {
        const offer = offers.find(o => o.id === editingId);
        if (offer) Object.assign(offer, data);
        toast('Offre mise à jour', 'success');
    } else {
        offers.unshift({
            id: crypto.randomUUID(),
            status: 'nouvelle',
            createdAt: Date.now(),
            ...data,
        });
        toast('Offre ajoutée !', 'success');
    }

    saveOffers();
    renderBoard();
    closeModal();
});

// Ouverture / fermeture
document.getElementById('addBtn').addEventListener('click', () => openModal());
document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('modalCancel').addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', e => { if (e.target === modalBackdrop) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modalBackdrop.hidden) closeModal(); });

/* ─────────── Export / Import ─────────── */

document.getElementById('exportBtn').addEventListener('click', () => {
    const payload = { exportedAt: new Date().toISOString(), offers };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `jobflow-sauvegarde-${date}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Sauvegarde exportée', 'success');
});

document.getElementById('importBtn').addEventListener('click', () => document.getElementById('importFile').click());

document.getElementById('importFile').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(reader.result);
            const incoming = Array.isArray(parsed) ? parsed : parsed.offers;
            if (!Array.isArray(incoming)) throw new Error('Format invalide');

            const existingIds = new Set(offers.map(o => o.id));
            let added = 0;
            incoming.forEach(raw => {
                if (!raw || !raw.title || !raw.company || existingIds.has(raw.id)) return;
                existingIds.add(raw.id);
                offers.push({
                    id: raw.id || crypto.randomUUID(),
                    title: String(raw.title),
                    company: String(raw.company),
                    location: raw.location || '',
                    salary: raw.salary || '',
                    url: raw.url || '',
                    notes: raw.notes || '',
                    status: STATUSES[raw.status] ? raw.status : 'nouvelle',
                    createdAt: raw.createdAt || Date.now(),
                });
                added++;
            });
            saveOffers();
            renderBoard();
            toast(added > 0 ? `${added} offre(s) importée(s)` : 'Aucune nouvelle offre (déjà présentes)', added > 0 ? 'success' : 'info');
        } catch (err) {
            toast('Fichier de sauvegarde invalide', 'error');
        }
    };
    reader.readAsText(file);
    e.target.value = '';
});

document.getElementById('clearBtn').addEventListener('click', () => {
    if (offers.length === 0) { toast('Aucune offre à effacer', 'info'); return; }
    if (!confirm(`Effacer définitivement les ${offers.length} offre(s) ? Pensez à exporter une sauvegarde avant.`)) return;
    offers = [];
    saveOffers();
    renderBoard();
    toast('Toutes les offres ont été effacées', 'info');
});

/* ─────────── Recherche & thème ─────────── */

document.getElementById('searchInput').addEventListener('input', e => {
    searchTerm = e.target.value;
    renderBoard();
});

function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    document.getElementById('themeToggle').innerHTML =
        `<i class="fa-solid ${theme === 'dark' ? 'fa-sun' : 'fa-moon'}"></i>`;
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* ignore */ }
}

document.getElementById('themeToggle').addEventListener('click', () => {
    const current = document.documentElement.dataset.theme;
    applyTheme(current === 'dark' ? 'light' : 'dark');
});

// Initialisation
(function init() {
    try {
        const savedTheme = localStorage.getItem(THEME_KEY);
        if (savedTheme === 'dark' ||
            (!savedTheme && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
            applyTheme('dark');
        } else {
            applyTheme('light');
        }
    } catch { applyTheme('light'); }
    renderBoard();
})();
